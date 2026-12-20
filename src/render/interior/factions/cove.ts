/**
 * Cove (Přístav, HotA) — interior models, wave 10 (M8, T123): a pirate harbour of sandstone and timber, red tiles,
 * sails and rigging, jetties over water, a waterfall and a lighthouse-like lodestar. Building numbers of HotA are
 * still a hypothesis (T109). Symbolic shapes from the kit, following the Rampart conventions.
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import { boat } from '../../models/landmarks.ts';
import { barrel, house, Kit, pond, rockSpire, roundTower, stall, stoneHall, tree, waterfall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const WALL = 'sand-stone' as const;
const TILES = 'roof-tiles' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Water basin in front of a building. */
function basin(k: Kit, x: number, z: number, rx: number, rz: number): void {
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 24).scale(rx, 1, rz).translate(x, 0.04, z));
}

/** Jetty of planks on posts from (x0, z) to (x1, z). */
function jetty(k: Kit, x0: number, x1: number, z: number, w = 0.7): void {
  k.add('wood', box(x0, x1, 0.25, 0.32, z - w / 2, z + w / 2));
  for (let x = x0 + 0.1; x < x1; x += 0.7) for (const s of [-1, 1]) k.add('wood', new CylinderGeometry(0.05, 0.05, 0.5, 5).translate(x, 0.2, z + s * w * 0.45));
}

/** Mast with a square sail at (x, z). */
function mast(k: Kit, x: number, z: number, h: number): void {
  k.add('wood', new CylinderGeometry(0.05, 0.07, h, 6).translate(x, h / 2, z), tube([x - 0.7, h * 0.8, z], [x + 0.7, h * 0.8, z], 0.03, 0.03, 4));
  k.add('sail', box(x - 0.65, x + 0.65, h * 0.4, h * 0.78, z - 0.02, z + 0.02));
}

/** Halls 10–13: a sandstone harbour office with tiled roof and a watch tower; masts and a second wing per level. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0, w: 3.0, d: 2.0, wallH: 1.6 + lvl * 0.2, roofH: 1.1, wall: WALL, roof: TILES });
  if (lvl >= 2) roundTower(k, -1.9, -0.4, 0.5, 2.6 + lvl * 0.3, { wall: WALL, roof: TILES });
  if (lvl >= 3) stoneHall(k, { x: 2.0, z: -0.2, w: 1.2, d: 1.6, wallH: 1.4, roofH: 0.9, wall: WALL, roof: TILES });
  if (lvl >= 4) {
    roundTower(k, 0, -1.4, 0.65, 4.4, { wall: WALL, roof: null });
    mast(k, 0, -1.4, 2.0);
  }
  k.add('flag', box(0.03, 0.6, 2.8 + lvl * 0.2, 3.1 + lvl * 0.2, 0.95, 0.97));
  k.add('wood', new CylinderGeometry(0.03, 0.03, 1.4, 5).translate(0, 2.4 + lvl * 0.2, 0.96));
  return k.out();
};

/** Mage guild 0–3: a sandstone tower with a lantern room, a storey per level, a blue light. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  let y = 0;
  for (let i = 0; i < lvl; i++) {
    const r = 1.0 - i * 0.13;
    k.add(i % 2 ? 'plaster' : WALL, new CylinderGeometry(r, r + 0.08, 1.5, 14).translate(0, y + 0.75, 0));
    k.add('shadow', box(-0.1, 0.1, y + 0.5, y + 1.0, r - 0.02, r + 0.03));
    y += 1.5;
  }
  k.add('gem-blue', new CylinderGeometry(0.45, 0.45, 0.6, 10).translate(0, y + 0.3, 0));
  k.add(TILES, new ConeGeometry(0.75, 0.9, 10).translate(0, y + 1.05, 0));
  return k.out();
};

/** Tavern: a timber inn with a tiled roof, a ship's wheel sign and barrels. */
const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.4, roofH: 1.2, wall: 'plaster', roof: TILES });
  k.add('wood', new TorusGeometry(0.3, 0.04, 6, 14).translate(1.4, 1.5, 0.85));
  for (const [x, z] of [[-1.3, 1.1], [-1.0, 1.3], [-1.6, 0.9]]) barrel(k, x + rng.range(-0.05, 0.05), z);
  return k.out();
};

const market: BuildingModel = (rng) => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'sail');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'cloth');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'flag');
  for (let i = 0; i < 4; i++) barrel(k, rng.range(-1.6, 1.6), rng.range(1.1, 1.5));
  return k.out();
};

