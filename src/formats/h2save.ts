/**
 * Savegames of the original HoMM2 (`.GM1` The Succession Wars, `.GX1` The Price of Loyalty; DOSBox), T106.
 * Layout found by comparing saves with their maps (docs/H2SAVE_FORMAT.md): little-endian, uncompressed, sections
 * located by content like the HoMM3 save reader. Objects other than heroes and towns come from the original map.
 */
import { decodeText } from './binreader.ts';
import { h2Terrain, H2_COLOR_TO_H3, H2_RACE_TO_HERO_CLASS, MP2_HEADER_SIZE, MP2_MAGIC } from './mp2.ts';
import { ICN } from './mp2objects.ts';
import type { GameDate, Hero, PlayerInfo, Tile, World } from '../model/world.ts';

const TILE_SIZE = 12;
const CASTLE_SIZE = 100;
const CASTLES = 72;
/** Heroes of the six races (9 each) that the record scan expects at least. */
const MIN_HEROES = 54;

export interface H2SaveHeader {
  /** The Price of Loyalty save (`ff ff ff ff` prefix, `.GX1`). */
  pol: boolean;
  size: number;
  /** Offset of the copied map header. */
  mapHeader: number;
  name: string;
  /** Colors (HoMM2 order) of the kingdoms in the map and those a human may play. */
  kingdoms: boolean[];
  humans: boolean[];
}

export function readH2SaveHeader(data: Uint8Array): H2SaveHeader | undefined {
  if (data.length < 64) return undefined;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const pol = v.getUint32(0, true) === 0xffffffff;
  const o = pol ? 4 : 0;
  const size = v.getUint32(o, true);
  if (size < 32 || size > 144 || v.getUint32(o + 4, true) !== size) return undefined;
  const h = o + 8;
  if (v.getUint32(h, true) !== MP2_MAGIC || data.length < h + MP2_HEADER_SIZE) return undefined;
  const flags = (at: number) => Array.from(data.subarray(h + at, h + at + 6), (b) => b !== 0);
  const name = decodeText(data.subarray(h + 58, h + 74)).replace(/\0.*$/s, '');
  return { pol, size, mapHeader: h, name, kingdoms: flags(8), humans: flags(14) };
}

export function looksLikeH2Save(data: Uint8Array): boolean {
  return readH2SaveHeader(data) !== undefined;
}

export interface H2SaveHero {
  id: number;
  name: string;
  race: number;
  /** Kingdom index (see `kingdomColors`), 0xff = nobody. */
  kingdom: number;
  x: number;
  y: number;
}

export interface H2SaveCastle {
  x: number;
  y: number;
  race: number;
  kingdom: number;
}

export interface H2Save {
  header: H2SaveHeader;
  heroes: H2SaveHero[];
  castles: H2SaveCastle[];
  tilesOffset: number;
  terrain: number[];
  /** Object type and bottom sprite (ICN type, frame) of every tile. */
  objects: { type: number; icn: number; frame: number; icn2: number; frame2: number }[];
  /** In-game date (from the save's own file name record), when found. */
  date?: GameDate;
  /** Owners of mines, sawmills, alchemist labs and lighthouses from their flags: entrance tile and HoMM2 color. */
  flags: { x: number; y: number; color: number }[];
  /** HoMM2 color of each kingdom index: the human first, then the others in color order. */
  kingdomColors: number[];
}

const printable = (b: Uint8Array) => b.length > 0 && b.every((c) => c >= 32 && c < 127);

function findAscii(data: Uint8Array, text: string, from = 0): number {
  const t = Array.from(text, (c) => c.charCodeAt(0));
  outer: for (let p = from; p + t.length <= data.length; p++) {
    for (let k = 0; k < t.length; k++) if (data[p + k] !== t[k]) continue outer;
    return p;
  }
  return -1;
}

