/**
 * Procedural terrain material (T32): MeshStandardMaterial whose albedo is computed in the shader from
 * - a tile map (1 texel per tile: terrain id, road type) → smooth blend of the 4 nearest tiles' terrains,
 *   with a slightly warped border so transitions do not follow the grid,
 * - per-terrain procedural patterns (value noise),
 * - a road/river mask (canvas, 16 px per tile) drawn from `networkSegments` → road bands and wet river banks.
 * Lighting and fog stay three.js's own. M4 replaces the colours with PBR textures.
 */
import * as THREE from 'three';
import { tileAt, type World } from '../../model/world.ts';
import { makeCanvas } from '../assets.ts';
import type { TileRect } from './heightmap.ts';
import { networkSegments } from './network.ts';
import { withOcclusion } from '../models/ao.ts';

/** Pixels per tile of the road/river mask. */
export const MASK_PX = 16;
/** Road band half-width in tiles. */
export const ROAD_HALF_WIDTH = 0.2;

/** Tile map texture: R = terrain id (255 = off the map), G = road type. One texel per tile, 1-tile margin. */
export function tileMapTexture(world: World, rect: TileRect): { texture: THREE.DataTexture; x0: number; y0: number; w: number; h: number } {
  const x0 = rect.x0 - 1;
  const y0 = rect.y0 - 1;
  const w = rect.w + 2;
  const h = rect.h + 2;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tileAt(world, x0 + x, y0 + y, rect.z);
      const o = (y * w + x) * 4;
      data[o] = t ? t.terrain : 255;
      data[o + 1] = t ? t.road : 0;
      data[o + 2] = t ? t.river : 0;
      data[o + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return { texture, x0, y0, w, h };
}

/** Road (R) and river bank (G) mask of `rect`, row 0 = north edge (flipY off). */
export function networkMaskTexture(world: World, rect: TileRect): THREE.Texture {
  const W = rect.w * MASK_PX;
  const H = rect.h * MASK_PX;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const px = (x: number) => (x - rect.x0) * MASK_PX;
  const pz = (z: number) => (z - rect.y0) * MASK_PX;
  const draw = (kind: 'road' | 'river', color: string, half: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * half * MASK_PX;
    ctx.beginPath();
    for (const s of networkSegments(world, rect, kind)) {
      ctx.moveTo(px(s.ax), pz(s.az));
      ctx.lineTo(px(s.bx) + (s.ax === s.bx && s.az === s.bz ? 0.01 : 0), pz(s.bz));
    }
    ctx.stroke();
  };
  draw('road', '#ff0000', ROAD_HALF_WIDTH);
  draw('river', '#00ff00', 0.5);
  const tex = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

const GLSL_NOISE = /* glsl */ `
float hwvHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hwvNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hwvHash(i), hwvHash(i + vec2(1, 0)), u.x), mix(hwvHash(i + vec2(0, 1)), hwvHash(i + vec2(1, 1)), u.x), u.y);
}
float hwvFbm(vec2 p) { return 0.5 * hwvNoise(p) + 0.3 * hwvNoise(p * 2.03 + 7.1) + 0.2 * hwvNoise(p * 4.01 + 3.7); }
vec3 hwvLin(vec3 c) { return pow(c, vec3(2.2)); }
`;

const GLSL_TERRAIN = /* glsl */ `
uniform sampler2D hwvTiles;
uniform vec4 hwvTileRect;   // x0, y0, w, h of the tile map
uniform sampler2D hwvMask;
uniform vec4 hwvMaskRect;   // x0, y0, w, h of the mask in tiles
varying vec3 hwvWorld;

// albedo (sRGB) of terrain \`id\` at point p; glow = lava cracks
vec3 hwvTerrainColor(int id, vec2 p, out float glow) {
  glow = 0.0;
  float n1 = hwvFbm(p * 0.9);
  float n2 = hwvFbm(p * 4.0);
  float n3 = hwvNoise(p * 18.0);
  if (id == 0) return mix(vec3(0.43, 0.32, 0.20), vec3(0.55, 0.42, 0.27), n1) * (0.85 + 0.3 * n3);           // dirt
  if (id == 1) return mix(vec3(0.84, 0.75, 0.54), vec3(0.76, 0.66, 0.44), n1) * (0.95 + 0.05 * sin(p.x * 9.0 + n2 * 6.0)); // sand
  if (id == 2) return mix(mix(vec3(0.22, 0.45, 0.15), vec3(0.36, 0.55, 0.20), n1), vec3(0.48, 0.55, 0.25), smoothstep(0.62, 0.8, n2)) * (0.85 + 0.25 * n3); // grass
  if (id == 3) return mix(vec3(0.93, 0.95, 0.97), vec3(0.80, 0.86, 0.92), n2);                                // snow
  if (id == 4) return mix(mix(vec3(0.25, 0.32, 0.19), vec3(0.34, 0.37, 0.22), n1), vec3(0.14, 0.20, 0.17), smoothstep(0.6, 0.7, n2)); // swamp
  if (id == 5) return mix(mix(vec3(0.54, 0.46, 0.31), vec3(0.63, 0.54, 0.38), n1), vec3(0.45, 0.43, 0.40), step(0.78, n3)); // rough
  if (id == 6) return mix(vec3(0.29, 0.24, 0.19), vec3(0.37, 0.31, 0.24), n1) * (0.85 + 0.3 * n3);           // subterranean
  if (id == 7) { glow = smoothstep(0.035, 0.0, abs(n2 - 0.5)) * (0.6 + 0.4 * n1);                            // lava
                 return mix(vec3(0.16, 0.13, 0.12), vec3(0.24, 0.19, 0.16), n1); }
  if (id == 8) return mix(vec3(0.55, 0.50, 0.36), vec3(0.30, 0.40, 0.36), n1);                                // sea bed
  if (id == 9) return mix(vec3(0.10, 0.10, 0.10), vec3(0.18, 0.17, 0.16), n1);                                // rock
  return vec3(0.03);                                                                                          // off the map
}

int hwvTile(ivec2 t) { return int(texelFetch(hwvTiles, clamp(t, ivec2(0), ivec2(hwvTileRect.zw) - 1), 0).r * 255.0 + 0.5); }

vec3 hwvAlbedo(vec2 p, out vec3 glowColor) {
  // warp the sampling point a little so borders between terrains are not straight grid lines
  vec2 q = p + (vec2(hwvNoise(p * 1.7), hwvNoise(p * 1.7 + 17.0)) - 0.5) * 0.45;
  vec2 u = q - hwvTileRect.xy - 0.5;
  ivec2 i0 = ivec2(floor(u));
  vec2 f = smoothstep(0.2, 0.8, fract(u));
  float g00, g10, g01, g11;
  vec3 c00 = hwvTerrainColor(hwvTile(i0), p, g00);
  vec3 c10 = hwvTerrainColor(hwvTile(i0 + ivec2(1, 0)), p, g10);
  vec3 c01 = hwvTerrainColor(hwvTile(i0 + ivec2(0, 1)), p, g01);
  vec3 c11 = hwvTerrainColor(hwvTile(i0 + ivec2(1, 1)), p, g11);
  vec3 c = mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
  float glow = mix(mix(g00, g10, f.x), mix(g01, g11, f.x), f.y);

  // roads and river banks from the mask
  vec2 m = texture(hwvMask, (p - hwvMaskRect.xy) / hwvMaskRect.zw).rg;
  float edge = (hwvNoise(p * 9.0) - 0.5) * 0.35;
  float wet = smoothstep(0.05, 0.6, m.g + edge * 0.5);
  c *= mix(1.0, 0.62, wet);
  float road = smoothstep(0.35, 0.65, m.r + edge);
  if (road > 0.0) {
    int rt = int(texelFetch(hwvTiles, clamp(ivec2(floor(p - vec2(0.0, 0.5) - hwvTileRect.xy)), ivec2(0), ivec2(hwvTileRect.zw) - 1), 0).g * 255.0 + 0.5);
    float n = hwvNoise(p * 14.0);
    vec3 rc = rt == 3 ? mix(vec3(0.42), vec3(0.52, 0.5, 0.47), step(0.5, hwvNoise(floor(p * 7.0)))) * (0.8 + 0.2 * step(0.12, fract(p.x * 7.0)) * step(0.12, fract(p.y * 7.0)))  // cobblestone
            : rt == 2 ? mix(vec3(0.55, 0.53, 0.48), vec3(0.66, 0.64, 0.58), n)                                // gravel
            : mix(vec3(0.50, 0.38, 0.24), vec3(0.60, 0.47, 0.30), n);                                          // dirt road
    c = mix(c, rc, road);
    glow *= 1.0 - road;
  }
  glowColor = hwvLin(vec3(1.0, 0.38, 0.08)) * glow * 2.5;
  return hwvLin(c);
}
`;

export interface TerrainMaterialInput {
  tiles: ReturnType<typeof tileMapTexture>;
  mask: THREE.Texture;
  rect: TileRect;
}

export function terrainMaterial({ tiles, mask, rect }: TerrainMaterialInput): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  const uniforms = {
    hwvTiles: { value: tiles.texture },
    hwvTileRect: { value: new THREE.Vector4(tiles.x0, tiles.y0, tiles.w, tiles.h) },
    hwvMask: { value: mask },
    hwvMaskRect: { value: new THREE.Vector4(rect.x0, rect.y0, rect.w, rect.h) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 hwvWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nhwvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_TERRAIN}`)
      .replace('#include <map_fragment>', 'vec3 hwvGlow;\ndiffuseColor.rgb *= hwvAlbedo(hwvWorld.xz, hwvGlow);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hwvGlow;');
  };
  mat.customProgramCacheKey = () => 'hwv-terrain-1';
  return withOcclusion(mat);
}
