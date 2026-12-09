// Motor de Audio y Música Rock Procedural (Web Audio API — cero archivos externos / cero 404)
// Inspirado en la estética Hard Rock / Nu-Metal de conducción urbana (148 BPM, afinación Drop-D)

export type RockEnergyMode = 'tension' | 'drop' | 'paddock';

interface AudioBuses {
  musicGain: GainNode;
  sfxGain: GainNode;
  guitarPreamp: GainNode;
  bassBus: GainNode;
  drumBus: GainNode;
  reverbSend: GainNode;
  noiseBuffer: AudioBuffer;
}

// Frecuencias Drop-D (D2 = 73.42 Hz)
const N = {
  A1: 55.0,
  Bb1: 58.27,
  C2: 65.41,
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
};

// Riff principal de 64 pasos (4 compases x 16 semicorcheas a 148 BPM)
const RIFF_NOTES: (number | null)[] = [
  // Compás 1: Galope Drop-D agresivo
  N.D2, null, N.D2, N.D2, N.F2, null, N.D2, null, N.G2, null, N.D2, N.D2, N.F2, null, N.G2, null,
  // Compás 2: Respuesta sincopada
  N.D2, null, N.D2, N.D2, N.A2, null, N.G2, null, N.F2, null, N.E2, null, N.D2, null, N.C2, null,
  // Compás 3: Subida pesada Bb -> C -> D
  N.Bb1, null, N.Bb1, N.Bb1, N.C2, null, N.C2, null, N.D2, null, N.F2, null, N.G2, null, N.A2, null,
  // Compás 4: Corte y turnaround cromático
  N.G2, null, N.F2, null, N.E2, null, N.C2, null, N.D2, N.D2, N.F2, null, N.A2, null, N.Cs3, null,
];

// Palm-mute (1 = acento largo abierto, 0 = mute percusivo)
const RIFF_SUSTAIN: number[] = [
  1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0,
  1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0,
  1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0,
  1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0,
];

// Melodía líder de octava para el Drop
const LEAD_NOTES: (number | null)[] = [
  N.D5, null, null, null, null, null, N.F4, null, N.G4, null, null, null, N.A4, null, null, null,
  N.D5, null, null, null, N.C5, null, N.Bb4, null, N.A4, null, N.G4, null, N.F4, null, N.E4, null,
  N.Bb4, null, null, null, N.C5, null, null, null, N.D5, null, null, null, N.C5, null, N.A4, null,
  N.G4, null, N.F4, null, N.E4, null, N.G4, null, N.A4, null, null, null, N.Cs5, null, null, null,
];

const KICK_STEPS = new Set([0, 2, 6, 8, 10, 14]);
const DROP_DOUBLE_KICK = new Set([0, 2, 3, 6, 8, 10, 11, 14]);
const SNARE_STEPS = new Set([4, 12]);

// Curva de saturación cálida tipo amplificador a válvulas (simétrica para cero offset DC / cero petardazos)
function createDistortionCurve(drive: number): Float32Array<ArrayBuffer> {
  const nSamples = 2048;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const norm = Math.tanh(drive);
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// Limitador suave de seguridad para evitar clipping digital en la salida
function createSoftLimiterCurve(): Float32Array<ArrayBuffer> {
  const nSamples = 2048;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = Math.tanh(x * 1.35) * 0.9;
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Ruido rosa suavizado (evita picos digitales abruptos del ruido blanco puro)
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    data[i] = Math.max(-0.95, Math.min(0.95, (b0 + b1 + b2 + white * 0.1848) * 0.22));
  }
  return buffer;
}

function createImpulseResponse(ctx: BaseAudioContext, duration = 0.65, decay = 3.6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * 0.72 + raw * 0.28; // cola de sala cálida sin siseo áspero
      data[i] = lp;
    }
  }
  return impulse;
}

