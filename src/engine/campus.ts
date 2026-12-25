import * as THREE from 'three';
import { makeGratingMaterial, makeGratingTexture } from './grating';
import { BRIDGE_DECK_THICK } from './bridges';
import { buildCampusSigns } from './signs';
import type {
  BuildingDef,
  BuildingStyle,
  ColliderBox,
  RoadDef,
  WorldData,
} from '../types';
import type { TerrainSystem } from './terrain';
import { makeFootprintTest, mostlyInside } from './stairs';
import { splitInstanced, splitMesh } from './batching';

export interface CampusBuildResult {
  group: THREE.Group;
  update(dt: number, nightFactor: number, camPos?: THREE.Vector3, hour?: number): void;
  colliders: ColliderBox[];
}

interface StyleSpec {
  /** Shader architectural branch:
   *  0 = utown/rc (white cantilevered balcony slabs + glass railings + sliding doors)
   *  1 = glass (unitized blue-silver curtain-wall glazing + metallic spandrels)
   *  2 = academic/landmark (NUS off-white concrete + brise-soleil ledges + ribbon windows)
   *  3 = hall (warm Singapore ivory stucco + recessed corridors & louver strips)
   *  4 = canteen/transit (open airy glass bays + slim frames + warm soffits)
   *  5 = sports/generic (clean architectural concrete + recessed horizontal glazing)
   */
  shaderStyle: number;
  wallBase: string;
  wallBand: string;
  glassBase: string;
  glassSky: string;
  mullion: string;
  roofColor: string;
  floorH: number;
  bayW: number;
  wallRoughness: number;
  wallMetalness: number;
  glassRoughness: number;
  glassMetalness: number;
  emissiveBoost: number;
  warmProb: number;
  litProb: number;
}

const STYLE_SPECS: Record<BuildingStyle, StyleSpec> = {
  utown: {
    shaderStyle: 0,
    wallBase: '#f6f4ef',
    wallBand: '#e5e0d6',
    glassBase: '#3c5f76',
    glassSky: '#86aec7',
    mullion: '#c5ccd2',
    roofColor: '#d3cdc2',
    floorH: 3.4,
    bayW: 4.6,
    wallRoughness: 0.78,
    wallMetalness: 0.03,
    glassRoughness: 0.17,
    glassMetalness: 0.34,
    emissiveBoost: 1.15,
    warmProb: 0.78,
    litProb: 0.36,
  },
  rc: {
    shaderStyle: 0,
    wallBase: '#f4efe6',
    wallBand: '#e1d8c9',
    glassBase: '#3b5c72',
    glassSky: '#82a7bf',
    mullion: '#bfb9ae',
    roofColor: '#cec5b8',
    floorH: 3.4,
    bayW: 4.3,
    wallRoughness: 0.8,
    wallMetalness: 0.03,
    glassRoughness: 0.18,
    glassMetalness: 0.32,
    emissiveBoost: 1.15,
    warmProb: 0.82,
    litProb: 0.37,
  },
  glass: {
    shaderStyle: 1,
    wallBase: '#c6d3dc',
    wallBand: '#8fa4b4',
    glassBase: '#2c536e',
    glassSky: '#7fb0cf',
    mullion: '#cfd9e0',
    roofColor: '#b9c4cc',
    floorH: 3.9,
    bayW: 2.6,
    wallRoughness: 0.44,
    wallMetalness: 0.36,
    glassRoughness: 0.14,
    glassMetalness: 0.48,
    emissiveBoost: 1.1,
    warmProb: 0.56,
    litProb: 0.33,
  },
  academic: {
    shaderStyle: 2,
    wallBase: '#f0ece3',
    wallBand: '#ded7c9',
    glassBase: '#334d60',
    glassSky: '#6d94ae',
    mullion: '#9ea5ab',
    roofColor: '#ccc6bc',
    floorH: 3.8,
    bayW: 5.0,
    wallRoughness: 0.82,
    wallMetalness: 0.03,
    glassRoughness: 0.18,
    glassMetalness: 0.3,
    emissiveBoost: 1.0,
    warmProb: 0.62,
    litProb: 0.31,
  },
  landmark: {
    shaderStyle: 2,
    wallBase: '#f2ede3',
    wallBand: '#dfd7c8',
    glassBase: '#35546a',
    glassSky: '#789eb8',
    mullion: '#a7a197',
    roofColor: '#d0c8bc',
    floorH: 3.8,
    bayW: 4.8,
    wallRoughness: 0.78,
    wallMetalness: 0.05,
    glassRoughness: 0.16,
    glassMetalness: 0.34,
    emissiveBoost: 1.1,
    warmProb: 0.72,
    litProb: 0.34,
  },
  hall: {
    shaderStyle: 3,
    wallBase: '#efe2ce',
    wallBand: '#dcc9b0',
    glassBase: '#3d515e',
    glassSky: '#758fa1',
    mullion: '#9e8d7b',
    roofColor: '#c27a5b',
    floorH: 3.2,
    bayW: 3.8,
    wallRoughness: 0.86,
    wallMetalness: 0.02,
    glassRoughness: 0.22,
    glassMetalness: 0.22,
    emissiveBoost: 1.15,
    warmProb: 0.88,
    litProb: 0.36,
  },
  canteen: {
    shaderStyle: 4,
    wallBase: '#efe0cc',
    wallBand: '#dcc5aa',
    glassBase: '#3f5766',
    glassSky: '#7c9eb3',
    mullion: '#8f7b66',
    roofColor: '#bc6d4f',
    floorH: 3.7,
    bayW: 4.8,
    wallRoughness: 0.82,
    wallMetalness: 0.04,
    glassRoughness: 0.2,
    glassMetalness: 0.26,
    emissiveBoost: 1.25,
    warmProb: 0.9,
    litProb: 0.38,
  },
  transit: {
    shaderStyle: 4,
    wallBase: '#dde3e8',
    wallBand: '#c1cbd3',
    glassBase: '#36586e',
    glassSky: '#7ea5be',
    mullion: '#8c96a0',
    roofColor: '#b3bcc6',
    floorH: 4.1,
    bayW: 5.0,
    wallRoughness: 0.68,
    wallMetalness: 0.14,
    glassRoughness: 0.16,
    glassMetalness: 0.36,
    emissiveBoost: 1.15,
    warmProb: 0.52,
    litProb: 0.38,
  },
  sports: {
    shaderStyle: 5,
    wallBase: '#e4e9ee',
    wallBand: '#cdd5dd',
    glassBase: '#385c75',
    glassSky: '#7ea7c2',
    mullion: '#929ca6',
    roofColor: '#c4cdd6',
    floorH: 4.2,
    bayW: 5.2,
    wallRoughness: 0.72,
    wallMetalness: 0.1,
    glassRoughness: 0.18,
    glassMetalness: 0.34,
    emissiveBoost: 1.0,
    warmProb: 0.45,
    litProb: 0.3,
  },
  generic: {
    shaderStyle: 5,
    wallBase: '#ebe7de',
    wallBand: '#dad4c8',
    glassBase: '#3c5261',
    glassSky: '#7391a6',
    mullion: '#93979c',
    roofColor: '#c8c3ba',
    floorH: 3.6,
    bayW: 4.6,
    wallRoughness: 0.84,
    wallMetalness: 0.02,
    glassRoughness: 0.2,
    glassMetalness: 0.26,
    emissiveBoost: 0.9,
    warmProb: 0.72,
    litProb: 0.28,
  },
};

const NAMED_OSM_COLORS: Record<string, string> = {
  white: '#f4f2ec',
  offwhite: '#f1ede4',
  ivory: '#f4efe2',
  cream: '#efe6d2',
  beige: '#dfd3bc',
  tan: '#d2bc9c',
  sand: '#dbcba9',
  grey: '#a8adb2',
  gray: '#a8adb2',
  lightgrey: '#cfd3d6',
  lightgray: '#cfd3d6',
  darkgrey: '#6a7076',
  darkgray: '#6a7076',
  silver: '#c8ced4',
  black: '#363c44',
  brown: '#8a624a',
  red: '#b65847',
  terracotta: '#bc6045',
  maroon: '#7c3f39',
  orange: '#cf7d4e',
  yellow: '#dfd09c',
  green: '#5c7859',
  blue: '#5a7d96',
  lightblue: '#95b2c6',
  darkblue: '#395266',
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** Safely parse OSM colour tags (hex, CSS names, or 'black_(solar)') with zero Three.js console warnings */
function parseOsmColor(raw?: string): { color: THREE.Color; isSolar: boolean } | null {
  if (!raw || typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  const isSolar = lower.includes('solar');
  const cleaned = lower.replace(/_\(.*\)$/, '').replace(/\s+/g, '');

  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(cleaned)) {
    return { color: new THREE.Color(cleaned), isSolar };
  }
  const named = NAMED_OSM_COLORS[cleaned];
  if (named) {
    return { color: new THREE.Color(named), isSolar };
  }
  if (isSolar) {
    return { color: new THREE.Color('#2c3642'), isSolar: true };
  }
  return null;
}

function signedAreaXZ(poly: [number, number][]): number {
  let a = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % n];
    a += p0[0] * p1[1] - p1[0] * p0[1];
  }
  return a * 0.5;
}

function cleanRing(raw: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const prev = out.length > 0 ? out[out.length - 1] : null;
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) {
      out.push([p[0], p[1]]);
    }
  }
  if (
    out.length >= 2 &&
    Math.hypot(
      out[0][0] - out[out.length - 1][0],
      out[0][1] - out[out.length - 1][1]
    ) < 0.05
  ) {
    out.pop();
  }
  return out;
}

function pointInRingXZ(px: number, pz: number, ring: [number, number][]): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0];
    const zi = ring[i][1];
    const xj = ring[j][0];
    const zj = ring[j][1];
    if ((zi > pz) !== (zj > pz)) {
      const xHit = ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
      if (px < xHit) inside = !inside;
    }
  }
  return inside;
}

function distSqToRingXZ(px: number, pz: number, ring: [number, number][]): number {
  let best = Infinity;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const ax = ring[i][0];
    const az = ring[i][1];
    const bx = ring[(i + 1) % n][0];
    const bz = ring[(i + 1) % n][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 1e-8) {
      t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    }
    const dx = px - (ax + abx * t);
    const dz = pz - (az + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < best) best = dSq;
  }
  return best;
}

class GeoBatch {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  fac: number[] = [];
  seed: number[] = [];
  idx: number[] = [];
  /** Current per-vertex building seed in [0, 1) (night lit-window occupancy & room pattern) */
  curSeed = 0;
  /** Current per-vertex facade override (accent rgb, pattern id or -1) applied by addVert */
  curFac: [number, number, number, number] = [0, 0, 0, -1];

  get vertCount(): number {
    return this.pos.length / 3;
  }

  addVert(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number
  ): number {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.norm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    this.fac.push(this.curFac[0], this.curFac[1], this.curFac[2], this.curFac[3]);
    this.seed.push(this.curSeed);
    return id;
  }

  addTri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  addQuad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }

  addFlatTri(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    g: number,
    b: number
  ): void {
    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const i0 = this.addVert(ax, ay, az, nx, ny, nz, 0, 0, r, g, b);
    const i1 = this.addVert(bx, by, bz, nx, ny, nz, 1, 0, r, g, b);
    const i2 = this.addVert(cx, cy, cz, nx, ny, nz, 0.5, 1, r, g, b);
    this.idx.push(i0, i1, i2);
  }

  toBufferGeometry(): THREE.BufferGeometry | null {
    if (this.idx.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('aBldgSeed', new THREE.Float32BufferAttribute(this.seed, 1));
    if (this.fac.some((v, i) => i % 4 === 3 && v >= 0)) {
      geo.setAttribute('aFacade', new THREE.Float32BufferAttribute(this.fac, 4));
    }
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    return geo;
  }
}

/**
 * Share of a style's evening lit-window probability that is still lit at a given SGT hour.
 * Heuristic (no sourced occupancy data): teaching/office blocks empty out after ~21:00,
 * halls/residential colleges stay busy past midnight, canteens go dark after dinner.
 */
function litHourFactor(style: BuildingStyle, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  // piecewise-linear curve through [hour, factor] knots starting at 17:00 (wraps past midnight)
  const t = h < 12 ? h + 24 : h;
  const curves: Record<string, number[][]> = {
    office: [[17, 1.1], [19, 1.0], [21, 0.85], [23, 0.45], [25, 0.25], [28, 0.12], [30, 0.3], [31, 0.6], [36, 0.6]],
    home: [[17, 0.8], [19, 1.15], [23, 1.35], [25, 1.05], [27, 0.45], [29, 0.3], [31, 0.75], [36, 0.75]],
    food: [[17, 1.3], [20, 1.2], [21.5, 0.5], [23, 0.15], [30, 0.1], [31, 0.8], [36, 0.8]],
  };
  const c =
    style === 'hall' || style === 'rc' || style === 'utown'
      ? curves.home
      : style === 'canteen'
        ? curves.food
        : curves.office;
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) {
      const [h0, f0] = c[i - 1];
      const [h1, f1] = c[i];
      return f0 + ((t - h0) / (h1 - h0)) * (f1 - f0);
    }
  }
  return c[c.length - 1][1];
}

/** Facade pattern ids understood by the analytical facade shader */
const FACADE_PATTERN_IDS: Record<string, number> = {
  green_terraces: 0,
  curtain_glass: 1,
  ribbon_windows: 2,
  punched_windows: 5,
  louvres_sunshades: 6,
  brick_columns: 7,
  mesh_screen: 8,
};

/**
 * Shared analytical world-space GLSL architectural facade shader.
 * Zero bitmap textures -> infinitely sharp up close, Nyquist band-limited at distance (zero moire).
 */
const FACADE_PARS_FRAG = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vWallMeta;
varying vec4 vFacade;

uniform float uStyleId;
uniform vec3 uWallColor;
uniform vec3 uBandColor;
uniform vec3 uGlassColor;
uniform vec3 uGlassSky;
uniform vec3 uMullionColor;
uniform float uFloorH;
uniform float uBayW;
uniform float uWallRough;
uniform float uWallMetal;
uniform float uGlassRough;
uniform float uGlassMetal;
uniform float uNightGlow;
uniform float uEmissiveBoost;
uniform float uLitProb;
uniform float uWarmProb;
varying float vBldgSeed;

float facadeHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Band-limited anti-aliased interval [a, b] in [0, 1) with automatic Nyquist distance averaging
float aaBand(float f, float a, float b, float fw) {
  float w = max(fw * 0.85, 0.0018);
  float band = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f));
  float nyquist = smoothstep(0.32, 0.72, fw);
  return mix(band, clamp(b - a, 0.0, 1.0), nyquist);
}

// Band-limited wrap-safe centered architectural line/seam
float aaLine(float f, float center, float halfW, float fw) {
  float d = abs(f - center);
  d = min(d, 1.0 - d);
  float w = max(fw * 0.85, 0.0015);
  float ln = 1.0 - smoothstep(halfW - w, halfW + w, d);
  float nyquist = smoothstep(0.30, 0.68, fw);
  return mix(ln, clamp(halfW * 2.0, 0.0, 1.0), nyquist);
}
`;

const FACADE_EVAL_FRAG = /* glsl */ `
vec3 baseTint = diffuseColor.rgb;
float lumAO = clamp(dot(baseTint, vec3(0.299, 0.587, 0.114)), 0.72, 1.06);
// Per-building ground-truth override: vertex colour carries the real wall colour,
// vFacade.rgb the accent/band colour, vFacade.w the facade pattern (+10 = open void-deck pilotis)
bool hasOverride = vFacade.w > -0.5;
float pat = hasOverride ? mod(vFacade.w, 10.0) : uStyleId;
bool pilotis = hasOverride && vFacade.w > 9.5;
if (hasOverride) lumAO = 1.0;

// World-space wall-parallel horizontal metric coordinate (exact for orthogonal & diagonal walls)
vec2 horizN = vWorldNormal.xz;
float hLen = max(length(horizN), 1e-4);
horizN /= hLen;
vec2 wallTangent = vec2(-horizN.y, horizN.x);
float uCoord = dot(vWorldPos.xz, wallTangent);
float yCoord = vWorldPos.y;

float uScaled = uCoord / uBayW;
float yScaled = yCoord / uFloorH;
float uFrac = fract(uScaled);
float yFrac = fract(yScaled);
float fwU = fwidth(uScaled);
float fwY = fwidth(yScaled);

// Architectural roofline parapet fascia & embedded hillside plinth masks (prevents sliced windows)
float fwMetaY = max(fwidth(vWallMeta.y), 0.02);
float fwMetaX = max(fwidth(vWallMeta.x), 0.02);
float parapetMask = 1.0 - smoothstep(0.46 - fwMetaY, 0.58 + fwMetaY, vWallMeta.y);
float plinthMask = 1.0 - smoothstep(0.65 - fwMetaX, 0.90 + fwMetaX, vWallMeta.x);
float trimMask = clamp(max(parapetMask, plinthMask), 0.0, 1.0);

// Subtle fine architectural stucco/concrete micro-variation (zero tiling, zero pixelation)
float microWave = 0.985 + 0.015 * sin(vWorldPos.x * 0.9 + vWorldPos.z * 0.7) * cos(vWorldPos.y * 1.1);

// Room indices for per-room glass shimmer & stochastic night illumination
float roomCol = floor(uScaled);
float roomFloor = floor(yScaled);
// Per-building seed (vertex attribute) keeps one room grid & occupancy per building instead of
// re-rolling every 28 m world cell across a long facade.
float bldgCell = floor(vBldgSeed * 997.0) * 1.731 + 3.17;
float rRand2 = facadeHash21(vec2(roomCol * 2.13 - bldgCell, roomFloor * 3.71 + 7.1));
float rRand3 = facadeHash21(vec2(roomCol * 0.71 + 11.4, roomFloor * 1.93 - bldgCell));

// Realistic sky-reflection gradient + grazing-angle Fresnel sheen on glass
vec3 viewDirW = normalize(vViewPosition);
float ndotv = clamp(abs(dot(viewDirW, normalize(vNormal))), 0.0, 1.0);
float glassFresnel = pow(1.0 - ndotv, 2.4);
float paneGrad = clamp((yFrac - 0.25) / 0.65, 0.0, 1.0);
vec3 glassCol = mix(uGlassColor, uGlassSky, paneGrad * 0.55 + glassFresnel * 0.42);
glassCol *= (0.93 + 0.14 * rRand2) * lumAO;

vec3 wallCol = (hasOverride ? baseTint : uWallColor * baseTint) * microWave;
vec3 bandCol = (hasOverride ? vFacade.rgb : uBandColor * baseTint) * microWave;
vec3 mullionCol = uMullionColor * lumAO;

vec3 facadeAlbedo = wallCol;
float facadeRough = uWallRough;
float facadeMetal = uWallMetal;
float glassMask = 0.0;
float soffitBounce = 0.0;

