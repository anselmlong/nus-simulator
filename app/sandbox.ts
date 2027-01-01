import * as THREE from 'three';
import type { Walk } from './walk.ts';

export interface SandboxDeps {
  scene: THREE.Scene;
  walk: Walk;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  getPlayerYaw: () => number;
  canTrigger: () => boolean;
  onImpulse: (vx: number, vy: number, vz: number) => void;
  onSpeedBoost: (seconds: number, factor: number) => void;
  onPickup: (collected: number, total: number, streak: number, x: number, y: number, z: number) => void;
  onRampLaunch: (name: string, x: number, y: number, z: number) => void;
  onBoostPad: (x: number, y: number, z: number) => void;
  wake: () => void;
}

export interface SandboxBlip {
  x: number;
  z: number;
  kind: 'star' | 'ramp' | 'boost';
  collected?: boolean;
}

interface StarSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly hintY: number;
  readonly aerial?: boolean;
}

interface RampSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly hintY: number;
  /** Launch heading matching controls.ts: forward = (sin(yaw), 0, -cos(yaw)). */
  readonly yaw: number;
}

interface BoostSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly hintY: number;
  /** Flow heading matching controls.ts: forward = (sin(yaw), 0, -cos(yaw)). */
  readonly yaw: number;
}

interface StarState {
  readonly spec: StarSpec;
  readonly floatOffset: number;
  y: number;
  grounded: boolean;
  collected: boolean;
  dirty: boolean;
}

interface RampState {
  readonly spec: RampSpec;
  readonly mesh: THREE.Mesh;
  y: number;
  grounded: boolean;
  cooldown: number;
}

interface BoostState {
  readonly spec: BoostSpec;
  readonly mesh: THREE.Mesh;
  y: number;
  grounded: boolean;
  cooldown: number;
}

interface SparkParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}

const STORAGE_KEY = 'nus-gta-stars-v1';

const STAR_FLOAT_Y = 1.25;
const AERIAL_STAR_FLOAT_Y = 3.8;
const STAR_ANIM_RADIUS = 160;
const STAR_ANIM_RADIUS_SQ = STAR_ANIM_RADIUS * STAR_ANIM_RADIUS;
const STAR_COLLECT_RADIUS = 2.3;
const STAR_COLLECT_RADIUS_SQ = STAR_COLLECT_RADIUS * STAR_COLLECT_RADIUS;
const STAR_COLLECT_Y_TOL = 2.6;
const STREAK_WINDOW = 10.0;

const SPARK_POOL = 64;
const SPARKS_PER_PICKUP = 14;
const SPARKS_PER_RAMP = 8;
const SPARK_GRAVITY = 12.0;

const RAMP_WIDTH = 3.4;
const RAMP_LENGTH = 4.6;
const RAMP_HEIGHT = 1.45;
const RAMP_TRIGGER_RADIUS = 2.4;
const RAMP_TRIGGER_RADIUS_SQ = RAMP_TRIGGER_RADIUS * RAMP_TRIGGER_RADIUS;
const RAMP_Y_TOL = 2.2;
const RAMP_COOLDOWN = 1.5;
const RAMP_FWD_SPEED = 13.5;
const RAMP_UP_SPEED = 13.8;

const BOOST_WIDTH = 2.6;
const BOOST_LENGTH = 4.2;
const BOOST_HEIGHT = 0.08;
const BOOST_TRIGGER_RADIUS = 1.8;
const BOOST_TRIGGER_RADIUS_SQ = BOOST_TRIGGER_RADIUS * BOOST_TRIGGER_RADIUS;
const BOOST_Y_TOL = 2.0;
const BOOST_COOLDOWN = 2.0;
const BOOST_DURATION = 3.5;
const BOOST_FACTOR = 1.75;
const BOOST_ANIM_RADIUS_SQ = 140 * 140;

