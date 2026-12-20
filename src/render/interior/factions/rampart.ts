/**
 * Rampart (Bašta) — interior models, wave 1 (M8, T114), the pattern for the other factions: elven timber halls on
 * stilts with steep thatched roofs and crossed finials, pagoda-like mage guild, trees, springs and rocks.
 * Symbolic shapes from the kit (`kit.ts`), not copies of the game's town screen; final models may come as GLB later
 * (manifest key `town.1.<id>`).
 *
 * Conventions set here for every wave: one function per building type, the upgrade (dwellings 37–43, horde 19/25)
 * is the same model with more of it (`up`), halls and guild grow with `def.level`, sizes follow the slot
 * (`ctx.slot`, the scene fits the model into it).
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { barrel, crystals, fence, house, Kit, pagoda, pond, pyramidRoof, rockSpire, stall, tree, waterfall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';

const ROOF = 'roof-thatch' as const;

/** Halls 10–13: one stilt hall, then two, three, and the capitol with a raised central hall and golden finials. */
const hall: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  if (lvl === 1) {
    house(k, { x: 0, z: 0, w: 3.2, d: 2.2, floor: 0.5, wallH: 1.1, roofH: 1.2, finials: true, veranda: true, stairs: true });
  } else {
    house(k, { x: 0, z: -0.3, w: 3.4, d: 2.4, floor: 0.8, wallH: 1.3, roofH: 1.5 + (lvl - 2) * 0.3, finials: true, veranda: true, stairs: true });
    house(k, { x: -2.1, z: 0.6, w: 1.6, d: 2.2, floor: 0.6, wallH: 1.0, roofH: 1.1, finials: true, veranda: true, rot: 0.25 });
    if (lvl >= 3) house(k, { x: 2.1, z: 0.6, w: 1.6, d: 2.2, floor: 0.6, wallH: 1.0, roofH: 1.1, finials: true, veranda: true, rot: -0.25 });
    if (lvl >= 4) {
      // capitol: an upper storey and roof on the central hall, golden ridge
      house(k, { x: 0, z: -0.5, w: 2.4, d: 1.6, floor: 2.6, wallH: 0.9, roofH: 1.4, finials: true });
      k.add('gold', box(-1.3, 1.3, 4.9, 5.0, -0.55, -0.45));
      for (const x of [-2.6, 2.6]) k.add('gold', new SphereGeometry(0.12, 8, 6).translate(x, 3.6, 0.6));
    }
  }
  for (let i = 0; i < 2 + lvl; i++) tree(k, rng.fork(`t${i}`), rng.range(-2.4, 2.4), rng.range(-2.1, -1.4), rng.range(0.9, 1.3));
  return k.out();
};

/** Mage guild 0–4: a pagoda with one tier per level. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  pagoda(k, 0, 0, 1.25, ctx.def.level, 1.05, 'wood', ROOF);
  return k.out();
};

const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 2.8, d: 2.0, wallH: 1.2, roofH: 1.2, finials: true });
  // chimney with smoke-dark top, sign on a pole, barrels and a bench
  k.add('stone', box(0.8, 1.15, 1.5, 2.9, -0.7, -0.35));
  k.add('wood', box(1.5, 1.56, 0, 1.6, 1.0, 1.06), box(1.2, 1.56, 1.35, 1.6, 1.02, 1.04));
  k.add('cloth', box(1.25, 1.5, 0.95, 1.3, 1.0, 1.05));
  for (const [x, z] of [[-1.3, 1.1], [-1.0, 1.25], [-1.55, 0.9]]) barrel(k, x + rng.range(-0.05, 0.05), z);
  k.add('wood', box(-0.6, 0.6, 0.35, 0.42, 1.05, 1.35));
  return k.out();
};

const market: BuildingModel = (rng) => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'cloth');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'roof-green');
  stall(k, 0, -1.0, 1.6, 1.0, 0, 'sail');
  for (let i = 0; i < 6; i++) k.add('wood', box(-0.18, 0.18, 0, 0.32, -0.18, 0.18).rotateY(rng.range(0, 1)).translate(rng.range(-1.6, 1.6), 0, rng.range(0.9, 1.4)));
  return k.out();
};

/** Resource silo: a granary on stilts with a crystal store beside it (Rampart's rare resource). */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: -0.3, z: -0.2, w: 1.6, d: 1.4, floor: 0.8, wallH: 1.0, roofH: 1.0, wall: 'wood', finials: true, stairs: true });
  crystals(k, rng.fork('c'), 0.9, 0.7, 0.9);
  return k.out();
};

