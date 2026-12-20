/**
 * Fortress (Tvrz) — interior models, wave 8 (M8, T121): a swamp town of timber huts on stilts over pools, mud
 * mounds, reeds, carved stones with glyphs and a huge carnivorous plant. Symbolic shapes from the kit, following the
 * Rampart conventions.
 */
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { box } from '../../models/buildings.ts';
import { lump, tube } from '../../models/geom.ts';
import type { Rng } from '../../models/rng.ts';
import { house, Kit, rockSpire, stall } from '../kit.ts';
import type { BuildingContext, BuildingModel, FactionModels } from '../models.ts';
import { ship, shipyard } from './shared.ts';

const THATCH = 'roof-thatch' as const;
const up = (ctx: BuildingContext) => ctx.def.level > 1;

/** Murky pool. */
function pool(k: Kit, x: number, z: number, rx: number, rz: number): void {
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 24).scale(rx, 1, rz).translate(x, 0.04, z));
  k.add('mud', new TorusGeometry(1, 0.08, 4, 24).rotateX(Math.PI / 2).scale(rx, 1, rz).translate(x, 0.03, z));
}

/** A clump of reeds. */
function reeds(k: Kit, rng: Rng, x: number, z: number, n = 6): void {
  for (let i = 0; i < n; i++) k.add('kelp', new ConeGeometry(0.04, rng.range(0.6, 1.1), 4).translate(x + rng.range(-0.25, 0.25), 0.4, z + rng.range(-0.25, 0.25)));
}

/** A carved standing stone with green glyphs. */
function glyphStone(k: Kit, x: number, z: number, h: number): void {
  k.add('stone', box(x - 0.3, x + 0.3, 0, h, z - 0.18, z + 0.18));
  for (let i = 0; i < 3; i++) k.add('gem-green', box(x - 0.15, x + 0.15, h * (0.25 + i * 0.22), h * (0.25 + i * 0.22) + 0.08, z + 0.18, z + 0.2));
}

/** Halls 10–13: a big stilt hall over a pool; more halls per level, the capitol a raised second storey and totems. */
const hall: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  pool(k, 0, 0.6, 2.4, 1.2);
  house(k, { x: 0, z: -0.2, w: 3.2, d: 2.0, floor: 0.9, wallH: 1.2, roofH: 1.4, wall: 'wood', roof: THATCH, veranda: true, stairs: true });
  if (lvl >= 2) house(k, { x: -2.2, z: 0.3, w: 1.4, d: 1.6, floor: 0.7, wallH: 0.9, roofH: 1.0, wall: 'wood', roof: THATCH, rot: 0.3 });
  if (lvl >= 3) house(k, { x: 2.2, z: 0.3, w: 1.4, d: 1.6, floor: 0.7, wallH: 0.9, roofH: 1.0, wall: 'wood', roof: THATCH, rot: -0.3 });
  if (lvl >= 4) {
    house(k, { x: 0, z: -0.4, w: 2.0, d: 1.4, floor: 3.4, wallH: 0.8, roofH: 1.1, wall: 'wood', roof: THATCH });
    for (const x of [-1.6, 1.6]) {
      k.add('wood', new CylinderGeometry(0.12, 0.14, 2.6, 6).translate(x, 1.3, 1.4));
      k.add('gem-green', new SphereGeometry(0.18, 8, 6).translate(x, 2.7, 1.4));
    }
  }
  reeds(k, rng.fork('r'), -2.0, 1.4);
  return k.out();
};

/** Mage guild 0–2: a mud-and-timber tower growing a storey per level, a glowing green orb. */
const guild: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const lvl = ctx.def.level;
  let y = 0;
  for (let i = 0; i < lvl; i++) {
    const r = 1.0 - i * 0.15;
    k.add(i % 2 ? 'wood' : 'mud', new CylinderGeometry(r, r + 0.1, 1.6, 10).translate(0, y + 0.8, 0));
    k.add('gem-green', box(-0.1, 0.1, y + 0.5, y + 1.1, r - 0.02, r + 0.03));
    y += 1.6;
  }
  k.add(THATCH, new ConeGeometry(1.0 - lvl * 0.15 + 0.4, 1.5, 10).translate(0, y + 0.75, 0));
  k.add('gem-green', new SphereGeometry(0.22, 10, 8).translate(0, y + 1.7, 0));
  return k.out();
};

