/**
 * Stronghold (Pevnost) — interior models, wave 7 (M8, T120): a barbarian camp of log palisades, round huts with
 * thatch and hide roofs, tusks and skulls, sandstone crags and caves. Symbolic shapes from the kit, following the
 * Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { banner, house, Kit, rockSpire, stall, statue } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const ROCK = 'sand-stone' as const;
const THATCH = 'roof-thatch' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Round hut: a wattle wall and a conical roof (thatch or hide); returns the top. */
function hut(k: Kit, x: number, z: number, r: number, wallH: number, roof: 'roof-thatch' | 'hide' | 'hide-light' = THATCH): number {
  k.add('wood', new CylinderGeometry(r, r * 1.05, wallH, 12).translate(x, wallH / 2, z));
  k.add('shadow', box(x - r * 0.3, x + r * 0.3, 0, wallH * 0.8, z + r * 0.98, z + r * 1.0));
  const rh = r * 1.6;
  k.add(roof, new ConeGeometry(r * 1.3, rh, 12).translate(x, wallH + rh / 2, z));
  return wallH + rh;
}

/** Palisade of pointed logs from (x0, z0) to (x1, z1). */
function palisade(k: Kit, x0: number, z0: number, x1: number, z1: number, h = 1.4): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / 0.24));
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
    const hh = h * (0.9 + 0.1 * ((i * 7) % 3) / 2);
    k.add('wood', new CylinderGeometry(0.11, 0.12, hh, 6).translate(x, hh / 2, z), new ConeGeometry(0.11, 0.25, 6).translate(x, hh + 0.12, z));
  }
}

/** A pair of tusks / horns over a doorway at (x, y, z). */
function tusks(k: Kit, x: number, y: number, z: number, s = 1): void {
  for (const d of [-1, 1]) k.add('bone', tube([x + d * 0.3 * s, y, z], [x + d * 0.75 * s, y + 0.9 * s, z + 0.25 * s], 0.09 * s, 0.02, 6));
}

/** Halls 10–13: a big log longhouse with tusks; more huts with each level, the capitol a watch tower and banners. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  house(k, { x: 0, z: 0, w: 3.4, d: 2.2, wallH: 1.4 + lvl * 0.15, roofH: 1.4, wall: 'wood', roof: THATCH });
  tusks(k, 0, 1.4 + lvl * 0.15 + 0.3, 1.25, 1.1);
  if (lvl >= 2) hut(k, -2.2, 0.2, 0.7, 1.0, 'hide');
  if (lvl >= 3) hut(k, 2.2, 0.2, 0.7, 1.0, 'hide');
  if (lvl >= 4) {
    for (const [x, z] of [[-0.6, -1.5], [0.6, -1.5], [-0.6, -2.4], [0.6, -2.4]]) k.add('wood', box(x - 0.08, x + 0.08, 0, 4.0, z - 0.08, z + 0.08));
    k.add('wood', box(-0.8, 0.8, 3.6, 3.75, -2.6, -1.3));
    k.add(THATCH, new ConeGeometry(1.1, 1.0, 4).rotateY(Math.PI / 4).translate(0, 4.4, -1.95));
    for (const x of [-1.6, 1.6]) banner(k, x, 0, 1.3, 2.4, 'hide-dark');
  }
  return k.out();
};

/** Mage guild 0–2: a stone tower of rough blocks with hide-covered storeys and a skull on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  let y = 0;
  for (let i = 0; i < lvl; i++) {
    const r = 1.0 - i * 0.15;
    k.add(ROCK, new CylinderGeometry(r, r + 0.1, 1.6, 9).translate(0, y + 0.8, 0));
    k.add('shadow', box(-0.12, 0.12, y + 0.5, y + 1.1, r - 0.02, r + 0.04));
    y += 1.6;
  }
  k.add('hide', new ConeGeometry(1.0 - lvl * 0.15 + 0.35, 1.5, 9).translate(0, y + 0.75, 0));
  k.add('bone', new SphereGeometry(0.2, 10, 8).translate(0, y + 1.6, 0));
  return k.out();
};

const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.3, roofH: 1.3, wall: 'wood', roof: THATCH });
  k.add('stone', box(0.9, 1.25, 1.3, 3.0, -0.8, -0.45));
  for (const [x, z] of [[-1.3, 1.1], [-1.0, 1.25]]) k.add('wood', new CylinderGeometry(0.17, 0.15, 0.4, 10).translate(x + rng.range(-0.05, 0.05), 0.2, z));
  k.add('wood', box(-0.6, 0.6, 0.35, 0.42, 1.05, 1.35));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'hide');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'hide-light');
  stall(k, 0, -1.1, 1.6, 1.0, 0, THATCH);
  return k.out();
};

/** Resource silo: a log store with ore and timber heaps. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  hut(k, -0.4, -0.3, 1.0, 1.4);
  for (let i = 0; i < 4; i++) k.add('wood', new CylinderGeometry(0.1, 0.1, 1.2, 6).rotateZ(Math.PI / 2).translate(1.2, 0.1 + i * 0.18, 0.4 + (i % 2) * 0.1));
  k.add('stone-dark', lump(rng, 0, [1.1, 0, -0.6], 0.45, 0.6));
  return k.out();
};

/** Blacksmith: an open forge under a hide roof on posts, with an anvil. */
const smith: BuildingModel = () => {
  const k = new Kit();
  for (const [x, z] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) k.add('wood', box(x - 0.08, x + 0.08, 0, 1.5, z - 0.08, z + 0.08));
  k.add('hide', new ConeGeometry(1.0, 0.9, 4).rotateY(Math.PI / 4).scale(1.6, 1, 1.3).translate(0, 1.95, 0));
  k.add(ROCK, box(-0.9, -0.2, 0, 0.7, -0.7, -0.1));
  k.add('fire', box(-0.8, -0.3, 0.7, 0.78, -0.55, -0.2));
  k.add('metal', box(0.25, 0.65, 0.45, 0.6, 0.0, 0.25), box(0.35, 0.55, 0, 0.45, 0.05, 0.2));
  return k.out();
};

