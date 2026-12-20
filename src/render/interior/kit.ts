/**
 * Building blocks of the interior models (M8, T114+): houses on stilts with thatched roofs, pagoda tiers, rock spires,
 * ponds, waterfalls, fences, stalls and trees. Pure geometry (no DOM); every faction wave reuses and extends it.
 * Local space as in `models.ts`: footprint centre at the origin, front (+Z) towards the square.
 */
import { BufferGeometry, ConeGeometry, CylinderGeometry, LatheGeometry, Matrix4, PlaneGeometry, SphereGeometry, Vector2, Vector3 } from 'three';
import { box, gableRoof } from '../models/buildings.ts';
import { lump, merge, tube, waveNoise } from '../models/geom.ts';
import type { Rng } from '../models/rng.ts';
import { broadleaf, conifer } from '../models/trees.ts';
import type { MaterialKey, ModelParts } from '../models/types.ts';

/** Collects geometry per material and merges it at the end (leaf cards keep their uv and stay separate). */
export class Kit {
  private byMat = new Map<MaterialKey, BufferGeometry[]>();
  private cards: { geometry: BufferGeometry; material: MaterialKey }[] = [];

  add(mat: MaterialKey, ...geos: BufferGeometry[]): this {
    if (mat.startsWith('leaf-card')) {
      for (const g of geos) this.cards.push({ geometry: g, material: mat });
      return this;
    }
    let list = this.byMat.get(mat);
    if (!list) this.byMat.set(mat, (list = []));
    list.push(...geos);
    return this;
  }

  /** Adds generated parts moved by a matrix. */
  addParts(model: ModelParts, m: Matrix4): this {
    for (const p of model.parts) this.add(p.material, p.geometry.applyMatrix4(m));
    return this;
  }

  out(): ModelParts {
    const parts = [...this.byMat].filter(([, l]) => l.length).map(([material, l]) => ({ material, geometry: merge(l) }));
    return { parts: [...parts, ...this.cards] };
  }
}

const rotY = (g: BufferGeometry, a: number) => (a ? g.rotateY(a) : g);

export interface HouseOpts {
  x: number;
  z: number;
  /** Along x / z. */
  w: number;
  d: number;
  /** Height of the floor on stilts (0 = on the ground). */
  floor?: number;
  wallH: number;
  roofH: number;
  wall?: MaterialKey;
  frame?: MaterialKey;
  roof?: MaterialKey;
  /** Rotation around Y (radians), about the house centre. */
  rot?: number;
  /** Crossed boards at the gable ends (Rampart). */
  finials?: boolean;
  /** Railed walkway around the floor (stilt houses). */
  veranda?: boolean;
  /** Steps up to the floor on the front (+Z). */
  stairs?: boolean;
  /** Roof overhang. */
  eave?: number;
}

/**
 * Timber house, optionally on stilts with a veranda: posts, floor, plastered walls in a timber frame, dark window
 * bands and a steep gable roof (thatch by default) with crossed finials.
 */
