import * as THREE from 'three';
import * as M from './materials.ts';

type RGB = [number, number, number];

interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  quat?: THREE.Quaternion;
}

interface SpinSlice {
  start: number;
  count: number;
  cy: number;
  cz: number;
  restPos: Float32Array;
  restNrm: Float32Array;
}

interface OrbitSlice {
  start: number;
  count: number;
  sign: 1 | -1;
  restPos: Float32Array;
}

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// Campus commuter bike palette: NUS orange frame, dark slate tires/saddle/basket/rack, brushed silver hardware.
const COL = {
  orange: hex(0xef7c00),
  orangeDark: hex(0xc96500),
  slate: hex(0x252932),
  slateLight: hex(0x3a404d),
  silver: hex(0xcfd6df),
  silverDark: hex(0x96a0ad),
  lampGlow: hex(0xfff0b8),
  reflectorRed: hex(0xe0352b),
};

// --- Key bicycle dimensions (metres, tire bottoms at y = 0, facing -Z) ---
export const BIKE_WHEEL_RADIUS = 0.33;
export const BIKE_CRANK_RADIUS = 0.145;
export const BIKE_CRANK_RATIO = 0.45;
export const BIKE_FRONT_AXLE_Z = -0.53;
export const BIKE_REAR_AXLE_Z = 0.53;
export const BIKE_CRANK_POS = { y: 0.3, z: 0.05 } as const;
export const BIKE_SADDLE_POS = { y: 0.88, z: 0.2 } as const;
export const BIKE_GRIP_L = { x: -0.23, y: 1.02, z: -0.295 } as const;
export const BIKE_GRIP_R = { x: 0.23, y: 1.02, z: -0.295 } as const;
export const BIKE_PEDAL_X = 0.104;

const TIRE_TUBE = 0.032;
const HEAD_BOT = new THREE.Vector3(0, 0.65, -0.4);
const HEAD_TOP = new THREE.Vector3(0, 0.82, -0.35);
const HEAD_TILT = Math.atan2(HEAD_TOP.z - HEAD_BOT.z, HEAD_TOP.y - HEAD_BOT.y); // ~0.286 rad (73.6 deg head angle)
const MAX_STEER = 0.55;

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nmat = new THREE.Matrix3();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();

/** Build a cylinder PartSpec connecting two 3D points. */
function tubePart(
  a: [number, number, number],
  b: [number, number, number],
  radius: number,
  col: RGB,
  ao = 0.94,
  radialSegments = 8,
): PartSpec {
  _dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _dir.length();
  _mid.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, _dir.divideScalar(Math.max(len, 1e-5)));
  return {
    geo: new THREE.CylinderGeometry(radius, radius, len, radialSegments),
    col,
    ao,
    pos: [_mid.x, _mid.y, _mid.z],
    quat: q,
  };
}

