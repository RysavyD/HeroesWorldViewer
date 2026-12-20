/**
 * Catalogue of Heroes III adventure-map object classes (RoE / AB / SoD).
 *
 * Class ids and names follow VCMI's `Obj` enum (lib/constants/EntityIdentifiers.h) and
 * config/objects/generic.json (obstacles 116–211). They are facts about the file format, not game data.
 * Verified 2026-12-15 against the class/DEF pairs of two real maps (see docs/H3M_NOTES.md).
 *
 * Renderer, inspect and (in M3) 3D model generators ask this module, nobody hardcodes class ids.
 */

export type ObjectCategory =
  | 'terrain-decor'
  | 'tree'
  | 'mountain'
  | 'water-decor'
  | 'resource'
  | 'artifact'
  | 'mine'
  | 'dwelling'
  | 'town'
  | 'hero'
  | 'monster'
  | 'visitable'
  | 'hidden'
  | 'other';

export interface ObjectClassInfo {
  name: string;
  category: ObjectCategory;
  /** Lies flat on the ground (painted into the ground texture, not an upright billboard). */
  flat?: boolean;
}

/** Object class ids used by the parser and the renderer (subset of VCMI `Obj`). */
export const OBJ = {
  ARTIFACT: 5,
  BOAT: 8,
  PANDORAS_BOX: 6,
  CREATURE_GENERATOR1: 17,
  CREATURE_GENERATOR2: 18,
  CREATURE_GENERATOR3: 19,
  CREATURE_GENERATOR4: 20,
  EVENT: 26,
  GARRISON: 33,
  HERO: 34,
  GRAIL: 36,
  LIGHTHOUSE: 42,
  MINE: 53,
  MONSTER: 54,
  OCEAN_BOTTLE: 59,
  PRISON: 62,
  RANDOM_ART: 65,
  RANDOM_TREASURE_ART: 66,
  RANDOM_MINOR_ART: 67,
  RANDOM_MAJOR_ART: 68,
  RANDOM_RELIC_ART: 69,
  RANDOM_HERO: 70,
  RANDOM_MONSTER: 71,
  RANDOM_MONSTER_L1: 72,
  RANDOM_MONSTER_L2: 73,
  RANDOM_MONSTER_L3: 74,
  RANDOM_MONSTER_L4: 75,
  RANDOM_RESOURCE: 76,
  RANDOM_TOWN: 77,
  RESOURCE: 79,
  SCHOLAR: 81,
  SEER_HUT: 83,
  SHIPYARD: 87,
  SHRINE_1: 88,
  SHRINE_2: 89,
  SHRINE_3: 90,
  SIGN: 91,
  SPELL_SCROLL: 93,
  TOWN: 98,
  WITCH_HUT: 113,
  RANDOM_MONSTER_L5: 162,
  RANDOM_MONSTER_L6: 163,
  RANDOM_MONSTER_L7: 164,
  HERO_PLACEHOLDER: 214,
  QUEST_GUARD: 215,
  RANDOM_DWELLING: 216,
  RANDOM_DWELLING_LVL: 217,
  RANDOM_DWELLING_FACTION: 218,
  GARRISON2: 219,
  ABANDONED_MINE: 220,
  // bodies with HotA additions (h3m.ts, docs/H3M_NOTES.md „HotA rev. 10“)
  BLACK_MARKET: 7,
  CAMPFIRE: 12,
  CREATURE_BANK: 16,
  CORPSE: 22,
  DERELICT_SHIP: 24,
  DRAGON_UTOPIA: 25,
  FLOTSAM: 29,
  LEAN_TO: 39,
  PYRAMID: 63,
  SEA_CHEST: 82,
  CRYPT: 84,
  SHIPWRECK: 85,
  SHIPWRECK_SURVIVOR: 86,
  TREASURE_CHEST: 101,
  TREE_OF_KNOWLEDGE: 102,
  UNIVERSITY: 104,
  WAGON: 105,
  WARRIORS_TOMB: 108,
  BORDER_GATE: 212,
  /** HotA container classes, meaning by subtype (VCMI HOTA_CUSTOM_OBJECT_3 / _1 / _2). */
  HOTA_OBJECT_3: 144,
  HOTA_OBJECT_1: 145,
  HOTA_OBJECT_2: 146,
} as const;

