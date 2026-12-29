/** Take the wheel of a shuttle bus: input, chase camera, and a shift of four stops with points for how well it went. */
import * as THREE from 'three';
import { sfx } from './audio.ts';
import { ChaseCamera } from './bus-camera.ts';
import { BusGuide, OFF_ROUTE } from './bus-guide.ts';
import { BusHud, type PanelState } from './bus-hud.ts';
import { LINES, type Moment } from './bus-lines.ts';
import { BusMarks } from './bus-marks.ts';
import { BusBody, type DriveInput } from './bus-physics.ts';
import type { CampusBuses } from './buses.ts';
import type { Controls } from './controls.ts';
import { readStats, writeStats } from './stats.ts';
import type { Walk } from './walk.ts';

const STOPS = 4,
  /** How far from the mark the doors still open: along the road, across it, and in radians. */
  BAY = { along: 7, side: 3, turn: 0.45 },
  PARKING = 50,
  SMOOTH = 30,
  TIME = 20,
  REACH = 7,
  BOARD_EVERY = 0.6;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

interface Shift {
  /** Stops served or missed so far. */
  done: number;
  parking: number;
  ride: number;
  time: number;
}

interface Deps {
  scene: THREE.Scene;
  walk: Walk;
  buses: CampusBuses;
  controls: Controls;
  phone: boolean;
  /** Whether the player is free to take a bus now. */
  canDrive(): boolean;
  /** The player sat down at the wheel, so put away what walking uses. */
  onEnter(): void;
  /** The player wants out: step off the bus and call stop(). */
  leave(): void;
  /** The horn went. */
  onHorn(): void;
}

export class BusDriver {
  /** Set by tests to steer without keys. */
  auto: DriveInput | null = null;
  readonly body: BusBody;
  private readonly chase: ChaseCamera;
  guide: BusGuide | null = null;
  shift: Shift | null = null;
  /** The stop the driver is heading for, as an index into the route. */
  next = 0;
  doors = false;
  private marks: BusMarks | null = null;
  private readonly hud: BusHud;
  private readonly d: Deps;
  private readonly input: DriveInput = { throttle: 0, steer: 0, floored: false, handbrake: false };
  private pedalHeld = false;
  private throttle = 0;
  private wheel = 0;

  private comfort = 100;
  private legTime = 0;
  private legPar = 60;
  private toBoard = 0;
  private boardTimer = 0;
  private stuckFor = 0;
  private lostFor = 0;
  private quietFor = 0;
  private offerTimer = 0;
  private panelTimer = 0;
  private squealAt = 0;
  private horns = 0;
  /** Lines heard lately, so that nobody repeats themselves. */
  private readonly heard: string[] = [];
  private clock = 0;

  private camYaw = 0;
  private lookYaw = 0;
  private setYaw = 0;
  private setPitch = 0;
  private lookIdle = 0;
  private shake = 0;
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly spot = { x: 0, z: 0, dx: 0, dz: 0 };
  /** The road surface where the bus is along its route, so that under a bridge the way back is still onto the bridge. */
  private readonly road = { at: 0, y: 0 };
  /** The bus against the next bay: metres past the mark, metres left of it, radians off. */
  private readonly bay = { along: 0, left: 0, turn: 0 };
  private readonly state: PanelState = { turn: null, title: '', far: '', kmh: 0, stop: '', points: '', ride: null };

  constructor(d: Deps) {
    this.d = d;
    this.body = new BusBody(d.walk);
    this.chase = new ChaseCamera(d.walk);
    this.hud = new BusHud(d.phone);
    this.hud.onOffer = () => this.take();
    this.hud.onShift = () => this.startShift();
    this.hud.onFree = () => this.freeDrive();
    this.hud.onRecover = () => this.recover();
    this.hud.onHorn = (silly) => this.horn(silly);
    this.hud.onPedal = (held) => {
      if (held) this.tryDoors();
      this.pedalHeld = held;
      d.controls.onActivity?.();
    };
    window.addEventListener('keydown', this.key);
  }

