import * as THREE from 'three';
import { AssetProvider, TILE_PX, fallbackColors, makeCanvas, type Sprite } from './assets.ts';
import { PLAYER_COLORS, tileAt, type Hero, type MapObject, type World } from '../model/world.ts';
import { OBJ } from '../formats/h3m.ts';

/**
 * First-person 360° view from a hero's tile.
 *
 * World space: 1 map tile = 1 unit, +X = east (map x), +Z = south (map y), +Y = up.
 * The ground is one plane textured with a canvas onto which the visible map area is painted
 * exactly like the game paints it (terrain, rivers, roads, flat objects). Everything else is an
 * upright billboard facing the viewer. The camera never moves, only rotates.
 */

export interface ViewOptions {
  /** Eye height in tiles. */
  eyeHeight: number;
  /** How many tiles around the hero are built (and where the fog is complete). */
  radius: number;
  pixelated: boolean;
}

export const DEFAULT_VIEW: ViewOptions = { eyeHeight: 0.6, radius: 24, pixelated: true };

/** Objects lying flat on the ground (painted into the ground texture instead of billboards). */
const FLAT_CLASSES = new Set([
  21, // cursed ground
  46, // magic plains
  177, // lake
  222, 223, 224, 225, 226, 227, 228, 229, 230, 231, // HotA/SoD special terrains, clover field, evil fog...
  OBJ.GRAIL,
  OBJ.EVENT,
]);
/** Invisible helpers. */
const HIDDEN_CLASSES = new Set([OBJ.EVENT, OBJ.GRAIL, OBJ.HERO_PLACEHOLDER, 26, 36]);

