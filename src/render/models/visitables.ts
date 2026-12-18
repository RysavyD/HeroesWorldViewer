/**
 * Artifacts and small visitable objects (T60): artifact on a pedestal, obelisk, learning stone, magic well, idol of
 * fortune, star axis, shrines (3 levels), fountain of fortune, sign, corpse, rally flag, skull, tree of knowledge,
 * refugee camp. Shapes follow the game sprites in spirit (a recognisable silhouette from a few tiles), built from
 * primitives with the shared materials. Front faces south (+Z), where the entrance usually is.
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { flag } from './flag.ts';
import { fitToFootprint, lump, lumpyBlob, merge, parts, tube, waveNoise } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator, ModelParts } from './types.ts';

export interface VisitableParams {
  w: number;
  h: number;
  height: number;
}

export interface ShrineParams extends VisitableParams {
  /** 1–3: incantation, gesture, thought (the higher, the grander). */
  level: number;
}

type Part = [BufferGeometry, MaterialKey];
const meta = (p: VisitableParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });
const seg = (ctx: ModelContext, hi: number, lo: number) => (ctx.detail === 'high' ? hi : lo);

/** Stepped square stone base, `steps` levels, total height `h`, half size `s`. */
function plinth(s: number, h: number, steps: number, mat: MaterialKey = 'stone'): Part {
  const g: BufferGeometry[] = [];
  for (let i = 0; i < steps; i++) {
    const k = s * (1 - i * 0.15);
    g.push(new BoxGeometry(k * 2, h / steps, k * 2).translate(0, (i + 0.5) * (h / steps), 0));
  }
  return [merge(g), mat];
}

function gen<P extends VisitableParams>(id: string, defaults: P, build: (p: P, rng: Rng, ctx: ModelContext) => Part[]): ModelGenerator<P> {
  return {
    id,
    category: 'visitable',
    defaults,
    meta,
    build: (p, rng, ctx): ModelParts => {
      const list = build(p, rng, ctx);
      // every placed copy a little different (proportions within a few per cent)
      const j = rng.fork('jitter');
      const sx = j.range(0.9, 1), sy = j.range(0.92, 1), sz = j.range(0.9, 1);
      for (const [g] of list) g.scale(sx, sy, sz);
      return fitToFootprint(parts(list), p.w, p.h, p.height);
    },
  };
}

const ITEM_MATS: MaterialKey[] = ['gold', 'gem-red', 'gem-blue', 'gem-green', 'metal', 'gem-yellow'];

/** Artifact (5, 65–69): a small stone pedestal with a glinting item — sword, orb, crown or amulet from the seed. */
export const artifact = gen('visitable.artifact', { w: 0.7, h: 0.7, height: 0.55 }, (p, rng, ctx) => {
  const H = p.height;
  const base = plinth(0.2, H * 0.35, 2);
  const kind = rng.int(4);
  const mat = rng.pick(ITEM_MATS);
  const y = H * 0.35;
  let item: BufferGeometry;
  if (kind === 0) {
    // sword stuck in the pedestal
    const blade = new BoxGeometry(0.035, H * 0.45, 0.01).translate(0, y + H * 0.22, 0);
    const guard = new BoxGeometry(0.14, 0.025, 0.03).translate(0, y + H * 0.46, 0);
    const grip = new CylinderGeometry(0.012, 0.012, H * 0.12, 5).translate(0, y + H * 0.53, 0);
    return [base, [merge([blade, guard]), 'metal'], [grip, 'gold']];
  } else if (kind === 1) item = new IcosahedronGeometry(H * 0.14, seg(ctx, 2, 1)).translate(0, y + H * 0.15, 0);
  else if (kind === 2) {
    const ring = new CylinderGeometry(H * 0.13, H * 0.12, H * 0.08, seg(ctx, 12, 6), 1, true).translate(0, y + H * 0.05, 0);
    const spikes: BufferGeometry[] = [ring];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      spikes.push(new ConeGeometry(0.02, H * 0.1, 4).translate(Math.cos(a) * H * 0.12, y + H * 0.14, Math.sin(a) * H * 0.12));
    }
    item = merge(spikes);
    return [base, [item, 'gold']];
  } else item = new OctahedronGeometry(H * 0.13).scale(0.7, 1, 0.7).translate(0, y + H * 0.18, 0);
  return [base, [item, mat]];
});

/** Obelisk (57): tall tapered stone needle with a golden tip on a stepped base. */
export const obelisk = gen('visitable.obelisk', { w: 0.8, h: 0.8, height: 1.8 }, (p) => {
  const H = p.height;
  const shaft = new CylinderGeometry(0.09, 0.16, H * 0.72, 4, 1).rotateY(Math.PI / 4).translate(0, H * 0.12 + H * 0.36, 0);
  const tip = new ConeGeometry(0.095, H * 0.14, 4).rotateY(Math.PI / 4).translate(0, H * 0.84 + H * 0.07, 0);
  return [plinth(0.3, H * 0.12, 2), [shaft, 'stone-dark'], [tip, 'gold']];
});

