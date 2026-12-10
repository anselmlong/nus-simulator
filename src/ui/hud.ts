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
  /** Toggle the quest log (J) */
  onToggleQuests?: () => void;
}

const CHARGE_CIRCUMFERENCE = 2 * Math.PI * 28;

function svgIcon(paths: string, size = 16): string {
  return `<svg class="ui-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${paths}</svg>`;
}

const ICONS = {
  flag: svgIcon('<path d="M5 3v18M5 4h13l-3 5 3 5H5"/>', 16),
  quests: svgIcon('<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>', 16),
  map: svgIcon('<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6zM9 3v15M15 6v15"/>', 16),
  avatar: svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 20v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>', 16),
  soundOn: svgIcon('<path d="M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', 16),
  soundOff: svgIcon('<path d="M11 5L6 9H3v6h3l5 4V5zM16 9l6 6M22 9l-6 6"/>', 16),
  menu: svgIcon('<path d="M3 6h18M3 12h18M3 18h18"/>', 16),
  close: svgIcon('<path d="M6 6l12 12M18 6L6 18"/>', 16),
  refresh: svgIcon('<path d="M20 12a8 8 0 1 1-2.3-5.6L20 9M20 4v5h-5"/>', 13),
  check: svgIcon('<path d="M4 12l5 5L20 6"/>', 14),
  box: svgIcon('<rect x="5" y="5" width="14" height="14"/>', 14),
  sun: svgIcon(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M19.07 4.93l-2.12 2.12M7.05 16.95l-2.12 2.12"/>',
    16
  ),
  moon: svgIcon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', 16),
  partlyCloudy: svgIcon(
    '<path d="M12 3v2M5.6 5.6l1.4 1.4M18.4 5.6l-1.4 1.4M8 12a4 4 0 0 1 7.6-1.6"/><path d="M6 19h12a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.7 12.1 3.5 3.5 0 0 0 6 19z"/>',
    16
  ),
  overcast: svgIcon(
    '<path d="M6 18h12a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.7 11.1 3.5 3.5 0 0 0 6 18z"/>',
    16
  ),
  rain: svgIcon(
    '<path d="M6 15h12a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.7 8.1 3.5 3.5 0 0 0 6 15z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
    16
  ),
  storm: svgIcon(
    '<path d="M6 15h12a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.7 8.1 3.5 3.5 0 0 0 6 15z"/><path d="M13 15l-2 4h3l-2 4"/>',
    16
  ),
  live: svgIcon(
    '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/>',
    16
  ),
  golden: svgIcon('<path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 5v4M5.6 9.6l2.1 2.1M18.4 9.6l-2.1 2.1"/>', 16),
};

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

