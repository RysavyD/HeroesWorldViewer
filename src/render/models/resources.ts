/**
 * Resources and treasure (T39): resource piles by type, treasure chest, flotsam, campfire.
 * Classes 79 (subclass = resource type), 76 (random resource — the type is picked from the object's seed,
 * like the game does at map start), 101, 29, 12.
 *
 * Each resource must be recognisable from a few tiles away (task T39), so every type has its own silhouette
 * and colour, after the game sprites: stacked logs, dark ore lumps, a silver pot of mercury, a yellow sulfur
 * mound, red crystal shards, a heap of coloured gems, a heap of gold.
 */
import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, OctahedronGeometry, Vector2, type BufferGeometry } from 'three';
import { fitToFootprint, lump, lumpyBlob, merge, parts, tube, waveNoise } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator } from './types.ts';

export interface ResourceParams {
  w: number;
  h: number;
  height: number;
}

export interface PileParams extends ResourceParams {
  /** 0 wood, 1 mercury, 2 ore, 3 sulfur, 4 crystal, 5 gems, 6 gold; −1 = picked from the seed (random resource). */
  kind: number;
}

export const RESOURCE_KINDS = ['wood', 'mercury', 'ore', 'sulfur', 'crystal', 'gems', 'gold'] as const;

const meta = (p: ResourceParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });

type PileBuilder = (s: number, H: number, rng: Rng, ctx: ModelContext) => [BufferGeometry, MaterialKey][];

