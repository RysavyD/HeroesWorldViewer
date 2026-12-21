import { describe, expect, it, vi } from 'vitest';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { creatureKey, GlbLibrary, glbCandidates, heroGlbCandidates, heroKey, isFigureKey, modelsBase, normalizeScene, recolourHue, type GlbModel } from '../src/render/models/glb.ts';

function bounds(m: GlbModel): Box3 {
  const b = new Box3();
  for (const p of m.parts) {
    p.geometry.computeBoundingBox();
    b.union(p.geometry.boundingBox!);
  }
  return b;
}

function boxScene(size: [number, number, number], name = 'body'): Object3D {
  const root = new Group();
  const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ name }));
  mesh.position.set(5, 3, -2);
  root.add(mesh);
  root.scale.setScalar(2);
  return root;
}

describe('GLB normalisation (T41)', () => {
  it('stands on y = 0, centred, scaled to the target height', () => {
    const m = normalizeScene(boxScene([0.5, 2, 0.5]), 'creature.0', { file: 'x.glb', height: 1.2 });
    const b = bounds(m);
    expect(b.min.y).toBeCloseTo(0);
    expect(b.max.y).toBeCloseTo(1.2);
    const c = b.getCenter(new Vector3());
    expect(c.x).toBeCloseTo(0);
    expect(c.z).toBeCloseTo(0);
    expect(m.triangles).toBe(12);
  });

  it('shrinks to fit the footprint and turns by yaw', () => {
    const wide = bounds(normalizeScene(boxScene([4, 1, 1]), 'k', { file: 'x', height: 1.2 }));
    expect(wide.max.x - wide.min.x).toBeCloseTo(1);
    // long along z; a quarter turn makes it long along x
    const turned = bounds(normalizeScene(boxScene([0.2, 0.5, 1]), 'k', { file: 'x', height: 0.4, yaw: Math.PI / 2 }));
    expect(turned.max.x - turned.min.x).toBeGreaterThan(turned.max.z - turned.min.z);
  });

  it('marks owner-coloured materials by name', () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'Owner_Cloak' })));
    root.add(new Mesh(new BoxGeometry().translate(0, 1, 0), new MeshStandardMaterial({ name: 'horse' })));
    const m = normalizeScene(root, 'hero.might', { file: 'h.glb' }, { w: 1, h: 1 }, 1.5);
    expect(m.parts.map((p) => p.owner)).toEqual([true, false]);
    const custom = normalizeScene(root, 'hero.might', { file: 'h.glb', ownerMaterial: 'horse' });
    expect(custom.parts.map((p) => p.owner)).toEqual([false, true]);
  });

  it('keys: heroes by class parity, monsters by creature id', () => {
    expect(heroKey(0)).toBe('hero.might');
    expect(heroKey(5)).toBe('hero.magic');
    expect(heroKey(undefined)).toBe('hero.might');
    expect(creatureKey(26)).toBe('creature.26');
    expect(modelsBase('?models=/local/models/')).toBe('/local/models/');
    expect(modelsBase('')).toBe('/models/');
  });
});

