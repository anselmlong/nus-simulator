import './weapons.css';
import * as THREE from 'three';
import { mergeParts, type PartSpec } from './cats.ts';
import type { AvatarForm, WeaponKind } from './character.ts';
import * as M from './materials.ts';
import type { Walk } from './walk.ts';

export type { AvatarForm, WeaponKind };

export interface WeaponsDeps {
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  walk: Walk;
  phone: boolean;
  getAimOrigin: () => THREE.Vector3;
  getAimDir: () => THREE.Vector3;
  getMuzzlePos: (out: THREE.Vector3) => THREE.Vector3;
  getPlayerPos: () => THREE.Vector3;
  canUse: () => boolean;
  onWeaponChange: (w: WeaponKind) => void;
  onFormChange: (f: AvatarForm) => void;
  onRecoil: () => void;
  onImpulse: (vx: number, vy: number, vz: number) => void;
  onShake: (amount: number) => void;
  onFireSfx: (kind: 'smg' | 'rpg') => void;
  onExplodeSfx: (distMeters: number) => void;
  onHitSfx: () => void;
  onHitNpc: (names: string[], kind: 'smg' | 'rpg') => void;
  onExplosion: (x: number, y: number, z: number, rocketJump: boolean) => void;
  onFireEvent: (kind: 'smg' | 'rpg') => void;
  blastNpcs: (x: number, y: number, z: number, radius: number, power: number) => { hitNames: string[]; count: number };
  blastSecurity?: (x: number, y: number, z: number, radius: number, power: number) => { hitCount: number };
  onWorldImpact?: (x: number, y: number, z: number, radius: number, power: number) => number;
  onLocalFx?: (kind: 'smg' | 'rpg' | 'boom', x: number, y: number, z: number, dx?: number, dy?: number, dz?: number) => void;
  scareChickens: (x: number, y: number, z: number) => void;
  getBusPoses: () => readonly { x: number; y: number; z: number }[];
  wake: () => void;
}

const SMG_INTERVAL = 0.11;
const SMG_RANGE = 95;
const SMG_STEP = 1.2;
const SMG_SPREAD = 0.018;
const SMG_NPC_SPLASH = 2.8;
const SMG_NPC_POWER = 3.5;

const RPG_COOLDOWN = 1.05;
const RPG_SPEED = 36;
const RPG_GRAVITY = 3.2;
const RPG_MAX_LIFE = 2.8;
const RPG_SMOKE_INTERVAL = 0.025;
const RPG_NPC_RADIUS = 11.5;
const RPG_NPC_POWER = 14.0;
const ROCKET_JUMP_RADIUS = 8.5;
const EXPLOSION_DURATION = 0.55;
const HITMARKER_DURATION = 0.12;

const TRACER_POOL = 28;
const PARTICLE_POOL = 320;
const ROCKET_POOL = 6;
const EXPLOSION_POOL = 6;

const WEAPONS: readonly WeaponKind[] = ['none', 'smg', 'rpg'];
const FORMS: readonly AvatarForm[] = ['student', 'cat', 'chicken'];
const FORM_LABELS: Record<AvatarForm, string> = {
  student: 'Student',
  cat: 'Cat',
  chicken: 'Chicken',
};

const SVG_HANDS =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.3L3.3 16.9a2 2 0 0 1 2.8-2.8L8 16"/></svg>';
const SVG_SMG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h14l2-1h2v3h-2l-2-1H3z"/><path d="M7 11l-1 6h3l1-6"/><path d="M13 11l1 5h2l-1-5"/><path d="M9 10V7h4v3"/></svg>';
const SVG_RPG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h13"/><path d="M16 9l5 3-5 3z"/><path d="M5 9v6"/><path d="M10 12v5"/><path d="M2 10l2 2-2 2"/></svg>';
const SVG_FIRE =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';

const FORM_SVGS: Record<AvatarForm, string> = {
  student:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>',
  cat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V5l4 3h8l4-3v6a8 8 0 0 1-16 0z"/><circle cx="9.5" cy="13" r="0.8" fill="currentColor"/><circle cx="14.5" cy="13" r="0.8" fill="currentColor"/><path d="M11 16l1 1 1-1"/></svg>',
  chicken:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5c1-1.5 3-1.5 4 0 1.2-.8 2.5 0 2.5 1.5V9a6 6 0 1 1-8.5 5.5c0-2 1-3.5 2-4.5z"/><path d="M16 9l4 1.5-4 1.5"/><circle cx="12.5" cy="9.5" r="0.8" fill="currentColor"/></svg>',
};

type RGB = [number, number, number];
const rgb = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

/** True when 2D segment a->b intersects segment c->d. */
function segCross2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const rx = bx - ax;
  const rz = bz - az;
  const sx = dx - cx;
  const sz = dz - cz;
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-9) return false;
  const qx = cx - ax;
  const qz = cz - az;
  const t = (qx * sz - qz * sx) / denom;
  const u = (qx * rz - qz * rx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function isTypingTarget(target: EventTarget | null): boolean {
  const check = (el: Element | null) =>
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLElement && el.isContentEditable);
  return check(target instanceof Element ? target : null) || check(document.activeElement);
}

/** 3D rocket body mesh oriented along +Z (for lookAt), with olive tube, fins and orange warhead cone. */
function buildRocketBodyGeometry(): THREE.BufferGeometry {
  const olive = rgb(0x4b5c3a);
  const dark = rgb(0x2d3427);
  const warhead = rgb(0xe85a16);
  const band = rgb(0xf0c23c);
  const parts: PartSpec[] = [
    // Main fuselage tube along Z
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.62, 10), col: olive, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0] },
    // Yellow warhead collar band
    { geo: new THREE.CylinderGeometry(0.062, 0.062, 0.07, 10), col: band, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.28] },
    // Bright orange conical warhead pointing +Z
    { geo: new THREE.ConeGeometry(0.078, 0.3, 10), col: warhead, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.45] },
    // Exhaust nozzle at -Z
    { geo: new THREE.CylinderGeometry(0.042, 0.058, 0.1, 10), col: dark, rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.35] },
    // Stabilizer fins
    { geo: new THREE.BoxGeometry(0.24, 0.016, 0.14), col: dark, pos: [0, 0, -0.26] },
    { geo: new THREE.BoxGeometry(0.016, 0.24, 0.14), col: dark, pos: [0, 0, -0.26] },
  ];
  return mergeParts(parts);
}

interface TracerSlot {
  active: boolean;
  sx: number;
  sy: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
  age: number;
  life: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  spin: number;
}

