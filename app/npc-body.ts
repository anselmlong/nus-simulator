import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import { WEAR, type Look } from './npc-cast.ts';
import * as S from '../map/engine/shaders.ts';

/** Joint angles of one person, in the order the shader reads them. Same signs as app/character.ts. */
export const P = {
  legL: 0,
  legR: 1,
  kneeL: 2,
  kneeR: 3,
  armL: 4,
  armR: 5,
  elbowL: 6,
  elbowR: 7,
  splayL: 8,
  splayR: 9,
  lean: 10,
  twist: 11,
  nod: 12,
  look: 13,
  hip: 14,
} as const;
export const POSE = 15;

/** Vertex colour comes from one of these slots of the person's own palette. */
const SLOT = { skin: 0, hair: 1, top: 2, accent: 3, pants: 4, shoes: 5, extra: 6, shin: 7, white: 8, dark: 9 } as const;
type Slot = keyof typeof SLOT;
type V3 = [number, number, number];
interface Part {
  geo: THREE.BufferGeometry;
  /** 0 torso, 1 head, 2-3 left arm, 4-5 right arm, 6-7 left leg, 8-9 right leg. */
  bone: number;
  slot: Slot;
  at?: V3;
  rot?: V3;
  scale?: V3;
  /** Drawn only when the person wears it. */
  wear?: number;
  ao?: number;
}

