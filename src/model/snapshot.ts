/**
 * Snapshot `v1` (T72): what a shared link `…/#v1=…` carries — the part of the world in sight plus the camera, in a
 * few kB. Binary, deflate-raw, base64url. The format is frozen (golden strings in the tests); a change means `v2`
 * with the `v1` decoder kept. Byte layout: `docs/SNAPSHOT_FORMAT.md`. No DOM, tested in Node.
 *
 * `decodeSnapshot` returns an ordinary `World`, so the scene is built the same way as from a save:
 * - the crop (radius + margin) is exact: terrain, rivers, roads, objects (templates deduplicated), heroes;
 * - the rest of the level comes from a coarse summary (dominant terrain per 4 × 4 block, mountains per block),
 *   enough for the horizon ring (`terrain/horizon.ts` reads up to 250 tiles away);
 * - coordinates stay absolute, so the seeds of models (hash of x, y, z, class) and the picture match the original.
 */
import { Terrain, type MapObject, type ObjectTemplate, type Tile, type TownInfo, type World } from './world.ts';

export const SNAPSHOT_VERSION = 1;
/** Limit of the encoded string (base64url, without `v1=`). */
export const SNAPSHOT_LIMIT = 8 * 1024;
/** Extra tiles around the radius: objects up to 4 tiles past the radius are built (`nearViewpoint`), heights need neighbours. */
export const CROP_MARGIN = 4;
/** Block size of the coarse summary of the level. */
export const SUMMARY_BLOCK = 4;
/** Header flag (T102): the world is from HoMM2 (`World.game = 'h2'`). Old decoders ignore flags, so `v1` stays as it is. */
export const FLAG_H2 = 1;
/**
 * Classes of HoMM2-only objects (300–308, `H2_CLASS`) do not fit the u8 class: in a HoMM2 snapshot they are stored
 * as class − 68 (232–240, above the last HoMM3 class 231).
 */
const H2_CLASS_SHIFT = 68;
/** HoMM2 race → HoMM3 hero class (`H2_RACE_TO_HERO_CLASS` in mp2.ts), to give heroes their race back. */
const H2_RACE_OF_HERO_CLASS = new Map([0, 12, 3, 11, 5, 9].map((c, race) => [c, race]));
const MAGIC = [0x48, 0x57]; // "HW"
const MOUNTAIN_CLASS = 134;
const TOWN_CLASSES = new Set([98, 77]);
/** Objects anchored this far right / below the crop can still reach into it (templates are up to 8 × 6). */
const ANCHOR_REACH = { x: 7, y: 5 };

export interface SnapshotCamera {
  x: number;
  y: number;
  z: number;
  /** Compass degrees (0 = north). */
  yaw: number;
  pitch: number;
  eyeHeight: number;
  radius: number;
  fov: number;
  /** Time of day 0–1 for T77; undefined = the fixed afternoon. */
  time?: number;
}

export interface DecodedSnapshot {
  world: World;
  camera: SnapshotCamera;
}

export class SnapshotError extends Error {
  readonly reason: 'corrupt' | 'version' | 'too-big';
  constructor(reason: 'corrupt' | 'version' | 'too-big', message: string) {
    super(message);
    this.reason = reason;
  }
}

// ---------------------------------------------------------------- bytes

class Writer {
  private buf = new Uint8Array(4096);
  private n = 0;
  private need(k: number) {
    if (this.n + k <= this.buf.length) return;
    const b = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
    b.set(this.buf.subarray(0, this.n));
    this.buf = b;
  }
  u8(v: number) {
    this.need(1);
    this.buf[this.n++] = v & 0xff;
  }
  u16(v: number) {
    this.u8(v);
    this.u8(v >> 8);
  }
  bytes(b: ArrayLike<number>) {
    this.need(b.length);
    for (let i = 0; i < b.length; i++) this.buf[this.n++] = b[i] & 0xff;
  }
  result(): Uint8Array {
    return this.buf.slice(0, this.n);
  }
}

class Reader {
  private b: Uint8Array;
  pos = 0;
  constructor(b: Uint8Array) {
    this.b = b;
  }
  u8(): number {
    if (this.pos >= this.b.length) throw new SnapshotError('corrupt', 'Odkaz je zkrácený nebo poškozený.');
    return this.b[this.pos++];
  }
  u16(): number {
    return this.u8() | (this.u8() << 8);
  }
  bytes(n: number): Uint8Array {
    if (this.pos + n > this.b.length) throw new SnapshotError('corrupt', 'Odkaz je zkrácený nebo poškozený.');
    const out = this.b.slice(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new SnapshotError('corrupt', 'Odkaz obsahuje neplatné znaky.');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  try {
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    throw new SnapshotError('corrupt', 'Odkaz je poškozený.');
  }
}

// ---------------------------------------------------------------- encode

const clampByte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));

