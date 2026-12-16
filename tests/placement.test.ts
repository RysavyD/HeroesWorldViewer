import { describe, expect, it } from 'vitest';
import { blockMasks, templateTiles, type MapObject, type ObjectTemplate } from '../src/model/world.ts';
import { AVAILABLE_GENERATORS, catalogClasses, catalogEntry, isAvailable } from '../src/render/models/catalog.ts';
import { facing, placeObject, snapRotation } from '../src/render/models/placement.ts';
import { loadCategory } from '../src/render/models/registry.ts';

function tpl(w: number, h: number, visit?: { dx: number; dy: number }, cls = 135): ObjectTemplate {
  return { defName: 'x.def', ...blockMasks(w, h, visit), objClass: cls, objSubclass: 0, printPriority: 0 };
}
const obj = (template: ObjectTemplate, x = 10, y = 20): MapObject => ({ x, y, z: 0, template });

/** Every piece's centre lies on a tile the template occupies. */
function insideFootprint(o: MapObject, px: number, pz: number): boolean {
  return templateTiles(o.template).some((t) => Math.floor(px) === o.x + t.dx && Math.floor(pz) === o.y + t.dy);
}

describe('placeObject — scatter', () => {
  it('one piece per blocked tile at density 1, inside the footprint, deterministic', () => {
    const o = obj(tpl(3, 2));
    const pieces = placeObject(o, { layout: 'scatter', rotation: 'random', height: 2, density: 1 });
    expect(pieces).toHaveLength(6);
    for (const p of pieces) expect(insideFootprint(o, p.x, p.z)).toBe(true);
    expect(placeObject(o, { layout: 'scatter', rotation: 'random', height: 2, density: 1 })).toEqual(pieces);
    expect(placeObject(obj(tpl(3, 2), 11), { layout: 'scatter', rotation: 'random', height: 2, density: 1 })).not.toEqual(pieces);
  });

  it('density adds pieces, entrances stay free', () => {
    const o = obj(tpl(3, 2, { dx: -1, dy: 0 }));
    const pieces = placeObject(o, { layout: 'scatter', rotation: 'random', height: 2, density: 2 });
    expect(pieces).toHaveLength(12 - 2); // the entrance tile (blocked + visitable) is skipped
    for (const p of pieces) {
      expect(insideFootprint(o, p.x, p.z)).toBe(true);
      expect(Math.floor(p.x) === o.x - 1 && Math.floor(p.z) === o.y).toBe(false);
    }
  });

  it('drops pieces next to the viewer and uses heightAt', () => {
    const o = obj(tpl(1, 1));
    expect(placeObject(o, { layout: 'scatter', rotation: 'random', height: 1 }, { viewer: { x: 10.5, z: 20.5 }, clearance: 0.6 })).toEqual([]);
    const [p] = placeObject(o, { layout: 'scatter', rotation: 'random', height: 1 }, { heightAt: () => 2 });
    expect(p.y).toBeCloseTo(2);
    // on a slope the base sits at the lowest point under the footprint (never floats)
    const [q] = placeObject(o, { layout: 'scatter', rotation: 'random', height: 1 }, { heightAt: (x, z) => x + z });
    const half = ((q.w * q.scale) / 2) * 0.7;
    expect(q.y).toBeCloseTo(q.x + q.z - 2 * half);
  });
});

describe('placeObject — float and subclass params', () => {
  it('floating pieces stay on the water surface, not on the bottom', async () => {
    const { WATER_LEVEL } = await import('../src/render/terrain/heightmap.ts');
    const [p] = placeObject(obj(tpl(1, 1)), { layout: 'single', rotation: 'fixed', height: 0.3, float: -0.05 }, { heightAt: () => -0.6 });
    expect(p.y).toBeCloseTo(WATER_LEVEL - 0.05);
    const [q] = placeObject(obj(tpl(1, 1)), { layout: 'single', rotation: 'fixed', height: 0.3, float: -0.05 }, { heightAt: () => 0.2 });
    expect(q.y).toBeCloseTo(0.2);
  });

  it('resource piles get their type from the subclass, random resources pick from the seed', async () => {
    const { catalogEntry, pieceParams } = await import('../src/render/models/catalog.ts');
    const piece = { w: 1, d: 1, height: 0.45 };
    expect(pieceParams(catalogEntry(79), piece, 5)).toMatchObject({ w: 1, h: 1, height: 0.45, kind: 5 });
    expect(pieceParams(catalogEntry(76), piece, 0)).toMatchObject({ kind: -1 });
  });
});

