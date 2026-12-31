// Sintetizador procedural en tiempo real de motores de competición por disciplina (Web Audio API)
// Monoplazas:
//   - Tier 0 (Open Wheel F3): Motor 4 cilindros atmosférico cálido y suave (sin zumbido agudo)
//   - Tier 1 (F2): V6 potente de medios cálidos
//   - Tier 2 (F1): V6 Turbo-Híbrido afinado con silbido suave solo al activar DRS/ERS
// GT & Turismos: V8 / Flat-6 grave y musculoso con escape ronco
// Prototipos & Resistencia: Hypercar LMP grave/medio + zumbido eléctrico MGU-K controlado

import { DisciplineId } from '../types';

function createWarmOverdriveCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

function createSoftLimiterCurve(): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 1.18) * 0.82;
  }
  return curve;
}

function createAeroNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 1.5);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    lp = lp * 0.88 + w * 0.12;
    data[i] = Math.max(-0.85, Math.min(0.85, lp));
  }
  return buffer;
}

function createExhaustNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2.0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Ruido marrón/rosa muy suave para dar textura orgánica de escape sin siseo áspero
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    brown = (brown + 0.035 * w) / 1.035;
    data[i] = Math.max(-0.9, Math.min(0.9, brown * 2.6));
  }
  return buffer;
}

function createRainNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2.0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    // Ruido rosa suave para lluvia realista con cuerpo y chisporroteo de agua
    lp = lp * 0.52 + w * 0.48;
    data[i] = Math.max(-0.95, Math.min(0.95, lp));
  }
  return buffer;
}

/**
 * Generates procedural combustion & mechanical intake noise shaped uniquely per engine layout
 * (crisper high-RPM induction on Monoplazas, choppy V8 pulse noise on GT, smooth turbo hiss on Hypercar).
 */
function createCombustionNoiseBuffer(
  ctx: BaseAudioContext,
  discipline: DisciplineId,
  tierIndex: number
): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 1.6);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let prev = 0;
  let b1 = 0;
  let b2 = 0;
  const pulseHz =
    discipline === 'gt'
      ? tierIndex === 0
        ? 44
        : 52
      : discipline === 'resistencia'
        ? 78
        : tierIndex <= 0
          ? 64
          : tierIndex === 1
            ? 88
            : 112;
  const sr = ctx.sampleRate;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    // Pink-ish weighted filter for warm texture
    b1 = 0.84 * b1 + 0.16 * white;
    b2 = 0.62 * b2 + 0.38 * (white - prev);
    prev = white;
    // Cyclic combustion pulse envelope synchronized to cylinder firing character
    const phase = (t * pulseHz) % 1;
    const pulse = discipline === 'gt' ? 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(phase * Math.PI)), 2.2) : 0.55 + 0.45 * Math.sin(phase * Math.PI * 2);
    const grit = discipline === 'gt' ? b1 * 1.45 + b2 * 0.25 : b1 * 0.9 + b2 * 0.42;
    data[i] = Math.max(-0.92, Math.min(0.92, grit * pulse));
  }
  return buffer;
}

function createPopNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 0.12);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const env = Math.exp((-i / len) * 6.5);
    const w = Math.random() * 2 - 1;
    lp = lp * 0.58 + w * 0.42;
    data[i] = Math.max(-0.95, Math.min(0.95, lp * env * 1.8));
  }
  return buffer;
}

/**
 * Genera una onda armónica específica por tipo de motor para evitar el zumbido estático
 * de una onda diente de sierra pura.
 */
