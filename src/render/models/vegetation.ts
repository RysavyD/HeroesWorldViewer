/**
 * Small vegetation (T38): shrub, dead tree, stump, flowers, mushrooms, mandrake, mound, fallen log.
 * Classes 150, 119, 153, 120, 129, 131, 133, 130. Many pieces, cheap: vegetation budget 600 / 120 triangles.
 *
 * Shapes after the game sprites: twisted bare dead trees (AVLdead*), brown mushroom clusters (AVLms*),
 * sprawling green mandrake (AVLman*), patches of mixed blossoms (AVLfl*), earth mounds (AVLmd*).
 */
import { CircleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { fitToFootprint, lumpyBlob, merge, parts, splitBySlope, T, tube, waveNoise } from './geom.ts';
import type { MaterialKey, ModelGenerator, ModelParts } from './types.ts';

export interface VegetationParams {
  w: number;
  h: number;
  height: number;
}

const meta = (p: VegetationParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });
const fit = (m: ModelParts, p: VegetationParams) => fitToFootprint(m, p.w, p.h, p.height);

/** Bush of 2–4 lumpy blobs on the ground. */
export const shrub: ModelGenerator<VegetationParams> = {
  id: 'vegetation.shrub',
  category: 'vegetation',
  defaults: { w: 0.8, h: 0.8, height: 0.6 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const noise = waveNoise(rng.fork('n'), 5, [2, 5]);
    const fine = waveNoise(rng.fork('f'), 5, [7, 13]);
    const n = high ? 2 + rng.int(3) : 2;
    const blobs: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const r = R * (i === 0 ? 0.6 : rng.range(0.38, 0.5));
      const a = rng.range(0, Math.PI * 2);
      const d = i === 0 ? 0 : R * 0.4;
      const squash = (p.height / R) * 0.55;
      blobs.push(lumpyBlob(noise, fine, high ? 1 : 0, [Math.sin(a) * d, r * squash * 0.85, Math.cos(a) * d], r, squash));
    }
    const crown = merge(blobs);
    const dry = (ctx.terrain === T.rough || ctx.terrain === T.dirt || ctx.terrain === T.sand) && rng.next() < 0.35;
    const leaves: MaterialKey = dry ? 'leaves-dead' : 'leaves';
    if (ctx.terrain === T.snow) {
      const { flat, steep } = splitBySlope(crown, 0.6);
      return fit(parts([[steep, leaves], [flat, 'snow']]), p);
    }
    return fit(parts([[crown, leaves]]), p);
  },
};

/** Bare dead tree: recursive branching tubes, twisted. */
export const deadTree: ModelGenerator<VegetationParams> = {
  id: 'vegetation.dead',
  category: 'vegetation',
  defaults: { w: 1, h: 1, height: 1.6 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const depth = high ? 3 : 2;
    const sides = high ? 5 : 3;
    const tubes: BufferGeometry[] = [];
    const grow = (a: [number, number, number], dir: [number, number, number], len: number, r: number, level: number) => {
      const b: [number, number, number] = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len];
      tubes.push(tube(a, b, r, r * 0.62, sides));
      if (level >= depth) return;
      const kids = level === 0 ? 3 : 2 + rng.int(2);
      const yaw0 = rng.range(0, Math.PI * 2);
      for (let k = 0; k < kids; k++) {
        const yaw = yaw0 + (k / kids) * Math.PI * 2 + rng.range(-0.5, 0.5);
        const tilt = rng.range(0.45, 0.95); // from vertical
        // blend parent direction with an outward direction
        const ox = Math.sin(yaw) * Math.sin(tilt), oy = Math.cos(tilt), oz = Math.cos(yaw) * Math.sin(tilt);
        const nx = dir[0] * 0.35 + ox, ny = dir[1] * 0.35 + oy, nz = dir[2] * 0.35 + oz;
        const l = Math.hypot(nx, ny, nz);
        grow(b, [nx / l, ny / l, nz / l], len * rng.range(0.55, 0.75), r * 0.62, level + 1);
      }
    };
    const H = p.height;
    const lean = [rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)];
    const l = Math.hypot(lean[0], lean[1], lean[2]);
    grow([0, 0, 0], [lean[0] / l, lean[1] / l, lean[2] / l], H * rng.range(0.38, 0.48), Math.max(0.03, H * 0.04), 0);
    return fit(parts([[merge(tubes), 'bark']]), p);
  },
};

