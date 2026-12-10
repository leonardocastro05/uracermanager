// Sintetizador procedural en tiempo real de motores de competición por disciplina (Web Audio API)
// Monoplazas: V6 Turbo-Híbrido agudo + silbido MGU-H
// GT & Turismos: V8 / Flat-6 grave y musculoso con escape ronco
// Prototipos & Resistencia: Hypercar LMP grave/medio + zumbido eléctrico MGU-K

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
    curve[i] = Math.tanh(x * 1.25) * 0.85;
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
    lp = lp * 0.84 + w * 0.16;
    data[i] = Math.max(-0.9, Math.min(0.9, lp));
  }
  return buffer;
}

interface DisciplineSoundProfile {
  minHz: number;
  maxHz: number;
  h2Ratio: number;
  h3Ratio: number;
  h2Gain: number;
  h3Gain: number;
  whineMinHz: number;
  whineMaxHz: number;
  whineGain: number;
  filterMinHz: number;
  filterMaxHz: number;
  filterQ: number;
  drive: number;
  mainWave: OscillatorType;
  subWave: OscillatorType;
  aeroLevel: number;
}

const PROFILES: Record<DisciplineId, DisciplineSoundProfile> = {
  // F1 V6 Turbo-Híbrido: agudo, afilado, turbo MGU-H
  monoplazas: {
    minHz: 185,
    maxHz: 425,
    h2Ratio: 2.0,
    h3Ratio: 3.01,
    h2Gain: 0.48,
    h3Gain: 0.24,
    whineMinHz: 1450,
    whineMaxHz: 3150,
    whineGain: 0.045,
    filterMinHz: 1100,
    filterMaxHz: 3400,
    filterQ: 2.2,
    drive: 2.1,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    aeroLevel: 0.06,
  },
  // GT & Turismos: V8 / Flat-6 profundo, ronco, grueso
  gt: {
    minHz: 78,
    maxHz: 174,
    h2Ratio: 1.5,
    h3Ratio: 2.0,
    h2Gain: 0.56,
    h3Gain: 0.34,
    whineMinHz: 420,
    whineMaxHz: 760,
    whineGain: 0.012,
    filterMinHz: 440,
    filterMaxHz: 1650,
    filterQ: 1.4,
    drive: 2.8,
    mainWave: 'sawtooth',
    subWave: 'sawtooth',
    aeroLevel: 0.045,
  },
  // Prototipos & Resistencia: Hypercar potente + transmisión híbrida eléctrica MGU-K
  resistencia: {
    minHz: 108,
    maxHz: 238,
    h2Ratio: 2.0,
    h3Ratio: 0.5,
    h2Gain: 0.45,
    h3Gain: 0.38,
    whineMinHz: 680,
    whineMaxHz: 1750,
    whineGain: 0.078,
    filterMinHz: 620,
    filterMaxHz: 2350,
    filterQ: 1.8,
    drive: 2.35,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    aeroLevel: 0.055,
  },
};

export interface RaceEngineAudioParams {
  discipline: DisciplineId;
  isRacing: boolean;
  muted: boolean;
  volumePct: number;
  speedMult: 1 | 2 | 4;
  throttleLoad: number; // 0.35 .. 1.0
  boostActive: boolean;
  inPit: boolean;
  battling: boolean;
}

class RaceAudioEngine {
  private ctx: AudioContext | null = null;
  private active = false;
  private currentDiscipline: DisciplineId = 'monoplazas';

  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscMain: OscillatorNode | null = null;
  private oscH2: OscillatorNode | null = null;
  private oscH3: OscillatorNode | null = null;
  private oscWhine: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private aeroSource: AudioBufferSourceNode | null = null;
  private aeroGain: GainNode | null = null;
  private virtualGearRatio = 0.72;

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

  private buildGraph(discipline: DisciplineId) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.teardownGraph();
    this.currentDiscipline = discipline;
    const prof = PROFILES[discipline];

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 14;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.01;
    comp.release.value = 0.16;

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
    dcBlock.frequency.value = 55;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = prof.filterMinHz;
    filter.Q.value = prof.filterQ;

    shaper.connect(dcBlock);
    dcBlock.connect(filter);
    filter.connect(comp);

    const oscMain = ctx.createOscillator();
    oscMain.type = prof.mainWave;
    oscMain.frequency.value = prof.minHz;
    const gMain = ctx.createGain();
    gMain.gain.value = 0.52;
    oscMain.connect(gMain);
    gMain.connect(shaper);

    const oscH2 = ctx.createOscillator();
    oscH2.type = prof.subWave;
    oscH2.frequency.value = prof.minHz * prof.h2Ratio;
    const gH2 = ctx.createGain();
    gH2.gain.value = prof.h2Gain;
    oscH2.connect(gH2);
    gH2.connect(shaper);

    const oscH3 = ctx.createOscillator();
    oscH3.type = 'triangle';
    oscH3.frequency.value = prof.minHz * prof.h3Ratio;
    const gH3 = ctx.createGain();
    gH3.gain.value = prof.h3Gain;
    oscH3.connect(gH3);
    gH3.connect(shaper);

