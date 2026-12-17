/**
 * Visitable buildings (T61): creature banks by subclass, windmill and water wheel (turning parts, T58), witch hut,
 * scholar, subterranean gate, monoliths, mercenary camp, towers (Marletto, lighthouse), redwood observatory,
 * schools (magic, war, war machine factory), temple, shipwreck and survivor, shipyard, garrison, faerie ring,
 * warrior's tomb, keymaster's tent. Own compositions from primitives with the shared materials and the building
 * blocks of `buildings.ts`; front faces south (+Z).
 *
 * Objects a hero stands on (subterranean gate, monolith, garrison) take the entrance as `gate` like the T40 buildings
 * and keep a passage there. Spinning parts use the `sail` / `wheel` materials and carry their hub in the attribute
 * `spin` (`addSpin`, read by `injectSpin`).
 */
import { BoxGeometry, BufferAttribute, ConeGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { box, gableRoof, merlons, opening, PASSAGE, tower, type Part } from './buildings.ts';
import { flag } from './flag.ts';
import { fitToFootprint, lump, lumpyBlob, merge, parts, tube, waveNoise } from './geom.ts';
import { resourceHeap } from './resources.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator, ModelParts } from './types.ts';

export interface LandmarkParams {
  w: number;
  h: number;
  height: number;
  /** Variant (bank subclass, tower or school style, monolith colour). */
  kind: number;
  /** Local x of the entrance column; only objects the hero stands on use it (see the header). */
  gate: number;
}

const meta = (p: LandmarkParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });
const seg = (ctx: ModelContext, hi: number, lo: number) => (ctx.detail === 'high' ? hi : lo);
type V3 = [number, number, number];

/** Spin axis of a turning part: windmill sails about Z, water wheels about X. */
const SPIN_AXIS: Partial<Record<MaterialKey, number>> = { sail: 0, wheel: 1 };

/**
 * Adds the `spin` attribute (hub, axis) to the turning parts after `fitToFootprint`: the hub is the centre of the
 * part's bounding box (sails and wheels are symmetric about it).
 */
export function addSpin(model: ModelParts): ModelParts {
  for (const { geometry, material } of model.parts) {
    const axis = SPIN_AXIS[material];
    if (axis === undefined) continue;
    geometry.computeBoundingBox();
    const c = geometry.boundingBox!.getCenter(geometry.boundingBox!.min.clone());
    const n = geometry.getAttribute('position').count;
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([c.x, c.y, c.z, axis], i * 4);
    geometry.setAttribute('spin', new BufferAttribute(a, 4));
  }
  return model;
}

function gen(id: string, defaults: Partial<LandmarkParams> & { w: number; h: number; height: number }, build: (p: LandmarkParams, rng: Rng, ctx: ModelContext) => Part[]): ModelGenerator<LandmarkParams> {
  const full: LandmarkParams = { kind: 0, gate: 0, ...defaults };
  return {
    id,
    category: 'landmark',
    defaults: full,
    meta,
    build: (given, rng, ctx) => {
      // the scene passes only the footprint and the catalog params; `kind` and `gate` fall back to the defaults
      const p: LandmarkParams = { ...full, ...given };
      const list = build(p, rng, ctx).filter(([g]) => g.getAttribute('position').count > 0);
      // every placed copy a little different (proportions within a few per cent; the passage is kept by the margins)
      const j = rng.fork('jitter');
      const sx = j.range(0.94, 1), sy = j.range(0.94, 1), sz = j.range(0.95, 1);
      for (const [g] of list) g.translate(-p.gate, 0, 0).scale(sx, sy, sz).translate(p.gate, 0, 0);
      return addSpin(fitToFootprint(parts(list), p.w, p.h, p.height));
    },
  };
}

// ---------- shared pieces ----------

/** A standing figure (robe, head, arms) at (x, z), height `h`: scholar, survivor. */
function figure(x: number, z: number, h: number, robe: MaterialKey, ctx: ModelContext, out: Part[], armUp = false): void {
  const s = seg(ctx, 8, 5);
  out.push([new ConeGeometry(h * 0.2, h * 0.72, s).translate(x, h * 0.36, z), robe]);
  out.push([new SphereGeometry(h * 0.1, s, Math.max(3, s - 2)).translate(x, h * 0.8, z), 'skin']);
  const sh: V3 = [x, h * 0.64, z];
  out.push([merge([
    tube([x - h * 0.08, sh[1], z], armUp ? [x - h * 0.22, h * 1.0, z + 0.02] : [x - h * 0.14, h * 0.42, z + h * 0.06], h * 0.035, h * 0.03, 4),
    tube([x + h * 0.08, sh[1], z], [x + h * 0.12, h * 0.48, z + h * 0.12], h * 0.035, h * 0.03, 4),
  ]), robe]);
}

/** Ring of rough stones around (x, z). */
function stoneRing(x: number, z: number, r: number, n: number, size: number, rng: Rng, mat: MaterialKey, out: Part[]): void {
  const g: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    g.push(lump(rng.fork(`s${i}`), 0, [x + Math.cos(a) * r, size * 0.3, z + Math.sin(a) * r], size * rng.range(0.8, 1.2)));
  }
  out.push([merge(g), mat]);
}

/** Simple tent (cone or ridge) at (x, z). */
function tent(x: number, z: number, r: number, h: number, mat: MaterialKey, ctx: ModelContext, out: Part[], dark: BufferGeometry[]): void {
  out.push([new ConeGeometry(r, h, seg(ctx, 8, 5)).translate(x, h / 2, z), mat]);
  dark.push(new ConeGeometry(r * 0.3, h * 0.45, 3).rotateY(Math.PI / 6).translate(x, h * 0.22, z + r * 0.72));
  out.push([tube([x, h * 0.9, z], [x, h * 1.12, z], 0.015, 0.012, 3), 'wood']);
}

