import './settings.css';
import type { ShadowMode } from '../map/engine/shadows.ts';

export type QualityPreset = 'low' | 'medium' | 'high' | 'custom';
export type PomMode = 'off' | 'medium' | 'hyper';

export interface RenderSettings {
  preset: QualityPreset;
  /** Canvas resolution multiplier 0.5..1.0 */
  renderScale: number;
  /** Tile LOD refinement multiplier 0.45..1.0 */
  tileDetail: number;
  /** Tree & plant LOD multiplier 0.30..1.0 */
  treeDetail: number;
  /** Shadow map mode */
  shadows: ShadowMode;
  /** PBR Parallax Occlusion Mapping level */
  pom: PomMode;
  /** Camera far clip in metres (1100..4200) */
  drawDistance: number;
  /** GPU tile cache budget in MB (100..260) */
  budgetMB: number;
  /** Show live FPS + draw call / triangle readout */
  showFps: boolean;
}

type NamedPreset = Exclude<QualityPreset, 'custom'>;

const STORAGE_KEY = 'nus-render-settings-v1';

const PRESETS: Record<NamedPreset, Omit<RenderSettings, 'preset' | 'showFps'>> = {
  low: {
    renderScale: 0.7,
    tileDetail: 0.55,
    treeDetail: 0.45,
    shadows: 'off',
    pom: 'off',
    drawDistance: 1200,
    budgetMB: 110,
  },
  medium: {
    renderScale: 0.85,
    tileDetail: 0.78,
    treeDetail: 0.7,
    shadows: 'low',
    pom: 'medium',
    drawDistance: 2400,
    budgetMB: 170,
  },
  high: {
    renderScale: 1.0,
    tileDetail: 1.0,
    treeDetail: 1.0,
    shadows: 'high',
    pom: 'hyper',
    drawDistance: 4200,
    budgetMB: 260,
  },
};

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

const isShadowMode = (v: unknown): v is ShadowMode => v === 'off' || v === 'low' || v === 'high';
const isPomMode = (v: unknown): v is PomMode => v === 'off' || v === 'medium' || v === 'hyper';

const isNamedPreset = (v: unknown): v is NamedPreset => v === 'low' || v === 'medium' || v === 'high';

function detectPreset(s: Omit<RenderSettings, 'preset'>): QualityPreset {
  for (const key of ['low', 'medium', 'high'] as const) {
    const p = PRESETS[key];
    if (
      Math.abs(s.renderScale - p.renderScale) < 0.005 &&
      Math.abs(s.tileDetail - p.tileDetail) < 0.005 &&
      Math.abs(s.treeDetail - p.treeDetail) < 0.005 &&
      s.shadows === p.shadows &&
      s.pom === p.pom &&
      Math.abs(s.drawDistance - p.drawDistance) <= 50 &&
      Math.abs(s.budgetMB - p.budgetMB) <= 5
    ) {
      return key;
    }
  }
  return 'custom';
}

function mapWorldDetail(tileDetail: number): { drawDistance: number; budgetMB: number } {
  const t = clamp((tileDetail - 0.45) / (1.0 - 0.45), 0, 1);
  const u = Math.pow(t, 1.6);
  const drawDistance = clamp(Math.round((1100 + u * (4200 - 1100)) / 50) * 50, 1100, 4200);
  const budgetMB = clamp(Math.round((100 + u * (260 - 100)) / 5) * 5, 100, 260);
  return { drawDistance, budgetMB };
}

