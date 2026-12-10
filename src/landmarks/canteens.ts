import * as THREE from 'three';
import type { ColliderBox, LandmarkBuildResult, TerrainQuery, WorldData } from '../types';
import {
  clipPolyToConvex,
  createFacadeMaterial,
  distToPolyEdges,
  localToWorldXZ,
  makeRotatedBoxCollider,
  makePolygonCollider,
  pointInPoly,
  rectPoly,
  signedAreaXZ,
  type GlowTarget,
} from './geom';

/**
 * Walk-in NUS canteen interiors: open-sided, roofed hawker-style halls with a stall row
 * (illuminated signboards + menu boards from one canvas atlas), counters, tray return,
 * instanced table sets, pillars, slowly turning ceiling fans and fluorescent tubes.
 *
 * Kent Ridge is hilly (6–8 m of fall across each footprint), so floors, ceilings and roofs
 * follow the terrain rather than sitting on one flat datum. Stall rows are anchored on the
 * named canteen NPCs in src/game/content.ts (Auntie Mei, Auntie Rosie, Uncle Seng): each NPC
 * stands at row-local (0, 0) behind their counter, facing customers along the NPC's yaw.
 *
 * Draw calls per canteen: floor, roof shell, stalls+fixtures, signs/menus atlas, tables,
 * pillars, fans, light tubes (8) — plus 2 for Frontier's upper storeys and 1 for its canopy.
 */

type P2 = [number, number];

interface StallRowSpec {
  /** Row origin (an NPC position) and yaw (NPC facing; row-local +Z points at customers). */
  ox: number;
  oz: number;
  rotY: number;
  /** Explicit stall names by slot index (slot k is centred at row-local x = k * STALL_W). */
  named: Record<number, string>;
  /** Names used, in order, for the remaining slots. */
  fill: string[];
}

interface CanteenSpec {
  id: string;
  title: string;
  replaceIds: string[];
  footprint: P2[];
  row: StallRowSpec;
  /** Clear height from floor to ceiling. */
  ceilH: number;
  floorTint: number;
  stoolColor: number;
  /** Point the outside name sign should face. */
  signToward: P2;
  /** Optional solid upper storeys sitting on the hall (Frontier). */
  upper?: { poly: P2[]; height: number };
  /** Optional open canopies on posts (replacing a generic OSM shelter that overlapped the hall). */
  canopies?: { polys: P2[][]; height: number };
}

const STALL_W = 3.2;
const STALL_BACK = -3.0;
const COUNTER_FRONT = 1.05;
const STALL_TOP = 3.3;

// Footprints were derived from the OSM building polygons (world.json) unioned with a strip
// that contains each NPC's stall row; Techno Edge's open seating hall sits beside the OSM
// building (kept as the enclosed block) around the canteen marker where Auntie Mei stands.
const SPECS: CanteenSpec[] = [
  {
    id: 'techno-edge',
    title: 'TECHNO EDGE',
    replaceIds: [],
    footprint: [
      [-525.07, -151.78],
      [-516.73, -173.21],
      [-495.86, -165.1],
      [-504.19, -143.66],
    ],
    row: {
      ox: -519,
      oz: -158,
      rotY: 1.2,
      named: { 0: 'Chicken Rice', [-1]: 'Mixed Veg Rice', [-2]: 'Western', 1: 'Ban Mian' },
      fill: ['Yong Tau Foo', 'Indian', 'Drinks', 'Malay'],
    },
    ceilH: 4.6,
    floorTint: 0xd8d2c6,
    stoolColor: 0x2f8f83,
    signToward: [-480, -150],
  },
  {
    id: 'the-deck',
    title: 'THE DECK',
    replaceIds: ['w140087193'],
    footprint: [
      [-409.17, 231.59], [-408.05, 193.36], [-408.99, 191.88], [-415.47, 196.38],
      [-419.65, 191.9], [-428.91, 186.83], [-436.36, 184.74], [-447.11, 188.32],
      [-455.77, 194.29], [-465.32, 197.87], [-459.91, 212.35], [-457.56, 219.37],
      [-466.81, 229.81], [-456.67, 237.87], [-449.5, 242.34], [-439.65, 244.74],
      [-426.51, 242.94], [-417.86, 239.66], [-411.59, 232.2], [-412.26, 231.5],
    ],
    row: {
      ox: -412,
      oz: 212,
      rotY: -1.6,
      named: { 0: 'Drinks', 1: 'Yong Tau Foo', [-1]: 'Western', 2: 'Mala Xiang Guo' },
      fill: ['Chicken Rice', 'Malay', 'Japanese', 'Korean', 'Indian', 'Mixed Veg Rice', 'Vegetarian'],
    },
    ceilH: 4.8,
    floorTint: 0xcfc6b6,
    stoolColor: 0xd9682b,
    signToward: [-440, 270],
  },
  {
    id: 'frontier',
    title: 'FRONTIER',
    replaceIds: ['w141910213', 'w874067395'],
    footprint: [
      [432.69, 14.57], [435.58, 18.8], [433.12, 20.02], [443.7, 41.91], [460.86, 32.96],
      [492.65, 33.11], [498.32, 18.03], [510.86, 22.81], [516.38, 7.44], [498.02, 1.01],
      [500.86, -7.94], [482.79, -14.06], [436.97, 7.58], [438.46, 10.63],
    ],
    row: {
      ox: 437.5,
      oz: 15.4,
      rotY: 0.6,
      named: { 0: 'Mala Xiang Guo', 1: 'Chicken Rice', 2: 'Japanese' },
      fill: ['Korean', 'Mixed Veg Rice', 'Indian', 'Western', 'Drinks', 'Yong Tau Foo'],
    },
    ceilH: 5.2,
    floorTint: 0xd6d3cc,
    stoolColor: 0x2b5f9e,
    signToward: [470, 70],
    upper: {
      poly: [
        [433.12, 20.02], [441.1, 36.52], [443.7, 41.91], [460.86, 32.96], [492.65, 33.11],
        [498.32, 18.03], [502.47, 19.61], [510.86, 22.81], [516.38, 7.44], [506.27, 3.9],
        [502.83, 2.69], [499.75, 1.63], [498.02, 1.01], [500.86, -7.94], [494.02, -10.25],
        [484.59, -13.45], [482.79, -14.06], [461.51, -4.06], [459.73, -3.23], [458.4, -2.59],
        [452.99, -0.06], [450.95, 0.95], [436.97, 7.58], [439.72, 13.22], [440.77, 16.23],
      ],
      height: 26.4,
    },
    canopies: {
      polys: [
        [
          [432.85, 20.15], [423.95, 24.55], [418.24, 28.58], [402.19, 23.67], [396.82, 16.46],
          [379.79, 16.43], [374.17, 24.6], [428.21, 44.21], [440.84, 36.68],
        ],
      ],
      height: 3.5,
    },
  },
];

