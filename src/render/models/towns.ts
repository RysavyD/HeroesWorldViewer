/**
 * Towns by faction (T63, HotA T88): the 8 SoD factions, conflux and the HotA cove, factory and bulwark, each with its own architecture and materials, walls and towers by the
 * fortification level (village / fort / citadel / castle), the capitol as the dominant and a mage guild tower with one
 * drum per level. An original composition from simple shapes, not a copy of the game sprites (CLAUDE.md).
 *
 * Params come from the map or the save (`MapObject.town`, catalog `townParam`): `kind` faction 0–11 (−1 = random town,
 * picked by the seed), `fort` 0–3, `capitol` 0/1, `guild` 0–5. Like the other buildings the town faces south (+Z) and
 * keeps the passage at the gate (`gate` = local x of the entrance): a hero standing in the gate looks out of the town.
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, OctahedronGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { box, gableRoof, opening, PASSAGE, type Rect } from './buildings.ts';
import { flag } from './flag.ts';
import { fitToFootprint, lump, merge, parts, tube } from './geom.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator } from './types.ts';

export interface TownParams {
  w: number;
  h: number;
  height: number;
  gate: number;
  /** Faction: 0 castle, 1 rampart, 2 tower, 3 inferno, 4 necropolis, 5 dungeon, 6 stronghold, 7 fortress, 8 conflux,
   * HotA 9 cove, 10 factory, 11 bulwark (T88); −1 random. */
  kind: number;
  /** 0 village (no walls), 1 fort, 2 citadel, 3 castle. */
  fort: number;
  capitol: number;
  /** Mage guild level 0–5. */
  guild: number;
}

export const FACTIONS = ['hrad', 'bašta', 'věž', 'peklo', 'nekropole', 'kobka', 'pevnost', 'tvrz', 'soutok', 'přístav', 'továrna', 'bulwark'] as const;

type RoofKind = 'cone' | 'dome' | 'spike' | 'pyramid' | 'crystal' | 'tent';
type BodyKind = 'round' | 'square' | 'timber';

interface Style {
  wall: MaterialKey;
  /** Merlons, finials and other trim. */
  trim: MaterialKey;
  body: BodyKind;
  roof: RoofKind;
  roofMat: MaterialKey;
  houseWall: MaterialKey;
  houseRoof: MaterialKey;
  palisade: boolean;
  /** Round huts with tent roofs instead of gabled houses. */
  huts: boolean;
  /** Tower height factor (slender towers of the Tower faction). */
  tall: number;
}

const STYLES: Style[] = [
  // castle: grey stone, slate-blue cone roofs, plastered houses
  { wall: 'stone', trim: 'stone', body: 'round', roof: 'cone', roofMat: 'roof-slate', houseWall: 'plaster', houseRoof: 'roof-slate', palisade: false, huts: false, tall: 1 },
  // rampart: warm sandstone blocks, green roofs, timber houses, trees in the yard
  { wall: 'ashlar-warm', trim: 'ashlar-warm', body: 'round', roof: 'cone', roofMat: 'roof-green', houseWall: 'wood', houseRoof: 'roof-green', palisade: false, huts: false, tall: 1 },
  // tower: white marble, slender towers with golden domes
  { wall: 'marble', trim: 'marble', body: 'round', roof: 'dome', roofMat: 'gold', houseWall: 'marble', houseRoof: 'roof-slate', palisade: false, huts: false, tall: 1.25 },
  // inferno: dark red blocks, square towers with black pyramid spikes, lava in the yard
  { wall: 'ashlar-red', trim: 'lava-rock', body: 'square', roof: 'pyramid', roofMat: 'stone-dark', houseWall: 'ashlar-red', houseRoof: 'stone-dark', palisade: false, huts: false, tall: 1 },
  // necropolis: dark stone, needle spires, bone trim
  { wall: 'stone-dark', trim: 'bone', body: 'round', roof: 'spike', roofMat: 'roof-dark', houseWall: 'stone-dark', houseRoof: 'roof-dark', palisade: false, huts: false, tall: 1.1 },
  // dungeon: violet blocks, square towers crowned with crystals
  { wall: 'ashlar-dark', trim: 'ashlar-dark', body: 'square', roof: 'crystal', roofMat: 'crystal', houseWall: 'ashlar-dark', houseRoof: 'stone-dark', palisade: false, huts: false, tall: 1 },
  // stronghold: log palisade on an earth bank, timber watch towers, mud huts with hide roofs
  { wall: 'wood', trim: 'mud', body: 'timber', roof: 'tent', roofMat: 'hide', houseWall: 'mud', houseRoof: 'hide', palisade: true, huts: true, tall: 0.95 },
  // fortress: palisade in the swamp, timber towers with thatch, a pond
  { wall: 'wood', trim: 'moss', body: 'timber', roof: 'cone', roofMat: 'roof-thatch', houseWall: 'wood', houseRoof: 'roof-thatch', palisade: true, huts: false, tall: 1 },
  // conflux (T88): white marble, slender towers crowned with blue crystals, a floating orb as the capitol
  { wall: 'marble', trim: 'crystal', body: 'round', roof: 'crystal', roofMat: 'gem-blue', houseWall: 'marble', houseRoof: 'roof-slate', palisade: false, huts: false, tall: 1.2 },
  // cove: a harbour town of sandstone and timber with red tile roofs, a lighthouse as the capitol
  { wall: 'sand-stone', trim: 'sand-stone', body: 'round', roof: 'cone', roofMat: 'roof-tiles', houseWall: 'plaster', houseRoof: 'roof-tiles', palisade: false, huts: false, tall: 1 },
  // factory: rusty iron and brick, square towers with iron pyramid roofs, chimneys and a gear on the capitol
  { wall: 'stone-rust', trim: 'metal', body: 'square', roof: 'pyramid', roofMat: 'metal', houseWall: 'stone-rust', houseRoof: 'metal', palisade: false, huts: false, tall: 1.05 },
  // bulwark: rough grey stone in the north, snowy trim, timber longhouses with moss roofs
  { wall: 'stone', trim: 'snow', body: 'square', roof: 'cone', roofMat: 'roof-dark', houseWall: 'wood', houseRoof: 'moss', palisade: false, huts: false, tall: 0.95 },
];

