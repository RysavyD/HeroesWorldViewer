/**
 * Model gallery (T35, `/gallery`): every generator × variants, a detail view with seed/parameters/terrain,
 * the material set, and a side-by-side comparison with the game sprite from the user's own LOD files.
 * A human approves models here; the verdict is written to docs/ASSETS.md (read-only for this page).
 */
import { TERRAIN_NAMES } from '../model/tileinfo.ts';
import { PARAM_CHOICES } from './choices.ts';
import { FACTIONS } from '../render/models/towns.ts';
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import assetsMd from '../../docs/ASSETS.md?raw';
import { LodArchive, LodLibrary } from '../formats/lod.ts';
import { AggArchive, AggLibrary } from '../formats/agg.ts';
import { AssetProvider, TERRAIN_COLORS } from '../render/assets.ts';
import { AVAILABLE_GENERATORS } from '../render/models/catalog.ts';
import { DEFAULT_VARIANTS } from '../render/models/cache.ts';
import { MATERIAL_KEYS, MaterialLibrary } from '../render/models/materials.ts';
import { loadGenerators } from '../render/models/registry.ts';
import { createRng, hashString, mixSeed } from '../render/models/rng.ts';
import { triangleCount, type DetailLevel, type ModelContext, type ModelGenerator, type ModelParts } from '../render/models/types.ts';
import { SKY } from '../render/scene/layer.ts';
import { skyMaterial } from '../render/scene/sky.ts';
import { bakeModelOcclusion } from '../render/models/ao.ts';
import { buildHeightfield } from '../render/terrain/heightmap.ts';
import { networkMaskTexture, terrainMaterial, tileMapTexture } from '../render/terrain/material.ts';
import { terrainOcclusion } from '../render/terrain/occlusion.ts';
import { Terrain, blockMasks, type MapObject, type Tile, type World } from '../model/world.ts';
import { ANIM, setFoliageSun, TRANSLUCENCY } from '../render/models/shading.ts';
import { TONE_MAPPINGS, lookFromParams, rigFor, sunColorAt, sunDirection } from '../render/scene/look.ts';
import { parseAssetStatus } from './status.ts';
import { FACTION_NAMES } from '../model/viewpoint.ts';
import { defaultBuildings, factionBuildings, fullBuildings, minimalBuildings, normalizeBuildings, type BuildingDef } from '../model/townbuildings.ts';
import { PanoramaView } from '../render/scene/view.ts';
import { DEFAULT_VIEW } from '../render/scene/layer.ts';
import { AFTERNOON, withTime } from '../render/scene/look.ts';
import { INTERIOR_EYE, INTERIOR_RADIUS, slotOf } from '../render/interior/layout.ts';
import { environOf } from '../render/interior/environ.ts';
import { loadFactionModels } from '../render/interior/models.ts';
import { fitToSlot, placeholderModel } from '../render/interior/common.ts';
import { interiorGlb } from '../render/interior/scene.ts';
import { creatureKey, GlbLibrary, modelsBase, ownerTint, type GlbModel } from '../render/models/glb.ts';

type Mode = 'grid' | 'detail' | 'materials' | 'terrains' | 'towns' | 'interior';
type AnyGenerator = ModelGenerator<Record<string, number>>;

