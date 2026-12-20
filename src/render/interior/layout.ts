/**
 * Layout of the town interior (M8, T110): a round square with the camera in the middle, buildings in two rings around
 * it, walls by the fortification level behind them and the gate in the south (behind the camera at yaw 0).
 * No DOM — testable in Node.
 *
 * Units are tiles as in the adventure map (1 unit ≈ a small house), so the models share materials and proportions
 * with the rest of the 3D view. Angles: degrees clockwise from north (yaw convention, `view.ts`): position
 * x = sin θ · r, z = −cos θ · r around the centre.
 *
 * Every building type has a fixed slot (decision 2026-12-20): adding a building never moves the others, an upgrade
 * replaces the model in the same slot. Tall buildings stand in the outer ring, behind the lower civic ones.
 */
import type { SlotKey } from '../../model/townbuildings.ts';

export interface Slot {
  key: SlotKey;
  /** Degrees clockwise from north. */
  angle: number;
  /** Distance of the footprint centre from the camera. */
  dist: number;
  /** Footprint along the ring (w) and towards the centre (d), max height — the model must fit (`fitToFootprint`). */
  w: number;
  d: number;
  h: number;
}

/** Inner ring (civic buildings) and outer ring (dwellings, grail, hordes); walls behind them. */
export const RING = { inner: 12, outer: 21, walls: 29, square: 7.5, gateHalf: 2.2 } as const;

/**
 * Fixed slots. The hall faces the camera at yaw 0 (north), the gate is at 180°, the fountain between the camera and
 * the gate (`FOUNTAIN`). The ship moors at the shipyard.
 */
export const SLOTS: Slot[] = [
  { key: 'hall', angle: 0, dist: RING.inner + 1, w: 7, d: 5.5, h: 8 },
  { key: 'tavern', angle: 38, dist: RING.inner, w: 4.6, d: 4, h: 4.5 },
  { key: 'market', angle: 72, dist: RING.inner, w: 5, d: 4.2, h: 4 },
  { key: 'silo', angle: 106, dist: RING.inner, w: 4, d: 4, h: 4.5 },
  { key: 'special2', angle: 140, dist: RING.inner, w: 4.6, d: 4.2, h: 5.5 },
  { key: 'guild', angle: -38, dist: RING.inner, w: 4.4, d: 4.4, h: 9 },
  { key: 'smith', angle: -72, dist: RING.inner, w: 4.2, d: 4, h: 4 },
  { key: 'special1', angle: -106, dist: RING.inner, w: 4.6, d: 4.2, h: 5.5 },
  { key: 'special3', angle: -140, dist: RING.inner, w: 4.6, d: 4.2, h: 5.5 },
  // outer ring between the civic buildings, so it shows through their gaps
  { key: 'grail', angle: 0, dist: RING.outer + 2, w: 7.5, d: 6.5, h: 13 },
  { key: 'dwelling1', angle: -157, dist: RING.outer, w: 7.5, d: 6, h: 6.5 },
  { key: 'dwelling2', angle: -123, dist: RING.outer, w: 7.5, d: 6, h: 7 },
  { key: 'dwelling3', angle: -89, dist: RING.outer, w: 7.5, d: 6, h: 7.5 },
  { key: 'dwelling4', angle: -55, dist: RING.outer, w: 7.5, d: 6, h: 8 },
  { key: 'dwelling5', angle: -19, dist: RING.outer, w: 7.5, d: 6.5, h: 9 },
  { key: 'dwelling6', angle: 19, dist: RING.outer, w: 7.5, d: 6.5, h: 9.5 },
  { key: 'dwelling7', angle: 55, dist: RING.outer, w: 8.5, d: 7, h: 11 },
  { key: 'horde1', angle: 89, dist: RING.outer, w: 7, d: 5.5, h: 6.5 },
  { key: 'horde2', angle: 123, dist: RING.outer, w: 7, d: 5.5, h: 6.5 },
  // no faction has both a fourth special building and a shipyard: they share the slot
  { key: 'special4', angle: 157, dist: RING.outer, w: 7, d: 5.5, h: 7 },
  { key: 'shipyard', angle: 157, dist: RING.outer, w: 7, d: 5.5, h: 6 },
  { key: 'ship', angle: 140, dist: RING.outer + 4.5, w: 4, d: 4.5, h: 5 },
];

const BY_KEY = new Map(SLOTS.map((s) => [s.key, s]));

export function slotOf(key: SlotKey): Slot | undefined {
  return BY_KEY.get(key);
}

/** Fountain (or a statue) between the camera and the gate. */
export const FOUNTAIN = { angle: 180, dist: 3.6, r: 1.6 } as const;

/** Position of a point at angle θ (deg, clockwise from north) and distance r around (cx, cz). */
export function polar(angle: number, r: number, cx = 0, cz = 0): { x: number; z: number } {
  const a = (angle * Math.PI) / 180;
  return { x: cx + Math.sin(a) * r, z: cz - Math.cos(a) * r };
}

/**
 * Rotation (around +Y, radians) that turns a model's front (+Z, local south) towards the centre of the square
 * when it stands at angle θ.
 */
export function facingCentre(angle: number): number {
  // a model at θ = 0 (north) must face south (+Z): no rotation; at θ = 90 (east) it faces west: −90°
  return (-angle * Math.PI) / 180;
}

export interface WallSpec {
  /** 0 none (a low fence), 1 fort, 2 citadel, 3 castle. */
  level: number;
  radius: number;
  height: number;
  thickness: number;
  /** Towers along the ring (angles), none for a fort. */
  towers: number[];
  towerRadius: number;
  towerHeight: number;
  /** Gate opening half-angle at 180° (degrees). */
  gateHalfAngle: number;
}

/** Walls by the fortification level: higher and with more towers (citadel, castle), a keep tower for the castle. */
export function wallSpec(fort: number): WallSpec {
  const level = Math.max(0, Math.min(3, Math.round(fort)));
  const radius = RING.walls;
  const gateHalfAngle = (Math.atan(RING.gateHalf / radius) * 180) / Math.PI;
  const height = [0.7, 2.2, 2.8, 3.4][level];
  const thickness = [0.15, 0.7, 0.9, 1.1][level];
  const count = [0, 0, 6, 10][level];
  const towers: number[] = [];
  for (let i = 0; i < count; i++) towers.push(180 + ((i + 1) * 360) / (count + 1) - 0); // evenly, none in the gate
  if (level >= 1) towers.push(180 - gateHalfAngle - 3, 180 + gateHalfAngle + 3); // gate towers
  return { level, radius, height, thickness, towers: towers.map((a) => ((a % 360) + 360) % 360), towerRadius: [0, 1.2, 1.4, 1.7][level], towerHeight: height * (level >= 3 ? 1.9 : 1.55), gateHalfAngle };
}

/** Radius of the built area (the fog is complete there) and of the stylized surroundings. */
export const INTERIOR_RADIUS = 80;

/** Eye height inside: a rider on the square sees over the civic buildings to the dwellings behind them. */
export const INTERIOR_EYE = 1.8;
