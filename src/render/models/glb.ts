/**
 * Creature models from GLB files (T41 decision, docs/ASSETS.md "Bytosti z GLB"): an AI text→3D tool makes the model,
 * the user exports GLB and lists it in `manifest.json` next to the files. Where no GLB exists, the procedural
 * generator (`creatures.ts`) stays in place.
 *
 * Manifest keys: `hero.might`, `hero.magic`, `creature.<id>` (VCMI creature id), any object `object.<class>[:<sub>]`,
 * and for HoMM2 (T100) `h2.hero.<race>`, `h2.creature.<id>`, `h2.town.<race>`, `h2.object.<class>[:<sub>]`, tried before
 * the HoMM3 keys (`glbCandidates`, `heroGlbCandidates`), so a HoMM2 model replaces the shared look only where it exists.
 * The model is normalised on load:
 * standing on y = 0, centred on its footprint, turned by `yaw` so it faces +Z, scaled to `height` (and down to fit the
 * footprint). Materials whose name contains `owner` (or the entry's `ownerMaterial`) get the player's colour.
 */
import type { Hero, MapObject } from '../../model/world.ts';
import { Box3, CanvasTexture, Float32BufferAttribute, Color, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D, type Texture } from 'three';

export interface GlbEntry {
  /** File name relative to the manifest. */
  file: string;
  /** Target height in tiles (default: hero 1.5, creature 1.2). */
  height?: number;
  /** Turn (radians around +Y) so that the model faces +Z (south). */
  yaw?: number;
  /** Name (substring, case-insensitive) of the material tinted by the owner's colour; default `owner`. */
  ownerMaterial?: string;
  /**
   * Hue (degrees) of the texture areas painted in the owner's colour, for models with one baked texture (AI text→3D):
   * texels of that hue (± `ownerHueRange`, default 25) take the player's hue and saturation, brightness is kept.
   */
  ownerHue?: number;
  ownerHueRange?: number;
  /** Part of the model height sunk below the ground (0–0.5), e.g. the soil rim of a diorama base from an AI tool. */
  sink?: number;
  /** Provenance, shown in the gallery and kept in docs/ASSETS.md. */
  source?: string;
  license?: string;
  author?: string;
  date?: string;
}

export type GlbManifest = Record<string, GlbEntry>;

export interface GlbPart {
  geometry: BufferGeometry;
  material: Material;
  /** Takes the owner's colour (hero banner, cloak…): whole material, or its texture by hue (`ownerHue`). */
  owner: boolean;
}

export interface GlbModel {
  key: string;
  entry: GlbEntry;
  parts: GlbPart[];
  triangles: number;
}

/** Manifest key of a hero (class parity: even = might, odd = magic, as in creatures.ts). */
export function heroKey(heroClass: number | undefined): string {
  return (heroClass ?? 0) % 2 === 1 ? 'hero.magic' : 'hero.might';
}

export function creatureKey(creature: number): string {
  return `creature.${creature}`;
}

/** Town class (HoMM3 id; HoMM2 towns use it too). */
const TOWN_CLASS = 98;

/**
 * Manifest keys for a map object, most specific first (T100): HoMM2 keys in a HoMM2 world, then the object's class and
 * subclass, then the HoMM3 creature key of a monster (class 54).
 */
export function glbCandidates(o: MapObject, h2: boolean): string[] {
  const t = o.template;
  const out: string[] = [];
  if (h2) {
    const mons = /^h2:MONS32:(\d+)$/.exec(t.defName);
    if (mons) out.push(`h2.creature.${Number(mons[1]) + 1}`);
    if (t.objClass === TOWN_CLASS && o.town?.h2Race !== undefined) out.push(`h2.town.${o.town.h2Race}`);
    out.push(`h2.object.${t.objClass}:${t.objSubclass}`, `h2.object.${t.objClass}`);
  }
  if (t.objClass === 54) out.push(creatureKey(t.objSubclass));
  else out.push(`object.${t.objClass}:${t.objSubclass}`, `object.${t.objClass}`);
  return out;
}

/** Manifest keys for a hero on the map, most specific first: the HoMM2 race, then might / magic. */
export function heroGlbCandidates(h: Hero, heroClass: number | undefined): string[] {
  return h.h2Race !== undefined ? [`h2.hero.${h.h2Race}`, heroKey(heroClass)] : [heroKey(heroClass)];
}

/** True for keys of a creature or hero model (scaled to 1 tile; objects fit their footprint). */
export function isFigureKey(key: string): boolean {
  return /^(h2\.)?(hero|creature)\./.test(key);
}

/**
 * Bakes the scene into parts in model space: transforms applied, standing on y = 0, centred in x/z, turned by `yaw`,
 * scaled to `height` and down to fit a `w × h` footprint.
 */
