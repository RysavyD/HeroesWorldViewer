/**
 * Regression tests over real savegames in `local/reference/**` (not in git — copyright). On a PC
 * without them the suite is skipped. Every save must yield terrain, objects and heroes on its own,
 * without the original .h3m. Run with `npm run test:local`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWorldFile } from '../../src/formats/loader.ts';
import { defaultHeroIndex } from '../../src/model/heroes.ts';
import { OBJ } from '../../src/model/h3objects.ts';
import { shiftedMonster } from '../../src/formats/h3save.ts';

const ROOT = process.env.HWV_SAVES ?? 'local/reference';

function findSaves(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return findSaves(p);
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
