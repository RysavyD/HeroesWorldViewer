/**
 * Conflux (Soutok) — interior models, wave 9 (M8, T122): white marble and crystal, floating stones, elemental altars
 * (air, water, fire, earth, thought) and an aurora over the grail. Symbolic shapes from the kit, following the Rampart
 * conventions.
 */
import { ConeGeometry, CylinderGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump } from '../../models/geom.ts';
import { cloud, crystals, dome, Kit, pond, roundTower, stall, stoneHall, tree } from '../kit.ts';
import type { MaterialKey } from '../../models/types.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const WALL = 'marble' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** A crystal point (two pyramids) floating at (x, y, z). */
function floatingCrystal(k: Kit, x: number, y: number, z: number, s: number, mat: MaterialKey = 'crystal'): void {
  k.add(mat, new OctahedronGeometry(s, 0).scale(0.6, 1.4, 0.6).translate(x, y, z));
}

/** Round marble altar platform with a pillar ring; returns the top of the platform. */
function altarBase(k: Kit, r: number): number {
  k.add(WALL, new CylinderGeometry(r, r + 0.15, 0.35, 16).translate(0, 0.17, 0), new CylinderGeometry(r * 0.7, r * 0.75, 0.3, 16).translate(0, 0.5, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add(WALL, new CylinderGeometry(0.08, 0.1, 1.4, 8).translate(Math.cos(a) * r * 0.9, 1.05, Math.sin(a) * r * 0.9));
  }
  return 0.65;
}

/** Halls 10–13: a marble hall with a crystal spire; floating crystals and towers with each level. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  stoneHall(k, { x: 0, z: 0.2, w: 3.0, d: 2.0, wallH: 1.8 + lvl * 0.2, roofH: 0.9, wall: WALL, roof: 'crystal' });
  k.add('crystal', new ConeGeometry(0.4, 1.8 + lvl * 0.4, 6).translate(0, 1.8 + lvl * 0.2 + 1.2 + lvl * 0.2, -0.6));
  if (lvl >= 2) { roundTower(k, -1.9, -0.3, 0.45, 2.6 + lvl * 0.3, { wall: WALL, roof: 'crystal' }); }
  if (lvl >= 3) { roundTower(k, 1.9, -0.3, 0.45, 2.6 + lvl * 0.3, { wall: WALL, roof: 'crystal' }); }
  if (lvl >= 4) for (let i = 0; i < 4; i++) floatingCrystal(k, Math.cos(i * 1.57) * 1.4, 5.2 + (i % 2) * 0.4, -0.6 + Math.sin(i * 1.57) * 0.8, 0.25, (['gem-blue', 'gem-red', 'gem-green', 'gem-yellow'] as const)[i]);
  return k.out();
};

/** Mage guild 0–4: a white tower, a storey with a crystal window per level, a floating crystal on top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add(WALL, box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const r = 0.95 - i * 0.12;
    k.add(WALL, new CylinderGeometry(r, r + 0.05, 1.4, 16).translate(0, y + 0.7, 0));
    k.add('crystal', box(-0.12, 0.12, y + 0.4, y + 1.0, r - 0.02, r + 0.03));
    y += 1.4;
  }
  floatingCrystal(k, 0, y + 0.9, 0, 0.45);
  return k.out();
};

const tavern: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, wallH: 1.5, roofH: 1.2, wall: WALL, roof: 'roof-slate' });
  k.add('stone', box(0.9, 1.25, 1.6, 3.2, -0.8, -0.45));
  k.add('crystal', box(1.2, 1.6, 1.3, 1.7, 0.95, 1.0));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'cloth');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'sail');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'roof-green');
  floatingCrystal(k, 0, 2.6, 0.3, 0.3, 'gem-yellow');
  return k.out();
};

/** Resource silo: a marble store with mercury flasks (Conflux's resource). */
const silo: BuildingModel = () => {
  const k = new Kit();
  roundTower(k, -0.3, -0.2, 0.95, 2.2, { wall: WALL, roof: 'crystal', roofH: 1.2, windows: 1 });
  for (let i = 0; i < 5; i++) k.add('metal', new SphereGeometry(0.16, 8, 6).translate(0.9 + (i % 3) * 0.3, 0.16 + Math.floor(i / 3) * 0.28, 0.8));
  return k.out();
};

const smith: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: -0.5, w: 2.6, d: 1.6, wallH: 1.5, roofH: 0.9, wall: WALL, roof: 'roof-slate' });
  k.add('stone', box(0.7, 1.1, 0, 3.0, -0.9, -0.5));
  k.add('fire', box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  return k.out();
};

