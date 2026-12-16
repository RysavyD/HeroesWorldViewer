/**
 * Material library: MaterialKey → shared THREE material.
 * Until T34 (procedural textures) every key is a plain coloured MeshStandardMaterial.
 */
import { Color, MeshStandardMaterial, type Material } from 'three';
import type { MaterialKey } from './types.ts';

const BASE: Record<MaterialKey, { color: string; roughness: number; metalness?: number; flatShading?: boolean }> = {
  stone: { color: '#8a8378', roughness: 0.95, flatShading: true },
  'stone-dark': { color: '#625c55', roughness: 0.95, flatShading: true },
  'sand-stone': { color: '#c2a273', roughness: 0.95, flatShading: true },
  bark: { color: '#5a4230', roughness: 1 },
  leaves: { color: '#3f7a2c', roughness: 0.9 },
  needles: { color: '#2b5a34', roughness: 0.9 },
  'leaves-dead': { color: '#7a6a45', roughness: 1 },
  wood: { color: '#8a6440', roughness: 0.9 },
  plaster: { color: '#d8cdb8', roughness: 0.95 },
  'roof-tiles': { color: '#9a4a32', roughness: 0.8 },
  metal: { color: '#9aa0a6', roughness: 0.4, metalness: 0.8 },
  gold: { color: '#e0b040', roughness: 0.3, metalness: 1 },
  crystal: { color: '#c060d0', roughness: 0.1 },
  placeholder: { color: '#b0a890', roughness: 1 },
};

export class MaterialLibrary {
  private materials = new Map<string, Material>();

  /** Shared material for a key; `tint` (CSS colour) makes a separate tinted copy (e.g. placeholder categories). */
  get(key: MaterialKey, tint?: string): Material {
    const id = tint ? `${key}#${tint}` : key;
    let m = this.materials.get(id);
    if (!m) {
      const b = BASE[key];
      m = new MeshStandardMaterial({
        color: new Color(tint ?? b.color),
        roughness: b.roughness,
        metalness: b.metalness ?? 0,
        flatShading: b.flatShading ?? false,
      });
      this.materials.set(id, m);
    }
    return m;
  }

  dispose(): void {
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
  }
}