/** Learning stone (100): a big rounded boulder with a glowing rune band, on a flat stone ring. */
export const learningStone = gen('visitable.learning-stone', { w: 1, h: 0.8, height: 1 }, (p, rng, ctx) => {
  const H = p.height;
  const stone = lump(rng.fork('stone'), seg(ctx, 2, 1), [0, H * 0.5, 0], H * 0.48, 1.1);
  const band = new TorusGeometry(H * 0.47, 0.025, 4, seg(ctx, 24, 10)).rotateX(Math.PI / 2).rotateZ(0.2).translate(0, H * 0.55, 0);
  const ring = new CylinderGeometry(0.45, 0.48, 0.06, seg(ctx, 16, 8)).translate(0, 0.03, 0);
  return [[stone, 'stone'], [band, 'gem-blue'], [ring, 'stone-dark']];
});

/** Magic well (49): round stone well with a little roof on two posts, glowing blue water. */
export const magicWell = gen('visitable.well', { w: 1, h: 1, height: 1.2 }, (p, _rng, ctx) => {
  const H = p.height;
  const n = seg(ctx, 14, 7);
  const wall = new CylinderGeometry(0.32, 0.34, H * 0.3, n, 1, true).translate(0, H * 0.15, 0);
  const rim = new TorusGeometry(0.33, 0.04, 4, n).rotateX(Math.PI / 2).translate(0, H * 0.3, 0);
  const water = new CylinderGeometry(0.3, 0.3, 0.02, n).translate(0, H * 0.24, 0);
  const posts = merge([new BoxGeometry(0.05, H * 0.55, 0.05).translate(-0.3, H * 0.55, 0), new BoxGeometry(0.05, H * 0.55, 0.05).translate(0.3, H * 0.55, 0)]);
  const roof = new ConeGeometry(0.48, H * 0.25, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, H * 0.875, 0);
  return [[merge([wall, rim]), 'stone'], [water, 'gem-blue'], [posts, 'wood'], [roof, 'roof-tiles']];
});

/** Idol of fortune (38): a golden squat figure on a column. */
export const idol = gen('visitable.idol', { w: 0.8, h: 0.8, height: 1.3 }, (p, _rng, ctx) => {
  const H = p.height;
  const column = new CylinderGeometry(0.16, 0.2, H * 0.45, seg(ctx, 10, 6)).translate(0, H * 0.1 + H * 0.225, 0);
  const body = new SphereGeometry(0.17, seg(ctx, 12, 6), seg(ctx, 8, 4)).scale(1, 1.2, 0.9).translate(0, H * 0.55 + 0.17, 0);
  const head = new SphereGeometry(0.1, seg(ctx, 10, 6), seg(ctx, 6, 4)).translate(0, H * 0.55 + 0.42, 0);
  const arms = merge([new SphereGeometry(0.06, 6, 4).translate(-0.17, H * 0.55 + 0.22, 0.05), new SphereGeometry(0.06, 6, 4).translate(0.17, H * 0.55 + 0.22, 0.05)]);
  return [plinth(0.3, H * 0.1, 1), [column, 'stone'], [merge([body, head, arms]), 'gold']];
});

/** Star axis (61): armillary sphere of metal rings on a stone column. */
export const starAxis = gen('visitable.star-axis', { w: 1, h: 1, height: 1.4 }, (p, _rng, ctx) => {
  const H = p.height;
  const n = seg(ctx, 28, 12);
  const c = H * 0.68;
  const r = H * 0.26;
  const rings = merge([
    new TorusGeometry(r, 0.018, 4, n).translate(0, c, 0),
    new TorusGeometry(r, 0.018, 4, n).rotateY(Math.PI / 2).translate(0, c, 0),
    new TorusGeometry(r * 0.96, 0.018, 4, n).rotateX(Math.PI / 2).rotateZ(0.4).translate(0, c, 0),
  ]);
  const axis = new CylinderGeometry(0.012, 0.012, r * 2.6, 4).rotateZ(0.4).translate(0, c, 0);
  const star = new IcosahedronGeometry(0.06, 0).translate(0, c, 0);
  const column = new CylinderGeometry(0.06, 0.1, c - r * 0.9, seg(ctx, 8, 5)).translate(0, (c - r * 0.9) / 2, 0);
  return [plinth(0.32, H * 0.08, 1), [column, 'stone'], [merge([rings, axis]), 'gold'], [star, 'gem-yellow']];
});

