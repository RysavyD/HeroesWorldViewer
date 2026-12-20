/** fheroes2 saves (T98) over synthetic saves from `buildFh2Save`; the real ones are in `tests/local/saves.test.ts`. */
import { describe, expect, it } from 'vitest';
import { loadWorldFile, mergeSaveWithMap } from '../src/formats/loader.ts';
import { fh2ColorIndex, looksLikeFh2Save, readFh2Header } from '../src/formats/fh2save.ts';
import { heroLabel } from '../src/model/heroes.ts';
import { Terrain } from '../src/model/world.ts';
import { buildFh2Save, buildMp2 } from './builders.ts';

const SAVE = buildFh2Save({
  size: 36,
  mapFile: 'SKIRMISH.MX2',
  name: 'Skirmish',
  date: { month: 1, week: 2, day: 4 },
  kingdoms: 0x09,
  humans: 0x01,
  terrain: (x) => (x < 2 ? 5 : 40),
  heroes: [
    { x: 20, y: 12, id: 2, name: 'Sir Gallant', color: 0x01 },
    { x: 6, y: 21, id: 27, name: 'Luna', color: 0x08 },
  ],
  captured: [
    { x: 20, y: 12, type: 151, color: 0x01 },
    { x: 15, y: 15, type: 151, color: 0x08 },
    { x: 3, y: 20, type: 151, color: 0 },
  ],
});

describe('fheroes2 save (T98)', () => {
  it('is recognized by its magic and version text', () => {
    expect(looksLikeFh2Save(SAVE)).toBe(true);
    expect(looksLikeFh2Save(buildMp2({ size: 36 }))).toBe(false);
    expect([1, 2, 4, 8, 0x10, 0x20, 3, 0].map(fh2ColorIndex)).toEqual([0, 1, 2, 3, 4, 5, undefined, undefined]);
  });

  it('a broken save of an unverified version gets its own advice (T95)', async () => {
    const bad = buildFh2Save({ size: 36, heroCount: 300, version: 10040 });
    await expect(loadWorldFile('new.sav', bad)).rejects.toMatchObject({ kind: 'fh2-version', detail: 'formát 10040' });
    await expect(loadWorldFile('old.sav', buildFh2Save({ size: 36, heroCount: 300 }))).rejects.toMatchObject({ kind: 'corrupt' });
  });

  it('reads the header with map file, size and date', () => {
    expect(readFh2Header(SAVE)).toMatchObject({ version: 10032, mapFile: 'SKIRMISH.MX2', name: 'Skirmish', size: 36, kingdoms: 9, humans: 1, date: { month: 1, week: 2, day: 4 } });
  });

  it('gives terrain and the heroes on the map with owner and class', async () => {
    const w = await loadWorldFile('h2b.sav', SAVE);
    expect(w).toMatchObject({ source: 'fh2save', game: 'h2', size: 36, levels: 1, date: { day: 4 }, currentPlayer: 1 });
    expect(w.tiles[0][0].terrain).toBe(Terrain.Water);
    expect(w.tiles[0][5].terrain).toBe(Terrain.Grass);
    expect(w.heroes.map((h) => [h.name, h.x, h.y, h.owner, h.heroClass, h.h2Race])).toEqual([['Sir Gallant', 20, 12, 1, 0, 0], ['Luna', 6, 21, 2, 3, 2]]);
    expect(heroLabel(w.heroes[1])).toBe('Luna — Čarodějka [6, 21]');
    expect(w.game).toBe('h2');
  });

  it('takes objects from the original .mp2 map, keeping its own terrain and heroes', async () => {
    const save = await loadWorldFile('h2b.sav', SAVE);
    const map = await loadWorldFile(
      'SKIRMISH.MX2',
      buildMp2({
        size: 36,
        kingdoms: [0, 3],
        towns: [{ x: 5, y: 6, race: 0, owner: 0 }],
        captures: [{ x: 20, y: 12, type: 2 }, { x: 15, y: 15, type: 6 }, { x: 30, y: 30, type: 0 }],
        objects: [
          { x: 21, y: 12, w: 3, type: 151, icn: 31, frame: 112, action: [20, 12] },
          { x: 16, y: 15, w: 3, type: 151, icn: 31, frame: 112, action: [15, 15] },
          { x: 31, y: 30, w: 3, type: 157, icn: 57, frame: 245, action: [30, 30] },
        ],
      }),
    );
    const w = mergeSaveWithMap(save, map);
    expect(w.objects).toHaveLength(map.objects.length);
    // owners by the entrance tile: the mine on 20,12 is blue, 15,15 yellow (HoMM3 tan), the sawmill keeps the map's
    expect(w.objects.map((o) => [o.x, o.y, o.owner])).toEqual([[7, 6, 1], [21, 12, 1], [16, 15, 2], [31, 30, undefined]]);
    // terrain from the save, roads and streams from the map (the save does not mark them)
    expect(w.tiles[0].map((t) => t.terrain)).toEqual(save.tiles[0].map((t) => t.terrain));
    expect(w.heroes).toBe(save.heroes);
  });
});
