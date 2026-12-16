import { describe, expect, it } from 'vitest';
import { OWNED_ARRAYS, findOwnedArray, shiftedMonster } from '../src/formats/h3save.ts';
import { OBJ } from '../src/model/h3objects.ts';
import { blockMasks, templateTiles, type MapObject, type ObjectTemplate } from '../src/model/world.ts';
import { BinWriter, saveMineRecords, saveTownRecords } from './builders.ts';

function template(objClass: number, w: number, h: number, visit?: { dx: number; dy: number }): ObjectTemplate {
  return { defName: `t${objClass}.def`, objClass, objSubclass: 0, printPriority: 0, ...blockMasks(w, h, visit) };
}

const sawmill = template(OBJ.MINE, 4, 2, { dx: -1, dy: 0 });
const lighthouse = template(OBJ.LIGHTHOUSE, 1, 1, { dx: 0, dy: 0 });
const town = template(OBJ.TOWN, 5, 3, { dx: -2, dy: 0 });
const tree = template(155, 2, 1);

const objects: MapObject[] = [
  { x: 16, y: 4, z: 0, template: sawmill },
  { x: 30, y: 30, z: 0, template: tree },
  { x: 10, y: 7, z: 0, template: town },
  { x: 44, y: 71, z: 0, template: lighthouse },
  { x: 70, y: 58, z: 1, template: sawmill },
  { x: 8, y: 68, z: 0, template: town },
  { x: 60, y: 20, z: 1, template: town },
];
const mineSpec = OWNED_ARRAYS.find((s) => s.kind === 'mine')!;
const townSpec = OWNED_ARRAYS.find((s) => s.kind === 'town')!;

const mines = [
  { x: 15, y: 4, z: 0 },
  { x: 44, y: 71, z: 0, owner: 2 },
  { x: 69, y: 58, z: 1, owner: 0, type: 2 },
];
const towns = [
  { x: 8, y: 7, z: 0, faction: 2, name: 'Reykjavik' },
  { x: 6, y: 68, z: 0, owner: 0, faction: 1, name: 'Battlement' },
  { x: 58, y: 20, z: 1, owner: 3, faction: 5, name: 'Ur' },
];

describe('flaggable objects in a save (T19)', () => {
  for (const game of ['SoD', 'HotA'] as const) {
    it(`finds mines and lighthouses (${game}), position at the record end`, () => {
      const data = new BinWriter().zeros(37).bytes(saveMineRecords(game, mines)).zeros(50).build();
      const arr = findOwnedArray(data, objects, mineSpec)!;
      expect(arr.recordSize).toBe(game === 'HotA' ? 0x3e : 8);
      expect(arr.objects).toEqual([0, 3, 4]);
      expect(arr.owners).toEqual([0xff, 2, 0]);
    });

    it(`finds towns (${game}), records ${game === 'HotA' ? 'of variable length' : 'of 0x1A1 B'}`, () => {
      const data = new BinWriter().zeros(11).bytes(saveTownRecords(game, towns)).zeros(50).build();
      const arr = findOwnedArray(data, objects, townSpec)!;
      expect(arr.offset).toBe(12);
      expect(arr.recordSize).toBe(game === 'HotA' ? 0 : 0x1a1);
      expect(arr.objects).toEqual([2, 5, 6]);
      expect(arr.owners).toEqual([0xff, 0, 3]);
    });
  }

  it('gives up when a position does not match', () => {
    const data = saveMineRecords('SoD', [mines[0], { x: 1, y: 1, z: 0 }, mines[2]]);
    expect(findOwnedArray(data, objects, mineSpec)).toBeUndefined();
  });
});

describe('HotA monster templates (T23)', () => {
  it('moves a monster whose only tile is left of the anchor back onto the anchor', () => {
    const hota = template(OBJ.MONSTER, 1, 1, { dx: 0, dy: 0 });
    hota.passable = hota.passable.map((b) => (b >> 1) | 0x80);
    hota.visitable = hota.visitable.map((b) => b >> 1);
    expect(templateTiles(hota).filter((t) => t.blocked)).toEqual([{ dx: -1, dy: 0, blocked: true, visitable: true }]);
    const fixed = shiftedMonster(hota)!;
    expect(templateTiles(fixed)).toEqual([{ dx: 0, dy: 0, blocked: true, visitable: true }]);
    expect(shiftedMonster(template(OBJ.MONSTER, 1, 1, { dx: 0, dy: 0 }))).toBeUndefined(); // SoD template
    expect(shiftedMonster(template(OBJ.MINE, 1, 1))).toBeUndefined();
  });
});
