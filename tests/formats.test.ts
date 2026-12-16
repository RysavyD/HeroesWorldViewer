import { describe, expect, it } from 'vitest';
import { BinReader } from '../src/formats/binreader.ts';
import { firstFrame, frameToRgba, parseDef } from '../src/formats/def.ts';
import { parseH3m } from '../src/formats/h3m.ts';
import {
  findHeroArray,
  findMapHeader,
  HERO_ARMY_COUNTS_OFFSET,
  HERO_ARMY_TYPES_OFFSET,
  HERO_ID_OFFSET,
  HERO_NAME_OFFSET,
  HERO_OWNER_OFFSET,
  HERO_STRUCT_SIZE,
  parseH3Save,
} from '../src/formats/h3save.ts';
import { loadWorldFile, mergeSaveWithMap } from '../src/formats/loader.ts';
import { LodArchive } from '../src/formats/lod.ts';
import { blockMasks, templateFootprint, templateTiles, type ObjectTemplate } from '../src/model/world.ts';
import { BinWriter, buildSodMap, deflate, gzip, sodHeroBody } from './builders.ts';

describe('BinReader', () => {
  it('reads little-endian values and strings', () => {
    const r = new BinReader(new BinWriter().u16(0x1234).u32(0xdeadbeef).str('Ahoj').build());
    expect(r.u16()).toBe(0x1234);
    expect(r.u32()).toBe(0xdeadbeef);
    expect(r.str()).toBe('Ahoj');
    expect(r.remaining).toBe(0);
    expect(() => r.u8()).toThrow(RangeError);
  });
});

describe('h3m', () => {
  const map = () =>
    buildSodMap({
      size: 36,
      levels: 2,
      name: 'Testovací mapa',
      tile: (x, y, z) => [z ? 6 : (x + y) % 10, x % 20, 0, 0, y === 3 ? 1 : 0, 0, 0],
      templates: [
        { def: 'AVLtree1.def', cls: 155 },
        { def: 'AH00_.def', cls: 34 },
      ],
      objects: [
        { x: 5, y: 6, z: 0, template: 0 },
        { x: 10, y: 11, z: 1, template: 1, body: sodHeroBody('Gelu', 3, 7) },
        { x: 20, y: 20, z: 0, template: 0 },
      ],
    });

  it('parses header, tiles, templates and objects', () => {
    const w = parseH3m(map());
    expect(w.name).toBe('Testovací mapa');
    expect(w.size).toBe(36);
    expect(w.levels).toBe(2);
    expect(w.tiles[0][3 * 36 + 4]).toMatchObject({ terrain: 7, terrainFrame: 4, road: 1 });
    expect(w.tiles[1][0].terrain).toBe(6);
    expect(w.objects).toHaveLength(3);
    expect(w.objects[2]).toMatchObject({ x: 20, y: 20, z: 0 });
    expect(w.heroes).toEqual([{ name: 'Gelu', x: 9, y: 11, z: 1, owner: 3, heroType: 7 }]);
    expect(w.notes).toEqual([]);
    expect(w.players).toEqual([]); // the builder writes no playable colors
  });

  it('loads gzipped maps through the generic loader', async () => {
    const w = await loadWorldFile('test.h3m', await gzip(map()));
    expect(w.source).toBe('h3m');
    expect(w.objects).toHaveLength(3);
  });

  it('computes template footprint from masks', () => {
    const w = parseH3m(map());
    expect(templateFootprint(w.objects[0].template)).toEqual({ w: 2, h: 2 });
  });
});

