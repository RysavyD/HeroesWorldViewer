import { BinReader } from './binreader.ts';
import { FACTION_BUILDINGS, defaultBuildings } from '../model/townbuildings.ts';
import { townFromBuildings, type Hero, type MapObject, type ObjectTemplate, type PlayerInfo, type TownInfo, type Tile, type World } from '../model/world.ts';
import { OBJ } from '../model/h3objects.ts';

/**
 * Heroes III map (.h3m, gzip-decompressed) parser.
 * Supports RoE / AB / SoD (and WoG, which uses the SoD layout) and HotA up to revision 10 (`MAX_HOTA_REVISION`).
 * Layout follows VCMI's CMapLoaderH3M; only what the viewer needs is kept, the rest is skipped.
 */

export const H3M_VERSION = { RoE: 0x0e, AB: 0x15, SoD: 0x1c, HotA: 0x20, WoG: 0x33 } as const;
/** Newest HotA map revision we read (HotA 1.8.1 writes 10; VCMI knows up to 10 as well). */
export const MAX_HOTA_REVISION = 10;
/** Town factions a map can name: 0–7 SoD, 8 Conflux, HotA 9 Cove, 10 Factory, 11 Bulwark. */
export const FACTION_COUNT = 12;

export interface H3mParseOptions {
  /** Throw (with offset, object index and class) instead of stopping quietly with a note. */
  strict?: boolean;
}

/** Error from strict parsing, with enough context to find the problem in the file. */
/**
 * Map building bits (h3m order, VCMI `gameConfig.json` → `mapFormat.restorationOfErathia.buildingsCommon`) → the game's
 * building order (`townbuildings.ts`). Hordes (bits 24, 27, 30, 33, 36 = horde of dwelling level 1–5) and specials
 * (bits 10, 18–21) depend on the faction (`H3M_SPECIALS`, `FACTION_BUILDINGS[].hordes`).
 */
const H3M_BUILDING: Record<number, number> = {
  0: 11, 1: 12, 2: 13, 3: 7, 4: 8, 5: 9, 6: 5, 7: 16, 8: 14, 9: 15, 11: 0, 12: 1, 13: 2, 14: 3, 15: 4, 16: 6, 17: 26,
  22: 30, 23: 37, 25: 31, 26: 38, 28: 32, 29: 39, 31: 33, 32: 40, 34: 34, 35: 41, 37: 35, 38: 42, 39: 36, 40: 43,
};
const H3M_HORDE_BITS = [24, 27, 30, 33, 36];
/** Per faction: h3m bit → building id (VCMI `mapFormat.*.buildings`; HotA 9–11 a hypothesis until T109). */
const H3M_SPECIALS: Record<number, number>[] = [
  { 18: 17, 20: 21, 19: 22 },
  { 18: 17, 19: 21, 20: 22 },
  { 10: 17, 20: 21, 18: 22, 19: 23 },
  { 18: 21, 19: 22, 20: 23 },
  { 18: 17, 19: 21, 20: 22 },
  { 10: 17, 18: 21, 19: 22, 20: 23 },
  { 18: 17, 19: 21, 20: 22, 21: 23 },
  { 20: 17, 19: 21, 18: 22 },
  { 10: 17, 18: 21 },
  { 18: 17, 19: 21 },
  { 10: 17, 18: 21, 19: 22 },
  { 18: 17, 19: 21, 20: 22 },
];
export function h3mBuildings(bits: bigint, faction?: number): bigint {
  const has = (b: number) => ((bits >> BigInt(b)) & 1n) === 1n;
  let out = 1n << 10n; // village hall is always there
  const set = (id: number) => (out |= 1n << BigInt(id));
  for (const [h3m, game] of Object.entries(H3M_BUILDING)) if (has(+h3m)) set(game);
  const fb = faction !== undefined ? FACTION_BUILDINGS[faction] : undefined;
  if (faction !== undefined) for (const [h3m, game] of Object.entries(H3M_SPECIALS[faction] ?? {})) if (has(+h3m)) set(game);
  H3M_HORDE_BITS.forEach((bit, i) => {
    if (!has(bit)) return;
    const level = i + 1;
    const horde = fb?.buildings.find((b) => b.boosts === level && b.level === 1);
    if (!horde && fb) return;
    const id = horde?.id ?? 18;
    set(id);
    if (has([23, 26, 29, 32, 35][i])) set(id + 1); // upgraded dwelling → the horde shows upgraded
  });
  return out;
}

