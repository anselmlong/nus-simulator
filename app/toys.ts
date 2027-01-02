import './toys.css';
import * as THREE from 'three';
import type { AreaEntry } from '../map/shared/format.ts';
import { sfx } from './audio.ts';
import { BUS_ROUTES } from './bus-routes.ts';
import type { RidePose } from './buses.ts';
import type { CampusCats, NearbyCat } from './cats.ts';
import { DANCE_BPS, type Character, type Emote } from './character.ts';
import type { Controls } from './controls.ts';
import * as M from '../map/engine/materials.ts';
import { emoteSpeed } from './multiplayer.ts';
import { CANTEENS, GRADUATE_AT, Passport, TRICKS, type Canteen, type Trick } from './passport.ts';
import { capGeometry, cartGeometry, Chickens, packetMesh, Puffs, setInstance, type Scare } from './props.ts';
import { CampusSound } from './sound.ts';
import { readStats, strings, writeStats } from './stats.ts';
import type { Landing } from './stunts.ts';
import type { Walk } from '../map/engine/walk.ts';

const PACKETS = 12;
const TOSS = 0.45;
const FOV = 57;
const CONFETTI = [0xff6b35, 0xf7ebd9, 0x2f7f5f, 0xf2b632, 0x3f7fc4];
const FLAME = [0xff7a1a, 0xffc23a, 0xe0301c];
const EMOTES = ['wave', 'dance', 'sit'] as const;
const EMOTE_TIME = [0, 2.6, 8, Infinity];
const PRAISE = { nice: 'CLEAN!', sick: 'SICK!', legendary: 'LEGENDARY!' };

const FOOD = {
  kopi: { label: 'Drink kopi', boost: 1.9, time: 12, buzz: 1, fov: 13, says: 'Kopi kicks in. Go go go!' },
  mala: { label: 'Eat mala', boost: 2.3, time: 8, buzz: 0.45, fov: 18, says: 'Mala heat kicking in — speed boost!' },
} as const;
type Food = keyof typeof FOOD;

const LESSONS = ['move', 'bike', 'pet', 'bus'] as const;

interface Packet {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Seconds in the air so far, and where it left the hand. */
  t: number;
  from: { x: number; y: number; z: number };
}

interface Deps {
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  walk: Walk;
  ctl: Controls;
  cats: CampusCats;
  character: Character;
  areas: AreaEntry[];
  phone: boolean;
  toast: (msg: string, ms?: number) => void;
  /** Ask for a frame. */
  wake: () => void;
}

const svg = (body: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ARROW = svg('<path d="M10 17V3.5M4.5 9L10 3.5 15.5 9"/>'),
  TICK = svg('<path d="M4 10.5l4 4 8-9"/>', 18);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.id = id;
  e.innerHTML = html;
  return e;
}

/** Everything playful on foot and on the bike: food, tissue packets, emotes, stunts, chickens, the passport and sound. */
export class Toys {
  readonly sound: CampusSound;
  readonly passport: Passport;
  readonly chickens: Chickens;
  /** Something of ours is moving and needs frames. */
  busy = false;
  /** What the action button would do here, or ''. */
  prompt = '';
  /** Fired when a clean bike stunt landing is awarded. */
  onStunt?: (tier: 'nice' | 'sick' | 'legendary', height: number) => void;
  private d: Deps;
  private group = new THREE.Group();
  private puffs = new Puffs();
  private packets: Packet[] = [];
  private packetMesh = packetMesh(PACKETS);
  private carts: { c: Canteen; mesh: THREE.Mesh; y: number }[] = [];
  private cap: THREE.Mesh | null = null;
  private food: Food | null = null;
  private foodLeft = 0;
  private offer: { food: Food; at: Canteen } | null = null;
  private emoteLeft = 0;
  private beat = 0;
  private loud = false;
  private flameDue = 0;
  private slow = 0;
  private hidden = false;
  private lesson: number;
  private walked = 0;
  private lessonAge = 0;
  private hadBike = false;
  private hadRide = false;
  private hadPet = false;
  private scare: Scare = { x: 0, y: 0, z: 0, heading: 0, speed: 0, dancing: false, sitting: false, loud: false };

