import * as THREE from 'three';
import { Walk } from './walk.ts';

export type Mode = 'fly' | 'walk';
export const EYE = 1.62;

export interface StickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}

interface TouchPoint {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  t0: number;
  role: 'move' | 'look' | 'pinch';
}

const STICK_RADIUS = 44;
const STICK_DEADZONE = 0.12;
const PITCH_LIMIT = 1.45;

/**
 * Desktop: drag or double-click pointer lock to look, WASD/arrows to move, shift for speed, space/Q/E in fly.
 * Phone: left thumb virtual stick (shown only while touched), right thumb look, two-finger pinch in fly.
 */
export class Controls {
  mode: Mode = 'walk';
  yaw = 0;
  pitch = 0;
  readonly pos = new THREE.Vector3();
  feet = 0;
  private vel = new THREE.Vector3();
  private keys = new Set<string>();
  private mouse: { id: number; x: number; y: number } | null = null;
  private touches = new Map<number, TouchPoint>();
  private stickVec = new THREE.Vector2();
  private fall = 0;
  private settling = false;
  private pendingLand: { fromY: number; kind: 'land' | 'snap' } | null = null;
  private walk: Walk;
  private el: HTMLElement;
  private locked = false;
  onActivity?: () => void;
  onModeChange?: (m: Mode) => void;
  onStick?: (s: StickState) => void;
  onCanvasTap?: () => void;