export class H3mParseError extends Error {
  readonly offset: number;
  readonly objectIndex?: number;
  readonly objClass?: number;
  readonly defName?: string;

  constructor(message: string, offset: number, objectIndex?: number, objClass?: number, defName?: string) {
    super(message);
    this.name = 'H3mParseError';
    this.offset = offset;
    this.objectIndex = objectIndex;
    this.objClass = objClass;
    this.defName = defName;
  }
}

export interface H3mParseResult {
  world: World;
  header: H3mHeader;
  /** Offset right after the object list. */
  objectsEnd: number;
  /** Offset after the global events (= `objectsEnd` when the object list was cut short); padding may follow. */
  endOffset: number;
  /** Total length of the (decompressed) data. */
  length: number;
  /** HotA format revision (u32 after the version), only for HotA maps. */
  hotaRevision?: number;
}

export interface H3mHeader {
  version: number;
  size: number;
  levels: number;
  name: string;
  description: string;
}

class H3mParser {
  private r: BinReader;
  private v = 0;
  readonly notes: string[] = [];
  private readonly playerInfo: PlayerInfo[] = [];
  private opts: H3mParseOptions;

  constructor(data: Uint8Array, opts: H3mParseOptions = {}) {
    this.opts = opts;
    this.r = new BinReader(data);
  }

  private get isAB() {
    return this.v >= H3M_VERSION.AB;
  }
  private get isSoD() {
    return this.v >= H3M_VERSION.SoD;
  }
  /** HotA format revision (u32 right after the version), −1 for other formats. */
  private hota = -1;
  /** VCMI's `levelHOTAn`: a HotA map of revision ≥ n. */
  private h(n: number): boolean {
    return this.hota >= n;
  }

  parse(): H3mParseResult {
    const header = this.header();
    this.players();
    this.victoryLoss();
    this.teams();
    this.allowedHeroes();
    this.disposedHeroes();
    if (this.mapOptions()) {
      // HotA event scripts: not decoded; artifacts, spells, rumors and predefined heroes are not needed either
      this.r.pos = this.findTiles(header.size, header.levels);
      this.notes.push('Mapa používá skripty událostí HotA; přeskočeno až k dlaždicím.');
    } else {
      this.allowedArtifactsSpellsSkills();
      this.rumors();
      this.predefinedHeroes();
    }
    const tiles = this.tiles(header.size, header.levels);
    const templates = this.templates();
    const { objects, heroes } = this.objects(templates);
    const objectsEnd = this.r.pos;
    if (!this.notes.some((n) => n.startsWith('Parsování objektů přerušeno'))) {
      try {
        this.globalEvents();
      } catch (err) {
        // the viewer does not need the events; a damaged end of the file must not lose the map
        if (this.opts.strict) throw new H3mParseError(`Global events at 0x${objectsEnd.toString(16)}: ${(err as Error).message}`, objectsEnd);
        this.notes.push(`Globální události za objekty nejdou přečíst: ${(err as Error).message}`);
        this.r.pos = objectsEnd;
      }
    }
    const world: World = {
      source: 'h3m',
      name: header.name,
      size: header.size,
      levels: header.levels,
      tiles,
      objects,
      heroes,
      players: this.playerInfo,
      notes: this.notes,
    };
    return { world, header, objectsEnd, endOffset: this.r.pos, length: this.r.length, hotaRevision: this.hota >= 0 ? this.hota : undefined };
  }

  header(): H3mHeader {
    const r = this.r;
    this.v = r.u32();
    const known: number[] = Object.values(H3M_VERSION);
    if (!known.includes(this.v)) throw new Error(`Unknown h3m version 0x${this.v.toString(16)}`);
    if (this.v === H3M_VERSION.HotA) this.hotaHeader();
    r.u8(); // areAnyPlayers
    const size = r.u32();
    const levels = r.bool() ? 2 : 1;
    const name = r.str();
    const description = r.str();
    r.u8(); // difficulty
    if (this.isAB) r.u8(); // hero level limit
    return { version: this.v, size, levels, name, description };
  }

