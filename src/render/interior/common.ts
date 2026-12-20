/**
 * Shared parts of the town interior (M8, T110): walls with towers and the gate, the fountain, ground rings and the
 * placeholder block of a building without a model. Pure geometry (no DOM), in square space: centre (0, 0).
 */
import { BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, RingGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box, gableRoof } from '../models/buildings.ts';
import { merge, parts } from '../models/geom.ts';
import type { Rng } from '../models/rng.ts';
import type { MaterialKey, ModelParts } from '../models/types.ts';
import type { Environ } from './environ.ts';
import { FOUNTAIN, INTERIOR_RADIUS, RING, polar, type WallSpec } from './layout.ts';
import type { BuildingModel } from './models.ts';

type Part = [BufferGeometry, MaterialKey];

/** Ground: paved square, yard ring, outside disc to the horizon (flat; slightly stepped to avoid z-fighting). */
export function groundParts(env: Environ): ModelParts {
  const square = new CircleGeometry(RING.square + 1.5, 64).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  const yard = new RingGeometry(RING.square + 1.5, RING.walls + 1.5, 96, 1).rotateX(-Math.PI / 2).translate(0, 0.01, 0);
  const outside = new RingGeometry(RING.walls + 1.5, INTERIOR_RADIUS * 3, 96, 4).rotateX(-Math.PI / 2);
  // paved paths from the square to the gate and the hall
  const path = box(-1.3, 1.3, 0, 0.025, RING.square, RING.walls + 2);
  const path2 = box(-1.3, 1.3, 0, 0.025, -RING.inner + 2, -RING.square);
  const list: Part[] = [
    [merge([square, path, path2]), env.paving],
    [yard, env.yard],
    [outside, env.outside],
  ];
  return parts(list);
}

/** Merlons along a wall segment top. */
function merlonRow(a0: number, a1: number, r: number, y: number, t: number, out: BufferGeometry[]): void {
  const len = ((a1 - a0) * Math.PI * r) / 180;
  const n = Math.max(1, Math.floor(len / 0.9));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) * (a1 - a0)) / n;
    const p = polar(a, r);
    out.push(box(-0.22, 0.22, y, y + 0.35, -t / 2, t / 2).rotateY((-a * Math.PI) / 180).translate(p.x, 0, p.z));
  }
}

/**
 * Walls by the fortification (`wallSpec`): no fort = a low fence; fort = a wall with a gatehouse; citadel and castle
 * higher with round towers, the castle with a keep behind the hall. Gate at 180° (south).
 */
export function wallParts(spec: WallSpec, env: Environ): ModelParts {
  const wall: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const roofs: BufferGeometry[] = [];
  const r = spec.radius;
  const seg = 72;
  const g0 = 180 + spec.gateHalfAngle, g1 = 540 - spec.gateHalfAngle; // from the gate around to the gate
  const step = (g1 - g0) / seg;
  for (let i = 0; i < seg; i++) {
    const a0 = g0 + i * step, a1 = a0 + step;
    const am = (a0 + a1) / 2;
    const p = polar(am, r);
    const len = (step * Math.PI * r) / 180 + 0.05;
    if (spec.level === 0) {
      // fence: posts and a rail
      wall.push(box(-len / 2, len / 2, 0.45, 0.55, -0.05, 0.05).rotateY((-am * Math.PI) / 180).translate(p.x, 0, p.z));
      wall.push(box(-0.07, 0.07, 0, spec.height, -0.07, 0.07).rotateY((-am * Math.PI) / 180).translate(p.x, 0, p.z));
    } else {
      wall.push(box(-len / 2, len / 2, 0, spec.height, -spec.thickness / 2, spec.thickness / 2).rotateY((-am * Math.PI) / 180).translate(p.x, 0, p.z));
    }
  }
  if (spec.level >= 1) {
    merlonRow(g0, g1, r - spec.thickness / 2 + 0.12, spec.height, 0.24, trim);
    for (const a of spec.towers) {
      const p = polar(a, r);
      const tr = spec.towerRadius;
      wall.push(new CylinderGeometry(tr, tr * 1.08, spec.towerHeight, 14).translate(p.x, spec.towerHeight / 2, p.z));
      roofs.push(new ConeGeometry(tr * 1.25, tr * 1.6, 14).translate(p.x, spec.towerHeight + tr * 0.8, p.z));
    }
    // gatehouse arch over the passage
    const gp = polar(180, r);
    const w = RING.gateHalf + 0.6;
    wall.push(box(-w, w, spec.height * 1.05, spec.height * 1.45, -spec.thickness * 0.7, spec.thickness * 0.7).translate(gp.x, 0, gp.z));
  }
  if (spec.level >= 3) {
    // keep behind the hall, above the outer ring
    const kp = polar(0, RING.walls - 2.5);
    wall.push(new CylinderGeometry(2, 2.2, 9, 16).translate(kp.x, 4.5, kp.z));
    roofs.push(new ConeGeometry(2.6, 3.4, 16).translate(kp.x, 10.7, kp.z));
  }
  const list: Part[] = [[merge(wall), env.wall]];
  if (trim.length) list.push([merge(trim), env.trim]);
  if (roofs.length) list.push([merge(roofs), env.roof]);
  return parts(list);
}

