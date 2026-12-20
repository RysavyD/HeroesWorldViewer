/**
 * Necropolis (Nekropole) — interior models, wave 5 (M8, T118): grey-black gothic stone, needle spires, tombs and
 * gravestones, bone ornaments, dead trees and a sickly green glow. Symbolic shapes from the kit, following the Rampart
 * conventions.
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { cloud, crenelBox, dome, fence, Kit, rockSpire, stall, statue, stoneHall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const WALL = 'stone-dark' as const;
const DARK = 'ashlar-dark' as const;
const ROOF = 'roof-dark' as const;
const GLOW = 'gem-green' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** A gothic needle spire: a square shaft with a tall pyramid; returns the top. */
function spire(k: Kit, x: number, z: number, half: number, h: number, wall: 'stone-dark' | 'ashlar-dark' = DARK): number {
  k.add(wall, box(x - half, x + half, 0, h, z - half, z + half));
  k.add(GLOW, box(x - 0.07, x + 0.07, h * 0.55, h * 0.55 + 0.5, z + half, z + half + 0.02));
  const rh = half * 5;
  k.add(ROOF, new ConeGeometry(half * 1.5, rh, 4).rotateY(Math.PI / 4).translate(x, h + rh / 2, z));
  return h + rh;
}

/** A gravestone at (x, z), turned by `rot`. */
function gravestone(k: Kit, x: number, z: number, rot = 0, s = 1): void {
  k.add(WALL, box(-0.18 * s, 0.18 * s, 0, 0.5 * s, -0.05, 0.05).rotateY(rot).translate(x, 0, z));
  k.add(WALL, new CylinderGeometry(0.18 * s, 0.18 * s, 0.1, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(rot).translate(x, 0.5 * s, z));
}

/** A bare dead tree of a few crooked branches. */
function deadTree(k: Kit, rng: Rng, x: number, z: number, h: number): void {
  k.add('bark', tube([x, 0, z], [x + rng.range(-0.2, 0.2), h, z + rng.range(-0.2, 0.2)], 0.14 * h / 2, 0.03, 6));
  for (let i = 0; i < 4; i++) {
    const y = h * rng.range(0.45, 0.85), a = rng.range(0, Math.PI * 2), l = h * rng.range(0.25, 0.4);
    k.add('bark', tube([x, y, z], [x + Math.cos(a) * l, y + l * 0.6, z + Math.sin(a) * l], 0.05, 0.015, 4));
  }
}

/** Halls 10–13: a dark gothic hall with a needle spire; more spires per level, the capitol a green-lit crown. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0.3, w: 3.0, d: 2.0, wallH: 1.8 + lvl * 0.2, roofH: 1.6, wall: DARK, roof: ROOF });
  spire(k, 0, -1.0, 0.55, 2.6 + lvl * 0.5);
  if (lvl >= 2) spire(k, -1.9, -0.3, 0.38, 2.2 + lvl * 0.3);
  if (lvl >= 3) spire(k, 1.9, -0.3, 0.38, 2.2 + lvl * 0.3);
  if (lvl >= 4) k.add(GLOW, new TorusGeometry(0.7, 0.06, 6, 16).rotateX(Math.PI / 2).translate(0, 2.6 + lvl * 0.5 + 0.3, -1.0));
  return k.out();
};

/** Mage guild 0–4: a black square tower, a storey with a green window per level, glowing orb on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(WALL, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const h = 0.95 - i * 0.12;
    k.add(i % 2 ? WALL : DARK, box(-h, h, y, y + 1.4, -h, h));
    k.add(GLOW, box(-0.1, 0.1, y + 0.4, y + 0.95, h, h + 0.02));
    y += 1.4;
  }
  const h = 0.95 - lvl * 0.12 + 0.15;
  k.add(ROOF, new ConeGeometry(h * 1.5, 2.0, 4).rotateY(Math.PI / 4).translate(0, y + 1.0, 0));
  k.add(GLOW, new SphereGeometry(0.22, 10, 8).translate(0, y + 2.25, 0));
  return k.out();
};

const tavern: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.5, roofH: 1.4, wall: DARK, roof: ROOF });
  k.add(WALL, box(0.9, 1.25, 1.6, 3.4, -0.8, -0.45));
  k.add('bone', new SphereGeometry(0.18, 8, 6).translate(1.4, 1.5, 1.0));
  k.add('wood', box(-0.6, 0.6, 0.35, 0.42, 1.05, 1.35));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'roof-dark');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'cloth');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'hide-dark');
  for (let i = 0; i < 3; i++) k.add('bone', new SphereGeometry(0.12, 8, 6).translate(-0.4 + i * 0.4, 0.12, 1.2));
  return k.out();
};

/** Resource silo: a dark crypt-like store with ore and timber. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  stoneHall(k, { x: -0.3, z: -0.3, w: 1.8, d: 1.6, wallH: 1.4, roofH: 1.2, wall: DARK, roof: ROOF });
  k.add('stone-dark', lump(rng, 0, [1.1, 0, 0.5], 0.5, 0.6));
  for (let i = 0; i < 3; i++) k.add('wood', new CylinderGeometry(0.1, 0.1, 1.1, 6).rotateX(Math.PI / 2).translate(1.1 + i * 0.22, 0.1, -0.5));
  return k.out();
};

/** Blacksmith: a black forge with a green-burning furnace. */
const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.6, d: 1.6, wallH: 1.5, roofH: 1.2, wall: DARK, roof: ROOF });
  k.add(WALL, box(0.7, 1.1, 0, 3.0, -0.9, -0.5));
  k.add(GLOW, box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  return k.out();
};

