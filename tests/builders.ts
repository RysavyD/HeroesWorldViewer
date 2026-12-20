/** Helpers that build synthetic Heroes III binaries for tests (no copyrighted data needed). */
import { deflateSync } from 'node:zlib';
import { blockMasks, Terrain, type GameDate, type MapObject, type Tile, type World } from '../src/model/world.ts';
import type { SnapshotCamera } from '../src/model/snapshot.ts';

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

/**
 * Minimal HotA map (format 0x20) of the given revision (T80), section by section as in docs/H3M_NOTES.md „HotA rev. 10“:
 * HotA header fields, sized bitmasks, map options, optional event scripts (`scripts` = raw bytes the parser must skip),
 * a predefined hero with artifacts (u16 scroll spell from rev. 5), templates, objects and one global event.
 * Object bodies get the revision, so one object list builds for every revision.
 */
export function buildHotaMap(opts: {
  revision: number;
  size: number;
  levels: 1 | 2;
  name?: string;
  tile?: (x: number, y: number, z: number) => number[];
  templates: { def: string; cls: number; sub?: number; passable?: number[]; visitable?: number[] }[];
  objects: { x: number; y: number; z: number; template: number; body?: (w: BinWriter, rev: number) => void }[];
  /** Raw bytes of the event script system (rev. 9+); the parser skips them up to the tiles. */
  scripts?: Uint8Array;
  /** Victory condition 12 (survive N days) instead of none. */
  surviveDays?: number;
}): Uint8Array {
  const rev = opts.revision;
  const w = new BinWriter();
  w.u32(0x20).u32(rev);
  if (rev >= 8) w.u32(1).u32(8).u32(1); // HotA 1.8.1
  if (rev >= 1) w.u8(0).u8(0); // mirror, arena
  if (rev >= 2) w.u32(12); // terrain types
  if (rev >= 5) w.u32(12).u8(0x1f); // town types, difficulties
  if (rev >= 7) w.u8(0); // hire defeated heroes
  if (rev >= 8) w.u8(0); // force version
  if (rev >= 9) w.u32(1).str('shared').u32(7).u8(1); // one variable shared with the campaign
  w.u8(1).u32(opts.size).u8(opts.levels === 2 ? 1 : 0).str(opts.name ?? 'HotA test').str('desc').u8(1).u8(0);
  for (let p = 0; p < 8; p++) w.u8(0).u8(0).zeros(13); // not playable
  if (opts.surviveDays !== undefined) w.u8(12).u8(1).u8(0).u32(opts.surviveDays);
  else w.u8(0xff);
  w.u8(0xff); // loss: none
  w.u8(0); // teams
  w.u32(215).zeros(27).u32(0); // allowed heroes (sized), placeholders
  w.u8(0); // disposed heroes
  w.zeros(31).u8(1).zeros(3); // special months
  if (rev >= 1) w.u32(9).zeros(2); // disabled combinations (sized)
  if (rev >= 3) w.u32(0xffffffff); // round limit −1
  if (rev >= 5) w.zeros(8); // recruitment blocked
  if (rev >= 9) w.u8(opts.scripts ? 1 : 0);
  if (opts.scripts) w.bytes(opts.scripts);
  w.u32(166).zeros(21).zeros(9).zeros(4); // artifacts (sized), spells, skills
  w.u32(1).str('rumor').str('text');
  const heroes = 215;
  w.u32(heroes);
  // hero 0 customized with an artifact in every slot and one in the backpack, the rest default
  w.u8(1).u8(1).u32(1000).u8(0).u8(1);
  const art = () => {
    w.u16(7);
    if (rev >= 5) w.u16(0xffff);
  };
  for (let i = 0; i < 19; i++) art();
  w.u16(1);
  art();
  w.u8(1).str('bio').u8(0).u8(0).u8(0);
  w.zeros(heroes - 1);
  if (rev >= 5) w.zeros(heroes * 6);
  for (let z = 0; z < opts.levels; z++)
    for (let y = 0; y < opts.size; y++)
      for (let x = 0; x < opts.size; x++) w.bytes(opts.tile?.(x, y, z) ?? [2, 0, 0, 0, 0, 0, 0]);
  w.u32(opts.templates.length);
  for (const t of opts.templates) {
    w.str(t.def)
      .bytes(t.passable ?? [0xff, 0xff, 0xff, 0xff, 0x3f, 0x3f])
      .bytes(t.visitable ?? [0, 0, 0, 0, 0, 0])
      .u16(0xfff)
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
    o.body?.(w, rev);
  }
  w.u32(1); // one global event
  hotaEventCommon(w, rev, 'global');
  if (rev >= 5 && rev < 7) w.zeros(14);
  w.zeros(8); // padding
  return w.build();
}

/** Timed event (global or town) of a HotA map, with a script handler from rev. 9. */
export function hotaEventCommon(w: BinWriter, rev: number, name: string) {
  w.str(name).str('message').zeros(7 * 4).u8(0xff).u8(1).u8(1).u16(1).u16(7).zeros(16);
  if (rev >= 7) w.u32(0x1f);
  if (rev >= 9) w.u8(1).u32(3).u8(0); // uses event system: handler id 3
}

/** HotA hero body (owner, type, custom name), with the rev. 5+ level block. */
export function hotaHeroBody(name: string, owner: number, type: number) {
  return (w: BinWriter, rev: number) => {
    sodHeroBody(name, owner, type)(w);
    if (rev >= 5) w.u8(0).u8(0).u32(1);
  };
}

