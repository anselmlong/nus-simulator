import * as THREE from 'three';
import type { Forest } from './forest.ts';
import { shared, SUN_DIR } from './materials.ts';
import type { Tiles } from './tiles.ts';

export type ShadowMode = 'off' | 'low' | 'high';

/** Triangles drawn into a shadow map per frame, so a redraw is spread over frames instead of stalling one. */
const SLICE_LOW = 80_000;
const SLICE_HIGH = 150_000;
/** While tiles are still streaming, a cascade is refreshed at most this often, milliseconds. */
const EVERY = 700;

interface Cascade {
  depth: THREE.DepthTexture | null;
  centre: THREE.Vector3;
  half: number;
  /** How many tile arrivals this map already contains. */
  seen: number;
  at: number;
  calls: number;
  tris: number;
}
interface Job {
  i: 0 | 1;
  centre: THREE.Vector3;
  half: number;
  seen: number;
  matrix: THREE.Matrix4;
  range: number;
  queue: { mesh: THREE.Mesh; tris: number }[];
  calls: number;
  tris: number;
}

/**
 * Nothing in the scene moves, so shadows are cached: a cascade is redrawn only when its centre drifts or a tile inside
 * it arrives. The new map is built off screen in slices and swapped in whole, on a texel grid that never shifts.
 */
export class Shadows {
  private _mode: ShadowMode = 'off';
  private c: [Cascade, Cascade];
  private target: THREE.WebGLRenderTarget | null = null;
  private spare: THREE.DepthTexture | null = null;
  private dummyDepth: THREE.DepthTexture;
  private dummyTarget: THREE.WebGLRenderTarget;
  private dummyPrimed = false;
  private cam = new THREE.OrthographicCamera();
  private frustum = new THREE.Frustum();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private job: Job | null = null;
  private activeJob: Job = {
    i: 0,
    centre: new THREE.Vector3(),
    half: 0,
    seen: 0,
    matrix: new THREE.Matrix4(),
    range: 1,
    queue: [],
    calls: 0,
    tris: 0,
  };
  private size = 0;
  private sliceBudget = SLICE_HIGH;
  private scene: THREE.Scene | null = null;
  private fresh = false;
  private drew = false;

  // Hoisted scratch fields to avoid per-frame heap allocations in update(), begin(), and slice().
  private tmpTarget = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpPv = new THREE.Matrix4();
  private tmpSphere = new THREE.Sphere();
  private tmpPart: THREE.Mesh[] = [];
  private tmpBiasMat = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  private readonly boxVisible = (b: THREE.Box3) => this.frustum.intersectsBox(b);
  private readonly sphereVisible = (x: number, y: number, z: number, q: number) =>
    this.frustum.intersectsSphere(this.tmpSphere.set(this.tmpSphere.center.set(x, y, z), q));