/** Cover of Darkness (17): a black obelisk exhaling a dark cloud. */
const coverOfDarkness: BuildingModel = (rng) => {
  const k = new Kit();
  k.add(DARK, box(-1.0, 1.0, 0, 0.3, -1.0, 1.0));
  k.add(WALL, new CylinderGeometry(0.2, 0.55, 4.0, 4).rotateY(Math.PI / 4).translate(0, 2.3, 0));
  cloud(k, rng.fork('c'), 0, 4.8, 0, 1.6, 'stone-dark');
  return k.out();
};

/** Necromancy Amplifier (21): a ring of bone pillars round a green glowing orb on a pedestal. */
const amplifier: BuildingModel = () => {
  const k = new Kit();
  k.add(DARK, new CylinderGeometry(1.8, 1.9, 0.3, 16).translate(0, 0.15, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add('bone', tube([Math.cos(a) * 1.4, 0.3, Math.sin(a) * 1.4], [Math.cos(a) * 0.9, 3.0, Math.sin(a) * 0.9], 0.12, 0.04, 6));
  }
  k.add(WALL, new CylinderGeometry(0.3, 0.4, 1.6, 8).translate(0, 1.1, 0));
  k.add(GLOW, new SphereGeometry(0.55, 14, 10).translate(0, 2.5, 0));
  return k.out();
};

/** Skeleton Transformer (22): a dark machine house with a funnel and bone heaps. */
const transformer: BuildingModel = (rng) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.6, w: 2.8, d: 1.8, wallH: 1.8, roofH: 1.1, wall: DARK, roof: ROOF });
  k.add('metal', new CylinderGeometry(0.7, 0.2, 1.2, 10).translate(0, 3.4, -0.6), new CylinderGeometry(0.2, 0.2, 0.8, 8).translate(0, 2.5, -0.6));
  for (let i = 0; i < 6; i++) k.add('bone', tube([rng.range(-1.4, 1.4), 0.06, rng.range(0.6, 1.4)], [rng.range(-1.4, 1.4), 0.06, rng.range(0.6, 1.4)], 0.05, 0.04, 5));
  k.add('bone', new SphereGeometry(0.16, 8, 6).translate(-0.9, 0.16, 1.0), new SphereGeometry(0.16, 8, 6).translate(1.0, 0.16, 0.9));
  return k.out();
};

/** Unearthed Graves (horde 18/19): opened graves with heaps of earth; the upgrade a fence and more graves. */
const unearthedGraves: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const n = up(ctx) ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const x = -1.6 + (i % 3) * 1.6, z = i < 3 ? -0.6 : 0.9;
    k.add('shadow', box(x - 0.3, x + 0.3, 0.01, 0.03, z - 0.5, z + 0.5));
    k.add('soil', lump(rng.fork(`s${i}`), 0, [x + 0.5, 0, z], 0.3, 0.5));
    gravestone(k, x, z - 0.65, 0, 1.2);
  }
  if (up(ctx)) fence(k, [[-2.3, -1.4], [2.3, -1.4], [2.3, 1.6], [-2.3, 1.6], [-2.3, -1.4]], 0.7);
  return k.out();
};

