/**
 * Bulwark (HotA) — interior models, wave 12 (M8, T125): a northern highland town of timber longhouses with turf and
 * thatch roofs under snow, runestones, hide tents, mines and mammoth stalls. Building numbers of HotA are still a
 * hypothesis (T109). Symbolic shapes from the kit, following the Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import { banner, fence, house, Kit, rockSpire, stall, tree } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const ROOF = 'roof-thatch' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Longhouse: a timber house with a low turf roof and crossed gable boards, snow on the ridge. */
function longhouse(k: Kit, x: number, z: number, w: number, d: number, wallH: number, roofH: number, rot = 0): void {
  house(k, { x, z, w, d, wallH, roofH, wall: 'wood', roof: 'moss', finials: true, rot });
  k.add('snow', box(-w / 2 - 0.1, w / 2 + 0.1, wallH + roofH - 0.12, wallH + roofH + 0.05, -0.15, 0.15).rotateY(rot).translate(x, 0, z));
}

/** Runestone with carved glowing runes. */
function runestone(k: Kit, x: number, z: number, h: number, rot = 0): void {
  k.add('stone', box(-0.32, 0.32, 0, h, -0.14, 0.14).rotateY(rot).translate(x, 0, z));
  for (let i = 0; i < 3; i++) k.add('gem-blue', box(-0.12, 0.12, h * (0.25 + i * 0.22), h * (0.25 + i * 0.22) + 0.07, 0.14, 0.16).rotateY(rot).translate(x, 0, z));
}

/** Hide tent (lavvu): a cone of poles under hide. */
function tent(k: Kit, x: number, z: number, r: number, h: number, mat: 'hide' | 'hide-light' = 'hide-light'): void {
  k.add(mat, new ConeGeometry(r, h, 10, 1, true).translate(x, h / 2, z));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add('wood', tube([x + Math.cos(a) * r * 0.2, h * 0.85, z + Math.sin(a) * r * 0.2], [x - Math.cos(a) * r * 0.15, h * 1.15, z - Math.sin(a) * r * 0.15], 0.025, 0.02, 4));
  }
  k.add('shadow', box(x - r * 0.25, x + r * 0.25, 0, h * 0.4, z + r * 0.75, z + r * 0.78));
}

/** Halls 10–13: a longhouse; a second and third hall per level, the capitol a carved tower hall with banners. */
const hall: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  longhouse(k, 0, 0, 3.4, 2.0, 1.3 + lvl * 0.1, 1.4);
  if (lvl >= 2) longhouse(k, -2.0, 0.5, 1.4, 2.0, 1.0, 1.0, 0.3);
  if (lvl >= 3) longhouse(k, 2.0, 0.5, 1.4, 2.0, 1.0, 1.0, -0.3);
  if (lvl >= 4) {
    house(k, { x: 0, z: -1.1, w: 1.4, d: 1.2, floor: 2.2, wallH: 1.0, roofH: 1.3, wall: 'wood', roof: ROOF, finials: true });
    for (const [x, z] of [[-0.6, -1.6], [0.6, -1.6], [-0.6, -0.6], [0.6, -0.6]]) k.add('wood', box(x - 0.08, x + 0.08, 0, 2.2, z - 0.08, z + 0.08));
    for (const x of [-1.6, 1.6]) banner(k, x, 0, 1.3, 2.4, 'flag');
  }
  return k.out();
};

