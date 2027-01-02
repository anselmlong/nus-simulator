import './climbing.css';
import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

/** Hold types & physics constants aligned with anselmlong/topout. */
export type TopoutHoldType = 'jug' | 'edge' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'foot';
export type TopoutHoldSize = 's' | 'm' | 'l';
export type LimbId = 'lh' | 'rh' | 'lf' | 'rf';

export interface SprayHold {
  id: string;
  type: TopoutHoldType;
  size: TopoutHoldSize;
  /** Wall-plane horizontal cm (0..400). */
  u: number;
  /** Wall-plane height cm along the overhanging panel (0..420). */
  v: number;
  /** Rotation in radians (0 = incut faces up). */
  rot: number;
  color: string;
  role?: 'start' | 'finish';
}

export interface BoulderProblem {
  id: string;
  name: string;
  grade: number;
  reward: number;
  description: string;
  holds: readonly SprayHold[];
}

export interface ClimbingDeps {
  scene: THREE.Scene;
  walk: Walk;
  phone: boolean;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  canOpen: () => boolean;
  onOpenChange: (open: boolean) => void;
  onSend: (problemName: string, grade: number, reward: number, isCustom: boolean) => void;
  onChalkSfx: () => void;
  onGrabSfx: (dyno: boolean) => void;
  onFallSfx: () => void;
  onSendSfx: () => void;
  onToast: (msg: string, ms?: number) => void;
  wake: () => void;
}

const STORAGE_KEY = 'nus-usc-spraywall-v1';
const WALL_W_CM = 400;
const WALL_H_CM = 420;
const OVERHANG_DEG = 20;
const STATIC_REACH_CM = 152;
const DYNO_REACH_CM = 208;
const FOOT_TO_HAND_MAX_CM = 205;

/** USC Level 3 South Bouldering Gallery (y = 22.1 m), right beside the USC Gym windows and directly across Lower Kent Ridge Road from YIH. */
export const USC_WALL_POS = { x: -96.79, z: -314.37, yaw: 0.0899 };
const USC_LEVEL3_Y = 22.1;
const INTERACT_RADIUS = 9.5;

const HOLD_PALETTE = ['#ec4899', '#facc15', '#65a30d', '#2563eb', '#f97316', '#e11d48', '#a855f7', '#14b8a6', '#f8fafc', '#1f2937'] as const;

const HOLD_QUALITY: Record<TopoutHoldType, number> = {
  jug: 1.0,
  edge: 0.72,
  pinch: 0.64,
  pocket: 0.58,
  sloper: 0.52,
  crimp: 0.48,
  foot: 0.22,
};

const HOLD_LABELS: Record<TopoutHoldType, string> = {
  jug: 'Jug',
  edge: 'Edge',
  crimp: 'Crimp',
  sloper: 'Sloper',
  pinch: 'Pinch',
  pocket: 'Pocket',
  foot: 'Foot',
};

const SIZE_BONUS: Record<TopoutHoldSize, number> = { s: -0.1, m: 0, l: 0.1 };

function h(id: string, type: TopoutHoldType, size: TopoutHoldSize, u: number, v: number, color: string, role?: 'start' | 'finish', rot = 0): SprayHold {
  return { id, type, size, u, v, rot, color, role };
}

const PROBLEMS: readonly BoulderProblem[] = [
  {
    id: 'warmup-jugs',
    name: 'Warm-Up Jug Ladder',
    grade: 0,
    reward: 50,
    description: 'Big friendly jugs straight up the 20° NUSCC board. Great for shaking out the arms.',
    holds: [
      h('w-f1', 'foot', 'l', 155, 42, '#22c55e'),
      h('w-f2', 'foot', 'l', 245, 48, '#22c55e'),
      h('w-s1', 'jug', 'l', 165, 118, '#22c55e', 'start'),
      h('w-s2', 'jug', 'l', 235, 122, '#22c55e', 'start'),
      h('w-1', 'jug', 'l', 150, 195, '#22c55e'),
      h('w-2', 'jug', 'l', 240, 232, '#22c55e'),
      h('w-3', 'jug', 'l', 165, 290, '#22c55e'),
      h('w-4', 'edge', 'l', 235, 326, '#22c55e'),
      h('w-fin', 'jug', 'l', 200, 386, '#22c55e', 'finish'),
    ],
  },
  {
    id: 'sports-drive-traverse',
    name: 'Sports Drive Traverse',
    grade: 2,
    reward: 80,
    description: 'Left-to-right sweep across edges and pinches before rocking onto the finish jug.',
    holds: [
      h('t-f1', 'foot', 'm', 92, 44, '#3b82f6'),
      h('t-f2', 'foot', 'm', 164, 52, '#3b82f6'),
      h('t-f3', 'foot', 'm', 258, 96, '#3b82f6'),
      h('t-s1', 'jug', 'm', 105, 120, '#3b82f6', 'start'),
      h('t-s2', 'edge', 'l', 158, 134, '#3b82f6', 'start'),
      h('t-1', 'pinch', 'm', 216, 184, '#3b82f6', undefined, 0.25),
      h('t-2', 'edge', 'm', 292, 224, '#3b82f6', undefined, -0.2),
      h('t-3', 'sloper', 'l', 248, 286, '#3b82f6'),
      h('t-4', 'edge', 'm', 186, 332, '#3b82f6'),
      h('t-fin', 'jug', 'l', 230, 388, '#3b82f6', 'finish'),
    ],
  },
  {
    id: 'nuscc-classic',
    name: 'NUSCC Spray Classic',
    grade: 4,
    reward: 120,
    description: 'The weekly USC club benchmark: technical crimps, high foot bump, and a bold sloper match.',
    holds: [
      h('c-f1', 'foot', 's', 136, 42, '#f59e0b'),
      h('c-f2', 'foot', 'm', 232, 62, '#f59e0b'),
      h('c-f3', 'foot', 's', 152, 136, '#f59e0b'),
      h('c-s1', 'edge', 'm', 148, 124, '#f59e0b', 'start'),
      h('c-s2', 'pinch', 'm', 216, 138, '#f59e0b', 'start'),
      h('c-1', 'crimp', 'm', 132, 206, '#f59e0b', undefined, 0.15),
      h('c-2', 'pocket', 'm', 236, 248, '#f59e0b'),
      h('c-3', 'sloper', 'l', 162, 314, '#f59e0b', undefined, -0.25),
      h('c-fin', 'jug', 'm', 218, 388, '#f59e0b', 'finish'),
    ],
  },
  {
    id: 'crimp-rail',
    name: 'Kent Ridge Crimp Rail',
    grade: 6,
    reward: 160,
    description: 'Small resin crimps and two-finger pockets on the steep 20° overhang. Chalk up before the crux.',
    holds: [
      h('r-f1', 'foot', 's', 112, 46, '#e5484d'),
      h('r-f2', 'foot', 's', 220, 56, '#e5484d'),
      h('r-f3', 'foot', 's', 284, 140, '#e5484d'),
      h('r-s1', 'crimp', 'm', 134, 122, '#e5484d', 'start'),
      h('r-s2', 'crimp', 'm', 202, 130, '#e5484d', 'start'),
      h('r-1', 'pocket', 's', 274, 212, '#e5484d'),
      h('r-2', 'crimp', 's', 186, 272, '#e5484d'),
      h('r-3', 'pinch', 's', 260, 330, '#e5484d', undefined, 0.3),
      h('r-fin', 'edge', 'm', 194, 390, '#e5484d', 'finish'),
    ],
  },
  {
    id: 'kent-ridge-dyno',
    name: 'Topout Dyno Project',
    grade: 8,
    reward: 220,
    description: 'Wide compression start into a full-commitment deadpoint dyno for the topout jug.',
    holds: [
      h('d-f1', 'foot', 's', 124, 48, '#a855f7'),
      h('d-f2', 'foot', 's', 262, 54, '#a855f7'),
      h('d-f3', 'foot', 's', 196, 152, '#a855f7'),
      h('d-s1', 'sloper', 'm', 116, 136, '#a855f7', 'start', 0.35),
      h('d-s2', 'pinch', 's', 266, 148, '#a855f7', 'start', -0.35),
      h('d-1', 'crimp', 's', 192, 232, '#a855f7'),
      h('d-fin', 'jug', 'm', 204, 392, '#a855f7', 'finish'),
    ],
  },
];

interface StoredClimbStats {
  sentIds: string[];
  bestGrade: number;
  customCount: number;
}

function loadStats(): StoredClimbStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { sentIds: [], bestGrade: -1, customCount: 0 };
    const p = JSON.parse(raw) as Partial<StoredClimbStats>;
    return {
      sentIds: Array.isArray(p.sentIds) ? p.sentIds.filter((x): x is string => typeof x === 'string') : [],
      bestGrade: typeof p.bestGrade === 'number' ? p.bestGrade : -1,
      customCount: typeof p.customCount === 'number' ? p.customCount : 0,
    };
  } catch {
    return { sentIds: [], bestGrade: -1, customCount: 0 };
  }
}

