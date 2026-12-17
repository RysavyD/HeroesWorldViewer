/**
 * Lazy loading of generator chunks by category (T28). Each category is a separate file → a separate chunk
 * in the build; only categories with objects in view are loaded.
 */
import type { ModelCategory, ModelGenerator } from './types.ts';

// Each module exports `generators: ModelGenerator[]`. Categories without a module yet are left out.
const CHUNKS: Partial<Record<ModelCategory, () => Promise<{ generators: ModelGenerator<any>[] }>>> = {
  rock: () => import('./rocks.ts'),
  tree: () => import('./trees.ts'),
  vegetation: () => import('./vegetation.ts'),
  resource: () => import('./resources.ts'),
  building: () => import('./buildings.ts'),
  creature: () => import('./creatures.ts'),
  'terrain-feature': () => import('./features.ts'),
  visitable: () => import('./visitables.ts'),
  landmark: () => import('./landmarks.ts'),
  town: () => import('./towns.ts'),
};

const loaded = new Map<ModelCategory, Promise<Map<string, ModelGenerator<any>>>>();

/** Generators of one category by id (empty map for categories without a chunk). */
export function loadCategory(category: ModelCategory): Promise<Map<string, ModelGenerator<any>>> {
  let p = loaded.get(category);
  if (!p) {
    const chunk = CHUNKS[category];
    p = chunk ? chunk().then((m) => new Map(m.generators.map((g) => [g.id, g]))) : Promise.resolve(new Map());
    loaded.set(category, p);
  }
  return p;
}

/** Loads all `categories` at once and returns every generator found, by id. */
export async function loadGenerators(categories: Iterable<ModelCategory>): Promise<Map<string, ModelGenerator<any>>> {
  const maps = await Promise.all([...new Set(categories)].map(loadCategory));
  return new Map(maps.flatMap((m) => [...m]));
}
