/** Helpers that build synthetic Heroes III binaries for tests (no copyrighted data needed). */

const CP1250 = new Map<string, number>();
{
  const dec = new TextDecoder('windows-1250');
  for (let b = 0x80; b <= 0xff; b++) CP1250.set(dec.decode(Uint8Array.of(b)), b);
}

/** Encodes text the way the game stores it (Windows-1250 for Czech/Polish versions). */
export function encode1250(s: string): Uint8Array {
  return Uint8Array.from([...s], (ch) => (ch.charCodeAt(0) < 0x80 ? ch.charCodeAt(0) : (CP1250.get(ch) ?? 0x3f)));
}

export class BinWriter {
  private parts: number[] = [];
  u8(v: number) {
    this.parts.push(v & 0xff);
    return this;
  }
  u16(v: number) {
    return this.u8(v).u8(v >> 8);
  }
  u32(v: number) {
    return this.u16(v & 0xffff).u16(v >>> 16);
  }
  bytes(b: ArrayLike<number>) {
    for (let i = 0; i < b.length; i++) this.parts.push(b[i] & 0xff);
    return this;
  }
  zeros(n: number) {
    for (let i = 0; i < n; i++) this.parts.push(0);
    return this;
  }
  str(s: string) {
    const b = encode1250(s);
    return this.u32(b.length).bytes(b);
  }
  fixedStr(s: string, n: number) {
    const b = encode1250(s);
    for (let i = 0; i < n; i++) this.parts.push(i < b.length ? b[i] : 0);
    return this;
  }
  get pos() {
    return this.parts.length;
  }
  build(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

export interface TestObject {
  x: number;
  y: number;
  z: number;
  template: number;
  body?: (w: BinWriter) => void;
}

/** Minimal SoD map: no players, given tiles generator, templates and objects. */
export function buildSodMap(opts: {
  size: number;
  levels: 1 | 2;
  name?: string;
  tile?: (x: number, y: number, z: number) => number[];
  templates: { def: string; cls: number; sub?: number; passable?: number[]; visitable?: number[] }[];
  objects: TestObject[];
}): Uint8Array {
  const w = new BinWriter();
  w.u32(0x1c).u8(1).u32(opts.size).u8(opts.levels === 2 ? 1 : 0).str(opts.name ?? 'Test').str('desc').u8(1).u8(0);
  for (let p = 0; p < 8; p++) w.u8(0).u8(0).zeros(13); // not playable
  w.u8(0xff); // victory: none
  w.u8(0xff); // loss: none
  w.u8(0); // teams
  w.zeros(20).u32(0); // allowed heroes, placeholders
  w.u8(0); // disposed heroes
  w.zeros(31);
  w.zeros(18).zeros(9).zeros(4); // artifacts, spells, skills
  w.u32(0); // rumors
  w.zeros(156); // predefined heroes
  for (let z = 0; z < opts.levels; z++)
    for (let y = 0; y < opts.size; y++)
      for (let x = 0; x < opts.size; x++) w.bytes(opts.tile?.(x, y, z) ?? [2, 0, 0, 0, 0, 0, 0]);
  w.u32(opts.templates.length);
  for (const t of opts.templates) {
    w.str(t.def)
      .bytes(t.passable ?? [0xff, 0xff, 0xff, 0xff, 0x3f, 0x3f]) // default: 2x2 blocked (anchor = bit 0x80)
      .bytes(t.visitable ?? [0, 0, 0, 0, 0, 0])
      .u16(0x1ff)
      .u16(0)
      .u32(t.cls)
      .u32(t.sub ?? 0)
      .u8(0)
      .u8(0)
      .zeros(16);
  }
  w.u32(opts.objects.length);
  for (const o of opts.objects) {
    w.u8(o.x).u8(o.y).u8(o.z).u32(o.template).zeros(5);
    o.body?.(w);
  }
  w.zeros(8); // events etc. (ignored)
  return w.build();
}

/** Body of a SoD hero object with a custom name and nothing else set. */
export function sodHeroBody(name: string, owner: number, type: number) {
  return (w: BinWriter) => {
    w.u32(1).u8(owner).u8(type).u8(1).str(name);
    w.u8(0); // has exp
    w.u8(0); // portrait
    w.u8(0); // sec skills
    w.u8(0); // garrison
    w.u8(0); // formation
    w.u8(0); // artifacts
    w.u8(0); // patrol
    w.u8(0); // bio
    w.u8(0xff); // gender
    w.u8(0); // spells
    w.u8(0); // primary
    w.zeros(16);
  };
}

export async function gzip(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('gzip');
  const out = new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(cs));
  return new Uint8Array(await out.arrayBuffer());
}

export async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const out = new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(cs));
  return new Uint8Array(await out.arrayBuffer());
}

