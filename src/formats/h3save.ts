import { BinReader, decodeText } from './binreader.ts';
import type { GameDate, Hero, MapObject, ObjectTemplate, PlayerInfo, Tile, TownInfo, World } from '../model/world.ts';
import { OBJ } from '../model/h3objects.ts';
import { FACTION_COUNT } from './h3m.ts';
import { PLAYER_NAMES, templateTiles, townFromBuildings } from '../model/world.ts';

/**
 * Heroes III savegame (.GM1, .GM2-8, .CGM) reader — EXPERIMENTAL / HEURISTIC.
 *
 * The SoD savegame format is not publicly documented. A save is a gzip stream (decompressed by the
 * caller) that is mostly a dump of the game's in-memory structures. We therefore locate the parts we
 * need by pattern search instead of parsing the file front to back:
 *
 *  - Heroes: an array of hero records ordered by hero id. Two layouts verified on real saves
 *    (`HERO_LAYOUTS`): SoD / HD Edition 0x429 B per record, HotA 0x488 B (everything after x,y,z
 *    shifted by +6). We look for the longest run of records whose id = index, starting with Orrin.
 *  - Terrain: we look for `size*size*levels` consecutive tile records with a fixed stride whose
 *    terrain/river/road bytes are all in range (same 7 leading fields as in .h3m).
 *
 * Everything found is reported in `notes` so the heuristics can be refined with real save files.
 * See docs/SAVEGAME_FORMAT.md.
 */

/** Where things are inside one hero record (relative to x at +0). */
export interface HeroLayout {
  game: 'SoD' | 'HotA';
  size: number;
  owner: number;
  id: number;
  heroClass: number;
  armyTypes: number;
  armyCounts: number;
  name: number;
  /** Upper bound of records to read. */
  maxHeroes: number;
}

/** Verified on save-1 (HD Edition, 2026-12-14) and save-2 (HotA 1.7, 2026-12-15) — docs/SAVEGAME_FORMAT.md. */
export const HERO_LAYOUTS: Record<HeroLayout['game'], HeroLayout> = {
  SoD: { game: 'SoD', size: 0x429, owner: 0x14, id: 0x1e, heroClass: 0x1f, armyTypes: 0x85, armyCounts: 0xa1, name: 0xbd, maxHeroes: 156 },
  HotA: { game: 'HotA', size: 0x488, owner: 0x1a, id: 0x24, heroClass: 0x25, armyTypes: 0x8b, armyCounts: 0xa7, name: 0xc3, maxHeroes: 256 },
};

const VALID_SIZES = [36, 72, 108, 144, 180, 216, 252];

export interface SaveScanResult {
  magic: string;
  size?: number;
  levels?: number;
  tileOffset?: number;
  /** Start of the template list = end of the tile records. */
  templatesOffset?: number;
  /** Objects on the map read from the save (removed ones excluded). */
  objects?: number;
  heroArrayOffset?: number;
  /** Which hero record layout matched (tells SoD and HotA saves apart). */
  heroLayout?: HeroLayout['game'];
  /** Number of hero records in the array (on and off the map). */
  heroRecords?: number;
  heroes: Hero[];
  /** Start of the 8 player records. */
  playersOffset?: number;
  playerRecordSize?: number;
  /** Start of the arrays of flaggable objects (mines, dwellings, towns). */
  owned?: Partial<Record<OwnedArraySpec['kind'], number>>;
  /** Offset of the u16 day (week and month follow). */
  dateOffset?: number;
}

export function saveMagic(data: Uint8Array): string {
  return decodeText(data.subarray(0, 8)).replace(/[^\x20-\x7e]/g, '.');
}

export function looksLikeSave(data: Uint8Array): boolean {
  const m = saveMagic(data);
  return m.startsWith('H3SVG') || m.startsWith('H3SVC'); // H3SVC = campaign save (.cgm)
}

