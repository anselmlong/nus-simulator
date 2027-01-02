import * as THREE from 'three';
import type { AvatarForm } from './character.ts';
import { BikeStunt } from './stunts.ts';
import { Walk } from '../map/engine/walk.ts';

export type Mode = 'fly' | 'walk';
export type CamMode = 'third' | 'first';
export const EYE = 1.62;

export interface StickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  sprinting?: boolean;
  magnitude?: number;
}

interface TouchPoint {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  t0: number;
  role: 'move' | 'look' | 'turn' | 'pinch';
}

const STICK_RADIUS = 38;
const STICK_DEADZONE = 0.12;
const STICK_SPRINT_THRESHOLD = 0.85;
/** Turning with the look stick pushed right over, radians a second. */
const TURN_YAW = 2.5;
const TURN_PITCH = 1.4;
const PITCH_LIMIT = 1.45;
const THIRD_PITCH_MIN = -1.15;
const THIRD_PITCH_MAX = 0.52;

const CAM_DIST_DEFAULT = 3.8;
const CAM_DIST_MIN = 2.2;
const CAM_DIST_MAX = 7.5;
const CAM_DIST_FIRST_SNAP = 1.2;
const PIVOT_HEIGHT = 1.45;
const SHOULDER_OFFSET = 0.35;

const FORM_CONFIG: Record<
  AvatarForm,
  { eye: number; pivot: number; camDist: number; speedMul: number; jumpMul: number }
> = {
  student: { eye: EYE, pivot: PIVOT_HEIGHT, camDist: CAM_DIST_DEFAULT, speedMul: 1, jumpMul: 1 },
  cat: { eye: 0.68, pivot: 0.52, camDist: 2.8, speedMul: 1.3, jumpMul: 1.48 },
  chicken: { eye: 0.62, pivot: 0.45, camDist: 2.5, speedMul: 1.18, jumpMul: 1.15 },
};

const JUMP_VELOCITY = 5.4;
const GRAVITY = 15.5;
const COYOTE_TIME = 0.1;
const DOUBLE_TAP_MS = 280;

const BIKE_CRUISE_SPEED = 13.8;
const BIKE_SPRINT_SPEED = 19.5;
const BIKE_WHEEL_RADIUS = 0.34;

