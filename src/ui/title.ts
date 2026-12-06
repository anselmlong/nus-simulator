import * as THREE from 'three';
import type { AreaDef, PlayerAppearance, WorldData } from '../types';
import {
  BACKPACK_PALETTE,
  FACULTIES,
  HAIR_PALETTE,
  PANTS_PALETTE,
  SHOE_PALETTE,
  SKIN_PALETTE,
  TOP_PALETTE,
  randomStudentName,
  saveAppearance,
} from '../constants';

export type UiMode = 'title' | 'customize' | 'playing';

export interface TitleCallbacks {
  onPlay: () => void;
  onOpenCustomize: () => void;
  onCloseCustomize: () => void;
  onAppearanceChange: (app: PlayerAppearance) => void;
  onQuickTeleport: (x: number, z: number) => void;
}

interface FlyoverShot {
  name: string;
  subtitle: string;
  pos: [number, number, number];
  look: [number, number, number];
}

const HAIR_STYLES = ['Short', 'Parted', 'Bob', 'Ponytail', 'Buzz'];
const TOP_STYLES: { value: PlayerAppearance['topStyle']; label: string }[] = [
  { value: 'tee', label: 'Tee' },
  { value: 'hoodie', label: 'Hoodie' },
  { value: 'polo', label: 'Polo' },
];