/** 24 Golden Campus Stars: 4 around UTown spawn/Green, 3 each at 6 key landmarks, + 2 aerial ramp-arc stars. */
const STAR_SPECS: readonly StarSpec[] = [
  // UTown spawn & Town Green (immediately visible on spawn at [-219, -775.2] looking toward [-236, -768])
  { id: 'utown-spawn-1', x: -231.5, z: -774.0, hintY: 14.5 },
  { id: 'utown-spawn-2', x: -236.0, z: -784.0, hintY: 14.4 },
  { id: 'utown-green-1', x: -258.0, z: -792.0, hintY: 14.4 },
  { id: 'utown-plaza-1', x: -276.0, z: -808.0, hintY: 14.4 },

  // Valour House ([-174..-148, -437])
  { id: 'valour-1', x: -174.0, z: -437.5, hintY: 14.0 },
  { id: 'valour-2', x: -156.0, z: -437.5, hintY: 13.1 },
  { id: 'valour-3', x: -148.5, z: -437.5, hintY: 13.1 },

  // University Sports Centre ([-130..-35, -395..-345])
  { id: 'usc-1', x: -128.0, z: -392.0, hintY: 16.9 },
  { id: 'usc-2', x: -82.0, z: -372.0, hintY: 15.5 },
  { id: 'usc-3', x: -38.0, z: -384.0, hintY: 14.2 },

  // Yusof Ishak House ([-180..-160, -280..-255], clear of bus lane)
  { id: 'yih-1', x: -176.0, z: -272.0, hintY: 22.5 },
  { id: 'yih-2', x: -168.0, z: -262.0, hintY: 22.5 },
  { id: 'yih-3', x: -162.0, z: -256.0, hintY: 22.5 },

  // Central Library Forum ([-420..-395, -25..10], east of bus lane)
  { id: 'clb-1', x: -408.0, z: -22.0, hintY: 34.2 },
  { id: 'clb-2', x: -402.0, z: -8.0, hintY: 34.5 },
  { id: 'clb-3', x: -398.0, z: 6.0, hintY: 34.5 },

  // School of Computing ([-305..-280, 95..130])
  { id: 'soc-1', x: -302.0, z: 98.0, hintY: 25.5 },
  { id: 'soc-2', x: -292.0, z: 110.0, hintY: 25.5 },
  { id: 'soc-3', x: -284.0, z: 126.0, hintY: 25.5 },

  // Science & Engineering
  { id: 'sci-1', x: 444.0, z: 78.0, hintY: 20.0 },
  { id: 'sci-2', x: 456.0, z: 86.0, hintY: 20.0 },
  { id: 'eng-1', x: -552.0, z: -336.0, hintY: 40.0 },

  // 2 High Aerial Ramp-Arc Bonus Stars (5.5 m forward along UTown & Valour ramp launch vectors)
  { id: 'utown-aerial', x: -246.7, z: -780.9, hintY: 14.4, aerial: true },
  { id: 'valour-aerial', x: -162.5, z: -437.0, hintY: 13.1, aerial: true },
];

/** 10 Arcade Jump Ramps placed on open plazas and wide pedestrian approaches (clear of bus routes). */
const RAMP_SPECS: readonly RampSpec[] = [
  { id: 'ramp-utown-green', name: 'UTown Green Launch', x: -242.0, z: -778.0, hintY: 14.4, yaw: -1.02 },
  { id: 'ramp-utown-plaza', name: 'UTown Plaza Kicker', x: -278.0, z: -812.0, hintY: 14.4, yaw: 2.2 },
  { id: 'ramp-valour', name: 'Valour Courtyard Vault', x: -168.0, z: -437.0, hintY: 13.2, yaw: Math.PI / 2 },
  { id: 'ramp-usc', name: 'USC Stadium Ramp', x: -136.0, z: -398.0, hintY: 16.9, yaw: 1.9 },
  { id: 'ramp-yih', name: 'YIH Plaza Kicker', x: -172.0, z: -268.0, hintY: 22.5, yaw: Math.PI },
  { id: 'ramp-clb', name: 'Central Forum Launch', x: -408.0, z: -14.0, hintY: 34.2, yaw: Math.PI / 2 },
  { id: 'ramp-soc', name: 'Computing Ridge Ramp', x: -292.0, z: 118.0, hintY: 25.5, yaw: Math.PI },
  { id: 'ramp-science', name: 'Science Plaza Booster', x: 442.0, z: 74.0, hintY: 20.0, yaw: 0.0 },
  { id: 'ramp-ucc', name: 'UCC Lawn Kicker', x: -504.0, z: -514.0, hintY: 17.1, yaw: 0.65 },
  { id: 'ramp-raffles', name: 'Raffles Hall Jump', x: -318.0, z: -378.0, hintY: 15.4, yaw: 0.25 },
];