type Entry = [name: string, category: ObjectCategory, flat?: 'flat'];

const TABLE: Record<number, Entry> = {
  2: ['Altar of Sacrifice', 'visitable'],
  3: ['Anchor Point', 'hidden'],
  4: ['Arena', 'visitable'],
  5: ['Artifact', 'artifact'],
  6: ["Pandora's Box", 'visitable'],
  7: ['Black Market', 'visitable'],
  8: ['Boat', 'visitable'],
  9: ['Border Guard', 'visitable'],
  10: ["Keymaster's Tent", 'visitable'],
  11: ['Buoy', 'visitable'],
  12: ['Campfire', 'resource'],
  13: ['Cartographer', 'visitable'],
  14: ['Swan Pond', 'visitable'],
  15: ['Cover of Darkness', 'visitable'],
  16: ['Creature Bank', 'visitable'],
  17: ['Creature Dwelling', 'dwelling'],
  18: ['Creature Dwelling (2)', 'dwelling'],
  19: ['Creature Dwelling (3)', 'dwelling'],
  20: ['Creature Dwelling (4)', 'dwelling'],
  21: ['Cursed Ground', 'terrain-decor', 'flat'],
  22: ['Corpse', 'visitable'],
  23: ['Marletto Tower', 'visitable'],
  24: ['Derelict Ship', 'visitable'],
  25: ['Dragon Utopia', 'visitable'],
  26: ['Event', 'hidden'],
  27: ['Eye of the Magi', 'visitable'],
  28: ['Faerie Ring', 'visitable'],
  29: ['Flotsam', 'resource'],
  30: ['Fountain of Fortune', 'visitable'],
  31: ['Fountain of Youth', 'visitable'],
  32: ['Garden of Revelation', 'visitable'],
  33: ['Garrison', 'visitable'],
  34: ['Hero', 'hero'],
  35: ['Hill Fort', 'visitable'],
  36: ['Grail', 'hidden'],
  37: ['Hut of the Magi', 'visitable'],
  38: ['Idol of Fortune', 'visitable'],
  39: ['Lean To', 'resource'],
  41: ['Library of Enlightenment', 'visitable'],
  42: ['Lighthouse', 'visitable'],
  43: ['Monolith One Way Entrance', 'visitable'],
  44: ['Monolith One Way Exit', 'visitable'],
  45: ['Two-Way Monolith', 'visitable'],
  46: ['Magic Plains', 'terrain-decor', 'flat'],
  47: ['School of Magic', 'visitable'],
  48: ['Magic Spring', 'visitable'],
  49: ['Magic Well', 'visitable'],
  51: ['Mercenary Camp', 'visitable'],
  52: ['Mermaid', 'visitable'],
  53: ['Mine', 'mine'],
  54: ['Monster', 'monster'],
  55: ['Mystical Garden', 'visitable'],
  56: ['Oasis', 'visitable'],
  57: ['Obelisk', 'visitable'],
  58: ['Redwood Observatory', 'visitable'],
  59: ['Ocean Bottle', 'visitable'],
  60: ['Pillar of Fire', 'visitable'],
  61: ['Star Axis', 'visitable'],
  62: ['Prison', 'visitable'],
  63: ['Pyramid', 'visitable'],
  64: ['Rally Flag', 'visitable'],
  65: ['Random Artifact', 'artifact'],
  66: ['Random Treasure Artifact', 'artifact'],
  67: ['Random Minor Artifact', 'artifact'],
  68: ['Random Major Artifact', 'artifact'],
  69: ['Random Relic', 'artifact'],
  70: ['Random Hero', 'hero'],
  71: ['Random Monster', 'monster'],
  72: ['Random Monster 1', 'monster'],
  73: ['Random Monster 2', 'monster'],
  74: ['Random Monster 3', 'monster'],
  75: ['Random Monster 4', 'monster'],
  76: ['Random Resource', 'resource'],
  77: ['Random Town', 'town'],
  78: ['Refugee Camp', 'dwelling'],
  79: ['Resource', 'resource'],
  80: ['Sanctuary', 'visitable'],
  81: ['Scholar', 'visitable'],
  82: ['Sea Chest', 'resource'],
  83: ["Seer's Hut", 'visitable'],
  84: ['Crypt', 'visitable'],
  85: ['Shipwreck', 'visitable'],
  86: ['Shipwreck Survivor', 'visitable'],
  87: ['Shipyard', 'visitable'],
  88: ['Shrine of Magic Incantation', 'visitable'],
  89: ['Shrine of Magic Gesture', 'visitable'],
  90: ['Shrine of Magic Thought', 'visitable'],
  91: ['Sign', 'visitable'],
  92: ['Sirens', 'visitable'],
  93: ['Spell Scroll', 'artifact'],
  94: ['Stables', 'visitable'],
  95: ['Tavern', 'visitable'],
  96: ['Temple', 'visitable'],
  97: ['Den of Thieves', 'visitable'],
  98: ['Town', 'town'],
  99: ['Trading Post', 'visitable'],
  100: ['Learning Stone', 'visitable'],
  101: ['Treasure Chest', 'resource'],
  102: ['Tree of Knowledge', 'visitable'],
  103: ['Subterranean Gate', 'visitable'],
  104: ['University', 'visitable'],
  105: ['Wagon', 'visitable'],
  106: ['War Machine Factory', 'visitable'],
  107: ['School of War', 'visitable'],
  108: ["Warrior's Tomb", 'visitable'],
  109: ['Water Wheel', 'visitable'],
  110: ['Watering Hole', 'visitable'],
  111: ['Whirlpool', 'visitable'],
  112: ['Windmill', 'visitable'],
  113: ['Witch Hut', 'visitable'],
  // --- obstacles (impassable decoration)
  114: ['Brush', 'terrain-decor'],
  115: ['Bush', 'terrain-decor'],
  116: ['Cactus', 'terrain-decor'],
  117: ['Canyon', 'terrain-decor'],
  118: ['Crater', 'terrain-decor'],
  119: ['Dead Vegetation', 'terrain-decor'],
  120: ['Flowers', 'terrain-decor'],
  121: ['Frozen Lake', 'water-decor', 'flat'],
  122: ['Hedge', 'terrain-decor'],
  123: ['Hill', 'mountain'],
  124: ['Hole', 'terrain-decor'],
  125: ['Kelp', 'water-decor'],
  126: ['Lake', 'water-decor', 'flat'],
  127: ['Lava Flow', 'terrain-decor'],
  128: ['Lava Lake', 'water-decor', 'flat'],
  129: ['Mushrooms', 'terrain-decor'],
  130: ['Log', 'terrain-decor'],
  131: ['Mandrake', 'terrain-decor'],
  132: ['Moss', 'terrain-decor'],
  133: ['Mound', 'terrain-decor'],
  134: ['Mountain', 'mountain'],
  135: ['Oak Trees', 'tree'],
  136: ['Outcropping', 'mountain'],
  137: ['Pine Trees', 'tree'],
  138: ['Plant', 'terrain-decor'],
  143: ['River Delta', 'water-decor', 'flat'],
  // HotA (T81): containers whose meaning is the subtype (`HOTA_SUBTYPES`); 139–141 decorations, 142 warehouses,
  // 144/146 visitable buildings, 145 pick-ups
  139: ['HotA Decoration', 'terrain-decor'],
  140: ['HotA Landscape', 'terrain-decor'],
  141: ['HotA Ground Decoration', 'terrain-decor'],
  142: ['Warehouse', 'visitable'],
  144: ['HotA Visitable', 'visitable'],
  145: ['HotA Pickup', 'resource'],
  146: ['HotA Visitable 2', 'visitable'],
  147: ['Rock', 'mountain'],
  148: ['Sand Dune', 'terrain-decor'],
  149: ['Sand Pit', 'terrain-decor'],
  150: ['Shrub', 'terrain-decor'],
  151: ['Skull', 'terrain-decor'],
  152: ['Stalagmite', 'mountain'],
  153: ['Stump', 'terrain-decor'],
  154: ['Tar Pit', 'terrain-decor'],
  155: ['Trees', 'tree'],
  156: ['Vine', 'terrain-decor'],
  157: ['Volcanic Vent', 'terrain-decor'],
  158: ['Volcano', 'mountain'],
  159: ['Willow Trees', 'tree'],
  160: ['Yucca Trees', 'tree'],
  161: ['Reef', 'water-decor'],
  162: ['Random Monster 5', 'monster'],
  163: ['Random Monster 6', 'monster'],
  164: ['Random Monster 7', 'monster'],
  177: ['Lake', 'water-decor', 'flat'],
  199: ['Trees', 'tree'],
  204: ['Yucca Tree', 'tree'], // HotA maps place AVLyuc* yuccas under this class (T85)
  206: ['Desert Hills', 'mountain'],
  207: ['Dirt Hills', 'mountain'],
  208: ['Grass Hills', 'mountain'],
  209: ['Rough Hills', 'mountain'],
  210: ['Subterranean Rocks', 'mountain'],
  211: ['Swamp Foliage', 'tree'],
  // --- SoD
  212: ['Border Gate', 'visitable'],
  213: ["Freelancer's Guild", 'visitable'],
  214: ['Hero Placeholder', 'hidden'],
  215: ['Quest Guard', 'visitable'],
  216: ['Random Dwelling', 'dwelling'],
  217: ['Random Dwelling (level)', 'dwelling'],
  218: ['Random Dwelling (faction)', 'dwelling'],
  219: ['Garrison (vertical)', 'visitable'],
  220: ['Abandoned Mine', 'mine'],
  221: ['Trading Post (snow)', 'visitable'],
  222: ['Clover Field', 'terrain-decor', 'flat'],
  223: ['Cursed Ground', 'terrain-decor', 'flat'],
  224: ['Evil Fog', 'terrain-decor', 'flat'],
  225: ['Favorable Winds', 'terrain-decor', 'flat'],
  226: ['Fiery Fields', 'terrain-decor', 'flat'],
  227: ['Holy Ground', 'terrain-decor', 'flat'],
  228: ['Lucid Pools', 'terrain-decor', 'flat'],
  229: ['Magic Clouds', 'terrain-decor', 'flat'],
  230: ['Magic Plains', 'terrain-decor', 'flat'],
  231: ['Rocklands', 'terrain-decor', 'flat'],
  // --- HoMM2 objects without a HoMM3 equivalent (M7, T94; `H2_CLASS` in formats/mp2objects.ts)
  300: ['Sphinx (HoMM2)', 'visitable'],
  301: ['Xanadu (HoMM2)', 'visitable'],
  302: ['Oracle (HoMM2)', 'visitable'],
  303: ['Daemon Cave (HoMM2)', 'visitable'],
  304: ['Graveyard (HoMM2)', 'visitable'],
  305: ['Gazebo (HoMM2)', 'visitable'],
  306: ["Witch Doctor's Hut (HoMM2)", 'visitable'],
  307: ['Standing Stones (HoMM2)', 'visitable'],
  308: ['Expansion Object (HoMM2)', 'visitable'],
};

