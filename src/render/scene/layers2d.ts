/**
 * Layers of the classic look (M0–M2 renderer, moved here unchanged in T26):
 * the ground as one plane textured like the game paints it, objects and heroes as upright billboards.
 */
import * as THREE from 'three';
import { TILE_PX, makeCanvas, type Sprite } from '../assets.ts';
import { paintGround } from '../ground.ts';
import { PLAYER_COLORS, type Hero, type MapObject } from '../../model/world.ts';
import { isFlatClass, isHiddenClass, OBJ } from '../../model/h3objects.ts';
import { heroClassOfType } from '../../model/heroes.ts';
import { Disposer, groundRect, nearViewpoint, type Layer, type LayerContext } from './layer.ts';

export function spriteTexture(canvas: Sprite, ctx: LayerContext, d: Disposer): THREE.Texture {
  const tex = d.add(new THREE.CanvasTexture(canvas as HTMLCanvasElement));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = ctx.opts.pixelated ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = ctx.anisotropy;
  return tex;
}

/**
 * Ground: terrain, rivers, roads and flat objects painted into one canvas texture.
 * Classic look: a flat unlit plane. 3D look: the same texture draped over the relief (`ctx.heightfield`, T31)
 * with a lit material; T32 replaces the texture with procedural terrain materials.
 */
export function groundPlaneLayer(lit: boolean): Layer {
  return async (ctx) => {
    const d = new Disposer();
    const { viewpoint: vp, world, assets } = ctx;
    const rect = groundRect(vp, ctx.opts.radius);
    const ground = await paintGround(world, rect, assets);
    const size = rect.w;
    const hf = ctx.heightfield;
    const segments = hf ? hf.n - 1 : 1;
    const geo = d.add(new THREE.PlaneGeometry(size, size, segments, segments));
    geo.rotateX(-Math.PI / 2); // rows run north → south, columns west → east, as in the heightfield
    if (hf) {
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setY(i, hf.heights[i]);
      geo.computeVertexNormals();
    }
    const map = spriteTexture(ground, ctx, d);
    const mat = d.add(lit ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshBasicMaterial({ map }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(vp.x + 0.5, 0, vp.y + 0.5);
    return { object: mesh, dispose: () => d.dispose() };
  };
}

function billboard(img: Sprite, ctx: LayerContext, d: Disposer, baseX: number, baseZ: number): THREE.Mesh {
  const w = (img as HTMLCanvasElement).width / TILE_PX;
  const h = (img as HTMLCanvasElement).height / TILE_PX;
  const geo = d.add(new THREE.PlaneGeometry(w, h));
  geo.translate(0, h / 2, 0);
  const mat = d.add(
    new THREE.MeshBasicMaterial({
      map: spriteTexture(img, ctx, d),
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(baseX, 0, baseZ);
  mesh.lookAt(ctx.cx, 0, ctx.cz); // cylindrical billboard towards the (fixed) viewer
  return mesh;
}

/**
 * Upright sprite of an object: spans columns x-w+1..x, its foot roughly in the bottom row, standing on the relief
 * (`ctx.heightAt`, 0 in the classic look). Undefined when the viewer stands inside it (e.g. a town gate).
 */
export function objectSpriteBillboard(o: MapObject, img: Sprite, ctx: LayerContext, d: Disposer): THREE.Mesh | undefined {
  const wTiles = (img as HTMLCanvasElement).width / TILE_PX;
  const baseX = o.x + 1 - wTiles / 2;
  const baseZ = o.y + 0.75;
  if (Math.hypot(baseX - ctx.cx, baseZ - ctx.cz) < 0.6) return undefined;
  const mesh = billboard(img, ctx, d, baseX, baseZ);
  mesh.position.y = ctx.heightAt(baseX, baseZ);
  return mesh;
}

async function objectBillboard(o: MapObject, ctx: LayerContext, d: Disposer): Promise<THREE.Mesh | undefined> {
  return objectSpriteBillboard(o, await ctx.assets.object(o.template), ctx, d);
}

/** Hero on horseback: sprite from the LOD, or a small drawn placeholder in the player's colour. */
export async function heroBillboard(h: Hero, ctx: LayerContext, d: Disposer): Promise<THREE.Mesh> {
  let img = h.h2Race !== undefined && ctx.world.game === 'h2' && ctx.assets.hasH2Assets
    ? ctx.assets.h2HeroSprite(h.h2Race)
    : await ctx.assets.heroSprite(h.heroClass ?? heroClassOfType(h.heroType));
  if (!img) {
    img = makeCanvas(TILE_PX * 2, TILE_PX * 2);
    const c = img.getContext('2d') as CanvasRenderingContext2D;
    c.fillStyle = '#3a2a1a';
    c.fillRect(30, 18, 4, 46);
    c.fillStyle = PLAYER_COLORS[h.owner] ?? '#ccc';
    c.fillRect(34, 18, 20, 14);
    c.fillStyle = '#d8b080';
    c.beginPath();
    c.arc(24, 30, 7, 0, Math.PI * 2);
    c.fill();
    c.fillRect(18, 38, 12, 22);
  }
  return billboard(img, ctx, d, h.x + 0.5, h.y + 0.6);
}

/** Other heroes in view (not the one standing on the viewpoint). */
export function otherHeroes(ctx: LayerContext): Hero[] {
  const vp = ctx.viewpoint;
  const R = Math.round(ctx.opts.radius);
  return ctx.world.heroes.filter((h) => h.z === vp.z && !(h.x === vp.x && h.y === vp.y) && nearViewpoint(h, vp, R, 0));
}

/**
 * Objects that stand up (not flat, not hidden) within the built area. Hero objects (34, 70) are left out: heroes are
 * drawn from `World.heroes` (`otherHeroes`), the map object would add a second figure next to each (T85).
 */
export function uprightObjects(ctx: LayerContext): MapObject[] {
  const R = Math.round(ctx.opts.radius);
  return ctx.world.objects.filter(
    (o) => !isFlatClass(o.template.objClass) && !isHiddenClass(o.template.objClass) && !isHeroObject(o.template.objClass) && nearViewpoint(o, ctx.viewpoint, R),
  );
}

const isHeroObject = (cls: number) => cls === OBJ.HERO || cls === OBJ.RANDOM_HERO;

/** Objects and other heroes as billboards (classic look). */
export const billboardLayer: Layer = async (ctx) => {
  const d = new Disposer();
  const group = new THREE.Group();
  const objs = uprightObjects(ctx);
  const meshes = await Promise.all(objs.map((o) => objectBillboard(o, ctx, d)));
  for (const m of meshes) if (m) group.add(m);
  for (const h of otherHeroes(ctx)) group.add(await heroBillboard(h, ctx, d));
  return { object: group, dispose: () => d.dispose(), stats: { objekty: objs.length } };
};
