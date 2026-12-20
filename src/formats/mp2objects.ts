/**
 * HoMM2 object catalog (T94): map objects of a `.mp2` / `.mx2` map grouped from their sprite parts, typed and mapped
 * onto HoMM3 classes so the existing 3D models draw them (docs/H2_NOTES.md, "Objekty").
 *
 * An object in HoMM2 is not a record: every tile holds sprite parts (ICN + frame) in layers, and parts of one object
 * share a UID. A tile also stores one object type (`MP2::MapObjectType` in fheroes2 terms) that belongs to its main
 * part, the ground part on the highest-priority layer. Grouping parts by UID gives the object's footprint; the votes
 * of its tiles give its type (an action type ≥ 128 marks the entrance). Facts read from fheroes2 sources (GPL) as
 * documentation, verified by statistics over the 97 maps of the original game.
 */
import { OBJ } from '../model/h3objects.ts';
import type { H2Sprite, H2SpritePart, MapObject, ObjectTemplate } from '../model/world.ts';
import type { Mp2Map } from './mp2.ts';

/** ICN type of a sprite part (object name byte >> 2). */
export const ICN = {
  BOAT32: 6,
  OBJNHAUN: 10,
  OBJNARTI: 11,
  MONS32: 12,
  FLAG32: 14,
  MINIMON: 20,
  MINIHERO: 21,
  MTNSNOW: 22,
  MTNSWMP: 23,
  MTNLAVA: 24,
  MTNDSRT: 25,
  MTNDIRT: 26,
  MTNMULT: 27,
  EXTRAOVR: 29,
  ROAD: 30,
  MTNCRCK: 31,
  MTNGRAS: 32,
  TREJNGL: 33,
  TREEVIL: 34,
  OBJNTOWN: 35,
  OBJNTWBA: 36,
  OBJNTWSH: 37,
  OBJNTWRD: 38,
  OBJNXTRA: 39,
  OBJNWAT2: 40,
  OBJNMUL2: 41,
  TRESNOW: 42,
  TREFIR: 43,
  TREFALL: 44,
  STREAM: 45,
  OBJNRSRC: 46,
  OBJNGRA2: 48,
  TREDECI: 49,
  OBJNWATR: 50,
  OBJNGRAS: 51,
  OBJNSNOW: 52,
  OBJNSWMP: 53,
  OBJNLAVA: 54,
  OBJNDSRT: 55,
  OBJNDIRT: 56,
  OBJNCRCK: 57,
  OBJNLAV3: 58,
  OBJNMULT: 59,
  OBJNLAV2: 60,
  X_LOC1: 61,
  X_LOC2: 62,
  X_LOC3: 63,
} as const;

/** ICN names by type, for reports (`inspect stats`) and the AGG reader (T92: `<name>.ICN`). */
export const ICN_NAMES: Readonly<Record<number, string>> = Object.fromEntries(Object.entries(ICN).map(([k, v]) => [v, k]));

/** Layers of ground parts: 0 object, 1 background (both block), 2 shadow, 3 terrain (roads, streams, cracks). */
export const LAYER = { OBJECT: 0, BACKGROUND: 1, SHADOW: 2, TERRAIN: 3 } as const;