/** Reference DEFs from the game per generator (most frequent templates on the reference maps). */
const REFERENCE_DEFS: Record<string, string[]> = {
  'rock.boulder': ['AvLRG01', 'AvLRD01', 'AVLrk1w0'],
  'rock.outcrop': ['AvLRG01', 'AvLRD01', 'AvLRD02', 'AVLrk1w0', 'AvLRG11', 'AVLr11r0', 'AVLoc2d0', 'AVLoc3d0'],
  'rock.mountain': ['AVLmtgr1', 'AVLmtds4', 'AVLmtgn1', 'AVLmtds1'],
  'tree.broadleaf': ['AVLAUTR4', 'AVLAUTR3', 'AVLSPTR0', 'AVLSPTR5', 'AVLroug0'],
  'tree.conifer': ['AVLSNTR1', 'AVLSNTR2', 'AVLPNTR0', 'AVLPNTR5'],
  'tree.swamp': [],
  'vegetation.shrub': ['AVLsh2r0', 'AVLs2sn0', 'AVLs08s0'],
  'vegetation.dead': ['AVLdead4', 'AVLdead1', 'AVLddsn5'],
  'vegetation.stump': ['AVLp2sn0', 'AVLp1sn0'],
  'vegetation.flowers': ['AVLfl2d0', 'AVLf08g0'],
  'vegetation.mushrooms': ['AVLms120', 'AVLms100', 'AVLms080'],
  'vegetation.mandrake': ['AVLman30', 'AVLman20'],
  'vegetation.mound': ['AVLmd2d0', 'AVLmd1g0'],
  'vegetation.log': ['AvLdlog'],
  'resource.pile': ['AVTwood0', 'AVTmerc0', 'AVTore0', 'AVTsulf0', 'AVTcrys0', 'AVTgems0', 'AVTgold0'],
  'resource.chest': ['AVTchst0'],
  'resource.flotsam': ['AVAflot0'],
  'resource.campfire': ['adcfra', 'AVXcfsn0'],
  'building.mine': ['AVMgorf0', 'AVMsawd0', 'AVMalch0', 'AVMordr0', 'AVMcrdr0', 'AVMgems0', 'AVMsulf0'],
  'building.dwelling': ['AVGgobl0', 'AVGorcg0', 'AVGfire0'],
  // towns by faction (T63): fort, castle (x) and capitol (z) sprites
  'building.town': ['AVCcast0', 'AVCcasx0', 'AVCcasz0', 'AVCramp0', 'AVCramx0', 'AVCtowr0', 'AVCinft0', 'AvCinfx0', 'AVCnecr0', 'AVCnecx0', 'AVCdung0', 'AVCdunx0', 'AVCstro0', 'AVCstrx0', 'AVCftrt0', 'Avcftrx0', 'AVCrand0'],
  'creature.hero': ['AH00_', 'AH01_'],
  'feature.crater': ['AVLct1l0', 'avlc10l0', 'AVLctds0'],
  'feature.lava-flow': ['AVLlav30', 'AVLlav20'],
  'feature.volcano': ['AVLvol10', 'AVLvol20'],
  'feature.reef': ['AVLref10', 'AVLref20'],
  'feature.kelp': ['AVLklp10', 'AVLklp20'],
  'feature.cactus': ['AVLca010', 'AVLca040', 'AVLca1r0'],
  'feature.dune': ['AVLdun30', 'AVLdun10'],
  'visitable.artifact': ['AVA0001', 'AVArand'],
  'visitable.obelisk': ['AvXOblB', 'AvXOblG'],
  'visitable.learning-stone': ['AVSgzbo0'],
  'visitable.well': ['AVXwelg0', 'AVXwlsn0'],
  'visitable.idol': ['AVSidol0'],
  'visitable.star-axis': ['AVSaxis0'],
  'visitable.shrine': ['AVXl1sh0', 'AVXl2sh0', 'AVXl3sh0'],
  'visitable.fountain': ['AVSfntn0'],
  'visitable.sign': ['AVXsndg0', 'AVXsnsw0'],
  'visitable.corpse': ['AVXskds0'],
  'visitable.rally-flag': ['AVXrlly0'],
  'visitable.skull': ['AVLskul0'],
  'visitable.tree-of-knowledge': ['AVXtrek0'],
  'visitable.camp': ['AVGrefg0'],
  'landmark.bank': ['AVXbnk10', 'AVXbnk20', 'AVXbnk30', 'AVXbnk40', 'AVXbnk50', 'AVXbnk60', 'AVXbnk70', 'AVXgyds0', 'AVSutop0'],
  'landmark.windmill': ['AVMwndd0', 'AVMwmsn0'],
  'landmark.water-wheel': ['AVMwwhl0', 'AVMwwsn0'],
  'landmark.witch-hut': ['AVSwtch0'],
  'landmark.scholar': ['AVXschl0'],
  'landmark.survivor': ['AVAsurv0'],
  'landmark.merc-camp': ['AVSmerc0'],
  'landmark.key-tent': ['AVXkey00'],
  'landmark.faerie-ring': ['AVSring0'],
  'landmark.tomb': ['AVXtomb0'],
  'landmark.gazebo': ['OBJNMULT.ICN'],
  'landmark.graveyard': ['OBJNMUL2.ICN'],
  'landmark.witch-doctor': ['OBJNMULT.ICN'],
  'landmark.standing-stones': ['OBJNMULT.ICN'],
  'landmark.sphinx': ['OBJNDSRT.ICN'],
  'landmark.manor': ['OBJNSWMP.ICN'],
  'landmark.oracle': ['OBJNGRA2.ICN'],
  'landmark.daemon-cave': ['OBJNLAVA.ICN', 'OBJNDSRT.ICN'],
  'landmark.alchemist-tower': ['X_LOC1.ICN'],
  'landmark.stables': ['X_LOC2.ICN'],
  'landmark.sea-rock': ['X_LOC2.ICN'],
  'landmark.magi-eye': ['X_LOC3.ICN'],
  'landmark.sub-gate': ['AvTCave'],
  'landmark.monolith': ['AVXmn1b0', 'AVXmx1b0', 'AVXmn2g0'],
  'landmark.garrison': ['AVCgar10', 'AVCvgr'],
  'landmark.tower': ['AvSMarl', 'AVXlths0', 'AVSschm0'],
  'landmark.observatory': ['AvXRedW'],
  'landmark.school': ['AVSwar20', 'AVGsieg0'],
  'landmark.temple': ['AVStmpl0'],
  'landmark.shipwreck': ['AVAwrek0', 'AVAdlic0'],
  'landmark.shipyard': ['AVXshyd0'],
  'creature.monster': ['AvWPike', 'AvWGrif', 'AVWdrag0', 'AVWcent0', 'AVWbkni0', 'AvWHydr', 'AVWelme0'],
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('canvas');
const overlay = $('overlay');
const seedInput = $<HTMLInputElement>('seed');
const detailSelect = $<HTMLSelectElement>('detail');
const terrainSelect = $<HTMLSelectElement>('terrain');
const defName = $<HTMLInputElement>('defName');
const defFrame = $<HTMLInputElement>('defFrame');

const statuses = parseAssetStatus(assetsMd);
/** GLB creature models (T41) shown next to the procedural one; `&models=/local/models/` for untracked files. */
const glbs = new GlbLibrary(modelsBase());

/** Manifest key for the current generator and parameters (heroes by class, monsters by creature id). */
function glbKeyFor(id: string, p: Record<string, number>): string | undefined {
  if (id === 'creature.hero') return p.magic === 1 ? 'hero.magic' : 'hero.might';
  if (id === 'creature.monster' && p.creature >= 0) return creatureKey(p.creature);
  return undefined;
}

/** The GLB as a group; owner-coloured parts in red for the preview. */
function glbGroup(g: GlbModel): Group {
  const group = new Group();
  for (const part of g.parts) {
    group.add(new Mesh(part.geometry, part.owner ? ownerTint(part.material, '#d03030', g.entry) : part.material));
  }
  return group;
}
const statusIcon = (id: string) => statuses.get(id)?.label.split(' ')[0] ?? '—';

// ---------- three.js setup ----------

const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
// same tone mapping and exposure as the 3D scene (T47), `?tone=` / `?exposure=` for comparison
const look = lookFromParams(new URLSearchParams(location.search));
renderer.toneMapping = TONE_MAPPINGS[look.toneMapping];
renderer.toneMappingExposure = look.exposure;
const scene = new Scene();
scene.background = new Color(SKY.surface.horizon);
const camera = new PerspectiveCamera(45, 1, 0.05, 200);
camera.position.set(3, 2.5, 4);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.set(0, 0.4, 0);

// the same light as the 3D scene (T48): hemisphere fill, sun from `look.sun` and the sky as an environment map
const rig = rigFor(look, false);
scene.add(new HemisphereLight(rig.hemiSky, rig.hemiGround, rig.hemi));
const sun = new DirectionalLight(sunColorAt(rig, look.sun), rig.sun);
const [sx, sy, sz] = sunDirection(look.sun);
const sunDir = new Vector3(sx, sy, sz);
sun.position.set(sx * 20, sy * 20, sz * 20);
scene.add(sun, sun.target);
setFoliageSun(sunDir, sun.color, rig.sun * TRANSLUCENCY);
if (look.shadowMapSize > 0) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
}
if (rig.env > 0) {
  const envScene = new Scene();
  const skyMat = skyMaterial({
    horizon: new Color(rig.horizon),
    zenith: new Color(rig.zenith),
    sunDir: new Vector3(sx, sy, sz),
    sunColor: sunColorAt(rig, look.sun),
    clouds: rig.clouds,
  });
  envScene.add(new Mesh(new SphereGeometry(1000, 48, 24), skyMat));
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 1, 1500, { size: 128 }).texture;
  scene.environmentIntensity = rig.env;
  pmrem.dispose();
}

