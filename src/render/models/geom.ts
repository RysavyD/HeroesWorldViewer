/**
 * Geometry helpers shared by the generator chunks (T36, T37): smooth deterministic deformation, merging parts
 * of one material, splitting by slope (moss/snow on flatter faces) and fitting into the footprint contract.
 */
import { BufferAttribute, BufferGeometry, CylinderGeometry, IcosahedronGeometry, Quaternion, Vector3 } from 'three';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelPart, ModelParts } from './types.ts';

/** Terrain ids (model/world.ts `Terrain`) used for variants. */
export const T = { dirt: 0, sand: 1, grass: 2, snow: 3, swamp: 4, rough: 5, subterranean: 6, lava: 7, highlands: 10, wasteland: 11 } as const;

/**
 * Smooth noise in −1..1 as a function of position only (sum of random plane waves), so duplicated vertices
 * of non-indexed meshes move together and seams stay closed.
 */
export function waveNoise(rng: Rng, waves = 5, freq: [number, number] = [1.5, 4]): (x: number, y: number, z: number) => number {
  const w = Array.from({ length: waves }, () => {
    const u = rng.range(-1, 1);
    const phi = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    return { dx: s * Math.cos(phi), dy: u, dz: s * Math.sin(phi), f: rng.range(freq[0], freq[1]), p: rng.range(0, Math.PI * 2), a: rng.range(0.4, 1) };
  });
  const total = w.reduce((s, q) => s + q.a, 0);
  return (x, y, z) => {
    let v = 0;
    for (const q of w) v += q.a * Math.sin((x * q.dx + y * q.dy + z * q.dz) * q.f + q.p);
    return v / total;
  };
}

/** Non-indexed copy with position + normal only (so differently built pieces can be merged). */
function plain(g: BufferGeometry): BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const out = new BufferGeometry();
  out.setAttribute('position', src.getAttribute('position').clone());
  if (src.getAttribute('normal')) out.setAttribute('normal', src.getAttribute('normal').clone());
  if (src !== g) src.dispose();
  return out;
}

/** Merges geometries into one non-indexed geometry (positions, normals recomputed when missing). */
export function merge(geos: BufferGeometry[]): BufferGeometry {
  const parts = geos.map(plain);
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    if (!p.getAttribute('normal')) p.computeVertexNormals();
    pos.set(p.getAttribute('position').array as Float32Array, o * 3);
    nor.set(p.getAttribute('normal').array as Float32Array, o * 3);
    o += p.getAttribute('position').count;
    p.dispose();
  }
  for (const g of geos) g.dispose();
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nor, 3));
  return out;
}

/**
 * Splits a geometry by face slope: faces whose normal has y ≥ `minUp` go to `flat`, the rest to `steep`.
 * Either may be empty (zero triangles).
 */
export function splitBySlope(g: BufferGeometry, minUp: number): { flat: BufferGeometry; steep: BufferGeometry } {
  const src = plain(g);
  g.dispose();
  const pos = src.getAttribute('position');
  const nor = src.getAttribute('normal');
  const flat: number[][] = [[], []];
  const steep: number[][] = [[], []];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const n = b.sub(a).cross(c.sub(a)).normalize();
    const target = n.y >= minUp ? flat : steep;
    for (let k = 0; k < 3; k++) {
      target[0].push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      target[1].push(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k));
    }
  }
  src.dispose();
  const make = ([p, nn]: number[][]) => {
    const out = new BufferGeometry();
    out.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    out.setAttribute('normal', new BufferAttribute(new Float32Array(nn), 3));
    return out;
  };
  return { flat: make(flat), steep: make(steep) };
}

/** Builds model parts, dropping empty geometries. */
export function parts(list: [BufferGeometry, MaterialKey][]): ModelParts {
  const out: ModelPart[] = [];
  for (const [geometry, material] of list) {
    if (geometry.getAttribute('position').count === 0) geometry.dispose();
    else out.push({ geometry, material });
  }
  return { parts: out };
}

/**
 * Enforces the generator contract: scales the model (about the origin, xz uniformly) so it fits
 * x ∈ [−w/2, w/2], z ∈ [−h/2, h/2], y ∈ [0, height]; vertices below 0 are clamped to the ground.
 */
