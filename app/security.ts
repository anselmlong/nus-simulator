import './security.css';
import * as THREE from 'three';
import { mergeParts, type PartSpec } from './cats.ts';
import * as M from './materials.ts';
import { Walk } from './walk.ts';

export interface SecurityDeps {
  scene: THREE.Scene;
  walk: Walk;
  phone: boolean;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  getWanted: () => number;
  canChase: () => boolean;
  isIndoor: () => boolean;
  getForm: () => string;
  getWeapon: () => string;
  getAreaName: () => string;
  onBusted: (reason: string, fine: number) => void;
  onBustedChange?: (busted: boolean) => void;
  onSirenSfx: () => void;
  onBustedSfx: () => void;
  onBark: (speaker: string, text: string, radio?: boolean) => void;
  wake: () => void;
}

type RGB = [number, number, number];
type UnitState = 'inactive' | 'active' | 'despawning';

const MAX_GUARDS = 5;
const MAX_BUGGIES = 2;
const SPAWN_MIN_DIST = 22;
const SPAWN_MAX_DIST = 44;
const RECYCLE_DIST = 95;
const RECYCLE_DIST_SQ = RECYCLE_DIST * RECYCLE_DIST;
const GUARD_ARREST_DIST = 2.15;
const GUARD_ARREST_DY = 2.4;
const BUGGY_ARREST_DIST = 2.95;
const BUGGY_ARREST_DY = 2.6;
const GUARD_RADIUS = 0.45;
const BUGGY_RADIUS = 0.85;
const BUGGY_WHEEL_RADIUS = 0.24;
const ARREST_FILL_RATE = 0.72;
const ARREST_DECAY_RATE = 1.2;
const BUSTED_AUTO_DISMISS = 3.2;
const DESPAWN_SPEED = 2.9;
const GRAVITY = 19.5;
const BARK_RANGE = 18;
const BARK_COOLDOWN_MIN = 8.2;
const BARK_COOLDOWN_MAX = 12.5;
const SIREN_RANGE = 55;

const TARGET_GUARDS: readonly number[] = [0, 1, 2, 3, 4, 5];
const TARGET_BUGGIES: readonly number[] = [0, 0, 0, 1, 2, 2];

const BUSTED_HEADLINES: readonly string[] = [
  'DETENTION AT YIH',
  'SENT TO DEAN’S OFFICE',
  'STUDENT ID CONFISCATED',
];

const SECURITY_BARKS: readonly string[] = [
  'Hold it right there!',
  'Campus Security—stop moving!',
  'Freeze! Drop the weapon!',
  'You’re coming back to YIH with us!',
  'Stop running! We have you on CCTV!',
  'Step away from the plaza—now!',
  'Hands up! Security has the ridge covered!',
];

const rgb = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeCharMesh(geo: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(geo, M.character);
  m.frustumCulled = false;
  return m;
}

interface SharedGeos {
  guardTorso: THREE.BufferGeometry;
  guardHead: THREE.BufferGeometry;
  guardArmL: THREE.BufferGeometry;
  guardArmR: THREE.BufferGeometry;
  guardLeg: THREE.BufferGeometry;
  buggyChassis: THREE.BufferGeometry;
  buggyWheel: THREE.BufferGeometry;
  lightBox: THREE.BufferGeometry;
  shadowPlane: THREE.PlaneGeometry;
}

interface GuardUnit {
  state: UnitState;
  scale: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  stridePhase: number;
  steerAngle: number;
  steerTimer: number;
  steerSign: -1 | 1;
  stuckTime: number;
  stunTimer: number;
  tumblePitch: number;
  tumbleRoll: number;
  tumblePitchVel: number;
  tumbleRollVel: number;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shadow: THREE.Mesh;
  shadowAlpha: { value: number };
}

interface BuggyUnit {
  state: UnitState;
  scale: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  speed: number;
  wheelSpin: number;
  steerAngle: number;
  steerTimer: number;
  steerSign: -1 | 1;
  stuckTime: number;
  stunTimer: number;
  spinVel: number;
  sirenTimer: number;
  flashPhase: number;
  flashState: -1 | 0 | 1;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Mesh[];
  lightLMat: THREE.MeshBasicMaterial;
  lightRMat: THREE.MeshBasicMaterial;
  shadow: THREE.Mesh;
  shadowAlpha: { value: number };
}