/** Footprint-relative size `s` (half extent of the pile), height `H`. */
const PILES: Record<(typeof RESOURCE_KINDS)[number], PileBuilder> = {
  // pyramid of logs: 3 / 2 / 1
  wood(s, H, rng, ctx) {
    const sides = ctx.detail === 'high' ? 8 : 5;
    const rows = [3, 2, 1];
    const r = Math.min(H / 5.4, s * 0.3); // three rows fit the height without squashing
    const bark: BufferGeometry[] = [];
    const ends: BufferGeometry[] = [];
    rows.forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const z = (i - (count - 1) / 2) * r * 2;
        const y = r + row * r * 1.7;
        const half = s * rng.range(0.8, 1);
        const dx = rng.range(-0.05, 0.05);
        bark.push(tube([-half + dx, y, z], [half + dx, y, z], r, r * 0.95, sides));
        ends.push(new CircleGeometry(r * 0.95, sides).rotateY(Math.PI / 2).translate(half + dx, y, z));
        ends.push(new CircleGeometry(r, sides).rotateY(-Math.PI / 2).translate(-half + dx, y, z));
      }
    });
    return [[merge(bark), 'bark'], [merge(ends), 'wood']];
  },
  // a round metal pot full of quicksilver
  mercury(s, H, rng, ctx) {
    const seg = ctx.detail === 'high' ? 14 : 7;
    const R = Math.min(s * 0.75, H * 0.55);
    const profile = [
      [0, 0], [R * 0.55, 0], [R * 0.9, H * 0.15], [R, H * 0.4], [R * 0.85, H * 0.72], [R * 0.6, H * 0.85], [R * 0.68, H * 0.95], [R * 0.6, H * 0.97],
    ].map(([x, y]) => new Vector2(x, y));
    const pot = new LatheGeometry(profile, seg);
    const surface = new CircleGeometry(R * 0.6, seg).rotateX(-Math.PI / 2).translate(0, H * 0.9, 0);
    const rim: BufferGeometry[] = [];
    // a few spilt droplets
    for (let i = 0; i < 3; i++) {
      const a = rng.range(0, Math.PI * 2);
      rim.push(lump(rng.fork(i), 0, [Math.sin(a) * R * 1.25, 0.01, Math.cos(a) * R * 1.25], R * 0.12, 0.5));
    }
    // all metal: the silver pot is what tells mercury apart from the dark ore lumps
    return [[merge([pot, surface, ...rim]), 'metal']];
  },
  // dark lumps with a metallic glint
  ore(s, H, rng, ctx) {
    const high = ctx.detail === 'high';
    const rock: BufferGeometry[] = [];
    const glint: BufferGeometry[] = [];
    const n = high ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const big = i === 0;
      const r = s * (big ? 0.5 : rng.range(0.25, 0.38));
      const a = rng.range(0, Math.PI * 2);
      const d = big ? 0 : s * rng.range(0.35, 0.6);
      const c: [number, number, number] = [Math.sin(a) * d, big ? H * 0.4 : r * 0.5, Math.cos(a) * d];
      (i % 3 === 2 ? glint : rock).push(lump(rng.fork(i), high ? 1 : 0, c, r, big ? (H * 0.6) / r : 0.7));
    }
    return [[merge(rock), 'stone-dark'], [merge(glint.length ? glint : [lump(rng, 0, [s * 0.4, 0.05, 0], s * 0.15)]), 'metal']];
  },
  // a yellow mound with a few crumbs
  sulfur(s, H, rng, ctx) {
    const high = ctx.detail === 'high';
    const noise = waveNoise(rng.fork('n'), 4, [3, 6]);
    const fine = waveNoise(rng.fork('f'), 4, [8, 14]);
    const R = s * 0.8;
    const mound = lumpyBlob(noise, fine, high ? 2 : 1, [0, 0, 0], R, H / R);
    const crumbs: BufferGeometry[] = [mound];
    for (let i = 0; i < (high ? 4 : 1); i++) {
      const a = rng.range(0, Math.PI * 2);
      crumbs.push(lump(rng.fork(i), 0, [Math.sin(a) * R * 1.1, 0.02, Math.cos(a) * R * 1.1], R * 0.15, 0.6));
    }
    return [[merge(crumbs), 'sulfur']];
  },
  // red crystal shards growing from a rock
  crystal(s, H, rng, ctx) {
    const high = ctx.detail === 'high';
    const shards: BufferGeometry[] = [];
    const n = high ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const main = i === 0;
      const len = H * (main ? 1 : rng.range(0.45, 0.8));
      const r = s * (main ? 0.2 : rng.range(0.1, 0.16));
      const body = new CylinderGeometry(r, r * 1.05, len * 0.75, 6, 1, false).translate(0, len * 0.375, 0);
      const tip = new ConeGeometry(r, len * 0.25, 6).translate(0, len * 0.75 + len * 0.125, 0);
      const g = merge([body, tip]);
      if (!main) {
        g.rotateZ(rng.range(0.25, 0.6));
        g.rotateY(rng.range(0, Math.PI * 2));
      }
      shards.push(g);
    }
    const base = lump(rng.fork('base'), high ? 1 : 0, [0, 0, 0], s * 0.45, 0.4);
    return [[merge(shards), 'gem-red'], [base, 'stone']];
  },
  // a heap of gems in four colours
  gems(s, H, rng, ctx) {
    const high = ctx.detail === 'high';
    const colours: MaterialKey[] = ['gem-red', 'gem-green', 'gem-blue', 'gem-yellow'];
    const byColour = colours.map(() => [] as BufferGeometry[]);
    const n = high ? 24 : 9;
    for (let i = 0; i < n; i++) {
      // packed heap: a golden-angle spiral from the rim (low) to the top, gems overlap
      const t = i / (n - 1);
      const ring = s * 0.75 * Math.sqrt(1 - t);
      const a = i * 2.39996 + rng.range(-0.2, 0.2);
      const r = s * rng.range(0.22, 0.3);
      const y = r * 0.6 + Math.sqrt(t) * (H - r * 1.5);
      const g = new OctahedronGeometry(r, 0).scale(1, 1.25, 1).rotateY(rng.range(0, 1.5)).translate(Math.sin(a) * ring, y, Math.cos(a) * ring);
      byColour[i % 4].push(g);
    }
    return colours.map((m, i): [BufferGeometry, MaterialKey] => [merge(byColour[i]), m]);
  },
  // a heap of gold coins
  gold(s, H, rng, ctx) {
    const high = ctx.detail === 'high';
    const noise = waveNoise(rng.fork('n'), 4, [3, 6]);
    const fine = waveNoise(rng.fork('f'), 6, [10, 18]);
    const R = s * 0.8;
    const heap = lumpyBlob(noise, fine, high ? 2 : 1, [0, 0, 0], R, (H * 0.8) / R);
    const coins: BufferGeometry[] = [heap];
    for (let i = 0; i < (high ? 6 : 2); i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = R * rng.range(0.9, 1.25);
      coins.push(new CylinderGeometry(s * 0.12, s * 0.12, 0.015, 8).rotateX(rng.range(-0.3, 0.3)).translate(Math.sin(a) * d, 0.01, Math.cos(a) * d));
    }
    return [[merge(coins), 'gold']];
  },
};

/** Parts of one resource heap (half extent `s`, height `H`) — mines show their resource next to the entrance (T40). */
export function resourceHeap(kind: number, s: number, H: number, rng: Rng, ctx: ModelContext): [BufferGeometry, MaterialKey][] {
  return PILES[RESOURCE_KINDS[kind]](s, H, rng, ctx);
}

export const pile: ModelGenerator<PileParams> = {
  id: 'resource.pile',
  category: 'resource',
  defaults: { w: 1, h: 1, height: 0.45, kind: -1 },
  meta,
  build(p, rng, ctx) {
    const kind = p.kind >= 0 && p.kind < RESOURCE_KINDS.length ? p.kind : rng.int(RESOURCE_KINDS.length);
    const s = (Math.min(p.w, p.h) / 2) * 0.75;
    return fitToFootprint(parts(PILES[RESOURCE_KINDS[kind]](s, p.height, rng.fork(kind), ctx)), p.w, p.h, p.height);
  },
};

