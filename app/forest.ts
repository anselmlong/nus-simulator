import * as THREE from 'three';
import { IMPOSTOR, LEAF, TREE_FLOATS, tileOrigin } from '../shared/format.ts';
import { PLANT_FLOATS, PLANTS, TREE_SPECIES, treeExtent } from '../shared/flora.ts';
import * as M from './materials.ts';
import { PLANT_FAR } from './shaders.ts';
import { geometry, type Tiles } from './tiles.ts';
import type { MeshData } from './worker.ts';

/** Metres at which the full mesh gives way to the light one, that to the baked view, and where low plants end. */
const NEAR = 40,
  MID = 125,
  PLANT = 62;
/** Trees farther off than this cast their shadow from a baked view: at the shadow map's texel size it looks the same. */
const CAST_MESH = 32;
/** Height of the far stand-in against each kind of plant at the same size. */
const STAND_IN = PLANTS.map((k) => ({ mound: 0.62, hedge: 0, fern: 0.55, strap: 0.7, bush: 1 })[k]),
  HEDGE = PLANTS.indexOf('hedge');
/** Light-mesh triangles within MID all round the camera. Past this, in dense wood, the switches come nearer. */
const DENSE = 700_000;
/** The light mesh starts to fade in this far before NEAR, as in treeVert. */
const NEAR_BAND = 7;
/** Spatial chunk size for static distant tree impostors, metres. */
const FAR_CELL = 240;