// ---------------------------------------------------------------- DEF / LOD

export interface TestFrame {
  name: string;
  /** Compression format 0–3. Format 3 needs a width divisible by 32. */
  format: 0 | 1 | 2 | 3;
  /** Palette indices of the stored rectangle (w × h). */
  pixels: number[];
  w: number;
  h: number;
  /** Position of the stored rectangle inside the full sprite (default 0, 0). */
  left?: number;
  top?: number;
}

/** Row of palette indices → format 1 segments (fill = [value, len-1], raw = [0xff, len-1, bytes]). */
function rleFormat1(row: number[]): number[] {
  const out: number[] = [];
  for (let x = 0; x < row.length; ) {
    let n = 1;
    while (x + n < row.length && row[x + n] === row[x] && n < 256) n++;
    if (row[x] === 0xff) out.push(0xff, n - 1, ...row.slice(x, x + n));
    else out.push(row[x], n - 1);
    x += n;
  }
  return out;
}

/** Row → format 2/3 segments: byte = code << 5 | (len-1); code 0–6 fills with that index, 7 = raw. */
function rleFormat2(row: number[]): number[] {
  const out: number[] = [];
  for (let x = 0; x < row.length; ) {
    let n = 1;
    if (row[x] < 7) {
      while (x + n < row.length && row[x + n] === row[x] && n < 32) n++;
      out.push((row[x] << 5) | (n - 1));
    } else {
      while (x + n < row.length && row[x + n] >= 7 && n < 32) n++;
      out.push(0xe0 | (n - 1), ...row.slice(x, x + n));
    }
    x += n;
  }
  return out;
}

function encodeFrameData(f: TestFrame): number[] {
  const rows = Array.from({ length: f.h }, (_, y) => f.pixels.slice(y * f.w, (y + 1) * f.w));
  if (f.format === 0) return f.pixels;
  const encoded = rows.map(f.format === 1 ? rleFormat1 : rleFormat2);
  const out: number[] = [];
  if (f.format === 1) {
    let off = 4 * f.h;
    for (const r of encoded) {
      out.push(off & 0xff, (off >> 8) & 0xff, (off >> 16) & 0xff, off >>> 24);
      off += r.length;
    }
  } else {
    const perRow = f.format === 2 ? 1 : f.w / 32; // format 3: one u16 per 32-px block, decoder uses the first
    let off = 2 * f.h * perRow;
    for (const r of encoded) {
      for (let i = 0; i < perRow; i++) out.push(off & 0xff, off >> 8);
      off += r.length;
    }
  }
  for (const r of encoded) out.push(...r);
  return out;
}

/** DEF file with the given groups of frames (each frame stored once, no sharing). */
export function buildDef(opts: {
  type?: number;
  width: number;
  height: number;
  palette?: Uint8Array;
  groups: { id: number; frames: TestFrame[] }[];
}): Uint8Array {
  const pal = opts.palette ?? Uint8Array.from({ length: 768 }, (_, i) => (i * 7) & 0xff);
  const header = new BinWriter().u32(opts.type ?? 0x43).u32(opts.width).u32(opts.height).u32(opts.groups.length).bytes(pal);
  let headerSize = header.pos;
  for (const g of opts.groups) headerSize += 16 + g.frames.length * (13 + 4);
  const frameBlobs: number[][] = [];
  const offsets: number[][] = [];
  let off = headerSize;
  for (const g of opts.groups) {
    const groupOffsets: number[] = [];
    for (const f of g.frames) {
      const data = encodeFrameData(f);
      const blob = new BinWriter()
        .u32(data.length)
        .u32(f.format)
        .u32(opts.width)
        .u32(opts.height)
        .u32(f.w)
        .u32(f.h)
        .u32(f.left ?? 0)
        .u32(f.top ?? 0)
        .bytes(data)
        .build();
      groupOffsets.push(off);
      frameBlobs.push(Array.from(blob));
      off += blob.length;
    }
    offsets.push(groupOffsets);
  }
  const w = header;
  opts.groups.forEach((g, gi) => {
    w.u32(g.id).u32(g.frames.length).zeros(8);
    for (const f of g.frames) w.fixedStr(f.name, 13);
    for (const o of offsets[gi]) w.u32(o);
  });
  for (const b of frameBlobs) w.bytes(b);
  return w.build();
}