/** Escape Tunnel (17): a timbered tunnel mouth in a sandstone mound. */
const escapeTunnel: BuildingModel = (rng) => {
  const k = new Kit();
  k.add(ROCK, lump(rng, 1, [0, 0, -0.5], 1.6, 0.6));
  k.add('shadow', box(-0.45, 0.45, 0, 1.0, 0.75, 0.8));
  k.add('wood', box(-0.6, -0.45, 0, 1.15, 0.7, 0.9), box(0.45, 0.6, 0, 1.15, 0.7, 0.9), box(-0.65, 0.65, 1.1, 1.25, 0.7, 0.9));
  return k.out();
};

/** Freelancer's Guild (21): a longhouse with weapons and shields hung outside. */
const freelancers: BuildingModel = () => {
  const k = new Kit();
  house(k, { x: 0, z: -0.4, w: 3.2, d: 1.8, wallH: 1.4, roofH: 1.2, wall: 'wood', roof: THATCH });
  for (let i = 0; i < 3; i++) k.add(i % 2 ? 'hide' : 'metal', new CylinderGeometry(0.22, 0.22, 0.05, 10).rotateX(Math.PI / 2).translate(-1.0 + i, 0.9, 0.53));
  for (let i = 0; i < 3; i++) k.add('metal', box(-0.03, 0.03, 0, 1.2, -0.02, 0.02).rotateZ(0.15).translate(-1.4 + i * 0.25, 0, 0.9));
  return k.out();
};

/** Ballista Yard (22): a workshop yard with a ballista on wheels. */
const ballistaYard: BuildingModel = () => {
  const k = new Kit();
  house(k, { x: -0.9, z: -0.9, w: 2.0, d: 1.4, wallH: 1.2, roofH: 1.0, wall: 'wood', roof: THATCH });
  k.add('wood', box(0.3, 1.9, 0.35, 0.5, 0.4, 0.8));
  for (const [x, z] of [[0.5, 0.35], [1.7, 0.35], [0.5, 0.85], [1.7, 0.85]]) k.add('wood', new CylinderGeometry(0.22, 0.22, 0.06, 10).rotateX(Math.PI / 2).translate(x, 0.22, z));
  k.add('wood', tube([0.6, 0.6, 0.6], [1.9, 1.1, 0.6], 0.07, 0.07, 5), tube([1.5, 1.0, -0.2], [1.5, 1.0, 1.4], 0.05, 0.05, 5));
  k.add('metal', box(1.5, 2.3, 1.05, 1.1, 0.57, 0.63));
  return k.out();
};