/** HotA town body: built buildings like SoD, spell research (1+), special buildings (5+), one town event. */
export function hotaTownBody(owner: number, built: number[]) {
  return (w: BinWriter, rev: number) => {
    w.u32(0).u8(owner).u8(1).str('Přístav').u8(0).u8(0);
    const bits = new Array(6).fill(0);
    for (const b of built) bits[b >> 3] |= 1 << (b & 7);
    w.u8(1).bytes(bits).zeros(6);
    w.zeros(9).zeros(9);
    if (rev >= 1) w.u8(1);
    if (rev >= 5) w.u32(48).zeros(48);
    w.u32(1);
    hotaEventCommon(w, rev, 'town');
    if (rev >= 5) w.u32(0).u32(48).u32(0).u16(0);
    if (rev >= 7) w.u8(0);
    w.zeros(6).zeros(14).zeros(4);
    w.u8(0xff).zeros(3);
  };
}

/** Wandering monster with a message and an artifact, plus the HotA blocks (3+, 5+). */
export function hotaMonsterBody(count: number) {
  return (w: BinWriter, rev: number) => {
    w.u32(5).u16(count).u8(2).u8(1).str('Grr').zeros(7 * 4).u16(0xffff).u8(0).u8(0).zeros(2);
    if (rev >= 3) w.u32(0xffffffff).u8(0).u32(100).u32(0xffffffff).u32(0xffffffff);
    if (rev >= 5) w.u8(0).u32(0);
  };
}

/** Reward box (event, Pandora's box) with one artifact and one creature. */
function hotaRewardBox(w: BinWriter, rev: number) {
  w.u8(1).str('msg').u8(1);
  for (let i = 0; i < 7; i++) w.u16(i === 0 ? 1 : 0xffff).u16(i === 0 ? 10 : 0);
  w.zeros(4);
  w.u32(500).u32(0).u8(0).u8(0).zeros(7 * 4).zeros(4).u8(0);
  w.u8(1).u16(3);
  if (rev >= 5) w.u16(0xffff);
  w.u8(0).u8(1).u16(4).u16(20).zeros(8);
}

function hotaRewardBoxTail(w: BinWriter, rev: number) {
  if (rev >= 5) w.u32(0).u32(0);
  if (rev >= 6) w.u32(0x1f);
  if (rev >= 9) w.u8(1).u32(1).u8(0);
}

export function hotaEventBody() {
  return (w: BinWriter, rev: number) => {
    hotaRewardBox(w, rev);
    w.u8(0xff).u8(1).u8(0).zeros(4);
    if (rev >= 3) w.u8(1);
    hotaRewardBoxTail(w, rev);
  };
}

export function hotaPandoraBody() {
  return (w: BinWriter, rev: number) => {
    hotaRewardBox(w, rev);
    if (rev >= 5) w.u8(0);
    hotaRewardBoxTail(w, rev);
  };
}

/** Quest of type 10 (HotA) with the given subtype, or „bring artifacts“ (type 5) with two artifacts. */
function hotaQuest(w: BinWriter, rev: number, kind: 'class' | 'days' | 'script' | 'artifacts') {
  if (kind === 'artifacts') {
    w.u8(5).u8(2);
    for (let i = 0; i < 2; i++) {
      w.u16(10 + i);
      if (rev >= 5) w.u16(0xffff);
    }
  } else {
    w.u8(10);
    if (kind === 'class') w.u32(0).u32(24).zeros(3);
    else if (kind === 'days') w.u32(1).u32(30);
    else w.u32(3).u32(2).u8(0);
  }
  w.u32(0xffffffff).str('first').str('next').str('done');
}

/** Seer hut: two quests (class, artifacts), one repeatable (days), seer's name (10+). Before rev. 3 just one quest. */
export function hotaSeerHutBody() {
  return (w: BinWriter, rev: number) => {
    const quest = (kind: 'class' | 'days' | 'artifacts') => {
      hotaQuest(w, rev, rev >= 3 || kind === 'artifacts' ? kind : 'artifacts');
      if (rev >= 10) w.str('timeout');
      w.u8(8).u16(12); // reward: artifact
      if (rev >= 5) w.u16(0xffff);
    };
    if (rev >= 3) {
      w.u32(2);
      quest('class');
      quest('artifacts');
      w.u32(1);
      quest('days');
    } else quest('artifacts');
    if (rev >= 10) w.u8(1).str('Věštec');
    w.zeros(2);
  };
}

/** Quest guard (215) or quest gate (212:1000) with a scripted quest; timeout text from rev. 10. */
export function hotaQuestGuardBody() {
  return (w: BinWriter, rev: number) => {
    hotaQuest(w, rev, rev >= 9 ? 'script' : 'artifacts');
    if (rev >= 10) w.str('timeout');
  };
}

/** Creature bank with two artifacts (3+). */
export function hotaBankBody() {
  return (w: BinWriter, rev: number) => {
    if (rev >= 3) w.u32(0xffffffff).u8(0xff).u32(2).u32(5).u32(6);
  };
}

/** HotA reward block (18 B) of camps, wagons, graves, ancient lamps (5+). */
export function hotaRewardBlockBody() {
  return (w: BinWriter, rev: number) => {
    if (rev >= 5) w.u32(0).u32(0xffffffff).u32(5).u8(6).u32(0).u8(0xff);
  };
}

/** Content + artifact/spell (8 B) of chests, flotsam, universities, jetsam (5+). */
export function hotaContentBody() {
  return (w: BinWriter, rev: number) => {
    if (rev >= 5) w.u32(0xffffffff).u32(0xffffffff);
  };
}