const materials = new MaterialLibrary();
let content = new Group();
scene.add(content);
const labels: { el: HTMLElement; at: Vector3 }[] = [];

function resize(): void {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement!;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement!);

/** Shadows as in the scene (T49): new content casts and receives, the sun's shadow camera fits around it. */
function prepareShadows(): void {
  if (content.userData.shadows) return;
  content.userData.shadows = true;
  content.traverse((o) => {
    if ((o as Mesh).isMesh && !((o as Mesh).material as MeshBasicMaterial).isMeshBasicMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const box = new Box3().setFromObject(content);
  if (box.isEmpty()) return;
  const c = box.getCenter(new Vector3());
  const r = Math.max(box.getSize(new Vector3()).length() / 2, 1);
  sun.position.copy(c).addScaledVector(sunDir, r * 3);
  sun.target.position.copy(c);
  sun.target.updateMatrixWorld();
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -r;
  cam.right = cam.top = r;
  cam.near = 0.1;
  cam.far = r * 6;
  cam.updateProjectionMatrix();
}

function frameLoop(): void {
  controls.update();
  ANIM.hwvTime.value = performance.now() / 1000; // wind, flags, fire (T58)
  prepareShadows();
  renderer.render(scene, camera);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const v = new Vector3();
  for (const l of labels) {
    v.copy(l.at).project(camera);
    const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    l.el.hidden = !visible;
    if (visible) {
      l.el.style.left = `${((v.x + 1) / 2) * w}px`;
      l.el.style.top = `${((1 - v.y) / 2) * h}px`;
    }
  }
  requestAnimationFrame(frameLoop);
}

/** Removes the previous scene content; geometries were built for the gallery only, materials are shared. */
/** GPU resources of the terrain view (textures) freed with the content. */
let extras: { dispose(): void }[] = [];

function clearContent(): void {
  for (const e of extras) e.dispose();
  extras = [];
  content.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) {
      (m.geometry as BufferGeometry).dispose();
      const mat = m.material as MeshBasicMaterial;
      if (mat.userData.own) {
        mat.map?.dispose();
        mat.dispose();
      }
    }
  });
  scene.remove(content);
  content = new Group();
  scene.add(content);
  overlay.replaceChildren();
  labels.length = 0;
}

function addLabel(text: string, at: Vector3): void {
  const el = document.createElement('div');
  el.className = 'label';
  el.textContent = text;
  overlay.append(el);
  labels.push({ el, at });
}

function frameObject(obj: Object3D, distance = 1, dir = new Vector3(0.55, 0.45, 0.7)): void {
  const box = new Box3().setFromObject(obj);
  const center = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3()).length();
  controls.target.copy(center);
  // Fit the bounding sphere into the narrower of the two field-of-view angles.
  const fitV = Math.max(size, 1.5) / 2 / Math.tan((camera.fov * Math.PI) / 360);
  const fit = fitV / Math.min(1, camera.aspect);
  camera.position.copy(center).addScaledVector(dir.clone().normalize(), fit * distance);
}

