/**
 * Tower (Věž) — interior models, wave 3 (M8, T116): a snowy city of white marble, slender towers with golden onion
 * domes, gremlin workshops with gears, gargoyle parapets and a sky ship moored above a tower. Symbolic shapes from the
 * kit, following the Rampart conventions (`rampart.ts`).
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import { boat } from '../../models/landmarks.ts';
import type { Rng } from '../../models/rng.ts';
import { cloud, crenelBox, crystals, dome, gear, Kit, onionDome, roundTower, stall, statue, stoneHall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const WALL = 'marble' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** A slender marble tower with an onion dome; returns the top. */
function minaret(k: Kit, x: number, z: number, r: number, h: number, domeMat: 'gold' | 'roof-slate' = 'gold'): number {
  roundTower(k, x, z, r, h, { wall: WALL, roof: null, windows: Math.max(1, Math.round(h / 1.8)) });
  return onionDome(k, x, h + 0.45, z, r * 1.05, domeMat);
}

/** Halls 10–13: a marble hall with a golden dome; towers join with each level, the capitol a tall central tower. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0.2, w: 3.2, d: 2.2, wallH: 1.8 + lvl * 0.2, roofH: 0.9, wall: WALL, roof: 'roof-slate' });
  dome(k, 0, 1.8 + lvl * 0.2 + 0.2, -0.2, 0.9);
  if (lvl >= 2) minaret(k, -2.0, -0.4, 0.45, 3.0 + lvl * 0.3);
  if (lvl >= 3) minaret(k, 2.0, -0.4, 0.45, 3.0 + lvl * 0.3);
  if (lvl >= 4) {
    minaret(k, 0, -1.3, 0.75, 5.0);
    for (const x of [-1.2, 1.2]) minaret(k, x, -1.6, 0.3, 3.8);
  }
  return k.out();
};

/** Mage guild 0–4: a white spire, one storey with a gold ring per level, crowned with a glowing gem. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(WALL, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const r = 0.95 - i * 0.12;
    k.add(WALL, new CylinderGeometry(r, r + 0.06, 1.4, 16).translate(0, y + 0.7, 0));
    k.add('shadow', box(-0.12, 0.12, y + 0.4, y + 0.95, r - 0.02, r + 0.02));
    k.add('gold', new TorusGeometry(r + 0.06, 0.06, 6, 20).rotateX(Math.PI / 2).translate(0, y + 1.4, 0));
    y += 1.4;
  }
  const top = onionDome(k, 0, y, 0, 0.95 - lvl * 0.12 + 0.1);
  k.add('gem-blue', new SphereGeometry(0.22, 12, 8).translate(0, top + 0.25, 0));
  return k.out();
};

const tavern: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.6, roofH: 1.2, wall: WALL, roof: 'roof-slate' });
  k.add('stone', box(0.9, 1.25, 1.8, 3.4, -0.8, -0.45));
  k.add('gold', box(1.2, 1.6, 1.3, 1.7, 0.95, 1.0), box(1.55, 1.6, 0, 1.9, 0.95, 1.0));
  k.add('wood', box(-0.6, 0.6, 0.35, 0.42, 1.05, 1.35));
  return k.out();
};

/** Marketplace: an open marble arcade with blue-and-gold stalls. */
const market: BuildingModel = () => {
  const k = new Kit();
  for (let i = 0; i < 5; i++) k.add(WALL, new CylinderGeometry(0.12, 0.14, 1.8, 10).translate(-2 + i, 0.9, -1.2));
  k.add(WALL, box(-2.3, 2.3, 1.8, 2.05, -1.5, -0.9));
  dome(k, 0, 2.05, -1.2, 0.5);
  stall(k, -1.1, 0.4, 1.4, 1.0, 0.25, 'cloth');
  stall(k, 1.1, 0.4, 1.4, 1.0, -0.25, 'gold');
  return k.out();
};