/** Small wooden boat hull (closed bottom) along X, keel at y = y0, length `l`, beam `b`. */
function hull(x: number, y0: number, z: number, l: number, b: number, depth: number, ctx: ModelContext): BufferGeometry {
  const g = new SphereGeometry(1, seg(ctx, 12, 6), seg(ctx, 6, 3), 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  g.scale(l / 2, depth, b / 2).translate(x, y0 + depth, z);
  return twoSided(g);
}

/** Open shell visible from both sides: the shell plus a copy with reversed winding and normals. */
function twoSided(g: BufferGeometry): BufferGeometry {
  const a = g.index ? g.toNonIndexed() : g;
  const b = a.clone();
  const pos = b.getAttribute('position'), nor = b.getAttribute('normal');
  for (let i = 0; i < pos.count; i += 3) {
    for (const attr of [pos, nor]) {
      const x = attr.getX(i + 1), y = attr.getY(i + 1), z = attr.getZ(i + 1);
      attr.setXYZ(i + 1, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2));
      attr.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return merge([a, b]);
}

/** Column from (x, z) up to `h` with a base and a capital. */
function column(x: number, z: number, r: number, h: number, ctx: ModelContext): BufferGeometry {
  return merge([
    new BoxGeometry(r * 2.6, r * 0.6, r * 2.6).translate(x, r * 0.3, z),
    new CylinderGeometry(r * 0.9, r, h - r * 1.2, seg(ctx, 10, 5)).translate(x, r * 0.6 + (h - r * 1.2) / 2, z),
    new BoxGeometry(r * 2.6, r * 0.6, r * 2.6).translate(x, h - r * 0.3, z),
  ]);
}

/** Low rocky mound (cave hill) with an arch-shaped dark mouth facing south at `gate` (passage kept clear). */
function caveHill(p: LandmarkParams, top: number, rng: Rng, ctx: ModelContext, mat: MaterialKey, out: Part[], dark: BufferGeometry[]): void {
  const per = seg(ctx, 6, 2);
  const g = new PlaneGeometry(p.w, p.h, Math.max(2, Math.round(p.w * per)), Math.max(4, Math.round(p.h * per * 2))).rotateX(-Math.PI / 2);
  const noise = waveNoise(rng.fork('m'), 5, [2, 6]);
  const pos = g.getAttribute('position');
  const gz = p.h / 2 - 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const ex = 1 - Math.abs(x) / (p.w / 2), ez = 1 - Math.abs(z) / (p.h / 2);
    const edge = Math.min(1, ex / 0.35, (z < 0 ? ez : ez) / 0.35);
    // highest at the back, so the mouth reads as leading into the hill
    const back = 0.6 + 0.4 * (1 - (z + p.h / 2) / p.h);
    let f = edge * edge * (3 - 2 * edge) * back * (0.75 + 0.25 * noise(x, 0, z));
    const nx = Math.min(1, Math.max(0, (Math.abs(x - p.gate) - PASSAGE.half) / 0.5));
    const nz = Math.min(1, Math.max(0, (z - (gz - 0.44)) / 0.12));
    f *= 1 - nz * (1 - nx);
    pos.setY(i, Math.max(0, f * top));
  }
  g.computeVertexNormals();
  out.push([g, mat]);
  dark.push(opening(p.gate - PASSAGE.half, p.gate + PASSAGE.half, 0, Math.min(top * 0.9, PASSAGE.height + 0.1), gz - 0.42));
}

// ---------- creature banks (16, crypt 84, dragon utopia 25) ----------

/**
 * Creature bank: 0 cyclops stockpile, 1 dwarven treasury, 2 griffin conservatory, 3 imp cache, 4 medusa stores,
 * 5 naga bank, 6 dragon fly hive (class 16 subclasses), 7 crypt (84), 8 dragon utopia (25).
 */
export const bank = gen('landmark.bank', { w: 3, h: 2, height: 1.8 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height, W = p.w, D = p.h;
  const hi = ctx.detail === 'high';
  const fz = D / 2 - 0.35; // front, where the loot lies
  const kind = ((p.kind % 9) + 9) % 9;
  if (kind === 0) {
    // cyclops stockpile: rough stone hut among boulders, a heap of ore by the door
    const r = Math.min(0.6, W * 0.3, D * 0.4);
    out.push([lumpyBlob(waveNoise(rng.fork('n'), 4, [1, 3]), waveNoise(rng.fork('f'), 4, [4, 8]), seg(ctx, 3, 1), [0, r * 0.55, -0.1], r, 0.9), 'stone']);
    // a smoking stone chimney gives the squat hut its height
    out.push([tube([r * 0.3, r * 0.8, -0.2], [r * 0.35, H * 0.72, -0.2], 0.09, 0.07, seg(ctx, 6, 4)), 'stone-dark']);
    // a stone porch sticks out of the hut, the door on its face
    out.push([box(-0.2, 0.2, 0, H * 0.36, -0.1 + r * 0.5, -0.1 + r * 1.3), 'stone-dark']);
    dark.push(opening(-0.12, 0.12, 0, H * 0.28, -0.1 + r * 1.3 + 0.003));
    for (let i = 0; i < 5; i++) out.push([lump(rng.fork(`b${i}`), 1, [rng.range(-W / 2 + 0.3, W / 2 - 0.3), 0.1, rng.range(-D / 2 + 0.3, D / 2 - 0.3)], rng.range(0.12, 0.25)), 'stone-dark']);
    for (const [g, m] of resourceHeap(2, 0.22, 0.2, rng.fork('h'), ctx)) out.push([g.translate(W * 0.28, 0, fz), m]);
  } else if (kind === 1) {
    // dwarven treasury: stone hall dug into a hill, portal with a gable, gold at the door
    caveHill({ ...p, gate: 0 }, H * 0.75, rng, ctx, 'stone', out, dark);
    out.push([merge([box(-0.5, -0.36, 0, H * 0.7, fz - 0.2, fz), box(0.36, 0.5, 0, H * 0.7, fz - 0.2, fz), box(-0.55, 0.55, H * 0.7, H * 0.8, fz - 0.22, fz + 0.02)]), 'stone-dark']);
    out.push([gableRoof({ x0: -0.55, x1: 0.55, z0: fz - 0.22, z1: fz + 0.02 }, H * 0.8, H * 0.18, 0.02), 'stone-dark']);
    for (const [g, m] of resourceHeap(6, 0.2, 0.15, rng.fork('h'), ctx)) out.push([g.translate(0.75, 0, fz), m]);
  } else if (kind === 2) {
    // griffin conservatory: a tall crag with a nest on top
    const rocks: BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) rocks.push(lump(rng.fork(`c${i}`), seg(ctx, 2, 1), [rng.range(-0.15, 0.15), H * (0.15 + i * 0.2), rng.range(-0.15, 0.15)], 0.5 - i * 0.07, 1.1));
    out.push([merge(rocks), 'stone']);
    out.push([new TorusGeometry(0.32, 0.09, seg(ctx, 5, 3), seg(ctx, 12, 6)).rotateX(Math.PI / 2).translate(0, H * 0.82, 0), 'wood']);
    out.push([new CylinderGeometry(0.3, 0.2, 0.06, seg(ctx, 10, 5)).translate(0, H * 0.8, 0), 'leaves-dead']);
    out.push([new SphereGeometry(0.07, 6, 4).scale(1, 1.3, 1).translate(0.08, H * 0.86, 0.05), 'bone']);
  } else if (kind === 3) {
    // imp cache: a glowing pit in a ring of black spikes
    out.push([new CylinderGeometry(0.42, 0.45, 0.04, seg(ctx, 14, 7)).translate(0, 0.02, 0), 'lava']);
    const spikes: BufferGeometry[] = [];
    const n = hi ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const h = H * rng.range(0.45, 0.9);
      spikes.push(new ConeGeometry(0.12, h, 5).translate(Math.cos(a) * 0.62, h / 2, Math.sin(a) * 0.62 * (D / W + 0.3)));
    }
    out.push([merge(spikes), 'lava-rock']);
    stoneRing(0, 0, 0.48, hi ? 10 : 6, 0.09, rng.fork('r'), 'lava-rock', out);
  } else if (kind === 4) {
    // medusa stores: ruined temple, columns of broken heights, one fallen
    out.push([box(-W / 2 + 0.2, W / 2 - 0.2, 0, 0.12, -D / 2 + 0.2, D / 2 - 0.25), 'sand-stone']);
    const cols: BufferGeometry[] = [];
    for (const x of [-W / 2 + 0.4, -0.15, 0.25, W / 2 - 0.4]) for (const z of [-D / 2 + 0.4, D / 2 - 0.5]) {
      if (rng.next() < 0.2) continue;
      cols.push(column(x, z, 0.07, 0.12 + H * rng.range(0.35, 0.85), ctx).translate(0, 0.12, 0));
    }
    cols.push(new CylinderGeometry(0.065, 0.07, 0.8, seg(ctx, 8, 5)).rotateZ(Math.PI / 2).rotateY(0.4).translate(0.2, 0.19, 0));
    out.push([merge(cols), 'sand-stone']);
    out.push([box(-0.3, 0.3, 0.12, 0.32, -0.25, 0.1), 'sand-stone']);
    for (const [g, m] of resourceHeap(rng.int(7), 0.16, 0.14, rng.fork('h'), ctx)) out.push([g.translate(-0.1, 0.12, fz - 0.05), m]);
  } else if (kind === 5) {
    // naga bank: pavilion on a platform with stacked flared roofs and a golden finial
    out.push([box(-0.75, 0.75, 0, 0.15, -0.6, 0.6), 'stone']);
    out.push([box(-0.45, 0.45, 0.15, H * 0.45, -0.38, 0.38), 'plaster']);
    dark.push(opening(-0.12, 0.12, 0.15, H * 0.36, 0.383));
    const roofs: BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const r = 0.85 - i * 0.22, y = H * (0.45 + i * 0.16);
      roofs.push(new ConeGeometry(r, H * 0.14, 4).rotateY(Math.PI / 4).translate(0, y + H * 0.07, 0));
    }
    out.push([merge(roofs), 'roof-tiles']);
    out.push([new ConeGeometry(0.04, H * 0.15, 5).translate(0, H * 0.95, 0), 'gold']);
  } else if (kind === 6) {
    // dragon fly hive: tall organic hive with dark holes, on a mud patch
    out.push([lumpyBlob(waveNoise(rng.fork('n'), 4, [1, 3]), waveNoise(rng.fork('f'), 4, [5, 9]), seg(ctx, 3, 1), [0, H * 0.42, 0], 0.45, 2.0), 'soil']);
    const holes: BufferGeometry[] = [];
    for (let i = 0; i < (hi ? 7 : 4); i++) {
      const a = rng.range(-1.2, 1.2), y = H * rng.range(0.2, 0.7);
      holes.push(new SphereGeometry(0.06, 5, 3).scale(1, 1.3, 0.4).translate(Math.sin(a) * 0.42, y, Math.cos(a) * 0.42));
    }
    out.push([merge(holes), 'shadow']);
    out.push([new CylinderGeometry(0.7, 0.75, 0.03, seg(ctx, 12, 6)).translate(0, 0.015, 0), 'soil']);
  } else if (kind === 7) {
    // crypt: dark stone mausoleum with columns, gravestones around
    out.push([box(-0.6, 0.6, 0, H * 0.5, -0.5, 0.3), 'stone-dark']);
    out.push([gableRoof({ x0: -0.65, x1: 0.65, z0: -0.55, z1: 0.55 }, H * 0.5, H * 0.25, 0.02), 'stone-dark']);
    out.push([merge([column(-0.45, 0.45, 0.05, H * 0.5, ctx), column(0.45, 0.45, 0.05, H * 0.5, ctx)]), 'stone']);
    dark.push(opening(-0.15, 0.15, 0, H * 0.35, 0.303));
    const stones: BufferGeometry[] = [];
    for (let i = 0; i < (hi ? 6 : 3); i++) {
      const x = rng.range(-W / 2 + 0.2, W / 2 - 0.2), z = rng.range(-D / 2 + 0.15, D / 2 - 0.15);
      if (Math.abs(x) < 0.75 && z < 0.65) continue;
      stones.push(new BoxGeometry(0.14, 0.22, 0.05).rotateZ(rng.range(-0.2, 0.2)).translate(x, 0.1, z));
    }
    if (stones.length) out.push([merge(stones), 'stone']);
  } else {
    // dragon utopia: a rocky hill crowned by ruined towers and gold
    caveHill({ ...p, gate: 0 }, H * 0.45, rng, ctx, 'stone', out, dark);
    const stone: BufferGeometry[] = [], roofs: BufferGeometry[] = [];
    tower(-W * 0.22, -D * 0.15, 0.22, H * 0.85, H * 0.18, hi, stone, roofs);
    tower(W * 0.25, -D * 0.2, 0.18, H * 0.7, 0.001, hi, stone, roofs);
    out.push([merge(stone), 'stone-dark'], [merge(roofs), 'roof-tiles']);
    for (const [g, m] of resourceHeap(6, 0.25, 0.2, rng.fork('h'), ctx)) out.push([g.translate(-0.5, 0, fz), m]);
  }
  if (dark.length) out.push([merge(dark), 'shadow']);
  return out;
});

