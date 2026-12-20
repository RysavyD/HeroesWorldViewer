/**
 * Factory (Továrna, HotA) — interior models, wave 11 (M8, T124): an industrial frontier town of brick and rusty
 * metal, chimneys, gears and pipes, adobe huts and a lightning rod. Building numbers of HotA are still a hypothesis
 * (T109). Symbolic shapes from the kit, following the Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import { crenelBox, fence, gear, house, Kit, roundTower, stall, stoneHall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const BRICK = 'ashlar-red' as const;
const RUST = 'stone-rust' as const;
const ROOF = 'metal' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** A chimney stack with a dark top at (x, z). */
function chimney(k: Kit, x: number, z: number, h: number, r = 0.25): void {
  k.add(BRICK, new CylinderGeometry(r * 0.8, r, h, 8).translate(x, h / 2, z));
  k.add('stone-dark', new CylinderGeometry(r * 0.9, r * 0.8, 0.2, 8).translate(x, h + 0.1, z));
}

/** Adobe hut: a rounded clay block with a flat roof and beams sticking out. */
function adobe(k: Kit, x: number, z: number, w: number, d: number, h: number): void {
  k.add('mud', box(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2));
  for (let i = 0; i < 3; i++) k.add('wood', new CylinderGeometry(0.05, 0.05, d + 0.4, 5).rotateX(Math.PI / 2).translate(x - w / 3 + (i * w) / 3, h - 0.15, z));
  k.add('shadow', box(x - 0.2, x + 0.2, 0, 0.7, z + d / 2, z + d / 2 + 0.02));
}

/** Halls 10–13: a brick hall with a metal roof and a clock; chimneys and wings with each level. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0, w: 3.2, d: 2.0, wallH: 1.8 + lvl * 0.2, roofH: 1.0, wall: BRICK, roof: ROOF });
  k.add('gold', new CylinderGeometry(0.3, 0.3, 0.04, 16).rotateX(Math.PI / 2).translate(0, 1.4 + lvl * 0.2, 1.02));
  for (let i = 0; i < lvl; i++) chimney(k, -1.2 + i * 0.8, -0.8, 3.4 + lvl * 0.2);
  if (lvl >= 3) stoneHall(k, { x: 2.1, z: 0.2, w: 1.2, d: 1.6, wallH: 1.6, roofH: 0.8, wall: BRICK, roof: ROOF });
  if (lvl >= 4) gear(k, -2.0, 1.4, 0.5, 0.6, 'gold');
  return k.out();
};

/** Mage guild 0–4: a metal-banded brick tower, a storey per level, a tesla coil on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  let y = 0;
  for (let i = 0; i < lvl; i++) {
    const r = 0.95 - i * 0.12;
    k.add(BRICK, new CylinderGeometry(r, r + 0.06, 1.4, 12).translate(0, y + 0.7, 0));
    k.add('metal', new TorusGeometry(r + 0.05, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0, y + 1.4, 0));
    k.add('gem-blue', box(-0.1, 0.1, y + 0.45, y + 0.95, r - 0.02, r + 0.03));
    y += 1.4;
  }
  k.add('metal', new CylinderGeometry(0.06, 0.2, 1.2, 8).translate(0, y + 0.6, 0));
  for (let i = 0; i < 3; i++) k.add('metal', new TorusGeometry(0.3 - i * 0.07, 0.04, 6, 14).rotateX(Math.PI / 2).translate(0, y + 0.5 + i * 0.3, 0));
  k.add('gem-blue', new SphereGeometry(0.2, 10, 8).translate(0, y + 1.35, 0));
  return k.out();
};

const tavern: BuildingModel = () => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.4, roofH: 0.9, wall: 'wood', roof: ROOF });
  k.add('wood', box(-1.5, 1.5, 1.4, 1.5, 0.8, 1.3), box(-1.45, -1.38, 0, 1.4, 1.2, 1.28), box(1.38, 1.45, 0, 1.4, 1.2, 1.28));
  chimney(k, 0.9, -0.6, 3.0, 0.2);
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'cloth');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'sail');
  stall(k, 0, -1.1, 1.6, 1.0, 0, ROOF);
  gear(k, 1.9, 0.5, 1.2, 0.4);
  return k.out();
};

/** Resource silo: a cylindrical metal tank on legs. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) k.add('metal', box(x - 0.06, x + 0.06, 0, 1.0, z - 0.06, z + 0.06));
  k.add(RUST, new CylinderGeometry(0.95, 0.95, 2.0, 16).translate(0, 2.0, 0));
  k.add(ROOF, new ConeGeometry(1.0, 0.6, 16).translate(0, 3.3, 0));
  k.add('stone-dark', lump(rng, 0, [1.4, 0, 0.6], 0.4, 0.6));
  return k.out();
};

/** Blacksmith: a brick forge with a tall chimney and a steam hammer. */
const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.8, d: 1.6, wallH: 1.6, roofH: 0.8, wall: BRICK, roof: ROOF });
  chimney(k, 0.9, -0.8, 3.6, 0.3);
  k.add('fire', box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('metal', box(-1.3, -1.1, 0, 2.0, 0.5, 0.7), box(-1.3, -0.5, 1.9, 2.1, 0.5, 0.7), box(-0.75, -0.55, 0.6, 1.9, 0.5, 0.7));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  return k.out();
};

