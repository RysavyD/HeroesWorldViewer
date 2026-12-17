/**
 * Creatures (T41, trial): hero on horseback (class 34, drawn for every hero on the map) and a generic monster
 * (54 = a specific creature, 71–75 and 162–164 = random monsters). Stylised figures from primitives: ellipsoids for
 * bodies and heads, tapered tubes for limbs, flat wings. Creature budget 5000 / 800 triangles.
 *
 * Models face local +Z (south); the placement turns them towards the viewer. The owner colour comes from the `flag`
 * material (cloak, saddle cloth, banner), tinted per player by the 3D layer.
 */
import { creatureFaction } from '../../model/h3objects.ts';
import { BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry, BoxGeometry } from 'three';
import { fitToFootprint, merge, parts, tube } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelGenerator } from './types.ts';

type V3 = [number, number, number];
type Part = [BufferGeometry, MaterialKey];

export interface CreatureParams {
  w: number;
  h: number;
  height: number;
}

export interface HeroParams extends CreatureParams {
  /** 0 = might class (helmet, lance), 1 = magic class (pointed hat, staff). */
  magic: number;
}

export interface MonsterParams extends CreatureParams {
  /** Creature id (VCMI numbering, 0–144); −1 = unknown (random monster), the look is picked from the seed. */
  creature: number;
}

const meta = (p: CreatureParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });

/** Collects geometry per material so each material ends up as one merged part. */
class Parts {
  private by = new Map<MaterialKey, BufferGeometry[]>();
  add(m: MaterialKey, g: BufferGeometry): void {
    let l = this.by.get(m);
    if (!l) this.by.set(m, (l = []));
    l.push(g);
  }
  list(): Part[] {
    return [...this.by].map(([m, gs]) => [merge(gs), m]);
  }
}

function ell(c: V3, r: V3, high: boolean): BufferGeometry {
  return new SphereGeometry(1, high ? 12 : 6, high ? 8 : 4).scale(r[0], r[1], r[2]).translate(c[0], c[1], c[2]);
}

function limb(a: V3, b: V3, r0: number, r1: number, high: boolean): BufferGeometry {
  return tube(a, b, r0, r1, high ? 6 : 4);
}

function block(c: V3, s: V3): BufferGeometry {
  return new BoxGeometry(s[0], s[1], s[2]).translate(c[0], c[1], c[2]);
}

/** Flat wing (both faces): a fan from the shoulder `root` spreading to side `s` (±1). */
function wing(root: V3, span: number, s: number, rise: number): BufferGeometry {
  const [x, y, z] = root;
  const tip: V3 = [x + s * span, y + rise, z - span * 0.25];
  const mid: V3 = [x + s * span * 0.75, y + rise * 0.3, z - span * 0.55];
  const back: V3 = [x + s * span * 0.35, y - rise * 0.1, z - span * 0.6];
  const tail: V3 = [x, y - span * 0.1, z - span * 0.35];
  const tri = [root, tip, mid, root, mid, back, root, back, tail];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
}

interface FigureOpts {
  /** Ground under the feet (seated riders: the saddle height). */
  base: number;
  /** Standing height of the figure. */
  H: number;
  x?: number;
  z?: number;
  body: MaterialKey;
  skin: MaterialKey;
  seated?: boolean;
  weapon?: 'spear' | 'sword' | 'staff' | 'bow' | 'club' | 'none';
  shield?: MaterialKey;
  helmet?: 'helm' | 'hat' | 'horns' | 'none';
  cape?: MaterialKey;
  wings?: MaterialKey;
  bulk?: number;
}

