import * as THREE from 'three';
import { BIKE_CRANK_RATIO, BIKE_WHEEL_RADIUS, BikeRig } from './bike.ts';
import * as M from './materials.ts';

type RGB = [number, number, number];

interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export interface CharacterPalette {
  skin?: string;
  hair?: string;
  top?: string;
  accent?: string;
  pants?: string;
  shoes?: string;
  backpack?: string;
}

export interface CharacterMotion {
  x: number;
  y: number;
  z: number;
  groundY: number;
  vx: number;
  vz: number;
  vy: number;
  grounded: boolean;
  sprinting: boolean;
  moveX: number;
  moveZ: number;
  /** True when riding the NUS campus bicycle. */
  biking?: boolean;
  /** Handlebar steering angle in radians (positive = right, negative = left). Auto-inferred from turning if omitted. */
  bikeSteer?: number;
  /** Banking roll angle in radians (positive = lean right, negative = lean left). Auto-inferred if omitted. */
  bikeLean?: number;
  /** Cumulative forward wheel spin in radians (travelDistance / BIKE_WHEEL_RADIUS). Auto-integrated if omitted. */
  wheelSpin?: number;
}

export type CharacterState = CharacterMotion;

/** 0 none, 1 wave, 2 dance, 3 sit. */
export type Emote = 0 | 1 | 2 | 3;

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

const parseHex = (raw?: string): RGB | null => {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) {
    return hex(parseInt(s.slice(1), 16));
  }
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = parseInt(s[1] + s[1], 16) / 255;
    const g = parseInt(s[2] + s[2], 16) / 255;
    const b = parseInt(s[3] + s[3], 16) / 255;
    return [r, g, b];
  }
  return null;
};

const scaleRgb = ([r, g, b]: RGB, k: number): RGB => [
  Math.min(1, Math.max(0, r * k)),
  Math.min(1, Math.max(0, g * k)),
  Math.min(1, Math.max(0, b * k)),
];

const liftRgb = ([r, g, b]: RGB, t: number): RGB => [
  r + (1 - r) * t,
  g + (1 - g) * t,
  b + (1 - b) * t,
];

// Campus-harmonious palette: NUS navy tee, subtle NUS orange accents, charcoal shorts, warm skin, backpack.
const COL = {
  skin: hex(0xdca984),
  skinShade: hex(0xc7926d),
  hair: hex(0x211e23),
  hairSoft: hex(0x2c2830),
  eye: hex(0x1b191d),
  navy: hex(0x1f3557),
  navyDark: hex(0x162742),
  orange: hex(0xdc6b2c),
  shorts: hex(0x2e343f),
  sock: hex(0xe7e3da),
  shoe: hex(0xede9e0),
  sole: hex(0x30333a),
  pack: hex(0x3f434a),
  packTrim: hex(0x2c3037),
};

type ResolvedColors = typeof COL;

function resolveColors(palette?: CharacterPalette): ResolvedColors {
  if (!palette) return COL;
  const skin = parseHex(palette.skin);
  const hair = parseHex(palette.hair);
  const top = parseHex(palette.top);
  const accent = parseHex(palette.accent);
  const pants = parseHex(palette.pants);
  const shoes = parseHex(palette.shoes);
  const pack = parseHex(palette.backpack);
  return {
    skin: skin ?? COL.skin,
    skinShade: skin ? scaleRgb(skin, 0.88) : COL.skinShade,
    hair: hair ?? COL.hair,
    hairSoft: hair ? liftRgb(hair, 0.08) : COL.hairSoft,
    eye: COL.eye,
    navy: top ?? COL.navy,
    navyDark: top ? scaleRgb(top, 0.74) : COL.navyDark,
    orange: accent ?? COL.orange,
    shorts: pants ?? COL.shorts,
    sock: COL.sock,
    shoe: shoes ?? COL.shoe,
    sole: COL.sole,
    pack: pack ?? COL.pack,
    packTrim: pack ? scaleRgb(pack, 0.72) : COL.packTrim,
  };
}

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nmat = new THREE.Matrix3();

/** Merge lightweight primitives into one indexed BufferGeometry with per-vertex sRGB colour + AO (aCol). */
function mergeParts(parts: PartSpec[]): THREE.BufferGeometry {
  let vertCount = 0;
  let indexCount = 0;
  for (const p of parts) {
    const posAttr = p.geo.getAttribute('position');
    vertCount += posAttr.count;
    indexCount += p.geo.index ? p.geo.index.count : posAttr.count;
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 4);
  const indices = new Uint32Array(indexCount);

  let vOff = 0;
  let iOff = 0;

  for (const p of parts) {
    const g = p.geo;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pAttr = g.getAttribute('position');
    const nAttr = g.getAttribute('normal');
    _pos.set(...(p.pos ?? [0, 0, 0]));
    _euler.set(...(p.rot ?? [0, 0, 0]));
    _quat.setFromEuler(_euler);
    _scale.set(...(p.scale ?? [1, 1, 1]));
    _mat.compose(_pos, _quat, _scale);
    _nmat.getNormalMatrix(_mat);

    const ao = p.ao ?? 0.94;
    const [r, gr, b] = p.col;
    for (let i = 0; i < pAttr.count; i++) {
      _v.fromBufferAttribute(pAttr, i).applyMatrix4(_mat);
      _n.fromBufferAttribute(nAttr, i).applyMatrix3(_nmat).normalize();
      const k = (vOff + i) * 3;
      positions[k] = _v.x;
      positions[k + 1] = _v.y;
      positions[k + 2] = _v.z;
      normals[k] = _n.x;
      normals[k + 1] = _n.y;
      normals[k + 2] = _n.z;
      const c = (vOff + i) * 4;
      // Subtle vertical normal shading baked into AO so underside planes read crisply.
      const vAo = THREE.MathUtils.clamp(ao * (0.93 + 0.07 * _n.y), 0.62, 1.0);
      colors[c] = r;
      colors[c + 1] = gr;
      colors[c + 2] = b;
      colors[c + 3] = vAo;
    }

    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) indices[iOff + i] = idx.getX(i) + vOff;
      iOff += idx.count;
    } else {
      for (let i = 0; i < pAttr.count; i++) indices[iOff + i] = vOff + i;
      iOff += pAttr.count;
    }
    vOff += pAttr.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('aCol', new THREE.BufferAttribute(colors, 4));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  return out;
}

