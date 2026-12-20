/**
 * Regression tests over real maps in `local/maps/**` (not in git — copyright); skipped on a PC without them.
 * Every map must parse strictly up to the end of the data (only zero padding after the global events), objects must lie
 * on the map, and HotA maps (T79/T80) must be revision 10 with valid terrains. Run with `npm run test:local`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { H3M_VERSION, parseH3mDetailed } from '../../src/formats/h3m.ts';
import { OBJ } from '../../src/model/h3objects.ts';

const ROOT = process.env.HWV_MAPS ?? 'local/maps';

function findMaps(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return findMaps(p);
    return /\.h3m$/i.test(n) ? [p] : [];
  });
}

function read(path: string): Uint8Array {
  const raw = readFileSync(path);
  try {
    return new Uint8Array(gunzipSync(raw));
  } catch {
    return new Uint8Array(raw);
  }
}

const maps = findMaps(ROOT);
const hotaFactions = new Set<number>();

describe.skipIf(!maps.length)(`real maps in ${ROOT}`, () => {
  it.each(maps.map((p) => [relative(ROOT, p), p]))('%s', (_name, path) => {
    const data = read(path);
    const res = parseH3mDetailed(data, { strict: true });
    const { world } = res;
    expect(data.subarray(res.endOffset).every((b) => b === 0)).toBe(true);
    for (const o of world.objects) {
      expect(o.x).toBeLessThan(world.size + 8); // anchors may stick out a little past the right / bottom edge
      expect(o.y).toBeLessThan(world.size + 8);
      expect(o.z).toBeLessThan(world.levels);
    }
    const hota = res.header.version === H3M_VERSION.HotA;
    const maxTerrain = hota ? 11 : 9;
    for (const level of world.tiles) for (const t of level) expect(t.terrain).toBeLessThanOrEqual(maxTerrain);
    if (hota) {
      expect(res.hotaRevision).toBe(10);
      for (const o of world.objects) if (o.template.objClass === OBJ.TOWN && o.town?.faction !== undefined) hotaFactions.add(o.town.faction);
      const scripted = world.notes.some((n) => n.includes('skripty událostí HotA'));
      expect(world.notes.filter((n) => !n.includes('skripty událostí HotA'))).toEqual([]);
      if (scripted) expect(world.objects.length).toBeGreaterThan(0);
    }
  });

  it.skipIf(!maps.some((p) => /\[HotA\]/.test(p)))('HotA maps have towns of all three HotA factions', () => {
    for (const f of [9, 10, 11]) expect(hotaFactions.has(f), `faction ${f}`).toBe(true);
  });
});

/** T93: the original HoMM2 maps in `local/maps/h2` (copied from the game, `.mp2` / `.mx2`). */
const h2Maps = existsSync(join(ROOT, 'h2')) ? readdirSync(join(ROOT, 'h2')).filter((n) => /\.m[px]2$/i.test(n)) : [];
describe.skipIf(!h2Maps.length)('real HoMM2 maps (T93)', () => {
  it.each(h2Maps)('%s', async (name) => {
    const { readMp2, parseMp2 } = await import('../../src/formats/mp2.ts');
    const data = new Uint8Array(readFileSync(join(ROOT, 'h2', name)));
    const m = readMp2(data); // throws unless the data ends exactly at the trailer
    expect(m.tiles.every((t) => t.terrainImage < 432)).toBe(true);
    for (const h of m.heroes) if (!h.jail) expect(m.kingdoms[h.color]).toBe(true);
    const w = parseMp2(data);
    expect(w.levels).toBe(1);
    expect(w.objects.every((o) => o.x < w.size + 3 && o.y < w.size)).toBe(true);
  });
});
