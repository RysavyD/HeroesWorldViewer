/**
 * Landscape features (T42): crater, lava flow, volcano, reef, kelp, cactus, sand dune.
 * Classes 118, 127, 158, 161, 125, 116, 148. Budget `terrain-feature` 3000 / 600 triangles.
 *
 * After the game sprites: a crater is a dark pit with a rubble rim (AVLct*, AVLc1*), the lava flow a crust of dark rock
 * with glowing cracks (AVLlav*), the volcano a low smoking cone with lava in the mouth (AVLvol*), reefs rocks
 * sticking out of the sea (AVLref*), kelp green strands on the water (AVLklp*), cacti spiky agave-like rosettes
 * (AVLca*), dunes ridged sand mounds (AVLdun*). Crater, lava flow and dunes are low heightfields over the terrain
 * rather than terrain edits (T31 keeps the heightmap per tile; these features are smaller than a tile's relief).
 */
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';
import { fitToFootprint, lump, merge, parts, rockMaterial, T, tube, waveNoise } from './geom.ts';
import type { MaterialKey, ModelContext, ModelGenerator } from './types.ts';

export interface FeatureParams {
  w: number;
  h: number;
  height: number;
}

type Part = [BufferGeometry, MaterialKey];
const meta = (p: FeatureParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });

/** Grid segments for a heightfield so that it stays within the triangle budget. */
function segments(p: FeatureParams, ctx: ModelContext, target: number): [number, number] {
  const tris = ctx.detail === 'high' ? target : target / 5;
  const per = Math.max(1, Math.sqrt(tris / 2 / (p.w * p.h)));
  return [Math.max(2, Math.round(p.w * per)), Math.max(2, Math.round(p.h * per))];
}

/** Non-indexed heightfield over the footprint; `f(x, z)` gives the height. */
function field(p: FeatureParams, segs: [number, number], f: (x: number, z: number) => number): BufferGeometry {
  const g = new PlaneGeometry(p.w, p.h, segs[0], segs[1]).rotateX(-Math.PI / 2).toNonIndexed();
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(0, f(pos.getX(i), pos.getZ(i))));
  g.computeVertexNormals();
  return g;
}

/**
 * Sorts the triangles of a non-indexed geometry into `n` groups by their centroid; `which` returns the group index
 * or −1 to drop the triangle (irregular outlines).
 */
function classify(g: BufferGeometry, n: number, which: (x: number, y: number, z: number) => number): BufferGeometry[] {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const P: number[][] = Array.from({ length: n }, () => []);
  const N: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < pos.count; t += 3) {
    const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
    const cy = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
    const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
    const k = which(cx, cy, cz);
    if (k < 0) continue;
    for (let j = 0; j < 3; j++) {
      P[k].push(pos.getX(t + j), pos.getY(t + j), pos.getZ(t + j));
      N[k].push(nor.getX(t + j), nor.getY(t + j), nor.getZ(t + j));
    }
  }
  return P.map((p, k) => {
    const r = new BufferGeometry();
    r.setAttribute('position', new Float32BufferAttribute(p, 3));
    r.setAttribute('normal', new Float32BufferAttribute(N[k], 3));
    return r;
  });
}

/**
 * Splits a non-indexed geometry along the iso-line `f(x, z) = 0`: triangles wholly on one side go to that side, the
 * ones the line crosses are cut at the interpolated crossing points. The outline then follows `f` smoothly instead of
 * the saw-tooth of whole grid triangles (`classify`). Returns [f < 0, f ≥ 0].
 */
