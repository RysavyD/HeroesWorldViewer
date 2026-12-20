/**
 * Dungeon (Kobka) — interior models, wave 6 (M8, T119): an underground town of dark crags and caves, purple stone
 * halls with pointed roofs, giant mushrooms, glowing eyes and a swirling mana vortex. Symbolic shapes from the kit,
 * following the Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { crenelBox, Kit, rockSpire, stall, statue, stoneHall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const WALL = 'ashlar-dark' as const;
const ROCK = 'stone-dark' as const;
const ROOF = 'roof-dark' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Giant mushroom: stalk and a flat cap. */
function mushroom(k: Kit, x: number, z: number, h: number, r: number): void {
  k.add('bone', new CylinderGeometry(r * 0.2, r * 0.28, h, 8).translate(x, h / 2, z));
  k.add('mushroom', new SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(x, h - 0.05, z));
}

/** A cave mouth in a crag: rock spire behind a dark opening; returns nothing. */
function cave(k: Kit, rng: Rng, x: number, z: number, r: number, h: number, w = 0.6): void {
  rockSpire(k, rng, x, z - r * 0.4, r, h, ROCK);
  k.add('shadow', box(x - w, x + w, 0, w * 1.8, z + r * 0.5, z + r * 0.52));
}

/** Pointed-roof tower of dark stone with a red window; returns the top. */
function darkTower(k: Kit, x: number, z: number, r: number, h: number): number {
  k.add(WALL, new CylinderGeometry(r, r * 1.1, h, 10).translate(x, h / 2, z));
  k.add('gem-red', box(x - 0.08, x + 0.08, h * 0.6, h * 0.6 + 0.35, z + r * 0.95, z + r * 0.97));
  k.add(ROOF, new ConeGeometry(r * 1.25, r * 3, 10).translate(x, h + r * 1.5, z));
  return h + r * 3;
}

/** Halls 10–13: a stone hall carved into a crag; towers per level, the capitol a red crystal on top. */
const hall: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  rockSpire(k, rng.fork('r'), 0, -1.4, 1.6, 3.0 + lvl * 0.6, ROCK);
  stoneHall(k, { x: 0, z: 0.4, w: 3.0, d: 1.8, wallH: 1.6 + lvl * 0.2, roofH: 1.2, wall: WALL, roof: ROOF });
  if (lvl >= 2) darkTower(k, -1.9, -0.2, 0.5, 2.4 + lvl * 0.3);
  if (lvl >= 3) darkTower(k, 1.9, -0.2, 0.5, 2.4 + lvl * 0.3);
  if (lvl >= 4) k.add('gem-red', new ConeGeometry(0.35, 1.2, 6).translate(0, 3.0 + lvl * 0.6 + 0.4, -1.4));
  return k.out();
};

/** Mage guild 0–4: a dark tower, a tier with a purple window per level, a floating crystal on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(WALL, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const r = 0.95 - i * 0.12;
    k.add(i % 2 ? ROCK : WALL, new CylinderGeometry(r, r + 0.06, 1.4, 10).translate(0, y + 0.7, 0));
    k.add('portal', box(-0.1, 0.1, y + 0.4, y + 0.95, r - 0.02, r + 0.02));
    y += 1.4;
  }
  k.add(ROOF, new ConeGeometry(0.95 - lvl * 0.12 + 0.2, 1.6, 10).translate(0, y + 0.8, 0));
  k.add('crystal', new ConeGeometry(0.2, 0.5, 6).translate(0, y + 2.0, 0), new ConeGeometry(0.2, 0.5, 6).rotateX(Math.PI).translate(0, y + 1.5, 0));
  return k.out();
};

const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.5, roofH: 1.2, wall: WALL, roof: ROOF });
  k.add(ROCK, box(0.9, 1.25, 1.6, 3.2, -0.8, -0.45));
  mushroom(k, -1.6, 1.0, 0.9, 0.5);
  k.add('metal', box(1.2, 1.6, 1.3, 1.7, 0.95, 1.0));
  k.add('stone', lump(rng, 0, [1.5, 0, 1.2], 0.25, 0.7));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'gem-red');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'roof-dark');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'hide-dark');
  mushroom(k, 1.9, 1.2, 0.8, 0.4);
  return k.out();
};

/** Resource silo: a cave store with a heap of sulphur (Dungeon's resource). */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  cave(k, rng.fork('c'), -0.3, -0.3, 1.3, 2.4, 0.5);
  k.add('sulfur', lump(rng.fork('s'), 0, [1.1, 0, 0.7], 0.55, 0.6));
  return k.out();
};

/** Blacksmith: a forge in a rock niche with a glowing furnace and an anvil. */
const smith: BuildingModel = (rng) => {
  const k = new Kit();
  rockSpire(k, rng.fork('r'), 0, -0.9, 1.3, 2.6, ROCK);
  k.add(WALL, box(-1.1, 1.1, 0, 1.2, -0.6, 0.4));
  k.add('fire', box(-0.4, 0.4, 0.1, 0.7, 0.4, 0.42));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.9, 1.15), box(0.6, 0.8, 0, 0.45, 0.95, 1.1));
  return k.out();
};

