/**
 * Heroes of Might and Magic II maps (`.mp2` The Succession Wars, `.mx2` The Price of Loyalty), T93.
 * Layout as fheroes2 reads it (its sources are our documentation, no code copied), verified on all 97 maps of the
 * original game: every file is read exactly up to its 4-byte trailer. See docs/H2_NOTES.md.
 *
 * Objects are described per tile by sprites (ICN + frame) and an object type; T93 turns towns, heroes and the
 * capture table (mines, sawmills, labs, lighthouses) into map objects with HoMM3 classes, so the existing models
 * draw them. All other objects are kept raw in `Mp2Map.tiles` for the catalog (T94).
 */
import { BinReader, decodeText } from './binreader.ts';
import { h2MapObjects, h2PartsAt, isRoadPart, isStreamPart, mp2TileParts, type H2SpriteSink } from './mp2objects.ts';
import { OBJ } from '../model/h3objects.ts';
import { Terrain, blockMasks, type Hero, type MapObject, type ObjectTemplate, type PlayerInfo, type Tile, type TownInfo, type World } from '../model/world.ts';

/** First 4 bytes of every map (u32 LE 0x5C). */
export const MP2_MAGIC = 0x5c;
export const MP2_HEADER_SIZE = 428;
export const MP2_TILE_SIZE = 20;
export const MP2_ADDON_SIZE = 15;
const TOWN_TABLE = 72;
const CAPTURE_TABLE = 144;
export const MP2_VALID_SIZES = [36, 72, 108, 144];

/** HoMM2 colors in file order → HoMM3 player colors (red 0, blue 1, tan 2, green 3, orange 4, purple 5). */
export const H2_COLOR_TO_H3 = [1, 3, 0, 2, 4, 5];
/** HoMM2 races (knight, barbarian, sorceress, warlock, wizard, necromancer) → HoMM3 town style (docs/H2_NOTES.md). */
export const H2_RACE_TO_FACTION = [0, 6, 1, 5, 2, 4];
/** HoMM2 race → HoMM3 hero class with the closest look (knight, barbarian, druid, warlock, wizard, necromancer). */
export const H2_RACE_TO_HERO_CLASS = [0, 12, 3, 11, 5, 9];
export const H2_RACE_NAMES = ['rytíř', 'barbar', 'čarodějka', 'černokněžník', 'kouzelník', 'nekromant'];

/** Object types of the tile's `mapObjectType` byte (action objects = base + 128), the ones T93 uses. */
export const MP2_OBJ = { CASTLE: 163, RANDOM_TOWN: 176, RANDOM_CASTLE: 177, HERO: 183, JAIL: 251, SIGN: 130, BOTTLE: 221, EVENT: 147, SPHINX: 207 } as const;
/** ICN type (object name byte >> 2) of hero sprites on the map (frame = color × 7 + race, verified on 97 maps). */
const ICN_MINIHERO = 21;

export interface Mp2Tile {
  /** Terrain sprite index (TIL), which also gives the terrain type. */
  terrainImage: number;
  /** Bits 0–1 mirror the terrain sprite. */
  terrainFlags: number;
  objectType: number;
  /** Bottom and top sprite: ICN type (6 bits) and frame (255 = none). */
  icn1: number;
  image1: number;
  icn2: number;
  image2: number;
  /** quantity1 & 3: the bottom part's layer. */
  layer: number;
  /** Extra data: 1-based index of the info block for towns, heroes, signs… (13 bits of the quantity bytes). */
  metadata: number;
  uid1: number;
  uid2: number;
  nextAddon: number;
}

export interface Mp2Addon {
  next: number;
  icn1: number;
  image1: number;
  layer: number;
  icn2: number;
  image2: number;
  uid1: number;
  uid2: number;
}

export interface Mp2Town {
  x: number;
  y: number;
  /** 0–5 race, 6 random. */
  race: number;
  castle: boolean;
  /** From the info block: owner (HoMM2 color 0–5, 255 none), mage guild, name. */
  owner?: number;
  mageGuild?: number;
  name?: string;
  castleBuilt?: boolean;
}

