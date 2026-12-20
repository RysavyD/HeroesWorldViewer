/**
 * HoMM2 graphics (T92): `HEROES2.AGG` / `HEROES2X.AGG` archives, `ICN` sprite sets, `TIL` terrain tiles and the
 * `KB.PAL` palette. Read from the user's installation at run time, never stored in git. Layout as fheroes2 reads it
 * (its sources are our documentation, no code copied), checked on both archives of the original game (`npm run agg`).
 *
 * - AGG: `u16` count, count × (`u32` name hash, `u32` offset, `u32` size), the data, and count × 15 B names at the end.
 * - ICN: `u16` count, `u32` size, count × 13 B headers (`i16` x, `i16` y, `u16` w, `u16` h, `u8` type, `u32` offset
 *   from byte 6), RLE data (see `decodeIcnSprite`).
 * - TIL: `u16` count, `u16` w, `u16` h, count × w × h palette indexes.
 * - PAL: 256 × RGB with 6-bit channels.
 */
import { decodeText } from './binreader.ts';

const NAME_SIZE = 15;

export interface AggEntry {
  name: string;
  offset: number;
  size: number;
}

/** fheroes2 `calculateAggFilenameHash`: over the upper-cased name from its end. */
export function aggNameHash(name: string): number {
  let hash = 0;
  let sum = 0;
  for (let i = name.length - 1; i >= 0; i--) {
    const c = name.toUpperCase().charCodeAt(i) & 0xff;
    hash = (((hash << 5) >>> 0) + (hash >>> 25)) >>> 0;
    sum = (sum + c) >>> 0;
    hash = (hash + sum + c) >>> 0;
  }
  return hash;
}

export function looksLikeAgg(data: Uint8Array): boolean {
  if (data.length < 2) return false;
  const count = data[0] | (data[1] << 8);
  return count > 0 && 2 + count * 12 + count * NAME_SIZE <= data.length;
}

export class AggArchive {
  readonly entries = new Map<string, AggEntry>();
  readonly data: Uint8Array;
  readonly name: string;

  constructor(data: Uint8Array, name = 'HEROES2.AGG') {
    this.data = data;
    this.name = name;
    if (!looksLikeAgg(data)) throw new Error('AGG: příliš krátký soubor');
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const count = v.getUint16(0, true);
    const names = data.length - count * NAME_SIZE;
    for (let i = 0; i < count; i++) {
      const raw = data.subarray(names + i * NAME_SIZE, names + (i + 1) * NAME_SIZE);
      const end = raw.indexOf(0);
      const name = decodeText(end < 0 ? raw : raw.subarray(0, end)).toUpperCase();
      const at = 2 + i * 12;
      const hash = v.getUint32(at, true);
      if (hash !== aggNameHash(name)) throw new Error(`AGG: kontrolní součet jména ${name} nesedí`);
      const offset = v.getUint32(at + 4, true);
      const size = v.getUint32(at + 8, true);
      if (offset + size > data.length) throw new Error(`AGG: ${name} za koncem souboru`);
      this.entries.set(name, { name, offset, size });
    }
  }

  has(name: string): boolean {
    return this.entries.has(name.toUpperCase());
  }

  read(name: string): Uint8Array | undefined {
    const e = this.entries.get(name.toUpperCase());
    return e ? this.data.subarray(e.offset, e.offset + e.size) : undefined;
  }
}

/** Both archives together: The Price of Loyalty (`HEROES2X.AGG`) overrides The Succession Wars for the same name. */
export class AggLibrary {
  readonly archives: AggArchive[] = [];

  /** Adds an archive; one of the same name is replaced. */
  add(archive: AggArchive, expansion = false): void {
    const same = this.archives.findIndex((a) => a.name.toUpperCase() === archive.name.toUpperCase());
    if (same >= 0) this.archives.splice(same, 1);
    if (expansion) this.archives.unshift(archive);
    else this.archives.push(archive);
  }

  read(name: string): Uint8Array | undefined {
    for (const a of this.archives) {
      const d = a.read(name);
      if (d) return d;
    }
    return undefined;
  }

  get size(): number {
    return this.archives.length;
  }

  clear(): void {
    this.archives.length = 0;
  }

  /** Archive names, highest priority first. */
  get archiveNames(): string[] {
    return this.archives.map((a) => a.name);
  }

  names(): string[] {
    return [...new Set(this.archives.flatMap((a) => [...a.entries.keys()]))].sort();
  }
}

/** `KB.PAL`: 256 colors of 6-bit channels → 8-bit RGB. */
export function parsePalette(data: Uint8Array): Uint8Array {
  if (data.length < 768) throw new Error('PAL: méně než 256 barev');
  const out = new Uint8Array(768);
  for (let i = 0; i < 768; i++) out[i] = Math.min(255, (data[i] & 0x3f) * 4 + ((data[i] & 0x3f) >> 4));
  return out;
}

export interface IcnSprite {
  /** Offset of the sprite from the object's origin. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Header type byte: bit 0x20 = monochromatic (one-color shapes), the low bits count animation frames. */
  type: number;
  /** Palette index per pixel and a mask: 0 transparent, 1 pixel, 2–5 shadow (2 strong … 5 light), 6–10 light. */
  pixels: Uint8Array;
  mask: Uint8Array;
}

export interface IcnFile {
  sprites: IcnSprite[];
}

const ICN_HEADER = 13;