/** Object types (non-action values; the action variant is + 128). Names after fheroes2 `MP2::MapObjectType`. */
export const H2T = {
  NONE: 0,
  ALCHEMIST_LAB: 1,
  SIGN: 2,
  BUOY: 3,
  SKELETON: 4,
  DAEMON_CAVE: 5,
  TREASURE_CHEST: 6,
  FAERIE_RING: 7,
  CAMPFIRE: 8,
  FOUNTAIN: 9,
  GAZEBO: 10,
  GENIE_LAMP: 11,
  GRAVEYARD: 12,
  ARCHER_HOUSE: 13,
  GOBLIN_HUT: 14,
  DWARF_COTTAGE: 15,
  PEASANT_HUT: 16,
  STABLES: 17,
  ALCHEMIST_TOWER: 18,
  EVENT: 19,
  DRAGON_CITY: 20,
  LIGHTHOUSE: 21,
  WATER_WHEEL: 22,
  MINE: 23,
  MONSTER: 24,
  OBELISK: 25,
  OASIS: 26,
  RESOURCE: 27,
  COAST: 28,
  SAWMILL: 29,
  ORACLE: 30,
  SHRINE_1: 31,
  SHIPWRECK: 32,
  SEA_CHEST: 33,
  DESERT_TENT: 34,
  CASTLE: 35,
  STONE_LITHS: 36,
  WAGON_CAMP: 37,
  HUT_OF_MAGI: 38,
  WHIRLPOOL: 39,
  WINDMILL: 40,
  ARTIFACT: 41,
  MERMAID: 42,
  BOAT: 43,
  RANDOM_ULTIMATE_ARTIFACT: 44,
  RANDOM_ARTIFACT: 45,
  RANDOM_RESOURCE: 46,
  RANDOM_MONSTER: 47,
  RANDOM_TOWN: 48,
  RANDOM_CASTLE: 49,
  EYE_OF_MAGI: 50,
  RANDOM_MONSTER_WEAK: 51,
  RANDOM_MONSTER_MEDIUM: 52,
  RANDOM_MONSTER_STRONG: 53,
  RANDOM_MONSTER_VERY_STRONG: 54,
  HERO: 55,
  NOTHING_SPECIAL: 56,
  MOSSY_ROCK: 57,
  WATCH_TOWER: 58,
  TREE_HOUSE: 59,
  TREE_CITY: 60,
  RUINS: 61,
  FORT: 62,
  TRADING_POST: 63,
  ABANDONED_MINE: 64,
  SIRENS: 65,
  STANDING_STONES: 66,
  IDOL: 67,
  TREE_OF_KNOWLEDGE: 68,
  WITCH_DOCTORS_HUT: 69,
  TEMPLE: 70,
  HILL_FORT: 71,
  HALFLING_HOLE: 72,
  MERCENARY_CAMP: 73,
  SHRINE_2: 74,
  SHRINE_3: 75,
  PYRAMID: 76,
  CITY_OF_DEAD: 77,
  EXCAVATION: 78,
  SPHINX: 79,
  WAGON: 80,
  TAR_PIT: 81,
  ARTESIAN_SPRING: 82,
  TROLL_BRIDGE: 83,
  WATERING_HOLE: 84,
  WITCHS_HUT: 85,
  XANADU: 86,
  CAVE: 87,
  LEAN_TO: 88,
  MAGELLANS_MAPS: 89,
  FLOTSAM: 90,
  DERELICT_SHIP: 91,
  SHIPWRECK_SURVIVOR: 92,
  BOTTLE: 93,
  MAGIC_WELL: 94,
  MAGIC_GARDEN: 95,
  OBSERVATION_TOWER: 96,
  FREEMANS_FOUNDRY: 97,
  REEFS: 98,
  TREES: 99,
  MOUNTAINS: 100,
  VOLCANO: 101,
  FLOWERS: 102,
  ROCK: 103,
  WATER_LAKE: 104,
  MANDRAKE: 105,
  DEAD_TREE: 106,
  STUMP: 107,
  CRATER: 108,
  CACTUS: 109,
  MOUND: 110,
  DUNE: 111,
  LAVAPOOL: 112,
  SHRUB: 113,
  ARENA: 114,
  BARROW_MOUNDS: 115,
  RANDOM_ARTIFACT_TREASURE: 116,
  RANDOM_ARTIFACT_MINOR: 117,
  RANDOM_ARTIFACT_MAJOR: 118,
  BARRIER: 119,
  TRAVELLER_TENT: 120,
  EXPANSION_DWELLING: 121,
  EXPANSION_OBJECT: 122,
  JAIL: 123,
  FIRE_ALTAR: 124,
  AIR_ALTAR: 125,
  EARTH_ALTAR: 126,
  WATER_ALTAR: 127,
} as const;
export const ACTION = 128;

/** Czech names of the object types (UI, `inspect stats --h2`); index = non-action type. */
// prettier-ignore
export const H2_TYPE_NAMES: readonly string[] = [
  'nic', 'alchymistická laboratoř', 'cedule', 'bóje', 'kostra', 'démonská jeskyně', 'truhla', 'kruh víl', 'táborák', 'fontána',
  'altán', 'džinova lampa', 'hřbitov', 'lukostřelecký dům', 'goblinská chýše', 'trpasličí chalupa', 'selská chýše', 'stáje',
  'alchymistická věž', 'událost', 'dračí město', 'maják', 'vodní kolo', 'důl', 'příšera', 'obelisk', 'oáza', 'surovina', 'pobřeží',
  'pila', 'věštírna', 'svatyně 1. kruhu', 'vrak lodi', 'mořská truhla', 'pouštní stan', 'hrad', 'kamenné monolity', 'vozový tábor',
  'chýše mágů', 'vír', 'větrný mlýn', 'artefakt', 'mořská panna', 'loď', 'náhodný grál', 'náhodný artefakt', 'náhodná surovina',
  'náhodná příšera', 'náhodné město', 'náhodný hrad', 'oko mágů', 'náhodná příšera 1', 'náhodná příšera 2', 'náhodná příšera 3',
  'náhodná příšera 4', 'hrdina', 'dekorace', 'mechový kámen', 'strážní věž', 'dům na stromě', 'město na stromě', 'ruiny', 'pevnost',
  'obchodní stanice', 'opuštěný důl', 'sirény', 'stojící kameny', 'modla', 'strom poznání', 'chýše šamana', 'chrám', 'pevnost na kopci',
  'nora půlčíků', 'tábor žoldnéřů', 'svatyně 2. kruhu', 'svatyně 3. kruhu', 'pyramida', 'město mrtvých', 'vykopávky', 'sfinga', 'vůz',
  'dehtová jáma', 'artéský pramen', 'trollí most', 'napajedlo', 'chýše čarodějnice', 'Xanadu', 'jeskyně', 'přístřešek',
  'Magellanovy mapy', 'trosky', 'opuštěná loď', 'trosečník', 'láhev', 'kouzelná studna', 'kouzelná zahrada', 'pozorovatelna',
  'svobodná slévárna', 'útesy', 'stromy', 'hory', 'sopka', 'květiny', 'skála', 'jezero', 'mandragora', 'mrtvý strom', 'pařez', 'kráter',
  'kaktus', 'pahorek', 'duna', 'lávové jezírko', 'keř', 'aréna', 'mohyly', 'náhodný artefakt (poklad)', 'náhodný artefakt (menší)',
  'náhodný artefakt (větší)', 'bariéra', 'stan cestovatele', 'obydlí (PoL)', 'objekt (PoL)', 'vězení', 'oltář ohně', 'oltář vzduchu',
  'oltář země', 'oltář vody',
];

