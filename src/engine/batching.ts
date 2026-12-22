/**
 * Scene batching helpers. None of them change what is drawn, only how much work it takes:
 * - splitInstanced / splitMesh cut one campus-wide mesh into map cells, so the camera and the
 *   (260 m wide) sun shadow box can skip the cells they can't see.
 * - mergeStatic bakes the many small meshes of a hand-built model into one mesh per material.
 * - freezeStatic / skipHiddenMatrices stop three.js re-walking objects that never move / aren't shown.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cellKey = (x: number, z: number, cell: number): number => (Math.floor(x / cell) + 2048) * 4096 + Math.floor(z / cell) + 2048;

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Split a finished, never-updated InstancedMesh into one InstancedMesh per map cell. */
export function splitInstanced(mesh: THREE.InstancedMesh, cell = 160): THREE.Group {
  const group = new THREE.Group();
  group.name = mesh.name;
  const src = mesh.instanceMatrix.array;
  const cells = new Map<number, number[]>();
  for (let i = 0; i < mesh.count; i++) push(cells, cellKey(src[i * 16 + 12], src[i * 16 + 14], cell), i);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  for (const list of cells.values()) {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach((i, j) => {
      mesh.getMatrixAt(i, m);
      part.setMatrixAt(j, m);
      if (mesh.instanceColor) {
        mesh.getColorAt(i, c);
        part.setColorAt(j, c);
      }
    });
    part.name = mesh.name;
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    part.renderOrder = mesh.renderOrder;
    part.computeBoundingSphere();
    group.add(part);
  }
  mesh.dispose();
  return group;
}

/** Split a static world-space Mesh into map cells. The cells share its vertex buffers; only the index is cut up. */
export function splitMesh(mesh: THREE.Mesh, cell = 200): THREE.Group {
  const group = new THREE.Group();
  group.name = mesh.name;
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  const n = geo.index ? geo.index.count : pos.count;
  const at = (i: number): number => (geo.index ? geo.index.getX(i) : i);
  const cells = new Map<number, number[]>();
  for (let i = 0; i + 2 < n; i += 3) {
    const a = at(i);
    const b = at(i + 1);
    const c = at(i + 2);
    const key = cellKey((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3, cell);
    const list = cells.get(key);
    if (list) list.push(a, b, c);
    else cells.set(key, [a, b, c]);
  }
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const idx of cells.values()) {
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
    g.setIndex(idx);
    // From this cell's triangles only: computeBoundingSphere() would read every shared vertex
    box.makeEmpty();
    for (const i of idx) box.expandByPoint(v.fromBufferAttribute(pos, i));
    g.boundingBox = box.clone();
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const part = new THREE.Mesh(g, mesh.material);
    part.name = mesh.name;
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    part.renderOrder = mesh.renderOrder;
    group.add(part);
  }
  return group;
}

/**
 * Bake the plain meshes under root into one mesh per (material, shadow flags, vertex layout, map cell).
 * Leaves alone anything that may depend on its own transform or draw order: instanced, transparent,
 * multi-material, mirrored, hidden and custom-shader meshes, plus the subtrees in skip.
 */
export function mergeStatic(root: THREE.Object3D, skip: THREE.Object3D[] = [], cell = 160): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();
  const collect = (o: THREE.Object3D): void => {
    if (skip.includes(o) || !o.visible) return;
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.children.length === 0 && !Array.isArray(o.material)) {
      const mat = o.material as THREE.Material;
      const g = o.geometry as THREE.BufferGeometry;
      const plain =
        !mat.transparent &&
        mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
        o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
        o.frustumCulled &&
        o.matrixWorld.determinant() > 0 &&
        Object.keys(g.morphAttributes).length === 0 &&
        g.drawRange.count === Infinity;
      if (plain) {
        const layout = Object.keys(g.attributes)
          .sort()
          .map((k) => `${k}${g.attributes[k].itemSize}${g.attributes[k].array.constructor.name}${g.attributes[k].normalized}`)
          .join();
        const e = o.matrixWorld.elements;
        push(buckets, [mat.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!g.index, layout, cellKey(e[12], e[14], cell)].join('|'), o);
      }
    }
    for (const c of o.children) collect(c);
  };
  collect(root);

  const m = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(toRoot, o.matrixWorld)));
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const first = meshes[0];
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    for (const o of meshes) o.removeFromParent();
    root.add(mesh);
  }
}

/** For subtrees whose transforms never change once built: place them once, then skip them every frame. */
export function freezeStatic(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  root.updateMatrixWorld = () => {};
}

/** Don't update the transforms of a character's ~70 parts while it is hidden (it catches up when shown). */
export function skipHiddenMatrices(root: THREE.Object3D): void {
  const update = root.updateMatrixWorld;
  root.updateMatrixWorld = function (force?: boolean) {
    if (this.visible) update.call(this, force);
  };
}