export function house(k: Kit, o: HouseOpts): void {
  const { w, d, wallH, roofH } = o;
  const floor = o.floor ?? 0;
  const frame = o.frame ?? 'wood';
  const local: [MaterialKey, BufferGeometry][] = [];
  const hw = w / 2, hd = d / 2;
  if (floor > 0) {
    const vx = o.veranda ? 0.35 : 0;
    local.push([frame, box(-hw - vx, hw + vx, floor - 0.12, floor, -hd - vx, hd + vx)]);
    const nx = Math.max(2, Math.round(w / 1.1) + 1), nz = Math.max(2, Math.round(d / 1.1) + 1);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        if (i !== 0 && i !== nx - 1 && j !== 0 && j !== nz - 1) continue;
        const px = -hw - vx + 0.08 + ((w + 2 * vx - 0.16) * i) / (nx - 1);
        const pz = -hd - vx + 0.08 + ((d + 2 * vx - 0.16) * j) / (nz - 1);
        local.push([frame, new CylinderGeometry(0.07, 0.08, floor, 6).translate(px, floor / 2, pz)]);
      }
    }
    if (o.veranda) {
      const y = floor + 0.38;
      local.push([frame, box(-hw - vx, hw + vx, y, y + 0.05, hd + vx - 0.04, hd + vx)]);
      local.push([frame, box(-hw - vx, hw + vx, y, y + 0.05, -hd - vx, -hd - vx + 0.04)]);
      local.push([frame, box(-hw - vx, -hw - vx + 0.04, y, y + 0.05, -hd - vx, hd + vx)]);
      local.push([frame, box(hw + vx - 0.04, hw + vx, y, y + 0.05, -hd - vx, hd + vx)]);
    }
    if (o.stairs) {
      const steps = Math.max(2, Math.round(floor / 0.22));
      for (let s = 0; s < steps; s++) {
        const y1 = (floor * (s + 1)) / steps;
        const z0 = hd + vx + (steps - s - 1) * 0.22;
        local.push([frame, box(-0.35, 0.35, y1 - 0.06, y1, z0, z0 + 0.24)]);
      }
    }
  }
  const y0 = floor, y1 = floor + wallH;
  local.push([o.wall ?? 'plaster', box(-hw, hw, y0, y1, -hd, hd)]);
  // timber frame: corner posts, sill and top beam, a mid post on the long sides
  const t = 0.06;
  for (const [cx, cz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) local.push([frame, box(cx - t, cx + t, y0, y1, cz - t, cz + t)]);
  local.push([frame, box(-hw - t, hw + t, y1 - 0.1, y1, -hd - t, hd + t)]);
  local.push([frame, box(-hw - t, hw + t, y0, y0 + 0.08, -hd - t, hd + t)]);
  if (w > 1.6) for (const cx of [-w / 6, w / 6]) local.push([frame, box(cx - t, cx + t, y0, y1, hd, hd + t)], [frame, box(cx - t, cx + t, y0, y1, -hd - t, -hd)]);
  // window band and a door on the front
  const winY0 = y0 + wallH * 0.45, winY1 = y0 + wallH * 0.75;
  local.push(['shadow', new PlaneGeometry(w * 0.7, winY1 - winY0).translate(0, (winY0 + winY1) / 2, hd + 0.005)]);
  local.push(['shadow', new PlaneGeometry(0.42, wallH * 0.62).translate(0, y0 + wallH * 0.31, hd + 0.01)]);
  // roof
  const eave = o.eave ?? 0.25;
  local.push([o.roof ?? 'roof-thatch', gableRoof({ x0: -hw, x1: hw, z0: -hd, z1: hd }, y1, roofH, eave)]);
  if (o.finials) {
    const alongX = w >= d;
    const half = (alongX ? w : d) / 2 + eave * 0.6;
    for (const s of [-1, 1]) {
      for (const lean of [-0.5, 0.5]) {
        const b = box(-0.04, 0.04, 0, roofH * 0.55, -0.03, 0.03).rotateZ(lean).translate(0, y1 + roofH - 0.05, 0);
        if (alongX) b.rotateY(Math.PI / 2).translate(s * half, 0, 0);
        else b.translate(0, 0, s * half);
        local.push([frame, b]);
      }
    }
  }
  for (const [mat, g] of local) k.add(mat, rotY(g, o.rot ?? 0).translate(o.x, 0, o.z));
}

/** Pyramid (4-sided) roof with flared eaves, centred at (x, z), base at y. */
export function pyramidRoof(x: number, z: number, half: number, y: number, h: number): BufferGeometry {
  return new ConeGeometry(half * Math.SQRT2, h, 4, 1).rotateY(Math.PI / 4).translate(x, y + h / 2, z);
}

