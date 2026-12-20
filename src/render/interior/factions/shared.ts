/**
 * Buildings every faction draws the same way (M8): the shipyard (6) with its harbour basin and the ship (20) moored in
 * it, reusing the map generators `landmark.shipyard` and `landmark.boat` (T61) on a pool of water.
 */
import { CylinderGeometry, Matrix4 } from 'three';
import { boat, shipyard as shipyardGen } from '../../models/landmarks.ts';
import type { BuildingModel } from '../models.ts';
import { Kit } from '../kit.ts';

export const shipyard: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 28).scale(2.6, 1, 1.3).translate(0, 0.04, 1.3));
  const m = shipyardGen.build({ ...shipyardGen.defaults }, rng, { detail: ctx.detail, terrain: ctx.env.terrain });
  k.addParts(m, new Matrix4().makeScale(1.7, 1.7, 1.7).setPosition(0, 0, -0.6));
  return k.out();
};

export const ship: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 28).scale(2.2, 1, 1.4).translate(0, 0.04, 0));
  const m = boat.build({ ...boat.defaults }, rng, { detail: ctx.detail, terrain: ctx.env.terrain });
  k.addParts(m, new Matrix4().makeScale(2.2, 2.2, 2.2).multiply(new Matrix4().makeRotationY(0.3)).setPosition(0, 0.1, 0));
  return k.out();
};
