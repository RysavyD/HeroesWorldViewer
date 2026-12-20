/**
 * What the town interior shows (M8): faction, built buildings, owner colour. From a town of the map or the save
 * (`TownInfo`), from the gallery or from a shared link `#t1=` (T113). No DOM.
 */
import { normalizeBuildings } from './townbuildings.ts';
import type { TownInfo } from './world.ts';

export interface InteriorSpec {
  /** HoMM3 faction 0–11. */
  faction: number;
  /** Built buildings in the game's order, normalized (lower levels included). */
  buildings: number[];
  /** Owner colour 0–7, 255 = nobody. */
  owner?: number;
  /** Map position of the town (for the way back out); not part of the shared link. */
  at?: { x: number; y: number; z: number };
}

/** Number of HoMM3 factions with an interior (SoD 8, conflux, HotA cove, factory, bulwark). */
export const INTERIOR_FACTIONS = 12;

/**
 * Faction of a random town whose faction the map leaves open (T108): deterministic from the position, among the
 * nine classic factions — the same town always looks the same.
 */
export function randomTownFaction(x: number, y: number, z: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(z + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) % 9;
}

export function interiorFromTown(town: TownInfo, at: { x: number; y: number; z: number }, owner?: number): InteriorSpec {
  const faction = town.faction !== undefined && town.faction < INTERIOR_FACTIONS ? town.faction : randomTownFaction(at.x, at.y, at.z);
  const raw = town.buildings ?? fallbackBuildings(town);
  return { faction, buildings: normalizeBuildings(faction, raw), owner, at };
}

/** Old data without the building list: what the compact info says (fort, capitol, mage guild) plus the defaults. */
function fallbackBuildings(t: TownInfo): number[] {
  const b = [5, 10, 30];
  if (t.fort) b.push(6 + t.fort);
  if (t.capitol) b.push(13);
  if (t.mageGuild) b.push(t.mageGuild - 1);
  return b;
}
