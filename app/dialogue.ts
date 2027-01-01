import './dialogue.css';
import { sfx } from './audio.ts';

export type DialogueEvent =
  | 'spawn'
  | 'morph_cat'
  | 'morph_chicken'
  | 'morph_student'
  | 'fire_smg'
  | 'fire_rpg'
  | 'explosion'
  | 'hit_npc'
  | 'rocket_jump'
  | 'hijack_bus'
  | 'wanted_up'
  | 'area_enter'
  | 'pet_cat'
  | 'big_air';

export interface DialogueContext {
  name?: string;
  area?: string;
  form?: string;
  stars?: number;
}

export interface SayOptions {
  color?: string;
  radio?: boolean;
  durationMs?: number;
  priority?: boolean;
}

interface LineEntry {
  speaker: string;
  text: string | ((ctx: DialogueContext) => string);
  radio?: boolean;
}

const SPEAKER_COLORS: Record<string, string> = {
  You: '#facc15',
  Dispatch: '#f87171',
  'Campus Security': '#f87171',
  Student: '#a78bfa',
  Bystander: '#fb923c',
  'Bus Driver': '#fbbf24',
  Professor: '#93c5fd',
  Friend: '#38bdf8',
};

const COOLDOWNS: Record<DialogueEvent, number> = {
  spawn: 10,
  morph_cat: 1.5,
  morph_chicken: 1.5,
  morph_student: 1.5,
  fire_smg: 5.5,
  fire_rpg: 4.0,
  explosion: 3.8,
  hit_npc: 3.2,
  rocket_jump: 4.5,
  hijack_bus: 3.0,
  wanted_up: 0.9,
  area_enter: 7.0,
  pet_cat: 2.5,
  big_air: 5.0,
};

const STAR_SVG =
  '<svg class="wanted-star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95z"/></svg>';

const RADIO_ICON =
  '<svg class="gta-sub-radio" width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 13.5a6.4 6.4 0 0 1 0-9M13.5 4.5a6.4 6.4 0 0 1 0 9M6.8 11.2a3.1 3.1 0 0 1 0-4.4M11.2 6.8a3.1 3.1 0 0 1 0 4.4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/></svg>';