function splitIso(g: BufferGeometry, f: (x: number, z: number) => number): [BufferGeometry, BufferGeometry] {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const P: [number[], number[]] = [[], []];
  const N: [number[], number[]] = [[], []];
  type V = { p: number[]; n: number[]; v: number };
  const vert = (i: number): V => ({ p: [pos.getX(i), pos.getY(i), pos.getZ(i)], n: [nor.getX(i), nor.getY(i), nor.getZ(i)], v: f(pos.getX(i), pos.getZ(i)) });
  const lerp = (a: V, b: V): V => {
    const t = a.v / (a.v - b.v);
    const m = (x: number[], y: number[]) => x.map((q, k) => q + (y[k] - q) * t);
    const n = m(a.n, b.n), l = Math.hypot(n[0], n[1], n[2]) || 1;
    return { p: m(a.p, b.p), n: n.map((q) => q / l), v: 0 };
  };
  const emit = (side: 0 | 1, ...vs: V[]) => {
    for (const q of vs) {
      P[side].push(...q.p);
      N[side].push(...q.n);
    }
  };
  for (let t = 0; t < pos.count; t += 3) {
    const v = [vert(t), vert(t + 1), vert(t + 2)];
    const s = v.map((q) => (q.v < 0 ? 0 : 1) as 0 | 1);
    if (s[0] === s[1] && s[1] === s[2]) {
      emit(s[0], ...v);
      continue;
    }
    // the lone vertex (side differs from the other two); rotate so it is first, keeping the winding
    const k = s[0] !== s[1] && s[0] !== s[2] ? 0 : s[1] !== s[0] && s[1] !== s[2] ? 1 : 2;
    const a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3];
    const ab = lerp(a, b), ac = lerp(a, c);
    emit(s[k], a, ab, ac);
    const o = (1 - s[k]) as 0 | 1;
    emit(o, ab, b, c, ab, c, ac);
  }
  return P.map((p, k) => {
    const r = new BufferGeometry();
    r.setAttribute('position', new Float32BufferAttribute(p, 3));
    r.setAttribute('normal', new Float32BufferAttribute(N[k], 3));
    return r;
  }) as [BufferGeometry, BufferGeometry];
}

/** Splits by the mean height of each triangle: below `y` → low, else high. */
function splitByHeight(g: BufferGeometry, y: number): { low: BufferGeometry; high: BufferGeometry } {
  const [low, high] = classify(g, 2, (_x, cy) => (cy < y ? 0 : 1));
  return { low, high };
}

/** 0 at the footprint edge, 1 inside (smooth), so heightfields meet the terrain without a step. */
function edgeFade(p: FeatureParams, x: number, z: number, border = 0.3): number {
  const e = Math.min(1 - Math.abs(x) / (p.w / 2), 1 - Math.abs(z) / (p.h / 2)) * Math.min(p.w, p.h) / 2 / border;
  const t = Math.min(1, Math.max(0, e));
  return t * t * (3 - 2 * t);
}

function darkRock(ctx: ModelContext): MaterialKey {
  return ctx.terrain === T.lava ? 'lava-rock' : ctx.terrain === T.sand ? 'sand-stone' : 'stone-dark';
}

const out = (list: Part[], p: FeatureParams) => fitToFootprint(parts(list.filter(([g]) => g.getAttribute('position').count > 0)), p.w, p.h, p.height);

// ---------- crater ----------