/**
 * Body of a SoD town object (T63): owner, then either custom buildings (`built` = bit indexes in the map's order,
 * VCMI `buildings5.json`: 0 town hall, 1 city hall, 2 capitol, 3 fort, 4 citadel, 5 castle, 11–15 mage guild 1–5)
 * or the plain "has fort" flag.
 */
export function sodTownBody(owner: number, opts: { built?: number[]; fort?: boolean } = {}) {
  return (w: BinWriter) => {
    w.u32(0).u8(owner).u8(0).u8(0).u8(0); // id, owner, no name, no garrison, formation
    if (opts.built) {
      const bits = new Array(6).fill(0);
      for (const b of opts.built) bits[b >> 3] |= 1 << (b & 7);
      w.u8(1).bytes(bits).zeros(6); // built, forbidden
    } else w.u8(0).u8(opts.fort ? 1 : 0);
    w.zeros(9).zeros(9); // obligatory and possible spells
    w.u32(0); // events
    w.u8(0xff).zeros(3); // alignment, junk
  };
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

/**
 * Block with the current date as found right after the hero array: `00 08`, 5 B, a byte that is usually `7F`
 * (hm1a: `0A` after what looks like a position), 3 B, u16 day, week, month.
 */
export function saveDateBlock(month: number, week: number, day: number, marker: number[] = [0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]): Uint8Array {
  return new BinWriter().u8(0).u8(8).bytes(marker).bytes([0, 2, 0]).u16(day).u16(week).u16(month).zeros(8).build();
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

/**
 * Town array record: index, owner, 2 B, faction, x, y, z (entrance), then the rest; HotA adds a u16-prefixed name at
 * +0x46. Buildings (T63): two u64 in the game's order (built, built with implied levels), SoD at +0xC4, HotA 0x59 B
 * after the name. Default: village hall, fort, first dwelling.
 */
export function saveTownRecords(game: 'SoD' | 'HotA', towns: { x: number; y: number; z: number; owner?: number; faction?: number; name?: string; buildings?: bigint }[]): Uint8Array {
  const w = new BinWriter().u8(towns.length);
  const u64 = (v: bigint) => {
    for (let i = 0n; i < 8n; i++) w.u8(Number((v >> (i * 8n)) & 0xffn));
  };
  towns.forEach((t, i) => {
    const start = w.pos;
    const buildings = t.buildings ?? (1n << 10n) | (1n << 7n) | (1n << 30n);
    w.u8(i).u8(t.owner ?? 0xff).u8(0).u8(0).u8(t.faction ?? 0).u8(t.x).u8(t.y).u8(t.z);
    w.bytes(new Array(32).fill(0xff));
    if (game === 'HotA') {
      const name = encode1250(t.name ?? 'Town');
      w.zeros(0x46 - (w.pos - start)).u16(name.length).bytes(name).zeros(0x59);
      u64(buildings);
      u64(buildings);
      w.zeros(0x120);
    } else {
      w.zeros(0xc4 - (w.pos - start));
      u64(buildings);
      u64(buildings);
      w.zeros(0x1a1 - (w.pos - start));
    }
  });
  return w.build();
}

// ---------------------------------------------------------------------------------------- savegame (T22)

/** Hero record offsets as in `HERO_LAYOUTS` (src/formats/h3save.ts), repeated here on purpose. */
const SAVE_HERO_LAYOUT = {
  SoD: { size: 0x429, owner: 0x14, id: 0x1e, armyTypes: 0x85, armyCounts: 0xa1, name: 0xbd },
  HotA: { size: 0x488, owner: 0x1a, id: 0x24, armyTypes: 0x8b, armyCounts: 0xa7, name: 0xc3 },
} as const;

export interface TestSaveHero {
  name: string;
  /** Tile the hero stands on; missing = not on the map. */
  pos?: [number, number, number];
  owner?: number;
  heroClass?: number;
  army?: [creature: number, count: number][];
}

/** One hero record; the hero id is the index in the array. */
export function saveHeroRecord(game: 'SoD' | 'HotA', id: number, h: TestSaveHero): Uint8Array {
  const L = SAVE_HERO_LAYOUT[game];
  const s = new BinWriter();
  const [x, y, z] = h.pos ?? [0xffff, 0xffff, 0xffff];
  s.u16(x).u16(y).u16(z);
  s.zeros(L.owner - s.pos).u8(h.owner ?? 0xff);
  s.zeros(L.id - s.pos).u8(id).u8(h.heroClass ?? 0);
  s.zeros(L.armyTypes - s.pos);
  for (let slot = 0; slot < 7; slot++) s.u32(h.army?.[slot]?.[0] ?? 0xffffffff);
  s.zeros(L.armyCounts - s.pos);
  for (let slot = 0; slot < 7; slot++) s.u32(h.army?.[slot]?.[1] ?? 0);
  s.zeros(L.name - s.pos).fixedStr(h.name, 13);
  s.zeros(L.size - s.pos);
  return s.build();
}

export interface TestSaveTemplate {
  def: string;
  cls: number;
  sub?: number;
  /** 6 bytes each, layout as in .h3m (bit clear = blocked); default: 1×1 blocked and visitable at the anchor. */
  passable?: number[];
  visitable?: number[];
  flat?: boolean;
}

export interface TestSaveObject {
  x: number;
  y: number;
  z: number;
  template: number;
  /** Picked up / defeated: stays in the object list, but no tile refers to it. */
  removed?: boolean;
  /** Mine, lighthouse, dwelling or town: owner written to its array (default 0xFF = nobody). */
  owner?: number;
  /** Town: building bitfield in the game's order (T63), with the implied levels. */
  buildings?: bigint;
}

export interface TestSave {
  game: 'SoD' | 'HotA';
  /** Campaign save (`.cgm`, magic H3SVC). */
  campaign?: boolean;
  size: number;
  levels: 1 | 2;
  name?: string;
  /** SoD header only: u32 name length as in .h3m instead of the u16 of real saves. */
  nameU32?: boolean;
  /** 7 tile bytes as in .h3m: terrain, frame, river, frame, road, frame, mirror. */
  tile?: (x: number, y: number, z: number) => number[];
  templates?: TestSaveTemplate[];
  objects?: TestSaveObject[];
  /** Hero array, index = hero id. Starts with Orrin in real saves; at least 8 records are needed. */
  heroes?: TestSaveHero[];
  players?: Partial<Record<number, TestSavePlayer>>;
  date?: { month: number; week: number; day: number };
  /** The 6 bytes after `00 08` in the date block (default ends in `7F`). */
  dateMarker?: number[];
  /** Order of the dwelling records, as indexes into the save's dwellings (default: object-list order; hm1a differs). */
  dwellingOrder?: number[];
}

const MINE_CLASSES = [53, 220, 42];
const DWELLING_CLASSES = [17, 20];
const TOWN_CLASS = 98;

/** Tile a flaggable object's record points to: its first entrance, else the anchor. */
function entranceOf(o: TestSaveObject, t: TestSaveTemplate): [number, number, number] {
  const vis = t.visitable ?? [0, 0, 0, 0, 0, 0x80];
  for (let dy = 0; dy >= -5; dy--) for (let dx = 0; dx >= -7; dx--) if (vis[5 + dy] & (0x80 >> -dx)) return [o.x + dx, o.y + dy, o.z];
  return [o.x, o.y, o.z];
}

/**
 * Synthetic savegame in the layout verified on real HD Edition / HotA saves (docs/SAVEGAME_FORMAT.md):
 * magic, map header, tiles, templates, objects, mines, dwellings, players, towns, heroes, date — with filler
 * bytes in between where the real files hold data we do not read. Not gzipped (use `gzip()`).
 */
export function buildSave(s: TestSave): Uint8Array {
  const w = new BinWriter();
  const name = encode1250(s.name ?? 'Test');
  const filler = (n: number, seed: number) => {
    for (let i = 0; i < n; i++) w.u8((i * 37 + seed) & 0x7f | 0x80); // high bytes: never valid tile/record data
  };
  w.fixedStr(s.campaign ? 'H3SVC' : 'H3SVG', 8);
  if (s.game === 'HotA') {
    w.zeros(0x40 - w.pos).u32(0x1c).zeros(0x50 - 0x44).u32(0xd7).u16(0);
    w.bytes([0x1f, 0, 0, 0x01]).u32(s.size).u8(s.levels - 1).u16(name.length).bytes(name).u16(0);
  } else {
    w.u32(0x12).zeros(0x2c - w.pos);
    w.u32(0x1c).u8(1).u32(s.size).u8(s.levels - 1);
    if (s.nameU32) w.u32(name.length).bytes(name).u32(0);
    else w.u16(name.length).bytes(name).u16(0);
  }
  filler(301, 3);

  const templates = s.templates ?? [];
  const objects = s.objects ?? [];
  const refs = new Map<number, number[]>();
  objects.forEach((o, i) => {
    if (o.removed || o.x >= s.size || o.y >= s.size) return;
    const key = (o.z * s.size + o.y) * s.size + o.x;
    refs.set(key, [...(refs.get(key) ?? []), i]);
  });
  for (let z = 0; z < s.levels; z++) {
    for (let y = 0; y < s.size; y++) {
      for (let x = 0; x < s.size; x++) {
        const t = s.tile?.(x, y, z) ?? [z ? 6 : 2, 0, 0, 0, 0, 0, 0];
        w.bytes(t.slice(0, 7)).zeros(11);
        const list = refs.get((z * s.size + y) * s.size + x) ?? [];
        w.u32(list.length);
        for (const i of list) w.u16(i).u8(0).u8(1);
      }
    }
  }
  w.u32(templates.length);
  for (const t of templates) {
    const def = encode1250(t.def);
    w.u16(def.length).bytes(def).u8(1).u8(1).zeros(6);
    w.bytes(t.passable ?? [0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]).zeros(6);
    w.bytes(t.visitable ?? [0, 0, 0, 0, 0, 0x80]);
    w.u16(t.cls).u32(t.sub ?? 0).u8(t.flat ? 1 : 0);
  }
  w.u32(objects.length);
  for (const o of objects) w.u8(o.x).u8(o.y).u8(o.z).u16(o.template);
  filler(97, 11);

  const of = (classes: number[]) => objects.filter((o) => classes.includes(templates[o.template].cls));
  const mines = of(MINE_CLASSES);
  w.bytes(
    saveMineRecords(
      s.game,
      mines.map((o) => {
        const [x, y, z] = entranceOf(o, templates[o.template]);
        return { x, y, z, owner: o.owner, type: templates[o.template].sub };
      }),
    ),
  );
  const listed = of(DWELLING_CLASSES);
  const dwellings = s.dwellingOrder?.map((i) => listed[i]) ?? listed;
  w.u16(dwellings.length);
  for (const o of dwellings) {
    const t = templates[o.template];
    const start = w.pos;
    w.u8(o.owner ?? 0xff).u8(t.cls).u8(t.sub ?? 0).zeros(15 - (w.pos - start)).u8(o.x).u8(o.y).u8(o.z);
    w.zeros(0x4b - (w.pos - start));
  }
  filler(41, 5);
  w.bytes(savePlayerRecords(s.game, s.players ?? {}));
  w.bytes(
    saveTownRecords(
      s.game,
      of([TOWN_CLASS]).map((o) => {
        const [x, y, z] = entranceOf(o, templates[o.template]);
        return { x, y, z, owner: o.owner, faction: templates[o.template].sub, buildings: o.buildings };
      }),
    ),
  );
  filler(77, 9);
  (s.heroes ?? []).forEach((h, id) => w.bytes(saveHeroRecord(s.game, id, h)));
  filler(23, 1);
  if (s.date) w.bytes(saveDateBlock(s.date.month, s.date.week, s.date.day, s.dateMarker));
  w.zeros(64);
  return w.build();
}

// ---------------------------------------------------------------- synthetic worlds (T67+)

const tile = (terrain: number = Terrain.Grass): Tile => ({ terrain, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 });

/** size×size grass world, one level, with objects; `water` tiles are water. */
export function grassWorld(size: number, objects: MapObject[] = [], water: [number, number][] = []): World {
  const tiles = Array.from({ length: size * size }, () => tile());
  for (const [x, y] of water) tiles[y * size + x] = tile(Terrain.Water);
  return { source: 'demo', name: 't', size, levels: 1, tiles: [tiles], objects, heroes: [], notes: [] };
}

/** World of the golden v1 snapshot link (tests/snapshot.test.ts) — never change it. */
export function goldenWorld(): { world: World; camera: SnapshotCamera } {
  const w = grassWorld(36, [
    { x: 9, y: 6, z: 0, template: { defName: 'm.def', ...blockMasks(2, 1), objClass: 134, objSubclass: 0, printPriority: 0 } },
    { x: 12, y: 9, z: 0, template: { defName: 't.def', ...blockMasks(5, 3, { dx: -2, dy: 0 }), objClass: 98, objSubclass: 2, printPriority: 0 }, owner: 3, town: { faction: 2, fort: 1, capitol: false, mageGuild: 2 } },
  ], [[7, 6]]);
  w.name = 'Zlatý odkaz';
  w.heroes.push({ name: 'X', x: 5, y: 6, z: 0, owner: 0, heroClass: 1 });
  return { world: w, camera: { x: 5, y: 6, z: 0, yaw: 90, pitch: -5, eyeHeight: 1.1, radius: 8, fov: 75 } };
}

// ---------------------------------------------------------------- HoMM2 maps (T93)

export interface TestMp2 {
  size: number;
  name?: string;
  /** Terrain sprite index per tile (default grass 30). */
  terrain?: (x: number, y: number) => number;
  kingdoms?: number[];
  towns?: { x: number; y: number; race: number; castle?: boolean; owner?: number; name?: string; mageGuild?: number }[];
  captures?: { x: number; y: number; type: number }[];
  /** Heroes on the map: color and race give the hero sprite (frame = color × 7 + race). */
  heroes?: { x: number; y: number; color: number; race: number; name?: string; army?: [number, number][] }[];
  /** Rumors: info blocks that belong to no tile. */
  rumors?: string[];
  /** Empty addon records (not linked to any tile). */
  addons?: number;
  /**
   * Objects (T94): a w × h block of ground parts ending at (x, y) with one UID; type ≥ 128 is put on the action
   * tile (default the bottom-right one) and type − 128 on the others. `roof` adds a top part row above (with that type).
   */
  objects?: { x: number; y: number; w?: number; h?: number; type: number; icn: number; frame?: number; layer?: number; action?: [number, number]; roof?: boolean }[];
  /** Road (ICN ROAD frame 0) and stream (ICN STREAM) tiles, terrain layer. */
  roads?: [number, number][];
  streams?: [number, number][];
}

/** Synthetic HoMM2 map in the layout verified on the original 97 maps (docs/H2_NOTES.md). */
export function buildMp2(m: TestMp2): Uint8Array {
  const w = new BinWriter();
  w.u8(0x5c).zeros(3).u16(1).u8(m.size).u8(m.size);
  const k = new Array(6).fill(0);
  for (const c of m.kingdoms ?? [0]) k[c] = 1;
  w.bytes(k).bytes(k).bytes(k.map((v) => (v ? 1 : 0)));
  w.zeros(58 - w.pos).fixedStr(m.name ?? 'Test', 16);
  w.zeros(118 - w.pos).fixedStr('Popis mapy', 200);
  w.zeros(420 - w.pos).u32(m.size).u32(m.size);

  // info blocks: towns and heroes in tile order of their metadata (1-based), then rumors
  const blocks: Uint8Array[] = [];
  const tileMeta = new Map<number, { type: number; icn?: number; image?: number; meta: number }>();
  for (const t of m.towns ?? []) {
    const b = new BinWriter().u8(t.owner ?? 0xff).zeros(5).u8(t.mageGuild ?? 0).zeros(17);
    b.u8(t.name ? 1 : 0).fixedStr(t.name ?? '', 13).u8(t.race).u8(t.castle ? 1 : 0).zeros(30);
    blocks.push(b.build());
    tileMeta.set(t.y * m.size + t.x, { type: 163, meta: blocks.length });
  }
  for (const h of m.heroes ?? []) {
    const b = new BinWriter().u8(0).u8(h.army ? 1 : 0);
    const army = h.army ?? [];
    for (let s = 0; s < 5; s++) b.u8(army[s]?.[0] ?? 0);
    for (let s = 0; s < 5; s++) b.u16(army[s]?.[1] ?? 0);
    b.zeros(45 - 17).u8(h.name ? 1 : 0).fixedStr(h.name ?? '', 13).zeros(76 - 59);
    blocks.push(b.build());
    tileMeta.set(h.y * m.size + h.x, { type: 183, icn: 21, image: h.color * 7 + h.race, meta: blocks.length });
  }
  for (const text of m.rumors ?? []) blocks.push(new BinWriter().u8(0).zeros(7).fixedStr(text, text.length + 1).build());

  // sprite parts per tile: the first ground / top part goes into the tile record, the rest into linked addons
  type Part = { icn: number; frame: number; layer: number; uid: number };
  const cells = Array.from({ length: m.size * m.size }, () => ({ ground: [] as Part[], top: [] as Part[], type: 0 }));
  let uid = 100;
  for (const o of m.objects ?? []) {
    uid++;
    const [ax, ay] = o.action ?? [o.x, o.y];
    for (let y = o.y - (o.h ?? 1) + 1; y <= o.y; y++) {
      for (let x = o.x - (o.w ?? 1) + 1; x <= o.x; x++) {
        const c = cells[y * m.size + x];
        c.ground.push({ icn: o.icn, frame: o.frame ?? 0, layer: o.layer ?? 0, uid });
        c.type = o.type >= 128 && (x !== ax || y !== ay) ? o.type - 128 : o.type;
        if (o.roof && y === o.y - (o.h ?? 1) + 1 && y > 0) {
          // the roof covers the tile above, which takes the building's (non-action) type like in the original maps
          const above = cells[(y - 1) * m.size + x];
          above.top.push({ icn: o.icn, frame: 99, layer: 0, uid });
          above.type = o.type >= 128 ? o.type - 128 : o.type;
        }
      }
    }
  }
  for (const [x, y] of m.roads ?? []) cells[y * m.size + x].ground.push({ icn: 30, frame: 0, layer: 3, uid: ++uid });
  for (const [x, y] of m.streams ?? []) cells[y * m.size + x].ground.push({ icn: 45, frame: 0, layer: 3, uid: ++uid });
  const addons: { next: number; g?: Part; t?: Part }[] = [];
  const dummy = Math.max(m.addons ?? 0, cells.some((c) => c.ground.length > 1 || c.top.length > 1) ? 1 : 0);
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      const i = y * m.size + x;
      const o = tileMeta.get(i);
      const c = cells[i];
      const g = c.ground[0];
      const t = c.top[0];
      let next = 0;
      for (let k = Math.max(c.ground.length, c.top.length) - 1; k >= 1; k--) {
        addons.push({ next, g: c.ground[k], t: c.top[k] });
        next = dummy + addons.length - 1;
      }
      const q = ((o?.meta ?? 0) << 3) | (g?.layer ?? 0);
      w.u16(m.terrain?.(x, y) ?? 30).u8((o?.icn ?? g?.icn ?? 0) << 2).u8(o?.image ?? g?.frame ?? 0xff).u8(q & 0xff).u8(q >> 8);
      w.u8((t?.icn ?? 0) << 2).u8(t?.frame ?? 0xff).u8(0).u8(o?.type ?? c.type).u16(next).u32(g?.uid ?? 0).u32(t?.uid ?? 0);
    }
  }
  w.u32(dummy + addons.length);
  for (let i = 0; i < dummy; i++) w.u16(0).u8(0).u8(0xff).u8(0).u8(0).u8(0xff).u32(0).u32(0);
  // the bottom ICN byte of an addon is stored halved
  for (const a of addons) w.u16(a.next).u8((a.g?.icn ?? 0) << 1).u8(a.g?.frame ?? 0xff).u8(a.g?.layer ?? 0).u8((a.t?.icn ?? 0) << 2).u8(a.t?.frame ?? 0xff).u32(a.g?.uid ?? 0).u32(a.t?.uid ?? 0);
  const table = (rows: { x: number; y: number; type: number }[], n: number) => {
    for (let i = 0; i < n; i++) rows[i] ? w.u8(rows[i].x).u8(rows[i].y).u8(rows[i].type) : w.u8(0xff).u8(0xff).u8(0xff);
  };
  table((m.towns ?? []).map((t) => ({ x: t.x, y: t.y, type: t.race | (t.castle ? 0x80 : 0) })), 72);
  table(m.captures ?? [], 144);
  w.u8(0); // obelisks
  const count = blocks.length + 1;
  w.u8(count & 0xff).u8(count >> 8).u8(0).u8(0);
  for (const b of blocks) w.u16(b.length).bytes(b);
  w.u32(1234);
  return w.build();
}