class Builder {
  private bag = new Map<MaterialKey, BufferGeometry[]>();
  readonly seg: number;
  readonly high: boolean;
  /** Highest roof top of ordinary towers: the capitol stays the dominant. */
  cap = Infinity;
  constructor(high: boolean) {
    this.high = high;
    this.seg = high ? 12 : 6;
  }
  add(m: MaterialKey, g: BufferGeometry): void {
    let list = this.bag.get(m);
    if (!list) this.bag.set(m, (list = []));
    list.push(g);
  }
  parts(): [BufferGeometry, MaterialKey][] {
    return [...this.bag].map(([m, gs]) => [merge(gs), m]);
  }
}

/** Roof on top of a tower of radius r whose top is at y; returns the roof's top. */
function roof(b: Builder, kind: RoofKind, mat: MaterialKey, x: number, z: number, r: number, y: number, square: boolean): number {
  const seg = square ? 4 : b.seg;
  const rot = square ? Math.PI / 4 : 0;
  const rr = square ? r * Math.SQRT2 : r; // a 4-sided cone circumscribes the square body
  switch (kind) {
    case 'cone':
      b.add(mat, new ConeGeometry(rr * 1.22, r * 2.3, seg).rotateY(rot).translate(x, y + r * 1.15, z));
      return y + r * 2.3;
    case 'spike':
      b.add(mat, new ConeGeometry(rr * 1.05, r * 3.6, seg).rotateY(rot).translate(x, y + r * 1.8, z));
      return y + r * 3.6;
    case 'pyramid':
      b.add(mat, new ConeGeometry(rr * 1.15, r * 2.6, 4).rotateY(Math.PI / 4).translate(x, y + r * 1.3, z));
      return y + r * 2.6;
    case 'tent':
      b.add(mat, new ConeGeometry(rr * 1.3, r * 1.5, seg).rotateY(rot).translate(x, y + r * 0.75, z));
      b.add('wood', tube([x, y + r * 1.2, z], [x, y + r * 1.9, z], r * 0.06, r * 0.05, 3));
      return y + r * 1.9;
    case 'dome': {
      b.add(mat, new SphereGeometry(r * 1.02, seg, Math.max(3, seg / 3), 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y, z));
      b.add('gold', tube([x, y + r * 0.9, z], [x, y + r * 1.7, z], r * 0.08, r * 0.02, 4));
      return y + r * 1.7;
    }
    case 'crystal': {
      b.add('stone-dark', box(x - r * 1.05, x + r * 1.05, y, y + r * 0.15, z - r * 1.05, z + r * 1.05));
      b.add(mat, new OctahedronGeometry(r * 0.6, 0).scale(1, 2, 1).translate(x, y + r * 1.35, z));
      return y + r * 2.55;
    }
  }
}

const ROOF_RISE: Record<RoofKind, number> = { cone: 2.3, spike: 3.6, pyramid: 2.6, tent: 1.9, dome: 1.7, crystal: 2.55 };

