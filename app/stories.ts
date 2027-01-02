import './stories.css';
import type { DialogueChoice } from './npc-cast.ts';
import type { Tracked } from './npcs.ts';

export interface StoryStep {
  readonly npcId: string;
  readonly objective: string;
  readonly areaId: string;
  readonly lines: readonly string[];
  readonly choices?: readonly DialogueChoice[];
}

export interface StorySpec {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly reward: number;
  readonly steps: readonly StoryStep[];
}

export interface StoryBeat {
  title: string;
  stepLabel: string;
  lines: readonly string[];
  choices?: readonly DialogueChoice[];
  onComplete: () => void;
}

export interface StorySummary {
  id: string;
  title: string;
  summary: string;
  reward: number;
  step: number;
  total: number;
  completed: boolean;
  active: boolean;
  objective: string;
  areaId: string;
}

export interface StoryDeps {
  getNpcPos: (id: string) => { x: number; z: number; name: string; spot: string } | null;
  onTrack: (target: Tracked | null) => void;
  onReward: (credits: number, storyTitle: string, isFinale: boolean, stepObjective: string) => void;
  onPingMap: (x: number, z: number, color?: string) => void;
  onToast: (msg: string, ms?: number) => void;
  onStartSfx: () => void;
  onPassSfx: () => void;
}

interface StoredStoryProgress {
  activeId: string | null;
  steps: Record<string, number>;
}

const STORAGE_KEY = 'nus-stories-v1';

