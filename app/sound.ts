import { sfx } from './audio.ts';
import type { RidePose } from './buses.ts';
import type { Character } from './character.ts';
import type { Controls } from './controls.ts';
import type { Walk } from '../map/engine/walk.ts';

const STRIDE = 2.65; // radians of stride a metre, as in app/character.ts
const LOOPS_EVERY = 0.05;

/** Turns what the player and the world did this frame into sound. */
export class CampusSound {
  /** Someone else is making the bus noises (the player is driving). */
  busTaken = false;
  private ctl: Controls;
  private walk: Walk;
  private character: Character;
  private stride = 0;
  private loops = 0;
  private toastDue = false;
  private wasRiding = false;
  private wasAtStop = false;
  private busSpeed = 0;
  private greeted = '';
  private quietUntil = 0;

  constructor(ctl: Controls, walk: Walk, character: Character) {
    this.ctl = ctl;
    this.walk = walk;
    this.character = character;
  }

  /** A message popped up. It gets a chime only if nothing else explains it. */
  toast() {
    this.toastDue = true;
  }
  /** Something with its own sound just happened. */
  cue() {
    this.quietUntil = performance.now() + 400;
  }

  update(dt: number, ride: RidePose | null) {
    this.bus(ride);
    if (this.toastDue) {
      this.toastDue = false;
      if (performance.now() > this.quietUntil) sfx.playToastChime('info');
    }
    const c = this.ctl,
      walking = c.mode === 'walk' && !ride,
      speed = c.actualVel.length();

    // A foot lands each time the stride passes a quarter or three quarters of its cycle.
    const from = this.stride,
      next = c.showCharacter ? this.character.stride : (from + dt * STRIDE * speed) % (Math.PI * 2),
      half = (p: number) => Math.floor((p - Math.PI / 2) / Math.PI);
    this.stride = next;
    if (walking && c.grounded && !c.biking && speed > 0.4 && half(next) !== half(from))
      sfx.playFootstep(this.walk.surface(c.pos.x, c.pos.z, c.feet), c.sprinting);

    this.loops += dt;
    if (this.loops >= LOOPS_EVERY) {
      const alt = walking || ride ? 0 : c.pos.y - (this.walk.approxGround(c.pos.x, c.pos.z) ?? c.pos.y);
      sfx.updateAmbience(this.loops, alt, ride ? 0 : c.mode === 'fly' ? c.vel.length() : speed);
      sfx.updateBikeLoop(walking && c.biking && c.grounded, speed);
      if (ride) sfx.updateBusEngine(true, ride.speed, Math.max(0, Math.min(1, ((ride.speed - this.busSpeed) / this.loops) * 0.7)));
      if (ride) this.busSpeed = ride.speed;
      this.loops = 0;
    }
  }

  /** A resident came within reach ('' when none is): they say hello once. */
  greet(id: string) {
    if (id === this.greeted) return;
    this.greeted = id;
    if (!id || performance.now() < this.quietUntil) return;
    this.call(id);
  }
  /** Each resident keeps their own voice. */
  call(id: string) {
    this.cue();
    if (id.startsWith('dog')) sfx.playDogBark();
    else sfx.playCatMeow([...id].reduce((n, c) => n * 1.7 + c.charCodeAt(0), 0) % 997);
  }

  private bus(ride: RidePose | null) {
    if (this.busTaken) {
      this.wasRiding = false;
      return;
    }
    if (!!ride !== this.wasRiding) {
      this.wasRiding = !!ride;
      this.cue();
      if (ride) sfx.playEzLinkBeep();
      else sfx.updateBusEngine(false, 0, 0);
      sfx.playBusDoor(!ride);
      this.wasAtStop = ride?.atStop ?? false;
      this.busSpeed = ride?.speed ?? 0;
      return;
    }
    if (!ride || ride.atStop === this.wasAtStop) return;
    this.wasAtStop = ride.atStop;
    if (ride.atStop) {
      sfx.playBusBrakeSqueal();
      sfx.playStopChime();
    }
    sfx.playBusDoor(ride.atStop);
  }
}
