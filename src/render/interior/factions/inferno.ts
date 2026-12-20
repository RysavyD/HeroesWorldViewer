/**
 * Inferno (Peklo) — interior models, wave 4 (M8, T117): red and black stone, spiked towers with horns, glowing lava,
 * fire pits, iron cages and a burning demon deity. Symbolic shapes from the kit, following the Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { cloud, crenelBox, Kit, rockSpire, stall, stoneHall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const WALL = 'ashlar-red' as const;
const DARK = 'ashlar-dark' as const;
const ROOF = 'roof-dark' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** A dark tower with a steep spiked roof and two horns; returns the top. */
function spikeTower(k: Kit, x: number, z: number, r: number, h: number, wall: 'ashlar-red' | 'ashlar-dark' = DARK): number {
  k.add(wall, new CylinderGeometry(r * 0.85, r * 1.1, h, 8).translate(x, h / 2, z));
  k.add('fire', box(x - 0.08, x + 0.08, h * 0.6, h * 0.6 + 0.35, z + r * 0.9, z + r * 0.92));
  k.add(ROOF, new ConeGeometry(r * 1.2, r * 3.2, 8).translate(x, h + r * 1.6, z));
  for (const s of [-1, 1]) k.add('bone', tube([x + s * r * 0.8, h + 0.1, z], [x + s * r * 1.7, h + r * 1.4, z], r * 0.18, 0.02, 6));
  return h + r * 3.2;
}

/** Pool of glowing lava in a rim of dark rock. */
function lavaPool(k: Kit, rng: Rng, x: number, z: number, rx: number, rz: number): void {
  k.add('lava', new CylinderGeometry(1, 1, 0.04, 24).scale(rx, 1, rz).translate(x, 0.05, z));
  const n = Math.round((rx + rz) * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.add('lava-rock', lump(rng.fork(`r${i}`), 0, [x + Math.cos(a) * rx, 0.05, z + Math.sin(a) * rz], rng.range(0.15, 0.28), 0.6));
  }
}

/** Fire bowl on a short pillar. */
function brazier(k: Kit, x: number, z: number, h = 0.9): void {
  k.add('metal', new CylinderGeometry(0.08, 0.12, h, 6).translate(x, h / 2, z), new CylinderGeometry(0.28, 0.12, 0.2, 10).translate(x, h + 0.1, z));
  k.add('fire', new ConeGeometry(0.2, 0.45, 8).translate(x, h + 0.42, z));
}

/** Halls 10–13: a red keep with a spiked tower; more towers with each level, the capitol a burning crown. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0.2, w: 3.0, d: 2.2, wallH: 1.8 + lvl * 0.2, roofH: 1.2, wall: WALL, roof: ROOF });
  spikeTower(k, 0, -1.0, 0.7, 2.8 + lvl * 0.4);
  if (lvl >= 2) spikeTower(k, -1.9, -0.2, 0.5, 2.4 + lvl * 0.3);
  if (lvl >= 3) spikeTower(k, 1.9, -0.2, 0.5, 2.4 + lvl * 0.3);
  if (lvl >= 4) for (const x of [-1.2, 1.2]) brazier(k, x, 1.5, 1.2);
  return k.out();
};

/** Mage guild 0–4: a black obelisk-like tower, a tier with fire windows per level, a burning orb on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(DARK, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const r = 0.95 - i * 0.12;
    k.add(i % 2 ? WALL : DARK, new CylinderGeometry(r, r + 0.08, 1.4, 6).translate(0, y + 0.7, 0));
    k.add('fire', box(-0.1, 0.1, y + 0.45, y + 0.95, r - 0.05, r + 0.01));
    y += 1.4;
  }
  k.add(ROOF, new ConeGeometry(0.95 - lvl * 0.12 + 0.2, 1.6, 6).translate(0, y + 0.8, 0));
  k.add('fire', new SphereGeometry(0.25, 10, 8).translate(0, y + 1.8, 0));
  return k.out();
};

const tavern: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.5, roofH: 1.3, wall: WALL, roof: ROOF });
  k.add(DARK, box(0.9, 1.3, 1.6, 3.4, -0.8, -0.4));
  k.add('fire', box(0.95, 1.25, 3.4, 3.5, -0.75, -0.45));
  brazier(k, -1.3, 1.2);
  k.add('metal', box(1.2, 1.6, 1.3, 1.7, 0.95, 1.0));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'gem-red');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'roof-dark');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'cloth');
  brazier(k, 0, 1.2, 0.7);
  return k.out();
};

/** Resource silo: a black vault with heaps of yellow mercury flasks (Inferno's resource) and a sulphur heap. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  k.add(DARK, new CylinderGeometry(0.9, 1.1, 2.0, 8).translate(-0.3, 1.0, -0.2));
  k.add(ROOF, new ConeGeometry(1.2, 1.2, 8).translate(-0.3, 2.6, -0.2));
  for (let i = 0; i < 5; i++) k.add('metal', new SphereGeometry(0.16, 8, 6).translate(0.9 + (i % 3) * 0.3, 0.16 + Math.floor(i / 3) * 0.28, 0.7));
  k.add('sulfur', lump(rng, 0, [1.0, 0, -0.5], 0.45, 0.6));
  return k.out();
};

/** Blacksmith: a red forge with an open furnace mouth and a lava trough. */
const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.6, d: 1.6, wallH: 1.6, roofH: 1.0, wall: WALL, roof: ROOF });
  k.add(DARK, box(0.7, 1.1, 0, 3.0, -0.9, -0.5));
  k.add('fire', box(0.75, 1.05, 3.0, 3.1, -0.85, -0.55), box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('lava', box(-1.2, 1.2, 0, 0.1, 0.6, 0.9));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  return k.out();
};

