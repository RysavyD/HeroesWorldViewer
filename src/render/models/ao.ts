/**
 * Baked ambient occlusion (T50): a per-vertex attribute `occlusion` (0 = open, 1 = fully occluded) in models and terrain,
 * applied in the material shaders to indirect light (and partly to direct diffuse). Costs nothing per frame, works on any
 * quality and in the export without seams. Stored as occlusion, not AO: a geometry without the attribute reads 0 in the
 * shader (WebGL's default) and stays unoccluded — GLB models and placeholders need no special case.
 * See docs/RENDER_3D.md, "Ambient occlusion (T50)".
 */
import type * as THREE from 'three';
import { BufferAttribute } from 'three';
import type { ModelParts } from './types.ts';

/** Darkest the ground contact of a model gets (AO 0.5) and how strongly down-facing surfaces (crown bottoms) darken. */
const GROUND_AO = 0.5;
const DOWN_AO = 0.7;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Occlusion of a model vertex at height `y` (model base at 0) with normal y `ny`, in a model `height` tall. */
export function modelOcclusion(y: number, ny: number, height: number): number {
  const ground = GROUND_AO + (1 - GROUND_AO) * smoothstep(0, Math.max(0.12, Math.min(0.6, height * 0.3)), y);
  const down = DOWN_AO + (1 - DOWN_AO) * (ny * 0.5 + 0.5);
  return 1 - ground * down;
}

/** Adds `occlusion` to every part geometry of a generated model (once; parts that have it keep it). */
export function bakeModelOcclusion(model: ModelParts): ModelParts {
  let height = 0;
  for (const p of model.parts) {
    p.geometry.computeBoundingBox();
    height = Math.max(height, p.geometry.boundingBox!.max.y);
  }
  for (const p of model.parts) {
    const g = p.geometry;
    if (g.getAttribute('occlusion')) continue;
    const pos = g.getAttribute('position');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const nor = g.getAttribute('normal');
    const occ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) occ[i] = modelOcclusion(pos.getY(i), nor.getY(i), height);
    g.setAttribute('occlusion', new BufferAttribute(occ, 1));
  }
  return model;
}

/** GLSL patch for a MeshStandardMaterial shader: reads `occlusion` and darkens indirect light, a little of the direct. */
export function injectOcclusion(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float occlusion;\nvarying float vHwvOcc;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHwvOcc = occlusion;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vHwvOcc;')
    .replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      {
        float hwvAo = 1.0 - clamp(vHwvOcc, 0.0, 1.0);
        reflectedLight.indirectDiffuse *= hwvAo;
        reflectedLight.indirectSpecular *= hwvAo;
        reflectedLight.directDiffuse *= mix(1.0, hwvAo, 0.4);
      }`,
    );
}

/** Wraps a material's `onBeforeCompile` with the occlusion patch (keeps its own patch and cache key). */
export function withOcclusion<M extends THREE.Material>(m: M): M {
  const prev = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    injectOcclusion(shader);
  };
  m.customProgramCacheKey = () => `${key()}|hwv-ao`;
  return m;
}