/** Ground plate with a 1-tile grid (scale reference), coloured like the chosen terrain. */
function groundPlate(w: number, h: number, terrain: number): Group {
  const g = new Group();
  const color = TERRAIN_COLORS[terrain] ?? '#3f8a2e';
  const plate = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ color, roughness: 1 }));
  plate.material.userData.own = true;
  plate.rotation.x = -Math.PI / 2;
  g.add(plate);
  const line = new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25 });
  line.userData.own = true;
  for (let x = -w / 2; x <= w / 2 + 1e-6; x++) {
    const m = new Mesh(new PlaneGeometry(0.015, h), line);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.002, 0);
    g.add(m);
  }
  for (let z = -h / 2; z <= h / 2 + 1e-6; z++) {
    const m = new Mesh(new PlaneGeometry(w, 0.015), line);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.002, z);
    g.add(m);
  }
  return g;
}

function modelGroup(model: ModelParts): Group {
  const g = new Group();
  for (const p of model.parts) g.add(new Mesh(p.geometry, materials.get(p.material)));
  return g;
}

// ---------- state ----------

let mode: Mode = 'grid';
let generators: AnyGenerator[] = [];
let current: AnyGenerator | undefined;
let params: Record<string, number> = {};
let assets = new AssetProvider();
const lod = new LodLibrary();
/** HoMM2 graphics (T102): an `.ICN` name in the DEF field shows that HoMM2 sprite. */
const agg = new AggLibrary();

function build(gen: AnyGenerator, p: Record<string, number>, seed: number, ctx: ModelContext): { model: ModelParts; ms: number } {
  const t0 = performance.now();
  // Same seeding as ModelCache, so seeds 0–7 are exactly the in-game variants.
  const model = bakeModelOcclusion(gen.build(p, createRng(mixSeed(hashString(gen.id), seed)), ctx));
  return { model, ms: performance.now() - t0 };
}

function context(): ModelContext {
  return { detail: detailSelect.value as DetailLevel, terrain: +terrainSelect.value };
}

// ---------- views ----------

function showGrid(): void {
  clearContent();
  const spacing = 2.2;
  let rowZ = 0;
  generators.forEach((gen) => {
    const m = gen.meta(gen.defaults);
    const step = Math.max(spacing, Math.max(m.footprint.w, m.footprint.h) + 1);
    const z = rowZ + m.footprint.h / 2;
    rowZ += m.footprint.h + 1.4;
    for (let v = 0; v < DEFAULT_VARIANTS; v++) {
      const { model } = build(gen, gen.defaults, v, context());
      const g = modelGroup(model);
      g.position.set(v * step, 0, z);
      content.add(g);
      const plate = groundPlate(m.footprint.w, m.footprint.h, +terrainSelect.value);
      plate.position.copy(g.position);
      content.add(plate);
      g.userData.gen = gen.id;
    }
    addLabel(`${statusIcon(gen.id)} ${gen.id}`, new Vector3(((DEFAULT_VARIANTS - 1) * step) / 2, 0, z + m.footprint.h / 2 + 0.3));
  });
  if (!generators.length) addLabel('Zatím žádné generátory.', new Vector3());
  frameObject(content, 0.9, new Vector3(0, 0.8, 1));
}

let detailToken = 0;

/** Rebuilds the detail view; `reframe` moves the camera to the model (and sprite), otherwise the orbit stays. */
async function showDetail(reframe = false): Promise<void> {
  const token = ++detailToken;
  clearContent();
  const gen = current;
  if (!gen) return;
  const seed = Math.trunc(+seedInput.value || 0);
  const m = gen.meta(params);
  const { model, ms } = build(gen, params, seed, context());
  const g = modelGroup(model);
  content.add(g);
  const margin = 1;
  content.add(groundPlate(Math.ceil(m.footprint.w) + margin * 2, Math.ceil(m.footprint.h) + margin * 2, +terrainSelect.value));

  const box = new Box3().setFromObject(g);
  const size = box.getSize(new Vector3());
  const status = statuses.get(gen.id);
  const stats: [string, string][] = [
    ['Trojúhelníky', triangleCount(model).toLocaleString('cs')],
    ['Části', `${model.parts.length} (${[...new Set(model.parts.map((p) => p.material))].join(', ')})`],
    ['Stavba', `${ms.toFixed(1)} ms`],
    ['Stopa', `${m.footprint.w} × ${m.footprint.h} dlaždic`],
    ['Výška', `${size.y.toFixed(2)} / max ${m.height}`],
    ['Rozměr', `${size.x.toFixed(2)} × ${size.z.toFixed(2)}`],
    ['Stav', status ? `${status.label}${status.note ? ` — ${status.note}` : ''}` : 'není v ASSETS.md'],
  ];
  const glbKey = glbKeyFor(gen.id, params);
  const glb = glbKey ? await glbs.get(glbKey, m.footprint) : undefined;
  if (token !== detailToken) return;
  if (glbKey) {
    stats.push(['GLB', glb ? `${glbKey}: ${Math.round(glb.triangles).toLocaleString('cs')} △, ${glb.entry.license ?? 'licence neuvedena'}${glb.entry.source ? `, ${glb.entry.source}` : ''}` : `${glbKey}: není v manifestu (${modelsBase()}manifest.json)`]);
  }
  if (glb) {
    const gg = glbGroup(glb);
    gg.position.x = -(m.footprint.w + 0.4);
    content.add(gg);
    addLabel(`GLB ${glbKey}`, new Vector3(gg.position.x, -0.05, 0));
  }
  $('modelStats').replaceChildren(
    ...stats.flatMap(([k, v]) => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      return [dt, dd];
    }),
  );

  const sprite = await spritePlane();
  if (token !== detailToken) return;
  if (sprite) {
    sprite.position.x = m.footprint.w / 2 + 0.6 + sprite.userData.width / 2;
    content.add(sprite);
    addLabel(`${defName.value} (sprite)`, new Vector3(sprite.position.x, -0.05, 0));
  }
  if (reframe) {
    const focus = new Box3().setFromObject(g);
    if (sprite) focus.expandByObject(sprite);
    const helper = new Mesh(new BoxGeometry(...focus.getSize(new Vector3()).toArray()));
    focus.getCenter(helper.position);
    frameObject(helper, 1);
    helper.geometry.dispose();
  }
  const q = new URLSearchParams(location.search);
  q.set('g', gen.id);
  q.set('seed', String(seed));
  // parameters differing from the defaults go to the URL too (shareable links, e.g. &creature=26)
  for (const [k, v] of Object.entries(params)) {
    if (typeof v !== 'number') continue;
    if (v === (gen.defaults as Record<string, unknown>)[k]) q.delete(k);
    else q.set(k, String(v));
  }
  history.replaceState(null, '', `?${q}`);
}