/** Artifact Merchants (17): a crystal-domed shop with artifacts on stands. */
const artifactMerchants: BuildingModel = () => {
  const k = new Kit();
  roundTower(k, 0, -0.4, 1.2, 2.0, { wall: WALL, roof: null, windows: 1 });
  dome(k, 0, 2.3, -0.4, 1.25, 'crystal');
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i;
    k.add(WALL, new CylinderGeometry(0.12, 0.15, 0.8, 8).translate(x, 0.4, 1.1));
    k.add(i % 2 ? 'gem-blue' : 'gold', new SphereGeometry(0.16, 10, 8).translate(x, 0.95, 1.1));
  }
  return k.out();
};

/** Magic University (21): a broad marble college with four element towers. */
const university: BuildingModel = () => {
  const k = new Kit();
  stoneHall(k, { x: 0, z: 0, w: 3.6, d: 2.4, wallH: 2.2, roofH: 1.0, wall: WALL, roof: 'roof-slate' });
  const mats = ['gem-blue', 'gem-red', 'gem-green', 'gem-yellow'] as const;
  [[-2.0, -1.2], [2.0, -1.2], [-2.0, 1.2], [2.0, 1.2]].forEach(([x, z], i) => {
    const top = roundTower(k, x, z, 0.4, 3.0, { wall: WALL, roof: null, windows: 1 });
    floatingCrystal(k, x, top + 0.5, z, 0.25, mats[i]);
  });
  return k.out();
};

/** Garden of Life (horde 18/19): a garden of flowering trees round a crystal; the upgrade more trees and a pond. */
const gardenOfLife: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const n = up(ctx) ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    tree(k, rng.fork(`t${i}`), Math.cos(a) * 1.6, Math.sin(a) * 1.3, rng.range(0.7, 0.95));
  }
  k.add('petals', lump(rng.fork('p'), 0, [0, 0, 0], 0.9, 0.25));
  crystals(k, rng.fork('c'), 0, 0, 0.7, 'gem-green');
  if (up(ctx)) pond(k, rng.fork('w'), 0, 1.6, 0.8, 0.5);
  return k.out();
};

/** Grail — Aurora Borealis: a crystal spire under a shimmering arch of coloured bands. */
const aurora: BuildingModel = () => {
  const k = new Kit();
  k.add(WALL, new CylinderGeometry(1.8, 2.0, 0.5, 16).translate(0, 0.25, 0));
  k.add('crystal', new ConeGeometry(0.7, 6.5, 6).translate(0, 3.75, 0));
  const mats = ['gem-green', 'gem-blue', 'portal'] as const;
  mats.forEach((m, i) => k.add(m, new TorusGeometry(2.6 - i * 0.35, 0.12, 6, 32, Math.PI).translate(0, 3.0 + i * 0.3, -0.3 + i * 0.25)));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Magic Lantern (pixies): a glowing lantern on a crystal stem among flowers; the upgrade a second lantern. */
const magicLantern: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const lamps = up(ctx) ? [[-0.8, 0], [0.9, -0.3]] : [[0, 0]];
  for (const [x, z] of lamps) {
    k.add('crystal', new CylinderGeometry(0.08, 0.12, 2.4, 6).translate(x, 1.2, z));
    k.add('gem-yellow', new SphereGeometry(0.45, 12, 10).translate(x, 2.7, z));
    k.add('gold', new TorusGeometry(0.47, 0.04, 6, 16).rotateX(Math.PI / 2).translate(x, 2.7, z));
  }
  k.add('petals', lump(rng, 0, [0, 0, 0.6], 1.2, 0.2));
  return k.out();
};

