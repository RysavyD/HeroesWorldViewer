/**
 * Looking at a town from outside (T64): when the viewpoint stands at a town gate (on the entrance or near it), the
 * camera turns to the gate. Pure functions over the world model, no DOM.
 *
 * "Near" is up to `GATE_NEAR` tiles (Chebyshev) from the entrance, not just the 8 neighbours: heroes often wait a few
 * tiles in front of their town (Ivor in save-1 stands 4 tiles left of his gate).
 */
import { OBJ } from './h3objects.ts';
import { templateTiles, type MapObject, type World } from './world.ts';

export const GATE_NEAR = 4;
/** "Turn to the town" is offered for towns whose gate is in sight up to this distance (tiles). */
export const TOWN_IN_SIGHT = 12;

export interface TownGate {
  town: MapObject;
  /** Entrance tile (the gate). */
  x: number;
  y: number;
  /** Compass yaw to the gate in degrees: 0 = north (−y), 90 = east (+x). */
  yaw: number;
  /** Chebyshev distance from the viewpoint to the entrance. */
  distance: number;
}

const isTown = (o: MapObject) => o.template.objClass === OBJ.TOWN || o.template.objClass === OBJ.RANDOM_TOWN;

/** Compass yaw (degrees, 0 = north, 90 = east) from tile centre (fx, fy) to point (tx, ty). */
export function compassYaw(fx: number, fy: number, tx: number, ty: number): number {
  return ((Math.atan2(tx - fx, -(ty - fy)) * 180) / Math.PI + 360) % 360;
}

/** Entrance tiles of a town (the visitable tiles of its template). */
export function townEntrances(o: MapObject): { x: number; y: number }[] {
  return templateTiles(o.template).filter((t) => t.visitable).map((t) => ({ x: o.x + t.dx, y: o.y + t.dy }));
}

/** The nearest town gate within `maxDistance` tiles of the viewpoint on its level, with the yaw towards it. */
export function nearestTownGate(world: World, vp: { x: number; y: number; z: number }, maxDistance = GATE_NEAR): TownGate | undefined {
  let best: TownGate | undefined;
  for (const o of world.objects) {
    if (o.z !== vp.z || !isTown(o)) continue;
    for (const e of townEntrances(o)) {
      const distance = Math.max(Math.abs(e.x - vp.x), Math.abs(e.y - vp.y));
      if (distance > maxDistance || (best && distance >= best.distance)) continue;
      // standing in the gate: look into the town (north, the town lies behind its entrance row)
      const yaw = distance === 0 ? 0 : compassYaw(vp.x + 0.5, vp.y + 0.5, e.x + 0.5, e.y + 0.5);
      best = { town: o, x: e.x, y: e.y, yaw, distance };
    }
  }
  return best;
}
