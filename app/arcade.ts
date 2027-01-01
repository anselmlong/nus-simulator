import './arcade.css';

export type ArcadeEventKind =
  | 'pickup'
  | 'ramp'
  | 'boost'
  | 'rocket_jump'
  | 'stunt'
  | 'glide'
  | 'smg_hit'
  | 'rpg_hit'
  | 'security_blast'
  | 'bus_hijack'
  | 'bus_stop'
  | 'pet_cat'
  | 'mission_pass'
  | 'wanted_survive';

export interface ArcadeDeps {
  phone: boolean;
  onGrantCredits: (amount: number, reason: string) => void;
  onComboSfx: (mult: number) => void;
  onRankUpSfx: () => void;
  onChallengeSfx: () => void;
}

export interface ChallengeSnapshot {
  id: string;
  label: string;
  progress: number;
  target: number;
  reward: number;
}

interface RankTier {
  readonly minScore: number;
  readonly title: string;
}

interface ChallengeSpec {
  readonly id: string;
  readonly label: string;
  readonly kinds: readonly ArcadeEventKind[];
  readonly target: number;
  readonly reward: number;
}

interface SavedArcadeState {
  score: number;
  challengeIndex: number;
  challengeProgress: number;
  completedChallenges: number;
}

const STORAGE_KEY = 'nus-gta-arcade-v1';
const COMBO_WINDOW_SEC = 5.5;
const COMBO_MULTIPLIERS: readonly number[] = [1, 2, 3, 4, 5, 6, 8];
const RANK_UP_BONUS = 100;
const CHALLENGE_BONUS_SCORE = 300;
const BANNER_DURATION_SEC = 3.2;
const BANNER_FADE_SEC = 0.4;
const BANK_FLASH_CASH_SEC = 1.45;
const BANK_FLASH_PLAIN_SEC = 0.95;
const BANK_FLASH_FADE_SEC = 0.3;
const CHALLENGE_FLASH_SEC = 2.1;
const RANK_PULSE_SEC = 1.4;

const RANKS: readonly RankTier[] = [
  { minScore: 0, title: 'Freshman' },
  { minScore: 500, title: 'Hall Rat' },
  { minScore: 1500, title: 'Shuttle Menace' },
  { minScore: 3500, title: 'UTown Legend' },
  { minScore: 7500, title: 'Kent Ridge Boss' },
  { minScore: 15000, title: 'Campus Overlord' },
];

const CHALLENGES: readonly ChallengeSpec[] = [
  {
    id: 'collect-stars',
    label: 'Collect 3 Gold Stars',
    kinds: ['pickup'],
    target: 3,
    reward: 75,
  },
  {
    id: 'jump-ramps',
    label: 'Hit 2 Arcade Jump Ramps',
    kinds: ['ramp'],
    target: 2,
    reward: 75,
  },
  {
    id: 'rocket-jumps',
    label: 'Pull 2 Rocket Jumps',
    kinds: ['rocket_jump'],
    target: 2,
    reward: 90,
  },
  {
    id: 'boost-pads',
    label: 'Hit 3 Speed Boost Pads',
    kinds: ['boost'],
    target: 3,
    reward: 75,
  },
  {
    id: 'pet-animals',
    label: 'Pet 2 Campus Cats or Puffin',
    kinds: ['pet_cat'],
    target: 2,
    reward: 80,
  },
  {
    id: 'security-blasts',
    label: 'Blast 3 Campus Security Units',
    kinds: ['security_blast'],
    target: 3,
    reward: 110,
  },
  {
    id: 'campus-mission',
    label: 'Complete 1 Campus Mission',
    kinds: ['mission_pass'],
    target: 1,
    reward: 120,
  },
  {
    id: 'stunt-glides',
    label: 'Land 2 Stunts or Chicken Glides',
    kinds: ['stunt', 'glide'],
    target: 2,
    reward: 85,
  },
  {
    id: 'bus-chaos',
    label: 'Serve 2 Bus Stops or Hijack a Bus',
    kinds: ['bus_stop', 'bus_hijack'],
    target: 2,
    reward: 100,
  },
  {
    id: 'weapon-tags',
    label: 'Tag 6 Targets with SMG or RPG',
    kinds: ['smg_hit', 'rpg_hit'],
    target: 6,
    reward: 95,
  },
];

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function rankIndexForScore(score: number): number {
  let idx = 0;
  for (let i = 1; i < RANKS.length; i++) {
    if (score >= RANKS[i].minScore) idx = i;
  }
  return idx;
}