/** Artifact Merchants (17): a dark domed shop with red gems on stands. */
const artifactMerchants: BuildingModel = () => {
  const k = new Kit();
  darkTower(k, 0, -0.4, 1.1, 2.0);
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i;
    k.add(WALL, new CylinderGeometry(0.12, 0.15, 0.8, 8).translate(x, 0.4, 1.1));
    k.add(i % 2 ? 'gem-red' : 'gold', new SphereGeometry(0.16, 10, 8).translate(x, 0.95, 1.1));
  }
  return k.out();
};

/** Mana Vortex (21): a swirl of purple rings rising over a stone basin. */
const manaVortex: BuildingModel = () => {
  const k = new Kit();
  k.add(WALL, new CylinderGeometry(1.5, 1.6, 0.5, 16).translate(0, 0.25, 0));
  k.add('portal', new CylinderGeometry(1.3, 1.3, 0.02, 16).translate(0, 0.5, 0));
  for (let i = 0; i < 6; i++) k.add('portal', new TorusGeometry(0.4 + i * 0.22, 0.05, 6, 20).rotateX(Math.PI / 2 + 0.15 * (i % 2 ? 1 : -1)).translate(0, 0.9 + i * 0.6, 0));
  return k.out();
};

/** Portal of Summoning (22): a rock arch with a glowing portal. */
const portalOfSummoning: BuildingModel = (rng) => {
  const k = new Kit();
  for (const x of [-1.3, 1.3]) rockSpire(k, rng.fork(`p${x}`), x, 0, 0.6, 3.4, ROCK, -x * 0.15);
  k.add(ROCK, lump(rng.fork('t'), 0, [0, 3.3, 0], 1.0, 0.5));
  k.add('portal', new CylinderGeometry(1.0, 1.0, 0.06, 20).scale(1, 1, 1.4).rotateX(Math.PI / 2).translate(0, 1.6, 0));
  return k.out();
};

/** Battle Scholar Academy (23): a stern hall with crenellations and a weapons rack. */
const academy: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 3.2, d: 2.0, wallH: 2.0, roofH: 1.2, wall: WALL, roof: ROOF });
  crenelBox(k, -1.6, 1.6, -1.5, 0.5, 2.0, WALL);
  for (let i = 0; i < 4; i++) k.add('metal', box(-0.03, 0.03, 0, 1.2, -0.02, 0.02).rotateZ(0.12).translate(-0.6 + i * 0.4, 0, 1.0));
  k.add('wood', box(-0.9, 0.9, 0.9, 1.0, 0.95, 1.05));
  return k.out();
};

/** Mushroom Rings (horde 18/19): a ring of giant mushrooms; the upgrade a second, larger ring. */
const mushroomRings: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const rings = up(ctx) ? [[1.4, 8], [0.6, 4]] : [[1.3, 7]];
  for (const [r, n] of rings) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r;
    mushroom(k, Math.cos(a) * r * 1.3, Math.sin(a) * r, rng.range(0.5, 1.1) * (r > 1 ? 1 : 1.6), rng.range(0.3, 0.45));
  }
  return k.out();
};

/** Grail — Guardian of Earth: a colossal stone figure growing out of a crag, red gem eyes. */
const guardianOfEarth: BuildingModel = (rng) => {
  const k = new Kit();
  rockSpire(k, rng.fork('r'), 0, -0.6, 2.2, 3.5, ROCK);
  statue(k, 0, 0.3, 6.5, 'stone-dark', 'metal', 1.2);
  k.add('gem-red', new SphereGeometry(0.12, 8, 6).translate(-0.18, 1.2 + 5.95, 0.85), new SphereGeometry(0.12, 8, 6).translate(0.18, 1.2 + 5.95, 0.85));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Warren (troglodytes): burrow holes in a low rock mound; the upgrade more holes and a stone hut. */
const warren: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add(ROCK, lump(rng, 1, [0, -0.2, -0.4], 2.0, 0.55));
  const holes = up(ctx) ? [[-1.0, 0.4], [0.2, 0.7], [1.2, 0.3]] : [[-0.6, 0.6], [0.8, 0.5]];
  for (const [x, z] of holes) k.add('shadow', new CylinderGeometry(0.32, 0.32, 0.02, 12).rotateX(Math.PI / 2 - 0.3).translate(x, 0.35, z + 0.4));
  if (up(ctx)) stoneHall(k, { x: -1.8, z: 0.6, w: 1.0, d: 1.0, wallH: 0.8, roofH: 0.6, wall: WALL, roof: ROOF });
  return k.out();
};

/** Harpy Loft: a tall crag with nests on ledges; the upgrade a second crag. */
const harpyLoft: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('a'), 0, 0, 1.2, 4.6, ROCK);
  for (const [y, x] of [[2.0, -0.9], [3.4, 0.8]]) {
    k.add(ROCK, box(x - 0.6, x + 0.6, y, y + 0.15, -0.3, 0.7));
    k.add('wood', new TorusGeometry(0.3, 0.1, 5, 10).rotateX(Math.PI / 2).translate(x, y + 0.22, 0.2));
  }
  if (up(ctx)) rockSpire(k, rng.fork('b'), 1.8, 0.6, 0.8, 3.2, ROCK);
  return k.out();
};

