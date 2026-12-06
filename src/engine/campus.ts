import * as THREE from 'three';
import type {
  BuildingDef,
  BuildingStyle,
  ColliderBox,
  RoadDef,
  WorldData,
} from '../types';
import type { TerrainSystem } from './terrain';

export interface CampusBuildResult {
  group: THREE.Group;
  update(dt: number, nightFactor: number): void;
  colliders: ColliderBox[];
}

interface StylePalette {
  wallBase: string;
  wallBand: string;
  windowDay: string;
  windowMullion: string;
  roofColor: string;
  roughness: number;
  metalness: number;
  windowRatio: number; // width fraction of each bay that is glass
  windowHeight: number; // vertical fraction of each floor that is glass
  emissiveBoost: number;
  warmProb: number; // probability a lit window is warm amber vs cool white
  litProb: number; // fraction of windows lit at night
}

const STYLE_PALETTES: Record<BuildingStyle, StylePalette> = {
  academic: {
    wallBase: '#ece6da',
    wallBand: '#dcd4c4',
    windowDay: '#4c6d84',
    windowMullion: '#7d838a',
    roofColor: '#cbc4b8',
    roughness: 0.78,
    metalness: 0.04,
    windowRatio: 0.64,
    windowHeight: 0.46,
    emissiveBoost: 1.05,
    warmProb: 0.55,
    litProb: 0.48,
  },
  utown: {
    wallBase: '#f1ede5',
    wallBand: '#ded6c7',
    windowDay: '#4f7c99',
    windowMullion: '#8e969e',
    roofColor: '#d0c8bc',
    roughness: 0.7,
    metalness: 0.08,
    windowRatio: 0.72,
    windowHeight: 0.54,
    emissiveBoost: 1.25,
    warmProb: 0.68,
    litProb: 0.56,
  },
  glass: {
    wallBase: '#a8c2d2',
    wallBand: '#7a97ab',
    windowDay: '#3e6e8f',
    windowMullion: '#c8d4dc',
    roofColor: '#b7c2ca',
    roughness: 0.28,
    metalness: 0.34,
    windowRatio: 0.84,
    windowHeight: 0.68,
    emissiveBoost: 1.35,
    warmProb: 0.4,
    litProb: 0.52,
  },
  hall: {
    wallBase: '#e5cab0',
    wallBand: '#d3b295',
    windowDay: '#4f6474',
    windowMullion: '#8d7a69',
    roofColor: '#c38466',
    roughness: 0.84,
    metalness: 0.02,
    windowRatio: 0.54,
    windowHeight: 0.44,
    emissiveBoost: 1.25,
    warmProb: 0.84,
    litProb: 0.62,
  },
  rc: {
    wallBase: '#eae0ce',
    wallBand: '#d8cbb5',
    windowDay: '#4c718a',
    windowMullion: '#887f74',
    roofColor: '#c9bcae',
    roughness: 0.76,
    metalness: 0.05,
    windowRatio: 0.62,
    windowHeight: 0.5,
    emissiveBoost: 1.3,
    warmProb: 0.8,
    litProb: 0.6,
  },
  canteen: {
    wallBase: '#ead2b7',
    wallBand: '#d8b795',
    windowDay: '#5b6c76',
    windowMullion: '#8d6c53',
    roofColor: '#bf6b4d',
    roughness: 0.82,
    metalness: 0.03,
    windowRatio: 0.7,
    windowHeight: 0.56,
    emissiveBoost: 1.45,
    warmProb: 0.92,
    litProb: 0.72,
  },
  sports: {
    wallBase: '#e0e6ec',
    wallBand: '#c9d2db',
    windowDay: '#537b96',
    windowMullion: '#8b96a1',
    roofColor: '#c2cbd4',
    roughness: 0.68,
    metalness: 0.1,
    windowRatio: 0.66,
    windowHeight: 0.46,
    emissiveBoost: 1.1,
    warmProb: 0.35,
    litProb: 0.45,
  },
  transit: {
    wallBase: '#d8dfe6',
    wallBand: '#bcc6d1',
    windowDay: '#4c728a',
    windowMullion: '#7d8894',
    roofColor: '#adb7c2',
    roughness: 0.66,
    metalness: 0.12,
    windowRatio: 0.68,
    windowHeight: 0.52,
    emissiveBoost: 1.2,
    warmProb: 0.45,
    litProb: 0.6,
  },
  landmark: {
    wallBase: '#efe8da',
    wallBand: '#ded5c4',
    windowDay: '#4d7692',
    windowMullion: '#9a9387',
    roofColor: '#d0c6b5',
    roughness: 0.72,
    metalness: 0.06,
    windowRatio: 0.66,
    windowHeight: 0.5,
    emissiveBoost: 1.25,
    warmProb: 0.7,
    litProb: 0.55,
  },
  generic: {
    wallBase: '#e6e1d7',
    wallBand: '#d4cec2',
    windowDay: '#526b7c',
    windowMullion: '#84888d',
    roofColor: '#c6c0b5',
    roughness: 0.84,
    metalness: 0.02,
    windowRatio: 0.54,
    windowHeight: 0.42,
    emissiveBoost: 0.9,
    warmProb: 0.65,
    litProb: 0.42,
  },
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

function seededRand(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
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

class GeoBatch {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];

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
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Generate crisp procedural facade albedo + night emissive window textures per style */
function createFacadeTextures(
  style: BuildingStyle,
  palette: StylePalette
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 512;
  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  const ectx = emisCanvas.getContext('2d')!;

  ctx.fillStyle = palette.wallBase;
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const rand = seededRand(Math.floor(hashStr(style) * 99991) + 7);

  for (let r = 0; r < rows; r++) {
    const y0 = r * cellH;

    // Horizontal architectural slab band
    ctx.fillStyle = palette.wallBand;
    ctx.fillRect(0, y0, size, cellH * 0.16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.fillRect(0, y0 + cellH * 0.16, size, 3);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cellW;
      const winW = cellW * palette.windowRatio;
      const winH = cellH * palette.windowHeight;
      const wx = x0 + (cellW - winW) * 0.5;
      const wy = y0 + cellH * 0.28;

      // Subtle exterior window recess shadow
      ctx.fillStyle = 'rgba(20, 28, 36, 0.24)';
      ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);

      // Glass gradient (subtle equatorial sky reflection)
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + winH);
      grad.addColorStop(0, palette.windowDay);
      grad.addColorStop(0.55, '#6a90a8');
      grad.addColorStop(1, '#395264');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, winW, winH);

      // Subtle sunlit upper highlight + mullion cross
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(wx + 2, wy + 2, winW - 4, winH * 0.24);

      ctx.fillStyle = palette.windowMullion;
      ctx.fillRect(wx + winW * 0.5 - 1.5, wy, 3, winH);
      ctx.fillRect(wx, wy + winH * 0.55, winW, 2);

      // Subtle concrete sill
      ctx.fillStyle = 'rgba(255, 252, 244, 0.42)';
      ctx.fillRect(wx - 3, wy + winH + 1, winW + 6, 3);

      // Deterministic glowing night window
      if (rand() < palette.litProb) {
        const warm = rand() < palette.warmProb;
        const bright = 0.65 + rand() * 0.35;
        const eGrad = ectx.createLinearGradient(wx, wy, wx, wy + winH);
        if (warm) {
          eGrad.addColorStop(0, `rgba(255, 214, 134, ${bright})`);
          eGrad.addColorStop(1, `rgba(255, 168, 72, ${bright * 0.85})`);
        } else {
          eGrad.addColorStop(0, `rgba(218, 238, 255, ${bright * 0.9})`);
          eGrad.addColorStop(1, `rgba(176, 212, 245, ${bright * 0.78})`);
        }
        ectx.fillStyle = eGrad;
        ectx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
        // Dark mullion silhouette over lit pane
        ectx.fillStyle = 'rgba(18, 16, 14, 0.75)';
        ectx.fillRect(wx + winW * 0.5 - 1.5, wy, 3, winH);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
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
  const wallH = Math.max(topY - bottomY, 0.5);
  const vBottom = (bottomY - groundRefY) / 3.4;
  const vTop = (topY - groundRefY) / 3.4;
  let uCursor = 0;

  // Grounded AO gradient (darker at base, sunlit brighter toward parapet)
  const aoBot = 0.72;
  const aoTop = 1.04;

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

    const u0 = uCursor;
    const u1 = uCursor + segLen / 4.2;
    uCursor = u1;

    // Subtle directional facade nuance so adjacent orthogonal faces separate crisply
    const faceShade = 0.96 + 0.04 * (nx * 0.6 - nz * 0.4);
    const br = tintR * aoBot * faceShade;
    const bg = tintG * aoBot * faceShade;
    const bb = tintB * aoBot * faceShade;
    const tr = tintR * aoTop * faceShade;
    const tg = tintG * aoTop * faceShade;
    const tb = tintB * aoTop * faceShade;

    const i0 = batch.addVert(a[0], bottomY, a[1], nx, 0, nz, u0, vBottom, br, bg, bb);
    const i1 = batch.addVert(b[0], bottomY, b[1], nx, 0, nz, u1, vBottom, br, bg, bb);
    const i2 = batch.addVert(b[0], topY, b[1], nx, 0, nz, u1, vTop, tr, tg, tb);
    const i3 = batch.addVert(a[0], topY, a[1], nx, 0, nz, u0, vTop, tr, tg, tb);
    batch.addQuad(i0, i1, i2, i3);
    void wallH;
  }
}

function appendFlatRoofAndParapet(
  roofBatch: GeoBatch,
  outer: [number, number][],
  holes: [number, number][][],
  topY: number,
  roofColor: THREE.Color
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

  const rSlab = roofColor.r * 0.93;
  const gSlab = roofColor.g * 0.93;
  const bSlab = roofColor.b * 0.93;

  const baseIdx = roofBatch.vertCount;
  for (let i = 0; i < allPts.length; i++) {
    const p = allPts[i];
    roofBatch.addVert(p[0], topY, p[1], 0, 1, 0, p[0] * 0.05, p[1] * 0.05, rSlab, gSlab, bSlab);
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

  // Crisp architectural parapet band around outer edge
  const parapetH = 0.42;
  const pr = clamp(roofColor.r * 1.07, 0, 1);
  const pg = clamp(roofColor.g * 1.07, 0, 1);
  const pb = clamp(roofColor.b * 1.07, 0, 1);
  const prDark = roofColor.r * 0.85;
  const pgDark = roofColor.g * 0.85;
  const pbDark = roofColor.b * 0.85;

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
    // Slight inset thickness (0.28m)
    const ix = -nx * 0.28;
    const iz = -nz * 0.28;

    // Outer parapet face
    const o0 = roofBatch.addVert(a[0], topY, a[1], nx, 0, nz, 0, 0, prDark, pgDark, pbDark);
    const o1 = roofBatch.addVert(b[0], topY, b[1], nx, 0, nz, 1, 0, prDark, pgDark, pbDark);
    const o2 = roofBatch.addVert(b[0], topY + parapetH, b[1], nx, 0, nz, 1, 1, pr, pg, pb);
    const o3 = roofBatch.addVert(a[0], topY + parapetH, a[1], nx, 0, nz, 0, 1, pr, pg, pb);
    roofBatch.addQuad(o0, o1, o2, o3);

    // Top coping lip
    const t0 = roofBatch.addVert(a[0], topY + parapetH, a[1], 0, 1, 0, 0, 0, pr, pg, pb);
    const t1 = roofBatch.addVert(b[0], topY + parapetH, b[1], 0, 1, 0, 1, 0, pr, pg, pb);
    const t2 = roofBatch.addVert(b[0] + ix, topY + parapetH, b[1] + iz, 0, 1, 0, 1, 1, pr, pg, pb);
    const t3 = roofBatch.addVert(a[0] + ix, topY + parapetH, a[1] + iz, 0, 1, 0, 0, 1, pr, pg, pb);
    roofBatch.addQuad(t0, t1, t2, t3);
  }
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
  terracottaColor: THREE.Color
): void {
  if (holes.length > 0 || outer.length < 3 || outer.length > 16 || !isStarShapedAround(outer, cx, cz)) {
    appendFlatRoofAndParapet(roofBatch, outer, holes, topY, flatFallbackColor);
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
    const shade = 0.92 + 0.08 * ((i % 2 === 0) ? 1 : 0);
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

  const deckCol = new THREE.Color('#666b74');
  const sideCol = new THREE.Color('#cfc9be');
  const railCol = new THREE.Color('#e4dfd4');

  for (let rIdx = 0; rIdx < roads.length; rIdx++) {
    const road = roads[rIdx];
    if (!road.bridge || road.tunnel || road.pts.length < 2) continue;

    const halfW = Math.max(road.width * 0.5, 1.4);
    const deckThick = 0.55;
    const railH = 0.95;

    // Interpolate bridge elevation smoothly between endpoints while staying >= ground + 0.45m
    const pts = road.pts;
    const ys: number[] = new Array(pts.length);
    const startY = terrain.getGroundHeight(pts[0][0], pts[0][1]) + 0.35;
    const endY = terrain.getGroundHeight(pts[pts.length - 1][0], pts[pts.length - 1][1]) + 0.35;
    const totalSegs = Math.max(pts.length - 1, 1);

    for (let i = 0; i < pts.length; i++) {
      const t = i / totalSegs;
      const gY = terrain.getGroundHeight(pts[i][0], pts[i][1]);
      const arch = Math.sin(t * Math.PI) * 0.45;
      ys[i] = Math.max(gY + 0.35, startY + (endY - startY) * t + arch);
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ya = ys[i];
      const yb = ys[i + 1];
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

      // Walkable bridge deck collider (pure roof slab, thin minY so you can walk under tall bridges too)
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

  const deckGeo = deckBatch.toBufferGeometry();
  if (deckGeo) {
    const deckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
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
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.name = 'nus-bridge-railings';
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    parent.add(railMesh);
  }
}

/** Build instanced Singapore sheltered linkways along all 'covered' roads */
function buildCoveredWalkways(
  roads: RoadDef[],
  terrain: TerrainSystem,
  parent: THREE.Group
): void {
  interface RoofInstance {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    len: number;
    width: number;
  }
  interface PillarInstance {
    x: number;
    y: number;
    z: number;
    height: number;
  }

  const roofs: RoofInstance[] = [];
  const pillars: PillarInstance[] = [];
  const step = 4.6;
  const clearance = 2.85;

  for (let rIdx = 0; rIdx < roads.length; rIdx++) {
    const road = roads[rIdx];
    if (road.kind !== 'covered' || road.tunnel || road.pts.length < 2) continue;

    const width = clamp(Math.max(road.width, 2.3), 2.3, 3.8);
    const halfW = width * 0.44;

    for (let i = 0; i < road.pts.length - 1; i++) {
      const a = road.pts[i];
      const b = road.pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1.2) continue;

      const yaw = Math.atan2(dx, dz);
      const count = Math.max(1, Math.round(segLen / step));
      const pieceLen = segLen / count;
      const nx = -dz / segLen;
      const nz = dx / segLen;

      for (let k = 0; k < count; k++) {
        const t0 = k / count;
        const t1 = (k + 1) / count;
        const tm = (t0 + t1) * 0.5;
        const x0 = a[0] + dx * t0;
        const z0 = a[1] + dz * t0;
        const x1 = a[0] + dx * t1;
        const z1 = a[1] + dz * t1;
        const xm = a[0] + dx * tm;
        const zm = a[1] + dz * tm;

        const y0 = terrain.getGroundHeight(x0, z0);
        const y1 = terrain.getGroundHeight(x1, z1);
        const ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, pieceLen);

        roofs.push({
          x: xm,
          y: ym + clearance,
          z: zm,
          yaw,
          pitch,
          len: pieceLen + 0.14,
          width,
        });

        // Alternating staggered pillars along walkway edges
        const side = k % 2 === 0 ? 1 : -1;
        const px = x0 + nx * halfW * side;
        const pz = z0 + nz * halfW * side;
        const pgY = terrain.getGroundHeight(px, pz);
        pillars.push({
          x: px,
          y: pgY - 0.35,
          z: pz,
          height: ym + clearance - (pgY - 0.35),
        });
      }
    }
  }

  if (roofs.length === 0) return;

  // Stylized shallow pitched linkway canopy profile (unit width=1, unit len=1 along Z)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-0.5, 0);
  canopyShape.lineTo(0, 0.18);
  canopyShape.lineTo(0.5, 0);
  canopyShape.lineTo(0.5, 0.08);
  canopyShape.lineTo(0, 0.27);
  canopyShape.lineTo(-0.5, 0.08);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1,
    bevelEnabled: false,
  });
  canopyGeo.translate(0, 0, -0.5);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#ece5d8',
    roughness: 0.62,
    metalness: 0.14,
  });

  const roofMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, roofs.length);
  roofMesh.name = 'nus-covered-walkway-roofs';
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < roofs.length; i++) {
    const r = roofs[i];
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.rotateX(-r.pitch);
    dummy.scale.set(r.width, 1, r.len);
    dummy.updateMatrix();
    roofMesh.setMatrixAt(i, dummy.matrix);
  }
  roofMesh.instanceMatrix.needsUpdate = true;
  parent.add(roofMesh);

  // Slim dark charcoal steel pillars
  const pillarGeo = new THREE.CylinderGeometry(0.065, 0.075, 1, 6);
  pillarGeo.translate(0, 0.5, 0);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#464d56',
    roughness: 0.55,
    metalness: 0.35,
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
  parent.add(pillarMesh);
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
      cTmp.copy(cBot).lerp(cTop, t);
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