export const OBJECT_CLASSES: Readonly<Record<number, ObjectClassInfo>> = Object.fromEntries(
  Object.entries(TABLE).map(([id, [name, category, flat]]) => [id, flat ? { name, category, flat: true } : { name, category }]),
);

/** Info for any class id; unknown ids (WoG, HotA, garbage) get a generic entry instead of throwing. */
export function objectClass(cls: number): ObjectClassInfo {
  return OBJECT_CLASSES[cls] ?? { name: `Class ${cls}`, category: 'other' };
}

export function objectCategory(cls: number): ObjectCategory {
  return objectClass(cls).category;
}

/** Not shown in the 3D view at all (map editor helpers). */
export function isHiddenClass(cls: number): boolean {
  return objectCategory(cls) === 'hidden';
}

/** Painted into the ground texture instead of standing up as a billboard. */
export function isFlatClass(cls: number): boolean {
  return objectClass(cls).flat === true;
}

const RESOURCES = ['Wood', 'Mercury', 'Ore', 'Sulfur', 'Crystal', 'Gems', 'Gold'];
const MINES = ['Sawmill', "Alchemist's Lab", 'Ore Pit', 'Sulfur Dune', 'Crystal Cavern', 'Gem Pond', 'Gold Mine'];
const TOWNS = ['Castle', 'Rampart', 'Tower', 'Inferno', 'Necropolis', 'Dungeon', 'Stronghold', 'Fortress', 'Conflux', 'Cove', 'Factory', 'Bulwark'];

