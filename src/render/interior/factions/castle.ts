/**
 * Castle (Hrad) — interior models, wave 2 (M8, T115): a European stone town of ashlar halls with slate roofs, round
 * towers with conical roofs, half-timbered houses with red tiles, a church-like monastery and a golden portal.
 * Symbolic shapes from the kit, following the Rampart conventions (`rampart.ts`).
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import { banner, barrel, crenelBox, fence, house, Kit, pyramidRoof, roundTower, stall, statue, stoneHall, tree } from '../kit.ts';
import type { Rng } from '../../models/rng.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const WALL = 'ashlar-warm' as const;
const SLATE = 'roof-slate' as const;
const TILES = 'roof-tiles' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Halls 10–13: a stone hall, then with a tower, with two towers, and the capitol with a dome and golden spires. */
const hall: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  if (lvl === 1) {
    house(k, { x: 0, z: 0, w: 3.0, d: 2.2, wallH: 1.4, roofH: 1.2, wall: 'plaster', roof: TILES });
    banner(k, 1.6, 0, 1.0, 2.2);
  } else {
    stoneHall(k, { x: 0, z: 0, w: 3.6, d: 2.4, wallH: 2.0 + lvl * 0.2, roofH: 1.4 });
    roundTower(k, -2.2, -0.2, 0.6, 3.2 + lvl * 0.4, { wall: WALL, roof: SLATE });
    if (lvl >= 3) roundTower(k, 2.2, -0.2, 0.6, 3.2 + lvl * 0.4, { wall: WALL, roof: SLATE });
    if (lvl >= 4) {
      k.add(WALL, new CylinderGeometry(1.0, 1.1, 1.0, 16).translate(0, 3.6, -0.2));
      k.add('gold', new SphereGeometry(1.0, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 4.1, -0.2));
      k.add('gold', new ConeGeometry(0.12, 0.8, 8).translate(0, 5.5, -0.2));
      for (const x of [-2.2, 2.2]) k.add('gold', new SphereGeometry(0.14, 8, 6).translate(x, 6.2, -0.2));
    }
    banner(k, 0, 2.2 + lvl * 0.2 + 1.3, -0.1, 1.2);
  }
  for (let i = 0; i < 2; i++) tree(k, rng.fork(`t${i}`), i ? 2.4 : -2.4, -1.7, rng.range(0.8, 1.1));
  return k.out();
};

/** Mage guild 0–3: a round tower, one storey and a ring of windows per level, blue conical roof and a star. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(WALL, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const r = 1.05 - i * 0.12;
    k.add(i % 2 ? 'marble' : WALL, new CylinderGeometry(r, r + 0.05, 1.5, 16).translate(0, y + 0.75, 0));
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + Math.PI / 2;
      k.add('shadow', box(-0.1, 0.1, 0, 0.45, -0.02, 0.02).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * (r + 0.01), y + 0.55, Math.sin(a) * (r + 0.01)));
    }
    k.add('marble', new CylinderGeometry(r + 0.12, r + 0.12, 0.1, 16).translate(0, y + 1.5, 0));
    y += 1.5;
  }
  const r = 1.05 - lvl * 0.12 + 0.12;
  k.add(SLATE, new ConeGeometry(r * 1.35, 2.0, 16).translate(0, y + 1.0, 0));
  k.add('gold', new SphereGeometry(0.12, 8, 6).translate(0, y + 2.1, 0), new TorusGeometry(0.2, 0.03, 6, 12).translate(0, y + 2.45, 0));
  return k.out();
};

/** Tavern: a half-timbered inn with red tiles, a hanging sign, barrels and a bench. */
const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.5, roofH: 1.3, wall: 'plaster', roof: TILES });
  house(k, { x: 0, z: -0.3, w: 2.2, d: 1.5, floor: 1.5, wallH: 0.8, roofH: 1.0, wall: 'plaster', roof: TILES });
  k.add('stone', box(1.0, 1.35, 1.8, 3.6, -0.8, -0.45));
  k.add('wood', box(1.55, 1.6, 0, 1.9, 0.95, 1.0), box(1.2, 1.6, 1.75, 1.82, 0.96, 0.99));
  k.add('cloth', box(1.25, 1.55, 1.3, 1.7, 0.95, 1.0));
  for (const [x, z] of [[-1.4, 1.1], [-1.1, 1.3], [-1.65, 0.9]]) barrel(k, x + rng.range(-0.05, 0.05), z);
  k.add('wood', box(-0.6, 0.6, 0.35, 0.42, 1.05, 1.35));
  return k.out();
};

