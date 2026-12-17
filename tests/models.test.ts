import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ModelCache } from '../src/render/models/cache.ts';
import { createRng, hashString, mixSeed, seedOf } from '../src/render/models/rng.ts';
import { boulder, mountain, outcrop } from '../src/render/models/rocks.ts';
import { broadleaf, conifer, swamp } from '../src/render/models/trees.ts';
import { deadTree, flowers, log, mandrake, mound, mushrooms, shrub, stump } from '../src/render/models/vegetation.ts';
import { campfire, chest, flotsam, pile, RESOURCE_KINDS } from '../src/render/models/resources.ts';
import { dwelling, mine, PASSAGE, type BuildingParams } from '../src/render/models/buildings.ts';
import { town } from '../src/render/models/towns.ts';
import { creatureLook, hero, monster } from '../src/render/models/creatures.ts';
import { cactus, crater, dune, kelp, lavaFlow, reef, volcano } from '../src/render/models/features.ts';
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

// T40 buildings: footprints and entrances as in the reference templates
const MINES: Omit<BuildingParams, 'height'>[] = [
  { w: 3, h: 1, gate: 0 }, // #V#
  { w: 3, h: 2, gate: 0 }, // ### / #V#
  { w: 4, h: 2, gate: 0.5 }, // ..## / ##V#
];
for (let kind = 0; kind <= 6; kind++) for (const f of MINES) checkGenerator(mine, { ...f, height: 1.6, kind });
for (const f of [{ w: 2, h: 1, gate: 0.5 }, { w: 2, h: 1, gate: -0.5 }, { w: 3, h: 1, gate: 0 }, { w: 2, h: 2, gate: 0.5 }, { w: 3, h: 2, gate: -1 }]) {
  checkGenerator(dwelling, { ...f, height: 1.7 });
}
checkGenerator(town);
// T63, T88: every faction (8 conflux, HotA 9–11) at every fortification level, with and without the capitol, the mage guild up to 5
for (let kind = 0; kind < 12; kind++) {
  for (let fort = 0; fort < 4; fort++) checkGenerator(town, { ...town.defaults, kind, fort, capitol: fort === 3 ? 1 : 0, guild: fort + 1 });
  checkGenerator(town, { ...town.defaults, kind, fort: 0, capitol: 1, guild: 5, gate: 1 });
}
checkGenerator(town, { ...town.defaults, kind: -1, gate: 1 });

/** Möller–Trumbore: does the ray (o, d) hit triangle (a, b, c) within distance tMax? */
function rayHits(o: number[], d: number[], a: number[], b: number[], c: number[], tMax: number): boolean {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return false;
  const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
  if (u < 0 || u > 1) return false;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return false;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return t > 1e-6 && t < tMax;
}

function triangles(m: ModelParts): number[][][] {
  const out: number[][][] = [];
  for (const { geometry } of m.parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]));
  }
  return out;
}

describe('buildings keep the entrance passable (hero standing on the visitable tile)', () => {
  const cases: [string, ModelGenerator<any>, BuildingParams & { kind?: number }][] = [
    ...[0, 1, 2, 3, 4, 5, 6].flatMap((kind) => MINES.map((f): [string, ModelGenerator<any>, BuildingParams & { kind?: number }] => [`mine ${kind} ${f.w}×${f.h}`, mine, { ...f, height: 1.6, kind }])),
    ['dwelling 2×1 right', dwelling, { w: 2, h: 1, gate: 0.5, height: 1.7 }],
    ['dwelling 2×1 left', dwelling, { w: 2, h: 1, gate: -0.5, height: 1.7 }],
    ['dwelling 2×2', dwelling, { w: 2, h: 2, gate: 0.5, height: 1.7 }],
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((kind) => [0, 1, 2, 3].map((fort): [string, ModelGenerator<any>, BuildingParams & { kind?: number }] => [`town ${kind} fort ${fort}`, town, { w: 5, h: 3, gate: kind % 2 ? 0 : 1, height: 3.4, kind, fort, capitol: fort % 2, guild: 5 } as BuildingParams])),
  ];
  for (const [name, gen, params] of cases) {
    it(name, () => {
      for (const detail of ['high', 'low'] as const) {
        for (let seed = 0; seed < 4; seed++) {
          const tris = triangles(gen.build(params, createRng(seed), { detail }));
          const eye = [params.gate, 1.1, params.h / 2 - 0.5];
          // looking out of the entrance (south) and a little to both sides
          for (const d of [[0, 0, 1], [0.25, 0, 1], [-0.25, 0, 1], [0, 0.3, 1]]) {
            const l = Math.hypot(d[0], d[1], d[2]);
            const dir = d.map((x) => x / l);
            expect(tris.some(([a, b, c]) => rayHits(eye, dir, a, b, c, 3)), `${detail} seed ${seed} dir ${d}`).toBe(false);
          }
          // nothing above the ground inside the passage around the eye
          for (const tri of tris) for (const [x, y, z] of tri) {
            const inside = Math.abs(x - params.gate) < PASSAGE.half - 0.02 && y > 0.05 && y < PASSAGE.height - 0.05 && Math.abs(z - eye[2]) < 0.3;
            expect(inside, `vertex ${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`).toBe(false);
          }
        }
      }
    });
  }
});

