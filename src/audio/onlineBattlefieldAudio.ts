import { audioEngine } from './rockAudioEngine';

export type OnlineMusicMode = 'lobby' | 'countdown' | 'race';

export interface OnlineMusicSettings {
  volumePct: number; // 0..100
  muted: boolean;
}

const STORAGE_KEY = 'uracer_online_music_v1';
const CROSSFADE_SEC = 2.0;
const STOP_FADE_SEC = 0.4;
const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.22;

// 64 BPM => heavy, deliberate cinematic tempo (~0.234s per 16th note, 30s seamless 8-bar phrase)
const BPM = 64;
const BEAT_SEC = 60 / BPM;
const STEP_DURATION_SEC = BEAT_SEC / 4;
const LOOP_STEPS = 128; // 8 bars of 4/4

const DEFAULT_SETTINGS: OnlineMusicSettings = {
  volumePct: 80,
  muted: false,
};

function clampVolumePct(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SETTINGS.volumePct;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function loadSettings(): OnlineMusicSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<OnlineMusicSettings>;
    return {
      volumePct: clampVolumePct(
        typeof parsed.volumePct === 'number'
          ? parsed.volumePct
          : DEFAULT_SETTINGS.volumePct
      ),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: OnlineMusicSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function rampParam(
  param: AudioParam,
  target: number,
  now: number,
  durationSec: number
): void {
  const current = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current, now);
  param.linearRampToValueAtTime(target, now + Math.max(0.02, durationSec));
}

function getModeMix(mode: OnlineMusicMode) {
  switch (mode) {
    case 'countdown':
      return {
        lobbyDrums: 0.25,
        countdownDrums: 1.0,
        raceDrums: 0.0,
        stringsGain: 1.08,
        stringsTone: 980,
        reverbSend: 0.62,
        windGain: 0.22,
        modeDuck: 1.12,
        enginePocketGain: 0.0,
        masterToneCutoff: 3200,
      };
    case 'race':
      return {
        lobbyDrums: 0.0,
        countdownDrums: 0.0,
        raceDrums: 0.88,
        stringsGain: 0.68,
        stringsTone: 560,
        reverbSend: 0.34,
        windGain: 0.08,
        modeDuck: 0.36, // Slightly richer while engines stay clearly dominant
        enginePocketGain: -9.5, // Carve mid frequencies for engine clarity
        masterToneCutoff: 1200,
      };
    case 'lobby':
    default:
      return {
        lobbyDrums: 0.82,
        countdownDrums: 0.0,
        raceDrums: 0.0,
        stringsGain: 0.94,
        stringsTone: 820,
        reverbSend: 0.72,
        windGain: 0.16,
        modeDuck: 1.0,
        enginePocketGain: 0.0,
        masterToneCutoff: 2550,
      };
  }
}

// D minor cinematic progression (roots & dark upper voicings)
const PROGRESSION: {
  barStart: number;
  bass: number;
  fifth: number;
  upper: number[];
  motif: number;
}[] = [
  { barStart: 0, bass: 36.71, fifth: 55.0, upper: [73.42, 110.0, 174.61], motif: 146.83 }, // Dm (D-A-F)
  { barStart: 2, bass: 29.14, fifth: 43.65, upper: [58.27, 87.31, 146.83], motif: 130.81 }, // Bbmaj7 feel (Bb-F-D -> C)
  { barStart: 4, bass: 32.7, fifth: 49.0, upper: [65.41, 98.0, 146.83], motif: 116.54 }, // Csus2 -> Bb
  { barStart: 6, bass: 27.5, fifth: 41.2, upper: [55.0, 82.41, 138.59], motif: 110.0 }, // A dark pedal (hint of tension) -> resolves to Dm
];

/**
 * Generates a realistic, dark 3.8-second stereo hall / night-stadium impulse response
 * for lush Convolution Reverb instead of dry slapback delay.
 */
function createHallImpulseResponse(ctx: AudioContext): AudioBuffer {
  const durationSec = 3.8;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Soft early build + smooth exponential tail
      const env = Math.min(1, i / (ctx.sampleRate * 0.035)) * Math.pow(1 - t, 2.8);
      // Dark damping (high frequencies fade faster in a huge space)
      const white = Math.random() * 2 - 1;
      const damp = 0.08 + 0.35 * (1 - t);
      lp = lp + damp * (white - lp);
      // Gentle early reflections
      let early = 0;
      if (i === Math.floor(ctx.sampleRate * (ch === 0 ? 0.029 : 0.041))) early = 0.35;
      if (i === Math.floor(ctx.sampleRate * (ch === 0 ? 0.071 : 0.089))) early = 0.22;
      data[i] = lp * env * 0.9 + early;
    }
  }
  return buffer;
}