const tavern: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: 0, z: -0.2, w: 3.0, d: 2.0, floor: 0.5, wallH: 1.2, roofH: 1.3, wall: 'wood', roof: THATCH, veranda: true, stairs: true });
  for (const [x, z] of [[-1.5, 1.2], [-1.2, 1.35]]) k.add('wood', new CylinderGeometry(0.17, 0.15, 0.4, 10).translate(x + rng.range(-0.05, 0.05), 0.2, z));
  return k.out();
};

const market: BuildingModel = (rng) => {
  const k = new Kit();
  stall(k, -1.2, 0.1, 1.4, 1.0, 0.25, THATCH);
  stall(k, 1.2, 0.1, 1.4, 1.0, -0.25, 'hide');
  stall(k, 0, -1.1, 1.6, 1.0, 0, 'cloth');
  reeds(k, rng.fork('r'), 2.0, 1.2);
  return k.out();
};

/** Resource silo: a stilt store with mud heaps. */
const silo: BuildingModel = (rng) => {
  const k = new Kit();
  house(k, { x: -0.3, z: -0.3, w: 1.8, d: 1.6, floor: 0.8, wallH: 1.0, roofH: 1.0, wall: 'wood', roof: THATCH, stairs: true });
  k.add('mud', lump(rng, 0, [1.2, 0, 0.6], 0.5, 0.6));
  return k.out();
};

/** Blacksmith: an open forge on a timber platform. */
const smith: BuildingModel = () => {
  const k = new Kit();
  k.add('wood', box(-1.4, 1.4, 0, 0.2, -1.0, 1.0));
  for (const [x, z] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) k.add('wood', box(x - 0.07, x + 0.07, 0.2, 1.6, z - 0.07, z + 0.07));
  k.add(THATCH, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(1.8, 1, 1.4).translate(0, 2.1, 0));
  k.add('stone', box(-0.9, -0.2, 0.2, 0.9, -0.7, -0.1));
  k.add('fire', box(-0.8, -0.3, 0.9, 0.98, -0.55, -0.2));
  k.add('metal', box(0.25, 0.65, 0.65, 0.8, 0.0, 0.25), box(0.35, 0.55, 0.2, 0.65, 0.05, 0.2));
  return k.out();
};

/** Cage of Warlords (17): a large timber cage on a mud mound. */
const cageOfWarlords: BuildingModel = (rng) => {
  const k = new Kit();
  k.add('mud', lump(rng, 0, [0, -0.2, 0], 1.6, 0.4));
  k.add('wood', box(-1.0, 1.0, 0.3, 0.45, -0.8, 0.8), box(-1.0, 1.0, 2.4, 2.55, -0.8, 0.8));
  for (let i = 0; i < 6; i++) for (const z of [-0.8, 0.8]) k.add('wood', new CylinderGeometry(0.05, 0.05, 2.0, 5).translate(-1.0 + i * 0.4, 1.45, z));
  k.add(THATCH, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(1.5, 0.8, 1.2).translate(0, 2.95, 0));
  return k.out();
};

/** Blood Obelisk (21): a dark red obelisk on a stepped base. */
const bloodObelisk: BuildingModel = () => {
  const k = new Kit();
  k.add('stone', box(-1.2, 1.2, 0, 0.3, -1.2, 1.2), box(-0.8, 0.8, 0.3, 0.6, -0.8, 0.8));
  k.add('ashlar-red', new CylinderGeometry(0.25, 0.5, 4.2, 4).rotateY(Math.PI / 4).translate(0, 2.7, 0));
  k.add('gem-red', new ConeGeometry(0.28, 0.6, 4).rotateY(Math.PI / 4).translate(0, 5.1, 0));
  return k.out();
};

/** Glyphs of Fear (22): a ring of carved glyph stones. */
const glyphsOfFear: BuildingModel = () => {
  const k = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    glyphStone(k, Math.cos(a) * 1.5, Math.sin(a) * 1.2, 1.6 + (i % 2) * 0.5);
  }
  k.add('gem-green', new SphereGeometry(0.3, 10, 8).translate(0, 0.3, 0));
  return k.out();
};

