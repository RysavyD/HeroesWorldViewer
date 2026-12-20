/**
 * Town buildings per faction (M8, T107): which buildings exist in each HoMM3 faction, their Czech names, the slot
 * they occupy on the round square of the interior view and what an upgrade replaces. No DOM.
 *
 * Building ids are the game's order (VCMI `BuildingID`, the same in saves): 0–4 mage guild 1–5, 5 tavern, 6 shipyard,
 * 7–9 fort / citadel / castle, 10–13 village hall … capitol, 14 marketplace, 15 resource silo, 16 blacksmith,
 * 17 special 1, 18/19 horde 1 (+ upgraded), 20 ship, 21–23 special 2–4, 24/25 horde 2, 26 grail, 30–36 dwellings 1–7,
 * 37–43 upgraded dwellings. Specials and hordes per faction follow VCMI `config/factions/*.json` and
 * `gameConfig.json` (`mapFormat.*.buildings`); HotA towns 9–11 are a hypothesis until verified on saves (T109).
 *
 * Saves also carry ids the view ignores (`inspect towns local/reference`, 2026-12-20): 23 in most towns without
 * a special 4, 27–29 next to the halls (VCMI `extraTownHall` … `extraCapitol`, decorative), and in conflux / factory
 * 6, 24, 25 whose meaning is unknown. `normalizeBuildings` drops whatever the faction does not list.
 */

export const BUILDING = {
  mageGuild1: 0,
  tavern: 5,
  shipyard: 6,
  fort: 7,
  citadel: 8,
  castle: 9,
  villageHall: 10,
  townHall: 11,
  cityHall: 12,
  capitol: 13,
  marketplace: 14,
  resourceSilo: 15,
  blacksmith: 16,
  special1: 17,
  horde1: 18,
  horde1Up: 19,
  ship: 20,
  special2: 21,
  special3: 22,
  special4: 23,
  horde2: 24,
  horde2Up: 25,
  grail: 26,
  dwelling1: 30,
  dwellingUp1: 37,
} as const;

/**
 * Slot on the square (T110): buildings sharing a slot replace each other, the highest level wins
 * (halls, mage guild, a dwelling and its upgrade, a horde and its upgrade). `walls` is the fortification, not a building
 * in the ring; `ship` is drawn at the shipyard.
 */
export type SlotKey =
  | 'hall'
  | 'walls'
  | 'guild'
  | 'tavern'
  | 'market'
  | 'silo'
  | 'smith'
  | 'shipyard'
  | 'ship'
  | 'grail'
  | 'special1'
  | 'special2'
  | 'special3'
  | 'special4'
  | 'horde1'
  | 'horde2'
  | `dwelling${1 | 2 | 3 | 4 | 5 | 6 | 7}`;

export interface BuildingDef {
  id: number;
  /** Czech name. */
  name: string;
  /** English name (game, wikis), for the gallery. */
  en: string;
  slot: SlotKey;
  /** Level inside the slot: hall 1–4, guild 1–5, walls 1–3, dwelling 1 basic / 2 upgraded, horde 1 / 2. */
  level: number;
  /** Horde buildings: the dwelling level (1–7) they boost. */
  boosts?: number;
}

export interface FactionBuildings {
  faction: number;
  name: string;
  /** Maximum mage guild level. */
  guild: number;
  shipyard: boolean;
  buildings: BuildingDef[];
}

interface FactionSpec {
  name: string;
  guild: number;
  shipyard: boolean;
  /** special 1–4 (ids 17, 21, 22, 23): [cz, en] or null. */
  specials: ([string, string] | null)[];
  /** horde 1 and 2: [dwelling level, cz, en]. */
  hordes: ([number, string, string] | null)[];
  grail: [string, string];
  /** 7 dwellings: [cz, en] basic name; the upgrade is „vylepšené …“. */
  dwellings: [string, string][];
}

