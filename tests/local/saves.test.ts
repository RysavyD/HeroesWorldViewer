/**
 * Regression tests over real savegames in `local/reference/**` (not in git — copyright). On a PC
 * without them the suite is skipped. Every save must yield terrain, objects and heroes on its own,
 * without the original .h3m. Run with `npm run test:local`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWorldFile, mergeSaveWithMap } from '../../src/formats/loader.ts';
import { defaultHeroIndex } from '../../src/model/heroes.ts';
import { OBJ } from '../../src/model/h3objects.ts';
import { shiftedMonster } from '../../src/formats/h3save.ts';

const ROOT = process.env.HWV_SAVES ?? 'local/reference';

function findSaves(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'm7' ? [] : findSaves(p); // m7: HoMM2 saves (.GM1 too)
    return /\.(gm\d|cgm)$/i.test(n) ? [p] : [];
  });
}

const saves = findSaves(ROOT);

describe.skipIf(!saves.length)(`real saves in ${ROOT}`, () => {
  it.each(saves.map((p) => [relative(ROOT, p), p]))('%s', async (_name, path) => {
    const world = await loadWorldFile(path, new Uint8Array(readFileSync(path)));
    expect(world.source).toBe('h3save');
    expect(world.notes.some((n) => n.startsWith('Dlaždice nalezeny'))).toBe(true);
    expect(world.objects.length).toBeGreaterThan(0);
    expect(world.heroes.length).toBeGreaterThan(0);
    // T16: players, player on turn, date; T21: the default hero belongs to the player on turn
    expect(world.players?.filter((p) => p.human)).toHaveLength(1);
    expect(world.currentPlayer).toBeDefined();
    expect(world.date).toBeDefined();
    expect(world.heroes[defaultHeroIndex(world)].owner).toBe(world.currentPlayer);
    // T19: every flaggable object has an owner from the save; towns per color match the player records
    const flaggableClasses: number[] = [OBJ.MINE, OBJ.LIGHTHOUSE, OBJ.CREATURE_GENERATOR1, OBJ.CREATURE_GENERATOR4, OBJ.TOWN];
    const flaggable = world.objects.filter((o) => flaggableClasses.includes(o.template.objClass));
    expect(flaggable.every((o) => o.owner !== undefined)).toBe(true);
    for (const p of world.players ?? []) {
      expect(world.objects.filter((o) => o.template.objClass === OBJ.TOWN && o.owner === p.color)).toHaveLength(p.towns ?? 0);
    }
    // T23: no monster template left with its only tile beside the anchor
    expect(world.objects.some((o) => shiftedMonster(o.template))).toBe(false);
    for (const o of world.objects) {
      expect(o.x).toBeLessThan(world.size + 8);
      expect(o.y).toBeLessThan(world.size + 8);
      expect(o.z).toBeLessThan(world.levels);
    }
  });
});

/** Rozdílové páry T15: obsazení dolu (p4a → p4b, h4a → h4b) přidá právě jeden důl hráče na tahu. */
describe.skipIf(!saves.length)('captured mine in T15 pairs', () => {
  const pairs = [['t15/hd/p4a.gm1', 't15/hd/p4b.gm1'], ['t15/hota/h4a.GM1', 't15/hota/h4b.GM1']].filter(([a, b]) => existsSync(join(ROOT, a)) && existsSync(join(ROOT, b)));
  it.each(pairs)('%s → %s', async (a, b) => {
    const load = async (n: string) => loadWorldFile(n, new Uint8Array(readFileSync(join(ROOT, n))));
    const [before, after] = [await load(a), await load(b)];
    const mines = (w: typeof before) => w.objects.filter((o) => o.template.objClass === OBJ.MINE && o.owner === w.currentPlayer);
    expect(mines(after).length).toBe(mines(before).length + 1);
  });
});

/**
 * T82/T83: reference saves from HotA maps (HotA 1.8.1, `local/reference/m6/notes.txt`). hm1a → hm1b on The Great
 * Wasteland (Cove, Miriam): took the sawmill and the ore pit, picked up gold and mercury. hm2a/hm2b on Paradise Lost
 * (Factory, Agar).
 */