  /** HotA header extension (docs/H3M_NOTES.md, „HotA rev. 10“). */
  private hotaHeader(): void {
    const r = this.r;
    this.hota = r.u32();
    if (this.hota > MAX_HOTA_REVISION) throw new Error(`HotA map revision ${this.hota} is newer than supported (≤ ${MAX_HOTA_REVISION})`);
    if (this.h(8)) r.skip(12); // HotA version major, minor, patch
    if (this.h(1)) r.skip(2); // mirror map, arena map
    if (this.h(2)) r.u32(); // terrain types (12)
    if (this.h(5)) r.skip(5); // town types (12), allowed difficulties mask
    if (this.h(7)) r.u8(); // can hire defeated heroes
    if (this.h(8)) r.u8(); // force matching HotA version
    if (this.h(9)) {
      const n = r.u32(); // script variables shared with the campaign
      for (let i = 0; i < n; i++) {
        r.str();
        r.skip(5);
      }
    }
  }

  /** 31 zero bytes, then HotA map options, then (rev. 9+) the event script system; true when scripts follow. */
  private mapOptions(): boolean {
    const r = this.r;
    r.skip(31);
    if (this.h(0)) r.skip(4); // allow special months + 3 zero bytes
    if (this.h(1)) r.skip(Math.ceil(r.i32() / 8)); // disabled artifact combinations
    if (this.h(3)) r.i32(); // combat round limit
    if (this.h(5)) r.skip(8); // hero recruitment blocked, per player
    return this.h(9) && r.bool();
  }

  /**
   * Start of the tile section after data we cannot walk (HotA event scripts): the template list right after the tiles
   * has a clear signature (u32 count, u32 name length, ASCII name ending in „.def“), the tiles are the fixed-size block
   * before it and every tile must have a valid terrain, river and road.
   */
  private findTiles(size: number, levels: number): number {
    const d = this.r.data;
    const tilesLen = size * size * levels * 7;
    for (let t = this.r.pos + tilesLen; t + 12 < d.length; t++) {
      const n = d[t] | (d[t + 1] << 8) | (d[t + 2] << 16) | (d[t + 3] << 24);
      const len = d[t + 4] | (d[t + 5] << 8) | (d[t + 6] << 16) | (d[t + 7] << 24);
      if (n < 1 || n > 10000 || len < 5 || len > 255 || t + 8 + len > d.length) continue;
      const name = String.fromCharCode(...d.subarray(t + 8 + len - 4, t + 8 + len)).toLowerCase();
      if (name !== '.def') continue;
      const start = t - tilesLen;
      let ok = true;
      for (let o = start; o < t && ok; o += 7) ok = d[o] < 12 && d[o + 2] < 5 && d[o + 4] < 4;
      if (ok) return start;
    }
    throw new Error('HotA event scripts: tile section not found');
  }

  /** Bitmask with an u32 bit count first (HotA heroes, artifacts, hero classes). */
  private sizedBitmask(): void {
    this.r.skip(Math.ceil(this.r.u32() / 8));
  }

  /** HotA event handler reference: event id, „synchronize objects“ flag. */
  private eventHandler(): void {
    this.r.skip(5);
  }

  /** Global timed events after the objects (also checks that the parser ends at the end of the data). */
  private globalEvents(): void {
    const n = this.r.u32();
    for (let i = 0; i < n; i++) {
      this.eventCommon();
      if (this.h(5) && !this.h(7)) this.r.skip(14);
    }
  }

  /** Timed event shared by global and town events. */
  private eventCommon(): void {
    const r = this.r;
    r.str(); // name
    r.str(); // message
    r.skip(7 * 4); // resources
    r.u8(); // players
    if (this.isSoD) r.u8(); // human affected
    r.u8(); // computer affected
    r.skip(2 + 2 + 16); // first occurrence, next occurrence, zeros
    if (this.h(7)) r.i32(); // affected difficulties
    if (this.h(9) && r.bool()) this.eventHandler();
  }

  private players(): void {
    const r = this.r;
    for (let p = 0; p < 8; p++) {
      const human = r.bool();
      const ai = r.bool();
      if (human || ai) this.playerInfo.push({ color: p, human });
      if (!human && !ai) {
        r.skip(this.isSoD ? 13 : this.isAB ? 12 : 6);
        continue;
      }
      r.u8(); // AI tactic
      if (this.isSoD) r.u8(); // allowed factions selectable
      if (this.isAB) r.u16();
      else r.u8(); // allowed factions
      r.u8(); // is faction random
      const hasMainTown = r.bool();
      if (hasMainTown) {
        if (this.isAB) r.skip(2); // generate hero at main town, generate hero
        r.skip(3); // position
      }
      r.u8(); // has random hero
      const mainHero = r.u8();
      if (mainHero !== 0xff) {
        r.u8(); // portrait
        r.str();
      }
      if (this.isAB) {
        r.u8(); // power placeholders
        const n = r.u8();
        r.skip(3);
        for (let i = 0; i < n; i++) {
          r.u8();
          r.str();
        }
      }
    }
  }