/** Pagoda: `tiers` storeys shrinking upwards, each with a flared roof and a gallery; golden finial on top. */
export function pagoda(k: Kit, x: number, z: number, half: number, tiers: number, tierH: number, wall: MaterialKey = 'wood', roof: MaterialKey = 'roof-thatch'): number {
  let y = 0;
  k.add('stone', box(x - half - 0.2, x + half + 0.2, 0, 0.25, z - half - 0.2, z + half + 0.2));
  y = 0.25;
  for (let i = 0; i < tiers; i++) {
    const h = half * (1 - i * 0.11);
    k.add(wall, box(x - h, x + h, y, y + tierH, z - h, z + h));
    k.add('shadow', new PlaneGeometry(h * 1.2, tierH * 0.35).translate(x, y + tierH * 0.55, z + h + 0.005));
    k.add('wood', box(x - h - 0.18, x + h + 0.18, y, y + 0.06, z - h - 0.18, z + h + 0.18));
    y += tierH;
    k.add(roof, pyramidRoof(x, z, h + 0.45, y, tierH * 0.42));
    y += tierH * 0.18;
  }
  k.add(roof, pyramidRoof(x, z, half * (1 - tiers * 0.11) + 0.3, y, tierH * 0.6));
  y += tierH * 0.55;
  k.add('gold', new CylinderGeometry(0.03, 0.06, tierH * 0.9, 6).translate(x, y + tierH * 0.45, z));
  k.add('gold', new SphereGeometry(0.09, 8, 6).translate(x, y + tierH * 0.9, z));
  return y + tierH;
}

/**
 * Rock spire: a tapered column with a noisy, faceted surface (cliffs, dragon rocks, spring grottoes); `lean` tilts the
 * top towards +x. Flat-shaded rock materials make the facets read as cracks.
 */
export function rockSpire(k: Kit, rng: Rng, x: number, z: number, r: number, h: number, mat: MaterialKey = 'stone', lean = 0): void {
  const rings = Math.max(6, Math.round(h / 0.45));
  const g = new CylinderGeometry(r * 0.38, r, h, 12, rings, false).translate(0, h / 2, 0);
  const n = waveNoise(rng, 5, [1.2, 3.5]);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const t = py / h;
    const k2 = 1 + 0.28 * n(px / r, py / r, pz / r);
    const top = t > 0.98 ? 0.6 : 1; // a rounded, broken top
    pos.setXYZ(i, px * k2 * top + lean * t * t * h, py * (1 + 0.04 * n(pz, py, px)), pz * k2 * top);
  }
  g.computeVertexNormals();
  k.add(mat, g.translate(x, 0, z));
}

/** A tree from the map generators, scaled and placed (broadleaf or conifer). */
export function tree(k: Kit, rng: Rng, x: number, z: number, scale: number, kind: 'broadleaf' | 'conifer' = 'broadleaf', detail: 'high' | 'low' = 'low'): void {
  const gen = kind === 'conifer' ? conifer : broadleaf;
  const model = gen.build({ ...gen.defaults }, rng, { detail, terrain: 2 });
  k.addParts(model, new Matrix4().makeRotationY(rng.range(0, Math.PI * 2)).scale(new Vector3(scale, scale, scale)).setPosition(x, 0, z));
}

/** Pond: water disc with a ring of stones. */
export function pond(k: Kit, rng: Rng, x: number, z: number, rx: number, rz: number): void {
  k.add('water-still', new CylinderGeometry(1, 1, 0.04, 28).scale(rx, 1, rz).translate(x, 0.05, z));
  const n = Math.round((rx + rz) * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.1, 0.1);
    k.add('stone', lump(rng, 0, [x + Math.cos(a) * rx * 1.02, 0.05, z + Math.sin(a) * rz * 1.02], rng.range(0.12, 0.24), 0.6));
  }
}

