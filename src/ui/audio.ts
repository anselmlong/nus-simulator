import type { MoveMode, TimeWeatherState } from '../types';

export interface AudioUpdateState {
  rainIntensity?: number;
  nightFactor?: number;
  speed?: number;
  grounded?: boolean;
  mode?: MoveMode;
  weather?: TimeWeatherState;
}

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class CampusAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous ambient nodes
  private breezeGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private cicadaGain: GainNode | null = null;

  private muted = false;
  private initialized = false;
  private cricketTimer = 1.6;
  private thunderTimer = 9.0;
  private stepTimer = 0.2;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.ensureContext();
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true, once: true });
      window.addEventListener('keydown', unlock, { passive: true, once: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 3.0);
      this.setupAmbience(this.ctx);
      this.initialized = true;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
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
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  private setupAmbience(ctx: AudioContext): void {
    if (!this.masterGain || !this.noiseBuffer) return;

    // 1. Soft tropical campus breeze
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = this.noiseBuffer;
    breezeSrc.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 420;
    this.breezeGain = ctx.createGain();
    this.breezeGain.gain.value = 0.035;
    breezeSrc.connect(breezeFilter).connect(this.breezeGain).connect(this.masterGain);
    breezeSrc.start();

    // 2. Tropical rain layer
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 1250;
    rainBand.Q.value = 0.55;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainBand).connect(this.rainGain).connect(this.masterGain);
    rainSrc.start();

    // 3. Movement wind rush (glide / swing / fast bike)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.9;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.masterGain);
    windSrc.start();

    // 4. Subtle daytime Singapore cicada chorus (very delicate high-band shimmer)
    const cicadaSrc = ctx.createBufferSource();
    cicadaSrc.buffer = this.noiseBuffer;
    cicadaSrc.loop = true;
    const cicadaBand = ctx.createBiquadFilter();
    cicadaBand.type = 'bandpass';
    cicadaBand.frequency.value = 5100;
    cicadaBand.Q.value = 8.0;
    this.cicadaGain = ctx.createGain();
    this.cicadaGain.gain.value = 0.004;
    cicadaSrc.connect(cicadaBand).connect(this.cicadaGain).connect(this.masterGain);
    cicadaSrc.start();
  }

  private playCricketChirp(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 3);
    const freq = 4150 + Math.random() * 550;

    for (let i = 0; i < pulses; i++) {
      const start = now + i * 0.068;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.012, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.048);

      osc.connect(gain).connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.055);
    }
  }

  private playDistantThunder(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(115, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 2.4);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
    src.stop(now + 2.9);
  }

  private playSoftFootstep(sprint: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(sprint ? 340 : 260, now);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    const peak = sprint ? 0.055 : 0.032;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.08);
  }

  public update(dt: number, state: AudioUpdateState): void {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;

    const safeDt = clamp(dt, 0, 0.15);
    const now = this.ctx.currentTime;
    const rain = clamp(state.rainIntensity ?? state.weather?.rainIntensity ?? 0, 0, 1);
    const night = clamp(state.nightFactor ?? state.weather?.nightFactor ?? 0, 0, 1);
    const speed = Math.max(0, state.speed ?? 0);
    const mode = state.mode ?? 'walk';
    const grounded = state.grounded ?? true;

    // Smooth ambient layer targets
    if (this.breezeGain) {
      const target = this.muted ? 0 : 0.032 + rain * 0.025;
      this.breezeGain.gain.setTargetAtTime(target, now, 0.25);
    }
    if (this.rainGain) {
      const target = this.muted ? 0 : rain * 0.28;
      this.rainGain.gain.setTargetAtTime(target, now, 0.25);
    }
    if (this.cicadaGain) {
      // Quiet during rain or deep night
      const dayClear = (1 - night * 0.85) * (1 - rain * 0.9);
      const target = this.muted ? 0 : 0.005 * dayClear;
      this.cicadaGain.gain.setTargetAtTime(target, now, 0.35);
    }
    if (this.windGain) {
      const airborne = mode === 'glide' || mode === 'swing' || mode === 'air';
      const fastFactor = clamp((speed - (airborne ? 4 : 9)) / 18, 0, 1);
      const target = this.muted ? 0 : fastFactor * (airborne ? 0.14 : 0.07);
      this.windGain.gain.setTargetAtTime(target, now, 0.12);
    }

    // Night crickets when dry
    if (night > 0.42 && rain < 0.35) {
      this.cricketTimer -= safeDt;
      if (this.cricketTimer <= 0) {
        this.playCricketChirp();
        this.cricketTimer = 2.0 + Math.random() * 4.2;
      }
    }

    // Occasional distant thunder in monsoon storm
    if (rain > 0.72) {
      this.thunderTimer -= safeDt;
      if (this.thunderTimer <= 0) {
        this.playDistantThunder();
        this.thunderTimer = 10 + Math.random() * 14;
      }
    }

    // Footsteps while walking / sprinting on ground
    if (grounded && (mode === 'walk' || mode === 'sprint') && speed > 1.2) {
      this.stepTimer -= safeDt;
      if (this.stepTimer <= 0) {
        this.playSoftFootstep(mode === 'sprint');
        this.stepTimer = mode === 'sprint' ? 0.28 : 0.44;
      }
    } else {
      this.stepTimer = Math.min(this.stepTimer, 0.14);
    }
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.13);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playLand(impact: number): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const strength = clamp(impact, 0.12, 1.4);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + strength * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11 * strength, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playBikeBell(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const strike = (offset: number) => {
      const t = now + offset;
      const partials = [
        { freq: 2420, amp: 0.09, dur: 0.45 },
        { freq: 5180, amp: 0.045, dur: 0.28 },
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(p.amp, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
        osc.connect(gain).connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + p.dur + 0.02);
      }
    };

    strike(0);
    strike(0.12);
  }

  public playBikeToggle(on: boolean): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const freqs = on ? [380, 560] : [520, 320];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  public playWebShoot(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now, 0, 0.18);
  }

  public playChargeRelease(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCatPurr(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Warm trill purr
    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const outGain = ctx.createGain();

    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(180, now);
    carrier.frequency.linearRampToValueAtTime(220, now + 0.35);

    lfo.type = 'sine';
    lfo.frequency.value = 26;
    lfoGain.gain.value = 0.035;

    outGain.gain.setValueAtTime(0.0001, now);
    outGain.gain.linearRampToValueAtTime(0.065, now + 0.06);
    outGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    lfo.connect(lfoGain).connect(outGain.gain);
    carrier.connect(outGain).connect(this.masterGain);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + 0.48);
    lfo.stop(now + 0.48);

    // Sweet rising chirp
    const chirp = ctx.createOscillator();
    const chirpGain = ctx.createGain();
    chirp.type = 'sine';
    chirp.frequency.setValueAtTime(680, now + 0.05);
    chirp.frequency.exponentialRampToValueAtTime(980, now + 0.21);
    chirpGain.gain.setValueAtTime(0.0001, now + 0.05);
    chirpGain.gain.linearRampToValueAtTime(0.055, now + 0.09);
    chirpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    chirp.connect(chirpGain).connect(this.masterGain);
    chirp.start(now + 0.05);
    chirp.stop(now + 0.27);
  }

  public playCanteenPing(count: number, total: number): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const safeTotal = Math.max(1, total);
    const ratio = clamp((count - 1) / safeTotal, 0, 1);
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.floor(ratio * PENTATONIC_HZ.length));
    const baseFreq = PENTATONIC_HZ[idx];

    [baseFreq, baseFreq * 1.5].forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playCanteenWin(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];

    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  public playBusDoor(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Pneumatic door hiss
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1800;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      src.connect(filter).connect(gain).connect(this.masterGain);
      src.start(now, 0, 0.36);
    }

    // Two-tone Singapore transit ding-dong
    [659.25, 523.25].forEach((freq, idx) => {
      const t = now + 0.08 + idx * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (this.muted || !ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.025);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }
}
