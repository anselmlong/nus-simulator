import './onboarding.css';

export type StartMode = 'freeroam' | 'missions' | 'explorer';
export type StarterTaskId = 'move' | 'weapon' | 'morph' | 'transit' | 'stunt';

export interface MissionSummary {
  id: string;
  title: string;
  reward: number;
  completed: boolean;
}

export interface OnboardingDeps {
  phone: boolean;
  getInitialName: () => string;
  trySetName: (raw: string) => { ok: boolean; name: string; reason?: string };
  onStart: (mode: StartMode) => void;
  onOpenChange: (open: boolean) => void;
  onTaskReward: (id: StarterTaskId, label: string, credits: number) => void;
  onCompleteAll: (bonusCredits: number) => void;
  onUiClick: () => void;
  onSelectMission?: (missionId: string) => void;
  getMissions?: () => readonly MissionSummary[];
}

interface StarterTaskSpec {
  readonly id: StarterTaskId;
  readonly label: string;
  readonly credits: number;
}

interface StartModeSpec {
  readonly id: StartMode;
  readonly title: string;
  readonly description: string;
  readonly iconSvg: string;
}

interface StoredOnboardingState {
  completed: StarterTaskId[];
  dismissed: boolean;
  allBonusAwarded: boolean;
}

type HelpTabId = 'controls' | 'missions';

const STORAGE_KEY = 'nus-gta-onboarding-v1';
const ALL_DONE_BONUS = 150;
const CELEBRATION_MS = 3200;
const FADE_MS = 300;
const NAME_MAX_LEN = 18;

const STARTER_TASKS: readonly StarterTaskSpec[] = [
  { id: 'move', label: 'Walk or sprint around', credits: 25 },
  { id: 'weapon', label: 'Equip & fire SMG or RPG (2/3)', credits: 40 },
  { id: 'morph', label: 'Morph to Cat or Chicken (X)', credits: 40 },
  { id: 'transit', label: 'Ride a bus or start a Mission', credits: 75 },
  { id: 'stunt', label: 'Hit a Ramp, Star, or pet Puffin', credits: 50 },
];

const STARTER_TASK_BY_ID: ReadonlyMap<StarterTaskId, StarterTaskSpec> = new Map(
  STARTER_TASKS.map((t) => [t.id, t]),
);

const START_MODES: readonly StartModeSpec[] = [
  {
    id: 'freeroam',
    title: 'Chaos Sandbox',
    description: 'SMG & RPG ready. Hit jump ramps, dodge Campus Security, cause mayhem.',
    iconSvg:
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="10" cy="10" r="6"/><path d="M10 2v3M10 15v3M2 10h3M15 10h3"/></svg>',
  },
  {
    id: 'missions',
    title: 'Missions & Buses',
    description: 'Jump straight into Rogue D1. Hijack shuttles & rack up Meal Credits.',
    iconSvg:
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="4" width="14" height="10" rx="2"/><path d="M3 10h14M6 16v-2M14 16v-2M6.5 12h.01M13.5 12h.01"/></svg>',
  },
  {
    id: 'explorer',
    title: 'Cat & Stunt Explorer',
    description: 'Start as a Campus Cat beside Puffin. Glide rooftops & collect Gold Stars.',
    iconSvg:
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M10 2.5l2.3 4.7 5.2.8-3.8 3.6.9 5.2L10 14.3 5.4 16.8l.9-5.2-3.8-3.6 5.2-.8z"/></svg>',
  },
];

const DESKTOP_STRIP: readonly [string, string][] = [
  ['WASD', 'Move'],
  ['Click', 'Look/Shoot'],
  ['1/2/3', 'Weapons'],
  ['X', 'Morph'],
  ['B', 'Bike'],
  ['F', 'Bus'],
  ['M', 'Map'],
  ['H', 'Help'],
];

const MOBILE_STRIP: readonly [string, string][] = [
  ['Left Stick', 'Move & Steer'],
  ['Swipe', 'Look'],
  ['Fire', 'Shoot'],
  ['X', 'Morph'],
  ['Map', 'Teleport'],
];