/** Captain's Quarters (horde 18/19): a stilt house with a lookout; the upgrade a second hut joined by a walkway. */
const captainsQuarters: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  pool(k, 0, 0.4, 2.2, 1.2);
  house(k, { x: -0.6, z: -0.2, w: 2.0, d: 1.6, floor: 1.0, wallH: 1.0, roofH: 1.1, wall: 'wood', roof: THATCH, veranda: true, stairs: true });
  if (up(ctx)) {
    house(k, { x: 1.6, z: 0.1, w: 1.3, d: 1.2, floor: 1.0, wallH: 0.9, roofH: 0.9, wall: 'wood', roof: THATCH, veranda: true });
    k.add('wood', box(0.4, 0.95, 0.95, 1.05, -0.1, 0.3));
  }
  return k.out();
};

/** Grail — Carnivorous Plant: a huge stalk with leaves and an open toothed flower head. */
const carnivorousPlant: BuildingModel = (rng) => {
  const k = new Kit();
  pool(k, 0, 0, 2.4, 2.0);
  k.add('moss', tube([0, 0, 0], [0.3, 3.5, 0.2], 0.55, 0.3, 10), tube([0.3, 3.5, 0.2], [0, 6.0, 0.6], 0.3, 0.22, 10));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add('leaves', lump(rng.fork(`l${i}`), 0, [Math.cos(a) * 1.3, 0.3, Math.sin(a) * 1.1], 0.7, 0.25));
  }
  k.add('gem-red', new SphereGeometry(1.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-0.5).translate(0, 6.4, 0.6));
  k.add('gem-red', new SphereGeometry(1.1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(0.4).translate(0, 6.1, 0.7));
  for (let i = 0; i < 8; i++) k.add('bone', new ConeGeometry(0.06, 0.3, 4).rotateX(Math.PI).translate(-0.7 + i * 0.2, 6.3, 1.4));
  return k.out();
};

// ---------- dwellings (30–36, upgraded 37–43) ----------

/** Gnoll Hut: a mud hut with a thatched roof; the upgrade a second hut. */
const gnollHut: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('mud', new CylinderGeometry(1.0, 1.1, 1.1, 12).translate(-0.5, 0.55, -0.2));
  k.add(THATCH, new ConeGeometry(1.35, 1.4, 12).translate(-0.5, 1.8, -0.2));
  k.add('shadow', box(-0.8, -0.2, 0, 0.8, 0.85, 0.87));
  if (up(ctx)) {
    k.add('mud', new CylinderGeometry(0.7, 0.8, 0.9, 12).translate(1.3, 0.45, 0.3));
    k.add(THATCH, new ConeGeometry(0.95, 1.0, 12).translate(1.3, 1.4, 0.3));
  }
  reeds(k, rng.fork('r'), 1.6, -1.0);
  return k.out();
};

/** Lizard Den: a mud mound with holes by a pool; the upgrade a stilt lookout. */
const lizardDen: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('mud', lump(rng, 1, [-0.4, -0.2, -0.5], 1.6, 0.65));
  for (const x of [-1.0, 0.2]) k.add('shadow', new CylinderGeometry(0.3, 0.3, 0.02, 12).rotateX(Math.PI / 2 - 0.3).translate(x, 0.35, 0.65));
  pool(k, 1.3, 0.9, 0.8, 0.6);
  if (up(ctx)) house(k, { x: 1.6, z: -0.8, w: 1.0, d: 1.0, floor: 1.4, wallH: 0.7, roofH: 0.8, wall: 'wood', roof: THATCH });
  return k.out();
};

/** Serpent Fly Hive: tall papery hive towers on stilts; the upgrade a third hive. */
const flyHive: BuildingModel = (_rng, ctx) => {
  const k = new Kit();
  const hives = up(ctx) ? [[-1.1, 0], [0.4, -0.4], [1.5, 0.3]] : [[-0.6, 0], [0.9, -0.2]];
  for (const [x, z] of hives) {
    for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [0, 0.3]]) k.add('wood', new CylinderGeometry(0.05, 0.06, 1.0, 5).translate(x + dx, 0.5, z + dz));
    k.add('hide-light', new SphereGeometry(0.55, 12, 8).scale(1, 1.8, 1).translate(x, 1.9, z));
    k.add('shadow', new CylinderGeometry(0.12, 0.12, 0.02, 8).rotateX(Math.PI / 2).translate(x, 1.6, z + 0.56));
  }
  return k.out();
};

