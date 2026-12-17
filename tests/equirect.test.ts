import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CUBE_FACES, equirectDir, faceFov, faceIndex, faceSize, faceTexCoord, useRadialFog } from '../src/render/scene/equirect.ts';

describe('equirect export (T44)', () => {
  it('faces form an orthonormal basis for all six axes', () => {
    const seen = new Set<number>();
    for (const [i, f] of CUBE_FACES.entries()) {
      expect(f.forward.length()).toBeCloseTo(1);
      expect(f.up.length()).toBeCloseTo(1);
      expect(f.forward.dot(f.up)).toBeCloseTo(0);
      expect(faceIndex(f.forward.x, f.forward.y, f.forward.z)).toBe(i);
      seen.add(i);
    }
    expect(seen.size).toBe(6);
  });

  it('face size keeps the pixel density of the equirect image', () => {
    expect(faceSize(4096)).toBe(1024);
    expect(faceSize(8192)).toBe(2048);
    expect(faceSize(16384)).toBe(2048);
  });

  it('the face camera projects directions where the shader samples them, inside the one-pixel margin', () => {
    const N = faceSize(4096);
    const cam = new THREE.PerspectiveCamera(faceFov(N), 1, 0.05, 2000);
    const v = new THREE.Vector3();
    const right = new THREE.Vector3();
    let checked = 0;
    for (let iu = 0; iu <= 32; iu++) {
      for (let iv = 1; iv < 16; iv++) {
        const [x, y, z] = equirectDir(iu / 32, iv / 16, 0.7);
        const i = faceIndex(x, y, z);
        const { forward, up } = CUBE_FACES[i];
        cam.up.copy(up);
        cam.lookAt(forward);
        cam.updateMatrixWorld();
        const d = new THREE.Vector3(x, y, z);
        const f = d.dot(forward);
        right.crossVectors(forward, up);
        const tx = d.dot(right) / f;
        const ty = d.dot(up) / f;
        expect(Math.abs(tx)).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(ty)).toBeLessThanOrEqual(1 + 1e-9);
        v.copy(d).multiplyScalar(10).project(cam);
        expect((v.x + 1) / 2).toBeCloseTo(faceTexCoord(tx, N), 6);
        expect((v.y + 1) / 2).toBeCloseTo(faceTexCoord(ty, N), 6);
        // bilinear filtering never reaches past the face's outermost pixels
        expect(faceTexCoord(tx, N) * N).toBeGreaterThanOrEqual(1 - 1e-6);
        expect(faceTexCoord(tx, N) * N).toBeLessThanOrEqual(N - 1 + 1e-6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(400);
  });
});

describe('radial fog (T44)', () => {
  it('patches the three.js fog chunks to a per-fragment distance', () => {
    useRadialFog();
    useRadialFog(); // idempotent
    const c = THREE.ShaderChunk;
    expect(c.fog_vertex).toContain('vFogPosition = mvPosition.xyz;');
    expect(c.fog_pars_vertex).toContain('varying vec3 vFogPosition;');
    expect(c.fog_pars_fragment).toContain('varying vec3 vFogPosition;');
    expect(c.fog_pars_fragment).not.toContain('vFogDepth');
    expect(c.fog_fragment).toContain('float vFogDepth = length( vFogPosition );');
  });
});