/** Falling water: a thin sheet from (x, top, z) down to the pool, facing +Z. */
export function waterfall(k: Kit, x: number, z: number, w: number, top: number): void {
  k.add('water-still', box(x - w / 2, x + w / 2, 0.05, top, z - 0.04, z + 0.04));
}

/** Fence of posts and two rails along a polyline. */
export function fence(k: Kit, pts: [number, number][], h = 0.55): void {
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    k.add('wood', new CylinderGeometry(0.04, 0.05, h, 5).translate(x, h / 2, z));
    if (i === 0) continue;
    const [px, pz] = pts[i - 1];
    for (const y of [h * 0.45, h * 0.85]) k.add('wood', tube([px, y, pz], [x, y, z], 0.025, 0.025, 4));
  }
}

/** Market stall: four posts, a counter and a cloth awning sloping to the front. */
export function stall(k: Kit, x: number, z: number, w: number, d: number, rot = 0, cloth: MaterialKey = 'cloth'): void {
  const g: [MaterialKey, BufferGeometry][] = [];
  for (const [px, pz, h] of [[-w / 2, -d / 2, 1.3], [w / 2, -d / 2, 1.3], [-w / 2, d / 2, 1.0], [w / 2, d / 2, 1.0]]) g.push(['wood', box(px - 0.04, px + 0.04, 0, h, pz - 0.04, pz + 0.04)]);
  g.push(['wood', box(-w / 2, w / 2, 0.5, 0.6, d / 2 - 0.3, d / 2)]);
  const awn = box(-w / 2 - 0.1, w / 2 + 0.1, 0, 0.03, -d / 2 - 0.1, d / 2 + 0.2);
  awn.rotateX(Math.atan2(0.3, d)).translate(0, 1.2, 0);
  g.push([cloth, awn]);
  for (const [mat, geo] of g) k.add(mat, rotY(geo, rot).translate(x, 0, z));
}

/** Crystal cluster (Rampart's resource): a few hexagonal prisms with pointed tips. */
export function crystals(k: Kit, rng: Rng, x: number, z: number, size: number, mat: MaterialKey = 'crystal'): void {
  const n = 4 + rng.int(3);
  for (let i = 0; i < n; i++) {
    const h = size * rng.range(0.6, 1.2);
    const r = size * rng.range(0.12, 0.2);
    const c = new CylinderGeometry(r, r, h, 6).translate(0, h / 2, 0);
    const tip = new ConeGeometry(r, r * 2, 6).translate(0, h + r, 0);
    for (const g of [c, tip]) {
      g.rotateZ(rng.range(-0.4, 0.4)).rotateY(rng.range(0, Math.PI)).translate(x + rng.range(-0.3, 0.3) * size, 0, z + rng.range(-0.3, 0.3) * size);
      k.add(mat, g);
    }
  }
}

/** Barrels or crates near a building. */
export function barrel(k: Kit, x: number, z: number, r = 0.16): void {
  k.add('wood', new CylinderGeometry(r, r * 0.9, r * 2.4, 10).translate(x, r * 1.2, z));
}

/** Round stone tower with an optional conical roof (`roof` null: flat top with merlons). Returns the top height. */
export function roundTower(k: Kit, x: number, z: number, r: number, h: number, o: { wall?: MaterialKey; roof?: MaterialKey | null; roofH?: number; windows?: number } = {}): number {
  const wall = o.wall ?? 'ashlar-warm';
  k.add(wall, new CylinderGeometry(r, r * 1.08, h, 14).translate(x, h / 2, z));
  const win = o.windows ?? Math.max(1, Math.floor(h / 1.6));
  for (let i = 0; i < win; i++) {
    const y = h * ((i + 0.6) / (win + 0.4));
    k.add('shadow', box(x - 0.09, x + 0.09, y, y + 0.38, z + r * 1.02 - 0.02, z + r * 1.02));
  }
  if (o.roof === null) {
    k.add(wall, new CylinderGeometry(r * 1.15, r * 1.15, 0.2, 14).translate(x, h + 0.1, z));
    crenelRing(k, x, z, r * 1.12, h + 0.2, wall);
    return h + 0.5;
  }
  const rh = o.roofH ?? r * 2.2;
  k.add(o.roof ?? 'roof-slate', new ConeGeometry(r * 1.3, rh, 14).translate(x, h + rh / 2, z));
  return h + rh;
}

