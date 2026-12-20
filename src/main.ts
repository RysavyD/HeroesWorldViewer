import { nearestTownGate, TOWN_IN_SIGHT } from './model/townview.ts';
import { interiorFromTown, type InteriorSpec } from './model/interior.ts';
import { decodeTownLink, encodeTownLink, townLinkFromHash } from './model/townlink.ts';
import { INTERIOR_EYE, INTERIOR_RADIUS } from './render/interior/layout.ts';
import type { MapObject } from './model/world.ts';
import { LodArchive, LodLibrary, lodTableEnd } from './formats/lod.ts';
import { AggArchive, AggLibrary } from './formats/agg.ts';
import { loadWorldFile, mergeSaveWithMap } from './formats/loader.ts';
import { describeLoadError } from './formats/errors.ts';
import { demoWorld } from './model/demo.ts';
import { PLAYER_COLORS, PLAYER_NAMES, type Hero, type World } from './model/world.ts';
import { defaultHeroIndex, heroGroups, heroLabel } from './model/heroes.ts';
import { AssetProvider } from './render/assets.ts';
import { DEFAULT_VIEW, EYE_HEIGHT, PanoramaView, type Look, type ViewOptions } from './render/scene/view.ts';
import { AFTERNOON, timeFromParam, withTime } from './render/scene/look.ts';
import { downgradeFor, guessQuality, lookFor, lookFromParams, qualityFromParam, QUALITY_LABELS, withQuality, type QualityName, type ToneMappingName } from './render/scene/look.ts';
import { TileIndex, describeTile } from './model/tileinfo.ts';
import { needsFallback } from './render/models/catalog.ts';
import { TILE_PX } from './render/assets.ts';
import { renderTopView, type TopViewOverlays } from './render/topview.ts';
import { fitsQuota, indexedDbStore, LodStore, lodFilesOf, type DirHandle } from './ui/lodstore.ts';
import { withPanoMetadata } from './formats/xmp.ts';
import { angleDelta, deviceToView, smoothAngle } from './render/scene/orientation.ts';
import { decodeSnapshot, encodeSnapshot, snapshotFromHash, SnapshotError, type DecodedSnapshot } from './model/snapshot.ts';
import { minimapPixels, minimapToTile, tileToMinimap } from './render/minimap.ts';
import { blockReason, formatAt, heroStation, tileIndex, keyToStep, parseAt, step, townStations, type Station, type StepDir } from './model/viewpoint.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const lodInput = $<HTMLInputElement>('lodInput');
const lodDirInput = $<HTMLInputElement>('lodDirInput');
const worldInput = $<HTMLInputElement>('worldInput');
const mapInput = $<HTMLInputElement>('mapInput');
const heroSelect = $<HTMLSelectElement>('heroSelect');
const eyeHeight = $<HTMLInputElement>('eyeHeight');
const radius = $<HTMLInputElement>('radius');
const pixelated = $<HTMLInputElement>('pixelated');
const lookSelect = $<HTMLSelectElement>('look');
const gameTexture = $<HTMLInputElement>('gameTexture');
const spriteFallback = $<HTMLInputElement>('spriteFallback');
const exportBtn = $<HTMLButtonElement>('exportBtn');
const exportSize = $<HTMLSelectElement>('exportSize');
const notesEl = $<HTMLUListElement>('notes');
const hud = $<HTMLDivElement>('hud');
const empty = $<HTMLDivElement>('empty');
const topEl = $<HTMLDivElement>('top');
const tooltip = $<HTMLDivElement>('tooltip');
const topLevel = $<HTMLSelectElement>('topLevel');
const topZoom = $<HTMLSelectElement>('topZoom');
const topExportBtn = $<HTMLButtonElement>('topExportBtn');
const mode360 = $<HTMLButtonElement>('mode360');
const modeTop = $<HTMLButtonElement>('modeTop');
const overlayInputs = {
  objects: $<HTMLInputElement>('ovObjects'),
  masks: $<HTMLInputElement>('ovMasks'),
  anchors: $<HTMLInputElement>('ovAnchors'),
  grid: $<HTMLInputElement>('ovGrid'),
  heroes: $<HTMLInputElement>('ovHeroes'),
};

/** Without WebGL 2 nothing can be drawn: say so instead of an empty page (T75). */
function fatal(title: string, text: string): never {
  $('linkErrorTitle').textContent = title;
  $('linkErrorText').textContent = text;
  $('linkError').hidden = false;
  $('empty').style.display = 'none';
  throw new Error(title);
}
if (!document.createElement('canvas').getContext('webgl2')) {
  fatal('Prohlížeč neumí 3D grafiku (WebGL 2)', 'Zkus aktuální Chrome, Edge, Firefox nebo Safari, případně zapni hardwarovou akceleraci v nastavení prohlížeče.');
}
let view: PanoramaView;
try {
  view = new PanoramaView($('view'));
} catch (err) {
  fatal('3D grafika nejde spustit', `Prohlížeč nepovolil WebGL (${(err as Error).message}). Zapni hardwarovou akceleraci nebo zkus jiný prohlížeč.`);
}

// ---------------------------------------------------------------- quality (T65)

const QUALITY_KEY = 'hwv.quality';
const qualitySelect = $<HTMLSelectElement>('quality');
const qualityNote = $<HTMLElement>('qualityNote');

function deviceInfo(): { gpu: string; maxTextureSize: number; mobile: boolean } {
  const gl = view.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  const mobile = navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches;
  return { gpu, maxTextureSize: view.renderer.capabilities.maxTextureSize, mobile };
}

function storedQuality(): QualityName | undefined {
  try {
    return qualityFromParam(localStorage.getItem(QUALITY_KEY));
  } catch {
    return undefined;
  }
}

function storeQuality(q: QualityName): void {
  try {
    localStorage.setItem(QUALITY_KEY, q);
  } catch {
    /* private mode: the choice lasts until reload */
  }
}

// `?quality=` wins, then the saved choice, then a guess from the GPU refined by measuring the first frames
const urlQuality = qualityFromParam(new URLSearchParams(location.search).get('quality'));
let quality: QualityName = urlQuality ?? storedQuality() ?? guessQuality(deviceInfo());
let measureQuality = !urlQuality && !storedQuality();
if (measureQuality) qualityNote.textContent = `Zvoleno automaticky podle grafiky (${deviceInfo().gpu || 'neznámá'}).`;
qualityNote.hidden = !measureQuality;
qualitySelect.value = quality;

// `?tone=agx|neutral|aces|none&exposure=` for tuning the colours (T47)
// ---------------------------------------------------------------- time of day (T77)

const timeInput = $<HTMLInputElement>('timeOfDay');
/** 0 = morning … 1 = evening; undefined = the fixed afternoon look (decision 2026-12-17). */
let timeOfDay = timeFromParam(new URLSearchParams(location.search).get('time'));
const TIME_NAMES: [number, string][] = [[0.15, 'ráno'], [0.4, 'dopoledne'], [0.6, 'poledne'], [0.85, 'odpoledne'], [1.01, 'večer']];
function syncTime(): void {
  const t = timeOfDay ?? AFTERNOON;
  timeInput.value = String(Math.round(t * 100));
  $('timeVal').textContent = TIME_NAMES.find(([limit]) => t < limit)?.[1] ?? 'večer';
}
syncTime();
timeInput.addEventListener('input', () => {
  timeOfDay = +timeInput.value / 100;
  syncTime();
});
timeInput.addEventListener('change', () => {
  const url = new URL(location.href);
  url.searchParams.set('time', String(timeOfDay));
  history.replaceState(null, '', url);
  applyLook();
  void render();
});