/** Dark pit with a rubble rim: an elliptic ring of rocks around a sunken dark floor. */
export const crater: ModelGenerator<FeatureParams> = {
  id: 'feature.crater',
  category: 'terrain-feature',
  defaults: { w: 2, h: 1, height: 0.35 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const rx = p.w / 2 - 0.12, rz = p.h / 2 - 0.12;
    const noise = waveNoise(rng.fork('n'), 5, [1.5, 4]);
    // floor: a low bowl, dark, rising to the rim
    const floor = field(p, segments(p, ctx, 700), (x, z) => {
      const d = Math.hypot(x / rx, z / rz);
      const rim = Math.exp(-((d - 0.85) ** 2) / 0.05);
      return (0.02 + p.height * 0.6 * rim * (0.8 + 0.3 * noise(x, 0, z))) * edgeFade(p, x, z, 0.15);
    });
    const [low, rim] = classify(floor, 2, (x, y, z) => {
      const d = Math.hypot(x / rx, z / rz);
      if (d > 1.08 + 0.1 * noise(x, 2, z)) return -1; // irregular outline, the terrain shows around
      return d < 0.7 && y < p.height * 0.15 ? 0 : 1;
    });
    const rocks: BufferGeometry[] = [];
    const n = Math.min(high ? 18 : 6, Math.round((high ? 10 : 5) * Math.sqrt(p.w * p.h)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const d = rng.range(0.7, 1);
      const r = Math.min(0.3, Math.min(p.w, p.h) * rng.range(0.12, 0.2));
      rocks.push(lump(rng.fork(i), high ? 1 : 0, [Math.cos(a) * rx * d, r * 0.5, Math.sin(a) * rz * d], r, 0.8));
    }
    const rock = darkRock(ctx);
    return out([[low, 'shadow'], [rim, rock], [merge(rocks), rock]], p);
  },
};

// ---------- lava flow ----------

/** Crust of dark rock with glowing cracks and pools. */
export const lavaFlow: ModelGenerator<FeatureParams> = {
  id: 'feature.lava-flow',
  category: 'terrain-feature',
  defaults: { w: 3, h: 4, height: 0.2 },
  meta,
  build(p, rng, ctx) {
    const big = waveNoise(rng.fork('b'), 6, [0.6, 1.5]);
    const crack = waveNoise(rng.fork('c'), 6, [2.5, 5]);
    const g = field(p, segments(p, ctx, 2600), (x, z) => {
      // ridges of crust; cracks follow the zero lines of the noise
      const c = Math.abs(crack(x, 0, z) + 0.4 * big(x, 0, z));
      const crust = Math.min(1, c * 1.8);
      return (0.015 + p.height * crust * (0.7 + 0.3 * big(x, 1, z))) * edgeFade(p, x, z, 0.4);
    });
    const [low, high] = classify(g, 2, (x, _y, z) => {
      const m = edgeFade(p, x, z, 0.8) * (0.7 + 0.5 * big(x, 2, z));
      if (m < 0.18) return -1; // ragged outline instead of a rectangle
      const c = Math.abs(crack(x, 0, z) + 0.4 * big(x, 0, z));
      return c < 0.22 && m > 0.4 ? 0 : 1; // glowing cracks along the noise zero lines
    });
    return out([[low, 'lava'], [high, 'lava-rock']], p);
  },
};

// ---------- volcano ----------

/** Low cone of lava rock with a glowing mouth and lava streaks down the slope. */
export const volcano: ModelGenerator<FeatureParams> = {
  id: 'feature.volcano',
  category: 'terrain-feature',
  defaults: { w: 2, h: 2, height: 1.0 },
  meta,
  build(p, rng, ctx) {
    const noise = waveNoise(rng.fork('n'), 7, [3, 8]);
    const streak = waveNoise(rng.fork('s'), 4, [3, 6]);
    const R = Math.min(p.w, p.h) / 2;
    const mouth = R * 0.34;
    const g = field(p, segments(p, ctx, 2600), (x, z) => {
      const d = Math.hypot(x * (R / (p.w / 2)), z * (R / (p.h / 2))) / R;
      const cone = d < 0.34 ? 1 - (0.34 - d) * 1.4 : Math.max(0, 1 - (d - 0.34) / 0.66) ** 1.2;
      return p.height * cone * (0.82 + 0.25 * noise(x, 0, z)) * edgeFade(p, x, z, 0.2);
    });
    // lava: in the mouth and in narrow streaks running down
    const pos = g.getAttribute('position');
    const hot: number[] = [], hotN: number[] = [], cold: number[] = [], coldN: number[] = [];
    const nor = g.getAttribute('normal');
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      const d = Math.hypot(cx, cz);
      const a = Math.atan2(cz, cx);
      const isHot = d < mouth * 0.95 || (d < R * 0.8 && Math.abs(Math.sin(a * 2.5 + streak(cx, 0, cz))) < 0.08 + 0.05 * (1 - d / R));
      const [P, N] = isHot ? [hot, hotN] : [cold, coldN];
      for (let k = 0; k < 3; k++) {
        P.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k));
        N.push(nor.getX(t + k), nor.getY(t + k), nor.getZ(t + k));
      }
    }
    const mk = (P: number[], N: number[]) => {
      const r = new BufferGeometry();
      r.setAttribute('position', new Float32BufferAttribute(P, 3));
      r.setAttribute('normal', new Float32BufferAttribute(N, 3));
      return r;
    };
    const list: Part[] = [[mk(cold, coldN), 'stone-dark'], [mk(hot, hotN), 'lava']];
    // a few boulders at the foot
    const rocks: BufferGeometry[] = [];
    for (let i = 0; i < (ctx.detail === 'high' ? 6 : 3); i++) {
      const a = rng.range(0, Math.PI * 2);
      rocks.push(lump(rng.fork(i), 0, [Math.cos(a) * R * 0.85, 0.05, Math.sin(a) * R * 0.85], R * 0.09, 0.7));
    }
    list.push([merge(rocks), 'lava-rock']);
    return out(list, p);
  },
};

