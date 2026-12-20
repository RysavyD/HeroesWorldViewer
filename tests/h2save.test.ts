/** Original HoMM2 saves (T106) over synthetic saves from `buildH2Save`; real ones in `tests/local/saves.test.ts`. */
import { describe, expect, it } from 'vitest';
import { loadWorldFile, mergeSaveWithMap } from '../src/formats/loader.ts';
import { looksLikeH2Save, readH2Save } from '../src/formats/h2save.ts';
import { OBJ } from '../src/model/h3objects.ts';
import { Terrain } from '../src/model/world.ts';
import { buildFh2Save, buildH2Save, buildMp2 } from './builders.ts';

// River Crossing in the user's game: red human (kingdom 0), blue (1), yellow (2)
const SAVE = buildH2Save({
  size: 36,
  kingdoms: [0, 2, 3],
  humans: [2],
  terrain: (x) => (x < 2 ? 5 : 40),
  heroes: [
    { id: 45, x: 1, y: 21, kingdom: 1, race: 5 },
    { id: 38, x: 7, y: 34, kingdom: 0, race: 4 },
  ],
  castles: [
    { x: 32, y: 4, race: 0, kingdom: 2 },
    { x: 5, y: 17, race: 5, kingdom: 0 },
  ],
});

describe('original HoMM2 save (T106)', () => {
  it('is recognized by the copied map header, both editions', () => {
    expect(looksLikeH2Save(SAVE)).toBe(true);
    expect(looksLikeH2Save(buildH2Save({ size: 36, pol: true, kingdoms: [0, 3], humans: [0, 3] }))).toBe(true);
    expect(looksLikeH2Save(buildMp2({ size: 36 }))).toBe(false);
    expect(looksLikeH2Save(buildFh2Save({ size: 36 }))).toBe(false);
  });

  it('orders kingdoms human first, then by color', () => {
    const s = readH2Save(SAVE);
    expect(s.kingdomColors).toEqual([2, 0, 3]);
    expect(s.castles).toHaveLength(2);
    expect(s.heroes.length).toBeGreaterThanOrEqual(54);
  });

  it('gives terrain, heroes and town owners in HoMM3 colors', async () => {
    const w = await loadWorldFile('o2c.GM1', SAVE);
    expect(w).toMatchObject({ source: 'h2save', game: 'h2', size: 36, currentPlayer: 0 });
    expect(w.tiles[0][0].terrain).toBe(Terrain.Water);
    expect(w.heroes.map((h) => [h.x, h.y, h.owner])).toEqual([[7, 34, 0], [1, 21, 1]]);
    const map = await loadWorldFile('RIVER.MP2', buildMp2({ size: 36, kingdoms: [0, 2, 3], towns: [{ x: 32, y: 4, race: 6, owner: 3 }, { x: 5, y: 17, race: 6, owner: 2 }] }));
    const merged = mergeSaveWithMap(w, map);
    expect(merged.objects.filter((o) => o.template.objClass === OBJ.TOWN).map((o) => o.owner)).toEqual([2, 0]);
  });

  it('reads the date and the owners of mines, labs, sawmills and lighthouses from their flags', async () => {
    const save = buildH2Save({
      size: 36,
      pol: true,
      kingdoms: [0, 3],
      humans: [0, 3],
      date: { day: 7, week: 2, month: 3 },
      tiles: [
        { x: 29, y: 9, type: 170, icn: 31, frame: 112, icn2: 14, frame2: 14 }, // gem mine with the blue hero on it
        { x: 15, y: 15, type: 151, icn: 31, frame: 112, icn2: 14, frame2: 17 }, // yellow mine
        { x: 14, y: 9, type: 0, icn2: 14, frame2: 24 }, // flag above the yellow alchemist lab at 14, 10
        { x: 27, y: 6, type: 0, icn2: 14, frame2: 28 }, // flag up-right of the blue sawmill at 26, 7
        { x: 23, y: 32, type: 149, icn2: 14, frame2: 56 }, // blue lighthouse
      ],
    });
    const w = await loadWorldFile('o2b.GX1', save);
    expect(w.date).toEqual({ day: 7, week: 2, month: 3 });
    expect(w.owners?.slice(-5)).toEqual([
      { x: 26, y: 7, z: 0, owner: 1 },
      { x: 14, y: 10, z: 0, owner: 2 },
      { x: 29, y: 9, z: 0, owner: 1 },
      { x: 15, y: 15, z: 0, owner: 2 },
      { x: 23, y: 32, z: 0, owner: 1 },
    ]);
  });

  it('drops picked-up objects and resolves random ones against the map (T94)', async () => {
    const map = await loadWorldFile(
      'SKIRMISH.MX2',
      buildMp2({
        size: 36,
        kingdoms: [0, 3],
        objects: [
          { x: 27, y: 9, type: 155, icn: 46, frame: 1 }, // wood, picked up
          { x: 10, y: 10, type: 174, icn: 46, frame: 17 }, // random resource, now gems
          { x: 12, y: 12, type: 152, icn: 12, frame: 0 }, // peasants, a hero stands there now
          { x: 14, y: 14, type: 134, icn: 46, frame: 19 }, // treasure chest, still there
          { x: 20, y: 20, w: 3, type: 151, icn: 31, frame: 112, action: [19, 20] }, // mine with a hero at its entrance
        ],
      }),
    );
    const save = await loadWorldFile(
      'o2b.GX1',
      buildH2Save({
        size: 36,
        kingdoms: [0, 3],
        humans: [0],
        tiles: [
          { x: 10, y: 10, type: 155, icn: 46, frame: 11 },
          { x: 12, y: 12, type: 170 },
          { x: 14, y: 14, type: 134, icn: 46, frame: 19 },
          { x: 19, y: 20, type: 170 },
        ],
      }),
    );
    const w = mergeSaveWithMap(save, map);
    expect(w.objects.map((o) => [o.x, o.y, o.template.objClass, o.template.objSubclass])).toEqual([
      [10, 10, OBJ.RESOURCE, 5],
      [14, 14, OBJ.TREASURE_CHEST, 0],
      [20, 20, OBJ.MINE, 2],
    ]);
    expect(w.notes).toContain('Ze savu: 2 objektů sebráno nebo poraženo.');
  });
});
