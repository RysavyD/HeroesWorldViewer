import { describe, expect, it } from 'vitest';
import {
  OBJ,
  OBJECT_CLASSES,
  describeObject,
  isFlatClass,
  isHiddenClass,
  objectCategory,
  objectClass,
} from '../src/model/h3objects.ts';

describe('object class catalogue', () => {
  it('knows the main classes', () => {
    expect(objectClass(5)).toEqual({ name: 'Artifact', category: 'artifact' });
    expect(objectClass(53).category).toBe('mine');
    expect(objectClass(98)).toEqual({ name: 'Town', category: 'town' });
    expect(objectClass(34).category).toBe('hero');
    expect(objectCategory(54)).toBe('monster');
    expect(objectCategory(79)).toBe('resource');
  });

  it('classifies trees and mountains (135 = oak trees, not mountains)', () => {
    for (const c of [135, 137, 155, 159, 160, 199]) expect(objectCategory(c), `class ${c}`).toBe('tree');
    for (const c of [134, 206, 207, 208, 209, 210]) expect(objectCategory(c), `class ${c}`).toBe('mountain');
  });

  it('marks hidden helpers and flat ground objects', () => {
    for (const c of [OBJ.EVENT, OBJ.GRAIL, OBJ.HERO_PLACEHOLDER]) expect(isHiddenClass(c)).toBe(true);
    for (const c of [21, 46, 126, 177, 222, 231]) expect(isFlatClass(c), `class ${c}`).toBe(true);
    for (const c of [134, 135, 98, 53]) expect(isFlatClass(c)).toBe(false);
  });

  it('keeps parser ids consistent with the catalogue', () => {
    for (const [key, id] of Object.entries(OBJ)) expect(OBJECT_CLASSES[id], key).toBeDefined();
  });

  it('describes objects with subtypes', () => {
    expect(describeObject(53, 2)).toBe('Mine: Ore Pit');
    expect(describeObject(79, 6)).toBe('Resource: Gold');
    expect(describeObject(98, 1)).toBe('Town: Rampart');
    expect(describeObject(137, 3)).toBe('Pine Trees');
  });

  it('does not throw on unknown classes', () => {
    expect(objectClass(999)).toEqual({ name: 'Class 999', category: 'other' });
    expect(describeObject(999)).toBe('Class 999');
  });
});