/** Shrine of magic (88–90): a small round temple, columns and a dome; grander with the level. */
export const shrine = gen<ShrineParams>('visitable.shrine', { w: 1.4, h: 1.2, height: 1.5, level: 1 }, (p, _rng, ctx) => {
  const H = p.height;
  const level = Math.min(3, Math.max(1, Math.round(p.level)));
  const cols = 4 + level * 2;
  const R = 0.42;
  const columns: BufferGeometry[] = [];
  for (let i = 0; i < cols; i++) {
    const a = (i / cols) * Math.PI * 2;
    columns.push(new CylinderGeometry(0.04, 0.045, H * 0.5, seg(ctx, 8, 5)).translate(Math.cos(a) * R, H * 0.15 + H * 0.25, Math.sin(a) * R));
  }
  const ring = new CylinderGeometry(R + 0.07, R + 0.07, H * 0.06, seg(ctx, 20, 10)).translate(0, H * 0.68, 0);
  const dome = new SphereGeometry(R + 0.04, seg(ctx, 20, 10), seg(ctx, 8, 4), 0, Math.PI * 2, 0, Math.PI / 2).translate(0, H * 0.71, 0);
  const orb = new IcosahedronGeometry(0.1, 1).translate(0, H * 0.35, 0);
  const domeMat: MaterialKey = level === 3 ? 'gold' : level === 2 ? 'metal' : 'roof-tiles';
  const orbMat: MaterialKey = level === 3 ? 'gem-yellow' : level === 2 ? 'gem-red' : 'gem-blue';
  return [plinth(0.6, H * 0.15, 2), [merge([...columns, ring]), 'plaster'], [dome, domeMat], [orb, orbMat]];
});

/** Fountain of fortune (30): round basin with a central pillar and a bowl, water in the basin. */
export const fountain = gen('visitable.fountain', { w: 1.2, h: 1, height: 1 }, (p, _rng, ctx) => {
  const H = p.height;
  const n = seg(ctx, 18, 8);
  const basin = new CylinderGeometry(0.5, 0.52, H * 0.22, n, 1, true).translate(0, H * 0.11, 0);
  const rim = new TorusGeometry(0.5, 0.04, 4, n).rotateX(Math.PI / 2).translate(0, H * 0.22, 0);
  const water = new CylinderGeometry(0.48, 0.48, 0.02, n).translate(0, H * 0.18, 0);
  const pillar = new CylinderGeometry(0.07, 0.09, H * 0.6, seg(ctx, 8, 5)).translate(0, H * 0.3, 0);
  const bowl = new CylinderGeometry(0.22, 0.08, H * 0.1, n).translate(0, H * 0.62, 0);
  const top = new SphereGeometry(0.07, 8, 6).translate(0, H * 0.75, 0);
  return [[merge([basin, rim, pillar, bowl]), 'stone'], [merge([water, new CylinderGeometry(0.2, 0.2, 0.01, n).translate(0, H * 0.67, 0)]), 'water-still'], [top, 'gold']];
});

/**
 * Watering place (HotA 144:3, T90): a small muddy pond, a long wooden trough on trestles with water in it and a
 * bucket beside; reeds on the far bank.
 */