function sanitize(raw: Partial<Record<keyof RenderSettings, unknown>>, fallback: RenderSettings): RenderSettings {
  const num = (v: unknown, lo: number, hi: number, def: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;

  const renderScale = Math.round(num(raw.renderScale, 0.5, 1.0, fallback.renderScale) * 100) / 100;
  const tileDetail = Math.round(num(raw.tileDetail, 0.45, 1.0, fallback.tileDetail) * 100) / 100;
  const treeDetail = Math.round(num(raw.treeDetail, 0.3, 1.0, fallback.treeDetail) * 100) / 100;
  const shadows: ShadowMode = isShadowMode(raw.shadows) ? raw.shadows : fallback.shadows;
  const pom: PomMode = isPomMode(raw.pom) ? raw.pom : fallback.pom;
  const drawDistance = Math.round(num(raw.drawDistance, 1100, 4200, fallback.drawDistance));
  const budgetMB = Math.round(num(raw.budgetMB, 100, 260, fallback.budgetMB));
  const showFps = typeof raw.showFps === 'boolean' ? raw.showFps : fallback.showFps;

  const base = { renderScale, tileDetail, treeDetail, shadows, pom, drawDistance, budgetMB, showFps };
  const detected = detectPreset(base);
  const preset: QualityPreset =
    raw.preset === 'custom' ? (detected === 'custom' ? 'custom' : detected) : isNamedPreset(raw.preset) && raw.preset === detected ? raw.preset : detected;

  return { preset, ...base };
}

function saveSettings(s: RenderSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Private windows and full storage: apply in memory without saving.
  }
}

export function presetSettings(preset: Exclude<QualityPreset, 'custom'>, showFps = false): RenderSettings {
  return { preset, ...PRESETS[preset], showFps };
}

export function readInitialSettings(phone: boolean): RenderSettings {
  const urlFps = typeof location !== 'undefined' && new URLSearchParams(location.search).has('fps');
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const defaultPreset: NamedPreset = phone ? (cores <= 4 ? 'low' : 'medium') : cores <= 4 ? 'low' : 'medium';
  const fallback = presetSettings(defaultPreset, urlFps);

  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (!rawText) return fallback;
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const validated = sanitize(parsed as Partial<Record<keyof RenderSettings, unknown>>, fallback);
    if (urlFps) validated.showFps = true;
    return validated;
  } catch {
    return fallback;
  }
}

const SLIDERS_SVG =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M3 5h4M11 5h6M3 10h8M15 10h2M3 15h2M9 15h8"/>' +
  '<circle cx="9" cy="5" r="2"/><circle cx="13" cy="10" r="2"/><circle cx="7" cy="15" r="2"/>' +
  '</svg>';

const CLOSE_SVG =
  '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M5 5l10 10M15 5L5 15"/>' +
  '</svg>';

export class RenderSettingsUI {
  onChange?: (settings: RenderSettings) => void;

  private state: RenderSettings;
  private open = false;
  private hidden = false;

  private btn: HTMLButtonElement;
  private panel: HTMLElement;
  private closeBtn: HTMLButtonElement;
  private presetBtns: Map<NamedPreset, HTMLButtonElement>;
  private shadowBtns: Map<ShadowMode, HTMLButtonElement>;
  private pomBtns: Map<PomMode, HTMLButtonElement>;
  private scaleInput: HTMLInputElement;
  private scaleOut: HTMLOutputElement;
  private tileInput: HTMLInputElement;
  private tileOut: HTMLOutputElement;
  private treeInput: HTMLInputElement;
  private treeOut: HTMLOutputElement;
  private fpsInput: HTMLInputElement;

  private readonly onWindowPointerDown: (e: PointerEvent) => void;
  private readonly onWindowKeyDown: (e: KeyboardEvent) => void;

