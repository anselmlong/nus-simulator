import * as THREE from 'three';
import {
  BACKPACK_PALETTE,
  FACULTIES,
  HAIR_PALETTE,
  PANTS_PALETTE,
  SHOE_PALETTE,
  SKIN_PALETTE,
  TOP_PALETTE,
} from '../constants';
import { createCharacterMesh } from '../player/avatar';
import { mergeStaticRig } from '../game/mergeRig';
import type {
  CharacterRig,
  PlayerAppearance,
  RoadDef,
  TerrainQuery,
  WorldData,
} from '../types';
import { skipHiddenMatrices } from '../engine/batching';

export interface InteractableCat {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

const NPC_CULL_DIST = 180;
const NPC_CULL_DIST_SQ = NPC_CULL_DIST * NPC_CULL_DIST;
const SPEECH_DIST = 32;
const SPEECH_DIST_SQ = SPEECH_DIST * SPEECH_DIST;
const BOAR_CULL_DIST_SQ = 210 * 210;
const CAT_CULL_DIST_SQ = 140 * 140;

const NUS_QUOTES = [
  'bro D2 full again sia',
  'chope seat at Deck pls',
  'CS2040S finals cooked me',
  'utown starbucks got plug?',
  'mala xiang guo at Flavours?',
  'just missed A1 by 2 secs',
  'climbing at USC later',
  'AYE jam again',
  'techno edge chicken rice slaps',
  'sde4 AC so cold',
  'walk up kent ridge = leg day',
  'CLB level 6 full alr',
  'S/U everything lah',
  'prof uploading webcast anot?',
  'supper at supper stretch?',
];

export interface TalkableStudent {
  index: number;
  x: number;
  y: number;
  z: number;
  faculty: string;
  year: number;
}

interface StudentNpc {
  rig: CharacterRig;
  faculty: string;
  year: number;
  kind: 'walker' | 'hangout';
  // Walker path
  pts?: [number, number][];
  cumDist?: number[];
  totalLen?: number;
  pathDist: number;
  dir: 1 | -1;
  walkSpeed: number;
  pauseTimer: number;
  // Hangout anchor
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  idleTimer: number;
  // Transform
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  // Speech bubble
  quoteIndex: number;
  speechSprite: THREE.Sprite;
  speechMat: THREE.SpriteMaterial;
  speechTimer: number;
  speechDuration: number;
  speechCooldown: number;
  speaking: boolean;
}

interface CatSpec {
  id: string;
  name: string;
  spot: string;
  x: number;
  z: number;
  coat: string;
  accent: string;
  collar: string;
  earInner: string;
}

interface CampusCat {
  info: InteractableCat;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  baseY: number;
  baseYaw: number;
  phase: number;
  hopTimer: number;
  hopDuration: number;
  petCount: number;
}

interface HeartParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseScale: number;
}

interface WildBoar {
  root: THREE.Group;
  headGroup: THREE.Group;
  tailMesh: THREE.Object3D;
  legs: THREE.Object3D[];
  alertSprite: THREE.Sprite;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  state: 'wander' | 'graze' | 'flee';
  stateTimer: number;
  legPhase: number;
  startleHop: number;
  alertTimer: number;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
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

export class NpcAndWildlifeSystem {
  private readonly scene: THREE.Scene;
  private readonly world: WorldData;
  private readonly terrain: TerrainQuery;
  private readonly root = new THREE.Group();
  private readonly rng = makeRng(20260409);

  private readonly npcs: StudentNpc[] = [];
  private readonly cats: CampusCat[] = [];
  private readonly catById = new Map<string, CampusCat>();
  private readonly boars: WildBoar[] = [];
  private readonly hearts: HeartParticle[] = [];

  private readonly quoteTextures = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly heartTex: THREE.CanvasTexture;
  private readonly alertTex: THREE.CanvasTexture;
  private elapsed = 0;

