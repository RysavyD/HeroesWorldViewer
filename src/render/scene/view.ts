import * as THREE from 'three';
import type { AssetProvider } from '../assets.ts';
import type { World } from '../../model/world.ts';
import { groundPlaneLayer, billboardLayer } from './layers2d.ts';
import { horizonLayer, lightsLayer, objectLayer, terrainLayer, waterLayer } from './layers3d.ts';
import { scatterLayer } from './scatter3d.ts';
import { ANIM } from '../models/shading.ts';
import type { PostChain } from './post.ts';
import { caveLayer } from './cave3d.ts';
import { buildHeightfield } from '../terrain/heightmap.ts';
import { DEFAULT_LOOK, EXPORT_QUALITY, M3_LOOK, TONE_MAPPINGS, lookFor, withQuality, rigFor, sunColorAt, sunDirection, type LookParams } from './look.ts';
import { skyMaterial, type SkyParams } from './sky.ts';
import { CUBE_FACES, atmosphereFog, bloomGuard, equirectFaceMaterial, faceFov, faceSize, useRadialFog } from './equirect.ts';
import { benchLines, frameStats, GpuTimer, type BenchResult } from './bench.ts';
import { groundRect, type BuiltLayer, type Layer, type LayerContext, type Look, type ViewOptions, type Viewpoint } from './layer.ts';

/** Vertical field of view at start and after a double tap (degrees). */
export const DEFAULT_FOV = 75;

export { DEFAULT_VIEW, EYE_HEIGHT, type Look, type ViewOptions, type Viewpoint } from './layer.ts';

// fog by distance from the eye: the same in every direction, so cube faces of the export meet without a seam (T44)
useRadialFog();

/** Frames `benchmark()` lets pass before measuring. */
const WARMUP_FRAMES = 10;

/** Looks with terrain relief (T31). */
const RELIEF: Record<Look, boolean> = { '2d': false, '3d': true };

/** Layers per look, in build order. */
const LOOKS: Record<Look, Layer[]> = {
  '2d': [groundPlaneLayer(false), billboardLayer],
  '3d': [lightsLayer, terrainLayer, horizonLayer, caveLayer, scatterLayer, waterLayer, objectLayer],
};

/** Town interior (M8, T110): the scene module is loaded only on entering a town. */
const interiorLayer: Layer = async function interior(ctx) {
  const { buildInterior } = await import('../interior/scene.ts');
  return buildInterior(ctx, ctx.opts.interior!);
};

/**
 * First-person 360° view from a hero's tile: camera, controls, sky, fog and export. The content comes from
 * layers (`layers2d.ts`, `layers3d.ts`) chosen by the look; see docs/RENDER_3D.md.
 *
 * World space: 1 map tile = 1 unit, +X = east (map x), +Z = south (map y), +Y = up.
 * The camera never moves, only rotates.
 */