/** Stylised standing (or riding) figure facing +Z. */
function figure(o: FigureOpts, rng: Rng, high: boolean, out: Parts): void {
  const H = o.H, x0 = o.x ?? 0, z0 = o.z ?? 0, b = o.bulk ?? 1;
  const j = () => rng.range(0.92, 1.08);
  const hipY = o.base + (o.seated ? 0.02 : 0.47 * H);
  const hw = 0.075 * H * b;
  // legs: straight down, or astride a mount
  for (const s of [-1, 1]) {
    if (o.seated) {
      const knee: V3 = [x0 + s * 0.17 * H * b, hipY - 0.06 * H, z0 + 0.1 * H];
      out.add(o.body, limb([x0 + s * hw, hipY, z0], knee, 0.05 * H, 0.045 * H, high));
      out.add(o.body, limb(knee, [x0 + s * 0.18 * H * b, hipY - 0.32 * H, z0 + 0.05 * H], 0.045 * H, 0.04 * H, high));
    } else {
      out.add(o.body, limb([x0 + s * hw, hipY, z0], [x0 + s * hw * 1.15, 0.02, z0 + 0.01 * H], 0.055 * H * b, 0.042 * H * b, high));
      out.add(o.body, ell([x0 + s * hw * 1.15, 0.03, z0 + 0.03 * H], [0.045 * H, 0.03 * H, 0.07 * H], high));
    }
  }
  // torso, head
  const chestY = hipY + 0.17 * H;
  out.add(o.body, ell([x0, chestY, z0], [0.13 * H * b * j(), 0.19 * H * j(), 0.085 * H * b], high));
  const headY = hipY + 0.42 * H;
  out.add(o.skin, ell([x0, headY, z0 + 0.01 * H], [0.07 * H * j(), 0.08 * H, 0.07 * H], high));
  // arms: right hand forward with the weapon, left hand by the side (shield)
  const shY = hipY + 0.3 * H;
  const handR: V3 = [x0 + 0.19 * H * b, hipY + 0.08 * H, z0 + 0.1 * H];
  const handL: V3 = [x0 - 0.2 * H * b, hipY + 0.06 * H, z0 + 0.04 * H];
  out.add(o.body, limb([x0 + 0.14 * H * b, shY, z0], handR, 0.04 * H * b, 0.033 * H * b, high));
  out.add(o.body, limb([x0 - 0.14 * H * b, shY, z0], handL, 0.04 * H * b, 0.033 * H * b, high));
  out.add(o.skin, ell(handR, [0.03 * H, 0.03 * H, 0.03 * H], false));
  out.add(o.skin, ell(handL, [0.03 * H, 0.03 * H, 0.03 * H], false));
  const [hx, hy, hz] = handR;
  switch (o.weapon ?? 'none') {
    case 'spear':
      out.add('wood', limb([hx, hy - 0.35 * H, hz - 0.04 * H], [hx, hy + 0.6 * H, hz + 0.08 * H], 0.012 * H, 0.012 * H, high));
      out.add('metal', new ConeGeometry(0.025 * H, 0.1 * H, high ? 6 : 4).translate(hx, hy + 0.65 * H, hz + 0.085 * H));
      break;
    case 'sword':
      out.add('metal', limb([hx, hy, hz], [hx + 0.02 * H, hy + 0.38 * H, hz + 0.08 * H], 0.016 * H, 0.008 * H, high));
      out.add('gold', block([hx, hy + 0.02 * H, hz], [0.1 * H, 0.015 * H, 0.02 * H]));
      break;
    case 'staff':
      out.add('wood', limb([hx, 0.02 + (o.seated ? hipY - 0.3 * H : 0), hz], [hx, hy + 0.35 * H, hz], 0.014 * H, 0.012 * H, high));
      out.add('crystal', ell([hx, hy + 0.38 * H, hz], [0.035 * H, 0.045 * H, 0.035 * H], false));
      break;
    case 'bow':
      out.add('wood', limb([handL[0], handL[1] - 0.22 * H, handL[2] + 0.04 * H], [handL[0], handL[1] + 0.22 * H, handL[2] + 0.04 * H], 0.012 * H, 0.012 * H, high));
      break;
    case 'club':
      out.add('wood', limb([hx, hy, hz], [hx + 0.03 * H, hy + 0.3 * H, hz + 0.12 * H], 0.02 * H, 0.05 * H, high));
      break;
  }
  if (o.shield) {
    out.add(o.shield, new CylinderGeometry(0.11 * H, 0.11 * H, 0.02 * H, high ? 12 : 6).rotateZ(Math.PI / 2).translate(handL[0] - 0.03 * H, handL[1] + 0.05 * H, handL[2]));
  }
  switch (o.helmet ?? 'none') {
    case 'helm':
      out.add('metal', new SphereGeometry(0.078 * H, high ? 10 : 6, high ? 5 : 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(x0, headY + 0.01 * H, z0 + 0.01 * H));
      out.add('metal', new ConeGeometry(0.012 * H, 0.06 * H, 4).translate(x0, headY + 0.11 * H, z0));
      break;
    case 'hat':
      out.add('cloth', new ConeGeometry(0.09 * H, 0.22 * H, high ? 10 : 5).translate(x0, headY + 0.15 * H, z0));
      out.add('cloth', new CylinderGeometry(0.13 * H, 0.13 * H, 0.012 * H, high ? 12 : 6).translate(x0, headY + 0.05 * H, z0));
      break;
    case 'horns':
      for (const s of [-1, 1]) out.add('bone', limb([x0 + s * 0.05 * H, headY + 0.05 * H, z0], [x0 + s * 0.1 * H, headY + 0.16 * H, z0 - 0.03 * H], 0.02 * H, 0.004 * H, high));
      break;
  }
  if (o.cape) {
    // a slab hanging from the shoulders down the back
    const top = shY + 0.02 * H, bottom = o.seated ? hipY - 0.12 * H : 0.2 * H;
    const g = new BoxGeometry(0.26 * H * b, top - bottom, 0.015 * H).translate(x0, (top + bottom) / 2, z0 - 0.1 * H * b);
    out.add(o.cape, g);
  }
  if (o.wings) {
    for (const s of [-1, 1]) out.add(o.wings, wing([x0 + s * 0.06 * H, shY, z0 - 0.08 * H], 0.42 * H, s, 0.25 * H));
  }
}

interface BeastOpts {
  /** Body length (along z) and the height of the back. */
  L: number;
  back: number;
  body: MaterialKey;
  head?: MaterialKey;
  neck?: number;
  wings?: MaterialKey;
  horn?: boolean;
  heads?: number;
  tail?: number;
  mane?: MaterialKey;
  saddle?: MaterialKey;
  bulk?: number;
}

/** Four-legged beast facing +Z; returns the saddle point (top of the back). */
function beast(o: BeastOpts, rng: Rng, high: boolean, out: Parts): V3 {
  const L = o.L, b = o.bulk ?? 1;
  const r = 0.21 * L * b * rng.range(0.92, 1.08);
  const bodyY = o.back - r;
  const legTop = bodyY - r * 0.3;
  out.add(o.body, ell([0, bodyY, 0], [r * 0.95, r, 0.42 * L], high));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * r * 0.55, z = sz * 0.28 * L;
    out.add(o.body, limb([x, legTop, z], [x, 0.0, z + 0.02 * L], 0.085 * L * b, 0.055 * L * b, high));
    out.add(o.head ?? o.body, ell([x, 0.025 * L, z + 0.03 * L], [0.05 * L * b, 0.03 * L, 0.06 * L * b], false));
  }
  // neck(s) and head(s)
  const n = o.heads ?? 1;
  const neck = o.neck ?? 0.35;
  for (let i = 0; i < n; i++) {
    const spread = n > 1 ? (i / (n - 1) - 0.5) * 1.1 * L : 0;
    const base: V3 = [spread * 0.25, bodyY + r * 0.3, 0.3 * L];
    const rise = neck * L * rng.range(0.85, 1) * (n > 1 ? 1 - Math.abs(spread) / L : 1);
    const top: V3 = [spread, bodyY + r * 0.3 + rise, 0.3 * L + neck * L * (n > 1 ? 0.4 : 0.85)];
    out.add(o.body, limb(base, top, 0.12 * L * b, 0.07 * L * b, high));
    out.add(o.body, ell(base, [0.12 * L * b, 0.12 * L * b, 0.12 * L * b], false)); // shoulder joint
    out.add(o.head ?? o.body, ell([top[0], top[1] - 0.01 * L, top[2] + 0.09 * L], [0.06 * L * b, 0.075 * L, 0.15 * L], high));
    if (o.horn) out.add('bone', new ConeGeometry(0.018 * L, 0.18 * L, 5).rotateX(Math.PI / 3).translate(top[0], top[1] + 0.12 * L, top[2] + 0.12 * L));
    if (o.mane) out.add(o.mane, limb([base[0], base[1] + r * 0.4, base[2] - 0.04 * L], [top[0], top[1] + 0.06 * L, top[2] - 0.03 * L], 0.03 * L, 0.03 * L, high));
  }
  if ((o.tail ?? 0.3) > 0) {
    const t = o.tail ?? 0.3;
    out.add(o.mane ?? o.body, limb([0, bodyY + r * 0.3, -0.4 * L], [0, bodyY - r * 0.6, -0.4 * L - t * L], 0.035 * L * b, 0.01 * L, high));
  }
  if (o.wings) for (const s of [-1, 1]) out.add(o.wings, wing([s * r * 0.6, bodyY + r * 0.8, 0.12 * L], 0.75 * L, s, 0.4 * L));
  if (o.saddle) out.add(o.saddle, block([0, bodyY + r * 0.9, -0.02 * L], [r * 2.05, r * 0.25, 0.28 * L]));
  return [0, bodyY + r, -0.02 * L];
}