/** LOD archive; entries with `packed` are stored zlib-compressed (pass already deflated data). */
export function buildLod(entries: { name: string; data: Uint8Array; packed?: Uint8Array; type?: number }[]): Uint8Array {
  const w = new BinWriter();
  w.u32(0x00444f4c).u32(200).u32(entries.length).zeros(80);
  let off = 92 + entries.length * 32;
  for (const e of entries) {
    w.fixedStr(e.name, 16).u32(off).u32(e.data.length).u32(e.type ?? 0x43).u32(e.packed?.length ?? 0);
    off += (e.packed ?? e.data).length;
  }
  for (const e of entries) w.bytes(e.packed ?? e.data);
  return w.build();
}

export interface TestSavePlayer {
  heroes?: number[];
  selected?: number;
  /** 3 = human (PLAYER.kind), AI 0–2. */
  kind?: number;
  towns?: number[];
  resources?: number[];
}

/**
 * The 8 player records of a savegame (docs/SAVEGAME_FORMAT.md): SoD 0x8F B, HotA 0x95 B per record.
 * Missing players are written as out of the game (no heroes, no towns).
 */
export function savePlayerRecords(game: 'SoD' | 'HotA', players: Partial<Record<number, TestSavePlayer>>): Uint8Array {
  const size = game === 'HotA' ? 0x95 : 0x8f;
  const w = new BinWriter();
  for (let c = 0; c < 8; c++) {
    const p = players[c] ?? {};
    const start = w.pos;
    const heroes = p.heroes ?? [];
    w.u8(c).u8(heroes.length).u8(p.selected ?? 0xff);
    for (let k = 0; k < 8; k++) w.u8(heroes[k] ?? 0xff);
    w.u8(0x10).u8(0x61); // two more hero ids (tavern?), not read
    w.u8(0).u8(p.kind ?? 0).zeros(4);
    w.bytes([0xff, 0x03, 0xff, 0x3f, 0xff]);
    const towns = p.towns ?? [];
    w.u8(towns.length).u8(0xff);
    for (let k = 0; k < 48; k++) w.u8(towns[k] ?? 0xff);
    w.zeros(0x62 - (w.pos - start));
    for (let k = 0; k < 7; k++) w.u32(p.resources?.[k] ?? 0);
    w.zeros(size - (w.pos - start));
  }
  return w.build();
}

/** Block with the current date as found right after the hero array: `00 08`, 5 B, `7F`, 3 B, u16 day, week, month. */
export function saveDateBlock(month: number, week: number, day: number): Uint8Array {
  return new BinWriter().u8(0).u8(8).bytes([0xff, 0xff, 0xff, 0xff, 0xff, 0x7f, 0, 2, 0]).u16(day).u16(week).u16(month).zeros(8).build();
}

/** Mine array record: owner, type, then (HotA) guards, position x, y, z at the end. SoD 8 B, HotA 0x3E B. */
export function saveMineRecords(game: 'SoD' | 'HotA', mines: { x: number; y: number; z: number; owner?: number; type?: number }[]): Uint8Array {
  const size = game === 'HotA' ? 0x3e : 8;
  const w = new BinWriter().u8(mines.length);
  for (const m of mines) {
    w.u8(m.owner ?? 0xff).u8(m.type ?? 0).u8(0).u8(0xff);
    w.zeros(size - 7);
    w.u8(m.x).u8(m.y).u8(m.z);
  }
  return w.build();
}

/** Town array record: index, owner, 2 B, faction, x, y, z (entrance), then the rest; HotA adds a u16-prefixed name. */
export function saveTownRecords(game: 'SoD' | 'HotA', towns: { x: number; y: number; z: number; owner?: number; faction?: number; name?: string }[]): Uint8Array {
  const w = new BinWriter().u8(towns.length);
  towns.forEach((t, i) => {
    const start = w.pos;
    w.u8(i).u8(t.owner ?? 0xff).u8(0).u8(0).u8(t.faction ?? 0).u8(t.x).u8(t.y).u8(t.z);
    w.bytes(new Array(32).fill(0xff));
    if (game === 'HotA') {
      const name = encode1250(t.name ?? 'Town');
      w.zeros(20).u16(name.length).bytes(name).zeros(0x140);
    } else w.zeros(0x1a1 - (w.pos - start));
  });
  return w.build();
}
