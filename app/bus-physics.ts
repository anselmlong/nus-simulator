/**
 * How a shuttle bus moves when someone drives it. No rendering here, so tools/check-bus.ts can drive the same code on
 * the baked campus in Node.
 */
import type { Walk } from '../map/engine/walk.ts';

export const BUS = { halfLen: 5.75, halfWid: 1.25, halfBase: 3.1, wheel: 0.5, height: 3.1 } as const;

const TOP = 13.5,
  TOP_FLOORED = 19,
  TOP_REVERSE = 4.5,
  GRIP = 5.4,
  GRAVITY = 12,
  MAX_STEER = 0.88,
  /** Rise over run a bus can climb. Steps are baked as decks and start near 0.45, while Kent Ridge Drive's own ground reaches 0.5. */
  MAX_DECK_GRADE = 0.4,
  MAX_GROUND_GRADE = 0.62,
  /** Kerbs pass under the chassis, garden walls do not. */
  CLEARANCE = 0.45,
  SUBSTEP = 1 / 60,
  /** Yaw inertia over mass of a box this long. */
  INERTIA = (BUS.halfLen * 2) ** 2 / 12;

export interface DriveInput {
  /** -1 (brake, then reverse) to 1. */
  throttle: number;
  /** -1 (left) to 1 (right). */
  steer: number;
  floored: boolean;
  handbrake: boolean;
}

/** The baked front steps of BIZ 1 lie right across Kent Ridge Drive, where both kinds of route pass. The bus runs through their foot. */
export const STEPS_ON_ROAD = { x: -270, z: 475.5, r: 10 };