export function normalizeScene(root: Object3D, key: string, entry: GlbEntry, footprint = { w: 1, h: 1 }, defaultHeight = 1.2): GlbModel {
  root.updateMatrixWorld(true);
  const ownerName = (entry.ownerMaterial ?? 'owner').toLowerCase();
  const byHue = entry.ownerHue !== undefined;
  const parts: GlbPart[] = [];
  const turn = new Matrix4().makeRotationY(entry.yaw ?? 0);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
    const base = dequantize(o.geometry.clone()).applyMatrix4(o.matrixWorld).applyMatrix4(turn);
    if (Array.isArray(o.material) && base.groups.length) {
      // one part per material group
      for (const g of base.groups) {
        const sub = subGeometry(base, g.start, g.count);
        const m = mats[g.materialIndex ?? 0];
        parts.push({ geometry: sub, material: m, owner: byHue || m.name.toLowerCase().includes(ownerName) });
      }
    } else {
      parts.push({ geometry: base, material: mats[0], owner: byHue || mats[0].name.toLowerCase().includes(ownerName) });
    }
  });
  const box = new Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    box.union(p.geometry.boundingBox!);
  }
  if (box.isEmpty()) return { key, entry, parts: [], triangles: 0 };
  const size = box.getSize(new Vector3());
  const centre = box.getCenter(new Vector3());
  const height = entry.height ?? defaultHeight;
  let s = size.y > 0 ? height / size.y : 1;
  if (size.x * s > footprint.w) s = footprint.w / size.x;
  if (size.z * s > footprint.h) s = footprint.h / size.z;
  const sink = Math.max(0, Math.min(0.5, entry.sink ?? 0)) * size.y;
  const m = new Matrix4().makeScale(s, s, s).multiply(new Matrix4().makeTranslation(-centre.x, -box.min.y - sink, -centre.z));
  let triangles = 0;
  for (const p of parts) {
    p.geometry.applyMatrix4(m);
    if (!p.geometry.getAttribute('normal')) p.geometry.computeVertexNormals();
    p.geometry.computeBoundingBox();
    p.geometry.computeBoundingSphere();
    triangles += (p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute('position').count) / 3;
  }
  return { key, entry, parts, triangles };
}

/**
 * Quantized attributes (meshopt / KHR_mesh_quantization: normalized int16 positions, the scale on the node) to float32,
 * so that baking the node transform does not clamp them to [-1, 1].
 */
export function dequantize(g: BufferGeometry): BufferGeometry {
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    if (!a || a.array instanceof Float32Array) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(name, new Float32BufferAttribute(out, a.itemSize));
  }
  return g;
}

function subGeometry(g: BufferGeometry, start: number, count: number): BufferGeometry {
  const sub = g.clone();
  sub.clearGroups();
  if (sub.index) {
    const idx = sub.index.array.slice(start, start + count);
    sub.setIndex(Array.from(idx));
  } else sub.setDrawRange(start, count);
  return sub;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b);
  const c = mx - Math.min(r, g, b);
  let h = 0;
  if (c > 0) h = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, mx > 0 ? c / mx : 0, mx];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/**
 * Repaints RGBA texels of hue `hue` ± `range` (and some saturation) in the colour `target`: its hue and saturation,
 * the texel's brightness. Texels near the edge of the range are blended, so the edges of the painted area stay soft.
 * Returns the number of changed texels.
 */
export function recolourHue(data: Uint8ClampedArray | Uint8Array, hue: number, range: number, target: string): number {
  const t = new Color(target);
  const [th, ts, tv] = rgbToHsv(t.r, t.g, t.b);
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const [h, s, v] = rgbToHsv(r, g, b);
    if (s < 0.15 || v < 0.03) continue;
    const dh = Math.abs(((h - hue + 540) % 360) - 180);
    if (dh > range) continue;
    // weight: full inside 70 % of the range and above saturation 0.3, fading out to the edges
    const w = Math.min(1, (range - dh) / (range * 0.3), (s - 0.15) / 0.15);
    // the texel's shading, a bit brighter so dark cloth still shows the colour; a pale target (neutral white) stays pale
    const [nr, ng, nb] = hsvToRgb(th, ts * Math.min(1, s / 0.6), Math.min(1, v * (0.6 + 0.6 * tv)));
    data[i] = Math.round((r + (nr - r) * w) * 255);
    data[i + 1] = Math.round((g + (ng - g) * w) * 255);
    data[i + 2] = Math.round((b + (nb - b) * w) * 255);
    changed++;
  }
  return changed;
}

/** A copy of the texture with the owner's hue repainted (needs a DOM; the original texture where there is none). */
function recolourTexture(tex: Texture, hue: number, range: number, colour: string): Texture {
  const img = tex.image as CanvasImageSource & { width: number; height: number } | undefined;
  if (!img?.width || typeof document === 'undefined') return tex;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return tex;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, canvas.width, canvas.height);
  recolourHue(px.data, hue, range, colour);
  g.putImageData(px, 0, 0);
  const out = new CanvasTexture(canvas);
  out.flipY = tex.flipY;
  out.colorSpace = tex.colorSpace;
  out.wrapS = tex.wrapS;
  out.wrapT = tex.wrapT;
  out.channel = tex.channel;
  out.anisotropy = tex.anisotropy;
  return out;
}

