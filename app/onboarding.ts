import './onboarding.css';
import type { StorySummary } from './stories.ts';

export type StarterTaskId = 'move' | 'talk' | 'morph' | 'transit' | 'stunt';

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
  onStart: () => void;
  onOpenChange: (open: boolean) => void;
  onTaskReward: (id: StarterTaskId, label: string, credits: number) => void;
  onCompleteAll: (bonusCredits: number) => void;
  onUiClick: () => void;
  onSelectMission?: (missionId: string) => void;
  getMissions?: () => readonly MissionSummary[];
  onSelectStory?: (storyId: string, teleport: boolean) => void;
  getStories?: () => readonly StorySummary[];
}

interface StarterTaskSpec {
  readonly id: StarterTaskId;
  readonly label: string;
  readonly credits: number;
}

interface StoredOnboardingState {
  completed: StarterTaskId[];
  dismissed: boolean;
  allBonusAwarded: boolean;
}

type HelpTabId = 'controls' | 'stories' | 'missions';

const STORAGE_KEY = 'nus-gta-onboarding-v1';
const ALL_DONE_BONUS = 150;
const CELEBRATION_MS = 3200;
const FADE_MS = 300;
const NAME_MAX_LEN = 18;

const STARTER_TASKS: readonly StarterTaskSpec[] = [
  { id: 'move', label: 'Walk or sprint around', credits: 25 },
  { id: 'talk', label: 'Chat with a campus local (E)', credits: 40 },
  { id: 'morph', label: 'Morph to Cat or Chicken (X)', credits: 40 },
  { id: 'transit', label: 'Board or drive a campus bus', credits: 75 },
  { id: 'stunt', label: 'Pet Puffin or swim in a pool', credits: 50 },
];

const STARTER_TASK_BY_ID: ReadonlyMap<StarterTaskId, StarterTaskSpec> = new Map(
  STARTER_TASKS.map((t) => [t.id, t]),
);

const DESKTOP_STRIP: readonly [string, string][] = [
  ['WASD', 'Move & Sprint (Shift)'],
  ['Click', 'Look around'],
  ['Space', 'Jump / Glide / Exit Pool'],
  ['E', 'Talk to NPCs / Pet / Interact'],
  ['X', 'Morph (Student / Cat / Chicken)'],
  ['B / F', 'Ride Bike / Drive Bus'],
  ['M', 'Campus Map & Teleport'],
  ['J / H', 'Stories & Controls'],
];

const MOBILE_STRIP: readonly [string, string][] = [
  ['Left Stick', 'Move & steer'],
  ['Swipe', 'Look around'],
  ['Action', 'Talk / Pet / Interact'],
  ['Jump', 'Jump / Glide / Exit pool'],
  ['Morph', 'Student / Cat / Chicken'],
  ['Map', 'Teleport anywhere'],
];

