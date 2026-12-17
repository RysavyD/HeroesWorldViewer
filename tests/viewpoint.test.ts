import { describe, expect, it } from 'vitest';
import { blockMasks } from '../src/model/world.ts';
import { grassWorld } from './builders.ts';
import { blockReason, heroStation, isPassable, parseAt, townStations } from '../src/model/viewpoint.ts';
import { nearestTownGate } from '../src/model/townview.ts';

const townTemplate = { defName: 'AVCcast0.def', ...blockMasks(5, 3, { dx: -2, dy: 0 }), objClass: 98, objSubclass: 0, printPriority: 0 };
const rockTemplate = { defName: 'AVLmtdr1.def', ...blockMasks(2, 2), objClass: 134, objSubclass: 0, printPriority: 0 };

describe('viewpoint (T67)', () => {
  it('passability: map edge, water, blocked object, visitable entrance', () => {
    const w = grassWorld(20, [{ x: 12, y: 10, z: 0, template: townTemplate }, { x: 5, y: 5, z: 0, template: rockTemplate }], [[2, 2]]);
    expect(blockReason(w, -1, 0, 0)).toBe('okraj mapy');
    expect(blockReason(w, 0, 0, 1)).toBe('mapa nemá podzemí');
    expect(blockReason(w, 2, 2, 0)).toBe('voda');
    expect(blockReason(w, 4, 4, 0)).toBeTruthy(); // mountain
    expect(isPassable(w, 10, 10, 0)).toBe(true); // town gate is visitable
    expect(isPassable(w, 11, 10, 0)).toBe(false); // town wall
    expect(isPassable(w, 3, 3, 0)).toBe(true);
  });

  it('a town station stands in front of the gate and the camera then turns to the gate', () => {
    const w = grassWorld(20, [{ x: 12, y: 10, z: 0, template: townTemplate, town: { faction: 1, fort: 1, capitol: false, mageGuild: 0 }, owner: 0 }]);
    const [t] = townStations(w);
    expect(t).toMatchObject({ x: 10, y: 13, z: 0, kind: 'town', index: 0 });
    expect(t.label).toContain('Bašta');
    expect(t.label).toContain('Červený');
    expect(nearestTownGate(w, t)).toMatchObject({ x: 10, y: 10, yaw: 0 });
  });

  it('in front of the gate blocked: the next free tile', () => {
    const w = grassWorld(20, [{ x: 12, y: 10, z: 0, template: townTemplate }], [[10, 13]]);
    expect(townStations(w)[0]).toMatchObject({ x: 9, y: 13 });
  });

  it('hero station, map centre without heroes, ?at= parsing', () => {
    const w = grassWorld(20);
    expect(heroStation(w, 0)).toMatchObject({ x: 10, y: 10, kind: 'custom' });
    w.heroes.push({ name: 'Ivor', x: 2, y: 3, z: 0, owner: 0 });
    expect(heroStation(w, 0)).toEqual({ x: 2, y: 3, z: 0, kind: 'hero', index: 0 });
    expect(parseAt('2,67,0')).toEqual({ x: 2, y: 67, z: 0 });
    expect(parseAt('2,67')).toEqual({ x: 2, y: 67, z: 0 });
    expect(parseAt('a,b')).toBeUndefined();
    expect(parseAt(null)).toBeUndefined();
  });
});
