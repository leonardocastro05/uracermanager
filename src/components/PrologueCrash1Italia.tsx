import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CIRCUITS_CALENDAR } from '../data/gameData';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import {
  createAsphaltPBRSet,
  createKerbPBRSet,
  createTerrainPBRSet,
} from '../three/proceduralTextures';
import { resolveTrackBiome } from '../three/trackBiomes';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import {
  createCinematicComposer,
  createRaymarchedSkyDome,
  generateBiomeHDRIEnv,
} from '../three/volumetricSkyAndEffects';
import { CarLivery } from '../types';

export interface Crash1PhaseEvent {
  elapsed: number;
  impacted: boolean;
  cuttingOut: boolean;
  audioActive: boolean;
}

const HERO_LIVERY: CarLivery = {
  primaryColor: '#d90400',
  secondaryColor: '#14141c',
  accentColor: '#ffdd50',
  number: '27',
  finish: 'brillo',
};

const RIVAL_LIVERY: CarLivery = {
  primaryColor: '#f8fafc',
  secondaryColor: '#b91c1c',
  accentColor: '#facc15',
  number: '1',
  finish: 'brillo',
};

// Zero-GC scratch objects shared across frames
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _worldPos = new THREE.Vector3();
const _wheelWorldPos = new THREE.Vector3();
const _wheelWorldQuat = new THREE.Quaternion();
const _toCar = new THREE.Vector3();
const _camRight = new THREE.Vector3();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

function attachUv1ForAO(geo: THREE.BufferGeometry): void {
  const uv = geo.getAttribute('uv');
  if (uv && !geo.getAttribute('uv1')) geo.setAttribute('uv1', uv.clone());
}

function createHollowTyreGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.24, -0.175),
    new THREE.Vector2(0.32, -0.185),
    new THREE.Vector2(0.41, -0.172),
    new THREE.Vector2(0.455, -0.13),
    new THREE.Vector2(0.47, 0.0),
    new THREE.Vector2(0.455, 0.13),
    new THREE.Vector2(0.41, 0.172),
    new THREE.Vector2(0.32, 0.185),
    new THREE.Vector2(0.24, 0.175),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.24, -0.175),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