export const wateringPlace = gen('visitable.watering-place', { w: 2, h: 1, height: 0.6 }, (p, rng, ctx) => {
  const H = p.height;
  const n = seg(ctx, 18, 9);
  const rx = p.w * 0.24, rz = p.h * 0.36, px = -p.w * 0.22;
  const pond = new CylinderGeometry(1, 1, 0.02, n).scale(rx, 1, rz).translate(px, 0.012, 0);
  const bank = new TorusGeometry(1, 0.06, 3, n).rotateX(Math.PI / 2).scale(rx + 0.02, 0.6, rz + 0.02).translate(px, 0.01, 0);
  // trough: bottom, two long sides, two ends; legs as trestles
  const tx = p.w * 0.22, l = p.w * 0.36, b = 0.18, y0 = H * 0.3, y1 = H * 0.55;
  const trough: BufferGeometry[] = [
    new BoxGeometry(l, 0.025, b).translate(tx, y0, 0.05),
    new BoxGeometry(l, y1 - y0, 0.025).translate(tx, (y0 + y1) / 2, 0.05 - b / 2),
    new BoxGeometry(l, y1 - y0, 0.025).translate(tx, (y0 + y1) / 2, 0.05 + b / 2),
    new BoxGeometry(0.025, y1 - y0, b).translate(tx - l / 2, (y0 + y1) / 2, 0.05),
    new BoxGeometry(0.025, y1 - y0, b).translate(tx + l / 2, (y0 + y1) / 2, 0.05),
  ];
  for (const s of [-1, 1]) {
    const x = tx + s * l * 0.38;
    trough.push(tube([x, 0, 0.05 - b * 0.6], [x, y0, 0.05], 0.015, 0.015, 4), tube([x, 0, 0.05 + b * 0.6], [x, y0, 0.05], 0.015, 0.015, 4));
  }
  const water = merge([pond, new BoxGeometry(l - 0.03, 0.01, b - 0.03).translate(tx, y1 - 0.04, 0.05)]);
  // bucket on the ground by the trough
  const bucket = merge([
    new CylinderGeometry(0.06, 0.05, 0.1, seg(ctx, 10, 6), 1, true).translate(tx + l / 2 + 0.12, 0.05, 0.22),
    new CylinderGeometry(0.05, 0.05, 0.01, seg(ctx, 10, 6)).translate(tx + l / 2 + 0.12, 0.005, 0.22),
  ]);
  const reeds: BufferGeometry[] = [];
  for (let i = 0; i < seg(ctx, 9, 4); i++) {
    const a = rng.range(Math.PI * 1.1, Math.PI * 1.9);
    const x = px + Math.cos(a) * rx * 1.05, z = Math.sin(a) * rz * 1.05;
    reeds.push(tube([x, 0, z], [x + rng.range(-0.04, 0.04), H * rng.range(0.4, 0.75), z + rng.range(-0.04, 0.04)], 0.008, 0.004, 3));
  }
  return [[merge(trough), 'wood'], [bucket, 'wood'], [water, 'water-still'], [bank, 'soil'], [merge(reeds), 'leaves']];
});

/** Sign (91): a wooden post with two boards. */
export const sign = gen('visitable.sign', { w: 0.6, h: 0.6, height: 0.9 }, (p, rng) => {
  const H = p.height;
  const post = new BoxGeometry(0.06, H, 0.06).translate(0, H / 2, 0);
  const a = rng.range(-0.3, 0.3);
  const boards = merge([
    new BoxGeometry(0.42, 0.11, 0.025).translate(0.12, H * 0.82, 0.04).rotateY(a),
    new BoxGeometry(0.36, 0.1, 0.025).translate(-0.1, H * 0.62, 0.04).rotateY(-a * 1.5),
  ]);
  return [[post, 'wood'], [boards, 'wood']];
});

/** Corpse (22): a skeleton lying on the ground — skull, ribs, bones, a scrap of cloth. */
export const corpse = gen('visitable.corpse', { w: 0.9, h: 0.6, height: 0.25 }, (_p, rng, ctx) => {
  const bones: BufferGeometry[] = [new SphereGeometry(0.09, seg(ctx, 10, 6), seg(ctx, 8, 4)).scale(1, 0.85, 1.15).translate(-0.32, 0.08, 0)];
  for (let i = 0; i < 5; i++) bones.push(new TorusGeometry(0.09, 0.012, 3, 8, Math.PI).rotateY(Math.PI / 2).translate(-0.12 + i * 0.05, 0.02, 0));
  bones.push(tube([-0.18, 0.03, 0], [0.18, 0.03, 0], 0.015, 0.015, 4));
  for (const s of [-1, 1]) {
    bones.push(tube([0.18, 0.03, 0.04 * s], [0.42, 0.02, (0.09 + rng.range(0, 0.06)) * s], 0.018, 0.014, 4));
    bones.push(tube([-0.1, 0.03, 0.08 * s], [0.05, 0.02, (0.24 + rng.range(0, 0.05)) * s], 0.015, 0.012, 4));
  }
  const cloth = new BoxGeometry(0.3, 0.02, 0.26).translate(0.05, 0.01, 0.02).rotateY(rng.range(-0.3, 0.3));
  return [[merge(bones), 'bone'], [cloth, 'cloth']];
});

/** Rally flag (64): a tall banner pole with a large flag, stones around the foot. */
export const rallyFlag = gen('visitable.rally-flag', { w: 0.8, h: 0.8, height: 1.4 }, (p, rng, ctx) => {
  const H = p.height;
  const [[pole], [cloth]] = flag(0, 0, 0, H / 1.6, ctx.detail === 'high');
  const stones: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng.range(-0.3, 0.3);
    stones.push(lump(rng.fork(`s${i}`), 0, [Math.cos(a) * 0.14, 0.03, Math.sin(a) * 0.14], 0.06));
  }
  return [[pole, 'wood'], [cloth, 'cloth'], [merge(stones), 'stone']];
});

