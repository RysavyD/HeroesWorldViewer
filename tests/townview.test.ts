import { describe, expect, it } from 'vitest';
import { blockMasks, type MapObject, type World } from '../src/model/world.ts';
import { compassYaw, GATE_NEAR, nearestTownGate, townEntrances } from '../src/model/townview.ts';

// a 5×3 town with the entrance in the front row, 2 tiles left of the anchor (as in the game)
const townTemplate = { defName: 'AVCcast0.def', ...blockMasks(5, 3, { dx: -2, dy: 0 }), objClass: 98, objSubclass: 0, printPriority: 0 };
const town = (x: number, y: number, z = 0): MapObject => ({ x, y, z, template: townTemplate });
const world = (objects: MapObject[]): World => ({ source: 'demo', name: 't', size: 36, levels: 2, tiles: [[], []], objects, heroes: [], notes: [] });

describe('turn to the town gate (T64)', () => {
  const w = world([town(12, 10)]);
  const gate = { x: 10, y: 10 };

  it('the entrance is the visitable tile of the town', () => {
    expect(townEntrances(town(12, 10))).toEqual([gate]);
  });

  it('from each of the 8 neighbours the yaw points at the gate', () => {
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const vp = { x: gate.x + dx, y: gate.y + dy, z: 0 };
      const g = nearestTownGate(w, vp)!;
      expect(g, `${dx},${dy}`).toBeDefined();
      expect(g.distance).toBe(1);
      // the yaw's direction vector (east = +x, north = −y) points from the viewpoint to the gate
      const r = (g.yaw * Math.PI) / 180;
      expect(Math.sin(r) * -dx + -Math.cos(r) * -dy, `${dx},${dy}`).toBeCloseTo(Math.hypot(dx, dy), 6);
    }
    expect(nearestTownGate(w, { x: 10, y: 11, z: 0 })!.yaw).toBeCloseTo(0); // south of the gate: look north
    expect(nearestTownGate(w, { x: 6, y: 10, z: 0 })!.yaw).toBeCloseTo(90); // Ivor's case: 4 tiles west, look east
  });

  it('standing in the gate looks into the town; far away or on the other level nothing turns', () => {
    expect(nearestTownGate(w, { x: 10, y: 10, z: 0 })).toMatchObject({ yaw: 0, distance: 0 });
    expect(nearestTownGate(w, { x: 10 - GATE_NEAR - 1, y: 10, z: 0 })).toBeUndefined();
    expect(nearestTownGate(w, { x: 10, y: 11, z: 1 })).toBeUndefined();
    expect(nearestTownGate(w, { x: 3, y: 10, z: 0 }, 12)).toMatchObject({ x: 10, y: 10, distance: 7 });
  });

  it('the nearest of two towns wins', () => {
    const two = world([town(12, 10), town(20, 14)]);
    expect(nearestTownGate(two, { x: 17, y: 13, z: 0 })).toMatchObject({ x: 18, y: 14 });
  });

  it('compass yaw: 0 north, 90 east, 180 south, 270 west', () => {
    expect(compassYaw(0, 0, 0, -1)).toBeCloseTo(0);
    expect(compassYaw(0, 0, 1, 0)).toBeCloseTo(90);
    expect(compassYaw(0, 0, 0, 1)).toBeCloseTo(180);
    expect(compassYaw(0, 0, -1, 0)).toBeCloseTo(270);
  });
});
