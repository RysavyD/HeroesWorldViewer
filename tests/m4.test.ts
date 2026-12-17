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