/** Tower body of the style at (x, z), radius r, height h (top of the body), with its roof. Returns the top. */
function tower(b: Builder, s: Style, x: number, z: number, r: number, h: number, kind: RoofKind = s.roof, mat: MaterialKey = s.roofMat): number {
  h = Math.min(h, b.cap - ROOF_RISE[kind] * r);
  if (s.body === 'round') {
    b.add(s.wall, new CylinderGeometry(r, r * 1.06, h, b.seg).translate(x, h / 2, z));
  } else if (s.body === 'square') {
    b.add(s.wall, box(x - r, x + r, 0, h, z - r, z + r));
    if (b.high) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(s.trim, box(x + dx * r - 0.035, x + dx * r + 0.035, h - 0.12, h + 0.06, z + dz * r - 0.035, z + dz * r + 0.035));
  } else {
    // timber watch tower: four posts, a cabin on top
    const cab = Math.min(0.32, h * 0.3);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add('wood', tube([x + dx * r * 0.8, 0, z + dz * r * 0.8], [x + dx * r * 0.75, h - cab, z + dz * r * 0.75], 0.035, 0.03, b.high ? 5 : 3));
    if (b.high) b.add('wood', tube([x - r * 0.8, (h - cab) * 0.45, z + r * 0.8], [x + r * 0.8, (h - cab) * 0.6, z + r * 0.8], 0.02, 0.02, 3));
    b.add('wood', box(x - r, x + r, h - cab, h, z - r, z + r));
  }
  return roof(b, kind, mat, x, z, r, h, s.body !== 'round');
}

/** A wall segment from a to b (axis aligned), height h, thickness t. */
function wall(b: Builder, s: Style, ax: number, az: number, bx: number, bz: number, h: number, t: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.05) return;
  const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
  if (s.palisade) {
    // earth bank and sharpened logs
    b.add('mud', alongX ? box(x0, x1, 0, 0.1, az - t * 0.7, az + t * 0.7) : box(ax - t * 0.7, ax + t * 0.7, 0, 0.1, z0, z1));
    if (!b.high) {
      b.add('wood', alongX ? box(x0, x1, 0, h, az - 0.05, az + 0.05) : box(ax - 0.05, ax + 0.05, 0, h, z0, z1));
      return;
    }
    const n = Math.max(1, Math.round(len / 0.1));
    const logs: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
      const lh = h * (0.92 + 0.08 * Math.sin(i * 2.3));
      logs.push(new CylinderGeometry(0.05, 0.055, lh, 5).translate(x, lh / 2, z));
      logs.push(new ConeGeometry(0.05, 0.1, 5).translate(x, lh + 0.05, z));
    }
    b.add('wood', merge(logs));
    return;
  }
  b.add(s.wall, alongX ? box(x0, x1, 0, h, az - t / 2, az + t / 2) : box(ax - t / 2, ax + t / 2, 0, h, z0, z1));
  if (!b.high) return;
  // merlons (bone spikes in the necropolis)
  const n = Math.max(1, Math.floor(len / 0.22));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
    if (s.trim === 'bone') b.add('bone', new ConeGeometry(0.035, 0.16, 4).translate(x, h + 0.08, z));
    else b.add(s.trim, alongX ? box(x - 0.06, x + 0.06, h, h + 0.1, z - t / 2, z + t / 2) : box(x - t / 2, x + t / 2, h, h + 0.1, z - 0.06, z + 0.06));
  }
}

/** A house (gabled) or a round hut on a rect, door and windows facing south. */
function dwelling(b: Builder, s: Style, r: Rect, wallH: number, rng: Rng, dark: BufferGeometry[]): void {
  const w = r.x1 - r.x0, d = r.z1 - r.z0;
  if (w < 0.25 || d < 0.25) return;
  if (s.huts) {
    // a row of round huts along the rect
    const n = Math.max(1, Math.floor(w / Math.max(0.4, d)));
    const R = Math.min(w / n, d) * 0.42;
    for (let i = 0; i < n; i++) {
      const x = r.x0 + (i + 0.5) * (w / n), z = (r.z0 + r.z1) / 2;
      const hh = wallH * rng.range(0.55, 0.75);
      b.add(s.houseWall, new CylinderGeometry(R, R * 1.05, hh, b.seg).translate(x, hh / 2, z));
      b.add(s.houseRoof, new ConeGeometry(R * 1.2, R * 1.3, b.seg).translate(x, hh + R * 0.65, z));
      dark.push(opening(x - R * 0.3, x + R * 0.3, 0, hh * 0.7, z + R + 0.004));
    }
    return;
  }
  const raised = s.palisade ? 0.12 : 0; // swamp houses stand on stilts
  if (raised) for (const [x, z] of [[r.x0 + 0.04, r.z0 + 0.04], [r.x1 - 0.04, r.z0 + 0.04], [r.x0 + 0.04, r.z1 - 0.04], [r.x1 - 0.04, r.z1 - 0.04]]) b.add('wood', box(x - 0.025, x + 0.025, 0, raised, z - 0.025, z + 0.025));
  b.add(s.houseWall, box(r.x0, r.x1, raised, raised + wallH, r.z0, r.z1));
  const rh = Math.min(w, d) * 0.55;
  b.add(s.houseRoof, gableRoof(r, raised + wallH, rh, 0.05));
  const cx = (r.x0 + r.x1) / 2 + rng.range(-0.15, 0.15) * w;
  if (w > 0.35) dark.push(opening(cx - 0.08, cx + 0.08, raised, raised + Math.min(0.38, wallH * 0.6), r.z1 + 0.003));
  if (wallH > 0.5 && w > 0.6) for (const wx of [r.x0 + w * 0.22, r.x1 - w * 0.22]) dark.push(opening(wx - 0.045, wx + 0.045, raised + wallH * 0.6, raised + wallH * 0.8, r.z1 + 0.003));
}