function createEnginePeriodicWave(
  ctx: BaseAudioContext,
  harmonics: number[]
): PeriodicWave {
  const real = new Float32Array(harmonics.length + 1);
  const imag = new Float32Array(harmonics.length + 1);
  real[0] = 0;
  imag[0] = 0;
  for (let i = 0; i < harmonics.length; i++) {
    imag[i + 1] = harmonics[i];
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

interface DisciplineSoundProfile {
  minHz: number;
  maxHz: number;
  subRatio: number;
  subGain: number;
  harmonics: number[];
  exhaustNoiseGain: number;
  whineMinHz: number;
  whineMaxHz: number;
  whineGain: number;
  whineBoostOnly: boolean;
  filterMinHz: number;
  filterMaxHz: number;
  filterQ: number;
  highShelfFreqHz: number;
  highShelfGainDb: number;
  drive: number;
  bassBoostDb: number;
  bassBoostHz: number;
  midGrowlDb: number;
  midGrowlHz: number;
  aeroLevel: number;
  aeroFreqHz: number;
  dcBlockHz: number;
  maxGears: number;
  masterGainMult: number;
}

function resolveProfile(discipline: DisciplineId, tierIndex: number): DisciplineSoundProfile {
  if (discipline === 'monoplazas') {
    // Tier 0: Open Wheel F3 — sonido cálido, redondo y agradable (cero vibración eléctrica aguda)
    if (tierIndex <= 0) {
      return {
        minHz: 62,
        maxHz: 146,
        subRatio: 0.5,
        subGain: 0.42,
        // Orden de encendido 4 cilindros / F3 suave: cuerpo en fundamentales, caída rápida en agudos
        harmonics: [0.85, 0.92, 0.44, 0.28, 0.12, 0.05],
        exhaustNoiseGain: 0.16,
        whineMinHz: 420,
        whineMaxHz: 780,
        whineGain: 0,
        whineBoostOnly: true,
        filterMinHz: 320,
        filterMaxHz: 860,
        filterQ: 0.72,
        highShelfFreqHz: 1050,
        highShelfGainDb: -7.5,
        drive: 1.55,
        bassBoostDb: 4.5,
        bassBoostHz: 115,
        midGrowlDb: 1.5,
        midGrowlHz: 210,
        aeroLevel: 0.055,
        aeroFreqHz: 520,
        dcBlockHz: 32,
        maxGears: 6,
        masterGainMult: 0.78,
      };
    }

    // Tier 1: F2 — V6 con más cuerpo en medios, cálido y sin fatiga
    if (tierIndex === 1) {
      return {
        minHz: 74,
        maxHz: 170,
        subRatio: 0.5,
        subGain: 0.36,
        harmonics: [0.68, 0.88, 0.78, 0.32, 0.16, 0.12, 0.05],
        exhaustNoiseGain: 0.14,
        whineMinHz: 520,
        whineMaxHz: 980,
        whineGain: 0.01,
        whineBoostOnly: true,
        filterMinHz: 380,
        filterMaxHz: 1040,
        filterQ: 0.8,
        highShelfFreqHz: 1250,
        highShelfGainDb: -6.0,
        drive: 1.75,
        bassBoostDb: 3.5,
        bassBoostHz: 115,
        midGrowlDb: 2.0,
        midGrowlHz: 235,
        aeroLevel: 0.055,
        aeroFreqHz: 580,
        dcBlockHz: 32,
        maxGears: 6,
        masterGainMult: 0.82,
      };
    }

    // Tier 2+: F1 — V6 Turbo-Híbrido refinado y musical (silbido suave solo con DRS/ERS)
    return {
      minHz: 88,
      maxHz: 196,
      subRatio: 0.5,
      subGain: 0.32,
      harmonics: [0.55, 0.85, 0.92, 0.38, 0.22, 0.18, 0.08],
      exhaustNoiseGain: 0.12,
      whineMinHz: 620,
      whineMaxHz: 1180,
      whineGain: 0.016,
      whineBoostOnly: true,
      filterMinHz: 440,
      filterMaxHz: 1220,
      filterQ: 0.85,
      highShelfFreqHz: 1400,
      highShelfGainDb: -5.5,
      drive: 1.85,
      bassBoostDb: 2.5,
      bassBoostHz: 115,
      midGrowlDb: 1.8,
      midGrowlHz: 250,
      aeroLevel: 0.058,
      aeroFreqHz: 640,
      dcBlockHz: 34,
      maxGears: 8,
      masterGainMult: 0.84,
    };
  }

  if (discipline === 'gt') {
    const isDiv1 = tierIndex === 0;
    return {
      minHz: isDiv1 ? 39 : 44,
      maxHz: isDiv1 ? 88 : 98,
      subRatio: 0.5,
      subGain: 0.55,
      harmonics: [0.9, 0.72, 0.56, 0.42, 0.24, 0.14, 0.08],
      exhaustNoiseGain: 0.18,
      whineMinHz: 180,
      whineMaxHz: 320,
      whineGain: 0,
      whineBoostOnly: true,
      filterMinHz: 195,
      filterMaxHz: 640,
      filterQ: 1.25,
      highShelfFreqHz: 950,
      highShelfGainDb: -4.5,
      drive: 2.95,
      bassBoostDb: 7.0,
      bassBoostHz: 125,
      midGrowlDb: 4.0,
      midGrowlHz: 215,
      aeroLevel: 0.032,
      aeroFreqHz: 410,
      dcBlockHz: 22,
      maxGears: 6,
      masterGainMult: 1.05,
    };
  }

  // Prototipos & Resistencia: Hypercar LMP grave/medio + MGU-K controlado
  return {
    minHz: 78,
    maxHz: 176,
    subRatio: 0.5,
    subGain: 0.42,
    harmonics: [0.72, 0.84, 0.62, 0.34, 0.18, 0.1, 0.05],
    exhaustNoiseGain: 0.15,
    whineMinHz: 560,
    whineMaxHz: 1280,
    whineGain: 0.028,
    whineBoostOnly: false,
    filterMinHz: 410,
    filterMaxHz: 1280,
    filterQ: 0.95,
    highShelfFreqHz: 1350,
    highShelfGainDb: -5.0,
    drive: 2.05,
    bassBoostDb: 3.5,
    bassBoostHz: 120,
    midGrowlDb: 2.2,
    midGrowlHz: 225,
    aeroLevel: 0.05,
    aeroFreqHz: 560,
    dcBlockHz: 28,
    maxGears: 7,
    masterGainMult: 0.9,
  };
}

export interface RaceEngineAudioParams {
  discipline: DisciplineId;
  seriesTierIndex?: number;
  isRacing: boolean;
  muted: boolean;
  volumePct: number;
  speedMult: 1 | 2 | 3 | 4;
  throttleLoad: number; // 0.35 .. 1.0
  boostActive: boolean;
  inPit: boolean;
  pitPhase?: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
  pitStopElapsedSec?: number;
  pitStopDurationSec?: number;
  pitFumbleWheel?: 'FL' | 'FR' | 'RL' | 'RR' | null;
  pitDoubleStackWait?: boolean;
  watchedCarId?: string;
  battling: boolean;
  isRaining?: boolean;
}

class RaceAudioEngine {
  private ctx: AudioContext | null = null;
  private active = false;
  private currentDiscipline: DisciplineId = 'monoplazas';
  private currentTierIndex = 0;

  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscMain: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private exhaustNoiseSource: AudioBufferSourceNode | null = null;
  private exhaustNoiseGain: GainNode | null = null;
  private combustionNoiseSource: AudioBufferSourceNode | null = null;
  private combustionFilter: BiquadFilterNode | null = null;
  private combustionNoiseGain: GainNode | null = null;
  private popBuffer: AudioBuffer | null = null;
  private compNode: DynamicsCompressorNode | null = null;
  private oscWhine: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private aeroSource: AudioBufferSourceNode | null = null;
  private aeroGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainDropGain: GainNode | null = null;

  private nextRainDropAt = 0;
  private currentGear = 3;
  private gearRpm = 0.56;
  private smoothThrottle = 0.72;
  private lastUpdateWallSec = 0;
  private shiftDipUntil = 0;
  private lastPitCueCarId = '';
  private lastPitPhase: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting' = 'none';
  private firedPitCues = new Set<string>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  private buildGraph(discipline: DisciplineId, tierIndex: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.teardownGraph();
    this.currentDiscipline = discipline;
    this.currentTierIndex = tierIndex;
    const prof = resolveProfile(discipline, tierIndex);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.012;
    comp.release.value = 0.18;

    const limiter = ctx.createWaveShaper();
    limiter.curve = createSoftLimiterCurve();
    limiter.oversample = '2x';

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    comp.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);

    const shaper = ctx.createWaveShaper();
    shaper.curve = createWarmOverdriveCurve(prof.drive);
    shaper.oversample = '2x';

    const dcBlock = ctx.createBiquadFilter();
    dcBlock.type = 'highpass';
    dcBlock.frequency.value = prof.dcBlockHz;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = prof.filterMinHz;
    filter.Q.value = prof.filterQ;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = prof.highShelfFreqHz;
    highShelf.gain.value = prof.highShelfGainDb;

    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = prof.bassBoostHz;
    bassShelf.gain.value = prof.bassBoostDb;

    const midGrowl = ctx.createBiquadFilter();
    midGrowl.type = 'peaking';
    midGrowl.frequency.value = prof.midGrowlHz;
    midGrowl.Q.value = 1.0;
    midGrowl.gain.value = prof.midGrowlDb;

    shaper.connect(dcBlock);
    dcBlock.connect(filter);
    filter.connect(highShelf);
    highShelf.connect(bassShelf);
    bassShelf.connect(midGrowl);
    midGrowl.connect(comp);

    // Oscilador principal con espectro armónico de motor real (sin diente de sierra estridente)
    const engineWave = createEnginePeriodicWave(ctx, prof.harmonics);
    const oscMain = ctx.createOscillator();
    oscMain.setPeriodicWave(engineWave);
    oscMain.frequency.value = prof.minHz;
    const gMain = ctx.createGain();
    gMain.gain.value = 0.56;
    oscMain.connect(gMain);
    gMain.connect(shaper);

    // Subarmónico suave en triángulo para dar cuerpo de escape y cabina
    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.value = prof.minHz * prof.subRatio;
    const gSub = ctx.createGain();
    gSub.gain.value = prof.subGain;
    oscSub.connect(gSub);
    gSub.connect(shaper);

    // Micro-modulación orgánica sutil para romper la periodicidad mecánica de un tono fijo
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 4.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.85;
    lfoOsc.connect(lfoGain);
    lfoGain.connect(oscMain.frequency);

    // Soplado/rugido orgánico del escape mezclado dentro del resonador
    const exhaustNoiseSource = ctx.createBufferSource();
    exhaustNoiseSource.buffer = createExhaustNoiseBuffer(ctx);
    exhaustNoiseSource.loop = true;
    const exhaustBp = ctx.createBiquadFilter();
    exhaustBp.type = 'bandpass';
    exhaustBp.frequency.value = prof.midGrowlHz * 0.9;
    exhaustBp.Q.value = 0.65;
    const exhaustNoiseGain = ctx.createGain();
    exhaustNoiseGain.gain.value = prof.exhaustNoiseGain;
    exhaustNoiseSource.connect(exhaustBp);
    exhaustBp.connect(exhaustNoiseGain);
    exhaustNoiseGain.connect(shaper);

    // Textura procedural de combustión / admisión específica por arquitectura de motor
    const combustionNoiseSource = ctx.createBufferSource();
    combustionNoiseSource.buffer = createCombustionNoiseBuffer(ctx, discipline, tierIndex);
    combustionNoiseSource.loop = true;
    const combustionFilter = ctx.createBiquadFilter();
    combustionFilter.type = 'bandpass';
    combustionFilter.frequency.value =
      discipline === 'gt' ? 280 : discipline === 'resistencia' ? 540 : 620 + tierIndex * 110;
    combustionFilter.Q.value = discipline === 'gt' ? 1.15 : 0.9;
    const combustionNoiseGain = ctx.createGain();
    combustionNoiseGain.gain.value =
      discipline === 'gt' ? 0.14 : discipline === 'resistencia' ? 0.11 : 0.085 + tierIndex * 0.015;
    combustionNoiseSource.connect(combustionFilter);
    combustionFilter.connect(combustionNoiseGain);
    combustionNoiseGain.connect(shaper);

    const popBuffer = createPopNoiseBuffer(ctx);

    // Silbido suave opcional (apagado en F3 / GT, sutil en F1/F2/Resistencia cuando aplica)
    const oscWhine = ctx.createOscillator();
    oscWhine.type = 'sine';
    oscWhine.frequency.value = prof.whineMinHz;
    const whineLp = ctx.createBiquadFilter();
    whineLp.type = 'lowpass';
    whineLp.frequency.value = 1450;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.0001;
    oscWhine.connect(whineLp);
    whineLp.connect(whineGain);
    whineGain.connect(comp);

    // Flujo aerodinámico / ruido de asfalto suave
    const aeroSource = ctx.createBufferSource();
    aeroSource.buffer = createAeroNoiseBuffer(ctx);
    aeroSource.loop = true;
    const aeroBp = ctx.createBiquadFilter();
    aeroBp.type = 'bandpass';
    aeroBp.frequency.value = prof.aeroFreqHz;
    aeroBp.Q.value = 0.65;
    const aeroGain = ctx.createGain();
    aeroGain.gain.value = prof.aeroLevel;
    aeroSource.connect(aeroBp);
    aeroBp.connect(aeroGain);
    aeroGain.connect(comp);

    // Canal de lluvia continua y salpicaduras sobre el asfalto
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = createRainNoiseBuffer(ctx);
    rainSource.loop = true;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 420;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 4600;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainSource.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(master);

    const rainDropGain = ctx.createGain();
    rainDropGain.gain.value = 0.0001;
    rainDropGain.connect(master);

    const now = ctx.currentTime;
    oscMain.start(now);
    oscSub.start(now);
    lfoOsc.start(now);
    exhaustNoiseSource.start(now);
    combustionNoiseSource.start(now);
    oscWhine.start(now);
    aeroSource.start(now);
    rainSource.start(now);

    this.masterGain = master;
    this.compNode = comp;
    this.filter = filter;
    this.oscMain = oscMain;
    this.oscSub = oscSub;
    this.lfoOsc = lfoOsc;
    this.lfoGain = lfoGain;
    this.exhaustNoiseSource = exhaustNoiseSource;
    this.exhaustNoiseGain = exhaustNoiseGain;
    this.combustionNoiseSource = combustionNoiseSource;
    this.combustionFilter = combustionFilter;
    this.combustionNoiseGain = combustionNoiseGain;
    this.popBuffer = popBuffer;
    this.oscWhine = oscWhine;
    this.whineGain = whineGain;
    this.aeroSource = aeroSource;
    this.aeroGain = aeroGain;
    this.rainSource = rainSource;
    this.rainGain = rainGain;
    this.rainDropGain = rainDropGain;
    this.nextRainDropAt = now;
    this.lastUpdateWallSec = now;
    this.currentGear = 3;
    this.gearRpm = 0.54;
    this.smoothThrottle = 0.72;
    this.active = true;
  }

  private triggerRainDroplet(ctx: AudioContext, dest: GainNode, when: number) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const baseHz = 680 + Math.random() * 1150;
    osc.frequency.setValueAtTime(baseHz, when);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.45, when + 0.036);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.34 + Math.random() * 0.24, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, when + 0.04);
    g.gain.linearRampToValueAtTime(0, when + 0.046);

    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.05);
  }

  private triggerShiftPop(ctx: AudioContext, isUpshift: boolean) {
    if (!this.popBuffer || !this.compNode) return;
    const src = ctx.createBufferSource();
    src.buffer = this.popBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value =
      this.currentDiscipline === 'gt'
        ? isUpshift
          ? 240
          : 185
        : this.currentDiscipline === 'resistencia'
          ? isUpshift
            ? 520
            : 340
          : isUpshift
            ? 740
            : 460;
    bp.Q.value = this.currentDiscipline === 'monoplazas' ? 1.8 : 1.1;
    const g = ctx.createGain();
    const peak = this.currentDiscipline === 'gt' ? 0.16 : 0.11;
    g.gain.setValueAtTime(peak, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.095);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.compNode);
    src.start(ctx.currentTime);
    src.stop(ctx.currentTime + 0.11);
  }

  private createPitNoiseBurst(ctx: AudioContext, durationSec: number): AudioBufferSourceNode {
    const len = Math.max(256, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  private playPitJackLift(volScale: number) {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || volScale <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45 * volScale, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playPitJackDrop(volScale: number) {
    const ctx = this.ctx;
    if (!ctx || volScale <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.58 * volScale, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private playPitWheelGun(volScale: number, pan: number, isFumble: boolean) {
    const ctx = this.ctx;
    if (!ctx || volScale <= 0) return;
    const now = ctx.currentTime;
    const dur = isFumble ? 0.34 : 0.19;

    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      panner.connect(ctx.destination);
    }
    const out: AudioNode = panner ?? ctx.destination;

    // Pneumatic impact gun whine
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseHz = isFumble ? 620 : 940 + Math.random() * 140;
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.linearRampToValueAtTime(baseHz * (isFumble ? 0.72 : 1.18), now + dur);

    // Impact ratchet AM modulation
    const mod = ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.value = isFumble ? 28 : 46;
    const modGain = ctx.createGain();
    modGain.gain.value = 0.45;
    mod.connect(modGain);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isFumble ? 1150 : 1950;
    bp.Q.value = 2.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((isFumble ? 0.16 : 0.13) * volScale, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    modGain.connect(g.gain);

    osc.connect(bp);
    bp.connect(g);
    g.connect(out);

    // Crisp compressed air hiss
    const hiss = this.createPitNoiseBurst(ctx, dur);
    const hbp = ctx.createBiquadFilter();
    hbp.type = 'highpass';
    hbp.frequency.value = 2600;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.001, now);
    hg.gain.linearRampToValueAtTime(0.075 * volScale, now + 0.012);
    hg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    hiss.connect(hbp);
    hbp.connect(hg);
    hg.connect(out);

    osc.start(now);
    mod.start(now);
    hiss.start(now);
    osc.stop(now + dur + 0.02);
    mod.stop(now + dur + 0.02);
    hiss.stop(now + dur + 0.02);
  }

  private playPitReleaseGreen(volScale: number) {
    const ctx = this.ctx;
    if (!ctx || volScale <= 0) return;
    const now = ctx.currentTime;
    [0, 0.095].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 1046 : 1396, now + offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.14 * volScale, now + offset + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.095);
    });
  }

  private syncPitStopCues(params: RaceEngineAudioParams, volScale: number) {
    const carId = params.watchedCarId ?? 'default';
    const phase = params.inPit ? params.pitPhase ?? 'entering' : 'none';
    if (carId !== this.lastPitCueCarId || (phase === 'none' && this.lastPitPhase !== 'none')) {
      this.lastPitCueCarId = carId;
      this.firedPitCues.clear();
      this.lastPitPhase = phase;
      return;
    }

    if (phase === 'stopped') {
      const dur = Math.max(0.8, params.pitStopDurationSec ?? 2.8);
      const t = Math.max(0, params.pitStopElapsedSec ?? 0);
      const fireOnce = (key: string, triggerAt: number, fn: () => void) => {
        if (t >= triggerAt && !this.firedPitCues.has(key)) {
          this.firedPitCues.add(key);
          fn();
        }
      };

      fireOnce('jack_up', 0.08, () => this.playPitJackLift(volScale));
      fireOnce('gun_FL_off', 0.16, () => this.playPitWheelGun(volScale, -0.65, false));
      fireOnce('gun_FR_off', 0.23, () => this.playPitWheelGun(volScale, 0.65, false));
      fireOnce('gun_RL_off', 0.3, () => this.playPitWheelGun(volScale, -0.72, false));
      fireOnce('gun_RR_off', 0.37, () => this.playPitWheelGun(volScale, 0.72, false));

      fireOnce('gun_FL_on', dur * 0.62, () => this.playPitWheelGun(volScale, -0.65, false));
      fireOnce('gun_FR_on', dur * 0.66, () => this.playPitWheelGun(volScale, 0.65, false));
      fireOnce('gun_RL_on', dur * 0.7, () => this.playPitWheelGun(volScale, -0.72, false));
      fireOnce('gun_RR_on', dur * 0.74, () => this.playPitWheelGun(volScale, 0.72, false));

      if (params.pitFumbleWheel) {
        const pan =
          params.pitFumbleWheel === 'FL' || params.pitFumbleWheel === 'RL' ? -0.7 : 0.7;
        fireOnce('gun_fumble', dur * 0.8, () => this.playPitWheelGun(volScale, pan, true));
      }

      fireOnce('jack_down', Math.max(0.5, dur - 0.24), () => this.playPitJackDrop(volScale));
      fireOnce('green_go', Math.max(0.6, dur - 0.08), () => this.playPitReleaseGreen(volScale));
    } else if (this.lastPitPhase === 'stopped' && phase === 'exiting') {
      if (!this.firedPitCues.has('green_go')) {
        this.firedPitCues.add('green_go');
        this.playPitReleaseGreen(volScale);
      }
    }

    this.lastPitPhase = phase;
  }

  private teardownGraph() {
    const nodes: (OscillatorNode | AudioBufferSourceNode | null)[] = [
      this.oscMain,
      this.oscSub,
      this.lfoOsc,
      this.exhaustNoiseSource,
      this.combustionNoiseSource,
      this.oscWhine,
      this.aeroSource,
      this.rainSource,
    ];
    nodes.forEach((n) => {
      if (!n) return;
      try {
        n.stop();
        n.disconnect();
      } catch {
        // ignore
      }
    });
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
    }
    this.oscMain = null;
    this.oscSub = null;
    this.lfoOsc = null;
    this.lfoGain = null;
    this.exhaustNoiseSource = null;
    this.exhaustNoiseGain = null;
    this.combustionNoiseSource = null;
    this.combustionFilter = null;
    this.combustionNoiseGain = null;
    this.popBuffer = null;
    this.compNode = null;
    this.oscWhine = null;
    this.whineGain = null;
    this.aeroSource = null;
    this.aeroGain = null;
    this.rainSource = null;
    this.rainGain = null;
    this.rainDropGain = null;
    this.filter = null;
    this.masterGain = null;
    this.active = false;
  }

  public update(params: RaceEngineAudioParams) {
    if (!params.isRacing || params.muted || params.volumePct <= 0) {
      if (this.active && this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const tierIdx = params.seriesTierIndex ?? 0;
    if (
      !this.active ||
      this.currentDiscipline !== params.discipline ||
      this.currentTierIndex !== tierIdx
    ) {
      this.buildGraph(params.discipline, tierIdx);
    }

    const ctx = this.ctx;
    if (
      !ctx ||
      !this.active ||
      !this.masterGain ||
      !this.oscMain ||
      !this.oscSub ||
      !this.oscWhine ||
      !this.filter
    ) {
      return;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const prof = resolveProfile(params.discipline, tierIdx);
    const now = ctx.currentTime;
    const dt = Math.max(0.01, Math.min(0.25, now - this.lastUpdateWallSec));
    this.lastUpdateWallSec = now;

    // Simulación realista de marchas (subida progresiva en recta, reducción suave en curva)
    const targetLoad = params.inPit ? 0.2 : Math.max(0.28, Math.min(1, params.throttleLoad));
    this.smoothThrottle += (targetLoad - this.smoothThrottle) * Math.min(1, dt * 6.5);

    if (params.inPit) {
      this.currentGear = 1;
      this.gearRpm = 0.26;
    } else {
      const simPace = params.speedMult >= 3 ? 1.45 : params.speedMult === 2 ? 1.2 : 1.0;
      const targetRpm = 0.25 + this.smoothThrottle * 0.76;
      const gearInertia = 1 / (0.65 + this.currentGear * 0.24);
      const climbRate = (targetRpm - this.gearRpm) * dt * 2.4 * gearInertia * simPace;
      this.gearRpm = Math.max(0.22, Math.min(1.02, this.gearRpm + climbRate));

      if (this.gearRpm >= 0.94 && this.currentGear < prof.maxGears && this.smoothThrottle > 0.64) {
        this.currentGear += 1;
        this.gearRpm = 0.63;
        this.shiftDipUntil = now + 0.055;
        this.triggerShiftPop(ctx, true);
      } else if (this.gearRpm <= 0.44 && this.currentGear > 2 && this.smoothThrottle < 0.62) {
        this.currentGear -= 1;
        this.gearRpm = 0.77;
        this.triggerShiftPop(ctx, false);
      }
    }

    const gearSpanOffset = ((this.currentGear - 1) / Math.max(1, prof.maxGears - 1)) * 0.18;
    const speedFactor =
      params.speedMult >= 4 ? 1.04 : params.speedMult === 3 ? 1.02 : params.speedMult === 2 ? 1.01 : 1.0;
    const rpmNorm = Math.max(
      0.16,
      Math.min(
        1.08,
        (this.gearRpm * 0.84 + gearSpanOffset) *
          (params.boostActive ? 1.05 : 1.0) *
          speedFactor
      )
    );

    const freq = prof.minHz + (prof.maxHz - prof.minHz) * rpmNorm;
    const filterFreq =
      prof.filterMinHz + (prof.filterMaxHz - prof.filterMinHz) * Math.min(1, rpmNorm * 0.92);
    const whineFreq =
      prof.whineMinHz + (prof.whineMaxHz - prof.whineMinHz) * (params.boostActive ? 1.06 : rpmNorm);

    // Limitador de pit lane realista (80 km/h) mientras rueda por el carril; ralentí suave en parada
    const isPitRolling = params.inPit && params.pitPhase !== 'stopped' && !params.pitDoubleStackWait;
    const isPitIdle = params.inPit && (params.pitPhase === 'stopped' || Boolean(params.pitDoubleStackWait));
    const pitLimiterChop = isPitRolling ? (Math.sin(now * 62) > 0.15 ? 0.86 : 1.02) : isPitIdle ? 0.72 : 1.0;

    this.oscMain.frequency.setTargetAtTime(freq * pitLimiterChop, now, isPitRolling ? 0.018 : 0.045);
    this.oscSub.frequency.setTargetAtTime(freq * prof.subRatio * pitLimiterChop, now, isPitRolling ? 0.018 : 0.045);
    this.oscWhine.frequency.setTargetAtTime(whineFreq, now, 0.06);
    this.filter.frequency.setTargetAtTime(filterFreq, now, 0.055);

    if (this.lfoGain) {
      this.lfoGain.gain.setTargetAtTime(Math.max(0.4, freq * 0.008), now, 0.08);
    }
    if (this.exhaustNoiseGain) {
      this.exhaustNoiseGain.gain.setTargetAtTime(
        prof.exhaustNoiseGain * (0.65 + this.smoothThrottle * 0.55),
        now,
        0.07
      );
    }
    if (this.combustionNoiseSource && this.combustionFilter && this.combustionNoiseGain) {
      // Shift procedural noise playback rate & bandpass slightly with RPM for authentic intake/combustion grit
      this.combustionNoiseSource.playbackRate.setTargetAtTime(0.75 + rpmNorm * 0.65, now, 0.06);
      const cBase =
        params.discipline === 'gt'
          ? 240 + rpmNorm * 420
          : params.discipline === 'resistencia'
            ? 420 + rpmNorm * 680
            : 480 + rpmNorm * 880;
      this.combustionFilter.frequency.setTargetAtTime(cBase, now, 0.06);
      const baseC =
        params.discipline === 'gt'
          ? 0.14
          : params.discipline === 'resistencia'
            ? 0.11
            : 0.085 + tierIdx * 0.014;
      this.combustionNoiseGain.gain.setTargetAtTime(
        baseC * (0.55 + this.smoothThrottle * 0.65) * (params.boostActive ? 1.18 : 1.0),
        now,
        0.07
      );
    }

    if (this.whineGain) {
      const targetWhine =
        prof.whineGain <= 0
          ? 0.0001
          : prof.whineBoostOnly && !params.boostActive
            ? 0.0001
            : prof.whineGain * (params.boostActive ? 1.25 : 0.75);
      this.whineGain.gain.setTargetAtTime(targetWhine, now, 0.08);
    }
    if (this.aeroGain) {
      const battleBoost = params.battling ? 1.2 : 1.0;
      const speedAero =
        params.speedMult >= 4 ? 1.25 : params.speedMult === 3 ? 1.18 : params.speedMult === 2 ? 1.1 : 1.0;
      this.aeroGain.gain.setTargetAtTime(
        prof.aeroLevel * this.smoothThrottle * battleBoost * speedAero,
        now,
        0.08
      );
    }

    // Sonido procedural de lluvia y gotas individuales cayendo sobre el suelo
    const isRaining = Boolean(params.isRaining);
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRaining ? 0.65 : 0.0001, now, 0.14);
    }
    if (this.rainDropGain) {
      this.rainDropGain.gain.setTargetAtTime(isRaining ? 0.82 : 0.0001, now, 0.1);
      if (isRaining && now >= this.nextRainDropAt) {
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.008);
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.036);
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.064);
        this.nextRainDropAt = now + 0.065 + Math.random() * 0.045;
      }
    }

    const volScale = Math.max(0, Math.min(1, params.volumePct / 100));
    const speedMasterBoost =
      params.speedMult >= 4 ? 1.08 : params.speedMult === 3 ? 1.05 : params.speedMult === 2 ? 1.03 : 1.0;
    const shiftCut = now < this.shiftDipUntil ? 0.72 : 1.0;
    const targetMaster =
      volScale *
      (params.inPit ? 0.16 : 0.3) *
      (params.battling ? 1.08 : 1.0) *
      speedMasterBoost *
      prof.masterGainMult *
      shiftCut;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.06);
    this.syncPitStopCues(params, volScale);
  }

  /**
   * Lightweight pit-cue trigger for modes without the full continuous engine synth (e.g., OnlineLiveRaceView).
   */
  public syncPitCuesOnly(params: {
    watchedCarId: string;
    muted: boolean;
    volumePct: number;
    inPit: boolean;
    pitPhase?: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
    pitStopElapsedSec?: number;
    pitStopDurationSec?: number;
    pitFumbleWheel?: 'FL' | 'FR' | 'RL' | 'RR' | null;
  }) {
    if (params.muted || params.volumePct <= 0) {
      this.firedPitCues.clear();
      this.lastPitPhase = params.inPit ? params.pitPhase ?? 'entering' : 'none';
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const volScale = Math.max(0, Math.min(1, params.volumePct / 100));
    this.syncPitStopCues(
      {
        discipline: this.currentDiscipline,
        isRacing: true,
        muted: false,
        volumePct: params.volumePct,
        speedMult: 1,
        throttleLoad: 0.2,
        boostActive: false,
        inPit: params.inPit,
        pitPhase: params.pitPhase,
        pitStopElapsedSec: params.pitStopElapsedSec,
        pitStopDurationSec: params.pitStopDurationSec,
        pitFumbleWheel: params.pitFumbleWheel,
        watchedCarId: params.watchedCarId,
        battling: false,
      },
      volScale
    );
  }

  public stop() {
    this.firedPitCues.clear();
    this.lastPitPhase = 'none';
    this.teardownGraph();
  }
}

export const raceAudioEngine = new RaceAudioEngine();