// ---------------------------------------------------------------------------
// Generic stall content (no real vendor brands)
// ---------------------------------------------------------------------------

interface StallStyle {
  sub: string;
  bg: string;
  fg: string;
  accent: string;
  menu: [string, string][];
}

const STALL_STYLES: Record<string, StallStyle> = {
  'Chicken Rice': {
    sub: 'Roasted · Steamed · Char Siew',
    bg: '#b8261f', fg: '#fff6e0', accent: '#f6c445',
    menu: [['Steamed Chicken Rice', '3.80'], ['Roasted Chicken Rice', '3.80'], ['Char Siew Rice', '4.00'], ['Add Egg', '0.80']],
  },
  'Mixed Veg Rice': {
    sub: '2 Veg 1 Meat · Curry Gravy',
    bg: '#2f7d3a', fg: '#f7fbe9', accent: '#f2d64b',
    menu: [['1 Meat 2 Veg', '3.50'], ['2 Meat 1 Veg', '4.20'], ['Fish / Prawn +', '1.50'], ['Extra Veg', '0.80']],
  },
  Western: {
    sub: 'Chicken Chop · Fish & Chips',
    bg: '#1f3a5f', fg: '#ffffff', accent: '#e94e3c',
    menu: [['Chicken Chop', '6.50'], ['Fish & Chips', '6.80'], ['Aglio Olio', '5.50'], ['Add Fries', '1.50']],
  },
  'Mala Xiang Guo': {
    sub: 'Choose Your Spice Level',
    bg: '#8e1414', fg: '#ffe6a3', accent: '#ff9b2f',
    menu: [['Veg (per 100g)', '2.20'], ['Meat (per 100g)', '3.00'], ['Spice: Mild / Med / Hot', ''], ['Rice', '0.50']],
  },
  'Yong Tau Foo': {
    sub: 'Soup · Dry · Laksa',
    bg: '#f1ece0', fg: '#7a1e12', accent: '#c7362a',
    menu: [['6 Pieces + Noodles', '4.50'], ['Extra Piece', '0.70'], ['Laksa Gravy', '0.80'], ['Dry / Soup', '']],
  },
  Drinks: {
    sub: 'Kopi · Teh · Milo · Juice',
    bg: '#f4b41a', fg: '#3a1f0b', accent: '#7a3e12',
    menu: [['Kopi / Teh', '1.20'], ['Milo Dinosaur', '2.50'], ['Lime Juice', '1.80'], ['Fresh Juice', '2.80']],
  },
  Indian: {
    sub: 'Prata · Briyani · Thosai',
    bg: '#e07a1f', fg: '#ffffff', accent: '#2a7a3a',
    menu: [['Plain Prata', '1.20'], ['Egg Prata', '1.80'], ['Chicken Briyani', '6.00'], ['Masala Thosai', '3.50']],
  },
  Malay: {
    sub: 'Nasi Padang · Mee Rebus',
    bg: '#16734f', fg: '#fff6d8', accent: '#f0c419',
    menu: [['Nasi Padang', '4.50'], ['Mee Rebus', '3.50'], ['Ayam Penyet', '5.50'], ['Teh Tarik', '1.50']],
  },
  Japanese: {
    sub: 'Don · Ramen · Katsu',
    bg: '#20232a', fg: '#ffffff', accent: '#d7263d',
    menu: [['Chicken Katsu Don', '5.80'], ['Shoyu Ramen', '6.00'], ['Teriyaki Set', '6.20'], ['Miso Soup', '1.00']],
  },
  Korean: {
    sub: 'Bibimbap · Kimchi Stew',
    bg: '#2d4f9c', fg: '#ffffff', accent: '#e8423b',
    menu: [['Bibimbap', '5.80'], ['Kimchi Jjigae', '6.00'], ['Spicy Pork Rice', '6.20'], ['Add Cheese', '1.00']],
  },
  'Ban Mian': {
    sub: 'Handmade Noodles · Fish Soup',
    bg: '#6b3e1f', fg: '#fff3dc', accent: '#f2b33d',
    menu: [['Ban Mian (Soup)', '4.00'], ['Dry Chilli Ban Mian', '4.50'], ['Sliced Fish Soup', '5.50'], ['Add Egg', '0.80']],
  },
  Vegetarian: {
    sub: 'Meatless Bee Hoon · Veg Rice',
    bg: '#5c8f2c', fg: '#ffffff', accent: '#f5e663',
    menu: [['Veg Bee Hoon', '2.50'], ['Veg Rice 3 Dishes', '3.50'], ['Mock Meat +', '1.00'], ['Soya Milk', '1.30']],
  },
};

// ---------------------------------------------------------------------------
// Small geometry batching helpers
// ---------------------------------------------------------------------------

class Batch {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private tmpN = new THREE.Matrix3();
  private v = new THREE.Vector3();

