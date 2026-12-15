/**
 * CLI for game LOD archives (they never go into git). Logic lives in tools/lod/lib.ts.
 *
 *   npm run lod -- list <H3sprite.lod> [--filter "*.def"]
 *   npm run lod -- def <lod> <jméno.def> [--png local/out/def/] [--no-shadows] [--no-special]
 *   npm run lod -- check <lod...> [--json local/out/check.json]
 *
 * `check` ends with exit code 1 when any DEF fails to decode.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseDef } from '../src/formats/def.ts';
import { LodArchive } from '../src/formats/lod.ts';
import { checkDef, checkLod, defToPngs, formatListRow, listEntries, summarizeCheck } from './lod/lib.ts';

const USAGE = `usage:
  npm run lod -- list <lod> [--filter "*.def"]
  npm run lod -- def <lod> <name.def> [--png out/dir] [--no-shadows] [--no-special]
  npm run lod -- check <lod...> [--json out.json]`;

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const [cmd, ...rest] = process.argv.slice(2);
const positional: string[] = [];
const flags = new Map<string, string>();
const bool = new Set<string>();
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a === '--no-shadows' || a === '--no-special') bool.add(a.slice(2));
  else if (a.startsWith('--')) {
    if (i + 1 >= rest.length) die(`${a} potřebuje hodnotu`);
    flags.set(a.slice(2), rest[++i]);
  } else positional.push(a);
}

function openLod(path: string): LodArchive {
  try {
    return new LodArchive(basename(path), new Uint8Array(readFileSync(path)));
  } catch (err) {
    die(`${path}: ${(err as Error).message}`);
  }
}

async function list(): Promise<number> {
  if (positional.length !== 1) die(USAGE);
  const rows = listEntries(openLod(positional[0]), flags.get('filter'));
  console.log(`${'jméno'.padEnd(16)} ${'velikost'.padStart(9)} ${'zabaleno'.padStart(9)}  typ`);
  for (const r of rows) console.log(formatListRow(r));
  console.log(`${rows.length} položek`);
  return 0;
}

async function def(): Promise<number> {
  if (positional.length !== 2) die(USAGE);
  const lod = openLod(positional[0]);
  const name = /\.def$/i.test(positional[1]) ? positional[1] : `${positional[1]}.def`;
  const data = await lod.read(name);
  if (!data) die(`${name} v ${lod.fileName} není`);
  const check = checkDef(name, data);
  console.log(JSON.stringify(check));
  if (!check.ok) return 1;
  if (check.unsupported) {
    console.log(`${name}: formát ${check.unsupported} zatím neumíme exportovat`);
    return 0;
  }
  const parsed = parseDef(data);
  for (const [group, frames] of parsed.groups) {
    console.log(`  skupina ${group}: ${frames.length} snímků, ${frames.map((f) => f.name).join(' ')}`);
  }
  const outDir = flags.get('png');
  if (outDir) {
    const dir = join(outDir, name.replace(/\.def$/i, '').toLowerCase());
    mkdirSync(dir, { recursive: true });
    const pngs = defToPngs(parsed, { shadows: !bool.has('no-shadows'), specialColors: bool.has('no-special') ? false : undefined });
    for (const p of pngs) writeFileSync(join(dir, p.file), p.png);
    console.log(`zapsáno ${pngs.length} PNG do ${dir}`);
  }
  return 0;
}

async function check(): Promise<number> {
  if (positional.length === 0) die(USAGE);
  const results = [];
  let failed = 0;
  for (const path of positional) {
    let lod: LodArchive;
    try {
      lod = new LodArchive(basename(path), new Uint8Array(readFileSync(path)));
    } catch (err) {
      console.log(`přeskočeno — ${(err as Error).message}`);
      continue;
    }
    const c = await checkLod(lod, (done) => process.stderr.write(`\r${lod.fileName}: ${done} DEF…`));
    process.stderr.write('\r');
    for (const line of summarizeCheck(c)) console.log(line);
    failed += c.defs.filter((d) => !d.ok).length;
    results.push(c);
  }
  const json = flags.get('json');
  if (json) {
    writeFileSync(json, JSON.stringify(results, null, 2));
    console.log(`zapsáno: ${json}`);
  }
  return failed ? 1 : 0;
}

const run = { list, def, check }[cmd as 'list' | 'def' | 'check'];
if (!run) die(USAGE);
process.exitCode = await run();
