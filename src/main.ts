import { LodArchive, LodLibrary } from './formats/lod.ts';
import { loadWorldFile, mergeSaveWithMap } from './formats/loader.ts';
import { demoWorld } from './model/demo.ts';
import { PLAYER_NAMES, type Hero, type World } from './model/world.ts';
import { AssetProvider } from './render/assets.ts';
import { DEFAULT_VIEW, PanoramaView, type ViewOptions } from './render/panorama.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const lodInput = $<HTMLInputElement>('lodInput');
const worldInput = $<HTMLInputElement>('worldInput');
const mapInput = $<HTMLInputElement>('mapInput');
const heroSelect = $<HTMLSelectElement>('heroSelect');
const eyeHeight = $<HTMLInputElement>('eyeHeight');
const radius = $<HTMLInputElement>('radius');
const pixelated = $<HTMLInputElement>('pixelated');
const exportBtn = $<HTMLButtonElement>('exportBtn');
const exportSize = $<HTMLSelectElement>('exportSize');
const notesEl = $<HTMLUListElement>('notes');
const hud = $<HTMLDivElement>('hud');
const empty = $<HTMLDivElement>('empty');

const view = new PanoramaView($('view'));
const lod = new LodLibrary();
let assets = new AssetProvider();
let saveWorld: World | undefined;
let mapWorld: World | undefined;
let world: World | undefined;

const COMPASS = ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'];
view.onViewChange = (yaw, pitch, fov) => {
  hud.textContent = `${COMPASS[Math.round(yaw / 45) % 8]} ${yaw.toFixed(0)}°  ·  sklon ${pitch.toFixed(0)}°  ·  FOV ${fov.toFixed(0)}°`;
};

function note(msg: string, isError = false): void {
  const li = document.createElement('li');
  li.textContent = msg;
  if (isError) li.style.color = '#f08070';
  notesEl.appendChild(li);
}

async function readFile(f: File): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}

function options(): ViewOptions {
  return { ...DEFAULT_VIEW, eyeHeight: +eyeHeight.value, radius: +radius.value, pixelated: pixelated.checked };
}

function selectedHero(): Pick<Hero, 'x' | 'y' | 'z'> | undefined {
  if (!world) return undefined;
  const i = +heroSelect.value;
  return world.heroes[i] ?? { x: Math.floor(world.size / 2), y: Math.floor(world.size / 2), z: 0 };
}

let renderToken = 0;
async function render(): Promise<void> {
  const hero = selectedHero();
  if (!world || !hero) return;
  const token = ++renderToken;
  empty.style.display = 'none';
  await view.show(world, hero, assets, options());
  if (token === renderToken) exportBtn.disabled = false;
}

function setWorld(w: World): void {
  world = w;
  notesEl.innerHTML = '';
  note(`${w.name} — ${w.size}×${w.size}${w.levels > 1 ? ', 2 úrovně' : ''}, objektů ${w.objects.length}, hrdinů ${w.heroes.length}`);
  for (const n of w.notes) note(n);
  heroSelect.innerHTML = '';
  w.heroes.forEach((h, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = `${h.name} (${PLAYER_NAMES[h.owner] ?? 'bez hráče'}) [${h.x}, ${h.y}${h.z ? ', podzemí' : ''}]`;
    heroSelect.appendChild(o);
  });
  if (!w.heroes.length) {
    const o = document.createElement('option');
    o.value = '-1';
    o.textContent = 'Střed mapy (žádný hrdina nenalezen)';
    heroSelect.appendChild(o);
  }
  heroSelect.disabled = false;
  void render();
}

function rebuildWorld(): void {
  if (saveWorld && mapWorld) setWorld(mergeSaveWithMap(saveWorld, mapWorld));
  else if (saveWorld) setWorld(saveWorld);
  else if (mapWorld) setWorld(mapWorld);
}

lodInput.addEventListener('change', async () => {
  const status = $('lodStatus');
  for (const f of lodInput.files ?? []) {
    try {
      lod.add(new LodArchive(f.name, await readFile(f)));
    } catch (err) {
      note(`${f.name}: ${(err as Error).message}`, true);
    }
  }
  assets = new AssetProvider(lod);
  status.textContent = lod.size ? `Načteno: ${lod.names.join(', ')}` : 'Bez herních souborů — zástupná grafika.';
  if (lod.size && !lod.has('grastl.def')) note('V načtených LOD chybí grafika terénu (grastl.def) — potřebuješ H3sprite.lod.', true);
  void render();
});

worldInput.addEventListener('change', async () => {
  const f = worldInput.files?.[0];
  if (!f) return;
  try {
    const w = await loadWorldFile(f.name, await readFile(f));
    if (w.source === 'h3m') {
      mapWorld = w;
      saveWorld = undefined;
    } else {
      saveWorld = w;
    }
    rebuildWorld();
  } catch (err) {
    notesEl.innerHTML = '';
    note(`${f.name}: ${(err as Error).message}`, true);
    console.error(err);
  }
});

mapInput.addEventListener('change', async () => {
  const f = mapInput.files?.[0];
  if (!f) return;
  try {
    mapWorld = await loadWorldFile(f.name, await readFile(f));
    rebuildWorld();
  } catch (err) {
    note(`${f.name}: ${(err as Error).message}`, true);
    console.error(err);
  }
});

$('demoBtn').addEventListener('click', () => {
  saveWorld = undefined;
  mapWorld = undefined;
  setWorld(demoWorld());
});

const syncLabels = () => {
  $('eyeVal').textContent = (+eyeHeight.value).toFixed(2);
  $('radiusVal').textContent = radius.value;
};
syncLabels();
heroSelect.addEventListener('change', () => void render());
for (const el of [eyeHeight, radius]) {
  el.addEventListener('input', syncLabels);
  el.addEventListener('change', () => void render());
}
pixelated.addEventListener('change', () => void render());

exportBtn.addEventListener('click', async () => {
  exportBtn.disabled = true;
  try {
    const blob = await view.exportEquirect(+exportSize.value);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const heroName = world?.heroes[+heroSelect.value]?.name ?? 'pohled';
    a.download = `${world?.name ?? 'heroes'}-${heroName}-360.png`.replace(/[^\w.\-]+/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  } catch (err) {
    note(`Export: ${(err as Error).message}`, true);
  } finally {
    exportBtn.disabled = false;
  }
});

// handy for debugging from the devtools console
Object.assign(window, { hwv: { view, get world() { return world; }, lod } });
