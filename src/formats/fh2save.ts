/**
 * fheroes2 savegames (`.sav`, `.savc`), T97/T98 — the format of the open-source HoMM2 engine the user plays with.
 * Verified on saves of fheroes2 1.1.14 (format 10032) in `local/reference/m7/`; see docs/FH2SAVE_FORMAT.md.
 *
 * Big-endian throughout. An uncompressed header (map file name, name, size, colors, date) is followed by a zlib
 * stream with the world: tiles (terrain, object sprites, hero on the tile) and the hero array. Objects other than
 * heroes are taken from the original `.mp2` map (`mergeSaveWithMap`), like a HoMM3 save without its object list.
 */
import { decodeText } from './binreader.ts';
import { h2Mirror, h2Terrain, H2_COLOR_TO_H3, H2_RACE_NAMES, H2_RACE_TO_HERO_CLASS } from './mp2.ts';
import { MP2_OBJ } from './mp2.ts';
import type { GameDate, Hero, PlayerInfo, Tile, World } from '../model/world.ts';

export const FH2_MAGIC = 0xff03;
/** Save format versions this reader was verified on. */
export const FH2_VERIFIED_VERSIONS = [10032];

class BE {
  pos: number;
  private data: Uint8Array;
  private view: DataView;
  constructor(data: Uint8Array, pos = 0) {
    this.data = data;
    this.pos = pos;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }
  private need(n: number) {
    if (this.pos + n > this.data.length) throw new RangeError(`fheroes2 save: konec dat na ${this.pos}`);
  }
  u8() {
    this.need(1);
    return this.data[this.pos++];
  }
  u16() {
    this.need(2);
    const v = this.view.getUint16(this.pos);
    this.pos += 2;
    return v;
  }
  i16() {
    this.need(2);
    const v = this.view.getInt16(this.pos);
    this.pos += 2;
    return v;
  }
  u32() {
    this.need(4);
    const v = this.view.getUint32(this.pos);
    this.pos += 4;
    return v;
  }
  str() {
    const n = this.u32();
    if (n > 0x10000) throw new RangeError(`fheroes2 save: řetězec ${n} B na ${this.pos - 4}`);
    this.need(n);
    const s = decodeText(this.data.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }
}

/** fheroes2 color bit (1 blue, 2 green, 4 red, 8 yellow, 0x10 orange, 0x20 purple) → HoMM2 color index 0–5. */
export function fh2ColorIndex(bit: number): number | undefined {
  for (let i = 0; i < 6; i++) if (bit === 1 << i) return i;
  return undefined;
}

export interface Fh2Header {
  version: number;
  /** Map file the game was started from, e.g. `SKIRMISH.MX2`. */
  mapFile: string;
  name: string;
  description: string;
  size: number;
  difficulty: number;
  /** Bit sets of fheroes2 colors: kingdoms in the game and colors a human may play (not who actually does). */
  kingdoms: number;
  humans: number;
  /** 0 The Succession Wars, 1 The Price of Loyalty. */
  gameVersion: number;
  date: GameDate;
  /** Offset of the zlib stream and its sizes. */
  bodyOffset: number;
  rawSize: number;
  zipSize: number;
}

export function looksLikeFh2Save(data: Uint8Array): boolean {
  if (data.length < 16 || data[0] !== 0xff || data[1] !== 0x03) return false;
  const n = (data[2] << 24) | (data[3] << 16) | (data[4] << 8) | data[5];
  return n > 0 && n < 8 && /^\d+$/.test(decodeText(data.subarray(6, 6 + n)));
}

export function readFh2Header(data: Uint8Array): Fh2Header {
  if (!looksLikeFh2Save(data)) throw new Error('not a fheroes2 save');
  const r = new BE(data, 2);
  const versionText = r.str();
  const version = r.u16();
  if (String(version) !== versionText) throw new Error(`fheroes2 save: verze ${versionText} ≠ ${version}`);
  r.u16(); // requirements (0x4000 = needs The Price of Loyalty)
  const mapFile = r.str();
  const name = r.str();
  const description = r.str();
  const size = r.u16();
  if (r.u16() !== size) throw new Error('fheroes2 save: mapa není čtvercová');
  const difficulty = r.u8();
  const players = r.u8();
  r.pos += 2 * players; // race and alliance per color
  const kingdoms = r.u8();
  const humans = r.u8();
  r.u8(); // colors for the computer
  r.u8(); // colors with a random race
  r.pos += 12; // victory and loss conditions
  r.u32(); // timestamp
  r.u8(); // start with a hero in the first castle
  const gameVersion = r.u32();
  const day = r.u32();
  const week = r.u32();
  const month = r.u32();
  // the rest of the header varies (language, creator notes, game type); the zlib stream is announced by its raw
  // and compressed size, 4 zero bytes and the zlib header
  for (let p = r.pos; p + 12 <= data.length && p < r.pos + 64; p++) {
    const v = new DataView(data.buffer, data.byteOffset + p);
    const rawSize = v.getUint32(0);
    const zipSize = v.getUint32(4);
    if (zipSize && p + 12 + zipSize === data.length && data[p + 12] === 0x78) {
      return { version, mapFile, name, description, size, difficulty, kingdoms, humans, gameVersion, date: { month, week, day }, bodyOffset: p + 12, rawSize, zipSize };
    }
  }
  throw new Error('fheroes2 save: komprimovaná data nenalezena');
}

export interface Fh2Tile {
  terrainImage: number;
  terrainFlags: number;
  objectType: number;
  /** Main object part: ICN type and frame. */
  icn: number;
  frame: number;
  /** Index of the hero standing here in the hero array, 0xff = none. */
  occupant: number;
}

export interface Fh2Hero {
  id: number;
  name: string;
  /** HoMM2 color index 0–5, undefined = nobody's (in the pool or in a jail). */
  color?: number;
}

export interface Fh2World {
  size: number;
  tiles: Fh2Tile[];
  heroes: Fh2Hero[];
  /** Offset right after the tiles (start of the hero array). */
  heroesOffset: number;
  /** Capturable objects (`map_captureobj`): entrance tile index, object type and owner color index. */
  captured: Fh2Captured[];
}

export interface Fh2Captured {
  index: number;
  type: number;
  color?: number;
}

/** Object types in `map_captureobj`: 129 alchemist lab, 151 mine, 157 sawmill, 163 castle, 164 town, 192 lighthouse… */
const MAX_OBJECT_TYPE = 256;

/**
 * The captured-objects map lies after castles and kingdoms, whose records are not decoded: found as `u32` count and
 * 15 B records (`u32` tile, `u16` type, `u8` color bit, 8 B guardians) with strictly increasing tiles (a sorted map).
 */
function findCaptured(body: Uint8Array, from: number, tiles: number): Fh2Captured[] {
  const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
  for (let p = from; p + 4 <= body.length; p++) {
    const n = v.getUint32(p);
    if (n < 1 || n > tiles || p + 4 + 15 * n > body.length) continue;
    const out: Fh2Captured[] = [];
    let prev = -1;
    for (let k = 0; k < n; k++) {
      const q = p + 4 + 15 * k;
      const index = v.getUint32(q);
      const type = v.getUint16(q + 4);
      const bit = body[q + 6];
      if (index <= prev || index >= tiles || !type || type >= MAX_OBJECT_TYPE || (bit && fh2ColorIndex(bit) === undefined)) break;
      out.push({ index, type, color: bit ? fh2ColorIndex(bit) : undefined });
      prev = index;
    }
    if (out.length === n && n >= 2) return out;
  }
  return [];
}

/** Parses the decompressed world: tiles exactly, then the names and owners of the hero records. */
export function readFh2World(body: Uint8Array): Fh2World {
  const r = new BE(body);
  const size = r.u32();
  if (r.u32() !== size) throw new Error('fheroes2 save: svět není čtvercový');
  const count = r.u32();
  if (count !== size * size) throw new Error(`fheroes2 save: ${count} dlaždic místo ${size * size}`);
  const part = () => {
    r.u8();
    r.u32();
    r.u8();
    r.u8();
  };
  const tiles: Fh2Tile[] = [];
  for (let i = 0; i < count; i++) {
    if (r.u32() !== i) throw new Error(`fheroes2 save: dlaždice ${i} mimo pořadí na ${r.pos - 4}`);
    const terrainImage = r.u16();
    const terrainFlags = r.u8();
    r.u16(); // passability
    r.u8(); // main object part: layer, UID, ICN type, frame
    r.u32();
    const icn = r.u8();
    const frame = r.u8();
    const objectType = r.u16();
    r.u8(); // fog
    const meta = r.u32();
    r.pos += 4 * meta;
    const occupant = r.u8();
    r.u8(); // marked as road
    for (let layer = 0; layer < 2; layer++) {
      const n = r.u32();
      if (n > 64) throw new Error(`fheroes2 save: ${n} částí objektu na dlaždici ${i}`);
      for (let k = 0; k < n; k++) part();
    }
    r.u8(); // boat owner
    tiles.push({ terrainImage, terrainFlags, objectType, icn, frame, occupant });
  }

  // hero array: u32 count, records of variable length (skills, position, army, artifacts…). Index 0 is the
  // placeholder „unknown“ hero, 1–54 the six races by 9, then campaign heroes. Each record holds its name
  // (u32 length + text, cp1250, the game's language) followed by the owner's color bit (0 = nobody).
  const heroesOffset = r.pos;
  const n = r.u32();
  if (n > 256) throw new Error(`fheroes2 save: ${n} hrdinů`);
  const heroes: Fh2Hero[] = [];
  for (let p = r.pos; heroes.length < n && p + 5 < body.length; p++) {
    const len = (body[p] << 24) | (body[p + 1] << 16) | (body[p + 2] << 8) | body[p + 3];
    if (len < 2 || len > 32 || p + 5 + len > body.length) continue;
    const name = decodeText(body.subarray(p + 4, p + 4 + len));
    if (!/^[\p{L}\p{N}][\p{L}\p{N}' .,!-]*$/u.test(name)) continue;
    const bit = body[p + 4 + len];
    if (bit && fh2ColorIndex(bit) === undefined) continue;
    heroes.push({ id: heroes.length, name, color: bit ? fh2ColorIndex(bit) : undefined });
    p += 3 + len;
  }
  if (heroes.length !== n) throw new Error(`fheroes2 save: nalezeno ${heroes.length} z ${n} hrdinů`);
  const captured = findCaptured(body, r.pos, count);
  // the castles on the map must be among the captured objects, else the find went wrong
  const castles = tiles.filter((t) => t.objectType === MP2_OBJ.CASTLE).length;
  const valid = castles === 0 || captured.some((c) => c.type === MP2_OBJ.CASTLE);
  return { size, tiles, heroes, heroesOffset, captured: valid ? captured : [] };
}

export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** World from a fheroes2 save: terrain and heroes; objects come from the original map (`mergeSaveWithMap`). */
export async function parseFh2Save(data: Uint8Array): Promise<World> {
  const h = readFh2Header(data);
  const body = await inflate(data.subarray(h.bodyOffset));
  const w = readFh2World(body);
  if (w.size !== h.size) throw new Error(`fheroes2 save: velikost ${w.size} ≠ ${h.size}`);
  const tiles: Tile[] = w.tiles.map((t) => ({
    terrain: h2Terrain(t.terrainImage),
    terrainFrame: t.terrainImage,
    river: 0,
    riverFrame: 0,
    road: 0,
    roadFrame: 0,
    mirror: h2Mirror(t.terrainFlags),
  }));
  // heroes on the map: the tile says who stands there, the record gives name and owner
  const heroes: Hero[] = [];
  w.tiles.forEach((t, i) => {
    if (t.objectType !== MP2_OBJ.HERO || t.occupant === 0xff) return;
    const rec = w.heroes[t.occupant];
    if (!rec) return;
    const race = rec.id >= 1 && rec.id <= 54 ? Math.floor((rec.id - 1) / 9) : undefined;
    heroes.push({
      name: rec.name,
      x: i % w.size,
      y: Math.floor(i / w.size),
      z: 0,
      owner: rec.color !== undefined ? H2_COLOR_TO_H3[rec.color] : 0xff,
      heroType: rec.id,
      heroClass: race !== undefined ? H2_RACE_TO_HERO_CLASS[race] : undefined,
      ...(race !== undefined ? { h2Race: race } : {}),
    });
  });
  const owners = w.captured.map((c) => ({
    x: c.index % w.size,
    y: Math.floor(c.index / w.size),
    z: 0,
    owner: c.color !== undefined ? H2_COLOR_TO_H3[c.color] : 0xff,
  }));
  const players: PlayerInfo[] = [];
  for (let c = 0; c < 6; c++) if (h.kingdoms & (1 << c)) players.push({ color: H2_COLOR_TO_H3[c], human: (h.humans & (1 << c)) !== 0 });
  const humans = players.filter((p) => p.human);
  const verified = FH2_VERIFIED_VERSIONS.includes(h.version);
  const notes = [
    'Dlaždice nalezeny v savu fheroes2.',
    `Save fheroes2 (formát ${h.version}${verified ? '' : ', neověřená verze'}) z mapy „${h.name}“ (${h.mapFile}), ${h.size}×${h.size}, ` +
      `${h.date.month}. měsíc, ${h.date.week}. týden, ${h.date.day}. den; ${heroes.length} hrdinů na mapě.`,
    `Objekty se vezmou z původní mapy ${h.mapFile}, pokud ji načteš; vlastníci ${owners.length} dolů a měst jsou ze savu ` +
      '(sebrané suroviny, poražené příšery a další zmizí).',
  ];
  return {
    source: 'fh2save',
    game: 'h2',
    name: h.name,
    size: h.size,
    levels: 1,
    tiles: [tiles],
    objects: [],
    heroes,
    players,
    currentPlayer: humans.length === 1 ? humans[0].color : undefined,
    date: h.date,
    owners,
    h2Tiles: w.tiles.map((t) => ({ type: t.objectType, icn: t.icn, frame: t.frame })),
    notes,
  };
}

export { H2_RACE_NAMES };
