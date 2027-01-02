import * as THREE from 'three';
import { BIKE_CRANK_RATIO, BIKE_WHEEL_RADIUS, BikeRig } from './bike.ts';
import * as M from '../map/engine/materials.ts';

type RGB = [number, number, number];

interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export type AvatarForm = 'student' | 'cat' | 'chicken';
export type WeaponKind = 'none' | 'smg' | 'rpg';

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
  /** True while chicken form is flap-gliding mid-air. */
  gliding?: boolean;
  /** True while swimming in a campus pool. */
  swimming?: boolean;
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

interface CatGeometries {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  legFront: THREE.BufferGeometry;
  legBack: THREE.BufferGeometry;
  tailBase: THREE.BufferGeometry;
  tailTip: THREE.BufferGeometry;
}

interface CatRigParts {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legFL: THREE.Group;
  legFR: THREE.Group;
  legBL: THREE.Group;
  legBR: THREE.Group;
  tailBase: THREE.Group;
  tailTip: THREE.Group;
  weaponMount: THREE.Group;
  geos: CatGeometries;
}

interface ChickenGeometries {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  wingL: THREE.BufferGeometry;
  wingR: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
}

interface ChickenRigParts {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  weaponMount: THREE.Group;
  geos: ChickenGeometries;
}

interface WeaponVisuals {
  smgMesh: THREE.Mesh;
  rpgMesh: THREE.Mesh;
  harnessMesh: THREE.Mesh;
  muzzleFlashMesh: THREE.Mesh;
  muzzleFlashMat: THREE.MeshBasicMaterial;
  geos: THREE.BufferGeometry[];
}

function buildCatRig(): CatRigParts {
  const ginger = hex(0xe07b2e);
  const gingerShade = hex(0xc5621e);
  const stripe = hex(0x9a4310);
  const cream = hex(0xfbf1de);
  const pink = hex(0xf48ca2);
  const collar = hex(0x1f3557);
  const bell = hex(0xf5c028);
  const eye = hex(0x161419);
  const glint = hex(0xffffff);

  // Neutral body center at y = 0.255; front legs pivot at y = -0.045 (world 0.21), back legs at -0.035 (world 0.22).
  const body = mergeParts([
    // Plump torso capsule along Z
    { geo: new THREE.CapsuleGeometry(0.114, 0.25, 6, 12), col: ginger, ao: 0.95, pos: [0, 0.015, 0], rot: [Math.PI / 2, 0, 0], scale: [1.05, 1.0, 0.94] },
    // Rounded hindquarters
    { geo: new THREE.SphereGeometry(0.118, 10, 8), col: ginger, ao: 0.93, pos: [0, 0.008, 0.13], scale: [1.06, 0.95, 0.94] },
    // Cream belly & chest bib
    { geo: new THREE.SphereGeometry(0.092, 10, 8), col: cream, ao: 0.94, pos: [0, -0.056, -0.01], scale: [0.9, 0.58, 1.85] },
    { geo: new THREE.SphereGeometry(0.096, 10, 8), col: cream, ao: 0.96, pos: [0, 0.01, -0.18], scale: [0.94, 0.92, 0.72] },
    // Neck bridge
    { geo: new THREE.CylinderGeometry(0.068, 0.086, 0.095, 10), col: gingerShade, ao: 0.9, pos: [0, 0.092, -0.19], rot: [-0.36, 0, 0] },
    // Tabby dorsal stripes
    { geo: new THREE.SphereGeometry(0.106, 8, 6), col: stripe, ao: 0.93, pos: [0, 0.058, -0.085], scale: [1.06, 0.65, 0.28] },
    { geo: new THREE.SphereGeometry(0.11, 8, 6), col: stripe, ao: 0.93, pos: [0, 0.062, 0.01], scale: [1.08, 0.65, 0.28] },
    { geo: new THREE.SphereGeometry(0.104, 8, 6), col: stripe, ao: 0.92, pos: [0, 0.054, 0.105], scale: [1.06, 0.64, 0.28] },
    // NUS navy collar & golden bell
    { geo: new THREE.TorusGeometry(0.075, 0.014, 7, 16), col: collar, ao: 0.96, pos: [0, 0.098, -0.205], rot: [Math.PI / 2 + 0.36, 0, 0] },
    { geo: new THREE.SphereGeometry(0.021, 8, 6), col: bell, ao: 1.0, pos: [0, 0.052, -0.278] },
  ]);

  const head = mergeParts([
    // Rounded ginger cranium (facing -Z)
    { geo: new THREE.SphereGeometry(0.11, 12, 10), col: ginger, ao: 0.96, pos: [0, 0.032, -0.012], scale: [1.08, 0.94, 0.98] },
    // Forehead tabby stripes
    { geo: new THREE.BoxGeometry(0.016, 0.024, 0.055), col: stripe, ao: 0.94, pos: [0, 0.118, -0.058], rot: [0.28, 0, 0] },
    { geo: new THREE.BoxGeometry(0.013, 0.02, 0.048), col: stripe, ao: 0.94, pos: [-0.028, 0.114, -0.052], rot: [0.28, 0, 0.18] },
    { geo: new THREE.BoxGeometry(0.013, 0.02, 0.048), col: stripe, ao: 0.94, pos: [0.028, 0.114, -0.052], rot: [0.28, 0, -0.18] },
    // Cream muzzle cheeks & chin
    { geo: new THREE.SphereGeometry(0.035, 8, 6), col: cream, ao: 0.96, pos: [-0.03, -0.008, -0.098], scale: [1.14, 0.85, 0.85] },
    { geo: new THREE.SphereGeometry(0.035, 8, 6), col: cream, ao: 0.96, pos: [0.03, -0.008, -0.098], scale: [1.14, 0.85, 0.85] },
    { geo: new THREE.SphereGeometry(0.026, 8, 6), col: cream, ao: 0.92, pos: [0, -0.03, -0.088] },
    // Cute pink nose
    { geo: new THREE.SphereGeometry(0.016, 7, 6), col: pink, ao: 0.98, pos: [0, 0.008, -0.122], scale: [1.18, 0.78, 0.7] },
    // Expressive dark eyes + white catchlights
    { geo: new THREE.SphereGeometry(0.02, 8, 6), col: eye, ao: 0.92, pos: [-0.05, 0.044, -0.1], scale: [0.95, 1.15, 0.56] },
    { geo: new THREE.SphereGeometry(0.02, 8, 6), col: eye, ao: 0.92, pos: [0.05, 0.044, -0.1], scale: [0.95, 1.15, 0.56] },
    { geo: new THREE.SphereGeometry(0.0068, 6, 4), col: glint, ao: 1.0, pos: [-0.044, 0.052, -0.111] },
    { geo: new THREE.SphereGeometry(0.0068, 6, 4), col: glint, ao: 1.0, pos: [0.056, 0.052, -0.111] },
    // Pointy ears + pink inner triangles
    { geo: new THREE.ConeGeometry(0.044, 0.105, 5), col: ginger, ao: 0.95, pos: [-0.072, 0.132, 0.006], rot: [0.06, 0, 0.24] },
    { geo: new THREE.ConeGeometry(0.044, 0.105, 5), col: ginger, ao: 0.95, pos: [0.072, 0.132, 0.006], rot: [0.06, 0, -0.24] },
    { geo: new THREE.ConeGeometry(0.026, 0.068, 4), col: pink, ao: 0.96, pos: [-0.07, 0.128, -0.012], rot: [0.12, 0, 0.24] },
    { geo: new THREE.ConeGeometry(0.026, 0.068, 4), col: pink, ao: 0.96, pos: [0.07, 0.128, -0.012], rot: [0.12, 0, -0.24] },
    // Cheek whiskers
    { geo: new THREE.BoxGeometry(0.058, 0.005, 0.005), col: cream, ao: 0.95, pos: [-0.078, -0.004, -0.095], rot: [0, 0.15, 0.08] },
    { geo: new THREE.BoxGeometry(0.054, 0.005, 0.005), col: cream, ao: 0.95, pos: [-0.076, -0.016, -0.092], rot: [0, 0.15, -0.1] },
    { geo: new THREE.BoxGeometry(0.058, 0.005, 0.005), col: cream, ao: 0.95, pos: [0.078, -0.004, -0.095], rot: [0, -0.15, -0.08] },
    { geo: new THREE.BoxGeometry(0.054, 0.005, 0.005), col: cream, ao: 0.95, pos: [0.076, -0.016, -0.092], rot: [0, -0.15, 0.1] },
  ]);

  // Front leg: pivot at y = 0.21, bottom of paw at y = -0.21 -> world y = 0.00 exact.
  const legFront = mergeParts([
    { geo: new THREE.SphereGeometry(0.038, 8, 6), col: ginger, ao: 0.92, pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.037, 0.028, 0.18, 8), col: ginger, ao: 0.91, pos: [0, -0.095, 0] },
    { geo: new THREE.SphereGeometry(0.034, 8, 6), col: cream, ao: 0.9, pos: [0, -0.191, -0.018], scale: [1.0, 0.56, 1.32] },
  ]);

  // Back leg: pivot at y = 0.22, bottom of paw at y = -0.22 -> world y = 0.00 exact.
  const legBack = mergeParts([
    { geo: new THREE.SphereGeometry(0.062, 8, 6), col: gingerShade, ao: 0.9, pos: [0, -0.022, 0.012], scale: [0.76, 1.04, 1.16] },
    { geo: new THREE.CylinderGeometry(0.036, 0.028, 0.155, 8), col: ginger, ao: 0.9, pos: [0, -0.125, 0.008], rot: [0.08, 0, 0] },
    { geo: new THREE.SphereGeometry(0.036, 8, 6), col: cream, ao: 0.89, pos: [0, -0.201, -0.018], scale: [1.0, 0.53, 1.36] },
  ]);

  // Articulated 2-segment curved ginger tail with cream tip
  const tailBase = mergeParts([
    { geo: new THREE.CapsuleGeometry(0.027, 0.15, 5, 8), col: ginger, ao: 0.94, pos: [0, 0.065, 0.06], rot: [0.72, 0, 0] },
    { geo: new THREE.SphereGeometry(0.029, 7, 6), col: stripe, ao: 0.92, pos: [0, 0.072, 0.068], scale: [1.05, 0.85, 0.85] },
  ]);

  const tailTip = mergeParts([
    { geo: new THREE.CapsuleGeometry(0.024, 0.135, 5, 8), col: ginger, ao: 0.95, pos: [0, 0.07, 0.025], rot: [0.22, 0, 0] },
    { geo: new THREE.SphereGeometry(0.029, 8, 6), col: cream, ao: 0.98, pos: [0, 0.15, 0.038], scale: [0.95, 1.15, 0.95] },
  ]);

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.255, 0);
  bodyGroup.add(makeMeshFromGeo(body));
  root.add(bodyGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.145, -0.23);
  headGroup.add(makeMeshFromGeo(head));
  bodyGroup.add(headGroup);

  const legFL = new THREE.Group();
  legFL.position.set(-0.076, -0.045, -0.155);
  legFL.add(makeMeshFromGeo(legFront));
  bodyGroup.add(legFL);

  const legFR = new THREE.Group();
  legFR.position.set(0.076, -0.045, -0.155);
  legFR.add(makeMeshFromGeo(legFront));
  bodyGroup.add(legFR);

  const legBL = new THREE.Group();
  legBL.position.set(-0.086, -0.035, 0.152);
  legBL.add(makeMeshFromGeo(legBack));
  bodyGroup.add(legBL);

  const legBR = new THREE.Group();
  legBR.position.set(0.086, -0.035, 0.152);
  legBR.add(makeMeshFromGeo(legBack));
  bodyGroup.add(legBR);

  const tailBaseGroup = new THREE.Group();
  tailBaseGroup.position.set(0, 0.055, 0.225);
  tailBaseGroup.add(makeMeshFromGeo(tailBase));
  bodyGroup.add(tailBaseGroup);

  const tailTipGroup = new THREE.Group();
  tailTipGroup.position.set(0, 0.125, 0.115);
  tailTipGroup.add(makeMeshFromGeo(tailTip));
  tailBaseGroup.add(tailTipGroup);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, 0.142, 0.01);
  bodyGroup.add(weaponMount);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    legFL,
    legFR,
    legBL,
    legBR,
    tailBase: tailBaseGroup,
    tailTip: tailTipGroup,
    weaponMount,
    geos: { body, head, legFront, legBack, tailBase, tailTip },
  };
}

