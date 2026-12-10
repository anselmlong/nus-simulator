/**
 * Quest system: definitions, sequential objective tracking, localStorage
 * persistence, quest log panel (J) and the on-screen quest tracker plate.
 */

export type ObjectiveDef =
  | {
      kind: 'goto';
      label: string;
      place: string;
      x: number;
      z: number;
      radius: number;
      /** Only counts once the player is off the bus (e.g. "Alight at ...") */
      onFoot?: boolean;
    }
  | { kind: 'talk'; label: string; npc: string; node: string }
  | { kind: 'ride'; label: string; routes: string[]; meters: number }
  | { kind: 'canteens'; label: string; count: number; /** canteen ids that don't count (e.g. the giver's own) */ exclude?: string[] }
  | { kind: 'escort'; label: string; npc: string; place: string; x: number; z: number; radius: number };

export interface QuestDef {
  id: string;
  title: string;
  /** NPC id who offers the quest */
  giver: string;
  /** Where the giver stands, for the quest log hint */
  giverPlace: string;
  blurb: string;
  reward: string;
  requires?: string[];
  /** Giver dialogue node when the quest is available */
  offer: string;
  /** Giver dialogue node while the quest is active */
  remind: string;
  objectives: ObjectiveDef[];
  /** Dialogue auto-opened when the quest completes */
  finale?: { npc: string; node: string };
}

interface QuestProgress {
  step: number;
  meters: number;
  canteens: string[];
}

interface SavedQuests {
  v: 1;
  active: Record<string, QuestProgress>;
  done: string[];
  tracked: string | null;
}

export interface QuestEvents {
  onStarted(q: QuestDef): void;
  onObjectiveDone(q: QuestDef, obj: ObjectiveDef, nextObj: ObjectiveDef | null): void;
  onCompleted(q: QuestDef): void;
  onChanged(): void;
  onLogToggle(open: boolean): void;
}

export interface QuestTickCtx {
  x: number;
  z: number;
  ridingRoute: string | null;
  /** Ground distance moved this frame (only meaningful while riding) */
  movedMeters: number;
}

export interface WorldCanteen {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
}

