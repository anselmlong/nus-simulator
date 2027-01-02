import './fun-extras.css';
import * as THREE from 'three';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

export interface FunExtrasDeps {
  scene: THREE.Scene;
  walk: Walk;
  phone: boolean;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  getPlayerYaw: () => number;
  getPlayerDir: () => THREE.Vector3;
  getAreaName: () => string;
  canAct: () => boolean;
  setPuffinTarget: (x: number, z: number) => void;
  getPuffinPos: () => { x: number; y: number; z: number } | null;
  onCaptureCanvas: () => string | null;
  onReward: (credits: number, label: string) => void;
  onToast: (msg: string, ms?: number) => void;
  onPickupSfx: () => void;
  onShutterSfx: () => void;
  wake: () => void;
}

const FRISBEE_HOME = { x: -230.5, z: -772.0 };
const TRACK_NAMES = ['Kent Ridge Lo-Fi', 'D1 Eurobeat', 'Midnight Synth'] as const;

const BOOMBOX_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="2" y="8" width="20" height="12" rx="2"/><path d="M6 8V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3"/><circle cx="7.5" cy="14" r="2.5"/><circle cx="16.5" cy="14" r="2.5"/><path d="M11 12h2"/></svg>';

const CAMERA_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';

function makeColoredGeo(geo: THREE.BufferGeometry, hex: string, pos?: [number, number, number]): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (pos) g.translate(pos[0], pos[1], pos[2]);
  g.computeVertexNormals();
  const c = new THREE.Color(hex);
  const count = g.getAttribute('position').count;
  const col = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    col[i * 4] = c.r;
    col[i * 4 + 1] = c.g;
    col[i * 4 + 2] = c.b;
    col[i * 4 + 3] = 1;
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  geo.dispose();
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  const norm = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  let off = 0;
  for (const p of parts) {
    pos.set((p.getAttribute('position') as THREE.BufferAttribute).array as Float32Array, off * 3);
    norm.set((p.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array, off * 3);
    col.set((p.getAttribute('aCol') as THREE.BufferAttribute).array as Float32Array, off * 4);
    off += p.getAttribute('position').count;
    p.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  out.computeBoundingSphere();
  return out;
}

/** Lightweight procedural Web Audio groove sequencer for the Campus Boombox. */
class BoomboxSynth {
  private ctx: AudioContext | null = null;
  private timer = 0;
  private step = 0;
  private track = -1;

  start(trackIdx: number): void {
    this.stop();
    this.track = trackIdx;
    this.step = 0;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      return;
    }
    const bpm = trackIdx === 1 ? 148 : trackIdx === 2 ? 116 : 86;
    const ms = Math.round((60 / bpm / 2) * 1000);
    this.playStep();
    this.timer = window.setInterval(() => this.playStep(), ms);
  }

  stop(): void {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = 0;
    }
    this.track = -1;
  }

  private playStep(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.track < 0) return;
    const now = this.ctx.currentTime;
    const s = this.step++ % 16;

    // Kick on beats
    if (s % 4 === 0 || (this.track === 1 && s % 2 === 0)) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    // Melody / bass patterns
    const scales = [
      [261.6, 329.6, 392.0, 493.9, 392.0, 329.6, 293.7, 349.2], // Lo-Fi maj7
      [220.0, 261.6, 329.6, 440.0, 392.0, 329.6, 293.7, 329.6], // D1 Eurobeat
      [196.0, 233.1, 293.7, 349.2, 392.0, 349.2, 293.7, 233.1], // Midnight Synth
    ];
    const pat = scales[this.track % scales.length];
    if (this.track !== 0 || s % 2 === 0) {
      const freq = pat[(s >> (this.track === 0 ? 1 : 0)) % pat.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = this.track === 0 ? 'triangle' : this.track === 1 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.track === 0 ? 950 : 1800, now);
      gain.gain.setValueAtTime(this.track === 0 ? 0.055 : 0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx) void this.ctx.close();
  }
}

/**
 * Playful campus extras:
 * 1) Play Fetch with Puffin (UTown Plaza Frisbee)
 * 2) Portable Boombox Dance Party (nearby students & NPCs break into dance!)
 * 3) Instant Campus Polaroid Camera ([K])
 */