/** 8 Glowing Cyan Speed Boost Pads on open campus walkways. */
const BOOST_SPECS: readonly BoostSpec[] = [
  { id: 'boost-utown', x: -226.0, z: -777.0, hintY: 14.5, yaw: -1.1 },
  { id: 'boost-link', x: -266.5, z: -618.5, hintY: 9.5, yaw: 0.25 },
  { id: 'boost-valour', x: -174.0, z: -437.0, hintY: 13.6, yaw: Math.PI / 2 },
  { id: 'boost-usc', x: -118.0, z: -386.0, hintY: 16.0, yaw: Math.PI / 2 },
  { id: 'boost-yih', x: -169.0, z: -258.0, hintY: 22.5, yaw: 0.0 },
  { id: 'boost-clb', x: -401.0, z: -14.0, hintY: 34.2, yaw: Math.PI / 2 },
  { id: 'boost-soc', x: -294.0, z: 104.0, hintY: 25.5, yaw: Math.PI },
  { id: 'boost-science', x: 448.0, z: 82.0, hintY: 20.0, yaw: 0.0 },
];

const VALID_STAR_IDS = new Set<string>(STAR_SPECS.map((s) => s.id));

/** Faceted 3D 5-pointed golden star (20 outward-wound triangles, flat-shaded normals). */
function createStarGeometry(): THREE.BufferGeometry {
  const outerR = 0.64;
  const innerR = 0.27;
  const depth = 0.24;
  const rimX = new Float32Array(10);
  const rimY = new Float32Array(10);
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    rimX[i] = Math.cos(a) * r;
    rimY[i] = Math.sin(a) * r;
  }

  const pos = new Float32Array(20 * 3 * 3);
  let p = 0;
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    // Front face (+Z apex, CCW outward)
    pos[p++] = 0;
    pos[p++] = 0;
    pos[p++] = depth;
    pos[p++] = rimX[i];
    pos[p++] = rimY[i];
    pos[p++] = 0;
    pos[p++] = rimX[j];
    pos[p++] = rimY[j];
    pos[p++] = 0;

    // Back face (-Z apex, CCW outward)
    pos[p++] = 0;
    pos[p++] = 0;
    pos[p++] = -depth;
    pos[p++] = rimX[j];
    pos[p++] = rimY[j];
    pos[p++] = 0;
    pos[p++] = rimX[i];
    pos[p++] = rimY[i];
    pos[p++] = 0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Wedge ramp geometry: entry at +Z (y=0), launch lip at -Z (y=RAMP_HEIGHT). Group 0 = body, Group 1 = chevron deck. */
