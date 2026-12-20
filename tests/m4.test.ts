import { describe, expect, it } from 'vitest';
import { shadowHalfExtent } from '../src/render/scene/layers3d.ts';
import { DEFAULT_LOOK, M3_LOOK, lookFromParams } from '../src/render/scene/look.ts';

describe('shadows (T49)', () => {
  it('one shadow map covers everything built plus the shadow of the tallest objects', () => {
    const half = shadowHalfExtent(24, 40);
    expect(half).toBeGreaterThanOrEqual(24 + 4 + 6 / Math.tan((40 * Math.PI) / 180) - 0.5);
    // a low sun lengthens shadows, capped so the map keeps its resolution
    expect(shadowHalfExtent(24, 10)).toBeGreaterThan(half);
    expect(shadowHalfExtent(24, 1)).toBeLessThanOrEqual(24 + 4 + 20);
  });

  it('4 096 px by default, none in the M3 look; ?shadows= picks a size', () => {
    expect(DEFAULT_LOOK.shadowMapSize).toBe(4096);
    expect(M3_LOOK.shadowMapSize).toBe(0);
    expect(lookFromParams(new URLSearchParams('shadows=2048')).shadowMapSize).toBe(2048);
    expect(lookFromParams(new URLSearchParams('shadows=0')).shadowMapSize).toBe(0);
    expect(lookFromParams(new URLSearchParams('shadows=1234')).shadowMapSize).toBe(4096);
  });
});

import * as THREE from 'three';
import { Terrain, blockMasks, type MapObject, type Tile, type World } from '../src/model/world.ts';
import { bakeModelOcclusion, injectOcclusion, modelOcclusion } from '../src/render/models/ao.ts';
import { ModelCache } from '../src/render/models/cache.ts';
import { AVAILABLE_GENERATORS } from '../src/render/models/catalog.ts';
import { loadCategory } from '../src/render/models/registry.ts';
import { buildHeightfield } from '../src/render/terrain/heightmap.ts';
import { coverage, terrainOcclusion } from '../src/render/terrain/occlusion.ts';

function grassWorld(objects: MapObject[]): World {
  const tiles: Tile[] = [];
  for (let i = 0; i < 30 * 30; i++) tiles.push({ terrain: Terrain.Grass, terrainFrame: 0, river: 0, riverFrame: 0, road: 0, roadFrame: 0, mirror: 0 });
  return { source: 'demo', name: 't', size: 30, levels: 1, tiles: [tiles], objects, heroes: [], notes: [] };
}

describe('baked ambient occlusion (T50)', () => {
  it('model occlusion: dark at the ground and under crowns, open on top', () => {
    expect(modelOcclusion(0, 0, 2)).toBeCloseTo(1 - 0.5 * 0.85, 5); // ground contact, side-facing
    expect(modelOcclusion(2, 1, 2)).toBeCloseTo(0, 5); // top, up-facing
    expect(modelOcclusion(1.5, -1, 2)).toBeGreaterThan(modelOcclusion(1.5, 1, 2)); // crown bottom
  });

  it('every available generator gets an occlusion attribute in range (via ModelCache)', async () => {
    const cache = new ModelCache();
    for (const [id, category] of Object.entries(AVAILABLE_GENERATORS)) {
      const gen = (await loadCategory(category)).get(id)!;
      const model = cache.get(gen, gen.defaults, 0, { detail: 'low' });
      for (const p of model.parts) {
        const a = p.geometry.getAttribute('occlusion');
        expect(a, id).toBeDefined();
        expect(a.count).toBe(p.geometry.getAttribute('position').count);
        for (let i = 0; i < a.count; i++) {
          expect(a.getX(i)).toBeGreaterThanOrEqual(0);
          expect(a.getX(i)).toBeLessThanOrEqual(0.66);
        }
      }
    }
    cache.dispose();
  });

  it('baking keeps an existing attribute; the shader patch hooks into the standard chunks', () => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.setAttribute('occlusion', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(0.2), 1));
    bakeModelOcclusion({ parts: [{ geometry: g, material: 'stone' }] } as never);
    expect(g.getAttribute('occlusion').getX(0)).toBeCloseTo(0.2);
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    injectOcclusion(shader);
    expect(shader.vertexShader).toContain('attribute float occlusion');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectDiffuse *= hwvAo');
  });

  it('terrain: contact shadow under and around objects, open ground stays open', () => {
    const tree: MapObject = { x: 10, y: 10, z: 0, template: { defName: 't.def', ...blockMasks(2, 2), objClass: 135, objSubclass: 0, printPriority: 0 } };
    const w = grassWorld([tree]);
    const rect = { x0: 0, y0: 0, w: 30, h: 30, z: 0 };
    const cov = coverage(w, rect);
    expect(cov[10 * 30 + 10]).toBeGreaterThan(0.5);
    expect(cov[10 * 30 + 11]).toBeGreaterThan(0); // soft margin
    expect(cov[20 * 30 + 20]).toBe(0);
    const hf = buildHeightfield(w, rect, { x: 25, y: 25 });
    const occ = terrainOcclusion(w, rect, hf);
    const at = (x: number, y: number) => occ[Math.round(y / hf.step) * hf.n + Math.round(x / hf.step)];
    expect(at(10.5, 10.5)).toBeGreaterThan(at(20.5, 20.5) + 0.15);
    for (const v of occ) expect(v).toBeLessThanOrEqual(0.6);
  });
});