describe('placeObject — buildings', () => {
  it('pass the entrance as local x and stay even when the hero stands in the gate', () => {
    // town 5×3 with the gate in the middle of the bottom row (anchor = bottom-right tile)
    const t = tpl(5, 3, { dx: -2, dy: 0 }, 98);
    const o = obj(t, 10, 20);
    const rule = { layout: 'single' as const, rotation: 'fixed' as const, height: 3.4, scale: [1, 1] as [number, number] };
    const [p] = placeObject(o, rule, { viewer: { x: 8.5, z: 20.5 }, clearance: 0.6 });
    expect(p).toBeDefined();
    expect(p.gate).toBeCloseTo(0);
    expect(p.z + p.d / 2 - 0.5).toBeCloseTo(20.5); // the gate row is the front (south) row
    const [q] = placeObject(obj(tpl(2, 1, { dx: 0, dy: 0 }, 17), 4, 4), rule);
    expect(q.gate).toBeCloseTo(0.5); // V on the anchor (right) tile
  });
});

describe('placeObject — single', () => {
  it('one piece over the footprint, centred', () => {
    const [p] = placeObject(obj(tpl(5, 3), 10, 20), { layout: 'single', rotation: 'fixed', height: 3 });
    expect(p.x).toBeCloseTo(8.5); // columns 6..10
    expect(p.z).toBeCloseTo(19.5); // rows 18..20
    expect([p.w, p.d, p.height]).toEqual([5, 3, 3]);
    expect(p.rotation).toBe(0);
  });

  it('faces the entrance; oblong footprints only turn by 180°', () => {
    // 3×3 block with the entrance below the bottom-left corner → faces south-west, snapped to a quarter turn
    const square = tpl(3, 3);
    square.visitable[5] |= 0x80 >> 2; // entrance in the bottom row, left column (dx = -2): inside the footprint
    const [a] = placeObject(obj(square), { layout: 'single', rotation: 'entrance', height: 1 });
    expect(a.rotation % (Math.PI / 2)).toBeCloseTo(0);
    // a town (5×3) with its gate in the bottom row centre faces south
    const town = tpl(5, 3, { dx: -2, dy: 0 });
    const [t] = placeObject(obj(town), { layout: 'single', rotation: 'entrance', height: 3 });
    expect(t.rotation).toBeCloseTo(0);
  });

  it('rotation helpers', () => {
    expect(facing(0, 1)).toBeCloseTo(0); // south
    expect(facing(1, 0)).toBeCloseTo(Math.PI / 2); // east
    expect(snapRotation(Math.PI / 2 + 0.2, 5, 3)).toBeCloseTo(Math.PI); // oblong: 0 or π
    expect(snapRotation(Math.PI / 2 + 0.2, 2, 2)).toBeCloseTo(Math.PI / 2);
    expect(snapRotation(-0.1, 2, 2)).toBeCloseTo(0);
  });

  it('objects that block nothing (resources) still get a piece on their anchor', () => {
    const t = tpl(1, 1, { dx: 0, dy: 0 });
    t.passable.fill(0xff); // nothing blocked, only visitable
    const [p] = placeObject(obj(t), { layout: 'single', rotation: 'random', height: 0.5 });
    expect([p.x, p.z]).toEqual([10.5, 20.5]);
  });
});

describe('catalog', () => {
  it('covers the first set of classes from docs/OBJECT_STATS.md', () => {
    const first = [134, 147, 136, 210, 135, 155, 199, 137, 76, 79, 101, 29, 12, 150, 211, 119, 153, 120, 129, 131, 133, 206, 207, 208, 209, 53, 98, 77, 54, 72, 73, 74, 75];
    const classes = new Set(catalogClasses());
    for (const c of first) expect(classes.has(c), `class ${c}`).toBe(true);
    for (const c of classes) expect(catalogEntry(c).height).toBeGreaterThan(0);
    expect(catalogEntry(9999).generator).toBe('placeholder');
    expect(isAvailable('placeholder')).toBe(false);
  });

  it('every available generator is exported by its chunk', async () => {
    for (const [id, category] of Object.entries(AVAILABLE_GENERATORS)) {
      const gens = await loadCategory(category);
      expect(gens.has(id), `${id} in chunk ${category}`).toBe(true);
    }
  });
});

describe('coverage (inspect)', () => {
  it('counts upright objects with an available generator, flat and hidden ones stay out', async () => {
    const { collectCoverage } = await import('../tools/inspect/coverage.ts');
    const world = {
      objects: [obj(tpl(1, 1, undefined, 147)), obj(tpl(3, 2, undefined, 135)), obj(tpl(3, 2, undefined, 135), 40), obj(tpl(2, 2, undefined, 126))],
    } as unknown as import('../src/model/world.ts').World;
    const c = collectCoverage([world]);
    expect([c.objects, c.covered, c.flat]).toEqual([3, 3, 1]);
    expect(c.percent).toBeCloseTo(100);
    expect(c.rows[0]).toMatchObject({ cls: 135, count: 2, covered: true, generator: 'tree.broadleaf' });
    expect(collectCoverage([world], { x: 10, y: 20, z: 0, r: 5 }).objects).toBe(2);
  });
});