/** Marketplace: stalls with striped awnings around a stone well. */
const market: BuildingModel = (rng) => {
  const k = new Kit();
  stall(k, -1.3, 0.1, 1.4, 1.0, 0.3, 'cloth');
  stall(k, 1.3, 0.1, 1.4, 1.0, -0.3, 'flag');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'sail');
  k.add('stone', new CylinderGeometry(0.35, 0.38, 0.55, 12).translate(0, 0.28, 1.0));
  k.add('wood', box(-0.35, -0.3, 0.5, 1.3, 0.97, 1.03), box(0.3, 0.35, 0.5, 1.3, 0.97, 1.03));
  k.add(TILES, pyramidRoof(0, 1.0, 0.4, 1.3, 0.35));
  for (let i = 0; i < 5; i++) k.add('wood', box(-0.18, 0.18, 0, 0.32, -0.18, 0.18).rotateY(rng.range(0, 1)).translate(rng.range(-1.8, 1.8), 0, rng.range(1.2, 1.6)));
  return k.out();
};

/** Resource silo: a round stone granary with a conical roof, ore and timber stacked beside it. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  roundTower(k, -0.4, -0.2, 0.95, 2.4, { wall: WALL, roof: TILES, roofH: 1.3, windows: 1 });
  for (let i = 0; i < 4; i++) k.add('wood', new CylinderGeometry(0.1, 0.1, 1.2, 6).rotateZ(Math.PI / 2).translate(1.2, 0.1 + i * 0.18, 0.4 + (i % 2) * 0.1));
  k.add('stone-dark', lump(rng, 0, [1.1, 0, -0.5], 0.45, 0.6));
  return k.out();
};

/** Blacksmith: a stone forge with a tall chimney, an open front under a lean-to roof, anvil and weapons rack. */
const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.6, d: 1.6, wallH: 1.5, roofH: 0.9, roof: TILES });
  k.add('stone', box(0.7, 1.1, 0, 3.2, -0.9, -0.5));
  for (const x of [-1.2, 1.2]) k.add('wood', box(x - 0.06, x + 0.06, 0, 1.3, 1.05, 1.15));
  k.add(TILES, box(-1.35, 1.35, 1.3, 1.38, 0.2, 1.3).rotateX(0.2).translate(0, 0.1, 0));
  k.add('fire', box(-0.7, -0.2, 0.6, 0.7, 0.35, 0.6));
  k.add('stone', box(-0.75, -0.15, 0, 0.6, 0.3, 0.7));
  k.add('metal', box(0.25, 0.65, 0.45, 0.6, 0.6, 0.85), box(0.35, 0.55, 0, 0.45, 0.65, 0.8));
  for (let i = 0; i < 3; i++) k.add('metal', box(-0.03, 0.03, 0, 1.1, -0.02, 0.02).rotateZ(0.12).translate(-1.0 + i * 0.2, 0, 1.4));
  return k.out();
};

/** Lighthouse (17): a tall white tower on rocks by the water with a burning lantern. */
const lighthouse: BuildingModel = (rng) => {
  const k = new Kit();
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 28).scale(2.4, 1, 1.4).translate(0, 0.04, 1.0));
  k.add('stone', lump(rng, 1, [0, 0, -0.4], 1.4, 0.45));
  const top = roundTower(k, 0, -0.4, 0.6, 5.2, { wall: 'marble', roof: null, windows: 3 });
  k.add('metal', new CylinderGeometry(0.42, 0.42, 0.7, 8, 1, true).translate(0, top + 0.1, -0.4));
  k.add('fire', new SphereGeometry(0.3, 10, 8).translate(0, top + 0.1, -0.4));
  k.add(SLATE, new ConeGeometry(0.6, 0.6, 8).translate(0, top + 0.75, -0.4));
  return k.out();
};