function saveStats(s: StoredClimbStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** Deterministic pseudo-random generator for dense 3D spray-wall background holds. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distCm(a: { u: number; v: number }, b: { u: number; v: number }): number {
  return Math.hypot(a.u - b.u, a.v - b.v);
}

/** Topout-inspired move difficulty calculator (returns V-grade float 0..10). */
function gradeMove(
  from: SprayHold,
  to: SprayHold,
  otherHand: SprayHold | null,
  avgFootV: number,
  isHand: boolean,
): { grade: number; dyno: boolean; pumpCost: number } {
  const d = distCm(from, to);
  const anchor = otherHand ?? from;
  const span = distCm(anchor, to);
  const dyno = isHand && span > STATIC_REACH_CM;
  const q = Math.max(0.15, Math.min(1, HOLD_QUALITY[to.type] + SIZE_BONUS[to.size] - Math.abs(Math.sin(to.rot)) * 0.14));
  const overhangFactor = 1 + (OVERHANG_DEG / 45) * 0.65;
  const reachFactor = Math.max(0, (span - 65) / 110);
  const footSupport = to.v - avgFootV > FOOT_TO_HAND_MAX_CM ? 1.45 : to.v - avgFootV < 85 ? 0.82 : 1.0;
  const base = ((1 - q) * 5.8 + reachFactor * 2.9 + (dyno ? 2.2 : 0)) * overhangFactor * footSupport;
  const grade = isHand ? Math.max(0, Math.min(10, Math.round(base * 10) / 10)) : Math.max(0, Math.round(base * 0.35 * 10) / 10);
  const pumpCost = isHand
    ? Math.max(6, Math.round((1.18 - q) * 26 + (dyno ? 18 : 0) + (d > 115 ? 8 : 0)))
    : 4;
  return { grade, dyno, pumpCost };
}

/** Greedy 4-limb sequence grader for Topout route-setting mode. */
function solveRoute(holds: readonly SprayHold[]): { solvable: boolean; grade: number; moves: number; summary: string } {
  const starts = holds.filter((x) => x.role === 'start');
  const finish = holds.find((x) => x.role === 'finish');
  if (!starts.length || !finish) return { solvable: false, grade: 0, moves: 0, summary: 'Need Start and Finish holds.' };

  let lh = starts[0];
  let rh = starts[1] ?? starts[0];
  let footV = Math.max(25, Math.min(lh.v, rh.v) - 90);
  const visited = new Set<string>([lh.id, rh.id]);
  let maxGrade = 0;
  let moves = 0;

  for (let step = 0; step < 24; step++) {
    if (lh.id === finish.id && rh.id === finish.id) {
      return {
        solvable: true,
        grade: Math.round(maxGrade),
        moves,
        summary: `Solved in ${moves} moves — graded V${Math.round(maxGrade)}`,
      };
    }
    // Check if either hand can finish directly
    const canFinishL = distCm(rh, finish) <= DYNO_REACH_CM;
    const canFinishR = distCm(lh, finish) <= DYNO_REACH_CM;
    if (lh.id === finish.id && canFinishR) {
      const m = gradeMove(rh, finish, lh, footV, true);
      maxGrade = Math.max(maxGrade, m.grade);
      moves++;
      rh = finish;
      continue;
    }
    if (rh.id === finish.id && canFinishL) {
      const m = gradeMove(lh, finish, rh, footV, true);
      maxGrade = Math.max(maxGrade, m.grade);
      moves++;
      lh = finish;
      continue;
    }

    // Find best reachable higher hold closer to finish
    let best: { hand: 'lh' | 'rh'; target: SprayHold; score: number; grade: number } | null = null;
    for (const cand of holds) {
      if (cand.type === 'foot' || (visited.has(cand.id) && cand.id !== finish.id)) continue;
      for (const hand of ['lh', 'rh'] as const) {
        const cur = hand === 'lh' ? lh : rh;
        const other = hand === 'lh' ? rh : lh;
        if (cur.id === cand.id) continue;
        const d = distCm(other, cand);
        if (d > DYNO_REACH_CM) continue;
        const progress = distCm(cur, finish) - distCm(cand, finish);
        if (progress <= 8 && cand.id !== finish.id) continue;
        const m = gradeMove(cur, cand, other, footV, true);
        const score = progress - m.grade * 10;
        if (!best || score > best.score) {
          best = { hand, target: cand, score, grade: m.grade };
        }
      }
    }
    if (!best) {
      return {
        solvable: false,
        grade: 0,
        moves,
        summary: 'Gap too wide to reach Finish — add an intermediate hold or foot.',
      };
    }
    if (best.hand === 'lh') lh = best.target;
    else rh = best.target;
    visited.add(best.target.id);
    maxGrade = Math.max(maxGrade, best.grade);
    moves++;
    // Step feet up to highest available hold below hands
    const lowerFoot = holds
      .filter((x) => x.v < Math.min(lh.v, rh.v) - 45 && x.v > footV)
      .sort((a, b) => b.v - a.v)[0];
    if (lowerFoot) footV = lowerFoot.v;
  }
  return { solvable: false, grade: 0, moves, summary: 'Too many moves to top out.' };
}

function makePart(
  geo: THREE.BufferGeometry,
  hex: string,
  pos?: [number, number, number],
  rot?: [number, number, number],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (rot) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    g.applyMatrix4(m);
  }
  if (pos) g.translate(pos[0], pos[1], pos[2]);
  g.computeVertexNormals();
  const c = new THREE.Color(hex);
  const count = g.getAttribute('position').count;
  const cols = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    cols[i * 4] = c.r;
    cols[i * 4 + 1] = c.g;
    cols[i * 4 + 2] = c.b;
    cols[i * 4 + 3] = 1;
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(cols, 4));
  geo.dispose();
  return g;
}

