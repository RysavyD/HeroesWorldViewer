import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ModelCache } from '../src/render/models/cache.ts';
import { createRng, hashString, mixSeed, seedOf } from '../src/render/models/rng.ts';
import { boulder } from '../src/render/models/rocks.ts';
import { TRIANGLE_BUDGET, triangleCount, type ModelGenerator, type ModelParts } from '../src/render/models/types.ts';

function positions(m: ModelParts): number[] {
  return m.parts.flatMap((p) => Array.from(p.geometry.getAttribute('position').array as Float32Array));
}

function bounds(m: ModelParts): Box3 {
  const box = new Box3();
  for (const p of m.parts) {
    p.geometry.computeBoundingBox();
    box.union(p.geometry.boundingBox!);
  }
  return box;
}

describe('rng', () => {
  it('is deterministic and in range', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 100 }, () => a.next());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b.next()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(xs).size).toBe(100);
    const r = createRng(1);
    for (let i = 0; i < 100; i++) {
      const n = r.int(5);
      expect(Number.isInteger(n) && n >= 0 && n < 5).toBe(true);
    }
  });

  it('forks independently of later draws', () => {
    const a = createRng(7);
    const fa = a.fork('trunk').next();
    const b = createRng(7);
    b.next();
    b.next();
    expect(b.fork('trunk').next()).toBe(fa);
    expect(createRng(7).fork('crown').next()).not.toBe(fa);
  });

  it('object seeds differ by position and class', () => {
    const s = seedOf(10, 20, 0, 135, 0);
    expect(seedOf(10, 20, 0, 135, 0)).toBe(s);
    expect(seedOf(11, 20, 0, 135, 0)).not.toBe(s);
    expect(seedOf(10, 20, 1, 135, 0)).not.toBe(s);
    expect(seedOf(10, 20, 0, 137, 0)).not.toBe(s);
    expect(mixSeed(1, 2)).not.toBe(mixSeed(2, 1));
    expect(hashString('rock.boulder')).toBe(hashString('rock.boulder'));
  });
});

/** Contract every generator must satisfy (reused by T36+ generators). */
function checkGenerator<P extends object>(gen: ModelGenerator<P>, params: P = gen.defaults): void {
  describe(`generator ${gen.id}`, () => {
    for (const detail of ['high', 'low'] as const) {
      it(`${detail}: deterministic, fits footprint and height, within triangle budget`, () => {
        const a = gen.build(params, createRng(123), { detail });
        const b = gen.build(params, createRng(123), { detail });
        expect(positions(a)).toEqual(positions(b));
        const { footprint, height } = gen.meta(params);
        const box = bounds(a);
        const eps = 1e-6;
        expect(box.min.x).toBeGreaterThanOrEqual(-footprint.w / 2 - eps);
        expect(box.max.x).toBeLessThanOrEqual(footprint.w / 2 + eps);
        expect(box.min.z).toBeGreaterThanOrEqual(-footprint.h / 2 - eps);
        expect(box.max.z).toBeLessThanOrEqual(footprint.h / 2 + eps);
        expect(box.min.y).toBeGreaterThanOrEqual(-eps);
        expect(box.max.y).toBeLessThanOrEqual(height + eps);
        expect(box.max.y).toBeGreaterThan(height * 0.5); // uses its height
        const tris = triangleCount(a);
        expect(tris).toBeGreaterThan(0);
        expect(tris).toBeLessThanOrEqual(TRIANGLE_BUDGET[gen.category][detail]);
      });
    }
    it('different seeds give different shapes', () => {
      const a = gen.build(params, createRng(1), { detail: 'low' });
      const b = gen.build(params, createRng(2), { detail: 'low' });
      expect(positions(a)).not.toEqual(positions(b));
    });
  });
}

checkGenerator(boulder);
checkGenerator(boulder, { w: 2, h: 1, height: 1.2 });

describe('ModelCache', () => {
  it('shares geometry per variant and builds each variant once', () => {
    const cache = new ModelCache();
    const ctx = { detail: 'low' as const };
    const a = cache.get(boulder, boulder.defaults, 3, ctx);
    expect(cache.get(boulder, boulder.defaults, 3, ctx)).toBe(a);
    expect(cache.get(boulder, boulder.defaults, 3 + 8, ctx)).toBe(a); // modulo variants
    expect(cache.get(boulder, boulder.defaults, 4, ctx)).not.toBe(a);
    expect(cache.get(boulder, boulder.defaults, 3, { detail: 'high' })).not.toBe(a);
    expect(cache.get(boulder, { ...boulder.defaults, height: 1 }, 3, ctx)).not.toBe(a);
    for (let v = 0; v < 100; v++) cache.get(boulder, boulder.defaults, v, ctx);
    expect(cache.size).toBe(8 + 1 + 1);
    cache.dispose();
    expect(cache.size).toBe(0);
  });
});

describe('placeholderPieces (T26)', () => {
  it('forest: one piece per blocked tile, inside the footprint; building: one block over the footprint', async () => {
    const { placeholderPieces } = await import('../src/render/scene/layers3d.ts');
    const { blockMasks } = await import('../src/model/world.ts');
    const tpl = (w: number, h: number) => ({ defName: 'x.def', ...blockMasks(w, h), objClass: 135, objSubclass: 0, printPriority: 0 });
    const forest = placeholderPieces({ x: 10, y: 20, z: 0, template: tpl(3, 2) }, { height: 2, perTile: true });
    expect(forest).toHaveLength(6);
    for (const p of forest) {
      expect(p.x).toBeGreaterThan(8);
      expect(p.x).toBeLessThan(11);
      expect(p.z).toBeGreaterThan(19);
      expect(p.z).toBeLessThan(21);
    }
    expect(placeholderPieces({ x: 10, y: 20, z: 0, template: tpl(3, 2) }, { height: 2, perTile: true })).toEqual(forest);
    const [block] = placeholderPieces({ x: 10, y: 20, z: 0, template: tpl(5, 3) }, { height: 3 });
    expect(block.x).toBeCloseTo(8.5); // columns 6..10 → centre 8.5
    expect(block.z).toBeCloseTo(19.5); // rows 18..20 → centre 19.5
    expect(block.h).toBe(3);
  });
});