function tree(b: Builder, x: number, z: number, h: number, rng: Rng): void {
  b.add('bark', tube([x, 0, z], [x, h * 0.55, z], h * 0.05, h * 0.035, b.high ? 6 : 4));
  for (let i = 0; i < (b.high ? 3 : 1); i++) {
    b.add('leaves', lump(rng.fork(`t${i}`), b.high ? 1 : 0, [x + rng.range(-0.06, 0.06) * h, h * (0.62 + 0.1 * i), z + rng.range(-0.06, 0.06) * h], h * (0.3 - 0.05 * i), 0.85));
  }
}

/** The capitol: the town's dominant, its top at about `top`. Centre (x, z), half width `hw`. */
function capitol(b: Builder, faction: number, s: Style, x: number, z: number, hw: number, top: number, rng: Rng): number {
  const seg = b.seg;
  switch (faction) {
    case 0: {
      // square keep with four turrets and a slate spire
      const h = top * 0.66;
      b.add(s.wall, box(x - hw * 0.7, x + hw * 0.7, 0, h, z - hw * 0.7, z + hw * 0.7));
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower(b, s, x + dx * hw * 0.7, z + dz * hw * 0.7, hw * 0.2, h * 1.08);
      b.add(s.roofMat, new ConeGeometry(hw * 0.55, top - h - top * 0.06, 4).rotateY(Math.PI / 4).translate(x, h + (top - h - top * 0.06) / 2, z));
      b.add('gold', tube([x, top * 0.9, z], [x, top, z], 0.02, 0.008, 4));
      return h;
    }
    case 1: {
      // round tower with a green dome and a tall tree beside it
      const h = top * 0.62;
      b.add(s.wall, new CylinderGeometry(hw * 0.55, hw * 0.62, h, seg).translate(x, h / 2, z));
      b.add(s.roofMat, new SphereGeometry(hw * 0.58, seg, Math.max(3, seg / 3), 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.5, 1).translate(x, h, z));
      b.add('gold', tube([x, h + hw * 0.8, z], [x, top, z], 0.025, 0.008, 4));
      tree(b, x + hw * 0.95, z + hw * 0.2, top * 0.6, rng.fork('ct'));
      return h;
    }
    case 2: {
      // a slender marble spire on a wide drum, golden dome and needle
      const base = top * 0.28;
      b.add(s.wall, new CylinderGeometry(hw * 0.7, hw * 0.75, base, seg).translate(x, base / 2, z));
      const h = top * 0.8;
      b.add(s.wall, new CylinderGeometry(hw * 0.4, hw * 0.46, h - base, seg).translate(x, base + (h - base) / 2, z));
      b.add('gold', new SphereGeometry(hw * 0.55, seg, Math.max(3, seg / 2)).scale(1, 1.15, 1).translate(x, h, z));
      b.add('gold', tube([x, h + hw * 0.55, z], [x, top, z], 0.03, 0.005, 4));
      return base;
    }
    case 3: {
      // stepped pyramid with a spike and fire on top
      let y = 0;
      for (let i = 0; i < 3; i++) {
        const k = hw * (0.85 - i * 0.22), sh = top * 0.18;
        b.add(s.wall, box(x - k, x + k, y, y + sh, z - k, z + k));
        y += sh;
      }
      const sp = top * 0.9 - y;
      b.add('lava-rock', new ConeGeometry(hw * 0.3, sp, 4).rotateY(Math.PI / 4).translate(x, y + sp / 2, z));
      b.add('fire', new ConeGeometry(hw * 0.12, top - y - sp, 5).translate(x, y + sp + (top - y - sp) / 2, z));
      return y;
    }
    case 4: {
      // gothic cluster: a tall spire and four smaller needles
      const h = top * 0.58;
      b.add(s.wall, box(x - hw * 0.5, x + hw * 0.5, 0, h, z - hw * 0.5, z + hw * 0.5));
      b.add(s.roofMat, new ConeGeometry(hw * 0.55, top - h, 4).rotateY(Math.PI / 4).translate(x, h + (top - h) / 2, z));
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower(b, s, x + dx * hw * 0.62, z + dz * hw * 0.62, hw * 0.13, h * 0.8);
      return h;
    }
    case 5: {
      // ziggurat, obelisk and a great crystal
      let y = 0;
      for (let i = 0; i < 3; i++) {
        const k = hw * (0.85 - i * 0.2), sh = top * 0.13;
        b.add(s.wall, box(x - k, x + k, y, y + sh, z - k, z + k));
        y += sh;
      }
      const ob = top * 0.82 - y;
      b.add(s.wall, new CylinderGeometry(hw * 0.12, hw * 0.24, ob, 4).rotateY(Math.PI / 4).translate(x, y + ob / 2, z));
      const c = top - y - ob;
      b.add('crystal', new OctahedronGeometry(hw * 0.22, 0).scale(1, c / (hw * 0.44), 1).translate(x, y + ob + c / 2, z));
      return y;
    }
    case 6: {
      // great round hall under a hide dome, a totem pole
      const h = top * 0.32;
      b.add('mud', new CylinderGeometry(hw * 0.75, hw * 0.8, h, seg).translate(x, h / 2, z));
      b.add('hide', new SphereGeometry(hw * 0.8, seg, Math.max(3, seg / 3), 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1).translate(x, h, z));
      b.add('wood', tube([x + hw * 0.3, 0, z + hw * 0.85], [x + hw * 0.3, top * 0.92, z + hw * 0.85], 0.05, 0.04, b.high ? 6 : 4));
      b.add('bone', new SphereGeometry(0.07, b.high ? 8 : 4, b.high ? 6 : 3).translate(x + hw * 0.3, top * 0.95, z + hw * 0.85));
      return h;
    }
    case 8: {
      // conflux: a marble pedestal, a great floating crystal orb and four elemental gems around it
      const h = top * 0.45;
      b.add(s.wall, new CylinderGeometry(hw * 0.32, hw * 0.62, h, seg).translate(x, h / 2, z));
      b.add('gold', new CylinderGeometry(hw * 0.4, hw * 0.34, top * 0.04, seg).translate(x, h + top * 0.02, z));
      const R = Math.min(hw * 0.5, (top - h) * 0.3);
      b.add('crystal', new SphereGeometry(R, seg, Math.max(4, seg / 2)).translate(x, top - R, z));
      const gems: MaterialKey[] = ['gem-red', 'gem-blue', 'gem-green', 'gem-yellow'];
      gems.forEach((g, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const gy = h + (top - h) * (0.35 + 0.1 * (i % 2));
        b.add(g, new OctahedronGeometry(hw * 0.14, 0).scale(1, 1.6, 1).translate(x + Math.sin(a) * hw * 0.85, gy, z + Math.cos(a) * hw * 0.85));
      });
      return h;
    }
    case 9: {
      // cove: a lighthouse, white with red bands, a lantern with a fire and a mast with a sail beside it
      const h = top * 0.8;
      b.add('plaster', new CylinderGeometry(hw * 0.32, hw * 0.5, h, seg).translate(x, h / 2, z));
      for (const v of [0.3, 0.6]) b.add('roof-tiles', new CylinderGeometry(hw * (0.5 - 0.18 * v) + 0.01, hw * (0.5 - 0.18 * (v - 0.08)) + 0.01, h * 0.08, seg).translate(x, h * v, z));
      b.add('fire', new CylinderGeometry(hw * 0.22, hw * 0.22, top * 0.07, seg).translate(x, h + top * 0.035, z));
      b.add('roof-tiles', new ConeGeometry(hw * 0.36, top - h - top * 0.07, seg).translate(x, h + top * 0.07 + (top - h - top * 0.07) / 2, z));
      const mx = x - hw * 1.05, mh = top * 0.7;
      b.add('wood', tube([mx, 0, z], [mx, mh, z], 0.03, 0.02, b.high ? 5 : 3));
      b.add('wood', tube([mx - hw * 0.35, mh * 0.75, z], [mx + hw * 0.35, mh * 0.75, z], 0.015, 0.015, 3));
      b.add('sail', new BoxGeometry(hw * 0.65, mh * 0.4, 0.01).translate(mx, mh * 0.53, z + 0.03));
      return h;
    }
    case 10: {
      // factory: a brick works hall with an iron roof, two tall chimneys and a big gear on the front
      const h = top * 0.36;
      b.add(s.wall, box(x - hw * 0.8, x + hw * 0.8, 0, h, z - hw * 0.6, z + hw * 0.6));
      b.add('metal', gableRoof({ x0: x - hw * 0.8, x1: x + hw * 0.8, z0: z - hw * 0.6, z1: z + hw * 0.6 }, h, hw * 0.4, 0.04));
      for (const [dx, f] of [[-0.5, 1], [0.45, 0.85]]) {
        const ch = top * f;
        b.add('stone-rust', new CylinderGeometry(hw * 0.1, hw * 0.15, ch, b.high ? 8 : 5).translate(x + dx * hw, ch / 2, z - hw * 0.25));
        b.add('metal', new CylinderGeometry(hw * 0.13, hw * 0.13, top * 0.03, b.high ? 8 : 5).translate(x + dx * hw, ch, z - hw * 0.25));
      }
      const gr = hw * 0.32;
      b.add('wheel', new CylinderGeometry(gr, gr, 0.05, b.high ? 16 : 8).rotateX(Math.PI / 2).translate(x, h * 0.62, z + hw * 0.62));
      if (b.high) for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.add('metal', box(-0.03, 0.03, -0.03, 0.03, -0.03, 0.03).translate(x + Math.sin(a) * gr * 1.08, h * 0.62 + Math.cos(a) * gr * 1.08, z + hw * 0.62));
      }
      return h;
    }
    case 11: {
      // bulwark: a stone mead hall with a steep timber roof and carved horns, a snowy round watch tower behind
      const h = top * 0.38;
      b.add('stone', box(x - hw * 0.75, x + hw * 0.75, 0, h, z - hw * 0.55, z + hw * 0.55));
      const rh = top * 0.32;
      b.add('wood', gableRoof({ x0: x - hw * 0.75, x1: x + hw * 0.75, z0: z - hw * 0.55, z1: z + hw * 0.55 }, h, rh, 0.05));
      for (const sx of [-1, 1]) b.add('bone', new ConeGeometry(0.04, 0.22, 4).rotateZ(sx * 0.5).translate(x + sx * (hw * 0.75 + 0.03), h + rh + 0.06, z));
      const th = top * 0.72, tr = hw * 0.28;
      b.add('stone', new CylinderGeometry(tr, tr * 1.1, th, seg).translate(x + hw * 0.55, th / 2, z - hw * 0.5));
      b.add('snow', new ConeGeometry(tr * 1.25, top - th, seg).translate(x + hw * 0.55, th + (top - th) / 2, z - hw * 0.5));
      return h;
    }
    default: {
      // stone base, timber tower, steep thatch roof
      const base = top * 0.25;
      b.add('stone', box(x - hw * 0.6, x + hw * 0.6, 0, base, z - hw * 0.6, z + hw * 0.6));
      const h = top * 0.66;
      b.add('wood', box(x - hw * 0.42, x + hw * 0.42, base, h, z - hw * 0.42, z + hw * 0.42));
      b.add(s.roofMat, new ConeGeometry(hw * 0.75, top - h, 4).rotateY(Math.PI / 4).translate(x, h + (top - h) / 2, z));
      return base;
    }
  }
}

