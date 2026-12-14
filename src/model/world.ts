/**
 * Game-independent description of an adventure map, produced by the format parsers
 * (h3m map, HoMM3 savegame, later HoMM2) and consumed by the renderer.
 */

export enum Terrain {
  Dirt = 0,
  Sand = 1,
  Grass = 2,
  Snow = 3,
  Swamp = 4,
  Rough = 5,
  Subterranean = 6,
  Lava = 7,
  Water = 8,
  Rock = 9,
}

export interface Tile {
  terrain: number;
  terrainFrame: number;
  river: number; // 0 none, 1 clear, 2 icy, 3 muddy, 4 lava
  riverFrame: number;
  road: number; // 0 none, 1 dirt, 2 gravel, 3 cobblestone
  roadFrame: number;
  /** bit0/1 terrain flip H/V, bit2/3 river flip, bit4/5 road flip */
  mirror: number;
}

export interface ObjectTemplate {
  defName: string;
  /** 6 rows x 8 columns, bit set = blocked. Row 5 / column 7 is the object's anchor (bottom-right). */
  passable: Uint8Array;
  visitable: Uint8Array;
  objClass: number;
  objSubclass: number;
  /** 1 = drawn under other objects (flat things like lakes) */
  printPriority: number;
}

export interface MapObject {
  /** Anchor = bottom-right tile of the sprite, as stored in the map. */
  x: number;
  y: number;
  z: number;
  template: ObjectTemplate;
}

export interface Hero {
  name: string;
  /** Tile the hero stands on. */
  x: number;
  y: number;
  z: number;
  owner: number; // 0..7, 255 = none
  heroType?: number;
  /** Hero class 0..15 (Knight … Witch), when known (savegame). */
  heroClass?: number;
  /** Army slots (up to 7): creature id and count; empty slots are left out. */
  army?: { slot: number; creature: number; count: number }[];
}

export interface World {
  source: 'h3m' | 'h3save' | 'demo';
  name: string;
  size: number;
  levels: number;
  /** tiles[z][y * size + x] */
  tiles: Tile[][];
  objects: MapObject[];
  heroes: Hero[];
  /** Diagnostic messages from the parser (shown in the UI). */
  notes: string[];
}

export function tileAt(world: World, x: number, y: number, z: number): Tile | undefined {
  if (x < 0 || y < 0 || x >= world.size || y >= world.size) return undefined;
  return world.tiles[z]?.[y * world.size + x];
}

/** Width/height of a template in tiles, derived from the blocked/visitable masks. */
export function templateFootprint(t: ObjectTemplate): { w: number; h: number } {
  let w = 1;
  let h = 1;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 8; col++) {
      const bit = 1 << (7 - col);
      const blocked = (t.passable[row] & bit) === 0; // in h3m a 0 bit means "blocked"
      const visit = (t.visitable[row] & bit) !== 0;
      if (blocked || visit) {
        w = Math.max(w, 8 - col);
        h = Math.max(h, 6 - row);
      }
    }
  }
  return { w, h };
}

export const PLAYER_COLORS = ['#e02020', '#3060e0', '#c09060', '#30a030', '#e08020', '#9030c0', '#20a0a0', '#d070a0'];
export const PLAYER_NAMES = ['Červený', 'Modrý', 'Žlutohnědý', 'Zelený', 'Oranžový', 'Fialový', 'Tyrkysový', 'Růžový'];