/** Merlons around a circle at height y. */
export function crenelRing(k: Kit, x: number, z: number, r: number, y: number, mat: MaterialKey = 'ashlar-warm'): void {
  const n = Math.max(6, Math.round((r * Math.PI * 2) / 0.45));
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2;
    k.add(mat, box(-0.11, 0.11, 0, 0.28, -0.09, 0.09).rotateY(-a + Math.PI / 2).translate(x + Math.cos(a) * r, y, z + Math.sin(a) * r));
  }
}

/** Merlons along the top edge of a box wall (x0..x1, z0..z1) at height y, all four sides. */
export function crenelBox(k: Kit, x0: number, x1: number, z0: number, z1: number, y: number, mat: MaterialKey = 'ashlar-warm'): void {
  const side = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.floor(len / 0.45));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const cx = ax + (bx - ax) * u, cz = az + (bz - az) * u;
      k.add(mat, box(cx - 0.11, cx + 0.11, y, y + 0.28, cz - 0.11, cz + 0.11));
    }
  };
  side(x0, z0, x1, z0); side(x0, z1, x1, z1); side(x0, z0, x0, z1); side(x1, z0, x1, z1);
}

/** A pole with a pennant at (x, z) from y, `h` tall. */
export function banner(k: Kit, x: number, y: number, z: number, h: number, mat: MaterialKey = 'flag'): void {
  k.add('wood', new CylinderGeometry(0.03, 0.04, h, 5).translate(x, y + h / 2, z));
  k.add(mat, box(x + 0.03, x + 0.6, y + h - 0.38, y + h - 0.05, z - 0.01, z + 0.01));
}

/** Stone hall: ashlar walls, gable roof, an arched dark door and window row on the front (+Z). */
export function stoneHall(k: Kit, o: { x: number; z: number; w: number; d: number; wallH: number; roofH: number; wall?: MaterialKey; roof?: MaterialKey; rot?: number }): void {
  const hw = o.w / 2, hd = o.d / 2;
  const g: [MaterialKey, BufferGeometry][] = [
    [o.wall ?? 'ashlar-warm', box(-hw, hw, 0, o.wallH, -hd, hd)],
    [o.roof ?? 'roof-slate', gableRoof({ x0: -hw, x1: hw, z0: -hd, z1: hd }, o.wallH, o.roofH, 0.15)],
    ['shadow', new PlaneGeometry(0.6, o.wallH * 0.55).translate(0, o.wallH * 0.275, hd + 0.01)],
    ['shadow', new CylinderGeometry(0.3, 0.3, 0.01, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, o.wallH * 0.55, hd + 0.01)],
  ];
  const nw = Math.max(0, Math.floor(o.w / 1.1) - 1);
  for (let i = 0; i < nw; i++) {
    const wx = -hw + ((i + 1) * o.w) / (nw + 1);
    if (Math.abs(wx) < 0.5) continue;
    g.push(['shadow', new PlaneGeometry(0.22, o.wallH * 0.35).translate(wx, o.wallH * 0.6, hd + 0.01)]);
  }
  for (const [m, geo] of g) k.add(m, rotY(geo, o.rot ?? 0).translate(o.x, 0, o.z));
}

/**
 * A standing armoured figure on a plinth (statues, the Colossus): legs, body, head, a raised sword arm and a shield.
 * `h` is the figure height without the plinth.
 */
