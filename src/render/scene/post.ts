/**
 * Post-processing (T59), a lazily loaded chunk with `three/examples` passes (docs/RENDER_3D.md, "Knihovna"):
 * scene → HDR target (half float, MSAA 4) → UnrealBloom (only what is brighter than 1: sun, glints, lava, fire)
 * → OutputPass (tone mapping + exposure + sRGB from the renderer's settings).
 *
 * The export runs the bloom on each cube face rendered with a guard band (`exportBloom`), then composes only the inner
 * 90°, so bloom from a bright spot near a face edge continues across the seam.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Bloom tuning: radius 0.4, threshold 1 (linear HDR — only light sources and glints); strength from `look.bloom`. */
export const BLOOM = { radius: 0.4, threshold: 1 };

export interface PostChain {
  render(): void;
  setSize(w: number, h: number): void;
  setStrength(strength: number): void;
  dispose(): void;
}

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, strength: number): PostChain {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    setSize: (w, h) => {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      // bloom at half resolution is indistinguishable and a quarter of the cost
      bloom.setSize(Math.ceil((w * renderer.getPixelRatio()) / 2), Math.ceil((h * renderer.getPixelRatio()) / 2));
    },
    setStrength: (s) => {
      bloom.strength = s;
    },
    dispose: () => {
      bloom.dispose();
      composer.dispose();
    },
  };
}

/**
 * Bloom over one export face (`face` = HDR render target of the face incl. its guard band), added in place.
 * Returns a dispose function for the pass (reuse it for all six faces).
 */
export function exportBloom(size: number, strength: number): { apply(renderer: THREE.WebGLRenderer, face: THREE.WebGLRenderTarget): void; dispose(): void } {
  const bloom = new UnrealBloomPass(new THREE.Vector2(size, size), strength, BLOOM.radius, BLOOM.threshold);
  bloom.setSize(size, size);
  return {
    apply: (renderer, face) => bloom.render(renderer, face, face, 0, false),
    dispose: () => bloom.dispose(),
  };
}