/** Stables (21): a long timber stable with a paddock and hay. */
const stables: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -1.0, w: 3.8, d: 1.6, wallH: 1.1, roofH: 1.0, wall: 'wood', roof: TILES });
  fence(k, [[-2.2, -0.1], [-2.2, 1.9], [2.2, 1.9], [2.2, -0.1]]);
  k.add('soil', box(-2.1, 2.1, 0, 0.02, -0.1, 1.8));
  k.add('sulfur', lump(rng, 0, [1.5, 0, 0.6], 0.45, 0.7));
  k.add('wood', box(-1.2, -0.2, 0.3, 0.5, 0.8, 1.0));
  return k.out();
};

/** Brotherhood of the Sword (22): a stone hall of knights with a huge sword before the door and banners. */
const brotherhood: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.4, w: 3.2, d: 2.0, wallH: 2.0, roofH: 1.2 });
  crenelBox(k, -1.6, 1.6, -1.4, 0.6, 2.0);
  k.add('stone', box(-0.3, 0.3, 0, 0.4, 0.9, 1.5));
  k.add('metal', box(-0.07, 0.07, 0.4, 2.4, 1.17, 1.23), box(-0.45, 0.45, 0.85, 0.95, 1.15, 1.25));
  k.add('gold', box(-0.06, 0.06, 0.3, 0.85, 1.16, 1.24), new SphereGeometry(0.1, 8, 6).translate(0, 0.25, 1.2));
  for (const x of [-1.2, 1.2]) banner(k, x, 0, 0.9, 2.4);
  return k.out();
};

/** Griffin Bastion (horde 18/19): a squat crenellated bastion with a griffin nest on top; the upgrade a second nest. */
const griffinBastion: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-1.4, 1.4, 0, 2.0, -1.2, 1.0));
  crenelBox(k, -1.4, 1.4, -1.2, 1.0, 2.0);
  k.add('shadow', box(-0.35, 0.35, 0, 1.1, 1.0, 1.02));
  nest(k, rng.fork('n'), 0.4, 2.2, -0.3, 0.7);
  if (up(ctx)) {
    roundTower(k, -1.6, -0.6, 0.55, 3.2, { wall: WALL, roof: null, windows: 2 });
    nest(k, rng.fork('m'), -1.6, 3.6, -0.6, 0.5);
  }
  return k.out();
};

/** A nest of sticks with golden eggs at (x, y, z). */
function nest(k: Kit, rng: Rng, x: number, y: number, z: number, r: number): void {
  k.add('wood', new TorusGeometry(r, r * 0.3, 6, 14).rotateX(Math.PI / 2).translate(x, y + r * 0.2, z));
  for (let i = 0; i < 10; i++) {
    const a = rng.range(0, Math.PI * 2);
    k.add('wood', tube([x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6], [x + Math.cos(a + 1) * r * 1.3, y + r * 0.5, z + Math.sin(a + 1) * r * 1.3], 0.03, 0.02, 4));
  }
  for (let i = 0; i < 3; i++) k.add('gold', new SphereGeometry(r * 0.15, 8, 6).scale(1, 1.3, 1).translate(x + (i - 1) * r * 0.3, y + r * 0.25, z));
}

/** Grail — Colossus: a giant knight with a raised sword on a stepped plinth. */
const colossus: BuildingModel = () => {
  const k = new Kit();
  k.add('marble', box(-1.8, 1.8, 0, 0.5, -1.8, 1.8), box(-1.4, 1.4, 0.5, 1.4, -1.4, 1.4));
  k.add('gold', box(-1.45, 1.45, 1.3, 1.4, -1.45, 1.45));
  statue(k, 0, 0, 9, 'marble', 'gold', 1.4);
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Guardhouse: a square stone gatehouse with merlons; the upgrade adds a side tower. */
const guardhouse: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-1.2, 1.2, 0, 2.2, -1.0, 1.0));
  crenelBox(k, -1.2, 1.2, -1.0, 1.0, 2.2);
  k.add('shadow', box(-0.4, 0.4, 0, 1.3, 1.0, 1.02));
  k.add('wood', box(-0.45, 0.45, 1.3, 1.4, 1.0, 1.05));
  for (const x of [-0.8, 0.8]) k.add('metal', box(x - 0.04, x + 0.04, 0, 1.6, 1.1, 1.15), new ConeGeometry(0.07, 0.25, 4).translate(x, 1.72, 1.12));
  if (up(ctx)) roundTower(k, 1.6, -0.3, 0.55, 3.0, { wall: WALL, roof: SLATE });
  banner(k, -0.9, 2.2, -0.6, 1.0);
  tree(k, rng.fork('t'), -2.0, -0.6, 0.8);
  return k.out();
};