// T41: heroes (might / magic) and monsters of every shape: biped, winged biped, beast, winged beast, hydra, rider,
// centaur, floating blob, big and small ones, random (−1)
checkGenerator(hero);
checkGenerator(hero, { ...hero.defaults, magic: 1 });
for (const creature of [-1, 0, 12, 4, 26, 110, 10, 14, 86, 74, 40, 28, 22]) checkGenerator(monster, { ...monster.defaults, creature });

// T42: landscape features over the footprints found in the maps
for (const f of [crater.defaults, { w: 4, h: 1, height: 0.35 }, { w: 2, h: 4, height: 0.35 }, { w: 1, h: 1, height: 0.35 }]) checkGenerator(crater, f);
for (const f of [lavaFlow.defaults, { w: 6, h: 6, height: 0.2 }, { w: 2, h: 3, height: 0.2 }, { w: 3, h: 8, height: 0.2 }]) checkGenerator(lavaFlow, f);
checkGenerator(volcano);
checkGenerator(volcano, { w: 3, h: 2, height: 1.0 });
checkGenerator(reef);
checkGenerator(kelp);
checkGenerator(cactus);
checkGenerator(dune);
checkGenerator(dune, { w: 3, h: 2, height: 0.4 });

describe('features', () => {
  it('lava flow and volcano glow, crater has a dark floor', () => {
    const mats = (g: ModelGenerator<any>) => g.build(g.defaults, createRng(3), { detail: 'high' }).parts.map((p) => p.material);
    expect(mats(lavaFlow)).toContain('lava');
    expect(mats(volcano)).toContain('lava');
    expect(mats(crater)).toContain('shadow');
  });
  it('crater rock follows the terrain (lava rock on lava, sandstone in the desert)', () => {
    const rock = (terrain: number) => crater.build(crater.defaults, createRng(1), { detail: 'low', terrain }).parts.map((p) => p.material);
    expect(rock(7)).toContain('lava-rock');
    expect(rock(1)).toContain('sand-stone');
  });
});

describe('creatures', () => {
  it('the look follows the creature id: shape per kind, wings on flyers', () => {
    expect(creatureLook(0).shape).toBe('biped');
    expect(creatureLook(26)).toMatchObject({ shape: 'beast', wings: 'membrane' });
    expect(creatureLook(10).shape).toBe('rider');
    expect(creatureLook(74).shape).toBe('blob');
    expect(creatureLook(12).wings).toBe('feathers');
    expect(creatureLook(0).wings).toBeUndefined();
  });
  it('different creatures differ in shape, the hero carries the owner colour', () => {
    const tri = (creature: number) => triangleCount(monster.build({ ...monster.defaults, creature }, createRng(1), { detail: 'high' }));
    expect(new Set([0, 26, 10, 74, 110].map(tri)).size).toBe(5);
    const h = hero.build(hero.defaults, createRng(1), { detail: 'high' });
    expect(h.parts.map((p) => p.material)).toContain('flag');
    const mages = hero.build({ ...hero.defaults, magic: 1 }, createRng(1), { detail: 'high' }).parts.map((p) => p.material);
    expect(mages).toContain('crystal'); // staff
    expect(h.parts.map((p) => p.material)).not.toContain('crystal');
  });
  it('HotA creatures (T87): cove in scales and swords, factory in metal, bulwark in furs, all build', () => {
    expect(creatureLook(165)).toMatchObject({ body: 'scales', size: 1.25 }); // sea serpent
    expect(creatureLook(155)).toMatchObject({ body: 'cloth', weapon: 'sword' }); // sailor
    expect(creatureLook(176).body).toBe('metal'); // automaton
    expect(creatureLook(178).shape).toBe('blob'); // sandworm
    expect(creatureLook(192)).toMatchObject({ body: 'hide-light', skin: 'hide-light' }); // yeti
    expect(creatureLook(190).weapon).toBe('bow'); // elf
    for (let creature = 151; creature <= 199; creature++) {
      const m = monster.build({ ...monster.defaults, creature }, createRng(1), { detail: 'low' });
      expect(m.parts.length).toBeGreaterThan(0);
    }
  });
});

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


