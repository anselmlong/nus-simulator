import * as THREE from 'three';
import { TREE_FLOATS, type Manifest } from '../shared/format.ts';
import * as M from './materials.ts';
import { geometry, type Tiles } from './tiles.ts';
import type { MeshData } from './worker.ts';

/** One instanced draw whose instance list is rewritten when the camera moves. */
class Batch {
  mesh: THREE.Mesh;
  n = 0;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private g = new THREE.InstancedBufferGeometry();
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
    for (const [k, v] of Object.entries(src.attributes)) this.g.setAttribute(k, v);
    this.g.setIndex(src.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.a.setUsage(THREE.DynamicDrawUsage);
    this.b.setUsage(THREE.DynamicDrawUsage);
    this.g.setAttribute('iA', this.a);
    this.g.setAttribute('iB', this.b);
    this.mesh = new THREE.Mesh(this.g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  begin() {
    this.n = 0;
  }
  add(x: number, y: number, z: number, s: number, sp: number, yaw: number, tint: number) {
    const i = this.n * 4;
    if (i >= this.a.array.length) return;
    this.a.array.set([x, y, z, s], i);
    this.b.array.set([sp, yaw, tint, 0], i);
    this.n++;
  }
  end() {
    this.g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const q of [this.a, this.b]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, this.n * 4);
      q.needsUpdate = true;
    }
  }
}
const QUAD = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('aQuad', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/** Switch distances in metres: modelled leaf sprays, then a lighter mesh, then a baked view. */
const NEAR = 42,
  MID = 130,
  SHRUBS = 75;

export class Forest {
  readonly scene = new THREE.Group();
  readonly shadow0 = new THREE.Scene();
  readonly shadow1 = new THREE.Scene();
  private data: Float32Array;
  private species: Manifest['trees']['species'];
  private lod0: Batch[] = [];
  private lod1: Batch[] = [];
  private far: Batch;
  private shrub: Batch;
  private cast0: Batch[] = [];
  private cast1: Batch;
  detail = 1;
  constructor(m: Manifest, data: Float32Array, meshes: MeshData[]) {
    this.data = data;
    this.species = m.trees.species;
    M.shared.uSpecies.value = this.species.map((s) => new THREE.Vector4(s.radius, s.height, s.extent, 0));
    m.treeMeshes.lods.forEach((l, i) => {
      const g = geometry(meshes[i]);
      if (l.species < 0) {
        this.shrub = new Batch(g, M.tree, 9000);
        this.scene.add(this.shrub.mesh);
        return;
      }
      const b = new Batch(g, M.tree, l.lod ? 1500 : 220);
      (l.lod ? this.lod1 : this.lod0).push(b);
      this.scene.add(b.mesh);
      if (l.lod) {
        const c = new Batch(g, M.treeDepth, 1500);
        this.cast0.push(c);
        this.shadow0.add(c.mesh);
      }
    });
    this.far = new Batch(QUAD(), M.impostor, m.trees.count);
    this.cast1 = new Batch(QUAD(), M.impostorDepth, m.trees.count);
    this.scene.add(this.far.mesh);
    this.shadow1.add(this.cast1.mesh);
    this.shrub ??= this.far;
  }
  update(cam: THREE.PerspectiveCamera, frustum: THREE.Frustum, tiles: Tiles) {
    const all = [...this.lod0, ...this.lod1, this.far, this.shrub],
      d = this.data,
      p = cam.position,
      s = new THREE.Sphere(),
      n2 = (NEAR * this.detail) ** 2,
      m2 = (MID * this.detail) ** 2;
    all.forEach((b) => b.begin());
    for (let i = 0; i < d.length; i += TREE_FLOATS) {
      const sp = this.species[d[i + 4]],
        k = d[i + 3];
      s.center.set(d[i], d[i + 1] + sp.height * 0.5 * k, d[i + 2]);
      s.radius = sp.extent * k;
      if (!frustum.intersectsSphere(s)) continue;
      const q = Math.max(0, p.distanceTo(s.center) - s.radius * 0.6) ** 2;
      (q < n2 ? this.lod0[d[i + 4]] : q < m2 ? this.lod1[d[i + 4]] : this.far).add(
        d[i],
        d[i + 1],
        d[i + 2],
        k,
        d[i + 4],
        d[i + 5],
        d[i + 6],
      );
    }
    const r2 = (SHRUBS * this.detail) ** 2;
    for (const l of tiles.leaves.values())
      for (let i = 0; i < l.shrubs.length; i += 4) {
        const x = l.shrubs[i],
          y = l.shrubs[i + 1],
          z = l.shrubs[i + 2],
          k = l.shrubs[i + 3],
          q = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
        if (q > r2) continue;
        s.center.set(x, y + 0.4, z);
        s.radius = k;
        if (frustum.intersectsSphere(s))
          this.shrub.add(x, y, z, k * Math.min(1, (1 - q / r2) * 4), 5, x * 7.1, Math.abs(z * 3.7) % 1);
      }
    all.forEach((b) => b.end());
  }
  /** Near cascade casts from the light mesh, far cascade from the baked view that faces the sun. */
  casters(cascade: 0 | 1, touches: (x: number, y: number, z: number, r: number) => boolean) {
    const out = cascade ? [this.cast1] : this.cast0,
      d = this.data;
    out.forEach((b) => b.begin());
    for (let i = 0; i < d.length; i += TREE_FLOATS) {
      const sp = this.species[d[i + 4]],
        k = d[i + 3];
      if (touches(d[i], d[i + 1] + sp.height * 0.5 * k, d[i + 2], sp.extent * k))
        out[cascade ? 0 : d[i + 4]].add(d[i], d[i + 1], d[i + 2], k, d[i + 4], d[i + 5], d[i + 6]);
    }
    out.forEach((b) => b.end());
  }
}
