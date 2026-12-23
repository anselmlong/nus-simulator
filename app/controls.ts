import * as THREE from 'three';
import { Walk } from './walk.ts';

export type Mode = 'fly' | 'walk';
const EYE = 1.62;
/** Drag to look, keys or a second finger to move, wheel or pinch to go forward. Walking adds feet and walls. */
export class Controls {
  mode: Mode = 'fly';
  yaw = 0;
  pitch = 0;
  readonly pos = new THREE.Vector3();
  feet = 0;
  private vel = new THREE.Vector3();
  private keys = new Set<string>();
  private touch = new Map<number, { x: number; y: number }>();
  private push = new THREE.Vector2();
  private fall = 0;
  private walk: Walk;
  constructor(el: HTMLElement, walk: Walk) {
    this.walk = walk;
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
    window.addEventListener('keydown', (e) => {
      if (!typing(e)) this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => {
      this.touch.delete(e.pointerId);
      this.push.set(0, 0);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', (e) => {
      const p = this.touch.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      if (this.touch.size === 1) {
        const k = 2.2 / el.clientHeight;
        this.yaw += dx * k;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -1.45, 1.45);
      } else {
        // two fingers: slide to move, spread to go forward
        const o = [...this.touch].find(([id]) => id !== e.pointerId)![1],
          before = Math.hypot(p.x - o.x, p.y - o.y),
          after = Math.hypot(e.clientX - o.x, e.clientY - o.y),
          g = this.reach() / el.clientHeight;
        this.step((after - before) * g * 1.6 - (dy * g) / 2, (-dx * g) / 2);
      }
      p.x = e.clientX;
      p.y = e.clientY;
    });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.vel.addScaledVector(this.forward(), -e.deltaY * 0.012 * Math.min(6, this.reach() / 12));
      },
      { passive: false },
    );
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  forward() {
    return new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }
  private above() {
    return Math.max(2, this.pos.y - (this.walk.ground(this.pos.x, this.pos.z) ?? 0));
  }
  private reach() {
    return this.mode === 'walk' ? 6 : THREE.MathUtils.clamp(this.above() * 1.2, 8, 260);
  }
  private step(f: number, s: number) {
    const w = this.mode === 'walk',
      d = this.forward();
    if (w) d.setY(0).normalize();
    this.pos.addScaledVector(d, f).add(new THREE.Vector3(Math.cos(this.yaw) * s, 0, Math.sin(this.yaw) * s));
  }
  set(pos: THREE.Vector3Like, look: THREE.Vector3Like) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    const d = new THREE.Vector3().copy(look).sub(this.pos).normalize();
    this.yaw = Math.atan2(d.x, -d.z);
    this.pitch = Math.asin(d.y);
  }
  setMode(m: Mode) {
    this.mode = m;
    this.vel.set(0, 0, 0);
    this.fall = 0;
    if (m === 'walk') {
      this.feet = this.walk.ground(this.pos.x, this.pos.z) ?? this.pos.y - EYE;
      this.pitch = Math.max(-0.2, this.pitch);
    } else this.pos.y += 14;
  }
  /** Returns true while anything is moving. */
  update(dt: number): boolean {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0),
      f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'),
      s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
      u = k('KeyE', 'Space') - k('KeyQ'),
      fast = k('ShiftLeft', 'ShiftRight');
    const w = this.mode === 'walk',
      speed = w ? (fast ? 6.5 : 3) : this.reach() * (fast ? 1.8 : 0.7),
      d = this.forward();
    if (w) d.setY(0).normalize();
    const want = d.multiplyScalar(f).add(new THREE.Vector3(Math.cos(this.yaw) * s, w ? 0 : u, Math.sin(this.yaw) * s));
    if (want.lengthSq() > 1) want.normalize();
    this.vel.lerp(want.multiplyScalar(speed), 1 - Math.exp(-dt * 9));
    const x0 = this.pos.x,
      y0 = this.pos.y,
      z0 = this.pos.z;
    this.pos.addScaledVector(this.vel, dt);
    if (w) {
      [this.pos.x, this.pos.z] = this.walk.resolve(this.pos.x, this.pos.z, this.feet);
      const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
      if (g !== null) {
        if (g < this.feet - 0.05) {
          this.fall += 9.8 * dt;
          this.feet = Math.max(g, this.feet - this.fall * dt);
        } else {
          this.fall = 0;
          this.feet += (g - this.feet) * (1 - Math.exp(-dt * 18));
          if (Math.abs(g - this.feet) < 0.002) this.feet = g;
        }
      }
      this.pos.y = this.feet + EYE;
    } else {
      const g = this.walk.ground(this.pos.x, this.pos.z);
      if (g !== null && this.pos.y < g + 1.2) this.pos.y = g + 1.2;
    }
    if (this.vel.lengthSq() < 1e-4) this.vel.set(0, 0, 0);
    return Math.abs(this.pos.x - x0) + Math.abs(this.pos.y - y0) + Math.abs(this.pos.z - z0) > 1e-5;
  }
}
