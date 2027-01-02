import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import { Bodies, P, palette, POSE, type Palette } from './npc-body.ts';
import {
  ANIMAL_CHATS,
  CAST,
  CROWD_BARKS,
  DEFAULT_RESIDENT_CHOICES,
  GRID,
  GRID_CELL,
  PASSER_CHATS,
  WEAR,
  type DialogueChoice,
  type Errand,
  type Idle,
  type NpcSpec,
} from './npc-cast.ts';
import { readStats, writeStats } from './stats.ts';
import type { Walk } from '../map/engine/walk.ts';

interface Ground {
  people: Record<string, { x: number; z: number; y: number; cells: string }>;
  paths: number[][];
}
/** What the player is doing, read once a frame. */
export interface Me {
  /** Eye position while walking, camera position while flying. */
  pos: THREE.Vector3;
  cam: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  biking: boolean;
  flying: boolean;
  grounded: boolean;
  form?: 'student' | 'cat' | 'chicken';
  /** Active boombox dance spot: nearby residents & walkers break into dance. */
  danceAt?: { x: number; z: number } | null;
}
export interface Tracked {
  /** Says what to look for, e.g. "LT 27". */
  label: string;
  x: number;
  z: number;
  near: number;
}
/** none, asked, been there, finished */
type ErrandStep = 0 | 1 | 2 | 3;
type BarkKind = 'notice' | 'idle' | 'bike' | 'bell' | 'fly' | 'jump' | 'bye';

const DRAW = 90,
  ANIMATE = 45,
  REACH = 3.2,
  HALF = GRID / 2,
  TAU = Math.PI * 2;

const wrap = (a: number) => a - Math.round(a / TAU) * TAU;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Anyone on two feet: where they are, how they stand, and what they were last heard saying. */
class Actor {
  x = 0;
  y = 0;
  z = 0;
  facing = 0;
  speed = 0;
  gait = Math.random() * TAU;
  clock = Math.random() * 100;
  hop = 0;
  cheer = 0;
  wave = 0;
  bounce = 0;
  startle = 0;
  /** Weight of looking at the player, and how far up the look goes. */
  watch = 0;
  readonly pose = new Float32Array(POSE);
  readonly want = new Float32Array(POSE);
  barkAt = -99;
  busy = false;
  voice = Math.random();
  pal: Palette;
  constructor(pal: Palette) {
    this.pal = pal;
  }
}