// ---------- windmill and water wheel ----------

/** Windmill (112): tapered tower, conical cap, four sails turning on the front. */
export const windmill = gen('landmark.windmill', { w: 2, h: 2, height: 2.2 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 10, 6);
  const wall: MaterialKey = rng.pick(['plaster', 'stone'] as MaterialKey[]);
  const towerH = H * 0.6;
  out.push([new CylinderGeometry(0.32, 0.42, towerH, s).translate(0, towerH / 2, -0.1), wall]);
  out.push([new ConeGeometry(0.38, H * 0.18, s).translate(0, towerH + H * 0.09, -0.1), 'roof-tiles']);
  out.push([opening(-0.09, 0.09, 0, 0.32, 0.32 - 0.1 + 0.08), 'shadow']);
  // sails: hub in front of the cap; the span stays within the footprint and above the ground while turning
  const hub: V3 = [0, towerH * 0.95, 0.32];
  const r = Math.min(hub[1] - 0.15, H - hub[1] - 0.02, p.w / 2 - 0.05);
  const spars: BufferGeometry[] = [];
  const boards: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dx = Math.cos(a), dy = Math.sin(a);
    spars.push(tube(hub, [hub[0] + dx * r, hub[1] + dy * r, hub[2]], 0.025, 0.018, 4));
    // the board on one side of the spar, from 25 % to 100 % of the span
    const len = r * 0.75, wid = r * 0.22;
    const b = new PlaneGeometry(len, wid, seg(ctx, 3, 1), 1).translate(r * 0.25 + len / 2, wid / 2 + 0.02, 0).rotateZ(a).translate(hub[0], hub[1], hub[2] + 0.02);
    boards.push(b);
  }
  spars.push(new CylinderGeometry(0.05, 0.05, 0.12, 6).rotateX(Math.PI / 2).translate(hub[0], hub[1], hub[2] - 0.04));
  out.push([merge([...spars, ...boards]), 'sail']);
  // sacks by the door
  for (let i = 0; i < 2; i++) out.push([new SphereGeometry(0.08, 6, 4).scale(1, 1.2, 1).translate(0.35 + i * 0.15, 0.09, 0.45), 'hide-light']);
  return out;
});