/** Merge groups of PartSpecs into one indexed BufferGeometry and report each group's vertex range. */
function mergeGroups(groups: PartSpec[][]): {
  geo: THREE.BufferGeometry;
  ranges: Array<{ start: number; count: number }>;
} {
  let vertCount = 0;
  let indexCount = 0;
  for (const parts of groups) {
    for (const p of parts) {
      const posAttr = p.geo.getAttribute('position');
      vertCount += posAttr.count;
      indexCount += p.geo.index ? p.geo.index.count : posAttr.count;
    }
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 4);
  const indices = new Uint32Array(indexCount);
  const ranges: Array<{ start: number; count: number }> = [];

  let vOff = 0;
  let iOff = 0;

  for (const parts of groups) {
    const groupStart = vOff;
    for (const p of parts) {
      const g = p.geo;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      const pAttr = g.getAttribute('position');
      const nAttr = g.getAttribute('normal');
      _pos.set(...(p.pos ?? [0, 0, 0]));
      if (p.quat) {
        _quat.copy(p.quat);
      } else {
        _euler.set(...(p.rot ?? [0, 0, 0]));
        _quat.setFromEuler(_euler);
      }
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
    ranges.push({ start: groupStart, count: vOff - groupStart });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(colors, 4));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return { geo, ranges };
}

/** Build a spoked commuter wheel centered at (0, BIKE_WHEEL_RADIUS, axleZ). */
function buildWheelParts(axleZ: number, withCassette: boolean): PartSpec[] {
  const cy = BIKE_WHEEL_RADIUS;
  const parts: PartSpec[] = [
    // Rubber tire (outer radius = 0.298 + 0.032 = 0.330 -> touches y = 0.000 exactly)
    {
      geo: new THREE.TorusGeometry(BIKE_WHEEL_RADIUS - TIRE_TUBE, TIRE_TUBE, 8, 20),
      col: COL.slate,
      ao: 0.86,
      pos: [0, cy, axleZ],
      rot: [0, Math.PI / 2, 0],
    },
    // Brushed alloy rim
    {
      geo: new THREE.TorusGeometry(BIKE_WHEEL_RADIUS - TIRE_TUBE - 0.028, 0.011, 6, 20),
      col: COL.silver,
      ao: 0.96,
      pos: [0, cy, axleZ],
      rot: [0, Math.PI / 2, 0],
    },
    // Axle hub
    {
      geo: new THREE.CylinderGeometry(0.025, 0.025, 0.095, 8),
      col: COL.silver,
      ao: 0.94,
      pos: [0, cy, axleZ],
      rot: [0, 0, Math.PI / 2],
    },
  ];

  if (withCassette) {
    parts.push({
      geo: new THREE.CylinderGeometry(0.052, 0.052, 0.014, 10),
      col: COL.silverDark,
      ao: 0.88,
      pos: [0.036, cy, axleZ],
      rot: [0, 0, Math.PI / 2],
    });
  }

  // 6 diametral spoke bars + subtle orange spoke reflector so spin reads crisply at a glance
  const spokeLen = (BIKE_WHEEL_RADIUS - TIRE_TUBE - 0.032) * 2;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 6;
    const xDish = i % 2 === 0 ? -0.007 : 0.007;
    parts.push({
      geo: new THREE.BoxGeometry(0.006, spokeLen, 0.007),
      col: COL.silver,
      ao: 0.95,
      pos: [xDish, cy, axleZ],
      rot: [angle, 0, 0],
    });
  }
  parts.push({
    geo: new THREE.BoxGeometry(0.012, 0.042, 0.018),
    col: COL.orange,
    ao: 0.98,
    pos: [0, cy + 0.19, axleZ],
  });

  return parts;
}

/** Build curved mudguard fender arc over a wheel. */
function buildFenderParts(axleZ: number, startAngle: number, endAngle: number, segments: number): PartSpec[] {
  const parts: PartSpec[] = [];
  const r = BIKE_WHEEL_RADIUS + 0.026;
  const step = (endAngle - startAngle) / segments;
  const segLen = r * Math.abs(step) * 1.06;
  for (let i = 0; i < segments; i++) {
    const a = startAngle + (i + 0.5) * step;
    // a = 0 is top (+Y), +a tilts toward +Z (rear), -a tilts toward -Z (front)
    const y = BIKE_WHEEL_RADIUS + r * Math.cos(a);
    const z = axleZ + r * Math.sin(a);
    parts.push({
      geo: new THREE.BoxGeometry(0.072, 0.012, segLen),
      col: COL.slateLight,
      ao: 0.9,
      pos: [0, y, z],
      rot: [-a, 0, 0],
    });
  }
  return parts;
}

