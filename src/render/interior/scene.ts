/**
 * Scene of the town interior (M8, T110): ground, walls, fountain, buildings from the slots (faction models or
 * placeholders with a name) and the stylized surroundings of the faction. A layer for `PanoramaView` (sky, lights,
 * time of day, quality and the PNG export are shared); loaded lazily on entering a town.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { InteriorSpec } from '../../model/interior.ts';
import { buildingDef, slotBuildings } from '../../model/townbuildings.ts';
import { PLAYER_COLORS } from '../../model/world.ts';
import { bakeModelOcclusion } from '../models/ao.ts';
import { GlbLibrary, interiorGlbCandidates, modelsBase, ownerTint, type GlbModel } from '../models/glb.ts';
import { MaterialLibrary } from '../models/materials.ts';
import { loadGenerators } from '../models/registry.ts';
import { createRng, mixSeed, type Rng } from '../models/rng.ts';
import type { MaterialKey, ModelCategory, ModelParts } from '../models/types.ts';
import { Disposer, type BuiltLayer, type LayerContext } from '../scene/layer.ts';
import { fitToSlot, fountainParts, groundParts, placeholderModel, wallParts } from './common.ts';
import { environOf, sceneryCategories, type Environ } from './environ.ts';
import { RING, SLOTS, facingCentre, polar, wallSpec } from './layout.ts';
import { loadFactionModels, type BuildingContext } from './models.ts';

interface Collected {
  geos: Map<string, { key: MaterialKey; tint?: string; list: THREE.BufferGeometry[] }>;
}

function collect(into: Collected, model: ModelParts, matrix: THREE.Matrix4 | undefined, tint?: string): void {
  bakeModelOcclusion(model);
  for (const p of model.parts) {
    let g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
    if (g !== p.geometry) p.geometry.dispose();
    // leaf cards keep their uv (alpha texture); the triplanar materials need none
    const keep = p.material.startsWith('leaf-card') ? ['position', 'normal', 'occlusion', 'uv'] : ['position', 'normal', 'occlusion'];
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (matrix) g = g.applyMatrix4(matrix);
    const t = p.material === 'placeholder' ? tint : undefined;
    const id = t ? `${p.material}#${t}` : p.material;
    let e = into.geos.get(id);
    if (!e) into.geos.set(id, (e = { key: p.material, tint: t, list: [] }));
    e.list.push(g);
  }
}

/** One merged mesh per material: a whole town in a few dozen draw calls. */
function meshes(c: Collected, lib: MaterialLibrary, d: Disposer, shadows: { cast: boolean; receive: boolean }): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const e of c.geos.values()) {
    const merged = mergeGeometries(e.list, false);
    for (const g of e.list) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    d.add(merged);
    const m = new THREE.Mesh(merged, lib.get(e.key, e.tint));
    m.castShadow = shadows.cast;
    m.receiveShadow = shadows.receive;
    out.push(m);
  }
  return out;
}

/** Name label above a placeholder building. */
function label(text: string, d: Disposer): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx2 = canvas.getContext('2d')!;
  const font = 'bold 30px system-ui, sans-serif';
  ctx2.font = font;
  canvas.width = Math.ceil(ctx2.measureText(text).width) + 24;
  canvas.height = 46;
  ctx2.font = font;
  ctx2.fillStyle = 'rgba(20, 16, 10, 0.72)';
  ctx2.fillRect(0, 0, canvas.width, canvas.height);
  ctx2.fillStyle = '#f3e7c4';
  ctx2.textBaseline = 'middle';
  ctx2.fillText(text, 12, canvas.height / 2);
  const tex = d.add(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = d.add(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, toneMapped: false }));
  const s = new THREE.Sprite(mat);
  const h = 0.55;
  s.scale.set((h * canvas.width) / canvas.height, h, 1);
  return s;
}

/** Scenery: a few variants of each generator, many instances (InstancedMesh per part). */
async function scenery(env: Environ, rng: Rng, lib: MaterialLibrary, d: Disposer, group: THREE.Group): Promise<number> {
  const gens = await loadGenerators(sceneryCategories(env) as ModelCategory[]);
  let total = 0;
  const VARIANTS = 3;
  for (const item of env.scenery) {
    const gen = gens.get(item.gen);
    if (!gen) continue;
    const params = { ...gen.defaults, ...item.params };
    const variants: ModelParts[] = [];
    for (let v = 0; v < VARIANTS; v++) variants.push(bakeModelOcclusion(gen.build(params, rng.fork(`${item.gen}${v}`), { detail: 'low', terrain: env.terrain })));
    const mats: THREE.Matrix4[][] = variants.map(() => []);
    const place = (n: number, from: number, to: number) => {
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, 360);
        // keep the gate view (south) open on the near ring
        if (from < RING.walls && Math.abs(a - 180) < 16) continue;
        const r = Math.sqrt(rng.range(from * from, to * to));
        const p = polar(a, r);
        const s = rng.range(item.scale[0], item.scale[1]);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(0, Math.PI * 2)), new THREE.Vector3(s, s * (item.squash ?? 1), s));
        mats[rng.int(VARIANTS)].push(m);
      }
    };
    place(item.count, item.from, item.to);
    // trees in the yard: between the outer ring and the walls
    if (item.yard) place(item.yard, RING.outer + 3.2, RING.walls - 1.2);
    variants.forEach((model, v) => {
      if (!mats[v].length) return;
      for (const p of model.parts) {
        d.add(p.geometry);
        const im = new THREE.InstancedMesh(p.geometry, lib.get(p.material), mats[v].length);
        mats[v].forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        group.add(im);
      }
      total += mats[v].length;
    });
  }
  return total;
}

