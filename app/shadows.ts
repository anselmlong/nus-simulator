import * as THREE from 'three';
import type { Forest } from './forest.ts';
import { shared, SUN_DIR } from './materials.ts';
import type { Tiles } from './tiles.ts';

/** Triangles drawn into a shadow map per frame, so a redraw is spread over frames instead of stalling one. */
const SLICE = 220_000;
/** While tiles are still streaming, a cascade is refreshed at most this often, milliseconds. */
const EVERY = 700;

interface Cascade {
  depth: THREE.DepthTexture;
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
  private c: [Cascade, Cascade];
  private target: THREE.WebGLRenderTarget;
  private spare: THREE.DepthTexture;
  private cam = new THREE.OrthographicCamera();
  private frustum = new THREE.Frustum();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private job: Job | null = null;
  private size: number;
  constructor(phone = false) {
    this.size = phone ? 1024 : 2048;
    const cascade = (): Cascade => ({
      depth: this.map(),
      centre: new THREE.Vector3(1e9, 0, 0),
      half: 0,
      seen: 0,
      at: -1e9,
      calls: 0,
      tris: 0,
    });
    this.c = [cascade(), cascade()];
    this.spare = this.map();
    // three needs a colour buffer; one small-format buffer serves all three depth maps.
    this.target = new THREE.WebGLRenderTarget(this.size, this.size, {
      depthTexture: this.spare,
      format: THREE.RedFormat,
      generateMipmaps: false,
    });
    shared.uShadowTexel.value.setScalar(1 / this.size);
    this.right.crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
    this.up.crossVectors(SUN_DIR, this.right);
  }
  private map() {
    const d = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedShortType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    return d;
  }
  get last() {
    return { calls: this.c[0].calls + this.c[1].calls, triangles: this.c[0].tris + this.c[1].tris };
  }
  /** A map is still being built: keep drawing frames. */
  get busy() {
    return this.job !== null;
  }
  private drew = false;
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
    if (!this.job) {
      for (const i of [0, 1] as const) {
        const c = this.c[i],
          half = i ? 620 : above < 14 ? 72 : above < 45 ? 110 : 190,
          ahead = i ? 260 : Math.min(half * 0.62, 24 + above * 1.3),
          flat = Math.hypot(dir.x, dir.z) || 1,
          t = new THREE.Vector3(eye.x + (dir.x / flat) * ahead, eye.y - above, eye.z + (dir.z / flat) * ahead),
          drift = c.centre.distanceTo(t);
        const moved = drift > half * (i ? 0.3 : 0.16) || c.half !== half,
          stale =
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
    if (this.job) this.slice(r, forest, SLICE);
    return this.drew;
  }
  /** Did any tile that arrived since the last redraw land inside this cascade? */
  private touched(c: Cascade, arrivals: readonly THREE.Box3[]): boolean {
    const hit = arrivals.slice(c.seen).some((b) => b.distanceToPoint(c.centre) < c.half * 1.5);
    if (!hit) c.seen = arrivals.length;
    return hit;
  }
  private begin(i: 0 | 1, centre: THREE.Vector3, half: number, tiles: Tiles, forest: Forest) {
    // Snap to whole texels so edges do not crawl when the map is re-centred.
    const texel = (2 * half) / this.size,
      depth = half + 260,
      p = new THREE.Vector3()
        .addScaledVector(this.right, Math.round(centre.dot(this.right) / texel) * texel)
        .addScaledVector(this.up, Math.round(centre.dot(this.up) / texel) * texel)
        .addScaledVector(SUN_DIR, centre.dot(SUN_DIR) + depth),
      cam = this.cam;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 0, far: depth * 2 });
    cam.position.copy(p);
    cam.up.copy(this.up);
    cam.lookAt(p.clone().sub(SUN_DIR));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const pv = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      f = this.frustum.setFromProjectionMatrix(pv),
      s = new THREE.Sphere();
    const queue = tiles.casters(i ? 3 : half > 80 ? 1 : 0, (b) => f.intersectsBox(b));
    forest.casters(i, half, (x, y, z, q) => f.intersectsSphere(s.set(s.center.set(x, y, z), q)));
    this.job = {
      i,
      centre: centre.clone(),
      half,
      seen: tiles.arrivals.length,
      matrix: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pv),
      range: depth * 2,
      queue,
      calls: 0,
      tris: 0,
    };
    this.scene = tiles.shadowScene;
    this.fresh = true;
  }
  private scene: THREE.Scene | null = null;
  private fresh = false;
  private slice(r: THREE.WebGLRenderer, forest: Forest, budget: number) {
    this.drew = true;
    const j = this.job!,
      scene = this.scene!,
      from = { calls: r.info.render.calls, tris: r.info.render.triangles };
    this.target.depthTexture = this.spare;
    r.setRenderTarget(this.target);
    if (this.fresh) r.clear(true, true, false);
    this.fresh = false;
    const part: THREE.Mesh[] = [];
    for (let left = budget; j.queue.length && left > 0;) {
      const q = j.queue.pop()!;
      part.push(q.mesh);
      left -= q.tris;
    }
    if (part.length) {
      for (const m of scene.children) m.visible = false;
      for (const m of part) m.visible = true;
      r.render(scene, this.cam);
    }
    const done = !j.queue.length && (budget === Infinity || !part.length);
    if (done) r.render(j.i ? forest.shadow1 : forest.shadow0, this.cam);
    r.setRenderTarget(null);
    j.calls += r.info.render.calls - from.calls;
    j.tris += r.info.render.triangles - from.tris;
    if (!done) return;
    const c = this.c[j.i],
      old = c.depth;
    c.depth = this.spare;
    this.spare = old;
    Object.assign(c, { centre: j.centre, half: j.half, seen: j.seen, calls: j.calls, tris: j.tris });
    c.at = performance.now();
    (j.i ? shared.uShadow1 : shared.uShadow0).value = c.depth;
    (j.i ? shared.uShadowM1 : shared.uShadowM0).value.copy(j.matrix);
    // Bias in metres: about one and a half texels of slope, expressed in this map's depth range.
    shared.uShadowBias.value.setComponent(j.i, (0.05 + ((2 * j.half) / this.size) * 1.1) / j.range);
    this.job = null;
  }
}
