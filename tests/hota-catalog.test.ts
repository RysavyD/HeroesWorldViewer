/** HotA catalogue (T81): terrains, object names by subtype, creature factions, hero classes, rules per subtype. */
import { describe, expect, it } from 'vitest';
import { creatureFaction, describeObject, HOTA_SUBTYPES, objectClass } from '../src/model/h3objects.ts';
import { heroClassName, heroClassOfType } from '../src/model/heroes.ts';
import { TERRAIN_NAMES } from '../src/model/tileinfo.ts';
import { Terrain } from '../src/model/world.ts';
import { catalogEntry, hasModel, hasSubclassRules } from '../src/render/models/catalog.ts';

describe('HotA catalogue (T81)', () => {
  it('knows the HotA terrains', () => {
    expect(Terrain.Highlands).toBe(10);
    expect(Terrain.Wasteland).toBe(11);
    expect(TERRAIN_NAMES[Terrain.Highlands]).toBe('vysočina');
    expect(TERRAIN_NAMES[Terrain.Wasteland]).toBe('pustina');
    expect(TERRAIN_NAMES[Terrain.Rough]).toBe('hrbolatina');
  });

  it('names HotA objects by subtype', () => {
    expect(describeObject(140, 2)).toBe('HotA Landscape: Trees');
    expect(describeObject(145, 0)).toBe('HotA Pickup: Ancient Lamp');
    expect(describeObject(146, 3)).toBe('HotA Visitable 2: Town Gate');
    expect(describeObject(142, 6)).toBe('Warehouse: Gold');
    expect(describeObject(98, 11)).toBe('Town: Bulwark');
    expect(describeObject(139, 99)).toBe('HotA Decoration: #99');
    for (const cls of Object.keys(HOTA_SUBTYPES).map(Number)) expect(objectClass(cls).name).not.toMatch(/^Class /);
  });

  it('maps creatures to factions, HotA included', () => {
    expect(creatureFaction(0)).toBe(0);
    expect(creatureFaction(111)).toBe(7);
    expect(creatureFaction(120)).toBe(8);
    expect(creatureFaction(153)).toBe(9); // nymph
    expect(creatureFaction(165)).toBe(9); // sea serpent
    expect(creatureFaction(175)).toBe(10);
    expect(creatureFaction(199)).toBe(11);
    expect(creatureFaction(140)).toBe(-1); // boar
    expect(creatureFaction(149)).toBe(-1); // arrow tower
  });

  it('knows the class of every HotA hero (from the save records)', () => {
    expect(heroClassOfType(156)).toBe(18); // Corkes
    expect(heroClassOfType(171)).toBe(19); // Dargem
    expect(heroClassOfType(178)).toBe(2); // Giselle, ranger
    expect(heroClassOfType(179)).toBe(20); // Henrietta
    expect(heroClassOfType(195)).toBe(21); // Frederick
    expect(heroClassOfType(197)).toBe(20); // Murdoch
    expect(heroClassOfType(198)).toBe(22); // Dhuin
    expect(heroClassOfType(214)).toBe(23); // Haugir
    expect(heroClassOfType(215)).toBeUndefined();
    expect(heroClassName(18)).toBe('Kapitán');
    expect(heroClassName(23)).toBe('Stařešina');
  });

  it('splits HotA containers by subtype in the model catalogue', () => {
    expect(hasSubclassRules(140)).toBe(true);
    expect(hasSubclassRules(134)).toBe(false);
    expect(catalogEntry(134, 5)).toBe(catalogEntry(134));
  });

  it('every known HotA subtype has a 3D model (T85), the subtype picks the variant', () => {
    for (const [cls, names] of Object.entries(HOTA_SUBTYPES)) {
      names.forEach((name, sub) => expect(hasModel(+cls, sub), `${cls}:${sub} ${name}`).toBe(true));
    }
    expect(catalogEntry(140, 2).generator).toBe('tree.broadleaf');
    expect(catalogEntry(140, 7).generator).toBe('tree.conifer');
    expect(catalogEntry(142, 6)).toMatchObject({ generator: 'landmark.warehouse', params: { kind: 6 } });
    expect(catalogEntry(139, 29)).toMatchObject({ generator: 'feature.fissure', params: { kind: 0 } });
    // SoD classes frequent on HotA maps
    for (const cls of [138, 115, 160, 204, 152, 157, 83, 6, 9, 212, 11, 159, 117]) expect(hasModel(cls), String(cls)).toBe(true);
  });
});

describe('HotA terrains in the renderer (T84)', async () => {
  const { TERRAIN } = await import('../src/render/terrain/heightmap.ts');
  const { TERRAIN_COLORS } = await import('../src/render/assets.ts');
  it('has height, noise and flat colour for all 12 terrains', () => {
    expect(TERRAIN.base).toHaveLength(12);
    expect(TERRAIN.noise).toHaveLength(12);
    expect(TERRAIN_COLORS).toHaveLength(12);
    expect(TERRAIN.noise[Terrain.Highlands]).toBeGreaterThan(TERRAIN.noise[Terrain.Grass]); // rolling hills
  });
});
