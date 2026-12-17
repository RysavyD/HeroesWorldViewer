import { describe, expect, it } from 'vitest';
import { angleDelta, deviceToView, smoothAngle } from '../src/render/scene/orientation.ts';

describe('gyroscope (T74)', () => {
  it('phone upright in portrait, facing alpha 0: looks level ahead', () => {
    const v = deviceToView(0, 90, 0, 0);
    expect(v.pitch).toBeCloseTo(0, 5);
    expect(angleDelta(0, v.yaw)).toBeCloseTo(0, 5);
  });

  it('turning the body (alpha grows counter-clockwise) turns the view the other way round the compass', () => {
    // alpha is counter-clockwise from above, the compass yaw clockwise
    expect(deviceToView(90, 90, 0, 0).yaw).toBeCloseTo(270, 4);
    expect(deviceToView(270, 90, 0, 0).yaw).toBeCloseTo(90, 4);
  });

  it('tilting the top of the phone back looks up; flat on the table looks down', () => {
    expect(deviceToView(0, 120, 0, 0).pitch).toBeCloseTo(30, 4);
    expect(deviceToView(0, 0, 0, 0).pitch).toBeCloseTo(-90, 4);
  });

  it('landscape (screen 90°): the phone held sideways and upright looks level, same heading for both landscapes', () => {
    const left = deviceToView(0, 0, -90, 90);
    expect(left.pitch).toBeCloseTo(0, 4);
    const right = deviceToView(0, 0, 90, 270);
    expect(right.pitch).toBeCloseTo(0, 4);
    expect(Math.abs(angleDelta(left.yaw, right.yaw))).toBeCloseTo(180, 4); // they face opposite ways at alpha 0
    const upside = deviceToView(0, -90, 0, 180);
    expect(upside.pitch).toBeCloseTo(0, 4);
  });

  it('angle helpers wrap across north', () => {
    expect(angleDelta(350, 10)).toBe(20);
    expect(angleDelta(10, 350)).toBe(-20);
    expect(smoothAngle(350, 10, 0.5)).toBeCloseTo(0, 6);
  });
});