import { terrainMaterial } from '../src/render/terrain/material.ts';

describe('terrain material v2 (T51)', () => {
  it('every shader patch finds its three.js chunk (roughness, micro relief, albedo, glow, occlusion)', () => {
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const mat = terrainMaterial({ tiles: { texture: tex, x0: 0, y0: 0, w: 1, h: 1 }, mask: tex, rect: { x0: 0, y0: 0, w: 1, h: 1, z: 0 } });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as never as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    for (const s of ['hwvAlbedo(hwvWorld.xz', 'float roughnessFactor = hwvRough', 'hwvBump(', 'totalEmissiveRadiance += hwvGlow', 'hwvAo']) {
      expect(shader.fragmentShader, s).toContain(s);
    }
    expect(shader.vertexShader).toContain('hwvWorldNormal =');
    expect(shader.vertexShader).toContain('attribute float occlusion');
  });
});

import { BUMP, MATERIALS, createMaterial, isTranslucent } from '../src/render/models/materials.ts';
import { generateLeafCard } from '../src/render/models/textures.ts';
import { broadleaf, conifer, LEAF_CARDS } from '../src/render/models/trees.ts';
import { createRng, hashString } from '../src/render/models/rng.ts';
const makeRng = (s: string) => createRng(hashString(s));
import { TRIANGLE_BUDGET } from '../src/render/models/types.ts';

const compile = (m: THREE.Material) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as never as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
};
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('materials and models v2 (T52)', () => {
  it('textured materials get micro relief and roughness from the texture; gems stay smooth', () => {
    for (const key of Object.keys(BUMP)) expect(MATERIALS[key as keyof typeof MATERIALS], key).toBeDefined();
    const bark = compile(createMaterial('bark'));
    expect(bark.fragmentShader).toContain('hwvBump(-vViewPosition, normal, hwvLum');
    expect(bark.fragmentShader).toContain('float roughnessFactor = clamp(roughness * mix(');
    expect(bark.fragmentShader).toContain('float hwvLum = 0.5;');
    expect(bark.fragmentShader).toContain('hwvAo');
    expect(BUMP['gem-red']).toBeUndefined();
    expect(createMaterial('gem-red').customProgramCacheKey()).not.toBe(createMaterial('bark').customProgramCacheKey());
  });

  it('foliage lets the sun through; stone does not', () => {
    expect(isTranslucent('leaves')).toBe(true);
    expect(isTranslucent('leaf-card')).toBe(true);
    expect(isTranslucent('stone')).toBe(false);
    expect(compile(createMaterial('leaves')).fragmentShader).toContain('hwvTranslucency');
    expect(compile(createMaterial('stone')).fragmentShader).not.toContain('hwvTranslucency');
  });

  it('leaf card texture: leaves opaque, background transparent with the leaf colour (no dark mip fringes)', () => {
    const { size, data } = generateLeafCard(64);
    let opaque = 0, clear = 0;
    for (let i = 0; i < size * size; i++) {
      if (data[i * 4 + 3] === 255) opaque++;
      else if (data[i * 4 + 3] === 0) clear++;
      expect(data[i * 4 + 1]).toBeGreaterThan(100);
    }
    expect(opaque / (size * size)).toBeGreaterThan(0.2);
    expect(clear / (size * size)).toBeGreaterThan(0.2);
    const m = createMaterial('leaf-card');
    expect(m.alphaTest).toBe(0.5);
    expect(m.map).toBeTruthy();
    expect(m.side).toBe(THREE.DoubleSide);
  });

  it('broadleaf crowns carry UV-mapped leaf cards at high detail only, within the tree budget', () => {
    for (let seed = 0; seed < 6; seed++) {
      const hi = broadleaf.build(broadleaf.defaults, makeRng(`t52-${seed}`), { detail: 'high' });
      const cards = hi.parts.filter((p) => p.material.startsWith('leaf-card'));
      expect(cards).toHaveLength(1);
      expect(cards[0].geometry.getAttribute('uv')).toBeTruthy();
      expect(tris(cards[0].geometry)).toBeGreaterThan(LEAF_CARDS * 2 * 0.8);
      expect(hi.parts.reduce((a, p) => a + tris(p.geometry), 0)).toBeLessThanOrEqual(TRIANGLE_BUDGET.tree.high);
      const lo = broadleaf.build(broadleaf.defaults, makeRng(`t52-${seed}`), { detail: 'low' });
      expect(lo.parts.some((p) => p.material.startsWith('leaf-card'))).toBe(false);
    }
    const pine = conifer.build(conifer.defaults, makeRng('t52'), { detail: 'high' });
    expect(pine.parts.some((p) => p.material.startsWith('leaf-card'))).toBe(false);
  });
});