// T60: artifacts and small visitables
import { generators as visitables } from '../src/render/models/visitables.ts';
for (const g of visitables) checkGenerator(g);
for (let level = 1; level <= 3; level++) checkGenerator(visitables.find((g) => g.id === 'visitable.shrine')!, { w: 1.4, h: 1.2, height: 1.5, level });

// T61: visitable buildings over the footprints found in the maps
import { generators as landmarks, addSpin } from '../src/render/models/landmarks.ts';
const lm = (id: string) => landmarks.find((g) => g.id === `landmark.${id}`)!;
for (const g of landmarks) checkGenerator(g);
for (let kind = 0; kind <= 8; kind++) {
  checkGenerator(lm('bank'), { ...lm('bank').defaults, kind });
  checkGenerator(lm('bank'), { ...lm('bank').defaults, w: 2, h: 1, kind });
}
for (let kind = 0; kind <= 2; kind++) checkGenerator(lm('tower'), { ...lm('tower').defaults, w: 1, h: 1, kind });
checkGenerator(lm('school'), { ...lm('school').defaults, kind: 1 });
checkGenerator(lm('garrison'), { w: 1, h: 3, height: 1.8, gate: 0, kind: 1 });

// T66: the remaining classes of the reference views
for (const id of ['boat', 'whirlpool', 'altar', 'cover-darkness', 'den-thieves', 'black-market', 'pillar-fire', 'prison', 'trading-post', 'sand-pit', 'freelancers-guild', 'quest-guard', 'wagon']) checkGenerator(lm(id));
checkGenerator(lm('den-thieves'), { w: 3, h: 2, height: 1.2, gate: 1, kind: 0 });
checkGenerator(lm('boat'), { w: 3, h: 2, height: 1.4, gate: 0, kind: 0 });
checkGenerator(lm('windmill'), { ...lm('windmill').defaults, w: 2, h: 1 });

describe('landmarks the hero stands on keep the entrance passable', () => {
  const cases: [string, ModelGenerator<any>, BuildingParams & { kind?: number }][] = [
    ['subterranean gate 3×2', lm('sub-gate'), { w: 3, h: 2, gate: 0, height: 1.3 }],
    ['subterranean gate 1×1', lm('sub-gate'), { w: 1, h: 1, gate: 0, height: 1.3 }],
    ['den of thieves 3×2', lm('den-thieves'), { w: 3, h: 2, gate: 0, height: 1.2 }],
    ['monolith 1×1', lm('monolith'), { w: 1, h: 1, gate: 0, height: 1.8, kind: 2 }],
    ['monolith 2×1', lm('monolith'), { w: 2, h: 1, gate: -0.5, height: 1.8, kind: 4 }],
    ['garrison 3×1', lm('garrison'), { w: 3, h: 1, gate: 0, height: 1.8, kind: 0 }],
  ];
  for (const [name, gen, params] of cases) {
    it(name, () => {
      for (const detail of ['high', 'low'] as const) {
        for (let seed = 0; seed < 4; seed++) {
          const tris = triangles(gen.build(params, createRng(seed), { detail }));
          const eye = [params.gate, 1.1, params.h / 2 - 0.5];
          for (const d of [[0, 0, 1], [0.25, 0, 1], [-0.25, 0, 1], [0, 0.3, 1]]) {
            const l = Math.hypot(d[0], d[1], d[2]);
            expect(tris.some(([a, b, c]) => rayHits(eye, d.map((x) => x / l), a, b, c, 3)), `${detail} seed ${seed} dir ${d}`).toBe(false);
          }
          for (const tri of tris) for (const [x, y, z] of tri) {
            const inside = Math.abs(x - params.gate) < PASSAGE.half - 0.02 && y > 0.05 && y < PASSAGE.height - 0.05 && Math.abs(z - eye[2]) < 0.3;
            expect(inside, `vertex ${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`).toBe(false);
          }
        }
      }
    });
  }
});

