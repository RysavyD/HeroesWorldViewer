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
import { BoxGeometry, BufferAttribute, CircleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { box, gableRoof, house, merlons, opening, PASSAGE, tower, type Part } from './buildings.ts';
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

// ---------- remaining visitables on the reference views (T66) ----------

/** A small market stall: four posts, a sloping cloth canopy, a counter with goods. */
function stall(x: number, z: number, w: number, d: number, h: number, canopy: MaterialKey, _ctx: ModelContext, out: Part[], rng: Rng): void {
  const posts: BufferGeometry[] = [];
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) posts.push(tube([x + dx * w / 2, 0, z + dz * d / 2], [x + dx * w / 2, dz < 0 ? h : h * 0.85, z + dz * d / 2], 0.02, 0.02, 4));
  posts.push(box(x - w / 2, x + w / 2, h * 0.32, h * 0.38, z + d / 2 - 0.12, z + d / 2 + 0.02));
  out.push([merge(posts), 'wood']);
  const roof = new PlaneGeometry(w + 0.1, d + 0.12).rotateX(-Math.PI / 2 + Math.atan2(h * 0.15, d)).translate(x, h * 0.93, z);
  out.push([twoSided(roof), canopy]);
  const goods: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) goods.push(new BoxGeometry(0.1, 0.08, 0.08).translate(x - w / 3 + (i * w) / 3 + rng.range(-0.03, 0.03), h * 0.42, z + d / 2 - 0.05));
  out.push([merge(goods), rng.pick(['gold', 'cloth', 'sulfur'] as MaterialKey[])]);
}

function crates(x: number, z: number, n: number, rng: Rng, out: Part[]): void {
  const g: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const s = rng.range(0.12, 0.18);
    g.push(new BoxGeometry(s, s, s).rotateY(rng.range(0, 1)).translate(x + rng.range(-0.15, 0.15), s / 2 + (i === n - 1 && n > 2 ? 0.15 : 0), z + rng.range(-0.12, 0.12)));
  }
  out.push([merge(g), 'wood']);
}

/** Boat (8): a hull with a mast and a square sail, floating (catalog `float`). */
export const boat = gen('landmark.boat', { w: 2, h: 1, height: 1.4 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const l = Math.min(1.8, p.w * 0.9), b = Math.min(0.55, p.h * 0.55);
  out.push([hull(0, 0, 0, l, b, 0.25, ctx), 'wood']);
  out.push([box(-l * 0.32, l * 0.32, 0.2, 0.24, -b * 0.32, b * 0.32), 'wood']);
  out.push([merge([tube([0, 0.2, 0], [0, p.height * 0.95, 0], 0.025, 0.018, 5), tube([0, p.height * 0.82, -b * 0.6], [0, p.height * 0.82, b * 0.6], 0.012, 0.012, 3)]), 'wood']);
  const sail = new PlaneGeometry(b * 1.1, p.height * 0.48, 1, 1).rotateY(Math.PI / 2).translate(0.02, p.height * 0.57, 0);
  out.push([twoSided(sail), 'hide-light']);
  return out;
});

/** Whirlpool (111): concentric foaming rings around a dark funnel on the water. */
export const whirlpool = gen('landmark.whirlpool', { w: 2, h: 2, height: 0.2 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const R = Math.min(p.w, p.h) * 0.45;
  out.push([new ConeGeometry(R * 0.35, 0.12, seg(ctx, 16, 8), 1, true).rotateX(Math.PI).translate(0, 0.02, 0), 'shadow']);
  const rings: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const r = R * (0.38 + i * 0.2);
    rings.push(new TorusGeometry(r, 0.025 + i * 0.006, 3, seg(ctx, 24, 10), Math.PI * rng.range(1.2, 1.7)).rotateX(Math.PI / 2).rotateY(i * 1.3).translate(0, 0.04 + i * 0.03, 0));
  }
  out.push([merge(rings), 'snow']);
  out.push([new CylinderGeometry(R, R * 0.95, 0.02, seg(ctx, 24, 10)).translate(0, 0.01, 0), 'water-still']);
  return out;
});

/** Altar of sacrifice (2): a stepped stone altar with a fire bowl and two braziers. */
export const altar = gen('landmark.altar', { w: 2, h: 1, height: 1.1 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  out.push([merge([box(-0.5, 0.5, 0, 0.1, -0.35, 0.35), box(-0.38, 0.38, 0.1, 0.2, -0.27, 0.27), box(-0.26, 0.26, 0.2, H * 0.48, -0.18, 0.18)]), 'stone-dark']);
  out.push([new CylinderGeometry(0.16, 0.09, 0.08, seg(ctx, 10, 6)).translate(0, H * 0.52, 0), 'metal']);
  out.push([new ConeGeometry(0.1, H * 0.32, 6).translate(0, H * 0.56 + H * 0.16, 0), 'fire']);
  for (const x of [-0.75, 0.75]) {
    if (Math.abs(x) > p.w / 2 - 0.1) continue;
    out.push([merge([tube([x, 0, 0.1], [x, H * 0.45, 0.1], 0.025, 0.02, 4), new CylinderGeometry(0.07, 0.04, 0.06, 6).translate(x, H * 0.47, 0.1)]), 'metal']);
    out.push([new ConeGeometry(0.045, 0.16, 5).translate(x, H * 0.58, 0.1), 'fire']);
  }
  return out;
});

/** Cover of darkness (15): a ring of dark standing stones around a black, cloud-like orb on a pillar. */
export const coverDarkness = gen('landmark.cover-darkness', { w: 1, h: 1, height: 1.2 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  stoneRing(0, 0, 0.36, 6, 0.09, rng, 'stone-dark', out);
  out.push([new CylinderGeometry(0.06, 0.1, H * 0.55, seg(ctx, 6, 4)).translate(0, H * 0.275, 0), 'stone-dark']);
  const cloud: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) cloud.push(lump(rng.fork(`c${i}`), seg(ctx, 1, 0), [rng.range(-0.08, 0.08), H * 0.72 + rng.range(-0.05, 0.08), rng.range(-0.08, 0.08)], 0.16 - i * 0.02, 0.9));
  out.push([merge(cloud), 'hide-dark']);
  return out;
});