export interface Mp2Capture {
  x: number;
  y: number;
  /** 0 sawmill, 1 alchemist lab, 2–6 mine (ore, sulfur, crystal, gems, gold), 0x64 lighthouse, 0x65 dragon city, 0x67 abandoned mine. */
  type: number;
}

export interface Mp2Hero {
  x: number;
  y: number;
  /** HoMM2 color 0–5 and race 0–5 from the hero sprite. */
  color: number;
  race: number;
  name?: string;
  army: { slot: number; creature: number; count: number }[];
  jail: boolean;
}

export interface Mp2Map {
  difficulty: number;
  name: string;
  description: string;
  size: number;
  /** Colors present / playable by a human (HoMM2 order blue, green, red, yellow, orange, purple). */
  kingdoms: boolean[];
  humans: boolean[];
  tiles: Mp2Tile[];
  addons: Mp2Addon[];
  towns: Mp2Town[];
  captures: Mp2Capture[];
  heroes: Mp2Hero[];
  /** Info blocks: total, and how many matched a tile (the rest are rumors and daily events). */
  blocks: number;
  matchedBlocks: number;
  lastUid: number;
}

export function looksLikeMp2(data: Uint8Array): boolean {
  if (data.length < MP2_HEADER_SIZE + 4) return false;
  if (data[0] !== MP2_MAGIC || data[1] || data[2] || data[3]) return false;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const w = v.getUint32(420, true);
  return MP2_VALID_SIZES.includes(w) && v.getUint32(424, true) === w;
}

function cString(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  return decodeText(end < 0 ? bytes : bytes.subarray(0, end)).trim();
}

/** HoMM2 terrain from the terrain sprite index (ranges verified on 97 maps, docs/H2_NOTES.md). */
export function h2Terrain(image: number): number {
  if (image < 30) return Terrain.Water;
  if (image < 92) return Terrain.Grass;
  if (image < 146) return Terrain.Snow;
  if (image < 208) return Terrain.Swamp;
  if (image < 262) return Terrain.Lava;
  if (image < 321) return Terrain.Sand; // desert
  if (image < 361) return Terrain.Dirt;
  if (image < 416) return Terrain.Wasteland;
  return Terrain.Sand; // beach
}

