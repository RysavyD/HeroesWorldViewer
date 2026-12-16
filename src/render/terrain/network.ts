/**
 * Course of roads and rivers through the tiles (T33). In the map each tile only says "road of type N here"
 * (plus a sprite frame); the 3D terrain needs a continuous line, so we connect centres of neighbouring tiles
 * of the same network. Pure function, tested in tests/terrain-network.test.ts.
 *
 * Diagonal links are only used where the corner is not already joined by two orthogonal links, so a road
 * turning a corner does not get a triangle.
 */
import { tileAt, type World } from '../../model/world.ts';
import type { TileRect } from './heightmap.ts';

export type NetworkKind = 'road' | 'river';

/** Roads are drawn half a tile lower than their tile in HoMM3 (see `ground.ts`), rivers are not. */
export const NETWORK_OFFSET: Record<NetworkKind, number> = { road: 0.5, river: 0 };

export interface Segment {
  /** World coordinates of both ends (tile centres, roads shifted by NETWORK_OFFSET). */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Road type (1 dirt, 2 gravel, 3 cobblestone) or river type (1 clear, 2 icy, 3 muddy, 4 lava). */
  type: number;
}

/** Segments of the network in `rect` (plus 1 tile around, so lines run on past the edge). */
export function networkSegments(world: World, rect: TileRect, kind: NetworkKind): Segment[] {
  const typeAt = (x: number, y: number) => {
    const t = tileAt(world, x, y, rect.z);
    return t ? (kind === 'road' ? t.road : t.river) : 0;
  };
  const off = NETWORK_OFFSET[kind];
  const out: Segment[] = [];
  for (let y = rect.y0 - 1; y <= rect.y0 + rect.h; y++) {
    for (let x = rect.x0 - 1; x <= rect.x0 + rect.w; x++) {
      const type = typeAt(x, y);
      if (!type) continue;
      const cx = x + 0.5;
      const cz = y + 0.5 + off;
      let links = 0;
      const link = (dx: number, dy: number) => {
        out.push({ ax: cx, az: cz, bx: cx + dx, bz: cz + dy, type });
        links++;
      };
      // each undirected link once: east, south, south-east, south-west
      if (typeAt(x + 1, y)) link(1, 0);
      if (typeAt(x, y + 1)) link(0, 1);
      if (typeAt(x + 1, y + 1) && !typeAt(x + 1, y) && !typeAt(x, y + 1)) link(1, 1);
      if (typeAt(x - 1, y + 1) && !typeAt(x - 1, y) && !typeAt(x, y + 1)) link(-1, 1);
      // a lonely tile (or one only linked from the north/west) still needs something to draw
      const linkedFromBefore = typeAt(x - 1, y) || typeAt(x, y - 1) || (typeAt(x - 1, y - 1) && !typeAt(x - 1, y) && !typeAt(x, y - 1)) || (typeAt(x + 1, y - 1) && !typeAt(x + 1, y) && !typeAt(x, y - 1));
      if (!links && !linkedFromBefore) out.push({ ax: cx, az: cz, bx: cx, bz: cz, type });
    }
  }
  return out;
}

/** Distance from point (px, pz) to a segment. */
export function segmentDistance(s: Segment, px: number, pz: number): number {
  const dx = s.bx - s.ax;
  const dz = s.bz - s.az;
  const len2 = dx * dx + dz * dz;
  const t = len2 ? Math.min(1, Math.max(0, ((px - s.ax) * dx + (pz - s.az) * dz) / len2)) : 0;
  return Math.hypot(px - (s.ax + t * dx), pz - (s.az + t * dz));
}
