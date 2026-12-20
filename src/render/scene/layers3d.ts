/**
 * Layers of the 3D look: lights and objects. Objects go through the catalogue (T28) and placement (T29):
 * pieces whose generator exists get a model, the rest a fallback (T30): the game sprite as a billboard when the LOD has it
 * and `spriteFallback` is on, otherwise a neutral placeholder over the footprint (rounded box / cone in a muted category colour).
 * Equal parts are instanced, and parts of different models with one material share a BatchedMesh (T43, `batching.ts`).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PLAYER_COLORS, tileAt, type Hero, type MapObject } from '../../model/world.ts';
import { heroClassOfType } from '../../model/heroes.ts';
import { objectCategory, type ObjectCategory } from '../../model/h3objects.ts';
import { ModelCache, modelKey, variantIndex } from '../models/cache.ts';
import { TOWN_IN_SIGHT } from '../../model/townview.ts';
import { catalogEntry, generatorCategory, isAvailable, pieceParams, type CatalogEntry, type FootprintParams } from '../models/catalog.ts';
import { MaterialLibrary } from '../models/materials.ts';
import { facing, placeObject, type Piece } from '../models/placement.ts';
import { loadGenerators } from '../models/registry.ts';
import { glbCandidates, GlbLibrary, heroGlbCandidates, isFigureKey, modelsBase, ownerTint, type GlbModel } from '../models/glb.ts';
import type { DetailLevel, ModelCategory, ModelGenerator } from '../models/types.ts';
import { buildBatchedMeshes, type InstanceBatch } from './batching.ts';
import type { Sprite } from '../assets.ts';
import { Disposer, groundRect, type Layer, type LayerContext } from './layer.ts';
import { sunColorAt, sunDirection } from './look.ts';
import { groundPlaneLayer, objectSpriteBillboard, otherHeroes, uprightObjects } from './layers2d.ts';
import { networkMaskTexture, terrainMaterial, tileMapTexture } from '../terrain/material.ts';
import { waterGeometry, waterMaterial } from '../terrain/water.ts';
import { terrainOcclusion } from '../terrain/occlusion.ts';
import { setFoliageSun, TRANSLUCENCY } from '../models/shading.ts';
import { ownerFlag } from '../models/flag.ts';
import { HORIZON_RADIUS, horizonRing } from '../terrain/horizon.ts';
import { WATER_LEVEL } from '../terrain/heightmap.ts';

/** Sun and sky light (docs/RENDER_3D.md, "Světlo"): no shadows in M3; underground only a dim warm fill. */
export const lightsLayer: Layer = async (ctx) => {
  const group = new THREE.Group();
  const rig = ctx.rig;
  group.add(new THREE.HemisphereLight(rig.hemiSky, rig.hemiGround, rig.hemi));
  setFoliageSun(new THREE.Vector3(0, 1, 0), new THREE.Color(1, 1, 1), 0);
  if (ctx.viewpoint.z !== 1 && rig.sun > 0) {
    const sun = new THREE.DirectionalLight(sunColorAt(rig, ctx.sun), rig.sun);
    // from `look.sun` (default afternoon from the south-west: shadows in the game fall to the bottom right)
    const [sx, sy, sz] = sunDirection(ctx.sun);
    // leaves let the sun through (T52)
    setFoliageSun(new THREE.Vector3(sx, sy, sz), sun.color, rig.sun * TRANSLUCENCY);
    const h = ctx.heightAt(ctx.cx, ctx.cz);
    sun.position.set(ctx.cx + sx * SHADOW_DISTANCE, h + sy * SHADOW_DISTANCE, ctx.cz + sz * SHADOW_DISTANCE);
    sun.target.position.set(ctx.cx, h, ctx.cz);
    if (ctx.shadowMapSize > 0) {
      // one orthographic shadow map over the view circle plus the shadow length of the tallest objects (T49)
      sun.castShadow = true;
      const half = shadowHalfExtent(ctx.opts.radius, ctx.sun.elevation);
      const cam = sun.shadow.camera;
      cam.left = -half;
      cam.right = half;
      cam.top = half;
      cam.bottom = -half;
      cam.near = 1;
      cam.far = SHADOW_DISTANCE * 2;
      cam.updateProjectionMatrix();
      sun.shadow.mapSize.set(ctx.shadowMapSize, ctx.shadowMapSize);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.04;
      sun.shadow.radius = 2;
    }
    group.add(sun, sun.target);
    return { object: group, dispose: () => sun.dispose() };
  }
  return { object: group, dispose: () => {} };
};