if (pat < 0.5) {
  // === UTOWN & RC: Sunlit white cantilevered balcony slabs, frosted glass balustrades, shaded loggias ===
  float slabBand = aaBand(yFrac, 0.0, 0.22, fwY);
  float slabHi = aaBand(yFrac, 0.18, 0.225, fwY);
  float slabUnderShadow = aaBand(yFrac, 0.85, 1.0, fwY);
  float bayOpenX = aaBand(uFrac, 0.11, 0.89, fwU);
  float doorOpenX = aaBand(uFrac, 0.14, 0.86, fwU);
  float balcGlassY = aaBand(yFrac, 0.225, 0.44, fwY);
  float handrail = aaLine(yFrac, 0.445, 0.015, fwY) * bayOpenX;
  float loggiaY = aaBand(yFrac, 0.45, 0.85, fwY);
  float doorGlassY = aaBand(yFrac, 0.46, 0.82, fwY);
  float doorMullion = (aaLine(uFrac, 0.50, 0.014, fwU) + aaLine(uFrac, 0.14, 0.012, fwU) + aaLine(uFrac, 0.86, 0.012, fwU)) * doorGlassY;
  float precastSeam = aaLine(uFrac, 0.0, 0.009, fwU) * (1.0 - slabBand);

  // Recessed warm shaded balcony interior wall
  vec3 loggiaShade = bandCol * 0.82;
  facadeAlbedo = mix(wallCol, loggiaShade, bayOpenX * loggiaY);

  // Cantilevered white horizontal balcony slab & underside soffit shadow
  vec3 soffitCol = bandCol * 0.74;
  facadeAlbedo = mix(facadeAlbedo, soffitCol, slabUnderShadow * bayOpenX);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.045, slabBand);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.09, slabHi);

  // Sleek frosted/tinted glass balcony balustrade
  float balcMask = balcGlassY * bayOpenX;
  vec3 frostedBalc = mix(glassCol * 1.28, vec3(0.58, 0.69, 0.76) * lumAO, 0.42);
  facadeAlbedo = mix(facadeAlbedo, frostedBalc, balcMask);
  facadeRough = mix(facadeRough, 0.24, balcMask);
  facadeMetal = mix(facadeMetal, 0.22, balcMask);

  // Recessed sliding glass doors
  float slidingGlass = clamp(doorOpenX * doorGlassY - doorMullion, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, glassCol * 0.92, slidingGlass);
  facadeRough = mix(facadeRough, uGlassRough, slidingGlass);
  facadeMetal = mix(facadeMetal, uGlassMetal, slidingGlass);

  // Slim metallic handrails & sliding door mullions
  float frameMask = clamp(handrail + doorMullion, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, mullionCol, frameMask);
  facadeRough = mix(facadeRough, 0.36, frameMask);
  facadeMetal = mix(facadeMetal, 0.45, frameMask);

  // Subtle vertical precast seam on white party-wall piers
  facadeAlbedo *= (1.0 - precastSeam * 0.09);

  glassMask = slidingGlass;
  soffitBounce = slabUnderShadow * bayOpenX * 0.22;

} else if (pat < 1.5) {
  // === GLASS: Sleek modern Singapore unitized blue-silver curtain-wall glazing ===
  float spandrelY = aaBand(yFrac, 0.0, 0.21, fwY);
  float spandrelReveal = (aaLine(yFrac, 0.0, 0.012, fwY) + aaLine(yFrac, 0.21, 0.012, fwY));
  float paneX = aaBand(uFrac, 0.04, 0.96, fwU);
  float paneY = aaBand(yFrac, 0.215, 0.975, fwY);
  float vertMullion = aaLine(uFrac, 0.0, 0.036, fwU);
  float transom = aaLine(yFrac, 0.74, 0.016, fwY) * paneX;

  // Metallic brushed spandrel panel base
  facadeAlbedo = mix(bandCol, bandCol * 0.76, clamp(spandrelReveal, 0.0, 1.0));
  facadeRough = 0.42;
  facadeMetal = 0.38;

  // Glossy blue-silver architectural curtain-wall glass
  float paneMask = clamp(paneX * paneY - transom, 0.0, 1.0);
  vec3 curtainGlass = mix(glassCol, uGlassSky * 1.12 * lumAO, glassFresnel * 0.55);
  facadeAlbedo = mix(facadeAlbedo, curtainGlass, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);

  // Crisp metallic aluminum mullions & transoms
  float alumMask = clamp(vertMullion + transom, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, mullionCol * 1.04, alumMask);
  facadeRough = mix(facadeRough, 0.32, alumMask);
  facadeMetal = mix(facadeMetal, 0.62, alumMask);

  glassMask = paneMask * (1.0 - spandrelY);

} else if (pat < 2.5) {
  // === ACADEMIC & LANDMARK: NUS modernist off-white concrete + brise-soleil ledges + ribbon windows ===
  float winX = aaBand(uFrac, 0.085, 0.915, fwU);
  float winY = aaBand(yFrac, 0.36, 0.78, fwY);
  float briseLedge = aaBand(yFrac, 0.78, 0.87, fwY);
  float briseShadow = aaBand(yFrac, 0.72, 0.785, fwY) * winX;
  float sillHi = aaBand(yFrac, 0.33, 0.36, fwY) * winX;
  float lintelBand = aaBand(yFrac, 0.87, 1.0, fwY);
  float mullionX = (aaLine(uFrac, 0.36, 0.013, fwU) + aaLine(uFrac, 0.64, 0.013, fwU)) * winY;
  float panelJoint = (aaLine(uFrac, 0.0, 0.008, fwU) + aaLine(yFrac, 0.18, 0.008, fwY)) * (1.0 - winX * winY);

  facadeAlbedo = mix(wallCol, bandCol, lintelBand);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.07, briseLedge);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.05, sillHi);

  // Continuous recessed dark-tinted ribbon windows with overhang shade near top
  float paneMask = clamp(winX * winY - mullionX, 0.0, 1.0);
  vec3 shadedGlass = mix(glassCol, glassCol * 0.66, briseShadow);
  facadeAlbedo = mix(facadeAlbedo, shadedGlass, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);

  // Slim aluminum mullions
  facadeAlbedo = mix(facadeAlbedo, mullionCol, mullionX);
  facadeRough = mix(facadeRough, 0.38, mullionX);
  facadeMetal = mix(facadeMetal, 0.42, mullionX);

  // Subtle architectural concrete expansion seam
  facadeAlbedo *= (1.0 - clamp(panelJoint, 0.0, 1.0) * 0.075);

  glassMask = paneMask;

} else if (pat < 3.5) {
  // === HALL: Warm Singapore ivory/cream stucco + horizontal louvered strips + recessed corridors ===
  float floorBand = aaBand(yFrac, 0.0, 0.17, fwY);
  float bandShadow = aaBand(yFrac, 0.17, 0.20, fwY);
  float winY = aaBand(yFrac, 0.38, 0.75, fwY);
  float caseX = aaBand(uFrac, 0.13, 0.61, fwU);
  float louverX = aaBand(uFrac, 0.65, 0.87, fwU);
  float hoodBand = aaBand(yFrac, 0.75, 0.81, fwY) * aaBand(uFrac, 0.11, 0.89, fwU);
  float sillBand = aaBand(yFrac, 0.35, 0.38, fwY) * aaBand(uFrac, 0.11, 0.89, fwU);
  float caseMullion = aaLine(uFrac, 0.37, 0.015, fwU) * winY;

  facadeAlbedo = mix(wallCol, bandCol, floorBand);
  facadeAlbedo = mix(facadeAlbedo, bandCol * 0.86, bandShadow);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.06, hoodBand + sillBand);

  // Warm-tinted casement dorm window
  float paneMask = clamp(caseX * winY - caseMullion, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, glassCol, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);

  // Horizontal tropical louver ventilation strip (band-limited via fwidth so zero moire)
  float louverPhase = fract(yScaled * 9.0);
  float louverSlat = aaBand(louverPhase, 0.15, 0.58, fwY * 9.0);
  vec3 louverCol = mix(bandCol * 0.62, wallCol * 0.96, louverSlat);
  float louverMask = louverX * winY;
  facadeAlbedo = mix(facadeAlbedo, louverCol, louverMask);

  // Mullion frame
  facadeAlbedo = mix(facadeAlbedo, mullionCol, caseMullion);
  facadeRough = mix(facadeRough, 0.45, caseMullion);

  glassMask = paneMask;

} else if (pat < 4.5) {
  // === CANTEEN & TRANSIT: Open airy sunlit glass bays + slim structural steel frames ===
  float slabBand = aaBand(yFrac, 0.0, 0.18, fwY);
  float bayX = aaBand(uFrac, 0.08, 0.92, fwU);
  float bayY = aaBand(yFrac, 0.22, 0.82, fwY);
  float overhangShadow = aaBand(yFrac, 0.76, 0.84, fwY) * bayX;
  float midMullion = (aaLine(uFrac, 0.36, 0.014, fwU) + aaLine(uFrac, 0.64, 0.014, fwU)) * bayY;
  float transom = aaLine(yFrac, 0.56, 0.014, fwY) * bayX;

  facadeAlbedo = mix(wallCol, bandCol, slabBand);
  float paneMask = clamp(bayX * bayY - midMullion - transom, 0.0, 1.0);
  vec3 shadedGlass = mix(glassCol, glassCol * 0.72, overhangShadow);
  facadeAlbedo = mix(facadeAlbedo, shadedGlass, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);

  float frameMask = clamp(midMullion + transom, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, mullionCol, frameMask);
  facadeRough = mix(facadeRough, 0.36, frameMask);
  facadeMetal = mix(facadeMetal, 0.48, frameMask);

  glassMask = paneMask;

} else if (pat > 5.5 && pat < 6.5) {
  // === LOUVRES & SUNSHADES: deep horizontal concrete sun-breakers + thin vertical fins (SDE/Eng/Sci style) ===
  float winX = aaBand(uFrac, 0.06, 0.94, fwU);
  float winY = aaBand(yFrac, 0.30, 0.80, fwY);
  float shadeSlab = aaBand(yFrac, 0.80, 0.90, fwY);
  float shadeShadow = aaBand(yFrac, 0.66, 0.80, fwY) * winX;
  float fin = aaLine(uFrac, 0.0, 0.045, fwU);
  float finShadow = aaBand(uFrac, 0.045, 0.09, fwU) * winY;
  float midLouvre = aaLine(fract(yScaled * 4.0), 0.5, 0.06, fwY * 4.0) * winY * winX;
  facadeAlbedo = wallCol;
  float paneMask = clamp(winX * winY - fin, 0.0, 1.0);
  vec3 g = mix(glassCol, glassCol * 0.6, clamp(shadeShadow + finShadow * 0.6, 0.0, 1.0));
  facadeAlbedo = mix(facadeAlbedo, g, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);
  facadeAlbedo = mix(facadeAlbedo, bandCol * 0.92, midLouvre * 0.55);
  facadeAlbedo = mix(facadeAlbedo, wallCol * 1.08, shadeSlab);
  facadeAlbedo = mix(facadeAlbedo, bandCol, fin);
  glassMask = paneMask * (1.0 - midLouvre * 0.5);

} else if (pat > 6.5 && pat < 7.5) {
  // === BRICK & COLUMNS: red-brown brick infill with running-bond coursing between concrete columns/beams ===
  float colX = aaBand(uFrac, 0.0, 0.11, fwU);
  float beamY = aaBand(yFrac, 0.0, 0.14, fwY);
  float winX = aaBand(uFrac, 0.26, 0.85, fwU);
  float winY = aaBand(yFrac, 0.38, 0.80, fwY);
  float course = yCoord / 0.075;
  float fwC = fwidth(course);
  float brickRow = floor(course);
  float bu = uCoord / 0.22 + mod(brickRow, 2.0) * 0.5;
  float fwB = fwidth(bu);
  float mortar = max(aaLine(fract(course), 0.0, 0.09, fwC), aaLine(fract(bu), 0.0, 0.035, fwB));
  float brickVar = 0.9 + 0.2 * facadeHash21(vec2(floor(bu), brickRow));
  vec3 brick = wallCol * mix(brickVar, 1.0, smoothstep(0.3, 0.7, fwC));
  facadeAlbedo = mix(brick, vec3(0.78, 0.75, 0.70) * lumAO, mortar * 0.55);
  facadeRough = 0.9;
  facadeAlbedo = mix(facadeAlbedo, bandCol, clamp(colX + beamY, 0.0, 1.0));
  float sill = aaBand(yFrac, 0.35, 0.38, fwY) * winX;
  facadeAlbedo = mix(facadeAlbedo, bandCol * 1.05, sill);
  float mull = aaLine(uFrac, 0.555, 0.012, fwU) * winY;
  float paneMask = clamp(winX * winY - mull, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, glassCol, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);
  facadeAlbedo = mix(facadeAlbedo, mullionCol, mull);
  glassMask = paneMask;

} else if (pat > 7.5) {
  // === PERFORATED MESH SCREEN: metal screen panels over a recessed facade, glimpses of glazing behind ===
  float panelU = uCoord / 1.2;
  float panelV = yCoord / 2.4;
  float seam = max(aaLine(fract(panelU), 0.0, 0.02, fwidth(panelU)), aaLine(fract(panelV), 0.0, 0.015, fwidth(panelV)));
  float pr = facadeHash21(vec2(floor(panelU), floor(panelV)));
  float openPanel = step(0.78, pr) * aaBand(yFrac, 0.3, 0.85, fwY);
  vec2 dotUV = vec2(uCoord, yCoord) / 0.09;
  float fwD = max(fwidth(dotUV.x), fwidth(dotUV.y));
  float dotM = 1.0 - smoothstep(0.26 - fwD, 0.26 + fwD, length(fract(dotUV) - 0.5));
  dotM = mix(dotM, 0.21, smoothstep(0.3, 0.7, fwD));
  facadeAlbedo = mix(wallCol * (0.94 + 0.1 * pr), glassCol * 0.55, dotM * 0.6);
  facadeRough = 0.5;
  facadeMetal = 0.35;
  facadeAlbedo = mix(facadeAlbedo, glassCol, openPanel);
  facadeAlbedo = mix(facadeAlbedo, bandCol * 0.8, seam);
  glassMask = clamp(openPanel + dotM * 0.25, 0.0, 1.0);

} else {
  // === SPORTS & GENERIC: Clean contemporary Singapore concrete + understated recessed glazing ===
  float floorBand = aaBand(yFrac, 0.0, 0.18, fwY);
  float winX = aaBand(uFrac, 0.12, 0.88, fwU);
  float winY = aaBand(yFrac, 0.42, 0.78, fwY);
  float mullionX = aaLine(uFrac, 0.50, 0.014, fwU) * winY;
  float seamLine = aaLine(uFrac, 0.0, 0.009, fwU) * (1.0 - winX * winY);

  facadeAlbedo = mix(wallCol, bandCol, floorBand);
  float paneMask = clamp(winX * winY - mullionX, 0.0, 1.0);
  facadeAlbedo = mix(facadeAlbedo, glassCol, paneMask);
  facadeRough = mix(facadeRough, uGlassRough, paneMask);
  facadeMetal = mix(facadeMetal, uGlassMetal, paneMask);

  facadeAlbedo = mix(facadeAlbedo, mullionCol, mullionX);
  facadeAlbedo *= (1.0 - seamLine * 0.07);

  glassMask = paneMask;
}

// Open void-deck pilotis: recessed shaded ground storey with round columns (very common at NUS)
if (pilotis) {
  float hAbove = vWallMeta.x;
  float fwH = max(fwidth(hAbove), 0.02);
  float inVoid = (1.0 - smoothstep(uFloorH * 1.05 - fwH, uFloorH * 1.05 + fwH, hAbove)) * smoothstep(-0.3, 0.1, hAbove);
  float colU = uCoord / (uBayW * 1.6);
  float column = aaLine(fract(colU), 0.0, 0.07, fwidth(colU));
  float depthGrad = mix(0.32, 0.55, clamp(hAbove / uFloorH, 0.0, 1.0));
  vec3 voidCol = mix(vec3(0.16, 0.16, 0.155) * depthGrad * 1.6 * lumAO, wallCol * 0.92, column);
  facadeAlbedo = mix(facadeAlbedo, voidCol, inVoid);
  glassMask *= (1.0 - inVoid);
  facadeRough = mix(facadeRough, 0.9, inVoid);
}

// Blend roofline parapet fascia & hillside foundation plinth smoothly over facade
vec3 plinthCol = hasOverride ? wallCol * vec3(0.74, 0.74, 0.72) : bandCol * 0.88;
vec3 parapetCol = wallCol * 1.03;
vec3 trimCol = mix(plinthCol, parapetCol, parapetMask);
facadeAlbedo = mix(facadeAlbedo, trimCol, trimMask);
facadeRough = mix(facadeRough, uWallRough, trimMask);
facadeMetal = mix(facadeMetal, uWallMetal, trimMask);
glassMask *= (1.0 - trimMask);
soffitBounce *= (1.0 - trimMask);

// === REALISTIC NIGHT INTERIOR GLOW (tasteful warm tungsten / ivory, ~28-38% lit rooms) ===
vec3 facadeEmissive = vec3(0.0);
if (uNightGlow > 0.001) {
  // Occupancy varies per building (some empty, some busy), per floor (whole dark floors, fully
  // lit lab/corridor floors) and in runs of adjacent bays (one room spans 1-3 window bays).
  float bOcc = mix(0.35, 1.7, facadeHash21(vec2(vBldgSeed * 71.3, 5.9)));
  float runW = 1.0 + floor(facadeHash21(vec2(vBldgSeed * 13.7, 2.3)) * 3.0);
  float fRand = facadeHash21(vec2(roomFloor * 2.37 + bldgCell, 9.4));
  float floorOcc = fRand < 0.22 ? 0.12 : (fRand > 0.84 ? 2.4 : 1.0);
  float runRand = facadeHash21(vec2(floor(roomCol / runW) + bldgCell, roomFloor * 1.37 + bldgCell * 0.5));
  float litP = clamp(uLitProb * bOcc * floorOcc, 0.0, 0.97);
  float isLit = step(1.0 - litP, runRand);
  // Subtle ceiling-downward interior brightness gradient
  float roomGrad = mix(0.68, 1.08, clamp((yFrac - 0.32) / 0.50, 0.0, 1.0));
  // Fully lit floors read as even corridor/lab lighting; scattered rooms vary more.
  float roomBright = mix(0.48 + 0.52 * rRand3, 0.82 + 0.18 * rRand3, step(0.84, fRand)) * roomGrad;
  // Linear warm tungsten (#ffd59a) vs soft ivory (#fff2d6) vs occasional cool study lamp
  vec3 warmTungsten = vec3(1.0, 0.67, 0.31);
  vec3 softIvory = vec3(1.0, 0.88, 0.66);
  vec3 coolStudy = vec3(0.76, 0.88, 1.0);
  vec3 roomHue = (rRand2 < uWarmProb)
    ? mix(warmTungsten, softIvory, rRand3 * 0.65)
    : mix(softIvory, coolStudy, 0.55);

  float emitStrength = uNightGlow * uEmissiveBoost * isLit * roomBright;
  facadeEmissive = roomHue * emitStrength * (glassMask * 0.72 + soffitBounce * 0.35);
}

diffuseColor.rgb = facadeAlbedo;
`;

function createFacadeMaterial(
  style: BuildingStyle,
  spec: StyleSpec,
  sharedNightGlow: { value: number },
  litProb: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: spec.wallRoughness,
    metalness: spec.wallMetalness,
  });

  // Share a single compiled WebGL program across all building styles (one variant with overrides)
  mat.customProgramCacheKey = () => (mat.defines?.USE_FACADE_OVERRIDE ? 'nus-facade-v3-ov' : 'nus-facade-v3');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStyleId = { value: spec.shaderStyle };
    shader.uniforms.uWallColor = { value: new THREE.Color(spec.wallBase) };
    shader.uniforms.uBandColor = { value: new THREE.Color(spec.wallBand) };
    shader.uniforms.uGlassColor = { value: new THREE.Color(spec.glassBase) };
    shader.uniforms.uGlassSky = { value: new THREE.Color(spec.glassSky) };
    shader.uniforms.uMullionColor = { value: new THREE.Color(spec.mullion) };
    shader.uniforms.uFloorH = { value: spec.floorH };
    shader.uniforms.uBayW = { value: spec.bayW };
    shader.uniforms.uWallRough = { value: spec.wallRoughness };
    shader.uniforms.uWallMetal = { value: spec.wallMetalness };
    shader.uniforms.uGlassRough = { value: spec.glassRoughness };
    shader.uniforms.uGlassMetal = { value: spec.glassMetalness };
    shader.uniforms.uNightGlow = sharedNightGlow;
    shader.uniforms.uEmissiveBoost = { value: spec.emissiveBoost };
    shader.uniforms.uLitProb = litProb;
    shader.uniforms.uWarmProb = { value: spec.warmProb };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vWallMeta;
varying vec4 vFacade;
varying float vBldgSeed;
attribute float aBldgSeed;
#ifdef USE_FACADE_OVERRIDE
attribute vec4 aFacade;
#endif`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 wpFacade = modelMatrix * vec4( transformed, 1.0 );
vWorldPos = wpFacade.xyz;
vWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vWallMeta = uv;
vBldgSeed = aBldgSeed;
#ifdef USE_FACADE_OVERRIDE
vFacade = aFacade;
#else
vFacade = vec4(0.0, 0.0, 0.0, -1.0);
#endif`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FACADE_PARS_FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FACADE_EVAL_FRAG}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nroughnessFactor = facadeRough;`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>\nmetalnessFactor = facadeMetal;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += facadeEmissive;`
      );
  };

  void style;
  return mat;
}

/**
 * Analytical GLSL flat-roof & NUS solar photovoltaic panel shader.
 * Renders crisp waterproof roof membrane seams, subtle concrete/gravel texture,
 * clean parapet walls, and dark blue-navy monocrystalline solar PV arrays with aluminum frames.
 */
function createFlatRoofMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  mat.customProgramCacheKey = () => 'nus-analytical-roof-v2';

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoofWorldPos;
varying vec2 vRoofUv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 wpRoof = modelMatrix * vec4( transformed, 1.0 );
vRoofWorldPos = wpRoof.xyz;
vRoofUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoofWorldPos;
varying vec2 vRoofUv;

float roofAaLine(float f, float center, float halfW, float fw) {
  float d = abs(f - center);
  d = min(d, 1.0 - d);
  float w = max(fw * 0.85, 0.0015);
  float ln = 1.0 - smoothstep(halfW - w, halfW + w, d);
  float nyquist = smoothstep(0.32, 0.70, fw);
  return mix(ln, clamp(halfW * 2.0, 0.0, 1.0), nyquist);
}

float roofHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

float roofNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(roofHash(i), roofHash(i + vec2(1.0, 0.0)), u.x),
    mix(roofHash(i + vec2(0.0, 1.0)), roofHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float roofRough = 0.88;
float roofMetal = 0.02;

if (vRoofUv.x >= 0.0) {
  // === NUS ROOFTOP SOLAR PHOTOVOLTAIC ARRAY ===
  vec2 pvGrid = vRoofUv;
  vec2 pvFrac = fract(pvGrid);
  vec2 fwPv = fwidth(pvGrid);

  // Outer silver aluminum module frame
  float frameX = roofAaLine(pvFrac.x, 0.0, 0.032, fwPv.x);
  float frameY = roofAaLine(pvFrac.y, 0.0, 0.022, fwPv.y);
  float frameMask = clamp(max(frameX, frameY), 0.0, 1.0);

  // Fine monocrystalline silicon sub-cell busbar grid (4x6 cells per module)
  vec2 cellGrid = pvGrid * vec2(4.0, 6.0);
  vec2 cellFrac = fract(cellGrid);
  vec2 fwCell = fwidth(cellGrid);
  float cellLine = clamp(max(
    roofAaLine(cellFrac.x, 0.0, 0.024, fwCell.x),
    roofAaLine(cellFrac.y, 0.0, 0.024, fwCell.y)
  ), 0.0, 1.0);

  // Subtle module-to-module silicon sheen variation
  float modTone = 0.92 + 0.16 * roofHash(floor(pvGrid) + floor(vRoofWorldPos.xz * 0.05));
  vec3 viewDirR = normalize(vViewPosition);
  float fresnelR = pow(1.0 - clamp(abs(dot(viewDirR, normalize(vNormal))), 0.0, 1.0), 2.2);

  // Dark blue-slate photovoltaic glass (linear RGB)
  vec3 pvDark = vec3(0.024, 0.042, 0.078) * modTone;
  vec3 pvSkySheen = vec3(0.085, 0.145, 0.235);
  vec3 pvCol = mix(pvDark, pvSkySheen, fresnelR * 0.55);
  pvCol = mix(pvCol, vec3(0.16, 0.22, 0.29), cellLine * 0.42);
  vec3 frameAlum = vec3(0.46, 0.50, 0.54);

  diffuseColor.rgb = mix(pvCol, frameAlum, frameMask);
  roofRough = mix(0.20, 0.42, frameMask);
  roofMetal = mix(0.36, 0.58, frameMask);

} else if (vRoofUv.x > -1.5) {
  // === FLAT ARCHITECTURAL ROOF MEMBRANE & GRAVEL TEXTURE ===
  vec2 mCoord = vRoofWorldPos.xz / 6.0;
  vec2 mFrac = fract(mCoord);
  vec2 fwM = fwidth(mCoord);
  float seam = clamp(max(
    roofAaLine(mFrac.x, 0.0, 0.012, fwM.x),
    roofAaLine(mFrac.y, 0.0, 0.012, fwM.y)
  ), 0.0, 1.0);

  // Multi-scale smooth world-space membrane/gravel tonal weathering
  float nCoarse = roofNoise(vRoofWorldPos.xz * 0.14);
  float nFine = roofNoise(vRoofWorldPos.xz * 1.15);
  float gravel = 0.94 + 0.07 * nCoarse + 0.03 * nFine;
  diffuseColor.rgb *= gravel * (1.0 - seam * 0.085);
  roofRough = 0.90;
  roofMetal = 0.02;

} else {
  // === CRISP CONCRETE PARAPET & COPING ===
  float nPar = 0.97 + 0.04 * roofNoise(vRoofWorldPos.xz * 0.8 + vRoofWorldPos.y * 0.5);
  diffuseColor.rgb *= nPar;
  roofRough = 0.82;
  roofMetal = 0.03;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nroughnessFactor = roofRough;`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>\nmetalnessFactor = roofMetal;`
      );
  };

  return mat;
}

function isStarShapedAround(
  outer: [number, number][],
  cx: number,
  cz: number
): boolean {
  // outer is oriented with signedAreaXZ < 0
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const cross = (a[0] - cx) * (b[1] - cz) - (a[1] - cz) * (b[0] - cx);
    if (cross > -0.05) return false;
  }
  return true;
}

function appendWallRing(
  batch: GeoBatch,
  ring: [number, number][],
  bottomY: number,
  groundRefY: number,
  topY: number,
  tintR: number,
  tintG: number,
  tintB: number
): void {
  const n = ring.length;

  // Grounded AO gradient (slightly darker at hillside base, sunlit brighter toward roofline)
  const aoBot = 0.78;
  const aoTop = 1.03;

  // Pass height above base (u) & depth below roofline (v) for clean plinth/parapet bands
  const metaBotU = bottomY - groundRefY;
  const metaTopU = topY - groundRefY;
  const metaBotV = topY - bottomY;
  const metaTopV = 0;

  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.04) continue;

    // For outer ring with signedAreaXZ < 0, (-dz, 0, dx) points outward
    const nx = -dz / segLen;
    const nz = dx / segLen;

    // Subtle directional facade nuance so adjacent orthogonal faces separate crisply
    const faceShade = 0.965 + 0.035 * (nx * 0.6 - nz * 0.4);
    const br = tintR * aoBot * faceShade;
    const bg = tintG * aoBot * faceShade;
    const bb = tintB * aoBot * faceShade;
    const tr = tintR * aoTop * faceShade;
    const tg = tintG * aoTop * faceShade;
    const tb = tintB * aoTop * faceShade;

    const i0 = batch.addVert(a[0], bottomY, a[1], nx, 0, nz, metaBotU, metaBotV, br, bg, bb);
    const i1 = batch.addVert(b[0], bottomY, b[1], nx, 0, nz, metaBotU, metaBotV, br, bg, bb);
    const i2 = batch.addVert(b[0], topY, b[1], nx, 0, nz, metaTopU, metaTopV, tr, tg, tb);
    const i3 = batch.addVert(a[0], topY, a[1], nx, 0, nz, metaTopU, metaTopV, tr, tg, tb);
    batch.addQuad(i0, i1, i2, i3);
  }
}

/** Scatter realistic oriented NUS rooftop solar PV arrays strictly inside flat roof polygons */
function appendRoofSolarArrays(
  roofBatch: GeoBatch,
  outer: [number, number][],
  holes: [number, number][][],
  topY: number,
  bldgId: string,
  style: BuildingStyle,
  explicitSolar: boolean
): void {
  const area = Math.abs(signedAreaXZ(outer));
  if (!explicitSolar && area < 210) return;
  if (
    !explicitSolar &&
    style !== 'academic' &&
    style !== 'utown' &&
    style !== 'rc' &&
    style !== 'glass' &&
    style !== 'sports' &&
    style !== 'transit' &&
    style !== 'landmark' &&
    style !== 'generic'
  ) {
    return;
  }

  const pvChance =
    explicitSolar
      ? 1.0
      : style === 'academic' || style === 'sports' || style === 'utown' || style === 'rc'
        ? 0.74
        : 0.48;
  if (hashStr(bldgId + '_pv') > pvChance) return;

  // Align solar rows parallel to the building's longest exterior wall
  let bestLenSq = 0;
  let dirX = 1;
  let dirZ = 0;
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const lSq = dx * dx + dz * dz;
    if (lSq > bestLenSq) {
      bestLenSq = lSq;
      const len = Math.sqrt(lSq) || 1;
      dirX = dx / len;
      dirZ = dz / len;
    }
  }
  const perpX = -dirZ;
  const perpZ = dirX;

  // Project polygon into building-aligned local frame
  let lMinU = Infinity;
  let lMaxU = -Infinity;
  let lMinV = Infinity;
  let lMaxV = -Infinity;
  for (let i = 0; i < outer.length; i++) {
    const u = outer[i][0] * dirX + outer[i][1] * dirZ;
    const v = outer[i][0] * perpX + outer[i][1] * perpZ;
    if (u < lMinU) lMinU = u;
    if (u > lMaxU) lMaxU = u;
    if (v < lMinV) lMinV = v;
    if (v > lMaxV) lMaxV = v;
  }

  const spanU = lMaxU - lMinU;
  const spanV = lMaxV - lMinV;
  if (spanU < 8.5 || spanV < 7.0) return;

  const margin = 1.65;
  const marginSq = margin * margin;
  const bankW = 4.6; // 4 PV modules wide (~1.15m each)
  const bankD = 2.0; // 1 tilted PV row deep
  const stepU = bankW + 0.85;
  const stepV = bankD + 1.15;

  const yLow = topY + 0.11;
  const yHigh = topY + 0.35;
  const tiltLen = Math.hypot(bankD, yHigh - yLow);
  const tiltRise = (yHigh - yLow) / tiltLen;
  const tiltRun = bankD / tiltLen;
  // Tilted panel upward normal (tilted slightly along -perp)
  const pNx = -perpX * tiltRise;
  const pNy = tiltRun;
  const pNz = -perpZ * tiltRise;

  const toWorld = (u: number, v: number): [number, number] => [
    u * dirX + v * perpX,
    u * dirZ + v * perpZ,
  ];

  const isInsideSafe = (wx: number, wz: number): boolean => {
    if (!pointInRingXZ(wx, wz, outer)) return false;
    if (distSqToRingXZ(wx, wz, outer) < marginSq) return false;
    for (let h = 0; h < holes.length; h++) {
      if (pointInRingXZ(wx, wz, holes[h])) return false;
      if (distSqToRingXZ(wx, wz, holes[h]) < marginSq) return false;
    }
    return true;
  };

  let bankIdx = 0;
  const maxBanks = 90;

  for (let u0 = lMinU + margin; u0 + bankW <= lMaxU - margin && bankIdx < maxBanks; u0 += stepU) {
    for (let v0 = lMinV + margin; v0 + bankD <= lMaxV - margin && bankIdx < maxBanks; v0 += stepV) {
      // Leave occasional realistic rooftop HVAC / maintenance gaps unless explicitly full solar
      if (!explicitSolar && hashStr(`${bldgId}_b_${bankIdx}`) < 0.14) {
        bankIdx++;
        continue;
      }

      const c0 = toWorld(u0, v0);
      const c1 = toWorld(u0 + bankW, v0);
      const c2 = toWorld(u0 + bankW, v0 + bankD);
      const c3 = toWorld(u0, v0 + bankD);
      const cm = toWorld(u0 + bankW * 0.5, v0 + bankD * 0.5);

      if (
        !isInsideSafe(cm[0], cm[1]) ||
        !isInsideSafe(c0[0], c0[1]) ||
        !isInsideSafe(c1[0], c1[1]) ||
        !isInsideSafe(c2[0], c2[1]) ||
        !isInsideSafe(c3[0], c3[1])
      ) {
        continue;
      }

      // Emit tilted solar panel surface (uv >= 0 signals solar PV in createFlatRoofMaterial)
      const i0 = roofBatch.addVert(c0[0], yLow, c0[1], pNx, pNy, pNz, 0, 0, 1, 1, 1);
      const i1 = roofBatch.addVert(c1[0], yLow, c1[1], pNx, pNy, pNz, 4, 0, 1, 1, 1);
      const i2 = roofBatch.addVert(c2[0], yHigh, c2[1], pNx, pNy, pNz, 4, 1, 1, 1, 1);
      const i3 = roofBatch.addVert(c3[0], yHigh, c3[1], pNx, pNy, pNz, 0, 1, 1, 1, 1);

      // Ensure upward (+Y) triangle winding
      const crossY =
        (c1[1] - c0[1]) * (c2[0] - c0[0]) - (c1[0] - c0[0]) * (c2[1] - c0[1]);
      if (crossY >= 0) {
        roofBatch.addQuad(i0, i1, i2, i3);
      } else {
        roofBatch.addQuad(i0, i3, i2, i1);
      }

      // Dark anodized racking back-skirt for grounded crispness
      const s0 = roofBatch.addVert(c3[0], topY + 0.02, c3[1], perpX, 0, perpZ, -2, 0, 0.24, 0.26, 0.29);
      const s1 = roofBatch.addVert(c2[0], topY + 0.02, c2[1], perpX, 0, perpZ, -2, 0, 0.24, 0.26, 0.29);
      const s2 = roofBatch.addVert(c2[0], yHigh, c2[1], perpX, 0, perpZ, -2, 0, 0.30, 0.33, 0.37);
      const s3 = roofBatch.addVert(c3[0], yHigh, c3[1], perpX, 0, perpZ, -2, 0, 0.30, 0.33, 0.37);
      roofBatch.addQuad(s0, s1, s2, s3);

      bankIdx++;
    }
  }
}

/** Rooftop lift-motor rooms, water-tank housings & AC condenser compounds on flat roofs */
function appendRooftopPlant(
  batch: GeoBatch,
  outer: [number, number][],
  topY: number,
  bldgId: string,
  levels: number
): void {
  const area = Math.abs(signedAreaXZ(outer));
  if (area < 260 || levels < 3) return;
  // dominant edge direction -> align plant with the building grid
  let bestLen = 0;
  let ax = 1;
  let az = 0;
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > bestLen) {
      bestLen = l;
      ax = (b[0] - a[0]) / l;
      az = (b[1] - a[1]) / l;
    }
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of outer) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  }
  let seed = hashStr(bldgId + '_plant') * 1000;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const count = Math.min(4, 1 + Math.floor(area / 900));
  let placed = 0;
  for (let attempt = 0; attempt < 40 && placed < count; attempt++) {
    const kind = placed === 0 ? 0 : rnd() < 0.55 ? 1 : 0; // 0 = plant room, 1 = AC compound
    const w = kind === 0 ? 3.5 + rnd() * 4 : 4 + rnd() * 6;
    const d = kind === 0 ? 3 + rnd() * 3 : 2.5 + rnd() * 3;
    const h = kind === 0 ? 2.8 + rnd() * 1.4 : 1.3 + rnd() * 0.4;
    const cx = minX + rnd() * (maxX - minX);
    const cz = minZ + rnd() * (maxZ - minZ);
    if (!pointInRingXZ(cx, cz, outer)) continue;
    const clear = Math.hypot(w, d) * 0.5 + 1.6;
    if (distSqToRingXZ(cx, cz, outer) < clear * clear) continue;
    const bx = -az;
    const bz = ax;
    const hw = w / 2;
    const hd = d / 2;
    const cs: [number, number][] = [
      [cx - ax * hw - bx * hd, cz - az * hw - bz * hd],
      [cx + ax * hw - bx * hd, cz + az * hw - bz * hd],
      [cx + ax * hw + bx * hd, cz + az * hw + bz * hd],
      [cx - ax * hw + bx * hd, cz - az * hw + bz * hd],
    ];
    const y0 = topY;
    const y1 = topY + h;
    const shade = 0.92 + rnd() * 0.08;
    const [r, g, bb] = kind === 0 ? [0.78 * shade, 0.77 * shade, 0.74 * shade] : [0.5 * shade, 0.52 * shade, 0.53 * shade];
    // walls (both windings so orientation never matters)
    for (let i = 0; i < 4; i++) {
      const p = cs[i];
      const q = cs[(i + 1) % 4];
      batch.addFlatTri(p[0], y0, p[1], q[0], y0, q[1], q[0], y1, q[1], r, g, bb);
      batch.addFlatTri(p[0], y0, p[1], q[0], y1, q[1], p[0], y1, p[1], r, g, bb);
      batch.addFlatTri(q[0], y0, q[1], p[0], y0, p[1], q[0], y1, q[1], r, g, bb);
      batch.addFlatTri(q[0], y1, q[1], p[0], y0, p[1], p[0], y1, p[1], r, g, bb);
    }
    // lid (slightly lighter); AC compounds get a dark grille top
    const lr = kind === 0 ? r * 1.06 : 0.22;
    const lg = kind === 0 ? g * 1.06 : 0.23;
    const lb = kind === 0 ? bb * 1.06 : 0.24;
    batch.addFlatTri(cs[0][0], y1, cs[0][1], cs[2][0], y1, cs[2][1], cs[1][0], y1, cs[1][1], lr, lg, lb);
    batch.addFlatTri(cs[0][0], y1, cs[0][1], cs[3][0], y1, cs[3][1], cs[2][0], y1, cs[2][1], lr, lg, lb);
    batch.addFlatTri(cs[0][0], y1, cs[0][1], cs[1][0], y1, cs[1][1], cs[2][0], y1, cs[2][1], lr, lg, lb);
    batch.addFlatTri(cs[0][0], y1, cs[0][1], cs[2][0], y1, cs[2][1], cs[3][0], y1, cs[3][1], lr, lg, lb);
    placed++;
  }
}

/** OSM building=roof: a thin flat canopy on slim posts, open underneath. Its height is a guess (OSM has
 *  none): head room over the highest ground, more for the big ones that cover plazas and driveways. */
function appendOpenRoof(
  batch: GeoBatch,
  colliders: ColliderBox[],
  b: BuildingDef,
  ring: [number, number][],
  maxGroundY: number,
  terrain: TerrainSystem,
  onPath: (x: number, z: number) => boolean
): void {
  const underY = maxGroundY + (Math.abs(signedAreaXZ(ring)) > 300 ? 4.6 : 3.1);
  const topY = underY + 0.25;
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  colliders.push({ id: b.id, ...box, minY: underY, maxY: topY, poly: ring, isRoof: true });

  // Both windings, so orientation never matters
  const tri = (p: number[], q: number[], r: number[], c: number): void => {
    batch.addFlatTri(p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2], c, c * 1.01, c * 1.02);
    batch.addFlatTri(q[0], q[1], q[2], p[0], p[1], p[2], r[0], r[1], r[2], c, c * 1.01, c * 1.02);
  };
  const quad = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, c: number): void => {
    tri([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], c);
    tri([x0, y0, z0], [x1, y1, z1], [x0, y1, z0], c);
  };
  for (const t of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), [])) {
    for (const [y, c] of [[topY, 0.74], [underY, 0.82]]) {
      const [p, q, r] = t.map((i) => [ring[i][0], y, ring[i][1]]);
      tri(p, q, r, c);
    }
  }

  const POST = 0.09;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    quad(ax, az, bx, bz, underY, topY, 0.36);
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 2) continue;
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const n = Math.max(1, Math.round((len - 0.8) / 6));
    for (let k = 0; k <= n; k++) {
      const s = 0.4 + ((len - 0.8) * k) / n;
      const side = pointInRingXZ(ax + ux * s - uz * 0.35, az + uz * s + ux * 0.35, ring) ? 1 : -1;
      const x = ax + ux * s - uz * 0.35 * side;
      const z = az + uz * s + ux * 0.35 * side;
      if (!pointInRingXZ(x, z, ring) || onPath(x, z)) continue;
      const y0 = terrain.getGroundHeight(x, z) - 0.3;
      quad(x - POST, z - POST, x + POST, z - POST, y0, underY, 0.3);
      quad(x + POST, z - POST, x + POST, z + POST, y0, underY, 0.3);
      quad(x + POST, z + POST, x - POST, z + POST, y0, underY, 0.3);
      quad(x - POST, z + POST, x - POST, z - POST, y0, underY, 0.3);
      colliders.push({ id: `${b.id}-post-${i}-${k}`, minX: x - POST, maxX: x + POST, minY: y0, maxY: underY, minZ: z - POST, maxZ: z + POST });
    }
  }
}

function appendFlatRoofAndParapet(
  roofBatch: GeoBatch,
  outer: [number, number][],
  holes: [number, number][][],
  topY: number,
  roofColor: THREE.Color,
  bldgId: string,
  style: BuildingStyle,
  explicitSolar: boolean
): void {
  const contour = outer.map((p) => new THREE.Vector2(p[0], p[1]));
  const holeVecs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));

  const tris = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  const allPts: [number, number][] = [...outer];
  for (let h = 0; h < holes.length; h++) {
    for (let j = 0; j < holes[h].length; j++) {
      allPts.push(holes[h][j]);
    }
  }

  const rSlab = roofColor.r * 0.94;
  const gSlab = roofColor.g * 0.94;
  const bSlab = roofColor.b * 0.94;

  // uv = (-1, 0) identifies flat waterproof roof membrane in createFlatRoofMaterial
  const baseIdx = roofBatch.vertCount;
  for (let i = 0; i < allPts.length; i++) {
    const p = allPts[i];
    roofBatch.addVert(p[0], topY, p[1], 0, 1, 0, -1, 0, rSlab, gSlab, bSlab);
  }

  for (let i = 0; i < tris.length; i++) {
    let [i0, i1, i2] = tris[i];
    const p0 = allPts[i0];
    const p1 = allPts[i1];
    const p2 = allPts[i2];
    const crossY = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
    if (crossY < 0) {
      const tmp = i1;
      i1 = i2;
      i2 = tmp;
    }
    roofBatch.addTri(baseIdx + i0, baseIdx + i1, baseIdx + i2);
  }

  // Crisp architectural parapet band around outer edge (uv = (-2, 0) = concrete parapet)
  const parapetH = 0.46;
  const pr = clamp(roofColor.r * 1.09, 0, 1);
  const pg = clamp(roofColor.g * 1.09, 0, 1);
  const pb = clamp(roofColor.b * 1.09, 0, 1);
  const prDark = roofColor.r * 0.86;
  const pgDark = roofColor.g * 0.86;
  const pbDark = roofColor.b * 0.86;

  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const ix = -nx * 0.3;
    const iz = -nz * 0.3;

    // Outer parapet face
    const o0 = roofBatch.addVert(a[0], topY, a[1], nx, 0, nz, -2, 0, prDark, pgDark, pbDark);
    const o1 = roofBatch.addVert(b[0], topY, b[1], nx, 0, nz, -2, 0, prDark, pgDark, pbDark);
    const o2 = roofBatch.addVert(b[0], topY + parapetH, b[1], nx, 0, nz, -2, 0, pr, pg, pb);
    const o3 = roofBatch.addVert(a[0], topY + parapetH, a[1], nx, 0, nz, -2, 0, pr, pg, pb);
    roofBatch.addQuad(o0, o1, o2, o3);

    // Inner parapet drop
    const in0 = roofBatch.addVert(b[0] + ix, topY, b[1] + iz, -nx, 0, -nz, -2, 0, prDark * 0.92, pgDark * 0.92, pbDark * 0.92);
    const in1 = roofBatch.addVert(a[0] + ix, topY, a[1] + iz, -nx, 0, -nz, -2, 0, prDark * 0.92, pgDark * 0.92, pbDark * 0.92);
    const in2 = roofBatch.addVert(a[0] + ix, topY + parapetH, a[1] + iz, -nx, 0, -nz, -2, 0, pr * 0.95, pg * 0.95, pb * 0.95);
    const in3 = roofBatch.addVert(b[0] + ix, topY + parapetH, b[1] + iz, -nx, 0, -nz, -2, 0, pr * 0.95, pg * 0.95, pb * 0.95);
    roofBatch.addQuad(in0, in1, in2, in3);

    // Top coping lip
    const t0 = roofBatch.addVert(a[0], topY + parapetH, a[1], 0, 1, 0, -2, 0, pr, pg, pb);
    const t1 = roofBatch.addVert(b[0], topY + parapetH, b[1], 0, 1, 0, -2, 0, pr, pg, pb);
    const t2 = roofBatch.addVert(b[0] + ix, topY + parapetH, b[1] + iz, 0, 1, 0, -2, 0, pr, pg, pb);
    const t3 = roofBatch.addVert(a[0] + ix, topY + parapetH, a[1] + iz, 0, 1, 0, -2, 0, pr, pg, pb);
    roofBatch.addQuad(t0, t1, t2, t3);
  }

  // NUS rooftop solar photovoltaic panel rows on larger flat roofs
  appendRoofSolarArrays(roofBatch, outer, holes, topY, bldgId, style, explicitSolar);
}