/** GLB building models from the manifest (`interior.<faction>.<id>`), shared by every visit; geometry stays cached. */
let glbs: GlbLibrary | undefined;

/** The GLB model for a building in a slot, or undefined (procedural model then). */
export async function interiorGlb(faction: number, id: number, slot: { w: number; d: number; h: number }): Promise<GlbModel | undefined> {
  glbs ??= new GlbLibrary(modelsBase());
  const key = await glbs.first(interiorGlbCandidates(faction, id));
  const m = key ? await glbs.get(key, { w: slot.w, h: slot.d }, slot.h) : undefined;
  return m?.parts.length ? m : undefined;
}

/** Builds the interior around the camera at (ctx.cx, ctx.cz). */
export async function buildInterior(ctx: LayerContext, spec: InteriorSpec): Promise<BuiltLayer> {
  const d = new Disposer();
  const lib = new MaterialLibrary();
  const env = environOf(spec.faction);
  const group = new THREE.Group();
  group.position.set(ctx.cx, 0, ctx.cz);
  const rng = createRng(mixSeed(0x7a11, spec.faction));
  const models = await loadFactionModels(spec.faction);

  // ground: receives shadows only
  const ground: Collected = { geos: new Map() };
  collect(ground, groundParts(env), undefined);
  for (const m of meshes(ground, lib, d, { cast: false, receive: true })) group.add(m);

  const solid: Collected = { geos: new Map() };
  const fort = spec.buildings.includes(9) ? 3 : spec.buildings.includes(8) ? 2 : spec.buildings.includes(7) ? 1 : 0;
  collect(solid, wallParts(wallSpec(fort), env), undefined);
  collect(solid, fountainParts(env), undefined);

  const built = new Set(spec.buildings);
  const slots = slotBuildings(spec.faction, spec.buildings);
  let placeholders = 0;
  let buildings = 0;
  let glbCount = 0;
  const owner = spec.owner !== undefined ? PLAYER_COLORS[spec.owner] : undefined;
  for (const slot of SLOTS) {
    const def = slots.get(slot.key);
    if (!def || slot.key === 'walls') continue;
    const glb = await interiorGlb(spec.faction, def.id, slot);
    if (glb) {
      const p = polar(slot.angle, slot.dist);
      const matrix = new THREE.Matrix4().makeRotationY(facingCentre(slot.angle)).setPosition(p.x, 0, p.z);
      for (const part of glb.parts) {
        const mesh = new THREE.Mesh(part.geometry, part.owner && owner ? ownerTint(part.material, owner, glb.entry) : part.material);
        mesh.applyMatrix4(matrix);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      buildings++;
      glbCount++;
      continue;
    }
    const bctx: BuildingContext = { def, slot, env, detail: 'high', built };
    const model = models[def.id];
    const parts = (model ?? placeholderModel)(createRng(mixSeed(spec.faction, def.id)), bctx);
    fitToSlot(parts, slot);
    const p = polar(slot.angle, slot.dist);
    const matrix = new THREE.Matrix4().makeRotationY(facingCentre(slot.angle)).setPosition(p.x, 0, p.z);
    collect(solid, parts, matrix, env.tint);
    buildings++;
    if (!model) {
      placeholders++;
      const l = label(buildingDef(spec.faction, def.id)?.name ?? `#${def.id}`, d);
      l.position.set(p.x, slot.h * 0.75 + 0.6, p.z);
      group.add(l);
    }
  }
  for (const m of meshes(solid, lib, d, { cast: true, receive: true })) group.add(m);

  // pools outside the walls (lava, swamp water, sea)
  if (env.pools) {
    const pools: THREE.BufferGeometry[] = [];
    for (let i = 0; i < env.pools.count; i++) {
      const a = rng.range(0, 360);
      const r = rng.range(RING.walls + 6, 60);
      const p = polar(a, r);
      const s = rng.range(env.pools.size[0], env.pools.size[1]);
      pools.push(new THREE.CircleGeometry(s, 20).scale(1, rng.range(0.5, 1), 1).rotateX(-Math.PI / 2).rotateY(rng.range(0, Math.PI)).translate(p.x, 0.03, p.z));
    }
    const g = d.add(mergeGeometries(pools)!);
    for (const p of pools) p.dispose();
    const m = new THREE.Mesh(g, lib.get(env.pools.material));
    m.receiveShadow = true;
    group.add(m);
  }
  const trees = await scenery(env, rng.fork('scenery'), lib, d, group);

  return {
    object: group,
    dispose: () => {
      d.dispose();
      lib.dispose();
    },
    stats: { buildings, placeholders, glb: glbCount, scenery: trees },
  };
}