/** Den of thieves (97): a rocky hideout with a dark mouth at the entrance, barrels and a lantern. */
export const denThieves = gen('landmark.den-thieves', { w: 3, h: 2, height: 1.2, gate: 0 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  caveHill(p, p.height * 0.95, rng, ctx, 'stone', out, dark);
  const side = p.gate > 0 ? -1 : 1;
  const bx = p.gate + side * (PASSAGE.half + 0.3);
  if (Math.abs(bx) < p.w / 2 - 0.15) {
    const barrels: BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) barrels.push(new CylinderGeometry(0.09, 0.08, 0.22, seg(ctx, 8, 5)).translate(bx + side * i * 0.2, 0.11, p.h / 2 - 0.35));
    out.push([merge(barrels), 'wood']);
  }
  out.push([merge([tube([p.gate + PASSAGE.half + 0.08, 0, p.h / 2 - 0.85], [p.gate + PASSAGE.half + 0.08, PASSAGE.height + 0.05, p.h / 2 - 0.85], 0.02, 0.02, 3)]), 'wood']);
  out.push([new SphereGeometry(0.04, 5, 4).translate(p.gate + PASSAGE.half + 0.08, PASSAGE.height + 0.1, p.h / 2 - 0.85), 'fire']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Black market (7): two stalls under dark cloth, crates and a lamp post. */
export const blackMarket = gen('landmark.black-market', { w: 3, h: 2, height: 1.1 }, (p, rng, ctx) => {
  const out: Part[] = [];
  stall(-0.55, -0.1, 0.8, 0.6, p.height * 0.9, 'hide-dark', ctx, out, rng.fork('a'));
  stall(0.6, -0.25, 0.7, 0.5, p.height * 0.8, 'cloth', ctx, out, rng.fork('b'));
  crates(0.2, 0.5, 3, rng.fork('c'), out);
  out.push([tube([-1.1, 0, 0.55], [-1.1, p.height * 0.9, 0.55], 0.02, 0.018, 4), 'metal']);
  out.push([new SphereGeometry(0.05, 6, 4).translate(-1.1, p.height * 0.92, 0.55), 'fire']);
  return out;
});

/** Pillar of fire (60): a carved stone column with a burning bowl on top. */
export const pillarFire = gen('landmark.pillar-fire', { w: 1, h: 1, height: 1.6 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  out.push([column(0, 0, 0.12, H * 0.62, ctx), 'stone']);
  out.push([new CylinderGeometry(0.2, 0.12, 0.1, seg(ctx, 10, 6)).translate(0, H * 0.67, 0), 'metal']);
  out.push([merge([new ConeGeometry(0.15, H * 0.3, 7).translate(0, H * 0.85, 0), new ConeGeometry(0.08, H * 0.2, 5).translate(0.06, H * 0.82, 0.04)]), 'fire']);
  return out;
});

/** Prison (62): a squat stone block house with a barred window and a heavy door. */
export const prison = gen('landmark.prison', { w: 2, h: 1, height: 1.2 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const X = Math.min(0.75, p.w / 2 - 0.1), Z = Math.min(0.4, p.h / 2 - 0.08), H = p.height;
  out.push([box(-X, X, 0, H * 0.62, -Z, Z), 'stone-dark']);
  out.push([merge([box(-X - 0.04, X + 0.04, H * 0.62, H * 0.7, -Z - 0.04, Z + 0.04)]), 'stone']);
  if (ctx.detail === 'high') {
    const m: BufferGeometry[] = [];
    merlons(-X, Z, X, Z, H * 0.7, 0.08, m);
    merlons(-X, -Z, X, -Z, H * 0.7, 0.08, m);
    out.push([merge(m), 'stone']);
  }
  out.push([opening(-0.12, 0.12, 0, H * 0.4, Z + 0.003), 'shadow']);
  out.push([box(-0.13, 0.13, 0, H * 0.4, Z, Z + 0.02), 'wood']);
  const wx = X * 0.6;
  out.push([opening(wx - 0.1, wx + 0.1, H * 0.3, H * 0.48, Z + 0.003), 'shadow']);
  const bars: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) bars.push(tube([wx - 0.075 + i * 0.05, H * 0.3, Z + 0.01], [wx - 0.075 + i * 0.05, H * 0.48, Z + 0.01], 0.008, 0.008, 3));
  out.push([merge(bars), 'metal']);
  return out;
});

/** Trading post (99, snowy 221): a merchant's house, a stall with goods, crates and scales. */
export const tradingPost = gen('landmark.trading-post', { w: 3, h: 2, height: 1.4 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  house({ x0: -p.w / 2 + 0.12, x1: -p.w / 2 + 1.1, z0: -p.h / 2 + 0.12, z1: -p.h / 2 + 0.85 }, p.height * 0.45, p.height * 0.3, 'plaster', 'roof-tiles', rng, out, dark);
  stall(0.5, -0.2, 0.8, 0.55, p.height * 0.75, 'cloth', ctx, out, rng.fork('s'));
  crates(-0.4, 0.55, 3, rng.fork('c'), out);
  out.push([merge([tube([0.9, 0, 0.55], [0.9, 0.45, 0.55], 0.015, 0.015, 3), tube([0.75, 0.45, 0.55], [1.05, 0.45, 0.55], 0.01, 0.01, 3)]), 'metal']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Sand pit (149): a sunken patch of loose sand with a rim of stones. */
export const sandPit = gen('landmark.sand-pit', { w: 2, h: 1, height: 0.2 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const rx = p.w * 0.42, rz = p.h * 0.42;
  out.push([new CylinderGeometry(1, 1, 0.03, seg(ctx, 20, 10)).scale(rx, 1, rz).translate(0, 0.015, 0), 'sand']);
  out.push([new CylinderGeometry(1, 1, 0.01, seg(ctx, 20, 10)).scale(rx * 0.45, 1, rz * 0.45).translate(0, 0.035, 0), 'soil']);
  const g: BufferGeometry[] = [];
  const n = seg(ctx, 10, 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.push(lump(rng.fork(`r${i}`), 0, [Math.cos(a) * rx * 0.92, 0.06, Math.sin(a) * rz * 0.85], 0.1 * rng.range(0.8, 1.2), 0.7));
  }
  out.push([merge(g), 'sand-stone']);
  return out;
});

/** Freelancer's guild (213): a timber hall with a hanging sign, a weapon rack and a banner. */
export const freelancersGuild = gen('landmark.freelancers-guild', { w: 2, h: 2, height: 1.5 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const X = p.w / 2 - 0.12, Z = p.h / 2 - 0.12;
  house({ x0: -X, x1: X * 0.5, z0: -Z, z1: Z * 0.35 }, p.height * 0.45, p.height * 0.35, 'wood', 'roof-tiles', rng, out, dark);
  out.push([merge([tube([X * 0.6, 0, Z * 0.6], [X * 0.6, p.height * 0.5, Z * 0.6], 0.02, 0.02, 4), tube([X * 0.6, p.height * 0.5, Z * 0.6], [X * 0.6 - 0.25, p.height * 0.5, Z * 0.6], 0.015, 0.015, 3)]), 'wood']);
  out.push([box(X * 0.6 - 0.22, X * 0.6 - 0.04, p.height * 0.3, p.height * 0.46, Z * 0.6 - 0.01, Z * 0.6 + 0.01), 'gold']);
  const rack: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) rack.push(tube([-X + 0.15 + i * 0.12, 0, Z - 0.05], [-X + 0.17 + i * 0.12, p.height * 0.4, Z - 0.1], 0.01, 0.008, 3));
  out.push([merge(rack), 'metal']);
  out.push(...flag(X * 0.2, p.height * 0.45 + p.height * 0.35 - 0.1, -Z * 0.3, 0.3, ctx.detail === 'high'));
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Quest guard (215): a stone gateway closed by a portcullis, a guard standing beside it. */
export const questGuard = gen('landmark.quest-guard', { w: 1, h: 1, height: 1.6 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height, X = Math.min(0.42, p.w / 2 - 0.05);
  out.push([merge([box(-X, -X + 0.14, 0, H * 0.8, -0.12, 0.12), box(X - 0.14, X, 0, H * 0.8, -0.12, 0.12), box(-X, X, H * 0.8, H * 0.95, -0.14, 0.14)]), 'stone']);
  const bars: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) bars.push(tube([-X + 0.2 + i * ((2 * X - 0.4) / 3), 0, 0], [-X + 0.2 + i * ((2 * X - 0.4) / 3), H * 0.8, 0], 0.012, 0.012, 3));
  bars.push(tube([-X + 0.14, H * 0.4, 0], [X - 0.14, H * 0.4, 0], 0.012, 0.012, 3));
  out.push([merge(bars), 'metal']);
  figure(X * 0.5, 0.3, H * 0.5, 'cloth', ctx, out, true);
  return out;
});

/** Wagon (105): an abandoned cart with a plank bed, four spoked wheels, a shaft on the ground and a sack of goods. */
export const wagon = gen('landmark.wagon', { w: 2, h: 1, height: 0.9 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const l = Math.min(1.3, p.w * 0.6), b = Math.min(0.5, p.h * 0.5), r = 0.2;
  const bed: BufferGeometry[] = [box(-l / 2, l / 2, r + 0.02, r + 0.07, -b / 2, b / 2)];
  for (const s of [-1, 1]) bed.push(box(-l / 2, l / 2, r + 0.07, r + 0.24, s * b / 2 - 0.02, s * b / 2 + 0.02));
  bed.push(box(-l / 2 - 0.02, -l / 2 + 0.02, r + 0.07, r + 0.24, -b / 2, b / 2));
  // shaft resting on the ground in front (east)
  for (const s of [-1, 1]) bed.push(tube([l / 2, r + 0.04, s * b * 0.3], [l / 2 + 0.55, 0.03, s * b * 0.25], 0.018, 0.018, 4));
  out.push([merge(bed), 'wood']);
  const wheels: BufferGeometry[] = [];
  for (const x of [-l * 0.32, l * 0.32]) {
    for (const s of [-1, 1]) {
      const z = s * (b / 2 + 0.04);
      wheels.push(new TorusGeometry(r, 0.022, 4, seg(ctx, 14, 8)).translate(x, r, z));
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        wheels.push(tube([x - Math.cos(a) * r, r - Math.sin(a) * r, z], [x + Math.cos(a) * r, r + Math.sin(a) * r, z], 0.01, 0.01, 3));
      }
    }
  }
  out.push([merge(wheels), 'wood']);
  out.push([lump(rng, 1, [-l * 0.15, r + 0.17, 0], 0.13), 'hide-light']);
  crates(l * 0.2, 0, 2, rng, out);
  out[out.length - 1][0].translate(0, r + 0.07, 0);
  return out;
});

/**
 * Warehouse (HotA 142, T85): a stone-footed timber storehouse with a wide door, crates beside it and a heap of its
 * resource in front — `kind` 0 wood, 1 mercury, 2 ore, 3 sulfur, 4 crystal, 5 gems, 6 gold (the subtype).
 */
export const warehouse = gen('landmark.warehouse', { w: 2, h: 2, height: 1.4 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const r = { x0: -p.w / 2 + 0.1, x1: p.w / 2 - 0.1, z0: -p.h / 2 + 0.1, z1: p.h / 2 - 0.55 };
  const wallH = p.height * 0.5;
  out.push([box(r.x0, r.x1, 0, 0.12, r.z0, r.z1), 'stone']);
  out.push([box(r.x0 + 0.03, r.x1 - 0.03, 0.12, wallH, r.z0 + 0.03, r.z1 - 0.03), 'wood']);
  out.push([gableRoof({ x0: r.x0 + 0.03, x1: r.x1 - 0.03, z0: r.z0 + 0.03, z1: r.z1 - 0.03 }, wallH, p.height * 0.35), 'roof-thatch']);
  dark.push(opening(-0.22, 0.22, 0.12, wallH * 0.85, r.z1 - 0.03 + 0.004));
  crates(r.x0 + 0.25, r.z1 + 0.2, 3, rng.fork('c'), out);
  const kind = Math.max(0, Math.min(6, Math.round(p.kind)));
  for (const [g, m] of resourceHeap(kind, 0.5, p.height * 0.3, rng.fork('r'), ctx)) out.push([g.translate(0.35, 0, r.z1 + 0.25), m]);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Dark arched opening facing +Z at `z`: half width `w`, from `y0` up to the crown `y1`. */
function arch(w: number, y0: number, y1: number, z: number, ctx: ModelContext): BufferGeometry {
  const spring = Math.max(y0, y1 - w);
  return merge([
    opening(-w, w, y0, spring, z),
    new CircleGeometry(w, seg(ctx, 8, 4), 0, Math.PI).scale(1, (y1 - spring) / w, 1).translate(0, spring, z),
  ]);
}

/**
 * Colosseum of the Magi (HotA 144:2, T90): an oval amphitheatre of arcaded stone, two tiers of dark arches, the top
 * broken away along one side; a sand arena inside with a glowing crystal on an altar and a gap in the wall to the south.
 */
export const colosseum = gen('landmark.colosseum', { w: 3, h: 2, height: 1.6 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const rx = p.w / 2 - 0.12, rz = p.h / 2 - 0.12;
  const H = p.height * 0.82, t = 0.14;
  const n = seg(ctx, 20, 12);
  const wall: BufferGeometry[] = [], piers: BufferGeometry[] = [];
  // the ruined side: the wall drops towards one point of the ring
  const ruin = rng.range(-Math.PI * 0.9, -Math.PI * 0.1);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    // entrance gap facing south (+Z, angle π/2)
    if (Math.abs(a - Math.PI / 2) < Math.PI / n * 1.2) continue;
    const c = [Math.cos(a) * rx, Math.sin(a) * rz];
    // tangent length of the segment on the ellipse
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const len = Math.hypot(Math.cos(a1) * rx - Math.cos(a0) * rx, Math.sin(a1) * rz - Math.sin(a0) * rz) + 0.01;
    const yaw = Math.PI - Math.atan2(Math.cos(a) * rz, -Math.sin(a) * rx); // segment along the tangent, +Z face outwards
    const d = Math.abs(Math.atan2(Math.sin(a - ruin), Math.cos(a - ruin)));
    const h = H * (d < 0.9 ? 0.45 + 0.55 * (d / 0.9) * rng.range(0.8, 1) : 1);
    const place = (g: BufferGeometry) => g.rotateY(yaw).translate(c[0], 0, c[1]);
    wall.push(place(box(-len / 2, len / 2, 0, h, -t / 2, t / 2)));
    piers.push(place(box(-len / 2 - 0.015, -len / 2 + 0.04, 0, h + 0.03, -t / 2 - 0.02, t / 2 + 0.02)));
    // arches: two tiers on the outer face (the upper only where the wall still stands), one on the inner
    const w = len * 0.28;
    dark.push(place(arch(w, 0.03, H * 0.38, t / 2 + 0.003, ctx)));
    if (h > H * 0.82) dark.push(place(arch(w * 0.85, H * 0.52, H * 0.78, t / 2 + 0.003, ctx)));
    dark.push(place(arch(w, 0.03, H * 0.3, t / 2 + 0.003, ctx).rotateY(Math.PI)));
  }
  out.push([merge(wall), 'sand-stone']);
  out.push([merge(piers), 'stone']);
  // cornice between the tiers, open over the entrance
  const gap = (Math.PI / n) * 1.2;
  const band = new TorusGeometry(1, 0.035, 3, seg(ctx, 32, 16), Math.PI * 2 - 2 * gap).rotateZ(Math.PI / 2 + gap).rotateX(Math.PI / 2).scale(rx + t / 2 + 0.01, 1, rz + t / 2 + 0.01).translate(0, H * 0.45, 0);
  out.push([band, 'stone']);
  // arena floor, altar with the crystal
  out.push([new CylinderGeometry(1, 1, 0.03, seg(ctx, 24, 12)).scale(rx - t / 2, 1, rz - t / 2).translate(0, 0.015, 0), 'sand']);
  out.push([merge([new BoxGeometry(0.28, 0.12, 0.28).translate(0, 0.06, -0.05), new BoxGeometry(0.2, 0.1, 0.2).translate(0, 0.17, -0.05)]), 'marble']);
  out.push([new IcosahedronGeometry(0.1, 0).scale(0.7, 1.4, 0.7).translate(0, 0.34, -0.05), 'crystal']);
  // fallen blocks under the ruined side
  const rubble: BufferGeometry[] = [];
  for (let i = 0; i < seg(ctx, 5, 3); i++) {
    const a = ruin + rng.range(-0.5, 0.5), r = 1 + rng.range(0.05, 0.2);
    rubble.push(new BoxGeometry(0.1, 0.07, 0.08).rotateY(rng.range(0, 3)).translate(Math.cos(a) * rx * r, 0.035, Math.sin(a) * rz * r));
  }
  out.push([merge(rubble), 'sand-stone']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/**
 * Junkman (HotA 144:7, T90): a patched lean-to shack of planks, a heap of junk in front of it (barrels, a cart wheel,
 * crates, scrap metal, an old pot) and a lantern on a crooked pole.
 */
export const junkman = gen('landmark.junkman', { w: 2, h: 2, height: 1.2 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height;
  const x0 = -p.w / 2 + 0.12, x1 = x0 + p.w * 0.55, z0 = -p.h / 2 + 0.12, z1 = z0 + p.h * 0.45;
  const back = H * 0.78, front = H * 0.5;
  // walls of planks (slightly uneven), a single-slope roof falling to the front
  const planks: BufferGeometry[] = [box(x0, x1, 0, back, z0, z0 + 0.05), box(x0, x0 + 0.05, 0, front, z0, z1), box(x1 - 0.05, x1, 0, front, z0, z1)];
  const nb = seg(ctx, 7, 4);
  for (let i = 0; i < nb; i++) {
    const a = x0 + ((x1 - x0) * i) / nb, b = a + (x1 - x0) / nb - 0.008;
    if (i === Math.floor(nb / 2) || i === Math.floor(nb / 2) - 1) continue; // the doorway, two planks wide
    planks.push(box(a, b, 0, front * rng.range(0.92, 1), z1 - 0.05, z1));
  }
  out.push([merge(planks), 'wood']);
  const m = (x1 - x0) / nb;
  const dx = x0 + (Math.floor(nb / 2) - 1) * m;
  dark.push(opening(dx, dx + 2 * m, 0, front * 0.9, z1 - 0.045));
  const roof = new BoxGeometry(x1 - x0 + 0.16, 0.03, z1 - z0 + 0.18).rotateX(Math.atan2(back - front, z1 - z0)).translate((x0 + x1) / 2, (back + front) / 2 + 0.02, (z0 + z1) / 2);
  out.push([roof, 'roof-dark']);
  // patches on the roof
  const patch: BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) patch.push(new BoxGeometry(0.18, 0.01, 0.14).rotateX(Math.atan2(back - front, z1 - z0)).translate(rng.range(x0 + 0.15, x1 - 0.15), (back + front) / 2 + 0.045, (z0 + z1) / 2 + rng.range(-0.1, 0.1)));
  out.push([merge(patch), 'hide-light']);
  // the junk heap to the east and front
  const hx = x1 + 0.3, hz = z1 + 0.15;
  out.push([lump(rng.fork('heap'), 1, [hx, 0.02, hz], 0.32, 0.4), 'soil']);
  const barrels: BufferGeometry[] = [];
  barrels.push(new CylinderGeometry(0.09, 0.08, 0.24, seg(ctx, 10, 6)).translate(hx - 0.25, 0.12, hz + 0.25));
  barrels.push(new CylinderGeometry(0.09, 0.08, 0.24, seg(ctx, 10, 6)).rotateZ(Math.PI / 2).rotateY(rng.range(0, 1)).translate(hx + 0.2, 0.1, hz + 0.3));
  out.push([merge(barrels), 'wood']);
  const scrap: BufferGeometry[] = [
    new TorusGeometry(0.17, 0.018, 4, seg(ctx, 14, 8)).rotateX(0.35).rotateY(0.6).translate(hx + 0.05, 0.2, hz - 0.15),
    new TorusGeometry(0.092, 0.01, 3, seg(ctx, 10, 6)).rotateX(Math.PI / 2).translate(hx - 0.25, 0.2, hz + 0.25),
    new BoxGeometry(0.22, 0.02, 0.12).rotateZ(0.5).rotateY(rng.range(0, 3)).translate(hx - 0.05, 0.25, hz + 0.05),
    tube([hx + 0.15, 0.05, hz - 0.05], [hx + 0.02, 0.42, hz + 0.02], 0.012, 0.01, 4),
  ];
  out.push([merge(scrap), 'metal']);
  out.push([new SphereGeometry(0.08, seg(ctx, 8, 5), seg(ctx, 6, 4), 0, Math.PI * 2, 0, Math.PI * 0.7).translate(hx + 0.12, 0.26, hz + 0.08), 'stone-rust']);
  crates(x0 + 0.25, z1 + 0.3, 3, rng.fork('c'), out);
  // a crooked lantern pole by the door
  const lx = dx - 0.12, lz = z1 + 0.25;
  out.push([merge([tube([lx, 0, lz], [lx + 0.05, H * 0.85, lz], 0.018, 0.015, 4), tube([lx + 0.05, H * 0.85, lz], [lx + 0.18, H * 0.82, lz], 0.01, 0.01, 3)]), 'wood']);
  out.push([new SphereGeometry(0.04, 6, 4).translate(lx + 0.18, H * 0.75, lz), 'fire']);
  out.push([merge(dark), 'shadow']);
  return out;
});

// ---------- HoMM2-only objects (T99) ----------

/** Gazebo (HoMM2, class 305): octagonal white pavilion with a lattice rail, red pointed roof, flower beds around. */
export const gazebo = gen('landmark.gazebo', { w: 1, h: 1, height: 1.3 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 8, 8);
  const r = 0.38;
  out.push([new CylinderGeometry(r + 0.05, r + 0.08, 0.08, s).translate(0, 0.04, 0), 'stone']);
  const posts: BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    posts.push(tube([Math.cos(a) * r, 0.08, Math.sin(a) * r], [Math.cos(a) * r, H * 0.55, Math.sin(a) * r], 0.022, 0.02, 4));
  }
  // lattice rail and the ring under the roof
  posts.push(new TorusGeometry(r, 0.018, 3, s).rotateX(Math.PI / 2).translate(0, 0.28, 0));
  posts.push(new TorusGeometry(r, 0.025, 3, s).rotateX(Math.PI / 2).translate(0, H * 0.55, 0));
  out.push([merge(posts), 'plaster']);
  out.push([new ConeGeometry(r + 0.12, H * 0.42, s).translate(0, H * 0.55 + H * 0.21, 0), 'roof-tiles']);
  out.push([new SphereGeometry(0.035, 6, 4).translate(0, H * 0.98, 0), 'gold']);
  const blooms: BufferGeometry[] = [], leaves: BufferGeometry[] = [];
  const n = seg(ctx, 10, 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const x = Math.cos(a) * (r + 0.1), z = Math.sin(a) * (r + 0.1);
    leaves.push(new SphereGeometry(0.06, 5, 3).scale(1, 0.6, 1).translate(x, 0.05, z));
    blooms.push(new SphereGeometry(0.025, 4, 3).translate(x + rng.range(-0.03, 0.03), 0.09, z + rng.range(-0.03, 0.03)));
  }
  out.push([merge(leaves), 'leaves'], [merge(blooms), 'petals']);
  return out;
});

/** Graveyard (HoMM2, class 304): stone wall with an iron fence and a gate south, tombstones, crosses, two dead trees. */
export const graveyard = gen('landmark.graveyard', { w: 3, h: 2, height: 1.1 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const x0 = -p.w / 2 + 0.12, x1 = p.w / 2 - 0.12, z0 = -p.h / 2 + 0.12, z1 = p.h / 2 - 0.1;
  const t = 0.07, wh = 0.16, gate = 0.22;
  out.push([merge([
    box(x0, x1, 0, wh, z0, z0 + t), box(x0, x0 + t, 0, wh, z0, z1), box(x1 - t, x1, 0, wh, z0, z1),
    box(x0, -gate, 0, wh, z1 - t, z1), box(gate, x1, 0, wh, z1 - t, z1),
    box(-gate - 0.06, -gate, 0, wh * 1.8, z1 - t, z1), box(gate, gate + 0.06, 0, wh * 1.8, z1 - t, z1),
  ]), 'stone-dark']);
  // iron fence along the wall top
  const bars: BufferGeometry[] = [];
  const step = 0.11;
  const bar = (x: number, z: number) => bars.push(tube([x, wh, z], [x, wh + 0.12, z], 0.006, 0.006, 3));
  for (let x = x0 + 0.05; x < x1; x += step) { bar(x, z0 + t / 2); if (Math.abs(x) > gate + 0.05) bar(x, z1 - t / 2); }
  for (let z = z0 + 0.05; z < z1; z += step) { bar(x0 + t / 2, z); bar(x1 - t / 2, z); }
  out.push([merge(bars), 'metal']);
  out.push([box(x0 + t, x1 - t, 0, 0.015, z0 + t, z1 - t), 'soil']);
  // tombstones and crosses in rows
  const stones: BufferGeometry[] = [], crosses: BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < seg(ctx, 5, 3); i++) {
      const x = x0 + 0.35 + i * ((x1 - x0 - 0.7) / Math.max(1, seg(ctx, 5, 3) - 1)) + rng.range(-0.05, 0.05);
      const z = z0 + 0.35 + row * 0.45 + rng.range(-0.04, 0.04);
      if (Math.abs(x) < gate && row === 1) continue;
      if (rng.next() < 0.6) {
        stones.push(new BoxGeometry(0.1, 0.14, 0.03).translate(x, 0.07, z));
        stones.push(new CylinderGeometry(0.05, 0.05, 0.03, 6, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(x, 0.14, z));
      } else {
        crosses.push(box(x - 0.01, x + 0.01, 0, 0.18, z - 0.01, z + 0.01), box(x - 0.05, x + 0.05, 0.11, 0.13, z - 0.01, z + 0.01));
      }
    }
  }
  out.push([merge(stones), 'stone'], [merge(crosses.length ? crosses : [box(0, 0.01, 0, 0.01, 0, 0.01)]), 'wood']);
  // two dead trees at the back
  for (const [tx, tz] of [[x0 + 0.3, z0 + 0.2], [x1 - 0.45, z0 + 0.25]] as [number, number][]) {
    const tr = rng.fork(`t${tx}`);
    const top: V3 = [tx + tr.range(-0.05, 0.05), p.height * 0.95, tz];
    const g = [tube([tx, 0, tz], top, 0.05, 0.025, 5)];
    for (let b = 0; b < 4; b++) {
      const y = p.height * tr.range(0.45, 0.85), a = tr.range(0, Math.PI * 2), l = tr.range(0.15, 0.28);
      g.push(tube([tx, y, tz], [tx + Math.cos(a) * l, y + l * 0.6, tz + Math.sin(a) * l * 0.5], 0.018, 0.006, 3));
    }
    out.push([merge(g), 'bark']);
  }
  return out;
});

/** Witch doctor's hut (HoMM2, class 306): round hut on stilts with a tall thatched roof, a ladder up to the door. */
export const witchDoctor = gen('landmark.witch-doctor', { w: 1, h: 1, height: 1.6 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 10, 6);
  // kind 1 = hut of the magi (Price of Loyalty): squat hut on gnarled red roots instead of stilts
  const magi = p.kind === 1;
  const floor = H * (magi ? 0.16 : 0.3), r = magi ? 0.34 : 0.3;
  const stilts: BufferGeometry[] = [];
  if (magi) {
    const roots: BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const mid: V3 = [Math.cos(a) * r * 1.1, floor * 0.5, Math.sin(a) * r * 1.1];
      roots.push(tube([Math.cos(a) * r * 0.6, floor, Math.sin(a) * r * 0.6], mid, 0.03, 0.022, 4));
      roots.push(tube(mid, [Math.cos(a) * r * 1.45, 0, Math.sin(a) * r * 1.45], 0.022, 0.01, 4));
    }
    out.push([merge(roots), 'ashlar-red']);
  }
  for (let i = 0; i < (magi ? 0 : 4); i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    stilts.push(tube([Math.cos(a) * r * 0.8, 0, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 0.8, floor, Math.sin(a) * r * 0.8], 0.025, 0.022, 4));
  }
  stilts.push(new CylinderGeometry(r + 0.04, r + 0.04, 0.04, s).translate(0, floor, 0));
  // ladder to the door (south)
  const lz0 = r + 0.25, lz1 = r - 0.02;
  stilts.push(tube([-0.07, 0, lz0], [-0.07, floor, lz1], 0.012, 0.012, 3), tube([0.07, 0, lz0], [0.07, floor, lz1], 0.012, 0.012, 3));
  for (let k = 1; k < 5; k++) {
    const f = k / 5;
    stilts.push(tube([-0.07, floor * f, lz0 + (lz1 - lz0) * f], [0.07, floor * f, lz0 + (lz1 - lz0) * f], 0.008, 0.008, 3));
  }
  out.push([merge(stilts), 'wood']);
  out.push([new CylinderGeometry(r, r * 1.05, H * 0.28, s).translate(0, floor + H * 0.14, 0), magi ? 'wood' : 'mud']);
  out.push([opening(-0.07, 0.07, floor + 0.02, floor + H * 0.2, r + 0.005), 'shadow']);
  out.push([new ConeGeometry(r + 0.12, H * 0.42, s).translate(0, floor + H * 0.28 + H * 0.21, 0), 'roof-thatch']);
  out.push([new ConeGeometry(0.04, 0.1, 5).translate(0, floor + H * 0.7 + 0.03, 0), 'gold']);
  return out;
});

/** Standing stones (HoMM2, class 307): a ring of upright stones capped with lintels. */
export const standingStones = gen('landmark.standing-stones', { w: 2, h: 1, height: 0.8 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const n = seg(ctx, 10, 8);
  const rx = p.w / 2 - 0.2, rz = p.h / 2 - 0.12;
  const up: BufferGeometry[] = [], caps: BufferGeometry[] = [];
  const pos: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    const h = H * rng.range(0.7, 0.8);
    pos.push([x, h, z]);
    up.push(new BoxGeometry(0.14, h, 0.09).rotateY(-a + Math.PI / 2).translate(x, h / 2, z));
  }
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const a = pos[i], b = pos[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.14;
    const y = Math.min(a[1], b[1]);
    caps.push(new BoxGeometry(len, 0.07, 0.1).rotateY(-Math.atan2(b[2] - a[2], b[0] - a[0])).translate((a[0] + b[0]) / 2, y + 0.035, (a[2] + b[2]) / 2));
  }
  out.push([merge(up), 'stone'], [merge(caps), 'stone']);
  return out;
});

