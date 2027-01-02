import './world-interact.css';
import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

export type WorldInteractEventKind =
  | 'splash'
  | 'cannonball'
  | 'lap'
  | 'drink'
  | 'sit'
  | 'goal'
  | 'geyser'
  | 'diving_board';

export interface WorldInteractDeps {
  scene: THREE.Scene;
  walk: Walk;
  phone: boolean;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  getPlayerYaw: () => number;
  getPlayerVel: () => THREE.Vector3;
  isWalkMode: () => boolean;
  isRidingOrDriving: () => boolean;
  setSwimming: (waterY: number | null, depth?: number) => void;
  applyImpulse: (vx: number, vy: number, vz: number) => void;
  setSpeedBoost: (seconds: number, factor: number) => void;
  setSeatedPose: (x: number, feetY: number, z: number, yaw: number) => void;
  onSitChange: (sitting: boolean) => void;
  spendCredits: (amount: number) => boolean;
  onEvent: (kind: WorldInteractEventKind, label: string, points: number) => void;
  onToast: (msg: string, ms?: number) => void;
  wake: () => void;
}

type RGB = [number, number, number];
type Vec2 = readonly [number, number];

interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

interface PoolZone {
  id: string;
  name: string;
  surfaceY: number;
  depth: number;
  deep: boolean;
  poly: readonly Vec2[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
}

interface DivingBoardItem {
  id: string;
  pool: PoolZone;
  x: number;
  y: number;
  z: number;
  yaw: number;
  dirX: number;
  dirZ: number;
  tipX: number;
  tipZ: number;
  grounded: boolean;
  cooldown: number;
  flexPhase: number;
  flexAmp: number;
  group: THREE.Group;
  plank: THREE.Mesh;
}

interface VendingItem {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  grounded: boolean;
  cooldown: number;
  group: THREE.Group;
}

interface BenchItem {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  dirX: number;
  dirZ: number;
  grounded: boolean;
  group: THREE.Group;
}

interface BallItem {
  kind: 'beach' | 'soccer';
  radius: number;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  kickCooldown: number;
  goalResetTimer: number;
  goalResetX: number;
  goalResetZ: number;
  inPool: PoolZone | null;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
}

interface GoalItem {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  fwdX: number;
  fwdZ: number;
  rightX: number;
  rightZ: number;
  grounded: boolean;
  cooldown: number;
  group: THREE.Group;
}

interface HydrantItem {
  id: string;
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  activeTimer: number;
  emitAccum: number;
  launchCooldown: number;
  group: THREE.Group;
}

interface DropletSlot {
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
  gravity: number;
  drag: number;
}

interface RippleSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
}

const DROPLET_POOL = 180;
const RIPPLE_POOL = 16;
const WATER_COLORS = [0xffffff, 0xe0f7ff, 0x7dd3fc, 0x38bdf8, 0x22d3ee] as const;
const FIZZ_COLORS = [0x22d3ee, 0xfbbf24, 0xf472b6, 0x4ade80, 0xffffff] as const;
const GOAL_COLORS = [0xf59e0b, 0xfef08a, 0x22d3ee, 0x4ade80, 0xf97316, 0xffffff] as const;

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nmat = new THREE.Matrix3();
const _col = new THREE.Color();
const _rollAxis = new THREE.Vector3();
const _rollQuat = new THREE.Quaternion();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

/** Merge primitives into one indexed BufferGeometry with per-vertex sRGB + AO (`aCol`) for `M.character`. */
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

function makePoolZone(
  id: string,
  name: string,
  surfaceY: number,
  depth: number,
  deep: boolean,
  poly: readonly Vec2[],
): PoolZone {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sx = 0;
  let sz = 0;
  for (const [x, z] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    sx += x;
    sz += z;
  }
  const n = Math.max(1, poly.length);
  return { id, name, surfaceY, depth, deep, poly, minX, maxX, minZ, maxZ, cx: sx / n, cz: sz / n };
}

function buildStripPoly(ax: number, az: number, bx: number, bz: number, width: number): Vec2[] {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width * 0.5);
  const nz = (dx / len) * (width * 0.5);
  return [
    [ax + nx, az + nz],
    [bx + nx, bz + nz],
    [bx - nx, bz - nz],
    [ax - nx, az - nz],
  ];
}

function buildIndoorPoolPoly(): Vec2[] {
  const ox = -73.23;
  const oz = -317.15;
  const ex = -78.19;
  const ez = -379.9;
  const dx = ex - ox;
  const dz = ez - oz;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  // West (-X) perpendicular to north-going axis
  const wx = uz;
  const wz = -ux;
  const pt = (u: number, v: number): Vec2 => [ox + ux * u + wx * v, oz + uz * u + wz * v];
  return [pt(8.5, 5.6), pt(58.5, 5.6), pt(58.5, 26.6), pt(8.5, 26.6)];
}

function pointInPool(pool: PoolZone, x: number, z: number): boolean {
  if (x < pool.minX || x > pool.maxX || z < pool.minZ || z > pool.maxZ) return false;
  const poly = pool.poly;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if (zi === zj) continue;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Build a striped 6-panel colorful beach ball BufferGeometry with vertex colors (`aCol`). */
function buildBeachBallGeometry(radius: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 18, 12);
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 4);
  const palette: readonly RGB[] = [
    hex(0xef4444), // red
    hex(0xffffff), // white
    hex(0xfacc15), // yellow
    hex(0x0ea5e9), // sky cyan
    hex(0xf97316), // orange
    hex(0x22c55e), // green
  ];
  const white = hex(0xffffff);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = vy / radius;
    let c: RGB;
    if (Math.abs(ny) > 0.84) {
      c = white;
    } else {
      const ang = Math.atan2(vz, vx) + Math.PI;
      const idx = Math.floor((ang / (Math.PI * 2)) * 6) % 6;
      c = palette[idx];
    }
    const o = i * 4;
    col[o] = c[0];
    col[o + 1] = c[1];
    col[o + 2] = c[2];
    col[o + 3] = 0.96;
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  return g;
}

/** Build a crisp black-and-white paneled soccer ball BufferGeometry with vertex colors (`aCol`). */
function buildSoccerBallGeometry(radius: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, 2);
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 4);
  const white = hex(0xf4f6f8);
  const dark = hex(0x1e242e);
  // 12 icosahedron pentagon patch centers
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const rawCenters: readonly [number, number, number][] = [
    [-1, phi, 0],
    [1, phi, 0],
    [-1, -phi, 0],
    [1, -phi, 0],
    [0, -1, phi],
    [0, 1, phi],
    [0, -1, -phi],
    [0, 1, -phi],
    [phi, 0, -1],
    [phi, 0, 1],
    [-phi, 0, -1],
    [-phi, 0, 1],
  ];
  const centers = rawCenters.map(([cx, cy, cz]) => {
    const l = Math.hypot(cx, cy, cz);
    return [cx / l, cy / l, cz / l] as const;
  });

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / radius;
    const ny = pos.getY(i) / radius;
    const nz = pos.getZ(i) / radius;
    let patch = false;
    for (let k = 0; k < centers.length; k++) {
      const c = centers[k];
      if (nx * c[0] + ny * c[1] + nz * c[2] > 0.875) {
        patch = true;
        break;
      }
    }
    const rgb = patch ? dark : white;
    const o = i * 4;
    col[o] = rgb[0];
    col[o + 1] = rgb[1];
    col[o + 2] = rgb[2];
    col[o + 3] = 0.96;
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  return g;
}

function buildDivingBoardBaseGeometry(): THREE.BufferGeometry {
  const steel = hex(0xd4dce6);
  const darkSteel = hex(0x475569);
  const concrete = hex(0xc8ccd2);
  const blueAccent = hex(0x0284c7);
  return mergeParts([
    // Concrete anchor plinth at back (z = +0.55..+1.35)
    { geo: new THREE.BoxGeometry(0.95, 0.22, 1.45), col: concrete, ao: 0.9, pos: [0, 0.11, 0.65] },
    // Rear anchor post + fulcrum stand
    { geo: new THREE.CylinderGeometry(0.08, 0.11, 0.92, 10), col: darkSteel, ao: 0.92, pos: [0, 0.56, 1.05] },
    { geo: new THREE.BoxGeometry(0.68, 0.85, 0.28), col: blueAccent, ao: 0.94, pos: [0, 0.54, 0.12] },
    // Fulcrum wheel roller
    { geo: new THREE.CylinderGeometry(0.08, 0.08, 0.72, 10), col: steel, ao: 0.96, pos: [0, 0.98, 0.02], rot: [0, 0, Math.PI / 2] },
    // Twin side handrails
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.92, 8), col: steel, ao: 0.96, pos: [-0.36, 1.28, 1.02] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.92, 8), col: steel, ao: 0.96, pos: [0.36, 1.28, 1.02] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.78, 8), col: steel, ao: 0.96, pos: [-0.36, 1.32, 0.15] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.78, 8), col: steel, ao: 0.96, pos: [0.36, 1.32, 0.15] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.96, 8), col: steel, ao: 0.97, pos: [-0.36, 1.72, 0.58], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.96, 8), col: steel, ao: 0.97, pos: [0.36, 1.72, 0.58], rot: [Math.PI / 2, 0, 0] },
  ]);
}

