import './missions.css';
import * as THREE from 'three';
import type { Walk } from '../map/engine/walk.ts';

export interface MissionDeps {
  scene: THREE.Scene;
  walk: Walk;
  phone: boolean;
  getPlayerPos: () => THREE.Vector3;
  getPlayerFeet: () => number;
  isDrivingBus: () => boolean;
  isFlying: () => boolean;
  isBusted: () => boolean;
  canStart: () => boolean;
  setForm: (f: 'student' | 'cat' | 'chicken') => void;
  setWanted: (stars: number) => void;
  onDialogue: (speaker: string, text: string, radio?: boolean) => void;
  onStartSfx: () => void;
  onPassSfx: () => void;
  onFailSfx: () => void;
  onPingMap: (x: number, z: number, color?: string) => void;
  wake: () => void;
}

export interface MissionBeacon {
  x: number;
  z: number;
  label: string;
  active: boolean;
}

type MissionKind = 'delivery' | 'checkpoints' | 'collect' | 'survive' | 'heist';

interface WaypointSpec {
  x: number;
  z: number;
  hintY: number;
  label: string;
  radius: number;
}

interface MissionSpec {
  id: string;
  title: string;
  kind: MissionKind;
  reward: number;
  timeLimit: number;
  start: { x: number; z: number; hintY: number };
  introSpeaker: string;
  introLine: string;
  passSpeaker: string;
  passLine: string;
  targets: readonly WaypointSpec[];
}

interface GroundedBeacon {
  x: number;
  z: number;
  hintY: number;
  y: number;
  grounded: boolean;
  group: THREE.Group;
  diamond: THREE.Mesh;
}

interface ActiveMissionState {
  index: number;
  remaining: number;
  stage: number;
  collected: boolean[];
  flyWarnCooldown: number;
}

const STORAGE_KEY = 'nus-gta-progress-v1';
const START_RADIUS = 4.5;
const START_Y_TOLERANCE = 8;
const TARGET_Y_TOLERANCE = 14;
const NEAR_BEACON_ANIM_DIST = 80;
const BANNER_DURATION = 3.0;
const BANNER_FADE_WINDOW = 0.35;
const MAP_PING_GOLD = '#eab308';
const MAX_ACTIVE_RIGS = 3;

const CANCEL_SVG =
  '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

const MISSIONS: readonly MissionSpec[] = [
  {
    id: 'kopi-express',
    title: 'Espresso Run',
    kind: 'delivery',
    reward: 150,
    timeLimit: 75,
    start: { x: -556.8, z: -340.2, hintY: 39.7 },
    introSpeaker: 'Friend',
    introLine: 'Emergency coffee run to Computing. Sprint, bike, or hit boost pads—just get it there hot.',
    passSpeaker: 'Friend',
    passLine: 'Still hot. You just saved my afternoon lab—here’s your cut.',
    targets: [{ x: -294.3, z: 108.9, hintY: 25.4, label: 'Computing (COM2)', radius: 7.5 }],
  },
  {
    id: 'rogue-d1',
    title: 'Rogue D1',
    kind: 'checkpoints',
    reward: 220,
    timeLimit: 105,
    start: { x: -224.5, z: -772.5, hintY: 14.4 },
    introSpeaker: 'Friend',
    introLine: 'Shuttle line isn’t moving. Grab a bus or run it—hit UCC, Central Library, and YIH before Security boxes you in.',
    passSpeaker: 'Friend',
    passLine: 'Faster than the actual D1. Security is still two blocks back.',
    targets: [
      { x: -507.1, z: -508.2, hintY: 17.1, label: 'UCC / Museum', radius: 10 },
      { x: -416.2, z: -13.7, hintY: 34.2, label: 'Central Library', radius: 10 },
      { x: -173.8, z: -276.8, hintY: 21.9, label: 'Yusof Ishak House', radius: 10 },
    ],
  },
  {
    id: 'chope-cartel',
    title: 'Supply Sweep',
    kind: 'collect',
    reward: 180,
    timeLimit: 85,
    start: { x: -626.8, z: 122.7, hintY: 18.5 },
    introSpeaker: 'Student',
    introLine: 'Someone ran off with three lab supply packs before the noon rush. Follow the gold beacons and recover them.',
    passSpeaker: 'Student',
    passLine: 'All three packs recovered. Clean sweep across the ridge.',
    targets: [
      { x: -580.0, z: 95.0, hintY: 22.0, label: 'FASS Walkway', radius: 6 },
      { x: -510.0, z: 42.0, hintY: 27.5, label: 'FASS–CLB Spine', radius: 6 },
      { x: -416.2, z: -13.7, hintY: 34.2, label: 'Central Library', radius: 6 },
    ],
  },
  {
    id: 'rooster-escape',
    title: 'Rooster Escape',
    kind: 'survive',
    reward: 200,
    timeLimit: 35,
    start: { x: -238.0, z: -782.0, hintY: 14.4 },
    introSpeaker: 'You',
    introLine: 'Full junglefowl mode. Survive 35 seconds with three stars—glide off rooftops if Security closes in.',
    passSpeaker: 'You',
    passLine: 'Thirty-five seconds clear. Kent Ridge belongs to the wildlife.',
    targets: [],
  },
  {
    id: 'bell-curve-heist',
    title: 'Bell Curve Heist',
    kind: 'heist',
    reward: 280,
    timeLimit: 95,
    start: { x: -416.2, z: -13.7, hintY: 34.2 },
    introSpeaker: 'Friend',
    introLine: 'Grab the Bell Curve USB from YIH, then run it to University Hall before Security locks down the ridge.',
    passSpeaker: 'Friend',
    passLine: 'USB delivered to University Hall. Clean getaway.',
    targets: [
      { x: -173.8, z: -276.8, hintY: 21.9, label: 'Bell Curve USB (YIH)', radius: 7.5 },
      { x: 181.3, z: -108.1, hintY: 19.3, label: 'University Hall', radius: 8.5 },
    ],
  },
  {
    id: 'valour-vault',
    title: 'Valour Vault',
    kind: 'checkpoints',
    reward: 260,
    timeLimit: 85,
    start: { x: -160.0, z: -437.5, hintY: 13.05 },
    introSpeaker: 'Friend',
    introLine: 'Time trial from Valour House: hit USC, Raffles Hall, and sprint back to the courtyard before the clock dies.',
    passSpeaker: 'Friend',
    passLine: 'New course record. Valour House athletic scholarship practically guaranteed.',
    targets: [
      { x: -136.0, z: -395.0, hintY: 16.9, label: 'University Sports Centre', radius: 10 },
      { x: -320.1, z: -372.5, hintY: 15.4, label: 'Raffles Hall', radius: 10 },
      { x: -160.0, z: -437.5, hintY: 13.05, label: 'Valour House Finish', radius: 9 },
    ],
  },
];

