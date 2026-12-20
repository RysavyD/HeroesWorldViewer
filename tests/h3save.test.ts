/**
 * Savegame reader over synthetic saves from `buildSave` (T22) — both layouts, every section we read.
 * Real saves never go into git; `tests/local/saves.test.ts` covers them on a PC that has them.
 */
import { describe, expect, it } from 'vitest';
import { HERO_LAYOUTS, currentPlayerOf, findHeroArray, findMapHeader, findSaveDate, findSavePlayers, parseH3Save } from '../src/formats/h3save.ts';
import { loadWorldFile, mergeSaveWithMap } from '../src/formats/loader.ts';
import { parseH3m } from '../src/formats/h3m.ts';
import { defaultHeroIndex } from '../src/model/heroes.ts';
import { blockMasks, templateTiles } from '../src/model/world.ts';
import { inspectBytes } from '../tools/inspect/lib.ts';
import { saveSections } from '../tools/inspect/save.ts';
import { buildHotaMap, buildSave, buildSodMap, gzip, savePlayerRecords, type TestSave, type TestSaveHero, type TestSaveTemplate } from './builders.ts';

const mine = blockMasks(3, 2, { dx: -1, dy: 0 });
const town = blockMasks(5, 3, { dx: -2, dy: 0 });
const dwelling = blockMasks(2, 1, { dx: 0, dy: 0 });

const TEMPLATES: TestSaveTemplate[] = [
  { def: 'AVLtree1.def', cls: 155 },
  { def: 'AVTgold0.def', cls: 79, sub: 6 },
  { def: 'AVCramp0.def', cls: 98, sub: 1, passable: [...town.passable], visitable: [...town.visitable] },
  { def: 'AVMore0.def', cls: 53, sub: 2, passable: [...mine.passable], visitable: [...mine.visitable] },
  { def: 'AVGelf0.def', cls: 17, sub: 15, passable: [...dwelling.passable], visitable: [...dwelling.visitable] },
  { def: 'AVXlths0.def', cls: 42 },
  { def: 'AVCtowx0.def', cls: 98, sub: 2, passable: [...town.passable], visitable: [...town.visitable] },
  // HotA monster template: the only tile is left of the anchor (T23)
  { def: 'AVWgnll0.def', cls: 54, sub: 98, passable: [0xff, 0xff, 0xff, 0xff, 0xff, 0xbf], visitable: [0, 0, 0, 0, 0, 0x40] },
];

const HEROES: TestSaveHero[] = [
  { name: 'Orrin' },
  { name: 'Valeska', pos: [4, 7, 1], owner: 1, heroClass: 1, army: [[14, 20], [-1, 0], [-1, 0], [19, 12]] },
  { name: 'Edric' },
  { name: 'Sylvia', pos: [20, 20, 0], owner: 0xff }, // unowned, stale position
  { name: 'Gen. Kendal', pos: [12, 3, 0], owner: 3 }, // campaign hero with a dot (kampan1.cgm)
  { name: 'Sorsha' },
  { name: 'Christian', pos: [30, 30, 0], owner: 0 },
  { name: 'Tyris' },
  { name: 'Ivor', pos: [15, 12, 0], owner: 0, heroClass: 2 },
];

