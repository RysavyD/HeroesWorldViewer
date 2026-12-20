/**
 * CLI for researching real maps and savegames (they never go into git). Logic lives in tools/inspect/lib.ts.
 *
 *   npm run inspect -- <soubor|složka> [--strict] [--json local/out/x.json]
 *   npm run inspect -- <soubor> [--dump out.bin] [--find "Orrin"]          (detail jednoho souboru)
 *   npm run inspect -- objects <mapa> [--class 53] [--near x,y,z,r] [--json …]
 *   npm run inspect -- templates <mapa>
 *   npm run inspect -- tiles <mapa> [--level 0] [--layer terrain|river|road|mirror]
 *   npm run inspect -- stats <složka> [--md docs/OBJECT_STATS.md] [--json …]
 *   npm run inspect -- coverage <mapa|složka> [--near x,y,z,r] [--json …]   (kolik objektů má 3D model, T28)
 *   npm run inspect -- snapshot <mapa|složka> [--at x,y,z] [--radius 24]  (velikost sdíleného odkazu v1, T72)
 *   npm run inspect -- save map|diff|find|strings …                         (průzkum savu, T14)
 *
 * Exit code 1 when any file FAILs (or on bad usage).
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { maybeGunzip } from '../src/formats/decompress.ts';
import { looksLikeSave, parseH3Save } from '../src/formats/h3save.ts';
import {
  TILE_LAYERS,
  collectStats,
  formatObjectRows,
  formatReport,
  formatTemplateRows,
  inspectBytes,
  objectRows,
  statsMarkdown,
  summarize,
  templateRows,
  tilesAscii,
  type LoadedFile,
  type TileLayer,
} from './inspect/lib.ts';
import { collectCoverage, formatCoverage } from './inspect/coverage.ts';
import { encodeSnapshot, SNAPSHOT_LIMIT } from '../src/model/snapshot.ts';
import { asciiStrings, diffBytes, findAll, formatChange, parseHex, saveSections, u16le } from './inspect/save.ts';

const USAGE = `usage:
  npm run inspect -- <soubor|složka> [--strict] [--json out.json] [--dump out.bin] [--find text]
  npm run inspect -- objects <mapa> [--class N] [--near x,y,z,r] [--strict] [--json out.json]
  npm run inspect -- templates <mapa> [--strict]
  npm run inspect -- tiles <mapa> [--level 0] [--layer ${TILE_LAYERS.join('|')}]
  npm run inspect -- stats <složka|soubor> [--hota|--sod|--h2] [--md out.md] [--json out.json]
  npm run inspect -- coverage <mapa|složka> [--near x,y,z,r] [--hota|--sod|--h2] [--json out.json]
  npm run inspect -- snapshot <mapa|složka> [--at x,y,z] [--radius 24] [--hota|--sod|--h2] [--json out.json]
  npm run inspect -- towns <mapa|save|složka> [--hota|--sod] [--quiet] [--json out.json]
  npm run inspect -- save map <save>
  npm run inspect -- save diff <save-a> <save-b> [--max 200]
  npm run inspect -- save find <save> --hex "0c 00 41" | --u16 72 | --str AVCtowx0
  npm run inspect -- save strings <save> [--min 4] [--grep re]`;

const SUBCOMMANDS = ['objects', 'templates', 'tiles', 'stats', 'coverage', 'snapshot', 'towns'] as const;
type Sub = (typeof SUBCOMMANDS)[number] | 'batch';

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);

if (args[0] === 'save') {
  process.exitCode = await saveCommand(args.slice(1));
  process.exit();
}

async function readSave(path: string): Promise<Uint8Array> {
  return (await maybeGunzip(new Uint8Array(readFileSync(path)))).data;
}

/** `inspect save …` — tools for reverse-engineering the savegame format (T14). */
async function saveCommand(a: string[]): Promise<number> {
  const [action, ...rest] = a;
  const pos = rest.filter((x, i) => !x.startsWith('--') && !rest[i - 1]?.startsWith('--'));
  const opt = (name: string) => {
    const i = rest.indexOf(`--${name}`);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const hex = (n: number) => `0x${n.toString(16)}`;
  if (action === 'map' && pos.length === 1) {
    for (const s of saveSections(await readSave(pos[0]))) {
      console.log(`${hex(s.offset).padStart(9)}${s.end !== undefined ? `–${hex(s.end)}` : ''}  ${s.name}: ${s.info}`);
    }
    return 0;
  }
  if (action === 'diff' && pos.length === 2) {
    const [da, db] = [await readSave(pos[0]), await readSave(pos[1])];
    const changes = diffBytes(da, db);
    const max = Number(opt('max') ?? 200);
    console.log(`A ${da.length} B, B ${db.length} B, rozdílů ${changes.length}`);
    for (const c of changes.slice(0, max)) console.log(formatChange(c, da, db));
    if (changes.length > max) console.log(`… a dalších ${changes.length - max}`);
    return 0;
  }
  if (action === 'find' && pos.length === 1) {
    const data = await readSave(pos[0]);
    const h = opt('hex');
    const n = opt('u16');
    const s = opt('str');
    const pattern = h ? parseHex(h) : n ? u16le(Number(n)) : s ? new TextEncoder().encode(s) : undefined;
    if (!pattern) die(USAGE);
    const hits = findAll(data, pattern);
    console.log(`${hits.length} výskytů${hits.length >= 1000 ? ' (zkráceno)' : ''}`);
    console.log(hits.map(hex).join(' '));
    return 0;
  }
  if (action === 'strings' && pos.length === 1) {
    const re = opt('grep') ? new RegExp(opt('grep')!, 'i') : undefined;
    for (const s of asciiStrings(await readSave(pos[0]), Number(opt('min') ?? 4))) {
      if (!re || re.test(s.text)) console.log(`${hex(s.offset).padStart(9)}  ${s.text}`);
    }
    return 0;
  }
  die(USAGE);
}
const sub: Sub = (SUBCOMMANDS as readonly string[]).includes(args[0]) ? (args.shift() as Sub) : 'batch';
const target = args.shift();
if (!target || target.startsWith('--')) die(USAGE);

const flags = new Map<string, string>();
const bool = new Set<string>();
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) die(`neznámý argument ${a}\n${USAGE}`);
  if (a === '--strict' || a === '--hota' || a === '--sod' || a === '--h2' || a === '--quiet') bool.add(a.slice(2));
  else if (i + 1 < args.length) flags.set(a.slice(2), args[++i]);
  else die(`${a} potřebuje hodnotu`);
}
const strict = bool.has('strict');