function appendPitchedRoof(
  pitchedBatch: GeoBatch,
  roofBatch: GeoBatch,
  outer: [number, number][],
  holes: [number, number][][],
  topY: number,
  roofType: 'hip' | 'gable' | 'dome' | 'curved',
  cx: number,
  cz: number,
  minDim: number,
  flatFallbackColor: THREE.Color,
  terracottaColor: THREE.Color,
  bldgId: string,
  style: BuildingStyle,
  explicitSolar: boolean
): void {
  if (holes.length > 0 || outer.length < 3 || outer.length > 16 || !isStarShapedAround(outer, cx, cz)) {
    appendFlatRoofAndParapet(
      roofBatch,
      outer,
      holes,
      topY,
      flatFallbackColor,
      bldgId,
      style,
      explicitSolar
    );
    return;
  }

  const pitchH = clamp(minDim * 0.22, 1.35, 3.8);
  const tr = terracottaColor.r;
  const tg = terracottaColor.g;
  const tb = terracottaColor.b;

  // Clean 2-slope gable for 4-vertex rectangular footprints
  if (roofType === 'gable' && outer.length === 4) {
    const p0 = outer[0];
    const p1 = outer[1];
    const p2 = outer[2];
    const p3 = outer[3];
    const len01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const len12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);

    // Ridge runs parallel to the longer pair of edges
    let a0: [number, number], a1: [number, number], b0: [number, number], b1: [number, number];
    if (len01 >= len12) {
      a0 = p0; a1 = p1; b0 = p2; b1 = p3;
    } else {
      a0 = p1; a1 = p2; b0 = p3; b1 = p0;
    }
    const rStartX = (a0[0] + b1[0]) * 0.5;
    const rStartZ = (a0[1] + b1[1]) * 0.5;
    const rEndX = (a1[0] + b0[0]) * 0.5;
    const rEndZ = (a1[1] + b0[1]) * 0.5;
    const rY = topY + pitchH;

    // Slope 1: a0 -> a1 -> rEnd -> rStart
    pitchedBatch.addFlatTri(a0[0], topY, a0[1], a1[0], topY, a1[1], rEndX, rY, rEndZ, tr, tg, tb);
    pitchedBatch.addFlatTri(a0[0], topY, a0[1], rEndX, rY, rEndZ, rStartX, rY, rStartZ, tr, tg, tb);
    // Slope 2: b0 -> b1 -> rStart -> rEnd
    pitchedBatch.addFlatTri(b0[0], topY, b0[1], b1[0], topY, b1[1], rStartX, rY, rStartZ, tr * 0.94, tg * 0.94, tb * 0.94);
    pitchedBatch.addFlatTri(b0[0], topY, b0[1], rStartX, rY, rStartZ, rEndX, rY, rEndZ, tr * 0.94, tg * 0.94, tb * 0.94);
    // Two gable triangular ends (in lighter wall/roof trim)
    const gr = flatFallbackColor.r;
    const gg = flatFallbackColor.g;
    const gb = flatFallbackColor.b;
    pitchedBatch.addFlatTri(a1[0], topY, a1[1], b0[0], topY, b0[1], rEndX, rY, rEndZ, gr, gg, gb);
    pitchedBatch.addFlatTri(b1[0], topY, b1[1], a0[0], topY, a0[1], rStartX, rY, rStartZ, gr, gg, gb);
    return;
  }

  if (roofType === 'dome' || roofType === 'curved') {
    const midY = topY + pitchH * 0.72;
    const apexY = topY + pitchH * 1.1;
    const n = outer.length;
    for (let i = 0; i < n; i++) {
      const a = outer[i];
      const b = outer[(i + 1) % n];
      const maX = cx + (a[0] - cx) * 0.52;
      const maZ = cz + (a[1] - cz) * 0.52;
      const mbX = cx + (b[0] - cx) * 0.52;
      const mbZ = cz + (b[1] - cz) * 0.52;
      pitchedBatch.addFlatTri(a[0], topY, a[1], b[0], topY, b[1], mbX, midY, mbZ, tr * 0.94, tg * 0.94, tb * 0.94);
      pitchedBatch.addFlatTri(a[0], topY, a[1], mbX, midY, mbZ, maX, midY, maZ, tr * 0.94, tg * 0.94, tb * 0.94);
      pitchedBatch.addFlatTri(maX, midY, maZ, mbX, midY, mbZ, cx, apexY, cz, tr * 1.04, tg * 1.04, tb * 1.04);
    }
    return;
  }

  // Hip roof (pyramidal / ridge fan to centroid)
  const apexY = topY + pitchH;
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const shade = 0.92 + 0.08 * (i % 2 === 0 ? 1 : 0);
    pitchedBatch.addFlatTri(
      a[0],
      topY,
      a[1],
      b[0],
      topY,
      b[1],
      cx,
      apexY,
      cz,
      tr * shade,
      tg * shade,
      tb * shade
    );
  }
}

/** Build batched 3D bridge decks + side railings and return walkable bridge colliders */
function buildBridges(
  roads: RoadDef[],
  terrain: TerrainSystem,
  parent: THREE.Group,
  colliders: ColliderBox[]
): void {
  const deckBatch = new GeoBatch();
  const railBatch = new GeoBatch();

  // Piers under lifted footbridge decks: at the ends and every ~14 m, never on a carriageway
  const piers: { x: number; z: number; y0: number; y1: number }[] = [];
  const carriageways = roads.filter((r) => (r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'expressway') && !r.bridge && !r.tunnel);
  const onCarriageway = (x: number, z: number): boolean => {
    for (const r of carriageways) {
      const lim = r.width / 2 + 1.2;
      for (let j = 0; j + 1 < r.pts.length; j++) {
        const [ax, az] = r.pts[j];
        const [bx, bz] = r.pts[j + 1];
        if (Math.min(ax, bx) - lim > x || Math.max(ax, bx) + lim < x || Math.min(az, bz) - lim > z || Math.max(az, bz) + lim < z) continue;
        const dx = bx - ax;
        const dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < lim) return true;
      }
    }
    return false;
  };

  const deckCol = new THREE.Color('#5e646d');
  const sideCol = new THREE.Color('#d4cfc5');
  const railCol = new THREE.Color('#e8e4da');

  for (let rIdx = 0; rIdx < roads.length; rIdx++) {
    const road = roads[rIdx];
    if (!road.bridge || road.tunnel || road.landmark || road.pts.length < 2) continue;

    // switchback legs (road_overrides.json switchback) keep their narrow leg width so side-by-side decks abut
    const halfW = road.switchback ? road.width * 0.5 : Math.max(road.width * 0.5, 1.4);
    const deckThick = BRIDGE_DECK_THICK;
    const railH = 0.95;

    const lifted = terrain.bridgePlan.decks.get(road.id);
    let pts = road.pts;
    let ys: number[] = new Array(pts.length);
    // Footpath stretches a landmark road bridge carries (bridges.ts deck.hide) are not drawn
    const hide = lifted?.hide;
    if (lifted) {
      // Footbridge over a public road: LTA 5.4 m headroom deck (bridges.ts), on piers
      pts = lifted.pts;
      ys = lifted.ys;
      let lastPier = -Infinity;
      let acc = 0;
      for (let i = 0; i < pts.length; i++) {
        if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const end = i === 0 || i === pts.length - 1;
        if (!end && acc - lastPier < 14) continue;
        if (hide?.[i]) continue;
        const [px, pz] = pts[i];
        const gY = terrain.getGroundHeight(px, pz);
        if (ys[i] - deckThick - gY < 1.2) continue;
        if (onCarriageway(px, pz)) continue;
        lastPier = acc;
        piers.push({ x: px, z: pz, y0: gY - 0.3, y1: ys[i] - deckThick });
      }
    } else {
      // Interpolate bridge elevation smoothly between endpoints while staying >= ground + 0.35m
      const startY = terrain.getGroundHeight(pts[0][0], pts[0][1]) + 0.35;
      const endY = terrain.getGroundHeight(pts[pts.length - 1][0], pts[pts.length - 1][1]) + 0.35;
      const totalSegs = Math.max(pts.length - 1, 1);

      for (let i = 0; i < pts.length; i++) {
        const t = i / totalSegs;
        const gY = terrain.getGroundHeight(pts[i][0], pts[i][1]);
        const arch = Math.sin(t * Math.PI) * 0.45;
        ys[i] = Math.max(gY + 0.35, startY + (endY - startY) * t + arch);
      }
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ya = ys[i];
      const yb = ys[i + 1];
      if (hide && (hide[i] || hide[i + 1])) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;

      const nx = (-dz / len) * halfW;
      const nz = (dx / len) * halfW;

      const aLx = a[0] + nx, aLz = a[1] + nz;
      const aRx = a[0] - nx, aRz = a[1] - nz;
      const bLx = b[0] + nx, bLz = b[1] + nz;
      const bRx = b[0] - nx, bRz = b[1] - nz;

      // Top road deck (+Y)
      const t0 = deckBatch.addVert(aLx, ya, aLz, 0, 1, 0, 0, 0, deckCol.r, deckCol.g, deckCol.b);
      const t1 = deckBatch.addVert(aRx, ya, aRz, 0, 1, 0, 1, 0, deckCol.r, deckCol.g, deckCol.b);
      const t2 = deckBatch.addVert(bRx, yb, bRz, 0, 1, 0, 1, 1, deckCol.r, deckCol.g, deckCol.b);
      const t3 = deckBatch.addVert(bLx, yb, bLz, 0, 1, 0, 0, 1, deckCol.r, deckCol.g, deckCol.b);
      deckBatch.addQuad(t0, t3, t2, t1);

      // Left girder side
      const sNx = -dz / len;
      const sNz = dx / len;
      const l0 = deckBatch.addVert(aLx, ya - deckThick, aLz, sNx, 0, sNz, 0, 0, sideCol.r, sideCol.g, sideCol.b);
      const l1 = deckBatch.addVert(bLx, yb - deckThick, bLz, sNx, 0, sNz, 1, 0, sideCol.r, sideCol.g, sideCol.b);
      const l2 = deckBatch.addVert(bLx, yb, bLz, sNx, 0, sNz, 1, 1, sideCol.r, sideCol.g, sideCol.b);
      const l3 = deckBatch.addVert(aLx, ya, aLz, sNx, 0, sNz, 0, 1, sideCol.r, sideCol.g, sideCol.b);
      deckBatch.addQuad(l0, l1, l2, l3);

      // Right girder side
      const r0 = deckBatch.addVert(bRx, yb - deckThick, bRz, -sNx, 0, -sNz, 0, 0, sideCol.r, sideCol.g, sideCol.b);
      const r1 = deckBatch.addVert(aRx, ya - deckThick, aRz, -sNx, 0, -sNz, 1, 0, sideCol.r, sideCol.g, sideCol.b);
      const r2 = deckBatch.addVert(aRx, ya, aRz, -sNx, 0, -sNz, 1, 1, sideCol.r, sideCol.g, sideCol.b);
      const r3 = deckBatch.addVert(bRx, yb, bRz, -sNx, 0, -sNz, 0, 1, sideCol.r, sideCol.g, sideCol.b);
      deckBatch.addQuad(r0, r1, r2, r3);

      // Underside
      const u0 = deckBatch.addVert(aLx, ya - deckThick, aLz, 0, -1, 0, 0, 0, sideCol.r * 0.72, sideCol.g * 0.72, sideCol.b * 0.72);
      const u1 = deckBatch.addVert(aRx, ya - deckThick, aRz, 0, -1, 0, 1, 0, sideCol.r * 0.72, sideCol.g * 0.72, sideCol.b * 0.72);
      const u2 = deckBatch.addVert(bRx, yb - deckThick, bRz, 0, -1, 0, 1, 1, sideCol.r * 0.72, sideCol.g * 0.72, sideCol.b * 0.72);
      const u3 = deckBatch.addVert(bLx, yb - deckThick, bLz, 0, -1, 0, 0, 1, sideCol.r * 0.72, sideCol.g * 0.72, sideCol.b * 0.72);
      deckBatch.addQuad(u0, u1, u2, u3);

      // Left & right bridge parapet railings
      const rl0 = railBatch.addVert(aLx, ya, aLz, sNx, 0, sNz, 0, 0, railCol.r, railCol.g, railCol.b);
      const rl1 = railBatch.addVert(bLx, yb, bLz, sNx, 0, sNz, 1, 0, railCol.r, railCol.g, railCol.b);
      const rl2 = railBatch.addVert(bLx, yb + railH, bLz, sNx, 0, sNz, 1, 1, railCol.r, railCol.g, railCol.b);
      const rl3 = railBatch.addVert(aLx, ya + railH, aLz, sNx, 0, sNz, 0, 1, railCol.r, railCol.g, railCol.b);
      railBatch.addQuad(rl0, rl1, rl2, rl3);

      const rr0 = railBatch.addVert(bRx, yb, bRz, -sNx, 0, -sNz, 0, 0, railCol.r, railCol.g, railCol.b);
      const rr1 = railBatch.addVert(aRx, ya, aRz, -sNx, 0, -sNz, 1, 0, railCol.r, railCol.g, railCol.b);
      const rr2 = railBatch.addVert(aRx, ya + railH, aRz, -sNx, 0, -sNz, 1, 1, railCol.r, railCol.g, railCol.b);
      const rr3 = railBatch.addVert(bRx, yb + railH, bRz, -sNx, 0, -sNz, 0, 1, railCol.r, railCol.g, railCol.b);
      railBatch.addQuad(rr0, rr1, rr2, rr3);

      // Walkable bridge deck collider (thin minY so you can walk under tall bridges too)
      const deckY = (ya + yb) * 0.5;
      colliders.push({
        id: `bridge_${road.id}_${i}`,
        minX: Math.min(aLx, aRx, bLx, bRx),
        maxX: Math.max(aLx, aRx, bLx, bRx),
        minY: deckY - deckThick,
        maxY: deckY,
        minZ: Math.min(aLz, aRz, bLz, bRz),
        maxZ: Math.max(aLz, aRz, bLz, bRz),
        poly: [
          [aLx, aLz],
          [aRx, aRz],
          [bRx, bRz],
          [bLx, bLz],
        ],
        isRoof: true,
        isClimbable: false,
      });
    }
  }

  // Square concrete piers (0.8 m), merged into the deck batch
  const PH = 0.4;
  for (const p of piers) {
    const c = sideCol;
    const faces: [number, number, number, number][] = [
      [1, 0, 1, -1],
      [-1, 0, -1, 1],
      [0, 1, 1, 1],
      [0, -1, -1, -1],
    ];
    for (const [nx, nz] of faces) {
      // corners of the face, counter-clockwise seen from outside
      const ox = nx * PH;
      const oz = nz * PH;
      const tx = -nz * PH;
      const tz = nx * PH;
      const v0 = deckBatch.addVert(p.x + ox - tx, p.y0, p.z + oz - tz, nx, 0, nz, 0, 0, c.r, c.g, c.b);
      const v1 = deckBatch.addVert(p.x + ox + tx, p.y0, p.z + oz + tz, nx, 0, nz, 1, 0, c.r, c.g, c.b);
      const v2 = deckBatch.addVert(p.x + ox + tx, p.y1, p.z + oz + tz, nx, 0, nz, 1, 1, c.r, c.g, c.b);
      const v3 = deckBatch.addVert(p.x + ox - tx, p.y1, p.z + oz - tz, nx, 0, nz, 0, 1, c.r, c.g, c.b);
      deckBatch.addQuad(v0, v3, v2, v1);
    }
    colliders.push({
      id: `bridge_pier_${p.x.toFixed(1)}_${p.z.toFixed(1)}`,
      minX: p.x - PH,
      maxX: p.x + PH,
      minY: p.y0,
      maxY: p.y1 - 0.05,
      minZ: p.z - PH,
      maxZ: p.z + PH,
    });
  }

  const deckGeo = deckBatch.toBufferGeometry();
  if (deckGeo) {
    const deckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.04,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.name = 'nus-bridges';
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    parent.add(deckMesh);
  }

  const railGeo = railBatch.toBufferGeometry();
  if (railGeo) {
    const railMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.name = 'nus-bridge-railings';
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    parent.add(railMesh);
  }
}

/** One end of a covered linkway that meets another linkway roof (planCoveredJoins) */
interface CoveredEndJoin {
  /** Shorten the way by this much at that end (m along the polyline) */
  trim: number;
  /** Direction of the bay end edge (unit, world xz) */
  mx: number;
  mz: number;
  /** True when the end is a branch butting another roof's eave (T junction), false for a mitred L joint */
  branch: boolean;
}

/**
 * Joins between different covered OSM ways. Two ways ending at one node (L joint / continuation)
 * get a mitred joint like an interior bend; a way ending on or inside another linkway (T junction,
 * or a third way at a node where two others continue) is trimmed back to that roof's eave and its
 * end cut parallel to it, so the roofs meet without overlapping bays.
 */