// ---------- hero ----------

export const hero: ModelGenerator<HeroParams> = {
  id: 'creature.hero',
  category: 'creature',
  defaults: { w: 1, h: 1, height: 1.5, magic: 0 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const out = new Parts();
    const coat = rng.pick(['hide', 'hide-dark', 'hide-light'] as const);
    const mane: MaterialKey = coat === 'hide-light' ? 'hide' : 'hide-dark';
    const seat = beast({ L: 0.9, back: 0.62, body: coat, mane, neck: 0.42, tail: 0.35, saddle: 'flag' }, rng.fork('horse'), high, out);
    const magic = p.magic === 1;
    figure(
      {
        base: seat[1],
        z: seat[2],
        H: 0.95,
        body: magic ? 'cloth' : 'metal',
        skin: 'skin',
        seated: true,
        weapon: magic ? 'staff' : 'spear',
        shield: magic ? undefined : 'wood',
        helmet: magic ? 'hat' : 'helm',
        cape: 'flag',
      },
      rng.fork('rider'),
      high,
      out,
    );
    // banner on a pole behind the saddle
    const px = -0.16, pz = -0.3, top = p.height - 0.02;
    out.add('wood', limb([px, seat[1] - 0.1, pz], [px, top, pz], 0.012, 0.01, high));
    const fl = new BufferGeometry();
    const q: V3[] = [[px, top, pz], [px, top - 0.2, pz], [px, top - 0.2, pz - 0.28], [px, top, pz], [px, top - 0.2, pz - 0.28], [px, top - 0.05, pz - 0.3]];
    fl.setAttribute('position', new Float32BufferAttribute(q.flat(), 3));
    fl.computeVertexNormals();
    out.add('flag', fl);
    return fitToFootprint(parts(out.list()), p.w, p.h, p.height);
  },
};

