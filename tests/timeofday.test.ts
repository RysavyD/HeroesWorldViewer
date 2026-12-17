import { describe, expect, it } from 'vitest';
import { AFTERNOON, DEFAULT_LOOK, sunAt, timeFromParam, withTime } from '../src/render/scene/look.ts';

describe('time of day (T77)', () => {
  it('sun rises in the east, is highest in the south at noon, sets in the west', () => {
    expect(sunAt(0).azimuth).toBe(90);
    expect(sunAt(0.5)).toEqual({ azimuth: 180, elevation: 62 });
    expect(sunAt(1).azimuth).toBe(270);
    expect(sunAt(0).elevation).toBeLessThan(15);
    expect(sunAt(1).elevation).toBeLessThan(15);
  });

  it('the afternoon position is close to the fixed afternoon look', () => {
    const s = sunAt(AFTERNOON);
    expect(s.azimuth).toBe(DEFAULT_LOOK.sun.azimuth);
    expect(Math.abs(s.elevation - DEFAULT_LOOK.sun.elevation)).toBeLessThan(8);
  });

  it('a low sun warms the horizon and dims the light; undefined keeps the look', () => {
    expect(withTime(DEFAULT_LOOK, undefined)).toBe(DEFAULT_LOOK);
    const evening = withTime(DEFAULT_LOOK, 1);
    expect(evening.surface.sun).toBeLessThan(DEFAULT_LOOK.surface.sun);
    expect(evening.surface.horizon).not.toBe(DEFAULT_LOOK.surface.horizon);
    expect(evening.underground).toEqual(DEFAULT_LOOK.underground);
    const noon = withTime(DEFAULT_LOOK, 0.5);
    expect(noon.surface.sun).toBeCloseTo(DEFAULT_LOOK.surface.sun);
  });

  it('?time= parsing', () => {
    expect(timeFromParam('0.3')).toBe(0.3);
    expect(timeFromParam('2')).toBeUndefined();
    expect(timeFromParam(null)).toBeUndefined();
    expect(timeFromParam('')).toBeUndefined();
  });
});
