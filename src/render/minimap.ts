/**
 * Minimap in the corner of the 360° view (T69): one pixel per tile — terrain, rivers and roads, blocked tiles darker,
 * owned objects in the player's colour. Pixel data and coordinate conversion have no DOM (tested in Node); the canvas
 * and the viewpoint overlay live in `main.ts`.
 */
import { H2_TERRAIN_COLORS, TERRAIN_COLORS } from './assets.ts';
import { OBJ } from '../model/h3objects.ts';
import { PLAYER_COLORS, templateTiles, type World } from '../model/world.ts';

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const TERRAIN_RGB = TERRAIN_COLORS.map(rgb);
const H2_TERRAIN_RGB = H2_TERRAIN_COLORS.map(rgb);
const RIVER_RGB: [number, number, number] = [70, 130, 210];
const LAVA_RIVER_RGB: [number, number, number] = [220, 90, 30];
const ROAD_RGB: [number, number, number] = [200, 175, 120];
const PLAYER_RGB = PLAYER_COLORS.map(rgb);

/** Objects shown in the owner's colour (towns, mines, dwellings, lighthouses, shipyards, garrisons). */
const OWNED = new Set<number>([OBJ.TOWN, OBJ.RANDOM_TOWN, OBJ.MINE, 17, 20, 216, 217, 218, 42, 87, 33, 219]);

/** RGBA pixels of a `world.size` × `world.size` minimap of level `z`. */
export function minimapPixels(world: World, z: number): Uint8ClampedArray {
  const n = world.size;
  const px = new Uint8ClampedArray(n * n * 4);
  const tiles = world.tiles[z] ?? [];
  const terrainRgb = world.game === 'h2' ? H2_TERRAIN_RGB : TERRAIN_RGB;
  for (let i = 0; i < n * n; i++) {
    const t = tiles[i];
    const c = t ? (t.river ? (t.river === 4 ? LAVA_RIVER_RGB : RIVER_RGB) : t.road ? ROAD_RGB : terrainRgb[t.terrain]) ?? terrainRgb[0] : [0, 0, 0];
    px.set([c[0], c[1], c[2], 255], i * 4);
  }
  const shade = (x: number, y: number, k: number) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const i = (y * n + x) * 4;
    px[i] *= k;
    px[i + 1] *= k;
    px[i + 2] *= k;
  };
  const paint = (x: number, y: number, c: [number, number, number]) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    px.set(c, (y * n + x) * 4);
  };
  for (const o of world.objects) {
    if (o.z !== z) continue;
    const owner = o.owner !== undefined && o.owner < 8 && OWNED.has(o.template.objClass) ? PLAYER_RGB[o.owner] : undefined;
    const isTown = o.template.objClass === OBJ.TOWN || o.template.objClass === OBJ.RANDOM_TOWN;
    for (const t of templateTiles(o.template)) {
      if (owner) paint(o.x + t.dx, o.y + t.dy, owner);
      else if (isTown) paint(o.x + t.dx, o.y + t.dy, [235, 235, 235]);
      else if (t.blocked) shade(o.x + t.dx, o.y + t.dy, 0.62);
    }
  }
  return px;
}

/** Tile under a point of the minimap drawn `cssSize` px wide (square), or undefined outside the map. */
export function minimapToTile(px: number, py: number, cssSize: number, worldSize: number): { x: number; y: number } | undefined {
  const x = Math.floor((px / cssSize) * worldSize);
  const y = Math.floor((py / cssSize) * worldSize);
  return x >= 0 && y >= 0 && x < worldSize && y < worldSize ? { x, y } : undefined;
}

/** Centre of a tile on the minimap in px (inverse of `minimapToTile`). */
export function tileToMinimap(x: number, y: number, cssSize: number, worldSize: number): { px: number; py: number } {
  const k = cssSize / worldSize;
  return { px: (x + 0.5) * k, py: (y + 0.5) * k };
}