const SPECS: FactionSpec[] = [
  {
    name: 'Hrad',
    guild: 4,
    shipyard: true,
    specials: [['Maják', 'Lighthouse'], ['Stáje', 'Stables'], ['Bratrstvo meče', 'Brotherhood of the Sword'], null],
    hordes: [[3, 'Bašta gryfů', 'Griffin Bastion'], null],
    grail: ['Kolos', 'Colossus'],
    dwellings: [
      ['Strážnice', 'Guardhouse'],
      ['Lučištnická věž', "Archers' Tower"],
      ['Gryfí věž', 'Griffin Tower'],
      ['Kasárna', 'Barracks'],
      ['Klášter', 'Monastery'],
      ['Cvičiště', 'Training Grounds'],
      ['Brána slávy', 'Portal of Glory'],
    ],
  },
  {
    name: 'Bašta',
    guild: 5,
    shipyard: false,
    specials: [['Mystický rybník', 'Mystic Pond'], ['Fontána štěstí', 'Fountain of Fortune'], ['Pokladnice', 'Treasury'], null],
    hordes: [[2, 'Cech horníků', "Miners' Guild"], [5, 'Sazenice dendroidů', 'Dendroid Saplings']],
    grail: ['Strážný duch', 'Spirit Guardian'],
    dwellings: [
      ['Stáje kentaurů', 'Centaur Stables'],
      ['Chaloupka trpaslíků', 'Dwarf Cottage'],
      ['Usedlost', 'Homestead'],
      ['Kouzelný pramen', 'Enchanted Spring'],
      ['Oblouky dendroidů', 'Dendroid Arches'],
      ['Mýtina jednorožců', 'Unicorn Glade'],
      ['Dračí útesy', 'Dragon Cliffs'],
    ],
  },
  {
    name: 'Věž',
    guild: 5,
    shipyard: false,
    specials: [['Obchod s artefakty', 'Artifact Merchants'], ['Rozhledna', 'Lookout Tower'], ['Knihovna', 'Library'], ['Zeď vědění', 'Wall of Knowledge']],
    hordes: [[2, 'Sochařova křídla', "Sculptor's Wings"], null],
    grail: ['Nebeská loď', 'Skyship'],
    dwellings: [
      ['Dílna', 'Workshop'],
      ['Cimbuří', 'Parapet'],
      ['Továrna na golemy', 'Golem Factory'],
      ['Věž mágů', 'Mage Tower'],
      ['Oltář přání', 'Altar of Wishes'],
      ['Zlatý pavilon', 'Golden Pavilion'],
      ['Chrám v oblacích', 'Cloud Temple'],
    ],
  },
  {
    name: 'Peklo',
    guild: 5,
    shipyard: false,
    specials: [null, ['Sirná mračna', 'Brimstone Stormclouds'], ['Hradní brána', 'Castle Gate'], ['Řád ohně', 'Order of Fire']],
    hordes: [[1, 'Líhně', 'Birthing Pools'], [3, 'Klece', 'Cages']],
    grail: ['Božstvo ohně', 'Deity of Fire'],
    dwellings: [
      ['Kotel skřetů', 'Imp Crucible'],
      ['Síň hříchů', 'Hall of Sins'],
      ['Psince', 'Kennels'],
      ['Démonská brána', 'Demon Gate'],
      ['Pekelná jáma', 'Hell Hole'],
      ['Ohnivé jezero', 'Fire Lake'],
      ['Zapomenutý palác', 'Forsaken Palace'],
    ],
  },
  {
    name: 'Nekropole',
    guild: 5,
    shipyard: true,
    specials: [['Závoj temnoty', 'Cover of Darkness'], ['Zesilovač nekromancie', 'Necromancy Amplifier'], ['Přeměna kostlivců', 'Skeleton Transformer'], null],
    hordes: [[1, 'Vykopané hroby', 'Unearthed Graves'], null],
    grail: ['Vězení duší', 'Soul Prison'],
    dwellings: [
      ['Prokletý chrám', 'Cursed Temple'],
      ['Hřbitov', 'Graveyard'],
      ['Hrobka duší', 'Tomb of Souls'],
      ['Panství', 'Estate'],
      ['Mauzoleum', 'Mausoleum'],
      ['Síň temnoty', 'Hall of Darkness'],
      ['Dračí hrobka', 'Dragon Vault'],
    ],
  },
  {
    name: 'Kobka',
    guild: 5,
    shipyard: false,
    specials: [['Obchod s artefakty', 'Artifact Merchants'], ['Vír many', 'Mana Vortex'], ['Portál vyvolání', 'Portal of Summoning'], ['Akademie války', 'Battle Scholar Academy']],
    hordes: [[1, 'Houbové kruhy', 'Mushroom Rings'], null],
    grail: ['Strážce země', 'Guardian of Earth'],
    dwellings: [
      ['Nora', 'Warren'],
      ['Hnízdo harpyjí', 'Harpy Loft'],
      ['Sloup očí', 'Pillar of Eyes'],
      ['Kaple utichlých hlasů', 'Chapel of Stilled Voices'],
      ['Labyrint', 'Labyrinth'],
      ['Doupě mantikor', 'Manticore Lair'],
      ['Dračí jeskyně', 'Dragon Cave'],
    ],
  },
  {
    name: 'Pevnost',
    guild: 3,
    shipyard: false,
    specials: [['Úniková chodba', 'Escape Tunnel'], ['Cech žoldnéřů', "Freelancer's Guild"], ['Dvůr balist', 'Ballista Yard'], ['Síň Valhaly', 'Hall of Valhalla']],
    hordes: [[1, 'Jídelna', 'Mess Hall'], null],
    grail: ['Pomník vojevůdců', "Warlords' Monument"],
    dwellings: [
      ['Kasárna goblinů', 'Goblin Barracks'],
      ['Vlčí ohrada', 'Wolf Pen'],
      ['Skřetí věž', 'Orc Tower'],
      ['Pevnost zlobrů', 'Ogre Fort'],
      ['Hnízdo na útesu', 'Cliff Nest'],
      ['Jeskyně kyklopů', 'Cyclops Cave'],
      ['Doupě behemotů', 'Behemoth Lair'],
    ],
  },
  {
    name: 'Tvrz',
    guild: 3,
    shipyard: true,
    specials: [['Klec vojevůdců', 'Cage of Warlords'], ['Krvavý obelisk', 'Blood Obelisk'], ['Glyfy strachu', 'Glyphs of Fear'], null],
    hordes: [[1, 'Kapitánova ubikace', "Captain's Quarters"], null],
    grail: ['Masožravá rostlina', 'Carnivorous Plant'],
    dwellings: [
      ['Chýše gnolů', 'Gnoll Hut'],
      ['Doupě ještěrů', 'Lizard Den'],
      ['Úl vážek', 'Serpent Fly Hive'],
      ['Jáma baziliška', 'Basilisk Pit'],
      ['Doupě gorgon', 'Gorgon Lair'],
      ['Hnízdo wyvern', 'Wyvern Nest'],
      ['Jezírko hydry', 'Hydra Pond'],
    ],
  },
  {
    name: 'Soutok',
    guild: 5,
    shipyard: true,
    specials: [['Obchod s artefakty', 'Artifact Merchants'], ['Univerzita magie', 'Magic University'], null, null],
    hordes: [[1, 'Zahrada života', 'Garden of Life'], null],
    grail: ['Polární záře', 'Aurora Borealis'],
    dwellings: [
      ['Kouzelná lucerna', 'Magic Lantern'],
      ['Oltář vzduchu', 'Altar of Air'],
      ['Oltář vody', 'Altar of Water'],
      ['Oltář ohně', 'Altar of Fire'],
      ['Oltář země', 'Altar of Earth'],
      ['Oltář myšlenky', 'Altar of Thought'],
      ['Hranice', 'Pyre'],
    ],
  },
  {
    name: 'Přístav',
    guild: 4,
    shipyard: true,
    specials: [['Cech zlodějů', "Thieves' Guild"], ['Jeskyně', 'Grotto'], null, null],
    hordes: [[2, 'Hospoda', 'Pub'], [4, 'Hřadoviště', 'Roost']],
    grail: ['Polárka', 'Lodestar'],
    dwellings: [
      ['Vodopád nymf', 'Nymph Waterfall'],
      ['Chatrč', 'Shack'],
      ['Fregata', 'Frigate'],
      ['Hnízdo', 'Nest'],
      ['Věž moří', 'Tower of the Seas'],
      ['Pevnost nixů', 'Nix Fort'],
      ['Vír', 'Maelstrom'],
    ],
  },
  {
    name: 'Továrna',
    guild: 5,
    shipyard: false,
    specials: [['Obchod s artefakty', 'Artifact Merchants'], ['Banka', 'Bank'], ['Generátor many', 'Mana Generator'], null],
    hordes: [[3, 'Ohrada', 'Pen'], null],
    grail: ['Hromosvod', 'Lightning Rod'],
    dwellings: [
      ['Chýše půlčíků', 'Halfling Adobe'],
      ['Slévárna', 'Foundry'],
      ['Ranč', 'Ranch'],
      ['Manufaktura', 'Manufactory'],
      ['Katakomby', 'Catacombs'],
      ['Strážní věž', 'Watchtower'],
      ['Hadárium', 'Serpentarium'],
    ],
  },
  {
    name: 'Bulwark',
    guild: 4,
    shipyard: true,
    specials: [['Jarmark', 'Fair'], ['Sieidi run', 'Sieidi of the Runes'], ['Oltář run', 'Altar of the Runes'], null],
    hordes: [[6, 'Seníky', 'Hay Bins'], null],
    grail: ['Duchové předků', 'Spirits of the Forebears'],
    dwellings: [
      ['Uhelný důl', 'Colliery'],
      ['Mrazivý ostroh', 'Frigid Spur'],
      ['Síň odvážných', 'Hall of the Bold'],
      ['Horské velvyslanectví', 'Mountain Embassy'],
      ['Svatyně šamanů', 'Shaman Fane'],
      ['Stáje mamutů', 'Mammoth Stalls'],
      ['Mrazivý domov', 'Frosthome'],
    ],
  },
];

