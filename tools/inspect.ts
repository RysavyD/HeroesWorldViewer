/**
 * CLI for researching real maps and savegames (they never go into git). Logic lives in tools/inspect/lib.ts.
 *
 *   npm run inspect -- <soubor|složka> [--strict] [--json local/out/x.json]
 *   npm run inspect -- <soubor> [--dump out.bin] [--find "Orrin"]          (detail jednoho souboru)
 *   npm run inspect -- objects <mapa> [--class 53] [--near x,y,z,r] [--json …]
 *   npm run inspect -- templates <mapa>
 *   npm run inspect -- tiles <mapa> [--level 0] [--layer terrain|river|road|mirror]
 *   npm run inspect -- stats <složka> [--md docs/OBJECT_STATS.md] [--json …]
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

const USAGE = `usage:
  npm run inspect -- <soubor|složka> [--strict] [--json out.json] [--dump out.bin] [--find text]
  npm run inspect -- objects <mapa> [--class N] [--near x,y,z,r] [--strict] [--json out.json]
  npm run inspect -- templates <mapa> [--strict]
  npm run inspect -- tiles <mapa> [--level 0] [--layer ${TILE_LAYERS.join('|')}]
  npm run inspect -- stats <složka|soubor> [--md out.md] [--json out.json]`;

const SUBCOMMANDS = ['objects', 'templates', 'tiles', 'stats'] as const;
type Sub = (typeof SUBCOMMANDS)[number] | 'batch';

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);
const sub: Sub = (SUBCOMMANDS as readonly string[]).includes(args[0]) ? (args.shift() as Sub) : 'batch';
const target = args.shift();
if (!target || target.startsWith('--')) die(USAGE);

const flags = new Map<string, string>();
const bool = new Set<string>();
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) die(`neznámý argument ${a}\n${USAGE}`);
  if (a === '--strict') bool.add('strict');
  else if (i + 1 < args.length) flags.set(a.slice(2), args[++i]);
  else die(`${a} potřebuje hodnotu`);
}
const strict = bool.has('strict');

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
    else if (/\.(h3m|h3c|gm\d|cgm|tgm)$/i.test(entry.name)) out.push(p);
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

async function objects(): Promise<number> {
  const world = await loadOne(target!);
  const nearFlag = flags.get('near');
  let near;
  if (nearFlag) {
    const p = nearFlag.split(',').map(Number);
    if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) die('--near x,y,z,r');
    near = { x: p[0], y: p[1], z: p[2], r: p[3] };
  }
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
  if (md) writeOut(md, `# Četnost objektů\n\nVygenerováno \`npm run inspect -- stats\`.\n\n${statsMarkdown(s)}`);
  const json = flags.get('json');
  if (json) writeOut(json, JSON.stringify(s, null, 2));
  return failed ? 1 : 0;
}

const run = { batch, objects, templates, tiles, stats }[sub];
process.exitCode = await run();
