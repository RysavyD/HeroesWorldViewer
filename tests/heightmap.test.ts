import { describe, expect, it } from 'vitest';
import { Terrain, blockMasks, type MapObject, type Tile, type World } from '../src/model/world.ts';
import { TERRAIN, WATER_LEVEL, buildHeightfield, offMapLand, valueNoise } from '../src/render/terrain/heightmap.ts';

const SIZE = 30;

/** Grass world; water in columns x ≥ 22; a 3×2 mountain anchored at (12, 6); a road on row y = 20. */
function world(extra: MapObject[] = []): World {
  const tiles: Tile[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      tiles.push({
        terrain: x >= 22 ? Terrain.Water : Terrain.Grass,
        terrainFrame: 0,
        river: 0,
        riverFrame: 0,
        road: y === 20 && x < 20 ? 1 : 0,
        roadFrame: 0,
        mirror: 0,
      });
    }
  }
  const mountain: MapObject = { x: 12, y: 6, z: 0, template: { defName: 'm.def', ...blockMasks(3, 2), objClass: 134, objSubclass: 0, printPriority: 0 } };
  return { source: 'demo', name: 't', size: SIZE, levels: 1, tiles: [tiles], objects: [mountain, ...extra], heroes: [], notes: [] };
}

const rect = { x0: 0, y0: 0, w: SIZE, h: SIZE, z: 0 };
const centre = (x: number, y: number) => [x + 0.5, y + 0.5] as const;

describe('buildHeightfield', () => {
  const vp = { x: 5, y: 15 };
  const hf = buildHeightfield(world(), rect, vp);

  it('is deterministic and has the expected grid', () => {
    expect(hf.n).toBe(SIZE * 4 + 1);
    expect(buildHeightfield(world(), rect, vp).heights).toEqual(hf.heights);
  });

  it('the viewpoint and its neighbours are level at 0', () => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(hf.heightAt(...centre(vp.x + dx, vp.y + dy))).toBeCloseTo(0, 5);
  });

  it('water lies below the water level, deep water deeper than the shore, shoreline at the tile border', () => {
    expect(hf.heightAt(...centre(22, 10))).toBeLessThan(WATER_LEVEL);
    expect(hf.heightAt(...centre(27, 10))).toBeLessThan(hf.heightAt(...centre(22, 10)));
    expect(hf.heightAt(...centre(27, 10))).toBeCloseTo(TERRAIN.deep, 1);
    expect(hf.heightAt(22, 10.5)).toBeCloseTo(WATER_LEVEL, 1); // border between land x=21 and water x=22
    expect(hf.heightAt(...centre(20, 10))).toBeGreaterThan(WATER_LEVEL);
  });

  it('mountains lift the ground under their blocked tiles', () => {
    expect(hf.heightAt(...centre(11, 5))).toBeGreaterThan(0.6); // inside the 3×2 footprint (x 10..12, y 5..6)
    expect(Math.abs(hf.heightAt(...centre(16, 5)))).toBeLessThan(0.2); // away from it
  });

  it('roads are level (no noise)', () => {
    for (let x = 2; x < 18; x++) expect(hf.heightAt(...centre(x, 20))).toBeCloseTo(0, 5);
  });

  it('is continuous: no jumps between neighbouring vertices', () => {
    let max = 0;
    for (let j = 0; j < hf.n; j++) {
      for (let i = 1; i < hf.n; i++) max = Math.max(max, Math.abs(hf.heights[j * hf.n + i] - hf.heights[j * hf.n + i - 1]));
    }
    // 0.25 tile apart; the steepest place is a mountain edge (lift 0.8 over one tile, smoothstep slope 1.5×)
    expect(max).toBeLessThan(0.4);
  });

  it('heights depend only on world position, not on the rectangle', () => {
    const part = buildHeightfield(world(), { x0: 4, y0: 4, w: 10, h: 10, z: 0 }, vp);
    for (const [x, z] of [[6.25, 7.5], [9, 9], [12.75, 5.25]] as const) expect(part.heightAt(x, z)).toBeCloseTo(hf.heightAt(x, z), 5);
  });

  it('outside the map the edge land rises into hills (T54), buildings are levelled', () => {
    const edge = buildHeightfield(world(), { x0: -6, y0: -6, w: 12, h: 12, z: 0 }, { x: 3, y: 3 });
    expect(edge.heightAt(-3.5, -3.5)).toBeGreaterThanOrEqual(offMapLand(4) - 1e-6);
    expect(edge.heightAt(-4.5, -4.5)).toBeGreaterThan(edge.heightAt(-1.5, -1.5) - 0.3);
    const mine: MapObject = { x: 8, y: 26, z: 0, template: { defName: 'x.def', ...blockMasks(3, 2), objClass: 53, objSubclass: 0, printPriority: 0 } };
    const withMine = buildHeightfield(world([mine]), rect, vp);
    for (const [x, y] of [[6, 25], [7, 26], [8, 25]] as const) expect(withMine.heightAt(...centre(x, y))).toBeCloseTo(0, 5);
  });
});

describe('valueNoise', () => {
  it('stays in −1..1 and is smooth', () => {
    let prev = valueNoise(0, 0.3);
    for (let i = 1; i <= 400; i++) {
      const v = valueNoise(i * 0.01, 0.3);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(Math.abs(v - prev)).toBeLessThan(0.1);
      prev = v;
    }
  });
});
