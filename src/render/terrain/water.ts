/**
 * Water surface (T33): one mesh at WATER_LEVEL over water tiles, river tiles and their neighbours (the terrain
 * hides it wherever the ground is higher). Shader: animated ripples (value noise normals), sky reflection by
 * Fresnel, sun glint, colour and opacity by depth (terrain below the surface), lava rivers glow.
 * `time` is advanced by the view; export takes whatever frame is current (static image).
 */
import * as THREE from 'three';
import { Terrain, type World } from '../../model/world.ts';
import { lakeTiles, tileOrEdge, WATER_LEVEL, type Heightfield, type TileRect } from './heightmap.ts';
import { networkSegments, segmentDistance } from './network.ts';

/** Surface colour (sRGB) by kind: 0 sea, 1–4 river type (clear, icy, muddy, lava). */
const KIND_COLOR = ['#1f5a7a', '#3a7aa0', '#8ab8d0', '#6a5a38', '#ff6a1a'];

/** Segments per tile of the water mesh (depth is sampled per vertex). */
const SEGMENTS = 2;

/** Builds the water geometry; undefined when there is no water in the rectangle. */
export function waterGeometry(world: World, rect: TileRect, hf: Heightfield): THREE.BufferGeometry | undefined {
  const lakes = lakeTiles(world, rect);
  const kindAt = (x: number, y: number): number => {
    const t = tileOrEdge(world, x, y, rect.z)?.tile; // edge water continues as open sea (T54)
    if (!t) return -1;
    if (t.terrain === Terrain.Water) return 0;
    const lake = lakes.get(y * 65536 + x); // lake objects (T62)
    if (lake !== undefined) return lake;
    return t.river ? t.river : -1;
  };
  const pos: number[] = [];
  const depth: number[] = [];
  const color: number[] = [];
  const glow: number[] = [];
  const flow: number[] = [];
  const c = new THREE.Color();
  const rivers = networkSegments(world, rect, 'river');
  /** Downstream direction at a point: the nearest river segment, oriented south/east (H3 stores no direction). */
  const flowAt = (px: number, pz: number): [number, number] => {
    let best: (typeof rivers)[number] | undefined;
    let bd = 1.5;
    for (const r of rivers) {
      const d = segmentDistance(r, px, pz);
      if (d < bd) (bd = d), (best = r);
    }
    if (!best) return [0, 0];
    let dx = best.bx - best.ax, dz = best.bz - best.az;
    const l = Math.hypot(dx, dz) || 1;
    if (dx * 0.6 + dz * 0.8 < 0) (dx = -dx), (dz = -dz);
    return [dx / l, dz / l];
  };
  for (let y = rect.y0; y < rect.y0 + rect.h; y++) {
    for (let x = rect.x0; x < rect.x0 + rect.w; x++) {
      if (!tileOrEdge(world, x, y, rect.z)) continue;
      // own kind, or the wet neighbour's (land next to water gets a skirt that the ground mostly covers)
      let kind = kindAt(x, y);
      for (let dy = -1; dy <= 1 && kind < 0; dy++) for (let dx = -1; dx <= 1 && kind < 0; dx++) kind = kindAt(x + dx, y + dy);
      if (kind < 0) continue;
      c.set(KIND_COLOR[kind]).convertSRGBToLinear();
      const g = kind === 4 ? 1 : 0;
      const f = kind > 0 ? flowAt(x + 0.5, y + 0.5) : ([0, 0] as [number, number]);
      const s = 1 / SEGMENTS;
      for (let j = 0; j < SEGMENTS; j++) {
        for (let i = 0; i < SEGMENTS; i++) {
          const ax = x + i * s;
          const az = y + j * s;
          const quad = [
            [ax, az], [ax, az + s], [ax + s, az],
            [ax + s, az], [ax, az + s], [ax + s, az + s],
          ];
          for (const [px, pz] of quad) {
            pos.push(px, WATER_LEVEL, pz);
            depth.push(WATER_LEVEL - hf.heightAt(px, pz));
            color.push(c.r, c.g, c.b);
            glow.push(g);
            flow.push(f[0], f[1]);
          }
        }
      }
    }
  }
  if (!pos.length) return undefined;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setAttribute('waterColor', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
  geo.computeBoundingSphere();
  return geo;
}

export interface WaterLook {
  horizon: THREE.Color;
  zenith: THREE.Color;
  /** Direction towards the sun (normalised); null underground. */
  sun: THREE.Vector3 | null;
  /** Sun light colour for the glint (T55); white when missing. */
  sunColor?: THREE.Color;
}

/**
 * Water v2 (T55): ripples (advected along the river for rivers), Fresnel sky reflection with the sun's glow in it,
 * a sharp HDR sun glint plus a broad sheen, turquoise shallows, animated foam along the shore, shadows from the
 * shadow map, glowing lava (HDR, for bloom in T59).
 */
export function waterMaterial(look: WaterLook): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    lights: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      THREE.UniformsLib.lights,
      {
        time: { value: 0 },
        horizon: { value: look.horizon.clone() },
        zenith: { value: look.zenith.clone() },
        sunDir: { value: look.sun ?? new THREE.Vector3(0, 1, 0) },
        sunStrength: { value: look.sun ? 1 : 0 },
        sunColor: { value: (look.sunColor ?? new THREE.Color(1, 1, 1)).clone() },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute float depth;
      attribute vec3 waterColor;
      attribute float glow;
      attribute vec2 flow;
      varying vec3 vWorld;
      varying float vDepth;
      varying vec3 vColor;
      varying float vGlow;
      varying vec2 vFlow;
      #include <common>
      #include <fog_pars_vertex>
      #include <shadowmap_pars_vertex>
      void main() {
        vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorld = worldPosition.xyz;
        vDepth = depth;
        vColor = waterColor;
        vGlow = glow;
        vFlow = flow;
        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <shadowmap_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform vec3 sunDir;
      uniform float sunStrength;
      uniform vec3 sunColor;
      varying vec3 vWorld;
      varying float vDepth;
      varying vec3 vColor;
      varying float vGlow;
      varying vec2 vFlow;
      #include <common>
      #include <packing>
      #include <fog_pars_fragment>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
      }
      float waves(vec2 p) {
        p -= vFlow * time * 0.6; // rivers carry their ripples downstream
        return vn(p * 2.3 + time * vec2(0.25, 0.12)) * 0.6 + vn(p * 5.1 - time * vec2(0.18, 0.31)) * 0.3 + vn(p * 11.0 + time * vec2(0.4, -0.2)) * 0.1;
      }
      void main() {
        vec2 p = vWorld.xz;
        float e = 0.02;
        float k = vGlow > 0.5 ? 0.04 : 0.12;
        vec3 n = normalize(vec3(-(waves(p + vec2(e, 0)) - waves(p - vec2(e, 0))) / (2.0 * e) * k, 1.0,
                                -(waves(p + vec2(0, e)) - waves(p - vec2(0, e))) / (2.0 * e) * k));
        vec3 v = normalize(cameraPosition - vWorld);
        float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(horizon, zenith, pow(clamp(r.y * 1.6, 0.0, 1.0), 0.7));
        sky += sunColor * pow(max(dot(r, sunDir), 0.0), 8.0) * 0.35 * sunStrength; // the sun's glow in the reflection
        float shadow = getShadowMask();
        float d = max(vDepth, 0.0);
        // shallows: lighter and greener over the bottom, deep water darker
        vec3 shallow = vColor * 1.5 + vec3(0.0, 0.05, 0.035);
        vec3 base = mix(shallow, vColor * 0.6, smoothstep(0.0, 0.45, d));
        vec3 col = mix(base, sky, fresnel * 0.85) * mix(0.65, 1.0, shadow);
        vec3 h = normalize(sunDir + v);
        float glint = pow(max(dot(n, h), 0.0), 900.0) * 6.0 + pow(max(dot(n, h), 0.0), 90.0) * 0.25;
        col += sunColor * glint * sunStrength * shadow;
        float alpha = clamp(mix(0.35, 0.92, smoothstep(0.0, 0.35, d)) + fresnel * 0.3, 0.0, 1.0);
        // foam: broken bands running towards the shore
        float shore = 1.0 - smoothstep(0.02, 0.16, d);
        float bands = 0.5 + 0.5 * sin(d * 70.0 - time * 1.6 + vn(p * 3.0) * 4.0);
        float foam = shore * smoothstep(0.55, 0.85, vn(p * 7.0 + time * 0.2) * 0.55 + bands * 0.45);
        foam = max(foam, smoothstep(0.012, 0.0, d) * 0.6);
        col = mix(col, vec3(0.9, 0.93, 0.95) * mix(0.7, 1.0, shadow), foam * 0.85);
        alpha = max(alpha, foam * 0.95);
        if (vGlow > 0.5) {
          // lava: bright (above 1 for bloom), crusted, opaque
          float crust = smoothstep(0.45, 0.7, vn(p * 1.6 - vFlow * time * 0.15));
          col = vColor * (1.6 + 1.4 * waves(p * 0.7)) * mix(1.0, 0.25, crust);
          alpha = 1.0;
        }
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