/** Water wheel (109): mill house with a wheel turning in a channel on its east side. */
export const waterWheel = gen('landmark.water-wheel', { w: 2, h: 2, height: 1.6 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height;
  const x0 = -p.w / 2 + 0.15, x1 = p.w / 2 - 0.55, z0 = -p.h / 2 + 0.2, z1 = p.h / 2 - 0.25;
  const wallH = H * 0.42;
  out.push([box(x0, x1, 0, wallH, z0, z1), rng.pick(['plaster', 'stone', 'wood'] as MaterialKey[])]);
  out.push([gableRoof({ x0, x1, z0, z1 }, wallH, H * 0.35), 'roof-tiles']);
  dark.push(opening((x0 + x1) / 2 - 0.1, (x0 + x1) / 2 + 0.1, 0, wallH * 0.65, z1 + 0.003));
  // the wheel: rim, spokes and paddles, axis along X
  const R = Math.min(H * 0.32, (z1 - z0) / 2 - 0.05);
  const wx = x1 + 0.18, wz = (z0 + z1) / 2, wy = R * 1.3 + 0.01; // paddles reach 1.3 R
  const sides = seg(ctx, 16, 8);
  const w: BufferGeometry[] = [];
  for (const dx of [-0.08, 0.08]) w.push(new TorusGeometry(R, 0.025, 4, sides).rotateY(Math.PI / 2).translate(wx + dx, wy, wz));
  const n = seg(ctx, 8, 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const cy = Math.cos(a), cz = Math.sin(a);
    w.push(tube([wx, wy, wz], [wx, wy + cy * R, wz + cz * R], 0.015, 0.015, 3));
    w.push(new BoxGeometry(0.2, 0.025, R * 0.3).translate(0, 0, R * 0.15).rotateX(-a + Math.PI / 2).translate(wx, wy + cy * R, wz + cz * R));
  }
  w.push(new CylinderGeometry(0.035, 0.035, 0.3, 6).rotateZ(Math.PI / 2).translate(wx - 0.05, wy, wz));
  out.push([merge(w), 'wheel']);
  // channel with water under the wheel
  out.push([new PlaneGeometry(0.3, p.h - 0.1).rotateX(-Math.PI / 2).translate(wx, 0.04, 0), 'water-still']);
  out.push([merge([box(wx - 0.2, wx - 0.15, 0, 0.08, -p.h / 2 + 0.05, p.h / 2 - 0.05), box(wx + 0.15, wx + 0.2, 0, 0.08, -p.h / 2 + 0.05, p.h / 2 - 0.05)]), 'stone']);
  out.push([merge(dark), 'shadow']);
  return out;
});

// ---------- huts, figures, camps ----------

/** Witch hut (113): crooked hut with a steep thatch roof, crooked chimney, cauldron over a fire. */
export const witchHut = gen('landmark.witch-hut', { w: 2, h: 2, height: 1.5 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 9, 6);
  out.push([new CylinderGeometry(0.36, 0.42, H * 0.38, s).rotateZ(0.04).translate(-0.15, H * 0.19, -0.15), 'wood']);
  out.push([new ConeGeometry(0.55, H * 0.55, s).rotateZ(-0.08).translate(-0.18, H * 0.38 + H * 0.27, -0.15), 'leaves-dead']);
  out.push([opening(-0.25, -0.05, 0, H * 0.27, 0.27), 'shadow']);
  out.push([tube([0.05, H * 0.5, -0.3], [0.12, H * 0.92, -0.28], 0.06, 0.05, 5), 'stone']);
  // cauldron on a fire in front
  const cx = 0.45, cz = 0.4;
  out.push([new SphereGeometry(0.13, s, 5, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65).translate(cx, 0.2, cz), 'metal']);
  out.push([new CylinderGeometry(0.1, 0.1, 0.01, s).translate(cx, 0.25, cz), 'gem-green']);
  out.push([new ConeGeometry(0.07, 0.12, 5).translate(cx, 0.06, cz), 'fire']);
  stoneRing(cx, cz, 0.16, 6, 0.04, rng.fork('r'), 'stone', out);
  out.push([new SphereGeometry(0.05, 5, 4).translate(-0.48, H * 0.36, 0.1), 'bone']);
  return out;
});

