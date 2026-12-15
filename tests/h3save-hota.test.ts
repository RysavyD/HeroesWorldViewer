import { describe, expect, it } from 'vitest';
import { HERO_LAYOUTS, findHeroArray, findMapHeader, parseH3Save, type HeroLayout } from '../src/formats/h3save.ts';
import { loadWorldFile } from '../src/formats/loader.ts';
import { inspectBytes } from '../tools/inspect/lib.ts';
import { BinWriter, gzip } from './builders.ts';

interface FakeHero {
  name: string;
  pos?: [number, number, number];
  owner?: number;
  heroClass?: number;
  army?: [creature: number, count: number][];
}

function heroRecord(L: HeroLayout, id: number, h: FakeHero): Uint8Array {
  const s = new BinWriter();
  const [x, y, z] = h.pos ?? [0xffff, 0xffff, 0xffff];
  s.u16(x).u16(y).u16(z);
  s.zeros(L.owner - s.pos).u8(h.owner ?? 0xff);
  s.zeros(L.id - s.pos).u8(id).u8(h.heroClass ?? 0);
  s.zeros(L.armyTypes - s.pos);
  for (let slot = 0; slot < 7; slot++) s.u32(h.army?.[slot]?.[0] ?? 0xffffffff);
  s.zeros(L.armyCounts - s.pos);
  for (let slot = 0; slot < 7; slot++) s.u32(h.army?.[slot]?.[1] ?? 0);
  s.zeros(L.name - s.pos).fixedStr(h.name, 13);
  s.zeros(L.size - s.pos);
  return s.build();
}

const HEROES: FakeHero[] = [
  { name: 'Orrin' },
  { name: 'Valeska', pos: [43, 102, 0], owner: 4, army: [[2, 87]] },
  { name: 'Edric' },
  { name: 'Sir Mullich', pos: [128, 90, 0], owner: 2 },
  { name: 'Thant', pos: [124, 56, 0], owner: 0xff }, // unowned, stale position
  { name: 'Ivor', pos: [57, 102, 0], owner: 3, heroClass: 2, army: [[15, 84], [19, 25], [153, 3], [19, 26]] },
  { name: 'Lord Haart' },
  { name: 'Sorsha' },
  { name: 'Christian' },
  { name: 'Corkes', heroClass: 18 },
];

/** HotA-like save: version 0x1C at 0x40, `1f 00 00 01` at 0x56, size at 0x5A, u16 name; hero records 0x488 B. */
function fakeHotaSave(): Uint8Array {
  const w = new BinWriter();
  w.fixedStr('H3SVG', 8).u32(0x2c).u32(0x0a).u32(1).u32(8).zeros(0x40 - 24);
  w.u32(0x1c).zeros(0x50 - 0x44).u32(0xd7).u16(0);
  w.bytes([0x1f, 0, 0, 0x01]).u32(144).u8(0).u16(14).fixedStr('Vikingská mapa', 14).u16(0);
  for (let i = 0; i < 777; i++) w.u8((i * 53 + 11) & 0xff);
  HEROES.forEach((h, id) => w.bytes(heroRecord(HERO_LAYOUTS.HotA, id, h)));
  w.zeros(128);
  return w.build();
}

describe('HotA savegame', () => {
  it('finds the map header without a version before the size', () => {
    expect(findMapHeader(fakeHotaSave())).toMatchObject({ offset: 0x5a, size: 144, levels: 1, name: 'Vikingská mapa' });
  });

  it('reads hero records in the HotA layout (0x488 B, +6 shift)', () => {
    const res = findHeroArray(fakeHotaSave(), 144)!;
    expect(res.layout.game).toBe('HotA');
    expect(res.records).toBe(HEROES.length);
    expect(res.unowned).toBe(1);
    expect(res.heroes.map((h) => h.name)).toEqual(['Valeska', 'Sir Mullich', 'Ivor']);
    expect(res.heroes[2]).toMatchObject({
      x: 57,
      y: 102,
      z: 0,
      owner: 3,
      heroClass: 2,
      heroType: 5,
      army: [
        { slot: 0, creature: 15, count: 84 },
        { slot: 1, creature: 19, count: 25 },
        { slot: 2, creature: 153, count: 3 },
        { slot: 3, creature: 19, count: 26 },
      ],
    });
  });

  it('does not take a HotA save for SoD (and vice versa)', () => {
    expect(findHeroArray(fakeHotaSave(), 144, [HERO_LAYOUTS.SoD])).toBeUndefined();
    const sod = new BinWriter().fixedStr('H3SVG', 8).zeros(500);
    HEROES.forEach((h, id) => sod.bytes(heroRecord(HERO_LAYOUTS.SoD, id, h)));
    expect(findHeroArray(sod.build(), 144)!.layout.game).toBe('SoD');
  });

  it('loads through the loader and inspect reports the layout', async () => {
    const raw = await gzip(fakeHotaSave());
    const world = await loadWorldFile('hota.GM1', raw);
    expect(world).toMatchObject({ source: 'h3save', name: 'Vikingská mapa', size: 144, levels: 1 });
    expect(world.heroes).toHaveLength(3);
    expect(world.notes.some((n) => n.includes('HotA, záznam 0x488 B') && n.includes('bez vlastníka'))).toBe(true);
    const { report } = await inspectBytes('hota.GM1', raw);
    expect(report).toMatchObject({ status: 'OK', kind: 'save', version: 'HotA', heroes: 3 });
    expect(parseH3Save(fakeHotaSave()).scan.heroLayout).toBe('HotA');
  });
});
