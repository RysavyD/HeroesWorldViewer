/**
 * Material library (T34): MaterialKey → shared THREE material with a procedural tileable texture
 * (`textures.ts`) applied by triplanar mapping in the model's local space. Generators therefore need no UVs,
 * the texture sticks to the model (it does not swim when instances are moved/rotated) and seams are invisible.
 *
 * Textures are generated lazily on first use and shared by every material of the same kind (tinted copies too).
 */
import {
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type Material,
} from 'three';
import { generateTexture, type TextureKind } from './textures.ts';
import type { MaterialKey } from './types.ts';

interface MaterialDef {
  /** Fallback/tint colour; textured materials multiply the texture by white unless tinted. */
  color: string;
  roughness: number;
  metalness?: number;
  flatShading?: boolean;
  /** Texture kind; omitted = plain colour (placeholder). */
  texture?: TextureKind;
  /** Texture repeats per world unit (1 tile). */
  scale?: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** Multiply the texture by `color` (neutral textures shared by several colours, e.g. gems). */
  tinted?: boolean;
  doubleSide?: boolean;
  /** Foliage: lets the sun shine through when looking towards it (T52). */
  translucent?: boolean;
  /** Alpha-tested leaf card (UV mapped `generateLeafCard`), tinted by the mean colour of this texture kind. */
  card?: TextureKind;
}