const STORAGE_KEY = 'nusSim.quests.v1';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDist(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} KM`;
  return `${Math.max(0, Math.round(m / 5) * 5)} M`;
}

export class QuestSystem {
  public readonly defs: QuestDef[];
  private readonly byId = new Map<string, QuestDef>();
  private readonly canteens: WorldCanteen[];
  private readonly ev: QuestEvents;
  private readonly npcNames: Record<string, string>;

  private active = new Map<string, QuestProgress>();
  private done = new Set<string>();
  public tracked: string | null = null;

  // UI
  private readonly logEl: HTMLDivElement;
  private readonly logBodyEl: HTMLDivElement;
  private readonly logCountEl: HTMLSpanElement;
  private readonly trackEl: HTMLDivElement;
  private readonly trackTitleEl: HTMLDivElement;
  private readonly trackObjEl: HTMLDivElement;
  private readonly trackDistEl: HTMLSpanElement;
  private lastDistText = '';
  public logOpen = false;

  constructor(
    defs: QuestDef[],
    canteens: WorldCanteen[],
    npcNames: Record<string, string>,
    uiRoot: HTMLElement,
    trackerHost: HTMLElement,
    ev: QuestEvents
  ) {
    this.defs = defs;
    for (const d of defs) this.byId.set(d.id, d);
    this.canteens = canteens;
    this.npcNames = npcNames;
    this.ev = ev;
    this.load();

    // Quest log panel
    this.logEl = document.createElement('div');
    this.logEl.className = 'qlog hidden';
    this.logEl.setAttribute('role', 'dialog');
    this.logEl.setAttribute('aria-label', 'Quest log');
    this.logEl.innerHTML = `
      <div class="qlog-head">
        <h2 class="qlog-title">Quests</h2>
        <span class="qlog-count">0/0</span>
        <button type="button" class="qlog-close" aria-label="Close quest log"><span class="kbd">J</span></button>
      </div>
      <div class="qlog-body"></div>
    `;
    uiRoot.appendChild(this.logEl);
    this.logBodyEl = this.logEl.querySelector('.qlog-body') as HTMLDivElement;
    this.logCountEl = this.logEl.querySelector('.qlog-count') as HTMLSpanElement;
    this.logEl.querySelector('.qlog-close')?.addEventListener('click', () => this.setLogOpen(false));
    this.logBodyEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-track]');
      if (!btn) return;
      this.tracked = btn.dataset.track ?? null;
      this.save();
      this.renderLog();
      this.lastDistText = '';
      this.renderTracker();
      this.ev.onChanged();
    });
    this.logEl.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Tracker plate
    this.trackEl = document.createElement('div');
    this.trackEl.className = 'qtrack hidden';
    this.trackEl.innerHTML = `
      <div class="qtrack-head">
        <div class="qtrack-title"></div>
        <span class="qtrack-dist"></span>
      </div>
      <div class="qtrack-obj"></div>
    `;
    trackerHost.appendChild(this.trackEl);
    this.trackTitleEl = this.trackEl.querySelector('.qtrack-title') as HTMLDivElement;
    this.trackObjEl = this.trackEl.querySelector('.qtrack-obj') as HTMLDivElement;
    this.trackDistEl = this.trackEl.querySelector('.qtrack-dist') as HTMLSpanElement;
    this.renderTracker();
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------
  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as Partial<SavedQuests>;
      if (s.done) for (const id of s.done) if (this.byId.has(id)) this.done.add(id);
      if (s.active) {
        for (const [id, p] of Object.entries(s.active)) {
          const def = this.byId.get(id);
          if (!def || this.done.has(id)) continue;
          this.active.set(id, {
            step: Math.min(Math.max(0, p.step | 0), def.objectives.length - 1),
            meters: Number(p.meters) || 0,
            canteens: Array.isArray(p.canteens) ? p.canteens.slice(0, 12) : [],
          });
        }
      }
      if (s.tracked && this.active.has(s.tracked)) this.tracked = s.tracked;
    } catch {
      // corrupt or unavailable storage: start fresh
    }
  }

  private save(): void {
    try {
      const s: SavedQuests = {
        v: 1,
        active: Object.fromEntries(this.active),
        done: [...this.done],
        tracked: this.tracked,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // storage unavailable (private mode / quota): progress is session-only
    }
  }

  public reset(): void {
    this.active.clear();
    this.done.clear();
    this.tracked = null;
    this.save();
    this.refreshAll();
  }

  // ---------------------------------------------------------------------------
  // Queries
  // ---------------------------------------------------------------------------
  public get(id: string): QuestDef | undefined {
    return this.byId.get(id);
  }

  public isDone(id: string): boolean {
    return this.done.has(id);
  }

  public isActive(id: string): boolean {
    return this.active.has(id);
  }

  public isAvailable(id: string): boolean {
    const d = this.byId.get(id);
    if (!d || this.done.has(id) || this.active.has(id)) return false;
    return !d.requires || d.requires.every((r) => this.done.has(r));
  }

  public currentObjective(id: string): ObjectiveDef | null {
    const p = this.active.get(id);
    const d = this.byId.get(id);
    if (!p || !d) return null;
    return d.objectives[p.step] ?? null;
  }

  public progressOf(id: string): QuestProgress | undefined {
    return this.active.get(id);
  }

  public activeIds(): IterableIterator<string> {
    return this.active.keys();
  }

  public doneCount(): number {
    return this.done.size;
  }

  /** Talk objective node for this NPC, if any active quest wants it now. */
  public talkTarget(npcId: string): { quest: QuestDef; node: string } | null {
    for (const [id, p] of this.active) {
      const d = this.byId.get(id)!;
      const o = d.objectives[p.step];
      if (o && o.kind === 'talk' && o.npc === npcId) return { quest: d, node: o.node };
    }
    return null;
  }

  /** NPC id that should follow the player (escort objective). */
  public escortNpc(): string | null {
    for (const [id, p] of this.active) {
      const o = this.byId.get(id)!.objectives[p.step];
      if (o && o.kind === 'escort') return o.npc;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------
  public start(id: string): boolean {
    if (!this.isAvailable(id)) return false;
    const d = this.byId.get(id)!;
    this.active.set(id, { step: 0, meters: 0, canteens: [] });
    this.tracked = id;
    this.save();
    this.ev.onStarted(d);
    this.refreshAll();
    return true;
  }

  public abandon(id: string): void {
    if (!this.active.delete(id)) return;
    if (this.tracked === id) this.tracked = this.firstActive();
    this.save();
    this.refreshAll();
  }

  /** Called when the player opens dialogue with an NPC. */
  public notifyTalk(npcId: string): void {
    const t = this.talkTarget(npcId);
    if (t) this.advance(t.quest.id);
  }

  private firstActive(): string | null {
    const it = this.active.keys().next();
    return it.done ? null : it.value;
  }

  private advance(id: string): void {
    const p = this.active.get(id);
    const d = this.byId.get(id);
    if (!p || !d) return;
    const obj = d.objectives[p.step];
    p.step++;
    p.meters = 0;
    if (p.step >= d.objectives.length) {
      this.active.delete(id);
      this.done.add(id);
      if (this.tracked === id) this.tracked = this.firstActive();
      this.save();
      this.ev.onCompleted(d);
    } else {
      this.save();
      this.ev.onObjectiveDone(d, obj, d.objectives[p.step]);
    }
    this.refreshAll();
  }

  private refreshAll(): void {
    this.lastDistText = '';
    this.renderTracker();
    if (this.logOpen) this.renderLog();
    this.ev.onChanged();
  }

  /** Per-frame objective checks (allocation-free in the steady state). */
  public update(ctx: QuestTickCtx): void {
    if (this.active.size === 0) return;
    let toAdvance: string | null = null;
    for (const [id, p] of this.active) {
      const d = this.byId.get(id)!;
      const o = d.objectives[p.step];
      if (!o) continue;
      if (o.kind === 'goto' || o.kind === 'escort') {
        // Escorts (follower is hidden on the bus) and "alight" goals need the player on foot
        if (ctx.ridingRoute && (o.kind === 'escort' || o.onFoot)) continue;
        const dx = ctx.x - o.x;
        const dz = ctx.z - o.z;
        if (dx * dx + dz * dz <= o.radius * o.radius) toAdvance = id;
      } else if (o.kind === 'ride') {
        if (ctx.ridingRoute && o.routes.includes(ctx.ridingRoute)) {
          const before = Math.floor(p.meters / 25);
          p.meters += ctx.movedMeters;
          if (p.meters >= o.meters) toAdvance = id;
          else if (Math.floor(p.meters / 25) !== before) {
            // Live counter on the tracker plate + persist progress mid-ride
            this.save();
            if (this.tracked === id) this.renderTracker();
          }
        }
      } else if (o.kind === 'canteens') {
        for (let i = 0; i < this.canteens.length; i++) {
          const c = this.canteens[i];
          const dx = ctx.x - c.x;
          const dz = ctx.z - c.z;
          if (dx * dx + dz * dz <= c.radius * c.radius && !p.canteens.includes(c.id) && !o.exclude?.includes(c.id)) {
            p.canteens.push(c.id);
            this.save();
            this.ev.onObjectiveDone(d, { kind: 'goto', label: `Ate at ${c.name}`, place: c.name, x: c.x, z: c.z, radius: c.radius }, o);
            this.lastDistText = '';
            if (p.canteens.length >= o.count) toAdvance = id;
            else this.renderTracker();
          }
        }
      }
      if (toAdvance) break;
    }
    if (toAdvance) this.advance(toAdvance);
  }

  /** Waypoint for the tracked quest. npcPos resolves live NPC positions. */
  public waypoint(
    px: number,
    pz: number,
    npcPos: (id: string) => { x: number; z: number } | null,
    stopFor: (routes: string[], px: number, pz: number) => { x: number; z: number; name: string } | null,
    out: { x: number; z: number; radius: number; label: string }
  ): boolean {
    if (!this.tracked) return false;
    const p = this.active.get(this.tracked);
    const d = this.byId.get(this.tracked);
    if (!p || !d) return false;
    const o = d.objectives[p.step];
    if (!o) return false;
    switch (o.kind) {
      case 'goto':
      case 'escort':
        out.x = o.x;
        out.z = o.z;
        out.radius = o.radius;
        out.label = o.place;
        return true;
      case 'talk': {
        const np = npcPos(o.npc);
        if (!np) return false;
        out.x = np.x;
        out.z = np.z;
        out.radius = 3;
        out.label = this.npcNames[o.npc] ?? o.npc;
        return true;
      }
      case 'ride': {
        const s = stopFor(o.routes, px, pz);
        if (!s) return false;
        out.x = s.x;
        out.z = s.z;
        out.radius = 6;
        out.label = `${s.name} stop`;
        return true;
      }
      case 'canteens': {
        let best: WorldCanteen | null = null;
        let bestD = Infinity;
        for (const c of this.canteens) {
          if (p.canteens.includes(c.id) || o.exclude?.includes(c.id)) continue;
          const dd = (c.x - px) * (c.x - px) + (c.z - pz) * (c.z - pz);
          if (dd < bestD) {
            bestD = dd;
            best = c;
          }
        }
        if (!best) return false;
        out.x = best.x;
        out.z = best.z;
        out.radius = best.radius;
        out.label = best.name;
        return true;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // UI
  // ---------------------------------------------------------------------------
  private objectiveText(o: ObjectiveDef, p?: QuestProgress): string {
    if (o.kind === 'ride' && p) {
      return `${o.label} (${Math.min(o.meters, Math.round(p.meters / 25) * 25)}/${o.meters} m)`;
    }
    if (o.kind === 'canteens' && p) {
      return `${o.label} (${p.canteens.length}/${o.count})`;
    }
    return o.label;
  }

  public setTrackerDistance(m: number | null): void {
    const txt = m === null ? '' : fmtDist(m);
    if (txt !== this.lastDistText) {
      this.lastDistText = txt;
      this.trackDistEl.textContent = txt;
      // Ride/canteen counters live in the objective line; refresh alongside
      if (this.tracked) {
        const o = this.currentObjective(this.tracked);
        if (o) this.trackObjEl.textContent = this.objectiveText(o, this.active.get(this.tracked));
      }
    }
  }

  private renderTracker(): void {
    const id = this.tracked;
    const d = id ? this.byId.get(id) : undefined;
    const p = id ? this.active.get(id) : undefined;
    if (!d || !p) {
      this.trackEl.classList.add('hidden');
      return;
    }
    const o = d.objectives[p.step];
    this.trackTitleEl.textContent = d.title;
    this.trackObjEl.textContent = o ? this.objectiveText(o, p) : '';
    this.trackEl.classList.remove('hidden');
  }

  public toggleLog(): void {
    this.setLogOpen(!this.logOpen);
  }

  public setLogOpen(open: boolean): void {
    if (this.logOpen === open) return;
    this.logOpen = open;
    this.logEl.classList.toggle('hidden', !open);
    if (open) this.renderLog();
    this.ev.onLogToggle(open);
  }

  private renderLog(): void {
    this.logCountEl.textContent = `${this.done.size}/${this.defs.length}`;
    const activeHtml: string[] = [];
    const availHtml: string[] = [];
    const lockedHtml: string[] = [];
    const doneHtml: string[] = [];

    for (const d of this.defs) {
      const p = this.active.get(d.id);
      if (p) {
        const tracked = this.tracked === d.id;
        const steps = d.objectives
          .map((o, i) => {
            const state = i < p.step ? 'done' : i === p.step ? 'now' : 'todo';
            return `<li class="qobj ${state}">${escapeHtml(this.objectiveText(o, i === p.step ? p : undefined))}</li>`;
          })
          .join('');
        activeHtml.push(`
          <article class="qcard${tracked ? ' tracked' : ''}">
            <div class="qcard-head">
              <h3>${escapeHtml(d.title)}</h3>
              ${
                tracked
                  ? '<span class="qtag">Tracking</span>'
                  : `<button type="button" class="qtrack-btn" data-track="${d.id}">Track</button>`
              }
            </div>
            <p class="qcard-blurb">${escapeHtml(d.blurb)}</p>
            <ol class="qobjs">${steps}</ol>
            <p class="qcard-reward">Reward · ${escapeHtml(d.reward)}</p>
          </article>`);
      } else if (this.done.has(d.id)) {
        doneHtml.push(`<li class="qdone"><span>${escapeHtml(d.title)}</span><span class="qdone-r">${escapeHtml(d.reward)}</span></li>`);
      } else if (this.isAvailable(d.id)) {
        availHtml.push(
          `<li class="qavail"><span class="qavail-t">${escapeHtml(d.title)}</span><span class="qavail-h">Talk to ${escapeHtml(this.npcNames[d.giver] ?? d.giver)} · ${escapeHtml(d.giverPlace)}</span></li>`
        );
      } else {
        lockedHtml.push(`<li class="qavail locked"><span class="qavail-t">${escapeHtml(d.title)}</span><span class="qavail-h">Locked · finish an earlier quest first</span></li>`);
      }
    }

    this.logBodyEl.innerHTML = `
      <section>
        <h4 class="qsec">Active</h4>
        ${activeHtml.length ? activeHtml.join('') : '<p class="qempty">No active quests. Look for the marker above a named character and press E to talk.</p>'}
      </section>
      ${
        availHtml.length || lockedHtml.length
          ? `<section><h4 class="qsec">Available</h4><ul class="qlist">${availHtml.join('')}${lockedHtml.join('')}</ul></section>`
          : ''
      }
      ${doneHtml.length ? `<section><h4 class="qsec">Completed</h4><ul class="qlist">${doneHtml.join('')}</ul></section>` : ''}
    `;
  }
}