const makeMeshFromGeo = (geo: THREE.BufferGeometry) => {
  const m = new THREE.Mesh(geo, M.character);
  m.frustumCulled = false;
  return m;
};

interface LimbGeometries {
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  armUpper: THREE.BufferGeometry;
  armLower: THREE.BufferGeometry;
  legUpper: THREE.BufferGeometry;
  legLower: THREE.BufferGeometry;
}

function buildLimbGeometries(col: ResolvedColors): LimbGeometries {
  const torso = mergeParts([
    // Pelvis / shorts waistband (fuller seat bridges cleanly into shorts legs)
    { geo: new THREE.CylinderGeometry(0.15, 0.162, 0.14, 12), col: col.shorts, ao: 0.88, pos: [0, 0.015, 0], scale: [1.08, 1, 0.78] },
    { geo: new THREE.SphereGeometry(0.142, 12, 8), col: col.shorts, ao: 0.84, pos: [0, -0.025, 0], scale: [1.14, 0.65, 0.82] },
    // Casual tee torso (slightly tapered athletic silhouette)
    { geo: new THREE.CylinderGeometry(0.178, 0.146, 0.46, 14), col: col.navy, ao: 0.95, pos: [0, 0.29, 0], scale: [1.15, 1, 0.68] },
    // Smooth rounded shoulder yoke blending cleanly into upper arms
    { geo: new THREE.CapsuleGeometry(0.082, 0.26, 6, 10), col: col.navy, ao: 0.96, pos: [0, 0.485, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.86] },
    // Subtle accent crew collar & chest stripe
    { geo: new THREE.CylinderGeometry(0.072, 0.08, 0.032, 12), col: col.orange, ao: 0.96, pos: [0, 0.545, 0] },
    { geo: new THREE.BoxGeometry(0.13, 0.022, 0.014), col: col.orange, ao: 0.96, pos: [0.04, 0.39, -0.11] },
    // Tee bottom hem
    { geo: new THREE.CylinderGeometry(0.149, 0.153, 0.04, 12), col: col.navyDark, ao: 0.86, pos: [0, 0.078, 0], scale: [1.12, 1, 0.72] },
    // Neck
    { geo: new THREE.CylinderGeometry(0.052, 0.06, 0.09, 10), col: col.skinShade, ao: 0.86, pos: [0, 0.575, -0.005] },
    // Backpack main shell on +Z (reads clearly from third-person camera behind)
    { geo: new THREE.BoxGeometry(0.26, 0.35, 0.125), col: col.pack, ao: 0.92, pos: [0, 0.31, 0.15] },
    { geo: new THREE.CapsuleGeometry(0.062, 0.135, 5, 10), col: col.pack, ao: 0.95, pos: [0, 0.475, 0.15], rot: [0, 0, Math.PI / 2] },
    // Backpack lower pocket + zip trim
    { geo: new THREE.BoxGeometry(0.22, 0.14, 0.042), col: col.packTrim, ao: 0.88, pos: [0, 0.21, 0.22] },
    // Small accent top grab loop & badge on backpack
    { geo: new THREE.BoxGeometry(0.065, 0.018, 0.024), col: col.orange, ao: 0.96, pos: [0, 0.54, 0.15] },
    { geo: new THREE.BoxGeometry(0.055, 0.035, 0.014), col: col.orange, ao: 0.96, pos: [0, 0.36, 0.216] },
    // Backpack shoulder straps sitting flush against chest and shoulders
    { geo: new THREE.BoxGeometry(0.038, 0.3, 0.022), col: col.packTrim, ao: 0.86, pos: [-0.105, 0.36, -0.096], rot: [0.06, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.038, 0.3, 0.022), col: col.packTrim, ao: 0.86, pos: [0.105, 0.36, -0.096], rot: [0.06, 0, 0.04] },
    { geo: new THREE.BoxGeometry(0.038, 0.032, 0.22), col: col.packTrim, ao: 0.9, pos: [-0.105, 0.52, 0.02] },
    { geo: new THREE.BoxGeometry(0.038, 0.032, 0.22), col: col.packTrim, ao: 0.9, pos: [0.105, 0.52, 0.02] },
  ]);

  const head = mergeParts([
    // Head volume
    { geo: new THREE.SphereGeometry(0.112, 14, 12), col: col.skin, ao: 0.96, pos: [0, 0.115, 0], scale: [0.92, 1.07, 0.97] },
    // Subtle ears
    { geo: new THREE.SphereGeometry(0.024, 8, 6), col: col.skinShade, ao: 0.88, pos: [-0.102, 0.112, 0.008], scale: [0.55, 1.15, 0.8] },
    { geo: new THREE.SphereGeometry(0.024, 8, 6), col: col.skinShade, ao: 0.88, pos: [0.102, 0.112, 0.008], scale: [0.55, 1.15, 0.8] },
    // Minimal clean eyes on front (-Z) so orbiting around looks friendly & finished
    { geo: new THREE.SphereGeometry(0.012, 6, 6), col: col.eye, ao: 0.9, pos: [-0.036, 0.125, -0.101], scale: [0.9, 1.1, 0.6] },
    { geo: new THREE.SphereGeometry(0.012, 6, 6), col: col.eye, ao: 0.9, pos: [0.036, 0.125, -0.101], scale: [0.9, 1.1, 0.6] },
    // Sculpted hair crown + back volume + side tufts
    { geo: new THREE.SphereGeometry(0.118, 14, 10), col: col.hair, ao: 0.94, pos: [0, 0.145, 0.018], scale: [0.96, 0.92, 1.0] },
    { geo: new THREE.SphereGeometry(0.095, 10, 8), col: col.hairSoft, ao: 0.95, pos: [0, 0.18, -0.012], scale: [0.98, 0.62, 0.96] },
    { geo: new THREE.BoxGeometry(0.175, 0.085, 0.065), col: col.hair, ao: 0.88, pos: [0, 0.11, 0.075] },
    { geo: new THREE.BoxGeometry(0.03, 0.07, 0.07), col: col.hair, ao: 0.88, pos: [-0.092, 0.135, 0.018] },
    { geo: new THREE.BoxGeometry(0.03, 0.07, 0.07), col: col.hair, ao: 0.88, pos: [0.092, 0.135, 0.018] },
  ]);

  const armUpper = mergeParts([
    // Short tee sleeve + smooth shoulder cap
    { geo: new THREE.SphereGeometry(0.058, 10, 8), col: col.navy, ao: 0.95, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.056, 0.049, 0.165, 10), col: col.navy, ao: 0.92, pos: [0, -0.082, 0] },
    // Accent sleeve hem trim
    { geo: new THREE.CylinderGeometry(0.05, 0.049, 0.02, 10), col: col.orange, ao: 0.94, pos: [0, -0.168, 0] },
    // Exposed upper arm below sleeve
    { geo: new THREE.CylinderGeometry(0.043, 0.039, 0.11, 10), col: col.skin, ao: 0.92, pos: [0, -0.22, 0] },
  ]);

  const armLower = mergeParts([
    // Elbow joint + forearm + rounded hand
    { geo: new THREE.SphereGeometry(0.04, 8, 6), col: col.skin, ao: 0.92, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.04, 0.033, 0.22, 10), col: col.skin, ao: 0.94, pos: [0, -0.11, 0] },
    { geo: new THREE.SphereGeometry(0.038, 8, 8), col: col.skinShade, ao: 0.92, pos: [0, -0.24, -0.005], scale: [0.85, 1.15, 0.72] },
  ]);

  const legUpper = mergeParts([
    // Hip cap + tailored shorts leg
    { geo: new THREE.SphereGeometry(0.076, 10, 8), col: col.shorts, ao: 0.86, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.078, 0.066, 0.34, 12), col: col.shorts, ao: 0.9, pos: [0, -0.17, 0] },
    // Knee / lower thigh skin peeking below shorts
    { geo: new THREE.CylinderGeometry(0.054, 0.048, 0.11, 10), col: col.skin, ao: 0.92, pos: [0, -0.38, 0] },
  ]);

  const legLower = mergeParts([
    // Knee cap + naturally tapered calf
    { geo: new THREE.SphereGeometry(0.048, 8, 6), col: col.skin, ao: 0.92, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.051, 0.037, 0.27, 10), col: col.skin, ao: 0.93, pos: [0, -0.14, 0] },
    // Crew sock
    { geo: new THREE.CylinderGeometry(0.041, 0.038, 0.105, 10), col: col.sock, ao: 0.94, pos: [0, -0.325, 0] },
    // Sneaker upper (feet touch y = -0.45 -> 0.88 - 0.43 - 0.45 = 0.000 exact)
    { geo: new THREE.BoxGeometry(0.09, 0.068, 0.21), col: col.shoe, ao: 0.95, pos: [0, -0.4, -0.042] },
    // Sneaker toe cap + accent heel
    { geo: new THREE.BoxGeometry(0.086, 0.048, 0.05), col: col.shoe, ao: 0.96, pos: [0, -0.408, -0.145] },
    { geo: new THREE.BoxGeometry(0.092, 0.036, 0.035), col: col.orange, ao: 0.94, pos: [0, -0.398, 0.048] },
    // Dark rubber sole touching exact y = -0.45
    { geo: new THREE.BoxGeometry(0.094, 0.022, 0.255), col: col.sole, ao: 0.8, pos: [0, -0.439, -0.046] },
  ]);

  return { torso, head, armUpper, armLower, legUpper, legLower };
}