function buildFrameParts(): PartSpec[] {
  const rearY = BIKE_WHEEL_RADIUS;
  const rearZ = BIKE_REAR_AXLE_Z;
  const bbY = BIKE_CRANK_POS.y;
  const bbZ = BIKE_CRANK_POS.z;
  const seatCluster: [number, number, number] = [0, 0.72, 0.16];
  const seatPostTop: [number, number, number] = [0, 0.85, 0.195];
  const headBot: [number, number, number] = [HEAD_BOT.x, HEAD_BOT.y, HEAD_BOT.z];
  const headTop: [number, number, number] = [HEAD_TOP.x, HEAD_TOP.y, HEAD_TOP.z];

  const parts: PartSpec[] = [
    // Bottom bracket shell
    {
      geo: new THREE.CylinderGeometry(0.028, 0.028, 0.078, 10),
      col: COL.orangeDark,
      ao: 0.86,
      pos: [0, bbY, bbZ],
      rot: [0, 0, Math.PI / 2],
    },
    // Main NUS orange commuter diamond frame
    tubePart([0, bbY, bbZ], seatCluster, 0.02, COL.orange, 0.95),
    tubePart([0, bbY + 0.01, bbZ - 0.015], [0, headBot[1] + 0.02, headBot[2] + 0.01], 0.022, COL.orange, 0.94),
    tubePart([0, 0.7, 0.152], [0, headTop[1] - 0.02, headTop[2] + 0.01], 0.019, COL.orange, 0.96),
    tubePart(headBot, headTop, 0.024, COL.orange, 0.96),
    // Seatpost clamp
    {
      geo: new THREE.CylinderGeometry(0.024, 0.024, 0.026, 8),
      col: COL.slate,
      ao: 0.88,
      pos: seatCluster,
      rot: [-0.24, 0, 0],
    },
    // Silver seatpost
    tubePart(seatCluster, seatPostTop, 0.014, COL.silver, 0.95),
    // Contoured commuter saddle (top surface at y = 0.885)
    {
      geo: new THREE.BoxGeometry(0.15, 0.036, 0.14),
      col: COL.slate,
      ao: 0.9,
      pos: [0, 0.868, 0.235],
    },
    {
      geo: new THREE.BoxGeometry(0.072, 0.032, 0.13),
      col: COL.slate,
      ao: 0.92,
      pos: [0, 0.866, 0.135],
    },
    // Subtle NUS orange saddle tail accent
    {
      geo: new THREE.BoxGeometry(0.12, 0.014, 0.016),
      col: COL.orange,
      ao: 0.96,
      pos: [0, 0.868, 0.308],
    },
    // Chain guard & chain run on right (+X) side
    tubePart([0.052, bbY + 0.04, bbZ], [0.044, rearY + 0.03, rearZ], 0.011, COL.slateLight, 0.86, 6),
    tubePart([0.052, bbY - 0.04, bbZ], [0.044, rearY - 0.028, rearZ], 0.008, COL.silverDark, 0.84, 6),
    // Folded kickstand tucked along left chainstay
    tubePart([-0.06, rearY - 0.01, rearZ - 0.06], [-0.075, rearY - 0.06, rearZ + 0.18], 0.008, COL.slate, 0.82, 6),
  ];

  // Rear triangle stays (left & right)
  for (const sx of [-1, 1]) {
    parts.push(
      tubePart([sx * 0.052, rearY, rearZ], [sx * 0.026, bbY, bbZ], 0.012, COL.orangeDark, 0.9, 6),
      tubePart([sx * 0.052, rearY, rearZ], [sx * 0.018, 0.69, 0.155], 0.011, COL.orange, 0.94, 6),
    );
  }

  // Rear fender
  parts.push(...buildFenderParts(rearZ, -0.35, 1.35, 6));

  // Rear cargo rack (dark slate deck + silver support stays)
  const rackY = 0.715;
  const rackFrontZ = 0.31;
  const rackBackZ = 0.76;
  const rackHalfW = 0.075;
  for (const sx of [-1, 1]) {
    parts.push(
      // Top side rails
      tubePart([sx * rackHalfW, rackY, rackFrontZ], [sx * rackHalfW, rackY, rackBackZ], 0.009, COL.slate, 0.92, 6),
      // Rear axle vertical struts
      tubePart([sx * rackHalfW, rackY, rackBackZ - 0.06], [sx * 0.058, rearY + 0.01, rearZ], 0.008, COL.silver, 0.93, 6),
      // Front rack mounting arms to seatstays
      tubePart([sx * rackHalfW, rackY, rackFrontZ], [sx * 0.024, 0.67, 0.19], 0.008, COL.silver, 0.92, 6),
    );
  }
  // Rack crossbars
  for (const z of [rackFrontZ, 0.46, 0.61, rackBackZ]) {
    parts.push(tubePart([-rackHalfW, rackY, z], [rackHalfW, rackY, z], 0.008, COL.slate, 0.92, 6));
  }

  // Red rear reflector at back of cargo rack
  parts.push(
    {
      geo: new THREE.BoxGeometry(0.058, 0.034, 0.014),
      col: COL.slate,
      ao: 0.88,
      pos: [0, rackY - 0.005, rackBackZ + 0.008],
    },
    {
      geo: new THREE.BoxGeometry(0.048, 0.024, 0.01),
      col: COL.reflectorRed,
      ao: 0.99,
      pos: [0, rackY - 0.005, rackBackZ + 0.016],
    },
  );

  return parts;
}