  constructor(initial: RenderSettings, phone: boolean) {
    this.state = sanitize(initial, presetSettings('high', initial.showFps));

    this.btn = document.createElement('button');
    this.btn.id = 'settings-btn';
    this.btn.type = 'button';
    this.btn.dataset.label = 'Graphics';
    this.btn.title = 'Render settings';
    this.btn.setAttribute('aria-label', 'Render settings');
    this.btn.setAttribute('aria-expanded', 'false');
    this.btn.setAttribute('aria-controls', 'settings-panel');
    this.btn.innerHTML = SLIDERS_SVG;

    const toyBar = document.querySelector<HTMLElement>('#toy-bar');
    if (toyBar) toyBar.appendChild(this.btn);

    this.panel = document.createElement('section');
    this.panel.id = 'settings-panel';
    this.panel.setAttribute('data-ui', '');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Render detail');
    this.panel.classList.toggle('is-phone', phone);
    this.panel.hidden = true;
    this.panel.innerHTML = `
      <header class="settings-head">
        <h2>Render detail</h2>
        <button type="button" class="settings-close" aria-label="Close render settings">${CLOSE_SVG}</button>
      </header>
      <div class="settings-body">
        <div class="settings-group">
          <span class="settings-label">Preset</span>
          <div class="settings-seg" role="group" aria-label="Preset">
            <button type="button" data-preset="low" aria-pressed="false">Low</button>
            <button type="button" data-preset="medium" aria-pressed="false">Medium</button>
            <button type="button" data-preset="high" aria-pressed="false">High</button>
          </div>
        </div>
        <div class="settings-sliders">
          <div class="settings-slider">
            <div class="settings-row">
              <label for="settings-scale">Resolution</label>
              <output id="settings-scale-out" for="settings-scale"></output>
            </div>
            <input id="settings-scale" type="range" min="50" max="100" step="5" />
          </div>
          <div class="settings-slider">
            <div class="settings-row">
              <label for="settings-tile">World detail</label>
              <output id="settings-tile-out" for="settings-tile"></output>
            </div>
            <input id="settings-tile" type="range" min="45" max="100" step="5" />
          </div>
          <div class="settings-slider">
            <div class="settings-row">
              <label for="settings-tree">Trees</label>
              <output id="settings-tree-out" for="settings-tree"></output>
            </div>
            <input id="settings-tree" type="range" min="30" max="100" step="5" />
          </div>
        </div>
        <div class="settings-group">
          <span class="settings-label">Shadows</span>
          <div class="settings-seg" role="group" aria-label="Shadows">
            <button type="button" data-shadow="off" aria-pressed="false">Off</button>
            <button type="button" data-shadow="low" aria-pressed="false">Low</button>
            <button type="button" data-shadow="high" aria-pressed="false">High</button>
          </div>
        </div>
        <div class="settings-group">
          <span class="settings-label">PBR depth (POM)</span>
          <div class="settings-seg" role="group" aria-label="PBR depth">
            <button type="button" data-pom="off" aria-pressed="false">Off</button>
            <button type="button" data-pom="medium" aria-pressed="false">Medium</button>
            <button type="button" data-pom="hyper" aria-pressed="false">Hyper</button>
          </div>
        </div>
        <label class="settings-toggle" for="settings-fps">
          <span>Show FPS</span>
          <input id="settings-fps" type="checkbox" />
        </label>
      </div>
    `;
    document.body.appendChild(this.panel);

    this.closeBtn = this.panel.querySelector<HTMLButtonElement>('.settings-close')!;
    this.scaleInput = this.panel.querySelector<HTMLInputElement>('#settings-scale')!;
    this.scaleOut = this.panel.querySelector<HTMLOutputElement>('#settings-scale-out')!;
    this.tileInput = this.panel.querySelector<HTMLInputElement>('#settings-tile')!;
    this.tileOut = this.panel.querySelector<HTMLOutputElement>('#settings-tile-out')!;
    this.treeInput = this.panel.querySelector<HTMLInputElement>('#settings-tree')!;
    this.treeOut = this.panel.querySelector<HTMLOutputElement>('#settings-tree-out')!;
    this.fpsInput = this.panel.querySelector<HTMLInputElement>('#settings-fps')!;

    this.presetBtns = new Map();
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>('button[data-preset]')) {
      const key = b.dataset.preset as NamedPreset;
      this.presetBtns.set(key, b);
      b.addEventListener('click', () => {
        this.state = presetSettings(key, this.state.showFps);
        this.commit();
      });
    }