function save(game: TestSave['game'], extra: Partial<TestSave> = {}): TestSave {
  return {
    game,
    size: 36,
    levels: 2,
    name: 'Uložená mapa',
    tile: (x, y, z) => [z ? 6 : (x + y) % 3 === 0 ? 8 : 2, (x * 7 + y) % 23, x === 9 ? 1 : 0, 0, y === 9 ? 3 : 0, 0, 0],
    templates: TEMPLATES,
    objects: [
      { x: 1, y: 1, z: 0, template: 0 },
      { x: 4, y: 4, z: 0, template: 1, removed: true }, // picked-up gold
      { x: 10, y: 7, z: 0, template: 2, owner: 0 },
      { x: 16, y: 4, z: 0, template: 3 },
      { x: 20, y: 9, z: 1, template: 4, owner: 3 },
      { x: 3, y: 30, z: 0, template: 5, owner: 1 },
      { x: 70 % 36, y: 25, z: 0, template: 3, owner: 0 },
      // T63: castle, capitol, mage guild 3 (with the implied lower levels)
      { x: 28, y: 13, z: 1, template: 6, owner: 3, buildings: [0, 1, 2, 7, 8, 9, 10, 11, 12, 13, 30].reduce((a, b) => a | (1n << BigInt(b)), 0n) },
      { x: 23, y: 31, z: 0, template: 7 },
    ],
    heroes: HEROES,
    players: {
      0: { heroes: [6, 8], selected: 8, kind: 3, towns: [0], resources: [15, 13, 22, 10, 10, 10, 17940] },
      1: { heroes: [1], kind: 0 },
      3: { heroes: [4], kind: 1, towns: [1] },
    },
    date: { month: 2, week: 3, day: 5 },
    ...extra,
  };
}

describe.each(['SoD', 'HotA'] as const)('synthetic %s save', (game) => {
  const data = buildSave(save(game));
  const { world, scan } = parseH3Save(data);

  it('reads the map header', () => {
    expect(findMapHeader(data)).toMatchObject({ offset: game === 'HotA' ? 0x5a : 0x2c, size: 36, levels: 2, name: 'Uložená mapa' });
    expect(world).toMatchObject({ source: 'h3save', name: 'Uložená mapa', size: 36, levels: 2 });
  });

  it('reads tiles of both levels', () => {
    expect(world.tiles[0][0]).toEqual({ terrain: 8, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 });
    expect(world.tiles[0][9 * 36 + 9]).toMatchObject({ terrain: 8, river: 1, road: 3 });
    expect(world.tiles[0][36 + 2].terrainFrame).toBe(15);
    expect(world.tiles[1][5].terrain).toBe(6);
  });

  it('reads templates and objects, leaves out removed ones and fixes the HotA monster', () => {
    expect(scan.objects).toBe(8);
    expect(world.objects.map((o) => [o.x, o.y, o.z, o.template.defName])).toEqual([
      [1, 1, 0, 'AVLtree1.def'],
      [10, 7, 0, 'AVCramp0.def'],
      [16, 4, 0, 'AVMore0.def'],
      [20, 9, 1, 'AVGelf0.def'],
      [3, 30, 0, 'AVXlths0.def'],
      [34, 25, 0, 'AVMore0.def'],
      [28, 13, 1, 'AVCtowx0.def'],
      [22, 31, 0, 'AVWgnll0.def'], // moved one tile left onto its only tile
    ]);
    expect(world.objects[1].template).toMatchObject({ objClass: 98, objSubclass: 1 });
    expect(templateTiles(world.objects[7].template)).toEqual([{ dx: 0, dy: 0, blocked: true, visitable: true }]);
    expect(world.notes).toContain('Příšer posunutých o dlaždici vlevo (šablona HotA): 1.');
    expect(world.notes.some((n) => n.includes('1 sebraných'))).toBe(true);
  });

  it('reads owners of mines, lighthouses, dwellings and towns', () => {
    expect(world.objects.map((o) => o.owner)).toEqual([undefined, 0, 0xff, 3, 1, 0, 3, undefined]);
    expect(Object.keys(scan.owned ?? {}).sort()).toEqual(['dwelling', 'mine', 'town']);
  });

  it('reads faction, fortification, capitol and mage guild of towns (T63)', () => {
    expect(world.objects[1].town).toMatchObject({ faction: 1, fort: 1, capitol: false, mageGuild: 0 });
    expect(world.objects[6].town).toMatchObject({ faction: 2, fort: 3, capitol: true, mageGuild: 3 });
    expect(world.objects.filter((o) => o.town)).toHaveLength(2);
  });

  it('reads heroes in the matching layout', () => {
    const arr = findHeroArray(data, 36)!;
    expect(arr.layout.game).toBe(game);
    expect(arr.records).toBe(HEROES.length);
    expect(arr.unowned).toBe(1);
    expect(world.heroes.map((h) => h.name)).toEqual(['Valeska', 'Gen. Kendal', 'Christian', 'Ivor']);
    expect(world.heroes[0]).toEqual({
      name: 'Valeska',
      x: 4,
      y: 7,
      z: 1,
      owner: 1,
      heroType: 1,
      heroClass: 1,
      army: [
        { slot: 0, creature: 14, count: 20 },
        { slot: 3, creature: 19, count: 12 },
      ],
    });
    const other = game === 'SoD' ? HERO_LAYOUTS.HotA : HERO_LAYOUTS.SoD;
    expect(findHeroArray(data, 36, [other])).toBeUndefined();
  });

  it('reads players, the player on turn and the date', () => {
    const players = findSavePlayers(data)!;
    expect(players.recordSize).toBe(game === 'HotA' ? 0x95 : 0x8f);
    expect(world.players?.filter((p) => p.alive).map((p) => p.color)).toEqual([0, 1, 3]);
    expect(world.players?.[0]).toMatchObject({ human: true, heroTypes: [6, 8], selectedHero: 8, towns: 1, resources: [15, 13, 22, 10, 10, 10, 17940] });
    expect(world.currentPlayer).toBe(0);
    expect(world.date).toEqual({ month: 2, week: 3, day: 5 });
    expect(findSaveDate(data)?.date).toEqual({ month: 2, week: 3, day: 5 });
    expect(world.heroes[defaultHeroIndex(world)].name).toBe('Ivor');
  });

  it('lists the sections in file order (inspect save map)', () => {
    expect(saveSections(data).map((s) => s.name)).toEqual([
      'magie',
      'hlavička mapy',
      'dlaždice',
      'šablony objektů',
      'objekty',
      'doly a majáky',
      'obydlí',
      'hráči',
      'města',
      'hrdinové',
      'datum',
    ]);
  });

  it('loads gzipped through the loader and inspect', async () => {
    const raw = await gzip(data);
    const w = await loadWorldFile('test.GM1', raw);
    expect(w.heroes).toHaveLength(4);
    expect(w.notes.some((n) => n.startsWith('Dlaždice nalezeny'))).toBe(true);
    const { report } = await inspectBytes('test.GM1', raw);
    expect(report).toMatchObject({ status: 'OK', kind: 'save', version: game, heroes: 4 });
  });
});