function formatPoints(points: number): string {
  return Math.max(0, Math.round(points)).toLocaleString('en-US');
}

function comboTier(mult: number): string {
  if (mult >= 6) return '4';
  if (mult >= 4) return '3';
  if (mult >= 2) return '2';
  return '1';
}

function readStoredState(): SavedArcadeState {
  const fallback: SavedArcadeState = {
    score: 0,
    challengeIndex: 0,
    challengeProgress: 0,
    completedChallenges: 0,
  };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const rec = parsed as Record<string, unknown>;
    const score =
      typeof rec.score === 'number' && Number.isFinite(rec.score) && rec.score >= 0
        ? Math.floor(rec.score)
        : 0;
    const rawIdx =
      typeof rec.challengeIndex === 'number' && Number.isFinite(rec.challengeIndex)
        ? Math.floor(rec.challengeIndex)
        : 0;
    const challengeIndex = ((rawIdx % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length;
    const target = CHALLENGES[challengeIndex].target;
    const rawProg =
      typeof rec.challengeProgress === 'number' && Number.isFinite(rec.challengeProgress)
        ? Math.floor(rec.challengeProgress)
        : 0;
    const challengeProgress = clamp(rawProg, 0, Math.max(0, target - 1));
    const completedChallenges =
      typeof rec.completedChallenges === 'number' &&
      Number.isFinite(rec.completedChallenges) &&
      rec.completedChallenges >= 0
        ? Math.floor(rec.completedChallenges)
        : 0;
    return { score, challengeIndex, challengeProgress, completedChallenges };
  } catch {
    return fallback;
  }
}

function writeStoredState(state: SavedArcadeState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in sandboxed iframes or private browsing.
  }
}

/** Arcade score, combo multiplier, street ranks, and rotating campus challenges. */
export class ArcadeLoop {
  private readonly deps: ArcadeDeps;

  private _score: number;
  private rankIdx: number;
  private challengeIndex: number;
  private challengeProgress: number;
  private completedChallenges: number;

  private comboCount = 0;
  private comboMult = 0;
  private pendingPoints = 0;
  private comboTimer = 0;

  private bankFlashTimer = 0;
  private challengeFlashTimer = 0;
  private bannerTimer = 0;
  private rankPulseTimer = 0;

  private hidden = false;
  private disposed = false;

  private readonly rankEl: HTMLDivElement;
  private readonly rankTitleEl: HTMLSpanElement;
  private readonly rankScoreEl: HTMLSpanElement;
  private readonly xpFillEl: HTMLDivElement;

  private readonly challengeEl: HTMLDivElement;
  private readonly chTagEl: HTMLSpanElement;
  private readonly chCountEl: HTMLSpanElement;
  private readonly chRewardEl: HTMLSpanElement;
  private readonly chLabelEl: HTMLDivElement;
  private readonly chFillEl: HTMLDivElement;

  private readonly comboEl: HTMLDivElement;
  private readonly comboMultEl: HTMLSpanElement;
  private readonly comboPtsEl: HTMLSpanElement;
  private readonly comboTrickEl: HTMLDivElement;
  private readonly comboFillEl: HTMLDivElement;

  private readonly bannerEl: HTMLDivElement;
  private readonly bannerTitleEl: HTMLParagraphElement;
  private readonly bannerDetailEl: HTMLParagraphElement;