const HALLS: [string, string][] = [
  ['Rychta', 'Village Hall'],
  ['Radnice', 'Town Hall'],
  ['Magistrát', 'City Hall'],
  ['Kapitol', 'Capitol'],
];
const WALLS: [string, string][] = [
  ['Pevnost', 'Fort'],
  ['Citadela', 'Citadel'],
  ['Hrad', 'Castle'],
];
const SPECIAL_IDS = [17, 21, 22, 23];
const HORDE_IDS = [18, 24];

function build(faction: number, s: FactionSpec): FactionBuildings {
  const b: BuildingDef[] = [];
  for (let l = 0; l < s.guild; l++) b.push({ id: l, name: `Cech mágů ${l + 1}`, en: `Mage Guild Level ${l + 1}`, slot: 'guild', level: l + 1 });
  b.push({ id: 5, name: 'Krčma', en: 'Tavern', slot: 'tavern', level: 1 });
  if (s.shipyard) {
    b.push({ id: 6, name: 'Loděnice', en: 'Shipyard', slot: 'shipyard', level: 1 });
    b.push({ id: 20, name: 'Loď', en: 'Ship', slot: 'ship', level: 1 });
  }
  WALLS.forEach(([name, en], i) => b.push({ id: 7 + i, name, en, slot: 'walls', level: i + 1 }));
  HALLS.forEach(([name, en], i) => b.push({ id: 10 + i, name, en, slot: 'hall', level: i + 1 }));
  b.push({ id: 14, name: 'Tržiště', en: 'Marketplace', slot: 'market', level: 1 });
  b.push({ id: 15, name: 'Sklad surovin', en: 'Resource Silo', slot: 'silo', level: 1 });
  b.push({ id: 16, name: 'Kovárna', en: 'Blacksmith', slot: 'smith', level: 1 });
  s.specials.forEach((sp, i) => {
    if (sp) b.push({ id: SPECIAL_IDS[i], name: sp[0], en: sp[1], slot: `special${i + 1}` as SlotKey, level: 1 });
  });
  s.hordes.forEach((h, i) => {
    if (!h) return;
    const slot = `horde${i + 1}` as SlotKey;
    b.push({ id: HORDE_IDS[i], name: h[1], en: h[2], slot, level: 1, boosts: h[0] });
    b.push({ id: HORDE_IDS[i] + 1, name: `${h[1]} (vylepšené)`, en: `Upg. ${h[2]}`, slot, level: 2, boosts: h[0] });
  });
  b.push({ id: 26, name: s.grail[0], en: s.grail[1], slot: 'grail', level: 1 });
  s.dwellings.forEach(([name, en], i) => {
    const slot = `dwelling${i + 1}` as SlotKey;
    b.push({ id: 30 + i, name, en, slot, level: 1 });
    b.push({ id: 37 + i, name: `${name} (vylepšené)`, en: `Upg. ${en}`, slot, level: 2 });
  });
  b.sort((x, y) => x.id - y.id);
  return { faction, name: s.name, guild: s.guild, shipyard: s.shipyard, buildings: b };
}