export const STORIES: readonly StorySpec[] = [
  {
    id: 'phantom-d1',
    title: 'The Phantom D1',
    summary: 'Track down rumours of an unmarked midnight shuttle lapping Kent Ridge with zero stops.',
    reward: 350,
    steps: [
      {
        npcId: 'utown-guide',
        objective: 'Ask UTown Guide at UTown Plaza about the Phantom D1',
        areaId: 'utown',
        lines: [
          'Wait—since you’re out here, have you heard about the Phantom D1?',
          'Students keep spotting an unmarked shuttle lapping Kent Ridge after dusk without stopping at a single bay. Bus Runner at Yusof Ishak House swears he chased it last night.',
        ],
        choices: [
          {
            label: 'I’ll go talk to Bus Runner at YIH',
            reply: ['Nice. He’s usually pacing right outside the YIH bus stop. Tell him UTown Plaza sent you.'],
            reaction: 'cheer',
          },
          {
            label: 'Probably just a D1 skipping stops as usual',
            reply: ['Fair, that would explain 80% of campus transit. Still—check with Bus Runner at YIH, he has receipts.'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'runner',
        objective: 'Meet Bus Runner at Yusof Ishak House bus stop',
        areaId: 'yih',
        lines: [
          'You’re here about the Phantom D1?! I’m not making it up—no route LED, tinted glass, took the corner past YIH at racing speed.',
          'It turned straight up toward University Hall. Alumni Uncle hangs out there all day—if anyone knows an old service loop up the ridge, it’s him.',
        ],
        choices: [
          {
            label: 'Heading up to University Hall now',
            reply: ['Good luck! If it passes you on the hill, wave—maybe it’ll actually stop for someone who isn’t sprinting.'],
            reaction: 'hop',
          },
          {
            label: 'Sure you didn’t just miss the regular D1?',
            reply: ['I know the sound of every bus engine on this ridge! Go ask Alumni Uncle at University Hall, he’ll back me up.'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'alumni',
        objective: 'Check with Alumni Uncle at University Hall',
        areaId: 'uhall',
        lines: [
          'The quiet shuttle with no sign? Oh, I’ve seen it every week. Not a ghost—it cuts down from University Hall straight toward Computing.',
          'Weirdest part: Bro at Cool Spot in COM2 always leaves a takeaway cup on the kerb right before it rolls past. Ask him who’s driving.',
        ],
        choices: [
          {
            label: 'I’ll ask Bro at Cool Spot (COM2)',
            reply: ['Grab a drink while you’re there. Tell him Class of ’98 still wants his library fine waived.'],
            reaction: 'wave',
          },
          {
            label: 'A ghost bus that orders coffee?',
            reply: ['On Kent Ridge? Honestly the most believable part of the story. Go talk to Bro at COM2.'],
            reaction: 'cheer',
          },
        ],
      },
      {
        npcId: 'bro',
        objective: 'Wrap up the mystery with Bro at Cool Spot (COM2)',
        areaId: 'soc',
        lines: [
          'Haha, you tracked down the “Phantom D1”? That’s just a grad student from Engineering testing overnight shuttle sensors—he forgets to switch the display board on.',
          'He drops me a message for iced kopi every loop so he doesn’t fall asleep at the wheel. Mystery solved—here’s a finder’s cut from the Cool Spot tip jar.',
        ],
        choices: [
          {
            label: 'Bus Runner is going to be disappointed',
            reply: ['Let him believe in campus legends. Keeps his cardio up.'],
            reaction: 'cheer',
          },
          {
            label: 'Appreciate the tip—see you around',
            reply: ['Anytime. Your usual’s always ready here.'],
            reaction: 'wave',
          },
        ],
      },
    ],
  },
  {
    id: 'midnight-thesis',
    title: 'Midnight Thesis',
    summary: 'Recover a missing final-year thesis USB before the midnight portal closes.',
    reward: 300,
    steps: [
      {
        npcId: 'fyp',
        objective: 'Help FYP Senior near Engineering E3',
        areaId: 'engineering',
        lines: [
          'Okay, don’t panic, I’m definitely not panicking. My thesis USB got mixed into an architecture studio folder and walked off to SDE4.',
          'If I leave this lab machine, my simulation crashes. Could you find Model Maker at SDE4 and ask if they have a silver drive labeled FINAL_v9?',
        ],
        choices: [
          {
            label: 'On it—heading to SDE4 now',
            reply: ['You are literally saving my degree. Look for someone carefully holding a tiny balsa-wood pavilion.'],
            reaction: 'cheer',
          },
          {
            label: 'No cloud backup?',
            reply: ['I synced the wrong folder for three months. Please don’t judge me while my GPA is on the line—check SDE4!'],
            reaction: 'hop',
          },
        ],
      },
      {
        npcId: 'model',
        objective: 'Find Model Maker outside SDE4',
        areaId: 'sde',
        lines: [
          'Careful, don’t exhale near the roofline! Oh—the silver USB? Yeah, it fell out of my cutting mat at Central Library earlier.',
          'The Quiet Floor Captain confiscated it because the keychain rattled when I walked. Head over to Central Library and ask nicely—and whisper.',
        ],
        choices: [
          {
            label: 'I’ll go negotiate with Central Library',
            reply: ['Remember: soft footsteps, zero bag zippers. Good luck.'],
            reaction: 'wave',
          },
          {
            label: 'Confiscated for a noisy keychain?',
            reply: ['Honestly, I respect the commitment to acoustic peace. Just whisper when you talk to them.'],
            reaction: 'hop',
          },
        ],
      },
      {
        npcId: 'shush',
        objective: 'Recover the USB from Quiet Floor Captain at Central Library',
        areaId: 'clb',
        lines: [
          'Shhh. Yes, I have the loud metallic storage device. Three decibels over library guidelines.',
          'Since you approached at an acceptable volume, you may return it to Engineering. Keep it wrapped in this felt pouch.',
        ],
        choices: [
          {
            label: '*Whisper* Thank you, taking it back to E3',
            reply: ['*Nods approvingly* Exemplary library citizenship.'],
            reaction: 'cheer',
          },
          {
            label: 'Tell them to fix the squeaky chairs too',
            reply: ['Shhh. Chair four on Level 5 is already under investigation. Go save your friend’s thesis.'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'fyp',
        objective: 'Return the thesis USB to FYP Senior at Engineering E3',
        areaId: 'engineering',
        lines: [
          'You actually got it back?! In a velvet pouch?! Wait—plugging it in... bibliography intact, figures intact, PDF uploaded with four minutes to spare!',
          'I can finally sleep for fourteen hours. Take this Meal Credit transfer—you earned every cent.',
        ],
        choices: [
          {
            label: 'Now back it up to the cloud',
            reply: ['Uploading to three clouds and printing a hard copy tomorrow. Legend.'],
            reaction: 'cheer',
          },
          {
            label: 'Go get some sleep',
            reply: ['Already half asleep. Catch you after finals.'],
            reaction: 'wave',
          },
        ],
      },
    ],
  },
  {
    id: 'ridge-crown',
    title: 'The Ridge Crown',
    summary: 'Settle the campus debate over who truly runs Kent Ridge: halls, athletes, or wildlife.',
    reward: 320,
    steps: [
      {
        npcId: 'valour-cap',
        objective: 'Talk to Valour Captain in the Valour House courtyard',
        areaId: 'valour-house',
        lines: [
          'New residence, nineteen storeys, right beside the Olympic pool—we figured Valour House automatically holds the Ridge Crown.',
          'Then someone from Eusoff laughed and said the older halls still own campus lore. Mind checking in with Hall Jock over by Eusoff and Temasek to see what the actual rules are?',
        ],
        choices: [
          {
            label: 'I’ll head over to Eusoff & Temasek',
            reply: ['Appreciate it. Tell Hall Jock we’re happy to settle it with a relay at USC anytime.'],
            reaction: 'cheer',
          },
          {
            label: 'Isn’t it obviously the campus cats?',
            reply: ['Haha, don’t let the sports committee hear that—go ask Hall Jock first and get the official word.'],
            reaction: 'hop',
          },
        ],
      },
      {
        npcId: 'jock',
        objective: 'Check in with Hall Jock at Eusoff & Temasek Halls',
        areaId: 'eusoff-temasek',
        lines: [
          'Valour House wants the Ridge Crown? Look, we’ve won inter-hall track, swimming, and road relay—and even we know we’re only renting this hill.',
          'If you want the real verdict on who runs Kent Ridge, go ask Cat Feeder over at Prince George’s Park. They keep the actual census.',
        ],
        choices: [
          {
            label: 'Heading to PGPR to find Cat Feeder',
            reply: ['Jog there! Good hills along the way!'],
            reaction: 'hop',
          },
          {
            label: 'Even Hall Jock concedes to the cats?',
            reply: ['Try arguing with seventeen campus cats and a UTown golden dog. Zero chance.'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'feeder',
        objective: 'Get the verdict from Cat Feeder at Prince George’s Park',
        areaId: 'pgpr',
        lines: [
          'The Ridge Crown? That’s easy. Students graduate in four years; buildings get renovated every decade. The cats and Puffin hold permanent tenure.',
          'Take this official CatCafé resolution back to Valour Captain: Valour House gets honorary second place, right behind Puffin at UTown Plaza.',
        ],
        choices: [
          {
            label: 'Taking the verdict back to Valour House',
            reply: ['Tell Valour Captain they’re always welcome to donate treats to the cause.'],
            reaction: 'cheer',
          },
          {
            label: 'Honestly, fair ruling',
            reply: ['Unanimous across every hall on the ridge.'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'valour-cap',
        objective: 'Deliver the ruling to Valour Captain at Valour House',
        areaId: 'valour-house',
        lines: [
          'Honorary second place behind Puffin and the seventeen campus cats? You know what—I can live with that.',
          'We’ll name Puffin Honorary Warden of 10 Sports Drive. Thanks for running the whole ridge for us—here’s your cut.',
        ],
        choices: [
          {
            label: 'Long live Warden Puffin',
            reply: ['Best leader Kent Ridge has ever had.'],
            reaction: 'cheer',
          },
          {
            label: 'Glad we settled it',
            reply: ['Come by the courtyard anytime.'],
            reaction: 'wave',
          },
        ],
      },
    ],
  },
  {
    id: 'send-it-usc',
    title: 'Send It at USC',
    summary: 'Take on the NUSCC spray wall on USC Level 3 (near the gym, across from YIH) and earn bragging rights across the halls.',
    reward: 340,
    steps: [
      {
        npcId: 'valour-cap',
        objective: 'Talk to Valour Captain about the USC Level 3 Spray Wall',
        areaId: 'valour-house',
        lines: [
          'NUSCC just set a fresh round on the tri-color spray wall up on USC Level 3—right next to the gym and straight across the bridge from YIH.',
          'Head up to USC Level 3 Climbing Wall, send a problem (press E at the black crash mat), then go check in with Dance Captain at UCC to spread the word!',
        ],
        choices: [
          {
            label: 'Heading straight to USC to climb',
            reply: ['Chalk up before the crimps—and try setting your own problem in Topout mode too!'],
            reaction: 'cheer',
          },
          {
            label: 'I’m more of a V0 jug-ladder climber',
            reply: ['Hey, a send is a send. Warm-Up Jug Ladder still counts!'],
            reaction: 'hop',
          },
        ],
      },
      {
        npcId: 'dancer',
        objective: 'Brag about your USC climb to Dance Captain at UCC',
        areaId: 'ucc',
        lines: [
          'Wait—you just topped out the NUSCC spray wall at USC?! Look at those chalky hands—that’s pure grip strength.',
          'Tell you what: drop a Boombox anywhere on campus with O and I’ll bring the whole crew. Go tell UTown Guide the climbers are taking over Sports Drive!',
        ],
        choices: [
          {
            label: 'Heading back to UTown Plaza now',
            reply: ['Five, six, seven, eight—send it!'],
            reaction: 'cheer',
          },
          {
            label: 'Let’s test that Boombox sometime',
            reply: ['Press O anytime and watch everyone on the plaza start grooving!'],
            reaction: 'wave',
          },
        ],
      },
      {
        npcId: 'utown-guide',
        objective: 'Report your send to UTown Guide at UTown Plaza',
        areaId: 'utown',
        lines: [
          'Word already hit Town Plaza—you crushed the USC spray wall and even impressed UCC! That officially makes you Kent Ridge’s newest boulder rat.',
          'Here’s a fresh Meal Credit stipend for the NUSCC chalk fund. Go toss the frisbee for Puffin to celebrate!',
        ],
        choices: [
          {
            label: 'Time for a victory fetch with Puffin',
            reply: ['Grab the orange frisbee right beside Puffin and press G to hurl it!'],
            reaction: 'cheer',
          },
          {
            label: 'See you on the spray wall',
            reply: ['Anytime—try setting a V6 in Topout mode next!'],
            reaction: 'wave',
          },
        ],
      },
    ],
  },
];

function loadProgress(): StoredStoryProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { activeId: null, steps: {} };
    const parsed = JSON.parse(raw) as Partial<StoredStoryProgress>;
    const steps: Record<string, number> = {};
    if (parsed.steps && typeof parsed.steps === 'object') {
      for (const s of STORIES) {
        const v = (parsed.steps as Record<string, unknown>)[s.id];
        if (typeof v === 'number' && Number.isFinite(v)) {
          steps[s.id] = Math.max(0, Math.min(s.steps.length, Math.floor(v)));
        }
      }
    }
    const activeId =
      typeof parsed.activeId === 'string' && STORIES.some((s) => s.id === parsed.activeId && (steps[s.id] ?? 0) < s.steps.length)
        ? parsed.activeId
        : null;
    return { activeId, steps };
  } catch {
    return { activeId: null, steps: {} };
  }
}

function saveProgress(p: StoredStoryProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export class CampusStories {
  private readonly deps: StoryDeps;
  private progress: StoredStoryProgress;
  private bannerEl: HTMLDivElement;
  private bannerTitle: HTMLDivElement;
  private bannerSub: HTMLDivElement;
  private bannerTimer = 0;

  constructor(deps: StoryDeps) {
    this.deps = deps;
    this.progress = loadProgress();

    this.bannerEl = document.createElement('div');
    this.bannerEl.id = 'story-banner';
    this.bannerEl.dataset.ui = '';
    this.bannerEl.setAttribute('role', 'status');
    this.bannerEl.hidden = true;

    this.bannerTitle = document.createElement('div');
    this.bannerTitle.className = 'story-banner-title';
    this.bannerSub = document.createElement('div');
    this.bannerSub.className = 'story-banner-sub';
    this.bannerEl.append(this.bannerTitle, this.bannerSub);
    document.body.append(this.bannerEl);
  }

  get activeStoryId(): string | null {
    return this.progress.activeId;
  }

  listStories(): StorySummary[] {
    return STORIES.map((s) => {
      const step = this.progress.steps[s.id] ?? 0;
      const completed = step >= s.steps.length;
      const current = s.steps[Math.min(step, s.steps.length - 1)];
      return {
        id: s.id,
        title: s.title,
        summary: s.summary,
        reward: s.reward,
        step,
        total: s.steps.length,
        completed,
        active: this.progress.activeId === s.id && !completed,
        objective: completed ? 'Completed' : current.objective,
        areaId: current.areaId,
      };
    });
  }

  startOrTrack(storyId: string): StorySummary | null {
    const spec = STORIES.find((s) => s.id === storyId);
    if (!spec) return null;
    const step = this.progress.steps[spec.id] ?? 0;
    if (step >= spec.steps.length) {
      // Allow replaying a finished storyline from chapter 1.
      this.progress.steps[spec.id] = 0;
    }
    this.progress.activeId = spec.id;
    saveProgress(this.progress);
    this.deps.onStartSfx();
    this.syncTracker();
    const current = spec.steps[this.progress.steps[spec.id] ?? 0];
    this.showBanner(spec.title, current.objective);
    return this.listStories().find((s) => s.id === storyId) ?? null;
  }

  syncTracker(): void {
    const active = this.getActiveSpecAndStep();
    if (!active) {
      this.deps.onTrack(null);
      return;
    }
    const npc = this.deps.getNpcPos(active.step.npcId);
    if (!npc) return;
    this.deps.onTrack({
      label: `${active.spec.title}: ${npc.name}`,
      x: npc.x,
      z: npc.z,
      near: 4.5,
    });
    this.deps.onPingMap(npc.x, npc.z, '#f59e0b');
  }

  /** Returns the current story waypoint for the minimap, if a storyline is active. */
  getWaypoint(): { x: number; z: number; label: string; active: boolean } | null {
    const active = this.getActiveSpecAndStep();
    if (!active) return null;
    const npc = this.deps.getNpcPos(active.step.npcId);
    if (!npc) return null;
    return { x: npc.x, z: npc.z, label: `${active.spec.title}: ${npc.name}`, active: true };
  }

  /** True when talking to this resident will advance an active storyline (or start a fresh one). */
  hasBeatFor(npcId: string): boolean {
    return this.findMatchingStory(npcId) !== null;
  }

  /** Called by People.interact() before default resident dialogue. */
  getBeatFor(npcId: string): StoryBeat | null {
    const match = this.findMatchingStory(npcId);
    if (!match) return null;
    const { spec, stepIdx } = match;
    const step = spec.steps[stepIdx];
    const total = spec.steps.length;
    return {
      title: spec.title,
      stepLabel: `Ch ${stepIdx + 1}/${total}`,
      lines: step.lines,
      choices: step.choices,
      onComplete: () => {
        const nextIdx = stepIdx + 1;
        this.progress.steps[spec.id] = nextIdx;
        if (nextIdx >= total) {
          this.progress.activeId = this.findNextUnfinishedId(spec.id);
          saveProgress(this.progress);
          this.deps.onPassSfx();
          this.deps.onReward(spec.reward, spec.title, true, 'Story complete');
          this.showBanner(`${spec.title} Complete`, `+$${spec.reward} Meal Credits`);
          this.syncTracker();
        } else {
          this.progress.activeId = spec.id;
          saveProgress(this.progress);
          const nextStep = spec.steps[nextIdx];
          this.deps.onStartSfx();
          this.deps.onReward(40, spec.title, false, nextStep.objective);
          this.showBanner(`${spec.title} (${nextIdx + 1}/${total})`, nextStep.objective);
          this.syncTracker();
        }
      },
    };
  }

  setHidden(hidden: boolean): void {
    if (hidden) this.bannerEl.hidden = true;
  }

  dispose(): void {
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerEl.remove();
  }

  private getActiveSpecAndStep(): { spec: StorySpec; stepIdx: number; step: StoryStep } | null {
    if (!this.progress.activeId) return null;
    const spec = STORIES.find((s) => s.id === this.progress.activeId);
    if (!spec) return null;
    const stepIdx = this.progress.steps[spec.id] ?? 0;
    if (stepIdx >= spec.steps.length) return null;
    return { spec, stepIdx, step: spec.steps[stepIdx] };
  }

  private findMatchingStory(npcId: string): { spec: StorySpec; stepIdx: number } | null {
    // 1. Prioritize currently active storyline.
    const active = this.getActiveSpecAndStep();
    if (active && active.step.npcId === npcId) {
      return { spec: active.spec, stepIdx: active.stepIdx };
    }
    // 2. Otherwise match any uncompleted storyline whose next chapter starts with this NPC.
    for (const spec of STORIES) {
      const stepIdx = this.progress.steps[spec.id] ?? 0;
      if (stepIdx < spec.steps.length && spec.steps[stepIdx].npcId === npcId) {
        return { spec, stepIdx };
      }
    }
    return null;
  }

  private findNextUnfinishedId(excludeId: string): string | null {
    for (const spec of STORIES) {
      if (spec.id === excludeId) continue;
      const step = this.progress.steps[spec.id] ?? 0;
      if (step > 0 && step < spec.steps.length) return spec.id;
    }
    return null;
  }

  private showBanner(title: string, sub: string): void {
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.bannerEl.hidden = false;
    this.bannerEl.classList.remove('gone');
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.add('gone');
      this.bannerTimer = window.setTimeout(() => {
        this.bannerEl.hidden = true;
      }, 280);
    }, 3400);
  }
}