  constructor(deps: ArcadeDeps) {
    this.deps = deps;

    const saved = readStoredState();
    this._score = saved.score;
    this.rankIdx = rankIndexForScore(this._score);
    this.challengeIndex = saved.challengeIndex;
    this.challengeProgress = saved.challengeProgress;
    this.completedChallenges = saved.completedChallenges;

    // 1. Rank & Score Pill (#arcade-rank)
    this.rankEl = document.createElement('div');
    this.rankEl.id = 'arcade-rank';
    this.rankEl.dataset.ui = '';
    if (deps.phone) this.rankEl.classList.add('is-phone');

    const rankRow = document.createElement('div');
    rankRow.className = 'arcade-rank-row';
    this.rankTitleEl = document.createElement('span');
    this.rankTitleEl.className = 'arcade-rank-title';
    this.rankScoreEl = document.createElement('span');
    this.rankScoreEl.className = 'arcade-rank-score';
    rankRow.append(this.rankTitleEl, this.rankScoreEl);

    const xpTrack = document.createElement('div');
    xpTrack.className = 'arcade-xp-track';
    this.xpFillEl = document.createElement('div');
    this.xpFillEl.className = 'arcade-xp-fill';
    xpTrack.append(this.xpFillEl);

    this.rankEl.append(rankRow, xpTrack);

    // 2. Rotating Challenge Pill (#arcade-challenge)
    this.challengeEl = document.createElement('div');
    this.challengeEl.id = 'arcade-challenge';
    this.challengeEl.dataset.ui = '';
    if (deps.phone) this.challengeEl.classList.add('is-phone');

    const chHead = document.createElement('div');
    chHead.className = 'arcade-ch-head';
    this.chTagEl = document.createElement('span');
    this.chTagEl.className = 'arcade-ch-tag';
    const chMeta = document.createElement('span');
    chMeta.className = 'arcade-ch-meta';
    this.chCountEl = document.createElement('span');
    this.chCountEl.className = 'arcade-ch-count';
    this.chRewardEl = document.createElement('span');
    this.chRewardEl.className = 'arcade-ch-reward';
    chMeta.append(this.chCountEl, this.chRewardEl);
    chHead.append(this.chTagEl, chMeta);

    this.chLabelEl = document.createElement('div');
    this.chLabelEl.className = 'arcade-ch-label';

    const chTrack = document.createElement('div');
    chTrack.className = 'arcade-ch-track';
    this.chFillEl = document.createElement('div');
    this.chFillEl.className = 'arcade-ch-fill';
    chTrack.append(this.chFillEl);

    this.challengeEl.append(chHead, this.chLabelEl, chTrack);

    // 3. Live Combo Pill (#arcade-combo)
    this.comboEl = document.createElement('div');
    this.comboEl.id = 'arcade-combo';
    this.comboEl.dataset.ui = '';
    this.comboEl.hidden = true;
    if (deps.phone) this.comboEl.classList.add('is-phone');

    const comboHead = document.createElement('div');
    comboHead.className = 'arcade-combo-head';
    this.comboMultEl = document.createElement('span');
    this.comboMultEl.className = 'arcade-combo-mult';
    this.comboPtsEl = document.createElement('span');
    this.comboPtsEl.className = 'arcade-combo-pts';
    comboHead.append(this.comboMultEl, this.comboPtsEl);

    this.comboTrickEl = document.createElement('div');
    this.comboTrickEl.className = 'arcade-combo-trick';

    const comboTrack = document.createElement('div');
    comboTrack.className = 'arcade-combo-track';
    this.comboFillEl = document.createElement('div');
    this.comboFillEl.className = 'arcade-combo-fill';
    comboTrack.append(this.comboFillEl);

    this.comboEl.append(comboHead, this.comboTrickEl, comboTrack);

    // 4. Rank Up Gold Banner (#arcade-banner)
    this.bannerEl = document.createElement('div');
    this.bannerEl.id = 'arcade-banner';
    this.bannerEl.dataset.ui = '';
    this.bannerEl.hidden = true;
    if (deps.phone) this.bannerEl.classList.add('is-phone');

    this.bannerTitleEl = document.createElement('p');
    this.bannerTitleEl.className = 'arcade-banner-title';
    this.bannerTitleEl.textContent = 'RANK UP!';
    this.bannerDetailEl = document.createElement('p');
    this.bannerDetailEl.className = 'arcade-banner-detail';
    this.bannerEl.append(this.bannerTitleEl, this.bannerDetailEl);

    document.body.append(this.rankEl, this.challengeEl, this.comboEl, this.bannerEl);

    this.renderRank();
    this.renderChallenge();
  }

  get score(): number {
    return this._score;
  }

  get rank(): string {
    return RANKS[this.rankIdx].title;
  }

  get combo(): number {
    return this.comboMult;
  }

  get activeChallenge(): ChallengeSnapshot {
    const spec = CHALLENGES[this.challengeIndex];
    return {
      id: spec.id,
      label: spec.label,
      progress: this.challengeProgress,
      target: spec.target,
      reward: spec.reward,
    };
  }

  record(kind: ArcadeEventKind, label: string, basePoints: number, count = 1): void {
    if (this.disposed) return;

    const pts = Number.isFinite(basePoints) ? Math.max(0, Math.round(basePoints)) : 0;
    const step = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;

