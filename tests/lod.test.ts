import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { frameToRgba, parseDef } from '../src/formats/def.ts';
import { LodArchive, LodLibrary, lodPriority, lodTableEnd } from '../src/formats/lod.ts';
import { checkDef, checkLod, defToPngs, globToRegExp, listEntries, summarizeCheck } from '../tools/lod/lib.ts';
import { crc32, encodePng } from '../tools/png.ts';
import { buildDef, buildLod, deflate, type TestFrame } from './builders.ts';

/** 64×2 image mixing transparent (0), shadow (4), runs of 200 and a gradient — exercises every RLE branch. */
const W = 64;
const H = 2;
const PIXELS = Array.from({ length: W * H }, (_, i) => {
  const x = i % W;
  if (x < 10) return 0;
  if (x < 14) return 4;
  if (x < 50) return 200;
  return 20 + x; // literal run
});

const frame = (format: TestFrame['format'], name = `f${format}.pcx`): TestFrame => ({ name, format, pixels: PIXELS, w: W, h: H });

describe('DEF formats 0–3', () => {
  for (const format of [0, 1, 2, 3] as const) {
    it(`format ${format} decodes to the same pixels`, () => {
      const def = parseDef(buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(format)] }] }));
      const f = def.groups.get(0)![0];
      expect(f.format).toBe(format);
      expect(Array.from(f.indices)).toEqual(PIXELS);
      expect(f.clipped).toBe(false);
      expect(f.overrun).toBe(false);
    });
  }

  it('terrain-type DEFs (rivers, roads): index 0 is transparent, 1–7 are plain colours', () => {
    const def = parseDef(buildDef({ type: 0x45, width: W, height: H, groups: [{ id: 0, frames: [frame(1)] }] }));
    const f = def.groups.get(0)![0];
    const rgba = frameToRgba(def, f);
    expect(rgba[3]).toBe(0); // x=0 → index 0
    expect(rgba[10 * 4 + 3]).toBe(255); // x=10 → index 4, no shadow on terrain
    expect(frameToRgba(def, f, { specialColors: false })[3]).toBe(255); // raw palette on request
  });

  it('places a smaller stored rectangle at its margins', () => {
    const def = parseDef(buildDef({ width: 4, height: 3, groups: [{ id: 0, frames: [{ name: 'a', format: 0, pixels: [9, 9], w: 2, h: 1, left: 1, top: 2 }] }] }));
    expect(Array.from(def.groups.get(0)![0].indices)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 9, 0]);
  });

  it('flags frames that do not fit and data that runs past the end', () => {
    const clipped = buildDef({ width: 4, height: 1, groups: [{ id: 0, frames: [{ name: 'a', format: 0, pixels: [9, 9, 9], w: 3, h: 1, left: 2 }] }] });
    expect(checkDef('clip.def', clipped)).toMatchObject({ ok: true, clipped: 1, overrun: 0 });

    const full = buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(1)] }] });
    const cut = full.subarray(0, full.length - 20);
    expect(checkDef('cut.def', cut)).toMatchObject({ ok: false, overrun: 1 });
  });

  it('reports a broken header as an error, not an exception', () => {
    expect(checkDef('x.def', Uint8Array.of(1, 2, 3))).toMatchObject({ ok: false });
    const bad = buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(0)] }] });
    new DataView(bad.buffer).setUint32(16 + 768 + 16 + 13 + 4 + 4, 9, true); // frame format → 9
    expect(checkDef('fmt.def', bad).error).toContain('Unsupported DEF frame format 9');
  });
});

describe('PNG encoder', () => {
  it('writes a valid PNG whose pixels inflate back', () => {
    const rgba = Uint8Array.from({ length: 3 * 2 * 4 }, (_, i) => i * 10);
    const png = encodePng(3, 2, rgba);
    expect(Array.from(png.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset);
    expect(view.getUint32(16)).toBe(3); // IHDR width
    expect(view.getUint32(20)).toBe(2);
    // every chunk's CRC is right
    for (let o = 8; o < png.length; ) {
      const len = view.getUint32(o);
      expect(view.getUint32(o + 8 + len)).toBe((crc32(png.subarray(o + 4, o + 8 + len)) ^ 0xffffffff) >>> 0);
      if (String.fromCharCode(...png.subarray(o + 4, o + 8)) === 'IDAT') {
        const raw = inflateSync(png.subarray(o + 8, o + 8 + len));
        expect(raw[0]).toBe(0);
        expect(Array.from(raw.subarray(1, 13))).toEqual(Array.from(rgba.subarray(0, 12)));
      }
      o += 12 + len;
    }
    expect(crc32(new TextEncoder().encode('123456789')) ^ 0xffffffff).toBe(0xcbf43926 | 0);
  });

  it('exports every frame of a DEF', () => {
    const def = parseDef(buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(0), frame(2)] }, { id: 3, frames: [frame(1)] }] }));
    expect(defToPngs(def).map((p) => p.file)).toEqual(['0_00.png', '0_01.png', '3_00.png']);
  });
});

