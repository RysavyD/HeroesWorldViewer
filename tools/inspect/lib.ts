/**
 * Pure functions behind `npm run inspect` (no fs, no process) — tested in tests/inspect.test.ts.
 * The CLI in tools/inspect.ts only reads files and prints what these return.
 */
import { maybeGunzip } from '../../src/formats/decompress.ts';
import { H3M_VERSION, isH3mVersion, parseH3mDetailed } from '../../src/formats/h3m.ts';
import { looksLikeSave, parseH3Save } from '../../src/formats/h3save.ts';
import { looksLikeMp2, parseMp2 } from '../../src/formats/mp2.ts';
import { OBJ, describeObject, objectCategory, objectClass, type ObjectCategory } from '../../src/model/h3objects.ts';
import { templateFootprint, templateTiles, type ObjectTemplate, type World } from '../../src/model/world.ts';

export type Status = 'OK' | 'FAIL' | 'SKIP';

export interface FileReport {
  file: string;
  status: Status;
  /** Why it failed / was skipped. */
  reason?: string;
  kind?: 'h3m' | 'save' | 'campaign' | 'mp2';
  version?: string;
  size?: number;
  levels?: number;
  name?: string;
  templates?: number;
  objects?: number;
  heroes?: number;
  /** Bytes after the object list (events + padding). Suspicious when large. */
  trailing?: number;
  notes: string[];
}

export interface LoadedFile {
  report: FileReport;
  world?: World;
}

/** Above this many unread bytes after the objects the parser most likely lost its way. */
export const SUSPICIOUS_TRAILING = 64 * 1024;

const VERSION_NAMES: Record<number, string> = Object.fromEntries(Object.entries(H3M_VERSION).map(([k, v]) => [v, k]));

/** Parses one map / save and reports what happened; never throws. */
export async function inspectBytes(file: string, raw: Uint8Array, opts: { strict?: boolean } = {}): Promise<LoadedFile> {
  const report: FileReport = { file, status: 'OK', notes: [] };
  if (/\.h3c$/i.test(file)) {
    return { report: { ...report, status: 'SKIP', kind: 'campaign', reason: 'kampaň (.h3c) zatím nepodporujeme' } };
  }
  try {
    const { data, warning } = await maybeGunzip(raw);
    if (warning) report.notes.push(warning);
    if (looksLikeSave(data)) {
      const { world, scan } = parseH3Save(data);
      const saveReport: FileReport = { ...report, ...worldSummary(world), kind: 'save', version: scan.heroLayout ?? 'save', notes: [...report.notes, ...world.notes] };
      // No heroes = the heuristics did not recognise the layout (e.g. a HotA save) — the rest is guesswork.
      if (world.heroes.length === 0) return { report: { ...saveReport, status: 'SKIP', reason: 'save: pole hrdinů nenalezeno (HotA?)' } };
      return { report: saveReport, world };
    }
    if (looksLikeMp2(data)) {
      const world = parseMp2(data);
      return { report: { ...report, ...worldSummary(world), kind: 'mp2', version: 'HoMM2', notes: [...report.notes, ...world.notes] }, world };
    }
    const v = data.length >= 4 ? (data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24)) >>> 0 : -1;
    if (!isH3mVersion(v)) {
      return { report: { ...report, status: 'SKIP', reason: `neznámý formát (verze 0x${v.toString(16)})` } };
    }
    const res = parseH3mDetailed(data, { strict: opts.strict });
    const trailing = res.length - res.endOffset;
    const notes = [...report.notes, ...res.world.notes];
    if (trailing > SUSPICIOUS_TRAILING) notes.push(`za objekty zbývá podezřele mnoho dat: ${trailing} B`);
    return {
      report: {
        ...report,
        ...worldSummary(res.world),
        kind: 'h3m',
        version: res.hotaRevision !== undefined ? `HotA r${res.hotaRevision}` : VERSION_NAMES[v],
        templates: new Set(res.world.objects.map((o) => o.template)).size,
        trailing,
        notes,
      },
      world: res.world,
    };
  } catch (err) {
    return { report: { ...report, status: 'FAIL', reason: (err as Error).message } };
  }
}

function worldSummary(w: World) {
  return { name: w.name, size: w.size, levels: w.levels, objects: w.objects.length, heroes: w.heroes.length };
}

/** One line per file: `OK   SoD   72×72×2  objektů 1930  hrdinů 7  file`. */
export function formatReport(r: FileReport): string {
  const dims = r.size ? `${r.size}×${r.size}×${r.levels}` : '';
  const counts = r.status === 'OK' ? `objektů ${String(r.objects).padStart(5)}  hrdinů ${String(r.heroes).padStart(3)}` : (r.reason ?? '');
  return `${r.status.padEnd(4)} ${(r.version ?? '').padEnd(5)} ${dims.padEnd(10)} ${counts}  ${r.file}`;
}