function planCoveredJoins(
  ways: { pts: [number, number][]; width: number }[],
  /** Walking-surface height of way wi at (x, z) (deck or ground), to keep lifted and grade roofs apart */
  baseAt: (wi: number, x: number, z: number) => number,
  /** "a:b" when way a's end and way b's start are the two halves of one OSM way split at a T node */
  splitPairs: Set<string> = new Set()
): Map<number, { start?: CoveredEndJoin; end?: CoveredEndJoin }> {
  const out = new Map<number, { start?: CoveredEndJoin; end?: CoveredEndJoin }>();
  const sameLevel = (a: number, b: number, x: number, z: number) => Math.abs(baseAt(a, x, z) - baseAt(b, x, z)) < 0.8;
  const set = (wi: number, atEnd: boolean, j: CoveredEndJoin) => {
    const e = out.get(wi) ?? {};
    if (atEnd) e.end = j;
    else e.start = j;
    out.set(wi, e);
  };
  interface End {
    wi: number;
    atEnd: boolean;
    x: number;
    z: number;
    /** Unit direction from the way into the node */
    ox: number;
    oz: number;
    /** Point before the node along the way */
    qx: number;
    qz: number;
  }
  const ends: End[] = [];
  for (let wi = 0; wi < ways.length; wi++) {
    const p = ways[wi].pts;
    const n = p.length;
    for (const atEnd of [false, true]) {
      const [x, z] = atEnd ? p[n - 1] : p[0];
      const [qx, qz] = atEnd ? p[n - 2] : p[1];
      const l = Math.hypot(x - qx, z - qz) || 1;
      ends.push({ wi, atEnd, x, z, ox: (x - qx) / l, oz: (z - qz) / l, qx, qz });
    }
  }
  const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const wayDist = (wi: number, x: number, z: number): number => {
    const p = ways[wi].pts;
    let best = Infinity;
    for (let i = 0; i + 1 < p.length; i++) best = Math.min(best, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]));
    return best;
  };
  interface Seg {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    w: number;
    /** a / b is the end of its way (the roof stops there) */
    aEnd: boolean;
    bEnd: boolean;
    /** The roof runs on past b by this much (a through pair's other half), else to the way end */
    bExt?: number;
  }
  const segsNear = (wi: number, x: number, z: number, r: number): Seg[] => {
    const p = ways[wi].pts;
    const segs: Seg[] = [];
    for (let i = 0; i + 1 < p.length; i++) {
      if (segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]) <= r)
        segs.push({
          ax: p[i][0],
          az: p[i][1],
          bx: p[i + 1][0],
          bz: p[i + 1][1],
          w: ways[wi].width,
          aEnd: i === 0,
          bEnd: i + 2 === p.length,
        });
    }
    return segs;
  };
  // The closest point of way wi to (x, z) is one of its ends: two ends side by side, not a T
  const nearOwnEnd = (wi: number, x: number, z: number): boolean => {
    const p = ways[wi].pts;
    const d = wayDist(wi, x, z);
    const a = p[0];
    const b = p[p.length - 1];
    return Math.hypot(x - a[0], z - a[1]) < d + 0.5 || Math.hypot(x - b[0], z - b[1]) < d + 0.5;
  };
  const wayLen = (wi: number): number => {
    const p = ways[wi].pts;
    let s = 0;
    for (let i = 0; i + 1 < p.length; i++) s += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
    return s;
  };
  // Trim a branch end back to the nearest eave of the given roof segments
  const branch = (e: End, segs: Seg[], main: number) => {
    if (!sameLevel(e.wi, main, e.x, e.z)) return;
    let best: CoveredEndJoin | null = null;
    for (const s of segs) {
      const sl = Math.hypot(s.bx - s.ax, s.bz - s.az);
      if (sl < 0.3) continue;
      const mx = (s.bx - s.ax) / sl;
      const mz = (s.bz - s.az) / sl;
      const nmx = -mz;
      const nmz = mx;
      const sP = (e.x - s.ax) * nmx + (e.z - s.az) * nmz;
      const sQ = (e.qx - s.ax) * nmx + (e.qz - s.az) * nmz;
      if (Math.abs(sQ) < s.w * 0.5) continue; // the branch runs inside / along this roof
      const side = Math.sign(sQ);
      const dn = e.ox * nmx + e.oz * nmz;
      if (side * dn > -0.3) continue; // not heading into the roof, or within ~17 deg of parallel
      const tau = (sP - (side * s.w) / 2) / dn;
      if (tau < 0.05) continue;
      // the eave crossing must lie along this segment (with a roof width of slack)
      const cx = e.x - e.ox * tau;
      const cz = e.z - e.oz * tau;
      // and the whole cut edge must stay under this roof where it stops at a way end
      const along = (cx - s.ax) * mx + (cz - s.az) * mz;
      const bw = ways[e.wi].width * 0.5;
      const half = bw / Math.abs(dn); // half the cut edge, which runs along the eave
      const lo = s.aEnd ? half - 0.3 : -s.w;
      const hi = s.bEnd ? sl - half + 0.3 : s.bExt !== undefined ? sl + s.bExt - half + 0.3 : sl + s.w;
      if (along < lo || along > hi) continue;
      if (!best || tau > best.trim) best = { trim: tau, mx, mz, branch: true };
    }
    if (best && best.trim < wayLen(e.wi) - 1.0) set(e.wi, e.atEnd, best);
  };
  const COS100 = -0.17365;
  const done = new Set<End>();
  for (const e of ends) {
    if (done.has(e)) continue;
    const cluster = ends.filter((f) => !done.has(f) && Math.hypot(f.x - e.x, f.z - e.z) < 0.3);
    for (const f of cluster) done.add(f);
    const inCluster = new Set(cluster.map((f) => f.wi));
    // Ways passing through the node (it lies on their line but is not one of their ends)
    let through = -1;
    let throughD = Infinity;
    for (let wi = 0; wi < ways.length; wi++) {
      if (inCluster.has(wi)) continue;
      const d = wayDist(wi, e.x, e.z);
      if (d < 0.3 && d < throughD) {
        through = wi;
        throughD = d;
      }
    }
    const mitre = (a: End, b: End) => {
      // a arrives at the node, b leaves it
      const ux = a.ox;
      const uz = a.oz;
      const vx = -b.ox;
      const vz = -b.oz;
      if (ux * vx + uz * vz < COS100 || !sameLevel(a.wi, b.wi, a.x, a.z)) return;
      const ex = ux + vx;
      const ez = uz + vz;
      const l = Math.hypot(ex, ez) || 1;
      // the joint edge is perpendicular to the mean direction
      const j = { trim: 0, mx: -ez / l, mz: ex / l, branch: false };
      set(a.wi, a.atEnd, j);
      set(b.wi, b.atEnd, j);
    };
    if (through >= 0) {
      const segs = segsNear(through, e.x, e.z, ways[through].width * 0.5 + 0.3);
      for (const f of cluster) branch(f, segs, through);
    } else if (cluster.length === 2 && cluster[0].wi !== cluster[1].wi) {
      mitre(cluster[0], cluster[1]);
    } else if (cluster.length >= 3) {
      // Two ends that continue straight through carry the main roof; the rest are branches
      let bestCos = 0.7071;
      let pa = -1;
      let pb = -1;
      for (let i = 0; i < cluster.length; i++)
        for (let j = 0; j < cluster.length; j++) {
          if (i === j || cluster[i].wi === cluster[j].wi) continue;
          const c = -(cluster[i].ox * cluster[j].ox + cluster[i].oz * cluster[j].oz);
          if (c > bestCos) {
            bestCos = c;
            pa = i;
            pb = j;
          }
        }
      if (pa < 0) {
        // no straight pair: the halves of the way split here keep their bend
        for (let i = 0; i < cluster.length && pa < 0; i++)
          for (let j = 0; j < cluster.length; j++) {
            if (cluster[i].atEnd && !cluster[j].atEnd && splitPairs.has(`${cluster[i].wi}:${cluster[j].wi}`)) {
              pa = i;
              pb = j;
              break;
            }
          }
      }
      if (pa < 0) continue;
      mitre(cluster[pa], cluster[pb]);
      const segs: Seg[] = [];
      for (const [k, o] of [
        [pa, pb],
        [pb, pa],
      ]) {
        const f = cluster[k];
        const g = cluster[o];
        // the pair continues through the node (b) into the other half's last segment
        segs.push({
          ax: f.qx,
          az: f.qz,
          bx: f.x,
          bz: f.z,
          w: ways[f.wi].width,
          aEnd: ways[f.wi].pts.length === 2,
          bEnd: false,
          bExt: ways[g.wi].pts.length === 2 ? Math.hypot(g.x - g.qx, g.z - g.qz) : undefined,
        });
      }
      cluster.forEach((f, i) => {
        if (i !== pa && i !== pb) branch(f, segs, cluster[pa].wi);
      });
    } else if (cluster.length === 1) {
      // A way ending inside another roof without sharing a node
      let near = -1;
      let nearD = Infinity;
      for (let wi = 0; wi < ways.length; wi++) {
        if (wi === e.wi) continue;
        const d = wayDist(wi, e.x, e.z);
        if (d < ways[wi].width * 0.5 + 0.2 && d < nearD && !nearOwnEnd(wi, e.x, e.z)) {
          near = wi;
          nearD = d;
        }
      }
      if (near >= 0) branch(e, segsNear(near, e.x, e.z, ways[near].width * 0.5 + 0.3), near);
    }
  }
  return out;
}

