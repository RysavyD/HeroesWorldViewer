import { AssetProvider, TILE_PX, fallbackColors, makeCanvas, type Sprite } from './assets.ts';
import { tileAt, type World } from '../model/world.ts';
import { isFlatClass, isHiddenClass } from '../model/h3objects.ts';

/** A rectangle of map tiles on one level; may reach outside the map (painted black). */
export interface TileRect {
  x0: number;
  y0: number;
  w: number;
  h: number;
  z: number;
}

/**
 * Paints terrain, rivers, roads and flat objects (lakes, magic plains…) of a map rectangle into a canvas,
 * exactly like the game draws the ground: 1 tile = TILE_PX pixels, top-left = (x0, y0).
 * Shared by the 360° view (area around the hero) and the top-down debug view (whole level).
 */
export async function paintGround(world: World, rect: TileRect, assets: AssetProvider): Promise<Sprite> {
  const { x0, y0, w, h, z } = rect;
  const canvas = makeCanvas(w * TILE_PX, h * TILE_PX);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const colors = fallbackColors(world.game);

  const drawFlipped = (img: Sprite, px: number, py: number, flipH: boolean, flipV: boolean) => {
    ctx.save();
    ctx.translate(px + (flipH ? TILE_PX : 0), py + (flipV ? TILE_PX : 0));
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img as CanvasImageSource, 0, 0);
    ctx.restore();
  };

  if (world.game === 'h2' && assets.hasH2Assets) paintH2Ground(ctx, world, rect, assets, drawFlipped);
  // terrain layer, then rivers, then roads (roads are offset half a tile down in HoMM3)
  else for (let layer = 0; layer < 3; layer++) {
    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const t = tileAt(world, x0 + tx, y0 + ty, z);
        if (!t) continue;
        const px = tx * TILE_PX;
        const py = ty * TILE_PX;
        if (layer === 0) {
          const img = await assets.terrain(t.terrain, t.terrainFrame);
          if (img) drawFlipped(img, px, py, !!(t.mirror & 1), !!(t.mirror & 2));
          else {
            ctx.fillStyle = colors.terrain[t.terrain] ?? '#f0f';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            // a bit of texture so distance is readable
            ctx.fillStyle = 'rgba(0,0,0,0.08)';
            const n = ((x0 + tx) * 73856093) ^ ((y0 + ty) * 19349663);
            ctx.fillRect(px + (n & 15), py + ((n >> 4) & 15), 6 + ((n >> 8) & 7), 4);
          }
        } else if (layer === 1 && t.river) {
          const img = await assets.river(t.river, t.riverFrame);
          if (img) drawFlipped(img, px, py, !!(t.mirror & 4), !!(t.mirror & 8));
          else {
            ctx.fillStyle = colors.river[t.river];
            ctx.fillRect(px + 10, py + 10, 12, 12);
          }
        } else if (layer === 2 && t.road) {
          const img = await assets.road(t.road, t.roadFrame);
          if (img) drawFlipped(img, px, py + TILE_PX / 2, !!(t.mirror & 16), !!(t.mirror & 32));
          else {
            ctx.fillStyle = colors.road[t.road];
            ctx.fillRect(px + 8, py + 8, 16, 16);
          }
        }
      }
    }
  }

  // flat objects (lakes, magic plains...) — anchors up to 8 tiles right / 6 below can still reach the rect
  for (const o of world.objects) {
    if (o.z !== z || !isFlatClass(o.template.objClass) || isHiddenClass(o.template.objClass)) continue;
    if (o.x < x0 || o.x > x0 + w + 8 || o.y < y0 || o.y > y0 + h + 6) continue;
    const img = await assets.object(o.template, true);
    const iw = (img as HTMLCanvasElement).width;
    const ih = (img as HTMLCanvasElement).height;
    ctx.drawImage(img as CanvasImageSource, (o.x + 1 - x0) * TILE_PX - iw, (o.y + 1 - y0) * TILE_PX - ih);
  }
  return canvas;
}

/**
 * HoMM2 ground from `HEROES2.AGG` (T101): `GROUND32.TIL` tiles, then the sprites of `World.h2Ground` (roads, streams,
 * shadows, flat details) at their offset in the tile. Sprites of the tiles one row and column outside the rect may
 * hang into it, so the loop starts there.
 */
function paintH2Ground(
  ctx: CanvasRenderingContext2D,
  world: World,
  rect: TileRect,
  assets: AssetProvider,
  drawFlipped: (img: Sprite, px: number, py: number, flipH: boolean, flipV: boolean) => void,
): void {
  const { x0, y0, w, h, z } = rect;
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const t = tileAt(world, x0 + tx, y0 + ty, z);
      const img = t && assets.h2Terrain(t.terrainFrame);
      if (img) drawFlipped(img, tx * TILE_PX, ty * TILE_PX, !!(t.mirror & 1), !!(t.mirror & 2));
    }
  }
  const ground = world.h2Ground;
  if (!ground || z !== 0) return;
  for (let ty = -1; ty < h; ty++) {
    for (let tx = -1; tx < w; tx++) {
      const x = x0 + tx;
      const y = y0 + ty;
      if (x < 0 || y < 0 || x >= world.size || y >= world.size) continue;
      for (const g of ground[y * world.size + x] ?? []) {
        const s = assets.h2Sprite(g.icn, g.frame);
        if (s) ctx.drawImage(s.img as CanvasImageSource, tx * TILE_PX + s.x, ty * TILE_PX + s.y);
      }
    }
  }
}