/** `--hota`: only HotA maps; `--sod`: only RoE/AB/SoD maps (T81). Saves and failed files pass. */
function gameFilter(report: { version?: string }): boolean {
  const hota = report.version?.startsWith('HotA') ?? false;
  return bool.has('hota') ? hota : bool.has('sod') ? !hota : true;
}

function num(name: string): number | undefined {
  const v = flags.get(name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n)) die(`--${name} musí být celé číslo`);
  return n;
}

function writeOut(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log(`zapsáno: ${path}`);
}

/** Maps, campaigns and saves under a directory (recursively), or the file itself. */
function listFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  const out: string[] = [];
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const p = join(path, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(p));
    // HoMM2 maps (M7) only with --h2, so the HoMM3 statistics stay as they were
    else if (bool.has('h2') ? /\.(mp2|mx2)$/i.test(entry.name) : /\.(h3m|h3c|gm\d|cgm|tgm)$/i.test(entry.name)) out.push(p);
  }
  return out.sort();
}

async function load(file: string): Promise<LoadedFile> {
  return inspectBytes(file, new Uint8Array(readFileSync(file)), { strict });
}

/** Loads one file for the per-map subcommands; FAIL/SKIP ends the program. */
async function loadOne(file: string) {
  const { report, world } = await load(file);
  if (!world) die(formatReport(report));
  for (const n of report.notes) console.log(` - ${n}`);
  return world;
}

async function batch(): Promise<number> {
  const files = listFiles(target!);
  if (files.length === 0) die(`${target}: žádné mapy ani savy`);
  if (files.length === 1) await detail(files[0]);
  const reports = [];
  for (const f of files) {
    const { report } = await load(f);
    reports.push(report);
    console.log(formatReport(report));
    if (files.length > 1) for (const n of report.notes) console.log(`       - ${n}`);
  }
  const s = summarize(reports);
  if (files.length > 1) console.log(s.text);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify({ summary: s, files: reports }, null, 2));
  return s.fail ? 1 : 0;
}

