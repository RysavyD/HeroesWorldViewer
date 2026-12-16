/**
 * Creature models from GLB files (T41 decision, docs/ASSETS.md "Bytosti z GLB"): an AI text→3D tool makes the model,
 * the user exports GLB and lists it in `manifest.json` next to the files. Where no GLB exists, the procedural
 * generator (`creatures.ts`) stays in place.
 *
 * Manifest keys: `hero.might`, `hero.magic`, `creature.<id>` (VCMI creature id). The model is normalised on load:
 * standing on y = 0, centred on its footprint, turned by `yaw` so it faces +Z, scaled to `height` (and down to fit the
 * footprint). Materials whose name contains `owner` (or the entry's `ownerMaterial`) get the player's colour.
 */
import { Box3, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';

export interface GlbEntry {
  /** File name relative to the manifest. */
  file: string;
  /** Target height in tiles (default: hero 1.5, creature 1.2). */
  height?: number;
  /** Turn (radians around +Y) so that the model faces +Z (south). */
  yaw?: number;
  /** Name (substring, case-insensitive) of the material tinted by the owner's colour; default `owner`. */
  ownerMaterial?: string;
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
  /** Takes the owner's colour (hero banner, cloak…). */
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

/**
 * Bakes the scene into parts in model space: transforms applied, standing on y = 0, centred in x/z, turned by `yaw`,
 * scaled to `height` and down to fit a `w × h` footprint.
 */
export function normalizeScene(root: Object3D, key: string, entry: GlbEntry, footprint = { w: 1, h: 1 }, defaultHeight = 1.2): GlbModel {
  root.updateMatrixWorld(true);
  const ownerName = (entry.ownerMaterial ?? 'owner').toLowerCase();
  const parts: GlbPart[] = [];
  const turn = new Matrix4().makeRotationY(entry.yaw ?? 0);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
    const base = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(turn);
    if (Array.isArray(o.material) && base.groups.length) {
      // one part per material group
      for (const g of base.groups) {
        const sub = subGeometry(base, g.start, g.count);
        const m = mats[g.materialIndex ?? 0];
        parts.push({ geometry: sub, material: m, owner: m.name.toLowerCase().includes(ownerName) });
      }
    } else {
      parts.push({ geometry: base, material: mats[0], owner: mats[0].name.toLowerCase().includes(ownerName) });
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
  const m = new Matrix4().makeScale(s, s, s).multiply(new Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z));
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

function subGeometry(g: BufferGeometry, start: number, count: number): BufferGeometry {
  const sub = g.clone();
  sub.clearGroups();
  if (sub.index) {
    const idx = sub.index.array.slice(start, start + count);
    sub.setIndex(Array.from(idx));
  } else sub.setDrawRange(start, count);
  return sub;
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

  /** The normalised model for a key, or undefined (not listed / failed to load). */
  get(key: string, footprint = { w: 1, h: 1 }): Promise<GlbModel | undefined> {
    const id = `${key}|${footprint.w}x${footprint.h}`;
    let p = this.models.get(id);
    if (!p) {
      p = this.manifest().then(async (man) => {
        const entry = man[key];
        if (!entry?.file) return undefined;
        try {
          const scene = await this.loadScene(`${this.base}${entry.file}`);
          return normalizeScene(scene, key, entry, footprint, key.startsWith('hero.') ? 1.5 : 1.2);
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

/** Where the GLB models live: `?models=/local/models/` (dev, untracked files) or `/models/` (deployed, public/). */
export function modelsBase(search: string = typeof location === 'undefined' ? '' : location.search): string {
  return new URLSearchParams(search).get('models') || '/models/';
}
