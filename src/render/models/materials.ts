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
  snow: { color: '#eef3f8', roughness: 0.8, texture: 'snow', scale: 0.8 },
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
function applyTriplanar(m: MeshStandardMaterial, tex: DataTexture, scale: number): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hwvMap = { value: tex };
    shader.uniforms.hwvTexScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 hwvObjPos;\nvarying vec3 hwvObjNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nhwvObjPos = transformed;\nhwvObjNormal = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 hwvObjPos;\nvarying vec3 hwvObjNormal;\nuniform sampler2D hwvMap;\nuniform float hwvTexScale;',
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
          diffuseColor *= tx * w.x + ty * w.y + tz * w.z;
        }`,
      );
  };
  m.customProgramCacheKey = () => 'hwv-triplanar';
}

import { withOcclusion } from './ao.ts';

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
  if (d.texture) applyTriplanar(m, textureOf(d.texture), d.scale ?? 1);
  // baked ambient occlusion from the geometry's `occlusion` attribute (T50); none = unoccluded
  return withOcclusion(m);
}