function buildDivingBoardPlankGeometry(): THREE.BufferGeometry {
  const boardWhite = hex(0xf3f6fa);
  const orangeGrip = hex(0xef7c00);
  const cyanStripe = hex(0x06b6d4);
  // Pivot is at rear hinge (0, 1.04, 1.05); plank extends forward toward -Z by 3.1 m (overhanging pool!)
  return mergeParts([
    { geo: new THREE.BoxGeometry(0.56, 0.075, 3.1), col: boardWhite, ao: 0.97, pos: [0, 0, -1.52] },
    { geo: new THREE.BoxGeometry(0.46, 0.014, 0.52), col: orangeGrip, ao: 0.98, pos: [0, 0.042, -2.74] },
    { geo: new THREE.BoxGeometry(0.46, 0.012, 0.12), col: cyanStripe, ao: 0.98, pos: [0, 0.042, -2.35] },
    { geo: new THREE.BoxGeometry(0.46, 0.012, 0.12), col: cyanStripe, ao: 0.98, pos: [0, 0.042, -1.2] },
  ]);
}

function buildVendingBodyGeometry(): THREE.BufferGeometry {
  const navy = hex(0x16243b);
  const crimson = hex(0xd9383a);
  const darkTrim = hex(0x1f2937);
  const orange = hex(0xf59e0b);
  const slot = hex(0x0b111c);
  const silver = hex(0xcbd5e1);
  // Front faces -Z, grounded at y = 0
  return mergeParts([
    // Main chassis
    { geo: new THREE.BoxGeometry(1.06, 1.96, 0.78), col: navy, ao: 0.93, pos: [0, 0.98, 0] },
    // Bold crimson side & top bezel accents
    { geo: new THREE.BoxGeometry(1.1, 0.24, 0.82), col: crimson, ao: 0.96, pos: [0, 1.88, -0.01] },
    { geo: new THREE.BoxGeometry(0.08, 1.78, 0.8), col: crimson, ao: 0.92, pos: [-0.52, 0.92, 0] },
    { geo: new THREE.BoxGeometry(0.08, 1.78, 0.8), col: crimson, ao: 0.92, pos: [0.52, 0.92, 0] },
    // NUS orange energy-drink marquee bar
    { geo: new THREE.BoxGeometry(0.84, 0.12, 0.04), col: orange, ao: 0.99, pos: [0, 1.88, -0.42] },
    // Dark recessed display frame + dispensing chute
    { geo: new THREE.BoxGeometry(0.76, 1.04, 0.06), col: darkTrim, ao: 0.88, pos: [-0.08, 1.18, -0.38] },
    { geo: new THREE.BoxGeometry(0.78, 0.34, 0.12), col: slot, ao: 0.82, pos: [-0.04, 0.34, -0.36] },
    // Keypad & coin slot panel on right
    { geo: new THREE.BoxGeometry(0.18, 0.56, 0.05), col: silver, ao: 0.94, pos: [0.38, 1.12, -0.39] },
    { geo: new THREE.BoxGeometry(0.11, 0.16, 0.04), col: slot, ao: 0.85, pos: [0.38, 1.24, -0.41] },
    // Rubber feet
    { geo: new THREE.BoxGeometry(0.96, 0.06, 0.68), col: slot, ao: 0.8, pos: [0, 0.03, 0] },
  ]);
}

function buildBenchGeometry(): THREE.BufferGeometry {
  const teak = hex(0xb8743c);
  const teakLight = hex(0xcf894c);
  const steel = hex(0x28303d);
  // Bench faces -Z, seat height ~0.46 m, width 1.86 m
  return mergeParts([
    // 3 horizontal timber seat slats
    { geo: new THREE.BoxGeometry(1.86, 0.048, 0.14), col: teakLight, ao: 0.96, pos: [0, 0.45, -0.15] },
    { geo: new THREE.BoxGeometry(1.86, 0.048, 0.14), col: teak, ao: 0.95, pos: [0, 0.44, 0.01] },
    { geo: new THREE.BoxGeometry(1.86, 0.048, 0.14), col: teakLight, ao: 0.94, pos: [0, 0.43, 0.17] },
    // 2 angled timber backrest slats on +Z
    { geo: new THREE.BoxGeometry(1.86, 0.13, 0.042), col: teak, ao: 0.95, pos: [0, 0.68, 0.27], rot: [-0.2, 0, 0] },
    { geo: new THREE.BoxGeometry(1.86, 0.13, 0.042), col: teakLight, ao: 0.96, pos: [0, 0.85, 0.305], rot: [-0.2, 0, 0] },
    // Left & right powder-coated steel frames + armrests
    { geo: new THREE.BoxGeometry(0.065, 0.44, 0.46), col: steel, ao: 0.88, pos: [-0.78, 0.22, 0.02] },
    { geo: new THREE.BoxGeometry(0.065, 0.44, 0.46), col: steel, ao: 0.88, pos: [0.78, 0.22, 0.02] },
    { geo: new THREE.BoxGeometry(0.055, 0.52, 0.06), col: steel, ao: 0.9, pos: [-0.78, 0.68, 0.27], rot: [-0.2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.055, 0.52, 0.06), col: steel, ao: 0.9, pos: [0.78, 0.68, 0.27], rot: [-0.2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.06, 0.045, 0.44), col: steel, ao: 0.92, pos: [-0.88, 0.62, 0.04] },
    { geo: new THREE.BoxGeometry(0.06, 0.045, 0.44), col: steel, ao: 0.92, pos: [0.88, 0.62, 0.04] },
    { geo: new THREE.BoxGeometry(0.05, 0.2, 0.05), col: steel, ao: 0.9, pos: [-0.88, 0.52, -0.14] },
    { geo: new THREE.BoxGeometry(0.05, 0.2, 0.05), col: steel, ao: 0.9, pos: [0.88, 0.52, -0.14] },
  ]);
}

function buildMiniGoalGeometry(): THREE.BufferGeometry {
  const white = hex(0xf8fafc);
  const netGrey = hex(0xdbe3ec);
  const orange = hex(0xef7c00);
  // Goal mouth at z = 0 facing -Z; width = 3.1 m (x = -1.55..+1.55), height = 1.82 m, depth = 1.05 m toward +Z
  const parts: PartSpec[] = [
    // Left & right posts + crossbar
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 1.82, 10), col: white, ao: 0.97, pos: [-1.55, 0.91, 0] },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 1.82, 10), col: white, ao: 0.97, pos: [1.55, 0.91, 0] },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 3.2, 10), col: white, ao: 0.98, pos: [0, 1.82, 0], rot: [0, 0, Math.PI / 2] },
    // Orange corner sleeves for crisp readability
    { geo: new THREE.CylinderGeometry(0.062, 0.062, 0.22, 10), col: orange, ao: 0.98, pos: [-1.55, 1.72, 0] },
    { geo: new THREE.CylinderGeometry(0.062, 0.062, 0.22, 10), col: orange, ao: 0.98, pos: [1.55, 1.72, 0] },
    // Rear ground frame + angled back stanchions
    { geo: new THREE.CylinderGeometry(0.036, 0.036, 3.1, 8), col: white, ao: 0.92, pos: [0, 0.04, 1.05], rot: [0, 0, Math.PI / 2] },
    { geo: new THREE.CylinderGeometry(0.036, 0.036, 1.05, 8), col: white, ao: 0.92, pos: [-1.55, 0.04, 0.525], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.036, 0.036, 1.05, 8), col: white, ao: 0.92, pos: [1.55, 0.04, 0.525], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.034, 0.034, 2.08, 8), col: white, ao: 0.94, pos: [-1.55, 0.92, 0.52], rot: [-0.52, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.034, 0.034, 2.08, 8), col: white, ao: 0.94, pos: [1.55, 0.92, 0.52], rot: [-0.52, 0, 0] },
  ];
  // Lightweight crisp net mesh bars across the back
  for (let i = -3; i <= 3; i++) {
    parts.push({
      geo: new THREE.CylinderGeometry(0.01, 0.01, 2.04, 4),
      col: netGrey,
      ao: 0.95,
      pos: [i * 0.44, 0.92, 0.52],
      rot: [-0.52, 0, 0],
    });
  }
  for (let j = 1; j <= 4; j++) {
    const t = j / 5;
    parts.push({
      geo: new THREE.CylinderGeometry(0.01, 0.01, 3.08, 4),
      col: netGrey,
      ao: 0.95,
      pos: [0, t * 1.8, (1 - t) * 1.04],
      rot: [0, 0, Math.PI / 2],
    });
  }
  return mergeParts(parts);
}

function buildHydrantGeometry(): THREE.BufferGeometry {
  const red = hex(0xdc2626);
  const redDark = hex(0x991b1b);
  const silver = hex(0xdbe2ea);
  const brass = hex(0xf59e0b);
  return mergeParts([
    // Concrete/iron base flange
    { geo: new THREE.CylinderGeometry(0.24, 0.28, 0.1, 10), col: redDark, ao: 0.88, pos: [0, 0.05, 0] },
    // Main hydrant barrel
    { geo: new THREE.CylinderGeometry(0.16, 0.18, 0.62, 12), col: red, ao: 0.95, pos: [0, 0.4, 0] },
    // Upper collar ring + dome bonnet
    { geo: new THREE.CylinderGeometry(0.2, 0.19, 0.07, 12), col: redDark, ao: 0.92, pos: [0, 0.72, 0] },
    { geo: new THREE.SphereGeometry(0.16, 10, 8), col: red, ao: 0.97, pos: [0, 0.75, 0], scale: [1, 0.68, 1] },
    // Brass top valve nut
    { geo: new THREE.CylinderGeometry(0.045, 0.052, 0.09, 6), col: brass, ao: 0.98, pos: [0, 0.88, 0] },
    // Left, right & front silver hose nozzle caps
    { geo: new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), col: silver, ao: 0.96, pos: [-0.19, 0.56, 0], rot: [0, 0, Math.PI / 2] },
    { geo: new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), col: silver, ao: 0.96, pos: [0.19, 0.56, 0], rot: [0, 0, Math.PI / 2] },
    { geo: new THREE.CylinderGeometry(0.072, 0.072, 0.1, 8), col: silver, ao: 0.96, pos: [0, 0.48, -0.18], rot: [Math.PI / 2, 0, 0] },
  ]);
}