// ---------- reef ----------

/** Rocks rising out of the sea (placed with `float` so the base is under water): 2–4 weathered lumps. */
export const reef: ModelGenerator<FeatureParams> = {
  id: 'feature.reef',
  category: 'terrain-feature',
  defaults: { w: 0.8, h: 0.8, height: 0.55 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const rocks: BufferGeometry[] = [];
    const n = 2 + rng.int(3);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), d = i === 0 ? 0 : R * rng.range(0.35, 0.6);
      const r = R * (i === 0 ? 0.5 : rng.range(0.25, 0.38));
      const hgt = p.height * (i === 0 ? 1 : rng.range(0.4, 0.75));
      rocks.push(lump(rng.fork(i), high ? 2 : 1, [Math.cos(a) * d, hgt / 2, Math.sin(a) * d], r, hgt / 2 / r));
    }
    const g = merge(rocks);
    // weed / wet band near the waterline (lower part), weathered rock above
    const { low, high: top } = splitByHeight(g, p.height * 0.35);
    return out([[top, 'stone-rust'], [low, 'moss']], p);
  },
};

// ---------- kelp ----------

/** Green strands floating on the water: a few wavy ribbons lying on the surface. */
export const kelp: ModelGenerator<FeatureParams> = {
  id: 'feature.kelp',
  category: 'terrain-feature',
  defaults: { w: 0.9, h: 0.9, height: 0.06 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const P: number[] = [];
    const n = high ? 8 + rng.int(4) : 4;
    const steps = high ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a0 = rng.range(0, Math.PI * 2);
      const len = R * rng.range(1.1, 1.8);
      const wid = R * rng.range(0.05, 0.09);
      let x = rng.range(-R, R) * 0.6, z = rng.range(-R, R) * 0.6, a = a0;
      const y = p.height * rng.range(0.4, 1);
      for (let s = 0; s < steps; s++) {
        const nx = x + Math.cos(a) * (len / steps), nz = z + Math.sin(a) * (len / steps);
        const px = -Math.sin(a) * wid, pz = Math.cos(a) * wid;
        // quad (two triangles) facing up
        P.push(x - px, y, z - pz, nx + px, y, nz + pz, nx - px, y, nz - pz);
        P.push(x - px, y, z - pz, x + px, y, z + pz, nx + px, y, nz + pz);
        x = nx;
        z = nz;
        a += rng.range(-0.6, 0.6);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return out([[g, 'kelp']], p);
  },
};

// ---------- cactus ----------

/** Spiky agave-like rosette (most), sometimes a columnar cactus with arms. */
export const cactus: ModelGenerator<FeatureParams> = {
  id: 'feature.cactus',
  category: 'terrain-feature',
  defaults: { w: 0.8, h: 0.8, height: 0.9 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const list: Part[] = [];
    if (rng.next() < 0.7) {
      // rosette of long pointed leaves, outer ones bent outwards
      const leaves: BufferGeometry[] = [];
      const n = high ? 11 + rng.int(5) : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
        const tilt = rng.range(0.25, 1.1); // 0 = upright
        const len = p.height * rng.range(0.6, 1) * (1.1 - tilt * 0.35);
        const tip: [number, number, number] = [Math.cos(a) * Math.sin(tilt) * len, Math.cos(tilt) * len, Math.sin(a) * Math.sin(tilt) * len];
        leaves.push(tube([0, 0.02, 0], tip, R * 0.26, R * 0.01, 3));
      }
      list.push([merge(leaves), 'cactus']);
      if (high && rng.next() < 0.5) {
        // a flower stalk
        list.push([tube([0, 0, 0], [0, p.height, 0], R * 0.03, R * 0.015, 4), 'wood']);
        list.push([new ConeGeometry(R * 0.1, p.height * 0.12, 5).translate(0, p.height * 0.94, 0), 'petals']);
      }
    } else {
      // columnar cactus: trunk and 1–2 arms
      const r = R * 0.22;
      const segs = high ? 10 : 6;
      const g: BufferGeometry[] = [new CylinderGeometry(r * 0.9, r, p.height * 0.92, segs).translate(0, p.height * 0.46, 0)];
      g.push(new ConeGeometry(r * 0.9, p.height * 0.08, segs).translate(0, p.height * 0.96, 0));
      for (let k = 0; k < 1 + rng.int(2); k++) {
        const s = k === 0 ? 1 : -1;
        const y0 = p.height * rng.range(0.35, 0.55);
        const out1 = R * 0.55;
        g.push(tube([0, y0, 0], [s * out1, y0 + R * 0.1, 0], r * 0.6, r * 0.55, segs));
        g.push(tube([s * out1, y0 + R * 0.05, 0], [s * out1, y0 + p.height * 0.3, 0], r * 0.55, r * 0.5, segs));
      }
      list.push([merge(g), 'cactus']);
    }
    return out(list, p);
  },
};