export const FACTION_BUILDINGS: FactionBuildings[] = SPECS.map((s, i) => build(i, s));

export function factionBuildings(faction: number): FactionBuildings {
  return FACTION_BUILDINGS[faction] ?? FACTION_BUILDINGS[0];
}

export function buildingDef(faction: number, id: number): BuildingDef | undefined {
  return factionBuildings(faction).buildings.find((b) => b.id === id);
}

/** Building ids from a bitfield in the game's order. */
export function buildingsFromBits(bits: bigint): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if ((bits >> BigInt(i)) & 1n) out.push(i);
  return out;
}

export function bitsFromBuildings(ids: readonly number[]): bigint {
  let b = 0n;
  for (const id of ids) if (id >= 0 && id < 64) b |= 1n << BigInt(id);
  return b;
}

/**
 * Close the set under the game's prerequisites that matter for the view: every level of a slot implies the lower ones
 * (capitol → city hall → town hall → village hall, castle → citadel → fort, guild 3 → 2 → 1, upgraded dwelling → basic,
 * upgraded horde → horde), the village hall is always there. Unknown ids for the faction are dropped.
 */
export function normalizeBuildings(faction: number, ids: readonly number[]): number[] {
  const fb = factionBuildings(faction);
  const known = new Map(fb.buildings.map((b) => [b.id, b]));
  const set = new Set<number>([BUILDING.villageHall]);
  for (const id of ids) {
    const d = known.get(id);
    if (!d) continue;
    set.add(id);
    for (const o of fb.buildings) if (o.slot === d.slot && o.level < d.level && o.slot !== 'ship') set.add(o.id);
  }
  if (set.has(BUILDING.ship) && !set.has(BUILDING.shipyard)) set.delete(BUILDING.ship);
  return [...set].sort((a, b) => a - b);
}

