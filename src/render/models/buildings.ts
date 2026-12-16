/**
 * Generic buildings (T40): mines by type, creature dwellings, towns. No factions or built structures yet —
 * those come with M4 ("castle seen from outside"). Classes 53 (subclass = resource), 17/20/216–218, 98/77.
 *
 * Buildings face south (+Z) like the game sprites. The entrance (visitable tile) is passed as `gate` — its local x
 * in tiles; it always lies in the front row. Every model keeps a passage there (town gate, mine portal, porch):
 * a hero standing on the entrance looks out through it instead of into a wall (test: a ray from the eye).
 * Owner flags use the `flag` material, tinted with the player colour by the scene.
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, PlaneGeometry } from 'three';
import { fitToFootprint, lump, merge, parts, splitBySlope, T, tube, waveNoise } from './geom.ts';
import { resourceHeap } from './resources.ts';
import type { Rng } from './rng.ts';
import type { MaterialKey, ModelContext, ModelGenerator, ModelParts } from './types.ts';

export interface BuildingParams {
  w: number;
  h: number;
  height: number;
  /** Local x of the entrance column (tiles from the footprint centre). */
  gate: number;
}

export interface MineParams extends BuildingParams {
  /** Mine subclass = resource: 0 sawmill, 1 alchemist's lab, 2 ore pit, 3 sulfur dune, 4 crystal cavern, 5 gem pond, 6 gold mine. */
  kind: number;
}

/** Half width of the kept passage and its clear height (eye height 1.1 + margin). */
export const PASSAGE = { half: 0.36, height: 1.45 };

const meta = (p: BuildingParams) => ({ footprint: { w: p.w, h: p.h }, height: p.height });

type Part = [BufferGeometry, MaterialKey];

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