interface RocketSlot {
  active: boolean;
  group: THREE.Group;
  flame: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  smokeTimer: number;
  distTraveled: number;
}

interface ExplosionSlot {
  active: boolean;
  group: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  outer: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  ringY: number;
  age: number;
}

const EMBER_COLORS = [0xff6b14, 0xff9f1c, 0xffd23f, 0xff4800] as const;
const SPARK_COLORS = [0xfff5b8, 0xffc43d, 0xff8c24] as const;
const SMOKE_COLORS = [0x383b42, 0x52565f, 0x6f747e] as const;
const TRAIL_SMOKE_COLORS = [0xd8dde3, 0xc4cbd3, 0xe8ecf0] as const;

export class Weapons {
  private deps: WeaponsDeps;
  private _weapon: WeaponKind = 'none';
  private _form: AvatarForm = 'student';
  private hidden = false;
  private inputBlocked = false;
  private fireHeld = false;
  private touchSeen = false;

  private smgTimer = 0;
  private rpgCooldown = 0;
  private hitmarkerTimer = 0;

  // Scene graph
  private root = new THREE.Group();
  private tracerGeo: THREE.BoxGeometry;
  private tracerMat: THREE.MeshBasicMaterial;
  private tracerMesh: THREE.InstancedMesh;
  private tracers: TracerSlot[];
  private nextTracer = 0;
  private activeTracers = 0;

  private particleGeo: THREE.OctahedronGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[];
  private nextParticle = 0;
  private activeParticles = 0;

  private rocketBodyGeo: THREE.BufferGeometry;
  private rocketFlameGeo: THREE.ConeGeometry;
  private rocketFlameMat: THREE.MeshBasicMaterial;
  private rockets: RocketSlot[] = [];
  private activeRockets = 0;

  private sphereGeo: THREE.SphereGeometry;
  private ringGeo: THREE.RingGeometry;
  private explosions: ExplosionSlot[] = [];
  private activeExplosions = 0;

  // Scratch math objects (zero per-frame GC churn)
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private tmpMat = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpPos = new THREE.Vector3();
  private tmpScale = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private tmpDir = new THREE.Vector3();
  private tmpMuzzle = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private readonly tmpHit = { x: 0, y: 0, z: 0 };
  private rayAx = 0;
  private rayAz = 0;
  private rayBx = 0;
  private rayBz = 0;
  private rayMinY = 0;
  private rayMaxY = 0;
  private rayWallHit = false;
  private readonly checkWallCross = (W: Float32Array, i: number): void => {
    if (this.rayWallHit) return;
    if (this.rayMaxY < W[i + 4] || this.rayMinY > W[i + 5]) return;
    if (segCross2D(this.rayAx, this.rayAz, this.rayBx, this.rayBz, W[i], W[i + 1], W[i + 2], W[i + 3])) {
      this.rayWallHit = true;
    }
  };
  private readonly upAxis = new THREE.Vector3(0, 1, 0);
  private readonly forwardAxis = new THREE.Vector3(0, 0, 1);

  // DOM elements
  private barEl: HTMLDivElement;
  private weaponBtns: Record<WeaponKind, HTMLButtonElement>;
  private rpgReloadBar: HTMLSpanElement;
  private formBtn: HTMLButtonElement;
  private formIconSpan: HTMLSpanElement;
  private formLabelSpan: HTMLSpanElement;
  private crosshairEl: HTMLDivElement;
  private fireBtn: HTMLButtonElement;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onWindowBlurBound: () => void;