  private victoryLoss(): void {
    const r = this.r;
    const vic = r.u8();
    if (vic !== 0xff) {
      r.skip(2); // allow normal victory, applies to AI
      switch (vic) {
        case 0: // artifact
          this.isAB ? r.u16() : r.u8();
          break;
        case 1: // gather troop
          this.isAB ? r.u16() : r.u8();
          r.u32();
          break;
        case 2: // gather resource
          r.u8();
          r.u32();
          break;
        case 3: // build city
          r.skip(5);
          break;
        case 4: // grail
        case 5: // beat hero
        case 6: // capture city
        case 7: // beat monster
          r.skip(3);
          break;
        case 8:
        case 9:
          break;
        case 10: // transport artifact
          r.u8();
          r.skip(3);
          break;
        case 11: // HotA: eliminate all monsters
          break;
        case 12: // HotA: survive for days
          r.u32();
          break;
        default:
          throw new Error(`Unknown victory condition ${vic}`);
      }
    }
    const loss = r.u8();
    if (loss === 0 || loss === 1) r.skip(3);
    else if (loss === 2) r.u16();
  }

  private teams(): void {
    if (this.r.u8() > 0) this.r.skip(8);
  }

  private allowedHeroes(): void {
    if (this.h(0)) this.sizedBitmask();
    else this.r.skip(this.isAB ? 20 : 16);
    if (this.isAB) {
      const n = this.r.u32();
      this.r.skip(n);
    }
  }

  private disposedHeroes(): void {
    if (!this.isSoD) return;
    const n = this.r.u8();
    for (let i = 0; i < n; i++) {
      this.r.skip(2);
      this.r.str();
      this.r.u8();
    }
  }

  private allowedArtifactsSpellsSkills(): void {
    if (this.h(0)) this.sizedBitmask();
    else if (this.isAB) this.r.skip(this.isSoD ? 18 : 17);
    if (this.isSoD) this.r.skip(9 + 4);
  }

  private rumors(): void {
    const n = this.r.u32();
    for (let i = 0; i < n; i++) {
      this.r.str();
      this.r.str();
    }
  }

  private predefinedHeroes(): void {
    if (!this.isSoD) return;
    const r = this.r;
    const count = this.h(0) ? r.u32() : 156;
    for (let h = 0; h < count; h++) {
      if (!r.bool()) continue;
      if (r.bool()) r.u32(); // experience
      if (r.bool()) r.skip(r.u32() * 2); // secondary skills
      this.heroArtifacts();
      if (r.bool()) r.str(); // biography
      r.u8(); // gender
      if (r.bool()) r.skip(9); // spells
      if (r.bool()) r.skip(4); // primary skills
    }
    if (this.h(5)) r.skip(count * 6); // per hero: always add skills, cannot gain XP, i32 level
  }

  private artId(): void {
    this.isAB ? this.r.u16() : this.r.u8();
  }

  /** Artifact given or carried (hero slots, rewards, quests): HotA rev. 5+ adds the u16 spell of a scroll. */
  private artWithSpell(): void {
    this.artId();
    if (this.h(5)) this.r.u16();
  }

  private heroArtifacts(): void {
    const r = this.r;
    if (!r.bool()) return;
    for (let i = 0; i < 16; i++) this.artWithSpell();
    if (this.isSoD) this.artWithSpell(); // MACH4 (catapult)
    this.artWithSpell(); // spellbook
    if (this.isAB) this.artWithSpell(); // MISC5
    else r.skip(1);
    const n = r.u16();
    for (let i = 0; i < n; i++) this.artWithSpell();
  }

  private creatureSet(n: number): void {
    for (let i = 0; i < n; i++) {
      this.isAB ? this.r.u16() : this.r.u8();
      this.r.u16();
    }
  }