// ---------- building blocks ----------

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BufferGeometry {
  const g = new BufferGeometry();
  // 6 faces, 2 triangles each, non-indexed (flat normals)
  const v = [
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], // front
    [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], // back
    [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], // left
    [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], // right
    [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], // top
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], // bottom
  ];
  const pos: number[] = [];
  for (let f = 0; f < 6; f++) {
    const [a, b, c, d] = v.slice(f * 4, f * 4 + 4);
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** Gable roof over a rect: ridge along the longer side, eaves at `y`, ridge `rh` higher, overhang `o`. */
function gableRoof(r: Rect, y: number, rh: number, o = 0.06): BufferGeometry {
  const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
  const x0 = r.x0 - o, x1 = r.x1 + o, z0 = r.z0 - o, z1 = r.z1 + o;
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  if (alongX) {
    const zm = (z0 + z1) / 2;
    const A = [x0, y, z1], B = [x1, y, z1], C = [x1, y + rh, zm], D = [x0, y + rh, zm];
    const E = [x1, y, z0], F = [x0, y, z0];
    tri(A, B, C); tri(A, C, D); // south slope
    tri(E, F, D); tri(E, D, C); // north slope
    tri(F, A, D); tri(B, E, C); // gables
    tri(A, F, E); tri(A, E, B); // underside
  } else {
    const xm = (x0 + x1) / 2;
    const A = [x0, y, z0], B = [x0, y, z1], C = [xm, y + rh, z1], D = [xm, y + rh, z0];
    const E = [x1, y, z1], F = [x1, y, z0];
    tri(A, B, C); tri(A, C, D); // west slope
    tri(E, F, D); tri(E, D, C); // east slope
    tri(B, E, C); tri(F, A, D); // gables
    tri(A, F, E); tri(A, E, B); // underside
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** Flag on a pole standing at (x, y, z): pole `metal`, cloth `flag`. */
function flag(x: number, y: number, z: number, size: number, high: boolean): Part[] {
  const pole = tube([x, y, z], [x, y + size * 1.6, z], size * 0.04, size * 0.03, high ? 5 : 3);
  const cloth = new PlaneGeometry(size * 0.8, size * 0.5, high ? 4 : 1, 1);
  const pos = cloth.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + size * 0.4) / (size * 0.8);
    pos.setZ(i, Math.sin(u * Math.PI * 1.5) * size * 0.06 * u);
  }
  cloth.computeVertexNormals();
  cloth.translate(x + size * 0.4, y + size * 1.35, z);
  return [[pole, 'metal'], [cloth, 'flag']];
}

/** Dark rectangle (door, window, tunnel) on a plane facing +Z at depth z. */
function opening(x0: number, x1: number, y0: number, y1: number, z: number): BufferGeometry {
  return new PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
}

/**
 * Footprint split around the entrance column: the back rows in one piece, the front row left and right of the
 * passage. Rects narrower than `min` are dropped. Inset `m` from the footprint edge.
 */
function massing(p: BuildingParams, m: number, min = 0.3): Rect[] {
  const X0 = -p.w / 2 + m, X1 = p.w / 2 - m, Z0 = -p.h / 2 + m, Z1 = p.h / 2 - m;
  const front = p.h / 2 - 1; // the front row starts here
  const out: Rect[] = [];
  if (front - Z0 >= min) out.push({ x0: X0, x1: X1, z0: Z0, z1: front });
  const fz0 = Math.max(Z0, front);
  // the gap leaves room for roof overhangs (0.06) outside the passage
  const left = { x0: X0, x1: p.gate - PASSAGE.half - 0.1, z0: fz0, z1: Z1 };
  const right = { x0: p.gate + PASSAGE.half + 0.1, x1: X1, z0: fz0, z1: Z1 };
  for (const r of [left, right]) if (r.x1 - r.x0 >= min) out.push(r);
  return out;
}

/** A house on a rect: walls, gable roof, a door and windows on the front. */
function house(r: Rect, wallH: number, roofH: number, wall: MaterialKey, roof: MaterialKey, rng: Rng, out: Part[], dark: BufferGeometry[]): void {
  out.push([box(r.x0, r.x1, 0, wallH, r.z0, r.z1), wall]);
  out.push([gableRoof(r, wallH, roofH), roof]);
  const w = r.x1 - r.x0;
  const cx = (r.x0 + r.x1) / 2 + rng.range(-0.15, 0.15) * w;
  if (w > 0.35) dark.push(opening(cx - 0.09, cx + 0.09, 0, Math.min(0.42, wallH * 0.6), r.z1 + 0.003));
  if (wallH > 0.6 && w > 0.6) {
    for (const wx of [r.x0 + w * 0.22, r.x1 - w * 0.22]) dark.push(opening(wx - 0.05, wx + 0.05, wallH * 0.62, wallH * 0.8, r.z1 + 0.003));
  }
}

// ---------- mines ----------

/** Rocky mound over the footprint with a notch at the entrance (portal between the humps). */
/** Hill with the passage notch at the gate; `yard` = [x, z] of a flat spot in front (cart, heap). */
function mound(p: BuildingParams, top: number, rng: Rng, ctx: ModelContext, yard?: [number, number]): BufferGeometry {
  const per = ctx.detail === 'high' ? 6 : 2;
  // shallow mines need a fine z grid for the steep back wall
  const zSeg = Math.max(2, Math.round(p.h * per * (p.h < 2 ? 4 : 1)));
  const g = new PlaneGeometry(p.w, p.h, Math.max(2, Math.round(p.w * per)), zSeg).rotateX(-Math.PI / 2);
  const noise = waveNoise(rng.fork('m'), 5, [2, 6]);
  const crag = waveNoise(rng.fork('c'), 5, [6, 12]);
  const pos = g.getAttribute('position');
  const gz = p.h / 2 - 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const ex = 1 - Math.abs(x) / (p.w / 2), ez = 1 - Math.abs(z) / (p.h / 2);
    // a shallow (one row) mine rises as a steep rock wall right at its back edge
    const ezs = p.h < 2 && z < 0 ? Math.min(1, (z + p.h / 2) / 0.06) : ez / 0.3;
    const edge = Math.min(1, ex / 0.3, ezs);
    // highest at the back, lower towards the front
    const back = 0.55 + 0.45 * (1 - (z + p.h / 2) / p.h);
    let f = edge * edge * (3 - 2 * edge) * back * (0.8 + 0.2 * noise(x, 0, z)) + 0.05 * crag(x, 0, z) * edge;
    // the entrance notch: nothing in the passage around the entrance tile; the rock closes behind it
    // so the portal leads into the hill instead of splitting it in two
    const nx = Math.min(1, Math.max(0, (Math.abs(x - p.gate) - PASSAGE.half) / 0.35));
    const nz = Math.min(1, Math.max(0, (z - (gz - 0.44)) / 0.12));
    f *= 1 - nz * (1 - nx);
    if (yard) {
      const yx = Math.min(1, Math.max(0, (Math.abs(x - yard[0]) - 0.25) / 0.3));
      const yz = Math.min(1, Math.max(0, (z - (yard[1] - 0.3)) / 0.15));
      f *= 1 - yz * (1 - yx);
    }
    pos.setY(i, Math.max(0, f * top));
  }
  g.computeVertexNormals();
  return g;
}

