/**
 * Deterministic random numbers for model generators (docs/RENDER_3D.md, "Seed").
 * Same seed → same model, on every machine and in every shared view.
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [0, n). */
  int(n: number): number;
  /** A random element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** An independent generator derived from this one (for sub-parts, so adding a part does not shift the rest). */
  fork(salt: number | string): Rng;
}

/** 32-bit FNV-1a hash of a string. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Mixes integers into one 32-bit seed (murmur3 finalizer per step). */
export function mixSeed(...values: number[]): number {
  let h = 0x9e3779b9;
  for (const v of values) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

/** Seed of a map object: its position and class/subclass (docs/RENDER_3D.md). */
export function seedOf(x: number, y: number, z: number, cls: number, sub: number): number {
  return mixSeed(x, y, z, cls, sub);
}

/** mulberry32 — small, fast, good enough for geometry jitter. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    pick: (items) => items[Math.floor(next() * items.length)],
    fork: (salt) => createRng(mixSeed(seed, typeof salt === 'string' ? hashString(salt) : salt)),
  };
  return rng;
}
