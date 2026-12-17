/**
 * Tree generators (T37): broadleaf (oak / generic deciduous, autumn variants), conifer (pine/spruce, snowy on snow)
 * and swamp foliage. Classes 135, 155, 199, 137, 211; forests are several pieces per footprint (placement `scatter`).
 *
 * Shapes follow the game sprites: dense rounded crowns of mixed autumn colours (AVLAUTR*), dark tiered spruces
 * with snow patches (AVLSNTR*). Proportions: height from the catalogue (≈ 0.8 × sprite height / 32).
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Vector3 } from 'three';
import { fitToFootprint, lumpyBlob, merge, parts, splitBySlope, T, waveNoise } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator, ModelParts } from './types.ts';

export interface TreeParams {
  /** Footprint in tiles (the crown fits into it). */
  w: number;
  h: number;
  /** Height in tiles. */
  height: number;
}

interface CrownStyle {
  /** Trunk height as a fraction of the total height (range). */
  trunk: [number, number];
  /** Vertical squash of the crown blobs. */
  squash: number;
  /** Horizontal spread of blob centres, relative to the crown radius. */
  spread: number;
  blobs: { high: [number, number]; low: number };
}

const OAK: CrownStyle = { trunk: [0.14, 0.24], squash: 1.15, spread: 0.5, blobs: { high: [5, 7], low: 3 } };
const SWAMP: CrownStyle = { trunk: [0.3, 0.4], squash: 0.65, spread: 0.65, blobs: { high: [4, 6], low: 3 } };