  tiles(size: number, levels: number): Tile[][] {
    const r = this.r;
    const out: Tile[][] = [];
    for (let z = 0; z < levels; z++) {
      const level: Tile[] = new Array(size * size);
      for (let i = 0; i < size * size; i++) {
        level[i] = {
          terrain: r.u8(),
          terrainFrame: r.u8(),
          river: r.u8(),
          riverFrame: r.u8(),
          road: r.u8(),
          roadFrame: r.u8(),
          mirror: r.u8(),
        };
      }
      out.push(level);
    }
    return out;
  }

  templates(): ObjectTemplate[] {
    const r = this.r;
    const n = r.u32();
    const out: ObjectTemplate[] = [];
    for (let i = 0; i < n; i++) {
      const defName = r.str(255);
      const passable = r.bytes(6).slice();
      const visitable = r.bytes(6).slice();
      r.u16(); // allowed terrains
      r.u16(); // editor group
      const objClass = r.u32();
      const objSubclass = r.u32();
      r.u8(); // editor menu type
      const printPriority = r.u8();
      r.skip(16);
      out.push({ defName, passable, visitable, objClass, objSubclass, printPriority });
    }
    return out;
  }

  objects(templates: ObjectTemplate[]): { objects: MapObject[]; heroes: Hero[] } {
    const r = this.r;
    const n = r.u32();
    const objects: MapObject[] = [];
    const heroes: Hero[] = [];
    for (let i = 0; i < n; i++) {
      const x = r.u8();
      const y = r.u8();
      const z = r.u8();
      const tIdx = r.u32();
      r.skip(5);
      const template = templates[tIdx];
      if (!template) throw new H3mParseError(`Object ${i} references missing template ${tIdx}`, r.pos - 9, i);
      const obj: MapObject = { x, y, z, template };
      const bodyStart = r.pos;
      try {
        this.bodyOwner = undefined;
        this.bodyTown = undefined;
        const hero = this.objectBody(template);
        // initial owner of flaggable objects (T57); a save overrides it where it has the object's record
        if (this.bodyOwner !== undefined) obj.owner = this.bodyOwner;
        if (this.bodyTown) obj.town = this.bodyTown;
        if (hero && template.objClass !== OBJ.PRISON) {
          // Hero sprite anchor is one tile right of the tile the hero stands on.
          heroes.push({ ...hero, x: x - 1, y, z });
        }
      } catch (err) {
        if (this.opts.strict) {
          throw new H3mParseError(
            `Object #${i}/${n} (${template.defName}, class ${template.objClass}) body at 0x${bodyStart.toString(16)}: ${(err as Error).message}`,
            bodyStart,
            i,
            template.objClass,
            template.defName,
          );
        }
        this.notes.push(`Parsování objektů přerušeno u #${i}/${n} (${template.defName}, třída ${template.objClass}): ${(err as Error).message}`);
        objects.push(obj);
        break;
      }
      objects.push(obj);
    }
    return { objects, heroes };
  }

  private messageAndGuards(): void {
    const r = this.r;
    if (r.bool()) {
      r.str();
      if (r.bool()) this.creatureSet(7);
      r.skip(4);
    }
  }

  private rewardsBox(): void {
    const r = this.r;
    r.u32(); // exp
    r.i32(); // mana
    r.i8(); // morale
    r.i8(); // luck
    r.skip(7 * 4); // resources
    r.skip(4); // primary
    r.skip(r.u8() * 2); // secondary
    const arts = r.u8();
    for (let i = 0; i < arts; i++) this.artWithSpell();
    r.skip(r.u8()); // spells
    this.creatureSet(r.u8());
    r.skip(8);
  }

  /** HotA additions after an event / Pandora's box reward. */
  private rewardsBoxHota(): void {
    const r = this.r;
    if (this.h(5)) r.skip(8); // movement mode, movement amount
    if (this.h(6)) r.i32(); // allowed difficulties
    if (this.h(9) && r.bool()) this.eventHandler();
  }

  /** HotA reward block of camps, wagons, graves, lamps…: content, artifact, amount + resource ×2. */
  private hotaRewardBlock(): void {
    if (this.h(5)) this.r.skip(4 + 4 + 4 + 1 + 4 + 1);
  }

  /** HotA rev. 5+: content + artifact/spell (chests, corpses, flotsam, pyramid…). */
  private hotaContent(): void {
    if (this.h(5)) this.r.skip(8);
  }