  constructor(modeOrPhone: ShadowMode | boolean = false) {
    const cascade = (): Cascade => ({
      depth: null,
      centre: new THREE.Vector3(1e9, 0, 0),
      half: 0,
      seen: 0,
      at: -1e9,
      calls: 0,
      tris: 0,
    });
    this.c = [cascade(), cascade()];
    this.dummyDepth = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
    this.dummyDepth.compareFunction = THREE.LessEqualCompare;
    this.dummyDepth.minFilter = this.dummyDepth.magFilter = THREE.LinearFilter;
    this.dummyTarget = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: this.dummyDepth,
      format: THREE.RedFormat,
      generateMipmaps: false,
    });
    this.right.crossVectors(this.tmpPos.set(0, 1, 0), SUN_DIR).normalize();
    this.up.crossVectors(SUN_DIR, this.right);
    const initialMode: ShadowMode =
      typeof modeOrPhone === 'boolean' ? (modeOrPhone ? 'low' : 'high') : modeOrPhone;
    this.applyMode(initialMode);
  }

  /** Allocate & clear the 1x1 depth texture once so WebGL2 sampler2DShadow uniforms are always valid, even before first cascade or when shadows are Off. */
  prime(r: THREE.WebGLRenderer): void {
    if (this.dummyPrimed) return;
    this.dummyPrimed = true;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.dummyTarget);
    r.clear(true, true, false);
    r.setRenderTarget(prev);
  }

  get mode(): ShadowMode {
    return this._mode;
  }

  setMode(mode: ShadowMode): void {
    if (mode === this._mode) return;
    this.applyMode(mode);
  }

  private applyMode(mode: ShadowMode): void {
    this.job = null;
    this.activeJob.queue.length = 0;
    this.tmpPart.length = 0;
    this.scene = null;
    this.fresh = false;
    this._mode = mode;

    for (let i = 0; i < 2; i++) {
      const cas = this.c[i];
      cas.centre.set(1e9, 0, 0);
      cas.half = 0;
      cas.seen = 0;
      cas.at = -1e9;
      cas.calls = 0;
      cas.tris = 0;
    }

    this.releaseResources();
    // Place both cascades out of bounds (e = 9.5 >= 0.5) so shaders skip PCF sampling immediately.
    shared.uShadowM0.value.set(0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 1);
    shared.uShadowM1.value.set(0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 1);

    if (mode === 'off') {
      this.size = 0;
      this.sliceBudget = 0;
      return;
    }

    this.size = mode === 'low' ? 1024 : 2048;
    this.sliceBudget = mode === 'low' ? SLICE_LOW : SLICE_HIGH;
    this.c[0].depth = this.map();
    this.c[1].depth = this.map();
    this.spare = this.map();
    // three needs a colour buffer; one small-format buffer serves all three depth maps.
    this.target = new THREE.WebGLRenderTarget(this.size, this.size, {
      depthTexture: this.spare,
      format: THREE.RedFormat,
      generateMipmaps: false,
    });
    shared.uShadowTexel.value.setScalar(1 / this.size);
  }

  private releaseResources(): void {
    if (this.target) {
      this.target.depthTexture = null;
      this.target.dispose();
      this.target = null;
    }
    for (let i = 0; i < 2; i++) {
      const depth = this.c[i].depth;
      if (depth) {
        depth.dispose();
        this.c[i].depth = null;
      }
    }
    if (this.spare) {
      this.spare.dispose();
      this.spare = null;
    }
    shared.uShadow0.value = this.dummyDepth;
    shared.uShadow1.value = this.dummyDepth;
  }

  private map(): THREE.DepthTexture {
    const d = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedShortType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    return d;
  }

  dispose(): void {
    this.job = null;
    this.activeJob.queue.length = 0;
    this.tmpPart.length = 0;
    this.scene = null;
    this.fresh = false;
    this.releaseResources();
    this.dummyTarget.depthTexture = null;
    this.dummyTarget.dispose();
    this.dummyDepth.dispose();
    shared.uShadow0.value = null;
    shared.uShadow1.value = null;
    shared.uShadowM0.value.set(0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 1);
    shared.uShadowM1.value.set(0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 1);
  }

  get last() {
    return { calls: this.c[0].calls + this.c[1].calls, triangles: this.c[0].tris + this.c[1].tris };
  }

  /** A map is still being built: keep drawing frames. */
  get busy() {
    return this.job !== null;
  }

  /** True when this frame spent time on a shadow map. */
  update(
    r: THREE.WebGLRenderer,
    eye: THREE.Vector3,
    dir: THREE.Vector3,
    above: number,
    tiles: Tiles,
    forest: Forest,
    settled: boolean,
  ): boolean {
    this.drew = false;
    if (!this.dummyPrimed) this.prime(r);
    if (this._mode === 'off') return false;
    if (!this.job) {
      const flat = Math.hypot(dir.x, dir.z) || 1;
      const dx = dir.x / flat;
      const dz = dir.z / flat;
      for (let idx = 0; idx < 2; idx++) {
        const i: 0 | 1 = idx === 0 ? 0 : 1;
        const c = this.c[i];
        const half = i ? 620 : above < 14 ? 72 : above < 45 ? 110 : 190;
        const ahead = i ? 260 : Math.min(half * 0.62, 24 + above * 1.3);
        const t = this.tmpTarget.set(eye.x + dx * ahead, eye.y - above, eye.z + dz * ahead);
        const drift = c.centre.distanceTo(t);
        const moved = drift > half * (i ? 0.42 : 0.24) || c.half !== half;
        const stale =
          c.seen < tiles.arrivals.length &&
          (settled || performance.now() - c.at > EVERY) &&
          this.touched(c, tiles.arrivals);
        if (!moved && !stale) continue;
        this.begin(i, t, half, tiles, forest);
        // With nothing useful on screen yet, or after a jump, a late shadow would look worse than a slow frame.
        const whole = c.half === 0 || drift > half * 1.5;
        while (this.job && whole) this.slice(r, forest, Infinity);
        if (!whole) break;
      }
    }
    if (this.job) this.slice(r, forest, this.sliceBudget);
    return this.drew;
  }

  /** Did any tile that arrived since the last redraw land inside this cascade? */
  private touched(c: Cascade, arrivals: readonly THREE.Box3[]): boolean {
    const maxD = c.half * 1.5;
    for (let k = c.seen; k < arrivals.length; k++) {
      if (arrivals[k].distanceToPoint(c.centre) < maxD) return true;
    }
    c.seen = arrivals.length;
    return false;
  }

  private begin(i: 0 | 1, centre: THREE.Vector3, half: number, tiles: Tiles, forest: Forest) {
    // Snap to whole texels so edges do not crawl when the map is re-centred.
    const texel = (2 * half) / this.size;
    const depth = half + 260;
    const p = this.tmpPos
      .set(0, 0, 0)
      .addScaledVector(this.right, Math.round(centre.dot(this.right) / texel) * texel)
      .addScaledVector(this.up, Math.round(centre.dot(this.up) / texel) * texel)
      .addScaledVector(SUN_DIR, centre.dot(SUN_DIR) + depth);
    const cam = this.cam;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 0;
    cam.far = depth * 2;
    cam.position.copy(p);
    cam.up.copy(this.up);
    cam.lookAt(this.tmpLook.copy(p).sub(SUN_DIR));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);

    const pv = this.tmpPv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(pv);
    const queue = tiles.casters(i ? 3 : half > 80 ? 1 : 0, this.boxVisible);
    forest.casters(i, centre, half, this.sphereVisible);
    if (i === 1) {
      const chunks = forest.farChunks;
      for (let k = 0; k < chunks.length; k++) {
        const chunk = chunks[k];
        const bs = chunk.shadowMesh.geometry.boundingSphere;
        chunk.shadowMesh.visible = bs ? this.frustum.intersectsSphere(bs) : true;
      }
    }

    const job = this.activeJob;
    job.i = i;
    job.centre.copy(centre);
    job.half = half;
    job.seen = tiles.arrivals.length;
    job.matrix.multiplyMatrices(this.tmpBiasMat, pv);
    job.range = depth * 2;
    job.queue = queue;
    job.calls = 0;
    job.tris = 0;
    this.job = job;
    this.scene = tiles.shadowScene;
    this.fresh = true;
  }

  private slice(r: THREE.WebGLRenderer, forest: Forest, budget: number) {
    if (!this.target || !this.spare) return;
    this.drew = true;
    const j = this.job!;
    const scene = this.scene!;
    const fromCalls = r.info.render.calls;
    const fromTris = r.info.render.triangles;
    this.target.depthTexture = this.spare;
    r.setRenderTarget(this.target);
    if (this.fresh) r.clear(true, true, false);
    this.fresh = false;

    const part = this.tmpPart;
    part.length = 0;
    for (let left = budget; j.queue.length && left > 0;) {
      const q = j.queue.pop()!;
      part.push(q.mesh);
      left -= q.tris;
    }
    if (part.length) {
      const children = scene.children;
      for (let k = 0; k < children.length; k++) children[k].visible = false;
      for (let k = 0; k < part.length; k++) part[k].visible = true;
      r.render(scene, this.cam);
    }
    const hadPart = part.length > 0;
    part.length = 0;
    const done = !j.queue.length && (budget === Infinity || !hadPart);
    if (done) r.render(j.i ? forest.shadow1 : forest.shadow0, this.cam);
    r.setRenderTarget(null);
    j.calls += r.info.render.calls - fromCalls;
    j.tris += r.info.render.triangles - fromTris;
    if (!done) return;

    const c = this.c[j.i];
    const old = c.depth;
    c.depth = this.spare;
    this.spare = old;
    c.centre.copy(j.centre);
    c.half = j.half;
    c.seen = j.seen;
    c.calls = j.calls;
    c.tris = j.tris;
    c.at = performance.now();
    (j.i ? shared.uShadow1 : shared.uShadow0).value = c.depth;
    (j.i ? shared.uShadowM1 : shared.uShadowM0).value.copy(j.matrix);
    // Bias in metres: about one and a half texels of slope, expressed in this map's depth range.
    shared.uShadowBias.value.setComponent(j.i, (0.05 + ((2 * j.half) / this.size) * 1.1) / j.range);
    j.queue.length = 0;
    this.job = null;
  }
}
