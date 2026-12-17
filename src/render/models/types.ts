/**
 * Interface of a procedural 3D model generator (docs/RENDER_3D.md, "Objekty").
 *
 * A generator is a pure function without DOM: it returns geometry and a material *key* per part, so equal
 * parts of many objects can share one material and be drawn as one InstancedMesh. Materials come from
 * the material library (`materials.ts`, T34) by key.
 *
 * Local model space: origin = centre of the footprint on the ground; the footprint spans
 * x ∈ [−w/2, w/2], z ∈ [−h/2, h/2] (tiles, +X east, +Z south), the model stands in y ∈ [0, height].
 */
import type { BufferGeometry } from 'three';
import type { Rng } from './rng.ts';

/** Generator family = one lazily loaded chunk (`import()`), see catalog (T28). */
export type ModelCategory = 'rock' | 'tree' | 'vegetation' | 'resource' | 'building' | 'creature' | 'terrain-feature' | 'visitable' | 'landmark' | 'town' | 'placeholder';

/** Key into the material library (T34). Keep the list short: shared materials keep draw calls low. */
export type MaterialKey =
  | 'skin'
  | 'hide'
  | 'hide-light'
  | 'hide-dark'
  | 'scales'
  | 'bone'
  | 'cloth'
  | 'membrane'
  | 'feathers'
  | 'lava'
  | 'kelp'
  | 'cactus'
  | 'sand'
  | 'stone'
  | 'stone-dark'
  | 'stone-rust'
  | 'sand-stone'
  | 'lava-rock'
  | 'bark'
  | 'leaves'
  | 'needles'
  | 'leaves-dead'
  | 'leaves-autumn'
  | 'leaf-card'
  | 'leaf-card-autumn'
  | 'leaf-card-dead'
  | 'needles-snow'
  | 'snow'
  | 'ice'
  | 'moss'
  | 'wood'
  | 'plaster'
  | 'roof-tiles'
  | 'metal'
  | 'gold'
  | 'crystal'
  | 'gem-red'
  | 'gem-green'
  | 'gem-blue'
  | 'gem-yellow'
  | 'sulfur'
  | 'petals'
  | 'mushroom'
  | 'soil'
  | 'fire'
  | 'shadow'
  | 'water-still'
  | 'flag'
  | 'sail'
  | 'wheel'
  | 'portal'
  | 'roof-slate'
  | 'roof-green'
  | 'roof-thatch'
  | 'roof-dark'
  | 'marble'
  | 'ashlar-warm'
  | 'ashlar-dark'
  | 'ashlar-red'
  | 'mud'
  | 'placeholder';

export type DetailLevel = 'high' | 'low';

export interface ModelContext {
  /** `high` near the viewer (≤ 10 tiles), `low` further away (docs/RENDER_3D.md). */
  detail: DetailLevel;
  /** Terrain under the object (Terrain id), for variants such as snowy pines. */
  terrain?: number;
}

export interface ModelPart {
  geometry: BufferGeometry;
  material: MaterialKey;
}

export interface ModelParts {
  parts: ModelPart[];
}

export interface ModelMeta {
  /** Footprint in tiles (the model must fit into it). */
  footprint: { w: number; h: number };
  /** Height in tiles (the model's top is at most this). */
  height: number;
}

export interface ModelGenerator<P extends object = object> {
  /** Stable id, `family.kind` — e.g. `rock.boulder`. Part of the cache key. */
  id: string;
  category: ModelCategory;
  defaults: P;
  /** Builds the model. Must be deterministic: the same params, rng seed and context → the same geometry. */
  build(params: P, rng: Rng, ctx: ModelContext): ModelParts;
  meta(params: P): ModelMeta;
}

/** Triangle limits per detail level (docs/RENDER_3D.md, "Rozpočet výkonu"); generators may set stricter ones. */
export const TRIANGLE_BUDGET: Record<ModelCategory, Record<DetailLevel, number>> = {
  rock: { high: 1500, low: 300 },
  tree: { high: 3000, low: 500 },
  vegetation: { high: 600, low: 120 },
  resource: { high: 1500, low: 300 },
  building: { high: 60000, low: 10000 },
  creature: { high: 5000, low: 800 },
  'terrain-feature': { high: 3000, low: 600 },
  visitable: { high: 4000, low: 800 },
  landmark: { high: 12000, low: 2400 },
  town: { high: 30000, low: 6000 },
  placeholder: { high: 200, low: 200 },
};

/** Number of triangles of all parts. */
export function triangleCount(model: ModelParts): number {
  let n = 0;
  for (const { geometry } of model.parts) {
    n += (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  }
  return n;
}