/** Scholar (81): a robed figure with a book at a lectern, on a small stone pavement. */
export const scholar = gen('landmark.scholar', { w: 1, h: 1, height: 1 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  out.push([new CylinderGeometry(0.42, 0.45, 0.04, seg(ctx, 10, 6)).translate(0, 0.02, 0), 'stone']);
  figure(-0.1, 0, H * 0.92, rng.pick(['cloth', 'hide-dark', 'hide-light'] as MaterialKey[]), ctx, out);
  out.push([merge([tube([0.2, 0.04, 0.1], [0.2, H * 0.48, 0.1], 0.025, 0.02, 4), new BoxGeometry(0.2, 0.03, 0.16).rotateX(-0.4).translate(0.2, H * 0.5, 0.1)]), 'wood']);
  out.push([new BoxGeometry(0.17, 0.025, 0.12).rotateX(-0.4).translate(0.2, H * 0.52, 0.1), 'hide-light']);
  return out;
});

/** Shipwreck survivor (86): a figure waving on a plank raft with a barrel. */
export const survivor = gen('landmark.survivor', { w: 1, h: 1, height: 0.9 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const planks: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) planks.push(new BoxGeometry(0.15, 0.04, 0.75).translate(-0.3 + i * 0.15, 0.03, rng.range(-0.04, 0.04)));
  out.push([merge(planks), 'wood']);
  figure(0, 0, p.height * 0.9, 'cloth', ctx, out, true);
  out.push([new CylinderGeometry(0.07, 0.07, 0.16, seg(ctx, 8, 5)).translate(0.25, 0.13, 0.2), 'wood']);
  return out;
});