function buildFrontSteerParts(): PartSpec[] {
  const frontY = BIKE_WHEEL_RADIUS;
  const frontZ = BIKE_FRONT_AXLE_Z;
  const stemBase: [number, number, number] = [HEAD_TOP.x, HEAD_TOP.y, HEAD_TOP.z];
  const stemTop: [number, number, number] = [0, 1.02, -0.375];

  const parts: PartSpec[] = [
    // Fork crown
    {
      geo: new THREE.BoxGeometry(0.095, 0.028, 0.042),
      col: COL.orangeDark,
      ao: 0.9,
      pos: [0, 0.645, -0.405],
    },
    // Fork blades (NUS orange)
    tubePart([-0.036, 0.64, -0.405], [-0.052, frontY, frontZ], 0.014, COL.orange, 0.95, 7),
    tubePart([0.036, 0.64, -0.405], [0.052, frontY, frontZ], 0.014, COL.orange, 0.95, 7),
    // Front fender
    ...buildFenderParts(frontZ, -0.75, 0.55, 5),
    // Silver stem + clamp
    tubePart(stemBase, stemTop, 0.014, COL.silver, 0.95, 8),
    {
      geo: new THREE.CylinderGeometry(0.02, 0.02, 0.052, 8),
      col: COL.slate,
      ao: 0.88,
      pos: [0, 1.02, -0.382],
      rot: [0, 0, Math.PI / 2],
    },
    // Center handlebar tube + swept commuter wings
    tubePart([-0.145, 1.02, -0.375], [0.145, 1.02, -0.375], 0.013, COL.silver, 0.96, 8),
    tubePart([-0.142, 1.02, -0.375], [-0.275, 1.02, -0.27], 0.013, COL.silver, 0.96, 8),
    tubePart([0.142, 1.02, -0.375], [0.275, 1.02, -0.27], 0.013, COL.silver, 0.96, 8),
    // Ergonomic dark slate grips + orange end caps
    tubePart([-0.18, 1.02, -0.345], [-0.28, 1.02, -0.266], 0.019, COL.slate, 0.9, 8),
    tubePart([0.18, 1.02, -0.345], [0.28, 1.02, -0.266], 0.019, COL.slate, 0.9, 8),
    {
      geo: new THREE.SphereGeometry(0.018, 6, 6),
      col: COL.orange,
      ao: 0.96,
      pos: [-0.282, 1.02, -0.264],
    },
    {
      geo: new THREE.SphereGeometry(0.018, 6, 6),
      col: COL.orange,
      ao: 0.96,
      pos: [0.282, 1.02, -0.264],
    },
    // Tiny silver bicycle bell on right handlebar
    {
      geo: new THREE.CylinderGeometry(0.017, 0.017, 0.016, 8),
      col: COL.slate,
      ao: 0.88,
      pos: [0.125, 1.02, -0.375],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.SphereGeometry(0.022, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
      col: COL.silver,
      ao: 0.99,
      pos: [0.125, 1.036, -0.375],
    },
    {
      geo: new THREE.BoxGeometry(0.016, 0.008, 0.018),
      col: COL.orange,
      ao: 0.96,
      pos: [0.105, 1.044, -0.365],
    },
  ];

  // --- Front wire-style commuter basket (tapered open frame, dark slate wire + silver support stays) ---
  const bTopY = 0.95;
  const bBotY = 0.77;
  const bTopHalfW = 0.145;
  const bBotHalfW = 0.115;
  const bBackZ = -0.425;
  const bTopFrontZ = -0.635;
  const bBotFrontZ = -0.6;
  const wireR = 0.0065;
  const rimR = 0.009;

  // Top & bottom perimeter rims
  parts.push(
    tubePart([-bTopHalfW, bTopY, bBackZ], [bTopHalfW, bTopY, bBackZ], rimR, COL.slate, 0.92, 6),
    tubePart([-bTopHalfW, bTopY, bTopFrontZ], [bTopHalfW, bTopY, bTopFrontZ], rimR, COL.slate, 0.92, 6),
    tubePart([-bTopHalfW, bTopY, bBackZ], [-bTopHalfW, bTopY, bTopFrontZ], rimR, COL.slate, 0.92, 6),
    tubePart([bTopHalfW, bTopY, bBackZ], [bTopHalfW, bTopY, bTopFrontZ], rimR, COL.slate, 0.92, 6),
    tubePart([-bBotHalfW, bBotY, bBackZ], [bBotHalfW, bBotY, bBackZ], rimR, COL.slate, 0.88, 6),
    tubePart([-bBotHalfW, bBotY, bBotFrontZ], [bBotHalfW, bBotY, bBotFrontZ], rimR, COL.slate, 0.88, 6),
    tubePart([-bBotHalfW, bBotY, bBackZ], [-bBotHalfW, bBotY, bBotFrontZ], rimR, COL.slate, 0.88, 6),
    tubePart([bBotHalfW, bBotY, bBackZ], [bBotHalfW, bBotY, bBotFrontZ], rimR, COL.slate, 0.88, 6),
  );

  // Mid horizontal wire band
  const bMidY = (bTopY + bBotY) * 0.5;
  const bMidW = (bTopHalfW + bBotHalfW) * 0.5;
  const bMidFrontZ = (bTopFrontZ + bBotFrontZ) * 0.5;
  parts.push(
    tubePart([-bMidW, bMidY, bMidFrontZ], [bMidW, bMidY, bMidFrontZ], wireR, COL.slateLight, 0.9, 5),
    tubePart([-bMidW, bMidY, bBackZ], [-bMidW, bMidY, bMidFrontZ], wireR, COL.slateLight, 0.9, 5),
    tubePart([bMidW, bMidY, bBackZ], [bMidW, bMidY, bMidFrontZ], wireR, COL.slateLight, 0.9, 5),
  );

  // Corner posts + front/side wire ribs
  for (const sx of [-1, 1]) {
    parts.push(
      tubePart([sx * bBotHalfW, bBotY, bBackZ], [sx * bTopHalfW, bTopY, bBackZ], wireR, COL.slate, 0.9, 5),
      tubePart([sx * bBotHalfW, bBotY, bBotFrontZ], [sx * bTopHalfW, bTopY, bTopFrontZ], wireR, COL.slate, 0.9, 5),
      tubePart(
        [sx * bBotHalfW, bBotY, (bBackZ + bBotFrontZ) * 0.5],
        [sx * bTopHalfW, bTopY, (bBackZ + bTopFrontZ) * 0.5],
        wireR,
        COL.slateLight,
        0.9,
        5,
      ),
    );
  }
  for (const fx of [-0.055, 0, 0.055]) {
    parts.push(
      tubePart([fx, bBotY, bBotFrontZ], [fx * 1.15, bTopY, bTopFrontZ], wireR, COL.slateLight, 0.9, 5),
      tubePart([fx, bBotY, bBackZ], [fx, bBotY, bBotFrontZ], wireR, COL.slate, 0.85, 5),
    );
  }
  // Silver basket mounting stays to stem & fork crown
  parts.push(
    tubePart([-0.06, bBotY, bBackZ], [-0.032, 0.65, -0.405], 0.008, COL.silver, 0.93, 6),
    tubePart([0.06, bBotY, bBackZ], [0.032, 0.65, -0.405], 0.008, COL.silver, 0.93, 6),
    tubePart([0, bTopY - 0.02, bBackZ], [0, 0.93, -0.365], 0.009, COL.silver, 0.94, 6),
  );

  // Warm front commuter lamp mounted beneath front basket lip
  parts.push(
    {
      geo: new THREE.CylinderGeometry(0.027, 0.022, 0.056, 10),
      col: COL.slate,
      ao: 0.9,
      pos: [0, 0.735, -0.59],
      rot: [Math.PI / 2, 0, 0],
    },
    {
      geo: new THREE.TorusGeometry(0.027, 0.005, 6, 10),
      col: COL.silver,
      ao: 0.96,
      pos: [0, 0.735, -0.618],
    },
    {
      geo: new THREE.CylinderGeometry(0.023, 0.023, 0.008, 10),
      col: COL.lampGlow,
      ao: 1.0,
      pos: [0, 0.735, -0.62],
      rot: [Math.PI / 2, 0, 0],
    },
  );

  return parts;
}

function buildCrankParts(): { arms: PartSpec[]; leftPedal: PartSpec[]; rightPedal: PartSpec[] } {
  const cy = BIKE_CRANK_POS.y;
  const cz = BIKE_CRANK_POS.z;
  const r = BIKE_CRANK_RADIUS;

  const arms: PartSpec[] = [
    // Chainring on right (+X) side
    {
      geo: new THREE.CylinderGeometry(0.084, 0.084, 0.012, 12),
      col: COL.silver,
      ao: 0.95,
      pos: [0.044, cy, cz],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.CylinderGeometry(0.042, 0.042, 0.016, 8),
      col: COL.slate,
      ao: 0.88,
      pos: [0.046, cy, cz],
      rot: [0, 0, Math.PI / 2],
    },
    // Left crank arm (starts pointing UP at crankAngle = 0)
    {
      geo: new THREE.BoxGeometry(0.016, r + 0.02, 0.026),
      col: COL.silver,
      ao: 0.94,
      pos: [-0.054, cy + r * 0.5, cz],
    },
    // Right crank arm (180 deg opposed, starts pointing DOWN at crankAngle = 0)
    {
      geo: new THREE.BoxGeometry(0.016, r + 0.02, 0.026),
      col: COL.silver,
      ao: 0.94,
      pos: [0.054, cy - r * 0.5, cz],
    },
  ];

  // Pedals stay horizontal while orbiting (authored at crankAngle = 0: left top, right bottom)
  const leftPedal: PartSpec[] = [
    {
      geo: new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6),
      col: COL.silverDark,
      ao: 0.9,
      pos: [-0.082, cy + r, cz],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.BoxGeometry(0.076, 0.02, 0.086),
      col: COL.slate,
      ao: 0.88,
      pos: [-BIKE_PEDAL_X, cy + r, cz],
    },
  ];

  const rightPedal: PartSpec[] = [
    {
      geo: new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6),
      col: COL.silverDark,
      ao: 0.9,
      pos: [0.082, cy - r, cz],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.BoxGeometry(0.076, 0.02, 0.086),
      col: COL.slate,
      ao: 0.88,
      pos: [BIKE_PEDAL_X, cy - r, cz],
    },
  ];

  return { arms, leftPedal, rightPedal };
}