const VALID_IDS = new Set<string>(MISSIONS.map((m) => m.id));

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/** 6 bite-sized GTA: Kent Ridge campus missions with 3D beacons, HUD, and Meal Credits. */
export class CampusMissions {
  private readonly deps: MissionDeps;
  private readonly root = new THREE.Group();
  private readonly idleRingGeo: THREE.CylinderGeometry;
  private readonly idleFlatGeo: THREE.RingGeometry;
  private readonly idleDiamondGeo: THREE.OctahedronGeometry;
  private readonly idleRingMat: THREE.MeshBasicMaterial;
  private readonly idleDiamondMat: THREE.MeshBasicMaterial;

  private readonly targetBeamGeo: THREE.CylinderGeometry;
  private readonly targetRingGeo: THREE.CylinderGeometry;
  private readonly targetFlatGeo: THREE.RingGeometry;
  private readonly targetDiamondGeo: THREE.OctahedronGeometry;
  private readonly targetBeamMat: THREE.MeshBasicMaterial;
  private readonly targetRingMat: THREE.MeshBasicMaterial;
  private readonly targetDiamondMat: THREE.MeshBasicMaterial;

  private readonly startBeacons: GroundedBeacon[] = [];
  private readonly targetRigs: GroundedBeacon[] = [];
  private beaconSnapshot: MissionBeacon[] = [];

  private readonly creditsEl: HTMLDivElement;
  private readonly creditsValueEl: HTMLSpanElement;
  private readonly creditsDoneEl: HTMLSpanElement;

  private readonly hudEl: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly timerEl: HTMLSpanElement;
  private readonly cancelBtn: HTMLButtonElement;
  private readonly objEl: HTMLSpanElement;
  private readonly distEl: HTMLSpanElement;

  private readonly bannerEl: HTMLDivElement;
  private readonly bannerTitleEl: HTMLParagraphElement;
  private readonly bannerDetailEl: HTMLParagraphElement;

  private readonly listeners = new AbortController();

  private _credits = 0;
  private readonly completed = new Set<string>();
  private current: ActiveMissionState | null = null;
  private hidden = false;
  private disposed = false;
  private animTime = 0;
  private nearBeacon = false;

  private bannerTimer = 0;
  private bannerFading = false;
  private popTimer = 0;