// ---------- dune ----------

/** Ridged sand mound: crest across the footprint, steep lee side, wind ripples. */
export const dune: ModelGenerator<FeatureParams> = {
  id: 'feature.dune',
  category: 'terrain-feature',
  defaults: { w: 2, h: 1, height: 0.4 },
  meta,
  build(p, rng, ctx) {
    const wave = waveNoise(rng.fork('w'), 4, [0.8, 2]);
    const dir = rng.range(-0.5, 0.5);
    // 1–2 crescent crests across the footprint, each with a gentle windward and a steep lee side
    const crests = p.w >= 2 ? 2 : 1;
    const offs = Array.from({ length: crests }, (_, i) => (crests === 1 ? 0 : (i - 0.5) * 0.9) + rng.range(-0.15, 0.15));
    const height = (x: number, z: number) => {
      const along = x * Math.cos(dir) + z * Math.sin(dir);
      let h = 0;
      offs.forEach((o, i) => {
        // crests are shifted along their length and bent (crescent)
        const xs = along / (p.w / 2) - o;
        const bend = 0.35 * xs * xs;
        const u = (z * Math.cos(dir) - x * Math.sin(dir)) / (p.h / 2) + bend - (i % 2 ? 0.2 : -0.1) + 0.2 * wave(x, i, z);
        const prof = u < 0 ? Math.exp(-(u * u) / 0.35) : Math.exp(-(u * u) / 0.08);
        const len = Math.exp(-(xs * xs) / (crests === 1 ? 0.8 : 0.35));
        h = Math.max(h, prof * len * (i === 0 ? 1 : 0.75));
      });
      const ripple = 0.04 * Math.sin((z * Math.cos(dir) - x * Math.sin(dir)) * 22 + wave(x, 3, z) * 2);
      return p.height * (h + ripple * h) * edgeFade(p, x, z, 0.25);
    };
    const g = field(p, segments(p, ctx, 2000), height);
    // only the mounds themselves: the flat sand around them is the terrain
    const [sand] = classify(g, 1, (_x, y) => (y < p.height * 0.06 ? -1 : 0));
    return out([[sand, 'sand']], p);
  },
};

// ---------- hole and moss (T62) ----------