function captureSpinSlice(geo: THREE.BufferGeometry, range: { start: number; count: number }, cy: number, cz: number): SpinSlice {
  const posArr = geo.getAttribute('position').array as Float32Array;
  const nrmArr = geo.getAttribute('normal').array as Float32Array;
  const s3 = range.start * 3;
  const e3 = (range.start + range.count) * 3;
  return {
    start: range.start,
    count: range.count,
    cy,
    cz,
    restPos: posArr.slice(s3, e3),
    restNrm: nrmArr.slice(s3, e3),
  };
}

function captureOrbitSlice(geo: THREE.BufferGeometry, range: { start: number; count: number }, sign: 1 | -1): OrbitSlice {
  const posArr = geo.getAttribute('position').array as Float32Array;
  const s3 = range.start * 3;
  const e3 = (range.start + range.count) * 3;
  return {
    start: range.start,
    count: range.count,
    sign,
    restPos: posArr.slice(s3, e3),
  };
}

function applySpinSlice(geo: THREE.BufferGeometry, slice: SpinSlice, forwardAngle: number) {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrmAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const nrm = nrmAttr.array as Float32Array;
  const rp = slice.restPos;
  const rn = slice.restNrm;
  const c = Math.cos(forwardAngle);
  const s = -Math.sin(forwardAngle); // negative X rotation moves top of wheel toward -Z (forward)
  const cy = slice.cy;
  const cz = slice.cz;
  const base = slice.start * 3;
  const len = slice.count * 3;

  for (let i = 0; i < len; i += 3) {
    const dy = rp[i + 1] - cy;
    const dz = rp[i + 2] - cz;
    const k = base + i;
    pos[k] = rp[i];
    pos[k + 1] = cy + dy * c - dz * s;
    pos[k + 2] = cz + dy * s + dz * c;

    const ny = rn[i + 1];
    const nz = rn[i + 2];
    nrm[k] = rn[i];
    nrm[k + 1] = ny * c - nz * s;
    nrm[k + 2] = ny * s + nz * c;
  }
}