/** The chosen DEF frame as a vertical plane, 32 px = 1 tile, bottom edge on the ground. */
async function spritePlane(): Promise<Mesh | undefined> {
  const name = defName.value.trim();
  if (!name || !assets.hasGameAssets) return undefined;
  const frame = Math.max(0, Math.trunc(+defFrame.value || 0));
  const sprite = /\.icn$/i.test(name) ? assets.icnSprite(name.toUpperCase(), frame)?.img : await assets.defSprite(name, frame);
  if (!sprite) return undefined;
  const tex = new CanvasTexture(sprite as HTMLCanvasElement);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  const w = sprite.width / 32;
  const h = sprite.height / 32;
  const mat = new MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: DoubleSide });
  mat.userData.own = true;
  const mesh = new Mesh(new PlaneGeometry(w, h), mat);
  mesh.position.y = h / 2;
  mesh.userData.width = w;
  return mesh;
}

function showMaterials(): void {
  clearContent();
  const cols = 5;
  MATERIAL_KEYS.forEach((key, i) => {
    const x = (i % cols) * 2.2;
    const z = Math.floor(i / cols) * 2.2;
    const sphere = new Mesh(new SphereGeometry(0.45, 48, 32), materials.get(key));
    sphere.position.set(x - 0.5, 0.45, z);
    const box = new Mesh(new BoxGeometry(0.7, 0.7, 0.7), materials.get(key));
    box.position.set(x + 0.5, 0.35, z);
    box.rotation.y = 0.5;
    content.add(sphere, box);
    addLabel(key, new Vector3(x, 0, z + 0.6));
  });
  frameObject(content, 0.9, new Vector3(0, 0.9, 1));
}

/**
 * Terrain view (T51, HotA terrains T84): a strip of land with all twelve terrains in bands, a hill, a road and a river, with the scene's terrain
 * material (height blending, roughness, micro relief, rock on steep slopes) — for approving the terrain look.
 */
function showTerrains(): void {
  clearContent();
  const size = 40;
  const tiles: Tile[] = [];
  // highlands and wasteland next to grass, dirt and sand, so their transitions can be judged
  const order = [Terrain.Grass, Terrain.Highlands, Terrain.Dirt, Terrain.Wasteland, Terrain.Sand, Terrain.Snow, Terrain.Swamp, Terrain.Rough, Terrain.Subterranean, Terrain.Lava, Terrain.Rock, Terrain.Water];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const band = Math.min(order.length - 1, Math.floor((x - 2) / 3));
      tiles.push({ terrain: x < 2 ? Terrain.Grass : order[Math.max(0, band)], terrainFrame: 0, river: y === 22 && x < 30 ? 1 : 0, riverFrame: 0, road: y === 12 && x < 30 ? 2 : 0, roadFrame: 0, mirror: 0 });
    }
  }
  const hills: MapObject[] = [6, 15, 24, 33].map((x) => ({ x, y: 7, z: 0, template: { defName: 'hill.def', ...blockMasks(3, 2), objClass: 134, objSubclass: 0, printPriority: 0 } }));
  const world: World = { source: 'demo', name: 'terény', size, levels: 1, tiles: [tiles], objects: hills, heroes: [], notes: [] };
  const rect = { x0: 0, y0: 0, w: size, h: size, z: 0 };
  const hf = buildHeightfield(world, rect, { x: 1, y: 30 });
  const geo = new PlaneGeometry(size, size, hf.n - 1, hf.n - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, hf.heights[i]);
  geo.computeVertexNormals();
  geo.setAttribute('occlusion', new BufferAttribute(terrainOcclusion(world, rect, hf), 1));
  const map = tileMapTexture(world, rect);
  const mask = networkMaskTexture(world, rect);
  const mat = terrainMaterial({ tiles: map, mask, rect });
  mat.userData.own = true;
  extras.push(map.texture, mask);
  const mesh = new Mesh(geo, mat);
  mesh.position.set(size / 2, 0, size / 2);
  content.add(mesh);
  order.forEach((t, i) => addLabel(TERRAIN_NAMES[t], new Vector3(2 + i * 3 + 1.5, 1, 36)));
  frameObject(content, 0.55, new Vector3(0, 0.8, 1));
}

/**
 * Towns (T63): the 8 factions in rows, columns village / fort / citadel / castle / castle with the capitol and mage guild 5 —
 * for approving the faction styles side by side. A click on a town opens it in the detail view.
 */
