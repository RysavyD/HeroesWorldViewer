/**
 * HoMM2 graphics from a real installation (T92; not in git — copyright); skipped on a PC without the game.
 * Path from `HWV_H2_DATA` or the default fheroes2 install. Run with `npm run test:local`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AggArchive, AggLibrary, parseIcn, parsePalette, parseTil } from '../../src/formats/agg.ts';

const DIR = process.env.HWV_H2_DATA ?? 'C:/Program Files/fheroes2/data';
const BASE = join(DIR, 'HEROES2.AGG');
const EXP = join(DIR, 'HEROES2X.AGG');

describe.skipIf(!existsSync(BASE))('HoMM2 AGG archives', () => {
  const lib = new AggLibrary();
  lib.add(new AggArchive(new Uint8Array(readFileSync(BASE))));
  if (existsSync(EXP)) lib.add(new AggArchive(new Uint8Array(readFileSync(EXP)), 'HEROES2X.AGG'), true);

  it('every ICN and TIL decodes', () => {
    let sprites = 0;
    for (const name of lib.names()) {
      const data = lib.read(name)!;
      if (name.endsWith('.ICN')) sprites += parseIcn(data).sprites.length;
      if (name.endsWith('.TIL')) expect(parseTil(data).width).toBe(32);
    }
    expect(sprites).toBeGreaterThan(14000);
  });

  it('known sprites have the sizes of the game', () => {
    expect(parsePalette(lib.read('KB.PAL')!).length).toBe(768);
    const rsrc = parseIcn(lib.read('OBJNRSRC.ICN')!).sprites;
    expect(rsrc).toHaveLength(20);
    expect(parseTil(lib.read('GROUND32.TIL')!).tiles).toHaveLength(432);
    expect(parseIcn(lib.read('MINIHERO.ICN')!).sprites.length).toBeGreaterThan(40);
  });
});
