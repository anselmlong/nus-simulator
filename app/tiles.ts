import * as THREE from 'three';
import {
  GROUND_TEX,
  LEVELS,
  posStep,
  sdfRange,
  tileOrigin,
  tileSize,
  type Manifest,
  type NodeEntry,
} from '../shared/format.ts';
import type { Loader } from './loader.ts';
import * as M from './materials.ts';
import type { CollisionData, MeshData, TileData } from './worker.ts';

export function geometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('aPos', new THREE.BufferAttribute(d.pos, 4));
  g.setAttribute('aNrm', new THREE.BufferAttribute(d.nrm, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(d.col, 4, true));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  // The CPU copy is dropped once uploaded.
  for (const a of [...Object.values(g.attributes), g.index!])
    (a as THREE.BufferAttribute).onUpload(function (this: { array: unknown }) {
      this.array = new (d.idx.constructor as Uint16ArrayConstructor)(0);
    });
  return g;
}

interface Node {
  e: NodeEntry;
  key: string;
  box: THREE.Box3;
  kids: Node[];
  state: 'idle' | 'loading' | 'ready';
  group?: THREE.Group;
  shadow?: THREE.Mesh;
  tex?: THREE.DataTexture;
  collision?: CollisionData;
  shrubs?: Float32Array;
  used: number;
  mb?: number;
}
export interface LoadedLeaf {
  ix: number;
  iz: number;
  collision: CollisionData;
  shrubs: Float32Array;
}

/** Distance at which a node of each level gives way to its children, metres. */
const REFINE = [0, 170, 420, 1050];