/** Mage guild 0–3: a tall stave tower of stacked timber tiers with a rune-lit top. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  k.add('stone', box(-1.2, 1.2, 0, 0.3, -1.2, 1.2));
  let y = 0.3;
  for (let i = 0; i < lvl; i++) {
    const h = 0.95 - i * 0.12;
    k.add('wood', box(-h, h, y, y + 1.3, -h, h));
    k.add('gem-blue', box(-0.1, 0.1, y + 0.45, y + 0.9, h, h + 0.02));
    k.add(ROOF, new ConeGeometry((h + 0.3) * Math.SQRT2, 0.5, 4).rotateY(Math.PI / 4).translate(0, y + 1.45, 0));
    y += 1.5;
  }
  k.add('wood', new ConeGeometry(0.5, 1.4, 4).rotateY(Math.PI / 4).translate(0, y + 0.6, 0));
  k.add('gem-blue', new SphereGeometry(0.15, 8, 6).translate(0, y + 1.4, 0));
  return k.out();
};

const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  longhouse(k, 0, -0.2, 3.0, 2.0, 1.3, 1.2);
  k.add('stone', box(0.9, 1.25, 1.6, 3.0, -0.8, -0.45));
  for (const [x, z] of [[-1.3, 1.1], [-1.0, 1.25]]) k.add('wood', new CylinderGeometry(0.17, 0.15, 0.4, 10).translate(x + rng.range(-0.05, 0.05), 0.2, z));
  return k.out();
};

const market: BuildingModel = () => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, 'hide');
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'hide-light');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'cloth');
  return k.out();
};

/** Resource silo: a raised timber storehouse (on posts against animals) with ore beside. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: -0.3, z: -0.3, w: 1.6, d: 1.4, floor: 1.0, wallH: 1.0, roofH: 1.0, wall: 'wood', roof: 'moss', stairs: true });
  k.add('stone-dark', lump(rng, 0, [1.1, 0, 0.6], 0.45, 0.6));
  return k.out();
};

const smith: BuildingModel = () => {
  const k = new Kit();
  longhouse(k, 0, -0.5, 2.6, 1.6, 1.3, 1.0);
  k.add('stone', box(0.7, 1.1, 0, 3.0, -0.9, -0.5));
  k.add('fire', box(-0.4, 0.4, 0.1, 0.6, 0.29, 0.32));
  k.add('metal', box(0.5, 0.9, 0.45, 0.6, 0.95, 1.2), box(0.6, 0.8, 0, 0.45, 1.0, 1.15));
  return k.out();
};

/** Fair (17): colourful tents and a maypole with ribbons. */
const fair: BuildingModel = () => {
  const k = new Kit();
  tent(k, -1.4, -0.4, 0.9, 1.8, 'hide-light');
  tent(k, 1.4, -0.6, 0.8, 1.6, 'hide');
  k.add('wood', new CylinderGeometry(0.06, 0.08, 3.4, 6).translate(0, 1.7, 0.6));
  k.add('flag', new ConeGeometry(0.9, 2.2, 8, 1, true).translate(0, 2.3, 0.6));
  k.add('gold', new SphereGeometry(0.14, 8, 6).translate(0, 3.5, 0.6));
  return k.out();
};

/** Sieidi of the Runes (21): a sacred stone formation with runestones round it. */
const sieidi: BuildingModel = (rng) => {
  const k = new Kit();
  k.add('stone', lump(rng.fork('a'), 1, [0, 0, 0], 0.9, 1.4), lump(rng.fork('b'), 0, [0, 1.4, 0], 0.55, 1.0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    runestone(k, Math.cos(a) * 1.8, Math.sin(a) * 1.5, 1.2, -a + Math.PI / 2);
  }
  return k.out();
};

/** Altar of the Runes (22): a flat stone altar under a timber canopy, runes glowing on it. */
const runeAltar: BuildingModel = () => {
  const k = new Kit();
  k.add('stone', box(-1.0, 1.0, 0, 0.8, -0.6, 0.6));
  for (let i = 0; i < 4; i++) k.add('gem-blue', box(-0.8 + i * 0.45, -0.6 + i * 0.45, 0.8, 0.83, -0.2, 0.2));
  for (const [x, z] of [[-1.4, -1.0], [1.4, -1.0], [-1.4, 1.0], [1.4, 1.0]]) k.add('wood', box(x - 0.08, x + 0.08, 0, 2.2, z - 0.08, z + 0.08));
  k.add('moss', new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(2.3, 0.9, 1.8).translate(0, 2.65, 0));
  return k.out();
};

/** Hay Bins (horde 18/19): hay racks and stacks; the upgrade a barn. */
const hayBins: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  for (let i = 0; i < 3; i++) k.add('sulfur', new ConeGeometry(0.55, 1.4, 10).translate(-1.4 + i * 1.4, 0.7, 0.8 + rng.range(-0.1, 0.1)));
  for (const x of [-1.5, 1.5]) k.add('wood', box(x - 0.05, x + 0.05, 0, 1.6, -0.6, -0.5));
  for (let i = 0; i < 4; i++) k.add('wood', box(-1.5, 1.5, 0.4 + i * 0.35, 0.44 + i * 0.35, -0.57, -0.53));
  if (up(ctx)) longhouse(k, 0, -1.4, 2.6, 1.0, 1.0, 0.9);
  return k.out();
};

