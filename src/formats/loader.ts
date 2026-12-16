import { maybeGunzip } from './decompress.ts';
import { isH3mVersion, parseH3m } from './h3m.ts';
import { looksLikeSave, parseH3Save } from './h3save.ts';
import type { World } from '../model/world.ts';

/** Loads a .h3m map or a HoMM3 savegame (any extension) and returns the world. */
export async function loadWorldFile(fileName: string, raw: Uint8Array): Promise<World> {
  const { data, warning } = await maybeGunzip(raw);
  const notes = warning ? [warning] : [];
  const version = data.length >= 4 ? data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24) : -1;

  let world: World;
  if (looksLikeSave(data)) {
    world = parseH3Save(data).world;
  } else if (isH3mVersion(version)) {
    world = parseH3m(data);
  } else if (/\.(gm\d|cgm|tgm)$/i.test(fileName)) {
    world = parseH3Save(data).world;
  } else {
    throw new Error(`${fileName}: neznámý formát (prvních 8 bajtů: ${hex(data.subarray(0, 8))})`);
  }
  world.notes.unshift(...notes);
  return world;
}

/**
 * Combines a savegame (terrain + current hero positions) with the original map (objects).
 * Objects that were picked up during the game will still be shown — the savegame object list is not
 * decoded yet.
 */
export function mergeSaveWithMap(save: World, map: World): World {
  const sameSize = save.size === map.size && save.levels === map.levels;
  const notes = [...save.notes];
  if (!sameSize) notes.push(`Pozor: mapa ${map.size}×${map.size} neodpovídá savu ${save.size}×${save.size}, objekty nepoužity.`);
  const tilesFound = save.notes.some((n) => n.startsWith('Dlaždice nalezeny'));
  return {
    ...save,
    tiles: tilesFound || !sameSize ? save.tiles : map.tiles,
    objects: save.objects.length ? save.objects : sameSize ? map.objects : [],
    heroes: save.heroes.length ? save.heroes : map.heroes,
    notes: [
      ...notes,
      save.objects.length
        ? `Mapa "${map.name}" není potřeba: terén i objekty jsou ze savu.`
        : `Objekty převzaty z mapy "${map.name}" (${map.objects.length}).`,
    ],
  };
}

function hex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');
}
