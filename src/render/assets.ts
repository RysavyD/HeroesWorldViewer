import { firstFrame, frameToRgba, parseDef, type DefFile } from '../formats/def.ts';
import type { LodLibrary } from '../formats/lod.ts';
import { icnToRgba, parseIcn, parsePalette, parseTil, tilToRgba, type AggLibrary, type IcnFile, type TilFile } from '../formats/agg.ts';
import { ICN_NAMES } from '../formats/mp2objects.ts';
import { templateFootprint, type H2SpritePart, type ObjectTemplate } from '../model/world.ts';
import { objectCategory } from '../model/h3objects.ts';
import { heroMapDef } from '../model/heroes.ts';

export const TILE_PX = 32;

const TERRAIN_DEFS = ['dirttl', 'sandtl', 'grastl', 'snowtl', 'swmptl', 'rougtl', 'subbtl', 'lavatl', 'watrtl', 'rocktl'];
const RIVER_DEFS = ['', 'clrrvr', 'icyrvr', 'mudrvr', 'lavrvr'];
const ROAD_DEFS = ['', 'dirtrd', 'gravrd', 'cobbrd'];

/** Average colours used by the procedural fallback (no game files loaded). */
/** Flat terrain colours (minimap, 2D placeholder ground, top view); 10 highlands, 11 wasteland (HotA, T84). */
export const TERRAIN_COLORS = ['#7a5a33', '#d8c27a', '#3f8a2e', '#e8eef2', '#4d6b45', '#8a7550', '#5a4a3a', '#5a3030', '#2a5a9a', '#111111', '#5f7034', '#a47a54'];
/**
 * HoMM2 worlds (T101): average colours of the `GROUND32.TIL` tiles of each terrain (measured once with `npm run agg`,
 * only the numbers are kept); terrains HoMM2 lacks keep the HoMM3 colour.
 */
export const H2_TERRAIN_COLORS = TERRAIN_COLORS.map((c, i) => ({ 0: '#72411d', 1: '#a97e2f', 2: '#32601e', 3: '#d1c8c0', 4: '#2d4a2f', 7: '#4c372b', 8: '#2054ad', 11: '#9e581b' })[i] ?? c);
const RIVER_COLORS = ['', '#4a8ad0', '#a0d0f0', '#6a5a30', '#d04010'];
const ROAD_COLORS = ['', '#a07a4a', '#9a9a8a', '#707070'];

export type Sprite = HTMLCanvasElement | OffscreenCanvas;

/** HoMM2 sprite with its offset from the tile's top-left corner. */
export interface PlacedSprite {
  img: Sprite;
  x: number;
  y: number;
}

/** HoMM2 heroes on horseback by race (knight … necromancer); frame 18 rides east, side-on to the viewer. */
const H2_HERO_ICNS = ['KNGT32.ICN', 'BARB32.ICN', 'SORC32.ICN', 'WRLK32.ICN', 'WZRD32.ICN', 'NECR32.ICN'];
const H2_HERO_FRAME = 18;

/**
 * Supplies 2D sprites (canvases) for terrain, rivers, roads and objects.
 * Uses the game's LOD archives when available, otherwise draws simple procedural placeholders.
 */
export class AssetProvider {
  private defs = new Map<string, Promise<DefFile | undefined>>();
  private sprites = new Map<string, Promise<Sprite | undefined>>();
  private lod?: LodLibrary;
  private agg?: AggLibrary;
  private palette?: Uint8Array;
  private icns = new Map<string, IcnFile | undefined>();
  private til?: TilFile | null;
  private h2 = new Map<string, PlacedSprite | undefined>();

  /** `lod`: HoMM3 graphics; `agg`: HoMM2 graphics (T101), used for HoMM2 worlds. */
  constructor(lod?: LodLibrary, agg?: AggLibrary) {
    this.lod = lod && lod.size > 0 ? lod : undefined;
    const pal = agg?.read('KB.PAL');
    if (agg && pal) {
      this.agg = agg;
      this.palette = parsePalette(pal);
    }
  }

  get hasGameAssets(): boolean {
    return !!this.lod || !!this.agg;
  }

  /** HoMM2 graphics (`HEROES2.AGG`) are loaded. */
  get hasH2Assets(): boolean {
    return !!this.agg;
  }

  private icn(name: string): IcnFile | undefined {
    if (!this.agg) return undefined;
    if (!this.icns.has(name)) {
      const data = this.agg.read(name);
      let file: IcnFile | undefined;
      try {
        file = data ? parseIcn(data) : undefined;
      } catch (err) {
        console.warn(`ICN ${name}:`, err);
      }
      this.icns.set(name, file);
    }
    return this.icns.get(name);
  }