describe('save variants', () => {
  it('reads a campaign save (H3SVC)', async () => {
    const w = await loadWorldFile('kampan.cgm', await gzip(buildSave({ ...save('SoD'), campaign: true })));
    expect(w.objects).toHaveLength(8);
    expect(w.date).toEqual({ month: 2, week: 3, day: 5 });
  });

  it('accepts a u32 name length in the header (as in .h3m)', () => {
    expect(findMapHeader(buildSave({ ...save('SoD'), nameU32: true }))).toMatchObject({ offset: 0x2c, size: 36, name: 'Uložená mapa' });
  });

  it('without players and date the world still loads, the default hero falls back', () => {
    const { world } = parseH3Save(buildSave({ ...save('SoD'), players: undefined, date: undefined }));
    // empty player records still parse (everybody out of the game), but nobody is on turn
    expect(world.currentPlayer).toBeUndefined();
    expect(world.date).toBeUndefined();
    expect(world.notes).toContain('Datum nenalezeno.');
    expect(defaultHeroIndex(world)).toBe(0);
  });

  it('save objects win over the original map when merged', async () => {
    const saved = await loadWorldFile('test.GM1', await gzip(buildSave(save('SoD'))));
    const map = parseH3m(buildSodMap({ size: 36, levels: 2, templates: [{ def: 'AVLtree1.def', cls: 155 }], objects: [{ x: 1, y: 1, z: 0, template: 0 }] }));
    const merged = mergeSaveWithMap(saved, map);
    expect(merged.objects).toHaveLength(8);
    expect(merged.heroes).toHaveLength(4);
    expect(merged.tiles[0][0].terrain).toBe(8);
    expect(merged.currentPlayer).toBe(0);
  });

  it('a HotA save with highlands and wasteland merges with its HotA map (T83)', async () => {
    const tile = (x: number) => [x % 2 ? 10 : 11, 0, 0, 0, 0, 0, 0];
    const saved = await loadWorldFile('hota.GM1', await gzip(buildSave(save('HotA', { tile }))));
    expect(saved.tiles[0][3].terrain).toBe(10);
    expect(saved.tiles[0][4].terrain).toBe(11);
    const map = await loadWorldFile('hota.h3m', await gzip(buildHotaMap({ revision: 10, size: 36, levels: 2, templates: [{ def: 'AVLtree1.def', cls: 140, sub: 2 }], objects: [{ x: 5, y: 5, z: 0, template: 0 }] })));
    const merged = mergeSaveWithMap(saved, map);
    expect(merged.objects).toHaveLength(8); // the save's own object list wins (picked-up objects stay away)
    expect(merged.heroes).toHaveLength(4);
    expect(merged.tiles[0][3].terrain).toBe(10);
  });

  it('reads a HotA save from a HotA map as in hm1a (T83): terrain frames past 80, dwellings out of order, date marker', () => {
    // highlands and wasteland have up to 118 sprite frames; a second dwelling whose record comes first
    const tile = (x: number, y: number) => [x % 2 ? 10 : 11, (x * 13 + y) % 118, 0, 0, 0, 0, 0];
    const base = save('HotA');
    const objects = [...base.objects!, { x: 30, y: 2, z: 0, template: 4, owner: 0 }];
    const date = { month: 1, week: 1, day: 7 };
    const dateMarker = [0x1d, 0x00, 0x1e, 0x00, 0x01, 0x0a];
    const { world, scan } = parseH3Save(buildSave({ ...base, tile, objects, date, dateMarker, dwellingOrder: [1, 0] }));
    expect(scan.tileOffset).toBeDefined();
    expect(world.tiles[0][3]).toMatchObject({ terrain: 10, terrainFrame: 39 });
    const dwellings = world.objects.filter((o) => o.template.objClass === 17);
    expect(dwellings.map((o) => [o.x, o.owner])).toEqual([[20, 3], [30, 0]]);
    expect(world.date).toEqual(date);
  });
});