describe('turning parts (T61)', () => {
  it('windmill sails and the water wheel carry their hub, and stay inside the footprint while turning', () => {
    for (const [id, axis] of [['windmill', 0], ['water-wheel', 1]] as const) {
      const g = lm(id);
      const m = g.build(g.defaults, createRng(3), { detail: 'high' });
      const part = m.parts.find((q) => q.material === (axis === 0 ? 'sail' : 'wheel'))!;
      const spin = part.geometry.getAttribute('spin');
      expect(spin.itemSize).toBe(4);
      const pos = part.geometry.getAttribute('position');
      const [hx, hy, hz, w] = [spin.getX(0), spin.getY(0), spin.getZ(0), spin.getW(0)];
      expect(w).toBe(axis);
      // the farthest point from the hub in the turning plane, swept a full circle
      let r = 0;
      for (let i = 0; i < pos.count; i++) r = Math.max(r, axis === 0 ? Math.hypot(pos.getX(i) - hx, pos.getY(i) - hy) : Math.hypot(pos.getZ(i) - hz, pos.getY(i) - hy));
      expect(hy - r, id).toBeGreaterThan(-0.02);
      expect(hy + r, id).toBeLessThanOrEqual(g.defaults.height + 0.02);
      if (axis === 0) expect(Math.abs(hx) + r).toBeLessThanOrEqual(g.defaults.w / 2 + 0.02);
      else expect(Math.abs(hz) + r).toBeLessThanOrEqual(g.defaults.h / 2 + 0.02);
    }
  });
  it('addSpin leaves other materials alone', () => {
    const m = addSpin(lm('temple').build(lm('temple').defaults, createRng(1), { detail: 'low' }));
    expect(m.parts.every((q) => !q.geometry.getAttribute('spin'))).toBe(true);
  });
});

it('landmarks build from the footprint alone (the scene passes no kind / gate unless the catalog says so)', () => {
  for (const g of landmarks) expect(() => g.build({ w: 2, h: 1, height: 1.5 } as never, createRng(1), { detail: 'low' }), g.id).not.toThrow();
});

// T62: hole and moss
import { hole, moss } from '../src/render/models/features.ts';
checkGenerator(hole);
checkGenerator(moss);
checkGenerator(moss, { w: 2, h: 1, height: 0.06 });
for (const terrain of [1, 3, 7]) it(`hole rim on terrain ${terrain}`, () => expect(hole.build(hole.defaults, createRng(1), { detail: 'high', terrain }).parts.length).toBeGreaterThan(1));

describe('towns of conflux and HotA (T88)', () => {
  const mats = (kind: number) => new Set(town.build({ ...town.defaults, kind, fort: 3, capitol: 1, guild: 3 }, createRng(1), { detail: 'high' }).parts.map((p) => p.material));
  it('each new faction has its own materials, none falls back to a random one', () => {
    expect(mats(8)).toContain('gem-blue'); // conflux crystals
    expect(mats(9)).toContain('roof-tiles'); // cove harbour
    expect(mats(9)).toContain('sail');
    expect(mats(10)).toContain('wheel'); // factory gear
    expect(mats(11)).toContain('snow'); // bulwark
    expect(mats(0)).not.toContain('gem-blue');
  });
});

// T85: generators for HotA decorations and the SoD classes frequent on HotA maps, every kind and a few footprints
import { reeds, carnivore } from '../src/render/models/vegetation.ts';
import { fissure, ice } from '../src/render/models/features.ts';
checkGenerator(reeds);
checkGenerator(reeds, { w: 2, h: 1, height: 0.7 });
checkGenerator(carnivore);
checkGenerator(carnivore, { w: 2, h: 2, height: 1 });
for (let kind = 0; kind <= 4; kind++) {
  checkGenerator(fissure, { ...fissure.defaults, kind });
  checkGenerator(fissure, { w: 3, h: 2, height: 0.12, kind });
}
for (let kind = 0; kind <= 2; kind++) {
  checkGenerator(ice, { ...ice.defaults, kind, height: kind === 2 ? 0.05 : 0.8 });
  checkGenerator(ice, { w: 3, h: 1, height: kind === 2 ? 0.05 : 1.2, kind });
}
const vis = (id: string) => visitables.find((g) => g.id === `visitable.${id}`)!;
for (let kind = 0; kind <= 4; kind++) checkGenerator(vis('cargo'), { ...vis('cargo').defaults, kind });
for (let kind = 0; kind <= 4; kind++) checkGenerator(vis('critter'), { ...vis('critter').defaults, kind });
for (let kind = 0; kind <= 6; kind++) {
  checkGenerator(vis('ruin'), { ...vis('ruin').defaults, kind });
  checkGenerator(vis('ruin'), { w: 1, h: 2, height: 1.2, kind });
}
checkGenerator(vis('fence'), { w: 1, h: 3, height: 0.5 });
for (let kind = 0; kind <= 6; kind++) checkGenerator(lm('warehouse'), { ...lm('warehouse').defaults, kind });