  /** Frame of a HoMM2 ICN as a canvas with its offset; undefined without `HEROES2.AGG` or when missing. */
  icnSprite(name: string, frame: number): PlacedSprite | undefined {
    const key = `${name}#${frame}`;
    if (!this.h2.has(key)) {
      const s = this.icn(name)?.sprites[frame];
      let placed: PlacedSprite | undefined;
      if (s && s.width && s.height) {
        const img = makeCanvas(s.width, s.height);
        (img.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(icnToRgba(s, this.palette!), s.width, s.height), 0, 0);
        placed = { img, x: s.x, y: s.y };
      }
      this.h2.set(key, placed);
    }
    return this.h2.get(key);
  }

  /** Map sprite part by ICN type (`ICN` in mp2objects.ts). */
  h2Sprite(icn: number, frame: number): PlacedSprite | undefined {
    const name = ICN_NAMES[icn];
    return name ? this.icnSprite(`${name}.ICN`, frame) : undefined;
  }

  /** HoMM2 terrain tile (`GROUND32.TIL`), unmirrored. */
  h2Terrain(index: number): Sprite | undefined {
    if (!this.agg) return undefined;
    if (this.til === undefined) {
      const data = this.agg.read('GROUND32.TIL');
      this.til = data ? parseTil(data) : null;
    }
    if (!this.til || !this.til.tiles[index]) return undefined;
    const key = `til#${index}`;
    if (!this.h2.has(key)) {
      const img = makeCanvas(this.til.width, this.til.height);
      (img.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(tilToRgba(this.til, index, this.palette!), this.til.width, this.til.height), 0, 0);
      this.h2.set(key, { img, x: 0, y: 0 });
    }
    return this.h2.get(key)?.img;
  }

  /**
   * HoMM2 object assembled from its sprite parts: a canvas whose right and bottom edges are those of the anchor tile
   * (like a HoMM3 DEF), so the 2D layers place it the same way. Undefined without parts or graphics.
   */
  private h2Object(parts: H2SpritePart[] | undefined): Sprite | undefined {
    if (!this.agg || !parts?.length) return undefined;
    const placed = parts.map((p) => ({ p, s: this.h2Sprite(p.icn, p.frame) })).filter((e) => e.s);
    if (!placed.length) return undefined;
    // canvas from the left/top-most tile (sprites may hang a little out of their tile: clipped)
    const minDx = Math.min(0, ...parts.map((p) => p.dx));
    const minDy = Math.min(0, ...parts.map((p) => p.dy));
    const canvas = makeCanvas((1 - minDx) * TILE_PX, (1 - minDy) * TILE_PX);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    for (const { p, s } of placed) ctx.drawImage(s!.img as CanvasImageSource, (p.dx - minDx) * TILE_PX + s!.x, (p.dy - minDy) * TILE_PX + s!.y);
    return canvas;
  }

  /** HoMM2 hero on horseback for a race 0..5. */
  h2HeroSprite(race: number | undefined): Sprite | undefined {
    const name = H2_HERO_ICNS[race ?? 0] ?? H2_HERO_ICNS[0];
    return this.icnSprite(name, H2_HERO_FRAME)?.img;
  }

  private def(name: string): Promise<DefFile | undefined> {
    const key = name.toLowerCase().replace(/\.def$/, '') + '.def';
    let p = this.defs.get(key);
    if (!p) {
      p = (async () => {
        if (!this.lod) return undefined;
        const data = await this.lod.read(key);
        if (!data) return undefined;
        try {
          return parseDef(data);
        } catch (err) {
          console.warn(`DEF ${key}:`, err);
          return undefined;
        }
      })();
      this.defs.set(key, p);
    }
    return p;
  }

  /** Frame `index` of the first group of a DEF as a canvas. */
  private defFrame(name: string, index: number, shadows = true): Promise<Sprite | undefined> {
    const key = `${name}#${index}#${shadows}`;
    let p = this.sprites.get(key);
    if (!p) {
      p = (async () => {
        const def = await this.def(name);
        if (!def) return undefined;
        const frames = [...def.groups.values()][0] ?? [];
        const frame = frames[index] ?? firstFrame(def);
        if (!frame) return undefined;
        const canvas = makeCanvas(frame.width, frame.height);
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
        const img = new ImageData(frameToRgba(def, frame, { shadows }), frame.width, frame.height);
        ctx.putImageData(img, 0, 0);
        return canvas;
      })();
      this.sprites.set(key, p);
    }
    return p;
  }