/** Hall of Valhalla (23): a great longhouse with crossed gable horns and fire bowls. */
const valhalla: BuildingModel = () => {
  const k = new Kit();
  house(k, { x: 0, z: -0.3, w: 3.8, d: 2.2, wallH: 1.8, roofH: 1.8, wall: 'wood', roof: 'roof-dark', finials: true });
  tusks(k, 0, 2.0, 0.85, 1.2);
  for (const x of [-1.6, 1.6]) {
    k.add('metal', new CylinderGeometry(0.08, 0.1, 1.0, 6).translate(x, 0.5, 1.4), new CylinderGeometry(0.26, 0.12, 0.2, 10).translate(x, 1.1, 1.4));
    k.add('fire', new ConeGeometry(0.2, 0.45, 8).translate(x, 1.42, 1.4));
  }
  return k.out();
};

/** Mess Hall (horde 18/19): a long table under a hide awning with a roasting spit; the upgrade a second table. */
const messHall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  house(k, { x: 0, z: -1.0, w: 3.0, d: 1.4, wallH: 1.1, roofH: 1.0, wall: 'wood', roof: THATCH });
  const tables = up(ctx) ? [0.3, 1.2] : [0.6];
  for (const z of tables) {
    k.add('wood', box(-1.3, 1.3, 0.55, 0.65, z - 0.25, z + 0.25));
    for (const x of [-1.1, 1.1]) k.add('wood', box(x - 0.05, x + 0.05, 0, 0.55, z - 0.05, z + 0.05));
  }
  k.add('fire', new ConeGeometry(0.25, 0.4, 8).translate(1.9, 0.2, 0.4));
  k.add('wood', tube([1.5, 0.8, 0.4], [2.3, 0.8, 0.4], 0.03, 0.03, 4));
  k.add('hide-light', new SphereGeometry(0.2, 8, 6).scale(1.5, 1, 1).translate(1.9, 0.8, 0.4));
  return k.out();
};

/** Grail — Warlords' Monument: a huge stone warrior with a raised axe-like sword between skull totems. */
const monument: BuildingModel = () => {
  const k = new Kit();
  k.add(ROCK, box(-2.0, 2.0, 0, 0.5, -2.0, 2.0), box(-1.5, 1.5, 0.5, 1.3, -1.5, 1.5));
  statue(k, 0, 0, 8, ROCK, 'metal', 1.3);
  for (const x of [-1.8, 1.8]) {
    k.add('wood', new CylinderGeometry(0.12, 0.14, 3.0, 6).translate(x, 1.5, 1.6));
    k.add('bone', new SphereGeometry(0.25, 10, 8).translate(x, 3.1, 1.6));
  }
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Goblin Barracks: a cluster of small huts; the upgrade more huts and a palisade. */
const goblinBarracks: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  hut(k, -1.0, -0.3, 0.75, 0.9, 'hide');
  hut(k, 0.9, -0.5, 0.7, 0.9);
  if (up(ctx)) {
    hut(k, 0, 0.8, 0.6, 0.8, 'hide-light');
    palisade(k, -2.1, -1.5, 2.1, -1.5, 1.2);
  }
  return k.out();
};

/** Wolf Pen: a palisade ring with a kennel hut; the upgrade a watch post. */
const wolfPen: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  palisade(k, -2.0, -1.4, 2.0, -1.4, 1.1);
  palisade(k, -2.0, -1.4, -2.0, 1.4, 1.1);
  palisade(k, 2.0, -1.4, 2.0, 1.4, 1.1);
  hut(k, 0, -0.5, 0.8, 0.7, 'hide');
  for (let i = 0; i < 3; i++) k.add('bone', tube([rng.range(-1.4, 1.4), 0.05, rng.range(0.4, 1.2)], [rng.range(-1.4, 1.4), 0.05, rng.range(0.4, 1.2)], 0.05, 0.04, 5));
  if (up(ctx)) {
    for (const [x, z] of [[1.4, 0.8], [1.8, 0.8], [1.4, 1.2], [1.8, 1.2]]) k.add('wood', box(x - 0.05, x + 0.05, 0, 2.4, z - 0.05, z + 0.05));
    k.add('wood', box(1.3, 1.9, 2.2, 2.3, 0.7, 1.3));
    k.add(THATCH, new ConeGeometry(0.55, 0.6, 4).rotateY(Math.PI / 4).translate(1.6, 2.6, 1.0));
  }
  return k.out();
};