/**
 * Creates a smooth warm pink/brown noise buffer for dark night wind & drum skin thump.
 */
function createWarmNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 4.0);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3) * 0.24));
  }
  return buffer;
}

/**
 * Creates a soft warm cello-like PeriodicWave (fundamental-heavy with gentle bowed harmonics,
 * eliminating the harsh buzzy tone of a raw sawtooth oscillator).
 */
function createWarmStringWave(ctx: AudioContext): PeriodicWave {
  const harmonics = 14;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    // Rich fundamental & 2nd/3rd, steeply rolled upper partials for velvety bowed strings
    const rolloff = 1 / Math.pow(n, 1.48);
    const subtleWarmth = n === 2 ? 1.15 : n === 3 ? 0.92 : n % 2 === 0 ? 0.85 : 1.0;
    imag[n] = rolloff * subtleWarmth;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

/**
 * Dark cinematic "battlefield" soundtrack engine for ONLINE mode only.
 * Uses convolution hall reverb, custom bowed-string PeriodicWave with stereo unison
 * & cello body EQ formants, a brooding D-minor cinematic progression, distant night wind,
 * and layered deep taiko/gran-cassa war drums (no vocals).
 */
class OnlineBattlefieldAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private hallBuffer: AudioBuffer | null = null;
  private stringWave: PeriodicWave | null = null;

  private settings: OnlineMusicSettings = loadSettings();
  private globalAudioEnabled = true;
  private mode: OnlineMusicMode = 'lobby';
  private active = false;
  private unlocked = false;

  // Persistent bus graph
  private masterGain: GainNode | null = null;
  private modeDuckGain: GainNode | null = null;
  private enginePocketFilter: BiquadFilterNode | null = null;
  private masterToneFilter: BiquadFilterNode | null = null;
  private lobbyDrumsBus: GainNode | null = null;
  private countdownDrumsBus: GainNode | null = null;
  private raceDrumsBus: GainNode | null = null;
  private stringsBus: GainNode | null = null;
  private stringsToneFilter: BiquadFilterNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private windGain: GainNode | null = null;

  private persistentNodes: AudioNode[] = [];
  private persistentSources: AudioScheduledSourceNode[] = [];

  private schedulerId: number | null = null;
  private stopTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private listeners = new Set<(settings: OnlineMusicSettings) => void>();

  getSettings(): OnlineMusicSettings {
    return { ...this.settings };
  }

  getMode(): OnlineMusicMode {
    return this.mode;
  }

  isActive(): boolean {
    return this.active;
  }

  subscribe(listener: (settings: OnlineMusicSettings) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSettings());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitSettings(): void {
    const snap = this.getSettings();
    this.listeners.forEach((cb) => cb(snap));
  }

  private getEffectiveGain(): number {
    if (this.settings.muted || !this.globalAudioEnabled) return 0;
    const normalized = this.settings.volumePct / 100;
    return Math.pow(normalized, 1.15) * 1.1;
  }

  setVolume(volumePct: number): void {
    const next = clampVolumePct(volumePct);
    this.settings = {
      ...this.settings,
      volumePct: next,
      muted: next === 0 ? true : this.settings.muted,
    };
    saveSettings(this.settings);
    this.applyMasterVolume(0.08);
    this.emitSettings();
  }

  setMuted(muted: boolean): void {
    this.settings = {
      ...this.settings,
      muted,
      volumePct:
        !muted && this.settings.volumePct === 0 ? 50 : this.settings.volumePct,
    };
    saveSettings(this.settings);
    this.applyMasterVolume(0.18);
    this.emitSettings();
  }

  toggleMuted(): void {
    this.setMuted(!this.settings.muted);
  }

  setGlobalAudioEnabled(enabled: boolean): void {
    this.globalAudioEnabled = enabled;
    this.applyMasterVolume(0.2);
  }

  private applyMasterVolume(fadeSec: number): void {
    if (!this.ctx || !this.masterGain || !this.active) return;
    rampParam(
      this.masterGain.gain,
      this.getEffectiveGain(),
      this.ctx.currentTime,
      fadeSec
    );
  }

  async unlock(): Promise<boolean> {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.noiseBuffer = createWarmNoiseBuffer(this.ctx);
      this.hallBuffer = createHallImpulseResponse(this.ctx);
      this.stringWave = createWarmStringWave(this.ctx);
      return this.ctx;
    } catch {
      return null;
    }
  }

  async start(initialMode?: OnlineMusicMode): Promise<void> {
    if (initialMode) this.mode = initialMode;

    // Guarantee single active music track
    audioEngine.stopAllMusic();

    if (this.stopTimerId !== null) {
      window.clearTimeout(this.stopTimerId);
      this.stopTimerId = null;
    }

    if (!this.unlocked) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    if (!this.active) {
      this.buildGraph(ctx);
      this.active = true;
      this.stepIndex = 0;
      this.nextStepTime = ctx.currentTime + 0.08;

      this.applyModeMix(this.mode, 0.04);

      if (this.masterGain) {
        this.masterGain.gain.setValueAtTime(0, ctx.currentTime);
        rampParam(
          this.masterGain.gain,
          this.getEffectiveGain(),
          ctx.currentTime,
          1.8
        );
      }

      this.schedulerId = window.setInterval(
        () => this.schedulerTick(),
        SCHEDULER_INTERVAL_MS
      );
    } else {
      this.applyModeMix(this.mode, CROSSFADE_SEC);
      this.applyMasterVolume(0.4);
    }
  }

  setMode(nextMode: OnlineMusicMode): void {
    const changed = this.mode !== nextMode;
    this.mode = nextMode;
    if (!this.active || !this.ctx) return;
    if (changed) {
      this.applyModeMix(nextMode, CROSSFADE_SEC);
    }
  }

  private applyModeMix(mode: OnlineMusicMode, fadeSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const mix = getModeMix(mode);

    if (this.lobbyDrumsBus) {
      rampParam(this.lobbyDrumsBus.gain, mix.lobbyDrums, now, fadeSec);
    }
    if (this.countdownDrumsBus) {
      rampParam(this.countdownDrumsBus.gain, mix.countdownDrums, now, fadeSec);
    }
    if (this.raceDrumsBus) {
      rampParam(this.raceDrumsBus.gain, mix.raceDrums, now, fadeSec);
    }
    if (this.stringsBus) {
      rampParam(this.stringsBus.gain, mix.stringsGain, now, fadeSec);
    }
    if (this.stringsToneFilter) {
      rampParam(this.stringsToneFilter.frequency, mix.stringsTone, now, fadeSec);
    }
    if (this.reverbSendGain) {
      rampParam(this.reverbSendGain.gain, mix.reverbSend, now, fadeSec);
    }
    if (this.windGain) {
      rampParam(this.windGain.gain, mix.windGain, now, fadeSec);
    }
    if (this.modeDuckGain) {
      rampParam(this.modeDuckGain.gain, mix.modeDuck, now, fadeSec);
    }
    if (this.enginePocketFilter) {
      rampParam(
        this.enginePocketFilter.gain,
        mix.enginePocketGain,
        now,
        fadeSec
      );
    }
    if (this.masterToneFilter) {
      rampParam(
        this.masterToneFilter.frequency,
        mix.masterToneCutoff,
        now,
        fadeSec
      );
    }
  }

  stop(immediate = false): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }

    if (!this.active) return;
    this.active = false;

    const ctx = this.ctx;
    const masterGain = this.masterGain;

    if (this.stopTimerId !== null) {
      window.clearTimeout(this.stopTimerId);
      this.stopTimerId = null;
    }

    if (!ctx || !masterGain || immediate) {
      this.teardownGraph();
      return;
    }

    rampParam(masterGain.gain, 0, ctx.currentTime, STOP_FADE_SEC);
    this.stopTimerId = window.setTimeout(() => {
      this.stopTimerId = null;
      if (!this.active) {
        this.teardownGraph();
      }
    }, Math.ceil((STOP_FADE_SEC + 0.08) * 1000));
  }

  private buildGraph(ctx: AudioContext): void {
    this.teardownGraph();

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    // Soft mastering limiter/glue compressor for big cinematic headroom without clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.0;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.26;

    // Gentle sub highpass to remove muddy sub-28Hz rumble
    const subCut = ctx.createBiquadFilter();
    subCut.type = 'highpass';
    subCut.frequency.value = 28;
    subCut.Q.value = 0.7;

    const masterToneFilter = ctx.createBiquadFilter();
    masterToneFilter.type = 'lowpass';
    masterToneFilter.frequency.value = 2400;
    masterToneFilter.Q.value = 0.5;

    const enginePocketFilter = ctx.createBiquadFilter();
    enginePocketFilter.type = 'peaking';
    enginePocketFilter.frequency.value = 620;
    enginePocketFilter.Q.value = 0.65;
    enginePocketFilter.gain.value = 0;

    const modeDuckGain = ctx.createGain();
    modeDuckGain.gain.value = 0.9;

    const lobbyDrumsBus = ctx.createGain();
    const countdownDrumsBus = ctx.createGain();
    const raceDrumsBus = ctx.createGain();
    const stringsBus = ctx.createGain();

    // Woody cello/contrabass body formant chain
    const bodyWarmth = ctx.createBiquadFilter();
    bodyWarmth.type = 'peaking';
    bodyWarmth.frequency.value = 185;
    bodyWarmth.Q.value = 0.9;
    bodyWarmth.gain.value = 3.5;

    const mudCut = ctx.createBiquadFilter();
    mudCut.type = 'peaking';
    mudCut.frequency.value = 340;
    mudCut.Q.value = 1.3;
    mudCut.gain.value = -2.5;

    const stringsToneFilter = ctx.createBiquadFilter();
    stringsToneFilter.type = 'lowpass';
    stringsToneFilter.frequency.value = 760;
    stringsToneFilter.Q.value = 0.75;

    // Lush stereo hall convolution reverb
    const reverbSendGain = ctx.createGain();
    reverbSendGain.gain.value = 0.72;
    const convolver = ctx.createConvolver();
    if (this.hallBuffer) {
      convolver.buffer = this.hallBuffer;
    }
    const reverbWetFilter = ctx.createBiquadFilter();
    reverbWetFilter.type = 'lowpass';
    reverbWetFilter.frequency.value = 1800;

    // Atmospheric dark night wind bed
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;

    // Wire graph
    lobbyDrumsBus.connect(modeDuckGain);
    countdownDrumsBus.connect(modeDuckGain);
    raceDrumsBus.connect(modeDuckGain);

    lobbyDrumsBus.connect(reverbSendGain);
    countdownDrumsBus.connect(reverbSendGain);
    raceDrumsBus.connect(reverbSendGain);

    stringsBus.connect(bodyWarmth);
    bodyWarmth.connect(mudCut);
    mudCut.connect(stringsToneFilter);
    stringsToneFilter.connect(modeDuckGain);
    stringsToneFilter.connect(reverbSendGain);

    windGain.connect(modeDuckGain);

    reverbSendGain.connect(convolver);
    convolver.connect(reverbWetFilter);
    reverbWetFilter.connect(modeDuckGain);

    modeDuckGain.connect(enginePocketFilter);
    enginePocketFilter.connect(subCut);
    subCut.connect(masterToneFilter);
    masterToneFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.masterGain = masterGain;
    this.modeDuckGain = modeDuckGain;
    this.enginePocketFilter = enginePocketFilter;
    this.masterToneFilter = masterToneFilter;
    this.lobbyDrumsBus = lobbyDrumsBus;
    this.countdownDrumsBus = countdownDrumsBus;
    this.raceDrumsBus = raceDrumsBus;
    this.stringsBus = stringsBus;
    this.stringsToneFilter = stringsToneFilter;
    this.reverbSendGain = reverbSendGain;
    this.windGain = windGain;

    this.persistentNodes.push(
      masterGain,
      compressor,
      subCut,
      masterToneFilter,
      enginePocketFilter,
      modeDuckGain,
      lobbyDrumsBus,
      countdownDrumsBus,
      raceDrumsBus,
      stringsBus,
      bodyWarmth,
      mudCut,
      stringsToneFilter,
      reverbSendGain,
      convolver,
      reverbWetFilter,
      windGain
    );

    this.startAtmosphereBed(ctx, windGain);
  }

  /**
   * Very soft, slow-breathing dark stadium / night-wind bed so silence between
   * drum hits feels alive and cavernous instead of dead digital air.
   */
  private startAtmosphereBed(ctx: AudioContext, windDest: GainNode): void {
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 180;
    bp.Q.value = 0.65;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 75;
    lfo.connect(lfoDepth);
    lfoDepth.connect(bp.frequency);

    noise.connect(bp);
    bp.connect(windDest);

    noise.start(now);
    lfo.start(now);

    this.persistentSources.push(noise, lfo);
    this.persistentNodes.push(noise, bp, lfo, lfoDepth);
  }

  private schedulerTick(): void {
    if (!this.active || !this.ctx || this.ctx.state !== 'running') return;

    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      this.scheduleStep(this.stepIndex, this.nextStepTime);
      this.stepIndex = (this.stepIndex + 1) % LOOP_STEPS;
      this.nextStepTime += STEP_DURATION_SEC;
    }
  }

  private scheduleStep(step: number, time: number): void {
    const bar = Math.floor(step / 16); // 0..7
    const s = step % 16; // 0..15

    // Smooth energy arc across the 8-bar cinematic phrase
    const build = bar < 6 ? 0.62 + (bar / 5) * 0.38 : bar === 6 ? 0.96 : 0.78;

    // 1. Warm stereo bowed string ensemble chord (changes every 2 bars)
    const chord = PROGRESSION.find((p) => p.barStart === bar);
    if (chord && s === 0) {
      const dur = BEAT_SEC * 8.4; // slight overlap for seamless legato crossfade
      // Deep center contrabass pedal
      this.triggerBowedString(chord.bass, time, dur, 0.24, 0, true);
      this.triggerBowedString(chord.fifth, time, dur, 0.12, 0, true);

      // Stereo spread cello/viola ensemble voices
      chord.upper.forEach((freq, idx) => {
        const pan = idx === 0 ? -0.45 : idx === 1 ? 0.45 : idx % 2 === 0 ? -0.25 : 0.25;
        this.triggerBowedString(freq, time, dur, 0.105 * build, pan, false);
      });
    }

    // 2. Slow haunting solo cello motif (enters bar 0, 2, 4, 6 on beat 3)
    const barChord =
      PROGRESSION.slice()
        .reverse()
        .find((p) => bar >= p.barStart) ?? PROGRESSION[0];
    if (bar % 2 === 0 && s === 8) {
      this.triggerSoloCello(barChord.motif, time, BEAT_SEC * 3.8, 0.115 * build);
    }
    if (bar === 7 && s === 8) {
      // Dark leading note sliding back into D
      this.triggerSoloCello(138.59, time, BEAT_SEC * 2.2, 0.095);
    }

    // 3. LOBBY drums — sparse, deep, cavernous cinematic booms
    if (this.lobbyDrumsBus) {
      if (s === 0) {
        this.triggerTaikoHit(this.lobbyDrumsBus, time, 'low', 0.72 * build);
      } else if (s === 10 && bar % 2 === 1) {
        this.triggerTaikoHit(this.lobbyDrumsBus, time, 'mid', 0.42 * build);
      } else if (s === 14 && bar >= 3) {
        this.triggerTaikoHit(this.lobbyDrumsBus, time, 'tom', 0.36 * build);
      }
      if (s === 8 && bar >= 4) {
        this.triggerTaikoHit(this.lobbyDrumsBus, time, 'sub', 0.56 * build);
      }
    }

    // 4. COUNTDOWN (last 10 seconds) — escalating war-drum barrage
    if (this.countdownDrumsBus) {
      if (s === 0) {
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'low', 1.0);
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'sub', 0.86);
      } else if (s === 8) {
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'low', 0.82);
      }
      if (s === 4 || s === 12) {
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'mid', 0.68);
      }
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'tom', s === 14 ? 0.58 : 0.44);
      }
      if (s === 15) {
        // Urgent pick-up tom leading into the downbeat boom
        this.triggerTaikoHit(this.countdownDrumsBus, time, 'tom', 0.56);
      }
      if (s === 0 && bar % 2 === 0) {
        this.triggerLowBraam(time, bar === 6 ? 36.71 : 36.71, 0.17);
      }
    }

    // 5. RACE pulse — subtle deep heartbeat under engine roar
    if (this.raceDrumsBus) {
      if (s === 0) {
        this.triggerTaikoHit(this.raceDrumsBus, time, 'sub', 0.52);
      } else if (s === 8) {
        this.triggerTaikoHit(this.raceDrumsBus, time, 'mid', 0.34);
      }
    }
  }

  /**
   * Stereo unison bowed string voice using custom warm PeriodicWave + gentle natural vibrato.
   */
  private triggerBowedString(
    freq: number,
    startTime: number,
    durationSec: number,
    level: number,
    pan: number,
    isBass: boolean
  ): void {
    const ctx = this.ctx;
    const dest = this.stringsBus;
    if (!ctx || !dest) return;

    const env = ctx.createGain();
    const attack = isBass ? 0.9 : 1.35;
    const release = 1.4;
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + attack);
    env.gain.setValueAtTime(level * 0.94, startTime + Math.max(attack, durationSec - release));
    env.gain.linearRampToValueAtTime(0.0001, startTime + durationSec);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(pan, startTime);
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    // Two subtly detuned bowed unison voices for organic ensemble shimmer
    const detunes = isBass ? [0, 2.5] : [-5.5, 5.5];
    const vibrato = !isBass ? ctx.createOscillator() : null;
    const vibGain = !isBass ? ctx.createGain() : null;
    if (vibrato && vibGain) {
      vibrato.type = 'sine';
      vibrato.frequency.setValueAtTime(4.9 + Math.random() * 0.5, startTime);
      vibGain.gain.setValueAtTime(0.001, startTime);
      vibGain.gain.linearRampToValueAtTime(freq * 0.0055, startTime + 1.6);
      vibrato.connect(vibGain);
      vibrato.start(startTime);
      vibrato.stop(startTime + durationSec + 0.05);
    }

    detunes.forEach((d) => {
      const osc = ctx.createOscillator();
      if (isBass) {
        osc.type = d === 0 ? 'triangle' : 'sine';
      } else if (this.stringWave) {
        osc.setPeriodicWave(this.stringWave);
      } else {
        osc.type = 'triangle';
      }
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(d, startTime);
      if (vibGain) vibGain.connect(osc.frequency);

      const g = ctx.createGain();
      g.gain.value = 1 / detunes.length;
      osc.connect(g);
      g.connect(env);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.06);
    });
  }

  /**
   * Soft, expressive solo cello note with delayed vibrato and breathy bow swell.
   */
  private triggerSoloCello(
    freq: number,
    startTime: number,
    durationSec: number,
    level: number
  ): void {
    const ctx = this.ctx;
    const dest = this.stringsBus;
    if (!ctx || !dest) return;

    const osc = ctx.createOscillator();
    if (this.stringWave) {
      osc.setPeriodicWave(this.stringWave);
    } else {
      osc.type = 'triangle';
    }
    osc.frequency.setValueAtTime(freq, startTime);

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.4, startTime);
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0.001, startTime);
    vibDepth.gain.linearRampToValueAtTime(freq * 0.008, startTime + 1.1);
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, startTime);
    lp.frequency.linearRampToValueAtTime(880, startTime + durationSec * 0.45);
    lp.frequency.linearRampToValueAtTime(380, startTime + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + durationSec * 0.32);
    env.gain.linearRampToValueAtTime(0.0001, startTime + durationSec);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    osc.connect(lp);
    lp.connect(env);
    if (panner) {
      panner.pan.setValueAtTime(-0.18, startTime);
      env.connect(panner);
      panner.connect(dest);
    } else {
      env.connect(dest);
    }

    osc.start(startTime);
    vib.start(startTime);
    osc.stop(startTime + durationSec + 0.06);
    vib.stop(startTime + durationSec + 0.06);
  }

  /**
   * Subtle deep cinematic brass/low-horn swell ("braam") used sparingly in countdown only.
   */
  private triggerLowBraam(
    startTime: number,
    freq: number,
    level: number
  ): void {
    const ctx = this.ctx;
    const dest = this.stringsBus;
    if (!ctx || !dest) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, startTime);
    filter.frequency.exponentialRampToValueAtTime(440, startTime + 0.25);
    filter.frequency.exponentialRampToValueAtTime(130, startTime + 2.4);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.6);

    filter.connect(env);
    env.connect(dest);

    [-7, 0, 7].forEach((det) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(det, startTime);
      const g = ctx.createGain();
      g.gain.value = 0.34;
      osc.connect(g);
      g.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + 2.65);
    });
  }

  /**
   * Massive, organic layered taiko / gran-cassa war drum synthesis with warm room punch.
   */
  private triggerTaikoHit(
    dest: GainNode,
    startTime: number,
    kind: 'sub' | 'low' | 'mid' | 'tom',
    velocity: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const params =
      kind === 'sub'
        ? { fStart: 78, fEnd: 31, decay: 1.25, noiseFreq: 165, noiseAmt: 0.22, pan: 0 }
        : kind === 'low'
          ? { fStart: 112, fEnd: 41, decay: 0.92, noiseFreq: 250, noiseAmt: 0.36, pan: -0.08 }
          : kind === 'mid'
            ? { fStart: 146, fEnd: 56, decay: 0.54, noiseFreq: 380, noiseAmt: 0.4, pan: 0.22 }
            : { fStart: 192, fEnd: 74, decay: 0.36, noiseFreq: 520, noiseAmt: 0.34, pan: -0.28 };

    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (out) {
      out.pan.setValueAtTime(params.pan + (Math.random() - 0.5) * 0.14, startTime);
      out.connect(dest);
    }
    const target = out ?? dest;

    // Drum shell body (triangle + sine weighted for woody chest resonance)
    const body = ctx.createOscillator();
    body.type = kind === 'sub' ? 'sine' : 'triangle';
    body.frequency.setValueAtTime(params.fStart, startTime);
    body.frequency.exponentialRampToValueAtTime(
      params.fEnd,
      startTime + Math.min(0.16, params.decay * 0.28)
    );

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, startTime);
    bodyGain.gain.linearRampToValueAtTime(velocity * 0.82, startTime + 0.009);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + params.decay);

    body.connect(bodyGain);
    bodyGain.connect(target);
    body.start(startTime);
    body.stop(startTime + params.decay + 0.06);

    // Warm skin slap / soft mallet attack
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(params.noiseFreq * 1.4, startTime);
      lp.frequency.exponentialRampToValueAtTime(params.noiseFreq * 0.45, startTime + 0.14);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, startTime);
      nGain.gain.linearRampToValueAtTime(velocity * params.noiseAmt, startTime + 0.005);
      nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);

      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(target);
      noise.start(startTime, Math.random() * 2.5, 0.2);
    }
  }

  private teardownGraph(): void {
    for (const src of this.persistentSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.persistentSources = [];

    for (const node of this.persistentNodes) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
    this.persistentNodes = [];

    this.masterGain = null;
    this.modeDuckGain = null;
    this.enginePocketFilter = null;
    this.masterToneFilter = null;
    this.lobbyDrumsBus = null;
    this.countdownDrumsBus = null;
    this.raceDrumsBus = null;
    this.stringsBus = null;
    this.stringsToneFilter = null;
    this.reverbSendGain = null;
    this.windGain = null;
  }
}

export const onlineBattlefieldAudio = new OnlineBattlefieldAudioEngine();