    // Silbido turbo (F1) o eléctrico MGU-K (Resistencia)
    const oscWhine = ctx.createOscillator();
    oscWhine.type = 'sine';
    oscWhine.frequency.value = prof.whineMinHz;
    const whineGain = ctx.createGain();
    whineGain.gain.value = prof.whineGain;
    oscWhine.connect(whineGain);
    whineGain.connect(comp);

    // Flujo aerodinámico / ruido de pista suavizado
    const aeroSource = ctx.createBufferSource();
    aeroSource.buffer = createAeroNoiseBuffer(ctx);
    aeroSource.loop = true;
    const aeroBp = ctx.createBiquadFilter();
    aeroBp.type = 'bandpass';
    aeroBp.frequency.value = 650;
    aeroBp.Q.value = 0.7;
    const aeroGain = ctx.createGain();
    aeroGain.gain.value = prof.aeroLevel;
    aeroSource.connect(aeroBp);
    aeroBp.connect(aeroGain);
    aeroGain.connect(comp);

    const now = ctx.currentTime;
    oscMain.start(now);
    oscH2.start(now);
    oscH3.start(now);
    oscWhine.start(now);
    aeroSource.start(now);

    this.masterGain = master;
    this.filter = filter;
    this.oscMain = oscMain;
    this.oscH2 = oscH2;
    this.oscH3 = oscH3;
    this.oscWhine = oscWhine;
    this.whineGain = whineGain;
    this.aeroSource = aeroSource;
    this.aeroGain = aeroGain;
    this.active = true;
  }

  private teardownGraph() {
    const nodes: (OscillatorNode | AudioBufferSourceNode | null)[] = [
      this.oscMain,
      this.oscH2,
      this.oscH3,
      this.oscWhine,
      this.aeroSource,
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
    this.oscH2 = null;
    this.oscH3 = null;
    this.oscWhine = null;
    this.whineGain = null;
    this.aeroSource = null;
    this.aeroGain = null;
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

    if (!this.active || this.currentDiscipline !== params.discipline) {
      this.buildGraph(params.discipline);
    }

    const ctx = this.ctx;
    if (!ctx || !this.active || !this.masterGain || !this.oscMain || !this.oscH2 || !this.oscH3 || !this.oscWhine || !this.filter) {
      return;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const prof = PROFILES[params.discipline];
    const now = ctx.currentTime;

    // Simular escalonamiento de marchas realista cuando acelera por recta
    const rawLoad = params.inPit ? 0.24 : Math.max(0.32, Math.min(1, params.throttleLoad));
    const speedFactor = params.speedMult === 4 ? 1.07 : params.speedMult === 2 ? 1.03 : 1.0;
    const gearSaw = params.inPit
      ? 0.28
      : 0.72 + ((now * (params.speedMult === 4 ? 1.45 : 0.75)) % 1) * 0.28;
    this.virtualGearRatio = this.virtualGearRatio * 0.72 + (rawLoad * 0.78 + gearSaw * 0.22) * 0.28;

    const rpmNorm = Math.max(
      0.18,
      Math.min(1.12, this.virtualGearRatio * (params.boostActive ? 1.08 : 1.0) * speedFactor)
    );

    const freq = prof.minHz + (prof.maxHz - prof.minHz) * rpmNorm;
    const filterFreq =
      prof.filterMinHz + (prof.filterMaxHz - prof.filterMinHz) * Math.min(1, rpmNorm * 0.95);
    const whineFreq =
      prof.whineMinHz + (prof.whineMaxHz - prof.whineMinHz) * (params.boostActive ? 1.08 : rpmNorm);

    // Limitador de pit lane: pequeña modulación rítmica
    const pitStutter = params.inPit && Math.floor(now * 9) % 2 === 0 ? 0.88 : 1.0;

    this.oscMain.frequency.setTargetAtTime(freq * pitStutter, now, 0.055);
    this.oscH2.frequency.setTargetAtTime(freq * prof.h2Ratio * pitStutter, now, 0.055);
    this.oscH3.frequency.setTargetAtTime(freq * prof.h3Ratio * pitStutter, now, 0.055);
    this.oscWhine.frequency.setTargetAtTime(whineFreq, now, 0.06);
    this.filter.frequency.setTargetAtTime(filterFreq, now, 0.06);

    if (this.whineGain) {
      const targetWhine = prof.whineGain * (params.boostActive ? 1.55 : 0.9);
      this.whineGain.gain.setTargetAtTime(targetWhine, now, 0.07);
    }
    if (this.aeroGain) {
      const battleBoost = params.battling ? 1.25 : 1.0;
      this.aeroGain.gain.setTargetAtTime(prof.aeroLevel * rawLoad * battleBoost, now, 0.08);
    }

    // Nivel maestro controlado por volumen SFX de ajustes (nunca estridente)
    const volScale = Math.max(0, Math.min(1, params.volumePct / 100));
    const targetMaster = volScale * (params.inPit ? 0.14 : 0.24) * (params.battling ? 1.12 : 1.0);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08);
  }

  public stop() {
    this.teardownGraph();
  }
}

export const raceAudioEngine = new RaceAudioEngine();
