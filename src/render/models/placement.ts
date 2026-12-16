/**
 * Placement of 3D models by the template's occupancy mask (T29, docs/RENDER_3D.md "Objekty").
 *
 * - `single`: one model over the whole footprint (mine, town, dwelling, boulder), turned towards its entrance.
 * - `scatter`: several pieces spread over the blocked tiles (forest, mountain range, shrubs), random rotation.
 *
 * Visitable (entrance) tiles stay free, pieces too close to the viewer are dropped, `y` comes from `heightAt`.
 * Pure function without three.js, so it runs in Node tests and in `inspect`.
 */
import { templateTiles, type MapObject, type TemplateTile } from '../../model/world.ts';
import { createRng, seedOf } from './rng.ts';
import { WATER_LEVEL } from '../terrain/heightmap.ts';

export type Layout = 'single' | 'scatter';
/** `random` = nature; `entrance` = front (+Z local) towards the visitable tile; `viewer` = faces the camera. */
export type Rotation = 'random' | 'entrance' | 'viewer' | 'fixed';

export interface PlacementRule {
  layout: Layout;
  rotation: Rotation;
  /** Target height in tiles (docs/RENDER_3D.md table). */
  height: number;
  /** scatter: pieces per blocked tile (fractional = probability of an extra piece). Default 1. */
  density?: number;
  /**
   * scatter: footprint of one piece in tiles (default 0.9, or 0.7 with more pieces per tile). Larger than 1 makes
   * neighbouring pieces overlap — crowns of a forest, peaks of a mountain range.
   */
  size?: number;
  /** Floats on water: the piece stands at least at the water level + this offset (flotsam). */
  float?: number;
  /** Uniform random scale range of each piece. Default [0.9, 1.1] for scatter, [0.9, 1] for single (stays in its footprint). */
  scale?: [number, number];
}

export interface Piece {
  /** World position of the piece's footprint centre on the ground. */
  x: number;
  y: number;
  z: number;
  /** Footprint of the piece in tiles (model params) and height before `scale`. */
  w: number;
  d: number;
  height: number;
  /** Rotation around +Y in radians (0 = model front faces south, +Z). */
  rotation: number;
  scale: number;
  /** Shape variant (the model cache reduces it modulo its variant count). */
  variant: number;
  /**
   * single: x of the entrance (visitable tiles' centre) in the model's local space, in tiles from the footprint
   * centre — buildings keep a passage (gate, door, mine portal) there. Undefined without an entrance.
   */
  gate?: number;
}

export interface PlacementOptions {
  /** Terrain height (T31); 0 until then. */
  heightAt?: (x: number, z: number) => number;
  /** Viewer position on the ground; pieces closer than `clearance` are dropped (the hero stands in a town gate). */
  viewer?: { x: number; z: number };
  clearance?: number;
}

/** Tiles occupied by the model: blocked ones, or all of them (anchor included) when the object blocks nothing. */
export function occupiedTiles(tiles: TemplateTile[]): TemplateTile[] {
  const blocked = tiles.filter((t) => t.blocked);
  return blocked.length ? blocked : tiles;
}

function bbox(tiles: TemplateTile[]): { minDx: number; minDy: number; maxDx: number; maxDy: number } {
  let minDx = 0, minDy = 0, maxDx = -7, maxDy = -5;
  for (const t of tiles) {
    minDx = Math.min(minDx, t.dx);
    minDy = Math.min(minDy, t.dy);
    maxDx = Math.max(maxDx, t.dx);
    maxDy = Math.max(maxDy, t.dy);
  }
  return { minDx, minDy, maxDx, maxDy };
}

/** Rotation (radians around +Y) that turns local +Z (south) towards direction (vx, vz). */
export function facing(vx: number, vz: number): number {
  return Math.atan2(vx, vz);
}

/**
 * Snaps a rotation so the model still fits its footprint: any quarter turn for square footprints,
 * only 0 / π for oblong ones (a 5×3 town must not turn sideways).
 */
