import { describe, expect, it } from 'vitest';
import { minimapPixels, minimapToTile, tileToMinimap } from '../src/render/minimap.ts';
import { blockMasks } from '../src/model/world.ts';
import { grassWorld } from './builders.ts';

describe('minimap (T69)', () => {
  it('screen ↔ tile for map sizes 36–252 and different widths', () => {
    for (const size of [36, 72, 108, 144, 252]) {
      for (const css of [120, 180, 240]) {
        for (const [x, y] of [[0, 0], [size - 1, size - 1], [Math.floor(size / 3), Math.floor(size / 2)]]) {
          const p = tileToMinimap(x, y, css, size);
          expect(minimapToTile(p.px, p.py, css, size)).toEqual({ x, y });
        }
        expect(minimapToTile(-1, 5, css, size)).toBeUndefined();
        expect(minimapToTile(css, 5, css, size)).toBeUndefined();
      }
    }
  });

  it('one pixel per tile: water blue, blocked darker, owned town in the player colour', () => {
    const rock = { defName: 'x.def', ...blockMasks(1, 1), objClass: 134, objSubclass: 0, printPriority: 0 };
    const town = { defName: 't.def', ...blockMasks(1, 1), objClass: 98, objSubclass: 0, printPriority: 0 };
    const w = grassWorld(4, [{ x: 1, y: 0, z: 0, template: rock }, { x: 2, y: 0, z: 0, template: town, owner: 1 }], [[3, 0]]);
    const px = minimapPixels(w, 0);
    expect(px.length).toBe(4 * 4 * 4);
    const at = (x: number, y: number) => [...px.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 4)];
    expect(at(1, 0)[1]).toBeLessThan(at(0, 0)[1]); // darker grass under the rock
    expect(at(2, 0)).toEqual([0x30, 0x60, 0xe0, 255]); // blue player
    expect(at(3, 0)[2]).toBeGreaterThan(at(3, 0)[0]); // water
  });
});
