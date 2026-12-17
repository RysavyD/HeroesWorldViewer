/**
 * Scattered ground detail layer (T53): one InstancedMesh per kind (grass tufts, reeds, dry grass, pebbles) from
 * `terrain/scatter.ts`. Tufts are tapered blades (no alpha, so no sorting or overdraw), lit with up-facing normals
 * like the ground under them, darker at the base; per-instance colour from the terrain and a little variation.
 * Wind sways the blade tips (`hwvWind`, T58; the export freezes the time).
 */
import * as THREE from 'three';
import { Terrain } from '../../model/world.ts';
import { createMaterial } from '../models/materials.ts';
import { injectTranslucency } from '../models/shading.ts';
import { scatterPieces, type ScatterKind } from '../terrain/scatter.ts';
import { groundRect, type Layer } from './layer.ts';

interface TuftShape {
  blades: number;
  height: [number, number];
  width: number;
  spread: number;
  lean: number;
}

const TUFTS: Record<Exclude<ScatterKind, 'pebble'>, TuftShape> = {
  grass: { blades: 7, height: [0.12, 0.24], width: 0.022, spread: 0.07, lean: 0.35 },
  dry: { blades: 6, height: [0.1, 0.2], width: 0.016, spread: 0.08, lean: 0.5 },
  reed: { blades: 5, height: [0.35, 0.6], width: 0.018, spread: 0.06, lean: 0.15 },
};

/** Blade colours (sRGB) per kind and terrain, close to the terrain shader's ground colours. */
const TINT: Record<ScatterKind, Partial<Record<number, string>> & { default: string }> = {
  grass: { default: '#5b8a2e', [Terrain.Swamp]: '#4f6a2a', [Terrain.Dirt]: '#6b7a30' },
  dry: { default: '#a08850', [Terrain.Snow]: '#8a8060', [Terrain.Sand]: '#c0a468' },
  reed: { default: '#56703a' },
  pebble: { default: '#c8c0b4', [Terrain.Sand]: '#e8cfa0', [Terrain.Lava]: '#4a3c36', [Terrain.Subterranean]: '#8a7e70', [Terrain.Snow]: '#a8a8a8' },
};

/** Deterministic pseudo random for geometry building. */
function lcg(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/**
 * Tuft geometry: blades of 3 triangles (base quad, tip triangle), curved outwards. Vertex colour = brightness from
 * the base (0.55) to the tip (1.15); attribute `sway` = 0 at the root, 1 at the tip for the wind.
 */
export function tuftGeometry(shape: TuftShape, seed = 1): THREE.BufferGeometry {
  const r = lcg(seed);
  const pos: number[] = [], col: number[] = [], sway: number[] = [];
  for (let b = 0; b < shape.blades; b++) {
    const a = r() * Math.PI * 2;
    const d = shape.spread * Math.sqrt(r());
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const h = shape.height[0] + (shape.height[1] - shape.height[0]) * r();
    const face = r() * Math.PI * 2;
    const wx = Math.cos(face) * shape.width, wz = Math.sin(face) * shape.width;
    const lean = shape.lean * h * (0.5 + r());
    const lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    // base (2), middle (2, narrower, half the lean), tip (1)
    const v = [
      [bx - wx, 0, bz - wz, 0],
      [bx + wx, 0, bz + wz, 0],
      [bx - wx * 0.6 + lx * 0.35, h * 0.55, bz - wz * 0.6 + lz * 0.35, 0.55],
      [bx + wx * 0.6 + lx * 0.35, h * 0.55, bz + wz * 0.6 + lz * 0.35, 0.55],
      [bx + lx, h, bz + lz, 1],
    ];
    for (const i of [0, 1, 3, 0, 3, 2, 2, 3, 4]) {
      const [x, y, z, t] = v[i];
      pos.push(x, y, z);
      const k = 0.55 + 0.6 * t;
      col.push(k, k, k);
      sway.push(t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  // up-facing normals: tufts shade like the ground they stand on
  const nor = new Float32Array(pos.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(sway), 1));
  return g;
}

/** Shared wind uniforms of all scatter materials (T58 drives the time; strength 0 = still). */
export const WIND = { hwvTime: { value: 0 }, hwvWind: { value: 1 } };

function grassMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, WIND);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float hwvTime;\nuniform float hwvWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          // gusts travel across the map: phase from the instance position
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float ph = hwvTime * 1.7 + ip.x * 0.7 + ip.z * 0.45;
          float s = sway * sway * hwvWind * 0.035;
          transformed.x += (sin(ph) * 0.8 + sin(ph * 2.3) * 0.2) * s;
          transformed.z += cos(ph * 0.8) * 0.5 * s;
        }`,
      );
    injectTranslucency(shader);
  };
  m.customProgramCacheKey = () => 'hwv-grass';
  return m;
}

function pebbleGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.045, 0);
  g.scale(1, 0.55, 0.8);
  g.translate(0, 0.008, 0);
  return g;
}

export const scatterLayer: Layer = async (ctx) => {
  const group = new THREE.Group();
  const density = ctx.scatter ?? 0;
  if (density <= 0 || !ctx.heightfield) return { object: group, dispose: () => {} };
  const rect = groundRect(ctx.viewpoint, ctx.opts.radius);
  const pieces = scatterPieces(ctx.world, rect, ctx.cx, ctx.cz, density);
  const owned: { dispose(): void }[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  let count = 0;
  for (const [kind, list] of pieces) {
    if (!list.length) continue;
    const geo = kind === 'pebble' ? pebbleGeometry() : tuftGeometry(TUFTS[kind], kind.length);
    const mat = kind === 'pebble' ? createMaterial('stone', '#ffffff') : grassMaterial();
    owned.push(geo, mat);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((piece, i) => {
      p.set(piece.x, ctx.heightAt(piece.x, piece.z) - 0.005, piece.z);
      q.setFromAxisAngle(up, piece.rot);
      s.setScalar(piece.scale);
      mesh.setMatrixAt(i, m.compose(p, q, s));
      const tint = TINT[kind];
      color.set(tint[piece.terrain] ?? tint.default);
      // ±12 % brightness, grass a little towards yellow-green
      color.multiplyScalar(0.88 + 0.24 * piece.shade);
      if (kind === 'grass' && piece.shade > 0.85) color.lerp(new THREE.Color('#8a9a3a'), 0.4);
      mesh.setColorAt(i, color);
    });
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.computeBoundingSphere();
    mesh.name = `scatter-${kind}`;
    group.add(mesh);
    count += list.length;
  }
  return {
    object: group,
    dispose: () => owned.forEach((o) => o.dispose()),
    stats: { scatter: count },
    update: (t) => {
      WIND.hwvTime.value = t;
    },
  };
};
