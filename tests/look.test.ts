import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TONE_MAPPING_GLSL, equirectFaceMaterial } from '../src/render/scene/equirect.ts';
import {
  DEFAULT_LOOK,
  M3_LOOK,
  TONE_MAPPINGS,
  invertNeutral,
  lookFor,
  lookFromParams,
  neutralToneMap,
  rigFor,
  sunColorAt,
  sunDirection,
  type ToneMappingName,
} from '../src/render/scene/look.ts';
import { SUN_DISC, skyMaterial } from '../src/render/scene/sky.ts';

const linear = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
/** sRGB byte of a linear channel, as the screen shows it. */
const byte = (v: number) => Math.round(new THREE.Color(v, v, v).getStyle().match(/\d+/)![0] as unknown as number);

describe('look (T47)', () => {
  it('Neutral port: mid-tones lose only the 0.04 offset, highlights compress below 1', () => {
    const [r, g, b] = neutralToneMap([0.5, 0.3, 0.2]);
    expect(r).toBeCloseTo(0.46);
    expect(g).toBeCloseTo(0.26);
    expect(b).toBeCloseTo(0.16);
    const hi = neutralToneMap([3, 3, 3]);
    expect(hi[0]).toBeLessThan(1);
    expect(hi[0]).toBeGreaterThan(0.9);
    // exposure scales the input
    expect(neutralToneMap([0.25, 0.25, 0.25], 2)).toEqual(neutralToneMap([0.5, 0.5, 0.5]));
  });

  it('invertNeutral undoes the curve for sky-like colours', () => {
    for (const hex of ['#b9cde0', '#3d6fb0', '#1a140e', '#050403']) {
      for (const exposure of [1, 0.85]) {
        const target = linear(hex);
        const out = neutralToneMap(invertNeutral(target, exposure), exposure);
        for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(target[k], 4);
      }
    }
  });

  it('with Neutral the sky shows on screen as the M3 colours (pre-compensated)', () => {
    const look = lookFor('neutral');
    for (const underground of [false, true]) {
      const want = rigFor(M3_LOOK, underground);
      const got = rigFor(look, underground);
      for (const key of ['horizon', 'zenith'] as const) {
        const input = linear(got[key]);
        const shown = neutralToneMap(input, look.exposure).map(byte);
        const expected = linear(want[key]).map(byte);
        for (let k = 0; k < 3; k++) expect(Math.abs(shown[k] - expected[k])).toBeLessThanOrEqual(2);
      }
    }
  });

  it('other tone mappers and M3 keep the rig colours as they are', () => {
    expect(rigFor(M3_LOOK, false).zenith).toBe(M3_LOOK.surface.zenith);
    expect(rigFor(lookFor('aces'), false).horizon).toBe(M3_LOOK.surface.horizon);
  });

  it('default is Neutral; URL picks tone mapping and exposure, rejects nonsense', () => {
    expect(DEFAULT_LOOK.toneMapping).toBe('neutral');
    expect(lookFromParams(new URLSearchParams('')).toneMapping).toBe('neutral');
    expect(lookFromParams(new URLSearchParams('tone=aces&exposure=1.3'))).toMatchObject({ toneMapping: 'aces', exposure: 1.3 });
    const bad = lookFromParams(new URLSearchParams('tone=foo&exposure=-2'));
    expect(bad.toneMapping).toBe('neutral');
    expect(bad.exposure).toBe(lookFor('neutral').exposure);
    expect(lookFor('none')).toMatchObject({ toneMapping: 'none', exposure: 1, surface: M3_LOOK.surface });
  });

  it('export composes faces with the same tone mapping function and exposure as the live view', () => {
    for (const name of Object.keys(TONE_MAPPINGS) as ToneMappingName[]) {
      const tm = TONE_MAPPINGS[name];
      const mat = equirectFaceMaterial(tm, 0.85);
      expect(mat.toneMapped).toBe(false); // not tone mapped twice
      expect(mat.uniforms.toneMappingExposure.value).toBe(0.85);
      if (name === 'none') expect(mat.defines.HWV_TONE_MAPPING).toBeUndefined();
      else expect(mat.defines.HWV_TONE_MAPPING).toBe(TONE_MAPPING_GLSL[tm]);
      // the GLSL function exists in three.js under that name
      if (name !== 'none') expect(THREE.ShaderChunk.tonemapping_pars_fragment).toContain(`vec3 ${TONE_MAPPING_GLSL[tm]}(`);
    }
  });
});

