/** HoMM2 maps (T93) over synthetic maps from `buildMp2`; the 97 original maps are covered by `tests/local/maps.test.ts`. */
import { describe, expect, it } from 'vitest';
import { loadWorldFile } from '../src/formats/loader.ts';
import { h2Mirror, h2Terrain, looksLikeMp2, parseMp2, readMp2 } from '../src/formats/mp2.ts';
import { minimapPixels } from '../src/render/minimap.ts';
import { OBJ } from '../src/model/h3objects.ts';
import { heroLabel } from '../src/model/heroes.ts';
import { townStations } from '../src/model/viewpoint.ts';
import { H2_CLASS, ICN, groupMp2Objects } from '../src/formats/mp2objects.ts';
import { Terrain, templateFootprint } from '../src/model/world.ts';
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
  objects: [
    { x: 13, y: 3, w: 3, type: 151, icn: 31, frame: 112, action: [12, 3] }, // gold mine (capture table)
    { x: 31, y: 30, w: 2, h: 2, type: 149, icn: 40, frame: 60, action: [30, 30] }, // lighthouse
    { x: 20, y: 25, w: 3, h: 2, type: 99, icn: 49, frame: 3, roof: true }, // deciduous trees, crowns as top parts
    { x: 24, y: 25, type: 155, icn: 46, frame: 13 }, // gold
    { x: 25, y: 25, type: 152, icn: 12, frame: 35 }, // monster 36: green dragon
    { x: 26, y: 25, type: 174, icn: 46, frame: 17 }, // random resource
    { x: 27, y: 25, type: 0, icn: 57, frame: 200, layer: 3 }, // untyped crack: terrain, not an object
    { x: 28, y: 25, type: 207, icn: 61, frame: 0 }, // sphinx (HoMM2 only)
  ],
  roads: [[2, 30], [3, 30], [4, 30]],
  streams: [[2, 31]],
  addons: 2,
});

describe('HoMM2 sprites for the 2D look (T101)', () => {
  it('objects keep their sprite parts, roads and flat details go to the ground', async () => {
    const w = await loadWorldFile('ostrovy.mp2', MAP);
    const tree = w.objects.find((o) => o.x === 20 && o.y === 25)!;
    const parts = tree.template.h2Parts!;
    expect(parts.filter((p) => !p.top).map((p) => [p.dx, p.dy])).toEqual([[-2, -1], [-1, -1], [0, -1], [-2, 0], [-1, 0], [0, 0]]);
    expect(parts.filter((p) => p.top).length).toBe(3); // crowns, drawn last
    expect(parts.slice(-3).every((p) => p.top)).toBe(true);
    expect(w.objects.find((o) => o.x === 24 && o.y === 25)!.template.h2Parts).toEqual([{ icn: 46, frame: 13, layer: 0, dx: 0, dy: 0 }]);
    const ground = (x: number, y: number) => w.h2Ground![y * 36 + x];
    expect(ground(3, 30)).toEqual([expect.objectContaining({ icn: ICN.ROAD })]);
    expect(ground(2, 31).length).toBe(1); // stream
    expect(ground(27, 25)).toEqual([{ icn: 57, frame: 200 }]); // the crack is painted on the ground
    expect(ground(28, 25)).toEqual([]);
  });

  it('terrain flags: bit 1 mirrors horizontally, bit 0 vertically', () => {
    expect([0, 1, 2, 3].map(h2Mirror)).toEqual([0, 2, 1, 3]);
  });

  it('minimap of a HoMM2 world uses the HoMM2 terrain colours', async () => {
    const w = await loadWorldFile('ostrovy.mp2', MAP);
    const px = minimapPixels(w, 0);
    expect(Array.from(px.subarray(0, 3))).toEqual([0x20, 0x54, 0xad]); // water at 0,0
    expect(Array.from(minimapPixels({ ...w, game: undefined }, 0).subarray(0, 3))).not.toEqual([0x20, 0x54, 0xad]);
  });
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
    expect(m.addons.length).toBeGreaterThanOrEqual(2);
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
    expect(w.tiles[0][30 * 36 + 3]).toMatchObject({ road: 1, river: 0 });
    expect(w.tiles[0][31 * 36 + 2]).toMatchObject({ road: 0, river: 1 });
    expect(w.objects.some((o) => o.template.objClass === OBJ.LIGHTHOUSE)).toBe(true);
    expect(w.heroes.map((h) => [h.name, h.x, h.y, h.owner, h.heroClass])).toEqual([['Thundax', 7, 7, 0, 12], ['Hrdina', 15, 9, 1, 5]]);
    expect(w.players?.map((p) => p.color)).toEqual([1, 0]);
    expect(parseMp2(MAP).name).toBe('Ostrovy');
  });

  it('names heroes and towns as HoMM2 does (T95)', async () => {
    const w = await loadWorldFile('ostrovy.mp2', MAP);
    expect(w.heroes.map((h) => heroLabel(h))).toEqual(['Thundax — Barbar [7, 7]', 'Hrdina — Kouzelník [15, 9]']);
    expect(townStations(w).map((t) => t.label)).toEqual(['Město rytířů [5, 6] — Modrý', 'Město nekromantů [20, 20]']);
  });

  it('groups sprite parts by UID into objects with HoMM3 classes (T94)', async () => {
    const w = await loadWorldFile('ostrovy.mp2', MAP);
    const at = (x: number, y: number) => w.objects.filter((o) => o.x === x && o.y === y).map((o) => [o.template.objClass, o.template.objSubclass]);
    expect(at(20, 25)).toEqual([[135, 0]]); // one forest object over 3 × 2 tiles, the crowns do not add a row
    expect(templateFootprint(w.objects.find((o) => o.x === 20 && o.y === 25)!.template)).toEqual({ w: 3, h: 2 });
    expect(at(24, 25)).toEqual([[OBJ.RESOURCE, 6]]);
    expect(at(25, 25)).toEqual([[OBJ.MONSTER, 26]]);
    expect(at(26, 25)).toEqual([[OBJ.RANDOM_RESOURCE, 0]]);
    expect(at(27, 25)).toEqual([]);
    expect(at(28, 25)).toEqual([[H2_CLASS.SPHINX, 0]]);
    expect(w.objects.filter((o) => o.template.objClass === OBJ.LIGHTHOUSE)).toMatchObject([{ x: 31, y: 30 }]);
  });

  it('gives a tile type under a building roof to the building, not to the tree below (T94)', () => {
    const m = readMp2(
      buildMp2({
        size: 36,
        objects: [
          { x: 12, y: 11, w: 3, h: 2, type: 100, icn: 32, frame: 1 }, // mountain behind the mine
          { x: 12, y: 12, w: 3, type: 151, icn: 32, frame: 112, action: [11, 12], roof: true }, // mine, roof over row 11
        ],
      }),
    );
    const objs = groupMp2Objects(m);
    expect(objs.map((o) => o.type)).toEqual([100, 151]);
  });
});
