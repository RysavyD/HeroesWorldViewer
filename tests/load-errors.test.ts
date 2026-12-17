import { describe, expect, it } from 'vitest';
import { loadWorldFile } from '../src/formats/loader.ts';
import { describeLoadError, LoadError } from '../src/formats/errors.ts';
import { buildHotaMap, buildSodMap, gzip } from './builders.ts';

const kindOf = async (name: string, data: Uint8Array) => {
  try {
    await loadWorldFile(name, data);
    return 'ok';
  } catch (err) {
    expect(err).toBeInstanceOf(LoadError);
    const d = describeLoadError(err, name);
    expect(d.title.length).toBeGreaterThan(5);
    expect(d.advice.length).toBeGreaterThan(5);
    return (err as LoadError).kind;
  }
};

const sod = () => buildSodMap({ size: 36, levels: 1, templates: [], objects: [] });

describe('error messages when loading (T75)', () => {
  it('a good map loads', async () => {
    expect(await kindOf('ok.h3m', await gzip(sod()))).toBe('ok');
  });

  it('empty file, campaign, new HotA revision and WoG maps, unknown data', async () => {
    expect(await kindOf('x.GM1', new Uint8Array(0))).toBe('empty');
    expect(await kindOf('kampan.h3c', Uint8Array.of(1, 2, 3, 4))).toBe('campaign');
    // HotA maps load since T79/T89; only a newer revision than we know gets its own message
    const hota = (revision: number) => buildHotaMap({ revision, size: 36, levels: 1, templates: [], objects: [] });
    expect(await kindOf('hota.h3m', await gzip(hota(10)))).toBe('ok');
    expect(await kindOf('hota11.h3m', await gzip(hota(11)))).toBe('hota-revision');
    const wog = sod();
    wog[0] = 0x33;
    expect(await kindOf('wog.h3m', await gzip(wog))).toBe('wog-map');
    expect(await kindOf('obrazek.png', Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0))).toBe('unknown-format');
  });

  it('a truncated map or save is "corrupt", not a crash', async () => {
    const map = sod();
    expect(await kindOf('cut.h3m', map.subarray(0, 40))).toBe('corrupt');
    expect(await kindOf('cut.GM1', Uint8Array.of(0x48, 0x33, 0x53, 0x56, 0x47, 0, 0, 0, 1))).toBe('corrupt');
  });

  it('other errors are explained as corrupt', () => {
    expect(describeLoadError(new Error('x'), 'a.GM1')).toMatchObject({ fileName: 'a.GM1', title: expect.stringContaining('poškozený') });
  });
});