export function summarize(reports: FileReport[]): { ok: number; fail: number; skip: number; text: string } {
  const ok = reports.filter((r) => r.status === 'OK').length;
  const fail = reports.filter((r) => r.status === 'FAIL').length;
  const skip = reports.filter((r) => r.status === 'SKIP').length;
  return { ok, fail, skip, text: `${reports.length} souborů: ${ok} OK, ${fail} FAIL, ${skip} SKIP` };
}

// ---------------------------------------------------------------- objects

export interface ObjectRow {
  index: number;
  x: number;
  y: number;
  z: number;
  def: string;
  cls: number;
  sub: number;
  category: ObjectCategory;
  name: string;
  w: number;
  h: number;
}

export interface ObjectFilter {
  cls?: number;
  /** Only objects whose anchor is within `r` tiles (Chebyshev) of x,y on level z. */
  near?: { x: number; y: number; z: number; r: number };
}

export function objectRows(world: World, filter: ObjectFilter = {}): ObjectRow[] {
  const rows: ObjectRow[] = [];
  world.objects.forEach((o, index) => {
    const t = o.template;
    if (filter.cls !== undefined && t.objClass !== filter.cls) return;
    const n = filter.near;
    if (n && (o.z !== n.z || Math.max(Math.abs(o.x - n.x), Math.abs(o.y - n.y)) > n.r)) return;
    const { w, h } = templateFootprint(t);
    rows.push({
      index,
      x: o.x,
      y: o.y,
      z: o.z,
      def: t.defName,
      cls: t.objClass,
      sub: t.objSubclass,
      category: objectCategory(t.objClass),
      name: describeObject(t.objClass, t.objSubclass),
      w,
      h,
    });
  });
  return rows;
}

export function formatObjectRows(rows: ObjectRow[]): string[] {
  return rows.map(
    (r) =>
      `#${String(r.index).padStart(4)}  ${`${r.x},${r.y},${r.z}`.padEnd(10)} ${String(r.cls).padStart(3)}/${String(r.sub).padEnd(3)} ` +
      `${r.def.padEnd(14)} ${`${r.w}×${r.h}`.padEnd(4)} ${r.category.padEnd(13)} ${r.name}`,
  );
}

// ---------------------------------------------------------------- templates

/**
 * Template masks as ASCII, rows top → bottom, columns left → right, cropped to the footprint.
 * `#` blocked, `V` visitable (entrance), `.` free; the anchor is the bottom-right character.
 */
export function templateAscii(t: ObjectTemplate): string[] {
  const { w, h } = templateFootprint(t);
  const grid = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  for (const tile of templateTiles(t)) {
    const row = h - 1 + tile.dy;
    const col = w - 1 + tile.dx;
    grid[row][col] = tile.visitable ? 'V' : tile.blocked ? '#' : '.';
  }
  return grid.map((r) => r.join(''));
}

export interface TemplateRow {
  def: string;
  cls: number;
  sub: number;
  name: string;
  count: number;
  ascii: string[];
}

/**
 * Templates actually used by objects, most used first. Maps often hold several template records that
 * differ only in allowed terrains — those are merged (same DEF, class, subtype and masks).
 */
export function templateRows(world: World): TemplateRow[] {
  const used = new Map<string, { t: ObjectTemplate; count: number }>();
  for (const o of world.objects) {
    const t = o.template;
    const key = [t.defName.toLowerCase(), t.objClass, t.objSubclass, ...t.passable, ...t.visitable].join(':');
    const e = used.get(key);
    if (e) e.count++;
    else used.set(key, { t, count: 1 });
  }
  return [...used.values()]
    .map(({ t, count }) => ({
      def: t.defName,
      cls: t.objClass,
      sub: t.objSubclass,
      name: describeObject(t.objClass, t.objSubclass),
      count,
      ascii: templateAscii(t),
    }))
    .sort((a, b) => b.count - a.count || a.def.localeCompare(b.def));
}

export function formatTemplateRows(rows: TemplateRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    out.push(`${r.def}  třída ${r.cls}/${r.sub} ${r.name}  ×${r.count}`);
    for (const line of r.ascii) out.push(`    ${line}`);
  }
  return out;
}

// ---------------------------------------------------------------- tiles

export type TileLayer = 'terrain' | 'river' | 'road' | 'mirror';
export const TILE_LAYERS: TileLayer[] = ['terrain', 'river', 'road', 'mirror'];

/** Terrain ids → characters: d s g * w r u l ~ # (dirt … rock). */
export const TERRAIN_CHARS = 'dsg*wrul~#';