export function h2TypeName(type: number): string {
  return H2_TYPE_NAMES[type & 0x7f] ?? `typ ${type}`;
}

export interface H2Part {
  tile: number;
  icn: number;
  frame: number;
  /** Ground parts: layer 0–3 (`LAYER`); top parts (drawn above heroes) have `top`. */
  layer: number;
  top: boolean;
}

export interface H2Object {
  uid: number;
  /** Object type (with + 128 when an action tile was found), `NONE` when no tile voted for this object. */
  type: number;
  /** Tile index of the action (entrance) tile, -1 for decorations. */
  action: number;
  parts: H2Part[];
}

/** Sprite parts of every tile (bottom with its layer, top, addon chain) as fheroes2 assembles them. */
export function mp2TileParts(m: Mp2Map): { ground: (H2Part & { uid: number })[]; top: (H2Part & { uid: number })[] }[] {
  return m.tiles.map((t, i) => {
    const ground: (H2Part & { uid: number })[] = [];
    const top: (H2Part & { uid: number })[] = [];
    if (t.icn1) ground.push({ tile: i, icn: t.icn1, frame: t.image1, layer: t.layer, top: false, uid: t.uid1 });
    if (t.icn2) top.push({ tile: i, icn: t.icn2, frame: t.image2, layer: 0, top: true, uid: t.uid2 });
    const seen = new Set<number>();
    for (let a = t.nextAddon; a > 0 && a < m.addons.length && !seen.has(a); a = m.addons[a].next) {
      seen.add(a);
      const ad = m.addons[a];
      if (ad.icn1) ground.push({ tile: i, icn: ad.icn1, frame: ad.image1, layer: ad.layer, top: false, uid: ad.uid1 });
      if (ad.icn2) top.push({ tile: i, icn: ad.icn2, frame: ad.image2, layer: 0, top: true, uid: ad.uid2 });
    }
    return { ground, top };
  });
}

const OVERLAYS = new Set<number>([ICN.FLAG32, ICN.EXTRAOVR, ICN.OBJNHAUN]);

/**
 * The tile's object type belongs to its main part: the ground part on the lowest layer value (object before
 * background before shadow), the last such part in file order, never a flag (fheroes2 `sortObjectParts`) — nor the
 * resource overlay of a mine or its ghosts, which may carry their own UID.
 */
export function mainPart<T extends H2Part>(ground: T[]): T | undefined {
  let best: T | undefined;
  for (const p of ground) if (!OVERLAYS.has(p.icn) && (!best || p.layer <= best.layer)) best = p;
  return best;
}

/** Objects of a map grouped by UID with their type and action tile. Roads and streams are left out (they are terrain). */
export function groupMp2Objects(m: Mp2Map): H2Object[] {
  const parts = mp2TileParts(m);
  const byUid = new Map<number, H2Object>();
  const votes = new Map<number, Map<number, number>>();
  const get = (uid: number) => {
    let o = byUid.get(uid);
    if (!o) byUid.set(uid, (o = { uid, type: H2T.NONE, action: -1, parts: [] }));
    return o;
  };
  // pass 1: parts and action tiles (an action type always belongs to the tile's main part)
  parts.forEach(({ ground, top }, i) => {
    for (const p of [...ground, ...top]) {
      if (p.icn === ICN.ROAD || p.icn === ICN.STREAM) continue;
      get(p.uid).parts.push({ tile: p.tile, icn: p.icn, frame: p.frame, layer: p.layer, top: p.top });
    }
    const main = mainPart(ground);
    const type = m.tiles[i].objectType;
    if (!main || type < ACTION || main.icn === ICN.ROAD || main.icn === ICN.STREAM) return;
    const o = get(main.uid);
    if (o.action < 0) {
      o.action = i;
      o.type = type;
    }
  });
  // pass 2: a non-action type marks the other tiles of a building — also where only its roof (a top part) covers
  // a tree or a mountain, so it goes to the building on the tile when there is one, else to the main part
  parts.forEach(({ ground, top }, i) => {
    const type = m.tiles[i].objectType;
    if (!type || type >= ACTION) return;
    const owner = [...ground, ...top].find((p) => byUid.get(p.uid)?.type === type + ACTION);
    if (owner) return;
    const main = mainPart(ground);
    if (!main || main.icn === ICN.ROAD || main.icn === ICN.STREAM) return;
    let v = votes.get(main.uid);
    if (!v) votes.set(main.uid, (v = new Map()));
    v.set(type, (v.get(type) ?? 0) + 1);
  });
  for (const o of byUid.values()) {
    if (o.action >= 0) continue;
    const v = votes.get(o.uid);
    if (v) o.type = [...v].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  }
  return [...byUid.values()].filter((o) => o.parts.length);
}

