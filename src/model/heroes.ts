import type { Hero, World } from './world.ts';

/**
 * Hero type → hero class → adventure-map sprite (`AH00_` … `AH15_`), facts as in VCMI `config/heroes/*.json`.
 * Classes: 0 Knight, 1 Cleric, 2 Ranger, 3 Druid, 4 Alchemist, 5 Wizard, 6 Demoniac, 7 Heretic,
 * 8 Death Knight, 9 Necromancer, 10 Overlord, 11 Warlock, 12 Barbarian, 13 Battle Mage, 14 Beastmaster,
 * 15 Witch, 16 Planeswalker, 17 Elementalist.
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

/** Class of a hero type (0–155), undefined for a random hero (0xff) or an unknown id (HotA adds more). */
export function heroClassOfType(heroType: number | undefined): number | undefined {
  if (heroType === undefined || heroType < 0) return undefined;
  if (heroType < 128) return Math.floor(heroType / 8); // 8 heroes per class, in class order
  if (heroType < 144) return heroType < 136 ? 16 : 17; // Conflux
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

/** Czech class names as in the Czech HoMM3; HotA classes 18+ are shown by number until verified. */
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
  const cls = heroClassName(h.heroClass ?? heroClassOfType(h.heroType));
  return `${h.name}${cls ? ` — ${cls}` : ''} [${h.x}, ${h.y}${h.z ? ', podzemí' : ''}]${selectedInGame ? ' ◄ vybraný ve hře' : ''}`;
}