import { SCATTER_CLEAR, SCATTER_FAR, scatterFalloff, scatterPieces } from '../src/render/terrain/scatter.ts';
import { tuftGeometry } from '../src/render/scene/scatter3d.ts';
import { DEFAULT_LOOK as LOOK_T53 } from '../src/render/scene/look.ts';

describe('scattered ground detail (T53)', () => {
  const rect = { x0: 0, y0: 0, w: 30, h: 30, z: 0 };
  it('deterministic, dense near the viewer, nothing beyond the far edge or at the eye', () => {
    const w = grassWorld([]);
    const a = scatterPieces(w, rect, 15.5, 15.5);
    const b = scatterPieces(w, rect, 15.5, 15.5);
    expect(a.get('grass')!.length).toBeGreaterThan(1000);
    expect(a.get('grass')).toEqual(b.get('grass'));
    for (const p of a.get('grass')!) {
      const d = Math.hypot(p.x - 15.5, p.z - 15.5);
      expect(d).toBeGreaterThanOrEqual(SCATTER_CLEAR);
      expect(d).toBeLessThan(SCATTER_FAR + 2);
    }
    expect(scatterFalloff(3)).toBe(1);
    expect(scatterFalloff(14)).toBeLessThan(1);
    expect(scatterFalloff(SCATTER_FAR)).toBe(0);
  });

  it('no scatter on roads, rivers, water or under objects; density 0 = off', () => {
    const w = grassWorld([{ x: 12, y: 12, z: 0, template: { defName: 't.def', ...blockMasks(2, 2), objClass: 135, objSubclass: 0, printPriority: 0 } }]);
    const t = w.tiles[0];
    t[15 * 30 + 18].road = 1;
    t[15 * 30 + 19].river = 1;
    t[15 * 30 + 20].terrain = Terrain.Water;
    const pieces = [...scatterPieces(w, rect, 15.5, 15.5).values()].flat();
    const on = (x: number, y: number) => pieces.some((p) => Math.floor(p.x) === x && Math.floor(p.z) === y);
    expect(on(18, 15) || on(19, 15) || on(20, 15)).toBe(false);
    expect(on(11, 11) || on(12, 12) || on(12, 11) || on(11, 12)).toBe(false);
    expect(on(14, 15)).toBe(true);
    expect([...scatterPieces(w, rect, 15.5, 15.5, 0).values()].flat()).toHaveLength(0);
  });

  it('tufts: 3 triangles per blade, sway 0 at the root; on by default, off with ?grass=0', () => {
    const g = tuftGeometry({ blades: 5, height: [0.1, 0.2], width: 0.02, spread: 0.05, lean: 0.3 });
    expect(g.getAttribute('position').count).toBe(5 * 9);
    const sway = g.getAttribute('sway');
    const pos = g.getAttribute('position');
    for (let i = 0; i < sway.count; i++) if (pos.getY(i) === 0) expect(sway.getX(i)).toBe(0);
    expect(LOOK_T53.scatter).toBe(1);
    expect(M3_LOOK.scatter).toBe(0);
    expect(lookFromParams(new URLSearchParams('grass=0')).scatter).toBe(0);
  });
});

import { HORIZON_RADIUS, horizonRing, tileOrEdge } from '../src/render/terrain/horizon.ts';
import { WATER_LEVEL as WL } from '../src/render/terrain/heightmap.ts';
import { atmosphereFog, atmosphereFogFactor, NEAR_FOG } from '../src/render/scene/equirect.ts';

