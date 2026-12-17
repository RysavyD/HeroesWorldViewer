/**
 * Cache of built models: (generator, params, variant, context) → ModelParts.
 *
 * Objects do not get unique geometry: the object's seed picks one of `variants` prebuilt shapes, and its own
 * rotation/scale comes from the seed separately (docs/RENDER_3D.md). Equal keys share geometry, which is what
 * makes instancing possible.
 */
import { bakeModelOcclusion } from './ao.ts';
import { createRng, hashString, mixSeed } from './rng.ts';
import type { ModelContext, ModelGenerator, ModelParts } from './types.ts';

/** Default number of shape variants per model type (docs/RENDER_3D.md: 8–12). */
export const DEFAULT_VARIANTS = 8;

/** Variant reduced to 0..variants-1 (the shape that is actually built and shared). */
export function variantIndex(variant: number, variants = DEFAULT_VARIANTS): number {
  return ((variant % variants) + variants) % variants;
}

export function modelKey(gen: ModelGenerator<object>, params: object, variant: number, ctx: ModelContext): string {
  return `${gen.id}|${JSON.stringify(params)}|${variant}|${ctx.detail}|${ctx.terrain ?? ''}`;
}

export class ModelCache {
  private models = new Map<string, ModelParts>();

  get size(): number {
    return this.models.size;
  }

  /** Model for `variant` (any integer; reduced modulo `variants`). Built on first use. */
  get<P extends object>(gen: ModelGenerator<P>, params: P, variant: number, ctx: ModelContext, variants = DEFAULT_VARIANTS): ModelParts {
    const v = variantIndex(variant, variants);
    const key = modelKey(gen as ModelGenerator<object>, params, v, ctx);
    let model = this.models.get(key);
    if (!model) {
      model = bakeModelOcclusion(gen.build(params, createRng(mixSeed(hashString(gen.id), v)), ctx));
      this.models.set(key, model);
    }
    return model;
  }

  dispose(): void {
    for (const m of this.models.values()) for (const p of m.parts) p.geometry.dispose();
    this.models.clear();
  }
}