/** Grail — Soul Prison: a huge black cage-tower of bone ribs with green souls inside. */
const soulPrison: BuildingModel = () => {
  const k = new Kit();
  k.add(DARK, new CylinderGeometry(2.0, 2.2, 0.6, 12).translate(0, 0.3, 0));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.add('bone', tube([Math.cos(a) * 1.8, 0.6, Math.sin(a) * 1.8], [Math.cos(a) * 1.3, 5.0, Math.sin(a) * 1.3], 0.13, 0.09, 6));
    k.add('bone', tube([Math.cos(a) * 1.3, 5.0, Math.sin(a) * 1.3], [0, 7.2, 0], 0.09, 0.04, 6));
  }
  for (let i = 0; i < 5; i++) k.add(GLOW, new SphereGeometry(0.3, 10, 8).translate(Math.cos(i * 1.3) * 0.7, 1.4 + i * 0.8, Math.sin(i * 1.3) * 0.7));
  k.add(GLOW, new SphereGeometry(0.4, 12, 8).translate(0, 7.4, 0));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Cursed Temple (skeletons): a ruined temple with broken columns; the upgrade a pediment and bone arch. */
const cursedTemple: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(DARK, box(-2.0, 2.0, 0, 0.35, -1.3, 1.3));
  for (let i = 0; i < 5; i++) for (const z of [-0.9, 0.9]) k.add(WALL, new CylinderGeometry(0.16, 0.18, i % 2 && z > 0 ? 1.3 : 2.4, 10).translate(-1.6 + i * 0.8, 0.35 + (i % 2 && z > 0 ? 0.65 : 1.2), z));
  k.add(WALL, box(-2.0, 2.0, 2.75, 3.0, -1.1, -0.7));
  if (up(ctx)) {
    k.add(WALL, box(-2.0, 2.0, 2.75, 3.0, 0.7, 1.1));
    k.add(ROOF, new ConeGeometry(1, 1, 3).scale(2.1, 0.8, 1.2).rotateY(Math.PI / 2).translate(0, 3.4, 0));
  }
  return k.out();
};

/** Graveyard (zombies): gravestones and a dead tree behind a fence; the upgrade a crypt. */
const graveyard: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  for (let i = 0; i < 8; i++) gravestone(k, -1.6 + (i % 4) * 1.05 + rng.range(-0.1, 0.1), i < 4 ? -0.4 : 0.6, rng.range(-0.2, 0.2), 1.4);
  deadTree(k, rng.fork('t'), 1.6, -1.2, 2.6);
  fence(k, [[-2.2, -1.5], [2.2, -1.5], [2.2, 1.4], [0.4, 1.4]], 0.6);
  fence(k, [[-0.4, 1.4], [-2.2, 1.4], [-2.2, -1.5]], 0.6);
  if (up(ctx)) stoneHall(k, { x: -1.4, z: -1.1, w: 1.4, d: 1.0, wallH: 1.0, roofH: 0.8, wall: DARK, roof: ROOF });
  return k.out();
};

/** Tomb of Souls (wights): a stone tomb in a mound with a green door; the upgrade a needle spire on top. */
const tombOfSouls: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('soil', lump(rng, 1, [0, -0.2, -0.3], 1.9, 0.6));
  k.add(DARK, box(-0.9, 0.9, 0, 1.5, 0.5, 1.2));
  k.add(ROOF, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(1.3, 0.8, 0.6).translate(0, 1.9, 0.85));
  k.add(GLOW, box(-0.35, 0.35, 0, 1.0, 1.2, 1.22));
  if (up(ctx)) spire(k, 0, -0.5, 0.35, 2.2);
  return k.out();
};

