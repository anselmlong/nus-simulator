import * as THREE from 'three';
import type {
  CharacterRig,
  FunModeConfig,
  MoveMode,
  PlayerAppearance,
  TerrainQuery,
} from '../types';
import { createCharacterMesh } from './avatar';

export type CameraMode = 'third' | 'shoulder' | 'first' | 'orbit';

export interface PlayerAudioCallbacks {
  onJump?: () => void;
  onLand?: (impact: number) => void;
  onBikeBell?: () => void;
  onBikeToggle?: (on: boolean) => void;
  onWebShoot?: () => void;
  onChargeRelease?: () => void;
}

const PLAYER_RADIUS = 0.36;
const PLAYER_HEIGHT = 1.72;
const GRAVITY = 24.0;
const WALK_SPEED = 5.5;
const SPRINT_SPEED = 10.5;
const JUMP_VELOCITY = 9.6;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER_TIME = 0.14;
const STEP_UP_HEIGHT = 0.62;
const GROUND_SNAP_DIST = 0.55;

const BIKE_BASE_SPEED = 13.8;
const BIKE_SPRINT_SPEED = 19.5;
const BIKE_MAX_DOWNHILL_SPEED = 23.0;

const WALLRUN_SPEED = 11.4;
const WALLRUN_MAX_TIME = 1.85;
const GLIDE_SINK_SPEED = -2.35;
const GLIDE_CRUISE_SPEED = 11.8;
const GLIDE_DIVE_SPEED = 16.0;
const CHARGE_DURATION = 1.05;
const CHARGE_MIN_JUMP = 10.2;
const CHARGE_MAX_JUMP = 20.0;
const CLIMB_DURATION = 0.34;