/** Road / stream tiles (terrain layer sprites, fheroes2 `isSpriteRoad` / `isStream`). */
// prettier-ignore
const ROAD_FRAMES = new Set([0, 2, 3, 4, 5, 6, 7, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21, 26, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48]);
const TOWN_ROAD_FRAMES = new Set([13, 29, 45, 61, 77, 93, 109, 125, 141, 157, 173, 189]);

export function isRoadPart(icn: number, frame: number): boolean {
  if (icn === ICN.ROAD) return ROAD_FRAMES.has(frame);
  if (icn === ICN.OBJNTOWN) return TOWN_ROAD_FRAMES.has(frame);
  if (icn === ICN.OBJNTWRD) return frame === 13 || frame === 29;
  return false;
}

export function isStreamPart(icn: number, frame: number): boolean {
  return icn === ICN.STREAM || (icn === ICN.OBJNMUL2 && (frame < 14 || (frame > 217 && frame < 232)));
}

/** Resource from the OBJNRSRC frame (odd frames are the sprites, even ones their shadows): HoMM3 order. */
export function resourceFromFrame(frame: number): number | undefined {
  // HoMM2 order wood, mercury, ore, sulfur, crystal, gems, gold = HoMM3 order
  const k = (frame - 1) / 2;
  return Number.isInteger(k) && k >= 0 && k < 7 ? k : undefined;
}

/** HoMM2 monster (1-based fheroes2 id, MONS32 frame + 1) → HoMM3 creature with the closest look (`creature.monster`). */
// prettier-ignore
export const H2_MONSTER_TO_H3: readonly number[] = [
  -1,
  139, 2, 3, 0, 1, 6, 7, 10, 11, 8, 9, // peasant … crusader (knight)
  84, 88, 89, 86, 90, 91, 144, 144, 94, // goblin … cyclops (barbarian)
  119, 16, 17, 18, 19, 136, 136, 24, 131, // sprite … phoenix (sorceress)
  14, 30, 4, 78, 79, 110, 26, 82, 83, // centaur … black dragon (warlock)
  138, 140, 33, 116, 92, 34, 35, 40, 41, // halfling … titan (wizard)
  56, 58, 59, 141, 141, 62, 63, 64, 65, 68, // skeleton … bone dragon (necromancer)
  143, 142, 60, 36, 76, 113, 112, 114, 115, // rogue, nomad, ghost, genie, medusa, elementals
];

/** Czech names of HoMM2 monsters (1-based id). */
// prettier-ignore
export const H2_MONSTER_NAMES: readonly string[] = [
  '?', 'rolník', 'lučištník', 'hraničář', 'kopiník', 'zkušený kopiník', 'šermíř', 'mistr šermíř', 'jezdec', 'šampion', 'paladin',
  'křižák', 'goblin', 'skřet', 'skřetí náčelník', 'vlk', 'zlobr', 'zlobří pán', 'troll', 'válečný troll', 'kyklop', 'skřítek', 'trpaslík',
  'bojový trpaslík', 'elf', 'vznešený elf', 'druid', 'velký druid', 'jednorožec', 'fénix', 'kentaur', 'chrlič', 'gryf', 'minotaur',
  'král minotaurů', 'hydra', 'zelený drak', 'rudý drak', 'černý drak', 'půlčík', 'kanec', 'železný golem', 'ocelový golem', 'rok', 'mág',
  'arcimág', 'obr', 'titán', 'kostlivec', 'zombie', 'zmutovaná zombie', 'mumie', 'královská mumie', 'upír', 'upíří pán', 'lich',
  'mocný lich', 'kostěný drak', 'lupič', 'nomád', 'duch', 'džin', 'medúza', 'zemní elementál', 'vzdušný elementál', 'ohnivý elementál',
  'vodní elementál',
];

/** Dwellings → creature they recruit (HoMM3 look), for `building.dwelling` / later HoMM2 models. */
const DWELLINGS = new Set<number>([
  H2T.ARCHER_HOUSE, H2T.GOBLIN_HUT, H2T.DWARF_COTTAGE, H2T.PEASANT_HUT, H2T.STABLES, H2T.DRAGON_CITY, H2T.DESERT_TENT, H2T.WAGON_CAMP,
  H2T.WATCH_TOWER, H2T.TREE_HOUSE, H2T.TREE_CITY, H2T.RUINS, H2T.FORT, H2T.HALFLING_HOLE, H2T.CITY_OF_DEAD, H2T.EXCAVATION,
  H2T.TROLL_BRIDGE, H2T.CAVE, H2T.BARROW_MOUNDS, H2T.EXPANSION_DWELLING, H2T.FIRE_ALTAR, H2T.AIR_ALTAR, H2T.EARTH_ALTAR,
  H2T.WATER_ALTAR, H2T.ARCHER_HOUSE,
]);