function buildSharedGeos(): SharedGeos {
  const navy = rgb(0x1b2d4f);
  const navyDark = rgb(0x14223d);
  const trousers = rgb(0x172033);
  const vest = rgb(0xd9f926);
  const reflect = rgb(0xe4eaf2);
  const skin = rgb(0xd6a17c);
  const skinShade = rgb(0xbe8965);
  const hair = rgb(0x1d1a20);
  const eye = rgb(0x141318);
  const capVisor = rgb(0x101622);
  const gold = rgb(0xf5c028);
  const belt = rgb(0x151820);
  const buckle = rgb(0xcbd5e1);
  const boot = rgb(0x16181e);
  const baton = rgb(0x1b1f29);
  const batonTip = rgb(0xea580c);

  // Foot Guard torso (pelvis at local y = 0, shoulders at ~0.48)
  const guardTorso = mergeParts([
    // Trousers pelvis
    { geo: new THREE.CylinderGeometry(0.15, 0.162, 0.14, 10), col: trousers, ao: 0.88, pos: [0, 0.015, 0], scale: [1.08, 1, 0.78] },
    { geo: new THREE.SphereGeometry(0.142, 10, 6), col: trousers, ao: 0.84, pos: [0, -0.025, 0], scale: [1.14, 0.65, 0.82] },
    // Utility belt + buckle + hip radio pouch
    { geo: new THREE.CylinderGeometry(0.158, 0.158, 0.052, 12), col: belt, ao: 0.86, pos: [0, 0.075, 0], scale: [1.12, 1, 0.78] },
    { geo: new THREE.BoxGeometry(0.055, 0.044, 0.022), col: buckle, ao: 0.96, pos: [0, 0.075, -0.122] },
    { geo: new THREE.BoxGeometry(0.055, 0.088, 0.05), col: belt, ao: 0.88, pos: [-0.165, 0.072, 0.02] },
    // Crisp dark-navy uniform shirt underneath
    { geo: new THREE.CylinderGeometry(0.178, 0.148, 0.45, 12), col: navy, ao: 0.94, pos: [0, 0.3, 0], scale: [1.15, 1, 0.68] },
    { geo: new THREE.CapsuleGeometry(0.082, 0.27, 4, 8), col: navy, ao: 0.95, pos: [0, 0.485, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.86] },
    // Bright hi-vis neon-yellow reflective safety vest torso band + shoulder straps
    { geo: new THREE.CylinderGeometry(0.184, 0.162, 0.31, 12), col: vest, ao: 0.98, pos: [0, 0.265, 0], scale: [1.17, 1, 0.72] },
    { geo: new THREE.BoxGeometry(0.068, 0.16, 0.23), col: vest, ao: 0.98, pos: [-0.105, 0.46, 0] },
    { geo: new THREE.BoxGeometry(0.068, 0.16, 0.23), col: vest, ao: 0.98, pos: [0.105, 0.46, 0] },
    // Crisp silver reflective vest horizontal bands
    { geo: new THREE.CylinderGeometry(0.188, 0.182, 0.042, 12), col: reflect, ao: 1.0, pos: [0, 0.2, 0], scale: [1.18, 1, 0.74] },
    { geo: new THREE.CylinderGeometry(0.19, 0.186, 0.042, 12), col: reflect, ao: 1.0, pos: [0, 0.33, 0], scale: [1.18, 1, 0.74] },
    // Collar + neck
    { geo: new THREE.CylinderGeometry(0.072, 0.084, 0.036, 10), col: navyDark, ao: 0.92, pos: [0, 0.545, 0] },
    { geo: new THREE.CylinderGeometry(0.052, 0.06, 0.09, 8), col: skinShade, ao: 0.86, pos: [0, 0.58, -0.005] },
  ]);

  // Foot Guard head + peaked security cap with gold badge
  const guardHead = mergeParts([
    { geo: new THREE.SphereGeometry(0.112, 12, 10), col: skin, ao: 0.96, pos: [0, 0.115, 0], scale: [0.92, 1.07, 0.97] },
    { geo: new THREE.SphereGeometry(0.022, 6, 5), col: skinShade, ao: 0.88, pos: [-0.102, 0.112, 0.008], scale: [0.55, 1.15, 0.8] },
    { geo: new THREE.SphereGeometry(0.022, 6, 5), col: skinShade, ao: 0.88, pos: [0.102, 0.112, 0.008], scale: [0.55, 1.15, 0.8] },
    { geo: new THREE.SphereGeometry(0.013, 6, 5), col: eye, ao: 0.92, pos: [-0.036, 0.125, -0.101], scale: [0.9, 1.1, 0.6] },
    { geo: new THREE.SphereGeometry(0.013, 6, 5), col: eye, ao: 0.92, pos: [0.036, 0.125, -0.101], scale: [0.9, 1.1, 0.6] },
    // Short cropped hair under cap
    { geo: new THREE.BoxGeometry(0.168, 0.078, 0.064), col: hair, ao: 0.88, pos: [0, 0.115, 0.074] },
    // Peaked security cap: band, flared crown, glossy dark brim, gold badge
    { geo: new THREE.CylinderGeometry(0.116, 0.114, 0.055, 12), col: navyDark, ao: 0.94, pos: [0, 0.195, 0.006] },
    { geo: new THREE.CylinderGeometry(0.132, 0.114, 0.058, 12), col: navy, ao: 0.96, pos: [0, 0.242, 0.012], scale: [1.02, 1, 1.08] },
    { geo: new THREE.BoxGeometry(0.165, 0.016, 0.125), col: capVisor, ao: 0.88, pos: [0, 0.174, -0.13], rot: [0.14, 0, 0] },
    { geo: new THREE.BoxGeometry(0.036, 0.036, 0.016), col: gold, ao: 1.0, pos: [0, 0.228, -0.112] },
  ]);

  const baseArmParts = (): PartSpec[] => [
    { geo: new THREE.SphereGeometry(0.058, 8, 6), col: navy, ao: 0.94, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.056, 0.048, 0.165, 8), col: navy, ao: 0.92, pos: [0, -0.082, 0] },
    { geo: new THREE.CylinderGeometry(0.042, 0.036, 0.22, 8), col: skin, ao: 0.92, pos: [0, -0.27, 0] },
    { geo: new THREE.CylinderGeometry(0.036, 0.032, 0.12, 8), col: skin, ao: 0.92, pos: [0, -0.43, 0] },
    { geo: new THREE.SphereGeometry(0.037, 7, 6), col: skinShade, ao: 0.9, pos: [0, -0.5, -0.006], scale: [0.85, 1.12, 0.76] },
  ];

  const guardArmL = mergeParts(baseArmParts());

  // Right arm holding dark baton / security walkie extending forward (-Z)
  const guardArmR = mergeParts([
    ...baseArmParts(),
    { geo: new THREE.CylinderGeometry(0.016, 0.018, 0.36, 8), col: baton, ao: 0.9, pos: [0, -0.505, -0.14], rot: [Math.PI / 2 - 0.18, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.018, 0.018, 0.038, 8), col: batonTip, ao: 0.98, pos: [0, -0.472, -0.31], rot: [Math.PI / 2 - 0.18, 0, 0] },
  ]);

  // Foot Guard leg: pivot at y = 0.86, boot sole touches exact y = -0.86 -> world y = 0.00
  const guardLeg = mergeParts([
    { geo: new THREE.SphereGeometry(0.074, 8, 6), col: trousers, ao: 0.86, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.076, 0.058, 0.42, 9), col: trousers, ao: 0.9, pos: [0, -0.21, 0] },
    { geo: new THREE.CylinderGeometry(0.058, 0.048, 0.35, 9), col: trousers, ao: 0.9, pos: [0, -0.59, 0] },
    { geo: new THREE.BoxGeometry(0.094, 0.082, 0.23), col: boot, ao: 0.86, pos: [0, -0.819, -0.046] },
  ]);

  // Security Patrol Buggy (~2.4 m long, 1.35 m wide, 1.85 m tall, facing -Z)
  const white = rgb(0xf4f6f9);
  const whiteRoof = rgb(0xfafcff);
  const buggyNavy = rgb(0x18305a);
  const stripeYellow = rgb(0xfacc15);
  const darkMetal = rgb(0x1e2430);
  const seatCol = rgb(0x282f3c);
  const headlight = rgb(0xfffbeb);
  const taillight = rgb(0xdc2626);
  const glass = rgb(0xb8d7ef);
  const tire = rgb(0x1a1d24);
  const hub = rgb(0x94a3b8);

  const buggyChassis = mergeParts([
    // Main lower navy underbody + bumpers (length 2.4 m: z = -1.20 to +1.20, width 1.34 m)
    { geo: new THREE.BoxGeometry(1.3, 0.16, 2.34), col: darkMetal, ao: 0.84, pos: [0, 0.34, 0] },
    { geo: new THREE.BoxGeometry(1.34, 0.13, 0.12), col: darkMetal, ao: 0.86, pos: [0, 0.38, -1.16] },
    { geo: new THREE.BoxGeometry(1.34, 0.13, 0.12), col: darkMetal, ao: 0.86, pos: [0, 0.38, 1.16] },
    // Front white cowl/hood + side lower navy body + rear deck
    { geo: new THREE.BoxGeometry(1.32, 0.44, 0.72), col: white, ao: 0.96, pos: [0, 0.62, -0.78] },
    { geo: new THREE.BoxGeometry(1.34, 0.24, 0.74), col: buggyNavy, ao: 0.92, pos: [0, 0.5, -0.78] },
    // Rear body box behind seat
    { geo: new THREE.BoxGeometry(1.32, 0.5, 0.84), col: white, ao: 0.95, pos: [0, 0.65, 0.74] },
    { geo: new THREE.BoxGeometry(1.34, 0.26, 0.86), col: buggyNavy, ao: 0.92, pos: [0, 0.52, 0.74] },
    // Side sill skirts connecting front & rear
    { geo: new THREE.BoxGeometry(0.08, 0.24, 0.86), col: buggyNavy, ao: 0.9, pos: [-0.63, 0.49, -0.02] },
    { geo: new THREE.BoxGeometry(0.08, 0.24, 0.86), col: buggyNavy, ao: 0.9, pos: [0.63, 0.49, -0.02] },
    // Bold yellow "SEC" safety stripe along both sides & front nose
    { geo: new THREE.BoxGeometry(1.365, 0.085, 2.16), col: stripeYellow, ao: 0.99, pos: [0, 0.61, -0.02] },
    { geo: new THREE.BoxGeometry(0.54, 0.12, 0.025), col: buggyNavy, ao: 0.94, pos: [0, 0.72, -1.148] },
    { geo: new THREE.BoxGeometry(0.36, 0.05, 0.03), col: stripeYellow, ao: 0.99, pos: [0, 0.72, -1.155] },
    // Headlights & tail lights
    { geo: new THREE.BoxGeometry(0.18, 0.1, 0.04), col: headlight, ao: 1.0, pos: [-0.46, 0.7, -1.145] },
    { geo: new THREE.BoxGeometry(0.18, 0.1, 0.04), col: headlight, ao: 1.0, pos: [0.46, 0.7, -1.145] },
    { geo: new THREE.BoxGeometry(0.18, 0.1, 0.04), col: taillight, ao: 0.98, pos: [-0.48, 0.72, 1.165] },
    { geo: new THREE.BoxGeometry(0.18, 0.1, 0.04), col: taillight, ao: 0.98, pos: [0.48, 0.72, 1.165] },
    // Bench seat, backrest, dashboard & steering wheel
    { geo: new THREE.BoxGeometry(1.14, 0.14, 0.5), col: seatCol, ao: 0.88, pos: [0, 0.76, 0.24] },
    { geo: new THREE.BoxGeometry(1.14, 0.42, 0.12), col: seatCol, ao: 0.9, pos: [0, 1.02, 0.46], rot: [-0.14, 0, 0] },
    { geo: new THREE.BoxGeometry(1.18, 0.18, 0.22), col: darkMetal, ao: 0.88, pos: [0, 0.86, -0.46] },
    { geo: new THREE.CylinderGeometry(0.024, 0.028, 0.44, 8), col: darkMetal, ao: 0.88, pos: [0.28, 0.92, -0.3], rot: [0.58, 0, 0] },
    { geo: new THREE.TorusGeometry(0.13, 0.02, 6, 14), col: darkMetal, ao: 0.9, pos: [0.28, 1.1, -0.18], rot: [0.98, 0, 0] },
    // Seated Campus Security driver (right-hand drive Singapore!)
    { geo: new THREE.CylinderGeometry(0.15, 0.135, 0.42, 10), col: navy, ao: 0.94, pos: [0.28, 1.08, 0.24], scale: [1.1, 1, 0.75] },
    { geo: new THREE.CylinderGeometry(0.156, 0.142, 0.26, 10), col: vest, ao: 0.98, pos: [0.28, 1.05, 0.24], scale: [1.12, 1, 0.78] },
    { geo: new THREE.CylinderGeometry(0.16, 0.156, 0.04, 10), col: reflect, ao: 1.0, pos: [0.28, 1.06, 0.24], scale: [1.13, 1, 0.8] },
    { geo: new THREE.SphereGeometry(0.105, 10, 8), col: skin, ao: 0.95, pos: [0.28, 1.4, 0.22] },
    { geo: new THREE.CylinderGeometry(0.118, 0.108, 0.075, 10), col: navyDark, ao: 0.95, pos: [0.28, 1.49, 0.22] },
    { geo: new THREE.BoxGeometry(0.15, 0.014, 0.11), col: capVisor, ao: 0.88, pos: [0.28, 1.455, 0.1], rot: [0.14, 0, 0] },
    { geo: new THREE.BoxGeometry(0.032, 0.03, 0.014), col: gold, ao: 1.0, pos: [0.28, 1.5, 0.115] },
    // Driver arms reaching toward steering wheel
    { geo: new THREE.CylinderGeometry(0.04, 0.035, 0.42, 8), col: navy, ao: 0.92, pos: [0.14, 1.13, 0.03], rot: [1.45, -0.22, 0] },
    { geo: new THREE.CylinderGeometry(0.04, 0.035, 0.42, 8), col: navy, ao: 0.92, pos: [0.42, 1.13, 0.03], rot: [1.45, 0.22, 0] },
    // 4 thin roof support posts
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.96, 6), col: darkMetal, ao: 0.88, pos: [-0.58, 1.32, -0.46], rot: [-0.14, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.96, 6), col: darkMetal, ao: 0.88, pos: [0.58, 1.32, -0.46], rot: [-0.14, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.94, 6), col: darkMetal, ao: 0.88, pos: [-0.58, 1.34, 0.86] },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.94, 6), col: darkMetal, ao: 0.88, pos: [0.58, 1.34, 0.86] },
    // Windshield frame & lower tinted glass strip
    { geo: new THREE.BoxGeometry(1.16, 0.04, 0.04), col: darkMetal, ao: 0.88, pos: [0, 1.72, -0.52] },
    { geo: new THREE.BoxGeometry(1.16, 0.04, 0.04), col: darkMetal, ao: 0.88, pos: [0, 0.96, -0.42] },
    { geo: new THREE.BoxGeometry(1.1, 0.34, 0.018), col: glass, ao: 0.97, pos: [0, 1.14, -0.44], rot: [-0.14, 0, 0] },
    // Overhanging white roof canopy (top ~1.84 m)
    { geo: new THREE.BoxGeometry(1.34, 0.075, 1.72), col: whiteRoof, ao: 0.99, pos: [0, 1.81, 0.16] },
    { geo: new THREE.BoxGeometry(1.36, 0.032, 1.74), col: buggyNavy, ao: 0.94, pos: [0, 1.775, 0.16] },
    // Roof lightbar mounting base
    { geo: new THREE.BoxGeometry(0.66, 0.04, 0.17), col: darkMetal, ao: 0.9, pos: [0, 1.865, -0.05] },
  ]);

  // Buggy wheel (radius 0.24 m, aligned on X axis so rotation.x spins forward)
  const buggyWheel = mergeParts([
    { geo: new THREE.CylinderGeometry(BUGGY_WHEEL_RADIUS, BUGGY_WHEEL_RADIUS, 0.16, 14), col: tire, ao: 0.86, rot: [0, 0, Math.PI / 2] },
    { geo: new THREE.CylinderGeometry(0.125, 0.125, 0.17, 10), col: hub, ao: 0.96, rot: [0, 0, Math.PI / 2] },
  ]);

  const lightBox = new THREE.BoxGeometry(0.24, 0.09, 0.14);

  const shadowPlane = new THREE.PlaneGeometry(1, 1);
  shadowPlane.rotateX(-Math.PI / 2);

  return {
    guardTorso,
    guardHead,
    guardArmL,
    guardArmR,
    guardLeg,
    buggyChassis,
    buggyWheel,
    lightBox,
    shadowPlane,
  };
}

