import * as THREE from 'three';
import { BUS_ROUTES, type BusRouteDef, type BusRouteId, type BusStopDef } from './bus-routes.ts';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

type RGB = [number, number, number];

export interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export interface NearbyBus {
  id: string;
  routeId: BusRouteId;
  routeName: string;
  headsign: string;
  color: string;
  currentStop: string | null;
  nextStop: string;
  atStop: boolean;
  /** Shortest horizontal distance (m) from player to bus exterior footprint. */
  dist: number;
  speed: number;
  x: number;
  y: number;
  z: number;
}

export interface RideInfo {
  id: string;
  routeId: BusRouteId;
  routeName: string;
  headsign: string;
  color: string;
  currentStop: string | null;
  nextStop: string;
  atStop: boolean;
}

export interface RidePose {
  id: string;
  routeId: BusRouteId;
  routeName: string;
  headsign: string;
  color: string;
  x: number;
  y: number;
  z: number;
  /** Forward heading in Controls.yaw convention: fwd = (sin(yaw), 0, -cos(yaw)). */
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  /** Name of stop currently dwelling at, or null while moving. */
  currentStop: string | null;
  /** Upcoming stop name. */
  nextStop: string;
  /** True while paused at an ISB stop (doors open). */
  atStop: boolean;
  /** Seconds remaining in current stop dwell (0 while moving). */
  dwellRemaining: number;
}

export interface AlightPose {
  x: number;
  y: number;
  z: number;
  /** Forward heading in Controls.yaw convention. */
  yaw: number;
}

/** What someone taking the wheel needs to know. */
export interface DrivenBus {
  id: string;
  route: BusRouteDef;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface DrivenPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  wheelAngle: number;
}

export interface CampusBusesOptions {
  /** Synchronise all buses to Date.now() / 1000 so multiplayer clients see identical arrivals (default: true). */
  syncClock?: boolean;
  /** Hide and skip 3D ground sampling for buses farther than this horizontal range (m) from focusPos (default: 380). */
  cullDistance?: number;
  /** Buses spawned per route loop (default: 2, giving 8 buses across D1, D2, A1, A2). */
  busesPerRoute?: number;
}

// Bus dimensions & driving constants (facing -Z, grounded at wheel bottoms y = 0).
const BUS_LENGTH = 11.5;
const BUS_WIDTH = 2.5;
const BUS_HALF_LEN = BUS_LENGTH * 0.5;
const BUS_HALF_WID = BUS_WIDTH * 0.5;
const HALF_WHEELBASE = 3.1;
const WHEEL_RADIUS = 0.5;

const CRUISE_SPEED = 11.2; // m/s (~40 km/h)
const MIN_CURVE_SPEED = 5.2; // m/s on tight bends
const ACCEL = 3.8; // m/s^2
const DECEL = 4.5; // m/s^2
const STOP_DWELL = 4.5; // seconds paused at each ISB stop
const LANE_OFFSET = 1.55; // left-hand Singapore road lane offset (m)
const BOARD_RADIUS = 6.5; // generous boarding range from bus exterior (m)
const ALIGHT_LEFT_OFFSET = 2.6; // kerbside exit offset from bus centre (m)
const DEFAULT_CULL_DIST = 380;
const OUT_OF_SIGHT = 130; // a bus left standing goes back to its timetable once nobody is this close to it (m)
const MAX_GUESTS = 4; // buses drawn round other players who are driving

const SIM_STEP = 0.1; // seconds per integration tick when baking deterministic loop schedule
const SAMPLE_DT = 0.25; // seconds per baked schedule keyframe

// Subtle per-route phase offsets so D1/D2/A1/A2 don't bunch at shared stops like UTown or CLB.
const ROUTE_PHASE: Record<BusRouteId, number> = {
  D1: 0.04,
  D2: 0.19,
  A1: 0.11,
  A2: 0.27,
};

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