/**
 * Subtypes of the HotA container classes (T81), names from the VCMI HotA mod (`mapObjects`, `mapDecorations`) by the DEF
 * names seen on the 69 HotA maps; „?“ = not in the mod, named from the DEF / HotA, to check in the editor (T82).
 * 140:2 and 140:4 are SoD trees (class 199) and rocks (147) moved into the HotA class.
 */
// prettier-ignore
export const HOTA_SUBTYPES: Readonly<Record<number, readonly string[]>> = {
  139: ['Crate', 'Crates', 'Sack', 'Barrels', 'Jaw', 'Rope', 'Frog', 'Frogs', 'Chicken', 'Rooster', 'Seaweeds', 'Crumbled Camp',
    'Abandoned Fountain', 'Pig', 'Unknown 14', 'Abandoned Boat', 'Fence', 'Waterfall', 'Fire', 'Crumbled Edifice', 'Carnivorous Plant',
    'Bridge', 'Bones', 'Unknown 23', 'Puddles', 'Rubble', 'Limestone Puddles', 'Pillars', 'Reed Grass', 'Fissures', 'Abandoned House', 'Stele'],
  140: ['Stony Sphere', 'Wasteland Stones', 'Trees', 'Ice Block', 'Rocks', 'Snow Hills', 'Barchan Dunes', 'Spruces', 'Limestone Lake',
    'Sand Walls', 'Sand Stairs', 'Predatory Plant', 'Maples', 'Natural Arch', 'Glacier'],
  141: ['Ice Floes?', 'Sand Patches?', 'Fields?'],
  142: ['Wood', 'Mercury', 'Ore', 'Sulfur', 'Crystal', 'Gems', 'Gold'],
  144: ['Temple of Loyalty', 'Skeleton Transformer', 'Colosseum of the Magi', 'Watering Place', 'Mineral Spring?', "Hermit's Shack?",
    'Gazebo?', 'Junkman?', 'Derrick?', "Warlock's Lab", 'Prospector?', 'Trailblazer?', 'Trapper Lodge'],
  145: ['Ancient Lamp', 'Sea Barrel', 'Jetsam', 'Vial of Mana'],
  146: ['Seafaring Academy', 'Observatory', 'Altar of Mana', 'Town Gate'],
};