/** Tree stump: bark cylinder, cut top, a few roots. */
export const stump: ModelGenerator<VegetationParams> = {
  id: 'vegetation.stump',
  category: 'vegetation',
  defaults: { w: 1, h: 1, height: 0.35 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const sides = high ? 10 : 6;
    const r = Math.min(p.w, p.h) * rng.range(0.18, 0.24);
    const H = p.height * rng.range(0.8, 1);
    const side = new CylinderGeometry(r * 0.95, r * 1.1, H, sides, 1, true).translate(0, H / 2, 0);
    // slanted cut: tilt the top ring a little
    const pos = side.getAttribute('position');
    const tilt = rng.range(-0.15, 0.15);
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > H / 2) pos.setY(i, H + pos.getX(i) * tilt);
    side.computeVertexNormals();
    const top = new CircleGeometry(r * 0.95, sides).rotateX(-Math.PI / 2);
    const tp = top.getAttribute('position');
    for (let i = 0; i < tp.count; i++) tp.setY(i, H + tp.getX(i) * tilt);
    top.computeVertexNormals();
    const roots: BufferGeometry[] = [side];
    const nRoots = high ? 4 : 2;
    for (let i = 0; i < nRoots; i++) {
      const a = (i / nRoots) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const out = r * rng.range(1.6, 2.1);
      roots.push(tube([Math.sin(a) * r * 0.7, H * 0.3, Math.cos(a) * r * 0.7], [Math.sin(a) * out, 0, Math.cos(a) * out], r * 0.3, r * 0.08, high ? 4 : 3));
    }
    return fit(parts([[merge(roots), 'bark'], [top, 'wood']]), p);
  },
};

/** Patch of flowers: low blobs with the multicoloured blossom texture. */
export const flowers: ModelGenerator<VegetationParams> = {
  id: 'vegetation.flowers',
  category: 'vegetation',
  defaults: { w: 0.7, h: 0.7, height: 0.3 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const noise = waveNoise(rng.fork('n'), 4, [3, 7]);
    const fine = waveNoise(rng.fork('f'), 4, [9, 15]);
    const n = high ? 3 + rng.int(3) : 2;
    const blobs: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const r = R * rng.range(0.5, 0.65);
      const a = rng.range(0, Math.PI * 2);
      const d = R * rng.range(0, 0.4);
      const squash = (p.height / r) * 0.5;
      blobs.push(lumpyBlob(noise, fine, high ? 1 : 0, [Math.sin(a) * d, r * squash * 0.6, Math.cos(a) * d], r, squash));
    }
    return fit(parts([[merge(blobs), 'petals']]), p);
  },
};

/** Cluster of mushrooms: pale stems, brown spotted caps; one bigger in the middle. */
export const mushrooms: ModelGenerator<VegetationParams> = {
  id: 'vegetation.mushrooms',
  category: 'vegetation',
  defaults: { w: 1, h: 1, height: 0.4 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const n = high ? 4 + rng.int(4) : 3;
    const stems: BufferGeometry[] = [];
    const caps: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const big = i === 0;
      const h = p.height * (big ? rng.range(0.85, 1) : rng.range(0.35, 0.7));
      const cr = R * (big ? rng.range(0.45, 0.55) : rng.range(0.22, 0.32));
      const a = rng.range(0, Math.PI * 2);
      const d = big ? 0 : rng.range(R * 0.35, R - cr);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      const capH = cr * rng.range(0.55, 0.8);
      const stemTop = h - capH * 0.7;
      stems.push(new CylinderGeometry(cr * 0.28, cr * 0.36, stemTop, high ? 6 : 4, 1, true).translate(x, stemTop / 2, z));
      const cap = new SphereGeometry(cr, high ? 8 : 5, high ? 3 : 2, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.scale(1, capH / cr, 1).translate(x, stemTop - capH * 0.3, z);
      caps.push(cap);
    }
    return fit(parts([[merge(stems), 'plaster'], [merge(caps), 'mushroom']]), p);
  },
};