/** Timber mine portal across the passage at depth z, with a dark tunnel behind. */
function portal(x: number, z: number, h: number, high: boolean, out: Part[], dark: BufferGeometry[], depth = 0.3): void {
  const sides = high ? 5 : 3;
  const half = PASSAGE.half + 0.03;
  const beams = [
    tube([x - half, 0, z], [x - half, h, z], 0.05, 0.045, sides),
    tube([x + half, 0, z], [x + half, h, z], 0.05, 0.045, sides),
    tube([x - half - 0.08, h, z], [x + half + 0.08, h, z], 0.05, 0.05, sides),
  ];
  out.push([merge(beams), 'wood']);
  dark.push(opening(x - half, x + half, 0, h, z - depth));
}

/** Small mine cart with the resource on top, standing at (x, z). */
function cart(x: number, z: number, kind: number, rng: Rng, ctx: ModelContext, out: Part[]): void {
  out.push([box(x - 0.16, x + 0.16, 0.06, 0.22, z - 0.11, z + 0.11), 'wood']);
  const wheels: BufferGeometry[] = [];
  for (const [dx, dz] of [[-0.1, -0.12], [0.1, -0.12], [-0.1, 0.12], [0.1, 0.12]]) {
    wheels.push(new CylinderGeometry(0.055, 0.055, 0.03, ctx.detail === 'high' ? 8 : 5).rotateX(Math.PI / 2).translate(x + dx, 0.055, z + dz));
  }
  out.push([merge(wheels), 'metal']);
  for (const [g, m] of resourceHeap(kind, 0.13, 0.14, rng, ctx)) out.push([g.translate(x, 0.2, z), m]);
}