class Resident extends Actor {
  home = { x: 0, y: 0, z: 0 };
  /** Cells that can be reached without meeting a wall, a road or a drop (tools/people-ground.ts). */
  cells: Uint8Array;
  liveGround = false;
  ready = false;
  route: number[] = [];
  routeAge = 0;
  follow = 0;
  /** Seconds until the next dash, or how many times it will still run from you. */
  next = 3;
  dashes = 2;
  noticed = false;
  idleBark = 6 + Math.random() * 10;
  readonly spec: NpcSpec;
  constructor(spec: NpcSpec, g: Ground['people'][string] | undefined) {
    super(palette(spec.look));
    this.spec = spec;
    // The same person always sounds the same.
    this.voice = ([...spec.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 97) / 96;
    if (g) {
      this.home = { x: g.x, y: g.y, z: g.z };
      this.x = g.x;
      this.y = g.y;
      this.z = g.z;
      this.cells = Uint8Array.from(atob(g.cells), (c) => c.charCodeAt(0));
    } else {
      this.liveGround = true;
      this.home = { x: spec.x, y: spec.y ?? 16, z: spec.z };
      this.x = spec.x;
      this.y = spec.y ?? 16;
      this.z = spec.z;
      this.cells = new Uint8Array(Math.ceil((GRID * GRID) / 8));
    }
    this.facing = spec.yaw;
  }
  cell(x: number, z: number) {
    const i = Math.round((x - this.home.x) / GRID_CELL) + HALF,
      j = Math.round((z - this.home.z) / GRID_CELL) + HALF;
    return i < 0 || j < 0 || i >= GRID || j >= GRID ? -1 : j * GRID + i;
  }
  free(k: number) {
    return k >= 0 && (this.cells[k >> 3] & (1 << (k & 7))) !== 0;
  }
  cx(k: number) {
    return this.home.x + ((k % GRID) - HALF) * GRID_CELL;
  }
  cz(k: number) {
    return this.home.z + (Math.floor(k / GRID) - HALF) * GRID_CELL;
  }
}

class Walker extends Actor {
  path: number[] = [];
  /** Point of the path being walked to, and which way along it. */
  at = 0;
  dir = 1;
  pace = 1.3;
  rest = 0;
  live = false;
}

/** A plate of text above someone's head. One canvas each, repainted only when the words change. */
class Plate {
  readonly sprite: THREE.Sprite;
  owner: Actor | null = null;
  left = 0;
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private text = '';
  private lift: number;
  private bubble: boolean;
  constructor(bubble: boolean, lift: number) {
    this.bubble = bubble;
    this.lift = lift;
    this.canvas.width = 640;
    this.canvas.height = 128;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false;
    this.tex.minFilter = THREE.LinearFilter;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    this.sprite.renderOrder = 4;
    this.sprite.visible = false;
  }
  say(owner: Actor, text: string, seconds: number) {
    this.owner = owner;
    this.left = seconds;
    if (text === this.text) return;
    this.text = text;
    const c = this.canvas.getContext('2d')!,
      size = this.bubble ? 38 : 34;
    c.clearRect(0, 0, 640, 128);
    c.font = `500 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    const w = Math.min(636, c.measureText(text).width + 40),
      x = (640 - w) / 2;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.roundRect(x, 24, w, 68, 24);
    c.fill();
    if (this.bubble) {
      c.beginPath();
      c.moveTo(306, 91);
      c.lineTo(334, 91);
      c.lineTo(320, 110);
      c.fill();
    }
    c.fillStyle = '#1d2433';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 320, 59, 600);
    this.tex.needsUpdate = true;
  }
  update(dt: number, cam: THREE.Vector3) {
    this.left -= dt;
    const o = this.owner;
    this.sprite.visible = !!o && this.left > 0;
    if (!o || this.left <= 0) {
      this.owner = null;
      return;
    }
    // Readable from a few metres away and never filling the screen up close.
    const d = Math.hypot(cam.x - o.x, cam.y - o.y - 1.5, cam.z - o.z),
      k = clamp(d * 0.42, 1.5, 7);
    this.sprite.scale.set(k, k / 5, 1);
    this.sprite.position.set(o.x, o.y + o.hop + this.lift * o.pal.scale + k * 0.07, o.z);
    this.sprite.material.opacity = Math.min(1, this.left / 0.25);
  }
  dispose() {
    this.tex.dispose();
    this.sprite.material.dispose();
  }
}

/** Interactive dialogue box with typewriter reveal, reply choices (1/2/3 or click), and close button. */
class Talk {
  private el = document.createElement('div');
  private who = document.createElement('p');
  private spot = document.createElement('span');
  private line = document.createElement('p');
  private choicesEl = document.createElement('div');
  private foot = document.createElement('p');
  private fullText = '';
  private shownChars = 0;
  private typing = false;
  private hasChoices = false;
  private phone = matchMedia('(pointer: coarse)').matches;
  private onPick: (idx: number) => void;
  private onClose: () => void;
  private onKey: (e: KeyboardEvent) => void;

  constructor(next: () => void, onPick: (idx: number) => void, onClose: () => void) {
    this.onPick = onPick;
    this.onClose = onClose;
    this.el.id = 'talk';
    this.el.dataset.ui = '';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-live', 'polite');
    this.el.hidden = true;

    const head = document.createElement('div');
    head.className = 'talk-head';
    const ident = document.createElement('div');
    ident.className = 'talk-ident';
    this.who.className = 'talk-who';
    this.spot.className = 'talk-spot';
    ident.append(this.who, this.spot);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'talk-close';
    closeBtn.setAttribute('aria-label', 'Close dialogue');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    head.append(ident, closeBtn);
    this.line.className = 'talk-line';
    this.choicesEl.className = 'talk-choices';
    this.choicesEl.hidden = true;
    this.foot.className = 'talk-foot';
    this.el.append(head, this.line, this.choicesEl, this.foot);

    this.el.addEventListener('click', () => {
      if (this.typing) {
        this.finishTyping();
        return;
      }
      if (!this.hasChoices) next();
    });

    this.onKey = (e: KeyboardEvent) => {
      if (this.el.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) {
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        this.onClose();
        return;
      }
      if (this.hasChoices && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
        const idx = Number(e.code.slice(5)) - 1;
        if (idx >= 0 && idx < this.choicesEl.children.length) {
          e.preventDefault();
          this.onPick(idx);
        }
      }
    };
    window.addEventListener('keydown', this.onKey);
    document.body.append(this.el);
  }

  get isTyping(): boolean {
    return this.typing;
  }

  finishTyping(): void {
    if (!this.typing) return;
    this.typing = false;
    this.shownChars = this.fullText.length;
    this.line.textContent = this.fullText;
  }

  step(dt: number): boolean {
    if (!this.typing || this.el.hidden) return false;
    this.shownChars = Math.min(this.fullText.length, this.shownChars + dt * 88);
    this.line.textContent = this.fullText.slice(0, Math.floor(this.shownChars));
    if (this.shownChars >= this.fullText.length) {
      this.typing = false;
    }
    return this.typing;
  }

  show(who: string, spot: string, line: string, choices: readonly DialogueChoice[] | undefined, hasNext: boolean) {
    this.who.textContent = who;
    this.spot.textContent = spot;
    this.spot.hidden = !spot;
    this.fullText = line;
    this.shownChars = 0;
    this.typing = line.length > 0;
    this.line.textContent = '';

    this.choicesEl.innerHTML = '';
    const activeChoices = !hasNext && choices && choices.length > 0 ? choices : undefined;
    this.hasChoices = !!activeChoices;
    this.choicesEl.hidden = !activeChoices;
    if (activeChoices) {
      activeChoices.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'talk-choice';
        const kbd = document.createElement('kbd');
        kbd.textContent = String(idx + 1);
        const span = document.createElement('span');
        span.textContent = choice.label;
        btn.append(kbd, span);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onPick(idx);
        });
        this.choicesEl.append(btn);
      });
      this.foot.textContent = this.phone ? 'Tap a reply' : `Pick a reply (1–${activeChoices.length}) or Esc to close`;
    } else {
      this.foot.textContent = this.phone
        ? hasNext
          ? 'Tap for next'
          : 'Tap to close'
        : hasNext
          ? 'Press E or click for next'
          : 'Press E or click to close';
    }
    this.el.hidden = false;
  }

  hide() {
    this.el.hidden = true;
    this.typing = false;
    this.hasChoices = false;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    this.el.remove();
  }
}

const TOPS = ['#c8463c', '#2f8fb8', '#f2b632', '#6c7078', '#f0ede4', '#3f9c6b', '#20242e', '#8c5fa8', '#e4888f', '#7a9cc6'],
  SKINS = ['#f0c9a6', '#e3b691', '#c99a6b', '#a8703f', '#8f5b38', '#6f4529'],
  HAIRS = ['#1b1716', '#2c2422', '#4a342a', '#6b4a34'],
  PANTS = ['#2e343f', '#3b4a63', '#5a6d8c', '#6b5a4b', '#d8cfbc', '#1f2530'];
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function passerBy(): Palette {
  let wear: number = WEAR.human;
  if (Math.random() < 0.6) wear |= WEAR.backpack;
  if (Math.random() < 0.55) wear |= WEAR.trousers;
  else if (Math.random() < 0.3) wear |= WEAR.skirt;
  const head = Math.random();
  wear |= head < 0.35 ? WEAR.longHair : head < 0.47 ? WEAR.tudung : head < 0.58 ? WEAR.cap : head < 0.68 ? WEAR.bun : 0;
  if (Math.random() < 0.3) wear |= WEAR.glasses;
  if (Math.random() < 0.15) wear |= WEAR.cup;
  return palette({
    skin: pick(SKINS),
    hair: pick(HAIRS),
    top: pick(TOPS),
    accent: pick(TOPS),
    pants: pick(PANTS),
    shoes: pick(['#ede9e0', '#30333a', '#c8463c']),
    extra: pick(['#3f434a', '#4d7ea8', '#8a5a33', '#2f6b52', '#c8463c']),
    wear,
    scale: 0.94 + Math.random() * 0.1,
  });
}

export class People {
  /** Something worth pointing the way to: the next step of a favour, or null when there is nothing left to find. */
  onTrack?: (t: Tracked | null) => void;
  /** Short news for the toast, such as arriving where a favour sent you. */
  onNews?: (text: string) => void;
  /** Somebody spoke: how their voice sits from 0 to 1, what they said, and how many metres away. */
  onVoice?: (voice: number, words: string, far: number) => void;
  /** Somebody was talked to, whether or not for the first time. */
  onMeet?: (id: string) => void;
  /** Fired when a conversation wraps up or a favour finishes so the game can award credits, combos & banter. */
  onChatReward?: (who: string, firstTime: boolean, isErrandDone: boolean) => void;
  /** Optional storyline chapter hook checked before default resident dialogue. */
  storyBeatFor?: (residentId: string) => {
    title: string;
    stepLabel: string;
    lines: readonly string[];
    choices?: readonly DialogueChoice[];
    onComplete: () => void;
  } | null;
  /** Optional check to highlight residents who have a storyline beat waiting. */
  hasStoryBeat?: (residentId: string) => boolean;
  /** Fired when background cast data finishes loading so the renderer draws people immediately. */
  onWake?: () => void;
  /** An animation needs frames even though the camera is still. */
  active = false;
  near: { name: string; dist: number } | null = null;

  private root = new THREE.Group();
  private bodies: Bodies;
  private residents: Resident[] = [];
  private walkers: Walker[] = [];
  private byId = new Map<string, Resident>();
  private paths: { p: number[]; x0: number; z0: number; x1: number; z1: number }[] = [];
  private nearPaths: number[][] = [];
  private pathsAt = new THREE.Vector3(1e9, 0, 0);
  private name = new Plate(false, 1.86);
  private barks = [new Plate(true, 2.05), new Plate(true, 2.05)];
  private box: Talk;
  private talk: {
    who: Actor;
    speaker: string;
    spot: string;
    lines: readonly string[];
    i: number;
    choices?: readonly DialogueChoice[];
    then?: () => void;
  } | null = null;
  private nearest: Resident | null = null;
  private nearestWalker: Walker | null = null;
  private nearestWalkerDist = Infinity;
  private metWalkers = new WeakSet<Walker>();
  private lastPasserIdx = -1;
  private lastForm: 'student' | 'cat' | 'chicken' = 'student';
  private met: Record<string, number>;
  private steps: Record<string, ErrandStep>;
  private time = 0;
  private spawnIn = 0;
  private shown = true;
  private lastY = 0;
  /** Where the player stands, for how loud a voice is. */
  private ear = { x: 0, z: 0 };
  private prev = new Int16Array(GRID * GRID);
  private queue = new Int16Array(GRID * GRID);
  private posCache: { x: number; z: number; name: string }[] = [];

  private scene: THREE.Scene;
  private walk: Walk;
  private metCats: () => ReadonlySet<string>;
  private catAt: (id: string) => { name: string; x: number; z: number } | undefined;
  private crowd: number;
  private maxWalkers: number;

  constructor(scene: THREE.Scene, walk: Walk, metCats: People['metCats'], catAt: People['catAt'], crowd: number) {
    this.scene = scene;
    this.walk = walk;
    this.metCats = metCats;
    this.catAt = catAt;
    this.crowd = crowd;
    this.maxWalkers = crowd;
    this.bodies = new Bodies(CAST.length + crowd);
    this.box = new Talk(
      () => this.advance(),
      (idx) => this.pickChoice(idx),
      () => this.close(),
    );
    this.root.add(this.bodies.group, this.name.sprite, ...this.barks.map((b) => b.sprite));
    scene.add(this.root);
    const saved = readStats().people as { met?: Record<string, number>; errands?: Record<string, ErrandStep> } | undefined;
    this.met = { ...saved?.met };
    this.steps = { ...saved?.errands };
    void import('./people-ground.json').then(({ default: g }) => this.populate(g as unknown as Ground));
  }

  private populate(g: Ground) {
    for (const spec of CAST) {
      const r = new Resident(spec, g.people[spec.id]);
      this.residents.push(r);
      this.byId.set(spec.id, r);
    }
    this.placePlant();
    this.paths = g.paths.map((p) => {
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      for (let i = 0; i < p.length; i += 3) {
        x0 = Math.min(x0, p[i]);
        x1 = Math.max(x1, p[i]);
        z0 = Math.min(z0, p[i + 1]);
        z1 = Math.max(z1, p[i + 1]);
      }
      return { p, x0, z0, x1, z1 };
    });
    for (let i = 0; i < this.crowd; i++) this.walkers.push(new Walker(passerBy()));
    // Pick up a favour left half done last time.
    for (const r of this.residents) if (this.step(r) === 1 || this.step(r) === 2) this.track(r);
    this.onWake?.();
  }

  /** People you have talked to, for the campus map. */
  get acquaintances(): { id: string; name: string; spot: string; x: number; z: number }[] {
    return this.residents
      .filter((r) => r.spec.id in this.met)
      .map((r) => ({ id: r.spec.id, name: r.spec.name, spot: r.spec.spot, x: r.x, z: r.z }));
  }
  /** Current positions of active residents, for the live minimap. */
  getPositions(): readonly { x: number; z: number; name: string }[] {
    const n = this.residents.length;
    const cache = this.posCache;
    for (let i = 0; i < n; i++) {
      const r = this.residents[i];
      const existing = cache[i];
      if (existing) {
        existing.x = r.x;
        existing.z = r.z;
        existing.name = r.spec.name;
      } else {
        cache[i] = { x: r.x, z: r.z, name: r.spec.name };
      }
    }
    cache.length = n;
    return cache;
  }
  /** Look up a named resident's live position and spot (for storyline tracking). */
  getResidentPos(id: string): { x: number; z: number; name: string; spot: string } | null {
    const r = this.byId.get(id);
    if (r) return { x: r.x, z: r.z, name: r.spec.name, spot: r.spec.spot };
    const spec = CAST.find((c) => c.id === id);
    return spec ? { x: spec.x, z: spec.z, name: spec.name, spot: spec.spot } : null;
  }

  /** Cap roaming passer-by respawns on slower devices without popping already-visible walkers. */
  setLowPower(low: boolean): void {
    this.maxWalkers = low ? Math.min(this.crowd, Math.max(4, Math.ceil(this.crowd * 0.5))) : this.crowd;
  }
  get talking() {
    return this.talk !== null;
  }
  /** Words for the action button while a conversation is open. */
  get prompt(): string {
    if (this.talk) {
      if (this.box.isTyping) return 'Next';
      if (this.talk.i < this.talk.lines.length - 1) return 'Next';
      if (this.talk.choices?.length) return 'Reply';
      return 'Close';
    }
    if (this.nearest && this.hasStoryBeat?.(this.nearest.spec.id)) {
      return `Story: ${this.nearest.spec.name}`;
    }
    return this.near ? `Talk to ${this.near.name}` : '';
  }

  // Favours

  private step(r: Resident): ErrandStep {
    return this.steps[r.spec.id] ?? 0;
  }
  private setStep(r: Resident, s: ErrandStep) {
    this.steps[r.spec.id] = s;
    this.save();
    this.track(s === 3 ? this.residents.find((o) => this.step(o) === 1 || this.step(o) === 2) : r);
  }
  private save() {
    writeStats({ people: { met: this.met, errands: this.steps } });
  }
  private goalAt(e: Errand): Tracked | null {
    const g = e.goal;
    if (g.to === 'place') return { label: g.name, x: g.x, z: g.z, near: g.within };
    if (g.to === 'npc') {
      const r = this.byId.get(g.id)!;
      return { label: r.spec.name, x: r.x, z: r.z, near: 4 };
    }
    const c = this.catAt(g.id);
    return c ? { label: c.name, x: c.x, z: c.z, near: 4 } : null;
  }
  private track(giver: Resident | undefined) {
    if (!giver) this.onTrack?.(null);
    else if (this.step(giver) === 1) this.onTrack?.(this.goalAt(giver.spec.errand!));
    else this.onTrack?.({ label: giver.spec.name, x: giver.home.x, z: giver.home.z, near: 4 });
  }
  /** Places and cats finish by themselves. People finish when you talk to them. */
  private checkErrands(me: Me) {
    for (const r of this.residents) {
      const e = r.spec.errand;
      if (!e || this.step(r) !== 1 || e.goal.to === 'npc') continue;
      const at = this.goalAt(e);
      if (!at || Math.hypot(me.pos.x - at.x, me.pos.z - at.z) > at.near || me.flying) continue;
      if (e.goal.to === 'cat' && !this.metCats().has(e.goal.id)) continue;
      this.setStep(r, 2);
      this.onNews?.(e.goal.to === 'cat' ? `${at.label} says hello. Tell ${r.spec.name}.` : `You found ${at.label}. Tell ${r.spec.name}.`);
    }
  }
  /** The Experiment goes home to Dr Oops once somebody has found it. */
  private placePlant() {
    const plant = this.byId.get('plant'),
      oops = this.byId.get('oops');
    if (!plant || !oops || this.step(oops) !== 3) return;
    plant.cells = oops.cells;
    plant.home = oops.home;
    let best = oops.cell(oops.home.x, oops.home.z);
    for (let k = 0; k < GRID * GRID; k++) {
      const d = Math.hypot(plant.cx(k) - oops.home.x, plant.cz(k) - oops.home.z);
      if (oops.free(k) && d > 1.3 && d < 2.2) best = k;
    }
    plant.home = { x: plant.cx(best), y: oops.home.y, z: plant.cz(best) };
    // Its cells are counted from its own spot, so it stays put here.
    plant.cells = new Uint8Array(plant.cells.length);
    plant.x = plant.home.x;
    plant.y = plant.home.y;
    plant.z = plant.home.z;
    plant.ready = false;
    plant.dashes = 0;
    plant.route.length = 0;
  }

  // Talking

  /** Start or continue a conversation. False when nobody is close enough. */
  interact(): boolean {
    if (this.talk) {
      if (this.box.isTyping) {
        this.box.finishTyping();
        return true;
      }
      if (this.talk.i >= this.talk.lines.length - 1 && this.talk.choices?.length) {
        this.pickChoice(0);
        return true;
      }
      this.advance();
      return true;
    }
    const r = this.nearest;
    if (r) {
      const id = r.spec.id;
      const beat = this.storyBeatFor?.(id);
      if (beat) {
        this.meet(r, false);
        this.open(r, r.spec.name, `${beat.title} (${beat.stepLabel})`, beat.lines, beat.choices, () => {
          r.cheer = 2.5;
          beat.onComplete();
        });
        return true;
      }
      const from = this.residents.find((o) => this.step(o) === 1 && o.spec.errand!.goal.to === 'npc' && (o.spec.errand!.goal as { id: string }).id === id),
        e = r.spec.errand,
        mine = this.step(r);
      if (from) {
        const target = from.spec.errand!;
        this.meet(r, false);
        const finishesNow = !target.done;
        this.open(r, r.spec.name, r.spec.spot, target.there!, undefined, () => {
          this.setStep(from, target.done ? 2 : 3);
          r.cheer = 2.5;
          this.onChatReward?.(r.spec.name, false, finishesNow);
        });
      } else if (e && mine === 1) {
        this.track(r);
        this.open(r, r.spec.name, r.spec.spot, e.waiting, r.spec.choices ?? DEFAULT_RESIDENT_CHOICES, () => {
          this.onChatReward?.(r.spec.name, false, false);
        });
      } else if (e && mine === 2) {
        this.open(r, r.spec.name, r.spec.spot, e.done!, undefined, () => {
          this.setStep(r, 3);
          r.cheer = 3.5;
          if (id === 'oops') this.placePlant();
          this.onChatReward?.(r.spec.name, false, true);
        });
      } else {
        const visit = this.meet(r, true),
          lines = r.spec.visits[Math.min(visit, r.spec.visits.length - 1)],
          ask = e && mine === 0,
          choices = r.spec.choices ?? DEFAULT_RESIDENT_CHOICES;
        this.open(r, r.spec.name, r.spec.spot, ask ? [...lines, ...e.ask] : lines, choices, () => {
          if (ask) this.setStep(r, 1);
          if (r.spec.followsAfter === visit) r.follow = 26;
          this.onChatReward?.(r.spec.name, visit === 0, false);
        });
      }
      return true;
    }
    const w = this.nearestWalker;
    if (w && w.live) {
      const firstTime = !this.metWalkers.has(w);
      this.metWalkers.add(w);
      let chat;
      if (this.lastForm === 'cat' || this.lastForm === 'chicken') {
        chat = pick(ANIMAL_CHATS[this.lastForm]);
      } else {
        let idx = Math.floor(Math.random() * PASSER_CHATS.length);
        if (PASSER_CHATS.length > 1 && idx === this.lastPasserIdx) idx = (idx + 1) % PASSER_CHATS.length;
        this.lastPasserIdx = idx;
        chat = PASSER_CHATS[idx];
      }
      w.rest = Math.max(w.rest, 3.0);
      w.wave = 1.2;
      this.open(w, 'NUS Student', 'Campus Passer-by', chat.opener, chat.choices, () => {
        this.onChatReward?.('NUS Student', firstTime, false);
      });
      return true;
    }
    return false;
  }
  /** Counts a visit and returns how many came before it. Meeting someone on another's favour is not a visit. */
  private meet(r: Resident, visit: boolean): number {
    const id = r.spec.id,
      before = this.met[id] ?? 0;
    this.met[id] = visit ? before + 1 : before;
    this.save();
    this.onMeet?.(id);
    return before;
  }
  private open(
    who: Actor,
    speaker: string,
    spot: string,
    lines: readonly string[],
    choices?: readonly DialogueChoice[],
    then?: () => void,
  ) {
    this.talk = { who, speaker, spot, lines, i: 0, choices, then };
    if (who instanceof Resident) {
      who.route.length = 0;
      who.follow = 0;
    }
    who.wave = 0;
    for (const b of this.barks) if (b.owner === who) b.left = 0;
    this.box.show(speaker, spot, lines[0], choices, lines.length > 1);
    this.onVoice?.(who.voice, lines[0], 0);
    this.active = true;
  }
  private pickChoice(idx: number) {
    const t = this.talk;
    if (!t || !t.choices || idx < 0 || idx >= t.choices.length) return;
    const choice = t.choices[idx];
    if (choice.reaction === 'cheer') t.who.cheer = 2.0;
    else if (choice.reaction === 'wave') t.who.wave = 2.0;
    else if (choice.reaction === 'hop') t.who.bounce = 0.7;
    t.lines = choice.reply;
    t.i = 0;
    t.choices = undefined;
    this.box.show(t.speaker, t.spot, t.lines[0], undefined, t.lines.length > 1);
    this.onVoice?.(t.who.voice, t.lines[0], 0);
    this.active = true;
  }
  private advance() {
    const t = this.talk;
    if (!t) return;
    if (this.box.isTyping) {
      this.box.finishTyping();
      return;
    }
    if (++t.i < t.lines.length) {
      this.box.show(t.speaker, t.spot, t.lines[t.i], t.choices, t.i < t.lines.length - 1);
      this.onVoice?.(t.who.voice, t.lines[t.i], 0);
      this.active = true;
    } else this.close();
  }
  /** Ends the conversation. What was agreed still counts if you walk off early. */
  close() {
    const t = this.talk;
    if (!t) return;
    this.talk = null;
    this.box.hide();
    t.then?.();
  }

  // Noticing things

  private bark(a: Actor, text: string | undefined, wait = 8) {
    if (!text || this.time - a.barkAt < wait || this.talk) return;
    const plate = this.barks.find((b) => b.left <= 0) ?? (this.barks[0].left < this.barks[1].left ? this.barks[0] : this.barks[1]);
    if (plate.left > 1.2) return;
    a.barkAt = this.time;
    plate.say(a, text, 2 + text.length * 0.05);
    this.onVoice?.(a.voice, text, Math.hypot(a.x - this.ear.x, a.z - this.ear.z));
  }
  private hear(r: Resident, kind: BarkKind, wait?: number) {
    this.bark(r, r.spec.bark[kind], wait);
  }
  /** Ring a bell or sound a horn here, and people answer. */
  bell(at: THREE.Vector3) {
    for (const r of this.residents)
      if (Math.hypot(r.x - at.x, r.z - at.z) < 22 && Math.abs(r.y - at.y) < 8) {
        r.startle = 0.5;
        r.wave = 1.8;
        r.watch = 3;
        this.hear(r, 'bell', 2.5);
      }
    for (const w of this.walkers)
      if (w.live && Math.hypot(w.x - at.x, w.z - at.z) < 14) {
        w.wave = 1.6;
        w.watch = 2.5;
        w.rest = Math.max(w.rest, 1.8);
        this.bark(w, pick(CROWD_BARKS.bell), 6);
      }
  }

  // Getting about

  /** Shortest way over the reachable cells, as cells from the next one to the last. */
  private plan(r: Resident, tx: number, tz: number): boolean {
    const from = r.cell(r.x, r.z);
    let goal = r.cell(tx, tz);
    if (from < 0) return false;
    if (!r.free(goal)) {
      // The nearest reachable cell will do.
      let best = Infinity;
      for (let k = 0; k < GRID * GRID; k++) {
        if (!r.free(k)) continue;
        const d = (r.cx(k) - tx) ** 2 + (r.cz(k) - tz) ** 2;
        if (d < best) {
          best = d;
          goal = k;
        }
      }
    }
    r.route.length = 0;
    r.routeAge = 0;
    if (goal === from || goal < 0) return false;
    const { prev, queue } = this;
    prev.fill(-1);
    prev[goal] = goal;
    queue[0] = goal;
    let head = 0,
      tail = 1;
    while (head < tail && prev[from] < 0) {
      const k = queue[head++],
        i = k % GRID;
      for (let s = 0; s < 4; s++) {
        const n = s === 0 ? k + 1 : s === 1 ? k - 1 : s === 2 ? k + GRID : k - GRID;
        if ((s === 0 && i === GRID - 1) || (s === 1 && i === 0) || n < 0 || n >= GRID * GRID) continue;
        if (prev[n] >= 0 || !(r.free(n) || n === from)) continue;
        prev[n] = k;
        queue[tail++] = n;
      }
    }
    if (prev[from] < 0) return false;
    for (let k = prev[from]; ; k = prev[k]) {
      r.route.push(k);
      if (k === goal) break;
    }
    return true;
  }
  /** Can a body go straight from here to that cell over reachable cells only? */
  private straight(r: Resident, k: number): boolean {
    const dx = r.cx(k) - r.x,
      dz = r.cz(k) - r.z,
      n = Math.ceil(Math.hypot(dx, dz) / 0.3);
    for (let i = 1; i <= n; i++) if (!r.free(r.cell(r.x + (dx * i) / n, r.z + (dz * i) / n))) return false;
    return true;
  }
  /** Take one step along the planned route. True when it is used up. */
  private stride(r: Resident, speed: number, dt: number): boolean {
    while (r.route.length > 1 && this.straight(r, r.route[1])) r.route.shift();
    if (!r.route.length) {
      r.speed = 0;
      return true;
    }
    const k = r.route[0];
    if (this.go(r, r.cx(k), r.cz(k), speed, dt)) r.route.shift();
    return r.route.length === 0;
  }
  /** Walk towards a point. True on arrival. Walls and floor heights come from the baked campus. */
  private go(a: Actor, tx: number, tz: number, speed: number, dt: number): boolean {
    const dx = tx - a.x,
      dz = tz - a.z,
      d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const s = Math.min(d, speed * dt),
      m = this.walk.move(a.x, a.z, a.x + (dx / d) * s, a.z + (dz / d) * s, a.y);
    if (m.unloaded) return true;
    a.x = m.x;
    a.z = m.z;
    const f = this.walk.floor(a.x, a.z, m.y);
    // Smooth over kerbs and steps, but never leave the floor by more than a sole.
    if (f !== null) a.y = clamp(a.y + (f - a.y) * Math.min(1, dt * 14), f - 0.12, f + 0.12);
    a.speed = speed;
    this.turn(a, Math.atan2(dx, -dz), dt, 9);
    return d - s < 0.12;
  }
  private turn(a: Actor, yaw: number, dt: number, rate: number) {
    a.facing += wrap(yaw - a.facing) * (1 - Math.exp(-dt * rate));
  }

  // Every frame

  update(dt: number, me: Me) {
    this.time += dt;
    this.lastForm = me.form ?? 'student';
    this.near = this.nearest = this.nearestWalker = null;
    this.nearestWalkerDist = Infinity;
    this.active = this.box.step(dt);
    // Until the first shadow map exists there is nothing to light people with.
    if (!this.shown || !this.residents.length || !M.shared.uShadow0.value) return;
    this.bodies.start();
    this.ear.x = me.pos.x;
    this.ear.z = me.pos.z;
    const jumped = !me.flying && !me.grounded && this.lastY < me.pos.y - 0.01;
    this.lastY = me.pos.y;
    let best = Infinity;
    for (const r of this.residents) {
      const dx = me.pos.x - r.x,
        dz = me.pos.z - r.z,
        d = Math.hypot(dx, dz);
      if (d > DRAW + 40) continue;
      if (!r.ready) {
        if (!this.walk.loaded(r.x, r.z)) continue;
        const f = this.walk.surfaceBelow(
          r.x,
          r.z,
          r.liveGround ? (r.spec.y !== undefined ? r.spec.y + 0.6 : 240) : r.home.y + 0.6,
        );
        if (f === null) continue;
        const { y, fallback } = r.spec;
        if (y !== undefined && fallback && Math.abs(f - y) > 0.08 && r.home.x !== fallback.x) {
          r.home.x = r.x = fallback.x;
          r.home.z = r.z = fallback.z;
          continue;
        }
        r.y = r.home.y = f;
        r.ready = true;
      }
      const dancing =
        !!me.danceAt &&
        this.talk?.who !== r &&
        r.spec.idle !== 'plant' &&
        Math.hypot(r.x - me.danceAt.x, r.z - me.danceAt.z) < 16;
      if (dancing && me.danceAt) {
        r.speed = 0;
        this.turn(r, Math.atan2(me.danceAt.x - r.x, -(me.danceAt.z - r.z)), dt, 6);
      } else {
        this.live(r, dt, me, d, dx, dz, jumped);
      }
      if (!me.flying && d < best && d < (r.spec.reach ?? REACH) && Math.abs(me.pos.y - 1.6 - r.y) < 2.5) {
        best = d;
        this.nearest = r;
      }
      this.draw(r, dancing ? 'dance' : r.spec.idle, dt, me, d);
    }
    this.checkErrands(me);
    this.crowdStep(dt, me);
    if (this.talk) {
      const w = this.talk.who;
      if (me.flying || Math.hypot(me.pos.x - w.x, me.pos.z - w.z) > 6.5) this.close();
    }
    if (this.nearest) this.near = { name: this.nearest.spec.name, dist: best };
    else if (this.nearestWalker) this.near = { name: 'Student', dist: this.nearestWalkerDist };
    this.bodies.finish();
    if (this.nearest && !this.talk) this.name.say(this.nearest, this.nearest.spec.name, 0.5);
    else if (this.nearestWalker && !this.talk) this.name.say(this.nearestWalker, 'Student', 0.5);
    else if (this.talk) this.name.left = 0;
    this.name.update(dt, me.cam);
    for (const b of this.barks) {
      b.update(dt, me.cam);
      if (b.left > 0) {
        this.active = true;
        if (b.owner === this.name.owner) this.name.sprite.visible = false;
      }
    }
  }

  /** What one of the cast does next. */
  private live(r: Resident, dt: number, me: Me, d: number, dx: number, dz: number, jumped: boolean) {
    const talking = this.talk?.who === r,
      level = Math.abs(me.pos.y - r.y) < 5,
      s = r.spec,
      toMe = Math.atan2(dx, -dz);
    r.speed = 0;
    r.routeAge += dt;
    r.next -= dt;
    if (talking) {
      r.watch = 1;
      this.turn(r, toMe, dt, 7);
      return;
    }
    if (d < 26 && me.flying && me.pos.y > r.y + 4 && me.pos.y < r.y + 45) {
      r.watch = 1;
      this.hear(r, 'fly', 14);
    } else if (level && d < 9) {
      r.watch = 1;
      if (me.biking && me.speed > 6) {
        if (r.startle <= 0 && this.time - r.barkAt > 6) r.startle = 0.6;
        this.hear(r, 'bike', 9);
      } else if (jumped && s.bark.jump) {
        this.hear(r, 'jump', 5);
      } else if (!r.noticed) {
        this.hear(r, 'notice', 12);
        r.wave = 2;
      }
      r.noticed = true;
    } else if (d > 25) r.noticed = false;
    if (s.bark.idle && d < 30 && d > 6 && (r.idleBark -= dt) < 0) {
      r.idleBark = 14 + Math.random() * 12;
      this.hear(r, 'idle');
    }

    if (r.follow > 0) {
      r.follow -= dt;
      if (d > 2.4) {
        if (r.routeAge > 0.5 || !r.route.length) this.plan(r, me.pos.x, me.pos.z);
        this.stride(r, clamp(d * 0.9, 1.4, s.id === 'jock' ? 7 : 5), dt);
      } else r.route.length = 0;
      if (r.speed === 0) this.turn(r, toMe, dt, 5);
      if (r.follow <= 0 || d > 40) {
        r.follow = 0;
        r.wave = 2.5;
        this.hear(r, 'bye', 0);
        this.plan(r, r.home.x, r.home.z);
      }
      return;
    }
    if (s.moves === 'flee' && r.dashes > 0 && level && !me.flying && d < 7 && !r.route.length) {
      // Run to the reachable cell that puts the most ground between you and it.
      let far = -1,
        score = 0;
      for (let i = 0; i < 40; i++) {
        const k = Math.floor(Math.random() * GRID * GRID);
        if (!r.free(k)) continue;
        const mine = Math.hypot(r.cx(k) - r.x, r.cz(k) - r.z),
          yours = Math.hypot(r.cx(k) - me.pos.x, r.cz(k) - me.pos.z);
        if (mine < 16 && yours - mine * 0.4 > score) {
          score = yours - mine * 0.4;
          far = k;
        }
      }
      if (far >= 0 && this.plan(r, r.cx(far), r.cz(far))) r.dashes--;
      r.next = 25;
    }
    if (s.moves === 'dash' && r.next <= 0 && !r.route.length && d > 4) {
      const out = Math.hypot(r.x - r.home.x, r.z - r.home.z) > 3;
      r.next = out ? 9 + Math.random() * 6 : 2.5;
      const a = Math.random() * TAU;
      this.plan(r, r.home.x + (out ? 0 : Math.cos(a) * 16), r.home.z + (out ? 0 : Math.sin(a) * 16));
    }
    if (r.route.length) {
      const flee = s.moves === 'flee' && r.dashes >= 0 && r.next > 18;
      this.stride(r, flee ? 4.4 : s.moves === 'dash' && r.next < 5 ? 5.6 : 1.7, dt);
      return;
    }
    const away = Math.hypot(r.x - r.home.x, r.z - r.home.z);
    if (away > 1 && !s.moves) {
      if (!this.plan(r, r.home.x, r.home.z)) this.go(r, r.home.x, r.home.z, 2.2, dt);
    }
    if (s.moves === 'flee' && d > 45) r.dashes = this.steps.oops === 3 ? 0 : 2;
    if (r.watch > 0 && d < 7 && s.idle !== 'plant') this.turn(r, toMe, dt, 4);
    else this.turn(r, s.yaw, dt, 1.5);
  }

  private crowdStep(dt: number, me: Me) {
    if (this.pathsAt.distanceToSquared(me.pos) > 400) {
      this.pathsAt.copy(me.pos);
      this.nearPaths = this.paths
        .filter((b) => b.x0 < me.pos.x + 80 && b.x1 > me.pos.x - 80 && b.z0 < me.pos.z + 80 && b.z1 > me.pos.z - 80)
        .map((b) => b.p);
    }
    this.spawnIn -= dt;
    for (let idx = 0; idx < this.walkers.length; idx++) {
      const w = this.walkers[idx];
      if (!w.live) {
        if (idx < this.maxWalkers && this.spawnIn <= 0 && this.nearPaths.length) {
          this.spawnIn = 0.12;
          this.enter(w, me);
        }
        continue;
      }
      const dx = me.pos.x - w.x,
        dz = me.pos.z - w.z,
        d = Math.hypot(dx, dz);
      if (d > DRAW || !this.walk.loaded(w.x, w.z)) {
        w.live = false;
        continue;
      }
      w.speed = 0;
      const talkingToMe = this.talk?.who === w;
      if (talkingToMe) {
        w.watch = 1;
        this.turn(w, Math.atan2(dx, -dz), dt, 7);
        this.draw(w, 'stand', dt, me, d);
        continue;
      }
      if (me.danceAt && Math.hypot(w.x - me.danceAt.x, w.z - me.danceAt.z) < 16) {
        w.watch = 0;
        this.turn(w, Math.atan2(me.danceAt.x - w.x, -(me.danceAt.z - w.z)), dt, 6);
        this.draw(w, 'dance', dt, me, d);
        continue;
      }
      w.rest -= dt;
      const level = Math.abs(me.pos.y - w.y) < 4;
      if (!me.flying && d < REACH && d < this.nearestWalkerDist && Math.abs(me.pos.y - 1.6 - w.y) < 2.4) {
        this.nearestWalkerDist = d;
        this.nearestWalker = w;
      }
      if (d < 26 && me.flying && me.pos.y > w.y + 4 && me.pos.y < w.y + 40) {
        w.watch = 1;
        this.bark(w, pick(CROWD_BARKS.fly), 30);
      } else if (level && d < 6 && me.biking && me.speed > 6) {
        w.watch = 1;
        if (w.rest <= 0) w.startle = 0.5;
        w.rest = 1.2;
        this.bark(w, pick(CROWD_BARKS.bike), 20);
      } else if (level && d < 1 && w.rest <= 0) {
        w.watch = 1.5;
        w.rest = 1.4;
        this.bark(w, pick(CROWD_BARKS.bump), 15);
      }
      if (w.rest <= 0) {
        const p = w.path,
          i = w.at * 3,
          j = clamp(w.at - w.dir, 0, p.length / 3 - 1) * 3,
          lx = p[i] - p[j],
          lz = p[i + 1] - p[j + 1],
          l = Math.hypot(lx, lz) || 1;
        // Keep left, so people going both ways pass each other.
        if (this.go(w, p[i] + (lz / l) * 0.35, p[i + 1] - (lx / l) * 0.35, w.pace, dt)) {
          w.at += w.dir;
          if (w.at < 0 || w.at >= p.length / 3) {
            w.dir = -w.dir;
            w.at = clamp(w.at, 0, p.length / 3 - 1);
            w.rest = 3 + Math.random() * 8;
          }
        }
        // Stuck behind something the path did not know about.
        if (w.speed > 0 && Math.abs(w.x - p[i]) + Math.abs(w.z - p[i + 1]) > 60) w.live = false;
      }
      this.draw(w, 'phone', dt, me, d);
    }
  }
  /** Bring a passer-by in on a path near you, out of sight if possible. */
  private enter(w: Walker, me: Me) {
    const p = pick(this.nearPaths),
      n = p.length / 3,
      i = 1 + Math.floor(Math.random() * (n - 1)),
      t = Math.random(),
      x = p[i * 3 - 3] + (p[i * 3] - p[i * 3 - 3]) * t,
      z = p[i * 3 - 2] + (p[i * 3 + 1] - p[i * 3 - 2]) * t,
      hint = p[i * 3 - 1] + (p[i * 3 + 2] - p[i * 3 - 1]) * t,
      d = Math.hypot(x - me.pos.x, z - me.pos.z);
    if (d > 75 || d < 14 || !this.walk.loaded(x, z)) return;
    const ahead = ((x - me.cam.x) * me.dir.x + (z - me.cam.z) * me.dir.z) / (d + 1);
    if (d < 45 && ahead > 0.3 && this.time > 6) return;
    const y = this.walk.surfaceBelow(x, z, hint + 0.5);
    if (y === null || Math.abs(y - hint) > 0.6) return;
    w.path = p;
    w.x = x;
    w.z = z;
    w.y = y;
    w.dir = Math.random() < 0.5 ? 1 : -1;
    w.at = w.dir > 0 ? i : i - 1;
    w.pace = 1.05 + Math.random() * 0.5;
    w.rest = Math.random() < 0.2 ? 4 : 0;
    w.watch = w.wave = w.bounce = w.startle = 0;
    w.hop = 0;
    w.facing = Math.atan2(p[w.at * 3] - x, -(p[w.at * 3 + 1] - z));
    w.live = true;
  }

  /** Pose someone and add them to this frame, if the camera can see them. */
  private draw(a: Actor, idle: Idle, dt: number, me: Me, d: number) {
    const cx = a.x - me.cam.x,
      cy = a.y + 0.9 - me.cam.y,
      cz = a.z - me.cam.z,
      cd = Math.hypot(cx, cy, cz);
    a.watch -= dt;
    a.wave -= dt;
    a.cheer -= dt;
    a.bounce -= dt;
    a.startle -= dt;
    if (cd > DRAW || (cd > 5 && (cx * me.dir.x + cy * me.dir.y + cz * me.dir.z) / cd < 0.25)) return;
    if (cd < ANIMATE) {
      this.posture(a, idle, dt, me, d);
      if (a.speed > 0 || a.wave > 0 || a.cheer > 0 || a.bounce > 0 || a.startle > 0 || (cd < 25 && idle !== 'stand' && idle !== 'phone')) this.active = true;
    } else if (a.speed > 0) this.posture(a, idle, dt, me, d);
    this.bodies.add(a.x, a.y, a.z, a.hop, a.facing, a.pose, a.pal);
  }

  private posture(a: Actor, idle: Idle, dt: number, me: Me, d: number) {
    const w = a.want,
      wear = a.pal.v[7],
      talking = this.talk?.who === a;
    a.clock += dt;
    const t = a.clock,
      breath = Math.sin(t * 2.1);
    w.fill(0);
    w[P.splayL] = -0.07;
    w[P.splayR] = 0.07;
    w[P.elbowL] = w[P.elbowR] = 0.14;
    w[P.hip] = breath * 0.006;
    let hop = 0,
      quick = 10;
    if (a.speed > 0.1) {
      a.gait += dt * 2.65 * a.speed;
      const mv = Math.min(1, a.speed / 1.4),
        run = clamp((a.speed - 2.6) / 2.5, 0, 1),
        s = Math.sin(a.gait),
        amp = (0.42 + 0.5 * run) * mv;
      w[P.legL] = s * amp;
      w[P.legR] = -s * amp;
      w[P.kneeL] = -(Math.max(0, -Math.sin(a.gait - 0.5)) * (0.8 + 0.6 * run) + 0.06);
      w[P.kneeR] = -(Math.max(0, Math.sin(a.gait - 0.5)) * (0.8 + 0.6 * run) + 0.06);
      w[P.armL] = -s * (0.4 + 0.5 * run);
      w[P.armR] = s * (0.4 + 0.5 * run);
      w[P.elbowL] = w[P.elbowR] = 0.25 + 0.9 * run;
      w[P.lean] = -0.04 - 0.16 * run;
      w[P.hip] = -(1 - Math.abs(Math.cos(a.gait))) * (0.04 + 0.03 * run);
      quick = 18;
    } else if (idle === 'dance') {
      const b = t * 7.4,
        bar = Math.floor(b / TAU / 2) % 4;
      hop = Math.abs(Math.sin(b / 2)) * 0.05;
      w[P.legL] = Math.max(0, Math.sin(b / 2)) * 0.5;
      w[P.kneeL] = -w[P.legL] * 1.4;
      w[P.legR] = Math.max(0, -Math.sin(b / 2)) * 0.5;
      w[P.kneeR] = -w[P.legR] * 1.4;
      w[P.twist] = Math.sin(b / 2) * 0.35;
      if (bar === 0) w[P.armL] = w[P.armR] = 2.6 + Math.sin(b) * 0.3;
      else if (bar === 1) {
        w[P.splayL] = -1.4;
        w[P.splayR] = 1.4;
        w[P.elbowL] = 1.2 + Math.sin(b);
        w[P.elbowR] = 1.2 - Math.sin(b);
      } else {
        w[P.armL] = Math.sin(b / 2) > 0 ? 2.7 : 0.3;
        w[P.armR] = Math.sin(b / 2) > 0 ? 0.3 : 2.7;
        w[P.elbowL] = w[P.elbowR] = 0.6;
      }
      quick = 16;
    } else if (idle === 'jacks' && !talking) {
      const b = (t * 1.3) % 1,
        up = Math.sin(b * Math.PI);
      hop = Math.abs(Math.sin(b * TAU)) * 0.13;
      w[P.splayL] = -0.1 - up * 2.7;
      w[P.splayR] = 0.1 + up * 2.7;
      w[P.legL] = up * 0.22;
      w[P.legR] = -up * 0.22;
      quick = 22;
    } else if (idle === 'sleep' && a.watch <= 0 && a.startle <= 0 && a.wave <= 0 && !talking) {
      w[P.nod] = -0.75 + breath * 0.06;
      w[P.lean] = -0.16 + breath * 0.03;
      w[P.look] = 0.25;
      quick = 3;
    } else if (idle === 'serve') {
      w[P.armR] = 1.05 + breath * 0.06;
      w[P.elbowR] = 0.75;
      w[P.armL] = 0.75 + Math.sin(t * 1.4) * 0.25;
      w[P.elbowL] = 1.1 + Math.sin(t * 2.8) * 0.25;
    } else if (idle === 'carry') {
      w[P.armL] = w[P.armR] = 0.75;
      w[P.elbowL] = w[P.elbowR] = 0.75;
      w[P.splayL] = 0.05;
      w[P.splayR] = -0.05;
      w[P.lean] = 0.05;
      w[P.nod] = -0.2;
    } else if (idle === 'present') {
      const k = Math.sin(t * 0.7);
      w[P.armR] = 2.5;
      w[P.elbowR] = 0.35;
      w[P.armL] = k > 0 ? 1.3 : 0.3;
      w[P.splayL] = k > 0 ? -0.7 : -0.1;
      w[P.twist] = Math.sin(t * 0.35) * 0.3;
    } else if (idle === 'lookAround') {
      w[P.look] = Math.sin(t * 0.9) * 0.95;
      w[P.twist] = Math.sin(t * 0.9 - 0.4) * 0.2;
      w[P.armR] = Math.sin(t * 0.45) > 0.2 ? 2.35 : 0;
      w[P.elbowR] = Math.sin(t * 0.45) > 0.2 ? 1.6 : 0.14;
    } else if (idle === 'phone') {
      w[P.armR] = 0.75;
      w[P.elbowR] = 1.45;
      w[P.nod] = -0.42;
    } else if (idle === 'plant') {
      const still = d < 9 && a.wave <= 0;
      w[P.splayL] = -0.9 + (still ? 0 : Math.sin(t * 2) * 0.15);
      w[P.splayR] = 0.9 - (still ? 0 : Math.sin(t * 2) * 0.15);
      w[P.look] = still ? 0 : Math.sin(t * 0.8) * 0.4;
    }
    if (wear & WEAR.clipboard && a.speed < 3) {
      w[P.armL] = 0.55;
      w[P.elbowL] = 1.15;
    }
    if (talking && idle !== 'carry' && idle !== 'plant') {
      w[P.armL] = 0.5 + Math.sin(t * 3.1) * 0.35;
      w[P.elbowL] = 1.1 + Math.sin(t * 4.3) * 0.3;
      if (idle === 'jacks') hop = Math.abs(Math.sin(t * 5)) * 0.04;
    }
    if (a.watch > 0) {
      const dx = me.pos.x - a.x,
        dz = me.pos.z - a.z;
      w[P.look] = clamp(-wrap(Math.atan2(dx, -dz) - a.facing), -1.15, 1.15);
      w[P.nod] = clamp(Math.atan2(me.pos.y - a.y - 1.55 * a.pal.scale, Math.hypot(dx, dz)), -0.5, 1.1);
    }
    if (a.wave > 0 && idle !== 'carry') {
      w[P.armR] = 2.75;
      w[P.elbowR] = 0.35;
      w[P.splayR] = 0.35 + Math.sin(t * 11) * 0.3;
    }
    if (a.cheer > 0) {
      hop = Math.abs(Math.sin(t * 6)) * 0.26;
      if (idle !== 'carry') {
        w[P.armL] = w[P.armR] = 2.9;
        w[P.splayL] = -0.35;
        w[P.splayR] = 0.35;
      }
      quick = 16;
    }
    if (a.bounce > 0) {
      hop = Math.abs(Math.sin(t * 9)) * 0.22;
      quick = 20;
    }
    if (a.startle > 0) {
      hop = Math.sin(clamp(a.startle / 0.5, 0, 1) * Math.PI) * 0.2;
      w[P.splayL] = -1.1;
      w[P.splayR] = 1.1;
      w[P.elbowL] = w[P.elbowR] = 1.2;
      quick = 26;
    }
    const k = 1 - Math.exp(-dt * quick);
    for (let i = 0; i < POSE; i++) a.pose[i] += (w[i] - a.pose[i]) * k;
    a.hop = hop;
  }

  /** Off while the camera takes stills of the campus. */
  setVisible(v: boolean) {
    this.shown = v;
    this.root.visible = v;
    if (v) return;
    this.close();
    this.near = this.nearest = null;
    this.active = false;
  }
  dispose() {
    this.scene.remove(this.root);
    this.bodies.dispose();
    this.name.dispose();
    for (const b of this.barks) b.dispose();
    this.box.dispose();
  }
}
