/**
 * Rock generators (T27 sample, T36): boulder, rock outcrop (a cluster of boulders over the footprint)
 * and mountain peak. Mountains are the "hybrid" of docs/RENDER_3D.md: the heightmap (T31) lifts the blocked tiles
 * and overlapping peaks (placement `scatter`, wider than a tile) form a ridge that follows the template mask.
 *
 * Terrain variants: sandstone in the desert, lava rock, dark stone underground; flatter faces get moss or snow
 * (the game's mountains are rusty rock with green slopes, snowy on snow).
 */
import { IcosahedronGeometry, PlaneGeometry, type BufferGeometry } from 'three';
import { T, coverMaterial, fitToFootprint, merge, parts, rockMaterial, splitBySlope, waveNoise } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator, ModelParts } from './types.ts';

export interface BoulderParams {
  /** Footprint in tiles. */
  w: number;
  h: number;
  /** Height in tiles. */
  height: number;
}
export type RockParams = BoulderParams;

const meta = (p: RockParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });

/** One deformed icosahedron with a flattened base: centre (cx, cz), half sizes sx/sz, height `height`. */
function rockBlob(rng: Rng, detail: number, cx: number, cz: number, sx: number, sz: number, height: number): BufferGeometry {
  const geo = new IcosahedronGeometry(1, detail);
  const pos = geo.getAttribute('position');
  const bump = waveNoise(rng);
  const sy = height * 0.75;
  const cy = height - sy;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = 0.82 + 0.18 * bump(x, y, z); // 0.64..1
    pos.setXYZ(i, cx + x * r * sx, Math.max(0, cy + y * r * sy), cz + z * r * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Rock geometry → parts: bare rock, plus moss/snow on faces flatter than `minUp` where the terrain has it. */
function rockParts(geo: BufferGeometry, rng: Rng, ctx: ModelContext, minUp: number): ModelParts {
  const rock = rockMaterial(ctx.terrain, rng);
  const cover = coverMaterial(ctx.terrain);
  if (!cover) return parts([[geo, rock]]);
  const { flat, steep } = splitBySlope(geo, minUp);
  return parts([
    [steep, rock],
    [flat, cover],
  ]);
}

export const boulder: ModelGenerator<BoulderParams> = {
  id: 'rock.boulder',
  category: 'rock',
  defaults: { w: 1, h: 1, height: 0.7 },
  meta,
  build(p, rng, ctx) {
    const geo = rockBlob(rng, ctx.detail === 'high' ? 3 : 1, 0, 0, (p.w / 2) * rng.range(0.7, 0.9), (p.h / 2) * rng.range(0.7, 0.9), p.height);
    geo.computeBoundingBox();
    // only snow settles on a single boulder (moss would cover most of a small rock)
    return ctx.terrain === T.snow ? rockParts(geo, rng, ctx, 0.75) : parts([[geo, rockMaterial(ctx.terrain, rng)]]);
  },
};

/** Several boulders over the footprint, the biggest one tallest (rocks 147, outcrops 136, subterranean rocks 210). */
export const outcrop: ModelGenerator<RockParams> = {
  id: 'rock.outcrop',
  category: 'rock',
  defaults: { w: 2, h: 1, height: 0.8 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const area = p.w * p.h;
    const n = Math.min(high ? 5 : 3, 2 + rng.int(Math.max(1, Math.round(area)) + 1));
    const blobs: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const main = i === 0;
      const s = main ? rng.range(0.42, 0.55) : rng.range(0.22, 0.38);
      const sx = Math.min(p.w, p.h) * s;
      const sz = sx * rng.range(0.7, 1.1);
      const cx = main ? rng.range(-0.1, 0.1) * p.w : rng.range(-0.5, 0.5) * (p.w - sx * 2);
      const cz = main ? rng.range(-0.1, 0.1) * p.h : rng.range(-0.5, 0.5) * (p.h - sz * 2);
      const h = p.height * (main ? rng.range(0.85, 1) : rng.range(0.35, 0.65));
      blobs.push(rockBlob(rng.fork(i), high ? 2 : 1, cx, cz, sx, sz, h));
    }
    const merged = blobs.length === 1 ? blobs[0] : merge(blobs);
    return fitToFootprint(rockParts(merged, rng, ctx, 0.7), p.w, p.h, p.height);
  },
};

/**
 * Mountain peak as a heightfield over its footprint: 1–2 summits, ridged noise, edges down to the ground.
 * Neighbouring peaks overlap (catalogue `size` > 1 tile), so a range follows the template's blocked tiles.
 */
export const mountain: ModelGenerator<RockParams> = {
  id: 'rock.mountain',
  category: 'rock',
  defaults: { w: 1.6, h: 1.6, height: 2.0 },
  meta,
  build(p, rng, ctx) {
    const n = ctx.detail === 'high' ? 18 : 8;
    const g = new PlaneGeometry(p.w, p.h, n, n).rotateX(-Math.PI / 2);
    const summits = Array.from({ length: 1 + rng.int(2) }, (_, i) => ({
      x: i === 0 ? rng.range(-0.1, 0.1) * p.w : rng.range(-0.25, 0.25) * p.w,
      z: i === 0 ? rng.range(-0.1, 0.1) * p.h : rng.range(-0.25, 0.25) * p.h,
      h: i === 0 ? 1 : rng.range(0.55, 0.85),
      r: rng.range(0.45, 0.6) * Math.min(p.w, p.h),
    }));
    const ridge = waveNoise(rng.fork('ridge'), 6, [3, 8]);
    const crag = waveNoise(rng.fork('crag'), 6, [7, 16]);
    const warp = waveNoise(rng.fork('warp'), 4, [2, 5]);
    const pos = g.getAttribute('position');
    const ys = new Float32Array(pos.count);
    let max = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // domain warp makes the slopes irregular (buttresses and gullies instead of a cone)
      const wx = x + 0.25 * warp(x, 1, z);
      const wz = z + 0.25 * warp(z, 2, x);
      let f = 0;
      for (const s of summits) f = Math.max(f, s.h * Math.max(0, 1 - Math.hypot(wx - s.x, wz - s.z) / s.r) ** 1.4);
      const rid = 1 - Math.abs(ridge(wx, 0, wz)); // sharp crests
      f *= 0.6 + 0.5 * rid;
      f += 0.07 * crag(x, 0, z) * Math.min(1, f * 4);
      // terraces: ledges where moss/snow settles
      f = f + 0.04 * Math.sin(f * 40 + ridge(z, 1, x) * 3);
      // edges go down to the ground
      const ex = 1 - Math.abs(x) / (p.w / 2);
      const ez = 1 - Math.abs(z) / (p.h / 2);
      const e = Math.min(1, Math.min(ex, ez) / 0.2);
      ys[i] = Math.max(0, f * e * e * (3 - 2 * e));
      max = Math.max(max, ys[i]);
    }
    const top = p.height * rng.range(0.85, 1);
    for (let i = 0; i < pos.count; i++) pos.setY(i, max > 0 ? (ys[i] / max) * top : 0);
    g.computeVertexNormals();
    const special = ctx.terrain === T.sand || ctx.terrain === T.lava || ctx.terrain === T.subterranean || ctx.terrain === T.snow;
    const rock: MaterialKey = special ? rockMaterial(ctx.terrain, rng) : rng.next() < 0.75 ? 'stone-rust' : 'stone';
    const cover = coverMaterial(ctx.terrain);
    if (!cover) return fitToFootprint(parts([[g, rock]]), p.w, p.h, p.height);
    const { flat, steep } = splitBySlope(g, ctx.terrain === T.snow ? 0.35 : 0.5);
    return fitToFootprint(
      parts([
        [steep, rock],
        [flat, cover],
      ]),
      p.w,
      p.h,
      p.height,
    );
  },
};

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [boulder, outcrop, mountain];