const M6 = join(ROOT, 'm6');
describe.skipIf(!existsSync(join(M6, 'hm1b.GM1')))('HotA saves from HotA maps (T83)', () => {
  const load = async (n: string) => loadWorldFile(n, new Uint8Array(readFileSync(join(M6, n))));
  const at = (w: Awaited<ReturnType<typeof load>>, cls: number, x: number, y: number) => w.objects.find((o) => o.template.objClass === cls && o.x === x && o.y === y && o.z === 0);
  const hero = (w: Awaited<ReturnType<typeof load>>) => w.heroes.find((h) => h.owner === w.currentPlayer)!;

  it('hm1a → hm1b: hero moved, mines taken, resources picked up, terrain unchanged', async () => {
    const [a, b] = [await load('hm1a.GM1'), await load('hm1b.GM1')];
    expect(hero(a)).toMatchObject({ name: 'Miriam', x: 4, y: 67, z: 0 });
    expect(hero(b)).toMatchObject({ name: 'Miriam', x: 10, y: 65, z: 0 });
    expect(at(a, OBJ.TOWN, 6, 67)).toMatchObject({ owner: 0, town: { faction: 9 } });
    for (const [x, y] of [[17, 67], [14, 65]]) {
      expect(at(a, OBJ.MINE, x, y)?.owner).toBe(0xff);
      expect(at(b, OBJ.MINE, x, y)?.owner).toBe(0);
    }
    for (const [x, y] of [[6, 68], [5, 70]]) {
      expect(at(a, OBJ.RESOURCE, x, y)).toBeDefined();
      expect(at(b, OBJ.RESOURCE, x, y)).toBeUndefined();
    }
    expect(b.tiles).toEqual(a.tiles.map((l) => l.map((t) => expect.objectContaining({ terrain: t.terrain }))));
    expect(a.tiles[0].some((t) => t.terrain === 10) && a.tiles[0].some((t) => t.terrain === 11)).toBe(true);
  });

  it('hm2a → hm2b: Factory town of the player on turn', async () => {
    const [a, b] = [await load('hm2a.GM1'), await load('hm2b.GM1')];
    expect(hero(a)).toMatchObject({ name: 'Agar', x: 17, y: 56, z: 0 });
    expect(hero(b)).toMatchObject({ name: 'Agar', x: 3, y: 58, z: 0 });
    expect(b.date).toEqual({ month: 1, week: 1, day: 5 });
    expect(at(b, OBJ.TOWN, 19, 55)).toMatchObject({ owner: b.currentPlayer, town: { faction: 10 } });
  });
});

/** T98: fheroes2 1.1.14 saves from local/reference/m7 (notes.txt there): Skirmish as the Knight, River Crossing. */
const M7 = join(ROOT, 'm7');
describe.skipIf(!existsSync(join(M7, 'h2b.sav')))('fheroes2 saves (T98)', () => {
  const load = (n: string) => loadWorldFile(n, new Uint8Array(readFileSync(join(M7, n))));
  const heroes = (w: Awaited<ReturnType<typeof load>>) => w.heroes.map((h) => `${h.name} ${h.x},${h.y} ${h.owner}`);

  it('h2a and h2b: Sir Gallant (blue) moved, yellow got a second hero', async () => {
    const a = await load('h2a.sav');
    const b = await load('h2b.sav');
    expect(a).toMatchObject({ source: 'fh2save', name: 'Skirmish', size: 36, date: { month: 1, week: 1, day: 1 } });
    expect(heroes(a)).toEqual(['Sir Gallant 24,13 1', 'Luna 9,22 2']);
    expect(b.date).toEqual({ month: 1, week: 1, day: 4 });
    expect(heroes(b)).toEqual(['Sir Gallant 20,12 1', 'Luna 6,21 2', 'Gem 22,26 2']);
    expect(b.tiles[0].map((t) => t.terrain)).toEqual(a.tiles[0].map((t) => t.terrain));
  });

  it('h2c: River Crossing as red, heroes in the castles', async () => {
    const c = await load('h2c.sav');
    expect(c).toMatchObject({ name: 'River Crossing', currentPlayer: 0 });
    expect(heroes(c)).toContain('Sir Gallant 5,17 0');
  });

  it('h2b: the mine Sir Gallant stands on is blue, two mines are yellow (HoMM3 tan)', async () => {
    const b = await load('h2b.sav');
    const owned = (b.owners ?? []).filter((o) => o.owner !== 0xff).map((o) => `${o.x},${o.y} ${o.owner}`);
    expect(owned).toEqual(['20,12 1', '24,13 1', '15,15 2', '9,22 2', '19,25 2']);
  });

  it('terrain matches the original map', async () => {
    const map = join(ROOT, '..', 'maps', 'h2', 'SKIRMISH.MX2');
    if (!existsSync(map)) return;
    const m = await loadWorldFile('SKIRMISH.MX2', new Uint8Array(readFileSync(map)));
    const a = await load('h2a.sav');
    expect(a.tiles[0].map((t) => t.terrain)).toEqual(m.tiles[0].map((t) => t.terrain));
  });
});