export function statue(k: Kit, x: number, z: number, h: number, mat: MaterialKey = 'marble', sword: MaterialKey = 'metal', y0 = 0): void {
  const s = h / 2;
  const at = (g: BufferGeometry) => g.translate(x, y0, z);
  k.add(mat, at(new CylinderGeometry(0.16 * s, 0.2 * s, 0.9 * s, 8).translate(-0.17 * s, 0.45 * s, 0)), at(new CylinderGeometry(0.16 * s, 0.2 * s, 0.9 * s, 8).translate(0.17 * s, 0.45 * s, 0)));
  k.add(mat, at(new CylinderGeometry(0.34 * s, 0.3 * s, 0.75 * s, 10).translate(0, 1.27 * s, 0)));
  k.add(mat, at(new SphereGeometry(0.17 * s, 10, 8).translate(0, 1.82 * s, 0)));
  k.add(mat, at(tube([-0.34 * s, 1.55 * s, 0], [-0.55 * s, 1.05 * s, 0.15 * s], 0.08 * s, 0.07 * s, 6)));
  k.add(mat, at(tube([0.34 * s, 1.55 * s, 0], [0.52 * s, 2.0 * s, 0.1 * s], 0.08 * s, 0.07 * s, 6)));
  k.add(sword, at(box(0.49 * s, 0.55 * s, 2.0 * s, 3.0 * s, 0.07 * s, 0.13 * s)), at(box(0.38 * s, 0.66 * s, 1.97 * s, 2.03 * s, 0.07 * s, 0.13 * s)));
  k.add(sword, at(new CylinderGeometry(0.3 * s, 0.3 * s, 0.06 * s, 10).rotateX(Math.PI / 2).translate(-0.6 * s, 1.1 * s, 0.25 * s)));
}

/** Hemispherical dome of radius r on a base at (x, y, z). */
export function dome(k: Kit, x: number, y: number, z: number, r: number, mat: MaterialKey = 'gold'): void {
  k.add(mat, new SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y, z));
}

/** Onion dome of radius r on a base at (x, y, z), with a spike; returns the top height. */
export function onionDome(k: Kit, x: number, y: number, z: number, r: number, mat: MaterialKey = 'gold'): number {
  const pts: Vector2[] = [];
  const prof: [number, number][] = [[0.75, 0], [1.0, 0.35], [0.95, 0.75], [0.6, 1.15], [0.25, 1.5], [0.06, 1.8], [0, 1.9]];
  for (const [px, py] of prof) pts.push(new Vector2(px * r, py * r));
  k.add(mat, new LatheGeometry(pts, 14).translate(x, y, z));
  k.add(mat, new CylinderGeometry(0.015 * r + 0.01, 0.04 * r + 0.01, r * 0.7, 5).translate(x, y + 1.9 * r + 0.35 * r, z));
  return y + 2.6 * r;
}

/** A gear wheel (gremlin workshops, golem factories) standing upright at (x, y, z), facing +Z. */
export function gear(k: Kit, x: number, y: number, z: number, r: number, mat: MaterialKey = 'metal'): void {
  k.add(mat, new CylinderGeometry(r * 0.82, r * 0.82, r * 0.25, 16).rotateX(Math.PI / 2).translate(x, y, z));
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.add(mat, box(-r * 0.1, r * 0.1, 0, r * 0.22, -r * 0.12, r * 0.12).translate(0, r * 0.8, 0).rotateZ(a).translate(x, y, z));
  }
}

/** Soft cloud: a cluster of flattened white lumps around (x, y, z). */
export function cloud(k: Kit, rng: Rng, x: number, y: number, z: number, r: number, mat: MaterialKey = 'snow'): void {
  for (let i = 0; i < 6; i++) k.add(mat, lump(rng.fork(`c${i}`), 0, [x + rng.range(-r, r) * 0.7, y + rng.range(-0.15, 0.15) * r, z + rng.range(-r, r) * 0.5], r * rng.range(0.4, 0.6), 0.55));
}
