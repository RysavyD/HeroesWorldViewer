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

export const generators: ModelGenerator<any>[] = [
  artifact, obelisk, learningStone, magicWell, idol, starAxis, shrine, fountain, sign, corpse, rallyFlag, skull, treeOfKnowledge, refugeeCamp,
];
