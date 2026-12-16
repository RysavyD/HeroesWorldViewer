import { describe, expect, it } from 'vitest';
import { gzipBodyOffset, maybeGunzip } from '../src/formats/decompress.ts';
import { gzip } from './builders.ts';

function payload(n: number): Uint8Array {
  let x = 12345;
  return Uint8Array.from({ length: n }, () => ((x = (x * 1103515245 + 12345) >>> 0), x >>> 24));
}

describe('maybeGunzip', () => {
  it('passes non-gzip data through', async () => {
    expect((await maybeGunzip(Uint8Array.of(1, 2, 3))).data).toEqual(Uint8Array.of(1, 2, 3));
  });

  it('recovers all data from a gzip with a wrong CRC (HotA saves h1a–h5)', async () => {
    const data = payload(400_000);
    const gz = await gzip(data);
    gz[gz.length - 8] ^= 0xff; // break the CRC32 in the trailer
    const res = await maybeGunzip(gz);
    expect(res.warning).toBeDefined();
    expect(res.data.length).toBe(data.length);
    expect(res.data).toEqual(data);
  });

  it('skips the optional gzip header fields', () => {
    const header = Uint8Array.of(0x1f, 0x8b, 8, 8 | 4, 0, 0, 0, 0, 0, 3, 2, 0, 0xaa, 0xbb, 0x61, 0x62, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9);
    expect(gzipBodyOffset(header)).toBe(17); // 10 + FEXTRA (2 + 2) + FNAME "ab\0"
    expect(gzipBodyOffset(Uint8Array.of(1, 2, 3))).toBeUndefined();
  });
});