/** Mercenary camp (51): big tent, weapon rack, training dummy, banner. */
export const mercCamp = gen('landmark.merc-camp', { w: 3, h: 2, height: 1.4 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height;
  tent(-0.4, -0.15, 0.55, H * 0.75, 'cloth', ctx, out, dark);
  tent(0.55, -0.35, 0.3, H * 0.5, 'hide-light', ctx, out, dark);
  // weapon rack with spears
  const rack: BufferGeometry[] = [tube([0.35, 0.3, 0.35], [0.95, 0.3, 0.35], 0.015, 0.015, 3)];
  for (let i = 0; i < 5; i++) rack.push(tube([0.4 + i * 0.13, 0, 0.3], [0.42 + i * 0.13, H * 0.55, 0.4], 0.01, 0.008, 3));
  out.push([merge(rack), 'wood']);
  const tips: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) tips.push(new ConeGeometry(0.02, 0.07, 4).translate(0.42 + i * 0.13, H * 0.55 + 0.03, 0.4));
  out.push([merge(tips), 'metal']);
  // dummy: post, crossbar, straw body
  out.push([merge([tube([-0.6, 0, 0.6], [-0.6, 0.6, 0.6], 0.02, 0.02, 4), tube([-0.78, 0.45, 0.6], [-0.42, 0.45, 0.6], 0.015, 0.015, 3)]), 'wood']);
  out.push([new SphereGeometry(0.1, 6, 5).scale(1, 1.6, 0.8).translate(-0.6, 0.45, 0.6), 'leaves-dead']);
  out.push(...flag(0.1, 0, 0.45, 0.35, ctx.detail === 'high'));
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Keymaster's tent (10): one striped-looking tent (cloth tinted by the scene's material) with a pennant. */
export const keyTent = gen('landmark.key-tent', { w: 1, h: 1, height: 1 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  tent(0, 0, 0.45, p.height * 0.8, 'cloth', ctx, out, dark);
  out.push([new TorusGeometry(0.46, 0.02, 3, seg(ctx, 12, 6)).rotateX(Math.PI / 2).translate(0, 0.25, 0), 'gold']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Faerie ring (28): a ring of mushrooms and small glowing stones. */
export const faerieRing = gen('landmark.faerie-ring', { w: 2, h: 1, height: 0.3 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const caps: BufferGeometry[] = [], stems: BufferGeometry[] = [];
  const n = seg(ctx, 14, 8);
  const rx = p.w / 2 - 0.15, rz = p.h / 2 - 0.12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.1, 0.1);
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz, h = rng.range(0.08, 0.16);
    stems.push(new CylinderGeometry(0.015, 0.02, h, 4).translate(x, h / 2, z));
    caps.push(new SphereGeometry(0.05, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(x, h, z));
  }
  out.push([merge(stems), 'bone'], [merge(caps), 'mushroom']);
  out.push([new IcosahedronGeometry(0.04, 0).translate(0, 0.05, 0), 'gem-green']);
  return out;
});

/** Warrior's tomb (108): an earth barrow with a stone door and a sword stuck before it. */
export const tomb = gen('landmark.tomb', { w: 2, h: 1, height: 0.8 }, (_p, rng, ctx) => {
  const out: Part[] = [];
  out.push([lumpyBlob(waveNoise(rng.fork('n'), 4, [1, 3]), waveNoise(rng.fork('f'), 4, [5, 9]), seg(ctx, 3, 1), [0, 0, -0.05], 0.6, 0.9), 'moss']);
  out.push([merge([box(-0.22, -0.16, 0, 0.4, 0.38, 0.5), box(0.16, 0.22, 0, 0.4, 0.38, 0.5), box(-0.25, 0.25, 0.4, 0.48, 0.38, 0.5)]), 'stone']);
  out.push([opening(-0.16, 0.16, 0, 0.4, 0.44), 'shadow']);
  out.push([merge([new BoxGeometry(0.03, 0.3, 0.008).translate(0.4, 0.15, 0.5), new BoxGeometry(0.12, 0.02, 0.02).translate(0.4, 0.28, 0.5)]), 'metal']);
  return out;
});

// ---------- gates and monoliths (hero stands on them) ----------

/** Subterranean gate (103): rock hill with a dark arched cave mouth at the entrance, framed by timber. */
export const subGate = gen('landmark.sub-gate', { w: 3, h: 2, height: 1.6, gate: 0 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  caveHill(p, Math.max(p.height, PASSAGE.height + 0.2), rng, ctx, 'stone-dark', out, dark);
  const z = p.h / 2 - 0.5 - 0.4, half = PASSAGE.half + 0.04, h = PASSAGE.height + 0.08;
  out.push([merge([
    tube([p.gate - half, 0, z], [p.gate - half, h, z], 0.05, 0.045, 4),
    tube([p.gate + half, 0, z], [p.gate + half, h, z], 0.05, 0.045, 4),
    tube([p.gate - half - 0.08, h, z], [p.gate + half + 0.08, h, z], 0.05, 0.05, 4),
  ]), 'wood']);
  out.push([merge(dark), 'shadow']);
  return out;
});

const MONOLITH_STONE: MaterialKey[] = ['stone', 'stone-dark', 'sand-stone'];

/** Monolith (43 one-way entrance, 44 exit, 45 two-way): a stone arch around a glowing portal at the entrance. */
export const monolith = gen('landmark.monolith', { w: 1, h: 1, height: 1.9, gate: 0 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const half = PASSAGE.half + 0.06;
  const gz = p.h / 2 - 0.5;
  const H = Math.max(p.height, PASSAGE.height + 0.3);
  const stone = MONOLITH_STONE[((p.kind % 3) + 3) % 3];
  const zb = gz - 0.4; // the arch stands just behind the eye: the hero looks out through it
  out.push([merge([
    box(p.gate - half - 0.16, p.gate - half, 0, H * 0.85, zb - 0.08, zb + 0.08),
    box(p.gate + half, p.gate + half + 0.16, 0, H * 0.85, zb - 0.08, zb + 0.08),
    box(p.gate - half - 0.2, p.gate + half + 0.2, H * 0.85, H, zb - 0.1, zb + 0.1),
  ]), stone]);
  // the portal: a glowing disc in the arch's back plane
  out.push([new CylinderGeometry(half * 0.95, half * 0.95, 0.02, seg(ctx, 16, 8)).rotateX(Math.PI / 2).scale(1, (H * 0.8) / (half * 1.9), 1).translate(p.gate, H * 0.42, zb - 0.06), 'portal']);
  return out;
});

/** Garrison (33, 219): a stone wall across the footprint with a gatehouse over the entrance. */
export const garrison = gen('landmark.garrison', { w: 3, h: 1, height: 1.9, gate: 0 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const hi = ctx.detail === 'high';
  const stone: BufferGeometry[] = [], roofs: BufferGeometry[] = [];
  const z = p.h / 2 - 0.5, t = 0.16, wallH = p.height * 0.5;
  const g = p.gate, gh = PASSAGE.half + 0.06;
  const X0 = -p.w / 2 + 0.05, X1 = p.w / 2 - 0.05;
  if (p.kind % 2 === 1) {
    // vertical garrison (219): the wall runs north over the blocked tiles, a gate tower stands at the entrance tile's
    // north edge; the hero passes east–west across the entrance tile
    const zt = z - 0.5, Z0 = -p.h / 2 + 0.05;
    if (zt - Z0 > 0.1) {
      stone.push(box(g - t / 2, g + t / 2, 0, wallH, Z0, zt));
      if (hi) merlons(g, Z0, g, zt, wallH, t, stone);
    }
    tower(g, zt, 0.2, p.height * 0.8, p.height * 0.2, hi, stone, roofs);
    out.push([merge(stone), 'stone'], [merge(roofs), 'roof-tiles']);
    out.push(...flag(g, p.height * 0.8 + p.height * 0.2 - 0.05, zt, 0.35, hi));
    return out;
  }
  // the wall runs behind the eye's tile (north edge), the gatehouse straddles the passage
  const zw = z - 0.38;
  if (g - gh - X0 > 0.1) stone.push(box(X0, g - gh, 0, wallH, zw - t / 2, zw + t / 2));
  if (X1 - (g + gh) > 0.1) stone.push(box(g + gh, X1, 0, wallH, zw - t / 2, zw + t / 2));
  if (hi) {
    if (g - gh - X0 > 0.1) merlons(X0, zw, g - gh, zw, wallH, t, stone);
    if (X1 - (g + gh) > 0.1) merlons(g + gh, zw, X1, zw, wallH, t, stone);
  }
  for (const s of [-1, 1]) tower(g + s * (gh + 0.16), zw, 0.12, p.height * 0.75, p.height * 0.22, hi, stone, roofs);
  stone.push(box(g - gh, g + gh, PASSAGE.height + 0.05, Math.max(wallH + 0.2, PASSAGE.height + 0.35), zw - t / 2, zw + t / 2));
  out.push([merge(stone), 'stone'], [merge(roofs), 'roof-tiles']);
  out.push(...flag(g, Math.max(wallH + 0.2, PASSAGE.height + 0.35), zw, 0.35, hi));
  out.push([opening(g - gh, g + gh, 0, PASSAGE.height, zw - t / 2 - 0.01), 'shadow']);
  return out;
});

// ---------- towers, schools, temple ----------

/** Tower: 0 Marletto tower (23), 1 lighthouse (42, fire on top), 2 school of magic (47, domed tower with a hall). */
export const towerLandmark = gen('landmark.tower', { w: 2, h: 2, height: 2.6 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height, s = seg(ctx, 12, 6);
  const kind = ((p.kind % 3) + 3) % 3;
  if (kind === 0) {
    out.push([new CylinderGeometry(0.34, 0.42, H * 0.72, s).translate(0, H * 0.36, -0.1), 'stone']);
    out.push([new ConeGeometry(0.46, H * 0.28, s).translate(0, H * 0.86, -0.1), 'roof-tiles']);
    out.push([new BoxGeometry(0.7, 0.12, 0.7).translate(0, 0.06, 0.05), 'stone-dark']);
    dark.push(opening(-0.1, 0.1, 0, 0.36, 0.33));
    for (const y of [0.45, 0.65]) dark.push(opening(-0.05, 0.05, H * y, H * y + 0.14, 0.31));
  } else if (kind === 1) {
    out.push([new CylinderGeometry(0.22, 0.38, H * 0.72, s).translate(0, H * 0.36, 0), 'plaster']);
    out.push([new CylinderGeometry(0.3, 0.3, 0.05, s).translate(0, H * 0.72, 0), 'stone']);
    out.push([new CylinderGeometry(0.17, 0.17, H * 0.12, s, 1, true).translate(0, H * 0.78, 0), 'metal']);
    out.push([new ConeGeometry(0.12, H * 0.1, 6).translate(0, H * 0.78, 0), 'fire']);
    out.push([new ConeGeometry(0.24, H * 0.13, s).translate(0, H * 0.9, 0), 'roof-tiles']);
    dark.push(opening(-0.08, 0.08, 0, 0.32, 0.36));
    for (let i = 0; i < 4; i++) out.push([lump(rng.fork(`r${i}`), 1, [rng.range(-0.7, 0.7), 0.05, rng.range(-0.7, 0.7)], 0.15), 'stone']);
  } else {
    // school of magic: slender tower with a blue dome, a hall in front
    out.push([new CylinderGeometry(0.25, 0.3, H * 0.65, s).translate(0.35, H * 0.325, -0.35), 'plaster']);
    out.push([new SphereGeometry(0.3, s, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.35, H * 0.65, -0.35), 'gem-blue']);
    out.push([new ConeGeometry(0.03, H * 0.2, 5).translate(0.35, H * 0.65 + 0.38, -0.35), 'gold']);
    out.push([box(-0.85, 0.2, 0, H * 0.3, -0.3, 0.5), 'plaster']);
    out.push([gableRoof({ x0: -0.85, x1: 0.2, z0: -0.3, z1: 0.5 }, H * 0.3, H * 0.15), 'roof-tiles']);
    dark.push(opening(-0.43, -0.23, 0, H * 0.22, 0.503));
  }
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Redwood observatory (58): a giant tree with a wooden platform and a lookout hut in the crown. */
export const observatory = gen('landmark.observatory', { w: 2, h: 2, height: 3 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height, s = seg(ctx, 10, 6);
  out.push([new CylinderGeometry(0.2, 0.34, H * 0.62, s).translate(0, H * 0.31, 0), 'bark']);
  const roots: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    roots.push(tube([0, 0.3, 0], [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6], 0.12, 0.05, 4));
  }
  out.push([merge(roots), 'bark']);
  out.push([new CylinderGeometry(0.62, 0.62, 0.05, s).translate(0, H * 0.55, 0), 'wood']);
  out.push([box(-0.25, 0.25, H * 0.575, H * 0.69, -0.25, 0.25), 'wood']);
  out.push([new ConeGeometry(0.36, H * 0.1, 4).rotateY(Math.PI / 4).translate(0, H * 0.74, 0), 'roof-tiles']);
  const crown: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    crown.push(lumpyBlob(waveNoise(rng.fork(`c${i}`), 4, [1, 3]), waveNoise(rng.fork(`f${i}`), 4, [5, 9]), seg(ctx, 2, 1), [Math.cos(a) * 0.35, H * 0.82, Math.sin(a) * 0.35], 0.42, 0.8));
  }
  out.push([merge(crown), 'needles']);
  // ladder up the trunk
  const ladder: BufferGeometry[] = [tube([-0.08, 0, 0.36], [-0.08, H * 0.55, 0.22], 0.012, 0.012, 3), tube([0.08, 0, 0.36], [0.08, H * 0.55, 0.22], 0.012, 0.012, 3)];
  out.push([merge(ladder), 'wood']);
  return out;
});

/** School: 0 school of war (107, hall with a training yard), 1 war machine factory (106, workshop, chimney, ballista). */
export const school = gen('landmark.school', { w: 3, h: 2, height: 1.6 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height, hi = ctx.detail === 'high';
  const x0 = -p.w / 2 + 0.15, x1 = 0.25, z0 = -p.h / 2 + 0.15, z1 = p.h / 2 - 0.35;
  const wallH = H * 0.45;
  if (p.kind % 2 === 0) {
    const stone: BufferGeometry[] = [box(x0, x1, 0, wallH, z0, z1)];
    if (hi) merlons(x0, z1, x1, z1, wallH, 0.08, stone);
    out.push([merge(stone), 'stone']);
    const roofs: BufferGeometry[] = [];
    tower(x0 + 0.15, z0 + 0.15, 0.17, H * 0.8, H * 0.2, hi, stone, roofs);
    out.push([merge(stone.slice(-1)), 'stone'], [merge(roofs), 'roof-tiles']);
    dark.push(opening((x0 + x1) / 2 - 0.12, (x0 + x1) / 2 + 0.12, 0, wallH * 0.6, z1 + 0.003));
    // training yard: fence and dummies
    const fence: BufferGeometry[] = [];
    const fx0 = x1 + 0.15, fx1 = p.w / 2 - 0.1;
    for (const z of [z0 + 0.1, p.h / 2 - 0.1]) fence.push(tube([fx0, 0.2, z], [fx1, 0.2, z], 0.012, 0.012, 3));
    for (let i = 0; i <= 3; i++) for (const z of [z0 + 0.1, p.h / 2 - 0.1]) fence.push(tube([fx0 + ((fx1 - fx0) * i) / 3, 0, z], [fx0 + ((fx1 - fx0) * i) / 3, 0.25, z], 0.015, 0.015, 3));
    for (const dz of [-0.2, 0.3]) fence.push(tube([(fx0 + fx1) / 2, 0, dz], [(fx0 + fx1) / 2, 0.5, dz], 0.02, 0.02, 4));
    out.push([merge(fence), 'wood']);
    for (const dz of [-0.2, 0.3]) out.push([new SphereGeometry(0.08, 6, 4).scale(1, 1.5, 0.8).translate((fx0 + fx1) / 2, 0.42, dz), 'leaves-dead']);
    out.push(...flag(x0 + 0.15, H * 0.8 + H * 0.2 - 0.05, z0 + 0.15, 0.3, hi));
  } else {
    out.push([box(x0, x1, 0, wallH, z0, z1), 'wood']);
    out.push([gableRoof({ x0, x1, z0, z1 }, wallH, H * 0.25), 'roof-tiles']);
    out.push([box(x0 + 0.1, x0 + 0.3, 0, H * 0.95, z0 + 0.1, z0 + 0.3), 'stone']);
    dark.push(opening((x0 + x1) / 2 - 0.18, (x0 + x1) / 2 + 0.18, 0, wallH * 0.75, z1 + 0.003));
    // ballista in the yard
    const bx = p.w / 2 - 0.55, bz = 0.2;
    out.push([merge([box(bx - 0.25, bx + 0.25, 0.08, 0.16, bz - 0.06, bz + 0.06), tube([bx, 0.16, bz], [bx, 0.32, bz - 0.1], 0.025, 0.02, 4), tube([bx - 0.25, 0.32, bz - 0.1], [bx + 0.25, 0.32, bz - 0.1], 0.02, 0.02, 4)]), 'wood']);
    const wheels: BufferGeometry[] = [];
    for (const dx of [-0.2, 0.2]) for (const dz of [-0.08, 0.08]) wheels.push(new CylinderGeometry(0.07, 0.07, 0.03, 8).rotateX(Math.PI / 2).translate(bx + dx, 0.07, bz + dz));
    out.push([merge(wheels), 'metal']);
    for (let i = 0; i < 2; i++) out.push([new CylinderGeometry(0.08, 0.08, 0.2, 8).translate(x1 + 0.2 + i * 0.2, 0.1, z1 + 0.15), 'wood']);
  }
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Temple (96): a columned temple on steps with a gable roof and a dark sanctum. */
export const temple = gen('landmark.temple', { w: 2, h: 2, height: 1.6 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const X = p.w / 2 - 0.15, Z = p.h / 2 - 0.15;
  out.push([merge([box(-X, X, 0, 0.06, -Z, Z), box(-X + 0.06, X - 0.06, 0.06, 0.12, -Z + 0.06, Z - 0.06)]), 'stone']);
  const cols: BufferGeometry[] = [];
  const colH = H * 0.5, n = Math.max(3, Math.round(p.w * 2));
  for (let i = 0; i < n; i++) {
    const x = -X + 0.15 + ((2 * X - 0.3) * i) / (n - 1);
    cols.push(column(x, Z - 0.15, 0.05, colH, ctx).translate(0, 0.12, 0));
  }
  out.push([merge(cols), 'plaster']);
  out.push([box(-X + 0.15, X - 0.15, 0.12, 0.12 + colH, -Z + 0.15, Z - 0.35), 'plaster']);
  out.push([opening(-0.15, 0.15, 0.12, 0.12 + colH * 0.75, Z - 0.347), 'shadow']);
  out.push([box(-X + 0.05, X - 0.05, 0.12 + colH, 0.12 + colH + 0.08, -Z + 0.1, Z - 0.05), 'plaster']);
  out.push([gableRoof({ x0: -X + 0.05, x1: X - 0.05, z0: -Z + 0.1, z1: Z - 0.05 }, 0.2 + colH, H * 0.2, 0.03), 'roof-tiles']);
  return out;
});

// ---------- ships ----------

/** Shipwreck (85, derelict ship 24): a broken hull lying askew, a snapped mast and scattered planks. */
export const shipwreck = gen('landmark.shipwreck', { w: 3, h: 2, height: 1.4 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const l = p.w * 0.8, b = Math.min(0.8, p.h * 0.45);
  // the open hull lies heeled over on its side, half sunk in the ground; ribs stick out of the broken stern
  out.push([hull(0, -0.12, 0, l, b, 0.42, ctx).rotateX(0.55).rotateY(0.2), 'wood']);
  const ribs: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const x = -l * 0.5 - 0.05 - i * 0.1;
    if (x < -p.w / 2 + 0.1) break;
    ribs.push(new TorusGeometry(b * 0.42, 0.025, 3, seg(ctx, 8, 5), Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).rotateX(0.55).translate(x + l * 0.2, 0.28, 0.02));
  }
  if (ribs.length) out.push([merge(ribs), 'wood']);
  out.push([tube([-l * 0.1, 0.3, 0.1], [-l * 0.35, p.height * 0.95, -0.3], 0.04, 0.03, 5), 'wood']);
  out.push([new PlaneGeometry(0.4, 0.35).rotateY(0.3).rotateZ(0.2).translate(-l * 0.3, p.height * 0.65, -0.22), 'hide-light']);
  const planks: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) planks.push(new BoxGeometry(0.4, 0.025, 0.08).rotateY(rng.range(0, Math.PI)).translate(rng.range(-l / 2, l / 2), 0.02, rng.range(0.3, p.h / 2 - 0.1)));
  out.push([merge(planks), 'wood']);
  return out;
});

/** Shipyard (87): a jetty, a hull on the slipway with ribs showing, a workshop. */
export const shipyard = gen('landmark.shipyard', { w: 3, h: 2, height: 1.5 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const hi = ctx.detail === 'high';
  const x0 = -p.w / 2 + 0.15, x1 = -p.w / 2 + 1.0, z0 = -p.h / 2 + 0.15, z1 = z0 + 0.75;
  const wallH = p.height * 0.38;
  out.push([box(x0, x1, 0, wallH, z0, z1), 'wood']);
  out.push([gableRoof({ x0, x1, z0, z1 }, wallH, p.height * 0.25), 'roof-tiles']);
  dark.push(opening((x0 + x1) / 2 - 0.1, (x0 + x1) / 2 + 0.1, 0, wallH * 0.7, z1 + 0.003));
  // slipway with a half-built hull: keel, ribs
  const sx = 0.45, l = Math.min(1.5, p.w - 1.3);
  out.push([merge([box(sx - l / 2, sx + l / 2, 0, 0.06, -0.2, 0.2), tube([sx - l / 2, 0.08, 0], [sx + l / 2, 0.08, 0], 0.03, 0.03, 4)]), 'wood']);
  const ribs: BufferGeometry[] = [];
  const n = hi ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const x = sx - l * 0.4 + (l * 0.8 * i) / (n - 1);
    ribs.push(new TorusGeometry(0.3, 0.03, 3, seg(ctx, 8, 5), Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(x, 0.38, 0));
  }
  out.push([merge(ribs), 'wood']);
  // the planking is done over the rear half
  out.push([hull(sx - l * 0.2, 0.08, 0, l * 0.55, 0.6, 0.3, ctx), 'wood']);
  // jetty along the front
  const planks: BufferGeometry[] = [box(-p.w / 2 + 0.1, p.w / 2 - 0.1, 0.06, 0.1, p.h / 2 - 0.35, p.h / 2 - 0.05)];
  for (let i = 0; i < 5; i++) planks.push(tube([-p.w / 2 + 0.2 + ((p.w - 0.4) * i) / 4, -0.05, p.h / 2 - 0.1], [-p.w / 2 + 0.2 + ((p.w - 0.4) * i) / 4, 0.12, p.h / 2 - 0.1], 0.03, 0.03, 4));
  out.push([merge(planks), 'wood']);
  out.push(...flag((x0 + x1) / 2, wallH + p.height * 0.25 - 0.05, (z0 + z1) / 2, 0.3, hi));
  out.push([merge(dark), 'shadow']);
  return out;
});

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [
  bank, windmill, waterWheel, witchHut, scholar, survivor, mercCamp, keyTent, faerieRing, tomb,
  subGate, monolith, garrison, towerLandmark, observatory, school, temple, shipwreck, shipyard,
];