  constructor(el: HTMLElement, walk: Walk) {
    this.el = el;
    this.walk = walk;
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
    const inUi = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('[data-ui]');

    window.addEventListener('keydown', (e) => {
      if (typing(e) || inUi(e.target)) return;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        this.onActivity?.();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    const clearKeys = () => {
      this.keys.clear();
      this.resetTouches();
    };
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearKeys();
    });

    // Pointer lock (desktop): double-click canvas to toggle FPS look, Esc exits automatically.
    el.addEventListener('dblclick', (e) => {
      if (e.button !== 0) return;
      try {
        if (document.pointerLockElement === el) document.exitPointerLock?.();
        else el.requestPointerLock?.();
      } catch {
        // pointer lock may be unavailable in some environments
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      this.onActivity?.();
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const sens = 0.0022;
      this.yaw += e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -PITCH_LIMIT, PITCH_LIMIT);
      this.onActivity?.();
    });

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.button !== 0) return;
      this.onCanvasTap?.();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events without active pointer
      }
      if (e.pointerType === 'touch') {
        this.touchDown(e);
      } else {
        this.mouse = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
      this.onActivity?.();
    });

    const up = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touchUp(e.pointerId);
      } else if (this.mouse && this.mouse.id === e.pointerId) {
        this.mouse = null;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        this.touchMove(e);
        return;
      }
      if (this.locked || !this.mouse || this.mouse.id !== e.pointerId) return;
      const dx = e.clientX - this.mouse.x,
        dy = e.clientY - this.mouse.y,
        k = 2.4 / Math.max(300, el.clientHeight);
      this.yaw -= dx * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -PITCH_LIMIT, PITCH_LIMIT);
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.onActivity?.();
    });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.mode === 'fly') {
          this.vel.addScaledVector(this.forward(), -e.deltaY * 0.012 * Math.min(6, this.reach() / 12));
        } else {
          // Gentle forward nudge in walk mode, still bounded by walk.move in update().
          const d = this.forward().setY(0).normalize();
          this.vel.addScaledVector(d, THREE.MathUtils.clamp(-e.deltaY * 0.015, -3, 3));
        }
        this.onActivity?.();
      },
      { passive: false },
    );
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Stop iOS Safari gesture zoom on the 3D canvas.
    el.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  }

  private touchDown(e: PointerEvent) {
    const rect = this.el.getBoundingClientRect(),
      leftHalf = e.clientX < rect.left + rect.width * 0.5,
      now = performance.now();
    // In fly mode, two fingers placed together enter pinch-to-dolly.
    if (this.mode === 'fly' && this.touches.size === 1) {
      const first = [...this.touches.values()][0],
        moved = Math.hypot(first.x - first.ox, first.y - first.oy);
      if (now - first.t0 < 280 || moved < 14) {
        first.role = 'pinch';
        this.touches.set(e.pointerId, {
          id: e.pointerId,
          ox: e.clientX,
          oy: e.clientY,
          x: e.clientX,
          y: e.clientY,
          t0: now,
          role: 'pinch',
        });
        this.stickVec.set(0, 0);
        this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
        return;
      }
    }
    const hasMove = [...this.touches.values()].some((t) => t.role === 'move'),
      role: TouchPoint['role'] = leftHalf && !hasMove ? 'move' : 'look';
    const pt: TouchPoint = {
      id: e.pointerId,
      ox: e.clientX,
      oy: e.clientY,
      x: e.clientX,
      y: e.clientY,
      t0: now,
      role,
    };
    this.touches.set(e.pointerId, pt);
    if (role === 'move') {
      this.onStick?.({ active: true, ox: pt.ox, oy: pt.oy, dx: 0, dy: 0 });
    }
  }

  private touchMove(e: PointerEvent) {
    const pt = this.touches.get(e.pointerId);
    if (!pt) return;
    const dx = e.clientX - pt.x,
      dy = e.clientY - pt.y;
    if (pt.role === 'pinch' && this.touches.size >= 2) {
      const other = [...this.touches.values()].find((t) => t.id !== pt.id);
      if (other) {
        const before = Math.hypot(pt.x - other.x, pt.y - other.y),
          after = Math.hypot(e.clientX - other.x, e.clientY - other.y),
          g = this.reach() / Math.max(300, this.el.clientHeight);
        this.flyStep((after - before) * g * 2.0, (-dx * g) / 2, (dy * g) / 2);
      }
    } else if (pt.role === 'move') {
      let rx = e.clientX - pt.ox,
        ry = e.clientY - pt.oy;
      const dist = Math.hypot(rx, ry);
      if (dist > STICK_RADIUS) {
        rx = (rx / dist) * STICK_RADIUS;
        ry = (ry / dist) * STICK_RADIUS;
      }
      const nx = rx / STICK_RADIUS,
        ny = -ry / STICK_RADIUS,
        mag = Math.hypot(nx, ny);
      if (mag > STICK_DEADZONE) {
        const s = (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
        this.stickVec.set((nx / mag) * s, (ny / mag) * s);
      } else {
        this.stickVec.set(0, 0);
      }
      this.onStick?.({ active: true, ox: pt.ox, oy: pt.oy, dx: rx, dy: ry });
    } else if (pt.role === 'look') {
      const k = 2.6 / Math.max(300, this.el.clientHeight);
      this.yaw -= dx * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -PITCH_LIMIT, PITCH_LIMIT);
    }
    pt.x = e.clientX;
    pt.y = e.clientY;
    this.onActivity?.();
  }

  private touchUp(id: number) {
    const pt = this.touches.get(id);
    if (!pt) return;
    this.touches.delete(id);
    if (pt.role === 'move') {
      this.stickVec.set(0, 0);
      this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
    } else if (pt.role === 'pinch') {
      // Remaining finger drops cleanly to look.
      for (const rem of this.touches.values()) rem.role = 'look';
    }
  }

  private resetTouches() {
    this.mouse = null;
    if (this.touches.size) {
      this.touches.clear();
      this.stickVec.set(0, 0);
      this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
    }
  }

  forward() {
    return new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  private above() {
    const g = this.walk.approxGround(this.pos.x, this.pos.z) ?? 0;
    return Math.max(2, this.pos.y - g);
  }

  private reach() {
    return this.mode === 'walk' ? 6 : THREE.MathUtils.clamp(this.above() * 1.2, 8, 260);
  }

  private flyStep(f: number, s: number, u: number) {
    const d = this.forward();
    this.pos.addScaledVector(d, f).add(new THREE.Vector3(Math.cos(this.yaw) * s, u, Math.sin(this.yaw) * s));
    const g = this.walk.approxGround(this.pos.x, this.pos.z);
    if (g !== null && this.pos.y < g + 1.2) this.pos.y = g + 1.2;
  }

  set(pos: THREE.Vector3Like, look: THREE.Vector3Like) {
    this.pos.copy(pos);
    this.feet = pos.y - EYE;
    this.vel.set(0, 0, 0);
    this.fall = 0;
    this.settling = false;
    const d = new THREE.Vector3().copy(look).sub(this.pos);
    if (d.lengthSq() > 1e-6) {
      d.normalize();
      this.yaw = Math.atan2(d.x, -d.z);
      this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)), -PITCH_LIMIT, PITCH_LIMIT);
    }
    this.pendingLand = this.mode === 'walk' ? { fromY: pos.y, kind: 'snap' } : null;
    this.onActivity?.();
  }

  setPose(pos: THREE.Vector3Like, yaw: number, pitch: number, mode: Mode) {
    this.mode = mode;
    this.pos.copy(pos);
    this.feet = pos.y - EYE;
    this.yaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT);
    this.vel.set(0, 0, 0);
    this.fall = 0;
    this.settling = false;
    this.pendingLand = mode === 'walk' ? { fromY: pos.y, kind: 'snap' } : null;
    this.onModeChange?.(mode);
    this.onActivity?.();
  }

  setMode(m: Mode) {
    if (this.mode === m) return;
    this.mode = m;
    this.vel.set(0, 0, 0);
    this.fall = 0;
    this.settling = false;
    if (m === 'walk') {
      const fromY = this.pos.y;
      this.pitch = Math.max(-0.45, this.pitch);
      const landed = this.walk.land(this.pos.x, this.pos.z, fromY);
      if (landed) {
        this.pos.x = landed.x;
        this.pos.z = landed.z;
        this.feet = landed.y;
        this.pos.y = this.feet + EYE;
        this.pendingLand = null;
      } else {
        // Leaf tile not loaded yet: descend close enough to trigger leaf refinement, hold until loaded.
        const approx = this.walk.approxGround(this.pos.x, this.pos.z);
        if (approx !== null && this.pos.y > approx + 35) this.pos.y = approx + 30;
        this.feet = this.pos.y - EYE;
        this.pendingLand = { fromY, kind: 'land' };
      }
    } else {
      this.pendingLand = null;
      this.pos.y += 14;
    }
    this.onModeChange?.(m);
    this.onActivity?.();
  }

  /** True while user input, motion, gravity, or a pending tile landing needs another frame. */
  active(): boolean {
    return (
      this.keys.size > 0 ||
      this.mouse !== null ||
      this.touches.size > 0 ||
      this.vel.lengthSq() > 1e-4 ||
      this.fall > 0 ||
      this.settling ||
      this.pendingLand !== null
    );
  }

  /** Returns true while anything moved this frame. */
  update(dt: number): boolean {
    const x0 = this.pos.x,
      y0 = this.pos.y,
      z0 = this.pos.z;

    // Resolve a deferred landing as soon as the leaf tile arrives.
    if (this.pendingLand && this.mode === 'walk') {
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        const landed =
          this.pendingLand.kind === 'land'
            ? this.walk.land(this.pos.x, this.pos.z, this.pendingLand.fromY)
            : null;
        if (landed) {
          this.pos.x = landed.x;
          this.pos.z = landed.z;
          this.feet = landed.y;
          this.pos.y = this.feet + EYE;
        } else {
          const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
          if (g !== null) {
            this.feet = g;
            this.pos.y = g + EYE;
          }
        }
        this.pendingLand = null;
      } else if (this.pendingLand.kind === 'land') {
        // Hold still until leaf collision loads so we never drop into a building.
        return false;
      }
    }

    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stickVec.y;
    let s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stickVec.x;
    const u = k('KeyE', 'Space') - k('KeyQ'),
      stickMag = this.stickVec.length(),
      fast = k('ShiftLeft', 'ShiftRight') || stickMag > 0.88;
    const w = this.mode === 'walk',
      speed = w ? (fast ? 6.5 : 3.2) : this.reach() * (fast ? 1.8 : 0.7),
      d = this.forward();
    if (w) d.setY(0).normalize();
    const want = d
      .multiplyScalar(f)
      .add(new THREE.Vector3(Math.cos(this.yaw) * s, w ? 0 : u, Math.sin(this.yaw) * s));
    if (want.lengthSq() > 1) want.normalize();
    this.vel.lerp(want.multiplyScalar(speed), 1 - Math.exp(-dt * 10));

    if (w) {
      const nx = this.pos.x + this.vel.x * dt,
        nz = this.pos.z + this.vel.z * dt;
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        const res = this.walk.move(this.pos.x, this.pos.z, nx, nz, this.feet);
        this.pos.x = res.x;
        this.pos.z = res.z;
        if (res.y > this.feet) this.feet = res.y;
        const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
        if (g !== null) {
          if (g < this.feet - Walk.STEP) {
            this.fall += 18 * dt;
            this.feet = Math.max(g, this.feet - this.fall * dt);
            this.settling = this.feet > g + 0.002;
          } else {
            this.fall = 0;
            this.feet += (g - this.feet) * (1 - Math.exp(-dt * 18));
            if (Math.abs(g - this.feet) < 0.002) {
              this.feet = g;
              this.settling = false;
            } else {
              this.settling = true;
            }
          }
        } else {
          this.settling = false;
        }
        this.pos.y = this.feet + EYE;
      } else {
        // Leaf not loaded yet: hold position so we never walk through unloaded walls or fall.
        this.vel.set(0, 0, 0);
      }
    } else {
      this.pos.addScaledVector(this.vel, dt);
      const g = this.walk.approxGround(this.pos.x, this.pos.z);
      if (g !== null && this.pos.y < g + 1.2) this.pos.y = g + 1.2;
    }

    const stopSpeed = w ? 0.04 : Math.max(0.15, speed * 0.015);
    if (want.lengthSq() === 0 && this.vel.lengthSq() < stopSpeed * stopSpeed) this.vel.set(0, 0, 0);
    return Math.abs(this.pos.x - x0) + Math.abs(this.pos.y - y0) + Math.abs(this.pos.z - z0) > 1e-5;
  }
}