/** Raw (uncompressed) v1 bytes of the world around the camera. */
export function snapshotBytes(world: World, cam: SnapshotCamera, name = world.name): Uint8Array {
  const w = new Writer();
  const size = world.size;
  const R = Math.round(cam.radius);
  w.bytes(MAGIC);
  w.u8(SNAPSHOT_VERSION);
  const h2 = world.game === 'h2';
  w.u8(h2 ? FLAG_H2 : 0);
  w.u8(size);
  w.u8(world.levels);
  w.u8(cam.z);
  w.u8(cam.x);
  w.u8(cam.y);
  w.u16(Math.round(((((cam.yaw % 360) + 360) % 360) * 10)) % 3600);
  w.u8(clampByte(cam.pitch + 128));
  w.u8(clampByte(cam.eyeHeight * 20));
  w.u8(R);
  w.u8(clampByte(cam.fov));
  w.u8(cam.time === undefined ? 255 : clampByte(cam.time * 254));
  const nameBytes = new TextEncoder().encode(name).slice(0, 60);
  w.u8(nameBytes.length);
  w.bytes(nameBytes);

  // crop, clipped to the map
  const x0 = Math.max(0, cam.x - R - CROP_MARGIN);
  const y0 = Math.max(0, cam.y - R - CROP_MARGIN);
  const x1 = Math.min(size - 1, cam.x + R + CROP_MARGIN);
  const y1 = Math.min(size - 1, cam.y + R + CROP_MARGIN);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  w.u8(x0);
  w.u8(y0);
  w.u8(cw);
  w.u8(ch);
  const tiles = world.tiles[cam.z] ?? [];
  // planar: all terrains, then rivers, then roads (compresses better than interleaved)
  for (const field of ['terrain', 'river', 'road'] as const) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) w.u8(tiles[y * size + x]?.[field] ?? 0);
  }

  // objects reaching into the crop; templates deduplicated
  // sorted by row and column, positions as differences (compresses better)
  const objects = world.objects
    .filter((o) => o.z === cam.z && o.x >= x0 && o.y >= y0 && o.x <= x1 + ANCHOR_REACH.x && o.y <= y1 + ANCHOR_REACH.y && o.x < 256 && o.y < 256)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const templates: ObjectTemplate[] = [];
  const tplIndex = new Map<string, number>();
  const tplKey = (t: ObjectTemplate) => `${t.objClass}|${t.objSubclass}|${t.passable.join(',')}|${t.visitable.join(',')}|${isLake(t) ? 1 : 0}`;
  const objTpl = objects.map((o) => {
    const k = tplKey(o.template);
    let i = tplIndex.get(k);
    if (i === undefined) {
      i = templates.length;
      tplIndex.set(k, i);
      templates.push(o.template);
    }
    return i;
  });
  w.u16(templates.length);
  for (const t of templates) {
    w.u8(h2 && t.objClass >= 256 ? t.objClass - H2_CLASS_SHIFT : t.objClass);
    w.u16(t.objSubclass);
    w.bytes(t.passable.subarray(0, 6));
    w.bytes(t.visitable.subarray(0, 6));
    w.u8(isLake(t) ? 1 : 0);
  }
  w.u16(objects.length);
  let px = x0, py = y0;
  objects.forEach((o, i) => {
    w.u8(o.y - py); // row step
    w.u8((o.x - (o.y === py ? px : x0)) & 0xff); // column from the previous object in the row, or from the crop edge
    px = o.x;
    py = o.y;
    w.u16(objTpl[i]);
    w.u8(o.owner ?? 255);
    if (TOWN_CLASSES.has(o.template.objClass)) {
      const t = o.town;
      w.u8(t?.faction ?? 255);
      w.u8(t ? 0x80 | t.fort | (t.capitol ? 4 : 0) | (t.mageGuild << 3) : 0);
    }
  });

  // heroes in the crop
  const heroes = world.heroes.filter((h) => h.z === cam.z && h.x >= x0 && h.y >= y0 && h.x <= x1 && h.y <= y1).slice(0, 255);
  w.u8(heroes.length);
  for (const h of heroes) {
    w.u8(h.x);
    w.u8(h.y);
    w.u8(h.owner);
    w.u8(h.heroClass ?? 255);
    w.u8(h.heroType ?? 255);
  }

  // coarse summary of the whole level: dominant terrain and mountain count (0–3) per block
  const bw = Math.ceil(size / SUMMARY_BLOCK);
  const mountains = new Uint8Array(bw * bw);
  for (const o of world.objects) {
    if (o.z !== cam.z || o.template.objClass !== MOUNTAIN_CLASS) continue;
    const bx = Math.floor(Math.min(Math.max(o.x, 0), size - 1) / SUMMARY_BLOCK);
    const by = Math.floor(Math.min(Math.max(o.y, 0), size - 1) / SUMMARY_BLOCK);
    mountains[by * bw + bx] = Math.min(3, mountains[by * bw + bx] + 1);
  }
  for (let by = 0; by < bw; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const count = new Uint16Array(16);
      for (let y = by * SUMMARY_BLOCK; y < Math.min(size, (by + 1) * SUMMARY_BLOCK); y++) {
        for (let x = bx * SUMMARY_BLOCK; x < Math.min(size, (bx + 1) * SUMMARY_BLOCK); x++) count[(tiles[y * size + x]?.terrain ?? 0) & 15]++;
      }
      let best = 0;
      for (let t = 1; t < 16; t++) if (count[t] > count[best]) best = t;
      w.u8(best | (mountains[by * bw + bx] << 4));
    }
  }
  return w.result();
}