function createBuses(ctx: BaseAudioContext, initialMusicVol: number, initialSfxVol: number): AudioBuses {
  // Cadena master con compresor transparente + limitador suave anticlicks
  const masterComp = ctx.createDynamicsCompressor();
  masterComp.threshold.value = -16;
  masterComp.knee.value = 14;
  masterComp.ratio.value = 3.5;
  masterComp.attack.value = 0.008;
  masterComp.release.value = 0.18;

  const masterLimiter = ctx.createWaveShaper();
  masterLimiter.curve = createSoftLimiterCurve();
  masterLimiter.oversample = '2x';

  const masterOut = ctx.createGain();
  masterOut.gain.value = 0.92;

  masterComp.connect(masterLimiter);
  masterLimiter.connect(masterOut);
  masterOut.connect(ctx.destination);

  const musicGain = ctx.createGain();
  musicGain.gain.value = initialMusicVol;
  musicGain.connect(masterComp);

  const sfxGain = ctx.createGain();
  sfxGain.gain.value = initialSfxVol;
  sfxGain.connect(masterComp);

  // Amplificador de guitarra virtual limpio y cálido (Pre-filtro -> Válvula 3.2x -> DC-Block -> Cabina 4x12)
  const guitarPreamp = ctx.createGain();
  guitarPreamp.gain.value = 0.92;

  const preWarm = ctx.createBiquadFilter();
  preWarm.type = 'lowpass';
  preWarm.frequency.value = 2100;
  preWarm.Q.value = 0.6;

  const shaper = ctx.createWaveShaper();
  shaper.curve = createDistortionCurve(3.2);
  shaper.oversample = '4x';

  // Filtro anti-DC y recorte de subgraves tras el saturador (elimina petardazos de baja frecuencia)
  const postDcBlock = ctx.createBiquadFilter();
  postDcBlock.type = 'highpass';
  postDcBlock.frequency.value = 110;
  postDcBlock.Q.value = 0.7;

  const midScoop = ctx.createBiquadFilter();
  midScoop.type = 'peaking';
  midScoop.frequency.value = 620;
  midScoop.Q.value = 1.0;
  midScoop.gain.value = -2.8;

  const cabLowpass = ctx.createBiquadFilter();
  cabLowpass.type = 'lowpass';
  cabLowpass.frequency.value = 2250;
  cabLowpass.Q.value = 0.7;

  const guitarComp = ctx.createDynamicsCompressor();
  guitarComp.threshold.value = -14;
  guitarComp.knee.value = 12;
  guitarComp.ratio.value = 3.0;
  guitarComp.attack.value = 0.01;
  guitarComp.release.value = 0.14;

  guitarPreamp.connect(preWarm);
  preWarm.connect(shaper);
  shaper.connect(postDcBlock);
  postDcBlock.connect(midScoop);
  midScoop.connect(cabLowpass);
  cabLowpass.connect(guitarComp);
  guitarComp.connect(musicGain);

  const bassBus = ctx.createGain();
  bassBus.gain.value = 0.88;
  bassBus.connect(musicGain);

  const drumBus = ctx.createGain();
  drumBus.gain.value = 0.85;
  drumBus.connect(musicGain);

  const reverb = ctx.createConvolver();
  reverb.buffer = createImpulseResponse(ctx, 0.65, 3.6);
  const reverbTone = ctx.createBiquadFilter();
  reverbTone.type = 'lowpass';
  reverbTone.frequency.value = 2800;

  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.18;
  reverbSend.connect(reverb);
  reverb.connect(reverbTone);
  reverbTone.connect(musicGain);

  const noiseBuffer = createNoiseBuffer(ctx, 1.5);

  return {
    musicGain,
    sfxGain,
    guitarPreamp,
    bassBus,
    drumBus,
    reverbSend,
    noiseBuffer,
  };
}

function triggerKick(ctx: BaseAudioContext, buses: AudioBuses, time: number, accent = 1.0) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(132, time);
  osc.frequency.exponentialRampToValueAtTime(45, time + 0.085);

  // Rampa de entrada de 5ms y caída hasta 0 absoluto para cero clics
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(0.56 * accent, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.185);
  gain.gain.linearRampToValueAtTime(0, time + 0.198);

  osc.connect(gain);
  gain.connect(buses.drumBus);
  osc.start(time);
  osc.stop(time + 0.21);

  // Golpe suave de maza (sin estallido agudo)
  const click = ctx.createBufferSource();
  click.buffer = buses.noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1900;
  bp.Q.value = 1.2;
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.0001, time);
  cg.gain.linearRampToValueAtTime(0.11 * accent, time + 0.003);
  cg.gain.exponentialRampToValueAtTime(0.0008, time + 0.02);
  cg.gain.linearRampToValueAtTime(0, time + 0.026);

  click.connect(bp);
  bp.connect(cg);
  cg.connect(buses.drumBus);
  click.start(time);
  click.stop(time + 0.032);
}