describe('atmosphere and horizon (T54)', () => {
  it('off the map the edge tile continues (no road or river), with the distance beyond the edge', () => {
    const w = grassWorld([]);
    w.tiles[0][0].road = 2;
    const e = tileOrEdge(w, -3, -1, 0)!;
    expect(e.tile.terrain).toBe(Terrain.Grass);
    expect(e.tile.road).toBe(0);
    expect(e.beyond).toBe(3);
    expect(tileOrEdge(w, 4, 4, 0)!.beyond).toBe(0);
  });

  it('ring: joins the detailed terrain at the inner edge, sea below the water level, land rises into hills', () => {
    const w = grassWorld([]);
    for (let y = 0; y < 30; y++) for (let x = 20; x < 30; x++) w.tiles[0][y * 30 + x].terrain = Terrain.Water; // east coast
    const ring = horizonRing(w, 0, 15.5, 15.5, 10.2, () => 0.3, 64, 20);
    const at = (r: number, s: number) => ring.positions[(r * 64 + s) * 3 + 1];
    expect(at(0, 10)).toBeCloseTo(0.3 - 0.06, 5);
    expect(at(20, 0)).toBeLessThan(WL); // east: open sea to the horizon
    expect(at(20, 32)).toBeGreaterThan(1); // west: hills beyond the edge
    const r = ring.positions;
    expect(Math.hypot(r[20 * 64 * 3] - 15.5, r[20 * 64 * 3 + 2] - 15.5)).toBeCloseTo(HORIZON_RADIUS, 3);
    expect(ring.index.length).toBe(20 * 64 * 6);
  });

  it('two-stage fog: most of it at the edge of the built area, horizon colour far away; flagged by negative near', () => {
    expect(atmosphereFogFactor(5, 10, 24)).toBe(0);
    expect(atmosphereFogFactor(24, 10, 24)).toBeCloseTo(NEAR_FOG, 5);
    expect(atmosphereFogFactor(60, 10, 24)).toBeLessThan(0.9);
    expect(atmosphereFogFactor(24 * 9, 10, 24)).toBeCloseTo(1, 5);
    expect(atmosphereFog('#fff', 10, 24).near).toBeLessThan(0);
  });
});

import { waterGeometry, waterMaterial } from '../src/render/terrain/water.ts';

describe('water v2 (T55)', () => {
  it('rivers carry a downstream flow direction, the sea none', () => {
    const w = grassWorld([]);
    for (let y = 5; y < 15; y++) w.tiles[0][y * 30 + 10].river = 1; // north–south river
    for (let x = 20; x < 30; x++) for (let y = 0; y < 30; y++) w.tiles[0][y * 30 + x].terrain = Terrain.Water;
    const rect = { x0: 0, y0: 0, w: 30, h: 30, z: 0 };
    const geo = waterGeometry(w, rect, buildHeightfield(w, rect, { x: 5, y: 5 }))!;
    const pos = geo.getAttribute('position'), flow = geo.getAttribute('flow');
    let river = 0, sea = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.floor(pos.getX(i) - 1e-4), z = Math.floor(pos.getZ(i) - 1e-4);
      if (pos.getX(i) > 10.01 && pos.getX(i) < 10.99 && z > 6 && z < 13) {
        expect(flow.getY(i), `${pos.getX(i)},${pos.getZ(i)} f=${flow.getX(i)},${flow.getY(i)}`).toBeCloseTo(1, 3); // oriented south
        river++;
      }
      if (x >= 22) {
        expect(flow.getX(i)).toBe(0);
        sea++;
      }
    }
    expect(river).toBeGreaterThan(0);
    expect(sea).toBeGreaterThan(0);
  });

  it('shader: shadows, sun glint, foam, flow advection; lit by the scene lights', () => {
    const m = waterMaterial({ horizon: new THREE.Color(), zenith: new THREE.Color(), sun: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 0.9, 0.8) });
    expect(m.lights).toBe(true);
    for (const s of ['getShadowMask()', 'glint', 'foam', 'vFlow * time']) expect(m.fragmentShader, s).toContain(s);
    expect(m.vertexShader).toContain('#include <shadowmap_vertex>');
    expect(m.uniforms.sunColor.value.g).toBeCloseTo(0.9, 5);
  });
});

import { CEILING, MAX_CAVE_LIGHTS, caveCeiling, caveLights } from '../src/render/terrain/cave.ts';