function applyLook(): void {
  view.look = withTime(lookFromParams(new URLSearchParams(location.search), quality), timeOfDay);
}
applyLook();

qualitySelect.addEventListener('change', () => {
  quality = qualityFromParam(qualitySelect.value) ?? 'high';
  storeQuality(quality);
  measureQuality = false;
  qualityNote.hidden = true;
  applyLook();
  void render();
});

/** Median frame time of the next `n` frames (ms). */
function measureFrames(n = 40): Promise<number> {
  return new Promise((resolve) => {
    const dts: number[] = [];
    let last = 0;
    const step = (t: number) => {
      if (last) dts.push(t - last);
      last = t;
      if (dts.length < n) requestAnimationFrame(step);
      else resolve(dts.sort((a, b) => a - b)[Math.floor(n / 2)]);
    };
    requestAnimationFrame(step);
  });
}

/** After the first 3D scene of the first run: lower the guessed quality once if the view does not keep 30 FPS. */
async function refineQuality(): Promise<void> {
  if (!measureQuality || look !== '3d' || document.hidden) return;
  measureQuality = false;
  const ms = await measureFrames();
  const lower = downgradeFor(quality, ms);
  if (lower) {
    qualityNote.textContent = `Pohled měl ${(1000 / ms).toFixed(0)} FPS, kvalita snížena na ${QUALITY_LABELS[lower]}.`;
    quality = lower;
    qualitySelect.value = lower;
    applyLook();
    void render();
  }
  storeQuality(quality);
}
const lod = new LodLibrary();
/** HoMM2 graphics (T101): `HEROES2.AGG` and the expansion's `HEROES2X.AGG`. */
const agg = new AggLibrary();
let assets = new AssetProvider();
let saveWorld: World | undefined;
let mapWorld: World | undefined;
let world: World | undefined;
/** Tile picked by the user (top view, minimap, grid movement, `?at=`): heroSelect value "custom" (T67). */
let customPos: Station | undefined;
/** The world came from a URL (`?open=`), so the viewpoint and direction are kept in the URL and survive a reload. */
let urlBacked = false;
const params = new URLSearchParams(location.search);
/** Link viewer (T73): `#v1=…` opens only the 3D view of the shared snapshot, without file inputs. */
const sharedLink = snapshotFromHash(location.hash);
/** `#t1=…`: a shared town interior (M8, T113), also only the 3D view. */
const townLink = townLinkFromHash(location.hash);
const viewer = !!sharedLink || !!townLink;
if (viewer) document.body.classList.add('viewer');
let mode: '360' | 'top' = params.get('view') === 'top' && !viewer ? 'top' : '360';
// 3D is the default since M3 closed (T45); `?look=2d` keeps the classic sprite look
let look: Look = params.get('look') === '2d' ? '2d' : '3d';
lookSelect.value = look;
eyeHeight.value = String(EYE_HEIGHT[look]);

/** Game terrain texture and sprite fallback are 3D-only options and need the LOD (user decision 2026-12-16): hidden otherwise. */
function syncLookOptions(): void {
  for (const box of [gameTexture, spriteFallback]) {
    box.disabled = (!lod.size && !agg.size) || look !== '3d';
    box.closest('label')!.hidden = box.disabled;
  }
}
syncLookOptions();
const benchBtn = $<HTMLButtonElement>('benchBtn');
const townBtn = $<HTMLButtonElement>('townBtn');
if (params.has('stats') || params.has('bench')) {
  view.enableStats($('stats'));
  benchBtn.hidden = false;
}
/** `?bench` measures once after the first scene is built (T43). */
let autoBench = params.has('bench');

const COMPASS = ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'];
view.onViewChange = (yaw, pitch, fov) => {
  syncUrl();
  viewDir = { yaw, fov };
  drawMinimapOverlay();
  hud.textContent = `${COMPASS[Math.round(yaw / 45) % 8]} ${yaw.toFixed(0)}°  ·  sklon ${pitch.toFixed(0)}°  ·  FOV ${fov.toFixed(0)}°`;
};

function note(msg: string, isError = false): void {
  const li = document.createElement('li');
  li.textContent = msg;
  if (isError) li.style.color = '#f08070';
  notesEl.appendChild(li);
}

const worldStatus = $<HTMLDivElement>('worldStatus');
/** A file that could not be opened: what happened and what to do, in the panel and over the view (T75). */
function reportLoadError(fileName: string, err: unknown): void {
  const d = describeLoadError(err, fileName);
  worldStatus.className = 'status error';
  worldStatus.replaceChildren(Object.assign(document.createElement('strong'), { textContent: `${d.fileName}: ${d.title}` }), d.advice);
  toast(`${d.fileName}: ${d.title}`, true, 6000);
  note(`${fileName}: ${(err as Error).message}`, true);
  console.error(err);
}
function clearLoadError(): void {
  worldStatus.className = 'status';
  worldStatus.textContent = '';
}

async function readFile(f: File): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}

function options(): ViewOptions {
  // inside a town (M8, T112): always the 3D look, the interior's own radius and eye height
  if (inside) return { ...DEFAULT_VIEW, look: '3d', eyeHeight: INTERIOR_EYE, radius: INTERIOR_RADIUS, pixelated: false, interior: inside };
  return { ...DEFAULT_VIEW, look, eyeHeight: +eyeHeight.value, radius: +radius.value, pixelated: pixelated.checked, gameTexture: gameTexture.checked, spriteFallback: spriteFallback.checked };
}

/** The current viewpoint (T67): a hero, a town (`t:<object index>`) or a custom tile, from the station list. */
function currentStation(): Station | undefined {
  if (!world) return undefined;
  const v = heroSelect.value;
  if (v === 'custom' && customPos) return customPos;
  if (v.startsWith('t:')) return townStations(world).find((t) => t.index === +v.slice(2)) ?? heroStation(world, 0);
  return heroStation(world, +v);
}

/** Keeps `?at=x,y,z&yaw=&pitch=` in the URL for worlds opened by URL, so a reload shows the same view (T67). */
let urlTimer: ReturnType<typeof setTimeout> | undefined;
function syncUrl(): void {
  if (!urlBacked) return;
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const s = currentStation();
    if (!s) return;
    const url = new URL(location.href);
    url.searchParams.set('at', formatAt(s));
    const d = view.direction();
    url.searchParams.set('yaw', d.yaw.toFixed(0));
    url.searchParams.set('pitch', d.pitch.toFixed(0));
    history.replaceState(null, '', url);
  }, 400);
}

// ---------------------------------------------------------------- town gate (T64)

/** Viewpoint the camera was last aimed for: a new viewpoint at a town gate turns the camera to the gate once. */
let aimedFor = '';
/** Direction before the automatic turn to the gate (button "back"), undefined = not turned. */
let beforeTown: { yaw: number; pitch: number } | undefined;

function updateTownButton(hero: Pick<Hero, 'x' | 'y' | 'z'>): void {
  const inSight = world ? nearestTownGate(world, hero, TOWN_IN_SIGHT) : undefined;
  townBtn.hidden = !beforeTown && !inSight;
  townBtn.textContent = beforeTown ? 'Zpět na výchozí směr' : 'Natočit na město';
}

