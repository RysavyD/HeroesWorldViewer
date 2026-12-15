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