  /** Any DEF frame from the loaded LOD (gallery sprite comparison); undefined without game files or DEF. */
  defSprite(name: string, frame = 0, shadows = false): Promise<Sprite | undefined> {
    return this.defFrame(name, frame, shadows);
  }

  async terrain(type: number, frame: number): Promise<Sprite | undefined> {
    const name = TERRAIN_DEFS[type];
    return name ? this.defFrame(name, frame) : undefined;
  }

  async river(type: number, frame: number): Promise<Sprite | undefined> {
    const name = RIVER_DEFS[type];
    return name ? this.defFrame(name, frame) : undefined;
  }

  async road(type: number, frame: number): Promise<Sprite | undefined> {
    const name = ROAD_DEFS[type];
    return name ? this.defFrame(name, frame) : undefined;
  }

  /** Object sprite from the game LOD (first animation frame); undefined without LOD or when its DEF is missing. */
  async gameObjectSprite(t: ObjectTemplate): Promise<Sprite | undefined> {
    if (t.h2Parts) return this.h2Object(t.h2Parts);
    return this.lod ? this.defFrame(t.defName, 0, false) : undefined;
  }

  /** Object sprite (first animation frame) or a procedural placeholder of the right footprint. */
  async object(t: ObjectTemplate, shadows = false): Promise<Sprite> {
    const real = t.h2Parts ? this.h2Object(t.h2Parts) : this.lod ? await this.defFrame(t.defName, 0, shadows) : undefined;
    if (real) return real;
    const key = `placeholder:${t.defName}:${t.objClass}`;
    let p = this.sprites.get(key);
    if (!p) {
      p = Promise.resolve(placeholderObject(t));
      this.sprites.set(key, p);
    }
    return (await p)!;
  }

  /** Hero on horseback for a class (`heroMapDef`), facing north (group 0, frame 0). */
  async heroSprite(heroClass?: number): Promise<Sprite | undefined> {
    if (!this.lod) return undefined;
    return (await this.defFrame(heroMapDef(heroClass), 0, false)) ?? this.defFrame('ah00_', 0, false);
  }
}

export function makeCanvas(w: number, h: number): Sprite {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return new OffscreenCanvas(w, h);
}

export function fallbackColors(game?: 'h3' | 'h2') {
  return { terrain: game === 'h2' ? H2_TERRAIN_COLORS : TERRAIN_COLORS, river: RIVER_COLORS, road: ROAD_COLORS };
}

/** Deterministic pseudo-random from a string. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}


/** Simple drawing so the viewer is useful (and testable) without the game files. */
function placeholderObject(t: ObjectTemplate): Sprite {
  const { w, h } = templateFootprint(t);
  const W = w * TILE_PX;
  const H = Math.max(h, 2) * TILE_PX;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const rnd = hash(t.defName);
  const category = objectCategory(t.objClass);
  if (category === 'tree') {
    for (let i = 0; i < w; i++) {
      const cx = i * TILE_PX + TILE_PX / 2;
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(cx - 3, H - 14, 6, 14);
      ctx.fillStyle = `hsl(${110 + (rnd % 30)}, 45%, ${25 + (i * 7) % 15}%)`;
      ctx.beginPath();
      ctx.moveTo(cx, 4);
      ctx.lineTo(cx + 15, H - 10);
      ctx.lineTo(cx - 15, H - 10);
      ctx.fill();
    }
  } else if (category === 'mountain') {
    ctx.fillStyle = '#7d7468';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(W * 0.35, H * 0.1);
    ctx.lineTo(W * 0.6, H * 0.45);
    ctx.lineTo(W * 0.8, H * 0.2);
    ctx.lineTo(W, H);
    ctx.fill();
    ctx.fillStyle = '#eeeeee';
    ctx.beginPath();
    ctx.moveTo(W * 0.27, H * 0.3);
    ctx.lineTo(W * 0.35, H * 0.1);
    ctx.lineTo(W * 0.43, H * 0.3);
    ctx.fill();
  } else {
    const hue = rnd % 360;
    ctx.fillStyle = `hsl(${hue}, 40%, 45%)`;
    ctx.fillRect(4, H * 0.35, W - 8, H * 0.65 - 2);
    ctx.fillStyle = `hsl(${hue}, 45%, 30%)`;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.38);
    ctx.lineTo(W / 2, 2);
    ctx.lineTo(W, H * 0.38);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.defName.replace(/\.def$/i, ''), W / 2, H - 6, W - 4);
  }
  return c;
}