function isNameByte(c: number): boolean {
  // letters incl. windows-1250 accented range, space, apostrophe, dash, dot (campaign hero "Gen. Kendal")
  return (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x20 || c === 0x27 || c === 0x2d || c === 0x2e || (c >= 0xc0 && c < 0xff);
}

/** A plausible hero name: 2-12 name chars starting with an uppercase letter, zero-terminated. */
function readHeroName(data: Uint8Array, off: number): string | undefined {
  const first = data[off];
  if (!((first >= 0x41 && first <= 0x5a) || (first >= 0xc0 && first <= 0xde))) return undefined;
  let len = 0;
  while (len < 13 && data[off + len] !== 0) {
    if (!isNameByte(data[off + len])) return undefined;
    len++;
  }
  if (len < 2 || len > 12) return undefined;
  return decodeText(data.subarray(off, off + len));
}

/**
 * Finds the heroes array: the offset where most consecutive records have id = index and a valid name,
 * trying every known layout. Returns heroes standing on the map.
 */
export function findHeroArray(
  data: Uint8Array,
  mapSize?: number,
  layouts: HeroLayout[] = Object.values(HERO_LAYOUTS),
): { offset: number; heroes: Hero[]; layout: HeroLayout; records: number; unowned: number } | undefined {
  let best: { offset: number; count: number; layout: HeroLayout } | undefined;
  for (const L of layouts) {
    const limit = data.length - L.size * 8;
    for (let off = 0; off < limit; off++) {
      // the array starts with hero id 0 (Orrin); each record carries its own id = index
      if (data[off + L.id] !== 0 || data[off + L.id + L.size] !== 1) continue;
      if (!readHeroName(data, off + L.name)) continue;
      let count = 0;
      for (let i = 0; i < L.maxHeroes; i++) {
        const o = off + i * L.size;
        if (o + L.size > data.length) break;
        if (data[o + L.id] !== i || !readHeroName(data, o + L.name)) break;
        count++;
      }
      if (count >= 8 && (!best || count > best.count)) best = { offset: off, count, layout: L };
    }
  }
  if (!best) return undefined;

  const L = best.layout;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const heroes: Hero[] = [];
  let unowned = 0;
  for (let i = 0; i < best.count; i++) {
    const o = best.offset + i * L.size;
    const x = view.getInt16(o, true);
    const y = view.getInt16(o + 2, true);
    const z = view.getInt16(o + 4, true);
    const onMap = x >= 0 && y >= 0 && (z === 0 || z === 1) && (!mapSize || (x < mapSize && y < mapSize));
    if (!onMap) continue;
    // Owner 255 with a position = not really on the map (tavern pool / defeated, stale coordinates).
    // Seen on save-2: Thant at 124,56 is a treasure chest tile, no prison there. Prisons come from the .h3m.
    if (data[o + L.owner] === 0xff) {
      unowned++;
      continue;
    }
    const army: NonNullable<Hero['army']> = [];
    for (let slot = 0; slot < 7; slot++) {
      const creature = view.getInt32(o + L.armyTypes + slot * 4, true);
      const count = view.getInt32(o + L.armyCounts + slot * 4, true);
      if (creature >= 0 && count > 0) army.push({ slot, creature, count });
    }
    heroes.push({
      name: readHeroName(data, o + L.name)!,
      x,
      y,
      z,
      owner: data[o + L.owner],
      heroType: i,
      heroClass: data[o + L.heroClass],
      army,
    });
  }
  return { offset: best.offset, heroes, layout: L, records: best.count, unowned };
}

/** Tile record in a save: 7 bytes as in h3m, then 11 B of game state, u32 entry count at +18, 4 B per entry. */
export const SAVE_TILE_FIXED = 22;
/** Template record in a save after its u16-prefixed name: w, h, 4 masks × 6 B, u16 class, u32 subtype, u8 flat. */
export const SAVE_TEMPLATE_BODY = 33;

function saveTileOk(data: Uint8Array, o: number): number {
  if (o + SAVE_TILE_FIXED > data.length) return -1;
  // HotA adds terrains (highlands, wasteland) after rock; their sprites have up to 118 frames (hm1a, HotA 1.8.1)
  const maxFrame = data[o] >= 10 ? 128 : 80;
  if (data[o] > 11 || data[o + 1] >= maxFrame || data[o + 2] > 4 || data[o + 4] > 3) return -1;
  const n = data[o + 18] | (data[o + 19] << 8) | (data[o + 20] << 16) | (data[o + 21] << 24);
  return n >= 0 && n <= 64 ? n : -1;
}

/** Walks `count` variable-length tile records from `off`; end offset, or undefined when a record is implausible. */
function walkSaveTiles(data: Uint8Array, off: number, count: number): number | undefined {
  let o = off;
  for (let i = 0; i < count; i++) {
    const n = saveTileOk(data, o);
    if (n < 0) return undefined;
    o += SAVE_TILE_FIXED + 4 * n;
  }
  return o;
}

/** u32 count, then the first template: u16 name length and an ASCII name ending in ".def". */
function isTemplateListAt(data: Uint8Array, o: number): boolean {
  if (o + 6 > data.length) return false;
  const n = data[o] | (data[o + 1] << 8) | (data[o + 2] << 16) | (data[o + 3] << 24);
  const len = data[o + 4] | (data[o + 5] << 8);
  if (n <= 0 || n > 100000 || len < 5 || len > 14 || o + 6 + len > data.length) return false;
  const name = String.fromCharCode(...data.subarray(o + 6, o + 6 + len));
  return /^[\x21-\x7e]+\.def$/i.test(name);
}

export interface SaveMapData {
  tilesOffset: number;
  templatesOffset: number;
  templates: number;
  /** Start of the object list (u32 count, then 5 B per object) and the offset just after it. */
  objectsOffset: number;
  endOffset: number;
  /** All objects in the save's list, including removed ones and heroes. */
  objectRecords: number;
  tiles: Tile[][];
  objects: MapObject[];
  /** Objects in the save's list that no tile refers to any more (picked up, defeated…), left out. */
  removed: number;
  /** Monsters whose anchor was moved one tile left (HotA, see `shiftedMonster`). */
  monstersShifted: number;
}

/**
 * HotA saves store determined random monsters one tile right of the .h3m position, with a template whose
 * only tile is at dx = −1 (verified on `h3a`: the monster stands on the left tile, as in the game). The SoD
 * DEF we draw expects the monster on the anchor, so such a template is moved back: anchor x − 1, masks + 1.
 */
export function shiftedMonster(t: ObjectTemplate, cache = new Map<ObjectTemplate, ObjectTemplate | null>()): ObjectTemplate | undefined {
  if (t.objClass !== OBJ.MONSTER) return undefined;
  let hit = cache.get(t);
  if (hit === undefined) {
    const tiles = templateTiles(t).filter((k) => k.blocked || k.visitable);
    hit =
      tiles.length && tiles.every((k) => k.dx <= -1)
        ? { ...t, passable: t.passable.map((b) => ((b << 1) | 1) & 0xff), visitable: t.visitable.map((b) => (b << 1) & 0xff) }
        : null;
    cache.set(t, hit);
  }
  return hit ?? undefined;
}

/**
 * Terrain and objects stored in the save (verified 2026-12-16 on HD Edition and HotA saves, see
 * docs/SAVEGAME_FORMAT.md): `size²·levels` variable-length tile records, directly followed by the
 * template list and the object list (x, y, z, u16 template index). An object is on the map while
 * some tile lists it; boats are kept regardless (no tile lists them).
 */
export function findSaveMap(data: Uint8Array, size: number, levels: number, from = 0): SaveMapData | undefined {
  const count = size * size * levels;
  const limit = Math.min(data.length, from + 0x20000);
  for (let off = from; off < limit; off++) {
    if (saveTileOk(data, off) < 0) continue;
    const end = walkSaveTiles(data, off, count);
    if (end === undefined || !isTemplateListAt(data, end)) continue;
    try {
      return readSaveMap(data, off, end, size, levels);
    } catch {
      continue;
    }
  }
  return undefined;
}

function readSaveMap(data: Uint8Array, tilesOffset: number, templatesOffset: number, size: number, levels: number): SaveMapData {
  const r = new BinReader(data, tilesOffset);
  const tiles: Tile[][] = [];
  const referenced = new Set<number>();
  for (let z = 0; z < levels; z++) {
    const level: Tile[] = [];
    for (let i = 0; i < size * size; i++) {
      const t = r.bytes(7);
      level.push({ terrain: t[0], terrainFrame: t[1], river: t[2], riverFrame: t[3], road: t[4], roadFrame: t[5], mirror: t[6] });
      r.skip(11);
      const n = r.u32();
      for (let e = 0; e < n; e++) {
        referenced.add(r.u16());
        r.skip(2);
      }
    }
    tiles.push(level);
  }

  const templates: ObjectTemplate[] = [];
  const nTemplates = r.u32();
  for (let i = 0; i < nTemplates; i++) {
    const defName = decodeText(r.bytes(r.u16()));
    const body = r.bytes(SAVE_TEMPLATE_BODY);
    templates.push({
      defName,
      passable: body.slice(8, 14),
      visitable: body.slice(20, 26),
      objClass: body[26] | (body[27] << 8),
      objSubclass: (body[28] | (body[29] << 8) | (body[30] << 16) | (body[31] << 24)) >>> 0,
      printPriority: body[32],
    });
  }

  const objects: MapObject[] = [];
  const objectsOffset = r.pos;
  const nObjects = r.u32();
  let removed = 0;
  let monstersShifted = 0;
  const shiftedCache = new Map<ObjectTemplate, ObjectTemplate | null>();
  for (let i = 0; i < nObjects; i++) {
    const x = r.u8();
    const y = r.u8();
    const z = r.u8();
    const template = templates[r.u16()];
    if (!template) throw new Error(`objekt ${i}: neplatná šablona`);
    if (template.objClass === OBJ.HERO || template.objClass === OBJ.RANDOM_HERO) continue; // heroes come from the hero array
    if (!referenced.has(i) && template.objClass !== OBJ.BOAT) {
      removed++;
      continue;
    }
    const shifted = shiftedMonster(template, shiftedCache);
    if (shifted) {
      monstersShifted++;
      objects.push({ x: x - 1, y, z, template: shifted });
    } else objects.push({ x, y, z, template });
  }
  return {
    tilesOffset,
    templatesOffset,
    templates: nTemplates,
    objectsOffset,
    endOffset: r.pos,
    objectRecords: nObjects,
    tiles,
    objects,
    removed,
    monstersShifted,
  };
}

/**
 * Arrays of flaggable objects (verified 2026-12-16 on HD Edition, HotA and campaign saves,
 * docs/SAVEGAME_FORMAT.md): one record per object of the classes below, in the order of the object list,
 * with the owner (0..7, 0xFF = none) and the position (anchor or an entrance tile). Record sizes differ
 * between SoD and HotA (HotA towns even vary, they carry a u16-prefixed name), so the arrays are found by
 * matching positions against the objects read from the save.
 */
export interface OwnedArraySpec {
  kind: 'mine' | 'dwelling' | 'town';
  classes: number[];
  ownerAt: number;
  /** Position x, y, z inside the record; 'end' = the last 3 bytes. */
  posAt: number | 'end';
  /** Variable-length records that start with their own index (towns): walk from record to record. */
  indexAt?: number;
}
export const OWNED_ARRAYS: OwnedArraySpec[] = [
  // lighthouses share the mine array (seen on the Viking map in HotA saves)
  { kind: 'mine', classes: [OBJ.MINE, OBJ.ABANDONED_MINE, OBJ.LIGHTHOUSE], ownerAt: 0, posAt: 'end' },
  { kind: 'dwelling', classes: [OBJ.CREATURE_GENERATOR1, OBJ.CREATURE_GENERATOR4], ownerAt: 0, posAt: 15 },
  { kind: 'town', classes: [OBJ.TOWN], ownerAt: 1, posAt: 5, indexAt: 0 },
];

const OWNED_LABELS: Record<OwnedArraySpec['kind'], string> = { mine: 'doly a majáky', dwelling: 'obydlí', town: 'města' };

export interface OwnedArray {
  kind: OwnedArraySpec['kind'];
  offset: number;
  /** Record size, 0 = variable. */
  recordSize: number;
  /** Indexes into the objects passed in, in record order. */
  objects: number[];
  owners: number[];
  /** Start offset of each record. */
  starts: number[];
}

/** Anchor and entrance tiles of an object (where an owned-array record may point). */
function objectTiles(o: MapObject): Set<string> {
  const tiles = new Set([`${o.x},${o.y},${o.z}`]);
  for (const t of templateTiles(o.template)) if (t.visitable) tiles.add(`${o.x + t.dx},${o.y + t.dy},${o.z}`);
  return tiles;
}

const MAX_RECORD = 0x800;

/** Finds the record array of one spec between `from` and `to`. */
export function findOwnedArray(data: Uint8Array, objects: MapObject[], spec: OwnedArraySpec, from = 0, to = data.length): OwnedArray | undefined {
  const idx = objects.flatMap((o, i) => (spec.classes.includes(o.template.objClass) ? [i] : []));
  if (!idx.length) return undefined;
  const tiles = idx.map((i) => objectTiles(objects[i]));
  const posOk = (p: number, k: number) => p >= from && p + 3 <= to && tiles[k].has(`${data[p]},${data[p + 1]},${data[p + 2]}`);
  const ownerOk = (p: number) => p >= from && p < to && (data[p] < 8 || data[p] === 0xff);
  const result = (offset: number, recordSize: number, starts: number[]): OwnedArray => ({
    kind: spec.kind,
    offset,
    recordSize,
    objects: idx,
    owners: starts.map((s) => data[s + spec.ownerAt]),
    starts,
  });

  if (spec.indexAt !== undefined) {
    const posAt = spec.posAt as number;
    const headerOk = (s: number, k: number) => data[s + spec.indexAt!] === (k & 0xff) && ownerOk(s + spec.ownerAt) && posOk(s + posAt, k);
    for (let s = from; s + posAt + 3 <= to; s++) {
      if (!headerOk(s, 0)) continue;
      const starts = [s];
      for (let k = 1; k < idx.length; k++) {
        const prev = starts[k - 1];
        let next = -1;
        for (let q = prev + 8; q < prev + MAX_RECORD && q + posAt + 3 <= to; q++) {
          if (headerOk(q, k)) {
            next = q;
            break;
          }
        }
        if (next < 0) break;
        starts.push(next);
      }
      if (starts.length === idx.length) {
        const sizes = new Set(starts.slice(1).map((q, k) => q - starts[k]));
        return result(s, sizes.size === 1 ? [...sizes][0] : 0, starts);
      }
    }
    return undefined;
  }

  // Fixed-size records. Usually in the order of the object list, but not always: in hm1a (HotA map) two dwellings
  // come first, the rest follows in list order. So each record may match any object not matched yet.
  const byTile = new Map<string, number[]>();
  tiles.forEach((set, k) => set.forEach((t) => byTile.set(t, [...(byTile.get(t) ?? []), k])));
  const keyAt = (p: number) => (p >= from && p + 3 <= to ? `${data[p]},${data[p + 1]},${data[p + 2]}` : '');
  for (let p = from; p + 3 <= to; p++) {
    if (!byTile.has(keyAt(p))) continue;
    for (let size = 8; size <= MAX_RECORD; size++) {
      const posAt = spec.posAt === 'end' ? size - 3 : spec.posAt;
      if (posAt + 3 > size) continue;
      const start = p - posAt;
      if (start + size * idx.length > to) break;
      const order: number[] = [];
      const used = new Set<number>();
      for (let k = 0; k < idx.length; k++) {
        if (!ownerOk(start + k * size + spec.ownerAt)) break;
        const hit = byTile.get(keyAt(p + k * size))?.find((c) => !used.has(c));
        if (hit === undefined) break;
        used.add(hit);
        order.push(hit);
      }
      if (order.length === idx.length) {
        return { ...result(start, size, order.map((_, k) => start + k * size)), objects: order.map((k) => idx[k]) };
      }
    }
  }
  return undefined;
}

/**
 * Town record (T63, verified 2026-12-17 on save-1, save-2, p1a, h1a — 55 towns, docs/SAVEGAME_FORMAT.md):
 * +4 faction, then two u64 building bitfields in the game's order (`townFromBuildings`): built, and built with
 * the implied lower levels. SoD at +0xC4; HotA 0x59 B after the name (u16 length at +0x46, text at +0x48).
 */
export const TOWN_RECORD = { faction: 4, sodBuildings: 0xc4, hotaNameLength: 0x46, hotaAfterName: 0x59 };

/**
 * Built ⊆ effective (except bit 23, seen only in the built field of two campaign towns, meaning unknown), the village hall
 * present, nothing above the dwellings.
 */
function buildingsOk(data: Uint8Array, p: number): boolean {
  if (p < 0 || p + 16 > data.length) return false;
  const v = new DataView(data.buffer, data.byteOffset);
  const built = v.getBigUint64(p, true), all = v.getBigUint64(p + 8, true);
  return built !== 0n && (built & ~all & ~(1n << 23n)) === 0n && ((all >> 10n) & 1n) === 1n && all < 1n << 44n;
}

export function readSaveTown(data: Uint8Array, start: number, end: number, game: HeroLayout['game']): TownInfo | undefined {
  let p = start + TOWN_RECORD.sodBuildings;
  if (game === 'HotA') {
    const len = data[start + TOWN_RECORD.hotaNameLength] | (data[start + TOWN_RECORD.hotaNameLength + 1] << 8);
    p = start + TOWN_RECORD.hotaNameLength + 2 + len + TOWN_RECORD.hotaAfterName;
  }
  if (!buildingsOk(data, p)) {
    // unknown variant: the first plausible pair inside the record
    p = -1;
    for (let q = start + 0x40; q + 16 <= Math.min(end, start + MAX_RECORD); q++) {
      if (buildingsOk(data, q)) {
        p = q;
        break;
      }
    }
    if (p < 0) return undefined;
  }
  const faction = data[start + TOWN_RECORD.faction];
  const all = new DataView(data.buffer, data.byteOffset).getBigUint64(p + 8, true);
  return townFromBuildings(all, faction < FACTION_COUNT ? faction : undefined); // HotA cove, factory, bulwark 9–11 (T83)
}

/** Player record size: SoD / HD Edition 0x8F B, HotA 0x95 B (verified 2026-12-16, docs/SAVEGAME_FORMAT.md). */
export const PLAYER_RECORD_SIZES: Record<HeroLayout['game'], number> = { SoD: 0x8f, HotA: 0x95 };
/** Offsets inside a player record (same in SoD and HotA; HotA adds its 6 B at the end). */
export const PLAYER = {
  color: 0x00,
  heroCount: 0x01,
  /** Hero type selected in the adventure map, 0xFF = none. Only the player on turn has one. */
  selectedHero: 0x02,
  /** 8 hero types, 0xFF = empty. */
  heroes: 0x03,
  /** 3 for the human player in all 21 reference saves, 0–2 for AI players (hypothesis: AI type). */
  kind: 0x0e,
  townCount: 0x18,
  /** Up to 48 town indexes, 0xFF = empty. */
  towns: 0x1a,
  /** 7 × i32: wood, mercury, ore, sulfur, crystal, gems, gold. */
  resources: 0x62,
} as const;
const PLAYER_KIND_HUMAN = 3;

export interface SavePlayersResult {
  offset: number;
  recordSize: number;
  players: PlayerInfo[];
}

function playerRecordOk(data: Uint8Array, o: number, color: number): boolean {
  if (data[o + PLAYER.color] !== color) return false;
  const n = data[o + PLAYER.heroCount];
  if (n > 8) return false;
  let filled = 0;
  for (let k = 0; k < 8; k++) {
    const h = data[o + PLAYER.heroes + k];
    if (h !== 0xff) {
      if (k >= n) return false;
      filled++;
    }
  }
  if (filled !== n) return false;
  const sel = data[o + PLAYER.selectedHero];
  if (sel !== 0xff && !data.subarray(o + PLAYER.heroes, o + PLAYER.heroes + n).includes(sel)) return false;
  const towns = data[o + PLAYER.townCount];
  if (towns > 48) return false;
  for (let k = 0; k < 48; k++) if ((data[o + PLAYER.towns + k] === 0xff) !== k >= towns) return false;
  return true;
}

/**
 * The 8 player records (colors 0–7 in order, fixed size per game). Verified on HD Edition, HotA and
 * campaign saves: lies between the object list and the hero array.
 */
export function findSavePlayers(data: Uint8Array, from = 0, to = data.length, games = Object.keys(PLAYER_RECORD_SIZES) as HeroLayout['game'][]): SavePlayersResult | undefined {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (const game of games) {
    const size = PLAYER_RECORD_SIZES[game];
    const limit = Math.min(to, data.length - size * 8 + 1);
    for (let off = from; off < limit; off++) {
      if (data[off] !== 0 || data[off + size] !== 1) continue;
      let ok = true;
      for (let c = 0; c < 8 && ok; c++) ok = playerRecordOk(data, off + c * size, c);
      if (!ok) continue;
      const players: PlayerInfo[] = [];
      for (let c = 0; c < 8; c++) {
        const o = off + c * size;
        const heroTypes = [...data.subarray(o + PLAYER.heroes, o + PLAYER.heroes + data[o + PLAYER.heroCount])];
        const sel = data[o + PLAYER.selectedHero];
        const towns = data[o + PLAYER.townCount];
        players.push({
          color: c,
          human: data[o + PLAYER.kind] === PLAYER_KIND_HUMAN,
          alive: heroTypes.length > 0 || towns > 0,
          heroTypes,
          ...(sel !== 0xff ? { selectedHero: sel } : {}),
          towns,
          resources: Array.from({ length: 7 }, (_, k) => view.getInt32(o + PLAYER.resources + k * 4, true)),
        });
      }
      return { offset: off, recordSize: size, players };
    }
  }
  return undefined;
}

/**
 * The player on turn: the one with a hero selected in the adventure map (verified: save-2 → green with
 * Ivor selected, campaign saves → the human color); otherwise the only human player.
 */
export function currentPlayerOf(players: PlayerInfo[]): number | undefined {
  const selected = players.filter((p) => p.selectedHero !== undefined);
  if (selected.length === 1) return selected[0].color;
  const humans = players.filter((p) => p.human && p.alive !== false);
  if (humans.length === 1) return humans[0].color;
  return selected[0]?.color ?? humans[0]?.color;
}

/**
 * The current date: u16 day, week, month (1-based) right after the hero array, behind a block that
 * starts `00 08`. The byte 4 B before the date is `7F` in most saves but not always (hm1a on a HotA map
 * has `0A`, the bytes before it look like a position), so it is not checked; the first match after
 * the hero array is the date in all 25 reference saves (T83).
 */
export function findSaveDate(data: Uint8Array, from = 0): { offset: number; date: GameDate } | undefined {
  const u16 = (o: number) => data[o] | (data[o + 1] << 8);
  for (let p = Math.max(from, 11); p + 6 <= data.length; p++) {
    if (data[p - 11] !== 0 || data[p - 10] !== 8) continue;
    const day = u16(p);
    const week = u16(p + 2);
    const month = u16(p + 4);
    if (day >= 1 && day <= 7 && week >= 1 && week <= 4 && month >= 1 && month <= 1000) return { offset: p, date: { month, week, day } };
  }
  return undefined;
}

/**
 * Reads the map size from the embedded map header: version u32 (0x0E/0x15/0x1C), u8, size u32,
 * u8 twoLevel, name. In a real SoD save (verified) the header is at 0x2C and the name has a **u16**
 * length prefix; the u32 prefix (as in .h3m) is accepted too.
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
      const name = readHeaderName(data, r.pos);
      if (name === undefined) continue;
      return { offset: off, size, levels: two ? 2 : 1, name };
    } catch {
      continue;
    }
  }
  // HotA saves (verified on save-2): no version right before the size — `1f 00 00 01` at 0x56,
  // then u32 size at 0x5A, u8 twoLevel, u16 name length, name. Look for size + name alone.
  for (let off = 0; off < limit; off++) {
    const size = data[off] | (data[off + 1] << 8) | (data[off + 2] << 16) | (data[off + 3] << 24);
    if (!VALID_SIZES.includes(size) || data[off + 4] > 1) continue;
    const len = data[off + 5] | (data[off + 6] << 8);
    if (len < 3 || len > 255) continue;
    const name = readHeaderName(data, off + 5);
    if (name === undefined) continue;
    return { offset: off, size, levels: data[off + 4] ? 2 : 1, name };
  }
  return undefined;
}

/** Map name after the header: length as u32 (h3m style) or u16 (real saves), cp1250 text. */
function readHeaderName(data: Uint8Array, pos: number): string | undefined {
  const len16 = data[pos] | (data[pos + 1] << 8);
  const len32 = len16 + ((data[pos + 2] | (data[pos + 3] << 8)) << 16);
  for (const [len, start] of [
    [len32, pos + 4],
    [len16, pos + 2],
  ]) {
    if (len < 1 || len > 255 || start + len > data.length) continue;
    const bytes = data.subarray(start, start + len);
    if (bytes.every((c) => c >= 0x20)) return decodeText(bytes);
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
  let objects: MapObject[] = [];
  let mapEnd: number | undefined;
  for (const c of candidates) {
    const map = findSaveMap(data, c.size, c.levels, header?.offset ?? 0);
    if (!map) continue;
    scan.size = c.size;
    scan.levels = c.levels;
    scan.tileOffset = map.tilesOffset;
    scan.templatesOffset = map.templatesOffset;
    scan.objects = map.objects.length;
    tiles = map.tiles;
    objects = map.objects;
    mapEnd = map.endOffset;
    notes.push(
      `Dlaždice nalezeny na 0x${map.tilesOffset.toString(16)}, objekty ze savu: ${map.objects.length}` +
        (map.removed ? ` (${map.removed} sebraných/poražených vynecháno).` : '.'),
    );
    if (map.monstersShifted) notes.push(`Příšer posunutých o dlaždici vlevo (šablona HotA): ${map.monstersShifted}.`);
    break;
  }
  if (!tiles) notes.push('Dlaždice a objekty v savu nenalezeny — terén a objekty se vezmou z původní .h3m mapy, pokud ji načteš.');

  const heroArr = findHeroArray(data, scan.size);
  if (heroArr) {
    scan.heroArrayOffset = heroArr.offset;
    scan.heroLayout = heroArr.layout.game;
    scan.heroRecords = heroArr.records;
    scan.heroes = heroArr.heroes;
    notes.push(
      `Pole hrdinů (${heroArr.layout.game}, záznam 0x${heroArr.layout.size.toString(16)} B) na 0x${heroArr.offset.toString(16)}: ` +
        `${heroArr.records} hrdinů, na mapě ${heroArr.heroes.length}` +
        (heroArr.unowned ? ` (+ ${heroArr.unowned} bez vlastníka se starou pozicí, vynecháni).` : '.'),
    );
  } else {
    notes.push('Pole hrdinů nenalezeno.');
  }

  const games = heroArr ? [heroArr.layout.game] : undefined;
  const players = findSavePlayers(data, mapEnd ?? header?.offset ?? 0, heroArr?.offset ?? data.length, games);
  let currentPlayer: number | undefined;
  if (players) {
    scan.playersOffset = players.offset;
    scan.playerRecordSize = players.recordSize;
    currentPlayer = currentPlayerOf(players.players);
    const alive = players.players.filter((p) => p.alive);
    const turn = currentPlayer !== undefined ? players.players[currentPlayer] : undefined;
    const selected = turn?.selectedHero !== undefined ? heroArr?.heroes.find((h) => h.heroType === turn.selectedHero)?.name : undefined;
    notes.push(
      `Hráči (záznam 0x${players.recordSize.toString(16)} B) na 0x${players.offset.toString(16)}: ve hře ${alive.map((p) => PLAYER_NAMES[p.color]).join(', ')}` +
        (turn ? `; na tahu ${PLAYER_NAMES[turn.color]}${selected ? ` (vybraný hrdina ${selected})` : ''}.` : '.'),
    );
  } else {
    notes.push('Záznamy hráčů nenalezeny.');
  }

  if (mapEnd !== undefined) {
    const found: string[] = [];
    const missing: string[] = [];
    scan.owned = {};
    for (const spec of OWNED_ARRAYS) {
      const count = objects.filter((o) => spec.classes.includes(o.template.objClass)).length;
      if (!count) continue;
      const label = OWNED_LABELS[spec.kind];
      const arr = findOwnedArray(data, objects, spec, mapEnd, heroArr?.offset ?? data.length);
      if (!arr) {
        missing.push(label);
        continue;
      }
      scan.owned[spec.kind] = arr.offset;
      arr.objects.forEach((oi, k) => (objects[oi].owner = arr.owners[k]));
      if (spec.kind === 'town') {
        const ends = [...arr.starts.slice(1), heroArr?.offset ?? data.length];
        let read = 0;
        arr.objects.forEach((oi, k) => {
          const town = readSaveTown(data, arr.starts[k], ends[k], scan.heroLayout ?? (arr.recordSize ? 'SoD' : 'HotA'));
          if (town) {
            objects[oi].town = town;
            read++;
          }
        });
        if (read < arr.objects.length) notes.push(`Budovy měst přečteny u ${read} z ${arr.objects.length}.`);
      }
      found.push(`${label} ${count} (s vlastníkem ${arr.owners.filter((o) => o !== 0xff).length})`);
    }
    if (found.length) notes.push(`Vlastníci objektů ze savu: ${found.join(', ')}.`);
    if (missing.length) notes.push(`Vlastníky nenalezeny: ${missing.join(', ')}.`);
  }

  const dateFrom = heroArr ? heroArr.offset + heroArr.records * heroArr.layout.size : (players?.offset ?? 0);
  const dateFound = findSaveDate(data, dateFrom);
  if (dateFound) {
    scan.dateOffset = dateFound.offset;
    const d = dateFound.date;
    notes.push(`Datum: měsíc ${d.month}, týden ${d.week}, den ${d.day}.`);
  } else {
    notes.push('Datum nenalezeno.');
  }

  const size = scan.size ?? header?.size ?? 36;
  const levels = scan.levels ?? header?.levels ?? 1;
  const world: World = {
    source: 'h3save',
    name: header?.name ?? 'Savegame',
    size,
    levels,
    tiles: tiles ?? emptyTiles(size, levels),
    objects,
    heroes: scan.heroes,
    ...(players ? { players: players.players } : {}),
    ...(currentPlayer !== undefined ? { currentPlayer } : {}),
    ...(dateFound ? { date: dateFound.date } : {}),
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
