/**
 * Sky dome (T48): the calibrated horizon → zenith gradient of T47, brighter and warmer around the sun, a sun disc and
 * procedural clouds on a plane high above. Everything is a function of the view direction only, so the six cube faces
 * of the export meet without seams; `time` drifts the clouds in the live view and stands still in the export.
 * The same material renders into the environment map (IBL) once per scene.
 */
import * as THREE from 'three';

export interface SkyParams {
  horizon: THREE.Color;
  zenith: THREE.Color;
  /** Unit vector towards the sun; null = no sun (underground). */
  sunDir: THREE.Vector3 | null;
  sunColor: THREE.Color;
  /** Cloud cover 0–1. */
  clouds: number;
}

/** Radiance of the sun disc (linear, before exposure): far above 1, so tone mapping draws it white and bloom (T59) can catch it. */
export const SUN_DISC = 24;
/** Angular radius of the sun disc in degrees (the real sun is 0.27°; larger reads better at 1–2 k px wide exports). */
export const SUN_RADIUS_DEG = 0.9;

export function skyMaterial(p: SkyParams): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: p.horizon.clone() },
      zenith: { value: p.zenith.clone() },
      sunDir: { value: (p.sunDir ?? new THREE.Vector3(0, 1, 0)).clone() },
      sunColor: { value: p.sunColor.clone() },
      sunStrength: { value: p.sunDir ? 1 : 0 },
      clouds: { value: p.sunDir ? p.clouds : 0 },
      time: { value: 0 },
      sunCos: { value: Math.cos((SUN_RADIUS_DEG * Math.PI) / 180) },
      sunDisc: { value: SUN_DISC },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunStrength;
      uniform float clouds;
      uniform float time;
      uniform float sunCos;
      uniform float sunDisc;
      varying vec3 vDir;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float s = 0.0; float a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 col = mix(horizon, zenith, pow(clamp(d.y * 1.6, 0.0, 1.0), 0.7));
        float mu = dot(d, sunDir);
        // brighter, warmer sky around the sun and along the horizon under it (cheap stand-in for Mie scattering)
        float glow = pow(max(mu, 0.0), 6.0) * 0.35 + pow(max(mu, 0.0), 48.0) * 0.9;
        float horizonBand = pow(1.0 - up, 6.0) * pow(max(mu * 0.5 + 0.5, 0.0), 3.0) * 0.25;
        col += sunColor * (glow + horizonBand) * sunStrength;
        // sun disc with a soft edge
        float disc = smoothstep(sunCos - 0.00004, sunCos + 0.00002, mu);
        // clouds: noise on a plane high above, seen along the ray; fade out towards the horizon (aliasing, haze)
        if (clouds > 0.0 && d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.08) * 1.4 + time * vec2(0.012, 0.005);
          float n = fbm(p);
          float cover = smoothstep(1.0 - clouds, 1.0 - clouds + 0.28, n);
          // lit from the sun side, darker cores, silver lining near the sun
          float thick = smoothstep(0.0, 0.35, n - (1.0 - clouds));
          vec3 lit = mix(vec3(1.0), sunColor, 0.25) * (1.05 + 0.6 * pow(max(mu, 0.0), 8.0));
          vec3 shade = mix(horizon, vec3(0.62, 0.66, 0.74), 0.6);
          vec3 cloudCol = mix(lit, shade, thick * 0.55) * mix(0.9, 1.0, sunStrength);
          float fade = smoothstep(0.02, 0.22, d.y);
          float a = cover * fade;
          col = mix(col, cloudCol, a * 0.92);
          disc *= 1.0 - smoothstep(0.1, 0.6, a);
        }
        col += sunColor * disc * sunDisc * sunStrength;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
