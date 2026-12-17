import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blockMasks, type MapObject, type ObjectTemplate, type World } from '../src/model/world.ts';
import { TileIndex, describeTile } from '../src/model/tileinfo.ts';
import { AssetProvider, type Sprite } from '../src/render/assets.ts';
import { catalogEntry, hasModel, needsFallback, PLACEHOLDER_HEIGHT } from '../src/render/models/catalog.ts';
import { DEFAULT_VIEW, type LayerContext } from '../src/render/scene/layer.ts';
import { DEFAULT_LOOK } from '../src/render/scene/look.ts';
import { objectLayer, PLACEHOLDER } from '../src/render/scene/layers3d.ts';

// T30: objects without a model (unknown classes 9999, 9998) next to one with a model (boulder 147)
function tpl(cls: number, defName = `c${cls}.def`): ObjectTemplate {
  return { defName, ...blockMasks(1, 1), objClass: cls, objSubclass: 0, printPriority: 0 };
}

function world(objects: MapObject[]): World {
  const size = 20;
  const tile = { terrain: 2, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 };
  return { source: 'demo', name: 't', size, levels: 1, tiles: [Array.from({ length: size * size }, () => ({ ...tile }))], objects, heroes: [], notes: [] };
}

const objects: MapObject[] = [
  { x: 5, y: 5, z: 0, template: tpl(9999) },
  { x: 7, y: 5, z: 0, template: tpl(9998) },
  { x: 5, y: 8, z: 0, template: tpl(147) },
];

function context(assets: AssetProvider, spriteFallback: boolean): LayerContext {
  return {
    world: world(objects),
    viewpoint: { x: 10, y: 10, z: 0 },
    assets,
    opts: { ...DEFAULT_VIEW, look: '3d', spriteFallback },
    cx: 10.5,
    cz: 10.5,
    anisotropy: 1,
    heightAt: () => 0.25,
    rig: DEFAULT_LOOK.surface,
    sun: DEFAULT_LOOK.sun,
    shadowMapSize: 0,
  };
}

/** Pretends the LOD has a sprite for the unknown class only. */
class FakeLod extends AssetProvider {
  override get hasGameAssets(): boolean {
    return true;
  }
  override async gameObjectSprite(t: ObjectTemplate): Promise<Sprite | undefined> {
    return t.objClass === 9999 ? ({ width: 64, height: 64 } as unknown as Sprite) : undefined;
  }
}

describe('fallback for objects without a model (T30)', () => {
  it('catalogue: placeholder entries by category with heights from the sprite table', () => {
    expect(hasModel(147)).toBe(true);
    expect(hasModel(9999)).toBe(false);
    expect(catalogEntry(9999).generator).toBe('placeholder');
    expect(catalogEntry(9998).height).toBe(PLACEHOLDER_HEIGHT.other);
    expect(catalogEntry(17).height).toBeGreaterThan(catalogEntry(9998).height); // dwelling taller than an unknown object
    expect(needsFallback(9999)).toBe(true);
    expect(needsFallback(147)).toBe(false);
    for (const c of Object.values(PLACEHOLDER)) expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('without LOD: unknown classes become placeholders and nothing throws', async () => {
    const built = await objectLayer(context(new AssetProvider(), true));
    expect(built.stats).toMatchObject({ objekty: 3, modely: 1, placeholdery: 2, billboardy: 0 });
    built.dispose();
  });

  it('with LOD: a sprite billboard on the relief where the DEF exists, a placeholder elsewhere', async () => {
    const built = await objectLayer(context(new FakeLod(), true));
    expect(built.stats).toMatchObject({ modely: 1, placeholdery: 1, billboardy: 1 });
    const billboard = built.object.children.find((c) => c instanceof THREE.Mesh && (c.material as THREE.MeshBasicMaterial).map);
    expect(billboard?.position.y).toBeCloseTo(0.25);
    built.dispose();
    // switched off in the UI: placeholders again
    const off = await objectLayer(context(new FakeLod(), false));
    expect(off.stats).toMatchObject({ placeholdery: 2, billboardy: 0 });
    off.dispose();
  });

  it('tile description marks objects that show as a placeholder in 3D', () => {
    const index = new TileIndex(world(objects), 0);
    expect(describeTile(index, 5, 5, { needsFallback })[1]).toContain('3D: bez modelu');
    expect(describeTile(index, 5, 8, { needsFallback })[1]).not.toContain('3D: bez modelu');
    expect(describeTile(index, 5, 5)[1]).not.toContain('3D');
  });
});