export class CampusFunExtras {
  private readonly deps: FunExtrasDeps;
  private readonly root = new THREE.Group();
  private hidden = false;

  // Frisbee state
  private frisbeeMesh: THREE.Mesh;
  private frisbeeState: 'ground' | 'held' | 'flying' | 'fetching' | 'returning' = 'ground';
  private fx = FRISBEE_HOME.x;
  private fy = 14.5;
  private fz = FRISBEE_HOME.z;
  private fvx = 0;
  private fvy = 0;
  private fvz = 0;
  private frisbeeGrounded = false;
  private fetchCount = 0;

  // Boombox state
  private boomboxMesh: THREE.Mesh;
  private boomboxActive = false;
  private boomboxTrack = 0;
  private boomboxPos = new THREE.Vector3();
  private boomboxPhase = 0;
  private noteMesh: THREE.InstancedMesh;
  private notes: { x: number; y: number; z: number; vy: number; life: number }[] = [];
  private readonly dummy = new THREE.Object3D();
  private synth = new BoomboxSynth();

  // Polaroid DOM
  private flashEl: HTMLDivElement;
  private polaroidEl: HTMLDivElement;
  private polaroidImg: HTMLImageElement;
  private polaroidCaption: HTMLParagraphElement;
  private polaroidDl: HTMLAnchorElement;
  private polaroidTimer = 0;

  // Toolbar buttons
  private boomBtn: HTMLButtonElement | null = null;
  private camBtn: HTMLButtonElement | null = null;
  private onKeyDown: (e: KeyboardEvent) => void;