export function fitToFootprint(model: ModelParts, w: number, h: number, height: number): ModelParts {
  let ext = 0;
  let extZ = 0;
  let top = 0;
  for (const { geometry } of model.parts) {
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      ext = Math.max(ext, Math.abs(p.getX(i)));
      extZ = Math.max(extZ, Math.abs(p.getZ(i)));
      top = Math.max(top, p.getY(i));
    }
  }
  const s = Math.min(1, ext > 0 ? w / 2 / ext : 1, extZ > 0 ? h / 2 / extZ : 1);
  const sy = top > height ? height / top : 1;
  for (const { geometry } of model.parts) {
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * s, Math.max(0, p.getY(i) * sy), p.getZ(i) * s);
    p.needsUpdate = true;
    const n = geometry.getAttribute('normal');
    if (n && (s !== 1 || sy !== 1)) {
      // normals transform with the inverse scale
      const v = new Vector3();
      for (let i = 0; i < n.count; i++) {
        v.set(n.getX(i) / s, n.getY(i) / sy, n.getZ(i) / s).normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
      n.needsUpdate = true;
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return model;
}

/** Rock material for a terrain (sandstone in the desert, lava rock, dark stone underground). */
export function rockMaterial(terrain: number | undefined, rng: Rng): MaterialKey {
  if (terrain === T.sand) return 'sand-stone';
  if (terrain === T.wasteland) return 'stone-rust'; // ochre rock of the HotA wasteland (T85)
  if (terrain === T.lava) return 'lava-rock';
  if (terrain === T.subterranean) return 'stone-dark';
  return rng.next() < 0.7 ? 'stone' : 'stone-dark';
}

/** What grows on flatter rock faces: snow, sand, moss — or nothing (bare rock). */
export function coverMaterial(terrain: number | undefined): MaterialKey | undefined {
  if (terrain === T.snow) return 'snow';
  if (terrain === T.sand || terrain === T.wasteland) return undefined;
  if (terrain === T.lava || terrain === T.subterranean) return undefined;
  return 'moss';
}

/**
 * Lumpy crown blob. Normals are half radial (soft, rounded crown) and half facet (small leafy clumps catch
 * the light differently), so it reads neither as a balloon nor as a low-poly gem.
 */
export function lumpyBlob(
  noise: (x: number, y: number, z: number) => number,
  fine: (x: number, y: number, z: number) => number,
  detail: number,
  c: [number, number, number],
  r: number,
  squash: number,
): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  const radial = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = r * (1 + 0.22 * noise(x + c[0] * 3, y + c[1] * 3, z + c[2] * 3) + 0.12 * fine(x + c[0], y + c[1], z + c[2]));
    pos.setXYZ(i, c[0] + x * k, c[1] + y * k * squash, c[2] + z * k);
    radial.set([x, y / squash, z], i * 3);
  }
  g.computeVertexNormals(); // non-indexed → facet normals
  const nor = g.getAttribute('normal');
  for (let i = 0; i < nor.count; i++) {
    const l = Math.hypot(radial[i * 3], radial[i * 3 + 1], radial[i * 3 + 2]) || 1;
    nor.setXYZ(i, nor.getX(i) * 0.5 + (radial[i * 3] / l) * 0.5, nor.getY(i) * 0.5 + (radial[i * 3 + 1] / l) * 0.5, nor.getZ(i) * 0.5 + (radial[i * 3 + 2] / l) * 0.5);
  }
  g.normalizeNormals();
  return g;
}

/** Open tapered tube from `a` (radius r0) to `b` (radius r1): branches, logs, roots. */
export function tube(a: [number, number, number], b: [number, number, number], r0: number, r1: number, sides: number): BufferGeometry {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1e-6;
  const g = new CylinderGeometry(r1, r0, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(dx / len, dy / len, dz / len));
  g.applyQuaternion(q);
  g.translate(a[0], a[1], a[2]);
  return g;
}

/** Irregular lump (ore, pebbles, stones of a fire ring): jittered icosahedron, flat-ish base allowed below 0. */
export function lump(rng: Rng, detail: number, c: [number, number, number], r: number, squash = 0.75): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  const n = waveNoise(rng, 4, [2, 5]);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = r * (0.8 + 0.25 * n(x, y, z));
    pos.setXYZ(i, c[0] + x * k, c[1] + y * k * squash, c[2] + z * k);
  }
  g.computeVertexNormals();
  return g;
}
