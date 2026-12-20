/**
 * Game-independent description of an adventure map, produced by the format parsers
 * (h3m map, HoMM3 savegame, later HoMM2) and consumed by the renderer.
 */

/** Terrain ids (plain object, not `enum`, so Node can run the code with type stripping only). */
export const Terrain = {
  Dirt: 0,
  Sand: 1,
  Grass: 2,
  Snow: 3,
  Swamp: 4,
  Rough: 5,
  Subterranean: 6,
  Lava: 7,
  Water: 8,
  Rock: 9,
  /** HotA terrains (T81). */
  Highlands: 10,
  Wasteland: 11,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export interface Tile {
  terrain: number;
  terrainFrame: number;
  river: number; // 0 none, 1 clear, 2 icy, 3 muddy, 4 lava
  riverFrame: number;
  road: number; // 0 none, 1 dirt, 2 gravel, 3 cobblestone
  roadFrame: number;
  /** bit0/1 terrain flip H/V, bit2/3 river flip, bit4/5 road flip, bit6 coastal land tile (next to water),
   *  bit7 favourable winds (never set in 207 RoE/AB/SoD maps) — bits 6–7 do not affect drawing. */
  mirror: number;
}

export interface ObjectTemplate {
  defName: string;
  /**
   * 6 rows × 8 columns, **bit clear = blocked**. Byte 5 is the anchor row (the bottom one), bit 0x80
   * the anchor column (the right one); bit `0x80 >> n` is n tiles left of the anchor. Read it only via
   * `templateTiles()`.
   */
  passable: Uint8Array;
  /** Same layout as `passable`, bit set = visitable (entrance). */
  visitable: Uint8Array;
  objClass: number;
  objSubclass: number;
  /** 1 = drawn under other objects (flat things like lakes) */
  printPriority: number;
  /** HoMM2 (T101): the sprite parts the object is drawn from, relative to the anchor (2D look from `HEROES2.AGG`). */
  h2Parts?: H2SpritePart[];
}

/** One HoMM2 map sprite: ICN type (`ICN` in mp2objects.ts) and frame. */
export interface H2Sprite {
  icn: number;
  frame: number;
}

/** HoMM2 sprite part of an object: tile offset from the anchor (≤ 0), ground layer (0 object … 3 terrain), `top` above heroes. */
export interface H2SpritePart extends H2Sprite {
  dx: number;
  dy: number;
  layer: number;
  top?: boolean;
}

export interface MapObject {
  /** Anchor = bottom-right tile of the sprite, as stored in the map. */
  x: number;
  y: number;
  z: number;
  template: ObjectTemplate;
  /** Savegame: owner of a mine, lighthouse, dwelling or town (0..7, 255 = nobody). */
  owner?: number;
  /** Towns (T63): faction and what is built, from the map or the save. */
  town?: TownInfo;
  /** HoMM2 maps (T94): the object's type (action variant) and its action tile, for merging with a save. */
  h2?: { type: number; x: number; y: number };
}

/** Fortification level: 0 village (no fort), 1 fort, 2 citadel, 3 castle. */
export type FortLevel = 0 | 1 | 2 | 3;

export interface TownInfo {
  /**
   * Faction 0..11 (SoD: castle, rampart, tower, inferno, necropolis, dungeon, stronghold, fortress; 8 conflux; HotA 9 cove,
   * 10 factory, 11 bulwark); undefined = random town in a map. Town models know 0–7 so far (others: T88).
   */
  faction?: number;
  fort: FortLevel;
  capitol: boolean;
  /** Mage guild level 0..5. */
  mageGuild: number;
  /** HoMM2 town: race 0..5 (knight, barbarian, sorceress, warlock, wizard, necromancer); `faction` is the HoMM3 look. */
  h2Race?: number;
  /**
   * Built buildings in the game's order (VCMI `BuildingID`, `townbuildings.ts`), lower levels included (M8, T107).
   * From a save, or from a map (custom buildings or the fixed defaults, T108). Undefined = unknown (HoMM2, old snapshot).
   */
  buildings?: number[];
  /** Map town with custom buildings set in the editor (T108); false/undefined = defaults or a save. */
  customBuildings?: boolean;
}

/**
 * Town info from a building bitfield in the game's building order (VCMI `BuildingID`, the same in the save):
 * 0–4 mage guild 1–5, 7 fort, 8 citadel, 9 castle, 13 capitol. Pass the bitfield with implied levels included.
 */
export function townFromBuildings(built: bigint, faction: number | undefined): TownInfo {
  const has = (b: number) => ((built >> BigInt(b)) & 1n) === 1n;
  let mageGuild = 0;
  for (let l = 0; l < 5; l++) if (has(l)) mageGuild = l + 1;
  const fort: FortLevel = has(9) ? 3 : has(8) ? 2 : has(7) ? 1 : 0;
  const buildings: number[] = [];
  for (let b = 0; b < 64; b++) if (has(b)) buildings.push(b);
  return { faction, fort, capitol: has(13), mageGuild, buildings };
}

export interface Hero {
  name: string;
  /** Tile the hero stands on. */
  x: number;
  y: number;
  z: number;
  owner: number; // 0..7, 255 = none
  heroType?: number;
  /** Hero class 0..15 (Knight … Witch), when known (savegame). HoMM2: the HoMM3 class with the closest look. */
  heroClass?: number;
  /** HoMM2 hero: race 0..5 (knight … necromancer), which is also its class in that game (T95). */
  h2Race?: number;
  /** Army slots (up to 7): creature id and count; empty slots are left out. */
  army?: { slot: number; creature: number; count: number }[];
}

/** One player slot (color 0..7). Map: who may play it; savegame: state of the game. */
export interface PlayerInfo {
  color: number;
  /** Map: a human may play this color. Save: the player is human (hypothesis, docs/SAVEGAME_FORMAT.md). */
  human: boolean;
  /** Save only: still in the game (has heroes or towns). */
  alive?: boolean;
  /** Save only: hero types (ids) the player owns, in the game's order. */
  heroTypes?: number[];
  /** Save only: hero type selected in the adventure map UI (only the player on turn has one). */
  selectedHero?: number;
  /** Save only: number of towns. */
  towns?: number;
  /** Save only: wood, mercury, ore, sulfur, crystal, gems, gold. */
  resources?: number[];
}

/** In-game date, all 1-based (as shown in the game: "Měsíc: 1, Týden: 4, Den: 7"). */
export interface GameDate {
  month: number;
  week: number;
  day: number;
}

export interface World {
  source: 'h3m' | 'h3save' | 'mp2' | 'fh2save' | 'h2save' | 'demo' | 'snapshot';
  /** Game the data comes from (M7); missing = HoMM3. */
  game?: 'h3' | 'h2';
  name: string;
  size: number;
  levels: number;
  /** tiles[z][y * size + x] */
  tiles: Tile[][];
  objects: MapObject[];
  heroes: Hero[];
  /** Player slots that take part (map: playable colors; save: all 8). */
  players?: PlayerInfo[];
  /** Savegame: color of the player on turn. */
  currentPlayer?: number;
  /** Savegame: current date. */
  date?: GameDate;
  /**
   * Savegame without its own objects (fheroes2, T98): owners of capturable objects by their entrance tile,
   * applied to the original map's objects in `mergeSaveWithMap`.
   */
  owners?: { x: number; y: number; z: number; owner: number }[];
  /**
   * HoMM2 save (T94/T98/T106): object type and main sprite (ICN type, frame) of every tile, so the merge can drop
   * objects picked up or defeated since the map and resolve random ones.
   */
  h2Tiles?: { type: number; icn: number; frame: number }[];
  /**
   * HoMM2 map (T101): sprites painted on the ground of each tile after the terrain — roads, streams, shadows and flat
   * details that are no object — for the 2D look from `HEROES2.AGG`. Indexed like `tiles[0]`.
   */
  h2Ground?: H2Sprite[][];
  /** Diagnostic messages from the parser (shown in the UI). */
  notes: string[];
}

export function tileAt(world: World, x: number, y: number, z: number): Tile | undefined {
  if (x < 0 || y < 0 || x >= world.size || y >= world.size) return undefined;
  return world.tiles[z]?.[y * world.size + x];
}

/** One tile occupied by an object template, relative to its anchor (dx, dy ≤ 0). */
export interface TemplateTile {
  dx: number;
  dy: number;
  blocked: boolean;
  visitable: boolean;
}

/**
 * Tiles occupied by a template (blocked or visitable). Bit order as in VCMI `ObjectTemplate::readMap`:
 * row `5 + dy`, bit `0x80 >> -dx` — the anchor column is the highest bit. Verified on real maps
 * (docs/H3M_NOTES.md). The anchor tile itself is always included, even when the masks are empty
 * (e.g. decorations that block nothing).
 */
export function templateTiles(t: ObjectTemplate): TemplateTile[] {
  const out: TemplateTile[] = [];
  for (let dy = -5; dy <= 0; dy++) {
    for (let dx = -7; dx <= 0; dx++) {
      const bit = 0x80 >> -dx;
      const blocked = (t.passable[5 + dy] & bit) === 0;
      const visitable = (t.visitable[5 + dy] & bit) !== 0;
      if (blocked || visitable || (dx === 0 && dy === 0)) out.push({ dx, dy, blocked, visitable });
    }
  }
  return out;
}

/** Width/height of a template in tiles (bounding box of `templateTiles`). */
export function templateFootprint(t: ObjectTemplate): { w: number; h: number } {
  let w = 1;
  let h = 1;
  for (const { dx, dy } of templateTiles(t)) {
    w = Math.max(w, 1 - dx);
    h = Math.max(h, 1 - dy);
  }
  return { w, h };
}

/** Builds `passable`/`visitable` masks for a w×h block anchored at the bottom-right (for demo/tests). */
export function blockMasks(w: number, h: number, visit?: { dx: number; dy: number }): { passable: Uint8Array; visitable: Uint8Array } {
  const passable = new Uint8Array(6).fill(0xff);
  const visitable = new Uint8Array(6);
  for (let dy = 1 - h; dy <= 0; dy++) for (let dx = 1 - w; dx <= 0; dx++) passable[5 + dy] &= ~(0x80 >> -dx);
  if (visit) visitable[5 + visit.dy] |= 0x80 >> -visit.dx;
  return { passable, visitable };
}

export const PLAYER_COLORS = ['#e02020', '#3060e0', '#c09060', '#30a030', '#e08020', '#9030c0', '#20a0a0', '#d070a0'];
export const PLAYER_NAMES = ['Červený', 'Modrý', 'Žlutohnědý', 'Zelený', 'Oranžový', 'Fialový', 'Tyrkysový', 'Růžový'];
