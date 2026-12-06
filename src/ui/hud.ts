import type {
  BusSnapshot,
  CanteenHopState,
  FunModeConfig,
  LeaderboardEntry,
  TimeWeatherState,
  WeatherKind,
  WorldData,
} from '../types';

export type WeatherPreset = 'live' | 'golden' | 'noon' | 'storm' | 'night';
export type MobileAction = 'jump' | 'bike' | 'web' | 'charge' | 'glide' | 'interact';
type SettingsTab = 'weather' | 'fun' | 'canteen' | 'controls';
type LeaderboardFilter = 'all' | 'standard' | 'fun';

export interface GameHudCallbacks {
  onToggleMap: () => void;
  onReturnTitle: () => void;
  onOpenCustomize: () => void;
  onWeatherPreset: (preset: WeatherPreset) => void;
  onHourChange: (hour: number) => void;
  onFunModeChange: (cfg: FunModeConfig) => void;
  onToggleMute: () => boolean;
  onStartCanteenHop: () => void;
  onCancelCanteenHop: () => void;
  onFetchLeaderboard: () => Promise<LeaderboardEntry[]>;
  onSubmitLeaderboard: (name: string, ms: number, funMode: boolean) => Promise<void>;
  onMobileInput: (mx: number, mz: number, sprint: boolean) => void;
  onMobileAction: (action: MobileAction) => void;
}