/** Artifact Merchants (17): a shop with a glass-and-iron dome and goods on stands. */
const artifactMerchants: BuildingModel = () => {
  const k = new Kit();
  roundTower(k, 0, -0.4, 1.2, 1.8, { wall: BRICK, roof: null, windows: 1 });
  k.add('crystal', new SphereGeometry(1.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 2.1, -0.4));
  for (let i = 0; i < 6; i++) k.add('metal', new TorusGeometry(1.15, 0.03, 4, 16, Math.PI).rotateY((i / 6) * Math.PI).translate(0, 2.1, -0.4));
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i;
    k.add('metal', new CylinderGeometry(0.08, 0.1, 0.8, 6).translate(x, 0.4, 1.1));
    k.add(i % 2 ? 'gem-red' : 'gold', new SphereGeometry(0.16, 10, 8).translate(x, 0.95, 1.1));
  }
  return k.out();
};

/** Bank (21): a solid brick bank with columns, a pediment and a vault door. */
const bank: BuildingModel = () => {
  const k = new Kit();
  k.add('stone', box(-1.8, 1.8, 0, 0.3, -1.2, 1.2));
  k.add(BRICK, box(-1.5, 1.5, 0.3, 2.4, -1.0, 0.6));
  for (let i = 0; i < 4; i++) k.add('marble', new CylinderGeometry(0.13, 0.15, 2.1, 10).translate(-1.2 + i * 0.8, 1.35, 0.9));
  k.add('marble', box(-1.6, 1.6, 2.4, 2.6, -1.0, 1.1));
  k.add('marble', new ConeGeometry(1, 1, 3).scale(1.7, 0.6, 1.0).rotateY(Math.PI / 2).translate(0, 2.9, 0.05));
  k.add('metal', new CylinderGeometry(0.45, 0.45, 0.06, 16).rotateX(Math.PI / 2).translate(0, 1.0, 0.63));
  k.add('gold', new SphereGeometry(0.12, 8, 6).translate(0, 3.25, 0.6));
  return k.out();
};

/** Mana Generator (22): a dynamo house with coils and a glowing blue core. */
const manaGenerator: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: -0.8, z: -0.6, w: 1.8, d: 1.6, wallH: 1.6, roofH: 0.8, wall: BRICK, roof: ROOF });
  k.add('metal', new CylinderGeometry(0.6, 0.7, 0.4, 14).translate(1.1, 0.2, 0.4));
  for (let i = 0; i < 4; i++) k.add('metal', new TorusGeometry(0.45, 0.06, 6, 16).rotateX(Math.PI / 2).translate(1.1, 0.6 + i * 0.35, 0.4));
  k.add('gem-blue', new SphereGeometry(0.35, 12, 8).translate(1.1, 2.2, 0.4));
  k.add('metal', tube([0.1, 1.3, 0], [1.1, 1.8, 0.4], 0.06, 0.06, 6));
  return k.out();
};