/**
 * Faction of a creature id (VCMI / HotA numbering, T81): 0 castle … 7 fortress (14 each), 8 conflux, HotA 9 cove
 * (151, 153–166), 10 factory (171–185), 11 bulwark (186–199); −1 = neutral or war machine.
 */
export function creatureFaction(id: number): number {
  if (id < 0) return -1;
  if (id < 112) return Math.floor(id / 14);
  if (id < 132) return 8;
  if (id === 151 || (id >= 153 && id <= 166)) return 9; // 151 = sea dog
  if (id >= 171 && id <= 185) return 10;
  if (id >= 186 && id <= 199) return 11;
  return -1;
}

/** Readable description, with subtype where it matters: "Mine: Ore Pit", "Resource: Gold", "Town: Rampart". */
export function describeObject(cls: number, sub = 0): string {
  const { name } = objectClass(cls);
  const subName =
    cls === OBJ.MINE ? MINES[sub]
    : cls === OBJ.RESOURCE ? RESOURCES[sub]
    : cls === OBJ.TOWN ? TOWNS[sub]
    : HOTA_SUBTYPES[cls] ? (HOTA_SUBTYPES[cls][sub] ?? `#${sub}`)
    : cls >= OBJ.CREATURE_GENERATOR1 && cls <= OBJ.CREATURE_GENERATOR4 ? `#${sub}`
    : undefined;
  return subName ? `${name}: ${subName}` : name;
}