  constructor(deps: WeaponsDeps) {
    this.deps = deps;
    this.touchSeen = deps.phone;

    // 1. Pooled SMG tracers (1 draw call)
    this.tracerGeo = new THREE.BoxGeometry(0.055, 0.055, 1);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.tracerMesh = new THREE.InstancedMesh(this.tracerGeo, this.tracerMat, TRACER_POOL);
    this.tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tracerMesh.frustumCulled = false;
    this.tracerMesh.visible = false;
    for (let i = 0; i < TRACER_POOL; i++) {
      this.tracerMesh.setMatrixAt(i, this.zeroMat);
      this.tracerMesh.setColorAt(i, this.tmpColor.setHex(i % 2 === 0 ? 0xffc845 : 0xff9224));
    }
    this.tracers = Array.from({ length: TRACER_POOL }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      sz: 0,
      ex: 0,
      ey: 0,
      ez: 0,
      age: 0,
      life: 0.09,
    }));
    this.root.add(this.tracerMesh);

    // 2. Pooled particles for sparks, dust, rocket smoke and explosion debris/smoke (1 draw call)
    this.particleGeo = new THREE.OctahedronGeometry(0.5, 0);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, PARTICLE_POOL);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.visible = false;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      this.particleMesh.setMatrixAt(i, this.zeroMat);
      this.particleMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    this.particles = Array.from({ length: PARTICLE_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1,
      size: 0.2,
      grow: 0,
      gravity: 9.8,
      drag: 1.5,
      spin: 4,
    }));
    this.root.add(this.particleMesh);

    // 3. Pooled 3D RPG rockets
    this.rocketBodyGeo = buildRocketBodyGeometry();
    this.rocketFlameGeo = new THREE.ConeGeometry(0.068, 0.34, 8);
    this.rocketFlameGeo.rotateX(-Math.PI / 2);
    this.rocketFlameGeo.translate(0, 0, -0.54);
    this.rocketFlameMat = new THREE.MeshBasicMaterial({ color: 0xffd642 });
    for (let i = 0; i < ROCKET_POOL; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.rocketBodyGeo, M.character);
      const flame = new THREE.Mesh(this.rocketFlameGeo, this.rocketFlameMat);
      body.frustumCulled = false;
      flame.frustumCulled = false;
      group.add(body, flame);
      group.visible = false;
      this.root.add(group);
      this.rockets.push({
        active: false,
        group,
        flame,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        smokeTimer: 0,
        distTraveled: 0,
      });
    }

    // 4. Pooled explosion fireballs + ground shockwave rings
    this.sphereGeo = new THREE.SphereGeometry(1, 16, 12);
    this.ringGeo = new THREE.RingGeometry(0.68, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < EXPLOSION_POOL; i++) {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff6be,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff5a12,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffa838,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const core = new THREE.Mesh(this.sphereGeo, coreMat);
      const outer = new THREE.Mesh(this.sphereGeo, outerMat);
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      core.renderOrder = 4;
      outer.renderOrder = 3;
      ring.renderOrder = 3;
      group.add(outer, core, ring);
      group.visible = false;
      this.root.add(group);
      this.explosions.push({
        active: false,
        group,
        core,
        coreMat,
        outer,
        outerMat,
        ring,
        ringMat,
        x: 0,
        y: 0,
        z: 0,
        ringY: 0,
        age: 0,
      });
    }

    deps.scene.add(this.root);

    // 5. Build minimal HUD
    const { barEl, weaponBtns, rpgReloadBar, formBtn, formIconSpan, formLabelSpan } = this.createHotbar();
    this.barEl = barEl;
    this.weaponBtns = weaponBtns;
    this.rpgReloadBar = rpgReloadBar;
    this.formBtn = formBtn;
    this.formIconSpan = formIconSpan;
    this.formLabelSpan = formLabelSpan;

    this.crosshairEl = this.createCrosshair();
    this.fireBtn = this.createFireButton();

    document.body.append(this.barEl, this.crosshairEl, this.fireBtn);
    this.syncUi();

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onWindowBlurBound = () => {
      this.fireHeld = false;
      this.fireBtn.classList.remove('pressed');
    };
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('blur', this.onWindowBlurBound);
  }

  get weapon(): WeaponKind {
    return this._weapon;
  }

  get form(): AvatarForm {
    return this._form;
  }

  get busy(): boolean {
    return (
      this.activeRockets > 0 ||
      this.activeExplosions > 0 ||
      this.activeTracers > 0 ||
      this.activeParticles > 0 ||
      this.rpgCooldown > 0 ||
      this.hitmarkerTimer > 0 ||
      (this.fireHeld && this._weapon !== 'none')
    );
  }

  setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.fireHeld = false;
      this.fireBtn.classList.remove('pressed');
    }
  }

  setWeapon(w: WeaponKind): void {
    if (this._weapon === w) {
      this.syncUi();
      return;
    }
    this._weapon = w;
    this.fireHeld = false;
    this.fireBtn.classList.remove('pressed');
    this.syncUi();
    this.deps.onWeaponChange(w);
    this.deps.wake();
  }

  setForm(f: AvatarForm): void {
    if (this._form === f) {
      this.syncUi();
      return;
    }
    this._form = f;
    this.syncUi();
    this.deps.onFormChange(f);
    this.deps.wake();
  }

  setFireHeld(held: boolean): void {
    this.fireHeld = held;
    if (held && this._weapon !== 'none' && !this.hidden && this.deps.canUse()) {
      this.tryFire();
      this.deps.wake();
    }
  }

  fireOnce(): void {
    if (this._weapon === 'none' || this.hidden || !this.deps.canUse()) return;
    this.tryFire();
    this.deps.wake();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      this.fireHeld = false;
      this.fireBtn.classList.remove('pressed');
    }
    this.syncUi();
  }

  update(dt: number): void {
    const step = Math.min(Math.max(dt, 0), 0.1);
    if (step <= 0) return;

    if (this.smgTimer > 0) this.smgTimer = Math.max(0, this.smgTimer - step);

    if (this.rpgCooldown > 0) {
      this.rpgCooldown = Math.max(0, this.rpgCooldown - step);
      this.updateReloadBar();
    }

    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - step);
      if (this.hitmarkerTimer <= 0) this.crosshairEl.classList.remove('hit');
    }

    if (this.fireHeld && !this.hidden && this._weapon !== 'none' && this.deps.canUse()) {
      this.tryFire();
    }

    this.updateRockets(step);
    this.updateExplosions(step);
    this.updateTracers(step);
    this.updateParticles(step);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    this.barEl.remove();
    this.crosshairEl.remove();
    this.fireBtn.remove();
    this.deps.scene.remove(this.root);

    this.tracerGeo.dispose();
    this.tracerMat.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.rocketBodyGeo.dispose();
    this.rocketFlameGeo.dispose();
    this.rocketFlameMat.dispose();
    this.sphereGeo.dispose();
    this.ringGeo.dispose();
    for (const ex of this.explosions) {
      ex.coreMat.dispose();
      ex.outerMat.dispose();
      ex.ringMat.dispose();
    }
  }

  // --- HUD construction ---

  private createHotbar() {
    const barEl = document.createElement('div');
    barEl.id = 'play-bar';
    barEl.dataset.ui = '';

    const weaponGroup = document.createElement('div');
    weaponGroup.className = 'play-group';
    weaponGroup.setAttribute('role', 'group');
    weaponGroup.setAttribute('aria-label', 'Equipment');

    const makeWeaponBtn = (kind: WeaponKind, key: string, label: string, svg: string, title: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'play-pill';
      btn.dataset.weapon = kind;
      btn.title = title;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = `${svg}<span class="play-label">${label}</span><kbd>${key}</kbd>`;
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') this.touchSeen = true;
      });
      btn.addEventListener('click', () => {
        btn.blur();
        if (!this.deps.canUse()) return;
        this.setWeapon(kind);
      });
      return btn;
    };

    const noneBtn = makeWeaponBtn('none', '1', 'Hands', SVG_HANDS, 'Hands (1)');
    const smgBtn = makeWeaponBtn('smg', '2', 'SMG', SVG_SMG, 'SMG Blaster (2)');
    const rpgBtn = makeWeaponBtn('rpg', '3', 'RPG', SVG_RPG, 'RPG Launcher (3)');

    const rpgReloadBar = document.createElement('span');
    rpgReloadBar.className = 'rpg-reload';
    rpgBtn.append(rpgReloadBar);

    weaponGroup.append(noneBtn, smgBtn, rpgBtn);

    const formGroup = document.createElement('div');
    formGroup.className = 'play-group';

    const formBtn = document.createElement('button');
    formBtn.id = 'form-btn';
    formBtn.type = 'button';
    formBtn.className = 'play-pill';
    formBtn.title = 'Switch form (X)';
    const formIconSpan = document.createElement('span');
    formIconSpan.style.display = 'inline-flex';
    const formLabelSpan = document.createElement('span');
    formLabelSpan.className = 'play-form-label';
    const formKbd = document.createElement('kbd');
    formKbd.textContent = 'X';
    formBtn.append(formIconSpan, formLabelSpan, formKbd);
    formBtn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.touchSeen = true;
    });
    formBtn.addEventListener('click', () => {
      formBtn.blur();
      if (!this.deps.canUse()) return;
      this.cycleForm();
    });
    formGroup.append(formBtn);

    barEl.append(weaponGroup, formGroup);

    return {
      barEl,
      weaponBtns: { none: noneBtn, smg: smgBtn, rpg: rpgBtn },
      rpgReloadBar,
      formBtn,
      formIconSpan,
      formLabelSpan,
    };
  }

  private createCrosshair(): HTMLDivElement {
    const el = document.createElement('div');
    el.id = 'crosshair';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="ch-t"></span><span class="ch-b"></span><span class="ch-l"></span><span class="ch-r"></span>';
    return el;
  }

  private createFireButton(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.id = 'fire-btn';
    btn.type = 'button';
    btn.className = 'round';
    btn.dataset.ui = '';
    btn.setAttribute('aria-label', 'Fire');
    btn.innerHTML = SVG_FIRE;

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchSeen = true;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      btn.classList.add('pressed');
      this.setFireHeld(true);
    });
    const release = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      btn.classList.remove('pressed');
      this.setFireHeld(false);
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', () => {
      btn.classList.remove('pressed');
      this.setFireHeld(false);
    });
    return btn;
  }

  private syncUi(): void {
    this.barEl.hidden = this.hidden;
    for (let i = 0; i < WEAPONS.length; i++) {
      const kind = WEAPONS[i];
      this.weaponBtns[kind].setAttribute('aria-pressed', String(this._weapon === kind));
    }
    this.formIconSpan.innerHTML = FORM_SVGS[this._form];
    this.formLabelSpan.textContent = FORM_LABELS[this._form];
    this.formBtn.setAttribute('aria-label', `Form: ${FORM_LABELS[this._form]}`);

    const armed = this._weapon !== 'none';
    this.crosshairEl.hidden = this.hidden || !armed;
    this.crosshairEl.dataset.weapon = this._weapon;

    this.fireBtn.hidden = this.hidden || !armed || !(this.deps.phone || this.touchSeen);
    this.updateReloadBar();
  }

  private updateReloadBar(): void {
    if (this.rpgCooldown > 0) {
      const progress = 1 - this.rpgCooldown / RPG_COOLDOWN;
      this.rpgReloadBar.classList.add('active');
      this.rpgReloadBar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, progress)).toFixed(3)})`;
    } else {
      this.rpgReloadBar.classList.remove('active');
      this.rpgReloadBar.style.transform = 'scaleX(0)';
    }
  }

  private flashHitmarker(): void {
    this.hitmarkerTimer = HITMARKER_DURATION;
    this.crosshairEl.classList.add('hit');
  }

  private cycleForm(): void {
    const idx = FORMS.indexOf(this._form);
    this.setForm(FORMS[(idx + 1) % FORMS.length]);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.inputBlocked || this.hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;
    if (!this.deps.canUse()) return;

    switch (e.code) {
      case 'Digit1':
        this.setWeapon('none');
        break;
      case 'Digit2':
        this.setWeapon('smg');
        break;
      case 'Digit3':
        this.setWeapon('rpg');
        break;
      case 'KeyX':
        this.cycleForm();
        break;
      default:
        return;
    }
  }

  // --- Firing logic ---

  private tryFire(): void {
    if (this._weapon === 'smg') {
      if (this.smgTimer > 0) return;
      this.smgTimer = SMG_INTERVAL;
      this.fireSmg();
    } else if (this._weapon === 'rpg') {
      if (this.rpgCooldown > 0) return;
      this.rpgCooldown = RPG_COOLDOWN;
      this.updateReloadBar();
      this.fireRpg();
    }
  }

  private fireSmg(): void {
    const origin = this.deps.getAimOrigin();
    const aimDir = this.deps.getAimDir();
    const muzzle = this.deps.getMuzzlePos(this.tmpMuzzle);

    // Apply slight organic spread around aim direction
    this.tmpDir.copy(aimDir).normalize();
    this.tmpRight.crossVectors(this.tmpDir, this.upAxis);
    if (this.tmpRight.lengthSq() < 1e-4) this.tmpRight.set(1, 0, 0);
    else this.tmpRight.normalize();
    this.tmpUp.crossVectors(this.tmpRight, this.tmpDir).normalize();

    const spreadX = (Math.random() - 0.5) * 2 * SMG_SPREAD;
    const spreadY = (Math.random() - 0.5) * 2 * SMG_SPREAD;
    this.tmpDir.addScaledVector(this.tmpRight, spreadX).addScaledVector(this.tmpUp, spreadY).normalize();

    const dx = this.tmpDir.x;
    const dy = this.tmpDir.y;
    const dz = this.tmpDir.z;

    let prevX = origin.x;
    let prevY = origin.y;
    let prevZ = origin.z;
    let hx = origin.x + dx * SMG_RANGE;
    let hy = origin.y + dy * SMG_RANGE;
    let hz = origin.z + dz * SMG_RANGE;
    let hitWorld = false;
    let hitBus = false;
    let directNpcRes: { hitNames: string[]; count: number } | null = null;

    const buses = this.deps.getBusPoses();

    for (let dist = SMG_STEP; dist <= SMG_RANGE; dist += SMG_STEP) {
      const px = origin.x + dx * dist;
      const py = origin.y + dy * dist;
      const pz = origin.z + dz * dist;

      // 1. Check world geometry (terrain, floor slabs, walls)
      const worldHit = this.testWorldStep(prevX, prevY, prevZ, px, py, pz);
      if (worldHit) {
        hx = worldHit.x;
        hy = worldHit.y;
        hz = worldHit.z;
        hitWorld = true;
        break;
      }

      // 2. Check buses
      if (this.hitsBus(px, py, pz, buses, 3.0)) {
        hx = px;
        hy = py;
        hz = pz;
        hitBus = true;
        break;
      }

      // 3. Check direct NPC hit along ray (beyond player's immediate shoulder)
      if (dist >= 2.0) {
        const res = this.deps.blastNpcs(px, py, pz, 1.25, SMG_NPC_POWER);
        if (res.count > 0) {
          hx = px;
          hy = py;
          hz = pz;
          directNpcRes = res;
          break;
        }
      }

      prevX = px;
      prevY = py;
      prevZ = pz;
    }

    // Spawn fast glowing orange-gold tracer bolt from muzzle to hit point
    this.spawnTracer(muzzle.x, muzzle.y, muzzle.z, hx, hy, hz);

    // Subtle muzzle flash sparks
    for (let i = 0; i < 3; i++) {
      this.emitParticle(
        muzzle.x,
        muzzle.y,
        muzzle.z,
        dx * (5 + Math.random() * 4) + (Math.random() - 0.5) * 2.4,
        dy * (5 + Math.random() * 4) + (Math.random() - 0.5) * 2.4,
        dz * (5 + Math.random() * 4) + (Math.random() - 0.5) * 2.4,
        0.07 + Math.random() * 0.05,
        0.09,
        0,
        0,
        5,
        SPARK_COLORS[i % SPARK_COLORS.length],
      );
    }

    const impacted = hitWorld || hitBus || directNpcRes !== null;
    if (impacted) {
      // Impact sparks & dust
      for (let i = 0; i < 9; i++) {
        const isSpark = i < 6;
        const speed = isSpark ? 3.5 + Math.random() * 5.5 : 1.2 + Math.random() * 2.4;
        const ang = Math.random() * Math.PI * 2;
        this.emitParticle(
          hx,
          hy,
          hz,
          Math.cos(ang) * speed - dx * 1.5,
          (isSpark ? 1.8 : 0.8) + Math.random() * 3.5,
          Math.sin(ang) * speed - dz * 1.5,
          isSpark ? 0.18 + Math.random() * 0.16 : 0.35 + Math.random() * 0.25,
          isSpark ? 0.08 + Math.random() * 0.06 : 0.18 + Math.random() * 0.14,
          isSpark ? 0 : 0.25,
          isSpark ? 14 : 2.5,
          isSpark ? 1.8 : 3.2,
          isSpark ? SPARK_COLORS[i % SPARK_COLORS.length] : 0xd5cfc4,
        );
      }
    }

    const npcRes = directNpcRes ?? this.deps.blastNpcs(hx, hy, hz, SMG_NPC_SPLASH, SMG_NPC_POWER);
    const secRes = this.deps.blastSecurity?.(hx, hy, hz, SMG_NPC_SPLASH + 0.6, SMG_NPC_POWER + 2.5);
    const propHits = this.deps.onWorldImpact?.(hx, hy, hz, SMG_NPC_SPLASH + 0.5, SMG_NPC_POWER + 3.0) ?? 0;
    this.deps.scareChickens(hx, hy, hz);

    if (npcRes.count > 0 || (secRes && secRes.hitCount > 0) || propHits > 0 || hitBus) {
      this.deps.onHitSfx();
      this.flashHitmarker();
    }
    if (npcRes.hitNames.length > 0) {
      this.deps.onHitNpc(npcRes.hitNames, 'smg');
    }

    this.deps.onShake(0.06);
    this.deps.onRecoil();
    this.deps.onFireSfx('smg');
    this.deps.onFireEvent('smg');
    this.deps.onLocalFx?.('smg', muzzle.x, muzzle.y, muzzle.z, hx - muzzle.x, hy - muzzle.y, hz - muzzle.z);
    this.deps.wake();
  }

  private fireRpg(): void {
    const origin = this.deps.getAimOrigin();
    const aimDir = this.deps.getAimDir();
    const muzzle = this.deps.getMuzzlePos(this.tmpMuzzle);

    // Find convergence point under crosshair so third-person rockets fly accurately to the reticle.
    this.tmpDir.copy(aimDir).normalize();
    let targetX = origin.x + this.tmpDir.x * 75;
    let targetY = origin.y + this.tmpDir.y * 75;
    let targetZ = origin.z + this.tmpDir.z * 75;
    const buses = this.deps.getBusPoses();

    let prevX = origin.x;
    let prevY = origin.y;
    let prevZ = origin.z;
    for (let dist = 2.0; dist <= 75; dist += 1.5) {
      const px = origin.x + this.tmpDir.x * dist;
      const py = origin.y + this.tmpDir.y * dist;
      const pz = origin.z + this.tmpDir.z * dist;
      const hit = this.testWorldStep(prevX, prevY, prevZ, px, py, pz);
      if (hit) {
        targetX = hit.x;
        targetY = hit.y;
        targetZ = hit.z;
        break;
      }
      if (this.hitsBus(px, py, pz, buses, 3.1)) {
        targetX = px;
        targetY = py;
        targetZ = pz;
        break;
      }
      prevX = px;
      prevY = py;
      prevZ = pz;
    }

    // Launch direction from muzzle toward target (fall back to pure aimDir if target is right next to muzzle)
    const lx = targetX - muzzle.x;
    const ly = targetY - muzzle.y;
    const lz = targetZ - muzzle.z;
    const ld = Math.hypot(lx, ly, lz);
    if (ld > 2.2) {
      this.tmpDir.set(lx / ld, ly / ld, lz / ld);
    }

    let slot = this.rockets[0];
    for (let i = 0; i < this.rockets.length; i++) {
      if (!this.rockets[i].active) {
        slot = this.rockets[i];
        break;
      }
    }
    if (!slot.active) this.activeRockets++;
    slot.active = true;
    slot.x = muzzle.x;
    slot.y = muzzle.y;
    slot.z = muzzle.z;
    slot.vx = this.tmpDir.x * RPG_SPEED;
    slot.vy = this.tmpDir.y * RPG_SPEED;
    slot.vz = this.tmpDir.z * RPG_SPEED;
    slot.age = 0;
    slot.smokeTimer = 0;
    slot.distTraveled = 0;
    slot.group.position.set(slot.x, slot.y, slot.z);
    slot.group.lookAt(slot.x + slot.vx, slot.y + slot.vy, slot.z + slot.vz);
    slot.group.visible = true;

    // Backblast smoke & flash at launch
    for (let i = 0; i < 8; i++) {
      this.emitParticle(
        muzzle.x - this.tmpDir.x * 0.4,
        muzzle.y - this.tmpDir.y * 0.4,
        muzzle.z - this.tmpDir.z * 0.4,
        -this.tmpDir.x * (3 + Math.random() * 4) + (Math.random() - 0.5) * 2.2,
        -this.tmpDir.y * (3 + Math.random() * 4) + 0.6 + Math.random() * 1.4,
        -this.tmpDir.z * (3 + Math.random() * 4) + (Math.random() - 0.5) * 2.2,
        0.3 + Math.random() * 0.25,
        0.22 + Math.random() * 0.14,
        0.45,
        -1.0,
        3.5,
        i < 3 ? 0xffb833 : TRAIL_SMOKE_COLORS[i % TRAIL_SMOKE_COLORS.length],
      );
    }

    this.deps.onShake(0.18);
    this.deps.onRecoil();
    this.deps.onFireSfx('rpg');
    this.deps.onFireEvent('rpg');
    this.deps.onLocalFx?.('rpg', muzzle.x, muzzle.y, muzzle.z, this.tmpDir.x, this.tmpDir.y, this.tmpDir.z);
    this.deps.wake();
  }

  /** Render a remote multiplayer player's tracer or explosion without altering local wanted heat. */
  showRemoteFx(
    kind: 'smg' | 'rpg' | 'boom',
    x: number,
    y: number,
    z: number,
    dx?: number,
    dy?: number,
    dz?: number,
  ): void {
    const player = this.deps.getPlayerPos();
    const dist = Math.hypot(player.x - x, player.y - y, player.z - z);
    if (dist > 220) return;

    if (kind === 'smg') {
      const len = Math.hypot(dx ?? 0, dy ?? 0, dz ?? 0);
      const scale = len > 0.01 && len <= 1.5 ? 42 : 1;
      const ex = x + (dx ?? 0) * scale;
      const ey = y + (dy ?? 0) * scale;
      const ez = z + (dz ?? 0) * scale;
      this.spawnTracer(x, y, z, ex, ey, ez);
      if (dist < 45) this.deps.onFireSfx('smg');
      this.deps.wake();
      return;
    }

    if (kind === 'rpg') {
      if (dist < 65) this.deps.onFireSfx('rpg');
      // Subtle launch smoke puff at remote shooter muzzle
      for (let i = 0; i < 6; i++) {
        this.emitParticle(
          x + (Math.random() - 0.5) * 0.4,
          y + (Math.random() - 0.5) * 0.3,
          z + (Math.random() - 0.5) * 0.4,
          -(dx ?? 0) * 2.5 + (Math.random() - 0.5) * 1.4,
          0.9 + Math.random() * 1.4,
          -(dz ?? 0) * 2.5 + (Math.random() - 0.5) * 1.4,
          0.45 + Math.random() * 0.25,
          0.32,
          0.5,
          -1.2,
          2.6,
          SMOKE_COLORS[i % SMOKE_COLORS.length],
        );
      }
      this.deps.wake();
      return;
    }

    // kind === 'boom': full visual fireball + shockwave + embers + distance-attenuated explosion SFX
    this.startExplosionSlot(x, y, z);

    for (let i = 0; i < 20; i++) {
      const theta = Math.random() * Math.PI * 2;
      const elev = 0.1 + Math.random() * 0.95;
      const speed = 5.5 + Math.random() * 10;
      this.emitParticle(
        x + (Math.random() - 0.5) * 0.6,
        y + Math.random() * 0.5,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(theta) * Math.cos(elev) * speed,
        Math.sin(elev) * speed + 2.2,
        Math.sin(theta) * Math.cos(elev) * speed,
        0.5 + Math.random() * 0.45,
        0.24 + Math.random() * 0.22,
        -0.1,
        14,
        1.5,
        EMBER_COLORS[i % EMBER_COLORS.length],
      );
    }
    for (let i = 0; i < 12; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 4.5;
      this.emitParticle(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.3 + Math.random() * 0.7,
        z + (Math.random() - 0.5) * 1.1,
        Math.cos(theta) * speed,
        3.0 + Math.random() * 4.0,
        Math.sin(theta) * speed,
        0.9 + Math.random() * 0.5,
        0.45 + Math.random() * 0.4,
        0.8,
        -1.8,
        2.3,
        SMOKE_COLORS[i % SMOKE_COLORS.length],
      );
    }
    if (dist < 40) this.deps.onShake(Math.min(0.6, 8 / Math.max(4, dist)));
    this.deps.onExplodeSfx(dist);
    this.deps.wake();
  }

  private startExplosionSlot(x: number, y: number, z: number): void {
    let slot = this.explosions[0];
    for (let i = 0; i < this.explosions.length; i++) {
      if (!this.explosions[i].active) {
        slot = this.explosions[i];
        break;
      }
    }
    if (!slot.active) this.activeExplosions++;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    const g = this.deps.walk.approxGround(x, z);
    slot.ringY = g !== null ? Math.max(g + 0.08, Math.min(y, g + 1.2)) : y + 0.08;
    slot.age = 0;

    slot.core.position.set(x, y, z);
    slot.core.scale.setScalar(0.35);
    slot.coreMat.opacity = 1;

    slot.outer.position.set(x, y, z);
    slot.outer.scale.setScalar(0.5);
    slot.outerMat.opacity = 0.92;

    slot.ring.position.set(x, slot.ringY, z);
    slot.ring.scale.setScalar(0.6);
    slot.ringMat.opacity = 0.9;

    slot.group.visible = true;
  }

  private detonate(ex: number, ey: number, ez: number): void {
    // 1. Spawn expanding fireball + ground shockwave ring
    this.startExplosionSlot(ex, ey, ez);

    // 2. Spawn 56 debris/ember/spark/smoke particles in the single instanced pool
    // 22 fiery orange embers
    for (let i = 0; i < 22; i++) {
      const theta = Math.random() * Math.PI * 2;
      const elev = 0.1 + Math.random() * 0.95;
      const speed = 6 + Math.random() * 11;
      this.emitParticle(
        ex + (Math.random() - 0.5) * 0.6,
        ey + Math.random() * 0.5,
        ez + (Math.random() - 0.5) * 0.6,
        Math.cos(theta) * Math.cos(elev) * speed,
        Math.sin(elev) * speed + 2.5,
        Math.sin(theta) * Math.cos(elev) * speed,
        0.5 + Math.random() * 0.5,
        0.24 + Math.random() * 0.24,
        -0.1,
        14,
        1.5,
        EMBER_COLORS[i % EMBER_COLORS.length],
      );
    }
    // 16 fast bright sparks
    for (let i = 0; i < 16; i++) {
      const theta = Math.random() * Math.PI * 2;
      const elev = 0.05 + Math.random() * 1.1;
      const speed = 10 + Math.random() * 11;
      this.emitParticle(
        ex,
        ey + 0.2,
        ez,
        Math.cos(theta) * Math.cos(elev) * speed,
        Math.sin(elev) * speed + 3.0,
        Math.sin(theta) * Math.cos(elev) * speed,
        0.35 + Math.random() * 0.4,
        0.12 + Math.random() * 0.1,
        0,
        18,
        1.1,
        SPARK_COLORS[i % SPARK_COLORS.length],
      );
    }
    // 18 rising charcoal smoke chunks
    for (let i = 0; i < 18; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 5.2;
      this.emitParticle(
        ex + (Math.random() - 0.5) * 1.2,
        ey + 0.3 + Math.random() * 0.8,
        ez + (Math.random() - 0.5) * 1.2,
        Math.cos(theta) * speed,
        3.2 + Math.random() * 4.5,
        Math.sin(theta) * speed,
        0.95 + Math.random() * 0.65,
        0.48 + Math.random() * 0.45,
        0.85,
        -1.8,
        2.3,
        SMOKE_COLORS[i % SMOKE_COLORS.length],
      );
    }

    // 3. Rocket-jump impulse if player is within 8.5 m
    const player = this.deps.getPlayerPos();
    const px = player.x - ex;
    const py = player.y - ey;
    const pz = player.z - ez;
    const dist = Math.hypot(px, py, pz);
    let rocketJump = false;

    if (dist < ROCKET_JUMP_RADIUS) {
      rocketJump = true;
      const k = 1 - dist / ROCKET_JUMP_RADIUS;
      const hd = Math.hypot(px, pz);
      const nx = hd > 0.1 ? px / hd : 0;
      const nz = hd > 0.1 ? pz / hd : 0;
      const horizBlend = Math.min(1, hd / 1.4);
      const vx = nx * 9.0 * k * horizBlend;
      const vz = nz * 9.0 * k * horizBlend;
      const vy = 2.5 + 11.0 * k; // up to 13.5 m/s
      this.deps.onImpulse(vx, vy, vz);
    }

    // 4. NPC, security & chicken chaos + SFX + shake
    const npcRes = this.deps.blastNpcs(ex, ey, ez, RPG_NPC_RADIUS, RPG_NPC_POWER);
    const secRes = this.deps.blastSecurity?.(ex, ey, ez, RPG_NPC_RADIUS + 1.5, RPG_NPC_POWER);
    const propHits = this.deps.onWorldImpact?.(ex, ey, ez, RPG_NPC_RADIUS, RPG_NPC_POWER) ?? 0;
    this.deps.scareChickens(ex, ey, ez);

    if (npcRes.count > 0 || (secRes && secRes.hitCount > 0) || propHits > 0) {
      this.deps.onHitSfx();
      this.flashHitmarker();
    }
    if (npcRes.hitNames.length > 0) {
      this.deps.onHitNpc(npcRes.hitNames, 'rpg');
    }

    this.deps.onShake(Math.min(1.0, 14 / Math.max(3, dist)));
    this.deps.onExplodeSfx(dist);
    this.deps.onExplosion(ex, ey, ez, rocketJump);
    this.deps.onLocalFx?.('boom', ex, ey, ez);
    this.deps.wake();
  }

  // --- Collision queries ---

  private testWorldStep(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): { x: number; y: number; z: number } | null {
    const walk = this.deps.walk;

    // Terrain hit
    const g = walk.approxGround(bx, bz);
    if (g !== null && by <= g + 0.06) {
      const denom = ay - by;
      const t = denom > 1e-4 ? Math.max(0, Math.min(1, (ay - g) / denom)) : 1;
      this.tmpHit.x = ax + (bx - ax) * t;
      this.tmpHit.y = g + 0.06;
      this.tmpHit.z = az + (bz - az) * t;
      return this.tmpHit;
    }

    // Floor / roof slab crossed downward
    if (by < ay) {
      const sf = walk.surfaceBelow(bx, bz, ay + 0.08);
      if (sf !== null && by <= sf + 0.06) {
        const denom = ay - by;
        const t = denom > 1e-4 ? Math.max(0, Math.min(1, (ay - sf) / denom)) : 1;
        this.tmpHit.x = ax + (bx - ax) * t;
        this.tmpHit.y = sf + 0.06;
        this.tmpHit.z = az + (bz - az) * t;
        return this.tmpHit;
      }
    } else if (by > ay) {
      // Overhead ceiling / canopy crossed upward
      const cl = walk.ceiling(bx, bz, ay - 0.05, by + 0.08);
      if (cl !== null && by >= cl - 0.06) {
        const denom = by - ay;
        const t = denom > 1e-4 ? Math.max(0, Math.min(1, (cl - ay) / denom)) : 1;
        this.tmpHit.x = ax + (bx - ax) * t;
        this.tmpHit.y = cl - 0.06;
        this.tmpHit.z = az + (bz - az) * t;
        return this.tmpHit;
      }
    }

    // Wall segment intersection across any elevation
    this.rayWallHit = false;
    this.rayAx = ax;
    this.rayAz = az;
    this.rayBx = bx;
    this.rayBz = bz;
    this.rayMinY = Math.min(ay, by) - 0.12;
    this.rayMaxY = Math.max(ay, by) + 0.12;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const segR = Math.hypot(bx - ax, bz - az) * 0.5 + 0.5;
    walk.eachWallNear(mx, mz, segR, this.checkWallCross);
    if (this.rayWallHit) {
      this.tmpHit.x = mx;
      this.tmpHit.y = (ay + by) * 0.5;
      this.tmpHit.z = mz;
      return this.tmpHit;
    }

    // Fallback overlap check via walk.resolve (catches grazing parallel walls)
    const [rx, rz] = walk.resolve(bx, bz, by - 1.0);
    if ((rx - bx) * (rx - bx) + (rz - bz) * (rz - bz) > 1e-4) {
      this.tmpHit.x = rx;
      this.tmpHit.y = by;
      this.tmpHit.z = rz;
      return this.tmpHit;
    }

    return null;
  }

  private hitsBus(
    x: number,
    y: number,
    z: number,
    buses: readonly { x: number; y: number; z: number }[],
    radius: number,
  ): boolean {
    const r2 = radius * radius;
    for (let i = 0; i < buses.length; i++) {
      const b = buses[i];
      if (y < b.y - 0.2 || y > b.y + 3.3) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz <= r2) return true;
    }
    return false;
  }

  // --- Pooled effect updaters ---

  private spawnTracer(sx: number, sy: number, sz: number, ex: number, ey: number, ez: number): void {
    const idx = this.nextTracer;
    this.nextTracer = (idx + 1) % TRACER_POOL;
    const t = this.tracers[idx];
    if (!t.active) this.activeTracers++;
    t.active = true;
    t.sx = sx;
    t.sy = sy;
    t.sz = sz;
    t.ex = ex;
    t.ey = ey;
    t.ez = ez;
    t.age = 0;
    const dist = Math.hypot(ex - sx, ey - sy, ez - sz);
    t.life = Math.max(0.055, Math.min(0.13, dist / 340 + 0.045));
    this.tracerMesh.visible = true;
  }

  private emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    grow: number,
    gravity: number,
    drag: number,
    colorHex: number,
  ): void {
    const idx = this.nextParticle;
    this.nextParticle = (idx + 1) % PARTICLE_POOL;
    const p = this.particles[idx];
    if (!p.active) this.activeParticles++;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.grow = grow;
    p.gravity = gravity;
    p.drag = drag;
    p.spin = (Math.random() - 0.5) * 10;
    this.particleMesh.setColorAt(idx, this.tmpColor.setHex(colorHex));
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.particleMesh.visible = true;
  }

  private updateRockets(dt: number): void {
    if (this.activeRockets === 0) return;
    const buses = this.deps.getBusPoses();

    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      if (!r.active) continue;

      r.age += dt;
      r.vy -= RPG_GRAVITY * dt;

      const substeps = 2;
      const subDt = dt / substeps;
      let exploded = false;

      for (let s = 0; s < substeps; s++) {
        const nx = r.x + r.vx * subDt;
        const ny = r.y + r.vy * subDt;
        const nz = r.z + r.vz * subDt;
        r.distTraveled += Math.hypot(nx - r.x, ny - r.y, nz - r.z);

        const worldHit = this.testWorldStep(r.x, r.y, r.z, nx, ny, nz);
        if (worldHit) {
          r.x = worldHit.x;
          r.y = worldHit.y;
          r.z = worldHit.z;
          exploded = true;
          break;
        }

        if (this.hitsBus(nx, ny, nz, buses, 3.2)) {
          r.x = nx;
          r.y = ny;
          r.z = nz;
          exploded = true;
          break;
        }

        // Direct NPC hit probe (power = 0 so detonate applies the real explosion impulse + bark once)
        if (r.distTraveled > 1.6) {
          const hit = this.deps.blastNpcs(nx, ny, nz, 1.25, 0);
          if (hit.count > 0) {
            r.x = nx;
            r.y = ny;
            r.z = nz;
            exploded = true;
            break;
          }
        }

        r.x = nx;
        r.y = ny;
        r.z = nz;
      }

      if (exploded || r.age >= RPG_MAX_LIFE) {
        r.active = false;
        r.group.visible = false;
        this.activeRockets = Math.max(0, this.activeRockets - 1);
        this.detonate(r.x, r.y, r.z);
        continue;
      }

      // Update 3D rocket transform & flickering exhaust flame
      r.group.position.set(r.x, r.y, r.z);
      this.tmpLook.set(r.x + r.vx, r.y + r.vy, r.z + r.vz);
      r.group.lookAt(this.tmpLook);
      const flicker = 0.8 + Math.random() * 0.55;
      r.flame.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, flicker);

      // Dense white-grey smoke trail every 0.025s
      r.smokeTimer += dt;
      while (r.smokeTimer >= RPG_SMOKE_INTERVAL) {
        r.smokeTimer -= RPG_SMOKE_INTERVAL;
        const speed = Math.hypot(r.vx, r.vy, r.vz) || 1;
        const bx = r.x - (r.vx / speed) * 0.55;
        const by = r.y - (r.vy / speed) * 0.55;
        const bz = r.z - (r.vz / speed) * 0.55;
        this.emitParticle(
          bx + (Math.random() - 0.5) * 0.08,
          by + (Math.random() - 0.5) * 0.08,
          bz + (Math.random() - 0.5) * 0.08,
          (Math.random() - 0.5) * 1.1,
          0.6 + Math.random() * 0.9,
          (Math.random() - 0.5) * 1.1,
          0.55 + Math.random() * 0.35,
          0.22 + Math.random() * 0.12,
          0.65,
          -0.9,
          2.6,
          TRAIL_SMOKE_COLORS[Math.floor(Math.random() * TRAIL_SMOKE_COLORS.length)],
        );
      }
    }
  }

  private updateExplosions(dt: number): void {
    if (this.activeExplosions === 0) return;
    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      if (!ex.active) continue;
      ex.age += dt;
      const t = ex.age / EXPLOSION_DURATION;
      if (t >= 1) {
        ex.active = false;
        ex.group.visible = false;
        this.activeExplosions = Math.max(0, this.activeExplosions - 1);
        continue;
      }
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);

      const coreRadius = 0.35 + ease * 2.25;
      ex.core.position.set(ex.x, ex.y + t * 0.45, ex.z);
      ex.core.scale.setScalar(coreRadius);
      ex.coreMat.opacity = Math.max(0, 1 - Math.pow(t, 1.3));

      const outerRadius = 0.5 + ease * 4.1;
      ex.outer.position.set(ex.x, ex.y + t * 1.1, ex.z);
      ex.outer.scale.setScalar(outerRadius);
      ex.outerMat.opacity = Math.max(0, Math.pow(1 - t, 1.55) * 0.92);

      const ringRadius = 0.6 + ease * 9.0;
      ex.ring.position.set(ex.x, ex.ringY, ex.z);
      ex.ring.scale.setScalar(ringRadius);
      ex.ringMat.opacity = Math.max(0, Math.pow(1 - t, 1.75) * 0.85);
    }
  }

  private updateTracers(dt: number): void {
    if (this.activeTracers === 0) return;
    let live = 0;
    for (let i = 0; i < TRACER_POOL; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.age += dt;
      const u = t.age / t.life;
      if (u >= 1) {
        t.active = false;
        this.tracerMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      live++;
      const dx = t.ex - t.sx;
      const dy = t.ey - t.sy;
      const dz = t.ez - t.sz;
      const total = Math.hypot(dx, dy, dz);
      if (total < 0.05) {
        this.tracerMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      this.tmpDir.set(dx / total, dy / total, dz / total);
      const boltLen = Math.min(total, Math.max(1.8, total * 0.24));
      const headDist = Math.min(total, u * (total + boltLen));
      const tailDist = Math.max(0, headDist - boltLen);
      const segLen = Math.max(0.15, headDist - tailDist);
      const midDist = (headDist + tailDist) * 0.5;
      const fade = 1 - u * 0.55;

      this.tmpPos.set(
        t.sx + this.tmpDir.x * midDist,
        t.sy + this.tmpDir.y * midDist,
        t.sz + this.tmpDir.z * midDist,
      );
      this.tmpQuat.setFromUnitVectors(this.forwardAxis, this.tmpDir);
      this.tmpScale.set(fade, fade, segLen);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.tracerMesh.setMatrixAt(i, this.tmpMat);
    }
    this.activeTracers = live;
    this.tracerMesh.count = TRACER_POOL;
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    this.tracerMesh.visible = live > 0;
  }

  private updateParticles(dt: number): void {
    if (this.activeParticles === 0) return;
    let live = 0;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      live++;
      p.vy -= p.gravity * dt;
      const dragFactor = Math.exp(-dt * p.drag);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const u = p.age / p.life;
      const fade = Math.min(1, (1 - u) * 2.2);
      const scale = Math.max(0.001, (p.size + p.grow * u) * fade);

      this.tmpPos.set(p.x, p.y, p.z);
      this.tmpEuler.set(p.age * p.spin, p.age * (p.spin * 0.8) + i, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(scale);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.particleMesh.setMatrixAt(i, this.tmpMat);
    }
    this.activeParticles = live;
    this.particleMesh.count = PARTICLE_POOL;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.particleMesh.visible = live > 0;
  }
}