const CAM_DIST_MIN = 3.0;
const CAM_DIST_MAX = 14.0;
const CAMERA_MODES: CameraMode[] = ['third', 'shoulder', 'first', 'orbit'];

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export class PlayerController {
  public readonly rig: CharacterRig;
  public readonly position = new THREE.Vector3();
  public readonly velocity = new THREE.Vector3();
  public yaw = 0;
  public pitch = -0.22;
  public mode: MoveMode = 'walk';
  public cameraMode: CameraMode = 'third';
  /** Optional extra camera obstacles (e.g. moving buses) — returns true if the point is inside one */
  public cameraBlocker: ((x: number, y: number, z: number) => boolean) | null = null;
  public funMode: FunModeConfig = {
    enabled: true,
    creativeFly: true,
    webSwing: true,
    wallRun: true,
    glide: true,
    chargeJump: true,
    ledgeClimb: true,
  };
  public enabled = true;
  public ridingBusId: string | null = null;
  public chargeProgress = 0;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly terrain: TerrainQuery;
  private readonly audio?: PlayerAudioCallbacks;

  // Input state
  private readonly keys = new Set<string>();
  private mobileMoveX = 0;
  private mobileMoveZ = 0;
  private mobileSprint = false;
  private mobileGlideToggle = false;
  private mobileCharging = false;
  private isPointerLocked = false;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeTouchId: number | null = null;

  // Movement & parkour internals
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airTime = 0;
  private spaceHeld = false;
  private lastSpaceTapTime = 0;
  private flyGroundTouchTime = 0;
  private busJustBoarded = false;
  private bikeSpeed = 0;
  private bikeLean = 0;
  private bikePitch = 0;

  // Web swing state
  private swingAnchor = new THREE.Vector3();
  private swingLength = 15;
  private swingTime = 0;
  private swingToggledByMobile = false;

  // Wallrun state
  private wallNormalX = 0;
  private wallNormalZ = 0;
  private wallTanX = 0;
  private wallTanZ = 0;
  private wallSide = 0; // -1 left, +1 right
  private wallRunTimer = 0;
  private wallRunCooldown = 0;

  // Ledge climb state
  private climbStart = new THREE.Vector3();
  private climbEnd = new THREE.Vector3();
  private climbProgress = 0;

  // Camera internals
  private cameraYaw = 0;
  private desiredCamDist = 6.2;
  private currentCamDist = 6.2;
  private smoothCamPos = new THREE.Vector3();
  private smoothLookTarget = new THREE.Vector3();
  private cameraInitialized = false;

  // Visual effects (tether + charge ring)
  private readonly tetherGroup: THREE.Group;
  private readonly tetherCore: THREE.Mesh;
  private readonly tetherHalo: THREE.Mesh;
  private readonly tetherAnchorOrb: THREE.Mesh;
  private readonly chargeRingGroup: THREE.Group;
  private readonly chargeOuterMat: THREE.MeshBasicMaterial;
  private readonly chargeInnerMat: THREE.MeshBasicMaterial;

  // Reusable scratch vectors (zero per-frame GC)
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  // Bound event listeners
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onMouseDownBound: (e: MouseEvent) => void;
  private readonly onMouseMoveBound: (e: MouseEvent) => void;
  private readonly onMouseUpBound: () => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onPointerLockChangeBound: () => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    terrain: TerrainQuery,
    appearance: PlayerAppearance,
    audio?: PlayerAudioCallbacks
  ) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.terrain = terrain;
    this.audio = audio;

    this.rig = createCharacterMesh(appearance);
    this.scene.add(this.rig.root);

    // Glowing 3D web-swing tether
    this.tetherGroup = new THREE.Group();
    this.tetherGroup.visible = false;
    const coreGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 6);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.95,
    });
    this.tetherCore = new THREE.Mesh(coreGeo, coreMat);

    const haloGeo = new THREE.CylinderGeometry(0.068, 0.068, 1, 6);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38d9ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tetherHalo = new THREE.Mesh(haloGeo, haloMat);

    const orbGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xef7c00,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tetherAnchorOrb = new THREE.Mesh(orbGeo, orbMat);
    this.tetherGroup.add(this.tetherCore, this.tetherHalo, this.tetherAnchorOrb);
    this.scene.add(this.tetherGroup);

    // Glowing charge-jump ground ring
    this.chargeRingGroup = new THREE.Group();
    this.chargeRingGroup.visible = false;
    this.chargeOuterMat = new THREE.MeshBasicMaterial({
      color: 0xef7c00,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.74, 32), this.chargeOuterMat);
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.36, 24), this.chargeInnerMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.02;
    this.chargeRingGroup.add(outerRing, innerRing);
    this.scene.add(this.chargeRingGroup);

    // Initialize ground height at origin
    const startY = this.terrain.getGroundHeight(0, 0);
    this.position.set(0, startY, 0);
    this.rig.root.position.copy(this.position);

    // Bind & attach listeners
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onTouchStartBound = this.handleTouchStart.bind(this);
    this.onTouchMoveBound = this.handleTouchMove.bind(this);
    this.onTouchEndBound = this.handleTouchEnd.bind(this);
    this.onBlurBound = this.handleBlur.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);

    this.domElement.addEventListener('mousedown', this.onMouseDownBound);
    this.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    this.domElement.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.domElement.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    this.domElement.addEventListener('touchend', this.onTouchEndBound);
    this.domElement.addEventListener('touchcancel', this.onTouchEndBound);
  }

  // =========================================================================
  // PUBLIC API
  // =========================================================================

  public setAppearance(appearance: PlayerAppearance): void {
    this.rig.setAppearance(appearance);
  }

  /** (x, z), or the nearest spot around it the player can walk 40 m away from: map clicks and area
   *  centres can fall inside a solid building or a closed courtyard. */
  private findOpenSpot(x: number, z: number): [number, number] {
    const T = this.terrain;
    const STEP = 0.5;
    const seen = new Set<string>(); // half-metre cells already walked, shared: a closed pocket is searched once
    const escapes = (sx: number, sz: number): boolean => {
      const sy = T.getGroundHeight(sx, sz);
      if (T.resolveHorizontal(sx, sy, sz, PLAYER_RADIUS, PLAYER_HEIGHT).hitWall) return false;
      const stack: [number, number, number][] = [[sx, sy, sz]];
      while (stack.length && seen.size < 60000) {
        const [cx, cy, cz] = stack.pop()!;
        if (Math.hypot(cx - sx, cz - sz) > 40) return true;
        for (let a = 0; a < 4; a++) {
          const nx = cx + (a === 0 ? STEP : a === 1 ? -STEP : 0);
          const nz = cz + (a === 2 ? STEP : a === 3 ? -STEP : 0);
          const key = `${Math.round(nx / STEP)},${Math.round(nz / STEP)}`;
          if (seen.has(key)) continue;
          if (T.resolveHorizontal(nx, cy, nz, PLAYER_RADIUS, PLAYER_HEIGHT).hitWall) continue;
          const ny = T.getSurfaceHeight(nx, nz, cy + STEP_UP_HEIGHT);
          if (Math.abs(ny - cy) > STEP_UP_HEIGHT) continue;
          seen.add(key);
          stack.push([nx, ny, nz]);
        }
      }
      return false;
    };
    for (let r = 0; r <= 80; r += 2) {
      const n = Math.max(1, Math.ceil((2 * Math.PI * r) / 3));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const sx = x + Math.cos(a) * r;
        const sz = z + Math.sin(a) * r;
        if (escapes(sx, sz)) return [sx, sz];
      }
    }
    return [x, z];
  }

  public teleport(x: number, z: number, yaw?: number): void {
    const [ox, oz] = this.findOpenSpot(x, z);
    const rawGround = this.terrain.getGroundHeight(ox, oz);
    const resolved = this.terrain.resolveHorizontal(ox, rawGround, oz, PLAYER_RADIUS, PLAYER_HEIGHT);
    const surfaceY = this.terrain.getSurfaceHeight(resolved.x, resolved.z, rawGround + 1.5);

    this.position.set(resolved.x, surfaceY, resolved.z);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.coyoteTimer = COYOTE_TIME;
    this.airTime = 0;
    this.chargeProgress = 0;
    this.mobileCharging = false;
    this.mobileGlideToggle = false;
    this.bikeSpeed = 0;
    this.bikeLean = 0;
    this.tetherGroup.visible = false;
    this.chargeRingGroup.visible = false;

    if (this.ridingBusId !== null) {
      this.ridingBusId = null;
      this.rig.root.visible = true;
    }
    if (this.mode !== 'bike') {
      this.mode = 'walk';
    }

    if (typeof yaw === 'number' && Number.isFinite(yaw)) {
      this.yaw = yaw;
      this.cameraYaw = yaw;
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.set(0, this.yaw, 0);
    this.cameraInitialized = false;
  }

  public toggleBike(): void {
    if (this.ridingBusId !== null) return;
    if (this.mode === 'bike') {
      this.mode = this.grounded ? 'walk' : 'air';
      this.bikeSpeed = 0;
      this.bikeLean = 0;
      this.bikePitch = 0;
      this.audio?.onBikeToggle?.(false);
    } else {
      this.cancelParkourStates();
      this.mode = 'bike';
      this.bikeSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      this.audio?.onBikeToggle?.(true);
    }
  }

  public cycleCamera(): void {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.setCameraMode(next);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === 'first' || mode === 'shoulder') {
      this.yaw = this.cameraYaw;
    }
    this.syncFirstPersonVisibility();
  }

  public boardBus(busId: string): void {
    this.cancelParkourStates();
    this.ridingBusId = busId;
    this.busJustBoarded = true;
    this.mode = 'bus';
    this.velocity.set(0, 0, 0);
    this.bikeSpeed = 0;
    this.rig.root.visible = false;
  }

  public exitBus(x: number, y: number, z: number): void {
    this.ridingBusId = null;
    this.busJustBoarded = false;
    this.mode = 'walk';
    this.rig.root.visible = true;
    this.syncFirstPersonVisibility();

    const resolved = this.terrain.resolveHorizontal(x, y, z, PLAYER_RADIUS, PLAYER_HEIGHT);
    const groundY = this.terrain.getSurfaceHeight(resolved.x, resolved.z, y + 1.5);
    this.position.set(resolved.x, groundY, resolved.z);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.rig.root.position.copy(this.position);
  }

  public syncBusPose(x: number, y: number, z: number, yaw: number): void {
    if (this.ridingBusId === null) return;
    this.position.set(x, y, z);
    this.yaw = yaw;
    if (this.busJustBoarded) {
      this.cameraYaw = yaw;
      this.busJustBoarded = false;
    }
    this.rig.root.position.set(x, y, z);
    this.rig.root.rotation.set(0, yaw, 0);
  }

  public setMobileInput(moveX: number, moveZ: number, sprint: boolean): void {
    this.mobileMoveX = THREE.MathUtils.clamp(moveX, -1, 1);
    this.mobileMoveZ = THREE.MathUtils.clamp(moveZ, -1, 1);
    this.mobileSprint = sprint;
  }

  public triggerMobileAction(
    action:
      | 'jump'
      | 'jumpRelease'
      | 'bike'
      | 'bell'
      | 'swing'
      | 'swingRelease'
      | 'glide'
      | 'charge'
      | 'chargeStart'
      | 'chargeRelease'
      | 'camera'
      | (string & {})
  ): void {
    if (!this.enabled) return;
    switch (action) {
      case 'jump':
        if (this.mode === 'swing') {
          this.releaseSwing(true);
        } else if (this.mode === 'wallrun') {
          this.performWallKick();
        } else if (this.mode === 'glide') {
          this.mobileGlideToggle = false;
          this.mode = 'air';
        } else if (!this.grounded && this.mode === 'air' && this.funMode.enabled && this.funMode.glide) {
          this.mobileGlideToggle = true;
          this.mode = 'glide';
        } else {
          this.jumpBufferTimer = JUMP_BUFFER_TIME;
        }
        break;
      case 'jumpRelease':
        this.mobileGlideToggle = false;
        if (this.mode === 'glide') this.mode = 'air';
        break;
      case 'bike':
        this.toggleBike();
        break;
      case 'fly':
        this.toggleFly();
        break;
      case 'bell':
        if (this.mode === 'bike') {
          this.audio?.onBikeBell?.();
        }
        break;
      case 'swing':
        if (this.mode === 'swing') {
          this.releaseSwing(true);
        } else {
          this.tryStartSwing(true);
        }
        break;
      case 'swingRelease':
        if (this.mode === 'swing') {
          this.releaseSwing(true);
        }
        break;
      case 'glide':
        if (!this.grounded && this.funMode.enabled && this.funMode.glide) {
          if (this.mode === 'glide') {
            this.mobileGlideToggle = false;
            this.mode = 'air';
          } else if (this.mode === 'air') {
            this.mobileGlideToggle = true;
            this.mode = 'glide';
          }
        }
        break;
      case 'charge':
        if (this.mobileCharging || this.chargeProgress > 0.05) {
          this.mobileCharging = false;
          this.releaseChargeJump();
        } else if (this.grounded && this.funMode.enabled && this.funMode.chargeJump) {
          this.mobileCharging = true;
        }
        break;
      case 'chargeStart':
        if (this.grounded && this.funMode.enabled && this.funMode.chargeJump) {
          this.mobileCharging = true;
        }
        break;
      case 'chargeRelease':
        this.mobileCharging = false;
        this.releaseChargeJump();
        break;
      case 'camera':
        this.cycleCamera();
        break;
    }
  }

  public getSpeed(): number {
    if (this.mode === 'bike') {
      return Math.abs(this.bikeSpeed);
    }
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  public update(dt: number, isRaining = false): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (safeDt <= 0) return;

    if (this.wallRunCooldown > 0) {
      this.wallRunCooldown = Math.max(0, this.wallRunCooldown - safeDt);
    }

    if (this.ridingBusId !== null || this.mode === 'bus') {
      this.tetherGroup.visible = false;
      this.chargeRingGroup.visible = false;
      this.rig.update(safeDt, {
        speed: 0,
        mode: 'bus',
        grounded: true,
        raining: isRaining,
      });
      this.updateCamera(safeDt);
      return;
    }

    if (!this.enabled) {
      this.rig.update(safeDt, {
        speed: 0,
        mode: this.mode,
        grounded: this.grounded,
        raining: isRaining,
        vy: this.velocity.y,
        charge: 0,
      });
      this.updateCamera(safeDt);
      return;
    }

    // Gather movement input relative to camera yaw
    const inputFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.mobileMoveZ;
    const inputRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.mobileMoveX;

    const inputLen = Math.hypot(inputFwd, inputRight);
    const normFwd = inputLen > 1 ? inputFwd / inputLen : inputFwd;
    const normRight = inputLen > 1 ? inputRight / inputLen : inputRight;
    const isSprinting =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint;

    // Camera-relative basis on XZ plane (local +Z forward: sin(yaw), cos(yaw))
    const camFwdX = Math.sin(this.cameraYaw);
    const camFwdZ = Math.cos(this.cameraYaw);
    const camRightX = -Math.cos(this.cameraYaw);
    const camRightZ = Math.sin(this.cameraYaw);

    const wishX = camFwdX * normFwd + camRightX * normRight;
    const wishZ = camFwdZ * normFwd + camRightZ * normRight;
    const wishMag = Math.min(1, Math.hypot(wishX, wishZ));

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
    }

    // Dispatch by current movement mode
    if (this.mode === 'fly') {
      this.updateFly(safeDt, wishX, wishZ, wishMag, isSprinting);
    } else if (this.mode === 'climb') {
      this.updateClimb(safeDt);
    } else if (this.mode === 'swing') {
      this.updateSwing(safeDt, wishX, wishZ);
    } else if (this.mode === 'wallrun') {
      this.updateWallRun(safeDt, normFwd);
    } else if (this.mode === 'bike') {
      this.updateBike(safeDt, normFwd, normRight, wishX, wishZ, wishMag, isSprinting);
    } else if (this.mode === 'glide') {
      this.updateGlide(safeDt, wishX, wishZ, wishMag, isSprinting);
    } else {
      this.updateFootAndAir(safeDt, wishX, wishZ, wishMag, normFwd, isSprinting);
    }

    // Update rig transform
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    if (this.mode === 'bike') {
      this.rig.root.rotation.z = damp(this.rig.root.rotation.z, this.bikeLean, 12, safeDt);
      this.rig.root.rotation.x = damp(this.rig.root.rotation.x, this.bikePitch, 10, safeDt);
    } else {
      this.rig.root.rotation.z = damp(this.rig.root.rotation.z, 0, 14, safeDt);
      this.rig.root.rotation.x = damp(this.rig.root.rotation.x, 0, 14, safeDt);
    }

    // Update character animations
    this.rig.update(safeDt, {
      speed: this.getSpeed(),
      mode: this.mode,
      grounded: this.grounded,
      raining: isRaining,
      vy: this.velocity.y,
      charge: this.chargeProgress,
      wallSide: this.mode === 'wallrun' ? this.wallSide : 0,
    });

    // Update glowing visual effects
    this.updateTetherVisual(safeDt);
    this.updateChargeRingVisual(safeDt);

    // Update camera
    this.updateCamera(safeDt);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);

    this.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    this.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.domElement.removeEventListener('touchstart', this.onTouchStartBound);
    this.domElement.removeEventListener('touchmove', this.onTouchMoveBound);
    this.domElement.removeEventListener('touchend', this.onTouchEndBound);
    this.domElement.removeEventListener('touchcancel', this.onTouchEndBound);

    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }

    this.scene.remove(this.rig.root);
    this.rig.dispose();

    this.scene.remove(this.tetherGroup);
    this.tetherGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.scene.remove(this.chargeRingGroup);
    this.chargeRingGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  public toggleFly(): void {
    if (this.ridingBusId !== null) return;
    if (this.mode === 'fly') {
      this.mode = this.grounded ? 'walk' : 'air';
      this.flyGroundTouchTime = 0;
      return;
    }
    if (!this.funMode.enabled || !this.funMode.creativeFly) return;
    this.mode = 'fly';
    this.grounded = false;
    this.chargeProgress = 0;
    this.mobileCharging = false;
    this.mobileGlideToggle = false;
    this.flyGroundTouchTime = 0;
    this.velocity.y = Math.max(this.velocity.y, 6.5);
    this.audio?.onJump?.();
  }

  private updateFly(
    dt: number,
    wishX: number,
    wishZ: number,
    wishMag: number,
    isSprinting: boolean
  ): void {
    if (!this.funMode.enabled || !this.funMode.creativeFly) {
      this.mode = 'air';
      return;
    }

    const horizSpeed = isSprinting ? 38.0 : 18.5;
    const vertSpeed = isSprinting ? 24.0 : 13.5;

    const targetVx = wishX * horizSpeed;
    const targetVz = wishZ * horizSpeed;

    let vertInput = 0;
    if (this.keys.has('Space')) vertInput += 1;
    if (this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight')) {
      vertInput -= 1;
    }
    const targetVy = vertInput * vertSpeed;

    this.velocity.x = damp(this.velocity.x, targetVx, 8.5, dt);
    this.velocity.z = damp(this.velocity.z, targetVz, 8.5, dt);
    this.velocity.y = damp(this.velocity.y, targetVy, 9.0, dt);

    if (wishMag > 0.08) {
      const targetYaw = Math.atan2(wishX, wishZ);
      this.yaw = dampAngle(this.yaw, targetYaw, 10, dt);
    }

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Gentle floor clamp & ceiling clamp (up to 260m over Kent Ridge!)
    const groundY = this.terrain.getGroundHeight(this.position.x, this.position.z);
    const maxAlt = groundY + 260;
    if (this.position.y > maxAlt) {
      this.position.y = maxAlt;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    if (this.position.y <= groundY + 0.08) {
      this.position.y = groundY;
      if (this.velocity.y < 0) this.velocity.y = 0;
      if (vertInput < 0) {
        this.flyGroundTouchTime += dt;
        if (this.flyGroundTouchTime >= 0.25) {
          this.grounded = true;
          this.mode = 'walk';
          this.flyGroundTouchTime = 0;
        }
      }
    } else {
      this.flyGroundTouchTime = 0;
      this.grounded = false;
    }
  }

  // =========================================================================
  // FOOT, AIR, CHARGE JUMP, GLIDE, WALLRUN, CLIMB, SWING, BIKE PHYSICS
  // =========================================================================

  private updateFootAndAir(
    dt: number,
    wishX: number,
    wishZ: number,
    wishMag: number,
    normFwd: number,
    isSprinting: boolean
  ): void {
    // Charge jump charging (C held while grounded)
    const chargingHeld =
      (this.keys.has('KeyC') || this.mobileCharging) &&
      this.grounded &&
      this.funMode.enabled &&
      this.funMode.chargeJump;

    if (chargingHeld) {
      this.chargeProgress = Math.min(1, this.chargeProgress + dt / CHARGE_DURATION);
    } else if (!this.grounded && this.chargeProgress > 0) {
      this.chargeProgress = 0;
    }

    // Compute slope-aware max speed
    const groundNormal = this.terrain.getGroundNormal(this.position.x, this.position.z, this.tmpNormal);
    let slopeFactor = 1.0;
    if (this.grounded && wishMag > 0.01) {
      // dot(moveDir, normal): negative = going uphill, positive = going downhill
      const dirX = wishX / wishMag;
      const dirZ = wishZ / wishMag;
      const slopeDot = dirX * groundNormal.x + dirZ * groundNormal.z;
      if (slopeDot < 0) {
        slopeFactor = THREE.MathUtils.clamp(1 + slopeDot * 0.65, 0.72, 1.0);
      } else {
        slopeFactor = THREE.MathUtils.clamp(1 + slopeDot * 0.25, 1.0, 1.12);
      }
    }

    let maxSpeed = (isSprinting ? SPRINT_SPEED : WALK_SPEED) * slopeFactor;
    if (this.chargeProgress > 0) {
      maxSpeed *= THREE.MathUtils.lerp(0.65, 0.28, this.chargeProgress);
    }

    const targetVx = wishX * maxSpeed;
    const targetVz = wishZ * maxSpeed;

    if (this.grounded) {
      const rate = wishMag > 0.05 ? 16 : 14;
      this.velocity.x = damp(this.velocity.x, targetVx, rate, dt);
      this.velocity.z = damp(this.velocity.z, targetVz, rate, dt);
      this.coyoteTimer = COYOTE_TIME;
      this.airTime = 0;
    } else {
      const airRate = wishMag > 0.05 ? 5.2 : 0.7;
      const currHoriz = Math.hypot(this.velocity.x, this.velocity.z);
      const airCap = Math.max(maxSpeed, currHoriz);
      const airTargetX = wishX * airCap;
      const airTargetZ = wishZ * airCap;
      this.velocity.x = damp(this.velocity.x, airTargetX, airRate, dt);
      this.velocity.z = damp(this.velocity.z, airTargetZ, airRate, dt);
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.airTime += dt;
    }

    // Jump execution (coyote time + jump buffer)
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      if (this.chargeProgress > 0.08) {
        this.releaseChargeJump();
      } else {
        this.velocity.y = JUMP_VELOCITY;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.mode = 'air';
        this.audio?.onJump?.();
      }
    }

    // Enter Glide when holding Space while falling
    if (
      !this.grounded &&
      this.funMode.enabled &&
      this.funMode.glide &&
      this.velocity.y < -0.6 &&
      this.airTime > 0.22 &&
      (this.spaceHeld || this.mobileGlideToggle)
    ) {
      this.mode = 'glide';
      return;
    }

    // Gravity
    if (!this.grounded) {
      this.velocity.y -= GRAVITY * dt;
      if (this.velocity.y < -42) this.velocity.y = -42;
    }

    // Integrate & resolve horizontal collisions
    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const col = this.terrain.resolveHorizontal(
      nextX,
      this.position.y,
      nextZ,
      PLAYER_RADIUS,
      PLAYER_HEIGHT
    );

    this.position.x = col.x;
    this.position.z = col.z;

    if (col.hitWall) {
      // Slide velocity cleanly along wall
      const vn = this.velocity.x * col.wallNormalX + this.velocity.z * col.wallNormalZ;
      if (vn < 0) {
        this.velocity.x -= vn * col.wallNormalX;
        this.velocity.z -= vn * col.wallNormalZ;
      }

      // Ledge climb check while airborne near a wall top
      if (
        !this.grounded &&
        this.funMode.enabled &&
        this.funMode.ledgeClimb &&
        (normFwd > 0.2 || this.spaceHeld) &&
        col.wallTopY > this.position.y + 0.45 &&
        col.wallTopY <= this.position.y + 2.35
      ) {
        if (this.tryStartClimb(col.wallNormalX, col.wallNormalZ, col.wallTopY)) {
          return;
        }
      }
    }

    // Wallrun detection while airborne and holding forward
    if (
      !this.grounded &&
      this.funMode.enabled &&
      this.funMode.wallRun &&
      this.wallRunCooldown <= 0 &&
      normFwd > 0.3 &&
      this.velocity.y > -7.5 &&
      this.airTime > 0.08
    ) {
      if (this.tryStartWallRun(col)) {
        return;
      }
    }

    // Vertical integration & ground/roof landing
    const prevVy = this.velocity.y;
    const nextY = this.position.y + this.velocity.y * dt;
    const surfaceY = this.terrain.getSurfaceHeight(
      this.position.x,
      this.position.z,
      this.position.y + STEP_UP_HEIGHT
    );

    if (this.grounded) {
      if (surfaceY >= this.position.y - GROUND_SNAP_DIST && surfaceY <= this.position.y + STEP_UP_HEIGHT) {
        this.position.y = surfaceY;
        this.velocity.y = 0;
      } else if (surfaceY < this.position.y - GROUND_SNAP_DIST) {
        this.grounded = false;
        this.position.y = nextY;
      } else {
        this.position.y = surfaceY;
        this.velocity.y = 0;
      }
    } else {
      if (nextY <= surfaceY && this.velocity.y <= 0) {
        this.position.y = surfaceY;
        this.velocity.y = 0;
        this.grounded = true;
        this.mobileGlideToggle = false;
        const impact = Math.abs(prevVy);
        if (impact > 3.2) {
          this.audio?.onLand?.(impact);
        }
      } else {
        this.position.y = nextY;
      }
    }

    // Update facing yaw smoothly
    this.updateCharacterYaw(dt, wishX, wishZ, wishMag);

    // Update movement mode label
    if (!this.grounded) {
      this.mode = 'air';
    } else {
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      this.mode = isSprinting && horizSpeed > WALK_SPEED + 1.0 && this.chargeProgress <= 0 ? 'sprint' : 'walk';
    }
  }

  private updateBike(
    dt: number,
    normFwd: number,
    normRight: number,
    wishX: number,
    wishZ: number,
    wishMag: number,
    isSprinting: boolean
  ): void {
    // Steering & heading
    if (wishMag > 0.08) {
      const targetYaw = Math.atan2(wishX, wishZ);
      const prevYaw = this.yaw;
      const steerRate = THREE.MathUtils.lerp(7.5, 4.6, THREE.MathUtils.clamp(this.bikeSpeed / 20, 0, 1));
      this.yaw = dampAngle(this.yaw, targetYaw, steerRate, dt);
      let yawDelta = this.yaw - prevYaw;
      if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const turnRate = yawDelta / Math.max(dt, 0.001);
      // Lean smoothly into the turn
      const targetLean = THREE.MathUtils.clamp(-turnRate * 0.085 * Math.min(1, Math.abs(this.bikeSpeed) / 10), -0.38, 0.38);
      this.bikeLean = damp(this.bikeLean, targetLean, 10, dt);
    } else {
      this.bikeLean = damp(this.bikeLean, 0, 10, dt);
    }

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);

    // Slope awareness along bike direction
    const normal = this.terrain.getGroundNormal(this.position.x, this.position.z, this.tmpNormal);
    const slopeDot = fwdX * normal.x + fwdZ * normal.z; // >0 downhill, <0 uphill
    this.bikePitch = THREE.MathUtils.clamp(slopeDot * 0.75, -0.35, 0.35);

    // Target speed & acceleration (13..21+ m/s with downhill boost)
    const topCruise = isSprinting ? BIKE_SPRINT_SPEED : BIKE_BASE_SPEED;
    const uphillScale = slopeDot < 0 ? THREE.MathUtils.clamp(1 + slopeDot * 0.85, 0.72, 1.0) : 1.0;

    if (wishMag > 0.08) {
      const alignment = (wishX * fwdX + wishZ * fwdZ) / wishMag;
      if (alignment < -0.55 && this.bikeSpeed > 1.5) {
        // Braking
        this.bikeSpeed = Math.max(0, this.bikeSpeed - 26 * dt);
      } else {
        const targetSpd = topCruise * uphillScale * wishMag;
        const accel = isSprinting ? 17 : 13;
        if (this.bikeSpeed < targetSpd) {
          this.bikeSpeed = Math.min(targetSpd, this.bikeSpeed + accel * dt);
        } else {
          this.bikeSpeed = damp(this.bikeSpeed, targetSpd, 2.2, dt);
        }
      }
    } else if (normFwd < -0.1) {
      this.bikeSpeed = Math.max(-3.2, this.bikeSpeed - 18 * dt);
    } else {
      // Coasting resistance
      this.bikeSpeed = damp(this.bikeSpeed, 0, 1.8, dt);
      if (Math.abs(this.bikeSpeed) < 0.08) this.bikeSpeed = 0;
    }

    // Downhill gravity boost!
    if (this.grounded && slopeDot > 0.04 && this.bikeSpeed >= 0) {
      this.bikeSpeed = Math.min(BIKE_MAX_DOWNHILL_SPEED, this.bikeSpeed + slopeDot * GRAVITY * 0.58 * dt);
    }

    this.velocity.x = fwdX * this.bikeSpeed;
    this.velocity.z = fwdZ * this.bikeSpeed;

    // Small bike bunny hop on Space
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocity.y = 6.8;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.audio?.onJump?.();
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.velocity.y -= GRAVITY * dt;
    }

    // Integrate & resolve horizontal collisions
    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const col = this.terrain.resolveHorizontal(
      nextX,
      this.position.y,
      nextZ,
      PLAYER_RADIUS + 0.14,
      PLAYER_HEIGHT
    );
    this.position.x = col.x;
    this.position.z = col.z;

    if (col.hitWall) {
      const vn = this.velocity.x * col.wallNormalX + this.velocity.z * col.wallNormalZ;
      if (vn < 0) {
        this.bikeSpeed *= 0.45;
      }
    }

    // Vertical integration
    const prevVy = this.velocity.y;
    const nextY = this.position.y + this.velocity.y * dt;
    const surfaceY = this.terrain.getSurfaceHeight(
      this.position.x,
      this.position.z,
      this.position.y + STEP_UP_HEIGHT
    );

    if (this.grounded) {
      if (surfaceY >= this.position.y - GROUND_SNAP_DIST - 0.2 && surfaceY <= this.position.y + STEP_UP_HEIGHT) {
        this.position.y = surfaceY;
        this.velocity.y = 0;
      } else if (surfaceY < this.position.y - GROUND_SNAP_DIST - 0.2) {
        this.grounded = false;
        this.position.y = nextY;
      }
    } else {
      if (nextY <= surfaceY && this.velocity.y <= 0) {
        this.position.y = surfaceY;
        this.velocity.y = 0;
        this.grounded = true;
        if (Math.abs(prevVy) > 3.8) {
          this.audio?.onLand?.(Math.abs(prevVy));
        }
      } else {
        this.position.y = nextY;
      }
    }

    // Keep unused parameter warning happy when steering uses wish vector
    void normRight;
  }

  private updateGlide(
    dt: number,
    wishX: number,
    wishZ: number,
    wishMag: number,
    isSprinting: boolean
  ): void {
    // Exit glide if Space released (and not mobile-toggled) or funMode disabled
    if ((!this.spaceHeld && !this.mobileGlideToggle) || !this.funMode.enabled || !this.funMode.glide) {
      this.mode = 'air';
      return;
    }

    // Steering direction: prefer input, else camera forward
    const steerX = wishMag > 0.1 ? wishX / wishMag : Math.sin(this.cameraYaw);
    const steerZ = wishMag > 0.1 ? wishZ / wishMag : Math.cos(this.cameraYaw);
    const targetYaw = Math.atan2(steerX, steerZ);
    this.yaw = dampAngle(this.yaw, targetYaw, 5.5, dt);

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const targetSpeed = isSprinting ? GLIDE_DIVE_SPEED : GLIDE_CRUISE_SPEED;
    const sinkTarget = isSprinting ? GLIDE_SINK_SPEED * 1.65 : GLIDE_SINK_SPEED;

    this.velocity.x = damp(this.velocity.x, fwdX * targetSpeed, 4.2, dt);
    this.velocity.z = damp(this.velocity.z, fwdZ * targetSpeed, 4.2, dt);
    this.velocity.y = damp(this.velocity.y, sinkTarget, 6.0, dt);

    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const col = this.terrain.resolveHorizontal(nextX, this.position.y, nextZ, PLAYER_RADIUS, PLAYER_HEIGHT);
    this.position.x = col.x;
    this.position.z = col.z;

    if (col.hitWall) {
      const vn = this.velocity.x * col.wallNormalX + this.velocity.z * col.wallNormalZ;
      if (vn < 0) {
        this.velocity.x -= vn * col.wallNormalX;
        this.velocity.z -= vn * col.wallNormalZ;
      }
    }

    const nextY = this.position.y + this.velocity.y * dt;
    const surfaceY = this.terrain.getSurfaceHeight(this.position.x, this.position.z, this.position.y + 0.5);
    if (nextY <= surfaceY) {
      this.position.y = surfaceY;
      this.velocity.y = 0;
      this.grounded = true;
      this.mobileGlideToggle = false;
      this.mode = 'walk';
      this.audio?.onLand?.(2.8);
    } else {
      this.position.y = nextY;
    }
  }

  private tryStartSwing(fromMobile = false): void {
    if (!this.funMode.enabled || !this.funMode.webSwing || this.ridingBusId !== null) return;

    const origin = this.tmpVecA.set(this.position.x, this.position.y + 1.5, this.position.z);
    const basePitch = THREE.MathUtils.clamp(this.pitch + 0.28, 0.14, 0.85);
    const offsets: [number, number][] = [
      [0, 0],
      [0, 0.18],
      [0.18, 0.1],
      [-0.18, 0.1],
      [0, 0.34],
      [0.34, 0.18],
      [-0.34, 0.18],
    ];

    let found: THREE.Vector3 | null = null;
    for (const [dyaw, dpitch] of offsets) {
      const y = this.cameraYaw + dyaw;
      const p = THREE.MathUtils.clamp(basePitch + dpitch, 0.08, 1.15);
      const dir = this.tmpVecB
        .set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p))
        .normalize();
      const hit = this.terrain.raycastSwingAnchor(origin, dir, 72);
      if (hit && hit.y > this.position.y + 2.5 && origin.distanceTo(hit) >= 4.0) {
        found = hit;
        break;
      }
    }

    if (!found) return;

    this.cancelParkourStates();
    this.swingAnchor.copy(found);
    const dist = this.position.distanceTo(this.swingAnchor);
    this.swingLength = THREE.MathUtils.clamp(dist * 0.9, 4.5, 58);
    this.swingTime = 0;
    this.swingToggledByMobile = fromMobile;
    this.mode = 'swing';
    this.grounded = false;

    // Helpful lift-off boost when starting from the ground
    const fwdX = Math.sin(this.cameraYaw);
    const fwdZ = Math.cos(this.cameraYaw);
    this.velocity.x += fwdX * 4.5;
    this.velocity.z += fwdZ * 4.5;
    if (this.velocity.y < 4.5) {
      this.velocity.y = Math.max(this.velocity.y + 4.5, 5.2);
    }

    this.audio?.onWebShoot?.();
  }

  private updateSwing(dt: number, wishX: number, wishZ: number): void {
    this.swingTime += dt;

    // Release when R is let go (unless mobile toggle) or Space pressed
    if (
      (!this.swingToggledByMobile && !this.keys.has('KeyR')) ||
      !this.funMode.enabled ||
      !this.funMode.webSwing
    ) {
      this.releaseSwing(true);
      return;
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = 0;
      this.releaseSwing(true);
      return;
    }

    // Pendulum gravity + directional pumping thrust
    this.velocity.y -= GRAVITY * 0.92 * dt;
    this.velocity.x += wishX * 18.0 * dt;
    this.velocity.z += wishZ * 18.0 * dt;

    // Gentle reel-in when close to ground so you clear obstacles
    const groundY = this.terrain.getGroundHeight(this.position.x, this.position.z);
    if (this.position.y - groundY < 3.5 && this.swingLength > 5.0) {
      this.swingLength = Math.max(5.0, this.swingLength - 5.5 * dt);
    }

    // Cap peak velocity
    const spd = this.velocity.length();
    if (spd > 34) {
      this.velocity.multiplyScalar(34 / spd);
    }

    // Integrate
    this.position.addScaledVector(this.velocity, dt);

    // Enforce taut rope sphere constraint
    const toPlayer = this.tmpVecA.subVectors(this.position, this.swingAnchor);
    const dist = toPlayer.length();
    if (dist > this.swingLength && dist > 0.001) {
      toPlayer.divideScalar(dist); // unit radial outward vector
      this.position.copy(this.swingAnchor).addScaledVector(toPlayer, this.swingLength);
      const radialSpeed = this.velocity.dot(toPlayer);
      if (radialSpeed > 0) {
        this.velocity.addScaledVector(toPlayer, -radialSpeed);
      }
    }

    // Horizontal building collision & ground floor safety
    const col = this.terrain.resolveHorizontal(
      this.position.x,
      this.position.y,
      this.position.z,
      PLAYER_RADIUS,
      PLAYER_HEIGHT
    );
    this.position.x = col.x;
    this.position.z = col.z;
    if (col.hitWall) {
      const vn = this.velocity.x * col.wallNormalX + this.velocity.z * col.wallNormalZ;
      if (vn < 0) {
        this.velocity.x -= vn * col.wallNormalX;
        this.velocity.z -= vn * col.wallNormalZ;
      }
    }

    const surfaceY = this.terrain.getSurfaceHeight(this.position.x, this.position.z, this.position.y + 0.5);
    if (this.position.y < surfaceY + 0.05) {
      this.position.y = surfaceY + 0.05;
      if (this.velocity.y < 0) this.velocity.y = 0;
    }

    // Face velocity direction
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > 0.6) {
      this.yaw = dampAngle(this.yaw, Math.atan2(this.velocity.x, this.velocity.z), 10, dt);
    }
  }

  private releaseSwing(withLaunchBoost: boolean): void {
    if (this.mode !== 'swing') return;
    this.mode = 'air';
    this.tetherGroup.visible = false;
    this.swingToggledByMobile = false;

    if (withLaunchBoost) {
      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (hSpeed > 1.0) {
        const nx = this.velocity.x / hSpeed;
        const nz = this.velocity.z / hSpeed;
        this.velocity.x += nx * 4.6;
        this.velocity.z += nz * 4.6;
      } else {
        this.velocity.x += Math.sin(this.cameraYaw) * 5.0;
        this.velocity.z += Math.cos(this.cameraYaw) * 5.0;
      }
      this.velocity.y = Math.max(this.velocity.y + 5.2, 9.6);
      this.audio?.onJump?.();
    }
  }

  private tryStartWallRun(
    currentCol: ReturnType<TerrainQuery['resolveHorizontal']>
  ): boolean {
    let hit = currentCol.hitWall;
    let nx = currentCol.wallNormalX;
    let nz = currentCol.wallNormalZ;
    let topY = currentCol.wallTopY;

    // Probe left & right sides if current step didn't touch directly
    if (!hit) {
      const rightX = -Math.cos(this.cameraYaw);
      const rightZ = Math.sin(this.cameraYaw);
      for (const side of [-1, 1]) {
        const probe = this.terrain.resolveHorizontal(
          this.position.x + rightX * side * 0.58,
          this.position.y,
          this.position.z + rightZ * side * 0.58,
          PLAYER_RADIUS,
          PLAYER_HEIGHT
        );
        if (probe.hitWall && probe.wallTopY > this.position.y + 1.15) {
          hit = true;
          nx = probe.wallNormalX;
          nz = probe.wallNormalZ;
          topY = probe.wallTopY;
          break;
        }
      }
    }

    if (!hit || topY <= this.position.y + 1.15) return false;

    const fwdX = Math.sin(this.cameraYaw);
    const fwdZ = Math.cos(this.cameraYaw);

    // Don't start wallrun if running head-on into the wall
    const headOn = Math.abs(fwdX * nx + fwdZ * nz);
    if (headOn > 0.78) return false;

    // Tangent parallel to wall, aligned with camera forward
    let tx = -nz;
    let tz = nx;
    if (tx * fwdX + tz * fwdZ < 0) {
      tx = -tx;
      tz = -tz;
    }

    // Determine wall side (-1 left wall, +1 right wall)
    const rightX = -Math.cos(this.cameraYaw);
    const rightZ = Math.sin(this.cameraYaw);
    const normalDotRight = nx * rightX + nz * rightZ;
    this.wallSide = normalDotRight >= 0 ? -1 : 1;

    this.wallNormalX = nx;
    this.wallNormalZ = nz;
    this.wallTanX = tx;
    this.wallTanZ = tz;
    this.wallRunTimer = 0;
    this.mode = 'wallrun';
    this.velocity.x = tx * WALLRUN_SPEED;
    this.velocity.z = tz * WALLRUN_SPEED;
    this.velocity.y = Math.max(this.velocity.y, 2.4);
    return true;
  }

  private updateWallRun(dt: number, normFwd: number): void {
    this.wallRunTimer += dt;

    // Wall-kick on Space!
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = 0;
      this.performWallKick();
      return;
    }

    if (
      this.wallRunTimer >= WALLRUN_MAX_TIME ||
      normFwd < 0.15 ||
      !this.funMode.enabled ||
      !this.funMode.wallRun
    ) {
      this.mode = 'air';
      this.wallRunCooldown = 0.25;
      return;
    }

    // Gentle gravity during wallrun
    this.velocity.y -= 5.2 * dt;
    this.velocity.x = this.wallTanX * WALLRUN_SPEED;
    this.velocity.z = this.wallTanZ * WALLRUN_SPEED;

    // Hug the wall slightly so we keep contact along segments
    const nextX = this.position.x + (this.velocity.x - this.wallNormalX * 1.4) * dt;
    const nextZ = this.position.z + (this.velocity.z - this.wallNormalZ * 1.4) * dt;
    const col = this.terrain.resolveHorizontal(nextX, this.position.y, nextZ, PLAYER_RADIUS, PLAYER_HEIGHT);
    this.position.x = col.x;
    this.position.z = col.z;

    if (!col.hitWall) {
      // Wall ended
      this.mode = 'air';
      this.wallRunCooldown = 0.22;
      return;
    }

    // Update tangent gently if wall curves/angles
    this.wallNormalX = col.wallNormalX;
    this.wallNormalZ = col.wallNormalZ;
    let tx = -this.wallNormalZ;
    let tz = this.wallNormalX;
    if (tx * this.wallTanX + tz * this.wallTanZ < 0) {
      tx = -tx;
      tz = -tz;
    }
    this.wallTanX = tx;
    this.wallTanZ = tz;

    // Check ledge climb if reaching top of wall
    if (
      this.funMode.ledgeClimb &&
      col.wallTopY > this.position.y + 0.5 &&
      col.wallTopY <= this.position.y + 2.1
    ) {
      if (this.tryStartClimb(col.wallNormalX, col.wallNormalZ, col.wallTopY)) {
        return;
      }
    }

    // Vertical update & landing check
    const nextY = this.position.y + this.velocity.y * dt;
    const surfaceY = this.terrain.getSurfaceHeight(this.position.x, this.position.z, this.position.y + 0.5);
    if (nextY <= surfaceY && this.velocity.y <= 0) {
      this.position.y = surfaceY;
      this.velocity.y = 0;
      this.grounded = true;
      this.mode = 'walk';
      this.wallRunCooldown = 0.2;
      return;
    }
    this.position.y = nextY;
    this.yaw = dampAngle(this.yaw, Math.atan2(this.wallTanX, this.wallTanZ), 14, dt);
  }

  private performWallKick(): void {
    this.velocity.x = this.wallNormalX * 8.6 + this.wallTanX * 8.2;
    this.velocity.z = this.wallNormalZ * 8.6 + this.wallTanZ * 8.2;
    this.velocity.y = 10.4;
    this.grounded = false;
    this.mode = 'air';
    this.wallRunCooldown = 0.25;
    this.yaw = Math.atan2(this.velocity.x, this.velocity.z);
    this.audio?.onJump?.();
  }

  private tryStartClimb(nx: number, nz: number, wallTopY: number): boolean {
    const endX = this.position.x - nx * 0.62;
    const endZ = this.position.z - nz * 0.62;
    const endY = wallTopY + 0.04;

    // Make sure destination on roof isn't inside another higher wall
    const check = this.terrain.resolveHorizontal(endX, endY, endZ, PLAYER_RADIUS, PLAYER_HEIGHT);
    if (check.hitWall && check.wallTopY > endY + 0.8) {
      return false;
    }

    this.climbStart.copy(this.position);
    this.climbEnd.set(check.x, endY, check.z);
    this.climbProgress = 0;
    this.mode = 'climb';
    this.velocity.set(0, 0, 0);
    this.yaw = Math.atan2(-nx, -nz);
    return true;
  }

  private updateClimb(dt: number): void {
    this.climbProgress += dt / CLIMB_DURATION;
    if (this.climbProgress >= 1) {
      this.position.copy(this.climbEnd);
      this.grounded = true;
      this.mode = 'walk';
      this.velocity.set(Math.sin(this.yaw) * 2.5, 0, Math.cos(this.yaw) * 2.5);
      return;
    }

    // Arc: rise up cleanly first, then mantle forward onto roof
    const t = this.climbProgress;
    const yEase = 1 - Math.pow(1 - Math.min(1, t * 1.25), 3);
    const xzEase = Math.max(0, (t - 0.22) / 0.78);
    const xzSmooth = xzEase * xzEase * (3 - 2 * xzEase);

    this.position.x = THREE.MathUtils.lerp(this.climbStart.x, this.climbEnd.x, xzSmooth);
    this.position.z = THREE.MathUtils.lerp(this.climbStart.z, this.climbEnd.z, xzSmooth);
    this.position.y = THREE.MathUtils.lerp(this.climbStart.y, this.climbEnd.y, yEase);
  }

  private releaseChargeJump(): void {
    const p = this.chargeProgress;
    this.chargeProgress = 0;
    this.chargeRingGroup.visible = false;

    if (!this.grounded || p <= 0.08 || !this.funMode.enabled || !this.funMode.chargeJump) {
      return;
    }

    const launchVy = THREE.MathUtils.lerp(CHARGE_MIN_JUMP, CHARGE_MAX_JUMP, p);
    const fwdBoost = THREE.MathUtils.lerp(2.2, 6.8, p);
    this.velocity.x += Math.sin(this.yaw) * fwdBoost;
    this.velocity.z += Math.cos(this.yaw) * fwdBoost;
    this.velocity.y = launchVy;
    this.grounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.mode = 'air';

    this.audio?.onChargeRelease?.();
    this.audio?.onJump?.();
  }

  private cancelParkourStates(): void {
    if (this.mode === 'swing') {
      this.tetherGroup.visible = false;
      this.swingToggledByMobile = false;
    }
    this.chargeProgress = 0;
    this.mobileCharging = false;
    this.mobileGlideToggle = false;
    this.chargeRingGroup.visible = false;
  }

  private updateCharacterYaw(dt: number, wishX: number, wishZ: number, wishMag: number): void {
    if (this.cameraMode === 'first' || this.cameraMode === 'shoulder') {
      this.yaw = dampAngle(this.yaw, this.cameraYaw, 20, dt);
    } else if (wishMag > 0.08) {
      const targetYaw = Math.atan2(wishX, wishZ);
      this.yaw = dampAngle(this.yaw, targetYaw, 14, dt);
    }
  }

  // =========================================================================
  // VISUAL FX UPDATES
  // =========================================================================

  private updateTetherVisual(dt: number): void {
    if (this.mode !== 'swing') {
      this.tetherGroup.visible = false;
      return;
    }

    this.tetherGroup.visible = true;
    this.rig.root.updateMatrixWorld(true);
    this.rig.rightArm.getWorldPosition(this.tmpHandPos);
    this.tmpHandPos.y += 0.15;

    const dir = this.tmpVecA.subVectors(this.swingAnchor, this.tmpHandPos);
    const len = Math.max(0.1, dir.length());
    const mid = this.tmpVecB.copy(this.tmpHandPos).add(this.swingAnchor).multiplyScalar(0.5);
    const unitDir = dir.divideScalar(len);

    this.tetherCore.position.copy(mid);
    this.tetherCore.scale.set(1, len, 1);
    this.tetherCore.quaternion.setFromUnitVectors(this.upAxis, unitDir);

    const pulse = 1 + Math.sin(this.swingTime * 18) * 0.25;
    this.tetherHalo.position.copy(mid);
    this.tetherHalo.scale.set(pulse, len, pulse);
    this.tetherHalo.quaternion.copy(this.tetherCore.quaternion);

    this.tetherAnchorOrb.position.copy(this.swingAnchor);
    const orbScale = 0.85 + Math.sin(this.swingTime * 14) * 0.25;
    this.tetherAnchorOrb.scale.setScalar(orbScale);
    void dt;
  }

  private updateChargeRingVisual(dt: number): void {
    if (this.chargeProgress <= 0.01) {
      this.chargeRingGroup.visible = false;
      return;
    }

    this.chargeRingGroup.visible = true;
    this.chargeRingGroup.position.set(this.position.x, this.position.y + 0.06, this.position.z);
    const scale = THREE.MathUtils.lerp(0.55, 1.5, this.chargeProgress);
    this.chargeRingGroup.scale.setScalar(scale);
    this.chargeRingGroup.rotation.y += dt * (2.5 + this.chargeProgress * 6.0);

    // Shift color from NUS orange -> radiant gold at full charge
    this.chargeOuterMat.color.setRGB(
      1.0,
      THREE.MathUtils.lerp(0.49, 0.88, this.chargeProgress),
      THREE.MathUtils.lerp(0.0, 0.35, this.chargeProgress)
    );
    this.chargeOuterMat.opacity = 0.4 + this.chargeProgress * 0.55;
    this.chargeInnerMat.opacity = 0.3 + this.chargeProgress * 0.65;
  }

  // =========================================================================
  // CAMERA SYSTEM (third / shoulder / first / orbit + collision avoidance)
  // =========================================================================

  private syncFirstPersonVisibility(): void {
    if (this.ridingBusId !== null) {
      this.rig.root.visible = false;
      return;
    }
    this.rig.root.visible = true;
    // Camera squeezed against the avatar (tight spaces): hide the body instead of clipping through the head
    const isFirst = this.cameraMode === 'first' || (this.cameraMode === 'third' && this.currentCamDist < 1.05);
    this.rig.head.visible = !isFirst;
    this.rig.body.visible = !isFirst;
    this.rig.leftLeg.visible = !isFirst;
    this.rig.rightLeg.visible = !isFirst;
  }

  private updateCamera(dt: number): void {
    this.syncFirstPersonVisibility();

    const lookDirX = Math.sin(this.cameraYaw) * Math.cos(this.pitch);
    const lookDirY = Math.sin(this.pitch);
    const lookDirZ = Math.cos(this.cameraYaw) * Math.cos(this.pitch);

    const rightX = -Math.cos(this.cameraYaw);
    const rightZ = Math.sin(this.cameraYaw);

    if (this.cameraMode === 'first') {
      const eyeH = this.ridingBusId !== null ? 2.15 : this.mode === 'bike' ? 1.5 : 1.56 - this.chargeProgress * 0.24;
      this.camera.position.set(this.position.x, this.position.y + eyeH, this.position.z);
      this.tmpVecC.set(
        this.camera.position.x + lookDirX * 12,
        this.camera.position.y + lookDirY * 12,
        this.camera.position.z + lookDirZ * 12
      );
      this.camera.lookAt(this.tmpVecC);
      this.cameraInitialized = true;
      return;
    }

    // Pivot & desired distance based on mode
    const isBus = this.ridingBusId !== null;
    const pivotY = isBus ? 2.1 : this.mode === 'bike' ? 1.48 : 1.42 - this.chargeProgress * 0.18;
    const shoulderOffset = this.cameraMode === 'shoulder' ? 0.58 : 0;
    const targetDist = isBus
      ? Math.max(this.desiredCamDist, 10.5)
      : this.cameraMode === 'shoulder'
        ? Math.min(this.desiredCamDist, 2.75)
        : this.desiredCamDist;

    const pivot = this.tmpVecA.set(
      this.position.x + rightX * shoulderOffset,
      this.position.y + pivotY,
      this.position.z + rightZ * shoulderOffset
    );

    // Ray-march from pivot to desired camera position for building/hill collision avoidance
    let safeDist = targetDist;
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const d = (targetDist * i) / steps;
      const sx = pivot.x - lookDirX * d;
      const sy = pivot.y - lookDirY * d;
      const sz = pivot.z - lookDirZ * d;

      const hit = this.terrain.resolveHorizontal(sx, sy - 0.18, sz, 0.28, 0.36);
      if ((hit.hitWall && sy < hit.wallTopY + 0.12) || (!isBus && this.cameraBlocker?.(sx, sy, sz))) {
        safeDist = Math.max(0.75, (targetDist * (i - 0.6)) / steps);
        break;
      }

      const groundClear = this.terrain.getGroundHeight(sx, sz) + 0.35;
      if (sy < groundClear && i < steps) {
        safeDist = Math.min(safeDist, Math.max(1.0, (targetDist * (i - 0.3)) / steps));
        break;
      }
    }

    // Fast pull-in when obstructed, gentle ease-out when clear
    const distLambda = safeDist < this.currentCamDist ? 24 : 8;
    this.currentCamDist = this.cameraInitialized
      ? damp(this.currentCamDist, safeDist, distLambda, dt)
      : safeDist;

    const desiredPos = this.tmpVecB.set(
      pivot.x - lookDirX * this.currentCamDist,
      pivot.y - lookDirY * this.currentCamDist,
      pivot.z - lookDirZ * this.currentCamDist
    );

    // Final ground clearance clamp
    const camGround = this.terrain.getGroundHeight(desiredPos.x, desiredPos.z) + 0.35;
    if (desiredPos.y < camGround) {
      desiredPos.y = camGround;
    }

    const lookTarget = this.tmpVecC.set(
      pivot.x + (this.cameraMode === 'shoulder' ? lookDirX * 8 : 0),
      pivot.y + (this.cameraMode === 'shoulder' ? lookDirY * 8 : 0.08),
      pivot.z + (this.cameraMode === 'shoulder' ? lookDirZ * 8 : 0)
    );

    if (!this.cameraInitialized) {
      this.smoothCamPos.copy(desiredPos);
      this.smoothLookTarget.copy(lookTarget);
      this.cameraInitialized = true;
    } else {
      const posBlend = 1 - Math.exp(-18 * dt);
      const lookBlend = 1 - Math.exp(-22 * dt);
      this.smoothCamPos.lerp(desiredPos, posBlend);
      this.smoothLookTarget.lerp(lookTarget, lookBlend);
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);
  }

  // =========================================================================
  // DOM INPUT HANDLERS
  // =========================================================================

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.enabled || this.isTypingTarget(e.target)) return;

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(e.code);
    this.keys.add(e.code);

    if (e.code === 'Space') {
      this.spaceHeld = true;
      if (!wasDown) {
        const now = performance.now();
        if (
          this.funMode.enabled &&
          this.funMode.creativeFly &&
          this.ridingBusId === null &&
          this.mode !== 'bike' &&
          now - this.lastSpaceTapTime < 280
        ) {
          this.lastSpaceTapTime = 0;
          this.toggleFly();
          return;
        }
        this.lastSpaceTapTime = now;
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    }

    if (wasDown) return;

    switch (e.code) {
      case 'KeyX':
        this.toggleFly();
        break;
      case 'KeyB':
        this.toggleBike();
        break;
      case 'KeyG':
        if (this.mode === 'bike') {
          this.audio?.onBikeBell?.();
        }
        break;
      case 'KeyR':
        if (this.mode !== 'swing') {
          this.tryStartSwing(false);
        }
        break;
      case 'KeyF':
        this.cycleCamera();
        break;
      case 'KeyQ':
        this.setCameraMode(this.cameraMode === 'shoulder' ? 'third' : 'shoulder');
        break;
      case 'KeyV':
        this.setCameraMode(this.cameraMode === 'first' ? 'third' : 'first');
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);

    if (e.code === 'Space') {
      this.spaceHeld = false;
      if (this.mode === 'glide') {
        this.mode = 'air';
      }
    } else if (e.code === 'KeyC') {
      if (this.chargeProgress > 0.08) {
        this.releaseChargeJump();
      } else {
        this.chargeProgress = 0;
      }
    } else if (e.code === 'KeyR') {
      if (this.mode === 'swing' && !this.swingToggledByMobile) {
        this.releaseSwing(true);
      }
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.enabled) return;
    if (e.button === 0 || e.button === 2) {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      // Request pointer lock on left click (smooth drag fallback always works if declined)
      if (e.button === 0 && !this.isPointerLocked && typeof this.domElement.requestPointerLock === 'function') {
        try {
          const res = this.domElement.requestPointerLock() as unknown;
          if (res && typeof (res as Promise<void>).catch === 'function') {
            (res as Promise<void>).catch(() => {
              // Pointer lock rejected or unsupported; drag orbit fallback handles rotation cleanly
            });
          }
        } catch {
          // ignore pointer lock errors
        }
      }
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.enabled) return;

    let dx = 0;
    let dy = 0;
    if (this.isPointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDragging) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    const sensitivity = this.isPointerLocked ? 0.0024 : 0.0052;
    this.applyCameraDelta(dx * sensitivity, dy * sensitivity);
  }

  private handleMouseUp(): void {
    this.isDragging = false;
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    this.desiredCamDist = THREE.MathUtils.clamp(
      this.desiredCamDist + e.deltaY * 0.0045,
      CAM_DIST_MIN,
      CAM_DIST_MAX
    );
  }

  private handlePointerLockChange(): void {
    this.isPointerLocked = document.pointerLockElement === this.domElement;
    if (!this.isPointerLocked) {
      this.isDragging = false;
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (!this.enabled || this.activeTouchId !== null || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    this.activeTouchId = t.identifier;
    this.lastPointerX = t.clientX;
    this.lastPointerY = t.clientY;
  }

  private handleTouchMove(e: TouchEvent): void {
    if (!this.enabled || this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        const dx = t.clientX - this.lastPointerX;
        const dy = t.clientY - this.lastPointerY;
        this.lastPointerX = t.clientX;
        this.lastPointerY = t.clientY;
        this.applyCameraDelta(dx * 0.0058, dy * 0.0052);
        break;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        break;
      }
    }
  }

  private handleBlur(): void {
    this.keys.clear();
    this.isDragging = false;
    this.spaceHeld = false;
    this.mobileCharging = false;
    this.chargeProgress = 0;
    this.chargeRingGroup.visible = false;
    if (this.mode === 'swing') {
      this.releaseSwing(false);
    }
  }

  private applyCameraDelta(deltaYaw: number, deltaPitch: number): void {
    this.cameraYaw -= deltaYaw;
    const minPitch = this.cameraMode === 'first' ? -1.35 : -1.05;
    const maxPitch = this.cameraMode === 'first' ? 1.35 : 1.05;
    this.pitch = THREE.MathUtils.clamp(this.pitch - deltaPitch, minPitch, maxPitch);

    if (this.cameraMode === 'first' || this.cameraMode === 'shoulder') {
      this.yaw = this.cameraYaw;
    }
  }
}
