import * as THREE from 'three';
import type { Forest } from './forest.ts';
import { shared, SUN_DIR } from './materials.ts';
import type { Tiles } from './tiles.ts';

const SIZE = 2048;
/**
 * Nothing in the scene moves, so shadows are cached: each cascade is redrawn only when its centre drifts or a tile it
 * covers arrives. A frame with a still or slowly moving camera has no shadow pass at all.
 */
class Cascade {
  rt: THREE.WebGLRenderTarget;
  cam = new THREE.OrthographicCamera();
  centre = new THREE.Vector3(1e9, 0, 0);
  half = 0;
  version = -1;
  calls = 0;
  tris = 0;
  constructor() {
    const d = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, {
      depthTexture: d,
      format: THREE.RedFormat,
      generateMipmaps: false,
    });
  }
}
export class Shadows {
  private c = [new Cascade(), new Cascade()] as const;
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  constructor() {
    shared.uShadow0.value = this.c[0].rt.depthTexture;
    shared.uShadow1.value = this.c[1].rt.depthTexture;
    shared.uShadowTexel.value.setScalar(1 / SIZE);
    this.right.crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
    this.up.crossVectors(SUN_DIR, this.right);
  }
  get last() {
    return { calls: this.c[0].calls + this.c[1].calls, triangles: this.c[0].tris + this.c[1].tris };
  }
  /** Returns true when a cascade was redrawn. */
  update(
    r: THREE.WebGLRenderer,
    eye: THREE.Vector3,
    dir: THREE.Vector3,
    above: number,
    tiles: Tiles,
    forest: Forest,
    settled: boolean,
  ): boolean {
    let did = false;
    for (const i of [0, 1] as const) {
      const c = this.c[i],
        half = i ? 620 : above < 14 ? 72 : above < 45 ? 110 : 190,
        ahead = i ? 260 : Math.min(half * 0.62, 24 + above * 1.3),
        flat = Math.hypot(dir.x, dir.z) || 1;
      const t = new THREE.Vector3(eye.x + (dir.x / flat) * ahead, eye.y - above, eye.z + (dir.z / flat) * ahead);
      const drift = c.centre.distanceTo(t) > half * (i ? 0.3 : 0.16) || c.half !== half;
      if (!drift && (c.version === tiles.version || !settled)) continue;
      c.centre.copy(t);
      c.half = half;
      c.version = tiles.version;
      this.draw(r, c, i, tiles, forest);
      did = true;
    }
    return did;
  }
  private draw(r: THREE.WebGLRenderer, c: Cascade, i: 0 | 1, tiles: Tiles, forest: Forest) {
    // Snap to whole texels so edges do not crawl when the map is re-centred.
    const texel = (2 * c.half) / SIZE,
      u = Math.round(c.centre.dot(this.right) / texel) * texel,
      v = Math.round(c.centre.dot(this.up) / texel) * texel,
      w = c.centre.dot(SUN_DIR),
      depth = c.half + 260;
    const p = new THREE.Vector3()
      .addScaledVector(this.right, u)
      .addScaledVector(this.up, v)
      .addScaledVector(SUN_DIR, w + depth);
    Object.assign(c.cam, { left: -c.half, right: c.half, top: c.half, bottom: -c.half, near: 0, far: depth * 2 });
    c.cam.position.copy(p);
    c.cam.up.copy(this.up);
    c.cam.lookAt(p.clone().sub(SUN_DIR));
    c.cam.updateProjectionMatrix();
    c.cam.updateMatrixWorld(true);
    const m = new THREE.Matrix4()
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.cam.projectionMatrix)
      .multiply(c.cam.matrixWorldInverse);
    (i ? shared.uShadowM1 : shared.uShadowM0).value.copy(m);
    const f = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(c.cam.projectionMatrix, c.cam.matrixWorldInverse),
      ),
      s = new THREE.Sphere();
    tiles.casters(i ? 3 : c.half > 80 ? 1 : 0, (b) => f.intersectsBox(b));
    forest.casters(i, (x, y, z, q) => f.intersectsSphere(s.set(s.center.set(x, y, z), q)));
    const a = { calls: r.info.render.calls, tris: r.info.render.triangles },
      auto = r.autoClear;
    r.setRenderTarget(c.rt);
    r.autoClear = false;
    r.clear(true, true, false);
    r.render(tiles.shadowScene, c.cam);
    r.render(i ? forest.shadow1 : forest.shadow0, c.cam);
    r.setRenderTarget(null);
    r.autoClear = auto;
    c.calls = r.info.render.calls - a.calls;
    c.tris = r.info.render.triangles - a.tris;
  }
}