export class PanoramaView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private scene = new THREE.Scene();
  private root = new THREE.Group();
  private layers: BuiltLayer[] = [];
  private skyParts: { dispose(): void }[] = [];
  /** Post-processing chain of the live view (T59, lazy chunk); undefined = plain render. */
  private post?: PostChain;
  private postModule?: typeof import('./post.ts');
  /** Bloom strength of the current scene (0 = none). */
  private bloom = 0;
  /** Sky dome material; its `time` drifts the clouds in the live view (the export does not advance it). */
  private skyMat?: THREE.ShaderMaterial;
  private yaw = 0; // radians, 0 = looking north (-Z)
  private pitch = 0;
  private raf = 0;
  private statsEl?: HTMLElement;
  private showToken = 0;
  /** Runs inside the frame loop while `benchmark()` measures. */
  private benchHook?: (now: number) => void;
  private gpuTimer?: GpuTimer;
  /** Duration of the last `show()` (scene build), ms. */
  /** Build time per layer of the last `show()` (ms), for measuring grid steps (T68). */
  lastLayerMs: Record<string, number> = {};
  /** The four-direction warm-up ran at least once (shaders and post-processing compiled). */
  private warmedUp = false;
  lastBuildMs?: number;
  private lastBench?: BenchResult;
  onViewChange?: (yawDeg: number, pitchDeg: number, fov: number) => void;
  /** The WebGL context came back after being lost: the scene must be built again. */
  onContextRestored?: () => void;
  /** The user turned the camera by dragging (the gyroscope keeps that as an offset, T74). */
  onUserTurn?: () => void;

  private container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    // ≤ 1,5 as in the performance budget (docs/RENDER_3D.md): on 2× screens the fill rate would double for little gain
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // one shadow map over the whole view, rendered once per scene: the camera only turns (T49, docs/RENDER_3D.md)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(DEFAULT_FOV, 1, 0.05, 2000);
    this.scene.add(this.root);
    this.installControls();
    new ResizeObserver(() => this.resize()).observe(container);
    // phones drop the WebGL context in the background (iOS): rebuild the scene when it comes back (T74)
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.warmedUp = false;
      this.onContextRestored?.();
    });
    this.resize();
    let frames = 0;
    let since = performance.now();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now0 = performance.now();
      this.benchHook?.(now0);
      // one animation clock (T58): water, clouds, wind, flags, fire; `?anim=0` / low quality stands still
      const t = this.look.animate ? now0 / 1000 : 0;
      ANIM.hwvTime.value = t;
      ANIM.hwvWind.value = this.look.animate ? 1 : 0;
      for (const l of this.layers) l.update?.(t);
      if (this.skyMat) this.skyMat.uniforms.time.value = t;
      this.draw();
      if (this.statsEl && !this.benchHook) {
        frames++;
        const now = performance.now();
        if (now - since >= 500) {
          this.updateStats((frames * 1000) / (now - since));
          frames = 0;
          since = now;
        }
      }
    };
    loop();
  }

  /** Shows FPS, draw calls, triangles and layer counters in `el` (`?stats`, docs/RENDER_3D.md). */
  enableStats(el: HTMLElement): void {
    this.statsEl = el;
    el.hidden = false;
  }

  private updateStats(fps: number): void {
    const { calls, triangles } = this.renderer.info.render;
    const counters: Record<string, number> = {};
    for (const l of this.layers) for (const [k, v] of Object.entries(l.stats ?? {})) counters[k] = (counters[k] ?? 0) + v;
    const lines = [
      `FPS ${fps.toFixed(0)}`,
      `draw cally ${calls}`,
      `trojúhelníky ${triangles.toLocaleString('cs-CZ')}`,
      ...Object.entries(counters).map(([k, v]) => `${k} ${v}`),
      ...(this.lastBuildMs !== undefined ? [`stavba scény ${this.lastBuildMs.toFixed(0)} ms`] : []),
      ...(this.lastBench ? benchLines(this.lastBench) : []),
    ];
    this.statsEl!.textContent = lines.join('\n');
  }

  /**
   * Measures real frame rate (T43): turns the camera a full 360° at the current pitch in `seconds` and records
   * every frame's time, CPU time of `render()`, GPU time (when the browser has a timer query) and the most draw
   * calls and triangles in any direction. Restores the view afterwards. From the console: `await hwv.view.benchmark()`.
   */
  benchmark(seconds = 10): Promise<BenchResult> {
    if (this.benchHook) return Promise.reject(new Error('Měření už běží'));
    const gl = this.renderer.getContext();
    if (!this.gpuTimer && gl instanceof WebGL2RenderingContext) this.gpuTimer = new GpuTimer(gl);
    const timer = this.gpuTimer;
    if (timer) timer.samples.length = 0;
    const yaw0 = this.yaw;
    const dts: number[] = [];
    const cpu: number[] = [];
    let calls = 0;
    let triangles = 0;
    let start: number | undefined;
    let last: number | undefined;
    let renderStart = 0;
    // time one frame (scene + post-processing) by wrapping draw() for the run (the loop calls it right after the hook)
    const draw = this.draw;
    const renderer = this.renderer;
    this.draw = () => {
      renderStart = performance.now();
      timer?.begin();
      renderer.info.autoReset = false;
      renderer.info.reset();
      draw.call(this);
      renderer.info.autoReset = true;
      timer?.end();
      cpu.push(performance.now() - renderStart);
      calls = Math.max(calls, renderer.info.render.calls);
      triangles = Math.max(triangles, renderer.info.render.triangles);
    };
    return new Promise((resolve) => {
      let warmup = WARMUP_FRAMES; // the first frames after a scene build can still carry its GPU work
      this.benchHook = (now) => {
        if (warmup > 0) {
          warmup--;
          dts.length = 0;
          cpu.length = 0;
          calls = 0;
          triangles = 0;
          if (timer) timer.samples.length = 0;
          return;
        }
        if (start === undefined) start = now;
        if (last !== undefined) dts.push(now - last);
        last = now;
        const k = Math.min(1, (now - start) / (seconds * 1000));
        this.yaw = yaw0 - k * Math.PI * 2;
        this.applyRotation();
        if (k < 1) return;
        this.benchHook = undefined;
        this.draw = draw;
        this.yaw = yaw0;
        this.applyRotation();
        timer?.poll();
        const gpuMs = timer?.samples.length ? timer.samples.reduce((s, v) => s + v, 0) / timer.samples.length : undefined;
        const size = renderer.getDrawingBufferSize(new THREE.Vector2());
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const result: BenchResult = {
          ...frameStats(dts),
          seconds,
          cpuMs: cpu.length ? cpu.reduce((s, v) => s + v, 0) / cpu.length : 0,
          gpuMs,
          gpuFps: gpuMs ? 1000 / gpuMs : undefined,
          calls,
          triangles,
          width: size.x,
          height: size.y,
          pixelRatio: renderer.getPixelRatio(),
          gpu: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : undefined,
          buildMs: this.lastBuildMs,
        };
        this.lastBench = result;
        resolve(result);
      };
    });
  }

  /** Width / height of the view (for the horizontal FOV on the minimap, T69). */
  canvasAspect(): number {
    return this.camera.aspect;
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post?.setSize(w, h);
  }

  /** One frame of the live view: through the post-processing chain when the look has bloom (T59). */
  draw(): void {
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** Creates or drops the post-processing chain for bloom `strength` (loads the chunk on first use). */
  private async setupPost(strength: number): Promise<void> {
    this.bloom = strength;
    if (strength <= 0) {
      this.post?.dispose();
      this.post = undefined;
      return;
    }
    this.postModule ??= await import('./post.ts');
    if (!this.post) {
      this.post = this.postModule.createPost(this.renderer, this.scene, this.camera, strength);
      this.post.setSize(this.container.clientWidth || 1, this.container.clientHeight || 1);
    } else this.post.setStrength(strength);
  }

  /** PNG of the live view as it is on screen (reference shots, T46). */
  screenshot(): Promise<Blob> {
    this.draw();
    return new Promise((resolve, reject) =>
      this.renderer.domElement.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG screenshot failed'))), 'image/png'),
    );
  }

  /** Compass direction in degrees (0 = north, 90 = east, as shown in the HUD) and pitch, e.g. for `?yaw=` links. */
  setDirection(yawDeg: number, pitchDeg = 0): void {
    this.yaw = (-yawDeg * Math.PI) / 180;
    this.pitch = (pitchDeg * Math.PI) / 180;
    this.applyRotation();
  }

  /** Vertical field of view in degrees (zoom), 25–110. */
  get fov(): number {
    return this.camera.fov;
  }
  set fov(deg: number) {
    this.camera.fov = Math.max(25, Math.min(110, deg));
    this.camera.updateProjectionMatrix();
    this.applyRotation();
  }

  /** Current compass direction and pitch in degrees (inverse of `setDirection`). */
  direction(): { yaw: number; pitch: number } {
    return { yaw: ((-this.yaw * 180) / Math.PI + 360 * 10) % 360, pitch: (this.pitch * 180) / Math.PI };
  }

  private applyRotation(): void {
    this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const yawDeg = ((-this.yaw * 180) / Math.PI + 360 * 10) % 360;
    this.onViewChange?.(yawDeg, (this.pitch * 180) / Math.PI, this.camera.fov);
  }

  private installControls(): void {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    let drag: { x: number; y: number } | undefined;
    // touch (T74): one finger turns, two fingers pinch the zoom (FOV), a double tap resets it
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; fov: number } | undefined;
    let lastTap = 0;
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        drag = undefined;
        pinch = { dist: spread(), fov: this.camera.fov };
        return;
      }
      if (e.pointerType === 'touch') {
        const now = performance.now();
        if (now - lastTap < 300) this.fov = DEFAULT_FOV;
        lastTap = now;
      }
      drag = { x: e.clientX, y: e.clientY };
      el.style.cursor = 'grabbing';
    });
    el.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) {
        this.fov = pinch.fov * (pinch.dist / Math.max(1, spread()));
        return;
      }
      if (!drag) return;
      const k = ((this.camera.fov * Math.PI) / 180 / el.clientHeight) * 1.0;
      this.yaw += (e.clientX - drag.x) * k;
      this.pitch += (e.clientY - drag.y) * k;
      drag = { x: e.clientX, y: e.clientY };
      this.applyRotation();
      this.onUserTurn?.();
    });
    const end = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = undefined;
      // lifting one finger of a pinch continues as a drag with the other one
      const rest = [...pointers.values()][0];
      drag = rest ? { ...rest } : undefined;
      el.style.cursor = 'grab';
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camera.fov = Math.max(25, Math.min(110, this.camera.fov * (e.deltaY > 0 ? 1.08 : 1 / 1.08)));
        this.camera.updateProjectionMatrix();
        this.applyRotation();
      },
      { passive: false },
    );
    // Shift + arrows turn the camera; plain arrows move the viewpoint on the grid (T68, main.ts)
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (!e.shiftKey) return;
      const step = 0.08;
      if (e.key === 'ArrowLeft') this.yaw += step;
      else if (e.key === 'ArrowRight') this.yaw -= step;
      else if (e.key === 'ArrowUp') this.pitch += step;
      else if (e.key === 'ArrowDown') this.pitch -= step;
      else return;
      this.applyRotation();
    });
  }

  private clear(): void {
    for (const l of this.layers) l.dispose();
    for (const d of this.skyParts) d.dispose();
    this.skyMat = undefined;
    this.scene.environment = null;
    this.layers = [];
    this.skyParts = [];
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
  }

  /** Arguments of the last `show()`: the export rebuilds the scene at the export quality from them (T65). */
  private shown?: { world: World; viewpoint: Viewpoint; assets: AssetProvider; opts: ViewOptions };

  /** Look of the 3D scene (tone mapping, exposure, lights; `scene/look.ts`); takes effect on the next `show()`. */
  look: LookParams = lookFor(DEFAULT_LOOK.toneMapping);

  private lookFor3d(opts: ViewOptions): LookParams {
    return opts.look === '3d' ? this.look : M3_LOOK;
  }

  /** Builds the scene around `viewpoint` (a hero or any position) in the look given by `opts.look`. */
  async show(world: World, viewpoint: Viewpoint, assets: AssetProvider, opts: ViewOptions): Promise<void> {
    const t0 = performance.now();
    // build into a fresh group first, so a slower earlier call cannot mix its objects into this one
    const heightfield = RELIEF[opts.look] && !opts.interior ? buildHeightfield(world, groundRect(viewpoint, opts.radius), viewpoint) : undefined;
    const ctx: LayerContext = {
      world,
      viewpoint,
      assets,
      opts,
      cx: viewpoint.x + 0.5,
      cz: viewpoint.y + 0.5,
      anisotropy: this.renderer.capabilities.getMaxAnisotropy(),
      heightfield,
      heightAt: heightfield ? (x, z) => heightfield.heightAt(x, z) : () => 0,
      rig: rigFor(this.lookFor3d(opts), viewpoint.z === 1),
      sun: this.lookFor3d(opts).sun,
      shadowMapSize: this.lookFor3d(opts).shadowMapSize,
      scatter: this.lookFor3d(opts).scatter,
      highDetail: this.lookFor3d(opts).highDetail,
      caveLights: this.lookFor3d(opts).caveLights,
    };
    this.shown = { world, viewpoint, assets, opts };
    const ratio = Math.min(window.devicePixelRatio, this.lookFor3d(opts).pixelRatio);
    if (this.renderer.getPixelRatio() !== ratio) {
      this.renderer.setPixelRatio(ratio);
      this.resize();
    }
    const token = ++this.showToken;
    const built: BuiltLayer[] = [];
    const layerMs: Record<string, number> = { heightfield: Math.round(performance.now() - t0) };
    for (const layer of opts.interior ? [lightsLayer, interiorLayer] : LOOKS[opts.look]) {
      const tl = performance.now();
      built.push(await layer(ctx));
      layerMs[layer.name || '?'] = Math.round(performance.now() - tl);
    }
    this.lastLayerMs = layerMs;
    let tm = performance.now();
    const mark = (k: string) => {
      layerMs[k] = Math.round(performance.now() - tm);
      tm = performance.now();
    };
    if (token !== this.showToken) {
      for (const l of built) l.dispose(); // a newer show() started meanwhile
      return;
    }

    this.clear();
    // inside a town (M8) the haze starts further: the horizon around the walls stays readable
    const R = Math.round(opts.radius * (opts.interior ? 1.8 : 1));
    // eye above the ground (relief in the 3D look)
    this.camera.position.set(ctx.cx, ctx.heightAt(ctx.cx, ctx.cz) + opts.eyeHeight, ctx.cz);

    // --- sky & fog
    // tone mapping only in the 3D look; the classic look keeps the game's sprite colours (T47)
    const look = this.lookFor3d(opts);
    this.renderer.toneMapping = TONE_MAPPINGS[look.toneMapping];
    this.renderer.toneMappingExposure = look.exposure;
    mark('clear');
    await this.setupPost(opts.look === '3d' ? look.bloom : 0);
    mark('post');
    const horizon = new THREE.Color(ctx.rig.horizon);
    const zenith = new THREE.Color(ctx.rig.zenith);
    this.scene.background = horizon;
    // 3D surface: two-stage aerial perspective, the horizon ring shows through haze (T54); classic look and caves: plain fog
    // caves: denser warm haze under the ceiling (T56)
    this.scene.fog =
      opts.look === '3d' && viewpoint.z === 0
        ? atmosphereFog(horizon, R * 0.45, R)
        : opts.look === '3d'
          ? new THREE.Fog(horizon, R * 0.2, R * 0.75)
          : new THREE.Fog(horizon, R * 0.45, R * 0.97);
    // sun disc, glow and clouds come with the lighting from the sky (T48); M3 and underground keep the plain gradient
    const physical = ctx.rig.env > 0 && ctx.rig.sun > 0;
    const sky = this.sky(
      {
        horizon,
        zenith,
        sunDir: physical ? new THREE.Vector3(...sunDirection(look.sun)) : null,
        sunColor: sunColorAt(ctx.rig, look.sun),
        clouds: physical ? ctx.rig.clouds : 0,
      },
      ctx.cx,
      ctx.cz,
    );
    this.root.add(sky);
    if (ctx.rig.env > 0) {
      // the sky as an environment map: PBR materials get ambient light and reflections from it (computed once per scene)
      const envScene = new THREE.Scene();
      envScene.add(new THREE.Mesh(sky.geometry, sky.material));
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = pmrem.fromScene(envScene, 0, 1, 1500, { size: this.lookFor3d(opts).envSize || 128 });
      pmrem.dispose();
      this.skyParts.push(env);
      this.scene.environment = env.texture;
      this.scene.environmentIntensity = ctx.rig.env;
    }

    mark('sky+env');
    this.layers = built;
    for (const l of built) this.root.add(l.object);
    this.renderer.shadowMap.needsUpdate = true; // drawn by the first render below, then kept
    this.applyRotation();
    // compile every shader and upload every texture and buffer now, also those behind the viewer — otherwise the first
    // turn stalls on them (T43 measured a 1.6 s hitch): compile, then draw once in each of four directions
    const programs = this.renderer.info.programs?.length ?? 0;
    this.renderer.compile(this.scene, this.camera);
    mark('compile');
    // a grid step (T68) usually needs no new shader: then one draw is enough and the step stays short
    const newShaders = (this.renderer.info.programs?.length ?? 0) !== programs || !this.warmedUp;
    if (newShaders) {
      const yaw = this.yaw;
      for (let i = 1; i <= 4; i++) {
        this.camera.rotation.set(0, yaw + (i * Math.PI) / 2, 0, 'YXZ');
        this.draw(); // also warms up the post-processing shaders
      }
      this.warmedUp = true;
    }
    this.applyRotation();
    this.draw();
    // wait for the GPU to finish (a 1-pixel read blocks until it is done), so it counts as build time
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    mark('draw');
    this.lastBuildMs = performance.now() - t0;
    this.lastBench = undefined; // belonged to the previous scene
  }

  private sky(params: SkyParams, cx: number, cz: number): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const geo = new THREE.SphereGeometry(1000, 48, 24);
    const mat = skyMaterial(params);
    this.skyMat = mat;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, 0, cz);
    this.skyParts.push(geo, mat);
    return m;
  }

  /**
   * Renders a full equirectangular 360°×180° image (2:1) centred on the current heading (T44, `equirect.ts`):
   * six multisampled cube faces from the eye, painted into the image one by one. Everything is drawn in one go,
   * so animated water stands still in the picture. From the console: `await hwv.view.exportEquirect(4096)`.
   */
  async exportEquirect(width = 4096, format: 'png' | 'jpeg' = 'png'): Promise<Blob> {
    const W = Math.round(width / 2) * 2;
    const maxSize = this.renderer.capabilities.maxTextureSize;
    if (W > maxSize) throw new Error(`Grafická karta zvládne nejvýš ${maxSize} px na šířku (export ${W} px nejde, zkus menší).`);
    // the export always uses the highest preset (T65): a lower live quality is rebuilt for it and restored afterwards
    const shown = this.shown;
    if (shown && shown.opts.look === '3d' && this.look.quality !== EXPORT_QUALITY) {
      const live = this.look;
      this.look = withQuality(live, EXPORT_QUALITY);
      try {
        await this.show(shown.world, shown.viewpoint, shown.assets, shown.opts);
        return await this.exportFaces(W, format);
      } finally {
        this.look = live;
        await this.show(shown.world, shown.viewpoint, shown.assets, shown.opts);
      }
    }
    return this.exportFaces(W, format);
  }

  private async exportFaces(W: number, format: 'png' | 'jpeg' = 'png'): Promise<Blob> {
    const H = W / 2;
    const N = faceSize(W);
    const renderer = this.renderer;
    // with bloom each face gets a guard band, the bloom runs over all of it and only the inner 90° is used (T59)
    const g = this.bloom > 0 ? bloomGuard(N) : 0;
    const M = N + 2 * g;
    const margin = g + 1;
    const faceRT = new THREE.WebGLRenderTarget(M, M, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false });
    const rt = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: false });
    const faceCam = new THREE.PerspectiveCamera(faceFov(M, margin), 1, this.camera.near, this.camera.far);
    faceCam.position.copy(this.camera.position);
    const mat = equirectFaceMaterial(renderer.toneMapping, renderer.toneMappingExposure);
    mat.uniforms.face.value = faceRT.texture;
    mat.uniforms.scale.value = (M - 2 * margin) / M;
    const bloom = this.bloom > 0 ? (this.postModule ??= await import('./post.ts')).exportBloom(M, this.bloom) : undefined;
    mat.uniforms.yaw.value = this.yaw;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const autoClear = renderer.autoClear;
    try {
      renderer.setRenderTarget(rt);
      renderer.clear();
      for (let i = 0; i < CUBE_FACES.length; i++) {
        const { forward, up } = CUBE_FACES[i];
        faceCam.up.copy(up);
        faceCam.lookAt(faceCam.position.clone().add(forward));
        faceCam.updateMatrixWorld();
        renderer.autoClear = true;
        renderer.setRenderTarget(faceRT);
        renderer.render(this.scene, faceCam);
        bloom?.apply(renderer, faceRT);
        mat.uniforms.faceIndex.value = i;
        mat.uniforms.forward.value.copy(forward);
        mat.uniforms.right.value.crossVectors(forward, up);
        mat.uniforms.up.value.copy(up);
        renderer.autoClear = false;
        renderer.setRenderTarget(rt);
        renderer.render(quadScene, quadCam);
      }
      let pixels: Uint8Array;
      try {
        pixels = new Uint8Array(W * H * 4);
      } catch {
        throw new Error(`Na obrázek ${W} × ${H} px nestačí paměť prohlížeče, zkus menší export.`);
      }
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, pixels);
      const gl = renderer.getContext();
      if (gl.getError() === gl.OUT_OF_MEMORY) throw new Error(`Grafické kartě došla paměť na export ${W} px, zkus menší.`);
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const ctx = out.getContext('2d')!;
      const img = ctx.createImageData(W, H);
      const row = W * 4;
      for (let y = 0; y < H; y++) img.data.set(pixels.subarray((H - 1 - y) * row, (H - y) * row), y * row);
      ctx.putImageData(img, 0, 0);
      return await new Promise((resolve, reject) =>
        out.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), `image/${format}`, 0.92),
      );
    } finally {
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(null);
      faceRT.dispose();
      bloom?.dispose();
      rt.dispose();
      mat.dispose();
      quad.geometry.dispose();
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.gpuTimer?.dispose();
    this.clear();
    this.renderer.dispose();
  }
}
