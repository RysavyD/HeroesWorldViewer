/**
 * Terrain heights for the 3D look (T31, docs/RENDER_3D.md "Terén"). Pure functions without DOM / three.js.
 *
 * Each tile gets a target height (terrain type, water depth, mountains/hills lifting the ground — the "hybrid"
 * decision — and flattening around the viewpoint, roads and object entrances). The field between tile centres is
 * a smoothstep interpolation, plus fine value noise. Everything is a function of world coordinates, so the same
 * spot has the same height from every viewpoint.
 *
 * Units: tiles; +X east, +Z south; tile (x, y) spans [x, x+1] × [y, y+1].
 */
import { Terrain, templateTiles, tileAt, type Tile, type World } from '../../model/world.ts';
import { objectCategory } from '../../model/h3objects.ts';
import { mixSeed } from '../models/rng.ts';
import { networkSegments, segmentDistance, type Segment } from './network.ts';

/** Water surface height (T33 puts the water plane here). */
export const WATER_LEVEL = -0.15;

/** Tile at (x, y), or off the map the nearest edge tile's terrain (no road or river) and the distance beyond the edge. */
export function tileOrEdge(world: World, x: number, y: number, z: number): { tile: Tile; beyond: number } | undefined {
  const t = tileAt(world, x, y, z);
  if (t) return { tile: t, beyond: 0 };
  const cx = Math.min(Math.max(x, 0), world.size - 1);
  const cy = Math.min(Math.max(y, 0), world.size - 1);
  const e = tileAt(world, cx, cy, z);
  if (!e) return undefined;
  return { tile: { ...e, road: 0, river: 0, roadFrame: 0, riverFrame: 0 }, beyond: Math.max(Math.abs(x - cx), Math.abs(y - cy)) };
}

/** Height of land off the map `beyond` tiles past the edge: a gentle rise into hills (before noise). */
export function offMapLand(beyond: number): number {
  return Math.min(beyond * 0.12, 1.2);
}

/** Tunable numbers (docs/RENDER_3D.md: *laditelné*). */
export const TERRAIN = {
  /** Base height by terrain id (Dirt … Rock). Water is handled separately. */
  // HotA (T84): highlands roll in low hills (strong noise), the wasteland is flat but uneven
  base: [0, 0, 0, 0, 0, 0.05, 0, 0, 0, 0.8, 0.12, 0.02] as readonly number[],
  /** Noise amplitude by terrain id. */
  noise: [0.08, 0.06, 0.08, 0.15, 0.05, 0.15, 0.08, 0.1, 0.03, 0.15, 0.3, 0.12] as readonly number[],
  /** Water next to land (shoreline exactly at the tile border: (0 + -0.3) / 2 = WATER_LEVEL). */
  shallow: -0.3,
  deep: -0.6,
  /** Lift of the ground under blocked tiles of mountains and hills (the model stands on top). */
  lift: { 134: 0.8, 123: 0.4, 206: 0.4, 207: 0.4, 208: 0.4, 209: 0.4, 158: 1.0 } as Readonly<Record<number, number>>,
  /** River channel (T33): bed height, flat bottom half-width and outer bank half-width in tiles. */
  river: { bed: -0.32, core: 0.16, bank: 0.42 },
  /** Lake objects (T62): inner tiles; shore tiles take `shallow`. */
  lake: { deep: -0.45 },
};

/**
 * Lakes as objects (T62): the blocked tiles of their templates sink like shallow water and get a water surface of the
 * kind (water.ts: 1 clear, 2 icy, 4 lava). Lake tiles are keyed `y * 65536 + x`.
 */
export const LAKE_KIND: Readonly<Record<number, number>> = { 126: 1, 121: 2, 128: 4 };

/** Lake tiles of level `z` near the rectangle (blocked tiles of lake objects) → water kind. */
export function lakeTiles(world: World, rect: TileRect, margin = 2): Map<number, number> {
  const out = new Map<number, number>();
  for (const o of world.objects) {
    // frozen lakes also come as class 126 with the frozen-lake sprites (AVLflk*)
    const kind = /^avlflk/i.test(o.template.defName) ? LAKE_KIND[121] : LAKE_KIND[o.template.objClass];
    if (kind === undefined || o.z !== rect.z) continue;
    if (o.x < rect.x0 - margin || o.y < rect.y0 - margin || o.x > rect.x0 + rect.w + 8 + margin || o.y > rect.y0 + rect.h + 6 + margin) continue;
    for (const t of templateTiles(o.template)) if (t.blocked) out.set((o.y + t.dy) * 65536 + (o.x + t.dx), kind);
  }
  return out;
}

