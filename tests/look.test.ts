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
  type ToneMappingName,
} from '../src/render/scene/look.ts';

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