/** Altar of Air: a pillar ring with a swirl of clouds above; the upgrade a taller swirl. */
const altarOfAir: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const y = altarBase(k, 1.6);
  for (let i = 0; i < (up(ctx) ? 3 : 2); i++) k.add('snow', new TorusGeometry(0.6 + i * 0.3, 0.15, 6, 18).rotateX(Math.PI / 2).translate(0, y + 0.9 + i * 0.6, 0));
  cloud(k, rng, 0, y + 2.6, 0, 1.0);
  return k.out();
};

/** Altar of Water: a pool on the platform with a water column; the upgrade a second jet. */
const altarOfWater: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const y = altarBase(k, 1.6);
  k.add('water-still', new CylinderGeometry(1.0, 1.0, 0.03, 20).translate(0, y + 0.02, 0));
  k.add('water-still', new CylinderGeometry(0.25, 0.4, 2.4, 10).translate(0, y + 1.2, 0), new SphereGeometry(0.45, 12, 8).translate(0, y + 2.5, 0));
  if (up(ctx)) k.add('water-still', new TorusGeometry(0.8, 0.1, 6, 18).rotateX(Math.PI / 2).translate(0, y + 1.8, 0));
  return k.out();
};

/** Altar of Fire: a brazier on the platform with a tall flame; the upgrade fire bowls on the pillars. */
const altarOfFire: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const y = altarBase(k, 1.6);
  k.add('metal', new CylinderGeometry(0.6, 0.3, 0.4, 12).translate(0, y + 0.2, 0));
  k.add('fire', new ConeGeometry(0.5, 2.0, 10).translate(0, y + 1.4, 0));
  if (up(ctx)) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add('fire', new ConeGeometry(0.1, 0.35, 6).translate(Math.cos(a) * 1.44, 1.95, Math.sin(a) * 1.44));
  }
  return k.out();
};

/** Altar of Earth: floating rock fragments above the platform; the upgrade a big crystal among them. */
const altarOfEarth: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const y = altarBase(k, 1.6);
  for (let i = 0; i < 5; i++) k.add('stone', lump(rng.fork(`r${i}`), 0, [Math.cos(i * 1.26) * 0.6, y + 1.2 + (i % 3) * 0.5, Math.sin(i * 1.26) * 0.6], 0.35, 0.8));
  if (up(ctx)) floatingCrystal(k, 0, y + 1.5, 0, 0.45, 'gem-green');
  return k.out();
};

/** Altar of Thought (psychic elementals): a floating violet orb ringed by crystals; the upgrade a second ring. */
const altarOfThought: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const y = altarBase(k, 1.6);
  k.add('portal', new SphereGeometry(0.6, 16, 12).translate(0, y + 1.6, 0));
  for (let i = 0; i < 6; i++) floatingCrystal(k, Math.cos(i * 1.05) * 1.1, y + 1.6, Math.sin(i * 1.05) * 1.1, 0.18);
  if (up(ctx)) k.add('portal', new TorusGeometry(1.4, 0.05, 6, 24).rotateX(1.2).translate(0, y + 1.6, 0));
  return k.out();
};

/** Pyre (firebirds): a tall stepped fire altar with a huge flame; the upgrade golden wings of fire. */
const pyre: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.add(WALL, box(-1.6 + i * 0.45, 1.6 - i * 0.45, i * 0.5, (i + 1) * 0.5, -1.6 + i * 0.45, 1.6 - i * 0.45));
  k.add('wood', box(-0.5, 0.5, 1.5, 1.8, -0.5, 0.5));
  k.add('fire', new ConeGeometry(0.7, 3.2, 10).translate(0, 3.4, 0));
  if (up(ctx)) for (const s of [-1, 1]) k.add('fire', new ConeGeometry(0.3, 2.2, 6).rotateZ(s * 1.0).translate(s * 1.1, 3.4, 0));
  return k.out();
};

const byLevel: BuildingModel[] = [magicLantern, altarOfAir, altarOfWater, altarOfFire, altarOfEarth, altarOfThought, pyre];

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
  17: artifactMerchants,
  18: gardenOfLife,
  19: gardenOfLife,
  20: ship,
  21: university,
  26: aurora,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