const DESKTOP_HELP_KEYS: readonly [string, string][] = [
  ['WASD', 'Move'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump / Chicken Glide / Exit Pool'],
  ['Click', 'Look around'],
  ['E', 'Talk to NPCs / Pet Cats / Interact'],
  ['1 / 2 / 3', 'Pick Dialogue Reply'],
  ['X', 'Morph (Student / Cat / Chicken)'],
  ['B', 'Ride Bicycle'],
  ['F', 'Board / Drive Bus'],
  ['V', 'First / Third Person'],
  ['M', 'Campus Map & Teleport'],
  ['P', 'Campus Passport'],
  ['J', 'Campus Storylines'],
  ['O', 'Drop Boombox Dance Party'],
  ['K', 'Snap Campus Polaroid'],
  ['T', 'Multiplayer Chat'],
  ['H', 'Controls, Stories & Missions'],
  ['N', 'Mute / Unmute Audio'],
];

const MOBILE_HELP_KEYS: readonly [string, string][] = [
  ['Left Stick', 'Move, sprint & steer fixed POV'],
  ['Swipe Screen', 'Free-look anytime'],
  ['Action Button', 'Talk to NPCs, pet cats & interact'],
  ['Jump Button', 'Jump / Hold to glide / Exit pool'],
  ['Morph Pill', 'Swap Student, Cat & Chicken'],
  ['Map Button', 'Open map & teleport anywhere'],
];

const SANDBOX_TIPS: readonly [string, string][] = [
  ['USC Level 3 Climbing', 'Head to USC Level 3 (near the gym, across the bridge from YIH) and press E at the NUSCC spray wall to boulder or set Topout problems.'],
  ['Fetch with Puffin', 'Pick up the coral frisbee beside Puffin at UTown Plaza (E) and press G to toss it—Puffin will sprint out and fetch it back!'],
  ['Boombox Dance Party', 'Press O anywhere to drop a retro boombox with 3 synth tracks and make every nearby student break into dance.'],
  ['Campus Polaroids', 'Press K anytime to snap and download a framed Polaroid photo of your campus adventure.'],
  ['Swimming & Diving Boards', 'Dive into USC Olympic Pool or UTown SRC Infinity Pool for cannonballs and laps.'],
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
  return v === 'move' || v === 'talk' || v === 'morph' || v === 'transit' || v === 'stunt';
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
  private readonly helpTabStoriesBtn: HTMLButtonElement;
  private readonly helpTabMissionsBtn: HTMLButtonElement;
  private readonly helpPanelControls: HTMLDivElement;
  private readonly helpPanelStories: HTMLDivElement;
  private readonly helpStoriesList: HTMLDivElement;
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
    heading.innerHTML = 'NUS <span class="title-accent">SIMULATOR</span>';

    titleBrand.append(heading);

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

    // Clear controls / instructions grid
    const controlsWrap = document.createElement('div');
    controlsWrap.className = 'title-controls-wrap';

    const controlsLabel = document.createElement('p');
    controlsLabel.className = 'title-controls-heading';
    controlsLabel.textContent = deps.phone ? 'How to play' : 'Controls';

    const controlsStrip = document.createElement('div');
    controlsStrip.className = 'title-controls';
    const stripItems = deps.phone ? MOBILE_STRIP : DESKTOP_STRIP;
    stripItems.forEach(([keyText, actionText]) => {
      const item = document.createElement('div');
      item.className = 'title-ctrl-item';
      const lbl = document.createElement('span');
      lbl.textContent = actionText;
      const kbd = document.createElement('kbd');
      kbd.textContent = keyText;
      item.append(lbl, kbd);
      controlsStrip.append(item);
    });
    controlsWrap.append(controlsLabel, controlsStrip);

    // Primary Start Playing CTA
    this.playBtn = document.createElement('button');
    this.playBtn.id = 'title-play-btn';
    this.playBtn.type = 'button';
    this.playBtn.textContent = 'Start Playing';

    titleCard.append(titleHeader, nameField, controlsWrap, this.playBtn);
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
    const bonusText = document.createElement('span');
    bonusText.textContent = 'ALL DONE';
    const bonusAmt = document.createElement('span');
    bonusAmt.textContent = `+$${ALL_DONE_BONUS} BONUS`;
    this.checklistBonusEl.append(bonusText, bonusAmt);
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
    helpTitle.textContent = 'Campus Guide';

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

    this.helpTabStoriesBtn = document.createElement('button');
    this.helpTabStoriesBtn.type = 'button';
    this.helpTabStoriesBtn.className = 'help-tab';
    this.helpTabStoriesBtn.setAttribute('role', 'tab');
    this.helpTabStoriesBtn.setAttribute('aria-selected', 'false');
    this.helpTabStoriesBtn.setAttribute('aria-controls', 'help-panel-stories');
    this.helpTabStoriesBtn.textContent = 'Stories';

    this.helpTabMissionsBtn = document.createElement('button');
    this.helpTabMissionsBtn.type = 'button';
    this.helpTabMissionsBtn.className = 'help-tab';
    this.helpTabMissionsBtn.setAttribute('role', 'tab');
    this.helpTabMissionsBtn.setAttribute('aria-selected', 'false');
    this.helpTabMissionsBtn.setAttribute('aria-controls', 'help-panel-missions');
    this.helpTabMissionsBtn.textContent = 'Missions';

    helpTabs.append(this.helpTabControlsBtn, this.helpTabStoriesBtn, this.helpTabMissionsBtn);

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

    // Stories panel
    this.helpPanelStories = document.createElement('div');
    this.helpPanelStories.id = 'help-panel-stories';
    this.helpPanelStories.setAttribute('role', 'tabpanel');
    this.helpPanelStories.hidden = true;

    this.helpStoriesList = document.createElement('div');
    this.helpStoriesList.className = 'help-missions-list';
    this.helpPanelStories.append(this.helpStoriesList);

    // Missions panel
    this.helpPanelMissions = document.createElement('div');
    this.helpPanelMissions.id = 'help-panel-missions';
    this.helpPanelMissions.setAttribute('role', 'tabpanel');
    this.helpPanelMissions.hidden = true;

    this.helpMissionsList = document.createElement('div');
    this.helpMissionsList.className = 'help-missions-list';
    this.helpPanelMissions.append(this.helpMissionsList);

    helpBody.append(this.helpPanelControls, this.helpPanelStories, this.helpPanelMissions);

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

    this.helpTabStoriesBtn.addEventListener('click', () => {
      this.deps.onUiClick();
      this.setHelpTab('stories');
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
        (e.code === 'KeyH' || e.code === 'KeyJ') &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !this.titleOpen &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        this.deps.onUiClick();
        if (e.code === 'KeyJ') {
          if (this.helpOpen && this.activeHelpTab === 'stories') {
            this.toggleHelp(false);
          } else {
            this.setHelpTab('stories');
            this.toggleHelp(true);
          }
        } else {
          this.toggleHelp();
        }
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
      this.renderStories();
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
      this.titleOnlineText.textContent = 'Solo';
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
    this.deps.onStart();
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
    const isStories = tab === 'stories';
    const isMissions = tab === 'missions';
    this.helpTabControlsBtn.setAttribute('aria-selected', String(isControls));
    this.helpTabStoriesBtn.setAttribute('aria-selected', String(isStories));
    this.helpTabMissionsBtn.setAttribute('aria-selected', String(isMissions));
    this.helpPanelControls.hidden = !isControls;
    this.helpPanelStories.hidden = !isStories;
    this.helpPanelMissions.hidden = !isMissions;
    if (isStories) {
      this.renderStories();
    } else if (isMissions) {
      this.renderMissions();
    }
  }

  private renderStories(): void {
    const stories = this.deps.getStories?.() ?? [];
    this.helpStoriesList.replaceChildren();

    if (stories.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'help-missions-empty';
      empty.textContent = 'No storylines available right now.';
      this.helpStoriesList.append(empty);
      return;
    }

    for (const story of stories) {
      const row = document.createElement('div');
      row.className = 'help-mission-row help-story-row';
      if (story.completed) row.classList.add('is-completed');
      if (story.active) row.classList.add('is-active');

      const info = document.createElement('div');
      info.className = 'help-mission-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'help-mission-title-row';

      const title = document.createElement('span');
      title.className = 'help-mission-title';
      title.textContent = story.title;
      titleRow.append(title);

      const prog = document.createElement('span');
      prog.className = story.completed ? 'help-mission-badge' : 'help-story-progress';
      prog.textContent = story.completed ? 'DONE' : `CH ${story.step + 1}/${story.total}`;
      titleRow.append(prog);

      const summary = document.createElement('p');
      summary.className = 'help-story-desc';
      summary.textContent = story.completed ? story.summary : story.objective;

      const reward = document.createElement('span');
      reward.className = 'help-mission-reward';
      reward.textContent = `$${story.reward}`;

      info.append(titleRow, summary, reward);

      const actions = document.createElement('div');
      actions.className = 'help-story-actions';

      const trackBtn = document.createElement('button');
      trackBtn.type = 'button';
      trackBtn.className = 'help-mission-launch';
      trackBtn.textContent = story.completed ? 'Replay' : story.active ? 'Tracking' : 'Track';
      trackBtn.addEventListener('click', () => {
        this.deps.onUiClick();
        this.toggleHelp(false);
        this.deps.onSelectStory?.(story.id, false);
      });

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'help-story-go';
      goBtn.textContent = 'Go';
      goBtn.title = 'Track and jump to the next area';
      goBtn.addEventListener('click', () => {
        this.deps.onUiClick();
        this.toggleHelp(false);
        this.deps.onSelectStory?.(story.id, true);
      });

      actions.append(trackBtn, goBtn);
      row.append(info, actions);
      this.helpStoriesList.append(row);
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