/** Estate (vampires): a dark manor with two towers and tall windows; the upgrade a third spire and a balcony. */
const estate: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: 0, w: 3.4, d: 2.0, wallH: 2.2, roofH: 1.6, wall: DARK, roof: ROOF });
  for (const x of [-1.9, 1.9]) spire(k, x, 0, 0.45, 2.8);
  for (const x of [-1.0, 1.0]) k.add(GLOW, box(x - 0.12, x + 0.12, 1.0, 1.8, 1.0, 1.02));
  if (up(ctx)) {
    spire(k, 0, -0.8, 0.4, 3.6);
    k.add(WALL, box(-0.8, 0.8, 1.6, 1.7, 1.0, 1.5));
  }
  return k.out();
};

/** Mausoleum (liches): a domed mausoleum on steps with columns; the upgrade green-lit urns at the corners. */
const mausoleum: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(DARK, box(-1.9, 1.9, 0, 0.3, -1.9, 1.9), box(-1.6, 1.6, 0.3, 0.6, -1.6, 1.6));
  k.add(WALL, box(-1.1, 1.1, 0.6, 2.6, -1.1, 1.1));
  for (const [x, z] of [[-1.3, 1.3], [1.3, 1.3], [-1.3, -1.3], [1.3, -1.3]]) k.add(WALL, new CylinderGeometry(0.14, 0.16, 2.0, 10).translate(x, 1.6, z));
  k.add(DARK, box(-1.5, 1.5, 2.6, 2.85, -1.5, 1.5));
  dome(k, 0, 2.85, 0, 1.1, ROOF);
  k.add('shadow', box(-0.35, 0.35, 0.6, 1.8, 1.1, 1.12));
  if (up(ctx)) for (const [x, z] of [[-1.7, 1.7], [1.7, 1.7]]) {
    k.add(WALL, new CylinderGeometry(0.12, 0.2, 0.6, 8).translate(x, 0.6, z));
    k.add(GLOW, new ConeGeometry(0.15, 0.4, 8).translate(x, 1.1, z));
  }
  return k.out();
};

/** Hall of Darkness (black knights): a gothic hall with a grim knight statue; the upgrade a black spire. */
const hallOfDarkness: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.6, w: 3.0, d: 2.0, wallH: 2.2, roofH: 1.7, wall: DARK, roof: ROOF });
  crenelBox(k, -1.5, 1.5, -1.6, 0.4, 2.2, DARK);
  statue(k, 0, 1.2, 1.8, 'stone-dark', 'metal');
  if (up(ctx)) spire(k, 1.8, -1.2, 0.45, 3.4);
  return k.out();
};

/** Dragon Vault (bone dragons): a black crag with a cave whose mouth is framed by a dragon skull and ribs. */
const dragonVault: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('a'), 0, -0.8, 1.9, u ? 5.8 : 4.8, 'stone-dark');
  if (u) rockSpire(k, rng.fork('b'), 1.9, -0.2, 1.0, 3.6, 'stone-dark');
  k.add('shadow', box(-0.6, 0.6, 0, 1.4, 0.9, 0.95));
  k.add('bone', new SphereGeometry(0.6, 12, 8).scale(1.3, 0.8, 1.4).translate(0, 1.7, 1.0));
  for (const s of [-1, 1]) k.add('bone', tube([s * 0.45, 1.9, 1.3], [s * 0.9, 2.6, 0.9], 0.1, 0.02, 5));
  k.add('shadow', new BoxGeometry(0.2, 0.15, 0.05).translate(-0.3, 1.8, 1.82), new BoxGeometry(0.2, 0.15, 0.05).translate(0.3, 1.8, 1.82));
  for (let i = 0; i < 4; i++) k.add('bone', new TorusGeometry(0.6, 0.05, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(-1.6 + i * 0.25, 0, 1.4 + i * 0.1));
  return k.out();
};

const byLevel: BuildingModel[] = [cursedTemple, graveyard, tombOfSouls, estate, mausoleum, hallOfDarkness, dragonVault];

export const models: FactionModels = {
  0: guild,
  1: guild,
  2: guild,
  3: guild,
  4: guild,
  5: tavern,
  6: shipyard,
  10: hall,
  11: hall,
  12: hall,
  13: hall,
  14: market,
  15: silo,
  16: smith,
  17: coverOfDarkness,
  18: unearthedGraves,
  19: unearthedGraves,
  20: ship,
  21: amplifier,
  22: transformer,
  26: soulPrison,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
