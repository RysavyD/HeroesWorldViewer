/**
 * Catalogue: object class [/subclass] → generator + placement (T28, docs/RENDER_3D.md).
 *
 * Small and free of three.js, so it lives in the main bundle and in `inspect coverage`. Generators themselves
 * are loaded lazily per category (`registry.ts`). An entry may name a generator that does not exist yet
 * (`planned`): then the object gets a placeholder and counts as "without model" in coverage.
 *
 * Every generator takes at least `FootprintParams` (filled from the placed piece) plus the entry's `params`.
 */
import { HOTA_SUBTYPES, isFlatClass, isHiddenClass, objectCategory, type ObjectCategory } from '../../model/h3objects.ts';
import type { PlacementRule } from './placement.ts';
import type { ModelCategory } from './types.ts';
import type { TownInfo } from '../../model/world.ts';

/** Base params of every generator: footprint and height in tiles (from the placed piece). */
export interface FootprintParams {
  w: number;
  h: number;
  height: number;
}

export interface CatalogEntry extends PlacementRule {
  /** Generator id, `family.kind`. */
  generator: string;
  /** Extra fixed params merged into `FootprintParams`. */
  params?: Record<string, number | string>;
  /** Param filled from the object's subclass (e.g. the resource type of class 79). */
  subclassParam?: string;
  /** Buildings: pass the entrance position as param `gate` (local x, tiles; the model keeps a passage there). */
  gateParam?: boolean;
  /** Towns (T63): pass faction, fortification, capitol and mage guild from `MapObject.town` as `kind`, `fort`, `capitol`, `guild`. */
  townParam?: boolean;
}

/** Generator params of one placed piece: its footprint and height, the entry's params, the subclass param. */
export function pieceParams(entry: CatalogEntry, piece: { w: number; d: number; height: number; gate?: number }, subclass: number, town?: TownInfo): FootprintParams {
  const params: Record<string, number | string> = { w: piece.w, h: piece.d, height: piece.height, ...entry.params };
  if (entry.subclassParam) params[entry.subclassParam] = subclass;
  if (entry.gateParam) params.gate = Math.round((piece.gate ?? 0) * 2) / 2; // half-tile steps keep the cache small
  if (entry.townParam) {
    // without data (an old save): a fort, as most towns start
    params.kind = town?.faction ?? -1;
    params.fort = town?.fort ?? 1;
    params.capitol = town?.capitol ? 1 : 0;
    params.guild = town?.mageGuild ?? 0;
  }
  return params as unknown as FootprintParams;
}