/** Tapered, slightly leaning trunk from the ground to `top` (open ended — hidden in the crown and the ground). */
function trunk(rng: Rng, ctx: ModelContext, top: number, r0: number, lean: [number, number]): BufferGeometry {
  const segs = ctx.detail === 'high' ? 3 : 1;
  const g = new CylinderGeometry(r0 * 0.55, r0, top, ctx.detail === 'high' ? 7 : 5, segs, true);
  g.translate(0, top / 2, 0);
  const pos = g.getAttribute('position');
  const bend = rng.range(0.3, 1);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / top;
    const k = t * (bend + (1 - bend) * t); // a little curve
    pos.setXYZ(i, pos.getX(i) + lean[0] * k, pos.getY(i), pos.getZ(i) + lean[1] * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A thin branch cylinder from `a` to `b`. */
function branch(a: [number, number, number], b: [number, number, number], r: number): BufferGeometry {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const g = new CylinderGeometry(r * 0.5, r, len, 4, 1, true);
  g.translate(0, len / 2, 0);
  // rotate +Y onto the branch direction
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.acos(dy / len);
  g.rotateX(pitch);
  g.rotateY(yaw);
  g.translate(a[0], a[1], a[2]);
  return g;
}


/** Leaf cards per crown at high detail (T52): 2 triangles each, within the tree budget (≤ 3000 △). */
export const LEAF_CARDS = 120;

/** Crown blob material → matching alpha-tested card material. */
const CARD_OF: Partial<Record<MaterialKey, MaterialKey>> = {
  leaves: 'leaf-card',
  'leaves-autumn': 'leaf-card-autumn',
  'leaves-dead': 'leaf-card-dead',
};

/**
 * Leaf cards scattered over the crown blobs' surface (T52): quads roughly tangent to the blob, random spin, normals
 * radial from the blob centre so they shade like the crown under them. They break up the smooth silhouette.
 */
function leafCards(
  rng: Rng,
  blobs: { c: [number, number, number]; r: number }[],
  squash: number,
  total: number,
  surface: (d: Vector3, c: [number, number, number]) => number,
): BufferGeometry {
  const area = blobs.reduce((a, b) => a + b.r * b.r, 0);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const d = new Vector3(), t1 = new Vector3(), t2 = new Vector3(), up = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0);
  for (const b of blobs) {
    const n = Math.round((total * b.r * b.r) / area);
    for (let i = 0; i < n; i++) {
      // uniform direction, a bit biased upwards (the lower side is mostly hidden by the blob)
      const y = rng.range(-0.55, 1);
      const a = rng.range(0, Math.PI * 2);
      const rr = Math.sqrt(1 - y * y);
      d.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const k = b.r * surface(d, b.c) * rng.range(0.92, 1.06); // on the lumpy blob surface
      const cx = b.c[0] + d.x * k, cy = b.c[1] + d.y * k * squash, cz = b.c[2] + d.z * k;
      // tangent frame, tilted outwards a little and spun randomly
      t1.crossVectors(Math.abs(d.y) > 0.9 ? side : up, d).normalize();
      t2.crossVectors(d, t1).normalize();
      const spin = rng.range(0, Math.PI * 2);
      const cs = Math.cos(spin), sn = Math.sin(spin);
      const ux = t1.x * cs + t2.x * sn, uy = t1.y * cs + t2.y * sn, uz = t1.z * cs + t2.z * sn;
      const tilt = rng.range(0.2, 0.6); // the card's far edge sticks out of the crown
      const vx = -t1.x * sn + t2.x * cs + d.x * tilt, vy = -t1.y * sn + t2.y * cs + d.y * tilt, vz = -t1.z * sn + t2.z * cs + d.z * tilt;
      const s = b.r * rng.range(0.3, 0.45);
      // corners: base edge (v = 1 in the texture: sprig base) towards the crown, tip outwards
      const corner = (u: number, v: number) => {
        const fu = (u - 0.5) * 2 * s, fv = (0.5 - v) * 2 * s;
        pos.push(cx + ux * fu + vx * fv, cy + uy * fu + vy * fv, cz + uz * fu + vz * fv);
        nor.push(d.x, d.y, d.z);
        uv.push(u, v);
      };
      corner(0, 1); corner(1, 1); corner(1, 0);
      corner(0, 1); corner(1, 0); corner(0, 0);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return g;
}

function crownTree(style: CrownStyle, leaves: (rng: Rng, ctx: ModelContext) => MaterialKey) {
  return (p: TreeParams, rng: Rng, ctx: ModelContext): ModelParts => {
    const H = p.height;
    const R = Math.min(p.w, p.h) / 2;
    const trunkTop = H * rng.range(style.trunk[0], style.trunk[1]);
    const half = (H - trunkTop) / 2; // crown half height
    const crownR = Math.min(R, half / style.squash);
    const cy = trunkTop + half; // crown centre
    const lean: [number, number] = [rng.range(-0.06, 0.06) * H, rng.range(-0.06, 0.06) * H];
    const r0 = Math.max(0.035, H * 0.045);
    const wood: BufferGeometry[] = [trunk(rng, ctx, cy, r0, lean)];

    const noise = waveNoise(rng.fork('crown'), 5, [2, 5]);
    const fine = waveNoise(rng.fork('clumps'), 6, [7, 13]);
    const n = ctx.detail === 'high' ? style.blobs.high[0] + rng.int(style.blobs.high[1] - style.blobs.high[0] + 1) : style.blobs.low;
    // the same radius as `lumpyBlob`, so cards sit on the crown surface
    const blobRadius = (d: Vector3, c: [number, number, number]) =>
      1 + 0.22 * noise(d.x + c[0] * 3, d.y + c[1] * 3, d.z + c[2] * 3) + 0.12 * fine(d.x + c[0], d.y + c[1], d.z + c[2]);
    const blobs: BufferGeometry[] = [];
    const spheres: { c: [number, number, number]; r: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const d = i === 0 ? 0 : crownR * style.spread * rng.range(0.6, 1);
      const r = crownR * (i === 0 ? 0.72 : rng.range(0.48, 0.62));
      // blobs fill the crown from its bottom to the top (stacked, not a ball on a stick)
      const y = i === 0 ? cy : rng.range(trunkTop + r * style.squash * 0.9, H - r * style.squash * 0.8);
      const c: [number, number, number] = [lean[0] + Math.sin(a) * d, y, lean[1] + Math.cos(a) * d];
      blobs.push(lumpyBlob(noise, fine, ctx.detail === 'high' ? 2 : 1, c, r, style.squash));
      spheres.push({ c, r });
      if (ctx.detail === 'high' && i > 0 && i < 4) {
        wood.push(branch([lean[0] * 0.8, trunkTop + (cy - trunkTop) * 0.4, lean[1] * 0.8], [c[0] * 0.8, c[1] - r * 0.3, c[2] * 0.8], r0 * 0.5));
      }
    }
    const crown = merge(blobs);
    const list: [BufferGeometry, MaterialKey][] = [[merge(wood), 'bark']];
    if (ctx.terrain === T.snow) {
      const { flat, steep } = splitBySlope(crown, 0.55);
      list.push([steep, leaves(rng, ctx)], [flat, 'snow']);
    } else {
      const mat = leaves(rng, ctx);
      list.push([crown, mat]);
      const card = CARD_OF[mat];
      if (card && ctx.detail === 'high') list.push([leafCards(rng.fork('cards'), spheres, style.squash, LEAF_CARDS, blobRadius), card]);
    }
    return fitToFootprint(parts(list), p.w, p.h, H);
  };
}

export const broadleaf: ModelGenerator<TreeParams> = {
  id: 'tree.broadleaf',
  category: 'tree',
  defaults: { w: 1.2, h: 1.2, height: 2.2 },
  meta: (p) => ({ footprint: { w: p.w, h: p.h }, height: p.height }),
  // autumn crowns like the game's oak sprites (AVLAUTR*), otherwise green
  build: crownTree(OAK, (rng, ctx) => (ctx.terrain === T.swamp ? 'leaves' : rng.next() < 0.4 ? 'leaves-autumn' : 'leaves')),
};

export const swamp: ModelGenerator<TreeParams> = {
  id: 'tree.swamp',
  category: 'tree',
  defaults: { w: 1.2, h: 1.2, height: 1.4 },
  meta: (p) => ({ footprint: { w: p.w, h: p.h }, height: p.height }),
  build: crownTree(SWAMP, (rng) => (rng.next() < 0.2 ? 'leaves-dead' : 'leaves')),
};

export const conifer: ModelGenerator<TreeParams> = {
  id: 'tree.conifer',
  category: 'tree',
  defaults: { w: 1, h: 1, height: 2.3 },
  meta: (p) => ({ footprint: { w: p.w, h: p.h }, height: p.height }),
  build(p, rng, ctx) {
    const H = p.height;
    const R = Math.min(p.w, p.h) / 2;
    const high = ctx.detail === 'high';
    const tiers = high ? 4 + rng.int(2) : 3;
    const y0 = H * rng.range(0.1, 0.18);
    const baseR = Math.min(R, H * rng.range(0.24, 0.3));
    const lean: [number, number] = [rng.range(-0.03, 0.03) * H, rng.range(-0.03, 0.03) * H];
    const noise = waveNoise(rng.fork('tiers'), 4, [3, 7]);
    const cones: BufferGeometry[] = [];
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const yb = y0 + (H - y0) * t * 0.78;
      const apex = i === tiers - 1 ? H : yb + (H - y0) * 0.42 * (1 - t * 0.35);
      const r = baseR * (1 - t * 0.72) * rng.range(0.9, 1.05);
      const g = new ConeGeometry(r, apex - yb, high ? 11 : 6, 1, false);
      g.translate(0, (apex + yb) / 2, 0);
      const pos = g.getAttribute('position');
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
        const rim = Math.hypot(x, z) / r; // 1 on the base ring, 0 at the apex
        const f = 1 + 0.16 * noise(x * 3, y * 3, z * 3) * rim;
        const s = (y - y0) / (H - y0); // lean grows with height
        pos.setXYZ(k, x * f + lean[0] * s, y - rim * 0.06 * r * (1 + noise(z * 5, x * 5, y)), z * f + lean[1] * s);
      }
      g.computeVertexNormals();
      cones.push(g);
    }
    const wood = trunk(rng, ctx, H * 0.55, Math.max(0.03, H * 0.035), [lean[0] * 0.55, lean[1] * 0.55]);
    return fitToFootprint(
      parts([
        [wood, 'bark'],
        [merge(cones), ctx.terrain === T.snow ? 'needles-snow' : 'needles'],
      ]),
      p.w,
      p.h,
      H,
    );
  },
};

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [broadleaf, conifer, swamp];
