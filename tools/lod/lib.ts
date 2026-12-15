/**
 * Pure functions behind `npm run lod` (no fs, no process) — tested in tests/lod.test.ts.
 */
import { isD32f, parseDef, frameToRgba, type DefFile } from '../../src/formats/def.ts';
import type { LodArchive } from '../../src/formats/lod.ts';
import { encodePng } from '../png.ts';

/** `*.def`, `ah??_*` … → case-insensitive RegExp over the whole name. */
export function globToRegExp(glob: string): RegExp {
  const re = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${re}$`, 'i');
}

export interface ListRow {
  name: string;
  size: number;
  packedSize: number;
  type: number;
}

export function listEntries(lod: LodArchive, filter?: string): ListRow[] {
  const re = filter ? globToRegExp(filter) : undefined;
  return [...lod.entries.values()]
    .filter((e) => !re || re.test(e.name))
    .map((e) => ({ name: e.name, size: e.size, packedSize: e.packedSize, type: e.type }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatListRow(r: ListRow): string {
  const packed = r.packedSize ? `${r.packedSize}`.padStart(9) : '        -';
  return `${r.name.padEnd(16)} ${String(r.size).padStart(9)} ${packed}  0x${r.type.toString(16)}`;
}

export interface DefCheck {
  name: string;
  ok: boolean;
  error?: string;
  type?: number;
  width?: number;
  height?: number;
  groups?: number;
  frames?: number;
  /** Frame count per compression format. */
  formats?: Record<number, number>;
  /** Frames that did not fit the full sprite size (cut by the decoder). */
  clipped?: number;
  /** Frames whose RLE data ran past the end of the file. */
  overrun?: number;
  /** Known format the decoder skips on purpose (not an error), e.g. HotA `D32F`. */
  unsupported?: string;
}

/** Decodes every frame of a DEF; never throws. */
export function checkDef(name: string, data: Uint8Array): DefCheck {
  if (isD32f(data)) return { name, ok: true, unsupported: 'D32F' };
  try {
    const def = parseDef(data);
    const formats: Record<number, number> = {};
    let frames = 0;
    let clipped = 0;
    let overrun = 0;
    for (const group of def.groups.values()) {
      for (const f of group) {
        frames++;
        formats[f.format] = (formats[f.format] ?? 0) + 1;
        if (f.clipped) clipped++;
        if (f.overrun) overrun++;
      }
    }
    return {
      name,
      ok: overrun === 0,
      error: overrun ? `${overrun} snímků čte za koncem dat` : undefined,
      type: def.type,
      width: def.width,
      height: def.height,
      groups: def.groups.size,
      frames,
      formats,
      clipped,
      overrun,
    };
  } catch (err) {
    return { name, ok: false, error: (err as Error).message };
  }
}

export interface LodCheck {
  archive: string;
  defs: DefCheck[];
  /** Number of non-DEF entries per extension (pcx, msk, txt…). */
  other: Record<string, number>;
}

/** Reads and decodes all DEFs of an archive (`onProgress` is called every 200 files). */
export async function checkLod(lod: LodArchive, onProgress?: (done: number, total: number) => void): Promise<LodCheck> {
  const defs: DefCheck[] = [];
  const other: Record<string, number> = {};
  const entries = [...lod.entries.values()];
  let done = 0;
  for (const e of entries) {
    const ext = /\.([^.]+)$/.exec(e.name)?.[1]?.toLowerCase() ?? '(bez přípony)';
    if (ext !== 'def') {
      other[ext] = (other[ext] ?? 0) + 1;
      continue;
    }
    let data: Uint8Array | undefined;
    try {
      data = await lod.read(e.name);
    } catch (err) {
      defs.push({ name: e.name, ok: false, error: `čtení z LOD: ${(err as Error).message}` });
      continue;
    }
    defs.push(data ? checkDef(e.name, data) : { name: e.name, ok: false, error: 'položka nejde přečíst' });
    if (++done % 200 === 0) onProgress?.(done, entries.length);
  }
  return { archive: lod.fileName, defs, other };
}

export function summarizeCheck(c: LodCheck): string[] {
  const failed = c.defs.filter((d) => !d.ok);
  const formats: Record<number, number> = {};
  const types: Record<string, number> = {};
  let frames = 0;
  let clipped = 0;
  let clippedDefs = 0;
  for (const d of c.defs) {
    for (const [f, n] of Object.entries(d.formats ?? {})) formats[+f] = (formats[+f] ?? 0) + n;
    if (d.unsupported) {
      const t = `${d.unsupported} (nedekódováno)`;
      types[t] = (types[t] ?? 0) + 1;
    }
    if (d.type !== undefined) {
      const t = `0x${d.type.toString(16)}`;
      types[t] = (types[t] ?? 0) + 1;
    }
    frames += d.frames ?? 0;
    clipped += d.clipped ?? 0;
    if (d.clipped) clippedDefs++;
  }
  const fmt = (r: Record<string | number, number>) =>
    Object.entries(r)
      .map(([k, n]) => `${k}: ${n}`)
      .join(', ') || '—';
  return [
    `${c.archive}: ${c.defs.length} DEF, ${failed.length} chyb, ${frames} snímků`,
    `  formáty snímků: ${fmt(formats)}`,
    `  typy DEF: ${fmt(types)}`,
    `  ořezané snímky: ${clipped} (v ${clippedDefs} DEF)`,
    `  ostatní soubory: ${fmt(c.other)}`,
    ...failed.map((d) => `  CHYBA ${d.name}: ${d.error}`),
  ];
}

export interface PngFile {
  /** Relative file name: `<group>_<index>.png`. */
  file: string;
  png: Uint8Array;
}

/** Every frame of every group as PNG; `shadows`/`specialColors` as in `frameToRgba`. */
export function defToPngs(def: DefFile, opts: { shadows?: boolean; specialColors?: boolean } = {}): PngFile[] {
  const out: PngFile[] = [];
  for (const [group, frames] of def.groups) {
    frames.forEach((f, i) => {
      out.push({ file: `${group}_${String(i).padStart(2, '0')}.png`, png: encodePng(f.width, f.height, frameToRgba(def, f, opts)) });
    });
  }
  return out;
}