/** Skull (151): a big horned skull half sunk in the ground. */
export const skull = gen('visitable.skull', { w: 0.9, h: 0.7, height: 0.4 }, (p, _rng, ctx) => {
  const H = p.height;
  const head = new SphereGeometry(0.22, seg(ctx, 12, 6), seg(ctx, 8, 4)).scale(1.2, 0.85, 1).translate(0, H * 0.4, 0);
  const snout = new BoxGeometry(0.22, 0.12, 0.2).translate(0.25, H * 0.3, 0);
  const horns = merge([
    tube([-0.05, H * 0.6, 0.15], [-0.25, H * 0.95, 0.35], 0.05, 0.01, 5),
    tube([-0.05, H * 0.6, -0.15], [-0.25, H * 0.95, -0.35], 0.05, 0.01, 5),
  ]);
  const eyes = merge([new SphereGeometry(0.045, 6, 4).translate(0.18, H * 0.47, 0.09), new SphereGeometry(0.045, 6, 4).translate(0.18, H * 0.47, -0.09)]);
  return [[merge([head, snout, horns]), 'bone'], [eyes, 'shadow']];
});

/** Tree of knowledge (102): a broad old tree with golden fruit and a stone ring around the trunk. */
export const treeOfKnowledge = gen('visitable.tree-of-knowledge', { w: 1.6, h: 1.6, height: 2.2 }, (p, rng, ctx) => {
  const H = p.height;
  const trunk = tube([0, 0, 0], [0.05, H * 0.45, 0], 0.16, 0.1, seg(ctx, 8, 5));
  const noise = waveNoise(rng.fork('crown'), 5, [2, 5]);
  const fine = waveNoise(rng.fork('fine'), 6, [7, 13]);
  const crown = merge([
    lumpyBlob(noise, fine, seg(ctx, 2, 1), [0, H * 0.68, 0], 0.6, 0.65),
    lumpyBlob(noise, fine, seg(ctx, 2, 1), [0.35, H * 0.6, 0.15], 0.38, 0.7),
    lumpyBlob(noise, fine, seg(ctx, 2, 1), [-0.32, H * 0.62, -0.1], 0.4, 0.7),
  ]);
  const fruit: BufferGeometry[] = [];
  for (let i = 0; i < seg(ctx, 14, 6); i++) {
    const a = rng.range(0, Math.PI * 2);
    const y = rng.range(0.45, 0.8) * H;
    fruit.push(new SphereGeometry(0.045, 6, 4).translate(Math.cos(a) * 0.62, y, Math.sin(a) * 0.62));
  }
  const ring = new TorusGeometry(0.32, 0.06, 4, seg(ctx, 14, 8)).rotateX(Math.PI / 2).translate(0, 0.04, 0);
  return [[trunk, 'bark'], [crown, 'leaves'], [merge(fruit), 'gold'], [ring, 'stone']];
});

/** Refugee camp (78): two tents and a campfire. */
export const refugeeCamp = gen('visitable.camp', { w: 1.8, h: 1.2, height: 0.9 }, (p, rng, ctx) => {
  const H = p.height;
  const tents: BufferGeometry[] = [];
  for (const [x, z, s] of [[-0.45, -0.1, 1], [0.4, -0.2, 0.85]] as const) {
    tents.push(new ConeGeometry(0.38 * s, H * s, seg(ctx, 6, 4)).translate(x, (H * s) / 2, z).rotateY(rng.range(-0.2, 0.2)));
  }
  const logs = merge([tube([-0.12, 0.03, 0.35], [0.12, 0.03, 0.3], 0.025, 0.025, 5), tube([-0.08, 0.03, 0.25], [0.1, 0.03, 0.42], 0.025, 0.025, 5)]);
  const fire = new ConeGeometry(0.07, 0.2, 6).translate(0, 0.1, 0.34);
  return [[merge(tents), 'hide-light'], [logs, 'wood'], [fire, 'fire']];
});

// ---------- HotA decorations (T85) ----------

export interface KindParams extends VisitableParams {
  kind: number;
}

/** Fence (HotA 139/16): posts and two rails along the longer side of the footprint, a post or two leaning. */
export const fence = gen('visitable.fence', { w: 2, h: 1, height: 0.5 }, (p, rng, ctx) => {
  const along = p.w >= p.h;
  const L = Math.max(p.w, p.h) - 0.2;
  const n = Math.max(2, Math.round(L / 0.45) + 1);
  const posts: BufferGeometry[] = [], rails: BufferGeometry[] = [];
  const at = (u: number, y: number): [number, number, number] => (along ? [u, y, 0] : [0, y, u]);
  const tops: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + (i / (n - 1)) * L;
    const lean = rng.next() < 0.2 ? rng.range(-0.12, 0.12) : 0;
    const top = at(u + lean, p.height);
    posts.push(tube(at(u, 0), top, 0.03, 0.025, seg(ctx, 5, 3)));
    tops.push(top);
  }
  for (const k of [0.45, 0.85]) for (let i = 0; i + 1 < n; i++) {
    if (rng.next() < 0.08) continue; // a missing rail
    const a = tops[i], b = tops[i + 1];
    rails.push(tube([a[0], a[1] * k, a[2]], [b[0], b[1] * k, b[2]], 0.015, 0.015, 3));
  }
  return [[merge(posts), 'wood'], [merge(rails), 'wood']];
});

