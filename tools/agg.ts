/**
 * CLI for HoMM2 AGG archives (T92; they never go into git).
 *
 *   npm run agg -- list <HEROES2.AGG> [--filter ".icn"]
 *   npm run agg -- icn <agg...> <NAME.ICN> [--png local/out/icn/] [--no-shadows]
 *   npm run agg -- til <agg...> <NAME.TIL> [--png local/out/til/]
 *   npm run agg -- check <agg...>
 *
 * Several archives = The Price of Loyalty (`HEROES2X.AGG`) overrides the base game; the palette is `KB.PAL`.
 * `check` decodes every ICN and TIL and ends with exit code 1 when one fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { AggArchive, AggLibrary, icnToRgba, parseIcn, parsePalette, parseTil, tilToRgba } from '../src/formats/agg.ts';
import { encodePng } from './png.ts';

const USAGE = `usage:
  npm run agg -- list <agg> [--filter .icn]
  npm run agg -- icn <agg...> <NAME.ICN> [--png out/dir] [--no-shadows]
  npm run agg -- til <agg...> <NAME.TIL> [--png out/dir]
  npm run agg -- check <agg...>`;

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
  if (a === '--no-shadows') bool.add(a.slice(2));
  else if (a.startsWith('--')) {
    if (i + 1 >= rest.length) die(`${a} potřebuje hodnotu`);
    flags.set(a.slice(2), rest[++i]);
  } else positional.push(a);
}

function openLibrary(paths: string[]): AggLibrary {
  const lib = new AggLibrary();
  for (const p of paths) {
    try {
      lib.add(new AggArchive(new Uint8Array(readFileSync(p)), basename(p)), /x\.agg$/i.test(basename(p)));
    } catch (err) {
      die(`${p}: ${(err as Error).message}`);
    }
  }
  return lib;
}

function palette(lib: AggLibrary): Uint8Array {
  const pal = lib.read('KB.PAL');
  if (!pal) die('v archivu chybí KB.PAL');
  return parsePalette(pal);
}

function list(): number {
  if (positional.length !== 1) die(USAGE);
  const archive = openLibrary(positional).archives[0];
  const filter = flags.get('filter')?.toUpperCase();
  let n = 0;
  for (const e of archive.entries.values()) {
    if (filter && !e.name.includes(filter)) continue;
    console.log(`${e.name.padEnd(16)} ${String(e.size).padStart(9)}`);
    n++;
  }
  console.log(`${n} položek`);
  return 0;
}

function icn(): number {
  if (positional.length < 2) die(USAGE);
  const name = positional.at(-1)!.toUpperCase();
  const lib = openLibrary(positional.slice(0, -1));
  const data = lib.read(name) ?? die(`${name} v archivu není`);
  const file = parseIcn(data);
  const pal = palette(lib);
  const dir = flags.get('png');
  if (dir) mkdirSync(dir, { recursive: true });
  file.sprites.forEach((s, i) => {
    console.log(`${String(i).padStart(4)}  ${s.width}×${s.height}  @${s.x},${s.y}  typ 0x${s.type.toString(16)}`);
    if (dir && s.width && s.height) {
      const rgba = icnToRgba(s, pal, { shadows: !bool.has('no-shadows') });
      writeFileSync(join(dir, `${name.replace(/\.ICN$/, '')}-${String(i).padStart(3, '0')}.png`), encodePng(s.width, s.height, rgba));
    }
  });
  console.log(`${file.sprites.length} snímků`);
  return 0;
}

function til(): number {
  if (positional.length < 2) die(USAGE);
  const name = positional.at(-1)!.toUpperCase();
  const lib = openLibrary(positional.slice(0, -1));
  const t = parseTil(lib.read(name) ?? die(`${name} v archivu není`));
  console.log(`${t.tiles.length} dlaždic ${t.width}×${t.height}`);
  const dir = flags.get('png');
  if (dir) {
    // one sheet, 16 tiles a row
    const cols = 16;
    const rows = Math.ceil(t.tiles.length / cols);
    const w = cols * t.width;
    const sheet = new Uint8ClampedArray(w * rows * t.height * 4);
    const pal = palette(lib);
    t.tiles.forEach((_, i) => {
      const rgba = tilToRgba(t, i, pal);
      const ox = (i % cols) * t.width;
      const oy = Math.floor(i / cols) * t.height;
      for (let y = 0; y < t.height; y++) sheet.set(rgba.subarray(y * t.width * 4, (y + 1) * t.width * 4), ((oy + y) * w + ox) * 4);
    });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${name.replace(/\.TIL$/, '')}.png`), encodePng(w, rows * t.height, sheet));
  }
  return 0;
}

function check(): number {
  if (!positional.length) die(USAGE);
  let failed = 0;
  for (const p of positional) {
    const archive = openLibrary([p]).archives[0];
    let icns = 0;
    let sprites = 0;
    let tils = 0;
    for (const e of archive.entries.values()) {
      const data = archive.read(e.name)!;
      try {
        if (e.name.endsWith('.ICN')) {
          sprites += parseIcn(data).sprites.length;
          icns++;
        } else if (e.name.endsWith('.TIL')) {
          parseTil(data);
          tils++;
        } else if (e.name.endsWith('.PAL')) parsePalette(data);
      } catch (err) {
        failed++;
        console.log(`FAIL ${e.name}: ${(err as Error).message}`);
      }
    }
    console.log(`${basename(p)}: ${archive.entries.size} souborů, ${icns} ICN (${sprites} snímků), ${tils} TIL`);
  }
  console.log(failed ? `${failed} chyb` : 'vše OK');
  return failed ? 1 : 0;
}

const commands: Record<string, () => number> = { list, icn, til, check };
const run = commands[cmd];
if (!run) die(USAGE);
process.exit(run());