function showTowns(): void {
  clearContent();
  const gen = generators.find((g) => g.id === 'building.town');
  if (!gen) return;
  const cols: [number, number, number, string][] = [[0, 0, 1, 'vesnice'], [1, 0, 2, 'pevnost'], [2, 0, 3, 'citadela'], [3, 0, 4, 'hrad'], [3, 1, 5, 'hrad + kapitol']];
  const m = gen.meta(gen.defaults);
  const sx = m.footprint.w + 1.2, sz = m.footprint.h + 1.6;
  FACTIONS.forEach((name, kind) => {
    cols.forEach(([fort, capitol, guild], c) => {
      const p = { ...gen.defaults, kind, fort, capitol, guild };
      const { model } = build(gen, p, 0, context());
      const g = modelGroup(model);
      g.position.set(c * sx, 0, kind * sz);
      content.add(g);
      const plate = groundPlate(m.footprint.w, m.footprint.h, +terrainSelect.value);
      plate.position.copy(g.position);
      content.add(plate);
    });
    addLabel(name, new Vector3(-m.footprint.w / 2 - 1.2, 0, kind * sz));
  });
  cols.forEach(([, , , label], c) => addLabel(label, new Vector3(c * sx, 0, -m.footprint.h / 2 - 0.9)));
  frameObject(content, 0.75, new Vector3(0, 0.9, 1));
}

function render(): void {
  $('detailPanel').hidden = mode !== 'detail';
  $('spritePanel').hidden = mode !== 'detail' && !(mode === 'interior' && iv.view === 'building');
  $('interiorPanel').hidden = mode !== 'interior';
  $('genSection').hidden = mode === 'interior';
  const square = mode === 'interior' && iv.view === 'square';
  $('interiorView').hidden = !square;
  canvas.hidden = square;
  overlay.hidden = square;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('active', b.dataset.mode === mode);
  if (mode === 'grid') showGrid();
  else if (mode === 'materials') showMaterials();
  else if (mode === 'terrains') showTerrains();
  else if (mode === 'towns') showTowns();
  else if (mode === 'interior') void showInterior();
  else {
    void showDetail(true);
  }
}

// ---------- sidebar ----------

function renderList(): void {
  const list = $('genList');
  list.replaceChildren(
    ...generators.map((gen) => {
      const li = document.createElement('li');
      li.classList.toggle('active', gen === current && mode === 'detail');
      const st = statuses.get(gen.id);
      li.innerHTML = `${statusIcon(gen.id)} <code></code><small></small>`;
      li.querySelector('code')!.textContent = gen.id;
      li.querySelector('small')!.textContent = `${gen.category}${st?.note ? ' · ' + st.note : ''}`;
      li.onclick = () => selectGenerator(gen, 0);
      return li;
    }),
  );
}

function selectGenerator(gen: AnyGenerator, seed: number, overrides: URLSearchParams | undefined = undefined): void {
  current = gen;
  params = { ...gen.defaults };
  // numeric parameters from the URL (only when opening the page)
  if (overrides) for (const k of Object.keys(params)) {
    const v = overrides.get(k);
    if (v !== null && v.trim() !== '' && Number.isFinite(+v)) params[k] = +v;
  }
  seedInput.value = String(seed);
  const refs = REFERENCE_DEFS[gen.id] ?? [];
  $('defOptions').replaceChildren(...refs.map((r) => Object.assign(document.createElement('option'), { value: r })));
  defName.value = refs[0] ?? '';
  defFrame.value = '0';
  renderParams();
  mode = 'detail';
  renderList();
  render();
}

function renderParams(): void {
  const box = $('params');
  box.replaceChildren(
    ...Object.entries(params)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => {
        const label = document.createElement('label');
        label.textContent = k;
        const choices = current ? PARAM_CHOICES[current.id]?.[k] : undefined;
        if (choices) {
          // enumerated parameter: a dropdown with names (an unknown value from the URL stays selectable)
          const select = document.createElement('select');
          const list = choices.some(([c]) => c === v) ? choices : [...choices, [v, `id ${v}`] as [number, string]];
          select.append(...list.map(([c, name]) => Object.assign(document.createElement('option'), { value: String(c), textContent: `${name} (${c})`, selected: c === v })));
          select.onchange = () => {
            params[k] = +select.value;
            void showDetail();
          };
          label.append(select);
          return label;
        }
        const input = Object.assign(document.createElement('input'), { type: 'number', step: '0.1', value: String(v) });
        input.onchange = () => {
          params[k] = +input.value;
          void showDetail();
        };
        label.append(input);
        return label;
      }),
  );
}

for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) {
  b.onclick = () => {
    mode = b.dataset.mode as Mode;
    if (mode === 'detail' && !current && generators[0]) return selectGenerator(generators[0], 0);
    renderList();
    render();
  };
}

const reseed = (s: number) => {
  seedInput.value = String(s);
  void showDetail();
};
seedInput.onchange = () => void showDetail();
$('seedPrev').onclick = () => reseed((+seedInput.value || 0) - 1);
$('seedNext').onclick = () => reseed((+seedInput.value || 0) + 1);
$('seedRandom').onclick = () => reseed(Math.floor(Math.random() * 100000));
detailSelect.onchange = () => (mode === 'detail' ? void showDetail() : render());
terrainSelect.onchange = () => (mode === 'detail' ? void showDetail() : render());
defName.onchange = () => (mode === 'interior' ? void showInterior() : void showDetail(true));
defFrame.onchange = () => (mode === 'interior' ? void showInterior() : void showDetail());