const CHARGE_CIRCUMFERENCE = 2 * Math.PI * 28;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatHour(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatStopwatch(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const cs = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function weatherIcon(kind: WeatherKind, nightFactor: number): string {
  switch (kind) {
    case 'storm':
      return '⛈';
    case 'rain':
      return '🌧';
    case 'drizzle':
      return '🌦';
    case 'overcast':
      return '☁';
    case 'partly_cloudy':
      return nightFactor > 0.5 ? '☁' : '⛅';
    case 'clear':
    default:
      return nightFactor > 0.55 ? '☾' : '☀';
  }
}

export class GameHud {
  private readonly container: HTMLElement;
  private readonly world: WorldData;
  private readonly callbacks: GameHudCallbacks;

  private hudLayerEl: HTMLDivElement;
  private toastStackEl: HTMLDivElement;

  // Top-left elements
  private weatherPillBtn: HTMLButtonElement;
  private clockEl: HTMLSpanElement;
  private weatherIconEl: HTMLSpanElement;
  private weatherTextEl: HTMLSpanElement;
  private liveBadgeEl: HTMLSpanElement;
  private fpsPillEl: HTMLDivElement;

  // Canteen Hop HUD
  private canteenHudEl: HTMLDivElement;
  private canteenTimerEl: HTMLSpanElement;
  private canteenCountEl: HTMLSpanElement;
  private canteenListEl: HTMLDivElement;
  private canteenModePillEl: HTMLSpanElement;

  // Top-right elements
  private onlineCountEl: HTMLSpanElement;
  private muteBtnEl: HTMLButtonElement;

  // Area banner, prompt, bus bar, charge ring
  private areaBannerEl: HTMLDivElement;
  private areaBannerNameEl: HTMLDivElement;
  private areaBannerSubEl: HTMLDivElement;
  private areaBannerTimer: number | null = null;

  private promptEl: HTMLDivElement;
  private busBarEl: HTMLDivElement;
  private busRouteBadgeEl: HTMLSpanElement;
  private busStatusLabelEl: HTMLSpanElement;
  private busStopNameEl: HTMLSpanElement;

  private chargeRingEl: HTMLDivElement;
  private chargeProgressCircle: SVGCircleElement;

  // Modals
  private settingsBackdropEl: HTMLDivElement;
  private settingsTabBtns: HTMLButtonElement[] = [];
  private settingsBodyEl: HTMLDivElement;
  private activeTab: SettingsTab = 'weather';
  private settingsOpen = false;

  private finishBackdropEl: HTMLDivElement;
  private finishTimeEl: HTMLDivElement;
  private finishModePillEl: HTMLSpanElement;
  private finishNameInputEl: HTMLInputElement;
  private finishSubmitBtnEl: HTMLButtonElement;
  private finishOpen = false;
  private pendingFinish: { ms: number; funMode: boolean } | null = null;

  // Mobile controls
  private mobileRootEl: HTMLDivElement;
  private joystickZoneEl: HTMLDivElement;
  private joystickThumbEl: HTMLDivElement;
  private mobileSprintBtn: HTMLButtonElement;
  private mobileFunBtns: HTMLButtonElement[] = [];
  private mobileSprintOn = false;
  private joystickPointerId: number | null = null;

  // Local UI state
  private activePreset: WeatherPreset | null = 'live';
  private currentHour = 10;
  private sliderDragging = false;
  private muted = false;
  private canteenActive = false;
  private funMode: FunModeConfig = {
    enabled: true,
    creativeFly: true,
    webSwing: true,
    wallRun: true,
    glide: true,
    chargeJump: true,
    ledgeClimb: true,
  };
  private leaderboardEntries: LeaderboardEntry[] = [];
  private leaderboardLoading = false;
  private leaderboardFilter: LeaderboardFilter = 'all';

  constructor(container: HTMLElement, world: WorldData, callbacks: GameHudCallbacks) {
    this.container = container;
    this.world = world;
    this.callbacks = callbacks;

    // Main HUD layer (hidden until playing)
    this.hudLayerEl = document.createElement('div');
    this.hudLayerEl.className = 'hud-layer hidden';
    this.hudLayerEl.innerHTML = `
      <div class="hud-top-left">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="hud-pill hud-pill-btn hud-weather-pill" data-action="open-weather" title="Weather & Time">
            <span class="hud-clock">10:00</span>
            <span class="hud-sep"></span>
            <span class="hud-weather-icon">☀</span>
            <span class="hud-weather-text">Warm · 30°C</span>
            <span class="hud-live-badge">LIVE</span>
          </button>
          <div class="hud-pill hud-fps-pill hidden">60 FPS</div>
        </div>

        <div class="canteen-hud hidden">
          <div class="canteen-hud-head">
            <span class="canteen-hud-title">Canteen Hop</span>
            <span class="canteen-count">0 / ${world.canteens.length}</span>
          </div>
          <div class="canteen-hud-timer-row">
            <span class="canteen-timer">00:00.00</span>
          </div>
          <div class="canteen-list"></div>
          <div class="canteen-hud-foot">
            <span class="mode-pill">Standard</span>
            <button type="button" class="canteen-cancel-btn" data-action="cancel-canteen">Cancel</button>
          </div>
        </div>
      </div>

      <div class="hud-top-right">
        <div class="hud-pill" title="Students online">
          <span class="online-dot"></span>
          <span class="hud-online-count">1</span>
        </div>
        <button type="button" class="hud-pill hud-pill-btn hud-pill-icon" data-action="open-canteen" title="Canteen Hop & Leaderboard" aria-label="Canteen Hop">★</button>
        <button type="button" class="hud-pill hud-pill-btn hud-pill-icon" data-action="toggle-map" title="Campus Map (M)" aria-label="Campus Map">🗺</button>
        <button type="button" class="hud-pill hud-pill-btn hud-pill-icon" data-action="customize" title="Customize Avatar" aria-label="Customize Avatar">☺</button>
        <button type="button" class="hud-pill hud-pill-btn hud-pill-icon" data-action="mute" title="Toggle Sound" aria-label="Toggle Sound">🔊</button>
        <button type="button" class="hud-pill hud-pill-btn hud-pill-icon" data-action="open-menu" title="Menu & Settings (Esc)" aria-label="Settings">☰</button>
      </div>

      <div class="area-banner">
        <div class="area-banner-rule"></div>
        <div class="area-banner-name"></div>
        <div class="area-banner-sub"></div>
      </div>

      <div class="charge-ring">
        <svg viewBox="0 0 68 68">
          <circle class="charge-ring-track" cx="34" cy="34" r="28"></circle>
          <circle class="charge-ring-progress" cx="34" cy="34" r="28"
            stroke-dasharray="${CHARGE_CIRCUMFERENCE.toFixed(2)}"
            stroke-dashoffset="${CHARGE_CIRCUMFERENCE.toFixed(2)}"></circle>
        </svg>
      </div>

      <div class="hud-prompt"></div>

      <div class="bus-bar">
        <span class="bus-route-badge">A1</span>
        <div class="bus-info">
          <span class="bus-status-label">Next Stop</span>
          <span class="bus-stop-name">Central Library</span>
        </div>
        <span class="bus-alight-hint"><span class="kbd">E</span> Alight</span>
      </div>

      <div class="keybind-strip">
        <span><b>WASD</b> Move</span>
        <span><b>X</b> Fly</span>
        <span><b>B</b> Bike</span>
        <span><b>R</b> Swing</span>
        <span><b>E</b> Interact</span>
        <span><b>M</b> Map</span>
        <span><b>H</b> Hop</span>
        <span><b>/</b> Chat</span>
        <span><b>N</b> Note</span>
        <span><b>Esc</b> Menu</span>
      </div>
    `;
    this.container.appendChild(this.hudLayerEl);

    // Grab HUD references
    this.weatherPillBtn = this.hudLayerEl.querySelector('[data-action="open-weather"]') as HTMLButtonElement;
    this.clockEl = this.hudLayerEl.querySelector('.hud-clock') as HTMLSpanElement;
    this.weatherIconEl = this.hudLayerEl.querySelector('.hud-weather-icon') as HTMLSpanElement;
    this.weatherTextEl = this.hudLayerEl.querySelector('.hud-weather-text') as HTMLSpanElement;
    this.liveBadgeEl = this.hudLayerEl.querySelector('.hud-live-badge') as HTMLSpanElement;
    this.fpsPillEl = this.hudLayerEl.querySelector('.hud-fps-pill') as HTMLDivElement;

    this.canteenHudEl = this.hudLayerEl.querySelector('.canteen-hud') as HTMLDivElement;
    this.canteenTimerEl = this.hudLayerEl.querySelector('.canteen-timer') as HTMLSpanElement;
    this.canteenCountEl = this.hudLayerEl.querySelector('.canteen-count') as HTMLSpanElement;
    this.canteenListEl = this.hudLayerEl.querySelector('.canteen-list') as HTMLDivElement;
    this.canteenModePillEl = this.hudLayerEl.querySelector('.canteen-hud .mode-pill') as HTMLSpanElement;

    this.onlineCountEl = this.hudLayerEl.querySelector('.hud-online-count') as HTMLSpanElement;
    this.muteBtnEl = this.hudLayerEl.querySelector('[data-action="mute"]') as HTMLButtonElement;

    this.areaBannerEl = this.hudLayerEl.querySelector('.area-banner') as HTMLDivElement;
    this.areaBannerNameEl = this.hudLayerEl.querySelector('.area-banner-name') as HTMLDivElement;
    this.areaBannerSubEl = this.hudLayerEl.querySelector('.area-banner-sub') as HTMLDivElement;

    this.promptEl = this.hudLayerEl.querySelector('.hud-prompt') as HTMLDivElement;
    this.busBarEl = this.hudLayerEl.querySelector('.bus-bar') as HTMLDivElement;
    this.busRouteBadgeEl = this.hudLayerEl.querySelector('.bus-route-badge') as HTMLSpanElement;
    this.busStatusLabelEl = this.hudLayerEl.querySelector('.bus-status-label') as HTMLSpanElement;
    this.busStopNameEl = this.hudLayerEl.querySelector('.bus-stop-name') as HTMLSpanElement;

    this.chargeRingEl = this.hudLayerEl.querySelector('.charge-ring') as HTMLDivElement;
    this.chargeProgressCircle = this.hudLayerEl.querySelector('.charge-ring-progress') as SVGCircleElement;

    // Bind top bar buttons
    this.weatherPillBtn.addEventListener('click', () => this.openSettings('weather'));
    this.hudLayerEl.querySelector('[data-action="open-canteen"]')?.addEventListener('click', () => {
      this.openSettings('canteen');
    });
    this.hudLayerEl.querySelector('[data-action="toggle-map"]')?.addEventListener('click', () => {
      this.callbacks.onToggleMap();
    });
    this.hudLayerEl.querySelector('[data-action="customize"]')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onOpenCustomize();
    });
    this.muteBtnEl.addEventListener('click', () => {
      this.muted = this.callbacks.onToggleMute();
      this.updateMuteButton();
    });
    this.hudLayerEl.querySelector('[data-action="open-menu"]')?.addEventListener('click', () => {
      if (this.settingsOpen) {
        this.closeModals();
      } else {
        this.openSettings(this.activeTab);
      }
    });
    this.hudLayerEl.querySelector('[data-action="cancel-canteen"]')?.addEventListener('click', () => {
      this.callbacks.onCancelCanteenHop();
    });

    // Build mobile touch controls inside HUD layer
    const mobileParts = this.buildMobileControls();
    this.mobileRootEl = mobileParts.root;
    this.joystickZoneEl = mobileParts.joystickZone;
    this.joystickThumbEl = mobileParts.joystickThumb;
    this.mobileSprintBtn = mobileParts.sprintBtn;
    this.mobileFunBtns = mobileParts.funBtns;
    this.hudLayerEl.appendChild(this.mobileRootEl);
    this.setupMobileJoystick();

    // Build tabbed settings modal
    const settingsParts = this.buildSettingsModal();
    this.settingsBackdropEl = settingsParts.backdrop;
    this.settingsBodyEl = settingsParts.body;
    this.settingsTabBtns = settingsParts.tabBtns;
    this.container.appendChild(this.settingsBackdropEl);

    // Build canteen finish modal
    const finishParts = this.buildFinishModal();
    this.finishBackdropEl = finishParts.backdrop;
    this.finishTimeEl = finishParts.timeEl;
    this.finishModePillEl = finishParts.modePillEl;
    this.finishNameInputEl = finishParts.nameInputEl;
    this.finishSubmitBtnEl = finishParts.submitBtnEl;
    this.container.appendChild(this.finishBackdropEl);

    // Toast stack (always mounted above everything)
    this.toastStackEl = document.createElement('div');
    this.toastStackEl.className = 'toast-stack';
    this.container.appendChild(this.toastStackEl);

    // Enable mobile controls if touch input occurs
    window.addEventListener(
      'touchstart',
      () => {
        this.mobileRootEl.classList.add('enabled');
      },
      { passive: true, once: true }
    );
  }

  private buildMobileControls(): {
    root: HTMLDivElement;
    joystickZone: HTMLDivElement;
    joystickThumb: HTMLDivElement;
    sprintBtn: HTMLButtonElement;
    funBtns: HTMLButtonElement[];
  } {
    const root = document.createElement('div');
    root.className = 'mobile-controls';
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      root.classList.add('enabled');
    }

    root.innerHTML = `
      <div class="joystick-zone">
        <div class="joystick-thumb"></div>
      </div>
      <div class="mobile-action-pad">
        <button type="button" class="mobile-btn fun-only hidden" data-maction="web">Web</button>
        <button type="button" class="mobile-btn fun-only hidden" data-maction="glide">Glide</button>
        <button type="button" class="mobile-btn fun-only hidden" data-maction="charge">Charge</button>
        <button type="button" class="mobile-btn" data-msprint="1">Sprint</button>
        <button type="button" class="mobile-btn" data-maction="bike">Bike</button>
        <button type="button" class="mobile-btn" data-maction="interact">Use</button>
        <button type="button" class="mobile-btn primary" data-maction="jump" style="grid-column:span 2;width:100%;border-radius:999px;height:50px;">Jump</button>
      </div>
    `;

    const joystickZone = root.querySelector('.joystick-zone') as HTMLDivElement;
    const joystickThumb = root.querySelector('.joystick-thumb') as HTMLDivElement;
    const sprintBtn = root.querySelector('[data-msprint]') as HTMLButtonElement;
    const funBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.fun-only'));

    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.mobileSprintOn = !this.mobileSprintOn;
      sprintBtn.classList.toggle('active', this.mobileSprintOn);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-maction]').forEach((btn) => {
      const action = btn.dataset.maction as MobileAction;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onMobileAction(action);
      });
    });

    return { root, joystickZone, joystickThumb, sprintBtn, funBtns };
  }

  private setupMobileJoystick(): void {
    const maxR = 44;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = this.joystickZoneEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joystickThumbEl.style.transform = `translate(${dx}px, ${dy}px)`;
      const mx = Math.max(-1, Math.min(1, dx / maxR));
      const mz = Math.max(-1, Math.min(1, dy / maxR));
      const mag = Math.min(1, dist / maxR);
      this.callbacks.onMobileInput(mx, mz, this.mobileSprintOn || mag > 0.88);
    };

    const resetStick = () => {
      this.joystickPointerId = null;
      this.joystickThumbEl.style.transform = 'translate(0px, 0px)';
      this.callbacks.onMobileInput(0, 0, false);
    };

    this.joystickZoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joystickPointerId = e.pointerId;
      this.joystickZoneEl.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });

    this.joystickZoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });

    this.joystickZoneEl.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      resetStick();
    });

    this.joystickZoneEl.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      resetStick();
    });
  }

  private buildSettingsModal(): {
    backdrop: HTMLDivElement;
    body: HTMLDivElement;
    tabBtns: HTMLButtonElement[];
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'hud-modal-backdrop hidden';
    backdrop.innerHTML = `
      <div class="hud-modal" role="dialog" aria-modal="true" aria-label="Campus Menu">
        <div class="modal-header">
          <h2 class="modal-title">Campus Menu</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
        </div>
        <div class="modal-tabs">
          <button type="button" class="modal-tab active" data-tab="weather">Weather & Time</button>
          <button type="button" class="modal-tab" data-tab="fun">Fun Mode</button>
          <button type="button" class="modal-tab" data-tab="canteen">Canteen Hop</button>
          <button type="button" class="modal-tab" data-tab="controls">Controls</button>
        </div>
        <div class="modal-body"></div>
      </div>
    `;

    const body = backdrop.querySelector('.modal-body') as HTMLDivElement;
    const tabBtns = Array.from(backdrop.querySelectorAll<HTMLButtonElement>('.modal-tab'));

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeModals();
    });

    backdrop.querySelector('[data-action="close-modal"]')?.addEventListener('click', () => {
      this.closeModals();
    });

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as SettingsTab;
        this.switchTab(tab);
      });
    });

    return { backdrop, body, tabBtns };
  }

  private buildFinishModal(): {
    backdrop: HTMLDivElement;
    timeEl: HTMLDivElement;
    modePillEl: HTMLSpanElement;
    nameInputEl: HTMLInputElement;
    submitBtnEl: HTMLButtonElement;
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'hud-modal-backdrop hidden';
    backdrop.innerHTML = `
      <div class="hud-modal canteen-finish-card" role="dialog" aria-modal="true" aria-label="Canteen Hop Complete">
        <div class="finish-kicker">Canteen Hop Complete</div>
        <div class="finish-time">00:00.00</div>
        <div style="display:flex;justify-content:center;">
          <span class="mode-pill">Standard</span>
        </div>
        <p class="finish-sub">You visited all ${this.world.canteens.length} NUS campus canteens!</p>
        <form class="finish-form">
          <input type="text" class="glass-input" maxlength="20" placeholder="Your name for the leaderboard" autocomplete="off" />
          <div class="finish-actions">
            <button type="button" class="btn-glass btn-sm" data-action="close-finish">Close</button>
            <button type="submit" class="btn-primary btn-sm">Submit Score</button>
          </div>
        </form>
      </div>
    `;

    const timeEl = backdrop.querySelector('.finish-time') as HTMLDivElement;
    const modePillEl = backdrop.querySelector('.mode-pill') as HTMLSpanElement;
    const nameInputEl = backdrop.querySelector('input') as HTMLInputElement;
    const submitBtnEl = backdrop.querySelector('button[type="submit"]') as HTMLButtonElement;
    const form = backdrop.querySelector('form') as HTMLFormElement;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeModals();
    });

    backdrop.querySelector('[data-action="close-finish"]')?.addEventListener('click', () => {
      this.closeModals();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.pendingFinish) return;
      const name = nameInputEl.value.trim().slice(0, 20) || 'Student';
      const { ms, funMode } = this.pendingFinish;
      submitBtnEl.disabled = true;
      submitBtnEl.textContent = 'Submitting…';
      try {
        await this.callbacks.onSubmitLeaderboard(name, ms, funMode);
        this.toast('Score submitted to the Canteen Hop leaderboard!', true);
        this.finishOpen = false;
        this.finishBackdropEl.classList.add('hidden');
        this.openSettings('canteen');
      } catch {
        this.toast('Could not submit score right now.', false);
      } finally {
        submitBtnEl.disabled = false;
        submitBtnEl.textContent = 'Submit Score';
      }
    });

    return { backdrop, timeEl, modePillEl, nameInputEl, submitBtnEl };
  }

  private openSettings(tab: SettingsTab): void {
    this.finishOpen = false;
    this.finishBackdropEl.classList.add('hidden');
    this.settingsOpen = true;
    this.settingsBackdropEl.classList.remove('hidden');
    this.switchTab(tab);
  }

  private switchTab(tab: SettingsTab): void {
    this.activeTab = tab;
    this.settingsTabBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    this.renderSettingsTab();
    if (tab === 'canteen') {
      void this.refreshLeaderboard();
    }
  }

  private renderSettingsTab(): void {
    if (this.activeTab === 'weather') {
      this.renderWeatherTab();
    } else if (this.activeTab === 'fun') {
      this.renderFunTab();
    } else if (this.activeTab === 'canteen') {
      this.renderCanteenTab();
    } else {
      this.renderControlsTab();
    }
  }

  private renderWeatherTab(): void {
    const presets: { id: WeatherPreset; icon: string; label: string }[] = [
      { id: 'live', icon: '🛰', label: 'Live SG' },
      { id: 'golden', icon: '🌅', label: 'Golden Hour' },
      { id: 'noon', icon: '☀', label: 'High Noon' },
      { id: 'storm', icon: '⛈', label: 'Monsoon' },
      { id: 'night', icon: '☾', label: 'Midnight' },
    ];

    this.settingsBodyEl.innerHTML = `
      <div>
        <h3 class="modal-section-title">Atmosphere Presets</h3>
        <div class="preset-grid">
          ${presets
            .map(
              (p) => `
                <button type="button" class="preset-card ${this.activePreset === p.id ? 'active' : ''}" data-preset="${p.id}">
                  <span class="preset-icon">${p.icon}</span>
                  <span>${p.label}</span>
                </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="slider-row">
        <div class="slider-head">
          <span>Singapore Time of Day</span>
          <span class="slider-value" data-hour-readout>${formatHour(this.currentHour)}</span>
        </div>
        <input type="range" class="glass-range" min="0" max="24" step="0.25" value="${this.currentHour.toFixed(2)}" />
      </div>
    `;

    this.settingsBodyEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset as WeatherPreset;
        this.activePreset = preset;
        this.callbacks.onWeatherPreset(preset);
        this.renderWeatherTab();
      });
    });

    const slider = this.settingsBodyEl.querySelector('input[type="range"]') as HTMLInputElement;
    const readout = this.settingsBodyEl.querySelector('[data-hour-readout]') as HTMLElement;

    slider.addEventListener('pointerdown', () => {
      this.sliderDragging = true;
    });
    const finishDrag = () => {
      this.sliderDragging = false;
    };
    slider.addEventListener('pointerup', finishDrag);
    slider.addEventListener('pointercancel', finishDrag);

    slider.addEventListener('input', () => {
      const h = parseFloat(slider.value);
      this.currentHour = h;
      this.activePreset = null;
      readout.textContent = formatHour(h);
      this.settingsBodyEl.querySelectorAll('.preset-card').forEach((c) => c.classList.remove('active'));
      this.callbacks.onHourChange(h);
    });
  }

  private renderFunTab(): void {
    const items: { key: keyof Omit<FunModeConfig, 'enabled'>; name: string; desc: string }[] = [
      { key: 'creativeFly', name: 'Creative Flight', desc: 'Press X or double-tap Space to fly freely (Space up, C down, Shift boost)' },
      { key: 'webSwing', name: 'Web Swing', desc: 'Hold R to shoot a silk line and swing across NUS buildings' },
      { key: 'wallRun', name: 'Wall Run', desc: 'Jump near a building wall while holding W to run along facades' },
      { key: 'glide', name: 'Campus Glider', desc: 'Hold Space while falling to glide smoothly over Kent Ridge' },
      { key: 'chargeJump', name: 'Charge Jump', desc: 'Hold C on the ground and release for a rooftop super-leap' },
      { key: 'ledgeClimb', name: 'Ledge Mantle', desc: 'Vault onto UTown ledges and rooftops' },
    ];

    this.settingsBodyEl.innerHTML = `
      <div class="toggle-list">
        <div class="toggle-row master">
          <div class="toggle-info">
            <span class="toggle-name">Enable Fun Mode</span>
            <span class="toggle-desc">Parkour & aerial traversal across NUS (tagged on leaderboards)</span>
          </div>
          <button type="button" class="switch ${this.funMode.enabled ? 'on' : ''}" data-fun-key="enabled" aria-label="Toggle Fun Mode"></button>
        </div>
        ${items
          .map(
            (it) => `
              <div class="toggle-row">
                <div class="toggle-info">
                  <span class="toggle-name">${it.name}</span>
                  <span class="toggle-desc">${it.desc}</span>
                </div>
                <button type="button" class="switch ${this.funMode[it.key] ? 'on' : ''}" data-fun-key="${it.key}" ${this.funMode.enabled ? '' : 'disabled'} aria-label="Toggle ${it.name}"></button>
              </div>`
          )
          .join('')}
      </div>
    `;

    this.settingsBodyEl.querySelectorAll<HTMLButtonElement>('[data-fun-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.funKey as keyof FunModeConfig;
        this.funMode = { ...this.funMode, [key]: !this.funMode[key] };
        this.syncMobileFunButtons();
        this.callbacks.onFunModeChange({ ...this.funMode });
        this.renderFunTab();
      });
    });
  }

  private renderCanteenTab(): void {
    const filtered = this.leaderboardEntries.filter((entry) => {
      if (this.leaderboardFilter === 'standard') return !entry.funMode;
      if (this.leaderboardFilter === 'fun') return entry.funMode;
      return true;
    });

    const rowsHtml = this.leaderboardLoading
      ? `<div class="lb-empty">Loading leaderboard…</div>`
      : filtered.length === 0
      ? `<div class="lb-empty">No times recorded yet. Be the first to conquer all ${this.world.canteens.length} canteens!</div>`
      : `
        <table class="lb-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Student</th>
              <th>Mode</th>
              <th style="text-align:right;">Time</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .slice(0, 20)
              .map(
                (entry, idx) => `
                  <tr>
                    <td class="lb-rank">${idx + 1}</td>
                    <td>${escapeHtml(entry.name)}</td>
                    <td><span class="mode-pill ${entry.funMode ? 'fun' : ''}">${entry.funMode ? 'Fun' : 'Standard'}</span></td>
                    <td class="lb-time">${formatStopwatch(entry.ms)}</td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

    this.settingsBodyEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:13px;font-weight:500;color:var(--ink);">The NUS Canteen Hop</div>
          <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">
            Touch all ${this.world.canteens.length} campus canteens in one run. Map teleports are locked during a run.
          </div>
        </div>
        <button type="button" class="${this.canteenActive ? 'btn-glass btn-sm' : 'btn-primary btn-sm'}" data-action="toggle-hop">
          ${this.canteenActive ? 'Cancel Run' : 'Start Run'}
        </button>
      </div>

      <div class="lb-controls">
        <div style="display:flex;gap:6px;">
          <button type="button" class="map-filter-chip ${this.leaderboardFilter === 'all' ? 'active' : ''}" data-lb-filter="all">All</button>
          <button type="button" class="map-filter-chip ${this.leaderboardFilter === 'standard' ? 'active' : ''}" data-lb-filter="standard">Standard</button>
          <button type="button" class="map-filter-chip ${this.leaderboardFilter === 'fun' ? 'active' : ''}" data-lb-filter="fun">Fun Mode</button>
        </div>
        <button type="button" class="map-filter-chip" data-action="refresh-lb">↻ Refresh</button>
      </div>

      <div>${rowsHtml}</div>
    `;

    this.settingsBodyEl.querySelector('[data-action="toggle-hop"]')?.addEventListener('click', () => {
      if (this.canteenActive) {
        this.callbacks.onCancelCanteenHop();
      } else {
        this.closeModals();
        this.callbacks.onStartCanteenHop();
      }
    });

    this.settingsBodyEl.querySelectorAll<HTMLButtonElement>('[data-lb-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.leaderboardFilter = btn.dataset.lbFilter as LeaderboardFilter;
        this.renderCanteenTab();
      });
    });

    this.settingsBodyEl.querySelector('[data-action="refresh-lb"]')?.addEventListener('click', () => {
      void this.refreshLeaderboard();
    });
  }

  private renderControlsTab(): void {
    const bindings: [string, string][] = [
      ['W A S D', 'Walk / Steer / Fly'],
      ['Shift', 'Sprint / Fly Boost'],
      ['Space', 'Jump / Hold Glide / Fly Up'],
      ['X / 2×Space', 'Creative Fly Mode'],
      ['C', 'Charge Jump / Fly Down'],
      ['B / G', 'Bicycle / Ring Bell'],
      ['R', 'Web Swing (Fun)'],
      ['E', 'Board ISB Bus / Pet Cat'],
      ['F / Q / V', 'Camera View / 1st Person'],
      ['M / Y', 'Campus Map / Mini-Radar'],
      ['H', 'Canteen Hop Speedrun'],
      ['/ · N', 'Campus Chat · Sticky Note'],
    ];

    this.settingsBodyEl.innerHTML = `
      <div class="controls-grid">
        ${bindings
          .map(
            ([key, label]) => `
              <div class="control-row">
                <span>${label}</span>
                <span class="kbd">${key}</span>
              </div>`
          )
          .join('')}
      </div>

      <div class="modal-footer-actions">
        <button type="button" class="btn-glass btn-sm" data-action="modal-mute">
          ${this.muted ? '🔇 Sound: Muted' : '🔊 Sound: On'}
        </button>
        <button type="button" class="btn-glass btn-sm" data-action="modal-customize">
          Customize Avatar
        </button>
        <button type="button" class="btn-glass btn-sm" data-action="return-title" style="margin-left:auto;">
          Return to Title
        </button>
      </div>
    `;

    this.settingsBodyEl.querySelector('[data-action="modal-mute"]')?.addEventListener('click', () => {
      this.muted = this.callbacks.onToggleMute();
      this.updateMuteButton();
      this.renderControlsTab();
    });

    this.settingsBodyEl.querySelector('[data-action="modal-customize"]')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onOpenCustomize();
    });

    this.settingsBodyEl.querySelector('[data-action="return-title"]')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onReturnTitle();
    });
  }

  private async refreshLeaderboard(): Promise<void> {
    this.leaderboardLoading = true;
    if (this.settingsOpen && this.activeTab === 'canteen') {
      this.renderCanteenTab();
    }
    try {
      const entries = await this.callbacks.onFetchLeaderboard();
      this.leaderboardEntries = [...entries].sort((a, b) => a.ms - b.ms);
    } catch {
      // keep previous entries on failure
    } finally {
      this.leaderboardLoading = false;
      if (this.settingsOpen && this.activeTab === 'canteen') {
        this.renderCanteenTab();
      }
    }
  }

  private updateMuteButton(): void {
    this.muteBtnEl.textContent = this.muted ? '🔇' : '🔊';
    this.muteBtnEl.classList.toggle('hud-pill-muted', this.muted);
  }

  private syncMobileFunButtons(): void {
    for (const btn of this.mobileFunBtns) {
      btn.classList.toggle('hidden', !this.funMode.enabled);
    }
  }

  public setVisible(v: boolean): void {
    this.hudLayerEl.classList.toggle('hidden', !v);
    const reticle = document.getElementById('reticle');
    if (reticle) {
      reticle.classList.toggle('visible', v);
    }
    if (!v) {
      this.closeModals();
      this.setChargeProgress(0);
    }
  }

  public showAreaBanner(name: string, subtitle: string): void {
    this.areaBannerNameEl.textContent = name;
    this.areaBannerSubEl.textContent = subtitle;
    this.areaBannerEl.classList.add('visible');

    if (this.areaBannerTimer !== null) {
      window.clearTimeout(this.areaBannerTimer);
    }
    this.areaBannerTimer = window.setTimeout(() => {
      this.areaBannerEl.classList.remove('visible');
      this.areaBannerTimer = null;
    }, 3400);
  }

  public setPrompt(text: string | null): void {
    if (!text) {
      this.promptEl.classList.remove('visible');
      return;
    }
    // Render bracketed keys like [E] or [Space] as styled kbd pills
    const formatted = escapeHtml(text).replace(/\[([^\]]+)\]/g, '<span class="kbd">$1</span>');
    if (this.promptEl.innerHTML !== formatted) {
      this.promptEl.innerHTML = formatted;
    }
    this.promptEl.classList.add('visible');
  }

  public setBusHud(bus: BusSnapshot | null): void {
    if (!bus) {
      this.busBarEl.classList.remove('visible');
      return;
    }
    this.busRouteBadgeEl.textContent = bus.routeId;
    this.busRouteBadgeEl.style.backgroundColor = bus.color || '#ef7c00';
    this.busStatusLabelEl.textContent = bus.atStop ? 'At Bus Stop' : 'Next Stop';
    this.busStopNameEl.textContent = bus.nextStop;
    this.busBarEl.classList.add('visible');
  }

  public setWeatherDisplay(state: TimeWeatherState): void {
    this.currentHour = state.hour;
    this.clockEl.textContent = formatHour(state.hour);
    this.weatherIconEl.textContent = weatherIcon(state.weather, state.nightFactor);
    this.weatherTextEl.textContent = `${state.weatherLabel} · ${Math.round(state.tempC)}°C`;
    this.liveBadgeEl.style.display = state.liveMode ? '' : 'none';

    if (this.settingsOpen && this.activeTab === 'weather' && !this.sliderDragging) {
      const slider = this.settingsBodyEl.querySelector<HTMLInputElement>('input[type="range"]');
      const readout = this.settingsBodyEl.querySelector<HTMLElement>('[data-hour-readout]');
      if (slider) slider.value = state.hour.toFixed(2);
      if (readout) readout.textContent = formatHour(state.hour);
    }
  }

  public setOnlineCount(n: number): void {
    this.onlineCountEl.textContent = String(Math.max(1, Math.floor(n)));
  }

  public setChargeProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    if (clamped <= 0.01) {
      this.chargeRingEl.classList.remove('visible');
      return;
    }
    const offset = CHARGE_CIRCUMFERENCE * (1 - clamped);
    this.chargeProgressCircle.style.strokeDashoffset = offset.toFixed(2);
    this.chargeRingEl.classList.add('visible');
  }

  public setCanteenHopState(state: CanteenHopState): void {
    this.canteenActive = state.active;
    this.canteenHudEl.classList.toggle('hidden', !state.active);
    if (!state.active) {
      if (this.settingsOpen && this.activeTab === 'canteen') {
        this.renderCanteenTab();
      }
      return;
    }

    const total = this.world.canteens.length;
    this.canteenTimerEl.textContent = formatStopwatch(state.elapsedMs);
    this.canteenCountEl.textContent = `${state.visited.size} / ${total}`;
    this.canteenModePillEl.textContent = state.usedFunMode ? 'Fun Mode' : 'Standard';
    this.canteenModePillEl.classList.toggle('fun', state.usedFunMode);

    // Rebuild checklist only when visited count changes or empty
    const key = `${state.visited.size}:${Array.from(state.visited).sort().join(',')}`;
    if (this.canteenListEl.dataset.key !== key) {
      this.canteenListEl.dataset.key = key;
      this.canteenListEl.innerHTML = this.world.canteens
        .map((c) => {
          const done = state.visited.has(c.id);
          return `
            <div class="canteen-item ${done ? 'done' : ''}">
              <span class="canteen-star">${done ? '★' : '☆'}</span>
              <span>${escapeHtml(c.name)}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  public showCanteenFinish(ms: number, funMode: boolean, defaultName: string): void {
    this.settingsOpen = false;
    this.settingsBackdropEl.classList.add('hidden');
    this.pendingFinish = { ms, funMode };
    this.finishTimeEl.textContent = formatStopwatch(ms);
    this.finishModePillEl.textContent = funMode ? 'Fun Mode' : 'Standard';
    this.finishModePillEl.classList.toggle('fun', funMode);
    this.finishNameInputEl.value = defaultName;
    this.finishSubmitBtnEl.disabled = false;
    this.finishSubmitBtnEl.textContent = 'Submit Score';
    this.finishOpen = true;
    this.finishBackdropEl.classList.remove('hidden');
  }

  public setFps(fps: number, visible: boolean): void {
    this.fpsPillEl.classList.toggle('hidden', !visible);
    if (visible) {
      this.fpsPillEl.textContent = `${Math.round(fps)} FPS`;
    }
  }

  public toast(message: string, accent = false): void {
    const el = document.createElement('div');
    el.className = `toast${accent ? ' accent' : ''}`;
    el.textContent = message;
    this.toastStackEl.appendChild(el);

    requestAnimationFrame(() => {
      el.classList.add('visible');
    });

    window.setTimeout(() => {
      el.classList.remove('visible');
      window.setTimeout(() => el.remove(), 280);
    }, 3200);
  }

  public isModalOpen(): boolean {
    return this.settingsOpen || this.finishOpen;
  }

  public closeModals(): void {
    this.settingsOpen = false;
    this.finishOpen = false;
    this.settingsBackdropEl.classList.add('hidden');
    this.finishBackdropEl.classList.add('hidden');
  }
}