/** All buildings of a faction (a fully built town; the ship is left out, it sails away). */
export function fullBuildings(faction: number): number[] {
  return factionBuildings(faction).buildings.filter((b) => b.slot !== 'ship').map((b) => b.id);
}

/**
 * Fixed default buildings of a map town without custom buildings (decision 2026-12-20, no randomness):
 * village hall, tavern, the first dwelling and the fort when the map says so.
 */
export function defaultBuildings(hasFort: boolean): number[] {
  const b: number[] = [BUILDING.villageHall, BUILDING.tavern, BUILDING.dwelling1];
  if (hasFort) b.push(BUILDING.fort);
  return b.sort((x, y) => x - y);
}

/** Minimal town: village hall only (gallery „minimum“). */
export function minimalBuildings(): number[] {
  return [BUILDING.villageHall];
}

/** The building shown in each slot: the highest level built. */
export function slotBuildings(faction: number, ids: readonly number[]): Map<SlotKey, BuildingDef> {
  const fb = factionBuildings(faction);
  const have = new Set(ids);
  const out = new Map<SlotKey, BuildingDef>();
  for (const b of fb.buildings) {
    if (!have.has(b.id)) continue;
    const cur = out.get(b.slot);
    if (!cur || b.level > cur.level) out.set(b.slot, b);
  }
  return out;
}