describe('GlbLibrary', () => {
  it('without a manifest everything stays procedural', async () => {
    const lib = new GlbLibrary('/models', vi.fn(), () => Promise.reject(new Error('404')));
    expect(await lib.get('hero.might')).toBeUndefined();
    expect(await lib.has('hero.might')).toBe(false);
  });

  it('loads a listed model once and normalises it; a broken file falls back', async () => {
    const scene = vi.fn(async (url: string) => {
      if (url.endsWith('broken.glb')) throw new Error('bad file');
      return boxScene([1, 2, 1]);
    });
    const json = vi.fn(async () => ({ 'hero.might': { file: 'knight.glb', license: 'CC BY 4.0' }, 'creature.26': { file: 'broken.glb' } }));
    const lib = new GlbLibrary('/models/', scene, json);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = await lib.get('hero.might');
    const b = await lib.get('hero.might');
    expect(a).toBe(b);
    expect(scene).toHaveBeenCalledWith('/models/knight.glb');
    expect(scene).toHaveBeenCalledTimes(1);
    expect(bounds(a!).max.y).toBeCloseTo(1.5); // hero default height
    expect(await lib.get('creature.26')).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(json).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('a real glTF parses with GLTFLoader and normalises', async () => {
    // Node has no ProgressEvent (FileLoader reports progress of the embedded buffer)
    const g = globalThis as { ProgressEvent?: unknown };
    g.ProgressEvent ??= class extends Event {
      constructor(type: string, init: object = {}) {
        super(type);
        Object.assign(this, init);
      }
    };
    // one triangle, positions embedded as base64 (synthetic, no game data)
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
    const b64 = Buffer.from(pos.buffer).toString('base64');
    const gltf = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
      materials: [{ name: 'owner-banner' }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 0] }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${b64}` }],
    };
    const result = await new Promise<{ scene: Object3D }>((resolve, reject) => new GLTFLoader().parse(JSON.stringify(gltf), '', resolve, reject));
    const m = normalizeScene(result.scene, 'creature.0', { file: 'x.gltf', height: 1 });
    expect(m.parts).toHaveLength(1);
    expect(m.parts[0].owner).toBe(true);
    expect(bounds(m).max.y).toBeCloseTo(1);
  });
});

describe('manifest keys for HoMM2 (T100)', () => {
  const obj = (defName: string, objClass: number, objSubclass: number, town?: object) =>
    ({ x: 5, y: 5, z: 0, template: { defName, objClass, objSubclass, printPriority: 0 }, ...(town ? { town } : {}) }) as unknown as Parameters<typeof glbCandidates>[0];

  it('a HoMM2 monster tries its own id first, then the HoMM3 look-alike', () => {
    expect(glbCandidates(obj('h2:MONS32:12', 54, 88), true)).toEqual(['h2.creature.13', 'h2.object.54:88', 'h2.object.54', 'creature.88']);
  });

  it('a HoMM2 town by race, objects by class and subtype; HoMM3 worlds only get the shared keys', () => {
    expect(glbCandidates(obj('h2town', 98, 6, { h2Race: 1 }), true)).toEqual(['h2.town.1', 'h2.object.98:6', 'h2.object.98', 'object.98:6', 'object.98']);
    expect(glbCandidates(obj('h2:X_LOC2:4', 308, 3), true)[0]).toBe('h2.object.308:3');
    expect(glbCandidates(obj('AVXmn1b0', 57, 0), false)).toEqual(['object.57:0', 'object.57']);
    expect(glbCandidates(obj('AVWmon1', 54, 26), false)).toEqual(['creature.26']);
  });

  it('a HoMM2 hero by race, then might / magic', () => {
    expect(heroGlbCandidates({ h2Race: 3 } as never, 11)).toEqual(['h2.hero.3', 'hero.magic']);
    expect(heroGlbCandidates({} as never, 0)).toEqual(['hero.might']);
    expect(isFigureKey('h2.hero.3') && isFigureKey('creature.5') && !isFigureKey('h2.town.1')).toBe(true);
  });

  it('the library picks the first listed key and sizes objects to their footprint', async () => {
    const json = async () => ({ 'creature.88': { file: 'wolf.glb' }, 'h2.object.304': { file: 'graveyard.glb' } });
    const lib = new GlbLibrary('/m/', async () => boxScene([4, 1, 2]), json);
    expect(await lib.first(['h2.creature.13', 'h2.object.54:88', 'creature.88'])).toBe('creature.88');
    expect(await lib.first(['h2.town.0'])).toBeUndefined();
    const m = await lib.get('h2.object.304', { w: 3, h: 2 }, 1.1);
    const b = bounds(m!);
    expect(b.max.x - b.min.x).toBeLessThanOrEqual(3 + 1e-6);
    expect(b.max.y).toBeLessThanOrEqual(1.1 + 1e-6);
  });
});

describe('owner colour by hue (T41, baked AI textures)', () => {
  const px = (...rgb: number[][]) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));

  it('repaints the blue cloth in the owner colour and keeps gold, grey and dark texels', () => {
    const data = px([40, 70, 180], [200, 160, 40], [128, 128, 128], [10, 10, 10]);
    expect(recolourHue(data, 225, 25, '#e02020')).toBe(1);
    const [r, g, b] = data;
    expect(r).toBeGreaterThan(120);
    expect(r).toBeGreaterThan(g * 3);
    expect(r).toBeGreaterThan(b * 3);
    expect([...data.slice(4)]).toEqual([200, 160, 40, 255, 128, 128, 128, 255, 10, 10, 10, 255]);
  });

  it('keeps the shading: darker cloth stays darker', () => {
    const data = px([40, 70, 180], [20, 35, 90]);
    recolourHue(data, 225, 25, '#30a030');
    expect(data[1]).toBeGreaterThan(data[5]);
    expect(data[1]).toBeGreaterThan(data[0] * 2);
  });

  it('marks every part as owner-coloured when the entry has ownerHue', () => {
    const m = normalizeScene(boxScene([1, 1, 1], 'Material_0'), 'hero.might', { file: 'x', ownerHue: 220 });
    expect(m.parts.every((p) => p.owner)).toBe(true);
  });
});

describe('quantized GLB attributes', () => {
  it('dequantize keeps values beyond ±1 after baking the node scale', async () => {
    const { BufferGeometry, BufferAttribute, Matrix4 } = await import('three');
    const { dequantize } = await import('../src/render/models/glb.ts');
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Int16Array([32767, 0, -32767]), 3, true));
    dequantize(g).applyMatrix4(new Matrix4().makeScale(3, 3, 3));
    const p = g.getAttribute('position');
    expect(p.getX(0)).toBeCloseTo(3, 3);
    expect(p.getZ(0)).toBeCloseTo(-3, 3);
  });
});

describe('GLB sink', () => {
  it('sinks the given part of the height below y = 0', async () => {
    const { BoxGeometry, Mesh, MeshStandardMaterial, Group } = await import('three');
    const { normalizeScene } = await import('../src/render/models/glb.ts');
    const root = new Group().add(new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial()));
    const m = normalizeScene(root, 'x', { file: 'x', height: 2, sink: 0.25 }, { w: 5, h: 5 });
    const b = m.parts[0].geometry.boundingBox!;
    expect(b.min.y).toBeCloseTo(-0.5, 5);
    expect(b.max.y).toBeCloseTo(1.5, 5);
  });
});
