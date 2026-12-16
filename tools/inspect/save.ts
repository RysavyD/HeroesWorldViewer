/**
 * Pure helpers behind `npm run inspect -- save …` for reverse-engineering savegames (T14).
 * No fs, no process — tested in tests/inspect-save.test.ts.
 */
import { findMapHeader, findSaveMap, parseH3Save, saveMagic } from '../../src/formats/h3save.ts';

export interface ByteChange {
  /** Range in A [aStart, aEnd) and in B [bStart, bEnd). Equal lengths = overwrite, otherwise insert/delete. */
  aStart: number;
  aEnd: number;
  bStart: number;
  bEnd: number;
}

const WINDOW = 16;

/**
 * Differences between two buffers, tolerant to inserted/deleted bytes: after a mismatch it looks for the
 * nearest point where a 16-byte window of A appears again in B (search limited to `maxShift` bytes).
 */
export function diffBytes(a: Uint8Array, b: Uint8Array, maxShift = 4096): ByteChange[] {
  const out: ByteChange[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    const sync = resync(a, b, i, j, maxShift);
    if (!sync) {
      out.push({ aStart: i, aEnd: a.length, bStart: j, bEnd: b.length });
      return out;
    }
    out.push({ aStart: i, aEnd: sync.i, bStart: j, bEnd: sync.j });
    i = sync.i;
    j = sync.j;
  }
  if (i < a.length || j < b.length) out.push({ aStart: i, aEnd: a.length, bStart: j, bEnd: b.length });
  return out;
}

function windowEq(a: Uint8Array, i: number, b: Uint8Array, j: number): boolean {
  if (i + WINDOW > a.length || j + WINDOW > b.length) return false;
  for (let k = 0; k < WINDOW; k++) if (a[i + k] !== b[j + k]) return false;
  return true;
}

/** Smallest total skip (da + db) after which A and B agree again for a whole window. */
function resync(a: Uint8Array, b: Uint8Array, i: number, j: number, maxShift: number): { i: number; j: number } | undefined {
  for (let total = 1; total <= maxShift; total++) {
    for (let da = 0; da <= total; da++) {
      const db = total - da;
      if (windowEq(a, i + da, b, j + db)) return { i: i + da, j: j + db };
    }
  }
  return undefined;
}

export function formatChange(c: ByteChange, a: Uint8Array, b: Uint8Array, maxBytes = 24): string {
  const hex = (d: Uint8Array, s: number, e: number) =>
    [...d.subarray(s, Math.min(e, s + maxBytes))].map((x) => x.toString(16).padStart(2, '0')).join(' ') +
    (e - s > maxBytes ? ' …' : '');
  const la = c.aEnd - c.aStart;
  const lb = c.bEnd - c.bStart;
  const kind = la === lb ? `změna ${la} B` : lb > la ? `vloženo ${lb - la} B` : `smazáno ${la - lb} B`;
  return `A 0x${c.aStart.toString(16)} B 0x${c.bStart.toString(16)}  ${kind}\n    A: ${hex(a, c.aStart, c.aEnd) || '—'}\n    B: ${hex(b, c.bStart, c.bEnd) || '—'}`;
}

/** Parses "0c 00 41" / "0c0041" into bytes. */
export function parseHex(s: string): Uint8Array {
  const clean = s.replace(/[^0-9a-f]/gi, '');
  if (clean.length % 2) throw new Error(`lichý počet hex číslic: ${s}`);
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
}

export function u16le(n: number): Uint8Array {
  return Uint8Array.of(n & 0xff, (n >> 8) & 0xff);
}

export function findAll(data: Uint8Array, pattern: Uint8Array, limit = 1000): number[] {
  const out: number[] = [];
  if (!pattern.length) return out;
  outer: for (let i = 0; i + pattern.length <= data.length && out.length < limit; i++) {
    for (let k = 0; k < pattern.length; k++) if (data[i + k] !== pattern[k]) continue outer;
    out.push(i);
  }
  return out;
}