/** Generators that exist, and the chunk (category) each lives in. Checked against the chunks by a test. */
export const AVAILABLE_GENERATORS: Readonly<Record<string, ModelCategory>> = {
  'rock.boulder': 'rock',
  'rock.outcrop': 'rock',
  'rock.mountain': 'rock',
  'tree.broadleaf': 'tree',
  'tree.conifer': 'tree',
  'tree.swamp': 'tree',
  'vegetation.shrub': 'vegetation',
  'vegetation.dead': 'vegetation',
  'vegetation.stump': 'vegetation',
  'vegetation.flowers': 'vegetation',
  'vegetation.mushrooms': 'vegetation',
  'vegetation.mandrake': 'vegetation',
  'vegetation.mound': 'vegetation',
  'vegetation.log': 'vegetation',
  'vegetation.reeds': 'vegetation',
  'vegetation.carnivore': 'vegetation',
  'resource.pile': 'resource',
  'resource.chest': 'resource',
  'resource.flotsam': 'resource',
  'resource.campfire': 'resource',
  'building.mine': 'building',
  'building.dwelling': 'building',
  'building.town': 'town',
  'creature.hero': 'creature',
  'creature.monster': 'creature',
  'feature.crater': 'terrain-feature',
  'feature.lava-flow': 'terrain-feature',
  'feature.volcano': 'terrain-feature',
  'feature.reef': 'terrain-feature',
  'feature.kelp': 'terrain-feature',
  'feature.cactus': 'terrain-feature',
  'feature.dune': 'terrain-feature',
  'feature.hole': 'terrain-feature',
  'feature.moss': 'terrain-feature',
  'feature.fissure': 'terrain-feature',
  'feature.ice': 'terrain-feature',
  'visitable.artifact': 'visitable',
  'visitable.obelisk': 'visitable',
  'visitable.learning-stone': 'visitable',
  'visitable.well': 'visitable',
  'visitable.idol': 'visitable',
  'visitable.star-axis': 'visitable',
  'visitable.shrine': 'visitable',
  'visitable.fountain': 'visitable',
  'visitable.sign': 'visitable',
  'visitable.corpse': 'visitable',
  'visitable.rally-flag': 'visitable',
  'visitable.skull': 'visitable',
  'visitable.tree-of-knowledge': 'visitable',
  'visitable.camp': 'visitable',
  'visitable.fence': 'visitable',
  'visitable.cargo': 'visitable',
  'visitable.critter': 'visitable',
  'visitable.ruin': 'visitable',
  'visitable.buoy': 'visitable',
  'visitable.watering-place': 'visitable',
  'landmark.bank': 'landmark',
  'landmark.windmill': 'landmark',
  'landmark.water-wheel': 'landmark',
  'landmark.witch-hut': 'landmark',
  'landmark.scholar': 'landmark',
  'landmark.survivor': 'landmark',
  'landmark.merc-camp': 'landmark',
  'landmark.key-tent': 'landmark',
  'landmark.faerie-ring': 'landmark',
  'landmark.tomb': 'landmark',
  'landmark.gazebo': 'landmark',
  'landmark.graveyard': 'landmark',
  'landmark.witch-doctor': 'landmark',
  'landmark.standing-stones': 'landmark',
  'landmark.sphinx': 'landmark',
  'landmark.manor': 'landmark',
  'landmark.oracle': 'landmark',
  'landmark.daemon-cave': 'landmark',
  'landmark.alchemist-tower': 'landmark',
  'landmark.stables': 'landmark',
  'landmark.sea-rock': 'landmark',
  'landmark.magi-eye': 'landmark',
  'landmark.sub-gate': 'landmark',
  'landmark.monolith': 'landmark',
  'landmark.garrison': 'landmark',
  'landmark.tower': 'landmark',
  'landmark.observatory': 'landmark',
  'landmark.school': 'landmark',
  'landmark.temple': 'landmark',
  'landmark.shipwreck': 'landmark',
  'landmark.shipyard': 'landmark',
  'landmark.boat': 'landmark',
  'landmark.whirlpool': 'landmark',
  'landmark.altar': 'landmark',
  'landmark.cover-darkness': 'landmark',
  'landmark.den-thieves': 'landmark',
  'landmark.black-market': 'landmark',
  'landmark.pillar-fire': 'landmark',
  'landmark.prison': 'landmark',
  'landmark.trading-post': 'landmark',
  'landmark.wagon': 'landmark',
  'landmark.sand-pit': 'landmark',
  'landmark.freelancers-guild': 'landmark',
  'landmark.quest-guard': 'landmark',
  'landmark.warehouse': 'landmark',
  'landmark.colosseum': 'landmark',
  'landmark.junkman': 'landmark',
};

export function isAvailable(generator: string): boolean {
  return generator in AVAILABLE_GENERATORS;
}

export function generatorCategory(generator: string): ModelCategory | undefined {
  return AVAILABLE_GENERATORS[generator];
}

const e = (generator: string, layout: PlacementRule['layout'], height: number, more: Partial<CatalogEntry> = {}): CatalogEntry => ({
  generator,
  layout,
  rotation: layout === 'scatter' ? 'random' : 'entrance',
  height,
  ...more,
});