/** Old single-file view: hex header, --dump, --find, save heroes. */
async function detail(file: string): Promise<void> {
  const raw = new Uint8Array(readFileSync(file));
  const { data, warning } = await maybeGunzip(raw);
  console.log(`${file}: ${raw.length} B, decompressed ${data.length} B${warning ? ` (${warning})` : ''}`);
  console.log('first 64 bytes:', Buffer.from(data.subarray(0, 64)).toString('hex').replace(/(..)/g, '$1 '));
  const dump = flags.get('dump');
  if (dump) {
    mkdirSync(dirname(dump), { recursive: true });
    writeFileSync(dump, data);
    console.log(`dumped to ${dump}`);
  }
  const find = flags.get('find');
  if (find) {
    const needle = Buffer.from(find, 'latin1');
    const buf = Buffer.from(data);
    for (let i = buf.indexOf(needle); i >= 0; i = buf.indexOf(needle, i + 1)) console.log(`  "${find}" at 0x${i.toString(16)} (${i})`);
  }
  if (looksLikeSave(data)) {
    const { world, scan } = parseH3Save(data);
    console.log({ ...scan, heroes: undefined });
    for (const n of world.notes) console.log(' -', n);
    for (const h of world.heroes) {
      const army = h.army?.map((a) => `${a.count}×#${a.creature}`).join(' ') ?? '';
      console.log(`   hero ${h.name.padEnd(13)} owner=${h.owner} pos=${h.x},${h.y},${h.z} class=${h.heroClass ?? '?'} army: ${army}`);
    }
  }
}

function nearFlag(): { x: number; y: number; z: number; r: number } | undefined {
  const v = flags.get('near');
  if (!v) return undefined;
  const p = v.split(',').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) die('--near x,y,z,r');
  return { x: p[0], y: p[1], z: p[2], r: p[3] };
}

async function objects(): Promise<number> {
  const world = await loadOne(target!);
  const near = nearFlag();
  const rows = objectRows(world, { cls: num('class'), near });
  for (const line of formatObjectRows(rows)) console.log(line);
  console.log(`${rows.length} objektů`);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(rows, null, 2));
  return 0;
}

async function templates(): Promise<number> {
  const world = await loadOne(target!);
  const rows = templateRows(world);
  for (const line of formatTemplateRows(rows)) console.log(line);
  console.log(`${rows.length} použitých šablon  (# blokováno, V vstup, kotva = pravý dolní znak)`);
  return 0;
}

async function tiles(): Promise<number> {
  const world = await loadOne(target!);
  const layer = (flags.get('layer') ?? 'terrain') as TileLayer;
  if (!TILE_LAYERS.includes(layer)) die(`--layer ${TILE_LAYERS.join('|')}`);
  for (const line of tilesAscii(world, num('level') ?? 0, layer)) console.log(line);
  return 0;
}

async function stats(): Promise<number> {
  const worlds = [];
  let failed = 0;
  for (const f of listFiles(target!)) {
    const { report, world } = await load(f);
    if (report.kind === 'save') continue; // saves have no objects yet
    if (!gameFilter(report)) continue;
    if (report.status === 'FAIL') failed++;
    if (world) worlds.push(world);
    else console.log(formatReport(report));
  }
  const s = collectStats(worlds);
  console.log(`Map: ${s.maps}, objektů: ${s.objects}`);
  let cum = 0;
  for (const r of s.byClass.slice(0, 30)) {
    cum += r.count;
    console.log(`${String(r.count).padStart(6)}  ${((100 * cum) / s.objects).toFixed(1).padStart(5)} %  ${r.category.padEnd(13)} ${r.name} (${r.key})`);
  }
  const md = flags.get('md');
  const game = bool.has('h2') ? ' — mapy HoMM2' : bool.has('hota') ? ' — HotA mapy' : bool.has('sod') ? ' — mapy RoE/AB/SoD' : '';
  const cmd = `npm run inspect -- stats ${target}${bool.has('h2') ? ' --h2' : bool.has('hota') ? ' --hota' : bool.has('sod') ? ' --sod' : ''}`;
  if (md) writeOut(md, `# Četnost objektů${game}\n\nVygenerováno \`${cmd}\`.\n\n${statsMarkdown(s)}`);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(s, null, 2));
  return failed ? 1 : 0;
}

/** How many upright objects have a real 3D model (T28); with --near only those in view of a viewpoint. */
async function coverage(): Promise<number> {
  const worlds = [];
  for (const f of listFiles(target!)) {
    const { report, world } = await load(f);
    if (!gameFilter(report)) continue;
    if (world) worlds.push(world);
    else console.log(formatReport(report));
  }
  const c = collectCoverage(worlds, nearFlag());
  for (const line of formatCoverage(c)) console.log(line);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(c, null, 2));
  return 0;
}

/**
 * Size of the shared link (snapshot v1, T72) from every hero of each map (or `--at`), at `--radius` (24): text length,
 * radius after shrinking to the 8 kB limit, raw bytes. Summary: median, 95th percentile, maximum, how many shrank.
 */
