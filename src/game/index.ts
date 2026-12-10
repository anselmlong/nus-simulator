/**
 * CampusGame — glue between named NPCs, dialogue, quests and the waypoint.
 * main.ts owns input routing and calls into this via a small API.
 */
import * as THREE from 'three';
import type { BusStopDef, MoveMode, TerrainQuery, WorldData } from '../types';
import type { NpcAndWildlifeSystem, TalkableStudent } from '../living/npcs';
import { NAMED_NPCS, QUESTS, DIALOGUE, STUDENT_TOPICS } from './content';
import { NamedNpcSystem } from './characters';
import { DialoguePanel, type DialogueChoice } from './dialogue';
import { QuestSystem, type QuestDef } from './quests';
import { QuestWaypoint } from './waypoint';

export interface CampusGameDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  world: WorldData;
  terrain: TerrainQuery;
  living: NpcAndWildlifeSystem;
  toast(msg: string, accent: boolean): void;
  getPlayerName(): string;
  sfx: {
    click(): void;
    objective(): void;
    complete(): void;
  };
  /** Called whenever a game UI opens/closes so main can re-sync player input. */
  onUiChange(): void;
}

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  mode: MoveMode;
  speed: number;
  ridingRoute: string | null;
}

const NPC_TALK_DIST = 4;
const STUDENT_TALK_DIST = 2.4;

export class CampusGame {
  private readonly d: CampusGameDeps;
  public readonly npcs: NamedNpcSystem;
  public readonly quests: QuestSystem;
  private readonly dialogue: DialoguePanel;
  private readonly waypoint: QuestWaypoint;
  private readonly npcNames: Record<string, string> = {};

  // Interaction candidate (resolved by findInteractable)
  private candNpc: string | null = null;
  private candStudent: TalkableStudent | null = null;
  private readonly nearOut = { d: 0 };

  private talkingStudent = -1;
  private pointerWasLocked = false;
  private studentTopic = 0;
  private closingViaEscape = false;

  private lastX = 0;
  private lastZ = 0;
  private haveLast = false;
  private readonly wpOut = { x: 0, z: 0, radius: 0, label: '' };
  private pendingFinale: QuestDef | null = null;

  constructor(deps: CampusGameDeps) {
    this.d = deps;
    for (const n of NAMED_NPCS) this.npcNames[n.id] = n.name;

    this.npcs = new NamedNpcSystem(deps.scene, deps.terrain, NAMED_NPCS);

    this.dialogue = new DialoguePanel(deps.uiRoot, DIALOGUE, {
      onChoice: (c: DialogueChoice) => this.onChoice(c),
      onClose: (viaGesture) => this.onDialogueClose(viaGesture),
      onBlip: () => deps.sfx.click(),
    });

    const trackerHost = deps.uiRoot.querySelector<HTMLElement>('.hud-top-left') ?? deps.uiRoot;
    this.quests = new QuestSystem(
      QUESTS,
      deps.world.canteens.map((c) => ({ id: c.id, name: c.name, x: c.x, z: c.z, radius: c.radius })),
      this.npcNames,
      deps.uiRoot,
      trackerHost,
      {
        onStarted: (q) => {
          deps.sfx.objective();
          deps.toast(`Quest started · ${q.title}`, true);
        },
        onObjectiveDone: (_q, obj, next) => {
          deps.sfx.objective();
          deps.toast(next ? `${obj.label} · Next: ${next.label}` : obj.label, true);
        },
        onCompleted: (q) => {
          deps.sfx.complete();
          deps.toast(`Quest complete · ${q.title} · Reward: ${q.reward}`, true);
          if (q.finale) this.pendingFinale = q;
        },
        onChanged: () => this.refreshWorldState(),
        onLogToggle: (open) => {
          deps.onUiChange();
          if (!open) this.restoreLock(!this.closingViaEscape);
          this.closingViaEscape = false;
        },
      }
    );

    // NPCs that moved after finishing a quest in an earlier session
    for (const n of NAMED_NPCS) {
      if (n.movesAfter && this.quests.isDone(n.movesAfter.quest)) {
        this.npcs.relocate(n.id, n.movesAfter.x, n.movesAfter.z, n.movesAfter.yaw);
      }
    }

    this.waypoint = new QuestWaypoint(deps.scene, deps.uiRoot, deps.terrain);
    this.refreshWorldState();
  }