/** Basilisk Pit: a sunken stone-rimmed pit with petrified figures; the upgrade a glyph stone. */
const basiliskPit: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('shadow', new CylinderGeometry(1.4, 1.4, 0.02, 20).translate(0, 0.02, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.add('stone', lump(rng.fork(`s${i}`), 0, [Math.cos(a) * 1.5, 0.05, Math.sin(a) * 1.5], 0.3, 0.7));
  }
  for (const [x, z] of [[-1.9, 1.0], [1.9, 0.9]]) k.add('stone', new CylinderGeometry(0.18, 0.22, 1.1, 8).translate(x, 0.55, z), new SphereGeometry(0.15, 8, 6).translate(x, 1.25, z));
  if (up(ctx)) glyphStone(k, 0, -1.9, 2.0);
  return k.out();
};

/** Gorgon Lair: a stone hall half sunk in mud, with bull horns; the upgrade bronze horns and a second wing. */
const gorgonLair: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('mud', lump(rng, 0, [0, -0.3, -0.5], 1.8, 0.5));
  k.add('stone', box(-1.3, 1.3, 0, 1.4, -0.4, 0.9));
  k.add(THATCH, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(2.0, 0.9, 1.3).translate(0, 1.85, 0.25));
  k.add('shadow', box(-0.4, 0.4, 0, 1.0, 0.9, 0.92));
  for (const s of [-1, 1]) k.add(up(ctx) ? 'gold' : 'bone', tube([s * 0.5, 1.3, 0.95], [s * 1.1, 2.0, 1.1], 0.1, 0.02, 6));
  if (up(ctx)) k.add('stone', box(1.4, 2.3, 0, 1.0, -0.3, 0.7));
  return k.out();
};

/** Wyvern Nest: a dead tree with a huge nest in its crown; the upgrade a second nest. */
const wyvernNest: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  k.add('bark', tube([0, 0, 0], [0.2, 3.4, 0], 0.5, 0.3, 8));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add('bark', tube([0.2, 2.8, 0], [Math.cos(a) * 1.3, 3.8, Math.sin(a) * 1.0], 0.14, 0.05, 5));
  }
  k.add('wood', new TorusGeometry(1.0, 0.3, 6, 14).rotateX(Math.PI / 2).translate(0.2, 3.6, 0));
  if (up(ctx)) {
    rockSpire(k, rng.fork('r'), 1.9, 0.4, 0.8, 2.2, 'stone');
    k.add('wood', new TorusGeometry(0.55, 0.2, 6, 12).rotateX(Math.PI / 2).translate(1.9, 2.25, 0.4));
  }
  return k.out();
};

/** Hydra Pond: a big murky pond with a rocky islet and reeds; the upgrade carved heads on the rocks. */
const hydraPond: BuildingModel = (rng, ctx) => {
  const k = new Kit();
  pool(k, 0, 0.2, 2.4, 1.8);
  k.add('stone', lump(rng.fork('i'), 1, [0, 0, 0], 0.9, 0.7));
  reeds(k, rng.fork('a'), -2.0, -1.0, 8);
  reeds(k, rng.fork('b'), 2.1, 1.0, 8);
  if (up(ctx)) for (let i = 0; i < 3; i++) {
    const x = -0.5 + i * 0.5;
    k.add('moss', tube([x, 0.5, 0], [x + (i - 1) * 0.4, 2.0 + (i % 2) * 0.4, 0.3], 0.16, 0.12, 6));
    k.add('moss', new SphereGeometry(0.22, 8, 6).scale(1, 0.8, 1.4).translate(x + (i - 1) * 0.4, 2.1 + (i % 2) * 0.4, 0.45));
  }
  return k.out();
};

const byLevel: BuildingModel[] = [gnollHut, lizardDen, flyHive, basiliskPit, gorgonLair, wyvernNest, hydraPond];

export const models: FactionModels = {
  0: guild,
  1: guild,
  2: guild,
  5: tavern,
  6: shipyard,
  10: hall,
  11: hall,
  12: hall,
  13: hall,
  14: market,
  15: silo,
  16: smith,
  17: cageOfWarlords,
  18: captainsQuarters,
  19: captainsQuarters,
  20: ship,
  21: bloodObelisk,
  22: glyphsOfFear,
  26: carnivorousPlant,
};
byLevel.forEach((m, i) => {
  models[30 + i] = m;
  models[37 + i] = m;
});