/** Birthing Pools (horde 18/19): bubbling lava pools with imp eggs; the upgrade a second pool and a brazier ring. */
const birthingPools: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  lavaPool(k, rng.fork('a'), -0.7, 0, 1.2, 0.9);
  for (let i = 0; i < 4; i++) k.add('bone', new SphereGeometry(0.15, 8, 6).scale(1, 1.3, 1).translate(-0.7 + Math.cos(i * 1.6) * 0.5, 0.15, Math.sin(i * 1.6) * 0.4));
  if (up(ctx)) {
    lavaPool(k, rng.fork('b'), 1.3, 0.4, 0.8, 0.7);
    for (const [x, z] of [[-1.8, -1.0], [0.4, -1.2], [2.0, -0.6]]) brazier(k, x, z);
  }
  return k.out();
};

/** Brimstone Stormclouds (21): a black spire under a dark cloud raining fire. */
const stormclouds: BuildingModel = (rng) => {
  const k = new Kit();
  rockSpire(k, rng.fork('s'), 0, 0, 1.0, 3.6, 'lava-rock');
  cloud(k, rng.fork('c'), 0, 5.4, 0, 1.8, 'stone-dark');
  for (let i = 0; i < 6; i++) k.add('fire', box(-0.03, 0.03, 0, 1.4, -0.03, 0.03).rotateZ(0.2).translate(rng.range(-1.4, 1.4), 3.4, rng.range(-0.8, 0.8)));
  return k.out();
};

/** Castle Gate (22): a massive gate with a glowing portal between two horned towers. */
const castleGate: BuildingModel = () => {
  const k = new Kit();
  for (const x of [-1.6, 1.6]) spikeTower(k, x, 0, 0.7, 3.2, WALL);
  k.add(DARK, box(-1.2, 1.2, 2.4, 3.2, -0.4, 0.4));
  crenelBox(k, -1.2, 1.2, -0.4, 0.4, 3.2, DARK);
  k.add('lava', box(-0.9, 0.9, 0, 2.4, -0.05, 0.05));
  k.add('fire', box(-0.95, 0.95, 2.35, 2.45, -0.1, 0.1));
  return k.out();
};

/** Order of Fire (23): a temple with a great fire bowl on a stepped pyramid. */
const orderOfFire: BuildingModel = () => {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.add(i % 2 ? WALL : DARK, box(-1.8 + i * 0.5, 1.8 - i * 0.5, i * 0.6, (i + 1) * 0.6, -1.6 + i * 0.5, 1.6 - i * 0.5));
  k.add('metal', new CylinderGeometry(0.7, 0.3, 0.5, 12).translate(0, 2.05, 0));
  k.add('fire', new ConeGeometry(0.6, 1.6, 10).translate(0, 3.0, 0));
  for (const [x, z] of [[-1.6, 1.4], [1.6, 1.4]]) brazier(k, x, z, 1.4);
  return k.out();
};