describe('underground (T56)', () => {
  const rect = { x0: 0, y0: 0, w: 30, h: 30, z: 0 };
  it('lava pools and entrance torches light the cave, nearest first', () => {
    const w = grassWorld([{ x: 20, y: 20, z: 0, template: { defName: 'm.def', ...blockMasks(3, 2, { dx: -1, dy: 0 }), objClass: 53, objSubclass: 0, printPriority: 0 } }]);
    for (let y = 4; y < 7; y++) for (let x = 4; x < 7; x++) w.tiles[0][y * 30 + x].terrain = Terrain.Lava;
    const lights = caveLights(w, rect, 15.5, 15.5);
    expect(lights.filter((l) => l.kind === 'lava').length).toBeGreaterThan(0);
    expect(lights.filter((l) => l.kind === 'torch')).toHaveLength(2);
    const d = lights.map((l) => Math.hypot(l.x - 15.5, l.z - 15.5));
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(MAX_CAVE_LIGHTS).toBeLessThanOrEqual(8);
  });

  it('ceiling: high over passages, low over rock, always above the ground', () => {
    const w = grassWorld([]);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 8; x++) w.tiles[0][y * 30 + x].terrain = Terrain.Rock;
    const n = 61;
    const c = caveCeiling(w, rect, n, 0.5, () => 0);
    const at = (x: number, z: number) => c[Math.round(z * 2) * n + Math.round(x * 2)];
    let open = 0, rock = 0;
    for (let z = 5; z < 25; z++) (open += at(20, z)), (rock += at(2, z));
    expect(open / 20).toBeGreaterThan(CEILING.open - 0.8);
    expect(rock / 20).toBeLessThan(CEILING.rock + 0.8);
    for (const h of c) expect(h).toBeGreaterThanOrEqual(1);
  });
});

import { parseH3m } from '../src/formats/h3m.ts';
import { buildSodMap } from './builders.ts';
import { ownerFlag } from '../src/render/models/flag.ts';

describe('player colours on flagged objects (T57)', () => {
  it('the map gives the initial owner of shipyards, lighthouses, garrisons and mines', () => {
    const map = parseH3m(
      buildSodMap({
        size: 36,
        levels: 1,
        templates: [{ def: 'AVXshyd0.def', cls: 87 }, { def: 'AVCgar10.def', cls: 33 }, { def: 'AVMgold.def', cls: 53 }, { def: 'AVXlth0.def', cls: 42 }],
        objects: [
          { x: 3, y: 3, z: 0, template: 0, body: (w) => w.u32(2) },
          { x: 8, y: 3, z: 0, template: 1, body: (w) => w.u8(5).zeros(3).zeros(7 * 4).u8(0).zeros(8) },
          { x: 12, y: 3, z: 0, template: 2, body: (w) => w.u32(0xff) },
          { x: 16, y: 3, z: 0, template: 3, body: (w) => w.u32(1) },
        ],
      }),
      { strict: true },
    );
    expect(map.objects.map((o) => o.owner)).toEqual([2, 5, 255, 1]);
  });

  it('stand-alone flag: a pole and a segmented cloth that can wave', () => {
    const f = ownerFlag();
    expect(f.parts.map((p) => p.material)).toEqual(['metal', 'flag']);
    expect(f.parts[1].geometry.getAttribute('position').count).toBeGreaterThan(4);
  });
});

import { ANIM } from '../src/render/models/shading.ts';

describe('animation (T58)', () => {
  it('foliage sways, flags wave, fire flickers — all on the one shared clock', () => {
    const leaves = compile(createMaterial('leaf-card'));
    expect(leaves.vertexShader).toContain('hwvPhase');
    expect(leaves.uniforms.hwvTime).toBe(ANIM.hwvTime);
    const flag = compile(createMaterial('flag', '#e02020'));
    expect(flag.vertexShader).toContain('transformed.z += w *');
    const fire = compile(createMaterial('fire'));
    expect(fire.fragmentShader).toContain('totalEmissiveRadiance *=');
    expect(compile(createMaterial('stone')).vertexShader).not.toContain('hwvPhase');
    expect(createMaterial('leaves').customProgramCacheKey()).toContain('hwv-wind');
  });

  it('on by default, still with ?anim=0', () => {
    expect(LOOK_T53.animate).toBe(true);
    expect(lookFromParams(new URLSearchParams('anim=0')).animate).toBe(false);
  });
});

import { bloomGuard, faceFov, faceTexCoord } from '../src/render/scene/equirect.ts';