/** Blacksmith: an open forge under a roof on posts, chimney with fire, anvil. */
const smith: BuildingModel = () => {
  const k = new Kit();
  for (const [x, z] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) k.add('wood', box(x - 0.07, x + 0.07, 0, 1.4, z - 0.07, z + 0.07));
  k.add(ROOF, pyramidRoof(0, 0, 1.5, 1.4, 1.0));
  k.add('stone', box(-0.9, -0.2, 0, 0.7, -0.7, -0.1), box(-0.75, -0.4, 0.7, 2.7, -0.6, -0.25));
  k.add('fire', box(-0.8, -0.3, 0.7, 0.78, -0.55, -0.2));
  k.add('metal', box(0.25, 0.65, 0.45, 0.6, 0.0, 0.25), box(0.35, 0.55, 0, 0.45, 0.05, 0.2));
  return k.out();
};

/** Mystic pond (17): a pond in rocks with a small waterfall. */
const mysticPond: BuildingModel = (rng) => {
  const k = new Kit();
  pond(k, rng.fork('p'), 0, 0.3, 1.5, 1.1);
  rockSpire(k, rng.fork('r'), 0.2, -0.9, 0.8, 1.8, 'stone');
  waterfall(k, 0.2, -0.35, 0.35, 1.5);
  tree(k, rng.fork('t'), -1.4, -0.9, 0.9);
  return k.out();
};

/** Fountain of fortune (21): a basin with a golden statue and coins. */
const fountain: BuildingModel = (rng) => {
  const k = new Kit();
  k.add('marble', new CylinderGeometry(1.3, 1.4, 0.5, 24).translate(0, 0.25, 0));
  k.add('water-still', new CylinderGeometry(1.15, 1.15, 0.02, 24).translate(0, 0.46, 0));
  k.add('marble', new CylinderGeometry(0.3, 0.4, 1.2, 12).translate(0, 0.6, 0), new CylinderGeometry(0.6, 0.25, 0.2, 16).translate(0, 1.25, 0));
  k.add('gold', new CylinderGeometry(0.12, 0.18, 0.8, 8).translate(0, 1.75, 0), new SphereGeometry(0.16, 10, 8).translate(0, 2.25, 0));
  for (let i = 0; i < 8; i++) k.add('gold', new CylinderGeometry(0.06, 0.06, 0.015, 8).translate(rng.range(-0.8, 0.8), 0.48, rng.range(-0.8, 0.8)));
  return k.out();
};

/** Treasury (22): a small stone vault with a golden dome and iron door. */
const treasury: BuildingModel = () => {
  const k = new Kit();
  k.add('ashlar-warm', box(-1.1, 1.1, 0, 1.6, -0.9, 0.9));
  k.add('gold', new SphereGeometry(0.95, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.6, 0));
  k.add('metal', box(-0.35, 0.35, 0, 1.0, 0.9, 0.95));
  k.add('gold', new ConeGeometry(0.1, 0.4, 8).translate(0, 2.7, 0));
  return k.out();
};

/** Miners' guild (horde 18/19): a mine in a rock mound with a timber portal; the upgrade adds a cart and lanterns. */
const minersGuild: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const up = ctx.def.level > 1;
  k.add('stone', lump(rng, 1, [0, 0, -0.6], 1.8, 0.75));
  k.add('shadow', box(-0.45, 0.45, 0, 1.0, 0.9, 0.95));
  k.add('wood', box(-0.6, -0.45, 0, 1.15, 0.85, 1.05), box(0.45, 0.6, 0, 1.15, 0.85, 1.05), box(-0.65, 0.65, 1.1, 1.25, 0.85, 1.05));
  k.add('metal', box(-0.3, -0.26, 0.0, 0.03, 0.9, 2.0), box(0.26, 0.3, 0.0, 0.03, 0.9, 2.0));
  if (up) {
    k.add('wood', box(-0.3, 0.3, 0.1, 0.45, 1.45, 1.85));
    crystals(k, rng.fork('c'), 0, 1.65, 0.35);
    for (const x of [-0.75, 0.75]) k.add('fire', new SphereGeometry(0.07, 6, 4).translate(x, 1.1, 1.08));
  }
  return k.out();
};

/** Dendroid saplings (horde 24/25): young trees in a fenced nursery; the upgrade has more and taller ones. */
const saplings: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const up = ctx.def.level > 1;
  const n = up ? 7 : 4;
  for (let i = 0; i < n; i++) tree(k, rng.fork(`s${i}`), -1.4 + (2.8 * (i % 4)) / 3, i < 4 ? -0.4 : 0.8, up ? rng.range(0.6, 0.85) : rng.range(0.4, 0.6));
  fence(k, [[-1.9, -1.4], [1.9, -1.4], [1.9, 1.5], [0.4, 1.5]]);
  fence(k, [[-0.4, 1.5], [-1.9, 1.5], [-1.9, -1.4]]);
  return k.out();
};