  private goal = el('button', 'goal', `${ARROW}<span id="goal-name"></span><span id="goal-far"></span>`);
  private goalArrow = this.goal.querySelector('svg')!;
  private goalName = this.goal.querySelector<HTMLElement>('#goal-name')!;
  private goalFar = this.goal.querySelector<HTMLElement>('#goal-far')!;
  private target: { x: number; z: number } | null = null;
  private shown = { name: '', metres: 0, turn: 0 };
  private bar = document.querySelector<HTMLDivElement>('#toy-bar')!;
  private mute = el('button', 'mute-btn', svg('<path d="M3 7.5v5h3.2L11 16.5v-13L6.2 7.5z"/><path class="waves" d="M14 7.5a4 4 0 0 1 0 5M16 5a8 8 0 0 1 0 10"/><path class="cross" d="M14.2 8l4 4M18.2 8l-4 4"/>'));
  private trayBtn = el('button', 'toy-btn', svg('<circle cx="10" cy="10" r="7.2"/><path d="M7.3 7.8v.2M12.7 7.8v.2M6.6 11.8a4 4 0 0 0 6.8 0"/>'));
  private tray = el('div', 'toy-tray');
  private book = el('section', 'passport');
  private card = el('div', 'card', '<b></b><span></span>');
  private cardTimers = [0, 0];

  constructor(d: Deps) {
    this.d = d;
    this.sound = new CampusSound(d.ctl, d.walk, d.character);
    this.passport = new Passport(d.areas, () => d.cats.residents);
    this.chickens = new Chickens(d.walk, this.puffs);
    this.chickens.onCluck = (alarm) => sfx.playCluck(alarm);
    d.scene.add(this.group);
    this.group.add(this.puffs.mesh, this.packetMesh, this.chickens.mesh);

    const geo = cartGeometry();
    for (const c of CANTEENS) {
      const mesh = new THREE.Mesh(geo, M.character);
      mesh.rotation.y = -c.cart.yaw;
      mesh.visible = false;
      this.group.add(mesh);
      this.carts.push({ c, mesh, y: NaN });
    }
    const s = readStats();
    for (const p of Array.isArray(s.chopes) ? s.chopes.slice(-PACKETS) : [])
      if (Array.isArray(p) && p.length === 4 && p.every(Number.isFinite)) this.packets.push({ x: p[0], y: p[1], z: p[2], yaw: p[3], t: TOSS, from: { x: p[0], y: p[1], z: p[2] } });
    this.drawPackets();
    this.hadPet = d.cats.residents.some((r) => r.met);
    this.lesson = s.lessons === true ? LESSONS.length : 0;
    if (this.passport.graduated) this.wearCap();

    d.character.trick = d.ctl.stunt;
    d.ctl.stunt.onLand = (l) => this.landed(l);
    d.ctl.onJump = () => {
      this.emote(0);
      this.sound.cue();
      sfx.playJump(d.ctl.biking);
    };
    d.ctl.onLand = (impact) => {
      if (impact > 1.5) sfx.playLand(impact);
      if (impact > 6.5) {
        this.loud = true;
        this.puffs.burst(d.ctl.pos.x, d.ctl.feet + 0.1, d.ctl.pos.z, 8, 1.6, 0.09, [0xc9bda6, 0xa99f8c]);
      }
    };
    d.cats.onPet = (id, first) => {
      this.hadPet = true;
      this.sound.call(id);
      if (first) this.puffs.burst(d.ctl.pos.x, d.ctl.feet + 1.4, d.ctl.pos.z, 14, 2.2, 0.06, CONFETTI);
    };
    window.addEventListener('nus:bell', () => {
      this.sound.cue();
      this.loud = true;
    });
    this.buildHud();
  }

  // --- For the page -----------------------------------------------------------------------------------------------

  /** Call once a frame after the player, cats and buses have moved. `ride` is the bus being ridden, if any. */
  update(dt: number, ride: RidePose | null, nearbyCat: NearbyCat | null) {
    const { ctl, character } = this.d,
      onFoot = ctl.mode === 'walk' && !ride,
      speed = ctl.actualVel.length();
    this.sound.greet(nearbyCat?.id ?? '');
    this.sound.update(dt, ride);

    if (character.emote) {
      this.emoteLeft -= dt;
      if (this.emoteLeft <= 0 || !onFoot || ctl.biking || ctl.moveDir.lengthSq() > 0) this.emote(0);
      else if (character.emote === 2 && (this.beat -= dt) <= 0) {
        this.beat = 2 / DANCE_BPS;
        sfx.playEmote('dance');
      }
    }

    let busy = this.eat(dt, onFoot, speed);
    if (onFoot) this.bump();

    const s = this.scare;
    s.x = ctl.pos.x;
    s.y = ctl.feet;
    s.z = ctl.pos.z;
    s.heading = ctl.moveDir.lengthSq() ? Math.atan2(ctl.moveDir.x, -ctl.moveDir.y) : ctl.yaw;
    s.speed = ctl.mode === 'fly' ? 0 : ride ? ride.speed : speed;
    s.dancing = character.emote === 2;
    s.sitting = character.emote === 3;
    s.loud = this.loud;
    this.loud = false;
    if (this.chickens.update(dt, s)) busy = true;
    if (s.dancing && this.chickens.flock.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 13)) this.did('chickens');