  addGeo(src: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color | number): void {
    const c = typeof color === 'number' ? new THREE.Color(color) : color;
    const p = src.getAttribute('position');
    const n = src.getAttribute('normal');
    const u = src.getAttribute('uv');
    const base = this.pos.length / 3;
    this.tmpN.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(n, i).applyMatrix3(this.tmpN).normalize();
      this.nor.push(this.v.x, this.v.y, this.v.z);
      if (u) this.uv.push(u.getX(i), u.getY(i));
      else this.uv.push(0, 0);
      this.col.push(c.r, c.g, c.b);
    }
    const index = src.getIndex();
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  /** Quad from 4 corners (counter-clockwise seen from the front), uv rect [u0,v0,u1,v1]. */
  addQuad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uvr: number[], color: THREE.Color | number = 0xffffff): void {
    const cc = typeof color === 'number' ? new THREE.Color(color) : color;
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(d, a);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(nn.x, nn.y, nn.z);
      this.col.push(cc.r, cc.g, cc.b);
    }
    this.uv.push(uvr[0], uvr[1], uvr[2], uvr[1], uvr[2], uvr[3], uvr[0], uvr[3]);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addTri(a: number[], b: number[], c: number[], color: THREE.Color, uvScale = 0): void {
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nn.x, nn.y, nn.z);
      this.uv.push(p[0] * uvScale, p[2] * uvScale);
      this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2);
  }

  get empty(): boolean {
    return this.idx.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function boxMatrix(x: number, y: number, z: number, rotY: number, sx: number, sy: number, sz: number): THREE.Matrix4 {
  _q.setFromAxisAngle(UP, rotY);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Triangulates a polygon then splits triangles until every edge is shorter than maxEdge. */
function tessellatePoly(poly: P2[], maxEdge: number): P2[][] {
  const contour = poly.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const out: P2[][] = [];
  const stack: P2[][] = tris.map((t) => [poly[t[0]], poly[t[1]], poly[t[2]]]);
  const d = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  while (stack.length) {
    const t = stack.pop()!;
    const l0 = d(t[0], t[1]);
    const l1 = d(t[1], t[2]);
    const l2 = d(t[2], t[0]);
    const lm = Math.max(l0, l1, l2);
    if (lm <= maxEdge || out.length > 20000) {
      out.push(t);
      continue;
    }
    let a: P2, b: P2, c: P2;
    if (lm === l0) [a, b, c] = [t[0], t[1], t[2]];
    else if (lm === l1) [a, b, c] = [t[1], t[2], t[0]];
    else [a, b, c] = [t[2], t[0], t[1]];
    const m: P2 = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    stack.push([a, m, c], [m, b, c]);
  }
  return out;
}

/** Emits a terrain-following surface; faceUp decides the winding. */
function addSurface(batch: Batch, poly: P2[], yAt: (x: number, z: number) => number, faceUp: boolean, color: THREE.Color, uvScale: number): void {
  for (const t of tessellatePoly(poly, 2.6)) {
    const a = [t[0][0], yAt(t[0][0], t[0][1]), t[0][1]];
    const b = [t[1][0], yAt(t[1][0], t[1][1]), t[1][1]];
    const c = [t[2][0], yAt(t[2][0], t[2][1]), t[2][1]];
    // Normal of (a,b,c) is (b-a)x(c-a); its Y sign decides orientation
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny > 0 === faceUp) batch.addTri(a, b, c, color, uvScale);
    else batch.addTri(a, c, b, color, uvScale);
  }
}

/** Outward-facing vertical skirt between two terrain-following height functions along a polygon. */
function addSkirt(
  batch: Batch,
  poly: P2[],
  yLo: (x: number, z: number) => number,
  yHi: (x: number, z: number) => number,
  color: THREE.Color,
  uvBase?: number
): void {
  const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % n];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) continue;
    const nx = (sign * (z2 - z1)) / len;
    const nz = (-sign * (x2 - x1)) / len;
    const segs = Math.max(1, Math.ceil(len / 3));
    let uAcc = 0;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const ax = x1 + (x2 - x1) * t0;
      const az = z1 + (z2 - z1) * t0;
      const bx = x1 + (x2 - x1) * t1;
      const bz = z1 + (z2 - z1) * t1;
      const a0 = new THREE.Vector3(ax, yLo(ax, az), az);
      const b0 = new THREE.Vector3(bx, yLo(bx, bz), bz);
      const b1 = new THREE.Vector3(bx, yHi(bx, bz), bz);
      const a1 = new THREE.Vector3(ax, yHi(ax, az), az);
      const segLen = len / segs;
      const uvr = uvBase === undefined ? [0, 0, 0, 0] : [uAcc, 0, uAcc + segLen, 0];
      // Order so the face normal points along (nx, nz)
      const ex = (bx - ax) / segLen;
      const ez = (bz - az) / segLen;
      // (b0-a0) x (a1-a0) has horizontal normal ∝ (ez, -ex) * up
      const facesOut = ez * nx - ex * nz > 0;
      if (uvBase !== undefined) {
        // facade UVs: U along edge, V = absolute height above uvBase
        const base = batch.pos.length / 3;
        const pts = facesOut ? [a0, b0, b1, a1] : [b0, a0, a1, b1];
        const us = facesOut ? [uAcc, uAcc + segLen, uAcc + segLen, uAcc] : [uAcc + segLen, uAcc, uAcc, uAcc + segLen];
        for (let k = 0; k < 4; k++) {
          batch.pos.push(pts[k].x, pts[k].y, pts[k].z);
          batch.nor.push(nx, 0, nz);
          batch.uv.push(us[k], pts[k].y - uvBase);
          batch.col.push(color.r, color.g, color.b);
        }
        batch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else if (facesOut) batch.addQuad(a0, b0, b1, a1, uvr, color);
      else batch.addQuad(b0, a0, a1, b1, uvr, color);
      uAcc += segLen;
    }
  }
}

// ---------------------------------------------------------------------------
// Canvas atlas for stall signs, menu boards, canteen name signs and tray-return signage
// ---------------------------------------------------------------------------

interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

class SignAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private rowH = 0;
  private cache = new Map<string, AtlasRect>();
  constructor(readonly W = 2048, readonly H = 2048) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#222';
    this.ctx.fillRect(0, 0, W, H);
  }
  get(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): AtlasRect {
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (this.x + w > this.W) {
      this.x = 0;
      this.y += this.rowH;
      this.rowH = 0;
    }
    if (this.y + h > this.H) {
      // Atlas full: reuse the first rect rather than overflow
      return this.cache.values().next().value ?? { u0: 0, v0: 0, u1: 1, v1: 1 };
    }
    const c = this.ctx;
    c.save();
    c.translate(this.x, this.y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    draw(c, w, h);
    c.restore();
    const pad = 1.5;
    const r: AtlasRect = {
      u0: (this.x + pad) / this.W,
      u1: (this.x + w - pad) / this.W,
      v1: 1 - (this.y + pad) / this.H,
      v0: 1 - (this.y + h - pad) / this.H,
    };
    this.x += w;
    this.rowH = Math.max(this.rowH, h);
    this.cache.set(key, r);
    return r;
  }
}

const FONT = '"Archivo", "Inter", "Helvetica Neue", Arial, sans-serif';
const COND = '"Barlow Condensed", "Archivo Narrow", "Arial Narrow", Arial, sans-serif';

function fitText(c: CanvasRenderingContext2D, text: string, weight: string, size: number, family: string, maxW: number): void {
  let s = size;
  c.font = `${weight} ${s}px ${family}`;
  while (c.measureText(text).width > maxW && s > 10) {
    s -= 2;
    c.font = `${weight} ${s}px ${family}`;
  }
}