/** Wrap angle delta to [-pi, pi]. */
function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const HIP_Y = 0.88;
const HIP_X = 0.09;
const THIGH_LEN = 0.43;
const SHIN_LEN = 0.44;
const SHOULDER_X = 0.205;
const SHOULDER_Y = 0.478;
const UPPER_ARM_LEN = 0.27;
const LOWER_ARM_LEN = 0.24;

interface IkResult {
  upperX: number;
  upperZ: number;
  lowerX: number;
}

const _gripL = new THREE.Vector3();
const _gripR = new THREE.Vector3();
const _pedalL = new THREE.Vector3();
const _pedalR = new THREE.Vector3();
const _ikTarget = new THREE.Vector3();
const _torsoInvQuat = new THREE.Quaternion();
const _ikOut: IkResult = { upperX: 0, upperZ: 0, lowerX: 0 };

/**
 * Analytical 2-bone IK from joint origin to target (dx, dy, dz) in joint-parent space.
 * Bones point along -Y at rest; forward is -Z. bendSign = -1 for legs (knee bends back), +1 for arms (elbow bends forward).
 */
function solveTwoBoneIK(
  dx: number,
  dy: number,
  dz: number,
  l1: number,
  l2: number,
  bendSign: 1 | -1,
  out: IkResult,
): IkResult {
  const distRaw = Math.hypot(dx, dy, dz);
  const d = THREE.MathUtils.clamp(distRaw, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
  const cosBend = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1);
  const bend = Math.PI - Math.acos(cosBend);
  const cosOffset = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const offset = Math.acos(cosOffset);
  const yzDist = Math.hypot(dy, dz);
  const baseAngle = Math.atan2(-dz, -dy);

  out.upperX = baseAngle - bendSign * offset;
  out.lowerX = bendSign * bend;
  out.upperZ = Math.atan2(dx, Math.max(yzDist, 0.05));
  return out;
}