  private quest(): number {
    const r = this.r;
    const type = r.u8();
    switch (type) {
      case 0:
        return 0;
      case 1:
      case 3:
      case 4:
        r.u32();
        break;
      case 2:
        r.skip(4);
        break;
      case 5: {
        const n = r.u8();
        for (let i = 0; i < n; i++) this.artWithSpell();
        break;
      }
      case 6:
        r.skip(r.u8() * 4);
        break;
      case 7:
        r.skip(7 * 4);
        break;
      case 8:
      case 9:
        r.u8();
        break;
      case 10: {
        // HotA: hero class (sized bitmask), days passed, difficulty, scripted condition
        const sub = r.u32();
        if (sub === 0) this.sizedBitmask();
        else if (sub === 1 || sub === 2) r.u32();
        else if (sub === 3) this.eventHandler();
        else throw new Error(`Unknown HotA quest subtype ${sub}`);
        break;
      }
      default:
        throw new Error(`Unknown quest type ${type}`);
    }
    r.u32(); // deadline
    r.str();
    r.str();
    r.str();
    return type;
  }

  /** HotA rev. 10: message shown when a quest times out. */
  private questTimeout(): void {
    if (this.h(10)) this.r.str();
  }

  private seerHut(): void {
    const r = this.r;
    const quests = this.h(3) ? r.u32() : 1;
    for (let i = 0; i < quests; i++) this.seerHutQuest();
    if (this.h(3)) {
      const repeatable = r.u32();
      for (let i = 0; i < repeatable; i++) this.seerHutQuest();
    }
    if (this.h(10) && r.bool()) r.str(); // seer's name
    r.skip(2);
  }

  private seerHutQuest(): void {
    const r = this.r;
    let mission: number;
    if (this.isAB) mission = this.quest();
    else mission = r.u8() !== 0xff ? 5 : 0;
    if (mission === 0) {
      r.skip(1);
      return;
    }
    this.questTimeout();
    const reward = r.u8();
    switch (reward) {
      case 0:
        break;
      case 1:
      case 2:
        r.u32();
        break;
      case 3:
      case 4:
        r.u8();
        break;
      case 5:
        r.u8();
        r.u32();
        break;
      case 6:
      case 7:
        r.skip(2);
        break;
      case 8:
        this.artWithSpell();
        break;
      case 9:
        r.u8();
        break;
      case 10:
        this.isAB ? r.u16() : r.u8();
        r.u16();
        break;
      default:
        throw new Error(`Unknown seer reward ${reward}`);
    }
  }

  private hero(): Hero {
    const r = this.r;
    if (this.isAB) r.u32(); // identifier
    const owner = r.u8();
    const heroType = r.u8();
    let name = '';
    if (r.bool()) name = r.str();
    if (this.isSoD) {
      if (r.bool()) r.u32();
    } else r.u32();
    if (r.bool()) r.u8(); // portrait
    if (r.bool()) r.skip(r.u32() * 2);
    if (r.bool()) this.creatureSet(7);
    r.u8(); // formation
    this.heroArtifacts();
    r.u8(); // patrol radius
    if (this.isAB) {
      if (r.bool()) r.str();
      r.u8(); // gender
    }
    if (this.isSoD) {
      if (r.bool()) r.skip(9);
    } else if (this.isAB) r.u8();
    if (this.isSoD && r.bool()) r.skip(4);
    r.skip(16);
    if (this.h(5)) r.skip(6); // always add skills, cannot gain XP, i32 level
    return { name: name || `Hrdina #${heroType === 0xff ? '?' : heroType}`, x: 0, y: 0, z: 0, owner, heroType };
  }

  /** Owner read from the last object body (towns, mines, dwellings, shipyards, lighthouses, garrisons). */
  private bodyOwner: number | undefined;

  /** Town info from the last town body (T63). */
  private bodyTown: TownInfo | undefined;

