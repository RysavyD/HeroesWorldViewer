/**
 * Draw call reduction (T43): instances of different geometries that share a material go into one `BatchedMesh`
 * (one multi-draw call per material, culled per instance), instead of one `InstancedMesh` per (model, part).
 * On the reference stations this turns ~800 instanced meshes into ~45 draws. See docs/RENDER_3D.md, "Instancing".
 */
import * as THREE from 'three';

/** All instances of one geometry with one material. */
export interface InstanceBatch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
}

/**
 * Attribute layout of a geometry: a BatchedMesh only takes geometries with the same attributes (name, item size,
 * normalisation, array type) and the same indexing. Undefined for layouts it cannot copy (interleaved data).
 */
export function layoutKey(g: THREE.BufferGeometry): string | undefined {
  const parts: string[] = [g.index ? 'i' : 'n'];
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.getAttribute(name);
    if (!(a instanceof THREE.BufferAttribute)) return undefined;
    parts.push(`${name}:${a.itemSize}:${a.normalized ? 1 : 0}:${a.array.constructor.name}`);
  }
  if (Object.keys(g.morphAttributes).length) return undefined;
  return parts.join('|');
}

/**
 * Builds meshes for `batches`: per (material, layout) one BatchedMesh when it holds two or more geometries,
 * otherwise a plain InstancedMesh. Returned meshes own their GPU buffers (dispose them); the source geometries
 * and materials are shared and stay untouched.
 */
export function buildBatchedMeshes(batches: Iterable<InstanceBatch>): (THREE.InstancedMesh | THREE.BatchedMesh)[] {
  const groups = new Map<string, InstanceBatch[]>();
  const out: (THREE.InstancedMesh | THREE.BatchedMesh)[] = [];
  for (const b of batches) {
    if (!b.matrices.length) continue;
    const layout = layoutKey(b.geometry);
    const key = layout === undefined ? `single|${b.geometry.uuid}|${b.material.uuid}` : `${b.material.uuid}|${layout}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(b);
  }
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(instanced(group[0]));
      continue;
    }
    out.push(batched(group));
  }
  return out;
}

function instanced(b: InstanceBatch): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length);
  b.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.computeBoundingSphere();
  return mesh;
}

function batched(group: InstanceBatch[]): THREE.BatchedMesh {
  let instances = 0;
  let vertices = 0;
  let indices = 0;
  for (const b of group) {
    instances += b.matrices.length;
    vertices += b.geometry.getAttribute('position').count;
    indices += b.geometry.index?.count ?? 0;
  }
  const mesh = new THREE.BatchedMesh(instances, vertices, indices, group[0].material);
  for (const b of group) {
    const id = mesh.addGeometry(b.geometry);
    for (const m of b.matrices) mesh.setMatrixAt(mesh.addInstance(id), m);
  }
  mesh.computeBoundingSphere();
  return mesh;
}
