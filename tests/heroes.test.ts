import { describe, expect, it } from 'vitest';
import { heroClassOfType, heroMapDef } from '../src/model/heroes.ts';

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