/**
 * Cargo (HotA 139/0 crate, 139/1 crates, 139/2 sack, 139/3 barrels, 139/5 rope): `kind` 0 one crate, 1 a stack of crates,
 * 2 sacks, 3 barrels with iron hoops, 4 a coil of rope.
 */
export const cargo = gen<KindParams>('visitable.cargo', { w: 1, h: 1, height: 0.5, kind: 1 }, (p, rng, ctx) => {
  const H = p.height;
  const list: Part[] = [];
  const k = Math.round(p.kind);
  if (k === 0 || k === 1) {
    const g: BufferGeometry[] = [];
    const n = k === 0 ? 1 : 3 + rng.int(2);
    for (let i = 0; i < n; i++) {
      const sz = H * (k === 0 ? 0.8 : rng.range(0.4, 0.55));
      const up = k === 1 && i === n - 1 ? H * 0.45 : 0;
      g.push(new BoxGeometry(sz, sz, sz).rotateY(rng.range(-0.5, 0.5)).translate(k === 0 ? 0 : rng.range(-0.25, 0.25), up + sz / 2, k === 0 ? 0 : rng.range(-0.2, 0.2)));
    }
    list.push([merge(g), 'wood']);
  } else if (k === 2) {
    const g: BufferGeometry[] = [];
    for (let i = 0; i < 2 + rng.int(2); i++) g.push(lump(rng.fork(i), seg(ctx, 1, 0), [rng.range(-0.2, 0.2), H * 0.3, rng.range(-0.2, 0.2)], H * 0.35, 1.1));
    list.push([merge(g), 'cloth']);
  } else if (k === 3) {
    const staves: BufferGeometry[] = [], hoops: BufferGeometry[] = [];
    const n = 2 + rng.int(3);
    for (let i = 0; i < n; i++) {
      const r = H * 0.28, h = H * 0.8;
      const x = (i - (n - 1) / 2) * r * 2.1 + rng.range(-0.03, 0.03), z = rng.range(-0.15, 0.15);
      const lying = i === n - 1 && n > 2;
      const barrel = new CylinderGeometry(r * 0.9, r * 0.9, h, seg(ctx, 10, 6)).scale(1.08, 1, 1.08);
      const rings = merge([0.2, 0.8].map((v) => new TorusGeometry(r * 0.98, 0.012, 3, seg(ctx, 10, 6)).rotateX(Math.PI / 2).translate(0, (v - 0.5) * h, 0)));
      for (const [g, out] of [[barrel, staves], [rings, hoops]] as const) {
        if (lying) g.rotateZ(Math.PI / 2).translate(x, r, z + 0.3);
        else g.translate(x, h / 2, z);
        out.push(g);
      }
    }
    list.push([merge(staves), 'wood'], [merge(hoops), 'metal']);
  } else {
    const coil: BufferGeometry[] = [];
    const t = Math.max(0.025, H * 0.08);
    for (let i = 0; i < 4; i++) coil.push(new TorusGeometry(H * (0.5 - i * 0.06), t, 4, seg(ctx, 14, 8)).rotateX(Math.PI / 2).translate(0, H * (0.08 + i * 0.14), 0));
    list.push([merge(coil), 'hide-light']);
  }
  return list;
});