export function snapRotation(angle: number, w: number, d: number): number {
  const step = w === d ? Math.PI / 2 : Math.PI;
  const r = Math.round(angle / step) * step;
  return ((r % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
}

/**
 * Ground height for a piece: the lowest of its centre and four points towards its footprint corners, so the model's
 * flat base never floats above a slope (the uphill side sinks a little into the ground instead).
 */
export function groundUnder(heightAt: (x: number, z: number) => number, p: Pick<Piece, 'x' | 'z' | 'w' | 'd' | 'scale'>): number {
  const hx = (p.w * p.scale) / 2 * 0.7;
  const hz = (p.d * p.scale) / 2 * 0.7;
  return Math.min(heightAt(p.x, p.z), heightAt(p.x - hx, p.z - hz), heightAt(p.x + hx, p.z - hz), heightAt(p.x - hx, p.z + hz), heightAt(p.x + hx, p.z + hz));
}

export function placeObject(o: MapObject, rule: PlacementRule, opts: PlacementOptions = {}): Piece[] {
  const t = o.template;
  const rng = createRng(seedOf(o.x, o.y, o.z, t.objClass, t.objSubclass));
  const heightAt = opts.heightAt ?? (() => 0);
  const [s0, s1] = rule.scale ?? (rule.layout === 'scatter' ? [0.9, 1.1] : [0.9, 1]);
  const tiles = templateTiles(t);
  const entrances = tiles.filter((q) => q.visitable);
  const pieces: Piece[] = [];
  const keep = (p: Piece) => {
    // a building the hero stands in (town gate, mine entrance) stays: its model keeps the passage open
    const passable = rule.layout === 'single' && entrances.length > 0;
    if (!passable && opts.viewer && Math.hypot(p.x - opts.viewer.x, p.z - opts.viewer.z) < (opts.clearance ?? 0.6)) return;
    p.y = groundUnder(heightAt, p);
    if (rule.float !== undefined) p.y = Math.max(p.y, WATER_LEVEL + rule.float);
    pieces.push(p);
  };

  if (rule.layout === 'scatter') {
    // forests and ranges: pieces on blocked tiles that are not entrances
    const occ = occupiedTiles(tiles);
    const notEntrance = occ.filter((q) => !q.visitable);
    const free = notEntrance.length ? notEntrance : occ;
    for (const q of free) {
      const density = rule.density ?? 1;
      const n = Math.floor(density) + (rng.next() < density % 1 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        // jitter stays inside the tile, more pieces → smaller and spread out
        const spread = n > 1 ? 0.28 : 0.12;
        const size = rule.size ?? (n > 1 ? 0.7 : 0.9);
        const x = o.x + q.dx + 0.5 + rng.range(-spread, spread);
        const z = o.y + q.dy + 0.5 + rng.range(-spread, spread);
        keep({
          x,
          y: heightAt(x, z),
          z,
          w: size,
          d: size,
          height: rule.height,
          rotation: rng.range(0, Math.PI * 2),
          scale: rng.range(s0, s1),
          variant: rng.int(1 << 16),
        });
      }
    }
    return pieces;
  }

  // single: one model over the bounding box of the occupied tiles
  const occ = occupiedTiles(tiles);
  const b = bbox(occ);
  const w = b.maxDx - b.minDx + 1;
  const d = b.maxDy - b.minDy + 1;
  const x = o.x + b.minDx + w / 2;
  const z = o.y + b.minDy + d / 2;
  let rotation = 0;
  if (rule.rotation === 'random') rotation = snapRotation(rng.range(0, Math.PI * 2), w, d);
  else if (rule.rotation === 'entrance' && entrances.length) {
    const ex = entrances.reduce((s, q) => s + q.dx, 0) / entrances.length + o.x + 0.5;
    const ez = entrances.reduce((s, q) => s + q.dy, 0) / entrances.length + o.y + 0.5;
    // entrance in the middle of the footprint gives no direction → front stays south
    const centred = Math.hypot(ex - x, ez - z) < 0.01;
    rotation = centred ? 0 : snapRotation(facing(ex - x, ez - z), w, d);
  } else if (rule.rotation === 'viewer' && opts.viewer) {
    rotation = facing(opts.viewer.x - x, opts.viewer.z - z);
  }
  let gate: number | undefined;
  if (entrances.length) {
    const ex = entrances.reduce((s, q) => s + q.dx, 0) / entrances.length + o.x + 0.5 - x;
    const ez = entrances.reduce((s, q) => s + q.dy, 0) / entrances.length + o.y + 0.5 - z;
    // world offset → local (inverse rotation around +Y)
    gate = ex * Math.cos(rotation) - ez * Math.sin(rotation);
    if (Math.abs(gate) < 1e-9) gate = 0;
  }
  keep({ x, y: heightAt(x, z), z, w, d, height: rule.height, rotation, scale: rng.range(s0, s1), variant: rng.int(1 << 16), gate });
  return pieces;
}
