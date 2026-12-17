/**
 * Scattered ground detail (T53): grass tufts, reeds, dry grass and pebbles on free tiles, a set per terrain.
 * Deterministic from the tile hash (the same view always looks the same), dense near the viewer, sparse further,
 * none beyond `SCATTER_FAR` (fog and terrain detail take over). No DOM, tested in Node.
 *
 * Free tile = land, no road or river, not covered by any object (blocked or entrance tiles, flat objects too).
 */
import { Terrain, templateTiles, tileAt, type World } from '../../model/world.ts';
import { mixSeed } from '../models/rng.ts';
import type { TileRect } from './heightmap.ts';

export type ScatterKind = 'grass' | 'reed' | 'dry' | 'pebble';
export const SCATTER_KINDS: readonly ScatterKind[] = ['grass', 'reed', 'dry', 'pebble'];

/** Pieces per tile at full density, by terrain id (water and rock: nothing). */
export const SCATTER_DENSITY: Partial<Record<number, Partial<Record<ScatterKind, number>>>> = {
  [Terrain.Dirt]: { dry: 3, grass: 1, pebble: 2 },
  [Terrain.Sand]: { dry: 0.6, pebble: 1.5 },
  [Terrain.Grass]: { grass: 20, pebble: 0.4 },
  [Terrain.Snow]: { pebble: 0.8, dry: 0.4 },
  [Terrain.Swamp]: { reed: 6, grass: 4 },
  [Terrain.Rough]: { dry: 4, pebble: 3 },
  // HotA (T84): heath grass and stones on the highlands, dry tufts and grit on the wasteland
  [Terrain.Highlands]: { grass: 10, dry: 2, pebble: 2 },
  [Terrain.Wasteland]: { dry: 2.5, pebble: 3.5 },
  [Terrain.Subterranean]: { pebble: 2.5 },
  [Terrain.Lava]: { pebble: 2 },
};

/** Full density up to `SCATTER_NEAR` tiles from the viewer, thinning to 15 % at `SCATTER_FAR`, nothing beyond. */
export const SCATTER_NEAR = 8;
export const SCATTER_FAR = 18;
/** No pieces closer than this to the eye (they would fill the view). */
export const SCATTER_CLEAR = 0.7;

export function scatterFalloff(d: number): number {
  if (d <= SCATTER_NEAR) return 1;
  if (d >= SCATTER_FAR) return 0;
  return 1 - ((d - SCATTER_NEAR) / (SCATTER_FAR - SCATTER_NEAR)) * 0.85;
}

/** One piece: position on the map plane, yaw, scale and a 0–1 shade (colour variation). */
export interface ScatterPiece {
  x: number;
  z: number;
  rot: number;
  scale: number;
  shade: number;
  terrain: number;
}

/** Tiles of `rect` occupied by objects (1 = no scatter). */
export function occupiedTiles(world: World, rect: TileRect): Uint8Array {
  const w = rect.w;
  const out = new Uint8Array(w * w);
  for (const o of world.objects) {
    if (o.z !== rect.z) continue;
    for (const t of templateTiles(o.template)) {
      const x = o.x + t.dx - rect.x0;
      const y = o.y + t.dy - rect.y0;
      if (x >= 0 && y >= 0 && x < w && y < w) out[y * w + x] = 1;
    }
  }
  return out;
}

const rand = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Pieces by kind around the viewer (`cx`, `cz` = eye on the map plane), `density` multiplies the table. */
export function scatterPieces(world: World, rect: TileRect, cx: number, cz: number, density = 1): Map<ScatterKind, ScatterPiece[]> {
  const out = new Map<ScatterKind, ScatterPiece[]>(SCATTER_KINDS.map((k) => [k, []]));
  if (density <= 0) return out;
  const occupied = occupiedTiles(world, rect);
  for (let ty = 0; ty < rect.w; ty++) {
    for (let tx = 0; tx < rect.w; tx++) {
      const x = rect.x0 + tx, y = rect.y0 + ty;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cz);
      const f = scatterFalloff(d - 0.7) * density;
      if (f <= 0 || occupied[ty * rect.w + tx]) continue;
      const tile = tileAt(world, x, y, rect.z);
      if (!tile || tile.road || tile.river) continue;
      const set = SCATTER_DENSITY[tile.terrain];
      if (!set) continue;
      const r = rand(mixSeed(x, y, rect.z, 0x53c4));
      for (const kind of SCATTER_KINDS) {
        const per = (set[kind] ?? 0) * f;
        // whole pieces plus one more with the fractional probability
        const n = Math.floor(per) + (r() < per - Math.floor(per) ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const px = x + r(), pz = y + r();
          if (Math.hypot(px - cx, pz - cz) < SCATTER_CLEAR) continue;
          out.get(kind)!.push({ x: px, z: pz, rot: r() * Math.PI * 2, scale: 0.7 + 0.6 * r(), shade: r(), terrain: tile.terrain });
        }
      }
    }
  }
  return out;
}