/** Pen (horde 18/19): a fenced ranch pen with a feeding trough; the upgrade a barn. */
const pen: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  fence(k, [[-2.2, -1.4], [2.2, -1.4], [2.2, 1.5], [0.4, 1.5]], 0.7);
  fence(k, [[-0.4, 1.5], [-2.2, 1.5], [-2.2, -1.4]], 0.7);
  k.add('soil', box(-2.1, 2.1, 0, 0.02, -1.3, 1.4));
  k.add('wood', box(-0.8, 0.8, 0, 0.35, -0.2, 0.2));
  k.add('sulfur', lump(rng, 0, [1.4, 0, 0.5], 0.35, 0.6));
  if (up(ctx)) house(k, { x: -1.0, z: -0.8, w: 1.8, d: 1.0, wallH: 1.0, roofH: 0.8, wall: 'wood', roof: ROOF });
  return k.out();
};

/** Grail — Lightning Rod: a tall iron lattice tower with coils and a blue spark at the top. */
const lightningRod: BuildingModel = () => {
  const k = new Kit();
  k.add('stone', box(-1.6, 1.6, 0, 0.4, -1.6, 1.6));
  const h = 8.0;
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) k.add('metal', tube([x, 0.4, z], [x * 0.15, h, z * 0.15], 0.08, 0.05, 6));
  for (let i = 1; i < 6; i++) {
    const t = i / 6, r = 1.1 * (1 - t) + 0.16 * t;
    k.add('metal', new TorusGeometry(r * 1.41, 0.04, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).translate(0, 0.4 + (h - 0.4) * t, 0));
  }
  k.add('metal', new CylinderGeometry(0.03, 0.06, 1.6, 6).translate(0, h + 0.8, 0));
  k.add('gem-blue', new SphereGeometry(0.4, 12, 8).translate(0, h + 1.7, 0));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Halfling Adobe: adobe huts; the upgrade a second hut and a ladder. */
const halflingAdobe: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  adobe(k, -0.6, -0.2, 2.0, 1.6, 1.3);
  if (up(ctx)) {
    adobe(k, 1.3, 0.3, 1.2, 1.2, 1.0);
    for (const x of [0.2, 0.45]) k.add('wood', box(x - 0.03, x + 0.03, 0, 1.6, 0.7, 0.76));
  }
  return k.out();
};

/** Foundry (mechanics): a brick workshop with chimneys and a big gear; the upgrade a crane. */
const foundry: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.4, w: 3.0, d: 1.8, wallH: 1.8, roofH: 0.9, wall: BRICK, roof: ROOF });
  chimney(k, -1.0, -1.0, 3.6);
  gear(k, 1.0, 1.2, 0.55, 0.6);
  if (up(ctx)) {
    k.add('metal', box(1.9, 2.05, 0, 3.4, -1.0, -0.85), box(0.6, 2.05, 3.3, 3.42, -0.98, -0.88));
    k.add('metal', tube([0.7, 3.3, -0.93], [0.7, 2.2, -0.93], 0.02, 0.02, 4));
  }
  return k.out();
};

/** Ranch (armadillos): a timber ranch house with a fenced corral; the upgrade a water tower. */
const ranch: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  house(k, { x: -0.8, z: -0.8, w: 2.2, d: 1.4, wallH: 1.1, roofH: 0.8, wall: 'wood', roof: ROOF });
  fence(k, [[-0.2, 0.0], [2.2, 0.0], [2.2, 1.6], [-0.2, 1.6], [-0.2, 0.0]], 0.6);
  if (up(ctx)) {
    for (const [x, z] of [[1.4, -1.4], [2.0, -1.4], [1.4, -0.8], [2.0, -0.8]]) k.add('wood', box(x - 0.05, x + 0.05, 0, 2.2, z - 0.05, z + 0.05));
    k.add('wood', new CylinderGeometry(0.5, 0.5, 0.9, 12).translate(1.7, 2.65, -1.1));
    k.add(ROOF, new ConeGeometry(0.55, 0.4, 12).translate(1.7, 3.3, -1.1));
  }
  return k.out();
};

