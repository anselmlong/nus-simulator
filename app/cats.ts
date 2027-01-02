import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

type RGB = [number, number, number];
type Species = 'cat' | 'dog';
type CoatPattern = 'solid' | 'tuxedo-tabby' | 'marble' | 'spotted';

export interface PartSpec {
  geo: THREE.BufferGeometry;
  col: RGB;
  ao?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export interface CatSpec {
  readonly id: string;
  readonly name: string;
  readonly species: Species;
  readonly spot: string;
  readonly x: number;
  readonly z: number;
  readonly fallbackY: number;
  readonly yaw: number;
  readonly coat: string;
  readonly accent: string;
  readonly collar: string;
  readonly earInner: string;
  readonly pattern?: CoatPattern;
  readonly bigEyes?: boolean;
  readonly reactions: readonly string[];
}

export interface NearbyCat {
  id: string;
  name: string;
  spot: string;
  dist: number;
  petted: boolean;
}

export interface Resident {
  id: string;
  name: string;
  spot: string;
  dog: boolean;
  x: number;
  z: number;
  met: boolean;
}

export interface PetResult {
  cat: NearbyCat;
  totalPetted: number;
  totalCats: number;
  firstTime: boolean;
  reaction: string;
}

interface CatEntity {
  spec: CatSpec;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  earLGroup: THREE.Group;
  earRGroup: THREE.Group;
  tailGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.ShaderMaterial;
  shadowAlpha: { value: number };
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  speechSprite: THREE.Sprite;
  speechMat: THREE.SpriteMaterial;
  geometries: THREE.BufferGeometry[];
  baseY: number;
  groundedOnLeaf: boolean;
  phase: number;
  earTwitchCooldown: number;
  earTwitchTimer: number;
  earTwitchSide: -1 | 1;
  hopTimer: number;
  hopDuration: number;
  speechTimer: number;
  speechDuration: number;
  petCount: number;
  lastReaction: string;
}

interface HeartParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  baseX: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  swayPhase: number;
  swayAmp: number;
  age: number;
  life: number;
  baseScale: number;
}

const STORAGE_KEY = 'nus-campus-cats-petted-v2';
const CULL_DIST = 120;
const CULL_DIST_SQ = CULL_DIST * CULL_DIST;
const LABEL_DIST = 14;
const LABEL_DIST_SQ = LABEL_DIST * LABEL_DIST;
const LOOK_DIST = 8;
const LOOK_DIST_SQ = LOOK_DIST * LOOK_DIST;
const INTERACT_RADIUS = 3.6;
const VERTICAL_INTERACT_BAND = 3.2;
const SPEECH_DURATION = 3.5;

const CAT_REACTIONS: readonly string[] = [
  '*purrs*',
  'mrrrow~',
  'prrrr ♥',
  'boop!',
  'nyaa~',
  '*slow blinks*',
  '*head bonk*',
  'mrrp! ♥',
  'brrrt~',
  '*kneads paws*',
];

const DOG_REACTIONS: readonly string[] = [
  'woof! ♥',
  '*happy pant*',
  'boop!',
  '*tail wagging*',
  'arf! ♥',
];

/**
 * Real NUS CatCafé (@nuscatcafe, as of 2026-12-28) active campus roster:
 * 17 campus cats + Puffin, the 1 campus dog roamer (excluding adopted alumni Pip, Putu, Chaota).
 * Every coordinate is verified against data/world.json buildings & roads, app/bus-routes.ts,
 * and baked leaf tile collision (0 wall overlap, open walkable clearance, >= 15 m separation).
 */