function applyOrbitSlice(geo: THREE.BufferGeometry, slice: OrbitSlice, crankAngle: number) {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const rp = slice.restPos;
  const dy = slice.sign * BIKE_CRANK_RADIUS * (Math.cos(crankAngle) - 1);
  const dz = -slice.sign * BIKE_CRANK_RADIUS * Math.sin(crankAngle);
  const base = slice.start * 3;
  const len = slice.count * 3;

  for (let i = 0; i < len; i += 3) {
    const k = base + i;
    pos[k] = rp[i];
    pos[k + 1] = rp[i + 1] + dy;
    pos[k + 2] = rp[i + 2] + dz;
  }
}

const makeMesh = (geo: THREE.BufferGeometry) => {
  const m = new THREE.Mesh(geo, M.character);
  m.frustumCulled = false;
  return m;
};

/**
 * Low-poly NUS campus commuter bicycle (grounded at y = 0, facing -Z, ~1.72 m long).
 * Uses exactly 3 draw calls via M.character vertex-colored geometry:
 *   1. frameMesh (static NUS orange frame, saddle, rear rack & red reflector)
 *   2. frontMesh (steerable fork, handlebars, bell, wire basket, lamp + spinning front wheel)
 *   3. rearDriveMesh (spinning rear wheel + spinning crank arms + level-orbiting pedals)
 */
export class BikeRig {
  readonly group = new THREE.Group();
  private steerPivot = new THREE.Group();
  private steerTurn = new THREE.Group();
  private frontAlign = new THREE.Group();

  private frameMesh: THREE.Mesh;
  private frontMesh: THREE.Mesh;
  private rearDriveMesh: THREE.Mesh;

  private frontWheelSlice: SpinSlice;
  private rearWheelSlice: SpinSlice;
  private crankSlice: SpinSlice;
  private leftPedalSlice: OrbitSlice;
  private rightPedalSlice: OrbitSlice;

  private lastWheelSpin = 0;
  private lastCrankAngle = 0;

