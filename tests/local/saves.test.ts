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

const ROOT = process.env.HWV_SAVES ?? 'local/reference';

function findSaves(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return findSaves(p);
    return /\.gm\d$/i.test(n) ? [p] : [];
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
    for (const o of world.objects) {
      expect(o.x).toBeLessThan(world.size + 8);
      expect(o.y).toBeLessThan(world.size + 8);
      expect(o.z).toBeLessThan(world.levels);
    }
  });
});