/** Lightweight self-contained WebAudio SFX helper; never throws and respects global mute state. */
class InteractAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private isMuted(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('nus-audio-muted');
        if (stored === '1' || stored === 'true') return true;
      }
    } catch {
      // ignore storage restrictions
    }
    if (typeof document !== 'undefined') {
      const btn = document.getElementById('mute-btn');
      if (btn && btn.getAttribute('aria-pressed') === 'true') return true;
    }
    return false;
  }

  private ensure(): AudioContext | null {
    if (this.isMuted() || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const g = window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
      const Ctor = g.AudioContext ?? g.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuf && this.ctx) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * 1.0), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  splash(intensity = 0.7): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(650 + intensity * 700, now);
    filt.frequency.exponentialRampToValueAtTime(220, now + 0.32 + intensity * 0.28);
    filt.Q.value = 0.9;
    const gain = ctx.createGain();
    const vol = Math.min(0.28, 0.08 + intensity * 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.3 + intensity * 0.32);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.36 + intensity * 0.34);

    if (intensity > 0.9) {
      // Deep cannonball thump
      const osc = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.26);
      g2.gain.setValueAtTime(0.2, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g2).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  stroke(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(520, now);
    filt.frequency.exponentialRampToValueAtTime(1100, now + 0.14);
    filt.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.2);
  }

  vending(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    // Mechanical clunk
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    // Bright can-pop fizz
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3600, now + 0.12);
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.001, now + 0.12);
    fg.gain.linearRampToValueAtTime(0.11, now + 0.16);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    src.connect(hp).connect(fg).connect(ctx.destination);
    src.start(now + 0.12);
    src.stop(now + 0.46);
  }

  boing(pitchMul = 1): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190 * pitchMul, now);
    osc.frequency.exponentialRampToValueAtTime(390 * pitchMul, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(140 * pitchMul, now + 0.22);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  springboard(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(295, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.36);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  geyser(): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.58);
  }

  goal(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(notes[i], t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuf = null;
  }
}

export class WorldInteract {
  private deps: WorldInteractDeps;
  private root = new THREE.Group();
  private audio = new InteractAudio();

  private pools: PoolZone[] = [];
  private boards: DivingBoardItem[] = [];
  private vendings: VendingItem[] = [];
  private benches: BenchItem[] = [];
  private balls: BallItem[] = [];
  private goals: GoalItem[] = [];
  private hydrants: HydrantItem[] = [];