/** Farm and pond animals (HotA 139/6 frog, 139/7 frogs, 139/8 chicken, 139/9 rooster, 139/13 pig): `kind` 0 frog, 1 frogs, 2 hen, 3 rooster, 4 pig. */
export const critter = gen<KindParams>('visitable.critter', { w: 0.6, h: 0.6, height: 0.3, kind: 2 }, (p, rng, ctx) => {
  const k = Math.round(p.kind);
  const H = p.height;
  const s = seg(ctx, 8, 5);
  if (k <= 1) {
    const body: BufferGeometry[] = [], eyes: BufferGeometry[] = [];
    const n = k === 0 ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : rng.range(-0.25, 0.25), z = n === 1 ? 0 : rng.range(-0.25, 0.25), a = rng.range(0, Math.PI * 2);
      const r = H * (n === 1 ? 0.5 : 0.45);
      body.push(new SphereGeometry(r, s, Math.max(3, s / 2)).scale(1, 0.6, 1.2).rotateY(a).translate(x, r * 0.55, z));
      for (const e of [-1, 1]) eyes.push(new SphereGeometry(r * 0.22, 4, 3).translate(x + Math.cos(a) * e * r * 0.45 + Math.sin(a) * r * 0.8, r * 0.95, z - Math.sin(a) * e * r * 0.45 + Math.cos(a) * r * 0.8));
    }
    return [[merge(body), 'leaves'], [merge(eyes), 'gold']];
  }
  if (k === 4) {
    const body = new SphereGeometry(H * 0.36, s, Math.max(3, s / 2)).scale(1, 0.85, 1.5).translate(0, H * 0.5, 0);
    const snout = new CylinderGeometry(H * 0.1, H * 0.12, H * 0.1, s).rotateX(Math.PI / 2).translate(0, H * 0.52, H * 0.58);
    const ears = merge([-1, 1].map((sx) => new ConeGeometry(H * 0.07, H * 0.14, 3).translate(sx * H * 0.15, H * 0.82, H * 0.35)));
    const legs = merge([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => new CylinderGeometry(H * 0.06, H * 0.06, H * 0.22, 4).translate(sx * H * 0.18, H * 0.11, sz * H * 0.3)));
    return [[merge([body, snout, ears, legs]), 'skin']];
  }
  const rooster = k === 3;
  const body = new SphereGeometry(H * 0.32, s, Math.max(3, s / 2)).scale(1, 0.9, 1.3).translate(0, H * 0.45, 0);
  const head = new SphereGeometry(H * 0.15, s, Math.max(3, s / 2)).translate(0, H * 0.82, H * 0.32);
  const tail = new ConeGeometry(H * 0.18, H * (rooster ? 0.5 : 0.3), 5).rotateX(-0.9).translate(0, H * 0.65, -H * 0.38);
  const comb = new BoxGeometry(0.02, H * (rooster ? 0.16 : 0.08), H * 0.14).translate(0, H * 0.98, H * 0.32);
  const beak = new ConeGeometry(H * 0.05, H * 0.12, 4).rotateX(Math.PI / 2).translate(0, H * 0.8, H * 0.5);
  const legs = merge([-1, 1].map((sx) => tube([sx * H * 0.1, 0, 0], [sx * H * 0.1, H * 0.25, 0], 0.012, 0.012, 3)));
  return [[merge([body, head]), rooster ? 'hide' : 'feathers'], [tail, rooster ? 'hide-dark' : 'feathers'], [comb, 'gem-red'], [merge([beak, legs]), 'gold']];
});

/**
 * Ruins and structures (HotA 139/25 rubble, 139/27 pillars, 139/31 stele, 139/21 bridge, 139/17 waterfall, 140/13 natural
 * arch, SoD 63 pyramid): `kind` 0 broken columns, 1 a carved stele, 2 a stepped pyramid, 3 a stone bridge with a timber
 * deck, 4 a waterfall over rocks, 5 a natural rock arch, 6 a heap of rubble.
 */
