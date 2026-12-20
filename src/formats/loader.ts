import { maybeGunzip } from './decompress.ts';
import { LoadError } from './errors.ts';
import { H3M_VERSION, isH3mVersion, MAX_HOTA_REVISION, parseH3m } from './h3m.ts';
import { looksLikeSave, parseH3Save } from './h3save.ts';
import { looksLikeFh2Save, parseFh2Save } from './fh2save.ts';
import { looksLikeH2Save, parseH2Save } from './h2save.ts';
import { looksLikeMp2, parseMp2 } from './mp2.ts';
import { templateTiles, type MapObject, type World } from '../model/world.ts';

/** Loads a .h3m map or a HoMM3 savegame (any extension) and returns the world; failures are `LoadError` (T75). */
export async function loadWorldFile(fileName: string, raw: Uint8Array): Promise<World> {
  if (!raw.length) throw new LoadError('empty', fileName);
  if (/\.h3c$/i.test(fileName)) throw new LoadError('campaign', fileName);
  let data: Uint8Array;
  let warning: string | undefined;
  try {
    ({ data, warning } = await maybeGunzip(raw));
  } catch (err) {
    throw new LoadError('corrupt', fileName, (err as Error).message);
  }
  const notes = warning ? [warning] : [];
  const version = data.length >= 4 ? data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24) : -1;

  let world: World;
  try {
    if (looksLikeMp2(data)) {
      world = parseMp2(data);
    } else if (looksLikeFh2Save(data)) {
      world = await parseFh2Save(data);
    } else if (looksLikeH2Save(data)) {
      world = parseH2Save(data);
    } else if (looksLikeSave(data)) {
      world = saveWorld(parseH3Save(data), fileName);
    } else if (version === H3M_VERSION.HotA) {
      // HotA maps up to MAX_HOTA_REVISION (T79); a newer revision gets its own advice (T89)
      try {
        world = parseH3m(data);
      } catch (err) {
        const rev = /HotA map revision (\d+) is newer/.exec((err as Error).message);
        if (rev) throw new LoadError('hota-revision', fileName, `revize ${rev[1]}, umíme ≤ ${MAX_HOTA_REVISION}`);
        throw err;
      }
    } else if (version === H3M_VERSION.WoG) {
      throw new LoadError('wog-map', fileName);
    } else if (isH3mVersion(version)) {
      world = parseH3m(data);
    } else if (/\.(gm\d|cgm|tgm)$/i.test(fileName)) {
      world = saveWorld(parseH3Save(data), fileName);
    } else {
      throw new LoadError('unknown-format', fileName, `prvních 8 bajtů: ${hex(data.subarray(0, 8))}`);
    }
  } catch (err) {
    if (err instanceof LoadError) throw err;
    throw new LoadError('corrupt', fileName, (err as Error).message);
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
    objects: save.objects.length ? save.objects : sameSize ? withOwners(map.objects, save.owners) : [],
    heroes: save.heroes.length ? save.heroes : map.heroes,
    notes: [
      ...notes,
      save.objects.length
        ? `Mapa "${map.name}" není potřeba: terén i objekty jsou ze savu.`
        : `Objekty převzaty z mapy "${map.name}" (${map.objects.length}).`,
    ],
  };
}

/** Owners from a save (by entrance tile) onto the map's objects; objects not listed keep the map's owner. */
function withOwners(objects: MapObject[], owners: World['owners']): MapObject[] {
  if (!owners?.length) return objects;
  const at = new Map(owners.map((o) => [`${o.x},${o.y},${o.z}`, o.owner]));
  return objects.map((o) => {
    for (const t of templateTiles(o.template)) {
      if (!t.visitable) continue;
      const owner = at.get(`${o.x + t.dx},${o.y + t.dy},${o.z}`);
      if (owner !== undefined) return { ...o, owner };
    }
    return o;
  });
}

/** A save where neither the terrain nor any hero was found is unusable even with its map: report it as corrupt. */
function saveWorld({ world, scan }: ReturnType<typeof parseH3Save>, fileName: string): World {
  if (scan.tileOffset === undefined && !world.heroes.length) throw new LoadError('corrupt', fileName, 'v savu se nenašel terén ani hrdinové');
  return world;
}

function hex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');
}
