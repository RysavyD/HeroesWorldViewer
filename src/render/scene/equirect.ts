/**
 * Equirectangular export (T44): the scene is rendered into six cube faces, one at a time, each into a
 * multisampled 2D render target (three.js cube targets cannot multisample), and every face is then painted
 * into its part of the 2:1 image. Each face is rendered with a one-pixel margin so that linear filtering never
 * reaches the face's border: no seams where faces meet.
 *
 * Fog in three.js is planar (depth along the view axis), which differs between neighbouring faces and draws
 * a seam; `useRadialFog()` switches every material to the distance from the eye instead (also steadier
 * when the live view turns).
 */
import * as THREE from 'three';

export interface CubeFace {
  /** Direction the face camera looks. */
  forward: THREE.Vector3;
  /** Camera up vector (perpendicular to `forward`). */
  up: THREE.Vector3;
}

/** +X, −X, +Y, −Y, +Z, −Z — the order `faceIndex` in the shader below returns. */
export const CUBE_FACES: CubeFace[] = [
  { forward: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
  { forward: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
  { forward: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) },
  { forward: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, -1) },
  { forward: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) },
  { forward: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) },
];

/** Face size for an export `width` px wide: 90° of a face ≈ a quarter of the width (same pixel density). */
export function faceSize(width: number): number {
  return Math.min(2048, Math.max(256, Math.round(width / 4)));
}

/**
 * Vertical field of view (degrees) of a face camera `size` px wide with a `margin` px on each side (default one
 * pixel; the bloom guard band in T59 adds more): the face's 90° fill the inner `size - 2·margin` pixels.
 */
export function faceFov(size: number, margin = 1): number {
  return (2 * Math.atan(size / (size - 2 * margin)) * 180) / Math.PI;
}

/** Texture coordinate (0–1) of a face-plane coordinate `t` (−1–1 = the face's 90°) on a face `size` px wide. */
export function faceTexCoord(t: number, size: number, margin = 1): number {
  return (t * ((size - 2 * margin) / size) + 1) / 2;
}

/** Bloom guard band of an export face `size` px wide (T59): the reach of the bloom's lowest mips, 20 % of the face on each side. */
export function bloomGuard(size: number): number {
  return Math.ceil(size * 0.2);
}

/** Direction (x, y, z) of an equirect pixel at `u`, `v` (0–1, v up) for heading `yaw` (radians, 0 = north, −Z). */
export function equirectDir(u: number, v: number, yaw: number): [number, number, number] {
  const lon = (u - 0.5) * Math.PI * 2 - yaw;
  const lat = (v - 0.5) * Math.PI;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), -Math.cos(lat) * Math.cos(lon)];
}

/** Index into `CUBE_FACES` of the face a direction falls on (the same rule as the shader). */
export function faceIndex(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax >= ay && ax >= az) return x > 0 ? 0 : 1;
  if (ay >= az) return y > 0 ? 2 : 3;
  return z > 0 ? 4 : 5;
}

/** GLSL function of three.js's `tonemapping_pars_fragment` for a renderer tone mapping; undefined = none. */
export const TONE_MAPPING_GLSL: Partial<Record<THREE.ToneMapping, string>> = {
  [THREE.LinearToneMapping]: 'LinearToneMapping',
  [THREE.ReinhardToneMapping]: 'ReinhardToneMapping',
  [THREE.CineonToneMapping]: 'CineonToneMapping',
  [THREE.ACESFilmicToneMapping]: 'ACESFilmicToneMapping',
  [THREE.AgXToneMapping]: 'AgXToneMapping',
  [THREE.NeutralToneMapping]: 'NeutralToneMapping',
};

/**
 * Paints the pixels of one face; the others are discarded (the target keeps what earlier faces painted).
 * The faces hold linear HDR colours: materials skip tone mapping when drawing into a render target, so it is done
 * here with the renderer's function and exposure — the export has the same colours as the live view (T47).
 */