/** Resource silo: a round marble store with gems heaped on top (Tower's gems). */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  roundTower(k, 0, 0, 1.0, 2.2, { wall: WALL, roof: null, windows: 1 });
  crystals(k, rng.fork('g'), 0, 0, 0.9, 'gem-blue');
  return k.out();
};

/** Blacksmith: a marble forge with a gold-capped chimney and an anvil. */
const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.4, w: 2.6, d: 1.8, wallH: 1.6, roofH: 0.9, wall: WALL });
  k.add('stone', box(0.7, 1.1, 0, 3.2, -1.0, -0.6));
  dome(k, 0.9, 3.2, -0.8, 0.25);
  k.add('fire', box(-0.4, 0.4, 0.1, 0.5, 0.48, 0.52));
  k.add('metal', box(0.6, 1.0, 0.45, 0.6, 0.8, 1.05), box(0.7, 0.9, 0, 0.45, 0.85, 1.0));
  return k.out();
};

/** Artifact Merchants (17): a domed shop with a colonnade and artifacts on display stands. */
const artifactMerchants: BuildingModel = () => {
  const k = new Kit();
  roundTower(k, 0, -0.4, 1.2, 2.0, { wall: WALL, roof: null, windows: 1 });
  dome(k, 0, 2.3, -0.4, 1.25);
  k.add('gold', new ConeGeometry(0.1, 0.6, 8).translate(0, 3.85, -0.4));
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i;
    k.add(WALL, new CylinderGeometry(0.12, 0.15, 0.8, 8).translate(x, 0.4, 1.1));
    k.add(i % 2 ? 'gem-red' : 'gold', new SphereGeometry(0.16, 10, 8).translate(x, 0.95, 1.1));
  }
  return k.out();
};

/** Sculptor's Wings (horde 18/19): a studio with winged gargoyle statues on pedestals; the upgrade more of them. */
const sculptorsWings: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.8, w: 3.0, d: 1.6, wallH: 1.6, roofH: 0.9, wall: WALL });
  const n = up(ctx) ? 4 : 2;
  for (let i = 0; i < n; i++) gargoyle(k, rng.fork(`g${i}`), -1.5 + (3 * i) / Math.max(1, n - 1), 0.0, 0.8, 0.9);
  return k.out();
};

/** A crouching winged gargoyle on a pedestal at (x, z): pedestal height `ph`, figure size `s`. */
function gargoyle(k: Kit, rng: Rng, x: number, z: number, ph: number, s: number): void {
  k.add(WALL, box(x - 0.3, x + 0.3, 0, ph, z - 0.3, z + 0.3));
  k.add('stone-dark', lump(rng, 0, [x, ph + 0.28 * s, z], 0.3 * s, 0.9), new SphereGeometry(0.14 * s, 8, 6).translate(x, ph + 0.62 * s, z + 0.12 * s));
  for (const sd of [-1, 1]) k.add('stone-dark', new BoxGeometry(0.5 * s, 0.05, 0.35 * s).translate(sd * 0.3 * s, 0, 0).rotateZ(sd * 0.7).translate(x + sd * 0.15 * s, ph + 0.55 * s, z - 0.1 * s));
}

/** Lookout Tower (21): a very tall slim tower with an open observation platform and a telescope. */
const lookout: BuildingModel = () => {
  const k = new Kit();
  const h = 7.5;
  roundTower(k, 0, 0, 0.6, h, { wall: WALL, roof: null, windows: 4 });
  k.add(WALL, new CylinderGeometry(1.1, 0.8, 0.3, 14).translate(0, h + 0.55, 0));
  for (let i = 0; i < 6; i++) k.add('gold', new CylinderGeometry(0.04, 0.04, 1.0, 5).translate(Math.cos(i) * 1.0, h + 1.2, Math.sin(i) * 1.0));
  dome(k, 0, h + 1.7, 0, 1.1);
  k.add('metal', tube([0, h + 1.0, 0], [0.9, h + 1.4, 0.6], 0.08, 0.05, 8));
  return k.out();
};