/** Rim material by terrain: soil, sand in the desert, snow, ash on lava. */
function rimMaterial(ctx: ModelContext): MaterialKey {
  return ctx.terrain === T.sand ? 'sand' : ctx.terrain === T.snow ? 'snow' : ctx.terrain === T.lava ? 'lava-rock' : 'soil';
}

/** Hole (124): a dark round pit with a low rim of thrown-up earth and a few clods. */
export const hole: ModelGenerator<FeatureParams> = {
  id: 'feature.hole',
  category: 'terrain-feature',
  defaults: { w: 1, h: 1, height: 0.15 },
  meta,
  build(p, rng, ctx) {
    const r = Math.min(p.w, p.h) / 2 - 0.08;
    const noise = waveNoise(rng.fork('n'), 4, [2, 5]);
    const g = field(p, segments(p, ctx, 500), (x, z) => {
      const d = Math.hypot(x, z) / r;
      const rim = Math.exp(-((d - 0.75) ** 2) / 0.04);
      return (0.01 + p.height * rim * (0.75 + 0.35 * noise(x, 0, z))) * edgeFade(p, x, z, 0.12);
    });
    const [pit, rim] = classify(g, 2, (x, y, z) => {
      const d = Math.hypot(x, z) / r;
      if (d > 1.05 + 0.12 * noise(x, 3, z)) return -1;
      return d < 0.55 && y < p.height * 0.3 ? 0 : 1;
    });
    const clods: BufferGeometry[] = [];
    for (let i = 0; i < (ctx.detail === 'high' ? 5 : 2); i++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(0.8, 1.0) * r;
      clods.push(lump(rng.fork(i), 0, [Math.cos(a) * d, 0.02, Math.sin(a) * d], rng.range(0.04, 0.07), 0.6));
    }
    const m = rimMaterial(ctx);
    return out([[pit, 'shadow'], [rim, m], [merge(clods), m]], p);
  },
};

/** Moss (132): flat cushions of moss spreading over the ground in an irregular patch. */
export const moss: ModelGenerator<FeatureParams> = {
  id: 'feature.moss',
  category: 'terrain-feature',
  defaults: { w: 1, h: 1, height: 0.06 },
  meta,
  build(p, rng, ctx) {
    const noise = waveNoise(rng.fork('n'), 5, [2, 6]);
    const fine = waveNoise(rng.fork('f'), 4, [8, 14]);
    const cover = (x: number, z: number) => noise(x, 0, z) * 0.6 + 0.4 - Math.hypot(x / (p.w / 2), z / (p.h / 2)) * 0.55;
    const g = field(p, segments(p, ctx, 600), (x, z) => {
      const c = Math.max(0, cover(x, z));
      return Math.min(1, c * 4) * p.height * (0.6 + 0.4 * fine(x, 0, z)) * edgeFade(p, x, z, 0.1);
    });
    const [patch] = classify(g, 1, (x, _y, z) => (cover(x, z) > 0.02 ? 0 : -1));
    return out([[patch, 'moss']], p);
  },
};

// ---------- HotA ground features (T85) ----------

export interface KindParams extends FeatureParams {
  kind: number;
}

/** Distance from (x, z) to a polyline. */
function polyDist(pts: [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

/** A jagged line across the footprint with a branch or two. */
function cracks(p: FeatureParams, rng: { range(a: number, b: number): number; next(): number }, n: number): [number, number][][] {
  const lines: [number, number][][] = [];
  const along = p.w >= p.h;
  for (let k = 0; k < n; k++) {
    const pts: [number, number][] = [];
    const steps = 6;
    const off = rng.range(-0.25, 0.25);
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps - 0.5) * 0.9 * (k === 0 ? 1 : 0.55) + (k === 0 ? 0 : rng.range(-0.2, 0.2));
      const v = off + rng.range(-0.12, 0.12);
      pts.push(along ? [u * p.w, v * p.h] : [v * p.w, u * p.h]);
    }
    lines.push(pts);
  }
  return lines;
}