  // ---------------------------------------------------------------------------
  // State -> world (markers, follower)
  // ---------------------------------------------------------------------------
  private refreshWorldState(): void {
    this.npcs.clearMarkers();
    for (const q of this.quests.defs) {
      if (this.quests.isAvailable(q.id)) this.npcs.setMarker(q.giver, 'offer');
    }
    for (const id of this.quests.activeIds()) {
      const o = this.quests.currentObjective(id);
      if (o && o.kind === 'talk') this.npcs.setMarker(o.npc, 'target');
    }
    this.npcs.setFollower(this.quests.escortNpc());
  }

  // ---------------------------------------------------------------------------
  // Interaction
  // ---------------------------------------------------------------------------
  /**
   * Resolve the nearest talkable character. Returns its distance (m) or -1.
   * main.ts compares this with bus/cat distances to pick one interactable.
   */
  public findInteractable(x: number, y: number, z: number): number {
    this.candNpc = null;
    this.candStudent = null;
    if (this.dialogue.isOpen) return -1;
    const id = this.npcs.nearest(x, y, z, NPC_TALK_DIST, this.nearOut);
    if (id && id !== this.npcs.followerId) {
      this.candNpc = id;
      return this.nearOut.d;
    }
    const s = this.d.living.getNearestStudent(x, y, z, STUDENT_TALK_DIST);
    if (s) {
      this.candStudent = s;
      return Math.hypot(s.x - x, s.z - z);
    }
    // Escort follower is still talkable, but lowest priority
    if (id) {
      this.candNpc = id;
      return this.nearOut.d + 2;
    }
    return -1;
  }

  public interactLabel(): string {
    if (this.candNpc) return `Talk to ${this.npcNames[this.candNpc]}`;
    if (this.candStudent) return 'Chat with student';
    return '';
  }

  /** Open dialogue with the current candidate (call after findInteractable). */
  public interact(px: number, pz: number): boolean {
    if (this.candNpc) return this.talkTo(this.candNpc);
    if (this.candStudent) {
      const s = this.candStudent;
      this.talkingStudent = s.index;
      this.d.living.holdStudent(s.index, 60, px, pz);
      const node = STUDENT_TOPICS[this.studentTopic++ % STUDENT_TOPICS.length];
      this.captureLock();
      const ok = this.dialogue.open(
        { name: 'NUS Student', role: `Year ${s.year} · ${s.faculty}` },
        node,
        { player: this.d.getPlayerName() }
      );
      this.d.onUiChange();
      return ok;
    }
    return false;
  }

  private nodeFor(npcId: string): string {
    const talk = this.quests.talkTarget(npcId);
    if (talk) return talk.node;
    for (const q of this.quests.defs) {
      if (q.giver === npcId && this.quests.isActive(q.id)) return q.remind;
    }
    for (const q of this.quests.defs) {
      if (q.giver === npcId && this.quests.isAvailable(q.id)) return q.offer;
    }
    return this.npcs.getDef(npcId)?.root ?? '';
  }

  public talkTo(npcId: string): boolean {
    const def = this.npcs.getDef(npcId);
    if (!def) return false;
    const node = this.nodeFor(npcId);
    this.captureLock();
    this.npcs.talkingId = npcId;
    const ok = this.dialogue.open({ name: def.name, role: def.role }, node, { player: this.d.getPlayerName() });
    // Talk objectives complete as soon as the conversation starts
    if (ok) this.quests.notifyTalk(npcId);
    this.d.onUiChange();
    return ok;
  }

  private onChoice(c: DialogueChoice): void {
    if (c.start) this.quests.start(c.start);
  }

  private onDialogueClose(viaGesture: boolean): void {
    this.npcs.talkingId = null;
    if (this.talkingStudent >= 0) {
      this.d.living.releaseStudent(this.talkingStudent);
      this.talkingStudent = -1;
    }
    this.d.onUiChange();
    this.restoreLock(viaGesture);
  }

  private captureLock(): void {
    if (this.isUiOpen()) return;
    this.pointerWasLocked = document.pointerLockElement === this.d.canvas;
  }