const FLY_CONTROL_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Desktop: click for mouse look (Esc ends it) or drag, WASD/arrows to move, Shift to sprint (Walk)
 * or descend (Fly), Space to jump (Walk) / rise (Fly) / double-tap to toggle Fly, Ctrl or double-tap W
 * to boost flight speed, wheel to zoom (Walk) or dolly (Fly), V to switch view.
 * Phone: single bottom-left stick (or left-half drag) moves & steers a fixed over-the-shoulder POV (outer >85% ring
 * sprints), while dragging the open screen lets you peek/aim freely.
 * Jump button in Walk, Up/Down hold buttons in Fly, two-finger pinch in Fly.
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
  /** Current velocity (m/s) for animation and motion smoothing. */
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
  /** At the wheel of a bus: riding, but the joystick and keys steer. */
  driving = false;
  biking = false;
  /** Banking lean angle (radians) when turning on a bike. */
  bikeLean = 0;
  /** Handlebar steering angle (radians) when turning on a bike. */
  bikeSteer = 0;
  /** Cumulative wheel rotation angle (radians) while riding a bike. */
  wheelSpin = 0;
  /** Multiplies ground speed, for food with a kick. */
  boost = 1;
  /** Current playable avatar form ('student' | 'cat' | 'chicken'). */
  form: AvatarForm = 'student';
  /** True while chicken form is holding jump mid-air to slow-fall glide. */
  gliding = false;
  readonly stunt = new BikeStunt();
  camDist = CAM_DIST_DEFAULT;
  actualCamDist = CAM_DIST_DEFAULT;

  private currentEye = EYE;
  private targetEye = EYE;
  private currentPivotHeight = PIVOT_HEIGHT;
  private targetPivotHeight = PIVOT_HEIGHT;
  private jumpHeld = false;
  private flapTimer = 0;
  private impulseAir = false;
  private shakeTrauma = 0;
  private shakeTime = 0;
  private armed = false;
  private firingPointerId: number | null = null;
  private swimWaterY: number | null = null;
  private swimDepth = 1.6;
  private swimLeapTimer = 0;
  private externalBoostFactor = 1;
  private externalBoostTimer = 0;
  private lastTouchLookAt = 0;
  private targetCamDist = CAM_DIST_DEFAULT;
  private pivot = new THREE.Vector3();
  private pivotInit = false;
  private smoothFeet = 0;
  private smoothFeetInit = false;
  private pendingYaw = 0;
  private pendingPitch = 0;
  private camSettling = false;
  private keys = new Set<string>();
  private mouse: { id: number; x: number; y: number } | null = null;
  private touches = new Map<number, TouchPoint>();
  private stickVec = new THREE.Vector2();
  private stickSprint = false;
  private turnVec = new THREE.Vector2();
  private flyVertical: -1 | 0 | 1 = 0;
  private lastSpaceTap = 0;
  private lastWTap = 0;
  private flyBoostLatch = false;
  private bikeHeading = 0;
  private bikeHeadingInit = false;
  private coyote = 0;
  private settling = false;
  private pendingLand: { fromY: number; kind: 'land' | 'snap' } | null = null;
  private walk: Walk;
  private el: HTMLElement;
  private locked = false;
  private dragged = false;
  private suppressNextClick = false;
  private lastFlyingClass: boolean | null = null;

  onActivity?: () => void;
  onModeChange?: (m: Mode) => void;
  onCamModeChange?: (m: CamMode) => void;
  onStick?: (s: StickState) => void;
  onLookStick?: (s: StickState) => void;
  onCanvasTap?: () => boolean | void;
  onTeleport?: () => void;
  onJump?: () => void;
  onLand?: (impactSpeed: number) => void;
  onFlap?: () => void;
  onFireStart?: () => void;
  onFireEnd?: () => void;

  constructor(el: HTMLElement, walk: Walk) {
    this.el = el;
    this.walk = walk;
    this.syncBodyClasses();

    const inUi = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (!!t.closest('[data-ui]') ||
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t.isContentEditable);

    const isBlockedModifier = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey) return true;
      if (e.ctrlKey) {
        return !(this.mode === 'fly' && FLY_CONTROL_CODES.has(e.code));
      }
      return false;
    };

    window.addEventListener('keydown', (e) => {
      if (this.paused || isBlockedModifier(e) || inUi(e.target)) return;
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
      if (e.code === 'Space' && !e.repeat && !this.riding) {
        const now = performance.now();
        if (this.lastSpaceTap > 0 && now - this.lastSpaceTap <= DOUBLE_TAP_MS) {
          this.lastSpaceTap = 0;
          if (this.mode === 'walk') {
            this.enterFlyHover();
          } else {
            this.setMode('walk');
          }
          this.keys.add(e.code);
          this.onActivity?.();
          return;
        }
        this.lastSpaceTap = now;
        if (this.mode === 'walk') {
          this.jump();
        }
      }
      if (e.code === 'KeyW' && !e.repeat && this.mode === 'fly') {
        const now = performance.now();
        if (this.lastWTap > 0 && now - this.lastWTap <= DOUBLE_TAP_MS) {
          this.flyBoostLatch = true;
          this.lastWTap = 0;
        } else {
          this.lastWTap = now;
        }
      }
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        this.onActivity?.();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyW') this.flyBoostLatch = false;
    });
    const clearKeys = () => {
      this.keys.clear();
      this.flyBoostLatch = false;
      this.flyVertical = 0;
      this.jumpHeld = false;
      this.gliding = false;
      this.flapTimer = 0;
      this.lastSpaceTap = 0;
      this.lastWTap = 0;
      this.stopFiring();
      this.resetTouches();
    };
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearKeys();
    });
    window.addEventListener('nus:fly-vertical', (e) => {
      const d = (e as CustomEvent<number>).detail;
      this.setFlyVertical(d > 0 ? 1 : d < 0 ? -1 : 0);
    });

    // A click takes the mouse for looking around, as games do. A drag still looks without taking it. Esc gives it back.
    el.addEventListener('click', (e) => {
      if (this.suppressNextClick) {
        this.suppressNextClick = false;
        return;
      }
      if (this.paused || e.button !== 0 || this.locked || this.dragged || (e as PointerEvent).pointerType === 'touch') return;
      try {
        void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
      } catch {
        // Not every browser can lock the pointer. Dragging still works.
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      if (!this.locked) this.stopFiring();
      this.syncBodyClasses();
      this.onActivity?.();
    });
    document.addEventListener('mousemove', (e) => {
      // Some browsers report one huge jump just after locking.
      if (!this.locked || Math.abs(e.movementX) > innerWidth / 3) return;
      const sens = 0.0022;
      this.addLookDelta(e.movementX * sens, -e.movementY * sens);
      this.onActivity?.();
    });

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.button !== 0) return;
      const wasPaused = this.paused;
      const dismissedUi = this.onCanvasTap?.() === true;
      if (wasPaused || dismissedUi) {
        this.suppressNextClick = true;
        return;
      }
      this.suppressNextClick = false;
      if (this.paused) return;
      if (this.armed && document.pointerLockElement === el && e.pointerType !== 'touch' && e.button === 0) {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore synthetic events without active pointer
        }
        if (this.firingPointerId === null) {
          this.firingPointerId = e.pointerId;
          this.onFireStart?.();
        }
        this.onActivity?.();
        return;
      }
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
      if (this.firingPointerId !== null && e.pointerId === this.firingPointerId) {
        this.stopFiring();
      }
      if (e.pointerType === 'touch') {
        this.touchUp(e.pointerId);
      } else if (this.mouse && this.mouse.id === e.pointerId) {
        this.mouse = null;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    window.addEventListener('pointerup', (e) => {
      if (this.firingPointerId !== null && (e.pointerId === this.firingPointerId || e.button === 0)) {
        this.stopFiring();
      }
    });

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
      this.addLookDelta(-dx * k, dy * k);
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

  private syncBodyClasses() {
    if (typeof document === 'undefined' || !document.body) return;
    const flying = this.mode === 'fly';
    if (this.lastFlyingClass !== flying) {
      this.lastFlyingClass = flying;
      document.body.classList.toggle('flying', flying);
    }
    document.body.classList.toggle('pointer-locked', this.locked);
  }

  private addLookDelta(dyaw: number, dpitch: number) {
    if (this.riding) {
      this.yaw += dyaw;
      this.pitch = this.clampPitch(this.pitch + dpitch);
      return;
    }
    this.pendingYaw += dyaw;
    const nextPitch = this.clampPitch(this.pitch + this.pendingPitch + dpitch);
    this.pendingPitch = nextPitch - this.pitch;
  }

  private stopFiring() {
    if (this.firingPointerId !== null) {
      this.firingPointerId = null;
      this.onFireEnd?.();
    }
  }

  /** Switch playable avatar form and smoothly adjust eye height, 3rd-person pivot, and default zoom distance. */
  setForm(form: AvatarForm): void {
    this.form = form;
    const cfg = FORM_CONFIG[form];
    this.targetEye = cfg.eye;
    this.targetPivotHeight = cfg.pivot;
    this.targetCamDist = cfg.camDist;
    if (form !== 'chicken') {
      this.gliding = false;
      this.flapTimer = 0;
    }
    this.onActivity?.();
  }

  /** Set mobile jump button hold state (used for chicken mid-air flap-glide). */
  setJumpHeld(held: boolean): void {
    this.jumpHeld = held;
    if (held) this.onActivity?.();
  }

  /** Add a direct velocity impulse (e.g. RPG rocket-jumping). Ungrounds player when vy > 1.5. */
  applyImpulse(vx: number, vy: number, vz: number): void {
    this.vel.x += vx;
    this.vel.z += vz;
    if (this.mode === 'walk') {
      this.vy += vy;
      if (vy > 1.5) {
        this.grounded = false;
        this.coyote = 0;
        this.settling = true;
        this.impulseAir = true;
      } else if (!this.grounded && Math.hypot(vx, vz) > 1.0) {
        this.impulseAir = true;
      }
    } else {
      this.vel.y += vy;
    }
    this.onActivity?.();
  }

  /** Add camera shake trauma (0..1, clamped to 1.2) that decays exponentially during update(). */
  addCameraShake(amount: number): void {
    if (amount <= 0) return;
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + amount);
    this.onActivity?.();
  }

  /** Enable or disable left-click firing while pointer-locked on desktop. */
  setArmed(armed: boolean): void {
    this.armed = armed;
    if (!armed) this.stopFiring();
  }

  /** True while actively swimming in a campus pool in walk mode. */
  get swimming(): boolean {
    return this.mode === 'walk' && this.swimWaterY !== null;
  }

  /** Enter or exit swimming physics at water surface `waterY` (meters) and pool depth. */
  setSwimming(waterY: number | null, depth = 1.6): void {
    if (waterY !== null) {
      if (this.swimWaterY === null) {
        if (this.biking) {
          this.biking = false;
          this.bikeHeadingInit = false;
          this.bikeLean = 0;
          this.bikeSteer = 0;
          this.stunt.reset();
        }
        // Damp vertical drop cleanly so diving off a board splashes in smoothly without crashing through the floor.
        this.vy = THREE.MathUtils.clamp(this.vy * 0.36, -5.2, 5.2);
        this.gliding = false;
        this.flapTimer = 0;
        this.impulseAir = false;
        this.grounded = false;
        this.settling = true;
        this.onActivity?.();
      }
      this.swimWaterY = waterY;
      this.swimDepth = depth;
    } else if (this.swimWaterY !== null) {
      this.swimWaterY = null;
      this.settling = true;
      this.onActivity?.();
    }
  }

  /** Apply a temporary external horizontal speed multiplier (e.g. energy drink Sugar Rush). */
  setExternalBoost(seconds: number, factor: number): void {
    this.externalBoostTimer = Math.max(this.externalBoostTimer, seconds);
    this.externalBoostFactor = Math.max(this.externalBoostFactor, factor);
    this.onActivity?.();
  }

  /** Set vertical flight input from mobile Up (1) / Down (-1) hold buttons. */
  setFlyVertical(dir: -1 | 0 | 1) {
    if (this.flyVertical === dir) return;
    this.flyVertical = dir;
    if (dir !== 0) this.onActivity?.();
  }

  private clampPitch(p: number): number {
    if (this.mode === 'walk' && this.camMode === 'third') {
      return THREE.MathUtils.clamp(p, THIRD_PITCH_MIN, THIRD_PITCH_MAX);
    }
    return THREE.MathUtils.clamp(p, -PITCH_LIMIT, PITCH_LIMIT);
  }

  private padCenter(zoneId: string, stickId: string): { cx: number; cy: number; padRadius: number } | null {
    const zone = document.getElementById(zoneId);
    const stick = document.getElementById(stickId);
    if (!zone || !stick || zone.hidden) return null;
    const rect = stick.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      cx: rect.left + rect.width * 0.5,
      cy: rect.top + rect.height * 0.5,
      padRadius: Math.max(rect.width, rect.height) * 0.5,
    };
  }

  /** Where a thumb this far from the middle puts a stick: `out` gets each axis from -1 to 1. */
  private tilt(out: THREE.Vector2, ox: number, oy: number, dx: number, dy: number): StickState {
    let rx = dx,
      ry = dy;
    const dist = Math.hypot(rx, ry);
    if (dist > STICK_RADIUS) {
      rx = (rx / dist) * STICK_RADIUS;
      ry = (ry / dist) * STICK_RADIUS;
    }
    const nx = rx / STICK_RADIUS,
      ny = -ry / STICK_RADIUS,
      rawMag = Math.min(1, dist / STICK_RADIUS),
      mag = Math.hypot(nx, ny);
    if (mag > STICK_DEADZONE) {
      const s = (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
      out.set((nx / mag) * s, (ny / mag) * s);
    } else {
      out.set(0, 0);
    }
    return { active: true, ox, oy, dx: rx, dy: ry, magnitude: rawMag };
  }

  private updateStickFromOffset(ox: number, oy: number, dx: number, dy: number) {
    const s = this.tilt(this.stickVec, ox, oy, dx, dy);
    this.stickSprint = s.magnitude! >= STICK_SPRINT_THRESHOLD;
    this.onStick?.({ ...s, sprinting: this.stickSprint });
  }

  private releaseTurn() {
    this.turnVec.set(0, 0);
    this.onLookStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
  }

  private touchDown(e: PointerEvent) {
    const rect = this.el.getBoundingClientRect(),
      leftHalf = e.clientX < rect.left + rect.width * 0.5,
      now = performance.now(),
      within = (pad: { cx: number; cy: number; padRadius: number } | null, spare: number) =>
        pad !== null && Math.hypot(e.clientX - pad.cx, e.clientY - pad.cy) <= pad.padRadius + spare,
      has = (role: TouchPoint['role']) => [...this.touches.values()].some((t) => t.role === role);

    // In fly mode, two fingers placed on the look side enter pinch-to-dolly without hijacking the joystick.
    if (this.mode === 'fly' && this.touches.size === 1) {
      const first = [...this.touches.values()][0],
        moved = Math.hypot(first.x - first.ox, first.y - first.oy);
      if (first.role === 'look' && !leftHalf && (now - first.t0 < 280 || moved < 14)) {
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
        this.stickSprint = false;
        this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0, sprinting: false, magnitude: 0 });
        return;
      }
    }

    const pad = this.padCenter('joystick-zone', 'stick');
    const inPad = within(pad, 24);
    const hasMove = has('move');
    const role: TouchPoint['role'] = (!this.riding || this.driving) && (inPad || leftHalf) && !hasMove ? 'move' : 'look';
    const ox = role === 'move' && inPad && pad ? pad.cx : e.clientX;
    const oy = role === 'move' && inPad && pad ? pad.cy : e.clientY;
    const pt: TouchPoint = {
      id: e.pointerId,
      ox,
      oy,
      x: e.clientX,
      y: e.clientY,
      t0: now,
      role,
    };
    this.touches.set(e.pointerId, pt);
    if (role === 'move') {
      this.updateStickFromOffset(pt.ox, pt.oy, e.clientX - pt.ox, e.clientY - pt.oy);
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
      this.updateStickFromOffset(pt.ox, pt.oy, e.clientX - pt.ox, e.clientY - pt.oy);
    } else if (pt.role === 'turn') {
      this.onLookStick?.(this.tilt(this.turnVec, pt.ox, pt.oy, e.clientX - pt.ox, e.clientY - pt.oy));
    } else if (pt.role === 'look') {
      const k = 2.6 / Math.max(300, this.el.clientHeight);
      this.addLookDelta(-dx * k, dy * k);
      this.lastTouchLookAt = performance.now();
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
      this.stickSprint = false;
      this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0, sprinting: false, magnitude: 0 });
    } else if (pt.role === 'turn') {
      this.releaseTurn();
    } else if (pt.role === 'pinch') {
      // Remaining finger drops cleanly to look.
      for (const rem of this.touches.values()) if (rem.role === 'pinch') rem.role = 'look';
    }
  }

  private resetTouches() {
    this.mouse = null;
    if (this.touches.size) {
      this.touches.clear();
      this.releaseTurn();
      this.stickVec.set(0, 0);
      this.stickSprint = false;
      this.onStick?.({ active: false, ox: 0, oy: 0, dx: 0, dy: 0, sprinting: false, magnitude: 0 });
    }
  }

  clearInput() {
    this.keys.clear();
    this.flyBoostLatch = false;
    this.flyVertical = 0;
    this.jumpHeld = false;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.lastSpaceTap = 0;
    this.lastWTap = 0;
    this.pendingYaw = 0;
    this.pendingPitch = 0;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.bikeLean = 0;
    this.bikeSteer = 0;
    this.stopFiring();
    this.resetTouches();
  }

  isLooking(): boolean {
    if (this.locked || this.mouse !== null) return true;
    for (const t of this.touches.values()) if (t.role === 'look' || t.role === 'turn') return true;
    return false;
  }

  forward() {
    return new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  /** Pedals and wheel from the keys and joystick that walk. */
  readDrive(out: { throttle: number; steer: number; floored: boolean; handbrake: boolean }) {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0),
      // A thumb pushed to the side should still hold some throttle.
      stick = this.stickVec.y * (this.stickVec.y > 0 ? 1.6 : 1.2);
    out.throttle = THREE.MathUtils.clamp(k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + stick, -1, 1);
    out.steer = THREE.MathUtils.clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stickVec.x * 1.15, -1, 1);
    out.floored = k('ShiftLeft', 'ShiftRight') === 1 || this.stickSprint;
    out.handbrake = this.keys.has('Space');
  }

  /** Trigger a jump in Walk mode (Space key or mobile Jump button). */
  jump() {
    if (this.mode !== 'walk') return;
    if (this.pendingLand && this.pendingLand.kind === 'land') return;
    if (!this.walk.loaded(this.pos.x, this.pos.z)) return;
    if (this.swimming) {
      this.onJump?.();
      this.vy = 8.4;
      this.grounded = false;
      this.coyote = 0;
      this.settling = true;
      this.swimLeapTimer = 0.65;
      this.onActivity?.();
      return;
    }
    if (this.grounded || this.coyote > 0) {
      this.onJump?.();
      const jumpMul = !this.biking && !this.riding ? FORM_CONFIG[this.form].jumpMul : 1;
      this.vy = this.biking ? JUMP_VELOCITY * 0.85 + this.stunt.pop : JUMP_VELOCITY * jumpMul;
      if (this.biking && !this.stunt.flying) this.stunt.takeOff(this.feet);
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

  private enterFlyHover() {
    this.mode = 'fly';
    this.biking = false;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.swimWaterY = null;
    this.swimLeapTimer = 0;
    this.bikeHeadingInit = false;
    this.bikeLean = 0;
    this.bikeSteer = 0;
    this.pendingLand = null;
    this.grounded = false;
    this.vy = 0;
    this.coyote = 0;
    this.settling = false;
    this.flyBoostLatch = false;
    const g = this.walk.approxGround(this.pos.x, this.pos.z);
    const minHoverY = (g ?? this.feet) + 2.1;
    this.pos.y = Math.max(this.pos.y + 0.5, minHoverY);
    this.vel.y = 4.2;
    this.syncBodyClasses();
    this.updateCamera(0.016, true);
    this.onModeChange?.('fly');
    this.onActivity?.();
  }

  set(pos: THREE.Vector3Like, look: THREE.Vector3Like) {
    this.pos.copy(pos);
    this.currentEye = this.targetEye;
    this.currentPivotHeight = this.targetPivotHeight;
    this.feet = pos.y - this.currentEye;
    this.smoothFeet = this.feet;
    this.smoothFeetInit = true;
    this.groundY = this.feet;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.pendingYaw = 0;
    this.pendingPitch = 0;
    this.flyBoostLatch = false;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.swimWaterY = null;
    this.swimLeapTimer = 0;
    this.bikeHeadingInit = false;
    this.bikeLean = 0;
    this.bikeSteer = 0;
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
    this.stunt.reset();
    if (this.mode === 'walk') {
      const fromY = pos.y;
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
        if (g !== null) {
          this.feet = g;
          this.smoothFeet = g;
          this.groundY = g;
          this.pos.y = g + this.currentEye;
          this.pendingLand = null;
        } else {
          const landed = this.walk.land(this.pos.x, this.pos.z, fromY);
          if (landed) {
            this.pos.x = landed.x;
            this.pos.z = landed.z;
            this.feet = landed.y;
            this.smoothFeet = landed.y;
            this.groundY = landed.y;
            this.pos.y = landed.y + this.currentEye;
          }
          this.pendingLand = null;
        }
      } else {
        this.pendingLand = { fromY, kind: 'snap' };
      }
    } else {
      this.pendingLand = null;
    }
    this.pivotInit = false;
    this.syncBodyClasses();
    this.updateCamera(0.016, true);
    this.onTeleport?.();
    this.onActivity?.();
  }

  setPose(pos: THREE.Vector3Like, yaw: number, pitch: number, mode: Mode) {
    this.mode = mode;
    this.pos.copy(pos);
    this.currentEye = this.targetEye;
    this.currentPivotHeight = this.targetPivotHeight;
    this.feet = pos.y - this.currentEye;
    this.smoothFeet = this.feet;
    this.smoothFeetInit = true;
    this.groundY = this.feet;
    this.yaw = yaw;
    this.pitch = this.clampPitch(pitch);
    this.pendingYaw = 0;
    this.pendingPitch = 0;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.flyBoostLatch = false;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.swimWaterY = null;
    this.swimLeapTimer = 0;
    this.bikeHeadingInit = false;
    this.bikeLean = 0;
    this.bikeSteer = 0;
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.settling = false;
    this.stunt.reset();
    this.pendingLand = mode === 'walk' ? { fromY: pos.y, kind: 'snap' } : null;
    this.pivotInit = false;
    this.syncBodyClasses();
    this.updateCamera(0.016, true);
    this.onModeChange?.(mode);
    this.onTeleport?.();
    this.onActivity?.();
  }

  setMode(m: Mode) {
    if (this.mode === m) {
      this.syncBodyClasses();
      return;
    }
    this.mode = m;
    if (m === 'fly') this.biking = false;
    this.vel.set(0, 0, 0);
    this.actualVel.set(0, 0);
    this.moveDir.set(0, 0);
    this.flyBoostLatch = false;
    this.flyVertical = 0;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.swimWaterY = null;
    this.swimLeapTimer = 0;
    this.bikeHeadingInit = false;
    this.bikeLean = 0;
    this.bikeSteer = 0;
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.settling = false;
    if (m === 'walk') {
      const fromY = this.pos.y;
      this.currentEye = this.targetEye;
      this.currentPivotHeight = this.targetPivotHeight;
      this.pitch = this.clampPitch(Math.max(-0.45, this.pitch));
      const landed = this.walk.land(this.pos.x, this.pos.z, fromY);
      if (landed) {
        this.pos.x = landed.x;
        this.pos.z = landed.z;
        this.feet = landed.y;
        this.smoothFeet = landed.y;
        this.smoothFeetInit = true;
        this.groundY = landed.y;
        this.pos.y = this.feet + this.currentEye;
        this.pendingLand = null;
      } else {
        // Leaf tile not loaded yet: descend close enough to trigger leaf refinement, hold until loaded.
        const approx = this.walk.approxGround(this.pos.x, this.pos.z);
        if (approx !== null && this.pos.y > approx + 35) this.pos.y = approx + 30;
        this.feet = this.pos.y - this.currentEye;
        this.smoothFeet = this.feet;
        this.smoothFeetInit = true;
        this.groundY = approx ?? this.feet;
        this.pendingLand = { fromY, kind: 'land' };
      }
      this.pivotInit = false;
      this.syncBodyClasses();
      this.updateCamera(0.016, true);
      this.onTeleport?.();
    } else {
      this.pendingLand = null;
      this.pos.y += 14;
      this.syncBodyClasses();
      this.updateCamera(0.016, true);
    }
    this.onModeChange?.(m);
    this.onActivity?.();
  }

  /** Apply damped high-frequency camera shake offset to camPos & camLook without disturbing pivot/pos. */
  private applyCameraShake() {
    if (this.shakeTrauma <= 0) return;
    const amp = this.shakeTrauma * (0.06 + 0.16 * this.shakeTrauma);
    const t = this.shakeTime;
    const offR = (Math.sin(t * 49.3) + 0.5 * Math.sin(t * 83.7)) * amp * 0.65;
    const offU = (Math.cos(t * 57.1) + 0.5 * Math.sin(t * 97.3)) * amp * 0.65;
    const lookR = Math.sin(t * 67.9) * amp * 0.35;
    const lookU = Math.cos(t * 73.1) * amp * 0.35;
    const rx = Math.cos(this.yaw);
    const rz = Math.sin(this.yaw);
    this.camPos.x += rx * offR;
    this.camPos.y += offU;
    this.camPos.z += rz * offR;
    this.camLook.x += rx * lookR;
    this.camLook.y += lookU;
    this.camLook.z += rz * lookR;
  }

  /** Compute damped, collision-clipped camera pose for the current frame. */
  private updateCamera(dt: number, snap: boolean) {
    if (snap) {
      this.currentEye = this.targetEye;
      this.currentPivotHeight = this.targetPivotHeight;
    } else {
      const fk = 1 - Math.exp(-dt * 12);
      this.currentEye += (this.targetEye - this.currentEye) * fk;
      this.currentPivotHeight += (this.targetPivotHeight - this.currentPivotHeight) * fk;
      if (Math.abs(this.targetEye - this.currentEye) < 0.001) this.currentEye = this.targetEye;
      if (Math.abs(this.targetPivotHeight - this.currentPivotHeight) < 0.001) {
        this.currentPivotHeight = this.targetPivotHeight;
      }
      if (this.shakeTrauma > 0) {
        this.shakeTime += dt;
        this.shakeTrauma *= Math.exp(-dt * 4.5);
        if (this.shakeTrauma < 0.002) this.shakeTrauma = 0;
      }
    }

    const fwd = this.forward();
    if (this.mode === 'fly') {
      this.camPos.copy(this.pos);
      this.camLook.copy(this.pos).add(fwd);
      this.camDir.copy(fwd);
      this.actualCamDist = 0;
      this.applyCameraShake();
      this.camSettling =
        Math.abs(this.pendingYaw) > 1e-4 || Math.abs(this.pendingPitch) > 1e-4 || this.shakeTrauma > 0;
      return;
    }

    const visualFeet = this.smoothFeetInit ? this.smoothFeet : this.feet;
    const formErr =
      Math.abs(this.targetEye - this.currentEye) + Math.abs(this.targetPivotHeight - this.currentPivotHeight);
    if (this.camMode === 'first') {
      this.camPos.set(this.pos.x, visualFeet + this.currentEye, this.pos.z);
      this.camLook.copy(this.camPos).add(fwd);
      this.camDir.copy(fwd);
      this.actualCamDist = 0;
      this.applyCameraShake();
      this.camSettling =
        !snap &&
        (Math.abs(this.feet - visualFeet) > 0.003 ||
          Math.abs(this.pendingYaw) > 1e-4 ||
          Math.abs(this.pendingPitch) > 1e-4 ||
          formErr > 0.002 ||
          this.shakeTrauma > 0);
      return;
    }

    // Target pivot at character's upper torso/shoulder with subtle over-the-shoulder right offset.
    const rx = Math.cos(this.yaw),
      rz = Math.sin(this.yaw),
      baseX = this.pos.x,
      baseY = visualFeet + this.currentPivotHeight,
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
      const kXZ = 1 - Math.exp(-dt * (this.biking ? 22 : 18));
      const kY = 1 - Math.exp(-dt * (this.grounded ? 9.5 : 14));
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
    this.applyCameraShake();

    const pivotErr = Math.hypot(px - this.pivot.x, py - this.pivot.y, pz - this.pivot.z);
    const distErr = Math.abs(hit.dist - this.actualCamDist) + Math.abs(this.targetCamDist - this.camDist);
    const lookErr = Math.abs(this.pendingYaw) + Math.abs(this.pendingPitch) + Math.abs(this.feet - visualFeet);
    this.camSettling =
      !snap && (pivotErr > 0.004 || distErr > 0.008 || lookErr > 0.002 || formErr > 0.002 || this.shakeTrauma > 0);
  }

  private landOn(biking: boolean, y: number) {
    const impact = -this.vy;
    this.feet = y;
    this.groundY = y;
    this.vy = 0;
    this.grounded = true;
    this.gliding = false;
    this.flapTimer = 0;
    this.impulseAir = false;
    this.settling = false;
    this.onLand?.(impact);
    if (biking) this.vel.multiplyScalar(this.stunt.land(impact, y));
  }

  /** True while user input, motion, gravity, camera easing, shake, or a pending tile landing needs another frame. */
  active(): boolean {
    return (
      this.keys.size > 0 ||
      this.mouse !== null ||
      this.touches.size > 0 ||
      this.flyVertical !== 0 ||
      this.jumpHeld ||
      this.shakeTrauma > 0 ||
      Math.abs(this.pendingYaw) > 1e-5 ||
      Math.abs(this.pendingPitch) > 1e-5 ||
      this.vel.lengthSq() > 1e-4 ||
      !this.grounded ||
      this.settling ||
      this.swimming ||
      (this.biking && this.stunt.busy) ||
      this.camSettling ||
      this.pendingLand !== null
    );
  }

  /** Returns true while anything moved this frame. */
  update(dt: number): boolean {
    if (this.lastFlyingClass !== (this.mode === 'fly')) {
      this.syncBodyClasses();
    }

    const x0 = this.camPos.x,
      y0 = this.camPos.y,
      z0 = this.camPos.z,
      px0 = this.pos.x,
      py0 = this.pos.y,
      pz0 = this.pos.z,
      yaw0 = this.yaw,
      pitch0 = this.pitch;

    if (this.turnVec.x || this.turnVec.y) {
      // Finer near the middle, for aiming.
      const g = Math.sqrt(this.turnVec.length()) * Math.min(dt, 0.1);
      this.addLookDelta(this.turnVec.x * g * TURN_YAW, this.turnVec.y * g * TURN_PITCH);
    }

    // Mobile single-joystick fixed POV: steering left/right with the move stick smoothly follows behind the player,
    // and pitch settles back to a clean over-the-shoulder angle when not actively swiping to look.
    if (this.stickVec.lengthSq() > 0.01 && !this.isLooking()) {
      const stickStep = Math.min(dt, 0.1);
      const steerRate = this.mode === 'fly' ? 1.55 : this.biking ? 2.1 : 1.75;
      if (Math.abs(this.stickVec.x) > 0.08) {
        this.yaw += this.stickVec.x * steerRate * stickStep;
      }
      if (this.mode === 'walk' && this.camMode === 'third' && performance.now() - this.lastTouchLookAt > 2400) {
        const targetPitch = -0.22;
        this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-stickStep * 2.4));
      }
    }

    // Smoothly consume accumulated mouse/touch look deltas to remove pointer micro-stutter.
    if (this.pendingYaw !== 0 || this.pendingPitch !== 0) {
      const lk = 1 - Math.exp(-dt * 42);
      const dyaw = Math.abs(this.pendingYaw) < 1e-5 ? this.pendingYaw : this.pendingYaw * lk;
      const dpitch = Math.abs(this.pendingPitch) < 1e-5 ? this.pendingPitch : this.pendingPitch * lk;
      this.yaw += dyaw;
      this.pitch = this.clampPitch(this.pitch + dpitch);
      this.pendingYaw -= dyaw;
      this.pendingPitch -= dpitch;
      if (Math.abs(this.pendingYaw) < 1e-5) this.pendingYaw = 0;
      if (Math.abs(this.pendingPitch) < 1e-5) this.pendingPitch = 0;
    }

    // Resolve a deferred landing as soon as the leaf tile arrives.
    if (this.pendingLand && this.mode === 'walk') {
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        if (this.pendingLand.kind === 'land') {
          const landed = this.walk.land(this.pos.x, this.pos.z, this.pendingLand.fromY);
          if (landed) {
            this.pos.x = landed.x;
            this.pos.z = landed.z;
            this.feet = landed.y;
            this.smoothFeet = landed.y;
            this.smoothFeetInit = true;
            this.groundY = landed.y;
            this.pos.y = this.feet + this.currentEye;
          }
        } else {
          const g = this.walk.floor(this.pos.x, this.pos.z, this.feet);
          if (g !== null) {
            this.feet = g;
            this.smoothFeet = g;
            this.smoothFeetInit = true;
            this.groundY = g;
            this.pos.y = g + this.currentEye;
          } else {
            const landed = this.walk.land(this.pos.x, this.pos.z, this.pendingLand.fromY);
            if (landed) {
              this.pos.x = landed.x;
              this.pos.z = landed.z;
              this.feet = landed.y;
              this.smoothFeet = landed.y;
              this.smoothFeetInit = true;
              this.groundY = landed.y;
              this.pos.y = landed.y + this.currentEye;
            }
          }
        }
        this.pendingLand = null;
        this.grounded = true;
        this.vy = 0;
        this.pivotInit = false;
        this.updateCamera(dt, true);
        this.onTeleport?.();
      } else {
        // Hold still until leaf collision loads so we never drop into a building or beneath a deck.
        this.updateCamera(dt, false);
        return false;
      }
    }

    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stickVec.y;
    const s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stickVec.x;
    const w = this.mode === 'walk';
    const biking = w && this.biking;
    const sinY = Math.sin(this.yaw),
      cosY = Math.cos(this.yaw);

    // Horizontal move vector relative to camera yaw (flat in both walk and Minecraft-style fly).
    let wantX = sinY * f + cosY * s;
    let wantZ = -cosY * f + sinY * s;
    const wantRawMag = Math.hypot(wantX, wantZ);
    if (wantRawMag > 1) {
      wantX /= wantRawMag;
      wantZ /= wantRawMag;
    }
    const inputMag = Math.min(1, wantRawMag);

    if (w) {
      if (this.externalBoostTimer > 0) {
        this.externalBoostTimer = Math.max(0, this.externalBoostTimer - dt);
        if (this.externalBoostTimer <= 0) this.externalBoostFactor = 1;
      }
      if (this.swimLeapTimer > 0) {
        this.swimLeapTimer = Math.max(0, this.swimLeapTimer - dt);
      }

      const fast = k('ShiftLeft', 'ShiftRight') === 1 || this.stickSprint;
      const swimming = this.swimWaterY !== null;

      if (swimming) {
        this.bikeHeadingInit = false;
        if (this.stunt.busy) this.stunt.reset();
        this.bikeSteer *= Math.exp(-dt * 12);
        this.bikeLean *= Math.exp(-dt * 12);
        if (Math.abs(this.bikeSteer) < 1e-4) this.bikeSteer = 0;
        if (Math.abs(this.bikeLean) < 1e-4) this.bikeLean = 0;

        const swimSpeed = (fast ? 6.8 : 4.8) * this.boost * this.externalBoostFactor;
        this.sprinting = fast && inputMag > 0.2;
        if (inputMag > 0.05) this.moveDir.set(wantX, wantZ);
        else this.moveDir.set(0, 0);

        const kSwim = 1 - Math.exp(-dt * (inputMag > 0.05 ? 5.2 : 3.2));
        this.vel.x += (wantX * swimSpeed - this.vel.x) * kSwim;
        this.vel.z += (wantZ * swimSpeed - this.vel.z) * kSwim;
        this.vel.y = 0;

        const waterY = this.swimWaterY!;
        const floatSubmerge = Math.max(0.18, this.currentEye - 0.44);
        const targetFeet = waterY - floatSubmerge;
        const minSwimFeet = waterY - Math.max(floatSubmerge + 0.37, Math.min(this.swimDepth - 0.05, floatSubmerge + 0.45));

        const nx = this.pos.x + this.vel.x * dt;
        const nz = this.pos.z + this.vel.z * dt;
        if (this.walk.loaded(this.pos.x, this.pos.z)) {
          const leaping = this.swimLeapTimer > 0 || this.vy > 2;
          // Allow stepping cleanly over low <= 1.1 m pool coping rims when jumping out of water.
          const moveY = leaping ? Math.max(this.feet, waterY + 0.55) : Math.max(this.feet, waterY - 0.55);
          let res = this.walk.move(this.pos.x, this.pos.z, nx, nz, moveY);
          if (leaping && res.blocked) {
            const clearRes = this.walk.move(this.pos.x, this.pos.z, nx, nz, Math.max(moveY, this.feet + 1.1));
            if (!clearRes.unloaded && !this.walk.isInsideBuilding(clearRes.x, clearRes.z, clearRes.y)) {
              res = clearRes;
            }
          }
          this.pos.x = res.x;
          this.pos.z = res.z;

          if ((this.swimLeapTimer > 0 && this.vy > 0) || this.feet > targetFeet + 0.22) {
            this.vy = Math.max(-24, this.vy - GRAVITY * dt);
            let nextFeet = this.feet + this.vy * dt;
            if (this.vy > 0) {
              const ceil = this.walk.ceiling(this.pos.x, this.pos.z, this.feet + Walk.TALL - 0.1, nextFeet + Walk.TALL);
              if (ceil !== null) {
                nextFeet = Math.min(nextFeet, ceil - Walk.TALL);
                this.vy = 0;
              }
            }
            const deckBelow = this.walk.surfaceBelow(this.pos.x, this.pos.z, Math.max(this.feet, nextFeet) + 0.15);
            if (this.vy <= 0 && deckBelow !== null && deckBelow >= waterY - 0.12 && nextFeet <= deckBelow) {
              this.feet = deckBelow;
              this.groundY = deckBelow;
              this.vy = 0;
              this.grounded = true;
            } else {
              this.feet = nextFeet;
              this.grounded = false;
            }
          } else {
            const err = targetFeet - this.feet;
            this.vy += (err * 24.0 - this.vy * 6.0) * dt;
            this.feet += this.vy * dt;
            if (this.feet < minSwimFeet) {
              this.feet = minSwimFeet;
              if (this.vy < 0) this.vy *= -0.15;
            }
            const poolFloor = this.walk.surfaceBelow(this.pos.x, this.pos.z, waterY + 0.05);
            if (poolFloor !== null && poolFloor < waterY - 0.35) {
              this.groundY = poolFloor;
              if (this.feet < poolFloor) {
                this.feet = poolFloor;
                if (this.vy < 0) this.vy = 0;
              }
            } else {
              this.groundY = minSwimFeet;
            }
            this.grounded = false;
          }
          this.settling = Math.abs(this.vy) > 0.02 || Math.abs(this.feet - targetFeet) > 0.01;

          if (!this.smoothFeetInit) {
            this.smoothFeet = this.feet;
            this.smoothFeetInit = true;
          } else {
            this.smoothFeet += (this.feet - this.smoothFeet) * (1 - Math.exp(-dt * 18));
            if (Math.abs(this.feet - this.smoothFeet) < 0.001) this.smoothFeet = this.feet;
          }
          this.pos.y = this.feet + this.currentEye;
        } else {
          this.vel.set(0, 0, 0);
        }

        if (inputMag < 0.05 && this.vel.lengthSq() < 0.04 * 0.04) this.vel.set(0, 0, 0);
      } else if (biking) {
        if (!this.bikeHeadingInit) {
          this.bikeHeading = this.yaw;
          this.bikeHeadingInit = true;
        }
        const curSpeed = Math.hypot(this.vel.x, this.vel.z);
        let targetSteer = 0;
        let targetLean = 0;

        if (!this.grounded && curSpeed > 4) {
          // Wheels off the ground: keep going, steering only spins the bike.
        } else if (inputMag > 0.05) {
          const targetHeading = Math.atan2(wantX, -wantZ);
          let diff = targetHeading - this.bikeHeading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;

          if (Math.abs(diff) > 2.25 && curSpeed > 2.2) {
            // Braking against current momentum before reversing cleanly.
            const nextSpeed = Math.max(0, curSpeed * Math.exp(-dt * 8.5) - 2.5 * dt);
            this.vel.x = Math.sin(this.bikeHeading) * nextSpeed;
            this.vel.z = -Math.cos(this.bikeHeading) * nextSpeed;
          } else {
            const maxTurn = THREE.MathUtils.lerp(6.0, 3.0, THREE.MathUtils.clamp(curSpeed / BIKE_SPRINT_SPEED, 0, 1));
            const turnStep = THREE.MathUtils.clamp(diff, -maxTurn * dt, maxTurn * dt);
            this.bikeHeading += turnStep;

            const topSpeed =
              (fast ? BIKE_SPRINT_SPEED : BIKE_CRUISE_SPEED) *
              inputMag *
              Math.min(1.5, this.boost * this.externalBoostFactor);
            const accelRate = topSpeed > curSpeed ? 4.4 : 5.5;
            const nextSpeed = curSpeed + (topSpeed - curSpeed) * (1 - Math.exp(-dt * accelRate));
            this.vel.x = Math.sin(this.bikeHeading) * nextSpeed;
            this.vel.z = -Math.cos(this.bikeHeading) * nextSpeed;

            const steerCmd = THREE.MathUtils.clamp(diff, -0.85, 0.85);
            targetSteer = THREE.MathUtils.clamp(steerCmd * 0.65, -0.55, 0.55);
            const speedFactor = THREE.MathUtils.clamp(nextSpeed / BIKE_CRUISE_SPEED, 0, 1.25);
            targetLean = THREE.MathUtils.clamp(steerCmd * 0.42 * speedFactor, -0.36, 0.36);
          }
        } else {
          // Smooth freewheel coast-out.
          const nextSpeed = curSpeed * Math.exp(-dt * 2.6);
          if (nextSpeed < 0.06) {
            this.vel.x = 0;
            this.vel.z = 0;
          } else {
            this.vel.x = Math.sin(this.bikeHeading) * nextSpeed;
            this.vel.z = -Math.cos(this.bikeHeading) * nextSpeed;
          }
        }
        this.vel.y = 0;

        this.bikeSteer += (targetSteer - this.bikeSteer) * (1 - Math.exp(-dt * 12));
        this.bikeLean += (targetLean - this.bikeLean) * (1 - Math.exp(-dt * 9));
        if (Math.abs(this.bikeSteer) < 1e-4) this.bikeSteer = 0;
        if (Math.abs(this.bikeLean) < 1e-4) this.bikeLean = 0;

        const bikeSpeed = Math.hypot(this.vel.x, this.vel.z);
        this.sprinting = fast && bikeSpeed > 3.0 && inputMag > 0.2;
        if (bikeSpeed > 0.08 || inputMag > 0.05) {
          this.moveDir.set(Math.sin(this.bikeHeading), -Math.cos(this.bikeHeading));
        } else {
          this.moveDir.set(0, 0);
        }
      } else {
        this.bikeHeadingInit = false;
        if (this.stunt.busy) this.stunt.reset();
        this.bikeSteer *= Math.exp(-dt * 12);
        this.bikeLean *= Math.exp(-dt * 12);
        if (Math.abs(this.bikeSteer) < 1e-4) this.bikeSteer = 0;
        if (Math.abs(this.bikeLean) < 1e-4) this.bikeLean = 0;

        const speedMul = !this.riding ? FORM_CONFIG[this.form].speedMul : 1;
        const speed = (fast ? 6.5 : 3.2) * this.boost * this.externalBoostFactor * speedMul;
        this.sprinting = fast && inputMag > 0.2;
        if (inputMag > 0.05) this.moveDir.set(wantX, wantZ);
        else this.moveDir.set(0, 0);

        if (!this.grounded && this.impulseAir) {
          // Preserve RPG rocket-jump horizontal momentum until landing with gentle air drag & strafing.
          const drag = Math.exp(-dt * 0.45);
          this.vel.x *= drag;
          this.vel.z *= drag;
          if (inputMag > 0.05) {
            const steer = (1 - Math.exp(-dt * 1.8)) * 0.55;
            this.vel.x += (wantX * speed - this.vel.x) * steer;
            this.vel.z += (wantZ * speed - this.vel.z) * steer;
          }
          this.vel.y = 0;
        } else {
          const curH = Math.hypot(this.vel.x, this.vel.z);
          const dot =
            curH > 0.1 && inputMag > 0.05 ? (this.vel.x * wantX + this.vel.z * wantZ) / (curH * inputMag) : 1;
          let rate: number;
          if (!this.grounded) {
            rate = inputMag > 0.05 ? 5.5 : 2.2;
          } else if (inputMag > 0.05) {
            rate = dot < 0 ? 16.5 : 13.5;
          } else {
            rate = 11.5;
          }
          const kVel = 1 - Math.exp(-dt * rate);
          this.vel.x += (wantX * speed - this.vel.x) * kVel;
          this.vel.z += (wantZ * speed - this.vel.z) * kVel;
          this.vel.y = 0;
        }
      }

      if (!swimming) {
      if (this.coyote > 0) this.coyote = Math.max(0, this.coyote - dt);
      const nx = this.pos.x + this.vel.x * dt,
        nz = this.pos.z + this.vel.z * dt;
      if (this.walk.loaded(this.pos.x, this.pos.z)) {
        // Anti-stuck safeguard: if clipped inside a solid building/wall or dropped under terrain, eject cleanly to nearest open ground.
        const approxG = this.walk.approxGround(this.pos.x, this.pos.z);
        if (
          this.walk.isInsideBuilding(this.pos.x, this.pos.z, this.feet) ||
          (approxG !== null && this.feet < approxG - 4.0)
        ) {
          const safeFrom = Math.max(this.feet + 4.5, (approxG ?? this.feet) + 4.5);
          const safe = this.walk.land(this.pos.x, this.pos.z, safeFrom);
          if (safe) {
            this.pos.x = safe.x;
            this.pos.z = safe.z;
            this.feet = safe.y;
            this.smoothFeet = safe.y;
            this.groundY = safe.y;
            this.vy = 0;
            this.grounded = true;
            this.impulseAir = false;
            this.vel.set(0, 0, 0);
            this.pos.y = this.feet + this.currentEye;
          }
        } else {
          const [rx, rz] = this.walk.resolve(this.pos.x, this.pos.z, this.feet);
          if ((rx - this.pos.x) * (rx - this.pos.x) + (rz - this.pos.z) * (rz - this.pos.z) > 0.0025) {
            this.pos.x = rx;
            this.pos.z = rz;
          }
        }
        const moveY = this.swimLeapTimer > 0 ? Math.max(this.feet, this.feet + 0.5) : this.feet;
        const res = this.walk.move(this.pos.x, this.pos.z, nx, nz, moveY);
        this.pos.x = res.x;
        this.pos.z = res.z;
        if (biking && res.blocked) {
          // Damp bike momentum on wall impact so it feels solid.
          const movedX = (res.x - px0) / dt,
            movedZ = (res.z - pz0) / dt;
          const damp = 1 - Math.exp(-dt * 12);
          this.vel.x += (movedX - this.vel.x) * damp;
          this.vel.z += (movedZ - this.vel.z) * damp;
        }

        // A step met in the air lifts the feet onto it, so nobody ends up under a staircase.
        if (!this.grounded && res.y > this.feet) {
          this.feet = res.y;
          if (this.vy <= 0) this.landOn(biking, res.y);
        }
        if (this.grounded) {
          this.gliding = false;
          this.flapTimer = 0;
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
              const lift = biking ? this.stunt.roll(dt, g, this.actualVel.length()) : null;
              if (lift !== null) {
                this.grounded = false;
                this.coyote = COYOTE_TIME;
                this.vy = lift;
                this.settling = true;
              }
            }
          } else {
            this.settling = false;
          }
        } else {
          // Airborne (jumping or falling).
          this.vy = Math.max(-28, this.vy - GRAVITY * dt);
          const jumpHeld = this.keys.has('Space') || this.jumpHeld;
          if (this.form === 'chicken' && !biking && !this.riding && jumpHeld && this.vy < -1.8) {
            if (!this.gliding) {
              this.gliding = true;
              this.flapTimer = 0;
            }
            if (this.vy < -2.1) {
              this.vy += (-2.1 - this.vy) * (1 - Math.exp(-dt * 14));
            }
            this.flapTimer -= dt;
            if (this.flapTimer <= 0) {
              this.flapTimer = 0.22;
              this.onFlap?.();
            }
          } else {
            this.gliding = false;
            this.flapTimer = 0;
          }
          if (biking) this.stunt.fly(dt, s, this.vy, Math.hypot(this.vel.x, this.vel.z), this.feet);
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
            this.landOn(biking, below);
          } else {
            this.feet = nextFeet;
            this.settling = true;
          }
        }

        if (!this.smoothFeetInit) {
          this.smoothFeet = this.feet;
          this.smoothFeetInit = true;
        } else {
          const feetRate = this.grounded ? 14 : 24;
          this.smoothFeet += (this.feet - this.smoothFeet) * (1 - Math.exp(-dt * feetRate));
          if (Math.abs(this.feet - this.smoothFeet) < 0.001) this.smoothFeet = this.feet;
        }
        this.pos.y = this.feet + this.currentEye;
      } else {
        // Leaf not loaded yet: hold position so we never walk through unloaded walls or fall.
        this.vel.set(0, 0, 0);
      }

      if (inputMag < 0.05 && this.vel.lengthSq() < 0.04 * 0.04) this.vel.set(0, 0, 0);
      }
    } else {
      // Minecraft creative flight: flat yaw-relative WASD, Space up, Shift/Q down, Ctrl or 2xW boost (2.2x).
      this.gliding = false;
      this.flapTimer = 0;
      this.impulseAir = false;
      this.bikeHeadingInit = false;
      this.bikeSteer = 0;
      this.bikeLean = 0;
      this.moveDir.set(0, 0);

      const boost = k('ControlLeft', 'ControlRight') === 1 || this.flyBoostLatch || this.stickSprint;
      const vertInput = THREE.MathUtils.clamp(
        k('Space') - k('ShiftLeft', 'ShiftRight', 'KeyQ') + this.flyVertical,
        -1,
        1,
      );
      const baseFly = THREE.MathUtils.clamp(this.above() * 0.85, 14, 180);
      const flySpeed = baseFly * (boost ? 2.2 : 1);
      const vertSpeed = THREE.MathUtils.clamp(this.above() * 0.55, 10, 90) * (boost ? 1.8 : 1);
      this.sprinting = boost && (inputMag > 0.05 || Math.abs(vertInput) > 0.05);

      const kh = 1 - Math.exp(-dt * (inputMag > 0.05 ? 10.0 : 6.8));
      const kv = 1 - Math.exp(-dt * (Math.abs(vertInput) > 0.05 ? 11.0 : 8.5));
      this.vel.x += (wantX * flySpeed - this.vel.x) * kh;
      this.vel.z += (wantZ * flySpeed - this.vel.z) * kh;
      this.vel.y += (vertInput * vertSpeed - this.vel.y) * kv;

      this.pos.addScaledVector(this.vel, dt);
      const g = this.walk.approxGround(this.pos.x, this.pos.z);
      if (g !== null && this.pos.y < g + 1.2) {
        this.pos.y = g + 1.2;
        if (this.vel.y < 0) this.vel.y = 0;
      }

      const stopH = Math.max(0.1, flySpeed * 0.008);
      if (inputMag < 0.05 && Math.hypot(this.vel.x, this.vel.z) < stopH) {
        this.vel.x = 0;
        this.vel.z = 0;
      }
      if (Math.abs(vertInput) < 0.05 && Math.abs(this.vel.y) < 0.08) {
        this.vel.y = 0;
      }
    }

    const avx = (this.pos.x - px0) / dt,
      avz = (this.pos.z - pz0) / dt;
    const maxPlausible =
      biking || this.boost > 1 || this.externalBoostFactor > 1 || this.impulseAir || !this.grounded ? 40 : 16;
    if (Math.hypot(avx, avz) > maxPlausible) {
      this.actualVel.set(0, 0);
    } else {
      const vk = 1 - Math.exp(-dt * 14);
      this.actualVel.x += (avx - this.actualVel.x) * vk;
      this.actualVel.y += (avz - this.actualVel.y) * vk;
      if (this.actualVel.lengthSq() < 1e-4) this.actualVel.set(0, 0);
    }

    if (biking) {
      const actualSpeed = this.actualVel.length();
      this.wheelSpin = (this.wheelSpin + (actualSpeed / BIKE_WHEEL_RADIUS) * dt) % (Math.PI * 2000);
    }

    this.updateCamera(dt, false);

    return (
      this.shakeTrauma > 0 ||
      Math.abs(this.camPos.x - x0) +
        Math.abs(this.camPos.y - y0) +
        Math.abs(this.camPos.z - z0) +
        Math.abs(this.pos.x - px0) +
        Math.abs(this.pos.y - py0) +
        Math.abs(this.pos.z - pz0) +
        Math.abs(this.yaw - yaw0) +
        Math.abs(this.pitch - pitch0) >
      1e-5
    );
  }
}
