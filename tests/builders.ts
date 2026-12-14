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