/** Manufactory (automatons): a big factory hall with saw-tooth roofs and chimneys; the upgrade a pipe bridge. */
const manufactory: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(BRICK, box(-2.0, 2.0, 0, 1.8, -1.2, 0.8));
  for (let i = 0; i < 4; i++) k.add(ROOF, new ConeGeometry(1, 1, 3).scale(0.6, 0.6, 1.0).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(-1.5 + i, 2.1, -0.2));
  for (const x of [-1.5, 1.5]) chimney(k, x, -1.0, 3.6);
  k.add('shadow', box(-0.5, 0.5, 0, 1.2, 0.8, 0.82));
  if (up(ctx)) k.add('metal', tube([-1.5, 2.8, -1.0], [1.5, 2.8, -1.0], 0.12, 0.12, 8));
  return k.out();
};

/** Catacombs (sand worms): a sandstone entrance going down, flanked by pillars; the upgrade an arch. */
const catacombs: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('sand-stone', lump(rng, 1, [0, -0.2, -0.6], 1.8, 0.5));
  k.add('shadow', box(-0.6, 0.6, 0.01, 0.03, -0.1, 1.1));
  for (let s = 0; s < 4; s++) k.add('sand-stone', box(-0.6, 0.6, 0, 0.02 + s * 0.01, 1.1 + s * 0.15, 1.25 + s * 0.15));
  for (const x of [-0.9, 0.9]) k.add('sand-stone', box(x - 0.2, x + 0.2, 0, 1.6, 0.9, 1.3));
  if (up(ctx)) k.add('sand-stone', new TorusGeometry(0.9, 0.18, 6, 16, Math.PI).translate(0, 1.6, 1.1));
  return k.out();
};

/** Watchtower (gunslingers): a tall timber watch tower with a roofed platform; the upgrade a crenellated brick base. */
const watchtower: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  if (u) {
    k.add(BRICK, box(-1.0, 1.0, 0, 1.4, -1.0, 1.0));
    crenelBox(k, -1.0, 1.0, -1.0, 1.0, 1.4, BRICK);
  }
  const y0 = u ? 1.4 : 0;
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) k.add('wood', box(x - 0.07, x + 0.07, y0, y0 + 3.4, z - 0.07, z + 0.07));
  k.add('wood', box(-0.85, 0.85, y0 + 3.2, y0 + 3.35, -0.85, 0.85), box(-0.85, 0.85, y0 + 3.35, y0 + 3.75, 0.8, 0.85));
  k.add(ROOF, new ConeGeometry(1.2, 0.8, 4).rotateY(Math.PI / 4).translate(0, y0 + 4.6, 0));
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) k.add('wood', box(x - 0.04, x + 0.04, y0 + 3.35, y0 + 4.2, z - 0.04, z + 0.04));
  return k.out();
};

/** Serpentarium (couatls): a stepped sandstone temple with a golden serpent; the upgrade feathered wings. */
const serpentarium: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  for (let i = 0; i < 4; i++) k.add('sand-stone', box(-1.9 + i * 0.4, 1.9 - i * 0.4, i * 0.6, (i + 1) * 0.6, -1.7 + i * 0.4, 1.7 - i * 0.4));
  k.add('shadow', box(-0.3, 0.3, 2.4, 3.0, 0.5, 0.52));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 3;
    k.add('gold', new SphereGeometry(0.18, 8, 6).translate(Math.cos(a) * 0.4, 2.6 + i * 0.22, Math.sin(a) * 0.4 - 0.3));
  }
  if (up(ctx)) for (const s of [-1, 1]) k.add('feathers', box(Math.min(0, s * 1.2), Math.max(0, s * 1.2), 0, 0.08, -0.3, 0.3).rotateZ(s * 0.4).translate(0, 4.2, -0.3));
  return k.out();
};

const byLevel: BuildingModel[] = [halflingAdobe, foundry, ranch, manufactory, catacombs, watchtower, serpentarium];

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
  18: pen,
  19: pen,
  21: bank,
  22: manaGenerator,
  26: lightningRod,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