  private restoreLock(viaGesture: boolean): void {
    if (!this.pointerWasLocked || !viaGesture || this.isUiOpen()) return;
    this.pointerWasLocked = false;
    try {
      const r = this.d.canvas.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
    } catch {
      // user can click the canvas to re-lock
    }
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------
  public isUiOpen(): boolean {
    return this.dialogue.isOpen || this.quests.logOpen;
  }

  public isDialogueOpen(): boolean {
    return this.dialogue.isOpen;
  }

  /** Returns true when the key was consumed. */
  public handleKey(e: KeyboardEvent, typing: boolean): boolean {
    if (this.dialogue.isOpen) {
      e.preventDefault();
      return this.dialogue.handleKey(e);
    }
    if (typing) return false;
    if (this.quests.logOpen && (e.code === 'Escape' || e.code === 'KeyJ')) {
      e.preventDefault();
      this.closingViaEscape = e.code === 'Escape';
      this.quests.setLogOpen(false);
      return true;
    }
    if (e.code === 'KeyJ' && !e.repeat) {
      e.preventDefault();
      this.toggleLog();
      return true;
    }
    return false;
  }

  public toggleLog(): void {
    if (this.dialogue.isOpen) return;
    if (!this.quests.logOpen) this.captureLock();
    this.quests.toggleLog();
  }

  /** Close every game UI (e.g. returning to title). */
  public closeAll(): void {
    this.closingViaEscape = true;
    this.dialogue.close(false);
    this.quests.setLogOpen(false);
    this.closingViaEscape = false;
  }

  // ---------------------------------------------------------------------------
  // Frame update
  // ---------------------------------------------------------------------------
  public update(dt: number, p: PlayerPose, raining: boolean, playing: boolean): void {
    this.npcs.update(dt, p, raining);

    if (!playing) {
      this.waypoint.hide();
      this.haveLast = false;
      return;
    }

    let moved = 0;
    if (this.haveLast) moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ);
    if (moved > 50) moved = 0; // teleport
    this.lastX = p.x;
    this.lastZ = p.z;
    this.haveLast = true;

    this.quests.update({ x: p.x, z: p.z, ridingRoute: p.ridingRoute, movedMeters: moved });

    // Quest finale dialogue (e.g. Lukas at LT27) once nothing else is open
    if (this.pendingFinale && !this.isUiOpen()) {
      const q = this.pendingFinale;
      this.pendingFinale = null;
      const npcId = q.finale!.npc;
      const def = this.npcs.getDef(npcId);
      this.npcs.setFollower(null);
      // A lagging follower (e.g. the player sprinted/teleported the last stretch)
      // would otherwise deliver the finale from 30 m away: bring them alongside.
      const np = this.npcs.getPos(npcId);
      if (np && Math.hypot(np.x - p.x, np.z - p.z) > 6) {
        // In front of the player (forward = sin/cos yaw), facing them
        const sx = p.x + Math.sin(p.yaw) * 2.6;
        const sz = p.z + Math.cos(p.yaw) * 2.6;
        this.npcs.relocate(npcId, sx, sz, Math.atan2(p.x - sx, p.z - sz));
      }
      this.npcs.settleHere(npcId);
      if (def) {
        this.captureLock();
        this.npcs.talkingId = npcId;
        this.dialogue.open({ name: def.name, role: def.role }, q.finale!.node, { player: this.d.getPlayerName() });
        this.d.onUiChange();
      }
    }

    // Waypoint
    const has = this.quests.waypoint(
      p.x,
      p.z,
      (id) => this.npcs.getPos(id),
      (routes, px, pz) => this.nearestStop(routes, px, pz),
      this.wpOut
    );
    const ridingRide = p.ridingRoute !== null && this.isTrackedRide();
    if (has && !ridingRide) {
      this.waypoint.set(this.wpOut.x, this.wpOut.z, this.wpOut.radius, this.wpOut.label);
      const dist = this.waypoint.update(dt, this.d.camera, p.x, p.z, this.isUiOpen());
      this.quests.setTrackerDistance(dist);
    } else {
      this.waypoint.hide();
      this.quests.setTrackerDistance(null);
    }
  }

  private isTrackedRide(): boolean {
    const t = this.quests.tracked;
    if (!t) return false;
    return this.quests.currentObjective(t)?.kind === 'ride';
  }

  private nearestStop(routes: string[], px: number, pz: number): BusStopDef | null {
    let best: BusStopDef | null = null;
    let bestD = Infinity;
    for (const s of this.d.world.busStops) {
      let ok = false;
      for (const r of s.routes) if (routes.includes(r)) ok = true;
      if (!ok) continue;
      const dd = (s.x - px) * (s.x - px) + (s.z - pz) * (s.z - pz);
      if (dd < bestD) {
        bestD = dd;
        best = s;
      }
    }
    return best;
  }
}