/** By class; heights from the sprite measurements in docs/RENDER_3D.md (k = 0.8). */
const BY_CLASS: Record<number, CatalogEntry> = {
  // 1. mountains and rocks (T36) — hybrid: terrain relief (T31) + rocks on top
  // peaks wider than a tile overlap into a ridge along the blocked tiles; the relief adds 0.8 (TERRAIN.lift)
  134: e('rock.mountain', 'scatter', 2.0, { density: 1, size: 1.7, scale: [0.85, 1.15] }),
  147: e('rock.outcrop', 'single', 0.7, { rotation: 'random', scale: [0.8, 1] }),
  136: e('rock.outcrop', 'single', 0.8, { rotation: 'random', scale: [0.8, 1] }),
  210: e('rock.outcrop', 'single', 0.8, { rotation: 'random' }),
  // 8. hills (T36): the mound is relief (TERRAIN.lift 0.4), the model only scatters low stones over it
  206: e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }),
  207: e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }),
  208: e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }),
  209: e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }),
  123: e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }),
  // 2.–3. trees (T37): crowns wider than the piece spacing, so a forest closes up like the sprites
  135: e('tree.broadleaf', 'scatter', 2.2, { density: 1.3, size: 1.1, scale: [0.75, 1.15] }),
  155: e('tree.broadleaf', 'scatter', 1.1, { density: 1, size: 0.9, scale: [0.8, 1.2] }),
  199: e('tree.broadleaf', 'scatter', 1.6, { density: 1.2, size: 1, scale: [0.75, 1.15] }),
  137: e('tree.conifer', 'scatter', 2.3, { density: 1.4, size: 0.9, scale: [0.75, 1.2] }),
  211: e('tree.swamp', 'scatter', 1.4, { density: 1.2, size: 1.1 }),
  // 5.–7. small vegetation (T38)
  150: e('vegetation.shrub', 'scatter', 0.6, { density: 1.5, scale: [0.7, 1.2] }),
  119: e('vegetation.dead', 'scatter', 1.6, { density: 1, size: 1, scale: [0.6, 1.2] }),
  153: e('vegetation.stump', 'single', 0.35, { rotation: 'random' }),
  120: e('vegetation.flowers', 'scatter', 0.3, { density: 2, scale: [0.7, 1.2] }),
  129: e('vegetation.mushrooms', 'scatter', 0.4, { density: 1.2, size: 0.8 }),
  131: e('vegetation.mandrake', 'scatter', 0.4, { density: 1 }),
  133: e('vegetation.mound', 'single', 0.4, { rotation: 'random' }),
  130: e('vegetation.log', 'single', 0.3, { rotation: 'random' }),
  // 4. resources and chests (T39); random resources pick their type from the seed (kind −1)
  76: e('resource.pile', 'single', 0.45, { rotation: 'random', params: { kind: -1 } }),
  79: e('resource.pile', 'single', 0.45, { rotation: 'random', subclassParam: 'kind' }),
  101: e('resource.chest', 'single', 0.5, { rotation: 'random' }),
  29: e('resource.flotsam', 'single', 0.25, { rotation: 'random', float: -0.05 }),
  12: e('resource.campfire', 'single', 0.45, { rotation: 'random' }),
  // 13., 16., 18. mines, dwellings, towns (T40)
  // buildings face south like the sprites; the model keeps a passage at the entrance (`gate`), full scale
  53: e('building.mine', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], gateParam: true, subclassParam: 'kind' }),
  17: e('building.dwelling', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  20: e('building.dwelling', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  216: e('building.dwelling', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  217: e('building.dwelling', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  218: e('building.dwelling', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  98: e('building.town', 'single', 3.4, { rotation: 'fixed', scale: [1, 1], gateParam: true, townParam: true }),
  77: e('building.town', 'single', 3.4, { rotation: 'fixed', scale: [1, 1], gateParam: true, townParam: true }),
  // 9. monsters (T41)
  54: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], subclassParam: 'creature' }),
  71: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  72: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  73: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  74: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  75: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  162: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  163: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  164: e('creature.monster', 'single', 1.2, { rotation: 'viewer', scale: [0.95, 1.05], params: { creature: -1 } }),
  // 10.–12. landscape features (T42)
  118: e('feature.crater', 'single', 0.35, { rotation: 'fixed', scale: [1, 1] }),
  127: e('feature.lava-flow', 'single', 0.2, { rotation: 'fixed', scale: [1, 1] }),
  158: e('feature.volcano', 'single', 1.0, { rotation: 'fixed', scale: [0.9, 1.1] }),
  161: e('feature.reef', 'scatter', 0.55, { density: 1.2, size: 0.8, float: -0.25 }),
  125: e('feature.kelp', 'scatter', 0.06, { density: 1.5, size: 0.9, float: 0.03 }),
  116: e('feature.cactus', 'scatter', 0.9, { density: 1, size: 0.8, scale: [0.6, 1.3] }),
  148: e('feature.dune', 'single', 0.4, { rotation: 'fixed', scale: [1, 1] }),
  // T62: hole and moss lie on the ground (lakes sink into the relief, magic / cursed ground tint the terrain)
  124: e('feature.hole', 'single', 0.15, { rotation: 'random' }),
  132: e('feature.moss', 'single', 0.06, { rotation: 'random', scale: [0.9, 1.1] }),
  // 13. artifacts and small visitables (T60); heights from the sprites (k = 0.8)
  5: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  65: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  66: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  67: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  68: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  69: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  93: e('visitable.artifact', 'single', 0.55, { rotation: 'random' }),
  57: e('visitable.obelisk', 'single', 1.8, { rotation: 'fixed', scale: [1, 1] }),
  100: e('visitable.learning-stone', 'single', 1.0),
  49: e('visitable.well', 'single', 1.2),
  38: e('visitable.idol', 'single', 1.3),
  61: e('visitable.star-axis', 'single', 1.4),
  88: e('visitable.shrine', 'single', 1.3, { params: { level: 1 } }),
  89: e('visitable.shrine', 'single', 1.45, { params: { level: 2 } }),
  90: e('visitable.shrine', 'single', 1.6, { params: { level: 3 } }),
  30: e('visitable.fountain', 'single', 1.0),
  91: e('visitable.sign', 'single', 0.9),
  22: e('visitable.corpse', 'single', 0.25, { rotation: 'random' }),
  64: e('visitable.rally-flag', 'single', 1.4),
  151: e('visitable.skull', 'single', 0.4, { rotation: 'random' }),
  102: e('visitable.tree-of-knowledge', 'single', 2.2, { rotation: 'random' }),
  78: e('visitable.camp', 'single', 0.9),
  82: e('resource.chest', 'single', 0.5, { rotation: 'random', float: -0.1 }),
  32: e('vegetation.flowers', 'scatter', 0.4, { density: 1.5, size: 0.8 }),
  55: e('vegetation.flowers', 'scatter', 0.4, { density: 1.5, size: 0.8 }),
  // 14. visitable buildings (T61): fronts face south like the sprites; objects the hero stands on keep a passage
  16: e('landmark.bank', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], subclassParam: 'kind' }),
  84: e('landmark.bank', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], params: { kind: 7 } }),
  25: e('landmark.bank', 'single', 2.2, { rotation: 'fixed', scale: [1, 1], params: { kind: 8 } }),
  112: e('landmark.windmill', 'single', 2.0, { rotation: 'fixed', scale: [1, 1] }),
  109: e('landmark.water-wheel', 'single', 1.6, { rotation: 'fixed', scale: [1, 1] }),
  113: e('landmark.witch-hut', 'single', 1.4, { rotation: 'fixed', scale: [1, 1] }),
  81: e('landmark.scholar', 'single', 0.9),
  86: e('landmark.survivor', 'single', 0.85),
  51: e('landmark.merc-camp', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }),
  10: e('landmark.key-tent', 'single', 1.0),
  28: e('landmark.faerie-ring', 'single', 0.25, { rotation: 'fixed', scale: [1, 1] }),
  108: e('landmark.tomb', 'single', 0.8, { rotation: 'fixed', scale: [1, 1] }),
  103: e('landmark.sub-gate', 'single', 1.3, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  43: e('landmark.monolith', 'single', 1.8, { rotation: 'fixed', scale: [1, 1], gateParam: true, subclassParam: 'kind' }),
  44: e('landmark.monolith', 'single', 1.8, { rotation: 'fixed', scale: [1, 1], gateParam: true, subclassParam: 'kind' }),
  45: e('landmark.monolith', 'single', 1.8, { rotation: 'fixed', scale: [1, 1], gateParam: true, subclassParam: 'kind' }),
  33: e('landmark.garrison', 'single', 1.8, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  219: e('landmark.garrison', 'single', 1.8, { rotation: 'fixed', scale: [1, 1], gateParam: true, params: { kind: 1 } }),
  23: e('landmark.tower', 'single', 2.4, { rotation: 'fixed', scale: [1, 1], params: { kind: 0 } }),
  42: e('landmark.tower', 'single', 2.6, { rotation: 'fixed', scale: [1, 1], params: { kind: 1 } }),
  47: e('landmark.tower', 'single', 2.2, { rotation: 'fixed', scale: [1, 1], params: { kind: 2 } }),
  58: e('landmark.observatory', 'single', 2.8, { rotation: 'fixed', scale: [1, 1] }),
  107: e('landmark.school', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], params: { kind: 0 } }),
  106: e('landmark.school', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], params: { kind: 1 } }),
  96: e('landmark.temple', 'single', 1.6, { rotation: 'fixed', scale: [1, 1] }),
  // T66: the rest of the reference views
  8: e('landmark.boat', 'single', 1.4, { rotation: 'fixed', scale: [1, 1], float: -0.12 }),
  111: e('landmark.whirlpool', 'single', 0.2, { rotation: 'random', float: 0.01 }),
  2: e('landmark.altar', 'single', 1.1, { rotation: 'fixed', scale: [1, 1] }),
  15: e('landmark.cover-darkness', 'single', 1.2),
  97: e('landmark.den-thieves', 'single', 1.2, { rotation: 'fixed', scale: [1, 1], gateParam: true }),
  7: e('landmark.black-market', 'single', 1.1, { rotation: 'fixed', scale: [1, 1] }),
  60: e('landmark.pillar-fire', 'single', 1.6),
  62: e('landmark.prison', 'single', 1.2, { rotation: 'fixed', scale: [1, 1] }),
  105: e('landmark.wagon', 'single', 0.9, { rotation: 'fixed', scale: [1, 1] }),
  99: e('landmark.trading-post', 'single', 1.4, { rotation: 'fixed', scale: [1, 1] }),
  221: e('landmark.trading-post', 'single', 1.4, { rotation: 'fixed', scale: [1, 1] }),
  149: e('landmark.sand-pit', 'single', 0.2, { rotation: 'random' }),
  213: e('landmark.freelancers-guild', 'single', 1.5, { rotation: 'fixed', scale: [1, 1] }),
  215: e('landmark.quest-guard', 'single', 1.6),
  85: e('landmark.shipwreck', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }),
  24: e('landmark.shipwreck', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }),
  87: e('landmark.shipyard', 'single', 1.5, { rotation: 'fixed', scale: [1, 1] }),
  31: e('visitable.fountain', 'single', 1.1),
  // T85: SoD classes rare on SoD maps but frequent on HotA maps (the HotA editor offers them), reusing the generators above
  138: e('vegetation.shrub', 'scatter', 0.6, { density: 1.2, scale: [0.7, 1.2] }), // plant
  115: e('vegetation.shrub', 'scatter', 0.7, { density: 1.3, scale: [0.7, 1.2] }), // bush
  114: e('vegetation.shrub', 'scatter', 0.5, { density: 1.5, scale: [0.6, 1.1] }), // brush
  122: e('vegetation.shrub', 'scatter', 0.6, { density: 2, size: 0.7, scale: [0.8, 1.1] }), // hedge
  159: e('tree.swamp', 'scatter', 1.6, { density: 1.2, size: 1.1 }), // willows
  160: e('feature.cactus', 'scatter', 1.2, { density: 1, size: 0.9, scale: [0.8, 1.3] }), // yuccas
  204: e('feature.cactus', 'scatter', 1.2, { density: 1, size: 0.9, scale: [0.8, 1.3] }), // yucca (HotA AVLyuc*)
  152: e('rock.outcrop', 'single', 1.1, { rotation: 'random', scale: [0.8, 1] }), // stalagmites
  157: e('feature.volcano', 'single', 0.5, { rotation: 'random', scale: [0.8, 1] }), // volcanic vent
  117: e('feature.fissure', 'single', 0.3, { rotation: 'fixed', scale: [1, 1], params: { kind: 2 } }), // canyon
  154: e('feature.fissure', 'single', 0.1, { rotation: 'random', params: { kind: 4 } }), // tar pit
  14: e('feature.fissure', 'single', 0.1, { rotation: 'random', params: { kind: 1 } }), // swan pond
  6: e('resource.chest', 'single', 0.5, { rotation: 'random' }), // pandora's box
  83: e('landmark.witch-hut', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }), // seer's hut
  37: e('landmark.witch-hut', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }), // hut of the magi
  27: e('visitable.idol', 'single', 1.2), // eye of the magi
  92: e('visitable.idol', 'single', 1.2), // sirens
  9: e('landmark.garrison', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], gateParam: true }), // border guard
  212: e('landmark.garrison', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], gateParam: true, params: { kind: 1 } }), // border gate
  11: e('visitable.buoy', 'single', 0.9, { rotation: 'random', float: -0.1 }),
  4: e('landmark.temple', 'single', 1.5, { rotation: 'fixed', scale: [1, 1] }), // arena
  80: e('landmark.temple', 'single', 1.6, { rotation: 'fixed', scale: [1, 1] }), // sanctuary
  56: e('visitable.fountain', 'single', 0.9), // oasis
  110: e('visitable.fountain', 'single', 0.8), // watering hole
  48: e('visitable.fountain', 'single', 1.0), // magic spring
  94: e('building.dwelling', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], gateParam: true }), // stables
  35: e('building.dwelling', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], gateParam: true }), // hill fort
  95: e('building.dwelling', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], gateParam: true }), // tavern
  41: e('landmark.school', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], params: { kind: 1 } }), // library of enlightenment
  104: e('landmark.school', 'single', 1.7, { rotation: 'fixed', scale: [1, 1], params: { kind: 0 } }), // university
  52: e('creature.monster', 'single', 1.0, { rotation: 'viewer', params: { creature: 153 } }), // mermaid: the cove nymph
  220: e('building.mine', 'single', 1.5, { rotation: 'fixed', scale: [1, 1], gateParam: true, params: { kind: 2 } }), // abandoned mine
  63: e('visitable.ruin', 'single', 1.6, { rotation: 'fixed', scale: [1, 1], params: { kind: 2 } }), // pyramid
  39: e('visitable.camp', 'single', 0.8), // lean-to
  59: e('resource.flotsam', 'single', 0.2, { rotation: 'random', float: -0.05 }), // ocean bottle
  13: e('landmark.tower', 'single', 2.0, { rotation: 'fixed', scale: [1, 1], params: { kind: 0 } }), // cartographer
  // HoMM2 objects without a HoMM3 class (M7, T94/T99): the closest existing generator until they get their own
  300: e('landmark.sphinx', 'single', 1.0, { rotation: 'fixed', scale: [1, 1] }), // sphinx (T99)
  301: e('landmark.manor', 'single', 1.9, { rotation: 'fixed', scale: [1, 1] }), // xanadu (T99)
  302: e('landmark.oracle', 'single', 1.6, { rotation: 'fixed', scale: [1, 1] }), // oracle (T99)
  303: e('landmark.daemon-cave', 'single', 1.4, { rotation: 'fixed', scale: [1, 1], subclassParam: 'kind' }), // daemon cave (T99; sub 1 = desert)
  304: e('landmark.graveyard', 'single', 1.1, { rotation: 'fixed', scale: [1, 1] }), // graveyard (T99)
  305: e('landmark.gazebo', 'single', 1.3, { rotation: 'fixed', scale: [1, 1] }), // gazebo (T99)
  306: e('landmark.witch-doctor', 'single', 1.6, { rotation: 'fixed', scale: [1, 1] }), // witch doctor's hut (T99)
  307: e('landmark.standing-stones', 'single', 0.8, { rotation: 'fixed', scale: [1, 1] }), // standing stones (T99)
  308: e('visitable.idol', 'single', 1.3), // other Price of Loyalty objects
  // heroes on the map are drawn from `World.heroes` (layers3d); the entry only marks them as modelled
  34: e('creature.hero', 'single', 1.5, { rotation: 'viewer' }),
  70: e('creature.hero', 'single', 1.5, { rotation: 'viewer' }),
};