describe('template masks (anchor = bottom row, bit 0x80)', () => {
  const tpl = (passable: number[], visitable: number[]): ObjectTemplate => ({
    defName: 'x.def',
    passable: Uint8Array.from(passable),
    visitable: Uint8Array.from(visitable),
    objClass: 0,
    objSubclass: 0,
    printPriority: 0,
  });
  const key = (t: ObjectTemplate) =>
    templateTiles(t).map((c) => `${c.dx},${c.dy}${c.blocked ? 'B' : ''}${c.visitable ? 'V' : ''}`);

  it('1×1 resource (real mask: block … FF 7F, visit … 00 80)', () => {
    const t = tpl([0xff, 0xff, 0xff, 0xff, 0xff, 0x7f], [0, 0, 0, 0, 0, 0x80]);
    expect(key(t)).toEqual(['0,0BV']);
    expect(templateFootprint(t)).toEqual({ w: 1, h: 1 });
  });

  it('2×2 block', () => {
    expect(key(tpl([0xff, 0xff, 0xff, 0xff, 0x3f, 0x3f], [0, 0, 0, 0, 0, 0]))).toEqual(['-1,-1B', '0,-1B', '-1,0B', '0,0B']);
  });

  it('3×2 mine with the entrance in the bottom middle (real mask: … 1F 1F, visit … 00 40)', () => {
    const t = tpl([0xff, 0xff, 0xff, 0xff, 0x1f, 0x1f], [0, 0, 0, 0, 0, 0x40]);
    expect(templateFootprint(t)).toEqual({ w: 3, h: 2 });
    expect(templateTiles(t).filter((c) => c.visitable)).toEqual([{ dx: -1, dy: 0, blocked: true, visitable: true }]);
  });

  it('5×3 town with the entrance two tiles left of the anchor (real mask: … 8F 07 07, visit … 20)', () => {
    const t = tpl([0xff, 0xff, 0xff, 0x8f, 0x07, 0x07], [0, 0, 0, 0, 0, 0x20]);
    expect(templateFootprint(t)).toEqual({ w: 5, h: 3 });
    expect(templateTiles(t).filter((c) => c.dy === -2).map((c) => c.dx)).toEqual([-3, -2, -1]);
    expect(templateTiles(t).find((c) => c.visitable)).toMatchObject({ dx: -2, dy: 0 });
  });

  it('non-contiguous mask and empty mask', () => {
    expect(key(tpl([0xff, 0xff, 0xff, 0xff, 0xff, 0x5f], [0, 0, 0, 0, 0, 0]))).toEqual(['-2,0B', '0,0B']);
    expect(key(tpl([0xff, 0xff, 0xff, 0xff, 0xff, 0xff], [0, 0, 0, 0, 0, 0]))).toEqual(['0,0']);
  });

  it('blockMasks round-trips', () => {
    const m = blockMasks(3, 2, { dx: -1, dy: 0 });
    expect([...m.passable]).toEqual([0xff, 0xff, 0xff, 0xff, 0x1f, 0x1f]);
    expect([...m.visitable]).toEqual([0, 0, 0, 0, 0, 0x40]);
  });
});

describe('LOD + DEF', () => {
  /** DEF with one 2x2 frame in format 0. */
  function tinyDef(): Uint8Array {
    const w = new BinWriter();
    w.u32(0x43).u32(2).u32(2).u32(1);
    const pal = new Uint8Array(768);
    pal.set([255, 0, 0], 10 * 3);
    w.bytes(pal);
    w.u32(0).u32(1).zeros(8).fixedStr('frame0.pcx', 13);
    const frameOffset = w.pos + 4;
    w.u32(frameOffset);
    w.u32(4).u32(0).u32(2).u32(2).u32(2).u32(2).u32(0).u32(0).bytes([10, 0, 4, 10]);
    return w.build();
  }

  it('decodes a DEF frame to RGBA with shadow handling', () => {
    const def = parseDef(tinyDef());
    const f = firstFrame(def)!;
    expect(f.name).toBe('frame0.pcx');
    expect(Array.from(f.indices)).toEqual([10, 0, 4, 10]);
    const rgba = frameToRgba(def, f);
    expect(Array.from(rgba.subarray(0, 4))).toEqual([255, 0, 0, 255]);
    expect(rgba[7]).toBe(0); // transparent
    expect(rgba[11]).toBe(128); // shadow
    expect(frameToRgba(def, f, { shadows: false })[11]).toBe(0);
  });

  it('reads compressed and plain entries from a LOD archive', async () => {
    const def = tinyDef();
    const packed = await deflate(def);
    const w = new BinWriter();
    w.u32(0x00444f4c).u32(200).u32(2).zeros(80);
    const dataStart = 92 + 2 * 32;
    w.fixedStr('TREE.DEF', 16).u32(dataStart).u32(def.length).u32(0x43).u32(packed.length);
    w.fixedStr('plain.def', 16).u32(dataStart + packed.length).u32(def.length).u32(0x43).u32(0);
    w.bytes(packed).bytes(def);
    const lod = new LodArchive('test.lod', w.build());
    expect(await lod.read('tree.def')).toEqual(def);
    expect(await lod.read('PLAIN.DEF')).toEqual(def);
    expect(await lod.read('missing.def')).toBeUndefined();
  });
});