export class CampusSecurity {
  private readonly deps: SecurityDeps;
  private readonly root = new THREE.Group();
  private geos: SharedGeos | null = null;
  private readonly guards: GuardUnit[] = [];
  private readonly buggies: BuggyUnit[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private posCache: { x: number; z: number; buggy: boolean }[] = [];

  private readonly arrestBar: HTMLDivElement;
  private readonly arrestFill: HTMLDivElement;
  private readonly bustedOverlay: HTMLDivElement;
  private readonly bustedTitle: HTMLHeadingElement;
  private readonly bustedReason: HTMLParagraphElement;
  private readonly bustedFine: HTMLSpanElement;
  private readonly bustedBtn: HTMLButtonElement;

  private arrestProgress = 0;
  private _busted = false;
  private _hidden = false;
  private disposed = false;

  private bustedTimer = 0;
  private headlineIndex = 0;
  private barkIndex = 0;
  private barkCooldown = 2.5;
  private globalSirenCooldown = 0;
  private spawnCooldown = 0;
  private pendingBusted: { reason: string; fine: number } | null = null;

  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private hasLastPlayer = false;
  private playerDirX = 0;
  private playerDirZ = -1;

  private readonly handleBustedBtnClick = (): void => {
    this.dismissBusted();
  };

  constructor(deps: SecurityDeps) {
    this.deps = deps;
    this.root.name = 'CampusSecurity';
    this.deps.scene.add(this.root);

    // Build compact arrest meter pill
    this.arrestBar = document.createElement('div');
    this.arrestBar.id = 'arrest-bar';
    this.arrestBar.setAttribute('data-ui', '');
    this.arrestBar.setAttribute('role', 'status');
    this.arrestBar.setAttribute('aria-live', 'polite');
    if (deps.phone) this.arrestBar.classList.add('is-phone');
    this.arrestBar.hidden = true;

    const arrestLabel = document.createElement('div');
    arrestLabel.className = 'arrest-label';
    arrestLabel.textContent = 'Security closing in...';

    const arrestTrack = document.createElement('div');
    arrestTrack.className = 'arrest-track';

    this.arrestFill = document.createElement('div');
    this.arrestFill.className = 'arrest-fill';
    arrestTrack.appendChild(this.arrestFill);

    this.arrestBar.appendChild(arrestLabel);
    this.arrestBar.appendChild(arrestTrack);
    document.body.appendChild(this.arrestBar);

    // Build Detention at YIH modal card
    this.bustedOverlay = document.createElement('div');
    this.bustedOverlay.id = 'busted-overlay';
    this.bustedOverlay.setAttribute('data-ui', '');
    this.bustedOverlay.setAttribute('role', 'dialog');
    this.bustedOverlay.setAttribute('aria-modal', 'true');
    this.bustedOverlay.hidden = true;

    const card = document.createElement('div');
    card.className = 'busted-card';

    this.bustedTitle = document.createElement('h2');
    this.bustedTitle.className = 'busted-title';
    this.bustedTitle.textContent = BUSTED_HEADLINES[0];

    this.bustedReason = document.createElement('p');
    this.bustedReason.className = 'busted-reason';

    const meta = document.createElement('p');
    meta.className = 'busted-meta';

    this.bustedFine = document.createElement('span');
    this.bustedFine.className = 'busted-fine';

    const cleared = document.createElement('span');
    cleared.className = 'busted-cleared';
    cleared.textContent = 'Stars cleared';

    meta.appendChild(this.bustedFine);
    meta.appendChild(cleared);

    this.bustedBtn = document.createElement('button');
    this.bustedBtn.type = 'button';
    this.bustedBtn.className = 'busted-btn primary';
    this.bustedBtn.textContent = 'Walk out of YIH';
    this.bustedBtn.addEventListener('click', this.handleBustedBtnClick);

    card.appendChild(this.bustedTitle);
    card.appendChild(this.bustedReason);
    card.appendChild(meta);
    card.appendChild(this.bustedBtn);
    this.bustedOverlay.appendChild(card);
    document.body.appendChild(this.bustedOverlay);
  }

  get active(): boolean {
    if (this._busted || this.arrestProgress > 0.02) return true;
    for (const g of this.guards) {
      if (g.state !== 'inactive') return true;
    }
    for (const b of this.buggies) {
      if (b.state !== 'inactive') return true;
    }
    return false;
  }

  get busted(): boolean {
    return this._busted;
  }

  getPositions(): readonly { x: number; z: number; buggy: boolean }[] {
    const cache = this.posCache;
    let count = 0;
    for (let i = 0; i < this.guards.length; i++) {
      const g = this.guards[i];
      if (g.state !== 'active') continue;
      const existing = cache[count];
      if (existing) {
        existing.x = g.x;
        existing.z = g.z;
        existing.buggy = false;
      } else {
        cache[count] = { x: g.x, z: g.z, buggy: false };
      }
      count++;
    }
    for (let i = 0; i < this.buggies.length; i++) {
      const b = this.buggies[i];
      if (b.state !== 'active') continue;
      const existing = cache[count];
      if (existing) {
        existing.x = b.x;
        existing.z = b.z;
        existing.buggy = true;
      } else {
        cache[count] = { x: b.x, z: b.z, buggy: true };
      }
      count++;
    }
    cache.length = count;
    return cache;
  }

  blast(x: number, y: number, z: number, radius: number, power: number): { hitCount: number } {
    if (this.disposed || radius <= 0) return { hitCount: 0 };
    let hitCount = 0;

    for (const g of this.guards) {
      if (g.state !== 'active') continue;
      const dx = g.x - x;
      const dy = g.y + 0.9 - y;
      const dz = g.z - z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > radius) continue;

      hitCount++;
      const falloff = 1 - (dist / radius) * 0.55;
      const horiz = Math.hypot(dx, dz);
      let dirX: number;
      let dirZ: number;
      if (horiz > 0.05) {
        dirX = dx / horiz;
        dirZ = dz / horiz;
      } else {
        const a = Math.random() * Math.PI * 2;
        dirX = Math.cos(a);
        dirZ = Math.sin(a);
      }

      const hSpeed = clamp(power * falloff * 1.15, 4.5, 18);
      g.vx = dirX * hSpeed;
      g.vz = dirZ * hSpeed;
      g.vy = clamp(4.2 + power * falloff * 0.55, 4.5, 11.5);
      g.stunTimer = Math.max(g.stunTimer, 2.4);
      g.tumblePitchVel = (Math.random() < 0.5 ? -1 : 1) * (7.5 + Math.random() * 4.5);
      g.tumbleRollVel = (Math.random() < 0.5 ? -1 : 1) * (5.5 + Math.random() * 4.0);
    }

    for (const b of this.buggies) {
      if (b.state !== 'active') continue;
      const dx = b.x - x;
      const dy = b.y + 0.95 - y;
      const dz = b.z - z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > radius + 0.6) continue;

      hitCount++;
      const falloff = 1 - Math.min(1, dist / (radius + 0.6)) * 0.55;
      const horiz = Math.hypot(dx, dz);
      let dirX: number;
      let dirZ: number;
      if (horiz > 0.05) {
        dirX = dx / horiz;
        dirZ = dz / horiz;
      } else {
        const a = Math.random() * Math.PI * 2;
        dirX = Math.cos(a);
        dirZ = Math.sin(a);
      }

      const hSpeed = clamp(power * falloff * 0.72, 3.2, 12.5);
      b.vx = dirX * hSpeed;
      b.vz = dirZ * hSpeed;
      b.speed = 0;
      b.stunTimer = Math.max(b.stunTimer, 2.0);
      b.spinVel = (Math.random() < 0.5 ? -1 : 1) * (5.5 + Math.random() * 3.5);
    }