// ---------------------------------------------------------------- fheroes2 saves (T98)

export interface TestFh2Save {
  size: number;
  mapFile?: string;
  name?: string;
  date?: GameDate;
  /** fheroes2 color bits of the kingdoms and of the human players. */
  kingdoms?: number;
  humans?: number;
  terrain?: (x: number, y: number) => number;
  /** Heroes standing on the map: index into the hero array (1–54 = races by 9), name and owner color bit. */
  heroes?: { x: number; y: number; id: number; name: string; color: number }[];
  /** Length of the hero array (the game has 73). */
  heroCount?: number;
  /** Captured objects by entrance tile: object type (151 mine, 163 castle) and owner color bit. */
  captured?: { x: number; y: number; type: number; color: number }[];
  /** Save format version (default 10032). */
  version?: number;
}

/** Synthetic fheroes2 save in the layout of format 10032 (docs/H2_NOTES.md, „Savy fheroes2“). */
export function buildFh2Save(s: TestFh2Save): Uint8Array {
  const out: number[] = [];
  const u8 = (v: number) => out.push(v & 0xff);
  const u16 = (v: number) => out.push((v >> 8) & 0xff, v & 0xff);
  const u32 = (v: number) => out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  const str = (t: string) => {
    const b = new TextEncoder().encode(t);
    u32(b.length);
    out.push(...b);
  };
  // body
  u32(s.size);
  u32(s.size);
  u32(s.size * s.size);
  const on = new Map((s.heroes ?? []).map((h) => [h.y * s.size + h.x, h]));
  for (let i = 0; i < s.size * s.size; i++) {
    const h = on.get(i);
    u32(i);
    u16(s.terrain?.(i % s.size, Math.floor(i / s.size)) ?? 40);
    u8(0);
    u16(0xff);
    u8(0); u32(0); u8(0); u8(0); // main object part
    u16(h ? 183 : 0);
    u8(0x3f);
    u32(3); u32(0); u32(0); u32(0);
    u8(h ? h.id : 0xff);
    u8(0);
    u32(0);
    u32(0);
    u8(0);
  }
  const count = s.heroCount ?? 73;
  u32(count);
  for (let id = 0; id < count; id++) {
    const h = s.heroes?.find((x) => x.id === id);
    for (let k = 0; k < 4; k++) u32(1); // primary skills
    u16(h ? h.x : 0xffff); u16(h ? h.y : 0xffff);
    for (let k = 0; k < 40; k++) u8(0);
    str(h?.name ?? (id ? `Hero${String.fromCharCode(65 + (id % 26))}` : 'Unknown'));
    u8(h?.color ?? 0);
    for (let k = 0; k < 60; k++) u8(0);
  }
  for (let k = 0; k < 37; k++) u8(0xee); // castles, kingdoms, rumors, events (not decoded)
  const cap = [...(s.captured ?? [])].sort((a, b) => a.y * s.size + a.x - (b.y * s.size + b.x));
  u32(cap.length);
  for (const c of cap) {
    u32(c.y * s.size + c.x);
    u16(c.type);
    u8(c.color);
    u32(0);
    u32(0);
  }
  u16(0xff03);
  const body = new Uint8Array(out);
  const zip = new Uint8Array(deflateSync(body));
  out.length = 0;
  // header
  u16(0xff03);
  str(String(s.version ?? 10032));
  u16(s.version ?? 10032);
  u16(0x4000);
  str(s.mapFile ?? 'TEST.MP2');
  str(s.name ?? 'Test');
  str('Popis');
  u16(s.size); u16(s.size);
  u8(1);
  u8(6);
  for (let c = 0; c < 6; c++) { u8(0); u8(1 << c); }
  u8(s.kingdoms ?? 1); u8(s.humans ?? 1); u8(s.kingdoms ?? 1); u8(0);
  for (let k = 0; k < 12; k++) u8(0);
  u32(0x6b27daf0);
  u8(1);
  u32(1);
  const d = s.date ?? { month: 1, week: 1, day: 1 };
  u32(d.day); u32(d.week); u32(d.month);
  u8(0); u32(0); // language, creator notes
  u32(body.length);
  u32(zip.length);
  u32(0);
  return new Uint8Array([...out, ...zip]);
}

