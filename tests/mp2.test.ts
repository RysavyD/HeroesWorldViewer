/** HoMM2 maps (T93) over synthetic maps from `buildMp2`; the 97 original maps are covered by `tests/local/maps.test.ts`. */
import { describe, expect, it } from 'vitest';
import { loadWorldFile } from '../src/formats/loader.ts';
import { h2Terrain, looksLikeMp2, parseMp2, readMp2 } from '../src/formats/mp2.ts';
import { OBJ } from '../src/model/h3objects.ts';
import { Terrain } from '../src/model/world.ts';
import { buildMp2, buildSodMap } from './builders.ts';

const MAP = buildMp2({
  size: 36,
  name: 'Ostrovy',
  kingdoms: [0, 2],
  terrain: (x, y) => (x < 3 ? 5 : y < 2 ? 420 : x === 10 ? 370 : 40),
  towns: [
    { x: 5, y: 6, race: 0, castle: true, owner: 0, name: 'Ironfist', mageGuild: 2 },
    { x: 20, y: 20, race: 5, owner: 0xff },
  ],
  captures: [{ x: 12, y: 3, type: 6 }, { x: 30, y: 30, type: 0x64 }, { x: 8, y: 8, type: 0x65 }],
  heroes: [{ x: 7, y: 7, color: 2, race: 1, name: 'Thundax', army: [[3, 12]] }, { x: 15, y: 9, color: 0, race: 4 }],
  rumors: ['Na severu je zlato.'],
  addons: 2,
});

describe('HoMM2 map (T93)', () => {
  it('is recognized by its magic and size, not an .h3m', () => {
    expect(looksLikeMp2(MAP)).toBe(true);
    expect(looksLikeMp2(buildSodMap({ size: 36, levels: 1, templates: [], objects: [] }))).toBe(false);
  });

  it('reads the header, tiles, addons, tables and info blocks up to the trailer', () => {
    const m = readMp2(MAP);
    expect(m).toMatchObject({ name: 'Ostrovy', size: 36, difficulty: 1, lastUid: 1234, blocks: 5, matchedBlocks: 4 });
    expect(m.kingdoms).toEqual([true, false, true, false, false, false]);
    expect(m.addons).toHaveLength(2);
    expect(m.towns[0]).toMatchObject({ x: 5, y: 6, race: 0, castle: true, owner: 0, name: 'Ironfist', mageGuild: 2, castleBuilt: true });
    expect(m.heroes[0]).toMatchObject({ x: 7, y: 7, color: 2, race: 1, name: 'Thundax', army: [{ slot: 0, creature: 3, count: 12 }] });
    expect(() => readMp2(new Uint8Array([...MAP, 0]))).toThrow(/navíc/);
  });

  it('maps terrain sprite ranges to terrains', () => {
    expect([5, 40, 100, 150, 210, 300, 330, 370, 420].map(h2Terrain)).toEqual([
      Terrain.Water, Terrain.Grass, Terrain.Snow, Terrain.Swamp, Terrain.Lava, Terrain.Sand, Terrain.Dirt, Terrain.Wasteland, Terrain.Sand,
    ]);
  });

  it('becomes a one-level world with HoMM3 towns, mines and heroes in HoMM3 colors', async () => {
    const w = await loadWorldFile('ostrovy.mp2', MAP);
    expect(w).toMatchObject({ source: 'mp2', game: 'h2', size: 36, levels: 1 });
    expect(w.tiles[0][3 * 36 + 0].terrain).toBe(Terrain.Water);
    expect(w.tiles[0][3 * 36 + 10].terrain).toBe(Terrain.Wasteland);
    const towns = w.objects.filter((o) => o.template.objClass === OBJ.TOWN);
    expect(towns.map((o) => [o.x, o.y, o.owner, o.town?.faction, o.town?.fort])).toEqual([[7, 6, 1, 0, 1], [22, 20, 0xff, 4, 0]]);
    expect(w.objects.filter((o) => o.template.objClass === OBJ.MINE)).toMatchObject([{ x: 13, y: 3, template: { objSubclass: 6 } }]);
    expect(w.objects.some((o) => o.template.objClass === OBJ.LIGHTHOUSE)).toBe(true);
    expect(w.heroes.map((h) => [h.name, h.x, h.y, h.owner, h.heroClass])).toEqual([['Thundax', 7, 7, 0, 12], ['kouzelník', 15, 9, 1, 5]]);
    expect(w.players?.map((p) => p.color)).toEqual([1, 0]);
    expect(parseMp2(MAP).name).toBe('Ostrovy');
  });
});