describe('post-processing (T59)', () => {
  it('export faces with a guard band: the inner 90° maps to the same texels whatever the margin', () => {
    const N = 1024, g = bloomGuard(N), M = N + 2 * g;
    expect(g).toBeGreaterThanOrEqual(N * 0.2);
    // camera FOV covers the guard: tan(fov/2) = M / (M - 2·margin)
    expect(Math.tan((faceFov(M, g + 1) * Math.PI) / 360)).toBeCloseTo(M / (N - 2), 6);
    // the face edge (t = ±1) lands at the inner border, in texels from the guard
    expect(faceTexCoord(1, M, g + 1) * M).toBeCloseTo(M - g - 1, 6);
    expect(faceTexCoord(-1, M, g + 1) * M).toBeCloseTo(g + 1, 6);
    expect(faceFov(N)).toBeCloseTo((2 * Math.atan(N / (N - 2)) * 180) / Math.PI, 9); // T44 default unchanged
  });

  it('bloom on by default in 3D, off in the M3 look; ?bloom= sets the strength', () => {
    expect(LOOK_T53.bloom).toBeGreaterThan(0);
    expect(M3_LOOK.bloom).toBe(0);
    expect(lookFromParams(new URLSearchParams('bloom=0')).bloom).toBe(0);
    expect(lookFromParams(new URLSearchParams('bloom=1.2')).bloom).toBe(1.2);
  });
});

import { LAKE_KIND, lakeTiles } from '../src/render/terrain/heightmap.ts';
import { OVERLAY, overlayTiles, tileMapTexture } from '../src/render/terrain/material.ts';
import { isFlatClass } from '../src/model/h3objects.ts';
import { generators as features } from '../src/render/models/features.ts';
import { hasModel } from '../src/render/models/catalog.ts';

describe('flat and terrain objects (T62)', () => {
  const rect = { x0: 0, y0: 0, w: 30, h: 30, z: 0 };
  const obj = (cls: number, x: number, y: number, w: number, h: number, blocked = true): MapObject => ({
    x, y, z: 0,
    template: { defName: 'o.def', ...(blocked ? blockMasks(w, h) : { passable: new Uint8Array(6).fill(255), visitable: new Uint8Array(6) }), objClass: cls, objSubclass: 0, printPriority: 0 },
  });

  it('lakes sink below the water level and get a surface of their kind (water, ice, lava)', () => {
    const w = grassWorld([obj(126, 12, 12, 4, 3), obj(128, 22, 22, 2, 2), obj(121, 6, 24, 3, 1)]);
    const lakes = lakeTiles(w, rect);
    expect(lakes.size).toBe(12 + 4 + 3);
    expect(lakes.get(11 * 65536 + 10)).toBe(LAKE_KIND[126]);
    const hf = buildHeightfield(w, rect, { x: 2, y: 2 });
    expect(hf.heightAt(10.5, 11.5)).toBeLessThan(WL - 0.1); // inner lake tile
    expect(hf.heightAt(3.5, 3.5)).toBeGreaterThan(WL); // dry land
    const geo = waterGeometry(w, rect, hf)!;
    const pos = geo.getAttribute('position'), glow = geo.getAttribute('glow'), depth = geo.getAttribute('depth');
    let lake = 0, lava = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (x > 9.2 && x < 12.8 && z > 10.2 && z < 12.8) (lake++, expect(depth.getX(i)).toBeGreaterThan(0));
      if (x > 21.2 && x < 22.8 && z > 21.2 && z < 22.8) (lava++, expect(glow.getX(i)).toBe(1));
    }
    expect(lake).toBeGreaterThan(0);
    expect(lava).toBeGreaterThan(0);
  });

  it('the tile map shows sea bed under lakes and carries magic / cursed ground in alpha', () => {
    const w = grassWorld([obj(126, 12, 12, 2, 2), obj(46, 20, 8, 1, 1, false), obj(21, 6, 20, 1, 1, false)]);
    expect(overlayTiles(w, rect).get(7 * 65536 + 18)).toBe(OVERLAY[46]); // 3 × 2 ending at the anchor
    const t = tileMapTexture(w, rect);
    const at = (x: number, y: number) => ((y - t.y0) * t.w + (x - t.x0)) * 4;
    const d = t.texture.image.data as Uint8Array;
    expect(d[at(12, 12)]).toBe(8);
    expect(d[at(20, 8) + 3]).toBe(1);
    expect(d[at(4, 19) + 3]).toBe(2);
    expect(d[at(2, 2) + 3]).toBe(0);
    const m = terrainMaterial({ tiles: t, mask: new THREE.Texture(), rect });
    const s = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} } as never;
    m.onBeforeCompile(s, undefined as never);
    expect((s as { fragmentShader: string }).fragmentShader).toContain('hwvOverlay');
  });

  it('hole and moss have models, the river delta lies in the terrain', () => {
    expect(hasModel(124)).toBe(true);
    expect(hasModel(132)).toBe(true);
    expect(isFlatClass(143)).toBe(true);
    for (const id of ['feature.hole', 'feature.moss']) expect(features.some((g) => g.id === id)).toBe(true);
  });
});