const DESKTOP_HELP_KEYS: readonly [string, string][] = [
  ['WASD', 'Move'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump / Chicken Glide'],
  ['Click', 'Look / Fire Weapon'],
  ['1 / 2 / 3', 'Unarmed / SMG / RPG'],
  ['X', 'Morph (Student / Cat / Chicken)'],
  ['B', 'Ride Bicycle'],
  ['F', 'Board / Hijack Bus'],
  ['E', 'Interact / Pet Cat'],
  ['V', 'First / Third Person'],
  ['M', 'Campus Map & Teleport'],
  ['P', 'Campus Passport'],
  ['T', 'Multiplayer Chat'],
  ['H', 'Controls & Missions'],
  ['N', 'Mute / Unmute Audio'],
];

const MOBILE_HELP_KEYS: readonly [string, string][] = [
  ['Left Stick', 'Move, sprint & steer fixed POV'],
  ['Swipe Screen', 'Free-look / aim anytime'],
  ['Fire Button', 'Shoot equipped weapon'],
  ['Jump Button', 'Jump / Hold to glide'],
  ['Morph Pill', 'Swap Student, Cat & Chicken'],
  ['Map Button', 'Open map & teleport anywhere'],
];

const SANDBOX_TIPS: readonly [string, string][] = [
  ['Jump Ramps & Boost Pads', 'Hit yellow stunt ramps and speed strips for huge air and Meal Credits.'],
  ['24 Gold Stars', 'Collect hidden Gold Stars on rooftops, walkways, and campus landmarks.'],
  ['Campus Security (1★–5★)', 'Mayhem raises Wanted Stars. Outrun security buggies or lie low to cool down.'],
  ['Rocket Jumping', 'Equip the RPG (3), aim downward, and jump while firing to reach rooftops.'],
  ['Chicken Gliding', 'Morph into a Chicken (X) and hold Jump in mid-air to glide across campus.'],
];

const CHECK_SVG =
  '<svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M2.5 7.2L5.6 10.3L11.5 3.6"/></svg>';

const CLOSE_SVG =
  '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M5 5l10 10M15 5L5 15"/></svg>';

const HELP_SVG =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="10" cy="10" r="7.6"/>' +
  '<path d="M7.8 7.6a2.3 2.3 0 0 1 4.4.8c0 1.4-2.2 1.8-2.2 3.1"/>' +
  '<circle cx="10" cy="14.3" r="0.7" fill="currentColor" stroke="none"/></svg>';

function isStarterTaskId(v: unknown): v is StarterTaskId {
  return v === 'move' || v === 'weapon' || v === 'morph' || v === 'transit' || v === 'stunt';
}

function readSkipParams(): { skipTitle: boolean; capture: boolean } {
  if (typeof location === 'undefined') return { skipTitle: false, capture: false };
  const params = new URLSearchParams(location.search);
  const capture = params.get('capture') === '1';
  const skipTitle = capture || params.get('skipTitle') === '1';
  return { skipTitle, capture };
}

function loadStoredState(): StoredOnboardingState {
  const fallback: StoredOnboardingState = { completed: [], dismissed: false, allBonusAwarded: false };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const rec = parsed as Record<string, unknown>;
    const completed: StarterTaskId[] = [];
    if (Array.isArray(rec.completed)) {
      for (const item of rec.completed) {
        if (isStarterTaskId(item) && !completed.includes(item)) {
          completed.push(item);
        }
      }
    }
    const dismissed = typeof rec.dismissed === 'boolean' ? rec.dismissed : false;
    const allBonusAwarded =
      typeof rec.allBonusAwarded === 'boolean' ? rec.allBonusAwarded : completed.length >= STARTER_TASKS.length;
    return { completed, dismissed, allBonusAwarded };
  } catch {
    return fallback;
  }
}