function drawStallSign(c: CanvasRenderingContext2D, w: number, h: number, name: string, num: string): void {
  const st = STALL_STYLES[name];
  c.fillStyle = st.bg;
  c.fillRect(0, 0, w, h);
  // Lightbox sheen
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.14)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // Stall number plate
  c.fillStyle = st.accent;
  c.fillRect(10, 12, 74, h - 24);
  c.fillStyle = st.bg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 40px ${COND}`;
  c.fillText(num, 47, h / 2 + 2);
  // Title & sub line
  c.fillStyle = st.fg;
  c.textAlign = 'left';
  fitText(c, name.toUpperCase(), '800', 62, COND, w - 120);
  c.fillText(name.toUpperCase(), 100, h * 0.42);
  c.globalAlpha = 0.9;
  fitText(c, st.sub, '600', 24, FONT, w - 120);
  c.fillText(st.sub, 102, h * 0.8);
  c.globalAlpha = 1;
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
}

function drawMenu(c: CanvasRenderingContext2D, w: number, h: number, name: string): void {
  const st = STALL_STYLES[name];
  c.fillStyle = '#fbf7ee';
  c.fillRect(0, 0, w, h);
  c.fillStyle = st.bg;
  c.fillRect(0, 0, w, 46);
  c.fillStyle = st.fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 30px ${COND}`;
  c.fillText('MENU', w / 2, 24);
  // Food photo tiles (abstract plates)
  const tiles = 3;
  const tw = (w - 16 * (tiles + 1)) / tiles;
  for (let i = 0; i < tiles; i++) {
    const x = 16 + i * (tw + 16);
    c.fillStyle = '#3b2e25';
    c.fillRect(x, 58, tw, 74);
    c.fillStyle = '#f2efe8';
    c.beginPath();
    c.ellipse(x + tw / 2, 95, tw * 0.38, 28, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ['#d9a441', '#c4562f', '#7fa346', '#b88a5a'][(i + name.length) % 4];
    c.beginPath();
    c.ellipse(x + tw / 2 - 4, 92, tw * 0.24, 16, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.textAlign = 'left';
  let y = 158;
  for (const [item, price] of st.menu) {
    c.fillStyle = '#1d1b18';
    fitText(c, item, '600', 22, FONT, w - 110);
    c.fillText(item, 18, y);
    if (price) {
      c.textAlign = 'right';
      c.fillStyle = st.bg === '#f1ece0' ? '#7a1e12' : st.bg;
      c.font = `800 24px ${COND}`;
      c.fillText(`$${price}`, w - 16, y);
      c.textAlign = 'left';
    }
    y += 26;
  }
}

function drawNameSign(c: CanvasRenderingContext2D, w: number, h: number, title: string): void {
  c.fillStyle = '#003d7c';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ef7c00';
  c.fillRect(0, h - 14, w, 14);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, title, '800', 96, COND, w - 80);
  c.fillText(title, w / 2, h * 0.46);
}

function drawTraySign(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#1f7a45';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'TRAY RETURN', '800', 64, COND, w - 40);
  c.fillText('TRAY RETURN', w / 2, h * 0.4);
  c.font = `600 24px ${FONT}`;
  c.fillText('Please return your trays · Thank you!', w / 2, h * 0.78);
}

function makeFloorTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d')!;
  let seed = 91;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const n = 4;
  const t = S / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = 228 + Math.floor(rnd() * 16) - 8;
      c.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      c.fillRect(i * t, j * t, t, t);
      for (let k = 0; k < 40; k++) {
        const s = Math.floor(rnd() * 60) + 150;
        c.fillStyle = `rgba(${s},${s - 6},${s - 14},0.25)`;
        c.fillRect(i * t + rnd() * t, j * t + rnd() * t, 2, 2);
      }
    }
  }
  c.strokeStyle = 'rgba(110,104,94,0.8)';
  c.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    c.beginPath();
    c.moveTo(i * t, 0);
    c.lineTo(i * t, S);
    c.stroke();
    c.beginPath();
    c.moveTo(0, i * t);
    c.lineTo(S, i * t);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Instanced prop geometries (built once, shared)
// ---------------------------------------------------------------------------

function makeTableSetGeo(stoolColor: number): THREE.BufferGeometry {
  // A fixed 4-seat hawker table: laminate top on a steel pedestal with 4 attached round stools.
  const b = new Batch();
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.74, 0, 0, 1.2, 0.04, 0.75), 0xf2efe6);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.71, 0, 0, 1.18, 0.03, 0.73), 0x8c8a86);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.36, 0, 0, 0.1, 0.7, 0.1), 0x6e7178);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.03, 0, 0, 1.6, 0.04, 0.08), 0x6e7178);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.03, 0, 0, 0.08, 0.04, 1.5), 0x6e7178);
  const seatGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12);
  for (const sx of [-0.35, 0.35]) {
    for (const sz of [-0.62, 0.62]) {
      b.addGeo(seatGeo, boxMatrix(sx, 0.45, sz, 0, 1, 1, 1), stoolColor);
      b.addGeo(UNIT_BOX, boxMatrix(sx, 0.22, sz, 0, 0.05, 0.44, 0.05), 0x6e7178);
      b.addGeo(UNIT_BOX, boxMatrix(sx, 0.03, sz * 0.5, 0, 0.04, 0.04, Math.abs(sz)), 0x6e7178);
    }
  }
  seatGeo.dispose();
  return b.build();
}

function makeFanGeo(): THREE.BufferGeometry {
  const b = new Batch();
  b.addGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), boxMatrix(0, 0.35, 0, 0, 1, 1, 1), 0xe8e8e4);
  b.addGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 12), boxMatrix(0, 0, 0, 0, 1, 1, 1), 0xf1f1ee);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const m = new THREE.Matrix4().makeRotationY(a).multiply(boxMatrix(0.42, -0.02, 0, 0, 0.62, 0.012, 0.13));
    // slight pitch for readability
    b.addGeo(UNIT_BOX, m, 0xe9e7e1);
  }
  return b.build();
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

