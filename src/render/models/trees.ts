/**
 * Tree generators (T37): broadleaf (oak / generic deciduous, autumn variants), conifer (pine/spruce, snowy on snow)
 * and swamp foliage. Classes 135, 155, 199, 137, 211; forests are several pieces per footprint (placement `scatter`).
 *
 * Shapes follow the game sprites: dense rounded crowns of mixed autumn colours (AVLAUTR*), dark tiered spruces
 * with snow patches (AVLSNTR*). Proportions: height from the catalogue (≈ 0.8 × sprite height / 32).
 */
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, type BufferGeometry } from 'three';
import { fitToFootprint, merge, parts, splitBySlope, T, waveNoise } from './geom.ts';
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

/**
 * Lumpy crown blob. Normals are half radial (soft, rounded crown) and half facet (small leafy clumps catch
 * the light differently), so it reads neither as a balloon nor as a low-poly gem.
 */
function blob(
  noise: (x: number, y: number, z: number) => number,
  fine: (x: number, y: number, z: number) => number,
  ctx: ModelContext,
  c: [number, number, number],
  r: number,
  squash: number,
): BufferGeometry {
  const g = new IcosahedronGeometry(1, ctx.detail === 'high' ? 2 : 1);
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
    const blobs: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const d = i === 0 ? 0 : crownR * style.spread * rng.range(0.6, 1);
      const r = crownR * (i === 0 ? 0.72 : rng.range(0.48, 0.62));
      // blobs fill the crown from its bottom to the top (stacked, not a ball on a stick)
      const y = i === 0 ? cy : rng.range(trunkTop + r * style.squash * 0.9, H - r * style.squash * 0.8);
      const c: [number, number, number] = [lean[0] + Math.sin(a) * d, y, lean[1] + Math.cos(a) * d];
      blobs.push(blob(noise, fine, ctx, c, r, style.squash));
      if (ctx.detail === 'high' && i > 0 && i < 4) {
        wood.push(branch([lean[0] * 0.8, trunkTop + (cy - trunkTop) * 0.4, lean[1] * 0.8], [c[0] * 0.8, c[1] - r * 0.3, c[2] * 0.8], r0 * 0.5));
      }
    }
    const crown = merge(blobs);
    const list: [BufferGeometry, MaterialKey][] = [[merge(wood), 'bark']];
    if (ctx.terrain === T.snow) {
      const { flat, steep } = splitBySlope(crown, 0.55);
      list.push([steep, leaves(rng, ctx)], [flat, 'snow']);
    } else list.push([crown, leaves(rng, ctx)]);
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