/** Distance of the sun light from the viewer (the shadow camera looks from there). */
export const SHADOW_DISTANCE = 80;
/** Tallest objects (towns, volcanoes) are ~6 units high. */
const TALLEST = 6;

/**
 * Half side of the square the shadow map covers: everything built (view radius + 4 tiles, docs/RENDER_3D.md) plus the
 * shadow of the tallest object at the sun's elevation, so objects outside the view still cast into it.
 */
export function shadowHalfExtent(radius: number, elevationDeg: number): number {
  const shadow = TALLEST / Math.tan((Math.max(elevationDeg, 10) * Math.PI) / 180);
  return Math.round(radius) + 4 + Math.min(shadow, 20);
}

/**
 * Relief with the procedural terrain material (T32): smooth transitions between terrains, roads, wet river banks.
 * With game LOD and `gameTexture` on, the game's ground texture is draped over the relief instead.
 */
export const terrainLayer: Layer = async (ctx) => {
  if (ctx.opts.gameTexture && ctx.assets.hasGameAssets) return groundPlaneLayer(true)(ctx);
  const hf = ctx.heightfield;
  if (!hf) return groundPlaneLayer(true)(ctx);
  const d = new Disposer();
  const rect = groundRect(ctx.viewpoint, ctx.opts.radius);
  const size = rect.w;
  const geo = d.add(new THREE.PlaneGeometry(size, size, hf.n - 1, hf.n - 1));
  geo.rotateX(-Math.PI / 2); // rows north → south, columns west → east, as in the heightfield
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, hf.heights[i]);
  geo.computeVertexNormals();
  // contact shadow under objects and darker valley floors, baked per vertex (T50)
  geo.setAttribute('occlusion', new THREE.BufferAttribute(terrainOcclusion(ctx.world, rect, hf), 1));
  const tiles = tileMapTexture(ctx.world, rect);
  d.add(tiles.texture);
  const mask = d.add(networkMaskTexture(ctx.world, rect));
  const mat = d.add(terrainMaterial({ tiles, mask, rect }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(rect.x0 + size / 2, 0, rect.y0 + size / 2);
  // hills cast shadows too; everything lands on the terrain (T49)
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return { object: mesh, dispose: () => d.dispose() };
};

/** Water surface over the sea, lakes in the terrain and rivers (T33), with animated ripples. */
export const waterLayer: Layer = async (ctx) => {
  const hf = ctx.heightfield;
  const rect = groundRect(ctx.viewpoint, ctx.opts.radius);
  const geo = hf ? waterGeometry(ctx.world, rect, hf) : undefined;
  if (!geo) return { object: new THREE.Group(), dispose: () => {} };
  const underground = ctx.viewpoint.z === 1;
  const sun = underground ? null : sunDirection(ctx.sun);
  const mat = waterMaterial({
    horizon: new THREE.Color(ctx.rig.horizon),
    zenith: new THREE.Color(ctx.rig.zenith),
    sun: sun ? new THREE.Vector3(...sun).normalize() : null,
    sunColor: sunColorAt(ctx.rig, ctx.sun),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; // shadows of trees and buildings on the water (T55)
  mesh.renderOrder = 1; // after the opaque terrain
  return {
    object: mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
    update: (t) => {
      mat.uniforms.time.value = t;
    },
  };
};

/**
 * Horizon beyond the built area (T54): low-detail terrain ring out to `HORIZON_RADIUS` and an open sea plane under it,
 * both seen through the far fog stage (`atmosphereFog`). Surface only; underground the cave closes the view.
 */
export const horizonLayer: Layer = async (ctx) => {
  const group = new THREE.Group();
  if (!ctx.heightfield || ctx.viewpoint.z !== 0) return { object: group, dispose: () => {} };
  const d = new Disposer();
  const inner = Math.round(ctx.opts.radius) + 0.2;
  const ring = horizonRing(ctx.world, ctx.viewpoint.z, ctx.cx, ctx.cz, inner, ctx.heightAt);
  const geo = d.add(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(ring.positions, 3));
  const lin = new Float32Array(ring.colors.length);
  const c = new THREE.Color();
  for (let i = 0; i < lin.length; i += 3) {
    c.setRGB(ring.colors[i], ring.colors[i + 1], ring.colors[i + 2], THREE.SRGBColorSpace);
    lin.set([c.r, c.g, c.b], i);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(lin, 3));
  geo.setIndex(new THREE.BufferAttribute(ring.index, 1));
  geo.computeVertexNormals();
  const mat = d.add(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  const land = new THREE.Mesh(geo, mat);
  land.name = 'horizon-land';
  group.add(land);
  // open sea to the horizon, just under the detailed water so they never fight
  const seaGeo = d.add(new THREE.RingGeometry(inner, HORIZON_RADIUS, 128, 6));
  seaGeo.rotateX(-Math.PI / 2);
  seaGeo.translate(ctx.cx, WATER_LEVEL - 0.02, ctx.cz);
  const n = seaGeo.getAttribute('position').count;
  const sea = new THREE.Color('#1f5a7a').convertSRGBToLinear();
  seaGeo.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(n).fill(3), 1));
  seaGeo.setAttribute('waterColor', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [sea.r, sea.g, sea.b][i % 3]), 3));
  seaGeo.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
  seaGeo.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const sun = sunDirection(ctx.sun);
  const seaMat = d.add(
    waterMaterial({
      horizon: new THREE.Color(ctx.rig.horizon),
      zenith: new THREE.Color(ctx.rig.zenith),
      sun: new THREE.Vector3(...sun).normalize(),
      sunColor: sunColorAt(ctx.rig, ctx.sun),
    }),
  );
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.name = 'horizon-sea';
  seaMesh.renderOrder = 1;
  group.add(seaMesh);
  return {
    object: group,
    dispose: () => d.dispose(),
    update: (t) => {
      seaMat.uniforms.time.value = t;
    },
  };
};