import { h3mBuildings } from '../src/formats/h3m.ts';
import { townFromBuildings } from '../src/model/world.ts';
import { sodTownBody } from './builders.ts';
import { pieceParams, catalogEntry } from '../src/render/models/catalog.ts';
import { town as townGen, FACTIONS } from '../src/render/models/towns.ts';
import { triangleCount } from '../src/render/models/types.ts';

describe('towns by faction (T63)', () => {
  it('reads faction and buildings of towns from the map (custom buildings or the fort flag)', () => {
    const map = parseH3m(
      buildSodMap({
        size: 36,
        levels: 1,
        templates: [{ def: 'AVCcast0.def', cls: 98, sub: 0 }, { def: 'AVCnecr0.def', cls: 98, sub: 4 }, { def: 'AVCrand0.def', cls: 77 }, { def: 'AVCdung0.def', cls: 98, sub: 5 }],
        objects: [
          { x: 5, y: 5, z: 0, template: 0, body: sodTownBody(0, { built: [0, 1, 2, 3, 4, 5, 11, 12, 13] }) },
          { x: 12, y: 5, z: 0, template: 1, body: sodTownBody(255, { fort: true }) },
          { x: 19, y: 5, z: 0, template: 2, body: sodTownBody(255, { fort: false }) },
          { x: 26, y: 5, z: 0, template: 3, body: sodTownBody(1, { built: [3, 4, 15] }) },
        ],
      }),
      { strict: true },
    );
    expect(map.objects.map((o) => o.town)).toEqual([
      { faction: 0, fort: 3, capitol: true, mageGuild: 3, buildings: [0, 1, 2, 7, 8, 9, 10, 11, 12, 13], customBuildings: true },
      { faction: 4, fort: 1, capitol: false, mageGuild: 0, buildings: [5, 7, 10, 30] },
      { faction: undefined, fort: 0, capitol: false, mageGuild: 0, buildings: [5, 10, 30] },
      { faction: 5, fort: 2, capitol: false, mageGuild: 5, buildings: [4, 7, 8, 10], customBuildings: true },
    ]);
    expect(map.objects.map((o) => o.owner)).toEqual([0, 255, 255, 1]);
  });

  it('map building bits map to the game order (halls, forts, mage guilds)', () => {
    const game = h3mBuildings((1n << 2n) | (1n << 5n) | (1n << 13n));
    expect(townFromBuildings(game, 3)).toMatchObject({ faction: 3, fort: 3, capitol: true, mageGuild: 3 });
    expect(townFromBuildings(h3mBuildings(0n), 1)).toMatchObject({ faction: 1, fort: 0, capitol: false, mageGuild: 0 });
  });

  it('the catalog passes the town data to the generator (random town without data: a fort)', () => {
    const entry = catalogEntry(98);
    const piece = { w: 5, d: 3, height: 3.4, gate: 0 };
    expect(pieceParams(entry, piece, 4, { faction: 4, fort: 2, capitol: true, mageGuild: 4 })).toMatchObject({ kind: 4, fort: 2, capitol: 1, guild: 4, gate: 0 });
    expect(pieceParams(catalogEntry(77), piece, 0)).toMatchObject({ kind: -1, fort: 1, capitol: 0, guild: 0 });
  });

  const top = (m: ReturnType<typeof townGen.build>) => Math.max(...m.parts.map((p) => (p.geometry.computeBoundingBox(), p.geometry.boundingBox!.max.y)));
  const mats = (m: ReturnType<typeof townGen.build>) => new Set(m.parts.map((p) => p.material));
  const build = (kind: number, fort: number, capitol = 0, guild = 0) => townGen.build({ ...townGen.defaults, kind, fort, capitol, guild }, createRng(5), { detail: 'high' });

  it('each faction has its own materials', () => {
    expect(FACTIONS).toHaveLength(12);
    const sets = FACTIONS.map((_, k) => [...mats(build(k, 2))].sort().join());
    expect(new Set(sets).size).toBe(12);
  });

  it('a village has no walls, higher fortification builds more and higher; the capitol dominates', () => {
    for (let k = 0; k < 12; k++) {
      const tris = [0, 1, 2, 3].map((f) => triangleCount(build(k, f)));
      expect(tris[1], `faction ${k}`).toBeGreaterThan(tris[0]);
      expect(tris[3], `faction ${k}`).toBeGreaterThan(tris[1]);
      expect(top(build(k, 3, 1)), `faction ${k}`).toBeGreaterThan(top(build(k, 3, 0)) + 0.2);
      expect(top(build(k, 3, 1))).toBeGreaterThan(3.4 * 0.9);
    }
  });

  it('the mage guild grows with its level', () => {
    expect(triangleCount(build(0, 1, 0, 5))).toBeGreaterThan(triangleCount(build(0, 1, 0, 1)));
  });
});