function isLake(t: ObjectTemplate): boolean {
  return /^avlflk/i.test(t.defName);
}

export interface EncodeResult {
  /** base64url text (goes after `#v1=`). */
  text: string;
  /** Radius actually stored (smaller than asked when the full one did not fit the limit). */
  radius: number;
  bytes: number;
}

/** Encodes the camera's surroundings; when over `limit`, the radius shrinks by 2 tiles (down to 8) until it fits. */
export async function encodeSnapshot(world: World, cam: SnapshotCamera, limit = SNAPSHOT_LIMIT): Promise<EncodeResult> {
  for (let radius = Math.round(cam.radius); ; radius -= 2) {
    const raw = snapshotBytes(world, { ...cam, radius });
    const text = toBase64Url(await pipe(raw, new CompressionStream('deflate-raw')));
    if (text.length <= limit) return { text, radius, bytes: raw.length };
    if (radius <= 8) throw new SnapshotError('too-big', `Pohled se nevejde do odkazu (${text.length} znaků > ${limit}).`);
  }
}

// ---------------------------------------------------------------- decode

const tile = (terrain: number, river = 0, road = 0): Tile => ({ terrain, terrainFrame: 0, river, riverFrame: 0, road, roadFrame: 0, mirror: 0 });

/** Decodes raw (uncompressed) v1 bytes into a world and a camera. */
export function parseSnapshotBytes(bytes: Uint8Array): DecodedSnapshot {
  const r = new Reader(bytes);
  if (r.u8() !== MAGIC[0] || r.u8() !== MAGIC[1]) throw new SnapshotError('corrupt', 'Odkaz neobsahuje pohled z Heroes World Vieweru.');
  const version = r.u8();
  if (version !== SNAPSHOT_VERSION) throw new SnapshotError('version', `Odkaz je z novější verze aplikace (formát v${version}).`);
  const flags = r.u8();
  const h2 = (flags & FLAG_H2) !== 0;
  const size = r.u8();
  const levels = r.u8();
  const z = r.u8();
  if (!size || z > 1 || levels < 1 || levels > 2) throw new SnapshotError('corrupt', 'Odkaz je poškozený (hlavička).');
  const camera: SnapshotCamera = {
    x: r.u8(),
    y: r.u8(),
    z,
    yaw: r.u16() / 10,
    pitch: r.u8() - 128,
    eyeHeight: r.u8() / 20,
    radius: r.u8(),
    fov: r.u8(),
  };
  const time = r.u8();
  if (time !== 255) camera.time = time / 254;
  const name = new TextDecoder().decode(r.bytes(r.u8()));
  const x0 = r.u8();
  const y0 = r.u8();
  const cw = r.u8();
  const ch = r.u8();
  if (x0 + cw > size || y0 + ch > size) throw new SnapshotError('corrupt', 'Odkaz je poškozený (výřez).');
  const terrain = r.bytes(cw * ch);
  const river = r.bytes(cw * ch);
  const road = r.bytes(cw * ch);

  const templates: ObjectTemplate[] = [];
  const nt = r.u16();
  for (let i = 0; i < nt; i++) {
    const stored = r.u8();
    const objClass = h2 && stored > 231 ? stored + H2_CLASS_SHIFT : stored;
    const objSubclass = r.u16();
    const passable = r.bytes(6);
    const visitable = r.bytes(6);
    const flags = r.u8();
    templates.push({ defName: flags & 1 ? 'avlflk_snapshot.def' : `snapshot_${objClass}_${objSubclass}.def`, passable, visitable, objClass, objSubclass, printPriority: 0 });
  }
  const objects: MapObject[] = [];
  const no = r.u16();
  let px = x0, py = y0;
  for (let i = 0; i < no; i++) {
    const dy = r.u8();
    const dx = r.u8();
    const y = py + dy;
    const x = ((dy === 0 ? px : x0) + dx) & 0xff;
    px = x;
    py = y;
    const ti = r.u16();
    const template = templates[ti];
    if (!template) throw new SnapshotError('corrupt', 'Odkaz je poškozený (objekty).');
    const owner = r.u8();
    const o: MapObject = { x, y, z, template };
    if (owner !== 255) o.owner = owner;
    if (TOWN_CLASSES.has(template.objClass)) {
      const faction = r.u8();
      const b = r.u8();
      if (b & 0x80) {
        const town: TownInfo = { ...(faction !== 255 ? { faction } : {}), fort: (b & 3) as TownInfo['fort'], capitol: (b & 4) !== 0, mageGuild: (b >> 3) & 7 };
        o.town = town;
      }
    }
    objects.push(o);
  }
  const heroes: World['heroes'] = [];
  const nh = r.u8();
  for (let i = 0; i < nh; i++) {
    const x = r.u8(), y = r.u8(), owner = r.u8(), heroClass = r.u8(), heroType = r.u8();
    const h2Race = h2 && heroClass !== 255 ? H2_RACE_OF_HERO_CLASS.get(heroClass) : undefined;
    heroes.push({ name: '', x, y, z, owner, ...(heroClass !== 255 ? { heroClass } : {}), ...(heroType !== 255 ? { heroType } : {}), ...(h2Race !== undefined ? { h2Race } : {}) });
  }

  // the level: summary blocks everywhere, the exact crop on top; mountains of the summary outside the crop
  const bw = Math.ceil(size / SUMMARY_BLOCK);
  const summary = r.bytes(bw * bw);
  const level: Tile[] = new Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inCrop = x >= x0 && y >= y0 && x < x0 + cw && y < y0 + ch;
      if (inCrop) {
        const i = (y - y0) * cw + (x - x0);
        level[y * size + x] = tile(terrain[i], river[i], road[i]);
      } else {
        level[y * size + x] = tile(summary[Math.floor(y / SUMMARY_BLOCK) * bw + Math.floor(x / SUMMARY_BLOCK)] & 15);
      }
    }
  }
  const mountainTpl: ObjectTemplate = { defName: 'snapshot_horizon.def', passable: new Uint8Array(6).fill(0xff), visitable: new Uint8Array(6), objClass: MOUNTAIN_CLASS, objSubclass: 0, printPriority: 0 };
  for (let by = 0; by < bw; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const n = summary[by * bw + bx] >> 4;
      const bx0 = bx * SUMMARY_BLOCK, by0 = by * SUMMARY_BLOCK;
      const overlaps = bx0 + SUMMARY_BLOCK > x0 && bx0 < x0 + cw && by0 + SUMMARY_BLOCK > y0 && by0 < y0 + ch;
      if (overlaps) continue;
      for (let k = 0; k < n; k++) objects.push({ x: bx0 + 1 + (k & 1) * 2, y: by0 + 1 + (k >> 1) * 2, z, template: mountainTpl });
    }
  }
  if (r.pos !== bytes.length) throw new SnapshotError('corrupt', 'Odkaz je poškozený (délka).');

  const empty = () => Array.from({ length: size * size }, () => tile(Terrain.Rock));
  const tiles = z === 0 ? [level, ...(levels > 1 ? [empty()] : [])] : [empty(), level];
  return {
    world: { source: 'snapshot', ...(h2 ? { game: 'h2' as const } : {}), name, size, levels, tiles, objects, heroes, notes: [] },
    camera,
  };
}

/** Decodes the text after `#v1=`. */
export async function decodeSnapshot(text: string): Promise<DecodedSnapshot> {
  if (!text) throw new SnapshotError('corrupt', 'Odkaz neobsahuje žádná data.');
  const packed = fromBase64Url(text);
  let raw: Uint8Array;
  try {
    raw = await pipe(packed, new DecompressionStream('deflate-raw'));
  } catch {
    throw new SnapshotError('corrupt', 'Odkaz je zkrácený nebo poškozený.');
  }
  return parseSnapshotBytes(raw);
}

/** `#v1=…` of a URL hash → the text, or undefined for other hashes. Other versions are reported by `decodeSnapshot`. */
export function snapshotFromHash(hash: string): { version: number; text: string } | undefined {
  const m = /^#?v(\d+)=(.*)$/.exec(hash);
  return m ? { version: +m[1], text: m[2] } : undefined;
}