export function parseIcn(data: Uint8Array): IcnFile {
  if (data.length < 6) throw new Error('ICN: příliš krátký soubor');
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = v.getUint16(0, true);
  const total = v.getUint32(2, true);
  const base = 6;
  const end = Math.min(data.length, base + total);
  if (base + count * ICN_HEADER > data.length) throw new Error(`ICN: ${count} hlaviček se nevejde`);
  const headers = Array.from({ length: count }, (_, i) => {
    const h = base + i * ICN_HEADER;
    return { x: v.getInt16(h, true), y: v.getInt16(h + 2, true), width: v.getUint16(h + 4, true), height: v.getUint16(h + 6, true), type: data[h + 8], offset: v.getUint32(h + 9, true) };
  });
  const sprites = headers.map((h, i) => {
    const from = base + h.offset;
    // a sprite's data ends where the next one with a larger offset begins
    let to = end;
    for (let k = i + 1; k < count; k++) if (headers[k].offset > h.offset) {
      to = base + headers[k].offset;
      break;
    }
    if (from > data.length || h.width > 4096 || h.height > 4096) throw new Error(`ICN: snímek ${i} mimo data`);
    return decodeIcnSprite(data.subarray(from, Math.min(to, data.length)), h);
  });
  return { sprites };
}

/**
 * RLE of one sprite. Normal: `00` end of row, `01–7F` n literal pixels, `80` end, `81–BF` skip n − 0x80, `C0` shadow
 * (next byte: count in its low 2 bits or in the byte after; bit 0x40 + bits 2–5 the darkening level), `C1` count byte
 * + color, `C2–FF` (n − 0xC0) × color. Monochromatic: `00` end of row, `01–7F` n black pixels, `80` end, `81–FF` skip.
 */
export function decodeIcnSprite(d: Uint8Array, h: { x: number; y: number; width: number; height: number; type: number }): IcnSprite {
  const { width, height } = h;
  const pixels = new Uint8Array(width * height);
  const mask = new Uint8Array(width * height);
  let row = 0;
  let x = 0;
  const put = (n: number, color: number, m: number) => {
    for (let k = 0; k < n; k++, x++) {
      if (x < width && row < height) {
        pixels[row * width + x] = color;
        mask[row * width + x] = m;
      }
    }
  };
  const mono = (h.type & 0x20) !== 0;
  let p = 0;
  while (p < d.length) {
    const b = d[p];
    if (b === 0) {
      row++;
      x = 0;
      p++;
    } else if (b < 0x80) {
      if (mono) {
        put(b, 0, 1);
        p++;
      } else {
        p++;
        for (let k = 0; k < b && p < d.length; k++) put(1, d[p++], 1);
      }
    } else if (b === 0x80) {
      break;
    } else if (mono || b < 0xc0) {
      x += b - 0x80;
      p++;
    } else if (b === 0xc0) {
      const t = d[p + 1] ?? 0;
      let n = t & 3;
      p += 2;
      if (!n) n = d[p++] ?? 0;
      const level = t & 0x40 ? ((t & 0x3c) >> 2) + 2 : 0;
      if (level >= 2 && level < 16) put(n, 0, level);
      else x += n;
    } else {
      let n: number;
      if (b === 0xc1) {
        n = d[p + 1] ?? 0;
        p += 2;
      } else {
        n = b - 0xc0;
        p++;
      }
      put(n, d[p++] ?? 0, 1);
    }
  }
  return { x: h.x, y: h.y, width, height, type: h.type, pixels, mask };
}

/** Sprite → RGBA with the palette: shadows as translucent black (darker for stronger levels), light as white. */
export function icnToRgba(s: IcnSprite, palette: Uint8Array, opts: { shadows?: boolean } = {}): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(s.width * s.height * 4);
  for (let i = 0; i < s.pixels.length; i++) {
    const m = s.mask[i];
    const o = i * 4;
    if (m === 1) {
      const c = s.pixels[i] * 3;
      out[o] = palette[c];
      out[o + 1] = palette[c + 1];
      out[o + 2] = palette[c + 2];
      out[o + 3] = 255;
    } else if (m >= 2 && m <= 5 && opts.shadows !== false) {
      out[o + 3] = [0, 0, 160, 128, 96, 64][m];
    } else if (m >= 6 && m <= 10 && opts.shadows !== false) {
      out[o] = out[o + 1] = out[o + 2] = 255;
      out[o + 3] = 32 + 16 * (10 - m);
    }
  }
  return out;
}

export interface TilFile {
  width: number;
  height: number;
  tiles: Uint8Array[];
}

export function parseTil(data: Uint8Array): TilFile {
  if (data.length < 6) throw new Error('TIL: příliš krátký soubor');
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = v.getUint16(0, true);
  const width = v.getUint16(2, true);
  const height = v.getUint16(4, true);
  const n = width * height;
  if (6 + count * n > data.length) throw new Error(`TIL: ${count} dlaždic ${width}×${height} se nevejde`);
  return { width, height, tiles: Array.from({ length: count }, (_, i) => data.subarray(6 + i * n, 6 + (i + 1) * n)) };
}

/** Terrain tile with its flips (map tile flags bits 0–1: horizontal, vertical) → RGBA. */
export function tilToRgba(til: TilFile, index: number, palette: Uint8Array, flags = 0): Uint8ClampedArray<ArrayBuffer> {
  const { width: w, height: h } = til;
  const src = til.tiles[index];
  const out = new Uint8ClampedArray(w * h * 4);
  if (!src) return out;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = flags & 1 ? w - 1 - x : x;
      const sy = flags & 2 ? h - 1 - y : y;
      const c = src[sy * w + sx] * 3;
      const o = (y * w + x) * 4;
      out[o] = palette[c];
      out[o + 1] = palette[c + 1];
      out[o + 2] = palette[c + 2];
      out[o + 3] = 255;
    }
  }
  return out;
}