function parseHexColor(css: string): RGB {
  const n = Number.parseInt(css.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex(0xef7c00);
  return hex(n);
}

const PAL = {
  white: hex(0xf4f6f9),
  whiteRoof: hex(0xeaeef3),
  nusBlue: hex(0x003d7c),
  nusBlueDark: hex(0x002a57),
  nusOrange: hex(0xef7c00),
  acPod: hex(0xdce3ec),
  acVent: hex(0x364152),
  trim: hex(0x1e293b),
  bumper: hex(0x273140),
  glass: hex(0x162436),
  doorGlass: hex(0x1e3148),
  headlight: hex(0xfff5cc),
  indicator: hex(0xf59e0b),
  taillight: hex(0xdc2626),
  tire: hex(0x161920),
  rim: hex(0xcbd5e1),
  hub: hex(0x334155),
};

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nmat = new THREE.Matrix3();

/** Merge primitives into one indexed BufferGeometry with per-vertex sRGB + AO (matching M.character). */
export function mergeParts(parts: PartSpec[]): THREE.BufferGeometry {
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
      const vAo = THREE.MathUtils.clamp(ao * (0.91 + 0.09 * _n.y), 0.58, 1.0);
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

/** Build the merged static body geometry for one route colour (~11.5 m x 2.5 m x 3.1 m, facing -Z). */
function buildBusBodyGeometry(routeHex: string): THREE.BufferGeometry {
  const accent = parseHexColor(routeHex);
  const parts: PartSpec[] = [
    // Underbody chassis rail (clears road crests & kerbs)
    { geo: new THREE.BoxGeometry(2.08, 0.34, 10.6), col: PAL.trim, ao: 0.68, pos: [0, 0.48, 0] },
    // Lower NUS navy body skirt
    { geo: new THREE.BoxGeometry(2.48, 0.84, 11.24), col: PAL.nusBlue, ao: 0.92, pos: [0, 0.86, 0] },
    // Subtle NUS orange lower sill stripe
    { geo: new THREE.BoxGeometry(2.51, 0.075, 11.26), col: PAL.nusOrange, ao: 0.95, pos: [0, 0.52, 0] },
    // Vibrant route-coloured horizontal livery belt around body
    { geo: new THREE.BoxGeometry(2.52, 0.3, 11.28), col: accent, ao: 0.96, pos: [0, 1.43, 0] },
    // Crisp white upper body shell
    { geo: new THREE.BoxGeometry(2.46, 1.44, 11.16), col: PAL.white, ao: 0.97, pos: [0, 2.3, 0.04] },
    // Sloped front nose panel & roof brow
    { geo: new THREE.BoxGeometry(2.44, 0.78, 0.22), col: PAL.nusBlue, ao: 0.93, pos: [0, 0.95, -5.62] },
    { geo: new THREE.BoxGeometry(2.46, 0.24, 0.24), col: accent, ao: 0.96, pos: [0, 1.44, -5.62] },
    { geo: new THREE.BoxGeometry(2.42, 0.28, 0.24), col: PAL.white, ao: 0.98, pos: [0, 2.9, -5.56] },
    // Front ventilation grille
    { geo: new THREE.BoxGeometry(1.36, 0.26, 0.06), col: PAL.nusBlueDark, ao: 0.78, pos: [0, 0.86, -5.73] },
    // Roof cap (top at y = 3.12 m)
    { geo: new THREE.BoxGeometry(2.36, 0.1, 10.72), col: PAL.whiteRoof, ao: 0.99, pos: [0, 3.07, 0.06] },
    // Classic Singapore tropical roof AC unit + intake vent + route accent bar
    { geo: new THREE.BoxGeometry(1.76, 0.24, 4.1), col: PAL.acPod, ao: 0.96, pos: [0, 3.24, 0.15] },
    { geo: new THREE.BoxGeometry(1.42, 0.05, 3.6), col: PAL.acVent, ao: 0.82, pos: [0, 3.37, 0.15] },
    { geo: new THREE.BoxGeometry(1.8, 0.07, 3.85), col: accent, ao: 0.96, pos: [0, 3.24, 0.15] },

    // Panoramic front windshield (facing -Z, slight aerodynamic rake)
    { geo: new THREE.BoxGeometry(2.26, 1.12, 0.08), col: PAL.glass, ao: 0.84, pos: [0, 2.18, -5.56], rot: [0.06, 0, 0] },
    // Left (-X) & Right (+X) continuous tinted side windows
    { geo: new THREE.BoxGeometry(0.06, 1.04, 9.64), col: PAL.glass, ao: 0.85, pos: [-1.23, 2.26, 0.18] },
    { geo: new THREE.BoxGeometry(0.06, 1.04, 9.64), col: PAL.glass, ao: 0.85, pos: [1.23, 2.26, 0.18] },
    // Rear tinted window
    { geo: new THREE.BoxGeometry(2.12, 0.96, 0.06), col: PAL.glass, ao: 0.84, pos: [0, 2.26, 5.63] },

    // Front & rear bumpers
    { geo: new THREE.BoxGeometry(2.54, 0.26, 0.24), col: PAL.bumper, ao: 0.78, pos: [0, 0.56, -5.66] },
    { geo: new THREE.BoxGeometry(2.54, 0.26, 0.24), col: PAL.bumper, ao: 0.78, pos: [0, 0.56, 5.66] },

    // Side wing mirrors (extending forward/outward near front pillars)
    { geo: new THREE.BoxGeometry(0.14, 0.34, 0.14), col: PAL.trim, ao: 0.84, pos: [-1.42, 2.18, -5.5] },
    { geo: new THREE.BoxGeometry(0.14, 0.34, 0.14), col: PAL.trim, ao: 0.84, pos: [1.42, 2.18, -5.5] },
    { geo: new THREE.BoxGeometry(0.24, 0.05, 0.06), col: PAL.trim, ao: 0.84, pos: [-1.32, 2.34, -5.5] },
    { geo: new THREE.BoxGeometry(0.24, 0.05, 0.06), col: PAL.trim, ao: 0.84, pos: [1.32, 2.34, -5.5] },

    // Warm headlights & amber corner indicators
    { geo: new THREE.BoxGeometry(0.42, 0.18, 0.08), col: PAL.headlight, ao: 1.0, pos: [-0.88, 0.92, -5.73] },
    { geo: new THREE.BoxGeometry(0.42, 0.18, 0.08), col: PAL.headlight, ao: 1.0, pos: [0.88, 0.92, -5.73] },
    { geo: new THREE.BoxGeometry(0.14, 0.18, 0.08), col: PAL.indicator, ao: 1.0, pos: [-1.16, 0.92, -5.71] },
    { geo: new THREE.BoxGeometry(0.14, 0.18, 0.08), col: PAL.indicator, ao: 1.0, pos: [1.16, 0.92, -5.71] },

    // Red rear taillights & high-mount brake strip (mounted above rear LED badge)
    { geo: new THREE.BoxGeometry(0.46, 0.22, 0.08), col: PAL.taillight, ao: 1.0, pos: [-0.94, 1.04, 5.68] },
    { geo: new THREE.BoxGeometry(0.46, 0.22, 0.08), col: PAL.taillight, ao: 1.0, pos: [0.94, 1.04, 5.68] },
    { geo: new THREE.BoxGeometry(0.56, 0.06, 0.05), col: PAL.taillight, ao: 1.0, pos: [0, 3.05, 5.62] },
  ];

  // Dark window mullions along both sides for authentic bus framing
  for (const mz of [-3.6, -1.8, 0.0, 1.8, 3.6, 4.95]) {
    parts.push(
      { geo: new THREE.BoxGeometry(0.08, 1.06, 0.12), col: PAL.trim, ao: 0.82, pos: [-1.235, 2.26, mz] },
      { geo: new THREE.BoxGeometry(0.08, 1.06, 0.12), col: PAL.trim, ao: 0.82, pos: [1.235, 2.26, mz] },
    );
  }

  // Kerbside (-X, Singapore left-hand traffic) front & middle double-leaf boarding doors
  for (const dz of [-4.25, -0.35]) {
    parts.push(
      { geo: new THREE.BoxGeometry(0.08, 2.04, 1.26), col: PAL.trim, ao: 0.8, pos: [-1.232, 1.56, dz] },
      { geo: new THREE.BoxGeometry(0.09, 1.88, 1.12), col: PAL.doorGlass, ao: 0.88, pos: [-1.236, 1.58, dz] },
      { geo: new THREE.BoxGeometry(0.095, 1.94, 0.06), col: PAL.trim, ao: 0.8, pos: [-1.24, 1.58, dz] },
    );
  }

  // Recessed dark wheel-well hoods around all 4 wheels
  for (const wx of [-1.22, 1.22]) {
    for (const wz of [-HALF_WHEELBASE, HALF_WHEELBASE]) {
      parts.push({
        geo: new THREE.BoxGeometry(0.14, 0.64, 1.24),
        col: PAL.trim,
        ao: 0.66,
        pos: [wx, 0.64, wz],
      });
    }
  }

  return mergeParts(parts);
}

/** Build one merged rotating wheel-pair axle (left + right wheels at y = 0, spinning around local X). */
function buildAxleGeometry(): THREE.BufferGeometry {
  const parts: PartSpec[] = [];
  for (const wx of [-1.12, 1.12]) {
    parts.push(
      // Rubber tire (radius 0.50 m -> bottom sits at exact y = 0 when axle is at y = 0.50)
      {
        geo: new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.34, 16),
        col: PAL.tire,
        ao: 0.78,
        pos: [wx, 0, 0],
        rot: [0, 0, Math.PI / 2],
      },
      // Silver wheel rim
      {
        geo: new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12),
        col: PAL.rim,
        ao: 0.94,
        pos: [wx, 0, 0],
        rot: [0, 0, Math.PI / 2],
      },
      // Crossed hub spokes so rotation is clearly legible
      {
        geo: new THREE.BoxGeometry(0.38, 0.44, 0.07),
        col: PAL.hub,
        ao: 0.85,
        pos: [wx, 0, 0],
      },
      {
        geo: new THREE.BoxGeometry(0.38, 0.07, 0.44),
        col: PAL.hub,
        ao: 0.85,
        pos: [wx, 0, 0],
      },
    );
  }
  return mergeParts(parts);
}