/** Cages (horde 24/25): iron cages with hell hounds' chains; the upgrade more cages. */
const cages: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const n = up(ctx) ? 3 : 2;
  for (let c = 0; c < n; c++) {
    const cx = -1.4 + (2.8 * c) / Math.max(1, n - 1);
    k.add(DARK, box(cx - 0.7, cx + 0.7, 0, 0.2, -0.6, 0.6));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add('metal', new CylinderGeometry(0.03, 0.03, 1.6, 4).translate(cx + Math.cos(a) * 0.55, 1.0, Math.sin(a) * 0.5));
    }
    k.add('metal', new TorusGeometry(0.55, 0.05, 4, 12).rotateX(Math.PI / 2).translate(cx, 1.8, 0), new ConeGeometry(0.6, 0.5, 8).translate(cx, 2.05, 0));
  }
  return k.out();
};

/** Grail — Deity of Fire: a giant horned demon idol with a burning crown, over a lava moat. */
const deity: BuildingModel = (rng) => {
  const k = new Kit();
  lavaPool(k, rng.fork('l'), 0, 0, 2.4, 2.0);
  k.add(DARK, new CylinderGeometry(1.0, 1.4, 2.0, 8).translate(0, 1.0, 0));
  k.add(WALL, new CylinderGeometry(0.7, 1.0, 3.6, 8).translate(0, 3.8, 0));
  k.add(WALL, new SphereGeometry(0.75, 10, 8).translate(0, 6.0, 0));
  for (const s of [-1, 1]) {
    k.add('bone', tube([s * 0.5, 6.4, 0], [s * 1.4, 7.6, 0.2], 0.22, 0.03, 6));
    k.add(WALL, tube([s * 0.8, 5.2, 0], [s * 1.8, 6.4, 0.6], 0.25, 0.18, 6));
    k.add('fire', new SphereGeometry(0.3, 8, 6).translate(s * 1.9, 6.6, 0.7));
  }
  k.add('fire', new SphereGeometry(0.12, 6, 4).translate(-0.25, 6.1, 0.65), new SphereGeometry(0.12, 6, 4).translate(0.25, 6.1, 0.65));
  k.add('fire', new ConeGeometry(0.8, 1.4, 10).translate(0, 7.3, 0));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Imp Crucible: a huge iron cauldron over fire; the upgrade a second one and a chimney. */
const impCrucible: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(DARK, box(-1.4, 1.4, 0, 0.6, -1.0, 1.0));
  k.add('fire', box(-1.0, 1.0, 0.6, 0.75, -0.7, 0.7));
  k.add('metal', new SphereGeometry(1.0, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, 1.7, 0), new TorusGeometry(1.0, 0.08, 6, 20).rotateX(Math.PI / 2).translate(0, 1.7, 0));
  k.add('lava', new CylinderGeometry(0.92, 0.92, 0.02, 20).translate(0, 1.6, 0));
  if (up(ctx)) {
    k.add('metal', new SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(1.9, 1.0, 0.6));
    k.add(DARK, new CylinderGeometry(0.25, 0.3, 3.4, 8).translate(-1.6, 1.7, -0.8));
  }
  return k.out();
};

/** Hall of Sins (gogs): a red hall with horned gables and fire windows; the upgrade a spiked tower. */
const hallOfSins: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: 0, w: 3.4, d: 2.2, wallH: 2.0, roofH: 1.4, wall: WALL, roof: ROOF });
  for (const x of [-1.0, 1.0]) k.add('fire', box(x - 0.15, x + 0.15, 0.8, 1.5, 1.1, 1.12));
  if (up(ctx)) spikeTower(k, 1.9, -0.6, 0.6, 3.2);
  return k.out();
};