export const town: ModelGenerator<TownParams> = {
  id: 'building.town',
  category: 'town',
  defaults: { w: 5, h: 3, height: 3.4, gate: 0, kind: 0, fort: 1, capitol: 0, guild: 1 },
  meta: (p) => ({ footprint: { w: p.w, h: p.h }, height: p.height }),
  build(given, rng, ctx: ModelContext) {
    const p = { ...town.defaults, ...given };
    const faction = p.kind >= 0 && p.kind < STYLES.length ? Math.floor(p.kind) : rng.fork('faction').int(STYLES.length);
    const s = STYLES[faction];
    const fort = Math.max(0, Math.min(3, Math.round(p.fort)));
    const guild = Math.max(0, Math.min(5, Math.round(p.guild)));
    const H = p.height;
    const b = new Builder(ctx.detail === 'high');
    b.cap = H * 0.8;
    const dark: BufferGeometry[] = [];
    const flags: [BufferGeometry, MaterialKey][] = [];

    // the wall ring: inset so that tower roofs stay inside the footprint
    const m = 0.36;
    const X0 = -p.w / 2 + m, X1 = p.w / 2 - m, Z0 = -p.h / 2 + m, Z1 = p.h / 2 - m;
    const gx = p.gate;
    const gH = PASSAGE.half + 0.06;
    const t = 0.14 + 0.03 * fort;
    const wallH = H * [0, 0.25, 0.31, 0.37][fort];
    const towerR = [0, 0.2, 0.23, 0.26][fort];
    const towerH = wallH * 1.55 * s.tall;
    const gateTop = Math.max(PASSAGE.height + 0.3, wallH + 0.15);
    let flagAt: [number, number, number] | undefined;

    if (fort > 0) {
      const walls: [number, number, number, number][] = [
        [X0, Z0, X1, Z0], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1],
        [X0, Z1, gx - gH - towerR * 0.6, Z1], [gx + gH + towerR * 0.6, Z1, X1, Z1],
      ];
      for (const [ax, az, bx, bz] of walls) wall(b, s, ax, az, bx, bz, wallH, t);
      for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) tower(b, s, x, z, towerR, towerH * rng.range(0.92, 1));
      // gate towers and the gatehouse over the passage
      const gr = towerR * 0.85;
      const gth = Math.max(gateTop + 0.15, towerH * 0.95);
      let gtTop = 0;
      for (const sx of [-1, 1]) gtTop = tower(b, s, gx + sx * (gH + gr), Z1, gr, gth);
      if (s.palisade) {
        b.add('wood', tube([gx - gH - 0.05, gateTop - 0.05, Z1], [gx + gH + 0.05, gateTop - 0.05, Z1], 0.05, 0.05, b.high ? 5 : 3));
      } else {
        b.add(s.wall, box(gx - gH, gx + gH, PASSAGE.height + 0.05, gateTop, Z1 - t / 2, Z1 + t / 2));
      }
      if (gtTop + 0.55 <= H) flagAt = [gx - gH - gr, gtTop, Z1];
      // citadel and castle: towers half way along the side walls, a castle also at the back
      if (fort >= 2) for (const x of [X0, X1]) tower(b, s, x, (Z0 + Z1) / 2, towerR * 0.8, towerH * 0.85);
      if (fort === 3) for (const x of [(X0 + gx) / 2, (X1 + gx) / 2]) tower(b, s, x, Z0, towerR * 0.8, towerH * 0.85);
    }

    // the keep or village hall at the back, or the capitol in its place
    const inner = fort > 0 ? t / 2 + 0.1 : 0;
    const keepW = Math.min(1.5, (X1 - X0) * 0.34), keepD = Math.min(0.85, (Z1 - Z0) * 0.42);
    const kx = Math.max(X0 + inner + keepW / 2, Math.min(X1 - inner - keepW / 2, rng.range(-0.2, 0.2)));
    const kz = Z0 + inner + keepD / 2 + 0.06;
    let keepTop: number;
    if (p.capitol) {
      const hw = Math.min(keepW, keepD * 1.4) / 2;
      b.cap = Infinity;
      keepTop = capitol(b, faction, s, kx, kz + 0.04, hw, H * 0.97, rng.fork('cap'));
      b.cap = H * 0.8;
    } else if (fort === 0) {
      const r = { x0: kx - keepW * 0.45, x1: kx + keepW * 0.45, z0: kz - keepD * 0.45, z1: kz + keepD * 0.45 };
      dwelling(b, { ...s, huts: false }, r, H * 0.28, rng.fork('hall'), dark);
      keepTop = H * 0.28 + Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.55;
      // a small tower beside the hall shows the faction's style even in a village
      const tx = kx + (kx > gx ? -1 : 1) * (keepW * 0.45 + 0.05);
      const tTop = tower(b, s, tx, kz + keepD * 0.3, 0.15, H * 0.42);
      flagAt ??= [tx, tTop, kz + keepD * 0.3];
    } else {
      const kh = H * (0.36 + 0.1 * fort);
      const r = { x0: kx - keepW / 2, x1: kx + keepW / 2, z0: kz - keepD / 2, z1: kz + keepD / 2 };
      b.add(s.body === 'timber' ? 'wood' : s.wall, box(r.x0 + 0.08, r.x1 - 0.08, 0, kh, r.z0 + 0.06, r.z1 - 0.06));
      const peaked = s.roof === 'cone' || s.roof === 'tent';
      if (peaked) b.add(s.houseRoof, gableRoof({ x0: r.x0 + 0.08, x1: r.x1 - 0.08, z0: r.z0 + 0.06, z1: r.z1 - 0.06 }, kh, Math.min(keepD * 0.5, H * 0.14), 0.05));
      for (const wx of [kx - keepW * 0.2, kx + keepW * 0.2]) dark.push(opening(wx - 0.05, wx + 0.05, kh * 0.55, kh * 0.75, r.z1 - 0.06 + 0.003));
      // turrets on the front corners of the keep from the citadel up
      if (fort >= 2) for (const sx of [-1, 1]) tower(b, s, kx + sx * (keepW / 2 - 0.12), r.z1 - 0.12, 0.13, kh * 1.12);
      keepTop = kh;
      if (!flagAt) flagAt = [kx, kh + (peaked ? Math.min(keepD * 0.5, H * 0.14) : 0), kz];
    }

    // the mage guild: one drum per level, beside the keep
    if (guild > 0) {
      const side = kx > 0 ? -1 : 1;
      const r0 = 0.2;
      const gxm = Math.max(X0 + inner + r0 + 0.25, Math.min(X1 - inner - r0 - 0.25, kx + side * (keepW / 2 + r0 + 0.12)));
      const gz = Z0 + inner + r0 + 0.12;
      const step = H * 0.11;
      let y = 0;
      for (let l = 0; l < guild; l++) {
        const r = r0 * (1 - l * 0.12), dh = step * (l === 0 ? 1.6 : 1);
        if (s.body === 'square') b.add(s.wall, box(gxm - r, gxm + r, y, y + dh, gz - r, gz + r));
        else b.add(s.body === 'timber' ? 'wood' : s.wall, new CylinderGeometry(r, r * 1.04, dh, b.seg).translate(gxm, y + dh / 2, gz));
        if (b.high && l < guild - 1) b.add(s.trim === 'bone' ? 'stone-dark' : s.trim, new CylinderGeometry(r * 1.08, r * 1.08, 0.04, b.seg).translate(gxm, y + dh, gz));
        y += dh;
      }
      roof(b, s.roof, s.roofMat, gxm, gz, r0 * (1 - (guild - 1) * 0.12), y, s.body === 'square');
    }

    // houses left and right of the gate lane
    const lane = gH + 0.22;
    const courtZ0 = kz + keepD / 2 + 0.12, courtZ1 = Z1 - inner - (fort > 0 ? 0.06 : -0.2);
    const houseH = H * 0.17;
    for (const sx of [-1, 1]) {
      const xa = sx < 0 ? X0 + inner + (fort > 0 ? towerR : 0) : gx + lane;
      const xb = sx < 0 ? gx - lane : X1 - inner - (fort > 0 ? towerR : 0);
      if (xb - xa < 0.35 || courtZ1 - courtZ0 < 0.3) continue;
      // two houses per side when there is room, the one nearer the gate lower
      if (xb - xa > 1.2) {
        const mid = (xa + xb) / 2 + rng.range(-0.1, 0.1);
        dwelling(b, s, { x0: xa, x1: mid - 0.06, z0: courtZ0 + rng.range(0, 0.15), z1: courtZ1 }, houseH * rng.range(0.9, 1.15), rng.fork(`h${sx}a`), dark);
        dwelling(b, s, { x0: mid + 0.06, x1: xb, z0: courtZ0 + rng.range(0, 0.15), z1: courtZ1 }, houseH * rng.range(0.8, 1.05), rng.fork(`h${sx}b`), dark);
      } else {
        dwelling(b, s, { x0: xa, x1: xb, z0: courtZ0, z1: courtZ1 }, houseH * rng.range(0.85, 1.1), rng.fork(`h${sx}`), dark);
      }
    }

    // faction details in the yard (behind the houses, out of the passage)
    const yardZ = (kz + keepD / 2 + courtZ0) / 2;
    if (faction === 1) for (const sx of [-1, 1]) tree(b, kx + sx * (keepW / 2 + 0.15), yardZ, H * 0.3, rng.fork(`yt${sx}`));
    if (faction === 3 || faction === 7 || faction === 9) {
      const px = kx + (kx > gx ? -1 : 1) * (keepW / 2 + 0.05);
      b.add(faction === 3 ? 'lava' : 'water-still', new CylinderGeometry(0.28, 0.28, 0.03, b.seg).scale(1, 1, 0.6).translate(px, 0.02, yardZ));
    }

    const fs = flagAt ? Math.min(0.38, (H * 0.88 - flagAt[1]) / 1.65) : 0;
    if (flagAt && fs > 0.15) flags.push(...flag(flagAt[0], flagAt[1], flagAt[2], fs, b.high));
    void keepTop;
    const out = [...b.parts(), ...flags];
    if (dark.length) out.push([merge(dark), 'shadow']);
    return fitToFootprint(parts(out), p.w, p.h, p.height);
  },
};

export const generators: ModelGenerator<any>[] = [town];
