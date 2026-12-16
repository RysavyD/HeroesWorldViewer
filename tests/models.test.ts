import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ModelCache } from '../src/render/models/cache.ts';
import { createRng, hashString, mixSeed, seedOf } from '../src/render/models/rng.ts';
import { boulder, mountain, outcrop } from '../src/render/models/rocks.ts';
import { broadleaf, conifer, swamp } from '../src/render/models/trees.ts';
import { deadTree, flowers, log, mandrake, mound, mushrooms, shrub, stump } from '../src/render/models/vegetation.ts';
import { campfire, chest, flotsam, pile, RESOURCE_KINDS } from '../src/render/models/resources.ts';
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
    // terrains: none, sand, snow, swamp, subterranean, lava (variants per terrain must keep the contract too)
    for (const detail of ['high', 'low'] as const) for (const terrain of [undefined, 1, 3, 4, 6, 7]) {
      it(`${detail}, terrain ${terrain ?? '-'}: deterministic, fits footprint and height, within triangle budget`, () => {
        const a = gen.build(params, createRng(123), { detail, terrain });
        const b = gen.build(params, createRng(123), { detail, terrain });
        expect(a.parts.map((p) => p.material)).toEqual(b.parts.map((p) => p.material));
        for (const p of a.parts) expect(p.geometry.getAttribute('normal'), 'normals').toBeTruthy();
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
checkGenerator(outcrop);
checkGenerator(outcrop, { w: 3, h: 2, height: 0.7 });
checkGenerator(outcrop, { w: 1, h: 1, height: 0.6 });
checkGenerator(mountain);
checkGenerator(mountain, { w: 2, h: 1.5, height: 2.6 });
checkGenerator(broadleaf);
checkGenerator(broadleaf, { w: 0.9, h: 0.9, height: 1.1 });
checkGenerator(conifer);
checkGenerator(conifer, { w: 0.7, h: 0.7, height: 2.8 });
checkGenerator(swamp);
for (const g of [shrub, deadTree, stump, flowers, mushrooms, mandrake, mound, log]) checkGenerator(g);
checkGenerator(deadTree, { w: 0.7, h: 0.7, height: 1.2 });
checkGenerator(mound, { w: 1, h: 1, height: 0.3 });
for (let kind = -1; kind < RESOURCE_KINDS.length; kind++) checkGenerator(pile, { ...pile.defaults, kind });
for (const g of [chest, flotsam, campfire]) checkGenerator(g);

describe('resource.pile', () => {
  it('each type has its own look (materials), the random one picks a type per seed', () => {
    const looks = RESOURCE_KINDS.map((_, kind) => pile.build({ ...pile.defaults, kind }, createRng(5), { detail: 'high' }).parts.map((p) => p.material).join('+'));
    expect(new Set(looks).size).toBe(RESOURCE_KINDS.length);
    const random = new Set<string>();
    for (let seed = 0; seed < 40; seed++) random.add(pile.build(pile.defaults, createRng(seed), { detail: 'low' }).parts.map((p) => p.material).join('+'));
    expect(random.size).toBeGreaterThanOrEqual(5);
  });
});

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