/** ASCII map of one level; each row is prefixed with its y. */
export function tilesAscii(world: World, level = 0, layer: TileLayer = 'terrain'): string[] {
  const tiles = world.tiles[level];
  if (!tiles) throw new Error(`úroveň ${level} neexistuje (mapa má ${world.levels})`);
  const ch = (i: number): string => {
    const t = tiles[i];
    switch (layer) {
      case 'terrain':
        return TERRAIN_CHARS[t.terrain] ?? '?';
      case 'river':
        return t.river ? String(t.river) : '.';
      case 'road':
        return t.road ? String(t.road) : '.';
      case 'mirror':
        return t.mirror ? (t.mirror & 0xff).toString(16).slice(-1) : '.';
    }
  };
  const out: string[] = [];
  for (let y = 0; y < world.size; y++) {
    let row = '';
    for (let x = 0; x < world.size; x++) row += ch(y * world.size + x);
    out.push(`${String(y).padStart(3)} ${row}`);
  }
  return out;
}

// ---------------------------------------------------------------- stats (used by T9)

export interface StatRow {
  key: string;
  cls: number;
  sub?: number;
  name: string;
  category: ObjectCategory;
  count: number;
  maps: number;
}

export interface Stats {
  maps: number;
  objects: number;
  byClass: StatRow[];
  byDef: StatRow[];
}

/** Classes whose subtype changes the look a lot — counted per subtype. */
// HotA containers (139–146) are split by subtype too: one class mixes trees, rocks and buildings (T81)
const SUBTYPED = new Set<number>([OBJ.MINE, OBJ.RESOURCE, OBJ.TOWN, 139, 140, 141, 142, OBJ.HOTA_OBJECT_3, OBJ.HOTA_OBJECT_1, OBJ.HOTA_OBJECT_2]);

/** Object counts over many maps (hidden helpers left out), most frequent first. */
export function collectStats(worlds: World[]): Stats {
  const byClass = new Map<string, StatRow & { seen: Set<number> }>();
  const byDef = new Map<string, StatRow & { seen: Set<number> }>();
  let objects = 0;
  worlds.forEach((world, mapIdx) => {
    for (const o of world.objects) {
      const t = o.template;
      const category = objectCategory(t.objClass);
      if (category === 'hidden') continue;
      objects++;
      const sub = SUBTYPED.has(t.objClass) ? t.objSubclass : undefined;
      const add = (map: typeof byClass, key: string, name: string, s?: number) => {
        let row = map.get(key);
        if (!row) map.set(key, (row = { key, cls: t.objClass, sub: s, name, category, count: 0, maps: 0, seen: new Set() }));
        row.count++;
        if (!row.seen.has(mapIdx)) {
          row.seen.add(mapIdx);
          row.maps++;
        }
      };
      const name = sub === undefined ? objectClass(t.objClass).name : describeObject(t.objClass, sub);
      add(byClass, sub === undefined ? `${t.objClass}` : `${t.objClass}/${sub}`, name, sub);
      // HoMM2 objects (T94) are named by their sprite set, without the frame
      const def = t.defName.toLowerCase().replace(/\.def$/, '').replace(/^(h2:[a-z0-9_]+):\d+$/, '$1');
      add(byDef, def, def);
    }
  });
  const finish = (m: typeof byClass): StatRow[] =>
    [...m.values()].map(({ seen: _seen, ...row }) => row).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return { maps: worlds.length, objects, byClass: finish(byClass), byDef: finish(byDef) };
}

/** Markdown table with cumulative share (for docs/OBJECT_STATS.md). */
export function statsMarkdown(stats: Stats, limit = 100): string {
  const table = (rows: StatRow[], first: string) => {
    const lines = [`| # | ${first} | Kategorie | Počet | Map | Kumulativně |`, '|---|---|---|---|---|---|'];
    let cum = 0;
    rows.slice(0, limit).forEach((r, i) => {
      cum += r.count;
      const pct = stats.objects ? ((100 * cum) / stats.objects).toFixed(1) : '0.0';
      const label = first === 'Třída' ? `${r.name} (${r.key})` : `\`${r.key}\` — ${objectClass(r.cls).name}`;
      lines.push(`| ${i + 1} | ${label} | ${r.category} | ${r.count} | ${r.maps} | ${pct} % |`);
    });
    return lines.join('\n');
  };
  return [
    `Map: ${stats.maps}, objektů (bez skrytých): ${stats.objects}.`,
    '',
    '## Podle třídy',
    '',
    table(stats.byClass, 'Třída'),
    '',
    '## Podle DEF',
    '',
    table(stats.byDef, 'DEF'),
    '',
  ].join('\n');
}