/** Resource silo: a warehouse with crates and barrels. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: -0.4, z: -0.3, w: 2.0, d: 1.6, wallH: 1.3, roofH: 1.0, wall: 'wood', roof: TILES });
  for (let i = 0; i < 5; i++) k.add('wood', new BoxGeometry(0.4, 0.4, 0.4).rotateY(rng.range(0, 1)).translate(1.0 + (i % 2) * 0.45, 0.2 + Math.floor(i / 2) * 0.4, 0.6 - (i % 3) * 0.3));
  return k.out();
};

const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.6, d: 1.6, wallH: 1.5, roofH: 0.9, wall: WALL, roof: TILES });
  k.add('stone', box(0.7, 1.1, 0, 3.0, -0.9, -0.5));
  k.add('fire', box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  k.add('metal', new TorusGeometry(0.3, 0.06, 6, 12).translate(-1.2, 0.3, 0.8));
  return k.out();
};

/** Thieves' Guild (17): a narrow shady house with dark windows and a hanging lantern. */
const thievesGuild: BuildingModel = () => {
  const k = new Kit();
  house(k, { x: 0, z: -0.3, w: 2.0, d: 1.8, wallH: 2.2, roofH: 1.2, wall: 'plaster', roof: 'roof-dark' });
  k.add('wood', box(-1.0, 1.0, 1.1, 1.2, 0.6, 0.9));
  k.add('fire', new SphereGeometry(0.1, 8, 6).translate(0.7, 1.6, 0.8));
  k.add('cloth', box(-0.9, 0.9, 1.8, 1.9, 0.55, 1.2).rotateX(0.2));
  return k.out();
};

/** Grotto (21): a sea cave in a rock with a pool and a small waterfall. */
const grotto: BuildingModel = (rng) => {
  const k = new Kit();
  rockSpire(k, rng.fork('r'), 0, -0.7, 1.6, 3.0, WALL);
  k.add('shadow', box(-0.6, 0.6, 0, 1.2, 0.5, 0.55));
  basin(k, 0, 1.0, 1.6, 0.8);
  waterfall(k, 1.0, 0.2, 0.3, 2.2);
  return k.out();
};

/** Pub (horde 18/19): a low tavern with tables under a sail awning; the upgrade a second awning. */
const pub: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.9, w: 2.8, d: 1.4, wallH: 1.2, roofH: 1.0, wall: 'wood', roof: TILES });
  const n = up(ctx) ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -0.9 + i * 1.8;
    k.add('sail', box(x - 0.8, x + 0.8, 1.5, 1.54, 0.0, 1.2).rotateX(-0.08));
    for (const [px, pz] of [[-0.7, 0.1], [0.7, 0.1], [-0.7, 1.1], [0.7, 1.1]]) k.add('wood', box(x + px - 0.04, x + px + 0.04, 0, 1.5, pz - 0.04, pz + 0.04));
    k.add('wood', new CylinderGeometry(0.35, 0.35, 0.06, 10).translate(x, 0.6, 0.6));
  }
  barrel(k, 1.8, 0.6 + rng.range(0, 0.2));
  return k.out();
};

/** Roost (horde 24/25): a tall pole with crow's nests; the upgrade a second pole and a rope bridge. */
const roost: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const poles = up(ctx) ? [-0.9, 0.9] : [0];
  for (const x of poles) {
    k.add('wood', new CylinderGeometry(0.1, 0.14, 4.2, 6).translate(x, 2.1, 0));
    k.add('wood', new CylinderGeometry(0.55, 0.45, 0.5, 10, 1, true).translate(x, 3.6, 0), new CylinderGeometry(0.5, 0.5, 0.05, 10).translate(x, 3.36, 0));
    k.add('flag', box(x + 0.03, x + 0.6, 4.0, 4.25, -0.01, 0.01));
  }
  if (poles.length > 1) k.add('wood', tube([-0.9, 3.5, 0], [0.9, 3.5, 0], 0.03, 0.03, 4));
  return k.out();
};

/** Grail — Lodestar: a tall lighthouse with a huge blue star crystal at its top. */
const lodestar: BuildingModel = (rng) => {
  const k = new Kit();
  k.add(WALL, lump(rng, 1, [0, 0, 0], 1.8, 0.4));
  const top = roundTower(k, 0, 0, 0.9, 6.5, { wall: 'plaster', roof: null, windows: 3 });
  for (let i = 0; i < 3; i++) k.add('ashlar-red', new CylinderGeometry(0.92, 0.95, 0.4, 14).translate(0, 1.5 + i * 2.0, 0));
  k.add('gem-blue', new SphereGeometry(0.7, 6, 4).scale(1, 1.5, 1).translate(0, top + 1.2, 0));
  k.add('gold', new TorusGeometry(0.9, 0.06, 6, 20).rotateX(Math.PI / 2).translate(0, top + 1.2, 0));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Nymph Waterfall: a rock with a waterfall into a pool with lilies; the upgrade a second fall. */
const nymphWaterfall: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('r'), 0, -1.0, 1.3, 2.8, 'stone');
  waterfall(k, 0, -0.2, 0.5, 2.4);
  pond(k, rng.fork('p'), 0, 0.8, 1.6, 0.9);
  if (up(ctx)) waterfall(k, -0.8, -0.4, 0.25, 1.6);
  for (let i = 0; i < 4; i++) k.add('leaves', new CylinderGeometry(0.15, 0.15, 0.02, 8).translate(rng.range(-1, 1), 0.08, 0.8 + rng.range(-0.4, 0.4)));
  return k.out();
};