function mineParts(p: MineParams, rng: Rng, ctx: ModelContext): ModelParts {
  const high = ctx.detail === 'high';
  const kind = p.kind >= 0 && p.kind <= 6 ? p.kind : 6;
  const out: Part[] = [];
  const dark: BufferGeometry[] = [];
  const front = p.h / 2 - 1;
  const gz = p.h / 2 - 0.5; // entrance tile centre
  // a spot for the resource heap beside the entrance, inside the footprint
  const side = p.gate - 0.85 >= -p.w / 2 + 0.3 ? -1 : 1;
  const hx = p.gate + side * 0.8;
  const heap = (s: number, H: number) => {
    const pieces = resourceHeap(kind, s, H, rng.fork('heap'), ctx);
    // push the heap sideways so that no piece reaches into the passage
    let inner = Infinity;
    for (const [g] of pieces) {
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      inner = Math.min(inner, side < 0 ? -(hx + bb.max.x - p.gate) : hx + bb.min.x - p.gate);
    }
    const shift = Math.max(0, PASSAGE.half + 0.05 - inner) * side;
    for (const [g, m] of pieces) out.push([g.translate(hx + shift, 0, gz + 0.15), m]);
  };
  let flagAt: [number, number, number] = [0, p.height * 0.7, -p.h / 2 + 0.4];

  if (kind === 0 || kind === 1) {
    // sawmill: timber house and a log yard with the saw wheel; alchemist's lab: plastered house with a chimney
    // and a yard with the mercury vessel. The yard is the smaller front piece beside the entrance lane.
    const rects = massing(p, 0.08);
    const wallH = p.height * 0.45;
    const roofH = p.height * 0.35;
    const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);
    const front2 = rects.filter((r) => r.z1 > p.h / 2 - 0.2);
    const yard = front2.length > 1 ? front2.reduce((a, b) => (area(b) < area(a) ? b : a)) : undefined;
    const houses = rects.filter((r) => r !== yard);
    houses.forEach((r, i) => house(r, wallH * (i === 0 ? 1 : 0.85), roofH, kind === 0 ? 'wood' : 'plaster', kind === 0 ? 'wood' : 'roof-tiles', rng, out, dark));
    const main = houses.reduce((a, b) => (area(b) > area(a) ? b : a), houses[0]);
    const cx = (main.x0 + main.x1) / 2;
    const cz = (main.z0 + main.z1) / 2;
    if (kind === 1) out.push([box(main.x1 - 0.2, main.x1 - 0.08, wallH, wallH + roofH + 0.25, cz - 0.06, cz + 0.06), 'stone']);
    flagAt = [cx, wallH + roofH, cz];
    if (yard) {
      const yx = (yard.x0 + yard.x1) / 2, yw = yard.x1 - yard.x0;
      const yz = (yard.z0 + yard.z1) / 2, yd = yard.z1 - yard.z0;
      const s0 = Math.min(0.3, yw * 0.3, yd * 0.3);
      // the heap in the back half of the yard, the wheel / a barrel in front
      for (const [g, m] of resourceHeap(kind, s0, s0 * 1.3, rng.fork('heap'), ctx)) out.push([g.translate(yx, 0, yz - yd * 0.18), m]);
      if (kind === 0) {
        const wr = Math.min(0.24, yw * 0.3);
        const wx = yx + (yx > p.gate ? 1 : -1) * Math.max(0, yw / 2 - wr - 0.06);
        out.push([new CylinderGeometry(wr, wr, 0.03, high ? 16 : 8).rotateX(Math.PI / 2).translate(wx, wr + 0.08, yard.z1 - 0.12), 'metal']);
        out.push([box(wx - 0.03, wx + 0.03, 0, wr + 0.12, yard.z1 - 0.2, yard.z1 - 0.15), 'wood']);
      }
    } else heap(0.22, 0.3);
  } else if (kind === 5) {
    // gem pond: still water in a ring of rocks, gems on the shore, the keeper's hut
    const left = p.gate - PASSAGE.half + p.w / 2, right = p.w / 2 - p.gate - PASSAGE.half;
    const ps = right >= left ? 1 : -1; // the pond on the roomier side of the entrance (only used when shallow)
    const shallow = p.h < 2;
    const Rz = shallow ? 0.4 : Math.min(p.w, p.h) * 0.42;
    const Rx = shallow ? Math.min(0.55, (Math.max(left, right) - 0.15) / 2) : Rz * (p.w / Math.min(p.w, p.h)) * 0.9;
    const pcx = shallow ? p.gate + ps * (PASSAGE.half + 0.12 + Rx) : 0;
    const cz = shallow ? 0 : Math.min(0, front) - 0.05;
    const water = new CylinderGeometry(1, 1, 0.03, high ? 24 : 10).scale(Rx, 1, Rz).translate(pcx, 0.015, cz);
    out.push([water, 'water-still']);
    const rocks: BufferGeometry[] = [];
    const n = high ? 14 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rx = pcx + Math.sin(a) * Rx, rz = cz + Math.cos(a) * Rz;
      if (rz > Math.min(cz, p.h / 2 - 0.9) && Math.abs(rx - p.gate) < PASSAGE.half + 0.3) continue; // open towards the entrance
      const r = Rz * rng.range(0.12, 0.2);
      rocks.push(lump(rng.fork(i), high ? 1 : 0, [rx, 0.03, Math.max(-p.h / 2 + r, Math.min(p.h / 2 - r, rz))], r, 0.7));
    }
    out.push([merge(rocks), 'stone']);
    if (shallow) {
      // gems glitter on an islet in the pond
      for (const [g, m] of resourceHeap(kind, 0.16, 0.2, rng.fork('heap'), ctx)) out.push([g.translate(pcx, 0.02, cz), m]);
    } else heap(0.2, 0.25);
    // the keeper's hut in the back corner away from the pond / the entrance
    const hs = shallow ? -ps : p.gate > 0 ? -1 : 1;
    const hx0 = hs < 0 ? -p.w / 2 + 0.08 : p.w / 2 - 0.68;
    const hut = { x0: hx0, x1: hx0 + 0.6, z0: -p.h / 2 + 0.08, z1: -p.h / 2 + 0.55 };
    house(hut, p.height * 0.35, p.height * 0.3, 'wood', 'wood', rng, out, dark);
    flagAt = [(hut.x0 + hut.x1) / 2, p.height * 0.6, (hut.z0 + hut.z1) / 2];
  } else {
    // ore pit, sulfur dune, crystal cavern, gold mine: a mound with a timber portal
    const top = p.height * rng.range(0.8, 1);
    const g = mound(p, top, rng, ctx, [hx, gz + 0.15]);
    const rock: MaterialKey = kind === 3 ? 'sand-stone' : ctx.terrain === T.subterranean ? 'stone-dark' : kind === 6 ? 'stone-rust' : 'stone';
    const cover: MaterialKey | undefined = kind === 3 ? 'sulfur' : ctx.terrain === T.snow ? 'snow' : ctx.terrain === T.sand || ctx.terrain === T.lava ? undefined : 'moss';
    if (cover) {
      const { flat, steep } = splitBySlope(g, 0.55);
      out.push([steep, rock], [flat, cover]);
    } else out.push([g, rock]);
    portal(p.gate, gz, Math.min(PASSAGE.height + 0.1, top * 0.9), high, out, dark, 0.31);
    if (kind === 4) {
      // crystals growing out of the rock
      const cx = p.gate - side * 0.8; // the other side than the heap
      for (const [cg, m] of resourceHeap(4, 0.28, top * 0.45, rng.fork('cr'), ctx)) out.push([cg.translate(cx, top * 0.3, -p.h / 2 + 0.4), m]);
    }
    if (kind === 6 || kind === 2) cart(hx, gz + 0.15, kind, rng.fork('cart'), ctx, out);
    else heap(0.22, 0.28);
    flagAt = [p.gate + (p.gate > 0 ? -0.6 : 0.6), top * 0.75, -p.h / 2 + 0.35];
  }
  out.push(...flag(flagAt[0], flagAt[1], flagAt[2], 0.32, high));
  if (dark.length) out.push([merge(dark), 'shadow']);
  return fitToFootprint(parts(out), p.w, p.h, p.height);
}