/** T106: original HoMM2 saves from DOSBox (user: Skirmish blue Knight, River Crossing red Necromancer). */
describe.skipIf(!existsSync(join(M7, 'o2c.GM1')))('original HoMM2 saves (T106)', () => {
  const load = (n: string) => loadWorldFile(n, new Uint8Array(readFileSync(join(M7, n))));
  it.each([
    // owners: towns first, then mines by their flags (o2b: the user's gem mine 29,9 is blue)
    ['o2a.GX1', 'Skirmish', 1, ['Ambrose 24,13 1', 'Gem 9,22 2'], ['24,13 1', '9,22 2']],
    ['o2b.GX1', 'Skirmish', 7, ['Dimitri 29,9 1', 'Gem 22,23 2'], ['24,13 1', '9,22 2', '29,9 1', '15,15 2', '15,20 2', '19,25 2']],
    ['o2c.GM1', 'River Crossing', 2, ['Ruby 31,9 2', 'Dimitri 27,2 2', 'Dawn 7,34 1', 'Zom 1,21 0'], ['32,4 2', '5,17 0', '14,19 2', '13,32 1', '27,1 2']],
  ])('%s', async (file, name, day, heroes, towns) => {
    const w = await load(file);
    expect(w).toMatchObject({ source: 'h2save', name, date: { day, week: 1, month: 1 } });
    expect(w.heroes.map((h) => `${h.name} ${h.x},${h.y} ${h.owner}`)).toEqual(heroes);
    expect(w.owners?.map((o) => `${o.x},${o.y} ${o.owner}`)).toEqual(towns);
    const map = join(ROOT, '..', 'maps', 'h2', file.startsWith('o2c') ? 'RIVER.MP2' : 'SKIRMISH.MX2');
    if (existsSync(map)) {
      const m = await loadWorldFile(map, new Uint8Array(readFileSync(map)));
      expect(w.tiles[0].map((t) => t.terrain)).toEqual(m.tiles[0].map((t) => t.terrain));
    }
  });
});

/** T94 + saves: objects picked up since the map disappear (notes.txt: h2b took ore, o2b took wood). */
describe.skipIf(!existsSync(join(M7, 'o2b.GX1')) || !existsSync(join(ROOT, '..', 'maps', 'h2', 'SKIRMISH.MX2')))('HoMM2 saves with their map (T94)', () => {
  const load = (p: string) => loadWorldFile(p, new Uint8Array(readFileSync(p)));
  const at = (w: Awaited<ReturnType<typeof load>>, x: number, y: number) => w.objects.filter((o) => o.x === x && o.y === y).map((o) => o.template.objClass);
  it.each([
    ['h2b.sav', 19, 13],
    ['o2b.GX1', 27, 9],
  ])('%s: the resource at %i,%i is gone', async (file, x, y) => {
    const map = await load(join(ROOT, '..', 'maps', 'h2', 'SKIRMISH.MX2'));
    expect(at(map, x, y)).toEqual([OBJ.RESOURCE]);
    const w = mergeSaveWithMap(await load(join(M7, file)), map);
    expect(at(w, x, y)).toEqual([]);
    expect(w.objects.some((o) => o.template.objClass === OBJ.RANDOM_RESOURCE)).toBe(false);
  });
});