  private lastCreditsText = '';
  private lastDoneText = '';
  private lastTitleText = '';
  private lastObjText = '';
  private lastDistText = '';
  private lastDistHidden = true;
  private lastTimerText = '';
  private lastTimerUrgent = false;
  private lastTimerPaused = false;

  constructor(deps: MissionDeps) {
    this.deps = deps;
    this.loadProgress();

    this.root.name = 'campus-missions';

    // Shared lightweight MeshBasicMaterials & geometries (zero per-frame allocations)
    this.idleRingGeo = new THREE.CylinderGeometry(2.2, 2.2, 0.75, 32, 1, true);
    this.idleFlatGeo = new THREE.RingGeometry(1.9, 2.2, 32);
    this.idleDiamondGeo = new THREE.OctahedronGeometry(0.45, 0);
    this.idleRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.idleDiamondMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
    });

    this.targetBeamGeo = new THREE.CylinderGeometry(2.8, 2.8, 24, 32, 1, true);
    this.targetRingGeo = new THREE.CylinderGeometry(2.8, 2.8, 0.9, 32, 1, true);
    this.targetFlatGeo = new THREE.RingGeometry(2.45, 2.8, 32);
    this.targetDiamondGeo = new THREE.OctahedronGeometry(0.55, 0);
    this.targetBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.targetDiamondMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
    });

    for (const mission of MISSIONS) {
      const rig = this.createIdleBeacon(mission.start.x, mission.start.z, mission.start.hintY);
      this.startBeacons.push(rig);
      this.root.add(rig.group);
    }

    for (let i = 0; i < MAX_ACTIVE_RIGS; i++) {
      const rig = this.createTargetRig();
      rig.group.visible = false;
      this.targetRigs.push(rig);
      this.root.add(rig.group);
    }

    this.deps.scene.add(this.root);

    // Meal Credits pill
    this.creditsEl = document.createElement('div');
    this.creditsEl.id = 'credits-pill';
    this.creditsEl.dataset.ui = '';
    this.creditsEl.setAttribute('aria-label', 'Meal Credits');
    if (deps.phone) this.creditsEl.classList.add('is-phone');
    this.creditsValueEl = document.createElement('span');
    this.creditsValueEl.className = 'credits-value';
    this.creditsDoneEl = document.createElement('span');
    this.creditsDoneEl.className = 'credits-done';
    this.creditsEl.append(this.creditsValueEl, this.creditsDoneEl);
    this.creditsEl.hidden = true;

    // Active Mission HUD
    this.hudEl = document.createElement('div');
    this.hudEl.id = 'mission-hud';
    this.hudEl.dataset.ui = '';
    this.hudEl.setAttribute('role', 'status');
    this.hudEl.setAttribute('aria-live', 'polite');
    if (deps.phone) this.hudEl.classList.add('is-phone');
    this.hudEl.hidden = true;

    const topRow = document.createElement('div');
    topRow.className = 'mission-top';
    this.titleEl = document.createElement('span');
    this.titleEl.className = 'mission-title';

    const meta = document.createElement('div');
    meta.className = 'mission-meta';
    this.timerEl = document.createElement('span');
    this.timerEl.className = 'mission-timer';

    this.cancelBtn = document.createElement('button');
    this.cancelBtn.id = 'mission-cancel';
    this.cancelBtn.type = 'button';
    this.cancelBtn.setAttribute('aria-label', 'Cancel mission');
    this.cancelBtn.title = 'Cancel mission';
    this.cancelBtn.innerHTML = CANCEL_SVG;
    this.cancelBtn.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        this.cancelBtn.blur();
        this.failActive('Mission cancelled');
      },
      { signal: this.listeners.signal },
    );

    meta.append(this.timerEl, this.cancelBtn);
    topRow.append(this.titleEl, meta);

    const bottomRow = document.createElement('div');
    bottomRow.className = 'mission-bottom';
    this.objEl = document.createElement('span');
    this.objEl.className = 'mission-obj';
    this.distEl = document.createElement('span');
    this.distEl.className = 'mission-dist';
    bottomRow.append(this.objEl, this.distEl);

    this.hudEl.append(topRow, bottomRow);

    // Result Banner
    this.bannerEl = document.createElement('div');
    this.bannerEl.id = 'mission-banner';
    this.bannerEl.dataset.ui = '';
    this.bannerEl.setAttribute('role', 'status');
    this.bannerEl.setAttribute('aria-live', 'polite');
    this.bannerEl.hidden = true;
    this.bannerTitleEl = document.createElement('p');
    this.bannerTitleEl.className = 'mission-banner-title';
    this.bannerDetailEl = document.createElement('p');
    this.bannerDetailEl.className = 'mission-banner-detail';
    this.bannerEl.append(this.bannerTitleEl, this.bannerDetailEl);

    document.body.append(this.creditsEl, this.hudEl, this.bannerEl);

    this.rebuildBeaconSnapshot();
    this.syncCreditsPill();
  }

  get active(): boolean {
    return this.current !== null;
  }

  get credits(): number {
    return this._credits;
  }

  get prompt(): string {
    if (this.disposed || this.current !== null || this.deps.isFlying() || !this.deps.canStart()) {
      return '';
    }
    const idx = this.findNearbyStartIndex();
    return idx >= 0 ? `Start: ${MISSIONS[idx].title}` : '';
  }

  get busy(): boolean {
    if (this.disposed) return false;
    return this.current !== null || this.bannerTimer > 0 || this.nearBeacon;
  }

  interact(): boolean {
    if (this.disposed || this.current !== null || this.deps.isFlying() || !this.deps.canStart()) {
      return false;
    }
    const idx = this.findNearbyStartIndex();
    if (idx < 0) return false;
    this.startMission(idx);
    return true;
  }

  spendCredits(amount: number): number {
    if (this.disposed || !Number.isFinite(amount) || amount <= 0) return 0;
    const spent = Math.min(this._credits, Math.round(amount));
    if (spent <= 0) return 0;
    this._credits -= spent;
    this.saveProgress();
    this.syncCreditsPill();
    return spent;
  }

  addCredits(amount: number): number {
    if (this.disposed || !Number.isFinite(amount)) return this._credits;
    const delta = Math.max(0, Math.round(amount));
    if (delta > 0) {
      this._credits += delta;
      this.saveProgress();
      this.syncCreditsPill();
      this.creditsEl.classList.remove('is-pop');
      void this.creditsEl.offsetWidth;
      this.creditsEl.classList.add('is-pop');
      if (this.popTimer) window.clearTimeout(this.popTimer);
      this.popTimer = window.setTimeout(() => {
        this.popTimer = 0;
        this.creditsEl.classList.remove('is-pop');
      }, 450);
    }
    return this._credits;
  }

  startById(id: string): boolean {
    if (this.disposed || this.deps.isBusted()) return false;
    const idx = MISSIONS.findIndex((m) => m.id === id);
    if (idx < 0) return false;
    if (this.current !== null) {
      this.clearActiveState();
    }
    this.startMission(idx);
    return true;
  }

  listMissions(): readonly { id: string; title: string; reward: number; completed: boolean }[] {
    return MISSIONS.map((m) => ({
      id: m.id,
      title: m.title,
      reward: m.reward,
      completed: this.completed.has(m.id),
    }));
  }

  failActive(reason?: string): void {
    if (this.disposed || this.current === null) return;
    this.clearActiveState();
    this.deps.onFailSfx();
    this.showBanner(false, reason?.trim() || 'Mission cancelled');
    this.deps.wake();
  }

  getBeacons(): readonly MissionBeacon[] {
    return this.beaconSnapshot;
  }

  update(dt: number): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.animTime += step;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - step);
      if (this.bannerTimer <= 0) {
        this.hideBanner();
      } else if (this.bannerTimer <= BANNER_FADE_WINDOW && !this.bannerFading) {
        this.bannerFading = true;
        this.bannerEl.classList.remove('is-visible');
        this.bannerEl.classList.add('is-fading');
      }
    }

    const pos = this.deps.getPlayerPos();
    const feet = this.deps.getPlayerFeet();

    if (this.current === null) {
      let anyNear = false;
      for (let i = 0; i < this.startBeacons.length; i++) {
        const b = this.startBeacons[i];
        this.refreshGround(b);
        b.diamond.position.y = 2.6 + Math.sin(this.animTime * 2.4 + i * 1.1) * 0.22;
        b.diamond.rotation.y = this.animTime * 1.4 + i;
        if (!anyNear) {
          const dx = pos.x - b.x;
          const dz = pos.z - b.z;
          if (dx * dx + dz * dz < NEAR_BEACON_ANIM_DIST * NEAR_BEACON_ANIM_DIST) {
            anyNear = true;
          }
        }
      }
      this.nearBeacon = anyNear;
      return;
    }

    this.nearBeacon = false;

    if (this.deps.isBusted()) {
      this.failActive('Busted by Campus Security');
      return;
    }

    const state = this.current;
    const mission = MISSIONS[state.index];

    // Animate visible active target beams and re-resolve ground as tiles stream in
    for (let i = 0; i < this.targetRigs.length; i++) {
      const rig = this.targetRigs[i];
      if (!rig.group.visible) continue;
      this.refreshGround(rig);
      rig.diamond.position.y = 2.8 + Math.sin(this.animTime * 3.1 + i * 1.3) * 0.26;
      rig.diamond.rotation.y = this.animTime * 2.0 + i;
    }

    // Mission timer & survival logic
    let timerPaused = false;
    if (mission.kind === 'survive') {
      if (this.deps.isFlying()) {
        timerPaused = true;
        state.flyWarnCooldown -= step;
        if (state.flyWarnCooldown <= 0) {
          state.flyWarnCooldown = 6.5;
          this.deps.onDialogue('You', 'Ground rules—stay on foot or glide. Fly mode pauses the timer.');
        }
      } else {
        state.flyWarnCooldown = Math.max(0, state.flyWarnCooldown - step);
        state.remaining -= step;
        if (state.remaining <= 0) {
          this.passActive();
          return;
        }
      }
    } else {
      state.remaining -= step;
      if (state.remaining <= 0) {
        this.failActive('Time ran out');
        return;
      }
    }

    // Check target completion
    if (mission.kind === 'delivery') {
      const t = mission.targets[0];
      if (this.reachedTarget(pos.x, pos.z, feet, this.targetRigs[0], t.radius)) {
        this.passActive();
        return;
      }
    } else if (mission.kind === 'checkpoints') {
      const t = mission.targets[state.stage];
      if (this.reachedTarget(pos.x, pos.z, feet, this.targetRigs[0], t.radius)) {
        state.stage += 1;
        if (state.stage >= mission.targets.length) {
          this.passActive();
          return;
        }
        const next = mission.targets[state.stage];
        this.assignTargetRig(this.targetRigs[0], next);
        this.rebuildBeaconSnapshot();
        this.deps.onPingMap(next.x, next.z, MAP_PING_GOLD);
        if (mission.id === 'valour-vault') {
          this.deps.onDialogue(
            'Friend',
            state.stage === 1
              ? 'USC cleared. Cut across to Raffles Hall.'
              : 'Raffles Hall done. Sprint back to Valour House!',
          );
        } else {
          const byBus = this.deps.isDrivingBus();
          this.deps.onDialogue(
            'Friend',
            state.stage === 1
              ? byBus
                ? 'Clean run past UCC. Next stop: Central Library.'
                : 'Cleared UCC. Keep moving toward Central Library.'
              : byBus
                ? 'Central Library cleared. Floor it to Yusof Ishak House.'
                : 'Library done. Final stretch to Yusof Ishak House.',
          );
        }
      }
    } else if (mission.kind === 'collect') {
      let picked = false;
      for (let i = 0; i < mission.targets.length; i++) {
        if (state.collected[i]) continue;
        const t = mission.targets[i];
        if (this.reachedTarget(pos.x, pos.z, feet, this.targetRigs[i], t.radius)) {
          state.collected[i] = true;
          this.targetRigs[i].group.visible = false;
          picked = true;
        }
      }
      if (picked) {
        let count = 0;
        let nextIdx = -1;
        let bestDistSq = Infinity;
        for (let i = 0; i < mission.targets.length; i++) {
          if (state.collected[i]) {
            count++;
          } else {
            const dx = mission.targets[i].x - pos.x;
            const dz = mission.targets[i].z - pos.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              nextIdx = i;
            }
          }
        }
        if (count >= mission.targets.length) {
          this.passActive();
          return;
        }
        this.rebuildBeaconSnapshot();
        if (nextIdx >= 0) {
          const next = mission.targets[nextIdx];
          this.deps.onPingMap(next.x, next.z, MAP_PING_GOLD);
        }
        this.deps.onDialogue(
          'Student',
          count === 1 ? 'One pack secured. Two more on the radar.' : 'Two down. One last pack left.',
        );
      }
    } else if (mission.kind === 'heist') {
      const t = mission.targets[state.stage];
      if (this.reachedTarget(pos.x, pos.z, feet, this.targetRigs[0], t.radius)) {
        if (state.stage === 0) {
          state.stage = 1;
          this.deps.setWanted(3);
          const next = mission.targets[1];
          this.assignTargetRig(this.targetRigs[0], next);
          this.rebuildBeaconSnapshot();
          this.deps.onPingMap(next.x, next.z, MAP_PING_GOLD);
          this.deps.onDialogue(
            'Dispatch',
            'All units: Bell Curve USB taken at YIH. Intercept the suspect before University Hall.',
            true,
          );
        } else {
          this.passActive();
          return;
        }
      }
    }

    this.syncActiveHud(pos.x, pos.z, timerPaused);
  }

  setHidden(hidden: boolean): void {
    if (this.disposed) return;
    this.hidden = hidden;
    this.root.visible = !hidden;
    this.syncCreditsPill();
    this.hudEl.hidden = hidden || this.current === null;
    const showBanner = !hidden && this.bannerTimer > 0;
    this.bannerEl.hidden = !showBanner;
    if (showBanner && !this.bannerFading) {
      this.bannerEl.classList.add('is-visible');
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.abort();
    if (this.popTimer) {
      window.clearTimeout(this.popTimer);
      this.popTimer = 0;
    }
    this.current = null;
    this.bannerTimer = 0;

    this.deps.scene.remove(this.root);
    this.idleRingGeo.dispose();
    this.idleFlatGeo.dispose();
    this.idleDiamondGeo.dispose();
    this.idleRingMat.dispose();
    this.idleDiamondMat.dispose();
    this.targetBeamGeo.dispose();
    this.targetRingGeo.dispose();
    this.targetFlatGeo.dispose();
    this.targetDiamondGeo.dispose();
    this.targetBeamMat.dispose();
    this.targetRingMat.dispose();
    this.targetDiamondMat.dispose();

    this.creditsEl.remove();
    this.hudEl.remove();
    this.bannerEl.remove();
  }

  private createIdleBeacon(x: number, z: number, hintY: number): GroundedBeacon {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(this.idleRingGeo, this.idleRingMat);
    ring.position.y = 0.375;
    ring.renderOrder = 2;

    const flat = new THREE.Mesh(this.idleFlatGeo, this.idleRingMat);
    flat.rotation.x = -Math.PI / 2;
    flat.position.y = 0.08;
    flat.renderOrder = 2;

    const diamond = new THREE.Mesh(this.idleDiamondGeo, this.idleDiamondMat);
    diamond.position.y = 2.6;
    diamond.scale.set(0.85, 1.35, 0.85);

    group.add(ring, flat, diamond);

    const y = this.resolveGround(x, z, hintY);
    group.position.set(x, y, z);

    return {
      x,
      z,
      hintY,
      y,
      grounded: this.deps.walk.loaded(x, z),
      group,
      diamond,
    };
  }

  private createTargetRig(): GroundedBeacon {
    const group = new THREE.Group();

    const beam = new THREE.Mesh(this.targetBeamGeo, this.targetBeamMat);
    beam.position.y = 12;
    beam.renderOrder = 2;

    const ring = new THREE.Mesh(this.targetRingGeo, this.targetRingMat);
    ring.position.y = 0.45;
    ring.renderOrder = 2;

    const flat = new THREE.Mesh(this.targetFlatGeo, this.targetRingMat);
    flat.rotation.x = -Math.PI / 2;
    flat.position.y = 0.08;
    flat.renderOrder = 2;

    const diamond = new THREE.Mesh(this.targetDiamondGeo, this.targetDiamondMat);
    diamond.position.y = 2.8;
    diamond.scale.set(0.85, 1.4, 0.85);

    group.add(beam, ring, flat, diamond);

    return {
      x: 0,
      z: 0,
      hintY: 0,
      y: 0,
      grounded: false,
      group,
      diamond,
    };
  }

  private assignTargetRig(rig: GroundedBeacon, spec: WaypointSpec): void {
    rig.x = spec.x;
    rig.z = spec.z;
    rig.hintY = spec.hintY;
    rig.y = this.resolveGround(spec.x, spec.z, spec.hintY);
    rig.grounded = this.deps.walk.loaded(spec.x, spec.z);
    rig.group.position.set(rig.x, rig.y, rig.z);
    rig.group.visible = true;
  }

  private resolveGround(x: number, z: number, hintY: number): number {
    const w = this.deps.walk;
    return w.floor(x, z, hintY + 8) ?? w.surfaceBelow(x, z, 240) ?? w.approxGround(x, z) ?? hintY;
  }

  private refreshGround(rig: GroundedBeacon): void {
    const loaded = this.deps.walk.loaded(rig.x, rig.z);
    if (!loaded) {
      rig.grounded = false;
      return;
    }
    if (!rig.grounded) {
      rig.y = this.resolveGround(rig.x, rig.z, rig.hintY);
      rig.group.position.y = rig.y;
      rig.grounded = true;
    }
  }

  private findNearbyStartIndex(): number {
    const pos = this.deps.getPlayerPos();
    const feet = this.deps.getPlayerFeet();
    const maxSq = START_RADIUS * START_RADIUS;
    let best = -1;
    let bestSq = maxSq;
    for (let i = 0; i < this.startBeacons.length; i++) {
      const b = this.startBeacons[i];
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= bestSq) continue;
      if (b.grounded && Math.abs(feet - b.y) > START_Y_TOLERANCE) continue;
      bestSq = dSq;
      best = i;
    }
    return best;
  }

  private reachedTarget(px: number, pz: number, feet: number, rig: GroundedBeacon, radius: number): boolean {
    const dx = px - rig.x;
    const dz = pz - rig.z;
    if (dx * dx + dz * dz > radius * radius) return false;
    if (rig.grounded && Math.abs(feet - rig.y) > TARGET_Y_TOLERANCE) return false;
    return true;
  }

  private startMission(index: number): void {
    const mission = MISSIONS[index];
    this.hideBanner();

    this.current = {
      index,
      remaining: mission.timeLimit,
      stage: 0,
      collected: mission.targets.map(() => false),
      flyWarnCooldown: 0,
    };

    for (const b of this.startBeacons) b.group.visible = false;
    for (const r of this.targetRigs) r.group.visible = false;

    if (mission.kind === 'collect') {
      for (let i = 0; i < mission.targets.length && i < this.targetRigs.length; i++) {
        this.assignTargetRig(this.targetRigs[i], mission.targets[i]);
      }
    } else if (mission.targets.length > 0) {
      this.assignTargetRig(this.targetRigs[0], mission.targets[0]);
    }

    if (mission.id === 'rogue-d1') {
      this.deps.setWanted(2);
    } else if (mission.id === 'rooster-escape') {
      this.deps.setForm('chicken');
      this.deps.setWanted(3);
    }

    this.rebuildBeaconSnapshot();
    this.syncCreditsPill();

    const pos = this.deps.getPlayerPos();
    this.hudEl.hidden = this.hidden;
    this.syncActiveHud(pos.x, pos.z, mission.kind === 'survive' && this.deps.isFlying());

    this.deps.onStartSfx();
    this.deps.onDialogue(mission.introSpeaker, mission.introLine);
    if (mission.kind === 'collect') {
      for (const t of mission.targets) this.deps.onPingMap(t.x, t.z, MAP_PING_GOLD);
    } else if (mission.targets.length > 0) {
      this.deps.onPingMap(mission.targets[0].x, mission.targets[0].z, MAP_PING_GOLD);
    }
    this.deps.wake();
  }

  private passActive(): void {
    if (this.current === null) return;
    const mission = MISSIONS[this.current.index];
    const droveBus = mission.id === 'rogue-d1' && this.deps.isDrivingBus();

    this._credits += mission.reward;
    this.completed.add(mission.id);
    this.saveProgress();

    this.clearActiveState();
    this.deps.onPassSfx();
    this.deps.onDialogue(
      mission.passSpeaker,
      droveBus ? 'Express service delivered. Took a hijacked D1 straight to YIH in record time.' : mission.passLine,
    );
    this.showBanner(true, `+$${mission.reward} Meal Credits`);
    this.deps.wake();
  }

  private clearActiveState(): void {
    this.current = null;
    for (const r of this.targetRigs) r.group.visible = false;
    for (const b of this.startBeacons) b.group.visible = true;
    this.hudEl.hidden = true;
    this.rebuildBeaconSnapshot();
    this.syncCreditsPill();
  }

  private rebuildBeaconSnapshot(): void {
    const list: MissionBeacon[] = [];
    if (this.current === null) {
      for (const m of MISSIONS) {
        list.push({ x: m.start.x, z: m.start.z, label: m.title, active: false });
      }
    } else {
      const m = MISSIONS[this.current.index];
      if (m.kind === 'collect') {
        for (let i = 0; i < m.targets.length; i++) {
          if (this.current.collected[i]) continue;
          const t = m.targets[i];
          list.push({ x: t.x, z: t.z, label: t.label, active: true });
        }
      } else if (m.targets.length > 0 && this.current.stage < m.targets.length) {
        const t = m.targets[this.current.stage];
        list.push({ x: t.x, z: t.z, label: t.label, active: true });
      }
    }
    this.beaconSnapshot = list;
  }

  private syncCreditsPill(): void {
    const show = !this.hidden && (this._credits > 0 || this.current !== null);
    this.creditsEl.hidden = !show;
    if (!show) return;

    const creditsText = `$${this._credits}`;
    if (creditsText !== this.lastCreditsText) {
      this.lastCreditsText = creditsText;
      this.creditsValueEl.textContent = creditsText;
    }

    const doneText = `${this.completed.size}/${MISSIONS.length}`;
    if (doneText !== this.lastDoneText) {
      this.lastDoneText = doneText;
      this.creditsDoneEl.textContent = doneText;
    }
  }

  private syncActiveHud(px: number, pz: number, timerPaused: boolean): void {
    if (this.current === null) return;
    const state = this.current;
    const mission = MISSIONS[state.index];

    if (mission.title !== this.lastTitleText) {
      this.lastTitleText = mission.title;
      this.titleEl.textContent = mission.title;
    }

    let objective = '';
    let distMeters: number | null = null;

    if (mission.kind === 'delivery') {
      objective = 'Deliver coffee to Computing';
      const t = mission.targets[0];
      distMeters = Math.round(Math.hypot(t.x - px, t.z - pz));
    } else if (mission.kind === 'checkpoints') {
      const t = mission.targets[state.stage];
      objective = `Reach ${t.label} (${state.stage + 1}/${mission.targets.length})`;
      distMeters = Math.round(Math.hypot(t.x - px, t.z - pz));
    } else if (mission.kind === 'collect') {
      let remainingCount = 0;
      let nearest = Infinity;
      for (let i = 0; i < mission.targets.length; i++) {
        if (state.collected[i]) continue;
        remainingCount++;
        const d = Math.hypot(mission.targets[i].x - px, mission.targets[i].z - pz);
        if (d < nearest) nearest = d;
      }
      const grabbed = mission.targets.length - remainingCount;
      objective = `Recover supply packs (${grabbed}/${mission.targets.length})`;
      if (Number.isFinite(nearest)) distMeters = Math.round(nearest);
    } else if (mission.kind === 'survive') {
      objective = timerPaused ? 'Land or glide—Fly pauses timer' : 'Survive 3-star chase on foot or glide';
    } else {
      const t = mission.targets[state.stage];
      objective =
        state.stage === 0 ? 'Grab Bell Curve USB at YIH' : 'Escape to University Hall';
      distMeters = Math.round(Math.hypot(t.x - px, t.z - pz));
    }

    if (objective !== this.lastObjText) {
      this.lastObjText = objective;
      this.objEl.textContent = objective;
    }

    const hideDist = distMeters === null;
    if (hideDist !== this.lastDistHidden) {
      this.lastDistHidden = hideDist;
      this.distEl.hidden = hideDist;
    }
    if (distMeters !== null) {
      const distText = `${distMeters} m`;
      if (distText !== this.lastDistText) {
        this.lastDistText = distText;
        this.distEl.textContent = distText;
      }
    }

    const clockText = formatClock(state.remaining);
    if (clockText !== this.lastTimerText) {
      this.lastTimerText = clockText;
      this.timerEl.textContent = clockText;
    }

    const urgent = mission.kind !== 'survive' && state.remaining <= 15;
    if (urgent !== this.lastTimerUrgent) {
      this.lastTimerUrgent = urgent;
      this.timerEl.classList.toggle('is-urgent', urgent);
    }
    if (timerPaused !== this.lastTimerPaused) {
      this.lastTimerPaused = timerPaused;
      this.timerEl.classList.toggle('is-paused', timerPaused);
    }
  }

  private showBanner(passed: boolean, detail: string): void {
    this.bannerTimer = BANNER_DURATION;
    this.bannerFading = false;
    this.bannerEl.classList.toggle('is-pass', passed);
    this.bannerEl.classList.toggle('is-fail', !passed);
    this.bannerEl.classList.remove('is-fading');
    this.bannerTitleEl.textContent = passed ? 'Mission passed' : 'Mission failed';
    this.bannerDetailEl.textContent = detail;
    this.bannerEl.hidden = this.hidden;
    if (!this.hidden) {
      // Force transition start cleanly on re-trigger
      this.bannerEl.classList.remove('is-visible');
      void this.bannerEl.offsetWidth;
      this.bannerEl.classList.add('is-visible');
    }
  }

  private hideBanner(): void {
    this.bannerTimer = 0;
    this.bannerFading = false;
    this.bannerEl.classList.remove('is-visible', 'is-fading', 'is-pass', 'is-fail');
    this.bannerEl.hidden = true;
  }

  private loadProgress(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const data = parsed as { credits?: unknown; completed?: unknown };
      if (typeof data.credits === 'number' && Number.isFinite(data.credits) && data.credits > 0) {
        this._credits = Math.floor(data.credits);
      }
      if (Array.isArray(data.completed)) {
        for (const id of data.completed) {
          if (typeof id === 'string' && VALID_IDS.has(id)) {
            this.completed.add(id);
          }
        }
      }
    } catch {
      // Ignore storage access or malformed JSON errors.
    }
  }

  private saveProgress(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          credits: this._credits,
          completed: Array.from(this.completed),
        }),
      );
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }
}