    if (hitCount > 0) this.deps.wake();
    return { hitCount };
  }

  reset(): void {
    for (const g of this.guards) {
      g.state = 'inactive';
      g.scale = 0;
      g.stunTimer = 0;
      g.vx = 0;
      g.vy = 0;
      g.vz = 0;
      g.tumblePitch = 0;
      g.tumbleRoll = 0;
      g.root.visible = false;
    }
    for (const b of this.buggies) {
      b.state = 'inactive';
      b.scale = 0;
      b.stunTimer = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.speed = 0;
      b.spinVel = 0;
      b.root.visible = false;
    }

    this.arrestProgress = 0;
    this._busted = false;
    this.bustedTimer = 0;
    this.pendingBusted = null;
    this.spawnCooldown = 0;
    this.barkCooldown = 2.0;
    this.globalSirenCooldown = 0;

    this.arrestBar.hidden = true;
    this.arrestFill.style.transform = 'scaleX(0)';
    this.bustedOverlay.hidden = true;
  }

  setHidden(hidden: boolean): void {
    this._hidden = hidden;
    this.root.visible = !hidden;
    if (hidden) {
      this.arrestBar.hidden = true;
      this.bustedOverlay.hidden = true;
    } else {
      if (this._busted) this.bustedOverlay.hidden = false;
      else if (this.arrestProgress > 0.02) this.arrestBar.hidden = false;
    }
  }

  update(dt: number): void {
    if (this.disposed) return;
    const safeDt = clamp(dt, 0, 0.1);
    if (safeDt <= 0) return;

    // Handle active Detention modal countdown
    if (this._busted) {
      this.bustedTimer -= safeDt;
      this.deps.wake();
      if (this.bustedTimer <= 0) {
        this.dismissBusted();
      }
      return;
    }

    const wanted = clamp(Math.round(this.deps.getWanted()), 0, 5);
    const canChase = this.deps.canChase();
    const playerPos = this.deps.getPlayerPos();
    const playerFeet = this.deps.getPlayerFeet();

    // Track player travel direction for ahead-of-player recycling
    if (this.hasLastPlayer) {
      const mdx = playerPos.x - this.lastPlayerX;
      const mdz = playerPos.z - this.lastPlayerZ;
      const mlen = Math.hypot(mdx, mdz);
      if (mlen > 0.04) {
        this.playerDirX = this.playerDirX * 0.7 + (mdx / mlen) * 0.3;
        this.playerDirZ = this.playerDirZ * 0.7 + (mdz / mlen) * 0.3;
        const plen = Math.hypot(this.playerDirX, this.playerDirZ) || 1;
        this.playerDirX /= plen;
        this.playerDirZ /= plen;
      }
    }
    this.lastPlayerX = playerPos.x;
    this.lastPlayerZ = playerPos.z;
    this.hasLastPlayer = true;

    this.spawnCooldown = Math.max(0, this.spawnCooldown - safeDt);
    this.barkCooldown = Math.max(0, this.barkCooldown - safeDt);
    this.globalSirenCooldown = Math.max(0, this.globalSirenCooldown - safeDt);

    // Reconcile unit counts with wanted level
    const targetGuards = wanted > 0 ? TARGET_GUARDS[wanted] : 0;
    const targetBuggies = wanted > 0 ? TARGET_BUGGIES[wanted] : 0;

    this.reconcilePool(targetGuards, targetBuggies, playerPos, playerFeet, canChase);

    if (wanted <= 0) {
      this.arrestProgress = 0;
      this.arrestBar.hidden = true;
      this.arrestFill.style.transform = 'scaleX(0)';
    }

    let grabbing = false;
    let anyLive = false;

    // Update foot guards
    for (let i = 0; i < this.guards.length; i++) {
      const g = this.guards[i];
      if (g.state === 'inactive') continue;
      anyLive = true;

      if (g.state === 'despawning') {
        g.scale = Math.max(0, g.scale - DESPAWN_SPEED * safeDt);
        g.root.scale.setScalar(Math.max(0.001, g.scale));
        g.shadowAlpha.value = 0.42 * g.scale;
        if (g.scale <= 0.01) {
          g.state = 'inactive';
          g.root.visible = false;
        }
        continue;
      }

      if (g.scale < 1) {
        g.scale = Math.min(1, g.scale + 4.2 * safeDt);
        g.root.scale.setScalar(g.scale);
      }

      this.updateGuard(g, i, safeDt, playerPos, playerFeet, wanted, canChase);

      if (canChase && wanted > 0 && g.stunTimer <= 0) {
        const dist = Math.hypot(g.x - playerPos.x, g.z - playerPos.z);
        if (dist <= GUARD_ARREST_DIST && Math.abs(g.y - playerFeet) < GUARD_ARREST_DY) {
          grabbing = true;
        }
      }
    }

    // Update patrol buggies
    for (let i = 0; i < this.buggies.length; i++) {
      const b = this.buggies[i];
      if (b.state === 'inactive') continue;
      anyLive = true;

      if (b.state === 'despawning') {
        b.scale = Math.max(0, b.scale - DESPAWN_SPEED * safeDt);
        b.root.scale.setScalar(Math.max(0.001, b.scale));
        b.shadowAlpha.value = 0.46 * b.scale;
        if (b.scale <= 0.01) {
          b.state = 'inactive';
          b.root.visible = false;
        }
        continue;
      }

      if (b.scale < 1) {
        b.scale = Math.min(1, b.scale + 3.6 * safeDt);
        b.root.scale.setScalar(b.scale);
      }

      this.updateBuggy(b, safeDt, playerPos, playerFeet, wanted, canChase);

      if (canChase && wanted > 0 && b.stunTimer <= 0) {
        const dist = Math.hypot(b.x - playerPos.x, b.z - playerPos.z);
        if (dist <= BUGGY_ARREST_DIST && Math.abs(b.y - playerFeet) < BUGGY_ARREST_DY) {
          grabbing = true;
        }
      }
    }

    // Arrest meter update
    if (wanted > 0 && canChase && grabbing) {
      this.arrestProgress = Math.min(1, this.arrestProgress + ARREST_FILL_RATE * safeDt);
    } else if (this.arrestProgress > 0) {
      this.arrestProgress = Math.max(0, this.arrestProgress - ARREST_DECAY_RATE * safeDt);
    }

    if (this.arrestProgress >= 1) {
      this.triggerBusted(wanted);
      return;
    }

    const showBar = !this._hidden && !this._busted && this.arrestProgress > 0.02;
    this.arrestBar.hidden = !showBar;
    if (showBar) {
      this.arrestFill.style.transform = `scaleX(${this.arrestProgress.toFixed(3)})`;
    }

    if (anyLive || this.arrestProgress > 0) {
      this.deps.wake();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.deps.scene.remove(this.root);

    if (this.geos) {
      this.geos.guardTorso.dispose();
      this.geos.guardHead.dispose();
      this.geos.guardArmL.dispose();
      this.geos.guardArmR.dispose();
      this.geos.guardLeg.dispose();
      this.geos.buggyChassis.dispose();
      this.geos.buggyWheel.dispose();
      this.geos.lightBox.dispose();
      this.geos.shadowPlane.dispose();
      this.geos = null;
    }

    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;
    this.guards.length = 0;
    this.buggies.length = 0;

    this.bustedBtn.removeEventListener('click', this.handleBustedBtnClick);
    this.arrestBar.remove();
    this.bustedOverlay.remove();
  }

  // ---------------------------------------------------------------------------
  // Pool management & spawning
  // ---------------------------------------------------------------------------

  private ensurePool(): void {
    if (this.geos) return;
    const geos = buildSharedGeos();
    this.geos = geos;

    for (let i = 0; i < MAX_GUARDS; i++) {
      this.guards.push(this.createGuardUnit(geos));
    }
    for (let i = 0; i < MAX_BUGGIES; i++) {
      this.buggies.push(this.createBuggyUnit(geos));
    }
  }

  private createGuardUnit(geos: SharedGeos): GuardUnit {
    const root = new THREE.Group();
    root.visible = false;

    const shadowAlpha = { value: 0.42 };
    const shadowMat = M.blobShadow(shadowAlpha);
    this.ownedMaterials.push(shadowMat);
    const shadow = new THREE.Mesh(geos.shadowPlane, shadowMat);
    shadow.position.y = 0.03;
    shadow.scale.set(0.95, 1, 0.95);
    shadow.frustumCulled = false;
    root.add(shadow);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const torso = new THREE.Group();
    torso.position.set(0, 0.86, 0);
    torso.add(makeCharMesh(geos.guardTorso));
    bodyPivot.add(torso);

    const head = new THREE.Group();
    head.position.set(0, 0.61, 0);
    head.add(makeCharMesh(geos.guardHead));
    torso.add(head);

    const armL = new THREE.Group();
    armL.position.set(-0.21, 0.47, 0);
    armL.add(makeCharMesh(geos.guardArmL));
    torso.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.21, 0.47, 0);
    armR.add(makeCharMesh(geos.guardArmR));
    torso.add(armR);

    const legL = new THREE.Group();
    legL.position.set(-0.092, 0.86, 0);
    legL.add(makeCharMesh(geos.guardLeg));
    bodyPivot.add(legL);

    const legR = new THREE.Group();
    legR.position.set(0.092, 0.86, 0);
    legR.add(makeCharMesh(geos.guardLeg));
    bodyPivot.add(legR);

    this.root.add(root);

    return {
      state: 'inactive',
      scale: 0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      stridePhase: Math.random() * Math.PI * 2,
      steerAngle: 0,
      steerTimer: 0,
      steerSign: Math.random() < 0.5 ? -1 : 1,
      stuckTime: 0,
      stunTimer: 0,
      tumblePitch: 0,
      tumbleRoll: 0,
      tumblePitchVel: 0,
      tumbleRollVel: 0,
      root,
      bodyPivot,
      torso,
      head,
      armL,
      armR,
      legL,
      legR,
      shadow,
      shadowAlpha,
    };
  }

  private createBuggyUnit(geos: SharedGeos): BuggyUnit {
    const root = new THREE.Group();
    root.visible = false;

    const shadowAlpha = { value: 0.46 };
    const shadowMat = M.blobShadow(shadowAlpha);
    this.ownedMaterials.push(shadowMat);
    const shadow = new THREE.Mesh(geos.shadowPlane, shadowMat);
    shadow.position.y = 0.03;
    shadow.scale.set(1.85, 1, 2.85);
    shadow.frustumCulled = false;
    root.add(shadow);

    const bodyPivot = new THREE.Group();
    bodyPivot.add(makeCharMesh(geos.buggyChassis));
    root.add(bodyPivot);

    const wheelCoords: readonly [number, number, number][] = [
      [-0.6, BUGGY_WHEEL_RADIUS, -0.78],
      [0.6, BUGGY_WHEEL_RADIUS, -0.78],
      [-0.6, BUGGY_WHEEL_RADIUS, 0.78],
      [0.6, BUGGY_WHEEL_RADIUS, 0.78],
    ];
    const wheels: THREE.Mesh[] = [];
    for (const [wx, wy, wz] of wheelCoords) {
      const w = makeCharMesh(geos.buggyWheel);
      w.position.set(wx, wy, wz);
      bodyPivot.add(w);
      wheels.push(w);
    }

    const lightLMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const lightRMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
    this.ownedMaterials.push(lightLMat, lightRMat);

    const lightL = new THREE.Mesh(geos.lightBox, lightLMat);
    lightL.position.set(-0.16, 1.915, -0.05);
    lightL.frustumCulled = false;
    bodyPivot.add(lightL);

    const lightR = new THREE.Mesh(geos.lightBox, lightRMat);
    lightR.position.set(0.16, 1.915, -0.05);
    lightR.frustumCulled = false;
    bodyPivot.add(lightR);

    this.root.add(root);

    return {
      state: 'inactive',
      scale: 0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      speed: 0,
      wheelSpin: 0,
      steerAngle: 0,
      steerTimer: 0,
      steerSign: Math.random() < 0.5 ? -1 : 1,
      stuckTime: 0,
      stunTimer: 0,
      spinVel: 0,
      sirenTimer: 1.5 + Math.random() * 3.0,
      flashPhase: Math.random() * 2,
      flashState: -1,
      root,
      bodyPivot,
      wheels,
      lightLMat,
      lightRMat,
      shadow,
      shadowAlpha,
    };
  }

  private reconcilePool(
    targetGuards: number,
    targetBuggies: number,
    playerPos: THREE.Vector3,
    playerFeet: number,
    canChase: boolean,
  ): void {
    if (targetGuards > 0 || targetBuggies > 0) {
      this.ensurePool();
    }

    let activeGuardCount = 0;
    let freeGuard: GuardUnit | null = null;
    for (let i = 0; i < this.guards.length; i++) {
      const g = this.guards[i];
      if (g.state === 'active') activeGuardCount++;
      else if (!freeGuard && g.state === 'inactive') freeGuard = g;
    }

    // Despawn excess guards smoothly (farthest first)
    if (activeGuardCount > targetGuards) {
      const excess = activeGuardCount - targetGuards;
      for (let k = 0; k < excess; k++) {
        let farthest: GuardUnit | null = null;
        let maxDistSq = -1;
        for (let i = 0; i < this.guards.length; i++) {
          const g = this.guards[i];
          if (g.state !== 'active') continue;
          const dx = g.x - playerPos.x;
          const dz = g.z - playerPos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > maxDistSq) {
            maxDistSq = dSq;
            farthest = g;
          }
        }
        if (farthest) farthest.state = 'despawning';
      }
    }

    let activeBuggyCount = 0;
    let freeBuggy: BuggyUnit | null = null;
    for (let i = 0; i < this.buggies.length; i++) {
      const b = this.buggies[i];
      if (b.state === 'active') activeBuggyCount++;
      else if (!freeBuggy && b.state === 'inactive') freeBuggy = b;
    }

    // Despawn excess buggies smoothly (farthest first)
    if (activeBuggyCount > targetBuggies) {
      const excess = activeBuggyCount - targetBuggies;
      for (let k = 0; k < excess; k++) {
        let farthest: BuggyUnit | null = null;
        let maxDistSq = -1;
        for (let i = 0; i < this.buggies.length; i++) {
          const b = this.buggies[i];
          if (b.state !== 'active') continue;
          const dx = b.x - playerPos.x;
          const dz = b.z - playerPos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > maxDistSq) {
            maxDistSq = dSq;
            farthest = b;
          }
        }
        if (farthest) farthest.state = 'despawning';
      }
    }

    if (!canChase || this.spawnCooldown > 0) return;

    // Spawn missing guards
    if (activeGuardCount < targetGuards && freeGuard) {
      const spot = this.findSpawnSpot(playerPos, playerFeet, GUARD_RADIUS, false);
      if (spot) {
        this.activateGuard(freeGuard, spot.x, spot.y, spot.z, playerPos);
        this.spawnCooldown = 0.45;
        return;
      }
      this.spawnCooldown = 0.4;
    }

    // Spawn missing buggies
    if (activeBuggyCount < targetBuggies && freeBuggy) {
      const spot = this.findSpawnSpot(playerPos, playerFeet, BUGGY_RADIUS, false);
      if (spot) {
        this.activateBuggy(freeBuggy, spot.x, spot.y, spot.z, playerPos);
        this.spawnCooldown = 0.65;
      } else {
        this.spawnCooldown = 0.4;
      }
    }
  }

  private activateGuard(g: GuardUnit, x: number, y: number, z: number, playerPos: THREE.Vector3): void {
    g.state = 'active';
    g.scale = 0.12;
    g.x = x;
    g.y = y;
    g.z = z;
    g.vx = 0;
    g.vy = 0;
    g.vz = 0;
    g.yaw = Math.atan2(-(playerPos.x - x), -(playerPos.z - z));
    g.steerAngle = 0;
    g.steerTimer = 0;
    g.stuckTime = 0;
    g.stunTimer = 0;
    g.tumblePitch = 0;
    g.tumbleRoll = 0;
    g.tumblePitchVel = 0;
    g.tumbleRollVel = 0;
    g.bodyPivot.position.set(0, 0, 0);
    g.bodyPivot.rotation.set(0, 0, 0);
    g.root.position.set(x, y, z);
    g.root.rotation.set(0, g.yaw, 0);
    g.root.scale.setScalar(g.scale);
    g.shadowAlpha.value = 0.42;
    g.root.visible = true;
  }

  private activateBuggy(b: BuggyUnit, x: number, y: number, z: number, playerPos: THREE.Vector3): void {
    b.state = 'active';
    b.scale = 0.12;
    b.x = x;
    b.y = y;
    b.z = z;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.yaw = Math.atan2(-(playerPos.x - x), -(playerPos.z - z));
    b.speed = 2.0;
    b.steerAngle = 0;
    b.steerTimer = 0;
    b.stuckTime = 0;
    b.stunTimer = 0;
    b.spinVel = 0;
    b.sirenTimer = 1.2 + Math.random() * 2.5;
    b.bodyPivot.position.set(0, 0, 0);
    b.bodyPivot.rotation.set(0, 0, 0);
    b.root.position.set(x, y, z);
    b.root.rotation.set(0, b.yaw, 0);
    b.root.scale.setScalar(b.scale);
    b.shadowAlpha.value = 0.46;
    b.root.visible = true;
  }

  private findSpawnSpot(
    playerPos: THREE.Vector3,
    playerFeet: number,
    radius: number,
    biasAhead: boolean,
  ): { x: number; y: number; z: number } | null {
    const walk = this.deps.walk;
    const baseAngle = Math.atan2(this.playerDirZ, this.playerDirX);
    const minSepSq = radius > 0.6 ? 25 : 9;

    for (let attempt = 0; attempt < 20; attempt++) {
      let angle: number;
      if (biasAhead && attempt < 12) {
        angle = baseAngle + (Math.random() - 0.5) * 1.9;
      } else {
        angle = Math.random() * Math.PI * 2;
      }
      const dist = SPAWN_MIN_DIST + Math.random() * (SPAWN_MAX_DIST - SPAWN_MIN_DIST);
      const cx = playerPos.x + Math.cos(angle) * dist;
      const cz = playerPos.z + Math.sin(angle) * dist;

      const y = walk.floor(cx, cz, playerFeet + 4);
      if (y === null) continue;
      if (Math.abs(y - playerFeet) > 10) continue;

      // Verify outdoor spot (no ceiling/canopy and not inside a building)
      if (walk.ceiling(cx, cz, y + 0.5, y + 8) !== null) continue;
      if (walk.isInsideBuilding(cx, cz, y)) continue;

      // Verify not inside walls (Walk.resolve + wider radius check)
      const [rx, rz] = walk.resolve(cx, cz, y);
      if (Math.hypot(rx - cx, rz - cz) >= 0.35) continue;
      if (!this.hasWallClearance(rx, rz, y, radius)) continue;

      // Avoid stacking onto another active security unit
      let crowded = false;
      for (const g of this.guards) {
        if (g.state === 'active' && (g.x - rx) * (g.x - rx) + (g.z - rz) * (g.z - rz) < minSepSq) {
          crowded = true;
          break;
        }
      }
      if (crowded) continue;
      for (const b of this.buggies) {
        if (b.state === 'active' && (b.x - rx) * (b.x - rx) + (b.z - rz) * (b.z - rz) < minSepSq) {
          crowded = true;
          break;
        }
      }
      if (crowded) continue;

      return { x: rx, y, z: rz };
    }
    return null;
  }

  private hasWallClearance(x: number, z: number, y: number, radius: number): boolean {
    let clear = true;
    this.deps.walk.eachWallNear(x, z, radius + 0.25, (w, i) => {
      if (!clear) return;
      if (w[i + 5] <= y + Walk.STEP || w[i + 4] >= y + Walk.TALL) return;
      const dx = w[i + 2] - w[i];
      const dz = w[i + 3] - w[i + 1];
      const lenSq = dx * dx + dz * dz || 1;
      const t = clamp(((x - w[i]) * dx + (z - w[i + 1]) * dz) / lenSq, 0, 1);
      const ex = x - w[i] - dx * t;
      const ez = z - w[i + 1] - dz * t;
      if (ex * ex + ez * ez < radius * radius) {
        clear = false;
      }
    });
    return clear;
  }

  private pushFromWalls(x: number, z: number, y: number, radius: number): { x: number; z: number; pushed: boolean } {
    let rx = x;
    let rz = z;
    let pushed = false;
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      this.deps.walk.eachWallNear(rx, rz, radius + 0.35, (w, i) => {
        if (w[i + 5] <= y + Walk.STEP || w[i + 4] >= y + 1.9) return;
        const dx = w[i + 2] - w[i];
        const dz = w[i + 3] - w[i + 1];
        const lenSq = dx * dx + dz * dz || 1;
        const t = clamp(((rx - w[i]) * dx + (rz - w[i + 1]) * dz) / lenSq, 0, 1);
        const ex = rx - w[i] - dx * t;
        const ez = rz - w[i + 1] - dz * t;
        const d = Math.hypot(ex, ez);
        if (d < radius && d > 1e-6) {
          rx += (ex / d) * (radius - d);
          rz += (ez / d) * (radius - d);
          hit = true;
          pushed = true;
        }
      });
      if (!hit) break;
    }
    return { x: rx, z: rz, pushed };
  }

  // ---------------------------------------------------------------------------
  // Guard AI & animation
  // ---------------------------------------------------------------------------

  private updateGuard(
    g: GuardUnit,
    index: number,
    dt: number,
    playerPos: THREE.Vector3,
    playerFeet: number,
    wanted: number,
    canChase: boolean,
  ): void {
    const walk = this.deps.walk;
    const toPx = playerPos.x - g.x;
    const toPz = playerPos.z - g.z;
    const distSq = toPx * toPx + toPz * toPz;

    // Recycle distant guards closer ahead of the player
    if (distSq > RECYCLE_DIST_SQ && wanted > 0 && canChase && g.stunTimer <= 0) {
      const spot = this.findSpawnSpot(playerPos, playerFeet, GUARD_RADIUS, true);
      if (spot) {
        this.activateGuard(g, spot.x, spot.y, spot.z, playerPos);
        return;
      }
    }

    // Stunned / airborne tumble state from player weapon blast
    if (g.stunTimer > 0) {
      g.stunTimer = Math.max(0, g.stunTimer - dt);

      const nx = g.x + g.vx * dt;
      const nz = g.z + g.vz * dt;
      const res = walk.move(g.x, g.z, nx, nz, g.y);
      g.x = res.x;
      g.z = res.z;
      if (res.blocked) {
        g.vx *= -0.35;
        g.vz *= -0.35;
      }

      g.vy -= GRAVITY * dt;
      g.y += g.vy * dt;

      const floorY = walk.floor(g.x, g.z, g.y);
      const grounded = floorY !== null && g.y <= floorY + 0.02;
      if (grounded && floorY !== null) {
        g.y = floorY;
        if (g.vy < -2.2) {
          g.vy = -g.vy * 0.28;
        } else {
          g.vy = 0;
        }
        const damp = Math.exp(-8.5 * dt);
        g.vx *= damp;
        g.vz *= damp;
        g.tumblePitchVel *= damp;
        g.tumbleRollVel *= damp;
      } else {
        const airDamp = Math.exp(-1.1 * dt);
        g.vx *= airDamp;
        g.vz *= airDamp;
      }

      g.tumblePitch += g.tumblePitchVel * dt;
      g.tumbleRoll += g.tumbleRollVel * dt;

      // Blend upright during the last 0.45s of stun
      if (g.stunTimer < 0.45) {
        const recover = Math.min(1, dt * 8);
        g.tumblePitch *= 1 - recover;
        g.tumbleRoll *= 1 - recover;
      }

      g.bodyPivot.position.set(0, grounded ? 0.16 * Math.min(1, g.stunTimer * 2) : 0.32, 0);
      g.bodyPivot.rotation.set(g.tumblePitch, 0, g.tumbleRoll);
      g.torso.rotation.set(0, 0, 0);
      g.armL.rotation.set(-1.1, 0, -0.55);
      g.armR.rotation.set(-1.1, 0, 0.55);
      g.legL.rotation.set(0.45, 0, -0.18);
      g.legR.rotation.set(-0.35, 0, 0.18);
      g.root.position.set(g.x, g.y, g.z);
      g.root.rotation.set(0, g.yaw, 0);
      g.shadowAlpha.value = floorY !== null ? clamp(0.42 - (g.y - floorY) * 0.08, 0.1, 0.42) : 0.2;
      g.shadow.position.y = floorY !== null ? floorY - g.y + 0.03 : 0.03;
      return;
    }

    // Normal chase AI
    const dist = Math.sqrt(distSq);
    const chaseSpeed = 5.2 + 0.35 * wanted;
    let movedSpeed = 0;

    if (canChase && wanted > 0 && dist > 0.6) {
      let dirX = toPx / dist;
      let dirZ = toPz / dist;

      // Subtle separation from sibling guards so they fan out instead of stacking
      for (let j = 0; j < this.guards.length; j++) {
        if (j === index) continue;
        const other = this.guards[j];
        if (other.state !== 'active') continue;
        const sx = g.x - other.x;
        const sz = g.z - other.z;
        const sdSq = sx * sx + sz * sz;
        if (sdSq > 0.001 && sdSq < 2.25) {
          const sd = Math.sqrt(sdSq);
          const push = (1.5 - sd) * 0.55;
          dirX += (sx / sd) * push;
          dirZ += (sz / sd) * push;
        }
      }

      if (g.steerTimer > 0) {
        g.steerTimer = Math.max(0, g.steerTimer - dt);
        const c = Math.cos(g.steerAngle);
        const s = Math.sin(g.steerAngle);
        const rx = dirX * c - dirZ * s;
        const rz = dirX * s + dirZ * c;
        dirX = rx;
        dirZ = rz;
      }

      const dLen = Math.hypot(dirX, dirZ) || 1;
      dirX /= dLen;
      dirZ /= dLen;

      const stepDist = Math.min(chaseSpeed * dt, Math.max(0, dist - 0.85));
      const res = walk.move(g.x, g.z, g.x + dirX * stepDist, g.z + dirZ * stepDist, g.y);
      const actualDist = Math.hypot(res.x - g.x, res.z - g.z);
      g.x = res.x;
      g.z = res.z;
      g.y = res.y;
      movedSpeed = actualDist / dt;

      if (res.blocked && actualDist < stepDist * 0.45) {
        g.stuckTime += dt;
        if (g.steerTimer <= 0 || g.stuckTime > 0.45) {
          if (g.stuckTime > 0.45) {
            g.steerSign = g.steerSign === 1 ? -1 : 1;
            g.stuckTime = 0;
          }
          g.steerAngle = g.steerSign * (0.9 + Math.random() * 0.45);
          g.steerTimer = 0.55 + Math.random() * 0.45;
        }
      } else {
        g.stuckTime = Math.max(0, g.stuckTime - dt * 2);
      }

      // Smoothly face movement direction (or player when close)
      const faceX = actualDist > 0.01 ? dirX : toPx / dist;
      const faceZ = actualDist > 0.01 ? dirZ : toPz / dist;
      const targetYaw = Math.atan2(-faceX, -faceZ);
      g.yaw += shortestAngle(g.yaw, targetYaw) * Math.min(1, dt * 11);

      // Occasional security barks when close
      if (dist <= BARK_RANGE && this.barkCooldown <= 0 && !this.deps.isIndoor()) {
        const line = SECURITY_BARKS[this.barkIndex % SECURITY_BARKS.length];
        this.barkIndex++;
        this.barkCooldown = BARK_COOLDOWN_MIN + Math.random() * (BARK_COOLDOWN_MAX - BARK_COOLDOWN_MIN);
        this.deps.onBark('Campus Security', line, false);
      }
    }

    // Ground following / gentle gravity step-down
    const floorY = walk.floor(g.x, g.z, g.y);
    if (floorY !== null) {
      if (g.y > floorY + 0.04) {
        g.vy -= GRAVITY * dt;
        g.y = Math.max(floorY, g.y + g.vy * dt);
        if (g.y <= floorY + 0.01) g.vy = 0;
      } else {
        g.y = floorY;
        g.vy = 0;
      }
    }

    // Articulated sprinting pose
    const runRatio = clamp(movedSpeed / 5.5, 0, 1.35);
    g.stridePhase += dt * (3.0 + runRatio * 9.5);
    const swing = Math.sin(g.stridePhase) * 0.76 * Math.min(1, runRatio);
    const bob = Math.abs(Math.sin(g.stridePhase)) * 0.065 * Math.min(1, runRatio);

    g.bodyPivot.position.set(0, bob, 0);
    g.bodyPivot.rotation.set(0, 0, 0);
    g.torso.rotation.set(0.14 * Math.min(1, runRatio), Math.sin(g.stridePhase) * 0.08 * Math.min(1, runRatio), 0);
    g.head.rotation.set(-0.08 * Math.min(1, runRatio), 0, 0);
    g.legL.rotation.set(swing, 0, 0);
    g.legR.rotation.set(-swing, 0, 0);
    g.armL.rotation.set(-swing * 0.9, 0, -0.1);
    g.armR.rotation.set(swing * 0.65 - 0.45 * Math.min(1, runRatio), 0, 0.1);

    g.root.position.set(g.x, g.y, g.z);
    g.root.rotation.set(0, g.yaw, 0);
    g.shadow.position.y = 0.03;
    g.shadowAlpha.value = 0.42;
  }

  // ---------------------------------------------------------------------------
  // Patrol Buggy AI, lightbar & siren
  // ---------------------------------------------------------------------------

  private updateBuggy(
    b: BuggyUnit,
    dt: number,
    playerPos: THREE.Vector3,
    playerFeet: number,
    wanted: number,
    canChase: boolean,
  ): void {
    const walk = this.deps.walk;
    const toPx = playerPos.x - b.x;
    const toPz = playerPos.z - b.z;
    const distSq = toPx * toPx + toPz * toPz;

    // 6 Hz alternating red (#ef4444) / blue (#2563eb) roof lightbar
    b.flashPhase += dt * 6.0;
    const phaseBit: 0 | 1 = (Math.floor(b.flashPhase) & 1) as 0 | 1;
    if (phaseBit !== b.flashState) {
      b.flashState = phaseBit;
      if (phaseBit === 0) {
        b.lightLMat.color.setHex(0xef4444);
        b.lightRMat.color.setHex(0x2563eb);
      } else {
        b.lightLMat.color.setHex(0x2563eb);
        b.lightRMat.color.setHex(0xef4444);
      }
    }

    // Recycle distant buggies closer ahead of player
    if (distSq > RECYCLE_DIST_SQ && wanted > 0 && canChase && b.stunTimer <= 0) {
      const spot = this.findSpawnSpot(playerPos, playerFeet, BUGGY_RADIUS, true);
      if (spot) {
        this.activateBuggy(b, spot.x, spot.y, spot.z, playerPos);
        return;
      }
    }

    // Stunned spin-out / knockback from player blast
    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
      const res = this.moveBuggy(b.x, b.z, b.x + b.vx * dt, b.z + b.vz * dt, b.y);
      b.x = res.x;
      b.z = res.z;
      b.y = res.y;
      if (res.blocked) {
        b.vx *= -0.3;
        b.vz *= -0.3;
      }

      const damp = Math.exp(-3.4 * dt);
      b.vx *= damp;
      b.vz *= damp;
      b.yaw += b.spinVel * dt;
      b.spinVel *= Math.exp(-2.6 * dt);

      const floorY = walk.floor(b.x, b.z, b.y);
      if (floorY !== null) b.y = floorY;

      b.bodyPivot.rotation.set(0, 0, Math.sin(b.stunTimer * 14) * 0.14 * Math.min(1, b.stunTimer));
      b.root.position.set(b.x, b.y, b.z);
      b.root.rotation.set(0, b.yaw, 0);
      return;
    }

    const dist = Math.sqrt(distSq);
    const maxSpeed = 8.5 + 0.5 * wanted;

    if (canChase && wanted > 0 && dist > 1.2) {
      let desiredYaw = Math.atan2(-toPx, -toPz);
      if (b.steerTimer > 0) {
        b.steerTimer = Math.max(0, b.steerTimer - dt);
        desiredYaw += b.steerAngle;
      }

      const yawDiff = shortestAngle(b.yaw, desiredYaw);
      const turnStep = clamp(yawDiff, -3.1 * dt, 3.1 * dt);
      b.yaw += turnStep;

      // Ease speed slightly around tight turns
      const turnFactor = Math.max(0.45, Math.cos(Math.min(Math.PI * 0.5, Math.abs(yawDiff))));
      const targetSpeed = maxSpeed * turnFactor;
      b.speed += (targetSpeed - b.speed) * Math.min(1, dt * 4.5);

      const fwdX = -Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);
      const stepDist = b.speed * dt;
      const res = this.moveBuggy(b.x, b.z, b.x + fwdX * stepDist, b.z + fwdZ * stepDist, b.y);
      const actualDist = Math.hypot(res.x - b.x, res.z - b.z);
      b.x = res.x;
      b.z = res.z;
      b.y = res.y;

      b.wheelSpin -= actualDist / BUGGY_WHEEL_RADIUS;
      for (const w of b.wheels) {
        w.rotation.x = b.wheelSpin;
      }

      // Gentle left/right obstacle steering if blocked
      if (res.blocked && actualDist < stepDist * 0.5) {
        b.stuckTime += dt;
        b.speed *= 0.55;
        if (b.steerTimer <= 0 || b.stuckTime > 0.55) {
          if (b.stuckTime > 0.55) {
            b.steerSign = b.steerSign === 1 ? -1 : 1;
            b.stuckTime = 0;
          }
          b.steerAngle = b.steerSign * (1.05 + Math.random() * 0.4);
          b.steerTimer = 0.75 + Math.random() * 0.55;
        }
      } else {
        b.stuckTime = Math.max(0, b.stuckTime - dt * 2);
      }

      // Subtle suspension body roll on corners
      const rollTarget = clamp(-turnStep * 2.2, -0.08, 0.08);
      b.bodyPivot.rotation.z += (rollTarget - b.bodyPivot.rotation.z) * Math.min(1, dt * 8);
      b.bodyPivot.rotation.x = 0;

      // Periodic siren chirp every 4.5–7s when within 55 m
      b.sirenTimer -= dt;
      if (b.sirenTimer <= 0 && dist <= SIREN_RANGE) {
        b.sirenTimer = 4.5 + Math.random() * 2.5;
        if (this.globalSirenCooldown <= 0) {
          this.globalSirenCooldown = 2.4;
          this.deps.onSirenSfx();
        }
      }
    } else {
      b.speed *= Math.exp(-5 * dt);
      b.bodyPivot.rotation.z *= Math.exp(-6 * dt);
    }

    // Ground follow
    const floorY = walk.floor(b.x, b.z, b.y);
    if (floorY !== null) {
      if (b.y > floorY + 0.05) {
        b.vy -= GRAVITY * dt;
        b.y = Math.max(floorY, b.y + b.vy * dt);
        if (b.y <= floorY + 0.01) b.vy = 0;
      } else {
        b.y = floorY;
        b.vy = 0;
      }
    }

    b.root.position.set(b.x, b.y, b.z);
    b.root.rotation.set(0, b.yaw, 0);
  }

  private moveBuggy(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
  ): { x: number; z: number; y: number; blocked: boolean } {
    const res = this.deps.walk.move(x0, z0, x1, z1, y);
    if (res.unloaded) return { x: res.x, z: res.z, y: res.y, blocked: true };

    const wide = this.pushFromWalls(res.x, res.z, res.y, BUGGY_RADIUS);
    if (!this.deps.walk.loaded(wide.x, wide.z)) {
      return { x: res.x, z: res.z, y: res.y, blocked: true };
    }
    const ny = this.deps.walk.floor(wide.x, wide.z, res.y) ?? res.y;
    return { x: wide.x, z: wide.z, y: ny, blocked: res.blocked || wide.pushed };
  }

  // ---------------------------------------------------------------------------
  // Busted modal & citation generation
  // ---------------------------------------------------------------------------

  private buildCitationReason(): string {
    const form = this.deps.getForm().toLowerCase();
    const weapon = this.deps.getWeapon().toLowerCase();
    const area = this.deps.getAreaName().trim() || 'Kent Ridge';

    if (weapon === 'rpg' && form === 'chicken') {
      return `Operating an unlicensed RPG as a rooster near ${area}`;
    }
    if (weapon === 'rpg' && form === 'cat') {
      return `Firing an unlicensed RPG as a campus cat near ${area}`;
    }
    if (weapon === 'rpg') {
      return `Operating an unlicensed RPG near ${area}`;
    }
    if (weapon === 'smg' && form === 'chicken') {
      return `Armed rooster disturbing the peace near ${area}`;
    }
    if (weapon === 'smg' && form === 'cat') {
      return `Armed campus cat evading security near ${area}`;
    }
    if (weapon === 'smg') {
      return `Discharging an unauthorized SMG near ${area} during class hours`;
    }
    if (form === 'chicken') {
      return `Uncooperative junglefowl fleeing patrol units near ${area}`;
    }
    if (form === 'cat') {
      return `Suspicious campus cat evading Campus Security near ${area}`;
    }
    return `Evading Campus Security and refusing to show student ID near ${area}`;
  }

  private triggerBusted(wanted: number): void {
    const stars = clamp(Math.round(wanted), 1, 5);
    const reason = this.buildCitationReason();
    const fine = 25 * stars;
    const headline = BUSTED_HEADLINES[this.headlineIndex % BUSTED_HEADLINES.length];
    this.headlineIndex++;

    this._busted = true;
    this.arrestProgress = 0;
    this.bustedTimer = BUSTED_AUTO_DISMISS;
    this.pendingBusted = { reason, fine };

    this.arrestBar.hidden = true;
    this.arrestFill.style.transform = 'scaleX(0)';

    this.bustedTitle.textContent = headline;
    this.bustedReason.textContent = reason;
    this.bustedFine.textContent = `Fine: -$${fine} Meal Credits`;
    this.bustedOverlay.hidden = this._hidden;

    this.deps.onBustedChange?.(true);
    this.deps.onBustedSfx();
    this.deps.wake();
  }

  private dismissBusted(): void {
    const info = this.pendingBusted;
    if (!info) return;
    this.pendingBusted = null;
    this._busted = false;
    this.bustedTimer = 0;
    this.bustedOverlay.hidden = true;

    this.reset();
    this.deps.onBustedChange?.(false);
    this.deps.onBusted(info.reason, info.fine);
    this.deps.wake();
  }
}