  constructor() {
    // 1. Static frame + saddle + rear rack + reflector (Draw call 1)
    const frameBuilt = mergeGroups([buildFrameParts()]);
    this.frameMesh = makeMesh(frameBuilt.geo);
    this.group.add(this.frameMesh);

    // 2. Steerable front assembly + spinning front wheel (Draw call 2)
    // Authoring transform cancels at steer = 0, rotating cleanly around the tilted head-tube axis when steering.
    this.steerPivot.position.copy(HEAD_TOP);
    this.steerPivot.rotation.x = HEAD_TILT;
    this.steerPivot.add(this.steerTurn);
    this.frontAlign.rotation.x = -HEAD_TILT;
    this.steerTurn.add(this.frontAlign);
    this.group.add(this.steerPivot);

    const frontBuilt = mergeGroups([buildFrontSteerParts(), buildWheelParts(BIKE_FRONT_AXLE_Z, false)]);
    (frontBuilt.geo.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    (frontBuilt.geo.getAttribute('normal') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.frontWheelSlice = captureSpinSlice(frontBuilt.geo, frontBuilt.ranges[1], BIKE_WHEEL_RADIUS, BIKE_FRONT_AXLE_Z);
    this.frontMesh = makeMesh(frontBuilt.geo);
    this.frontMesh.position.set(-HEAD_TOP.x, -HEAD_TOP.y, -HEAD_TOP.z);
    this.frontAlign.add(this.frontMesh);

    // 3. Rear wheel + crank arms + horizontal orbiting pedals (Draw call 3)
    const crank = buildCrankParts();
    const rearBuilt = mergeGroups([
      buildWheelParts(BIKE_REAR_AXLE_Z, true),
      crank.arms,
      crank.leftPedal,
      crank.rightPedal,
    ]);
    (rearBuilt.geo.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    (rearBuilt.geo.getAttribute('normal') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.rearWheelSlice = captureSpinSlice(rearBuilt.geo, rearBuilt.ranges[0], BIKE_WHEEL_RADIUS, BIKE_REAR_AXLE_Z);
    this.crankSlice = captureSpinSlice(rearBuilt.geo, rearBuilt.ranges[1], BIKE_CRANK_POS.y, BIKE_CRANK_POS.z);
    this.leftPedalSlice = captureOrbitSlice(rearBuilt.geo, rearBuilt.ranges[2], 1);
    this.rightPedalSlice = captureOrbitSlice(rearBuilt.geo, rearBuilt.ranges[3], -1);
    this.rearDriveMesh = makeMesh(rearBuilt.geo);
    this.group.add(this.rearDriveMesh);
  }

  /**
   * Update steering, wheel rotation, and crank/pedal rotation.
   * @param steerAngle Steering angle in radians (positive = right, negative = left).
   * @param wheelSpin Cumulative forward wheel rotation in radians (travelDistance / BIKE_WHEEL_RADIUS).
   * @param crankAngle Optional crank angle in radians (defaults to wheelSpin * BIKE_CRANK_RATIO).
   */
  update(steerAngle: number, wheelSpin: number, crankAngle = wheelSpin * BIKE_CRANK_RATIO): void {
    const clampedSteer = THREE.MathUtils.clamp(steerAngle, -MAX_STEER, MAX_STEER);
    this.steerTurn.rotation.y = -clampedSteer;

    const wheelChanged = Math.abs(wheelSpin - this.lastWheelSpin) > 1e-4;
    const crankChanged = Math.abs(crankAngle - this.lastCrankAngle) > 1e-4;

    if (wheelChanged) {
      this.lastWheelSpin = wheelSpin;
      const fGeo = this.frontMesh.geometry;
      applySpinSlice(fGeo, this.frontWheelSlice, wheelSpin);
      (fGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (fGeo.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (wheelChanged || crankChanged) {
      this.lastCrankAngle = crankAngle;
      const rGeo = this.rearDriveMesh.geometry;
      if (wheelChanged) {
        applySpinSlice(rGeo, this.rearWheelSlice, wheelSpin);
      }
      if (crankChanged) {
        applySpinSlice(rGeo, this.crankSlice, crankAngle);
        applyOrbitSlice(rGeo, this.leftPedalSlice, crankAngle);
        applyOrbitSlice(rGeo, this.rightPedalSlice, crankAngle);
      }
      (rGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (rGeo.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** Compute bike-local positions of the left and right handlebar grips at the given steering angle. */
  getGripLocalPositions(steerAngle: number, leftOut: THREE.Vector3, rightOut: THREE.Vector3): void {
    const s = THREE.MathUtils.clamp(steerAngle, -MAX_STEER, MAX_STEER);
    transformAroundHeadAxis(BIKE_GRIP_L.x, BIKE_GRIP_L.y, BIKE_GRIP_L.z, s, leftOut);
    transformAroundHeadAxis(BIKE_GRIP_R.x, BIKE_GRIP_R.y, BIKE_GRIP_R.z, s, rightOut);
  }

  /** Compute bike-local top-surface positions of the left and right pedals at the given crank angle. */
  getPedalLocalPositions(crankAngle: number, leftOut: THREE.Vector3, rightOut: THREE.Vector3): void {
    const cy = BIKE_CRANK_POS.y;
    const cz = BIKE_CRANK_POS.z;
    const dy = BIKE_CRANK_RADIUS * Math.cos(crankAngle);
    const dz = -BIKE_CRANK_RADIUS * Math.sin(crankAngle);
    leftOut.set(-BIKE_PEDAL_X, cy + dy + 0.012, cz + dz);
    rightOut.set(BIKE_PEDAL_X, cy - dy + 0.012, cz - dz);
  }

  /** Free owned GPU geometries (leaves shared M.character material intact). */
  dispose(): void {
    this.frameMesh.geometry.dispose();
    this.frontMesh.geometry.dispose();
    this.rearDriveMesh.geometry.dispose();
  }
}

function transformAroundHeadAxis(x: number, y: number, z: number, steerRight: number, out: THREE.Vector3): void {
  const cosT = Math.cos(HEAD_TILT);
  const sinT = Math.sin(HEAD_TILT);
  // Shift to head-tube pivot
  const py = y - HEAD_TOP.y;
  const pz = z - HEAD_TOP.z;
  // Rx(-HEAD_TILT)
  const ay = py * cosT + pz * sinT;
  const az = -py * sinT + pz * cosT;
  // Ry(-steerRight)
  const cosS = Math.cos(-steerRight);
  const sinS = Math.sin(-steerRight);
  const bx = x * cosS + az * sinS;
  const bz = -x * sinS + az * cosS;
  // Rx(+HEAD_TILT) + shift back
  out.set(bx, HEAD_TOP.y + ay * cosT - bz * sinT, HEAD_TOP.z + ay * sinT + bz * cosT);
}

// ============================================================================
// Web Audio API Bicycle Bell ("ring-ring!")
// ============================================================================

let bellAudioCtx: AudioContext | null = null;
let lastBellMs = 0;

function triggerBellDoubleRing(ctx: AudioContext): void {
  const now = ctx.currentTime + 0.004;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.24, now);
  master.connect(ctx.destination);

  // Two crisp metallic dome strikes ("ring-ring!")
  const strikes = [
    { offset: 0, ringScale: 0.72 },
    { offset: 0.115, ringScale: 1.0 },
  ];

  // High-Q bell dome partials (~2200 Hz + subtle beating twin + 3350 Hz + 4800 Hz + striker clink)
  const partials = [
    { freq: 2200, gain: 0.55, dur: 0.62 },
    { freq: 2215, gain: 0.2, dur: 0.52 },
    { freq: 3350, gain: 0.34, dur: 0.36 },
    { freq: 4800, gain: 0.18, dur: 0.2 },
    { freq: 6450, gain: 0.12, dur: 0.022 },
  ];

  for (const strike of strikes) {
    const t0 = now + strike.offset;
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, t0);

      const dur = p.dur * strike.ringScale;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(p.gain, t0 + 0.0025);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(env);
      env.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.025);
    }
  }
}

/**
 * Play a crisp, cheerful Web Audio metallic double "ring-ring!" bicycle bell.
 * Zero external audio assets; gracefully no-ops if Web Audio is unavailable or blocked.
 */
export function playBikeBell(): void {
  if (typeof window === 'undefined') return;
  const nowMs = performance.now();
  if (nowMs - lastBellMs < 140) return;
  lastBellMs = nowMs;

  try {
    if (!bellAudioCtx) {
      const AudioCtx =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      bellAudioCtx = new AudioCtx();
    }

    const ctx = bellAudioCtx;
    if (ctx.state === 'running') {
      triggerBellDoubleRing(ctx);
      return;
    }

    if (ctx.state === 'suspended') {
      const startedAt = performance.now();
      void ctx
        .resume()
        .then(() => {
          // Only ring if resume succeeded immediately within the user gesture; avoid delayed ghost rings.
          if (ctx.state === 'running' && performance.now() - startedAt < 180) {
            triggerBellDoubleRing(ctx);
          }
        })
        .catch(() => {});
    }
  } catch {
    // Gracefully no-op when audio is restricted.
  }
}