// ---------------------------------------------------------------- original HoMM2 saves (T106)

export interface TestH2Save {
  size: number;
  /** The Price of Loyalty (`.GX1`, 250 B hero records) instead of The Succession Wars (`.GM1`, 236 B). */
  pol?: boolean;
  /** HoMM2 colors of the kingdoms and those a human may play (map header). */
  kingdoms: number[];
  humans: number[];
  terrain?: (x: number, y: number) => number;
  /** Heroes on the map by id (0 Lord Kilburn, 1 Sir Gallant, …); kingdom = owner index, human first. */
  heroes?: { id: number; x: number; y: number; kingdom: number; race: number }[];
  castles?: { x: number; y: number; race: number; kingdom: number }[];
  /** Tile objects: type, bottom sprite (ICN type, frame) and top sprite (an ownership flag: ICN 14). */
  tiles?: { x: number; y: number; type: number; icn?: number; frame?: number; icn2?: number; frame2?: number }[];
  /** The save's file name record and the date after it. */
  date?: { day: number; week: number; month: number };
}

/** Synthetic original HoMM2 save in the layout of docs/H2SAVE_FORMAT.md. */
export function buildH2Save(s: TestH2Save): Uint8Array {
  const w = new BinWriter();
  if (s.pol) w.u32(0xffffffff);
  w.u32(s.size).u32(s.size);
  const header = buildMp2({ size: s.size, kingdoms: s.kingdoms, name: 'Ostrovy' }).slice(0, 428);
  for (let c = 0; c < 6; c++) header[14 + c] = s.humans.includes(c) ? 1 : 0;
  const after = new Uint8Array(1500);
  if (s.date) {
    after.set(new TextEncoder().encode('O2B.GX1'), 663 - 428);
    after.set([s.date.day, 0, s.date.week, 0, s.date.month, 0], 663 - 428 + 29);
  }
  w.bytes(header).bytes(after);
  const rec = s.pol ? 250 : 236;
  for (let id = 0; id < 60; id++) {
    const h = s.heroes?.find((x) => x.id === id);
    const name = id === 0 ? 'Lord Kilburn' : id === 1 ? 'Sir Gallant' : `Hero${String.fromCharCode(65 + (id % 26))}`;
    const r = new BinWriter().zeros(7).u8(h ? h.kingdom : 0xff).zeros(6).fixedStr(name, 13).u8(h?.race ?? Math.floor(id / 9)).u8(id);
    r.u32(h?.x ?? 0xffffffff).u32(h?.y ?? 0xffffffff);
    const b = r.build();
    w.bytes(b).zeros(rec - b.length);
  }
  w.bytes([0xff, 0xff, 0xff]).zeros(40);
  for (let i = 0; i < 72; i++) {
    const c = s.castles?.[i];
    w.u8(i).u8(c ? c.kingdom : 0xff).u8(0).u8(c?.race ?? 0).u8(c?.x ?? 0).u8(c?.y ?? 0).zeros(94);
  }
  w.zeros(300);
  for (let y = 0; y < s.size; y++) {
    for (let x = 0; x < s.size; x++) {
      const t = s.tiles?.find((o) => o.x === x && o.y === y);
      w.u16(s.terrain?.(x, y) ?? 40).u8((t?.icn ?? 0) << 2).u8(t?.frame ?? 0xff).u8(0).u8(0).u8((t?.icn2 ?? 0) << 2).u8(t?.frame2 ?? 0xff);
      w.u8(0).u8(t?.type ?? 0).u16(0);
    }
  }
  w.zeros(500);
  return w.build();
}