export const CAT_SPECS: readonly CatSpec[] = [
  {
    id: 'cat-lily',
    name: 'Lily',
    species: 'cat',
    spot: 'Raffles Hall',
    x: -322.1,
    z: -376.5,
    fallbackY: 15.18,
    yaw: 0.45,
    coat: '#d9a066',
    accent: '#fff7ed',
    collar: '#f472b6',
    earInner: '#fbcfe8',
    reactions: ['*gentle purrs*', '*leans into pets ♥*', 'mrrrow~ (Raffles Hall)'],
  },
  {
    id: 'cat-kit',
    name: 'Kit',
    species: 'cat',
    spot: 'Engineering (E2/E3)',
    x: -554.8,
    z: -336.2,
    fallbackY: 40.18,
    yaw: -2.4,
    coat: '#7c5338',
    accent: '#f5e6d3',
    collar: '#ef7c00',
    earInner: '#fda4af',
    pattern: 'tuxedo-tabby',
    reactions: ['*lethal stare*', '*struts dramatically*', 'got food??'],
  },
  {
    id: 'cat-flower',
    name: 'Flower',
    species: 'cat',
    spot: 'COM3 Courtyard',
    x: -235.0,
    z: 221.0,
    fallbackY: 22.78,
    yaw: -2.4,
    coat: '#e6b89c',
    accent: '#fffbeb',
    collar: '#ec4899',
    earInner: '#f9a8d4',
    pattern: 'spotted',
    reactions: ['*does a roly-poly!*', '*rolls over for treats*', 'belly rub?'],
  },
  {
    id: 'cat-buddy',
    name: 'Buddy',
    species: 'cat',
    spot: 'BIZ2 Bus Stop',
    x: -148.2,
    z: 377.8,
    fallbackY: 18.03,
    yaw: 1.45,
    coat: '#c97b36',
    accent: '#fef3c7',
    collar: '#0ea5e9',
    earInner: '#fda4af',
    reactions: ['*waits at Biz2 stop*', 'missed the D1 again~', 'no more wandering off!'],
  },
  {
    id: 'cat-m33y-thai',
    name: 'M33y Thai',
    species: 'cat',
    spot: 'The Deck (FASS)',
    x: -411.0,
    z: 189.0,
    fallbackY: 39.85,
    yaw: -0.65,
    coat: '#4b443e',
    accent: '#f8fafc',
    collar: '#dc2626',
    earInner: '#f9a8d4',
    pattern: 'tuxedo-tabby',
    reactions: ['#1 NUS kitty ♥', '*tuxedo charm*', 'wet food pls~'],
  },
  {
    id: 'cat-dottie',
    name: 'Dottie',
    species: 'cat',
    spot: 'RVRC / Science Walkway',
    x: 48.3,
    z: -172.7,
    fallbackY: 15.37,
    yaw: -0.35,
    coat: '#f3ede2',
    accent: '#ffffff',
    collar: '#a855f7',
    earInner: '#f9a8d4',
    pattern: 'spotted',
    reactions: ['got any cardboard?', '*chases toy*', 'pls no lift today'],
  },
  {
    id: 'cat-coco',
    name: 'Coco',
    species: 'cat',
    spot: 'Frontier (Science)',
    x: 439.0,
    z: 44.0,
    fallbackY: 17.05,
    yaw: 0.45,
    coat: '#8b5a3c',
    accent: '#f6ead9',
    collar: '#16a34a',
    earInner: '#fda4af',
    reactions: ['*sunny nap purr*', 'mrrp~ (Science kitty)', '*stretches paws ♥*'],
  },
  {
    id: 'cat-moolet',
    name: 'Moolet',
    species: 'cat',
    spot: 'Science Plaza',
    x: 447.8,
    z: 76.8,
    fallbackY: 19.34,
    yaw: 2.85,
    coat: '#e7e5e4',
    accent: '#ffffff',
    collar: '#14b8a6',
    earInner: '#f9a8d4',
    pattern: 'spotted',
    bigEyes: true,
    reactions: ['O_O *big bug eyes*', '◉_◉ *stares lovingly*', '*slow blinks*'],
  },
  {
    id: 'cat-choco',
    name: 'Choco',
    species: 'cat',
    spot: 'Blk S16 (Science)',
    x: 429.3,
    z: -43.8,
    fallbackY: 12.89,
    yaw: -0.25,
    coat: '#5c3a21',
    accent: '#f3dfc1',
    collar: '#d97706',
    earInner: '#f5b7b1',
    pattern: 'marble',
    reactions: ['Chocolate Marble Cake ♥', '*sweet purrs*', 'treats pls~'],
  },
  {
    id: 'cat-bast',
    name: 'Bast',
    species: 'cat',
    spot: 'PGPR Lawn',
    x: 455.0,
    z: 566.0,
    fallbackY: 22.04,
    yaw: 0.35,
    coat: '#3d342f',
    accent: '#d6c3a5',
    collar: '#eab308',
    earInner: '#fda4af',
    reactions: ['FEED ME NOW', '*demands more kibble*', 'mrrrow!! (hungry)'],
  },
  {
    id: 'cat-printie',
    name: 'Printie',
    species: 'cat',
    spot: 'King Edward VII Hall',
    x: 454.8,
    z: 501.2,
    fallbackY: 25.05,
    yaw: -2.15,
    coat: '#8b95a1',
    accent: '#f8fafc',
    collar: '#6366f1',
    earInner: '#f9a8d4',
    pattern: 'tuxedo-tabby',
    reactions: ['*cozy KE7 purrs*', 'mrrrow~ ♥', '*nuzzles hand*'],
  },
  {
    id: 'cat-micha',
    name: 'Micha',
    species: 'cat',
    spot: 'Sheares Hall',
    x: -124.7,
    z: 542.2,
    fallbackY: 19.11,
    yaw: 2.6,
    coat: '#d49a6a',
    accent: '#fff7ed',
    collar: '#fb7185',
    earInner: '#fbcfe8',
    reactions: ['Angel of the Week ♥', '*happy purrs*', 'feeder pls~'],
  },
  {
    id: 'cat-blackie',
    name: 'Blackie',
    species: 'cat',
    spot: 'Kent Ridge Hall',
    x: -169.0,
    z: 558.0,
    fallbackY: 17.57,
    yaw: 1.15,
    coat: '#1b1a1e',
    accent: '#2e2c33',
    collar: '#22c55e',
    earInner: '#524b56',
    reactions: ['*soft purrs ♥*', '*head bonk*', '*nuzzles gently*'],
  },
  {
    id: 'cat-oreo',
    name: 'Oreo',
    species: 'cat',
    spot: 'Eusoff / Temasek Hall',
    x: -612.4,
    z: 361.6,
    fallbackY: 19.0,
    yaw: 0.9,
    coat: '#18181b',
    accent: '#ffffff',
    collar: '#facc15',
    earInner: '#f9a8d4',
    reactions: ['*achoo!* ♥', '*cuddles up*', '*calm purrs*'],
  },
  {
    id: 'cat-twisties',
    name: 'Twisties',
    species: 'cat',
    spot: 'Temasek / Eusoff Walkway',
    x: -614.0,
    z: 419.0,
    fallbackY: 13.23,
    yaw: -0.8,
    coat: '#ea580c',
    accent: '#fed7aa',
    collar: '#0284c7',
    earInner: '#fda4af',
    reactions: ['*crunchy purrs*', '*sunny lounge~*', 'mrrrow! ♥'],
  },
  {
    id: 'cat-yap',
    name: 'Yap',
    species: 'cat',
    spot: 'Central Library / IT',
    x: -339.0,
    z: 14.0,
    fallbackY: 37.2,
    yaw: -1.25,
    coat: '#b89f86',
    accent: '#faf5ef',
    collar: '#38bdf8',
    earInner: '#f9a8d4',
    reactions: ['*gentle mew ♥*', '*kneads paws*', '*cozy IT purr*'],
  },
  {
    id: 'cat-ron',
    name: 'Ron',
    species: 'cat',
    spot: 'UTown Town Green',
    x: -398.0,
    z: -932.0,
    fallbackY: 9.0,
    yaw: 2.35,
    coat: '#64748b',
    accent: '#e2e8f0',
    collar: '#f59e0b',
    earInner: '#f9a8d4',
    reactions: ['*rare Ron sighting!*', 'shhh u didn’t see me', '*mysterious purr*'],
  },
  {
    id: 'dog-puffin',
    name: 'Puffin',
    species: 'dog',
    spot: 'UTown Plaza',
    x: -232.0,
    z: -776.0,
    fallbackY: 14.4,
    yaw: 1.5,
    coat: '#c89250',
    accent: '#faebd7',
    collar: '#ef4444',
    earInner: '#8c5a2b',
    reactions: ['woof! ♥', '*wags tail furiously*', 'bork! (campus dog)'],
  },
];

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nmat = new THREE.Matrix3();

function hexStr(s: string): RGB {
  const n = parseInt(s.startsWith('#') ? s.slice(1) : s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function shade(c: RGB, k: number): RGB {
  return [
    THREE.MathUtils.clamp(c[0] * k, 0, 1),
    THREE.MathUtils.clamp(c[1] * k, 0, 1),
    THREE.MathUtils.clamp(c[2] * k, 0, 1),
  ];
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

/** Merge primitives into a single indexed BufferGeometry matching M.character (position, normal, aCol). */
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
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

function loadPettedIds(): Set<string> {
  const valid = new Set(CAT_SPECS.map((c) => c.id));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const out = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && valid.has(item)) out.add(item);
    }
    return out;
  } catch {
    return new Set();
  }
}

function savePettedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore private-mode / storage quota failures.
  }
}

/**
 * Interactive NUS CatCafé campus cats (and Puffin the campus dog) grounded on baked terrain & decks.
 * Uses the shared campus daylight/shadow GLSL3 shader (M.character) and contact shadows (M.blobShadow),
 * distance-culling residents beyond 120 m so distant residents cost 0 draw calls.
 */
export class CampusCats {
  onPet?: (id: string, firstTime: boolean) => void;
  private scene: THREE.Scene;
  private walk: Walk;
  private root = new THREE.Group();
  private cats: CatEntity[] = [];
  private hearts: HeartParticle[] = [];
  private pettedIds: Set<string>;
  private shadowGeo: THREE.PlaneGeometry;
  private heartTextures: THREE.CanvasTexture[];
  private speechTextures = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
  private ownedTextures: THREE.Texture[] = [];
  private elapsed = 0;
  private visible = true;
  private puffinTarget: { x: number; z: number } | null = null;

  constructor(scene: THREE.Scene, walk: Walk) {
    this.scene = scene;
    this.walk = walk;
    this.root.name = 'CampusCats';
    this.scene.add(this.root);

    this.pettedIds = loadPettedIds();

    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.heartTextures = [
      this.createHeartTexture('#ff6b35'),
      this.createHeartTexture('#ff6b8b'),
    ];

    for (let i = 0; i < CAT_SPECS.length; i++) {
      this.spawnResident(CAT_SPECS[i], i);
    }
  }

