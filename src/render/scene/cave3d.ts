/**
 * Underground layer (T56): cave ceiling over the built square (`terrain/cave.ts`), point lights from lava pools and
 * entrance torches (nearest `MAX_CAVE_LIGHTS`), a small flame on every torch. Surface views get nothing.
 */
import * as THREE from 'three';
import { createMaterial } from '../models/materials.ts';
import { caveCeiling, caveLights, MAX_CAVE_LIGHTS } from '../terrain/cave.ts';
import { Disposer, groundRect, type Layer } from './layer.ts';

/** Light colours and candela per unit `power` (three.js physical point lights, decay 2). */
export const CAVE_LIGHT = {
  lava: { color: '#ff6a24', intensity: 14, distance: 10 },
  torch: { color: '#ffa850', intensity: 3, distance: 7 },
};

export const caveLayer: Layer = async (ctx) => {
  const group = new THREE.Group();
  if (ctx.viewpoint.z !== 1 || !ctx.heightfield) return { object: group, dispose: () => {} };
  const d = new Disposer();
  const rect = groundRect(ctx.viewpoint, ctx.opts.radius);
  // ceiling: 2 vertices per tile, seen from below
  const seg = 2;
  const n = rect.w * seg + 1;
  const heights = caveCeiling(ctx.world, rect, n, 1 / seg, ctx.heightAt);
  const geo = d.add(new THREE.PlaneGeometry(rect.w, rect.w, n - 1, n - 1));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, heights[i]);
  geo.computeVertexNormals();
  const mat = d.add(createMaterial('stone-dark'));
  mat.side = THREE.BackSide;
  const ceiling = new THREE.Mesh(geo, mat);
  ceiling.position.set(rect.x0 + rect.w / 2, 0, rect.y0 + rect.w / 2);
  ceiling.name = 'cave-ceiling';
  group.add(ceiling);

  const lights = caveLights(ctx.world, rect, ctx.cx, ctx.cz);
  const flameGeo = d.add(new THREE.ConeGeometry(0.06, 0.2, 6));
  flameGeo.translate(0, 0.1, 0);
  const postGeo = d.add(new THREE.CylinderGeometry(0.025, 0.03, 0.9, 5));
  postGeo.translate(0, -0.45, 0);
  const fire = d.add(createMaterial('fire'));
  const wood = d.add(createMaterial('wood'));
  let dynamic = 0;
  for (const l of lights) {
    const y = ctx.heightAt(l.x, l.z) + l.y;
    if (l.kind === 'torch') {
      const flame = new THREE.Mesh(flameGeo, fire);
      flame.position.set(l.x, y, l.z);
      const post = new THREE.Mesh(postGeo, wood);
      post.position.set(l.x, y, l.z);
      group.add(flame, post);
    }
    if (dynamic < Math.min(MAX_CAVE_LIGHTS, ctx.caveLights ?? MAX_CAVE_LIGHTS)) {
      const c = CAVE_LIGHT[l.kind];
      const light = new THREE.PointLight(c.color, c.intensity * l.power, c.distance, 2);
      light.position.set(l.x, y + (l.kind === 'torch' ? 0.15 : 0), l.z);
      group.add(light);
      dynamic++;
    }
  }
  return { object: group, dispose: () => d.dispose(), stats: { caveLights: dynamic } };
};