    const last = this.packets[this.packets.length - 1];
    if (last && last.t < TOSS) {
      last.t += dt;
      this.drawPackets();
      busy = true;
      if (last.t >= TOSS) sfx.playChope();
    }
    if (this.puffs.update(dt)) busy = true;
    this.busy = busy;

    this.slow += dt;
    if (this.slow >= 0.25) {
      this.slow = 0;
      this.lookAround(ride);
    }
    if (onFoot || ride) this.walked += s.speed * dt;
    this.teach(dt, ride);
    this.point();
  }

  /** The action button or E. Returns true when it did something. */
  interact(): boolean {
    const o = this.offer;
    if (!o) return false;
    const f = FOOD[o.food];
    this.food = o.food;
    this.foodLeft = f.time;
    this.emote(0);
    this.sound.cue();
    if (o.food === 'kopi') sfx.playKopiBoost();
    else sfx.playSizzle();
    this.d.toast(f.says, 2200);
    const ate = new Set([...strings(readStats().makan), o.at.id]);
    writeStats({ makan: [...ate] });
    if (CANTEENS.every((c) => ate.has(c.id))) this.did('makan');
    this.d.wake();
    return true;
  }

  /** What to send other players as our speed: standing emotes travel in it. */
  netSpeed(speed: number): number {
    return this.d.character.emote ? emoteSpeed(this.d.character.emote) : speed < 0.05 ? 0 : speed;
  }

  /** While driving a bus: hide our buttons except sound, drop our keys except M, and leave the engine sound to the driver. */
  setDriving(on: boolean) {
    this.hidden = on;
    this.sound.busTaken = on;
    if (on) {
      this.openTray(false);
      this.openBook(false);
      this.emote(0);
    }
    document.body.classList.toggle('toys-off', on);
  }
  /** Something loud happened here: chickens run. */
  startle() {
    this.loud = true;
  }
  togglePassport() {
    this.openBook(this.book.hidden);
  }
  /** For clean captures of the campus. */
  hide() {
    this.setDriving(true);
    document.body.classList.add('capturing');
    this.group.visible = false;
  }

  // --- Toys -------------------------------------------------------------------------------------------------------

  emote(e: Emote) {
    const { character, ctl } = this.d;
    if (character.emote === e) return;
    if (e && (ctl.mode !== 'walk' || ctl.riding || ctl.biking || !ctl.grounded || this.hidden)) return;
    character.emote = e;
    if (!e) return;
    this.emoteLeft = EMOTE_TIME[e];
    this.beat = 0;
    ctl.setCamMode('third');
    if (e !== 2) sfx.playEmote(EMOTES[e - 1]);
    this.sound.cue();
    this.d.wake();
  }

  /** Toss a tissue packet on the ground in front. */
  chope() {
    const { ctl, walk, character } = this.d;
    if (ctl.mode !== 'walk' || ctl.riding || this.hidden || !walk.loaded(ctl.pos.x, ctl.pos.z)) return;
    const a = ctl.camMode === 'third' ? character.facing : ctl.yaw,
      r = walk.move(ctl.pos.x, ctl.pos.z, ctl.pos.x + Math.sin(a) * 1.3, ctl.pos.z - Math.cos(a) * 1.3, ctl.feet),
      y = walk.surfaceBelow(r.x, r.z, Math.max(r.y, ctl.feet) + 0.3) ?? ctl.feet;
    if (this.packets.length >= PACKETS) this.packets.shift();
    this.packets.push({ x: r.x, y, z: r.z, yaw: -a + (Math.random() - 0.5), t: 0, from: { x: ctl.pos.x, y: ctl.feet + 1.1, z: ctl.pos.z } });
    writeStats({ chopes: this.packets.map((p) => [p.x, p.y, p.z, p.yaw].map((n) => Math.round(n * 100) / 100)) });
    this.sound.cue();
    const at = CANTEENS.find((c) => Math.hypot(c.x - r.x, c.z - r.z) < 34);
    if (!at || !this.did('chope')) this.d.toast(at ? `Seat at ${at.name} choped` : 'Choped!', 1500);
    this.d.wake();
  }
  private drawPackets() {
    this.packets.forEach((p, i) => {
      const k = Math.min(1, p.t / TOSS),
        spin = (1 - k) * 9;
      setInstance(
        this.packetMesh,
        i,
        p.from.x + (p.x - p.from.x) * k,
        p.from.y + (p.y - p.from.y) * k + Math.sin(k * Math.PI) * 0.45,
        p.from.z + (p.z - p.from.z) * k,
        p.yaw + spin,
        spin,
        0,
        1.5,
      );
    });
    this.packetMesh.count = this.packets.length;
    this.packetMesh.instanceMatrix.needsUpdate = true;
    this.packetMesh.visible = this.packets.length > 0;
  }

  /** Food in effect: speed, a swollen shaking head, a wide lens, and flames for mala. */
  private eat(dt: number, onFoot: boolean, speed: number): boolean {
    const { ctl, character, cam } = this.d;
    if (this.food && ((this.foodLeft -= dt) <= 0 || !onFoot)) this.food = null;
    const f = this.food ? FOOD[this.food] : null,
      ease = 1 - Math.exp(-dt * 6),
      fov = FOV + (f && speed > 1 ? f.fov : 0);
    ctl.boost = f ? f.boost : 1;
    character.buzz += ((f ? f.buzz : 0) - character.buzz) * ease;
    if (!f && character.buzz < 0.02) character.buzz = 0;
    if (Math.abs(cam.fov - fov) > 0.02) {
      cam.fov += (fov - cam.fov) * ease;
      if (Math.abs(cam.fov - fov) <= 0.02) cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (this.food === 'mala' && ctl.showCharacter && (this.flameDue -= dt) <= 0) {
      this.flameDue = 0.045;
      const a = character.facing,
        sx = Math.sin(a),
        cz = -Math.cos(a),
        j = () => (Math.random() - 0.5) * 0.9;
      this.puffs.emit(ctl.pos.x + sx * 0.25, ctl.feet + 1.62, ctl.pos.z + cz * 0.25, ctl.actualVel.x + sx * 3.4 + j(), 0.9 + j(), ctl.actualVel.y + cz * 3.4 + j(), 0.42, 0.17, -3, FLAME[(Math.random() * 3) | 0]);
    }
    return character.buzz > 0 || cam.fov !== fov;
  }

  /** Carts are solid: ease the player back out. */
  private bump() {
    const { ctl, walk } = this.d;
    for (const { c, mesh, y } of this.carts) {
      if (!mesh.visible || Math.abs(ctl.feet - y) > 2) continue;
      const cos = Math.cos(c.cart.yaw),
        sin = Math.sin(c.cart.yaw),
        dx = ctl.pos.x - c.cart.x,
        dz = ctl.pos.z - c.cart.z,
        u = dx * cos + dz * sin,
        v = -dx * sin + dz * cos,
        ou = 1.85 - Math.abs(u),
        ov = 0.95 - Math.abs(v);
      if (ou <= 0 || ov <= 0) continue;
      const pu = ou < ov ? (Math.sign(u) || 1) * ou : 0,
        pv = ou < ov ? 0 : (Math.sign(v) || 1) * ov,
        r = walk.move(ctl.pos.x, ctl.pos.z, ctl.pos.x + pu * cos - pv * sin, ctl.pos.z + pu * sin + pv * cos, ctl.feet);
      ctl.pos.x = r.x;
      ctl.pos.z = r.z;
    }
  }

  private landed(l: Landing) {
    const { ctl } = this.d;
    this.sound.cue();
    if (!l.clean) {
      sfx.playWobble();
      this.loud = true;
      this.d.toast('Aiyo, wobbly!', 1400);
      return;
    }
    sfx.playStuntChime(l.tier);
    this.puffs.burst(ctl.pos.x, ctl.feet + 0.6, ctl.pos.z, l.tier === 'nice' ? 8 : 18, 2.6, 0.07, CONFETTI);
    const best = Number(readStats().bestStunt) || 0,
      record = l.score > best;
    if (record) writeStats({ bestStunt: l.score });
    this.stamp(PRAISE[l.tier], `${l.score} points${record && best ? ', your best' : ''}`, 1500);
    this.onStunt?.(l.tier, l.air);
    this.did('stunt', true);
    if (l.spins > 0) this.did('spin', true);
    if (l.spins > 1) this.did('double', true);
    if (l.air >= 1.2) this.did('hang', true);
  }

  /** Tick something off. Says so unless a bigger message is already up. */
  private did(t: Trick, quiet = false): boolean {
    if (!this.passport.complete(t)) return false;
    if (quiet) this.d.toast(`Passport: ${TRICKS[t][0]}`, 2600);
    else this.celebrate(TRICKS[t][0], 'Added to your passport');
    this.fillBook();
    return true;
  }

  private celebrate(title: string, sub: string) {
    const { ctl } = this.d;
    this.sound.cue();
    sfx.playStamp();
    sfx.playStuntChime('sick');
    this.puffs.burst(ctl.pos.x, ctl.pos.y + 0.5, ctl.pos.z, 30, 3.2, 0.08, CONFETTI);
    this.stamp(title, sub, 2400);
    this.d.wake();
  }

  private wearCap() {
    if (this.cap) return;
    this.cap = new THREE.Mesh(capGeometry(), M.character);
    this.cap.position.y = 0.23;
    this.d.character.head.add(this.cap);
  }

  /** Four times a second: carts in range, food on offer, places reached, where to next. */
  private lookAround(ride: RidePose | null) {
    const { ctl, walk } = this.d,
      { x, z } = ctl.pos;
    this.offer = null;
    for (const cart of this.carts) {
      const { x: cx, z: cz, near, yaw } = cart.c.cart,
        far = Math.hypot(cx - x, cz - z);
      if (Number.isNaN(cart.y) && walk.loaded(cx, cz)) {
        cart.y = walk.surfaceBelow(cx, cz, near + 1) ?? near;
        cart.mesh.position.set(cx, cart.y, cz);
      }
      const show = far < 170 && !Number.isNaN(cart.y);
      if (cart.mesh.visible !== show) {
        cart.mesh.visible = show;
        this.d.wake();
      }
      if (far < 3.4 && Math.abs(ctl.feet - cart.y) < 1.5 && ctl.mode === 'walk' && !ride)
        this.offer = { food: (x - cx) * Math.cos(yaw) + (z - cz) * Math.sin(yaw) < 0 ? 'kopi' : 'mala', at: cart.c };
    }
    this.prompt = this.offer ? FOOD[this.offer.food].label : '';

    this.aim();
    const hit = this.walked > 2 && walk.loaded(x, z) ? this.passport.visit(x, z, ctl.mode === 'walk') : null;
    if (!hit) return;
    const n = this.passport.found.size;
    if (n === GRADUATE_AT) {
      this.wearCap();
      this.celebrate('You graduated!', `${n} places found`);
    } else this.celebrate(hit.name, `${n} of ${this.passport.places.length} places found`);
    this.fillBook();
  }

  // --- First minute ------------------------------------------------------------------------------------------------

  private teach(dt: number, ride: RidePose | null) {
    if (this.lesson >= LESSONS.length) return;
    const { ctl } = this.d;
    if (ctl.biking) this.hadBike = true;
    if (ride) this.hadRide = true;
    this.lessonAge += dt;
    const from = this.lesson,
      done = { move: this.walked > 6, bike: this.hadBike, pet: this.hadPet, bus: this.hadRide };
    // Three minutes on one step is long enough: the player has other plans.
    while (this.lesson < LESSONS.length && (done[LESSONS[this.lesson]] || this.lessonAge > 180)) {
      this.lesson++;
      this.lessonAge = 0;
    }
    if (this.lesson === from) return;
    this.aim();
    this.sound.cue();
    if (this.lesson < LESSONS.length) sfx.playToastChime('good');
    else {
      writeStats({ lessons: true });
      this.celebrate('Orientation done', 'Now go explore');
    }
  }

  /** Choose what the top-left button names and points at. Four times a second, or when a lesson ends. */
  private aim() {
    const { ctl, phone } = this.d,
      { x, z } = ctl.pos,
      step = LESSONS[this.lesson],
      nearest = <T extends { x: number; z: number }>(all: readonly T[]) => all.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    let name: string;
    this.target = null;
    if (step === 'move') name = phone ? 'Left stick moves & steers · swipe to look' : 'WASD to walk, click to look';
    else if (step === 'bike') name = phone ? 'Open the menu and tap Bike' : 'Press B to ride a bike';
    else if (step === 'pet') {
      const r = nearest(this.passport.list());
      name = phone ? `Pet ${r.name}` : `Press E to pet ${r.name}`;
      this.target = r;
    } else if (step === 'bus') {
      name = phone ? 'Board a bus at the stop' : 'Press E to board a bus at the stop';
      this.target = nearest(BUS_ROUTES.flatMap((r) => r.stops));
    } else {
      this.target = this.passport.next(x, z);
      name = (this.target as { name: string } | null)?.name ?? 'Campus passport';
    }
    if (name === this.shown.name) return;
    this.shown.name = name;
    this.goalName.textContent = name;
    this.goal.classList.toggle('lesson', this.lesson < LESSONS.length);
  }

  /** Turn the arrow. Writes to the page only what changed. */
  private point() {
    const { ctl } = this.d,
      { x, z } = ctl.pos,
      to = this.target,
      was = this.shown,
      far = to ? Math.hypot(to.x - x, to.z - z) : 0,
      metres = to ? (far < 95 ? Math.max(5, Math.round(far / 5) * 5) : Math.round(far / 10) * 10) : 0,
      turn = to ? Math.round((Math.atan2(to.x - x, z - to.z) - ctl.yaw) / 0.1309) * 7.5 : NaN;
    if (metres !== was.metres) {
      was.metres = metres;
      this.goalFar.textContent = metres ? `${metres} m` : '';
    }
    if (!Object.is(turn, was.turn)) {
      was.turn = turn;
      this.goalArrow.style.display = to ? '' : 'none';
      this.goalArrow.style.transform = `rotate(${turn}deg)`;
    }
  }

  // --- Page furniture ------------------------------------------------------------------------------------------------

  private stamp(title: string, sub: string, ms: number) {
    if (this.hidden) {
      // The driver's panel has the middle of the screen.
      this.d.toast(`${title}: ${sub}`, ms);
      return;
    }
    const [b, s] = this.card.children;
    b.textContent = title;
    s.textContent = sub;
    this.card.hidden = false;
    this.card.classList.remove('gone', 'thump');
    void this.card.offsetWidth;
    this.card.classList.add('thump');
    this.cardTimers.forEach((t) => window.clearTimeout(t));
    this.cardTimers = [
      window.setTimeout(() => this.card.classList.add('gone'), ms),
      window.setTimeout(() => (this.card.hidden = true), ms + 280),
    ];
  }

  private buildHud() {
    for (const e of [this.goal, this.book, this.card]) e.dataset.ui = '';
    for (const b of [this.goal, this.mute, this.trayBtn]) b.type = 'button';
    this.goal.title = 'Campus passport (P)';
    this.goal.setAttribute('aria-controls', 'passport');
    this.goal.addEventListener('click', () => {
      this.openBook(this.book.hidden);
      this.goal.blur();
    });
    this.mute.title = 'Sound (N)';
    this.mute.setAttribute('aria-label', 'Mute sound');
    this.mute.setAttribute('aria-pressed', String(sfx.muted));
    this.mute.addEventListener('click', () => {
      this.toggleMute();
      this.mute.blur();
    });
    this.mute.dataset.label = 'Sound';
    this.trayBtn.dataset.label = 'Waves and dances';
    this.trayBtn.title = 'Emotes and tissue';
    this.trayBtn.setAttribute('aria-label', 'Emotes and tissue');
    this.trayBtn.addEventListener('click', () => {
      this.openTray(this.tray.hidden);
      this.trayBtn.blur();
    });
    const actions: [string, string, () => void][] = [
      ['Wave', '6', () => this.emote(1)],
      ['Dance', '7', () => this.emote(2)],
      ['Sit', '8', () => this.emote(3)],
      ['Chope', 'T', () => this.chope()],
    ];
    for (const [name, key, run] of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `${name}<kbd>${key}</kbd>`;
      b.addEventListener('click', () => {
        this.openTray(false);
        run();
      });
      this.tray.append(b);
    }
    this.openTray(false);
    this.bar.append(this.trayBtn, this.mute, this.tray);
    this.book.hidden = this.card.hidden = true;
    this.book.setAttribute('aria-label', 'Campus passport');
    this.card.setAttribute('role', 'status');
    document.querySelector('#where')!.append(this.goal);
    document.body.append(this.book, this.card);

    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.d.ctl.paused || t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyN') this.toggleMute();
      if (this.hidden) return;
      if (e.code === 'KeyT') this.chope();
      else if (e.code === 'KeyP') this.openBook(this.book.hidden);
      else if (e.code === 'Escape') this.openBook(false);
      else {
        const n = ['Digit6', 'Digit7', 'Digit8'].indexOf(e.code);
        if (n >= 0) this.emote((n + 1) as Emote);
      }
    });
    window.addEventListener('pointerdown', (e) => {
      if (!(e.target instanceof Node)) return;
      if (!this.bar.contains(e.target)) this.openTray(false);
      if (!this.book.contains(e.target) && !(e.target instanceof Element && e.target.closest('#goal, #track'))) this.openBook(false);
    });
  }

  private toggleMute() {
    this.mute.setAttribute('aria-pressed', String(sfx.toggleMute()));
  }
  private openTray(open: boolean) {
    this.tray.hidden = !open;
    this.trayBtn.setAttribute('aria-expanded', String(open));
  }
  private openBook(open: boolean) {
    if (open !== this.book.hidden) return;
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.book.hidden = false;
      this.fillBook();
    } else this.book.hidden = true;
    this.goal.setAttribute('aria-expanded', String(open));
  }

  /** Rebuild the passport's rows. Only while it is open. */
  private fillBook() {
    if (this.book.hidden) return;
    const { passport: p } = this,
      open = new Set([...this.book.querySelectorAll('details[open]')].map((e) => (e as HTMLElement).dataset.part)),
      scroll = this.book.scrollTop,
      residents = p.list();
    this.book.replaceChildren();
    const head = document.createElement('header'),
      title = document.createElement('h2'),
      close = document.createElement('button'),
      note = document.createElement('p');
    title.textContent = 'Campus passport';
    close.type = 'button';
    close.setAttribute('aria-label', 'Close passport');
    close.innerHTML = svg('<path d="M5 5l10 10M15 5L5 15"/>', 18);
    close.addEventListener('click', () => this.openBook(false));
    head.append(title, close);
    note.textContent = p.graduated ? 'Walk, ride or take the bus. Jumping there does not count.' : `Find ${GRADUATE_AT} places to graduate. Walk, ride or take the bus.`;
    this.book.append(head, note);

    const part = (name: string, rows: { id?: string; name: string; sub: string; got: boolean }[]) => {
      const d = document.createElement('details'),
        s = document.createElement('summary'),
        n = document.createElement('span'),
        ul = document.createElement('ul');
      d.dataset.part = name;
      d.open = open.has(name);
      n.textContent = `${rows.filter((r) => r.got).length} of ${rows.length}`;
      s.append(name, n);
      for (const r of [...rows].sort((a, b) => Number(a.got) - Number(b.got))) {
        const li = document.createElement('li'),
          row = document.createElement(r.id && !r.got ? 'button' : 'div'),
          label = document.createElement('span'),
          sub = document.createElement('small');
        row.className = r.got ? 'stamp-row got' : 'stamp-row';
        label.textContent = r.name;
        sub.textContent = r.got ? '' : r.sub;
        row.append(label, sub);
        if (r.got) sub.innerHTML = TICK;
        else if (r.id) {
          row.title = 'Point me there';
          row.addEventListener('click', () => {
            p.pinned = r.id!;
            this.openBook(false);
            this.d.wake();
          });
        }
        li.append(row);
        ul.append(li);
      }
      d.append(s, ul);
      this.book.append(d);
    };
    const { x, z } = this.d.ctl.pos,
      far = (t: { x: number; z: number }) => `${Math.round(Math.hypot(t.x - x, t.z - z) / 10) * 10} m`;
    part('Places', p.places.map((q) => ({ id: q.id, name: q.name, sub: far(q), got: p.found.has(q.id) })));
    part('Cats and dog', residents.map((r) => ({ id: r.id, name: r.name, sub: r.spot, got: r.met })));
    part('Things to try', (Object.keys(TRICKS) as Trick[]).map((t) => ({ name: TRICKS[t][0], sub: TRICKS[t][1], got: p.done.has(t) })));
    this.book.scrollTop = scroll;
  }
}