function makeSpeciesGeometries(species: number): {
  trunk: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
} {
  // Normalized to roughly 1-unit canopy radius; scaled per tree by radius
  switch (species) {
    case 0: {
      // Singapore Rain Tree: wide iconic umbrella canopy + branching dark trunk
      const tMain = new THREE.CylinderGeometry(0.11, 0.19, 1.05, 6);
      tMain.translate(0, 0.5, 0);

      const b1 = new THREE.CylinderGeometry(0.06, 0.1, 0.65, 5);
      b1.translate(0, 0.32, 0);
      b1.rotateZ(0.55);
      b1.translate(0, 0.85, 0);

      const b2 = new THREE.CylinderGeometry(0.06, 0.1, 0.65, 5);
      b2.translate(0, 0.32, 0);
      b2.rotateZ(-0.52);
      b2.rotateY(2.1);
      b2.translate(0, 0.85, 0);

      const b3 = new THREE.CylinderGeometry(0.055, 0.095, 0.62, 5);
      b3.translate(0, 0.31, 0);
      b3.rotateZ(0.48);
      b3.rotateY(4.2);
      b3.translate(0, 0.85, 0);

      const trunk = mergePartsToColoredGeometry([
        { geo: tMain, color: '#4c382a', topColor: '#624a38' },
        { geo: b1, color: '#584132' },
        { geo: b2, color: '#584132' },
        { geo: b3, color: '#584132' },
      ]);

      // Wide flattened multi-puff parasol crown
      const puffs: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const center = new THREE.IcosahedronGeometry(0.76, 1);
      center.scale(1.22, 0.44, 1.22);
      center.translate(0, 1.56, 0);
      puffs.push({ geo: center, color: '#2f6e33', topColor: '#66aa47' });

      const ringAngles = [0, 1.25, 2.5, 3.77, 5.02];
      for (let i = 0; i < ringAngles.length; i++) {
        const ang = ringAngles[i];
        const puff = new THREE.IcosahedronGeometry(0.54, 1);
        puff.scale(1.12, 0.42, 1.05);
        puff.translate(Math.cos(ang) * 0.68, 1.38 + (i % 2) * 0.08, Math.sin(ang) * 0.68);
        puffs.push({ geo: puff, color: '#2b6530', topColor: '#5ea142' });
      }
      const foliage = mergePartsToColoredGeometry(puffs);
      return { trunk, foliage };
    }

    case 1: {
      // Tropical Palm: slender curved ringed trunk + 7 arching palm fronds + coconuts
      const trunkParts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const segs = 5;
      for (let s = 0; s < segs; s++) {
        const t = s / segs;
        const rBot = 0.11 - t * 0.035;
        const rTop = 0.105 - (t + 0.2) * 0.035;
        const seg = new THREE.CylinderGeometry(rTop, rBot, 0.48, 6);
        seg.rotateZ(0.08 - t * 0.05);
        seg.translate(Math.sin(t * 1.3) * 0.16, 0.22 + s * 0.43, 0);
        trunkParts.push({
          geo: seg,
          color: s % 2 === 0 ? '#775e48' : '#8a6f56',
          topColor: '#91765d',
        });
      }
      const trunk = mergePartsToColoredGeometry(trunkParts);

      const crownX = Math.sin(1.3) * 0.16;
      const crownY = 2.28;
      const frondParts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];

      // Coconuts nestled at crown base
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2;
        const nut = new THREE.IcosahedronGeometry(0.085, 0);
        nut.translate(crownX + Math.cos(ang) * 0.1, crownY - 0.08, Math.sin(ang) * 0.1);
        frondParts.push({ geo: nut, color: '#6d4b2d' });
      }

      // 7 radiating curved palm fronds
      for (let f = 0; f < 7; f++) {
        const ang = (f / 7) * Math.PI * 2 + 0.2;
        const inner = new THREE.ConeGeometry(0.18, 0.65, 4);
        inner.scale(0.85, 1, 0.22);
        inner.rotateX(Math.PI * 0.38);
        inner.translate(0, 0.06, 0.34);
        inner.rotateY(ang);
        inner.translate(crownX, crownY, 0);
        frondParts.push({ geo: inner, color: '#3b8234', topColor: '#6fb84a' });

        const tip = new THREE.ConeGeometry(0.14, 0.62, 4);
        tip.scale(0.75, 1, 0.2);
        tip.rotateX(Math.PI * 0.68);
        tip.translate(0, -0.06, 0.84);
        tip.rotateY(ang);
        tip.translate(crownX, crownY, 0);
        frondParts.push({ geo: tip, color: '#4d963b', topColor: '#7ec452' });
      }
      const foliage = mergePartsToColoredGeometry(frondParts);
      return { trunk, foliage };
    }

    case 2: {
      // Angsana / Broadleaf Tropical Tree: sturdy trunk + rounded layered foliage clusters
      const t = new THREE.CylinderGeometry(0.1, 0.17, 1.0, 6);
      t.translate(0, 0.48, 0);
      const trunk = mergePartsToColoredGeometry([
        { geo: t, color: '#594232', topColor: '#705540' },
      ]);

      const c0 = new THREE.IcosahedronGeometry(0.68, 1);
      c0.scale(1.05, 0.9, 1.05);
      c0.translate(0, 1.38, 0);

      const c1 = new THREE.IcosahedronGeometry(0.5, 1);
      c1.translate(0.45, 1.15, 0.28);

      const c2 = new THREE.IcosahedronGeometry(0.48, 1);
      c2.translate(-0.42, 1.18, 0.22);

      const c3 = new THREE.IcosahedronGeometry(0.46, 1);
      c3.translate(0.06, 1.14, -0.46);

      const foliage = mergePartsToColoredGeometry([
        { geo: c0, color: '#387d39', topColor: '#6db54b' },
        { geo: c1, color: '#327234', topColor: '#63a944' },
        { geo: c2, color: '#357836', topColor: '#68b048' },
        { geo: c3, color: '#2f6a31', topColor: '#5da140' },
      ]);
      return { trunk, foliage };
    }

    case 3: {
      // Bougainvillea / Tropical Shrub: lush bushy mound + vibrant magenta/coral blossoms
      const stem = new THREE.CylinderGeometry(0.06, 0.09, 0.35, 5);
      stem.translate(0, 0.16, 0);
      const trunk = mergePartsToColoredGeometry([{ geo: stem, color: '#543f2f' }]);

      const parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const b0 = new THREE.IcosahedronGeometry(0.58, 1);
      b0.scale(1.15, 0.72, 1.15);
      b0.translate(0, 0.42, 0);
      parts.push({ geo: b0, color: '#2f6b33', topColor: '#529340' });

      const b1 = new THREE.IcosahedronGeometry(0.42, 1);
      b1.scale(1.1, 0.75, 1.05);
      b1.translate(0.36, 0.34, 0.24);
      parts.push({ geo: b1, color: '#2d6631', topColor: '#4c8d3c' });

      const b2 = new THREE.IcosahedronGeometry(0.4, 1);
      b2.scale(1.05, 0.75, 1.1);
      b2.translate(-0.34, 0.32, -0.2);
      parts.push({ geo: b2, color: '#2d6631', topColor: '#4c8d3c' });

      // Vibrant bougainvillea magenta & coral blossom puffs
      const blossomPos: [number, number, number, string][] = [
        [0.24, 0.72, 0.18, '#de3c7f'],
        [-0.28, 0.68, 0.22, '#e84d8a'],
        [0.05, 0.78, -0.24, '#f05f72'],
        [0.48, 0.52, -0.1, '#d93778'],
        [-0.45, 0.5, 0.12, '#ec5584'],
      ];
      for (let i = 0; i < blossomPos.length; i++) {
        const [bx, by, bz, col] = blossomPos[i];
        const fl = new THREE.IcosahedronGeometry(0.18, 0);
        fl.translate(bx, by, bz);
        parts.push({ geo: fl, color: col, topColor: '#ff96ba' });
      }
      const foliage = mergePartsToColoredGeometry(parts);
      return { trunk, foliage };
    }

    default: {
      // 4: Frangipani / Ornamental Tree: sculptural forked pale trunk + airy crown with cream/gold accents
      const t0 = new THREE.CylinderGeometry(0.08, 0.13, 0.75, 6);
      t0.translate(0, 0.36, 0);
      const t1 = new THREE.CylinderGeometry(0.055, 0.08, 0.55, 5);
      t1.translate(0, 0.26, 0);
      t1.rotateZ(0.46);
      t1.translate(0, 0.66, 0);
      const t2 = new THREE.CylinderGeometry(0.055, 0.08, 0.55, 5);
      t2.translate(0, 0.26, 0);
      t2.rotateZ(-0.44);
      t2.rotateY(2.2);
      t2.translate(0, 0.66, 0);

      const trunk = mergePartsToColoredGeometry([
        { geo: t0, color: '#877f73', topColor: '#a29a8d' },
        { geo: t1, color: '#968e82' },
        { geo: t2, color: '#968e82' },
      ]);

      const parts: { geo: THREE.BufferGeometry; color: string; topColor?: string }[] = [];
      const crownOffsets: [number, number, number, number][] = [
        [0, 1.24, 0, 0.52],
        [0.42, 1.12, 0.14, 0.42],
        [-0.36, 1.14, -0.24, 0.42],
        [-0.1, 1.1, 0.38, 0.38],
      ];
      for (let i = 0; i < crownOffsets.length; i++) {
        const [ox, oy, oz, rad] = crownOffsets[i];
        const puff = new THREE.IcosahedronGeometry(rad, 1);
        puff.scale(1.1, 0.68, 1.1);
        puff.translate(ox, oy, oz);
        parts.push({ geo: puff, color: '#4e8f44', topColor: '#86c45c' });
      }
      // Cream & warm-yellow frangipani flower clusters
      const blooms: [number, number, number][] = [
        [0.16, 1.54, 0.12],
        [-0.26, 1.44, -0.14],
        [0.44, 1.36, 0.2],
        [-0.12, 1.36, 0.42],
      ];
      for (let i = 0; i < blooms.length; i++) {
        const fl = new THREE.IcosahedronGeometry(0.14, 0);
        fl.translate(blooms[i][0], blooms[i][1], blooms[i][2]);
        parts.push({ geo: fl, color: '#f7ebb8', topColor: '#fffdf2' });
      }

      const foliage = mergePartsToColoredGeometry(parts);
      return { trunk, foliage };
    }
  }
}

