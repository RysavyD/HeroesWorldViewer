import { BinReader } from './binreader.ts';

/**
 * Heroes III DEF sprite container (adventure objects, terrain tiles, rivers, roads, heroes...).
 *
 * Header: type u32, width u32, height u32, blockCount u32, palette[256*3].
 * Block:  id u32, frameCount u32, 2x u32 unknown, names[frameCount][13], offsets[frameCount] u32.
 * Frame:  size u32, format u32, fullW u32, fullH u32, w u32, h u32, left i32, top i32, data...
 * Formats 0 (raw), 1 (u32 line offsets, u8 code/len), 2 (u16 line offsets, 3+5 bit packets),
 * 3 (like 2 but line offsets stored per 32px column block).
 */

export interface DefFrame {
  name: string;
  /** Full sprite size (the canvas the frame is placed on). */
  width: number;
  height: number;
  /** Palette indices, width*height, 0 = transparent. */
  indices: Uint8Array;
  /** Compression format 0–3 (diagnostics). */
  format: number;
  /** The stored frame did not fit the full sprite size and was cut (diagnostics). */
  clipped: boolean;
  /** RLE data ran past the end of the file (diagnostics; missing pixels stay transparent). */
  overrun: boolean;
}

export interface DefFile {
  type: number;
  width: number;
  height: number;
  palette: Uint8Array; // 256*3 RGB
  /** Frames grouped by block id (animation group). */
  groups: Map<number, DefFrame[]>;
}

export const DEF_TYPE = {
  spell: 0x40,
  sprite: 0x41,
  creature: 0x42,
  adventureObject: 0x43,
  adventureHero: 0x44,
  terrain: 0x45,
  cursor: 0x46,
  interface: 0x47,
  battleHero: 0x49,
} as const;

/** "D32F" — HotA 32-bit DEF variant (seen in HotA_lng.lod menu buttons); not decoded. */
export const DEF_D32F_MAGIC = 0x46323344;

export function isD32f(data: Uint8Array): boolean {
  return data.length >= 4 && (data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24)) === DEF_D32F_MAGIC;
}

export function parseDef(data: Uint8Array): DefFile {
  if (isD32f(data)) throw new Error('DEF ve formátu D32F (HotA, 32 bitů) zatím neumíme');
  const r = new BinReader(data);
  const type = r.u32();
  const width = r.u32();
  const height = r.u32();
  const blockCount = r.u32();
  const palette = r.bytes(768).slice();
  const groups = new Map<number, DefFrame[]>();
  const cache = new Map<number, Omit<DefFrame, 'name'>>();

  for (let b = 0; b < blockCount; b++) {
    const id = r.u32();
    const count = r.u32();
    r.skip(8);
    const names: string[] = [];
    for (let i = 0; i < count; i++) names.push(r.fixedStr(13));
    const offsets: number[] = [];
    for (let i = 0; i < count; i++) offsets.push(r.u32());
    const frames: DefFrame[] = [];
    for (let i = 0; i < count; i++) {
      let f = cache.get(offsets[i]);
      if (!f) {
        f = decodeFrame(data, offsets[i]);
        cache.set(offsets[i], f);
      }
      frames.push({ name: names[i], ...f });
    }
    groups.set(id, frames);
  }
  return { type, width, height, palette, groups };
}

function decodeFrame(data: Uint8Array, offset: number): Omit<DefFrame, 'name'> {
  const r = new BinReader(data, offset);
  r.u32(); // size
  const format = r.u32();
  const fullW = r.u32();
  const fullH = r.u32();
  let w = r.u32();
  let h = r.u32();
  let left = r.i32();
  let top = r.i32();
  const base = r.pos;
  const out = new Uint8Array(fullW * fullH);

  // Some broken files have margins that do not fit; clamp to be safe.
  const clipped = left < 0 || top < 0 || left + w > fullW || top + h > fullH;
  if (left < 0) left = 0;
  if (top < 0) top = 0;
  if (left + w > fullW) w = Math.max(0, fullW - left);
  if (top + h > fullH) h = Math.max(0, fullH - top);

  let overrun = false;
  const put = (x: number, y: number, v: number | undefined) => {
    if (v === undefined) overrun = true;
    else if (x < w) out[(top + y) * fullW + left + x] = v;
  };
  /** Next byte of RLE data; past the end of the file returns 0 and flags the frame. */
  const byte = (p: number): number => {
    if (p >= data.length) {
      overrun = true;
      return 0;
    }
    return data[p];
  };

  switch (format) {
    case 0: {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x, y, data[base + y * w + x]);
      break;
    }
    case 1: {
      const lr = new BinReader(data, base);
      for (let y = 0; y < h; y++) {
        lr.pos = base + 4 * y;
        let p = base + lr.u32();
        let x = 0;
        while (x < w) {
          const code = byte(p++);
          const len = byte(p++) + 1;
          if (code === 0xff) {
            for (let i = 0; i < len; i++) put(x + i, y, data[p++]);
          } else {
            for (let i = 0; i < len; i++) put(x + i, y, code);
          }
          x += len;
        }
      }
      break;
    }
    case 2:
    case 3: {
      const lr = new BinReader(data, base);
      for (let y = 0; y < h; y++) {
        lr.pos = format === 2 ? base + 2 * y : base + y * 2 * Math.floor(w / 32);
        let p = base + lr.u16();
        let x = 0;
        while (x < w) {
          const seg = byte(p++);
          const code = seg >> 5;
          const len = (seg & 0x1f) + 1;
          if (code === 7) {
            for (let i = 0; i < len; i++) put(x + i, y, data[p++]);
          } else {
            for (let i = 0; i < len; i++) put(x + i, y, code);
          }
          x += len;
        }
      }
      break;
    }
    default:
      throw new Error(`Unsupported DEF frame format ${format} at ${offset}`);
  }
  return { width: fullW, height: fullH, indices: out, format, clipped, overrun };
}

/**
 * Converts a frame to RGBA. For adventure objects the low palette indices are special:
 * 0 transparent, 1/7 faint shadow, 4/6 shadow, 5 selection/flag area (transparent here).
 */
export function frameToRgba(
  def: DefFile,
  frame: DefFrame,
  opts: { specialColors?: boolean; shadows?: boolean } = {},
): Uint8ClampedArray<ArrayBuffer> {
  const special = opts.specialColors ?? def.type !== DEF_TYPE.terrain;
  // Index 0 (cyan) is transparent in every DEF; terrain tiles never use it, but rivers and roads (also 0x45) do.
  const zeroTransparent = opts.specialColors !== false;
  const shadows = opts.shadows ?? true;
  const { width, height, indices } = frame;
  const out = new Uint8ClampedArray(width * height * 4);
  const pal = def.palette;
  for (let i = 0; i < indices.length; i++) {
    const c = indices[i];
    const o = i * 4;
    if (zeroTransparent && c === 0) continue; // stays 0,0,0,0
    if (special && c < 8) {
      // shadow alpha values roughly match VCMI
      const alpha = !shadows ? 0 : c === 1 || c === 7 ? 64 : c === 4 || c === 6 ? 128 : 0;
      out[o] = out[o + 1] = out[o + 2] = 0;
      out[o + 3] = alpha;
      continue;
    }
    out[o] = pal[c * 3];
    out[o + 1] = pal[c * 3 + 1];
    out[o + 2] = pal[c * 3 + 2];
    out[o + 3] = 255;
  }
  return out;
}

export function firstFrame(def: DefFile): DefFrame | undefined {
  for (const frames of def.groups.values()) if (frames.length) return frames[0];
  return undefined;
}
