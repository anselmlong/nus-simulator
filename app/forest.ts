import * as THREE from 'three';
import { IMPOSTOR, LEAF, TREE_FLOATS, tileOrigin } from '../shared/format.ts';
import { PLANT_FLOATS, PLANTS, TREE_SPECIES, treeExtent } from '../shared/flora.ts';
import * as M from './materials.ts';
import { geometry, type Tiles } from './tiles.ts';
import type { MeshData } from './worker.ts';

/** Metres at which the full mesh gives way to the light one, that to the baked view, and where low plants end. */
const NEAR = 40,
  MID = 125,
  PLANT = 62;
/** The light mesh starts to fade in this far before NEAR, as in treeVert. */
const NEAR_BAND = 7;

/** One instanced draw. iA: x y z scale. iB: species, yaw, tint, role (0 near mesh, 1 light mesh, 2 low plant). */
class Batch {
  readonly mesh: THREE.Mesh;
  n = 0;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private g = new THREE.InstancedBufferGeometry();
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
    for (const [k, v] of Object.entries(src.attributes)) this.g.setAttribute(k, v);
    this.g.setIndex(src.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const q of [this.a, this.b]) q.setUsage(THREE.DynamicDrawUsage);
    this.g.setAttribute('iA', this.a);
    this.g.setAttribute('iB', this.b);
    this.mesh = new THREE.Mesh(this.g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** The same instances through another material: the baked views and the shadows they cast. */
  twin(mat: THREE.Material) {
    const m = new THREE.Mesh(this.g, mat);
    m.frustumCulled = false;
    return m;
  }
  begin() {
    this.n = 0;
  }
  add(x: number, y: number, z: number, s: number, sp: number, yaw: number, tint: number, role: number) {
    const i = this.n * 4,
      a = this.a.array,
      b = this.b.array;
    if (i >= a.length) return;
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = z;
    a[i + 3] = s;
    b[i] = sp;
    b[i + 1] = yaw;
    b[i + 2] = tint;
    b[i + 3] = role;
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
const quad = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('aQuad', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

const CELL = 40;
/** Tree records by 40 m square, so a frame only looks at trees that could need a mesh. */
class TreeGrid {
  private cells = new Map<number, number[]>();
  constructor(d: Float32Array) {
    for (let i = 0; i < d.length; i += TREE_FLOATS) {
      const k = Math.floor(d[i] / CELL) * 4096 + Math.floor(d[i + 2] / CELL),
        l = this.cells.get(k);
      if (l) l.push(i);
      else this.cells.set(k, [i]);
    }
  }
  each(x: number, z: number, r: number, f: (i: number) => void) {
    for (let a = Math.floor((x - r) / CELL); a <= (x + r) / CELL; a++)
      for (let b = Math.floor((z - r) / CELL); b <= (z + r) / CELL; b++) this.cells.get(a * 4096 + b)?.forEach(f);
  }
}

export class Forest {
  readonly scene = new THREE.Group();
  readonly shadow0 = new THREE.Scene();
  readonly shadow1 = new THREE.Scene();
  private data: Float32Array;
  private grid: TreeGrid;
  private extent = TREE_SPECIES.map((s) => treeExtent(s, IMPOSTOR.el));
  private lod0: Batch[] = [];
  private lod1: Batch[] = [];
  private plants: Batch[];
  private cast: Batch[] = [];
  private flat: THREE.Mesh;
  private sphere = new THREE.Sphere();
  /** Scales every switch distance. */
  detail = 1;
  /** `meshes`: near and light mesh per species, then one per kind of plant. */
  constructor(data: Float32Array, meshes: MeshData[]) {
    this.data = data;
    this.grid = new TreeGrid(data);
    M.shared.uSpecies.value.forEach((v, i) => v.set(TREE_SPECIES[i].radius, TREE_SPECIES[i].height, this.extent[i], 0));
    const count = TREE_SPECIES.map(() => 0);
    for (let i = 4; i < data.length; i += TREE_FLOATS) count[data[i]]++;
    const geos = meshes.map(geometry);
    TREE_SPECIES.forEach((_, s) => {
      const near = new Batch(geos[s * 2], M.tree, Math.min(400, count[s])),
        light = new Batch(geos[s * 2 + 1], M.tree, count[s]),
        cast = new Batch(geos[s * 2 + 1], M.treeDepth, count[s]);
      this.lod0.push(near);
      this.lod1.push(light);
      this.cast.push(cast);
      this.scene.add(near.mesh, light.mesh);
      this.shadow0.add(cast.mesh);
    });
    this.plants = PLANTS.map((_, i) => new Batch(geos[TREE_SPECIES.length * 2 + i], M.tree, 6000));
    this.plants.forEach((b) => this.scene.add(b.mesh));
    // Every tree is in the distant draw all the time; the shader folds away the ones near enough to have a mesh.
    const far = new Batch(quad(), M.impostor, data.length / TREE_FLOATS);
    far.begin();
    for (let i = 0; i < data.length; i += TREE_FLOATS) this.put(far, i, 0);
    far.end();
    this.scene.add(far.mesh);
    this.shadow1.add(far.twin(M.impostorDepth));
    this.flat = far.twin(M.impostorDepth);
    this.shadow0.add(this.flat);
  }
  private put(b: Batch, i: number, role: number) {
    const d = this.data;
    b.add(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], role);
  }
  update(cam: THREE.PerspectiveCamera, frustum: THREE.Frustum, tiles: Tiles) {
    const all = [...this.lod0, ...this.lod1, ...this.plants],
      d = this.data,
      p = cam.position,
      s = this.sphere,
      near = NEAR * this.detail,
      mid = MID * this.detail,
      reach = PLANT * this.detail;
    M.shared.uReach.value.set(near, mid, reach);
    all.forEach((b) => b.begin());
    this.grid.each(p.x, p.z, mid + 12, (i) => {
      const sp = d[i + 4],
        t = TREE_SPECIES[sp],
        k = d[i + 3];
      s.center.set(d[i], d[i + 1] + t.height * 0.5 * k, d[i + 2]);
      s.radius = this.extent[sp] * 1.1 * k;
      const q = p.distanceTo(s.center) - t.radius * 0.6 * k;
      if (q > mid || !frustum.intersectsSphere(s)) return;
      if (q < near) this.put(this.lod0[sp], i, 0);
      if (q > near - NEAR_BAND) this.put(this.lod1[sp], i, 1);
    });
    for (const l of tiles.leaves.values()) {
      const [x, z] = tileOrigin(0, l.ix, l.iz);
      if (Math.max(x - p.x, p.x - x - LEAF, z - p.z, p.z - z - LEAF) > reach) continue;
      const g = l.shrubs;
      for (let i = 0; i < g.length; i += PLANT_FLOATS) {
        s.center.set(g[i], g[i + 1] + 0.4, g[i + 2]);
        if (s.center.distanceToSquared(p) > reach * reach) continue;
        s.radius = g[i + 3] * 1.2;
        if (frustum.intersectsSphere(s))
          this.plants[g[i + 4]].add(g[i], g[i + 1], g[i + 2], g[i + 3], 0, g[i + 5], g[i + 6], 2);
      }
    }
    all.forEach((b) => b.end());
  }
  /** Near cascade: the light mesh, or the baked view facing the sun once it covers a wide area. Far cascade: baked views. */
  casters(cascade: 0 | 1, half: number, touches: (x: number, y: number, z: number, r: number) => boolean) {
    if (cascade) return;
    const wide = half > 150,
      d = this.data;
    this.flat.visible = wide;
    this.cast.forEach((b) => b.begin());
    if (!wide)
      for (let i = 0; i < d.length; i += TREE_FLOATS) {
        const sp = d[i + 4],
          k = d[i + 3];
        if (touches(d[i], d[i + 1] + TREE_SPECIES[sp].height * 0.5 * k, d[i + 2], this.extent[sp] * k))
          this.put(this.cast[sp], i, 1);
      }
    this.cast.forEach((b) => b.end());
  }
}