/**
 * Stylized articulated NUS student avatar (~1.72 m tall, feet grounded at y = 0, facing -Z).
 * Uses campus daylight + cascade shadow shader (10 limb meshes sharing 6 geometries + 1 contact shadow = 11 draw calls).
 */
/** Beats a second of the dance, shared with its music. */
export const DANCE_BPS = 2;

export class Character {
  readonly group = new THREE.Group();
  /** Hang a hat here: the origin is the neck, and the hair tops out 0.24 m above it. */
  get head(): THREE.Object3D {
    return this.headPivot;
  }
  private rig = new THREE.Group();
  private bodyRoot = new THREE.Group();
  private torsoPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private armLUpper = new THREE.Group();
  private armLLower = new THREE.Group();
  private armRUpper = new THREE.Group();
  private armRLower = new THREE.Group();
  private legLUpper = new THREE.Group();
  private legLLower = new THREE.Group();
  private legRUpper = new THREE.Group();
  private legRLower = new THREE.Group();
  private torsoMesh: THREE.Mesh;
  private headMesh: THREE.Mesh;
  private armLUpperMesh: THREE.Mesh;
  private armLLowerMesh: THREE.Mesh;
  private armRUpperMesh: THREE.Mesh;
  private armRLowerMesh: THREE.Mesh;
  private legLUpperMesh: THREE.Mesh;
  private legLLowerMesh: THREE.Mesh;
  private legRUpperMesh: THREE.Mesh;
  private legRLowerMesh: THREE.Mesh;
  private geos: LimbGeometries;
  private shadowMesh: THREE.Mesh;
  private shadowMat: THREE.ShaderMaterial;
  private shadowAlpha = { value: 0.4 };
  private bike: BikeRig | null = null;

  facing = 0;
  emote: Emote = 0;
  /** Bike trick pose, radians (app/stunts.ts). */
  trick: { spin: number; pitch: number; lean: number } | null = null;
  /** Food with a kick: the head swells and the whole body shakes. 0 to 1. */
  buzz = 0;
  private emoteShown: Emote = 0;
  private emoteBlend = 0;
  private emoteTime = 0;
  private gaitPhase = 0;
  private idleTime = 0;
  private moveBlend = 0;
  private sprintBlend = 0;
  private airBlend = 0;
  private landSpring = 0;
  private wasGrounded = true;
  private prevVy = 0;
  private turnTilt = 0;
  private bikeWheelAngle = 0;
  private bikeSteer = 0;
  private bikeLean = 0;
  private bikeStopBlend = 0;
  private bikeSettling = false;

  constructor(palette?: CharacterPalette) {
    this.group.add(this.rig);
    this.rig.rotation.order = 'YXZ';
    this.bodyRoot.position.y = HIP_Y;
    this.rig.add(this.bodyRoot);

    this.geos = buildLimbGeometries(resolveColors(palette));

    // --- Torso + Pelvis + Neck + Backpack (1 draw call) ---
    this.torsoMesh = makeMeshFromGeo(this.geos.torso);
    this.torsoPivot.add(this.torsoMesh);
    this.bodyRoot.add(this.torsoPivot);

    // --- Head + Hair (1 draw call) ---
    // Head pivot at y = 0.60 above hip -> world y = 1.48; top of hair at 1.48 + 0.24 = 1.72 m
    this.headPivot.position.set(0, 0.6, -0.006);
    this.headMesh = makeMeshFromGeo(this.geos.head);
    this.headPivot.add(this.headMesh);
    this.torsoPivot.add(this.headPivot);

    // --- Arms (4 draw calls: L/R upper + L/R lower sharing 2 geometries) ---
    this.armLUpper.position.set(-0.205, 0.478, 0);
    this.armLUpperMesh = makeMeshFromGeo(this.geos.armUpper);
    this.armLUpper.add(this.armLUpperMesh);
    this.armLLower.position.set(0, -UPPER_ARM_LEN, 0);
    this.armLLowerMesh = makeMeshFromGeo(this.geos.armLower);
    this.armLLower.add(this.armLLowerMesh);
    this.armLUpper.add(this.armLLower);
    this.torsoPivot.add(this.armLUpper);

    this.armRUpper.position.set(0.205, 0.478, 0);
    this.armRUpperMesh = makeMeshFromGeo(this.geos.armUpper);
    this.armRUpper.add(this.armRUpperMesh);
    this.armRLower.position.set(0, -UPPER_ARM_LEN, 0);
    this.armRLowerMesh = makeMeshFromGeo(this.geos.armLower);
    this.armRLower.add(this.armRLowerMesh);
    this.armRUpper.add(this.armRLower);
    this.torsoPivot.add(this.armRUpper);

    // --- Legs (4 draw calls: L/R upper + L/R lower sharing 2 geometries; bottom of sole hits exact y = 0.00) ---
    this.legLUpper.position.set(-0.09, 0, 0);
    this.legLUpperMesh = makeMeshFromGeo(this.geos.legUpper);
    this.legLUpper.add(this.legLUpperMesh);
    this.legLLower.position.set(0, -THIGH_LEN, 0);
    this.legLLowerMesh = makeMeshFromGeo(this.geos.legLower);
    this.legLLower.add(this.legLLowerMesh);
    this.legLUpper.add(this.legLLower);
    this.bodyRoot.add(this.legLUpper);

    this.legRUpper.position.set(0.09, 0, 0);
    this.legRUpperMesh = makeMeshFromGeo(this.geos.legUpper);
    this.legRUpper.add(this.legRUpperMesh);
    this.legRLower.position.set(0, -THIGH_LEN, 0);
    this.legRLowerMesh = makeMeshFromGeo(this.geos.legLower);
    this.legRLower.add(this.legRLowerMesh);
    this.legRUpper.add(this.legRLower);
    this.bodyRoot.add(this.legRUpper);

    // --- Grounded contact shadow (1 draw call, pinned to groundY below character) ---
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = M.blobShadow(this.shadowAlpha);
    this.shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 2;
    this.group.add(this.shadowMesh);
  }