  private createHeartTexture(color: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.save();
    ctx.translate(64, 68);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.bezierCurveTo(-50, 2, -52, -40, -22, -42);
    ctx.bezierCurveTo(-6, -44, 0, -24, 0, -18);
    ctx.bezierCurveTo(0, -24, 6, -44, 22, -42);
    ctx.bezierCurveTo(52, -40, 50, 2, 0, 34);
    ctx.closePath();
    ctx.fill();

    // Clean small specular glint
    ctx.fillStyle = 'rgba(255, 250, 240, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-18, -20, 7, 4.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createNameplateTexture(labelText: string): { tex: THREE.CanvasTexture; aspect: number } {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 72;
    const ctx = canvas.getContext('2d')!;

    ctx.font = '500 30px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = Math.min(232, ctx.measureText(labelText).width);
    const pillW = Math.min(280, Math.max(114, textW + 46));
    const pillH = 48;
    const px = (300 - pillW) / 2;
    const py = (72 - pillH) / 2;

    // White plate matching DESIGN.md
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, px, py, pillW, pillH, 24);
    ctx.fill();

    ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, px, py, pillW, pillH, 24);
    ctx.stroke();

    ctx.fillStyle = '#1d2433';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 150, 37, 232);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return { tex, aspect: 300 / 72 };
  }

  private getSpeechTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } {
    const cached = this.speechTextures.get(text);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;

    ctx.font = '500 26px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = Math.min(334, ctx.measureText(text).width);
    const boxW = Math.max(136, textW + 44);
    const boxH = 54;
    const bx = (400 - boxW) / 2;
    const by = 14;

    // White plate per DESIGN.md
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
    ctx.fill();

    ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
    ctx.stroke();

    // Small downward speech pointer
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(191, by + boxH - 1.5);
    ctx.lineTo(209, by + boxH - 1.5);
    ctx.lineTo(200, by + boxH + 11);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(191, by + boxH);
    ctx.lineTo(200, by + boxH + 11);
    ctx.lineTo(209, by + boxH);
    ctx.stroke();

    ctx.fillStyle = '#1d2433';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 200, by + boxH / 2 + 1, 334);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    const entry = { tex, aspect: 400 / 96 };
    this.speechTextures.set(text, entry);
    return entry;
  }

  private buildCatRig(
    spec: CatSpec,
    bodyGroup: THREE.Group,
    makePartMesh: (parts: PartSpec[]) => THREE.Mesh,
  ): { headGroup: THREE.Group; earLGroup: THREE.Group; earRGroup: THREE.Group; tailGroup: THREE.Group } {
    const coat = hexStr(spec.coat);
    const coatShade = shade(coat, 0.86);
    const coatDark = shade(coat, 0.62);
    const accent = hexStr(spec.accent);
    const collar = hexStr(spec.collar);
    const earInner = hexStr(spec.earInner);
    const bell = hexStr('#facc15');
    const eye = hexStr('#141218');
    const sclera = hexStr('#f8fafc');
    const glint = hexStr('#fffaf0');
    const nose = hexStr('#fb7185');

    // 1. Body + chest patch + 4 grounded paws + collar + tiny bell (1 draw call)
    // Shoulder height ~0.32 m, nose-to-rump ~0.55 m, paws touching exact y = 0.00.
    const bodyParts: PartSpec[] = [
      // Rounded torso capsule along Z
      {
        geo: new THREE.CapsuleGeometry(0.115, 0.21, 6, 12),
        col: coat,
        ao: 0.95,
        pos: [0, 0.195, 0],
        rot: [Math.PI / 2, 0, 0],
        scale: [1.06, 1.0, 0.94],
      },
      // Soft rounded hindquarters
      {
        geo: new THREE.SphereGeometry(0.114, 10, 8),
        col: coat,
        ao: 0.93,
        pos: [0, 0.168, -0.105],
        scale: [1.08, 0.92, 0.96],
      },
      // Cream/white chest bib patch
      {
        geo: new THREE.SphereGeometry(0.094, 10, 8),
        col: accent,
        ao: 0.96,
        pos: [0, 0.195, 0.156],
        scale: [0.95, 0.92, 0.72],
      },
      // Neck bridge
      {
        geo: new THREE.CylinderGeometry(0.068, 0.088, 0.09, 10),
        col: coatShade,
        ao: 0.88,
        pos: [0, 0.285, 0.155],
        rot: [0.32, 0, 0],
      },
      // Front legs + paws touching y = 0
      { geo: new THREE.CylinderGeometry(0.036, 0.03, 0.145, 8), col: coat, ao: 0.9, pos: [-0.068, 0.095, 0.135] },
      { geo: new THREE.CylinderGeometry(0.036, 0.03, 0.145, 8), col: coat, ao: 0.9, pos: [0.068, 0.095, 0.135] },
      {
        geo: new THREE.SphereGeometry(0.036, 8, 6),
        col: accent,
        ao: 0.88,
        pos: [-0.068, 0.022, 0.152],
        scale: [1.0, 0.62, 1.25],
      },
      {
        geo: new THREE.SphereGeometry(0.036, 8, 6),
        col: accent,
        ao: 0.88,
        pos: [0.068, 0.022, 0.152],
        scale: [1.0, 0.62, 1.25],
      },
      // Back haunches + paws touching y = 0
      {
        geo: new THREE.SphereGeometry(0.066, 8, 6),
        col: coatShade,
        ao: 0.88,
        pos: [-0.082, 0.115, -0.122],
        scale: [0.75, 1.0, 1.15],
      },
      {
        geo: new THREE.SphereGeometry(0.066, 8, 6),
        col: coatShade,
        ao: 0.88,
        pos: [0.082, 0.115, -0.122],
        scale: [0.75, 1.0, 1.15],
      },
      {
        geo: new THREE.SphereGeometry(0.038, 8, 6),
        col: accent,
        ao: 0.86,
        pos: [-0.082, 0.023, -0.112],
        scale: [1.0, 0.6, 1.32],
      },
      {
        geo: new THREE.SphereGeometry(0.038, 8, 6),
        col: accent,
        ao: 0.86,
        pos: [0.082, 0.023, -0.112],
        scale: [1.0, 0.6, 1.32],
      },
      // Collar + tiny golden bell
      {
        geo: new THREE.TorusGeometry(0.076, 0.014, 7, 16),
        col: collar,
        ao: 0.96,
        pos: [0, 0.292, 0.162],
        rot: [Math.PI / 2 - 0.35, 0, 0],
      },
      {
        geo: new THREE.SphereGeometry(0.02, 8, 6),
        col: bell,
        ao: 1.0,
        pos: [0, 0.252, 0.242],
      },
    ];

    // Subtle coat pattern overlays merged into the same body draw call
    if (spec.pattern === 'tuxedo-tabby') {
      bodyParts.push(
        {
          geo: new THREE.SphereGeometry(0.112, 8, 6),
          col: coatDark,
          ao: 0.94,
          pos: [0, 0.222, 0.055],
          scale: [1.04, 0.72, 0.28],
        },
        {
          geo: new THREE.SphereGeometry(0.114, 8, 6),
          col: coatDark,
          ao: 0.94,
          pos: [0, 0.224, -0.025],
          scale: [1.06, 0.72, 0.28],
        },
        {
          geo: new THREE.SphereGeometry(0.106, 8, 6),
          col: coatDark,
          ao: 0.93,
          pos: [0, 0.214, -0.105],
          scale: [1.05, 0.7, 0.28],
        },
      );
    } else if (spec.pattern === 'marble') {
      const caramel = hexStr('#c68b59');
      bodyParts.push(
        {
          geo: new THREE.SphereGeometry(0.088, 8, 6),
          col: caramel,
          ao: 0.95,
          pos: [-0.055, 0.23, 0.03],
          scale: [0.85, 0.72, 1.15],
        },
        {
          geo: new THREE.SphereGeometry(0.082, 8, 6),
          col: accent,
          ao: 0.96,
          pos: [0.062, 0.222, -0.055],
          scale: [0.82, 0.7, 1.05],
        },
        {
          geo: new THREE.SphereGeometry(0.075, 8, 6),
          col: caramel,
          ao: 0.94,
          pos: [-0.045, 0.205, -0.135],
          scale: [0.95, 0.68, 0.85],
        },
      );
    } else if (spec.pattern === 'spotted') {
      const spotCol = hexStr('#332e2c');
      bodyParts.push(
        {
          geo: new THREE.SphereGeometry(0.074, 8, 6),
          col: spotCol,
          ao: 0.94,
          pos: [-0.062, 0.236, 0.025],
          scale: [0.82, 0.64, 0.95],
        },
        {
          geo: new THREE.SphereGeometry(0.078, 8, 6),
          col: spotCol,
          ao: 0.94,
          pos: [0.058, 0.224, -0.085],
          scale: [0.86, 0.68, 0.92],
        },
        {
          geo: new THREE.SphereGeometry(0.055, 8, 6),
          col: spotCol,
          ao: 0.93,
          pos: [0.048, 0.238, 0.085],
          scale: [0.76, 0.58, 0.78],
        },
      );
    }

    bodyGroup.add(makePartMesh(bodyParts));

    // 2. Articulated Head + muzzle + eyes + catchlights + pink nose (1 draw call)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.345, 0.195);
    bodyGroup.add(headGroup);

    const headParts: PartSpec[] = [
      // Rounded cranium
      {
        geo: new THREE.SphereGeometry(0.104, 12, 10),
        col: coat,
        ao: 0.96,
        pos: [0, 0.035, 0.015],
        scale: [1.1, 0.94, 0.98],
      },
      // Puffy muzzle cheeks + chin
      {
        geo: new THREE.SphereGeometry(0.034, 8, 6),
        col: accent,
        ao: 0.96,
        pos: [-0.028, -0.006, 0.095],
        scale: [1.12, 0.85, 0.85],
      },
      {
        geo: new THREE.SphereGeometry(0.034, 8, 6),
        col: accent,
        ao: 0.96,
        pos: [0.028, -0.006, 0.095],
        scale: [1.12, 0.85, 0.85],
      },
      {
        geo: new THREE.SphereGeometry(0.026, 8, 6),
        col: accent,
        ao: 0.92,
        pos: [0, -0.028, 0.086],
      },
      // Cute pink nose
      {
        geo: new THREE.SphereGeometry(0.015, 7, 6),
        col: nose,
        ao: 0.98,
        pos: [0, 0.009, 0.118],
        scale: [1.15, 0.78, 0.7],
      },
    ];

    if (spec.pattern === 'tuxedo-tabby') {
      headParts.push({
        geo: new THREE.SphereGeometry(0.056, 8, 6),
        col: coatDark,
        ao: 0.95,
        pos: [0, 0.092, 0.058],
        scale: [0.95, 0.55, 0.72],
      });
    } else if (spec.pattern === 'marble') {
      headParts.push({
        geo: new THREE.SphereGeometry(0.058, 8, 6),
        col: hexStr('#c68b59'),
        ao: 0.95,
        pos: [0.048, 0.072, 0.048],
        scale: [0.85, 0.72, 0.82],
      });
    } else if (spec.pattern === 'spotted') {
      headParts.push({
        geo: new THREE.SphereGeometry(0.054, 8, 6),
        col: hexStr('#332e2c'),
        ao: 0.95,
        pos: [-0.052, 0.074, 0.044],
        scale: [0.85, 0.7, 0.82],
      });
    }

    if (spec.bigEyes) {
      // Moolet's signature expressive oversized "bug eyes"
      headParts.push(
        {
          geo: new THREE.SphereGeometry(0.03, 10, 8),
          col: sclera,
          ao: 0.98,
          pos: [-0.05, 0.044, 0.092],
          scale: [1.06, 1.12, 0.62],
        },
        {
          geo: new THREE.SphereGeometry(0.03, 10, 8),
          col: sclera,
          ao: 0.98,
          pos: [0.05, 0.044, 0.092],
          scale: [1.06, 1.12, 0.62],
        },
        {
          geo: new THREE.SphereGeometry(0.023, 10, 8),
          col: eye,
          ao: 0.92,
          pos: [-0.05, 0.044, 0.104],
          scale: [1.0, 1.08, 0.56],
        },
        {
          geo: new THREE.SphereGeometry(0.023, 10, 8),
          col: eye,
          ao: 0.92,
          pos: [0.05, 0.044, 0.104],
          scale: [1.0, 1.08, 0.56],
        },
        { geo: new THREE.SphereGeometry(0.0085, 6, 4), col: glint, ao: 1.0, pos: [-0.042, 0.054, 0.115] },
        { geo: new THREE.SphereGeometry(0.0085, 6, 4), col: glint, ao: 1.0, pos: [0.042, 0.054, 0.115] },
        { geo: new THREE.SphereGeometry(0.0042, 6, 4), col: glint, ao: 1.0, pos: [-0.057, 0.036, 0.114] },
        { geo: new THREE.SphereGeometry(0.0042, 6, 4), col: glint, ao: 1.0, pos: [0.057, 0.036, 0.114] },
      );
    } else {
      // Standard expressive cat eyes + tiny white catchlights
      headParts.push(
        {
          geo: new THREE.SphereGeometry(0.018, 8, 6),
          col: eye,
          ao: 0.9,
          pos: [-0.048, 0.042, 0.096],
          scale: [0.95, 1.15, 0.55],
        },
        {
          geo: new THREE.SphereGeometry(0.018, 8, 6),
          col: eye,
          ao: 0.9,
          pos: [0.048, 0.042, 0.096],
          scale: [0.95, 1.15, 0.55],
        },
        { geo: new THREE.SphereGeometry(0.0055, 6, 4), col: glint, ao: 1.0, pos: [-0.042, 0.05, 0.105] },
        { geo: new THREE.SphereGeometry(0.0055, 6, 4), col: glint, ao: 1.0, pos: [0.042, 0.05, 0.105] },
      );
    }

    headGroup.add(makePartMesh(headParts));

    // 3 & 4. Articulated pointy ears with inner pink triangles
    const buildEar = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.064, 0.11, 0.012);
      const tilt = -side * 0.18;
      pivot.add(
        makePartMesh([
          {
            geo: new THREE.ConeGeometry(0.046, 0.096, 4),
            col: coat,
            ao: 0.96,
            pos: [0, 0.042, 0],
            rot: [0, Math.PI / 4, tilt],
          },
          {
            geo: new THREE.ConeGeometry(0.028, 0.064, 4),
            col: earInner,
            ao: 0.98,
            pos: [0, 0.034, 0.016],
            rot: [0, Math.PI / 4, tilt],
          },
        ]),
      );
      headGroup.add(pivot);
      return pivot;
    };
    const earLGroup = buildEar(-1);
    const earRGroup = buildEar(1);

    // 5. Articulated curling tail (1 draw call)
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.215, -0.205);
    bodyGroup.add(tailGroup);

    const tailMesh = makePartMesh([
      {
        geo: new THREE.CapsuleGeometry(0.022, 0.14, 5, 8),
        col: coat,
        ao: 0.93,
        pos: [0, 0.06, -0.055],
        rot: [-0.72, 0, 0],
      },
      {
        geo: new THREE.CapsuleGeometry(0.019, 0.13, 5, 8),
        col: coat,
        ao: 0.95,
        pos: [0, 0.185, -0.118],
        rot: [-0.18, 0, 0],
      },
      {
        geo: new THREE.CapsuleGeometry(0.017, 0.075, 5, 8),
        col: accent,
        ao: 0.97,
        pos: [0, 0.285, -0.105],
        rot: [0.42, 0, 0],
      },
    ]);
    tailGroup.add(tailMesh);

    return { headGroup, earLGroup, earRGroup, tailGroup };
  }

  private buildDogRig(
    spec: CatSpec,
    bodyGroup: THREE.Group,
    makePartMesh: (parts: PartSpec[]) => THREE.Mesh,
  ): { headGroup: THREE.Group; earLGroup: THREE.Group; earRGroup: THREE.Group; tailGroup: THREE.Group } {
    const coat = hexStr(spec.coat);
    const coatShade = shade(coat, 0.84);
    const earOuter = hexStr(spec.earInner);
    const accent = hexStr(spec.accent);
    const collar = hexStr(spec.collar);
    const tag = hexStr('#facc15');
    const eye = hexStr('#141218');
    const glint = hexStr('#fffaf0');
    const dogNose = hexStr('#1c1917');
    const tongue = hexStr('#fb7185');

    // 1. Sturdy ~1.25x taller/longer campus dog body + 4 legs + paws touching exact y = 0.00
    const bodyMesh = makePartMesh([
      // Longer rounded torso along Z
      {
        geo: new THREE.CapsuleGeometry(0.142, 0.3, 6, 12),
        col: coat,
        ao: 0.95,
        pos: [0, 0.272, 0],
        rot: [Math.PI / 2, 0, 0],
        scale: [1.04, 1.0, 0.96],
      },
      // Rounded hindquarters
      {
        geo: new THREE.SphereGeometry(0.138, 10, 8),
        col: coat,
        ao: 0.93,
        pos: [0, 0.242, -0.15],
        scale: [1.06, 0.94, 0.98],
      },
      // Warm cream chest ruff
      {
        geo: new THREE.SphereGeometry(0.122, 10, 8),
        col: accent,
        ao: 0.96,
        pos: [0, 0.27, 0.21],
        scale: [0.96, 0.96, 0.78],
      },
      // Sturdy neck
      {
        geo: new THREE.CylinderGeometry(0.088, 0.112, 0.125, 10),
        col: coatShade,
        ao: 0.89,
        pos: [0, 0.382, 0.205],
        rot: [0.36, 0, 0],
      },
      // Front legs + paws touching y = 0
      { geo: new THREE.CylinderGeometry(0.044, 0.036, 0.21, 8), col: coat, ao: 0.9, pos: [-0.086, 0.13, 0.185] },
      { geo: new THREE.CylinderGeometry(0.044, 0.036, 0.21, 8), col: coat, ao: 0.9, pos: [0.086, 0.13, 0.185] },
      {
        geo: new THREE.SphereGeometry(0.046, 8, 6),
        col: accent,
        ao: 0.88,
        pos: [-0.086, 0.028, 0.205],
        scale: [1.0, 0.62, 1.32],
      },
      {
        geo: new THREE.SphereGeometry(0.046, 8, 6),
        col: accent,
        ao: 0.88,
        pos: [0.086, 0.028, 0.205],
        scale: [1.0, 0.62, 1.32],
      },
      // Back haunches + legs + paws touching y = 0
      {
        geo: new THREE.SphereGeometry(0.084, 8, 6),
        col: coatShade,
        ao: 0.88,
        pos: [-0.1, 0.178, -0.162],
        scale: [0.76, 1.04, 1.15],
      },
      {
        geo: new THREE.SphereGeometry(0.084, 8, 6),
        col: coatShade,
        ao: 0.88,
        pos: [0.1, 0.178, -0.162],
        scale: [0.76, 1.04, 1.15],
      },
      { geo: new THREE.CylinderGeometry(0.042, 0.034, 0.165, 8), col: coat, ao: 0.89, pos: [-0.098, 0.105, -0.175] },
      { geo: new THREE.CylinderGeometry(0.042, 0.034, 0.165, 8), col: coat, ao: 0.89, pos: [0.098, 0.105, -0.175] },
      {
        geo: new THREE.SphereGeometry(0.046, 8, 6),
        col: accent,
        ao: 0.86,
        pos: [-0.098, 0.028, -0.158],
        scale: [1.0, 0.62, 1.34],
      },
      {
        geo: new THREE.SphereGeometry(0.046, 8, 6),
        col: accent,
        ao: 0.86,
        pos: [0.098, 0.028, -0.158],
        scale: [1.0, 0.62, 1.34],
      },
      // Red collar + golden round dog tag
      {
        geo: new THREE.TorusGeometry(0.098, 0.018, 7, 16),
        col: collar,
        ao: 0.96,
        pos: [0, 0.39, 0.215],
        rot: [Math.PI / 2 - 0.36, 0, 0],
      },
      {
        geo: new THREE.CylinderGeometry(0.024, 0.024, 0.01, 10),
        col: tag,
        ao: 1.0,
        pos: [0, 0.34, 0.318],
        rot: [Math.PI / 2, 0, 0],
      },
    ]);
    bodyGroup.add(bodyMesh);

    // 2. Dog head + elongated snout/muzzle + glossy dark dog nose + happy tongue + eyebrows
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.455, 0.265);
    bodyGroup.add(headGroup);

    const headMesh = makePartMesh([
      // Cranium
      {
        geo: new THREE.SphereGeometry(0.126, 12, 10),
        col: coat,
        ao: 0.96,
        pos: [0, 0.042, 0.01],
        scale: [1.04, 0.96, 1.05],
      },
      // Elongated dog snout / upper muzzle
      {
        geo: new THREE.CapsuleGeometry(0.052, 0.095, 6, 10),
        col: accent,
        ao: 0.96,
        pos: [0, 0.006, 0.136],
        rot: [Math.PI / 2, 0, 0],
        scale: [1.08, 1.0, 0.88],
      },
      // Lower jaw
      {
        geo: new THREE.CapsuleGeometry(0.036, 0.07, 5, 8),
        col: accent,
        ao: 0.92,
        pos: [0, -0.028, 0.122],
        rot: [Math.PI / 2, 0, 0],
      },
      // Friendly happy pink tongue peek
      {
        geo: new THREE.SphereGeometry(0.022, 8, 6),
        col: tongue,
        ao: 0.96,
        pos: [0, -0.044, 0.156],
        scale: [1.0, 0.45, 1.25],
      },
      // Dark glossy dog nose at snout tip
      {
        geo: new THREE.SphereGeometry(0.028, 8, 6),
        col: dogNose,
        ao: 0.92,
        pos: [0, 0.024, 0.206],
        scale: [1.22, 0.85, 0.82],
      },
      // Warm friendly eyes + catchlights
      {
        geo: new THREE.SphereGeometry(0.021, 8, 6),
        col: eye,
        ao: 0.9,
        pos: [-0.058, 0.062, 0.108],
        scale: [0.95, 1.08, 0.58],
      },
      {
        geo: new THREE.SphereGeometry(0.021, 8, 6),
        col: eye,
        ao: 0.9,
        pos: [0.058, 0.062, 0.108],
        scale: [0.95, 1.08, 0.58],
      },
      { geo: new THREE.SphereGeometry(0.0065, 6, 4), col: glint, ao: 1.0, pos: [-0.052, 0.071, 0.12] },
      { geo: new THREE.SphereGeometry(0.0065, 6, 4), col: glint, ao: 1.0, pos: [0.052, 0.071, 0.12] },
      // Expressive cream dog eyebrow dots
      {
        geo: new THREE.SphereGeometry(0.015, 7, 5),
        col: accent,
        ao: 0.98,
        pos: [-0.052, 0.098, 0.102],
        scale: [1.3, 0.62, 0.55],
      },
      {
        geo: new THREE.SphereGeometry(0.015, 7, 5),
        col: accent,
        ao: 0.98,
        pos: [0.052, 0.098, 0.102],
        scale: [1.3, 0.62, 0.55],
      },
    ]);
    headGroup.add(headMesh);

    // 3 & 4. Floppy drooping dog ears hanging down along sides of the head
    const buildFloppyEar = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.108, 0.095, 0.008);
      pivot.add(
        makePartMesh([
          {
            geo: new THREE.CapsuleGeometry(0.04, 0.115, 5, 8),
            col: earOuter,
            ao: 0.94,
            pos: [side * 0.024, -0.068, 0.012],
            rot: [0.14, 0, side * 0.24],
            scale: [0.56, 1.0, 1.15],
          },
          {
            geo: new THREE.SphereGeometry(0.036, 7, 6),
            col: coatShade,
            ao: 0.92,
            pos: [side * 0.036, -0.132, 0.022],
            scale: [0.55, 0.88, 1.1],
          },
        ]),
      );
      headGroup.add(pivot);
      return pivot;
    };
    const earLGroup = buildFloppyEar(-1);
    const earRGroup = buildFloppyEar(1);

    // 5. Upright wagging fluffy dog tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.305, -0.285);
    bodyGroup.add(tailGroup);

    const tailMesh = makePartMesh([
      {
        geo: new THREE.CapsuleGeometry(0.032, 0.155, 5, 8),
        col: coat,
        ao: 0.94,
        pos: [0, 0.088, -0.042],
        rot: [-0.42, 0, 0],
      },
      {
        geo: new THREE.CapsuleGeometry(0.028, 0.115, 5, 8),
        col: accent,
        ao: 0.97,
        pos: [0, 0.215, -0.076],
        rot: [-0.08, 0, 0],
      },
    ]);
    tailGroup.add(tailMesh);

    return { headGroup, earLGroup, earRGroup, tailGroup };
  }

  private spawnResident(spec: CatSpec, idx: number): void {
    const isDog = spec.species === 'dog';
    const root = new THREE.Group();
    root.name = `${isDog ? 'Dog' : 'Cat'}_${spec.name}`;

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const geometries: THREE.BufferGeometry[] = [];
    const makePartMesh = (parts: PartSpec[]): THREE.Mesh => {
      const geo = mergeParts(parts);
      geometries.push(geo);
      const mesh = new THREE.Mesh(geo, M.character);
      mesh.frustumCulled = false;
      return mesh;
    };

    const { headGroup, earLGroup, earRGroup, tailGroup } = isDog
      ? this.buildDogRig(spec, bodyGroup, makePartMesh)
      : this.buildCatRig(spec, bodyGroup, makePartMesh);

    // 6. Soft grounded contact blob shadow (1 draw call, pinned to ground/deck below resident)
    const shadowAlpha = { value: 0.36 };
    const shadowMat = M.blobShadow(shadowAlpha);
    const shadowMesh = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadowMesh.frustumCulled = false;
    shadowMesh.renderOrder = 2;
    shadowMesh.rotation.y = spec.yaw;
    shadowMesh.scale.set(isDog ? 0.78 : 0.62, 1, isDog ? 1.02 : 0.78);
    this.root.add(shadowMesh);

    // Compact nameplate sprite (visible within 14 m)
    const labelText = isDog ? `${spec.name} 🐾` : spec.name;
    const label = this.createNameplateTexture(labelText);
    const labelMat = new THREE.SpriteMaterial({
      map: label.tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    const labelScaleW = isDog ? 1.04 : 0.98;
    labelSprite.position.set(0, isDog ? 0.98 : 0.76, 0);
    labelSprite.scale.set(labelScaleW, labelScaleW / label.aspect, 1);
    labelSprite.visible = false;
    root.add(labelSprite);

    // Reaction speech bubble sprite (visible for 3.5 s after petting)
    const speechMat = new THREE.SpriteMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const speechSprite = new THREE.Sprite(speechMat);
    speechSprite.position.set(0, isDog ? 1.34 : 1.08, 0);
    speechSprite.visible = false;
    root.add(speechSprite);

    // Initial grounding from coarse/approx terrain; snaps cleanly onto loaded leaf surface/deck in update().
    const approx = this.walk.approxGround(spec.x, spec.z);
    let baseY = approx ?? spec.fallbackY;
    let groundedOnLeaf = false;
    if (this.walk.loaded(spec.x, spec.z)) {
      const snapped = this.walk.surfaceBelow(spec.x, spec.z, baseY + 6);
      if (snapped !== null) {
        baseY = snapped;
        groundedOnLeaf = true;
      }
    }

    root.position.set(spec.x, baseY, spec.z);
    root.rotation.y = spec.yaw;
    shadowMesh.position.set(spec.x, baseY + 0.018, spec.z);
    this.root.add(root);

    this.cats.push({
      spec,
      root,
      bodyGroup,
      headGroup,
      earLGroup,
      earRGroup,
      tailGroup,
      shadowMesh,
      shadowMat,
      shadowAlpha,
      labelSprite,
      labelMat,
      speechSprite,
      speechMat,
      geometries,
      baseY,
      groundedOnLeaf,
      phase: idx * 1.43,
      earTwitchCooldown: 2.0 + (idx % 4) * 1.1,
      earTwitchTimer: 0,
      earTwitchSide: idx % 2 === 0 ? -1 : 1,
      hopTimer: 0,
      hopDuration: 0.68,
      speechTimer: 0,
      speechDuration: SPEECH_DURATION,
      petCount: 0,
      lastReaction: '',
    });
  }

  private groundCat(cat: CatEntity): void {
    if (cat.groundedOnLeaf || !this.walk.loaded(cat.spec.x, cat.spec.z)) return;
    const approx = this.walk.approxGround(cat.spec.x, cat.spec.z) ?? cat.baseY;
    const snapped = this.walk.surfaceBelow(cat.spec.x, cat.spec.z, approx + 6);
    if (snapped !== null) {
      cat.baseY = snapped;
      cat.groundedOnLeaf = true;
      cat.root.position.y = snapped;
      cat.shadowMesh.position.y = snapped + 0.018;
    }
  }

  private findNearestInteractable(playerPos: THREE.Vector3): { cat: CatEntity; dist: number } | null {
    let best: CatEntity | null = null;
    let bestDist = INTERACT_RADIUS;

    for (let i = 0; i < this.cats.length; i++) {
      const cat = this.cats[i];
      if (Math.abs(playerPos.y - (cat.baseY + 0.9)) > VERTICAL_INTERACT_BAND) continue;
      const dist = Math.hypot(playerPos.x - cat.spec.x, playerPos.z - cat.spec.z);
      if (dist <= bestDist) {
        bestDist = dist;
        best = cat;
      }
    }
    return best ? { cat: best, dist: bestDist } : null;
  }

  private spawnHeartBurst(x: number, y: number, z: number, isDog: boolean): void {
    const count = 4 + Math.floor(Math.random() * 3); // 4–6 rising hearts
    const startH = isDog ? 0.74 : 0.56;
    for (let i = 0; i < count; i++) {
      const tex = this.heartTextures[i % this.heartTextures.length];
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.55;
      const spread = 0.14 + Math.random() * 0.18;
      const startX = x + Math.cos(angle) * 0.16;
      const startZ = z + Math.sin(angle) * 0.16;
      sprite.position.set(startX, y + startH + Math.random() * 0.14, startZ);
      const baseScale = 0.22 + Math.random() * 0.12;
      sprite.scale.set(baseScale, baseScale, 1);
      this.root.add(sprite);

      this.hearts.push({
        sprite,
        mat,
        baseX: startX,
        baseZ: startZ,
        vx: Math.cos(angle) * spread,
        vy: 0.85 + Math.random() * 0.45,
        vz: Math.sin(angle) * spread,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.05 + Math.random() * 0.05,
        age: 0,
        life: 1.2 + Math.random() * 0.4,
        baseScale,
      });
    }
  }

  /** Send Puffin running toward a target (e.g. fetching a thrown frisbee). */
  setPuffinTarget(x: number, z: number): void {
    this.puffinTarget = { x, z };
  }

  /** Return Puffin's live 3D world position. */
  getPuffinPos(): { x: number; y: number; z: number } | null {
    const p = this.cats.find((c) => c.spec.id === 'dog-puffin');
    return p ? { x: p.root.position.x, y: p.baseY, z: p.root.position.z } : null;
  }

  /** Advance animations, stream-ground residents on loaded tiles, and return the nearest within 3.6 m. */
  update(dt: number, playerPos: THREE.Vector3, camPos: THREE.Vector3): NearbyCat | null {
    const step = Math.min(0.1, Math.max(0, dt));
    this.elapsed += step;

    // Update rising heart particles
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += step;
      if (h.age >= h.life) {
        this.root.remove(h.sprite);
        h.mat.dispose();
        this.hearts.splice(i, 1);
        continue;
      }
      const p = h.age / h.life;
      h.baseX += h.vx * step;
      h.baseZ += h.vz * step;
      const sway = Math.sin(this.elapsed * 5.2 + h.swayPhase) * h.swayAmp * p;
      h.sprite.position.x = h.baseX + sway;
      h.sprite.position.y += h.vy * step;
      h.sprite.position.z = h.baseZ;
      h.vy *= Math.exp(-step * 0.65);
      const scale = h.baseScale * (0.72 + Math.sin(Math.min(1, p * 2.8) * Math.PI * 0.5) * 0.42);
      h.sprite.scale.set(scale, scale, 1);
      h.mat.opacity = p < 0.62 ? 1 : (1 - p) / 0.38;
    }

    let nearest: CatEntity | null = null;
    let nearestDist = INTERACT_RADIUS;

    for (let i = 0; i < this.cats.length; i++) {
      const cat = this.cats[i];
      const isDog = cat.spec.species === 'dog';

      // Snap onto real leaf terrain/deck once the tile streams in
      this.groundCat(cat);

      // Puffin frisbee-fetch sprint
      if (isDog && this.puffinTarget) {
        const tx = this.puffinTarget.x;
        const tz = this.puffinTarget.z;
        const dx = tx - cat.root.position.x;
        const dz = tz - cat.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.75) {
          const run = Math.min(dist, 6.8 * step);
          cat.root.position.x += (dx / dist) * run;
          cat.root.position.z += (dz / dist) * run;
          const fy = this.walk.surfaceBelow(cat.root.position.x, cat.root.position.z, cat.baseY + 2.5);
          if (fy !== null) cat.baseY = fy;
          cat.root.position.y = cat.baseY + Math.abs(Math.sin(this.elapsed * 14)) * 0.22;
          cat.root.rotation.y = Math.atan2(dx, dz);
          cat.shadowMesh.position.set(cat.root.position.x, cat.baseY + 0.018, cat.root.position.z);
        } else {
          this.puffinTarget = null;
          cat.root.position.y = cat.baseY;
        }
      }

      // Tick speech timer even if briefly off-distance so reactions expire cleanly
      if (cat.speechTimer > 0) {
        cat.speechTimer = Math.max(0, cat.speechTimer - step);
        if (cat.speechTimer === 0) cat.speechSprite.visible = false;
      }

      // Track nearest interactable resident to the player
      const pdx = playerPos.x - cat.root.position.x;
      const pdz = playerPos.z - cat.root.position.z;
      const pDistSq = pdx * pdx + pdz * pdz;
      if (
        pDistSq <= INTERACT_RADIUS * INTERACT_RADIUS &&
        Math.abs(playerPos.y - (cat.baseY + 0.9)) <= VERTICAL_INTERACT_BAND
      ) {
        const d = Math.sqrt(pDistSq);
        if (d <= nearestDist) {
          nearestDist = d;
          nearest = cat;
        }
      }

      // Distance-cull beyond 120 m from camera so distant residents cost 0 draw calls
      const cdx = camPos.x - cat.spec.x;
      const cdz = camPos.z - cat.spec.z;
      const camDistSq = cdx * cdx + cdz * cdz;
      if (camDistSq > CULL_DIST_SQ) {
        if (cat.root.visible) {
          cat.root.visible = false;
          cat.shadowMesh.visible = false;
        }
        continue;
      }
      cat.root.visible = true;
      cat.shadowMesh.visible = true;

      const t = this.elapsed + cat.phase;

      // Gentle idle breathing
      const breath = 1 + Math.sin(t * (isDog ? 3.2 : 2.4)) * 0.028;

      // Ear animation: floppy gentle sway/bounce for Puffin, periodic pointy ear twitch for cats
      if (isDog) {
        const flop = Math.sin(t * 3.2) * 0.07;
        cat.earLGroup.rotation.z = -flop;
        cat.earRGroup.rotation.z = flop;
      } else {
        if (cat.earTwitchTimer > 0) {
          cat.earTwitchTimer = Math.max(0, cat.earTwitchTimer - step);
        } else {
          cat.earTwitchCooldown -= step;
          if (cat.earTwitchCooldown <= 0) {
            cat.earTwitchTimer = 0.22;
            cat.earTwitchSide = Math.random() < 0.5 ? -1 : 1;
            cat.earTwitchCooldown = 2.6 + Math.random() * 3.8;
          }
        }
        const twitchAngle =
          cat.earTwitchTimer > 0 ? Math.sin((cat.earTwitchTimer / 0.22) * Math.PI * 2) * 0.26 : 0;
        cat.earLGroup.rotation.z = cat.earTwitchSide === -1 ? twitchAngle : 0;
        cat.earRGroup.rotation.z = cat.earTwitchSide === 1 ? -twitchAngle : 0;
      }

      // Curious head look toward nearby player within 8 m
      if (pDistSq < LOOK_DIST_SQ && Math.abs(playerPos.y - (cat.baseY + 0.9)) <= 4.0) {
        const desiredWorldYaw = Math.atan2(pdx, pdz);
        const relYaw = THREE.MathUtils.clamp(wrapAngle(desiredWorldYaw - cat.root.rotation.y), -1.02, 1.02);
        const k = 1 - Math.exp(-step * 6.5);
        cat.headGroup.rotation.y = THREE.MathUtils.lerp(cat.headGroup.rotation.y, relYaw, k);
        cat.headGroup.rotation.x = THREE.MathUtils.lerp(cat.headGroup.rotation.x, -0.18, k);
        cat.headGroup.rotation.z = THREE.MathUtils.lerp(cat.headGroup.rotation.z, relYaw * 0.09, k);
      } else {
        const k = 1 - Math.exp(-step * 3.2);
        cat.headGroup.rotation.y = THREE.MathUtils.lerp(cat.headGroup.rotation.y, Math.sin(t * 0.65) * 0.22, k);
        cat.headGroup.rotation.x = THREE.MathUtils.lerp(cat.headGroup.rotation.x, 0, k);
        cat.headGroup.rotation.z = THREE.MathUtils.lerp(cat.headGroup.rotation.z, 0, k);
      }

      // Idle tail motion vs joyful hop & rapid tail wag when petted
      let hopY = 0;
      if (cat.hopTimer > 0) {
        cat.hopTimer = Math.max(0, cat.hopTimer - step);
        const u = 1 - cat.hopTimer / cat.hopDuration;
        hopY = Math.sin(u * Math.PI) * (isDog ? 0.42 : 0.38);
        const stretch = 1 + Math.sin(u * Math.PI * 2) * 0.08;
        cat.bodyGroup.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        cat.root.position.y = cat.baseY + hopY;
        cat.root.rotation.y = cat.spec.yaw + Math.sin(u * Math.PI * 2) * 0.32;
        cat.tailGroup.rotation.z = Math.sin(u * Math.PI * (isDog ? 14 : 9)) * (isDog ? 0.78 : 0.65);
        cat.tailGroup.rotation.x = isDog ? 0.16 : 0.22;
        if (isDog) {
          const earBounce = Math.abs(Math.sin(u * Math.PI * 3)) * 0.34;
          cat.earLGroup.rotation.z = -earBounce;
          cat.earRGroup.rotation.z = earBounce;
          cat.earLGroup.rotation.x = 0.08;
          cat.earRGroup.rotation.x = 0.08;
        } else {
          cat.earLGroup.rotation.x = -0.14;
          cat.earRGroup.rotation.x = -0.14;
        }
      } else {
        cat.bodyGroup.scale.set(1, breath, 1);
        cat.root.position.y = cat.baseY;
        cat.root.rotation.y = lerpAngle(cat.root.rotation.y, cat.spec.yaw, 1 - Math.exp(-step * 5.5));
        if (isDog) {
          // Enthusiastic upright dog wag (faster when a friendly student is nearby)
          const wagFreq = pDistSq < LOOK_DIST_SQ ? 9.5 : 5.8;
          cat.tailGroup.rotation.z = Math.sin(t * wagFreq) * 0.44;
          cat.tailGroup.rotation.x = 0.08 + Math.cos(t * 2.8) * 0.06;
        } else {
          cat.tailGroup.rotation.z = Math.sin(t * 2.1) * 0.34;
          cat.tailGroup.rotation.x = Math.cos(t * 1.4) * 0.1;
        }
        cat.earLGroup.rotation.x = 0;
        cat.earRGroup.rotation.x = 0;
      }

      // Keep blob shadow grounded on terrain/deck and soften gently during hop
      cat.shadowMesh.position.set(cat.spec.x, cat.baseY + 0.018, cat.spec.z);
      cat.shadowMesh.rotation.y = cat.root.rotation.y;
      const sScale = 1 + hopY * 0.28;
      cat.shadowMesh.scale.set((isDog ? 0.78 : 0.62) * sScale, 1, (isDog ? 1.02 : 0.78) * sScale);
      cat.shadowAlpha.value = 0.36 * Math.exp(-hopY * 1.4);

      // Nameplate visibility within 14 m
      const labelDistSq = Math.min(pDistSq, camDistSq);
      const showLabel = labelDistSq < LABEL_DIST_SQ;
      cat.labelSprite.visible = showLabel;
      if (showLabel) {
        const d = Math.sqrt(labelDistSq);
        cat.labelMat.opacity = THREE.MathUtils.clamp((LABEL_DIST - d) / 3.2, 0, 0.96);
        cat.labelSprite.position.y = (isDog ? 0.98 : 0.76) + Math.sin(t * 2.4) * 0.02;
      }

      // Reaction speech bubble animation
      if (cat.speechTimer > 0) {
        const age = cat.speechDuration - cat.speechTimer;
        const fadeIn = Math.min(1, age / 0.18);
        const fadeOut = Math.min(1, cat.speechTimer / 0.35);
        cat.speechMat.opacity = Math.min(fadeIn, fadeOut);
        cat.speechSprite.visible = true;
        cat.speechSprite.position.y = (isDog ? 1.34 : 1.08) + Math.sin(t * 3.0) * 0.025;
      }
    }

    if (!nearest) return null;
    return {
      id: nearest.spec.id,
      name: nearest.spec.name,
      spot: nearest.spec.spot,
      dist: nearestDist,
      petted: this.pettedIds.has(nearest.spec.id),
    };
  }

  /** Pet the nearest resident within 3.6 m of playerPos, triggering hop, hearts, speech bubble, and progress save. */
  petNearest(playerPos: THREE.Vector3): PetResult | null {
    const found = this.findNearestInteractable(playerPos);
    if (!found) return null;

    const { cat, dist } = found;
    const isDog = cat.spec.species === 'dog';
    const firstTime = !this.pettedIds.has(cat.spec.id);
    if (firstTime) {
      this.pettedIds.add(cat.spec.id);
      savePettedIds(this.pettedIds);
    }

    // Showcase this resident's signature personality reactions first, then mix with general reactions
    let reaction: string;
    const sig = cat.spec.reactions;
    if (cat.petCount < sig.length) {
      reaction = sig[cat.petCount];
    } else {
      const general = isDog ? DOG_REACTIONS : CAT_REACTIONS;
      const pool = [...sig, ...sig, ...general];
      let idx = Math.floor(Math.random() * pool.length);
      if (pool[idx] === cat.lastReaction) idx = (idx + 1) % pool.length;
      reaction = pool[idx];
    }
    cat.petCount++;
    cat.lastReaction = reaction;

    const bubble = this.getSpeechTexture(reaction);
    cat.speechMat.map = bubble.tex;
    cat.speechMat.needsUpdate = true;
    cat.speechSprite.scale.set(1.42, 1.42 / bubble.aspect, 1);
    cat.speechSprite.visible = true;
    cat.speechTimer = cat.speechDuration;

    cat.hopTimer = cat.hopDuration;
    this.spawnHeartBurst(cat.spec.x, cat.baseY, cat.spec.z, isDog);
    this.onPet?.(cat.spec.id, firstTime);

    return {
      cat: {
        id: cat.spec.id,
        name: cat.spec.name,
        spot: cat.spec.spot,
        dist,
        petted: true,
      },
      totalPetted: this.pettedIds.size,
      totalCats: this.cats.length,
      firstTime,
      reaction,
    };
  }

  /** Everyone who can be petted, and whether you have met them yet. */
  get residents(): Resident[] {
    return this.cats.map(({ spec: s }) => ({
      id: s.id,
      name: s.name,
      spot: s.spot,
      dog: s.species === 'dog',
      x: s.x,
      z: s.z,
      met: this.pettedIds.has(s.id),
    }));
  }

  /** Toggle visibility of all residents, shadows, nameplates, speech bubbles, and hearts (e.g. during captures). */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.visible = visible;
  }

  /** Ids of every resident you have petted. */
  get met(): ReadonlySet<string> {
    return this.pettedIds;
  }

  /** True while a resident is hopping, hearts are rising, or a reaction bubble is animating. */
  get activeAnimation(): boolean {
    if (!this.visible) return false;
    if (this.hearts.length > 0) return true;
    for (let i = 0; i < this.cats.length; i++) {
      if (this.cats[i].hopTimer > 0 || this.cats[i].speechTimer > 0) return true;
    }
    return false;
  }

  dispose(): void {
    this.scene.remove(this.root);

    for (const h of this.hearts) {
      this.root.remove(h.sprite);
      h.mat.dispose();
    }
    this.hearts.length = 0;

    for (const cat of this.cats) {
      for (const geo of cat.geometries) geo.dispose();
      cat.shadowMat.dispose();
      cat.labelMat.dispose();
      cat.speechMat.dispose();
    }
    this.cats.length = 0;

    this.shadowGeo.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
    this.speechTextures.clear();
    this.heartTextures.length = 0;
  }
}