async function snapshot(): Promise<number> {
  const radius = num('radius') ?? 24;
  const at = flags.get('at')?.split(',').map(Number);
  const rows: { file: string; at: string; chars: number; radius: number; raw: number }[] = [];
  for (const f of listFiles(target!)) {
    const { report, world } = await load(f);
    if (!gameFilter(report)) continue;
    if (!world) {
      console.log(formatReport(report));
      continue;
    }
    const spots = at ? [{ x: at[0], y: at[1], z: at[2] ?? 0 }] : world.heroes.length ? world.heroes : [{ x: world.size >> 1, y: world.size >> 1, z: 0 }];
    for (const h of spots) {
      try {
        const r = await encodeSnapshot(world, { x: h.x, y: h.y, z: h.z, yaw: 0, pitch: 0, eyeHeight: 1.1, radius, fov: 75 });
        rows.push({ file: f, at: `${h.x},${h.y},${h.z}`, chars: r.text.length, radius: r.radius, raw: r.bytes });
      } catch (err) {
        console.log(`FAIL ${f} [${h.x},${h.y},${h.z}]: ${(err as Error).message}`);
      }
    }
  }
  if (!rows.length) die('žádná stanoviště');
  const chars = rows.map((r) => r.chars).sort((a, b) => a - b);
  const q = (p: number) => chars[Math.min(chars.length - 1, Math.floor(p * chars.length))];
  const shrunk = rows.filter((r) => r.radius < radius);
  if (rows.length <= 10) for (const r of rows) console.log(`${String(r.chars).padStart(6)} znaků  dohled ${r.radius}  ${r.raw} B  [${r.at}]  ${r.file}`);
  console.log(`stanovišť ${rows.length} (dohled ${radius}, limit ${SNAPSHOT_LIMIT}): medián ${q(0.5)}, 95 % ${q(0.95)}, max ${chars.at(-1)} znaků; zmenšený dohled ${shrunk.length}×`);
  for (const r of shrunk.slice(0, 10)) console.log(`  zmenšeno na ${r.radius}: [${r.at}] ${r.file}`);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(rows, null, 2));
  return 0;
}

/**
 * Towns with faction and buildings (M8, T108): per town the source (custom / defaults / save) and the building names;
 * summary: how many towns, how many with custom buildings, ids unknown for their faction.
 */
async function towns(): Promise<number> {
  const { factionBuildings } = await import('../src/model/townbuildings.ts');
  const rows: { file: string; x: number; y: number; z: number; faction?: number; source: string; buildings: number[]; unknown: number[] }[] = [];
  let failed = 0;
  for (const f of listFiles(target!)) {
    const { report, world } = await load(f);
    if (!gameFilter(report)) continue;
    if (!world) {
      console.log(formatReport(report));
      if (report.status === 'FAIL') failed++;
      continue;
    }
    const save = /\.(gm\d|cgm|tgm)$/i.test(f);
    for (const o of world.objects) {
      const t = o.town;
      if (!t || t.h2Race !== undefined) continue;
      const b = t.buildings ?? [];
      const fb = t.faction !== undefined ? factionBuildings(t.faction) : undefined;
      const unknown = fb ? b.filter((id) => !fb.buildings.some((d) => d.id === id)) : [];
      const source = save ? 'save' : t.customBuildings ? 'vlastní' : 'výchozí';
      rows.push({ file: f, x: o.x, y: o.y, z: o.z, faction: t.faction, source, buildings: b, unknown });
      if (!bool.has('quiet')) {
        const names = b.map((id) => fb?.buildings.find((d) => d.id === id)?.name ?? `#${id}`);
        console.log(`[${o.x},${o.y},${o.z}] ${fb?.name ?? 'náhodné'} (${source}): ${names.join(', ')}${unknown.length ? `  NEZNÁMÉ ${unknown.join(',')}` : ''}  ${f}`);
      }
    }
  }
  const custom = rows.filter((r) => r.source === 'vlastní').length;
  const unk = rows.filter((r) => r.unknown.length);
  console.log(`měst ${rows.length}: vlastní budovy ${custom}, výchozí ${rows.filter((r) => r.source === 'výchozí').length}, ze savu ${rows.filter((r) => r.source === 'save').length}; neznámé id u ${unk.length} měst${failed ? `; FAIL ${failed}` : ''}`);
  const byId = new Map<string, number>();
  for (const r of unk) for (const id of r.unknown) byId.set(`${r.faction}:${id}`, (byId.get(`${r.faction}:${id}`) ?? 0) + 1);
  for (const [k, n] of [...byId].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`  frakce:id ${k} — ${n}×`);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(rows, null, 2));
  return failed ? 1 : 0;
}

const run = { batch, objects, templates, tiles, stats, coverage, snapshot, towns }[sub];
process.exitCode = await run();
