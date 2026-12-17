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