function createArmcoWBeamGeometry(length: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfT = 0.022;
  const wave: [number, number][] = [
    [0.0, -0.2],
    [0.075, -0.11],
    [0.01, -0.01],
    [0.075, 0.09],
    [0.0, 0.2],
  ];
  shape.moveTo(wave[0][0], wave[0][1]);
  for (let i = 1; i < wave.length; i++) shape.lineTo(wave[i][0], wave[i][1]);
  for (let i = wave.length - 1; i >= 0; i--) shape.lineTo(wave[i][0] - halfT, wave[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createRubberTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8cdd4';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#757b85';
  [36, 52, 74, 90].forEach((y) => ctx.fillRect(0, y, 256, 4));
  ctx.strokeStyle = 'rgba(28,32,38,0.45)';
  ctx.lineWidth = 2;
  for (let x = -16; x < 272; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x + 12, 104);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGalvanizedSteelTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 64);
  for (let y = 0; y < 64; y++) {
    const shade = 140 + Math.sin(y * 0.5) * 14 + Math.cos(y * 1.8) * 7;
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createSoftBillowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const lobes: [number, number, number, number][] = [
    [64, 64, 54, 0.72],
    [46, 56, 36, 0.45],
    [82, 58, 34, 0.44],
    [62, 44, 30, 0.36],
    [70, 80, 32, 0.38],
  ];
  for (const [lx, ly, lr, la] of lobes) {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
    g.addColorStop(0.0, `rgba(255,255,255,${la})`);
    g.addColorStop(0.45, `rgba(255,255,255,${la * 0.52})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkStreakTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 8, 64, 8);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,224,140,0.9)');
  g.addColorStop(0.9, 'rgba(255,255,255,1)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 8, 30, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarbonShardGeo(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.2, 0.0, -0.09,
    0.24, 0.03, -0.05,
    0.05, -0.02, 0.17,
    -0.2, 0.0, -0.09,
    0.05, -0.02, 0.17,
    -0.09, 0.04, 0.09,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

function createWallScorchTex(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, 'rgba(10,10,12,0)');
  g.addColorStop(0.16, 'rgba(12,12,14,0.88)');
  g.addColorStop(0.7, 'rgba(8,8,10,0.94)');
  g.addColorStop(1.0, 'rgba(10,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 12, 512, 40);
  for (let i = 0; i < 16; i++) {
    const sy = 15 + i * 2.2;
    ctx.strokeStyle = i % 4 === 0 ? accentHex : i % 2 === 0 ? 'rgba(220,226,235,0.48)' : 'rgba(18,18,22,0.8)';
    ctx.globalAlpha = i % 4 === 0 ? 0.55 : 0.65;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(30 + (i % 6) * 14, sy);
    ctx.lineTo(460 - (i % 5) * 18, sy + Math.sin(i * 1.3) * 2.4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CrashParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  rvx: number;
  rvy: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  drag: number;
  kind: 'spark' | 'smoke' | 'flame' | 'debris' | 'gravel';
}

interface ScatteredTyre {
  idx: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  rvx: number;
  rvy: number;
  rvz: number;
}

/** Stereo-panned procedural 1986 V6 turbo + lockup + gravel + metallic Armco impact audio. */
class Italia1986Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private heroOsc1: OscillatorNode | null = null;
  private heroOsc2: OscillatorNode | null = null;
  private heroWhine: OscillatorNode | null = null;
  private heroGain: GainNode | null = null;
  private heroPan: StereoPannerNode | null = null;
  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private skidPan: StereoPannerNode | null = null;
  private disposed = false;

  constructor(private enabled: boolean) {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.48;
      this.master.connect(this.ctx.destination);

      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Subtle dry Italian trackside wind bed
      const amb = this.ctx.createBufferSource();
      amb.buffer = this.noiseBuf;
      amb.loop = true;
      const ambF = this.ctx.createBiquadFilter();
      ambF.type = 'lowpass';
      ambF.frequency.value = 280;
      const ambG = this.ctx.createGain();
      ambG.gain.value = 0.055;
      amb.connect(ambF).connect(ambG).connect(this.master);
      amb.start();

      // Continuous hero 1986 V6 turbo engine (modulated by real speed + Doppler + stereo pan!)
      const hasPan = typeof this.ctx.createStereoPanner === 'function';
      this.heroPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.heroGain = this.ctx.createGain();
      this.heroGain.gain.value = 0.0001;

      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'bandpass';
      engFilter.frequency.value = 980;
      engFilter.Q.value = 1.4;

      this.heroOsc1 = this.ctx.createOscillator();
      this.heroOsc1.type = 'sawtooth';
      this.heroOsc1.frequency.value = 280;

      this.heroOsc2 = this.ctx.createOscillator();
      this.heroOsc2.type = 'triangle';
      this.heroOsc2.frequency.value = 560;

      this.heroWhine = this.ctx.createOscillator();
      this.heroWhine.type = 'sine';
      this.heroWhine.frequency.value = 1650;
      const whineG = this.ctx.createGain();
      whineG.gain.value = 0.09;

      this.heroOsc1.connect(engFilter);
      this.heroOsc2.connect(engFilter);
      this.heroWhine.connect(whineG).connect(this.heroGain);
      engFilter.connect(this.heroGain);
      if (this.heroPan) this.heroGain.connect(this.heroPan).connect(this.master);
      else this.heroGain.connect(this.master);

      this.heroOsc1.start();
      this.heroOsc2.start();
      this.heroWhine.start();

      // Continuous tyre lockup / gravel spray bed modulated in real time
      this.skidPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1850;
      this.skidFilter.Q.value = 5.5;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0.0001;
      const skidSrc = this.ctx.createBufferSource();
      skidSrc.buffer = this.noiseBuf;
      skidSrc.loop = true;
      skidSrc.connect(this.skidFilter).connect(this.skidGain);
      if (this.skidPan) this.skidGain.connect(this.skidPan).connect(this.master);
      else this.skidGain.connect(this.master);
      skidSrc.start();
    } catch {
      this.ctx = null;
    }
  }

  public isActive(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public fireRivalPass(): void {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;
      const dur = 1.05;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.48);
      osc.frequency.exponentialRampToValueAtTime(155, now + dur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + dur);
      bp.Q.value = 1.9;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.28, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const pan = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.setValueAtTime(-0.92, now);
        pan.pan.linearRampToValueAtTime(0.95, now + dur);
        osc.connect(bp).connect(g).connect(pan).connect(this.master);
      } else {
        osc.connect(bp).connect(g).connect(this.master);
      }
      osc.start(now);
      osc.stop(now + dur + 0.05);
    } catch {
      // safe ignore
    }
  }

  public updateHeroTelemetry(params: {
    speed: number;
    pan: number;
    distance: number;
    dopplerRatio: number;
    skidLevel: number;
    onGravel: boolean;
    engineAlive: boolean;
  }): void {
    if (!this.ctx || this.disposed || !this.heroGain || !this.heroOsc1 || !this.heroOsc2 || !this.heroWhine) {
      return;
    }
    const now = this.ctx.currentTime;
    const speedNorm = Math.min(1.15, Math.max(0.08, params.speed / 84));
    const doppler = THREE.MathUtils.clamp(params.dopplerRatio, 0.58, 1.48);
    const freq = (115 + speedNorm * 245) * doppler;

    this.heroOsc1.frequency.setTargetAtTime(freq, now, 0.03);
    this.heroOsc2.frequency.setTargetAtTime(freq * 2.02, now, 0.03);
    this.heroWhine.frequency.setTargetAtTime(920 + speedNorm * 1450 * doppler, now, 0.04);

    const distAtt = THREE.MathUtils.clamp(22 / Math.max(8, params.distance), 0.0, 1.0);
    const targetVol = params.engineAlive ? 0.36 * distAtt * (0.35 + speedNorm * 0.65) : 0.0001;
    this.heroGain.gain.setTargetAtTime(targetVol, now, 0.04);
    if (this.heroPan) this.heroPan.pan.setTargetAtTime(THREE.MathUtils.clamp(params.pan, -0.95, 0.95), now, 0.03);

    if (this.skidGain && this.skidFilter) {
      const targetFreq = params.onGravel ? 520 : 1880;
      const targetQ = params.onGravel ? 0.9 : 5.8;
      this.skidFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
      this.skidFilter.Q.setTargetAtTime(targetQ, now, 0.05);
      this.skidGain.gain.setTargetAtTime(params.skidLevel * distAtt * 0.28, now, 0.04);
      if (this.skidPan) this.skidPan.pan.setTargetAtTime(THREE.MathUtils.clamp(params.pan, -0.95, 0.95), now, 0.03);
    }
  }

  public fireImpact(panVal: number): void {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;
      const out: AudioNode =
        typeof this.ctx.createStereoPanner === 'function'
          ? (() => {
              const p = this.ctx!.createStereoPanner();
              p.pan.value = THREE.MathUtils.clamp(panVal, -0.9, 0.9);
              p.connect(this.master!);
              return p;
            })()
          : this.master;

      // Sub-bass body shock
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(112, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.48);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(1.0, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      sub.connect(sg).connect(out);
      sub.start(now);
      sub.stop(now + 0.75);

      // Carbon crunch + tyre burst
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3600, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + 1.25);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.92, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      crunch.connect(lp).connect(cg).connect(out);
      crunch.start(now);
      crunch.stop(now + 1.5);

      // Short Armco steel ring
      const ring = this.ctx.createOscillator();
      ring.type = 'square';
      ring.frequency.setValueAtTime(510, now);
      ring.frequency.exponentialRampToValueAtTime(320, now + 0.28);
      const rbp = this.ctx.createBiquadFilter();
      rbp.type = 'bandpass';
      rbp.frequency.value = 840;
      rbp.Q.value = 6;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.24, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      ring.connect(rbp).connect(rg).connect(out);
      ring.start(now);
      ring.stop(now + 0.4);

      // Persistent low fuel/engine fire hiss
      const fire = this.ctx.createBufferSource();
      fire.buffer = this.noiseBuf;
      fire.loop = true;
      const fbp = this.ctx.createBiquadFilter();
      fbp.type = 'bandpass';
      fbp.frequency.value = 460;
      fbp.Q.value = 0.75;
      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.001, now);
      fg.gain.linearRampToValueAtTime(0.32, now + 0.22);
      fg.gain.exponentialRampToValueAtTime(0.04, now + 4.2);
      fire.connect(fbp).connect(fg).connect(out);
      fire.start(now);
      fire.stop(now + 4.4);
    } catch {
      // safe ignore
    }
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.heroOsc1?.stop();
      this.heroOsc2?.stop();
      this.heroWhine?.stop();
      if (this.ctx) {
        void this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } catch {
      // safe ignore
    }
  }
}

export function PrologueCrash1Italia({
  audioEnabled = true,
  onPhaseChange,
  onComplete,
}: {
  audioEnabled?: boolean;
  onPhaseChange?: (evt: Crash1PhaseEvent) => void;
  onComplete?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSw = detectSoftwareGl();
    const isMobile =
      isSw ||
      window.innerWidth < 768 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

    const circuit = CIRCUITS_CALENDAR.find((c) => c.id === 'italia') ?? CIRCUITS_CALENDAR[0];
    const biome = resolveTrackBiome(circuit, 'default');
    const rand = seededRand(1986);

    const width = Math.max(container.clientWidth || window.innerWidth, 320);
    const height = Math.max(container.clientHeight || window.innerHeight, 240);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSw && !isMobile,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
      });
    } catch {
      onCompleteRef.current?.();
      return;
    }

    renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.99;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = isMobile ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();

    const fogHex = 0x7a4f34;
    scene.background = new THREE.Color(fogHex);
    scene.fog = new THREE.FogExp2(fogHex, 0.0065);

    const envTarget = generateBiomeHDRIEnv(renderer, biome, {
      flashbackMode: true,
      weather: 'soleado',
    });
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;

    const skyDome = createRaymarchedSkyDome(biome, 900);
    skyDome.update({
      time: 10,
      nightFactor: 0.25,
      weather: 'soleado',
      flashbackMode: true,
    });
    scene.add(skyDome.mesh);

    // Track-worker vantage behind the catch fence peeking diagonally toward the exit kerb
    const baseCamPos = new THREE.Vector3(-2.4, 1.62, 9.15);
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 1000);
    camera.position.copy(baseCamPos);

    // Golden late-afternoon Monza lighting
    const hemi = new THREE.HemisphereLight(0xffcf9d, 0x3a2c21, 0.72);
    scene.add(hemi);

    const sunDir = new THREE.Vector3(...biome.sunDir).normalize();
    const keyLight = new THREE.DirectionalLight(0xffb46e, 2.05);
    keyLight.position.copy(sunDir).multiplyScalar(68);
    if (!isSw) {
      keyLight.castShadow = true;
      const smSize = isMobile ? 512 : 1024;
      keyLight.shadow.mapSize.set(smSize, smSize);
      keyLight.shadow.radius = 4.2;
      keyLight.shadow.camera.left = -38;
      keyLight.shadow.camera.right = 42;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.camera.near = 8;
      keyLight.shadow.camera.far = 140;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff9b54, 0.48);
    rimLight.position.set(28, 14, -22);
    scene.add(rimLight);

    // Track, kerbs, gravel trap, rolling horizon terrain
    const asphaltPBR = createAsphaltPBRSet(biome, 'default', maxAniso);
    const kerbPBR = createKerbPBRSet(biome, maxAniso);
    const terrainPBR = createTerrainPBRSet(biome, 'default', maxAniso);
    [asphaltPBR.map, asphaltPBR.normalMap, asphaltPBR.roughnessMap, asphaltPBR.aoMap].forEach((t) => {
      t.repeat.set(1, 16);
      t.needsUpdate = true;
    });
    [kerbPBR.map, kerbPBR.normalMap, kerbPBR.roughnessMap, kerbPBR.aoMap].forEach((t) => {
      t.repeat.set(1, 34);
      t.needsUpdate = true;
    });
    [terrainPBR.map, terrainPBR.normalMap, terrainPBR.roughnessMap, terrainPBR.aoMap].forEach((t) => {
      t.repeat.set(20, 20);
      t.needsUpdate = true;
    });

    const terrainGeo = new THREE.PlaneGeometry(520, 520, isMobile ? 28 : 48, isMobile ? 28 : 48);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.max(0, Math.abs(z) - 22);
      if (dist > 0) {
        posAttr.setY(i, Math.min(26, dist * 0.08 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.4));
      }
    }
    terrainGeo.computeVertexNormals();
    attachUv1ForAO(terrainGeo);

    const terrain = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        map: terrainPBR.map,
        normalMap: terrainPBR.normalMap,
        roughnessMap: terrainPBR.roughnessMap,
        aoMap: terrainPBR.aoMap,
        aoMapIntensity: 0.7,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    terrain.position.y = -0.06;
    terrain.receiveShadow = true;
    scene.add(terrain);

    const trackLen = 320;
    const trackWidth = 13.5;
    const roadGeo = new THREE.PlaneGeometry(trackWidth, trackLen, 8, 60);
    roadGeo.rotateX(-Math.PI / 2);
    roadGeo.rotateY(Math.PI / 2);
    attachUv1ForAO(roadGeo);
    const road = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({
        map: asphaltPBR.map,
        normalMap: asphaltPBR.normalMap,
        roughnessMap: asphaltPBR.roughnessMap,
        aoMap: asphaltPBR.aoMap,
        aoMapIntensity: 0.85,
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    road.receiveShadow = true;
    scene.add(road);

    const gravelGeo = new THREE.PlaneGeometry(trackLen, 7.6, 8, 4);
    gravelGeo.rotateX(-Math.PI / 2);
    attachUv1ForAO(gravelGeo);
    const gravel = new THREE.Mesh(
      gravelGeo,
      new THREE.MeshStandardMaterial({
        color: biome.gravelColor,
        normalMap: terrainPBR.normalMap,
        roughness: 0.98,
        metalness: 0.01,
      })
    );
    gravel.position.set(0, -0.014, -10.55);
    gravel.receiveShadow = true;
    scene.add(gravel);

    const kerbGeo = new THREE.BoxGeometry(1.15, 0.14, trackLen);
    kerbGeo.rotateY(Math.PI / 2);
    attachUv1ForAO(kerbGeo);
    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbPBR.map,
      normalMap: kerbPBR.normalMap,
      roughnessMap: kerbPBR.roughnessMap,
      aoMap: kerbPBR.aoMap,
      roughness: 0.78,
    });
    [-trackWidth / 2 - 0.45, trackWidth / 2 + 0.45].forEach((kz) => {
      const k = new THREE.Mesh(kerbGeo, kerbMat);
      k.position.set(0, 0.02, kz);
      k.receiveShadow = true;
      scene.add(k);
    });

    // Concrete wall + corrugated Armco steel barrier + I-beam posts
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x676f79, roughness: 0.9 });
    const concreteWall = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 1.32, 0.65), wallMat);
    concreteWall.position.set(0, 0.66, -14.2);
    concreteWall.castShadow = !isSw;
    concreteWall.receiveShadow = true;
    scene.add(concreteWall);

    const armco = new THREE.Mesh(
      createArmcoWBeamGeometry(trackLen),
      new THREE.MeshStandardMaterial({
        map: createGalvanizedSteelTex(maxAniso),
        roughness: 0.42,
        metalness: 0.78,
      })
    );
    armco.position.set(0, 0.72, -13.84);
    armco.castShadow = !isSw;
    armco.receiveShadow = true;
    scene.add(armco);

    const armcoPostInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 1.15, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.56, metalness: 0.68 }),
      64
    );
    for (let i = 0; i < 64; i++) {
      _dummy.position.set(-96 + i * 3.0, 0.58, -13.9);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      armcoPostInst.setMatrixAt(i, _dummy.matrix);
    }
    armcoPostInst.instanceMatrix.needsUpdate = true;
    scene.add(armcoPostInst);

    const scorchMat = new THREE.MeshBasicMaterial({
      map: createWallScorchTex(HERO_LIVERY.primaryColor),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const wallScorch = new THREE.Mesh(new THREE.PlaneGeometry(13, 0.65), scorchMat);
    wallScorch.position.set(0, 0.72, -13.72);
    scene.add(wallScorch);

    // GPU-instanced hollow rubber tyre wall spanning full visible track sightline (-36 .. +36)
    const tyreOuterGeo = createHollowTyreGeometry();
    const TYRE_COLS = 72;
    const tyreInst = new THREE.InstancedMesh(
      tyreOuterGeo,
      new THREE.MeshStandardMaterial({
        map: createRubberTex(maxAniso),
        roughness: 0.92,
        metalness: 0.04,
      }),
      TYRE_COLS * 3
    );
    tyreInst.castShadow = !isSw;
    tyreInst.receiveShadow = true;
    tyreInst.frustumCulled = false;

    const tyreBasePos: { x: number; y: number; z: number }[] = [];
    const scatteredTyres: ScatteredTyre[] = [];
    let ti = 0;
    for (let ix = 0; ix < TYRE_COLS; ix++) {
      const tx = -36 + ix * 1.02;
      const bandTint = ix % 2 === 0 ? 0x5c2020 : 0x8b8e93;
      for (let iy = 0; iy < 3; iy++) {
        const ty = 0.19 + iy * 0.37;
        const tz = -13.06 + (iy === 1 ? 0.04 : 0) + (rand() - 0.5) * 0.03;
        tyreBasePos.push({ x: tx, y: ty, z: tz });
        _dummy.position.set(tx, ty, tz);
        _dummy.rotation.set((rand() - 0.5) * 0.04, rand() * Math.PI * 2, (rand() - 0.5) * 0.04);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        tyreInst.setMatrixAt(ti, _dummy.matrix);
        _color.setHex(iy === 1 ? 0x1a1c21 : ix % 3 === 0 ? 0x24262c : bandTint);
        tyreInst.setColorAt(ti, _color);
        ti++;
      }
    }
    tyreInst.instanceMatrix.needsUpdate = true;
    if (tyreInst.instanceColor) tyreInst.instanceColor.needsUpdate = true;
    scene.add(tyreInst);

    // Foreground catch fence right in front of the track worker
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.78 });
    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.6, 8);
    const fencePosts = new THREE.InstancedMesh(postGeo, fenceMat, 42);
    for (let i = 0; i < 42; i++) {
      _dummy.position.set(-64 + i * 3.1, 1.8, 7.6);
      _dummy.rotation.set(-0.08, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      fencePosts.setMatrixAt(i, _dummy.matrix);
    }
    fencePosts.instanceMatrix.needsUpdate = true;
    scene.add(fencePosts);

    const cableGeo = new THREE.CylinderGeometry(0.012, 0.012, 160, 6);
    cableGeo.rotateZ(Math.PI / 2);
    [0.95, 1.55, 2.2, 2.85].forEach((cy) => {
      const cable = new THREE.Mesh(cableGeo, fenceMat);
      cable.position.set(0, cy, 7.52 - cy * 0.05);
      scene.add(cable);
    });

    // Subtle chain-link mesh silhouette
    const mc = document.createElement('canvas');
    mc.width = 64;
    mc.height = 64;
    const mctx = mc.getContext('2d')!;
    mctx.strokeStyle = 'rgba(28,36,48,0.52)';
    mctx.lineWidth = 2.4;
    mctx.beginPath();
    mctx.moveTo(0, 32);
    mctx.lineTo(32, 0);
    mctx.lineTo(64, 32);
    mctx.lineTo(32, 64);
    mctx.closePath();
    mctx.stroke();
    const fenceTex = new THREE.CanvasTexture(mc);
    fenceTex.wrapS = THREE.RepeatWrapping;
    fenceTex.wrapT = THREE.RepeatWrapping;
    fenceTex.repeat.set(60, 6);
    const fenceScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 3.1),
      new THREE.MeshBasicMaterial({
        map: fenceTex,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    fenceScreen.position.set(0, 1.9, 7.52);
    scene.add(fenceScreen);

    // Braking distance markers (150 / 100 / 50)
    const addBoard = (label: string, bx: number) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 128, 96);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 120, 88);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 64, 52);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.0, 0.12),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
      );
      board.position.set(bx, 1.75, -14.2);
      scene.add(board);
    };
    addBoard('150', -38);
    addBoard('100', -16);
    addBoard('50', 14);

    // Classic Monza pine/oak tree line
    const treeCount = isMobile ? 62 : 108;
    const trunkGeo = new THREE.CylinderGeometry(0.19, 0.34, 3.6, 7);
    trunkGeo.translate(0, 1.8, 0);
    const canopyGeo = new THREE.IcosahedronGeometry(2.6, isMobile ? 1 : 2);
    canopyGeo.translate(0, 5.2, 0);
    const trunksInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 }),
      treeCount
    );
    const canopiesInst = new THREE.InstancedMesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
      treeCount
    );
    for (let i = 0; i < treeCount; i++) {
      const tx = -90 + rand() * 180;
      const tz = i < treeCount * 0.85 ? -18.5 - rand() * 54 : 14 + rand() * 38;
      const sc = 0.8 + rand() * 0.72;
      _dummy.position.set(tx, 0, tz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(sc, sc * (0.95 + rand() * 0.3), sc);
      _dummy.updateMatrix();
      trunksInst.setMatrixAt(i, _dummy.matrix);
      canopiesInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(biome.foliageHueBase + (rand() - 0.5) * 0.05, 0.4, 0.25 + rand() * 0.08);
      canopiesInst.setColorAt(i, _color);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    canopiesInst.instanceMatrix.needsUpdate = true;
    if (canopiesInst.instanceColor) canopiesInst.instanceColor.needsUpdate = true;
    scene.add(trunksInst, canopiesInst);

    // Build OUR OWN car models via buildVehicleByDiscipline
    const rivalHandle = buildVehicleByDiscipline('monoplazas', RIVAL_LIVERY, 0);
    const rivalWrap = new THREE.Group();
    rivalWrap.add(rivalHandle.group);
    rivalWrap.rotation.y = Math.PI / 2;
    scene.add(rivalWrap);

    const heroHandle = buildVehicleByDiscipline('monoplazas', HERO_LIVERY, 0);
    const heroWrap = new THREE.Group();
    heroWrap.add(heroHandle.group);
    scene.add(heroWrap);

    // Dynamic fire/impact point light + amber marshal strobe
    const fireLight = new THREE.PointLight(0xff621a, 0, 34, 1.45);
    fireLight.position.set(6, 1.8, -12);
    scene.add(fireLight);

    // GPU-instanced particle systems (sparks, soft smoke, additive flame, jagged carbon shards)
    const MAX_P = isMobile ? 115 : 240;
    const sparkInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.82, 0.09),
      new THREE.MeshBasicMaterial({
        map: createSparkStreakTex(),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      MAX_P
    );
    const billowTex = createSoftBillowTex();
    const smokeInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: billowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
      MAX_P
    );
    const flameInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: billowTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      MAX_P
    );
    const debrisInst = new THREE.InstancedMesh(
      createCarbonShardGeo(),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.55,
        side: THREE.DoubleSide,
      }),
      MAX_P
    );
    sparkInst.frustumCulled = false;
    smokeInst.frustumCulled = false;
    flameInst.frustumCulled = false;
    debrisInst.frustumCulled = false;
    scene.add(sparkInst, smokeInst, flameInst, debrisInst);

    const particles: CrashParticle[] = Array.from({ length: MAX_P }, () => ({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      rvx: 0,
      rvy: 0,
      life: 0,
      maxLife: 1,
      scale: 1,
      gravity: 9.8,
      drag: 0.98,
      kind: 'smoke' as const,
    }));
    let pCursor = 0;

    const spawnP = (
      kind: CrashParticle['kind'],
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      scale: number,
      maxLife: number,
      gravity = 9.8,
      drag = 0.985
    ) => {
      const p = particles[pCursor % MAX_P];
      pCursor++;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.rx = rand() * Math.PI * 2;
      p.ry = rand() * Math.PI * 2;
      p.rz = rand() * Math.PI * 2;
      p.rvx = (rand() - 0.5) * 14;
      p.rvy = (rand() - 0.5) * 14;
      p.life = 0.001;
      p.maxLife = maxLife;
      p.scale = scale;
      p.gravity = gravity;
      p.drag = drag;
    };

    // Only use full post-processing composer on non-mobile, non-software-GL for rock-solid FPS
    const useComposer = !isMobile && !isSw;
    const cinematic = useComposer
      ? createCinematicComposer(renderer, scene, camera, width, height, false, {
          tint: [1.08, 0.96, 0.84],
          shadows: [1.02, 0.88, 0.74],
          saturation: 0.94,
          contrast: 1.13,
          exposure: 0.99,
          vignette: 0.34,
          grain: 0.068,
          bloomStrength: 0.24,
          bloomThreshold: 1.05,
        })
      : null;

    const audio = new Italia1986Audio(audioEnabled);

    // Real rigid-body physics state for the hero #27 car (fixed 120 Hz integration!)
    const FIXED_DT = 1 / 120;
    let physAcc = 0;

    let hx = -68;
    let hz = -0.5;
    let hy = 0;
    let hvx = 70; // 252+ km/h high-speed corner-exit slide right across the camera!
    let hvz = 0;
    let hvy = 0;
    let hYaw = Math.PI / 2; // nose faces +X
    let hOmega = 0; // rad/s yaw rate
    let hPitch = 0;
    let hRoll = 0;
    let hPitchVel = 0;
    let hRollVel = 0;
    let wheelAngle = 0;
    let damagedPitchRest = 0;
    let damagedRollRest = 0;
    let impactTriggered = false;
    let impactTime = -1;
    let impactX = 0;
    let impactNoseX = 0;
    let impactNoseZ = -12.62;
    let snapTriggered = false;
    let rivalSoundFired = false;
    let engineAlive = true;

    // Detached front-right wheel physics object (the leading corner that hits the wall first)
    let detachedWheel: {
      obj: THREE.Object3D;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      ry: number;
      rz: number;
      rvx: number;
      rvz: number;
    } | null = null;

    // Track-worker handheld camera spring-damper operator state (authentic lag + overshoot + zoom hunt!)
    const camLookCur = new THREE.Vector3(-34, 1.0, -0.5);
    const camLookVel = new THREE.Vector3();
    let camFovCur = 48;
    let camFovVel = 0;
    let flinchEnergy = 0;
    let lastEmit = -1;
    let completeFired = false;

    const T_RIVAL_PASS_SND = 0.25;
    const T_HERO_START = 1.2;
    const T_SNAP_LOSS = 1.72;
    const T_CUT_BLACK = 6.35;
    const T_END = 6.9;

    const stepPhysics = (dt: number, t: number) => {
      if (t < T_HERO_START) return;

      const speed = Math.hypot(hvx, hvz);
      const onGravel = hz < -6.85;
      const groundY = onGravel ? -0.014 : 0;

      if (!snapTriggered && t >= T_SNAP_LOSS) {
        snapTriggered = true;
        hvz = -27.5; // violent snap-oversteer whips #27 hard across the gravel into the barrier
        hOmega = 3.2; // rotates nose from +X toward -Z tyre stack (nose-first impact!)
        hRollVel = -2.8;
      }

      if (!impactTriggered) {
        // Decoupled longitudinal vs lateral drag so gravel does NOT kill lateral wall momentum!
        if (snapTriggered) {
          hvx = Math.max(12, hvx - (onGravel ? 18 : 9) * dt);
          hvz -= Math.sign(hvz) * (onGravel ? 4.0 : 1.5) * dt;
          hOmega *= 1 - 0.35 * dt;
        }

        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        // Seat wheels flush on real surface height (zero floating gap!)
        const gravelRumble = onGravel ? Math.sin(t * 62) * 0.008 - 0.008 : 0;
        const targetY = groundY + gravelRumble;
        hvy += ((targetY - hy) * 160 - hvy * 18) * dt;
        hy = Math.min(groundY + 0.012, Math.max(groundY - 0.025, hy + hvy * dt));

        // Weight-transfer pitch (nose dive) & roll (body lean away from barrier)
        const targetPitch = snapTriggered ? -0.055 : 0;
        const targetRoll = THREE.MathUtils.clamp(-hOmega * 0.048, -0.16, 0.16);
        hPitchVel += ((targetPitch - hPitch) * 65 - hPitchVel * 11) * dt;
        hRollVel += ((targetRoll - hRoll) * 55 - hRollVel * 10) * dt;
        hPitch += hPitchVel * dt;
        hRoll += hRollVel * dt;

        // Wheel spin (locks up sharply on rear failure)
        if (!snapTriggered) wheelAngle += (speed / 0.35) * dt;
        else wheelAngle += (speed / 0.35) * 0.14 * dt;

        // Real nose-tip world Z against front face of hollow rubber tyre wall (-12.59)
        const noseZ = hz + 2.25 * Math.cos(hYaw);
        const tailZ = hz - 2.25 * Math.cos(hYaw);
        const minZ = Math.min(noseZ, tailZ, hz - 0.9);
        if (minZ <= -12.62) {
          // Keep nose buried slightly (~0.12m) inside deformable tyre barrier, never inside concrete wall
          if (minZ < -12.74) hz += -12.74 - minZ;

          impactTriggered = true;
          impactTime = t;
          impactX = hx;
          impactNoseX = hx + 2.25 * Math.sin(hYaw);
          impactNoseZ = Math.min(-12.58, hz + 2.25 * Math.cos(hYaw));
          engineAlive = false;
          flinchEnergy = 1.0;

          // Position wall scorch precisely at nose impact contact point
          wallScorch.position.x = impactNoseX + 2.2;

          // Heavy inelastic tyre-barrier crush: absorbs energy, rebounds straight back onto gravel with ZERO upward float!
          hvz = -hvz * 0.18;
          hvx *= 0.42;
          hOmega = 4.2;
          hvy = 0; // NO upward trampoline pop!
          hy = groundY - 0.032; // slams straight down into crushed suspension
          hPitchVel = 3.2;
          hRollVel = -3.8;
          damagedPitchRest = 0.07; // crushed nose droop scraping gravel
          damagedRollRest = -0.14; // collapsed front-right corner (missing wheel side!)

          // Detach front-right wheel (index 1: corner that leads into the tyre barrier)
          const wheelRef = heroHandle.wheelMeshes[1] ?? heroHandle.wheelMeshes[0];
          if (wheelRef) {
            wheelRef.getWorldPosition(_wheelWorldPos);
            wheelRef.getWorldQuaternion(_wheelWorldQuat);
            wheelRef.visible = false;
            const cloneWheel = wheelRef.clone();
            cloneWheel.visible = true;
            cloneWheel.position.copy(_wheelWorldPos);
            cloneWheel.quaternion.copy(_wheelWorldQuat);
            scene.add(cloneWheel);
            detachedWheel = {
              obj: cloneWheel,
              x: _wheelWorldPos.x,
              y: Math.max(0.35, _wheelWorldPos.y),
              z: Math.max(-12.2, _wheelWorldPos.z),
              vx: Math.max(7, hvx * 0.55) + 4 + rand() * 5,
              vy: 5.2 + rand() * 2.8,
              vz: 5.4 + rand() * 4.8,
              rx: cloneWheel.rotation.x,
              ry: cloneWheel.rotation.y,
              rz: cloneWheel.rotation.z,
              rvx: 12 + rand() * 8,
              rvz: 6 + rand() * 6,
            };
          }

          // Scatter nearby rubber barrier tyres ballistically from exact nose contact point
          for (let i = 0; i < tyreBasePos.length; i++) {
            const bp = tyreBasePos[i];
            if (Math.abs(bp.x - impactNoseX) < 4.4 && rand() < 0.82) {
              scatteredTyres.push({
                idx: i,
                x: bp.x,
                y: bp.y,
                z: bp.z,
                vx: hvx * 0.25 + (rand() - 0.15) * 14,
                vy: 3.4 + rand() * 8.4,
                vz: 3.8 + rand() * 10.0,
                rx: 0,
                ry: rand() * Math.PI,
                rz: 0,
                rvx: (rand() - 0.5) * 13,
                rvy: (rand() - 0.5) * 11,
                rvz: (rand() - 0.5) * 13,
              });
            }
          }

          // Impact burst right at (impactNoseX, impactNoseZ): carbon shards, titanium sparks, fireball & black smoke
          for (let k = 0; k < (isMobile ? 22 : 46); k++) {
            spawnP(
              'debris',
              impactNoseX + (rand() - 0.5) * 1.8,
              0.48 + rand() * 0.55,
              impactNoseZ + 0.2,
              hvx * 0.45 + (rand() - 0.15) * 16,
              2.8 + rand() * 8.2,
              3.2 + rand() * 9.8,
              0.7 + rand() * 1.25,
              1.6 + rand() * 1.3,
              18,
              0.98
            );
          }
          for (let k = 0; k < (isMobile ? 46 : 104); k++) {
            const ang = (rand() - 0.5) * Math.PI * 1.15;
            const spd = 9 + rand() * 24;
            spawnP(
              'spark',
              impactNoseX + (rand() - 0.5) * 1.4,
              0.55 + rand() * 0.55,
              impactNoseZ + 0.15,
              Math.cos(ang) * spd * 0.8 + 4,
              3.2 + rand() * 10,
              Math.abs(Math.sin(ang)) * spd * 0.55 + 2.5,
              1.0 + rand() * 1.0,
              0.38 + rand() * 0.5,
              16,
              0.96
            );
          }
          for (let k = 0; k < (isMobile ? 24 : 44); k++) {
            spawnP(
              k % 2 === 0 ? 'flame' : 'smoke',
              impactNoseX + (rand() - 0.5) * 2.2,
              0.55 + rand() * 0.75,
              impactNoseZ + 0.25,
              (rand() - 0.2) * 7,
              2.4 + rand() * 6.0,
              (rand() - 0.1) * 5.0,
              2.0 + rand() * 1.9,
              k % 2 === 0 ? 0.9 + rand() * 0.7 : 2.3 + rand() * 1.5,
              -2.1,
              0.96
            );
          }

          // Compute screen pan at exact impact moment for stereo boom
          _toCar.set(impactNoseX, 0.8, impactNoseZ).sub(camera.position).normalize();
          _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          audio.fireImpact(_toCar.dot(_camRight) * 1.4);
        }
      } else {
        // Post-impact heavy gravel scraping deceleration + yaw friction to full rest
        const dragLin = 22.0;
        if (speed > 0.05) {
          const factor = Math.max(0, 1 - (dragLin * dt) / speed);
          hvx *= factor;
          hvz *= factor;
        } else {
          hvx = 0;
          hvz = 0;
        }
        hOmega *= Math.max(0, 1 - 3.6 * dt);
        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        // Hard tyre barrier clamp using real rotated nose/body clearance so car never clips through concrete wall
        const noseZ = hz + 2.25 * Math.cos(hYaw);
        const minZ = Math.min(noseZ, hz - 0.9);
        if (minZ < -13.05) hz += -13.05 - minZ;

        // Grounded collapsed suspension (settles flush into gravel, zero bouncing/floating)
        const crushedY = groundY - 0.032;
        hvy += ((crushedY - hy) * 110 - hvy * 16) * dt;
        hy = Math.min(groundY, hy + hvy * dt);

        hPitchVel += ((damagedPitchRest - hPitch) * 72 - hPitchVel * 11) * dt;
        hRollVel += ((damagedRollRest - hRoll) * 65 - hRollVel * 10) * dt;
        hPitch += hPitchVel * dt;
        hRoll += hRollVel * dt;
      }

      // Detached wheel rigid-body arc & bounce grounded on gravel/asphalt
      if (detachedWheel) {
        const dwGround = detachedWheel.z < -6.85 ? -0.014 : 0;
        detachedWheel.vy -= 19.6 * dt;
        detachedWheel.x += detachedWheel.vx * dt;
        detachedWheel.y += detachedWheel.vy * dt;
        detachedWheel.z += detachedWheel.vz * dt;
        if (detachedWheel.y < dwGround + 0.34) {
          detachedWheel.y = dwGround + 0.34;
          detachedWheel.vy = Math.abs(detachedWheel.vy) > 0.5 ? -detachedWheel.vy * 0.44 : 0;
          detachedWheel.vx *= 0.78;
          detachedWheel.vz *= 0.78;
        }
        detachedWheel.rx += detachedWheel.rvx * dt;
        detachedWheel.rz += detachedWheel.rvz * dt;
        detachedWheel.obj.position.set(detachedWheel.x, detachedWheel.y, detachedWheel.z);
        detachedWheel.obj.rotation.set(detachedWheel.rx, detachedWheel.ry, detachedWheel.rz);
      }

      // Scattered tyres ballistic physics grounded on gravel/asphalt
      if (scatteredTyres.length > 0) {
        for (let i = 0; i < scatteredTyres.length; i++) {
          const st = scatteredTyres[i];
          const stGround = st.z < -6.85 ? -0.014 : 0;
          st.vy -= 18 * dt;
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          st.z += st.vz * dt;
          if (st.y < stGround + 0.22) {
            st.y = stGround + 0.22;
            st.vy = Math.abs(st.vy) > 0.6 ? -st.vy * 0.38 : 0;
            st.vx *= 0.78;
            st.vz *= 0.78;
          }
          st.rx += st.rvx * dt;
          st.ry += st.rvy * dt;
          st.rz += st.rvz * dt;
          _dummy.position.set(st.x, st.y, st.z);
          _dummy.rotation.set(st.rx, st.ry, st.rz);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          tyreInst.setMatrixAt(st.idx, _dummy.matrix);
        }
        tyreInst.instanceMatrix.needsUpdate = true;
      }
    };

    const timer = new THREE.Timer();
    timer.connect(document);

    let elapsed = 0;
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let prevCarDist = 140;

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      elapsed += dt;

      skyDome.update({
        time: elapsed + 10,
        nightFactor: 0.25,
        weather: 'soleado',
        flashbackMode: true,
        cameraPos: camera.position,
      });

      // Rival #1 blasts past left->right right before hero enters frame
      const r1x = -56 + elapsed * 88;
      rivalWrap.position.set(r1x, 0, -1.8);
      if (!rivalSoundFired && elapsed >= T_RIVAL_PASS_SND) {
        rivalSoundFired = true;
        audio.fireRivalPass();
      }

      // Fixed-step physics sub-stepping (120 Hz) for deterministic, weighty motion
      physAcc += dt;
      while (physAcc >= FIXED_DT) {
        stepPhysics(FIXED_DT, elapsed);
        physAcc -= FIXED_DT;
      }

      // Apply hero transform + wheel rotation
      heroWrap.position.set(hx, hy, hz);
      heroWrap.rotation.order = 'YXZ';
      heroWrap.rotation.set(hPitch, hYaw, hRoll);
      for (let i = 0; i < heroHandle.wheelMeshes.length; i++) {
        if (heroHandle.wheelMeshes[i].visible) {
          heroHandle.wheelMeshes[i].rotation.x = wheelAngle;
        }
      }

      // Ongoing particles from sliding tyres, gravel trap, sparks, and post-impact fire
      const speedNow = Math.hypot(hvx, hvz);
      const onGravelNow = hz < -6.85;
      if (elapsed >= T_HERO_START && snapTriggered && !impactTriggered) {
        // Sparks from titanium skid block
        if (rand() < (isMobile ? 0.65 : 0.92)) {
          spawnP(
            'spark',
            hx - 1.1 + (rand() - 0.5) * 1.1,
            0.14,
            hz + (rand() - 0.5) * 1.0,
            -16 - rand() * 14,
            1.1 + rand() * 3.4,
            (rand() - 0.5) * 5,
            1.0,
            0.26 + rand() * 0.22,
            12,
            0.97
          );
        }
        // Locked-up tyre smoke OR heavy brown gravel dust roost
        spawnP(
          onGravelNow ? 'gravel' : 'smoke',
          hx - 0.7 + (rand() - 0.5) * 1.5,
          0.22,
          hz + (rand() - 0.5) * 1.3,
          -5 - rand() * 10,
          onGravelNow ? 2.2 + rand() * 4.2 : 0.9 + rand() * 1.8,
          (rand() - 0.5) * 4 + (onGravelNow ? 2.5 : 0),
          onGravelNow ? 1.4 + rand() * 1.2 : 1.0 + rand() * 0.8,
          onGravelNow ? 0.95 + rand() * 0.45 : 0.85 + rand() * 0.4,
          onGravelNow ? 4.8 : -0.8,
          0.95
        );
      } else if (impactTriggered) {
        const postT = elapsed - impactTime;
        scorchMat.opacity = Math.min(0.92, postT * 1.45);
        if (postT < 1.1 && speedNow > 2.5) {
          const noseTipX = hx + 1.8 * Math.sin(hYaw);
          const noseTipZ = hz + 1.8 * Math.cos(hYaw);
          spawnP(
            'spark',
            noseTipX + (rand() - 0.5) * 0.6,
            0.14,
            noseTipZ + (rand() - 0.5) * 0.6,
            -6 - rand() * 12,
            1.6 + rand() * 3.8,
            1.8 + rand() * 4.2,
            0.9,
            0.26 + rand() * 0.24,
            15,
            0.96
          );
          spawnP(
            'gravel',
            hx + (rand() - 0.5) * 1.4,
            0.12,
            hz + (rand() - 0.5) * 1.2,
            -4 - rand() * 8,
            1.8 + rand() * 3.4,
            1.0 + (rand() - 0.5) * 3.5,
            1.2 + rand() * 1.0,
            0.75 + rand() * 0.4,
            5.4,
            0.95
          );
        }
        if (rand() < (isMobile ? 0.55 : 0.9)) {
          const isFlame = rand() < 0.46;
          spawnP(
            isFlame ? 'flame' : 'smoke',
            hx + (rand() - 0.5) * 1.4,
            0.7 + rand() * 0.45,
            hz + (rand() - 0.5) * 0.8,
            1.2 + (rand() - 0.5) * 2.0,
            2.4 + rand() * 3.2,
            (rand() - 0.5) * 1.6,
            1.85 + rand() * 1.4,
            isFlame ? 0.55 + rand() * 0.4 : 2.3 + rand() * 1.3,
            -2.1,
            0.985
          );
        }
        fireLight.position.set(hx, 1.85, hz + 0.6);
        fireLight.intensity =
          62 * (0.76 + Math.sin(elapsed * 27) * 0.22 + Math.cos(elapsed * 41) * 0.16);
      }

      // Live stereo-panned hero engine + Doppler telemetry
      _worldPos.set(hx, 0.8, hz);
      const carDist = _worldPos.distanceTo(camera.position);
      const closingRate = (prevCarDist - carDist) / Math.max(0.008, dt);
      prevCarDist = carDist;
      const dopplerRatio = 343 / Math.max(200, 343 - THREE.MathUtils.clamp(closingRate, -110, 110));
      _toCar.copy(_worldPos).sub(camera.position).normalize();
      _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const pan = _toCar.dot(_camRight) * 1.35;
      audio.updateHeroTelemetry({
        speed: speedNow,
        pan,
        distance: carDist,
        dopplerRatio,
        skidLevel: snapTriggered && !impactTriggered ? 1.0 : impactTriggered && speedNow > 4 ? 0.45 : 0,
        onGravel: onGravelNow,
        engineAlive,
      });

      // Update GPU particle buffers
      let spC = 0;
      let smC = 0;
      let flC = 0;
      let dbC = 0;
      for (let i = 0; i < MAX_P; i++) {
        const p = particles[i];
        if (p.life <= 0) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.life = 0;
          continue;
        }
        p.vy -= p.gravity * dt;
        p.vx *= p.drag;
        p.vz *= p.drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.08 && p.gravity > 0) {
          p.y = 0.08;
          p.vy = -p.vy * 0.34;
          p.vx *= 0.72;
        }
        const f = p.life / p.maxLife;
        if (p.kind === 'spark') {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(Math.atan2(p.vy, p.vx));
          _dummy.scale.set(Math.max(0.24, (1 - f) * 1.9 * p.scale), 0.75 + (1 - f) * 0.35, 1);
          _dummy.updateMatrix();
          sparkInst.setMatrixAt(spC, _dummy.matrix);
          _color.setHex(f < 0.35 ? 0xfff5c0 : 0xff7a1a);
          sparkInst.setColorAt(spC, _color);
          spC++;
        } else if (p.kind === 'debris') {
          p.rx += p.rvx * dt;
          p.ry += p.rvy * dt;
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.rotation.set(p.rx, p.ry, p.rz);
          _dummy.scale.setScalar(p.scale * (1 - f * 0.14));
          _dummy.updateMatrix();
          debrisInst.setMatrixAt(dbC, _dummy.matrix);
          _color.set(i % 3 === 0 ? HERO_LIVERY.primaryColor : '#1c2028');
          debrisInst.setColorAt(dbC, _color);
          dbC++;
        } else if (p.kind === 'flame') {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 1.3);
          _dummy.scale.setScalar(Math.max(0.16, p.scale * (1.28 - f * 0.56)));
          _dummy.updateMatrix();
          flameInst.setMatrixAt(flC, _dummy.matrix);
          _color.setHex(f < 0.3 ? 0xfff3b0 : f < 0.65 ? 0xff7014 : 0x991b1b);
          flameInst.setColorAt(flC, _color);
          flC++;
        } else {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 0.6);
          _dummy.scale.setScalar(Math.max(0.16, p.scale * (0.75 + f * 2.2)));
          _dummy.updateMatrix();
          smokeInst.setMatrixAt(smC, _dummy.matrix);
          _color.setHex(p.kind === 'gravel' ? 0x8e7962 : f < 0.25 ? 0x454a52 : 0x1b1e24);
          smokeInst.setColorAt(smC, _color);
          smC++;
        }
      }
      sparkInst.count = spC;
      sparkInst.instanceMatrix.needsUpdate = true;
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
      smokeInst.count = smC;
      smokeInst.instanceMatrix.needsUpdate = true;
      if (smokeInst.instanceColor) smokeInst.instanceColor.needsUpdate = true;
      flameInst.count = flC;
      flameInst.instanceMatrix.needsUpdate = true;
      if (flameInst.instanceColor) flameInst.instanceColor.needsUpdate = true;
      debrisInst.count = dbC;
      debrisInst.instanceMatrix.needsUpdate = true;
      if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;

      // Handheld Track-Worker Camera: spring-damper operator lag, late reaction, impact flinch & hunting zoom!
      flinchEnergy = Math.max(0, flinchEnergy - dt * 1.9);
      const breathX = Math.sin(elapsed * 1.35) * 0.055 + Math.sin(elapsed * 5.7) * 0.014;
      const breathY = Math.cos(elapsed * 1.05) * 0.04 + Math.sin(elapsed * 4.8) * 0.012;
      const joltX = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.65 : 0;
      const joltY = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.52 : 0;
      const joltRoll = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.14 : 0;

      // Worker instinctively steps slightly right/forward after regaining balance
      const stepForward = impactTriggered ? Math.min(2.2, (elapsed - impactTime) * 0.72) : 0;
      camera.position.set(
        baseCamPos.x + stepForward + breathX + joltX,
        baseCamPos.y + breathY + joltY - (flinchEnergy > 0.45 ? 0.22 : 0),
        baseCamPos.z + (impactTriggered ? -0.35 : 0)
      );

      // Desired operator target with deliberate human reaction delay
      let goalX = -32;
      let goalY = 1.0;
      let goalZ = -0.8;
      let goalFov = 48;

      if (elapsed < 0.92) {
        // Reacts late to Rival #1 passing left->right
        goalX = THREE.MathUtils.clamp(r1x - 10, -40, 26);
        goalZ = -1.8;
      } else if (elapsed < T_HERO_START + 0.18) {
        // Whips back up-track when hearing #27 scream in
        goalX = -46;
        goalZ = -0.6;
        goalFov = 46;
      } else if (!impactTriggered) {
        // Struggles to keep up with extreme speed + slight late lag behind car nose
        goalX = THREE.MathUtils.clamp(hx - hvx * 0.09, -46, 20);
        goalZ = THREE.MathUtils.lerp(-0.6, hz, 0.72);
        goalFov = snapTriggered ? 39 : 44;
      } else {
        const postT = elapsed - impactTime;
        if (postT < 0.3) {
          goalX = impactNoseX - 1.5;
          goalY = 0.35;
          goalZ = impactNoseZ + 1.8;
          goalFov = 51;
        } else if (postT < 1.65) {
          goalX = hx;
          goalY = 0.85;
          goalZ = hz;
          goalFov = 28; // overshoots zoom in!
        } else if (postT < 2.45) {
          goalX = hx;
          goalY = 0.9;
          goalZ = hz;
          goalFov = 35; // pulls back slightly to re-frame smoke & wheel
        } else {
          goalX = hx;
          goalY = 0.95;
          goalZ = hz;
          goalFov = 26; // final tight zoom on smoking #27
        }
      }

      // 2nd-order underdamped operator spring (creates natural human lag + tiny overshoot!)
      const kPos = impactTriggered ? 28 : 42;
      const dPos = impactTriggered ? 7.8 : 9.2;
      camLookVel.x += ((goalX - camLookCur.x) * kPos - camLookVel.x * dPos) * dt;
      camLookVel.y += ((goalY - camLookCur.y) * kPos - camLookVel.y * dPos) * dt;
      camLookVel.z += ((goalZ - camLookCur.z) * kPos - camLookVel.z * dPos) * dt;
      camLookCur.x += camLookVel.x * dt;
      camLookCur.y += camLookVel.y * dt;
      camLookCur.z += camLookVel.z * dt;

      // Optical zoom motor hunts slightly instead of snapping cleanly
      camFovVel += ((goalFov - camFovCur) * 18 - camFovVel * 5.2) * dt;
      camFovCur = THREE.MathUtils.clamp(camFovCur + camFovVel * dt, 22, 58);

      camera.fov = camFovCur;
      camera.updateProjectionMatrix();
      camera.lookAt(camLookCur);
      camera.rotateZ(joltRoll + Math.sin(elapsed * 0.95) * 0.018);

      if (cinematic) cinematic.render(elapsed);
      else renderer.render(scene, camera);

      if (elapsed - lastEmit >= 0.08) {
        lastEmit = elapsed;
        onPhaseRef.current?.({
          elapsed,
          impacted: impactTriggered,
          cuttingOut: elapsed >= T_CUT_BLACK,
          audioActive: audio.isActive(),
        });
      }

      if (!completeFired && elapsed >= T_END) {
        completeFired = true;
        onCompleteRef.current?.();
        return;
      }

      const scheduleNext = () => {
        if (!disposed) rafId = requestAnimationFrame(tick);
      };
      if (isSw) {
        afterDraw(
          renderer,
          scheduleNext,
          (id) => {
            timerId = id;
          },
          () => disposed
        );
      } else {
        scheduleNext();
      }
    };

    tick();

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cinematic?.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      timer.dispose();
      audio.dispose();
      skyDome.dispose();
      cinematic?.dispose();
      disposeObject3D(scene);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [audioEnabled]);

  return <div ref={mountRef} className="w-full h-full bg-black" />;
}