/** HoMM2-only object classes (no HoMM3 equivalent): ids above the HoMM3 range, named in `h3objects.ts`. */
export const H2_CLASS = {
  SPHINX: 300,
  XANADU: 301,
  ORACLE: 302,
  DAEMON_CAVE: 303,
  GRAVEYARD: 304,
  GAZEBO: 305,
  WITCH_DOCTOR: 306,
  STANDING_STONES: 307,
  EXPANSION_OBJECT: 308,
} as const;

/** Pick-ups and guards that disappear when visited (the save drops them when their tile lost the object). */
export function isRemovableType(type: number): boolean {
  const t = type & 0x7f;
  return (
    t === H2T.RESOURCE || t === H2T.RANDOM_RESOURCE || t === H2T.ARTIFACT || t === H2T.RANDOM_ARTIFACT || t === H2T.RANDOM_ARTIFACT_TREASURE ||
    t === H2T.RANDOM_ARTIFACT_MINOR || t === H2T.RANDOM_ARTIFACT_MAJOR || t === H2T.TREASURE_CHEST || t === H2T.CAMPFIRE ||
    t === H2T.GENIE_LAMP || t === H2T.MONSTER || t === H2T.RANDOM_MONSTER || t === H2T.RANDOM_MONSTER_WEAK ||
    t === H2T.RANDOM_MONSTER_MEDIUM || t === H2T.RANDOM_MONSTER_STRONG || t === H2T.RANDOM_MONSTER_VERY_STRONG || t === H2T.FLOTSAM ||
    t === H2T.SEA_CHEST || t === H2T.BOTTLE || t === H2T.SHIPWRECK_SURVIVOR || t === H2T.BOAT || t === H2T.JAIL
  );
}

/** Tree class by ICN (the HoMM3 tree generators: broadleaf, conifer, swamp, dead). */
function treeClass(icn: number, terrain: number): number {
  if (icn === ICN.TREDECI) return 135; // deciduous → oaks
  if (icn === ICN.TRESNOW || icn === ICN.TREFIR || icn === ICN.TREFALL) return 137; // firs (summer, autumn, snow)
  if (icn === ICN.TREJNGL) return 211; // jungle → swamp foliage
  if (icn === ICN.TREEVIL) return 119; // evil trees → dead vegetation
  return terrain === 4 ? 211 : 155;
}

export interface H2Class {
  cls: number;
  sub: number;
}

/**
 * HoMM3 class (and subtype) of a HoMM2 object, from its type and the sprite of its main part. `undefined` = not
 * drawn (heroes and towns come from their own tables, hidden helpers, coast).
 */
