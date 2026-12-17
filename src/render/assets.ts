import { firstFrame, frameToRgba, parseDef, type DefFile } from '../formats/def.ts';
import type { LodLibrary } from '../formats/lod.ts';
import { templateFootprint, type ObjectTemplate } from '../model/world.ts';
import { objectCategory } from '../model/h3objects.ts';
import { heroMapDef } from '../model/heroes.ts';

export const TILE_PX = 32;

const TERRAIN_DEFS = ['dirttl', 'sandtl', 'grastl', 'snowtl', 'swmptl', 'rougtl', 'subbtl', 'lavatl', 'watrtl', 'rocktl'];
const RIVER_DEFS = ['', 'clrrvr', 'icyrvr', 'mudrvr', 'lavrvr'];
const ROAD_DEFS = ['', 'dirtrd', 'gravrd', 'cobbrd'];

/** Average colours used by the procedural fallback (no game files loaded). */
/** Flat terrain colours (minimap, 2D placeholder ground, top view); 10 highlands, 11 wasteland (HotA, T84). */
export const TERRAIN_COLORS = ['#7a5a33', '#d8c27a', '#3f8a2e', '#e8eef2', '#4d6b45', '#8a7550', '#5a4a3a', '#5a3030', '#2a5a9a', '#111111', '#5f7034', '#a47a54'];
const RIVER_COLORS = ['', '#4a8ad0', '#a0d0f0', '#6a5a30', '#d04010'];
const ROAD_COLORS = ['', '#a07a4a', '#9a9a8a', '#707070'];

export type Sprite = HTMLCanvasElement | OffscreenCanvas;

/**
 * Supplies 2D sprites (canvases) for terrain, rivers, roads and objects.
 * Uses the game's LOD archives when available, otherwise draws simple procedural placeholders.
 */
export class AssetProvider {
  private defs = new Map<string, Promise<DefFile | undefined>>();
  private sprites = new Map<string, Promise<Sprite | undefined>>();
  private lod?: LodLibrary;

  constructor(lod?: LodLibrary) {
    this.lod = lod && lod.size > 0 ? lod : undefined;
  }

  get hasGameAssets(): boolean {
    return !!this.lod;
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
    return this.lod ? this.defFrame(t.defName, 0, false) : undefined;
  }

  /** Object sprite (first animation frame) or a procedural placeholder of the right footprint. */
  async object(t: ObjectTemplate, shadows = false): Promise<Sprite> {
    const real = this.lod ? await this.defFrame(t.defName, 0, shadows) : undefined;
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

export function fallbackColors() {
  return { terrain: TERRAIN_COLORS, river: RIVER_COLORS, road: ROAD_COLORS };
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
