/**
 * The viewpoint of the 360° view as one state (T67): where the camera stands and what it belongs to (hero, town or
 * a tile picked by the user). Read by the view, the URL, grid movement (T68), the minimap (T69) and snapshots (T72).
 * No DOM, tested in Node.
 */
import { objectCategory, OBJ, type ObjectCategory } from './h3objects.ts';
import { TERRAIN_NAMES, TileIndex } from './tileinfo.ts';
import { townEntrances } from './townview.ts';
import { PLAYER_NAMES, Terrain, tileAt, type MapObject, type World } from './world.ts';

export type StationKind = 'hero' | 'town' | 'custom';

export interface Station {
  x: number;
  y: number;
  z: number;
  kind: StationKind;
  /** Index into `world.heroes` (hero) or `world.objects` (town). */
  index?: number;
}

export const FACTION_NAMES = ['Hrad', 'Bašta', 'Věž', 'Peklo', 'Nekropole', 'Kobka', 'Pevnost', 'Tvrz', 'Soutok'];

const isTown = (o: MapObject) => o.template.objClass === OBJ.TOWN || o.template.objClass === OBJ.RANDOM_TOWN;

/** Passability per level of one world, cached (the index walks every object once). */
const indexCache = new WeakMap<World, TileIndex[]>();
export function tileIndex(world: World, z: number): TileIndex {
  let list = indexCache.get(world);
  if (!list) indexCache.set(world, (list = []));
  return (list[z] ??= new TileIndex(world, z));
}

/**
 * Why the camera cannot stand on a tile, or undefined when it can. Outside the map, water, rock and tiles blocked
 * by an object are refused; visitable tiles (entrances, pickups) are allowed, as are tiles with heroes.
 */
export function blockReason(world: World, x: number, y: number, z: number): string | undefined {
  const t = tileAt(world, x, y, z);
  if (!t) return z >= world.levels ? 'mapa nemá podzemí' : 'okraj mapy';
  if (t.terrain === Terrain.Water) return 'voda';
  if (t.terrain === Terrain.Rock) return TERRAIN_NAMES[Terrain.Rock];
  for (const h of tileIndex(world, z).at(x, y)) {
    if (h.blocked && !h.visitable) return obstacleName(h.object.template.objClass);
  }
  return undefined;
}

const CATEGORY_NAMES: Partial<Record<ObjectCategory, string>> = {
  mountain: 'hory a skály',
  tree: 'stromy',
  town: 'město',
  mine: 'důl',
  dwelling: 'obydlí',
  monster: 'příšera',
  resource: 'surovina',
  artifact: 'artefakt',
  hero: 'hrdina',
  'terrain-decor': 'překážka v terénu',
  'water-decor': 'útes',
};
const CLASS_NAMES: Record<number, string> = { 126: 'jezero', 128: 'lávové jezero', 118: 'kráter', 127: 'lávový proud', 158: 'sopka', 116: 'kaktus', 148: 'duna' };

/** Czech name of an obstacle for messages ("Neprůchodné: hory a skály"). */
export function obstacleName(cls: number): string {
  return CLASS_NAMES[cls] ?? CATEGORY_NAMES[objectCategory(cls)] ?? 'budova';
}

export const isPassable = (world: World, x: number, y: number, z: number) => blockReason(world, x, y, z) === undefined;

export interface TownStation extends Station {
  kind: 'town';
  index: number;
  label: string;
  owner?: number;
}

/**
 * Order of tiles tried in front of a gate: 3 tiles south first (the town lies behind its entrance row, from closer
 * its gate tower fills the view), then nearer and to the sides.
 */
const FRONT: [number, number][] = [[0, 3], [-1, 3], [1, 3], [0, 2], [-1, 2], [1, 2], [0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]];

/**
 * One viewpoint per town: a passable tile in front of its gate (the camera then turns to the gate, T64),
 * or the gate itself when nothing in front is passable.
 */
export function townStations(world: World): TownStation[] {
  const out: TownStation[] = [];
  world.objects.forEach((o, index) => {
    if (!isTown(o)) return;
    const gate = townEntrances(o)[0] ?? { x: o.x - 2, y: o.y };
    let pos = gate;
    for (const [dx, dy] of FRONT) {
      if (isPassable(world, gate.x + dx, gate.y + dy, o.z)) {
        pos = { x: gate.x + dx, y: gate.y + dy };
        break;
      }
    }
    const faction = o.town?.faction;
    const name = faction === undefined ? 'Město' : `${FACTION_NAMES[faction] ?? 'Město'}`;
    const owner = o.owner !== undefined && o.owner < 8 ? o.owner : undefined;
    const label = `${name} [${gate.x}, ${gate.y}${o.z ? ', podzemí' : ''}]${owner === undefined ? '' : ` — ${PLAYER_NAMES[owner]}`}`;
    out.push({ x: pos.x, y: pos.y, z: o.z, kind: 'town', index, label, owner });
  });
  return out;
}

/** Station of a hero, or the map centre when the world has no heroes. */
export function heroStation(world: World, index: number): Station {
  const h = world.heroes[index];
  if (h) return { x: h.x, y: h.y, z: h.z, kind: 'hero', index };
  const c = Math.floor(world.size / 2);
  return { x: c, y: c, z: 0, kind: 'custom' };
}

/** Value of `?at=x,y,z`, or undefined when missing or malformed. */
export function parseAt(value: string | null): { x: number; y: number; z: number } | undefined {
  const at = value?.split(',').map(Number);
  if (!at || at.length < 2 || !at.every(Number.isInteger)) return undefined;
  return { x: at[0], y: at[1], z: at[2] ?? 0 };
}

export const formatAt = (s: Pick<Station, 'x' | 'y' | 'z'>) => `${s.x},${s.y},${s.z}`;
