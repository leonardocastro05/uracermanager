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
  primaryColor: '#e2e8f0',
  secondaryColor: '#0f172a',
  accentColor: '#00f7ff',
  number: '99',
  finish: 'brillo',
};

const RIVAL_LIVERY: CarLivery = {
  primaryColor: '#1e293b',
  secondaryColor: '#e2e8f0',
  accentColor: '#ef4444',
  number: '17',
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
  g.addColorStop(0.55, 'rgba(255,228,150,0.95)');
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
    ctx.strokeStyle = i % 4 === 0 ? accentHex : i % 2 === 0 ? 'rgba(226,232,240,0.52)' : 'rgba(18,18,22,0.82)';
    ctx.globalAlpha = i % 4 === 0 ? 0.55 : 0.62;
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

/** Stereo-panned 1999 24H night prototype V8/V10 scream + eerie midnight wind + carbon slam. */
class Francia1999Audio {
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

      // Quiet eerie 03:40 AM straight wind
      const amb = this.ctx.createBufferSource();
      amb.buffer = this.noiseBuf;
      amb.loop = true;
      const ambF = this.ctx.createBiquadFilter();
      ambF.type = 'lowpass';
      ambF.frequency.value = 220;
      const ambG = this.ctx.createGain();
      ambG.gain.value = 0.065;
      amb.connect(ambF).connect(ambG).connect(this.master);
      amb.start();

      // Continuous high-revving 1999 prototype scream
      const hasPan = typeof this.ctx.createStereoPanner === 'function';
      this.heroPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.heroGain = this.ctx.createGain();
      this.heroGain.gain.value = 0.0001;

      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'bandpass';
      engFilter.frequency.value = 880;
      engFilter.Q.value = 1.6;

      this.heroOsc1 = this.ctx.createOscillator();
      this.heroOsc1.type = 'sawtooth';
      this.heroOsc1.frequency.value = 210;

      this.heroOsc2 = this.ctx.createOscillator();
      this.heroOsc2.type = 'triangle';
      this.heroOsc2.frequency.value = 420;

      this.heroWhine = this.ctx.createOscillator();
      this.heroWhine.type = 'sine';
      this.heroWhine.frequency.value = 1380;
      const whineG = this.ctx.createGain();
      whineG.gain.value = 0.08;

      this.heroOsc1.connect(engFilter);
      this.heroOsc2.connect(engFilter);
      this.heroWhine.connect(whineG).connect(this.heroGain);
      engFilter.connect(this.heroGain);
      if (this.heroPan) this.heroGain.connect(this.heroPan).connect(this.master);
      else this.heroGain.connect(this.master);

      this.heroOsc1.start();
      this.heroOsc2.start();
      this.heroWhine.start();

      // Continuous tyre screech / gravel scrape
      this.skidPan = hasPan ? this.ctx.createStereoPanner() : null;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1920;
      this.skidFilter.Q.value = 5.4;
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
      const dur = 0.96;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(248, now + 0.44);
      osc.frequency.exponentialRampToValueAtTime(128, now + dur);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1040, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + dur);
      bp.Q.value = 1.9;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.3, now + 0.42);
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
    const speedNorm = Math.min(1.15, Math.max(0.08, params.speed / 82));
    const doppler = THREE.MathUtils.clamp(params.dopplerRatio, 0.58, 1.48);
    const freq = (108 + speedNorm * 230) * doppler;

    this.heroOsc1.frequency.setTargetAtTime(freq, now, 0.03);
    this.heroOsc2.frequency.setTargetAtTime(freq * 2.01, now, 0.03);
    this.heroWhine.frequency.setTargetAtTime(780 + speedNorm * 1350 * doppler, now, 0.04);

    const distAtt = THREE.MathUtils.clamp(22 / Math.max(8, params.distance), 0.0, 1.0);
    const targetVol = params.engineAlive ? 0.36 * distAtt * (0.35 + speedNorm * 0.65) : 0.0001;
    this.heroGain.gain.setTargetAtTime(targetVol, now, 0.04);
    if (this.heroPan) this.heroPan.pan.setTargetAtTime(THREE.MathUtils.clamp(params.pan, -0.95, 0.95), now, 0.03);

    if (this.skidGain && this.skidFilter) {
      this.skidFilter.frequency.setTargetAtTime(params.onGravel ? 560 : 1900, now, 0.05);
      this.skidFilter.Q.setTargetAtTime(params.onGravel ? 0.95 : 5.6, now, 0.05);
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

      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(124, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.56);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(1.0, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
      sub.connect(sg).connect(out);
      sub.start(now);
      sub.stop(now + 0.82);

      // Explosive carbon shatter + Armco boom
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3900, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 1.35);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.95, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      crunch.connect(lp).connect(cg).connect(out);
      crunch.start(now);
      crunch.stop(now + 1.6);

      // Subtle electrical headlight buzz / crackling embers fading into midnight silence
      const ring = this.ctx.createOscillator();
      ring.type = 'sawtooth';
      ring.frequency.setValueAtTime(120, now + 0.15);
      const rbp = this.ctx.createBiquadFilter();
      rbp.type = 'bandpass';
      rbp.frequency.value = 620;
      rbp.Q.value = 8;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.001, now + 0.15);
      rg.gain.linearRampToValueAtTime(0.08, now + 0.45);
      rg.gain.exponentialRampToValueAtTime(0.015, now + 4.4);
      ring.connect(rbp).connect(rg).connect(out);
      ring.start(now + 0.15);
      ring.stop(now + 4.5);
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

