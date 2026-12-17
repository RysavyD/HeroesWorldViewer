/**
 * What is on a map tile — for the top-down debug view (tooltip, overlays). No DOM, tested in Node.
 */
import { describeObject, isHiddenClass } from './h3objects.ts';
import { PLAYER_NAMES, templateTiles, tileAt, type MapObject, type World } from './world.ts';

/** Czech terrain names; rough is „hrbolatina“ so that „pustina“ stays for the HotA wasteland (T81, check in the game: T82). */
export const TERRAIN_NAMES = ['hlína', 'písek', 'tráva', 'sníh', 'bažina', 'hrbolatina', 'podzemí', 'láva', 'voda', 'skála', 'vysočina', 'pustina'];
export const RIVER_NAMES = ['', 'čistá řeka', 'ledová řeka', 'bahnitá řeka', 'lávová řeka'];
export const ROAD_NAMES = ['', 'hliněná cesta', 'štěrková cesta', 'dlážděná cesta'];

/** One object covering one tile. */
export interface TileHit {
  index: number;
  object: MapObject;
  blocked: boolean;
  visitable: boolean;
  /** This tile is the object's anchor (bottom-right of the sprite). */
  anchor: boolean;
}

/** Objects per tile of one level, from template masks (`templateTiles`). */
export class TileIndex {
  private hits = new Map<number, TileHit[]>();
  readonly world: World;
  readonly z: number;

  constructor(world: World, z: number) {
    this.world = world;
    this.z = z;
    world.objects.forEach((object, index) => {
      if (object.z !== z) return;
      for (const t of templateTiles(object.template)) {
        const x = object.x + t.dx;
        const y = object.y + t.dy;
        if (x < 0 || y < 0 || x >= world.size || y >= world.size) continue;
        const key = y * world.size + x;
        let list = this.hits.get(key);
        if (!list) this.hits.set(key, (list = []));
        list.push({ index, object, blocked: t.blocked, visitable: t.visitable, anchor: t.dx === 0 && t.dy === 0 });
      }
    });
  }

  at(x: number, y: number): TileHit[] {
    if (x < 0 || y < 0 || x >= this.world.size || y >= this.world.size) return [];
    return this.hits.get(y * this.world.size + x) ?? [];
  }

  /** Every tile with at least one object, for overlays. */
  *tiles(): Generator<{ x: number; y: number; hits: TileHit[] }> {
    for (const [key, hits] of this.hits) yield { x: key % this.world.size, y: Math.floor(key / this.world.size), hits };
  }
}

export interface DescribeOptions {
  /** True for classes the 3D look shows as a placeholder (no model yet, T30); marks them in the text. */
  needsFallback?: (cls: number, sub: number) => boolean;
}

/** Tooltip text for a tile: coordinates, terrain, river/road, objects and heroes. */
export function describeTile(index: TileIndex, x: number, y: number, opts: DescribeOptions = {}): string[] {
  const { world, z } = index;
  const t = tileAt(world, x, y, z);
  if (!t) return [];
  const ground = [TERRAIN_NAMES[t.terrain] ?? `terén ${t.terrain}`, RIVER_NAMES[t.river], ROAD_NAMES[t.road]].filter(Boolean).join(', ');
  const lines = [`${x}, ${y}, ${z} — ${ground}`];
  for (const h of index.at(x, y)) {
    const tpl = h.object.template;
    const flags = [h.anchor && 'kotva', h.visitable && 'vstup', h.blocked && 'blok'].filter(Boolean).join(', ');
    const where = h.anchor ? '' : ` @${h.object.x},${h.object.y}`;
    const hidden = isHiddenClass(tpl.objClass) ? ' (skrytý)' : '';
    const owner = h.object.owner === undefined ? '' : ` — vlastník: ${PLAYER_NAMES[h.object.owner] ?? 'nikdo'}`;
    const fallback = opts.needsFallback?.(tpl.objClass, tpl.objSubclass) ? ' — 3D: bez modelu (zástupný tvar)' : '';
    lines.push(`${describeObject(tpl.objClass, tpl.objSubclass)}${hidden}${owner} — ${tpl.defName}, třída ${tpl.objClass}/${tpl.objSubclass}${where} [${flags}]${fallback}`);
  }
  for (const h of world.heroes) {
    if (h.x === x && h.y === y && h.z === z) lines.push(`Hrdina ${h.name} (${PLAYER_NAMES[h.owner] ?? 'bez hráče'})`);
  }
  return lines;
}