function triggerSnare(ctx: BaseAudioContext, buses: AudioBuses, time: number, accent = 1.0) {
  // Cuerpo de caja con ataque suavizado
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(195, time);
  body.frequency.exponentialRampToValueAtTime(115, time + 0.085);

  bodyGain.gain.setValueAtTime(0.0001, time);
  bodyGain.gain.linearRampToValueAtTime(0.32 * accent, time + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.135);
  bodyGain.gain.linearRampToValueAtTime(0, time + 0.148);

  body.connect(bodyGain);
  bodyGain.connect(buses.drumBus);
  body.start(time);
  body.stop(time + 0.16);

  // Bordona controlada (bandpass cálido en lugar de ruido blanco sin techo)
  const noise = ctx.createBufferSource();
  noise.buffer = buses.noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2400;
  bp.Q.value = 0.7;

  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, time);
  ng.gain.linearRampToValueAtTime(0.28 * accent, time + 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0008, time + 0.17);
  ng.gain.linearRampToValueAtTime(0, time + 0.185);

  noise.connect(bp);
  bp.connect(ng);
  ng.connect(buses.drumBus);
  ng.connect(buses.reverbSend);
  noise.start(time);
  noise.stop(time + 0.2);
}

function triggerHat(ctx: BaseAudioContext, buses: AudioBuses, time: number, open = false, vol = 0.09) {
  const noise = ctx.createBufferSource();
  noise.buffer = buses.noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = open ? 6200 : 7400;
  bp.Q.value = 1.1;

  const g = ctx.createGain();
  const dur = open ? 0.19 : 0.048;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(vol, time + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
  g.gain.linearRampToValueAtTime(0, time + dur + 0.008);

  noise.connect(bp);
  bp.connect(g);
  g.connect(buses.drumBus);
  noise.start(time);
  noise.stop(time + dur + 0.015);
}

function triggerCrash(ctx: BaseAudioContext, buses: AudioBuses, time: number, vol = 0.15) {
  const noise = ctx.createBufferSource();
  noise.buffer = buses.noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 5200;
  hp.Q.value = 0.55;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(vol, time + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, time + 0.95);
  g.gain.linearRampToValueAtTime(0, time + 0.98);

  noise.connect(hp);
  hp.connect(g);
  g.connect(buses.drumBus);
  g.connect(buses.reverbSend);
  noise.start(time);
  noise.stop(time + 1.0);
}

function triggerPowerChord(
  ctx: BaseAudioContext,
  buses: AudioBuses,
  freq: number,
  time: number,
  sustain: boolean,
  mode: RockEnergyMode
) {
  const dur = sustain ? 0.22 : 0.095;
  const level = mode === 'tension' ? 0.145 : mode === 'paddock' ? 0.14 : 0.175;

  // Fundamental + doble pista cálida + quinta justa (sin onda cuadrada estridente)
  const voices: { ratio: number; type: OscillatorType; weight: number }[] = [
    { ratio: 1, type: 'sawtooth', weight: 0.9 },
    { ratio: 1.0035, type: 'sawtooth', weight: 0.75 },
    { ratio: 1.498, type: 'triangle', weight: 0.55 },
  ];

  voices.forEach(({ ratio, type, weight }) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * ratio, time);

    const g = ctx.createGain();
    const voiceAmp = weight * level;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(voiceAmp, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    g.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    osc.connect(g);
    g.connect(buses.guitarPreamp);
    osc.start(time);
    osc.stop(time + dur + 0.025);
  });

  // Bajo eléctrico limpio y redondo acoplado a la raíz
  const bass = ctx.createOscillator();
  bass.type = 'triangle';
  bass.frequency.setValueAtTime(freq, time);
  const bassSub = ctx.createOscillator();
  bassSub.type = 'sine';
  bassSub.frequency.setValueAtTime(freq, time);

  const bassFilter = ctx.createBiquadFilter();
  bassFilter.type = 'lowpass';
  bassFilter.frequency.value = mode === 'tension' ? 280 : 480;

  const bassDur = sustain ? 0.23 : 0.11;
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0.0001, time);
  bg.gain.linearRampToValueAtTime(0.24, time + 0.01);
  bg.gain.exponentialRampToValueAtTime(0.0008, time + bassDur);
  bg.gain.linearRampToValueAtTime(0, time + bassDur + 0.015);

  bass.connect(bassFilter);
  bassSub.connect(bassFilter);
  bassFilter.connect(bg);
  bg.connect(buses.bassBus);

  bass.start(time);
  bassSub.start(time);
  bass.stop(time + bassDur + 0.025);
  bassSub.stop(time + bassDur + 0.025);
}