export class Tiles {
  readonly scene = new THREE.Group();
  readonly shadowScene = new THREE.Scene();
  readonly leaves = new Map<string, LoadedLeaf>();
  private nodes = new Map<string, Node>();
  private roots: Node[] = [];
  private frame = 0;
  private ready: { n: Node; d: TileData }[] = [];
  /** Bumped whenever what could be drawn changes. */
  version = 0;
  detail = 1;
  /** Tiles out of view are freed, oldest first, while the GPU holds more than this. */
  budgetMB = 260;
  inflight = 0;
  /** What streaming has cost so far: compressed bytes, decode time in the workers, and bytes now held by the GPU. */
  readonly cost = { kb: 0, decodeMs: 0, tiles: 0, gpuMB: 0 };
  private loader: Loader;
  private base: string;
  constructor(m: Manifest, loader: Loader, base: string) {
    this.loader = loader;
    this.base = base;
    for (const e of m.nodes) {
      const [x, z] = tileOrigin(e.l, e.x, e.z),
        s = tileSize(e.l),
        key = `${e.l}-${e.x}-${e.z}`;
      this.nodes.set(key, {
        e,
        key,
        box: new THREE.Box3(new THREE.Vector3(x, e.y0, z), new THREE.Vector3(x + s, e.y1, z + s)),
        kids: [],
        state: 'idle',
        used: 0,
      });
    }
    for (const n of this.nodes.values())
      if (n.e.l === LEVELS - 1) this.roots.push(n);
      else if (n.e.l >= 0) {
        const p = this.nodes.get(`${n.e.l + 1}-${n.e.x >> 1}-${n.e.z >> 1}`);
        if (!p) throw new Error(`orphan tile ${n.key}`);
        p.kids.push(n);
      }
  }
  /** Choose what to draw for this camera; ask for what is missing, nearest first. */
  update(cam: THREE.PerspectiveCamera, frustum: THREE.Frustum) {
    this.frame++;
    const want: { n: Node; d: number }[] = [];
    for (const n of this.nodes.values()) if (n.group) n.group.visible = false;
    const visit = (n: Node) => {
      const d = n.box.distanceToPoint(cam.position),
        inView = frustum.intersectsBox(n.box);
      n.used = this.frame;
      if (n.state === 'idle') want.push({ n, d: d - n.e.l * 1e4 });
      if (n.kids.length && d < REFINE[n.e.l] * this.detail) {
        // Tiles out of view are fetched only when close enough to matter on the next turn of the head.
        const near = REFINE[n.e.l] * this.detail * 0.4;
        let whole = true;
        for (const k of n.kids) {
          if (k.state === 'ready') continue;
          const seen = frustum.intersectsBox(k.box),
            kd = k.box.distanceToPoint(cam.position);
          k.used = this.frame;
          if (seen) whole = false;
          if (k.state === 'idle' && (seen || kd < near)) want.push({ n: k, d: kd + (seen ? 0 : 500) });
        }
        if (whole) {
          for (const k of n.kids) if (k.state === 'ready') visit(k);
          return;
        }
      }
      if (n.group && inView) n.group.visible = true;
    };
    this.roots.forEach(visit);
    want.sort((a, b) => a.d - b.d);
    for (const { n } of want) {
      if (this.inflight >= 6) break;
      this.request(n);
    }
    this.evict();
  }
  private request(n: Node) {
    n.state = 'loading';
    this.inflight++;
    this.loader.load({ kind: 'tile', url: `${this.base}${n.key}.bin?v=${n.e.v}` }).then(
      (r) => {
        this.cost.kb += n.e.bytes / 1000;
        this.cost.decodeMs += r.ms!;
        this.cost.tiles++;
        this.ready.push({ n, d: r.tile! });
      },
      (e) => {
        this.inflight--;
        console.error(e);
        setTimeout(() => (n.state = 'idle'), 4000);
      },
    );
  }
  /** Upload at most a couple of decoded tiles per frame, so streaming never stalls movement. */
  pump(max = 2): boolean {
    let did = false;
    for (; max && this.ready.length; max--) {
      const { n, d } = this.ready.shift()!;
      this.attach(n, d);
      this.inflight--;
      did = true;
    }
    if (did) this.version++;
    return did;
  }
  private attach(n: Node, d: TileData) {
    n.mb =
      [d.solid, d.ground].reduce(
        (s, m) => s + (m ? m.pos.byteLength + m.nrm.byteLength + m.col.byteLength + m.idx.byteLength : 0),
        (d.tex.byteLength * 4) / 3,
      ) / 1e6;
    this.cost.gpuMB += n.mb;
    const { l, x, z } = n.e,
      [ox, oz] = tileOrigin(l, x, z),
      s = tileSize(l),
      step = posStep(l),
      g = new THREE.Group();
    g.position.set(ox + s / 2, 0, oz + s / 2);
    g.scale.setScalar(step);
    g.updateMatrixWorld(true);
    g.matrixAutoUpdate = false;
    n.tex = new THREE.DataTexture(d.tex, GROUND_TEX, GROUND_TEX);
    n.tex.magFilter = THREE.LinearFilter;
    n.tex.minFilter = THREE.LinearMipmapLinearFilter;
    n.tex.generateMipmaps = true;
    n.tex.anisotropy = 4;
    n.tex.needsUpdate = true;
    n.tex.onUpdate = () => {
      n.tex!.image.data = null as never;
    };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const k = new THREE.Mesh(geo, m);
      k.frustumCulled = false;
      k.matrixAutoUpdate = false;
      g.add(k);
      k.updateMatrixWorld(true);
      return k;
    };
    if (d.solid) {
      const geo = geometry(d.solid);
      add(geo, M.solid);
      n.shadow = new THREE.Mesh(geo, M.solidDepth);
      n.shadow.frustumCulled = false;
      n.shadow.matrixAutoUpdate = false;
      n.shadow.matrix.copy(g.matrixWorld);
      this.shadowScene.add(n.shadow);
    }
    add(geometry(d.ground), M.ground(n.tex, ox, oz, s, sdfRange(l)));
    if (d.collision && d.shrubs) this.leaves.set(n.key, { ix: x, iz: z, collision: d.collision, shrubs: d.shrubs });
    n.group = g;
    n.state = 'ready';
    g.visible = false;
    this.scene.add(g);
  }
  private evict() {
    const live = [...this.nodes.values()].filter(
      (n) => n.state === 'ready' && n.e.l < LEVELS - 1 && n.used < this.frame - 60,
    );
    live.sort((a, b) => a.used - b.used);
    for (const n of live) {
      if (this.cost.gpuMB <= this.budgetMB) return;
      n.group!.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material && m.material !== M.solid) (m.material as THREE.Material).dispose();
      });
      n.tex!.dispose();
      this.scene.remove(n.group!);
      if (n.shadow) this.shadowScene.remove(n.shadow);
      this.cost.gpuMB -= n.mb!;
      this.leaves.delete(n.key);
      Object.assign(n, { state: 'idle', group: undefined, shadow: undefined, tex: undefined });
    }
  }
  /** Shadow casters for one cascade: the finest loaded tiles no finer than `level` touching the box. */
  casters(level: number, touches: (b: THREE.Box3) => boolean) {
    for (const n of this.nodes.values()) if (n.shadow) n.shadow.visible = false;
    const visit = (n: Node) => {
      if (!touches(n.box)) return;
      if (n.e.l > level && n.kids.length && n.kids.every((k) => k.state === 'ready')) {
        n.kids.forEach(visit);
        return;
      }
      if (n.shadow) n.shadow.visible = true;
    };
    this.roots.forEach(visit);
  }
  get rootsReady() {
    return this.roots.every((r) => r.state === 'ready');
  }
}