/**
 * Classes without an entry: a neutral placeholder over the footprint (T30), its height by object category
 * from the sprite measurements in docs/RENDER_3D.md (k = 0.8), so a missing model keeps roughly the right size.
 */
export const PLACEHOLDER_HEIGHT: Readonly<Record<ObjectCategory, number>> = {
  'terrain-decor': 0.6,
  tree: 1.8,
  mountain: 2.0,
  'water-decor': 0.4,
  resource: 0.45,
  artifact: 0.5,
  mine: 1.5,
  dwelling: 1.6,
  town: 2.5,
  hero: 1.3,
  monster: 1.2,
  visitable: 1.2,
  hidden: 1.0,
  other: 1.0,
};

/**
 * By class and subtype (T81): HotA containers mix unrelated objects in one class (140 = trees, rocks, dunes, ice…),
 * so their rules are per `class:subtype`. A subtype rule wins over the class rule.
 */
const BY_SUBCLASS: Record<string, CatalogEntry> = hotaRules();

/** HotA container rules (T85): names in `HOTA_SUBTYPES`; existing generators where the shape fits, new ones otherwise. */
function hotaRules(): Record<string, CatalogEntry> {
  const kind = (k: number) => ({ params: { kind: k } });
  const flat = (generator: string, height: number, more: Partial<CatalogEntry> = {}) => e(generator, 'single', height, { rotation: 'random', ...more });
  const fixed = (generator: string, height: number, more: Partial<CatalogEntry> = {}) => e(generator, 'single', height, { rotation: 'fixed', scale: [1, 1], ...more });
  const r: Record<string, CatalogEntry> = {
    // HoMM2 Price of Loyalty objects (class 308, subtype from mp2objects `expansionKind`, T99)
    '308:1': fixed('landmark.alchemist-tower', 1.7),
    '308:2': fixed('landmark.colosseum', 1.6),
    '308:3': fixed('landmark.stables', 1.1),
    '308:4': fixed('landmark.sea-rock', 0.8, kind(0)),
    '308:5': fixed('landmark.sea-rock', 0.9, kind(1)),
    '308:6': fixed('landmark.witch-doctor', 1.3, kind(1)),
    '308:7': fixed('landmark.magi-eye', 0.5),
    // 139 decorations
    '139:0': flat('visitable.cargo', 0.4, kind(0)),
    '139:1': flat('visitable.cargo', 0.5, kind(1)),
    '139:2': flat('visitable.cargo', 0.35, kind(2)),
    '139:3': flat('visitable.cargo', 0.45, kind(3)),
    '139:4': flat('visitable.skull', 0.4), // jaw
    '139:5': flat('visitable.cargo', 0.15, kind(4)),
    '139:6': flat('visitable.critter', 0.15, kind(0)),
    '139:7': flat('visitable.critter', 0.15, kind(1)),
    '139:8': e('visitable.critter', 'single', 0.3, { rotation: 'viewer', params: { kind: 2 } }),
    '139:9': e('visitable.critter', 'single', 0.35, { rotation: 'viewer', params: { kind: 3 } }),
    '139:10': e('feature.kelp', 'scatter', 0.06, { density: 1.5, size: 0.9, float: 0.03 }), // seaweeds
    '139:11': fixed('visitable.ruin', 0.5, kind(6)), // crumbled camp
    '139:12': e('visitable.fountain', 'single', 0.9), // abandoned fountain
    '139:13': e('visitable.critter', 'single', 0.35, { rotation: 'viewer', params: { kind: 4 } }), // pig
    '139:14': fixed('visitable.ruin', 0.8, kind(6)),
    '139:15': fixed('landmark.shipwreck', 0.9), // abandoned boat
    '139:16': fixed('visitable.fence', 0.5),
    '139:17': fixed('visitable.ruin', 1.2, kind(4)), // waterfall
    '139:18': flat('resource.campfire', 0.45), // fire
    '139:19': fixed('visitable.ruin', 1.0, kind(0)), // crumbled edifice
    '139:20': e('vegetation.carnivore', 'single', 0.8, { rotation: 'random', scale: [0.8, 1.1] }),
    '139:21': fixed('visitable.ruin', 0.6, kind(3)), // bridge
    '139:22': flat('visitable.skull', 0.3), // bones
    '139:23': flat('visitable.skull', 0.3),
    '139:24': flat('feature.fissure', 0.06, kind(1)), // puddles
    '139:25': fixed('visitable.ruin', 0.35, kind(6)), // rubble
    '139:26': flat('feature.fissure', 0.08, kind(3)), // limestone puddles
    '139:27': fixed('visitable.ruin', 1.3, kind(0)), // pillars
    '139:28': e('vegetation.reeds', 'scatter', 0.7, { density: 1.4, size: 0.9, scale: [0.8, 1.2] }),
    '139:29': fixed('feature.fissure', 0.07, kind(0)), // fissures
    '139:30': fixed('landmark.witch-hut', 1.2), // abandoned house
    '139:31': e('visitable.ruin', 'single', 1.0, { params: { kind: 1 } }), // stele
    // 140 landscape
    '140:0': e('rock.boulder', 'scatter', 0.5, { density: 0.8, size: 0.7, scale: [0.6, 1.2] }),
    '140:1': e('rock.boulder', 'scatter', 0.4, { density: 0.8, size: 0.6, scale: [0.6, 1.2] }), // wasteland stones
    '140:2': BY_CLASS[199], // trees (the SoD tree sprites)
    '140:3': fixed('feature.ice', 0.9, kind(0)), // ice block
    '140:4': BY_CLASS[147], // rocks
    '140:5': e('rock.boulder', 'scatter', 0.3, { density: 0.5, size: 0.5, scale: [0.6, 1.2] }), // snow hills: stones on the mound
    '140:6': fixed('feature.dune', 0.45), // barchan dunes
    '140:7': BY_CLASS[137], // spruces
    '140:8': fixed('feature.fissure', 0.1, kind(3)), // limestone lake
    '140:9': e('rock.outcrop', 'single', 0.9, { rotation: 'random', scale: [0.85, 1] }), // sand walls
    '140:10': e('rock.outcrop', 'single', 0.8, { rotation: 'random', scale: [0.85, 1] }), // sand stairs
    '140:11': e('vegetation.carnivore', 'single', 1.0, { rotation: 'random', scale: [0.85, 1.1] }), // predatory plant
    '140:12': BY_CLASS[135], // maples
    '140:13': fixed('visitable.ruin', 1.4, kind(5)), // natural arch
    '140:14': fixed('feature.ice', 1.2, kind(1)), // glacier
    // 141 ground decorations (low)
    '141:0': flat('feature.ice', 0.05, kind(2)), // ice floes
    '141:1': fixed('feature.dune', 0.15), // sand patches
    '141:2': e('vegetation.flowers', 'scatter', 0.3, { density: 1.5, size: 0.8 }), // fields
    // 142 warehouses: the resource from the subtype
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((k) => [`142:${k}`, fixed('landmark.warehouse', 1.4, kind(k))])),
    // 144, 146 visitable buildings
    '144:0': fixed('landmark.temple', 1.5), // temple of loyalty
    '144:1': fixed('landmark.altar', 1.1), // skeleton transformer
    '144:2': fixed('landmark.colosseum', 1.6), // colosseum of the magi
    '144:3': e('visitable.watering-place', 'single', 0.6), // watering place
    '144:4': e('visitable.fountain', 'single', 0.9), // mineral spring
    '144:5': fixed('landmark.witch-hut', 1.2), // hermit's shack
    '144:6': e('visitable.shrine', 'single', 1.3, { params: { level: 1 } }), // gazebo
    '144:7': fixed('landmark.junkman', 1.2), // junkman
    '144:8': fixed('landmark.tower', 1.8, kind(2)), // derrick
    '144:9': fixed('landmark.tower', 2.0, kind(1)), // warlock's lab
    '144:10': e('visitable.camp', 'single', 0.8), // prospector
    '144:11': e('visitable.camp', 'single', 0.8), // trailblazer
    '144:12': fixed('landmark.witch-hut', 1.2), // trapper lodge
    '146:0': fixed('landmark.school', 1.6, kind(0)), // seafaring academy
    '146:1': fixed('landmark.observatory', 2.4), // observatory
    '146:2': fixed('landmark.altar', 1.1), // altar of mana
    '146:3': fixed('landmark.garrison', 1.7, { gateParam: true, params: { kind: 1 } }), // town gate
    // 145 pick-ups
    '145:0': flat('visitable.artifact', 0.5), // ancient lamp
    '145:1': flat('resource.flotsam', 0.3, { float: -0.05 }), // sea barrel
    '145:2': flat('resource.flotsam', 0.25, { float: -0.05 }), // jetsam
    '145:3': flat('visitable.artifact', 0.5), // vial of mana
  };
  return r;
}