function triggerLeadNote(ctx: BaseAudioContext, buses: AudioBuses, freq: number, time: number) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * 1.005, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2600;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(0.075, time + 0.018);
  g.gain.exponentialRampToValueAtTime(0.0008, time + 0.3);
  g.gain.linearRampToValueAtTime(0, time + 0.32);

  osc1.connect(lp);
  osc2.connect(lp);
  lp.connect(g);
  g.connect(buses.guitarPreamp);
  g.connect(buses.reverbSend);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + 0.335);
  osc2.stop(time + 0.335);
}

function scheduleRockStep(
  ctx: BaseAudioContext,
  buses: AudioBuses,
  step: number,
  time: number,
  mode: RockEnergyMode
) {
  const s64 = step % 64;
  const s16 = step % 16;

  // 1. Batería limpia sin transitorios ásperos
  if (mode === 'tension') {
    if (s16 === 0 || s16 === 6 || s16 === 8) triggerKick(ctx, buses, time, 0.92);
    if (s16 === 4 || s16 === 12 || (s64 >= 48 && s16 % 4 === 2)) {
      triggerSnare(ctx, buses, time, s16 === 4 || s16 === 12 ? 0.82 : 0.45);
    }
    if (s64 === 0) triggerCrash(ctx, buses, time, 0.14);
    if (s16 % 2 === 0) {
      triggerHat(ctx, buses, time, false, s16 % 4 === 0 ? 0.085 : 0.05);
    }
  } else {
    const kickSet = mode === 'drop' ? DROP_DOUBLE_KICK : KICK_STEPS;
    if (kickSet.has(s16)) {
      triggerKick(ctx, buses, time, mode === 'drop' ? 0.98 : 0.86);
    }
    if (SNARE_STEPS.has(s16)) {
      triggerSnare(ctx, buses, time, mode === 'drop' ? 0.95 : 0.82);
    }
    if (s64 === 0 || (mode === 'drop' && s64 === 32)) {
      triggerCrash(ctx, buses, time, mode === 'drop' ? 0.16 : 0.11);
    }
    if (s16 % 2 === 0) {
      triggerHat(ctx, buses, time, mode === 'drop' && s16 === 14, mode === 'drop' ? 0.095 : 0.068);
    }
  }

  // 2. Guitarra rítmica y Bajo
  const riffNote = RIFF_NOTES[s64];
  if (riffNote) {
    if (mode === 'tension') {
      triggerPowerChord(ctx, buses, riffNote, time, s16 === 0 || s16 === 8, mode);
    } else {
      triggerPowerChord(ctx, buses, riffNote, time, RIFF_SUSTAIN[s64] === 1, mode);
    }
  }

  // 3. Guitarra líder en Drop
  if (mode === 'drop') {
    const lead = LEAD_NOTES[s64];
    if (lead) {
      triggerLeadNote(ctx, buses, lead, time);
    }
  }
}

class MotorsportAudioManager {
  private ctx: AudioContext | null = null;
  private buses: AudioBuses | null = null;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private energyMode: RockEnergyMode = 'paddock';
  private musicVol = 0.55;
  private sfxVol = 0.75;
  private isPlayingRock = false;
  private ambientOscs: OscillatorNode[] = [];
  private ambientGain: GainNode | null = null;