function weatherIconKey(kind: WeatherKind, nightFactor: number): keyof typeof ICONS {
  switch (kind) {
    case 'storm':
      return 'storm';
    case 'rain':
    case 'drizzle':
      return 'rain';
    case 'overcast':
      return 'overcast';
    case 'partly_cloudy':
      return nightFactor > 0.5 ? 'overcast' : 'partlyCloudy';
    case 'clear':
    default:
      return nightFactor > 0.55 ? 'moon' : 'sun';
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
  private lastWeatherIconKey = '';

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
        <div class="hud-telemetry-row">
          <button type="button" class="hud-plate hud-plate-btn hud-weather-plate" data-action="open-weather" title="Weather & Time">
            <span class="hud-clock">10:00 SGT</span>
            <span class="hud-sep"></span>
            <span class="hud-weather-icon">${ICONS.sun}</span>
            <span class="hud-weather-text">30°C · Clear</span>
            <span class="hud-live-badge">LIVE</span>
          </button>
          <div class="hud-plate hud-fps-plate hidden">60 FPS</div>
        </div>

        <div class="canteen-hud hidden">
          <div class="canteen-hud-head">
            <span class="canteen-hud-title">Canteen Hop</span>
            <span class="canteen-count">0/${world.canteens.length}</span>
          </div>
          <div class="canteen-hud-body">
            <div class="canteen-hud-timer-row">
              <span class="canteen-timer">00:00.00</span>
            </div>
            <div class="canteen-list"></div>
            <div class="canteen-hud-foot">
              <span class="mode-tag">Standard</span>
              <button type="button" class="canteen-cancel-btn" data-action="cancel-canteen">Cancel</button>
            </div>
          </div>
        </div>
      </div>

      <div class="hud-top-right">
        <div class="hud-plate hud-online-plate" title="Students online">
          <span class="online-dot"></span>
          <span class="hud-online-count">1 ONLINE</span>
        </div>
        <div class="hud-icon-bar" role="toolbar" aria-label="Campus controls">
          <button type="button" class="hud-icon-btn" data-action="quests" title="Quest Log (J)" aria-label="Quest Log">${ICONS.quests}</button>
          <button type="button" class="hud-icon-btn" data-action="open-canteen" title="Canteen Hop & Leaderboard (H)" aria-label="Canteen Hop">${ICONS.flag}</button>
          <button type="button" class="hud-icon-btn" data-action="toggle-map" title="Campus Map (M)" aria-label="Campus Map">${ICONS.map}</button>
          <button type="button" class="hud-icon-btn" data-action="customize" title="Customize Avatar" aria-label="Customize Avatar">${ICONS.avatar}</button>
          <button type="button" class="hud-icon-btn" data-action="mute" title="Toggle Sound" aria-label="Toggle Sound">${ICONS.soundOn}</button>
          <button type="button" class="hud-icon-btn" data-action="open-menu" title="Campus Menu (Esc)" aria-label="Campus Menu">${ICONS.menu}</button>
        </div>
      </div>

      <div class="area-banner">
        <div class="area-banner-name"></div>
        <div class="area-banner-rule"></div>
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
        <span class="bus-alight-hint"><span class="kbd bus-alight-key">E</span> Alight</span>
      </div>

      <div class="keybind-strip">
        <span><b>WASD</b> Move</span>
        <span><b>X</b> Fly</span>
        <span><b>B</b> Bike</span>
        <span><b>R</b> Swing</span>
        <span><b>E</b> Talk/Act</span>
        <span><b>J</b> Quests</span>
        <span><b>M</b> Map</span>
        <span><b>H</b> Hop</span>
        <span><b>/</b> Chat</span>
        <span><b>N</b> Note</span>
      </div>
    `;
    this.container.appendChild(this.hudLayerEl);

    // Grab HUD references
    this.weatherPillBtn = this.hudLayerEl.querySelector('[data-action="open-weather"]') as HTMLButtonElement;
    this.clockEl = this.hudLayerEl.querySelector('.hud-clock') as HTMLSpanElement;
    this.weatherIconEl = this.hudLayerEl.querySelector('.hud-weather-icon') as HTMLSpanElement;
    this.weatherTextEl = this.hudLayerEl.querySelector('.hud-weather-text') as HTMLSpanElement;
    this.liveBadgeEl = this.hudLayerEl.querySelector('.hud-live-badge') as HTMLSpanElement;
    this.fpsPillEl = this.hudLayerEl.querySelector('.hud-fps-plate') as HTMLDivElement;

    this.canteenHudEl = this.hudLayerEl.querySelector('.canteen-hud') as HTMLDivElement;
    this.canteenTimerEl = this.hudLayerEl.querySelector('.canteen-timer') as HTMLSpanElement;
    this.canteenCountEl = this.hudLayerEl.querySelector('.canteen-count') as HTMLSpanElement;
    this.canteenListEl = this.hudLayerEl.querySelector('.canteen-list') as HTMLDivElement;
    this.canteenModePillEl = this.hudLayerEl.querySelector('.canteen-hud .mode-tag') as HTMLSpanElement;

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
    this.hudLayerEl.querySelector('[data-action="quests"]')?.addEventListener('click', () => {
      this.callbacks.onToggleQuests?.();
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
        // Touch players alight with the on-screen Use button, not the E key
        this.container.querySelectorAll('.bus-alight-key').forEach((el) => (el.textContent = 'Use'));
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
        <button type="button" class="mobile-btn primary" data-maction="jump">Jump</button>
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
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="modal-tabs" role="tablist">
          <button type="button" class="modal-tab active" data-tab="weather" role="tab">Weather &amp; Time</button>
          <button type="button" class="modal-tab" data-tab="fun" role="tab">Parkour &amp; Fly</button>
          <button type="button" class="modal-tab" data-tab="canteen" role="tab">Canteen Hop</button>
          <button type="button" class="modal-tab" data-tab="controls" role="tab">Controls</button>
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
        <h2 class="finish-heading">Canteen Hop Complete</h2>
        <div class="finish-time">00:00.00</div>
        <div class="finish-mode-wrap">
          <span class="mode-tag">Standard</span>
        </div>
        <p class="finish-sub">All ${this.world.canteens.length} NUS campus canteens cleared.</p>
        <form class="finish-form">
          <input type="text" class="field-input" maxlength="20" placeholder="Your name for the leaderboard" autocomplete="off" />
          <div class="finish-actions">
            <button type="button" class="btn-secondary btn-sm" data-action="close-finish">Close</button>
            <button type="submit" class="btn-primary btn-sm">Submit Score</button>
          </div>
        </form>
      </div>
    `;

    const timeEl = backdrop.querySelector('.finish-time') as HTMLDivElement;
    const modePillEl = backdrop.querySelector('.mode-tag') as HTMLSpanElement;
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
        this.toast('Score submitted to the Canteen Hop leaderboard.', true);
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
      { id: 'live', icon: ICONS.live, label: 'Live SG' },
      { id: 'golden', icon: ICONS.golden, label: 'Golden' },
      { id: 'noon', icon: ICONS.sun, label: 'Noon' },
      { id: 'storm', icon: ICONS.storm, label: 'Monsoon' },
      { id: 'night', icon: ICONS.moon, label: 'Night' },
    ];

    this.settingsBodyEl.innerHTML = `
      <div>
        <h3 class="modal-section-title">Atmosphere Presets</h3>
        <div class="preset-grid">
          ${presets
            .map(
              (p) => `
                <button type="button" class="preset-btn ${this.activePreset === p.id ? 'active' : ''}" data-preset="${p.id}">
                  ${p.icon}
                  <span>${p.label}</span>
                </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="slider-row">
        <div class="slider-head">
          <span>Singapore Time of Day</span>
          <span class="slider-value" data-hour-readout>${formatHour(this.currentHour)} SGT</span>
        </div>
        <input type="range" class="hud-range" min="0" max="24" step="0.25" value="${this.currentHour.toFixed(2)}" />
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
      readout.textContent = `${formatHour(h)} SGT`;
      this.settingsBodyEl.querySelectorAll('.preset-btn').forEach((c) => c.classList.remove('active'));
      this.callbacks.onHourChange(h);
    });
  }

  private renderFunTab(): void {
    const items: { key: keyof Omit<FunModeConfig, 'enabled'>; name: string; desc: string }[] = [
      { key: 'creativeFly', name: 'Creative Flight', desc: 'Press X or double-tap Space to fly freely (Space up, C down, Shift boost)' },
      { key: 'webSwing', name: 'Web Swing', desc: 'Hold R to shoot a line and swing across NUS buildings' },
      { key: 'wallRun', name: 'Wall Run', desc: 'Jump near a building wall while holding W to run along facades' },
      { key: 'glide', name: 'Campus Glider', desc: 'Hold Space while falling to glide smoothly over Kent Ridge' },
      { key: 'chargeJump', name: 'Charge Jump', desc: 'Hold C on the ground and release for a rooftop super-leap' },
      { key: 'ledgeClimb', name: 'Ledge Mantle', desc: 'Vault onto UTown ledges and rooftops' },
    ];

    this.settingsBodyEl.innerHTML = `
      <div class="toggle-list">
        <div class="toggle-row master">
          <div class="toggle-info">
            <span class="toggle-name">Enable Parkour &amp; Fly</span>
            <span class="toggle-desc">Aerial traversal across NUS (tagged as Fun Mode on leaderboards)</span>
          </div>
          <button type="button" class="switch ${this.funMode.enabled ? 'on' : ''}" data-fun-key="enabled" aria-label="Toggle Parkour and Fly"></button>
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
      ? `<div class="lb-empty">No times recorded yet. Clear all ${this.world.canteens.length} canteens to set the benchmark.</div>`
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
                    <td><span class="mode-tag ${entry.funMode ? 'fun' : ''}">${entry.funMode ? 'Fun' : 'Standard'}</span></td>
                    <td class="lb-time">${formatStopwatch(entry.ms)}</td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

    this.settingsBodyEl.innerHTML = `
      <div class="canteen-tab-head">
        <div>
          <div class="canteen-tab-title">NUS Canteen Hop</div>
          <div class="canteen-tab-desc">
            Visit all ${this.world.canteens.length} campus canteens in one run. Map teleports are locked during a run.
          </div>
        </div>
        <button type="button" class="${this.canteenActive ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}" data-action="toggle-hop">
          ${this.canteenActive ? 'Cancel Run' : 'Start Run'}
        </button>
      </div>

      <div class="lb-controls">
        <div class="lb-filter-group">
          <button type="button" class="map-filter-tab ${this.leaderboardFilter === 'all' ? 'active' : ''}" data-lb-filter="all">All</button>
          <button type="button" class="map-filter-tab ${this.leaderboardFilter === 'standard' ? 'active' : ''}" data-lb-filter="standard">Standard</button>
          <button type="button" class="map-filter-tab ${this.leaderboardFilter === 'fun' ? 'active' : ''}" data-lb-filter="fun">Fun Mode</button>
        </div>
        <button type="button" class="map-filter-tab" data-action="refresh-lb">${ICONS.refresh}<span>Refresh</span></button>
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
      ['Space', 'Jump / Glide / Fly Up'],
      ['X / 2x Space', 'Creative Fly Mode'],
      ['C', 'Charge Jump / Fly Down'],
      ['B / G', 'Bicycle / Ring Bell'],
      ['R', 'Web Swing (Fun)'],
      ['E', 'Board ISB Bus / Pet Cat'],
      ['F / Q / V', 'Camera / 1st Person'],
      ['M / Y', 'Campus Map / Radar'],
      ['H', 'Canteen Hop Run'],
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
        <button type="button" class="btn-secondary btn-sm" data-action="modal-mute">
          ${this.muted ? ICONS.soundOff : ICONS.soundOn}
          <span>${this.muted ? 'Sound: Muted' : 'Sound: On'}</span>
        </button>
        <button type="button" class="btn-secondary btn-sm" data-action="modal-customize">
          Customize Avatar
        </button>
        <button type="button" class="btn-secondary btn-sm" data-action="return-title" style="margin-left:auto;">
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
    this.muteBtnEl.innerHTML = this.muted ? ICONS.soundOff : ICONS.soundOn;
    this.muteBtnEl.classList.toggle('hud-plate-muted', this.muted);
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
    // Touch players have a "Use" button, not an E key
    if (this.mobileRootEl.classList.contains('enabled')) text = text.replace(/^Press \[E\]/, 'Tap [Use]');
    // Render bracketed keys like [E] or [Space] as styled kbd badges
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
    this.busRouteBadgeEl.style.backgroundColor = bus.color || '#ff6b35';
    this.busStatusLabelEl.textContent = bus.atStop ? 'At Stop' : 'Next Stop';
    this.busStopNameEl.textContent = bus.nextStop;
    this.busBarEl.classList.add('visible');
  }

  public setWeatherDisplay(state: TimeWeatherState): void {
    this.currentHour = state.hour;
    this.clockEl.textContent = `${formatHour(state.hour)} SGT`;
    const iconKey = weatherIconKey(state.weather, state.nightFactor);
    if (iconKey !== this.lastWeatherIconKey) {
      this.lastWeatherIconKey = iconKey;
      this.weatherIconEl.innerHTML = ICONS[iconKey];
    }
    this.weatherTextEl.textContent = `${Math.round(state.tempC)}°C · ${state.weatherLabel}`;
    this.liveBadgeEl.style.display = state.liveMode ? '' : 'none';

    if (this.settingsOpen && this.activeTab === 'weather' && !this.sliderDragging) {
      const slider = this.settingsBodyEl.querySelector<HTMLInputElement>('input[type="range"]');
      const readout = this.settingsBodyEl.querySelector<HTMLElement>('[data-hour-readout]');
      if (slider) slider.value = state.hour.toFixed(2);
      if (readout) readout.textContent = `${formatHour(state.hour)} SGT`;
    }
  }

  public setOnlineCount(n: number): void {
    this.onlineCountEl.textContent = `${Math.max(1, Math.floor(n))} ONLINE`;
    this.onlineCountEl.parentElement?.setAttribute('title', `${Math.max(1, Math.floor(n))} students online`);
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
    this.canteenCountEl.textContent = `${state.visited.size}/${total}`;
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
              <span class="canteen-check">${done ? ICONS.check : ICONS.box}</span>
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
      window.setTimeout(() => el.remove(), 260);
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
