/**
 * Procedural, tileable albedo textures for model materials (T34). Pure functions over RGBA byte arrays —
 * no DOM, no three.js — so they run in Node tests (timing, determinism) and in the browser at first use.
 *
 * Every pattern is built from periodic value noise, so the texture wraps without seams (RepeatWrapping).
 * Coordinates: u to the right, v down; for side projections v follows the model's height (bark fibres, strata).
 */

export type TextureKind =
  | 'stone'
  | 'stone-dark'
  | 'stone-rust'
  | 'sand-stone'
  | 'lava-rock'
  | 'bark'
  | 'leaves'
  | 'needles'
  | 'leaves-dead'
  | 'leaves-autumn'
  | 'needles-snow'
  | 'snow'
  | 'moss'
  | 'wood'
  | 'plaster'
  | 'roof-tiles'
  | 'shingles'
  | 'ashlar'
  | 'metal'
  | 'gold'
  | 'crystal'
  | 'facets'
  | 'sulfur'
  | 'petals'
  | 'mushroom'
  | 'soil';

export const TEXTURE_KINDS: readonly TextureKind[] = [
  'stone', 'stone-dark', 'stone-rust', 'sand-stone', 'lava-rock', 'bark', 'leaves', 'needles', 'leaves-dead', 'leaves-autumn', 'needles-snow', 'snow', 'moss',
  'wood', 'plaster', 'roof-tiles', 'shingles', 'ashlar', 'metal', 'gold', 'crystal', 'facets', 'sulfur', 'petals', 'mushroom', 'soil',
];