const cyl = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** The student avatar at a lower triangle count, plus everything anyone wears or carries. */
function parts(): Part[] {
  const W = WEAR,
    out: Part[] = [
      { geo: cyl(0.15, 0.162, 0.14, 10), bone: 0, slot: 'pants', at: [0, 0.015, 0], scale: [1.08, 1, 0.78], ao: 0.88 },
      { geo: ball(0.142, 10, 6), bone: 0, slot: 'pants', at: [0, -0.025, 0], scale: [1.14, 0.65, 0.82], ao: 0.84 },
      { geo: cyl(0.178, 0.148, 0.46, 12), bone: 0, slot: 'top', at: [0, 0.29, 0], scale: [1.15, 1, 0.68] },
      { geo: new THREE.CapsuleGeometry(0.082, 0.26, 3, 8), bone: 0, slot: 'top', at: [0, 0.485, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.86] },
      { geo: cyl(0.072, 0.08, 0.032, 10), bone: 0, slot: 'accent', at: [0, 0.545, 0] },
      { geo: cyl(0.052, 0.06, 0.09), bone: 0, slot: 'skin', at: [0, 0.575, -0.005], ao: 0.86 },
      { geo: ball(0.112, 12, 9), bone: 1, slot: 'skin', at: [0, 0.115, 0], scale: [0.92, 1.07, 0.97] },
      { geo: ball(0.013, 5, 4), bone: 1, slot: 'dark', at: [-0.036, 0.125, -0.102], scale: [0.9, 1.1, 0.6] },
      { geo: ball(0.013, 5, 4), bone: 1, slot: 'dark', at: [0.036, 0.125, -0.102], scale: [0.9, 1.1, 0.6] },
      { geo: ball(0.118, 12, 8), bone: 1, slot: 'hair', at: [0, 0.145, 0.018], scale: [0.96, 0.92, 1] },
      { geo: ball(0.095, 9, 6), bone: 1, slot: 'hair', at: [0, 0.18, -0.012], scale: [0.98, 0.62, 0.96] },
      { geo: box(0.175, 0.085, 0.065), bone: 1, slot: 'hair', at: [0, 0.11, 0.075], ao: 0.88 },
      // Backpack
      { geo: box(0.26, 0.4, 0.13), bone: 0, slot: 'extra', at: [0, 0.32, 0.15], wear: W.backpack, ao: 0.92 },
      { geo: box(0.22, 0.14, 0.042), bone: 0, slot: 'dark', at: [0, 0.21, 0.225], wear: W.backpack },
      { geo: box(0.038, 0.3, 0.022), bone: 0, slot: 'dark', at: [-0.105, 0.36, -0.1], rot: [0.06, 0, -0.04], wear: W.backpack },
      { geo: box(0.038, 0.3, 0.022), bone: 0, slot: 'dark', at: [0.105, 0.36, -0.1], rot: [0.06, 0, 0.04], wear: W.backpack },
      // Hats and hair
      { geo: cyl(0.112, 0.122, 0.09, 12), bone: 1, slot: 'extra', at: [0, 0.21, 0.01], wear: W.cap },
      { geo: box(0.15, 0.016, 0.12), bone: 1, slot: 'extra', at: [0, 0.18, -0.145], rot: [0.12, 0, 0], wear: W.cap },
      { geo: box(0.2, 0.3, 0.07), bone: 1, slot: 'hair', at: [0, 0.02, 0.085], wear: W.longHair, ao: 0.9 },
      { geo: ball(0.055, 8, 6), bone: 1, slot: 'hair', at: [0, 0.24, 0.075], wear: W.bun },
      { geo: cyl(0.12, 0.12, 0.03, 12), bone: 1, slot: 'accent', at: [0, 0.172, 0.002], scale: [0.99, 1, 1.02], wear: W.headband },
      { geo: ball(0.129, 12, 9), bone: 1, slot: 'accent', at: [0, 0.13, 0.024], scale: [0.98, 1.08, 1], wear: W.tudung },
      { geo: cyl(0.1, 0.2, 0.17, 12), bone: 1, slot: 'accent', at: [0, -0.02, 0.004], scale: [1, 1, 0.8], wear: W.tudung },
      { geo: box(0.055, 0.04, 0.008), bone: 1, slot: 'dark', at: [-0.04, 0.125, -0.114], wear: W.glasses },
      { geo: box(0.055, 0.04, 0.008), bone: 1, slot: 'dark', at: [0.04, 0.125, -0.114], wear: W.glasses },
      { geo: box(0.034, 0.024, 0.01), bone: 1, slot: 'white', at: [-0.04, 0.127, -0.117], wear: W.glasses },
      { geo: box(0.034, 0.024, 0.01), bone: 1, slot: 'white', at: [0.04, 0.127, -0.117], wear: W.glasses },
      // Clothes over clothes
      { geo: box(0.27, 0.46, 0.014), bone: 0, slot: 'extra', at: [0, 0.16, -0.135], wear: W.apron },
      { geo: cyl(0.16, 0.24, 0.42, 12), bone: 0, slot: 'pants', at: [0, -0.16, 0], scale: [1.05, 1, 0.85], wear: W.skirt, ao: 0.88 },
      { geo: cyl(0.185, 0.23, 0.74, 12), bone: 0, slot: 'extra', at: [0, 0.14, 0.012], scale: [1.13, 1, 0.74], wear: W.coat },
      { geo: box(0.05, 0.34, 0.012), bone: 0, slot: 'top', at: [0, 0.34, -0.146], wear: W.coat },
      // Things in hand (the right hand is bone 5, its palm 0.24 below the elbow)
      { geo: cyl(0.042, 0.032, 0.12, 10), bone: 5, slot: 'white', at: [0, -0.265, -0.07], rot: [-1.35, 0, 0], wear: W.cup },
      { geo: cyl(0.037, 0.033, 0.075, 10), bone: 5, slot: 'extra', at: [0, -0.262, -0.075], rot: [-1.35, 0, 0], scale: [1.18, 1, 1.18], wear: W.cup },
      { geo: cyl(0.006, 0.006, 0.12, 5), bone: 5, slot: 'accent', at: [0.012, -0.25, -0.16], rot: [-1.35, 0, 0], wear: W.cup },
      { geo: box(0.2, 0.015, 0.27), bone: 3, slot: 'extra', at: [0.06, -0.25, -0.07], rot: [-0.5, 0, 0], wear: W.clipboard },
      { geo: box(0.17, 0.004, 0.23), bone: 3, slot: 'white', at: [0.06, -0.239, -0.066], rot: [-0.5, 0, 0], wear: W.clipboard },
      { geo: cyl(0.009, 0.009, 0.85, 6), bone: 5, slot: 'dark', at: [0, -0.24, -0.3], rot: [-Math.PI / 2, 0, 0], wear: W.flag },
      { geo: box(0.012, 0.19, 0.27), bone: 5, slot: 'extra', at: [0, -0.34, -0.59], wear: W.flag },
      { geo: box(0.46, 0.02, 0.34), bone: 0, slot: 'white', at: [0, 0.27, -0.36], wear: W.model },
      { geo: box(0.2, 0.09, 0.12), bone: 0, slot: 'extra', at: [-0.06, 0.325, -0.36], wear: W.model },
      { geo: box(0.26, 0.012, 0.18), bone: 0, slot: 'extra', at: [-0.06, 0.378, -0.36], wear: W.model },
      { geo: new THREE.ConeGeometry(0.035, 0.1, 6), bone: 0, slot: 'accent', at: [0.15, 0.33, -0.29], wear: W.model },
      { geo: new THREE.ConeGeometry(0.03, 0.08, 6), bone: 0, slot: 'accent', at: [0.14, 0.32, -0.43], wear: W.model },
      { geo: box(0.13, 0.17, 0.08), bone: 5, slot: 'extra', at: [0, -0.33, -0.02], wear: W.scoop },
      // A plant that has opinions
      { geo: cyl(0.21, 0.15, 0.3, 14), bone: 0, slot: 'top', at: [0, 0.12, 0], wear: W.plant },
      { geo: cyl(0.235, 0.235, 0.06, 14), bone: 0, slot: 'accent', at: [0, 0.28, 0], wear: W.plant },
      { geo: cyl(0.2, 0.2, 0.02, 14), bone: 0, slot: 'pants', at: [0, 0.305, 0], wear: W.plant },
      { geo: ball(0.026, 7, 5), bone: 0, slot: 'white', at: [-0.06, 0.16, -0.175], wear: W.plant },
      { geo: ball(0.026, 7, 5), bone: 0, slot: 'white', at: [0.06, 0.16, -0.175], wear: W.plant },
      { geo: ball(0.014, 6, 4), bone: 0, slot: 'dark', at: [-0.06, 0.16, -0.196], wear: W.plant },
      { geo: ball(0.014, 6, 4), bone: 0, slot: 'dark', at: [0.06, 0.16, -0.196], wear: W.plant },
      { geo: cyl(0.02, 0.03, 0.4, 6), bone: 1, slot: 'skin', at: [0, -0.1, 0], wear: W.plant },
    ];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      up = 0.08 + (i % 3) * 0.1;
    out.push({
      geo: ball(0.1, 7, 5),
      bone: 1,
      slot: i % 2 ? 'skin' : 'hair',
      at: [Math.sin(a) * 0.15, up, Math.cos(a) * 0.15],
      rot: [Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7],
      scale: [0.75, 1.9, 0.28],
      wear: W.plant,
    });
  }
  for (const [upper, side] of [
    [2, -1],
    [4, 1],
  ]) {
    out.push(
      { geo: ball(0.058), bone: upper, slot: 'top' },
      { geo: cyl(0.056, 0.049, 0.165), bone: upper, slot: 'top', at: [0, -0.082, 0], ao: 0.92 },
      { geo: cyl(0.043, 0.039, 0.11), bone: upper, slot: 'skin', at: [0, -0.22, 0], ao: 0.92 },
      { geo: cyl(0.062, 0.052, 0.27), bone: upper, slot: 'extra', at: [0, -0.13, 0], wear: W.coat },
      { geo: cyl(0.05, 0.046, 0.18), bone: upper + 1, slot: 'extra', at: [0, -0.08, 0], wear: W.coat },
      { geo: cyl(0.04, 0.033, 0.24), bone: upper + 1, slot: 'skin', at: [0, -0.11, 0] },
      { geo: ball(0.038), bone: upper + 1, slot: 'skin', at: [0, -0.24, -0.005], scale: [0.85, 1.15, 0.72], ao: 0.92 },
      // Leaves for arms
      { geo: ball(0.09, 7, 5), bone: upper, slot: 'skin', at: [side * 0.03, -0.12, 0], scale: [0.6, 1.7, 0.25], wear: W.plant },
    );
  }
  for (const upper of [6, 8])
    out.push(
      { geo: ball(0.076), bone: upper, slot: 'pants', ao: 0.86 },
      { geo: cyl(0.078, 0.062, 0.36, 9), bone: upper, slot: 'pants', at: [0, -0.18, 0], ao: 0.9 },
      { geo: cyl(0.054, 0.048, 0.1), bone: upper, slot: 'shin', at: [0, -0.39, 0], ao: 0.92 },
      { geo: ball(0.05), bone: upper + 1, slot: 'shin' },
      { geo: cyl(0.053, 0.042, 0.3), bone: upper + 1, slot: 'shin', at: [0, -0.15, 0] },
      { geo: cyl(0.041, 0.038, 0.09), bone: upper + 1, slot: 'white', at: [0, -0.33, 0] },
      { geo: box(0.09, 0.075, 0.25), bone: upper + 1, slot: 'shoes', at: [0, -0.4, -0.055] },
      { geo: box(0.094, 0.022, 0.265), bone: upper + 1, slot: 'dark', at: [0, -0.439, -0.052], ao: 0.8 },
      { geo: cyl(0.05, 0.05, 0.44), bone: upper, slot: 'skin', at: [0, -0.22, 0], wear: W.plant },
      { geo: cyl(0.05, 0.04, 0.4), bone: upper + 1, slot: 'skin', at: [0, -0.2, 0], wear: W.plant },
      { geo: box(0.1, 0.05, 0.17), bone: upper + 1, slot: 'shoes', at: [0, -0.425, -0.04], wear: W.plant },
    );
  return out;
}