export function h2ObjectClass(type: number, icn: number, frame: number, terrain = 2): H2Class | undefined {
  const t = type & 0x7f;
  const c = (cls: number, sub = 0): H2Class => ({ cls, sub });
  if (DWELLINGS.has(t)) return c(17, t);
  switch (t) {
    case H2T.NONE:
    case H2T.NOTHING_SPECIAL:
      return decorationClass(icn, frame, terrain);
    case H2T.CASTLE:
    case H2T.RANDOM_TOWN:
    case H2T.RANDOM_CASTLE:
    case H2T.HERO:
    case H2T.COAST:
    case H2T.EVENT:
      return undefined;
    case H2T.ALCHEMIST_LAB:
      return c(OBJ.MINE, 1);
    case H2T.SAWMILL:
      return c(OBJ.MINE, 0);
    case H2T.MINE:
      return c(OBJ.MINE, 2);
    case H2T.ABANDONED_MINE:
      return c(OBJ.ABANDONED_MINE);
    case H2T.LIGHTHOUSE:
      return c(OBJ.LIGHTHOUSE);
    case H2T.SIGN:
      return c(OBJ.SIGN);
    case H2T.BUOY:
      return c(11);
    case H2T.SKELETON:
      return c(OBJ.CORPSE);
    case H2T.DAEMON_CAVE:
      return c(H2_CLASS.DAEMON_CAVE, icn === ICN.OBJNDSRT ? 1 : 0); // 1 = desert (brown rock)
    case H2T.TREASURE_CHEST:
      return icn === ICN.OBJNWATR ? c(OBJ.SEA_CHEST) : c(OBJ.TREASURE_CHEST);
    case H2T.FAERIE_RING:
      return c(28);
    case H2T.CAMPFIRE:
      return c(OBJ.CAMPFIRE);
    case H2T.FOUNTAIN:
      return c(30);
    case H2T.GAZEBO:
      return c(H2_CLASS.GAZEBO);
    case H2T.GENIE_LAMP:
      return c(OBJ.HOTA_OBJECT_1, 0); // HotA ancient lamp
    case H2T.GRAVEYARD:
      return c(H2_CLASS.GRAVEYARD);
    case H2T.WATER_WHEEL:
      return c(109);
    case H2T.MONSTER:
      return c(OBJ.MONSTER, icn === ICN.MONS32 ? (H2_MONSTER_TO_H3[frame + 1] ?? -1) : -1);
    case H2T.OBELISK:
      return c(57);
    case H2T.OASIS:
      return c(56);
    case H2T.RESOURCE:
      return icn === ICN.OBJNRSRC && resourceFromFrame(frame) !== undefined ? c(OBJ.RESOURCE, resourceFromFrame(frame)) : c(OBJ.RANDOM_RESOURCE);
    case H2T.ORACLE:
      return c(H2_CLASS.ORACLE);
    case H2T.SHRINE_1:
      return c(88);
    case H2T.SHRINE_2:
      return c(89);
    case H2T.SHRINE_3:
      return c(90);
    case H2T.SHIPWRECK:
      return c(OBJ.SHIPWRECK);
    case H2T.SEA_CHEST:
      return c(OBJ.SEA_CHEST);
    case H2T.STONE_LITHS:
      return c(45);
    case H2T.HUT_OF_MAGI:
      return c(37);
    case H2T.WHIRLPOOL:
      return c(111);
    case H2T.WINDMILL:
      return c(112);
    case H2T.ARTIFACT:
      return c(OBJ.ARTIFACT, icn === ICN.OBJNARTI ? frame : 0);
    case H2T.MERMAID:
      return c(52);
    case H2T.BOAT:
      return c(OBJ.BOAT);
    case H2T.RANDOM_ULTIMATE_ARTIFACT:
      return c(OBJ.GRAIL);
    case H2T.RANDOM_ARTIFACT:
      return c(OBJ.RANDOM_ART);
    case H2T.RANDOM_ARTIFACT_TREASURE:
      return c(OBJ.RANDOM_TREASURE_ART);
    case H2T.RANDOM_ARTIFACT_MINOR:
      return c(OBJ.RANDOM_MINOR_ART);
    case H2T.RANDOM_ARTIFACT_MAJOR:
      return c(OBJ.RANDOM_MAJOR_ART);
    case H2T.RANDOM_RESOURCE:
      return c(OBJ.RANDOM_RESOURCE);
    case H2T.RANDOM_MONSTER:
      return c(OBJ.RANDOM_MONSTER);
    case H2T.RANDOM_MONSTER_WEAK:
      return c(72);
    case H2T.RANDOM_MONSTER_MEDIUM:
      return c(73);
    case H2T.RANDOM_MONSTER_STRONG:
      return c(74);
    case H2T.RANDOM_MONSTER_VERY_STRONG:
      return c(75);
    case H2T.EYE_OF_MAGI:
      return c(27);
    case H2T.MOSSY_ROCK:
      return c(147);
    case H2T.TRADING_POST:
      return c(99);
    case H2T.SIRENS:
      return c(92);
    case H2T.STANDING_STONES:
      return c(H2_CLASS.STANDING_STONES);
    case H2T.IDOL:
      return c(38);
    case H2T.TREE_OF_KNOWLEDGE:
      return c(102);
    case H2T.WITCH_DOCTORS_HUT:
      return c(H2_CLASS.WITCH_DOCTOR);
    case H2T.TEMPLE:
      return c(96);
    case H2T.HILL_FORT:
      return c(35);
    case H2T.MERCENARY_CAMP:
      return c(51);
    case H2T.PYRAMID:
      return c(63);
    case H2T.SPHINX:
      return c(H2_CLASS.SPHINX);
    case H2T.WAGON:
      return c(105);
    case H2T.TAR_PIT:
      return c(154);
    case H2T.ARTESIAN_SPRING:
      return c(48);
    case H2T.WATERING_HOLE:
      return c(110);
    case H2T.WITCHS_HUT:
      return c(113);
    case H2T.XANADU:
      return c(H2_CLASS.XANADU);
    case H2T.LEAN_TO:
      return c(39);
    case H2T.MAGELLANS_MAPS:
      return c(13);
    case H2T.FLOTSAM:
      return c(29);
    case H2T.DERELICT_SHIP:
      return c(24);
    case H2T.SHIPWRECK_SURVIVOR:
      return c(86);
    case H2T.BOTTLE:
      return c(59);
    case H2T.MAGIC_WELL:
      return c(49);
    case H2T.MAGIC_GARDEN:
      return c(55);
    case H2T.OBSERVATION_TOWER:
      return c(58);
    case H2T.FREEMANS_FOUNDRY:
      return c(106);
    case H2T.REEFS:
      return c(161);
    case H2T.TREES:
      return c(treeClass(icn, terrain));
    case H2T.MOUNTAINS:
      return c(134);
    case H2T.VOLCANO:
      return c(158);
    case H2T.FLOWERS:
      return c(120);
    case H2T.ROCK:
      return c(147);
    case H2T.WATER_LAKE:
      return icn === ICN.OBJNLAVA || icn === ICN.OBJNLAV2 || icn === ICN.OBJNLAV3 ? c(128) : c(126);
    case H2T.MANDRAKE:
      return c(131);
    case H2T.DEAD_TREE:
      return c(119);
    case H2T.STUMP:
      return c(153);
    case H2T.CRATER:
      return c(118);
    case H2T.CACTUS:
      return c(116);
    case H2T.MOUND:
      return c(133);
    case H2T.DUNE:
      return c(148);
    case H2T.LAVAPOOL:
      return c(128);
    case H2T.SHRUB:
      return c(150);
    case H2T.ARENA:
      return c(4);
    case H2T.BARRIER:
      return c(OBJ.BORDER_GATE);
    case H2T.TRAVELLER_TENT:
      return c(10);
    case H2T.EXPANSION_OBJECT:
      return c(H2_CLASS.EXPANSION_OBJECT, expansionKind(icn, frame));
    case H2T.JAIL:
      return c(OBJ.PRISON);
  }
  return decorationClass(icn, frame, terrain);
}