export interface TextureData {
  size: number;
  /** RGBA, sRGB, row-major. */
  data: Uint8Array;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Value noise with period `px` × `py` lattice cells (tileable), in 0..1. */
function pnoise(x: number, y: number, px: number, py: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const x0 = ((ix % px) + px) % px;
  const y0 = ((iy % py) + py) % py;
  const x1 = x0 + 1 === px ? 0 : x0 + 1;
  const y1 = y0 + 1 === py ? 0 : y0 + 1;
  const top = hash(x0, y0, salt) * (1 - fx) + hash(x1, y0, salt) * fx;
  const bottom = hash(x0, y1, salt) * (1 - fx) + hash(x1, y1, salt) * fx;
  return top * (1 - fy) + bottom * fy;
}


/** Lattice hash in 0..1 (integer mix, no allocations — this is the hot loop). */
function hash(a: number, b: number, salt: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(salt, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable fBm over u, v ∈ [0, 1): `fx`/`fy` = cells across the texture at the first octave. */
function fbm(u: number, v: number, fx: number, fy: number, salt: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const k = 1 << o;
    sum += amp * pnoise(u * fx * k, v * fy * k, fx * k, fy * k, salt + o * 101);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
const HEX = new Map<string, Rgb>();
/** CSS hex → sRGB 0..1, memoized (patterns call it per texel). */
const hex = (s: string): Rgb => {
  let c = HEX.get(s);
  if (!c) {
    c = [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
    HEX.set(s, c);
  }
  return c;
};

/** Colour of one texel (sRGB 0..1) for each kind; u, v ∈ [0, 1). */
const PATTERNS: Record<TextureKind, (u: number, v: number) => Rgb> = {
  stone: (u, v) => {
    const n = fbm(u, v, 4, 4, 1);
    const s = pnoise(u * 64, v * 64, 64, 64, 2);
    return mul(mix(hex('#7d776d'), hex('#a39d92'), n), 0.85 + 0.25 * s);
  },
  'stone-dark': (u, v) => {
    const n = fbm(u, v, 4, 4, 3);
    return mul(mix(hex('#4a4540'), hex('#6c665e'), n), 0.85 + 0.2 * pnoise(u * 48, v * 48, 48, 48, 4));
  },
  'stone-rust': (u, v) => {
    // the game's mountains: rusty brown rock with steep vertical streaks
    const streak = fbm(u, v, 12, 3, 39, 3);
    const n = fbm(u, v, 4, 4, 40);
    return mul(mix(mix(hex('#6a4636'), hex('#a0705a'), streak), hex('#8a8070'), clamp01((n - 0.6) * 3)), 0.85 + 0.25 * pnoise(u * 48, v * 48, 48, 48, 41));
  },
  'sand-stone': (u, v) => {
    const strata = 0.5 + 0.5 * Math.sin((v * 10 + fbm(u, v, 3, 3, 5) * 1.5) * Math.PI * 2);
    return mul(mix(hex('#b8925e'), hex('#d8b880'), strata * 0.7 + fbm(u, v, 6, 6, 6) * 0.3), 0.9 + 0.15 * pnoise(u * 64, v * 64, 64, 64, 7));
  },
  'lava-rock': (u, v) => {
    const n = fbm(u, v, 5, 5, 8);
    const ember = clamp01((pnoise(u * 32, v * 32, 32, 32, 9) - 0.82) * 8);
    return mix(mix(hex('#1e1816'), hex('#3a2e28'), n), hex('#d0501a'), ember * 0.8);
  },
  bark: (u, v) => {
    const fibre = fbm(u, v, 16, 2, 10, 3);
    const groove = clamp01((0.42 - fibre) * 6);
    return mul(mix(hex('#6a4e36'), hex('#4a3524'), groove), 0.85 + 0.25 * pnoise(u * 64, v * 8, 64, 8, 11));
  },
  leaves: (u, v) => {
    const clump = fbm(u, v, 8, 8, 12);
    const leaf = pnoise(u * 48, v * 48, 48, 48, 13);
    const tiny = pnoise(u * 128, v * 128, 128, 128, 42);
    const gap = clamp01((0.36 - clump) * 5);
    return mul(mix(mix(hex('#2f6a22'), hex('#5c9434'), leaf), hex('#1a3a14'), gap), 0.75 + 0.2 * clump + 0.25 * tiny);
  },
  needles: (u, v) => {
    const streak = pnoise(u * 64, v * 10, 64, 10, 14);
    return mul(mix(hex('#1c4226'), hex('#36663a'), streak), 0.85 + 0.25 * fbm(u, v, 5, 5, 15));
  },
  'leaves-dead': (u, v) => {
    const clump = fbm(u, v, 6, 6, 16);
    return mul(mix(hex('#6a5030'), hex('#a07a40'), pnoise(u * 40, v * 40, 40, 40, 17)), 0.8 + 0.3 * clump);
  },
  'leaves-autumn': (u, v) => {
    const clump = fbm(u, v, 8, 8, 29);
    const hue = fbm(u, v, 4, 4, 30) + 0.25 * (pnoise(u * 24, v * 24, 24, 24, 43) - 0.5);
    const leaf = pnoise(u * 48, v * 48, 48, 48, 31);
    const tiny = pnoise(u * 128, v * 128, 128, 128, 44);
    // smooth blend between orange, yellow and green (no hard camouflage edges)
    const orange = mix(hex('#a8421a'), hex('#d87a22'), leaf);
    const yellow = mix(hex('#c0922a'), hex('#e0b83a'), leaf);
    const green = mix(hex('#4a7a26'), hex('#7a9a30'), leaf);
    const t = clamp01((hue - 0.3) * 3);
    const base = t < 0.5 ? mix(orange, yellow, t * 2) : mix(yellow, green, (t - 0.5) * 2);
    return mul(mix(base, hex('#3a2010'), clamp01((0.36 - clump) * 5)), 0.72 + 0.2 * clump + 0.25 * tiny);
  },
  'needles-snow': (u, v) => {
    const streak = pnoise(u * 64, v * 10, 64, 10, 32);
    const green = mul(mix(hex('#1c4226'), hex('#36663a'), streak), 0.85 + 0.25 * fbm(u, v, 5, 5, 33));
    const snow = clamp01((fbm(u, v, 8, 8, 34) - 0.5) * 7);
    return mix(green, mul(hex('#eef3f8'), 0.9 + 0.1 * streak), snow);
  },
  snow: (u, v) => mul(mix(hex('#d8e2ec'), hex('#f6f9fc'), fbm(u, v, 5, 5, 35)), 0.95 + 0.05 * pnoise(u * 64, v * 64, 64, 64, 36)),
  moss: (u, v) => {
    const n = fbm(u, v, 6, 6, 37);
    const rock = clamp01((0.36 - n) * 6);
    return mul(mix(mix(hex('#3e6a26'), hex('#6a8a34'), pnoise(u * 48, v * 48, 48, 48, 38)), hex('#7a6a58'), rock), 0.9 + 0.2 * n);
  },
  wood: (u, v) => {
    const plank = Math.floor(v * 4);
    const seam = Math.abs(((v * 4) % 1) - 0.5) > 0.47 ? 0.55 : 1;
    const grain = 0.5 + 0.5 * Math.sin((u * 3 + fbm(u, v, 4, 8, 18 + plank) * 4) * Math.PI * 2 * 3);
    return mul(mix(hex('#7a5532'), hex('#a07448'), grain * 0.6 + 0.4 * pnoise(u * 8, v * 32, 8, 32, 19)), seam);
  },
  plaster: (u, v) => {
    const n = fbm(u, v, 5, 5, 20);
    const crack = clamp01((0.012 - Math.abs(fbm(u, v, 3, 3, 21) - 0.5)) * 60);
    return mul(mix(hex('#cfc3aa'), hex('#e6dcc6'), n), 1 - crack * 0.35);
  },
  'roof-tiles': (u, v) => {
    const rows = 8;
    const row = Math.floor(v * rows);
    const fu = (u * 6 + (row % 2) * 0.5) % 1;
    const fv = (v * rows) % 1;
    const edge = Math.min(Math.abs(fu - 0.5) * 2, 1);
    const shade = 0.65 + 0.35 * (1 - fv) * (1 - edge * edge * 0.6);
    return mul(mix(hex('#8a3a26'), hex('#b05a3a'), pnoise(u * 6, v * rows, 6, rows, 22 + row)), shade);
  },
  // T63 towns: neutral (light grey) roof shingles and block masonry, tinted per faction by the material
  shingles: (u, v) => {
    const rows = 10;
    const row = Math.floor(v * rows);
    const fu = (u * 7 + (row % 2) * 0.5) % 1;
    const fv = (v * rows) % 1;
    const gap = Math.abs(fu - 0.5) > 0.46 ? 0.6 : 1;
    const shade = (0.7 + 0.3 * (1 - fv)) * gap;
    return mul(mix(hex('#b8b8b8'), hex('#e0e0e0'), pnoise(u * 7, v * rows, 7, rows, 46 + row)), shade);
  },
  ashlar: (u, v) => {
    const rows = 6;
    const row = Math.floor(v * rows);
    const fu = (u * 4 + (row % 2) * 0.5) % 1;
    const fv = (v * rows) % 1;
    const joint = Math.min(Math.abs(fu - 0.5), Math.abs(fv - 0.5)) > 0.46 ? 0.7 : 1;
    const block = pnoise(Math.floor(u * 4 + (row % 2) * 0.5) + 0.5, row + 0.5, 4, rows, 47);
    return mul(mix(hex('#c4c4c4'), hex('#e8e8e8'), 0.6 * block + 0.4 * fbm(u, v, 6, 6, 48)), joint);
  },
  metal: (u, v) => {
    const brush = pnoise(u * 4, v * 128, 4, 128, 23);
    return mul(mix(hex('#8a9096'), hex('#b4babf'), brush), 0.9 + 0.1 * fbm(u, v, 4, 4, 24));
  },
  gold: (u, v) => mul(mix(hex('#c8901c'), hex('#f0c848'), fbm(u, v, 6, 6, 25)), 0.9 + 0.15 * pnoise(u * 32, v * 32, 32, 32, 26)),
  // T38/T39
  // neutral facets, coloured by the material (gems of every colour share one texture)
  facets: (u, v) => {
    const f = pnoise(Math.floor(u * 10) + 0.5, Math.floor(v * 10) + 0.5, 10, 10, 45);
    const g = 0.55 + 0.45 * f + 0.1 * (fbm(u, v, 4, 4, 46) - 0.5);
    return [g, g, g];
  },
  sulfur: (u, v) => {
    const grain = pnoise(u * 96, v * 96, 96, 96, 47);
    return mul(mix(hex('#c8a018'), hex('#f0d850'), fbm(u, v, 5, 5, 48)), 0.8 + 0.3 * grain);
  },
  // multicoloured blossoms on green: one material gives a meadow of mixed flowers through triplanar sampling
  petals: (u, v) => {
    const cell = pnoise(Math.floor(u * 16) + 0.5, Math.floor(v * 16) + 0.5, 16, 16, 49);
    const blossom = clamp01((pnoise(u * 32, v * 32, 32, 32, 50) - 0.35) * 4);
    const colour = cell < 0.25 ? hex('#8a4ac8') : cell < 0.5 ? hex('#f0d040') : cell < 0.75 ? hex('#f4f0f0') : hex('#d84050');
    return mix(mul(hex('#3a6a26'), 0.8 + 0.3 * fbm(u, v, 6, 6, 51)), colour, blossom);
  },
  mushroom: (u, v) => {
    const spot = clamp01((pnoise(u * 20, v * 20, 20, 20, 52) - 0.78) * 8);
    return mix(mul(mix(hex('#8a4a26'), hex('#c07a40'), fbm(u, v, 5, 5, 53)), 0.9 + 0.15 * pnoise(u * 64, v * 64, 64, 64, 54)), hex('#e8dcc0'), spot);
  },
  soil: (u, v) => {
    const pebble = clamp01((pnoise(u * 40, v * 40, 40, 40, 55) - 0.8) * 6);
    return mix(mul(mix(hex('#5a4028'), hex('#8a6a42'), fbm(u, v, 5, 5, 56)), 0.85 + 0.25 * pnoise(u * 96, v * 96, 96, 96, 57)), hex('#9a9080'), pebble);
  },
  crystal: (u, v) => {
    const facet = pnoise(Math.floor(u * 8) + 0.5, Math.floor(v * 8) + 0.5, 8, 8, 27);
    return mix(hex('#8a3aa8'), hex('#e0a8f0'), facet * 0.7 + 0.3 * fbm(u, v, 4, 4, 28));
  },
};


/** Builds one texture (default 256 px; docs/RENDER_3D.md: 256–512, terrain/rocks up to 1024). */
export function generateTexture(kind: TextureKind, size = 256): TextureData {
  const data = new Uint8Array(size * size * 4);
  const f = PATTERNS[kind];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = f(x / size, y / size);
      const o = (y * size + x) * 4;
      data[o] = Math.round(clamp01(r) * 255);
      data[o + 1] = Math.round(clamp01(g) * 255);
      data[o + 2] = Math.round(clamp01(b) * 255);
      data[o + 3] = 255;
    }
  }
  return { size, data };
}

/**
 * Alpha-tested leaf card (T52): a sprig of ~10 pointed leaves on a transparent background, neutral light grey
 * (the material tints it per season). Not tileable — UV mapped onto crown cards, so it is not a `TextureKind`.
 * Transparent texels carry the mean leaf colour so mipmaps do not darken the edges.
 */
export function generateLeafCard(size = 128): TextureData {
  const data = new Uint8Array(size * size * 4);
  const lum = new Float32Array(size * size).fill(-1);
  const leaves = 11;
  for (let i = 0; i < leaves; i++) {
    // leaves fan out from the sprig base (bottom centre) towards the edges
    const a = -Math.PI / 2 + (i / (leaves - 1) - 0.5) * 2.6 + (hash(i, 1, 71) - 0.5) * 0.3;
    const start = 0.12 + 0.3 * hash(i, 2, 71);
    const len = 0.34 + 0.12 * hash(i, 3, 71);
    const wid = len * (0.32 + 0.08 * hash(i, 4, 71));
    const bx = 0.5 + Math.cos(a) * start * 0.9, by = 0.95 + Math.sin(a) * start * 1.4;
    const dx = Math.cos(a), dy = Math.sin(a);
    const base = 0.72 + 0.28 * hash(i, 5, 71);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const px = (x + 0.5) / size - bx, py = (y + 0.5) / size - by;
        const t = (px * dx + py * dy) / len; // along the leaf 0..1
        if (t <= 0 || t >= 1) continue;
        const s = (-px * dy + py * dx) / wid; // across, −1..1 at the widest point
        const half = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * 0.5;
        if (Math.abs(s) > half) continue;
        const vein = Math.abs(s) < 0.04 ? 0.82 : 1;
        const shade = base * (0.82 + 0.18 * (1 - t)) * vein * (0.94 + 0.12 * (s > 0 ? 1 : 0));
        lum[y * size + x] = shade;
      }
    }
  }
  let sum = 0, n = 0;
  for (const l of lum) if (l >= 0) (sum += l), n++;
  const mean = n ? sum / n : 0.8;
  for (let i = 0; i < size * size; i++) {
    const l = lum[i] >= 0 ? lum[i] : mean;
    const o = i * 4;
    data[o] = Math.round(clamp01(l * 0.96) * 255);
    data[o + 1] = Math.round(clamp01(l) * 255);
    data[o + 2] = Math.round(clamp01(l * 0.9) * 255);
    data[o + 3] = lum[i] >= 0 ? 255 : 0;
  }
  return { size, data };
}