/** Archers' tower: a slender tall tower with an archer's gallery; the upgrade two towers joined by a bridge. */
const archersTower: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  const towers = u ? [-0.9, 0.9] : [0];
  for (const x of towers) {
    const top = roundTower(k, x, 0, 0.6, 4.2, { wall: WALL, roof: null, windows: 3 });
    k.add('wood', new CylinderGeometry(0.85, 0.85, 0.08, 12).translate(x, top - 0.5, 0));
    k.add(SLATE, new ConeGeometry(0.9, 1.4, 12).translate(x, top + 0.9, 0));
    for (let i = 0; i < 4; i++) k.add('wood', box(-0.03, 0.03, top - 0.5, top + 0.25, -0.03, 0.03).translate(x + Math.cos(i * 1.57) * 0.78, 0, Math.sin(i * 1.57) * 0.78));
    banner(k, x, top + 1.5, 0, 0.8);
  }
  if (u) k.add('wood', box(-0.4, 0.4, 3.0, 3.12, -0.3, 0.3));
  return k.out();
};

/** Griffin tower: a high round tower crowned with a big nest; the upgrade taller with a second gallery and gold. */
const griffinTower: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  const top = roundTower(k, 0, 0, 0.9, u ? 6.0 : 5.0, { wall: WALL, roof: null, windows: 3 });
  nest(k, rng.fork('n'), 0, top - 0.1, 0, 1.0);
  if (u) {
    k.add('wood', new CylinderGeometry(1.2, 1.2, 0.1, 14).translate(0, 3.2, 0));
    k.add('gold', new TorusGeometry(1.0, 0.05, 6, 20).rotateX(Math.PI / 2).translate(0, 4.4, 0));
  }
  k.add(WALL, box(-1.6, -0.8, 0, 1.4, -0.4, 0.6));
  k.add(TILES, pyramidRoof(-1.2, 0.1, 0.55, 1.4, 0.6));
  return k.out();
};

/** Barracks: a long two-storey stone barracks with merlons and shields; the upgrade a corner tower and a drill yard. */
const barracks: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.6, w: 4.0, d: 1.8, wallH: 2.2, roofH: 1.1 });
  for (let i = 0; i < 4; i++) k.add(i % 2 ? 'flag' : 'metal', new CylinderGeometry(0.2, 0.2, 0.05, 10).rotateX(Math.PI / 2).translate(-1.5 + i, 1.6, 0.33));
  if (up(ctx)) {
    roundTower(k, 2.2, -0.9, 0.6, 3.6, { wall: WALL, roof: SLATE });
    for (let i = 0; i < 3; i++) k.add('wood', new CylinderGeometry(0.06, 0.06, 1.3, 5).translate(-1.4 + i * 1.4, 0.65, 1.3), new SphereGeometry(0.16, 6, 5).translate(-1.4 + i * 1.4, 1.35, 1.3));
  }
  tree(k, rng.fork('t'), -2.4, -1.3, 0.8);
  return k.out();
};

/** Monastery: a church with a nave, a bell tower and a rose window; the upgrade a dome and golden crosses. */
const monastery: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  stoneHall(k, { x: 0, z: 0, w: 2.2, d: 3.6, wallH: 2.6, roofH: 1.6, wall: 'marble', rot: 0 });
  k.add('shadow', new CylinderGeometry(0.35, 0.35, 0.01, 16).rotateX(Math.PI / 2).translate(0, 2.2, 1.82));
  const top = roundTower(k, 1.5, -1.2, 0.55, u ? 5.6 : 4.6, { wall: 'marble', roof: SLATE, roofH: 1.8 });
  k.add('gold', box(1.47, 1.53, top, top + 0.5, -1.23, -1.17), box(1.35, 1.65, top + 0.3, top + 0.36, -1.23, -1.17));
  if (u) {
    k.add('marble', new CylinderGeometry(0.9, 0.95, 0.8, 16).translate(0, 4.0, -1.0));
    k.add('gold', new SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 4.4, -1.0), box(-0.03, 0.03, 5.3, 5.9, -1.03, -0.97), box(-0.2, 0.2, 5.65, 5.71, -1.03, -0.97));
  }
  for (let i = 0; i < 3; i++) tree(k, rng.fork(`t${i}`), -1.8 + (i % 2) * 0.3, -1.5 + i * 1.2, rng.range(0.6, 0.85), 'conifer');
  return k.out();
};