function buildChickenRig(): ChickenRigParts {
  // NUS Kent Ridge Red Junglefowl Rooster
  const rust = hex(0xbe4a18);
  const rustDark = hex(0x8e330e);
  const gold = hex(0xeaa024);
  const goldLight = hex(0xf5bc42);
  const comb = hex(0xe0241c);
  const beak = hex(0xf2b92c);
  const legCol = hex(0xd98e26);
  const tailDark = hex(0x1b342d);
  const tailTeal = hex(0x1f664f);
  const eye = hex(0x141218);
  const glint = hex(0xffffff);

  // Neutral body center at y = 0.275; legs pivot at y = -0.095 (world 0.18).
  const body = mergeParts([
    // Plump rust-red torso
    { geo: new THREE.SphereGeometry(0.155, 12, 10), col: rust, ao: 0.95, pos: [0, 0.01, 0.01], scale: [0.85, 0.88, 1.24] },
    // Deep chestnut lower breast
    { geo: new THREE.SphereGeometry(0.125, 10, 8), col: rustDark, ao: 0.9, pos: [0, -0.028, -0.055], scale: [0.82, 0.72, 0.92] },
    // Golden neck hackle ruff collar
    { geo: new THREE.CylinderGeometry(0.082, 0.122, 0.115, 10), col: gold, ao: 0.96, pos: [0, 0.082, -0.105], rot: [-0.42, 0, 0] },
    { geo: new THREE.SphereGeometry(0.098, 10, 8), col: goldLight, ao: 0.96, pos: [0, 0.068, -0.112], scale: [0.95, 0.65, 0.9] },
  ]);

  const head = mergeParts([
    // Golden rooster neck
    { geo: new THREE.CylinderGeometry(0.048, 0.075, 0.155, 10), col: gold, ao: 0.95, pos: [0, 0.065, -0.022], rot: [-0.22, 0, 0] },
    // Rounded head
    { geo: new THREE.SphereGeometry(0.068, 10, 8), col: goldLight, ao: 0.96, pos: [0, 0.162, -0.045] },
    // Vibrant red 3-lobe scalloped comb on crown
    { geo: new THREE.SphereGeometry(0.026, 8, 6), col: comb, ao: 0.98, pos: [0, 0.236, -0.072], scale: [0.5, 1.25, 0.95] },
    { geo: new THREE.SphereGeometry(0.03, 8, 6), col: comb, ao: 0.98, pos: [0, 0.244, -0.042], scale: [0.5, 1.35, 0.95] },
    { geo: new THREE.SphereGeometry(0.025, 8, 6), col: comb, ao: 0.98, pos: [0, 0.23, -0.012], scale: [0.5, 1.2, 0.95] },
    // Bright red wattle under beak
    { geo: new THREE.SphereGeometry(0.023, 8, 6), col: comb, ao: 0.96, pos: [0, 0.105, -0.102], scale: [0.76, 1.25, 0.84] },
    // Sharp yellow beak pointing -Z
    { geo: new THREE.ConeGeometry(0.024, 0.074, 6), col: beak, ao: 0.98, pos: [0, 0.154, -0.132], rot: [-Math.PI / 2, 0, 0] },
    // Alert bead eyes + catchlights
    { geo: new THREE.SphereGeometry(0.013, 7, 6), col: eye, ao: 0.92, pos: [-0.058, 0.174, -0.072] },
    { geo: new THREE.SphereGeometry(0.013, 7, 6), col: eye, ao: 0.92, pos: [0.058, 0.174, -0.072] },
    { geo: new THREE.SphereGeometry(0.0045, 5, 4), col: glint, ao: 1.0, pos: [-0.064, 0.179, -0.079] },
    { geo: new THREE.SphereGeometry(0.0045, 5, 4), col: glint, ao: 1.0, pos: [0.064, 0.179, -0.079] },
  ]);

  // Arched fan of iridescent dark-green rooster sickle tail plumes
  const tail = mergeParts([
    { geo: new THREE.BoxGeometry(0.022, 0.28, 0.068), col: tailTeal, ao: 0.95, pos: [0, 0.125, 0.055], rot: [0.52, 0, 0] },
    { geo: new THREE.BoxGeometry(0.02, 0.25, 0.06), col: tailDark, ao: 0.92, pos: [-0.032, 0.112, 0.048], rot: [0.56, 0, 0.18] },
    { geo: new THREE.BoxGeometry(0.02, 0.25, 0.06), col: tailDark, ao: 0.92, pos: [0.032, 0.112, 0.048], rot: [0.56, 0, -0.18] },
    { geo: new THREE.BoxGeometry(0.018, 0.21, 0.054), col: tailTeal, ao: 0.94, pos: [-0.058, 0.092, 0.038], rot: [0.64, 0, 0.34] },
    { geo: new THREE.BoxGeometry(0.018, 0.21, 0.054), col: tailTeal, ao: 0.94, pos: [0.058, 0.092, 0.038], rot: [0.64, 0, -0.34] },
    // Curved sickle top arch
    { geo: new THREE.BoxGeometry(0.02, 0.14, 0.055), col: tailTeal, ao: 0.96, pos: [0, 0.255, 0.145], rot: [1.22, 0, 0] },
  ]);

  const makeWing = (side: -1 | 1) =>
    mergeParts([
      // Upper wing covert (extends outward along side * X)
      { geo: new THREE.BoxGeometry(0.16, 0.032, 0.175), col: rustDark, ao: 0.94, pos: [side * 0.08, 0, 0.01], rot: [0, side * 0.12, 0] },
      // Layered dark emerald-teal primary flight feathers extending further out
      { geo: new THREE.BoxGeometry(0.14, 0.022, 0.135), col: tailDark, ao: 0.92, pos: [side * 0.18, -0.004, 0.025], rot: [0, side * 0.18, 0] },
      { geo: new THREE.BoxGeometry(0.09, 0.018, 0.085), col: tailTeal, ao: 0.95, pos: [side * 0.245, -0.006, 0.045], rot: [0, side * 0.24, 0] },
    ]);
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  // Scrambling orange leg + 3-toed foot touching exact y = -0.18 -> world y = 0.00 exact.
  const leg = mergeParts([
    // Fluffy rust drumstick cuff
    { geo: new THREE.SphereGeometry(0.036, 8, 6), col: rustDark, ao: 0.9, pos: [0, -0.018, 0], scale: [0.9, 1.1, 1.0] },
    // Orange tarsus
    { geo: new THREE.CylinderGeometry(0.013, 0.011, 0.155, 6), col: legCol, ao: 0.92, pos: [0, -0.096, 0] },
    // 3 splayed forward toes + back spur touching exact y = -0.18
    { geo: new THREE.BoxGeometry(0.016, 0.012, 0.072), col: legCol, ao: 0.9, pos: [0, -0.174, -0.028] },
    { geo: new THREE.BoxGeometry(0.014, 0.012, 0.062), col: legCol, ao: 0.9, pos: [-0.022, -0.174, -0.022], rot: [0, 0.42, 0] },
    { geo: new THREE.BoxGeometry(0.014, 0.012, 0.062), col: legCol, ao: 0.9, pos: [0.022, -0.174, -0.022], rot: [0, -0.42, 0] },
    { geo: new THREE.BoxGeometry(0.014, 0.012, 0.032), col: legCol, ao: 0.88, pos: [0, -0.174, 0.018] },
  ]);

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.275, 0);
  bodyGroup.add(makeMeshFromGeo(body));
  root.add(bodyGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.112, -0.132);
  headGroup.add(makeMeshFromGeo(head));
  bodyGroup.add(headGroup);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.06, 0.17);
  tailGroup.add(makeMeshFromGeo(tail));
  bodyGroup.add(tailGroup);

  const wingLGroup = new THREE.Group();
  wingLGroup.position.set(-0.125, 0.038, -0.008);
  wingLGroup.add(makeMeshFromGeo(wingL));
  bodyGroup.add(wingLGroup);

  const wingRGroup = new THREE.Group();
  wingRGroup.position.set(0.125, 0.038, -0.008);
  wingRGroup.add(makeMeshFromGeo(wingR));
  bodyGroup.add(wingRGroup);

  const legL = new THREE.Group();
  legL.position.set(-0.058, -0.095, 0.01);
  legL.add(makeMeshFromGeo(leg));
  bodyGroup.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.058, -0.095, 0.01);
  legR.add(makeMeshFromGeo(leg));
  bodyGroup.add(legR);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, 0.158, 0.015);
  bodyGroup.add(weaponMount);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    tail: tailGroup,
    wingL: wingLGroup,
    wingR: wingRGroup,
    legL,
    legR,
    weaponMount,
    geos: { body, head, tail, wingL, wingR, leg },
  };
}