function createRampGeometry(): THREE.BufferGeometry {
  const hw = RAMP_WIDTH / 2;
  const hl = RAMP_LENGTH / 2;
  const h = RAMP_HEIGHT;

  // 8 triangles total:
  // Group 0 (body): left side (1), right side (1), back wall (2), bottom (2) = 6 tris (18 verts)
  // Group 1 (deck): sloped top deck (2) = 2 tris (6 verts)
  const positions = new Float32Array([
    // Left side (-X, outward normal -X)
    -hw, 0, hl, -hw, h, -hl, -hw, 0, -hl,
    // Right side (+X, outward normal +X)
    hw, 0, hl, hw, 0, -hl, hw, h, -hl,
    // Back vertical wall (-Z, outward normal -Z)
    -hw, 0, -hl, -hw, h, -hl, hw, h, -hl,
    -hw, 0, -hl, hw, h, -hl, hw, 0, -hl,
    // Bottom face (y=0, outward normal -Y)
    -hw, 0, hl, -hw, 0, -hl, hw, 0, -hl,
    -hw, 0, hl, hw, 0, -hl, hw, 0, hl,

    // Sloped deck (outward normal +Y/+Z; entry at +Z -> v=0, lip at -Z -> v=1)
    -hw, 0, hl, hw, 0, hl, hw, h, -hl,
    -hw, 0, hl, hw, h, -hl, -hw, h, -hl,
  ]);

  const uvs = new Float32Array([
    // Body UVs (unused solid color material)
    0, 0, 1, 1, 1, 0,
    0, 0, 1, 0, 1, 1,
    0, 0, 0, 1, 1, 1,
    0, 0, 1, 1, 1, 0,
    0, 0, 0, 1, 1, 1,
    0, 0, 1, 1, 1, 0,

    // Deck UVs: v=0 at entry (+Z), v=1 at high launch lip (-Z)
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.addGroup(0, 18, 0);
  geo.addGroup(18, 6, 1);
  geo.computeVertexNormals();
  return geo;
}

/** Bold yellow/black chevron canvas texture pointing toward v=1 (top of canvas / ramp launch lip). */
function createRampDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 256, 256);

    // Side dark edge rails
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 18, 256);
    ctx.fillRect(238, 0, 18, 256);

    // Three bold upward-pointing chevrons
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 22;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) {
      const yBase = 216 - i * 74;
      ctx.beginPath();
      ctx.moveTo(42, yBase);
      ctx.lineTo(128, yBase - 46);
      ctx.lineTo(214, yBase);
      ctx.stroke();
    }

    // Bright highlight strip at launch lip (top edge)
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(18, 0, 220, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Flat speed boost pad slab: Group 0 = glowing cyan edge trim, Group 1 = top scrolling chevron strip. */
function createBoostPadGeometry(): THREE.BufferGeometry {
  const hw = BOOST_WIDTH / 2;
  const hl = BOOST_LENGTH / 2;
  const h = BOOST_HEIGHT;

  const positions = new Float32Array([
    // Left edge (-X)
    -hw, 0, hl, -hw, h, hl, -hw, h, -hl,
    -hw, 0, hl, -hw, h, -hl, -hw, 0, -hl,
    // Right edge (+X)
    hw, 0, hl, hw, h, -hl, hw, h, hl,
    hw, 0, hl, hw, 0, -hl, hw, h, -hl,
    // Front edge (-Z)
    -hw, 0, -hl, -hw, h, -hl, hw, h, -hl,
    -hw, 0, -hl, hw, h, -hl, hw, 0, -hl,
    // Back edge (+Z)
    -hw, 0, hl, hw, h, hl, -hw, h, hl,
    -hw, 0, hl, hw, 0, hl, hw, h, hl,

    // Top face (+Y; back at +Z -> v=0, front at -Z -> v=1)
    -hw, h, hl, hw, h, hl, hw, h, -hl,
    -hw, h, hl, hw, h, -hl, -hw, h, -hl,
  ]);

  const uvs = new Float32Array([
    0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0,
    0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1,
    0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0,
    0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1,

    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.addGroup(0, 24, 0);
  geo.addGroup(24, 6, 1);
  geo.computeVertexNormals();
  return geo;
}

/** Tileable neon cyan chevron texture for speed boost pads (scrolls smoothly along V). */
function createBoostPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#083344';
    ctx.fillRect(0, 0, 128, 256);

    // Glowing cyan outer rails
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 0, 12, 256);
    ctx.fillRect(116, 0, 12, 256);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(3, 0, 4, 256);
    ctx.fillRect(121, 0, 4, 256);

    // Tileable glowing cyan chevrons (period 64 px)
    for (let y = 32; y <= 288; y += 64) {
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(64, y - 34);
      ctx.lineTo(104, y);
      ctx.stroke();

      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(64, y - 32);
      ctx.lineTo(102, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 3D open-world campus sandbox toys: 24 Golden Stars, 10 Arcade Jump Ramps, and 8 Cyan Speed Boost Pads. */
export class CampusSandbox {
  private readonly deps: SandboxDeps;
  private readonly root = new THREE.Group();

  private readonly starGeo: THREE.BufferGeometry;
  private readonly starMat: THREE.MeshLambertMaterial;
  private readonly starsMesh: THREE.InstancedMesh;

  private readonly sparkGeo: THREE.OctahedronGeometry;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly sparksMesh: THREE.InstancedMesh;

  private readonly rampGeo: THREE.BufferGeometry;
  private readonly rampBodyMat: THREE.MeshLambertMaterial;
  private readonly rampDeckTex: THREE.CanvasTexture;
  private readonly rampDeckMat: THREE.MeshLambertMaterial;

  private readonly boostGeo: THREE.BufferGeometry;
  private readonly boostTrimMat: THREE.MeshBasicMaterial;
  private readonly boostTex: THREE.CanvasTexture;
  private readonly boostTopMat: THREE.MeshBasicMaterial;

  private readonly stars: StarState[] = [];
  private readonly ramps: RampState[] = [];
  private readonly boosts: BoostState[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly blips: SandboxBlip[] = [];

  // Zero-allocation scratch math objects for update(dt)
  private readonly scratchMat = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();

  private _collectedCount = 0;
  private streak = 0;
  private streakTimer = 0;
  private boostTimer = 0;
  private boostFactor = 1;
  private activeSparks = 0;
  private sparkCursor = 0;
  private animTime = 0;
  private nearAnimated = false;
  private hidden = false;
  private disposed = false;

  constructor(deps: SandboxDeps) {
    this.deps = deps;
    this.root.name = 'campus-sandbox';

    const saved = this.loadCollected();

    // 1. 24 Golden Stars in a single InstancedMesh
    this.starGeo = createStarGeometry();
    this.starMat = new THREE.MeshLambertMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.55,
      flatShading: true,
    });
    this.starsMesh = new THREE.InstancedMesh(this.starGeo, this.starMat, STAR_SPECS.length);
    this.starsMesh.name = 'sandbox-stars';
    this.starsMesh.frustumCulled = false;
    this.root.add(this.starsMesh);

    for (let i = 0; i < STAR_SPECS.length; i++) {
      const spec = STAR_SPECS[i];
      const collected = saved.has(spec.id);
      if (collected) this._collectedCount++;
      const y = this.resolveGround(spec.x, spec.z, spec.hintY);
      const state: StarState = {
        spec,
        floatOffset: spec.aerial ? AERIAL_STAR_FLOAT_Y : STAR_FLOAT_Y,
        y,
        grounded: this.deps.walk.loaded(spec.x, spec.z),
        collected,
        dirty: false,
      };
      this.stars.push(state);
      this.blips.push({ x: spec.x, z: spec.z, kind: 'star', collected });
      this.writeStarMatrix(i, state);
    }
    this.starsMesh.instanceMatrix.needsUpdate = true;

    // 2. Pooled gold pickup sparks (zero per-frame allocations)
    this.sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparksMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, SPARK_POOL);
    this.sparksMesh.name = 'sandbox-sparks';
    this.sparksMesh.frustumCulled = false;
    this.sparksMesh.visible = false;
    this.scratchScale.set(0, 0, 0);
    this.scratchPos.set(0, 0, 0);
    this.scratchQuat.identity();
    this.scratchMat.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
    for (let i = 0; i < SPARK_POOL; i++) {
      this.sparks.push({
        active: false,
        age: 0,
        life: 0.6,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
      });
      this.sparksMesh.setMatrixAt(i, this.scratchMat);
      this.scratchColor.setHex(0xfbbf24);
      this.sparksMesh.setColorAt(i, this.scratchColor);
    }
    this.sparksMesh.instanceMatrix.needsUpdate = true;
    if (this.sparksMesh.instanceColor) this.sparksMesh.instanceColor.needsUpdate = true;
    this.root.add(this.sparksMesh);

    // 3. 10 Yellow/Black Chevron Jump Ramps
    this.rampGeo = createRampGeometry();
    this.rampBodyMat = new THREE.MeshLambertMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.2,
    });
    this.rampDeckTex = createRampDeckTexture();
    this.rampDeckMat = new THREE.MeshLambertMaterial({
      map: this.rampDeckTex,
      emissive: 0x78350f,
      emissiveIntensity: 0.18,
    });
    const rampMaterials: THREE.Material[] = [this.rampBodyMat, this.rampDeckMat];

    for (const spec of RAMP_SPECS) {
      const mesh = new THREE.Mesh(this.rampGeo, rampMaterials);
      const y = this.resolveGround(spec.x, spec.z, spec.hintY);
      mesh.position.set(spec.x, y, spec.z);
      mesh.rotation.y = -spec.yaw;
      this.root.add(mesh);
      this.ramps.push({
        spec,
        mesh,
        y,
        grounded: this.deps.walk.loaded(spec.x, spec.z),
        cooldown: 0,
      });
      this.blips.push({ x: spec.x, z: spec.z, kind: 'ramp' });
    }

    // 4. 8 Glowing Cyan Speed Boost Pads
    this.boostGeo = createBoostPadGeometry();
    this.boostTrimMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    this.boostTex = createBoostPadTexture();
    this.boostTopMat = new THREE.MeshBasicMaterial({ map: this.boostTex });
    const boostMaterials: THREE.Material[] = [this.boostTrimMat, this.boostTopMat];

    for (const spec of BOOST_SPECS) {
      const mesh = new THREE.Mesh(this.boostGeo, boostMaterials);
      const y = this.resolveGround(spec.x, spec.z, spec.hintY);
      mesh.position.set(spec.x, y + 0.03, spec.z);
      mesh.rotation.y = -spec.yaw;
      this.root.add(mesh);
      this.boosts.push({
        spec,
        mesh,
        y,
        grounded: this.deps.walk.loaded(spec.x, spec.z),
        cooldown: 0,
      });
      this.blips.push({ x: spec.x, z: spec.z, kind: 'boost' });
    }

    this.deps.scene.add(this.root);
  }

  get collectedCount(): number {
    return this._collectedCount;
  }

  get totalStars(): number {
    return STAR_SPECS.length;
  }

  get speedBoostFactor(): number {
    return this.boostTimer > 0 ? this.boostFactor : 1;
  }

  get busy(): boolean {
    if (this.disposed || this.hidden) return false;
    return this.activeSparks > 0 || this.boostTimer > 0 || this.nearAnimated;
  }

  getBlips(): readonly SandboxBlip[] {
    return this.blips;
  }

  resetStars(): void {
    if (this.disposed) return;
    this._collectedCount = 0;
    this.streak = 0;
    this.streakTimer = 0;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      s.collected = false;
      s.dirty = false;
      this.blips[i].collected = false;
      this.writeStarMatrix(i, s);
    }
    this.starsMesh.instanceMatrix.needsUpdate = true;
    this.saveCollected();
    this.deps.wake();
  }

  update(dt: number): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.animTime += step;

    if (this.streakTimer > 0) {
      this.streakTimer = Math.max(0, this.streakTimer - step);
      if (this.streakTimer <= 0) this.streak = 0;
    }

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - step);
      if (this.boostTimer <= 0) this.boostFactor = 1;
    }

    const pos = this.deps.getPlayerPos();
    const feet = this.deps.getPlayerFeet();
    const playerCenterY = feet + 0.9;
    const triggerable = !this.hidden && this.deps.canTrigger();

    // 1. Update Golden Stars: re-ground on tile stream, animate within 160 m, check pickup
    let starMatrixDirty = false;
    let anyNear = false;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      if (s.collected) {
        if (s.dirty) {
          this.writeStarMatrix(i, s);
          s.dirty = false;
          starMatrixDirty = true;
        }
        continue;
      }

      if (this.refreshStarGround(s)) {
        s.dirty = true;
      }

      const dx = pos.x - s.spec.x;
      const dz = pos.z - s.spec.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < STAR_ANIM_RADIUS_SQ) {
        anyNear = true;
        const bob = Math.sin(this.animTime * 2.7 + i * 0.85) * 0.22;
        const worldY = s.y + s.floatOffset + bob;

        if (
          triggerable &&
          distSq <= STAR_COLLECT_RADIUS_SQ &&
          Math.abs(playerCenterY - worldY) <= STAR_COLLECT_Y_TOL
        ) {
          s.collected = true;
          s.dirty = false;
          this.blips[i].collected = true;
          this._collectedCount++;
          this.streak = this.streakTimer > 0 ? this.streak + 1 : 1;
          this.streakTimer = STREAK_WINDOW;
          this.saveCollected();
          this.writeStarMatrix(i, s);
          starMatrixDirty = true;
          this.emitSparks(s.spec.x, worldY, s.spec.z, SPARKS_PER_PICKUP, 0xfbbf24, 0xfef08a);
          this.deps.onPickup(this._collectedCount, STAR_SPECS.length, this.streak, s.spec.x, worldY, s.spec.z);
          this.deps.wake();
          continue;
        }

        this.scratchPos.set(s.spec.x, worldY, s.spec.z);
        this.scratchEuler.set(0, this.animTime * 2.1 + i * 0.7, 0);
        this.scratchQuat.setFromEuler(this.scratchEuler);
        const scale = s.spec.aerial ? 1.18 : 1.0;
        this.scratchScale.set(scale, scale, scale);
        this.scratchMat.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.starsMesh.setMatrixAt(i, this.scratchMat);
        s.dirty = false;
        starMatrixDirty = true;
      } else if (s.dirty) {
        this.writeStarMatrix(i, s);
        s.dirty = false;
        starMatrixDirty = true;
      }
    }
    if (starMatrixDirty) {
      this.starsMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update Arcade Jump Ramps: re-ground and check launch trigger
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - step);
      this.refreshRampGround(r);

      if (!triggerable || r.cooldown > 0) continue;
      const dx = pos.x - r.spec.x;
      const dz = pos.z - r.spec.z;
      if (dx * dx + dz * dz > RAMP_TRIGGER_RADIUS_SQ) continue;
      if (Math.abs(feet - r.y) > RAMP_Y_TOL) continue;

      r.cooldown = RAMP_COOLDOWN;
      const vx = Math.sin(r.spec.yaw) * RAMP_FWD_SPEED;
      const vz = -Math.cos(r.spec.yaw) * RAMP_FWD_SPEED;
      this.emitSparks(r.spec.x, r.y + 0.9, r.spec.z, SPARKS_PER_RAMP, 0xf59e0b, 0xfef08a);
      this.deps.onImpulse(vx, RAMP_UP_SPEED, vz);
      this.deps.onRampLaunch(r.spec.name, r.spec.x, r.y + 0.9, r.spec.z);
      this.deps.wake();
    }

    // 3. Update Glowing Cyan Speed Boost Pads: re-ground, scroll texture when nearby, check trigger
    let nearBoost = false;
    for (let i = 0; i < this.boosts.length; i++) {
      const b = this.boosts[i];
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - step);
      this.refreshBoostGround(b);

      const dx = pos.x - b.spec.x;
      const dz = pos.z - b.spec.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < BOOST_ANIM_RADIUS_SQ) nearBoost = true;

      if (!triggerable || b.cooldown > 0) continue;
      if (distSq > BOOST_TRIGGER_RADIUS_SQ) continue;
      if (Math.abs(feet - b.y) > BOOST_Y_TOL) continue;

      b.cooldown = BOOST_COOLDOWN;
      this.boostTimer = BOOST_DURATION;
      this.boostFactor = BOOST_FACTOR;
      this.emitSparks(b.spec.x, b.y + 0.25, b.spec.z, SPARKS_PER_RAMP, 0x22d3ee, 0xa5f3fc);
      this.deps.onSpeedBoost(BOOST_DURATION, BOOST_FACTOR);
      this.deps.onBoostPad(b.spec.x, b.y + 0.25, b.spec.z);
      this.deps.wake();
    }

    if (nearBoost || this.boostTimer > 0) {
      anyNear = true;
      this.boostTex.offset.y = (this.boostTex.offset.y - step * 1.35) % 1;
    }
    this.nearAnimated = anyNear;

    // 4. Update pooled spark particles
    if (this.activeSparks > 0) {
      this.updateSparks(step);
    }
  }

  setHidden(hidden: boolean): void {
    if (this.disposed) return;
    this.hidden = hidden;
    this.root.visible = !hidden;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.deps.scene.remove(this.root);

    this.starGeo.dispose();
    this.starMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.rampGeo.dispose();
    this.rampBodyMat.dispose();
    this.rampDeckTex.dispose();
    this.rampDeckMat.dispose();
    this.boostGeo.dispose();
    this.boostTrimMat.dispose();
    this.boostTex.dispose();
    this.boostTopMat.dispose();
  }

  private resolveGround(x: number, z: number, hintY: number): number {
    const w = this.deps.walk;
    return w.floor(x, z, hintY + 8) ?? w.surfaceBelow(x, z, 240) ?? w.approxGround(x, z) ?? hintY;
  }

  private refreshStarGround(s: StarState): boolean {
    const loaded = this.deps.walk.loaded(s.spec.x, s.spec.z);
    if (!loaded) {
      s.grounded = false;
      return false;
    }
    if (!s.grounded) {
      s.y = this.resolveGround(s.spec.x, s.spec.z, s.spec.hintY);
      s.grounded = true;
      return true;
    }
    return false;
  }

  private refreshRampGround(r: RampState): void {
    const loaded = this.deps.walk.loaded(r.spec.x, r.spec.z);
    if (!loaded) {
      r.grounded = false;
      return;
    }
    if (!r.grounded) {
      r.y = this.resolveGround(r.spec.x, r.spec.z, r.spec.hintY);
      r.mesh.position.y = r.y;
      r.grounded = true;
    }
  }

  private refreshBoostGround(b: BoostState): void {
    const loaded = this.deps.walk.loaded(b.spec.x, b.spec.z);
    if (!loaded) {
      b.grounded = false;
      return;
    }
    if (!b.grounded) {
      b.y = this.resolveGround(b.spec.x, b.spec.z, b.spec.hintY);
      b.mesh.position.y = b.y + 0.03;
      b.grounded = true;
    }
  }

  private writeStarMatrix(index: number, s: StarState): void {
    if (s.collected) {
      this.scratchPos.set(s.spec.x, s.y, s.spec.z);
      this.scratchQuat.identity();
      this.scratchScale.set(0, 0, 0);
    } else {
      const scale = s.spec.aerial ? 1.18 : 1.0;
      this.scratchPos.set(s.spec.x, s.y + s.floatOffset, s.spec.z);
      this.scratchEuler.set(0, index * 0.7, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(scale, scale, scale);
    }
    this.scratchMat.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
    this.starsMesh.setMatrixAt(index, this.scratchMat);
  }

  private emitSparks(x: number, y: number, z: number, count: number, hexA: number, hexB: number): void {
    for (let k = 0; k < count; k++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL;
      const p = this.sparks[idx];
      if (!p.active) {
        p.active = true;
        this.activeSparks++;
      }
      const angle = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = 2.4 + Math.random() * 3.4;
      p.age = 0;
      p.life = 0.45 + Math.random() * 0.3;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * speed;
      p.vy = 2.8 + Math.random() * 3.6;
      p.vz = Math.sin(angle) * speed;
      p.spin = (Math.random() - 0.5) * 14;

      this.scratchColor.setHex((k & 1) === 0 ? hexA : hexB);
      this.sparksMesh.setColorAt(idx, this.scratchColor);
    }
    this.sparksMesh.visible = true;
    if (this.sparksMesh.instanceColor) this.sparksMesh.instanceColor.needsUpdate = true;
  }

  private updateSparks(dt: number): void {
    let alive = 0;
    for (let i = 0; i < SPARK_POOL; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.scratchPos.set(0, 0, 0);
        this.scratchQuat.identity();
        this.scratchScale.set(0, 0, 0);
        this.scratchMat.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.sparksMesh.setMatrixAt(i, this.scratchMat);
        continue;
      }

      alive++;
      p.vy -= SPARK_GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      const scale = Math.max(0.01, (1 - t) * 1.25);
      this.scratchPos.set(p.x, p.y, p.z);
      this.scratchEuler.set(p.age * p.spin, p.age * p.spin * 1.3, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(scale, scale, scale);
      this.scratchMat.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.sparksMesh.setMatrixAt(i, this.scratchMat);
    }

    this.activeSparks = alive;
    this.sparksMesh.instanceMatrix.needsUpdate = true;
    if (alive === 0) {
      this.sparksMesh.visible = false;
    }
  }

  private loadCollected(): Set<string> {
    const out = new Set<string>();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return out;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && VALID_STAR_IDS.has(item)) {
            out.add(item);
          }
        }
      }
    } catch {
      // Ignore storage access or malformed JSON errors.
    }
    return out;
  }

  private saveCollected(): void {
    try {
      const ids: string[] = [];
      for (const s of this.stars) {
        if (s.collected) ids.push(s.spec.id);
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }
}