/** Sphinx (HoMM2, class 300): a lying lion body with a human head and headdress, gold sandstone on a sand base. */
export const sphinx = gen('landmark.sphinx', { w: 2, h: 1, height: 1.0 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 10, 6);
  out.push([lumpyBlob(waveNoise(rng.fork('n'), 3, [1, 2]), waveNoise(rng.fork('f'), 3, [4, 7]), seg(ctx, 2, 1), [0, 0, 0], 0.62, 0.12), 'sand']);
  const body: BufferGeometry[] = [];
  const ls = Math.max(4, s - 3);
  body.push(new SphereGeometry(1, s, ls).scale(0.42, 0.2, 0.21).translate(0.12, 0.22, 0)); // torso
  body.push(new SphereGeometry(1, s, ls).scale(0.2, 0.17, 0.24).translate(0.42, 0.16, 0)); // haunch
  body.push(new SphereGeometry(1, s, ls).scale(0.2, 0.24, 0.2).translate(-0.22, 0.3, 0)); // chest
  for (const z of [-0.11, 0.11]) body.push(new BoxGeometry(0.42, 0.08, 0.09).translate(-0.48, 0.05, z)); // front paws
  body.push(new SphereGeometry(0.12, s, ls).scale(0.95, 1.1, 0.9).translate(-0.34, 0.2 + H * 0.4, 0)); // head
  body.push(tube([0.58, 0.12, 0.05], [0.62, 0.04, 0.22], 0.02, 0.015, 4)); // tail
  out.push([merge(body), 'sand-stone']);
  // nemes headdress: lappets over the shoulders and a band on the brow
  out.push([merge([
    new SphereGeometry(0.13, s, ls, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.85, 1, 1.1).translate(-0.29, 0.21 + H * 0.4, 0),
    new BoxGeometry(0.06, 0.2, 0.08).translate(-0.33, 0.2 + H * 0.26, -0.15),
    new BoxGeometry(0.06, 0.2, 0.08).translate(-0.33, 0.2 + H * 0.26, 0.15),
  ]), 'gold']);
  out.push([opening(-0.05, 0.1, 0, 0.13, 0.215), 'shadow']);
  return out;
});