/** Kennels (hell hounds): low stone kennels round a yard with chains; the upgrade a second kennel and a brazier. */
const kennels: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: -0.8, z: -0.8, w: 2.4, d: 1.4, wallH: 1.0, roofH: 0.8, wall: DARK, roof: ROOF });
  for (let i = 0; i < 3; i++) k.add('bone', tube([rng.range(-1, 1), 0.05, rng.range(0.4, 1.2)], [rng.range(-1, 1), 0.05, rng.range(0.4, 1.2)], 0.05, 0.04, 5));
  if (up(ctx)) {
    stoneHall(k, { x: 1.4, z: -0.4, w: 1.4, d: 1.6, wallH: 1.0, roofH: 0.8, wall: DARK, roof: ROOF, rot: -0.4 });
    brazier(k, 0.4, 1.0);
  }
  return k.out();
};

/** Demon Gate: a gateway of two horned pillars with a red glowing portal; the upgrade a crown of spikes. */
const demonGate: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(DARK, box(-2.0, 2.0, 0, 0.3, -1.0, 1.0));
  for (const x of [-1.3, 1.3]) {
    k.add(WALL, box(x - 0.4, x + 0.4, 0.3, 3.4, -0.4, 0.4));
    k.add('bone', tube([x, 3.4, 0], [x * 1.3, 4.6, 0.2], 0.22, 0.03, 6));
  }
  k.add(WALL, box(-1.7, 1.7, 3.0, 3.6, -0.4, 0.4));
  k.add('lava', box(-0.9, 0.9, 0.3, 3.0, -0.05, 0.05));
  if (up(ctx)) for (let i = 0; i < 5; i++) k.add(DARK, new ConeGeometry(0.15, 0.8, 5).translate(-1.2 + i * 0.6, 4.0, 0));
  return k.out();
};

/** Hell Hole (pit fiends): a burning crater in black rock; the upgrade spikes around its rim. */
const hellHole: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.add('lava-rock', lump(rng.fork(`r${i}`), 1, [Math.cos(a) * 1.6, 0, Math.sin(a) * 1.4], rng.range(0.5, 0.8), 0.7));
  }
  k.add('lava', new CylinderGeometry(1.3, 1.3, 0.04, 20).translate(0, 0.1, 0));
  k.add('fire', new ConeGeometry(0.8, 2.2, 8).translate(0, 1.2, 0));
  if (up(ctx)) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    k.add(DARK, new ConeGeometry(0.2, 1.8, 5).translate(Math.cos(a) * 2.0, 0.9, Math.sin(a) * 1.7));
  }
  return k.out();
};

/** Fire Lake (efreet): a lava lake with a rock island and a pillar of flame; the upgrade a fire column on each side. */
const fireLake: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  lavaPool(k, rng.fork('l'), 0, 0.3, 2.2, 1.4);
  k.add('lava-rock', lump(rng.fork('i'), 1, [0, 0, 0.2], 0.8, 0.7));
  k.add('fire', new ConeGeometry(0.5, 2.6, 8).translate(0, 1.6, 0.2));
  if (up(ctx)) for (const x of [-1.5, 1.5]) k.add('fire', new ConeGeometry(0.3, 1.8, 8).translate(x, 0.9, 0.3));
  return k.out();
};

/** Forsaken Palace (devils): a tall black palace of spiked towers; the upgrade taller with a burning crown. */
const forsakenPalace: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  stoneHall(k, { x: 0, z: 0.4, w: 3.2, d: 2.0, wallH: 2.4, roofH: 1.3, wall: DARK, roof: ROOF });
  spikeTower(k, 0, -0.8, 0.8, u ? 5.4 : 4.4, WALL);
  for (const x of [-1.9, 1.9]) spikeTower(k, x, -0.2, 0.55, u ? 3.8 : 3.2);
  if (u) for (let i = 0; i < 6; i++) k.add('fire', new ConeGeometry(0.1, 0.5, 5).translate(Math.cos(i) * 0.7, 5.6, -0.8 + Math.sin(i) * 0.7));
  return k.out();
};

const byLevel: BuildingModel[] = [impCrucible, hallOfSins, kennels, demonGate, hellHole, fireLake, forsakenPalace];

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
  18: birthingPools,
  19: birthingPools,
  21: stormclouds,
  22: castleGate,
  23: orderOfFire,
  24: cages,
  25: cages,
  26: deity,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