/** Grail — Spirit Guardian: a tall carved tree-totem with spread golden wings, on a mossy mound. */
const grail: BuildingModel = (rng) => {
  const k = new Kit();
  k.add('moss', lump(rng, 1, [0, -0.2, 0], 2.2, 0.35));
  k.add('bark', new CylinderGeometry(0.55, 0.85, 7.5, 10).translate(0, 3.75, 0));
  for (let i = 0; i < 4; i++) k.add('wood', new TorusGeometry(0.62 - i * 0.03, 0.09, 6, 14).rotateX(Math.PI / 2).translate(0, 1.6 + i * 1.5, 0));
  k.add('gold', new SphereGeometry(0.55, 12, 8).translate(0, 8.0, 0));
  for (const s of [-1, 1]) k.add('gold', new BoxGeometry(2.4, 0.12, 0.9).translate(s * 1.5, 0, 0).rotateZ(s * 0.45).translate(0, 7.6, 0));
  k.add('gold', new ConeGeometry(0.25, 0.7, 8).translate(0, 8.8, 0));
  for (let i = 0; i < 4; i++) tree(k, rng.fork(`t${i}`), Math.cos(i * 1.6) * 2.4, Math.sin(i * 1.6) * 1.9 - 0.4, rng.range(0.8, 1.1));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Centaur stables: a long stable, a paddock; upgraded with a second wing and a banner. */
const stables: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  house(k, { x: 0, z: -1.0, w: 3.6, d: 1.6, wallH: 1.0, roofH: 1.0, wall: 'wood', finials: true });
  fence(k, [[-2.2, -0.1], [-2.2, 1.9], [2.2, 1.9], [2.2, -0.1]]);
  k.add('soil', box(-2.1, 2.1, 0, 0.02, -0.1, 1.8));
  if (up(ctx)) {
    house(k, { x: -1.9, z: -0.4, w: 1.2, d: 1.8, wallH: 1.0, roofH: 0.9, wall: 'wood', rot: 0.2, finials: true });
    k.add('wood', box(1.9, 1.96, 0, 2.6, -1.5, -1.44));
    k.add('roof-green', box(1.96, 2.5, 1.9, 2.5, -1.48, -1.46));
  }
  for (let i = 0; i < 2; i++) tree(k, rng.fork(`t${i}`), rng.range(-2, 2), -2.0, rng.range(0.8, 1.1));
  return k.out();
};

/** Dwarf cottage: a low house dug into a rock mound; upgraded bigger with a chimney and a second door. */
const dwarfCottage: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('stone', lump(rng, 1, [0, -0.3, -1.0], 2.0, 0.7));
  k.add('moss', lump(rng.fork('m'), 1, [0, 0.4, -1.2], 1.6, 0.45));
  house(k, { x: 0, z: 0.4, w: 2.4, d: 1.4, wallH: 0.9, roofH: 0.9, wall: 'stone', finials: false });
  if (up(ctx)) {
    house(k, { x: 1.6, z: 0.6, w: 1.2, d: 1.2, wallH: 0.8, roofH: 0.8, wall: 'stone' });
    k.add('stone', box(-0.9, -0.6, 1.2, 2.4, 0.0, 0.3));
  }
  return k.out();
};

/** Homestead (elves): houses on platforms among big trees; upgraded with a second platform and a bridge. */
const homestead: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  tree(k, rng.fork('a'), -1.3, -0.7, 1.7);
  tree(k, rng.fork('b'), 1.4, -0.9, 1.6);
  house(k, { x: -0.6, z: 0.6, w: 1.8, d: 1.4, floor: 0.9, wallH: 0.9, roofH: 1.0, finials: true, veranda: true, stairs: true });
  if (up(ctx)) {
    house(k, { x: 1.4, z: 0.3, w: 1.4, d: 1.2, floor: 1.6, wallH: 0.8, roofH: 0.9, finials: true, veranda: true });
    k.add('wood', box(0.3, 0.75, 1.45, 1.55, 0.2, 0.6));
  }
  return k.out();
};

