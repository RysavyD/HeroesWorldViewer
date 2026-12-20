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
});