/**
 * Price of Loyalty object (class 308) by its sprite (T99): 1 alchemist's tower, 2 arena, 3 stables, 4 mermaid,
 * 5 sirens, 6 hut of the magi, 7 eye of the magi; 0 other (generic model). Keyed by the frame of the action part,
 * which is fixed per object (the animation frames are separate parts), as found on 97 maps.
 */
export function expansionKind(icn: number, frame: number): number {
  return EXPANSION_KINDS[`${icn}:${frame}`] ?? 0;
}
const EXPANSION_KINDS: Readonly<Record<string, number>> = {
  [`${ICN.X_LOC1}:3`]: 1,
  [`${ICN.X_LOC1}:70`]: 2,
  [`${ICN.X_LOC2}:4`]: 3,
  [`${ICN.X_LOC2}:37`]: 4,
  [`${ICN.X_LOC2}:101`]: 5,
  [`${ICN.X_LOC3}:30`]: 6,
  [`${ICN.X_LOC3}:50`]: 7,
};

/** Objects without a type (or "nothing special"): the class from the sprite set. */
function decorationClass(icn: number, _frame: number, terrain: number): H2Class | undefined {
  const c = (cls: number): H2Class => ({ cls, sub: 0 });
  switch (icn) {
    case ICN.MTNSNOW:
    case ICN.MTNSWMP:
    case ICN.MTNLAVA:
    case ICN.MTNDSRT:
    case ICN.MTNDIRT:
    case ICN.MTNMULT:
    case ICN.MTNCRCK:
    case ICN.MTNGRAS:
      return c(134);
    case ICN.TREJNGL:
    case ICN.TREEVIL:
    case ICN.TRESNOW:
    case ICN.TREFIR:
    case ICN.TREFALL:
    case ICN.TREDECI:
      return c(treeClass(icn, terrain));
    case ICN.OBJNWATR:
    case ICN.OBJNWAT2:
      return c(161); // rocks in the sea
    case ICN.OBJNLAVA:
    case ICN.OBJNLAV2:
    case ICN.OBJNLAV3:
      return c(127); // lava flows and vents
    case ICN.OBJNCRCK:
      return c(117); // cracked earth
    case ICN.OBJNDSRT:
      return c(148);
    case ICN.OBJNSWMP:
      return c(211);
    case ICN.OBJNHAUN:
    case ICN.FLAG32:
    case ICN.MINIHERO:
    case ICN.EXTRAOVR:
    case ICN.OBJNTOWN:
    case ICN.OBJNTWBA:
    case ICN.OBJNTWSH:
    case ICN.OBJNTWRD:
      return undefined; // overlays of other objects
    default:
      return c(147); // rocks and boulders of the terrain sets
  }
}

const MAX_W = 8;
const MAX_H = 6;

/** Template from the object's tiles: anchor = bottom-right of the bounding box, blocked = object/background parts. */
function h2Template(cls: number, sub: number, tiles: { x: number; y: number; blocked: boolean; visit: boolean }[], ax: number, ay: number, defName: string): ObjectTemplate {
  const passable = new Uint8Array(6).fill(0xff);
  const visitable = new Uint8Array(6);
  for (const t of tiles) {
    const dx = t.x - ax;
    const dy = t.y - ay;
    if (dx < 1 - MAX_W || dx > 0 || dy < 1 - MAX_H || dy > 0) continue;
    const bit = 0x80 >> -dx;
    if (t.blocked) passable[5 + dy] &= ~bit;
    if (t.visit) visitable[5 + dy] |= bit;
  }
  return { defName, objClass: cls, objSubclass: sub, printPriority: 0, passable, visitable };
}

export type H2MapObject = MapObject;

/** What `h2MapObjects` leaves out of the objects, for the 2D look (T101). */
export interface H2SpriteSink {
  /** Sprites painted on the ground per tile: shadows and parts of things that are no object (shore, painted ground). */
  ground: H2Sprite[][];
  /** Castle and town sprite parts by their entrance tile (towns come from the map's town table). */
  castles: Map<number, H2Part[]>;
}

