import * as THREE from 'three';
import {
  GROUND_KIND_TEX,
  GROUND_TEX,
  LEAF,
  LEVELS,
  posStep,
  sdfRange,
  tileOrigin,
  tileSize,
  WORLD,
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
  /** Chosen for this view, in view last frame, and how far it has faded in (0 to 1). */
  chosen: boolean;
  seen: boolean;
  fade: number;
  shadow?: THREE.Mesh;
  tex?: THREE.DataTexture;
  kinds?: THREE.DataTexture;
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
  /** One byte a square metre, row-major: 1 where the ground is road or paving, 0 on grass and beds. */
  hard?: Uint8Array;
  /** How much sky the ground sees, 0 to 255 a square metre: low under roofs and crowns. */
  sky?: Uint8Array;
}

/** Seconds a swap between two levels of detail takes. */
const FADE = 0.35;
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
  /** Bounds of every tile that has arrived, in order, so shadows know what changed since they were drawn. */
  readonly arrivals: THREE.Box3[] = [];
  /** A swap between levels is under way: keep drawing frames. */
  fading = false;
  private eye = new THREE.Vector3(1e9, 0, 0);
  private time = 0;
  private want: { n: Node; d: number }[] = [];
  private curPos = new THREE.Vector3();
  private curFrustum: THREE.Frustum | null = null;
  private curScale = 1;
  private curFar = 1e9;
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
      const key = `${e.l}-${e.x}-${e.z}`,
        [x0, z0, x1, z1] = e.b;
      this.nodes.set(key, {
        e,
        key,
        box: new THREE.Box3(new THREE.Vector3(x0, e.y0, z0), new THREE.Vector3(x1, e.y1, z1)),
        kids: [],
        state: 'idle',
        chosen: false,
        seen: false,
        fade: 0,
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
  private static readonly byDist = (a: { d: number }, b: { d: number }) => a.d - b.d;
  private readonly visit = (n: Node) => {
    const pos = this.curPos,
      frustum = this.curFrustum!,
      d = n.box.distanceToPoint(pos);
    n.used = this.frame;
    if (n.state === 'idle') this.want.push({ n, d: d - n.e.l * 1e4 });
    const refine = REFINE[n.e.l] * this.curScale;
    if (n.kids.length && d < refine && d <= this.curFar) {
      // Tiles out of view are fetched only when close enough to matter on the next turn of the head.
      const near = refine * 0.4;
      let whole = true;
      for (let i = 0; i < n.kids.length; i++) {
        const k = n.kids[i];
        k.used = this.frame;
        if (k.state === 'ready') continue;
        const seen = frustum.intersectsBox(k.box),
          kd = k.box.distanceToPoint(pos);
        if (seen) whole = false;
        if (k.state === 'idle' && (seen || kd < near)) this.want.push({ n: k, d: kd + (seen ? 0 : 500) });
      }
      if (whole) {
        for (let i = 0; i < n.kids.length; i++) {
          const k = n.kids[i];
          if (k.state === 'ready') this.visit(k);
        }
        return;
      }
    }
    n.chosen = n.state === 'ready';
  };
  /** Choose what to draw for this camera; ask for what is missing, nearest first. */
  update(cam: THREE.PerspectiveCamera, frustum: THREE.Frustum) {
    this.frame++;
    this.want.length = 0;
    this.curPos.copy(cam.position);
    this.curFrustum = frustum;
    // Tighten LOD refinement distances on low/medium detail while keeping detail === 1 unchanged.
    this.curScale = this.detail < 1 ? Math.pow(this.detail, 1.35) : this.detail;
    this.curFar = cam.far;
    for (const n of this.nodes.values()) n.chosen = false;
    for (let i = 0; i < this.roots.length; i++) this.visit(this.roots[i]);
    this.blend(cam.position, frustum, cam.far);
    if (this.want.length) {
      this.want.sort(Tiles.byDist);
      for (let i = 0; i < this.want.length; i++) {
        if (this.inflight >= 6) break;
        this.request(this.want[i].n);
      }
    }
    this.evict();
  }
  /**
   * Fade between levels with complementary MSAA coverage masks (see `cover`), which costs the shaders nothing. Tiles
   * that were out of view, and every tile after a jump, change at once.
   */
  private blend(eye: THREE.Vector3, frustum: THREE.Frustum, far: number) {
    const now = performance.now(),
      step = Math.min(0.1, (now - this.time) / 1000) / FADE,
      jump = this.eye.distanceTo(eye) > 60;
    this.time = now;
    this.eye.copy(eye);
    this.fading = false;
    for (const n of this.nodes.values()) {
      if (!n.group) continue;
      const seen = frustum.intersectsBox(n.box) && n.box.distanceToPoint(eye) <= far,
        goal = n.chosen ? 1 : 0;
      // A coarse tile that returns because a finer one is missing has nothing under it to blend with.
      let hole = false;
      if (n.chosen) {
        for (let i = 0; i < n.kids.length; i++) {
          if (n.kids[i].state !== 'ready') {
            hole = true;
            break;
          }
        }
      }
      if (jump || !n.seen || !seen || hole) n.fade = goal;
      else n.fade = goal ? Math.min(1, n.fade + step) : Math.max(0, n.fade - step);
      n.seen = seen;
      n.group.visible = seen && n.fade > 0;
      if (n.group.visible && n.fade < 1) this.fading = true;
    }
  }
  /** Odd levels take the inverted mask, so a tile and the one replacing it always fill every sample between them. */
  private cover(n: Node, mesh: THREE.Mesh) {
    mesh.onBeforeRender = (r) => {
      if (n.fade >= 1) return;
      const gl = r.getContext();
      gl.enable(gl.SAMPLE_COVERAGE);
      if (n.e.l % 2) gl.sampleCoverage(1 - n.fade, true);
      else gl.sampleCoverage(n.fade, false);
    };
    mesh.onAfterRender = (r) => {
      if (n.fade < 1) r.getContext().disable(r.getContext().SAMPLE_COVERAGE);
    };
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
    return did;
  }
  private attach(n: Node, d: TileData) {
    n.mb =
      [d.solid, d.ground].reduce(
        (s, m) => s + (m ? m.pos.byteLength + m.nrm.byteLength + m.col.byteLength + m.idx.byteLength : 0),
        (d.tex.byteLength * 4) / 3 + d.kinds.byteLength,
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
    // The texture drops its CPU copy on upload, so keep what footsteps need.
    let hard: Uint8Array | undefined, sky: Uint8Array | undefined;
    if (l === 0) {
      hard = new Uint8Array(LEAF * LEAF);
      sky = new Uint8Array(LEAF * LEAF);
      for (let j = 0; j < LEAF; j++)
        for (let i = 0; i < LEAF; i++) {
          const at = (v: number) => Math.round(((v + 0.5) / LEAF) * (GROUND_TEX - 1)),
            o = (at(j) * GROUND_TEX + at(i)) * 4;
          hard[j * LEAF + i] = d.tex[o] > 127 || d.tex[o + 1] > 127 ? 1 : 0;
          sky[j * LEAF + i] = d.tex[o + 3];
        }
    }
    n.tex = new THREE.DataTexture(d.tex, GROUND_TEX, GROUND_TEX);
    n.tex.magFilter = THREE.LinearFilter;
    n.tex.minFilter = THREE.LinearMipmapLinearFilter;
    n.tex.generateMipmaps = true;
    n.tex.anisotropy = 4;
    n.tex.needsUpdate = true;
    n.tex.onUpdate = () => {
      n.tex!.image.data = null as never;
    };
    n.kinds = new THREE.DataTexture(d.kinds, GROUND_KIND_TEX, GROUND_KIND_TEX, THREE.RGFormat);
    n.kinds.needsUpdate = true;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const k = new THREE.Mesh(geo, m);
      k.frustumCulled = false;
      k.matrixAutoUpdate = false;
      g.add(k);
      k.updateMatrixWorld(true);
      this.cover(n, k);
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
    add(geometry(d.ground), M.ground(n.tex, n.kinds, ox, oz, s, sdfRange(l)));
    if (d.collision && d.shrubs) this.leaves.set(n.key, { ix: x, iz: z, collision: d.collision, shrubs: d.shrubs, hard, sky });
    n.group = g;
    n.state = 'ready';
    n.fade = 0;
    n.seen = l < LEVELS - 1; // a tile seen "last frame" fades in over the one it replaces
    this.arrivals.push(n.box);
    g.visible = false;
    this.scene.add(g);
  }
  private evict() {
    if (this.cost.gpuMB <= this.budgetMB) return;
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
      n.kinds!.dispose();
      this.scene.remove(n.group!);
      if (n.shadow) this.shadowScene.remove(n.shadow);
      this.cost.gpuMB -= n.mb!;
      this.leaves.delete(n.key);
      Object.assign(n, { state: 'idle', group: undefined, shadow: undefined, tex: undefined, kinds: undefined });
    }
  }
  /** Shadow casters for one cascade: the finest loaded tiles no finer than `level` touching the box. */
  casters(level: number, touches: (b: THREE.Box3) => boolean): { mesh: THREE.Mesh; tris: number }[] {
    const out: { mesh: THREE.Mesh; tris: number }[] = [];
    const visit = (n: Node) => {
      const kids = n.e.l > level ? n.kids.filter((k) => touches(k.box)) : [];
      if (kids.length && kids.every((k) => k.state === 'ready')) kids.forEach(visit);
      else if (n.shadow) out.push({ mesh: n.shadow, tris: n.e.tris });
    };
    this.roots.filter((n) => touches(n.box)).forEach(visit);
    return out;
  }
  /** Mean sky seen by the ground in the 20 m ahead, 0 to 1: what a camera held here would set its exposure by. */
  openness(x: number, z: number, dir: { x: number; z: number }, daylight: (x: number, z: number) => number): number {
    const turn = Math.atan2(dir.z, dir.x);
    let sum = 0,
      n = 0;
    for (const r of [1.5, 4, 8, 13, 20])
      for (const a of [-0.45, 0, 0.45]) {
        const px = x + r * Math.cos(turn + a),
          pz = z + r * Math.sin(turn + a),
          u = (px - WORLD.minX) / LEAF,
          v = (pz - WORLD.minZ) / LEAF,
          l = this.leaves.get(`0-${Math.floor(u)}-${Math.floor(v)}`);
        if (!l?.sky) continue;
        sum += (l.sky[Math.floor((v % 1) * LEAF) * LEAF + Math.floor((u % 1) * LEAF)] / 255) * daylight(px, pz);
        n++;
      }
    return n ? sum / n : 1;
  }
  get rootsReady() {
    return this.roots.every((r) => r.state === 'ready');
  }
}