  private town(faction: number | undefined): void {
    const r = this.r;
    if (this.isAB) r.u32();
    this.bodyOwner = r.u8();
    if (r.bool()) r.str();
    if (r.bool()) this.creatureSet(7);
    r.u8(); // formation
    if (r.bool()) {
      // custom buildings: 6 B built + 6 B forbidden, bits in the map's own order (h3mBuildings)
      let built = 0n;
      for (let i = 0; i < 6; i++) built |= BigInt(r.u8()) << BigInt(i * 8);
      r.skip(6);
      this.bodyTown = { ...townFromBuildings(h3mBuildings(built, faction), faction), customBuildings: true };
    } else {
      const fort = r.bool();
      this.bodyTown = { faction, fort: fort ? 1 : 0, capitol: false, mageGuild: 0, buildings: defaultBuildings(fort) };
    }
    if (this.isAB) r.skip(9);
    r.skip(9);
    if (this.h(1)) r.u8(); // spell research allowed
    if (this.h(5)) r.skip(r.u32()); // special buildings of all factions, i8 state each
    const events = r.u32();
    for (let i = 0; i < events; i++) {
      this.eventCommon();
      if (this.h(5)) r.skip(4 + 4 + 4 + 2); // 8th creature growth, special buildings count + 48-bit mask
      if (this.h(7)) r.u8(); // neutral affected
      r.skip(6); // buildings
      r.skip(7 * 2); // creatures
      r.skip(4);
    }
    if (this.isSoD) r.u8(); // alignment
    r.skip(3);
  }