    this.shadowBtns = new Map();
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>('button[data-shadow]')) {
      const mode = b.dataset.shadow as ShadowMode;
      this.shadowBtns.set(mode, b);
      b.addEventListener('click', () => {
        if (this.state.shadows === mode) return;
        this.state.shadows = mode;
        this.state.preset = detectPreset(this.state);
        this.commit();
      });
    }

    this.pomBtns = new Map();
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>('button[data-pom]')) {
      const mode = b.dataset.pom as PomMode;
      this.pomBtns.set(mode, b);
      b.addEventListener('click', () => {
        if (this.state.pom === mode) return;
        this.state.pom = mode;
        this.state.preset = detectPreset(this.state);
        this.commit();
      });
    }

    this.scaleInput.addEventListener('input', () => {
      const next = clamp(Number(this.scaleInput.value) / 100, 0.5, 1.0);
      this.state.renderScale = Math.round(next * 100) / 100;
      this.state.preset = detectPreset(this.state);
      this.commit();
    });

    this.tileInput.addEventListener('input', () => {
      const next = clamp(Number(this.tileInput.value) / 100, 0.45, 1.0);
      const mapped = mapWorldDetail(next);
      this.state.tileDetail = Math.round(next * 100) / 100;
      this.state.drawDistance = mapped.drawDistance;
      this.state.budgetMB = mapped.budgetMB;
      this.state.preset = detectPreset(this.state);
      this.commit();
    });

    this.treeInput.addEventListener('input', () => {
      const next = clamp(Number(this.treeInput.value) / 100, 0.3, 1.0);
      this.state.treeDetail = Math.round(next * 100) / 100;
      this.state.preset = detectPreset(this.state);
      this.commit();
    });

    this.fpsInput.addEventListener('change', () => {
      this.state.showFps = this.fpsInput.checked;
      this.commit();
    });

    this.btn.addEventListener('click', () => {
      this.setOpen(!this.open);
      this.btn.blur();
    });

    this.closeBtn.addEventListener('click', () => {
      this.setOpen(false);
    });

    this.onWindowPointerDown = (e: PointerEvent) => {
      if (!this.open) return;
      const target = e.target;
      if (target instanceof Node && (this.panel.contains(target) || this.btn.contains(target))) return;
      this.setOpen(false);
    };

    this.onWindowKeyDown = (e: KeyboardEvent) => {
      if (!this.open || e.key !== 'Escape') return;
      e.preventDefault();
      this.setOpen(false);
    };

    window.addEventListener('pointerdown', this.onWindowPointerDown);
    window.addEventListener('keydown', this.onWindowKeyDown);

    this.sync();
  }

  get settings(): RenderSettings {
    return { ...this.state };
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    const next = this.hidden ? false : open;
    if (next === this.open) return;
    this.open = next;
    this.panel.hidden = !next;
    this.btn.setAttribute('aria-expanded', String(next));
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.btn.hidden = hidden;
    if (hidden) this.setOpen(false);
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.onWindowPointerDown);
    window.removeEventListener('keydown', this.onWindowKeyDown);
    this.onChange = undefined;
    this.btn.remove();
    this.panel.remove();
  }

  private commit(): void {
    this.sync();
    saveSettings(this.state);
    this.onChange?.(this.settings);
  }

  private sync(): void {
    const s = this.state;
    for (const [key, b] of this.presetBtns) {
      b.setAttribute('aria-pressed', String(s.preset === key));
    }
    for (const [mode, b] of this.shadowBtns) {
      b.setAttribute('aria-pressed', String(s.shadows === mode));
    }
    for (const [mode, b] of this.pomBtns) {
      b.setAttribute('aria-pressed', String(s.pom === mode));
    }

    const scalePct = Math.round(s.renderScale * 100);
    this.scaleInput.value = String(scalePct);
    this.scaleOut.textContent = `${scalePct}%`;

    const tilePct = Math.round(s.tileDetail * 100);
    this.tileInput.value = String(tilePct);
    this.tileOut.textContent = `${tilePct}%`;

    const treePct = Math.round(s.treeDetail * 100);
    this.treeInput.value = String(treePct);
    this.treeOut.textContent = `${treePct}%`;

    this.fpsInput.checked = s.showFps;
  }
}