export const mine: ModelGenerator<MineParams> = {
  id: 'building.mine',
  category: 'building',
  defaults: { w: 3, h: 1, height: 1.6, gate: 0, kind: 6 },
  meta,
  build: mineParts,
};

// ---------- dwellings ----------

export const dwelling: ModelGenerator<BuildingParams> = {
  id: 'building.dwelling',
  category: 'building',
  defaults: { w: 2, h: 1, height: 1.7, gate: 0.5 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const out: Part[] = [];
    const dark: BufferGeometry[] = [];
    const wall: MaterialKey = rng.pick(['plaster', 'stone', 'wood'] as MaterialKey[]);
    const roof: MaterialKey = rng.pick(['roof-tiles', 'roof-tiles', 'wood'] as MaterialKey[]);
    const rects = massing(p, 0.08);
    const wallH = p.height * rng.range(0.42, 0.5);
    const roofH = p.height - wallH - 0.02;
    rects.forEach((r, i) => house(r, i === 0 ? wallH : wallH * 0.85, i === 0 ? roofH : roofH * 0.7, wall, roof, rng, out, dark));
    // porch over the entrance: posts at the front corners and a little roof above the passage height
    const front = p.h / 2 - 1;
    const px0 = p.gate - PASSAGE.half - 0.03, px1 = p.gate + PASSAGE.half + 0.03;
    out.push([merge([
      tube([px0, 0, p.h / 2 - 0.1], [px0, PASSAGE.height + 0.05, p.h / 2 - 0.1], 0.035, 0.03, high ? 5 : 3),
      tube([px1, 0, p.h / 2 - 0.1], [px1, PASSAGE.height + 0.05, p.h / 2 - 0.1], 0.035, 0.03, high ? 5 : 3),
    ]), 'wood']);
    out.push([gableRoof({ x0: px0, x1: px1, z0: Math.max(front + 0.08, -p.h / 2 + 0.08), z1: p.h / 2 - 0.08 }, PASSAGE.height + 0.05, 0.18, 0.04), roof]);
    const main = rects[0];
    if (main) out.push(...flag((main.x0 + main.x1) / 2, wallH + roofH * 0.7, (main.z0 + main.z1) / 2, 0.3, high));
    if (dark.length) out.push([merge(dark), 'shadow']);
    return fitToFootprint(parts(out), p.w, p.h, p.height);
  },
};

// ---------- towns ----------

function tower(x: number, z: number, r: number, h: number, roofH: number, high: boolean, stone: BufferGeometry[], roofs: BufferGeometry[]): void {
  stone.push(new CylinderGeometry(r, r * 1.06, h, high ? 12 : 6, 1, false).translate(x, h / 2, z));
  roofs.push(new ConeGeometry(r * 1.25, roofH, high ? 12 : 6).translate(x, h + roofH / 2, z));
}

/** Merlons along a wall from (x0, z0) to (x1, z1) at height y. */
function merlons(x0: number, z0: number, x1: number, z1: number, y: number, t: number, into: BufferGeometry[]): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.floor(len / 0.22));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
    const hx = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0.06 : t / 2;
    const hz = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? t / 2 : 0.06;
    into.push(box(x - hx, x + hx, y, y + 0.1, z - hz, z + hz));
  }
}