describe('savegame heuristics', () => {
  /**
   * Fake save: magic, header at 0x2C (u32 or u16 name length), garbage, tile array (stride 7), garbage,
   * hero records laid out as verified on a real SoD save (docs/SAVEGAME_FORMAT.md).
   */
  function fakeSave(nameLen16 = false): Uint8Array {
    const size = 36;
    const w = new BinWriter();
    w.fixedStr('H3SVG', 8).zeros(0x2c - 8);
    w.u32(0x1c).u8(1).u32(size).u8(0);
    if (nameLen16) w.u16(12).fixedStr('Uložená mapa', 12).u16(0);
    else w.str('Uložená mapa').str('');
    for (let i = 0; i < 301; i++) w.u8((i * 37 + 200) & 0xff);
    // tile records as in a real save: 7 map bytes, 11 B state, u32 entry count, 4 B per entry (object index)
    for (let i = 0; i < size * size; i++) {
      w.bytes([i % 3 === 0 ? 8 : 2, i % 23, 0, 0, 0, 0, 0]).zeros(11);
      const refs = i === 1 * size + 1 ? [0] : i === 5 * size + 9 ? [2] : [];
      w.u32(refs.length);
      for (const r of refs) w.u16(r).u8(0).u8(1);
    }
    // template list: u16 name, w, h, 4 masks, u16 class, u32 subtype, u8 flat
    const tpl = (name: string, cls: number, sub = 0) => {
      w.u16(name.length).fixedStr(name, name.length).u8(1).u8(1).zeros(6);
      w.bytes([0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]).zeros(6).bytes([0, 0, 0, 0, 0, 0x80]);
      w.u16(cls).u32(sub).u8(0);
    };
    w.u32(3);
    tpl('AVLtree1.def', 155);
    tpl('AVTgold0.def', 79, 6);
    tpl('AVCramp0.def', 98, 1);
    // objects: x, y, z, u16 template; #1 (gold) is on no tile = picked up
    w.u32(3);
    for (const [x, y, t] of [[1, 1, 0], [4, 4, 1], [9, 5, 2]]) w.u8(x).u8(y).u8(0).u16(t);
    for (let i = 0; i < 97; i++) w.u8(0xee);
    const names = ['Orrin', 'Valeska', 'Edric', 'Sylvia', 'Lord Haart', 'Sorsha', 'Christian', 'Tyris', 'Rion'];
    for (let h = 0; h < names.length; h++) {
      const s = new BinWriter();
      const onMap = h !== 2;
      s.u16(onMap ? 3 + h : 0xffff).u16(onMap ? 7 : 0xffff).u16(onMap ? h % 2 : 0xffff);
      s.zeros(HERO_OWNER_OFFSET - s.pos).u8(h % 8);
      s.zeros(HERO_ID_OFFSET - s.pos).u8(h).u8(h % 2);
      s.zeros(HERO_ARMY_TYPES_OFFSET - s.pos);
      for (let slot = 0; slot < 7; slot++) s.u32(slot === 0 ? 14 : slot === 3 ? 19 : 0xffffffff);
      s.zeros(HERO_ARMY_COUNTS_OFFSET - s.pos);
      for (let slot = 0; slot < 7; slot++) s.u32(slot === 0 ? 20 : slot === 3 ? 12 : 0);
      s.zeros(HERO_NAME_OFFSET - s.pos).fixedStr(names[h], 13);
      s.zeros(HERO_STRUCT_SIZE - s.pos);
      w.bytes(s.build());
    }
    w.zeros(64);
    return w.build();
  }

  it('reads the map header with a u16 name length (as in real saves)', () => {
    expect(findMapHeader(fakeSave(true))).toMatchObject({ offset: 0x2c, size: 36, levels: 1, name: 'Uložená mapa' });
  });

  it('reads hero class and army', () => {
    const valeska = findHeroArray(fakeSave(), 36)!.heroes[1];
    expect(valeska.heroClass).toBe(1);
    expect(valeska.army).toEqual([
      { slot: 0, creature: 14, count: 20 },
      { slot: 3, creature: 19, count: 12 },
    ]);
  });

  it('finds header, tiles and heroes', () => {
    const data = fakeSave();
    expect(findMapHeader(data)).toMatchObject({ size: 36, levels: 1, name: 'Uložená mapa' });
    const heroes = findHeroArray(data, 36)!;
    expect(heroes.heroes.map((h) => h.name)).toEqual(['Orrin', 'Valeska', 'Sylvia', 'Lord Haart', 'Sorsha', 'Christian', 'Tyris', 'Rion']);
    expect(heroes.heroes[1]).toMatchObject({ x: 4, y: 7, z: 1, owner: 1 });

    const { world, scan } = parseH3Save(data);
    expect(scan.objects).toBe(2);
    expect(world.tiles[0][3].terrain).toBe(8);
    expect(world.tiles[0][1].terrainFrame).toBe(1);
    // picked-up gold is left out, the town keeps its resolved type
    expect(world.objects.map((o) => [o.x, o.y, o.template.defName, o.template.objClass, o.template.objSubclass])).toEqual([
      [1, 1, 'AVLtree1.def', 155, 0],
      [9, 5, 'AVCramp0.def', 98, 1],
    ]);
    expect(world.notes.some((n) => n.includes('1 sebraných'))).toBe(true);
  });

  it('loads a gzipped save via the loader and merges objects from the map', async () => {
    const save = await loadWorldFile('test.GM1', await gzip(fakeSave()));
    expect(save.source).toBe('h3save');
    const map = parseH3m(
      buildSodMap({ size: 36, levels: 1, templates: [{ def: 'AVLtree1.def', cls: 155 }], objects: [{ x: 1, y: 1, z: 0, template: 0 }] }),
    );
    const merged = mergeSaveWithMap(save, map);
    expect(merged.objects).toHaveLength(2); // objects from the save win over the map's
    expect(merged.heroes.length).toBe(8);
    expect(merged.tiles[0][3].terrain).toBe(8); // terrain from the save wins
  });
});
