import { describe, expect, it } from 'vitest';
import { parseH3m } from '../src/formats/h3m.ts';
import { TileIndex, describeTile } from '../src/model/tileinfo.ts';
import { blockMasks } from '../src/model/world.ts';
import { buildSodMap, sodHeroBody } from './builders.ts';

const mine = blockMasks(3, 2, { dx: -1, dy: 0 });

const world = parseH3m(
  buildSodMap({
    size: 36,
    levels: 2,
    tile: (x, y, z) => [z ? 6 : 2, 0, x === 9 ? 1 : 0, 0, y === 9 ? 3 : 0, 0, 0],
    templates: [
      { def: 'AVMore0.def', cls: 53, sub: 2, passable: [...mine.passable], visitable: [...mine.visitable] },
      { def: 'AH00_.def', cls: 34 },
      { def: 'AVZevnt0.def', cls: 26, passable: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff], visitable: [0, 0, 0, 0, 0, 0x80] },
    ],
    objects: [
      { x: 10, y: 8, z: 0, template: 0, body: (w) => w.u32(0xff) },
      { x: 4, y: 4, z: 1, template: 1, body: sodHeroBody('Gelu', 3, 7) },
      { x: 20, y: 20, z: 0, template: 2, body: (w) => w.u8(0).zeros(200) },
    ],
  }),
);

describe('TileIndex', () => {
  const index = new TileIndex(world, 0);

  it('maps template masks to tiles relative to the anchor', () => {
    // 3×2 mine anchored at 10,8 covers x 8–10, y 7–8; entrance bottom middle (9,8)
    expect(index.at(10, 8)).toHaveLength(1);
    expect(index.at(10, 8)[0]).toMatchObject({ anchor: true, blocked: true, visitable: false });
    expect(index.at(9, 8)[0]).toMatchObject({ anchor: false, visitable: true });
    expect(index.at(8, 7)[0]).toMatchObject({ blocked: true });
    expect(index.at(7, 8)).toEqual([]);
    expect(index.at(11, 8)).toEqual([]);
    expect(index.at(-1, 0)).toEqual([]);
    expect([...index.tiles()]).toHaveLength(7); // 6 mine tiles + event
  });

  it('keeps levels apart', () => {
    expect(new TileIndex(world, 1).at(10, 8)).toEqual([]);
  });
});

describe('describeTile', () => {
  const index = new TileIndex(world, 0);

  it('lists ground, objects with flags and the anchor of non-anchor tiles', () => {
    const lines = describeTile(index, 9, 9);
    expect(lines[0]).toBe('9, 9, 0 — tráva, čistá řeka, dlážděná cesta');
    expect(describeTile(index, 9, 8)[1]).toBe('Mine: Ore Pit — vlastník: nikdo — AVMore0.def, třída 53/2 @10,8 [vstup, blok]');
    expect(describeTile(index, 10, 8)[1]).toBe('Mine: Ore Pit — vlastník: nikdo — AVMore0.def, třída 53/2 [kotva, blok]');
    expect(describeTile(index, 20, 20)[1]).toContain('Event (skrytý)');
  });

  it('shows heroes on their tile', () => {
    const under = new TileIndex(world, 1);
    const lines = describeTile(under, 3, 4); // hero stands at anchor x - 1; the hero object itself also covers the tile
    expect(lines[0]).toBe('3, 4, 1 — podzemí');
    expect(lines).toContain('Hrdina Gelu (Zelený)');
    expect(describeTile(under, 4, 4)).not.toContain('Hrdina Gelu (Zelený)');
  });

  it('is empty outside the map', () => {
    expect(describeTile(index, 36, 0)).toEqual([]);
  });
});

describe('describeTile with owners (T19)', () => {
  it('names the owner of a flaggable object from a save', () => {
    const owned = { ...world, objects: world.objects.map((o, i) => (i === 0 ? { ...o, owner: 3 } : o)) };
    const index = new TileIndex(owned, 0);
    expect(describeTile(index, 10, 8)[1]).toContain('Ore Pit — vlastník: Zelený');
    const free = new TileIndex({ ...world, objects: world.objects.map((o, i) => (i === 0 ? { ...o, owner: 255 } : o)) }, 0);
    expect(describeTile(free, 10, 8)[1]).toContain('vlastník: nikdo');
    // the map gives the initial owner (T57); unknown only for objects without an owner field
    expect(describeTile(new TileIndex({ ...world, objects: world.objects.map((o) => ({ ...o, owner: undefined })) }, 0), 10, 8)[1]).not.toContain('vlastník');
  });
});