  /** Rebuild limb vertex colours for a new appearance palette and dispose old geometries cleanly. */
  setPalette(palette?: CharacterPalette) {
    const prev = this.geos;
    const next = buildLimbGeometries(resolveColors(palette));
    this.geos = next;
    this.torsoMesh.geometry = next.torso;
    this.headMesh.geometry = next.head;
    this.armLUpperMesh.geometry = next.armUpper;
    this.armRUpperMesh.geometry = next.armUpper;
    this.armLLowerMesh.geometry = next.armLower;
    this.armRLowerMesh.geometry = next.armLower;
    this.legLUpperMesh.geometry = next.legUpper;
    this.legRUpperMesh.geometry = next.legUpper;
    this.legLLowerMesh.geometry = next.legLower;
    this.legRLowerMesh.geometry = next.legLower;
    prev.torso.dispose();
    prev.head.dispose();
    prev.armUpper.dispose();
    prev.armLower.dispose();
    prev.legUpper.dispose();
    prev.legLower.dispose();
  }

  /** Dispose all owned GPU geometries and per-instance shadow material (leaves shared M.character intact). */
  dispose() {
    this.geos.torso.dispose();
    this.geos.head.dispose();
    this.geos.armUpper.dispose();
    this.geos.armLower.dispose();
    this.geos.legUpper.dispose();
    this.geos.legLower.dispose();
    this.shadowMesh.geometry.dispose();
    this.shadowMat.dispose();
    this.bike?.dispose();
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** True while stride, jump, landing crouch, or turn banking is still easing back to idle. */
  get settling(): boolean {
    return (
      this.moveBlend > 0.01 ||
      this.sprintBlend > 0.01 ||
      this.airBlend > 0.01 ||
      this.landSpring > 0.01 ||
      Math.abs(this.turnTilt) > 0.005 ||
      this.bikeSettling ||
      this.emote === 1 ||
      this.emote === 2 ||
      this.buzz > 0 ||
      Math.abs(this.emoteBlend - (this.emote ? 1 : 0)) > 0.01
    );
  }

  /** Where the legs are in the stride: a foot lands at every half turn past a quarter. */
  get stride() {
    return this.gaitPhase;
  }

  snapFacing(yaw: number) {
    this.facing = yaw;
    this.rig.rotation.y = -yaw;
  }

  /** Place character immediately at feet position without animation lag (used on teleport/area jump). */
  snap(x: number, y: number, z: number, groundY: number, yaw: number) {
    this.facing = yaw;
    this.gaitPhase = 0;
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.airBlend = 0;
    this.landSpring = 0;
    this.turnTilt = 0;
    this.bikeSteer = 0;
    this.bikeLean = 0;
    this.bikeStopBlend = 0;
    this.bikeSettling = false;
    this.wasGrounded = true;
    this.prevVy = 0;
    this.update(0.016, {
      x,
      y,
      z,
      groundY,
      vx: 0,
      vz: 0,
      vy: 0,
      grounded: true,
      sprinting: false,
      moveX: 0,
      moveZ: 0,
    });
  }

  update(dt: number, m: CharacterMotion) {
    this.idleTime += dt;
    this.headPivot.scale.setScalar(1 + this.buzz * (0.75 + 0.12 * Math.sin(this.idleTime * 31)));
    const speed = Math.hypot(m.vx, m.vz);
    const hasIntent = Math.hypot(m.moveX, m.moveZ) > 0.05;

    if (m.biking) {
      this.updateBiking(dt, m, speed, hasIntent);
      return;
    }

    if (this.bike) this.bike.group.visible = false;
    this.bodyRoot.position.z = 0;
    this.bikeSteer = 0;
    this.bikeLean = 0;
    this.bikeStopBlend = 0;
    this.bikeSettling = false;

    // Smooth GTA-style shortest-angle facing toward movement direction.
    let targetTilt = 0;
    if (hasIntent || speed > 0.2) {
      const dx = hasIntent ? m.moveX : m.vx;
      const dz = hasIntent ? m.moveZ : m.vz;
      const targetYaw = Math.atan2(dx, -dz);
      const delta = shortestAngle(this.facing, targetYaw);
      const turnRate = 1 - Math.exp(-dt * (m.grounded ? 12 : 5));
      this.facing += delta * turnRate;
      targetTilt = THREE.MathUtils.clamp(-delta * 0.14 * Math.min(1, speed / 3.2), -0.14, 0.14);
    }
    this.turnTilt += (targetTilt - this.turnTilt) * (1 - Math.exp(-dt * 10));

    // Landing impact impulse when returning to ground from a jump or drop.
    if (m.grounded && !this.wasGrounded && this.prevVy < -1.5) {
      this.landSpring = Math.min(1, (-this.prevVy - 1.2) / 6.5);
    }
    this.wasGrounded = m.grounded;
    this.prevVy = m.vy;
    this.landSpring *= Math.exp(-dt * 14);
    if (this.landSpring < 0.002) this.landSpring = 0;

    // Smooth animation blends.
    const wantMove = m.grounded ? THREE.MathUtils.clamp(speed / 3.0, 0, 1) : 0;
    const wantSprint = m.grounded && m.sprinting ? THREE.MathUtils.clamp((speed - 3.4) / 2.5, 0, 1) : 0;
    const wantAir = m.grounded ? 0 : 1;
    const blendK = 1 - Math.exp(-dt * 12);
    this.moveBlend += (wantMove - this.moveBlend) * blendK;
    this.sprintBlend += (wantSprint - this.sprintBlend) * blendK;
    this.airBlend += (wantAir - this.airBlend) * (1 - Math.exp(-dt * 14));

    if (m.grounded && speed > 0.15) {
      this.gaitPhase = (this.gaitPhase + dt * (2.65 * speed)) % (Math.PI * 2);
    }

    const mv = this.moveBlend;
    const sp = this.sprintBlend;
    const air = this.airBlend;
    const ph = this.gaitPhase;

    // --- Grounded idle + walk + sprint pose ---
    const breath = Math.sin(this.idleTime * 2.1);
    const s = Math.sin(ph);
    const c = Math.cos(ph);

    const legAmp = (0.56 + 0.36 * sp) * mv;
    let legL = s * legAmp;
    let legR = -s * legAmp;
    // Knees bend backward (negative X rotation) during swing-through and soft landing crouch.
    let kneeL = -(Math.max(0, -Math.sin(ph - 0.5)) * (0.85 + 0.55 * sp) + 0.06 * mv);
    let kneeR = -(Math.max(0, Math.sin(ph - 0.5)) * (0.85 + 0.55 * sp) + 0.06 * mv);

    const armAmp = (0.48 + 0.44 * sp) * mv;
    let armL = -s * armAmp + breath * 0.025 * (1 - mv);
    let armR = s * armAmp - breath * 0.025 * (1 - mv);
    // Elbows bend forward (positive X rotation), stronger bend while sprinting.
    let elbowL = (0.2 + 0.72 * sp) * mv + Math.max(0, -s) * (0.26 + 0.28 * sp) * mv + 0.14 * (1 - mv);
    let elbowR = (0.2 + 0.72 * sp) * mv + Math.max(0, s) * (0.26 + 0.28 * sp) * mv + 0.14 * (1 - mv);
    let armSplay = 0.055 + 0.035 * sp;

    // Torso bob: dips gently during wide stride so stance foot stays firmly planted on the ground.
    const strideBob = -(1 - Math.abs(c)) * (0.045 + 0.035 * sp) * mv;
    const landCrouch = this.landSpring * 0.11;
    let hipOffset = strideBob + breath * 0.006 * (1 - mv) - landCrouch;
    let torsoLean = -(0.05 + 0.17 * sp) * mv - this.landSpring * 0.12;
    let torsoTwist = s * (0.07 + 0.06 * sp) * mv;

    // Add landing knee bend.
    if (this.landSpring > 0) {
      legL += this.landSpring * 0.32;
      legR += this.landSpring * 0.32;
      kneeL -= this.landSpring * 0.62;
      kneeR -= this.landSpring * 0.62;
    }

    // --- Airborne jump / fall blend ---
    if (air > 0.002) {
      const rising = THREE.MathUtils.clamp(m.vy / 4.5, -1, 1);
      const jumpLegL = rising > 0 ? 0.58 : 0.24;
      const jumpLegR = rising > 0 ? -0.22 : 0.1;
      const jumpKneeL = rising > 0 ? -0.95 : -0.45;
      const jumpKneeR = rising > 0 ? -0.35 : -0.28;
      const jumpArmL = rising > 0 ? 0.55 : 0.32;
      const jumpArmR = rising > 0 ? -0.32 : 0.32;
      const jumpElbow = rising > 0 ? 0.65 : 0.42;
      const jumpSplay = rising > 0 ? 0.22 : 0.42;
      const jumpLean = rising > 0 ? -0.1 : -0.05;

      legL = THREE.MathUtils.lerp(legL, jumpLegL, air);
      legR = THREE.MathUtils.lerp(legR, jumpLegR, air);
      kneeL = THREE.MathUtils.lerp(kneeL, jumpKneeL, air);
      kneeR = THREE.MathUtils.lerp(kneeR, jumpKneeR, air);
      armL = THREE.MathUtils.lerp(armL, jumpArmL, air);
      armR = THREE.MathUtils.lerp(armR, jumpArmR, air);
      elbowL = THREE.MathUtils.lerp(elbowL, jumpElbow, air);
      elbowR = THREE.MathUtils.lerp(elbowR, jumpElbow, air);
      armSplay = THREE.MathUtils.lerp(armSplay, jumpSplay, air);
      torsoLean = THREE.MathUtils.lerp(torsoLean, jumpLean, air);
      torsoTwist *= 1 - air;
      hipOffset = THREE.MathUtils.lerp(hipOffset, 0.03, air);
    }

    // Apply transforms to rig.
    this.rig.position.set(m.x, m.y, m.z);
    this.rig.rotation.set(0, -this.facing, this.turnTilt);
    this.bodyRoot.position.y = HIP_Y + hipOffset;

    this.torsoPivot.rotation.set(torsoLean, torsoTwist, 0);
    // Head stays level while torso leans forward, with a subtle alive idle sway.
    this.headPivot.rotation.set(
      -torsoLean * 0.78 + breath * 0.015 * (1 - mv),
      -torsoTwist * 0.6 + Math.sin(this.idleTime * 0.65) * 0.045 * (1 - mv) * (1 - air),
      0,
    );

    this.legLUpper.rotation.set(legL, 0, 0);
    this.legLLower.rotation.set(kneeL, 0, 0);
    this.legRUpper.rotation.set(legR, 0, 0);
    this.legRLower.rotation.set(kneeR, 0, 0);

    this.armLUpper.rotation.set(armL, 0, -armSplay);
    this.armLLower.rotation.set(elbowL, 0, 0);
    this.armRUpper.rotation.set(armR, 0, armSplay);
    this.armRLower.rotation.set(elbowR, 0, 0);

    if (this.buzz > 0) this.rig.rotation.z += Math.sin(this.idleTime * 57) * 0.07 * this.buzz;
    this.poseEmote(dt);

    // Pin contact shadow to walkable surface beneath character; soften & fade with jump height.
    const above = Math.max(0, m.y - m.groundY);
    this.shadowMesh.position.set(m.x, m.groundY + 0.022, m.z);
    this.shadowMesh.rotation.y = 0;
    const sRadius = 0.72 + Math.min(0.45, above * 0.14);
    this.shadowMesh.scale.set(sRadius, 1, sRadius);
    this.shadowAlpha.value = 0.42 * Math.exp(-above * 0.55);
  }

  /** Blend the limbs from their walking pose towards the emote. */
  private poseEmote(dt: number) {
    if (this.emote && this.emote !== this.emoteShown) {
      this.emoteShown = this.emote;
      this.emoteTime = 0;
    }
    this.emoteBlend += ((this.emote ? 1 : 0) - this.emoteBlend) * (1 - Math.exp(-dt * 9));
    if (!this.emote && this.emoteBlend < 0.01) {
      this.emoteBlend = 0;
      this.emoteShown = 0;
      return;
    }
    this.emoteTime += dt;
    const k = this.emoteBlend,
      t = this.emoteTime,
      ease = (r: THREE.Euler, x: number, y: number, z: number) =>
        r.set(r.x + (x - r.x) * k, r.y + (y - r.y) * k, r.z + (z - r.z) * k);
    if (this.emoteShown === 1) {
      ease(this.armRUpper.rotation, 0, 0, 2.45);
      ease(this.armRLower.rotation, 0, 0, Math.sin(t * 13) * 0.55 + 0.2);
      ease(this.torsoPivot.rotation, 0, 0, -0.1);
    } else if (this.emoteShown === 2) {
      // The chicken dance: elbows flap on the beat, knees dip, and a quarter turn every bar.
      const beat = t * Math.PI * 2 * DANCE_BPS,
        flap = Math.abs(Math.sin(beat)),
        bar = Math.floor((t * DANCE_BPS) / 4),
        turn = bar + THREE.MathUtils.smoothstep((t * DANCE_BPS) / 4 - bar, 0.85, 1);
      this.bodyRoot.position.y -= flap * 0.09 * k;
      this.rig.rotation.y += turn * (Math.PI / 2) * k;
      ease(this.torsoPivot.rotation, -0.18, Math.sin(beat / 2) * 0.35, Math.sin(beat) * 0.12);
      ease(this.armLUpper.rotation, 0.2, 0, -0.5 - flap * 0.75);
      ease(this.armRUpper.rotation, 0.2, 0, 0.5 + flap * 0.75);
      ease(this.armLLower.rotation, 0.4, 0, 2.1);
      ease(this.armRLower.rotation, 0.4, 0, -2.1);
      ease(this.legLUpper.rotation, 0.38 * flap, 0, -0.14);
      ease(this.legRUpper.rotation, 0.38 * flap, 0, 0.14);
      ease(this.legLLower.rotation, -0.8 * flap, 0, 0);
      ease(this.legRLower.rotation, -0.8 * flap, 0, 0);
    } else {
      this.bodyRoot.position.y += (0.13 - this.bodyRoot.position.y) * k;
      ease(this.torsoPivot.rotation, 0.16, 0, 0);
      ease(this.headPivot.rotation, -0.1, Math.sin(this.idleTime * 0.65) * 0.12, 0);
      ease(this.legLUpper.rotation, 1.42, 0, -0.1);
      ease(this.legRUpper.rotation, 1.75, 0, 0.06);
      ease(this.legLLower.rotation, -0.12, 0, 0);
      ease(this.legRLower.rotation, -0.75, 0, 0);
      ease(this.armLUpper.rotation, -0.72, 0, -0.28);
      ease(this.armRUpper.rotation, -0.72, 0, 0.28);
      ease(this.armLLower.rotation, 0.1, 0, 0);
      ease(this.armRLower.rotation, 0.1, 0, 0);
    }
  }

  private updateBiking(dt: number, m: CharacterMotion, speed: number, hasIntent: boolean) {
    if (!this.bike) {
      this.bike = new BikeRig();
      this.rig.add(this.bike.group);
    }
    this.bike.group.visible = true;

    // Reset walking blends cleanly so dismounting resumes from a crisp neutral stance.
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.airBlend = 0;
    this.landSpring = 0;
    this.turnTilt = 0;
    this.wasGrounded = m.grounded;
    this.prevVy = m.vy;

    // Smoothly align facing with bicycle travel direction.
    let turnDelta = 0;
    if (hasIntent || speed > 0.2) {
      const dx = hasIntent ? m.moveX : m.vx;
      const dz = hasIntent ? m.moveZ : m.vz;
      const targetYaw = Math.atan2(dx, -dz);
      turnDelta = shortestAngle(this.facing, targetYaw);
      const turnRate = 1 - Math.exp(-dt * (m.grounded ? 11 : 4.5));
      this.facing += turnDelta * turnRate;
    }

    // Steering, wheel spin, stop-foot blend, and banking lean.
    const steerK = 1 - Math.exp(-dt * 12);
    const inferredSteer = THREE.MathUtils.clamp(turnDelta * 1.15, -0.45, 0.45);
    const targetSteer = m.bikeSteer !== undefined ? THREE.MathUtils.clamp(m.bikeSteer, -0.55, 0.55) : inferredSteer;
    this.bikeSteer += (targetSteer - this.bikeSteer) * steerK;
    if (Math.abs(this.bikeSteer) < 0.001 && Math.abs(targetSteer) < 0.001) this.bikeSteer = 0;

    if (m.wheelSpin !== undefined) {
      this.bikeWheelAngle = m.wheelSpin;
    } else if (m.grounded && speed > 0.05) {
      this.bikeWheelAngle += (speed * dt) / BIKE_WHEEL_RADIUS;
    }

    const wantStop = m.grounded && speed < 0.25 ? 1 : 0;
    this.bikeStopBlend += (wantStop - this.bikeStopBlend) * (1 - Math.exp(-dt * 10));

    const speedFactor = THREE.MathUtils.clamp(speed / 5.5, 0, 1);
    const inferredLean = THREE.MathUtils.clamp(turnDelta * 0.45 * speedFactor, -0.3, 0.3);
    const ridingLean = m.bikeLean !== undefined ? THREE.MathUtils.clamp(m.bikeLean, -0.36, 0.36) : inferredLean;
    // Slight left rest tilt when stopped with left foot planted on ground.
    const targetLean = THREE.MathUtils.lerp(ridingLean, -0.075, this.bikeStopBlend);
    this.bikeLean += (targetLean - this.bikeLean) * (1 - Math.exp(-dt * 10));
    if (Math.abs(this.bikeLean) < 0.001 && Math.abs(targetLean) < 0.001) this.bikeLean = 0;
    this.bikeSettling =
      Math.abs(targetSteer - this.bikeSteer) > 0.004 ||
      Math.abs(targetLean - this.bikeLean) > 0.004 ||
      Math.abs(wantStop - this.bikeStopBlend) > 0.01;

    const crankAngle = this.bikeWheelAngle * BIKE_CRANK_RATIO;
    this.bike.update(this.bikeSteer, this.bikeWheelAngle, crankAngle);

    // Position rig (bike tire bottoms sit at y = 0, banking leans cleanly around tire contact line).
    this.rig.position.set(m.x, m.y, m.z);
    this.rig.rotation.set(0, -this.facing, -this.bikeLean);
    if (this.trick) this.rig.rotation.set(this.trick.pitch, -this.facing - this.trick.spin, -this.bikeLean - this.trick.lean);

    const stop = this.bikeStopBlend;
    const breath = Math.sin(this.idleTime * 2.1);
    const cadenceRock = Math.sin(crankAngle) * (1 - stop);

    // Seated hip on commuter saddle (drops slightly forward when resting one foot down at a stop).
    const hipY = THREE.MathUtils.lerp(0.955, 0.89, stop) + Math.abs(cadenceRock) * 0.01;
    const hipZ = THREE.MathUtils.lerp(0.19, 0.145, stop);
    this.bodyRoot.position.set(0, hipY, hipZ);

    // Forward-leaning commuter torso that twists subtly into handlebar turns.
    const fastRatio = THREE.MathUtils.clamp((speed - 2.0) / 6.0, 0, 1);
    const torsoLean = THREE.MathUtils.lerp(-0.42 - 0.1 * fastRatio, -0.26, stop) + breath * 0.012 * stop;
    const torsoTwist = -this.bikeSteer * 0.22 + cadenceRock * 0.03;
    const torsoRoll = cadenceRock * 0.025;
    this.torsoPivot.rotation.set(torsoLean, torsoTwist, torsoRoll);

    // Head stays level looking down the road and glances subtly into turns.
    this.headPivot.rotation.set(
      -torsoLean * 0.85 + breath * 0.012 * stop,
      -this.bikeSteer * 0.35 + Math.sin(this.idleTime * 0.65) * 0.04 * stop,
      -torsoRoll * 0.5,
    );

    // --- Pedaling legs via 2-bone IK onto orbiting crank pedals (left foot plants gently when stopped) ---
    this.bike.getPedalLocalPositions(crankAngle, _pedalL, _pedalR);
    if (stop > 0.001) {
      _pedalL.x = THREE.MathUtils.lerp(_pedalL.x, -0.22, stop);
      _pedalL.y = THREE.MathUtils.lerp(_pedalL.y, 0.01, stop);
      _pedalL.z = THREE.MathUtils.lerp(_pedalL.z, 0.12, stop);
    }

    const legIkL = solveTwoBoneIK(
      _pedalL.x + HIP_X,
      _pedalL.y - hipY,
      _pedalL.z - hipZ,
      THIGH_LEN,
      SHIN_LEN,
      -1,
      _ikOut,
    );
    this.legLUpper.rotation.set(legIkL.upperX, 0, legIkL.upperZ);
    this.legLLower.rotation.set(legIkL.lowerX, 0, 0);

    const legIkR = solveTwoBoneIK(
      _pedalR.x - HIP_X,
      _pedalR.y - hipY,
      _pedalR.z - hipZ,
      THIGH_LEN,
      SHIN_LEN,
      -1,
      _ikOut,
    );
    this.legRUpper.rotation.set(legIkR.upperX, 0, legIkR.upperZ);
    this.legRLower.rotation.set(legIkR.lowerX, 0, 0);

    // --- Arms reaching onto steered handlebar grips via 2-bone IK in torsoPivot local space ---
    this.bike.getGripLocalPositions(this.bikeSteer, _gripL, _gripR);
    _torsoInvQuat.setFromEuler(this.torsoPivot.rotation).invert();

    _ikTarget.set(_gripL.x, _gripL.y - hipY, _gripL.z - hipZ).applyQuaternion(_torsoInvQuat);
    const armIkL = solveTwoBoneIK(
      _ikTarget.x + SHOULDER_X,
      _ikTarget.y - SHOULDER_Y,
      _ikTarget.z,
      UPPER_ARM_LEN,
      LOWER_ARM_LEN,
      1,
      _ikOut,
    );
    this.armLUpper.rotation.set(armIkL.upperX, 0, armIkL.upperZ);
    this.armLLower.rotation.set(armIkL.lowerX, 0, 0);

    _ikTarget.set(_gripR.x, _gripR.y - hipY, _gripR.z - hipZ).applyQuaternion(_torsoInvQuat);
    const armIkR = solveTwoBoneIK(
      _ikTarget.x - SHOULDER_X,
      _ikTarget.y - SHOULDER_Y,
      _ikTarget.z,
      UPPER_ARM_LEN,
      LOWER_ARM_LEN,
      1,
      _ikOut,
    );
    this.armRUpper.rotation.set(armIkR.upperX, 0, armIkR.upperZ);
    this.armRLower.rotation.set(armIkR.lowerX, 0, 0);

    // Elongated grounded contact shadow aligned with the bicycle frame.
    const above = Math.max(0, m.y - m.groundY);
    this.shadowMesh.position.set(m.x, m.groundY + 0.022, m.z);
    this.shadowMesh.rotation.y = -this.facing;
    const sRadius = 0.72 + Math.min(0.45, above * 0.14);
    this.shadowMesh.scale.set(sRadius * 0.85, 1, sRadius * 2.15);
    this.shadowAlpha.value = 0.44 * Math.exp(-above * 0.55);
  }
}