function aimAtTown(hero: Pick<Hero, 'x' | 'y' | 'z'>): void {
  if (!world) return;
  const key = `${world.name}|${hero.x},${hero.y},${hero.z}`;
  if (key !== aimedFor) {
    aimedFor = key;
    beforeTown = undefined;
    const gate = nearestTownGate(world, hero);
    if (gate) {
      beforeTown = view.direction();
      view.setDirection(gate.yaw, 0);
    }
  }
  updateTownButton(hero);
}

townBtn.addEventListener('click', () => {
  const hero = currentStation();
  if (!world || !hero) return;
  if (beforeTown) {
    view.setDirection(beforeTown.yaw, beforeTown.pitch);
    beforeTown = undefined;
  } else {
    const gate = nearestTownGate(world, hero, TOWN_IN_SIGHT);
    if (gate) {
      beforeTown = view.direction();
      view.setDirection(gate.yaw, 0);
    }
  }
  updateTownButton(hero);
});

// ---------------------------------------------------------------- inside a town (M8, T112)

const tbInside = $<HTMLButtonElement>('tbInside');
/** The town interior shown instead of the map, undefined = outside. */
let inside: InteriorSpec | undefined;
/** Camera direction outside, restored on the way back out. */
let outsideDir: { yaw: number; pitch: number } | undefined;

/** The town the viewpoint belongs to: a town viewpoint, or a gate within 2 tiles. HoMM2 towns have no interior yet (M9). */
function townForStation(s: Station | undefined): MapObject | undefined {
  if (!world || !s) return undefined;
  const o = s.kind === 'town' && s.index !== undefined ? world.objects[s.index] : nearestTownGate(world, s, 2)?.town;
  return o?.town && o.town.h2Race === undefined ? o : undefined;
}

function updateInsideButton(): void {
  const town = inside ? undefined : townForStation(currentStation());
  tbInside.hidden = viewer || mode !== '360' || (!inside && !town);
  tbInside.textContent = inside ? 'Ven z města' : 'Do města';
}

async function enterTown(spec?: InteriorSpec): Promise<void> {
  if (!spec) {
    const o = townForStation(currentStation());
    if (!o?.town) return;
    spec = interiorFromTown(o.town, { x: o.x, y: o.y, z: o.z }, o.owner);
  }
  if (!inside) outsideDir = view.direction();
  inside = spec;
  view.setDirection(0, 0); // the town hall
  syncDpad();
  await render();
}

async function leaveTown(): Promise<void> {
  if (!inside) return;
  inside = undefined;
  syncDpad();
  await render();
  if (outsideDir) view.setDirection(outsideDir.yaw, outsideDir.pitch);
  outsideDir = undefined;
}

tbInside.addEventListener('click', () => void (inside ? leaveTown() : enterTown()));

let renderToken = 0;
async function render(): Promise<void> {
  const hero = currentStation();
  if (!world || !hero) return;
  const token = ++renderToken;
  if (mode !== 'top' && !inside) aimAtTown(hero);
  updateInsideButton();
  empty.style.display = 'none';
  if (mode === 'top') return renderTop(token);
  await view.show(world, hero, assets, options());
  if (token !== renderToken) return;
  if (!inside) drawMinimap();
  exportBtn.disabled = false;
  shareBtn.disabled = false;
  benchBtn.disabled = false;
  void refineQuality();
  if (autoBench) {
    autoBench = false;
    void runBench();
  }
}

/** Real FPS over a full turn (T43); the result stays in the stats panel and goes to the console. */
async function runBench(): Promise<void> {
  benchBtn.disabled = true;
  try {
    const r = await view.benchmark(+(params.get('bench') || 10));
    console.table(r);
  } catch (err) {
    note(`Měření: ${(err as Error).message}`, true);
  } finally {
    benchBtn.disabled = false;
  }
}
benchBtn.addEventListener('click', () => void runBench());

// ---------------------------------------------------------------- messages over the view

const toastEl = $<HTMLDivElement>('toast');
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** Short message over the 360° view (refused step, copied link, errors); disappears after `ms`. */
function toast(msg: string, isError = false, ms = 2500): void {
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), ms);
}

// ---------------------------------------------------------------- grid movement (T68)

const dpad = $<HTMLDivElement>('dpad');
const toolbar = $<HTMLDivElement>('toolbar');
const levelBtn = $<HTMLButtonElement>('levelBtn');
/** Station of a step that waits for the scene of the previous one: quick steps merge into the last one. */
let pendingStep: Station | undefined;
let stepping = false;
/** Duration of the last step (step → new scene), for `hwv` and docs. */
let lastStepMs = 0;

function syncDpad(): void {
  // the link viewer has only the crop in sight: no walking, no minimap (T73)
  dpad.hidden = !world || mode !== '360' || viewer || !!inside;
  toolbar.hidden = !world || mode !== '360';
  // shown once its pixels belong to the current world (the first scene of a new world is still being built)
  minimapEl.hidden = dpad.hidden || !mmKey.startsWith(`${worldGen}|`);
  levelBtn.disabled = !world || world.levels < 2;
}

/** One step of the viewpoint (buttons, keys); an impassable tile refuses it with a message (decision 2026-12-17). */
function move(dir: StepDir | 'level'): void {
  if (!world || mode !== '360' || inside) return;
  const from = pendingStep ?? currentStation();
  if (!from) return;
  const r = step(world, from, dir);
  if (!r.ok) {
    toast(`Neprůchodné: ${r.reason}`);
    return;
  }
  pendingStep = r.station;
  void flushSteps();
}

async function flushSteps(): Promise<void> {
  if (stepping || !world) return;
  stepping = true;
  dpad.classList.add('busy');
  try {
    while (pendingStep) {
      const s = pendingStep;
      pendingStep = undefined;
      setCustomPos(s);
      // walking past a town does not turn the camera to its gate: the direction stays (T68)
      aimedFor = `${world.name}|${s.x},${s.y},${s.z}`;
      beforeTown = undefined;
      const t0 = performance.now();
      await render();
      lastStepMs = performance.now() - t0;
      syncUrl();
    }
  } finally {
    stepping = false;
    dpad.classList.remove('busy');
  }
}

dpad.addEventListener('click', (e) => {
  const dir = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-step]')?.dataset.step;
  if (dir) move(dir as StepDir | 'level');
});

document.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const dir = keyToStep(e.key, e.code);
  if (!dir || !world || mode !== '360') return;
  e.preventDefault();
  move(dir);
});

// ---------------------------------------------------------------- minimap (T69)

const minimapEl = $<HTMLDivElement>('minimap');
const mmBody = $<HTMLDivElement>('mmBody');
const mmBase = $<HTMLCanvasElement>('mmBase');
const mmOver = $<HTMLCanvasElement>('mmOver');
/** Bumped by `setWorld`, so the minimap knows its pixels belong to another world. */
let worldGen = 0;
let mmKey = '';
let viewDir = { yaw: 0, fov: 75 };