/** Mandrake: a low rosette of long leaves spreading over the ground. */
export const mandrake: ModelGenerator<VegetationParams> = {
  id: 'vegetation.mandrake',
  category: 'vegetation',
  defaults: { w: 0.8, h: 0.8, height: 0.4 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const R = Math.min(p.w, p.h) / 2;
    const n = high ? 5 + rng.int(2) : 4; // ≤ 6 × 80 + bud, within the 600 budget
    const leaves: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const len = R * rng.range(0.4, 0.5);
      const lift = rng.range(0.3, 1.0); // radians above the ground
      const g = new IcosahedronGeometry(1, high ? 1 : 0).scale(len, 0.03, len * 0.28);
      g.translate(len, 0, 0); // leaf base at the centre
      g.rotateZ(lift * 0.6);
      g.rotateY(yaw);
      g.translate(0, p.height * 0.15, 0);
      leaves.push(g);
    }
    // central bud
    leaves.push(new IcosahedronGeometry(1, 0).scale(R * 0.12, p.height * 0.45, R * 0.12).translate(0, p.height * 0.45, 0));
    return fit(parts([[merge(leaves), 'leaves']]), p);
  },
};

/** Earth mound: smooth low dome with a little noise, edges down to the ground. */
export const mound: ModelGenerator<VegetationParams> = {
  id: 'vegetation.mound',
  category: 'vegetation',
  defaults: { w: 2, h: 1, height: 0.4 },
  meta,
  build(p, rng, ctx) {
    // flattened hemisphere with an elliptic rim on the ground (no flat skirt), bumpy
    const high = ctx.detail === 'high';
    const g = new SphereGeometry(1, high ? 14 : 7, high ? 5 : 3, 0, Math.PI * 2, 0, Math.PI / 2);
    const noise = waveNoise(rng, 4, [2, 5]);
    const top = p.height * rng.range(0.8, 1);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const k = 1 + 0.12 * noise(x * 2, y * 2, z * 2) * Math.min(1, y * 4); // the rim stays on the ground
      pos.setXYZ(i, x * (p.w * 0.46) * k, y ** 1.4 * top * k, z * (p.h * 0.46) * k);
    }
    g.computeVertexNormals();
    return fit(parts([[g, ctx.terrain === T.snow ? 'snow' : 'soil']]), p);
  },
};

/** Fallen log along the model's x axis: bark, cut ends, branch stubs. */
export const log: ModelGenerator<VegetationParams> = {
  id: 'vegetation.log',
  category: 'vegetation',
  defaults: { w: 2, h: 1, height: 0.3 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const sides = high ? 9 : 5;
    const r = Math.min(p.height / 2, p.h * 0.18);
    const half = (p.w / 2) * rng.range(0.75, 0.9);
    const bend = rng.range(-0.06, 0.06) * p.w;
    const body: BufferGeometry[] = [tube([-half, r, -bend], [half, r * 0.9, bend], r, r * 0.85, sides)];
    const stubs = high ? 2 : 1;
    for (let i = 0; i < stubs; i++) {
      const x = rng.range(-half * 0.6, half * 0.6);
      const a = rng.range(-1, 1);
      body.push(tube([x, r, 0], [x + 0.08, r + r * 1.4 * Math.cos(a), r * 1.4 * Math.sin(a)], r * 0.3, r * 0.15, 4));
    }
    const ends = [
      new CircleGeometry(r, sides).rotateY(-Math.PI / 2).translate(-half, r, -bend),
      new CircleGeometry(r * 0.85, sides).rotateY(Math.PI / 2).translate(half, r * 0.9, bend),
    ];
    return fit(parts([[merge(body), 'bark'], [merge(ends), 'wood']]), p);
  },
};

/** All generators of this chunk (registry.ts). */
/**
 * Reeds (HotA 139/28, T85): dense tufts of thin leaning blades with brown cattail heads, a few dry blades among them.
 * Stands at the water's edge and in the swamp.
 */