/** Shack (crew mates): a ramshackle timber shack with a patched roof; the upgrade a lean-to. */
const shack: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 2.4, d: 1.8, wallH: 1.1, roofH: 0.9, wall: 'wood', roof: 'hide-light' });
  barrel(k, 1.4, 0.8);
  if (up(ctx)) {
    for (const x of [1.4, 2.2]) k.add('wood', box(x - 0.04, x + 0.04, 0, 1.0, -1.0, -0.9));
    k.add('sail', box(1.2, 2.3, 1.0, 1.04, -1.0, 0.2).rotateX(0.1));
  }
  tree(k, rng.fork('t'), -1.8, -1.0, 0.8);
  return k.out();
};

/** Frigate (seamen): a moored ship beside a jetty; the upgrade a larger ship. */
const frigate: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  basin(k, 0, 0.3, 2.4, 1.4);
  jetty(k, -2.4, 0.0, -1.1);
  const m = boat.build({ ...boat.defaults }, rng, { detail: ctx.detail, terrain: ctx.env.terrain });
  const s = up(ctx) ? 2.6 : 2.1;
  k.addParts(m, new Matrix4().makeTranslation(0.3, 0.05, 0.3).multiply(new Matrix4().makeScale(s, s, s)));
  return k.out();
};

/** Nest (ayssids): a big nest on a rocky pinnacle by the sea; the upgrade a second pinnacle. */
const nest: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('a'), 0, 0, 1.0, 3.6, WALL);
  k.add('wood', new TorusGeometry(0.8, 0.25, 6, 14).rotateX(Math.PI / 2).translate(0, 3.55, 0));
  if (up(ctx)) {
    rockSpire(k, rng.fork('b'), 1.8, 0.6, 0.7, 2.4, WALL);
    k.add('wood', new TorusGeometry(0.5, 0.18, 6, 12).rotateX(Math.PI / 2).translate(1.8, 2.4, 0.6));
  }
  basin(k, -0.8, 1.2, 1.2, 0.6);
  return k.out();
};

/** Tower of the Seas (sea witches): a slender sandstone tower with a blue lantern; the upgrade a second tower. */
const towerOfSeas: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const top = roundTower(k, 0, 0, 0.75, 4.8, { wall: WALL, roof: null, windows: 3 });
  k.add('gem-blue', new CylinderGeometry(0.5, 0.5, 0.7, 10).translate(0, top + 0.2, 0));
  k.add('roof-slate', new ConeGeometry(0.9, 1.2, 10).translate(0, top + 1.15, 0));
  if (up(ctx)) roundTower(k, 1.5, 0.6, 0.45, 3.2, { wall: WALL, roof: 'roof-slate' });
  basin(k, -1.0, 1.2, 1.0, 0.6);
  return k.out();
};

/** Nix Fort: a squat sandstone fort half in the water, with shell-like domes; the upgrade a second dome. */
const nixFort: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  basin(k, 0, 0.8, 2.4, 1.0);
  k.add(WALL, box(-1.5, 1.5, 0, 1.6, -1.2, 0.4));
  k.add('shadow', box(-0.4, 0.4, 0, 1.0, 0.4, 0.42));
  k.add('hide-light', new SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1).translate(-0.5, 1.6, -0.4));
  if (up(ctx)) k.add('hide-light', new SphereGeometry(0.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1).translate(0.8, 1.6, -0.4));
  return k.out();
};

/** Maelstrom (haspids): a swirling whirlpool in a rock ring; the upgrade a rock arch over it. */
const maelstrom: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  basin(k, 0, 0, 2.2, 1.8);
  for (let i = 0; i < 5; i++) k.add('snow', new TorusGeometry(0.4 + i * 0.35, 0.05, 4, 24).rotateX(Math.PI / 2).translate(0, 0.07, 0));
  k.add('shadow', new CylinderGeometry(0.35, 0.35, 0.02, 14).translate(0, 0.08, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.add('stone', lump(rng.fork(`r${i}`), 0, [Math.cos(a) * 2.2, 0, Math.sin(a) * 1.8], 0.4, 0.7));
  }
  if (up(ctx)) k.add('stone', new TorusGeometry(1.6, 0.3, 6, 18, Math.PI).translate(0, 0, -0.6));
  return k.out();
};

const byLevel: BuildingModel[] = [nymphWaterfall, shack, frigate, nest, towerOfSeas, nixFort, maelstrom];

export const models: FactionModels = {
  0: guild,
  1: guild,
  2: guild,
  3: guild,
  5: tavern,
  6: shipyard,
  10: hall,
  11: hall,
  12: hall,
  13: hall,
  14: market,
  15: silo,
  16: smith,
  17: thievesGuild,
  18: pub,
  19: pub,
  20: ship,
  21: grotto,
  24: roost,
  25: roost,
  26: lodestar,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