export function readMp2(data: Uint8Array): Mp2Map {
  if (!looksLikeMp2(data)) throw new Error('not a HoMM2 map (.mp2/.mx2)');
  const r = new BinReader(data, 4);
  const difficulty = r.u16();
  const flags = (at: number) => Array.from(data.subarray(at, at + 6), (b) => b !== 0);
  const kingdoms = flags(8);
  const humans = flags(14);
  const name = cString(data.subarray(58, 58 + 16));
  const description = cString(data.subarray(118, 118 + 200));
  r.pos = 420;
  const size = r.u32();
  r.u32();

  const tiles: Mp2Tile[] = [];
  for (let i = 0; i < size * size; i++) {
    const terrainImage = r.u16();
    const name1 = r.u8();
    const image1 = r.u8();
    const q1 = r.u8();
    const q2 = r.u8();
    const name2 = r.u8();
    const image2 = r.u8();
    const terrainFlags = r.u8();
    const objectType = r.u8();
    const nextAddon = r.u16();
    const uid1 = r.u32();
    const uid2 = r.u32();
    tiles.push({
      terrainImage,
      terrainFlags,
      objectType,
      icn1: name1 >> 2,
      image1,
      icn2: name2 >> 2,
      image2,
      layer: q1 & 3,
      metadata: ((q2 << 8) | q1) >> 3,
      uid1,
      uid2,
      nextAddon,
    });
  }

  const addons: Mp2Addon[] = [];
  const nAddons = r.u32();
  for (let i = 0; i < nAddons; i++) {
    const next = r.u16();
    const n1 = r.u8();
    const image1 = r.u8();
    const q = r.u8();
    const n2 = r.u8();
    const image2 = r.u8();
    // the bottom ICN byte of an addon is stored halved (fheroes2 multiplies it by 2)
    addons.push({ next, icn1: ((n1 * 2) & 0xff) >> 2, image1, layer: q & 3, icn2: n2 >> 2, image2, uid1: r.u32(), uid2: r.u32() });
  }

  const towns: Mp2Town[] = [];
  for (let i = 0; i < TOWN_TABLE; i++) {
    const [x, y, type] = [r.u8(), r.u8(), r.u8()];
    if (x === 0xff && y === 0xff) continue;
    towns.push({ x, y, race: type & 0x7f, castle: (type & 0x80) !== 0 });
  }
  const captures: Mp2Capture[] = [];
  for (let i = 0; i < CAPTURE_TABLE; i++) {
    const [x, y, type] = [r.u8(), r.u8(), r.u8()];
    if (x === 0xff && y === 0xff) continue;
    captures.push({ x, y, type });
  }
  r.u8(); // obelisk count
  let blocks = 0;
  for (;;) {
    const l = r.u8();
    const h = r.u8();
    if (!l && !h) break;
    blocks = 256 * h + l - 1;
  }

  // info blocks: block i belongs to the first tile with metadata i + 1 and a type that carries one
  const carriers = new Set<number>(Object.values(MP2_OBJ));
  const tileOfBlock = new Map<number, number>();
  tiles.forEach((t, i) => {
    if (t.metadata && carriers.has(t.objectType) && !tileOfBlock.has(t.metadata)) tileOfBlock.set(t.metadata, i);
  });
  const townAt = new Map(towns.map((t) => [t.y * size + t.x, t]));
  const heroes: Mp2Hero[] = [];
  let matchedBlocks = 0;
  for (let b = 0; b < blocks; b++) {
    const len = r.u16();
    if (!len) continue;
    const block = r.bytes(len);
    const ti = tileOfBlock.get(b + 1);
    if (ti === undefined) continue;
    const t = tiles[ti];
    const x = ti % size;
    const y = Math.floor(ti / size);
    if (len === 70 && (t.objectType === MP2_OBJ.CASTLE || t.objectType === MP2_OBJ.RANDOM_TOWN || t.objectType === MP2_OBJ.RANDOM_CASTLE)) {
      const town = townAt.get(ti);
      if (town) {
        town.owner = block[0];
        town.mageGuild = block[6];
        if (block[24]) town.name = cString(block.subarray(25, 38));
        town.castleBuilt = block[39] === 1;
        matchedBlocks++;
      }
    } else if (len === 76 && (t.objectType === MP2_OBJ.HERO || t.objectType === MP2_OBJ.JAIL)) {
      const sprite = t.icn1 === ICN_MINIHERO ? t.image1 : t.icn2 === ICN_MINIHERO ? t.image2 : -1;
      const jail = t.objectType === MP2_OBJ.JAIL;
      const army: Mp2Hero['army'] = [];
      if (block[1]) {
        for (let s = 0; s < 5; s++) {
          const count = block[7 + 2 * s] | (block[8 + 2 * s] << 8);
          if (count) army.push({ slot: s, creature: block[2 + s], count });
        }
      }
      heroes.push({
        x,
        y,
        color: jail || sprite < 0 ? 0xff : Math.floor(sprite / 7),
        race: jail ? block[60] : sprite < 0 ? 0 : sprite % 7,
        name: block[45] ? cString(block.subarray(46, 59)) : undefined,
        army,
        jail,
      });
      matchedBlocks++;
    } else matchedBlocks++;
  }
  const lastUid = r.u32();
  if (r.pos !== data.length) throw new Error(`MP2: ${data.length - r.pos} bajtů navíc za koncem dat`);
  return { difficulty, name, description, size, kingdoms, humans, tiles, addons, towns, captures, heroes, blocks, matchedBlocks, lastUid };
}

