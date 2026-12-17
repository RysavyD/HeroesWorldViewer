import { describe, expect, it } from 'vitest';
import { crc32, gpanoXmp, jpegWithXmp, jpegXmp, pngChunk, pngChunks, pngWithXmp, withPanoMetadata } from '../src/formats/xmp.ts';

const sig = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));
/** Minimal PNG structure: signature, IHDR, IDAT, IEND (content need not decode for chunk checks). */
const png = cat(sig, pngChunk('IHDR', new Uint8Array(13)), pngChunk('IDAT', Uint8Array.of(1, 2, 3)), pngChunk('IEND', new Uint8Array(0)));
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9);

describe('XMP GPano in the export (T71)', () => {
  it('CRC-32 of "IEND" is the well-known value', () => {
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });

  it('GPano packet: equirectangular, full size, heading', () => {
    const x = gpanoXmp({ width: 4096, height: 2048, heading: -90 });
    expect(x).toContain('GPano:ProjectionType="equirectangular"');
    expect(x).toContain('GPano:FullPanoWidthPixels="4096"');
    expect(x).toContain('GPano:CroppedAreaImageHeightPixels="2048"');
    expect(x).toContain('GPano:PoseHeadingDegrees="270.0"');
  });

  it('PNG: iTXt chunk before IDAT, all CRCs valid, packet readable', () => {
    const out = pngWithXmp(png, gpanoXmp({ width: 8, height: 4, heading: 10 }));
    const chunks = pngChunks(out);
    expect(chunks.map((c) => c.type)).toEqual(['IHDR', 'iTXt', 'IDAT', 'IEND']);
    expect(chunks.every((c) => c.crcOk)).toBe(true);
    const text = new TextDecoder().decode(chunks[1].data);
    expect(text.startsWith('XML:com.adobe.xmp\0\0\0\0\0')).toBe(true);
    expect(text).toContain('GPano:PoseHeadingDegrees="10.0"');
  });

  it('JPEG: APP1 after APP0, readable back, the rest untouched', () => {
    const out = jpegWithXmp(jpeg, 'hello');
    expect([...out.subarray(0, 8)]).toEqual([...jpeg.subarray(0, 8)]);
    expect(out[8]).toBe(0xff);
    expect(out[9]).toBe(0xe1);
    expect(jpegXmp(out)).toBe('hello');
    expect([...out.subarray(out.length - 6)]).toEqual([...jpeg.subarray(jpeg.length - 6)]);
  });

  it('picks the format by signature; rejects other data', () => {
    expect(pngChunks(withPanoMetadata(png, { width: 2, height: 1, heading: 0 }))[1].type).toBe('iTXt');
    expect(jpegXmp(withPanoMetadata(jpeg, { width: 2, height: 1, heading: 0 }))).toContain('GPano');
    expect(() => pngChunks(jpeg)).toThrow();
  });
});