/** Wooden chest with a rounded lid and gold bands. Front (lock) faces +Z. */
export const chest: ModelGenerator<ResourceParams> = {
  id: 'resource.chest',
  category: 'resource',
  defaults: { w: 1, h: 1, height: 0.5 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const W = Math.min(p.w, p.h) * rng.range(0.55, 0.65);
    const D = W * 0.62;
    const lidR = D / 2;
    const bodyH = p.height - lidR;
    const body = new BoxGeometry(W, bodyH, D).translate(0, bodyH / 2, 0);
    const lid = new CylinderGeometry(lidR, lidR, W, high ? 10 : 5, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(0, bodyH, 0);
    const bands: BufferGeometry[] = [];
    for (const x of [-W * 0.32, W * 0.32]) {
      bands.push(new BoxGeometry(W * 0.07, bodyH * 1.02, D * 1.04).translate(x, bodyH / 2, 0));
      bands.push(new CylinderGeometry(lidR * 1.04, lidR * 1.04, W * 0.07, high ? 10 : 5, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(x, bodyH, 0));
    }
    bands.push(new BoxGeometry(W * 0.12, bodyH * 0.3, D * 0.06).translate(0, bodyH * 0.8, D / 2)); // lock
    return fitToFootprint(parts([[merge([body, lid]), 'wood'], [merge(bands), 'gold']]), p.w, p.h, p.height);
  },
};

/** Floating wreckage: planks and a barrel (the catalogue floats it on the water surface). */
export const flotsam: ModelGenerator<ResourceParams> = {
  id: 'resource.flotsam',
  category: 'resource',
  defaults: { w: 1, h: 1, height: 0.25 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const s = Math.min(p.w, p.h) / 2;
    const wood: BufferGeometry[] = [];
    const n = high ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const len = s * rng.range(0.7, 1.1);
      const a = rng.range(0, Math.PI);
      const d = s * rng.range(0, 0.35);
      const b = rng.range(0, Math.PI * 2);
      wood.push(new BoxGeometry(len, 0.04, s * 0.18).rotateZ(rng.range(-0.15, 0.15)).rotateY(a).translate(Math.sin(b) * d, 0.04 + i * 0.012, Math.cos(b) * d));
    }
    const barrelR = Math.min(p.height * 0.45, s * 0.25);
    const barrel = new CylinderGeometry(barrelR, barrelR, barrelR * 2.6, high ? 10 : 6).rotateZ(Math.PI / 2).rotateY(rng.range(0, Math.PI)).translate(s * 0.3, barrelR, -s * 0.2);
    return fitToFootprint(parts([[merge([...wood, barrel]), 'wood']]), p.w, p.h, p.height);
  },
};

/** Campfire: ring of stones, crossed logs, a flame. */
export const campfire: ModelGenerator<ResourceParams> = {
  id: 'resource.campfire',
  category: 'resource',
  defaults: { w: 1, h: 1, height: 0.45 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) * 0.28;
    const stones: BufferGeometry[] = [];
    const n = high ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      stones.push(lump(rng.fork(i), 0, [Math.sin(a) * R, 0.02, Math.cos(a) * R], R * 0.22, 0.6));
    }
    const logs: BufferGeometry[] = [];
    const nl = high ? 4 : 3;
    for (let i = 0; i < nl; i++) {
      const a = (i / nl) * Math.PI * 2 + rng.range(-0.2, 0.2);
      logs.push(tube([Math.sin(a) * R * 0.85, 0.02, Math.cos(a) * R * 0.85], [0, p.height * 0.35, 0], R * 0.12, R * 0.08, high ? 5 : 3));
    }
    const flames: BufferGeometry[] = [];
    for (let i = 0; i < (high ? 3 : 1); i++) {
      const h = p.height * (i === 0 ? 0.95 : rng.range(0.5, 0.7));
      const f = new ConeGeometry(R * (i === 0 ? 0.42 : 0.26), h, high ? 7 : 5).translate(0, h / 2 + 0.03, 0);
      if (i > 0) f.translate(rng.range(-0.08, 0.08), 0, rng.range(-0.08, 0.08));
      flames.push(f);
    }
    const glow = new IcosahedronGeometry(R * 0.35, 0).scale(1, 0.3, 1).translate(0, 0.03, 0);
    return fitToFootprint(parts([[merge(stones), 'stone'], [merge(logs), 'bark'], [merge([...flames, glow]), 'fire']]), p.w, p.h, p.height);
  },
};

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [pile, chest, flotsam, campfire];