const tinted = new WeakMap<Material, Map<string, Material>>();

/**
 * A part's material in the owner's colour (copy cached per material and colour): with `ownerHue` the texture areas of
 * that hue are repainted, otherwise the material colour is set.
 */
export function ownerTint(m: Material, colour: string, entry: GlbEntry): Material {
  let byColour = tinted.get(m);
  if (!byColour) tinted.set(m, (byColour = new Map()));
  let t = byColour.get(colour);
  if (!t) {
    t = m.clone();
    const map = 'map' in t ? (t.map as Texture | null) : null;
    if (entry.ownerHue !== undefined) {
      if (map) (t as Material & { map: Texture }).map = recolourTexture(map, entry.ownerHue, entry.ownerHueRange ?? 25, colour);
    } else if ('color' in t && t.color instanceof Color) t.color.set(colour);
    byColour.set(colour, t);
  }
  return t;
}

export type SceneLoader = (url: string) => Promise<Object3D>;
export type JsonLoader = (url: string) => Promise<unknown>;

/** Default loader: GLTFLoader with meshopt decoding (gltfpack -cc), loaded lazily (own chunk). */
async function gltfScene(url: string): Promise<Object3D> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  return gltf.scene;
}

async function fetchJson(url: string): Promise<unknown> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

/**
 * GLB models listed in `<base>manifest.json`. A missing manifest means "no GLB models" (procedural everywhere);
 * a broken file is reported once and falls back too.
 */
export class GlbLibrary {
  private manifestP?: Promise<GlbManifest>;
  private models = new Map<string, Promise<GlbModel | undefined>>();
  private base: string;
  private loadScene: SceneLoader;
  private loadJson: JsonLoader;

  constructor(base: string, loadScene: SceneLoader = gltfScene, loadJson: JsonLoader = fetchJson) {
    this.base = base.endsWith('/') ? base : `${base}/`;
    this.loadScene = loadScene;
    this.loadJson = loadJson;
  }

  manifest(): Promise<GlbManifest> {
    this.manifestP ??= this.loadJson(`${this.base}manifest.json`).then(
      (m) => (m && typeof m === 'object' ? (m as GlbManifest) : {}),
      () => ({}),
    );
    return this.manifestP;
  }

  async has(key: string): Promise<boolean> {
    return key in (await this.manifest());
  }

  /** The first of `keys` the manifest lists (keys ordered most specific first), or undefined. */
  async first(keys: readonly string[]): Promise<string | undefined> {
    const man = await this.manifest();
    return keys.find((k) => !!man[k]?.file);
  }

  /** The normalised model for a key, or undefined (not listed / failed to load). `height`: default when the entry has none. */
  get(key: string, footprint = { w: 1, h: 1 }, height?: number): Promise<GlbModel | undefined> {
    const id = `${key}|${footprint.w}x${footprint.h}|${height ?? ''}`;
    let p = this.models.get(id);
    if (!p) {
      p = this.manifest().then(async (man) => {
        const entry = man[key];
        if (!entry?.file) return undefined;
        try {
          const scene = await this.loadScene(`${this.base}${entry.file}`);
          return normalizeScene(scene, key, entry, footprint, height ?? (/^(h2\.)?hero\./.test(key) ? 1.5 : 1.2));
        } catch (e) {
          console.warn(`GLB ${key} (${entry.file}) se nepodařilo načíst, zůstává procedurální model:`, e);
          return undefined;
        }
      });
      this.models.set(id, p);
    }
    return p;
  }
}

/**
 * Manifest keys for a building of the town interior (M8): `interior.<faction>.<id>` (VCMI building id), then the same
 * building family one level lower (upgraded dwelling → base, upgraded horde → base, capitol → city hall …, guild 5 → 4 …),
 * so one model can stand for a whole family until the upgrade gets its own.
 */
export function interiorGlbCandidates(faction: number, id: number): string[] {
  const ids = [id];
  if (id >= 37 && id <= 43) ids.push(id - 7);
  else if (id === 19 || id === 25) ids.push(id - 1);
  else if (id >= 11 && id <= 13) for (let i = id - 1; i >= 10; i--) ids.push(i);
  else if (id >= 1 && id <= 4) for (let i = id - 1; i >= 0; i--) ids.push(i);
  return ids.map((i) => `interior.${faction}.${i}`);
}

/** Where the GLB models live: `?models=/local/models/` (dev, untracked files) or `/models/` (deployed, public/). */
export function modelsBase(search: string = typeof location === 'undefined' ? '' : location.search): string {
  return new URLSearchParams(search).get('models') || '/models/';
}
