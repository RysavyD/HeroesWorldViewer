/**
 * Shared shader pieces for model and terrain materials (T51, T52): screen-space bump from a scalar height and
 * foliage translucency (leaves glow when the viewer looks towards the sun through them).
 */
import * as THREE from 'three';

/** Screen-space bump mapping (perturbNormalArb) from any scalar `h` — no tangents or UVs needed. */
export const BUMP_GLSL = `
vec3 hwvBump(vec3 surfPos, vec3 surfNorm, float h, float scale) {
  vec2 dHdxy = vec2(dFdx(h), dFdy(h)) * scale;
  vec3 vSigmaX = normalize(dFdx(surfPos)); vec3 vSigmaY = normalize(dFdy(surfPos));
  vec3 vN = surfNorm;
  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surfNorm - vGrad);
}
`;

/**
 * Sun for foliage translucency, shared by every leaf material: world direction towards the sun and its colour.
 * The 3D lights layer sets it when a scene is built (`setFoliageSun`); intensity 0 switches the effect off.
 */
export const FOLIAGE_SUN = {
  hwvSunDir: { value: new THREE.Vector3(0, 1, 0) },
  hwvSunColor: { value: new THREE.Color(1, 1, 1) },
  hwvTranslucency: { value: 0 },
};

export function setFoliageSun(dir: THREE.Vector3, color: THREE.Color, intensity: number): void {
  FOLIAGE_SUN.hwvSunDir.value.copy(dir).normalize();
  FOLIAGE_SUN.hwvSunColor.value.copy(color);
  FOLIAGE_SUN.hwvTranslucency.value = intensity;
}

/** Strength of the backlight lobe relative to the sun light (leaves let through ~30 % of the light). */
export const TRANSLUCENCY = 0.35;

/** Adds the translucency term to a lit material's fragment shader (outgoing light, before output). */
export function injectTranslucency(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, FOLIAGE_SUN);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform vec3 hwvSunDir;\nuniform vec3 hwvSunColor;\nuniform float hwvTranslucency;',
    )
    .replace(
      '#include <opaque_fragment>',
      `{
        // looking from the camera through the leaf towards the sun: forward-scattered light
        vec3 toFrag = normalize(-vViewPosition);
        vec3 sunV = normalize((viewMatrix * vec4(hwvSunDir, 0.0)).xyz);
        float lobe = pow(max(dot(toFrag, sunV), 0.0), 4.0);
        // also some light through leaves facing away from the sun (wrap), never on the lit side twice
        float back = max(-dot(normal, sunV), 0.0) * 0.35;
        outgoingLight += diffuseColor.rgb * hwvSunColor * hwvTranslucency * (lobe + back);
      }
      #include <opaque_fragment>`,
    );
}

/**
 * One animation clock for every animated shader (T58): `hwvTime` in seconds (the live view advances it, the export
 * and benchmark leave it standing), `hwvWind` = wind strength (0 = still, low quality / `?anim=0`).
 */
export const ANIM = { hwvTime: { value: 0 }, hwvWind: { value: 1 } };

const ORIGIN_GLSL = `
  vec3 hwvOrigin = vec3(0.0);
  #ifdef USE_BATCHING
    hwvOrigin += batchingMatrix[3].xyz;
  #endif
  #ifdef USE_INSTANCING
    hwvOrigin += instanceMatrix[3].xyz;
  #endif
  hwvOrigin = (modelMatrix * vec4(hwvOrigin, 1.0)).xyz;
  // gusts travel across the map: phase from where the instance stands
  float hwvPhase = hwvTime * 1.3 + hwvOrigin.x * 0.6 + hwvOrigin.z * 0.4;`;

/** Vertex motion per kind: whole crowns sway with height, leaves flutter, flag cloth waves along its length. */
export type WindKind = 'foliage' | 'flag';

export function injectWind(shader: THREE.WebGLProgramParametersWithUniforms, kind: WindKind): void {
  Object.assign(shader.uniforms, ANIM);
  const motion =
    kind === 'foliage'
      ? `{
          float h = max(transformed.y, 0.0);
          float sway = hwvWind * 0.015 * h * h;
          transformed.x += (sin(hwvPhase) * 0.7 + sin(hwvPhase * 2.1) * 0.3) * sway;
          transformed.z += cos(hwvPhase * 0.8) * 0.5 * sway;
          // leaf flutter
          transformed += normal * sin(hwvTime * 4.0 + dot(transformed, vec3(9.0, 7.0, 8.0))) * 0.008 * hwvWind;
        }`
      : `{
          float w = sin(transformed.x * 14.0 - hwvTime * 7.0 + hwvPhase) + 0.4 * sin(transformed.x * 23.0 - hwvTime * 11.0);
          transformed.z += w * 0.018 * hwvWind;
          transformed.y += w * 0.004 * hwvWind;
        }`;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float hwvTime;\nuniform float hwvWind;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${ORIGIN_GLSL}\n${motion}`);
}

/** Flickering glow (fire) or slow pulse (lava) of the emissive light. */
export function injectFlicker(shader: THREE.WebGLProgramParametersWithUniforms, kind: 'fire' | 'lava'): void {
  Object.assign(shader.uniforms, ANIM);
  const k =
    kind === 'fire'
      ? '0.8 + 0.12 * sin(hwvTime * 13.0) + 0.08 * sin(hwvTime * 29.0 + 1.3)'
      : '0.88 + 0.12 * sin(hwvTime * 1.1)';
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float hwvTime;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= ${k};`);
}

/**
 * Spinning parts (T61): windmill sails turn about the model's Z axis, water wheels about X. The geometry carries the
 * hub in the attribute `spin` (xyz = hub in model space, w = axis: 0 → Z, 1 → X; see `addSpin`); the vertex and its
 * normal rotate around it by `hwvTime · speed`, each instance with its own phase. Missing attribute → (0,0,0,1).
 */
export function injectSpin(shader: THREE.WebGLProgramParametersWithUniforms, speed: number): void {
  Object.assign(shader.uniforms, ANIM);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
uniform float hwvTime;
attribute vec4 spin;
vec3 hwvSpinRot(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return spin.w > 0.5 ? vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z) : vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
}`,
    )
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
${ORIGIN_GLSL}
float hwvSpinA = hwvTime * ${speed.toFixed(3)} + hwvOrigin.x * 1.7 + hwvOrigin.z * 2.3;
objectNormal = hwvSpinRot(objectNormal, hwvSpinA);`,
    )
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = spin.xyz + hwvSpinRot(transformed - spin.xyz, hwvSpinA);');
}