describe('player on turn', () => {
  it('falls back to the only human when no hero is selected', () => {
    const players = findSavePlayers(savePlayerRecords('SoD', { 0: { heroes: [9], kind: 0 }, 1: { heroes: [2], kind: 3 } }))!;
    expect(players.recordSize).toBe(0x8f);
    expect(currentPlayerOf(players.players)).toBe(1);
  });
});

describe('HotA town record faction (T83)', async () => {
  const { readSaveTown, TOWN_RECORD } = await import('../src/formats/h3save.ts');
  /** A HotA town record: faction byte, a name, then the built / effective building masks. */
  const record = (faction: number) => {
    const name = 'Port';
    const data = new Uint8Array(0x200);
    data[TOWN_RECORD.faction] = faction;
    data[TOWN_RECORD.hotaNameLength] = name.length;
    for (let i = 0; i < name.length; i++) data[TOWN_RECORD.hotaNameLength + 2 + i] = name.charCodeAt(i);
    const p = TOWN_RECORD.hotaNameLength + 2 + name.length + TOWN_RECORD.hotaAfterName;
    const v = new DataView(data.buffer);
    const built = (1n << 10n) | (1n << 8n) | (1n << 7n) | 1n | 2n; // hall, citadel, fort, guild 2
    v.setBigUint64(p, built, true);
    v.setBigUint64(p + 8, built | (1n << 13n), true);
    return data;
  };
  it('keeps the HotA factions 9–11 (cove, factory, bulwark), drops values past them', () => {
    for (const f of [0, 8, 9, 10, 11]) expect(readSaveTown(record(f), 0, 0x200, 'HotA')).toMatchObject({ faction: f, fort: 2, mageGuild: 2 });
    expect(readSaveTown(record(12), 0, 0x200, 'HotA')?.faction).toBeUndefined();
  });
});