/** Objects whose footprint is levelled (buildings would look broken on a slope). */
const LEVELLED = new Set(['town', 'mine', 'dwelling', 'visitable', 'resource', 'artifact']);

export interface TileRect {
  x0: number;
  y0: number;
  w: number;
  h: number;
  z: number;
}

/** Per-tile targets on a rectangle with a 1-tile margin (so interpolation at the edges has neighbours). */
interface TileField {
  x0: number;
  y0: number;
  w: number;
  h: number;
  height: Float32Array;
  amp: Float32Array;
}

function tileField(world: World, rect: TileRect, viewpoint: { x: number; y: number }): TileField {
  const m = 1;
  const x0 = rect.x0 - m;
  const y0 = rect.y0 - m;
  const w = rect.w + 2 * m;
  const h = rect.h + 2 * m;
  const idx = (x: number, y: number) => (y - y0) * w + (x - x0);
  const inside = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + h;
  const lift = new Float32Array(w * h);
  const flat = new Uint8Array(w * h);
  const lakes = lakeTiles(world, rect);

  // objects: mountains/hills lift their blocked tiles; buildings and entrances are levelled
  for (const o of world.objects) {
    if (o.z !== rect.z || o.x < x0 - 1 || o.y < y0 - 1 || o.x > x0 + w + 8 || o.y > y0 + h + 6) continue;
    const cls = o.template.objClass;
    const up = TERRAIN.lift[cls];
    const level = LEVELLED.has(objectCategory(cls));
    for (const t of templateTiles(o.template)) {
      const x = o.x + t.dx;
      const y = o.y + t.dy;
      if (!inside(x, y)) continue;
      const i = idx(x, y);
      if (t.visitable || (level && t.blocked)) flat[i] = 1;
      else if (up && t.blocked) lift[i] = Math.max(lift[i], up);
    }
  }
  // the viewpoint and its neighbours are level, so the hero does not stand on a slope
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(viewpoint.x + dx, viewpoint.y + dy)) flat[idx(viewpoint.x + dx, viewpoint.y + dy)] = 1;

  const height = new Float32Array(w * h);
  const amp = new Float32Array(w * h);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = idx(x, y);
      const te = tileOrEdge(world, x, y, rect.z);
      if (!te) continue;
      const t = te.tile;
      if (te.beyond && t.terrain !== Terrain.Water) {
        // off the map the edge land rises into hills (T54); edge water continues as open sea (below)
        height[i] = (TERRAIN.base[t.terrain] ?? 0) + offMapLand(te.beyond);
        amp[i] = 0.3;
        continue;
      }
      // roads run half a tile lower than their tile (network.ts), so the tile below is levelled too
      if (t.road) {
        flat[i] = 1;
        if (inside(x, y + 1)) flat[idx(x, y + 1)] = 1;
      }
      if (t.terrain === Terrain.Water) {
        let shore = false;
        for (let dy = -1; dy <= 1 && !shore; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const n = tileOrEdge(world, x + dx, y + dy, rect.z)?.tile;
            if (n && n.terrain !== Terrain.Water) {
              shore = true;
              break;
            }
          }
        }
        height[i] = shore ? TERRAIN.shallow : TERRAIN.deep;
        amp[i] = TERRAIN.noise[Terrain.Water];
        continue;
      }
      if (lakes.has(y * 65536 + x)) {
        // a lake object: shallow along its shore, deeper inside (T62)
        let inner = true;
        for (let dy = -1; dy <= 1 && inner; dy++) for (let dx = -1; dx <= 1; dx++) if (!lakes.has((y + dy) * 65536 + x + dx)) inner = false;
        height[i] = inner ? TERRAIN.lake.deep : TERRAIN.shallow;
        amp[i] = TERRAIN.noise[Terrain.Water];
        continue;
      }
      height[i] = (TERRAIN.base[t.terrain] ?? 0) + (flat[i] ? 0 : lift[i]);
      amp[i] = flat[i] ? 0 : (TERRAIN.noise[t.terrain] ?? 0.08);
    }
  }
  return { x0, y0, w, h, height, amp };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smoothstep interpolation of a per-tile array at world point (px, pz); tile centres carry the exact values. */
function sampleTiles(f: TileField, arr: Float32Array, px: number, pz: number): number {
  const u = Math.min(Math.max(px - 0.5 - f.x0, 0), f.w - 1);
  const v = Math.min(Math.max(pz - 0.5 - f.y0, 0), f.h - 1);
  const i0 = Math.min(Math.floor(u), f.w - 2);
  const j0 = Math.min(Math.floor(v), f.h - 2);
  const a = smooth(u - i0);
  const b = smooth(v - j0);
  const at = (i: number, j: number) => arr[j * f.w + i];
  const top = at(i0, j0) * (1 - a) + at(i0 + 1, j0) * a;
  const bottom = at(i0, j0 + 1) * (1 - a) + at(i0 + 1, j0 + 1) * a;
  return top * (1 - b) + bottom * b;
}