    // 1. Update live combo chain
    const prevMult = this.comboMult;
    this.comboCount += 1;
    const multIdx = Math.min(this.comboCount - 1, COMBO_MULTIPLIERS.length - 1);
    this.comboMult = COMBO_MULTIPLIERS[multIdx];
    this.pendingPoints += pts;
    this.comboTimer = COMBO_WINDOW_SEC;
    this.bankFlashTimer = 0;

    const cleanLabel = label.trim() || 'STUNT';
    const liveTotal = Math.round(this.pendingPoints * this.comboMult);

    this.comboEl.classList.remove('is-banked', 'is-fading');
    this.comboEl.dataset.tier = comboTier(this.comboMult);
    this.comboMultEl.textContent = `\u00d7${this.comboMult} COMBO`;
    this.comboPtsEl.textContent = `+${formatPoints(liveTotal)}`;
    this.comboTrickEl.textContent = pts > 0 ? `${cleanLabel} +${formatPoints(pts)}` : cleanLabel;
    this.comboFillEl.style.transform = 'scaleX(1)';
    this.comboEl.hidden = this.hidden;

    // Subtle pop on every combo tick
    this.comboEl.classList.remove('is-pop');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('is-pop');

    if (this.comboMult > prevMult && this.comboMult >= 2) {
      this.deps.onComboSfx(this.comboMult);
    }

    // 2. Advance active challenge if kind matches
    this.advanceChallenge(kind, step);
  }

  update(dt: number): void {
    if (this.disposed) return;
    const step = clamp(dt, 0, 0.25);
    if (step <= 0) return;

    // 1. Live combo decay timer
    if (this.comboMult > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - step);
      const ratio = clamp(this.comboTimer / COMBO_WINDOW_SEC, 0, 1);
      this.comboFillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (this.comboTimer <= 0) {
        this.bankCombo();
      }
    } else if (this.bankFlashTimer > 0) {
      this.bankFlashTimer = Math.max(0, this.bankFlashTimer - step);
      if (this.bankFlashTimer <= BANK_FLASH_FADE_SEC) {
        this.comboEl.classList.add('is-fading');
      }
      if (this.bankFlashTimer <= 0) {
        this.comboEl.hidden = true;
        this.comboEl.classList.remove('is-banked', 'is-fading');
      }
    }

    // 2. Challenge completion flash timer
    if (this.challengeFlashTimer > 0) {
      this.challengeFlashTimer = Math.max(0, this.challengeFlashTimer - step);
      if (this.challengeFlashTimer <= 0) {
        this.challengeEl.classList.remove('is-complete');
        this.renderChallenge();
      }
    }

