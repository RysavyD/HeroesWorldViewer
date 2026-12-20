/**
 * Building models of the town interior (M8, T114–T125): one procedural model per building of every faction, loaded
 * lazily per faction (`import()` only when entering a town of that faction). A building without a model yet gets a
 * placeholder block with its name (T110), so a whole town can be tested before its wave of models is done.
 *
 * Model space as for map objects (`models/types.ts`): origin = footprint centre on the ground, front (entrance) facing
 * +Z, footprint x ∈ [−w/2, w/2], z ∈ [−d/2, d/2], y ∈ [0, h]; the scene fits it to the slot (`fitToFootprint`)
 * and turns the front to the camera.
 */
import type { BuildingDef } from '../../model/townbuildings.ts';
import type { Rng } from '../models/rng.ts';
import type { DetailLevel, ModelParts } from '../models/types.ts';
import type { Environ } from './environ.ts';
import type { Slot } from './layout.ts';

export interface BuildingContext {
  def: BuildingDef;
  slot: Slot;
  env: Environ;
  detail: DetailLevel;
  /** All buildings of the town (a model may show e.g. a horde annex only with the upgraded dwelling). */
  built: ReadonlySet<number>;
}

export type BuildingModel = (rng: Rng, ctx: BuildingContext) => ModelParts;

/** Models of one faction by building id (upgrades usually reuse the basic model with more ornament). */
export type FactionModels = Partial<Record<number, BuildingModel>>;

const CHUNKS: Partial<Record<number, () => Promise<{ models: FactionModels }>>> = {
  0: () => import('./factions/castle.ts'),
  1: () => import('./factions/rampart.ts'),
  2: () => import('./factions/tower.ts'),
  3: () => import('./factions/inferno.ts'),
  4: () => import('./factions/necropolis.ts'),
  5: () => import('./factions/dungeon.ts'),
  6: () => import('./factions/stronghold.ts'),
  7: () => import('./factions/fortress.ts'),
  8: () => import('./factions/conflux.ts'),
  9: () => import('./factions/cove.ts'),
  10: () => import('./factions/factory.ts'),
  11: () => import('./factions/bulwark.ts'),
};

const loaded = new Map<number, Promise<FactionModels>>();

/** Models of a faction (empty when its wave is not done yet). */
export function loadFactionModels(faction: number): Promise<FactionModels> {
  let p = loaded.get(faction);
  if (!p) {
    const chunk = CHUNKS[faction];
    p = chunk ? chunk().then((m) => m.models) : Promise.resolve({});
    loaded.set(faction, p);
  }
  return p;
}

/** Factions with a wave of models (gallery: how far M8 got). */
export const FACTIONS_WITH_MODELS = Object.keys(CHUNKS).map(Number);