function lattice(ix: number, iz: number, salt: number): number {
  return (mixSeed(ix, iz, salt) / 4294967296) * 2 - 1;
}

/** Smooth value noise in −1..1, deterministic in world coordinates. */
export function valueNoise(x: number, z: number, salt = 0): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const a = smooth(x - ix);
  const b = smooth(z - iz);
  const top = lattice(ix, iz, salt) * (1 - a) + lattice(ix + 1, iz, salt) * a;
  const bottom = lattice(ix, iz + 1, salt) * (1 - a) + lattice(ix + 1, iz + 1, salt) * a;
  return top * (1 - b) + bottom * b;
}

/**
 * Two octaves (bumps about half and a quarter of a tile wide), mapped to 0..1: the ground only bulges up, so
 * land never dips under the water level and the water plane does not show up as puddles.
 */
function terrainNoise(px: number, pz: number): number {
  return 0.5 + 0.5 * (0.65 * valueNoise(px * 2, pz * 2, 1) + 0.35 * valueNoise(px * 4, pz * 4, 2));
}

/** River segments bucketed by tile, so each vertex only checks the few nearby ones. */
function riverBuckets(world: World, rect: TileRect): Map<number, Segment[]> {
  const buckets = new Map<number, Segment[]>();
  const reach = TERRAIN.river.bank;
  for (const s of networkSegments(world, rect, 'river')) {
    const x0 = Math.floor(Math.min(s.ax, s.bx) - reach);
    const x1 = Math.floor(Math.max(s.ax, s.bx) + reach);
    const z0 = Math.floor(Math.min(s.az, s.bz) - reach);
    const z1 = Math.floor(Math.max(s.az, s.bz) + reach);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const key = z * 65536 + x;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = []));
        b.push(s);
      }
    }
  }
  return buckets;
}

const smoothstep = (e0: number, e1: number, x: number) => smooth(Math.min(1, Math.max(0, (x - e0) / (e1 - e0))));

export interface Heightfield {
  /** World position of vertex (0, 0) (north-west corner of the rectangle). */
  x0: number;
  z0: number;
  /** Vertices per side and spacing (1 / segments per tile). */
  n: number;
  step: number;
  /** Row-major (z, then x) vertex heights. */
  heights: Float32Array;
  /** Height at any world point (bilinear between vertices; clamped to the rectangle). */
  heightAt(x: number, z: number): number;
}

/**
 * Heights of a square rectangle of tiles at `segments` vertices per tile (docs/RENDER_3D.md: 4; 3 on low quality).
 * `rect.w` must equal `rect.h`.
 */
export function buildHeightfield(world: World, rect: TileRect, viewpoint: { x: number; y: number }, segments = 4): Heightfield {
  const f = tileField(world, rect, viewpoint);
  const rivers = riverBuckets(world, rect);
  const { bed, core, bank } = TERRAIN.river;
  const n = rect.w * segments + 1;
  const step = 1 / segments;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const pz = rect.y0 + j * step;
    for (let i = 0; i < n; i++) {
      const px = rect.x0 + i * step;
      let h = sampleTiles(f, f.height, px, pz) + sampleTiles(f, f.amp, px, pz) * terrainNoise(px, pz);
      const near = rivers.get(Math.floor(pz) * 65536 + Math.floor(px));
      if (near) {
        let d = Infinity;
        for (const s of near) d = Math.min(d, segmentDistance(s, px, pz));
        const k = 1 - smoothstep(core, bank, d);
        if (k > 0) h = Math.min(h, h + (bed - h) * k); // carve the channel, never raise
      }
      heights[j * n + i] = h;
    }
  }
  const x0 = rect.x0;
  const z0 = rect.y0;
  return {
    x0,
    z0,
    n,
    step,
    heights,
    heightAt(x, z) {
      const u = Math.min(Math.max((x - x0) / step, 0), n - 1);
      const v = Math.min(Math.max((z - z0) / step, 0), n - 1);
      const i = Math.min(Math.floor(u), n - 2);
      const k = Math.min(Math.floor(v), n - 2);
      const a = u - i;
      const b = v - k;
      const h = (ii: number, kk: number) => heights[kk * n + ii];
      return (h(i, k) * (1 - a) + h(i + 1, k) * a) * (1 - b) + (h(i, k + 1) * (1 - a) + h(i + 1, k + 1) * a) * b;
    },
  };
}