/** Build instanced Singapore sheltered linkways along all 'covered' roads */
function buildCoveredWalkways(
  roads: RoadDef[],
  terrain: TerrainSystem,
  parent: THREE.Group,
  inFootprint: (x: number, z: number) => boolean = () => false
): void {
  interface RoofInstance {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    len: number;
    width: number;
    /** Mitre slopes at the bay's start / end: along-way shift per metre of left offset (0 = square end) */
    k0: number;
    k1: number;
  }
  interface PillarInstance {
    x: number;
    y: number;
    z: number;
    height: number;
  }

  const roofs: RoofInstance[] = [];
  const pillars: PillarInstance[] = [];
  // NUS covered linkway style (reference: references/biz-old/ref_03.jpg, BIZ1 walkway):
  // gently curved metal roof sheet with a dark fascia/gutter on both edges, carried on
  // pairs of slim round steel columns with a cross-beam every bay.
  const step = 4.2;
  const clearance = 2.75;

  // Drop near-duplicate nodes (< 0.3 m) so every segment gets roof bays: skipping short
  // segments left gaps in the roof at tight corners.
  const ways: { road: RoadDef; pts: [number, number][]; width: number }[] = [];
  for (const road of roads) {
    if (road.kind !== 'covered' || road.tunnel || road.landmark || road.pts.length < 2) continue;
    const pts: [number, number][] = [];
    // a covered switchback (road_overrides.json switchback.roof) gets one roof over all its legs
    for (const p of road.roofPts ?? road.pts) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 0.3) pts.push([p[0], p[1]]);
    }
    if (pts.length < 2) continue;
    ways.push({ road, pts, width: clamp(Math.max(road.roofWidth ?? road.width, 2.3), 2.3, 3.8) });
  }
  const deckY = (wi: number, x: number, z: number): number => {
    const deck = terrain.bridgePlan.decks.get(ways[wi].road.id);
    if (!deck) return terrain.getGroundHeight(x, z);
    let best = Infinity;
    let y = 0;
    for (let j = 0; j + 1 < deck.pts.length; j++) {
      const [ax, az] = deck.pts[j];
      const [bx, bz] = deck.pts[j + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) {
        best = d;
        y = deck.ys[j] + (deck.ys[j + 1] - deck.ys[j]) * t;
      }
    }
    return y - 0.35;
  };
  // Split a way where another way's end lands on it (on a node or mid-segment): the T node then
  // holds three ends, and planCoveredJoins keeps the straightest pair as the through roof (which
  // may be the branch and one half, when OSM continues the run in the other way) and trims the rest.
  const splitPairs = new Set<string>();
  {
    const cuts = new Map<number, { s: number; x: number; z: number }[]>(); // s = distance along the way
    for (let wi = 0; wi < ways.length; wi++) {
      const wp = ways[wi].pts;
      for (const [x, z] of [wp[0], wp[wp.length - 1]]) {
        for (let wj = 0; wj < ways.length; wj++) {
          if (wj === wi) continue;
          const q = ways[wj].pts;
          if (Math.hypot(x - q[0][0], z - q[0][1]) < 0.6 || Math.hypot(x - q[q.length - 1][0], z - q[q.length - 1][1]) < 0.6)
            continue;
          let acc = 0;
          for (let i = 0; i + 1 < q.length; i++) {
            const dx = q[i + 1][0] - q[i][0];
            const dz = q[i + 1][1] - q[i][1];
            const l = Math.hypot(dx, dz);
            const t = Math.max(0, Math.min(1, ((x - q[i][0]) * dx + (z - q[i][1]) * dz) / (l * l || 1)));
            if (Math.hypot(x - q[i][0] - dx * t, z - q[i][1] - dz * t) < 0.3) {
              const list = cuts.get(wj) ?? [];
              list.push({ s: acc + t * l, x, z });
              cuts.set(wj, list);
              break;
            }
            acc += l;
          }
        }
      }
    }
    // Two ways crossing mid-way at one level (X junction, neither ends there; 3 at grade, all on a
    // shared OSM node): split the less straight (or shorter) one, so its halves become branches
    // trimmed to the other roof's eave instead of two roofs overlapping at the same height.
    const turnAt = (q: [number, number][], i: number, t: number): number => {
      // cos of the turn at the crossing (1 = straight): only at a node does the way bend there
      const atA = t < 0.02 && i > 0;
      const atB = t > 0.98 && i + 2 < q.length;
      if (!atA && !atB) return 1;
      const n = atA ? i : i + 1;
      const ux = q[n][0] - q[n - 1][0];
      const uz = q[n][1] - q[n - 1][1];
      const vx = q[n + 1][0] - q[n][0];
      const vz = q[n + 1][1] - q[n][1];
      return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1);
    };
    const lenOf = (q: [number, number][]) => q.reduce((acc, p, i) => (i ? acc + Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0), 0);
    for (let wi = 0; wi < ways.length; wi++) {
      const P = ways[wi].pts;
      for (let wj = wi + 1; wj < ways.length; wj++) {
        const Q = ways[wj].pts;
        const seen: [number, number][] = [];
        let accP = 0;
        for (let i = 0; i + 1 < P.length; i++) {
          const rx = P[i + 1][0] - P[i][0];
          const rz = P[i + 1][1] - P[i][1];
          const lP = Math.hypot(rx, rz);
          let accQ = 0;
          for (let k = 0; k + 1 < Q.length; k++) {
            const sx = Q[k + 1][0] - Q[k][0];
            const sz = Q[k + 1][1] - Q[k][1];
            const lQ = Math.hypot(sx, sz);
            const den = rx * sz - rz * sx;
            if (Math.abs(den) > 1e-9) {
              const ox = Q[k][0] - P[i][0];
              const oz = Q[k][1] - P[i][1];
              const t = (ox * sz - oz * sx) / den;
              const u = (ox * rz - oz * rx) / den;
              const x = P[i][0] + rx * t;
              const z = P[i][1] + rz * t;
              const farFromEnds = [P[0], P[P.length - 1], Q[0], Q[Q.length - 1]].every((e) => Math.hypot(x - e[0], z - e[1]) > 1.0);
              if (
                t >= -1e-6 &&
                t <= 1 + 1e-6 &&
                u >= -1e-6 &&
                u <= 1 + 1e-6 &&
                farFromEnds &&
                !seen.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.3) &&
                Math.abs(deckY(wi, x, z) - deckY(wj, x, z)) < 0.8
              ) {
                seen.push([x, z]);
                const cP = turnAt(P, i, t);
                const cQ = turnAt(Q, k, u);
                const splitP = cP < cQ - 0.01 || (Math.abs(cP - cQ) <= 0.01 && lenOf(P) < lenOf(Q));
                const list = cuts.get(splitP ? wi : wj) ?? [];
                list.push(splitP ? { s: accP + t * lP, x, z } : { s: accQ + u * lQ, x, z });
                cuts.set(splitP ? wi : wj, list);
              }
            }
            accQ += lQ;
          }
          accP += lP;
        }
      }
    }
    const n0 = ways.length;
    for (let wj = 0; wj < n0; wj++) {
      const list = cuts.get(wj);
      if (!list) continue;
      list.sort((a, b) => a.s - b.s);
      const src = ways[wj].pts;
      const pieces: [number, number][][] = [];
      let cur: [number, number][] = [src[0]];
      let acc = 0;
      let ci = 0;
      for (let i = 0; i + 1 < src.length; i++) {
        const l = Math.hypot(src[i + 1][0] - src[i][0], src[i + 1][1] - src[i][1]);
        while (ci < list.length && list[ci].s <= acc + l + 1e-6) {
          const c = list[ci++];
          const t = l > 0 ? (c.s - acc) / l : 0;
          const p: [number, number] = [src[i][0] + (src[i + 1][0] - src[i][0]) * t, src[i][1] + (src[i + 1][1] - src[i][1]) * t];
          const lastP = cur[cur.length - 1];
          if (Math.hypot(p[0] - lastP[0], p[1] - lastP[1]) < 0.3) continue; // at a node already passed
          cur.push(p);
          pieces.push(cur);
          cur = [p];
        }
        const nxt = src[i + 1];
        const lastP = cur[cur.length - 1];
        if (Math.hypot(nxt[0] - lastP[0], nxt[1] - lastP[1]) >= 0.3) cur.push(nxt);
        acc += l;
      }
      if (cur.length >= 2) pieces.push(cur);
      else if (pieces.length > 0) pieces[pieces.length - 1].push(src[src.length - 1]);
      if (pieces.length < 2) continue;
      let prev = wj;
      ways[wj].pts = pieces[0];
      for (let k = 1; k < pieces.length; k++) {
        ways.push({ road: ways[wj].road, pts: pieces[k], width: ways[wj].width });
        splitPairs.add(`${prev}:${ways.length - 1}`);
        prev = ways.length - 1;
      }
    }
  }
  // Roofs lying wholly under another roof at the same level (OSM duplicates such as w1089532206 /
  // w1198036794, reversed copies, and short stubs past a T node like w628773208's 2.2 m tail under
  // w647085174): drawing both stacks two sheets and two column sets in one place, so the shorter
  // is dropped. "Under" = every point of its roof (eaves and centre line, 0.5 m samples) lies within
  // the other roof's straight bays plus 0.6 m.
  {
    const SLACK = 0.6;
    const insideRoof = (o: number, x: number, z: number): boolean => {
      const p = ways[o].pts;
      const h = ways[o].width * 0.5 + SLACK;
      for (let i = 0; i + 1 < p.length; i++) {
        const dx = p[i + 1][0] - p[i][0];
        const dz = p[i + 1][1] - p[i][1];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const a = ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / l;
        const lat = Math.abs(-(x - p[i][0]) * dz + (z - p[i][1]) * dx) / l;
        if (a >= -SLACK && a <= l + SLACK && lat <= h) return true;
      }
      return false;
    };
    const lens = ways.map((w) => w.pts.reduce((acc, p, i) => (i ? acc + Math.hypot(p[0] - w.pts[i - 1][0], p[1] - w.pts[i - 1][1]) : 0), 0));
    const order = ways.map((_, i) => i).sort((a, b) => lens[a] - lens[b]);
    const dropped = new Set<number>();
    for (const wi of order) {
      const p = ways[wi].pts;
      const h = ways[wi].width * 0.5;
      const samples: [number, number][] = [];
      for (let i = 0; i + 1 < p.length; i++) {
        const dx = p[i + 1][0] - p[i][0];
        const dz = p[i + 1][1] - p[i][1];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const nx = -dz / l;
        const nz = dx / l;
        const n = Math.max(1, Math.floor(l / 0.5));
        for (let k = 0; k <= n; k++) {
          const x = p[i][0] + (dx * k) / n;
          const z = p[i][1] + (dz * k) / n;
          for (const s of [-1, 0, 1]) samples.push([x + nx * h * s, z + nz * h * s]);
        }
      }
      for (let o = 0; o < ways.length; o++) {
        if (o === wi || dropped.has(o)) continue;
        if (!samples.every(([x, z]) => insideRoof(o, x, z))) continue;
        if (!p.every(([x, z]) => Math.abs(deckY(wi, x, z) - deckY(o, x, z)) < 0.8)) continue;
        dropped.add(wi);
        break;
      }
    }
    if (dropped.size > 0) {
      const remap = new Map<number, number>();
      const kept: typeof ways = [];
      ways.forEach((w, i) => {
        if (dropped.has(i)) return;
        remap.set(i, kept.length);
        kept.push(w);
      });
      const pairs = [...splitPairs];
      splitPairs.clear();
      for (const pr of pairs) {
        const [a, b] = pr.split(':').map(Number);
        const ra = remap.get(a);
        const rb = remap.get(b);
        if (ra !== undefined && rb !== undefined) splitPairs.add(`${ra}:${rb}`);
      }
      ways.length = 0;
      ways.push(...kept);
    }
  }
  const joins = planCoveredJoins(ways, deckY, splitPairs);
  // Pillars of a branch's end bay (T junction): dropped below if they double up with the other roof's
  const junctionPillars = new Set<PillarInstance>();
  const pillarWay = new Map<PillarInstance, number>();
  /** Trimmed branch ends: the walking path runs on from (x, z) along (dx, dz) under the other roof */
  const openings: { wi: number; x: number; z: number; dx: number; dz: number; half: number }[] = [];

  for (let wi = 0; wi < ways.length; wi++) {
    const { road, width } = ways[wi];
    const pts = ways[wi].pts.map((p) => [p[0], p[1]] as [number, number]);
    const join = joins.get(wi);
    // Trim a branch end back to the other roof's eave
    const trimEnd = (atEnd: boolean, d: number): boolean => {
      let left = d;
      while (left > 0 && pts.length >= 2) {
        const i0 = atEnd ? pts.length - 1 : 0;
        const i1 = atEnd ? pts.length - 2 : 1;
        const l = Math.hypot(pts[i0][0] - pts[i1][0], pts[i0][1] - pts[i1][1]);
        if (left < l - 0.3) {
          const t = left / l;
          pts[i0] = [pts[i0][0] + (pts[i1][0] - pts[i0][0]) * t, pts[i0][1] + (pts[i1][1] - pts[i0][1]) * t];
          return true;
        }
        if (pts.length <= 2) return false;
        pts.splice(i0, 1);
        left -= l;
      }
      return true;
    };
    if (join?.start && join.start.trim > 0 && !trimEnd(false, join.start.trim)) join.start = undefined;
    if (join?.end && join.end.trim > 0 && !trimEnd(true, join.end.trim)) join.end = undefined;
    // Where a branch opens into the other roof, that roof's columns must not stand in its path
    for (const atEnd of [false, true]) {
      const j = atEnd ? join?.end : join?.start;
      if (!j?.branch) continue;
      const p0 = atEnd ? pts[pts.length - 1] : pts[0];
      const p1 = atEnd ? pts[pts.length - 2] : pts[1];
      const l = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1;
      openings.push({ wi, x: p0[0], z: p0[1], dx: (p0[0] - p1[0]) / l, dz: (p0[1] - p1[1]) / l, half: width * 0.5 });
    }
    const colOff = width * 0.5 - 0.22;
    // Lifted footbridge (bridges.ts): the roof rides the deck, columns stand on it
    const deck = terrain.bridgePlan.decks.get(road.id);
    let hidden = false;
    const deckAt = (x: number, z: number): number | null => {
      if (!deck) return null;
      let best = Infinity;
      let y = 0;
      hidden = false;
      for (let j = 0; j + 1 < deck.pts.length; j++) {
        const [ax, az] = deck.pts[j];
        const [bx, bz] = deck.pts[j + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < best) {
          best = d;
          y = deck.ys[j] + (deck.ys[j + 1] - deck.ys[j]) * t;
          hidden = !!(deck.hide && (deck.hide[j] || deck.hide[j + 1]));
        }
      }
      return y;
    };
    const baseY = (x: number, z: number): number => {
      const d = deckAt(x, z);
      return d === null ? terrain.getGroundHeight(x, z) : d - 0.35;
    };

    // Mitre slope at each interior node: the bays on either side end on the bisector of the turn
    // instead of square, so the roof has no notch on the outside / overlap on the inside of a bend.
    // A point at left offset s on a bay end shifts s * k along the bay (k = (m.u) / (m.n), m the
    // bisector normal). Real linkways are straight bays with mitred joints (OSM nodes mark the
    // bends), so the polyline is not filleted. Turns over 100 deg keep square ends.
    const segDir = (i: number): [number, number] => {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      return [(pts[i + 1][0] - pts[i][0]) / l, (pts[i + 1][1] - pts[i][1]) / l];
    };
    const kIn: number[] = new Array(pts.length).fill(0); // for the bay ending at node i
    const kOut: number[] = new Array(pts.length).fill(0); // for the bay starting at node i
    for (let i = 1; i < pts.length - 1; i++) {
      const [ux, uz] = segDir(i - 1);
      const [vx, vz] = segDir(i);
      const cosT = ux * vx + uz * vz;
      if (cosT > 0.99863 || cosT < -0.17365) continue; // < 3 deg or > 100 deg
      let mx = -uz - vz;
      let mz = ux + vx;
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml;
      mz /= ml;
      kIn[i] = (mx * ux + mz * uz) / (mx * -uz + mz * ux);
      kOut[i] = (mx * vx + mz * vz) / (mx * -vz + mz * vx);
    }
    // Ends joined to another way's roof (planCoveredJoins): same mitre formula with the joint edge
    const endK = (j: CoveredEndJoin, ux: number, uz: number): number => {
      const den = j.mx * -uz + j.mz * ux;
      const k = Math.abs(den) < 0.2 ? 0 : (j.mx * ux + j.mz * uz) / den;
      return Math.abs(k) < 0.03 ? 0 : k; // straight-through joints stay square (instanced)
    };
    const last = pts.length - 1;
    if (join?.start) {
      const [vx, vz] = segDir(0);
      kOut[0] = endK(join.start, vx, vz);
    }
    if (join?.end) {
      const [ux, uz] = segDir(last - 1);
      kIn[last] = endK(join.end, ux, uz);
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);

      const yaw = Math.atan2(dx, dz);
      const count = Math.max(1, Math.round(segLen / step));
      const pieceLen = segLen / count;
      const nx = -dz / segLen;
      const nz = dx / segLen;
      // Keep a mitre within the bay: its shift at the eave (width / 2) stays under 45% of the bay
      const kCap = (0.45 * pieceLen) / (width * 0.5);
      const capK = (k: number) => Math.max(-kCap, Math.min(kCap, k));

      for (let k = 0; k < count; k++) {
        const t0 = k / count;
        const t1 = (k + 1) / count;
        const tm = (t0 + t1) * 0.5;
        const xm = a[0] + dx * tm;
        const zm = a[1] + dz * tm;

        // A landmark road bridge's own canopy covers this stretch (bridges.ts deck.hide)
        baseY(xm, zm);
        if (hidden) continue;
        const y0 = baseY(a[0] + dx * t0, a[1] + dz * t0);
        const y1 = baseY(a[0] + dx * t1, a[1] + dz * t1);
        const ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, pieceLen);
        const roofY = ym + clearance;

        roofs.push({
          x: xm,
          y: roofY,
          z: zm,
          yaw,
          pitch,
          len: pieceLen + 0.06,
          width,
          k0: k === 0 ? capK(kOut[i]) : 0,
          k1: k === count - 1 ? capK(kIn[i + 1]) : 0,
        });

        // Paired columns at mid-bay (under the cross-beam), one each side
        for (let side = -1; side <= 1; side += 2) {
          const px = xm + nx * colOff * side;
          const pz = zm + nz * colOff * side;
          const pgY = deck ? ym + 0.3 : terrain.getGroundHeight(px, pz) - 0.3;
          const pl = { x: px, y: pgY, z: pz, height: roofY - pgY };
          pillars.push(pl);
          pillarWay.set(pl, wi);
          const branchEnd =
            (i === 0 && k === 0 && join?.start?.branch) || (i === last - 1 && k === count - 1 && join?.end?.branch);
          if (branchEnd) junctionPillars.add(pl);
        }
      }
    }
  }
  // A branch's end-bay columns that stand under the other roof or within 0.9 m of one of its
  // columns are doubled: the other roof's eave carries the branch's end there.
  // Columns of the other roof standing in a branch's opening (mid-bay pairs land anywhere along the
  // eave): dropped, the bay's other column and the cross-beam carry it (real T joints put the
  // columns at the corners of the opening; their exact spacing is not sourced).
  if (openings.length > 0) {
    const inOpening = new Set<PillarInstance>();
    for (const p of pillars) {
      const own = pillarWay.get(p) ?? -1;
      for (const o of openings) {
        if (o.wi === own) continue;
        const ax = (p.x - o.x) * o.dx + (p.z - o.z) * o.dz;
        const lat = Math.abs(-(p.x - o.x) * o.dz + (p.z - o.z) * o.dx);
        if (ax > -0.4 && ax < 1.2 && lat < o.half - 0.1) {
          inOpening.add(p);
          break;
        }
      }
    }
    if (inOpening.size > 0) {
      const kept = pillars.filter((p) => !inOpening.has(p));
      pillars.length = 0;
      pillars.push(...kept);
    }
  }
  if (junctionPillars.size > 0) {
    const underRoof = (p: PillarInstance, own: number): boolean => {
      for (let wj = 0; wj < ways.length; wj++) {
        if (wj === own) continue;
        const q = ways[wj].pts;
        for (let i = 0; i + 1 < q.length; i++) {
          const dx = q[i + 1][0] - q[i][0];
          const dz = q[i + 1][1] - q[i][1];
          const l2 = dx * dx + dz * dz || 1;
          const t = ((p.x - q[i][0]) * dx + (p.z - q[i][1]) * dz) / l2;
          if (t < 0 || t > 1) continue;
          if (Math.hypot(p.x - q[i][0] - dx * t, p.z - q[i][1] - dz * t) < ways[wj].width * 0.5) return true;
        }
      }
      return false;
    };
    const drop = new Set<PillarInstance>();
    for (const p of junctionPillars) {
      const own = pillarWay.get(p) ?? -1;
      if (underRoof(p, own)) {
        drop.add(p);
        continue;
      }
      for (const o of pillars) {
        if (o === p || drop.has(o) || pillarWay.get(o) === own) continue;
        if (Math.abs(o.x - p.x) < 0.9 && Math.abs(o.z - p.z) < 0.9 && Math.hypot(o.x - p.x, o.z - p.z) < 0.9) {
          drop.add(p);
          break;
        }
      }
    }
    if (drop.size > 0) {
      const kept = pillars.filter((p) => !drop.has(p));
      pillars.length = 0;
      pillars.push(...kept);
    }
  }

  // Covered OSM steps (covered=yes): the same roof, but in short level bays that step with the
  // treads (each bay clears the highest tread / ground under it), since one sloped sheet over a
  // flight with landings would dip into the head room. The real roofs' form (stepped vs sloped)
  // is not sourced: low confidence. Skips bridges (deck steps), tunnels, escalators, indoor /
  // underground ways and ways mostly inside a building footprint (indoor stairs).
  const STEP_BAY = 2.4;
  for (const road of roads) {
    if (road.kind !== 'steps' || !road.covered || road.pts.length < 2) continue;
    if (road.bridge || road.tunnel || road.landmark || road.conveying || road.indoor || road.underground) continue;
    if (mostlyInside(road.pts, inFootprint)) continue;
    // a covered switchback / dogleg stair (road_overrides.json switchback.roof) gets one roof over all
    // its legs, clearing the highest tread across its whole width (a stair core's roof)
    const rp = road.roofPts ?? road.pts;
    const width = clamp(Math.max(road.roofWidth ?? road.width, 2.3), 2.3, 3.8);
    const lat = road.roofPts ? [-0.5, -0.25, 0, 0.25, 0.5] : [0];
    const colOff = width * 0.5 - 0.22;
    for (let i = 0; i < rp.length - 1; i++) {
      const a = rp[i];
      const b = rp[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.6) continue;
      const yaw = Math.atan2(dx, dz);
      const count = Math.max(1, Math.round(segLen / STEP_BAY));
      const pieceLen = segLen / count;
      const nx = -dz / segLen;
      const nz = dx / segLen;
      for (let k = 0; k < count; k++) {
        const t0 = k / count;
        const t1 = (k + 1) / count;
        const tm = (t0 + t1) * 0.5;
        const xm = a[0] + dx * tm;
        const zm = a[1] + dz * tm;
        let top = -Infinity;
        for (let j = 0; j <= 6; j++) {
          const t = t0 + ((t1 - t0) * j) / 6;
          for (const f of lat) top = Math.max(top, terrain.getGroundHeight(a[0] + dx * t + nx * width * f, a[1] + dz * t + nz * width * f));
        }
        const roofY = top + clearance;
        roofs.push({ x: xm, y: roofY, z: zm, yaw, pitch: 0, len: pieceLen + 0.06, width, k0: 0, k1: 0 });
        if (k % 2 === 0 || k === count - 1) {
          for (let side = -1; side <= 1; side += 2) {
            const px = xm + nx * colOff * side;
            const pz = zm + nz * colOff * side;
            const pgY = terrain.getGroundHeight(px, pz) - 0.3;
            pillars.push({ x: px, y: pgY, z: pz, height: roofY - pgY });
          }
        }
      }
    }
  }

  if (roofs.length === 0) return;

  // Unit cross-section (x in [-0.5,0.5] scaled by walkway width; y in metres; z scaled by bay length).
  const RISE = 0.26; // arc rise of the curved sheet
  const SHEET = 0.035;
  const arc = (u: number) => RISE * (1 - 4 * u * u);
  const sheetShape = new THREE.Shape();
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const u = -0.5 + i / N;
    if (i === 0) sheetShape.moveTo(u, arc(u) + SHEET);
    else sheetShape.lineTo(u, arc(u) + SHEET);
  }
  for (let i = N; i >= 0; i--) {
    const u = -0.5 + i / N;
    sheetShape.lineTo(u, arc(u));
  }
  sheetShape.closePath();
  const sheetGeo = new THREE.ExtrudeGeometry(sheetShape, { depth: 1, bevelEnabled: false, curveSegments: 1 });
  sheetGeo.translate(0, 0, -0.5);

  // Fascia / gutter channels along both eaves
  const gutterL = new THREE.BoxGeometry(0.045, 0.16, 1);
  gutterL.translate(-0.5, 0.02, 0);
  const gutterR = new THREE.BoxGeometry(0.045, 0.16, 1);
  gutterR.translate(0.5, 0.02, 0);
  // Cross-beam spanning the paired columns at mid-bay (thin in z: ~0.1 m on a 4.2 m bay)
  const beam = new THREE.BoxGeometry(1, 0.12, 0.024);
  beam.translate(0, -0.05, 0);

  const roofGeo = mergePartsToColoredGeometry([
    { geo: sheetGeo, color: '#b9bec2', topColor: '#d9dcdc' },
    { geo: gutterL, color: '#3b4148' },
    { geo: gutterR, color: '#3b4148' },
    { geo: beam, color: '#454c54' },
  ]);

  const canopyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });

  // Square-ended bays stay instanced; bays with a mitred end (next to a bend) are baked into
  // one world-space mesh, since an instance matrix cannot taper the two ends differently.
  const square = roofs.filter((r) => r.k0 === 0 && r.k1 === 0);
  const mitred = roofs.filter((r) => r.k0 !== 0 || r.k1 !== 0);
  const dummy = new THREE.Object3D();
  if (square.length > 0) {
    const roofMesh = new THREE.InstancedMesh(roofGeo, canopyMat, square.length);
    roofMesh.name = 'nus-covered-walkway-roofs';
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    for (let i = 0; i < square.length; i++) {
      const r = square[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.rotateX(-r.pitch);
      dummy.scale.set(r.width, 1, r.len);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);
    }
    roofMesh.instanceMatrix.needsUpdate = true;
    parent.add(splitInstanced(roofMesh));
  }
  if (mitred.length > 0) {
    const uPos = roofGeo.getAttribute('position');
    const uNorm = roofGeo.getAttribute('normal');
    const uCol = roofGeo.getAttribute('color');
    const uIdx = roofGeo.getIndex();
    const nv = uPos.count;
    const pos = new Float32Array(mitred.length * nv * 3);
    const nor = new Float32Array(mitred.length * nv * 3);
    const col = new Float32Array(mitred.length * nv * 3);
    const idxCount = uIdx ? uIdx.count : nv;
    const idx = new Uint32Array(mitred.length * idxCount);
    const v = new THREE.Vector3();
    const nrm = new THREE.Matrix3();
    for (let m = 0; m < mitred.length; m++) {
      const r = mitred[m];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.rotateX(-r.pitch);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      nrm.getNormalMatrix(dummy.matrix);
      for (let j = 0; j < nv; j++) {
        const lx = uPos.getX(j) * r.width;
        const lz = uPos.getZ(j);
        // Local +x is the walkway's right side, so the left offset is -lx; shear the end by |2z|
        const k = lz > 0 ? r.k1 : r.k0;
        v.set(lx, uPos.getY(j), lz * r.len - lx * k * Math.abs(2 * lz)).applyMatrix4(dummy.matrix);
        const o = (m * nv + j) * 3;
        pos[o] = v.x;
        pos[o + 1] = v.y;
        pos[o + 2] = v.z;
        v.set(uNorm.getX(j), uNorm.getY(j), uNorm.getZ(j)).applyMatrix3(nrm).normalize();
        nor[o] = v.x;
        nor[o + 1] = v.y;
        nor[o + 2] = v.z;
        col[o] = uCol.getX(j);
        col[o + 1] = uCol.getY(j);
        col[o + 2] = uCol.getZ(j);
      }
      for (let j = 0; j < idxCount; j++) idx[m * idxCount + j] = m * nv + (uIdx ? uIdx.getX(j) : j);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, canopyMat);
    mesh.name = 'nus-covered-walkway-roofs-mitred';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(splitMesh(mesh));
  }

  // Slim round dark steel columns (~120 mm CHS)
  const pillarGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 10);
  pillarGeo.translate(0, 0.5, 0);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#3f464e',
    roughness: 0.45,
    metalness: 0.45,
  });

  const pillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, pillars.length);
  pillarMesh.name = 'nus-covered-walkway-pillars';
  pillarMesh.castShadow = true;
  pillarMesh.receiveShadow = true;

  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, Math.max(p.height, 1.5), 1);
    dummy.updateMatrix();
    pillarMesh.setMatrixAt(i, dummy.matrix);
  }
  pillarMesh.instanceMatrix.needsUpdate = true;
  parent.add(splitInstanced(pillarMesh));
}

/** Merge several BufferGeometries (each colored with a uniform/vertical gradient) into one indexed BufferGeometry */
function mergePartsToColoredGeometry(
  parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[]
): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const cBot = new THREE.Color();
  const cTop = new THREE.Color();
  const cTmp = new THREE.Color();

  for (let p = 0; p < parts.length; p++) {
    const { geo, color, topColor } = parts[p];
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const minY = bb.min.y;
    const spanY = Math.max(bb.max.y - bb.min.y, 1e-4);

    cBot.set(color);
    cTop.set(topColor ?? color);

    const pAttr = geo.getAttribute('position');
    const nAttr = geo.getAttribute('normal');
    const base = pos.length / 3;

    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i);
      const y = pAttr.getY(i);
      const z = pAttr.getZ(i);
      pos.push(x, y, z);
      norm.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));

      const t = clamp((y - minY) / spanY, 0, 1);
      // Soft S-curve vertical canopy gradient (deep shade underside -> sunlit crown top)
      const s = t * t * (3 - 2 * t);
      cTmp.copy(cBot).lerp(cTop, s);
      col.push(cTmp.r, cTmp.g, cTmp.b);
    }

    const index = geo.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i++) {
        idx.push(base + index.getX(i));
      }
    } else {
      for (let i = 0; i < pAttr.count; i++) {
        idx.push(base + i);
      }
    }
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  merged.setIndex(idx);
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Create a smooth organic botanical canopy lobe from IcosahedronGeometry(radius, 2)
 * with continuous analytical smooth normals (zero flat-shading facets!) and subtle natural undulation.
 */
/** Detail reduction applied while generating mid-LOD tree geometry */
let TREE_LOD_REDUCTION = 0;

function makeOrganicCanopyLobe(
  radius: number,
  detail: number,
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number,
  seed: number,
  flattenUnder = 0.25
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, Math.max(0, detail - TREE_LOD_REDUCTION));
  const pAttr = geo.getAttribute('position');
  const nAttr = geo.getAttribute('normal');

  const evalPos = (ux: number, uy: number, uz: number, out: [number, number, number]): void => {
    // Smooth low-frequency botanical crown undulation
    const w1 = Math.sin(ux * 3.1 + seed) * Math.cos(uz * 2.9 - seed * 0.7);
    const w2 = Math.sin((ux + uz) * 4.4 + seed * 1.9) * Math.sin(uy * 3.5 + seed * 0.4);
    const disp = 1.0 + 0.075 * w1 + 0.042 * w2;
    // Gently flatten underside of tropical umbrella/broadleaf crowns
    const yScale = uy < 0 ? sy * (1.0 - flattenUnder * (-uy)) : sy;
    out[0] = ux * radius * sx * disp;
    out[1] = uy * radius * yScale * disp;
    out[2] = uz * radius * sz * disp;
  };

  const p0: [number, number, number] = [0, 0, 0];
  const p1: [number, number, number] = [0, 0, 0];
  const p2: [number, number, number] = [0, 0, 0];
  const eps = 0.025;

  for (let i = 0; i < pAttr.count; i++) {
    const ux = pAttr.getX(i);
    const uy = pAttr.getY(i);
    const uz = pAttr.getZ(i);
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const dx = ux / uLen;
    const dy = uy / uLen;
    const dz = uz / uLen;

    evalPos(dx, dy, dz, p0);

    // Orthonormal spherical tangent basis for continuous C-infinity smooth normals
    const rx = Math.abs(dy) < 0.9 ? 0 : 1;
    const ry = Math.abs(dy) < 0.9 ? 1 : 0;
    const rz = 0;
    let e1x = ry * dz - rz * dy;
    let e1y = rz * dx - rx * dz;
    let e1z = rx * dy - ry * dx;
    const e1Len = Math.hypot(e1x, e1y, e1z) || 1;
    e1x /= e1Len;
    e1y /= e1Len;
    e1z /= e1Len;

    const e2x = dy * e1z - dz * e1y;
    const e2y = dz * e1x - dx * e1z;
    const e2z = dx * e1y - dy * e1x;

    let q1x = dx + eps * e1x;
    let q1y = dy + eps * e1y;
    let q1z = dz + eps * e1z;
    const q1L = Math.hypot(q1x, q1y, q1z) || 1;
    evalPos(q1x / q1L, q1y / q1L, q1z / q1L, p1);

    let q2x = dx + eps * e2x;
    let q2y = dy + eps * e2y;
    let q2z = dz + eps * e2z;
    const q2L = Math.hypot(q2x, q2y, q2z) || 1;
    evalPos(q2x / q2L, q2y / q2L, q2z / q2L, p2);

    const v1x = p1[0] - p0[0];
    const v1y = p1[1] - p0[1];
    const v1z = p1[2] - p0[2];
    const v2x = p2[0] - p0[0];
    const v2y = p2[1] - p0[1];
    const v2z = p2[2] - p0[2];

    let nx = v1y * v2z - v1z * v2y;
    let ny = v1z * v2x - v1x * v2z;
    let nz = v1x * v2y - v1y * v2x;
    if (nx * dx + ny * dy + nz * dz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    // Slight upward canopy dome normal softness for lush sunlit rainforest foliage
    ny += 0.12 * Math.hypot(nx, ny, nz);
    const nLen = Math.hypot(nx, ny, nz) || 1;

    pAttr.setXYZ(i, p0[0] + tx, p0[1] + ty, p0[2] + tz);
    nAttr.setXYZ(i, nx / nLen, ny / nLen, nz / nLen);
  }

  return geo;
}