const BANK: Record<DialogueEvent, readonly LineEntry[]> = {
  spawn: [
    { speaker: 'You', text: 'Skipped the 8am. Campus is wide open.' },
    { speaker: 'You', text: 'Quiet morning on Kent Ridge. Probably won’t stay that way.' },
    { speaker: 'Friend', text: 'No lectures until two. Plenty of time to cause a scene.' },
    { speaker: 'You', text: 'Fresh air, open roads, zero plans.' },
    { speaker: 'Friend', text: 'You’re out at UTown. Try to keep the heat down.' },
  ],
  morph_cat: [
    { speaker: 'You', text: 'Low profile. Four legs. Zero tuition.' },
    { speaker: 'Bystander', text: 'Did that orange cat just outrun a bus?' },
    { speaker: 'Student', text: 'Everyone slows down for a campus cat.' },
    { speaker: 'You', text: 'Stealth mode engaged. Mostly.' },
    { speaker: 'Friend', text: 'Fast paws, high jump, no ID required.' },
  ],
  morph_chicken: [
    { speaker: 'You', text: 'Full junglefowl mode. Find a roof and glide.' },
    { speaker: 'Bystander', text: 'Pretty sure that rooster just armed itself.' },
    { speaker: 'Student', text: 'Campus wildlife is officially out of control.' },
    { speaker: 'You', text: 'Hold jump in mid-air to glide across the plaza.' },
    { speaker: 'Friend', text: 'Nobody suspects the UTown rooster.' },
  ],
  morph_student: [
    { speaker: 'You', text: 'Back to two legs and a backpack.' },
    { speaker: 'Friend', text: 'Human again. Try to blend in.' },
    { speaker: 'You', text: 'Back in undergrad form.' },
    { speaker: 'Friend', text: 'Good—now you can actually reach the bus pedals.' },
    { speaker: 'You', text: 'Two feet on the ground. For now.' },
  ],
  fire_smg: [
    { speaker: 'Bystander', text: 'Shots fired by the walkway—clear out!' },
    { speaker: 'Student', text: 'Who brought hardware onto campus?!' },
    { speaker: 'Bystander', text: 'Take cover! Somebody’s spraying the plaza!' },
    { speaker: 'Professor', text: 'Hey! Keep that away from the library!' },
    { speaker: 'Friend', text: 'Security is definitely going to hear that.' },
  ],
  fire_rpg: [
    { speaker: 'Bystander', text: 'Incoming rocket—get down!' },
    { speaker: 'Professor', text: 'That is definitely not a capstone demo.' },
    { speaker: 'Friend', text: 'Watch the backblast! Rocket out!' },
    { speaker: 'Student', text: 'Clear the road! Somebody has an RPG!' },
    { speaker: 'Professor', text: 'Well, there goes the campus budget.' },
  ],
  explosion: [
    { speaker: 'Bystander', text: 'Whoa—felt that shockwave from across the quad!' },
    { speaker: 'Friend', text: 'That’s going to show up on every CCTV camera.' },
    { speaker: 'Student', text: 'Smoke’s rising over Kent Ridge.' },
    { speaker: 'You', text: 'Clean hit. Security won’t be far behind.' },
    { speaker: 'Professor', text: 'Loud enough to wake up the entire lecture hall.' },
  ],
  hit_npc: [
    { speaker: 'Bystander', text: 'Watch where you’re aiming!' },
    { speaker: 'Student', text: 'Hey! I’m just trying to get to class!' },
    { speaker: 'Bystander', text: 'Are you out of your mind?!' },
    { speaker: 'Student', text: 'Call Security—now!' },
    { speaker: 'Bystander', text: 'Drop it! You almost took me out!' },
    { speaker: 'Professor', text: 'Hey! That’s an automatic disciplinary hearing!' },
  ],
  rocket_jump: [
    { speaker: 'You', text: 'Faster than waiting for the D1.' },
    { speaker: 'Friend', text: 'Clean launch. Questionable landing.' },
    { speaker: 'Student', text: 'Who needs a shuttle bus with air time like that?' },
    { speaker: 'Professor', text: 'Physics department is going to have questions.' },
    { speaker: 'You', text: 'Express transit, Kent Ridge style.' },
  ],
  hijack_bus: [
    { speaker: 'You', text: 'I’m driving now. Hold onto the rail.' },
    { speaker: 'Bus Driver', text: 'Hey—you’re not the driver!' },
    { speaker: 'You', text: 'Express service. No stops.' },
    { speaker: 'Bystander', text: 'Someone just commandeered a campus shuttle!' },
    { speaker: 'You', text: 'Next stop: wherever the road ends.' },
    { speaker: 'Bus Driver', text: 'Pull over! That shuttle belongs to the university!' },
  ],
  wanted_up: [
    {
      speaker: 'Dispatch',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 5
          ? 'Five stars. Full campus lockdown—bring the suspect in.'
          : (ctx.stars ?? 1) === 4
            ? 'Four stars. All patrol units converge on Kent Ridge immediately.'
            : (ctx.stars ?? 1) === 3
              ? 'Three stars. Deploying security buggies to intercept.'
              : (ctx.stars ?? 1) === 2
                ? 'Two stars. Suspect is armed and fleeing on foot.'
                : 'Dispatch to patrol: minor disturbance reported on campus. Check it out.',
    },
    {
      speaker: 'Dispatch',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 5
          ? 'Code Red across Kent Ridge. All security units authorized to intercept.'
          : (ctx.stars ?? 1) === 4
            ? 'Priority four alert. Patrol buggies moving to box the suspect in.'
            : (ctx.stars ?? 1) === 3
              ? 'Three-star response. Dispatching mobile patrol buggies to the plaza.'
              : (ctx.stars ?? 1) === 2
                ? 'Heat rising to two stars. Suspect ignoring campus security orders.'
                : 'Unit 4, check out a disturbance near the campus walkway. Over.',
    },
    {
      speaker: 'Dispatch',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 5
          ? 'Five-star lockdown. Suspect spotted on every camera from UTown to Computing.'
          : (ctx.stars ?? 1) === 4
            ? 'All patrol vehicles to Kent Ridge Drive. Suspect is still at large.'
            : (ctx.stars ?? 1) === 3
              ? 'Three stars. Keep shuttle traffic clear and intercept on sight.'
              : (ctx.stars ?? 1) === 2
                ? 'Multiple calls coming in. Suspect moving fast near the bus stop.'
                : 'Control to nearby guards: we have a complaint on campus. Move in.',
    },
  ],
  area_enter: [
    {
      speaker: 'You',
      text: (ctx) => (ctx.area ? `Rolling into ${ctx.area}.` : 'New stretch of campus.'),
    },
    {
      speaker: 'You',
      text: (ctx) => (ctx.area ? `Entering ${ctx.area}. Stay sharp.` : 'Entering a busier stretch. Stay sharp.'),
    },
    {
      speaker: 'Friend',
      text: (ctx) =>
        ctx.area ? `${ctx.area}. Plenty of cover if heat picks up.` : 'Plenty of cover around here if heat picks up.',
    },
    {
      speaker: 'You',
      text: (ctx) => (ctx.area ? `${ctx.area}—quiet for now.` : 'Quiet around here. For now.'),
    },
    {
      speaker: 'Friend',
      text: (ctx) => (ctx.area ? `Passing through ${ctx.area}. Watch the corners.` : 'Watch the corners around here.'),
    },
  ],
  pet_cat: [
    {
      speaker: 'You',
      text: (ctx) => (ctx.name ? `${ctx.name} approves. Morale restored.` : 'Campus cat approves. Morale restored.'),
    },
    {
      speaker: 'You',
      text: (ctx) => (ctx.name ? `Always time to pet ${ctx.name}.` : 'Always time to stop for a campus cat.'),
    },
    {
      speaker: 'Friend',
      text: (ctx) => (ctx.name ? `${ctx.name} runs this whole block.` : 'That cat runs this whole block.'),
    },
    {
      speaker: 'Student',
      text: (ctx) =>
        ctx.name ? `Looks like ${ctx.name} is in a good mood today.` : 'Best resident on campus, easy.',
    },
    {
      speaker: 'You',
      text: (ctx) => (ctx.name ? `Good seeing you, ${ctx.name}.` : 'Stress dropped to zero.'),
    },
  ],
  big_air: [
    { speaker: 'You', text: 'Serious air time.' },
    { speaker: 'You', text: 'Stuck the landing.' },
    { speaker: 'Friend', text: 'That’s one way down the hill.' },
    { speaker: 'Bystander', text: 'Did they just clear the whole plaza?!' },
    { speaker: 'Professor', text: 'Clean arc. Questionable safety margins.' },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

/** GTA 6-style reactive subtitle director & Campus Security wanted level HUD. */
export class DialogueDirector {
  private subEl: HTMLDivElement;
  private speakerEl: HTMLSpanElement;
  private textEl: HTMLSpanElement;
  private starsEl: HTMLDivElement;
  private starNodes: Element[] = [];

  private hidden = false;
  private disposed = false;

  // Subtitle timing & priority state
  private subTimer = 0;
  private subAge = 0;
  private subPriority = false;
  private fadeTimer = 0;
  private lastTriggerAt = -10;
  private eventLastAt = new Map<DialogueEvent, number>();
  private bags = new Map<DialogueEvent, number[]>();
  private lastPicked = new Map<DialogueEvent, number>();
  private clock = 0;

  // Wanted level state: decays 1 star every 14s after 12s without heat
  private heat = 0;
  private heatTimer = 0;

  constructor(phone: boolean) {
    this.subEl = document.createElement('div');
    this.subEl.id = 'gta-sub';
    this.subEl.dataset.ui = '';
    this.subEl.setAttribute('role', 'status');
    this.subEl.setAttribute('aria-live', 'polite');
    this.subEl.hidden = true;
    if (phone) this.subEl.classList.add('is-phone');

    this.speakerEl = document.createElement('span');
    this.speakerEl.className = 'gta-sub-speaker';
    this.textEl = document.createElement('span');
    this.textEl.className = 'gta-sub-text';
    this.subEl.append(this.speakerEl, this.textEl);

    this.starsEl = document.createElement('div');
    this.starsEl.id = 'wanted-stars';
    this.starsEl.dataset.ui = '';
    this.starsEl.setAttribute('role', 'status');
    this.starsEl.setAttribute('aria-live', 'polite');
    this.starsEl.hidden = true;
    if (phone) this.starsEl.classList.add('is-phone');

    this.starsEl.innerHTML = STAR_SVG.repeat(5);
    this.starNodes = [...this.starsEl.children];

    document.body.append(this.subEl, this.starsEl);
  }

  get wanted(): number {
    return Math.min(5, Math.floor(this.heat));
  }

  say(speaker: string, text: string, opts?: SayOptions): void {
    if (this.disposed || this.hidden || !text) return;

    const priority = Boolean(opts?.priority);
    if (!priority && this.subPriority && this.subTimer > 0 && this.subAge < 1.5) {
      return;
    }

    const radio = Boolean(opts?.radio);
    const color = opts?.color ?? SPEAKER_COLORS[speaker] ?? '#facc15';
    const durationMs =
      opts?.durationMs !== undefined
        ? clamp(opts.durationMs, 900, 9000)
        : clamp(1850 + text.length * 42, 2400, 5200);

    this.speakerEl.style.color = color;
    if (radio) {
      this.speakerEl.innerHTML = `${RADIO_ICON}<span></span>`;
      (this.speakerEl.lastElementChild as HTMLElement).textContent = `${speaker}:`;
    } else {
      this.speakerEl.textContent = `${speaker}:`;
    }
    this.textEl.textContent = text;

    this.fadeTimer = 0;
    this.subTimer = durationMs / 1000;
    this.subAge = 0;
    this.subPriority = priority;
    this.subEl.hidden = false;
    // Trigger clean opacity fade-in
    void this.subEl.offsetWidth;
    this.subEl.classList.add('is-visible');

    sfx.playDialogueCue(radio);
  }

  trigger(event: DialogueEvent, ctx: DialogueContext = {}): void {
    if (this.disposed || this.hidden) return;
    const pool = BANK[event];
    if (!pool || pool.length === 0) return;

    const now = this.nowSeconds();
    const isPriority = event === 'wanted_up';
    const cooldown = COOLDOWNS[event] ?? 3;
    const prev = this.eventLastAt.get(event) ?? -100;
    if (now - prev < cooldown) return;
    if (!isPriority && now - this.lastTriggerAt < 0.85) return;

    const idx = this.pickFromBag(event, pool.length);
    const entry = pool[idx];
    const line = typeof entry.text === 'function' ? entry.text(ctx) : entry.text;

    this.eventLastAt.set(event, now);
    this.lastTriggerAt = now;

    this.say(entry.speaker, line, {
      radio: entry.radio,
      priority: isPriority,
      durationMs: isPriority ? 4200 : undefined,
    });
  }

  addHeat(amount: number, reason?: string): number {
    if (this.disposed || !Number.isFinite(amount) || amount <= 0) {
      return this.wanted;
    }

    const prevStars = this.wanted;
    this.heat = clamp(this.heat + amount, 0, 5);
    this.heatTimer = 12;
    const nextStars = this.wanted;

    if (nextStars > prevStars) {
      this.renderStars(prevStars);
      sfx.playWantedStar(nextStars);
      this.trigger('wanted_up', { stars: nextStars, area: reason });
    } else if (nextStars > 0) {
      this.renderStars(prevStars);
    }

    return nextStars;
  }

  clearWanted(): void {
    if (this.disposed) return;
    this.heat = 0;
    this.heatTimer = 0;
    this.starsEl.hidden = true;
    this.starsEl.removeAttribute('aria-label');
    for (let i = 0; i < this.starNodes.length; i++) {
      this.starNodes[i].classList.remove('is-active', 'is-pop');
    }
  }

  setWanted(stars: number): void {
    if (this.disposed) return;
    const target = Number.isFinite(stars) ? clamp(Math.round(stars), 0, 5) : 0;
    if (target <= 0) {
      this.clearWanted();
      return;
    }

    const prevStars = this.wanted;
    this.heat = clamp(Math.max(this.heat, target), 0, 5);
    this.heatTimer = 12;
    const nextStars = this.wanted;

    this.renderStars(prevStars);
    if (nextStars > prevStars) {
      sfx.playWantedStar(nextStars);
      this.trigger('wanted_up', { stars: nextStars });
    }
  }

  update(dt: number): void {
    if (this.disposed) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    this.clock += safeDt;

    // Subtitle lifetime & smooth fade-out
    if (this.subTimer > 0) {
      this.subAge += safeDt;
      this.subTimer -= safeDt;
      if (this.subTimer <= 0) {
        this.subTimer = 0;
        this.subPriority = false;
        this.subEl.classList.remove('is-visible');
        this.fadeTimer = 0.22;
      }
    } else if (this.fadeTimer > 0) {
      this.fadeTimer -= safeDt;
      if (this.fadeTimer <= 0) {
        this.fadeTimer = 0;
        this.subEl.hidden = true;
      }
    }

    // Wanted star decay: 12s grace without heat, then 1 star every 14s
    if (this.heat > 0) {
      const prevStars = this.wanted;
      if (prevStars > 0) {
        this.heatTimer -= safeDt;
        if (this.heatTimer <= 0) {
          const nextStars = Math.max(0, prevStars - 1);
          this.heat = nextStars;
          this.heatTimer = nextStars > 0 ? 14 : 0;
          this.renderStars(prevStars);
        }
      } else {
        // Sub-star heat quietly clears after the 12s grace period
        this.heatTimer -= safeDt;
        if (this.heatTimer <= 0) {
          this.heat = 0;
          this.heatTimer = 0;
        }
      }
    }
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      this.subEl.hidden = true;
      this.subEl.classList.remove('is-visible');
      this.starsEl.hidden = true;
    } else {
      this.starsEl.hidden = this.wanted <= 0;
      if (this.subTimer > 0) {
        this.subEl.hidden = false;
        this.subEl.classList.add('is-visible');
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.subEl.remove();
    this.starsEl.remove();
  }

  private renderStars(prevStars: number): void {
    const stars = this.wanted;
    this.starsEl.hidden = this.hidden || stars <= 0;
    if (stars <= 0) return;

    this.starsEl.setAttribute('aria-label', `Wanted level ${stars} of 5`);
    for (let i = 0; i < this.starNodes.length; i++) {
      const node = this.starNodes[i];
      const active = i < stars;
      node.classList.toggle('is-active', active);
      node.classList.remove('is-pop');
      if (active && i >= prevStars) {
        void (node as HTMLElement).clientWidth;
        node.classList.add('is-pop');
      }
    }
  }

  private nowSeconds(): number {
    return this.clock;
  }

  private pickFromBag(event: DialogueEvent, size: number): number {
    let bag = this.bags.get(event);
    if (!bag || bag.length === 0) {
      bag = Array.from({ length: size }, (_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Avoid immediate back-to-back repeat across reshuffles
      const prev = this.lastPicked.get(event);
      if (size > 1 && prev !== undefined && bag[bag.length - 1] === prev) {
        const swap = bag[0];
        bag[0] = bag[bag.length - 1];
        bag[bag.length - 1] = swap;
      }
      this.bags.set(event, bag);
    }
    const next = bag.pop()!;
    this.lastPicked.set(event, next);
    return next;
  }
}