/** Parts of an object relative to an anchor: ground parts (no shadows) from the back layer forward, then the top ones. */
export function h2PartsAt(parts: H2Part[], size: number, ax: number, ay: number): H2SpritePart[] {
  const order = (p: H2Part) => (p.top ? -1 : p.layer);
  return parts
    .filter((p) => p.top || p.layer !== LAYER.SHADOW)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => order(b.p) - order(a.p) || a.i - b.i)
    .map(({ p }) => ({ icn: p.icn, frame: p.frame, layer: p.layer, dx: (p.tile % size) - ax, dy: Math.floor(p.tile / size) - ay, ...(p.top ? { top: true } : {}) }));
}

/**
 * Map objects (HoMM3 classes) from a HoMM2 map, except towns and heroes (own tables in `parseMp2`). Mines take their
 * resource from the capture table at the entrance. Objects larger than 8 × 6 tiles are split into chunks.
 */
export function h2MapObjects(m: Mp2Map, terrainAt: (i: number) => number, sink?: H2SpriteSink): H2MapObject[] {
  const size = m.size;
  const captureAt = new Map(m.captures.map((c) => [c.y * size + c.x, c.type]));
  const out: H2MapObject[] = [];
  const toGround = (parts: H2Part[]) => {
    if (sink) for (const p of parts) if (!p.top) sink.ground[p.tile].push({ icn: p.icn, frame: p.frame });
  };
  for (const o of groupMp2Objects(m)) {
    // shadows are painted on the ground under every object
    toGround(o.parts.filter((p) => !p.top && p.layer === LAYER.SHADOW));
    const ground = o.parts.filter((p) => !p.top && p.layer !== LAYER.SHADOW);
    // untyped flat parts (cracks, shore details, painted ground) belong to the terrain, not to the objects
    if (!ground.length || (!o.type && ground.every((p) => p.layer === LAYER.TERRAIN))) {
      toGround(ground);
      continue;
    }
    const ref = (o.action >= 0 ? ground.find((p) => p.tile === o.action) : undefined) ?? ground[ground.length - 1];
    const cls = h2ObjectClass(o.type, ref.icn, ref.frame, terrainAt(ref.tile));
    if (!cls) {
      const base = o.type & 0x7f;
      if (base === H2T.CASTLE || base === H2T.RANDOM_TOWN || base === H2T.RANDOM_CASTLE) {
        if (o.action >= 0) sink?.castles.set(o.action, o.parts);
      } else if (base !== H2T.HERO && base !== H2T.EVENT && !ground.some((p) => p.icn === ICN.MINIHERO)) toGround(ground);
      continue;
    }
    if ((o.type & 0x7f) === H2T.MINE) {
      const k = captureAt.get(o.action);
      if (k !== undefined && k >= 2 && k <= 6) cls.sub = k;
    }
    const tiles = new Map<number, { x: number; y: number; blocked: boolean; visit: boolean }>();
    for (const p of ground) {
      const t = tiles.get(p.tile) ?? { x: p.tile % size, y: Math.floor(p.tile / size), blocked: false, visit: false };
      if (p.layer <= LAYER.BACKGROUND) t.blocked = true;
      if (p.tile === o.action) t.visit = t.blocked = true;
      tiles.set(p.tile, t);
    }
    const list = [...tiles.values()];
    const defName = `h2:${ICN_NAMES[ref.icn] ?? ref.icn}:${ref.frame}`;
    // chunks of at most 8 × 6 tiles anchored at their bottom-right corner
    const minX = Math.min(...list.map((t) => t.x));
    const minY = Math.min(...list.map((t) => t.y));
    const maxX = Math.max(...list.map((t) => t.x));
    const maxY = Math.max(...list.map((t) => t.y));
    for (let cy = maxY; cy >= minY; cy -= MAX_H) {
      for (let cx = maxX; cx >= minX; cx -= MAX_W) {
        const chunk = list.filter((t) => t.x <= cx && t.x > cx - MAX_W && t.y <= cy && t.y > cy - MAX_H);
        if (!chunk.length) continue;
        const ax = Math.max(...chunk.map((t) => t.x));
        const ay = Math.max(...chunk.map((t) => t.y));
        const obj: H2MapObject = { x: ax, y: ay, z: 0, template: h2Template(cls.cls, cls.sub, chunk, ax, ay, defName) };
        if (sink) {
          // the chunk's columns; rows above the object (roofs, crowns) go to its top chunk
          const top = cy - MAX_H < minY;
          const mine = o.parts.filter((p) => {
            const x = p.tile % size;
            const y = Math.floor(p.tile / size);
            return x <= cx && x > cx - MAX_W && y <= cy && (y > cy - MAX_H || top);
          });
          obj.template.h2Parts = h2PartsAt(mine, size, ax, ay);
        }
        const visit = chunk.find((t) => t.visit);
        if (visit) obj.h2 = { type: o.type, x: visit.x, y: visit.y };
        out.push(obj);
      }
    }
  }
  return out;
}
