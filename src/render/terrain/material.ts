/**
 * Procedural terrain material (T32): MeshStandardMaterial whose albedo is computed in the shader from
 * - a tile map (1 texel per tile: terrain id, road type) → smooth blend of the 4 nearest tiles' terrains,
 *   with a slightly warped border so transitions do not follow the grid,
 * - per-terrain procedural patterns (value noise),
 * - a road/river mask (canvas, 16 px per tile) drawn from `networkSegments` → road bands and wet river banks.
 * Lighting and fog stay three.js's own.
 * T51 (PBR v2): per-terrain surface height, roughness and micro relief (screen-space bump), height-based blending between
 * terrains, large-scale variation against repetition, rock with triplanar pattern on steep slopes. All procedural in the shader.
 */
import * as THREE from 'three';
import { templateFootprint, type World } from '../../model/world.ts';
import { lakeTiles, tileOrEdge } from './heightmap.ts';
import { makeCanvas } from '../assets.ts';
import type { TileRect } from './heightmap.ts';
import { networkSegments } from './network.ts';
import { withOcclusion } from '../models/ao.ts';
import { BUMP_GLSL } from '../models/shading.ts';

/** Pixels per tile of the road/river mask. */
export const MASK_PX = 16;
/** Road band half-width in tiles. */
export const ROAD_HALF_WIDTH = 0.2;

/** Ground overlays (T62) in the tile map's alpha: magic plains 46 → 1, cursed ground 21 → 2. */
export const OVERLAY: Readonly<Record<number, number>> = { 46: 1, 21: 2 };
/**
 * Area of an overlay object: its passable templates carry no footprint, so the tiles the sprite usually covers —
 * at least 3 × 2 ending at the anchor (bottom-right) — stand in for it.
 */
export const OVERLAY_MIN = { w: 3, h: 2 };

/** Overlay code by tile key `y * 65536 + x` for level `z` near the rectangle. */
export function overlayTiles(world: World, rect: TileRect): Map<number, number> {
  const out = new Map<number, number>();
  for (const o of world.objects) {
    const code = OVERLAY[o.template.objClass];
    if (code === undefined || o.z !== rect.z) continue;
    if (o.x < rect.x0 - 2 || o.y < rect.y0 - 2 || o.x > rect.x0 + rect.w + 10 || o.y > rect.y0 + rect.h + 8) continue;
    const f = templateFootprint(o.template);
    const w = Math.max(f.w, OVERLAY_MIN.w), h = Math.max(f.h, OVERLAY_MIN.h);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) out.set((o.y - dy) * 65536 + (o.x - dx), code);
  }
  return out;
}

/**
 * Tile map texture: R = terrain id (off the map: the edge tile's; 255 = none; lake objects show sea bed), G = road
 * type, B = river type, A = ground overlay (`OVERLAY`, 0 = none). One texel per tile, 1-tile margin.
 */