/** Training grounds: a fenced jousting list with a tilt barrier, tents and a stand; the upgrade a covered tribune. */
const trainingGrounds: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('soil', box(-2.3, 2.3, 0, 0.02, -1.2, 1.4));
  fence(k, [[-2.3, -1.2], [2.3, -1.2], [2.3, 1.4], [-2.3, 1.4], [-2.3, -1.2]]);
  k.add('wood', box(-1.8, 1.8, 0.3, 0.42, 0.06, 0.14));
  for (let i = 0; i < 5; i++) k.add('wood', box(-0.04, 0.04, 0, 0.42, 0.06, 0.14).translate(-1.8 + i * 0.9, 0, 0));
  for (const [x, mat] of [[-1.6, 'flag'], [1.6, 'cloth']] as const) {
    k.add(mat, new ConeGeometry(0.5, 1.1, 8).translate(x, 0.55, -1.9));
    banner(k, x, 1.0, -1.9, 0.6);
  }
  k.add('wood', box(-0.9, 0.9, 0, 0.6, -2.0, -1.5), box(-0.9, 0.9, 0.6, 0.9, -2.1, -1.85));
  if (up(ctx)) {
    for (const x of [-0.9, 0.9]) k.add('wood', box(x - 0.05, x + 0.05, 0, 1.8, -1.55, -1.45));
    k.add('flag', box(-1.1, 1.1, 1.8, 1.86, -2.2, -1.4).rotateX(-0.1));
  }
  k.add('wood', box(-0.2, 0.2, 0, 1.2, 0.95, 1.05).rotateZ(0.1), new SphereGeometry(0.18, 6, 5).translate(0.1, 1.3, 1.0));
  tree(k, rng.fork('t'), 2.6, -1.8, 0.8);
  return k.out();
};

/** Portal of Glory: a golden arched portal between two columns over a glowing gate; the upgrade wings and a halo. */
const portalOfGlory: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  k.add('marble', box(-2.2, 2.2, 0, 0.3, -1.4, 1.4), box(-1.8, 1.8, 0.3, 0.55, -1.1, 1.1));
  for (const x of [-1.4, 1.4]) {
    k.add('marble', new CylinderGeometry(0.32, 0.36, 4.2, 14).translate(x, 2.65, 0));
    k.add('gold', box(x - 0.45, x + 0.45, 4.75, 4.95, -0.45, 0.45));
  }
  k.add('gold', new TorusGeometry(1.4, 0.2, 8, 24, Math.PI).translate(0, 4.85, 0));
  k.add('portal', new CylinderGeometry(1.2, 1.2, 0.06, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 4.85, 0));
  k.add('portal', box(-1.2, 1.2, 0.55, 4.85, -0.03, 0.03));
  if (u) {
    for (const s of [-1, 1]) k.add('gold', new BoxGeometry(2.0, 0.1, 0.6).translate(s * 1.0, 0, 0).rotateZ(s * 0.5).translate(s * 1.5, 5.8, 0));
    k.add('gold', new TorusGeometry(0.5, 0.06, 6, 20).translate(0, 6.8, 0), new SphereGeometry(0.3, 12, 8).translate(0, 6.8, 0));
  }
  return k.out();
};

const byLevel: BuildingModel[] = [guardhouse, archersTower, griffinTower, barracks, monastery, trainingGrounds, portalOfGlory];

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
  17: lighthouse,
  18: griffinBastion,
  19: griffinBastion,
  20: ship,
  21: stables,
  22: brotherhood,
  26: colossus,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
