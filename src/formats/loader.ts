import { maybeGunzip } from './decompress.ts';
import { LoadError } from './errors.ts';
import { H3M_VERSION, isH3mVersion, MAX_HOTA_REVISION, parseH3m } from './h3m.ts';
import { looksLikeSave, parseH3Save } from './h3save.ts';
import { FH2_VERIFIED_VERSIONS, looksLikeFh2Save, parseFh2Save, readFh2Header } from './fh2save.ts';
import { looksLikeH2Save, parseH2Save } from './h2save.ts';
import { looksLikeMp2, MP2_OBJ, parseMp2 } from './mp2.ts';
import { ACTION, h2ObjectClass, isRemovableType } from './mp2objects.ts';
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
      try {
        world = await parseFh2Save(data);
      } catch (err) {
        // an unverified save version that fails gets its own advice; a verified one is just corrupt
        let version: number | undefined;
        try {
          version = readFh2Header(data).version;
        } catch {
          version = undefined;
        }
        if (version !== undefined && !FH2_VERIFIED_VERSIONS.includes(version)) throw new LoadError('fh2-version', fileName, `formát ${version}`);
        throw err;
      }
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
 * Combines a savegame (terrain + current hero positions) with the original map (objects). HoMM3 saves bring their own
 * objects; HoMM2 saves (fheroes2, original) take the map's objects, drop those whose tile lost them (picked up,
 * defeated) and resolve random ones by the save's sprite, and take roads and streams from the map.
 */
export function mergeSaveWithMap(save: World, map: World): World {
  const sameSize = save.size === map.size && save.levels === map.levels;
  const notes = [...save.notes];
  if (!sameSize) notes.push(`Pozor: mapa ${map.size}×${map.size} neodpovídá savu ${save.size}×${save.size}, objekty nepoužity.`);
  const tilesFound = save.notes.some((n) => n.startsWith('Dlaždice nalezeny'));
  let tiles = tilesFound || !sameSize ? save.tiles : map.tiles;
  let mapObjects = map.objects;
  if (sameSize && save.h2Tiles) {
    // roads, streams and the terrain sprites' mirroring come from the map (the original save keeps no flags)
    tiles = [tiles[0].map((t, i) => ({ ...t, road: map.tiles[0][i].road, river: map.tiles[0][i].river, mirror: map.tiles[0][i].mirror })), ...tiles.slice(1)];
    const before = mapObjects.length;
    mapObjects = h2ObjectsInSave(mapObjects, save.h2Tiles, save.size);
    if (before > mapObjects.length) notes.push(`Ze savu: ${before - mapObjects.length} objektů sebráno nebo poraženo.`);
  }
  return {
    ...save,
    tiles,
    objects: save.objects.length ? save.objects : sameSize ? withOwners(mapObjects, save.owners) : [],
    heroes: save.heroes.length ? save.heroes : map.heroes,
    ...(sameSize && map.h2Ground ? { h2Ground: map.h2Ground } : {}),
    notes: [
      ...notes,
      save.objects.length
        ? `Mapa "${map.name}" není potřeba: terén i objekty jsou ze savu.`
        : `Objekty převzaty z mapy "${map.name}" (${map.objects.length}).`,
    ],
  };
}

/**
 * HoMM2 map objects against a save's tiles: a pick-up or guard whose action tile no longer holds an action object (or
 * holds a hero, who stands there only after taking it) is gone; one still there takes the class from the save's sprite
 * (a random resource or monster is a concrete one by now).
 */
/** A hero on a tile in saves of the original HoMM2 (fheroes2 uses 183; 170 is its never-used mermaid type). */
const H2_ORIGINAL_HERO = 170;

export function h2ObjectsInSave(objects: MapObject[], h2Tiles: NonNullable<World['h2Tiles']>, size: number): MapObject[] {
  const out: MapObject[] = [];
  for (const o of objects) {
    if (!o.h2 || !isRemovableType(o.h2.type)) {
      out.push(o);
      continue;
    }
    const t = h2Tiles[o.h2.y * size + o.h2.x];
    if (!t || t.type < ACTION || t.type === MP2_OBJ.HERO || t.type === H2_ORIGINAL_HERO) continue;
    if (t.type === o.h2.type) {
      out.push(o);
      continue;
    }
    const cls = h2ObjectClass(t.type, t.icn, t.frame);
    if (!cls) {
      out.push(o);
      continue;
    }
    // the sprite on the action tile is the resolved one (2D look)
    const dx = o.h2.x - o.x;
    const dy = o.h2.y - o.y;
    const h2Parts = o.template.h2Parts?.map((p) => (!p.top && p.dx === dx && p.dy === dy && p.layer <= 1 ? { ...p, icn: t.icn, frame: t.frame } : p));
    out.push({ ...o, template: { ...o.template, objClass: cls.cls, objSubclass: cls.sub, ...(h2Parts ? { h2Parts } : {}) }, h2: { ...o.h2, type: t.type } });
  }
  return out;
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