/** Xanadu (HoMM2, class 301): a grey stone manor with red steep roofs, round corner towers with conical caps, a garden. */
export const manor = gen('landmark.manor', { w: 3, h: 2, height: 1.9 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height;
  const hi = ctx.detail === 'high';
  const r = { x0: -0.8, x1: 0.55, z0: -0.45, z1: 0.2 };
  const wallH = H * 0.42;
  out.push([box(r.x0, r.x1, 0, wallH, r.z0, r.z1), 'stone']);
  out.push([gableRoof(r, wallH, H * 0.25), 'roof-tiles']);
  dark.push(opening(-0.2, -0.08, 0, wallH * 0.45, r.z1 + 0.003));
  for (let i = 0; i < 4; i++) dark.push(opening(r.x0 + 0.12 + i * 0.36, r.x0 + 0.2 + i * 0.36, wallH * 0.55, wallH * 0.85, r.z1 + 0.003));
  const stone: BufferGeometry[] = [], roofs: BufferGeometry[] = [];
  tower(0.1, 0.28, 0.17, H * 0.6, H * 0.32, hi, stone, roofs);
  tower(0.62, 0.2, 0.16, H * 0.62, H * 0.32, hi, stone, roofs);
  tower(-0.85, 0.15, 0.13, H * 0.48, H * 0.25, hi, stone, roofs);
  out.push([merge(stone), 'stone'], [merge(roofs), 'roof-tiles']);
  out.push([box(-0.2, -0.08, 0, 0.012, r.z1, p.h / 2), 'stone']); // path to the door
  // a garden: round bushes and two slim cypresses
  const bushes: BufferGeometry[] = [];
  for (let i = 0; i < seg(ctx, 8, 4); i++) bushes.push(new SphereGeometry(rng.range(0.07, 0.12), 6, 4).translate(rng.range(-1.2, 1.2), 0.07, rng.range(0.45, 0.85)));
  bushes.push(new ConeGeometry(0.06, 0.42, 6).translate(-0.32, 0.21, 0.42), new ConeGeometry(0.06, 0.42, 6).translate(0.05, 0.21, 0.5));
  out.push([merge(bushes), 'leaves']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Oracle (HoMM2, class 302): tall pointed rocks around a little pond, flowers on the bank. */
export const oracle = gen('landmark.oracle', { w: 3, h: 2, height: 1.6 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const spires: BufferGeometry[] = [];
  const spots: [number, number, number][] = [[-0.95, -0.2, 0.75], [-0.55, -0.45, 1], [-0.15, -0.55, 0.55], [0.35, -0.5, 0.95], [0.85, -0.25, 0.7], [-0.75, 0.4, 0.6], [0.95, 0.35, 0.45]];
  for (const [x, z, k] of spots) {
    const h = H * k * rng.range(0.9, 1.05), rad = 0.13 + k * 0.08;
    spires.push(new ConeGeometry(rad, h, seg(ctx, 7, 5)).scale(1, 1, 0.8).rotateZ(rng.range(-0.08, 0.08)).translate(x, h / 2, z));
  }
  out.push([merge(spires), 'stone']);
  out.push([new CircleGeometry(0.42, seg(ctx, 14, 8)).rotateX(-Math.PI / 2).scale(1.3, 1, 0.7).translate(0.05, 0.02, 0.1), 'water-still']);
  const blooms: BufferGeometry[] = [];
  for (let i = 0; i < seg(ctx, 14, 6); i++) blooms.push(new SphereGeometry(0.025, 4, 3).translate(rng.range(-1.1, 1.1), 0.03, rng.range(0.45, 0.8)));
  out.push([merge(blooms), 'petals']);
  return out;
});

/** Daemon cave (HoMM2, class 303): a rock mound shaped like a monster's head, glowing eyes, a fanged mouth as the entrance. */
export const daemonCave = gen('landmark.daemon-cave', { w: 2, h: 2, height: 1.4 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const rock: MaterialKey = p.kind === 1 ? 'sand-stone' : 'stone-dark';
  out.push([lumpyBlob(waveNoise(rng.fork('n'), 5, [1.5, 3.5]), waveNoise(rng.fork('f'), 4, [6, 10]), seg(ctx, 3, 2), [0, 0, -0.1], 0.85, H * 0.95), rock]);
  // brow ridges and a crooked snout over the mouth
  out.push([merge([
    new SphereGeometry(0.16, 6, 4).scale(1.4, 0.5, 0.8).translate(-0.24, H * 0.72, 0.55),
    new SphereGeometry(0.16, 6, 4).scale(1.4, 0.5, 0.8).translate(0.24, H * 0.72, 0.55),
    new SphereGeometry(0.12, 6, 4).scale(1, 0.8, 1.1).translate(0, H * 0.55, 0.68),
  ]), rock]);
  out.push([merge([new SphereGeometry(0.05, 6, 4).translate(-0.24, H * 0.64, 0.66), new SphereGeometry(0.05, 6, 4).translate(0.24, H * 0.64, 0.66)]), 'lava']);
  out.push([new CircleGeometry(0.26, seg(ctx, 10, 6), 0, Math.PI).scale(1.2, 1.3, 1).translate(0, 0, 0.74), 'shadow']);
  const fangs: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.24 + i * 0.12;
    fangs.push(new ConeGeometry(0.03, 0.12, 4).rotateX(Math.PI).translate(x, H * 0.32 - (i % 2) * 0.03, 0.76));
  }
  out.push([merge(fangs), 'bone']);
  return out;
});

/** Alchemist's tower (Price of Loyalty): a slim wooden tower with a balcony, a thatched cone and a crooked chimney. */
export const alchemistTower = gen('landmark.alchemist-tower', { w: 1, h: 1, height: 1.7 }, (p, _rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const s = seg(ctx, 10, 6);
  out.push([new CylinderGeometry(0.3, 0.36, H * 0.12, s).translate(0, H * 0.06, 0), 'stone']);
  out.push([new CylinderGeometry(0.22, 0.27, H * 0.5, s).translate(0, H * 0.12 + H * 0.25, 0), 'wood']);
  out.push([new CylinderGeometry(0.3, 0.3, 0.04, s).translate(0, H * 0.62, 0), 'wood']); // balcony
  out.push([new TorusGeometry(0.3, 0.012, 3, s).rotateX(Math.PI / 2).translate(0, H * 0.62 + 0.08, 0), 'wood']);
  out.push([new CylinderGeometry(0.18, 0.2, H * 0.14, s).translate(0, H * 0.62 + H * 0.07, 0), 'plaster']);
  out.push([new ConeGeometry(0.28, H * 0.22, s).translate(0, H * 0.76 + H * 0.11, 0), 'roof-thatch']);
  out.push([tube([0.08, H * 0.85, 0], [0.12, H * 1.0, 0.02], 0.025, 0.02, 5), 'metal']);
  out.push([opening(-0.07, 0.07, H * 0.12, H * 0.12 + 0.2, 0.25), 'shadow']);
  out.push([new CylinderGeometry(0.06, 0.06, 0.12, 6).translate(0.34, 0.06, 0.2), 'wood']); // barrel
  return out;
});

/** Stables (Price of Loyalty): a long timber stable with a red roof and open stalls facing south, hay by the side. */
export const stables = gen('landmark.stables', { w: 3, h: 2, height: 1.1 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const H = p.height;
  const r = { x0: -p.w / 2 + 0.25, x1: p.w / 2 - 0.45, z0: -0.45, z1: 0.3 };
  const wallH = H * 0.55;
  out.push([box(r.x0, r.x1, 0, wallH, r.z0, r.z1), 'wood']);
  out.push([gableRoof(r, wallH, H * 0.3, 0.1), 'roof-dark']);
  const stalls = 4;
  const w = (r.x1 - r.x0) / stalls;
  for (let i = 0; i < stalls; i++) dark.push(opening(r.x0 + i * w + 0.06, r.x0 + (i + 1) * w - 0.06, 0, wallH * 0.75, r.z1 + 0.003));
  // a horse head in one stall, a fence rail in front
  out.push([new BoxGeometry(0.07, 0.1, 0.16).translate(r.x0 + w * 1.5, wallH * 0.55, r.z1 + 0.04), 'hide-light']);
  out.push([merge([tube([r.x0, 0.18, r.z1 + 0.25], [r.x1, 0.18, r.z1 + 0.25], 0.012, 0.012, 3), tube([r.x0, 0, r.z1 + 0.25], [r.x0, 0.22, r.z1 + 0.25], 0.015, 0.015, 3), tube([r.x1, 0, r.z1 + 0.25], [r.x1, 0.22, r.z1 + 0.25], 0.015, 0.015, 3)]), 'wood']);
  out.push([lump(rng.fork('hay'), seg(ctx, 1, 0), [r.x1 + 0.25, 0.08, r.z1 - 0.05], 0.18), 'leaves-dead']);
  out.push([merge(dark), 'shadow']);
  return out;
});

/** Mermaid and sirens (Price of Loyalty; kind 0 mermaid, 1 sirens): a rocky islet with figures; the water is the map's. */
export const seaRock = gen('landmark.sea-rock', { w: 2, h: 1, height: 0.8 }, (p, rng, ctx) => {
  const out: Part[] = [];
  const H = p.height;
  const sirens = p.kind === 1;
  const rocks: BufferGeometry[] = [];
  const n = sirens ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (p.w * 0.7 / n) + rng.range(-0.05, 0.05);
    rocks.push(lump(rng.fork(`r${i}`), seg(ctx, 1, 0), [x, 0.05, rng.range(-0.1, 0.1)], rng.range(0.18, 0.28), 0.6));
  }
  out.push([merge(rocks), 'stone-dark']);
  out.push([lump(rng.fork('m'), 0, [0, 0.12, 0.05], 0.12, 0.4), 'moss']);
  const figures = sirens ? [-0.35, 0.3] : [0];
  for (const x of figures) {
    const y0 = 0.2;
    out.push([new SphereGeometry(0.08, 6, 5).scale(1, 1.6, 0.8).translate(x, y0 + 0.12, 0), 'skin']);
    out.push([new SphereGeometry(0.05, 6, 5).translate(x, y0 + H * 0.38, 0), 'skin']);
    out.push([new SphereGeometry(0.06, 6, 4).scale(1, 1.3, 0.8).translate(x, y0 + H * 0.36, -0.03), sirens ? 'hide-dark' : 'gold']); // hair
    if (sirens) out.push([new ConeGeometry(0.11, 0.22, 6).translate(x, y0 + 0.08, 0), 'cloth']); // dress
    else out.push([tube([x, y0, 0], [x + 0.25, 0.08, 0.12], 0.06, 0.02, 6), 'kelp']); // fish tail
  }
  return out;
});

/** Eye of the magi (Price of Loyalty): a low cairn holding a glowing violet eye-stone. */
export const magiEye = gen('landmark.magi-eye', { w: 1, h: 1, height: 0.5 }, (p, rng, ctx) => {
  const out: Part[] = [];
  stoneRing(0, 0, 0.18, seg(ctx, 7, 5), 0.07, rng.fork('r'), 'stone-dark', out);
  out.push([new SphereGeometry(0.11, seg(ctx, 10, 6), seg(ctx, 8, 5)).translate(0, p.height * 0.35, 0), 'portal']);
  out.push([new SphereGeometry(0.045, 6, 4).translate(0, p.height * 0.35, 0.08), 'shadow']);
  return out;
});

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [
  bank, windmill, waterWheel, witchHut, scholar, survivor, mercCamp, keyTent, faerieRing, tomb,
  subGate, monolith, garrison, towerLandmark, observatory, school, temple, shipwreck, shipyard,
  boat, whirlpool, altar, coverDarkness, denThieves, blackMarket, pillarFire, prison, tradingPost, sandPit, freelancersGuild, questGuard, wagon,
  warehouse, colosseum, junkman, gazebo, graveyard, witchDoctor, standingStones,
  sphinx, manor, oracle, daemonCave, alchemistTower, stables, seaRock, magiEye,
];