export function PrologueCrash3Francia({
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
      CIRCUITS_CALENDAR.find((c) => c.id === 'francia_24h') ?? CIRCUITS_CALENDAR[0];
    const biome = resolveTrackBiome(circuit, 'default');
    const rand = seededRand(1999);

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
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = isMobile ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();

    const fogHex = 0x070e1c;
    scene.background = new THREE.Color(fogHex);
    scene.fog = new THREE.FogExp2(fogHex, 0.011);

    const envTarget = generateBiomeHDRIEnv(renderer, biome, {
      flashbackMode: false,
      weather: 'nublado',
    });
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.56;

    const skyDome = createRaymarchedSkyDome(biome, 900);
    skyDome.update({
      time: 3.4,
      nightFactor: 1.0,
      weather: 'nublado',
      flashbackMode: false,
    });
    scene.add(skyDome.mesh);

    const baseCamPos = new THREE.Vector3(-2.6, 1.64, 9.25);
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 1000);
    camera.position.copy(baseCamPos);

    // 03:40 AM moonlight + cool cyan-blue endurance night atmosphere
    const hemi = new THREE.HemisphereLight(0x283e63, 0x0a0d16, 0.58);
    scene.add(hemi);

    const sunDir = new THREE.Vector3(...biome.sunDir).normalize();
    const keyLight = new THREE.DirectionalLight(0x9ec5fe, 0.65);
    keyLight.position.copy(sunDir).multiplyScalar(68);
    if (!isSw) {
      keyLight.castShadow = true;
      const smSize = isMobile ? 512 : 1024;
      keyLight.shadow.mapSize.set(smSize, smSize);
      keyLight.shadow.radius = 4.2;
      keyLight.shadow.camera.left = -38;
      keyLight.shadow.camera.right = 44;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.camera.near = 8;
      keyLight.shadow.camera.far = 140;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.52);
    rimLight.position.set(28, 14, -22);
    scene.add(rimLight);

    // Asphalt, kerbs, dark gravel runoff & midnight terrain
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
        posAttr.setY(i, Math.min(22, dist * 0.075 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 1.2));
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
        color: 0x3a434f,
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
        roughness: 0.76,
        metalness: 0.1,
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
        color: 0x45413a,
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
      roughness: 0.72,
    });
    [-trackWidth / 2 - 0.45, trackWidth / 2 + 0.45].forEach((kz) => {
      const k = new THREE.Mesh(kerbGeo, kerbMat);
      k.position.set(0, 0.02, kz);
      k.receiveShadow = true;
      scene.add(k);
    });

    // Concrete wall + corrugated Armco + I-beam posts
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 });
    const concreteWall = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 1.32, 0.65), wallMat);
    concreteWall.position.set(0, 0.66, -14.2);
    concreteWall.castShadow = !isSw;
    concreteWall.receiveShadow = true;
    scene.add(concreteWall);

    const armco = new THREE.Mesh(
      createArmcoWBeamGeometry(trackLen),
      new THREE.MeshStandardMaterial({
        map: createGalvanizedSteelTex(maxAniso),
        roughness: 0.4,
        metalness: 0.8,
      })
    );
    armco.position.set(0, 0.72, -13.84);
    armco.castShadow = !isSw;
    armco.receiveShadow = true;
    scene.add(armco);

    const armcoPostInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 1.15, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x2d3540, roughness: 0.56, metalness: 0.68 }),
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
      map: createWallScorchTex(HERO_LIVERY.accentColor),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const wallScorch = new THREE.Mesh(new THREE.PlaneGeometry(13, 0.65), scorchMat);
    wallScorch.position.set(0, 0.72, -13.72);
    scene.add(wallScorch);

    // Classic blue & yellow weathered 24H endurance hollow rubber tyre wall (-36 .. +36)
    const TYRE_COLS = 72;
    const tyreInst = new THREE.InstancedMesh(
      createHollowTyreGeometry(),
      new THREE.MeshStandardMaterial({
        map: createRubberTex(maxAniso),
        roughness: 0.9,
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
      const bandTint = ix % 2 === 0 ? 0x1e3a6e : 0x8a7228;
      for (let iy = 0; iy < 3; iy++) {
        const ty = 0.19 + iy * 0.37;
        const tz = -13.06 + (iy === 1 ? 0.04 : 0) + (rand() - 0.5) * 0.03;
        tyreBasePos.push({ x: tx, y: ty, z: tz });
        _dummy.position.set(tx, ty, tz);
        _dummy.rotation.set((rand() - 0.5) * 0.04, rand() * Math.PI * 2, (rand() - 0.5) * 0.04);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        tyreInst.setMatrixAt(ti, _dummy.matrix);
        _color.setHex(iy === 1 ? 0x181b21 : ix % 3 === 0 ? 0x22262f : bandTint);
        tyreInst.setColorAt(ti, _color);
        ti++;
      }
    }
    tyreInst.instanceMatrix.needsUpdate = true;
    if (tyreInst.instanceColor) tyreInst.instanceColor.needsUpdate = true;
    scene.add(tyreInst);

    // Tall 24H night floodlight gantries carving pools of crisp blue-white light
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1b2330, roughness: 0.4, metalness: 0.75 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xdbeafe,
      emissiveIntensity: 3.0,
      roughness: 0.12,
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

      const pt = new THREE.PointLight(0xcfe4ff, 48, 56, 1.4);
      pt.position.set(fx, 12.2, -11.2);
      scene.add(pt);
    });

    // Marshal safety hut with strobing amber beacon on the far right
    const hutGroup = new THREE.Group();
    hutGroup.position.set(22, 0, -17.5);
    const hutBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 2.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.65 })
    );
    hutBody.position.y = 1.1;
    hutGroup.add(hutBody);
    const hutGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.78, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0xfef3c7,
        emissiveIntensity: 0.7,
        roughness: 0.14,
      })
    );
    hutGlass.position.set(0, 1.6, 1.12);
    hutGroup.add(hutGlass);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 10), beaconMat);
    beacon.position.set(-1.25, 2.35, 0.85);
    hutGroup.add(beacon);
    const beaconPt = new THREE.PointLight(0xf59e0b, 14, 24, 1.5);
    beaconPt.position.set(-1.25, 2.5, 0.85);
    hutGroup.add(beaconPt);
    scene.add(hutGroup);

    // Foreground catch fence right in front of the track worker
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x293548, roughness: 0.45, metalness: 0.78 });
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
    mctx.strokeStyle = 'rgba(20,28,40,0.52)';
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

    // Tall midnight conifer forest silhouettes
    const treeCount = isMobile ? 54 : 96;
    const trunkGeo = new THREE.CylinderGeometry(0.19, 0.34, 3.4, 7);
    trunkGeo.translate(0, 1.7, 0);
    const canopyGeo = new THREE.ConeGeometry(2.3, 8.6, 9);
    canopyGeo.translate(0, 6.2, 0);
    const trunksInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x1e1917, roughness: 0.96 }),
      treeCount
    );
    const canopiesInst = new THREE.InstancedMesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
      treeCount
    );
    for (let i = 0; i < treeCount; i++) {
      const tx = -94 + rand() * 188;
      const tz = i < treeCount * 0.85 ? -19 - rand() * 54 : 14 + rand() * 38;
      const sc = 0.85 + rand() * 0.72;
      _dummy.position.set(tx, 0, tz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(sc, sc * (0.95 + rand() * 0.32), sc);
      _dummy.updateMatrix();
      trunksInst.setMatrixAt(i, _dummy.matrix);
      canopiesInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(biome.foliageHueBase + (rand() - 0.5) * 0.04, 0.25, 0.12 + rand() * 0.05);
      canopiesInst.setColorAt(i, _color);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    canopiesInst.instanceMatrix.needsUpdate = true;
    if (canopiesInst.instanceColor) canopiesInst.instanceColor.needsUpdate = true;
    scene.add(trunksInst, canopiesInst);

    // Build OUR OWN Endurance Hypercar / LMP prototypes
    const rivalHandle = buildVehicleByDiscipline('resistencia', RIVAL_LIVERY, 2);
    const rivalWrap = new THREE.Group();
    rivalWrap.add(rivalHandle.group);
    const rivalHL = createVolumetricHeadlightRig(0xe0f2fe, 22);
    rivalHL.setIntensity(1.45);
    rivalWrap.add(rivalHL.group);
    rivalWrap.rotation.y = Math.PI / 2;
    scene.add(rivalWrap);

    const heroHandle = buildVehicleByDiscipline('resistencia', HERO_LIVERY, 2);
    const heroWrap = new THREE.Group();
    heroWrap.add(heroHandle.group);
    const heroHL = createVolumetricHeadlightRig(0xe0f2fe, 24);
    heroHL.setIntensity(1.5);
    heroWrap.add(heroHL.group);

    // Real dynamic headlight beam illuminating debris, smoke, and barriers as #99 spins!
    const heroSpot = new THREE.SpotLight(0xdbeafe, 68, 46, Math.PI / 5.5, 0.55, 1.35);
    heroSpot.position.set(0, 0.58, 2.3);
    const heroSpotTarget = new THREE.Object3D();
    heroSpotTarget.position.set(0, 0.2, 22);
    heroWrap.add(heroSpot, heroSpotTarget);
    heroSpot.target = heroSpotTarget;

    // Blazing red rear LED light bar glow
    const tailGlow = new THREE.PointLight(0xff1e00, 0, 16, 1.6);
    scene.add(tailGlow);
    scene.add(heroWrap);

    const impactFlash = new THREE.PointLight(0xff9e3d, 0, 38, 1.4);
    scene.add(impactFlash);

    // GPU-instanced particle systems (sparks, smoke, flame, jagged carbon shards)
    const MAX_P = isMobile ? 120 : 250;
    const billowTex = createSoftBillowTex();
    const sparkInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.86, 0.095),
      new THREE.MeshBasicMaterial({
        map: createSparkStreakTex(),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      MAX_P
    );
    const smokeInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({
        map: billowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
      MAX_P
    );
    const flameInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: billowTex,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      MAX_P
    );
    const debrisInst = new THREE.InstancedMesh(
      createCarbonShardGeo(),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.62,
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

    const useComposer = !isMobile && !isSw;
    const cinematic = useComposer
      ? createCinematicComposer(renderer, scene, camera, width, height, false, {
          tint: [0.92, 0.98, 1.08],
          shadows: [0.85, 0.92, 1.08],
          saturation: 0.92,
          contrast: 1.16,
          exposure: 1.06,
          vignette: 0.42,
          grain: 0.064,
          bloomStrength: 0.34,
          bloomThreshold: 0.88,
        })
      : null;

    const audio = new Francia1999Audio(audioEnabled);

    // Fixed 120 Hz physics (Node-verified LMP99 trajectory: rear-first 283 km/h slam while headlights sweep across camera!)
    const FIXED_DT = 1 / 120;
    let physAcc = 0;

    let hx = -74;
    let hz = -0.3;
    let hy = 0;
    let hvx = 78; // 281+ km/h midnight straight scream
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
    let impactPtX = 0;
    let impactPtZ = -12.62;
    let snapTriggered = false;
    let rivalSoundFired = false;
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

    const camLookCur = new THREE.Vector3(-34, 1.0, -0.5);
    const camLookVel = new THREE.Vector3();
    let camFovCur = 48;
    let camFovVel = 0;
    let flinchEnergy = 0;
    let lastEmit = -1;
    let completeFired = false;

    const T_RIVAL_PASS_SND = 0.22;
    const T_HERO_START = 1.15;
    const T_SNAP_LOSS = 1.66;
    const T_CUT_BLACK = 6.35;
    const T_END = 6.9;

    const stepPhysics = (dt: number, t: number) => {
      if (t < T_HERO_START) return;

      const speed = Math.hypot(hvx, hvz);
      const onGravel = hz < -6.85;
      const groundY = onGravel ? -0.014 : 0;

      if (!snapTriggered && t >= T_SNAP_LOSS) {
        snapTriggered = true;
        hvz = -29.5; // violent midnight dirty-air snap
        hOmega = -3.45; // clockwise spin whips TAIL into the barrier while HEADLIGHTS sweep the lens!
        hRollVel = 3.1;
      }

      if (!impactTriggered) {
        if (snapTriggered) {
          hvx = Math.max(10, hvx - (onGravel ? 15.6 : 12.0) * dt);
          hvz -= Math.sign(hvz) * (onGravel ? 3.64 : 2.8) * dt;
          hOmega *= 1 - 0.35 * dt;
        }
        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        const gravelRumble = onGravel ? Math.sin(t * 64) * 0.008 - 0.008 : 0;
        const targetY = groundY + gravelRumble;
        hvy += ((targetY - hy) * 160 - hvy * 18) * dt;
        hy = Math.min(groundY + 0.01, Math.max(groundY - 0.025, hy + hvy * dt));

        const targetPitch = snapTriggered ? 0.045 : 0;
        const targetRoll = THREE.MathUtils.clamp(-hOmega * 0.048, -0.17, 0.17);
        hPitchVel += ((targetPitch - hPitch) * 62 - hPitchVel * 11) * dt;
        hRollVel += ((targetRoll - hRoll) * 54 - hRollVel * 10) * dt;
        hPitch += hPitchVel * dt;
        hRoll += hRollVel * dt;

        wheelAngle += (speed / 0.35) * (snapTriggered ? 0.15 : 1.0) * dt;

        const noseZ = hz + 2.44 * Math.cos(hYaw);
        const tailZ = hz - 2.24 * Math.cos(hYaw);
        const minZ = Math.min(noseZ, tailZ, hz - 0.9);
        if (minZ <= -12.62) {
          if (minZ < -12.74) hz += -12.74 - minZ;

          impactTriggered = true;
          impactTime = t;
          const tailHit = tailZ <= noseZ;
          impactPtX = tailHit ? hx - 2.24 * Math.sin(hYaw) : hx + 2.44 * Math.sin(hYaw);
          impactPtZ = Math.min(-12.58, tailHit ? tailZ : noseZ);
          engineAlive = false;
          flinchEnergy = 1.0;

          wallScorch.position.x = impactPtX + 2.4;

          hvz = -hvz * 0.18;
          hvx *= 0.44;
          hOmega = -4.5;
          hvy = 0; // zero upward float
          hy = groundY - 0.032;
          hPitchVel = -3.2;
          hRollVel = 3.8;
          damagedPitchRest = -0.065; // crushed rear droop
          damagedRollRest = 0.135; // collapsed left-rear corner

          // Detach rear-left wheel (index 2: slams straight into the barrier!)
          const wheelRef = heroHandle.wheelMeshes[2] ?? heroHandle.wheelMeshes[0];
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
              vx: Math.max(8, hvx * 0.55) + 5 + rand() * 5,
              vy: 5.5 + rand() * 2.8,
              vz: 5.8 + rand() * 5.0,
              rx: cloneWheel.rotation.x,
              ry: cloneWheel.rotation.y,
              rz: cloneWheel.rotation.z,
              rvx: 13 + rand() * 8,
              rvz: 6 + rand() * 6,
            };
          }

          for (let i = 0; i < tyreBasePos.length; i++) {
            const bp = tyreBasePos[i];
            if (Math.abs(bp.x - impactPtX) < 4.5 && rand() < 0.84) {
              scatteredTyres.push({
                idx: i,
                x: bp.x,
                y: bp.y,
                z: bp.z,
                vx: hvx * 0.25 + (rand() - 0.15) * 14,
                vy: 3.4 + rand() * 8.4,
                vz: 3.8 + rand() * 10.2,
                rx: 0,
                ry: rand() * Math.PI,
                rz: 0,
                rvx: (rand() - 0.5) * 14,
                rvy: (rand() - 0.5) * 12,
                rvz: (rand() - 0.5) * 14,
              });
            }
          }

          // Explosive night spark shower + carbon shatter + glowing ember plume
          for (let k = 0; k < (isMobile ? 24 : 50); k++) {
            spawnP(
              'debris',
              impactPtX + (rand() - 0.5) * 1.9,
              0.52 + rand() * 0.55,
              impactPtZ + 0.2,
              hvx * 0.45 + (rand() - 0.15) * 16,
              2.8 + rand() * 8.8,
              3.4 + rand() * 10.2,
              0.72 + rand() * 1.25,
              1.6 + rand() * 1.3,
              18,
              0.98
            );
          }
          for (let k = 0; k < (isMobile ? 52 : 115); k++) {
            const ang = (rand() - 0.5) * Math.PI * 1.15;
            const spd = 10 + rand() * 26;
            spawnP(
              'spark',
              impactPtX + (rand() - 0.5) * 1.5,
              0.55 + rand() * 0.55,
              impactPtZ + 0.15,
              Math.cos(ang) * spd * 0.8 + 4,
              3.4 + rand() * 10.5,
              Math.abs(Math.sin(ang)) * spd * 0.55 + 2.8,
              1.05 + rand() * 1.0,
              0.42 + rand() * 0.55,
              15,
              0.96
            );
          }
          for (let k = 0; k < (isMobile ? 22 : 42); k++) {
            spawnP(
              k % 3 === 0 ? 'flame' : 'smoke',
              impactPtX + (rand() - 0.5) * 2.2,
              0.58 + rand() * 0.72,
              impactPtZ + 0.25,
              (rand() - 0.2) * 7,
              2.4 + rand() * 5.8,
              (rand() - 0.1) * 5.0,
              2.0 + rand() * 1.9,
              k % 3 === 0 ? 0.7 + rand() * 0.6 : 2.3 + rand() * 1.5,
              -2.1,
              0.96
            );
          }

          _toCar.set(impactPtX, 0.8, impactPtZ).sub(camera.position).normalize();
          _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          audio.fireImpact(_toCar.dot(_camRight) * 1.4);
        }
      } else {
        const dragLin = 20.0;
        if (speed > 0.05) {
          const factor = Math.max(0, 1 - (dragLin * dt) / speed);
          hvx *= factor;
          hvz *= factor;
        } else {
          hvx = 0;
          hvz = 0;
        }
        hOmega *= Math.max(0, 1 - 3.0 * dt);
        hx += hvx * dt;
        hz += hvz * dt;
        hYaw += hOmega * dt;

        const noseZ = hz + 2.44 * Math.cos(hYaw);
        const tailZ = hz - 2.24 * Math.cos(hYaw);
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
        if (detachedWheel.y < dwGround + 0.35) {
          detachedWheel.y = dwGround + 0.35;
          detachedWheel.vy = Math.abs(detachedWheel.vy) > 0.5 ? -detachedWheel.vy * 0.45 : 0;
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
        time: elapsed + 3.4,
        nightFactor: 1.0,
        weather: 'nublado',
        flashbackMode: false,
        cameraPos: camera.position,
      });

      // Pulsing amber marshal beacon
      const beaconPulse = Math.sin(elapsed * 7.5) > 0.15 ? 2.4 : 0.2;
      beaconMat.emissiveIntensity = beaconPulse;
      beaconPt.intensity = beaconPulse * 7;

      // Rival #17 rockets past left->right illuminating the catch fence
      const r17x = -54 + elapsed * 92;
      rivalWrap.position.set(r17x, 0, -1.6);
      rivalHandle.wheelMeshes.forEach((w) => {
        w.rotation.x += dt * 58;
      });
      if (!rivalSoundFired && elapsed >= T_RIVAL_PASS_SND) {
        rivalSoundFired = true;
        audio.fireRivalPass();
      }

      // Fixed-step physics sub-stepping (120 Hz)
      physAcc += dt;
      while (physAcc >= FIXED_DT) {
        stepPhysics(FIXED_DT, elapsed);
        physAcc -= FIXED_DT;
      }

      heroWrap.position.set(hx, hy, hz);
      heroWrap.rotation.order = 'YXZ';
      heroWrap.rotation.set(hPitch, hYaw, hRoll);
      for (let i = 0; i < heroHandle.wheelMeshes.length; i++) {
        if (heroHandle.wheelMeshes[i].visible) heroHandle.wheelMeshes[i].rotation.x = wheelAngle;
      }

      // Flickering damaged survivor headlight beam cutting through midnight smoke!
      if (impactTriggered) {
        const flicker = Math.sin(elapsed * 37) * Math.cos(elapsed * 19) > -0.45 ? 1 : 0.18;
        heroSpot.intensity = 58 * flicker;
        heroHL.setIntensity(1.35 * flicker);
      } else {
        heroSpot.intensity = 72;
        heroHL.setIntensity(1.5);
      }

      const tailX = hx - 2.2 * Math.sin(hYaw);
      const tailZ = hz - 2.2 * Math.cos(hYaw);
      tailGlow.position.set(tailX, 0.72, tailZ);
      tailGlow.intensity = elapsed >= T_HERO_START ? (impactTriggered ? 18 : 30) : 0;

      // Particles: titanium skid sparks, gravel dust, post-impact smoke & embers
      const speedNow = Math.hypot(hvx, hvz);
      const onGravelNow = hz < -6.85;
      if (elapsed >= T_HERO_START && snapTriggered && !impactTriggered) {
        if (rand() < (isMobile ? 0.65 : 0.92)) {
          spawnP('spark', hx - 1.0 + (rand() - 0.5) * 1.2, 0.14, hz + (rand() - 0.5) * 1.0, -16 - rand() * 14, 1.2 + rand() * 3.6, (rand() - 0.5) * 5, 1.05, 0.28 + rand() * 0.22, 12, 0.97);
        }
        spawnP(
          onGravelNow ? 'gravel' : 'smoke',
          hx - 0.8 + (rand() - 0.5) * 1.5,
          0.22,
          hz + (rand() - 0.5) * 1.3,
          -6 - rand() * 10,
          onGravelNow ? 2.2 + rand() * 4.2 : 0.9 + rand() * 1.8,
          (rand() - 0.5) * 4 + (onGravelNow ? 2.4 : 0),
          onGravelNow ? 1.5 + rand() * 1.2 : 1.05 + rand() * 0.8,
          onGravelNow ? 0.95 + rand() * 0.45 : 0.85 + rand() * 0.4,
          onGravelNow ? 4.8 : -0.8,
          0.95
        );
      } else if (impactTriggered) {
        const postT = elapsed - impactTime;
        scorchMat.opacity = Math.min(0.92, postT * 1.45);
        impactFlash.position.set(impactPtX, 1.8, impactPtZ + 1.0);
        impactFlash.intensity = postT < 0.7 ? 95 * Math.exp(-postT * 4.5) : 14 * (0.75 + Math.sin(elapsed * 29) * 0.2);

        if (postT < 1.25 && speedNow > 2.5) {
          const tailTipX = hx - 2.0 * Math.sin(hYaw);
          const tailTipZ = hz - 2.0 * Math.cos(hYaw);
          spawnP('spark', tailTipX + (rand() - 0.5) * 0.7, 0.14, tailTipZ + (rand() - 0.5) * 0.7, -7 - rand() * 12, 1.6 + rand() * 4.2, 1.8 + rand() * 4.4, 0.95, 0.28 + rand() * 0.26, 15, 0.96);
          spawnP('gravel', hx + (rand() - 0.5) * 1.4, 0.12, hz + (rand() - 0.5) * 1.2, -4 - rand() * 8, 1.8 + rand() * 3.4, 1.0 + (rand() - 0.5) * 3.5, 1.2 + rand() * 1.0, 0.75 + rand() * 0.4, 5.4, 0.95);
        }
        if (rand() < (isMobile ? 0.52 : 0.9)) {
          const isEmber = rand() < 0.34;
          spawnP(
            isEmber ? 'flame' : 'smoke',
            hx + (rand() - 0.5) * 1.4,
            0.65 + rand() * 0.45,
            hz + (rand() - 0.5) * 0.9,
            1.0 + (rand() - 0.5) * 2.0,
            2.2 + rand() * 3.0,
            (rand() - 0.5) * 1.5,
            isEmber ? 0.95 + rand() * 0.8 : 1.9 + rand() * 1.4,
            isEmber ? 0.55 + rand() * 0.35 : 2.3 + rand() * 1.3,
            -2.0,
            0.985
          );
        }
      }

      // Live stereo-panned V8/V10 scream + Doppler telemetry
      _worldPos.set(hx, 0.8, hz);
      const carDist = _worldPos.distanceTo(camera.position);
      const closingRate = (prevCarDist - carDist) / Math.max(0.008, dt);
      prevCarDist = carDist;
      const dopplerRatio = 343 / Math.max(200, 343 - THREE.MathUtils.clamp(closingRate, -110, 110));
      _toCar.copy(_worldPos).sub(camera.position).normalize();
      _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      audio.updateHeroTelemetry({
        speed: speedNow,
        pan: _toCar.dot(_camRight) * 1.35,
        distance: carDist,
        dopplerRatio,
        skidLevel: snapTriggered && !impactTriggered ? 1.0 : impactTriggered && speedNow > 4 ? 0.5 : 0,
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
          _dummy.scale.set(Math.max(0.24, (1 - f) * 1.95 * p.scale), 0.75 + (1 - f) * 0.35, 1);
          _dummy.updateMatrix();
          sparkInst.setMatrixAt(spC, _dummy.matrix);
          _color.setHex(f < 0.35 ? 0xe0f7ff : 0xff922b);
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
          _color.set(i % 3 === 0 ? HERO_LIVERY.accentColor : i % 3 === 1 ? '#cbd5e1' : '#0f172a');
          debrisInst.setColorAt(dbC, _color);
          dbC++;
        } else if (p.kind === 'flame') {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 1.3);
          _dummy.scale.setScalar(Math.max(0.16, p.scale * (1.28 - f * 0.56)));
          _dummy.updateMatrix();
          flameInst.setMatrixAt(flC, _dummy.matrix);
          _color.setHex(f < 0.3 ? 0xfff3b0 : f < 0.65 ? 0xff7014 : 0x7f1d1d);
          flameInst.setColorAt(flC, _color);
          flC++;
        } else {
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 0.6);
          _dummy.scale.setScalar(Math.max(0.18, p.scale * (0.75 + f * 2.2)));
          _dummy.updateMatrix();
          smokeInst.setMatrixAt(smC, _dummy.matrix);
          _color.setHex(p.kind === 'gravel' ? 0x5c554d : f < 0.25 ? 0x3b4454 : 0x161c26);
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

      // Handheld Track-Worker Camera in midnight darkness: stumbles back, momentarily loses car in sparks/dark, hunts zoom onto survivor headlight beam!
      flinchEnergy = Math.max(0, flinchEnergy - dt * 1.85);
      const breathX = Math.sin(elapsed * 1.35) * 0.055 + Math.sin(elapsed * 5.7) * 0.015;
      const breathY = Math.cos(elapsed * 1.05) * 0.042 + Math.sin(elapsed * 4.8) * 0.013;
      const joltX = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.72 : 0;
      const joltY = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.56 : 0;
      const joltRoll = flinchEnergy > 0.01 ? (rand() - 0.5) * flinchEnergy * 0.16 : 0;

      const stepBack = impactTriggered ? Math.min(2.4, (elapsed - impactTime) * 0.8) : 0;
      camera.position.set(
        baseCamPos.x + stepBack + breathX + joltX,
        baseCamPos.y + breathY + joltY - (flinchEnergy > 0.45 ? 0.24 : 0),
        baseCamPos.z + (impactTriggered ? -0.35 : 0)
      );

      let goalX = -32;
      let goalY = 1.0;
      let goalZ = -0.8;
      let goalFov = 48;

      if (elapsed < 0.88) {
        goalX = THREE.MathUtils.clamp(r17x - 10, -40, 26);
        goalZ = -1.6;
      } else if (elapsed < T_HERO_START + 0.18) {
        goalX = -48;
        goalZ = -0.6;
        goalFov = 46;
      } else if (!impactTriggered) {
        goalX = THREE.MathUtils.clamp(hx - hvx * 0.09, -46, 20);
        goalZ = THREE.MathUtils.lerp(-0.6, hz, 0.72);
        goalFov = snapTriggered ? 39 : 44;
      } else {
        const postT = elapsed - impactTime;
        if (postT < 0.32) {
          goalX = impactPtX - 2.0;
          goalY = 0.28;
          goalZ = impactPtZ + 1.8;
          goalFov = 52;
        } else if (postT < 1.65) {
          goalX = hx;
          goalY = 0.85;
          goalZ = hz;
          goalFov = 28;
        } else if (postT < 2.45) {
          goalX = hx;
          goalY = 0.9;
          goalZ = hz;
          goalFov = 36;
        } else {
          goalX = hx;
          goalY = 0.95;
          goalZ = hz;
          goalFov = 26;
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
