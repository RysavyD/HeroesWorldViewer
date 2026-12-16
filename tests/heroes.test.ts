import { describe, expect, it } from 'vitest';
import { defaultHeroIndex, heroClassOfType, heroGroups, heroLabel, heroMapDef } from '../src/model/heroes.ts';
import type { Hero, PlayerInfo } from '../src/model/world.ts';

describe('hero type → class → map sprite', () => {
  it('maps the 8-per-class blocks, Conflux and campaign heroes', () => {
    expect(heroClassOfType(0)).toBe(0); // Orrin, Knight
    expect(heroClassOfType(16)).toBe(2); // first Ranger
    expect(heroClassOfType(127)).toBe(15); // last Witch
    expect(heroClassOfType(128)).toBe(16); // Pasis, Planeswalker
    expect(heroClassOfType(143)).toBe(17); // Grindan, Elementalist
    expect(heroClassOfType(149)).toBe(12); // Kilgor, Barbarian
    expect(heroClassOfType(0xff)).toBeUndefined(); // random hero in h3m
    expect(heroClassOfType(undefined)).toBeUndefined();
  });

  it('names the DEF and falls back to the knight', () => {
    expect(heroMapDef(2)).toBe('ah02_');
    expect(heroMapDef(15)).toBe('ah15_');
    expect(heroMapDef(16)).toBe('ah00_');
    expect(heroMapDef(undefined)).toBe('ah00_');
  });
});

describe('hero selection (T21)', () => {
  const hero = (name: string, owner: number, heroType: number, z = 0): Hero => ({ name, x: heroType, y: 1, z, owner, heroType });
  // like save-2: several players, green (3) on turn with Ivor selected
  const heroes = [hero('Valeska', 4, 1), hero('Sir Mullich', 2, 144), hero('Kyrre', 3, 23), hero('Ivor', 3, 21, 1), hero('Thant', 255, 9)];
  const players: PlayerInfo[] = [
    { color: 2, human: false },
    { color: 3, human: true, selectedHero: 21 },
    { color: 4, human: false },
  ];

  it('defaults to the hero selected by the player on turn', () => {
    expect(defaultHeroIndex({ heroes, players, currentPlayer: 3 })).toBe(3);
  });

  it('falls back to the first hero of the player on turn, a human player, then the first hero', () => {
    const noSel = players.map((p) => ({ ...p, selectedHero: undefined }));
    expect(defaultHeroIndex({ heroes, players: noSel, currentPlayer: 3 })).toBe(2);
    expect(defaultHeroIndex({ heroes, players: noSel })).toBe(2); // map: first hero of a human-playable color
    expect(defaultHeroIndex({ heroes })).toBe(0);
    expect(defaultHeroIndex({ heroes: [] })).toBe(-1);
  });

  it('groups by owner, player on turn first, no owner last', () => {
    const groups = heroGroups({ heroes, players, currentPlayer: 3 });
    expect(groups.map((g) => [g.owner, g.heroes])).toEqual([
      [3, [2, 3]],
      [2, [1]],
      [4, [0]],
      [255, [4]],
    ]);
    expect(groups[0]).toMatchObject({ current: true, human: true });
  });

  it('labels with class, position and level', () => {
    expect(heroLabel({ ...heroes[3], heroClass: 2 }, true)).toBe('Ivor — Hraničář [21, 1, podzemí] ◄ vybraný ve hře');
    expect(heroLabel(heroes[1])).toBe('Sir Mullich — Rytíř [144, 1]'); // class from the hero type
    expect(heroLabel({ name: 'Corkes', x: 1, y: 2, z: 0, owner: 0, heroClass: 18 })).toBe('Corkes — třída 18 [1, 2]');
  });
});