/** Brightness of unlit sprite billboards underground (T56). */
export const UNDERGROUND_SPRITE = 0.35;

/** Detail level by distance from the viewer (docs/RENDER_3D.md). */
export const HIGH_DETAIL_DISTANCE = 10;
/** Towns stay in high detail as far as "turn to the town" reaches (T64). */
export const TOWN_HIGH_DETAIL_DISTANCE = TOWN_IN_SIGHT;

type Shape = 'box' | 'cone' | 'pyramid';

/**
 * Placeholder look per object category (T30): muted colours so a missing model is visible but does not shout;
 * the hue still tells what is missing. Cones for things with a crown or a body, rounded boxes for the rest.
 */
export const PLACEHOLDER: Readonly<Record<ObjectCategory, { color: string; shape: Shape }>> = {
  tree: { color: '#5d7a4e', shape: 'cone' },
  mountain: { color: '#8a857c', shape: 'pyramid' },
  'terrain-decor': { color: '#848a6c', shape: 'box' },
  'water-decor': { color: '#68848c', shape: 'box' },
  resource: { color: '#b89c62', shape: 'box' },
  artifact: { color: '#a882a8', shape: 'box' },
  mine: { color: '#82705c', shape: 'box' },
  dwelling: { color: '#98806c', shape: 'box' },
  town: { color: '#b0a690', shape: 'box' },
  hero: { color: '#a07a6a', shape: 'cone' },
  monster: { color: '#a06a62', shape: 'cone' },
  visitable: { color: '#7088a8', shape: 'box' },
  hidden: { color: '#9a9a9a', shape: 'box' },
  other: { color: '#9a9a9a', shape: 'box' },
};
const NEUTRAL_FLAG = '#e8e8e8';

// Shared across views: geometry and materials are reused when the viewpoint changes (bounded by variants).
const models = new ModelCache();
const materials = new MaterialLibrary();
const unitShapes = new Map<Shape, THREE.BufferGeometry>();

function unitGeometry(shape: Shape): THREE.BufferGeometry {
  let g = unitShapes.get(shape);
  if (!g) {
    g =
      shape === 'box' ? new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
      : shape === 'cone' ? new THREE.ConeGeometry(0.5, 1, 8)
      : new THREE.ConeGeometry(0.62, 1, 4).rotateY(Math.PI / 4);
    g.translate(0, 0.5, 0); // base on the ground
    unitShapes.set(shape, g);
  }
  return g;
}

type Batch = InstanceBatch;

/** Instance matrix of a piece; placeholders stretch a unit shape to the piece's footprint and height. */
function pieceMatrix(p: Piece, stretch: boolean): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation);
  const s = stretch ? new THREE.Vector3(p.w * p.scale, p.height * p.scale, p.d * p.scale) : new THREE.Vector3(p.scale, p.scale, p.scale);
  return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, s);
}

interface Placed {
  o: MapObject;
  entry: CatalogEntry;
  pieces: Piece[];
}