/** Catalogue entry of an object; classes without a rule get a placeholder over their footprint. */
export function catalogEntry(cls: number, sub?: number): CatalogEntry {
  return (sub !== undefined ? BY_SUBCLASS[`${cls}:${sub}`] : undefined) ?? BY_CLASS[cls] ?? placeholderEntry(objectCategory(cls));
}

/** True when the class has rules per subtype or is a HotA container (coverage splits it by subtype). */
export function hasSubclassRules(cls: number): boolean {
  return SUBCLASS_CLASSES.has(cls) || cls in HOTA_SUBTYPES;
}
const SUBCLASS_CLASSES = new Set(Object.keys(BY_SUBCLASS).map((k) => Number(k.split(':')[0])));

const PLACEHOLDERS = new Map<ObjectCategory, CatalogEntry>();
function placeholderEntry(category: ObjectCategory): CatalogEntry {
  let entry = PLACEHOLDERS.get(category);
  if (!entry) PLACEHOLDERS.set(category, (entry = e('placeholder', 'single', PLACEHOLDER_HEIGHT[category], { scale: [0.85, 0.85] })));
  return entry;
}

/** True when an upright object of this class (and subtype) has a real 3D model (generator); false = placeholder (T30). */
export function hasModel(cls: number, sub?: number): boolean {
  return isAvailable(catalogEntry(cls, sub).generator);
}

/** True when the 3D look shows this object as a placeholder: upright, visible, and without a generator. */
export function needsFallback(cls: number, sub?: number): boolean {
  return !isFlatClass(cls) && !isHiddenClass(cls) && !hasModel(cls, sub);
}

/** All classes with a rule (for tests and coverage reports). */
export function catalogClasses(): number[] {
  return Object.keys(BY_CLASS).map(Number);
}

/** All `class:subtype` rules (for tests). */
export function catalogSubclasses(): [cls: number, sub: number][] {
  return Object.keys(BY_SUBCLASS).map((k) => k.split(':').map(Number) as [number, number]);
}