/** Grail — Spirits of the Forebears: a ring of tall carved totem poles round a blue spirit flame. */
const forebears: BuildingModel = () => {
  const k = new Kit();
  k.add('stone', new CylinderGeometry(2.0, 2.1, 0.3, 16).translate(0, 0.15, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 1.6, z = Math.sin(a) * 1.6;
    k.add('wood', new CylinderGeometry(0.22, 0.26, 4.5 + (i % 2), 8).translate(x, 2.4 + (i % 2) / 2, z));
    for (let j = 0; j < 3; j++) k.add('bark', new TorusGeometry(0.26, 0.06, 4, 10).rotateX(Math.PI / 2).translate(x, 1.2 + j * 1.3, z));
  }
  k.add('gem-blue', new ConeGeometry(0.6, 3.2, 10).translate(0, 1.9, 0));
  k.add('gem-blue', new SphereGeometry(0.4, 10, 8).translate(0, 4.2, 0));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Colliery: a mine entrance in a snowy mound with a coal cart; the upgrade a headframe. */
const colliery: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('stone', lump(rng, 1, [0, 0, -0.6], 1.8, 0.7));
  k.add('snow', lump(rng.fork('s'), 0, [0, 0.7, -0.9], 1.2, 0.35));
  k.add('shadow', box(-0.45, 0.45, 0, 1.0, 0.85, 0.9));
  k.add('wood', box(-0.6, -0.45, 0, 1.15, 0.8, 1.0), box(0.45, 0.6, 0, 1.15, 0.8, 1.0), box(-0.65, 0.65, 1.1, 1.25, 0.8, 1.0));
  k.add('stone-dark', lump(rng.fork('c'), 0, [1.3, 0, 1.2], 0.35, 0.6));
  if (up(ctx)) {
    k.add('wood', tube([-1.4, 0, 0.2], [-1.0, 3.0, -0.2], 0.07, 0.06, 5), tube([-0.6, 0, 0.2], [-1.0, 3.0, -0.2], 0.07, 0.06, 5));
    k.add('wood', new TorusGeometry(0.35, 0.05, 4, 12).translate(-1.0, 3.0, -0.2));
  }
  return k.out();
};

/** Frigid Spur: an icy crag with a lookout perch; the upgrade ice crystals. */
const frigidSpur: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  rockSpire(k, rng.fork('r'), 0, -0.4, 1.3, 3.6, 'stone');
  k.add('snow', lump(rng.fork('s'), 0, [0, 3.4, -0.4], 0.6, 0.5));
  k.add('wood', box(-0.7, 0.7, 2.2, 2.3, 0.4, 1.2));
  if (up(ctx)) for (let i = 0; i < 4; i++) k.add('ice', new ConeGeometry(0.2, 1.2, 6).rotateZ(rng.range(-0.3, 0.3)).translate(-1.6 + i * 1.0, 0.6, 1.3));
  return k.out();
};