export function equirectFaceMaterial(toneMapping: THREE.ToneMapping = THREE.NoToneMapping, exposure = 1): THREE.ShaderMaterial {
  const fn = TONE_MAPPING_GLSL[toneMapping];
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    // the material itself must not be tone mapped again by three.js
    toneMapped: false,
    defines: fn ? { HWV_TONE_MAPPING: fn } : {},
    uniforms: {
      toneMappingExposure: { value: exposure },
      face: { value: null as THREE.Texture | null },
      faceIndex: { value: 0 },
      forward: { value: new THREE.Vector3() },
      right: { value: new THREE.Vector3() },
      up: { value: new THREE.Vector3() },
      scale: { value: 1 },
      yaw: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D face;
      uniform int faceIndex;
      uniform vec3 forward;
      uniform vec3 right;
      uniform vec3 up;
      uniform float scale;
      uniform float yaw;
      varying vec2 vUv;
      #ifdef HWV_TONE_MAPPING
      #include <tonemapping_pars_fragment>
      #endif
      int faceOf(vec3 d) {
        vec3 a = abs(d);
        if (a.x >= a.y && a.x >= a.z) return d.x > 0.0 ? 0 : 1;
        if (a.y >= a.z) return d.y > 0.0 ? 2 : 3;
        return d.z > 0.0 ? 4 : 5;
      }
      void main() {
        float lon = (vUv.x - 0.5) * 6.28318530718 - yaw;
        float lat = (vUv.y - 0.5) * 3.14159265359;
        vec3 dir = vec3(cos(lat) * sin(lon), sin(lat), -cos(lat) * cos(lon));
        if (faceOf(dir) != faceIndex) discard;
        float f = dot(dir, forward);
        vec2 t = vec2(dot(dir, right), dot(dir, up)) / f;
        vec3 c = texture2D(face, (t * scale + 1.0) * 0.5).rgb;
        #ifdef HWV_TONE_MAPPING
        c = clamp(HWV_TONE_MAPPING(c), 0.0, 1.0);
        #else
        c = clamp(c, 0.0, 1.0);
        #endif
        // the faces hold linear colours (half float against banding); encode to sRGB here
        vec3 srgb = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
        gl_FragColor = vec4(srgb, 1.0);
      }`,
  });
}

let radialFog = false;

/**
 * Makes three.js fog use the distance from the eye instead of the depth along the view axis. Call before the
 * first material compiles; every built-in material and our shaders with the `fog_*` includes follow. The distance
 * is taken per fragment from the interpolated view position: interpolating the distance itself would be wrong on
 * large triangles (the classic look's ground is one quad, fogged from its far corners).
 */
export function useRadialFog(): void {
  if (radialFog) return;
  radialFog = true;
  const chunk = THREE.ShaderChunk;
  const swap = (name: 'fog_pars_vertex' | 'fog_vertex' | 'fog_pars_fragment' | 'fog_fragment', from: string, to: string) => {
    if (!chunk[name].includes(from)) throw new Error(`three.js ShaderChunk.${name} changed, radial fog needs updating`);
    chunk[name] = chunk[name].replace(from, to);
  };
  swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying vec3 vFogPosition;');
  swap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogPosition = mvPosition.xyz;');
  swap('fog_pars_fragment', 'varying float vFogDepth;', 'varying vec3 vFogPosition;');
  swap('fog_fragment', '#ifdef USE_FOG', '#ifdef USE_FOG\n\tfloat vFogDepth = length( vFogPosition );');
  // two-stage atmosphere (T54), flagged by a negative `near` (`atmosphereFog`)
  swap(
    'fog_fragment',
    'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    `float fogFactor = smoothstep( abs( fogNear ), fogFar, vFogDepth );
\t\tif ( fogNear < 0.0 ) fogFactor = fogFactor * ${NEAR_FOG.toFixed(3)} + ${(1 - NEAR_FOG).toFixed(3)} * smoothstep( fogFar, fogFar * ${FAR_FOG_FACTOR.toFixed(1)}, vFogDepth );`,
  );
}

/** Share of the fog reached at the edge of the built area; the rest builds up out to `FAR_FOG_FACTOR` × that distance. */
export const NEAR_FOG = 0.8;
export const FAR_FOG_FACTOR = 9;

/**
 * Two-stage aerial perspective (T54): fog builds up to `NEAR_FOG` between `near` and `far` (the edge of the built area),
 * then slowly to the full horizon colour at `FAR_FOG_FACTOR × far`, so the horizon ring (hills, sea) shows through haze.
 * Needs `useRadialFog()`. Encoded as a negative `near`, so the classic look keeps its plain linear fog.
 */
export function atmosphereFog(color: THREE.ColorRepresentation, near: number, far: number): THREE.Fog {
  return new THREE.Fog(color, -Math.max(near, 1e-3), far);
}

/** Fog factor of `atmosphereFog` in JS (tests, docs). */
export function atmosphereFogFactor(d: number, near: number, far: number): number {
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return ss(near, far, d) * NEAR_FOG + (1 - NEAR_FOG) * ss(far, far * FAR_FOG_FACTOR, d);
}