/** Library (22): a colonnaded marble hall with a golden dome and tall windows. */
const library: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.3, w: 3.6, d: 2.2, wallH: 2.2, roofH: 0.6, wall: WALL, roof: 'roof-slate' });
  for (let i = 0; i < 6; i++) k.add(WALL, new CylinderGeometry(0.13, 0.15, 2.2, 10).translate(-1.6 + i * 0.64, 1.1, 1.05));
  k.add(WALL, box(-1.9, 1.9, 2.2, 2.4, 0.8, 1.3));
  dome(k, 0, 2.6, -0.3, 1.0);
  k.add('gold', new SphereGeometry(0.12, 8, 6).translate(0, 3.7, -0.3));
  return k.out();
};

/** Wall of Knowledge (23): a long marble wall with glowing glyph tablets. */
const wallOfKnowledge: BuildingModel = () => {
  const k = new Kit();
  k.add(WALL, box(-2.3, 2.3, 0, 2.2, -0.35, 0.35));
  crenelBox(k, -2.3, 2.3, -0.35, 0.35, 2.2, WALL);
  for (let i = 0; i < 5; i++) {
    const x = -1.8 + i * 0.9;
    k.add('gem-blue', box(x - 0.3, x + 0.3, 0.5, 1.7, 0.35, 0.38));
    for (let j = 0; j < 3; j++) k.add('gold', box(x - 0.18, x + 0.18, 0.75 + j * 0.35, 0.8 + j * 0.35, 0.38, 0.4));
  }
  return k.out();
};

/** Grail — Skyship: a flying ship moored above a tall marble tower among clouds. */
const skyship: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const top = roundTower(k, 0, 0, 1.0, 5.5, { wall: WALL, roof: null, windows: 3 });
  const m = boat.build({ ...boat.defaults }, rng, { detail: ctx.detail, terrain: ctx.env.terrain });
  k.addParts(m, new Matrix4().makeTranslation(0, top + 2.0, 0).multiply(new Matrix4().makeScale(3.2, 3.2, 3.2)));
  for (const s of [-1, 1]) k.add('gold', tube([s * 0.8, top, 0], [s * 1.6, top + 2.2, 0], 0.03, 0.03, 4));
  cloud(k, rng.fork('c1'), -2.0, top + 1.2, -0.6, 1.0);
  cloud(k, rng.fork('c2'), 2.2, top + 0.6, 0.4, 0.9);
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Workshop (gremlins): a squat stone workshop with gears and a smoking chimney; the upgrade a second wheel. */
const workshop: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.4, w: 2.8, d: 1.8, wallH: 1.4, roofH: 0.8, wall: 'stone', roof: 'roof-slate' });
  k.add('stone', box(-1.1, -0.7, 0, 2.8, -1.1, -0.7));
  gear(k, 0.9, 1.0, 0.55, 0.6);
  if (up(ctx)) gear(k, 1.55, 1.6, 0.6, 0.4, 'gold');
  return k.out();
};

/** Parapet: a crenellated marble wall stretch with gargoyles perched on it; the upgrade a tower at the end. */
const parapet: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-2.2, 2.2, 0, 1.6, -0.4, 0.4));
  crenelBox(k, -2.2, 2.2, -0.4, 0.4, 1.6, WALL);
  for (let i = 0; i < 3; i++) gargoyle(k, rng.fork(`g${i}`), -1.4 + i * 1.4, 0, 1.6, 0.8);
  if (up(ctx)) minaret(k, 2.4, 0, 0.55, 3.0);
  return k.out();
};

/** Golem Factory: a big workshop with chimneys, gears and an iron golem at the door; the upgrade a gold golem. */
const golemFactory: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.8, w: 3.6, d: 2.0, wallH: 2.0, roofH: 1.0, wall: 'stone', roof: 'roof-slate' });
  for (const x of [-1.2, 1.2]) k.add('stone', new CylinderGeometry(0.25, 0.3, 3.6, 8).translate(x, 1.8, -1.4));
  gear(k, 0, 1.5, 0.25, 0.55);
  statue(k, 1.6, 0.8, 1.8, up(ctx) ? 'gold' : 'metal', 'metal');
  return k.out();
};

