/**
 * Zero-asset procedural Web Audio API sound & Singapore campus ambience engine.
 *
 * All sounds are synthesized in real time via Web Audio API primitives with a
 * master lowpass + DynamicsCompressor bus so nothing clips or sounds harsh.
 * Safe no-op in headless/Node environments without AudioContext.
 */

export type FootstepSurface = 'road' | 'grass' | 'deck';
export type StuntTier = 'nice' | 'sick' | 'legendary';
export type EmoteSoundKind = 'wave' | 'dance' | 'sit' | 'honk';
export type ToastSoundKind = 'info' | 'good' | 'warn';

const MUTE_STORAGE_KEY = 'nus-audio-muted';
const MUTE_RAMP_SECONDS = 0.06;
const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'] as const;
const DEFAULT_MASTER_VOLUME = 0.85;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

function safeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}

function hashSeed(seed: number): number {
  const s = Number.isFinite(seed) ? seed : 0;
  const x = Math.sin(s * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function readStoredMute(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(MUTE_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

function writeStoredMute(muted: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in sandboxed iframes / private browsing / SSR.
  }
}

interface AmbienceNodes {
  breezeSource: AudioBufferSourceNode;
  breezeFilter: BiquadFilterNode;
  breezeLfo: OscillatorNode;
  breezeLfoGain: GainNode;
  breezeGain: GainNode;
  cicadaSource: AudioBufferSourceNode;
  cicadaFilter: BiquadFilterNode;
  cicadaAmpMod: GainNode;
  cicadaLfo: OscillatorNode;
  cicadaLfoGain: GainNode;
  cicadaGain: GainNode;
}

interface BikeLoopNodes {
  whirSource: AudioBufferSourceNode;
  whirFilter: BiquadFilterNode;
  whirGain: GainNode;
}

interface BusEngineNodes {
  oscMain: OscillatorNode;
  oscSub: OscillatorNode;
  oscChug: OscillatorNode;
  oscMainGain: GainNode;
  oscSubGain: GainNode;
  oscChugGain: GainNode;
  intakeSource: AudioBufferSourceNode;
  intakeFilter: BiquadFilterNode;
  intakeGain: GainNode;
  filter: BiquadFilterNode;
  masterGain: GainNode;
}

export class CampusAudio {
  private ctx: AudioContext | null = null;
  private masterPreGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterOutGain: GainNode | null = null;
  private masterMuteGain: GainNode | null = null;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private brownNoise: AudioBuffer | null = null;

  private ambience: AmbienceNodes | null = null;
  private bikeLoop: BikeLoopNodes | null = null;
  private busEngine: BusEngineNodes | null = null;

  private _muted: boolean = readStoredMute();
  private masterVolume: number = DEFAULT_MASTER_VOLUME;
  private unlocked = false;
  private muteTimer = 0;
  private suspendedByPause = false;
  private disposed = false;

  // Ambience & continuous-loop state
  private koelTimer = 7 + Math.random() * 8;
  private lastBikeTime = -1;
  private prevBikeSpeed = 0;
  private ratchetAccum = 0;

  // Anti-spam guards (AudioContext time in seconds)
  private lastFootstepTime = -1;
  private lastBrakeSquealTime = -1;
  private lastWingFlapTime = -1;
  private lastSirenChirpTime = -1;
  /** Cuts short whoever is speaking. */
  private hush: (() => void) | null = null;
  private lastLandTime = -1;

  // Bound browser lifecycle handlers
  private readonly handleFirstInteraction = (): void => {
    this.unlock();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.pauseAll();
    } else if (this.suspendedByPause && this.unlocked && !this.disposed) {
      this.resume();
    }
  };

  private readonly handleWindowFocus = (): void => {
    if (this.suspendedByPause && this.unlocked && !this.disposed) {
      this.resume();
    }
  };

  private listenersAttached = false;

  constructor() {
    this.attachBrowserListeners();
  }

  // ---------------------------------------------------------------------------
  // 1. Master control & lifecycle
  // ---------------------------------------------------------------------------

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    const next = Boolean(value);
    this._muted = next;
    writeStoredMute(next);
    this.applyMuteGain(true);
    if (this.muteTimer) window.clearTimeout(this.muteTimer);
    // Muted sound costs nothing: the whole context sleeps once the fade is done.
    this.muteTimer = next ? window.setTimeout(() => this.pauseAll(), MUTE_RAMP_SECONDS * 1000 + 40) : 0;
  }

  toggleMute(): boolean {
    const next = !this._muted;
    this.muted = next;
    if (!next) {
      this.unlock();
    }
    return this._muted;
  }

  setMasterVolume(v: number): void {
    this.masterVolume = clamp(v, 0, 1);
    if (!this.ctx || !this.masterOutGain) return;
    const now = this.ctx.currentTime;
    this.masterOutGain.gain.cancelScheduledValues(now);
    this.masterOutGain.gain.setValueAtTime(this.masterOutGain.gain.value, now);
    this.masterOutGain.gain.linearRampToValueAtTime(this.masterVolume, now + 0.04);
  }

  unlock(): void {
    if (this.disposed || this._muted || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.unlocked = true;
    this.suspendedByPause = false;
    // A touch only counts as a gesture when it ends, so keep listening until the context really runs.
    if (ctx.state === 'running') this.detachInteractionListeners();
    else {
      ctx.resume().then(
        () => this.detachInteractionListeners(),
        () => {},
      );
    }
    this.applyMuteGain(true);
  }

  resume(): void {
    if (this.disposed || !this.unlocked || !this.ctx || this._muted) return;
    this.suspendedByPause = false;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    this.applyMuteGain(true);
  }

  pauseAll(): void {
    if (this.disposed || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.ambience) {
      this.rampParam(this.ambience.breezeGain.gain, 0, now, 0.025);
      this.rampParam(this.ambience.cicadaGain.gain, 0, now, 0.025);
    }
    if (this.bikeLoop) {
      this.rampParam(this.bikeLoop.whirGain.gain, 0, now, 0.025);
    }
    if (this.busEngine) {
      this.rampParam(this.busEngine.masterGain.gain, 0, now, 0.03);
    }

    this.lastBikeTime = -1;
    this.ratchetAccum = 0;
    this.suspendedByPause = true;

    if (this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detachAllListeners();

    if (this.ambience) {
      this.stopAndDisconnect(this.ambience.breezeSource);
      this.stopAndDisconnect(this.ambience.breezeLfo);
      this.stopAndDisconnect(this.ambience.cicadaSource);
      this.stopAndDisconnect(this.ambience.cicadaLfo);
      this.safeDisconnect(this.ambience.breezeFilter);
      this.safeDisconnect(this.ambience.breezeLfoGain);
      this.safeDisconnect(this.ambience.breezeGain);
      this.safeDisconnect(this.ambience.cicadaFilter);
      this.safeDisconnect(this.ambience.cicadaAmpMod);
      this.safeDisconnect(this.ambience.cicadaLfoGain);
      this.safeDisconnect(this.ambience.cicadaGain);
      this.ambience = null;
    }

    if (this.bikeLoop) {
      this.stopAndDisconnect(this.bikeLoop.whirSource);
      this.safeDisconnect(this.bikeLoop.whirFilter);
      this.safeDisconnect(this.bikeLoop.whirGain);
      this.bikeLoop = null;
    }

    if (this.busEngine) {
      this.stopAndDisconnect(this.busEngine.oscMain);
      this.stopAndDisconnect(this.busEngine.oscSub);
      this.stopAndDisconnect(this.busEngine.oscChug);
      this.stopAndDisconnect(this.busEngine.intakeSource);
      this.safeDisconnect(this.busEngine.oscMainGain);
      this.safeDisconnect(this.busEngine.oscSubGain);
      this.safeDisconnect(this.busEngine.oscChugGain);
      this.safeDisconnect(this.busEngine.intakeFilter);
      this.safeDisconnect(this.busEngine.intakeGain);
      this.safeDisconnect(this.busEngine.filter);
      this.safeDisconnect(this.busEngine.masterGain);
      this.busEngine = null;
    }

    this.safeDisconnect(this.masterPreGain);
    this.safeDisconnect(this.masterFilter);
    this.safeDisconnect(this.compressor);
    this.safeDisconnect(this.masterOutGain);
    this.safeDisconnect(this.masterMuteGain);

    this.masterPreGain = null;
    this.masterFilter = null;
    this.compressor = null;
    this.masterOutGain = null;
    this.masterMuteGain = null;
    this.whiteNoise = null;
    this.pinkNoise = null;
    this.brownNoise = null;

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Singapore Campus Ambience loop
  // ---------------------------------------------------------------------------

  updateAmbience(dt: number, altitudeAboveGround: number, speed: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const safeDt = clamp(dt, 0, 0.25);
    const alt = safeNonNegative(altitudeAboveGround, 0);
    const spd = safeNonNegative(speed, 0);

    const nodes = this.ensureAmbienceNodes(ctx);
    const now = ctx.currentTime;

    // Gentle warm outdoor breeze, breezier at altitude or high speed
    const altFactor = clamp(alt / 70, 0, 1);
    const speedFactor = clamp(spd / 28, 0, 1);
    const windIntensity = clamp(altFactor * 0.72 + speedFactor * 0.58, 0, 1);

    const breezeTargetGain = 0.02 + windIntensity * 0.105;
    const breezeCutoff = 340 + windIntensity * 1120;

    nodes.breezeGain.gain.setTargetAtTime(breezeTargetGain, now, 0.14);
    nodes.breezeFilter.frequency.setTargetAtTime(breezeCutoff, now, 0.14);

    // Ultra-subtle tropical cicada shimmer near ground level
    const groundProximity = 1 - clamp((alt - 10) / 35, 0, 1);
    const speedDuck = 1 - clamp(spd / 35, 0, 0.55);
    const cicadaTargetGain = 0.0085 * groundProximity * speedDuck;
    nodes.cicadaGain.gain.setTargetAtTime(cicadaTargetGain, now, 0.25);

    // Occasional Singapore Asian Koel bird ("uwu-UWU!" / "ko-el!")
    if (alt < 65 && safeDt > 0) {
      this.koelTimer -= safeDt;
      if (this.koelTimer <= 0) {
        this.koelTimer = 18 + Math.random() * 17; // 18–35 seconds
        this.playAsianKoel(ctx, now, clamp(1 - alt / 75, 0.25, 1));
      }
    }
  }

  private playAsianKoel(ctx: AudioContext, startTime: number, proximity: number): void {
    const bus = this.masterPreGain;
    if (!bus) return;

    // Classic Singapore koel: 3 or 4 rising two-note flute-like calls ("ko-el! / uwu-UWU!")
    const callCount = Math.random() < 0.55 ? 3 : 4;
    const baseFreq = 610 + Math.random() * 60;
    const panValue = (Math.random() * 2 - 1) * 0.7;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, startTime);
    filter.Q.setValueAtTime(0.7, startTime);

    const outNode = this.connectWithOptionalPan(ctx, filter, bus, panValue);
    let lastEnd = startTime;

    for (let i = 0; i < callCount; i++) {
      const t0 = startTime + i * 0.68;
      // Each repeat climbs gently in pitch & intensity, iconic koel crescendo
      const f = baseFreq + i * 68;
      const amp = (0.024 + i * 0.0055) * proximity;

      // Syllable 1: soft "u-wu / ko-"
      this.scheduleKoelSyllable(ctx, filter, t0, 0.13, f * 0.87, f * 1.03, amp * 0.72);
      // Syllable 2: expressive rising "-WU! / -el!"
      this.scheduleKoelSyllable(ctx, filter, t0 + 0.17, 0.27, f * 0.96, f * 1.38, amp);
      lastEnd = t0 + 0.52;
    }

    // Disconnect shared filter/panner cleanly after final call finishes
    const cleanupOsc = ctx.createOscillator();
    const silent = ctx.createGain();
    silent.gain.setValueAtTime(0, startTime);
    cleanupOsc.connect(silent);
    silent.connect(filter);
    cleanupOsc.start(startTime);
    cleanupOsc.stop(lastEnd + 0.05);
    cleanupOsc.onended = () => {
      this.safeDisconnect(cleanupOsc);
      this.safeDisconnect(silent);
      this.safeDisconnect(filter);
      if (outNode !== filter) this.safeDisconnect(outNode);
    };
  }

  private scheduleKoelSyllable(
    ctx: AudioContext,
    dest: AudioNode,
    t0: number,
    dur: number,
    fStart: number,
    fPeak: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const harmGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'sine';
    harmonic.type = 'sine';

    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + dur * 0.78);
    osc.frequency.exponentialRampToValueAtTime(fPeak * 0.96, t0 + dur);

    harmonic.frequency.setValueAtTime(fStart * 2, t0);
    harmonic.frequency.exponentialRampToValueAtTime(fPeak * 2, t0 + dur * 0.78);
    harmonic.frequency.exponentialRampToValueAtTime(fPeak * 1.92, t0 + dur);
    harmGain.gain.setValueAtTime(0.11, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + dur * 0.22);
    env.gain.setValueAtTime(peakGain * 0.9, t0 + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    env.connect(dest);

    osc.start(t0);
    harmonic.start(t0);
    osc.stop(t0 + dur + 0.02);
    harmonic.stop(t0 + dur + 0.02);

    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(harmonic);
      this.safeDisconnect(harmGain);
      this.safeDisconnect(env);
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Player movement SFX
  // ---------------------------------------------------------------------------

  playFootstep(surface: FootstepSurface, sprinting: boolean): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (now - this.lastFootstepTime < 0.065) return;
    this.lastFootstepTime = now;

    const pitchVar = 0.88 + Math.random() * 0.24;
    const volVar = 0.86 + Math.random() * 0.28;
    const sprintBoost = sprinting ? 1.32 : 1.0;
    const gainScale = volVar * sprintBoost;

    switch (surface) {
      case 'road': {
        // Crisp rubber-sole tap + punchy asphalt thud
        this.playNoiseBurst(ctx, this.whiteNoise, {
          startTime: now,
          duration: 0.03,
          filterType: 'bandpass',
          freqStart: (sprinting ? 1360 : 1080) * pitchVar,
          freqEnd: 720 * pitchVar,
          q: 1.5,
          gain: 0.105 * gainScale,
          attack: 0.002,
        });
        this.playToneSweep(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.045,
          freqStart: 138 * pitchVar,
          freqEnd: 54 * pitchVar,
          gain: 0.135 * gainScale,
          attack: 0.002,
        });
        break;
      }
      case 'grass': {
        // Crisp brushy foliage swish + damped earth thump
        this.playNoiseBurst(ctx, this.pinkNoise, {
          startTime: now,
          duration: 0.068,
          filterType: 'bandpass',
          freqStart: (sprinting ? 2150 : 1720) * pitchVar,
          freqEnd: 1020 * pitchVar,
          q: 1.1,
          gain: 0.115 * gainScale,
          attack: 0.006,
        });
        this.playToneSweep(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.056,
          freqStart: 98 * pitchVar,
          freqEnd: 44 * pitchVar,
          gain: 0.092 * gainScale,
          attack: 0.003,
        });
        break;
      }
      case 'deck': {
        // Tiled floors, stairs and bridges: crisp, snappy tap
        this.playNoiseBurst(ctx, this.whiteNoise, {
          startTime: now,
          duration: 0.024,
          filterType: 'bandpass',
          freqStart: 1980 * pitchVar,
          freqEnd: 1220 * pitchVar,
          q: 1.7,
          gain: 0.095 * gainScale,
          attack: 0.002,
        });
        this.playToneSweep(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.048,
          freqStart: 210 * pitchVar,
          freqEnd: 108 * pitchVar,
          gain: 0.125 * gainScale,
          attack: 0.002,
        });
        break;
      }
    }
  }

  playJump(biking = false): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const pitchVar = 0.96 + Math.random() * 0.08;

    // Snappy upward springy whoosh
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.135,
      freqStart: (biking ? 255 : 205) * pitchVar,
      freqEnd: (biking ? 610 : 495) * pitchVar,
      gain: 0.145,
      attack: 0.005,
    });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.11,
      filterType: 'bandpass',
      freqStart: 850,
      freqEnd: 2650,
      q: 1.35,
      gain: 0.085,
      attack: 0.008,
    });

    if (biking) {
      // Snappy bike suspension spring + metallic spoke ping
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.008,
        duration: 0.105,
        freqStart: 360 * pitchVar,
        freqEnd: 790 * pitchVar,
        gain: 0.095,
        attack: 0.004,
      });
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now,
        duration: 0.07,
        freqStart: 2050 * pitchVar,
        freqEnd: 1820 * pitchVar,
        gain: 0.045,
      });
    }
  }

  playLand(impactSpeed: number): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (now - this.lastLandTime < 0.08) return;
    this.lastLandTime = now;

    const intensity = clamp(safeNonNegative(impactSpeed, 4) / 14, 0.18, 1.0);
    const dur = 0.085 + intensity * 0.08;

    // Tight, grounded low impact thud
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: dur,
      freqStart: 118 + intensity * 44,
      freqEnd: 32,
      gain: 0.15 + intensity * 0.2,
      attack: 0.002,
    });

    // Crisp shoe/tire impact grit
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.055 + intensity * 0.055,
      filterType: 'bandpass',
      freqStart: 620 + intensity * 780,
      freqEnd: 260,
      q: 0.9,
      gain: 0.075 + intensity * 0.12,
      attack: 0.002,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Campus Bicycle SFX
  // ---------------------------------------------------------------------------

  playBikeBell(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Bright metallic commuter double "ring-ring!"
    this.triggerBellStrike(ctx, now, 0.44, 0.9);
    this.triggerBellStrike(ctx, now + 0.115, 0.68, 1.0);
  }

  private triggerBellStrike(ctx: AudioContext, t0: number, decay: number, scale: number): void {
    if (!this.masterPreGain) return;

    // Tiny mechanical thumb-lever click
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: t0,
      duration: 0.014,
      filterType: 'highpass',
      freqStart: 2800,
      freqEnd: 2800,
      q: 1.0,
      gain: 0.045 * scale,
    });

    // Metallic inharmonic bell partials
    const partials: ReadonlyArray<readonly [number, number, number]> = [
      [1215, 0.032, decay * 0.7],
      [2435, 0.115, decay],
      [4918, 0.052, decay * 0.62],
      [6575, 0.024, decay * 0.4],
    ];

    for (const [freq, amp, d] of partials) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(amp * scale, t0 + 0.0025);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

      osc.connect(env);
      env.connect(this.masterPreGain);
      osc.start(t0);
      osc.stop(t0 + d + 0.02);
      osc.onended = () => {
        this.safeDisconnect(osc);
        this.safeDisconnect(env);
      };
    }
  }

  updateBikeLoop(active: boolean, speed: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const spd = safeNonNegative(speed, 0);
    const now = ctx.currentTime;

    if (!active) {
      if (this.bikeLoop) {
        this.bikeLoop.whirGain.gain.setTargetAtTime(0, now, 0.06);
      }
      this.lastBikeTime = -1;
      this.prevBikeSpeed = 0;
      this.ratchetAccum = 0;
      return;
    }

    const nodes = this.ensureBikeLoopNodes(ctx);
    const speedNorm = clamp(spd / 18, 0, 1);

    // Subtle pleasant tire whir
    const whirTarget = spd < 0.25 ? 0 : 0.008 + speedNorm * 0.042;
    const whirFreq = 260 + speedNorm * 820;
    nodes.whirGain.gain.setTargetAtTime(whirTarget, now, 0.07);
    nodes.whirFilter.frequency.setTargetAtTime(whirFreq, now, 0.07);

    // Soft freewheel hub ratchet click (stronger when coasting/decelerating)
    const dt = this.lastBikeTime >= 0 ? clamp(now - this.lastBikeTime, 0, 0.1) : 0;
    this.lastBikeTime = now;

    if (spd > 0.7 && dt > 0) {
      const coasting = spd <= this.prevBikeSpeed + 0.06;
      const clickRate = clamp(spd * 1.9, 6, 19); // clicks per second
      this.ratchetAccum += dt * clickRate;
      if (this.ratchetAccum >= 1) {
        this.ratchetAccum = this.ratchetAccum % 1;
        this.playFreewheelClick(ctx, now, coasting ? 0.024 : 0.008, speedNorm);
      }
    } else {
      this.ratchetAccum = 0;
    }

    this.prevBikeSpeed = spd;
  }

  private playFreewheelClick(
    ctx: AudioContext,
    t0: number,
    gain: number,
    speedNorm: number,
  ): void {
    if (!this.masterPreGain) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    const base = 2400 + speedNorm * 750 + (Math.random() - 0.5) * 180;
    osc.frequency.setValueAtTime(base, t0);
    osc.frequency.exponentialRampToValueAtTime(base * 0.52, t0 + 0.011);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.0012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.012);

    osc.connect(env);
    env.connect(this.masterPreGain);
    osc.start(t0);
    osc.stop(t0 + 0.018);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(env);
    };
  }

  playStuntChime(tier: StuntTier): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    if (tier === 'nice') {
      // Bright C-major triad sparkle
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        this.playChimeNote(ctx, now + i * 0.062, freq, 0.24, 0.11, 'triangle');
      });
    } else if (tier === 'sick') {
      // Energetic D-major 9th arpeggio
      const notes = [587.33, 739.99, 880.0, 1174.66];
      notes.forEach((freq, i) => {
        const isTop = i === notes.length - 1;
        this.playChimeNote(ctx, now + i * 0.052, freq, isTop ? 0.42 : 0.24, 0.125, 'triangle');
      });
    } else {
      // Legendary 6-note fanfare + warm shimmer chord
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      notes.forEach((freq, i) => {
        const isLast = i === notes.length - 1;
        this.playChimeNote(ctx, now + i * 0.048, freq, isLast ? 0.62 : 0.26, 0.13, 'triangle');
      });
      // Shimmer chord under the final peak
      const chordTime = now + 0.24;
      for (const freq of [523.25, 783.99, 1046.5]) {
        this.playChimeNote(ctx, chordTime, freq, 0.65, 0.055, 'sine');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. ISB Bus Simulator SFX (busdriver.sg style!)
  // ---------------------------------------------------------------------------

  updateBusEngine(active: boolean, speed: number, throttle: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (!active) {
      if (this.busEngine) {
        this.busEngine.masterGain.gain.setTargetAtTime(0, now, 0.12);
      }
      return;
    }

    const nodes = this.ensureBusEngineNodes(ctx);
    const spd = clamp(safeNonNegative(speed, 0), 0, 35);
    const thr = clamp(throttle, 0, 1);
    const speedNorm = clamp(spd / 22, 0, 1);

    // Warm low-frequency diesel firing frequency + simulated automatic gear shift warmth
    const gearMod = 1 - 0.18 * Math.floor(speedNorm * 2.9) / 2;
    const baseFreq = (52 + speedNorm * 52 * gearMod) + thr * 16;

    nodes.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.08);
    nodes.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);
    nodes.oscChug.frequency.setTargetAtTime(baseFreq * 1.506, now, 0.08);

    // Filter opens under throttle for warm diesel growl
    const cutoff = 300 + speedNorm * 200 + thr * 180;
    nodes.filter.frequency.setTargetAtTime(cutoff, now, 0.08);

    // Subtle diesel air-intake rumble scales with throttle
    nodes.intakeFilter.frequency.setTargetAtTime(175 + thr * 210 + speedNorm * 90, now, 0.09);
    nodes.intakeGain.gain.setTargetAtTime(0.06 + thr * 0.11, now, 0.09);

    // Overall comfortable warm engine level
    const targetLevel = 0.08 + speedNorm * 0.045 + thr * 0.055;
    nodes.masterGain.gain.setTargetAtTime(targetLevel, now, 0.09);
  }

  playBusHorn(wacky = false): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    if (!wacky) {
      // Punchy Singapore double-tone bus air horn ("HONK-HONK!")
      this.playAirHornBlast(ctx, now, 0.145, 370, 466.16, 0.17);
      this.playAirHornBlast(ctx, now + 0.205, 0.33, 370, 466.16, 0.185);
      return;
    }

    // Wacky cheeky bus-uncle novelty horn ("La Cucaracha" bounce!)
    const motif: ReadonlyArray<readonly [number, number, number]> = [
      // [offsetSec, durationSec, rootFreqHz]
      [0.0, 0.085, 523.25],  // C5
      [0.105, 0.085, 523.25], // C5
      [0.21, 0.085, 523.25],  // C5
      [0.32, 0.21, 698.46],   // F5!
      [0.56, 0.14, 880.0],    // A5!
      [0.73, 0.085, 523.25],  // C5
      [0.84, 0.24, 698.46],   // F5!!
    ];

    for (const [offset, dur, root] of motif) {
      this.playAirHornBlast(ctx, now + offset, dur, root, root * 1.2599, 0.13, true);
    }
  }

  private playAirHornBlast(
    ctx: AudioContext,
    t0: number,
    dur: number,
    f1: number,
    f2: number,
    gain: number,
    cheekyScoop = false,
  ): void {
    if (!this.masterPreGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2250, t0);
    filter.Q.setValueAtTime(2.2, t0);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.014);
    env.gain.setValueAtTime(gain * 0.94, t0 + Math.max(0.025, dur - 0.032));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.03);

    filter.connect(env);
    env.connect(this.masterPreGain);

    const oscs: OscillatorNode[] = [];
    const oscGains: GainNode[] = [];
    const freqs = [f1, f1 * 1.004, f2, f2 * 0.996];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      if (cheekyScoop) {
        osc.frequency.setValueAtTime(f * 0.95, t0);
        osc.frequency.exponentialRampToValueAtTime(f, t0 + 0.025);
      } else {
        osc.frequency.setValueAtTime(f, t0);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx % 2 === 0 ? 0.3 : 0.16, t0);
      osc.connect(g);
      g.connect(filter);
      osc.start(t0);
      osc.stop(t0 + dur + 0.045);
      oscs.push(osc);
      oscGains.push(g);
    });

    oscs[0].onended = () => {
      for (const o of oscs) this.safeDisconnect(o);
      for (const g of oscGains) this.safeDisconnect(g);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playBusDoor(opening: boolean): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    if (opening) {
      // Pneumatic air-release hiss ("pssshhh!") + mechanical folding-door clunk
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: now,
        duration: 0.38,
        filterType: 'bandpass',
        freqStart: 2900,
        freqEnd: 1350,
        q: 1.5,
        gain: 0.11,
        attack: 0.015,
      });
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.25,
        duration: 0.075,
        freqStart: 145,
        freqEnd: 62,
        gain: 0.13,
      });
      this.playNoiseBurst(ctx, this.pinkNoise, {
        startTime: now + 0.25,
        duration: 0.05,
        filterType: 'lowpass',
        freqStart: 520,
        freqEnd: 240,
        q: 1.0,
        gain: 0.09,
      });
    } else {
      // Closing pneumatic pressure hiss + solid rubber-seal clunk
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: now,
        duration: 0.34,
        filterType: 'bandpass',
        freqStart: 1500,
        freqEnd: 2650,
        q: 1.7,
        gain: 0.095,
        attack: 0.02,
      });
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now + 0.31,
        duration: 0.09,
        freqStart: 132,
        freqEnd: 48,
        gain: 0.17,
      });
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.315,
        duration: 0.035,
        freqStart: 420,
        freqEnd: 240,
        gain: 0.065,
      });
    }
  }

  playEzLinkBeep(fareOk = true): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    if (fareOk) {
      // Iconic Singapore MRT/bus EZ-Link crisp ~2.4 kHz clean double-chirp
      this.playPiezoBeep(ctx, now, 2410, 0.058, 0.13);
      this.playPiezoBeep(ctx, now + 0.095, 2410, 0.072, 0.13);
    } else {
      // Sad low card-reader error "boop-boop"
      this.playFilteredBeep(ctx, now, 510, 0.11, 0.125);
      this.playFilteredBeep(ctx, now + 0.165, 370, 0.18, 0.13);
    }
  }

  private playPiezoBeep(
    ctx: AudioContext,
    t0: number,
    freq: number,
    dur: number,
    gain: number,
  ): void {
    if (!this.masterPreGain) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.003);
    env.gain.setValueAtTime(gain, t0 + Math.max(0.006, dur - 0.005));
    env.gain.linearRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env);
    env.connect(this.masterPreGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(env);
    };
  }

  private playFilteredBeep(
    ctx: AudioContext,
    t0: number,
    freq: number,
    dur: number,
    gain: number,
  ): void {
    if (!this.masterPreGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.006);
    env.gain.setValueAtTime(gain * 0.9, t0 + Math.max(0.01, dur - 0.015));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterPreGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.015);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playStopChime(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Gentle two-tone bus stop announcement chime ("ding-dong!")
    this.playChimeNote(ctx, now, 659.25, 0.55, 0.125, 'sine');        // E5
    this.playChimeNote(ctx, now + 0.24, 523.25, 0.85, 0.135, 'sine'); // C5
  }

  playBusBrakeSqueal(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (now - this.lastBrakeSquealTime < 0.22) return;
    this.lastBrakeSquealTime = now;

    // Brief subtle air-brake release hiss + soft damped brake sigh (never harsh)
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.22,
      filterType: 'bandpass',
      freqStart: 1950,
      freqEnd: 1050,
      q: 1.8,
      gain: 0.085,
      attack: 0.012,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.015,
      duration: 0.16,
      freqStart: 1720,
      freqEnd: 1460,
      gain: 0.022,
      attack: 0.025,
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Cats & Puffin SFX
  // ---------------------------------------------------------------------------

  playCatMeow(seed?: number): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Deterministic per-cat register when seed is provided, plus subtle natural inflection
    const catVoice = seed !== undefined ? hashSeed(seed) : Math.random();
    const liveJitter = 0.97 + Math.random() * 0.06;

    // Voice pitch spans from mellow chonky uncle cat (~400 Hz) to tiny soprano (~700 Hz)
    const baseFreq = (405 + catVoice * 295) * liveJitter;
    const dur = 0.34 + (1 - catVoice) * 0.14;

    // Glottal source with expressive rising-falling pitch contour + gentle vibrato
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * 0.88, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + dur * 0.34);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.12, now + dur * 0.65);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.86, now + dur);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.8 + catVoice * 1.6, now);
    vibGain.gain.setValueAtTime(7.5, now);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Dual vocal formant filters ("m-ee-aa-ow")
    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.Q.setValueAtTime(4.2, now);
    formant1.frequency.setValueAtTime(720, now);
    formant1.frequency.exponentialRampToValueAtTime(1280, now + dur * 0.35);
    formant1.frequency.exponentialRampToValueAtTime(620, now + dur);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.Q.setValueAtTime(5.2, now);
    formant2.frequency.setValueAtTime(1750, now);
    formant2.frequency.exponentialRampToValueAtTime(2450, now + dur * 0.35);
    formant2.frequency.exponentialRampToValueAtTime(1250, now + dur);

    const f1Gain = ctx.createGain();
    const f2Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.75, now);
    f2Gain.gain.setValueAtTime(0.38, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.19, now + dur * 0.14);
    env.gain.setValueAtTime(0.17, now + dur * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(formant1);
    osc.connect(formant2);
    formant1.connect(f1Gain);
    formant2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(this.masterPreGain);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);

    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(vib);
      this.safeDisconnect(vibGain);
      this.safeDisconnect(formant1);
      this.safeDisconnect(formant2);
      this.safeDisconnect(f1Gain);
      this.safeDisconnect(f2Gain);
      this.safeDisconnect(env);
    };

    // Brief soft happy purr rumble right after the meow
    this.playSoftPurr(ctx, now + dur * 0.45, 0.48);
  }

  private playSoftPurr(ctx: AudioContext, t0: number, dur: number): void {
    if (!this.masterPreGain || !this.brownNoise) return;

    const src = ctx.createBufferSource();
    src.buffer = this.brownNoise;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, t0);

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    const amp = ctx.createGain();
    const env = ctx.createGain();

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(25, t0);
    lfoDepth.gain.setValueAtTime(0.45, t0);
    amp.gain.setValueAtTime(0.55, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.07, t0 + 0.09);
    env.gain.setValueAtTime(0.065, t0 + dur - 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    lfo.connect(lfoDepth);
    lfoDepth.connect(amp.gain);
    src.connect(lp);
    lp.connect(amp);
    amp.connect(env);
    env.connect(this.masterPreGain);

    src.start(t0);
    lfo.start(t0);
    src.stop(t0 + dur + 0.02);
    lfo.stop(t0 + dur + 0.02);

    src.onended = () => {
      this.safeDisconnect(src);
      this.safeDisconnect(lp);
      this.safeDisconnect(lfo);
      this.safeDisconnect(lfoDepth);
      this.safeDisconnect(amp);
      this.safeDisconnect(env);
    };
  }

  playDogBark(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Happy double "woof-woof!" for Puffin the campus dog
    this.playSingleWoof(ctx, now, 1.0);
    this.playSingleWoof(ctx, now + 0.185, 1.09);
  }

  private playSingleWoof(ctx: AudioContext, t0: number, pitchScale: number): void {
    if (!this.masterPreGain) return;
    const dur = 0.135;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(225 * pitchScale, t0);
    osc.frequency.exponentialRampToValueAtTime(335 * pitchScale, t0 + 0.032);
    osc.frequency.exponentialRampToValueAtTime(140 * pitchScale, t0 + dur);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.setValueAtTime(2.8, t0);
    formant.frequency.setValueAtTime(560 * pitchScale, t0);
    formant.frequency.exponentialRampToValueAtTime(940 * pitchScale, t0 + 0.03);
    formant.frequency.exponentialRampToValueAtTime(390 * pitchScale, t0 + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.24, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(formant);
    formant.connect(env);
    env.connect(this.masterPreGain);

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(formant);
      this.safeDisconnect(env);
    };

    // Breathy fuzzy puff on attack
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: t0,
      duration: 0.065,
      filterType: 'bandpass',
      freqStart: 980 * pitchScale,
      freqEnd: 520 * pitchScale,
      q: 1.5,
      gain: 0.085,
      attack: 0.006,
    });
  }

  // ---------------------------------------------------------------------------
  // 7. Wacky / World / UI SFX
  // ---------------------------------------------------------------------------

  playKopiBoost(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    // 1. Hilarious quick kopi slurp! (bubbly rising resonant noise sweep)
    if (this.whiteNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(5.5, now);
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(2950, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(1750, now + 0.19);

      const bubbleLfo = ctx.createOscillator();
      const bubbleDepth = ctx.createGain();
      const modGain = ctx.createGain();
      const env = ctx.createGain();

      bubbleLfo.type = 'sine';
      bubbleLfo.frequency.setValueAtTime(30, now);
      bubbleDepth.gain.setValueAtTime(0.45, now);
      modGain.gain.setValueAtTime(0.55, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.195);

      bubbleLfo.connect(bubbleDepth);
      bubbleDepth.connect(modGain.gain);
      src.connect(bp);
      bp.connect(modGain);
      modGain.connect(env);
      env.connect(this.masterPreGain);

      src.start(now);
      bubbleLfo.start(now);
      src.stop(now + 0.21);
      bubbleLfo.stop(now + 0.21);

      src.onended = () => {
        this.safeDisconnect(src);
        this.safeDisconnect(bp);
        this.safeDisconnect(bubbleLfo);
        this.safeDisconnect(bubbleDepth);
        this.safeDisconnect(modGain);
        this.safeDisconnect(env);
      };
    }

    // 2. Rising energetic caffeine power-up synth chord!
    const arp = [523.25, 659.25, 783.99, 1046.5];
    arp.forEach((freq, i) => {
      this.playChimeNote(ctx, now + 0.15 + i * 0.045, freq, 0.28, 0.11, 'triangle');
    });
    const chordStart = now + 0.31;
    for (const freq of [523.25, 783.99, 1046.5, 1318.51]) {
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: chordStart,
        duration: 0.42,
        freqStart: freq * 0.985,
        freqEnd: freq,
        gain: 0.058,
        attack: 0.015,
      });
    }
  }

  /** Mala hits: a sizzle that swells, then a yelp. */
  playSizzle(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.75,
      filterType: 'bandpass',
      freqStart: 2600,
      freqEnd: 4200,
      q: 0.9,
      gain: 0.07,
      attack: 0.12,
    });
    for (let i = 0; i < 3; i++) {
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.34 + i * 0.13,
        duration: 0.11,
        freqStart: 430 + i * 60,
        freqEnd: 760 + i * 90,
        gain: 0.1,
        attack: 0.01,
      });
    }
  }

  /** A rubber stamp hitting paper. The caller adds the chime. */
  playStamp(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playToneSweep(ctx, { type: 'sine', startTime: now, duration: 0.11, freqStart: 150, freqEnd: 48, gain: 0.26 });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.06,
      filterType: 'lowpass',
      freqStart: 1300,
      freqEnd: 400,
      q: 0.8,
      gain: 0.12,
    });
  }

  /** Bad bike landing: tyre scrub and a rattle that dies away. */
  playWobble(): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.34,
      filterType: 'bandpass',
      freqStart: 1150,
      freqEnd: 520,
      q: 2.4,
      gain: 0.13,
    });
    for (let i = 0; i < 5; i++) {
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.05 + i * (0.07 + i * 0.014),
        duration: 0.05,
        freqStart: i % 2 ? 620 : 480,
        freqEnd: 300,
        gain: 0.07 * (1 - i * 0.16),
      });
    }
  }

  /** Two to four quick clucks. `alarm` ends in a squawk. */
  playCluck(alarm: boolean): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime,
      n = alarm ? 2 : 2 + Math.floor(Math.random() * 3),
      f = 520 + Math.random() * 120;
    for (let i = 0; i < n; i++) {
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + i * 0.1,
        duration: 0.06,
        freqStart: f * (1 + Math.random() * 0.1),
        freqEnd: f * 0.62,
        gain: 0.075,
      });
    }
    if (!alarm) return;
    this.playToneSweep(ctx, {
      type: 'sawtooth',
      startTime: now + n * 0.1,
      duration: 0.26,
      freqStart: f * 1.35,
      freqEnd: f * 1.9,
      gain: 0.035,
      attack: 0.05,
    });
  }

  /** The bus met something solid, at `hit` metres a second: a body thump, a crunch, and glass above a certain speed. */
  playCrash(hit: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastLandTime < 0.16) return;
    this.lastLandTime = now;
    const k = clamp(safeNonNegative(hit, 3) / 10, 0.2, 1);
    this.playToneSweep(ctx, { type: 'triangle', startTime: now, duration: 0.16 + k * 0.16, freqStart: 150 + k * 40, freqEnd: 42, gain: 0.16 + k * 0.2 });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.12 + k * 0.2,
      filterType: 'lowpass',
      freqStart: 900 + k * 1500,
      freqEnd: 220,
      q: 0.8,
      gain: 0.1 + k * 0.2,
    });
    // Panels ring a moment later.
    for (const [f, late] of [[310, 0.02], [467, 0.05]]) this.playToneSweep(ctx, { type: 'square', startTime: now + late, duration: 0.1 + k * 0.1, freqStart: f, freqEnd: f * 0.93, gain: 0.018 + k * 0.022 });
    if (k > 0.55) this.playNoiseBurst(ctx, this.whiteNoise, { startTime: now + 0.07, duration: 0.3, filterType: 'bandpass', freqStart: 5200, freqEnd: 3600, q: 1.4, gain: 0.05 * k });
  }

  /** Somebody says a line, as a short run of soft blips. `voice` runs from low to high, `far` is in metres. */
  playVoice(voice: number, words: string, far = 0): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain || far > 16) return;
    const now = ctx.currentTime,
      loud = 0.085 * (far > 0 ? 0.55 * (1 - far / 18) : 1),
      base = 150 * 2 ** (voice * 1.25),
      // A blip for about every other syllable, and never a speech.
      n = clamp(Math.round(words.length / 6), 2, 9),
      step = 0.082 - voice * 0.012,
      osc = ctx.createOscillator(),
      vowel = ctx.createBiquadFilter(),
      env = ctx.createGain();
    // One voice at a time: a new line cuts off the last.
    this.hush?.();
    osc.type = 'triangle';
    vowel.type = 'lowpass';
    vowel.Q.value = 3;
    env.gain.setValueAtTime(0, now);
    for (let i = 0; i < n; i++) {
      const t = now + 0.01 + i * step,
        c = words.charCodeAt((i * 5) % words.length) % 7,
        end = i === n - 1,
        f = base * (1 + (c - 3) * 0.045 - (i / n) * 0.08) * (end ? (words.trimEnd().endsWith('?') ? 1.28 : 0.88) : 1);
      osc.frequency.setValueAtTime(f, t);
      if (end) osc.frequency.linearRampToValueAtTime(f * (words.trimEnd().endsWith('?') ? 1.15 : 0.9), t + step);
      vowel.frequency.setValueAtTime(base * (2.6 + (c % 4) * 1.3), t);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(loud, t + 0.012);
      env.gain.linearRampToValueAtTime(0, t + step * 0.82);
    }
    osc.connect(vowel).connect(env).connect(this.masterPreGain);
    osc.start(now);
    osc.stop(now + 0.03 + n * step);
    const hush = () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
      osc.stop(ctx.currentTime + 0.05);
    };
    this.hush = hush;
    osc.onended = () => {
      if (this.hush === hush) this.hush = null;
      for (const node of [osc, vowel, env]) this.safeDisconnect(node);
    };
  }

  playChope(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    // Crisp snappy tissue-packet "thwap!"
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.038,
      filterType: 'bandpass',
      freqStart: 1550,
      freqEnd: 780,
      q: 1.4,
      gain: 0.14,
      attack: 0.002,
    });
    this.playToneSweep(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.048,
      freqStart: 195,
      freqEnd: 78,
      gain: 0.15,
    });

    // Cheeky "pop!" confirmation
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.048,
      duration: 0.068,
      freqStart: 360,
      freqEnd: 820,
      gain: 0.13,
      attack: 0.004,
    });
  }

  playEmote(kind: EmoteSoundKind): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    switch (kind) {
      case 'wave': {
        // Cheerful rising two-note greeting
        this.playChimeNote(ctx, now, 783.99, 0.18, 0.1, 'sine');
        this.playChimeNote(ctx, now + 0.075, 1046.5, 0.24, 0.11, 'sine');
        break;
      }
      case 'dance': {
        // Bouncy mini synth groove riff
        const notes = [523.25, 622.25, 698.46, 783.99];
        notes.forEach((freq, i) => {
          this.playChimeNote(ctx, now + i * 0.068, freq, 0.15, 0.095, 'triangle');
        });
        break;
      }
      case 'sit': {
        // Cozy descending plop + soft cloth settle
        this.playToneSweep(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.15,
          freqStart: 390,
          freqEnd: 175,
          gain: 0.11,
          attack: 0.008,
        });
        this.playNoiseBurst(ctx, this.pinkNoise, {
          startTime: now + 0.02,
          duration: 0.09,
          filterType: 'lowpass',
          freqStart: 620,
          freqEnd: 260,
          q: 0.8,
          gain: 0.055,
          attack: 0.015,
        });
        break;
      }
      case 'honk': {
        // Playful cheeky single mini-horn toot
        this.playAirHornBlast(ctx, now, 0.16, 415.3, 523.25, 0.11, true);
        break;
      }
    }
  }

  playChatPop(isSelf: boolean): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (isSelf) {
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now,
        duration: 0.055,
        freqStart: 540,
        freqEnd: 880,
        gain: 0.085,
        attack: 0.004,
      });
    } else {
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now,
        duration: 0.065,
        freqStart: 420,
        freqEnd: 690,
        gain: 0.085,
        attack: 0.005,
      });
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now + 0.052,
        duration: 0.055,
        freqStart: 660,
        freqEnd: 920,
        gain: 0.05,
        attack: 0.004,
      });
    }
  }

  playToastChime(kind: ToastSoundKind = 'info'): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    switch (kind) {
      case 'info': {
        this.playChimeNote(ctx, now, 880, 0.24, 0.085, 'sine');
        break;
      }
      case 'good': {
        this.playChimeNote(ctx, now, 587.33, 0.22, 0.09, 'sine');
        this.playChimeNote(ctx, now + 0.075, 880, 0.34, 0.1, 'sine');
        break;
      }
      case 'warn': {
        this.playFilteredBeep(ctx, now, 622.25, 0.085, 0.085);
        this.playFilteredBeep(ctx, now + 0.105, 523.25, 0.125, 0.09);
        break;
      }
    }
  }

  playRadioBeep(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Walkie-talkie squelch burst ("kshhh-") + roger "-beep!" + tiny static tail
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.085,
      filterType: 'bandpass',
      freqStart: 2150,
      freqEnd: 1850,
      q: 2.6,
      gain: 0.085,
      attack: 0.004,
    });
    this.playPiezoBeep(ctx, now + 0.075, 1560, 0.072, 0.1);
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now + 0.145,
      duration: 0.04,
      filterType: 'bandpass',
      freqStart: 2050,
      freqEnd: 1700,
      q: 2.6,
      gain: 0.05,
      attack: 0.002,
    });
  }

  // ---------------------------------------------------------------------------
  // 8. GTA Sandbox Combat, Morph & HUD SFX
  // ---------------------------------------------------------------------------

  playGunshot(kind: 'smg' | 'rpg'): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    if (kind === 'smg') {
      // Crisp transient muzzle crack
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now,
        duration: 0.028,
        freqStart: 1650 * jitter,
        freqEnd: 135 * jitter,
        gain: 0.3,
        attack: 0.001,
      });
      // Tight bandpass propellant snap
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: now,
        duration: 0.048,
        filterType: 'bandpass',
        freqStart: 2600 * jitter,
        freqEnd: 1050 * jitter,
        q: 1.35,
        gain: 0.36,
        attack: 0.001,
      });
      // Sharp metallic bolt click right behind the blast
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: now + 0.012,
        duration: 0.018,
        filterType: 'highpass',
        freqStart: 4200 * jitter,
        freqEnd: 3200 * jitter,
        q: 1.8,
        gain: 0.15,
        attack: 0.001,
      });
      this.playToneSweep(ctx, {
        type: 'square',
        startTime: now + 0.014,
        duration: 0.016,
        freqStart: 3900 * jitter,
        freqEnd: 2400 * jitter,
        gain: 0.055,
        attack: 0.001,
      });
      // Quick warm outdoor reflection tail
      this.playNoiseBurst(ctx, this.pinkNoise, {
        startTime: now + 0.018,
        duration: 0.11,
        filterType: 'lowpass',
        freqStart: 1100 * jitter,
        freqEnd: 340,
        q: 0.7,
        gain: 0.14,
        attack: 0.004,
      });
      return;
    }

    // RPG: hollow deep launcher tube thump + rising rocket exhaust whoosh
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.21,
      freqStart: 162 * jitter,
      freqEnd: 42,
      gain: 0.44,
      attack: 0.003,
    });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.15,
      filterType: 'bandpass',
      freqStart: 360 * jitter,
      freqEnd: 185,
      q: 3.1,
      gain: 0.34,
      attack: 0.004,
    });
    // Rising rocket thruster whoosh
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now + 0.03,
      duration: 0.56,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2550,
      q: 1.15,
      gain: 0.26,
      attack: 0.09,
    });
    this.playNoiseBurst(ctx, this.brownNoise, {
      startTime: now + 0.02,
      duration: 0.52,
      filterType: 'lowpass',
      freqStart: 580,
      freqEnd: 220,
      q: 0.8,
      gain: 0.24,
      attack: 0.05,
    });
  }

  playExplosion(distMeters = 0): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const dist = safeNonNegative(distMeters, 0);
    const atten = clamp(1 / (1 + dist * 0.022), 0.06, 1);
    const hfScale = clamp(1 / (1 + dist * 0.012), 0.32, 1);

    // 1. Massive sub-bass sine pitch drop (120Hz -> 22Hz)
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.82,
      freqStart: 120,
      freqEnd: 22,
      gain: 0.56 * atten,
      attack: 0.003,
    });

    // 2. Mid-low punch impact transient
    this.playToneSweep(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.28,
      freqStart: 235,
      freqEnd: 40,
      gain: 0.32 * atten,
      attack: 0.002,
    });

    // 3. Roaring lowpass blast wave
    this.playNoiseBurst(ctx, this.brownNoise, {
      startTime: now,
      duration: 1.25,
      filterType: 'lowpass',
      freqStart: 1250 * hfScale,
      freqEnd: 120,
      q: 0.85,
      gain: 0.46 * atten,
      attack: 0.006,
    });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.92,
      filterType: 'lowpass',
      freqStart: 1900 * hfScale,
      freqEnd: 210,
      q: 0.75,
      gain: 0.34 * atten,
      attack: 0.004,
    });

    // 4. Initial sharp detonation crack
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.16,
      filterType: 'bandpass',
      freqStart: 2600 * hfScale,
      freqEnd: 620 * hfScale,
      q: 0.9,
      gain: 0.32 * atten,
      attack: 0.002,
    });

    // 5. High-frequency debris & spark crackle tail
    for (let i = 0; i < 6; i++) {
      const t = now + 0.09 + i * 0.11 + Math.random() * 0.06;
      const f = (2400 + Math.random() * 2800) * hfScale;
      const g = (0.11 - i * 0.013) * atten * hfScale;
      if (g <= 0.005) continue;
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: t,
        duration: 0.025 + Math.random() * 0.045,
        filterType: 'bandpass',
        freqStart: f,
        freqEnd: f * 0.72,
        q: 2.2,
        gain: g,
        attack: 0.002,
      });
    }
  }

  playHitmarker(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Tight crisp arcade double-tick
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.018,
      filterType: 'highpass',
      freqStart: 3400,
      freqEnd: 3400,
      q: 1.2,
      gain: 0.14,
      attack: 0.001,
    });
    this.playToneSweep(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.026,
      freqStart: 2300,
      freqEnd: 1380,
      gain: 0.17,
      attack: 0.001,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.016,
      duration: 0.022,
      freqStart: 2950,
      freqEnd: 1950,
      gain: 0.11,
      attack: 0.001,
    });
  }

  playMorph(form: 'student' | 'cat' | 'chicken'): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Magical pop whoosh
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.125,
      freqStart: 270,
      freqEnd: 880,
      gain: 0.17,
      attack: 0.005,
    });
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.18,
      filterType: 'bandpass',
      freqStart: 620,
      freqEnd: 2900,
      q: 1.4,
      gain: 0.11,
      attack: 0.015,
    });

    if (form === 'cat') {
      // Bright playful meow right after the pop
      const t0 = now + 0.085;
      const dur = 0.34;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(500, t0);
      osc.frequency.exponentialRampToValueAtTime(690, t0 + dur * 0.34);
      osc.frequency.exponentialRampToValueAtTime(470, t0 + dur);

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.Q.setValueAtTime(4.0, t0);
      formant.frequency.setValueAtTime(840, t0);
      formant.frequency.exponentialRampToValueAtTime(1480, t0 + dur * 0.35);
      formant.frequency.exponentialRampToValueAtTime(720, t0 + dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.19, t0 + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(formant);
      formant.connect(env);
      env.connect(this.masterPreGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
      osc.onended = () => {
        this.safeDisconnect(osc);
        this.safeDisconnect(formant);
        this.safeDisconnect(env);
      };
      return;
    }

    if (form === 'chicken') {
      // Playful double-cluck!
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.09,
        duration: 0.068,
        freqStart: 640,
        freqEnd: 375,
        gain: 0.145,
        attack: 0.004,
      });
      this.playToneSweep(ctx, {
        type: 'triangle',
        startTime: now + 0.195,
        duration: 0.082,
        freqStart: 760,
        freqEnd: 410,
        gain: 0.16,
        attack: 0.004,
      });
      this.playNoiseBurst(ctx, this.pinkNoise, {
        startTime: now + 0.1,
        duration: 0.14,
        filterType: 'bandpass',
        freqStart: 950,
        freqEnd: 1550,
        q: 1.8,
        gain: 0.055,
        attack: 0.01,
      });
      return;
    }

    // Student: crisp bright chime triad
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playChimeNote(ctx, now + 0.075 + i * 0.042, freq, i === notes.length - 1 ? 0.34 : 0.19, 0.115, 'triangle');
    });
  }

  playWingFlap(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (now - this.lastWingFlapTime < 0.09) return;
    this.lastWingFlapTime = now;

    const jitter = 0.92 + Math.random() * 0.16;
    // Soft airy wingbeat whoosh
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now,
      duration: 0.15,
      filterType: 'bandpass',
      freqStart: 320 * jitter,
      freqEnd: 940 * jitter,
      q: 1.15,
      gain: 0.105,
      attack: 0.028,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.01,
      duration: 0.095,
      freqStart: 135 * jitter,
      freqEnd: 68 * jitter,
      gain: 0.065,
      attack: 0.018,
    });
  }

  playDialogueCue(radio = false): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (radio) {
      // Subtle GTA radio squelch chirp
      this.playNoiseBurst(ctx, this.whiteNoise, {
        startTime: now,
        duration: 0.048,
        filterType: 'bandpass',
        freqStart: 2350,
        freqEnd: 1900,
        q: 3.0,
        gain: 0.08,
        attack: 0.002,
      });
      this.playPiezoBeep(ctx, now + 0.036, 1480, 0.036, 0.085);
      this.playPiezoBeep(ctx, now + 0.078, 1860, 0.046, 0.085);
      return;
    }

    // Clean soft subtitle tick
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.034,
      freqStart: 700,
      freqEnd: 920,
      gain: 0.055,
      attack: 0.003,
    });
  }

  playWantedStar(level: number): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const lvl = Math.round(clamp(level, 1, 5));
    const roots = [110.0, 123.47, 130.81, 146.83, 164.81];
    const root = roots[lvl - 1];
    const dur = 0.48 + lvl * 0.04;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.4, now);
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1450 + lvl * 180, now + 0.045);
    filter.frequency.exponentialRampToValueAtTime(340, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24 + lvl * 0.018, now + 0.012);
    env.gain.setValueAtTime(0.2, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    filter.connect(env);
    env.connect(this.masterPreGain);

    const oscs: OscillatorNode[] = [];
    const freqs = lvl >= 3 ? [root, root * 1.006, root * 1.498, root * 2] : [root, root * 1.006, root * 2];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === freqs.length - 1 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.03);
      oscs.push(osc);
    }

    // Punchy low impact underneath the brass stab
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.16,
      freqStart: root * 1.2,
      freqEnd: 46,
      gain: 0.22,
      attack: 0.003,
    });

    oscs[0].onended = () => {
      for (const o of oscs) this.safeDisconnect(o);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playSirenChirp(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    if (now - this.lastSirenChirpTime < 0.18) return;
    this.lastSirenChirpTime = now;

    // Brief unmistakable 2-tone campus security buggy wail-yelp (580 Hz -> 940 Hz -> 620 Hz, ~0.42s)
    const dur = 0.42;
    const peakTime = now + 0.21;
    const endTime = now + dur;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(1.1, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.115, now + 0.022);
    env.gain.setValueAtTime(0.11, endTime - 0.065);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'triangle';
    mainOsc.frequency.setValueAtTime(580, now);
    mainOsc.frequency.exponentialRampToValueAtTime(940, peakTime);
    mainOsc.frequency.exponentialRampToValueAtTime(620, endTime);

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sawtooth';
    bodyOsc.frequency.setValueAtTime(580, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(940, peakTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(620, endTime);
    bodyGain.gain.setValueAtTime(0.32, now);

    mainOsc.connect(filter);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterPreGain);

    mainOsc.start(now);
    bodyOsc.start(now);
    mainOsc.stop(endTime + 0.02);
    bodyOsc.stop(endTime + 0.02);

    mainOsc.onended = () => {
      this.safeDisconnect(mainOsc);
      this.safeDisconnect(bodyOsc);
      this.safeDisconnect(bodyGain);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playBusted(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const dur = 1.3;

    // 1. Heavy descending sub-bass boom
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 1.12,
      freqStart: 112,
      freqEnd: 32,
      gain: 0.36,
      attack: 0.008,
    });

    // 2. Muffled dramatic slam transient at impact
    this.playNoiseBurst(ctx, this.brownNoise, {
      startTime: now,
      duration: 0.26,
      filterType: 'lowpass',
      freqStart: 760,
      freqEnd: 140,
      q: 0.9,
      gain: 0.24,
      attack: 0.004,
    });

    // 3. Resonant descending dissonant brass/synth chord drop (~1.3s)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(1700, now);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.32);
    filter.frequency.exponentialRampToValueAtTime(210, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.022);
    env.gain.setValueAtTime(0.18, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    filter.connect(env);
    env.connect(this.masterPreGain);

    // Dissonant tritone + minor-second brass cluster sliding downward
    const voices: ReadonlyArray<readonly [number, number, OscillatorType]> = [
      [146.83, 123.47, 'sawtooth'], // D3 -> B2
      [207.65, 174.61, 'sawtooth'], // Ab3 -> F3
      [220.0, 185.0, 'triangle'], // A3 -> F#3
      [311.13, 261.63, 'sawtooth'], // Eb4 -> C4
    ];
    const oscs: OscillatorNode[] = [];
    for (const [fStart, fEnd, type] of voices) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(fStart * 0.985, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.03);
      oscs.push(osc);
    }

    oscs[0].onended = () => {
      for (const o of oscs) this.safeDisconnect(o);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playMissionStart(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Crisp upbeat 3-note synth brass chime (~0.35s): A4 -> C#5 -> E5
    const notes: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 440.0, 0.11],
      [0.085, 554.37, 0.11],
      [0.17, 659.25, 0.19],
    ];

    for (const [offset, freq, noteDur] of notes) {
      const t0 = now + offset;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(1.5, t0);
      filter.frequency.setValueAtTime(520, t0);
      filter.frequency.exponentialRampToValueAtTime(2500, t0 + 0.02);
      filter.frequency.exponentialRampToValueAtTime(980, t0 + noteDur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.14, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + noteDur);

      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(freq, t0);

      const tri = ctx.createOscillator();
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq * 0.5, t0);

      saw.connect(filter);
      tri.connect(filter);
      filter.connect(env);
      env.connect(this.masterPreGain);

      saw.start(t0);
      tri.start(t0);
      saw.stop(t0 + noteDur + 0.02);
      tri.stop(t0 + noteDur + 0.02);

      saw.onended = () => {
        this.safeDisconnect(saw);
        this.safeDisconnect(tri);
        this.safeDisconnect(filter);
        this.safeDisconnect(env);
      };
    }

    // Subtle snappy bass accent on the final note
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.17,
      duration: 0.16,
      freqStart: 164.81,
      freqEnd: 110,
      gain: 0.14,
      attack: 0.005,
    });
  }

  playMissionPassed(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    // 1. Warm GTA-style sub punch underneath
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.42,
      freqStart: 110,
      freqEnd: 55,
      gain: 0.28,
      attack: 0.006,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.3,
      duration: 0.72,
      freqStart: 130.81,
      freqEnd: 65.41,
      gain: 0.25,
      attack: 0.01,
    });

    // 2. Celebratory ascending major-9th chime arpeggio
    const arp: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 261.63, 0.28], // C4
      [0.075, 329.63, 0.28], // E4
      [0.15, 392.0, 0.3], // G4
      [0.225, 493.88, 0.34], // B4
      [0.3, 523.25, 0.75], // C5
      [0.37, 659.25, 0.7], // E5
      [0.44, 783.99, 0.66], // G5
    ];
    for (const [offset, freq, dur] of arp) {
      this.playChimeNote(ctx, now + offset, freq, dur, 0.115, 'triangle');
    }

    // 3. Warm triumphant sustained major chord bloom
    const chordStart = now + 0.28;
    const chordDur = 0.84;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.1, chordStart);
    filter.frequency.setValueAtTime(680, chordStart);
    filter.frequency.exponentialRampToValueAtTime(2200, chordStart + 0.14);
    filter.frequency.exponentialRampToValueAtTime(920, chordStart + chordDur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, chordStart);
    env.gain.linearRampToValueAtTime(0.16, chordStart + 0.06);
    env.gain.setValueAtTime(0.13, chordStart + 0.34);
    env.gain.exponentialRampToValueAtTime(0.0001, chordStart + chordDur);

    filter.connect(env);
    env.connect(this.masterPreGain);

    const chordFreqs = [261.63, 329.63, 392.0, 523.25];
    const oscs: OscillatorNode[] = [];
    for (let i = 0; i < chordFreqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(chordFreqs[i], chordStart);
      osc.connect(filter);
      osc.start(chordStart);
      osc.stop(chordStart + chordDur + 0.03);
      oscs.push(osc);
    }

    oscs[0].onended = () => {
      for (const o of oscs) this.safeDisconnect(o);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playMissionFailed(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Short descending muted trombone/synth fail cue (~0.65s)
    const steps: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.0, 311.13, 304.0, 0.16], // Eb4
      [0.18, 277.18, 270.0, 0.16], // Db4
      [0.36, 233.08, 212.0, 0.29], // Bb3 drooping down
    ];

    for (const [offset, fStart, fEnd, dur] of steps) {
      const t0 = now + offset;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(1.8, t0);
      filter.frequency.setValueAtTime(860, t0);
      filter.frequency.exponentialRampToValueAtTime(340, t0 + dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
      env.gain.setValueAtTime(0.13, t0 + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(fStart, t0);
      saw.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(fStart * 0.5, t0);
      sub.frequency.exponentialRampToValueAtTime(fEnd * 0.5, t0 + dur);

      saw.connect(filter);
      sub.connect(filter);
      filter.connect(env);
      env.connect(this.masterPreGain);

      saw.start(t0);
      sub.start(t0);
      saw.stop(t0 + dur + 0.02);
      sub.stop(t0 + dur + 0.02);

      saw.onended = () => {
        this.safeDisconnect(saw);
        this.safeDisconnect(sub);
        this.safeDisconnect(filter);
        this.safeDisconnect(env);
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Internal Web Audio graph & synthesis helpers
  // ---------------------------------------------------------------------------

  private attachBrowserListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    if (typeof window.addEventListener !== 'function') return;

    this.listenersAttached = true;
    for (const type of GESTURES) window.addEventListener(type, this.handleFirstInteraction, { capture: true, passive: true });
    window.addEventListener('focus', this.handleWindowFocus, { passive: true });
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private detachInteractionListeners(): void {
    if (typeof window === 'undefined' || typeof window.removeEventListener !== 'function') return;
    for (const type of GESTURES) window.removeEventListener(type, this.handleFirstInteraction, { capture: true });
  }

  private detachAllListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    this.detachInteractionListeners();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('focus', this.handleWindowFocus);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;

    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      this.ctx = ctx;

      // Master bus: InputBus -> Soft Lowpass -> DynamicsCompressor -> MasterGain -> MuteGain -> destination
      const preGain = ctx.createGain();
      preGain.gain.setValueAtTime(1, ctx.currentTime);

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.setValueAtTime(13500, ctx.currentTime);
      masterFilter.Q.setValueAtTime(0.707, ctx.currentTime);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(5.5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      const outGain = ctx.createGain();
      outGain.gain.setValueAtTime(this.masterVolume, ctx.currentTime);

      const muteGain = ctx.createGain();
      muteGain.gain.setValueAtTime(this._muted ? 0 : 1, ctx.currentTime);

      preGain.connect(masterFilter);
      masterFilter.connect(compressor);
      compressor.connect(outGain);
      outGain.connect(muteGain);
      muteGain.connect(ctx.destination);

      this.masterPreGain = preGain;
      this.masterFilter = masterFilter;
      this.compressor = compressor;
      this.masterOutGain = outGain;
      this.masterMuteGain = muteGain;

      // Pre-bake reusable noise buffers once
      this.whiteNoise = this.createWhiteNoiseBuffer(ctx, 2.0);
      this.pinkNoise = this.createPinkNoiseBuffer(ctx, 3.0);
      this.brownNoise = this.createBrownNoiseBuffer(ctx, 3.0);

      return ctx;
    } catch {
      return null;
    }
  }

  private readyContext(): AudioContext | null {
    if (this.disposed || this._muted || this.suspendedByPause || !this.ctx || !this.masterPreGain) {
      return null;
    }
    if (this.ctx.state !== 'running') {
      return null;
    }
    return this.ctx;
  }

  private applyMuteGain(smooth: boolean): void {
    if (!this.ctx || !this.masterMuteGain) return;
    const now = this.ctx.currentTime;
    const target = this._muted ? 0 : 1;
    this.masterMuteGain.gain.cancelScheduledValues(now);
    if (smooth) {
      this.masterMuteGain.gain.setValueAtTime(this.masterMuteGain.gain.value, now);
      this.masterMuteGain.gain.linearRampToValueAtTime(target, now + MUTE_RAMP_SECONDS);
    } else {
      this.masterMuteGain.gain.setValueAtTime(target, now);
    }
  }

  private ensureAmbienceNodes(ctx: AudioContext): AmbienceNodes {
    if (this.ambience) return this.ambience;
    const bus = this.masterPreGain!;
    const now = ctx.currentTime;

    // 1. Warm outdoor breeze
    const breezeSource = ctx.createBufferSource();
    breezeSource.buffer = this.pinkNoise;
    breezeSource.loop = true;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.setValueAtTime(380, now);
    breezeFilter.Q.setValueAtTime(0.85, now);

    const breezeLfo = ctx.createOscillator();
    const breezeLfoGain = ctx.createGain();
    breezeLfo.type = 'sine';
    breezeLfo.frequency.setValueAtTime(0.14, now);
    breezeLfoGain.gain.setValueAtTime(65, now);
    breezeLfo.connect(breezeLfoGain);
    breezeLfoGain.connect(breezeFilter.frequency);

    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0, now);

    breezeSource.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(bus);

    // 2. Ultra-subtle distant tropical cicada shimmer
    const cicadaSource = ctx.createBufferSource();
    cicadaSource.buffer = this.whiteNoise;
    cicadaSource.loop = true;

    const cicadaFilter = ctx.createBiquadFilter();
    cicadaFilter.type = 'bandpass';
    cicadaFilter.frequency.setValueAtTime(4650, now);
    cicadaFilter.Q.setValueAtTime(7.5, now);

    const cicadaAmpMod = ctx.createGain();
    cicadaAmpMod.gain.setValueAtTime(0.65, now);

    const cicadaLfo = ctx.createOscillator();
    const cicadaLfoGain = ctx.createGain();
    cicadaLfo.type = 'sine';
    cicadaLfo.frequency.setValueAtTime(14.5, now);
    cicadaLfoGain.gain.setValueAtTime(0.32, now);
    cicadaLfo.connect(cicadaLfoGain);
    cicadaLfoGain.connect(cicadaAmpMod.gain);

    const cicadaGain = ctx.createGain();
    cicadaGain.gain.setValueAtTime(0, now);

    cicadaSource.connect(cicadaFilter);
    cicadaFilter.connect(cicadaAmpMod);
    cicadaAmpMod.connect(cicadaGain);
    cicadaGain.connect(bus);

    breezeSource.start(now);
    breezeLfo.start(now);
    cicadaSource.start(now);
    cicadaLfo.start(now);

    this.ambience = {
      breezeSource,
      breezeFilter,
      breezeLfo,
      breezeLfoGain,
      breezeGain,
      cicadaSource,
      cicadaFilter,
      cicadaAmpMod,
      cicadaLfo,
      cicadaLfoGain,
      cicadaGain,
    };
    return this.ambience;
  }

  private ensureBikeLoopNodes(ctx: AudioContext): BikeLoopNodes {
    if (this.bikeLoop) return this.bikeLoop;
    const bus = this.masterPreGain!;
    const now = ctx.currentTime;

    const whirSource = ctx.createBufferSource();
    whirSource.buffer = this.pinkNoise;
    whirSource.loop = true;

    const whirFilter = ctx.createBiquadFilter();
    whirFilter.type = 'bandpass';
    whirFilter.frequency.setValueAtTime(360, now);
    whirFilter.Q.setValueAtTime(2.2, now);

    const whirGain = ctx.createGain();
    whirGain.gain.setValueAtTime(0, now);

    whirSource.connect(whirFilter);
    whirFilter.connect(whirGain);
    whirGain.connect(bus);
    whirSource.start(now);

    this.bikeLoop = { whirSource, whirFilter, whirGain };
    return this.bikeLoop;
  }

  private ensureBusEngineNodes(ctx: AudioContext): BusEngineNodes {
    if (this.busEngine) return this.busEngine;
    const bus = this.masterPreGain!;
    const now = ctx.currentTime;

    const oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(36, now);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(18, now);

    const oscChug = ctx.createOscillator();
    oscChug.type = 'sawtooth';
    oscChug.frequency.setValueAtTime(54.2, now);

    const oscMainGain = ctx.createGain();
    oscMainGain.gain.setValueAtTime(0.45, now);

    const oscSubGain = ctx.createGain();
    oscSubGain.gain.setValueAtTime(0.25, now);

    const oscChugGain = ctx.createGain();
    oscChugGain.gain.setValueAtTime(0.22, now);

    const intakeSource = ctx.createBufferSource();
    intakeSource.buffer = this.brownNoise;
    intakeSource.loop = true;

    const intakeFilter = ctx.createBiquadFilter();
    intakeFilter.type = 'bandpass';
    intakeFilter.frequency.setValueAtTime(190, now);
    intakeFilter.Q.setValueAtTime(1.3, now);

    const intakeGain = ctx.createGain();
    intakeGain.gain.setValueAtTime(0.08, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(150, now);
    filter.Q.setValueAtTime(1.4, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, now);

    oscMain.connect(oscMainGain);
    oscSub.connect(oscSubGain);
    oscChug.connect(oscChugGain);
    intakeSource.connect(intakeFilter);
    intakeFilter.connect(intakeGain);

    oscMainGain.connect(filter);
    oscSubGain.connect(filter);
    oscChugGain.connect(filter);
    intakeGain.connect(filter);

    filter.connect(masterGain);
    masterGain.connect(bus);

    oscMain.start(now);
    oscSub.start(now);
    oscChug.start(now);
    intakeSource.start(now);

    this.busEngine = {
      oscMain,
      oscSub,
      oscChug,
      oscMainGain,
      oscSubGain,
      oscChugGain,
      intakeSource,
      intakeFilter,
      intakeGain,
      filter,
      masterGain,
    };
    return this.busEngine;
  }

  private playToneSweep(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      startTime: number;
      duration: number;
      freqStart: number;
      freqEnd: number;
      gain: number;
      attack?: number;
    },
  ): void {
    if (!this.masterPreGain) return;
    const { type, startTime, duration, freqStart, freqEnd, gain, attack = 0.004 } = opts;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), startTime + Math.min(attack, duration * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.masterPreGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(env);
    };
  }

  private playNoiseBurst(
    ctx: AudioContext,
    buffer: AudioBuffer | null,
    opts: {
      startTime: number;
      duration: number;
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd: number;
      q: number;
      gain: number;
      attack?: number;
    },
  ): void {
    if (!this.masterPreGain || !buffer) return;
    const {
      startTime,
      duration,
      filterType,
      freqStart,
      freqEnd,
      q,
      gain,
      attack = 0.004,
    } = opts;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), startTime + Math.min(attack, duration * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterPreGain);

    const randomOffset = Math.random() * Math.max(0, buffer.duration - 0.1);
    src.start(startTime, randomOffset);
    src.stop(startTime + duration + 0.02);
    src.onended = () => {
      this.safeDisconnect(src);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  private playChimeNote(
    ctx: AudioContext,
    t0: number,
    freq: number,
    dur: number,
    gain: number,
    type: OscillatorType,
  ): void {
    if (!this.masterPreGain) return;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t0);
    overGain.gain.setValueAtTime(0.18, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.masterPreGain);

    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + dur + 0.02);
    overtone.stop(t0 + dur + 0.02);

    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(overtone);
      this.safeDisconnect(overGain);
      this.safeDisconnect(env);
    };
  }

  private connectWithOptionalPan(
    ctx: AudioContext,
    source: AudioNode,
    dest: AudioNode,
    pan: number,
  ): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -1, 1), ctx.currentTime);
      source.connect(panner);
      panner.connect(dest);
      return panner;
    }
    source.connect(dest);
    return source;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = clamp(last * 3.2, -1, 1);
    }
    return buffer;
  }

  private rampParam(param: AudioParam, value: number, now: number, seconds: number): void {
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  }

  private stopAndDisconnect(node: AudioScheduledSourceNode): void {
    try {
      node.stop();
    } catch {
      // Already stopped.
    }
    this.safeDisconnect(node);
  }

  private safeDisconnect(node: AudioNode | null): void {
    if (!node) return;
    try {
      node.disconnect();
    } catch {
      // Already disconnected.
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Arcade Score, Combo, Rank & Obstacle SFX
  // ---------------------------------------------------------------------------

  playPickup(streak = 1): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const clampedStreak = clamp(Math.round(streak), 1, 10);
    // Crisp 2-note coin/star chime climbing smoothly by semitone across streak 1..10
    const root = 783.99 * Math.pow(2, (clampedStreak - 1) / 12);
    const fifth = root * 1.4983;

    this.playChimeNote(ctx, now, root, 0.13, 0.115, 'triangle');
    this.playChimeNote(ctx, now + 0.056, fifth, 0.24, 0.125, 'triangle');

    // Sparkling high glint on the second note
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.058,
      duration: 0.14,
      freqStart: fifth * 2,
      freqEnd: fifth * 2.02,
      gain: 0.036,
      attack: 0.004,
    });
  }

  playBoostPad(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const dur = 0.38;

    // Punchy low acceleration kick
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.13,
      freqStart: 148,
      freqEnd: 62,
      gain: 0.16,
      attack: 0.004,
    });

    // Filtered air/turbine rush
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.36,
      filterType: 'bandpass',
      freqStart: 520,
      freqEnd: 4100,
      q: 2.1,
      gain: 0.12,
      attack: 0.02,
    });

    // Futuristic upward dual-oscillator synth whoosh
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.8, now);
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(3000, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(1450, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.15, now + 0.024);
    env.gain.setValueAtTime(0.13, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(220, now);
    oscA.frequency.exponentialRampToValueAtTime(880, now + dur);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(330, now);
    oscB.frequency.exponentialRampToValueAtTime(1320, now + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    env.connect(this.masterPreGain);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + dur + 0.02);
    oscB.stop(now + dur + 0.02);

    oscA.onended = () => {
      this.safeDisconnect(oscA);
      this.safeDisconnect(oscB);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };
  }

  playRampLaunch(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    // Punchy low ramp-deck thump
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.14,
      freqStart: 158,
      freqEnd: 44,
      gain: 0.27,
      attack: 0.003,
    });

    // Springy upward launch pitch sweep
    this.playToneSweep(ctx, {
      type: 'triangle',
      startTime: now + 0.008,
      duration: 0.29,
      freqStart: 185,
      freqEnd: 740,
      gain: 0.15,
      attack: 0.012,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.02,
      duration: 0.25,
      freqStart: 370,
      freqEnd: 1180,
      gain: 0.07,
      attack: 0.015,
    });

    // Upward air-launch swoosh
    this.playNoiseBurst(ctx, this.pinkNoise, {
      startTime: now + 0.01,
      duration: 0.34,
      filterType: 'bandpass',
      freqStart: 340,
      freqEnd: 2450,
      q: 1.45,
      gain: 0.13,
      attack: 0.02,
    });
  }

  playCombo(mult: number): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    const m = clamp(Math.round(mult), 2, 8);
    // Rising scale for multipliers 2..8 — crisp, brief (~0.18s), non-fatiguing
    const scale = [523.25, 587.33, 659.25, 739.99, 783.99, 880.0, 987.77];
    const base = scale[m - 2] ?? 523.25;

    this.playChimeNote(ctx, now, base, 0.105, 0.085, 'triangle');
    this.playChimeNote(ctx, now + 0.046, base * 1.2599, 0.135, 0.095, 'triangle');

    if (m >= 5) {
      this.playToneSweep(ctx, {
        type: 'sine',
        startTime: now + 0.05,
        duration: 0.125,
        freqStart: base * 1.4983,
        freqEnd: base * 1.508,
        gain: 0.042,
        attack: 0.006,
      });
    }
  }

  playRankUp(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;

    // 1. Punchy GTA-style bass foundation
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.22,
      freqStart: 110,
      freqEnd: 55,
      gain: 0.24,
      attack: 0.005,
    });
    this.playToneSweep(ctx, {
      type: 'sine',
      startTime: now + 0.19,
      duration: 0.72,
      freqStart: 146.83,
      freqEnd: 73.42,
      gain: 0.26,
      attack: 0.008,
    });

    // 2. Quick rising brass lead-in (D4 -> F#4)
    this.playChimeNote(ctx, now, 293.66, 0.11, 0.11, 'sawtooth');
    this.playChimeNote(ctx, now + 0.095, 369.99, 0.11, 0.115, 'sawtooth');

    // 3. Triumphant sustained Dmaj9 brass/synth fanfare chord (~0.95s total)
    const chordStart = now + 0.19;
    const chordDur = 0.76;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.3, chordStart);
    filter.frequency.setValueAtTime(720, chordStart);
    filter.frequency.exponentialRampToValueAtTime(3200, chordStart + 0.11);
    filter.frequency.exponentialRampToValueAtTime(1250, chordStart + chordDur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, chordStart);
    env.gain.linearRampToValueAtTime(0.175, chordStart + 0.045);
    env.gain.setValueAtTime(0.145, chordStart + 0.34);
    env.gain.exponentialRampToValueAtTime(0.0001, chordStart + chordDur);

    filter.connect(env);
    env.connect(this.masterPreGain);

    // Dmaj9: D4, F#4, A4, C#5, E5
    const voices: ReadonlyArray<readonly [number, OscillatorType]> = [
      [293.66, 'sawtooth'],
      [369.99, 'triangle'],
      [440.0, 'sawtooth'],
      [554.37, 'triangle'],
      [659.25, 'sawtooth'],
    ];
    const oscs: OscillatorNode[] = [];
    for (const [freq, type] of voices) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, chordStart);
      osc.connect(filter);
      osc.start(chordStart);
      osc.stop(chordStart + chordDur + 0.03);
      oscs.push(osc);
    }

    oscs[0].onended = () => {
      for (const o of oscs) this.safeDisconnect(o);
      this.safeDisconnect(filter);
      this.safeDisconnect(env);
    };

    // 4. Sparkling top chime cascade over the Dmaj9 chord
    const shimmer: ReadonlyArray<readonly [number, number]> = [
      [0.19, 587.33],
      [0.245, 739.99],
      [0.3, 880.0],
      [0.355, 1108.73],
      [0.41, 1318.51],
    ];
    for (const [offset, freq] of shimmer) {
      this.playChimeNote(ctx, now + offset, freq, 0.48, 0.085, 'triangle');
    }
  }

  playUiClick(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.masterPreGain) return;

    const now = ctx.currentTime;
    // Crisp subtle 22ms tactical UI click
    this.playToneSweep(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.022,
      freqStart: 1680,
      freqEnd: 920,
      gain: 0.065,
      attack: 0.0015,
    });
    this.playNoiseBurst(ctx, this.whiteNoise, {
      startTime: now,
      duration: 0.012,
      filterType: 'highpass',
      freqStart: 3200,
      freqEnd: 3200,
      q: 1.0,
      gain: 0.04,
      attack: 0.001,
    });
  }
}

export const sfx = new CampusAudio();
