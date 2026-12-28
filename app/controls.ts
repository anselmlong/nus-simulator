import * as THREE from 'three';
import { Walk } from './walk.ts';

export type Mode = 'fly' | 'walk';
export type CamMode = 'third' | 'first';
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
const THIRD_PITCH_MIN = -1.15;
const THIRD_PITCH_MAX = 0.52;

const CAM_DIST_DEFAULT = 3.8;
const CAM_DIST_MIN = 2.2;
const CAM_DIST_MAX = 7.5;
const CAM_DIST_FIRST_SNAP = 1.2;
const PIVOT_HEIGHT = 1.45;
const SHOULDER_OFFSET = 0.35;

const JUMP_VELOCITY = 5.4;
const GRAVITY = 15.5;
const COYOTE_TIME = 0.1;

/**
 * Desktop: click for mouse look (Esc ends it) or drag, WASD/arrows to move, Shift to sprint,
 * Space to jump (Walk) or rise (Fly), wheel to zoom (Walk) or dolly (Fly), V to switch view.
 * Phone: left thumb virtual stick (shown only while touched), right thumb look, Jump button in Walk,
 * two-finger pinch in Fly.
 */
export class Controls {
  mode: Mode = 'walk';
  camMode: CamMode = 'third';
  yaw = 0;
  pitch = 0;
  /** Player eye position in Walk mode, camera position in Fly mode. */
  readonly pos = new THREE.Vector3();
  /** Resolved camera world position (equals pos in Fly and first person, damped and collision-clipped in third person). */
  readonly camPos = new THREE.Vector3();
  /** Resolved camera look target. */
  readonly camLook = new THREE.Vector3();
  /** Normalized camera forward vector. */
  readonly camDir = new THREE.Vector3(0, 0, -1);
  /** Current horizontal velocity (m/s) for animation. */
  readonly vel = new THREE.Vector3();
  /** Smoothed actual horizontal displacement velocity (m/s), zero when blocked by walls. */
  readonly actualVel = new THREE.Vector2();
  /** Desired horizontal move direction (unit length or 0) for character turning. */
  readonly moveDir = new THREE.Vector2();

  feet = 0;
  groundY = 0;
  vy = 0;
  grounded = true;
  sprinting = false;
  paused = false;
  riding = false;
  camDist = CAM_DIST_DEFAULT;
  actualCamDist = CAM_DIST_DEFAULT;

  private targetCamDist = CAM_DIST_DEFAULT;
  private pivot = new THREE.Vector3();
  private pivotInit = false;
  private camSettling = false;
  private keys = new Set<string>();
  private mouse: { id: number; x: number; y: number } | null = null;
  private touches = new Map<number, TouchPoint>();
  private stickVec = new THREE.Vector2();
  private coyote = 0;
  private settling = false;
  private pendingLand: { fromY: number; kind: 'land' | 'snap' } | null = null;
  private walk: Walk;
  private el: HTMLElement;
  private locked = false;
  private dragged = false;

  onActivity?: () => void;
  onModeChange?: (m: Mode) => void;
  onCamModeChange?: (m: CamMode) => void;
  onStick?: (s: StickState) => void;
  onCanvasTap?: () => void;
  onTeleport?: () => void;