/** Create a smooth gracefully arching tropical palm frond blade */
function makeArchingPalmFrond(angle: number, length: number, droop: number, crownX: number, crownY: number): THREE.BufferGeometry {
  const segs = 6;
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Parabolic graceful arch: rises then droops smoothly toward frond tip
    const r = t * length;
    const y = Math.sin(t * Math.PI * 0.72) * 0.28 - t * t * droop;
    // Tapered leaf blade width: slender at stem, full mid-blade, sharp tip
    const halfW = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.19;
    const ridgeY = halfW * 0.32;

    const cx = crownX + sinA * r;
    const cz = cosA * r;
    const px = cosA * halfW;
    const pz = -sinA * halfW;

    // 3 vertices per cross-section: left edge, center raised rib, right edge (gives crisp 3D leaf fold)
    pos.push(cx - px, crownY + y - ridgeY * 0.4, cz - pz);
    pos.push(cx, crownY + y + ridgeY, cz);
    pos.push(cx + px, crownY + y - ridgeY * 0.4, cz + pz);

    // Smooth outward/upward leaf normals
    norm.push(-cosA * 0.45, 0.88, sinA * 0.45);
    norm.push(0, 1, 0);
    norm.push(cosA * 0.45, 0.88, -sinA * 0.45);

    if (i < segs) {
      const a = i * 3;
      const b = (i + 1) * 3;
      // Top surface
      idx.push(a, a + 1, b + 1, a, b + 1, b);
      idx.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
      // Underside surface so frond is visible from street level looking up
      idx.push(a, b + 1, a + 1, a, b, b + 1);
      idx.push(a + 1, b + 2, a + 2, a + 1, b + 1, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  return geo;
}

function makeSpeciesGeometries(species: number): {
  trunk: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
} {
  // Normalized to roughly 1-unit canopy radius; scaled per tree by radius
  switch (species) {
    case 0: {
      // Singapore Rain Tree (Samanea saman): smooth wide umbrella parasol canopy + branching dark trunk
      const tMain = new THREE.CylinderGeometry(0.11, 0.21, 1.08, 8);
      tMain.translate(0, 0.52, 0);

      const boughs: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [
        { geo: tMain, color: '#423125', topColor: '#5b4636' },
      ];
      const boughAngles = [0.2, 1.8, 3.4, 5.0];
      for (let i = 0; i < boughAngles.length; i++) {
        const br = new THREE.CylinderGeometry(0.055, 0.098, 0.68, 6);
        br.translate(0, 0.34, 0);
        br.rotateZ(0.56);
        br.rotateY(boughAngles[i]);
        br.translate(0, 0.86, 0);
        boughs.push({ geo: br, color: '#4f3b2c', topColor: '#614a39' });
      }
      const trunk = mergePartsToColoredGeometry(boughs);

      // Smooth multi-lobe organic parasol umbrella crown (IcosahedronGeometry detail=2)
      const puffs: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      puffs.push({
        geo: makeOrganicCanopyLobe(0.84, 2, 1.24, 0.43, 1.24, 0, 1.56, 0, 1.1, 0.34),
        color: '#205629',
        topColor: '#5c973d',
      });

      const ringAngles = [0.1, 1.35, 2.6, 3.85, 5.1];
      for (let i = 0; i < ringAngles.length; i++) {
        const ang = ringAngles[i];
        const rDist = 0.64 + (i % 2) * 0.06;
        puffs.push({
          geo: makeOrganicCanopyLobe(
            0.56,
            2,
            1.14,
            0.40,
            1.06,
            Math.cos(ang) * rDist,
            1.39 + (i % 2) * 0.07,
            Math.sin(ang) * rDist,
            2.3 + i * 1.7,
            0.38
          ),
          color: i % 2 === 0 ? '#1d4f25' : '#245c2c',
          topColor: i % 2 === 0 ? '#558e39' : '#659e41',
        });
      }
      const foliage = mergePartsToColoredGeometry(puffs);
      return { trunk, foliage };
    }

    case 1: {
      // Tropical Palm: graceful curved ringed trunk + 9 arching multi-segment palm fronds + coconuts
      const trunkParts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const segs = 7;
      for (let s = 0; s < segs; s++) {
        const t = s / segs;
        const rBot = 0.115 - t * 0.042;
        const rTop = 0.11 - (t + 1 / segs) * 0.042;
        const seg = new THREE.CylinderGeometry(rTop, rBot, 0.36, 8);
        seg.rotateZ(0.09 - t * 0.06);
        seg.translate(Math.sin(t * 1.35) * 0.17, 0.17 + s * 0.32, 0);
        trunkParts.push({
          geo: seg,
          color: s % 2 === 0 ? '#745c47' : '#856b53',
          topColor: '#8f755d',
        });
      }
      const trunk = mergePartsToColoredGeometry(trunkParts);

      const crownX = Math.sin(1.35) * 0.17;
      const crownY = 2.32;
      const frondParts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];

      // Coconuts tucked under crown
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2;
        const nut = new THREE.IcosahedronGeometry(0.082, 1);
        nut.translate(crownX + Math.cos(ang) * 0.1, crownY - 0.09, Math.sin(ang) * 0.1);
        frondParts.push({ geo: nut, color: '#65452a', topColor: '#7a5636' });
      }

      // 9 graceful arching palm fronds (lower outer ring + upper sunlit inner ring)
      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2 + (f % 2) * 0.14;
        const isUpper = f % 3 === 0;
        const len = isUpper ? 0.96 : 1.18;
        const droop = isUpper ? 0.24 : 0.48;
        const frondGeo = makeArchingPalmFrond(ang, len, droop, crownX, crownY + (isUpper ? 0.06 : 0));
        frondParts.push({
          geo: frondGeo,
          color: isUpper ? '#317630' : '#266528',
          topColor: isUpper ? '#6db344' : '#589c3b',
        });
      }
      const foliage = mergePartsToColoredGeometry(frondParts);
      return { trunk, foliage };
    }

    case 2: {
      // Angsana / Kent Ridge Rainforest Broadleaf: sturdy trunk + lush smooth multi-lobe tropical crown
      const t = new THREE.CylinderGeometry(0.105, 0.185, 1.05, 8);
      t.translate(0, 0.5, 0);
      const trunk = mergePartsToColoredGeometry([
        { geo: t, color: '#513c2d', topColor: '#69503d' },
      ]);

      const lobes: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [
        {
          geo: makeOrganicCanopyLobe(0.72, 2, 1.08, 0.88, 1.08, 0, 1.42, 0, 0.6, 0.22),
          color: '#235e2b',
          topColor: '#619f41',
        },
        {
          geo: makeOrganicCanopyLobe(0.52, 2, 1.06, 0.84, 1.04, 0.44, 1.18, 0.26, 2.1, 0.25),
          color: '#1e5426',
          topColor: '#56933b',
        },
        {
          geo: makeOrganicCanopyLobe(0.50, 2, 1.04, 0.86, 1.06, -0.42, 1.20, 0.22, 3.8, 0.25),
          color: '#225b29',
          topColor: '#5d9b3f',
        },
        {
          geo: makeOrganicCanopyLobe(0.49, 2, 1.05, 0.85, 1.02, 0.05, 1.16, -0.44, 5.2, 0.25),
          color: '#1c4d23',
          topColor: '#4e8a36',
        },
      ];
      const foliage = mergePartsToColoredGeometry(lobes);
      return { trunk, foliage };
    }

    case 3: {
      // Bougainvillea / Tropical Shrub: smooth lush rounded foliage mound + tropical magenta/coral blossoms
      const stem = new THREE.CylinderGeometry(0.06, 0.095, 0.35, 6);
      stem.translate(0, 0.16, 0);
      const trunk = mergePartsToColoredGeometry([{ geo: stem, color: '#4d3a2c' }]);

      const parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [
        {
          geo: makeOrganicCanopyLobe(0.60, 2, 1.16, 0.72, 1.16, 0, 0.42, 0, 1.4, 0.3),
          color: '#205527',
          topColor: '#4a8839',
        },
        {
          geo: makeOrganicCanopyLobe(0.43, 2, 1.12, 0.74, 1.06, 0.35, 0.34, 0.23, 3.1, 0.3),
          color: '#1d4f24',
          topColor: '#448035',
        },
        {
          geo: makeOrganicCanopyLobe(0.41, 2, 1.06, 0.74, 1.12, -0.34, 0.33, -0.20, 4.7, 0.3),
          color: '#1e5225',
          topColor: '#468337',
        },
      ];

      const blossomPos: [number, number, number, string][] = [
        [0.24, 0.72, 0.18, '#d43a7a'],
        [-0.27, 0.68, 0.22, '#df4b86'],
        [0.05, 0.78, -0.24, '#e65a6e'],
        [0.46, 0.52, -0.1, '#cf3673'],
        [-0.44, 0.50, 0.12, '#e25280'],
      ];
      for (let i = 0; i < blossomPos.length; i++) {
        const [bx, by, bz, col] = blossomPos[i];
        const fl = new THREE.IcosahedronGeometry(0.17, 1);
        fl.translate(bx, by, bz);
        parts.push({ geo: fl, color: col, topColor: '#f892b6' });
      }
      const foliage = mergePartsToColoredGeometry(parts);
      return { trunk, foliage };
    }

    default: {
      // 4: Frangipani / Ornamental Courtyard Tree: smooth forked pale trunk + airy sunlit olive crown
      const t0 = new THREE.CylinderGeometry(0.08, 0.135, 0.76, 7);
      t0.translate(0, 0.36, 0);
      const t1 = new THREE.CylinderGeometry(0.055, 0.082, 0.56, 6);
      t1.translate(0, 0.27, 0);
      t1.rotateZ(0.46);
      t1.translate(0, 0.66, 0);
      const t2 = new THREE.CylinderGeometry(0.055, 0.082, 0.56, 6);
      t2.translate(0, 0.27, 0);
      t2.rotateZ(-0.44);
      t2.rotateY(2.2);
      t2.translate(0, 0.66, 0);

      const trunk = mergePartsToColoredGeometry([
        { geo: t0, color: '#837b6f', topColor: '#9e9689' },
        { geo: t1, color: '#91897d' },
        { geo: t2, color: '#91897d' },
      ]);

      const parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const crownOffsets: [number, number, number, number][] = [
        [0, 1.24, 0, 0.54],
        [0.42, 1.12, 0.14, 0.43],
        [-0.36, 1.14, -0.24, 0.43],
        [-0.10, 1.10, 0.38, 0.39],
      ];
      for (let i = 0; i < crownOffsets.length; i++) {
        const [ox, oy, oz, rad] = crownOffsets[i];
        parts.push({
          geo: makeOrganicCanopyLobe(rad, 2, 1.12, 0.66, 1.12, ox, oy, oz, 1.9 + i * 2.1, 0.28),
          color: '#346d34',
          topColor: '#75b24d',
        });
      }

      const blooms: [number, number, number][] = [
        [0.16, 1.54, 0.12],
        [-0.26, 1.44, -0.14],
        [0.44, 1.36, 0.20],
        [-0.12, 1.36, 0.42],
      ];
      for (let i = 0; i < blooms.length; i++) {
        const fl = new THREE.IcosahedronGeometry(0.13, 1);
        fl.translate(blooms[i][0], blooms[i][1], blooms[i][2]);
        parts.push({ geo: fl, color: '#f5e8b5', topColor: '#fffdf2' });
      }

      const foliage = mergePartsToColoredGeometry(parts);
      return { trunk, foliage };
    }
  }
}

/** Single cheap blob canopy + stub trunk used for far-distance trees */
function makeFarTreeGeometry(species: number): THREE.BufferGeometry {
  const parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.16, 1.2, 4, 1, true);
  trunk.translate(0, 0.6, 0);
  parts.push({ geo: trunk, color: '#3f3024' });
  const blob = new THREE.IcosahedronGeometry(1, 0);
  if (species === 0) blob.scale(1.25, 0.5, 1.25), blob.translate(0, 1.6, 0);
  else if (species === 1) blob.scale(0.8, 0.35, 0.8), blob.translate(0, 2.3, 0);
  else if (species === 3) blob.scale(0.7, 0.8, 0.7), blob.translate(0, 1.5, 0);
  else blob.scale(0.95, 0.8, 0.95), blob.translate(0, 1.7, 0);
  parts.push({ geo: blob, color: '#235a2b', topColor: '#4f8a39' });
  return mergePartsToColoredGeometry(parts);
}

interface TreeLodSystem {
  update(camX: number, camZ: number): void;
}

const TREE_NEAR_M = 150;
const TREE_MID_M = 360;

function buildTropicalTrees(
  trees: [number, number, number, number][],
  terrain: TerrainSystem,
  parent: THREE.Group
): TreeLodSystem {
  const buckets: [number, number, number][][] = [[], [], [], [], []];
  for (let i = 0; i < trees.length; i++) {
    const [x, z, r, sp] = trees[i];
    const idx = clamp(Math.floor(sp), 0, 4);
    buckets[idx].push([x, z, r]);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
  const foliageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  interface SpeciesLod {
    n: number;
    px: Float32Array;
    pz: Float32Array;
    mats: Float32Array; // 16 * n
    fcol: Float32Array; // 3 * n
    tcol: Float32Array; // 3 * n
    meshes: { mesh: THREE.InstancedMesh; tier: number; isFoliage: boolean }[];
  }
  const species: SpeciesLod[] = [];

  for (let sp = 0; sp < 5; sp++) {
    const list = buckets[sp];
    if (list.length === 0) continue;
    const n = list.length;
    const data: SpeciesLod = {
      n,
      px: new Float32Array(n),
      pz: new Float32Array(n),
      mats: new Float32Array(n * 16),
      fcol: new Float32Array(n * 3),
      tcol: new Float32Array(n * 3),
      meshes: [],
    };

    for (let i = 0; i < n; i++) {
      const [x, z, radius] = list[i];
      const y = terrain.getGroundHeight(x, z) - 0.18;
      const seed = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const rnd = seed - Math.floor(seed);
      const rnd2 = (Math.sin(x * 41.3 + z * 19.7) * 43758.5453) % 1;
      const u2 = rnd2 < 0 ? rnd2 + 1 : rnd2;
      const rnd3 = (Math.sin(x * 17.7 - z * 53.1) * 43758.5453) % 1;
      const u3 = rnd3 < 0 ? rnd3 + 1 : rnd3;
      const scaleXZ =
        sp === 3 ? clamp(radius * 0.48, 1.1, 2.4) : sp === 1 ? clamp(radius * 0.74, 2.4, 4.6) : clamp(radius * 0.96, 2.7, 6.9);
      const scaleY = scaleXZ * (0.88 + u2 * 0.28);
      dummy.position.set(x, y, z);
      dummy.rotation.set((u3 - 0.5) * 0.05, rnd * Math.PI * 2, (u2 - 0.5) * 0.06);
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();
      dummy.matrix.toArray(data.mats, i * 16);
      data.px[i] = x;
      data.pz[i] = z;
      const bright = 0.84 + rnd * 0.26;
      const oliveShift = (u2 - 0.5) * 0.14;
      tint.setRGB(
        clamp(bright * (0.94 + oliveShift * 1.1), 0.72, 1.15),
        clamp(bright * (1.0 + (u3 - 0.45) * 0.08), 0.76, 1.16),
        clamp(bright * (0.9 - oliveShift * 0.75), 0.68, 1.06)
      );
      tint.toArray(data.fcol, i * 3);
      tint.setScalar(0.9 + rnd * 0.16).toArray(data.tcol, i * 3);
    }

    // Tier 0 (near, full detail), tier 1 (mid, reduced lobes), tier 2 (far, single blob)
    for (let tier = 0; tier < 3; tier++) {
      let trunkGeo: THREE.BufferGeometry | null = null;
      let foliageGeo: THREE.BufferGeometry;
      if (tier < 2) {
        TREE_LOD_REDUCTION = tier === 0 ? 0 : 1;
        const g = makeSpeciesGeometries(sp);
        TREE_LOD_REDUCTION = 0;
        trunkGeo = g.trunk;
        foliageGeo = g.foliage;
      } else {
        foliageGeo = makeFarTreeGeometry(sp);
      }
      const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, isFoliage: boolean, label: string) => {
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.name = `nus-trees-${label}-t${tier}-${sp}`;
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = tier < 2;
        mesh.receiveShadow = tier === 0;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, tint.setScalar(1));
        mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
        data.meshes.push({ mesh, tier, isFoliage });
        parent.add(mesh);
      };
      if (trunkGeo) addMesh(trunkGeo, trunkMat, false, 'trunk');
      addMesh(foliageGeo, foliageMat, true, 'foliage');
    }
    species.push(data);
  }

  const near2 = TREE_NEAR_M * TREE_NEAR_M;
  const mid2 = TREE_MID_M * TREE_MID_M;
  let lastX = Infinity;
  let lastZ = Infinity;
  const counts = [0, 0, 0];

  return {
    update(camX: number, camZ: number): void {
      if ((camX - lastX) ** 2 + (camZ - lastZ) ** 2 < 36) return;
      lastX = camX;
      lastZ = camZ;
      for (const d of species) {
        counts[0] = counts[1] = counts[2] = 0;
        const tierMeshes = [0, 1, 2].map((t) => d.meshes.filter((m) => m.tier === t));
        for (let i = 0; i < d.n; i++) {
          const dx = d.px[i] - camX;
          const dz = d.pz[i] - camZ;
          const dd = dx * dx + dz * dz;
          const tier = dd < near2 ? 0 : dd < mid2 ? 1 : 2;
          const slot = counts[tier]++;
          for (const m of tierMeshes[tier]) {
            (m.mesh.instanceMatrix.array as Float32Array).set(d.mats.subarray(i * 16, i * 16 + 16), slot * 16);
            (m.mesh.instanceColor!.array as Float32Array).set(
              (m.isFoliage ? d.fcol : d.tcol).subarray(i * 3, i * 3 + 3),
              slot * 3
            );
          }
        }
        for (const m of d.meshes) {
          m.mesh.count = counts[m.tier];
          m.mesh.instanceMatrix.needsUpdate = true;
          m.mesh.instanceColor!.needsUpdate = true;
        }
      }
    },
  };
}

/** Instanced planter shrubs & clipped hedges (world.shrubs: flat [x, z, size, kind]*) */
function buildShrubs(flat: number[] | undefined, terrain: TerrainSystem, parent: THREE.Group): TreeLodSystem {
  if (!flat || flat.length < 4) return { update() {} };
  const n = flat.length / 4;
  const kinds = 3;
  // 0 = round mounded shrub, 1 = clipped box hedge, 2 = flowering bougainvillea/ixora
  const geos: THREE.BufferGeometry[] = [];
  {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(1.0, 0.72, 1.0);
    g.translate(0, 0.5, 0);
    geos.push(g);
    const h = new THREE.BoxGeometry(1.9, 1.0, 1.25, 2, 1, 1);
    h.translate(0, 0.5, 0);
    geos.push(h);
    const f = new THREE.IcosahedronGeometry(1, 1);
    f.scale(1.05, 0.62, 1.05);
    f.translate(0, 0.45, 0);
    geos.push(f);
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: false });
  const meshes: THREE.InstancedMesh[] = [];
  const lists: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) lists[Math.min(kinds - 1, flat[i * 4 + 3] | 0)].push(i);
  const mats: Float32Array[] = [];
  const cols: Float32Array[] = [];
  const pxs: Float32Array[] = [];
  const pzs: Float32Array[] = [];
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  const leafA = new THREE.Color('#2f5a26');
  const leafB = new THREE.Color('#4d7a32');
  const flowers = ['#c2266b', '#e0482b', '#d9396f', '#f08a24'].map((h) => new THREE.Color(h));
  for (let k = 0; k < kinds; k++) {
    const L = lists[k];
    const m = new THREE.InstancedMesh(geos[k], mat, Math.max(1, L.length));
    m.name = `nus-shrubs-${k}`;
    m.count = 0;
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, c);
    const ma = new Float32Array(L.length * 16);
    const ca = new Float32Array(L.length * 3);
    const px = new Float32Array(L.length);
    const pz = new Float32Array(L.length);
    for (let j = 0; j < L.length; j++) {
      const i = L[j];
      const x = flat[i * 4];
      const z = flat[i * 4 + 1];
      const sz = flat[i * 4 + 2];
      const r = Math.abs(Math.sin(x * 12.99 + z * 78.23) * 43758.55) % 1;
      dummy.position.set(x, terrain.getGroundHeight(x, z) - 0.05, z);
      dummy.rotation.set(0, r * Math.PI * 2, 0);
      dummy.scale.set(sz, sz * (0.9 + r * 0.3), sz);
      dummy.updateMatrix();
      dummy.matrix.toArray(ma, j * 16);
      c.copy(leafA).lerp(leafB, r);
      if (k === 2 && r > 0.55) c.lerp(flowers[Math.floor(r * 97) % flowers.length], 0.32);
      c.toArray(ca, j * 3);
      px[j] = x;
      pz[j] = z;
    }
    mats.push(ma);
    cols.push(ca);
    pxs.push(px);
    pzs.push(pz);
    meshes.push(m);
    parent.add(m);
  }
  const R2 = 240 * 240;
  let lx = Infinity;
  let lz = Infinity;
  return {
    update(cx: number, cz: number) {
      if ((cx - lx) ** 2 + (cz - lz) ** 2 < 25) return;
      lx = cx;
      lz = cz;
      for (let k = 0; k < meshes.length; k++) {
        const m = meshes[k];
        const ia = m.instanceMatrix.array as Float32Array;
        const ic = m.instanceColor!.array as Float32Array;
        const px = pxs[k];
        const pz = pzs[k];
        let cnt = 0;
        for (let j = 0; j < px.length; j++) {
          const dx = px[j] - cx;
          const dz = pz[j] - cz;
          if (dx * dx + dz * dz > R2) continue;
          ia.set(mats[k].subarray(j * 16, j * 16 + 16), cnt * 16);
          ic.set(cols[k].subarray(j * 3, j * 3 + 3), cnt * 3);
          cnt++;
        }
        m.count = cnt;
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor!.needsUpdate = true;
      }
    },
  };
}

