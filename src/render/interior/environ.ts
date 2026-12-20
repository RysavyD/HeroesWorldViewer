/**
 * Stylized surroundings of the town interior per faction (M8, T110; decision 2026-12-20: not the real map around the
 * town — the scale inside differs): paving of the square, the yard between the buildings, the ground outside the walls,
 * wall and roof materials, and what stands on the horizon (forest, snowy peaks, lava, swamp…). No DOM.
 */
import type { MaterialKey } from '../models/types.ts';

export interface SceneryItem {
  /** Generator id from the model catalog (`registry.ts`). */
  gen: string;
  params?: Record<string, number>;
  /** How many, between `from` and `to` (distance from the centre). */
  count: number;
  from: number;
  to: number;
  /** Uniform scale range of the generated model. */
  scale: [number, number];
  /** Height factor on top of the scale (broad, low mountains), default 1. */
  squash?: number;
  /** Also inside the walls, in the yard between the rings (trees in Rampart). */
  yard?: number;
}

export interface Environ {
  paving: MaterialKey;
  yard: MaterialKey;
  outside: MaterialKey;
  wall: MaterialKey;
  trim: MaterialKey;
  roof: MaterialKey;
  /** Terrain id for generators with terrain variants (snowy pines…), `geom.ts` T. */
  terrain: number;
  /** Fountain water (false: a statue on a plinth, or a brazier in Inferno). */
  fountain: 'water' | 'statue' | 'fire' | 'crystal';
  scenery: SceneryItem[];
  /** Flat pools outside (lava in Inferno, water in Fortress and Cove): material and count. */
  pools?: { material: MaterialKey; count: number; size: [number, number] };
  /** Placeholder tint (CSS colour) of buildings without a model yet. */
  tint: string;
}

const MOUNTAINS = (count: number, scale: [number, number] = [14, 22]): SceneryItem => ({ gen: 'rock.mountain', count, from: 62, to: 90, scale, squash: 0.55 });