  constructor(deps: FunExtrasDeps) {
    this.deps = deps;
    this.root.name = 'CampusFunExtras';

    // 1. Coral-orange glowing Frisbee disc
    const discParts = [
      makeColoredGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.045, 16), '#f97316'),
      makeColoredGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.052, 16), '#fef08a'),
    ];
    this.frisbeeMesh = new THREE.Mesh(mergeParts(discParts), M.character);
    this.frisbeeMesh.position.set(this.fx, this.fy, this.fz);
    this.root.add(this.frisbeeMesh);

    // 2. Chunky Retro Boombox
    const bbParts = [
      makeColoredGeo(new THREE.BoxGeometry(0.68, 0.34, 0.24), '#1f2937', [0, 0.17, 0]),
      makeColoredGeo(new THREE.BoxGeometry(0.46, 0.05, 0.05), '#9ca3af', [0, 0.4, 0]),
      makeColoredGeo(new THREE.BoxGeometry(0.05, 0.08, 0.05), '#9ca3af', [-0.21, 0.35, 0]),
      makeColoredGeo(new THREE.BoxGeometry(0.05, 0.08, 0.05), '#9ca3af', [0.21, 0.35, 0]),
      makeColoredGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), '#f59e0b', [-0.2, 0.16, 0.12]),
      makeColoredGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), '#f59e0b', [0.2, 0.16, 0.12]),
      makeColoredGeo(new THREE.BoxGeometry(0.16, 0.08, 0.03), '#38bdf8', [0, 0.22, 0.12]),
    ];
    this.boomboxMesh = new THREE.Mesh(mergeParts(bbParts), M.character);
    this.boomboxMesh.visible = false;
    this.root.add(this.boomboxMesh);

    // Floating musical note particles above active boombox
    const noteGeo = new THREE.OctahedronGeometry(0.08, 0);
    const noteMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.noteMesh = new THREE.InstancedMesh(noteGeo, noteMat, 12);
    this.noteMesh.frustumCulled = false;
    for (let i = 0; i < 12; i++) {
      this.notes.push({ x: 0, y: -99, z: 0, vy: 0, life: 0 });
      this.dummy.position.set(0, -99, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.noteMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.noteMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.noteMesh);

    deps.scene.add(this.root);

    // 3. Polaroid flash & preview card
    this.flashEl = document.createElement('div');
    this.flashEl.id = 'polaroid-flash';
    this.flashEl.hidden = true;

    this.polaroidEl = document.createElement('div');
    this.polaroidEl.id = 'polaroid-card';
    this.polaroidEl.dataset.ui = '';
    this.polaroidEl.hidden = true;

    this.polaroidImg = document.createElement('img');
    this.polaroidImg.alt = 'Campus Polaroid snapshot';
    this.polaroidCaption = document.createElement('p');
    this.polaroidCaption.className = 'polaroid-caption';

    const acts = document.createElement('div');
    acts.className = 'polaroid-acts';
    this.polaroidDl = document.createElement('a');
    this.polaroidDl.className = 'polaroid-btn is-primary';
    this.polaroidDl.download = 'nus-campus-polaroid.png';
    this.polaroidDl.textContent = 'Save PNG';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'polaroid-btn';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', () => {
      this.polaroidEl.hidden = true;
    });
    acts.append(this.polaroidDl, closeBtn);

    this.polaroidEl.append(this.polaroidImg, this.polaroidCaption, acts);
    document.body.append(this.flashEl, this.polaroidEl);

    this.onKeyDown = (e: KeyboardEvent) => {
      if (this.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) {
        return;
      }
      if (!this.deps.canAct()) return;
      if (e.code === 'KeyO') {
        e.preventDefault();
        this.toggleBoombox();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        this.snapPolaroid();
      } else if (e.code === 'KeyG' && this.frisbeeState === 'held') {
        e.preventDefault();
        this.throwFrisbee();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);
  }

  createToolbarButtons(): HTMLButtonElement[] {
    const boom = document.createElement('button');
    boom.id = 'boombox-btn';
    boom.type = 'button';
    boom.dataset.ui = '';
    boom.dataset.label = 'Boombox';
    boom.title = 'Drop Boombox Dance Party (O)';
    boom.setAttribute('aria-label', 'Toggle Boombox Dance Party');
    boom.innerHTML = BOOMBOX_SVG;
    boom.addEventListener('click', () => {
      if (this.deps.canAct()) this.toggleBoombox();
      boom.blur();
    });
    this.boomBtn = boom;

    const cam = document.createElement('button');
    cam.id = 'polaroid-btn';
    cam.type = 'button';
    cam.dataset.ui = '';
    cam.dataset.label = 'Photo';
    cam.title = 'Snap Campus Polaroid (K)';
    cam.setAttribute('aria-label', 'Snap Campus Polaroid');
    cam.innerHTML = CAMERA_SVG;
    cam.addEventListener('click', () => {
      if (this.deps.canAct()) this.snapPolaroid();
      cam.blur();
    });
    this.camBtn = cam;
    return [boom, cam];
  }

  get prompt(): string {
    if (this.hidden || !this.deps.canAct()) return '';
    if (this.frisbeeState === 'held') return 'Throw Frisbee to Puffin';
    if (this.frisbeeState === 'ground') {
      const p = this.deps.getPlayerPos();
      const d = Math.hypot(p.x - this.fx, p.z - this.fz);
      if (d < 3.4 && Math.abs(this.deps.getPlayerFeet() - this.fy) < 3.0) {
        return 'Pick up Frisbee';
      }
    }
    return '';
  }

  get danceSpot(): { x: number; z: number } | null {
    return this.boomboxActive ? { x: this.boomboxPos.x, z: this.boomboxPos.z } : null;
  }

  get busy(): boolean {
    return this.boomboxActive || this.frisbeeState === 'flying' || this.frisbeeState === 'fetching' || this.frisbeeState === 'returning';
  }

  interact(): boolean {
    if (this.frisbeeState === 'held') {
      this.throwFrisbee();
      return true;
    }
    if (this.prompt === 'Pick up Frisbee') {
      this.frisbeeState = 'held';
      this.deps.onPickupSfx();
      this.deps.onToast('Frisbee ready! Press E or G to toss it for Puffin!', 2800);
      this.deps.wake();
      return true;
    }
    return false;
  }

  toggleBoombox(): void {
    if (!this.boomboxActive) {
      const p = this.deps.getPlayerPos();
      const yaw = this.deps.getPlayerYaw();
      const bx = p.x + Math.sin(yaw) * 1.4;
      const bz = p.z - Math.cos(yaw) * 1.4;
      const by = this.deps.walk.floor(bx, bz, this.deps.getPlayerFeet()) ?? this.deps.getPlayerFeet();
      this.boomboxPos.set(bx, by, bz);
      this.boomboxMesh.position.copy(this.boomboxPos);
      this.boomboxMesh.rotation.y = yaw + Math.PI;
      this.boomboxMesh.visible = true;
      this.boomboxActive = true;
      this.boomboxTrack = 0;
      this.synth.start(this.boomboxTrack);
      this.boomBtn?.classList.add('is-active');
      this.deps.onToast(`Boombox dropped: ${TRACK_NAMES[0]} (press O to switch track)`, 2800);
    } else if (this.boomboxTrack < TRACK_NAMES.length - 1) {
      this.boomboxTrack++;
      this.synth.start(this.boomboxTrack);
      this.deps.onToast(`Boombox track: ${TRACK_NAMES[this.boomboxTrack]}`, 2200);
    } else {
      this.boomboxActive = false;
      this.boomboxMesh.visible = false;
      this.synth.stop();
      this.boomBtn?.classList.remove('is-active');
      this.clearNotes();
      this.deps.onToast('Boombox packed away', 1800);
    }
    this.deps.wake();
  }

  snapPolaroid(): void {
    const dataUrl = this.deps.onCaptureCanvas();
    if (!dataUrl) return;
    this.deps.onShutterSfx();

    // Quick camera flash
    this.flashEl.hidden = false;
    this.flashEl.classList.remove('fade');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('fade');
    window.setTimeout(() => {
      this.flashEl.hidden = true;
    }, 240);

    const p = this.deps.getPlayerPos();
    const puffin = this.deps.getPuffinPos();
    const nearPuffin = puffin && Math.hypot(p.x - puffin.x, p.z - puffin.z) < 18;
    const area = this.deps.getAreaName() || 'Kent Ridge';
    const stamp = nearPuffin ? `${area} — Spotted Puffin!` : this.boomboxActive ? `${area} — Boombox Party` : `${area} — NUS Campus`;

    this.polaroidImg.src = dataUrl;
    this.polaroidCaption.textContent = stamp;
    this.polaroidDl.href = dataUrl;
    this.polaroidDl.download = `nus-${area.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    this.polaroidEl.hidden = false;

    if (this.polaroidTimer) window.clearTimeout(this.polaroidTimer);
    this.polaroidTimer = window.setTimeout(() => {
      this.polaroidEl.hidden = true;
    }, 10000);
  }

  private throwFrisbee(): void {
    const p = this.deps.getPlayerPos();
    const dir = this.deps.getPlayerDir();
    const horiz = Math.hypot(dir.x, dir.z) || 1;
    const dx = dir.x / horiz;
    const dz = dir.z / horiz;
    this.fx = p.x + dx * 0.8;
    this.fy = this.deps.getPlayerFeet() + 1.35;
    this.fz = p.z + dz * 0.8;
    this.fvx = dx * 15.5;
    this.fvy = 3.2;
    this.fvz = dz * 15.5;
    this.frisbeeState = 'flying';
    this.deps.onPickupSfx();
    this.deps.wake();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.root.visible = !hidden;
    if (hidden) {
      this.polaroidEl.hidden = true;
      if (this.boomboxActive) {
        this.boomboxActive = false;
        this.synth.stop();
      }
    }
    if (this.boomBtn) this.boomBtn.hidden = hidden;
    if (this.camBtn) this.camBtn.hidden = hidden;
  }

  update(dt: number): void {
    if (this.hidden) return;
    const step = Math.min(0.08, Math.max(0.001, dt));

    // Ground frisbee on initial tile load
    if (!this.frisbeeGrounded && this.frisbeeState === 'ground' && this.deps.walk.loaded(this.fx, this.fz)) {
      const y = this.deps.walk.surfaceBelow(this.fx, this.fz, 240);
      if (y !== null) {
        this.fy = y + 0.08;
        this.frisbeeGrounded = true;
      }
    }

    // Update frisbee state machine
    if (this.frisbeeState === 'held') {
      const p = this.deps.getPlayerPos();
      const yaw = this.deps.getPlayerYaw();
      this.fx = p.x + Math.cos(yaw) * 0.42 + Math.sin(yaw) * 0.35;
      this.fy = this.deps.getPlayerFeet() + 1.05;
      this.fz = p.z + Math.sin(yaw) * 0.42 - Math.cos(yaw) * 0.35;
      this.frisbeeMesh.position.set(this.fx, this.fy, this.fz);
      this.frisbeeMesh.rotation.set(0.15, yaw, 0);
    } else if (this.frisbeeState === 'flying') {
      this.fvy -= 5.4 * step; // Gliding lift!
      const drag = Math.exp(-step * 0.75);
      this.fvx *= drag;
      this.fvz *= drag;
      const nx = this.fx + this.fvx * step;
      const nz = this.fz + this.fvz * step;
      const ny = this.fy + this.fvy * step;
      const floorY = this.deps.walk.surfaceBelow(nx, nz, ny + 0.5) ?? this.deps.walk.approxGround(nx, nz) ?? 14.4;
      this.fx = nx;
      this.fz = nz;
      this.frisbeeMesh.rotation.y += step * 16;
      if (ny <= floorY + 0.06) {
        this.fy = floorY + 0.06;
        this.fvx = this.fvy = this.fvz = 0;
        const puffin = this.deps.getPuffinPos();
        if (puffin && Math.hypot(this.fx - puffin.x, this.fz - puffin.z) < 42) {
          this.frisbeeState = 'fetching';
          this.deps.setPuffinTarget(this.fx, this.fz);
          this.deps.onToast('Puffin is chasing the frisbee!', 2000);
        } else {
          this.frisbeeState = 'ground';
        }
      } else {
        this.fy = ny;
      }
      this.frisbeeMesh.position.set(this.fx, this.fy, this.fz);
    } else if (this.frisbeeState === 'fetching') {
      const puffin = this.deps.getPuffinPos();
      if (!puffin) {
        this.frisbeeState = 'ground';
      } else if (Math.hypot(puffin.x - this.fx, puffin.z - this.fz) < 1.35) {
        this.frisbeeState = 'returning';
        const p = this.deps.getPlayerPos();
        this.deps.setPuffinTarget(p.x, p.z);
      }
    } else if (this.frisbeeState === 'returning') {
      const puffin = this.deps.getPuffinPos();
      const p = this.deps.getPlayerPos();
      if (!puffin) {
        this.frisbeeState = 'ground';
      } else {
        this.fx = puffin.x;
        this.fy = puffin.y + 0.55;
        this.fz = puffin.z;
        this.frisbeeMesh.position.set(this.fx, this.fy, this.fz);
        this.deps.setPuffinTarget(p.x, p.z);
        if (Math.hypot(puffin.x - p.x, puffin.z - p.z) < 2.2) {
          this.frisbeeState = 'held';
          this.fetchCount++;
          this.deps.onPickupSfx();
          this.deps.onReward(25, `Puffin Fetch #${this.fetchCount}`);
          this.deps.onToast(`Good dog! Puffin brought the frisbee back (+$25)`, 2600);
        }
      }
    } else {
      this.frisbeeMesh.position.set(this.fx, this.fy, this.fz);
    }

    // Update boombox bounce & note particles
    if (this.boomboxActive) {
      this.boomboxPhase += step * (this.boomboxTrack === 1 ? 14 : 9);
      const pulse = 1 + Math.abs(Math.sin(this.boomboxPhase)) * 0.08;
      this.boomboxMesh.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
      for (let i = 0; i < this.notes.length; i++) {
        const n = this.notes[i];
        n.life -= step;
        if (n.life <= 0) {
          n.x = this.boomboxPos.x + (Math.random() - 0.5) * 0.9;
          n.y = this.boomboxPos.y + 0.45;
          n.z = this.boomboxPos.z + (Math.random() - 0.5) * 0.9;
          n.vy = 0.7 + Math.random() * 0.7;
          n.life = 0.8 + Math.random() * 0.9;
        } else {
          n.y += n.vy * step;
        }
        this.dummy.position.set(n.x, n.y, n.z);
        this.dummy.rotation.y = this.boomboxPhase + i;
        this.dummy.scale.setScalar(Math.max(0.01, n.life * 0.85));
        this.dummy.updateMatrix();
        this.noteMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.noteMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private clearNotes(): void {
    for (let i = 0; i < this.notes.length; i++) {
      this.notes[i].life = 0;
      this.dummy.position.set(0, -99, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.noteMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.noteMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.synth.dispose();
    this.deps.scene.remove(this.root);
    this.flashEl.remove();
    this.polaroidEl.remove();
    this.boomBtn?.remove();
    this.camBtn?.remove();
  }
}