/** Mage Tower: a tall white tower with a golden dome and a floating orb; the upgrade a second, smaller tower. */
const mageTower: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const top = minaret(k, 0, 0, 0.8, 5.0);
  k.add('gem-blue', new SphereGeometry(0.3, 12, 8).translate(0, top + 0.5, 0));
  if (up(ctx)) {
    minaret(k, 1.5, 0.6, 0.45, 3.2);
    k.add(WALL, box(0.5, 1.2, 2.6, 2.75, 0.2, 0.6));
  }
  return k.out();
};

/** Altar of Wishes (genies): a marble altar with a golden lamp and a blue flame; the upgrade a domed canopy. */
const altarOfWishes: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-1.6, 1.6, 0, 0.3, -1.6, 1.6), box(-0.8, 0.8, 0.3, 1.2, -0.6, 0.6));
  k.add('gold', new SphereGeometry(0.25, 10, 8).scale(1.6, 0.8, 1).translate(0, 1.4, 0), tube([0.35, 1.4, 0], [0.7, 1.6, 0], 0.06, 0.03, 6));
  k.add('gem-blue', new ConeGeometry(0.18, 0.7, 8).translate(0, 1.9, 0));
  const posts = up(ctx) ? 4 : 0;
  for (let i = 0; i < posts; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.add(WALL, new CylinderGeometry(0.12, 0.14, 2.8, 10).translate(Math.cos(a) * 1.3, 1.7, Math.sin(a) * 1.3));
  }
  if (posts) dome(k, 0, 3.1, 0, 1.6);
  return k.out();
};

/** Golden Pavilion (nagas): an open pavilion with a golden roof on columns over a pool; the upgrade a second tier. */
const goldenPavilion: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add(WALL, box(-2.0, 2.0, 0, 0.3, -1.6, 1.6));
  k.add('water-still', box(-1.0, 1.0, 0.3, 0.33, -0.8, 0.8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.add(WALL, new CylinderGeometry(0.12, 0.14, 2.2, 10).translate(Math.cos(a) * 1.6, 1.4, Math.sin(a) * 1.3));
  }
  k.add('gold', new ConeGeometry(2.2, 1.2, 8).translate(0, 3.1, 0));
  if (up(ctx)) {
    k.add('gold', new CylinderGeometry(0.9, 0.9, 0.8, 8).translate(0, 3.6, 0), new ConeGeometry(1.2, 1.0, 8).translate(0, 4.5, 0));
  }
  return k.out();
};

/** Cloud Temple (giants): a domed temple standing on clouds above a slender stalk; the upgrade a taller one. */
const cloudTemple: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const y = up(ctx) ? 4.4 : 3.6;
  k.add(WALL, new CylinderGeometry(0.4, 0.8, y, 10).translate(0, y / 2, 0));
  cloud(k, rng.fork('c'), 0, y - 0.2, 0, 2.0);
  k.add(WALL, new CylinderGeometry(1.4, 1.4, 0.2, 16).translate(0, y + 0.3, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.add(WALL, new CylinderGeometry(0.1, 0.12, 1.6, 8).translate(Math.cos(a) * 1.2, y + 1.2, Math.sin(a) * 1.2));
  }
  dome(k, 0, y + 2.0, 0, 1.35);
  if (up(ctx)) k.add('gold', new SphereGeometry(0.2, 8, 6).translate(0, y + 3.45, 0));
  return k.out();
};

const byLevel: BuildingModel[] = [workshop, parapet, golemFactory, mageTower, altarOfWishes, goldenPavilion, cloudTemple];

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
  18: sculptorsWings,
  19: sculptorsWings,
  21: lookout,
  22: library,
  23: wallOfKnowledge,
  26: skyship,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