/**
 * Ground features (HotA 139/29 fissures, 139/24 puddles, 139/26 limestone puddles, 140/8 limestone lake, SoD 117 canyon,
 * 154 tar pit, 14 swan pond): `kind` 0 fissures — dark jagged cracks with a raised broken rim; 1 puddles — irregular
 * patches of still water with a muddy edge; 2 canyon — a deep wide gorge between rock walls; 3 limestone — a pale terraced
 * basin with turquoise water; 4 tar — a black glossy pool.
 */
export const fissure: ModelGenerator<KindParams> = {
  id: 'feature.fissure',
  category: 'terrain-feature',
  defaults: { w: 2, h: 1, height: 0.15, kind: 0 },
  meta,
  build(p, rng, ctx) {
    const noise = waveNoise(rng.fork('n'), 5, [2, 5]);
    const rock = rockMaterial(ctx.terrain, rng.fork('m'));
    if (p.kind === 0 || p.kind === 2) {
      const canyon = p.kind === 2;
      const lines = cracks(p, rng.fork('c'), canyon ? 1 : 2 + (p.w * p.h > 2 ? 1 : 0));
      const width = canyon ? Math.min(p.w, p.h) * 0.16 : 0.07;
      // the outline is cut along the iso-lines (splitIso), so a moderate grid keeps it smooth within the budget
      const g = field(p, segments(p, ctx, 1900), (x, z) => {
        const d = Math.min(...lines.map((l) => polyDist(l, x, z))) / (width * (1 + 0.4 * noise(x, 0, z)));
        // a low broad lip of broken ground on both sides; the gap itself stays at the ground
        const rim = d < 1 ? 0 : Math.exp(-((d - 1.9) ** 2) / 1.6) * Math.min(1, (d - 1) * 2);
        return (0.008 + p.height * rim * (0.7 + 0.4 * noise(x, 1, z))) * edgeFade(p, x, z, 0.15);
      });
      // cut along the iso-lines of the crack distance: a smooth outline of the gap and of the broken rim (T90)
      const dist = (x: number, z: number) => Math.min(...lines.map((l) => polyDist(l, x, z))) / (width * (1 + 0.4 * noise(x, 0, z)));
      const [inner] = splitIso(g, (x, z) => dist(x, z) - 3.6);
      const [gap, edge] = splitIso(inner, (x, z) => dist(x, z) - 1.1);
      const list: Part[] = [[gap, 'shadow'], [edge, rock]];
      if (ctx.detail === 'high') {
        const stones: BufferGeometry[] = [];
        for (let i = 0; i < (canyon ? 8 : 4); i++) {
          const l = lines[rng.int(lines.length)], q = l[1 + rng.int(l.length - 2)];
          stones.push(lump(rng.fork(i), 0, [q[0] + rng.range(-1, 1) * width * 2.2, 0.02, q[1] + rng.range(-1, 1) * width * 2.2], rng.range(0.03, 0.07) * (canyon ? 2 : 1), 0.6));
        }
        list.push([merge(stones), rock]);
      }
      return out(list, p);
    }
    // pools: still water inside an irregular outline, a raised rim around it
    const rx = p.w / 2 - 0.1, rz = p.h / 2 - 0.1;
    const blobs = p.kind === 1 ? 1 + rng.int(3) : 1;
    const centres = Array.from({ length: blobs }, () => (blobs === 1 ? [0, 0] : [rng.range(-0.5, 0.5) * rx, rng.range(-0.4, 0.4) * rz]) as [number, number]);
    const shape = (x: number, z: number) => Math.min(...centres.map(([cx, cz]) => Math.hypot((x - cx) / (rx * (blobs === 1 ? 1 : 0.5)), (z - cz) / (rz * (blobs === 1 ? 1 : 0.55))))) * (1 + 0.18 * noise(x, 0, z));
    const terraces = p.kind === 3;
    const g = field(p, segments(p, ctx, 900), (x, z) => {
      const d = shape(x, z);
      const rim = terraces ? (d > 0.75 && d < 1.15 ? 0.6 + 0.4 * Math.round(Math.sin(d * 18) * 0.5 + 0.5) : 0) : Math.exp(-((d - 1) ** 2) / 0.02) * 0.5;
      return (0.006 + p.height * rim) * edgeFade(p, x, z, 0.1);
    });
    // the basin as one surface, the water a flat sheet at a waterline whose outline lies under the rising rim, so the
    // shore is the smooth slope of the rim and not triangles of the grid poking through the water (T90)
    const [rim] = splitIso(g, (x, z) => shape(x, z) - 1.2);
    const level = p.height * (terraces ? 0.3 : 0.12);
    const [water] = splitIso(field(p, segments(p, ctx, 400), () => level), (x, z) => shape(x, z) - (terraces ? 0.8 : 0.95));
    const waterMat: MaterialKey = p.kind === 4 ? 'shadow' : 'water-still';
    const rimMat: MaterialKey = terraces ? 'marble' : p.kind === 4 ? 'lava-rock' : ctx.terrain === T.snow ? 'snow' : 'soil';
    return out([[water, waterMat], [rim, rimMat]], p);
  },
};

