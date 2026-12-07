import { BinReader, decodeText } from './binreader.ts';
import type { Hero, Tile, World } from '../model/world.ts';

/**
 * Heroes III savegame (.GM1, .GM2-8, .CGM) reader — EXPERIMENTAL / HEURISTIC.
 *
 * The SoD savegame format is not publicly documented. A save is a gzip stream (decompressed by the
 * caller) that is mostly a dump of the game's in-memory structures. We therefore locate the parts we
 * need by pattern search instead of parsing the file front to back:
 *
 *  - Heroes: the game keeps an array of 156 `_Hero_` structs (0x492 = 1170 bytes each). Each starts
 *    with x,y,z as int16 and has owner at +0x22 and a 13-byte name at +0x23 (layout known from the
 *    HD-mod / ERA SDK `H3Hero`). We look for a run of structs with plausible names & coordinates.
 *  - Terrain: we look for `size*size*levels` consecutive tile records with a fixed stride whose
 *    terrain/river/road bytes are all in range (same 7 leading fields as in .h3m).
 *
 * Everything found is reported in `notes` so the heuristics can be refined with real save files.
 * See docs/SAVEGAME_FORMAT.md.
 */

export const HERO_STRUCT_SIZE = 0x492;
export const HERO_NAME_OFFSET = 0x23;
export const HERO_OWNER_OFFSET = 0x22;
export const HERO_COUNT = 156;
const VALID_SIZES = [36, 72, 108, 144, 180, 216, 252];
const TILE_STRIDES = [7, 8, 12, 14, 16, 20, 38];

export interface SaveScanResult {
  magic: string;
  size?: number;
  levels?: number;
  tileOffset?: number;
  tileStride?: number;
  heroArrayOffset?: number;
  heroes: Hero[];
}

export function saveMagic(data: Uint8Array): string {
  return decodeText(data.subarray(0, 8)).replace(/[^\x20-\x7e]/g, '.');
}

export function looksLikeSave(data: Uint8Array): boolean {
  return saveMagic(data).startsWith('H3SVG');
}

