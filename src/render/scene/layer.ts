import type * as THREE from 'three';
import type { AssetProvider } from '../assets.ts';
import type { Hero, World } from '../../model/world.ts';
import type { InteriorSpec } from '../../model/interior.ts';
import type { Heightfield } from '../terrain/heightmap.ts';
import type { LightRig, SunPosition } from './look.ts';

/** `3d` = 3D models and lit terrain (M3), `2d` = the classic look with upright sprites (billboards). */
export type Look = '2d' | '3d';

export interface ViewOptions {
  look: Look;
  /** Eye height in tiles above the ground. */
  eyeHeight: number;
  /** How many tiles around the hero are built (and where the fog is complete). */
  radius: number;
  pixelated: boolean;
  /** 3D look with game LOD loaded: drape the game's ground texture over the relief instead of procedural terrain (T32). */
  gameTexture?: boolean;
  /** 3D look with game LOD loaded: objects without a model show their game sprite as a billboard, not a placeholder (T30). */
  spriteFallback?: boolean;
  /** Town interior instead of the map (M8, T110): the look is 3D, `radius` is the interior's (`INTERIOR_RADIUS`). */
  interior?: InteriorSpec;
}

/** Default eye height per look: 2D sprites are drawn low, 3D follows docs/RENDER_3D.md (rider on a horse). */
export const EYE_HEIGHT: Record<Look, number> = { '2d': 0.6, '3d': 1.1 };

export const DEFAULT_VIEW: ViewOptions = { look: '3d', eyeHeight: EYE_HEIGHT['3d'], radius: 24, pixelated: true };

export type Viewpoint = Pick<Hero, 'x' | 'y' | 'z'>;

/** Everything a layer needs to build its part of the scene. */
export interface LayerContext {
  world: World;
  viewpoint: Viewpoint;
  assets: AssetProvider;
  opts: ViewOptions;
  /** Viewer position on the ground plane (centre of the viewpoint tile). */
  cx: number;
  cz: number;
  /** Max texture anisotropy of the renderer. */
  anisotropy: number;
  /** Terrain relief (3D look); undefined = flat ground. */
  heightfield?: Heightfield;
  /** Ground height at a world point (0 without relief). */
  heightAt(x: number, z: number): number;
  /** Lights, sky and fog colours of this environment (`scene/look.ts`). */
  rig: LightRig;
  /** Where the sun is (T48). */
  sun: SunPosition;
  /** Shadow map size in px, 0 = no shadows (T49). */
  shadowMapSize: number;
  /** Scattered grass and pebbles density (T53); missing/0 = none. */
  scatter?: number;
  /** Objects up to this distance (tiles) get the `high` model detail (quality preset, T65); default 10. */
  highDetail?: number;
  /** Dynamic underground lights (quality preset, T65); default 8. */
  caveLights?: number;
}

export interface BuiltLayer {
  object: THREE.Object3D;
  dispose(): void;
  /** Counters shown by `?stats` (e.g. objects, placeholders). */
  stats?: Record<string, number>;
  /** Called every frame with the time in seconds (water ripples). */
  update?(time: number): void;
}

/** A part of the scene (terrain, water, objects, billboards…), rebuilt for every viewpoint. */
export type Layer = (ctx: LayerContext) => Promise<BuiltLayer>;

/** Collects GPU resources of a layer so they can be freed together. */
export class Disposer {
  private items: { dispose(): void }[] = [];

  add<T extends { dispose(): void }>(item: T): T {
    this.items.push(item);
    return item;
  }

  dispose(): void {
    for (const d of this.items) d.dispose();
    this.items = [];
  }
}

/** Sky colours (sRGB) of the classic look and the gallery background; the 3D scene takes them from `scene/look.ts`. */
export const SKY = {
  surface: { horizon: '#b9cde0', zenith: '#3d6fb0' },
  underground: { horizon: '#1a140e', zenith: '#050403' },
} as const;

/** Square of tiles built around the viewpoint (ground texture and relief share it). */
export function groundRect(vp: Viewpoint, radius: number): { x0: number; y0: number; w: number; h: number; z: number } {
  const R = Math.round(radius);
  return { x0: vp.x - R, y0: vp.y - R, w: 2 * R + 1, h: 2 * R + 1, z: vp.z };
}

/** True for objects within `radius + margin` tiles of the viewpoint on its level. */
export function nearViewpoint(o: { x: number; y: number; z: number }, vp: Viewpoint, radius: number, margin = 4): boolean {
  return o.z === vp.z && Math.abs(o.x - vp.x) <= radius + margin && Math.abs(o.y - vp.y) <= radius + margin;
}