  /** Reads the type-specific object data. Returns hero info for hero objects. */
  private objectBody(t: ObjectTemplate): Hero | undefined {
    const r = this.r;
    switch (t.objClass) {
      case OBJ.EVENT:
        this.messageAndGuards();
        this.rewardsBox();
        r.skip(3 + 4); // available for, computer activate, remove after visit, junk
        if (this.h(3)) r.u8(); // human activate
        this.rewardsBoxHota();
        return;
      case OBJ.HERO:
      case OBJ.RANDOM_HERO:
      case OBJ.PRISON:
        return this.hero();
      case OBJ.MONSTER:
      case OBJ.RANDOM_MONSTER:
      case OBJ.RANDOM_MONSTER_L1:
      case OBJ.RANDOM_MONSTER_L2:
      case OBJ.RANDOM_MONSTER_L3:
      case OBJ.RANDOM_MONSTER_L4:
      case OBJ.RANDOM_MONSTER_L5:
      case OBJ.RANDOM_MONSTER_L6:
      case OBJ.RANDOM_MONSTER_L7:
        if (this.isAB) r.u32();
        r.u16(); // count
        r.u8(); // character
        if (r.bool()) {
          r.str();
          r.skip(7 * 4);
          this.artId();
        }
        r.skip(2 + 2); // never flees, not growing, junk
        if (this.h(3)) r.skip(4 + 1 + 4 + 4 + 4); // aggression, join only for money, joining %, upgraded stack, stacks
        if (this.h(5)) r.skip(1 + 4); // size by value, target value
        return;
      case OBJ.OCEAN_BOTTLE:
      case OBJ.SIGN:
        r.str();
        r.skip(4);
        return;
      case OBJ.SEER_HUT:
        this.seerHut();
        return;
      case OBJ.WITCH_HUT:
        if (this.isAB) r.skip(4);
        return;
      case OBJ.SCHOLAR:
        r.skip(2 + 6);
        return;
      case OBJ.GARRISON:
      case OBJ.GARRISON2:
        this.bodyOwner = r.u8();
        r.skip(3);
        this.creatureSet(7);
        if (this.isAB) r.u8();
        r.skip(8);
        return;
      case OBJ.ARTIFACT:
      case OBJ.RANDOM_ART:
      case OBJ.RANDOM_TREASURE_ART:
      case OBJ.RANDOM_MINOR_ART:
      case OBJ.RANDOM_MAJOR_ART:
      case OBJ.RANDOM_RELIC_ART:
      case OBJ.SPELL_SCROLL:
        this.messageAndGuards();
        if (t.objClass === OBJ.SPELL_SCROLL) r.u32();
        else if (this.h(5)) r.skip(4 + 1); // pickup mode, pickup flags
        return;
      case OBJ.RANDOM_RESOURCE:
      case OBJ.RESOURCE:
        this.messageAndGuards();
        r.u32();
        r.skip(4);
        return;
      case OBJ.RANDOM_TOWN:
      case OBJ.TOWN:
        this.town(t.objClass === OBJ.TOWN && t.objSubclass < FACTION_COUNT ? t.objSubclass : undefined);
        return;
      case OBJ.MINE:
      case OBJ.ABANDONED_MINE:
        if (t.objClass === OBJ.MINE && t.objSubclass < 7) {
          this.bodyOwner = r.u8(); // u32, owner in the low byte
          r.skip(3);
        } else {
          r.skip(4); // resources bitmask
          if (this.h(5)) r.skip(1 + 12); // custom guards: creature, min, max (zeros when unset)
        }
        return;
      case OBJ.CREATURE_GENERATOR1:
      case OBJ.CREATURE_GENERATOR2:
      case OBJ.CREATURE_GENERATOR3:
      case OBJ.CREATURE_GENERATOR4:
      case OBJ.SHIPYARD:
      case OBJ.LIGHTHOUSE:
        this.bodyOwner = r.u8(); // u32, owner in the low byte
        r.skip(3);
        return;
      case OBJ.SHRINE_1:
      case OBJ.SHRINE_2:
      case OBJ.SHRINE_3:
        r.skip(4);
        return;
      case OBJ.PANDORAS_BOX:
        this.messageAndGuards();
        this.rewardsBox();
        if (this.h(5)) r.u8();
        this.rewardsBoxHota();
        return;
      case OBJ.GRAIL:
        if (t.objSubclass < 1000) r.u32(); // radius; ≥ 1000 = HotA battle location, no body
        return;
      case OBJ.RANDOM_DWELLING:
      case OBJ.RANDOM_DWELLING_LVL:
      case OBJ.RANDOM_DWELLING_FACTION: {
        this.bodyOwner = r.u8(); // u32 owner
        r.skip(3);
        if (t.objClass !== OBJ.RANDOM_DWELLING_FACTION) {
          if (r.u32() === 0) r.u16();
        }
        if (t.objClass !== OBJ.RANDOM_DWELLING_LVL) r.skip(2);
        return;
      }
      case OBJ.QUEST_GUARD:
        this.quest();
        this.questTimeout();
        return;
      case OBJ.HERO_PLACEHOLDER:
        r.u8();
        if (r.u8() === 0xff) r.u8();
        if (this.h(5)) {
          r.u8(); // customized starting units
          r.skip(7 * 8); // amount, creature
          const n = r.i32();
          r.skip(n * 4); // artifact + scroll spell
        }
        return;
      case OBJ.CREATURE_BANK:
      case OBJ.DERELICT_SHIP:
      case OBJ.DRAGON_UTOPIA:
      case OBJ.CRYPT:
      case OBJ.SHIPWRECK:
        if (this.h(3)) {
          r.skip(4 + 1); // guards preset, upgraded stack
          r.skip(r.u32() * 4); // artifacts
        }
        return;
      case OBJ.PYRAMID:
      case OBJ.TREASURE_CHEST:
      case OBJ.CORPSE:
      case OBJ.WARRIORS_TOMB:
      case OBJ.SHIPWRECK_SURVIVOR:
      case OBJ.SEA_CHEST:
      case OBJ.FLOTSAM:
      case OBJ.TREE_OF_KNOWLEDGE:
      case OBJ.UNIVERSITY:
        this.hotaContent();
        return;
      case OBJ.CAMPFIRE:
      case OBJ.LEAN_TO:
      case OBJ.WAGON:
        this.hotaRewardBlock();
        return;
      case OBJ.BLACK_MARKET:
        if (this.h(5)) r.skip(7 * 4); // artifact + scroll spell
        return;
      case OBJ.BORDER_GATE:
        if (t.objSubclass === 1000) {
          // HotA quest gate
          this.quest();
          this.questTimeout();
        } else if (t.objSubclass === 1001) this.hotaRewardBlock(); // HotA grave
        return;
      case OBJ.HOTA_OBJECT_1:
        // 0 ancient lamp, 1 sea barrel: reward block; 2 jetsam, 3 vial of mana…: content
        if (t.objSubclass <= 1) this.hotaRewardBlock();
        else this.hotaContent();
        return;
      case OBJ.HOTA_OBJECT_2:
        if (t.objSubclass === 0) this.hotaContent(); // seafaring academy (like a university)
        return;
      case OBJ.HOTA_OBJECT_3:
        if (t.objSubclass === 12 && this.h(9)) r.skip(16); // trapper lodge: content, gold, amount, creature
        return;
      default:
        return;
    }
  }
}

export function parseH3m(data: Uint8Array, opts: H3mParseOptions = {}): World {
  return new H3mParser(data, opts).parse().world;
}

/** Like `parseH3m`, plus header and where the parsed data ended (for inspect). */
export function parseH3mDetailed(data: Uint8Array, opts: H3mParseOptions = {}): H3mParseResult {
  return new H3mParser(data, opts).parse();
}

export function isH3mVersion(v: number): boolean {
  return (Object.values(H3M_VERSION) as number[]).includes(v);
}