export function buildCanteenLandmarks(scene: THREE.Scene, world: WorldData, terrain: TerrainQuery): LandmarkBuildResult {
  const root = new THREE.Group();
  root.name = 'nus-canteens';
  scene.add(root);

  const replacedIds = new Set<string>();
  const colliders: ColliderBox[] = [];
  const glowTargets: GlowTarget[] = [];
  const fans: { mesh: THREE.InstancedMesh; data: { x: number; y: number; z: number; a: number; s: number }[] }[] = [];

  const known = new Set(world.buildings.map((b) => b.id));
  clearVegetation(world, SPECS.map((sp) => sp.footprint));
  const atlas = new SignAtlas(2048, 2048);
  const gh = (x: number, z: number): number => terrain.getGroundHeight(x, z);

  // Shared materials
  const matFloor = new THREE.MeshStandardMaterial({
    map: makeFloorTexture(),
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    emissive: new THREE.Color(0x3a3632),
    emissiveIntensity: 0.25,
  });
  // Under a deep roof the floor only sees sky bounce; a little emissive stands in for the
  // light reflected off the pale ceiling (and for the fluorescent tubes at night).
  glowTargets.push({ material: matFloor, dayEmissive: 0.25, nightEmissive: 0.7 });
  const matCeiling = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
    emissive: new THREE.Color(0xc9c6bf),
    emissiveIntensity: 0.3,
  });
  glowTargets.push({ material: matCeiling, dayEmissive: 0.3, nightEmissive: 0.5 });
  const matShell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  const matFixtures = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  const atlasTex = new THREE.CanvasTexture(atlas.canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 8;
  const matSigns = new THREE.MeshStandardMaterial({
    map: atlasTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: atlasTex,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.0,
  });
  glowTargets.push({ material: matSigns, dayEmissive: 0.35, nightEmissive: 0.95 });
  const matTables = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
  const matPillar = new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.8, metalness: 0.03 });
  const matFan = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 });
  const matTube = new THREE.MeshStandardMaterial({
    color: 0xf4f7ff,
    emissive: new THREE.Color(0xeef4ff),
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  glowTargets.push({ material: matTube, dayEmissive: 0.4, nightEmissive: 1.6 });

  const fanGeo = makeFanGeo();
  const pillarGeo = new THREE.BoxGeometry(0.5, 1, 0.5);
  pillarGeo.translate(0, 0.5, 0);
  const tubeGeo = new THREE.BoxGeometry(1.25, 0.06, 0.1);

  let upperMat: THREE.MeshStandardMaterial | null = null;

  for (const spec of SPECS) {
    for (const id of spec.replaceIds) if (known.has(id)) replacedIds.add(id);

    const group = new THREE.Group();
    group.name = `canteen-${spec.id}`;
    root.add(group);

    const fp = spec.footprint;
    const ceil = (x: number, z: number): number => gh(x, z) + spec.ceilH;
    const R = spec.row;
    const rowL = (lx: number, lz: number): P2 => localToWorldXZ(R.ox, R.oz, R.rotY, lx, lz);
    // world -> row-local
    const toRow = (x: number, z: number): P2 => {
      const c = Math.cos(R.rotY);
      const s = Math.sin(R.rotY);
      const dx = x - R.ox;
      const dz = z - R.oz;
      return [dx * c - dz * s, dx * s + dz * c];
    };

    // ---------------- Floor (terrain-following ceramic tiles) ----------------
    const floorB = new Batch();
    addSurface(floorB, fp, (x, z) => gh(x, z) + 0.06, true, new THREE.Color(spec.floorTint), 1 / 1.2);
    // Low kerb so the slab edge reads
    addSkirt(floorB, fp, (x, z) => gh(x, z) - 0.2, (x, z) => gh(x, z) + 0.07, new THREE.Color(0x9d978c));
    const floor = new THREE.Mesh(floorB.build(), matFloor);
    floor.receiveShadow = true;
    group.add(floor);

    // ---------------- Roof shell: ceiling, metal deck, fascia ----------------
    const roofB = new Batch();
    const ceilB = new Batch();
    const ROOF_T = 0.45;
    addSurface(ceilB, fp, ceil, false, new THREE.Color(0xf2f0eb), 0);
    if (!spec.upper) {
      addSurface(roofB, fp, (x, z) => ceil(x, z) + ROOF_T, true, new THREE.Color(0x5d646c), 0);
      addSkirt(roofB, fp, (x, z) => ceil(x, z) - 0.35, (x, z) => ceil(x, z) + ROOF_T + 0.25, new THREE.Color(0xf3f1ec));
    } else {
      // Low fascia where the hall pokes out from under the upper storeys
      addSurface(roofB, fp, (x, z) => ceil(x, z) + ROOF_T, true, new THREE.Color(0x7d8187), 0);
      addSkirt(roofB, fp, (x, z) => ceil(x, z) - 0.35, (x, z) => ceil(x, z) + ROOF_T + 0.1, new THREE.Color(0xf3f1ec));
    }
    addCeilingColliders(`canteen-${spec.id}-roof`, fp, ceil, (x, z) => ceil(x, z) + ROOF_T + 0.25, colliders, gh);

    // ---------------- Stall row ----------------
    const shellB = new Batch();
    const signB = new Batch();
    const stallRects: P2[][] = [];
    const slots: number[] = [];
    for (let k = -14; k <= 14; k++) {
      const cx = k * STALL_W;
      const corners: P2[] = [
        rowL(cx - STALL_W / 2, STALL_BACK - 0.1),
        rowL(cx + STALL_W / 2, STALL_BACK - 0.1),
        rowL(cx + STALL_W / 2, COUNTER_FRONT + 0.1),
        rowL(cx - STALL_W / 2, COUNTER_FRONT + 0.1),
      ];
      if (corners.every(([x, z]) => pointInPoly(x, z, fp))) slots.push(k);
    }
    // Keep only the contiguous run that contains slot 0
    const run: number[] = [];
    if (slots.includes(0)) {
      let k = 0;
      while (slots.includes(k - 1)) k--;
      while (slots.includes(k)) run.push(k++);
    }
    const trayK = run.length > 2 ? run[run.length - 1] : null;
    const fill = [...R.fill];
    let stallNo = 1;
    for (const k of run) {
      const cx = k * STALL_W;
      const [wx, wz] = rowL(cx, (STALL_BACK + COUNTER_FRONT) * 0.5);
      const y0 = gh(...rowL(cx, 0.5));
      const isTray = k === trayK;
      const name = isTray ? '' : R.named[k] ?? fill.shift() ?? 'Drinks';
      // Colliders: kitchen bench + back wall, side partitions and the counter. The strip the
      // stall holder stands in (row-local z ≈ -2.2 … 0.45) stays clear so the named NPC's
      // spawn-safety push does not shove them out in front of the counter.
      const box = (lx: number, lz: number, sx: number, sz: number, h: number, tag: string): void => {
        colliders.push(
          makeRotatedBoxCollider(`canteen-${spec.id}-stall-${k}-${tag}`, R.ox, R.oz, R.rotY, cx + lx, lz, sx, sz, y0 - 1, y0 + h)
        );
      };
      if (isTray) {
        box(0, (STALL_BACK + COUNTER_FRONT) * 0.5 - 0.35, STALL_W, COUNTER_FRONT - STALL_BACK - 0.7, 2.0, 'rack');
      } else {
        box(0, STALL_BACK + 0.35, STALL_W, 0.9, STALL_TOP, 'back');
        box(0, COUNTER_FRONT - 0.3, STALL_W, 0.6, 1.5, 'counter');
      }
      box(-STALL_W / 2 + 0.06, (STALL_BACK + COUNTER_FRONT) * 0.5, 0.16, COUNTER_FRONT - STALL_BACK, STALL_TOP, 'l');
      box(STALL_W / 2 - 0.06, (STALL_BACK + COUNTER_FRONT) * 0.5, 0.16, COUNTER_FRONT - STALL_BACK, STALL_TOP, 'r');
      stallRects.push(rectPoly(R.ox, R.oz, R.rotY, cx, (STALL_BACK + COUNTER_FRONT) * 0.5, STALL_W, COUNTER_FRONT - STALL_BACK));
      const L = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: number): void => {
        const [px, pz] = rowL(cx + lx, lz);
        shellB.addGeo(UNIT_BOX, boxMatrix(px, y0 + ly, pz, R.rotY, sx, sy, sz), color);
      };
      // Back wall (white tiles), side partitions, plinth down into the slope
      L(0, STALL_TOP / 2 - 0.5, STALL_BACK, STALL_W, STALL_TOP + 1, 0.15, 0xf3f2ee);
      L(-STALL_W / 2 + 0.06, STALL_TOP / 2 - 0.5, (STALL_BACK + COUNTER_FRONT) / 2, 0.12, STALL_TOP + 1, COUNTER_FRONT - STALL_BACK, 0xdedbd3);
      L(STALL_W / 2 - 0.06, STALL_TOP / 2 - 0.5, (STALL_BACK + COUNTER_FRONT) / 2, 0.12, STALL_TOP + 1, COUNTER_FRONT - STALL_BACK, 0xdedbd3);
      // Bulkhead that carries the lightbox
      L(0, STALL_TOP - 0.45, COUNTER_FRONT - 0.15, STALL_W, 0.9, 0.3, 0x2b2f36);
      if (!isTray) {
        // Counter: tiled base + stainless top + glass sneeze guard
        L(0, 0.47, COUNTER_FRONT - 0.3, STALL_W - 0.3, 0.94, 0.55, 0x8f7f6c);
        L(0, 0.96, COUNTER_FRONT - 0.28, STALL_W - 0.2, 0.05, 0.64, 0xc8cdd2);
        L(0, 1.22, COUNTER_FRONT - 0.48, STALL_W - 0.5, 0.4, 0.02, 0xd4e4e8);
        // Kitchen line along the back: stainless bench, range hood
        L(0, 0.45, STALL_BACK + 0.4, STALL_W - 0.4, 0.9, 0.65, 0xb9bec4);
        L(0, 2.85, STALL_BACK + 0.4, STALL_W - 0.6, 0.3, 0.7, 0xa8adb3);
        // A few pots / containers on the bench
        for (let i = 0; i < 3; i++) {
          L(-0.9 + i * 0.9, 1.05, STALL_BACK + 0.4, 0.4, 0.3, 0.4, [0x9aa1a8, 0xc04a2c, 0xe8e2d0][(i + k + 9) % 3]);
        }
      } else {
        // Tray return: steel rack with shelves of trays + bin
        L(0, 0.95, -1.0, STALL_W - 0.6, 1.9, 0.7, 0x8d939a);
        for (let s = 0; s < 5; s++) L(0, 0.25 + s * 0.36, -0.7, STALL_W - 0.8, 0.03, 0.55, [0x3f7fbf, 0xe05a3a, 0x2f9a6a][s % 3]);
        L(1.0, 0.45, 0.2, 0.5, 0.9, 0.5, 0x2f6b46);
      }
      // Signboard on the bulkhead front
      const signW = STALL_W - 0.2;
      const signY0 = y0 + STALL_TOP - 0.85;
      const signY1 = y0 + STALL_TOP - 0.05;
      const fz = COUNTER_FRONT + 0.005;
      const rect = isTray
        ? atlas.get('tray', 512, 128, (c, w, h) => drawTraySign(c, w, h))
        : atlas.get(`sign:${name}:${stallNo}`, 512, 128, (c, w, h) => drawStallSign(c, w, h, name, String(stallNo).padStart(2, '0')));
      const q = (lx0: number, lx1: number, yA: number, yB: number, lz: number, r: AtlasRect): void => {
        const [ax, az] = rowL(cx + lx0, lz);
        const [bx, bz] = rowL(cx + lx1, lz);
        signB.addQuad(
          new THREE.Vector3(ax, yA, az),
          new THREE.Vector3(bx, yA, bz),
          new THREE.Vector3(bx, yB, bz),
          new THREE.Vector3(ax, yB, az),
          [r.u0, r.v0, r.u1, r.v1]
        );
      };
      q(-signW / 2, signW / 2, signY0, signY1, fz, rect);
      if (!isTray) {
        // Menu board on the back wall, above the hood line
        const mr = atlas.get(`menu:${name}`, 256, 256, (c, w, h) => drawMenu(c, w, h, name));
        q(-0.6, 0.6, y0 + 1.5, y0 + 2.6, STALL_BACK + 0.08, mr);
        // Small price strip on the counter front
        q(-1.25, -0.25, y0 + 0.6, y0 + 0.88, COUNTER_FRONT + 0.006, rect);
        stallNo++;
      }
    }

    // Canteen name sign on the fascia facing the approach
    {
      const sign = signedAreaXZ(fp) >= 0 ? 1 : -1;
      let best = -Infinity;
      let mount: { x: number; z: number; nx: number; nz: number; len: number } | null = null;
      for (let i = 0; i < fp.length; i++) {
        const [x1, z1] = fp[i];
        const [x2, z2] = fp[(i + 1) % fp.length];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 7) continue;
        const nx = (sign * (z2 - z1)) / len;
        const nz = (-sign * (x2 - x1)) / len;
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        const tx = spec.signToward[0] - mx;
        const tz = spec.signToward[1] - mz;
        const tl = Math.hypot(tx, tz) || 1;
        const score = (nx * tx + nz * tz) / tl + Math.min(len, 20) * 0.01;
        if (score > best) {
          best = score;
          mount = { x: mx, z: mz, nx, nz, len };
        }
      }
      if (mount) {
        const r = atlas.get(`name:${spec.title}`, 1024, 160, (c, w, h) => drawNameSign(c, w, h, spec.title));
        const halfW = Math.min(4.2, mount.len * 0.4);
        const tx = -mount.nz;
        const tz = mount.nx;
        const off = 0.06;
        const ax = mount.x + tx * halfW + mount.nx * off;
        const az = mount.z + tz * halfW + mount.nz * off;
        const bx = mount.x - tx * halfW + mount.nx * off;
        const bz = mount.z - tz * halfW + mount.nz * off;
        const yb = ceil(mount.x, mount.z) - 0.3;
        const ht = halfW * 2 * (160 / 1024);
        // Ensure the quad faces outward
        const a = new THREE.Vector3(ax, yb, az);
        const b = new THREE.Vector3(bx, yb, bz);
        const c = new THREE.Vector3(bx, yb + ht, bz);
        const d = new THREE.Vector3(ax, yb + ht, az);
        const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a));
        if (n.x * mount.nx + n.z * mount.nz > 0) signB.addQuad(a, b, c, d, [r.u0, r.v0, r.u1, r.v1]);
        else signB.addQuad(b, a, d, c, [r.u0, r.v0, r.u1, r.v1]);
      }
    }

    const nearStall = (x: number, z: number, pad: number): boolean => {
      const [lx, lz] = toRow(x, z);
      if (run.length === 0) return false;
      const xMin = run[0] * STALL_W - STALL_W / 2 - pad;
      const xMax = run[run.length - 1] * STALL_W + STALL_W / 2 + pad;
      return lx > xMin && lx < xMax && lz > STALL_BACK - pad && lz < COUNTER_FRONT + pad;
    };

    // ---------------- Pillars ----------------
    const pillars: P2[] = [];
    {
      const inner = fp;
      const n = inner.length;
      const sign = signedAreaXZ(inner) >= 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const [x1, z1] = inner[i];
        const [x2, z2] = inner[(i + 1) % n];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 2.5) continue;
        const nx = (sign * (z2 - z1)) / len;
        const nz = (-sign * (x2 - x1)) / len;
        const cnt = Math.max(1, Math.round(len / 7.5));
        for (let s = 0; s <= cnt; s++) {
          const t = s / cnt;
          const px = x1 + (x2 - x1) * t - nx * 0.45;
          const pz = z1 + (z2 - z1) * t - nz * 0.45;
          if (!pointInPoly(px, pz, fp)) continue;
          if (nearStall(px, pz, 0.6)) continue;
          if (pillars.some(([qx, qz]) => Math.hypot(qx - px, qz - pz) < 3.0)) continue;
          pillars.push([px, pz]);
        }
      }
      // Interior grid in the row frame
      for (let lx = -60; lx <= 60; lx += 9.6) {
        for (let lz = 6; lz <= 80; lz += 9) {
          const [px, pz] = rowL(lx + 1.6, lz);
          if (!pointInPoly(px, pz, fp) || distToPolyEdges(px, pz, fp) < 3) continue;
          if (pillars.some(([qx, qz]) => Math.hypot(qx - px, qz - pz) < 4.0)) continue;
          pillars.push([px, pz]);
        }
      }
    }
    if (pillars.length) {
      const im = new THREE.InstancedMesh(pillarGeo, matPillar, pillars.length);
      pillars.forEach(([x, z], i) => {
        const y = gh(x, z) - 0.3;
        const h = ceil(x, z) - y + 0.05;
        im.setMatrixAt(i, boxMatrix(x, y, z, R.rotY, 1, h, 1));
        colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-col-${i}`, x, z, R.rotY, 0, 0, 0.55, 0.55, y, y + h));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Tables (instanced sets) ----------------
    const tables: { x: number; z: number }[] = [];
    for (let lz = COUNTER_FRONT + 3.4; lz <= 80; lz += 2.7) {
      for (let lx = -60; lx <= 60; lx += 2.2) {
        // Leave a 2.4 m aisle every 4 tables
        const col = Math.round(lx / 2.2);
        if (((col % 5) + 5) % 5 === 0) continue;
        const [x, z] = rowL(lx, lz);
        if (!pointInPoly(x, z, fp) || distToPolyEdges(x, z, fp) < 1.4) continue;
        if (nearStall(x, z, 2.4)) continue;
        if (pillars.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.1)) continue;
        tables.push({ x, z });
      }
    }
    if (tables.length) {
      const im = new THREE.InstancedMesh(makeTableSetGeo(spec.stoolColor), matTables, tables.length);
      tables.forEach((t, i) => {
        im.setMatrixAt(i, boxMatrix(t.x, gh(t.x, t.z) + 0.04, t.z, R.rotY, 1, 1, 1));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Ceiling fans + fluorescent tubes ----------------
    const fanPts: { x: number; y: number; z: number; a: number; s: number }[] = [];
    const tubes: THREE.Matrix4[] = [];
    for (let lz = COUNTER_FRONT + 2.6; lz <= 80; lz += 5.4) {
      for (let lx = -60; lx <= 60; lx += 5.4) {
        const [x, z] = rowL(lx, lz);
        if (!pointInPoly(x, z, fp) || distToPolyEdges(x, z, fp) < 1.6) continue;
        if (pillars.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.2)) continue;
        fanPts.push({ x, y: ceil(x, z) - 0.72, z, a: (lx * 1.7 + lz) % 6.28, s: 2.6 + ((Math.abs(lx + lz) * 0.37) % 0.6) });
        const [tx, tz] = rowL(lx + 2.7, lz);
        if (pointInPoly(tx, tz, fp) && distToPolyEdges(tx, tz, fp) > 1.2) {
          tubes.push(boxMatrix(tx, ceil(tx, tz) - 0.05, tz, R.rotY + Math.PI / 2, 1, 1, 1));
        }
      }
    }
    // Tubes over the counters
    for (const k of run) {
      const [x, z] = rowL(k * STALL_W, COUNTER_FRONT + 1.2);
      tubes.push(boxMatrix(x, ceil(x, z) - 0.05, z, R.rotY, 1, 1, 1));
    }
    if (fanPts.length) {
      const im = new THREE.InstancedMesh(fanGeo, matFan, fanPts.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fanPts.forEach((f, i) => im.setMatrixAt(i, boxMatrix(f.x, f.y, f.z, f.a, 1, 1, 1)));
      im.computeBoundingSphere();
      group.add(im);
      fans.push({ mesh: im, data: fanPts });
    }
    if (tubes.length) {
      const im = new THREE.InstancedMesh(tubeGeo, matTube, tubes.length);
      tubes.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Frontier: upper storeys on the hall + open canopy ----------------
    if (spec.upper) {
      const up = spec.upper;
      let minG = Infinity;
      for (const [x, z] of up.poly) minG = Math.min(minG, gh(x, z));
      const topY = minG + up.height;
      const soffit = (x: number, z: number): number => ceil(x, z) + ROOF_T + 0.05;
      upperMat ??= createFacadeMaterial({
        bayW: 3.6,
        floorH: 3.6,
        wall: '#e6e1d6',
        glass: '#506e80',
        winX0: 0.06,
        winX1: 0.94,
        winY0: 0.32,
        winY1: 0.86,
        frame: '#c5c4bf',
        mullions: 2,
        band: '#cfc8ba',
        bandFrac: 0.1,
        louvres: 3,
        louvreColor: '#d9d4c8',
        glow: '#ffe1a6',
      });
      const fb = new Batch();
      addSkirt(fb, up.poly, soffit, () => topY, new THREE.Color(0xffffff), minG);
      const facade = new THREE.Mesh(fb.build(), upperMat);
      facade.castShadow = true;
      facade.receiveShadow = true;
      group.add(facade);
      const capB = new Batch();
      addSurface(capB, up.poly, soffit, false, new THREE.Color(0xe4e1da), 0);
      addSurface(capB, up.poly, () => topY, true, new THREE.Color(0x8a8f95), 0);
      // Slab-edge band right above the hall
      addSkirt(capB, up.poly, (x, z) => soffit(x, z) - 0.05, (x, z) => soffit(x, z) + 0.9, new THREE.Color(0xf4f2ed));
      const caps = new THREE.Mesh(capB.build(), matShell);
      caps.castShadow = true;
      caps.receiveShadow = true;
      group.add(caps);
      addCeilingColliders(`canteen-${spec.id}-upper`, up.poly, soffit, () => topY, colliders, gh);
    }
    if (spec.canopies) {
      const cb = new Batch();
      const posts: P2[] = [];
      for (const poly of spec.canopies.polys) {
        const cy = (x: number, z: number): number => gh(x, z) + spec.canopies!.height;
        addSurface(ceilB, poly, cy, false, new THREE.Color(0xe2e0da), 0);
        addSurface(cb, poly, (x, z) => cy(x, z) + 0.25, true, new THREE.Color(0x6f767d), 0);
        addSkirt(cb, poly, (x, z) => cy(x, z) - 0.15, (x, z) => cy(x, z) + 0.35, new THREE.Color(0xf1efe9));
        addCeilingColliders(`canteen-${spec.id}-canopy`, poly, cy, (x, z) => cy(x, z) + 0.35, colliders, gh);
        const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
        for (let i = 0; i < poly.length; i++) {
          const [x1, z1] = poly[i];
          const [x2, z2] = poly[(i + 1) % poly.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 3) continue;
          const nx = (sign * (z2 - z1)) / len;
          const nz = (-sign * (x2 - x1)) / len;
          const cnt = Math.max(1, Math.round(len / 8));
          for (let s = 0; s < cnt; s++) {
            const t = (s + 0.5) / cnt;
            const px = x1 + (x2 - x1) * t - nx * 0.4;
            const pz = z1 + (z2 - z1) * t - nz * 0.4;
            if (pointInPoly(px, pz, poly) && !pointInPoly(px, pz, fp)) posts.push([px, pz]);
          }
        }
        for (const [px, pz] of posts) {
          const y = gh(px, pz) - 0.2;
          cb.addGeo(new THREE.CylinderGeometry(0.12, 0.12, 1, 8), boxMatrix(px, y + (spec.canopies.height + 0.2) / 2, pz, 0, 1, spec.canopies.height + 0.2, 1), 0x9aa0a6);
          colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-post-${posts.length}-${px.toFixed(1)}`, px, pz, 0, 0, 0, 0.3, 0.3, y, y + spec.canopies.height));
        }
      }
      const canopy = new THREE.Mesh(cb.build(), matShell);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      group.add(canopy);
    }

    const ceiling = new THREE.Mesh(ceilB.build(), matCeiling);
    ceiling.receiveShadow = true;
    group.add(ceiling);
    const roof = new THREE.Mesh(roofB.build(), matShell);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
    if (!shellB.empty) {
      const shell = new THREE.Mesh(shellB.build(), matFixtures);
      shell.castShadow = true;
      shell.receiveShadow = true;
      group.add(shell);
    }
    if (!signB.empty) {
      const signs = new THREE.Mesh(signB.build(), matSigns);
      group.add(signs);
    }
  }
  atlasTex.needsUpdate = true;
  if (upperMat) glowTargets.push({ material: upperMat, dayEmissive: 0.0, nightEmissive: 0.55 });

  // ---------------------------------------------------------------------------
  // Per-frame: slow fan rotation + dusk/night sign glow
  // ---------------------------------------------------------------------------
  const tmpM = new THREE.Matrix4();
  function update(dt: number, nightFactor: number): void {
    const nf = Math.max(0, Math.min(1, nightFactor));
    for (const gt of glowTargets) gt.material.emissiveIntensity = gt.dayEmissive + (gt.nightEmissive - gt.dayEmissive) * nf;
    const step = Math.min(dt, 0.1);
    for (const f of fans) {
      for (let i = 0; i < f.data.length; i++) {
        const d = f.data[i];
        d.a += d.s * step;
        if (d.a > Math.PI * 2) d.a -= Math.PI * 2;
        _q.setFromAxisAngle(UP, d.a);
        tmpM.compose(_p.set(d.x, d.y, d.z), _q, _s.set(1, 1, 1));
        f.mesh.setMatrixAt(i, tmpM);
      }
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { replacedIds, colliders, update };
}

/**
 * Removes OSM trees / planter shrubs that fall inside a canteen hall (they would grow through
 * the roof and the tables). Runs before buildCampus, which instances world.trees/shrubs.
 */
function clearVegetation(world: WorldData, polys: P2[][]): void {
  const inside = (x: number, z: number): boolean =>
    polys.some((p) => pointInPoly(x, z, p));
  const w = world as unknown as { trees?: number[][]; shrubs?: number[] };
  if (Array.isArray(w.trees)) {
    const kept = w.trees.filter((t) => !inside(t[0], t[1]));
    w.trees.length = 0;
    w.trees.push(...kept);
  }
  if (Array.isArray(w.shrubs) && typeof w.shrubs[0] === 'number') {
    const src = w.shrubs;
    const kept: number[] = [];
    for (let i = 0; i + 3 < src.length; i += 4) {
      if (!inside(src[i], src[i + 1])) kept.push(src[i], src[i + 1], src[i + 2], src[i + 3]);
    }
    src.length = 0;
    for (const v of kept) src.push(v);
  }
}

/**
 * Covers a polygon with thin "ceiling" colliders (4 m cells clipped to the polygon) so the
 * third-person camera pulls in under the roof instead of popping above it, and the player can
 * still walk on the roof top. The player is unaffected below the soffit.
 */
function addCeilingColliders(
  idBase: string,
  poly: P2[],
  bottom: (x: number, z: number) => number,
  top: (x: number, z: number) => number,
  out: ColliderBox[],
  _gh: (x: number, z: number) => number
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const CELL = 4;
  let n = 0;
  for (let x = minX; x < maxX; x += CELL) {
    for (let z = minZ; z < maxZ; z += CELL) {
      const sq: P2[] = [
        [x, z],
        [x + CELL, z],
        [x + CELL, z + CELL],
        [x, z + CELL],
      ];
      const clip = clipPolyToConvex(poly, sq);
      if (clip.length < 3) continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (const [px, pz] of [...clip, [x + CELL / 2, z + CELL / 2] as P2]) {
        lo = Math.min(lo, bottom(px, pz));
        hi = Math.max(hi, top(px, pz));
      }
      out.push(makePolygonCollider(`${idBase}-${n++}`, clip, lo - 0.02, hi, { isRoof: true }));
    }
  }
}