// --- HoMM2 AGG / ICN / TIL (T92) ---------------------------------------------------------------------------------

/** AGG archive with a valid name hash for every entry (`hash` overrides the stored hash of the first entry). */
export function buildAgg(entries: { name: string; data: Uint8Array }[], opts: { hash?: number } = {}): Uint8Array {
  const head = 2 + entries.length * 12;
  const size = head + entries.reduce((n, e) => n + e.data.length, 0) + entries.length * 15;
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  v.setUint16(0, entries.length, true);
  let offset = head;
  entries.forEach((e, i) => {
    let hash = 0;
    let sum = 0;
    for (let k = e.name.length - 1; k >= 0; k--) {
      const c = e.name.toUpperCase().charCodeAt(k);
      hash = (((hash << 5) >>> 0) + (hash >>> 25)) >>> 0;
      sum = (sum + c) >>> 0;
      hash = (hash + sum + c) >>> 0;
    }
    v.setUint32(2 + i * 12, i === 0 && opts.hash !== undefined ? opts.hash : hash, true);
    v.setUint32(6 + i * 12, offset, true);
    v.setUint32(10 + i * 12, e.data.length, true);
    out.set(e.data, offset);
    offset += e.data.length;
  });
  entries.forEach((e, i) => out.set(encode1250(e.name), offset + i * 15));
  return out;
}