describe('sun and sky (T48)', () => {
  it('sun direction: compass azimuth, elevation; default afternoon from the south-west', () => {
    const [x, y, z] = sunDirection(DEFAULT_LOOK.sun);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
    expect(x).toBeLessThan(0); // west
    expect(z).toBeGreaterThan(0); // south (+Z)
    expect(y).toBeCloseTo(Math.sin((40 * Math.PI) / 180));
    const [ex, , ez] = sunDirection({ azimuth: 90, elevation: 0 });
    expect(ex).toBeCloseTo(1); // east = +X
    expect(ez).toBeCloseTo(0);
    const [, , nz] = sunDirection({ azimuth: 0, elevation: 0 });
    expect(nz).toBeCloseTo(-1); // north = −Z
  });

  it('?sun=az,el and ?clouds= override the look, nonsense is ignored', () => {
    expect(lookFromParams(new URLSearchParams('sun=-90,20')).sun).toEqual({ azimuth: 270, elevation: 20 });
    expect(lookFromParams(new URLSearchParams('sun=100,-5')).sun).toEqual(DEFAULT_LOOK.sun);
    expect(lookFromParams(new URLSearchParams('sun=abc')).sun).toEqual(DEFAULT_LOOK.sun);
    expect(lookFromParams(new URLSearchParams('clouds=0')).surface.clouds).toBe(0);
    expect(lookFromParams(new URLSearchParams('clouds=3')).surface.clouds).toBe(DEFAULT_LOOK.surface.clouds);
    // overrides do not leak into the shared defaults
    expect(DEFAULT_LOOK.surface.clouds).toBeGreaterThan(0);
  });

  it('sun light gets warmer towards the horizon', () => {
    const rig = DEFAULT_LOOK.surface;
    const high = sunColorAt(rig, { azimuth: 225, elevation: 60 });
    const low = sunColorAt(rig, { azimuth: 225, elevation: 5 });
    expect(high.getHexString()).toBe(new THREE.Color(rig.sunColor).getHexString());
    expect(low.r / low.b).toBeGreaterThan(high.r / high.b);
  });

  it('lighting from the sky only above ground in the new look; M3 and underground keep the plain light', () => {
    expect(rigFor(DEFAULT_LOOK, false).env).toBeGreaterThan(0);
    expect(rigFor(DEFAULT_LOOK, true).env).toBe(0);
    expect(rigFor(M3_LOOK, false)).toMatchObject({ env: 0, clouds: 0, hemi: 1.5 });
  });

  it('sky material: no sun glow or clouds without a sun, uniforms from the params', () => {
    const common = { horizon: new THREE.Color('#b9cde0'), zenith: new THREE.Color('#3d6fb0'), sunColor: new THREE.Color('#fff4e0'), clouds: 0.45 };
    const day = skyMaterial({ ...common, sunDir: new THREE.Vector3(...sunDirection(DEFAULT_LOOK.sun)) });
    expect(day.uniforms.sunStrength.value).toBe(1);
    expect(day.uniforms.clouds.value).toBe(0.45);
    expect(day.uniforms.sunDisc.value).toBe(SUN_DISC);
    const cave = skyMaterial({ ...common, sunDir: null });
    expect(cave.uniforms.sunStrength.value).toBe(0);
    expect(cave.uniforms.clouds.value).toBe(0);
    // tone mapped like every other material (T47), drawn behind everything
    expect(day.fragmentShader).toContain('#include <tonemapping_fragment>');
    expect(day.depthWrite).toBe(false);
  });
});