/** Hall of the Bold: a fortified longhouse with shields on the walls; the upgrade a watch tower. */
const hallOfBold: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  longhouse(k, 0, -0.3, 3.4, 2.0, 1.6, 1.5);
  for (let i = 0; i < 4; i++) k.add(i % 2 ? 'flag' : 'metal', new CylinderGeometry(0.22, 0.22, 0.05, 10).rotateX(Math.PI / 2).translate(-1.2 + i * 0.8, 1.0, 0.73));
  if (up(ctx)) {
    for (const [x, z] of [[1.7, -1.4], [2.3, -1.4], [1.7, -0.8], [2.3, -0.8]]) k.add('wood', box(x - 0.06, x + 0.06, 0, 3.4, z - 0.06, z + 0.06));
    k.add(ROOF, new ConeGeometry(0.6, 0.8, 4).rotateY(Math.PI / 4).translate(2.0, 3.8, -1.1));
  }
  return k.out();
};

/** Mountain Embassy: a stone hall with a big carved gate; the upgrade a second storey. */
const embassy: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  k.add('stone', box(-1.7, 1.7, 0, 2.2, -1.2, 0.8));
  k.add('shadow', box(-0.6, 0.6, 0, 1.6, 0.8, 0.82));
  k.add('wood', box(-0.75, -0.6, 0, 1.8, 0.8, 0.95), box(0.6, 0.75, 0, 1.8, 0.8, 0.95), box(-0.75, 0.75, 1.7, 1.85, 0.8, 0.95));
  k.add('moss', new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(2.6, 1.0, 1.6).translate(0, 2.7, -0.2));
  if (up(ctx)) longhouse(k, 2.3, 0.2, 1.2, 1.8, 1.0, 0.9, -0.2);
  return k.out();
};

/** Shaman Fane: a hide tent among runestones and a drum; the upgrade a larger tent and a fire. */
const shamanFane: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  tent(k, 0, -0.3, u ? 1.4 : 1.1, u ? 2.8 : 2.2, 'hide');
  runestone(k, -1.8, 0.8, 1.2, 0.4);
  runestone(k, 1.8, 0.8, 1.1, -0.4);
  k.add('hide-light', new CylinderGeometry(0.3, 0.3, 0.15, 14).rotateX(Math.PI / 2).translate(0.9, 0.5, 1.2));
  if (u) k.add('fire', new ConeGeometry(0.25, 0.6, 8).translate(-0.6, 0.3, 1.3));
  return k.out();
};

/** Mammoth Stalls: a long low barn with a fenced paddock and tusks over the door; the upgrade a second barn. */
const mammothStalls: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  longhouse(k, 0, -1.0, 4.0, 1.8, 1.6, 1.3);
  for (const s of [-1, 1]) k.add('bone', tube([s * 0.4, 1.4, -0.05], [s * 1.0, 2.2, 0.4], 0.1, 0.02, 6));
  fence(k, [[-2.2, 0.0], [-2.2, 1.8], [2.2, 1.8], [2.2, 0.0]], 0.8);
  if (up(ctx)) longhouse(k, -2.3, -0.4, 1.2, 1.8, 1.2, 1.0, 0.2);
  return k.out();
};

/** Frosthome: a great timber hall on a snowy crag; the upgrade a second crag and ice. */
const frosthome: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const u = up(ctx);
  rockSpire(k, rng.fork('a'), 0, -0.9, 2.0, u ? 5.0 : 4.2, 'stone');
  k.add('snow', lump(rng.fork('s'), 0, [0, u ? 4.8 : 4.0, -0.9], 0.9, 0.5));
  longhouse(k, 0, 0.6, 2.4, 1.4, 1.3, 1.2);
  if (u) {
    rockSpire(k, rng.fork('b'), 2.0, -0.3, 1.0, 3.2, 'stone');
    for (let i = 0; i < 3; i++) k.add('ice', new ConeGeometry(0.25, 1.6, 6).translate(-1.8 + i * 0.4, 0.8, 1.2));
  }
  tree(k, rng.fork('t'), -2.4, -0.6, 0.9, 'conifer');
  return k.out();
};

const byLevel: BuildingModel[] = [colliery, frigidSpur, hallOfBold, embassy, shamanFane, mammothStalls, frosthome];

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
  17: fair,
  18: hayBins,
  19: hayBins,
  20: ship,
  21: sieidi,
  22: runeAltar,
  26: forebears,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