/** One ICN sprite: rows of codes (−1 transparent, 0–255 color, `s2`–`s5` shadow levels). */
export interface TestIcnSprite {
  x?: number;
  y?: number;
  rows: (number | 's2' | 's3' | 's4' | 's5')[][];
  mono?: boolean;
}

function icnRle(s: TestIcnSprite): number[] {
  const out: number[] = [];
  for (const row of s.rows) {
    let i = 0;
    while (i < row.length) {
      const c = row[i];
      let n = 1;
      while (i + n < row.length && row[i + n] === c && n < 60) n++;
      if (c === -1) out.push(0x80 + n);
      else if (s.mono) out.push(n);
      else if (typeof c === 'string') {
        const level = Number(c.slice(1));
        out.push(0xc0, 0x40 | ((level - 2) << 2) | (n <= 3 ? n : 0));
        if (n > 3) out.push(n);
      } else if (n > 1) out.push(0xc1, n, c);
      else {
        // literal run of differing colors
        let k = 0;
        while (i + k < row.length && typeof row[i + k] === 'number' && row[i + k] !== -1 && (k === 0 || row[i + k] !== row[i + k - 1]) && k < 0x7f) k++;
        out.push(k, ...(row.slice(i, i + k) as number[]));
        n = k;
      }
      i += n;
    }
    out.push(0);
  }
  out.push(0x80);
  return out;
}