/**
 * Ice (HotA 140/3 ice block, 140/14 glacier, 141/0 ice floes, T85): `kind` 0 a few big faceted blocks leaning together;
 * 1 glacier — a long cracked ridge of ice with snow on top; 2 floes — flat plates of ice on the ground or water.
 */
export const ice: ModelGenerator<KindParams> = {
  id: 'feature.ice',
  category: 'terrain-feature',
  defaults: { w: 2, h: 1, height: 0.8, kind: 0 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    if (p.kind === 2) {
      const plates: BufferGeometry[] = [];
      const n = Math.max(2, Math.round(p.w * p.h * (high ? 3 : 1.5)));
      for (let i = 0; i < n; i++) {
        const r = rng.range(0.15, 0.32);
        plates.push(new CylinderGeometry(r, r * 1.05, 0.04, high ? 7 : 5).scale(1, 1, rng.range(0.6, 1)).rotateY(rng.range(0, 3)).translate(rng.range(-0.5, 0.5) * (p.w - 0.4), 0.02, rng.range(-0.5, 0.5) * (p.h - 0.4)));
      }
      return out([[merge(plates), 'ice']], p);
    }
    const blocks: BufferGeometry[] = [];
    const snow: BufferGeometry[] = [];
    if (p.kind === 1) {
      const n = Math.max(3, Math.round(Math.max(p.w, p.h) * (high ? 3 : 2)));
      const along = p.w >= p.h;
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1) - 0.5) * (Math.max(p.w, p.h) - 0.5);
        const r = rng.range(0.28, 0.42) * Math.min(p.w, p.h);
        const h = p.height * rng.range(0.55, 1) * (1 - Math.abs(u) / Math.max(p.w, p.h));
        const c: [number, number, number] = along ? [u, h * 0.5, rng.range(-0.1, 0.1)] : [rng.range(-0.1, 0.1), h * 0.5, u];
        blocks.push(lump(rng.fork(i), 0, c, r, (h / r) * 0.6));
        snow.push(lump(rng.fork(`s${i}`), 0, [c[0], h * 0.92, c[2]], r * 0.6, 0.25));
      }
    } else {
      const n = high ? 3 + rng.int(3) : 3;
      for (let i = 0; i < n; i++) {
        const r = Math.min(p.w, p.h) * rng.range(0.18, 0.3);
        const h = p.height * (i === 0 ? 1 : rng.range(0.4, 0.8));
        blocks.push(new BoxGeometry(r * 1.4, h, r).rotateZ(rng.range(-0.25, 0.25)).rotateY(rng.range(0, 3)).translate(rng.range(-0.3, 0.3) * p.w, h / 2, rng.range(-0.3, 0.3) * p.h));
      }
    }
    const list: Part[] = [[merge(blocks), 'ice']];
    if (snow.length) list.push([merge(snow), 'snow']);
    return out(list, p);
  },
};

export const generators = [crater, lavaFlow, volcano, reef, kelp, cactus, dune, hole, moss, fissure, ice];
