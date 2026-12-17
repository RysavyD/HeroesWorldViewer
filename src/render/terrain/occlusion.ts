/**
 * Baked ambient occlusion of the terrain (T50), per heightfield vertex (same order as `Heightfield.heights`):
 * - **contact shadow:** tiles covered by upright objects (forests, rocks, buildings…) and a soft margin around them darken,
 *   so objects sit on the ground even without the shadow map (low quality) and forests have dark floors;
 * - **cavity:** valley floors and the feet of hills (a vertex lower than its surroundings) darken a little.
 * No DOM; tested in Node.
 */
import { isFlatClass, isHiddenClass } from '../../model/h3objects.ts';
import { templateTiles, type World } from '../../model/world.ts';
import type { Heightfield, TileRect } from './heightmap.ts';

/** Strongest contact occlusion under a fully covered tile, and of the cavity term. */
export const CONTACT_OCCLUSION = 0.38;
export const CAVITY_OCCLUSION = 0.3;

/** 0–1 coverage of each tile of `rect` by blocked tiles of upright objects, blurred over the neighbours. */
export function coverage(world: World, rect: TileRect): Float32Array {
  const w = rect.w;
  const raw = new Float32Array(w * w);
  for (const o of world.objects) {
    if (o.z !== rect.z || isFlatClass(o.template.objClass) || isHiddenClass(o.template.objClass)) continue;
    for (const t of templateTiles(o.template)) {
      if (!t.blocked) continue;
      const x = o.x + t.dx - rect.x0;
      const y = o.y + t.dy - rect.y0;
      if (x >= 0 && y >= 0 && x < w && y < w) raw[y * w + x] = 1;
    }
  }
  // 3×3 blur with a heavier centre: soft margin one tile around objects
  const out = new Float32Array(w * w);
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= w) continue;
          const k = dx === 0 && dy === 0 ? 4 : 1;
          s += raw[yy * w + xx] * k;
          n += k;
        }
      }
      out[y * w + x] = s / n;
    }
  }
  return out;
}

/** Occlusion per heightfield vertex (0 = open, ~0.6 = darkest). */
export function terrainOcclusion(world: World, rect: TileRect, hf: Heightfield): Float32Array {
  const cov = coverage(world, rect);
  const w = rect.w;
  const n = hf.n;
  const occ = new Float32Array(n * n);
  // bilinear coverage between tile centres
  const covAt = (tx: number, ty: number) => {
    const fx = Math.min(w - 1, Math.max(0, tx - 0.5));
    const fy = Math.min(w - 1, Math.max(0, ty - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(w - 1, y0 + 1);
    const ax = fx - x0, ay = fy - y0;
    const c = (x: number, y: number) => cov[y * w + x];
    return (c(x0, y0) * (1 - ax) + c(x1, y0) * ax) * (1 - ay) + (c(x0, y1) * (1 - ax) + c(x1, y1) * ax) * ay;
  };
  const r = Math.max(1, Math.round(1 / hf.step)); // one tile in vertices
  const h = hf.heights;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      // cavity: how far the vertex sits below the mean of a ring one tile away
      let s = 0;
      let m = 0;
      for (const [di, dj] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        s += h[jj * n + ii];
        m++;
      }
      const cavity = m ? Math.min(1, Math.max(0, (s / m - h[j * n + i]) * 1.2)) : 0;
      const contact = covAt(i * hf.step, j * hf.step);
      occ[j * n + i] = Math.min(0.6, contact * CONTACT_OCCLUSION + cavity * CAVITY_OCCLUSION);
    }
  }
  return occ;
}