function buildWeaponVisuals(): WeaponVisuals {
  const gunDark = hex(0x232830);
  const gunMid = hex(0x3a414d);
  const gunLight = hex(0x5a6372);
  const orange = hex(0xef7c00);
  const olive = hex(0x4d5d38);
  const oliveDark = hex(0x374427);
  const wood = hex(0x6e4a2b);
  const warheadOrange = hex(0xf26f18);
  const warheadGold = hex(0xf7a824);

  // Compact tactical SMG (~0.55 m long: +0.11 to -0.44 along Z, aiming -Z)
  const smgGeo = mergeParts([
    // Upper & lower gunmetal receiver
    { geo: new THREE.BoxGeometry(0.068, 0.082, 0.31), col: gunDark, ao: 0.94, pos: [0, 0.04, -0.095] },
    { geo: new THREE.BoxGeometry(0.074, 0.032, 0.25), col: gunMid, ao: 0.95, pos: [0, 0.065, -0.105] },
    // NUS-orange tactical accent rails & side stripes
    { geo: new THREE.BoxGeometry(0.078, 0.016, 0.22), col: orange, ao: 0.98, pos: [0, 0.056, -0.11] },
    { geo: new THREE.BoxGeometry(0.036, 0.012, 0.18), col: orange, ao: 0.98, pos: [0, 0.085, -0.09] },
    // Compact reflex sight hood
    { geo: new THREE.BoxGeometry(0.042, 0.038, 0.062), col: gunDark, ao: 0.92, pos: [0, 0.105, -0.05] },
    // Barrel shroud + suppressor tip extending to z = -0.44
    { geo: new THREE.CylinderGeometry(0.022, 0.025, 0.17, 10), col: gunMid, ao: 0.92, pos: [0, 0.044, -0.33], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.045, 10), col: gunLight, ao: 0.96, pos: [0, 0.044, -0.42], rot: [Math.PI / 2, 0, 0] },
    // Pistol grip
    { geo: new THREE.BoxGeometry(0.044, 0.11, 0.056), col: gunDark, ao: 0.88, pos: [0, -0.04, 0.008], rot: [0.24, 0, 0] },
    // Extended box magazine with NUS-orange baseplate
    { geo: new THREE.BoxGeometry(0.038, 0.145, 0.052), col: gunMid, ao: 0.9, pos: [0, -0.065, -0.145], rot: [-0.14, 0, 0] },
    { geo: new THREE.BoxGeometry(0.044, 0.022, 0.058), col: orange, ao: 0.97, pos: [0, -0.136, -0.155], rot: [-0.14, 0, 0] },
    // Compact buttstock
    { geo: new THREE.BoxGeometry(0.046, 0.072, 0.085), col: gunDark, ao: 0.9, pos: [0, 0.034, 0.085] },
  ]);

  // Iconic olive-drab RPG launcher (~1.05 m long: +0.41 exhaust cone to -0.64 warhead tip)
  const rpgGeo = mergeParts([
    // Main olive-drab launcher tube
    { geo: new THREE.CylinderGeometry(0.042, 0.042, 0.78, 12), col: olive, ao: 0.94, pos: [0, 0.055, -0.04], rot: [Math.PI / 2, 0, 0] },
    // Wooden mid-tube heat shield sleeve
    { geo: new THREE.CylinderGeometry(0.053, 0.053, 0.25, 12), col: wood, ao: 0.92, pos: [0, 0.055, 0.02], rot: [Math.PI / 2, 0, 0] },
    // Dark metal reinforcement rings
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.026, 12), col: gunDark, ao: 0.9, pos: [0, 0.055, -0.11], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.026, 12), col: gunDark, ao: 0.9, pos: [0, 0.055, 0.15], rot: [Math.PI / 2, 0, 0] },
    // Flared rear exhaust venturi cone (reaches z = +0.41)
    { geo: new THREE.CylinderGeometry(0.042, 0.076, 0.125, 12), col: oliveDark, ao: 0.88, pos: [0, 0.055, 0.35], rot: [Math.PI / 2, 0, 0] },
    // Front reinforced muzzle collar
    { geo: new THREE.CylinderGeometry(0.052, 0.048, 0.045, 12), col: gunDark, ao: 0.92, pos: [0, 0.055, -0.42], rot: [Math.PI / 2, 0, 0] },
    // Bulbous warhead poking out the front (-0.45 to -0.64)
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.06, 10), col: oliveDark, ao: 0.9, pos: [0, 0.055, -0.46], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.068, 0.028, 0.075, 12), col: olive, ao: 0.95, pos: [0, 0.055, -0.505], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.07, 0.07, 0.018, 12), col: warheadGold, ao: 0.98, pos: [0, 0.055, -0.542], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.ConeGeometry(0.068, 0.115, 12), col: warheadOrange, ao: 0.99, pos: [0, 0.055, -0.598], rot: [-Math.PI / 2, 0, 0] },
    // Pistol grip, rear grip, and pop-up iron sight
    { geo: new THREE.BoxGeometry(0.04, 0.11, 0.052), col: gunDark, ao: 0.88, pos: [0, -0.028, -0.13], rot: [0.22, 0, 0] },
    { geo: new THREE.BoxGeometry(0.036, 0.09, 0.044), col: gunDark, ao: 0.88, pos: [0, -0.018, 0.04], rot: [0.12, 0, 0] },
    { geo: new THREE.BoxGeometry(0.016, 0.068, 0.022), col: gunMid, ao: 0.94, pos: [0, 0.122, -0.37] },
  ]);

  // Little tactical back-mount harness saddle (shown on cat & chicken)
  const harnessGeo = mergeParts([
    { geo: new THREE.BoxGeometry(0.14, 0.03, 0.17), col: gunDark, ao: 0.9, pos: [0, -0.018, 0] },
    { geo: new THREE.BoxGeometry(0.165, 0.048, 0.044), col: gunMid, ao: 0.92, pos: [0, -0.038, -0.035] },
    { geo: new THREE.BoxGeometry(0.165, 0.048, 0.044), col: gunMid, ao: 0.92, pos: [0, -0.038, 0.035] },
    { geo: new THREE.BoxGeometry(0.176, 0.022, 0.032), col: orange, ao: 0.98, pos: [0, -0.025, 0] },
  ]);

  // Bright starburst muzzle flash mesh (3 crossed spikes elongated along -Z)
  const flashGeo = mergeParts([
    { geo: new THREE.OctahedronGeometry(0.085, 0), col: [1, 0.88, 0.3], ao: 1.0, pos: [0, 0, -0.05], scale: [1.0, 1.0, 2.1] },
    { geo: new THREE.OctahedronGeometry(0.075, 0), col: [1, 0.72, 0.15], ao: 1.0, pos: [0, 0, -0.02], scale: [1.9, 0.42, 0.7] },
    { geo: new THREE.OctahedronGeometry(0.075, 0), col: [1, 0.72, 0.15], ao: 1.0, pos: [0, 0, -0.02], scale: [0.42, 1.9, 0.7] },
  ]);
  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffc836,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const muzzleFlashMesh = new THREE.Mesh(flashGeo, muzzleFlashMat);
  muzzleFlashMesh.frustumCulled = false;
  muzzleFlashMesh.visible = false;

  const smgMesh = makeMeshFromGeo(smgGeo);
  smgMesh.visible = false;
  const rpgMesh = makeMeshFromGeo(rpgGeo);
  rpgMesh.visible = false;
  const harnessMesh = makeMeshFromGeo(harnessGeo);
  harnessMesh.visible = false;

  return {
    smgMesh,
    rpgMesh,
    harnessMesh,
    muzzleFlashMesh,
    muzzleFlashMat,
    geos: [smgGeo, rpgGeo, harnessGeo, flashGeo],
  };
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
  private shadowRadius = 0.42;
  private bike: BikeRig | null = null;
  private catParts: CatRigParts | null = null;
  private chickenParts: ChickenRigParts | null = null;
  private studentWeaponMount = new THREE.Group();
  private weaponRig = new THREE.Group();
  private muzzleAnchor = new THREE.Object3D();
  private weaponVisuals: WeaponVisuals | null = null;
  private weaponBasePos = new THREE.Vector3();
  private _form: AvatarForm = 'student';
  private _weapon: WeaponKind = 'none';
  private aimPitch = 0;
  private recoil = 0;
  private muzzleFlashTimer = 0;
  private flapPhase = 0;

  get form(): AvatarForm {
    return this._form;
  }

  get weapon(): WeaponKind {
    return this._weapon;
  }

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
  private swimBlend = 0;
  private swimPhase = 0;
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
    // Right-hand weapon mount oriented so local -Z aligns forward when right arm is raised +PI/2.
    this.studentWeaponMount.position.set(0, -0.235, -0.02);
    this.studentWeaponMount.rotation.x = -Math.PI / 2;
    this.armRLower.add(this.studentWeaponMount);
    this.armRUpper.add(this.armRLower);
    this.torsoPivot.add(this.armRUpper);

    this.weaponRig.add(this.muzzleAnchor);
    this.weaponRig.visible = false;
    this.studentWeaponMount.add(this.weaponRig);
    this.syncWeaponMount();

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

  private ensureCatRig(): CatRigParts {
    if (!this.catParts) {
      this.catParts = buildCatRig();
      this.catParts.root.visible = false;
      this.rig.add(this.catParts.root);
    }
    return this.catParts;
  }

  private ensureChickenRig(): ChickenRigParts {
    if (!this.chickenParts) {
      this.chickenParts = buildChickenRig();
      this.chickenParts.root.visible = false;
      this.rig.add(this.chickenParts.root);
    }
    return this.chickenParts;
  }

  private ensureWeaponVisuals(): WeaponVisuals {
    if (!this.weaponVisuals) {
      this.weaponVisuals = buildWeaponVisuals();
      this.weaponRig.add(this.weaponVisuals.smgMesh, this.weaponVisuals.rpgMesh, this.weaponVisuals.harnessMesh);
      this.muzzleAnchor.add(this.weaponVisuals.muzzleFlashMesh);
    }
    return this.weaponVisuals;
  }

  private syncWeaponMount() {
    let parent: THREE.Object3D = this.studentWeaponMount;
    if (this._form === 'cat') {
      parent = this.ensureCatRig().weaponMount;
    } else if (this._form === 'chicken') {
      parent = this.ensureChickenRig().weaponMount;
    }
    if (this.weaponRig.parent !== parent) {
      parent.add(this.weaponRig);
    }

    if (this._form === 'student') {
      this.weaponRig.scale.setScalar(1);
      if (this._weapon === 'rpg') {
        this.weaponBasePos.set(0.03, 0.105, 0.14);
      } else {
        this.weaponBasePos.set(0, 0, -0.04);
      }
    } else if (this._form === 'cat') {
      this.weaponRig.scale.setScalar(this._weapon === 'rpg' ? 0.78 : 0.85);
      this.weaponBasePos.set(0, this._weapon === 'rpg' ? 0.055 : 0.045, this._weapon === 'rpg' ? 0.04 : -0.02);
    } else {
      this.weaponRig.scale.setScalar(this._weapon === 'rpg' ? 0.74 : 0.78);
      this.weaponBasePos.set(0, this._weapon === 'rpg' ? 0.05 : 0.04, this._weapon === 'rpg' ? 0.05 : -0.015);
    }
    this.weaponRig.position.copy(this.weaponBasePos);

    if (this._weapon === 'smg') {
      this.muzzleAnchor.position.set(0, 0.044, -0.455);
    } else if (this._weapon === 'rpg') {
      this.muzzleAnchor.position.set(0, 0.055, -0.655);
    } else {
      this.muzzleAnchor.position.set(0, 0.045, -0.35);
    }

    const armed = this._weapon !== 'none';
    this.weaponRig.visible = armed;
    if (this.weaponVisuals) {
      this.weaponVisuals.smgMesh.visible = this._weapon === 'smg';
      this.weaponVisuals.rpgMesh.visible = this._weapon === 'rpg';
      this.weaponVisuals.harnessMesh.visible = armed && this._form !== 'student';
      if (!armed) this.weaponVisuals.muzzleFlashMesh.visible = false;
    }
  }

  /** Switch avatar form between NUS student, ginger campus cat, and Kent Ridge junglefowl rooster. */
  setForm(form: AvatarForm): void {
    this._form = form;
    if (form === 'cat') this.ensureCatRig();
    if (form === 'chicken') this.ensureChickenRig();

    this.bodyRoot.visible = form === 'student';
    if (this.catParts) this.catParts.root.visible = form === 'cat';
    if (this.chickenParts) this.chickenParts.root.visible = form === 'chicken';

    this.shadowRadius = form === 'student' ? 0.42 : form === 'cat' ? 0.34 : 0.26;
    const s = this.shadowRadius * 2;
    this.shadowMesh.scale.set(s, 1, s);
    this.bodyRoot.rotation.set(0, 0, 0);
    this.bodyRoot.position.set(0, HIP_Y, 0);
    this.swimBlend = 0;
    this.swimPhase = 0;
    this.syncWeaponMount();
  }

  /** Equip or unequip a 3D weapon ('none' | 'smg' | 'rpg'). */
  setWeapon(kind: WeaponKind): void {
    this._weapon = kind;
    if (kind !== 'none') this.ensureWeaponVisuals();
    this.recoil = 0;
    this.muzzleFlashTimer = 0;
    this.syncWeaponMount();
  }

  /** Kick equipped weapon backward and flash the muzzle starburst (~70 ms). */
  triggerRecoil(): void {
    this.recoil = 1;
    if (this._weapon === 'none') return;
    const vis = this.ensureWeaponVisuals();
    this.muzzleFlashTimer = 0.072;
    vis.muzzleFlashMesh.visible = true;
    vis.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    const baseScale = this._weapon === 'rpg' ? 1.55 : 0.92;
    vis.muzzleFlashMesh.scale.setScalar(baseScale);
  }

  /** Write world-space muzzle tip position into `out` (safe even when character is hidden in first-person). */
  getMuzzleWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateWorldMatrix(true, true);
    return this.muzzleAnchor.getWorldPosition(out);
  }

  /** Gently tilt held weapon / back harness mount with camera pitch (radians, positive = up). */
  setAimPitch(pitch: number): void {
    this.aimPitch = THREE.MathUtils.clamp(pitch, -1.1, 1.1);
  }

  /** Dispose all owned GPU geometries and per-instance shadow material (leaves shared M.character intact). */
  dispose() {
    this.geos.torso.dispose();
    this.geos.head.dispose();
    this.geos.armUpper.dispose();
    this.geos.armLower.dispose();
    this.geos.legUpper.dispose();
    this.geos.legLower.dispose();
    if (this.catParts) {
      this.catParts.geos.body.dispose();
      this.catParts.geos.head.dispose();
      this.catParts.geos.legFront.dispose();
      this.catParts.geos.legBack.dispose();
      this.catParts.geos.tailBase.dispose();
      this.catParts.geos.tailTip.dispose();
    }
    if (this.chickenParts) {
      this.chickenParts.geos.body.dispose();
      this.chickenParts.geos.head.dispose();
      this.chickenParts.geos.tail.dispose();
      this.chickenParts.geos.wingL.dispose();
      this.chickenParts.geos.wingR.dispose();
      this.chickenParts.geos.leg.dispose();
    }
    if (this.weaponVisuals) {
      for (const g of this.weaponVisuals.geos) g.dispose();
      this.weaponVisuals.muzzleFlashMat.dispose();
    }
    this.shadowMesh.geometry.dispose();
    this.shadowMat.dispose();
    this.bike?.dispose();
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** True while stride, jump, landing crouch, recoil, or turn banking is still easing back to idle. */
  get settling(): boolean {
    return (
      this.moveBlend > 0.01 ||
      this.sprintBlend > 0.01 ||
      this.airBlend > 0.01 ||
      this.swimBlend > 0.01 ||
      this.landSpring > 0.01 ||
      this.recoil > 0.01 ||
      this.muzzleFlashTimer > 0 ||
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
    this.swimBlend = 0;
    this.swimPhase = 0;
    this.landSpring = 0;
    this.turnTilt = 0;
    this.bodyRoot.rotation.set(0, 0, 0);
    this.bodyRoot.position.set(0, HIP_Y, 0);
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

  private stepWeaponEffects(dt: number) {
    if (this.recoil > 0) {
      this.recoil *= Math.exp(-dt * 18);
      if (this.recoil < 0.002) this.recoil = 0;
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.weaponVisuals) {
        const active = this.muzzleFlashTimer > 0 && this._weapon !== 'none';
        this.weaponVisuals.muzzleFlashMesh.visible = active;
        if (active) {
          const baseScale = this._weapon === 'rpg' ? 1.55 : 0.92;
          const pulse = 0.75 + 0.55 * (this.muzzleFlashTimer / 0.072);
          this.weaponVisuals.muzzleFlashMesh.scale.setScalar(baseScale * pulse);
        }
      }
    }
    const kickZ = this.recoil * (this._weapon === 'rpg' ? 0.16 : 0.075);
    const kickPitch = this.recoil * (this._weapon === 'rpg' ? 0.2 : 0.09);
    this.weaponRig.position.set(this.weaponBasePos.x, this.weaponBasePos.y, this.weaponBasePos.z + kickZ);
    this.weaponRig.rotation.set(kickPitch, 0, 0);
  }

  update(dt: number, m: CharacterMotion) {
    this.idleTime += dt;
    this.stepWeaponEffects(dt);
    const speed = Math.hypot(m.vx, m.vz);
    const hasIntent = Math.hypot(m.moveX, m.moveZ) > 0.05;

    if (this._form === 'cat') {
      this.updateCat(dt, m, speed, hasIntent);
      return;
    }
    if (this._form === 'chicken') {
      this.updateChicken(dt, m, speed, hasIntent);
      return;
    }

    this.headPivot.scale.setScalar(1 + this.buzz * (0.75 + 0.12 * Math.sin(this.idleTime * 31)));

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
    const swimming = !!m.swimming;
    let targetTilt = 0;
    if (hasIntent || speed > 0.2) {
      const dx = hasIntent ? m.moveX : m.vx;
      const dz = hasIntent ? m.moveZ : m.vz;
      const targetYaw = Math.atan2(dx, -dz);
      const delta = shortestAngle(this.facing, targetYaw);
      const turnRate = 1 - Math.exp(-dt * (m.grounded || swimming ? 11 : 5));
      this.facing += delta * turnRate;
      targetTilt = THREE.MathUtils.clamp(-delta * 0.14 * Math.min(1, speed / 3.2), -0.14, 0.14);
    }
    this.turnTilt += (targetTilt - this.turnTilt) * (1 - Math.exp(-dt * 10));

    // Landing impact impulse when returning to ground from a jump or drop.
    if (m.grounded && !this.wasGrounded && this.prevVy < -1.5 && !swimming) {
      this.landSpring = Math.min(1, (-this.prevVy - 1.2) / 6.5);
    }
    this.wasGrounded = m.grounded || swimming;
    this.prevVy = m.vy;
    this.landSpring *= Math.exp(-dt * 14);
    if (this.landSpring < 0.002) this.landSpring = 0;

    // Smooth animation blends.
    const wantMove = m.grounded && !swimming ? THREE.MathUtils.clamp(speed / 3.0, 0, 1) : 0;
    const wantSprint = m.grounded && !swimming && m.sprinting ? THREE.MathUtils.clamp((speed - 3.4) / 2.5, 0, 1) : 0;
    const wantAir = m.grounded || swimming ? 0 : 1;
    const wantSwim = swimming ? 1 : 0;
    const blendK = 1 - Math.exp(-dt * 12);
    this.moveBlend += (wantMove - this.moveBlend) * blendK;
    this.sprintBlend += (wantSprint - this.sprintBlend) * blendK;
    this.airBlend += (wantAir - this.airBlend) * (1 - Math.exp(-dt * 14));
    this.swimBlend += (wantSwim - this.swimBlend) * (1 - Math.exp(-dt * 9.5));
    if (this.swimBlend < 0.002 && !swimming) this.swimBlend = 0;

    if (m.grounded && !swimming && speed > 0.15) {
      this.gaitPhase = (this.gaitPhase + dt * (2.65 * speed)) % (Math.PI * 2);
    }
    if (this.swimBlend > 0.002) {
      const swimRate = speed > 0.3 ? 3.2 + speed * 1.15 : 2.5;
      this.swimPhase = (this.swimPhase + dt * swimRate) % (Math.PI * 20);
    }

    const mv = this.moveBlend;
    const sp = this.sprintBlend;
    const air = this.airBlend;
    const sw = this.swimBlend;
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

    // --- Swimming freestyle / treading-water blend ---
    let bodyPitchX = 0;
    let bodyRollZ = 0;
    let headPitchExtra = 0;
    let armLSplay = -armSplay;
    let armRSplay = armSplay;

    if (sw > 0.002) {
      const swimMove = THREE.MathUtils.clamp((speed - 0.15) / 2.1, 0, 1);
      const spPhase = this.swimPhase;
      const kickPhase = spPhase * (1.5 + 0.9 * swimMove);
      const buoyBob = Math.sin(this.idleTime * 2.9) * 0.045;

      // Prone freestyle when swimming forward; upright gentle treading when idle in water
      const targetBodyPitch = THREE.MathUtils.lerp(-0.26, -1.16, swimMove);
      const targetBodyRoll = Math.sin(spPhase) * 0.22 * swimMove;
      const targetHipOffset = THREE.MathUtils.lerp(0.06, 0.34, swimMove) + buoyBob;

      // Freestyle overhead alternating windmill (-spPhase pulls forward->down->back->overhead)
      const strokeL = -spPhase;
      const strokeR = -spPhase + Math.PI;
      const freeArmL = strokeL;
      const freeArmR = strokeR;
      const freeElbowL = 0.25 + 0.55 * Math.max(0, -Math.sin(strokeL));
      const freeElbowR = 0.25 + 0.55 * Math.max(0, -Math.sin(strokeR));

      // Treading water gentle breaststroke sweeps
      const treadArm = 0.72 + Math.sin(spPhase) * 0.24;
      const treadElbow = 0.52 + Math.cos(spPhase) * 0.18;
      const treadSplay = 0.42 + Math.cos(spPhase) * 0.32;

      const swArmL = THREE.MathUtils.lerp(treadArm, freeArmL, swimMove);
      const swArmR = THREE.MathUtils.lerp(treadArm, freeArmR, swimMove);
      const swElbowL = THREE.MathUtils.lerp(treadElbow, freeElbowL, swimMove);
      const swElbowR = THREE.MathUtils.lerp(treadElbow, freeElbowR, swimMove);
      const swSplay = THREE.MathUtils.lerp(treadSplay, 0.22, swimMove);

      // Continuous flutter-kick legs
      const kickAmp = 0.26 + 0.18 * swimMove;
      const swLegL = Math.sin(kickPhase) * kickAmp + 0.14 * (1 - swimMove);
      const swLegR = -Math.sin(kickPhase) * kickAmp + 0.14 * (1 - swimMove);
      const swKneeL = -0.16 - Math.max(0, Math.sin(kickPhase)) * 0.36 - 0.28 * (1 - swimMove);
      const swKneeR = -0.16 - Math.max(0, -Math.sin(kickPhase)) * 0.36 - 0.28 * (1 - swimMove);

      bodyPitchX = targetBodyPitch * sw;
      bodyRollZ = targetBodyRoll * sw;
      hipOffset = THREE.MathUtils.lerp(hipOffset, targetHipOffset, sw);
      torsoLean = THREE.MathUtils.lerp(torsoLean, 0.06 * swimMove, sw);
      torsoTwist = THREE.MathUtils.lerp(torsoTwist, Math.cos(spPhase) * 0.16 * swimMove, sw);
      headPitchExtra = THREE.MathUtils.lerp(0.2, 0.96, swimMove) * sw;

      legL = THREE.MathUtils.lerp(legL, swLegL, sw);
      legR = THREE.MathUtils.lerp(legR, swLegR, sw);
      kneeL = THREE.MathUtils.lerp(kneeL, swKneeL, sw);
      kneeR = THREE.MathUtils.lerp(kneeR, swKneeR, sw);
      armL = THREE.MathUtils.lerp(armL, swArmL, sw);
      armR = THREE.MathUtils.lerp(armR, swArmR, sw);
      elbowL = THREE.MathUtils.lerp(elbowL, swElbowL, sw);
      elbowR = THREE.MathUtils.lerp(elbowR, swElbowR, sw);
      armLSplay = THREE.MathUtils.lerp(armLSplay, -swSplay, sw);
      armRSplay = THREE.MathUtils.lerp(armRSplay, swSplay, sw);
    }

    // Apply transforms to rig.
    this.rig.position.set(m.x, m.y, m.z);
    this.rig.rotation.set(0, -this.facing, this.turnTilt * (1 - sw * 0.6));
    this.bodyRoot.position.y = HIP_Y + hipOffset;
    this.bodyRoot.rotation.set(bodyPitchX, 0, bodyRollZ);

    this.torsoPivot.rotation.set(torsoLean, torsoTwist, 0);
    // Head stays level while torso leans forward, with a subtle alive idle sway.
    this.headPivot.rotation.set(
      -torsoLean * 0.78 + headPitchExtra + breath * 0.015 * (1 - mv) * (1 - sw),
      -torsoTwist * 0.6 + Math.sin(this.idleTime * 0.65) * 0.045 * (1 - mv) * (1 - air) * (1 - sw),
      0,
    );

    this.legLUpper.rotation.set(legL, 0, 0);
    this.legLLower.rotation.set(kneeL, 0, 0);
    this.legRUpper.rotation.set(legR, 0, 0);
    this.legRLower.rotation.set(kneeR, 0, 0);

    this.armLUpper.rotation.set(armL, 0, armLSplay);
    this.armLLower.rotation.set(elbowL, 0, 0);
    this.armRUpper.rotation.set(armR, 0, armRSplay);
    this.armRLower.rotation.set(elbowR, 0, 0);

    if (this.buzz > 0) this.rig.rotation.z += Math.sin(this.idleTime * 57) * 0.07 * this.buzz;
    this.poseEmote(dt);

    // Raise right arm cleanly forward when carrying SMG or RPG.
    if (this._weapon !== 'none') {
      const aim = THREE.MathUtils.clamp(this.aimPitch, -0.85, 0.85);
      const curTorsoX = this.torsoPivot.rotation.x + this.bodyRoot.rotation.x;
      if (this._weapon === 'rpg') {
        this.armRUpper.rotation.set(1.42 + aim * 0.85 - curTorsoX + this.recoil * 0.22, -0.06, 0.05);
        this.armRLower.rotation.set(0.15 + this.recoil * 0.08, 0, 0);
      } else {
        this.armRUpper.rotation.set(1.24 + aim * 0.85 - curTorsoX + this.recoil * 0.14, -0.14, 0.08);
        this.armRLower.rotation.set(0.32 + this.recoil * 0.08, 0, 0);
      }
    }

    // Pin contact shadow to walkable surface beneath character; soften & fade with jump height.
    const above = Math.max(0, m.y - m.groundY);
    this.shadowMesh.position.set(m.x, m.groundY + 0.022, m.z);
    this.shadowMesh.rotation.y = 0;
    const sRadius = this.shadowRadius * 2 + Math.min(0.45, above * 0.14);
    this.shadowMesh.scale.set(sRadius, 1, sRadius);
    this.shadowAlpha.value = 0.42 * Math.exp(-above * 0.55) * (1 - sw * 0.72);
  }

  private updateCat(dt: number, m: CharacterMotion, speed: number, hasIntent: boolean) {
    const cat = this.ensureCatRig();
    if (this.bike) this.bike.group.visible = false;
    this.bikeSteer = 0;
    this.bikeLean = 0;
    this.bikeStopBlend = 0;
    this.bikeSettling = false;

    let targetTilt = 0;
    if (hasIntent || speed > 0.2) {
      const dx = hasIntent ? m.moveX : m.vx;
      const dz = hasIntent ? m.moveZ : m.vz;
      const targetYaw = Math.atan2(dx, -dz);
      const delta = shortestAngle(this.facing, targetYaw);
      const turnRate = 1 - Math.exp(-dt * (m.grounded ? 15 : 6));
      this.facing += delta * turnRate;
      targetTilt = THREE.MathUtils.clamp(-delta * 0.18 * Math.min(1, speed / 3.5), -0.18, 0.18);
    }
    this.turnTilt += (targetTilt - this.turnTilt) * (1 - Math.exp(-dt * 12));

    if (m.grounded && !this.wasGrounded && this.prevVy < -1.5) {
      this.landSpring = Math.min(1, (-this.prevVy - 1.2) / 6.5);
    }
    this.wasGrounded = m.grounded;
    this.prevVy = m.vy;
    this.landSpring *= Math.exp(-dt * 14);
    if (this.landSpring < 0.002) this.landSpring = 0;

    const swimming = !!m.swimming;
    const wantMove = m.grounded && !swimming ? THREE.MathUtils.clamp(speed / 3.4, 0, 1) : 0;
    const wantSprint = m.grounded && !swimming && m.sprinting ? THREE.MathUtils.clamp((speed - 4.0) / 3.0, 0, 1) : 0;
    const wantAir = m.grounded || swimming ? 0 : 1;
    const blendK = 1 - Math.exp(-dt * 13);
    this.moveBlend += (wantMove - this.moveBlend) * blendK;
    this.sprintBlend += (wantSprint - this.sprintBlend) * blendK;
    this.airBlend += (wantAir - this.airBlend) * (1 - Math.exp(-dt * 15));
    this.swimBlend += ((swimming ? 1 : 0) - this.swimBlend) * (1 - Math.exp(-dt * 10));
    if (this.swimBlend < 0.002 && !swimming) this.swimBlend = 0;

    if (m.grounded && !swimming && speed > 0.12) {
      this.gaitPhase = (this.gaitPhase + dt * (3.7 * speed)) % (Math.PI * 2);
    }
    if (this.swimBlend > 0.002) {
      this.swimPhase = (this.swimPhase + dt * (9.5 + speed * 2.4)) % (Math.PI * 20);
    }

    const mv = this.moveBlend;
    const sp = this.sprintBlend;
    const air = this.airBlend;
    const ph = this.gaitPhase;
    const breath = Math.sin(this.idleTime * 2.5);

    // Smooth trot (diagonal) blending into energetic bounding gallop when sprinting.
    const amp = (0.58 + 0.44 * sp) * mv;
    const trotFL = Math.sin(ph) * amp;
    const trotFR = -Math.sin(ph) * amp;
    const trotBL = -Math.sin(ph) * amp;
    const trotBR = Math.sin(ph) * amp;

    const boundFL = Math.sin(ph) * amp;
    const boundFR = Math.sin(ph + 0.55) * amp;
    const boundBL = -Math.sin(ph - 0.15) * amp;
    const boundBR = -Math.sin(ph + 0.4) * amp;

    let legFL = THREE.MathUtils.lerp(trotFL, boundFL, sp);
    let legFR = THREE.MathUtils.lerp(trotFR, boundFR, sp);
    let legBL = THREE.MathUtils.lerp(trotBL, boundBL, sp);
    let legBR = THREE.MathUtils.lerp(trotBR, boundBR, sp);

    let bodyY = 0.255 + Math.abs(Math.sin(ph)) * (0.018 + 0.035 * sp) * mv + breath * 0.005 * (1 - mv) - this.landSpring * 0.075;
    let bodyPitch = Math.sin(ph) * 0.14 * sp * mv - this.landSpring * 0.12;
    let tailBaseX = 0.12 + Math.sin(this.idleTime * 2.2) * 0.08 * (1 - mv) - 0.35 * sp * mv;
    let tailBaseZ = Math.sin(this.idleTime * (2.6 + 3.2 * mv)) * (0.28 + 0.18 * mv);
    let tailTipX = 0.32 + Math.cos(this.idleTime * 2.4) * 0.14;
    let tailTipZ = Math.sin(this.idleTime * (2.6 + 3.2 * mv) - 0.7) * 0.32;

    if (this.landSpring > 0) {
      legFL += this.landSpring * 0.34;
      legFR += this.landSpring * 0.34;
      legBL -= this.landSpring * 0.32;
      legBR -= this.landSpring * 0.32;
    }

    // Crouch-pounce jump stretch!
    if (air > 0.002) {
      const rising = THREE.MathUtils.clamp(m.vy / 5.5, -1, 1);
      const jumpBodyPitch = rising > 0 ? 0.3 * rising : 0.22 * rising;
      const jumpFL = rising > 0 ? 0.85 : 0.45;
      const jumpFR = rising > 0 ? 0.78 : 0.4;
      const jumpBL = rising > 0 ? -0.95 : -0.32;
      const jumpBR = rising > 0 ? -0.88 : -0.28;
      const jumpTailX = rising > 0 ? -0.52 : 0.25;

      bodyPitch = THREE.MathUtils.lerp(bodyPitch, jumpBodyPitch, air);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.275, air);
      legFL = THREE.MathUtils.lerp(legFL, jumpFL, air);
      legFR = THREE.MathUtils.lerp(legFR, jumpFR, air);
      legBL = THREE.MathUtils.lerp(legBL, jumpBL, air);
      legBR = THREE.MathUtils.lerp(legBR, jumpBR, air);
      tailBaseX = THREE.MathUtils.lerp(tailBaseX, jumpTailX, air);
    }

    // Vigorous doggy-paddle when swimming!
    const sw = this.swimBlend;
    if (sw > 0.002) {
      const p = this.swimPhase;
      const paddleAmp = 0.72 + Math.min(0.28, speed * 0.07);
      const bob = Math.sin(this.idleTime * 4.4) * 0.035;
      bodyPitch = THREE.MathUtils.lerp(bodyPitch, 0.16 + Math.sin(p * 0.5) * 0.05, sw);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.275 + bob, sw);
      legFL = THREE.MathUtils.lerp(legFL, 0.32 + Math.sin(p) * paddleAmp, sw);
      legFR = THREE.MathUtils.lerp(legFR, 0.32 - Math.sin(p) * paddleAmp, sw);
      legBL = THREE.MathUtils.lerp(legBL, -0.25 - Math.sin(p + 0.4) * paddleAmp * 0.9, sw);
      legBR = THREE.MathUtils.lerp(legBR, -0.25 + Math.sin(p + 0.4) * paddleAmp * 0.9, sw);
      tailBaseX = THREE.MathUtils.lerp(tailBaseX, 0.48, sw);
      tailBaseZ = THREE.MathUtils.lerp(tailBaseZ, Math.sin(p * 0.8) * 0.42, sw);
    }

    this.rig.position.set(m.x, m.y, m.z);
    this.rig.rotation.set(0, -this.facing, this.turnTilt);
    if (this.buzz > 0) this.rig.rotation.z += Math.sin(this.idleTime * 57) * 0.07 * this.buzz;

    cat.body.position.set(0, bodyY, 0);
    cat.body.rotation.set(bodyPitch, 0, Math.sin(ph) * 0.045 * mv * (1 - sp));
    cat.head.scale.setScalar(1 + this.buzz * (0.55 + 0.1 * Math.sin(this.idleTime * 31)));
    cat.head.rotation.set(
      -bodyPitch * 0.72 + THREE.MathUtils.clamp(this.aimPitch * 0.35, -0.32, 0.32) + breath * 0.02 * (1 - mv),
      Math.sin(this.idleTime * 0.9) * 0.08 * (1 - mv) * (1 - air) - this.turnTilt * 1.1,
      0,
    );

    cat.legFL.rotation.set(legFL, 0, 0);
    cat.legFR.rotation.set(legFR, 0, 0);
    cat.legBL.rotation.set(legBL, 0, 0);
    cat.legBR.rotation.set(legBR, 0, 0);
    cat.tailBase.rotation.set(tailBaseX, 0, tailBaseZ);
    cat.tailTip.rotation.set(tailTipX, 0, tailTipZ);
    cat.weaponMount.rotation.set(THREE.MathUtils.clamp(this.aimPitch * 0.75 - bodyPitch * 0.75, -0.85, 0.85), 0, 0);

    const above = Math.max(0, m.y - m.groundY);
    this.shadowMesh.position.set(m.x, m.groundY + 0.022, m.z);
    this.shadowMesh.rotation.y = 0;
    const sRadius = this.shadowRadius * 2 + Math.min(0.4, above * 0.12);
    this.shadowMesh.scale.set(sRadius, 1, sRadius);
    this.shadowAlpha.value = 0.4 * Math.exp(-above * 0.55);
  }

  private updateChicken(dt: number, m: CharacterMotion, speed: number, hasIntent: boolean) {
    const chk = this.ensureChickenRig();
    if (this.bike) this.bike.group.visible = false;
    this.bikeSteer = 0;
    this.bikeLean = 0;
    this.bikeStopBlend = 0;
    this.bikeSettling = false;

    let targetTilt = 0;
    if (hasIntent || speed > 0.2) {
      const dx = hasIntent ? m.moveX : m.vx;
      const dz = hasIntent ? m.moveZ : m.vz;
      const targetYaw = Math.atan2(dx, -dz);
      const delta = shortestAngle(this.facing, targetYaw);
      const turnRate = 1 - Math.exp(-dt * (m.grounded ? 15 : 6));
      this.facing += delta * turnRate;
      targetTilt = THREE.MathUtils.clamp(-delta * 0.16 * Math.min(1, speed / 3.2), -0.16, 0.16);
    }
    this.turnTilt += (targetTilt - this.turnTilt) * (1 - Math.exp(-dt * 12));

    if (m.grounded && !this.wasGrounded && this.prevVy < -1.5) {
      this.landSpring = Math.min(1, (-this.prevVy - 1.2) / 6.0);
    }
    this.wasGrounded = m.grounded;
    this.prevVy = m.vy;
    this.landSpring *= Math.exp(-dt * 14);
    if (this.landSpring < 0.002) this.landSpring = 0;

    const swimming = !!m.swimming;
    const wantMove = m.grounded && !swimming ? THREE.MathUtils.clamp(speed / 3.0, 0, 1) : 0;
    const wantSprint = m.grounded && !swimming && m.sprinting ? THREE.MathUtils.clamp((speed - 3.6) / 2.6, 0, 1) : 0;
    const wantAir = m.grounded || swimming ? 0 : 1;
    const blendK = 1 - Math.exp(-dt * 13);
    this.moveBlend += (wantMove - this.moveBlend) * blendK;
    this.sprintBlend += (wantSprint - this.sprintBlend) * blendK;
    this.airBlend += (wantAir - this.airBlend) * (1 - Math.exp(-dt * 16));
    this.swimBlend += ((swimming ? 1 : 0) - this.swimBlend) * (1 - Math.exp(-dt * 10));
    if (this.swimBlend < 0.002 && !swimming) this.swimBlend = 0;

    if (m.grounded && !swimming && speed > 0.1) {
      this.gaitPhase = (this.gaitPhase + dt * (4.6 * speed)) % (Math.PI * 2);
    }
    if (!m.grounded && !swimming) {
      this.flapPhase = (this.flapPhase + dt * (m.gliding ? 28.5 : 18.0)) % (Math.PI * 2);
    }
    if (this.swimBlend > 0.002) {
      this.swimPhase = (this.swimPhase + dt * (10.5 + speed * 2.4)) % (Math.PI * 20);
    }

    const mv = this.moveBlend;
    const sp = this.sprintBlend;
    const air = this.airBlend;
    const ph = this.gaitPhase;
    const breath = Math.sin(this.idleTime * 2.8);

    const legAmp = (0.68 + 0.34 * sp) * mv;
    let legL = Math.sin(ph) * legAmp;
    let legR = -Math.sin(ph) * legAmp;

    let bodyY = 0.275 + Math.abs(Math.sin(ph)) * 0.022 * mv + breath * 0.004 * (1 - mv) - this.landSpring * 0.065;
    let bodyPitch = -(0.06 + 0.1 * sp) * mv - this.landSpring * 0.1;
    const bodyRoll = Math.sin(ph) * (0.09 + 0.04 * sp) * mv;

    // Wings stay tucked neatly against flanks while walking/idle (subtle flutter on sprint/landing).
    const groundFlutter = (sp * 0.14 * Math.abs(Math.sin(ph)) + this.landSpring * 0.45);
    let wingLZ = 1.32 - groundFlutter;
    let wingRZ = -1.32 + groundFlutter;
    let wingPitch = 0.05;
    let tailPitch = Math.sin(ph * 2) * 0.08 * mv;

    if (air > 0.002) {
      const gliding = !!m.gliding;
      const flap = Math.sin(this.flapPhase) * (gliding ? 0.92 : 0.65);
      const liftBias = gliding ? -0.14 : 0.08;
      const airWingL = liftBias + flap;
      const airWingR = -liftBias - flap;
      const airWingPitch = 0.22 + Math.cos(this.flapPhase) * (gliding ? 0.28 : 0.16);
      const airBodyPitch = gliding ? 0.24 + Math.sin(this.flapPhase) * 0.06 : THREE.MathUtils.clamp(m.vy / 7, -0.2, 0.26);
      const kick = Math.sin(this.flapPhase * 0.5) * (gliding ? 0.34 : 0.22);

      wingLZ = THREE.MathUtils.lerp(wingLZ, airWingL, air);
      wingRZ = THREE.MathUtils.lerp(wingRZ, airWingR, air);
      wingPitch = THREE.MathUtils.lerp(wingPitch, airWingPitch, air);
      bodyPitch = THREE.MathUtils.lerp(bodyPitch, airBodyPitch, air);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.295 + (gliding ? Math.cos(this.flapPhase) * 0.022 : 0), air);
      legL = THREE.MathUtils.lerp(legL, -0.35 + kick, air);
      legR = THREE.MathUtils.lerp(legR, -0.35 - kick, air);
      tailPitch = THREE.MathUtils.lerp(tailPitch, gliding ? 0.24 + Math.sin(this.flapPhase) * 0.1 : 0.12, air);
    }

    // Playful duck-paddle when swimming!
    const sw = this.swimBlend;
    if (sw > 0.002) {
      const p = this.swimPhase;
      const bob = Math.sin(this.idleTime * 4.6) * 0.036;
      bodyPitch = THREE.MathUtils.lerp(bodyPitch, 0.08 + Math.sin(p * 0.5) * 0.05, sw);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.285 + bob, sw);
      legL = THREE.MathUtils.lerp(legL, -0.2 + Math.sin(p) * 0.85, sw);
      legR = THREE.MathUtils.lerp(legR, -0.2 - Math.sin(p) * 0.85, sw);
      wingLZ = THREE.MathUtils.lerp(wingLZ, 0.85 + Math.sin(p * 0.5) * 0.22, sw);
      wingRZ = THREE.MathUtils.lerp(wingRZ, -0.85 - Math.sin(p * 0.5) * 0.22, sw);
      tailPitch = THREE.MathUtils.lerp(tailPitch, 0.18 + Math.cos(p * 0.5) * 0.08, sw);
    }

    this.rig.position.set(m.x, m.y, m.z);
    this.rig.rotation.set(0, -this.facing, this.turnTilt);
    if (this.buzz > 0) this.rig.rotation.z += Math.sin(this.idleTime * 57) * 0.07 * this.buzz;

    chk.body.position.set(0, bodyY, 0);
    chk.body.rotation.set(bodyPitch, 0, bodyRoll * (1 - air));

    // Signature rhythmic chicken head-bob on walk + alert idle head glances.
    const headBob = Math.sin(ph * 2) * mv * (1 - air);
    chk.head.position.set(0, 0.112 + Math.abs(headBob) * 0.008, -0.132 - headBob * 0.032);
    chk.head.scale.setScalar(1 + this.buzz * (0.55 + 0.1 * Math.sin(this.idleTime * 31)));
    chk.head.rotation.set(
      -bodyPitch * 0.7 + headBob * 0.16 + THREE.MathUtils.clamp(this.aimPitch * 0.3, -0.3, 0.3),
      Math.sin(this.idleTime * 1.4) * 0.12 * (1 - mv) * (1 - air) - this.turnTilt * 1.1,
      0,
    );

    chk.tail.rotation.set(tailPitch, 0, 0);
    chk.wingL.rotation.set(wingPitch, 0, wingLZ);
    chk.wingR.rotation.set(wingPitch, 0, wingRZ);
    chk.legL.rotation.set(legL, 0, 0);
    chk.legR.rotation.set(legR, 0, 0);
    chk.weaponMount.rotation.set(THREE.MathUtils.clamp(this.aimPitch * 0.75 - bodyPitch * 0.75, -0.85, 0.85), 0, 0);

    const above = Math.max(0, m.y - m.groundY);
    this.shadowMesh.position.set(m.x, m.groundY + 0.022, m.z);
    this.shadowMesh.rotation.y = 0;
    const sRadius = this.shadowRadius * 2 + Math.min(0.36, above * 0.12);
    this.shadowMesh.scale.set(sRadius, 1, sRadius);
    this.shadowAlpha.value = 0.38 * Math.exp(-above * 0.55);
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
    this.swimBlend = 0;
    this.swimPhase = 0;
    this.landSpring = 0;
    this.turnTilt = 0;
    this.bodyRoot.rotation.set(0, 0, 0);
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
