import { describe, expect, it } from 'vitest';
import { AggArchive, AggLibrary, aggNameHash, icnToRgba, parseIcn, parsePalette, parseTil, tilToRgba } from '../src/formats/agg.ts';
import { buildAgg, buildIcn, buildTil } from './builders.ts';

const bytes = (...b: number[]) => new Uint8Array(b);

describe('AGG archive (T92)', () => {
  it('reads entries by name, case-insensitive', () => {
    const agg = new AggArchive(buildAgg([{ name: 'KB.PAL', data: bytes(1, 2, 3) }, { name: 'ROAD.ICN', data: bytes(9) }]));
    expect([...agg.entries.keys()]).toEqual(['KB.PAL', 'ROAD.ICN']);
    expect(Array.from(agg.read('road.icn')!)).toEqual([9]);
    expect(agg.read('NONE.ICN')).toBeUndefined();
  });

  it('rejects a wrong name hash', () => {
    expect(() => new AggArchive(buildAgg([{ name: 'KB.PAL', data: bytes(1) }], { hash: 1 }))).toThrow(/kontrolní součet/);
  });

  it('hash adds the shifted halves (not a rotation)', () => {
    // the shifted parts overlap in bits 5–6, so `+` and `|` differ for long names
    expect(aggNameHash('kb.pal')).toBe(aggNameHash('KB.PAL'));
    const name = 'OBJNGRA2.ICN';
    let rot = 0;
    let sum = 0;
    for (let i = name.length - 1; i >= 0; i--) {
      rot = ((rot << 5) | (rot >>> 25)) >>> 0;
      sum += name.charCodeAt(i);
      rot = (rot + sum + name.charCodeAt(i)) >>> 0;
    }
    expect(aggNameHash(name)).not.toBe(rot);
  });

  it('expansion archive overrides the base game', () => {
    const lib = new AggLibrary();
    lib.add(new AggArchive(buildAgg([{ name: 'A.ICN', data: bytes(1) }, { name: 'B.ICN', data: bytes(2) }])));
    lib.add(new AggArchive(buildAgg([{ name: 'A.ICN', data: bytes(7) }]), 'HEROES2X.AGG'), true);
    expect(lib.read('A.ICN')![0]).toBe(7);
    expect(lib.read('B.ICN')![0]).toBe(2);
    expect(lib.names()).toEqual(['A.ICN', 'B.ICN']);
    expect(lib.archiveNames).toEqual(['HEROES2X.AGG', 'HEROES2.AGG']);
    // the same archive again replaces the first one
    lib.add(new AggArchive(buildAgg([{ name: 'B.ICN', data: bytes(5) }])));
    expect(lib.size).toBe(2);
    expect(lib.read('B.ICN')![0]).toBe(5);
  });
});

describe('palette, ICN and TIL', () => {
  const pal = parsePalette(new Uint8Array(768).map((_, i) => (i === 3 * 10 ? 63 : i === 3 * 10 + 1 ? 32 : 0)));

  it('palette scales 6-bit channels to 8 bits', () => {
    expect([pal[30], pal[31], pal[32]]).toEqual([255, 130, 0]);
  });

  it('decodes literals, runs, skips and shadows', () => {
    const icn = parseIcn(buildIcn([
      { x: -3, y: 5, rows: [[-1, -1, 10, 11, 12, 10], [7, 7, 7, 7, 's3', 's3']] },
      { rows: [[1, 2], [3, 4]] },
    ]));
    expect(icn.sprites).toHaveLength(2);
    const s = icn.sprites[0];
    expect([s.x, s.y, s.width, s.height]).toEqual([-3, 5, 6, 2]);
    expect(Array.from(s.mask)).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 3, 3]);
    expect(Array.from(s.pixels.subarray(0, 10))).toEqual([0, 0, 10, 11, 12, 10, 7, 7, 7, 7]);
    expect(Array.from(icn.sprites[1].pixels)).toEqual([1, 2, 3, 4]);
    const rgba = icnToRgba(s, pal);
    expect(Array.from(rgba.subarray(8, 12))).toEqual([255, 130, 0, 255]);
    expect(rgba[10 * 4 + 3]).toBeGreaterThan(0); // shadow
    expect(icnToRgba(s, pal, { shadows: false })[10 * 4 + 3]).toBe(0);
  });

  it('decodes a long shadow run and a monochromatic sprite', () => {
    const [shadow, mono] = parseIcn(buildIcn([{ rows: [Array(8).fill('s5')] }, { mono: true, rows: [[-1, 0, 0], [0, -1, 0]] }])).sprites;
    expect(Array.from(shadow.mask)).toEqual(Array(8).fill(5));
    expect(Array.from(mono.mask)).toEqual([0, 1, 1, 1, 0, 1]);
  });

  it('reads TIL tiles and applies flips', () => {
    const til = parseTil(buildTil(2, 2, [[10, 0, 0, 0], [0, 10, 10, 0]]));
    expect(til.tiles).toHaveLength(2);
    const flipped = tilToRgba(til, 0, pal, 3);
    expect(flipped[3 * 4]).toBe(255); // top-left pixel moved to bottom-right
    expect(() => parseTil(buildTil(2, 2, [[1, 2, 3, 4]]).subarray(0, 8))).toThrow(/nevejde/);
  });
});