/** Printable ASCII runs (DEF names, hero names, map texts in ASCII). */
export function asciiStrings(data: Uint8Array, min = 4): { offset: number; text: string }[] {
  const out: { offset: number; text: string }[] = [];
  let start = -1;
  for (let i = 0; i <= data.length; i++) {
    const c = i < data.length ? data[i] : 0;
    const printable = c >= 0x20 && c < 0x7f;
    if (printable && start < 0) start = i;
    if (!printable && start >= 0) {
      if (i - start >= min) out.push({ offset: start, text: String.fromCharCode(...data.subarray(start, i)) });
      start = -1;
    }
  }
  return out;
}

export interface SaveSection {
  name: string;
  offset: number;
  /** End offset when known. */
  end?: number;
  info: string;
}

/** What we already know how to find in a save, in file order. */
export function saveSections(data: Uint8Array): SaveSection[] {
  const sections: SaveSection[] = [{ name: 'magie', offset: 0, end: 5, info: saveMagic(data) }];
  try {
    const { world, scan } = parseH3Save(data);
    const header = findMapHeader(data);
    if (header) sections.push({ name: 'hlavička mapy', offset: header.offset, info: `${header.name}, ${header.size}×${header.size}×${header.levels}` });
    const map = scan.tileOffset !== undefined ? findSaveMap(data, world.size, world.levels, scan.tileOffset) : undefined;
    if (map) {
      sections.push({ name: 'dlaždice', offset: map.tilesOffset, end: map.templatesOffset, info: `${world.size}×${world.size}×${world.levels} záznamů proměnné délky` });
      sections.push({ name: 'šablony objektů', offset: map.templatesOffset, end: map.objectsOffset, info: `${map.templates} šablon` });
      sections.push({
        name: 'objekty',
        offset: map.objectsOffset,
        end: map.endOffset,
        info: `${map.objectRecords} záznamů po 5 B, na mapě ${map.objects.length}, odstraněno ${map.removed}`,
      });
    }
    if (scan.heroArrayOffset !== undefined) {
      const recSize = scan.heroLayout === 'HotA' ? 0x488 : 0x429;
      sections.push({
        name: 'hrdinové',
        offset: scan.heroArrayOffset,
        end: scan.heroArrayOffset + (scan.heroRecords ?? 0) * recSize,
        info: `${scan.heroRecords} záznamů po 0x${recSize.toString(16)} B (${scan.heroLayout}), na mapě ${world.heroes.length}`,
      });
    }
    if (scan.playersOffset !== undefined && scan.playerRecordSize && world.players) {
      const recSize = scan.playerRecordSize;
      const alive = world.players.filter((p) => p.alive).map((p) => p.color + (p.human ? '*' : ''));
      sections.push({
        name: 'hráči',
        offset: scan.playersOffset,
        end: scan.playersOffset + 8 * recSize,
        info: `8 záznamů po 0x${recSize.toString(16)} B, ve hře ${alive.join(' ')} (* člověk), na tahu ${world.currentPlayer ?? '?'}`,
      });
    }
    const ownedNames = { mine: 'doly a majáky', dwelling: 'obydlí', town: 'města' } as const;
    for (const [kind, offset] of Object.entries(scan.owned ?? {}) as [keyof typeof ownedNames, number][]) {
      sections.push({ name: ownedNames[kind], offset, info: 'záznamy s vlastníkem a pozicí, v pořadí objektů' });
    }
    if (scan.dateOffset !== undefined && world.date) {
      const d = world.date;
      sections.push({ name: 'datum', offset: scan.dateOffset, end: scan.dateOffset + 6, info: `měsíc ${d.month}, týden ${d.week}, den ${d.day}` });
    }
  } catch (err) {
    sections.push({ name: 'chyba', offset: 0, info: (err as Error).message });
  }
  return sections.sort((x, y) => x.offset - y.offset);
}
