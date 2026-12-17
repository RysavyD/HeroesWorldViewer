import { BinReader } from './binreader.ts';
import { townFromBuildings, type Hero, type MapObject, type ObjectTemplate, type PlayerInfo, type TownInfo, type Tile, type World } from '../model/world.ts';
import { OBJ } from '../model/h3objects.ts';

/**
 * Heroes III map (.h3m, gzip-decompressed) parser.
 * Supports RoE / AB / SoD (and WoG, which uses the SoD layout). HotA is detected but not supported yet.
 * Layout follows VCMI's CMapLoaderH3M; only what the viewer needs is kept, the rest is skipped.
 */

export const H3M_VERSION = { RoE: 0x0e, AB: 0x15, SoD: 0x1c, HotA: 0x20, WoG: 0x33 } as const;

export interface H3mParseOptions {
  /** Throw (with offset, object index and class) instead of stopping quietly with a note. */
  strict?: boolean;
}

/** Error from strict parsing, with enough context to find the problem in the file. */
/**
 * Map building bits (h3m order, VCMI `buildings5.json` / homm3tools) → the game's building order (`townFromBuildings`).
 * Only what the town model needs: halls, forts, mage guilds. Higher levels imply the lower ones.
 */
const H3M_BUILDING: Record<number, number> = { 0: 11, 1: 12, 2: 13, 3: 7, 4: 8, 5: 9, 6: 5, 11: 0, 12: 1, 13: 2, 14: 3, 15: 4, 16: 6 };
export function h3mBuildings(bits: bigint): bigint {
  let out = 1n << 10n; // village hall is always there
  for (const [h3m, game] of Object.entries(H3M_BUILDING)) if ((bits >> BigInt(h3m)) & 1n) out |= 1n << BigInt(game);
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
  /** Offset right after the object list (events and padding follow; we do not read them). */
  endOffset: number;
  /** Total length of the (decompressed) data. */
  length: number;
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

  parse(): H3mParseResult {
    const header = this.header();
    this.players();
    this.victoryLoss();
    this.teams();
    this.allowedHeroes();
    this.disposedHeroes();
    this.r.skip(31);
    this.allowedArtifactsSpellsSkills();
    this.rumors();
    this.predefinedHeroes();
    const tiles = this.tiles(header.size, header.levels);
    const templates = this.templates();
    const { objects, heroes } = this.objects(templates);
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
    return { world, header, endOffset: this.r.pos, length: this.r.length };
  }

  header(): H3mHeader {
    const r = this.r;
    this.v = r.u32();
    const known: number[] = Object.values(H3M_VERSION);
    if (!known.includes(this.v)) throw new Error(`Unknown h3m version 0x${this.v.toString(16)}`);
    if (this.v === H3M_VERSION.HotA) throw new Error('HotA maps are not supported yet');
    r.u8(); // areAnyPlayers
    const size = r.u32();
    const levels = r.bool() ? 2 : 1;
    const name = r.str();
    const description = r.str();
    r.u8(); // difficulty
    if (this.isAB) r.u8(); // hero level limit
    return { version: this.v, size, levels, name, description };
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
    this.r.skip(this.isAB ? 20 : 16);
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
    if (this.isAB) this.r.skip(this.isSoD ? 18 : 17);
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
    for (let h = 0; h < 156; h++) {
      if (!r.bool()) continue;
      if (r.bool()) r.u32(); // experience
      if (r.bool()) r.skip(r.u32() * 2); // secondary skills
      this.heroArtifacts();
      if (r.bool()) r.str(); // biography
      r.u8(); // gender
      if (r.bool()) r.skip(9); // spells
      if (r.bool()) r.skip(4); // primary skills
    }
  }

  private artId(): void {
    this.isAB ? this.r.u16() : this.r.u8();
  }

  private heroArtifacts(): void {
    const r = this.r;
    if (!r.bool()) return;
    for (let i = 0; i < 16; i++) this.artId();
    if (this.isSoD) this.artId(); // MACH4 (catapult)
    this.artId(); // spellbook
    if (this.isAB) this.artId(); // MISC5
    else r.skip(1);
    const n = r.u16();
    for (let i = 0; i < n; i++) this.artId();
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
    for (let i = 0; i < arts; i++) this.artId();
    r.skip(r.u8()); // spells
    this.creatureSet(r.u8());
    r.skip(8);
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
      case 5:
        r.skip(r.u8() * 2);
        break;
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
      default:
        throw new Error(`Unknown quest type ${type}`);
    }
    r.u32(); // deadline
    r.str();
    r.str();
    r.str();
    return type;
  }

  private seerHut(): void {
    const r = this.r;
    let mission: number;
    if (this.isAB) mission = this.quest();
    else mission = r.u8() !== 0xff ? 5 : 0;
    if (mission === 0) {
      r.skip(3);
      return;
    }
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
        this.artId();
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
    r.skip(2);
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
      this.bodyTown = townFromBuildings(h3mBuildings(built), faction);
    } else {
      this.bodyTown = { faction, fort: r.bool() ? 1 : 0, capitol: false, mageGuild: 0 };
    }
    if (this.isAB) r.skip(9);
    r.skip(9);
    const events = r.u32();
    for (let i = 0; i < events; i++) {
      r.str();
      r.str();
      r.skip(7 * 4);
      r.u8(); // players
      if (this.isSoD) r.u8(); // human affected
      r.u8(); // computer affected
      r.u16(); // first occurrence
      r.u8(); // next occurrence
      r.skip(17);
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
        return;
      case OBJ.RANDOM_RESOURCE:
      case OBJ.RESOURCE:
        this.messageAndGuards();
        r.u32();
        r.skip(4);
        return;
      case OBJ.RANDOM_TOWN:
      case OBJ.TOWN:
        this.town(t.objClass === OBJ.TOWN && t.objSubclass < 8 ? t.objSubclass : undefined);
        return;
      case OBJ.MINE:
      case OBJ.ABANDONED_MINE:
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
        return;
      case OBJ.GRAIL:
        r.u32();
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
        return;
      case OBJ.HERO_PLACEHOLDER:
        r.u8();
        if (r.u8() === 0xff) r.u8();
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
