import { describe, expect, it } from 'vitest';
import { Terrain, type Tile, type World } from '../src/model/world.ts';
import { TERRAIN, WATER_LEVEL, buildHeightfield } from '../src/render/terrain/heightmap.ts';
import { NETWORK_OFFSET, networkSegments, segmentDistance } from '../src/render/terrain/network.ts';

const SIZE = 20;

/** Grass world with tiles marked in `river`/`road` maps (key "x,y" → type). */
function world(rivers: Record<string, number> = {}, roads: Record<string, number> = {}): World {
  const tiles: Tile[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      tiles.push({ terrain: Terrain.Grass, terrainFrame: 0, river: rivers[`${x},${y}`] ?? 0, riverFrame: 0, road: roads[`${x},${y}`] ?? 0, roadFrame: 0, mirror: 0 });
    }
  }
  return { source: 'demo', name: 't', size: SIZE, levels: 1, tiles: [tiles], objects: [], heroes: [], notes: [] };
}
const rect = { x0: 0, y0: 0, w: SIZE, h: SIZE, z: 0 };
const line = (pts: [number, number][], type = 1) => Object.fromEntries(pts.map(([x, y]) => [`${x},${y}`, type]));

describe('networkSegments', () => {
  it('connects orthogonal neighbours once, roads shifted half a tile down', () => {
    const segs = networkSegments(world({}, line([[3, 3], [4, 3], [5, 3]], 2)), rect, 'road');
    expect(segs).toHaveLength(2);
    expect(segs[0]).toEqual({ ax: 3.5, az: 3.5 + NETWORK_OFFSET.road, bx: 4.5, bz: 4, type: 2 });
  });

  it('uses a diagonal only where the corner is not joined orthogonally', () => {
    const diagonal = networkSegments(world(line([[3, 3], [4, 4]])), rect, 'river');
    expect(diagonal).toEqual([{ ax: 3.5, az: 3.5, bx: 4.5, bz: 4.5, type: 1 }]);
    const corner = networkSegments(world(line([[3, 3], [4, 3], [4, 4]])), rect, 'river');
    expect(corner).toHaveLength(2); // east + south, no diagonal
  });

  it('a lonely tile becomes a dot', () => {
    expect(networkSegments(world(line([[7, 7]])), rect, 'river')).toEqual([{ ax: 7.5, az: 7.5, bx: 7.5, bz: 7.5, type: 1 }]);
  });

  it('segmentDistance', () => {
    const s = { ax: 0, az: 0, bx: 2, bz: 0, type: 1 };
    expect(segmentDistance(s, 1, 1)).toBeCloseTo(1);
    expect(segmentDistance(s, 3, 0)).toBeCloseTo(1);
    expect(segmentDistance({ ...s, bx: 0 }, 0, 2)).toBeCloseTo(2);
  });
});

describe('heightfield with rivers', () => {
  const river = line(Array.from({ length: 12 }, (_, y) => [10, y] as [number, number]));
  const hf = buildHeightfield(world(river), rect, { x: 3, y: 15 });

  it('carves a channel below the water level along the river, banks rise back', () => {
    for (let y = 1; y < 11; y++) expect(hf.heightAt(10.5, y + 0.5)).toBeLessThan(WATER_LEVEL);
    expect(hf.heightAt(10.5, 5.5)).toBeCloseTo(TERRAIN.river.bed, 1);
    expect(hf.heightAt(11.5, 5.5)).toBeGreaterThan(WATER_LEVEL);
    expect(hf.heightAt(10.5, 16.5)).toBeGreaterThan(WATER_LEVEL); // past the river's end
  });

  it('dry land never dips under the water level (no puddles)', () => {
    const dry = buildHeightfield(world(), rect, { x: 3, y: 15 });
    // inside the map (its edge sinks towards the off-map fog on purpose)
    let min = Infinity;
    for (let z = 0.5; z <= SIZE - 0.5; z += 0.25) for (let x = 0.5; x <= SIZE - 0.5; x += 0.25) min = Math.min(min, dry.heightAt(x, z));
    expect(min).toBeGreaterThanOrEqual(0);
  });
});