/**
 * Single merged quad geometry for all LED signs on a bus (1 draw call):
 *  - Front destination LED board (atlas top half: v = 0.5..1.0)
 *  - Rear route badge LED (atlas bottom-left: u = 0..0.5, v = 0..0.5)
 *  - Kerbside (-X) route badge above front door (atlas bottom-left)
 *  - Kerbside (-X) door-open / boarding status strip (atlas bottom-right: u = 0.5..1.0, v = 0..0.5)
 */
function buildLedSignsGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const addQuad = (
    bl: [number, number, number],
    br: [number, number, number],
    tr: [number, number, number],
    tl: [number, number, number],
    u0: number,
    v0: number,
    u1: number,
    v1: number,
  ) => {
    const base = pos.length / 3;
    pos.push(...bl, ...br, ...tr, ...tl);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Front LED facing -Z (viewer looking +Z sees +X on left, -X on right)
  addQuad(
    [1.08, 2.66, -5.69],
    [-1.08, 2.66, -5.69],
    [-1.08, 3.04, -5.69],
    [1.08, 3.04, -5.69],
    0,
    0.5,
    1,
    1,
  );

  // Rear route LED facing +Z (viewer looking -Z sees -X on left, +X on right)
  addQuad(
    [-0.56, 2.68, 5.66],
    [0.56, 2.68, 5.66],
    [0.56, 3.0, 5.66],
    [-0.56, 3.0, 5.66],
    0,
    0,
    0.5,
    0.5,
  );

  // Kerbside (-X) route badge above front door (viewer looking +X sees -Z on left, +Z on right)
  addQuad(
    [-1.275, 2.7, -4.8],
    [-1.275, 2.7, -3.7],
    [-1.275, 2.98, -3.7],
    [-1.275, 2.98, -4.8],
    0,
    0,
    0.5,
    0.5,
  );

  // Kerbside (-X) door-open / boarding status strip between front & middle doors
  addQuad(
    [-1.275, 2.74, -3.4],
    [-1.275, 2.74, -1.1],
    [-1.275, 2.95, -1.1],
    [-1.275, 2.95, -3.4],
    0.5,
    0,
    1,
    0.5,
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, weight: string, startPx: number, maxW: number, font: string) {
  let size = startPx;
  ctx.font = `${weight} ${size}px ${font}`;
  while (size > 12 && ctx.measureText(text).width > maxW) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${font}`;
  }
}

interface LedCanvasHandle {
  texture: THREE.Texture;
  draw(stopText: string, atStop: boolean): void;
  /** What it shows now, so that it is only drawn again on a change. */
  lastKey: string;
  open: boolean;
}

function createLedAtlas(route: BusRouteDef): LedCanvasHandle {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([12, 16, 24, 255]), 1, 1);
    tex.needsUpdate = true;
    return { texture: tex, draw: () => {}, lastKey: '', open: false };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const draw = (stopText: string, atStop: boolean) => {
    // 1) Top half (0..512, 0..128): Front LED destination & next-stop board
    ctx.fillStyle = '#090c12';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#151b26';
    for (let gx = 8; gx < 512; gx += 12) {
      for (let gy = 8; gy < 128; gy += 12) {
        ctx.fillRect(gx, gy, 3, 3);
      }
    }

    // Route pill on left
    ctx.fillStyle = route.color;
    roundRect(ctx, 14, 16, 126, 96, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 62px system-ui, -apple-system, sans-serif';
    ctx.fillText(route.id, 77, 66);

    // Glowing amber LED destination + next stop
    ctx.textAlign = 'left';
    ctx.fillStyle = atStop ? '#4ade80' : '#ffb703';
    const topLine = atStop ? `BOARDING · ${stopText.toUpperCase()}` : route.headsign;
    fitText(ctx, topLine, '700', 30, 344, 'ui-monospace, Menlo, monospace');
    ctx.fillText(topLine, 156, 46);

    ctx.fillStyle = '#ffd166';
    const botLine = atStop ? 'DOORS OPEN · PRESS E' : `NEXT: ${stopText.toUpperCase()}`;
    fitText(ctx, botLine, '700', 24, 344, 'ui-monospace, Menlo, monospace');
    ctx.fillText(botLine, 156, 90);

    // 2) Bottom-left (0..256, 128..256): Rear & kerbside route badge
    ctx.fillStyle = '#090c12';
    ctx.fillRect(0, 128, 256, 128);
    ctx.fillStyle = route.color;
    roundRect(ctx, 14, 142, 118, 100, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 58px system-ui, -apple-system, sans-serif';
    ctx.fillText(route.id, 73, 194);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb703';
    fitText(ctx, stopText.toUpperCase(), '700', 22, 108, 'ui-monospace, Menlo, monospace');
    ctx.fillText(stopText.toUpperCase(), 142, 178);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 17px system-ui, -apple-system, sans-serif';
    ctx.fillText('NUS ISB', 142, 214);

    // 3) Bottom-right (256..512, 128..256): Kerbside door-open / boarding status strip
    ctx.fillStyle = atStop ? '#063322' : '#0b1019';
    ctx.fillRect(256, 128, 256, 128);
    ctx.textAlign = 'center';
    if (atStop) {
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 30px ui-monospace, Menlo, monospace';
      ctx.fillText('DOORS OPEN', 384, 174);
      ctx.fillStyle = '#bbf7d0';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('BOARDING NOW', 384, 214);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 24px ui-monospace, Menlo, monospace';
      ctx.fillText(`SERVICE ${route.id}`, 384, 176);
      ctx.fillStyle = '#ffb703';
      fitText(ctx, stopText.toUpperCase(), '700', 18, 232, 'ui-monospace, Menlo, monospace');
      ctx.fillText(stopText.toUpperCase(), 384, 212);
    }

    texture.needsUpdate = true;
  };

  return { texture, draw, lastKey: '', open: false };
}

interface RouteSchedule {
  cycleDuration: number;
  sampleDt: number;
  count: number;
  dists: Float32Array;
  speeds: Float32Array;
  stopIndices: Uint16Array;
  dwellRem: Float32Array;
}

interface PreparedRoute {
  def: BusRouteDef;
  cumDist: Float64Array;
  totalLen: number;
  stops: readonly BusStopDef[];
  schedule: RouteSchedule;
  bodyGeo: THREE.BufferGeometry;
}

interface BusEntity {
  id: string;
  /** Who moves it: the timetable, the player at the wheel, or nobody since the player left it. */
  by: 'timetable' | 'player' | 'nobody';
  route: PreparedRoute;
  phaseSec: number;
  group: THREE.Group;
  frontAxle: THREE.Mesh;
  rearAxle: THREE.Mesh;
  led: LedCanvasHandle;
  ledMat: THREE.MeshBasicMaterial;
  // Kinematic state
  dist: number;
  speed: number;
  stopIdx: number;
  atStop: boolean;
  dwellRemaining: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  wheelAngle: number;
  groundInit: boolean;
  yawInit: boolean;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function samplePolyline(
  pts: readonly (readonly [number, number])[],
  cumDist: Float64Array,
  totalLen: number,
  rawDist: number,
  out: { x: number; z: number; dx: number; dz: number },
): void {
  let d = rawDist % totalLen;
  if (d < 0) d += totalLen;

  let lo = 0;
  let hi = cumDist.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= d) lo = mid;
    else hi = mid;
  }

  const segLen = Math.max(1e-5, cumDist[hi] - cumDist[lo]);
  const t = Math.max(0, Math.min(1, (d - cumDist[lo]) / segLen));
  const p0 = pts[lo];
  const p1 = pts[hi];
  const x = p0[0] + (p1[0] - p0[0]) * t;
  const z = p0[1] + (p1[1] - p0[1]) * t;

  // Forward lookahead smooths short polyline corners while staying well-defined at 180-deg spurs.
  const aheadD = (d + 4.5) % totalLen;
  let alo = 0;
  let ahi = cumDist.length - 1;
  while (alo + 1 < ahi) {
    const mid = (alo + ahi) >> 1;
    if (cumDist[mid] <= aheadD) alo = mid;
    else ahi = mid;
  }
  const at = Math.max(0, Math.min(1, (aheadD - cumDist[alo]) / Math.max(1e-5, cumDist[ahi] - cumDist[alo])));
  const ax = pts[alo][0] + (pts[ahi][0] - pts[alo][0]) * at;
  const az = pts[alo][1] + (pts[ahi][1] - pts[alo][1]) * at;

  let dx = ax - x;
  let dz = az - z;
  let len = Math.hypot(dx, dz);
  if (len > 0.25) {
    dx /= len;
    dz /= len;
  } else {
    dx = p1[0] - p0[0];
    dz = p1[1] - p0[1];
    len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
  }

  out.x = x;
  out.z = z;
  out.dx = dx;
  out.dz = dz;
}

/**
 * Precompute one complete deterministic loop of a route (including curve slowdowns,
 * smooth braking, 4.5 s dwell at every ISB stop, and smooth acceleration out of stops).
 * Because every client samples the exact same schedule by wall-clock time modulo cycleDuration,
 * multiplayer clients see every bus arrive at UTown / CLB at the exact same second with zero bandwidth.
 */
function buildRouteSchedule(
  pts: readonly (readonly [number, number])[],
  cumDist: Float64Array,
  totalLen: number,
  stops: readonly BusStopDef[],
): RouteSchedule {
  const sCur = { x: 0, z: 0, dx: 0, dz: -1 };
  const sFar = { x: 0, z: 0, dx: 0, dz: -1 };

  const distsArr: number[] = [];
  const speedsArr: number[] = [];
  const stopsArr: number[] = [];
  const dwellArr: number[] = [];

  let dist = stops.length > 0 ? stops[0].dist : 0;
  let speed = 0;
  let stopIdx = 0;
  let atStop = stops.length > 0;
  let dwellRem = atStop ? STOP_DWELL : 0;
  let travelled = 0;
  let t = 0;
  let nextSampleT = 0;

  const record = () => {
    distsArr.push(dist);
    speedsArr.push(speed);
    stopsArr.push(stopIdx);
    dwellArr.push(atStop ? dwellRem : 0);
  };
  record();
  nextSampleT = SAMPLE_DT;

  // Integrate until the bus completes one full perimeter and comes to rest back at stop 0.
  const maxTime = Math.max(120, (totalLen / 3) + stops.length * (STOP_DWELL + 10));
  while (t < maxTime) {
    if (atStop) {
      speed = 0;
      dwellRem -= SIM_STEP;
      if (dwellRem <= 0) {
        atStop = false;
        dwellRem = 0;
        if (stops.length > 0) stopIdx = (stopIdx + 1) % stops.length;
      }
    } else {
      let distToStop = Infinity;
      if (stops.length > 0) {
        const targetDist = stops[stopIdx].dist;
        distToStop = targetDist - dist;
        if (distToStop < 0) distToStop += totalLen;
      }

      // Curve speed limit from 14 m lookahead
      samplePolyline(pts, cumDist, totalLen, dist, sCur);
      samplePolyline(pts, cumDist, totalLen, dist + 14, sFar);
      const dot = THREE.MathUtils.clamp(sCur.dx * sFar.dx + sCur.dz * sFar.dz, -1, 1);
      const turn = Math.acos(dot) / (Math.PI * 0.5);
      let targetSpeed = THREE.MathUtils.lerp(CRUISE_SPEED, MIN_CURVE_SPEED, THREE.MathUtils.clamp(turn, 0, 1));

      if (distToStop < 24) {
        const approach = Math.sqrt(Math.max(0, 2 * 2.8 * distToStop));
        targetSpeed = Math.min(targetSpeed, approach);
      }

      if (speed < targetSpeed) {
        speed = Math.min(targetSpeed, speed + ACCEL * SIM_STEP);
      } else if (speed > targetSpeed) {
        speed = Math.max(targetSpeed, speed - DECEL * SIM_STEP);
      }

      const step = speed * SIM_STEP;
      if (stops.length > 0 && distToStop <= Math.max(step + 0.35, 0.75)) {
        travelled += distToStop;
        dist = stops[stopIdx].dist;
        speed = 0;
        // Completed the full loop back to stop 0!
        if (stopIdx === 0 && travelled >= totalLen * 0.85) {
          t += SIM_STEP;
          record();
          break;
        }
        atStop = true;
        dwellRem = STOP_DWELL;
      } else {
        travelled += step;
        dist = (dist + step) % totalLen;
        if (stops.length === 0 && travelled >= totalLen) {
          t += SIM_STEP;
          dist = 0;
          record();
          break;
        }
      }
    }

    t += SIM_STEP;
    if (t + 1e-6 >= nextSampleT) {
      record();
      nextSampleT += SAMPLE_DT;
    }
  }

  return {
    cycleDuration: Math.max(SAMPLE_DT, (distsArr.length - 1) * SAMPLE_DT),
    sampleDt: SAMPLE_DT,
    count: distsArr.length,
    dists: Float32Array.from(distsArr),
    speeds: Float32Array.from(speedsArr),
    stopIndices: Uint16Array.from(stopsArr),
    dwellRem: Float32Array.from(dwellArr),
  };
}

/**
 * Rideable NUS Internal Shuttle Bus (ISB) simulation across the real D1, D2, A1, A2 campus loops.
 *
 * Each visible bus uses 5 draw calls (merged body, front axle, rear axle, merged LED signs, contact shadow)
 * and is distance-culled beyond 380 m.
 */
export class CampusBuses {
  readonly group = new THREE.Group();
  private readonly walk: Walk;
  private readonly syncClock: boolean;
  private cullDistSq: number;
  private snapshotCache: RidePose[] = [];
  private readonly routes: PreparedRoute[] = [];
  private readonly buses: BusEntity[] = [];
  private readonly busById = new Map<string, BusEntity>();
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTexs: THREE.Texture[] = [];

  private readonly _sample = { x: 0, z: 0, dx: 0, dz: -1 };
  private visible = true;
  private localTime = 0;
  private _ridingBusId: string | null = null;
  private readonly guests: BusEntity[] = [];
  private guestsUsed = 0;
  private makeBus!: (route: PreparedRoute, id: string, phaseSec: number) => BusEntity;

  constructor(walk: Walk, options: CampusBusesOptions = {}) {
    this.walk = walk;
    this.syncClock = options.syncClock ?? true;
    const cull = options.cullDistance ?? DEFAULT_CULL_DIST;
    this.cullDistSq = cull * cull;
    const perRoute = Math.max(1, Math.min(4, Math.floor(options.busesPerRoute ?? 2)));

    this.group.name = 'CampusBuses';

    // Shared geometries & shadow material across all 8 buses
    const axleGeo = buildAxleGeometry();
    const ledGeo = buildLedSignsGeometry();
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = M.blobShadow({ value: 0.46 });
    this.ownedGeos.push(axleGeo, ledGeo, shadowGeo);
    this.ownedMats.push(shadowMat);

    this.makeBus = (route, id, phaseSec) => {
      const busGroup = new THREE.Group();
      busGroup.name = `ISB_${id}`;
      busGroup.rotation.order = 'YXZ';

      const bodyMesh = new THREE.Mesh(route.bodyGeo, M.character);
      busGroup.add(bodyMesh);

      const frontAxle = new THREE.Mesh(axleGeo, M.character);
    frontAxle.position.set(0, WHEEL_RADIUS, -HALF_WHEELBASE);
      busGroup.add(frontAxle);

      const rearAxle = new THREE.Mesh(axleGeo, M.character);
    rearAxle.position.set(0, WHEEL_RADIUS, HALF_WHEELBASE);
      busGroup.add(rearAxle);

      const led = createLedAtlas(route.def);
    this.ownedTexs.push(led.texture);
      const ledMat = new THREE.MeshBasicMaterial({ map: led.texture });
    this.ownedMats.push(ledMat);
      const ledMesh = new THREE.Mesh(ledGeo, ledMat);
      busGroup.add(ledMesh);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0, 0.035, 0);
    shadowMesh.scale.set(3.4, 1, 12.6);
    shadowMesh.renderOrder = 2;
      busGroup.add(shadowMesh);

      const bus: BusEntity = {
      id,
      by: 'timetable',
      route,
      phaseSec,
      group: busGroup,
      frontAxle,
      rearAxle,
      led,
      ledMat,
      dist: 0,
      speed: 0,
      stopIdx: 0,
      atStop: false,
      dwellRemaining: 0,
      x: route.def.pts[0][0],
      y: 0,
      z: route.def.pts[0][1],
      yaw: 0,
      pitch: 0,
      roll: 0,
      wheelAngle: 0,
      groundInit: false,
      yawInit: false,
    };
      this.group.add(busGroup);
      return bus;
    };

    for (const def of BUS_ROUTES) {
      if (def.pts.length < 2) continue;
      const cumDist = new Float64Array(def.pts.length);
      cumDist[0] = 0;
      for (let i = 1; i < def.pts.length; i++) {
        cumDist[i] = cumDist[i - 1] + Math.hypot(def.pts[i][0] - def.pts[i - 1][0], def.pts[i][1] - def.pts[i - 1][1]);
      }
      const totalLen = cumDist[def.pts.length - 1];
      if (totalLen < 20) continue;

      const schedule = buildRouteSchedule(def.pts, cumDist, totalLen, def.stops);
      // One merged body geometry shared by the buses on this route
      const bodyGeo = buildBusBodyGeometry(def.color);
      this.ownedGeos.push(bodyGeo);
      const route: PreparedRoute = { def, cumDist, totalLen, stops: def.stops, schedule, bodyGeo };
      this.routes.push(route);

      for (let k = 0; k < perRoute; k++) {
        const bus = this.makeBus(route, `${def.id}-${k + 1}`, (((ROUTE_PHASE[def.id] ?? 0) + k / perRoute) % 1) * schedule.cycleDuration);
        this.buses.push(bus);
        this.busById.set(bus.id, bus);
      }
    }

    // Initialise deterministic positions immediately so getNearest/getSnapshots work on frame 0
    this.update(0);
  }

  get busCount(): number {
    return this.buses.length;
  }

  get routeCount(): number {
    return this.routes.length;
  }

  get isRiding(): boolean {
    return this._ridingBusId !== null;
  }

  get ridingBusId(): string | null {
    return this._ridingBusId;
  }

  /** Hide or show all buses and LED signs (used during automated window.__nus.setCamera captures). */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  /** Reduce bus draw/grounding distance on slower GPUs. */
  setLowPower(low: boolean): void {
    this.cullDistSq = low ? 135 * 135 : 220 * 220;
  }

  /** Set explicit simulation clock time in seconds (primarily for deterministic testing when syncClock is false). */
  setTime(seconds: number): void {
    this.localTime = seconds;
  }

  private sampleGround(x: number, z: number, refY: number): number {
    const surf = this.walk.surfaceBelow(x, z, refY + 4);
    if (surf !== null) return surf;
    return this.walk.approxGround(x, z) ?? refY;
  }

  private resolveStopNames(bus: BusEntity): { currentStop: string | null; nextStop: string } {
    const stops = bus.route.stops;
    if (stops.length === 0) return { currentStop: null, nextStop: bus.route.def.name };
    const idx = bus.stopIdx % stops.length;
    if (bus.atStop) {
      return {
        currentStop: stops[idx].name,
        nextStop: stops[(idx + 1) % stops.length].name,
      };
    }
    return {
      currentStop: null,
      nextStop: stops[idx].name,
    };
  }

  private makeRidePose(bus: BusEntity): RidePose {
    const { currentStop, nextStop } = this.resolveStopNames(bus);
    return {
      id: bus.id,
      routeId: bus.route.def.id,
      routeName: bus.route.def.name,
      headsign: bus.route.def.headsign,
      color: bus.route.def.color,
      x: bus.x,
      y: bus.y,
      z: bus.z,
      yaw: bus.yaw,
      pitch: bus.pitch,
      roll: bus.roll,
      speed: bus.speed,
      currentStop,
      nextStop,
      atStop: bus.atStop,
      dwellRemaining: bus.dwellRemaining,
    };
  }

  /** Put a bus where its timetable has it now, with the place on the centreline in _sample. Returns metres along the loop. */
  private followTimetable(bus: BusEntity, nowSec: number): number {
    const { route } = bus;
    const sch = route.schedule;
    const cycle = sch.cycleDuration;

    // Exact O(1) lookup in the deterministic schedule
    const rawT = nowSec + bus.phaseSec;
    let u = rawT % cycle;
    if (u < 0) u += cycle;
    const fIdx = u / sch.sampleDt;
    const i0 = Math.min(sch.count - 2, Math.floor(fIdx));
    const i1 = i0 + 1;
    const frac = Math.max(0, Math.min(1, fIdx - i0));

    const d0 = sch.dists[i0];
    let d1 = sch.dists[i1];
    if (d1 < d0 - route.totalLen * 0.5) d1 += route.totalLen;

    const dw0 = sch.dwellRem[i0];
    const dw1 = sch.dwellRem[i1];
    let distCont: number;
    if (dw0 > 0) {
      bus.atStop = true;
      bus.dwellRemaining = Math.max(0, dw0 + (dw1 - dw0) * frac);
      bus.stopIdx = sch.stopIndices[i0];
      bus.speed = 0;
      distCont = d0;
    } else {
      bus.atStop = false;
      bus.dwellRemaining = 0;
      bus.stopIdx = sch.stopIndices[i0];
      bus.speed = sch.speeds[i0] + (sch.speeds[i1] - sch.speeds[i0]) * frac;
      distCont = d0 + (d1 - d0) * frac;
    }
    bus.dist = distCont % route.totalLen;

    // Sample centreline position & forward direction
    samplePolyline(route.def.pts, route.cumDist, route.totalLen, bus.dist, this._sample);
    return distCont;
  }

  /** Advance all buses along their deterministic campus loops, ground nearby buses, and distance-cull far ones. */
  update(dt: number, focusPos?: THREE.Vector3Like): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.25);
    const nowSec = this.syncClock ? Date.now() / 1000 : (this.localTime += clampedDt);
    const yawBlend = clampedDt > 0 ? 1 - Math.exp(-clampedDt * 6.5) : 1;
    const poseBlend = clampedDt > 0 ? 1 - Math.exp(-clampedDt * 12) : 1;

    for (let i = 0; i < this.buses.length; i++) {
      const bus = this.buses[i];
      if (bus.by === 'player') continue;
      const distCont = this.followTimetable(bus, nowSec);
      if (bus.by === 'nobody') {
        bus.speed = 0;
        const { x, z } = this._sample;
        if (!focusPos || Math.min(Math.hypot(bus.x - focusPos.x, bus.z - focusPos.z), Math.hypot(x - focusPos.x, z - focusPos.z)) < OUT_OF_SIGHT) continue;
        bus.by = 'timetable';
        bus.groundInit = bus.yawInit = false;
        bus.led.lastKey = '';
      }
      const { route } = bus;
      const targetYaw = Math.atan2(this._sample.dx, -this._sample.dz);
      if (!bus.yawInit) {
        bus.yaw = targetYaw;
        bus.yawInit = true;
      } else if (!bus.atStop) {
        bus.yaw = lerpAngle(bus.yaw, targetYaw, yawBlend);
      }

      // Left-hand Singapore road lane offset using smoothed heading so 180-deg spurs arc smoothly
      const fwdX = Math.sin(bus.yaw);
      const fwdZ = -Math.cos(bus.yaw);
      const leftX = -Math.cos(bus.yaw);
      const leftZ = -Math.sin(bus.yaw);

      bus.x = this._sample.x + leftX * LANE_OFFSET;
      bus.z = this._sample.z + leftZ * LANE_OFFSET;

      const isRidden = bus.id === this._ridingBusId;
      let inRange = true;
      if (focusPos && !isRidden) {
        const dx = bus.x - focusPos.x;
        const dz = bus.z - focusPos.z;
        inRange = dx * dx + dz * dz <= this.cullDistSq;
      }

      bus.group.visible = inRange;
      if (!inRange) {
        // Keep approximate ground up to date cheaply so getNearest stays valid if player teleports
        if (!bus.groundInit) {
          bus.y = this.walk.approxGround(bus.x, bus.z) ?? 0;
        }
        continue;
      }

      // Ground smoothly via front & rear axle height samples (supports Kent Ridge hills & College Link bridge)
      const refY = bus.groundInit ? bus.y : (this.walk.approxGround(bus.x, bus.z) ?? 0);
      const hMid = this.sampleGround(bus.x, bus.z, refY);
      const hFront = this.sampleGround(bus.x + fwdX * HALF_WHEELBASE, bus.z + fwdZ * HALF_WHEELBASE, hMid);
      const hBack = this.sampleGround(bus.x - fwdX * HALF_WHEELBASE, bus.z - fwdZ * HALF_WHEELBASE, hMid);
      const targetY = Math.max(hMid - 0.12, 0.5 * (hFront + hBack));
      const targetPitch = THREE.MathUtils.clamp(Math.atan2(hFront - hBack, HALF_WHEELBASE * 2), -0.35, 0.35);

      const hLeft = this.sampleGround(bus.x + leftX * 1.1, bus.z + leftZ * 1.1, targetY);
      const hRight = this.sampleGround(bus.x - leftX * 1.1, bus.z - leftZ * 1.1, targetY);
      const targetRoll = THREE.MathUtils.clamp(Math.atan2(hRight - hLeft, 2.2), -0.14, 0.14);

      if (!bus.groundInit) {
        bus.y = targetY;
        bus.pitch = targetPitch;
        bus.roll = targetRoll;
        bus.groundInit = true;
      } else {
        bus.y += (targetY - bus.y) * poseBlend;
        bus.pitch += (targetPitch - bus.pitch) * poseBlend;
        bus.roll += (targetRoll - bus.roll) * poseBlend;
      }

      // Spin wheels forward (facing -Z -> negative X rotation rolls top toward -Z)
      const loops = Math.floor((nowSec + bus.phaseSec) / route.schedule.cycleDuration);
      bus.wheelAngle = -((loops * route.totalLen + distCont) / WHEEL_RADIUS);
      // Refresh LED canvas only when stop or door state changes
      const { currentStop, nextStop } = this.resolveStopNames(bus);
      const stopLabel = bus.atStop ? (currentStop ?? nextStop) : nextStop;
      const ledKey = `${bus.atStop ? 1 : 0}:${stopLabel}`;
      if (bus.led.lastKey !== ledKey) {
        bus.led.lastKey = ledKey;
        bus.led.draw(stopLabel, bus.atStop);
      }

      this.pose(bus);
    }

    this.group.visible = this.visible;
    for (let i = this.guestsUsed; i < this.guests.length; i++) this.guests[i].group.visible = false;
    this.guestsUsed = 0;
  }

  /**
   * Draw a bus round another player who is driving. Call it every frame for each player in bus mode: passengers of a bus
   * on the timetable already have one.
   */
  showDriverBus(x: number, y: number, z: number, yaw: number): void {
    if (!this.visible || this.guestsUsed >= MAX_GUESTS) return;
    for (const b of this.buses)
      if (b.by === 'timetable' && Math.hypot(b.x - x, b.z - z) < 7 && Math.abs(wrapAngle(b.yaw - yaw)) < 0.8) return;
    const k = this.guestsUsed++;
    let g = this.guests[k];
    if (!g) {
      g = this.makeBus(this.routes[k % this.routes.length], `guest-${k}`, 0);
      g.led.draw('Learner driver', false);
      this.guests.push(g);
    }
    const travelled = (x - g.x) * Math.sin(yaw) - (z - g.z) * Math.cos(yaw),
      half = HALF_WHEELBASE,
      front = this.walk.surfaceBelow(x + Math.sin(yaw) * half, z - Math.cos(yaw) * half, y + 1.4) ?? y,
      back = this.walk.surfaceBelow(x - Math.sin(yaw) * half, z + Math.cos(yaw) * half, y + 1.4) ?? y;
    g.pitch += (THREE.MathUtils.clamp(Math.atan2(front - back, half * 2), -0.35, 0.35) - g.pitch) * 0.2;
    if (Math.abs(travelled) < 5) g.wheelAngle -= travelled / WHEEL_RADIUS;
    g.x = x;
    g.y = y;
    g.z = z;
    g.yaw = yaw;
    this.pose(g);
    g.group.visible = true;
  }

  private pose(bus: BusEntity) {
    bus.frontAxle.rotation.x = bus.rearAxle.rotation.x = bus.wheelAngle;
    bus.group.position.set(bus.x, bus.y, bus.z);
    bus.group.rotation.set(bus.pitch, -bus.yaw, bus.roll, 'YXZ');
  }

  /** Buses close enough to drive into, other than the player's own. */
  nearBuses(x: number, z: number, out: { x: number; y: number; z: number; yaw: number }[]): void {
    out.length = 0;
    for (const b of this.buses) if (b.by !== 'player' && b.group.visible && Math.hypot(b.x - x, b.z - z) < 30) out.push(b);
  }

  /** Horizontal distance from point (px, pz) to the oriented rectangular footprint of a bus. */
  private distanceToBusSurface(bus: BusEntity, px: number, pz: number): number {
    const dx = px - bus.x;
    const dz = pz - bus.z;
    const fwdX = Math.sin(bus.yaw);
    const fwdZ = -Math.cos(bus.yaw);
    const leftX = -Math.cos(bus.yaw);
    const leftZ = -Math.sin(bus.yaw);

    const along = Math.abs(dx * fwdX + dz * fwdZ);
    const across = Math.abs(dx * leftX + dz * leftZ);
    const ex = Math.max(0, along - BUS_HALF_LEN);
    const ez = Math.max(0, across - BUS_HALF_WID);
    return Math.hypot(ex, ez);
  }

  /** Find the nearest ISB bus within maxDist (default 6.5 m from bus exterior): one to board, or with `standing` one to drive. */
  getNearest(playerPos: THREE.Vector3Like, maxDist = BOARD_RADIUS, standing = false): NearbyBus | null {
    let best: BusEntity | null = null;
    let bestDist = Infinity;
    let bestScore = Infinity;

    for (let i = 0; i < this.buses.length; i++) {
      const bus = this.buses[i];
      if (bus.by === 'player' || (bus.by === 'nobody' && !standing)) continue;
      // Quick coarse reject before trig
      const dx = playerPos.x - bus.x;
      const dz = playerPos.z - bus.z;
      const maxReach = maxDist + BUS_HALF_LEN + 1;
      if (dx * dx + dz * dz > maxReach * maxReach) continue;

      // Ensure vertical proximity (ignore buses on a bridge deck far above/below the player)
      const busY = bus.groundInit ? bus.y : (this.walk.approxGround(bus.x, bus.z) ?? playerPos.y);
      if (Math.abs(playerPos.y - (busY + 1.4)) > 4.2) continue;

      const dist = this.distanceToBusSurface(bus, playerPos.x, playerPos.z);
      if (dist > maxDist) continue;

      // Slightly prefer a bus paused at a stop when two buses are side-by-side
      const score = dist - (bus.atStop ? 1.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestDist = dist;
        best = bus;
      }
    }

    if (!best) return null;
    const { currentStop, nextStop } = this.resolveStopNames(best);
    return {
      id: best.id,
      routeId: best.route.def.id,
      routeName: best.route.def.name,
      headsign: best.route.def.headsign,
      color: best.route.def.color,
      currentStop,
      nextStop,
      atStop: best.atStop,
      dist: bestDist,
      speed: best.speed,
      x: best.x,
      y: best.y,
      z: best.z,
    };
  }

  /** Board a specific bus by id, or null if not found. */
  board(busId: string): RideInfo | null {
    const bus = this.busById.get(busId);
    if (!bus) return null;
    this._ridingBusId = bus.id;
    bus.group.visible = true;
    const { currentStop, nextStop } = this.resolveStopNames(bus);
    return {
      id: bus.id,
      routeId: bus.route.def.id,
      routeName: bus.route.def.name,
      headsign: bus.route.def.headsign,
      color: bus.route.def.color,
      currentStop,
      nextStop,
      atStop: bus.atStop,
    };
  }

  /** Board the nearest ISB bus within maxDist (default 6.5 m). Returns RideInfo or null. */
  boardNearest(playerPos: THREE.Vector3Like, maxDist = BOARD_RADIUS): RideInfo | null {
    const near = this.getNearest(playerPos, maxDist);
    if (!near) return null;
    return this.board(near.id);
  }

  /** A free spot beside the bus that a passenger can walk to from the door, kerbside first. */
  private computeAlightPose(bus: BusEntity): AlightPose {
    const fwdX = Math.sin(bus.yaw),
      fwdZ = -Math.cos(bus.yaw);
    for (const side of [ALIGHT_LEFT_OFFSET, -ALIGHT_LEFT_OFFSET])
      for (const along of [3.6, 0.4, 2, -2, -4]) {
        const x0 = bus.x + fwdX * along,
          z0 = bus.z + fwdZ * along,
          y0 = this.walk.surfaceBelow(x0, z0, bus.y + 1.2) ?? bus.y,
          out = this.walk.move(x0, z0, x0 - Math.cos(bus.yaw) * side, z0 - Math.sin(bus.yaw) * side, y0),
          away = Math.abs((out.x - bus.x) * Math.cos(bus.yaw) + (out.z - bus.z) * Math.sin(bus.yaw));
        // Short of the side of the bus means a wall or a parapet is in the way.
        if (out.unloaded || away < BUS_HALF_WID + 0.35 || Math.abs(out.y - bus.y) > 1.6) continue;
        return { x: out.x, y: this.walk.floor(out.x, out.z, out.y) ?? out.y, z: out.z, yaw: bus.yaw };
      }
    // Hemmed in on both sides, so out through the front or the back.
    for (const along of [BUS_HALF_LEN + 1, -BUS_HALF_LEN - 1]) {
      const out = this.walk.move(bus.x, bus.z, bus.x + fwdX * along, bus.z + fwdZ * along, bus.y);
      if (Math.hypot(out.x - bus.x, out.z - bus.z) > BUS_HALF_LEN + 0.4 && Math.abs(out.y - bus.y) < 2.5)
        return { x: out.x, y: this.walk.floor(out.x, out.z, out.y) ?? out.y, z: out.z, yaw: bus.yaw };
    }
    const land = this.walk.land(bus.x, bus.z, bus.y + 1.2);
    return land ? { ...land, yaw: bus.yaw } : { x: bus.x, y: bus.y, z: bus.z, yaw: bus.yaw };
  }

  /**
   * Alight from the bus being ridden or driven, onto ground a passenger can walk to. A driven bus stays where it was
   * left until nobody is near it or near the place its timetable has it.
   */
  alight(): AlightPose | null {
    if (!this._ridingBusId) return null;
    const bus = this.busById.get(this._ridingBusId);
    this._ridingBusId = null;
    if (!bus) return null;
    if (bus.by === 'player') {
      bus.by = 'nobody';
      bus.speed = 0;
    }
    return this.computeAlightPose(bus);
  }

  /** Take the wheel of a bus. It leaves its timetable and moves only through moveDriven, and the player rides in it. */
  drive(id: string): DrivenBus | null {
    const bus = this.busById.get(id);
    if (!bus) return null;
    if (!bus.groundInit) bus.y = this.sampleGround(bus.x, bus.z, bus.y);
    bus.by = 'player';
    bus.groundInit = bus.yawInit = true;
    bus.group.visible = true;
    this._ridingBusId = id;
    const { x, y, z, yaw, speed } = bus;
    return { id, route: bus.route.def, x, y, z, yaw, speed };
  }

  /** Left somewhere by a driver, so off its timetable. */
  isStanding(id: string): boolean {
    return this.busById.get(id)?.by === 'nobody';
  }

  moveDriven(p: DrivenPose, stopIdx: number, sign: string, doorsOpen: boolean): void {
    const bus = this._ridingBusId === null ? undefined : this.busById.get(this._ridingBusId);
    if (bus?.by !== 'player') return;
    bus.x = p.x;
    bus.y = p.y;
    bus.z = p.z;
    bus.yaw = p.yaw;
    bus.pitch = p.pitch;
    bus.roll = p.roll;
    bus.speed = p.speed;
    bus.wheelAngle = p.wheelAngle;
    bus.stopIdx = stopIdx;
    bus.atStop = doorsOpen;
    bus.dwellRemaining = 0;
    this.pose(bus);
    if (bus.led.lastKey !== sign || bus.led.open !== doorsOpen) {
      bus.led.lastKey = sign;
      bus.led.open = doorsOpen;
      bus.led.draw(sign, doorsOpen);
    }
  }

  /** Current pose and stop status of the bus being ridden (null if on foot). */
  getRidePose(): RidePose | null {
    if (!this._ridingBusId) return null;
    const bus = this.busById.get(this._ridingBusId);
    if (!bus) return null;
    return this.makeRidePose(bus);
  }

  private writeRidePose(bus: BusEntity, out: RidePose): RidePose {
    const stops = bus.route.stops;
    let currentStop: string | null = null;
    let nextStop: string;
    if (stops.length === 0) {
      nextStop = bus.route.def.name;
    } else {
      const idx = bus.stopIdx % stops.length;
      if (bus.atStop) {
        currentStop = stops[idx].name;
        nextStop = stops[(idx + 1) % stops.length].name;
      } else {
        nextStop = stops[idx].name;
      }
    }
    out.id = bus.id;
    out.routeId = bus.route.def.id;
    out.routeName = bus.route.def.name;
    out.headsign = bus.route.def.headsign;
    out.color = bus.route.def.color;
    out.x = bus.x;
    out.y = bus.y;
    out.z = bus.z;
    out.yaw = bus.yaw;
    out.pitch = bus.pitch;
    out.roll = bus.roll;
    out.speed = bus.speed;
    out.currentStop = currentStop;
    out.nextStop = nextStop;
    out.atStop = bus.atStop;
    out.dwellRemaining = bus.dwellRemaining;
    return out;
  }

  /** Read-only snapshots of all active campus buses (for minimap/UI/debug). */
  getSnapshots(): readonly RidePose[] {
    const n = this.buses.length;
    const cache = this.snapshotCache;
    for (let i = 0; i < n; i++) {
      const bus = this.buses[i];
      const existing = cache[i];
      if (existing) {
        this.writeRidePose(bus, existing);
      } else {
        cache[i] = this.makeRidePose(bus);
      }
    }
    cache.length = n;
    return cache;
  }

  /** True if a world point lies inside any bus chassis (useful for third-person camera collision). */
  isPointInsideBus(x: number, y: number, z: number): boolean {
    for (let i = 0; i < this.buses.length; i++) {
      const b = this.buses[i];
      if (!b.group.visible) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx > 7.5 || dx < -7.5 || dz > 7.5 || dz < -7.5) continue;
      if (y < b.y - 0.1 || y > b.y + 3.45) continue;
      const fwdX = Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);
      const leftX = -Math.cos(b.yaw);
      const leftZ = -Math.sin(b.yaw);
      const along = dx * fwdX + dz * fwdZ;
      const across = dx * leftX + dz * leftZ;
      if (Math.abs(along) < BUS_HALF_LEN + 0.25 && Math.abs(across) < BUS_HALF_WID + 0.25) return true;
    }
    return false;
  }

  dispose(): void {
    this._ridingBusId = null;
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTexs) t.dispose();
    this.ownedGeos.length = 0;
    this.ownedMats.length = 0;
    this.ownedTexs.length = 0;
    this.group.removeFromParent();
  }
}