function mergeStatic(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  for (const p of parts) total += p.getAttribute('position').count;
  const pos = new Float32Array(total * 3);
  const norm = new Float32Array(total * 3);
  const col = new Float32Array(total * 4);
  let off = 0;
  for (const p of parts) {
    const pa = p.getAttribute('position') as THREE.BufferAttribute;
    const na = p.getAttribute('normal') as THREE.BufferAttribute;
    const ca = p.getAttribute('aCol') as THREE.BufferAttribute;
    pos.set(pa.array as Float32Array, off * 3);
    norm.set(na.array as Float32Array, off * 3);
    col.set(ca.array as Float32Array, off * 4);
    off += pa.count;
    p.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  out.computeBoundingSphere();
  return out;
}

/**
 * 3D NUSCC Spray Wall at University Sports Centre + interactive Topout bouldering & route-setting minigame.
 */
export class UscSprayWall {
  private readonly deps: ClimbingDeps;
  private readonly root = new THREE.Group();
  private grounded = false;
  private wallY = USC_LEVEL3_Y;
  private open = false;
  private hidden = false;
  private stats: StoredClimbStats;

  // Chalk burst 3D particles
  private chalkMesh: THREE.InstancedMesh;
  private chalkParticles: { active: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private readonly dummy = new THREE.Object3D();

  // Minigame state
  private tab: 'climb' | 'set' = 'climb';
  private problemIdx = 0;
  private customHolds: SprayHold[] = [];
  private customActive = false;
  private briefGrade = 4;
  private armedType: TopoutHoldType = 'edge';
  private armedRot = 0;
  private activeLimb: LimbId = 'lh';
  private limbs: Record<LimbId, SprayHold> = {
    lh: PROBLEMS[0].holds[2],
    rh: PROBLEMS[0].holds[3],
    lf: PROBLEMS[0].holds[0],
    rf: PROBLEMS[0].holds[1],
  };
  private grip = 100;
  private moves = 0;
  private hardestMove = 0;
  private moveTicker = 'Pick a hold to start climbing';
  private moveGradeTone: 'easy' | 'on' | 'hard' = 'easy';
  private climbedState: 'ready' | 'climbing' | 'sent' | 'fell' = 'ready';
  private hoverPos: { u: number; v: number } | null = null;
  private canvasChalk: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

  // DOM
  private modal: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx2d: CanvasRenderingContext2D;
  private tabClimbBtn: HTMLButtonElement;
  private tabSetBtn: HTMLButtonElement;
  private problemSelect: HTMLSelectElement;
  private briefSelect: HTMLSelectElement;
  private trayEl: HTMLDivElement;
  private setToolsRow: HTMLDivElement;
  private climbToolsRow: HTMLDivElement;
  private gripFill: HTMLDivElement;
  private gripPct: HTMLSpanElement;
  private tickerEl: HTMLDivElement;
  private statsEl: HTMLDivElement;
  private limbBtns: Record<LimbId, HTMLButtonElement>;
  private onKeyDown: (e: KeyboardEvent) => void;

  constructor(deps: ClimbingDeps) {
    this.deps = deps;
    this.stats = loadStats();
    this.root.name = 'UscSprayWall';
    this.root.position.set(USC_WALL_POS.x, this.wallY, USC_WALL_POS.z);
    this.root.rotation.y = USC_WALL_POS.yaw;

    this.build3dWall();

    // Chalk puff instanced mesh
    const puffGeo = new THREE.IcosahedronGeometry(0.14, 0);
    const puffMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78 });
    this.chalkMesh = new THREE.InstancedMesh(puffGeo, puffMat, 28);
    this.chalkMesh.frustumCulled = false;
    for (let i = 0; i < 28; i++) {
      this.chalkParticles.push({ active: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
      this.dummy.position.set(0, -99, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.chalkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.chalkMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.chalkMesh);
    deps.scene.add(this.root);

    this.resetCustomTemplate();

    // Build clean obsidian Topout overlay modal
    this.modal = document.createElement('div');
    this.modal.id = 'climb-modal';
    this.modal.dataset.ui = '';
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-modal', 'true');
    this.modal.setAttribute('aria-labelledby', 'climb-title');
    this.modal.hidden = true;

    const dialog = document.createElement('div');
    dialog.className = 'climb-dialog';

    const head = document.createElement('header');
    head.className = 'climb-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'climb-title-wrap';
    const title = document.createElement('h2');
    title.id = 'climb-title';
    title.textContent = 'USC Level 3 Spray Wall';
    const sub = document.createElement('a');
    sub.className = 'climb-topout-link';
    sub.href = 'https://topout.anselmlong.com';
    sub.target = '_blank';
    sub.rel = 'noopener noreferrer';
    sub.textContent = 'NUSCC · Powered by Topout';
    titleWrap.append(title, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'climb-close';
    closeBtn.setAttribute('aria-label', 'Close climbing wall');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());
    head.append(titleWrap, closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'climb-tabs';
    this.tabClimbBtn = document.createElement('button');
    this.tabClimbBtn.type = 'button';
    this.tabClimbBtn.className = 'climb-tab';
    this.tabClimbBtn.textContent = 'Climb Problems';
    this.tabSetBtn = document.createElement('button');
    this.tabSetBtn.type = 'button';
    this.tabSetBtn.className = 'climb-tab';
    this.tabSetBtn.textContent = 'Set Problem (Topout)';
    tabs.append(this.tabClimbBtn, this.tabSetBtn);

    this.tabClimbBtn.addEventListener('click', () => this.setTab('climb'));
    this.tabSetBtn.addEventListener('click', () => this.setTab('set'));

    const body = document.createElement('div');
    body.className = 'climb-body';

    // Left: interactive spray wall canvas
    const stage = document.createElement('div');
    stage.className = 'climb-stage';
    this.canvas = document.createElement('canvas');
    this.canvas.width = 480;
    this.canvas.height = 440;
    this.canvas.className = 'climb-canvas';
    this.ctx2d = this.canvas.getContext('2d')!;
    this.tickerEl = document.createElement('div');
    this.tickerEl.className = 'climb-ticker';
    stage.append(this.canvas, this.tickerEl);

    // Right: controls sidebar
    const side = document.createElement('div');
    side.className = 'climb-side';

    // Climb tools
    this.climbToolsRow = document.createElement('div');
    this.climbToolsRow.className = 'climb-panel';

    const probLabel = document.createElement('label');
    probLabel.className = 'climb-label';
    probLabel.textContent = 'Problem';
    this.problemSelect = document.createElement('select');
    this.problemSelect.className = 'climb-select';
    this.rebuildProblemSelect();
    this.problemSelect.addEventListener('change', () => {
      const val = this.problemSelect.value;
      if (val === 'custom') {
        this.customActive = true;
      } else {
        this.customActive = false;
        this.problemIdx = Math.max(0, PROBLEMS.findIndex((p) => p.id === val));
      }
      this.startProblem();
    });

    const gripWrap = document.createElement('div');
    gripWrap.className = 'climb-grip-wrap';
    const gripHead = document.createElement('div');
    gripHead.className = 'climb-grip-head';
    const gripLbl = document.createElement('span');
    gripLbl.textContent = 'Grip / Pump';
    this.gripPct = document.createElement('span');
    this.gripPct.textContent = '100%';
    gripHead.append(gripLbl, this.gripPct);
    const gripBar = document.createElement('div');
    gripBar.className = 'climb-grip-bar';
    this.gripFill = document.createElement('div');
    this.gripFill.className = 'climb-grip-fill';
    gripBar.append(this.gripFill);
    gripWrap.append(gripHead, gripBar);

    const limbLabel = document.createElement('span');
    limbLabel.className = 'climb-label';
    limbLabel.textContent = 'Active Limb (1–4)';
    const limbGrid = document.createElement('div');
    limbGrid.className = 'climb-limbs';
    const makeLimbBtn = (id: LimbId, label: string, key: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'climb-limb-btn';
      b.innerHTML = `<span>${label}</span><kbd>${key}</kbd>`;
      b.addEventListener('click', () => {
        this.activeLimb = id;
        this.syncLimbButtons();
        this.renderCanvas();
      });
      limbGrid.append(b);
      return b;
    };
    this.limbBtns = {
      lh: makeLimbBtn('lh', 'Left Hand', '1'),
      rh: makeLimbBtn('rh', 'Right Hand', '2'),
      lf: makeLimbBtn('lf', 'Left Foot', '3'),
      rf: makeLimbBtn('rf', 'Right Foot', '4'),
    };

    const climbActs = document.createElement('div');
    climbActs.className = 'climb-acts';
    const chalkBtn = document.createElement('button');
    chalkBtn.type = 'button';
    chalkBtn.className = 'climb-btn';
    chalkBtn.textContent = 'Chalk Up (C)';
    chalkBtn.addEventListener('click', () => this.chalkUp());
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'climb-btn is-secondary';
    resetBtn.textContent = 'Reset (R)';
    resetBtn.addEventListener('click', () => this.startProblem());
    climbActs.append(chalkBtn, resetBtn);

    const climbHint = document.createElement('p');
    climbHint.className = 'climb-hint';
    climbHint.textContent = 'Click any lit hold within the reach arc (solid = static, dashed = dyno). Match both hands on the Finish hold to top out.';

    this.climbToolsRow.append(probLabel, this.problemSelect, gripWrap, limbLabel, limbGrid, climbActs, climbHint);

    // Topout Route-Setter tools
    this.setToolsRow = document.createElement('div');
    this.setToolsRow.className = 'climb-panel';
    this.setToolsRow.hidden = true;

    const briefLabel = document.createElement('label');
    briefLabel.className = 'climb-label';
    briefLabel.textContent = 'Topout Brief';
    this.briefSelect = document.createElement('select');
    this.briefSelect.className = 'climb-select';
    for (const g of [2, 4, 6]) {
      const opt = document.createElement('option');
      opt.value = String(g);
      opt.textContent = `Set a V${g} problem`;
      if (g === this.briefGrade) opt.selected = true;
      this.briefSelect.append(opt);
    }
    this.briefSelect.addEventListener('change', () => {
      this.briefGrade = Number(this.briefSelect.value) || 4;
      this.renderCanvas();
    });

    const trayLbl = document.createElement('span');
    trayLbl.className = 'climb-label';
    trayLbl.textContent = 'Hold Tray (Click wall to place, Right-click to remove)';
    this.trayEl = document.createElement('div');
    this.trayEl.className = 'climb-tray';
    (['jug', 'edge', 'crimp', 'sloper', 'pinch', 'pocket', 'foot'] as const).forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'climb-tray-btn';
      b.dataset.type = t;
      b.textContent = HOLD_LABELS[t];
      b.addEventListener('click', () => {
        this.armedType = t;
        this.syncTrayButtons();
      });
      this.trayEl.append(b);
    });

    const setActs = document.createElement('div');
    setActs.className = 'climb-acts';
    const gradeBtn = document.createElement('button');
    gradeBtn.type = 'button';
    gradeBtn.className = 'climb-btn is-primary';
    gradeBtn.textContent = 'Grade & Climb';
    gradeBtn.addEventListener('click', () => this.gradeAndClimbCustom());
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'climb-btn is-secondary';
    clearBtn.textContent = 'Clear Holds';
    clearBtn.addEventListener('click', () => {
      this.resetCustomTemplate();
      this.moveTicker = 'Wall cleared — bolt holds between Start and Finish';
      this.renderCanvas();
    });
    setActs.append(gradeBtn, clearBtn);

    const setHint = document.createElement('p');
    setHint.className = 'climb-hint';
    setHint.textContent = 'Place as few holds as you can to land the target V-grade. Press R to rotate holds before placing.';

    this.setToolsRow.append(briefLabel, this.briefSelect, trayLbl, this.trayEl, setActs, setHint);

    this.statsEl = document.createElement('div');
    this.statsEl.className = 'climb-stats';
    side.append(this.climbToolsRow, this.setToolsRow, this.statsEl);

    body.append(stage, side);
    dialog.append(head, tabs, body);
    this.modal.append(dialog);
    document.body.append(this.modal);

    // Canvas interactions
    this.canvas.addEventListener('pointermove', (e) => {
      this.hoverPos = this.eventToWallCm(e);
      this.renderCanvas();
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverPos = null;
      this.renderCanvas();
    });
    this.canvas.addEventListener('click', (e) => {
      const p = this.eventToWallCm(e);
      if (this.tab === 'climb') this.handleClimbClick(p.u, p.v);
      else this.handleSetClick(p.u, p.v);
    });
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.tab !== 'set') return;
      const p = this.eventToWallCm(e);
      this.removeNearestCustomHold(p.u, p.v);
    });

    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      if (this.tab === 'climb') {
        if (e.code === 'Digit1') {
          e.stopPropagation();
          this.activeLimb = 'lh';
          this.syncLimbButtons();
          this.renderCanvas();
        } else if (e.code === 'Digit2') {
          e.stopPropagation();
          this.activeLimb = 'rh';
          this.syncLimbButtons();
          this.renderCanvas();
        } else if (e.code === 'Digit3') {
          e.stopPropagation();
          this.activeLimb = 'lf';
          this.syncLimbButtons();
          this.renderCanvas();
        } else if (e.code === 'Digit4') {
          e.stopPropagation();
          this.activeLimb = 'rf';
          this.syncLimbButtons();
          this.renderCanvas();
        } else if (e.code === 'KeyC') {
          e.preventDefault();
          e.stopPropagation();
          this.chalkUp();
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          e.stopPropagation();
          this.startProblem();
        }
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        e.stopPropagation();
        this.armedRot = (this.armedRot + Math.PI / 4) % (Math.PI * 2);
        this.moveTicker = `Hold rotated to ${Math.round((this.armedRot * 180) / Math.PI)}°`;
        this.renderCanvas();
      }
    };
    window.addEventListener('keydown', this.onKeyDown, true);

    this.syncTrayButtons();
    this.setTab('climb');
    this.startProblem();
    this.syncStatsFooter();
  }

  get isOpen(): boolean {
    return this.open;
  }

  get prompt(): string {
    if (this.hidden || this.open || !this.deps.canOpen()) return '';
    const p = this.deps.getPlayerPos();
    const matX = USC_WALL_POS.x + Math.sin(USC_WALL_POS.yaw) * 2.4;
    const matZ = USC_WALL_POS.z + Math.cos(USC_WALL_POS.yaw) * 2.4;
    const d = Math.hypot(p.x - matX, p.z - matZ);
    if (d <= INTERACT_RADIUS && Math.abs(this.deps.getPlayerFeet() - this.wallY) < 3.5) {
      return 'Climb USC Spray Wall';
    }
    return '';
  }

  get busy(): boolean {
    return this.chalkParticles.some((p) => p.active);
  }

  interact(): boolean {
    if (!this.prompt) return false;
    this.openModal();
    return true;
  }

  openModal(): void {
    if (this.open || this.hidden) return;
    this.open = true;
    this.modal.hidden = false;
    this.deps.onOpenChange(true);
    this.renderCanvas();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.modal.hidden = true;
    this.deps.onOpenChange(false);
    this.deps.wake();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.root.visible = !hidden;
    if (hidden && this.open) this.close();
  }

  update(dt: number): void {
    if (this.hidden) return;
    if (!this.grounded && this.deps.walk.loaded(USC_WALL_POS.x, USC_WALL_POS.z)) {
      const matX = USC_WALL_POS.x + Math.sin(USC_WALL_POS.yaw) * 2.6;
      const matZ = USC_WALL_POS.z + Math.cos(USC_WALL_POS.yaw) * 2.6;
      // Query below the Level 4 gallery roof (27.85 m) so we snap strictly to the Level 3 terrace floor (~22.1 m)
      const y = this.deps.walk.surfaceBelow(matX, matZ, USC_LEVEL3_Y + 2.4);
      this.wallY = y !== null && y > USC_LEVEL3_Y - 1.2 ? y : USC_LEVEL3_Y;
      this.root.position.y = this.wallY;
      this.grounded = true;
    }
    let anyChalk = false;
    for (let i = 0; i < this.chalkParticles.length; i++) {
      const p = this.chalkParticles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -99, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        anyChalk = true;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 1.8 * dt;
        const s = Math.max(0.05, p.life * 1.15);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(s);
      }
      this.dummy.updateMatrix();
      this.chalkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyChalk) {
      this.chalkMesh.instanceMatrix.needsUpdate = true;
      this.deps.wake();
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.deps.scene.remove(this.root);
    this.modal.remove();
  }

  private build3dWall(): void {
    const parts: THREE.BufferGeometry[] = [];
    // Full-scale 4-sector NUSCC USC Level 3 bouldering wall (~16.8 m wide x 4.8 m tall):
    // Iconic diagonal tri-color NUS paint (chalk-scuffed birch #DCD8CE, NUS Orange #EA6A1F, NUS Navy #0D3B7A),
    // faceted overhanging prows & dihedral corner, black vinyl crash mats, large geometric volumes & dense spray holds.
    const TOTAL_W = 16.8;
    const MAT_H = 0.36;
    const KICK_H = 0.42;
    const BASE_Y = MAT_H + KICK_H; // 0.78 m above floor
    const PANEL_H = 4.05;

    // Thick black vinyl NUSCC crash mats with subtle mat-panel seams (matching real USC Level 3 photos)
    const matCount = 6;
    const matW = (TOTAL_W + 0.8) / matCount;
    for (let i = 0; i < matCount; i++) {
      const mx = -(TOTAL_W + 0.8) / 2 + (i + 0.5) * matW;
      parts.push(makePart(new THREE.BoxGeometry(matW - 0.04, MAT_H, 4.1), i % 2 === 0 ? '#1b1e25' : '#20242c', [mx, MAT_H / 2, 2.1]));
    }
    // Chalk buckets & brush bin resting on the crash mat
    for (const [bx, bz] of [[-6.8, 3.3], [0.4, 3.55], [6.9, 3.2]]) {
      parts.push(makePart(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 10), '#242933', [bx, MAT_H + 0.15, bz]));
      parts.push(makePart(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 10), '#f8fafc', [bx, MAT_H + 0.31, bz]));
    }

    // Helper: add a vertex-colored flat quad with exact corner positions (bl, br, tr, tl)
    const pushQuad = (bl: [number, number, number], br: [number, number, number], tr: [number, number, number], tl: [number, number, number], hex: string) => {
      const g = new THREE.BufferGeometry();
      const verts = new Float32Array([
        bl[0], bl[1], bl[2],
        br[0], br[1], br[2],
        tr[0], tr[1], tr[2],
        bl[0], bl[1], bl[2],
        tr[0], tr[1], tr[2],
        tl[0], tl[1], tl[2],
      ]);
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.computeVertexNormals();
      const c = new THREE.Color(hex);
      const cols = new Float32Array(6 * 4);
      for (let i = 0; i < 6; i++) {
        cols[i * 4] = c.r;
        cols[i * 4 + 1] = c.g;
        cols[i * 4 + 2] = c.b;
        cols[i * 4 + 3] = 1;
      }
      g.setAttribute('aCol', new THREE.BufferAttribute(cols, 4));
      parts.push(g);
    };

    // 4 real-inspired NUSCC sectors (A1 Slab/Vert, A2 20° Main Spray, B1 32° Steep Prow/Dihedral, B2 22° Right Wall)
    interface SectorSpec {
      x0: number;
      x1: number;
      zBot0: number;
      zBot1: number;
      zTop0: number;
      zTop1: number;
      /** +1 = diagonal stripes fall left->right (photos 1 & 4), -1 = chevron rises left->right (photos 2 & 3) */
      dir: 1 | -1;
      shift: number;
    }
    const sectors: SectorSpec[] = [
      { x0: -8.4, x1: -4.2, zBot0: 0.25, zBot1: 0.12, zTop0: 1.05, zTop1: 1.55, dir: 1, shift: -0.6 },
      { x0: -4.2, x1: 0.4, zBot0: 0.12, zBot1: 0.18, zTop0: 1.55, zTop1: 1.72, dir: 1, shift: 0.1 },
      { x0: 0.4, x1: 4.5, zBot0: 0.18, zBot1: 0.65, zTop0: 1.72, zTop1: 2.38, dir: -1, shift: -0.35 },
      { x0: 4.5, x1: 8.4, zBot0: 0.65, zBot1: 0.22, zTop0: 2.38, zTop1: 1.48, dir: -1, shift: 0.2 },
    ];

    const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];

    // Surface evaluator for any sector (u in 0..1 across sector, v in 0..1 up climbing face, out = outward normal offset)
    const sectorPt = (sec: SectorSpec, u: number, v: number, out = 0): [number, number, number] => {
      const x = sec.x0 + (sec.x1 - sec.x0) * u;
      const zBot = sec.zBot0 + (sec.zBot1 - sec.zBot0) * u;
      const zTop = sec.zTop0 + (sec.zTop1 - sec.zTop0) * u;
      const y = BASE_Y + PANEL_H * v;
      const z = zBot + (zTop - zBot) * v;
      const dy = PANEL_H;
      const dz = zTop - zBot;
      const nLen = Math.hypot(dy, dz) || 1;
      const ny = -dz / nLen;
      const nz = dy / nLen;
      return [x, y + ny * out, z + nz * out];
    };

    // Analytical half-plane clip of a 2D polygon in [0,1]x[0,1] against a*u + b*v >= c (or <= c).
    // Produces razor-sharp diagonal NUS stripe polygons with zero stair-stepping!
    const clipHalf = (poly: [number, number][], a: number, b: number, c: number, keepGreater: boolean): [number, number][] => {
      if (!poly.length) return [];
      const out: [number, number][] = [];
      const inside = (p: [number, number]) => {
        const val = a * p[0] + b * p[1] - c;
        return keepGreater ? val >= -1e-6 : val <= 1e-6;
      };
      for (let i = 0; i < poly.length; i++) {
        const cur = poly[i];
        const prev = poly[(i + poly.length - 1) % poly.length];
        const cIn = inside(cur);
        const pIn = inside(prev);
        if (cIn !== pIn) {
          const v0 = a * prev[0] + b * prev[1] - c;
          const v1 = a * cur[0] + b * cur[1] - c;
          const t = v0 / (v0 - v1);
          out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
        }
        if (cIn) out.push(cur);
      }
      return out;
    };

    const pushPoly3d = (pts: [number, number, number][], hex: string) => {
      if (pts.length < 3) return;
      const triCount = pts.length - 2;
      const verts = new Float32Array(triCount * 9);
      let k = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const a = pts[0], b = pts[i], c = pts[i + 1];
        verts[k++] = a[0]; verts[k++] = a[1]; verts[k++] = a[2];
        verts[k++] = b[0]; verts[k++] = b[1]; verts[k++] = b[2];
        verts[k++] = c[0]; verts[k++] = c[1]; verts[k++] = c[2];
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.computeVertexNormals();
      const col = new THREE.Color(hex);
      const cols = new Float32Array(triCount * 12);
      for (let i = 0; i < triCount * 3; i++) {
        cols[i * 4] = col.r;
        cols[i * 4 + 1] = col.g;
        cols[i * 4 + 2] = col.b;
        cols[i * 4 + 3] = 1;
      }
      g.setAttribute('aCol', new THREE.BufferAttribute(cols, 4));
      parts.push(g);
    };

    for (const sec of sectors) {
      // Scuffed birch kickboard at base
      const kbl: [number, number, number] = [sec.x0, MAT_H, sec.zBot0];
      const kbr: [number, number, number] = [sec.x1, MAT_H, sec.zBot1];
      const ktr: [number, number, number] = [sec.x1, BASE_Y, sec.zBot1];
      const ktl: [number, number, number] = [sec.x0, BASE_Y, sec.zBot0];
      pushQuad(kbl, kbr, ktr, ktl, '#b8b2a6');

      // Razor-sharp analytical diagonal bands across [0,1]x[0,1] matching real USC Level 3 photos:
      // d(u, v) = au*u + av*v + off
      const au = sec.dir === 1 ? 0.85 : -0.9;
      const av = 1.12;
      const baseOff = (sec.dir === 1 ? 0 : 0.9) + sec.shift * 0.25;
      const unitSq: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const bands: { lo: number; hi: number; hex: string }[] = [
        { lo: -4, hi: 0.56 - baseOff, hex: '#e2ded4' },        // warm birch plywood (lower)
        { lo: 0.56 - baseOff, hi: 1.08 - baseOff, hex: '#f2852c' }, // vibrant NUS orange diagonal
        { lo: 1.08 - baseOff, hi: 1.50 - baseOff, hex: '#1a54a8' }, // rich NUS royal navy diagonal
        { lo: 1.50 - baseOff, hi: 4, hex: '#ece8de' },         // crisp upper off-white birch triangle
      ];
      for (const band of bands) {
        let poly = clipHalf(unitSq, au, av, band.lo, true);
        poly = clipHalf(poly, au, av, band.hi, false);
        if (band.hex === '#e2ded4') {
          // Split lower birch into subtle chalk/shoe-scuffed bottom strip (v <= 0.26) and clean birch above
          const low = clipHalf(poly, 0, 1, 0.26, false);
          const mid = clipHalf(poly, 0, 1, 0.26, true);
          if (low.length >= 3) pushPoly3d(low.map(([u, v]) => sectorPt(sec, u, v, 0)), '#c2bcb0');
          if (mid.length >= 3) pushPoly3d(mid.map(([u, v]) => sectorPt(sec, u, v, 0)), '#e2ded4');
        } else if (poly.length >= 3) {
          pushPoly3d(poly.map(([u, v]) => sectorPt(sec, u, v, 0)), band.hex);
        }
      }

      // Top soffit/return cap back to the USC south wall
      const t0 = sectorPt(sec, 0, 1, 0);
      const t1 = sectorPt(sec, 1, 1, 0);
      pushQuad(t0, t1, [sec.x1, BASE_Y + PANEL_H, -0.2], [sec.x0, BASE_Y + PANEL_H, -0.2], '#2c313a');

      // Subtle plywood panel horizontal seam lines
      for (const vf of [0.33, 0.66]) {
        const sL = sectorPt(sec, 0, vf, 0.012);
        const sR = sectorPt(sec, 1, vf, 0.012);
        const sL2 = lerp3(sL, sectorPt(sec, 0, vf + 0.005, 0.012), 1);
        const sR2 = lerp3(sR, sectorPt(sec, 1, vf + 0.005, 0.012), 1);
        pushQuad(sL, sR, sR2, sL2, '#4a4640');
      }
    }

    // Left & right enclosed side cheeks back to the hall wall
    pushQuad([-8.4, MAT_H, -0.2], [-8.4, MAT_H, 0.25], [-8.4, BASE_Y + PANEL_H, 1.05], [-8.4, BASE_Y + PANEL_H, -0.2], '#c5c0b5');
    pushQuad([8.4, MAT_H, 0.22], [8.4, MAT_H, -0.2], [8.4, BASE_Y + PANEL_H, -0.2], [8.4, BASE_Y + PANEL_H, 1.48], '#c5c0b5');

    // Authentic large geometric fibreglass volumes from the real NUSCC photos!
    const volumes: { sec: number; u: number; v: number; kind: 'pyr' | 'dome' | 'blob' | 'cup'; sz: number; h: number; col: string; rotZ: number }[] = [
      { sec: 0, u: 0.26, v: 0.78, kind: 'blob', sz: 0.44, h: 0.26, col: '#1d2948', rotZ: 0.2 }, // dark navy curved upper-left macro
      { sec: 0, u: 0.56, v: 0.52, kind: 'pyr', sz: 0.58, h: 0.38, col: '#5c7a42', rotZ: -0.35 }, // olive green pyramid volume
      { sec: 1, u: 0.28, v: 0.56, kind: 'pyr', sz: 0.72, h: 0.46, col: '#646970', rotZ: 0.45 }, // big charcoal-grey pyramid
      { sec: 1, u: 0.62, v: 0.52, kind: 'dome', sz: 0.38, h: 0.24, col: '#5c6066', rotZ: 0.1 }, // faceted grey rock dome
      { sec: 1, u: 0.44, v: 0.14, kind: 'pyr', sz: 0.62, h: 0.32, col: '#7b8086', rotZ: 0.7 }, // lower grey diamond volume
      { sec: 2, u: 0.68, v: 0.64, kind: 'pyr', sz: 0.52, h: 0.36, col: '#ea6a1f', rotZ: 0.3 }, // iconic orange pyramid on navy corner!
      { sec: 2, u: 0.24, v: 0.74, kind: 'blob', sz: 0.42, h: 0.28, col: '#1f2837', rotZ: -0.3 }, // dark black/navy cave macro
      { sec: 2, u: 0.52, v: 0.22, kind: 'cup', sz: 0.38, h: 0.24, col: '#d96426', rotZ: 0.2 }, // orange bucket volume on birch lower
      { sec: 3, u: 0.34, v: 0.32, kind: 'cup', sz: 0.34, h: 0.22, col: '#d96426', rotZ: -0.15 }, // orange bucket volume right
      { sec: 3, u: 0.62, v: 0.76, kind: 'blob', sz: 0.38, h: 0.24, col: '#1d2948', rotZ: 0.4 }, // dark navy macro top right
    ];
    for (const vol of volumes) {
      const sec = sectors[vol.sec];
      const p = sectorPt(sec, vol.u, vol.v, 0.14);
      const tilt = Math.atan2(sec.zTop0 - sec.zBot0, PANEL_H);
      if (vol.kind === 'pyr') {
        parts.push(makePart(new THREE.ConeGeometry(vol.sz, vol.h, 3), vol.col, p, [Math.PI / 2 + tilt, vol.rotZ, 0]));
      } else if (vol.kind === 'dome') {
        parts.push(makePart(new THREE.DodecahedronGeometry(vol.sz, 0), vol.col, p, [tilt, vol.rotZ, 0]));
      } else if (vol.kind === 'cup') {
        parts.push(makePart(new THREE.CylinderGeometry(vol.sz * 0.85, vol.sz * 0.65, vol.h, 8), vol.col, p, [Math.PI / 2 + tilt, vol.rotZ, 0]));
      } else {
        parts.push(makePart(new THREE.SphereGeometry(vol.sz, 8, 6), vol.col, p, [tilt, vol.rotZ, 0]));
      }
    }

    // 148 dense colorful NUSCC spray holds across all 4 sectors (pink jugs, yellow jibs, orange/green/blue/red/white/black holds)
    const rand = mulberry32(42069);
    for (let i = 0; i < 148; i++) {
      const sec = sectors[i % sectors.length];
      const uf = 0.06 + rand() * 0.88;
      const vf = 0.05 + rand() * 0.89;
      const col = HOLD_PALETTE[Math.floor(rand() * HOLD_PALETTE.length)];
      const kind = i % 6;
      const p = sectorPt(sec, uf, vf, 0.06);
      const tilt = Math.atan2(sec.zTop0 - sec.zBot0, PANEL_H);
      const rotZ = (rand() - 0.5) * 1.6;
      if (kind === 0) {
        parts.push(makePart(new THREE.BoxGeometry(0.28, 0.12, 0.15), col, p, [tilt, 0, rotZ]));
      } else if (kind === 1) {
        parts.push(makePart(new THREE.SphereGeometry(0.12, 7, 5), col, p, [tilt, 0, rotZ]));
      } else if (kind === 2) {
        parts.push(makePart(new THREE.BoxGeometry(0.12, 0.25, 0.13), col, p, [tilt, 0, rotZ]));
      } else if (kind === 3) {
        parts.push(makePart(new THREE.ConeGeometry(0.15, 0.11, 3), col, p, [Math.PI / 2 + tilt, rotZ, 0]));
      } else if (kind === 4) {
        parts.push(makePart(new THREE.BoxGeometry(0.21, 0.07, 0.09), col, p, [tilt, 0, rotZ]));
      } else {
        parts.push(makePart(new THREE.BoxGeometry(0.1, 0.07, 0.07), col, p, [tilt, 0, rotZ]));
      }
    }

    const wallMesh = new THREE.Mesh(mergeStatic(parts), M.character);
    wallMesh.castShadow = false;
    wallMesh.receiveShadow = false;
    this.root.add(wallMesh);
  }

  private spawn3dChalkBurst(): void {
    for (let i = 0; i < this.chalkParticles.length; i++) {
      const p = this.chalkParticles[i];
      p.active = true;
      p.x = (Math.random() - 0.5) * 2.4;
      p.y = 2.6 + Math.random() * 1.4;
      p.z = 1.4 + Math.random() * 0.6;
      p.vx = (Math.random() - 0.5) * 2.2;
      p.vy = 0.8 + Math.random() * 2.2;
      p.vz = 0.4 + Math.random() * 1.4;
      p.life = 0.6 + Math.random() * 0.6;
    }
    this.deps.wake();
  }

  private getCurrentHolds(): readonly SprayHold[] {
    return this.tab === 'set' || this.customActive ? this.customHolds : PROBLEMS[this.problemIdx].holds;
  }

  private getCurrentGrade(): number {
    if (this.tab === 'set' || this.customActive) return this.briefGrade;
    return PROBLEMS[this.problemIdx].grade;
  }

  private resetCustomTemplate(): void {
    this.customHolds = [
      h('cs-f1', 'foot', 'm', 145, 46, '#f59e0b'),
      h('cs-f2', 'foot', 'm', 250, 52, '#f59e0b'),
      h('cs-s1', 'jug', 'm', 162, 122, '#f59e0b', 'start'),
      h('cs-s2', 'jug', 'm', 238, 126, '#f59e0b', 'start'),
      h('cs-fin', 'jug', 'm', 200, 388, '#f59e0b', 'finish'),
    ];
  }

  private rebuildProblemSelect(): void {
    this.problemSelect.innerHTML = '';
    for (const p of PROBLEMS) {
      const opt = document.createElement('option');
      opt.value = p.id;
      const done = this.stats.sentIds.includes(p.id) ? ' ✓' : '';
      opt.textContent = `V${p.grade} — ${p.name} (+$${p.reward})${done}`;
      this.problemSelect.append(opt);
    }
    const cust = document.createElement('option');
    cust.value = 'custom';
    cust.textContent = `V${this.briefGrade} — My Custom Set (+$110)`;
    this.problemSelect.append(cust);
    this.problemSelect.value = this.customActive ? 'custom' : PROBLEMS[this.problemIdx].id;
  }

  private setTab(next: 'climb' | 'set'): void {
    this.tab = next;
    this.tabClimbBtn.setAttribute('aria-selected', String(next === 'climb'));
    this.tabSetBtn.setAttribute('aria-selected', String(next === 'set'));
    this.climbToolsRow.hidden = next !== 'climb';
    this.setToolsRow.hidden = next !== 'set';
    if (next === 'set') {
      this.moveTicker = `Target brief: V${this.briefGrade} — bolt holds between Start & Finish`;
      this.moveGradeTone = 'on';
    } else {
      this.startProblem();
    }
    this.renderCanvas();
  }

  private startProblem(): void {
    const holds = this.getCurrentHolds();
    const starts = holds.filter((x) => x.role === 'start');
    const feet = holds.filter((x) => x.type === 'foot');
    this.limbs = {
      lh: starts[0] ?? holds[0],
      rh: starts[1] ?? starts[0] ?? holds[0],
      lf: feet[0] ?? starts[0] ?? holds[0],
      rf: feet[1] ?? feet[0] ?? starts[0] ?? holds[0],
    };
    this.activeLimb = 'lh';
    this.grip = 100;
    this.moves = 0;
    this.hardestMove = 0;
    this.climbedState = 'ready';
    const prob = this.customActive ? null : PROBLEMS[this.problemIdx];
    this.moveTicker = prob ? prob.description : `Custom V${this.briefGrade} set — match Finish to top out!`;
    this.moveGradeTone = 'easy';
    this.syncLimbButtons();
    this.syncGripUi();
    this.renderCanvas();
  }

  private chalkUp(): void {
    if (this.climbedState === 'sent' || this.climbedState === 'fell') return;
    const goodRest = this.limbs.lh.type === 'jug' || this.limbs.rh.type === 'jug' || this.limbs.lh.type === 'edge' || this.limbs.rh.type === 'edge';
    const gain = goodRest ? 26 : 12;
    this.grip = Math.min(100, this.grip + gain);
    this.moveTicker = goodRest ? `Shook out & chalked up (+${gain}% grip)` : `Quick chalk dab (+${gain}% grip)`;
    this.moveGradeTone = 'easy';
    this.deps.onChalkSfx();
    this.spawnCanvasChalk((this.limbs.lh.u + this.limbs.rh.u) / 2, (this.limbs.lh.v + this.limbs.rh.v) / 2);
    this.syncGripUi();
    this.renderCanvas();
  }

  private handleClimbClick(u: number, v: number): void {
    if (this.climbedState === 'sent' || this.climbedState === 'fell') {
      this.startProblem();
      return;
    }
    const holds = this.getCurrentHolds();
    let best: SprayHold | null = null;
    let bestD = 36;
    for (const hold of holds) {
      const d = Math.hypot(hold.u - u, hold.v - v);
      if (d < bestD) {
        bestD = d;
        best = hold;
      }
    }
    if (!best) return;

    // Auto-select foot limb if user clicks a foot hold while on a hand, or hand if clicking high hold
    if (best.type === 'foot' && (this.activeLimb === 'lh' || this.activeLimb === 'rh')) {
      this.activeLimb = distCm(this.limbs.lf, best) <= distCm(this.limbs.rf, best) ? 'lf' : 'rf';
    } else if (best.type !== 'foot' && best.v > Math.max(this.limbs.lh.v, this.limbs.rh.v) - 10 && (this.activeLimb === 'lf' || this.activeLimb === 'rf')) {
      this.activeLimb = distCm(this.limbs.lh, best) <= distCm(this.limbs.rh, best) ? 'lh' : 'rh';
    }

    const isHand = this.activeLimb === 'lh' || this.activeLimb === 'rh';
    const cur = this.limbs[this.activeLimb];
    if (cur.id === best.id) return;
    const otherHand = this.activeLimb === 'lh' ? this.limbs.rh : this.limbs.lh;
    const avgFootV = (this.limbs.lf.v + this.limbs.rf.v) * 0.5;
    const span = isHand ? distCm(otherHand, best) : distCm(cur, best);
    const maxReach = isHand ? DYNO_REACH_CM : 165;

    if (span > maxReach) {
      this.moveTicker = 'Out of reach — bump your feet higher or pick a closer hold!';
      this.moveGradeTone = 'hard';
      this.renderCanvas();
      return;
    }

    const res = gradeMove(cur, best, isHand ? otherHand : null, avgFootV, isHand);
    this.climbedState = 'climbing';
    this.limbs[this.activeLimb] = best;
    this.moves++;
    this.hardestMove = Math.max(this.hardestMove, res.grade);
    this.grip = Math.max(0, this.grip - res.pumpCost);

    const limbNames: Record<LimbId, string> = { lh: 'Left hand', rh: 'Right hand', lf: 'Left foot', rf: 'Right foot' };
    const brief = this.getCurrentGrade();
    this.moveGradeTone = res.grade < brief - 0.8 ? 'easy' : res.grade <= brief + 1.1 ? 'on' : 'hard';
    this.moveTicker = `${limbNames[this.activeLimb]} → ${HOLD_LABELS[best.type].toLowerCase()}${res.dyno ? ' (dyno!)' : ''} · This move V${res.grade.toFixed(1)}`;
    this.deps.onGrabSfx(res.dyno);
    this.spawnCanvasChalk(best.u, best.v);

    // Alternate hands automatically for smooth rapid climbing
    if (this.activeLimb === 'lh') this.activeLimb = 'rh';
    else if (this.activeLimb === 'rh') this.activeLimb = 'lh';
    else if (this.activeLimb === 'lf') this.activeLimb = 'rf';
    else this.activeLimb = 'lf';

    // Check Topout (both hands matched on Finish hold!)
    const finish = holds.find((x) => x.role === 'finish');
    if (finish && this.limbs.lh.id === finish.id && this.limbs.rh.id === finish.id) {
      this.climbedState = 'sent';
      const prob = this.customActive ? null : PROBLEMS[this.problemIdx];
      const grade = prob ? prob.grade : Math.max(0, Math.round(this.hardestMove));
      const reward = prob ? prob.reward : 110;
      const name = prob ? prob.name : `Custom V${grade} Set`;
      if (prob && !this.stats.sentIds.includes(prob.id)) this.stats.sentIds.push(prob.id);
      if (this.customActive) this.stats.customCount++;
      if (grade > this.stats.bestGrade) this.stats.bestGrade = grade;
      saveStats(this.stats);
      this.rebuildProblemSelect();
      this.syncStatsFooter();
      this.moveTicker = `TOPOUT! Sent ${name} in ${this.moves} moves (+$${reward})`;
      this.moveGradeTone = 'easy';
      this.deps.onSendSfx();
      this.spawn3dChalkBurst();
      this.deps.onSend(name, grade, reward, this.customActive);
    } else if (this.grip <= 0) {
      this.climbedState = 'fell';
      this.moveTicker = 'Pumped out onto the crash mat! Click wall or press R to try again.';
      this.moveGradeTone = 'hard';
      this.deps.onFallSfx();
    }

    this.syncLimbButtons();
    this.syncGripUi();
    this.renderCanvas();
  }

  private handleSetClick(u: number, v: number): void {
    if (v < 25 || v > WALL_H_CM - 25 || u < 20 || u > WALL_W_CM - 20) return;
    if (this.customHolds.length >= 18) {
      this.moveTicker = 'Hold limit reached (18) — right-click a hold to remove it.';
      this.renderCanvas();
      return;
    }
    const id = `ch-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    this.customHolds.push(h(id, this.armedType, 'm', Math.round(u), Math.round(v), '#f59e0b', undefined, this.armedRot));
    this.deps.onChalkSfx();
    const res = solveRoute(this.customHolds);
    this.moveTicker = res.summary;
    this.moveGradeTone = res.solvable ? (Math.abs(res.grade - this.briefGrade) <= 1 ? 'on' : 'easy') : 'hard';
    this.renderCanvas();
  }

  private removeNearestCustomHold(u: number, v: number): void {
    let idx = -1;
    let bestD = 32;
    for (let i = 0; i < this.customHolds.length; i++) {
      const hold = this.customHolds[i];
      if (hold.role === 'start' || hold.role === 'finish') continue;
      const d = Math.hypot(hold.u - u, hold.v - v);
      if (d < bestD) {
        bestD = d;
        idx = i;
      }
    }
    if (idx >= 0) {
      this.customHolds.splice(idx, 1);
      const res = solveRoute(this.customHolds);
      this.moveTicker = res.summary;
      this.renderCanvas();
    }
  }

  private gradeAndClimbCustom(): void {
    const res = solveRoute(this.customHolds);
    if (!res.solvable) {
      this.moveTicker = res.summary;
      this.moveGradeTone = 'hard';
      this.deps.onFallSfx();
      this.renderCanvas();
      return;
    }
    const onGrade = Math.abs(res.grade - this.briefGrade) <= 1;
    this.deps.onToast(
      onGrade
        ? `Topout Brief Nailed! Graded V${res.grade} (${this.customHolds.length - 5} added holds)`
        : `Route graded V${res.grade} (target V${this.briefGrade}) — now climb it!`,
      3200,
    );
    this.customActive = true;
    this.rebuildProblemSelect();
    this.setTab('climb');
  }

  private spawnCanvasChalk(u: number, v: number): void {
    const pt = this.wallCmToCanvas(u, v);
    for (let i = 0; i < 8; i++) {
      this.canvasChalk.push({
        x: pt.x,
        y: pt.y,
        vx: (Math.random() - 0.5) * 40,
        vy: -10 - Math.random() * 25,
        life: 1,
      });
    }
  }

  private syncLimbButtons(): void {
    for (const id of ['lh', 'rh', 'lf', 'rf'] as const) {
      this.limbBtns[id].classList.toggle('is-active', this.activeLimb === id);
    }
  }

  private syncTrayButtons(): void {
    for (const el of this.trayEl.querySelectorAll<HTMLButtonElement>('.climb-tray-btn')) {
      el.classList.toggle('is-active', el.dataset.type === this.armedType);
    }
  }

  private syncGripUi(): void {
    this.gripFill.style.transform = `scaleX(${this.grip / 100})`;
    this.gripFill.classList.toggle('is-low', this.grip <= 30);
    this.gripPct.textContent = `${Math.round(this.grip)}%`;
  }

  private syncStatsFooter(): void {
    const best = this.stats.bestGrade >= 0 ? `V${this.stats.bestGrade}` : '—';
    this.statsEl.textContent = `Sent: ${this.stats.sentIds.length}/${PROBLEMS.length}   Best Grade: ${best}   Custom Sets: ${this.stats.customCount}`;
  }

  private wallCmToCanvas(u: number, v: number): { x: number; y: number } {
    const padX = 28;
    const padY = 24;
    const drawW = this.canvas.width - padX * 2;
    const drawH = this.canvas.height - padY * 2;
    return {
      x: padX + (u / WALL_W_CM) * drawW,
      y: padY + (1 - v / WALL_H_CM) * drawH,
    };
  }

  private eventToWallCm(e: MouseEvent): { u: number; v: number } {
    const rect = this.canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    const padX = 28;
    const padY = 24;
    const drawW = this.canvas.width - padX * 2;
    const drawH = this.canvas.height - padY * 2;
    return {
      u: Math.max(0, Math.min(WALL_W_CM, ((cx - padX) / drawW) * WALL_W_CM)),
      v: Math.max(0, Math.min(WALL_H_CM, (1 - (cy - padY) / drawH) * WALL_H_CM)),
    };
  }

  private renderCanvas(): void {
    const c = this.ctx2d;
    const W = this.canvas.width;
    const H = this.canvas.height;
    c.clearRect(0, 0, W, H);

    // Real NUSCC USC Level 3 diagonal tri-color spray wall surface (birch #DCD8CE, NUS Orange #EA6A1F, NUS Navy #0D3B7A)
    c.fillStyle = '#141922';
    c.fillRect(0, 0, W, H);

    const padX = 28;
    const padY = 24;
    const drawW = W - padX * 2;
    const drawH = H - padY * 2;

    // Level 4 mezzanine vertical picket railing along top margin (matching real photos)
    c.strokeStyle = 'rgba(200, 206, 218, 0.28)';
    c.lineWidth = 1.5;
    for (let rx = padX + 6; rx < padX + drawW; rx += 11) {
      c.beginPath();
      c.moveTo(rx, 4);
      c.lineTo(rx, padY);
      c.stroke();
    }

    c.save();
    c.beginPath();
    c.rect(padX, padY, drawW, drawH);
    c.clip();

    // Base warm scuffed birch plywood
    c.fillStyle = '#dad6cc';
    c.fillRect(padX, padY, drawW, drawH);

    // Lower rubber-scuffed birch floor band
    c.fillStyle = 'rgba(130, 124, 114, 0.34)';
    c.fillRect(padX, padY + drawH * 0.72, drawW, drawH * 0.28);

    // Bold diagonal NUS Orange band (matching real USC Level 3 photos)
    c.fillStyle = '#ea6a1f';
    c.beginPath();
    c.moveTo(padX, padY + drawH * 0.22);
    c.lineTo(padX + drawW, padY + drawH * 0.78);
    c.lineTo(padX + drawW, padY + drawH * 1.04);
    c.lineTo(padX, padY + drawH * 0.56);
    c.closePath();
    c.fill();

    // Bold diagonal NUS Royal Navy Blue band above the orange
    c.fillStyle = '#0d3b7a';
    c.beginPath();
    c.moveTo(padX, padY - drawH * 0.04);
    c.lineTo(padX + drawW * 0.38, padY);
    c.lineTo(padX + drawW, padY + drawH * 0.48);
    c.lineTo(padX + drawW, padY + drawH * 0.78);
    c.lineTo(padX, padY + drawH * 0.22);
    c.closePath();
    c.fill();

    // Subtle plywood panel seams + 200 mm T-nut bolt dot grid
    c.strokeStyle = 'rgba(20, 18, 16, 0.24)';
    c.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = padX + (drawW * i) / 4;
      c.beginPath();
      c.moveTo(gx, padY);
      c.lineTo(gx, padY + drawH);
      c.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const gy = padY + (drawH * j) / 4;
      c.beginPath();
      c.moveTo(padX, gy);
      c.lineTo(padX + drawW, gy);
      c.stroke();
    }
    c.fillStyle = 'rgba(18, 22, 28, 0.26)';
    for (let tx = padX + 14; tx < padX + drawW - 6; tx += 22) {
      for (let ty = padY + 14; ty < padY + drawH - 6; ty += 22) {
        c.fillRect(tx - 0.8, ty - 0.8, 1.6, 1.6);
      }
    }

    // Subtle geometric volume silhouettes (matching the grey/olive pyramids in the real photos)
    c.fillStyle = 'rgba(72, 78, 86, 0.32)';
    c.beginPath();
    c.moveTo(padX + drawW * 0.24, padY + drawH * 0.42);
    c.lineTo(padX + drawW * 0.36, padY + drawH * 0.57);
    c.lineTo(padX + drawW * 0.19, padY + drawH * 0.59);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(padX + drawW * 0.74, padY + drawH * 0.28);
    c.lineTo(padX + drawW * 0.86, padY + drawH * 0.44);
    c.lineTo(padX + drawW * 0.67, padY + drawH * 0.46);
    c.closePath();
    c.fill();

    // Subtle background spray-wall ghost holds so it reads unmistakably as NUSCC's dense spray wall
    const rand = mulberry32(99123);
    for (let i = 0; i < 64; i++) {
      const bu = 18 + rand() * (WALL_W_CM - 36);
      const bv = 26 + rand() * (WALL_H_CM - 52);
      const bp = this.wallCmToCanvas(bu, bv);
      c.fillStyle = 'rgba(18, 22, 28, 0.18)';
      c.beginPath();
      c.arc(bp.x, bp.y, 4 + rand() * 4, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // Black vinyl crash mat strip along bottom edge
    c.fillStyle = '#1b1e25';
    c.fillRect(padX, padY + drawH, drawW, H - (padY + drawH) - 4);

    // Topout Reach Arcs (solid = static reach, dashed = dyno reach)
    const scalePx = drawW / WALL_W_CM;
    const anchor =
      this.tab === 'climb'
        ? this.activeLimb === 'lh'
          ? this.limbs.rh
          : this.activeLimb === 'rh'
            ? this.limbs.lh
            : this.limbs[this.activeLimb]
        : this.customHolds[this.customHolds.length - 1];
    if (anchor) {
      const ap = this.wallCmToCanvas(anchor.u, anchor.v);
      c.save();
      c.beginPath();
      c.rect(padX, padY, drawW, drawH);
      c.clip();
      c.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      c.lineWidth = 1.5;
      c.setLineDash([]);
      c.beginPath();
      c.arc(ap.x, ap.y, STATIC_REACH_CM * scalePx, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      c.setLineDash([6, 5]);
      c.beginPath();
      c.arc(ap.x, ap.y, DYNO_REACH_CM * scalePx, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Draw active problem holds
    const holds = this.getCurrentHolds();
    for (const hold of holds) {
      const pt = this.wallCmToCanvas(hold.u, hold.v);
      c.save();
      c.translate(pt.x, pt.y);
      c.rotate(hold.rot);

      // Start / Finish tape strips
      if (hold.role === 'start' || hold.role === 'finish') {
        c.fillStyle = hold.role === 'finish' ? '#ffffff' : '#facc15';
        c.fillRect(-14, 10, 28, 4);
      }

      // Hold body by authentic Topout shape
      c.fillStyle = hold.color;
      c.strokeStyle = 'rgba(12, 16, 24, 0.72)';
      c.lineWidth = 2;
      c.beginPath();
      if (hold.type === 'jug') {
        c.roundRect(-14, -8, 28, 16, 7);
      } else if (hold.type === 'edge') {
        c.roundRect(-13, -5, 26, 10, 3);
      } else if (hold.type === 'crimp') {
        c.roundRect(-11, -3.5, 22, 7, 2);
      } else if (hold.type === 'sloper') {
        c.ellipse(0, 0, 14, 11, 0, 0, Math.PI * 2);
      } else if (hold.type === 'pinch') {
        c.roundRect(-6, -13, 12, 26, 4);
      } else if (hold.type === 'pocket') {
        c.arc(0, 0, 10, 0, Math.PI * 2);
      } else {
        c.roundRect(-6, -4, 12, 8, 2);
      }
      c.fill();
      c.stroke();

      if (hold.type === 'pocket') {
        c.fillStyle = 'rgba(12, 16, 24, 0.65)';
        c.beginPath();
        c.arc(-3, 0, 2.3, 0, Math.PI * 2);
        c.arc(3, 0, 2.3, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      if (hold.role === 'start' || hold.role === 'finish') {
        c.fillStyle = '#0f172a';
        c.font = '700 9px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(hold.role === 'finish' ? 'TOP' : 'START', pt.x, pt.y + 24);
      }
    }

    // Draw articulated climber figure in Climb mode
    if (this.tab === 'climb' && this.climbedState !== 'fell') {
      const lh = this.wallCmToCanvas(this.limbs.lh.u, this.limbs.lh.v);
      const rh = this.wallCmToCanvas(this.limbs.rh.u, this.limbs.rh.v);
      const lf = this.wallCmToCanvas(this.limbs.lf.u, this.limbs.lf.v);
      const rf = this.wallCmToCanvas(this.limbs.rf.u, this.limbs.rf.v);
      const shoulder = { x: (lh.x + rh.x) * 0.5, y: Math.min(H - 60, (lh.y + rh.y) * 0.5 + 34) };
      const hip = { x: (shoulder.x + (lf.x + rf.x) * 0.5) * 0.5, y: Math.min(H - 36, shoulder.y + 42) };

      c.lineCap = 'round';
      c.strokeStyle = '#111827';
      c.lineWidth = 6;
      // Torso
      c.beginPath();
      c.moveTo(shoulder.x, shoulder.y);
      c.lineTo(hip.x, hip.y);
      c.stroke();

      // Limbs
      const drawLimb = (from: { x: number; y: number }, to: { x: number; y: number }, id: LimbId) => {
        const active = this.activeLimb === id;
        c.strokeStyle = active ? '#fbbf24' : '#f8fafc';
        c.lineWidth = active ? 5 : 4;
        c.beginPath();
        c.moveTo(from.x, from.y);
        c.lineTo(to.x, to.y);
        c.stroke();
        c.fillStyle = active ? '#fbbf24' : '#111827';
        c.beginPath();
        c.arc(to.x, to.y, active ? 6 : 4.5, 0, Math.PI * 2);
        c.fill();
      };
      drawLimb(shoulder, lh, 'lh');
      drawLimb(shoulder, rh, 'rh');
      drawLimb(hip, lf, 'lf');
      drawLimb(hip, rf, 'rf');

      // Head
      c.fillStyle = '#f8fafc';
      c.strokeStyle = '#111827';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(shoulder.x, shoulder.y - 14, 10, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }

    // Hover preview in Set mode
    if (this.tab === 'set' && this.hoverPos) {
      const hp = this.wallCmToCanvas(this.hoverPos.u, this.hoverPos.v);
      c.strokeStyle = '#fbbf24';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(hp.x, hp.y, 12, 0, Math.PI * 2);
      c.stroke();
    }

    // Chalk specks
    for (let i = this.canvasChalk.length - 1; i >= 0; i--) {
      const p = this.canvasChalk[i];
      p.life -= 0.08;
      p.x += p.vx * 0.05;
      p.y += p.vy * 0.05;
      if (p.life <= 0) {
        this.canvasChalk.splice(i, 1);
      } else {
        c.fillStyle = `rgba(255,255,255,${p.life * 0.7})`;
        c.beginPath();
        c.arc(p.x, p.y, 3.5 * p.life, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Update ticker
    this.tickerEl.textContent = this.moveTicker;
    this.tickerEl.dataset.tone = this.moveGradeTone;
  }
}