const SHOT_DURATION = 9.0;
const FADE_WINDOW = 0.85;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class TitleAndCustomizerUI {
  private readonly container: HTMLElement;
  private readonly world: WorldData;
  private readonly callbacks: TitleCallbacks;

  private appearance: PlayerAppearance;
  private mode: UiMode = 'title';
  private ready = false;

  // Boot elements
  private bootEl: HTMLElement | null = null;
  private bootBarFill: HTMLElement | null = null;
  private bootStatusEl: HTMLElement | null = null;

  // Title & flyover elements
  private curtainEl: HTMLDivElement;
  private titleOverlayEl: HTMLDivElement;
  private onlineTextEl: HTMLSpanElement;
  private captionEl: HTMLDivElement;
  private captionNameEl: HTMLDivElement;
  private captionSubEl: HTMLDivElement;

  // Customizer elements
  private drawerEl: HTMLDivElement;
  private nameInputEl!: HTMLInputElement;
  private facultySelectEl!: HTMLSelectElement;
  private swatchGroups = new Map<keyof PlayerAppearance, HTMLButtonElement[]>();
  private hairStyleBtns: HTMLButtonElement[] = [];
  private topStyleBtns: HTMLButtonElement[] = [];

  // Flyover state
  private shots: FlyoverShot[] = [];
  private shotIdx = 0;
  private shotElapsed = 0;
  private lastCaptionIdx = -1;
  private readonly tmpLook = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    world: WorldData,
    initialAppearance: PlayerAppearance,
    callbacks: TitleCallbacks
  ) {
    this.container = container;
    this.world = world;
    this.callbacks = callbacks;
    this.appearance = { ...initialAppearance };

    this.shots = this.buildFlyoverShots(world.areas);
    this.initBootOverlay();

    // Dark fade curtain for cinematic flyover cuts
    this.curtainEl = document.createElement('div');
    this.curtainEl.className = 'flyover-curtain';
    this.container.appendChild(this.curtainEl);

    // Title overlay
    this.titleOverlayEl = document.createElement('div');
    this.titleOverlayEl.className = 'title-overlay';

    const quickAreas = this.pickQuickAreas(world.areas);
    const quickChipsHtml = quickAreas
      .map((a, i) => `<button type="button" class="quick-chip" data-quick-idx="${i}">${escapeHtml(a.name)}</button>`)
      .join('');

    this.titleOverlayEl.innerHTML = `
      <div class="title-top-bar">
        <div class="title-brand-tag">
          <span class="title-brand-accent"></span>
          <span>Kent Ridge · 1:1 Campus</span>
        </div>
        <div class="title-online-pill">
          <span class="online-dot"></span>
          <span class="title-online-text">Connecting...</span>
        </div>
      </div>

      <div class="title-center">
        <div class="title-eyebrow">National University of Singapore</div>
        <h1 class="title-hero">NUS Simulator</h1>
        <div class="title-rule"></div>
        <p class="title-subtitle">Kent Ridge · University Town · Internal Shuttle</p>
        <div class="title-actions">
          <button type="button" class="btn-primary" data-action="play">
            <span>Explore Campus</span>
            <span aria-hidden="true">→</span>
          </button>
          <button type="button" class="btn-glass" data-action="customize">
            <span>Customize Avatar</span>
          </button>
        </div>
        ${
          quickAreas.length > 0
            ? `<div class="title-quick-row">
                 <span class="title-quick-label">Spawn at</span>
                 ${quickChipsHtml}
               </div>`
            : ''
        }
      </div>

      <div class="title-bottom-bar">
        <div class="flyover-caption">
          <div class="flyover-caption-name"></div>
          <div class="flyover-caption-sub"></div>
        </div>
        <div class="title-hint-keys">WASD Move · B Bike · M Map · E Board Bus</div>
      </div>
    `;
    this.container.appendChild(this.titleOverlayEl);

    this.onlineTextEl = this.titleOverlayEl.querySelector('.title-online-text') as HTMLSpanElement;
    this.captionEl = this.titleOverlayEl.querySelector('.flyover-caption') as HTMLDivElement;
    this.captionNameEl = this.titleOverlayEl.querySelector('.flyover-caption-name') as HTMLDivElement;
    this.captionSubEl = this.titleOverlayEl.querySelector('.flyover-caption-sub') as HTMLDivElement;

    this.titleOverlayEl.querySelector('[data-action="play"]')?.addEventListener('click', () => {
      this.callbacks.onPlay();
    });
    this.titleOverlayEl.querySelector('[data-action="customize"]')?.addEventListener('click', () => {
      this.callbacks.onOpenCustomize();
    });

    this.titleOverlayEl.querySelectorAll<HTMLButtonElement>('[data-quick-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.quickIdx);
        const area = quickAreas[idx];
        if (!area) return;
        const [tx, tz] = area.teleport ?? [area.x, area.z];
        this.callbacks.onQuickTeleport(tx, tz);
        this.callbacks.onPlay();
      });
    });

    // Character Customizer Side Drawer
    this.drawerEl = this.buildCustomizerDrawer();
    this.container.appendChild(this.drawerEl);

    this.applyCaption(0);
    this.syncCustomizerUI();
    this.setMode('title');
  }

  private initBootOverlay(): void {
    this.bootEl = document.getElementById('boot');
    if (!this.bootEl) return;
    this.bootEl.innerHTML = `
      <div class="boot-inner">
        <div class="boot-crest">
          <span class="boot-crest-dot"></span>
          <span>Kent Ridge · Singapore</span>
        </div>
        <h1 class="boot-title">NUS Simulator</h1>
        <div class="boot-bar-wrap">
          <div class="boot-bar-fill"></div>
        </div>
        <div class="boot-status">Loading campus geometry…</div>
      </div>
    `;
    this.bootBarFill = this.bootEl.querySelector('.boot-bar-fill');
    this.bootStatusEl = this.bootEl.querySelector('.boot-status');
  }

  private buildFlyoverShots(areas: AreaDef[]): FlyoverShot[] {
    const withFlyover = areas
      .filter((a): a is AreaDef & { flyover: NonNullable<AreaDef['flyover']> } => Boolean(a.flyover))
      .sort((a, b) => b.priority - a.priority);

    const shots: FlyoverShot[] = withFlyover.map((a) => ({
      name: a.name,
      subtitle: a.subtitle,
      pos: [...a.flyover.pos],
      look: [...a.flyover.look],
    }));

    if (shots.length < 3 && areas.length > 0) {
      const sorted = [...areas].sort((a, b) => b.priority - a.priority);
      for (const a of sorted) {
        if (shots.some((s) => s.name === a.name)) continue;
        shots.push({
          name: a.name,
          subtitle: a.subtitle,
          pos: [a.x + 92, 54, a.z + 104],
          look: [a.x, 10, a.z],
        });
        if (shots.length >= 6) break;
      }
    }

    if (shots.length === 0) {
      shots.push({
        name: 'Kent Ridge Campus',
        subtitle: 'National University of Singapore',
        pos: [100, 62, 110],
        look: [0, 12, 0],
      });
    }

    return shots;
  }

  private pickQuickAreas(areas: AreaDef[]): AreaDef[] {
    const preferredOrder = ['utown', 'clb', 'soc', 'sde', 'science', 'uhall'];
    const picked: AreaDef[] = [];
    const seen = new Set<string>();
    for (const id of preferredOrder) {
      const found = areas.find((a) => a.id === id);
      if (found && !seen.has(found.name)) {
        seen.add(found.name);
        picked.push(found);
      }
    }
    const sorted = [...areas].sort((a, b) => b.priority - a.priority);
    for (const a of sorted) {
      if (picked.length >= 6) break;
      if (seen.has(a.name)) continue;
      seen.add(a.name);
      picked.push(a);
    }
    return picked;
  }

  private buildCustomizerDrawer(): HTMLDivElement {
    const drawer = document.createElement('div');
    drawer.className = 'customizer-drawer hidden';

    const facultyOptions = FACULTIES.map(
      (f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`
    ).join('');

    drawer.innerHTML = `
      <div class="customizer-header">
        <div class="customizer-title-group">
          <span class="customizer-kicker">Student Pass</span>
          <h2 class="customizer-heading">Customize Avatar</h2>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="icon-btn" data-action="randomize-all" title="Randomize Look" aria-label="Randomize Look">✦</button>
          <button type="button" class="icon-btn" data-action="close" title="Back" aria-label="Back">✕</button>
        </div>
      </div>

      <div class="customizer-body">
        <div class="customizer-field">
          <label class="field-label" for="nus-name-input">
            <span>Display Name</span>
          </label>
          <div class="input-row">
            <input id="nus-name-input" type="text" class="glass-input" maxlength="20" autocomplete="off" spellcheck="false" />
            <button type="button" class="icon-btn" data-action="random-name" title="Randomize Name" aria-label="Randomize Name">🎲</button>
          </div>
        </div>

        <div class="customizer-field">
          <label class="field-label" for="nus-faculty-select">
            <span>Faculty / College</span>
          </label>
          <select id="nus-faculty-select" class="glass-select">
            ${facultyOptions}
          </select>
        </div>

        <div class="customizer-field" data-slot="skin">
          <span class="field-label"><span>Skin Tone</span></span>
          <div class="swatch-grid"></div>
        </div>

        <div class="customizer-field" data-slot="hairStyle">
          <span class="field-label"><span>Hair Style</span></span>
          <div class="segmented"></div>
        </div>

        <div class="customizer-field" data-slot="hair">
          <span class="field-label"><span>Hair Color</span></span>
          <div class="swatch-grid"></div>
        </div>

        <div class="customizer-field" data-slot="topStyle">
          <span class="field-label"><span>Top Style</span></span>
          <div class="segmented"></div>
        </div>

        <div class="customizer-field" data-slot="top">
          <span class="field-label"><span>Top Color</span></span>
          <div class="swatch-grid"></div>
        </div>

        <div class="customizer-field" data-slot="pants">
          <span class="field-label"><span>Pants</span></span>
          <div class="swatch-grid"></div>
        </div>

        <div class="customizer-field" data-slot="shoes">
          <span class="field-label"><span>Shoes</span></span>
          <div class="swatch-grid"></div>
        </div>

        <div class="customizer-field" data-slot="backpack">
          <span class="field-label"><span>Backpack</span></span>
          <div class="swatch-grid"></div>
        </div>
      </div>

      <div class="customizer-footer">
        <button type="button" class="btn-glass btn-sm" data-action="close">Back</button>
        <button type="button" class="btn-primary" data-action="enter">Enter Campus →</button>
      </div>
    `;

    this.nameInputEl = drawer.querySelector('#nus-name-input') as HTMLInputElement;
    this.facultySelectEl = drawer.querySelector('#nus-faculty-select') as HTMLSelectElement;

    this.nameInputEl.addEventListener('input', () => {
      const cleaned = this.nameInputEl.value.trim().slice(0, 20);
      this.updateAppearance({ name: cleaned || 'Student' });
    });

    this.facultySelectEl.addEventListener('change', () => {
      this.updateAppearance({ faculty: this.facultySelectEl.value });
    });

    drawer.querySelector('[data-action="random-name"]')?.addEventListener('click', () => {
      const nextName = randomStudentName();
      this.nameInputEl.value = nextName;
      this.updateAppearance({ name: nextName });
    });

    drawer.querySelector('[data-action="randomize-all"]')?.addEventListener('click', () => {
      const next: PlayerAppearance = {
        ...this.appearance,
        skin: pickRandom(SKIN_PALETTE),
        hair: pickRandom(HAIR_PALETTE),
        hairStyle: Math.floor(Math.random() * HAIR_STYLES.length),
        top: pickRandom(TOP_PALETTE),
        topStyle: pickRandom(TOP_STYLES).value,
        pants: pickRandom(PANTS_PALETTE),
        shoes: pickRandom(SHOE_PALETTE),
        backpack: pickRandom(BACKPACK_PALETTE),
        faculty: pickRandom(FACULTIES),
      };
      this.appearance = next;
      this.syncCustomizerUI();
      saveAppearance(this.appearance);
      this.callbacks.onAppearanceChange({ ...this.appearance });
    });

    drawer.querySelectorAll('[data-action="close"]').forEach((el) => {
      el.addEventListener('click', () => this.callbacks.onCloseCustomize());
    });

    drawer.querySelector('[data-action="enter"]')?.addEventListener('click', () => {
      this.callbacks.onPlay();
    });

    // Populate swatch groups
    this.mountSwatches(drawer, 'skin', SKIN_PALETTE);
    this.mountSwatches(drawer, 'hair', HAIR_PALETTE);
    this.mountSwatches(drawer, 'top', TOP_PALETTE);
    this.mountSwatches(drawer, 'pants', PANTS_PALETTE);
    this.mountSwatches(drawer, 'shoes', SHOE_PALETTE);
    this.mountSwatches(drawer, 'backpack', BACKPACK_PALETTE);

    // Populate hair style segmented buttons
    const hairSlot = drawer.querySelector('[data-slot="hairStyle"] .segmented') as HTMLElement;
    HAIR_STYLES.forEach((label, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.updateAppearance({ hairStyle: idx });
      });
      hairSlot.appendChild(btn);
      this.hairStyleBtns.push(btn);
    });

    // Populate top style segmented buttons
    const topSlot = drawer.querySelector('[data-slot="topStyle"] .segmented') as HTMLElement;
    TOP_STYLES.forEach(({ value, label }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.textContent = label;
      btn.dataset.style = value;
      btn.addEventListener('click', () => {
        this.updateAppearance({ topStyle: value });
      });
      topSlot.appendChild(btn);
      this.topStyleBtns.push(btn);
    });

    return drawer;
  }

  private mountSwatches(
    drawer: HTMLElement,
    key: 'skin' | 'hair' | 'top' | 'pants' | 'shoes' | 'backpack',
    palette: readonly string[]
  ): void {
    const grid = drawer.querySelector(`[data-slot="${key}"] .swatch-grid`) as HTMLElement;
    const buttons: HTMLButtonElement[] = [];
    for (const hex of palette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.style.backgroundColor = hex;
      btn.dataset.color = hex.toLowerCase();
      btn.setAttribute('aria-label', `${key} ${hex}`);
      btn.addEventListener('click', () => {
        this.updateAppearance({ [key]: hex } as Partial<PlayerAppearance>);
      });
      grid.appendChild(btn);
      buttons.push(btn);
    }
    this.swatchGroups.set(key, buttons);
  }

  private updateAppearance(patch: Partial<PlayerAppearance>): void {
    this.appearance = { ...this.appearance, ...patch };
    this.syncCustomizerUI();
    saveAppearance(this.appearance);
    this.callbacks.onAppearanceChange({ ...this.appearance });
  }

  private syncCustomizerUI(): void {
    if (document.activeElement !== this.nameInputEl) {
      this.nameInputEl.value = this.appearance.name;
    }
    this.facultySelectEl.value = FACULTIES.includes(this.appearance.faculty)
      ? this.appearance.faculty
      : FACULTIES[0];

    const colorKeys: Array<'skin' | 'hair' | 'top' | 'pants' | 'shoes' | 'backpack'> = [
      'skin',
      'hair',
      'top',
      'pants',
      'shoes',
      'backpack',
    ];
    for (const key of colorKeys) {
      const target = this.appearance[key].toLowerCase();
      const btns = this.swatchGroups.get(key) ?? [];
      for (const b of btns) {
        b.classList.toggle('active', b.dataset.color === target);
      }
    }

    this.hairStyleBtns.forEach((b, idx) => {
      b.classList.toggle('active', idx === this.appearance.hairStyle);
    });

    this.topStyleBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.style === this.appearance.topStyle);
    });
  }

  private applyCaption(idx: number): void {
    if (idx === this.lastCaptionIdx) return;
    this.lastCaptionIdx = idx;
    const shot = this.shots[idx];
    if (!shot) return;
    this.captionNameEl.textContent = shot.name;
    this.captionSubEl.textContent = shot.subtitle;
  }

  public setLoadProgress(f: number): void {
    const clamped = Math.max(0, Math.min(1, f));
    if (this.bootBarFill) {
      this.bootBarFill.style.width = `${Math.max(4, Math.round(clamped * 100))}%`;
    }
    if (this.bootStatusEl) {
      if (clamped < 0.3) {
        this.bootStatusEl.textContent = 'Fetching Kent Ridge topography…';
      } else if (clamped < 0.65) {
        this.bootStatusEl.textContent = 'Building UTown & faculty blocks…';
      } else if (clamped < 0.92) {
        this.bootStatusEl.textContent = 'Planting rain trees & starting ISB…';
      } else {
        this.bootStatusEl.textContent = 'Entering Kent Ridge…';
      }
    }
  }

  public markReady(): void {
    if (this.ready) return;
    this.ready = true;
    this.setLoadProgress(1);
    if (this.bootEl) {
      this.bootEl.classList.add('boot-ready');
      window.setTimeout(() => {
        if (this.bootEl && this.bootEl.parentElement) {
          this.bootEl.style.display = 'none';
        }
      }, 950);
    }
  }

  public updateFlyoverCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    if (this.mode !== 'title' || this.shots.length === 0) {
      if (this.curtainEl.style.opacity !== '0') {
        this.curtainEl.style.opacity = '0';
      }
      return;
    }

    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    this.shotElapsed += safeDt;
    if (this.shotElapsed >= SHOT_DURATION) {
      this.shotElapsed -= SHOT_DURATION;
      this.shotIdx = (this.shotIdx + 1) % this.shots.length;
    }

    const shot = this.shots[this.shotIdx];
    this.applyCaption(this.shotIdx);

    // Compute smooth fade-in / fade-out around shot cut boundaries
    let curtainAlpha = 0;
    if (this.shotElapsed < FADE_WINDOW) {
      const k = 1 - this.shotElapsed / FADE_WINDOW;
      curtainAlpha = k * k;
    } else if (this.shotElapsed > SHOT_DURATION - FADE_WINDOW) {
      const k = (this.shotElapsed - (SHOT_DURATION - FADE_WINDOW)) / FADE_WINDOW;
      curtainAlpha = k * k;
    }
    this.curtainEl.style.opacity = curtainAlpha.toFixed(3);
    this.captionEl.classList.toggle('fading', curtainAlpha > 0.25);

    // Smooth cinematic orbital drift around the shot's look target
    const t = this.shotElapsed / SHOT_DURATION;
    const lx = shot.look[0];
    const ly = shot.look[1];
    const lz = shot.look[2];

    const dx = shot.pos[0] - lx;
    const dz = shot.pos[2] - lz;
    const baseRadius = Math.max(14, Math.hypot(dx, dz));
    const baseAngle = Math.atan2(dz, dx);

    const orbitAngle = baseAngle + (t - 0.5) * 0.34;
    const radius = baseRadius * (1.03 - 0.06 * t);
    const camX = lx + Math.cos(orbitAngle) * radius;
    const camZ = lz + Math.sin(orbitAngle) * radius;
    const camY = shot.pos[1] + Math.sin(t * Math.PI) * 5.0;

    camera.position.set(camX, camY, camZ);
    this.tmpLook.set(lx, ly, lz);
    camera.lookAt(this.tmpLook);
  }

  public setOnlineCount(n: number): void {
    const count = Math.max(0, Math.floor(n));
    if (count <= 1) {
      this.onlineTextEl.textContent = '1 student on campus';
    } else {
      this.onlineTextEl.textContent = `${count} students online`;
    }
  }

  public setMode(mode: UiMode): void {
    this.mode = mode;
    this.container.dataset.uiMode = mode;
    this.titleOverlayEl.classList.toggle('hidden', mode !== 'title');
    this.drawerEl.classList.toggle('hidden', mode !== 'customize');
    if (mode !== 'title') {
      this.curtainEl.style.opacity = '0';
    }
    if (mode === 'customize') {
      this.syncCustomizerUI();
    }
  }

  public getMode(): UiMode {
    return this.mode;
  }
}
