/**
 * Layers of the 3D look. T26: lights and neutral placeholders (instanced) for every upright object;
 * real models replace them category by category (T28–T30, T36+).
 */
import * as THREE from 'three';
import { PLAYER_COLORS, templateTiles, type MapObject } from '../../model/world.ts';
import { objectCategory, type ObjectCategory } from '../../model/h3objects.ts';
import { MaterialLibrary } from '../models/materials.ts';
import { createRng, seedOf } from '../models/rng.ts';
import { Disposer, type Layer, type LayerContext } from './layer.ts';
import { otherHeroes, uprightObjects } from './layers2d.ts';

/** Sun and sky light (docs/RENDER_3D.md, "Světlo"): no shadows in M3; underground only a dim warm fill. */
export const lightsLayer: Layer = async (ctx) => {
  const group = new THREE.Group();
  if (ctx.viewpoint.z === 1) {
    group.add(new THREE.HemisphereLight('#a08060', '#302418', 1.2));
  } else {
    group.add(new THREE.HemisphereLight('#d8e8ff', '#6a5a3a', 1.5));
    const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    // from the south-west, ~45° high (shadows in the game fall to the bottom right)
    sun.position.set(ctx.cx - 10, 14, ctx.cz + 10);
    sun.target.position.set(ctx.cx, 0, ctx.cz);
    group.add(sun, sun.target);
  }
  return { object: group, dispose: () => {} };
};

type Shape = 'box' | 'cone' | 'pyramid';

/** Placeholder look per category: colour, shape, height in tiles (docs/RENDER_3D.md table), one piece per tile? */
const PLACEHOLDER: Partial<Record<ObjectCategory, { color: string; shape: Shape; height: number; perTile?: boolean }>> = {
  tree: { color: '#3f7a2c', shape: 'cone', height: 2.0, perTile: true },
  mountain: { color: '#8a8378', shape: 'pyramid', height: 2.4, perTile: true },
  'terrain-decor': { color: '#7a8a50', shape: 'box', height: 0.5 },
  'water-decor': { color: '#4a7a8a', shape: 'box', height: 0.3 },
  resource: { color: '#d0a040', shape: 'box', height: 0.45 },
  artifact: { color: '#d060d0', shape: 'box', height: 0.5 },
  mine: { color: '#806040', shape: 'box', height: 1.5 },
  dwelling: { color: '#a07050', shape: 'box', height: 2.0 },
  town: { color: '#c0b090', shape: 'box', height: 3.0 },
  monster: { color: '#c04040', shape: 'cone', height: 1.2 },
  visitable: { color: '#5080c0', shape: 'box', height: 1.2 },
};
const OTHER = { color: '#999999', shape: 'box' as Shape, height: 1.0, perTile: false };

function unitGeometry(shape: Shape): THREE.BufferGeometry {
  const g =
    shape === 'box' ? new THREE.BoxGeometry(1, 1, 1)
    : shape === 'cone' ? new THREE.ConeGeometry(0.5, 1, 8)
    : new THREE.ConeGeometry(0.62, 1, 4).rotateY(Math.PI / 4);
  return g.translate(0, 0.5, 0); // base on the ground
}

interface Piece {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
}

/** Placeholder pieces of one object: per blocked tile (forests, mountain ranges) or one block over the footprint. */
export function placeholderPieces(o: MapObject, cfg: { height: number; perTile?: boolean }): Piece[] {
  const tiles = templateTiles(o.template);
  const blocked = tiles.filter((t) => t.blocked);
  const used = blocked.length ? blocked : tiles;
  const rng = createRng(seedOf(o.x, o.y, o.z, o.template.objClass, o.template.objSubclass));
  if (cfg.perTile) {
    return used.map((t) => {
      const s = rng.range(0.75, 1.05);
      return {
        x: o.x + t.dx + 0.5 + rng.range(-0.12, 0.12),
        z: o.y + t.dy + 0.5 + rng.range(-0.12, 0.12),
        w: 0.85 * s,
        d: 0.85 * s,
        h: cfg.height * s,
        rot: rng.range(0, Math.PI * 2),
      };
    });
  }
  let minDx = 0;
  let minDy = 0;
  for (const t of used) {
    minDx = Math.min(minDx, t.dx);
    minDy = Math.min(minDy, t.dy);
  }
  const w = 1 - minDx;
  const d = 1 - minDy;
  return [{ x: o.x + 1 - w / 2, z: o.y + 1 - d / 2, w: w * 0.9, d: d * 0.9, h: cfg.height, rot: 0 }];
}

/** Every upright object as an instanced placeholder; other heroes as a figure in the player's colour. */
export const placeholderLayer: Layer = async (ctx: LayerContext) => {
  const d = new Disposer();
  const materials = d.add(new MaterialLibrary());
  const group = new THREE.Group();
  const batches = new Map<string, { shape: Shape; color: string; pieces: Piece[] }>();
  const objs = uprightObjects(ctx);
  for (const o of objs) {
    const cfg = PLACEHOLDER[objectCategory(o.template.objClass)] ?? OTHER;
    const key = `${cfg.shape}|${cfg.color}`;
    let b = batches.get(key);
    if (!b) batches.set(key, (b = { shape: cfg.shape, color: cfg.color, pieces: [] }));
    for (const p of placeholderPieces(o, cfg)) {
      if (Math.hypot(p.x - ctx.cx, p.z - ctx.cz) < 0.6) continue; // the viewer stands inside it (town gate)
      b.pieces.push(p);
    }
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let instances = 0;
  for (const b of batches.values()) {
    if (!b.pieces.length) continue;
    const mesh = new THREE.InstancedMesh(d.add(unitGeometry(b.shape)), materials.get('placeholder', b.color), b.pieces.length);
    b.pieces.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(p.w, p.h, p.d));
      mesh.setMatrixAt(i, m);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    instances += b.pieces.length;
  }
  const heroes = otherHeroes(ctx);
  if (heroes.length) {
    const body = d.add(new THREE.CylinderGeometry(0.22, 0.3, 1.3, 10).translate(0, 0.65, 0));
    for (const h of heroes) {
      const mesh = new THREE.Mesh(body, materials.get('placeholder', PLAYER_COLORS[h.owner] ?? '#cccccc'));
      mesh.position.set(h.x + 0.5, 0, h.y + 0.5);
      group.add(mesh);
    }
  }
  return { object: group, dispose: () => d.dispose(), stats: { objekty: objs.length, placeholdery: instances } };
};