// ---------- monsters ----------

type Shape = 'biped' | 'beast' | 'rider' | 'blob';
interface Look {
  shape: Shape;
  body: MaterialKey;
  skin: MaterialKey;
  wings?: MaterialKey;
  weapon?: FigureOpts['weapon'];
  shield?: MaterialKey;
  helmet?: FigureOpts['helmet'];
  size: number;
  horn?: boolean;
  heads?: number;
  bulk?: number;
  mount?: MaterialKey;
}

const set = (...ids: number[]) => new Set(ids);
// HotA ids (T87, from the DEF names on HotA maps): Cove 151 sea dog, 153 nymph, 154 oceanid, 155–156 sailors, 157–158 pirates,
// 159–160 ayssids, 161–162 sea witches, 163–164 nixes, 165 sea serpent, 166 haspid; neutral 167 satyr, 168 fangarm,
// 169 leprechaun, 170 steel golem; Factory 171 halfling grenadier, 172–173 mechanics, 174–175 armadillos, 176–177 automatons,
// 178–179 sandworms, 180–181 gunslingers, 182–183 couatls, 184–185 dreadnought; Bulwark 186–187 kobolds, 188–189 rams,
// 190–191 elves, 192–193 yetis, 194–195 shamans, 196–197 mammoths, 198–199 jotunns
const BEASTS = set(4, 5, 20, 21, 24, 25, 26, 27, 46, 47, 68, 69, 80, 81, 82, 83, 92, 93, 96, 97, 102, 103, 106, 107, 108, 109, 110, 111, 130, 131, 132, 133, 134, 135, 140,
  159, 160, 165, 166, 168, 174, 175, 182, 183, 188, 189, 196, 197);
