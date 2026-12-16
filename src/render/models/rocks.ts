/**
 * Rock generators. T27 ships the sample `rock.boulder`; mountains, outcrops and hills follow in T36.
 */
import { IcosahedronGeometry } from 'three';
import type { Rng } from './rng.ts';
import type { ModelGenerator } from './types.ts';

export interface BoulderParams {
  /** Footprint in tiles. */
  w: number;
  h: number;
  /** Height in tiles. */
  height: number;
}

/**
 * Smooth random bumpiness on the unit sphere: a few random waves along random directions.
 * A function of the direction only, so the duplicated vertices of a non-indexed mesh stay welded.
 */
function bumps(rng: Rng, waves = 5): (x: number, y: number, z: number) => number {
  const w = Array.from({ length: waves }, () => {
    const u = rng.range(-1, 1);
    const phi = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    return { dx: s * Math.cos(phi), dy: u, dz: s * Math.sin(phi), f: rng.range(1.5, 4), p: rng.range(0, Math.PI * 2), a: rng.range(0.4, 1) };
  });
  const total = w.reduce((s, q) => s + q.a, 0);
  return (x, y, z) => {
    let v = 0;
    for (const q of w) v += q.a * Math.sin((x * q.dx + y * q.dy + z * q.dz) * q.f + q.p);
    return v / total; // −1..1
  };
}

export const boulder: ModelGenerator<BoulderParams> = {
  id: 'rock.boulder',
  category: 'rock',
  defaults: { w: 1, h: 1, height: 0.7 },
  meta: (p) => ({ footprint: { w: p.w, h: p.h }, height: p.height }),
  build(p, rng, ctx) {
    const geo = new IcosahedronGeometry(1, ctx.detail === 'high' ? 3 : 1);
    const pos = geo.getAttribute('position');
    const bump = bumps(rng);
    const sx = (p.w / 2) * rng.range(0.7, 0.9);
    const sz = (p.h / 2) * rng.range(0.7, 0.9);
    // centre a bit above the ground, flattened base: y ∈ [0, height]
    const sy = p.height * 0.75;
    const cy = p.height - sy;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = 0.82 + 0.18 * bump(x, y, z); // 0.64..1
      pos.setXYZ(i, x * r * sx, Math.max(0, cy + y * r * sy), z * r * sz);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return { parts: [{ geometry: geo, material: rng.next() < 0.7 ? 'stone' : 'stone-dark' }] };
  },
};

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [boulder];
