import { describe, expect, it } from 'vitest';
import { LodStore, lodFilesOf, memoryStore, type DirHandle } from '../src/ui/lodstore.ts';

const dir = (name: string, entries: ({ kind: 'file'; name: string } | DirHandle)[], permission: PermissionState = 'granted'): DirHandle => ({
  kind: 'directory',
  name,
  async *values() {
    for (const e of entries) {
      if (e.kind === 'file') yield { kind: 'file' as const, name: e.name, getFile: async () => new File(['x'], e.name) };
      else yield e as never;
    }
  },
  queryPermission: async () => permission,
  requestPermission: async () => 'granted',
});

describe('remembered game files (T70)', () => {
  it('nothing stored → nothing to do', async () => {
    expect(await new LodStore(memoryStore()).plan()).toEqual({ kind: 'none' });
  });

  it('a folder handle: granted loads at once, prompt needs a click, denied falls back to copies', async () => {
    const kv = memoryStore();
    const store = new LodStore(kv);
    await store.rememberCopies([{ name: 'H3sprite.lod', blob: new Blob(['a']) }]);
    await store.rememberFolder(dir('Data', [], 'granted'));
    expect(await store.plan()).toMatchObject({ kind: 'folder', granted: true });
    expect(kv.data.has('lods')).toBe(false); // the folder replaced the copies
    await store.rememberFolder(dir('Data', [], 'prompt'));
    expect(await store.plan()).toMatchObject({ kind: 'folder', granted: false });
    await store.rememberFolder(dir('Data', [], 'denied'));
    expect(await store.plan()).toEqual({ kind: 'none' });
  });

  it('copies replace a folder; forget removes everything', async () => {
    const kv = memoryStore();
    const store = new LodStore(kv);
    await store.rememberFolder(dir('Data', []));
    await store.rememberCopies([{ name: 'H3sprite.lod', blob: new Blob(['a']) }]);
    const plan = await store.plan();
    expect(plan.kind).toBe('copies');
    expect(plan.kind === 'copies' && plan.lods.map((l) => l.name)).toEqual(['H3sprite.lod']);
    await store.forget();
    expect(kv.data.size).toBe(0);
  });

  it('LOD files of the Data folder or of the installation folder with Data inside', async () => {
    const data = dir('Data', [{ kind: 'file', name: 'H3sprite.lod' }, { kind: 'file', name: 'H3bitmap.LOD' }, { kind: 'file', name: 'readme.txt' }]);
    expect((await lodFilesOf(data)).map((f) => f.name)).toEqual(['H3sprite.lod', 'H3bitmap.LOD']);
    const install = dir('Heroes3', [{ kind: 'file', name: 'Heroes3.exe' }, data, dir('Maps', [{ kind: 'file', name: 'x.lod' }])]);
    expect((await lodFilesOf(install)).map((f) => f.name)).toEqual(['H3sprite.lod', 'H3bitmap.LOD']);
  });
});