  // Shared GPU geometries & materials owned by this system (disposed in dispose())
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];

  // Pooled water droplets & confetti burst particles (1 draw call)
  private dropletMesh: THREE.InstancedMesh;
  private droplets: DropletSlot[] = [];
  private nextDroplet = 0;
  private activeDroplets = 0;

  // Pooled expanding water surface ripple rings
  private ripples: RippleSlot[] = [];
  private nextRipple = 0;
  private activeRipples = 0;

  // Player swimming & water-entry state
  private activePool: PoolZone | null = null;
  private recentPeakFeet = 0;
  private recentPeakTimer = 0;
  private swimDist = 0;
  private lastSwimX = 0;
  private lastSwimZ = 0;
  private swimStrokeTimer = 0;
  private splashCooldown = 0;
  private wadeCooldown = 0;
  private clock = 0;

  // Bench sitting state
  private seatedBench: BenchItem | null = null;
  private sitLockTimer = 0;
  private onKeyDown: (e: KeyboardEvent) => void;

  // Nearest interactable prompt cache
  private _prompt = '';
  private nearTarget:
    | { kind: 'board'; item: DivingBoardItem }
    | { kind: 'vending'; item: VendingItem }
    | { kind: 'bench'; item: BenchItem }
    | { kind: 'hydrant'; item: HydrantItem }
    | null = null;

  // HUD elements
  private swimHudEl: HTMLDivElement | null = null;
  private swimTextEl: HTMLSpanElement | null = null;
  private swimVignetteEl: HTMLDivElement | null = null;
  private hudVisible = false;
  private hidden = false;
  private anyBallMoving = false;
  private anyGeyserActive = false;
  private anyBoardFlexing = false;

  constructor(deps: WorldInteractDeps) {
    this.deps = deps;
    this.deps.scene.add(this.root);

    // 1. Pools & water zones
    this.pools = [
      makePoolZone('usc-50m', 'USC Olympic Pool', 13.76, 1.8, true, [
        [-65.64, -383.44],
        [-40.32, -385.42],
        [-36.39, -335.14],
        [-61.71, -333.17],
      ]),
      makePoolZone('usc-25m', 'USC Training Pool', 13.76, 1.4, true, [
        [-60.5, -327.8],
        [-36.0, -329.7],
        [-34.9, -315.7],
        [-59.4, -313.8],
      ]),
      makePoolZone('usc-indoor', 'USC Indoor Pool', 13.58, 1.8, true, buildIndoorPoolPoly()),
      makePoolZone('src-infinity', 'SRC Infinity Pool', 19.85, 1.5, true, [
        [-445.5, -970.5],
        [-442.2, -953.5],
        [-438.8, -941.5],
        [-441.6, -937.6],
        [-446.4, -938.0],
        [-450.2, -941.4],
        [-453.0, -946.4],
        [-452.8, -951.0],
        [-452.6, -955.6],
        [-454.0, -961.4],
        [-453.0, -966.0],
        [-450.4, -969.7],
      ]),
      makePoolZone(
        'utown-fountain-1',
        'UTown Plaza Fountain',
        0,
        0.3,
        false,
        buildStripPoly(-255, -788.4, -265.6, -806.4, 2.2),
      ),
      makePoolZone(
        'utown-fountain-2',
        'UTown Plaza Fountain',
        0,
        0.3,
        false,
        buildStripPoly(-274.6, -818.4, -281.4, -829.2, 2.2),
      ),
      makePoolZone(
        'utown-fountain-3',
        'UTown Plaza Fountain',
        0,
        0.3,
        false,
        buildStripPoly(-297.6, -850, -303.8, -847, 2.2),
      ),
    ];

    // Pooled instanced droplets (water splashes, geyser jets, fizz, confetti)
    const dropGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.ownedGeos.push(dropGeo);
    this.ownedMats.push(dropMat);
    this.dropletMesh = new THREE.InstancedMesh(dropGeo, dropMat, DROPLET_POOL);
    this.dropletMesh.frustumCulled = false;
    this.dropletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < DROPLET_POOL; i++) {
      this.droplets.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        size: 1,
        gravity: 14,
        drag: 0.4,
      });
      this.dropletMesh.setMatrixAt(i, _zeroMat);
      this.dropletMesh.setColorAt(i, _col.setHex(0xffffff));
    }
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    if (this.dropletMesh.instanceColor) this.dropletMesh.instanceColor.needsUpdate = true;
    this.root.add(this.dropletMesh);

    // Pooled surface ripple rings
    const rippleGeo = new THREE.RingGeometry(0.28, 0.39, 24);
    rippleGeo.rotateX(-Math.PI / 2);
    this.ownedGeos.push(rippleGeo);
    for (let i = 0; i < RIPPLE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcffafe,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMats.push(mat);
      const mesh = new THREE.Mesh(rippleGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      this.root.add(mesh);
      this.ripples.push({ active: false, mesh, mat, age: 0, life: 1, startScale: 0.5, endScale: 3.5 });
    }

    // 2. Build 2 springy diving boards
    this.buildDivingBoards();

    // 3. Build 6 campus vending machines
    this.buildVendingMachines();

    // 4. Build 6 scenic benches
    this.buildBenches();

    // 5. Build 8 kickable balls & 2 mini-goals
    this.buildBallsAndGoals();

    // 6. Build 6 interactive/shootable hydrants & geysers
    this.buildHydrants();

    // Swim HUD overlay
    this.buildHud();

    // Stand up immediately from bench if player hits movement / jump keys
    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.seatedBench) return;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        this.standUp();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDown);
    }
  }

  private buildHud(): void {
    if (typeof document === 'undefined' || !document.body) return;
    const vig = document.createElement('div');
    vig.id = 'swim-vignette';
    vig.setAttribute('aria-hidden', 'true');
    document.body.appendChild(vig);
    this.swimVignetteEl = vig;

    const pill = document.createElement('div');
    pill.id = 'swim-hud';
    pill.setAttribute('data-ui', '');
    pill.hidden = true;
    const dot = document.createElement('span');
    dot.className = 'swim-dot';
    const text = document.createElement('span');
    pill.append(dot, text);
    document.body.appendChild(pill);
    this.swimHudEl = pill;
    this.swimTextEl = text;
  }

  private syncSwimHud(): void {
    const show = !this.hidden && this.activePool !== null;
    if (this.swimVignetteEl) {
      this.swimVignetteEl.classList.toggle('active', show);
    }
    if (this.swimHudEl && this.swimTextEl) {
      this.swimHudEl.hidden = !show;
      if (show && this.activePool) {
        const hint = this.deps.phone ? 'Jump to exit' : 'Space to exit';
        this.swimTextEl.innerHTML = `<span>${this.activePool.name}</span><span class="swim-hint">${hint}</span>`;
      }
    }
    this.hudVisible = show;
  }

  private sampleGround(x: number, z: number, hintY = 200): { y: number; exact: boolean } {
    const { walk } = this.deps;
    if (walk.loaded(x, z)) {
      const y = walk.surfaceBelow(x, z, hintY) ?? walk.ground(x, z);
      if (y !== null) return { y, exact: true };
    }
    const approx = walk.approxGround(x, z);
    return { y: approx ?? 15, exact: false };
  }

  private buildDivingBoards(): void {
    const baseGeo = buildDivingBoardBaseGeometry();
    const plankGeo = buildDivingBoardPlankGeometry();
    this.ownedGeos.push(baseGeo, plankGeo);

    const uscPool = this.pools[0];
    const srcPool = this.pools[3];
    const specs: readonly { id: string; pool: PoolZone; x: number; z: number }[] = [
      { id: 'board-usc', pool: uscPool, x: -53.0, z: -384.8 },
      { id: 'board-src', pool: srcPool, x: -446.5, z: -937.2 },
    ];

    for (const s of specs) {
      const dx = s.pool.cx - s.x;
      const dz = s.pool.cz - s.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      const yaw = Math.atan2(dirX, -dirZ);

      const g = this.sampleGround(s.x, s.z, s.pool.surfaceY + 3.5);
      const y = Math.max(s.pool.surfaceY + 0.12, g.y);

      const group = new THREE.Group();
      const baseMesh = new THREE.Mesh(baseGeo, M.character);
      baseMesh.frustumCulled = false;
      const plank = new THREE.Mesh(plankGeo, M.character);
      plank.position.set(0, 1.04, 1.05);
      plank.frustumCulled = false;
      group.add(baseMesh, plank);
      group.position.set(s.x, y, s.z);
      group.rotation.y = -yaw;
      this.root.add(group);

      this.boards.push({
        id: s.id,
        pool: s.pool,
        x: s.x,
        y,
        z: s.z,
        yaw,
        dirX,
        dirZ,
        tipX: s.x + dirX * 1.95,
        tipZ: s.z + dirZ * 1.95,
        grounded: g.exact,
        cooldown: 0,
        flexPhase: 0,
        flexAmp: 0,
        group,
        plank,
      });
    }
  }

  private buildVendingMachines(): void {
    const bodyGeo = buildVendingBodyGeometry();
    const screenGeo = new THREE.PlaneGeometry(0.68, 0.94);
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const rowGeo = new THREE.PlaneGeometry(0.6, 0.09);
    const rowMat1 = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const rowMat2 = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const rowMat3 = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
    this.ownedGeos.push(bodyGeo, screenGeo, rowGeo);
    this.ownedMats.push(screenMat, rowMat1, rowMat2, rowMat3);

    const specs: readonly { id: string; label: string; x: number; z: number; yaw: number }[] = [
      { id: 'vend-utown', label: 'UTown Plaza', x: -234, z: -772, yaw: -2.2 },
      { id: 'vend-valour', label: 'Valour House', x: -154, z: -433, yaw: -1.4 },
      { id: 'vend-usc', label: 'USC Entrance', x: -134, z: -391, yaw: 1.5 },
      { id: 'vend-yih', label: 'YIH', x: -171, z: -271, yaw: -0.9 },
      { id: 'vend-clb', label: 'Central Library', x: -411, z: -18, yaw: 0.4 },
      { id: 'vend-soc', label: 'Computing', x: -290, z: 113, yaw: 2.6 },
    ];

    for (const s of specs) {
      const g = this.sampleGround(s.x, s.z);
      const group = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, M.character);
      body.frustumCulled = false;

      // Glowing chilled cyan display pane facing -Z
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(-0.08, 1.18, -0.415);
      screen.rotation.y = Math.PI;

      const r1 = new THREE.Mesh(rowGeo, rowMat1);
      r1.position.set(-0.08, 1.44, -0.419);
      r1.rotation.y = Math.PI;
      const r2 = new THREE.Mesh(rowGeo, rowMat2);
      r2.position.set(-0.08, 1.18, -0.419);
      r2.rotation.y = Math.PI;
      const r3 = new THREE.Mesh(rowGeo, rowMat3);
      r3.position.set(-0.08, 0.92, -0.419);
      r3.rotation.y = Math.PI;

      group.add(body, screen, r1, r2, r3);
      group.position.set(s.x, g.y, s.z);
      group.rotation.y = -s.yaw;
      this.root.add(group);

      this.vendings.push({
        id: s.id,
        label: s.label,
        x: s.x,
        y: g.y,
        z: s.z,
        yaw: s.yaw,
        grounded: g.exact,
        cooldown: 0,
        group,
      });
    }
  }

  private buildBenches(): void {
    const benchGeo = buildBenchGeometry();
    this.ownedGeos.push(benchGeo);

    const specs: readonly { id: string; label: string; x: number; z: number; yaw: number }[] = [
      { id: 'bench-utown', label: 'UTown Town Green', x: -246, z: -792, yaw: -2.0 },
      { id: 'bench-valour', label: 'Valour House Courtyard', x: -162, z: -432, yaw: 1.7 },
      { id: 'bench-usc', label: 'USC Pool Deck', x: -66.5, z: -358, yaw: Math.PI * 0.5 },
      { id: 'bench-yih', label: 'YIH', x: -177, z: -278, yaw: 0.7 },
      { id: 'bench-clb', label: 'Central Library', x: -418, z: -8, yaw: 1.1 },
      { id: 'bench-ucc', label: 'UCC Lawn', x: -501, z: -512, yaw: 0.2 },
    ];

    for (const s of specs) {
      const hintY = s.id === 'bench-usc' ? 16.0 : 200;
      const g = this.sampleGround(s.x, s.z, hintY);
      const y = s.id === 'bench-usc' ? Math.max(13.86, g.y) : g.y;
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(benchGeo, M.character);
      mesh.frustumCulled = false;
      group.add(mesh);
      group.position.set(s.x, y, s.z);
      group.rotation.y = -s.yaw;
      this.root.add(group);

      this.benches.push({
        id: s.id,
        label: s.label,
        x: s.x,
        y,
        z: s.z,
        yaw: s.yaw,
        dirX: Math.sin(s.yaw),
        dirZ: -Math.cos(s.yaw),
        grounded: g.exact,
        group,
      });
    }
  }

  private buildBallsAndGoals(): void {
    const beachGeo = buildBeachBallGeometry(1);
    const soccerGeo = buildSoccerBallGeometry(1);
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = M.blobShadow({ value: 0.34 });
    const goalGeo = buildMiniGoalGeometry();
    this.ownedGeos.push(beachGeo, soccerGeo, shadowGeo, goalGeo);
    this.ownedMats.push(shadowMat);

    // 8 kickable balls: UTown ×3, Valour House ×2, USC Pool floating ×2, YIH ×1
    const ballSpecs: readonly { kind: 'beach' | 'soccer'; x: number; z: number; r: number }[] = [
      { kind: 'soccer', x: -258, z: -802, r: 0.36 },
      { kind: 'beach', x: -264, z: -798, r: 0.48 },
      { kind: 'soccer', x: -252, z: -808, r: 0.36 },
      { kind: 'soccer', x: -153, z: -437, r: 0.36 },
      { kind: 'beach', x: -158, z: -435, r: 0.46 },
      { kind: 'beach', x: -52, z: -365, r: 0.52 },
      { kind: 'beach', x: -47, z: -352, r: 0.5 },
      { kind: 'soccer', x: -174, z: -275, r: 0.36 },
    ];

    for (const s of ballSpecs) {
      const pool = this.findDeepPool(s.x, s.z);
      const g = this.sampleGround(s.x, s.z);
      const y = pool ? pool.surfaceY + s.r * 0.42 : g.y + s.r;

      const mesh = new THREE.Mesh(s.kind === 'beach' ? beachGeo : soccerGeo, M.character);
      mesh.scale.setScalar(s.r);
      mesh.position.set(s.x, y, s.z);
      mesh.frustumCulled = false;
      this.root.add(mesh);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.scale.setScalar(s.r * 2.2);
      shadow.position.set(s.x, y - s.r + 0.025, s.z);
      shadow.frustumCulled = false;
      shadow.renderOrder = 2;
      shadow.visible = !pool;
      this.root.add(shadow);

      this.balls.push({
        kind: s.kind,
        radius: s.r,
        homeX: s.x,
        homeZ: s.z,
        x: s.x,
        y,
        z: s.z,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: !!pool || g.exact,
        kickCooldown: 0,
        goalResetTimer: 0,
        goalResetX: s.x,
        goalResetZ: s.z,
        inPool: pool,
        mesh,
        shadow,
      });
    }

    // 2 Mini-Goals: UTown Town Green & Valour House V-Courtyard
    const goalSpecs: readonly { id: string; x: number; z: number; aimX: number; aimZ: number }[] = [
      { id: 'goal-utown', x: -268, z: -804, aimX: -258, aimZ: -802 },
      { id: 'goal-valour', x: -147, z: -437.5, aimX: -153, aimZ: -437 },
    ];

    for (const gs of goalSpecs) {
      const dx = gs.aimX - gs.x;
      const dz = gs.aimZ - gs.z;
      const len = Math.hypot(dx, dz) || 1;
      const fwdX = dx / len;
      const fwdZ = dz / len;
      const yaw = Math.atan2(fwdX, -fwdZ);
      const rightX = Math.cos(yaw);
      const rightZ = Math.sin(yaw);

      const g = this.sampleGround(gs.x, gs.z);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(goalGeo, M.character);
      mesh.frustumCulled = false;
      group.add(mesh);
      group.position.set(gs.x, g.y, gs.z);
      group.rotation.y = -yaw;
      this.root.add(group);

      this.goals.push({
        id: gs.id,
        x: gs.x,
        y: g.y,
        z: gs.z,
        yaw,
        fwdX,
        fwdZ,
        rightX,
        rightZ,
        grounded: g.exact,
        cooldown: 0,
        group,
      });
    }
  }

  private buildHydrants(): void {
    const hydrantGeo = buildHydrantGeometry();
    this.ownedGeos.push(hydrantGeo);

    const specs: readonly { id: string; x: number; z: number }[] = [
      { id: 'hydrant-utown-1', x: -248, z: -782 },
      { id: 'hydrant-utown-2', x: -269, z: -812 },
      { id: 'hydrant-valour', x: -148, z: -424 },
      { id: 'hydrant-usc', x: -124, z: -386 },
      { id: 'hydrant-yih', x: -165, z: -267 },
      { id: 'hydrant-clb', x: -405, z: -22 },
    ];

    for (const s of specs) {
      const g = this.sampleGround(s.x, s.z);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(hydrantGeo, M.character);
      mesh.frustumCulled = false;
      group.add(mesh);
      group.position.set(s.x, g.y, s.z);
      this.root.add(group);

      this.hydrants.push({
        id: s.id,
        x: s.x,
        y: g.y,
        z: s.z,
        grounded: g.exact,
        activeTimer: 0,
        emitAccum: 0,
        launchCooldown: 0,
        group,
      });
    }
  }

  private findDeepPool(x: number, z: number): PoolZone | null {
    for (let i = 0; i < this.pools.length; i++) {
      const p = this.pools[i];
      if (p.deep && pointInPool(p, x, z)) return p;
    }
    return null;
  }

  private findShallowZone(x: number, z: number): PoolZone | null {
    for (let i = 0; i < this.pools.length; i++) {
      const p = this.pools[i];
      if (!p.deep && pointInPool(p, x, z)) return p;
    }
    return null;
  }

  private spawnDroplet(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    colorHex: number,
    gravity = 14.5,
    drag = 0.5,
  ): void {
    const idx = this.nextDroplet;
    this.nextDroplet = (this.nextDroplet + 1) % DROPLET_POOL;
    const slot = this.droplets[idx];
    if (!slot.active) this.activeDroplets++;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.life = life;
    slot.size = size;
    slot.gravity = gravity;
    slot.drag = drag;
    this.dropletMesh.setColorAt(idx, _col.setHex(colorHex));
    if (this.dropletMesh.instanceColor) this.dropletMesh.instanceColor.needsUpdate = true;
  }

  private spawnSplashBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    sizeScale = 1,
    palette: readonly number[] = WATER_COLORS,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.3 + Math.random() * 0.9) * speed;
      const vy = (0.65 + Math.random() * 0.95) * speed;
      const col = palette[(Math.random() * palette.length) | 0];
      this.spawnDroplet(
        x + (Math.random() - 0.5) * 0.35,
        y + 0.06,
        z + (Math.random() - 0.5) * 0.35,
        Math.cos(ang) * horiz,
        vy,
        Math.sin(ang) * horiz,
        0.45 + Math.random() * 0.45,
        (0.75 + Math.random() * 0.85) * sizeScale,
        col,
      );
    }
    this.deps.wake();
  }

  private spawnRipple(x: number, y: number, z: number, startScale = 0.45, endScale = 3.2, life = 0.95): void {
    const idx = this.nextRipple;
    this.nextRipple = (this.nextRipple + 1) % RIPPLE_POOL;
    const slot = this.ripples[idx];
    if (!slot.active) this.activeRipples++;
    slot.active = true;
    slot.age = 0;
    slot.life = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.mesh.position.set(x, y + 0.03, z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
    slot.mat.opacity = 0.65;
    this.deps.wake();
  }

  private triggerDivingBoard(b: DivingBoardItem): void {
    b.cooldown = 1.25;
    b.flexAmp = 0.24;
    b.flexPhase = 0;
    this.audio.springboard();
    this.deps.applyImpulse(b.dirX * 7.5, 11.5, b.dirZ * 7.5);
    this.deps.onEvent('diving_board', 'SPRINGBOARD LAUNCH!', 80);
    this.deps.onToast('SPRINGBOARD LAUNCH!', 1800);
    this.spawnSplashBurst(b.tipX, b.y + 1.05, b.tipZ, 10, 3.0, 0.7, [0xffffff, 0xfbbf24, 0x38bdf8]);
    this.deps.wake();
  }

  private triggerVending(v: VendingItem): void {
    if (v.cooldown > 0) return;
    v.cooldown = 2.0;
    const paid = this.deps.spendCredits(10);
    this.deps.setSpeedBoost(10, 1.55);
    this.audio.vending();
    this.spawnSplashBurst(v.x, v.y + 1.15, v.z, 22, 4.2, 0.85, FIZZ_COLORS);
    this.deps.onEvent('drink', 'ENERGY BOOST!', 60);
    this.deps.onToast(
      paid ? 'Energy Drink (-$10) · 10s SUGAR RUSH!' : 'Free Campus Sample · 10s SUGAR RUSH!',
      2600,
    );
    this.deps.wake();
  }

  private sitOnBench(b: BenchItem): void {
    this.seatedBench = b;
    this.sitLockTimer = 0.35;
    const seatX = b.x + b.dirX * 0.06;
    const seatZ = b.z + b.dirZ * 0.06;
    this.deps.setSeatedPose(seatX, b.y + 0.32, seatZ, b.yaw);
    this.deps.onSitChange(true);
    this.deps.onEvent('sit', 'CHILL BREAK', 30);
    this.deps.onToast(`Chilling at ${b.label} · Move or [E] to stand`, 2400);
    this.audio.boing(0.65);
    this.deps.wake();
  }

  private standUp(): void {
    if (!this.seatedBench) return;
    const b = this.seatedBench;
    this.seatedBench = null;
    this.sitLockTimer = 0;
    // Step slightly forward off the bench seat onto ground level
    this.deps.setSeatedPose(b.x + b.dirX * 0.72, b.y, b.z + b.dirZ * 0.72, b.yaw);
    this.deps.onSitChange(false);
    this.deps.wake();
  }

  private triggerHydrant(h: HydrantItem): void {
    const fresh = h.activeTimer <= 0.1;
    h.activeTimer = 6.0;
    this.audio.geyser();
    this.spawnSplashBurst(h.x, h.y + 0.9, h.z, 18, 5.5, 1.0, WATER_COLORS);
    this.spawnRipple(h.x, h.y, h.z, 0.4, 2.8, 0.75);
    if (fresh) {
      this.deps.onToast('WATER GEYSER ERUPTING! Jump in for liftoff!', 2400);
    }
    this.deps.wake();
  }

  get swimming(): boolean {
    return this.activePool !== null;
  }

  get waterName(): string {
    return this.activePool?.name ?? '';
  }

  get sitting(): boolean {
    return this.seatedBench !== null;
  }

  get prompt(): string {
    return this._prompt;
  }

  get busy(): boolean {
    return (
      this.activePool !== null ||
      this.activeDroplets > 0 ||
      this.activeRipples > 0 ||
      this.anyGeyserActive ||
      this.anyBoardFlexing ||
      this.anyBallMoving
    );
  }

  interact(): boolean {
    if (this.seatedBench) {
      this.standUp();
      return true;
    }
    if (!this.deps.isWalkMode() || this.deps.isRidingOrDriving()) return false;
    const t = this.nearTarget;
    if (!t) return false;
    if (t.kind === 'board') {
      if (t.item.cooldown <= 0) {
        this.triggerDivingBoard(t.item);
        return true;
      }
      return false;
    }
    if (t.kind === 'vending') {
      this.triggerVending(t.item);
      return true;
    }
    if (t.kind === 'bench') {
      this.sitOnBench(t.item);
      return true;
    }
    if (t.kind === 'hydrant') {
      this.triggerHydrant(t.item);
      return true;
    }
    return false;
  }

  /** Called when SMG or RPG hits near (x,y,z) so shots kick balls & burst water geysers! */
  onImpact(x: number, y: number, z: number, radius: number, power: number): number {
    let hits = 0;

    // 1. Blast kickable beach balls & soccer balls sky-high
    const ballReach = Math.max(radius, 1.8);
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      const dx = b.x - x;
      const dy = b.y - y;
      const dz = b.z - z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= ballReach + b.radius) {
        const falloff = 1 - Math.min(1, dist / (ballReach + b.radius + 0.5));
        const hDist = Math.hypot(dx, dz) || 1;
        const push = (4.5 + power * 1.15) * (0.45 + 0.55 * falloff);
        b.vx += (dx / hDist) * push;
        b.vz += (dz / hDist) * push;
        b.vy = Math.max(b.vy, 5.5 + power * 0.85 * (0.45 + 0.55 * falloff));
        b.goalResetTimer = 0;
        this.audio.boing(b.kind === 'beach' ? 1.15 : 0.88);
        this.spawnSplashBurst(b.x, b.y, b.z, 8, 3.8, 0.75, FIZZ_COLORS);
        hits++;
      }
    }

    // 2. Burst water hydrants into 6 s geysers!
    const hydrantReach = Math.max(radius, 2.2) + 0.8;
    for (let i = 0; i < this.hydrants.length; i++) {
      const h = this.hydrants[i];
      const dist = Math.hypot(h.x - x, h.y + 0.45 - y, h.z - z);
      if (dist <= hydrantReach) {
        this.triggerHydrant(h);
        hits++;
      }
    }

    // 3. Splash water pools if hit directly
    const pool = this.findDeepPool(x, z);
    if (pool && Math.abs(y - pool.surfaceY) < Math.max(3.0, radius)) {
      const count = power > 6 ? 26 : 10;
      this.spawnSplashBurst(x, pool.surfaceY, z, count, power > 6 ? 6.8 : 3.6, power > 6 ? 1.25 : 0.85);
      this.spawnRipple(x, pool.surfaceY, z, 0.5, power > 6 ? 5.2 : 2.4, 1.0);
      this.audio.splash(power > 6 ? 1.0 : 0.45);
      hits++;
    }

    if (hits > 0) this.deps.wake();
    return hits;
  }

  private groundPendingProps(): void {
    const { walk } = this.deps;

    for (let i = 0; i < this.boards.length; i++) {
      const b = this.boards[i];
      if (!b.grounded && walk.loaded(b.x, b.z)) {
        const g = walk.surfaceBelow(b.x, b.z, b.pool.surfaceY + 3.5) ?? walk.ground(b.x, b.z);
        if (g !== null) {
          b.y = Math.max(b.pool.surfaceY + 0.12, g);
          b.group.position.y = b.y;
          b.grounded = true;
        }
      }
    }

    for (let i = 0; i < this.vendings.length; i++) {
      const v = this.vendings[i];
      if (!v.grounded && walk.loaded(v.x, v.z)) {
        const g = walk.surfaceBelow(v.x, v.z, 200) ?? walk.ground(v.x, v.z);
        if (g !== null) {
          v.y = g;
          v.group.position.y = g;
          v.grounded = true;
        }
      }
    }

    for (let i = 0; i < this.benches.length; i++) {
      const b = this.benches[i];
      if (!b.grounded && walk.loaded(b.x, b.z)) {
        const hintY = b.id === 'bench-usc' ? 16.0 : 200;
        const g = walk.surfaceBelow(b.x, b.z, hintY) ?? walk.ground(b.x, b.z);
        if (g !== null) {
          b.y = b.id === 'bench-usc' ? Math.max(13.86, g) : g;
          b.group.position.y = b.y;
          b.grounded = true;
        }
      }
    }

    for (let i = 0; i < this.goals.length; i++) {
      const gl = this.goals[i];
      if (!gl.grounded && walk.loaded(gl.x, gl.z)) {
        const g = walk.surfaceBelow(gl.x, gl.z, 200) ?? walk.ground(gl.x, gl.z);
        if (g !== null) {
          gl.y = g;
          gl.group.position.y = g;
          gl.grounded = true;
        }
      }
    }

    for (let i = 0; i < this.hydrants.length; i++) {
      const h = this.hydrants[i];
      if (!h.grounded && walk.loaded(h.x, h.z)) {
        const g = walk.surfaceBelow(h.x, h.z, 200) ?? walk.ground(h.x, h.z);
        if (g !== null) {
          h.y = g;
          h.group.position.y = g;
          h.grounded = true;
        }
      }
    }
  }

  private updateSwimming(
    dt: number,
    px: number,
    feet: number,
    pz: number,
    vel: THREE.Vector3,
    canInteract: boolean,
  ): void {
    if (this.splashCooldown > 0) this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    if (this.wadeCooldown > 0) this.wadeCooldown = Math.max(0, this.wadeCooldown - dt);

    if (!canInteract) {
      if (this.activePool) {
        this.activePool = null;
        this.swimDist = 0;
        this.deps.setSwimming(null);
        this.syncSwimHud();
      }
      return;
    }

    const deepPool = this.findDeepPool(px, pz);
    const inPoolVert =
      deepPool !== null && feet <= deepPool.surfaceY + 0.35 && feet >= deepPool.surfaceY - 3.6;

    if (inPoolVert && deepPool) {
      if (this.activePool !== deepPool) {
        const dropHeight = this.recentPeakTimer > 0 ? this.recentPeakFeet - deepPool.surfaceY : 0;
        this.activePool = deepPool;
        this.swimDist = 0;
        this.lastSwimX = px;
        this.lastSwimZ = pz;
        this.deps.setSwimming(deepPool.surfaceY, deepPool.depth);
        this.syncSwimHud();

        if (dropHeight >= 1.8) {
          this.spawnSplashBurst(px, deepPool.surfaceY, pz, 24, 6.2, 1.35);
          this.spawnRipple(px, deepPool.surfaceY, pz, 0.55, 5.4, 1.25);
          this.spawnRipple(px, deepPool.surfaceY, pz, 0.3, 3.6, 0.9);
          this.audio.splash(1.2);
          this.deps.onEvent('cannonball', 'CANNONBALL!', 150);
          this.deps.onToast('CANNONBALL! +150', 2200);
          this.splashCooldown = 2.0;
        } else {
          this.spawnSplashBurst(px, deepPool.surfaceY, pz, 12, 3.6, 0.95);
          this.spawnRipple(px, deepPool.surfaceY, pz, 0.4, 3.0, 0.9);
          this.audio.splash(0.65);
          if (this.splashCooldown <= 0) {
            this.deps.onEvent('splash', 'SPLASH!', 25);
            this.splashCooldown = 3.5;
          }
        }
      } else {
        // Actively swimming in pool
        const stepDist = Math.hypot(px - this.lastSwimX, pz - this.lastSwimZ);
        this.lastSwimX = px;
        this.lastSwimZ = pz;
        if (stepDist < 4.0) this.swimDist += stepDist;

        if (this.swimDist >= 42) {
          this.swimDist -= 42;
          this.spawnSplashBurst(px, deepPool.surfaceY, pz, 18, 4.5, 1.0, FIZZ_COLORS);
          this.spawnRipple(px, deepPool.surfaceY, pz, 0.5, 4.2, 1.0);
          this.audio.goal();
          this.deps.onEvent('lap', 'OLYMPIC LAP!', 200);
          this.deps.onToast('OLYMPIC LAP! 42m Swam · +200', 2600);
        }

        const hSpeed = Math.hypot(vel.x, vel.z);
        this.swimStrokeTimer -= dt * (hSpeed > 0.4 ? 1 + hSpeed * 0.28 : 0.45);
        if (this.swimStrokeTimer <= 0) {
          this.swimStrokeTimer = hSpeed > 0.4 ? 0.34 : 0.85;
          this.spawnRipple(px, deepPool.surfaceY, pz, 0.35, hSpeed > 0.4 ? 2.6 : 1.7, 0.85);
          if (hSpeed > 0.4) {
            this.spawnSplashBurst(px, deepPool.surfaceY, pz, 4, 2.2, 0.65);
            this.audio.stroke();
          }
        }
      }
      this.recentPeakFeet = feet;
      this.recentPeakTimer = 0;
    } else {
      if (this.activePool) {
        this.activePool = null;
        this.swimDist = 0;
        this.deps.setSwimming(null);
        this.syncSwimHud();
      }
      // Track peak elevation above ground/water for Cannonball detection
      if (feet >= this.recentPeakFeet || this.recentPeakTimer <= 0) {
        this.recentPeakFeet = feet;
        this.recentPeakTimer = 2.2;
      } else {
        this.recentPeakTimer = Math.max(0, this.recentPeakTimer - dt);
        if (this.recentPeakTimer <= 0) this.recentPeakFeet = feet;
      }

      // Shallow UTown Plaza fountain wading splashes!
      const hSpeed = Math.hypot(vel.x, vel.z);
      if (hSpeed > 0.45 && this.wadeCooldown <= 0) {
        const shallow = this.findShallowZone(px, pz);
        if (shallow) {
          const g = this.deps.walk.ground(px, pz);
          if (g === null || Math.abs(feet - g) < 0.85) {
            this.wadeCooldown = 0.22;
            this.spawnSplashBurst(px, feet + 0.05, pz, 6, 2.6, 0.65);
            this.spawnRipple(px, feet + 0.02, pz, 0.3, 1.9, 0.65);
            this.audio.splash(0.32);
          }
        }
      }
    }
  }

  private updateDivingBoards(dt: number, px: number, feet: number, pz: number, canInteract: boolean): void {
    this.anyBoardFlexing = false;
    for (let i = 0; i < this.boards.length; i++) {
      const b = this.boards[i];
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);

      if (b.flexAmp > 0.002) {
        b.flexPhase += dt * 22;
        b.flexAmp *= Math.exp(-dt * 4.2);
        b.plank.rotation.x = Math.sin(b.flexPhase) * b.flexAmp;
        this.anyBoardFlexing = true;
      } else if (b.plank.rotation.x !== 0) {
        b.plank.rotation.x = 0;
        b.flexAmp = 0;
      }

      // Auto-launch if player steps onto the overhanging springboard tip!
      if (canInteract && !this.activePool && b.cooldown <= 0) {
        const distTip = Math.hypot(px - b.tipX, pz - b.tipZ);
        if (distTip < 1.15 && Math.abs(feet - (b.y + 1.05)) < 1.15) {
          this.triggerDivingBoard(b);
        }
      }
    }
  }

  private updateBallsAndGoals(
    dt: number,
    px: number,
    feet: number,
    pz: number,
    pvel: THREE.Vector3,
    canInteract: boolean,
  ): void {
    const { walk } = this.deps;
    for (let i = 0; i < this.goals.length; i++) {
      if (this.goals[i].cooldown > 0) this.goals[i].cooldown = Math.max(0, this.goals[i].cooldown - dt);
    }

    this.anyBallMoving = false;
    const pSpeed = Math.hypot(pvel.x, pvel.z);

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.kickCooldown > 0) b.kickCooldown = Math.max(0, b.kickCooldown - dt);

      // Delayed reset after scoring a goal
      if (b.goalResetTimer > 0) {
        b.goalResetTimer -= dt;
        if (b.goalResetTimer <= 0) {
          b.x = b.goalResetX;
          b.z = b.goalResetZ;
          const g = this.sampleGround(b.x, b.z);
          b.y = g.y + b.radius + 0.35;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          this.spawnSplashBurst(b.x, b.y, b.z, 8, 2.4, 0.65, GOAL_COLORS);
        }
      }

      // Lazy grounding when tile arrives for stationary ground balls
      if (!b.grounded && !b.inPool && walk.loaded(b.x, b.z)) {
        const g = walk.surfaceBelow(b.x, b.z, 200) ?? walk.ground(b.x, b.z);
        if (g !== null) {
          b.y = g + b.radius;
          b.grounded = true;
        }
      }

      // Player kick / punt check
      if (canInteract && b.kickCooldown <= 0) {
        const dx = b.x - px;
        const dz = b.z - pz;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ < b.radius + 0.56 && b.y >= feet - 0.35 && b.y <= feet + 1.55) {
          const dirX = distXZ > 0.01 ? dx / distXZ : pSpeed > 0.1 ? pvel.x / pSpeed : 1;
          const dirZ = distXZ > 0.01 ? dz / distXZ : pSpeed > 0.1 ? pvel.z / pSpeed : 0;
          const kickPower = THREE.MathUtils.clamp(pSpeed * 1.9 + 5.2, 5.5, 16.0);
          b.vx = dirX * kickPower + pvel.x * 0.45;
          b.vz = dirZ * kickPower + pvel.z * 0.45;
          b.vy = Math.max(b.vy, (b.kind === 'beach' ? 4.4 : 3.2) + pSpeed * 0.42);
          b.kickCooldown = 0.22;
          this.audio.boing(b.kind === 'beach' ? 1.18 : 0.9);
          if (b.inPool) {
            this.spawnSplashBurst(b.x, b.inPool.surfaceY, b.z, 8, 3.2, 0.75);
            this.spawnRipple(b.x, b.inPool.surfaceY, b.z, 0.35, 2.5, 0.8);
          }
          this.deps.wake();
        }
      }

      // Active geyser boosts any ball that rolls over it!
      for (let hIdx = 0; hIdx < this.hydrants.length; hIdx++) {
        const h = this.hydrants[hIdx];
        if (h.activeTimer > 0 && Math.hypot(b.x - h.x, b.z - h.z) < 1.25 && b.y < h.y + 8) {
          b.vy = Math.max(b.vy, 14.5);
          b.vx += (Math.random() - 0.5) * 3.0;
          b.vz += (Math.random() - 0.5) * 3.0;
        }
      }

      const speedSq = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      const distPlayer = Math.hypot(b.x - px, b.z - pz);
      const activePool = this.findDeepPool(b.x, b.z);
      b.inPool = activePool;

      // Skip sleeping far-away ground balls for zero overhead
      if (speedSq < 0.002 && !activePool && b.goalResetTimer <= 0) {
        b.mesh.position.set(b.x, b.y, b.z);
        b.shadow.visible = true;
        b.shadow.position.set(b.x, b.y - b.radius + 0.025, b.z);
        continue;
      }

      if (distPlayer < 90 || speedSq >= 0.002) {
        this.anyBallMoving = true;
      }

      const prevX = b.x;
      const prevZ = b.z;
      const grav = b.kind === 'beach' ? 11.5 : 15.5;

      // Integrate velocity
      b.vy -= grav * dt;
      let nx = b.x + b.vx * dt;
      let ny = b.y + b.vy * dt;
      let nz = b.z + b.vz * dt;

      // Pool water buoyancy so beach & soccer balls bob and float on pools!
      if (activePool && ny - b.radius < activePool.surfaceY + 0.25) {
        const bobTarget =
          activePool.surfaceY + b.radius * (b.kind === 'beach' ? 0.45 : 0.25) + Math.sin(this.clock * 2.6 + i * 1.9) * 0.045;
        if (ny < bobTarget + 0.2) {
          const wasFast = b.vy < -3.5;
          const err = bobTarget - ny;
          b.vy += (err * 28.0 - b.vy * 4.8) * dt;
          ny = b.y + b.vy * dt;
          const drag = Math.exp(-dt * 1.8);
          b.vx *= drag;
          b.vz *= drag;
          if (wasFast) {
            this.spawnSplashBurst(nx, activePool.surfaceY, nz, 10, 3.2, 0.8);
            this.spawnRipple(nx, activePool.surfaceY, nz, 0.4, 2.8, 0.9);
            this.audio.splash(0.45);
          }
        }
      } else if (walk.loaded(nx, nz)) {
        // Ground bounce + rolling friction
        const floorY = walk.surfaceBelow(nx, nz, Math.max(b.y, ny) + 0.5) ?? walk.ground(nx, nz);
        if (floorY !== null && ny - b.radius <= floorY) {
          ny = floorY + b.radius;
          if (b.vy < -1.4) {
            b.vy = -b.vy * (b.kind === 'beach' ? 0.68 : 0.58);
            if (distPlayer < 26 && Math.abs(b.vy) > 1.8) this.audio.boing(b.kind === 'beach' ? 1.25 : 0.95);
          } else {
            b.vy = 0;
          }
          const friction = Math.exp(-dt * (b.kind === 'beach' ? 1.35 : 1.75));
          b.vx *= friction;
          b.vz *= friction;
        } else {
          // Gentle air drag
          const airDrag = Math.exp(-dt * (b.kind === 'beach' ? 0.65 : 0.22));
          b.vx *= airDrag;
          b.vz *= airDrag;
        }
      }

      // Soft wall bounce using walk collision
      if (walk.loaded(nx, nz) && Math.hypot(b.vx, b.vz) > 0.08) {
        const [rx, rz] = walk.resolve(nx, nz, ny - b.radius);
        const pushX = rx - nx;
        const pushZ = rz - nz;
        const pushLen = Math.hypot(pushX, pushZ);
        if (pushLen > 0.005) {
          nx = rx;
          nz = rz;
          const wnX = pushX / pushLen;
          const wnZ = pushZ / pushLen;
          const vn = b.vx * wnX + b.vz * wnZ;
          if (vn < 0) {
            b.vx -= 1.65 * vn * wnX;
            b.vz -= 1.65 * vn * wnZ;
          }
        }
      }

      // Keep balls within a generous 70 m tether from home so they never vanish off campus forever
      if (Math.hypot(nx - b.homeX, nz - b.homeZ) > 70) {
        nx = b.homeX;
        nz = b.homeZ;
        const g = this.sampleGround(nx, nz);
        ny = activePool ? activePool.surfaceY + b.radius * 0.45 : g.y + b.radius + 0.3;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
      }

      b.x = nx;
      b.y = ny;
      b.z = nz;

      // Spin mesh visually along travel direction
      const stepX = b.x - prevX;
      const stepZ = b.z - prevZ;
      const stepLen = Math.hypot(stepX, stepZ);
      if (stepLen > 0.0005) {
        _rollAxis.set(stepZ / stepLen, 0, -stepX / stepLen);
        _rollQuat.setFromAxisAngle(_rollAxis, stepLen / b.radius);
        b.mesh.quaternion.premultiply(_rollQuat);
      }

      b.mesh.position.set(b.x, b.y, b.z);
      if (activePool) {
        b.shadow.visible = false;
      } else {
        const gBelow = walk.loaded(b.x, b.z) ? walk.surfaceBelow(b.x, b.z, b.y + 0.2) : null;
        const sy = gBelow !== null ? gBelow + 0.025 : b.y - b.radius + 0.025;
        b.shadow.visible = true;
        b.shadow.position.set(b.x, sy, b.z);
      }

      // Check Mini-Goal scoring!
      if (b.goalResetTimer <= 0) {
        for (let gIdx = 0; gIdx < this.goals.length; gIdx++) {
          const gl = this.goals[gIdx];
          if (gl.cooldown > 0) continue;
          const relX = b.x - gl.x;
          const relZ = b.z - gl.z;
          const localFwd = relX * gl.fwdX + relZ * gl.fwdZ;
          const localRight = relX * gl.rightX + relZ * gl.rightZ;
          const localY = b.y - gl.y;

          if (localFwd <= 0.1 && localFwd >= -1.15 && Math.abs(localRight) <= 1.48 && localY >= 0 && localY <= 1.85) {
            const prevFwd = (prevX - gl.x) * gl.fwdX + (prevZ - gl.z) * gl.fwdZ;
            const entering = prevFwd > 0.02 || b.vx * gl.fwdX + b.vz * gl.fwdZ < -0.2;
            if (entering) {
              gl.cooldown = 1.6;
              b.vx *= 0.25;
              b.vz *= 0.25;
              b.goalResetTimer = 1.4;
              b.goalResetX = gl.x + gl.fwdX * 5.8;
              b.goalResetZ = gl.z + gl.fwdZ * 5.8;
              this.audio.goal();
              this.spawnSplashBurst(gl.x, gl.y + 1.2, gl.z, 28, 6.2, 1.05, GOAL_COLORS);
              this.deps.onEvent('goal', 'GOAL!', 250);
              this.deps.onToast('GOAL! +250', 2600);
              this.deps.wake();
            }
          }
        }
      }

      if (speedSq < 0.01 && !activePool) {
        b.vx = 0;
        b.vz = 0;
      }
    }
  }

  private updateHydrants(
    dt: number,
    px: number,
    feet: number,
    pz: number,
    pvel: THREE.Vector3,
    canInteract: boolean,
  ): void {
    this.anyGeyserActive = false;

    for (let i = 0; i < this.hydrants.length; i++) {
      const h = this.hydrants[i];
      if (h.launchCooldown > 0) h.launchCooldown = Math.max(0, h.launchCooldown - dt);
      if (h.activeTimer <= 0) continue;

      this.anyGeyserActive = true;
      h.activeTimer = Math.max(0, h.activeTimer - dt);

      // Emit sparkling vertical water jet stream
      h.emitAccum += dt * 42;
      while (h.emitAccum >= 1) {
        h.emitAccum -= 1;
        const col = WATER_COLORS[(Math.random() * WATER_COLORS.length) | 0];
        this.spawnDroplet(
          h.x + (Math.random() - 0.5) * 0.22,
          h.y + 0.88,
          h.z + (Math.random() - 0.5) * 0.22,
          (Math.random() - 0.5) * 1.5,
          10.5 + Math.random() * 5.0,
          (Math.random() - 0.5) * 1.5,
          0.7 + Math.random() * 0.45,
          0.85 + Math.random() * 0.65,
          col,
          15.5,
          0.18,
        );
      }
      if (Math.random() < dt * 4.5) {
        this.spawnRipple(h.x, h.y, h.z, 0.35, 2.2, 0.55);
      }

      // Launch player 13 m into the air when stepping/jumping into the geyser jet!
      if (canInteract && h.launchCooldown <= 0) {
        const distXZ = Math.hypot(px - h.x, pz - h.z);
        if (distXZ < 1.38 && feet >= h.y - 0.5 && feet <= h.y + 8.5) {
          h.launchCooldown = 1.45;
          // Under GRAVITY = 15.5, vy ≈ 20.1 m/s reaches ~13 m peak height!
          const boostVy = Math.max(12.0, 20.1 - Math.max(0, pvel.y));
          this.deps.applyImpulse(pvel.x * 0.15, boostVy, pvel.z * 0.15);
          this.audio.geyser();
          this.spawnSplashBurst(h.x, h.y + 1.0, h.z, 20, 5.5, 1.05, WATER_COLORS);
          this.deps.onEvent('geyser', 'GEYSER LAUNCH!', 110);
          this.deps.onToast('GEYSER LAUNCH! +110', 2200);
          this.deps.wake();
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    // 1. Update pooled droplets & confetti
    if (this.activeDroplets > 0) {
      let alive = 0;
      for (let i = 0; i < DROPLET_POOL; i++) {
        const p = this.droplets[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          this.dropletMesh.setMatrixAt(i, _zeroMat);
          continue;
        }
        alive++;
        const drag = Math.exp(-dt * p.drag);
        p.vx *= drag;
        p.vz *= drag;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        const t = p.age / p.life;
        const sc = p.size * (1 - t * 0.72);
        _pos.set(p.x, p.y, p.z);
        _euler.set(p.age * 4, p.age * 5, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(Math.max(0.01, sc));
        _mat.compose(_pos, _quat, _scale);
        this.dropletMesh.setMatrixAt(i, _mat);
      }
      this.activeDroplets = alive;
      this.dropletMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update pooled expanding water ripple rings
    if (this.activeRipples > 0) {
      let alive = 0;
      for (let i = 0; i < RIPPLE_POOL; i++) {
        const r = this.ripples[i];
        if (!r.active) continue;
        r.age += dt;
        if (r.age >= r.life) {
          r.active = false;
          r.mesh.visible = false;
          continue;
        }
        alive++;
        const t = r.age / r.life;
        const ease = 1 - (1 - t) * (1 - t);
        const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, ease);
        r.mesh.scale.setScalar(sc);
        r.mat.opacity = (1 - t) * 0.62;
      }
      this.activeRipples = alive;
    }
  }

  private updateNearestPrompt(px: number, feet: number, pz: number, canInteract: boolean): void {
    if (this.seatedBench) {
      this._prompt = 'Stand up';
      this.nearTarget = null;
      return;
    }
    if (!canInteract) {
      this._prompt = '';
      this.nearTarget = null;
      return;
    }

    let bestDist = Infinity;
    let nextTarget: typeof this.nearTarget = null;
    let nextPrompt = '';

    // Diving boards (within 3.4 m)
    for (let i = 0; i < this.boards.length; i++) {
      const b = this.boards[i];
      if (b.cooldown > 0) continue;
      const d = Math.hypot(px - b.x, pz - b.z);
      if (d < 3.4 && Math.abs(feet - b.y) < 3.0 && d < bestDist) {
        bestDist = d;
        nextTarget = { kind: 'board', item: b };
        nextPrompt = 'Launch off diving board';
      }
    }

    // Vending machines (within 3.0 m)
    for (let i = 0; i < this.vendings.length; i++) {
      const v = this.vendings[i];
      const d = Math.hypot(px - v.x, pz - v.z);
      if (d < 3.0 && Math.abs(feet - v.y) < 2.6 && d < bestDist) {
        bestDist = d;
        nextTarget = { kind: 'vending', item: v };
        nextPrompt = 'Grab Energy Drink ($10)';
      }
    }

    // Benches (within 2.8 m, only when not swimming)
    if (!this.activePool) {
      for (let i = 0; i < this.benches.length; i++) {
        const b = this.benches[i];
        const d = Math.hypot(px - b.x, pz - b.z);
        if (d < 2.8 && Math.abs(feet - b.y) < 2.2 && d < bestDist) {
          bestDist = d;
          nextTarget = { kind: 'bench', item: b };
          nextPrompt = 'Sit on bench';
        }
      }
    }

    // Hydrants / Geysers (within 2.8 m)
    for (let i = 0; i < this.hydrants.length; i++) {
      const h = this.hydrants[i];
      const d = Math.hypot(px - h.x, pz - h.z);
      if (d < 2.8 && Math.abs(feet - h.y) < 2.4 && d < bestDist) {
        bestDist = d;
        nextTarget = { kind: 'hydrant', item: h };
        nextPrompt = 'Trigger Water Geyser';
      }
    }

    this.nearTarget = nextTarget;
    this._prompt = nextPrompt;
  }

  update(dt: number): void {
    const step = Math.min(0.1, Math.max(0.001, dt));
    this.clock += step;

    this.groundPendingProps();

    const pos = this.deps.getPlayerPos();
    const feet = this.deps.getPlayerFeet();
    const vel = this.deps.getPlayerVel();
    const canInteract = this.deps.isWalkMode() && !this.deps.isRidingOrDriving();

    // Auto-stand from bench if player moves (e.g. mobile joystick) or leaves walk mode
    if (this.seatedBench) {
      if (this.sitLockTimer > 0) this.sitLockTimer = Math.max(0, this.sitLockTimer - step);
      const seatX = this.seatedBench.x + this.seatedBench.dirX * 0.06;
      const seatZ = this.seatedBench.z + this.seatedBench.dirZ * 0.06;
      const movedOff =
        this.sitLockTimer <= 0 &&
        (Math.hypot(vel.x, vel.z) > 0.35 || Math.hypot(pos.x - seatX, pos.z - seatZ) > 0.28);
      if (!canInteract || movedOff) {
        this.standUp();
      }
    }

    // Vending cooldowns
    for (let i = 0; i < this.vendings.length; i++) {
      if (this.vendings[i].cooldown > 0) {
        this.vendings[i].cooldown = Math.max(0, this.vendings[i].cooldown - step);
      }
    }

    this.updateSwimming(step, pos.x, feet, pos.z, vel, canInteract);
    this.updateDivingBoards(step, pos.x, feet, pos.z, canInteract);
    this.updateBallsAndGoals(step, pos.x, feet, pos.z, vel, canInteract);
    this.updateHydrants(step, pos.x, feet, pos.z, vel, canInteract);
    this.updateParticles(step);
    this.updateNearestPrompt(pos.x, feet, pos.z, canInteract);

    // Ensure HUD stays synced if visibility state drifted
    const wantHud = !this.hidden && this.activePool !== null;
    if (wantHud !== this.hudVisible) this.syncSwimHud();
  }

  /** Clear seated/swimming state cleanly on respawn or area teleport without teleporting back to a bench. */
  resetPlayerState(): void {
    if (this.seatedBench) {
      this.seatedBench = null;
      this.sitLockTimer = 0;
      this.deps.onSitChange(false);
    }
    if (this.activePool) {
      this.activePool = null;
      this.swimDist = 0;
      this.deps.setSwimming(null);
      this.syncSwimHud();
    }
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.syncSwimHud();
  }

  dispose(): void {
    if (this.seatedBench) {
      this.seatedBench = null;
      this.deps.onSitChange(false);
    }
    if (this.activePool) {
      this.activePool = null;
      this.deps.setSwimming(null);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDown);
    }
    this.swimHudEl?.remove();
    this.swimVignetteEl?.remove();
    this.swimHudEl = null;
    this.swimTextEl = null;
    this.swimVignetteEl = null;

    this.deps.scene.remove(this.root);
    for (let i = 0; i < this.ownedGeos.length; i++) this.ownedGeos[i].dispose();
    for (let i = 0; i < this.ownedMats.length; i++) this.ownedMats[i].dispose();
    this.ownedGeos.length = 0;
    this.ownedMats.length = 0;
    this.audio.dispose();
  }
}