function isNameByte(c: number): boolean {
  // letters incl. windows-1250 accented range, space, apostrophe, dash
  return (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x20 || c === 0x27 || c === 0x2d || c >= 0xc0;
}

/** A plausible hero name: 2-12 name chars starting with an uppercase letter, zero-terminated. */
function readHeroName(data: Uint8Array, off: number): string | undefined {
  const first = data[off];
  if (!((first >= 0x41 && first <= 0x5a) || first >= 0xc0)) return undefined;
  let len = 0;
  while (len < 13 && data[off + len] !== 0) {
    if (!isNameByte(data[off + len])) return undefined;
    len++;
  }
  if (len < 2 || len > 12) return undefined;
  return decodeText(data.subarray(off, off + len));
}

/** Finds the heroes array: the offset where most consecutive 1170-byte structs carry valid names. */
export function findHeroArray(data: Uint8Array, mapSize?: number): { offset: number; heroes: Hero[] } | undefined {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let best: { offset: number; count: number } | undefined;
  const limit = data.length - HERO_STRUCT_SIZE * 8;
  for (let off = 0; off < limit; off++) {
    if (!readHeroName(data, off + HERO_NAME_OFFSET)) continue;
    // quick check of the following structs
    let count = 0;
    for (let i = 0; i < HERO_COUNT; i++) {
      const o = off + i * HERO_STRUCT_SIZE;
      if (o + HERO_STRUCT_SIZE > data.length) break;
      if (!readHeroName(data, o + HERO_NAME_OFFSET)) break;
      count++;
    }
    if (count >= 8 && (!best || count > best.count)) {
      best = { offset: off, count };
      if (count >= HERO_COUNT) break;
    }
  }
  if (!best) return undefined;

  const heroes: Hero[] = [];
  for (let i = 0; i < best.count; i++) {
    const o = best.offset + i * HERO_STRUCT_SIZE;
    const x = view.getInt16(o, true);
    const y = view.getInt16(o + 2, true);
    const z = view.getInt16(o + 4, true);
    const owner = data[o + HERO_OWNER_OFFSET];
    const name = readHeroName(data, o + HERO_NAME_OFFSET)!;
    const onMap = x >= 0 && y >= 0 && (z === 0 || z === 1) && (!mapSize || (x < mapSize && y < mapSize));
    if (onMap) heroes.push({ name, x, y, z, owner, heroType: i });
  }
  return { offset: best.offset, heroes };
}

function tileOk(data: Uint8Array, o: number): boolean {
  return data[o] <= 9 && data[o + 1] < 80 && data[o + 2] <= 4 && data[o + 4] <= 3 && data[o + 6] < 64;
}

/**
 * Finds the tile array for a given size/levels/stride. Requires every tile to pass the range check
 * and the terrain to be not completely uniform garbage (zero-filled memory also passes the check).
 */
export function findTiles(
  data: Uint8Array,
  size: number,
  levels: number,
  stride: number,
  from = 0,
): number | undefined {
  const count = size * size * levels;
  const span = count * stride;
  for (let off = from; off + span <= data.length; off++) {
    if (!tileOk(data, off)) continue;
    // sample check first (fast reject), then full check
    let ok = true;
    for (let s = 1; s < 64 && ok; s++) ok = tileOk(data, off + Math.floor((count * s) / 64) * stride);
    if (!ok) continue;
    let distinctFrames = 0;
    const seen = new Set<number>();
    for (let i = 0; i < count; i++) {
      const o = off + i * stride;
      if (!tileOk(data, o)) {
        ok = false;
        break;
      }
      if (seen.size < 8 && !seen.has(data[o + 1])) {
        seen.add(data[o + 1]);
        distinctFrames++;
      }
    }
    if (ok && distinctFrames >= 4) return off;
  }
  return undefined;
}

function readTiles(data: Uint8Array, off: number, size: number, levels: number, stride: number): Tile[][] {
  const out: Tile[][] = [];
  for (let z = 0; z < levels; z++) {
    const level: Tile[] = [];
    for (let i = 0; i < size * size; i++) {
      const o = off + (z * size * size + i) * stride;
      level.push({
        terrain: data[o],
        terrainFrame: data[o + 1],
        river: data[o + 2],
        riverFrame: data[o + 3],
        road: data[o + 4],
        roadFrame: data[o + 5],
        mirror: data[o + 6],
      });
    }
    out.push(level);
  }
  return out;
}

/**
 * Tries to read the map size from the embedded map header. In the saves we expect an h3m-like header
 * somewhere near the start: version u32 (0x0E/0x15/0x1C), u8, size u32, u8 twoLevel, string name.
 */
export function findMapHeader(data: Uint8Array): { offset: number; size: number; levels: number; name: string } | undefined {
  const limit = Math.min(data.length - 16, 4096);
  for (let off = 0; off < limit; off++) {
    const v = data[off];
    if (!(v === 0x0e || v === 0x15 || v === 0x1c || v === 0x33) || data[off + 1] || data[off + 2] || data[off + 3]) continue;
    const r = new BinReader(data, off + 4);
    try {
      r.u8();
      const size = r.u32();
      const two = r.u8();
      if (!VALID_SIZES.includes(size) || two > 1) continue;
      const name = r.str(256);
      return { offset: off, size, levels: two ? 2 : 1, name };
    } catch {
      continue;
    }
  }
  return undefined;
}

export function parseH3Save(data: Uint8Array): { world: World; scan: SaveScanResult } {
  const notes: string[] = [];
  const magic = saveMagic(data);
  notes.push(`Savegame: hlavička "${magic}", ${data.length} bajtů po rozbalení.`);
  const scan: SaveScanResult = { magic, heroes: [] };

  const header = findMapHeader(data);
  let candidates: { size: number; levels: number }[];
  if (header) {
    notes.push(`Nalezena hlavička mapy na 0x${header.offset.toString(16)}: "${header.name}", ${header.size}×${header.size}, úrovně: ${header.levels}.`);
    candidates = [{ size: header.size, levels: header.levels }];
  } else {
    notes.push('Hlavička mapy nenalezena, zkouším všechny velikosti.');
    candidates = VALID_SIZES.flatMap((size) => [{ size, levels: 2 }, { size, levels: 1 }]);
  }

  let tiles: Tile[][] | undefined;
  outer: for (const c of candidates) {
    for (const stride of TILE_STRIDES) {
      const off = findTiles(data, c.size, c.levels, stride, header?.offset ?? 0);
      if (off !== undefined) {
        scan.size = c.size;
        scan.levels = c.levels;
        scan.tileOffset = off;
        scan.tileStride = stride;
        tiles = readTiles(data, off, c.size, c.levels, stride);
        notes.push(`Dlaždice nalezeny na 0x${off.toString(16)} (krok ${stride} B).`);
        break outer;
      }
    }
  }
  if (!tiles) notes.push('Pole dlaždic se nepodařilo najít — terén bude prázdný. Pomůže načíst původní .h3m mapu.');

  const heroArr = findHeroArray(data, scan.size);
  if (heroArr) {
    scan.heroArrayOffset = heroArr.offset;
    scan.heroes = heroArr.heroes;
    notes.push(`Pole hrdinů na 0x${heroArr.offset.toString(16)}, na mapě: ${heroArr.heroes.length}.`);
  } else {
    notes.push('Pole hrdinů nenalezeno.');
  }

  const size = scan.size ?? header?.size ?? 36;
  const levels = scan.levels ?? header?.levels ?? 1;
  const world: World = {
    source: 'h3save',
    name: header?.name ?? 'Savegame',
    size,
    levels,
    tiles: tiles ?? emptyTiles(size, levels),
    objects: [],
    heroes: scan.heroes,
    notes,
  };
  return { world, scan };
}

export function emptyTiles(size: number, levels: number): Tile[][] {
  return Array.from({ length: levels }, (_, z) =>
    Array.from({ length: size * size }, () => ({
      terrain: z === 1 ? 6 : 2,
      terrainFrame: 0,
      river: 0,
      riverFrame: 0,
      road: 0,
      roadFrame: 0,
      mirror: 0,
    })),
  );
}