/** Hero class: from the save, or from the hero type on a map (HotA classes 18–23 keep the might/magic parity, T87). */
const classOf = (h: Hero): number | undefined => h.heroClass ?? heroClassOfType(h.heroType);

/** GLB creature models (T41), shared by all scenes; without a manifest everything stays procedural. */
const glbs = new GlbLibrary(modelsBase());
/** Every upright object: model where the catalogue has an existing generator, otherwise a placeholder. */
export const objectLayer: Layer = async (ctx: LayerContext) => {
  const d = new Disposer();
  const group = new THREE.Group();
  const viewer = { x: ctx.cx, z: ctx.cz };
  const objs = uprightObjects(ctx);
  const placed: Placed[] = objs.map((o) => {
    const entry = catalogEntry(o.template.objClass, o.template.objSubclass);
    return { o, entry, pieces: placeObject(o, entry, { viewer, clearance: 0.6, heightAt: ctx.heightAt }) };
  });

  const heroes = otherHeroes(ctx);
  const categories = placed.map((p) => generatorCategory(p.entry.generator)).filter((c): c is ModelCategory => !!c);
  if (heroes.length) categories.push('creature');
  const gens = await loadGenerators(categories);
  // GLB models where the manifest has them (loaded once, then cached); HoMM2 keys first in a HoMM2 world (T100)
  const h2 = ctx.world.game === 'h2';
  const objectGlb = new Map<MapObject, GlbModel>();
  const heroGlb = new Map<Hero, GlbModel>();
  await Promise.all([
    ...placed.map(async ({ o, entry, pieces }) => {
      const key = await glbs.first(glbCandidates(o, h2));
      if (!key || !pieces.length) return;
      const p = pieces[0];
      const m = isFigureKey(key) ? await glbs.get(key) : await glbs.get(key, { w: p.w, h: p.d }, entry.height);
      if (m?.parts.length) objectGlb.set(o, m);
    }),
    ...heroes.map(async (h) => {
      const key = await glbs.first(heroGlbCandidates(h, classOf(h)));
      const m = key ? await glbs.get(key) : undefined;
      if (m?.parts.length) heroGlb.set(h, m);
    }),
  ]);
  const addGlb = (g: GlbModel, m: THREE.Matrix4, owner: number | undefined) => {
    const colour = owner !== undefined && owner !== 255 ? (PLAYER_COLORS[owner] ?? NEUTRAL_FLAG) : undefined;
    g.parts.forEach((part, i) => {
      const tint = part.owner && colour ? colour : undefined;
      add(`glb|${g.key}|${i}|${tint ?? ''}`, part.geometry, tint ? ownerTint(part.material, tint, g.entry) : part.material, m);
    });
  };

  const batches = new Map<string, Batch>();
  const add = (key: string, geometry: THREE.BufferGeometry, material: THREE.Material, m: THREE.Matrix4) => {
    let b = batches.get(key);
    if (!b) batches.set(key, (b = { geometry, material, matrices: [] }));
    b.matrices.push(m);
  };
  // sprites from the game LOD for objects without a model (T30), when the user wants them and the DEF exists
  const useSprites = !!ctx.opts.spriteFallback && ctx.assets.hasGameAssets;
  const sprites = new Map<MapObject, Sprite>();
  if (useSprites) {
    await Promise.all(placed.map(async ({ o, entry }) => {
      if (isAvailable(entry.generator)) return;
      const img = await ctx.assets.gameObjectSprite(o.template);
      if (img) sprites.set(o, img);
    }));
  }
  let modelled = 0;
  let placeholders = 0;
  let billboards = 0;
  // stand-alone owner flags (T57) for owned objects that show no flag of their own
  let flagModel: ReturnType<typeof ownerFlag> | undefined;
  let flags = 0;
  const addOwnerFlag = (o: MapObject) => {
    if (o.owner === undefined || !(o.owner in PLAYER_COLORS)) return;
    if (!flagModel) {
      flagModel = ownerFlag();
      for (const part of flagModel.parts) d.add(part.geometry);
    }
    // back right corner of the anchor tile, the cloth towards the east
    const x = o.x + 0.8, z = o.y + 0.2;
    const m = new THREE.Matrix4().makeTranslation(x, ctx.heightAt(x, z), z);
    const tint = PLAYER_COLORS[o.owner];
    flagModel.parts.forEach((part, i) => add(`owner-flag|${i}|${part.material === 'flag' ? tint : ''}`, part.geometry, materials.get(part.material, part.material === 'flag' ? tint : undefined), m));
    flags++;
  };
  for (const { o, entry, pieces } of placed) {
    const sprite = sprites.get(o);
    let flagged = false;
    if (sprite) {
      const mesh = objectSpriteBillboard(o, sprite, ctx, d);
      // unlit sprites would glow in the dark cave: dim them to the cave light (T56)
      if (mesh && ctx.viewpoint.z === 1) (mesh.material as THREE.MeshBasicMaterial).color.setScalar(UNDERGROUND_SPRITE);
      if (mesh) group.add(mesh);
      billboards++;
      addOwnerFlag(o);
      continue;
    }
    const gen: ModelGenerator<FootprintParams> | undefined = isAvailable(entry.generator) ? gens.get(entry.generator) : undefined;
    const glb = objectGlb.get(o);
    for (const p of pieces) {
      if (glb) {
        addGlb(glb, pieceMatrix(p, false), o.owner);
        modelled++;
      } else if (gen) {
        const near = ctx.highDetail ?? HIGH_DETAIL_DISTANCE;
        const detail: DetailLevel = Math.hypot(p.x - ctx.cx, p.z - ctx.cz) <= (entry.townParam ? Math.max(near, TOWN_HIGH_DETAIL_DISTANCE) : near) ? 'high' : 'low';
        const params = pieceParams(entry, p, o.template.objSubclass, o.town);
        // terrain under the piece picks variants (snowy pines, sandstone rocks…)
        const mctx = { detail, terrain: tileAt(ctx.world, Math.floor(p.x), Math.floor(p.z), o.z)?.terrain };
        const v = variantIndex(p.variant);
        const model = models.get(gen, params, v, mctx);
        const base = modelKey(gen, params, v, mctx); // same shape → same InstancedMesh
        const m = pieceMatrix(p, false);
        if (model.parts.some((part) => part.material === 'flag')) flagged = true;
        model.parts.forEach((part, i) => {
          // flags fly the owner's colour (T19 data); unowned ones stay white
          const tint = part.material === 'flag' ? (PLAYER_COLORS[o.owner ?? 255] ?? NEUTRAL_FLAG) : undefined;
          add(`${base}|${i}|${tint ?? ''}`, part.geometry, materials.get(part.material, tint), m);
        });
        modelled++;
      } else {
        const cfg = PLACEHOLDER[objectCategory(o.template.objClass)];
        add(`placeholder|${cfg.shape}|${cfg.color}`, unitGeometry(cfg.shape), materials.get('placeholder', cfg.color), pieceMatrix(p, true));
        placeholders++;
      }
    }
    if (!flagged && !glb) addOwnerFlag(o);
  }
  // other heroes on horseback (T41): the owner's colour on cloak, saddle cloth and banner; side view to the viewer
  const heroGen: ModelGenerator<FootprintParams & { magic: number }> | undefined = gens.get('creature.hero');
  for (const h of heroes) {
    const x = h.x + 0.5, z = h.y + 0.5;
    const rot = facing(ctx.cx - x, ctx.cz - z) + Math.PI / 2;
    const glb = heroGlb.get(h);
    if (glb) {
      const gm = new THREE.Matrix4().compose(new THREE.Vector3(x, ctx.heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, 1, 1));
      addGlb(glb, gm, h.owner);
      continue;
    }
    if (!heroGen) continue;
    const detail: DetailLevel = Math.hypot(x - ctx.cx, z - ctx.cz) <= (ctx.highDetail ?? HIGH_DETAIL_DISTANCE) ? 'high' : 'low';
    const params = { ...heroGen.defaults, magic: (classOf(h) ?? 0) % 2 };
    const v = variantIndex((h.heroType ?? 0) * 7 + h.x * 31 + h.y);
    const mctx = { detail };
    const model = models.get(heroGen, params, v, mctx);
    const base = modelKey(heroGen, params, v, mctx);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, ctx.heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, 1, 1));
    const colour = PLAYER_COLORS[h.owner] ?? NEUTRAL_FLAG;
    model.parts.forEach((part, i) => {
      const tint = part.material === 'flag' ? colour : undefined;
      add(`${base}|${i}|${tint ?? ''}`, part.geometry, materials.get(part.material, tint), m);
    });
  }
  // one multi-draw per material instead of one draw per (model, part) — T43
  for (const mesh of buildBatchedMeshes(batches.values())) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(d.add(mesh));
  }

  return { object: group, dispose: () => d.dispose(), stats: { objekty: objs.length, modely: modelled, placeholdery: placeholders, billboardy: billboards, vlajky: flags } };
};