/** Steel gully gratings (LTA SDRE14/2/DRA5) in the gutter along campus kerbs (world.gutterGratings, PUB COP pitch,
 *  3 m at bends / falling T-junctions, low confidence): one instanced
 *  mesh, laid on the road surface like the photo-placed AS 5 gratings (buses.ts). */
function buildGutterGratings(world: WorldData, terrain: TerrainSystem, parent: THREE.Group): void {
  const gg = world.gutterGratings;
  if (!gg || gg.at.length < 3) return;
  const n = Math.floor(gg.at.length / 3);
  const geo = new THREE.PlaneGeometry(gg.w, gg.l);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, makeGratingMaterial(makeGratingTexture()), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const x = gg.at[i * 3];
    const z = gg.at[i * 3 + 1];
    q.setFromAxisAngle(up, gg.at[i * 3 + 2]);
    p.set(x, terrain.getGroundHeight(x, z) + 0.045, z);
    m.compose(p, q, one);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = 'nus-gutter-gratings';
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Singapore open concrete monsoon drains along campus/secondary road verges (one merged mesh) */
function buildMonsoonDrains(roads: WorldData['roads'], terrain: TerrainSystem, parent: THREE.Group): void {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  // cross-section (offset from drain centreline, colour): lip | wall | wet channel | wall | lip
  const prof: [number, number, number, number][] = [
    [-0.55, 0.56, 0.55, 0.52],
    [-0.36, 0.5, 0.49, 0.46],
    [-0.2, 0.2, 0.21, 0.2],
    [0.2, 0.2, 0.21, 0.2],
    [0.36, 0.5, 0.49, 0.46],
    [0.55, 0.56, 0.55, 0.52],
  ];
  const step = 3.0;
  for (const r of roads) {
    if (r.kind !== 'campus' && r.kind !== 'secondary') continue;
    if (r.tunnel || r.bridge || r.pts.length < 2) continue;
    const off = r.width * 0.5 + 0.95;
    // resample polyline at fixed step, skipping 9 m at each end (junctions)
    const pts = r.pts;
    let total = 0;
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(total);
    }
    if (total < 30) continue;
    const sample = (d: number): [number, number, number, number] => {
      let i = 1;
      while (i < pts.length - 1 && cum[i] < d) i++;
      const seg = cum[i] - cum[i - 1] || 1;
      const t = (d - cum[i - 1]) / seg;
      const dx = (pts[i][0] - pts[i - 1][0]) / seg;
      const dz = (pts[i][1] - pts[i - 1][1]) / seg;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, -dz, dx];
    };
    for (const side of [-1, 1]) {
      let prevRow = -1;
      for (let d = 9; d <= total - 9; d += step) {
        const [cx, cz, nx, nz] = sample(d);
        const row = pos.length / 3;
        for (const [o, rr, gg, bb] of prof) {
          const x = cx + nx * (off + o) * side;
          const z = cz + nz * (off + o) * side;
          const y = terrain.getGroundHeight(x, z) + (Math.abs(o) < 0.25 ? 0.03 : 0.07);
          pos.push(x, y, z);
          col.push(rr, gg, bb);
        }
        if (prevRow >= 0) {
          for (let k = 0; k < prof.length - 1; k++) {
            const a = prevRow + k;
            const b = prevRow + k + 1;
            const c = row + k + 1;
            const e = row + k;
            if (side > 0) idx.push(a, b, c, a, c, e);
            else idx.push(a, c, b, a, e, c);
          }
        }
        prevRow = row;
      }
    }
  }
  if (idx.length === 0) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -4,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'nus-monsoon-drains';
  mesh.receiveShadow = true;
  parent.add(splitMesh(mesh, 320));
}

/** Place stylized NUS campus streetlamps along major campus & covered roads */
function buildStreetlamps(
  roads: RoadDef[],
  terrain: TerrainSystem,
  parent: THREE.Group
): THREE.MeshStandardMaterial {
  const occupied = new Set<string>();
  const lamps: { x: number; y: number; z: number; yaw: number }[] = [];
  const spacing = 28;
  const dedupeCell = 16;
  const maxLamps = 680;

  for (let rIdx = 0; rIdx < roads.length && lamps.length < maxLamps; rIdx++) {
    const road = roads[rIdx];
    if (road.tunnel || road.bridge || road.landmark) continue;
    if (road.kind !== 'campus' && road.kind !== 'covered' && road.kind !== 'primary') {
      continue;
    }

    const offset = road.width * 0.5 + 0.75;
    let accum = spacing * 0.45;
    let side = rIdx % 2 === 0 ? 1 : -1;

    for (let i = 0; i < road.pts.length - 1 && lamps.length < maxLamps; i++) {
      const a = road.pts[i];
      const b = road.pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.5) continue;

      const nx = -dz / segLen;
      const nz = dx / segLen;
      let dist = accum;
      while (dist < segLen && lamps.length < maxLamps) {
        const t = dist / segLen;
        const lx = a[0] + dx * t + nx * offset * side;
        const lz = a[1] + dz * t + nz * offset * side;
        const cellKey = `${Math.floor(lx / dedupeCell)},${Math.floor(lz / dedupeCell)}`;
        if (!occupied.has(cellKey)) {
          occupied.add(cellKey);
          const ly = terrain.getGroundHeight(lx, lz);
          // Point luminaire arm back toward road center
          const yaw = Math.atan2(-nx * side, -nz * side);
          lamps.push({ x: lx, y: ly, z: lz, yaw });
          side = -side;
        }
        dist += spacing;
      }
      accum = dist - segLen;
    }
  }

  const globeMat = new THREE.MeshStandardMaterial({
    color: '#fff6e0',
    emissive: new THREE.Color('#ffb854'),
    emissiveIntensity: 0.08,
    roughness: 0.28,
    metalness: 0.0,
  });

  if (lamps.length === 0) return globeMat;

  // Sleek dark architectural pole + curved luminaire arm
  const poleStem = new THREE.CylinderGeometry(0.055, 0.092, 5.4, 8);
  poleStem.translate(0, 2.7, 0);
  const poleArm = new THREE.BoxGeometry(0.085, 0.085, 0.85);
  poleArm.translate(0, 5.38, 0.36);
  const poleCap = new THREE.CylinderGeometry(0.18, 0.24, 0.14, 10);
  poleCap.translate(0, 5.42, 0.72);
  const poleGeo = mergePartsToColoredGeometry([
    { geo: poleStem, color: '#39404a', topColor: '#4a525e' },
    { geo: poleArm, color: '#454c57' },
    { geo: poleCap, color: '#3a414b' },
  ]);

  const poleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.38,
  });

  const globeGeo = new THREE.SphereGeometry(0.19, 12, 8);
  globeGeo.translate(0, 5.26, 0.72);

  const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
  const globeMesh = new THREE.InstancedMesh(globeGeo, globeMat, lamps.length);
  poleMesh.name = 'nus-streetlamp-poles';
  globeMesh.name = 'nus-streetlamp-globes';
  poleMesh.castShadow = false;
  poleMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    dummy.position.set(l.x, l.y - 0.15, l.z);
    dummy.rotation.set(0, l.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    globeMesh.setMatrixAt(i, dummy.matrix);
  }
  poleMesh.instanceMatrix.needsUpdate = true;
  globeMesh.instanceMatrix.needsUpdate = true;

  parent.add(splitInstanced(poleMesh, 320));
  parent.add(splitInstanced(globeMesh, 320));

  // Warm sodium/LED light pools on the ground beneath each lamp (fade in at night)
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g2 = c.getContext('2d')!;
  const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grd;
  g2.fillRect(0, 0, 64, 64);
  const poolTex = new THREE.CanvasTexture(c);
  lampPoolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: new THREE.Color('#ffc98a'),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -6,
    fog: true,
  });
  const poolGeo = new THREE.PlaneGeometry(15, 15);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, lampPoolMat, lamps.length);
  pools.name = 'nus-streetlamp-pools';
  pools.renderOrder = 5;
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    const px = l.x + Math.sin(l.yaw) * 1.2;
    const pz = l.z + Math.cos(l.yaw) * 1.2;
    dummy.position.set(px, terrain.getGroundHeight(px, pz) + 0.16, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(i, dummy.matrix);
  }
  pools.instanceMatrix.needsUpdate = true;
  pools.visible = false;
  parent.add(pools);
  lampPools = pools;
  return globeMat;
}

let lampPoolMat: THREE.MeshBasicMaterial | null = null;
let lampPools: THREE.InstancedMesh | null = null;

export function buildCampus(
  scene: THREE.Scene,
  world: WorldData,
  terrain: TerrainSystem,
  skipBuildingIds?: Set<string>
): CampusBuildResult {
  const group = new THREE.Group();
  group.name = 'nus-campus';

  const colliders: ColliderBox[] = [];
  const wallBatches = new Map<BuildingStyle, GeoBatch>();
  const roofBatch = new GeoBatch();
  const pitchedBatch = new GeoBatch();

  const getWallBatch = (style: BuildingStyle): GeoBatch => {
    let b = wallBatches.get(style);
    if (!b) {
      b = new GeoBatch();
      wallBatches.set(style, b);
    }
    return b;
  };

  const roofCol = new THREE.Color();
  const terraCol = new THREE.Color();
  const slateCol = new THREE.Color('#66717d');
  const hallTerraDefault = new THREE.Color('#b5593f');
  const whiteCol = new THREE.Color('#ffffff');
  const ovWall = new THREE.Color();
  const ovAccent = new THREE.Color();
  const tmpWallTint = new THREE.Color();

  // On a road or path: open roofs keep their posts off it
  const onPath = (x: number, z: number): boolean =>
    world.roads.some((r) => {
      const w = r.width / 2 + 0.3;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const [ax, az] = r.pts[i];
        const dx = r.pts[i + 1][0] - ax;
        const dz = r.pts[i + 1][1] - az;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < w * w) return true;
      }
      return false;
    });

  // 1. Batch all campus buildings cleanly grouped by architectural style
  for (let i = 0; i < world.buildings.length; i++) {
    const b: BuildingDef = world.buildings[i];
    if (b.partsOnly || skipBuildingIds?.has(b.id)) continue;

    const outer = cleanRing(b.poly);
    if (outer.length < 3) continue;

    // Ensure consistent outward orientation (signedAreaXZ < 0)
    if (signedAreaXZ(outer) > 0) outer.reverse();

    const holes: [number, number][][] = [];
    if (b.holes && b.holes.length > 0) {
      for (let h = 0; h < b.holes.length; h++) {
        const hole = cleanRing(b.holes[h]);
        if (hole.length < 3) continue;
        // Courtyard holes face inward (signedAreaXZ > 0)
        if (signedAreaXZ(hole) < 0) hole.reverse();
        holes.push(hole);
      }
    }

    // Sample terrain corners, edge midpoints & centroid so zero buildings float on Kent Ridge hills
    let minGroundY = terrain.getGroundHeight(b.cx, b.cz);
    let maxGroundY = minGroundY;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let k = 0; k < outer.length; k++) {
      const [px, pz] = outer[k];
      const [nx, nz] = outer[(k + 1) % outer.length];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;

      const gY = terrain.getGroundHeight(px, pz);
      if (gY < minGroundY) minGroundY = gY;
      if (gY > maxGroundY) maxGroundY = gY;

      const midY = terrain.getGroundHeight((px + nx) * 0.5, (pz + nz) * 0.5);
      if (midY < minGroundY) minGroundY = midY;
      if (midY > maxGroundY) maxGroundY = midY;
    }

    if (b.openRoof) {
      appendOpenRoof(pitchedBatch, colliders, b, outer, maxGroundY, terrain, onPath);
      continue;
    }

    const bldgHeight = Math.max(b.height || 8, 3.2);
    const hasMinH = typeof b.minHeight === 'number' && b.minHeight > 0.4;
    // Storeys count up from the lowest side of a slope: roofs measured in Street View fit that, and stacking on
    // the highest side made hillside blocks up to 11 m too tall. The roof still clears the uphill ground.
    // Walls start 5.0m below the lowest ground point on Kent Ridge's steep hills.
    const bottomY = hasMinH ? minGroundY + b.minHeight! : minGroundY - 5.0;
    const topY = Math.max(minGroundY + Math.max(bldgHeight, hasMinH ? b.minHeight! + 3.0 : 3.2), maxGroundY + 3.2);

    const style: BuildingStyle = STYLE_SPECS[b.style] ? b.style : 'generic';
    const spec = STYLE_SPECS[style];
    const wallBatch = getWallBatch(style);
    wallBatch.curSeed = hashStr(b.id + '_lit');

    // Subtle deterministic per-building warmth & brightness variation + optional real OSM wallColour tint
    const hVal = hashStr(b.id);
    const jitter = 0.95 + hVal * 0.1;
    const warmShift = (hashStr(b.id + '_w') - 0.5) * 0.04;
    let tintR = clamp(jitter + warmShift, 0.88, 1.07);
    let tintG = clamp(jitter, 0.88, 1.06);
    let tintB = clamp(jitter - warmShift, 0.88, 1.06);

    const parsedWall = parseOsmColor(b.wallColour);
    if (parsedWall) {
      // Blend subtly toward real OSM wallColour while keeping crisp sunlit architectural value
      tmpWallTint.copy(whiteCol).lerp(parsedWall.color, 0.42);
      const lum = tmpWallTint.r * 0.299 + tmpWallTint.g * 0.587 + tmpWallTint.b * 0.114;
      const lift = lum < 0.48 ? 0.48 / Math.max(lum, 0.1) : 1.0;
      tintR = clamp(tintR * tmpWallTint.r * lift, 0.55, 1.1);
      tintG = clamp(tintG * tmpWallTint.g * lift, 0.55, 1.1);
      tintB = clamp(tintB * tmpWallTint.b * lift, 0.55, 1.1);
    }

    // Ground-truth per-building facade (scripts/data/building_overrides.json via enrich_world.py)
    const hasWallOv = typeof b.wall === 'string' || typeof b.facade === 'string';
    if (hasWallOv) {
      ovWall.set(b.wall ?? spec.wallBase);
      ovAccent.set(b.accent ?? (b.wall ? b.wall : spec.wallBand));
      if (!b.accent) ovAccent.multiplyScalar(0.86);
      const patId = FACADE_PATTERN_IDS[b.facade ?? ''] ?? spec.shaderStyle;
      const j = 0.97 + hVal * 0.06;
      tintR = ovWall.r * j;
      tintG = ovWall.g * j;
      tintB = ovWall.b * j;
      wallBatch.curFac = [ovAccent.r, ovAccent.g, ovAccent.b, patId + (b.pilotis ? 10 : 0)];
    }
    // Facade grid references the LOWEST ground point so hillside buildings get real downhill
    // storeys (as at NUS) instead of a blank plinth wall; elevated buildings keep their datum.
    const facadeRefY = minGroundY;
    appendWallRing(wallBatch, outer, bottomY, facadeRefY, topY, tintR, tintG, tintB);
    for (let h = 0; h < holes.length; h++) {
      appendWallRing(
        wallBatch,
        holes[h],
        bottomY,
        facadeRefY,
        topY,
        tintR * 0.92,
        tintG * 0.92,
        tintB * 0.92
      );
    }

    wallBatch.curFac = [0, 0, 0, -1];

    // Roof geometry respecting real OSM roofColour + roofMaterial + hall terracotta pitched roofs
    const parsedRoof = parseOsmColor(b.roofColour);
    const explicitSolar =
      (parsedRoof?.isSolar ?? false) ||
      (typeof b.roofMaterial === 'string' && b.roofMaterial.toLowerCase().includes('solar'));

    if (parsedRoof) {
      roofCol.copy(parsedRoof.color).multiplyScalar(0.95 + hVal * 0.1);
    } else {
      roofCol.set(spec.roofColor).multiplyScalar(0.95 + hVal * 0.1);
    }

    const roofType = b.roof ?? (style === 'hall' ? 'hip' : 'flat');
    if (roofType === 'hip' || roofType === 'gable' || roofType === 'dome' || roofType === 'curved') {
      const minDim = Math.min(maxX - minX, maxZ - minZ);
      const useSlate = style === 'sports' || style === 'transit' || style === 'glass';
      if (parsedRoof) {
        terraCol.copy(parsedRoof.color).multiplyScalar(0.94 + hVal * 0.12);
      } else {
        terraCol
          .copy(useSlate ? slateCol : hallTerraDefault)
          .multiplyScalar(0.92 + hVal * 0.16);
      }
      appendPitchedRoof(
        pitchedBatch,
        roofBatch,
        outer,
        holes,
        topY,
        roofType,
        b.cx,
        b.cz,
        minDim,
        roofCol,
        terraCol,
        b.id,
        style,
        explicitSolar
      );
    } else {
      appendFlatRoofAndParapet(
        roofBatch,
        outer,
        holes,
        topY,
        roofCol,
        b.id,
        style,
        explicitSolar
      );
      if (style !== 'utown' && style !== 'glass' && !b.landmark) {
        appendRooftopPlant(pitchedBatch, outer, topY, b.id, b.levels || 1);
      }
    }

    // Register building collider (walkable rooftop + climbable walls)
    colliders.push({
      id: b.id,
      minX,
      maxX,
      minY: bottomY,
      maxY: topY,
      minZ,
      maxZ,
      poly: outer,
      isRoof: true,
      isClimbable: true,
    });
  }

  // Create one batched wall Mesh per architectural style with analytical GLSL facade shader
  const sharedNightGlow = { value: 0 };
  const litProbs: { style: BuildingStyle; u: { value: number } }[] = [];

  for (const [style, batch] of wallBatches.entries()) {
    const geo = batch.toBufferGeometry();
    if (!geo) continue;

    const spec = STYLE_SPECS[style];
    const litU = { value: spec.litProb };
    litProbs.push({ style, u: litU });
    const mat = createFacadeMaterial(style, spec, sharedNightGlow, litU);
    if (geo.getAttribute('aFacade')) mat.defines = { ...(mat.defines ?? {}), USE_FACADE_OVERRIDE: '' };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `nus-buildings-${style}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const roofGeo = roofBatch.toBufferGeometry();
  if (roofGeo) {
    const roofMat = createFlatRoofMaterial();
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.name = 'nus-building-roofs';
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(splitMesh(roofMesh, 400));
  }

  const pitchedGeo = pitchedBatch.toBufferGeometry();
  if (pitchedGeo) {
    const pitchedMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
    });
    const pitchedMesh = new THREE.Mesh(pitchedGeo, pitchedMat);
    pitchedMesh.name = 'nus-building-pitched-roofs';
    pitchedMesh.castShadow = true;
    pitchedMesh.receiveShadow = true;
    group.add(pitchedMesh);
  }

  // 2. 3D Bridges & Elevated Linkways
  buildBridges(world.roads, terrain, group, colliders);

  // 3. Singapore Covered Walkways
  buildCoveredWalkways(world.roads, terrain, group, makeFootprintTest(world));

  // 4. Instanced Tropical Trees (~2,148 trees across 5 smooth organic tropical species)
  const treeLod = buildTropicalTrees(world.trees, terrain, group);
  treeLod.update(0, 0);
  const shrubLod = buildShrubs(world.shrubs, terrain, group);

  buildMonsoonDrains(world.roads, terrain, group);
  buildGutterGratings(world, terrain, group);

  // 4c. NUS wayfinding pylons (navy/orange building signs) — one merged mesh
  buildCampusSigns(world, terrain, group);
  for (const sg of world.signs ?? []) {
    const gy = terrain.getGroundHeight(sg.x, sg.z);
    colliders.push({ id: `sign-${sg.name}`, minX: sg.x - 0.6, maxX: sg.x + 0.6, minY: gy - 0.2, maxY: gy + 2.8, minZ: sg.z - 0.6, maxZ: sg.z + 0.6 });
  }

  // 5. Campus Streetlamps along campus & covered roads
  const lampGlobeMat = buildStreetlamps(world.roads, terrain, group);

  // Register all generated colliders into terrain spatial hash
  terrain.addColliders(colliders);
  scene.add(group);

  let currentGlow = -1;
  let currentLitHour = -99;

  return {
    group,
    colliders,
    update(_dt: number, nightFactor: number, camPos?: THREE.Vector3, hour?: number): void {
      if (camPos) {
        treeLod.update(camPos.x, camPos.z);
        shrubLod.update(camPos.x, camPos.z);
      }
      if (typeof hour === 'number' && Math.abs(hour - currentLitHour) > 0.05) {
        currentLitHour = hour;
        for (const lp of litProbs) lp.u.value = STYLE_SPECS[lp.style].litProb * litHourFactor(lp.style, hour);
      }
      // Smooth dusk-to-night ramp for warm windows & streetlamps
      const glow = clamp((nightFactor - 0.16) / 0.58, 0, 1);
      const smoothGlow = glow * glow * (3 - 2 * glow);
      if (Math.abs(smoothGlow - currentGlow) < 0.002) return;
      currentGlow = smoothGlow;

      sharedNightGlow.value = smoothGlow;
      lampGlobeMat.emissiveIntensity = 0.06 + smoothGlow * 2.55;
      if (lampPoolMat && lampPools) {
        lampPoolMat.opacity = smoothGlow * 0.9;
        lampPools.visible = smoothGlow > 0.01;
      }
    },
  };
}
