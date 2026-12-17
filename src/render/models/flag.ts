/**
 * Owner flags (T40, T57): a pole with a cloth that flies the owner's colour (`flag` material, tinted per player).
 * Small and shared by the building generators and the object layer (stand-alone flags of owned objects whose model or
 * sprite has none — sprites leave the flag area transparent), so it stays out of the lazy model chunks.
 */
import { PlaneGeometry, type BufferGeometry } from 'three';
import { parts, tube } from './geom.ts';
import type { MaterialKey, ModelParts } from './types.ts';

/** Segments of the cloth along its length (the wind in T58 bends it). */
export const FLAG_SEGMENTS = 4;

/** Flag on a pole standing at (x, y, z): pole `metal`, cloth `flag` (attribute-free, merged by the callers). */
export function flag(x: number, y: number, z: number, size: number, high: boolean): [BufferGeometry, MaterialKey][] {
  const pole = tube([x, y, z], [x, y + size * 1.6, z], size * 0.04, size * 0.03, high ? 5 : 3);
  const cloth = new PlaneGeometry(size * 0.8, size * 0.5, high ? FLAG_SEGMENTS : 1, 1);
  const pos = cloth.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + size * 0.4) / (size * 0.8);
    pos.setZ(i, Math.sin(u * Math.PI * 1.5) * size * 0.06 * u);
  }
  cloth.computeVertexNormals();
  cloth.translate(x + size * 0.4, y + size * 1.35, z);
  return [[pole, 'metal'], [cloth, 'flag']];
}

/** Stand-alone owner flag with its pole at the origin. */
export function ownerFlag(size = 0.7): ModelParts {
  return parts(flag(0, 0, 0, size, true));
}
