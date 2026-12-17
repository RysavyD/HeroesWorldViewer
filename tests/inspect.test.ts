import { describe, expect, it } from 'vitest';
import { H3mParseError, parseH3m, parseH3mDetailed } from '../src/formats/h3m.ts';
import { blockMasks } from '../src/model/world.ts';
import {
  collectStats,
  formatObjectRows,
  formatReport,
  formatTemplateRows,
  inspectBytes,
  objectRows,
  statsMarkdown,
  summarize,
  templateAscii,
  templateRows,
  tilesAscii,
} from '../tools/inspect/lib.ts';
import { buildSodMap, gzip, sodHeroBody } from './builders.ts';

const mine = blockMasks(3, 2, { dx: -1, dy: 0 });

function sampleMap() {
  return buildSodMap({
    size: 36,
    levels: 2,
    name: 'Inspekce',
    tile: (x, y, z) => [z ? 6 : x < 18 ? 2 : 8, 0, y === 4 ? 1 : 0, 0, x === 3 ? 2 : 0, 0, x === 5 ? 1 : 0],
    templates: [
      { def: 'AVLtree1.def', cls: 155 },
      { def: 'AH00_.def', cls: 34 },
      { def: 'AVMore0.def', cls: 53, sub: 2, passable: [...mine.passable], visitable: [...mine.visitable] },
    ],
    objects: [
      { x: 5, y: 6, z: 0, template: 0 },
      { x: 10, y: 11, z: 1, template: 1, body: sodHeroBody('Gelu', 3, 7) },
      { x: 20, y: 20, z: 0, template: 0 },
      { x: 8, y: 8, z: 0, template: 2, body: (w) => w.u32(0xff) },
    ],
  });
}

/** Map whose second object is a monster with a truncated body. */
function brokenMap() {
  const ok = buildSodMap({
    size: 36,
    levels: 1,
    templates: [
      { def: 'AVLtree1.def', cls: 155 },
      { def: 'AVWmon1.def', cls: 54 },
    ],
    objects: [
      { x: 1, y: 1, z: 0, template: 0 },
      { x: 2, y: 2, z: 0, template: 1 },
    ],
  });
  return ok.subarray(0, ok.length - 8); // drop the trailing padding → monster body runs out of data
}

describe('strict parsing', () => {
  it('reports where parsing ended', () => {
    const data = sampleMap();
    const res = parseH3mDetailed(data);
    expect(res.world.objects).toHaveLength(4);
    expect(res.length - res.objectsEnd).toBe(8); // builder's padding
    expect(res.length - res.endOffset).toBe(4); // global events count (0) read from the padding
  });

  it('lenient mode stops with a note, strict mode throws with context', () => {
    const data = brokenMap();
    const world = parseH3m(data);
    expect(world.notes.some((n) => n.includes('přerušeno'))).toBe(true);
    try {
      parseH3m(data, { strict: true });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(H3mParseError);
      const e = err as H3mParseError;
      expect(e.objectIndex).toBe(1);
      expect(e.objClass).toBe(54);
      expect(e.offset).toBeGreaterThan(0);
      expect(e.message).toContain('AVWmon1.def');
    }
  });
});

describe('inspect batch', () => {
  it('reports OK / FAIL / SKIP', async () => {
    const good = await inspectBytes('a.h3m', await gzip(sampleMap()), { strict: true });
    expect(good.report).toMatchObject({ status: 'OK', version: 'SoD', size: 36, levels: 2, objects: 4, heroes: 1, trailing: 4 });
    expect(formatReport(good.report)).toMatch(/^OK +SoD +36×36×2 +objektů +4 +hrdinů +1 +a\.h3m$/);

    const bad = await inspectBytes('b.h3m', brokenMap(), { strict: true });
    expect(bad.report.status).toBe('FAIL');
    expect(bad.report.reason).toContain('class 54');

    const lenient = await inspectBytes('b.h3m', brokenMap());
    expect(lenient.report.status).toBe('OK');

    // HotA map of a revision newer than we know (T79): clear failure instead of reading garbage
    const sod = sampleMap();
    const hota = new Uint8Array(sod.length + 4);
    hota.set([0x20, 0, 0, 0, 11, 0, 0, 0]);
    hota.set(sod.subarray(4), 8);
    const newer = (await inspectBytes('c.h3m', hota)).report;
    expect(newer.status).toBe('FAIL');
    expect(newer.reason).toContain('revision 11');
    expect((await inspectBytes('d.h3c', new Uint8Array(10))).report).toMatchObject({ status: 'SKIP', kind: 'campaign' });
    expect((await inspectBytes('e.h3m', Uint8Array.of(1, 2, 3, 4, 5))).report.status).toBe('SKIP');

    const s = summarize([good.report, bad.report, (await inspectBytes('d.h3c', new Uint8Array(1))).report]);
    expect(s).toMatchObject({ ok: 1, fail: 1, skip: 1 });
  });
});