function buildTropicalTrees(
  trees: [number, number, number, number][],
  terrain: TerrainSystem,
  parent: THREE.Group
): void {
  const buckets: [number, number, number][][] = [[], [], [], [], []];
  for (let i = 0; i < trees.length; i++) {
    const [x, z, r, sp] = trees[i];
    const idx = clamp(Math.floor(sp), 0, 4);
    buckets[idx].push([x, z, r]);
  }

  const trunkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
  });

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let sp = 0; sp < 5; sp++) {
    const list = buckets[sp];
    if (list.length === 0) continue;

    const { trunk, foliage } = makeSpeciesGeometries(sp);
    const trunkMesh = new THREE.InstancedMesh(trunk, trunkMat, list.length);
    const foliageMesh = new THREE.InstancedMesh(foliage, foliageMat, list.length);
    trunkMesh.name = `nus-trees-trunk-${sp}`;
    foliageMesh.name = `nus-trees-foliage-${sp}`;
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    foliageMesh.castShadow = true;
    foliageMesh.receiveShadow = true;

    for (let i = 0; i < list.length; i++) {
      const [x, z, radius] = list[i];
      const y = terrain.getGroundHeight(x, z) - 0.18;
      const seed = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const rnd = seed - Math.floor(seed);
      const rnd2 = (Math.sin(x * 41.3 + z * 19.7) * 43758.5453) % 1;
      const u2 = rnd2 < 0 ? rnd2 + 1 : rnd2;

      const scaleXZ =
        sp === 3
          ? clamp(radius * 0.48, 1.1, 2.4)
          : sp === 1
            ? clamp(radius * 0.72, 2.4, 4.6)
            : clamp(radius * 0.95, 2.6, 6.8);
      const scaleY = scaleXZ * (0.88 + u2 * 0.28);

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rnd * Math.PI * 2, (u2 - 0.5) * 0.07);
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(i, dummy.matrix);
      foliageMesh.setMatrixAt(i, dummy.matrix);

      // Subtle painterly per-tree color warmth variation
      const bright = 0.88 + rnd * 0.22;
      tint.setRGB(
        bright * (0.96 + u2 * 0.09),
        bright * (0.98 + (1 - u2) * 0.06),
        bright * 0.94
      );
      foliageMesh.setColorAt(i, tint);
      trunkMesh.setColorAt(i, tint.setScalar(0.92 + rnd * 0.14));
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
    if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;

    parent.add(trunkMesh);
    parent.add(foliageMesh);
  }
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
    if (road.tunnel || road.bridge) continue;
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
    roughness: 0.3,
    metalness: 0.0,
  });

  if (lamps.length === 0) return globeMat;

  // Pole + modern curved luminaire arm
  const poleStem = new THREE.CylinderGeometry(0.055, 0.095, 5.4, 6);
  poleStem.translate(0, 2.7, 0);
  const poleArm = new THREE.BoxGeometry(0.09, 0.09, 0.85);
  poleArm.translate(0, 5.38, 0.36);
  const poleCap = new THREE.CylinderGeometry(0.18, 0.24, 0.14, 7);
  poleCap.translate(0, 5.42, 0.72);
  const poleGeo = mergePartsToColoredGeometry([
    { geo: poleStem, color: '#39404a', topColor: '#4a525e' },
    { geo: poleArm, color: '#454c57' },
    { geo: poleCap, color: '#3a414b' },
  ]);

  const poleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.35,
  });

  const globeGeo = new THREE.SphereGeometry(0.19, 8, 6);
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

  parent.add(poleMesh);
  parent.add(globeMesh);
  return globeMat;
}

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

  // 1. Batch all campus buildings cleanly grouped by architectural style
  for (let i = 0; i < world.buildings.length; i++) {
    const b: BuildingDef = world.buildings[i];
    if (skipBuildingIds?.has(b.id)) continue;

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

    // Sample terrain corners + centroid so zero buildings float on Kent Ridge slopes
    let minGroundY = terrain.getGroundHeight(b.cx, b.cz);
    let maxGroundY = minGroundY;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let k = 0; k < outer.length; k++) {
      const [px, pz] = outer[k];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
      const gY = terrain.getGroundHeight(px, pz);
      if (gY < minGroundY) minGroundY = gY;
      if (gY > maxGroundY) maxGroundY = gY;
    }

    const bldgHeight = Math.max(b.height || 8, 3.2);
    const hasMinH = typeof b.minHeight === 'number' && b.minHeight > 0.4;
    const bottomY = hasMinH ? maxGroundY + b.minHeight! : minGroundY - 4.0;
    const topY = maxGroundY + Math.max(bldgHeight, hasMinH ? b.minHeight! + 3.0 : 3.2);

    const style: BuildingStyle = STYLE_PALETTES[b.style] ? b.style : 'generic';
    const palette = STYLE_PALETTES[style];
    const wallBatch = getWallBatch(style);

    // Subtle deterministic per-building warmth & brightness variation
    const hVal = hashStr(b.id);
    const jitter = 0.94 + hVal * 0.12;
    const warmShift = (hashStr(b.id + '_w') - 0.5) * 0.05;
    const tintR = clamp(jitter + warmShift, 0.85, 1.08);
    const tintG = clamp(jitter, 0.85, 1.06);
    const tintB = clamp(jitter - warmShift, 0.85, 1.06);

    appendWallRing(wallBatch, outer, bottomY, minGroundY, topY, tintR, tintG, tintB);
    for (let h = 0; h < holes.length; h++) {
      appendWallRing(wallBatch, holes[h], bottomY, minGroundY, topY, tintR * 0.92, tintG * 0.92, tintB * 0.92);
    }

    // Roof geometry
    roofCol.set(palette.roofColor).multiplyScalar(0.95 + hVal * 0.1);
    const roofType = b.roof ?? 'flat';
    if (roofType === 'hip' || roofType === 'gable' || roofType === 'dome' || roofType === 'curved') {
      const minDim = Math.min(maxX - minX, maxZ - minZ);
      const useSlate = style === 'sports' || style === 'transit' || style === 'glass';
      terraCol.copy(useSlate ? slateCol : new THREE.Color('#bc6244')).multiplyScalar(0.92 + hVal * 0.16);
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
        terraCol
      );
    } else {
      appendFlatRoofAndParapet(roofBatch, outer, holes, topY, roofCol);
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

  // Create one batched wall Mesh per style with glowing window emissiveMap
  const emissiveMaterials: { mat: THREE.MeshStandardMaterial; boost: number }[] = [];

  for (const [style, batch] of wallBatches.entries()) {
    const geo = batch.toBufferGeometry();
    if (!geo) continue;

    const palette = STYLE_PALETTES[style];
    const { map, emissiveMap } = createFacadeTextures(style, palette);
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap,
      emissiveIntensity: 0,
      vertexColors: true,
      roughness: palette.roughness,
      metalness: palette.metalness,
    });

    emissiveMaterials.push({ mat, boost: palette.emissiveBoost });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `nus-buildings-${style}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const roofGeo = roofBatch.toBufferGeometry();
  if (roofGeo) {
    const roofMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.name = 'nus-building-roofs';
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);
  }

  const pitchedGeo = pitchedBatch.toBufferGeometry();
  if (pitchedGeo) {
    const pitchedMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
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
  buildCoveredWalkways(world.roads, terrain, group);

  // 4. Instanced Tropical Trees (~2,148 trees across 5 stylized species)
  buildTropicalTrees(world.trees, terrain, group);

  // 5. Campus Streetlamps along campus & covered roads
  const lampGlobeMat = buildStreetlamps(world.roads, terrain, group);

  // Register all generated colliders into terrain spatial hash
  terrain.addColliders(colliders);
  scene.add(group);

  let currentGlow = -1;

  return {
    group,
    colliders,
    update(_dt: number, nightFactor: number): void {
      // Smooth dusk-to-night ramp for warm windows & streetlamps
      const glow = clamp((nightFactor - 0.16) / 0.58, 0, 1);
      const smoothGlow = glow * glow * (3 - 2 * glow);
      if (Math.abs(smoothGlow - currentGlow) < 0.002) return;
      currentGlow = smoothGlow;

      for (let i = 0; i < emissiveMaterials.length; i++) {
        const entry = emissiveMaterials[i];
        entry.mat.emissiveIntensity = smoothGlow * entry.boost * 0.44;
      }
      lampGlobeMat.emissiveIntensity = 0.06 + smoothGlow * 2.55;
    },
  };
}