  get active(): boolean {
    return this.guide !== null;
  }

  private readonly key = (e: KeyboardEvent) => {
    const t = e.target;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.d.controls.paused) return;
    if (
      t instanceof HTMLElement &&
      (t.isContentEditable || t.matches('input, textarea') || (t.matches('button') && e.code === 'Space'))
    )
      return;
    if (e.code === 'KeyF') {
      if (this.active) this.d.leave();
      else this.take();
    } else if (!this.active) return;
    else if (e.code === 'KeyH') this.horn(false);
    else if (e.code === 'KeyJ') this.horn(true);
    else if (e.code === 'KeyR') this.recover();
    else if (e.code === 'KeyN') this.shift ? this.freeDrive() : this.startShift();
    else if (e.code === 'Space') this.tryDoors();
    else return;
    e.preventDefault();
  };

  /** Take the wheel of the bus the player rides in, or the nearest one. */
  take(): boolean {
    const { buses, controls, walk } = this.d;
    if (this.active || !this.d.canDrive()) return false;
    const id = buses.ridingBusId ?? buses.getNearest(controls.pos, REACH, true)?.id;
    if (!id || !walk.loaded(controls.pos.x, controls.pos.z)) return false;
    const fromTimetable = !buses.isStanding(id),
      bus = buses.drive(id);
    if (!bus) return false;
    this.d.onEnter();
    const guide = (this.guide = new BusGuide(bus.route)),
      { body } = this;
    guide.join(bus.x, bus.z, bus.yaw);
    body.others.length = 0;
    body.place(bus.x, bus.y, bus.z, bus.yaw, Math.min(bus.speed, 5));
    guide.point(guide.at, this.spot);
    this.road.at = guide.at;
    this.road.y = walk.surfaceBelow(this.spot.x, this.spot.z, body.y + 3) ?? body.y;
    // The timetable runs down the middle of the road and through some walls. A driver starts in the lane.
    if (
      body.probe() > 0.05 ||
      (fromTimetable &&
        (guide.away > 3 ||
          Math.abs(wrap(bus.yaw - this.laneYaw())) > 0.4 ||
          walk.isInsideBuilding(bus.x, bus.z, bus.y)))
    )
      this.toLane();
    this.throttle = this.wheel = 0;
    this.camYaw = this.setYaw = controls.yaw = body.yaw;
    this.setPitch = controls.pitch = -0.14;
    this.lookYaw = this.shake = 0;
    this.chase.place(body.y);
    this.quietFor = this.stuckFor = this.lostFor = this.horns = 0;
    this.marks = new BusMarks(walk);
    this.d.scene.add(this.marks.group);
    this.hud.setOffer(null);
    this.hud.setDriving(true);
    sfx.playBusDoor(false);
    this.startShift();
    if (readStats().busHint !== true) {
      writeStats({ busHint: true });
      this.hud.shout(
        this.d.phone ? 'Joystick drives. Follow the arrows.' : 'WASD to drive, Space to brake, H for horn',
        6000,
      );
    }
    return true;
  }

  /** Let go of the wheel. The bus itself is left to CampusBuses.alight(). */
  stop() {
    if (!this.active) return;
    this.guide = null;
    this.shift = null;
    this.doors = this.pedalHeld = false;
    this.auto = null;
    this.body.others.length = 0;
    this.marks?.dispose();
    this.marks = null;
    this.hud.setDriving(false);
    sfx.updateBusEngine(false, 0, 0);
    sfx.playBusDoor(true);
  }

  dispose() {
    this.stop();
    window.removeEventListener('keydown', this.key);
    this.hud.dispose();
  }

  startShift() {
    const g = this.guide;
    if (!g) return;
    this.hud.closeCard();
    this.shift = { done: 0, parking: 0, ride: 0, time: 0 };
    g.join(this.body.x, this.body.z, this.body.yaw);
    // The first stop is far enough on to get going.
    let best = Infinity;
    g.stops.forEach((s, i) => {
      const far = g.ahead(g.at, s);
      if (far > 60 && far < best) {
        best = far;
        this.next = i;
      }
    });
    this.toward(this.next);
    sfx.playRadioBeep();
    this.say('start');
  }

  freeDrive() {
    this.hud.closeCard();
    this.shift = null;
    this.doors = false;
    this.toBoard = 0;
    if (this.marks) this.marks.group.visible = false;
  }

  /** Start the leg to a stop. */
  private toward(stop: number) {
    const g = this.guide!;
    this.next = stop;
    this.comfort = 100;
    this.legTime = 0;
    this.legPar = g.ahead(g.at, g.stops[stop]) / 8 + 14;
    this.toBoard = 0;
    this.marks!.group.visible = true;
    this.marks!.setStop(g, stop, 3 + (stop % 3), this.body.y);
  }

  private laneYaw(): number {
    const p = this.guide!.point(this.guide!.at, this.spot);
    return Math.atan2(p.dx, -p.dz);
  }

  /** Walk the road along the line to where the bus is now. */
  private trackRoad() {
    const { guide, road, spot } = this,
      on = guide!.ahead(road.at, guide!.at),
      way = on > guide!.length / 2 ? on - guide!.length : on,
      n = Math.ceil(Math.abs(way) / 1.5),
      from = road.at;
    for (let k = 1; k <= n; k++) {
      guide!.point(from + (way * k) / n, spot);
      road.y = this.d.walk.surfaceBelow(spot.x, spot.z, road.y + 1.4) ?? road.y;
    }
    road.at = guide!.at;
  }

  private toLane() {
    const { body, guide, spot, road } = this;
    this.trackRoad();
    guide!.point(guide!.at, spot);
    body.place(spot.x, road.y, spot.z, Math.atan2(spot.dx, -spot.dz));
  }

  /** Back onto the road at the nearest point of the route. */
  recover() {
    const g = this.guide,
      { body } = this;
    if (!g || this.doors) return;
    if (this.shift) g.find(body.x, body.z, body.yaw, this.next);
    else g.join(body.x, body.z, body.yaw);
    this.toLane();
    this.camYaw = body.yaw;
    this.stuckFor = this.lostFor = 0;
    this.throttle = this.wheel = 0;
  }

  horn(silly: boolean) {
    if (!this.active) return;
    sfx.playBusHorn(silly);
    this.d.onHorn();
    if (silly && ++this.horns % 3 === 1) this.say('silly', true);
  }

  private say(m: Moment, always = false) {
    if (!always && this.quietFor > 0) return;
    this.quietFor = 7;
    const all = LINES[m],
      fresh = all.filter((l) => !this.heard.includes(l[1])),
      from = fresh.length ? fresh : all,
      pick = from[Math.floor(Math.random() * from.length)];
    this.heard.push(pick[1]);
    if (this.heard.length > 12) this.heard.shift();
    if (pick[0] === 'Control') sfx.playRadioBeep();
    this.hud.say(pick[0], pick[1]);
  }

  private get inBay(): boolean {
    const b = this.bay;
    return Math.abs(b.along) <= BAY.along && Math.abs(b.left) <= BAY.side && Math.abs(b.turn) <= BAY.turn;
  }

  private tryDoors() {
    if (!this.shift || this.doors || this.hud.cardOpen || Math.abs(this.body.speed) > 0.6) return;
    if (!this.inBay) {
      const b = this.bay;
      if (Math.abs(b.along) < 25 && Math.abs(b.left) < 12)
        this.hud.shout(
          Math.abs(b.along) > BAY.along
            ? b.along < 0
              ? 'A bit more forward'
              : 'Reverse a bit'
            : b.left > 0
              ? 'Move right a bit'
              : 'Closer to the kerb',
        );
      return;
    }
    const b = this.bay,
      s = this.shift,
      off =
        Math.max(0, Math.abs(b.along) - 0.8) / 8 +
        Math.max(0, Math.abs(b.left) - 0.5) / 5 +
        Math.max(0, Math.abs(b.turn) - 0.06),
      parking = Math.round(PARKING * clamp(1 - off, 0.1, 1)),
      ride = Math.round((SMOOTH * this.comfort) / 100),
      late = this.legTime / this.legPar,
      time = Math.round(TIME * clamp(2 - late, 0, 1)),
      sum = parking + ride + time;
    s.parking += parking;
    s.ride += ride;
    s.time += time;
    s.done++;
    this.doors = true;
    this.toBoard = 3 + (this.next % 3);
    this.boardTimer = 0.5;
    sfx.playBusDoor(true);
    this.hud.shout(parking >= 46 ? `Perfect stop +${sum}` : parking >= 32 ? `Good stop +${sum}` : `+${sum}`);
    if (this.marks && s.done > 1) for (let k = this.next % 2; k < 2; k++) this.marks.alightOne(b.along, b.left);
    this.say(
      parking >= 46 ? 'perfect' : parking < 28 ? 'sloppy' : late > 1.5 ? 'late' : late < 0.75 ? 'early' : 'good',
      true,
    );
  }

  private missed() {
    const s = this.shift!;
    s.done++;
    this.hud.shout('Missed the stop');
    this.say('missed', true);
    this.onward();
  }

  /** The stop is dealt with: on to the next, or the end of the shift. */
  private onward() {
    const s = this.shift!,
      following = (this.next + 1) % this.guide!.stops.length;
    if (s.done < STOPS) {
      this.toward(following);
      if (s.done === STOPS - 1) this.say('last');
      return;
    }
    const total = s.parking + s.ride + s.time,
      saved = readStats(),
      best = typeof saved.busBest === 'number' && Number.isFinite(saved.busBest) ? saved.busBest : 0,
      shifts = typeof saved.busShifts === 'number' && Number.isFinite(saved.busShifts) ? saved.busShifts : 0;
    writeStats({ busBest: Math.max(best, total), busShifts: shifts + 1 });
    this.next = following;
    this.shift = null;
    this.marks!.group.visible = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.showCard({
      total,
      best: Math.max(best, total),
      isBest: total > best,
      parking: s.parking,
      ride: s.ride,
      time: s.time,
    });
    sfx.playStopChime();
  }

  /** Returns true while the player drives. Call after CampusBuses.update. */
  update(dt: number): boolean {
    if (!this.guide) {
      this.offerTimer -= dt;
      if (this.offerTimer <= 0) {
        this.offerTimer = 0.2;
        const { buses, controls } = this.d,
          id = this.d.canDrive() ? (buses.ridingBusId ?? buses.getNearest(controls.pos, REACH, true)?.id) : undefined;
        this.hud.setOffer(id ? id.split('-')[0] : null);
      }
      return false;
    }
    this.clock += dt;
    this.quietFor -= dt;
    this.drive(dt);
    this.follow(dt);
    this.work(dt);
    this.camera(dt);
    this.d.buses.moveDriven(
      this.body,
      this.next,
      this.shift ? this.guide.route.stops[this.next].name : 'Learner driver',
      this.doors,
    );
    sfx.updateBusEngine(true, Math.abs(this.body.speed), this.doors ? 0 : Math.abs(this.throttle));
    return true;
  }

  private drive(dt: number) {
    const { input, body } = this;
    if (this.auto) Object.assign(input, this.auto);
    else {
      this.d.controls.readDrive(input);
      input.handbrake ||= this.pedalHeld;
    }
    // A key is all or nothing, but a foot and a pair of hands are not.
    const back = input.throttle === 0 || input.throttle * this.throttle < 0;
    this.throttle += clamp(input.throttle - this.throttle, -dt * (back ? 9 : 4.5), dt * (back ? 9 : 4.5));
    this.wheel += clamp(input.steer - this.wheel, -dt * 4, dt * 4);
    input.throttle = this.auto ? input.throttle : this.throttle;
    input.steer = this.auto ? input.steer : this.wheel;
    if (this.doors) {
      input.throttle = 0;
      input.handbrake = true;
    }
    this.d.buses.nearBuses(body.x, body.z, body.others);
    body.letThrough();
    body.update(dt, input);
  }

  /** Keep up with where the bus is along its route. */
  private follow(dt: number) {
    const g = this.guide!,
      { body, spot, bay } = this;
    if (g.away > OFF_ROUTE && !this.shift) g.join(body.x, body.z, body.yaw);
    else if (g.away > OFF_ROUTE) g.find(body.x, body.z, body.yaw, this.next);
    else g.follow(body.x, body.z, body.yaw);
    this.trackRoad();
    g.point(g.stops[this.next], spot);
    const x = body.x - spot.x,
      z = body.z - spot.z;
    bay.along = x * spot.dx + z * spot.dz;
    bay.left = x * spot.dz - z * spot.dx;
    bay.turn = wrap(body.yaw - Math.atan2(spot.dx, -spot.dz));

    this.stuckFor =
      this.throttle !== 0 && Math.abs(body.speed) < 0.5 && !this.doors && !body.waiting
        ? this.stuckFor + dt
        : Math.max(0, this.stuckFor - dt * 0.5);
    this.lostFor = g.away > OFF_ROUTE ? this.lostFor + dt : 0;
    this.hud.setRecover(
      !this.doors && !this.hud.cardOpen && (this.stuckFor > 2 || (this.shift !== null && this.lostFor > 4)),
    );
  }

  /** The job: comfort, the bay, the passengers. */
  private work(dt: number) {
    const { body, marks, bay, shift } = this,
      speed = Math.abs(body.speed);
    if (body.hit > 1.2) {
      sfx.playCrash(body.hit);
      this.comfort -= 6 + body.hit * 2.2;
      this.shake = Math.max(this.shake, Math.min(0.5, body.hit * 0.05));
      this.say(body.hitBus ? 'bus' : 'hit');
    }
    if (body.bump > 3.2) {
      sfx.playLand(Math.min(9, body.bump));
      this.comfort -= body.bump * 1.5;
      this.shake = Math.max(this.shake, Math.min(0.35, body.bump * 0.04));
      this.say('bump');
    }
    body.hit = body.bump = 0;
    if (body.accel < -4.7 && speed > 1.5) {
      this.comfort -= dt * 22;
      if (this.clock - this.squealAt > 1.6) {
        this.squealAt = this.clock;
        sfx.playBusBrakeSqueal();
        this.say('brake');
      }
    }
    if (Math.abs(body.lateral) > 4.2) {
      this.comfort -= dt * 16;
      if (this.comfort < 88) this.say('corner');
    }
    this.comfort = clamp(this.comfort, 0, 100);

    if (shift && marks) {
      const squeeze = marks.update(dt, this.guide!, body.y, bay.along, bay.left);
      if (squeeze > 0.2 && speed > 2) this.say('close');
      if (this.doors) {
        this.boardTimer -= dt;
        if (this.boardTimer <= 0) {
          this.boardTimer = BOARD_EVERY;
          if (this.toBoard > 0) {
            this.toBoard--;
            if (marks.board(bay.along, bay.left)) sfx.playEzLinkBeep(true);
          } else if (!marks.boarding) {
            this.doors = false;
            sfx.playBusDoor(false);
            this.onward();
          }
        }
      } else {
        this.legTime += dt;
        if (bay.along > 26 && Math.abs(bay.left) < 14 && Math.abs(bay.turn) < 1.2 && this.legTime > 3) this.missed();
        else if (this.lostFor > 3) this.say('lost');
        else if (body.speed > 16.5) this.say('floored');
        else if (this.quietFor < -16 && speed > 4) this.say('chat');
      }
    }
    const ready = shift !== null && !this.doors && this.inBay && speed < 0.6;
    this.hud.setPedal(ready);
    this.panelTimer -= dt;
    if (this.panelTimer <= 0) {
      this.panelTimer = 0.12;
      this.showPanel(ready);
    }
  }

  private showPanel(ready: boolean) {
    const s = this.state,
      g = this.guide!,
      { body, shift, bay } = this;
    s.kmh = Math.round(Math.abs(body.speed) * 3.6);
    s.ride = shift ? this.comfort : null;
    if (!shift) {
      s.turn = null;
      s.title = `Bus ${g.route.id}`;
      s.far = s.stop = s.points = '';
      this.hud.panel(s);
      return;
    }
    s.stop = `Stop ${Math.min(STOPS, shift.done + (this.doors ? 0 : 1))} of ${STOPS}`;
    s.points = `${shift.parking + shift.ride + shift.time} pts`;
    const left = g.away > OFF_ROUTE ? g.away : g.ahead(g.at, g.stops[this.next]),
      close = Math.abs(bay.along) < 30 && Math.abs(bay.left) < 14;
    // Point at the road a few lengths on, or at the bay itself once it is there to be seen.
    if (close) this.spot.x = g.point(g.stops[this.next], this.spot).x;
    else g.point(g.away > OFF_ROUTE ? g.at : g.at + 26, this.spot);
    s.turn = wrap(Math.atan2(this.spot.x - body.x, -(this.spot.z - body.z)) - body.yaw);
    if (close && Math.hypot(this.spot.x - body.x, this.spot.z - body.z) < 2.5) s.turn = null;
    s.title = this.doors
      ? 'Boarding'
      : ready
        ? this.d.phone
          ? 'Open the doors'
          : 'Space to open doors'
        : g.away > OFF_ROUTE
          ? 'Off route'
          : close && Math.abs(bay.along) > BAY.along && bay.along > 0
            ? 'Reverse a bit'
            : close && this.inBay
              ? 'Stop here'
              : g.route.stops[this.next].name;
    const far = close ? Math.abs(bay.along) : left;
    s.far =
      this.doors || ready
        ? ''
        : far > 950
          ? `${(far / 1000).toFixed(1)} km`
          : `${far > 100 ? Math.round(far / 10) * 10 : Math.round(far)} m`;
    this.hud.panel(s);
  }

  private camera(dt: number) {
    const { controls } = this.d,
      { body, chase } = this,
      // Whatever turned the view since the last frame was the player.
      dy = wrap(controls.yaw - this.setYaw);
    if (Math.abs(dy) > 1e-5 || Math.abs(controls.pitch - this.setPitch) > 1e-5) this.lookIdle = 0;
    else this.lookIdle += dt;
    this.lookYaw = wrap(this.lookYaw + dy);
    if (this.lookIdle > 1.4 && Math.abs(body.speed) > 1.5) this.lookYaw *= 1 - ease(2.4, dt);
    this.camYaw = wrap(this.camYaw + wrap(body.yaw - this.camYaw) * ease(2.6 + Math.abs(body.speed) * 0.09, dt));
    controls.yaw = this.setYaw = wrap(this.camYaw + this.lookYaw);
    controls.pitch = this.setPitch = clamp(controls.pitch, -1.1, 0.25);

    chase.update(dt, body, controls.yaw, controls.pitch);
    this.shake *= 1 - ease(5, dt);
    const sy = Math.sin(controls.yaw),
      cy = Math.cos(controls.yaw),
      j = this.still ? 0 : this.shake;
    controls.camPos.set(
      chase.x + Math.sin(this.clock * 61) * j,
      Math.max(body.y + 1, chase.y + Math.sin(this.clock * 83) * j),
      chase.z,
    );
    controls.camLook.set(
      body.x + sy * 5,
      chase.base + 1.9 + Math.sin(controls.pitch + 0.14) * 5,
      body.z - cy * 5,
    );
    controls.camDir.copy(controls.camLook).sub(controls.camPos).normalize();
    controls.pos.set(body.x, body.y + 1.8, body.z);
    controls.feet = controls.groundY = body.y;
    controls.grounded = true;
  }
}