  private ensureContext(): { ctx: AudioContext; buses: AudioBuses } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buses = createBuses(this.ctx, this.musicVol, this.sfxVol);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx && this.buses ? { ctx: this.ctx, buses: this.buses } : null;
  }

  public async unlock(): Promise<boolean> {
    const audio = this.ensureContext();
    if (!audio) return false;
    if (audio.ctx.state === 'suspended') {
      try {
        await audio.ctx.resume();
      } catch {
        return false;
      }
    }
    if (this.isPlayingRock) {
      this.nextStepTime = Math.max(this.nextStepTime, audio.ctx.currentTime + 0.03);
    }
    return audio.ctx.state === 'running';
  }

  public setVolumes(musicPct: number, sfxPct: number) {
    this.musicVol = Math.max(0, Math.min(1, musicPct / 100)) * 0.8;
    this.sfxVol = Math.max(0, Math.min(1, sfxPct / 100)) * 0.7;
    if (this.ctx && this.buses) {
      this.buses.musicGain.gain.setTargetAtTime(this.musicVol, this.ctx.currentTime, 0.08);
      this.buses.sfxGain.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.05);
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.musicVol * 0.14, this.ctx.currentTime, 0.12);
    }
  }

  public setEnergyMode(mode: RockEnergyMode) {
    if (this.energyMode !== mode) {
      this.energyMode = mode;
      // Al entrar al Drop, alinear al principio de compás para impacto inmediato
      if (mode === 'drop') {
        this.currentStep = 0;
      }
    }
  }

  public startRock() {
    this.stopAmbient();
    const audio = this.ensureContext();
    if (!audio) return;
    if (this.isPlayingRock) {
      this.nextStepTime = Math.max(this.nextStepTime, audio.ctx.currentTime + 0.03);
      return;
    }
    this.isPlayingRock = true;
    this.nextStepTime = audio.ctx.currentTime + 0.04;

    const stepSec = 60 / 148 / 4; // 148 BPM semicorchea (~0.101s)
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.buses || !this.isPlayingRock) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      // Si el hilo principal se pausó, reenganchar con holgura sin solapar notas
      if (this.nextStepTime < this.ctx.currentTime - 0.08) {
        this.nextStepTime = this.ctx.currentTime + 0.03;
      }
      while (this.nextStepTime < this.ctx.currentTime + 0.18) {
        scheduleRockStep(this.ctx, this.buses, this.currentStep, this.nextStepTime, this.energyMode);
        this.nextStepTime += stepSec;
        this.currentStep = (this.currentStep + 1) % 64;
      }
    }, 25);
  }

  public stopRock() {
    this.isPlayingRock = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  public startAmbient() {
    this.stopRock();
    const audio = this.ensureContext();
    if (!audio || this.ambientOscs.length > 0) return;

    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const g = audio.ctx.createGain();
    g.gain.value = this.musicVol * 0.1;
    filter.connect(g);
    g.connect(audio.buses.musicGain);
    this.ambientGain = g;

    this.ambientOscs = [92.5, 138.59].map((f, idx) => {
      const osc = audio.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
      return osc;
    });
  }

  public stopAmbient() {
    this.ambientOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.ambientOscs = [];
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientGain = null;
    }
  }

  public stopAllMusic() {
    this.stopRock();
    this.stopAmbient();
  }

  // ---- EFECTOS CINEMATOGRÁFICOS DE INTRO Y MOTOR ----

  public playShutterFlash(enabled: boolean) {
    if (!enabled) return;
    const audio = this.ensureContext();
    if (!audio || audio.ctx.state !== 'running') return;
    const { ctx, buses } = audio;
    const t = ctx.currentTime;

    // 1. Sub-impacto de cámara (NFSMW cut thud)
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.19);
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.62, t + 0.005);
    sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.21);
    sg.gain.linearRampToValueAtTime(0, t + 0.225);
    sub.connect(sg);
    sg.connect(buses.sfxGain);
    sub.start(t);
    sub.stop(t + 0.24);

    // 2. Obturador metálico de cámara
    const snap = ctx.createBufferSource();
    snap.buffer = buses.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(880, t + 0.045);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.32, t + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.052);
    ng.gain.linearRampToValueAtTime(0, t + 0.06);
    snap.connect(bp);
    bp.connect(ng);
    ng.connect(buses.sfxGain);
    snap.start(t);
    snap.stop(t + 0.068);
  }

  public playStartLightBeep(enabled: boolean, isLightsOut = false) {
    if (!enabled) return;
    const audio = this.ensureContext();
    if (!audio || audio.ctx.state !== 'running') return;
    const { ctx, buses } = audio;
    const t = ctx.currentTime;

    const freqs = isLightsOut ? [880, 1318.5] : [523.25];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = isLightsOut ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = isLightsOut ? 2800 : 1800;

      const g = ctx.createGain();
      const dur = isLightsOut ? 0.32 : 0.11;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(isLightsOut ? 0.22 : 0.15, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.01);

      osc.connect(filter);
      filter.connect(g);
      g.connect(buses.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  public playEngineLaunch(enabled: boolean) {
    if (!enabled) return;
    const audio = this.ensureContext();
    if (!audio || audio.ctx.state !== 'running') return;
    const { ctx, buses } = audio;
    const t = ctx.currentTime;

    // Motor V10 con 2 marchas ascendentes
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    osc1.frequency.setValueAtTime(92, t);
    osc1.frequency.exponentialRampToValueAtTime(240, t + 0.95);
    osc1.frequency.setValueAtTime(165, t + 0.98); // cambio a 2ª
    osc1.frequency.exponentialRampToValueAtTime(310, t + 2.1);
    osc1.frequency.setValueAtTime(215, t + 2.13); // cambio a 3ª
    osc1.frequency.exponentialRampToValueAtTime(340, t + 3.2);

    osc2.frequency.setValueAtTime(184, t);
    osc2.frequency.exponentialRampToValueAtTime(480, t + 0.95);
    osc2.frequency.setValueAtTime(330, t + 0.98);
    osc2.frequency.exponentialRampToValueAtTime(620, t + 2.1);
    osc2.frequency.setValueAtTime(430, t + 2.13);
    osc2.frequency.exponentialRampToValueAtTime(680, t + 3.2);

    const shaper = ctx.createWaveShaper();
    shaper.curve = createDistortionCurve(2.4);

    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.linearRampToValueAtTime(2100, t + 2.8);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.14);
    g.gain.setValueAtTime(0.22, t + 2.2);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 3.35);
    g.gain.linearRampToValueAtTime(0, t + 3.38);

    osc1.connect(shaper);
    osc2.connect(shaper);
    shaper.connect(bp);
    bp.connect(g);
    g.connect(buses.sfxGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 3.4);
    osc2.stop(t + 3.4);
  }

  public playFlybyWhoosh(enabled: boolean) {
    if (!enabled) return;
    const audio = this.ensureContext();
    if (!audio || audio.ctx.state !== 'running') return;
    const { ctx, buses } = audio;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = buses.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(2100, t + 0.25);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.65);

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.85, t);
    pan.pan.linearRampToValueAtTime(0.85, t + 0.65);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.26);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.69);
    g.gain.linearRampToValueAtTime(0, t + 0.71);

    noise.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(buses.sfxGain);

    noise.start(t);
    noise.stop(t + 0.73);
  }

  public playBulletTimeDrop(enabled: boolean) {
    if (!enabled) return;
    const audio = this.ensureContext();
    if (!audio || audio.ctx.state !== 'running') return;
    const { ctx, buses } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.85);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.85);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.38, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.88);
    g.gain.linearRampToValueAtTime(0, t + 0.91);

    osc.connect(lp);
    lp.connect(g);
    g.connect(buses.sfxGain);
    osc.start(t);
    osc.stop(t + 0.94);
  }
}

export const audioEngine = new MotorsportAudioManager();

// Renderizador offline de la pista Rock (para descargar .WAV y editar/usar en VS Code)
export async function renderRockTrackToWavBlob(bars = 8): Promise<Blob> {
  const sampleRate = 44100;
  const stepSec = 60 / 148 / 4;
  const totalSteps = bars * 16;
  const durationSec = totalSteps * stepSec + 1.2;
  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * durationSec), sampleRate);
  const buses = createBuses(offline, 0.8, 0.0);

  for (let step = 0; step < totalSteps; step++) {
    const mode: RockEnergyMode = step < 16 ? 'tension' : 'drop';
    scheduleRockStep(offline, buses, step, 0.05 + step * stepSec, mode);
  }

  const rendered = await offline.startRendering();
  return audioBufferToWavBlob(rendered);
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const length = buffer.length * numChannels * 2 + 44;
  const out = new ArrayBuffer(length);
  const view = new DataView(out);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + buffer.length * numChannels * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, buffer.length * numChannels * 2, true);

  const channels = Array.from({ length: numChannels }, (_, i) => buffer.getChannelData(i));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}