function saveStoredState(state: StoredOnboardingState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or storage quota full: keep working in memory.
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

export class GameOnboarding {
  private readonly deps: OnboardingDeps;

  private titleOpen: boolean;
  private helpOpen = false;
  private hasStarted: boolean;
  private hidden = false;
  private disposed = false;
  private readonly captureMode: boolean;

  private selectedMode: StartMode = 'freeroam';
  private activeHelpTab: HelpTabId = 'controls';
  private lastAppliedName: string;

  private completedTasks: Set<StarterTaskId>;
  private checklistDismissed: boolean;
  private checklistCollapsed: boolean;
  private allBonusAwarded: boolean;
  private celebrating = false;

  private readonly timers: number[] = [];
  private readonly helpButtons: HTMLButtonElement[] = [];

  // Title overlay elements
  private readonly titleOverlay: HTMLDivElement;
  private readonly titleOnlineEl: HTMLDivElement;
  private readonly titleOnlineText: HTMLSpanElement;
  private readonly nameInput: HTMLInputElement;
  private readonly nameErrorEl: HTMLParagraphElement;
  private readonly modeButtons: Map<StartMode, HTMLButtonElement>;
  private readonly playBtn: HTMLButtonElement;

  // Starter checklist elements
  private readonly checklistEl: HTMLElement;
  private readonly checklistCountEl: HTMLSpanElement;
  private readonly checklistFillEl: HTMLDivElement;
  private readonly checklistCollapseBtn: HTMLButtonElement;
  private readonly checklistBonusEl: HTMLDivElement;
  private readonly taskRows: Map<StarterTaskId, HTMLLIElement>;

  // Help & missions modal elements
  private readonly helpModal: HTMLDivElement;
  private readonly helpTabControlsBtn: HTMLButtonElement;
  private readonly helpTabMissionsBtn: HTMLButtonElement;
  private readonly helpPanelControls: HTMLDivElement;
  private readonly helpPanelMissions: HTMLDivElement;
  private readonly helpMissionsList: HTMLDivElement;

  private readonly onWindowKeyDown: (e: KeyboardEvent) => void;

  constructor(deps: OnboardingDeps) {
    this.deps = deps;

    const { skipTitle, capture } = readSkipParams();
    this.captureMode = capture;
    this.hasStarted = skipTitle;
    this.titleOpen = !skipTitle;
    this.lastAppliedName = deps.getInitialName();

    const stored = loadStoredState();
    this.completedTasks = new Set(stored.completed);
    this.allBonusAwarded = stored.allBonusAwarded || this.completedTasks.size >= STARTER_TASKS.length;
    this.checklistDismissed = stored.dismissed || this.allBonusAwarded;
    this.checklistCollapsed = deps.phone;

    // --- 1. Build Title Overlay ---
    this.titleOverlay = document.createElement('div');
    this.titleOverlay.id = 'title-overlay';
    this.titleOverlay.setAttribute('data-ui', '');
    this.titleOverlay.setAttribute('role', 'dialog');
    this.titleOverlay.setAttribute('aria-modal', 'true');
    this.titleOverlay.setAttribute('aria-labelledby', 'title-heading');
    this.titleOverlay.hidden = !this.titleOpen;

    const titleCard = document.createElement('div');
    titleCard.className = 'title-card';

    const titleHeader = document.createElement('header');
    titleHeader.className = 'title-header';

    const titleBrand = document.createElement('div');
    titleBrand.className = 'title-brand';

    const heading = document.createElement('h1');
    heading.id = 'title-heading';
    heading.innerHTML = 'GTA: <span class="title-accent">KENT RIDGE</span>';

    const subtitle = document.createElement('p');
    subtitle.className = 'title-subtitle';
    subtitle.textContent = 'OPEN-WORLD CAMPUS SANDBOX · MULTIPLAYER';

    titleBrand.append(heading, subtitle);

    this.titleOnlineEl = document.createElement('div');
    this.titleOnlineEl.id = 'title-online';
    const onlineDot = document.createElement('span');
    onlineDot.className = 'title-online-dot';
    onlineDot.setAttribute('aria-hidden', 'true');
    this.titleOnlineText = document.createElement('span');
    this.titleOnlineText.textContent = 'Connecting...';
    this.titleOnlineEl.append(onlineDot, this.titleOnlineText);

    titleHeader.append(titleBrand, this.titleOnlineEl);

    // Name input
    const nameField = document.createElement('div');
    nameField.className = 'title-name-field';

    const nameRow = document.createElement('div');
    nameRow.className = 'title-name-row';

    const nameLabel = document.createElement('label');
    nameLabel.className = 'title-name-label';
    nameLabel.htmlFor = 'title-name-input';
    nameLabel.textContent = 'Player Name';

    this.nameInput = document.createElement('input');
    this.nameInput.id = 'title-name-input';
    this.nameInput.type = 'text';
    this.nameInput.maxLength = NAME_MAX_LEN;
    this.nameInput.autocomplete = 'off';
    this.nameInput.spellcheck = false;
    this.nameInput.placeholder = 'Enter display name';
    this.nameInput.value = this.lastAppliedName;

    this.nameErrorEl = document.createElement('p');
    this.nameErrorEl.className = 'title-name-error';
    this.nameErrorEl.setAttribute('role', 'alert');
    this.nameErrorEl.hidden = true;

    nameRow.append(nameLabel, this.nameInput);
    nameField.append(nameRow, this.nameErrorEl);

    // Playstyle radio cards
    const modesWrap = document.createElement('div');
    modesWrap.className = 'title-modes';
    modesWrap.setAttribute('role', 'radiogroup');
    modesWrap.setAttribute('aria-label', 'Choose playstyle');

    this.modeButtons = new Map();
    for (const spec of START_MODES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'title-mode-card';
      card.dataset.mode = spec.id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(spec.id === this.selectedMode));

      const top = document.createElement('div');
      top.className = 'title-mode-top';

      const iconBox = document.createElement('span');
      iconBox.className = 'title-mode-icon';
      iconBox.innerHTML = spec.iconSvg;

      const radioMark = document.createElement('span');
      radioMark.className = 'title-mode-radio';
      radioMark.setAttribute('aria-hidden', 'true');

      top.append(iconBox, radioMark);

      const modeTitle = document.createElement('span');
      modeTitle.className = 'title-mode-title';
      modeTitle.textContent = spec.title;

      const modeDesc = document.createElement('p');
      modeDesc.className = 'title-mode-desc';
      modeDesc.textContent = spec.description;

      card.append(top, modeTitle, modeDesc);
      card.addEventListener('click', () => {
        this.deps.onUiClick();
        this.selectMode(spec.id);
      });

      this.modeButtons.set(spec.id, card);
      modesWrap.append(card);
    }

    modesWrap.addEventListener('keydown', (e: KeyboardEvent) => {
      const order: readonly StartMode[] = ['freeroam', 'missions', 'explorer'];
      const idx = order.indexOf(this.selectedMode);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = order[(idx + 1) % order.length];
        this.deps.onUiClick();
        this.selectMode(next);
        this.modeButtons.get(next)?.focus();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = order[(idx + order.length - 1) % order.length];
        this.deps.onUiClick();
        this.selectMode(prev);
        this.modeButtons.get(prev)?.focus();
      }
    });

    // Big gold PLAY button
    this.playBtn = document.createElement('button');
    this.playBtn.id = 'title-play-btn';
    this.playBtn.type = 'button';
    this.playBtn.textContent = 'PLAY';

    // Compact controls strip
    const controlsStrip = document.createElement('div');
    controlsStrip.className = 'title-controls';
    const stripItems = deps.phone ? MOBILE_STRIP : DESKTOP_STRIP;
    stripItems.forEach(([keyText, actionText], index) => {
      if (index > 0) {
        const sep = document.createElement('span');
        sep.className = 'title-ctrl-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
        controlsStrip.append(sep);
      }
      const item = document.createElement('span');
      item.className = 'title-ctrl-item';
      const kbd = document.createElement('kbd');
      kbd.textContent = keyText;
      const lbl = document.createElement('span');
      lbl.textContent = actionText;
      item.append(kbd, lbl);
      controlsStrip.append(item);
    });

    titleCard.append(titleHeader, nameField, modesWrap, this.playBtn, controlsStrip);
    this.titleOverlay.append(titleCard);

    // Name input & Play handlers
    this.nameInput.addEventListener('input', () => {
      this.clearNameError();
    });

    this.nameInput.addEventListener('blur', () => {
      this.validateName(false);
    });

    this.nameInput.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        this.handlePlay();
      }
    });

    this.playBtn.addEventListener('click', () => {
      this.handlePlay();
    });

    // --- 2. Build Starter Checklist ---
    this.checklistEl = document.createElement('aside');
    this.checklistEl.id = 'starter-checklist';
    this.checklistEl.setAttribute('data-ui', '');
    this.checklistEl.setAttribute('aria-label', 'Quick start checklist');
    this.checklistEl.classList.toggle('is-phone', deps.phone);
    this.checklistEl.classList.toggle('is-collapsed', this.checklistCollapsed);

    const clHead = document.createElement('div');
    clHead.className = 'checklist-head';

    const clHeadLeft = document.createElement('div');
    clHeadLeft.className = 'checklist-head-left';

    const clTitle = document.createElement('span');
    clTitle.className = 'checklist-title';
    clTitle.textContent = 'QUICK START';

    this.checklistCountEl = document.createElement('span');
    this.checklistCountEl.className = 'checklist-count';

    clHeadLeft.append(clTitle, this.checklistCountEl);

    const clActions = document.createElement('div');
    clActions.className = 'checklist-actions';

    this.checklistCollapseBtn = document.createElement('button');
    this.checklistCollapseBtn.type = 'button';
    this.checklistCollapseBtn.className = 'checklist-icon-btn';
    this.checklistCollapseBtn.setAttribute('aria-label', this.checklistCollapsed ? 'Expand checklist' : 'Collapse checklist');
    this.checklistCollapseBtn.textContent = this.checklistCollapsed ? '+' : '−';

    const clDismissBtn = document.createElement('button');
    clDismissBtn.type = 'button';
    clDismissBtn.className = 'checklist-icon-btn';
    clDismissBtn.setAttribute('aria-label', 'Dismiss quick start checklist');
    clDismissBtn.title = 'Dismiss';
    clDismissBtn.textContent = '×';

    clActions.append(this.checklistCollapseBtn, clDismissBtn);
    clHead.append(clHeadLeft, clActions);

    const clProgress = document.createElement('div');
    clProgress.className = 'checklist-progress';
    this.checklistFillEl = document.createElement('div');
    this.checklistFillEl.className = 'checklist-progress-fill';
    clProgress.append(this.checklistFillEl);

    const clList = document.createElement('ul');
    clList.className = 'checklist-list';

    this.taskRows = new Map();
    for (const task of STARTER_TASKS) {
      const li = document.createElement('li');
      li.className = 'checklist-item';
      li.dataset.taskId = task.id;
      if (this.completedTasks.has(task.id)) {
        li.classList.add('is-done');
      }

      const check = document.createElement('span');
      check.className = 'checklist-check';
      check.innerHTML = CHECK_SVG;

      const label = document.createElement('span');
      label.className = 'checklist-label';
      label.textContent = task.label;

      const reward = document.createElement('span');
      reward.className = 'checklist-reward';
      reward.textContent = `+$${task.credits}`;

      li.append(check, label, reward);
      this.taskRows.set(task.id, li);
      clList.append(li);
    }

    this.checklistBonusEl = document.createElement('div');
    this.checklistBonusEl.className = 'checklist-bonus';
    this.checklistBonusEl.textContent = `ALL DONE · +$${ALL_DONE_BONUS} BONUS`;
    this.checklistBonusEl.hidden = true;

    this.checklistEl.append(clHead, clProgress, clList, this.checklistBonusEl);

    const toggleCollapse = () => {
      this.deps.onUiClick();
      this.checklistCollapsed = !this.checklistCollapsed;
      this.checklistEl.classList.toggle('is-collapsed', this.checklistCollapsed);
      this.checklistCollapseBtn.textContent = this.checklistCollapsed ? '+' : '−';
      this.checklistCollapseBtn.setAttribute(
        'aria-label',
        this.checklistCollapsed ? 'Expand checklist' : 'Collapse checklist',
      );
    };

    clHead.addEventListener('click', (e: MouseEvent) => {
      if (e.target instanceof Node && (clDismissBtn.contains(e.target) || this.checklistCollapseBtn.contains(e.target))) {
        return;
      }
      toggleCollapse();
    });

    this.checklistCollapseBtn.addEventListener('click', () => {
      toggleCollapse();
    });

    clDismissBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.checklistDismissed = true;
      this.persistState();
      this.syncChecklistVisibility();
    });

    // --- 3. Build Quick Help & Missions Modal ---
    this.helpModal = document.createElement('div');
    this.helpModal.id = 'help-modal';
    this.helpModal.setAttribute('data-ui', '');
    this.helpModal.setAttribute('role', 'dialog');
    this.helpModal.setAttribute('aria-modal', 'true');
    this.helpModal.setAttribute('aria-labelledby', 'help-modal-title');
    this.helpModal.hidden = true;

    const helpDialog = document.createElement('div');
    helpDialog.className = 'help-dialog';

    const helpHead = document.createElement('header');
    helpHead.className = 'help-head';

    const helpTitle = document.createElement('h2');
    helpTitle.id = 'help-modal-title';
    helpTitle.textContent = 'Controls & Missions';

    const helpCloseX = document.createElement('button');
    helpCloseX.type = 'button';
    helpCloseX.className = 'help-close-icon';
    helpCloseX.setAttribute('aria-label', 'Close help modal');
    helpCloseX.innerHTML = CLOSE_SVG;

    helpHead.append(helpTitle, helpCloseX);

    const helpTabs = document.createElement('div');
    helpTabs.className = 'help-tabs';
    helpTabs.setAttribute('role', 'tablist');

    this.helpTabControlsBtn = document.createElement('button');
    this.helpTabControlsBtn.type = 'button';
    this.helpTabControlsBtn.className = 'help-tab';
    this.helpTabControlsBtn.setAttribute('role', 'tab');
    this.helpTabControlsBtn.setAttribute('aria-selected', 'true');
    this.helpTabControlsBtn.setAttribute('aria-controls', 'help-panel-controls');
    this.helpTabControlsBtn.textContent = 'Controls';

    this.helpTabMissionsBtn = document.createElement('button');
    this.helpTabMissionsBtn.type = 'button';
    this.helpTabMissionsBtn.className = 'help-tab';
    this.helpTabMissionsBtn.setAttribute('role', 'tab');
    this.helpTabMissionsBtn.setAttribute('aria-selected', 'false');
    this.helpTabMissionsBtn.setAttribute('aria-controls', 'help-panel-missions');
    this.helpTabMissionsBtn.textContent = 'Missions';

    helpTabs.append(this.helpTabControlsBtn, this.helpTabMissionsBtn);

    const helpBody = document.createElement('div');
    helpBody.className = 'help-body';

    // Controls panel
    this.helpPanelControls = document.createElement('div');
    this.helpPanelControls.id = 'help-panel-controls';
    this.helpPanelControls.setAttribute('role', 'tabpanel');

    const desktopSec = this.buildKeysSection('Desktop Controls', DESKTOP_HELP_KEYS);
    const mobileSec = this.buildKeysSection('Mobile Touch Controls', MOBILE_HELP_KEYS);
    const tipsSec = this.buildTipsSection();

    if (deps.phone) {
      this.helpPanelControls.append(mobileSec, tipsSec, desktopSec);
    } else {
      this.helpPanelControls.append(desktopSec, tipsSec, mobileSec);
    }

    // Missions panel
    this.helpPanelMissions = document.createElement('div');
    this.helpPanelMissions.id = 'help-panel-missions';
    this.helpPanelMissions.setAttribute('role', 'tabpanel');
    this.helpPanelMissions.hidden = true;

    this.helpMissionsList = document.createElement('div');
    this.helpMissionsList.className = 'help-missions-list';
    this.helpPanelMissions.append(this.helpMissionsList);

    helpBody.append(this.helpPanelControls, this.helpPanelMissions);

    // Modal footer
    const helpFoot = document.createElement('footer');
    helpFoot.className = 'help-foot';

    const backToTitleBtn = document.createElement('button');
    backToTitleBtn.type = 'button';
    backToTitleBtn.className = 'help-foot-btn is-secondary';
    backToTitleBtn.textContent = 'Back to Title Screen';

    const closeEscBtn = document.createElement('button');
    closeEscBtn.type = 'button';
    closeEscBtn.className = 'help-foot-btn';
    closeEscBtn.textContent = 'Close (Esc)';

    helpFoot.append(backToTitleBtn, closeEscBtn);

    helpDialog.append(helpHead, helpTabs, helpBody, helpFoot);
    this.helpModal.append(helpDialog);

    this.helpTabControlsBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.setHelpTab('controls');
    });

    this.helpTabMissionsBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.setHelpTab('missions');
    });

    helpCloseX.addEventListener('click', () => {
      this.deps.onUiClick();
      this.toggleHelp(false);
    });

    closeEscBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.toggleHelp(false);
    });

    backToTitleBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.openTitle();
    });

    this.helpModal.addEventListener('click', (e: MouseEvent) => {
      if (e.target === this.helpModal) {
        this.deps.onUiClick();
        this.toggleHelp(false);
      }
    });

    // Global keyboard bindings (Enter on title, H to toggle help, Esc to close help)
    this.onWindowKeyDown = (e: KeyboardEvent) => {
      if (this.disposed || this.hidden) return;

      if (this.helpOpen && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.toggleHelp(false);
        return;
      }

      if (this.titleOpen && e.key === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.handlePlay();
        return;
      }

      if (
        e.code === 'KeyH' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !this.titleOpen &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        this.deps.onUiClick();
        this.toggleHelp();
      }
    };

    window.addEventListener('keydown', this.onWindowKeyDown);

    document.body.append(this.checklistEl, this.helpModal, this.titleOverlay);

    this.syncChecklistProgress();
    this.syncChecklistVisibility();
    this.renderMissions();
  }

  get isOpen(): boolean {
    return this.titleOpen || this.helpOpen;
  }

  get started(): boolean {
    return this.hasStarted;
  }

  createHelpButton(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'onboarding-help-btn';
    if (this.helpButtons.length === 0) {
      btn.id = 'help-btn';
    }
    btn.setAttribute('data-ui', '');
    btn.dataset.label = 'Help';
    btn.title = 'Controls & Missions (H)';
    btn.setAttribute('aria-label', 'Controls and Missions');
    btn.setAttribute('aria-controls', 'help-modal');
    btn.setAttribute('aria-expanded', String(this.helpOpen));
    btn.hidden = this.hidden;
    btn.innerHTML = HELP_SVG;

    btn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.toggleHelp();
      btn.blur();
    });

    this.helpButtons.push(btn);
    return btn;
  }

  openTitle(): void {
    if (this.disposed || this.hidden) return;
    const prevOpen = this.isOpen;

    if (this.helpOpen) {
      this.helpOpen = false;
      this.helpModal.hidden = true;
      this.syncHelpButtons();
    }

    const latestName = this.deps.getInitialName();
    this.lastAppliedName = latestName;
    this.nameInput.value = latestName;
    this.clearNameError();

    this.titleOpen = true;
    this.titleOverlay.hidden = false;
    this.syncOpenState(prevOpen);
  }

  closeTitle(): void {
    if (this.disposed || !this.titleOpen) return;
    const prevOpen = this.isOpen;
    this.titleOpen = false;
    this.titleOverlay.hidden = true;
    this.syncOpenState(prevOpen);
  }

  toggleHelp(force?: boolean): void {
    if (this.disposed) return;
    const target = this.hidden ? false : (force ?? !this.helpOpen);
    if (target === this.helpOpen) return;

    const prevOpen = this.isOpen;

    if (target) {
      if (this.titleOpen) {
        this.titleOpen = false;
        this.titleOverlay.hidden = true;
      }
      this.renderMissions();
    }

    this.helpOpen = target;
    this.helpModal.hidden = !target;
    this.syncHelpButtons();
    this.syncOpenState(prevOpen);
  }

  setOnlineCount(n: number, connected: boolean): void {
    if (this.disposed) return;
    const count = Math.max(0, Math.floor(n));
    this.titleOnlineEl.classList.toggle('is-online', connected);
    if (connected) {
      this.titleOnlineText.textContent = count > 0 ? `${count} online` : 'Online';
    } else {
      this.titleOnlineText.textContent = 'Offline · Solo';
    }
  }

  completeTask(id: StarterTaskId): boolean {
    if (this.disposed) return false;
    const task = STARTER_TASK_BY_ID.get(id);
    if (!task) return false;
    if (this.completedTasks.has(id)) return false;

    this.completedTasks.add(id);

    const row = this.taskRows.get(id);
    if (row) {
      row.classList.add('is-done', 'is-pop');
      const popTimer = window.setTimeout(() => {
        row.classList.remove('is-pop');
      }, 400);
      this.timers.push(popTimer);
    }

    this.syncChecklistProgress();

    const allDone = this.completedTasks.size >= STARTER_TASKS.length;
    if (allDone && !this.allBonusAwarded) {
      this.allBonusAwarded = true;
      this.checklistDismissed = true;
      this.persistState();

      this.deps.onTaskReward(id, task.label, task.credits);
      this.deps.onCompleteAll(ALL_DONE_BONUS);
      this.triggerAllDoneCelebration();
    } else {
      this.persistState();
      this.deps.onTaskReward(id, task.label, task.credits);
    }

    return true;
  }

  setHidden(hidden: boolean): void {
    if (this.disposed || this.hidden === hidden) return;
    const prevOpen = this.isOpen;
    this.hidden = hidden;

    for (const btn of this.helpButtons) {
      btn.hidden = hidden;
    }

    if (hidden) {
      this.titleOpen = false;
      this.titleOverlay.hidden = true;
      this.helpOpen = false;
      this.helpModal.hidden = true;
      this.syncHelpButtons();
      this.checklistEl.hidden = true;
    } else {
      this.syncChecklistVisibility();
    }

    this.syncOpenState(prevOpen);
  }

  dispose(): void {
    if (this.disposed) return;
    const wasOpen = this.isOpen;
    this.disposed = true;
    this.titleOpen = false;
    this.helpOpen = false;

    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers.length = 0;

    window.removeEventListener('keydown', this.onWindowKeyDown);

    this.titleOverlay.remove();
    this.checklistEl.remove();
    this.helpModal.remove();
    for (const btn of this.helpButtons) {
      btn.remove();
    }
    this.helpButtons.length = 0;

    if (wasOpen) {
      this.deps.onOpenChange(false);
    }
  }

  private selectMode(mode: StartMode): void {
    this.selectedMode = mode;
    for (const [key, btn] of this.modeButtons) {
      btn.setAttribute('aria-checked', String(key === mode));
    }
  }

  private clearNameError(): void {
    this.nameErrorEl.textContent = '';
    this.nameErrorEl.hidden = true;
    this.nameInput.removeAttribute('aria-invalid');
  }

  private validateName(force: boolean): boolean {
    const raw = this.nameInput.value;
    if (!force && raw === this.lastAppliedName) {
      this.clearNameError();
      return true;
    }
    const res = this.deps.trySetName(raw);
    if (res.ok) {
      this.lastAppliedName = res.name;
      this.nameInput.value = res.name;
      this.clearNameError();
      return true;
    }
    this.nameErrorEl.textContent = res.reason || 'Please enter a valid player name.';
    this.nameErrorEl.hidden = false;
    this.nameInput.setAttribute('aria-invalid', 'true');
    return false;
  }

  private handlePlay(): void {
    if (this.disposed || !this.titleOpen) return;
    this.deps.onUiClick();

    const edited = this.nameInput.value !== this.lastAppliedName;
    if (edited && !this.validateName(true)) {
      this.nameInput.focus();
      return;
    }

    const prevOpen = this.isOpen;
    this.titleOpen = false;
    this.titleOverlay.hidden = true;
    this.hasStarted = true;

    this.syncOpenState(prevOpen);
    this.deps.onStart(this.selectedMode);
  }

  private syncOpenState(prevOpen: boolean): void {
    const nextOpen = this.isOpen;
    if (nextOpen && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.syncChecklistVisibility();
    if (nextOpen !== prevOpen) {
      this.deps.onOpenChange(nextOpen);
    }
  }

  private syncHelpButtons(): void {
    const expanded = String(this.helpOpen);
    for (const btn of this.helpButtons) {
      btn.setAttribute('aria-expanded', expanded);
    }
  }

  private syncChecklistProgress(): void {
    const done = this.completedTasks.size;
    const total = STARTER_TASKS.length;
    this.checklistCountEl.textContent = `${done}/${total}`;
    this.checklistFillEl.style.transform = `scaleX(${done / total})`;
  }

  private syncChecklistVisibility(): void {
    const shouldShow =
      !this.hidden &&
      !this.captureMode &&
      this.hasStarted &&
      !this.titleOpen &&
      (!this.checklistDismissed || this.celebrating);
    this.checklistEl.hidden = !shouldShow;
  }

  private triggerAllDoneCelebration(): void {
    this.celebrating = true;
    this.checklistEl.classList.remove('is-fading', 'is-collapsed');
    this.checklistEl.classList.add('is-all-done');
    this.checklistBonusEl.hidden = false;
    this.syncChecklistVisibility();

    const fadeTimer = window.setTimeout(() => {
      this.checklistEl.classList.add('is-fading');
      const hideTimer = window.setTimeout(() => {
        this.celebrating = false;
        this.checklistEl.classList.remove('is-fading');
        this.syncChecklistVisibility();
      }, FADE_MS);
      this.timers.push(hideTimer);
    }, CELEBRATION_MS);
    this.timers.push(fadeTimer);
  }

  private persistState(): void {
    saveStoredState({
      completed: Array.from(this.completedTasks),
      dismissed: this.checklistDismissed,
      allBonusAwarded: this.allBonusAwarded,
    });
  }

  private setHelpTab(tab: HelpTabId): void {
    if (this.activeHelpTab === tab) return;
    this.activeHelpTab = tab;
    const isControls = tab === 'controls';
    this.helpTabControlsBtn.setAttribute('aria-selected', String(isControls));
    this.helpTabMissionsBtn.setAttribute('aria-selected', String(!isControls));
    this.helpPanelControls.hidden = !isControls;
    this.helpPanelMissions.hidden = isControls;
    if (!isControls) {
      this.renderMissions();
    }
  }

  private renderMissions(): void {
    const missions = this.deps.getMissions?.() ?? [];
    this.helpMissionsList.replaceChildren();

    if (missions.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'help-missions-empty';
      empty.textContent = 'No missions available right now.';
      this.helpMissionsList.append(empty);
      return;
    }

    for (const mission of missions) {
      const row = document.createElement('div');
      row.className = 'help-mission-row';
      if (mission.completed) {
        row.classList.add('is-completed');
      }

      const info = document.createElement('div');
      info.className = 'help-mission-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'help-mission-title-row';

      const title = document.createElement('span');
      title.className = 'help-mission-title';
      title.textContent = mission.title;
      titleRow.append(title);

      if (mission.completed) {
        const badge = document.createElement('span');
        badge.className = 'help-mission-badge';
        badge.textContent = 'DONE';
        titleRow.append(badge);
      }

      const reward = document.createElement('span');
      reward.className = 'help-mission-reward';
      reward.textContent = `$${mission.reward}`;

      info.append(titleRow, reward);

      const launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.className = 'help-mission-launch';
      launchBtn.textContent = 'Launch';
      launchBtn.addEventListener('click', () => {
        this.deps.onUiClick();
        this.toggleHelp(false);
        this.deps.onSelectMission?.(mission.id);
      });

      row.append(info, launchBtn);
      this.helpMissionsList.append(row);
    }
  }

  private buildKeysSection(heading: string, rows: readonly [string, string][]): HTMLElement {
    const sec = document.createElement('section');
    sec.className = 'help-section';

    const title = document.createElement('h3');
    title.className = 'help-section-title';
    title.textContent = heading;

    const grid = document.createElement('div');
    grid.className = 'help-keys-grid';

    for (const [keyText, actionText] of rows) {
      const row = document.createElement('div');
      row.className = 'help-key-row';

      const action = document.createElement('span');
      action.className = 'help-key-action';
      action.textContent = actionText;

      const kbd = document.createElement('kbd');
      kbd.textContent = keyText;

      row.append(action, kbd);
      grid.append(row);
    }

    sec.append(title, grid);
    return sec;
  }

  private buildTipsSection(): HTMLElement {
    const sec = document.createElement('section');
    sec.className = 'help-section';

    const title = document.createElement('h3');
    title.className = 'help-section-title';
    title.textContent = 'Sandbox Tips';

    const grid = document.createElement('div');
    grid.className = 'help-tips-grid';

    for (const [tipTitle, tipBody] of SANDBOX_TIPS) {
      const card = document.createElement('div');
      card.className = 'help-tip';

      const strong = document.createElement('strong');
      strong.textContent = tipTitle;

      const span = document.createElement('span');
      span.textContent = tipBody;

      card.append(strong, span);
      grid.append(card);
    }

    sec.append(title, grid);
    return sec;
  }
}