export function tileMapTexture(world: World, rect: TileRect): { texture: THREE.DataTexture; x0: number; y0: number; w: number; h: number } {
  const x0 = rect.x0 - 1;
  const y0 = rect.y0 - 1;
  const w = rect.w + 2;
  const h = rect.h + 2;
  const data = new Uint8Array(w * h * 4);
  const lakes = lakeTiles(world, rect);
  const overlays = overlayTiles(world, rect);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // off the map the edge tile's terrain continues (T54)
      const t = tileOrEdge(world, x0 + x, y0 + y, rect.z)?.tile;
      const o = (y * w + x) * 4;
      const key = (y0 + y) * 65536 + x0 + x;
      data[o] = t ? (lakes.has(key) ? 8 : t.terrain) : 255;
      data[o + 1] = t ? t.road : 0;
      data[o + 2] = t ? t.river : 0;
      data[o + 3] = overlays.get(key) ?? 0;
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
varying vec3 hwvWorldNormal;

// One terrain sample (T51): albedo (sRGB), surface height 0–1 for height-based blending and bump, roughness, glow (lava)
struct HwvSurf { vec3 c; float h; float r; float g; };

HwvSurf hwvSurf(vec3 c, float h, float r) { HwvSurf s; s.c = c; s.h = h; s.r = r; s.g = 0.0; return s; }

// rock pattern seen from the three axes (steep slopes: mountain walls), sRGB
vec3 hwvRockColor(vec3 w, vec3 n, vec3 tint, out float h) {
  vec3 b = pow(abs(n), vec3(4.0)); b /= b.x + b.y + b.z;
  float nx = hwvFbm(w.zy * 1.3), ny = hwvFbm(w.xz * 1.3), nz = hwvFbm(w.xy * 1.3);
  float strata = 0.5 + 0.5 * sin(w.y * 7.0 + hwvNoise(w.xz * 0.8) * 4.0);
  h = nx * b.x + ny * b.y + nz * b.z;
  return tint * (0.75 + 0.35 * h) * (0.9 + 0.12 * strata);
}

HwvSurf hwvTerrain(int id, vec2 p) {
  float macro = hwvFbm(p * 0.13 + 31.0);           // large patches against visible repetition
  float n1 = hwvFbm(p * 0.9);
  float n2 = hwvFbm(p * 4.0);
  float n3 = hwvNoise(p * 18.0);
  float n4 = hwvNoise(p * 37.0);
  if (id == 0) { // dirt: clods and pebbles
    float peb = smoothstep(0.8, 0.86, hwvNoise(p * 26.0)) * step(0.45, n2);
    vec3 c = mix(vec3(0.43, 0.32, 0.20), vec3(0.55, 0.42, 0.27), n1) * (0.85 + 0.3 * n3) * (0.9 + 0.2 * macro);
    c = mix(c, vec3(0.46, 0.41, 0.34), peb * 0.6);
    return hwvSurf(c, 0.35 + 0.25 * n2 + 0.35 * peb, 0.92);
  }
  if (id == 1) { // sand: wind ripples
    float rip = 0.5 + 0.5 * sin(p.x * 9.0 + p.y * 3.0 + n2 * 6.0);
    vec3 c = mix(vec3(0.84, 0.75, 0.54), vec3(0.76, 0.66, 0.44), n1) * (0.95 + 0.05 * rip) * (0.94 + 0.12 * macro);
    return hwvSurf(c, 0.2 + 0.15 * rip + 0.1 * n3, 0.88);
  }
  if (id == 2) { // grass: blades (fine noise), clover patches, dry spots
    vec3 c = mix(mix(vec3(0.22, 0.45, 0.15), vec3(0.36, 0.55, 0.20), n1), vec3(0.48, 0.55, 0.25), smoothstep(0.62, 0.8, n2));
    c = mix(c, vec3(0.42, 0.46, 0.22), smoothstep(0.55, 0.85, macro) * 0.6);
    c *= 0.8 + 0.25 * n3 + 0.12 * n4;
    return hwvSurf(c, 0.55 + 0.3 * n4 + 0.15 * n3, 0.95);
  }
  if (id == 3) { // snow: soft drifts, slightly glossy crust
    vec3 c = mix(vec3(0.93, 0.95, 0.97), vec3(0.82, 0.87, 0.93), n2 * 0.8 + macro * 0.3);
    return hwvSurf(c, 0.6 + 0.2 * n1 + 0.05 * n3, 0.62);
  }
  if (id == 4) { // swamp: moss and wet dark pools
    float pool = smoothstep(0.6, 0.7, n2);
    vec3 c = mix(mix(vec3(0.25, 0.32, 0.19), vec3(0.34, 0.37, 0.22), n1), vec3(0.12, 0.17, 0.15), pool) * (0.9 + 0.2 * macro);
    return hwvSurf(c, mix(0.5 + 0.3 * n3, 0.05, pool), mix(0.9, 0.25, pool));
  }
  if (id == 5) { // rough: dry earth with stones
    float stone = step(0.78, n3);
    vec3 c = mix(mix(vec3(0.54, 0.46, 0.31), vec3(0.63, 0.54, 0.38), n1), vec3(0.45, 0.43, 0.40), stone) * (0.9 + 0.2 * macro);
    return hwvSurf(c, 0.35 + 0.2 * n2 + 0.4 * stone, 0.9);
  }
  if (id == 6) { // subterranean: packed earth
    vec3 c = mix(vec3(0.29, 0.24, 0.19), vec3(0.37, 0.31, 0.24), n1) * (0.85 + 0.3 * n3) * (0.9 + 0.2 * macro);
    return hwvSurf(c, 0.4 + 0.3 * n2, 0.9);
  }
  if (id == 7) { // lava: dark crust, glowing cracks
    HwvSurf s = hwvSurf(mix(vec3(0.16, 0.13, 0.12), vec3(0.24, 0.19, 0.16), n1), 0.6 + 0.3 * n3, 0.75);
    s.g = smoothstep(0.035, 0.0, abs(n2 - 0.5)) * (0.6 + 0.4 * n1);
    s.h -= s.g * 0.5;
    return s;
  }
  if (id == 8) return hwvSurf(mix(vec3(0.55, 0.50, 0.36), vec3(0.30, 0.40, 0.36), n1), 0.3 + 0.2 * n2, 0.7); // sea bed
  if (id == 9) return hwvSurf(mix(vec3(0.10, 0.10, 0.10), vec3(0.18, 0.17, 0.16), n1), 0.5 + 0.4 * n2, 0.85); // rock
  if (id == 10) { // highlands (HotA, T84): olive heath with heather patches, moss and grey stone showing through
    float heather = smoothstep(0.58, 0.74, hwvFbm(p * 1.6 + 7.0)) * (0.6 + 0.4 * n3);
    float stone = smoothstep(0.74, 0.8, n2) * step(0.5, macro);
    vec3 c = mix(vec3(0.33, 0.40, 0.21), vec3(0.45, 0.47, 0.27), n1) * (0.82 + 0.22 * n3 + 0.1 * n4);
    c = mix(c, vec3(0.42, 0.29, 0.36), heather * 0.7);
    c = mix(c, vec3(0.30, 0.36, 0.18), smoothstep(0.35, 0.15, macro) * 0.5);
    c = mix(c, vec3(0.50, 0.50, 0.47) * (0.8 + 0.3 * n4), stone);
    return hwvSurf(c, 0.5 + 0.25 * n4 + 0.35 * stone + 0.1 * heather, mix(0.93, 0.8, stone));
  }
  if (id == 11) { // wasteland (HotA, T84): parched ochre earth, polygon cracks, pale dust, scattered grit
    float cells = abs(hwvNoise(p * 2.3) - hwvNoise(p * 2.3 + 41.0));
    float crack = smoothstep(0.03, 0.0, cells) * smoothstep(0.3, 0.6, n2) * 0.75;
    float dust = smoothstep(0.5, 0.8, macro + 0.2 * n1);
    vec3 c = mix(vec3(0.55, 0.38, 0.25), vec3(0.64, 0.48, 0.32), n1) * (0.88 + 0.18 * n3);
    c = mix(c, vec3(0.72, 0.62, 0.48), dust * 0.4);
    c = mix(c, vec3(0.48, 0.42, 0.36), smoothstep(0.82, 0.88, n4) * 0.5);
    c = mix(c, c * 0.45, crack);
    return hwvSurf(c, 0.45 + 0.15 * n2 - 0.3 * crack, 0.95);
  }
  return hwvSurf(vec3(0.03), 0.0, 1.0);                                                                   // off the map
}

float hwvOverlay(ivec2 t) { return floor(texelFetch(hwvTiles, clamp(t, ivec2(0), ivec2(hwvTileRect.zw) - 1), 0).a * 255.0 + 0.5); }
int hwvTile(ivec2 t) { return int(texelFetch(hwvTiles, clamp(t, ivec2(0), ivec2(hwvTileRect.zw) - 1), 0).r * 255.0 + 0.5); }

// rock tint of steep slopes per terrain (sandstone in the desert, dark basalt on lava, grey elsewhere)
vec3 hwvSlopeTint(int id) {
  if (id == 1) return vec3(0.72, 0.58, 0.40);
  if (id == 7) return vec3(0.20, 0.17, 0.16);
  if (id == 6) return vec3(0.33, 0.29, 0.25);
  if (id == 11) return vec3(0.62, 0.45, 0.32); // red-brown cliffs of the wasteland
  if (id == 10) return vec3(0.46, 0.46, 0.44); // grey granite of the highlands
  return vec3(0.50, 0.48, 0.45);
}

float hwvRough;  // roughness of the blended surface, read by the roughness chunk
float hwvHeight; // surface height, for the bump

vec3 hwvAlbedo(vec2 p, out vec3 glowColor) {
  // warp the sampling point a little so borders between terrains are not straight grid lines
  vec2 q = p + (vec2(hwvNoise(p * 1.7), hwvNoise(p * 1.7 + 17.0)) - 0.5) * 0.45;
  vec2 u = q - hwvTileRect.xy - 0.5;
  ivec2 i0 = ivec2(floor(u));
  vec2 f = smoothstep(0.1, 0.9, fract(u));
  int t00 = hwvTile(i0), t10 = hwvTile(i0 + ivec2(1, 0)), t01 = hwvTile(i0 + ivec2(0, 1)), t11 = hwvTile(i0 + ivec2(1, 1));
  HwvSurf s00 = hwvTerrain(t00, p), s10 = hwvTerrain(t10, p), s01 = hwvTerrain(t01, p), s11 = hwvTerrain(t11, p);
  // height-based blending: where two terrains meet, the higher surface wins (grass grows between stones, sand fills hollows)
  vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  vec4 hh = vec4(s00.h, s10.h, s01.h, s11.h) * 0.5 + w;
  float top = max(max(hh.x, hh.y), max(hh.z, hh.w)) - 0.18;
  vec4 b = max(hh - top, 0.0);
  b /= b.x + b.y + b.z + b.w;
  vec3 c = s00.c * b.x + s10.c * b.y + s01.c * b.z + s11.c * b.w;
  float glow = s00.g * b.x + s10.g * b.y + s01.g * b.z + s11.g * b.w;
  hwvRough = s00.r * b.x + s10.r * b.y + s01.r * b.z + s11.r * b.w;
  hwvHeight = s00.h * b.x + s10.h * b.y + s01.h * b.z + s11.h * b.w;

  // steep slopes show rock (mountain walls, river cuts); snow and grass stay on flats
  vec3 n = normalize(hwvWorldNormal);
  int main = b.x >= max(b.y, max(b.z, b.w)) ? t00 : b.y >= max(b.z, b.w) ? t10 : b.z >= b.w ? t01 : t11;
  float slope = smoothstep(0.42, 0.62, 1.0 - n.y + (hwvNoise(p * 3.0) - 0.5) * 0.12);
  if (slope > 0.0 && main != 8) {
    float rh;
    vec3 rock = hwvRockColor(hwvWorld, n, hwvSlopeTint(main), rh);
    c = mix(c, rock, slope);
    hwvRough = mix(hwvRough, 0.82, slope);
    hwvHeight = mix(hwvHeight, rh, slope);
    glow *= 1.0 - slope;
  }

  // roads and river banks from the mask
  vec2 m = texture(hwvMask, (p - hwvMaskRect.xy) / hwvMaskRect.zw).rg;
  float edge = (hwvNoise(p * 9.0) - 0.5) * 0.35;
  float wet = smoothstep(0.05, 0.6, m.g + edge * 0.5);
  c *= mix(1.0, 0.62, wet);
  hwvRough = mix(hwvRough, 0.35, wet);
  float road = smoothstep(0.35, 0.65, m.r + edge);
  if (road > 0.0) {
    int rt = int(texelFetch(hwvTiles, clamp(ivec2(floor(p - vec2(0.0, 0.5) - hwvTileRect.xy)), ivec2(0), ivec2(hwvTileRect.zw) - 1), 0).g * 255.0 + 0.5);
    float rn = hwvNoise(p * 14.0);
    float cell = step(0.12, fract(p.x * 7.0)) * step(0.12, fract(p.y * 7.0));
    vec3 rc = rt == 3 ? mix(vec3(0.42), vec3(0.52, 0.5, 0.47), step(0.5, hwvNoise(floor(p * 7.0)))) * (0.8 + 0.2 * cell)  // cobblestone
            : rt == 2 ? mix(vec3(0.55, 0.53, 0.48), vec3(0.66, 0.64, 0.58), rn)                                // gravel
            : mix(vec3(0.50, 0.38, 0.24), vec3(0.60, 0.47, 0.30), rn);                                          // dirt road
    float rhgt = rt == 3 ? 0.3 + 0.4 * cell : 0.3 + 0.3 * rn;
    c = mix(c, rc, road);
    hwvRough = mix(hwvRough, rt == 3 ? 0.7 : 0.9, road);
    hwvHeight = mix(hwvHeight, rhgt, road);
    glow *= 1.0 - road;
  }
  glowColor = hwvLin(vec3(1.0, 0.38, 0.08)) * glow * 2.5;

  // ground overlays (T62): magic plains glitter violet, cursed ground is drained of colour with dark cracks
  vec2 ou = p - hwvTileRect.xy - 0.5;
  ivec2 o0 = ivec2(floor(ou));
  vec2 of = smoothstep(0.0, 1.0, fract(ou));
  vec4 oa = vec4(hwvOverlay(o0), hwvOverlay(o0 + ivec2(1, 0)), hwvOverlay(o0 + ivec2(0, 1)), hwvOverlay(o0 + ivec2(1, 1)));
  vec4 ow = vec4((1.0 - of.x) * (1.0 - of.y), of.x * (1.0 - of.y), (1.0 - of.x) * of.y, of.x * of.y);
  float oedge = (hwvNoise(p * 2.3) - 0.5) * 0.5;
  float magic = smoothstep(0.3, 0.7, dot(ow, vec4(equal(oa, vec4(1.0)))) + oedge);
  float curse = smoothstep(0.3, 0.7, dot(ow, vec4(equal(oa, vec4(2.0)))) + oedge);
  if (magic > 0.0) {
    c = mix(c, c * vec3(0.85, 0.8, 1.2) + vec3(0.04, 0.02, 0.08), magic);
    float spark = step(0.96, hwvNoise(floor(p * 24.0) + 3.0)) * step(0.5, hwvNoise(p * 24.0));
    glowColor += hwvLin(vec3(0.7, 0.6, 1.0)) * spark * magic * 1.5;
  }
  if (curse > 0.0) {
    float lum = dot(c, vec3(0.3, 0.55, 0.15));
    float crack = 0.4 + 0.6 * smoothstep(0.0, 0.04, abs(hwvNoise(p * 3.1) - 0.5));
    c = mix(c, vec3(lum) * vec3(0.62, 0.56, 0.6) * crack, curse * 0.85);
    hwvRough = mix(hwvRough, 0.95, curse);
  }
  return hwvLin(c);
}

${BUMP_GLSL}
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
      .replace('#include <common>', '#include <common>\nvarying vec3 hwvWorld;\nvarying vec3 hwvWorldNormal;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nhwvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nhwvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_TERRAIN}`)
      .replace('#include <map_fragment>', 'vec3 hwvGlow;\ndiffuseColor.rgb *= hwvAlbedo(hwvWorld.xz, hwvGlow);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hwvRough;')
      // micro relief from the surface height (pebbles, ripples, stones), fading with distance against shimmering
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = hwvBump(-vViewPosition, normal, hwvHeight, 0.06 * (1.0 - smoothstep(6.0, 18.0, length(vViewPosition))));',
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hwvGlow;');
  };
  mat.customProgramCacheKey = () => 'hwv-terrain-3';
  return withOcclusion(mat);
}