  constructor(scene: THREE.Scene, world: WorldData, terrain: TerrainQuery) {
    this.scene = scene;
    this.world = world;
    this.terrain = terrain;

    this.root.name = 'NpcAndWildlifeSystem';
    this.scene.add(this.root);

    this.heartTex = this.createHeartTexture();
    this.alertTex = this.createAlertTexture();

    this.spawnStudents();
    this.spawnCampusCats();
    this.spawnWildBoars();
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.rng() * arr.length)];
  }

  private randomAppearance(idx: number): PlayerAppearance {
    const topStyles: ('tee' | 'hoodie' | 'polo')[] = ['tee', 'hoodie', 'polo'];
    return {
      name: `Student${idx + 1}`,
      skin: this.pick(SKIN_PALETTE),
      hair: this.pick(HAIR_PALETTE),
      hairStyle: Math.floor(this.rng() * 5),
      top: this.pick(TOP_PALETTE),
      topStyle: this.pick(topStyles),
      pants: this.pick(PANTS_PALETTE),
      shoes: this.pick(SHOE_PALETTE),
      backpack: this.pick(BACKPACK_PALETTE),
      faculty: this.pick(FACULTIES),
    };
  }

  private getSpeechTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } {
    const existing = this.quoteTextures.get(text);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.font = '600 28px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = Math.min(440, ctx.measureText(text).width);
    const boxW = Math.max(170, textW + 46);
    const boxH = 66;
    const bx = (512 - boxW) / 2;
    const by = 18;

    // Soft drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.32)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    roundRect(ctx, bx, by, boxW, boxH, 22);
    ctx.fill();
    ctx.restore();

    // Subtle border
    ctx.strokeStyle = 'rgba(0, 61, 124, 0.28)';
    ctx.lineWidth = 3;
    roundRect(ctx, bx, by, boxW, boxH, 22);
    ctx.stroke();

    // Speech pointer triangle
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.moveTo(244, by + boxH - 2);
    ctx.lineTo(268, by + boxH - 2);
    ctx.lineTo(256, by + boxH + 16);
    ctx.closePath();
    ctx.fill();

    // Quote text
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, by + boxH / 2 + 1, 438);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    const entry = { tex, aspect: 512 / 128 };
    this.quoteTextures.set(text, entry);
    return entry;
  }

  private createCatLabelTexture(name: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    roundRect(ctx, 28, 12, 200, 48, 22);
    ctx.fill();

    ctx.strokeStyle = 'rgba(239, 124, 0, 0.85)';
    ctx.lineWidth = 3;
    roundRect(ctx, 28, 12, 200, 48, 22);
    ctx.stroke();

    ctx.fillStyle = '#fff7ed';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 37);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createHeartTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.save();
    ctx.translate(64, 66);
    ctx.fillStyle = '#fb7185';
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.bezierCurveTo(-48, 2, -52, -38, -22, -40);
    ctx.bezierCurveTo(-6, -42, 0, -24, 0, -18);
    ctx.bezierCurveTo(0, -24, 6, -42, 22, -40);
    ctx.bezierCurveTo(52, -38, 48, 2, 0, 32);
    ctx.closePath();
    ctx.fill();

    // Little glossy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-18, -20, 8, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createAlertTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(48, 48, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 48, 50);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private preparePath(road: RoadDef): { pts: [number, number][]; cumDist: number[]; totalLen: number } | null {
    const pts = road.pts;
    if (pts.length < 2) return null;
    const cumDist: number[] = new Array(pts.length);
    cumDist[0] = 0;
    for (let i = 1; i < pts.length; i++) {
      cumDist[i] =
        cumDist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    const totalLen = cumDist[pts.length - 1];
    if (totalLen < 24) return null;
    return { pts, cumDist, totalLen };
  }

  private samplePath(
    pts: [number, number][],
    cumDist: number[],
    dist: number
  ): { x: number; z: number; dx: number; dz: number } {
    const total = cumDist[cumDist.length - 1];
    const d = Math.max(0, Math.min(total, dist));
    let lo = 0;
    let hi = cumDist.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumDist[mid] <= d) lo = mid;
      else hi = mid;
    }
    const seg = Math.max(1e-5, cumDist[hi] - cumDist[lo]);
    const t = (d - cumDist[lo]) / seg;
    const x = pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t;
    const z = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t;
    let dx = pts[hi][0] - pts[lo][0];
    let dz = pts[hi][1] - pts[lo][1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    return { x, z, dx, dz };
  }

  private safeSpot(x: number, z: number, radius = 0.42): { x: number; y: number; z: number } {
    let cx = x;
    let cz = z;
    let cy = this.terrain.getGroundHeight(cx, cz);
    for (let iter = 0; iter < 3; iter++) {
      const r = this.terrain.resolveHorizontal(cx, cy, cz, radius, 1.65);
      cx = r.x;
      cz = r.z;
      cy = this.terrain.getGroundHeight(cx, cz);
      if (!r.hitWall) break;
    }
    return { x: cx, y: cy, z: cz };
  }

  private spawnStudents(): void {
    // 1. Gather candidate real campus footpaths & covered walkways
    const hubs: [number, number][] = [
      [-367, -879], // UTown
      [-345, 0], // CLB
      [-230, 215], // COM3 / SoC
      [-445, 205], // The Deck / FASS
      [445, 10], // Frontier / Science
      [-555, -240], // Engineering / Techno Edge
      [-170, -235], // YIH / USC
      [-245, 410], // Biz
      [475, 590], // PGPR
    ];

    const validWalkways: {
      road: RoadDef;
      pts: [number, number][];
      cumDist: number[];
      totalLen: number;
      midX: number;
      midZ: number;
    }[] = [];

    for (const road of this.world.roads) {
      if (road.kind !== 'footway' && road.kind !== 'covered' && road.kind !== 'cycleway') {
        continue;
      }
      const prep = this.preparePath(road);
      if (!prep || prep.totalLen < 28 || prep.totalLen > 450) continue;
      const mid = prep.pts[Math.floor(prep.pts.length / 2)];
      validWalkways.push({
        road,
        pts: prep.pts,
        cumDist: prep.cumDist,
        totalLen: prep.totalLen,
        midX: mid[0],
        midZ: mid[1],
      });
    }

    // Pick 24 well-distributed real footpaths/covered walkways around campus hubs
    const chosenWalkways: typeof validWalkways = [];
    const usedIds = new Set<string>();

    for (let pass = 0; pass < 3 && chosenWalkways.length < 24; pass++) {
      for (const [hx, hz] of hubs) {
        if (chosenWalkways.length >= 24) break;
        const nearby = validWalkways.filter((w) => {
          if (usedIds.has(w.road.id)) return false;
          const d = Math.hypot(w.midX - hx, w.midZ - hz);
          return d < 185;
        });
        if (nearby.length > 0) {
          // Prefer covered walkways on pass 0 for authentic NUS vibe
          const covered = nearby.filter((w) => w.road.kind === 'covered');
          const pool = pass === 0 && covered.length > 0 ? covered : nearby;
          const pick = pool[Math.floor(this.rng() * pool.length)];
          usedIds.add(pick.road.id);
          chosenWalkways.push(pick);
        }
      }
    }

    // Fill any remainder up to 24 from general walkways
    while (chosenWalkways.length < 24 && validWalkways.length > 0) {
      const candidate = validWalkways[Math.floor(this.rng() * validWalkways.length)];
      if (usedIds.has(candidate.road.id) && usedIds.size < validWalkways.length) continue;
      usedIds.add(candidate.road.id);
      chosenWalkways.push(candidate);
    }

    let npcCounter = 0;

    // Spawn 24 walking students
    for (const w of chosenWalkways) {
      const startDist = this.rng() * w.totalLen;
      const sample = this.samplePath(w.pts, w.cumDist, startDist);
      const dir: 1 | -1 = this.rng() < 0.5 ? 1 : -1;
      const y = this.terrain.getGroundHeight(sample.x, sample.z);
      const yaw = Math.atan2(sample.dx * dir, sample.dz * dir);

      this.addStudentNpc({
        idx: npcCounter++,
        kind: 'walker',
        x: sample.x,
        y,
        z: sample.z,
        yaw,
        pts: w.pts,
        cumDist: w.cumDist,
        totalLen: w.totalLen,
        pathDist: startDist,
        dir,
        walkSpeed: 1.3 + this.rng() * 0.55,
      });
    }

    // 2. Spawn 18 hangout students at UTown Town Green, CLB, COM3, The Deck, Frontier & Bus Stops
    const hangoutSpots: { x: number; z: number; spread: number }[] = [
      // UTown Town Green (4)
      { x: -367, z: -879, spread: 22 },
      { x: -355, z: -865, spread: 18 },
      { x: -380, z: -892, spread: 18 },
      { x: -340, z: -845, spread: 14 },
      // CLB / Central Library Forum (3)
      { x: -345, z: 0, spread: 16 },
      { x: -360, z: 14, spread: 14 },
      { x: -328, z: -12, spread: 14 },
      // COM3 / Computing (3)
      { x: -205, z: 240, spread: 16 },
      { x: -230, z: 228, spread: 16 },
      { x: -185, z: 230, spread: 14 },
      // The Deck (2)
      { x: -434, z: 209, spread: 14 },
      { x: -446, z: 218, spread: 12 },
      // Frontier (2)
      { x: 447, z: 20, spread: 14 },
      { x: 435, z: 10, spread: 14 },
    ];

    // Add 4 students hanging out near major bus stops (UTown, CLB, YIH, COM3)
    const priorityStops = ['utown', 'clb', 'yih', 'com3'];
    for (const stopId of priorityStops) {
      const stop = this.world.busStops.find((s) => s.id === stopId);
      if (stop) {
        hangoutSpots.push({ x: stop.x, z: stop.z, spread: 5.5 });
      }
    }

    for (const spot of hangoutSpots) {
      const ang = this.rng() * Math.PI * 2;
      const rad = this.rng() * spot.spread;
      const pos = this.safeSpot(
        spot.x + Math.cos(ang) * rad,
        spot.z + Math.sin(ang) * rad
      );
      this.addStudentNpc({
        idx: npcCounter++,
        kind: 'hangout',
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw: this.rng() * Math.PI * 2,
        pathDist: 0,
        dir: 1,
        walkSpeed: 1.1 + this.rng() * 0.35,
      });
    }
  }

  private addStudentNpc(cfg: {
    idx: number;
    kind: 'walker' | 'hangout';
    x: number;
    y: number;
    z: number;
    yaw: number;
    pts?: [number, number][];
    cumDist?: number[];
    totalLen?: number;
    pathDist: number;
    dir: 1 | -1;
    walkSpeed: number;
  }): void {
    const appearance = this.randomAppearance(cfg.idx);
    const rig = createCharacterMesh(appearance);
    // Students never change outfit: bake static parts to cut ~130 meshes to ~25
    mergeStaticRig(rig);
    skipHiddenMatrices(rig.root);
    rig.root.position.set(cfg.x, cfg.y, cfg.z);
    rig.root.rotation.y = cfg.yaw;
    this.root.add(rig.root);

    const quoteIndex = (cfg.idx + Math.floor(this.rng() * NUS_QUOTES.length)) % NUS_QUOTES.length;
    const quoteEntry = this.getSpeechTexture(NUS_QUOTES[quoteIndex]);
    const speechMat = new THREE.SpriteMaterial({
      map: quoteEntry.tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const speechSprite = new THREE.Sprite(speechMat);
    speechSprite.position.set(0, 2.38, 0);
    speechSprite.scale.set(2.55, 2.55 / quoteEntry.aspect, 1);
    speechSprite.visible = false;
    rig.root.add(speechSprite);

    this.npcs.push({
      rig,
      faculty: appearance.faculty,
      year: 1 + (cfg.idx % 4),
      kind: cfg.kind,
      pts: cfg.pts,
      cumDist: cfg.cumDist,
      totalLen: cfg.totalLen,
      pathDist: cfg.pathDist,
      dir: cfg.dir,
      walkSpeed: cfg.walkSpeed,
      pauseTimer: this.rng() * 2,
      homeX: cfg.x,
      homeZ: cfg.z,
      targetX: cfg.x,
      targetZ: cfg.z,
      idleTimer: 1.5 + this.rng() * 5,
      x: cfg.x,
      y: cfg.y,
      z: cfg.z,
      yaw: cfg.yaw,
      speed: 0,
      quoteIndex,
      speechSprite,
      speechMat,
      speechTimer: 0,
      speechDuration: 5.5 + this.rng() * 2.5,
      speechCooldown: 1 + this.rng() * 10,
      speaking: false,
    });
  }

  private spawnCampusCats(): void {
    const specs: CatSpec[] = [
      {
        id: 'cat-milo',
        name: 'Milo',
        spot: 'UTown Town Green',
        x: -358,
        z: -862,
        coat: '#9a5b32',
        accent: '#f5e6d3',
        collar: '#EF7C00',
        earInner: '#f9a8d4',
      },
      {
        id: 'cat-kopi',
        name: 'Kopi',
        spot: 'Central Library Forum',
        x: -352,
        z: 10,
        coat: '#26211e',
        accent: '#f8fafc',
        collar: '#38bdf8',
        earInner: '#f472b6',
      },
      {
        id: 'cat-teh',
        name: 'Teh',
        spot: 'The Deck (FASS)',
        x: -430,
        z: 215,
        coat: '#d49a6a',
        accent: '#fff3e0',
        collar: '#dc2626',
        earInner: '#fda4af',
      },
      {
        id: 'cat-oreo',
        name: 'Oreo',
        spot: 'COM3 Courtyard',
        x: -215,
        z: 238,
        coat: '#18181b',
        accent: '#ffffff',
        collar: '#8b5cf6',
        earInner: '#f9a8d4',
      },
      {
        id: 'cat-ginger',
        name: 'Ginger',
        spot: 'Frontier (Science)',
        x: 444,
        z: 15,
        coat: '#ea580c',
        accent: '#fed7aa',
        collar: '#16a34a',
        earInner: '#fda4af',
      },
      {
        id: 'cat-mochi',
        name: 'Mochi',
        spot: 'SDE4 / Engineering',
        x: -642,
        z: -56,
        coat: '#f8fafc',
        accent: '#e2e8f0',
        collar: '#ec4899',
        earInner: '#f9a8d4',
      },
      {
        id: 'cat-boba',
        name: 'Boba',
        spot: 'Yusof Ishak House',
        x: -176,
        z: -232,
        coat: '#64748b',
        accent: '#f1f5f9',
        collar: '#f59e0b',
        earInner: '#fda4af',
      },
      {
        id: 'cat-pandan',
        name: 'Pandan',
        spot: 'PGPR Lawn',
        x: 458,
        z: 560,
        coat: '#e5d4b7',
        accent: '#a89f91',
        collar: '#10b981',
        earInner: '#f9a8d4',
      },
    ];

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const pos = this.safeSpot(spec.x, spec.z, 0.35);
      const built = this.createCatMesh(spec);
      const baseYaw = (i * 1.17) % (Math.PI * 2);

      built.root.position.set(pos.x, pos.y, pos.z);
      built.root.rotation.y = baseYaw;
      this.root.add(built.root);

      const info: InteractableCat = {
        id: spec.id,
        name: spec.name,
        x: pos.x,
        y: pos.y,
        z: pos.z,
      };

      const cat: CampusCat = {
        info,
        root: built.root,
        bodyGroup: built.bodyGroup,
        headGroup: built.headGroup,
        tailGroup: built.tailGroup,
        labelSprite: built.labelSprite,
        labelMat: built.labelMat,
        baseY: pos.y,
        baseYaw,
        phase: i * 1.37,
        hopTimer: 0,
        hopDuration: 0.65,
        petCount: 0,
      };

      this.cats.push(cat);
      this.catById.set(spec.id, cat);
    }
  }

  private createCatMesh(spec: CatSpec): {
    root: THREE.Group;
    bodyGroup: THREE.Group;
    headGroup: THREE.Group;
    tailGroup: THREE.Group;
    labelSprite: THREE.Sprite;
    labelMat: THREE.SpriteMaterial;
  } {
    const root = new THREE.Group();
    root.name = `Cat_${spec.name}`;

    const coatMat = new THREE.MeshStandardMaterial({
      color: spec.coat,
      roughness: 0.85,
      metalness: 0.02,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.accent,
      roughness: 0.85,
      metalness: 0.02,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: spec.collar,
      roughness: 0.45,
      metalness: 0.15,
    });
    const bellMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.25,
      metalness: 0.85,
    });
    const earInnerMat = new THREE.MeshStandardMaterial({
      color: spec.earInner,
      roughness: 0.7,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.15,
      metalness: 0.2,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      roughness: 0.5,
    });

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Chubby seated/loafing cat body
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.46), coatMat);
    torso.position.set(0, 0.2, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Cute cream/white chest bib
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.12), accentMat);
    chest.position.set(0, 0.21, 0.21);
    bodyGroup.add(chest);

    // 4 cute little paws
    const pawGeo = new THREE.BoxGeometry(0.09, 0.11, 0.12);
    const pawCoords: [number, number][] = [
      [-0.1, 0.19],
      [0.1, 0.19],
      [-0.11, -0.15],
      [0.11, -0.15],
    ];
    for (const [px, pz] of pawCoords) {
      const paw = new THREE.Mesh(pawGeo, accentMat);
      paw.position.set(px, 0.055, pz);
      paw.castShadow = true;
      bodyGroup.add(paw);
    }

    // Collar + golden bell
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.022, 6, 14),
      collarMat
    );
    collar.position.set(0, 0.34, 0.15);
    collar.rotation.x = Math.PI / 2 - 0.25;
    bodyGroup.add(collar);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), bellMat);
    bell.position.set(0, 0.3, 0.26);
    bodyGroup.add(bell);

    // Articulated head group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.41, 0.19);
    bodyGroup.add(headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.23, 0.24), coatMat);
    head.castShadow = true;
    headGroup.add(head);

    // Snout/muzzle
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.07), accentMat);
    muzzle.position.set(0, -0.04, 0.13);
    headGroup.add(muzzle);

    // Tiny pink nose
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.025), noseMat);
    nose.position.set(0, -0.015, 0.17);
    headGroup.add(nose);

    // Expressive eyes
    const eyeGeo = new THREE.BoxGeometry(0.042, 0.046, 0.02);
    for (const ex of [-0.068, 0.068]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 0.025, 0.125);
      headGroup.add(eye);
    }

    // Pointy cat ears + pink inner triangles
    const earGeo = new THREE.ConeGeometry(0.06, 0.12, 4);
    const innerGeo = new THREE.ConeGeometry(0.034, 0.075, 4);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, coatMat);
      ear.position.set(sx * 0.085, 0.155, 0);
      ear.rotation.z = -sx * 0.16;
      ear.rotation.y = Math.PI / 4;
      headGroup.add(ear);

      const inner = new THREE.Mesh(innerGeo, earInnerMat);
      inner.position.set(sx * 0.085, 0.145, 0.022);
      inner.rotation.z = -sx * 0.16;
      inner.rotation.y = Math.PI / 4;
      headGroup.add(inner);
    }

    // Articulated curved tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.2, -0.22);
    bodyGroup.add(tailGroup);

    const tailBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.034, 0.24, 6),
      coatMat
    );
    tailBase.position.set(0, 0.08, -0.08);
    tailBase.rotation.x = -0.75;
    tailGroup.add(tailBase);

    const tailTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.2, 6),
      accentMat
    );
    tailTip.position.set(0, 0.22, -0.14);
    tailTip.rotation.x = -0.15;
    tailGroup.add(tailTip);

    // Floating name badge when player is close
    const labelTex = this.createCatLabelTexture(spec.name);
    const labelMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, 0.92, 0);
    labelSprite.scale.set(1.15, 0.32, 1);
    labelSprite.visible = false;
    root.add(labelSprite);

    return { root, bodyGroup, headGroup, tailGroup, labelSprite, labelMat };
  }

  private spawnWildBoars(): void {
    // 2 along PGPR jungle edges, 2 along Engineering/SDE jungle edges
    const boarHomes: [number, number][] = [
      [412, 668], // PGPR south-west jungle edge
      [538, 496], // PGPR east forest edge
      [-658, 62], // SDE / Kent Ridge forest edge
      [-706, -382], // Engineering / EA forest edge
    ];

    for (let i = 0; i < boarHomes.length; i++) {
      const [hx, hz] = boarHomes[i];
      const pos = this.safeSpot(hx, hz, 0.65);
      const built = this.createBoarMesh();
      built.root.name = `WildBoar_${i + 1}`;
      built.root.position.set(pos.x, pos.y, pos.z);
      this.root.add(built.root);

      const ang = this.rng() * Math.PI * 2;
      this.boars.push({
        root: built.root,
        headGroup: built.headGroup,
        tailMesh: built.tailMesh,
        legs: built.legs,
        alertSprite: built.alertSprite,
        homeX: pos.x,
        homeZ: pos.z,
        targetX: pos.x + Math.cos(ang) * 10,
        targetZ: pos.z + Math.sin(ang) * 10,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw: ang,
        speed: 0,
        state: 'wander',
        stateTimer: 3 + this.rng() * 4,
        legPhase: this.rng() * Math.PI * 2,
        startleHop: 0,
        alertTimer: 0,
      });
    }
  }

  private createBoarMesh(): {
    root: THREE.Group;
    headGroup: THREE.Group;
    tailMesh: THREE.Object3D;
    legs: THREE.Object3D[];
    alertSprite: THREE.Sprite;
  } {
    const root = new THREE.Group();

    const furMat = new THREE.MeshStandardMaterial({
      color: '#4a3525',
      roughness: 0.92,
      metalness: 0.02,
    });
    const darkFurMat = new THREE.MeshStandardMaterial({
      color: '#2c1e14',
      roughness: 0.95,
    });
    const snoutMat = new THREE.MeshStandardMaterial({
      color: '#8c5a4a',
      roughness: 0.78,
    });
    const tuskMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.35,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.2,
    });

    // Barrel-chested wild boar torso
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.56, 1.12), furMat);
    body.position.set(0, 0.54, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    // Bristly dorsal mane crest along spine
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.92), darkFurMat);
    mane.position.set(0, 0.85, 0.06);
    root.add(mane);

    // Articulated head with long snout & curved white tusks
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.58, 0.58);
    root.add(headGroup);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.44), furMat);
    skull.position.set(0, 0, 0.12);
    skull.castShadow = true;
    headGroup.add(skull);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.3), darkFurMat);
    snout.position.set(0, -0.06, 0.38);
    headGroup.add(snout);

    const noseDisc = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.06), snoutMat);
    noseDisc.position.set(0, -0.05, 0.53);
    headGroup.add(noseDisc);

    // Curved upturned white tusks
    const tuskGeo = new THREE.ConeGeometry(0.036, 0.2, 6);
    for (const sx of [-1, 1]) {
      const tusk = new THREE.Mesh(tuskGeo, tuskMat);
      tusk.position.set(sx * 0.16, -0.05, 0.4);
      tusk.rotation.z = -sx * 0.55;
      tusk.rotation.x = 0.28;
      headGroup.add(tusk);

      // Pointy ears
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.12), darkFurMat);
      ear.position.set(sx * 0.19, 0.24, 0.06);
      ear.rotation.z = -sx * 0.25;
      headGroup.add(ear);

      // Small dark eyes
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.05), eyeMat);
      eye.position.set(sx * 0.23, 0.06, 0.22);
      headGroup.add(eye);
    }

    // 4 trotting legs
    const legGeo = new THREE.BoxGeometry(0.14, 0.34, 0.15);
    const hoofGeo = new THREE.BoxGeometry(0.15, 0.08, 0.17);
    const legPositions: [number, number][] = [
      [-0.21, 0.36],
      [0.21, 0.36],
      [-0.21, -0.36],
      [0.21, -0.36],
    ];
    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of legPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.34, lz);
      const legMesh = new THREE.Mesh(legGeo, darkFurMat);
      legMesh.position.set(0, -0.15, 0);
      legMesh.castShadow = true;
      pivot.add(legMesh);
      const hoof = new THREE.Mesh(hoofGeo, eyeMat);
      hoof.position.set(0, -0.31, 0.01);
      pivot.add(hoof);
      root.add(pivot);
      legs.push(pivot);
    }

    // Little twitching tail
    const tailMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 0.26, 6),
      darkFurMat
    );
    tailMesh.position.set(0, 0.62, -0.62);
    tailMesh.rotation.x = 0.7;
    root.add(tailMesh);

    // Startled "!" icon sprite
    const alertSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.alertTex,
        transparent: true,
        depthWrite: false,
      })
    );
    alertSprite.position.set(0, 1.38, 0.35);
    alertSprite.scale.set(0.58, 0.58, 1);
    alertSprite.visible = false;
    root.add(alertSprite);

    return { root, headGroup, tailMesh, legs, alertSprite };
  }

  private spawnHeartBurst(x: number, y: number, z: number): void {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.heartTex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spread = 0.16 + Math.random() * 0.22;
      sprite.position.set(
        x + Math.cos(angle) * 0.18,
        y + 0.62 + Math.random() * 0.18,
        z + Math.sin(angle) * 0.18
      );
      const baseScale = 0.28 + Math.random() * 0.18;
      sprite.scale.set(baseScale, baseScale, 1);
      this.root.add(sprite);

      this.hearts.push({
        sprite,
        mat,
        vx: Math.cos(angle) * spread,
        vy: 0.95 + Math.random() * 0.55,
        vz: Math.sin(angle) * spread,
        age: 0,
        life: 1.15 + Math.random() * 0.45,
        baseScale,
      });
    }
  }

  public getNearestPettableCat(
    x: number,
    y: number,
    z: number,
    maxDist = 4.5
  ): InteractableCat | null {
    const maxDistSq = maxDist * maxDist;
    let best: CampusCat | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.cats.length; i++) {
      const cat = this.cats[i];
      const dx = cat.info.x - x;
      const dy = cat.info.y - y;
      const dz = cat.info.z - z;
      const dSq = dx * dx + dz * dz + dy * dy * 0.6;
      if (dSq <= maxDistSq && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = cat;
      }
    }

    return best ? { ...best.info } : null;
  }

  /** Nearest visible student within maxDist (xz metres), for talk interactions. */
  public getNearestStudent(x: number, y: number, z: number, maxDist = 2.6): TalkableStudent | null {
    let best = -1;
    let bestSq = maxDist * maxDist;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.rig.root.visible || Math.abs(n.y - y) > 2.5) continue;
      const dx = n.x - x;
      const dz = n.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestSq) {
        bestSq = dSq;
        best = i;
      }
    }
    if (best < 0) return null;
    const n = this.npcs[best];
    return { index: best, x: n.x, y: n.y, z: n.z, faculty: n.faculty, year: n.year };
  }

  /** Stop a student for a chat: they pause and turn to face (faceX, faceZ). */
  public holdStudent(index: number, seconds: number, faceX: number, faceZ: number): void {
    const n = this.npcs[index];
    if (!n) return;
    if (n.kind === 'walker') {
      n.pauseTimer = Math.max(n.pauseTimer, seconds);
    } else {
      n.targetX = n.x;
      n.targetZ = n.z;
      n.idleTimer = Math.max(n.idleTimer, seconds);
    }
    n.speed = 0;
    n.yaw = Math.atan2(faceX - n.x, faceZ - n.z);
    n.speaking = false;
    n.speechSprite.visible = false;
    n.speechCooldown = Math.max(n.speechCooldown, seconds);
  }

  public releaseStudent(index: number): void {
    const n = this.npcs[index];
    if (!n) return;
    n.pauseTimer = Math.min(n.pauseTimer, 0.6);
    n.idleTimer = Math.min(n.idleTimer, 1.5);
  }

  public petCat(catId: string): InteractableCat | null {
    const cat = this.catById.get(catId);
    if (!cat) return null;

    cat.petCount += 1;
    cat.hopTimer = cat.hopDuration;
    this.spawnHeartBurst(cat.info.x, cat.baseY, cat.info.z);
    return { ...cat.info };
  }

  private updateStudents(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    isRaining: boolean
  ): void {
    let activeBubbles = 0;
    for (let i = 0; i < this.npcs.length; i++) {
      if (this.npcs[i].speaking) activeBubbles++;
    }

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const dxp = npc.x - playerPos.x;
      const dzp = npc.z - playerPos.z;
      const distSq = dxp * dxp + dzp * dzp;

      // Distance-cull beyond 180m
      if (distSq > NPC_CULL_DIST_SQ) {
        if (npc.rig.root.visible) {
          npc.rig.root.visible = false;
          npc.speechSprite.visible = false;
          npc.speaking = false;
        }
        continue;
      }
      npc.rig.root.visible = true;

      if (npc.kind === 'walker' && npc.pts && npc.cumDist && npc.totalLen) {
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          npc.speed = 0;
        } else {
          const step = npc.walkSpeed * dt;
          npc.pathDist += step * npc.dir;
          if (npc.pathDist >= npc.totalLen) {
            npc.pathDist = npc.totalLen;
            npc.dir = -1;
            npc.pauseTimer = 0.8 + this.rng() * 1.6;
          } else if (npc.pathDist <= 0) {
            npc.pathDist = 0;
            npc.dir = 1;
            npc.pauseTimer = 0.8 + this.rng() * 1.6;
          }
          const sample = this.samplePath(npc.pts, npc.cumDist, npc.pathDist);
          npc.x = sample.x;
          npc.z = sample.z;
          npc.y = this.terrain.getGroundHeight(npc.x, npc.z);
          const targetYaw = Math.atan2(sample.dx * npc.dir, sample.dz * npc.dir);
          npc.yaw = lerpAngle(npc.yaw, targetYaw, 1 - Math.exp(-dt * 8));
          npc.speed = npc.walkSpeed;
        }
      } else {
        // Hangout student: idles, chats, occasionally strolls a few steps around anchor
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const step = Math.min(dist, npc.walkSpeed * dt);
          const nx = npc.x + (dx / dist) * step;
          const nz = npc.z + (dz / dist) * step;
          const res = this.terrain.resolveHorizontal(nx, npc.y, nz, 0.36, 1.65);
          npc.x = res.x;
          npc.z = res.z;
          npc.y = this.terrain.getGroundHeight(npc.x, npc.z);
          npc.yaw = lerpAngle(npc.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
          npc.speed = npc.walkSpeed;
          if (res.hitWall) {
            npc.targetX = npc.x;
            npc.targetZ = npc.z;
            npc.idleTimer = 3 + this.rng() * 4;
          }
        } else {
          npc.speed = 0;
          npc.idleTimer -= dt;
          if (npc.idleTimer <= 0) {
            if (this.rng() < 0.55) {
              // Stroll to a nearby spot within 5m of hangout anchor
              const ang = this.rng() * Math.PI * 2;
              const rad = 1.5 + this.rng() * 4.5;
              npc.targetX = npc.homeX + Math.cos(ang) * rad;
              npc.targetZ = npc.homeZ + Math.sin(ang) * rad;
            } else {
              // Turn gently as if chatting with a friend
              npc.yaw = lerpAngle(npc.yaw, npc.yaw + (this.rng() - 0.5) * 1.8, 0.6);
            }
            npc.idleTimer = 3.5 + this.rng() * 6;
          }
        }
      }

      npc.rig.root.position.set(npc.x, npc.y, npc.z);
      npc.rig.root.rotation.y = npc.yaw;
      npc.rig.update(dt, {
        speed: npc.speed,
        mode: 'walk',
        grounded: true,
        raining: isRaining,
      });

      // Witty floating NUS speech bubbles within 32m
      if (distSq <= SPEECH_DIST_SQ) {
        if (npc.speaking) {
          npc.speechTimer += dt;
          if (npc.speechTimer >= npc.speechDuration) {
            npc.speaking = false;
            npc.speechSprite.visible = false;
            npc.speechCooldown = 5 + this.rng() * 9;
            activeBubbles = Math.max(0, activeBubbles - 1);
          } else {
            npc.speechSprite.visible = true;
            const fadeIn = Math.min(1, npc.speechTimer / 0.25);
            const fadeOut = Math.min(1, (npc.speechDuration - npc.speechTimer) / 0.4);
            const alpha = Math.min(fadeIn, fadeOut);
            npc.speechMat.opacity = alpha;
            const bob = Math.sin(this.elapsed * 2.4 + i) * 0.04;
            npc.speechSprite.position.y = (isRaining ? 2.68 : 2.38) + bob;
          }
        } else {
          npc.speechCooldown -= dt;
          if (npc.speechCooldown <= 0 && activeBubbles < 5) {
            npc.quoteIndex = (npc.quoteIndex + 1 + Math.floor(this.rng() * 3)) % NUS_QUOTES.length;
            const entry = this.getSpeechTexture(NUS_QUOTES[npc.quoteIndex]);
            npc.speechMat.map = entry.tex;
            npc.speechMat.needsUpdate = true;
            npc.speechSprite.scale.set(2.55, 2.55 / entry.aspect, 1);
            npc.speaking = true;
            npc.speechTimer = 0;
            npc.speechDuration = 5.2 + this.rng() * 2.6;
            npc.speechSprite.visible = true;
            activeBubbles++;
          }
        }
      } else if (npc.speaking || npc.speechSprite.visible) {
        npc.speaking = false;
        npc.speechSprite.visible = false;
        activeBubbles = Math.max(0, activeBubbles - 1);
      }
    }
  }

  private updateCats(
    dt: number,
    playerPos: { x: number; y: number; z: number }
  ): void {
    for (let i = 0; i < this.cats.length; i++) {
      const cat = this.cats[i];
      const dx = playerPos.x - cat.info.x;
      const dz = playerPos.z - cat.info.z;
      const distSq = dx * dx + dz * dz;

      if (distSq > CAT_CULL_DIST_SQ) {
        cat.root.visible = false;
        continue;
      }
      cat.root.visible = true;

      const t = this.elapsed + cat.phase;

      // Gentle breathing & tail sway
      const breath = 1 + Math.sin(t * 2.5) * 0.032;
      cat.bodyGroup.scale.set(1, breath, 1);
      cat.tailGroup.rotation.z = Math.sin(t * 2.2) * 0.38;
      cat.tailGroup.rotation.y = Math.cos(t * 1.5) * 0.18;

      // Turn head gently toward player when close
      if (distSq < 11 * 11) {
        const desiredWorldYaw = Math.atan2(dx, dz);
        const relYaw = THREE.MathUtils.clamp(
          wrapAngle(desiredWorldYaw - cat.root.rotation.y),
          -0.95,
          0.95
        );
        cat.headGroup.rotation.y = THREE.MathUtils.lerp(
          cat.headGroup.rotation.y,
          relYaw,
          1 - Math.exp(-dt * 6)
        );
        cat.headGroup.rotation.x = THREE.MathUtils.lerp(
          cat.headGroup.rotation.x,
          -0.16,
          1 - Math.exp(-dt * 6)
        );
      } else {
        cat.headGroup.rotation.y = THREE.MathUtils.lerp(
          cat.headGroup.rotation.y,
          Math.sin(t * 0.7) * 0.22,
          1 - Math.exp(-dt * 3)
        );
        cat.headGroup.rotation.x = THREE.MathUtils.lerp(
          cat.headGroup.rotation.x,
          0,
          1 - Math.exp(-dt * 3)
        );
      }

      // Happy hop when petted!
      if (cat.hopTimer > 0) {
        cat.hopTimer = Math.max(0, cat.hopTimer - dt);
        const u = 1 - cat.hopTimer / cat.hopDuration;
        const hopY = Math.sin(u * Math.PI) * 0.52;
        cat.root.position.y = cat.baseY + hopY;
        cat.root.rotation.y = cat.baseYaw + Math.sin(u * Math.PI * 2) * 0.35;
        cat.tailGroup.rotation.z = Math.sin(u * Math.PI * 8) * 0.65;
      } else {
        cat.root.position.y = cat.baseY;
        cat.root.rotation.y = lerpAngle(cat.root.rotation.y, cat.baseYaw, 1 - Math.exp(-dt * 5));
      }

      // Show subtle cat name tag when player is within 14m
      const showLabel = distSq < 14 * 14;
      cat.labelSprite.visible = showLabel;
      if (showLabel) {
        const dist = Math.sqrt(distSq);
        cat.labelMat.opacity = THREE.MathUtils.clamp((14 - dist) / 4, 0, 0.95);
        cat.labelSprite.position.y = 0.92 + Math.sin(t * 2.6) * 0.035;
      }
    }
  }

  private updateHearts(dt: number): void {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += dt;
      if (h.age >= h.life) {
        this.root.remove(h.sprite);
        h.mat.dispose();
        this.hearts.splice(i, 1);
        continue;
      }
      const p = h.age / h.life;
      h.sprite.position.x += h.vx * dt;
      h.sprite.position.y += h.vy * dt;
      h.sprite.position.z += h.vz * dt;
      h.vy *= Math.exp(-dt * 0.7);
      const scale = h.baseScale * (0.75 + Math.sin(Math.min(1, p * 2.5) * Math.PI * 0.5) * 0.5);
      h.sprite.scale.set(scale, scale, 1);
      h.mat.opacity = p < 0.65 ? 1 : (1 - p) / 0.35;
    }
  }

  private updateBoars(
    dt: number,
    playerPos: { x: number; y: number; z: number }
  ): void {
    for (let i = 0; i < this.boars.length; i++) {
      const b = this.boars[i];
      const dxp = b.x - playerPos.x;
      const dzp = b.z - playerPos.z;
      const playerDistSq = dxp * dxp + dzp * dzp;

      if (playerDistSq > BOAR_CULL_DIST_SQ) {
        b.root.visible = false;
        continue;
      }
      b.root.visible = true;

      // Startle if player approaches within 16m!
      if (playerDistSq < 16 * 16 && b.state !== 'flee') {
        b.state = 'flee';
        b.stateTimer = 3.2 + this.rng() * 1.5;
        b.startleHop = 0.32;
        b.alertTimer = 1.1;

        // Run away from player, slightly biased toward jungle home if far away
        const dist = Math.sqrt(playerDistSq) || 1;
        let awayX = dxp / dist;
        let awayZ = dzp / dist;
        const homeDx = b.homeX - b.x;
        const homeDz = b.homeZ - b.z;
        const homeDist = Math.hypot(homeDx, homeDz);
        if (homeDist > 28) {
          awayX = awayX * 0.55 + (homeDx / homeDist) * 0.45;
          awayZ = awayZ * 0.55 + (homeDz / homeDist) * 0.45;
          const norm = Math.hypot(awayX, awayZ) || 1;
          awayX /= norm;
          awayZ /= norm;
        }
        b.targetX = b.x + awayX * 26;
        b.targetZ = b.z + awayZ * 26;
      }

      b.stateTimer -= dt;

      let moveSpeed = 0;
      if (b.state === 'flee') {
        moveSpeed = 6.2;
        if (b.stateTimer <= 0 && playerDistSq > 24 * 24) {
          b.state = 'wander';
          b.stateTimer = 3 + this.rng() * 3;
          const ang = this.rng() * Math.PI * 2;
          b.targetX = b.homeX + Math.cos(ang) * (8 + this.rng() * 14);
          b.targetZ = b.homeZ + Math.sin(ang) * (8 + this.rng() * 14);
        } else if (playerDistSq < 13 * 13) {
          // Keep veering away if player chases
          const dist = Math.sqrt(playerDistSq) || 1;
          b.targetX = b.x + (dxp / dist) * 20;
          b.targetZ = b.z + (dzp / dist) * 20;
          b.stateTimer = Math.max(b.stateTimer, 1.8);
        }
      } else if (b.state === 'graze') {
        moveSpeed = 0;
        if (b.stateTimer <= 0) {
          b.state = 'wander';
          b.stateTimer = 4 + this.rng() * 5;
          const ang = this.rng() * Math.PI * 2;
          const rad = 6 + this.rng() * 16;
          b.targetX = b.homeX + Math.cos(ang) * rad;
          b.targetZ = b.homeZ + Math.sin(ang) * rad;
        }
      } else {
        // wander
        moveSpeed = 1.6;
        const dTarget = Math.hypot(b.targetX - b.x, b.targetZ - b.z);
        if (dTarget < 1.2 || b.stateTimer <= 0) {
          b.state = 'graze';
          b.stateTimer = 2.6 + this.rng() * 3.8;
          moveSpeed = 0;
        }
      }

      if (moveSpeed > 0.05) {
        const tx = b.targetX - b.x;
        const tz = b.targetZ - b.z;
        const dist = Math.hypot(tx, tz);
        if (dist > 0.25) {
          const step = Math.min(dist, moveSpeed * dt);
          const nx = b.x + (tx / dist) * step;
          const nz = b.z + (tz / dist) * step;
          const res = this.terrain.resolveHorizontal(nx, b.y, nz, 0.58, 0.9);
          b.x = res.x;
          b.z = res.z;
          b.y = this.terrain.getGroundHeight(b.x, b.z);
          b.yaw = lerpAngle(b.yaw, Math.atan2(tx, tz), 1 - Math.exp(-dt * (b.state === 'flee' ? 11 : 5)));
          b.speed = moveSpeed;

          if (res.hitWall) {
            // Deflect off wall along tangent / toward home
            const ang = this.rng() * Math.PI * 2;
            b.targetX = b.homeX + Math.cos(ang) * 12;
            b.targetZ = b.homeZ + Math.sin(ang) * 12;
          }
        } else {
          b.speed = 0;
        }
      } else {
        b.speed = 0;
      }

      // Startle hop offset
      let hopY = 0;
      if (b.startleHop > 0) {
        b.startleHop = Math.max(0, b.startleHop - dt);
        hopY = Math.sin((b.startleHop / 0.32) * Math.PI) * 0.42;
      }

      // Leg trotting cycle
      if (b.speed > 0.1) {
        b.legPhase += dt * (b.state === 'flee' ? 18 : 7.5);
        const swing = b.state === 'flee' ? 0.65 : 0.35;
        b.legs[0].rotation.x = Math.sin(b.legPhase) * swing;
        b.legs[3].rotation.x = Math.sin(b.legPhase) * swing;
        b.legs[1].rotation.x = -Math.sin(b.legPhase) * swing;
        b.legs[2].rotation.x = -Math.sin(b.legPhase) * swing;
      } else {
        for (let l = 0; l < b.legs.length; l++) {
          b.legs[l].rotation.x = THREE.MathUtils.lerp(
            b.legs[l].rotation.x,
            0,
            1 - Math.exp(-dt * 8)
          );
        }
      }

      // Head grazing pitch vs alert upright
      const targetHeadPitch =
        b.state === 'graze'
          ? 0.46 + Math.sin(this.elapsed * 5 + i) * 0.08
          : b.state === 'flee'
            ? -0.08
            : 0.05;
      b.headGroup.rotation.x = THREE.MathUtils.lerp(
        b.headGroup.rotation.x,
        targetHeadPitch,
        1 - Math.exp(-dt * 7)
      );

      // Tail twitch
      b.tailMesh.rotation.z =
        Math.sin(this.elapsed * (b.state === 'flee' ? 18 : 4.5) + i) * 0.32;

      // Startle "!" badge
      if (b.alertTimer > 0) {
        b.alertTimer = Math.max(0, b.alertTimer - dt);
        b.alertSprite.visible = true;
      } else {
        b.alertSprite.visible = false;
      }

      b.root.position.set(b.x, b.y + hopY, b.z);
      b.root.rotation.y = b.yaw;
    }
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    isRaining: boolean
  ): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    this.updateStudents(clampedDt, playerPos, isRaining);
    this.updateCats(clampedDt, playerPos);
    this.updateHearts(clampedDt);
    this.updateBoars(clampedDt, playerPos);
  }

  public dispose(): void {
    for (const npc of this.npcs) {
      npc.rig.dispose();
    }
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
    this.quoteTextures.clear();
    this.scene.remove(this.root);
  }
}
