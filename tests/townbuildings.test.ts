import { describe, expect, it } from 'vitest';
import { h3mBuildings } from '../src/formats/h3m.ts';
import {
  FACTION_BUILDINGS,
  bitsFromBuildings,
  buildingDef,
  buildingsFromBits,
  defaultBuildings,
  fullBuildings,
  normalizeBuildings,
  slotBuildings,
} from '../src/model/townbuildings.ts';
import { townFromBuildings } from '../src/model/world.ts';

describe('town buildings catalog (T107)', () => {
  it('has 12 factions, each with halls, walls, 7 dwellings and their upgrades, a grail', () => {
    expect(FACTION_BUILDINGS).toHaveLength(12);
    for (const f of FACTION_BUILDINGS) {
      const ids = f.buildings.map((b) => b.id);
      for (const id of [5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 26]) expect(ids).toContain(id);
      for (let l = 0; l < 7; l++) expect(ids).toEqual(expect.arrayContaining([30 + l, 37 + l]));
      expect(ids.filter((id) => id <= 4)).toHaveLength(f.guild);
      expect(ids.includes(6)).toBe(f.shipyard);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('knows the Rampart specials and hordes (VCMI order)', () => {
    expect(buildingDef(1, 17)?.name).toBe('Mystický rybník');
    expect(buildingDef(1, 21)?.name).toBe('Fontána štěstí');
    expect(buildingDef(1, 22)?.name).toBe('Pokladnice');
    expect(buildingDef(1, 18)).toMatchObject({ name: 'Cech horníků', boosts: 2 });
    expect(buildingDef(1, 24)).toMatchObject({ name: 'Sazenice dendroidů', boosts: 5 });
    expect(buildingDef(1, 26)?.name).toBe('Strážný duch');
    expect(buildingDef(1, 6)).toBeUndefined();
    expect(buildingDef(3, 17)).toBeUndefined(); // inferno has no special 1
  });

  it('bitfield ↔ list', () => {
    const ids = [0, 5, 10, 30, 43];
    expect(buildingsFromBits(bitsFromBuildings(ids))).toEqual(ids);
    expect(townFromBuildings(bitsFromBuildings(ids), 1).buildings).toEqual(ids);
  });

  it('normalizes: higher levels imply lower ones, unknown ids dropped, village hall always', () => {
    expect(normalizeBuildings(1, [13, 9, 2, 39, 6])).toEqual([0, 1, 2, 7, 8, 9, 10, 11, 12, 13, 32, 39]);
    expect(normalizeBuildings(0, [])).toEqual([10]);
    expect(normalizeBuildings(0, [20])).toEqual([10]); // ship without shipyard
  });

  it('slots show the highest level', () => {
    const s = slotBuildings(1, normalizeBuildings(1, [12, 37, 19, 3]));
    expect(s.get('hall')?.id).toBe(12);
    expect(s.get('dwelling1')?.id).toBe(37);
    expect(s.get('horde1')?.id).toBe(19);
    expect(s.get('guild')?.level).toBe(4);
    expect(s.has('walls')).toBe(false);
  });

  it('default and full towns', () => {
    expect(defaultBuildings(true)).toEqual([5, 7, 10, 30]);
    expect(defaultBuildings(false)).toEqual([5, 10, 30]);
    expect(fullBuildings(1)).not.toContain(20);
    expect(fullBuildings(1)).toContain(43);
  });
});

describe('map building bits → game ids (T108)', () => {
  const bits = (...b: number[]) => b.reduce((a, x) => a | (1n << BigInt(x)), 0n);
  it('maps the common buildings', () => {
    const ids = buildingsFromBits(h3mBuildings(bits(0, 3, 6, 7, 8, 9, 11, 16, 17, 22, 23, 40), 0));
    expect(ids).toEqual([0, 5, 6, 7, 10, 11, 14, 15, 16, 26, 30, 36, 37, 43].filter((id) => id !== 36));
  });
  it('maps specials and hordes by faction', () => {
    // castle: 18 lighthouse → 17, 19 brotherhood → 22, 20 stables → 21; horde of level 3 (bit 30) → 18
    expect(buildingsFromBits(h3mBuildings(bits(18, 19, 20, 30), 0))).toEqual([10, 17, 18, 21, 22]);
    // rampart: hordes of levels 2 and 5, upgraded dwelling 2 → upgraded horde
    expect(buildingsFromBits(h3mBuildings(bits(27, 36, 26), 1))).toEqual([10, 18, 19, 24, 38]);
    // tower: artifact merchants (bit 10) → 17, wall of knowledge (19) → 23
    expect(buildingsFromBits(h3mBuildings(bits(10, 19), 2))).toEqual([10, 17, 23]);
    // a horde the faction does not have is dropped
    expect(buildingsFromBits(h3mBuildings(bits(36), 0))).toEqual([10]);
  });
});