function template(defName: string, objClass: number, objSubclass: number, w: number, h: number, visit: { dx: number; dy: number }): ObjectTemplate {
  return { defName, objClass, objSubclass, printPriority: 0, ...blockMasks(w, h, visit) };
}

/**
 * HoMM2 terrain flags → `Tile.mirror` (bit 0 horizontal, bit 1 vertical). In HoMM2 bit 1 flips horizontally and bit 0
 * vertically: found by the seams between neighbouring `GROUND32.TIL` tiles on 10 maps (T101).
 */
export function h2Mirror(flags: number): number {
  return ((flags & 2) >> 1) | ((flags & 1) << 1);
}

const h3Color = (c: number | undefined) => (c !== undefined && c < 6 ? H2_COLOR_TO_H3[c] : 0xff);

/** World from a HoMM2 map: terrain with roads and streams, towns, heroes and all other objects (catalog T94, `mp2objects.ts`). */
export function parseMp2(data: Uint8Array): World {
  const m = readMp2(data);
  const parts = mp2TileParts(m);
  const tiles: Tile[] = m.tiles.map((t, i) => ({
    terrain: h2Terrain(t.terrainImage),
    terrainFrame: t.terrainImage,
    river: parts[i].ground.some((p) => isStreamPart(p.icn, p.frame)) ? 1 : 0,
    riverFrame: 0,
    road: parts[i].ground.some((p) => isRoadPart(p.icn, p.frame)) ? 1 : 0,
    roadFrame: 0,
    mirror: h2Mirror(t.terrainFlags),
  }));

  // roads and streams are no objects: painted on the ground with shadows and flat details (2D look, T101)
  const sink: H2SpriteSink = {
    ground: parts.map((p) => p.ground.filter((q) => isRoadPart(q.icn, q.frame) || isStreamPart(q.icn, q.frame)).map((q) => ({ icn: q.icn, frame: q.frame }))),
    castles: new Map(),
  };
  const others = h2MapObjects(m, (i) => tiles[i].terrain, sink);
  const objects: MapObject[] = [];
  for (const t of m.towns) {
    // the table holds the entrance; HoMM3 town templates are anchored 2 tiles right of it
    const faction = t.race < 6 ? H2_RACE_TO_FACTION[t.race] : undefined;
    const town: TownInfo = { faction, fort: (t.castleBuilt ?? t.castle) ? 1 : 0, capitol: false, mageGuild: t.mageGuild ?? 0, ...(t.race < 6 ? { h2Race: t.race } : {}) };
    const tpl = template('h2town', OBJ.TOWN, faction ?? 0, 5, 3, { dx: -2, dy: 0 });
    const castle = sink.castles.get(t.y * m.size + t.x);
    if (castle) tpl.h2Parts = h2PartsAt(castle, m.size, t.x + 2, t.y);
    objects.push({ x: t.x + 2, y: t.y, z: 0, template: tpl, owner: h3Color(t.owner), town });
  }
  objects.push(...others);

  const heroes: Hero[] = m.heroes
    .filter((h) => !h.jail)
    .map((h) => ({
      name: h.name || 'Hrdina',
      x: h.x,
      y: h.y,
      z: 0,
      owner: h3Color(h.color),
      heroClass: H2_RACE_TO_HERO_CLASS[h.race],
      ...(h.race < 6 ? { h2Race: h.race } : {}),
      army: h.army,
    }));

  const players: PlayerInfo[] = m.kingdoms.flatMap((present, c) => (present ? [{ color: H2_COLOR_TO_H3[c], human: m.humans[c] }] : []));
  const notes = [
    `Mapa HoMM2 „${m.name}“ ${m.size}×${m.size}: ${m.towns.length} měst, ${others.length} dalších objektů, ${heroes.length} hrdinů.`,
  ];
  return { source: 'mp2', game: 'h2', name: m.name, size: m.size, levels: 1, tiles: [tiles], objects, heroes, players, notes, h2Ground: sink.ground };
}