const RIDERS = set(10, 11, 14, 15, 66, 67, 86, 87, 142);
const WINGED = set(4, 5, 12, 13, 20, 21, 26, 27, 30, 31, 54, 55, 68, 69, 72, 73, 80, 81, 82, 83, 92, 93, 104, 105, 108, 109, 118, 119, 130, 131, 132, 133, 134, 135,
  159, 160, 166, 182, 183);
const BLOBS = set(74, 75, 112, 113, 114, 115, 120, 121, 123, 125, 127, 129, 178, 179);
const BIG = set(26, 27, 40, 41, 68, 69, 82, 83, 96, 97, 110, 111, 132, 133, 135, 144, 94, 95, 90, 91, 165, 166, 178, 179, 184, 185, 196, 197, 198, 199);
const SMALL = set(28, 29, 42, 43, 70, 71, 84, 85, 118, 119, 138, 104, 105, 153, 169, 171, 186, 187);

/** Faction (town) of a creature id: 0 castle … 7 fortress, 8 conflux, HotA 9 cove, 10 factory, 11 bulwark, 12 neutral. */
function faction(id: number): number {
  const f = creatureFaction(id);
  return f < 0 ? 12 : f;
}

// HotA (T87): cove sailors in cloth with sea-scaled creatures, factory in metal, bulwark in furs
const FACTION_BODY: MaterialKey[] = ['metal', 'hide', 'stone', 'lava-rock', 'bone', 'hide-dark', 'hide', 'scales', 'crystal', 'cloth', 'metal', 'hide-light', 'hide'];
const FACTION_SKIN: MaterialKey[] = ['skin', 'skin', 'skin', 'cloth', 'bone', 'hide-dark', 'scales', 'scales', 'crystal', 'skin', 'skin', 'skin', 'skin'];

/** How a creature looks: shape and materials from its id (VCMI numbering). */
export function creatureLook(id: number): Look {
  const f = faction(id);
  const shape: Shape = BEASTS.has(id) ? 'beast' : RIDERS.has(id) ? 'rider' : BLOBS.has(id) ? 'blob' : 'biped';
  let body = FACTION_BODY[f];
  let skin = FACTION_SKIN[f];
  // a few well-known looks
  if (id === 27 || id === 116) body = 'gold';
  if (id === 82 || id === 46 || id === 47) body = 'cloth';
  if (id === 22 || id === 23) (body = 'bark'), (skin = 'leaves');
  if (id === 133) body = 'crystal';
  if ([153, 154, 159, 160, 163, 164, 165, 166].includes(id)) (body = 'scales'), (skin = 'scales'); // sea creatures of the cove
  if (id === 170 || id === 176 || id === 177 || id === 184 || id === 185) body = 'metal'; // golems, automatons, dreadnought
  if (id === 178 || id === 179 || id === 174 || id === 175) body = 'hide-light'; // sand-coloured worms and armadillos
  if (id === 192 || id === 193 || id === 196 || id === 197) (body = 'hide-light'), (skin = 'hide-light'); // white fur
  if (id === 26 || id === 108 || id === 109) body = 'scales';
  if (shape === 'beast' && body === 'metal') body = 'hide-light';
  if (id === 24 || id === 25 || id === 20 || id === 21) body = 'hide-light';
  const feathered = [4, 5, 12, 13, 20, 21, 72, 73, 92, 93, 118, 119, 130, 131].includes(id);
  const wings: MaterialKey | undefined = WINGED.has(id) ? (feathered ? 'feathers' : 'membrane') : undefined;
  const weapons: FigureOpts['weapon'][] = ['spear', 'sword', 'bow', 'club', 'staff'];
  const weapon = [2, 3, 18, 19, 137, 190, 191, 180, 181].includes(id) ? 'bow' : [34, 35, 64, 65, 136, 8, 9, 161, 162, 194, 195, 172, 173].includes(id) ? 'staff' : f === 6 || id === 144 || (id >= 192 && id <= 199 && id !== 194 && id !== 195) ? 'club' : f === 9 ? 'sword' : weapons[id % 2];
  return {
    shape,
    body,
    skin,
    wings,
    weapon,
    shield: f === 0 && shape === 'biped' && id < 8 ? 'metal' : undefined,
    helmet: f === 0 || id === 66 || id === 67 ? 'helm' : f === 3 ? 'horns' : 'none',
    size: BIG.has(id) ? 1.25 : SMALL.has(id) ? 0.7 : 1,
    horn: id === 24 || id === 25,
    heads: id === 110 || id === 111 ? 5 : undefined,
    bulk: [96, 97, 40, 41, 144, 90, 91, 196, 197, 198, 199, 184, 185].includes(id) ? 1.35 : undefined,
    mount: id === 86 || id === 87 ? 'hide-light' : id === 66 || id === 67 ? 'hide-dark' : 'hide',
  };
}

