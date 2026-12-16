import { describe, expect, it } from 'vitest';
import { asciiStrings, diffBytes, findAll, parseHex, u16le } from '../tools/inspect/save.ts';

/** Deterministic pseudo-random bytes, so that 16-byte windows are unique. */
function noise(n: number, seed = 1): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    out[i] = x >>> 24;
  }
  return out;
}

describe('inspect save helpers', () => {
  it('finds an overwrite and an insertion with the shift', () => {
    const a = noise(2000);
    const b = new Uint8Array(a.length + 5);
    b.set(a.subarray(0, 1000));
    b.set([1, 2, 3, 4, 5], 1000);
    b.set(a.subarray(1000), 1005);
    b[1500] ^= 0xff; // = a[1495]
    expect(diffBytes(a, b)).toEqual([
      { aStart: 1000, aEnd: 1000, bStart: 1000, bEnd: 1005 },
      { aStart: 1495, aEnd: 1496, bStart: 1500, bEnd: 1501 },
    ]);
  });

  it('finds a deletion', () => {
    const a = noise(500, 7);
    const b = new Uint8Array([...a.subarray(0, 100), ...a.subarray(108)]);
    expect(diffBytes(a, b)).toEqual([{ aStart: 100, aEnd: 108, bStart: 100, bEnd: 100 }]);
  });

  it('searches patterns and strings', () => {
    const data = new Uint8Array([0, 0x0c, 0, 0x41, 0x56, 0x0c, 0, 0x41, 0x56, 0x43, 0x2e, 0x64, 0x65, 0x66, 0]);
    expect(findAll(data, parseHex('0c 00 41'))).toEqual([1, 5]);
    expect(findAll(data, u16le(12))).toEqual([1, 5]);
    expect(asciiStrings(data, 5)).toEqual([{ offset: 7, text: 'AVC.def' }]);
  });
});