/** Orc Tower: a tall log tower with a lookout platform; the upgrade a second platform and tusks. */
const orcTower: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const h = up(ctx) ? 4.6 : 3.8;
  k.add('wood', new CylinderGeometry(0.8, 1.0, h, 10).translate(0, h / 2, 0));
  k.add('wood', new CylinderGeometry(1.3, 1.3, 0.15, 12).translate(0, h, 0));
  palisade(k, -1.2, 1.2, 1.2, 1.2, 0.6);
  k.add(THATCH, new ConeGeometry(1.3, 1.3, 10).translate(0, h + 1.2, 0));
  for (let i = 0; i < 4; i++) k.add('wood', box(-0.05, 0.05, h, h + 0.6, -0.05, 0.05).translate(Math.cos(i * 1.57 + 0.78) * 1.1, 0, Math.sin(i * 1.57 + 0.78) * 1.1));
  if (up(ctx)) tusks(k, 0, h * 0.45, 0.95, 1.0);
  return k.out();
};

/** Ogre Fort: a squat stone-and-log fort with a big door; the upgrade a palisade wall and a skull totem. */
const ogreFort: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(ROCK, box(-1.6, 1.6, 0, 1.8, -1.2, 0.8));
  palisade(k, -1.6, 0.85, -0.5, 0.85, 2.2);
  palisade(k, 0.5, 0.85, 1.6, 0.85, 2.2);
  k.add('shadow', box(-0.5, 0.5, 0, 1.5, 0.85, 0.87));
  k.add(THATCH, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(2.3, 1.0, 1.5).translate(0, 2.3, -0.2));
  if (up(ctx)) {
    palisade(k, -2.2, -1.4, -2.2, 1.4, 1.3);
    k.add('wood', new CylinderGeometry(0.1, 0.12, 2.5, 6).translate(2.1, 1.25, 1.2));
    k.add('bone', new SphereGeometry(0.22, 10, 8).translate(2.1, 2.6, 1.2));
  }
  return k.out();
};

/** Cliff Nest (rocs): a sandstone crag with a huge nest on top; the upgrade a second nest. */
const cliffNest: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('a'), 0, 0, 1.5, 4.2, ROCK);
  nestOn(k, rng.fork('n'), 0, 4.0, 0, 1.0);
  if (up(ctx)) {
    rockSpire(k, rng.fork('b'), 1.9, 0.5, 0.9, 2.8, ROCK);
    nestOn(k, rng.fork('m'), 1.9, 2.7, 0.5, 0.6);
  }
  return k.out();
};

function nestOn(k: Kit, rng: Rng, x: number, y: number, z: number, r: number): void {
  k.add('wood', new TorusGeometry(r, r * 0.3, 6, 14).rotateX(Math.PI / 2).translate(x, y + r * 0.2, z));
  for (let i = 0; i < 8; i++) {
    const a = rng.range(0, Math.PI * 2);
    k.add('wood', tube([x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6], [x + Math.cos(a + 1) * r * 1.3, y + r * 0.5, z + Math.sin(a + 1) * r * 1.3], 0.03, 0.02, 4));
  }
}

/** Cyclops Cave: a crag with a round cave and a single glowing eye-window; the upgrade boulders at the mouth. */
const cyclopsCave: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('a'), 0, -0.6, 1.9, 3.6, ROCK);
  k.add('shadow', new CylinderGeometry(0.7, 0.7, 0.02, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0.02, 0.95));
  k.add('fire', new SphereGeometry(0.2, 10, 8).translate(0, 2.5, 0.6));
  if (up(ctx)) for (let i = 0; i < 3; i++) k.add(ROCK, lump(rng.fork(`b${i}`), 0, [-1.4 + i * 1.4, 0, 1.4], 0.35, 0.8));
  return k.out();
};

/** Behemoth Lair: a huge cave in a crag ringed by giant bones; the upgrade a second peak and tusks. */
const behemothLair: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('a'), 0, -0.9, 2.1, u ? 5.4 : 4.6, ROCK);
  if (u) rockSpire(k, rng.fork('b'), -2.0, -0.2, 1.1, 3.4, ROCK);
  k.add('shadow', box(-0.9, 0.9, 0, 1.7, 0.95, 1.0));
  for (let i = 0; i < 4; i++) k.add('bone', new TorusGeometry(0.7, 0.07, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(1.2 + i * 0.3, 0, 1.2));
  if (u) tusks(k, 0, 1.9, 1.0, 1.5);
  return k.out();
};

const byLevel: BuildingModel[] = [goblinBarracks, wolfPen, orcTower, ogreFort, cliffNest, cyclopsCave, behemothLair];

export const models: FactionModels = {
  0: guild,
  1: guild,
  2: guild,
  5: tavern,
  10: hall,
  11: hall,
  12: hall,
  13: hall,
  14: market,
  15: silo,
  16: smith,
  17: escapeTunnel,
  18: messHall,
  19: messHall,
  21: freelancers,
  22: ballistaYard,
  23: valhalla,
  26: monument,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