const RANDOM_IDS = [0, 6, 14, 16, 24, 26, 32, 40, 46, 56, 66, 78, 86, 88, 96, 100, 108, 110, 112, 140, 144];

export const monster: ModelGenerator<MonsterParams> = {
  id: 'creature.monster',
  category: 'creature',
  defaults: { w: 1, h: 1, height: 1.2, creature: -1 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const out = new Parts();
    const id = p.creature >= 0 && p.creature <= 199 && (p.creature <= 144 || p.creature >= 151) ? p.creature : rng.pick(RANDOM_IDS);
    const look = creatureLook(id);
    const H = p.height * Math.min(1, look.size);
    switch (look.shape) {
      case 'beast': {
        const L = 0.9 * Math.min(1.1, look.size);
        beast(
          { L, back: H * 0.42, body: look.body, head: look.skin === 'scales' ? 'scales' : look.body, wings: look.wings, horn: look.horn, heads: look.heads, bulk: look.bulk, neck: look.heads ? 0.45 : 0.3, tail: look.wings && look.size > 1 ? 0.6 : 0.35 },
          rng.fork('beast'),
          high,
          out,
        );
        break;
      }
      case 'rider': {
        const centaur = id === 14 || id === 15;
        const seat = beast({ L: id === 86 || id === 87 ? 0.7 : 0.9, back: H * 0.48, body: look.mount ?? 'hide', neck: centaur ? 0 : 0.38, tail: 0.3 }, rng.fork('mount'), high, out);
        figure({ base: seat[1], z: centaur ? 0.3 : seat[2], H: H * 0.75, body: look.body, skin: look.skin, seated: !centaur, weapon: look.weapon, helmet: look.helmet, shield: look.shield }, rng.fork('rider'), high, out);
        break;
      }
      case 'blob': {
        // elementals and beholders: a floating lumpy core with orbiting bits
        const core = ell([0, H * 0.55, 0], [H * 0.28, H * 0.3, H * 0.28], high);
        out.add(look.body, core);
        out.add('shadow', ell([0, H * 0.6, H * 0.26], [H * 0.09, H * 0.09, H * 0.04], false));
        const n = high ? 6 : 3;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rng.range(0, 0.5);
          out.add(look.body, ell([Math.sin(a) * H * 0.34, H * rng.range(0.3, 0.85), Math.cos(a) * H * 0.34], [H * 0.06, H * 0.06, H * 0.06], false));
        }
        break;
      }
      default:
        figure({ base: 0, H, body: look.body, skin: look.skin, weapon: look.weapon, shield: look.shield, helmet: look.helmet, wings: look.wings, bulk: look.bulk }, rng.fork('fig'), high, out);
    }
    return fitToFootprint(parts(out.list()), p.w, p.h, p.height);
  },
};

export const generators = [hero, monster];