export class PanoramaView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private scene = new THREE.Scene();
  private root = new THREE.Group();
  private yaw = 0; // radians, 0 = looking north (-Z)
  private pitch = 0;
  private disposables: { dispose(): void }[] = [];
  private raf = 0;
  onViewChange?: (yawDeg: number, pitchDeg: number, fov: number) => void;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 2000);
    this.scene.add(this.root);
    this.installControls();
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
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
    el.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.style.cursor = 'grabbing';
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = ((this.camera.fov * Math.PI) / 180 / el.clientHeight) * 1.0;
      this.yaw += (e.clientX - drag.x) * k;
      this.pitch += (e.clientY - drag.y) * k;
      drag = { x: e.clientX, y: e.clientY };
      this.applyRotation();
    });
    const end = () => {
      drag = undefined;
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
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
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
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
  }

  private texture(canvas: Sprite, pixelated: boolean): THREE.Texture {
    const tex = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = pixelated ? THREE.NearestFilter : THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.disposables.push(tex);
    return tex;
  }

  /** Builds the scene around `hero` (a hero or any position). */
  async show(world: World, hero: Pick<Hero, 'x' | 'y' | 'z'>, assets: AssetProvider, opts: ViewOptions): Promise<void> {
    this.clear();
    const R = Math.round(opts.radius);
    const cx = hero.x + 0.5;
    const cz = hero.y + 0.5;
    const underground = hero.z === 1;
    this.camera.position.set(cx, opts.eyeHeight, cz);

    // --- sky & fog
    const horizon = underground ? new THREE.Color('#1a140e') : new THREE.Color('#b9cde0');
    const zenith = underground ? new THREE.Color('#050403') : new THREE.Color('#3d6fb0');
    this.scene.background = horizon;
    this.scene.fog = new THREE.Fog(horizon, R * 0.45, R * 0.97);
    this.root.add(this.sky(horizon, zenith, cx, cz));

    // --- ground
    const ground = await this.paintGround(world, hero, R, assets);
    const size = 2 * R + 1;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: this.texture(ground, opts.pixelated) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(hero.x + 0.5, 0, hero.y + 0.5);
    this.root.add(mesh);
    this.disposables.push(geo, mat);

    // --- objects as billboards
    const objs = world.objects.filter(
      (o) =>
        o.z === hero.z &&
        !FLAT_CLASSES.has(o.template.objClass) &&
        !HIDDEN_CLASSES.has(o.template.objClass) &&
        Math.abs(o.x - hero.x) <= R + 4 &&
        Math.abs(o.y - hero.y) <= R + 4,
    );
    await Promise.all(objs.map((o) => this.addObject(o, assets, opts, cx, cz)));

    // --- other heroes
    for (const h of world.heroes) {
      if (h.z !== hero.z || (h.x === hero.x && h.y === hero.y)) continue;
      if (Math.abs(h.x - hero.x) > R || Math.abs(h.y - hero.y) > R) continue;
      await this.addHero(h, assets, opts, cx, cz);
    }
    this.applyRotation();
  }

  private sky(horizon: THREE.Color, zenith: THREE.Color, cx: number, cz: number): THREE.Mesh {
    const geo = new THREE.SphereGeometry(1000, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { horizon: { value: horizon }, zenith: { value: zenith } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; varying vec3 vDir;
        void main(){ float t = clamp(vDir.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, zenith, pow(t, 0.7)), 1.0);
        #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, 0, cz);
    this.disposables.push(geo, mat);
    return m;
  }

  /** Paints terrain, rivers, roads and flat objects of the area around the hero into a canvas. */
  private async paintGround(world: World, hero: Pick<Hero, 'x' | 'y' | 'z'>, R: number, assets: AssetProvider): Promise<Sprite> {
    const size = 2 * R + 1;
    const canvas = makeCanvas(size * TILE_PX, size * TILE_PX);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const colors = fallbackColors();
    const x0 = hero.x - R;
    const y0 = hero.y - R;

    const drawFlipped = (img: Sprite, px: number, py: number, flipH: boolean, flipV: boolean) => {
      ctx.save();
      ctx.translate(px + (flipH ? TILE_PX : 0), py + (flipV ? TILE_PX : 0));
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img as CanvasImageSource, 0, 0);
      ctx.restore();
    };

    // terrain layer, then rivers, then roads (roads are offset half a tile down in HoMM3)
    for (let layer = 0; layer < 3; layer++) {
      for (let ty = 0; ty < size; ty++) {
        for (let tx = 0; tx < size; tx++) {
          const t = tileAt(world, x0 + tx, y0 + ty, hero.z);
          if (!t) continue;
          const px = tx * TILE_PX;
          const py = ty * TILE_PX;
          if (layer === 0) {
            const img = await assets.terrain(t.terrain, t.terrainFrame);
            if (img) drawFlipped(img, px, py, !!(t.mirror & 1), !!(t.mirror & 2));
            else {
              ctx.fillStyle = colors.terrain[t.terrain] ?? '#f0f';
              ctx.fillRect(px, py, TILE_PX, TILE_PX);
              // a bit of texture so distance is readable
              ctx.fillStyle = 'rgba(0,0,0,0.08)';
              const n = ((x0 + tx) * 73856093) ^ ((y0 + ty) * 19349663);
              ctx.fillRect(px + (n & 15), py + ((n >> 4) & 15), 6 + ((n >> 8) & 7), 4);
            }
          } else if (layer === 1 && t.river) {
            const img = await assets.river(t.river, t.riverFrame);
            if (img) drawFlipped(img, px, py, !!(t.mirror & 4), !!(t.mirror & 8));
            else {
              ctx.fillStyle = colors.river[t.river];
              ctx.fillRect(px + 10, py + 10, 12, 12);
            }
          } else if (layer === 2 && t.road) {
            const img = await assets.road(t.road, t.roadFrame);
            if (img) drawFlipped(img, px, py + TILE_PX / 2, !!(t.mirror & 16), !!(t.mirror & 32));
            else {
              ctx.fillStyle = colors.road[t.road];
              ctx.fillRect(px + 8, py + 8, 16, 16);
            }
          }
        }
      }
    }

    // flat objects (lakes, magic plains...)
    for (const o of world.objects) {
      if (o.z !== hero.z || !FLAT_CLASSES.has(o.template.objClass) || HIDDEN_CLASSES.has(o.template.objClass)) continue;
      if (Math.abs(o.x - hero.x) > R + 8 || Math.abs(o.y - hero.y) > R + 6) continue;
      const img = await assets.object(o.template, true);
      const w = (img as HTMLCanvasElement).width;
      const h = (img as HTMLCanvasElement).height;
      ctx.drawImage(img as CanvasImageSource, (o.x + 1 - x0) * TILE_PX - w, (o.y + 1 - y0) * TILE_PX - h);
    }
    return canvas;
  }

  private billboard(img: Sprite, opts: ViewOptions, baseX: number, baseZ: number, cx: number, cz: number): THREE.Mesh {
    const w = (img as HTMLCanvasElement).width / TILE_PX;
    const h = (img as HTMLCanvasElement).height / TILE_PX;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture(img, opts.pixelated),
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(baseX, 0, baseZ);
    mesh.lookAt(cx, 0, cz); // cylindrical billboard towards the (fixed) viewer
    this.disposables.push(geo, mat);
    return mesh;
  }

  private async addObject(o: MapObject, assets: AssetProvider, opts: ViewOptions, cx: number, cz: number): Promise<void> {
    const img = await assets.object(o.template);
    const wTiles = (img as HTMLCanvasElement).width / TILE_PX;
    // sprite spans columns x-w+1..x, its foot is roughly in the bottom row
    const baseX = o.x + 1 - wTiles / 2;
    const baseZ = o.y + 0.75;
    const dist = Math.hypot(baseX - cx, baseZ - cz);
    if (dist < 0.6) return; // the viewer stands inside it (e.g. a town gate)
    this.root.add(this.billboard(img, opts, baseX, baseZ, cx, cz));
  }

  private async addHero(h: Hero, assets: AssetProvider, opts: ViewOptions, cx: number, cz: number): Promise<void> {
    let img = await assets.heroSprite();
    if (!img) {
      img = makeCanvas(TILE_PX * 2, TILE_PX * 2);
      const ctx = img.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(30, 18, 4, 46);
      ctx.fillStyle = PLAYER_COLORS[h.owner] ?? '#ccc';
      ctx.fillRect(34, 18, 20, 14);
      ctx.fillStyle = '#d8b080';
      ctx.beginPath();
      ctx.arc(24, 30, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(18, 38, 12, 22);
    }
    this.root.add(this.billboard(img, opts, h.x + 0.5, h.y + 0.6, cx, cz));
  }

  /** Renders a full equirectangular 360°×180° image (2:1) centred on the current heading. */
  async exportEquirect(width = 4096): Promise<Blob> {
    const faceSize = Math.min(2048, Math.max(256, Math.round(width / 4)));
    // cube holds linear colours (half float to avoid banding); we encode to sRGB ourselves below
    const cubeRT = new THREE.WebGLCubeRenderTarget(faceSize, { generateMipmaps: false, type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(0.05, 2000, cubeRT);
    cubeCam.position.copy(this.camera.position);
    this.scene.add(cubeCam);
    cubeCam.update(this.renderer, this.scene);
    this.scene.remove(cubeCam);

    const W = width;
    const H = width / 2;
    const rt = new THREE.WebGLRenderTarget(W, H);
    const mat = new THREE.ShaderMaterial({
      uniforms: { cube: { value: cubeRT.texture }, yaw: { value: this.yaw } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform samplerCube cube; uniform float yaw; varying vec2 vUv;
        void main(){
          float lon = (vUv.x - 0.5) * 6.28318530718 - yaw;
          float lat = (vUv.y - 0.5) * 3.14159265359;
          vec3 dir = vec3(cos(lat) * sin(lon), sin(lat), -cos(lat) * cos(lon));
          vec3 c = textureCube(cube, dir).rgb;
          vec3 srgb = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
          gl_FragColor = vec4(srgb, 1.0);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    const s = new THREE.Scene();
    s.add(quad);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.renderer.setRenderTarget(rt);
    this.renderer.render(s, cam);
    const pixels = new Uint8Array(W * H * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, W, H, pixels);
    this.renderer.setRenderTarget(null);

    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    const row = W * 4;
    for (let y = 0; y < H; y++) img.data.set(pixels.subarray((H - 1 - y) * row, (H - y) * row), y * row);
    ctx.putImageData(img, 0, 0);

    cubeRT.dispose();
    rt.dispose();
    mat.dispose();
    quad.geometry.dispose();
    return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.clear();
    this.renderer.dispose();
  }
}
