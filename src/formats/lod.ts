import { BinReader } from './binreader.ts';
import { decompress } from './decompress.ts';

/**
 * Heroes III LOD archive (H3sprite.lod, H3bitmap.lod, HotA*.lod ...).
 *
 * Layout: "LOD\0" magic, u32 unknown, u32 file count, 80 bytes padding, then from offset 92
 * a table of 32-byte entries: name[16], offset u32, unpackedSize u32, type u32, packedSize u32.
 * When packedSize > 0 the entry is zlib-compressed.
 */
export interface LodEntry {
  name: string;
  offset: number;
  size: number;
  type: number;
  packedSize: number;
}

export class LodArchive {
  readonly fileName: string;
  readonly entries = new Map<string, LodEntry>();
  private readonly data: Uint8Array;

  constructor(fileName: string, data: Uint8Array) {
    this.fileName = fileName;
    this.data = data;
    // GOG Complete/HotA ships empty h3ab_*.lod placeholders (AB graphics are merged into h3sprite.lod).
    if (data.length < 92) throw new Error(`${fileName}: prázdný nebo zkrácený LOD (${data.length} B)`);
    const r = new BinReader(data);
    const magic = r.u32();
    if (magic !== 0x00444f4c) throw new Error(`${fileName}: not a LOD archive`);
    r.u32();
    const count = r.u32();
    r.pos = 92;
    let garbled = 0;
    for (let i = 0; i < count; i++) {
      const name = r.fixedStr(16);
      const entry: LodEntry = { name, offset: r.u32(), size: r.u32(), type: r.u32(), packedSize: r.u32() };
      if (!/^[\x21-\x7e]+\.[a-z0-9]{2,4}$/i.test(name)) garbled++;
      if (name) this.entries.set(name.toLowerCase(), entry);
    }
    // HotA.lod has an encrypted entry table: the magic is right but names and offsets are noise.
    if (count > 0 && garbled > count / 2) {
      throw new Error(`${fileName}: tabulka souborů je zašifrovaná nebo poškozená (${garbled} z ${count} jmen nečitelných)`);
    }
  }

  has(name: string): boolean {
    return this.entries.has(name.toLowerCase());
  }

  /** Number of DEF sprites (H3bitmap.lod has none — only PCX images the viewer does not use). */
  get defCount(): number {
    let n = 0;
    for (const k of this.entries.keys()) if (k.endsWith('.def')) n++;
    return n;
  }

  async read(name: string): Promise<Uint8Array | undefined> {
    const e = this.entries.get(name.toLowerCase());
    if (!e) return undefined;
    if (e.packedSize > 0) {
      const { data } = await decompress(this.data.subarray(e.offset, e.offset + e.packedSize), 'deflate');
      return data;
    }
    return this.data.subarray(e.offset, e.offset + e.size);
  }
}

/** Size of header + entry table, from the first 92 bytes; lets the UI validate a LOD before reading it whole. */
export function lodTableEnd(head: Uint8Array): number {
  if (head.length < 12) return 0;
  const count = head[8] | (head[9] << 8) | (head[10] << 16) | (head[11] << 24);
  return 92 + Math.max(0, count) * 32;
}

/**
 * Load order of the game: base SoD archives, then Armageddon's Blade, then HotA, then HotA language
 * archives (they override 82 names, T5), then anything else (mods). Higher wins.
 */
export function lodPriority(fileName: string): number {
  const n = fileName.toLowerCase().replace(/^.*[\\/]/, '');
  if (/^h3(sprite|bitmap)\.lod$/.test(n)) return 0;
  if (/^h3ab_(spr|bmp)\.lod$/.test(n)) return 1;
  if (/^hota_?lng\.lod$/.test(n) || /^hota_l_/.test(n)) return 3;
  if (n.startsWith('hota')) return 2;
  return 4;
}

/** Several archives; a name is looked up by `lodPriority`, among equals the one added last wins. */
export class LodLibrary {
  private archives: LodArchive[] = [];

  /** Adds an archive; an archive with the same file name replaces the old one. */
  add(archive: LodArchive): void {
    const key = archive.fileName.toLowerCase();
    this.archives = this.archives.filter((a) => a.fileName.toLowerCase() !== key);
    this.archives.unshift(archive);
    // stable sort keeps "added later first" among equal priorities
    this.archives.sort((a, b) => lodPriority(b.fileName) - lodPriority(a.fileName));
  }

  clear(): void {
    this.archives = [];
  }

  /** Which archive serves `name` (diagnostics). */
  source(name: string): string | undefined {
    return this.archives.find((a) => a.has(name))?.fileName;
  }

  /** Names (case-insensitive, unique, sorted) that no archive contains. */
  missing(names: Iterable<string>): string[] {
    const out = new Set<string>();
    for (const n of names) if (n && !this.has(n)) out.add(n.toLowerCase());
    return [...out].sort();
  }

  get size(): number {
    return this.archives.length;
  }

  get names(): string[] {
    return this.archives.map((a) => a.fileName);
  }

  has(name: string): boolean {
    return this.archives.some((a) => a.has(name));
  }

  async read(name: string): Promise<Uint8Array | undefined> {
    for (const a of this.archives) {
      if (a.has(name)) return a.read(name);
    }
    return undefined;
  }
}
