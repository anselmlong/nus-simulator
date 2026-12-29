export type StuntTier = 'nice' | 'sick' | 'legendary';

export interface Landing {
  /** Seconds off the ground. */
  air: number;
  /** Whole turns completed. */
  spins: number;
  clean: boolean;
  /** Zero when the hop was too small to count. */
  score: number;
  tier: StuntTier;
}

const GRAVITY = 15.5;
const TURN = Math.PI * 2;
/** The wheels leave the ground once free fall would carry the bike this far above it, metres. One stair or kerb is less. */
const LIFT_OFF = 0.22;
const MIN_SPEED = 6;
const SPIN_RATE = 8.5;
/** Radians off straight that still count as a clean landing. */
const FORGIVE = 1.1;
const HARD_IMPACT = 15;
const WOBBLE_TIME = 1.3;

const nearestTurn = (a: number) => Math.round(a / TURN) * TURN;

/**
 * What a bike does when the ground drops away: it leaves the ground off stairs and crests, spins while you steer in the
 * air, and scores or wobbles on landing. Controls owns position and speed; this only says when to fly and how it went.
 */
export class BikeStunt {
  /** Extra turn, nose-up pitch and side lean of the drawn bike, radians. */
  spin = 0;
  pitch = 0;
  lean = 0;
  flying = false;
  onLand?: (l: Landing) => void;
  private air = 0;
  /** Height it left the ground at. */
  private from = 0;
  /** Steering held at take-off. It only turns into a spin once the air is long enough to mean it. */
  private held: number | null = null;
  private wobble = 0;
  private fallY = NaN;
  private fallV = 0;
  private slopeV = 0;
  private lastG = 0;

  /** Still moving on its own, so frames are needed. */
  get busy() {
    return this.flying || this.wobble > 0 || this.spin !== 0 || this.pitch !== 0;
  }
  reset() {
    this.spin = this.pitch = this.lean = this.air = this.wobble = this.slopeV = this.fallV = 0;
    this.fallY = NaN;
    this.flying = false;
  }
  /** Extra take-off speed from riding uphill into a jump. */
  get pop() {
    return Math.max(0, this.slopeV) * 0.7;
  }
  /** On the ground at height g. Returns the vertical speed to leave it with, or null to stay down. */
  roll(dt: number, g: number, speed: number): number | null {
    if (Number.isNaN(this.fallY)) {
      this.fallY = this.lastG = g;
      this.fallV = this.slopeV = 0;
    }
    const rate = Math.max(-9, Math.min(7, (g - this.lastG) / dt));
    this.lastG = g;
    this.slopeV += (rate - this.slopeV) * (1 - Math.exp(-dt / 0.1));
    if (Math.abs(this.slopeV) < 0.01) this.slopeV = 0;
    // A free-falling twin follows the ground up and gets left behind when the ground drops.
    this.fallV -= GRAVITY * dt;
    this.fallY += this.fallV * dt;
    if (this.fallY <= g) {
      this.fallY = g;
      this.fallV = this.slopeV;
    }
    const goal = speed > 1.5 ? Math.atan2(this.slopeV, speed) * 0.85 : 0;
    this.pitch += (goal - this.pitch) * (1 - Math.exp(-dt * 10));
    if (goal === 0 && Math.abs(this.pitch) < 0.004) this.pitch = 0;
    this.settle(dt);
    if (speed < MIN_SPEED || this.fallY - g < LIFT_OFF) return null;
    this.takeOff(g);
    return this.fallV;
  }
  takeOff(y: number) {
    this.from = y;
    this.flying = true;
    this.air = 0;
    this.wobble = 0;
    this.spin = 0;
    this.held = null;
  }
  /** In the air. steer is -1 to 1. */
  fly(dt: number, steer: number, vy: number, speed: number, y: number) {
    if (!this.flying) this.takeOff(y);
    this.air += dt;
    this.held ??= steer;
    if (Math.abs(steer) > 0.45 && (Math.abs(steer - this.held) > 0.4 || this.air > 0.4)) this.spin += Math.sign(steer) * SPIN_RATE * dt;
    else {
      const d = nearestTurn(this.spin) - this.spin;
      this.spin += Math.sign(d) * Math.min(Math.abs(d), SPIN_RATE * 0.8 * dt);
    }
    this.pitch += (Math.atan2(vy, Math.max(6, speed)) * 0.6 - this.pitch) * (1 - Math.exp(-dt * 7));
    this.lean *= Math.exp(-dt * 8);
  }
  /** Touchdown at a downward speed. Returns the share of forward speed that survives. */
  land(impact: number, y: number): number {
    const straight = nearestTurn(this.spin),
      square = Math.abs(this.spin - straight) <= FORGIVE,
      spins = square ? Math.round(Math.abs(straight) / TURN) : 0,
      // A plain hop lasts 0.6 s: too short to blame anyone for landing crooked, and too easy to score.
      clean = (square || this.air < 0.6) && impact < HARD_IMPACT,
      counts = this.air >= 0.7 || (this.air >= 0.45 && this.from - y > 0.8) || spins > 0,
      score = counts && clean ? Math.round(this.air * 20 + spins * 30) * 10 : 0,
      air = this.air;
    this.flying = false;
    this.spin -= straight;
    this.fallY = NaN;
    this.air = 0;
    if (!clean) this.wobble = WOBBLE_TIME;
    if (counts || !clean) this.onLand?.({ air, spins, clean, score, tier: score >= 700 ? 'legendary' : score >= 350 ? 'sick' : 'nice' });
    return clean ? 1 : 0.35;
  }
  private settle(dt: number) {
    if (this.spin !== 0) {
      this.spin *= Math.exp(-dt * 12);
      if (Math.abs(this.spin) < 0.01) this.spin = 0;
    }
    if (this.wobble <= 0) return;
    this.wobble = Math.max(0, this.wobble - dt);
    this.lean = Math.sin(this.wobble * 17) * 0.42 * (this.wobble / WOBBLE_TIME);
  }
}
