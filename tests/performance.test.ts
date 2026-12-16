import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { frameStats } from '../src/render/scene/bench.ts';
import { buildBatchedMeshes, layoutKey } from '../src/render/scene/batching.ts';
import { checkBudget, type ChunkInfo } from '../tools/budget.ts';

describe('frameStats (T43)', () => {
  it('computes average FPS, percentiles and 1% low', () => {
    const dts = [...Array(99).fill(10), 100]; // 99 fast frames, one hitch
    const s = frameStats(dts);
    expect(s.frames).toBe(100);
    expect(s.fps).toBeCloseTo(100_000 / 1090, 5);
    expect(s.p50).toBe(10);
    expect(s.p95).toBe(10);
    expect(s.p99).toBe(10);
    expect(s.worst).toBe(100);
    expect(s.low1).toBeCloseTo(10, 5);
  });

  it('handles an empty run', () => {
    expect(frameStats([])).toMatchObject({ frames: 0, fps: 0, worst: 0, low1: 0 });
  });
});

describe('buildBatchedMeshes (T43)', () => {
  const at = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0);
  const stone = new THREE.MeshStandardMaterial();
  const bark = new THREE.MeshStandardMaterial();

  it('puts different geometries with one material into one BatchedMesh', () => {
    const a = new THREE.BoxGeometry(1, 1, 1);
    const b = new THREE.ConeGeometry(0.5, 1, 8);
    const c = new THREE.BoxGeometry(1, 2, 1);
    const meshes = buildBatchedMeshes([
      { geometry: a, material: stone, matrices: [at(0), at(1)] },
      { geometry: b, material: stone, matrices: [at(2)] },
      { geometry: c, material: bark, matrices: [at(3), at(4), at(5)] },
    ]);
    expect(meshes).toHaveLength(2);
    const batched = meshes.find((m) => m instanceof THREE.BatchedMesh) as THREE.BatchedMesh;
    expect(batched.material).toBe(stone);
    expect(batched.instanceCount).toBe(3);
    const m = new THREE.Matrix4();
    expect(new THREE.Vector3().setFromMatrixPosition(batched.getMatrixAt(2, m)).x).toBe(2);
    const single = meshes.find((m) => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
    expect(single.material).toBe(bark);
    expect(single.count).toBe(3);
    for (const mesh of meshes) mesh.dispose();
  });

  it('keeps geometries with a different attribute layout apart', () => {
    const indexed = new THREE.BoxGeometry(1, 1, 1);
    const flat = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    expect(layoutKey(indexed)).not.toBe(layoutKey(flat));
    const meshes = buildBatchedMeshes([
      { geometry: indexed, material: stone, matrices: [at(0)] },
      { geometry: flat, material: stone, matrices: [at(1)] },
    ]);
    expect(meshes).toHaveLength(2);
    expect(meshes.every((m) => m instanceof THREE.InstancedMesh)).toBe(true);
  });

  it('does not batch interleaved geometry (GLB)', () => {
    const g = new THREE.BufferGeometry();
    const buf = new THREE.InterleavedBuffer(new Float32Array(18), 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(buf, 3, 3));
    expect(layoutKey(g)).toBeUndefined();
  });
});

describe('checkBudget (T43)', () => {
  const chunk = (fileName: string, gzip: number, o: Partial<ChunkInfo> = {}): ChunkInfo => ({
    fileName,
    name: fileName.replace(/\.js$/, ''),
    isEntry: false,
    imports: [],
    dynamicImports: [],
    gzip,
    ...o,
  });

  it('sums an entry with its static imports and lists lazy chunks apart', () => {
    const r = checkBudget([
      chunk('main.js', 30_000, { isEntry: true, imports: ['three.js', 'glb.js'], dynamicImports: ['trees.js'] }),
      chunk('glb.js', 16_000, { imports: ['three.js'], dynamicImports: ['GLTFLoader.js'] }),
      chunk('three.js', 150_000),
      chunk('trees.js', 2_000, { imports: ['three.js'] }),
      chunk('GLTFLoader.js', 14_000),
    ]);
    expect(r.ok).toBe(true);
    expect(r.entries).toEqual([{ name: 'main', files: ['main.js', 'three.js', 'glb.js'], gzip: 196_000, over: false }]);
    expect(r.lazy.map((l) => l.fileName)).toEqual(['GLTFLoader.js', 'trees.js']);
  });

  it('flags an entry over 1 MB and a lazy chunk over 200 kB', () => {
    const r = checkBudget([
      chunk('main.js', 900_000, { isEntry: true, imports: ['big.js'] }),
      chunk('big.js', 200_001),
      chunk('lazy.js', 200_001),
    ]);
    expect(r.ok).toBe(false);
    expect(r.entries[0].over).toBe(true);
    expect(r.lazy[0].over).toBe(true);
  });
});