export const ENVIRONS: Environ[] = [
  // 0 castle: green meadows, oaks, hills
  {
    paving: 'stone', yard: 'moss', outside: 'moss', wall: 'stone', trim: 'stone', roof: 'roof-slate', terrain: 2, fountain: 'water', tint: '#7d93b8',
    scenery: [{ gen: 'tree.broadleaf', count: 90, from: 32, to: 62, scale: [2.6, 4] }, MOUNTAINS(10)],
  },
  // 1 rampart: deep forest, trees also in the yard, mountains far away
  {
    paving: 'ashlar-warm', yard: 'moss', outside: 'moss', wall: 'ashlar-warm', trim: 'ashlar-warm', roof: 'roof-green', terrain: 2, fountain: 'water', tint: '#8fb36f',
    scenery: [
      { gen: 'tree.broadleaf', count: 150, from: 32, to: 66, scale: [2.8, 4.4], yard: 14 },
      { gen: 'tree.conifer', count: 70, from: 34, to: 68, scale: [3, 4.6] },
      MOUNTAINS(8, [16, 24]),
    ],
  },
  // 2 tower: snow, snowy pines and peaks
  {
    paving: 'marble', yard: 'snow', outside: 'snow', wall: 'marble', trim: 'marble', roof: 'gold', terrain: 3, fountain: 'crystal', tint: '#c9d4e6',
    scenery: [{ gen: 'tree.conifer', count: 80, from: 32, to: 64, scale: [2.8, 4.2] }, MOUNTAINS(14, [18, 28])],
  },
  // 3 inferno: lava rock, lava pools, volcanoes
  {
    paving: 'ashlar-red', yard: 'lava-rock', outside: 'lava-rock', wall: 'ashlar-red', trim: 'ashlar-dark', roof: 'roof-dark', terrain: 7, fountain: 'fire', tint: '#b8604d',
    scenery: [{ gen: 'feature.volcano', count: 6, from: 45, to: 65, scale: [6, 10] }, { gen: 'rock.outcrop', count: 30, from: 33, to: 60, scale: [1.5, 3] }],
    pools: { material: 'lava', count: 14, size: [2, 6] },
  },
  // 4 necropolis: dead trees, grey earth
  {
    paving: 'stone-dark', yard: 'mud', outside: 'mud', wall: 'stone-dark', trim: 'stone-dark', roof: 'roof-dark', terrain: 0, fountain: 'statue', tint: '#8a8a9a',
    scenery: [{ gen: 'vegetation.dead', count: 80, from: 32, to: 62, scale: [2.6, 4] }, MOUNTAINS(8)],
  },
  // 5 dungeon: dark rock, crags all around
  {
    paving: 'ashlar-dark', yard: 'stone-dark', outside: 'stone-dark', wall: 'ashlar-dark', trim: 'ashlar-dark', roof: 'roof-dark', terrain: 6, fountain: 'fire', tint: '#7a6a8f',
    scenery: [{ gen: 'rock.mountain', count: 22, from: 34, to: 55, scale: [6, 11] }, { gen: 'vegetation.mushrooms', count: 40, from: 32, to: 48, scale: [2, 4] }],
  },
  // 6 stronghold: rough land, rocks, dry hills
  {
    paving: 'sand-stone', yard: 'soil', outside: 'soil', wall: 'wood', trim: 'wood', roof: 'roof-thatch', terrain: 5, fountain: 'fire', tint: '#b8955a',
    scenery: [{ gen: 'rock.outcrop', count: 40, from: 33, to: 60, scale: [1.5, 3.5] }, { gen: 'vegetation.dead', count: 20, from: 33, to: 55, scale: [1.4, 2.2] }, MOUNTAINS(10)],
  },
  // 7 fortress: swamp, swamp trees, water
  {
    paving: 'wood', yard: 'mud', outside: 'mud', wall: 'wood', trim: 'wood', roof: 'roof-thatch', terrain: 4, fountain: 'statue', tint: '#6f8f6a',
    scenery: [{ gen: 'tree.swamp', count: 100, from: 32, to: 62, scale: [3, 4.5] }, { gen: 'vegetation.reeds', count: 50, from: 32, to: 48, scale: [1.5, 2.5] }],
    pools: { material: 'water-still', count: 16, size: [3, 8] },
  },
  // 8 conflux: meadow with crystals
  {
    paving: 'marble', yard: 'moss', outside: 'moss', wall: 'marble', trim: 'crystal', roof: 'crystal', terrain: 2, fountain: 'crystal', tint: '#9fd0e0',
    scenery: [{ gen: 'tree.broadleaf', count: 50, from: 32, to: 62, scale: [2.6, 4] }, MOUNTAINS(10)],
  },
  // 9 cove: sand and sea
  {
    paving: 'sand-stone', yard: 'sand', outside: 'sand', wall: 'sand-stone', trim: 'wood', roof: 'roof-tiles', terrain: 1, fountain: 'water', tint: '#d0b77a',
    scenery: [{ gen: 'rock.outcrop', count: 20, from: 33, to: 50, scale: [1.5, 3] }],
    pools: { material: 'water-still', count: 10, size: [8, 16] },
  },
  // 10 factory: wasteland, dunes
  {
    paving: 'stone', yard: 'sand', outside: 'sand', wall: 'stone-rust', trim: 'metal', roof: 'metal', terrain: 11, fountain: 'statue', tint: '#b89a7a',
    scenery: [{ gen: 'feature.dune', count: 30, from: 32, to: 62, scale: [3, 6] }, { gen: 'feature.cactus', count: 20, from: 33, to: 50, scale: [1.5, 2.5] }],
  },
  // 11 bulwark: highlands under snow
  {
    paving: 'stone', yard: 'snow', outside: 'snow', wall: 'stone', trim: 'wood', roof: 'roof-thatch', terrain: 10, fountain: 'fire', tint: '#a8b8c8',
    scenery: [{ gen: 'tree.conifer', count: 70, from: 32, to: 64, scale: [2.8, 4.2] }, MOUNTAINS(14, [18, 28])],
  },
];

export function environOf(faction: number): Environ {
  return ENVIRONS[faction] ?? ENVIRONS[0];
}

/** Generator categories the scenery of a faction needs (`registry.ts`). */
export function sceneryCategories(env: Environ): string[] {
  const map: Record<string, string> = { tree: 'tree', rock: 'rock', vegetation: 'vegetation', feature: 'terrain-feature' };
  return [...new Set(env.scenery.map((s) => map[s.gen.split('.')[0]]).filter(Boolean))];
}