export function buildIcn(sprites: TestIcnSprite[]): Uint8Array {
  const data = sprites.map(icnRle);
  const headers = sprites.length * 13;
  const total = headers + data.reduce((n, d) => n + d.length, 0);
  const out = new Uint8Array(6 + total);
  const v = new DataView(out.buffer);
  v.setUint16(0, sprites.length, true);
  v.setUint32(2, total, true);
  let offset = headers;
  sprites.forEach((s, i) => {
    const h = 6 + i * 13;
    v.setInt16(h, s.x ?? 0, true);
    v.setInt16(h + 2, s.y ?? 0, true);
    v.setUint16(h + 4, s.rows[0]?.length ?? 0, true);
    v.setUint16(h + 6, s.rows.length, true);
    out[h + 8] = s.mono ? 0x20 : 0;
    v.setUint32(h + 9, offset, true);
    out.set(data[i], 6 + offset);
    offset += data[i].length;
  });
  return out;
}

export function buildTil(w: number, h: number, tiles: number[][]): Uint8Array {
  const out = new Uint8Array(6 + tiles.length * w * h);
  const v = new DataView(out.buffer);
  v.setUint16(0, tiles.length, true);
  v.setUint16(2, w, true);
  v.setUint16(4, h, true);
  tiles.forEach((t, i) => out.set(t, 6 + i * w * h));
  return out;
}