// ---------- LOD ----------

async function addLod(name: string, data: Uint8Array): Promise<void> {
  try {
    if (/\.agg$/i.test(name)) agg.add(new AggArchive(data, name.toUpperCase()), /x\.agg$/i.test(name));
    else lod.add(new LodArchive(name, data));
  } catch (err) {
    $('lodStatus').textContent = (err as Error).message;
    return;
  }
  assets = new AssetProvider(lod, agg);
  $('lodStatus').textContent = `Načteno: ${[...lod.names, ...agg.archiveNames].join(', ')}`;
  if (mode === 'detail') void showDetail(true);
  if (mode === 'interior' && iv.view === 'building') void showInterior();
}

$<HTMLInputElement>('lodInput').onchange = async (e) => {
  for (const f of (e.target as HTMLInputElement).files ?? []) {
    $('lodStatus').textContent = `Načítám ${f.name}…`;
    await addLod(f.name, new Uint8Array(await f.arrayBuffer()));
  }
};

/** `?lod=/local/…` (same origin only): handy on the dev server, where Vite serves the gitignored `local/`. */
async function lodFromUrl(path: string): Promise<void> {
  if (!path.startsWith('/') || path.startsWith('//')) return;
  $('lodStatus').textContent = `Načítám ${path}…`;
  const res = await fetch(path);
  if (!res.ok) {
    $('lodStatus').textContent = `${path}: HTTP ${res.status}`;
    return;
  }
  await addLod(path.split('/').pop()!, new Uint8Array(await res.arrayBuffer()));
}

// ---------- interior (M8, T111) ----------

/** Gallery state of the interior mode: faction, buildings, 360° square or one building next to its sprite. */
const iv = { faction: 1, buildings: fullBuildings(1), view: 'square' as 'square' | 'building', building: 10, time: AFTERNOON };
let pano: PanoramaView | undefined;
const FACTION_CODES = ['CS', 'RM', 'TW', 'IN', 'NC', 'DN', 'ST', 'FR', 'EL'];
/** Town screen sprite of a building (`TB<frakce><budova>.def` in H3sprite.lod; HotA towns only as screens, T109). */
function townSpriteDef(faction: number, b: BuildingDef): string {
  const code = FACTION_CODES[faction];
  if (!code) return '';
  const byId: Record<number, string> = { 0: 'MAGE', 1: 'MAG2', 2: 'MAG3', 3: 'MAG4', 4: 'MAG5', 5: 'TVRN', 6: 'DOCK', 20: 'BOAT', 7: 'CSTL', 8: 'CAS2', 9: 'CAS3', 10: 'HALL', 11: 'HAL2', 12: 'HAL3', 13: 'HAL4', 14: 'MARK', 15: 'SILO', 16: 'BLAK', 17: 'SPEC', 18: 'HRD1', 19: 'HRD2', 21: 'EXT0', 22: 'EXT1', 23: 'EXT2', 24: 'HRD3', 25: 'HRD4', 26: 'HOLY' };
  const suffix = b.id >= 30 && b.id <= 36 ? `DW_${b.id - 30}` : b.id >= 37 && b.id <= 43 ? `UP_${b.id - 37}` : byId[b.id];
  return suffix ? `TB${code}${suffix}` : '';
}
const ivStatus = (faction: number, id: number) => statuses.get(`interior.${faction}.${id}`)?.label.split(' ')[0];

function syncInteriorPanel(): void {
  const sel = $<HTMLSelectElement>('ivFaction');
  if (!sel.options.length) sel.append(...FACTION_NAMES.map((n, i) => Object.assign(document.createElement('option'), { value: String(i), textContent: `${n} (${i})` })));
  sel.value = String(iv.faction);
  $('ivSquare').classList.toggle('active', iv.view === 'square');
  $('ivBuilding').classList.toggle('active', iv.view === 'building');
  const have = new Set(iv.buildings);
  $('ivList').replaceChildren(
    ...factionBuildings(iv.faction).buildings.map((b) => {
      const li = document.createElement('li');
      li.classList.toggle('active', iv.view === 'building' && iv.building === b.id);
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: have.has(b.id), title: 'postaveno' });
      box.onchange = () => {
        const fb = factionBuildings(iv.faction).buildings;
        let next = iv.buildings.filter((id) => id !== b.id);
        if (box.checked) next.push(b.id);
        // unchecking a level drops the higher ones of the same slot
        else next = next.filter((id) => { const o = fb.find((d) => d.id === id); return !(o && o.slot === b.slot && o.level > b.level); });
        iv.buildings = normalizeBuildings(iv.faction, next);
        syncInteriorPanel();
        void showInterior();
      };
      const name = document.createElement('span');
      name.textContent = `${ivStatus(iv.faction, b.id) ?? '⬜'} ${b.name}`;
      name.title = `${b.en} · id ${b.id} · slot ${b.slot}`;
      name.onclick = () => {
        iv.view = 'building';
        iv.building = b.id;
        defName.value = townSpriteDef(iv.faction, b);
        defFrame.value = '0';
        syncInteriorPanel();
        render();
      };
      li.append(box, name);
      return li;
    }),
  );
}

