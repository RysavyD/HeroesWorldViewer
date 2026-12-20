import type { Hero, World } from './world.ts';

/** HoMM2 hero classes = races (knight, barbarian, sorceress, warlock, wizard, necromancer), as in the Czech HoMM2 wording. */
export const H2_CLASS_NAMES = ['Rytíř', 'Barbar', 'Čarodějka', 'Černokněžník', 'Kouzelník', 'Nekromant'];

/**
 * Hero type → hero class → adventure-map sprite (`AH00_` … `AH15_`), facts as in VCMI `config/heroes/*.json`.
 * Classes: 0 Knight, 1 Cleric, 2 Ranger, 3 Druid, 4 Alchemist, 5 Wizard, 6 Demoniac, 7 Heretic,
 * 8 Death Knight, 9 Necromancer, 10 Overlord, 11 Warlock, 12 Barbarian, 13 Battle Mage, 14 Beastmaster,
 * 15 Witch, 16 Planeswalker, 17 Elementalist; HotA 18 Captain, 19 Navigator, 20 Mercenary, 21 Artificer,
 * 22 Chieftain, 23 Elder.
 */

/** Campaign heroes 144–155 (Sir Mullich … Xeron) have their own class. */
const SPECIAL_CLASSES: Record<number, number> = {
  144: 0, // Sir Mullich
  145: 15, // Adrienne
  146: 0, // Catherine
  147: 5, // Dracon
  148: 2, // Gelu
  149: 12, // Kilgor
  150: 8, // Lord Haart (death knight)
  151: 10, // Mutare
  152: 0, // Roland
  153: 10, // Mutare Drake
  154: 12, // Boragus
  155: 6, // Xeron
};

/**
 * HotA heroes 156–214 (T81): class of each, read from the hero records of a HotA 1.7 save (`save-2`, records carry the
 * class). 18–19 Cove (captain, navigator), 20–21 Factory (mercenary, artificer), 22–23 Bulwark (chieftain, elder);
 * 175–178 are HotA campaign heroes with SoD classes.
 */
// prettier-ignore
const HOTA_CLASSES = [
  18, 18, 18, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 19, 19, 19, // 156 Corkes … 171 Dargem
  18, 18, 18, 0, 15, 8, 2, // 172 Bidley, Tark, Elmore, 175 Beatrice, Kinkeria, Ranloo, 178 Giselle
  20, 20, 20, 20, 20, 20, 20, 20, 21, 21, 21, 21, 21, 21, 21, 21, 21, 20, 20, // 179 Henrietta … 197 Murdoch
  22, 22, 22, 22, 22, 22, 22, 22, 23, 23, 23, 23, 23, 23, 23, 23, 23, // 198 Dhuin … 214 Haugir
];

/** Class of a hero type (0–214), undefined for a random hero (0xff) or an unknown id. */
export function heroClassOfType(heroType: number | undefined): number | undefined {
  if (heroType === undefined || heroType < 0) return undefined;
  if (heroType < 128) return Math.floor(heroType / 8); // 8 heroes per class, in class order
  if (heroType < 144) return heroType < 136 ? 16 : 17; // Conflux
  if (heroType >= 156) return HOTA_CLASSES[heroType - 156];
  return SPECIAL_CLASSES[heroType];
}

/**
 * DEF of the hero on horseback for a class. Conflux classes have no own map sprite in SoD
 * (`AH16_`/`AH17_` are not in H3sprite.lod), like an unknown class they fall back to the knight `AH00_`.
 */
export function heroMapDef(heroClass: number | undefined): string {
  if (heroClass === undefined || heroClass < 0 || heroClass > 15) return 'ah00_';
  return `ah${String(heroClass).padStart(2, '0')}_`;
}

/** Czech class names as in the Czech HoMM3; HotA 18–23 are working names until checked in the Czech HotA (T82). */
export const HERO_CLASS_NAMES = [
  'Rytíř',
  'Klerik',
  'Hraničář',
  'Druid',
  'Alchymista',
  'Čaroděj',
  'Démoniak',
  'Kacíř',
  'Rytíř smrti',
  'Nekromant',
  'Vládce',
  'Černokněžník',
  'Barbar',
  'Bitevní mág',
  'Pán šelem',
  'Čarodějnice',
  'Planeswalker',
  'Elementalista',
  // HotA: Cove, Factory, Bulwark (VCMI hota mod: captain, navigator, mercenary, artificer, chieftain, elder)
  'Kapitán',
  'Navigátor',
  'Žoldnéř',
  'Artificer',
  'Náčelník',
  'Stařešina',
];

export function heroClassName(heroClass: number | undefined): string | undefined {
  if (heroClass === undefined) return undefined;
  return HERO_CLASS_NAMES[heroClass] ?? `třída ${heroClass}`;
}

/**
 * Hero to look from when a world is loaded: the hero selected by the player on turn (savegame), else that
 * player's first hero on the map, else the first hero of a human player, else the first hero; −1 = none.
 */
export function defaultHeroIndex(world: Pick<World, 'heroes' | 'players' | 'currentPlayer'>): number {
  const { heroes, players, currentPlayer } = world;
  if (!heroes.length) return -1;
  const turn = players?.find((p) => p.color === currentPlayer);
  if (turn?.selectedHero !== undefined) {
    const i = heroes.findIndex((h) => h.heroType === turn.selectedHero && h.owner === turn.color);
    if (i >= 0) return i;
  }
  if (currentPlayer !== undefined) {
    const i = heroes.findIndex((h) => h.owner === currentPlayer);
    if (i >= 0) return i;
  }
  const humans = new Set(players?.filter((p) => p.human).map((p) => p.color));
  const i = heroes.findIndex((h) => humans.has(h.owner));
  return i >= 0 ? i : 0;
}

export interface HeroGroup {
  /** Player color 0..7, 255 = no owner. */
  owner: number;
  current: boolean;
  human: boolean;
  /** Indexes into `world.heroes`. */
  heroes: number[];
}

/** Heroes grouped by owner: the player on turn first, then by color, heroes without an owner last. */
export function heroGroups(world: Pick<World, 'heroes' | 'players' | 'currentPlayer'>): HeroGroup[] {
  const byOwner = new Map<number, number[]>();
  world.heroes.forEach((h, i) => {
    const owner = h.owner >= 0 && h.owner < 8 ? h.owner : 255;
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), i]);
  });
  const rank = (o: number) => (o === world.currentPlayer ? -1 : o);
  return [...byOwner.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([owner, heroes]) => ({
      owner,
      current: owner === world.currentPlayer,
      human: !!world.players?.find((p) => p.color === owner)?.human,
      heroes,
    }));
}

/** Option text: name, class, position and level ("Ivor — Hraničář [57, 102]"). */
export function heroLabel(h: Hero, selectedInGame = false): string {
  const cls = h.h2Race !== undefined ? H2_CLASS_NAMES[h.h2Race] : heroClassName(h.heroClass ?? heroClassOfType(h.heroType));
  return `${h.name}${cls ? ` — ${cls}` : ''} [${h.x}, ${h.y}${h.z ? ', podzemí' : ''}]${selectedInGame ? ' ◄ vybraný ve hře' : ''}`;
}