export const MATERIALS: Record<MaterialKey, MaterialDef> = {
  stone: { color: '#8a8378', roughness: 0.95, flatShading: true, texture: 'stone', scale: 0.8 },
  'stone-dark': { color: '#625c55', roughness: 0.95, flatShading: true, texture: 'stone-dark', scale: 0.8 },
  'stone-rust': { color: '#8a5a46', roughness: 0.95, flatShading: true, texture: 'stone-rust', scale: 0.7 },
  'sand-stone': { color: '#c2a273', roughness: 0.95, flatShading: true, texture: 'sand-stone', scale: 0.6 },
  'lava-rock': { color: '#2e2420', roughness: 0.9, flatShading: true, texture: 'lava-rock', scale: 0.8, emissive: '#5a1a06' },
  bark: { color: '#5a4230', roughness: 1, texture: 'bark', scale: 2 },
  leaves: { color: '#3f7a2c', roughness: 0.9, texture: 'leaves', scale: 2.2 },
  needles: { color: '#2b5a34', roughness: 0.9, texture: 'needles', scale: 1.5 },
  'leaves-dead': { color: '#7a6a45', roughness: 1, texture: 'leaves-dead', scale: 2.2 },
  'leaves-autumn': { color: '#c07a2a', roughness: 0.9, texture: 'leaves-autumn', scale: 2.2 },
  'needles-snow': { color: '#8aa090', roughness: 0.9, texture: 'needles-snow', scale: 1.5 },
  // T52 leaf cards on broadleaf crowns (high detail): same colours as the crown textures
  'leaf-card': { color: '#3f7a2c', roughness: 0.85, card: 'leaves', doubleSide: true, translucent: true },
  'leaf-card-autumn': { color: '#c07a2a', roughness: 0.85, card: 'leaves-autumn', doubleSide: true, translucent: true },
  'leaf-card-dead': { color: '#7a6a45', roughness: 0.95, card: 'leaves-dead', doubleSide: true, translucent: true },
  snow: { color: '#eef3f8', roughness: 0.8, texture: 'snow', scale: 0.8 },
  // T85 HotA ice blocks, glaciers and floes: pale blue glassy facets
  ice: { color: '#bfe0ee', roughness: 0.12, metalness: 0.1, flatShading: true, texture: 'facets', scale: 1.2, tinted: true },
  moss: { color: '#4e7a2e', roughness: 1, texture: 'moss', scale: 1 },
  wood: { color: '#8a6440', roughness: 0.9, texture: 'wood', scale: 1 },
  plaster: { color: '#d8cdb8', roughness: 0.95, texture: 'plaster', scale: 0.7 },
  'roof-tiles': { color: '#9a4a32', roughness: 0.8, texture: 'roof-tiles', scale: 1 },
  // Metalness stays moderate: without an environment map (M4) fully metallic surfaces render almost black.
  metal: { color: '#9aa0a6', roughness: 0.45, metalness: 0.45, texture: 'metal', scale: 1 },
  gold: { color: '#e0b040', roughness: 0.35, metalness: 0.5, texture: 'gold', scale: 1.5 },
  crystal: { color: '#c060d0', roughness: 0.1, flatShading: true, texture: 'crystal', scale: 1 },
  // T39 resources: gems share one neutral facet texture
  'gem-red': { color: '#e03040', roughness: 0.15, flatShading: true, texture: 'facets', scale: 2, tinted: true, emissive: '#400810', emissiveIntensity: 0.5 },
  'gem-green': { color: '#30c060', roughness: 0.15, flatShading: true, texture: 'facets', scale: 2, tinted: true, emissive: '#083010', emissiveIntensity: 0.5 },
  'gem-blue': { color: '#3070e0', roughness: 0.15, flatShading: true, texture: 'facets', scale: 2, tinted: true, emissive: '#081840', emissiveIntensity: 0.5 },
  'gem-yellow': { color: '#f0c830', roughness: 0.15, flatShading: true, texture: 'facets', scale: 2, tinted: true, emissive: '#302408', emissiveIntensity: 0.5 },
  sulfur: { color: '#e0c030', roughness: 0.9, texture: 'sulfur', scale: 1.5 },
  // T38 vegetation
  petals: { color: '#8a6ab0', roughness: 0.9, texture: 'petals', scale: 3 },
  mushroom: { color: '#a0602e', roughness: 0.8, texture: 'mushroom', scale: 2.5 },
  soil: { color: '#6e5234', roughness: 1, texture: 'soil', scale: 1.2 },
  fire: { color: '#ff9a30', roughness: 1, emissive: '#ff7a10', emissiveIntensity: 2.2 },
  // T40 buildings: dark openings (mine portals, doors, windows), still water, owner flags (tinted per player)
  shadow: { color: '#141210', roughness: 1 },
  'water-still': { color: '#2a5a80', roughness: 0.08, metalness: 0.2 },
  flag: { color: '#d8d8d8', roughness: 0.9, doubleSide: true },
  placeholder: { color: '#b0a890', roughness: 1 },
  // T61 landmarks: turning windmill sails and water wheels (untextured, so nothing swims), monolith portals
  sail: { color: '#e2d8c2', roughness: 0.95, doubleSide: true },
  wheel: { color: '#7a5a3a', roughness: 0.9 },
  portal: { color: '#7ab8ff', roughness: 0.2, emissive: '#3a8aff', emissiveIntensity: 1.6 },
  // T63 towns: faction roofs and masonry (neutral textures tinted per faction)
  'roof-slate': { color: '#5a6e96', roughness: 0.7, texture: 'shingles', scale: 1, tinted: true },
  'roof-green': { color: '#5a8a46', roughness: 0.8, texture: 'shingles', scale: 1, tinted: true },
  'roof-thatch': { color: '#a08a52', roughness: 1, texture: 'shingles', scale: 2, tinted: true },
  'roof-dark': { color: '#4a4456', roughness: 0.75, texture: 'shingles', scale: 1, tinted: true },
  marble: { color: '#eeece6', roughness: 0.5, texture: 'ashlar', scale: 0.8, tinted: true },
  'ashlar-warm': { color: '#d4c49c', roughness: 0.9, texture: 'ashlar', scale: 0.8, tinted: true },
  'ashlar-dark': { color: '#6a5a7e', roughness: 0.85, texture: 'ashlar', scale: 0.8, tinted: true },
  'ashlar-red': { color: '#7a3a2c', roughness: 0.9, texture: 'ashlar', scale: 0.8, tinted: true },
  mud: { color: '#9a7a52', roughness: 1, texture: 'plaster', scale: 1.5, tinted: true },
  // T41 creatures: neutral grain tinted per material (skin, hides, bone, cloth), scales, wing membranes
  skin: { color: '#d8a47e', roughness: 0.8, texture: 'plaster', scale: 2, tinted: true },
  hide: { color: '#8a5a36', roughness: 0.9, texture: 'plaster', scale: 2.5, tinted: true },
  'hide-light': { color: '#d6ccb8', roughness: 0.9, texture: 'plaster', scale: 2.5, tinted: true },
  'hide-dark': { color: '#3e3634', roughness: 0.85, texture: 'plaster', scale: 2.5, tinted: true },
  scales: { color: '#4f8a40', roughness: 0.5, flatShading: true, texture: 'facets', scale: 4, tinted: true },
  bone: { color: '#e4dcc4', roughness: 0.7, texture: 'plaster', scale: 2, tinted: true },
  cloth: { color: '#8a3a30', roughness: 0.95, texture: 'plaster', scale: 3, tinted: true },
  membrane: { color: '#6a3a34', roughness: 0.8, doubleSide: true },
  feathers: { color: '#ece6d6', roughness: 0.9, doubleSide: true },
  // T42 landscape features: glowing lava, floating kelp, cacti, dune sand
  lava: { color: '#ff7a1a', roughness: 0.6, texture: 'lava-rock', scale: 1.2, tinted: true, emissive: '#ff4a08', emissiveIntensity: 1.3 },
  kelp: { color: '#3f7a2c', roughness: 0.8, texture: 'leaves', scale: 3, tinted: true, doubleSide: true },
  cactus: { color: '#b4c8a2', roughness: 0.75, texture: 'plaster', scale: 3, tinted: true },
  sand: { color: '#dcb67c', roughness: 1, texture: 'plaster', scale: 2.5, tinted: true },
};