/** An oriented box to keep clear of, such as another bus. */
export interface Obstacle {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const CORNERS = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
] as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class BusBody {
  x = 0;
  y = 0;
  z = 0;
  /** Forward is (sin yaw, -cos yaw), as in Controls. */
  yaw = 0;
  /** Forward and rightward speed, m/s. */
  speed = 0;
  slip = 0;
  steer = 0;
  wheelAngle = 0;
  grounded = true;
  /** Lie of the ground plus the sway of the body on its springs. */
  pitch = 0;
  roll = 0;
  /** Accelerations the passengers feel, m/s2, smoothed. */
  accel = 0;
  lateral = 0;
  /** Hardest knock and hardest landing since they were last cleared, m/s. */
  hit = 0;
  bump = 0;
  /** What was hit: a wall or slope, or another bus. */
  hitBus = false;
  /** The next stretch of campus has not arrived yet, so the bus is held. */
  waiting = false;
  onVerge = false;

  private vy = 0;
  private groundPitch = 0;
  private groundRoll = 0;
  private swayPitch = 0;
  private swayPitchV = 0;
  private swayRoll = 0;
  private swayRollV = 0;
  private readonly walk: Walk;
  readonly others: Obstacle[] = [];

  // Deepest contact found by probe().
  private pen = 0;
  private nx = 0;
  private nz = 0;
  private cx = 0;
  private cz = 0;
  private penBus = false;
  private px = 0;
  private pz = 0;
  private fx = 0;
  private fz = 0;

  constructor(walk: Walk) {
    this.walk = walk;
  }

  place(x: number, y: number, z: number, yaw: number, speed = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.speed = speed;
    this.slip = this.steer = this.vy = this.accel = this.lateral = this.hit = this.bump = 0;
    this.pitch = this.roll = this.groundPitch = this.groundRoll = 0;
    this.swayPitch = this.swayPitchV = this.swayRoll = this.swayRollV = 0;
    this.grounded = true;
    this.waiting = this.hitBus = this.onVerge = false;
    this.settle(1, true);
  }

  update(dt: number, input: DriveInput) {
    const n = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6));
    for (let k = 0; k < n; k++) this.step(dt / n, input);
  }

  private step(h: number, input: DriveInput) {
    const u0 = this.speed;
    let u = this.speed,
      w = this.slip;

    if (this.grounded) {
      const t = clamp(input.throttle, -1, 1),
        top = (input.floored ? TOP_FLOORED : TOP) * (this.onVerge ? 0.6 : 1);
      if (t > 0 && u >= -0.05) {
        // Slow to get going, then a long pull. Above the top speed it only rolls down.
        if (u < top) u = Math.min(top, u + t * (input.floored ? 4.2 : 3.3) * (1 - 0.75 * (u / top) ** 2) * h);
      } else if (t > 0) u = Math.min(0, u + 5 * h);
      else if (t < 0 && u > 0.05) u = Math.max(0, u + t * 5.2 * h);
      else if (t < 0) u = Math.max(-TOP_REVERSE, u + t * 1.9 * h);
      if (input.handbrake) u -= Math.sign(u) * Math.min(Math.abs(u), 4.6 * h);
      else if (t === 0 || Math.abs(u) > top) u -= Math.sign(u) * Math.min(Math.abs(u), (0.5 + 0.014 * u * u) * h);
      if (this.onVerge) u -= Math.sign(u) * Math.min(Math.abs(u), 0.08 * Math.abs(u) * h);
      // Hills are felt but never win against the brake or roll a parked bus away.
      if (Math.abs(u) > 0.3 && !input.handbrake) u -= Math.sin(this.groundPitch) * 3 * h;

      const limit = Math.min(MAX_STEER, Math.atan((GRIP * 2 * BUS.halfBase) / Math.max(1, u * u))),
        want = clamp(input.steer, -1, 1) * limit,
        rate = (Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 2.6 : 1.5) * h;
      this.steer += clamp(want - this.steer, -rate, rate);

      const sliding = input.handbrake && Math.abs(u) > 4,
        turn = ((u * Math.tan(this.steer)) / (2 * BUS.halfBase)) * (sliding ? 1.75 : 1),
        d = turn * h,
        c = Math.cos(d),
        s = Math.sin(d),
        u1 = u * c + w * s,
        w1 = w * c - u * s;
      this.yaw += d;
      u = u1;
      // The rear axle holds the road, so the middle of the bus swings out with the turn. A slide lets go of it.
      w = w1 + (turn * BUS.halfBase - w1) * (1 - Math.exp(-(sliding ? 1.3 : 15) * h));
      this.lateral += (clamp(turn * u, -12, 12) - this.lateral) * (1 - Math.exp(-8 * h));
    }
    this.speed = u;
    this.slip = w;
    const x0 = this.x,
      y0 = this.y,
      z0 = this.z,
      yaw0 = this.yaw,
      pitch0 = this.groundPitch;
    this.aim();
    this.x += (this.fx * u - this.fz * w) * h;
    this.z += (this.fz * u + this.fx * w) * h;

    this.collide(x0, z0, yaw0);
    this.settle(h, false);
    // A new height or tilt can bring the bus against walls it was clear of. If it cannot slip past them, it stays put.
    if (this.probe() > 0.02) {
      this.push(x0, z0, yaw0);
      if (this.probe() > 0.02) {
        const { x, y, z, yaw, groundPitch } = this;
        this.x = x0;
        this.y = y0;
        this.z = z0;
        this.yaw = yaw0;
        this.groundPitch = pitch0;
        if (this.probe() > 0.02) {
          // It started caught, so let it work its way out.
          this.x = x;
          this.y = y;
          this.z = z;
          this.yaw = yaw;
          this.groundPitch = groundPitch;
        } else {
          this.grounded = true;
          this.vy = this.slip = 0;
          this.speed *= -0.1;
        }
      }
    }

    this.wheelAngle -= (this.speed * h) / BUS.wheel;
    // A knock is its own event, so it does not count as braking too.
    const a = clamp((this.speed - u0) / h, -8, 8);
    this.accel += (a - this.accel) * (1 - Math.exp(-7 * h));
    this.sway(h);
  }

  private aim() {
    this.fx = Math.sin(this.yaw);
    this.fz = -Math.cos(this.yaw);
  }

  /** Height of the chassis plane `along` metres ahead of the middle. */
  private planeAt(along: number) {
    return this.y + Math.tan(this.groundPitch) * along;
  }

  private groundAt(along: number, right: number, lift: number): number {
    const y = this.planeAt(along),
      x = this.x + this.fx * along - this.fz * right,
      z = this.z + this.fz * along + this.fx * right;
    if (Math.hypot(x - STEPS_ON_ROAD.x, z - STEPS_ON_ROAD.z) < STEPS_ON_ROAD.r) return this.walk.ground(x, z) ?? y;
    return this.walk.surfaceBelow(x, z, y + lift) ?? y;
  }

  /**
   * Follow the ground under the bus, or fall towards it. The road is read along the whole length and a straight line
   * fitted through it, because bridge decks are baked as level panels with steps of up to 0.8 m between them.
   */
  private settle(h: number, snap: boolean) {
    this.aim();
    const lift = snap ? 1.2 : 0.95;
    let low = 0,
      held = 0,
      all = 0,
      sum = 0,
      tilt = 0,
      spread = 0;
    for (let k = -4; k <= 4; k++) {
      const a = k * 1.3,
        g = this.groundAt(a, 0, lift);
      all += g;
      spread += a * a;
      if (!snap && this.planeAt(a) - g > 1.3) {
        // Hanging over an edge: the rest of the bus carries this part.
        low++;
        sum += this.planeAt(a);
        tilt += a * this.planeAt(a);
      } else {
        held++;
        sum += g;
        tilt += a * g;
      }
    }
    const over = held < 4,
      mean = (over ? all : sum) / (low + held),
      pitch = over ? -0.2 : clamp(Math.atan(tilt / spread), -0.42, 0.42),
      // On the crest of a bank the straight line would run underground.
      target = Math.max(mean, this.groundAt(0, 0, lift) - 0.4),
      side = clamp((this.groundAt(0, -1.05, lift) - this.groundAt(0, 1.05, lift)) / 2.1, -0.2, 0.2),
      b = BUS.halfBase;
    this.onVerge =
      this.walk.verge(this.x + this.fx * b, this.z + this.fz * b) > 0.05 ||
      this.walk.verge(this.x - this.fx * b, this.z - this.fz * b) > 0.05;

    if (snap) {
      this.y = target;
      this.groundPitch = pitch;
      this.groundRoll = side;
      this.pitch = pitch;
      this.roll = side;
      return;
    }
    if (this.grounded) {
      const rise = this.speed * Math.sin(this.groundPitch),
        flight = this.y + rise * h - 0.5 * GRAVITY * h * h;
      if (target < flight - 0.12) {
        this.grounded = false;
        this.vy = clamp(rise, -6, 4.5);
      } else {
        this.y += (target - this.y) * (1 - Math.exp(-16 * h));
        const k = 1 - Math.exp(-11 * h);
        this.groundPitch += (pitch - this.groundPitch) * k;
        this.groundRoll += (side - this.groundRoll) * k;
      }
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * h;
      this.y += this.vy * h;
      this.groundPitch += (clamp(pitch, -0.3, 0.3) - this.groundPitch) * (1 - Math.exp(-1.8 * h));
      if (this.y <= target) {
        const drop = Math.max(0, this.speed * Math.sin(pitch) - this.vy);
        this.y = target;
        this.grounded = true;
        this.bump = Math.max(this.bump, drop);
        this.swayPitchV += Math.min(0.5, drop * 0.07);
        this.vy = 0;
      }
    }
  }

  private sway(h: number) {
    const spring = (x: number, v: number, goal: number, freq: number, damp: number) =>
      v + ((goal - x) * freq * freq - 2 * damp * freq * v) * h;
    this.swayPitchV = spring(this.swayPitch, this.swayPitchV, clamp(this.accel * 0.009, -0.06, 0.06), 7, 0.32);
    this.swayPitch += this.swayPitchV * h;
    this.swayRollV = spring(this.swayRoll, this.swayRollV, clamp(this.lateral * 0.0135, -0.085, 0.085), 5.6, 0.3);
    this.swayRoll += this.swayRollV * h;
    this.pitch = this.groundPitch + this.swayPitch;
    this.roll = this.groundRoll + this.swayRoll;
  }

  /** Deepest overlap of the bus with one wall, by separating axes in the bus's own frame. */
  private readonly testWall = (W: Float32Array, i: number) => {
    const ax = W[i] - this.px,
      az = W[i + 1] - this.pz,
      bx = W[i + 2] - this.px,
      bz = W[i + 3] - this.pz,
      { halfLen: L, halfWid: H } = BUS;
    // Along the bus and to its right.
    const a = ax * this.fx + az * this.fz,
      ar = -ax * this.fz + az * this.fx,
      b = bx * this.fx + bz * this.fz,
      br = -bx * this.fz + bz * this.fx;
    if ((a > L && b > L) || (a < -L && b < -L) || (ar > H && br > H) || (ar < -H && br < -H)) return;
    // The stretch inside the box.
    let t0 = 0,
      t1 = 1;
    for (const [p, d, m] of [[a, b - a, L] as const, [ar, br - ar, H] as const]) {
      if (Math.abs(d) < 1e-9) continue;
      const q0 = (-m - p) / d,
        q1 = (m - p) / d;
      t0 = Math.max(t0, Math.min(q0, q1));
      t1 = Math.min(t1, Math.max(q0, q1));
    }
    if (t0 >= t1) return;
    const tm = (t0 + t1) / 2,
      ca = a + (b - a) * tm,
      cr = ar + (br - ar) * tm,
      y = this.planeAt(ca);
    if (W[i + 5] <= y + CLEARANCE || W[i + 4] >= y + BUS.height) return;

    // Which way out is shortest: back, sideways, or square to the wall.
    const sa = a + b > 0 ? 1 : -1,
      sr = ar + br > 0 ? 1 : -1,
      outA = L - (sa > 0 ? Math.min(a, b) : -Math.max(a, b)),
      outR = H - (sr > 0 ? Math.min(ar, br) : -Math.max(ar, br)),
      len = Math.hypot(b - a, br - ar);
    let pen = outA,
      na = -sa,
      nr = 0;
    if (outR < pen) {
      pen = outR;
      na = 0;
      nr = -sr;
    }
    if (len > 1e-6) {
      let ka = -(br - ar) / len,
        kr = (b - a) / len,
        off = a * ka + ar * kr;
      if (off > 0) {
        ka = -ka;
        kr = -kr;
        off = -off;
      }
      const out = Math.abs(ka) * L + Math.abs(kr) * H + off;
      if (out < pen) {
        pen = out;
        na = ka;
        nr = kr;
      }
    }
    this.contact(pen, na, nr, ca, cr);
  };

  private contact(pen: number, na: number, nr: number, ca: number, cr: number) {
    if (pen <= this.pen) return;
    this.pen = pen;
    this.nx = na * this.fx - nr * this.fz;
    this.nz = na * this.fz + nr * this.fx;
    this.cx = ca * this.fx - cr * this.fz;
    this.cz = ca * this.fz + cr * this.fx;
    this.penBus = false;
  }

  private readonly edges = new Float32Array(6);

  /** Deepest overlap at the present pose, 0 when clear. */
  probe(): number {
    this.aim();
    this.pen = 0;
    this.px = this.x;
    this.pz = this.z;
    this.walk.eachWallNear(this.x, this.z, 6, this.testWall);
    const walls = this.pen;
    for (const o of this.others) this.testBus(o);
    if (this.pen > walls) this.penBus = true;
    return this.pen;
  }

  private testBus(o: Obstacle) {
    if (Math.abs(o.y - this.y) > 3 || Math.hypot(o.x - this.x, o.z - this.z) > BUS.halfLen * 2 + 1) return;
    const e = this.edges,
      fx = Math.sin(o.yaw),
      fz = -Math.cos(o.yaw);
    for (let k = 0; k < 4; k++) {
      for (let end = 0; end < 2; end++) {
        const c = CORNERS[(k + end) % 4],
          a = c[0] * BUS.halfLen,
          r = c[1] * BUS.halfWid;
        e[end * 2] = o.x + fx * a - fz * r;
        e[end * 2 + 1] = o.z + fz * a + fx * r;
      }
      e[4] = o.y;
      e[5] = o.y + BUS.height;
      this.testWall(e, 0);
    }
  }

  /**
   * Forget buses that already overlap this one. The player never drives into one this deep, so it came from behind on its
   * timetable, and it passes through rather than shoving the player into a wall.
   */
  letThrough() {
    this.aim();
    this.px = this.x;
    this.pz = this.z;
    for (let i = this.others.length - 1; i >= 0; i--) {
      this.pen = 0;
      this.testBus(this.others[i]);
      if (this.pen > 0.05) this.others.splice(i, 1);
    }
  }

  /** Steps, banks and gaps in the loaded campus at the leading end. */
  private refuses(): 'steep' | 'waiting' | null {
    const dir = this.speed < 0 ? -1 : 1;
    this.aim();
    for (const side of [-1.05, 0, 1.05]) {
      const a = (BUS.halfLen + 0.1) * dir,
        x = this.x + this.fx * a - this.fz * side,
        z = this.z + this.fz * a + this.fx * side;
      if (!this.walk.loaded(x, z)) return 'waiting';
      const top = this.groundAt(a, side, 1.4),
        grade = (top - this.groundAt(BUS.halfBase * dir, side, 0.6)) / (BUS.halfLen - BUS.halfBase + 0.1);
      if (grade > (top > this.walk.ground(x, z)! + 0.1 ? MAX_DECK_GRADE : MAX_GROUND_GRADE)) return 'steep';
    }
    return null;
  }

  private collide(x0: number, z0: number, yaw0: number) {
    this.waiting = false;
    const no = Math.abs(this.speed) > 0.01 ? this.refuses() : null;
    if (no) {
      this.x = x0;
      this.z = z0;
      this.waiting = no === 'waiting';
      if (no === 'steep') this.hit = Math.max(this.hit, Math.abs(this.speed));
      this.speed = no === 'steep' ? -this.speed * 0.12 : 0;
      this.slip = 0;
      this.hitBus = false;
      return;
    }
    this.push(x0, z0, yaw0);
  }

  /** Move out of whatever the bus overlaps, or go back to where it was. */
  private push(x0: number, z0: number, yaw0: number) {
    for (let k = 0; k < 5; k++) {
      const pen = this.probe();
      if (pen < 0.005) return;
      const { nx, nz, cx, cz } = this,
        arm = cx * nz - cz * nx,
        share = INERTIA / (INERTIA + arm * arm),
        push = Math.min(pen, 0.4) + 0.002;
      this.x += nx * push * share;
      this.z += nz * push * share;
      this.yaw += clamp((arm * push) / (INERTIA + arm * arm), -0.03, 0.03);
      // Lose the speed that went into the wall and some of the rest to scraping.
      const vx = this.fx * this.speed - this.fz * this.slip,
        vz = this.fz * this.speed + this.fx * this.slip,
        into = -(vx * nx + vz * nz);
      if (into > 0) {
        const keep = 1 - Math.min(0.5, into * 0.05),
          rx = (vx + nx * into * 1.18) * keep,
          rz = (vz + nz * into * 1.18) * keep;
        this.speed = rx * this.fx + rz * this.fz;
        this.slip = -rx * this.fz + rz * this.fx;
        if (into > this.hit) {
          this.hit = into;
          this.hitBus = this.penBus;
        }
      }
    }
    if (this.probe() < 0.02) return;
    // Wedged. Go back to where it fitted, unless it was already caught (a bus taken over mid-corner) and is easing out.
    const x = this.x,
      z = this.z,
      yaw = this.yaw,
      left = this.pen;
    this.x = x0;
    this.z = z0;
    this.yaw = yaw0;
    if (this.probe() > left + 1e-3) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
    } else {
      this.speed *= -0.1;
      this.slip = 0;
    }
  }
}