describe('LOD tool', () => {
  async function sampleLod() {
    const good = buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(2), frame(3)] }] });
    const broken = buildDef({ width: W, height: H, groups: [{ id: 0, frames: [frame(1)] }] }).subarray(0, 900);
    return new LodArchive(
      'test.lod',
      buildLod([
        { name: 'AVLtree.def', data: good, packed: await deflate(good) },
        { name: 'broken.def', data: broken },
        { name: 'grass.pcx', data: Uint8Array.of(1, 2, 3), type: 0x10 },
      ]),
    );
  }

  it('rejects empty placeholder LODs (GOG h3ab_*.lod) with a clear message', () => {
    expect(() => new LodArchive('h3ab_spr.lod', new Uint8Array(0))).toThrow(/prázdný/);
  });

  it('rejects a LOD whose entry table is encrypted (HotA.lod)', () => {
    const lod = buildLod([{ name: 'a.def', data: Uint8Array.of(1) }, { name: 'b.def', data: Uint8Array.of(2) }]);
    for (let i = 92; i < 92 + 2 * 16; i++) lod[i] ^= 0xb5; // scramble the first name bytes
    lod.fill(0x9c, 92 + 32, 92 + 32 + 16);
    expect(() => new LodArchive('HotA.lod', lod)).toThrow(/zašifrovaná/);
  });

  it('marks HotA D32F DEFs as unsupported, not as errors', () => {
    const d32f = Uint8Array.of(0x44, 0x33, 0x32, 0x46, 1, 0, 0, 0, 0x18, 0, 0, 0);
    expect(checkDef('GTBACK.def', d32f)).toEqual({ name: 'GTBACK.def', ok: true, unsupported: 'D32F' });
    expect(() => parseDef(d32f)).toThrow(/D32F/);
  });

  it('lists entries with a glob filter', async () => {
    const lod = await sampleLod();
    expect(globToRegExp('*.DEF').test('avltree.def')).toBe(true);
    expect(globToRegExp('av?tree.def').test('AVLtree.def')).toBe(true);
    expect(listEntries(lod).map((r) => r.name)).toEqual(['AVLtree.def', 'broken.def', 'grass.pcx']);
    expect(listEntries(lod, '*.def')).toHaveLength(2);
    expect(listEntries(lod, 'avl*')[0].packedSize).toBeGreaterThan(0);
  });

  it('checks all DEFs and summarises formats and errors', async () => {
    const c = await checkLod(await sampleLod());
    expect(c.defs).toHaveLength(2);
    expect(c.defs[0]).toMatchObject({ name: 'AVLtree.def', ok: true, frames: 2, formats: { 2: 1, 3: 1 } });
    expect(c.defs[1].ok).toBe(false);
    expect(c.other).toEqual({ pcx: 1 });
    const text = summarizeCheck(c);
    expect(text[0]).toBe('test.lod: 2 DEF, 1 chyb, 3 snímků');
    expect(text[1]).toBe('  formáty snímků: 1: 1, 2: 1, 3: 1');
    expect(text.some((l) => l.startsWith('  CHYBA broken.def'))).toBe(true);
  });
});

describe('LodLibrary', () => {
  const arch = (fileName: string, ...names: string[]) =>
    new LodArchive(fileName, buildLod(names.map((n) => ({ name: n, data: new TextEncoder().encode(fileName) }))));
  const text = async (lib: LodLibrary, name: string) => new TextDecoder().decode(await lib.read(name));

  it('orders archives like the game: SoD < AB < HotA < HotA language < mods, whatever the add order', async () => {
    const lib = new LodLibrary();
    lib.add(arch('HotA_lng.lod', 'avarnd1.def'));
    lib.add(arch('H3ab_spr.lod', 'ab.def', 'shared.def'));
    lib.add(arch('H3sprite.lod', 'grastl.def', 'shared.def', 'avarnd1.def'));
    expect(lib.names).toEqual(['HotA_lng.lod', 'H3ab_spr.lod', 'H3sprite.lod']);
    expect(await text(lib, 'SHARED.def')).toBe('H3ab_spr.lod');
    expect(lib.source('avarnd1.def')).toBe('HotA_lng.lod');
    expect(lib.source('grastl.def')).toBe('H3sprite.lod');
    expect([lodPriority('C:/x/h3bitmap.lod'), lodPriority('h3ab_bmp.lod'), lodPriority('HotA.lod'), lodPriority('mod.lod')]).toEqual([0, 1, 2, 4]);
  });

  it('replaces an archive with the same file name and lists missing DEFs', () => {
    const lib = new LodLibrary();
    lib.add(arch('H3sprite.lod', 'old.def'));
    lib.add(arch('h3sprite.lod', 'grastl.def', 'avltree.def'));
    expect(lib.size).toBe(1);
    expect(lib.missing(['AVLtree.def', 'hotaobj.def', 'HOTAOBJ.def', ''])).toEqual(['hotaobj.def']);
  });

  it('can be validated from the header and entry table alone', () => {
    const full = buildLod([{ name: 'a.def', data: new Uint8Array(1000) }, { name: 'b.pcx', data: new Uint8Array(10) }]);
    const end = lodTableEnd(full.subarray(0, 92));
    expect(end).toBe(92 + 2 * 32);
    expect(new LodArchive('x.lod', full.subarray(0, end)).defCount).toBe(1);
  });
});