export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];

/**
 * Micro relief strength per material (T52): the triplanar texture's luminance acts as a height map for a
 * screen-space bump (bark furrows, stone grain, roof tiles). Missing = 0 (smooth: gems, crystal, metal-like flats).
 */
export const BUMP: Partial<Record<MaterialKey, number>> = {
  stone: 1, 'stone-dark': 1, 'stone-rust': 1, 'sand-stone': 1, 'lava-rock': 1.2, bark: 1.6, wood: 0.9, plaster: 0.6,
  'roof-tiles': 1.1, metal: 0.3, gold: 0.25, moss: 0.9, snow: 0.35, leaves: 0.8, needles: 0.8, 'leaves-dead': 0.8,
  'leaves-autumn': 0.8, 'needles-snow': 0.6, soil: 0.9, sulfur: 0.6, mushroom: 0.3, petals: 0.3, skin: 0.2, hide: 0.45,
  'hide-light': 0.45, 'hide-dark': 0.45, bone: 0.3, cloth: 0.5, cactus: 0.5, sand: 0.5, lava: 0.6,
  'roof-slate': 1.1, 'roof-green': 1.1, 'roof-thatch': 1.2, 'roof-dark': 1.1, marble: 0.6, 'ashlar-warm': 0.9, 'ashlar-dark': 0.9,
  'ashlar-red': 0.9, mud: 0.7,
};

/** Translucent foliage materials (T52) besides the leaf cards. */
const FOLIAGE = new Set<MaterialKey>(['leaves', 'needles', 'leaves-dead', 'leaves-autumn', 'needles-snow', 'kelp', 'petals']);
export const isTranslucent = (key: MaterialKey) => FOLIAGE.has(key) || !!MATERIALS[key].translucent;

/** Crowns and needles that sway in the wind (T58); kelp and petals stay still. */
export const WIND_FOLIAGE = new Set<MaterialKey>(['leaves', 'needles', 'leaves-dead', 'leaves-autumn', 'needles-snow', 'leaf-card', 'leaf-card-autumn', 'leaf-card-dead']);

const textures = new Map<TextureKind, DataTexture>();

/** Shared GPU texture of a kind (generated on first request, ~10–20 ms at 256 px). */
export function textureOf(kind: TextureKind): DataTexture {
  let t = textures.get(kind);
  if (!t) {
    const { size, data } = generateTexture(kind);
    t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    textures.set(kind, t);
  }
  return t;
}

