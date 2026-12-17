/**
 * Underground (T56), pure data, no DOM:
 * - `caveLights`: lava pools (clusters of lava tiles and lava rivers) glow, torches stand by the entrances of towns,
 *   mines, dwellings and subterranean gates. The nearest `MAX_CAVE_LIGHTS` become dynamic point lights, every torch
 *   also gets a small flame; lava tiles glow in the terrain shader anyway.
 * - `caveCeiling`: ceiling heights over the built square — low over rock (terrain 9) and blocked mountain tiles, high
 *   over open passages, with stalactites hanging from it.
 */
import { objectCategory } from '../../model/h3objects.ts';
import { Terrain, templateTiles, tileAt, type World } from '../../model/world.ts';
import { mixSeed } from '../models/rng.ts';
import { valueNoise, type TileRect } from './heightmap.ts';

/** Dynamic light budget (docs/RENDER_3D.md: ≤ 8 point lights). */
export const MAX_CAVE_LIGHTS = 8;

export interface CaveLight {
  kind: 'lava' | 'torch';
  x: number;
  z: number;
  /** Height above the ground. */
  y: number;
  /** Relative strength (lava: by the size of the pool). */
  power: number;
}

const ENTRANCE = new Set(['town', 'mine', 'dwelling']);
const GATE_CLASS = 103;

/** Light sources around the viewer, nearest first; `all` includes those beyond the dynamic budget. */
export function caveLights(world: World, rect: TileRect, cx: number, cz: number): CaveLight[] {
  const out: CaveLight[] = [];
  // lava: 4×4 tile cells, one light per cell at the centroid of its lava
  const cell = 4;
  for (let y0 = rect.y0; y0 < rect.y0 + rect.h; y0 += cell) {
    for (let x0 = rect.x0; x0 < rect.x0 + rect.w; x0 += cell) {
      let n = 0, sx = 0, sz = 0;
      for (let y = y0; y < y0 + cell; y++) {
        for (let x = x0; x < x0 + cell; x++) {
          const t = tileAt(world, x, y, rect.z);
          if (t && (t.terrain === Terrain.Lava || t.river === 4)) (n++, (sx += x + 0.5), (sz += y + 0.5));
        }
      }
      if (n >= 2) out.push({ kind: 'lava', x: sx / n, z: sz / n, y: 0.8, power: Math.min(1, n / 8) });
    }
  }
  // torches either side of each entrance
  for (const o of world.objects) {
    if (o.z !== rect.z) continue;
    const cls = o.template.objClass;
    if (!ENTRANCE.has(objectCategory(cls)) && cls !== GATE_CLASS) continue;
    const door = templateTiles(o.template).find((t) => t.visitable);
    if (!door) continue;
    const x = o.x + door.dx + 0.5, z = o.y + door.dy + 0.5;
    if (x < rect.x0 - 2 || z < rect.y0 - 2 || x > rect.x0 + rect.w + 2 || z > rect.y0 + rect.h + 2) continue;
    out.push({ kind: 'torch', x: x - 0.55, z: z - 0.2, y: 0.9, power: 1 }, { kind: 'torch', x: x + 0.55, z: z - 0.2, y: 0.9, power: 1 });
  }
  return out.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
}

/** Ceiling height above the ground over open passages and over rock / mountains (tiles). */
export const CEILING = { open: 3.4, rock: 1.3, stalactite: 0.9 };

/**
 * Ceiling height (absolute y) per vertex of an `n × n` grid over `rect` with `step` spacing (same layout as the
 * heightfield), from the ground height `ground(x, z)`.
 */
export function caveCeiling(world: World, rect: TileRect, n: number, step: number, ground: (x: number, z: number) => number): Float32Array {
  const w = rect.w;
  // per-tile "lowness": rock terrain and blocked mountain tiles
  const low = new Float32Array(w * w);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const t = tileAt(world, rect.x0 + x, rect.y0 + y, rect.z);
      if (!t || t.terrain === Terrain.Rock) low[y * w + x] = 1;
    }
  }
  for (const o of world.objects) {
    if (o.z !== rect.z || objectCategory(o.template.objClass) !== 'mountain') continue;
    for (const t of templateTiles(o.template)) {
      const x = o.x + t.dx - rect.x0, y = o.y + t.dy - rect.y0;
      if (t.blocked && x >= 0 && y >= 0 && x < w && y < w) low[y * w + x] = Math.max(low[y * w + x], 0.8);
    }
  }
  // bilinear between tile centres
  const lowAt = (px: number, pz: number) => {
    const u = Math.min(Math.max(px - rect.x0 - 0.5, 0), w - 1.001);
    const v = Math.min(Math.max(pz - rect.y0 - 0.5, 0), w - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const at = (ii: number, jj: number) => low[Math.min(jj, w - 1) * w + Math.min(ii, w - 1)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const px = rect.x0 + i * step, pz = rect.y0 + j * step;
      const l = lowAt(px, pz);
      let h = CEILING.open + (CEILING.rock - CEILING.open) * l + 0.5 * valueNoise(px * 0.4, pz * 0.4, 31) + 0.2 * valueNoise(px * 1.3, pz * 1.3, 32);
      // stalactites: sparse sharp drops on a vertex lattice
      const s = mixSeed(Math.round(px * 4), Math.round(pz * 4), 33) / 4294967296;
      if (s > 0.985) h -= CEILING.stalactite * (0.5 + (s - 0.985) * 33);
      // the ceiling follows the ground (higher hills, higher ceiling), never below 1 tile above it
      const g = ground(px, pz);
      out[j * n + i] = Math.max(g + 1, g * 0.5 + h);
    }
  }
  return out;
}