describe('inspect subcommands', () => {
  const world = parseH3m(sampleMap());

  it('objects: lists with names and filters', () => {
    const all = objectRows(world);
    expect(all).toHaveLength(4);
    expect(all[3]).toMatchObject({ x: 8, y: 8, z: 0, cls: 53, sub: 2, name: 'Mine: Ore Pit', category: 'mine', w: 3, h: 2 });
    expect(objectRows(world, { cls: 155 }).map((r) => r.index)).toEqual([0, 2]);
    expect(objectRows(world, { near: { x: 6, y: 6, z: 0, r: 2 } }).map((r) => r.index)).toEqual([0, 3]);
    expect(formatObjectRows(all)[0]).toContain('AVLtree1.def');
  });

  it('templates: ASCII masks, anchor bottom-right', () => {
    expect(templateAscii(world.objects[3].template)).toEqual(['###', '#V#']);
    expect(templateAscii(world.objects[0].template)).toEqual(['##', '##']);
    const rows = templateRows(world);
    expect(rows[0]).toMatchObject({ def: 'AVLtree1.def', count: 2 });
    expect(formatTemplateRows(rows)).toContain('    #V#');
  });

  it('templates: merges records that differ only in allowed terrains', () => {
    const w = parseH3m(
      buildSodMap({
        size: 36,
        levels: 1,
        templates: [
          { def: 'AVLtree1.def', cls: 155 },
          { def: 'avltree1.def', cls: 155 },
        ],
        objects: [
          { x: 1, y: 1, z: 0, template: 0 },
          { x: 3, y: 3, z: 0, template: 1 },
        ],
      }),
    );
    expect(templateRows(w)).toHaveLength(1);
    expect(templateRows(w)[0].count).toBe(2);
  });

  it('stats: no subtype in names of classes counted as a whole', () => {
    const w = parseH3m(
      buildSodMap({
        size: 36,
        levels: 1,
        templates: [{ def: 'AVGgobl0.def', cls: 17, sub: 4 }],
        objects: [{ x: 1, y: 1, z: 0, template: 0, body: (b) => b.u32(0xff) }],
      }),
    );
    expect(collectStats([w]).byClass[0]).toMatchObject({ key: '17', name: 'Creature Dwelling' });
  });

  it('tiles: ASCII layers', () => {
    const terrain = tilesAscii(world, 0, 'terrain');
    expect(terrain).toHaveLength(36);
    expect(terrain[0]).toBe(`  0 ${'g'.repeat(18)}${'~'.repeat(18)}`);
    expect(tilesAscii(world, 1)[0]).toBe(`  0 ${'u'.repeat(36)}`);
    expect(tilesAscii(world, 0, 'river')[4].slice(4, 8)).toBe('1111');
    expect(tilesAscii(world, 0, 'road')[0].slice(4, 8)).toBe('...2');
    expect(tilesAscii(world, 0, 'mirror')[0].slice(4, 10)).toBe('.....1');
    expect(() => tilesAscii(world, 2)).toThrow();
  });

  it('stats: counts over maps with cumulative share', () => {
    const s = collectStats([world, world]);
    expect(s.maps).toBe(2);
    expect(s.objects).toBe(8);
    expect(s.byClass[0]).toMatchObject({ key: '155', name: 'Trees', count: 4, maps: 2 });
    expect(s.byClass.find((r) => r.key === '53/2')?.name).toBe('Mine: Ore Pit');
    expect(s.byDef[0]).toMatchObject({ key: 'avltree1', count: 4 });
    const md = statsMarkdown(s);
    expect(md).toContain('| 1 | Trees (155) | tree | 4 | 2 | 50.0 % |');
    expect(md).toContain('100.0 %');
  });
});