/** Triplanar sampling of `hwvMap` in object space, replacing the UV-based map chunk. */
function applyTriplanar(m: MeshStandardMaterial, tex: DataTexture, scale: number, bump: number): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hwvMap = { value: tex };
    shader.uniforms.hwvTexScale = { value: scale };
    shader.uniforms.hwvBumpScale = { value: bump * BUMP_SCALE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 hwvObjPos;\nvarying vec3 hwvObjNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nhwvObjPos = transformed;\nhwvObjNormal = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 hwvObjPos;\nvarying vec3 hwvObjNormal;\nuniform sampler2D hwvMap;\nuniform float hwvTexScale;\nuniform float hwvBumpScale;\n${BUMP_GLSL}`,
      )
      .replace(
        '#include <map_fragment>',
        `{
          vec3 w = pow(abs(normalize(hwvObjNormal)), vec3(4.0));
          w /= (w.x + w.y + w.z);
          vec3 p = hwvObjPos * hwvTexScale;
          vec4 tx = texture2D(hwvMap, vec2(p.z, -p.y));
          vec4 ty = texture2D(hwvMap, p.xz);
          vec4 tz = texture2D(hwvMap, vec2(p.x, -p.y));
          vec4 tc = tx * w.x + ty * w.y + tz * w.z;
          diffuseColor *= tc;
          hwvLum = dot(tc.rgb, vec3(0.3, 0.55, 0.15));
        }`,
      )
      // texture luminance: darker grooves are rougher, light raised parts a little smoother
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * mix(1.15, 0.85, hwvLum), 0.04, 1.0);')
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif (hwvBumpScale > 0.0) normal = hwvBump(-vViewPosition, normal, hwvLum, hwvBumpScale * (1.0 - smoothstep(8.0, 24.0, length(vViewPosition))));',
      )
      .replace('void main() {', 'void main() {\n  float hwvLum = 0.5;');
  };
  m.customProgramCacheKey = () => (bump > 0 ? 'hwv-triplanar-b' : 'hwv-triplanar');
}

import { withOcclusion } from './ao.ts';
import { BUMP_GLSL, injectFlicker, injectSpin, injectTranslucency, injectWind } from './shading.ts';
import { generateLeafCard } from './textures.ts';

/** Bump strength per unit of `BUMP` (luminance is the height; derivatives are per pixel). */
export const BUMP_SCALE = 0.35;

let leafCard: DataTexture | undefined;
/** Shared alpha leaf card texture (T52). */
export function leafCardTexture(): DataTexture {
  if (!leafCard) {
    const { size, data } = generateLeafCard();
    leafCard = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    leafCard.colorSpace = SRGBColorSpace;
    leafCard.magFilter = LinearFilter;
    leafCard.minFilter = LinearMipmapLinearFilter;
    leafCard.generateMipmaps = true;
    leafCard.needsUpdate = true;
  }
  return leafCard;
}

/** Mean sRGB colour of a texture kind, so cards match the crown blobs they sit on. */
function meanColor(kind: TextureKind): Color {
  const d = textureOf(kind).image.data as Uint8Array;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) (r += d[i]), (g += d[i + 1]), (b += d[i + 2]);
  const n = (d.length / 4) * 255;
  // the card texture is light grey (~0.8): brighten so the product matches the crown
  return new Color().setRGB(Math.min(1, (r / n) * 1.2), Math.min(1, (g / n) * 1.2), Math.min(1, (b / n) * 1.2), SRGBColorSpace);
}

/** Chains an extra shader patch onto a material (keeps earlier patches and extends the cache key). */
function chain(m: MeshStandardMaterial, key: string, patch: (s: Parameters<Material['onBeforeCompile']>[0]) => void): void {
  const prev = m.onBeforeCompile.bind(m);
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    patch(shader);
  };
  m.customProgramCacheKey = () => `${prevKey()}|${key}`;
}

export class MaterialLibrary {
  private materials = new Map<string, Material>();

  /** Shared material for a key; `tint` (CSS colour) makes a separate tinted copy (e.g. placeholder categories). */
  get(key: MaterialKey, tint?: string): Material {
    const id = tint ? `${key}#${tint}` : key;
    let m = this.materials.get(id);
    if (!m) {
      m = createMaterial(key, tint);
      this.materials.set(id, m);
    }
    return m;
  }

  /** Disposes materials; shared textures stay cached for the next scene. */
  dispose(): void {
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
  }
}

export function createMaterial(key: MaterialKey, tint?: string): MeshStandardMaterial {
  const d = MATERIALS[key];
  const m = new MeshStandardMaterial({
    color: new Color(tint ?? (d.texture && !d.tinted ? '#ffffff' : d.color)),
    roughness: d.roughness,
    metalness: d.metalness ?? 0,
    flatShading: d.flatShading ?? false,
    side: d.doubleSide ? DoubleSide : FrontSide,
  });
  if (d.emissive) {
    m.emissive = new Color(d.emissive);
    m.emissiveIntensity = d.emissiveIntensity ?? 0.6;
  }
  if (d.texture) applyTriplanar(m, textureOf(d.texture), d.scale ?? 1, BUMP[key] ?? 0);
  if (d.card) {
    m.map = leafCardTexture();
    m.alphaTest = 0.5;
    if (!tint) m.color = meanColor(d.card);
  }
  if (isTranslucent(key)) chain(m, 'hwv-leaf', injectTranslucency);
  // animation (T58): foliage sways, flags wave, fire flickers, lava pulses
  if (WIND_FOLIAGE.has(key)) chain(m, 'hwv-wind', (s) => injectWind(s, 'foliage'));
  if (key === 'flag') chain(m, 'hwv-flag', (s) => injectWind(s, 'flag'));
  if (key === 'fire' || key === 'lava') chain(m, `hwv-${key}`, (s) => injectFlicker(s, key));
  if (key === 'sail' || key === 'wheel') chain(m, `hwv-spin-${key}`, (s) => injectSpin(s, key === 'sail' ? 0.9 : 0.6));
  // baked ambient occlusion from the geometry's `occlusion` attribute (T50); none = unoccluded
  return withOcclusion(m);
}