export function readH2Save(data: Uint8Array): H2Save {
  const header = readH2SaveHeader(data);
  if (!header) throw new Error('not a HoMM2 save');
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);

  // heroes: fixed-size records (250 B PoL, 236 B SW) with the name at +14; the first two are always
  // Lord Kilburn and Sir Gallant (in every language of the original game they keep their names)
  const n0 = findAscii(data, 'Lord Kilburn\0', header.mapHeader + MP2_HEADER_SIZE);
  const n1 = n0 < 0 ? -1 : findAscii(data, 'Sir Gallant\0', n0);
  if (n0 < 0 || n1 < 0) throw new Error('HoMM2 save: hrdinové nenalezeni');
  const recSize = n1 - n0;
  const start = n0 - 14;
  const heroes: H2SaveHero[] = [];
  for (let k = 0; start + recSize * (k + 1) <= data.length; k++) {
    const s = start + recSize * k;
    const raw = data.subarray(s + 14, s + 27);
    const name = raw.subarray(0, raw.indexOf(0) < 0 ? raw.length : raw.indexOf(0));
    if (!printable(name)) break;
    heroes.push({ id: k, name: decodeText(name), race: data[s + 27], kingdom: data[s + 7], x: v.getUint32(s + 29, true), y: v.getUint32(s + 33, true) });
  }
  if (heroes.length < MIN_HEROES) throw new Error(`HoMM2 save: jen ${heroes.length} hrdinů`);

  // castles: 72 records of 100 B, each starting with its index
  const after = start + recSize * heroes.length;
  let cs = -1;
  for (let s = after; s + CASTLES * CASTLE_SIZE <= data.length && cs < 0; s++) {
    let ok = true;
    for (let i = 0; i < CASTLES && ok; i++) ok = data[s + CASTLE_SIZE * i] === i;
    if (ok) cs = s;
  }
  if (cs < 0) throw new Error('HoMM2 save: hrady nenalezeny');
  const castles: H2SaveCastle[] = [];
  for (let i = 0; i < CASTLES; i++) {
    const s = cs + CASTLE_SIZE * i;
    if (data[s + 4] >= header.size || data[s + 5] >= header.size || data[s + 3] > 6) continue;
    if (data[s + 1] === 0xff && data[s + 4] === 0 && data[s + 5] === 0) continue;
    castles.push({ race: data[s + 3], x: data[s + 4], y: data[s + 5], kingdom: data[s + 1] });
  }

  // tiles: size² records of 12 B (u16 terrain sprite, object sprites, …); an empty sprite slot has image 0xff
  const count = header.size * header.size;
  const tileOk = (s: number) => {
    for (let i = 0; i < count; i++) {
      const t = s + TILE_SIZE * i;
      if (v.getUint16(t, true) >= 432 || (data[t + 2] === 0 && data[t + 3] !== 0xff) || (data[t + 6] === 0 && data[t + 7] !== 0xff)) return false;
    }
    return true;
  };
  let tilesOffset = -1;
  for (let s = cs + CASTLES * CASTLE_SIZE; s + TILE_SIZE * count <= data.length && tilesOffset < 0; s++) if (tileOk(s)) tilesOffset = s;
  if (tilesOffset < 0) throw new Error('HoMM2 save: dlaždice nenalezeny');
  const terrain = Array.from({ length: count }, (_, i) => v.getUint16(tilesOffset + TILE_SIZE * i, true));
  const objects = Array.from({ length: count }, (_, i) => {
    const t = tilesOffset + TILE_SIZE * i;
    return { type: data[t + 9], icn: data[t + 2] >> 2, frame: data[t + 3], icn2: data[t + 6] >> 2, frame2: data[t + 7] };
  });

  // owners are kingdom indexes, not colors: verified on Skirmish (blue human, yellow) and River Crossing
  // (red human, blue, yellow) — the human's kingdom comes first, the rest follow in color order
  const human = header.humans.findIndex((h, c) => h && header.kingdoms[c]);
  const kingdomColors = [human, ...header.kingdoms.flatMap((k, c) => (k && c !== human ? [c] : []))].filter((c) => c >= 0);
  return { header, heroes, castles, tilesOffset, terrain, objects, date: findDate(data, header), flags: findFlags(objects, header.size), kingdomColors };
}

/**
 * The date follows the save's own file name (`O2B.GX1`, 8.3) stored ~660 B after the map header: `u16` day, week,
 * month 29 bytes after the name's start (o2a 1/1/1, o2b day 7, o2c day 2 — the names were changed after saving).
 */
