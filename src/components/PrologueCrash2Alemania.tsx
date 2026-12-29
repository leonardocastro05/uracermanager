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
  createVolumetricHeadlightRig,
  generateBiomeHDRIEnv,
} from '../three/volumetricSkyAndEffects';
import { CarLivery } from '../types';
import type { Crash1PhaseEvent } from './PrologueCrash1Italia';

const HERO_LIVERY: CarLivery = {
  primaryColor: '#1d4ed8',
  secondaryColor: '#f8fafc',
  accentColor: '#facc15',
  number: '94',
  finish: 'brillo',
};

const RIVAL_LEAD_LIVERY: CarLivery = {
  primaryColor: '#dc2626',
  secondaryColor: '#f8fafc',
  accentColor: '#111827',
  number: '8',
  finish: 'brillo',
};

const RIVAL_SIDE_LIVERY: CarLivery = {
  primaryColor: '#cbd5e1',
  secondaryColor: '#0f172a',
  accentColor: '#e11d48',
  number: '14',
  finish: 'brillo',
};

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
  g.addColorStop(0.16, 'rgba(12,12,14,0.86)');
  g.addColorStop(0.7, 'rgba(8,8,10,0.92)');
  g.addColorStop(1.0, 'rgba(10,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 12, 512, 40);
  for (let i = 0; i < 16; i++) {
    const sy = 15 + i * 2.2;
    ctx.strokeStyle = i % 3 === 0 ? accentHex : i % 2 === 0 ? 'rgba(220,226,235,0.52)' : 'rgba(18,18,22,0.8)';
    ctx.globalAlpha = i % 3 === 0 ? 0.65 : 0.62;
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
  kind: 'spark' | 'spray' | 'steam' | 'debris';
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

/** Stereo-panned 1994 DTM touring-car audio + continuous storm rain + hydroplane hiss + dual crunch. */
class Alemania1994Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private heroOsc1: OscillatorNode | null = null;
  private heroOsc2: OscillatorNode | null = null;
  private heroGain: GainNode | null = null;
  private heroPan: StereoPannerNode | null = null;
  private sprayGain: GainNode | null = null;
  private sprayFilter: BiquadFilterNode | null = null;
  private sprayPan: StereoPannerNode | null = null;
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

      // Constant heavy German storm rain bed
      const rain = this.ctx.createBufferSource();
      rain.buffer = this.noiseBuf;
      rain.loop = true;
      const rainF = this.ctx.createBiquadFilter();
      rainF.type = 'bandpass';
      rainF.frequency.value = 1150;
      rainF.Q.value = 0.55;
      const rainG = this.ctx.createGain();
      rainG.gain.value = 0.14;
      rain.connect(rainF).connect(rainG).connect(this.master);
      rain.start();

      // Continuous hero 1994 touring-car engine
      const hasPan = typeof this.ctx.createStereoPanner === 'function';
      this.heroPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.heroGain = this.ctx.createGain();
      this.heroGain.gain.value = 0.0001;

      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'bandpass';
      engFilter.frequency.value = 720;
      engFilter.Q.value = 1.6;

      this.heroOsc1 = this.ctx.createOscillator();
      this.heroOsc1.type = 'sawtooth';
      this.heroOsc1.frequency.value = 180;

      this.heroOsc2 = this.ctx.createOscillator();
      this.heroOsc2.type = 'square';
      this.heroOsc2.frequency.value = 360;

      const osc2G = this.ctx.createGain();
      osc2G.gain.value = 0.25;

      this.heroOsc1.connect(engFilter);
      this.heroOsc2.connect(osc2G).connect(engFilter);
      engFilter.connect(this.heroGain);
      if (this.heroPan) this.heroGain.connect(this.heroPan).connect(this.master);
      else this.heroGain.connect(this.master);

      this.heroOsc1.start();
      this.heroOsc2.start();

      // Continuous water spray / aquaplaning hiss
      this.sprayPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.sprayFilter = this.ctx.createBiquadFilter();
      this.sprayFilter.type = 'bandpass';
      this.sprayFilter.frequency.value = 1650;
      this.sprayFilter.Q.value = 0.9;
      this.sprayGain = this.ctx.createGain();
      this.sprayGain.gain.value = 0.0001;
      const spraySrc = this.ctx.createBufferSource();
      spraySrc.buffer = this.noiseBuf;
      spraySrc.loop = true;
      spraySrc.connect(this.sprayFilter).connect(this.sprayGain);
      if (this.sprayPan) this.sprayGain.connect(this.sprayPan).connect(this.master);
      else this.sprayGain.connect(this.master);
      spraySrc.start();
    } catch {
      this.ctx = null;
    }
  }

  public isActive(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public fireRivalPass(vol = 0.28): void {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;
      const dur = 1.08;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(195, now + 0.48);
      osc.frequency.exponentialRampToValueAtTime(102, now + dur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(840, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + dur);
      bp.Q.value = 1.8;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.45);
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

  public fireCarTouch(panVal: number): void {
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

      const bang = this.ctx.createBufferSource();
      bang.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(380, now + 0.25);
      bp.Q.value = 1.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      bang.connect(bp).connect(g).connect(out);
      bang.start(now);
      bang.stop(now + 0.35);

      const thump = this.ctx.createOscillator();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(140, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.55, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      thump.connect(tg).connect(out);
      thump.start(now);
      thump.stop(now + 0.22);
    } catch {
      // safe ignore
    }
  }

  public updateHeroTelemetry(params: {
    speed: number;
    pan: number;
    distance: number;
    dopplerRatio: number;
    sprayLevel: number;
    engineAlive: boolean;
  }): void {
    if (!this.ctx || this.disposed || !this.heroGain || !this.heroOsc1 || !this.heroOsc2) return;
    const now = this.ctx.currentTime;
    const speedNorm = Math.min(1.15, Math.max(0.08, params.speed / 65));
    const doppler = THREE.MathUtils.clamp(params.dopplerRatio, 0.62, 1.44);
    const freq = (88 + speedNorm * 165) * doppler;

    this.heroOsc1.frequency.setTargetAtTime(freq, now, 0.03);
    this.heroOsc2.frequency.setTargetAtTime(freq * 1.98, now, 0.03);

    const distAtt = THREE.MathUtils.clamp(22 / Math.max(8, params.distance), 0.0, 1.0);
    const targetVol = params.engineAlive ? 0.34 * distAtt * (0.35 + speedNorm * 0.65) : 0.0001;
    this.heroGain.gain.setTargetAtTime(targetVol, now, 0.04);
    if (this.heroPan) this.heroPan.pan.setTargetAtTime(THREE.MathUtils.clamp(params.pan, -0.95, 0.95), now, 0.03);

    if (this.sprayGain && this.sprayFilter) {
      this.sprayFilter.frequency.setTargetAtTime(880 + speedNorm * 1200, now, 0.05);
      this.sprayGain.gain.setTargetAtTime(params.sprayLevel * distAtt * 0.32, now, 0.04);
      if (this.sprayPan) this.sprayPan.pan.setTargetAtTime(THREE.MathUtils.clamp(params.pan, -0.95, 0.95), now, 0.03);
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

      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(106, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.5);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(1.0, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      sub.connect(sg).connect(out);
      sub.start(now);
      sub.stop(now + 0.75);

      // Steel crunch + water wall splash
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + 1.25);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.92, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      crunch.connect(lp).connect(cg).connect(out);
      crunch.start(now);
      crunch.stop(now + 1.5);

      // Wet steam hiss escaping punctured radiator
      const steam = this.ctx.createBufferSource();
      steam.buffer = this.noiseBuf;
      steam.loop = true;
      const sbp = this.ctx.createBiquadFilter();
      sbp.type = 'bandpass';
      sbp.frequency.value = 2600;
      sbp.Q.value = 1.2;
      const stg = this.ctx.createGain();
      stg.gain.setValueAtTime(0.001, now);
      stg.gain.linearRampToValueAtTime(0.18, now + 0.3);
      stg.gain.exponentialRampToValueAtTime(0.03, now + 4.4);
      steam.connect(sbp).connect(stg).connect(out);
      steam.start(now);
      steam.stop(now + 4.5);
    } catch {
      // safe ignore
    }
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.heroOsc1?.stop();
      this.heroOsc2?.stop();
      if (this.ctx) {
        void this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } catch {
      // safe ignore
    }
  }
}

export function PrologueCrash2Alemania({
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

    const circuit =
      CIRCUITS_CALENDAR.find((c) => c.id === 'alemania_estadio') ?? CIRCUITS_CALENDAR[0];
    const biome = resolveTrackBiome(circuit, 'default');
    const rand = seededRand(1994);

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
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = isMobile ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();

    const fogHex = 0x455669;
    scene.background = new THREE.Color(fogHex);
    scene.fog = new THREE.FogExp2(fogHex, 0.0115);

    const envTarget = generateBiomeHDRIEnv(renderer, biome, {
      flashbackMode: false,
      weather: 'lluvia',
    });
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;

    const skyDome = createRaymarchedSkyDome(biome, 900);
    skyDome.update({
      time: 14,
      nightFactor: 0.22,
      weather: 'lluvia',
      flashbackMode: false,
    });
    scene.add(skyDome.mesh);

    // Track-worker vantage behind wet catch fence looking diagonally toward the standing-water zone
    const baseCamPos = new THREE.Vector3(-2.6, 1.64, 9.2);
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 1000);
    camera.position.copy(baseCamPos);

    // Cool overcast German rainstorm lighting
    const hemi = new THREE.HemisphereLight(0xa3b8cf, 0x2c343d, 0.85);
    scene.add(hemi);

    const sunDir = new THREE.Vector3(...biome.sunDir).normalize();
    const keyLight = new THREE.DirectionalLight(0xcfdce9, 1.15);
    keyLight.position.copy(sunDir).multiplyScalar(68);
    if (!isSw) {
      keyLight.castShadow = true;
      const smSize = isMobile ? 512 : 1024;
      keyLight.shadow.mapSize.set(smSize, smSize);
      keyLight.shadow.radius = 4.5;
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

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.5);
    rimLight.position.set(28, 14, -22);
    scene.add(rimLight);

    // Wet reflective asphalt, kerbs, damp gravel & horizon terrain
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
        posAttr.setY(i, Math.min(24, dist * 0.08 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.3));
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
        aoMapIntensity: 0.72,
        color: 0x6f7f78,
        roughness: 0.88,
        metalness: 0.05,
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
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: asphaltPBR.roughnessMap,
        aoMap: asphaltPBR.aoMap,
        aoMapIntensity: 0.85,
        roughness: 0.28,
        metalness: 0.32,
        envMapIntensity: 1.65,
      })
    );
    road.receiveShadow = true;
    scene.add(road);

    // Standing water puddle right where #94 hydroplanes!
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x8ea4bd,
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(5.8, 28), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(2.4, 0.72, 1);
    puddle.position.set(-26, 0.012, -1.6);
    scene.add(puddle);

    const gravelGeo = new THREE.PlaneGeometry(trackLen, 7.6, 8, 4);
    gravelGeo.rotateX(-Math.PI / 2);
    attachUv1ForAO(gravelGeo);
    const gravel = new THREE.Mesh(
      gravelGeo,
      new THREE.MeshStandardMaterial({
        color: 0x5c5850,
        normalMap: terrainPBR.normalMap,
        roughness: 0.76,
        metalness: 0.06,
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
      roughness: 0.34,
      metalness: 0.08,
    });
    [-trackWidth / 2 - 0.45, trackWidth / 2 + 0.45].forEach((kz) => {
      const k = new THREE.Mesh(kerbGeo, kerbMat);
      k.position.set(0, 0.02, kz);
      k.receiveShadow = true;
      scene.add(k);
    });

    // Concrete wall + corrugated Armco + I-beam posts
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.78 });
    const concreteWall = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 1.32, 0.65), wallMat);
    concreteWall.position.set(0, 0.66, -14.2);
    concreteWall.castShadow = !isSw;
    concreteWall.receiveShadow = true;
    scene.add(concreteWall);

    const armco = new THREE.Mesh(
      createArmcoWBeamGeometry(trackLen),
      new THREE.MeshStandardMaterial({
        map: createGalvanizedSteelTex(maxAniso),
        roughness: 0.36,
        metalness: 0.82,
      })
    );
    armco.position.set(0, 0.72, -13.84);
    armco.castShadow = !isSw;
    armco.receiveShadow = true;
    scene.add(armco);

    const armcoPostInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 1.15, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.52, metalness: 0.7 }),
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

    // Full-width hollow rubber tyre barrier (-36 .. +36)
    const TYRE_COLS = 72;
    const tyreInst = new THREE.InstancedMesh(
      createHollowTyreGeometry(),
      new THREE.MeshStandardMaterial({
        map: createRubberTex(maxAniso),
        roughness: 0.66,
        metalness: 0.08,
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
      const bandTint = ix % 2 === 0 ? 0x6c2424 : 0x9ca3af;
      for (let iy = 0; iy < 3; iy++) {
        const ty = 0.19 + iy * 0.37;
        const tz = -13.06 + (iy === 1 ? 0.04 : 0) + (rand() - 0.5) * 0.03;
        tyreBasePos.push({ x: tx, y: ty, z: tz });
        _dummy.position.set(tx, ty, tz);
        _dummy.rotation.set((rand() - 0.5) * 0.04, rand() * Math.PI * 2, (rand() - 0.5) * 0.04);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        tyreInst.setMatrixAt(ti, _dummy.matrix);
        _color.setHex(iy === 1 ? 0x181b21 : ix % 3 === 0 ? 0x262930 : bandTint);
        tyreInst.setColorAt(ti, _color);
        ti++;
      }
    }
    tyreInst.instanceMatrix.needsUpdate = true;
    if (tyreInst.instanceColor) tyreInst.instanceColor.needsUpdate = true;
    scene.add(tyreInst);

    // Tall stadium floodlight gantries glowing in the storm
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.75 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 2.1,
      roughness: 0.16,
    });
    [-32, -6, 18, 42].forEach((fx) => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 13.5, 8), poleMat);
      mast.position.set(fx, 6.75, -16.8);
      scene.add(mast);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 3.6), poleMat);
      arm.position.set(fx, 13.2, -15.2);
      scene.add(arm);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 0.35), lampMat);
      bank.position.set(fx, 13.0, -13.6);
      bank.rotation.x = 0.42;
      scene.add(bank);

      const pt = new THREE.PointLight(0xe2e8f0, 22, 54, 1.4);
      pt.position.set(fx, 12.2, -11.5);
      scene.add(pt);
    });

    // Stadium concrete grandstand silhouette across the far bank behind the wall
    const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(84, 7.5, 8.5), standMat);
    standBase.position.set(4, 3.75, -24.5);
    scene.add(standBase);
    const standRoof = new THREE.Mesh(
      new THREE.BoxGeometry(86, 0.65, 11.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.4 })
    );
    standRoof.position.set(4, 11.2, -22.2);
    standRoof.rotation.x = 0.14;
    scene.add(standRoof);

    // Foreground catch fence right in front of the track worker
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.78 });
    const fencePosts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.065, 3.6, 8), fenceMat, 42);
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

    const mc = document.createElement('canvas');
    mc.width = 64;
    mc.height = 64;
    const mctx = mc.getContext('2d')!;
    mctx.strokeStyle = 'rgba(28,36,48,0.5)';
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
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    fenceScreen.position.set(0, 1.9, 7.52);
    scene.add(fenceScreen);

    // Classic German touring-car rain trees along horizon wings
    const treeCount = isMobile ? 48 : 82;
    const trunkGeo = new THREE.CylinderGeometry(0.19, 0.34, 3.4, 7);
    trunkGeo.translate(0, 1.7, 0);
    const canopyGeo = new THREE.ConeGeometry(2.3, 7.8, 9);
    canopyGeo.translate(0, 5.8, 0);
    const trunksInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x2f261f, roughness: 0.95 }),
      treeCount
    );
    const canopiesInst = new THREE.InstancedMesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }),
      treeCount
    );
    for (let i = 0; i < treeCount; i++) {
      const tx = -92 + rand() * 184;
      const tz = i < treeCount * 0.7 ? (tx > -38 && tx < 46 ? -32 - rand() * 34 : -18 - rand() * 44) : 14 + rand() * 36;
      const sc = 0.82 + rand() * 0.7;
      _dummy.position.set(tx, 0, tz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(sc, sc * (0.95 + rand() * 0.3), sc);
      _dummy.updateMatrix();
      trunksInst.setMatrixAt(i, _dummy.matrix);
      canopiesInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(biome.foliageHueBase + (rand() - 0.5) * 0.04, 0.34, 0.2 + rand() * 0.06);
      canopiesInst.setColorAt(i, _color);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    canopiesInst.instanceMatrix.needsUpdate = true;
    if (canopiesInst.instanceColor) canopiesInst.instanceColor.needsUpdate = true;
    scene.add(trunksInst, canopiesInst);

    // Build OUR OWN touring-car models (tierIndex 0)
    const buildCar = (liv: CarLivery, withVolLight: boolean) => {
      const handle = buildVehicleByDiscipline('gt', liv, 0);
      const wrap = new THREE.Group();
      wrap.add(handle.group);
      if (withVolLight) {
        const hl = createVolumetricHeadlightRig(0xfef08a, 12);
        hl.setIntensity(0.95);
        wrap.add(hl.group);
      }
      scene.add(wrap);
      return { handle, wrap };
    };

    const rivalLead = buildCar(RIVAL_LEAD_LIVERY, true);
    rivalLead.wrap.rotation.y = Math.PI / 2;

    const rivalSide = buildCar(RIVAL_SIDE_LIVERY, true);
    rivalSide.wrap.rotation.y = Math.PI / 2;

    const hero = buildCar(HERO_LIVERY, true);
    const tailGlow = new THREE.PointLight(0xff2a2a, 0, 14, 1.8);
    scene.add(tailGlow);

    // GPU-instanced falling diagonal rain streaks wrapping camera corridor
    const RAIN_COUNT = isMobile ? 280 : 620;
    const rainGeo = new THREE.PlaneGeometry(0.022, 0.92);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
    rainInst.frustumCulled = false;
    const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
      x: (rand() - 0.5) * 44,
      y: rand() * 18,
      z: -16 + rand() * 28,
      spd: 22 + rand() * 10,
    }));
    scene.add(rainInst);

    // GPU-instanced particle systems (sparks, spray, steam, jagged shards)
    const MAX_P = isMobile ? 125 : 260;
    const billowTex = createSoftBillowTex();
    const sparkInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.8, 0.09),
      new THREE.MeshBasicMaterial({
        map: createSparkStreakTex(),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      MAX_P
    );
    const billowInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.3, 1.3),
      new THREE.MeshBasicMaterial({
        map: billowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
      MAX_P
    );
    const debrisInst = new THREE.InstancedMesh(
      createCarbonShardGeo(),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.3,
        metalness: 0.48,
        side: THREE.DoubleSide,
      }),
      MAX_P
    );
    sparkInst.frustumCulled = false;
    billowInst.frustumCulled = false;
    debrisInst.frustumCulled = false;
    scene.add(sparkInst, billowInst, debrisInst);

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
      kind: 'spray' as const,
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

    const useComposer = !isMobile && !isSw;
    const cinematic = useComposer
      ? createCinematicComposer(renderer, scene, camera, width, height, false, {
          tint: [0.95, 1.0, 1.07],
          shadows: [0.88, 0.94, 1.04],
          saturation: 0.84,
          contrast: 1.12,
          exposure: 1.02,
          vignette: 0.36,
          grain: 0.055,
          bloomStrength: 0.22,
          bloomThreshold: 1.04,
        })
      : null;

    const audio = new Alemania1994Audio(audioEnabled);

    // Fixed 120 Hz rigid-body physics (Node-verified GT94 trajectory!)
    const FIXED_DT = 1 / 120;
    let physAcc = 0;

    let hx = -60;
    let hz = -0.4;
    let hy = 0;
    let hvx = 61; // ~220 km/h wet stadium approach
    let hvz = 0;
    let hvy = 0;
    let hYaw = Math.PI / 2;
    let hOmega = 0;
    let hPitch = 0;
    let hRoll = 0;
    let hPitchVel = 0;
    let hRollVel = 0;
    let wheelAngle = 0;
    let damagedPitchRest = 0;
    let damagedRollRest = 0;
    let impactTriggered = false;
    let impactTime = -1;
    let impactNoseX = 0;
    let impactNoseZ = -12.62;
    let snapTriggered = false;
    let leadSoundFired = false;
    let sideSoundFired = false;
    let engineAlive = true;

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

    const camLookCur = new THREE.Vector3(-28, 1.0, -0.8);
    const camLookVel = new THREE.Vector3();
    let camFovCur = 48;
    let camFovVel = 0;
    let flinchEnergy = 0;
    let lastEmit = -1;
    let completeFired = false;

    const T_LEAD_PASS = 0.2;
    const T_HERO_START = 1.15;
    const T_SNAP_LOSS = 1.68; // aquaplanes + glances off Rival #14
    const T_CUT_BLACK = 6.3;
    const T_END = 6.85;

    const stepPhysics = (dt: number, t: number) => {
      if (t < T_HERO_START) return;

      const speed = Math.hypot(hvx, hvz);
      const onGravel = hz < -6.85;
      const groundY = onGravel ? -0.014 : 0;

      if (!snapTriggered && t >= T_SNAP_LOSS) {
        snapTriggered = true;
        hvz = -23.5; // aquaplane kick + glancing rub off Rival #14
        hOmega = 3.6;
        hRollVel = -3.0;
        flinchEnergy = 0.22;

        // Car-to-car glancing sparks + water blast right at side contact
        for (let k = 0; k < (isMobile ? 16 : 32); k++) {
          spawnP(
            'spark',
            hx + 1.2 + (rand() - 0.5) * 0.8,
            0.65 + rand() * 0.35,
            hz - 0.9,
            10 + rand() * 14,
            1.8 + rand() * 5.2,
            (rand() - 0.5) * 6,
            0.95,
            0.28 + rand() * 0.25,
            15,
            0.96
          );
        }
        _toCar.set(hx, 0.7, hz).sub(camera.position).normalize();
        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        audio.fireCarTouch(_toCar.dot(_camRight) * 1.4);
      }

      if (!impactTriggered) {
        if (snapTriggered) {
          hvx = Math.max(10, hvx - (onGravel ? 14.3 : 11.0) * dt);
          hvz -= Math.sign(hvz) * (onGravel ? 2.86 : 2.2) * dt;
          hOmega *= 1 - 0.35 * dt;
        }
        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        const gravelRumble = onGravel ? Math.sin(t * 58) * 0.008 - 0.008 : 0;
        const targetY = groundY + gravelRumble;
        hvy += ((targetY - hy) * 160 - hvy * 18) * dt;
        hy = Math.min(groundY + 0.01, Math.max(groundY - 0.025, hy + hvy * dt));

        const targetPitch = snapTriggered ? -0.05 : 0;
        const targetRoll = THREE.MathUtils.clamp(-hOmega * 0.046, -0.17, 0.17);
        hPitchVel += ((targetPitch - hPitch) * 60 - hPitchVel * 11) * dt;
        hRollVel += ((targetRoll - hRoll) * 52 - hRollVel * 10) * dt;
        hPitch += hPitchVel * dt;
        hRoll += hRollVel * dt;

        wheelAngle += (speed / 0.34) * (snapTriggered ? 0.16 : 1.0) * dt;

        const noseZ = hz + 2.16 * Math.cos(hYaw);
        const tailZ = hz - 1.96 * Math.cos(hYaw);
        const minZ = Math.min(noseZ, tailZ, hz - 0.9);
        if (minZ <= -12.62) {
          if (minZ < -12.74) hz += -12.74 - minZ;

          impactTriggered = true;
          impactTime = t;
          impactNoseX = hx + 2.16 * Math.sin(hYaw);
          impactNoseZ = Math.min(-12.58, hz + 2.16 * Math.cos(hYaw));
          engineAlive = false;
          flinchEnergy = 1.0;

          wallScorch.position.x = impactNoseX + 2.0;

          hvz = -hvz * 0.18;
          hvx *= 0.44;
          hOmega = 4.8;
          hvy = 0; // zero upward float
          hy = groundY - 0.032;
          hPitchVel = 3.0;
          hRollVel = -3.8;
          damagedPitchRest = 0.068;
          damagedRollRest = -0.135;

          const wheelRef = hero.handle.wheelMeshes[1] ?? hero.handle.wheelMeshes[0];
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
              y: Math.max(0.34, _wheelWorldPos.y),
              z: Math.max(-12.2, _wheelWorldPos.z),
              vx: Math.max(6, hvx * 0.55) + 4 + rand() * 4,
              vy: 4.8 + rand() * 2.5,
              vz: 5.0 + rand() * 4.5,
              rx: cloneWheel.rotation.x,
              ry: cloneWheel.rotation.y,
              rz: cloneWheel.rotation.z,
              rvx: 11 + rand() * 7,
              rvz: 5 + rand() * 6,
            };
          }

          for (let i = 0; i < tyreBasePos.length; i++) {
            const bp = tyreBasePos[i];
            if (Math.abs(bp.x - impactNoseX) < 4.2 && rand() < 0.8) {
              scatteredTyres.push({
                idx: i,
                x: bp.x,
                y: bp.y,
                z: bp.z,
                vx: hvx * 0.25 + (rand() - 0.15) * 12,
                vy: 3.0 + rand() * 7.6,
                vz: 3.4 + rand() * 9.2,
                rx: 0,
                ry: rand() * Math.PI,
                rz: 0,
                rvx: (rand() - 0.5) * 12,
                rvy: (rand() - 0.5) * 10,
                rvz: (rand() - 0.5) * 12,
              });
            }
          }

          // Huge water explosion + shattered bodywork + metallic barrier sparks
          for (let k = 0; k < (isMobile ? 22 : 44); k++) {
            spawnP(
              'debris',
              impactNoseX + (rand() - 0.5) * 1.8,
              0.5 + rand() * 0.5,
              impactNoseZ + 0.2,
              hvx * 0.4 + (rand() - 0.15) * 15,
              2.6 + rand() * 7.8,
              3.0 + rand() * 9.2,
              0.72 + rand() * 1.2,
              1.6 + rand() * 1.2,
              18,
              0.98
            );
          }
          for (let k = 0; k < (isMobile ? 36 : 82); k++) {
            const ang = (rand() - 0.5) * Math.PI * 1.1;
            const spd = 8 + rand() * 20;
            spawnP(
              'spark',
              impactNoseX + (rand() - 0.5) * 1.4,
              0.52 + rand() * 0.5,
              impactNoseZ + 0.15,
              Math.cos(ang) * spd * 0.8 + 3,
              2.8 + rand() * 9,
              Math.abs(Math.sin(ang)) * spd * 0.5 + 2.0,
              0.95 + rand() * 0.85,
              0.34 + rand() * 0.42,
              16,
              0.96
            );
          }
          for (let k = 0; k < (isMobile ? 26 : 52); k++) {
            spawnP(
              'spray',
              impactNoseX + (rand() - 0.5) * 2.6,
              0.45 + rand() * 0.9,
              impactNoseZ + 0.35,
              (rand() - 0.2) * 9,
              2.8 + rand() * 7.5,
              1.5 + rand() * 6.0,
              2.0 + rand() * 2.0,
              1.4 + rand() * 1.1,
              4.2,
              0.95
            );
          }

          _toCar.set(impactNoseX, 0.8, impactNoseZ).sub(camera.position).normalize();
          _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          audio.fireImpact(_toCar.dot(_camRight) * 1.4);
        }
      } else {
        const dragLin = 18.5;
        if (speed > 0.05) {
          const factor = Math.max(0, 1 - (dragLin * dt) / speed);
          hvx *= factor;
          hvz *= factor;
        } else {
          hvx = 0;
          hvz = 0;
        }
        hOmega *= Math.max(0, 1 - 3.1 * dt);
        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        const noseZ = hz + 2.16 * Math.cos(hYaw);
        const tailZ = hz - 1.96 * Math.cos(hYaw);
        const minZ = Math.min(noseZ, tailZ, hz - 0.9);
        if (minZ < -13.0) hz += -13.0 - minZ;

        const crushedY = groundY - 0.032;
        hvy += ((crushedY - hy) * 110 - hvy * 16) * dt;
        hy = Math.min(groundY, hy + hvy * dt);

        hPitchVel += ((damagedPitchRest - hPitch) * 72 - hPitchVel * 11) * dt;
        hRollVel += ((damagedRollRest - hRoll) * 65 - hRollVel * 10) * dt;
        hPitch += hPitchVel * dt;
        hRoll += hRollVel * dt;
      }

      if (detachedWheel) {
        const dwGround = detachedWheel.z < -6.85 ? -0.014 : 0;
        detachedWheel.vy -= 19.6 * dt;
        detachedWheel.x += detachedWheel.vx * dt;
        detachedWheel.y += detachedWheel.vy * dt;
        detachedWheel.z += detachedWheel.vz * dt;
        if (detachedWheel.y < dwGround + 0.34) {
          detachedWheel.y = dwGround + 0.34;
          detachedWheel.vy = Math.abs(detachedWheel.vy) > 0.5 ? -detachedWheel.vy * 0.42 : 0;
          detachedWheel.vx *= 0.78;
          detachedWheel.vz *= 0.78;
        }
        detachedWheel.rx += detachedWheel.rvx * dt;
        detachedWheel.rz += detachedWheel.rvz * dt;
        detachedWheel.obj.position.set(detachedWheel.x, detachedWheel.y, detachedWheel.z);
        detachedWheel.obj.rotation.set(detachedWheel.rx, detachedWheel.ry, detachedWheel.rz);
      }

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
        time: elapsed + 14,
        nightFactor: 0.22,
        weather: 'lluvia',
        flashbackMode: false,
        cameraPos: camera.position,
      });

      // Rival #8 blasts past first left->right throwing dense spray
      const r8x = -46 + elapsed * 74;
      rivalLead.wrap.position.set(r8x, 0, 1.4);
      rivalLead.handle.wheelMeshes.forEach((w) => {
        w.rotation.x += dt * 48;
      });
      if (r8x > -42 && r8x < 40 && rand() < (isMobile ? 0.5 : 0.85)) {
        spawnP('spray', r8x - 2.6, 0.38, 1.4 + (rand() - 0.5) * 1.4, -10 - rand() * 8, 1.5 + rand() * 2.5, (rand() - 0.5) * 2.5, 1.4 + rand() * 1.0, 0.65, 2.2, 0.94);
      }
      if (!leadSoundFired && elapsed >= T_LEAD_PASS) {
        leadSoundFired = true;
        audio.fireRivalPass(0.28);
      }

      // Rival #14 runs ahead/side-by-side and glances off #94 at T_SNAP_LOSS, then recovers safely
      const r14x = -27.7 + (elapsed - T_SNAP_LOSS) * 54;
      const postTouch = Math.max(0, elapsed - T_SNAP_LOSS);
      const r14Wobble = elapsed > T_SNAP_LOSS ? Math.sin(postTouch * 11) * Math.exp(-postTouch * 2.4) * 0.22 : 0;
      const r14Z = elapsed > T_SNAP_LOSS ? -2.2 + Math.min(1.6, postTouch * 1.1) : -2.2;
      rivalSide.wrap.position.set(r14x, 0, r14Z);
      rivalSide.wrap.rotation.y = Math.PI / 2 + r14Wobble;
      rivalSide.handle.wheelMeshes.forEach((w) => {
        w.rotation.x += dt * 44;
      });
      if (r14x > -42 && r14x < 40 && rand() < (isMobile ? 0.5 : 0.85)) {
        spawnP('spray', r14x - 2.5, 0.42, r14Z + (rand() - 0.5) * 1.4, -8 - rand() * 8, 1.6 + rand() * 2.8, (rand() - 0.5) * 2.5, 1.5 + rand() * 1.1, 0.72, 2.2, 0.94);
      }
      if (!sideSoundFired && elapsed >= 0.92) {
        sideSoundFired = true;
        audio.fireRivalPass(0.2);
      }

      // Fixed-step physics sub-stepping (120 Hz)
      physAcc += dt;
      while (physAcc >= FIXED_DT) {
        stepPhysics(FIXED_DT, elapsed);
        physAcc -= FIXED_DT;
      }

      hero.wrap.position.set(hx, hy, hz);
      hero.wrap.rotation.order = 'YXZ';
      hero.wrap.rotation.set(hPitch, hYaw, hRoll);
      for (let i = 0; i < hero.handle.wheelMeshes.length; i++) {
        if (hero.handle.wheelMeshes[i].visible) hero.handle.wheelMeshes[i].rotation.x = wheelAngle;
      }

      // Glowing taillights piercing the wet storm mist
      const tailX = hx - 2.1 * Math.sin(hYaw);
      const tailZ = hz - 2.1 * Math.cos(hYaw);
      tailGlow.position.set(tailX, 0.85, tailZ);
      tailGlow.intensity = elapsed >= T_HERO_START ? (impactTriggered ? 14 : 24) : 0;

      // Ongoing hydroplane spray + post-impact radiator steam
      const speedNow = Math.hypot(hvx, hvz);
      if (elapsed >= T_HERO_START && !impactTriggered) {
        if (rand() < (isMobile ? 0.7 : 0.95)) {
          spawnP(
            'spray',
            hx - 1.6 + (rand() - 0.5) * 1.6,
            0.35,
            hz + (rand() - 0.5) * 1.3,
            -8 - rand() * 12,
            1.8 + rand() * 3.8,
            (rand() - 0.5) * 3.5 + (snapTriggered ? 1.8 : 0),
            snapTriggered ? 1.9 + rand() * 1.4 : 1.3 + rand() * 0.9,
            0.78 + rand() * 0.4,
            2.6,
            0.94
          );
        }
      } else if (impactTriggered) {
        const postT = elapsed - impactTime;
        scorchMat.opacity = Math.min(0.88, postT * 1.45);
        if (postT < 1.1 && speedNow > 2.0) {
          const noseX = hx + 1.8 * Math.sin(hYaw);
          const noseZ = hz + 1.8 * Math.cos(hYaw);
          spawnP('spark', noseX, 0.16, noseZ, -5 - rand() * 10, 1.5 + rand() * 3.4, 1.4 + rand() * 3.2, 0.85, 0.25 + rand() * 0.2, 15, 0.96);
          spawnP('spray', hx + (rand() - 0.5) * 1.5, 0.25, hz + (rand() - 0.5) * 1.3, -4 - rand() * 8, 1.8 + rand() * 3.5, (rand() - 0.5) * 3.5, 1.4 + rand() * 1.2, 0.85, 3.2, 0.95);
        }
        // Thick white pressurized radiator steam rising straight into the rain
        if (rand() < (isMobile ? 0.55 : 0.92)) {
          const hoodX = hx + 1.3 * Math.sin(hYaw);
          const hoodZ = hz + 1.3 * Math.cos(hYaw);
          spawnP(
            'steam',
            hoodX + (rand() - 0.5) * 0.9,
            0.72 + rand() * 0.3,
            hoodZ + (rand() - 0.5) * 0.7,
            0.8 + (rand() - 0.5) * 1.5,
            2.2 + rand() * 2.8,
            (rand() - 0.5) * 1.2,
            1.7 + rand() * 1.3,
            2.1 + rand() * 1.2,
            -1.7,
            0.985
          );
        }
      }

      // Live stereo-panned touring-car + rain spray audio
      _worldPos.set(hx, 0.8, hz);
      const carDist = _worldPos.distanceTo(camera.position);
      const closingRate = (prevCarDist - carDist) / Math.max(0.008, dt);
      prevCarDist = carDist;
      const dopplerRatio = 343 / Math.max(200, 343 - THREE.MathUtils.clamp(closingRate, -95, 95));
      _toCar.copy(_worldPos).sub(camera.position).normalize();
      _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      audio.updateHeroTelemetry({
        speed: speedNow,
        pan: _toCar.dot(_camRight) * 1.35,
        distance: carDist,
        dopplerRatio,
        sprayLevel: elapsed >= T_HERO_START && !impactTriggered ? (snapTriggered ? 1.0 : 0.65) : 0.08,
        engineAlive,
      });

      // Update diagonal rain streaks
      for (let i = 0; i < RAIN_COUNT; i++) {
        const rd = rainDrops[i];
        rd.y -= rd.spd * dt;
        rd.x -= rd.spd * 0.22 * dt;
        if (rd.y < -0.5) {
          rd.y = 16 + rand() * 3;
          rd.x = (rand() - 0.5) * 44;
          rd.z = -16 + rand() * 28;
        }
        _dummy.position.set(rd.x, rd.y, rd.z);
        _dummy.quaternion.copy(camera.quaternion);
        _dummy.rotateZ(0.22);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        rainInst.setMatrixAt(i, _dummy.matrix);
      }
      rainInst.instanceMatrix.needsUpdate = true;

      // Update GPU particle buffers
      let spC = 0;
      let blC = 0;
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
          p.vy = -p.vy * 0.3;
          p.vx *= 0.72;
        }
        const f = p.life / p.maxLife;
        if (p.kind === 'spark') {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(Math.atan2(p.vy, p.vx));
          _dummy.scale.set(Math.max(0.22, (1 - f) * 1.85 * p.scale), 0.75 + (1 - f) * 0.35, 1);
          _dummy.updateMatrix();
          sparkInst.setMatrixAt(spC, _dummy.matrix);
          _color.setHex(f < 0.35 ? 0xfff5c0 : 0xff8a24);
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
          _color.set(i % 3 === 0 ? HERO_LIVERY.primaryColor : i % 3 === 1 ? '#e2e8f0' : '#1e293b');
          debrisInst.setColorAt(dbC, _color);
          dbC++;
        } else {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 0.6);
          _dummy.scale.setScalar(Math.max(0.2, p.scale * (0.72 + f * 2.1)));
          _dummy.updateMatrix();
          billowInst.setMatrixAt(blC, _dummy.matrix);
          _color.setHex(p.kind === 'steam' ? 0xe2e8f0 : 0xcbd5e1);
          billowInst.setColorAt(blC, _color);
          blC++;
        }
      }
      sparkInst.count = spC;
      sparkInst.instanceMatrix.needsUpdate = true;
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
      billowInst.count = blC;
      billowInst.instanceMatrix.needsUpdate = true;
      if (billowInst.instanceColor) billowInst.instanceColor.needsUpdate = true;
      debrisInst.count = dbC;
      debrisInst.instanceMatrix.needsUpdate = true;
      if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;

      // Handheld Track-Worker Camera in heavy rain: slight shiver, late reaction, impact flinch & hunting zoom
      flinchEnergy = Math.max(0, flinchEnergy - dt * 1.9);
      const breathX = Math.sin(elapsed * 1.45) * 0.06 + Math.sin(elapsed * 6.4) * 0.018;
      const breathY = Math.cos(elapsed * 1.15) * 0.045 + Math.sin(elapsed * 5.2) * 0.015;
      const joltX = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.68 : 0;
      const joltY = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.54 : 0;
      const joltRoll = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.14 : 0;

      const stepForward = impactTriggered ? Math.min(2.1, (elapsed - impactTime) * 0.72) : 0;
      camera.position.set(
        baseCamPos.x + stepForward + breathX + joltX,
        baseCamPos.y + breathY + joltY - (flinchEnergy > 0.45 ? 0.2 : 0),
        baseCamPos.z + (impactTriggered ? -0.35 : 0)
      );

      let goalX = -26;
      let goalY = 1.0;
      let goalZ = -0.8;
      let goalFov = 48;

      if (elapsed < 0.85) {
        goalX = THREE.MathUtils.clamp(r8x - 10, -40, 26);
        goalZ = 1.4;
      } else if (elapsed < T_HERO_START + 0.16) {
        goalX = -42;
        goalZ = -1.2;
        goalFov = 46;
      } else if (!impactTriggered) {
        goalX = THREE.MathUtils.clamp(hx - hvx * 0.08, -42, 22);
        goalZ = THREE.MathUtils.lerp(-1.2, hz, 0.72);
        goalFov = snapTriggered ? 39 : 44;
      } else {
        const postT = elapsed - impactTime;
        if (postT < 0.32) {
          goalX = impactNoseX - 1.2;
          goalY = 0.4;
          goalZ = impactNoseZ + 1.8;
          goalFov = 51;
        } else if (postT < 1.6) {
          goalX = hx;
          goalY = 0.9;
          goalZ = hz;
          goalFov = 29;
        } else if (postT < 2.4) {
          goalX = hx;
          goalY = 0.95;
          goalZ = hz;
          goalFov = 36;
        } else {
          goalX = hx;
          goalY = 1.0;
          goalZ = hz;
          goalFov = 27;
        }
      }

      const kPos = impactTriggered ? 28 : 42;
      const dPos = impactTriggered ? 7.8 : 9.2;
      camLookVel.x += ((goalX - camLookCur.x) * kPos - camLookVel.x * dPos) * dt;
      camLookVel.y += ((goalY - camLookCur.y) * kPos - camLookVel.y * dPos) * dt;
      camLookVel.z += ((goalZ - camLookCur.z) * kPos - camLookVel.z * dPos) * dt;
      camLookCur.x += camLookVel.x * dt;
      camLookCur.y += camLookVel.y * dt;
      camLookCur.z += camLookVel.z * dt;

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