export const ruin = gen<KindParams>('visitable.ruin', { w: 2, h: 1, height: 1, kind: 0 }, (p, rng, ctx) => {
  const k = Math.round(p.kind);
  const H = p.height;
  const s = seg(ctx, 10, 6);
  const W = p.w - 0.2, D = p.h - 0.2;
  if (k === 0) {
    const cols: BufferGeometry[] = [];
    const n = Math.max(2, Math.round(W / 0.5));
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.2 + (i / Math.max(1, n - 1)) * (W - 0.4);
      const h = H * (rng.next() < 0.4 ? rng.range(0.3, 0.6) : 1);
      cols.push(new BoxGeometry(0.26, 0.08, 0.26).translate(x, 0.04, 0), new CylinderGeometry(0.09, 0.1, h - 0.08, s).translate(x, 0.08 + (h - 0.08) / 2, 0));
      if (h === H) cols.push(new BoxGeometry(0.24, 0.07, 0.24).translate(x, h - 0.035, 0));
    }
    const drum = new CylinderGeometry(0.1, 0.1, 0.3, s).rotateZ(Math.PI / 2).rotateY(rng.range(0, 3)).translate(rng.range(-0.3, 0.3), 0.1, D * 0.3);
    return [[merge([...cols, drum]), 'marble']];
  }
  if (k === 1) return [plinth(0.3, H * 0.12, 1), [new BoxGeometry(0.4, H * 0.85, 0.12).translate(0, H * 0.12 + H * 0.425, 0), 'stone-dark'], [new BoxGeometry(0.28, 0.06, 0.13).translate(0, H * 0.75, 0.002), 'gold']];
  if (k === 2) {
    const steps: BufferGeometry[] = [];
    const n = seg(ctx, 6, 4);
    const half = Math.min(W, D) / 2;
    for (let i = 0; i < n; i++) steps.push(new BoxGeometry(half * 2 * (1 - i / n), H / n, half * 2 * (1 - i / n)).translate(0, (i + 0.5) * (H / n), 0));
    return [[merge(steps), 'sand-stone'], [new BoxGeometry(0.16, H * 0.18, 0.04).translate(0, H * 0.09, half + 0.01), 'shadow']];
  }
  if (k === 3) {
    const along = p.w >= p.h;
    const L = along ? W : D;
    const piers = merge([-1, 1].map((sx) => new BoxGeometry(0.3, H * 0.7, 0.5).translate(sx * (L / 2 - 0.15), H * 0.35, 0)));
    const deck = new BoxGeometry(L, 0.06, 0.45).translate(0, H * 0.72, 0);
    const rails = merge([-1, 1].map((sz) => new BoxGeometry(L, 0.04, 0.03).translate(0, H * 0.9, sz * 0.21)));
    const rot = (g: BufferGeometry) => (along ? g : g.rotateY(Math.PI / 2));
    return [[rot(piers), 'stone'], [rot(deck), 'wood'], [rot(rails), 'wood']];
  }
  const rock = rng.next() < 0.6 ? 'stone' : 'stone-dark';
  if (k === 4) {
    const rocks: BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) rocks.push(lump(rng.fork(i), seg(ctx, 1, 0), [(i - 1.5) * W * 0.22, H * (i === 1 || i === 2 ? 0.45 : 0.25), -D * 0.2], H * (i === 1 || i === 2 ? 0.45 : 0.3), 1));
    const fall = new BoxGeometry(W * 0.3, H * 0.85, 0.05).translate(0, H * 0.43, -D * 0.2 + H * 0.38);
    const pool = new CylinderGeometry(W * 0.3, W * 0.32, 0.03, s).scale(1, 1, 0.6).translate(0, 0.015, D * 0.2);
    return [[merge(rocks), rock], [merge([fall, pool]), 'water-still']];
  }
  if (k === 5) {
    const legs = merge([-1, 1].map((sx) => lump(rng.fork(`l${sx}`), seg(ctx, 1, 0), [sx * W * 0.32, H * 0.4, 0], Math.min(W, D) * 0.25, (H / (Math.min(W, D) * 0.25)) * 0.5)));
    const span: BufferGeometry[] = [];
    const n = seg(ctx, 11, 6);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * Math.PI;
      span.push(lump(rng.fork(`s${i}`), 0, [-Math.cos(t) * W * 0.32, H * 0.55 + Math.sin(t) * H * 0.3, 0], Math.min(W, D) * 0.24, 0.9));
    }
    return [[merge([legs, ...span]), rock]];
  }
  // rubble: broken blocks heaped up to about the given height, the biggest in the middle
  const heap: BufferGeometry[] = [];
  const n = seg(ctx, 9, 4);
  for (let i = 0; i < n; i++) {
    const c = i === 0 ? 0 : 1;
    const sz = H * (i === 0 ? 0.55 : rng.range(0.25, 0.4));
    const piece = rng.next() < 0.5 || i === 0 ? new BoxGeometry(sz * 1.3, sz, sz).rotateY(rng.range(0, 3)).rotateX(rng.range(-0.3, 0.3)) : lump(rng.fork(i), 0, [0, 0, 0], sz * 0.6, 0.7);
    heap.push(piece.translate(c * rng.range(-0.38, 0.38) * W, sz * (i === 0 ? 0.6 : 0.4), c * rng.range(-0.38, 0.38) * D));
  }
  return [[merge(heap), rock]];
});

/** Buoy (11): a floating red-and-white float with a small light on a pole (catalog `float`). */
export const buoy = gen('visitable.buoy', { w: 0.8, h: 0.8, height: 0.9 }, (p, _rng, ctx) => {
  const H = p.height;
  const s = seg(ctx, 10, 6);
  const float = new CylinderGeometry(0.22, 0.28, H * 0.3, s).translate(0, H * 0.15, 0);
  const band = new CylinderGeometry(0.2, 0.22, H * 0.1, s).translate(0, H * 0.35, 0);
  const pole = new CylinderGeometry(0.03, 0.04, H * 0.45, 5).translate(0, H * 0.6, 0);
  const lamp = new SphereGeometry(0.07, 6, 4).translate(0, H * 0.87, 0);
  return [[merge([float]), 'gem-red'], [band, 'plaster'], [pole, 'metal'], [lamp, 'fire']];
});

export const generators: ModelGenerator<any>[] = [
  artifact, obelisk, learningStone, magicWell, idol, starAxis, shrine, fountain, sign, corpse, rallyFlag, skull, treeOfKnowledge, refugeeCamp,
  fence, cargo, critter, ruin, buoy, wateringPlace,
];
