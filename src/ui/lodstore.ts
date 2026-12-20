/**
 * Remembering the game files between visits (T70). Chrome and Edge keep a handle to the chosen `Data` folder
 * (File System Access API) and only ask to allow reading it again; other browsers (Firefox, Safari, phones) keep
 * a copy of the chosen `.lod` files in the browser's own storage (user decision 2026-12-17). Nothing leaves the browser.
 *
 * Storage is behind `KeyValueStore`: IndexedDB in the browser, a Map in tests.
 */

export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Minimal shape of a `FileSystemDirectoryHandle` (not in every TS DOM lib yet). */
export interface DirHandle {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string; getFile?: () => Promise<File> }>;
  queryPermission?(opts: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(opts: { mode: 'read' }): Promise<PermissionState>;
}

export interface StoredLod {
  name: string;
  blob: Blob;
}

const DIR_KEY = 'dataDir';
const LODS_KEY = 'lods';

/** What to do at startup with what is stored. */
export type StartupPlan =
  | { kind: 'none' }
  | { kind: 'folder'; handle: DirHandle; granted: boolean }
  | { kind: 'copies'; lods: StoredLod[] };

export class LodStore {
  private kv: KeyValueStore;
  constructor(kv: KeyValueStore) {
    this.kv = kv;
  }

  async plan(): Promise<StartupPlan> {
    const handle = await this.kv.get<DirHandle>(DIR_KEY);
    if (handle) {
      const state = (await handle.queryPermission?.({ mode: 'read' })) ?? 'prompt';
      if (state !== 'denied') return { kind: 'folder', handle, granted: state === 'granted' };
    }
    const lods = await this.kv.get<StoredLod[]>(LODS_KEY);
    if (lods?.length) return { kind: 'copies', lods };
    return { kind: 'none' };
  }

  /** A folder picked in Chrome / Edge: keep its handle, drop older copies (the folder is the source now). */
  async rememberFolder(handle: DirHandle): Promise<void> {
    await this.kv.set(DIR_KEY, handle);
    await this.kv.delete(LODS_KEY);
  }

  /** LODs picked by file inputs: keep copies (replacing older ones), forget a folder handle. */
  async rememberCopies(lods: StoredLod[]): Promise<void> {
    await this.kv.set(LODS_KEY, lods);
    await this.kv.delete(DIR_KEY);
  }

  async forget(): Promise<void> {
    await this.kv.delete(DIR_KEY);
    await this.kv.delete(LODS_KEY);
  }
}

/** `.lod` files of a folder handle (the `Data` folder itself, or the installation folder with `Data` inside). */
export async function lodFilesOf(handle: DirHandle): Promise<File[]> {
  const out: File[] = [];
  for await (const e of handle.values()) {
    if (e.kind === 'file' && /\.(lod|agg)$/i.test(e.name) && e.getFile) out.push(await e.getFile());
    else if (e.kind === 'directory' && /^data$/i.test(e.name)) out.push(...(await lodFilesOf(e as unknown as DirHandle)));
  }
  return out;
}

/** Whether `bytes` more fit into the browser's storage quota (true when the browser does not tell). */
export async function fitsQuota(bytes: number): Promise<boolean> {
  const est = await navigator.storage?.estimate?.();
  if (!est?.quota) return true;
  return est.quota - (est.usage ?? 0) > bytes * 1.1;
}

/** IndexedDB key-value store (one object store), used in the browser. */
export function indexedDbStore(dbName = 'hwv', storeName = 'kv'): KeyValueStore {
  let db: Promise<IDBDatabase> | undefined;
  const open = () =>
    (db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(storeName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
    const d = await open();
    return new Promise<T>((resolve, reject) => {
      const req = fn(d.transaction(storeName, mode).objectStore(storeName));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  };
  return {
    get: (key) => run('readonly', (s) => s.get(key)),
    set: (key, value) => run('readwrite', (s) => s.put(value, key)),
    delete: (key) => run('readwrite', (s) => s.delete(key)),
  };
}

/** In-memory store for tests. */
export function memoryStore(): KeyValueStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async <T>(key: string) => data.get(key) as T | undefined,
    set: async (key, value) => void data.set(key, value),
    delete: async (key) => void data.delete(key),
  };
}
