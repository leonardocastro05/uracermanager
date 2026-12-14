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
  h3Wave: OscillatorType;
  bassBoostDb: number;
  bassBoostHz: number;
  midGrowlDb: number;
  midGrowlHz: number;
  aeroLevel: number;
  aeroFreqHz: number;
  dcBlockHz: number;
}

const PROFILES: Record<DisciplineId, DisciplineSoundProfile> = {
  // F1 / Monoplazas V6 Turbo-Híbrido: agudo controlado, limpio, sin sonar estridente
  monoplazas: {
    minHz: 118,
    maxHz: 268,
    h2Ratio: 2.0,
    h3Ratio: 0.5,
    h2Gain: 0.36,
    h3Gain: 0.38,
    whineMinHz: 700,
    whineMaxHz: 1520,
    whineGain: 0.022,
    filterMinHz: 580,
    filterMaxHz: 1620,
    filterQ: 1.25,
    drive: 2.15,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    h3Wave: 'triangle',
    bassBoostDb: 0,
    bassBoostHz: 110,
    midGrowlDb: 0,
    midGrowlHz: 240,
    aeroLevel: 0.058,
    aeroFreqHz: 720,
    dcBlockHz: 35,
  },
  // GT & Turismos: V8 / Turismo grave, ronco y con mucho rugido de escape en graves
  gt: {
    minHz: 42,
    maxHz: 94,
    h2Ratio: 0.5,
    h3Ratio: 1.5,
    h2Gain: 0.72,
    h3Gain: 0.48,
    whineMinHz: 180,
    whineMaxHz: 320,
    whineGain: 0,
    filterMinHz: 195,
    filterMaxHz: 660,
    filterQ: 2.1,
    drive: 3.65,
    mainWave: 'sawtooth',
    subWave: 'sawtooth',
    h3Wave: 'sawtooth',
    bassBoostDb: 7.5,
    bassBoostHz: 130,
    midGrowlDb: 4.5,
    midGrowlHz: 220,
    aeroLevel: 0.032,
    aeroFreqHz: 410,
    dcBlockHz: 22,
  },
  // Prototipos & Resistencia: Hypercar LMP medio-grave + zumbido eléctrico MGU-K distintivo
  resistencia: {
    minHz: 88,
    maxHz: 198,
    h2Ratio: 0.5,
    h3Ratio: 2.0,
    h2Gain: 0.5,
    h3Gain: 0.34,
    whineMinHz: 680,
    whineMaxHz: 1780,
    whineGain: 0.075,
    filterMinHz: 510,
    filterMaxHz: 1860,
    filterQ: 1.75,
    drive: 2.45,
    mainWave: 'sawtooth',
    subWave: 'triangle',
    h3Wave: 'triangle',
    bassBoostDb: 3.0,
    bassBoostHz: 120,
    midGrowlDb: 2.0,
    midGrowlHz: 230,
    aeroLevel: 0.052,
    aeroFreqHz: 600,
    dcBlockHz: 28,
  },
};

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
  battling: boolean;
  isRaining?: boolean;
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
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainDropGain: GainNode | null = null;
  private nextRainDropAt = 0;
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
    dcBlock.frequency.value = prof.dcBlockHz;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = prof.filterMinHz;
    filter.Q.value = prof.filterQ;

    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = prof.bassBoostHz;
    bassShelf.gain.value = prof.bassBoostDb;

    const midGrowl = ctx.createBiquadFilter();
    midGrowl.type = 'peaking';
    midGrowl.frequency.value = prof.midGrowlHz;
    midGrowl.Q.value = 1.1;
    midGrowl.gain.value = prof.midGrowlDb;

    shaper.connect(dcBlock);
    dcBlock.connect(filter);
    filter.connect(bassShelf);
    bassShelf.connect(midGrowl);
    midGrowl.connect(comp);

    const oscMain = ctx.createOscillator();
    oscMain.type = prof.mainWave;
    oscMain.frequency.value = prof.minHz;
    const gMain = ctx.createGain();
    gMain.gain.value = discipline === 'gt' ? 0.58 : 0.52;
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
    oscH3.type = prof.h3Wave;
    oscH3.frequency.value = prof.minHz * prof.h3Ratio;
    const gH3 = ctx.createGain();
    gH3.gain.value = prof.h3Gain;
    oscH3.connect(gH3);
    gH3.connect(shaper);

    // Silbido turbo (F1) o eléctrico MGU-K (Resistencia); apagado en GT/Turismos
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
    aeroBp.frequency.value = prof.aeroFreqHz;
    aeroBp.Q.value = 0.7;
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
    rainLp.frequency.value = 4800;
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
    oscH2.start(now);
    oscH3.start(now);
    oscWhine.start(now);
    aeroSource.start(now);
    rainSource.start(now);

    this.masterGain = master;
    this.filter = filter;
    this.oscMain = oscMain;
    this.oscH2 = oscH2;
    this.oscH3 = oscH3;
    this.oscWhine = oscWhine;
    this.whineGain = whineGain;
    this.aeroSource = aeroSource;
    this.aeroGain = aeroGain;
    this.rainSource = rainSource;
    this.rainGain = rainGain;
    this.rainDropGain = rainDropGain;
    this.nextRainDropAt = now;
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

  private teardownGraph() {
    const nodes: (OscillatorNode | AudioBufferSourceNode | null)[] = [
      this.oscMain,
      this.oscH2,
      this.oscH3,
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
    this.oscH2 = null;
    this.oscH3 = null;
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
    const isTurismoDiv1 = params.discipline === 'gt' && (params.seriesTierIndex ?? 0) === 0;

    // Simular escalonamiento de marchas realista cuando acelera por recta
    const rawLoad = params.inPit ? 0.24 : Math.max(0.32, Math.min(1, params.throttleLoad));
    const speedFactor =
      params.speedMult >= 4 ? 1.07 : params.speedMult === 3 ? 1.05 : params.speedMult === 2 ? 1.03 : 1.0;
    const gearSaw = params.inPit
      ? 0.28
      : params.discipline === 'gt'
        ? 0.68 + ((now * (params.speedMult >= 3 ? 0.98 : 0.62)) % 1) * 0.32
        : 0.72 + ((now * (params.speedMult >= 3 ? 1.2 : 0.75)) % 1) * 0.28;
    this.virtualGearRatio = this.virtualGearRatio * 0.72 + (rawLoad * 0.78 + gearSaw * 0.22) * 0.28;

    const rpmNorm = Math.max(
      0.18,
      Math.min(1.12, this.virtualGearRatio * (params.boostActive ? 1.08 : 1.0) * speedFactor)
    );

    const tierFreqScale = isTurismoDiv1 ? 0.91 : params.discipline === 'gt' ? 1 + (params.seriesTierIndex ?? 0) * 0.04 : 1;
    const freq = (prof.minHz + (prof.maxHz - prof.minHz) * rpmNorm) * tierFreqScale;
    const filterFreq =
      (prof.filterMinHz + (prof.filterMaxHz - prof.filterMinHz) * Math.min(1, rpmNorm * 0.95)) *
      (isTurismoDiv1 ? 0.88 : 1);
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
      const battleBoost = params.battling ? 1.3 : 1.0;
      const speedAero =
        params.speedMult >= 4 ? 1.35 : params.speedMult === 3 ? 1.24 : params.speedMult === 2 ? 1.15 : 1.0;
      this.aeroGain.gain.setTargetAtTime(prof.aeroLevel * rawLoad * battleBoost * speedAero, now, 0.08);
    }

    // Sonido procedural de lluvia y gotas individuales cayendo sobre el suelo
    const isRaining = Boolean(params.isRaining);
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRaining ? 0.68 : 0.0001, now, 0.14);
    }
    if (this.rainDropGain) {
      this.rainDropGain.gain.setTargetAtTime(isRaining ? 0.85 : 0.0001, now, 0.1);
      if (isRaining && now >= this.nextRainDropAt) {
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.008);
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.036);
        this.triggerRainDroplet(ctx, this.rainDropGain, now + 0.064);
        this.nextRainDropAt = now + 0.065 + Math.random() * 0.045;
      }
    }

    // Nivel maestro con mayor protagonismo para el motor, velocidad y gotas
    const volScale = Math.max(0, Math.min(1, params.volumePct / 100));
    const speedMasterBoost =
      params.speedMult >= 4 ? 1.16 : params.speedMult === 3 ? 1.11 : params.speedMult === 2 ? 1.08 : 1.0;
    const disciplineGain = params.discipline === 'gt' ? 1.18 : 1.0;
    const targetMaster =
      volScale *
      (params.inPit ? 0.18 : 0.34) *
      (params.battling ? 1.12 : 1.0) *
      speedMasterBoost *
      disciplineGain;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08);
  }

  public stop() {
    this.teardownGraph();
  }
}

export const raceAudioEngine = new RaceAudioEngine();