  constructor(el: HTMLElement, walk: Walk) {
    this.el = el;
    this.walk = walk;
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
    const inUi = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (!!t.closest('[data-ui]') ||
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t.isContentEditable);

    window.addEventListener('keydown', (e) => {
      if (this.paused || typing(e) || inUi(e.target)) return;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
      }
      if (e.code === 'KeyV' && !e.repeat && this.mode === 'walk' && !this.riding) {
        this.toggleCamMode();
        return;
      }
      if (e.code === 'Space' && !e.repeat && this.mode === 'walk' && !this.riding) {
        this.jump();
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

    // A click takes the mouse for looking around, as games do. A drag still looks without taking it. Esc gives it back.
    el.addEventListener('click', (e) => {
      if (this.paused || e.button !== 0 || this.locked || this.dragged || (e as PointerEvent).pointerType === 'touch') return;
      try {
        void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
      } catch {
        // Not every browser can lock the pointer. Dragging still works.
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      this.onActivity?.();
    });
    document.addEventListener('mousemove', (e) => {
      // Some browsers report one huge jump just after locking.
      if (!this.locked || Math.abs(e.movementX) > innerWidth / 3) return;
      const sens = 0.0022;
      this.yaw += e.movementX * sens;
      this.pitch = this.clampPitch(this.pitch - e.movementY * sens);
      this.onActivity?.();
    });

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.button !== 0) return;
      this.onCanvasTap?.();
      if (this.paused) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events without active pointer
      }
      if (e.pointerType === 'touch') {
        this.touchDown(e);
      } else {
        this.mouse = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.dragged = false;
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
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragged = true;
      this.yaw -= dx * k;
      this.pitch = this.clampPitch(this.pitch + dy * k);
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
          // Smoothly zoom third-person camera distance; scrolling all the way in enters first person, scrolling out returns to third person.
          const step = THREE.MathUtils.clamp(e.deltaY * 0.0045, -1.2, 1.2);
          if (this.camMode === 'first') {
            if (step > 0.02) {
              this.targetCamDist = CAM_DIST_MIN;
              this.camDist = CAM_DIST_MIN;
              this.setCamMode('third');
            }
          } else {
            this.targetCamDist = THREE.MathUtils.clamp(this.targetCamDist + step, 0.9, CAM_DIST_MAX);
            if (this.targetCamDist < CAM_DIST_FIRST_SNAP) {
              this.targetCamDist = CAM_DIST_MIN;
              this.setCamMode('first');
            } else {
              this.targetCamDist = THREE.MathUtils.clamp(this.targetCamDist, CAM_DIST_MIN, CAM_DIST_MAX);
              this.camDist = this.targetCamDist;
            }
          }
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

  private clampPitch(p: number): number {
    if (this.mode === 'walk' && this.camMode === 'third') {
      return THREE.MathUtils.clamp(p, THIRD_PITCH_MIN, THIRD_PITCH_MAX);
    }
    return THREE.MathUtils.clamp(p, -PITCH_LIMIT, PITCH_LIMIT);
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
      this.pitch = this.clampPitch(this.pitch + dy * k);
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

  clearInput() {
    this.keys.clear();
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.resetTouches();
  }

  isLooking(): boolean {
    if (this.locked || this.mouse !== null) return true;
    for (const t of this.touches.values()) if (t.role === 'look') return true;
    return false;
  }

  forward() {
    return new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  /** Trigger a jump in Walk mode (Space key or mobile Jump button). */
  jump() {
    if (this.mode !== 'walk') return;
    if (this.pendingLand && this.pendingLand.kind === 'land') return;
    if (!this.walk.loaded(this.pos.x, this.pos.z)) return;
    if (this.grounded || this.coyote > 0) {
      this.vy = JUMP_VELOCITY;
      this.grounded = false;
      this.coyote = 0;
      this.settling = true;
      this.onActivity?.();
    }
  }

  setCamMode(m: CamMode) {
    if (this.camMode === m) return;
    this.camMode = m;
    this.pitch = this.clampPitch(this.pitch);
    if (m === 'third') {
      this.targetCamDist = THREE.MathUtils.clamp(this.camDist, CAM_DIST_MIN, CAM_DIST_MAX);
      this.camDist = this.targetCamDist;
      this.pivotInit = false;
      this.updateCamera(0.016, true);
    } else {
      this.updateCamera(0.016, true);
    }
    this.onCamModeChange?.(m);
    this.onActivity?.();
  }

  toggleCamMode() {
    this.setCamMode(this.camMode === 'third' ? 'first' : 'third');
  }

  /** True when the 3D character avatar should be visible (third-person walk and camera clear of head/backpack). */
  get showCharacter(): boolean {
    return this.mode === 'walk' && this.camMode === 'third' && this.actualCamDist >= 1.18;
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
    this.groundY = this.feet;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.settling = false;
    const d = new THREE.Vector3().copy(look).sub(this.pos);
    if (d.lengthSq() > 1e-6) {
      d.normalize();
      this.yaw = Math.atan2(d.x, -d.z);
      this.pitch = this.clampPitch(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)));
    }
    this.pendingLand = this.mode === 'walk' ? { fromY: pos.y, kind: 'snap' } : null;
    this.pivotInit = false;
    this.updateCamera(0.016, true);
    this.onTeleport?.();
    this.onActivity?.();
  }

  setPose(pos: THREE.Vector3Like, yaw: number, pitch: number, mode: Mode) {
    this.mode = mode;
    this.pos.copy(pos);
    this.feet = pos.y - EYE;
    this.groundY = this.feet;
    this.yaw = yaw;
    this.pitch = this.clampPitch(pitch);
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.settling = false;
    this.pendingLand = mode === 'walk' ? { fromY: pos.y, kind: 'snap' } : null;
    this.pivotInit = false;
    this.updateCamera(0.016, true);
    this.onModeChange?.(mode);
    this.onTeleport?.();
    this.onActivity?.();
  }

  setMode(m: Mode) {
    if (this.mode === m) return;
    this.mode = m;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.settling = false;
    if (m === 'walk') {
      const fromY = this.pos.y;
      this.pitch = this.clampPitch(Math.max(-0.45, this.pitch));
      const landed = this.walk.land(this.pos.x, this.pos.z, fromY);
      if (landed) {
        this.pos.x = landed.x;
        this.pos.z = landed.z;
        this.feet = landed.y;
        this.groundY = landed.y;
        this.pos.y = this.feet + EYE;
        this.pendingLand = null;
      } else {
        // Leaf tile not loaded yet: descend close enough to trigger leaf refinement, hold until loaded.
        const approx = this.walk.approxGround(this.pos.x, this.pos.z);
        if (approx !== null && this.pos.y > approx + 35) this.pos.y = approx + 30;
        this.feet = this.pos.y - EYE;
        this.groundY = approx ?? this.feet;
        this.pendingLand = { fromY, kind: 'land' };
      }
      this.pivotInit = false;
      this.updateCamera(0.016, true);
      this.onTeleport?.();
    } else {
      this.pendingLand = null;
      this.pos.y += 14;
      this.updateCamera(0.016, true);
    }
    this.onModeChange?.(m);
    this.onActivity?.();
  }

  /** Compute damped, collision-clipped camera pose for the current frame. */
  private updateCamera(dt: number, snap: boolean) {
    const fwd = this.forward();
    if (this.mode === 'fly' || this.camMode === 'first') {
      this.camPos.copy(this.pos);
      this.camLook.copy(this.pos).add(fwd);
      this.camDir.copy(fwd);
      this.actualCamDist = 0;
      this.camSettling = false;
      return;
    }

    // Target pivot at character's upper torso/shoulder with subtle over-the-shoulder right offset.
    const rx = Math.cos(this.yaw),
      rz = Math.sin(this.yaw),
      baseX = this.pos.x,
      baseY = this.feet + PIVOT_HEIGHT,
      baseZ = this.pos.z;
    const shoulderHit = this.walk.clipCamera(
      baseX,
      baseY,
      baseZ,
      baseX + rx * SHOULDER_OFFSET,
      baseY,
      baseZ + rz * SHOULDER_OFFSET,
      0.24,
    );
    const px = shoulderHit.x,
      py = shoulderHit.y,
      pz = shoulderHit.z;

    if (snap || !this.pivotInit) {
      this.pivot.set(px, py, pz);
      this.pivotInit = true;
      this.actualCamDist = this.targetCamDist;
    } else {
      const kXZ = 1 - Math.exp(-dt * 18);
      const kY = 1 - Math.exp(-dt * (this.grounded ? 10 : 14));
      this.pivot.x += (px - this.pivot.x) * kXZ;
      this.pivot.y += (py - this.pivot.y) * kY;
      this.pivot.z += (pz - this.pivot.z) * kXZ;
    }

    // Smoothly approach user-selected wheel zoom distance.
    this.camDist = snap
      ? this.targetCamDist
      : this.camDist + (this.targetCamDist - this.camDist) * (1 - Math.exp(-dt * 14));

    const desiredX = this.pivot.x - fwd.x * this.camDist,
      desiredY = this.pivot.y - fwd.y * this.camDist,
      desiredZ = this.pivot.z - fwd.z * this.camDist;

    const hit = this.walk.clipCamera(this.pivot.x, this.pivot.y, this.pivot.z, desiredX, desiredY, desiredZ, 0.42);

    if (snap || hit.dist < this.actualCamDist) {
      // Pull forward immediately on collision so camera never clips inside a wall.
      this.actualCamDist = hit.dist;
    } else {
      // Ease back out smoothly once obstruction clears.
      this.actualCamDist += (hit.dist - this.actualCamDist) * (1 - Math.exp(-dt * 7));
    }

    if (hit.clipped && this.actualCamDist >= hit.dist - 0.01) {
      this.camPos.set(hit.x, hit.y, hit.z);
    } else {
      const cx = this.pivot.x - fwd.x * this.actualCamDist,
        cy = this.pivot.y - fwd.y * this.actualCamDist,
        cz = this.pivot.z - fwd.z * this.actualCamDist;
      const g = this.walk.approxGround(cx, cz);
      this.camPos.set(cx, g !== null ? Math.max(cy, g + 0.3) : cy, cz);
    }

    this.camLook.copy(this.pivot);
    this.camDir.copy(this.camLook).sub(this.camPos);
    if (this.camDir.lengthSq() > 1e-6) this.camDir.normalize();
    else this.camDir.copy(fwd);

    const pivotErr = Math.hypot(px - this.pivot.x, py - this.pivot.y, pz - this.pivot.z);
    const distErr = Math.abs(hit.dist - this.actualCamDist) + Math.abs(this.targetCamDist - this.camDist);
    this.camSettling = !snap && (pivotErr > 0.004 || distErr > 0.008);
  }

  /** True while user input, motion, gravity, camera easing, or a pending tile landing needs another frame. */
  active(): boolean {
    return (
      this.keys.size > 0 ||
      this.mouse !== null ||
      this.touches.size > 0 ||
      this.vel.lengthSq() > 1e-4 ||
      !this.grounded ||
      this.settling ||
      this.camSettling ||
      this.pendingLand !== null
    );
  }

  /** Returns true while anything moved this frame. */
  update(dt: number): boolean {
    const x0 = this.camPos.x,
      y0 = this.camPos.y,
      z0 = this.camPos.z,
      px0 = this.pos.x,
      py0 = this.pos.y,
      pz0 = this.pos.z;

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
          this.groundY = landed.y;
          this.pos.y = this.feet + EYE;
        } else {
          const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
          if (g !== null) {
            this.feet = g;
            this.groundY = g;
            this.pos.y = g + EYE;
          }
        }
        this.pendingLand = null;
        this.grounded = true;
        this.vy = 0;
        this.pivotInit = false;
        this.updateCamera(dt, true);
        this.onTeleport?.();
      } else if (this.pendingLand.kind === 'land') {
        // Hold still until leaf collision loads so we never drop into a building.
        this.updateCamera(dt, false);
        return false;
      }
    }

    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stickVec.y;
    const s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stickVec.x;
    const u = k('KeyE', 'Space') - k('KeyQ'),
      stickMag = this.stickVec.length(),
      fast = k('ShiftLeft', 'ShiftRight') === 1 || stickMag > 0.88;
    const w = this.mode === 'walk',
      speed = w ? (fast ? 6.5 : 3.2) : this.reach() * (fast ? 1.8 : 0.7),
      d = this.forward();
    if (w) d.setY(0).normalize();
    const want = d
      .multiplyScalar(f)
      .add(new THREE.Vector3(Math.cos(this.yaw) * s, w ? 0 : u, Math.sin(this.yaw) * s));
    if (want.lengthSq() > 1) want.normalize();

    this.sprinting = w && fast && want.lengthSq() > 0.04;
    if (w && want.lengthSq() > 0.01) this.moveDir.set(want.x, want.z);
    else this.moveDir.set(0, 0);

    const accel = w && !this.grounded ? 6.5 : 10;
    this.vel.lerp(want.clone().multiplyScalar(speed), 1 - Math.exp(-dt * accel));

    if (w) {
      if (this.coyote > 0) this.coyote = Math.max(0, this.coyote - dt);
      const nx = this.pos.x + this.vel.x * dt,
        nz = this.pos.z + this.vel.z * dt;
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        const res = this.walk.move(this.pos.x, this.pos.z, nx, nz, this.feet);
        this.pos.x = res.x;
        this.pos.z = res.z;

        if (this.grounded) {
          if (res.y > this.feet) this.feet = res.y;
          const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
          if (g !== null) {
            this.groundY = g;
            if (g < this.feet - Walk.STEP) {
              // Walked off a ledge: start falling with brief coyote grace window.
              this.grounded = false;
              this.coyote = COYOTE_TIME;
              this.vy = 0;
              this.settling = true;
            } else {
              this.vy = 0;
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
        } else {
          // Airborne (jumping or falling).
          this.vy = Math.max(-28, this.vy - GRAVITY * dt);
          let nextFeet = this.feet + this.vy * dt;
          if (this.vy > 0) {
            const ceil = this.walk.ceiling(this.pos.x, this.pos.z, this.feet + Walk.TALL - 0.1, nextFeet + Walk.TALL);
            if (ceil !== null) {
              nextFeet = Math.min(nextFeet, ceil - Walk.TALL);
              this.vy = 0;
            }
          }
          const below = this.walk.surfaceBelow(this.pos.x, this.pos.z, Math.max(this.feet, nextFeet) + 0.15);
          if (below !== null) this.groundY = below;
          if (this.vy <= 0 && below !== null && nextFeet <= below) {
            this.feet = below;
            this.groundY = below;
            this.vy = 0;
            this.grounded = true;
            this.settling = false;
          } else {
            this.feet = nextFeet;
            this.settling = true;
          }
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

    const avx = (this.pos.x - px0) / dt,
      avz = (this.pos.z - pz0) / dt;
    if (Math.hypot(avx, avz) > 12) {
      this.actualVel.set(0, 0);
    } else {
      const vk = 1 - Math.exp(-dt * 14);
      this.actualVel.x += (avx - this.actualVel.x) * vk;
      this.actualVel.y += (avz - this.actualVel.y) * vk;
      if (this.actualVel.lengthSq() < 1e-4) this.actualVel.set(0, 0);
    }

    this.updateCamera(dt, false);

    return (
      Math.abs(this.camPos.x - x0) +
        Math.abs(this.camPos.y - y0) +
        Math.abs(this.camPos.z - z0) +
        Math.abs(this.pos.x - px0) +
        Math.abs(this.pos.y - py0) +
        Math.abs(this.pos.z - pz0) >
      1e-5
    );
  }
}
