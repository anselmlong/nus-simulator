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
  Bro: '#38bdf8',
  'Blur Freshie': '#a78bfa',
  'Chope Champion': '#fb923c',
  'Campus Security': '#f87171',
  'Bus Driver': '#fbbf24',
  Prof: '#93c5fd',
  'Drinks Auntie': '#f472b6',
  'SOC Senior': '#4ade80',
  'PGP Cat': '#fde047',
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
    { speaker: 'You', text: '8am lecture? Nah bro, Kent Ridge is my playground today.' },
    { speaker: 'Bro', text: 'Welcome back to Kent Ridge lah. Try not to blow up UTown before lunch.' },
    { speaker: 'Drinks Auntie', text: 'Boy ah, kopi-o kosong ready! Don’t go make trouble at the bus stop hor.' },
    { speaker: 'SOC Senior', text: 'Assignment due 2359, zero lines written. Time to roam campus instead.' },
    { speaker: 'Blur Freshie', text: 'Wait, is this the queue for D1 or D2? Why everyone running?' },
  ],
  morph_cat: [
    { speaker: 'You', text: 'Reject CAP 5.0. Become UTown cat. Sleep under aircon.' },
    { speaker: 'Blur Freshie', text: 'OMG campus cat!! Wait why it moving so fast sia?!' },
    { speaker: 'PGP Cat', text: 'Eh new cat on my turf? Pay tribute in Ikan Bilis first.' },
    { speaker: 'Drinks Auntie', text: 'Aiyo cute meow meow, here got leftover fishball.' },
    { speaker: 'Bro', text: 'Bro really S/U’d his entire human form just to nap at Town Green.' },
  ],
  morph_chicken: [
    { speaker: 'You', text: 'Full Kent Ridge junglefowl mode. Nobody can stop this rooster.' },
    { speaker: 'Bro', text: 'Wah lao, the NUS chickens finally unionised and took over campus.' },
    { speaker: 'Prof', text: 'Fascinating. A wild Gallus gallus sprinting past Central Library at mach speed.' },
    { speaker: 'Chope Champion', text: 'OI CHICKEN DON’T TOUCH MY TISSUE PACKET!' },
    { speaker: 'Blur Freshie', text: 'Wait, NUS chickens can GLIDE?! Nobody told me during orientation!' },
  ],
  morph_student: [
    { speaker: 'You', text: 'Back to being a broke undergrad. Canvas notifications immediately hit.' },
    { speaker: 'SOC Senior', text: 'Human again? Good, go finish your CS2040S problem set lah.' },
    { speaker: 'Bro', text: 'Welcome back bro, your matric card still inside your pocket.' },
    { speaker: 'Prof', text: 'Ah, back in human form. Attendance is still 5 percent, don’t forget.' },
    { speaker: 'You', text: 'Two legs, heavy backpack, zero sleep. Peak NUS build.' },
  ],
  fire_smg: [
    { speaker: 'Blur Freshie', text: 'EH WHY GOT GUNFIRE AT KENT RIDGE?! IS THIS ORIENTATION GAME?!' },
    { speaker: 'Bro', text: 'Relak lah bro, finals haven’t even started yet!' },
    { speaker: 'Prof', text: 'Excuse me! That is strictly against the NUS Code of Student Conduct!' },
    { speaker: 'Chope Champion', text: 'SHOOT ALL YOU WANT, JUST DON’T HIT MY CHOPED SEAT!' },
    { speaker: 'Drinks Auntie', text: 'WAH LAO EH! Noise until I spill my teh peng!' },
  ],
  fire_rpg: [
    { speaker: 'Bro', text: 'WHO GAVE AN UNDERGRAD AN RPG ON CAMPUS?!' },
    { speaker: 'Blur Freshie', text: 'IS THAT PART OF CDE CAPSTONE PROJECT?! RUN LAH!!' },
    { speaker: 'Chope Champion', text: 'NOT THE DECK!! MY ECONOMIC RICE STILL ON THE TABLE!' },
    { speaker: 'SOC Senior', text: 'Bro took “nuke the bell curve” way too literally.' },
    { speaker: 'Prof', text: 'Did you get OSHE safety clearance for that rocket launcher?!' },
  ],
  explosion: [
    { speaker: 'Bro', text: 'BOOM SIA!! Louder than UTown construction at 7am!' },
    { speaker: 'Drinks Auntie', text: 'Aiyo! Shake until my Milo dinosaur drop on the floor!' },
    { speaker: 'SOC Senior', text: 'Still less explosive than my mala xiang guo da la yesterday.' },
    { speaker: 'Blur Freshie', text: 'WHOA!! Is this Rag & Flag fireworks or we kena raided?!' },
    { speaker: 'Prof', text: 'Remarkable shockwave! Terrible for the campus property budget.' },
  ],
  hit_npc: [
    { speaker: 'Blur Freshie', text: 'OI! WATCH MY MACBOOK LAH, STILL PAYING INSTALMENT!' },
    { speaker: 'Chope Champion', text: 'EH SIAL LAH! My tissue packet flew into the drain!' },
    { speaker: 'SOC Senior', text: 'Bro I already got zero sleep, don’t add concussion to my GPA!' },
    { speaker: 'Bro', text: 'WAH YOU REALLY WANNA FIGHT?! CALL CAMPUS SECURITY NOW!' },
    { speaker: 'Prof', text: 'That’s it—minus ten marks for class participation!' },
    { speaker: 'Drinks Auntie', text: 'AIYO BOY AH! Wait I tell your dean!' },
  ],
  rocket_jump: [
    { speaker: 'You', text: 'Who needs ISB D1 when you got rocket propulsion?!' },
    { speaker: 'Prof', text: 'Conservation of momentum! Although I do NOT endorse this method!' },
    { speaker: 'Bro', text: 'BRO JUST LAUNCHED OVER THE WHOLE FACULTY! SICK SIA!' },
    { speaker: 'Blur Freshie', text: 'Wait that’s faster than waiting 15 minutes for A1!' },
    { speaker: 'SOC Senior', text: 'Fastest commute from COM3 to UTown, zero ERP.' },
  ],
  hijack_bus: [
    { speaker: 'Bus Driver', text: 'OI! THIS IS D1 EXPRESS, NOT YOUR FATHER’S FERRARI!' },
    { speaker: 'Blur Freshie', text: 'Wait… why is a student driving the ISB?! Uncle where are you?!' },
    { speaker: 'Bro', text: 'YES BRO! SKIP ALL THE STOPS, FULL SEND TO UTOWN!' },
    { speaker: 'Bus Driver', text: 'HOLD ON! AT LEAST TAP EZ-LINK FIRST LAH!' },
    { speaker: 'Chope Champion', text: 'EH UNCLE SLOW DOWN, MY KAYA TOAST FLYING!' },
    { speaker: 'You', text: 'Next stop: wherever the brake fails.' },
  ],
  wanted_up: [
    {
      speaker: 'Campus Security',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 5
          ? 'All units! Code Red at Kent Ridge! Call in the NUS Rover fleet and shut down Clementi Road!'
          : (ctx.stars ?? 1) === 4
            ? 'Four stars! Suspect is turning Kent Ridge into Vice City—deploy the buggy squad!'
            : (ctx.stars ?? 1) === 3
              ? 'Three stars! Heavy chaos reported on campus. Security buggies converging now!'
              : (ctx.stars ?? 1) === 2
                ? 'Two stars! Multiple students complaining—suspect armed and sprinting past the bus stop.'
                : 'Control to patrol: one troublemaker causing a ruckus near campus. Go check it out.',
    },
    {
      speaker: 'Campus Security',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 4
          ? `Alert ${ctx.stars} stars! Even the Kent Ridge chickens are evacuating—lock down UTown!`
          : (ctx.stars ?? 1) >= 2
            ? `Dispatch update: heat level ${ctx.stars}. Suspect refuses to show matric card!`
            : 'Unit 4, someone setting off fireworks or worse on campus. Intercept immediately.',
    },
    {
      speaker: 'Campus Security',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 5
          ? 'Five stars! Dean of Students is personally watching the CCTV—bring them in!'
          : (ctx.stars ?? 1) === 3
            ? 'Three-star alert! Keep all ISB buses clear of the blast zone, over.'
            : 'Patrol alert: disturbance on Kent Ridge Ridgeway. Proceed with caution, over.',
    },
    {
      speaker: 'Campus Security',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 4
          ? 'All security buggies max speed! Suspect is completely unhinged—do NOT let them board D2!'
          : 'Control to all units: suspect spotted ignoring every zebra crossing and safety notice.',
    },
    {
      speaker: 'Campus Security',
      radio: true,
      text: (ctx) =>
        (ctx.stars ?? 1) >= 3
          ? `Priority ${ctx.stars} callout! Campus siren active—suspect has zero regard for bell curve or law.`
          : 'Security dispatch: someone’s making a scene near the walkway. Move in, over.',
    },
  ],
  area_enter: [
    {
      speaker: 'You',
      text: (ctx) => (ctx.area ? `Rolling into ${ctx.area}. Time to see who’s slacking.` : 'New turf. Same Kent Ridge chaos.'),
    },
    {
      speaker: 'Bro',
      text: (ctx) =>
        ctx.area ? `Eh ${ctx.area}! Confirm got people chope-ing seats since 9am.` : 'Confirm got queue for food here.',
    },
    {
      speaker: 'SOC Senior',
      text: (ctx) =>
        ctx.area ? `Entering ${ctx.area}—WiFi bar just dropped from 3 to pray.` : 'NUS_STU WiFi hanging on by a thread here.',
    },
    {
      speaker: 'Blur Freshie',
      text: (ctx) =>
        ctx.area ? `Wait is this ${ctx.area}? Google Maps told me to walk through a wall.` : 'Bro I’m totally lost on this hill.',
    },
    {
      speaker: 'Drinks Auntie',
      text: (ctx) =>
        ctx.area ? `${ctx.area} crowd coming! Walk properly lah, don’t knock people.` : 'Afternoon crowd here super packed hor.',
    },
  ],
  pet_cat: [
    {
      speaker: 'You',
      text: (ctx) => (ctx.name ? `Good kitty ${ctx.name}. Instant +100 morale boost.` : 'Good campus kitty. Stress instantly gone.'),
    },
    {
      speaker: 'Blur Freshie',
      text: (ctx) => (ctx.name ? `OMG you found ${ctx.name}!! Best part of NUS tuition fees.` : 'Campus cats single-handedly carrying my mental health.'),
    },
    {
      speaker: 'Bro',
      text: (ctx) => (ctx.name ? `${ctx.name} chilling harder than a Year 4 on S/U.` : 'That cat owns the whole building, we just pay tuition.'),
    },
    {
      speaker: 'PGP Cat',
      text: (ctx) => (ctx.name ? `${ctx.name} approves. Keep scratching behind the ears, human.` : 'Acceptable chin scratches. You may pass.'),
    },
    {
      speaker: 'SOC Senior',
      text: (ctx) => (ctx.name ? `Petted ${ctx.name} for luck before midterm. Guaranteed A+ now.` : 'Petting a campus cat adds +0.3 to CAP, scientifically proven.'),
    },
  ],
  big_air: [
    { speaker: 'Bro', text: 'WAH AIRTIME SIA!! You trying to land on UTown roof or what?!' },
    { speaker: 'Blur Freshie', text: 'BRO IS FLYING!! SOMEBODY RECORD THIS FOR TIKTOK!' },
    { speaker: 'Prof', text: 'Impressive parabolic trajectory! Please bend your knees on impact.' },
    { speaker: 'You', text: 'Cleared half of Kent Ridge in one jump. Ez.' },
    { speaker: 'SOC Senior', text: 'Higher than the CS1101S bell curve right there.' },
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