function findDate(data: Uint8Array, header: H2SaveHeader): GameDate | undefined {
  const from = header.mapHeader + 600;
  for (let p = from; p < from + 120 && p + 36 < data.length; p++) {
    const end = data.indexOf(0, p);
    if (end < 0 || end - p < 5 || end - p > 12) continue;
    if (!/^[A-Za-z0-9_~-]{1,8}\.G[MX]\d$/.test(decodeText(data.subarray(p, end)))) continue;
    const u16 = (o: number) => data[p + o] | (data[p + o + 1] << 8);
    const [day, week, month] = [u16(29), u16(31), u16(33)];
    if (day >= 1 && day <= 7 && week >= 1 && week <= 4 && month >= 1 && month <= 99) return { day, week, month };
    return undefined;
  }
  return undefined;
}

/**
 * Ownership flags are sprites of FLAG32 in the tile's top slot, frame = base + color (fheroes2 `setOwnershipFlag`):
 * mine 14 on its entrance, lighthouse 56 on its entrance, alchemist lab 21 one tile above it, sawmill 28 one tile up
 * and right. Verified on o2b: the gem mine of the blue human 14, the yellow computer's mines 17.
 */
function findFlags(objects: H2Save['objects'], size: number): H2Save['flags'] {
  const out: H2Save['flags'] = [];
  objects.forEach((t, i) => {
    if (t.icn2 !== ICN.FLAG32) return;
    const x = i % size;
    const y = Math.floor(i / size);
    const f = t.frame2;
    if (f >= 14 && f < 20) out.push({ x, y, color: f - 14 });
    else if (f >= 56 && f < 62) out.push({ x, y, color: f - 56 });
    else if (f >= 21 && f < 27 && y + 1 < size) out.push({ x, y: y + 1, color: f - 21 });
    else if (f >= 28 && f < 34 && y + 1 < size && x > 0) out.push({ x: x - 1, y: y + 1, color: f - 28 });
  });
  return out;
}

/** World from an original HoMM2 save: terrain, heroes and town owners; objects come from the map (`mergeSaveWithMap`). */
export function parseH2Save(data: Uint8Array): World {
  const s = readH2Save(data);
  const { size } = s.header;
  const color = (k: number) => (k < s.kingdomColors.length ? H2_COLOR_TO_H3[s.kingdomColors[k]] : 0xff);
  const tiles: Tile[] = s.terrain.map((t) => ({ terrain: h2Terrain(t), terrainFrame: t, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 }));
  const heroes: Hero[] = s.heroes
    .filter((h) => h.kingdom !== 0xff && h.x < size && h.y < size)
    .map((h) => ({
      name: h.name,
      x: h.x,
      y: h.y,
      z: 0,
      owner: color(h.kingdom),
      heroType: h.id,
      heroClass: h.race < 6 ? H2_RACE_TO_HERO_CLASS[h.race] : undefined,
      ...(h.race < 6 ? { h2Race: h.race } : {}),
    }));
  const owners = [
    ...s.castles.map((c) => ({ x: c.x, y: c.y, z: 0, owner: c.kingdom === 0xff ? 0xff : color(c.kingdom) })),
    ...s.flags.map((f) => ({ x: f.x, y: f.y, z: 0, owner: H2_COLOR_TO_H3[f.color] })),
  ];
  const players: PlayerInfo[] = s.kingdomColors.map((c, i) => ({ color: H2_COLOR_TO_H3[c], human: i === 0 }));
  return {
    source: 'h2save',
    game: 'h2',
    name: s.header.name,
    size,
    levels: 1,
    tiles: [tiles],
    objects: [],
    heroes,
    players,
    currentPlayer: players[0]?.color,
    date: s.date,
    owners,
    h2Tiles: s.objects.map((t) => ({ type: t.type, icn: t.icn, frame: t.frame })),
    notes: [
      'Dlaždice nalezeny v savu HoMM2.',
      `Save původní HoMM2 (${s.header.pol ? 'The Price of Loyalty' : 'The Succession Wars'}) z mapy „${s.header.name}“, ` +
        `${size}×${size}; ${heroes.length} hrdinů na mapě, ${owners.filter((o) => o.owner !== 0xff).length} měst s vlastníkem.`,
      'Objekty se vezmou z původní mapy (.mp2 / .mx2), pokud ji načteš; sebrané a poražené ze savu zmizí.',
    ],
  };
}