import { downgradeFor, guessQuality, QUALITY_PRESETS, withQuality, lookFromParams as lookFromUrl, lookFor as lookForTone, qualityFromParam } from '../src/render/scene/look.ts';

describe('quality presets (T65)', () => {
  it('presets step up from low to high as in the table', () => {
    const [l, m, h] = (['low', 'medium', 'high'] as const).map((q) => QUALITY_PRESETS[q]);
    expect([l.shadowMapSize, m.shadowMapSize, h.shadowMapSize]).toEqual([0, 2048, 4096]);
    expect([l.scatter, m.scatter, h.scatter]).toEqual([0, 0.5, 1]);
    expect([l.bloom, m.bloom, h.bloom]).toEqual([false, true, true]);
    expect([l.highDetail, m.highDetail, h.highDetail]).toEqual([7, 10, 12]);
    expect([l.caveLights, m.caveLights, h.caveLights]).toEqual([0, 4, 8]);
    expect(l.animate).toBe(false);
  });

  it('low quality drops the sky lighting, the hemisphere light takes its share', () => {
    const base = lookForTone('neutral');
    const low = withQuality(base, 'low');
    expect(low).toMatchObject({ quality: 'low', shadowMapSize: 0, scatter: 0, bloom: 0, envSize: 0, animate: false });
    expect(low.surface.env).toBe(0);
    expect(low.surface.hemi).toBeCloseTo(base.surface.hemi + base.surface.env);
    expect(withQuality(base, 'high').surface).toEqual(base.surface);
    // the M3 comparison look stays without effects at any quality
    expect(withQuality(lookForTone('none'), 'high')).toMatchObject({ bloom: 0, shadowMapSize: 0, scatter: 0 });
  });

  it('?quality= sets the preset, single-effect params override it', () => {
    expect(lookFromUrl(new URLSearchParams('quality=medium'))).toMatchObject({ quality: 'medium', shadowMapSize: 2048 });
    expect(lookFromUrl(new URLSearchParams('quality=low&shadows=1024&grass=1'))).toMatchObject({ quality: 'low', shadowMapSize: 1024, scatter: 1 });
    expect(lookFromUrl(new URLSearchParams(''))).toMatchObject({ quality: 'high' });
    expect(qualityFromParam('ultra')).toBeUndefined();
  });

  it('automatic choice: integrated graphics medium, phones and software rendering low, the rest high; slow frames step down', () => {
    expect(guessQuality({ gpu: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11 vs_5_0 ps_5_0)', maxTextureSize: 16384, mobile: false })).toBe('high');
    expect(guessQuality({ gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', maxTextureSize: 16384, mobile: false })).toBe('medium');
    expect(guessQuality({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', maxTextureSize: 8192, mobile: false })).toBe('low');
    expect(guessQuality({ gpu: 'Adreno (TM) 640', maxTextureSize: 16384, mobile: true })).toBe('low');
    expect(downgradeFor('high', 16)).toBeUndefined();
    expect(downgradeFor('high', 50)).toBe('medium');
    expect(downgradeFor('medium', 50)).toBe('low');
    expect(downgradeFor('low', 80)).toBeUndefined();
  });
});

describe('export quality (T65)', () => {
  it('presets do not stack: high from a low look equals high from the original', () => {
    const base = lookForTone('neutral');
    const viaLow = withQuality(withQuality(base, 'low'), 'high');
    const direct = withQuality(base, 'high');
    expect({ ...viaLow, base: undefined }).toEqual({ ...direct, base: undefined });
    expect(viaLow.surface.env).toBeGreaterThan(0);
  });
});
