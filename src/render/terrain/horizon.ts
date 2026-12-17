/**
 * Beyond the built area (T54): the world does not end in grey fog.
 * - Off the map the edge tile continues: water → open sea, land → hills rising into distant mountains
 *   (user decision 2026-12-17). `tileOrEdge` is shared by the heightfield, terrain material and water.
 * - A low-detail ring of terrain from the edge of the built square out to `HORIZON_RADIUS`: coarse heights from the map
 *   (sea below the water level, gentle hills, mountains where the map has them), vertex colours by terrain.
 *   Objects keep their 24-tile reach; the ring is only terrain and silhouettes, fogged by the far fog stage.
 * No DOM; tested in Node.
 */
import { Terrain, type World } from '../../model/world.ts';
import { offMapLand, tileOrEdge, valueNoise, WATER_LEVEL } from './heightmap.ts';

export { offMapLand, tileOrEdge };

/** Ring outer radius in tiles (the far fog stage reaches the horizon colour about here). */
export const HORIZON_RADIUS = 250;

/** Terrain colours of the ring (sRGB), close to the terrain shader's averages. */
export const HORIZON_COLORS: Record<number, string> = {
  [Terrain.Dirt]: '#7a5e3e',
  [Terrain.Sand]: '#d0b480',
  [Terrain.Grass]: '#4a7a2c',
  [Terrain.Snow]: '#e4eaf0',
  [Terrain.Swamp]: '#4a5634',
  [Terrain.Rough]: '#8a7656',
  [Terrain.Subterranean]: '#5a4c3e',
  [Terrain.Lava]: '#3a302a',
  [Terrain.Water]: '#2e5a6e',
  [Terrain.Rock]: '#3a3634',
  [Terrain.Highlands]: '#5a6a36',
  [Terrain.Wasteland]: '#9a7452',
};
const MOUNTAIN_COLOR = '#6e665c';

/** Coarse mountain field: every mountain object (class 134) adds a bump of `MOUNTAIN_BUMP` tiles, radius 2.5. */
const MOUNTAIN_CLASS = 134;
const MOUNTAIN_BUMP = 1.6;

export interface HorizonRing {
  positions: Float32Array;
  /** sRGB 0..1 per vertex. */
  colors: Float32Array;
  index: Uint32Array;
}

/**
 * Polar ring around (`cx`, `cz`) from `inner` (inside the built square, matching its heights via `nearHeight` minus a
 * small offset so the detailed terrain wins) to `HORIZON_RADIUS`, radii spaced geometrically.
 */
export function horizonRing(
  world: World,
  z: number,
  cx: number,
  cz: number,
  inner: number,
  nearHeight: (x: number, z: number) => number,
  segments = 128,
  rings = 30,
): HorizonRing {
  // mountains near enough to matter
  const peaks: [number, number][] = [];
  for (const o of world.objects) {
    if (o.z === z && o.template.objClass === MOUNTAIN_CLASS && Math.hypot(o.x - cx, o.y - cz) < HORIZON_RADIUS) peaks.push([o.x - 0.5, o.y - 0.5]);
  }
  const mountain = (x: number, y: number) => {
    let m = 0;
    for (const [px, py] of peaks) {
      const d2 = (x - px) ** 2 + (y - py) ** 2;
      if (d2 < 36) m += Math.exp(-d2 / 6);
    }
    return Math.min(m, 2.5) * MOUNTAIN_BUMP;
  };
  const n = (rings + 1) * segments;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
  const ratio = Math.pow(HORIZON_RADIUS / inner, 1 / rings);
  for (let r = 0; r <= rings; r++) {
    const rad = inner * Math.pow(ratio, r);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const x = cx + Math.cos(a) * rad, y = cz + Math.sin(a) * rad;
      const i = r * segments + s;
      let h: number;
      let col: number[];
      const t = tileOrEdge(world, Math.floor(x), Math.floor(y), z);
      if (!t) {
        h = -1;
        col = rgb(HORIZON_COLORS[Terrain.Water]);
      } else if (t.tile.terrain === Terrain.Water) {
        h = WATER_LEVEL - 0.6; // under the far sea plane
        col = rgb(HORIZON_COLORS[Terrain.Water]);
      } else {
        // hills grow with distance from the viewer (silhouettes against the sky), plus mountains of the map
        const hills = 0.5 + 0.5 * valueNoise(x * 0.08, y * 0.08, 7) + 0.25 * valueNoise(x * 0.25, y * 0.25, 8);
        const m = t.beyond ? 0 : mountain(x, y);
        const off = t.beyond ? offMapLand(t.beyond) * (0.6 + 0.8 * hills) + t.beyond * 0.04 * hills : 0;
        h = 0.05 + hills * (0.15 + rad / 60) + m + off + (t.tile.terrain === Terrain.Rock ? 0.8 : 0);
        col = rgb(HORIZON_COLORS[t.tile.terrain] ?? HORIZON_COLORS[Terrain.Dirt]);
        const k = Math.min(1, (m + off * 0.5) / 3);
        if (k > 0) col = col.map((c, j) => c + (rgb(MOUNTAIN_COLOR)[j] - c) * k);
      }
      // blend into the detailed terrain at the inner edge (slightly below it, so the detailed mesh wins)
      if (r <= 1) h = nearHeight(x, y) - 0.06;
      else if (r === 2) h = (h + nearHeight(x, y) - 0.06) / 2;
      positions.set([x, h, y], i * 3);
      colors.set(col, i * 3);
    }
  }
  const index = new Uint32Array(rings * segments * 6);
  let o = 0;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * segments + s, b = r * segments + ((s + 1) % segments);
      const c = a + segments, d = b + segments;
      index.set([a, b, c, b, d, c], o); // counter-clockwise seen from above
      o += 6;
    }
  }
  return { positions, colors, index };
}
