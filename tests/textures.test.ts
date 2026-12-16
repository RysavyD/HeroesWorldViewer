import { describe, expect, it } from 'vitest';
import { generateTexture, TEXTURE_KINDS } from '../src/render/models/textures.ts';
import { MATERIALS } from '../src/render/models/materials.ts';

describe('procedurální textury (T34)', () => {
  it('jsou deterministické a správné velikosti', () => {
    for (const kind of TEXTURE_KINDS) {
      const a = generateTexture(kind, 64);
      const b = generateTexture(kind, 64);
      expect(a.size).toBe(64);
      expect(a.data.length).toBe(64 * 64 * 4);
      expect(a.data).toEqual(b.data);
    }
  });

  it('nejsou jednobarevné a jsou neprůhledné', () => {
    for (const kind of TEXTURE_KINDS) {
      const { data } = generateTexture(kind, 64);
      let min = 255;
      let max = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = data[i] + data[i + 1] + data[i + 2];
        min = Math.min(min, l);
        max = Math.max(max, l);
        expect(data[i + 3]).toBe(255);
      }
      expect(max - min, kind).toBeGreaterThan(20);
    }
  });

  it('navazují bez švu (okraje se podobají jako sousední řádky uvnitř)', () => {
    const size = 128;
    for (const kind of TEXTURE_KINDS) {
      const { data } = generateTexture(kind, size);
      const rowDiff = (a: number, b: number) => {
        let s = 0;
        for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) s += Math.abs(data[(a * size + x) * 4 + c] - data[(b * size + x) * 4 + c]);
        return s / size;
      };
      const colDiff = (a: number, b: number) => {
        let s = 0;
        for (let y = 0; y < size; y++) for (let c = 0; c < 3; c++) s += Math.abs(data[(y * size + a) * 4 + c] - data[(y * size + b) * 4 + c]);
        return s / size;
      };
      let inner = 0;
      for (let i = 1; i < size - 1; i++) inner = Math.max(inner, rowDiff(i - 1, i), colDiff(i - 1, i));
      expect(rowDiff(size - 1, 0), `${kind} řádky`).toBeLessThanOrEqual(inner * 1.2 + 2);
      expect(colDiff(size - 1, 0), `${kind} sloupce`).toBeLessThanOrEqual(inner * 1.2 + 2);
    }
  });

  // Budget (T34): ≤ 20 ms per kind on average at 256 px (300 ms for the original 14 kinds). Textures are generated
  // lazily, one kind at a time. In the full suite other test files run in parallel and steal CPU, so only a coarse
  // guard applies there; the exact budget is checked with `HWV_PERF=1 npx vitest run tests/textures.test.ts`.
  it('textury při 256 px vzniknou v rozpočtu (≤ 20 ms na druh)', { timeout: 30000 }, () => {
    let ms = Infinity;
    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      for (const kind of TEXTURE_KINDS) generateTexture(kind, 256);
      ms = Math.min(ms, performance.now() - t0);
    }
    const perKind = ms / TEXTURE_KINDS.length;
    expect(perKind).toBeLessThan(process.env.HWV_PERF ? 20 : 100);
  });

  it('každý texturovaný materiál má existující druh textury', () => {
    for (const [key, def] of Object.entries(MATERIALS)) {
      if (def.texture) expect(TEXTURE_KINDS, key).toContain(def.texture);
    }
  });
});
