/**
 * One place for the look of the 3D scene (M4, docs/RENDER_3D.md "scene/look.ts"): tone mapping, exposure, light
 * intensities and colours. Layers read these values instead of keeping their own constants. No DOM, testable in Node.
 * T47: colours and tone mapping; T48: sun position, sky with sun and clouds, lighting from the sky (IBL). Quality presets: T65.
 */
import * as THREE from 'three';

export type ToneMappingName = 'none' | 'agx' | 'neutral' | 'aces';

export const TONE_MAPPINGS: Record<ToneMappingName, THREE.ToneMapping> = {
  none: THREE.NoToneMapping,
  agx: THREE.AgXToneMapping,
  neutral: THREE.NeutralToneMapping,
  aces: THREE.ACESFilmicToneMapping,
};

/** Light rig of one environment (surface or underground); colours are sRGB strings, intensities as in three.js. */
export interface LightRig {
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  /** Sun colour and intensity; 0 = no sun (underground). */
  sunColor: string;
  sun: number;
  /** Sky dome, fog and water reflection colours. */
  horizon: string;
  zenith: string;
  /** `scene.environmentIntensity` of the sky environment map (IBL, T48); 0 = no environment map. */
  env: number;
  /** Cloud cover 0–1 (0 = clear sky, no clouds drawn). */
  clouds: number;
}

/** Where the sun is: compass azimuth (0 = north, 90 = east, 225 = south-west) and elevation above the horizon, degrees. */
export interface SunPosition {
  azimuth: number;
  elevation: number;
}

export interface LookParams {
  toneMapping: ToneMappingName;
  /** `renderer.toneMappingExposure`; applies to the live view and the export alike. */
  exposure: number;
  /** One parameter for the sun (user decision 2026-12-17: fixed afternoon, a time-of-day slider may come later). */
  sun: SunPosition;
  /** Shadow map size in px (one map over the whole view, computed once per scene, T49); 0 = no shadows. */
  shadowMapSize: number;
  /** Density of scattered grass and pebbles (T53): 1 = default, 0 = off (low quality, M3 look). */
  scatter: number;
  /** Live animation (T58): wind, flags, water, clouds, fire; false = still (low quality, `?anim=0`). */
  animate: boolean;
  /** Bloom strength (T59): glow around what is brighter than white (sun, glints, lava, fire); 0 = no post-processing. */
  bloom: number;
  surface: LightRig;
  underground: LightRig;
}

/** M3 values (no tone mapping), kept for the side-by-side comparison in T47 (`?tone=none`). */
export const M3_LOOK: LookParams = {
  toneMapping: 'none',
  exposure: 1,
  sun: { azimuth: 225, elevation: 45 },
  shadowMapSize: 0,
  scatter: 0,
  animate: true,
  bloom: 0,
  surface: { hemiSky: '#d8e8ff', hemiGround: '#6a5a3a', hemi: 1.5, sunColor: '#fff4e0', sun: 2.2, horizon: '#b9cde0', zenith: '#3d6fb0', env: 0, clouds: 0 },
  underground: { hemiSky: '#a08060', hemiGround: '#302418', hemi: 1.2, sunColor: '#000000', sun: 0, horizon: '#1a140e', zenith: '#050403', env: 0, clouds: 0 },
};

/**
 * Default look. Tone mapping compresses highlights and darkens mid-tones, so light intensities and exposure are
 * raised against M3 to keep materials at their calibrated albedo (T47).
 */
export const DEFAULT_LOOK: LookParams = {
  toneMapping: 'neutral',
  exposure: 1,
  // afternoon from the south-west (shadows in the game fall to the bottom right), a little lower than M3 for longer shadows
  sun: { azimuth: 225, elevation: 40 },
  shadowMapSize: 4096,
  scatter: 1,
  animate: true,
  bloom: 0.35,
  // the sky environment map (T48) takes over part of the hemisphere light's fill; env 0.5 + hemi 0.9: ground as bright as the approved T47 look (measured on the reference views), only slightly cooler
  surface: { ...M3_LOOK.surface, hemi: 0.9, env: 0.5, clouds: 0.45 },
  underground: { ...M3_LOOK.underground },
};

/** Per-tone-mapper starting points (exposure and light), picked on the reference views in T47. */
export const TONE_PRESETS: Record<ToneMappingName, Pick<LookParams, 'exposure'> & { surface?: Partial<LightRig>; underground?: Partial<LightRig> }> = {
  none: { exposure: 1 },
  agx: { exposure: 1 },
  // Neutral keeps the calibrated albedo; 0.85 brings lit and shaded snow out of the highlight compression,
  // and the underground fill is raised against its darker toe (T47, reference views)
  neutral: { exposure: 0.85, underground: { hemi: 1.6 } },
  aces: { exposure: 1 },
};