/** Terrain pixels of the viewpoint's level, redrawn only when the world or the level changes. */
function drawMinimapBase(): void {
  const s = currentStation();
  if (!world || !s) return;
  const key = `${worldGen}|${s.z}`;
  if (key === mmKey) return;
  mmKey = key;
  mmBase.width = mmBase.height = world.size;
  mmBase.getContext('2d')!.putImageData(new ImageData(minimapPixels(world, s.z) as Uint8ClampedArray<ArrayBuffer>, world.size), 0, 0);
  syncDpad();
}

/** Viewpoint, the sector of the view (horizontal FOV), the square of the built area and heroes on the level. */
function drawMinimapOverlay(): void {
  const s = currentStation();
  if (!world || !s || minimapEl.hidden || minimapEl.classList.contains('collapsed')) return;
  const size = mmBody.clientWidth;
  const dpr = window.devicePixelRatio || 1;
  if (mmOver.width !== Math.round(size * dpr)) mmOver.width = mmOver.height = Math.round(size * dpr);
  const g = mmOver.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, size, size);
  const k = size / world.size;
  for (const h of world.heroes) {
    if (h.z !== s.z) continue;
    const p = tileToMinimap(h.x, h.y, size, world.size);
    g.fillStyle = PLAYER_COLORS[h.owner] ?? '#ccc';
    g.fillRect(p.px - 1.5, p.py - 1.5, 3, 3);
  }
  const R = +radius.value;
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 1;
  g.strokeRect((s.x - R) * k, (s.y - R) * k, (2 * R + 1) * k, (2 * R + 1) * k);
  const c = tileToMinimap(s.x, s.y, size, world.size);
  const aspect = view.canvasAspect();
  const hfov = 2 * Math.atan(Math.tan((viewDir.fov * Math.PI) / 360) * aspect);
  const a = ((viewDir.yaw - 90) * Math.PI) / 180; // compass 0 = north = canvas −y
  const len = Math.max(16, R * k);
  g.fillStyle = 'rgba(255,240,160,0.35)';
  g.beginPath();
  g.moveTo(c.px, c.py);
  g.arc(c.px, c.py, len, a - hfov / 2, a + hfov / 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#fff';
  g.strokeStyle = '#000';
  g.beginPath();
  g.arc(c.px, c.py, 3.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function drawMinimap(): void {
  drawMinimapBase();
  drawMinimapOverlay();
}

function minimapTile(e: MouseEvent): { x: number; y: number } | undefined {
  if (!world) return undefined;
  const r = mmBody.getBoundingClientRect();
  return minimapToTile(e.clientX - r.left, e.clientY - r.top, r.width, world.size);
}

mmBody.addEventListener('click', (e) => {
  const t = minimapTile(e);
  const s = currentStation();
  if (!t || !s || !world) return;
  const reason = blockReason(world, t.x, t.y, s.z);
  if (reason) {
    toast(`Neprůchodné [${t.x}, ${t.y}]: ${reason}`);
    return;
  }
  pendingStep = { x: t.x, y: t.y, z: s.z, kind: 'custom' };
  void flushSteps();
});

mmBody.addEventListener('mousemove', (e) => {
  const t = minimapTile(e);
  const s = currentStation();
  if (!t || !world || !s) return;
  const line = describeTile(tileIndex(world, s.z), t.x, t.y)[0] ?? '';
  mmBody.title = `${line}\nKlik = postavit se sem`;
});

$('mmToggle').addEventListener('click', () => {
  const collapsed = minimapEl.classList.toggle('collapsed');
  $('mmToggle').textContent = collapsed ? '▸' : '▾';
  drawMinimapOverlay();
});

// ---------------------------------------------------------------- top-down debug view (T10)

let topCanvas: HTMLCanvasElement | undefined;
let topIndex: TileIndex | undefined;

function overlays(): TopViewOverlays {
  return {
    objects: overlayInputs.objects.checked,
    masks: overlayInputs.masks.checked,
    anchors: overlayInputs.anchors.checked,
    grid: overlayInputs.grid.checked,
    heroes: overlayInputs.heroes.checked,
  };
}

async function renderTop(token: number): Promise<void> {
  if (!world) return;
  const z = Math.min(+topLevel.value, world.levels - 1);
  const index = new TileIndex(world, z);
  const canvas = (await renderTopView(world, z, assets, overlays(), index)) as HTMLCanvasElement;
  if (token !== renderToken || mode !== 'top') return;
  topIndex = index;
  topCanvas = canvas;
  tooltip.hidden = true; // content belonged to the previous canvas
  applyZoom();
  topEl.replaceChildren(canvas);
  topExportBtn.disabled = false;
}

function applyZoom(): void {
  if (topCanvas) topCanvas.style.width = `${topCanvas.width * +topZoom.value}px`;
}

/** Map tile under the mouse, or undefined outside the map. */
function tileFromEvent(e: MouseEvent): { x: number; y: number } | undefined {
  if (!topCanvas || !world) return undefined;
  const r = topCanvas.getBoundingClientRect();
  const scale = r.width / topCanvas.width;
  const x = Math.floor((e.clientX - r.left) / scale / TILE_PX);
  const y = Math.floor((e.clientY - r.top) / scale / TILE_PX);
  return x >= 0 && y >= 0 && x < world.size && y < world.size ? { x, y } : undefined;
}

function setMode(m: '360' | 'top'): void {
  mode = m;
  if (m === 'top') inside = undefined;
  mode360.classList.toggle('active', m === '360');
  modeTop.classList.toggle('active', m === 'top');
  topEl.hidden = m !== 'top';
  hud.hidden = m === 'top';
  $('topControls').hidden = m !== 'top';
  tooltip.hidden = true;
  syncDpad();
  const url = new URL(location.href);
  if (m === 'top') url.searchParams.set('view', 'top');
  else url.searchParams.delete('view');
  history.replaceState(null, '', url);
  void render();
}

mode360.addEventListener('click', () => setMode('360'));
modeTop.addEventListener('click', () => setMode('top'));
topZoom.addEventListener('change', applyZoom);
topLevel.addEventListener('change', () => void render());
for (const el of Object.values(overlayInputs)) el.addEventListener('change', () => void render());

topEl.addEventListener('mousemove', (e) => {
  const t = tileFromEvent(e);
  const lines = t && topIndex ? describeTile(topIndex, t.x, t.y, { needsFallback }) : [];
  tooltip.hidden = lines.length === 0;
  if (!lines.length) return;
  tooltip.textContent = lines.join('\n');
  tooltip.style.left = `${Math.min(e.clientX + 16, innerWidth - 470)}px`;
  tooltip.style.top = `${e.clientY + 16}px`;
});
topEl.addEventListener('mouseleave', () => (tooltip.hidden = true));

topEl.addEventListener('click', (e) => {
  const t = tileFromEvent(e);
  if (!t || !world || !topIndex) return;
  setCustomPos({ x: t.x, y: t.y, z: topIndex.z });
  setMode('360');
});

/** Viewpoint on any tile (top-view click or `?at=x,y,z`), shown as the first entry of the hero list. */
function setCustomPos(pos: Pick<Hero, 'x' | 'y' | 'z'>): void {
  const t = (customPos = { x: pos.x, y: pos.y, z: pos.z, kind: 'custom' });
  let opt = heroSelect.querySelector<HTMLOptionElement>('option[value="custom"]');
  if (!opt) {
    opt = document.createElement('option');
    opt.value = 'custom';
    heroSelect.prepend(opt);
  }
  opt.textContent = `Vlastní místo [${t.x}, ${t.y}${t.z ? ', podzemí' : ''}]`;
  heroSelect.value = 'custom';
}

topExportBtn.addEventListener('click', () => {
  if (!topCanvas || !world) return;
  topCanvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${world?.name ?? 'mapa'}-uroven${topLevel.value}.png`.replace(/[^\w.\-]+/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  });
});

function setWorld(w: World, show = true): void {
  world = w;
  inside = undefined;
  clearLoadError();
  worldGen++;
  customPos = undefined;
  topLevel.innerHTML = '<option value="0">povrch</option>' + (w.levels > 1 ? '<option value="1">podzemí</option>' : '');
  notesEl.innerHTML = '';
  note(`${w.name} — ${w.game === 'h2' ? 'Heroes II, ' : ''}${w.size}×${w.size}${w.levels > 1 ? ', 2 úrovně' : ''}, objektů ${w.objects.length}, hrdinů ${w.heroes.length}`);
  for (const n of w.notes) note(n);
  heroSelect.innerHTML = '';
  const turn = w.players?.find((p) => p.color === w.currentPlayer);
  for (const g of heroGroups(w)) {
    const group = document.createElement('optgroup');
    const tags = [g.current ? 'na tahu' : '', g.human && !g.current ? 'člověk' : ''].filter(Boolean);
    group.label = `${PLAYER_NAMES[g.owner] ?? 'Bez hráče'}${tags.length ? ` (${tags.join(', ')})` : ''}`;
    group.style.color = PLAYER_COLORS[g.owner] ?? '';
    for (const i of g.heroes) {
      const h = w.heroes[i];
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = heroLabel(h, g.current && turn?.selectedHero === h.heroType);
      o.style.color = 'initial';
      group.appendChild(o);
    }
    heroSelect.appendChild(group);
  }
  const towns = townStations(w);
  if (towns.length) {
    const group = document.createElement('optgroup');
    group.label = 'Města';
    for (const t of towns) {
      const o = document.createElement('option');
      o.value = `t:${t.index}`;
      o.textContent = t.label;
      group.appendChild(o);
    }
    heroSelect.appendChild(group);
  }
  if (w.source === 'h3save' && !w.heroes.length) {
    worldStatus.className = 'status error';
    worldStatus.textContent = 'V savu se nenašli hrdinové — pohled je ze středu mapy. Stanoviště zvol na minimapě.';
  } else if (w.source === 'h3save' && !w.objects.length && !mapWorld) {
    worldStatus.className = 'status';
    worldStatus.textContent = 'Objekty v savu nenalezeny — přidej původní mapu (.h3m) níže.';
  } else if ((w.source === 'fh2save' || w.source === 'h2save') && !mapWorld) {
    worldStatus.className = 'status';
    worldStatus.textContent = 'Save HoMM2 má jen terén a hrdiny — objekty doplní původní mapa (.mp2 / .mx2) níže.';
  }
  if (w.heroes.length) heroSelect.value = String(defaultHeroIndex(w));
  else {
    const o = document.createElement('option');
    o.value = '-1';
    o.textContent = 'Střed mapy (žádný hrdina nenalezen)';
    heroSelect.appendChild(o);
  }
  heroSelect.disabled = false;
  syncDpad();
  updateLodStatus();
  if (show) void render();
}

function rebuildWorld(): void {
  if (saveWorld && mapWorld) setWorld(mergeSaveWithMap(saveWorld, mapWorld));
  else if (saveWorld) setWorld(saveWorld);
  else if (mapWorld) setWorld(mapWorld);
}

/** LOD files that were not loaded, with the reason (shown in the LOD status). */
let lodSkipped: string[] = [];

/**
 * Validates each LOD from its header and entry table (a few hundred kB) before reading it whole, so the
 * empty `h3ab_*.lod` of GOG, the encrypted `HotA.lod` (111 MB) and `H3bitmap.lod` (no DEF) cost nothing.
 */
async function addLodFiles(files: File[]): Promise<File[]> {
  const accepted: File[] = [];
  const status = $('lodStatus');
  const lods = files.filter((f) => /\.lod$/i.test(f.name));
  const aggs = files.filter((f) => /^heroes2x?\.agg$/i.test(f.name));
  if (files.length && !lods.length && !aggs.length) {
    lodSkipped.push('ve výběru není žádný .lod ani HEROES2.AGG');
  }
  for (const f of aggs) {
    status.textContent = `Načítám ${f.name}…`;
    try {
      const expansion = /x\.agg$/i.test(f.name);
      agg.add(new AggArchive(await readFile(f), f.name.toUpperCase()), expansion);
      accepted.push(f);
    } catch (err) {
      lodSkipped.push(`${f.name}: ${(err as Error).message}`);
    }
  }
  for (const [i, f] of lods.entries()) {
    status.textContent = `Načítám ${f.name} (${i + 1}/${lods.length})…`;
    try {
      const head = new Uint8Array(await f.slice(0, 92).arrayBuffer());
      const probe = new LodArchive(f.name, new Uint8Array(await f.slice(0, lodTableEnd(head)).arrayBuffer()));
      if (!probe.defCount) {
        lodSkipped.push(`${f.name}: bez grafiky DEF, není potřeba`);
        continue;
      }
      lod.add(new LodArchive(f.name, await readFile(f)));
      accepted.push(f);
    } catch (err) {
      lodSkipped.push((err as Error).message.startsWith(f.name) ? (err as Error).message : `${f.name}: ${(err as Error).message}`);
    }
  }
  assets = new AssetProvider(lod, agg);
  updateLodStatus();
  void render();
  return accepted;
}

// ---------------------------------------------------------------- remembered game files (T70)

const lodStore = new LodStore(indexedDbStore());
const resumeBtn = $<HTMLButtonElement>('resumeBtn');
const dirPickBtn = $<HTMLButtonElement>('dirPickBtn');
const forgetBtn = $<HTMLButtonElement>('forgetBtn');
/** LODs picked by file inputs in this visit (what the browser copy keeps). */
let pickedLods: File[] = [];
/** Where the loaded LODs come from, shown in the LOD status ("zapamatovaná složka Data"). */
let lodOrigin = '';
type DirPicker = (opts: { id?: string; mode?: 'read' }) => Promise<DirHandle>;
const showDirectoryPicker = (window as unknown as { showDirectoryPicker?: DirPicker }).showDirectoryPicker;
dirPickBtn.hidden = !showDirectoryPicker;

async function loadFolder(handle: DirHandle): Promise<void> {
  lod.clear();
  agg.clear();
  pickedLods = [];
  lodSkipped = [];
  const accepted = await addLodFiles(await lodFilesOf(handle));
  lodOrigin = accepted.length ? `zapamatovaná složka ${handle.name}` : '';
  forgetBtn.hidden = false;
  updateLodStatus();
}

/** LODs from file inputs: a copy goes to the browser's storage, so the next visit needs no picking (decision 2026-12-17). */
async function rememberCopies(files: File[]): Promise<void> {
  if (!files.length) return;
  const bytes = files.reduce((n, f) => n + f.size, 0);
  try {
    if (!(await fitsQuota(bytes))) {
      lodOrigin = 'nevešlo se do úložiště prohlížeče — příště je vyber znovu';
      updateLodStatus();
      return;
    }
    await navigator.storage?.persist?.();
    await lodStore.rememberCopies(files.map((f) => ({ name: f.name, blob: f })));
    lodOrigin = `uloženo v prohlížeči (${(bytes / 1e6).toFixed(0)} MB)`;
    forgetBtn.hidden = false;
  } catch (err) {
    lodOrigin = `nepodařilo se uložit v prohlížeči (${(err as Error).message})`;
  }
  updateLodStatus();
}

dirPickBtn.addEventListener('click', async () => {
  if (!showDirectoryPicker) return;
  let handle: DirHandle;
  try {
    handle = await showDirectoryPicker({ id: 'hwv-data', mode: 'read' });
  } catch {
    return; // cancelled
  }
  await loadFolder(handle);
  await lodStore.rememberFolder(handle);
  resumeBtn.hidden = true;
});

forgetBtn.addEventListener('click', async () => {
  await lodStore.forget();
  lod.clear();
  agg.clear();
  lodSkipped = [];
  lodOrigin = '';
  assets = new AssetProvider();
  forgetBtn.hidden = true;
  resumeBtn.hidden = true;
  updateLodStatus();
  void render();
});

/** At startup: load the remembered folder or copies (a folder may need one click to allow reading again). */
async function restoreLods(): Promise<void> {
  try {
    const plan = await lodStore.plan();
    if (plan.kind === 'folder') {
      forgetBtn.hidden = false;
      if (plan.granted) return loadFolder(plan.handle);
      resumeBtn.textContent = `Pokračovat se složkou ${plan.handle.name}`;
      resumeBtn.hidden = false;
      resumeBtn.onclick = async () => {
        const state = await plan.handle.requestPermission?.({ mode: 'read' });
        if (state !== 'granted') return;
        resumeBtn.hidden = true;
        await loadFolder(plan.handle);
      };
    } else if (plan.kind === 'copies') {
      const files = plan.lods.map((l) => new File([l.blob], l.name));
      const accepted = await addLodFiles(files);
      lodOrigin = `uloženo v prohlížeči (${(files.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(0)} MB)`;
      forgetBtn.hidden = false;
      if (!accepted.length) lodOrigin = 'uložené soubory nejdou načíst — vyber je znovu';
      updateLodStatus();
    }
  } catch (err) {
    lodOrigin = `zapamatované soubory nejdou načíst (${(err as Error).message}) — vyber je znovu`;
    updateLodStatus();
  }
}

/** Loaded archives (in priority order), skipped files and DEFs the current map needs but no archive has. */
function updateLodStatus(): void {
  const lines: string[] = [];
  let warn = false;
  const loaded = [...lod.names, ...agg.archiveNames];
  if (!loaded.length) lines.push('Bez herních souborů — zástupná grafika.');
  else lines.push(`Načteno (od nejvyšší přednosti): ${loaded.join(', ')}${lodOrigin ? ` — ${lodOrigin}` : ''}`);
  if (!loaded.length && lodOrigin) lines.push(lodOrigin);
  if (world?.game === 'h2' && lod.size && !agg.size) lines.push('Mapa je z Heroes II — její grafiku má HEROES2.AGG (složka DATA), sprity HoMM3 se nepoužijí.');
  if (lodSkipped.length) lines.push(`Přeskočeno: ${lodSkipped.join('; ')}`);
  if (lod.size && !lod.has('grastl.def')) {
    lines.push('Chybí grafika terénu (grastl.def) — potřebuješ H3sprite.lod.');
    warn = true;
  }
  if (lod.size && world && world.game !== 'h2') {
    const missing = lod.missing(world.objects.map((o) => o.template.defName));
    if (missing.length) {
      const shown = missing.slice(0, 10).join(', ');
      const more = missing.length > 10 ? ` a dalších ${missing.length - 10}` : '';
      lines.push(`Mapa používá ${missing.length} DEF, které v LOD nejsou (kreslí se zástupně): ${shown}${more}`);
      warn = true;
    }
  }
  syncLookOptions();
  const status = $('lodStatus');
  status.textContent = lines.join('\n');
  status.style.color = warn ? '#f0b070' : '';
}

lodInput.addEventListener('change', async () => {
  lodSkipped = [];
  lodOrigin = '';
  // single files add to what is loaded, so the copy keeps all of them
  pickedLods = [...pickedLods.filter((f) => !lodInput.files || ![...lodInput.files].some((n) => n.name === f.name)), ...(await addLodFiles([...(lodInput.files ?? [])]))];
  await rememberCopies(pickedLods);
});

lodDirInput.addEventListener('change', () => {
  // a new folder replaces what was loaded before (a different installation)
  lod.clear();
  agg.clear();
  lodSkipped = [];
  lodOrigin = '';
  void addLodFiles([...(lodDirInput.files ?? [])]).then((files) => rememberCopies((pickedLods = files)));
});

worldInput.addEventListener('change', async () => {
  const f = worldInput.files?.[0];
  if (!f) return;
  try {
    const w = await loadWorldFile(f.name, await readFile(f));
    forgetUrlWorld();
    if (w.source === 'h3m' || w.source === 'mp2') {
      mapWorld = w;
      saveWorld = undefined;
    } else {
      saveWorld = w;
    }
    rebuildWorld();
  } catch (err) {
    notesEl.innerHTML = '';
    reportLoadError(f.name, err);
  }
});

mapInput.addEventListener('change', async () => {
  const f = mapInput.files?.[0];
  if (!f) return;
  try {
    mapWorld = await loadWorldFile(f.name, await readFile(f));
    rebuildWorld();
  } catch (err) {
    reportLoadError(f.name, err);
  }
});

/** Worlds from files cannot be reopened by a reload: drop the viewpoint parameters of a previous URL world. */
function forgetUrlWorld(): void {
  urlBacked = false;
  const url = new URL(location.href);
  for (const k of ['open', 'map', 'at', 'yaw', 'pitch']) url.searchParams.delete(k);
  history.replaceState(null, '', url);
}

$('demoBtn').addEventListener('click', () => {
  saveWorld = undefined;
  mapWorld = undefined;
  forgetUrlWorld();
  const url = new URL(location.href);
  url.searchParams.set('open', 'demo');
  history.replaceState(null, '', url);
  urlBacked = true;
  setWorld(demoWorld());
});

const syncLabels = () => {
  $('eyeVal').textContent = (+eyeHeight.value).toFixed(2);
  $('radiusVal').textContent = radius.value;
};
syncLabels();
heroSelect.addEventListener('change', () => {
  inside = undefined;
  void render();
  syncUrl();
});
for (const el of [eyeHeight, radius]) {
  el.addEventListener('input', syncLabels);
  el.addEventListener('change', () => void render());
}
pixelated.addEventListener('change', () => void render());
gameTexture.addEventListener('change', () => void render());
spriteFallback.addEventListener('change', () => void render());
lookSelect.addEventListener('change', () => {
  look = lookSelect.value === '3d' ? '3d' : '2d';
  eyeHeight.value = String(EYE_HEIGHT[look]);
  syncLabels();
  syncLookOptions();
  const url = new URL(location.href);
  if (look === '2d') url.searchParams.set('look', '2d');
  else url.searchParams.delete('look');
  history.replaceState(null, '', url);
  void render();
});

const exportFormat = $<HTMLSelectElement>('exportFormat');

/** `mapa-hrdina-x-y.jpg` (T71): the map, who or what the viewpoint belongs to, and the tile. */
function exportName(ext: string): string {
  const s = currentStation();
  const who =
    s?.kind === 'hero' && s.index !== undefined ? world?.heroes[s.index]?.name
    : s?.kind === 'town' ? 'mesto'
    : 'pohled';
  const where = s ? `${s.x}-${s.y}${s.z ? '-podzemi' : ''}` : '';
  const name = [world?.name ?? 'heroes', who ?? 'pohled', where].filter(Boolean).join('-');
  return `${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_')}.${ext === 'jpeg' ? 'jpg' : ext}`;
}

exportBtn.addEventListener('click', async () => {
  exportBtn.disabled = true;
  const label = exportBtn.textContent;
  exportBtn.textContent = 'Exportuji…';
  try {
    const t0 = performance.now();
    const format = exportFormat.value === 'png' ? 'png' : 'jpeg';
    const W = Math.round(+exportSize.value / 2) * 2;
    const heading = view.direction().yaw;
    const raw = await view.exportEquirect(W, format);
    // XMP GPano: Facebook, Google Photos and others show it as a 360° photo (T71)
    const bytes = withPanoMetadata(new Uint8Array(await raw.arrayBuffer()), { width: W, height: W / 2, heading });
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: `image/${format}` });
    note(`Export ${W} px (${format.toUpperCase()}): ${((performance.now() - t0) / 1000).toFixed(1)} s, ${(blob.size / 1e6).toFixed(1)} MB.`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = exportName(format);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  } catch (err) {
    note(`Export: ${(err as Error).message}`, true);
  } finally {
    exportBtn.disabled = false;
    exportBtn.textContent = label;
  }
});

// ---------------------------------------------------------------- sharing and the link viewer (T73)

const shareBtn = $<HTMLButtonElement>('shareBtn');

/** `…/#v1=…` with the current viewpoint and direction (snapshot v1, T72). */
async function shareLink(): Promise<{ url: string; radius: number }> {
  if (inside) {
    // the interior needs no map: faction, buildings and camera (T113)
    const d = view.direction();
    const text = encodeTownLink(inside, { yaw: d.yaw, pitch: d.pitch, fov: view.fov, time: timeOfDay });
    return { url: `${location.origin}${location.pathname}#t1=${text}`, radius: +radius.value };
  }
  const s = currentStation();
  if (!world || !s) throw new Error('Není co sdílet — načti save, mapu nebo demo svět.');
  const d = view.direction();
  const r = await encodeSnapshot(world, { x: s.x, y: s.y, z: s.z, yaw: d.yaw, pitch: d.pitch, eyeHeight: +eyeHeight.value, radius: +radius.value, fov: view.fov, time: timeOfDay });
  const url = `${location.origin}${location.pathname}#v1=${r.text}`;
  return { url, radius: r.radius };
}

async function share(): Promise<void> {
  let link: { url: string; radius: number };
  try {
    link = await shareLink();
  } catch (err) {
    toast((err as Error).message, true, 5000);
    return;
  }
  const shrunk = link.radius < +radius.value ? ` Dohled v odkazu zmenšen na ${link.radius} dlaždic.` : '';
  const title = `${world?.name ?? 'Heroes'} — 360° pohled`;
  // phones: the system share sheet; desktop: the clipboard
  if (navigator.share && deviceInfo().mobile) {
    try {
      await navigator.share({ title, url: link.url });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link.url);
    toast(`Odkaz zkopírován do schránky (${link.url.length} znaků).${shrunk}`, false, 4000);
  } catch {
    window.prompt('Zkopíruj odkaz:', link.url);
  }
}

shareBtn.addEventListener('click', () => void share());
$('tbShare').addEventListener('click', () => void share());
$('tbExport').addEventListener('click', () => exportBtn.click());

/** Shows a decoded snapshot: its world, the stored viewpoint, direction, zoom, eye height and radius. */
function showSnapshot({ world: w, camera }: DecodedSnapshot): void {
  look = '3d';
  lookSelect.value = '3d';
  eyeHeight.value = String(camera.eyeHeight);
  radius.value = String(camera.radius);
  syncLabels();
  setWorld(w, false);
  setCustomPos(camera);
  // the stored direction wins over the turn to a town gate (T64)
  aimedFor = `${w.name}|${camera.x},${camera.y},${camera.z}`;
  beforeTown = undefined;
  view.setDirection(camera.yaw, camera.pitch);
  view.fov = camera.fov;
  timeOfDay = camera.time;
  syncTime();
  applyLook();
  document.title = `${w.name} — Heroes World Viewer`;
  void render();
}

async function openSharedLink(): Promise<void> {
  if (!sharedLink && !townLink) return;
  $('tbOwn').hidden = false;
  try {
    if (townLink) {
      if (townLink.version !== 1) throw new SnapshotError('version', `Odkaz je z novější verze aplikace (formát t${townLink.version}).`);
      const { spec, camera } = decodeTownLink(townLink.text);
      look = '3d';
      lookSelect.value = '3d';
      const tile = { terrain: 2, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 };
      setWorld({ source: 'demo', name: 'Město', size: 1, levels: 1, tiles: [[tile]], objects: [], heroes: [], notes: [] }, false);
      setCustomPos({ x: 0, y: 0, z: 0 });
      inside = spec;
      view.setDirection(camera.yaw, camera.pitch);
      view.fov = camera.fov;
      timeOfDay = camera.time;
      syncTime();
      applyLook();
      document.title = 'Město — Heroes World Viewer';
      syncDpad();
      void render();
      return;
    }
    if (!sharedLink) return;
    if (sharedLink.version !== 1) throw new SnapshotError('version', `Odkaz je z novější verze aplikace (formát v${sharedLink.version}).`);
    showSnapshot(await decodeSnapshot(sharedLink.text));
  } catch (err) {
    const msg = err instanceof SnapshotError ? err.message : `Odkaz nejde přečíst: ${(err as Error).message}`;
    $('linkErrorText').textContent = `${msg} Zkus si ho nechat poslat znovu, celý.`;
    $('linkError').hidden = false;
    empty.style.display = 'none';
  }
}

// another shared link pasted into the address bar: start over with it
window.addEventListener('hashchange', () => {
  if (snapshotFromHash(location.hash) || townLinkFromHash(location.hash) || viewer) location.reload();
});

// ---------------------------------------------------------------- phone: panel, gyroscope, full screen (T74)

view.onContextRestored = () => void render();

const panelToggle = $<HTMLButtonElement>('panelToggle');
panelToggle.addEventListener('click', () => {
  const open = document.body.classList.toggle('panel-open');
  panelToggle.setAttribute('aria-expanded', String(open));
  panelToggle.textContent = open ? '✕ Zavřít' : '☰ Nastavení';
});

const gyroBtn = $<HTMLButtonElement>('tbGyro');
type OrientationPermission = { requestPermission?: () => Promise<PermissionState> };
const hasOrientation = 'DeviceOrientationEvent' in window && deviceInfo().mobile;
gyroBtn.hidden = !hasOrientation;
let gyroOn = false;
/** Turn by dragging while the gyroscope is on: kept as an offset added to the device heading. */
let gyroOffset = 0;
let gyroYaw: number | undefined;
let gyroPitch = 0;
let lastGyroSet: number | undefined;
let gyroSeen = false;

function onOrientation(e: DeviceOrientationEvent): void {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  gyroSeen = true;
  const angle = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
  const v = deviceToView(e.alpha, e.beta, e.gamma, angle);
  if (gyroYaw === undefined) {
    // start where the camera looks now, not where the phone points
    gyroOffset = angleDelta(v.yaw, view.direction().yaw);
    gyroYaw = v.yaw;
    gyroPitch = v.pitch;
  }
  gyroYaw = smoothAngle(gyroYaw, v.yaw, 0.35);
  gyroPitch += (v.pitch - gyroPitch) * 0.35;
  lastGyroSet = (gyroYaw + gyroOffset + 360) % 360;
  view.setDirection(lastGyroSet, gyroPitch);
}

view.onUserTurn = () => {
  if (!gyroOn || lastGyroSet === undefined) return;
  // a drag moved the camera away from the gyroscope's heading: keep the difference
  gyroOffset += angleDelta(lastGyroSet, view.direction().yaw);
  lastGyroSet = view.direction().yaw;
};

async function toggleGyro(): Promise<void> {
  if (gyroOn) {
    window.removeEventListener('deviceorientation', onOrientation);
    gyroOn = false;
    gyroBtn.classList.remove('active');
    return;
  }
  // iOS asks for permission, and only from a tap
  const req = (DeviceOrientationEvent as unknown as OrientationPermission).requestPermission;
  if (req) {
    try {
      if ((await req()) !== 'granted') {
        toast('Bez povolení pohybu a orientace gyroskop nejde. Povol ho v nastavení prohlížeče (na iPhonu v Safari) a zkus to znovu.', true, 6000);
        return;
      }
    } catch {
      toast('Prohlížeč nedovolil číst orientaci zařízení.', true, 5000);
      return;
    }
  }
  gyroYaw = undefined;
  gyroSeen = false;
  gyroOn = true;
  gyroBtn.classList.add('active');
  window.addEventListener('deviceorientation', onOrientation);
  setTimeout(() => {
    if (gyroOn && !gyroSeen) {
      void toggleGyro();
      gyroBtn.hidden = true;
      toast('Zařízení nemá gyroskop (nebo ho prohlížeč neposílá).', true, 5000);
    }
  }, 1500);
}
gyroBtn.addEventListener('click', () => void toggleGyro());

const fullBtn = $<HTMLButtonElement>('tbFull');
fullBtn.addEventListener('click', async () => {
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  if (document.fullscreenElement) return void document.exitFullscreen();
  if (document.body.classList.contains('immersive')) {
    document.body.classList.remove('immersive');
    return;
  }
  try {
    if (document.fullscreenEnabled && root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
    else throw new Error('no fullscreen');
    // phones: keep landscape once in full screen, where the browser allows it
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => undefined);
  } catch {
    // iPhone Safari has no Fullscreen API for pages: hide the UI instead
    document.body.classList.add('immersive');
    toast('Na iPhonu: Sdílet → Přidat na plochu, pak se aplikace otevře přes celou obrazovku.', false, 6000);
  }
});

/**
 * Dev server only: saves the current view (or a 360° export with `width`) to `local/out/<name>` (tools/vite-snapshot.ts),
 * e.g. `await hwv.snapshot('m4/trava-pred.png', 4096)` for the M4 reference views (T46).
 */
async function snapshot(name: string, width?: number): Promise<string> {
  const blob = width ? await view.exportEquirect(width) : await view.screenshot();
  const res = await fetch(`/__snapshot?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob });
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}

// handy for debugging from the devtools console
/** Console: `await hwv.tone('neutral', 1.2)` rebuilds the scene with another tone mapping / exposure (T47). */
async function tone(name: ToneMappingName, exposure?: number): Promise<void> {
  view.look = withQuality(lookFor(name), quality);
  if (exposure) view.look.exposure = exposure;
  await render();
}

Object.assign(window, { hwv: { view, shareLink, enterTown, leaveTown, get inside() { return inside; }, get world() { return world; }, lod, snapshot, tone, render, move, get lastStepMs() { return lastStepMs; } } });

setMode(mode);

/**
 * `?open=/local/reference/save-2.GM1` loads a save or map by URL (dev server serves `local/`), and `&map=` the map
 * to pair with a save — one link for repeated measurements (T43), e.g. `?look=3d&bench&open=…`; `?open=demo` = demo world.
 * `&lod=/local/gogdata/H3SPRITE_HD.LOD` loads a sprite archive, `&at=x,y,z` stands on that tile instead of a hero, `&yaw=deg&pitch=deg` turns the camera (M4 reference views, T46).
 */
async function openFromUrl(): Promise<void> {
  const load = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return loadWorldFile(decodeURIComponent(url.split('/').pop() ?? url), new Uint8Array(await res.arrayBuffer()));
  };
  try {
    const open = params.get('open');
    const map = params.get('map');
    // `&lod=` may repeat (comma-separated) and name HoMM2 archives (`…/HEROES2.AGG`, T101)
    for (const lodUrl of (params.get('lod') ?? '').split(',').filter(Boolean)) {
      const res = await fetch(lodUrl);
      if (!res.ok) throw new Error(`${lodUrl}: HTTP ${res.status}`);
      const name = decodeURIComponent(lodUrl.split('/').pop() ?? lodUrl);
      const data = new Uint8Array(await res.arrayBuffer());
      if (/\.agg$/i.test(name)) agg.add(new AggArchive(data, name.toUpperCase()), /x\.agg$/i.test(name));
      else lod.add(new LodArchive(name, data));
      assets = new AssetProvider(lod, agg);
      updateLodStatus();
    }
    if (open === 'demo') {
      urlBacked = true;
      setWorld(demoWorld());
    }
    if (map) mapWorld = await load(map);
    if (open && open !== 'demo') {
      const w = await load(open);
      if (w.source === 'h3m' || w.source === 'mp2') mapWorld = w;
      else saveWorld = w;
    }
    if ((open && open !== 'demo') || map) rebuildWorld();
    urlBacked = !!(open || map);
    const at = parseAt(params.get('at'));
    if (world && at) {
      const hero = world.heroes.findIndex((h) => h.x === at.x && h.y === at.y && h.z === at.z);
      const town = townStations(world).find((t) => t.x === at.x && t.y === at.y && t.z === at.z);
      if (hero >= 0) heroSelect.value = String(hero);
      else if (town) heroSelect.value = `t:${town.index}`;
      else setCustomPos(at);
      // `&inside=1`: straight into the town of that viewpoint (T112, reference views of M8)
      if (params.get('inside') === '1' && townForStation(currentStation())) await enterTown();
      else void render();
    }
    if (params.has('yaw')) {
      // an explicit direction wins over the turn to a town gate (T64)
      view.setDirection(+params.get('yaw')!, +(params.get('pitch') ?? 0));
      beforeTown = undefined;
      const hero = currentStation();
      if (hero) updateTownButton(hero);
    }
  } catch (err) {
    reportLoadError(params.get('open') ?? 'odkaz', err);
  }
}
if (viewer) void openSharedLink();
else void openFromUrl();
// `?lod=` (measurements) loads its own archive; otherwise the remembered game files (T70)
if (!params.has('lod') && !viewer) void restoreLods();
if (viewer) empty.textContent = 'Načítám sdílený pohled…';