function buildBody(): THREE.InstancedBufferGeometry {
  const list = parts(),
    pos: number[] = [],
    nor: number[] = [],
    info: number[] = [],
    index: number[] = [],
    m = new THREE.Matrix4(),
    nm = new THREE.Matrix3(),
    v = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3(),
    t = new THREE.Vector3();
  for (const p of list) {
    m.compose(t.set(...(p.at ?? [0, 0, 0])), q.setFromEuler(e.set(...(p.rot ?? [0, 0, 0]))), s.set(...(p.scale ?? [1, 1, 1])));
    nm.getNormalMatrix(m);
    const g = p.geo,
      gp = g.getAttribute('position'),
      gn = g.getAttribute('normal'),
      base = pos.length / 3,
      ao = p.ao ?? 0.95;
    for (let i = 0; i < gp.count; i++) {
      v.fromBufferAttribute(gp, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize();
      nor.push(v.x, v.y, v.z);
      info.push(p.bone, SLOT[p.slot], Math.log2(p.wear ?? WEAR.human), Math.max(0.62, ao * (0.93 + 0.07 * v.y)));
    }
    const gi = g.index!;
    for (let i = 0; i < gi.count; i++) index.push(gi.getX(i) + base);
    g.dispose();
  }
  const out = new THREE.InstancedBufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  out.setIndex(index);
  return out;
}

const bodyVert = /* glsl */ `
in vec4 aInfo;
in vec4 iPos; in vec4 iLegs; in vec4 iArms; in vec4 iMisc; in vec4 iHead; in vec4 iColA; in vec4 iColB;
out vec3 vW; out vec3 vN; out vec4 vC;
vec3 unpack(float c) { return vec3(floor(c / 65536.0), floor(mod(c, 65536.0) / 256.0), mod(c, 256.0)) / 255.0; }
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void main() {
  int bone = int(aInfo.x + 0.5), slot = int(aInfo.y + 0.5), wear = int(iColB.w + 0.5);
  if (((wear >> int(aInfo.z + 0.5)) & 1) == 0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vW = vN = vec3(0.0); vC = vec4(0.0); return; }
  vec3 p = position, n = normal;
  bool left = bone == 2 || bone == 3 || bone == 6 || bone == 7;
  float side = left ? -1.0 : 1.0;
  if (bone >= 6) {
    if (bone == 7 || bone == 9) { mat3 k = rx(left ? iLegs.z : iLegs.w); p = k * p - vec3(0.0, 0.43, 0.0); n = k * n; }
    mat3 h = rx(left ? iLegs.x : iLegs.y);
    p = h * p + vec3(0.09 * side, 0.0, 0.0); n = h * n;
  } else {
    if (bone >= 2) {
      if (bone == 3 || bone == 5) { mat3 k = rx(left ? iArms.z : iArms.w); p = k * p - vec3(0.0, 0.27, 0.0); n = k * n; }
      mat3 h = rx(left ? iArms.x : iArms.y) * rz(left ? iMisc.x : iMisc.y);
      p = h * p + vec3(0.205 * side, 0.478, 0.0); n = h * n;
    } else if (bone == 1) {
      mat3 h = rx(iHead.x) * ry(iHead.y);
      p = h * p + vec3(0.0, 0.6, -0.006); n = h * n;
    }
    mat3 t = rx(iMisc.z) * ry(iMisc.w);
    p = t * p; n = t * n;
  }
  p.y += 0.88 + iHead.z;
  mat3 r = ry(-iPos.w);
  vW = r * p * iHead.w + iPos.xyz;
  vN = r * n;
  vec3 c = slot == 0 ? unpack(iColA.x) : slot == 1 ? unpack(iColA.y) : slot == 2 ? unpack(iColA.z) : slot == 3 ? unpack(iColA.w)
    : slot == 4 ? unpack(iColB.x) : slot == 5 ? unpack(iColB.y) : slot == 6 ? unpack(iColB.z)
    : slot == 7 ? unpack(((wear >> 7) & 1) == 1 ? iColB.x : iColA.x) : slot == 8 ? vec3(0.93, 0.92, 0.89) : vec3(0.13, 0.13, 0.15);
  vC = vec4(c, aInfo.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const shadowVert = /* glsl */ `
in vec4 iSpot; out vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(iSpot.xyz + position * iSpot.w, 1.0); }`;

const FLOATS = 28;

export interface Palette {
  /** skin, hair, top, accent, pants, shoes, extra, wear. */
  v: Float32Array;
  scale: number;
}
export const palette = (l: Look): Palette => ({
  v: Float32Array.of(...[l.skin, l.hair, l.top, l.accent, l.pants, l.shoes, l.extra].map((c) => new THREE.Color(c).getHex()), l.wear),
  scale: l.scale ?? 1,
});

/** Everyone near you in one draw call, and their contact shadows in another. */
export class Bodies {
  readonly group = new THREE.Group();
  count = 0;
  private geo = buildBody();
  private data: THREE.InstancedInterleavedBuffer;
  private spots: THREE.InstancedBufferAttribute;
  private shadowGeo = new THREE.InstancedBufferGeometry();
  private mat: THREE.ShaderMaterial;
  private shadowMat: THREE.ShaderMaterial;

  private max: number;

  constructor(max: number) {
    this.max = max;
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(max * FLOATS), FLOATS);
    this.data.setUsage(THREE.DynamicDrawUsage);
    ['iPos', 'iLegs', 'iArms', 'iMisc', 'iHead', 'iColA', 'iColB'].forEach((name, i) =>
      this.geo.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)),
    );
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: bodyVert,
      fragmentShader: S.characterFrag,
      uniforms: { ...M.shared },
    });
    this.mat.defines = M.character.defines;
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadowGeo.setAttribute('position', plane.getAttribute('position'));
    this.shadowGeo.setAttribute('uv', plane.getAttribute('uv'));
    this.shadowGeo.setIndex(plane.index);
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.shadowGeo.setAttribute('iSpot', this.spots);
    this.shadowMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: shadowVert,
      fragmentShader: S.blobShadowFrag,
      uniforms: { uAlpha: { value: 0.42 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const bodies = new THREE.Mesh(this.geo, this.mat),
      shadows = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    bodies.frustumCulled = shadows.frustumCulled = false;
    shadows.renderOrder = 2;
    this.group.add(bodies, shadows);
    this.finish();
  }

  start() {
    this.count = 0;
  }
  /** Draw one person this frame: feet at x y z, `hop` metres off the floor. */
  add(x: number, y: number, z: number, hop: number, facing: number, pose: Float32Array, pal: Palette) {
    if (this.count >= this.max) return;
    const d = this.data.array as Float32Array,
      o = this.count * FLOATS;
    d[o] = x;
    d[o + 1] = y + hop;
    d[o + 2] = z;
    d[o + 3] = facing;
    for (let i = 0; i < 14; i++) d[o + 4 + i] = pose[i];
    d[o + 18] = pose[P.hip];
    d[o + 19] = pal.scale;
    d.set(pal.v, o + 20);
    const s = this.spots.array as Float32Array,
      k = this.count * 4;
    s[k] = x;
    s[k + 1] = y + 0.022;
    s[k + 2] = z;
    s[k + 3] = (0.72 + Math.min(0.45, hop * 0.3)) * pal.scale;
    this.count++;
  }
  finish() {
    this.geo.instanceCount = this.shadowGeo.instanceCount = this.count;
    this.group.visible = this.count > 0;
    if (!this.count) return;
    this.data.clearUpdateRanges();
    this.data.addUpdateRange(0, this.count * FLOATS);
    this.data.needsUpdate = true;
    this.spots.clearUpdateRanges();
    this.spots.addUpdateRange(0, this.count * 4);
    this.spots.needsUpdate = true;
  }
  dispose() {
    this.geo.dispose();
    this.shadowGeo.dispose();
    this.mat.dispose();
    this.shadowMat.dispose();
  }
}