/** Fountain (water), statue, brazier (fire) or crystal on the square between the camera and the gate. */
export function fountainParts(env: Environ): ModelParts {
  const p = polar(FOUNTAIN.angle, FOUNTAIN.dist);
  const r = FOUNTAIN.r;
  const stone: BufferGeometry[] = [];
  const list: Part[] = [];
  stone.push(new CylinderGeometry(r, r * 1.05, 0.45, 28).translate(0, 0.225, 0));
  stone.push(new CylinderGeometry(0.25, 0.32, 1.1, 12).translate(0, 0.55, 0));
  if (env.fountain === 'water') {
    stone.push(new CylinderGeometry(0.7, 0.35, 0.18, 20).translate(0, 1.15, 0));
    list.push([new CircleGeometry(r * 0.92, 28).rotateX(-Math.PI / 2).translate(0, 0.4, 0), 'water-still']);
    list.push([new CircleGeometry(0.62, 20).rotateX(-Math.PI / 2).translate(0, 1.22, 0), 'water-still']);
  } else if (env.fountain === 'statue') {
    stone.push(box(-0.35, 0.35, 1.1, 1.3, -0.35, 0.35));
    stone.push(new CylinderGeometry(0.16, 0.22, 0.9, 10).translate(0, 1.75, 0));
    stone.push(new SphereGeometry(0.2, 12, 8).translate(0, 2.35, 0));
  } else if (env.fountain === 'fire') {
    list.push([new CylinderGeometry(0.55, 0.3, 0.35, 16).translate(0, 1.25, 0), 'metal']);
    list.push([new ConeGeometry(0.4, 0.9, 10).translate(0, 1.85, 0), 'fire']);
  } else {
    list.push([new ConeGeometry(0.35, 1.4, 6).translate(0, 1.8, 0), 'crystal']);
    list.push([new ConeGeometry(0.35, 0.5, 6).rotateX(Math.PI).translate(0, 0.85, 0), 'crystal']);
  }
  list.unshift([merge(stone), env.paving === 'wood' ? 'stone' : env.paving]);
  const m = parts(list);
  for (const part of m.parts) part.geometry.translate(p.x, 0, p.z);
  return m;
}

/** Placeholder of a building without a model (T110): a block with a gable roof in the faction tint, size by the slot. */
export const placeholderModel: BuildingModel = (_rng: Rng, ctx) => {
  const { w, d, h } = ctx.slot;
  const bw = w * 0.8, bd = d * 0.75;
  const wallH = Math.min(h * 0.6, 1.2 + h * 0.25);
  const body = box(-bw / 2, bw / 2, 0, wallH, -bd / 2, bd / 2);
  const roof = gableRoof({ x0: -bw / 2, x1: bw / 2, z0: -bd / 2, z1: bd / 2 }, wallH, Math.min(h - wallH, bd * 0.5));
  return parts([
    [body, 'placeholder'],
    [roof, 'roof-dark'],
  ]);
};

/**
 * Fits a building into its slot by one uniform scale (proportions kept): as large as the slot allows in every
 * direction, at most `MAX_GROW` times its own size — so a small model fills its slot instead of looking lost in it.
 */
export const MAX_GROW = 1.8;
export function fitToSlot(model: ModelParts, slot: { w: number; d: number; h: number }): ModelParts {
  let ext = 0, extZ = 0, top = 0;
  for (const { geometry } of model.parts) {
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      ext = Math.max(ext, Math.abs(p.getX(i)));
      extZ = Math.max(extZ, Math.abs(p.getZ(i)));
      top = Math.max(top, p.getY(i));
    }
  }
  const s = Math.min(MAX_GROW, ext > 0 ? slot.w / 2 / ext : MAX_GROW, extZ > 0 ? slot.d / 2 / extZ : MAX_GROW, top > 0 ? slot.h / top : MAX_GROW);
  for (const { geometry } of model.parts) {
    geometry.scale(s, s, s);
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return model;
}

/** Torus helper re-exported for faction models (wells, rings). */
export const ring = (r: number, t: number, seg = 24) => new TorusGeometry(r, t, 8, seg).rotateX(Math.PI / 2);
