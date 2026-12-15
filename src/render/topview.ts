import { AssetProvider, TILE_PX, makeCanvas, type Sprite } from './assets.ts';
import { paintGround } from './ground.ts';
import { isFlatClass, isHiddenClass } from '../model/h3objects.ts';
import { TileIndex } from '../model/tileinfo.ts';
import { PLAYER_COLORS, type World } from '../model/world.ts';

/**
 * Top-down debug view of a whole map level (T10): the ground exactly as the 360° view paints it,
 * object sprites (or placeholders) on their anchors and optional overlays for checking anchors and masks.
 * 1 tile = TILE_PX pixels, so the canvas can be compared 1:1 with a map editor screenshot.
 */

export interface TopViewOverlays {
  objects: boolean;
  /** Blocked tiles red, entrances yellow. */
  masks: boolean;
  /** Dot on each object's anchor tile. */
  anchors: boolean;
  grid: boolean;
  heroes: boolean;
}

export const DEFAULT_OVERLAYS: TopViewOverlays = { objects: true, masks: false, anchors: false, grid: true, heroes: true };

export async function renderTopView(
  world: World,
  z: number,
  assets: AssetProvider,
  overlays: TopViewOverlays = DEFAULT_OVERLAYS,
  index = new TileIndex(world, z),
): Promise<Sprite> {
  const ground = await paintGround(world, { x0: 0, y0: 0, w: world.size, h: world.size, z }, assets);
  const canvas = makeCanvas(ground.width, ground.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground as CanvasImageSource, 0, 0);
  const T = TILE_PX;

  if (overlays.objects) {
    // back to front like the game: by anchor row, then column (flat objects are already in the ground)
    const objs = world.objects
      .filter((o) => o.z === z && !isFlatClass(o.template.objClass) && !isHiddenClass(o.template.objClass))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    for (const o of objs) {
      const img = await assets.object(o.template);
      const iw = (img as HTMLCanvasElement).width;
      const ih = (img as HTMLCanvasElement).height;
      ctx.drawImage(img as CanvasImageSource, (o.x + 1) * T - iw, (o.y + 1) * T - ih);
    }
    // hidden helpers (events, grail…) as small magenta diamonds so they can be found
    ctx.fillStyle = '#ff40ff';
    for (const o of world.objects) {
      if (o.z !== z || !isHiddenClass(o.template.objClass)) continue;
      const cx = o.x * T + T / 2;
      const cy = o.y * T + T / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 6, cy);
      ctx.lineTo(cx, cy + 6);
      ctx.lineTo(cx - 6, cy);
      ctx.fill();
    }
  }

  if (overlays.masks) {
    for (const { x, y, hits } of index.tiles()) {
      const visit = hits.some((h) => h.visitable);
      const blocked = hits.some((h) => h.blocked);
      if (!visit && !blocked) continue;
      ctx.fillStyle = visit ? 'rgba(255, 220, 0, 0.55)' : 'rgba(230, 30, 30, 0.40)';
      ctx.fillRect(x * T, y * T, T, T);
    }
  }

  if (overlays.anchors) {
    ctx.fillStyle = '#00e5ff';
    ctx.strokeStyle = '#000';
    for (const o of world.objects) {
      if (o.z !== z) continue;
      ctx.beginPath();
      ctx.arc(o.x * T + T - 5, o.y * T + T - 5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (overlays.grid) {
    ctx.lineWidth = 1;
    for (let i = 0; i <= world.size; i++) {
      const major = i % 10 === 0;
      ctx.strokeStyle = major ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.moveTo(i * T + 0.5, 0);
      ctx.lineTo(i * T + 0.5, world.size * T);
      ctx.moveTo(0, i * T + 0.5);
      ctx.lineTo(world.size * T, i * T + 0.5);
      ctx.stroke();
    }
    ctx.font = 'bold 11px sans-serif';
    ctx.textBaseline = 'top';
    for (let y = 0; y < world.size; y += 10) {
      for (let x = 0; x < world.size; x += 10) {
        const label = `${x},${y}`;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x * T + 1, y * T + 1, ctx.measureText(label).width + 4, 13);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x * T + 3, y * T + 2);
      }
    }
  }

  if (overlays.heroes) {
    for (const h of world.heroes) {
      if (h.z !== z) continue;
      ctx.fillStyle = PLAYER_COLORS[h.owner] ?? '#ccc';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x * T + T / 2, h.y * T + T / 2, T * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 12px sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000';
      ctx.strokeText(h.name, h.x * T, h.y * T - 2);
      ctx.fillStyle = '#fff';
      ctx.fillText(h.name, h.x * T, h.y * T - 2);
    }
  }
  return canvas;
}