/** Enchanted spring: a cliff with a waterfall into a pool; upgraded taller, with a second fall and crystals. */
const spring: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('r'), 0, -1.2, 1.4, u ? 4.6 : 3.6, 'stone');
  waterfall(k, 0, -0.25, 0.5, u ? 3.8 : 3.0);
  pond(k, rng.fork('p'), 0, 0.9, 1.6, 0.9);
  if (u) {
    waterfall(k, -0.9, -0.5, 0.25, 2.2);
    crystals(k, rng.fork('c'), 1.3, 0.4, 0.5, 'gem-blue');
  }
  for (let i = 0; i < 3; i++) tree(k, rng.fork(`t${i}`), i === 0 ? -1.9 : i === 1 ? 1.9 : 1.3, i === 2 ? -1.7 : 0.0, rng.range(0.7, 1.0));
  return k.out();
};

/** Living arch of two (three when upgraded) gnarled trees whose branches meet overhead. */
const dendroidArches: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  const posts: [number, number][] = u ? [[-1.9, 0.2], [0, -0.9], [1.9, 0.2]] : [[-1.4, 0], [1.4, 0]];
  for (const [x, z] of posts) {
    k.add('bark', new CylinderGeometry(0.28, 0.5, 3.0, 8).translate(x, 1.5, z));
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2 + 0.4;
      k.add('bark', tube([x, 0.5, z], [x + Math.cos(a) * 0.8, 0, z + Math.sin(a) * 0.8], 0.16, 0.06, 5));
    }
    k.add('leaves', lump(rng.fork(`c${x}`), 1, [x, 3.4, z], 1.2, 0.7));
  }
  for (let i = 1; i < posts.length; i++) {
    const [ax, az] = posts[i - 1], [bx, bz] = posts[i];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    k.add('bark', tube([ax, 2.6, az], [mx, 3.4, mz], 0.18, 0.12, 6), tube([bx, 2.6, bz], [mx, 3.4, mz], 0.18, 0.12, 6));
    k.add('leaves', lump(rng.fork(`m${i}`), 1, [mx, 3.6, mz], 0.8, 0.6));
  }
  return k.out();
};

/** Unicorn glade: a grove around a white marble pavilion; the upgrade gets a golden roof and a ring of stones. */
const unicornGlade: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  k.add('moss', new CylinderGeometry(1.4, 1.5, 0.12, 20).translate(0, 0.06, 0.3));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add('marble', new CylinderGeometry(0.09, 0.11, 1.8, 8).translate(Math.cos(a) * 0.9, 1.0, 0.3 + Math.sin(a) * 0.9));
  }
  k.add('marble', new CylinderGeometry(1.1, 1.1, 0.15, 20).translate(0, 1.95, 0.3));
  k.add(u ? 'gold' : 'marble', new ConeGeometry(1.15, 0.9, 20).translate(0, 2.47, 0.3));
  if (u) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.add('marble', box(-0.1, 0.1, 0, 0.5, -0.08, 0.08).rotateY(-a).translate(Math.cos(a) * 1.9, 0, 0.3 + Math.sin(a) * 1.7));
  }
  for (let i = 0; i < 5; i++) tree(k, rng.fork(`t${i}`), -2.3 + i * 1.15, -1.8 + (i % 2) * 0.3, rng.range(1.0, 1.4));
  return k.out();
};

/** Dragon cliffs: a tall rust-red rock spire with ledges; upgraded with a second spire and a golden hoard ledge. */
const dragonCliffs: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('a'), 0, -0.6, 1.9, u ? 7.8 : 6.4, 'stone-rust');
  if (u) rockSpire(k, rng.fork('b'), 2.1, 0.2, 1.1, 4.8, 'stone-rust');
  for (const [y, x] of [[2.4, -1.4], [4.2, 1.0]]) k.add('stone-rust', box(x - 0.7, x + 0.7, y, y + 0.18, -0.2, 0.7));
  k.add('shadow', box(-0.45, 0.45, 2.6, 3.3, 0.7, 0.75));
  if (u) crystals(k, rng.fork('g'), 1.0, 0.3, 0.3, 'gold');
  for (let i = 0; i < 4; i++) tree(k, rng.fork(`t${i}`), -2.6 + i * 1.6, 1.4, rng.range(0.8, 1.2), 'conifer');
  return k.out();
};

const byLevel: BuildingModel[] = [stables, dwarfCottage, homestead, spring, dendroidArches, unicornGlade, dragonCliffs];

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
  17: mysticPond,
  18: minersGuild,
  19: minersGuild,
  21: fountain,
  22: treasury,
  24: saplings,
  25: saplings,
  26: grail,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});

/** For tests: every Rampart building id that has a model. */
export const RAMPART_IDS = Object.keys(models).map(Number);
export type { Rng };