/** Pillar of Eyes (beholders): a carved stone pillar with glowing eyes; the upgrade a floating eye on top. */
const pillarOfEyes: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-1.0, 1.0, 0, 0.3, -1.0, 1.0));
  k.add(WALL, new CylinderGeometry(0.6, 0.75, 4.0, 8).translate(0, 2.3, 0));
  for (let i = 0; i < 3; i++) {
    k.add('bone', new SphereGeometry(0.2, 10, 8).translate(0, 1.2 + i * 1.1, 0.68 - i * 0.04));
    k.add('gem-red', new SphereGeometry(0.09, 8, 6).translate(0, 1.2 + i * 1.1, 0.86 - i * 0.04));
  }
  if (up(ctx)) {
    k.add('hide-dark', new SphereGeometry(0.55, 14, 10).translate(0, 5.1, 0));
    k.add('bone', new SphereGeometry(0.25, 10, 8).translate(0, 5.1, 0.42));
    for (let i = 0; i < 5; i++) k.add('hide-dark', tube([0, 5.4, 0], [Math.cos(i * 1.25) * 0.7, 6.0, Math.sin(i * 1.25) * 0.7], 0.05, 0.03, 4));
  }
  return k.out();
};

/** Chapel of Stilled Voices (medusas): a dark chapel with a pointed roof and stone statues; the upgrade a tower. */
const chapel: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.4, w: 2.4, d: 2.6, wallH: 2.0, roofH: 1.8, wall: WALL, roof: ROOF });
  for (const x of [-1.4, 1.4]) statue(k, x, 1.2, 1.4, 'stone', 'stone');
  if (up(ctx)) darkTower(k, 1.6, -1.2, 0.5, 3.6);
  return k.out();
};

/** Labyrinth (minotaurs): low maze walls of dark stone round a central horned gate; the upgrade higher walls. */
const labyrinth: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const h = up(ctx) ? 1.3 : 0.9;
  const walls: [number, number, number, number][] = [[-2.2, 2.2, -1.8, -1.5], [-2.2, -1.9, -1.8, 1.6], [1.9, 2.2, -1.8, 1.6], [-1.5, 1.5, -1.0, -0.7], [-1.5, -1.2, -1.0, 0.9], [1.2, 1.5, -0.3, 0.9], [-0.6, 0.9, 0.9, 1.2]];
  for (const [x0, x1, z0, z1] of walls) k.add(WALL, box(x0, x1, 0, h, z0, z1));
  k.add(WALL, box(-0.5, 0.5, 0, 1.8, -0.4, 0.0));
  for (const s of [-1, 1]) k.add('bone', tube([s * 0.4, 1.8, -0.2], [s * 0.9, 2.5, -0.1], 0.12, 0.02, 6));
  return k.out();
};

/** Manticore Lair: a rocky cave with bones at the entrance; the upgrade a second crag and a red glow. */
const manticoreLair: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  cave(k, rng.fork('c'), 0, -0.2, 1.7, 3.4, 0.65);
  for (let i = 0; i < 4; i++) k.add('bone', tube([rng.range(-1.2, 1.2), 0.05, rng.range(1.0, 1.6)], [rng.range(-1.2, 1.2), 0.05, rng.range(1.0, 1.6)], 0.05, 0.04, 5));
  if (up(ctx)) {
    rockSpire(k, rng.fork('b'), -1.9, 0.0, 0.9, 2.6, ROCK);
    k.add('gem-red', box(-0.3, 0.3, 0.4, 0.8, 0.86, 0.88));
  }
  return k.out();
};

/** Dragon Cave: a huge black crag with a wide cave mouth glowing red; the upgrade a second peak and gold. */
const dragonCave: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('a'), 0, -0.9, 2.0, u ? 6.0 : 5.0, ROCK);
  if (u) rockSpire(k, rng.fork('b'), -2.0, -0.2, 1.1, 3.8, ROCK);
  k.add('shadow', box(-0.9, 0.9, 0, 1.7, 0.95, 1.0));
  k.add('fire', box(-0.5, 0.5, 0, 0.3, 0.9, 0.98));
  if (u) for (let i = 0; i < 5; i++) k.add('gold', new SphereGeometry(0.12, 8, 6).translate(-0.8 + i * 0.4, 0.1, 1.2));
  return k.out();
};

const byLevel: BuildingModel[] = [warren, harpyLoft, pillarOfEyes, chapel, labyrinth, manticoreLair, dragonCave];

export const models: FactionModels = {
  0: guild,
  1: guild,
  2: guild,
  3: guild,
  4: guild,
  5: tavern,
  10: hall,
  11: hall,
  12: hall,
  13: hall,
  14: market,
  15: silo,
  16: smith,
  17: artifactMerchants,
  18: mushroomRings,
  19: mushroomRings,
  21: manaVortex,
  22: portalOfSummoning,
  23: academy,
  26: guardianOfEarth,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