$<HTMLSelectElement>('ivFaction').onchange = (e) => {
  iv.faction = +(e.target as HTMLSelectElement).value;
  iv.buildings = fullBuildings(iv.faction);
  syncInteriorPanel();
  render();
};
$('ivAll').onclick = () => { iv.buildings = fullBuildings(iv.faction); syncInteriorPanel(); render(); };
$('ivDefault').onclick = () => { iv.buildings = normalizeBuildings(iv.faction, defaultBuildings(true)); syncInteriorPanel(); render(); };
$('ivMin').onclick = () => { iv.buildings = minimalBuildings(); syncInteriorPanel(); render(); };
$('ivSquare').onclick = () => { iv.view = 'square'; syncInteriorPanel(); render(); };
$('ivBuilding').onclick = () => { iv.view = 'building'; syncInteriorPanel(); render(); };
$<HTMLInputElement>('ivTime').oninput = (e) => {
  iv.time = +(e.target as HTMLInputElement).value / 100;
  if (iv.view === 'square') void showInterior();
};

let ivToken = 0;
async function showInterior(): Promise<void> {
  const token = ++ivToken;
  const q = new URLSearchParams(location.search);
  q.set('mode', 'interior');
  q.set('faction', String(iv.faction));
  if (iv.view === 'building') q.set('building', String(iv.building));
  else q.delete('building');
  history.replaceState(null, '', `?${q}`);
  if (iv.view === 'square') {
    if (!pano) {
      pano = new PanoramaView($('interiorView'));
    }
    pano.look = withTime(lookFromParams(q), iv.time);
    const tile: Tile = { terrain: 2, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 };
    const world: World = { source: 'demo', name: 'interiér', size: 1, levels: 1, tiles: [[tile]], objects: [], heroes: [], notes: [] };
    await pano.show(world, { x: 0, y: 0, z: 0 }, assets, { ...DEFAULT_VIEW, eyeHeight: INTERIOR_EYE, radius: INTERIOR_RADIUS, pixelated: false, interior: { faction: iv.faction, buildings: iv.buildings } });
    return;
  }
  // one building on a plate, next to its town screen sprite
  clearContent();
  const def = factionBuildings(iv.faction).buildings.find((b) => b.id === iv.building);
  const slot = def && slotOf(def.slot);
  if (!def || !slot) return;
  const models = await loadFactionModels(iv.faction);
  if (token !== ivToken) return;
  const model = models[def.id];
  const parts = bakeModelOcclusion(fitToSlot((model ?? placeholderModel)(createRng(mixSeed(iv.faction, def.id)), { def, slot, env: environOf(iv.faction), detail: 'high', built: new Set(iv.buildings) }), slot));
  const g = modelGroup(parts);
  content.add(g);
  content.add(groundPlate(Math.ceil(slot.w) + 2, Math.ceil(slot.d) + 2, environOf(iv.faction).terrain));
  addLabel(`${model ? '' : '(zástupný) '}${def.name}`, new Vector3(0, -0.05, slot.d / 2 + 0.8));
  $('modelStats').replaceChildren();
  // GLB from the manifest (`interior.<faction>.<id>`, `&models=/local/models/`) to the left of the procedural model
  const glb = await interiorGlb(iv.faction, def.id, slot);
  if (token !== ivToken) return;
  if (glb) {
    const gg = glbGroup(glb);
    gg.position.x = -slot.w - 1;
    content.add(gg);
    content.add(groundPlate(Math.ceil(slot.w) + 2, Math.ceil(slot.d) + 2, environOf(iv.faction).terrain).translateX(gg.position.x));
    addLabel(`GLB ${glb.key}: ${Math.round(glb.triangles).toLocaleString('cs')} △`, new Vector3(gg.position.x, -0.05, slot.d / 2 + 0.8));
  }
  const sprite = await spritePlane();
  if (token !== ivToken) return;
  if (sprite) {
    sprite.position.x = slot.w / 2 + 0.8 + sprite.userData.width / 2;
    content.add(sprite);
    addLabel(`${defName.value} (sprite)`, new Vector3(sprite.position.x, -0.05, 0));
  }
  frameObject(content, 0.9, new Vector3(0.2, 0.35, 1));
}

// ---------- start ----------

async function start(): Promise<void> {
  resize();
  requestAnimationFrame(frameLoop);
  const map = await loadGenerators(Object.values(AVAILABLE_GENERATORS));
  generators = [...map.values()].sort((a, b) => a.id.localeCompare(b.id)) as AnyGenerator[];
  const q = new URLSearchParams(location.search);
  for (const lodPath of (q.get('lod') ?? '').split(',').filter(Boolean)) await lodFromUrl(lodPath);
  const initial = generators.find((g) => g.id === q.get('g'));
  renderList();
  if (initial) selectGenerator(initial, Math.trunc(+(q.get('seed') ?? 0)), q);
  else if (q.get('mode') === 'interior') {
    mode = 'interior';
    if (q.has('faction')) iv.faction = Math.max(0, Math.min(11, +q.get('faction')!));
    iv.buildings = q.get('b') === 'min' ? minimalBuildings() : q.get('b') === 'default' ? defaultBuildings(true) : fullBuildings(iv.faction);
    if (q.has('building')) {
      iv.view = 'building';
      iv.building = +q.get('building')!;
      const b = factionBuildings(iv.faction).buildings.find((d) => d.id === iv.building);
      if (b) defName.value = townSpriteDef(iv.faction, b);
    }
    syncInteriorPanel();
    render();
  } else if (q.get('mode') === 'materials' || q.get('mode') === 'terrains' || q.get('mode') === 'towns') {
    mode = q.get('mode') as Mode;
    render();
  } else render();
  Object.assign(window, { gallery: { renderer, scene, camera, controls, generators, materials, get pano() { return pano; }, interior: iv } });
}

void start();