export const town: ModelGenerator<BuildingParams> = {
  id: 'building.town',
  category: 'building',
  defaults: { w: 5, h: 3, height: 3.4, gate: 0 },
  meta,
  build(p, rng, ctx) {
    const high = ctx.detail === 'high';
    const out: Part[] = [];
    const stone: BufferGeometry[] = [];
    const roofs: BufferGeometry[] = [];
    const dark: BufferGeometry[] = [];
    const m = 0.32; // wall inset: towers (r ≈ 0.3) stay inside the footprint
    const X0 = -p.w / 2 + m, X1 = p.w / 2 - m, Z0 = -p.h / 2 + m, Z1 = p.h / 2 - 0.2;
    const wallH = p.height * 0.36, t = 0.2;
    const gx = p.gate;
    const gHalf = PASSAGE.half + 0.06;
    // curtain walls; the front one is split by the gate
    const walls: [number, number, number, number][] = [
      [X0, Z0, X1, Z0], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1],
      [X0, Z1, gx - gHalf - 0.2, Z1], [gx + gHalf + 0.2, Z1, X1, Z1],
    ];
    for (const [ax, az, bx, bz] of walls) {
      if (Math.hypot(bx - ax, bz - az) < 0.05) continue;
      const horizontal = Math.abs(bx - ax) > Math.abs(bz - az);
      stone.push(horizontal ? box(Math.min(ax, bx), Math.max(ax, bx), 0, wallH, az - t / 2, az + t / 2) : box(ax - t / 2, ax + t / 2, 0, wallH, Math.min(az, bz), Math.max(az, bz)));
      if (high) merlons(ax, az, bx, bz, wallH, t, stone);
    }
    // corner towers and the gatehouse
    const towerH = p.height * 0.66, roofH = p.height * 0.24;
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) tower(x, z, 0.28, towerH * rng.range(0.9, 1), roofH, high, stone, roofs);
    for (const s of [-1, 1]) tower(gx + s * (gHalf + 0.12), Z1, 0.2, towerH * 0.8, roofH * 0.7, high, stone, roofs);
    // arch over the gate (above the passage) and the dark gateway behind it
    stone.push(box(gx - gHalf, gx + gHalf, PASSAGE.height + 0.05, Math.max(wallH + 0.25, PASSAGE.height + 0.4), Z1 - t / 2, Z1 + t / 2));
    // the keep at the back, houses in the courtyard
    const keepW = Math.min(1.3, (X1 - X0) * 0.35), keepD = Math.min(0.8, (Z1 - Z0) * 0.4);
    const kx = rng.range(-0.3, 0.3), kz = Z0 + keepD / 2 + 0.25;
    const keepH = p.height * 0.68;
    out.push([box(kx - keepW / 2, kx + keepW / 2, 0, keepH, kz - keepD / 2, kz + keepD / 2), 'plaster']);
    roofs.push(gableRoof({ x0: kx - keepW / 2, x1: kx + keepW / 2, z0: kz - keepD / 2, z1: kz + keepD / 2 }, keepH, p.height - keepH - 0.05, 0.05));
    for (const wx of [kx - keepW * 0.25, kx + keepW * 0.25]) dark.push(opening(wx - 0.06, wx + 0.06, keepH * 0.55, keepH * 0.75, kz + keepD / 2 + 0.003));
    // houses: left and right of the gate lane, away from the passage
    const lane = gHalf + 0.25;
    const courtZ0 = kz + keepD / 2 + 0.15, courtZ1 = Z1 - t / 2 - 0.12;
    for (const s of [-1, 1]) {
      const xa = s < 0 ? X0 + t / 2 + 0.1 : gx + lane;
      const xb = s < 0 ? gx - lane : X1 - t / 2 - 0.1;
      if (xb - xa < 0.35 || courtZ1 - courtZ0 < 0.3) continue;
      house({ x0: xa, x1: xb, z0: courtZ0, z1: courtZ1 }, wallH * rng.range(0.85, 1.1), 0.3, 'plaster', 'roof-tiles', rng, out, dark);
    }
    out.push([merge(stone), 'stone'], [merge(roofs), 'roof-tiles']);
    out.push(...flag(kx, p.height - 0.05 - 0.55, kz, 0.38, high));
    if (dark.length) out.push([merge(dark), 'shadow']);
    return fitToFootprint(parts(out), p.w, p.h, p.height);
  },
};

/** All generators of this chunk (registry.ts). */
export const generators: ModelGenerator<any>[] = [mine, dwelling, town];