/** The look for a tone mapper: its preset over the default rig. */
export function lookFor(toneMapping: ToneMappingName): LookParams {
  const base = toneMapping === 'none' ? M3_LOOK : DEFAULT_LOOK;
  const p = TONE_PRESETS[toneMapping];
  return {
    toneMapping,
    exposure: p.exposure,
    sun: { ...base.sun },
    shadowMapSize: base.shadowMapSize,
    scatter: base.scatter,
    animate: base.animate,
    bloom: base.bloom,
    surface: { ...base.surface, ...p.surface },
    underground: { ...base.underground, ...p.underground },
  };
}

/** `?tone=agx|neutral|aces|none&exposure=1.2` for tuning; unknown values fall back to the default. */
export function lookFromParams(params: URLSearchParams): LookParams {
  const tone = params.get('tone');
  const look = lookFor(tone && tone in TONE_MAPPINGS ? (tone as ToneMappingName) : DEFAULT_LOOK.toneMapping);
  const exposure = Number(params.get('exposure'));
  if (params.has('exposure') && exposure > 0 && exposure < 10) look.exposure = exposure;
  const sun = params.get('sun')?.split(',').map(Number);
  if (sun?.length === 2 && sun.every(Number.isFinite) && sun[1] > 0 && sun[1] <= 90) look.sun = { azimuth: ((sun[0] % 360) + 360) % 360, elevation: sun[1] };
  const shadows = Number(params.get('shadows'));
  if (params.has('shadows') && [0, 1024, 2048, 4096, 8192].includes(shadows)) look.shadowMapSize = shadows;
  const grass = Number(params.get('grass'));
  if (params.has('grass') && grass >= 0 && grass <= 3) look.scatter = grass;
  if (params.get('anim') === '0') look.animate = false;
  const bloom = Number(params.get('bloom'));
  if (params.has('bloom') && bloom >= 0 && bloom <= 3) look.bloom = bloom;
  const clouds = Number(params.get('clouds'));
  if (params.has('clouds') && clouds >= 0 && clouds <= 1) look.surface.clouds = clouds;
  return look;
}

/** Unit vector towards the sun in scene axes (+X east, +Y up, +Z south). */
export function sunDirection(sun: SunPosition): [number, number, number] {
  const az = (sun.azimuth * Math.PI) / 180;
  const el = (sun.elevation * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

/** Sun light colour: the rig's colour high up, warmer towards the horizon (below ~35°). */
export function sunColorAt(rig: LightRig, sun: SunPosition): THREE.Color {
  const t = THREE.MathUtils.smoothstep(sun.elevation, 3, 35);
  return new THREE.Color('#ff9a50').lerp(new THREE.Color(rig.sunColor), t);
}

/** JS port of three.js `NeutralToneMapping` (Khronos PBR Neutral) on linear RGB, exposure included. */
export function neutralToneMap(rgb: readonly [number, number, number], exposure = 1): [number, number, number] {
  const start = 0.8 - 0.04;
  const desaturation = 0.15;
  let c = rgb.map((v) => v * exposure) as [number, number, number];
  const x = Math.min(...c);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - offset) as [number, number, number];
  const peak = Math.max(...c);
  if (peak < start) return c;
  const d = 1 - start;
  const newPeak = 1 - (d * d) / (peak + d - start);
  const g = 1 - 1 / (desaturation * (peak - newPeak) + 1);
  return c.map((v) => (v * newPeak) / peak * (1 - g) + newPeak * g) as [number, number, number];
}

/**
 * Linear input that `NeutralToneMapping` turns into `target` (linear) — for colours that must look a given way on screen
 * (sky, fog). Fixed-point iteration over the whole curve (monotonic per channel in this range); round trip checked in tests.
 */
export function invertNeutral(target: readonly [number, number, number], exposure = 1): [number, number, number] {
  let c = [...target] as [number, number, number];
  for (let i = 0; i < 30; i++) {
    const out = neutralToneMap(c, exposure);
    c = c.map((v, k) => Math.max(0, v + (target[k] - out[k]) / exposure)) as [number, number, number];
  }
  return c;
}

/**
 * Sky and fog colours in the rig are what the screen should show. The sky dome, fog and water reflections go through tone
 * mapping like everything else, so for Neutral they are pre-compensated — otherwise its dark-end offset pushes the red of
 * the blue sky to zero and the sky turns deep, saturated blue (T47).
 */
function screenColor(hex: string, look: LookParams): string {
  if (look.toneMapping !== 'neutral') return hex;
  const c = new THREE.Color(hex);
  const [r, g, b] = invertNeutral([c.r, c.g, c.b], look.exposure);
  return '#' + new THREE.Color(r, g, b).getHexString();
}

export function rigFor(look: LookParams, underground: boolean): LightRig {
  const rig = underground ? look.underground : look.surface;
  return { ...rig, horizon: screenColor(rig.horizon, look), zenith: screenColor(rig.zenith, look) };
}