    // 3. Rank Up banner timer
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - step);
      if (this.bannerTimer <= BANNER_FADE_SEC) {
        this.bannerEl.classList.remove('is-visible');
        this.bannerEl.classList.add('is-fading');
      }
      if (this.bannerTimer <= 0) {
        this.bannerEl.hidden = true;
        this.bannerEl.classList.remove('is-visible', 'is-fading');
      }
    }

    // 4. Rank pill glow pulse
    if (this.rankPulseTimer > 0) {
      this.rankPulseTimer = Math.max(0, this.rankPulseTimer - step);
      if (this.rankPulseTimer <= 0) {
        this.rankEl.classList.remove('is-rankup');
      }
    }
  }

  setHidden(hidden: boolean): void {
    if (this.disposed) return;
    this.hidden = hidden;
    this.rankEl.hidden = hidden;
    this.challengeEl.hidden = hidden;
    this.comboEl.hidden = hidden || (this.comboMult === 0 && this.bankFlashTimer <= 0);
    this.bannerEl.hidden = hidden || this.bannerTimer <= 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.rankEl.remove();
    this.challengeEl.remove();
    this.comboEl.remove();
    this.bannerEl.remove();
  }

  private bankCombo(): void {
    const banked = Math.round(this.pendingPoints * this.comboMult);
    const finishedMult = this.comboMult;

    this.comboCount = 0;
    this.comboMult = 0;
    this.pendingPoints = 0;
    this.comboTimer = 0;

    let cash = 0;
    if (finishedMult >= 2 && banked > 0) {
      cash = Math.min(180, Math.max(15, Math.floor(banked / 25)));
      this.deps.onGrantCredits(cash, 'Combo bonus');
    }

    if (banked > 0) {
      this.addScore(banked);
    }

    this.comboEl.classList.remove('is-pop', 'is-fading');
    this.comboEl.classList.add('is-banked');
    this.comboMultEl.textContent = `BANKED +${formatPoints(banked)}`;
    this.comboPtsEl.textContent = cash > 0 ? `(+$${cash})` : '';
    this.comboTrickEl.textContent =
      cash > 0 ? `\u00d7${finishedMult} COMBO BONUS` : 'POINTS BANKED';
    this.bankFlashTimer = cash > 0 ? BANK_FLASH_CASH_SEC : BANK_FLASH_PLAIN_SEC;
    this.comboEl.hidden = this.hidden;
  }

  private advanceChallenge(kind: ArcadeEventKind, step: number): void {
    const spec = CHALLENGES[this.challengeIndex];
    if (!spec.kinds.includes(kind)) return;

    this.challengeProgress = Math.min(spec.target, this.challengeProgress + step);

    if (this.challengeProgress >= spec.target) {
      const reward = spec.reward;
      const completedLabel = spec.label;

      this.completedChallenges += 1;
      this.challengeIndex = (this.challengeIndex + 1) % CHALLENGES.length;
      this.challengeProgress = 0;
      this.persist();

      // Flash green completion state before rotating to the new challenge
      this.challengeFlashTimer = CHALLENGE_FLASH_SEC;
      this.challengeEl.classList.add('is-complete');
      this.chTagEl.textContent = 'CHALLENGE COMPLETE';
      this.chCountEl.textContent = '';
      this.chRewardEl.textContent = `+$${reward}`;
      this.chLabelEl.textContent = `CHALLENGE COMPLETE \u00b7 +$${reward}`;
      this.chFillEl.style.transform = 'scaleX(1)';

      this.deps.onChallengeSfx();
      this.deps.onGrantCredits(reward, `Challenge: ${completedLabel}`);
      this.addScore(CHALLENGE_BONUS_SCORE);
      return;
    }

    this.persist();
    if (this.challengeFlashTimer <= 0) {
      this.renderChallenge();
    }
  }

  private addScore(points: number): void {
    if (points <= 0) return;
    const prevRank = this.rankIdx;
    this._score += Math.round(points);
    const nextRank = rankIndexForScore(this._score);
    this.rankIdx = nextRank;
    this.persist();
    this.renderRank();

    if (nextRank > prevRank) {
      this.triggerRankUp(RANKS[nextRank].title);
    }
  }

  private triggerRankUp(rankTitle: string): void {
    this.rankPulseTimer = RANK_PULSE_SEC;
    this.rankEl.classList.add('is-rankup');

    this.bannerTitleEl.textContent = 'RANK UP!';
    this.bannerDetailEl.textContent = '';
    const rankSpan = document.createElement('span');
    rankSpan.textContent = `${rankTitle} \u00b7 `;
    const cashSpan = document.createElement('span');
    cashSpan.className = 'arcade-banner-cash';
    cashSpan.textContent = `+$${RANK_UP_BONUS}`;
    this.bannerDetailEl.append(rankSpan, cashSpan);

    this.bannerTimer = BANNER_DURATION_SEC;
    this.bannerEl.hidden = this.hidden;
    this.bannerEl.classList.remove('is-fading', 'is-visible');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('is-visible');

    this.deps.onRankUpSfx();
    this.deps.onGrantCredits(RANK_UP_BONUS, 'Rank up');
  }

  private renderRank(): void {
    const curr = RANKS[this.rankIdx];
    const next = RANKS[this.rankIdx + 1];
    this.rankTitleEl.textContent = curr.title;
    this.rankScoreEl.textContent = `${formatPoints(this._score)} PTS`;

    let progress = 1;
    if (next) {
      const span = Math.max(1, next.minScore - curr.minScore);
      progress = clamp((this._score - curr.minScore) / span, 0, 1);
    }
    this.xpFillEl.style.transform = `scaleX(${progress.toFixed(4)})`;
  }

  private renderChallenge(): void {
    const spec = CHALLENGES[this.challengeIndex];
    this.chTagEl.textContent = 'CHALLENGE';
    this.chCountEl.textContent = `${this.challengeProgress}/${spec.target}`;
    this.chRewardEl.textContent = `+$${spec.reward}`;
    this.chLabelEl.textContent = spec.label;
    const ratio = clamp(this.challengeProgress / Math.max(1, spec.target), 0, 1);
    this.chFillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  private persist(): void {
    writeStoredState({
      score: this._score,
      challengeIndex: this.challengeIndex,
      challengeProgress: this.challengeProgress,
      completedChallenges: this.completedChallenges,
    });
  }
}