export const reeds: ModelGenerator<VegetationParams> = {
  id: 'vegetation.reeds',
  category: 'vegetation',
  defaults: { w: 1, h: 1, height: 0.7 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const tufts = high ? 4 + rng.int(3) : 2;
    const green: BufferGeometry[] = [], dry: BufferGeometry[] = [], heads: BufferGeometry[] = [];
    const R = Math.min(p.w, p.h) / 2;
    for (let t = 0; t < tufts; t++) {
      const a = rng.range(0, Math.PI * 2), d = R * Math.sqrt(rng.next()) * 0.75;
      const cx = Math.sin(a) * d, cz = Math.cos(a) * d;
      const blades = high ? 7 : 4;
      for (let i = 0; i < blades; i++) {
        const h = p.height * rng.range(0.55, 1);
        const lean = rng.range(0, 0.25) * h, dir = rng.range(0, Math.PI * 2);
        const base: [number, number, number] = [cx + rng.range(-0.04, 0.04), 0, cz + rng.range(-0.04, 0.04)];
        const tip: [number, number, number] = [base[0] + Math.sin(dir) * lean, h, base[2] + Math.cos(dir) * lean];
        (rng.next() < 0.2 ? dry : green).push(tube(base, tip, 0.012, 0.002, 3));
        if (i === 0 && rng.next() < 0.7) {
          // a cattail: a stiff stalk with a brown head below the tip
          const top: [number, number, number] = [base[0] + Math.sin(dir) * lean * 0.5, h * 1.05, base[2] + Math.cos(dir) * lean * 0.5];
          green.push(tube(base, top, 0.008, 0.006, 3));
          heads.push(new CylinderGeometry(0.022, 0.022, h * 0.14, high ? 6 : 4).translate(top[0], top[1] - h * 0.12, top[2]));
        }
      }
    }
    const list: [BufferGeometry, MaterialKey][] = [[merge(green), 'leaves'], [merge(heads), 'bark']];
    if (dry.length) list.push([merge(dry), 'leaves-dead']);
    return fit(parts(list), p);
  },
};

/**
 * Carnivorous plant (HotA 140/11 predatory plant, 139/20, T85): a thick curved stem from a leaf rosette, crowned with an
 * open trap of two jaw lobes lined with pale teeth.
 */
export const carnivore: ModelGenerator<VegetationParams> = {
  id: 'vegetation.carnivore',
  category: 'vegetation',
  defaults: { w: 1, h: 1, height: 1 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const H = p.height;
    const heads = high && Math.min(p.w, p.h) >= 1.5 ? 2 : 1;
    const stems: BufferGeometry[] = [], lobes: BufferGeometry[] = [], teeth: BufferGeometry[] = [], leaves: BufferGeometry[] = [];
    for (let k = 0; k < heads; k++) {
      const a = (k / heads) * Math.PI * 2 + rng.range(0, 1);
      const off = heads > 1 ? Math.min(p.w, p.h) * 0.22 : 0;
      const bx = Math.sin(a) * off, bz = Math.cos(a) * off;
      const h = H * (k === 0 ? 0.75 : rng.range(0.45, 0.65));
      const bend = rng.range(0.1, 0.2) * H;
      const mid: [number, number, number] = [bx + Math.sin(a) * bend, h * 0.55, bz + Math.cos(a) * bend];
      const top: [number, number, number] = [bx + Math.sin(a) * bend * 0.4, h, bz + Math.cos(a) * bend * 0.4];
      stems.push(tube([bx, 0, bz], mid, H * 0.05, H * 0.04, high ? 6 : 3), tube(mid, top, H * 0.04, H * 0.035, high ? 6 : 3));
      // two half-sphere jaws opened apart
      const r = H * 0.16;
      const segs = high ? 7 : 5;
      for (const s of [-1, 1]) {
        // a shallow cup per jaw, opened back like a clam: the red inside faces the viewer and the sky
        const jaw = new SphereGeometry(r, segs, high ? 3 : 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).rotateX(s < 0 ? Math.PI - 0.9 : 0.9);
        lobes.push(jaw.translate(top[0], top[1] + r * 0.6, top[2] + s * r * 0.45));
        if (high) for (let i = 0; i < 4; i++) {
          const t = (i / 4) * Math.PI * 2;
          teeth.push(new ConeGeometry(r * 0.08, r * 0.3, 3).translate(top[0] + Math.cos(t) * r * 0.9, top[1] + r * 0.6 + s * r * 0.3, top[2] + Math.sin(t) * r * 0.9));
        }
      }
      for (let i = 0; i < (high ? 3 : 2); i++) {
        const t = rng.range(0, Math.PI * 2);
        leaves.push(new SphereGeometry(H * 0.12, high ? 5 : 4, 2).scale(1, 0.18, 0.45).rotateY(t).translate(bx + Math.cos(t) * H * 0.12, H * 0.02, bz - Math.sin(t) * H * 0.12));
      }
    }
    return fit(parts([[merge(stems), 'leaves'], [merge(leaves), 'leaves'], [merge(lobes), 'gem-red'], ...(teeth.length ? ([[merge(teeth), 'bone']] as [BufferGeometry, MaterialKey][]) : [])]), p);
  },
};

export const generators: ModelGenerator<any>[] = [shrub, deadTree, stump, flowers, mushrooms, mandrake, mound, log, reeds, carnivore];