export interface FarChunk {
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  cx: number;
  cz: number;
  radius: number;
}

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
    if (this.n === 0) return;
    this.a.clearUpdateRanges();
    this.a.addUpdateRange(0, this.n * 4);
    this.a.needsUpdate = true;
    this.b.clearUpdateRanges();
    this.b.addUpdateRange(0, this.n * 4);
    this.b.needsUpdate = true;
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
  readonly farChunks: FarChunk[] = [];
  private farCy: number[] = [];
  private flatChunks: THREE.Mesh[] = [];
  private data: Float32Array;
  private grid: TreeGrid;
  private extent = TREE_SPECIES.map((s) => treeExtent(s, IMPOSTOR.el));
  private lod0: Batch[] = [];
  private lod1: Batch[] = [];
  private plants: Batch[];
  private plantsFar: Batch;
  private dynamicBatches: Batch[];
  private cast: Batch[] = [];
  private castFlat: Batch;
  private castBatches: Batch[];
  private light: number[];
  private eye = new THREE.Vector3();
  private sphere = new THREE.Sphere();
  private lastCamPos = new THREE.Vector3(1e9, 0, 0);
  private lastCamDir = new THREE.Vector3(0, 0, 0);
  private tmpCamDir = new THREE.Vector3();
  private lastDetail = -1;
  private lastLeafCount = -1;
  private lastFar = -1;
  private lastCrowdPos = new THREE.Vector3(1e9, 0, 0);
  private cachedCrowding = 1;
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
    this.light = TREE_SPECIES.map((_, k) => geos[k * 2 + 1].index!.count / 3);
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
    this.plantsFar = new Batch(geos[TREE_SPECIES.length * 2 + PLANTS.length], M.tree, 12000);
    this.dynamicBatches = [...this.lod0, ...this.lod1, ...this.plants, this.plantsFar];
    for (let i = 0; i < this.plants.length; i++) this.scene.add(this.plants[i].mesh);
    this.scene.add(this.plantsFar.mesh);

    // Partition distant impostors into static 240 m × 240 m chunks so frustum and far-plane culling skip off-screen campus quadrants.
    const farQuad = quad();
    const cells = new Map<number, number[]>();
    for (let i = 0; i < data.length; i += TREE_FLOATS) {
      const k = Math.floor(data[i] / FAR_CELL) * 4096 + Math.floor(data[i + 2] / FAR_CELL);
      const list = cells.get(k);
      if (list) list.push(i);
      else cells.set(k, [i]);
    }
    for (const ids of cells.values()) {
      const n = ids.length;
      const a = new Float32Array(n * 4);
      const b = new Float32Array(n * 4);
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      for (let j = 0; j < n; j++) {
        const i = ids[j],
          o = j * 4,
          x = data[i],
          y = data[i + 1],
          z = data[i + 2],
          s = data[i + 3],
          sp = data[i + 4],
          cy = y + TREE_SPECIES[sp].height * 0.5 * s,
          r = this.extent[sp] * Math.SQRT2 * s;
        a[o] = x;
        a[o + 1] = y;
        a[o + 2] = z;
        a[o + 3] = s;
        b[o] = sp;
        b[o + 1] = data[i + 5];
        b[o + 2] = data[i + 6];
        b[o + 3] = 0;
        if (x - r < minX) minX = x - r;
        if (x + r > maxX) maxX = x + r;
        if (cy - r < minY) minY = cy - r;
        if (cy + r > maxY) maxY = cy + r;
        if (z - r < minZ) minZ = z - r;
        if (z + r > maxZ) maxZ = z + r;
      }
      const cx = (minX + maxX) * 0.5,
        cy = (minY + maxY) * 0.5,
        cz = (minZ + maxZ) * 0.5;
      let radius = 0;
      for (let j = 0; j < n; j++) {
        const i = ids[j],
          s = data[i + 3],
          sp = data[i + 4],
          tcy = data[i + 1] + TREE_SPECIES[sp].height * 0.5 * s,
          r = this.extent[sp] * Math.SQRT2 * s,
          dist = Math.hypot(data[i] - cx, tcy - cy, data[i + 2] - cz) + r;
        if (dist > radius) radius = dist;
      }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('aQuad', farQuad.attributes.aQuad);
      g.setIndex(farQuad.index);
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
      g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
      g.instanceCount = n;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
      const mesh = new THREE.Mesh(g, M.impostor);
      mesh.frustumCulled = true;
      const shadowMesh = new THREE.Mesh(g, M.impostorDepth);
      shadowMesh.frustumCulled = true;
      const flatMesh = new THREE.Mesh(g, M.impostorDepth);
      flatMesh.frustumCulled = true;
      flatMesh.visible = false;
      this.scene.add(mesh);
      this.shadow1.add(shadowMesh);
      this.shadow0.add(flatMesh);
      this.farChunks.push({ mesh, shadowMesh, cx, cz, radius });
      this.farCy.push(cy);
      this.flatChunks.push(flatMesh);
    }

    this.castFlat = new Batch(farQuad, M.impostorDepth, data.length / TREE_FLOATS);
    this.castBatches = [...this.cast, this.castFlat];
    this.shadow0.add(this.castFlat.mesh);
  }
  private put(b: Batch, i: number, role: number) {
    const d = this.data;
    b.add(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], role);
  }
  /** Depends on place alone, never on heading, so turning on the spot changes nothing. */
  private crowding(p: THREE.Vector3): number {
    const d = this.data,
      reach = MID * this.detail;
    let tris = 0;
    this.grid.each(p.x, p.z, reach, (i) => {
      const q = Math.hypot(d[i] - p.x, d[i + 1] - p.y, d[i + 2] - p.z);
      if (q < reach) tris += this.light[d[i + 4]] * Math.min(1, (reach - q) / 20);
    });
    return Math.max(0.5, Math.min(1, Math.sqrt(DENSE / Math.max(1, tris))));
  }
  /** Daylight left on the ground here: about a third under a crown or in its shadow, whole in the open. */
  daylight(x: number, z: number): number {
    const d = this.data;
    let open = 1;
    this.grid.each(x, z, 14, (i) => {
      const t = TREE_SPECIES[d[i + 4]],
        k = d[i + 3],
        r = t.radius * k * 0.9,
        // The shadow lies this far from the stem.
        cast = (t.height * k * 0.65) / M.SUN_DIR.y,
        dx = x - d[i],
        dz = z - d[i + 2];
      if (Math.min(Math.hypot(dx, dz), Math.hypot(dx + M.SUN_DIR.x * cast, dz + M.SUN_DIR.z * cast)) < r) open = 0.35;
    });
    return open;
  }
  update(cam: THREE.PerspectiveCamera, frustum: THREE.Frustum, tiles: Tiles) {
    const p = cam.position;
    this.eye.copy(p);
    cam.getWorldDirection(this.tmpCamDir);

    const moved = p.distanceToSquared(this.lastCamPos) > 2.25;
    const turned = this.tmpCamDir.dot(this.lastCamDir) < 0.9985;
    const leavesChanged = tiles.leaves.size !== this.lastLeafCount;
    const detailChanged = this.detail !== this.lastDetail;
    const farChanged = cam.far !== this.lastFar;

    // Distance-cull far impostor chunks against cam.far so low/medium draw distances skip distant campus quadrants.
    if (moved || farChanged) {
      const far = cam.far;
      for (let i = 0; i < this.farChunks.length; i++) {
        const c = this.farChunks[i];
        const dx = c.cx - p.x,
          dy = this.farCy[i] - p.y,
          dz = c.cz - p.z,
          lim = far + c.radius + 4;
        c.mesh.visible = dx * dx + dy * dy + dz * dz <= lim * lim;
      }
    }

    if (!moved && !turned && !leavesChanged && !detailChanged && !farChanged) return;

    if (detailChanged || p.distanceToSquared(this.lastCrowdPos) > 64) {
      this.cachedCrowding = this.crowding(p);
      this.lastCrowdPos.copy(p);
    }
    this.lastCamPos.copy(p);
    this.lastCamDir.copy(this.tmpCamDir);
    this.lastDetail = this.detail;
    this.lastLeafCount = tiles.leaves.size;
    this.lastFar = cam.far;

    const all = this.dynamicBatches,
      d = this.data,
      s = this.sphere,
      k = this.detail * this.cachedCrowding,
      near = NEAR * k,
      mid = MID * k,
      reach = PLANT * this.detail,
      end = reach * PLANT_FAR;
    M.shared.uReach.value.set(near, mid, reach);
    for (let i = 0; i < all.length; i++) all[i].begin();
    this.grid.each(p.x, p.z, mid + 14, (i) => {
      const sp = d[i + 4],
        t = TREE_SPECIES[sp],
        sc = d[i + 3];
      s.center.set(d[i], d[i + 1] + t.height * 0.5 * sc, d[i + 2]);
      s.radius = this.extent[sp] * 1.25 * sc + 4;
      const q = p.distanceTo(s.center) - t.radius * 0.6 * sc;
      if (q > mid + 2 || !frustum.intersectsSphere(s)) return;
      if (q < near + 2) this.put(this.lod0[sp], i, 0);
      if (q > near - NEAR_BAND - 2) this.put(this.lod1[sp], i, 1);
    });
    for (const l of tiles.leaves.values()) {
      const [x, z] = tileOrigin(0, l.ix, l.iz);
      if (Math.max(x - p.x, p.x - x - LEAF, z - p.z, p.z - z - LEAF) > end + 2) continue;
      const g = l.shrubs;
      for (let i = 0; i < g.length; i += PLANT_FLOATS) {
        s.center.set(g[i], g[i + 1] + 0.4, g[i + 2]);
        const q = s.center.distanceTo(p);
        if (q > end + 2) continue;
        s.radius = g[i + 3] * 1.75 + 4;
        if (!frustum.intersectsSphere(s)) continue;
        if (q < reach + 2) this.plants[g[i + 4]].add(g[i], g[i + 1], g[i + 2], g[i + 3], 0, g[i + 5], g[i + 6], 2);
        // A clipped hedge has a solid heart of its own, so it needs no stand-in.
        if (q > reach * 0.65 - 2 && g[i + 4] !== HEDGE)
          this.plantsFar.add(g[i], g[i + 1], g[i + 2], g[i + 3] * STAND_IN[g[i + 4]], 0, g[i + 5], g[i + 6], 3);
      }
    }
    for (let i = 0; i < all.length; i++) all[i].end();
  }
  /** Near cascade: the light mesh close by, baked views facing the sun beyond. Far cascade: baked views only. */
  casters(
    cascade: 0 | 1,
    centre: THREE.Vector3,
    half: number,
    touches: (x: number, y: number, z: number, r: number) => boolean,
  ) {
    if (cascade) return;
    const wide = half > 150,
      d = this.data,
      e = this.eye;
    for (let k = 0; k < this.flatChunks.length; k++) {
      const c = this.farChunks[k];
      this.flatChunks[k].visible = wide && touches(c.cx, this.farCy[k], c.cz, c.radius);
    }
    const all = this.castBatches;
    for (let i = 0; i < all.length; i++) all[i].begin();
    if (!wide) {
      // Account for the sun elevation (~45°) stretching the orthographic footprint horizontally beyond `half`.
      this.grid.each(centre.x, centre.z, half * 1.5 + 32, (i) => {
        const sp = d[i + 4],
          k = d[i + 3];
        if (!touches(d[i], d[i + 1] + TREE_SPECIES[sp].height * 0.5 * k, d[i + 2], this.extent[sp] * k)) return;
        const near = Math.hypot(d[i] - e.x, d[i + 1] - e.y, d[i + 2] - e.z) < CAST_MESH;
        this.put(near ? this.cast[sp] : this.castFlat, i, 1);
      });
    }
    for (let i = 0; i < all.length; i++) all[i].end();
  }
}
