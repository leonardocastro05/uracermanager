import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CIRCUITS_CALENDAR } from '../data/gameData';
import { detectSoftwareGl, disposeObject3D, afterDraw } from '../three/f1Builder';
import {
  createAsphaltPBRSet,
  createCarContactAOShadow,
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
import { CarLivery, DisciplineId } from '../types';

export interface PrologueCrashPhaseEvent {
  elapsed: number;
  impacted: boolean;
  cuttingOut: boolean;
  audioActive: boolean;
}

interface CrashProfile {
  circuitId: string;
  weather: 'soleado' | 'nublado' | 'lluvia';
  nightFactor: number;
  flashback: boolean;
  playerLivery: CarLivery;
  rivals: CarLivery[];
  grain: number;
  vignette: number;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  engineFreqBase: number;
  engineFormant: number;
  isFlameCrash: boolean;
  isWetCrash: boolean;
  isNightCrash: boolean;
  hasTyreBlueYellow: boolean;
}

const CRASH_PROFILES: Record<DisciplineId, CrashProfile> = {
  monoplazas: {
    circuitId: 'italia',
    weather: 'soleado',
    nightFactor: 0.28,
    flashback: true,
    playerLivery: {
      primaryColor: '#d90400',
      secondaryColor: '#14141c',
      accentColor: '#ffdd50',
      number: '27',
      finish: 'brillo',
    },
    rivals: [
      {
        primaryColor: '#f8fafc',
        secondaryColor: '#b91c1c',
        accentColor: '#f8fafc',
        number: '1',
        finish: 'brillo',
      },
      {
        primaryColor: '#111827',
        secondaryColor: '#d4af37',
        accentColor: '#facc15',
        number: '12',
        finish: 'brillo',
      },
    ],
    grain: 0.068,
    vignette: 0.34,
    exposure: 0.98,
    bloomStrength: 0.26,
    bloomThreshold: 1.02,
    engineFreqBase: 265,
    engineFormant: 1180,
    isFlameCrash: true,
    isWetCrash: false,
    isNightCrash: false,
    hasTyreBlueYellow: false,
  },
  gt: {
    circuitId: 'alemania_estadio',
    weather: 'lluvia',
    nightFactor: 0.22,
    flashback: false,
    playerLivery: {
      primaryColor: '#1d4ed8',
      secondaryColor: '#f8fafc',
      accentColor: '#facc15',
      number: '94',
      finish: 'brillo',
    },
    rivals: [
      {
        primaryColor: '#dc2626',
        secondaryColor: '#f8fafc',
        accentColor: '#111827',
        number: '8',
        finish: 'brillo',
      },
      {
        primaryColor: '#cbd5e1',
        secondaryColor: '#0f172a',
        accentColor: '#e11d48',
        number: '14',
        finish: 'brillo',
      },
    ],
    grain: 0.056,
    vignette: 0.36,
    exposure: 1.02,
    bloomStrength: 0.24,
    bloomThreshold: 1.05,
    engineFreqBase: 145,
    engineFormant: 620,
    isFlameCrash: false,
    isWetCrash: true,
    isNightCrash: false,
    hasTyreBlueYellow: false,
  },
  resistencia: {
    circuitId: 'francia_24h',
    weather: 'nublado',
    nightFactor: 1.0,
    flashback: false,
    playerLivery: {
      primaryColor: '#e2e8f0',
      secondaryColor: '#0f172a',
      accentColor: '#00f7ff',
      number: '99',
      finish: 'brillo',
    },
    rivals: [
      {
        primaryColor: '#1e293b',
        secondaryColor: '#e2e8f0',
        accentColor: '#ef4444',
        number: '17',
        finish: 'brillo',
      },
      {
        primaryColor: '#991b1b',
        secondaryColor: '#f8fafc',
        accentColor: '#facc15',
        number: '2',
        finish: 'brillo',
      },
    ],
    grain: 0.062,
    vignette: 0.42,
    exposure: 1.06,
    bloomStrength: 0.34,
    bloomThreshold: 0.88,
    engineFreqBase: 195,
    engineFormant: 860,
    isFlameCrash: false,
    isWetCrash: false,
    isNightCrash: true,
    hasTyreBlueYellow: true,
  },
};

// Reusable math scratch objects (zero GC per frame)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _lookTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

function attachUv1ForAO(geo: THREE.BufferGeometry): void {
  const uv = geo.getAttribute('uv');
  if (uv && !geo.getAttribute('uv1')) {
    geo.setAttribute('uv1', uv.clone());
  }
}

/** Smooth hollow sculpted racing tyre profile (replaces solid plastic cylinders). */
function createHollowTyreGeometry(): THREE.BufferGeometry {
  // Lathe revolves around Y axis -> produces a real hollow rubber tyre laying flat
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.24, -0.175),
    new THREE.Vector2(0.32, -0.185),
    new THREE.Vector2(0.41, -0.172),
    new THREE.Vector2(0.455, -0.13),
    new THREE.Vector2(0.468, -0.06),
    new THREE.Vector2(0.47, 0.0),
    new THREE.Vector2(0.468, 0.06),
    new THREE.Vector2(0.455, 0.13),
    new THREE.Vector2(0.41, 0.172),
    new THREE.Vector2(0.32, 0.185),
    new THREE.Vector2(0.24, 0.175),
    new THREE.Vector2(0.225, 0.12),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.225, -0.12),
    new THREE.Vector2(0.24, -0.175),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/** Corrugated double-wave W-beam Armco steel guardrail geometry. */
function createArmcoWBeamGeometry(length: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfT = 0.022;
  // Iconic W-section profile extruded along X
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
  // Extrude runs along +Z; rotate so it spans along X from -length/2 to +length/2
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Weathered matte rubber tyre tread & sidewall texture (neutral dark base so band tints look real, not plastic). */
function createRubberTyreTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4d8de';
  ctx.fillRect(0, 0, 256, 128);

  // Circumferential tread grooves & subtle rubber dust
  ctx.fillStyle = '#8b919a';
  [38, 52, 74, 88].forEach((y) => {
    ctx.fillRect(0, y, 256, 4);
  });
  ctx.strokeStyle = 'rgba(40, 44, 52, 0.42)';
  ctx.lineWidth = 2;
  for (let x = -16; x < 272; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 12, 102);
    ctx.stroke();
  }
  // Scuff noise
  for (let i = 0; i < 650; i++) {
    const px = (Math.sin(i * 12.989) * 43758.5 % 1 + 1) % 1;
    const py = (Math.sin(i * 78.233) * 19234.1 % 1 + 1) % 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30,30,35,0.22)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(px * 256, py * 128, 3, 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const rc = document.createElement('canvas');
  rc.width = 128;
  rc.height = 64;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#e5e5e5';
  rctx.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 240; i++) {
    const px = (Math.sin(i * 39.3) * 9134.5 % 1 + 1) % 1;
    const py = (Math.sin(i * 17.7) * 5123.3 % 1 + 1) % 1;
    rctx.fillStyle = 'rgba(185,185,185,0.5)';
    rctx.fillRect(px * 128, py * 64, 4, 3);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

/** Brushed galvanized steel texture with weathering streaks for the Armco guardrail. */
function createGalvanizedSteelTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 64);
  for (let y = 0; y < 64; y++) {
    const shade = 142 + Math.sin(y * 0.45) * 14 + Math.cos(y * 1.9) * 8;
    ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const px = (Math.sin(i * 91.7) * 43758.5 % 1 + 1) % 1;
    const py = (Math.sin(i * 23.1) * 12731.7 % 1 + 1) % 1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(60, 52, 42, 0.25)' : 'rgba(235, 240, 245, 0.16)';
    ctx.fillRect(px * 256, py * 64, 8 + (i % 12), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

/** Soft organic radial cloud/smoke/fire puff sprite texture (zero faceted polygons!). */
function createSoftBillowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Layer several offset soft radial puffs for authentic turbulent smoke/flame shape
  const lobes: [number, number, number, number][] = [
    [64, 64, 54, 0.68],
    [48, 56, 36, 0.45],
    [82, 58, 34, 0.42],
    [60, 44, 32, 0.36],
    [72, 78, 34, 0.38],
  ];
  lobes.forEach(([lx, ly, lr, la]) => {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
    g.addColorStop(0.0, `rgba(255,255,255,${la})`);
    g.addColorStop(0.42, `rgba(255,255,255,${la * 0.55})`);
    g.addColorStop(0.75, `rgba(255,255,255,${la * 0.18})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tapered streak sprite texture for razor-sharp glowing metal friction sparks. */
function createSparkStreakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 8, 64, 8);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,235,180,0.85)');
  g.addColorStop(0.88, 'rgba(255,255,255,1)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 8, 30, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Thin irregular jagged carbon/composite debris shard geometry (no boxes/bricks!). */
function createCarbonShardGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.18, 0.0, -0.09,
    0.22, 0.03, -0.04,
    0.04, -0.02, 0.16,
    -0.18, 0.0, -0.09,
    0.04, -0.02, 0.16,
    -0.08, 0.04, 0.08,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

/** Organic displaced tree/bush geometry so silhouettes look natural instead of low-poly dodecahedrons. */
function createOrganicCanopyGeometry(radius: number, detail: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wave =
      Math.sin(x * 1.4 + seed) * Math.cos(z * 1.2 + seed * 0.7) * 0.16 +
      Math.sin(y * 1.8 - seed * 0.4) * 0.09;
    const s = 1 + wave;
    pos.setXYZ(i, x * s, y * (0.92 + wave * 0.5), z * s);
  }
  g.computeVertexNormals();
  return g;
}

/** Scorched rubber + paint transfer smear texture applied dynamically along the wall friction zone. */
function createWallScorchTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 64);

  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.0, 'rgba(12,12,15,0)');
  g.addColorStop(0.18, 'rgba(14,14,18,0.85)');
  g.addColorStop(0.65, 'rgba(10,10,12,0.92)');
  g.addColorStop(1.0, 'rgba(12,12,15,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 14, 512, 36);

  // Subtle horizontal metallic scrape lines + livery paint transfer streak
  for (let i = 0; i < 18; i++) {
    const sy = 16 + (i * 2.1);
    ctx.strokeStyle = i % 5 === 0 ? accentHex : i % 2 === 0 ? 'rgba(220,226,235,0.45)' : 'rgba(18,18,22,0.75)';
    ctx.globalAlpha = i % 5 === 0 ? 0.45 : 0.6;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(40 + (i % 7) * 14, sy);
    ctx.lineTo(440 - (i % 5) * 18, sy + Math.sin(i) * 2.5);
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
  active: boolean;
}

class CrashAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private disposed = false;

  constructor(private enabled: boolean, private profile: CrashProfile) {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Shared procedural noise buffer (combustion grit, tyre screech, gravel, impact crunch)
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Soft wind/ambient bed
      const amb = this.ctx.createBufferSource();
      amb.buffer = this.noiseBuf;
      amb.loop = true;
      const ambFilt = this.ctx.createBiquadFilter();
      ambFilt.type = 'lowpass';
      ambFilt.frequency.value = profile.isWetCrash ? 950 : 340;
      const ambGain = this.ctx.createGain();
      ambGain.gain.value = profile.isWetCrash ? 0.16 : 0.06;
      amb.connect(ambFilt).connect(ambGain).connect(this.masterGain);
      amb.start();
    } catch {
      this.ctx = null;
    }
  }

  public isActive(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public triggerDopplerPass(volume = 0.55, pitchScale = 1.0, duration = 0.95): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = this.profile.engineFreqBase * pitchScale;
      osc.frequency.setValueAtTime(base * 1.48, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + duration * 0.42);
      osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + duration);

      // Combustion noise grit layered with engine pitch
      const grit = this.ctx.createBufferSource();
      grit.buffer = this.noiseBuf;
      grit.loop = true;
      const gritBand = this.ctx.createBiquadFilter();
      gritBand.type = 'bandpass';
      gritBand.Q.value = 2.6;
      gritBand.frequency.setValueAtTime(this.profile.engineFormant * 1.35 * pitchScale, now);
      gritBand.frequency.exponentialRampToValueAtTime(
        this.profile.engineFormant * 0.58 * pitchScale,
        now + duration
      );

      const toneFilt = this.ctx.createBiquadFilter();
      toneFilt.type = 'bandpass';
      toneFilt.Q.value = 1.8;
      toneFilt.frequency.setValueAtTime(base * 3.1, now);
      toneFilt.frequency.exponentialRampToValueAtTime(base * 1.4, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(volume * 0.34, now + duration * 0.38);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      const gritGain = this.ctx.createGain();
      gritGain.gain.value = 0.55;

      osc.connect(toneFilt).connect(gain).connect(this.masterGain);
      grit.connect(gritBand).connect(gritGain).connect(gain);

      osc.start(now);
      grit.start(now);
      osc.stop(now + duration + 0.05);
      grit.stop(now + duration + 0.05);
    } catch {
      // Audio scheduling ignored safely
    }
  }

  public triggerScreechAndSkid(duration = 0.9): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(this.profile.isWetCrash ? 1200 : 1950, now);
      bp.frequency.linearRampToValueAtTime(this.profile.isWetCrash ? 650 : 1120, now + duration);
      bp.Q.value = this.profile.isWetCrash ? 1.1 : 6.5;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(this.profile.isWetCrash ? 0.24 : 0.16, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(bp).connect(g).connect(this.masterGain);
      src.start(now);
      src.stop(now + duration + 0.05);
    } catch {
      // Ignored safely
    }
  }

  public triggerImpactBoom(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuf || this.disposed) return;
    try {
      const now = this.ctx.currentTime;

      // Sub-bass barrier thud
      const sub = this.ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(118, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.95, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      sub.connect(subGain).connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.7);

      // Metallic crunch + tyre burst noise
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, now);
      lp.frequency.exponentialRampToValueAtTime(260, now + 1.1);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.85, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      crunch.connect(lp).connect(cg).connect(this.masterGain);
      crunch.start(now);
      crunch.stop(now + 1.4);

      // Subtle fire whoosh on 1986 crash or rain splash on 1994
      const hiss = this.ctx.createBufferSource();
      hiss.buffer = this.noiseBuf;
      hiss.loop = true;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(this.profile.isFlameCrash ? 480 : 1200, now);
      hp.Q.value = 0.8;
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(0.001, now);
      hg.gain.linearRampToValueAtTime(this.profile.isFlameCrash ? 0.34 : 0.14, now + 0.25);
      hg.gain.exponentialRampToValueAtTime(0.015, now + 3.2);
      hiss.connect(hp).connect(hg).connect(this.masterGain);
      hiss.start(now);
      hiss.stop(now + 3.4);
    } catch {
      // Ignored safely
    }
  }

  public dispose(): void {
    this.disposed = true;
    try {
      if (this.ctx) {
        void this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } catch {
      // Ignored safely
    }
  }
}

export function PrologueCrash3D({
  discipline = 'monoplazas',
  audioEnabled = true,
  onPhaseChange,
  onComplete,
}: {
  discipline?: DisciplineId;
  audioEnabled?: boolean;
  onPhaseChange?: (evt: PrologueCrashPhaseEvent) => void;
  onComplete?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSw = detectSoftwareGl();
    const profile = CRASH_PROFILES[discipline] ?? CRASH_PROFILES.monoplazas;
    const circuit =
      CIRCUITS_CALENDAR.find((c) => c.id === profile.circuitId) ?? CIRCUITS_CALENDAR[0];
    const biome = resolveTrackBiome(circuit, 'default');
    const rand = seededRand(discipline === 'monoplazas' ? 1986 : discipline === 'gt' ? 1994 : 1999);

    const width = Math.max(container.clientWidth || window.innerWidth, 320);
    const height = Math.max(container.clientHeight || window.innerHeight, 240);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSw,
        powerPreference: isSw ? 'low-power' : 'high-performance',
      });
    } catch {
      onCompleteRef.current?.();
      return;
    }

    renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = profile.exposure;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = isSw ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();

    const fogHex = profile.isNightCrash
      ? 0x0b1220
      : profile.isWetCrash
        ? 0x4b5b6c
        : 0x73462d;
    scene.background = new THREE.Color(fogHex);
    scene.fog = new THREE.FogExp2(
      fogHex,
      profile.isNightCrash ? 0.011 : profile.isWetCrash ? 0.012 : 0.0068
    );

    // 1. HDRI biome environment map for crisp metallic-flake clearcoat reflections
    const envTarget = generateBiomeHDRIEnv(renderer, biome, {
      flashbackMode: profile.flashback,
      weather: profile.weather,
    });
    scene.environment = envTarget.texture;
    scene.environmentIntensity = profile.isNightCrash ? 0.52 : profile.isWetCrash ? 0.72 : 0.78;

    // 2. Raymarched volumetric cloud sky dome (weather + time-of-day + stars)
    const skyDome = createRaymarchedSkyDome(biome, 900);
    skyDome.update({
      time: 12,
      nightFactor: profile.nightFactor,
      weather: profile.weather,
      flashbackMode: profile.flashback,
    });
    scene.add(skyDome.mesh);

    // 3. Handheld external track-worker camera (standing behind the catch fence looking diagonally up-track)
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.15, 1100);
    const baseWorkerPos = new THREE.Vector3(-4.2, 1.66, 8.6);
    camera.position.copy(baseWorkerPos);
    camera.lookAt(-26, 1.0, 0.8);

    // 4. Balanced soft-shadow lighting rig
    const hemi = new THREE.HemisphereLight(
      profile.isNightCrash ? 0x263858 : profile.isWetCrash ? 0x9ab0c7 : 0xffcfa0,
      profile.isNightCrash ? 0x0a0d14 : 0x3b2d22,
      profile.isNightCrash ? 0.52 : profile.isWetCrash ? 0.78 : 0.68
    );
    scene.add(hemi);

    const sunDir = new THREE.Vector3(...biome.sunDir).normalize();
    const keyLight = new THREE.DirectionalLight(
      profile.isNightCrash ? 0x9ec5fe : profile.isWetCrash ? 0xcfdce9 : 0xffb36c,
      profile.isNightCrash ? 0.62 : profile.isWetCrash ? 1.1 : 1.95
    );
    keyLight.position.copy(sunDir).multiplyScalar(65);
    if (!isSw) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.radius = 5.0;
      keyLight.shadow.camera.left = -40;
      keyLight.shadow.camera.right = 40;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 140;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      profile.isNightCrash ? 0x38bdf8 : profile.isWetCrash ? 0x93c5fd : 0xff9a52,
      profile.isNightCrash ? 0.48 : 0.42
    );
    rimLight.position.set(25, 16, -24);
    scene.add(rimLight);

    // 5. High-detail procedural PBR track, kerbs, gravel trap & rolling terrain
    const asphaltPBR = createAsphaltPBRSet(biome, 'default', maxAniso);
    const kerbPBR = createKerbPBRSet(biome, maxAniso);
    const terrainPBR = createTerrainPBRSet(biome, 'default', maxAniso);

    // Repeat proportionally to world meters so micro-noise stays crisp and unstretched
    [asphaltPBR.map, asphaltPBR.normalMap, asphaltPBR.roughnessMap, asphaltPBR.aoMap].forEach((t) => {
      t.repeat.set(1, 16);
      t.needsUpdate = true;
    });
    [kerbPBR.map, kerbPBR.normalMap, kerbPBR.roughnessMap, kerbPBR.aoMap].forEach((t) => {
      t.repeat.set(1, 34);
      t.needsUpdate = true;
    });
    [terrainPBR.map, terrainPBR.normalMap, terrainPBR.roughnessMap, terrainPBR.aoMap].forEach((t) => {
      t.repeat.set(22, 22);
      t.needsUpdate = true;
    });

    // Wide horizon terrain extending 560m
    const terrainGeo = new THREE.PlaneGeometry(560, 560, 64, 64);
    terrainGeo.rotateX(-Math.PI / 2);
    // Gentle rolling hills away from the track corridor (z in [-22, 22] stays flat!)
    const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const distTrack = Math.max(0, Math.abs(z) - 22);
      if (distTrack > 0) {
        const ridge =
          Math.sin(x * 0.025) * Math.cos(z * 0.03) * 1.4 +
          Math.sin(x * 0.06 + z * 0.04) * 0.6;
        posAttr.setY(i, Math.min(28, distTrack * 0.085 + ridge * Math.min(1, distTrack * 0.04)));
      }
    }
    terrainGeo.computeVertexNormals();
    attachUv1ForAO(terrainGeo);

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        map: terrainPBR.map,
        normalMap: terrainPBR.normalMap,
        roughnessMap: terrainPBR.roughnessMap,
        aoMap: terrainPBR.aoMap,
        aoMapIntensity: 0.72,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    terrainMesh.position.y = -0.06;
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Track asphalt straight (runs along X from -160 to +160, rotated so U runs across width, V along track)
    const trackLen = 320;
    const trackWidth = 13.5;
    const roadGeo = new THREE.PlaneGeometry(trackWidth, trackLen, 16, 120);
    roadGeo.rotateX(-Math.PI / 2);
    roadGeo.rotateY(Math.PI / 2);
    attachUv1ForAO(roadGeo);

    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltPBR.map,
      normalMap: asphaltPBR.normalMap,
      normalScale: new THREE.Vector2(profile.isWetCrash ? 0.55 : 1.05, profile.isWetCrash ? 0.55 : 1.05),
      roughnessMap: asphaltPBR.roughnessMap,
      aoMap: asphaltPBR.aoMap,
      aoMapIntensity: 0.85,
      roughness: profile.isWetCrash ? 0.34 : 0.88,
      metalness: profile.isWetCrash ? 0.28 : 0.04,
      envMapIntensity: profile.isWetCrash ? 1.55 : 0.85,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.receiveShadow = true;
    road.position.set(0, 0.0, 0);
    scene.add(road);

    // Subtle procedural skid marks painted into the gravel approach before impact
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090a0f,
      transparent: true,
      opacity: profile.isWetCrash ? 0.38 : 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    [-0.78, 0.78].forEach((offsetZ) => {
      const skid = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.26), skidMat);
      skid.rotation.x = -Math.PI / 2;
      skid.rotation.z = -0.26;
      skid.position.set(-10.5, 0.02, -3.2 + offsetZ);
      scene.add(skid);
    });

    // Gravel runoff trap on the far (crash) side z = -6.75 .. -13.5
    const gravelGeo = new THREE.PlaneGeometry(trackLen, 7.6, 16, 4);
    gravelGeo.rotateX(-Math.PI / 2);
    attachUv1ForAO(gravelGeo);
    const gravelMat = new THREE.MeshStandardMaterial({
      color: biome.gravelColor,
      normalMap: terrainPBR.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.98,
      metalness: 0.01,
    });
    const gravel = new THREE.Mesh(gravelGeo, gravelMat);
    gravel.position.set(0, -0.015, -10.55);
    gravel.receiveShadow = true;
    scene.add(gravel);

    // Concrete/painted kerbs on both edges of the track
    const kerbGeo = new THREE.BoxGeometry(1.15, 0.14, trackLen);
    kerbGeo.rotateY(Math.PI / 2);
    attachUv1ForAO(kerbGeo);
    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbPBR.map,
      normalMap: kerbPBR.normalMap,
      roughnessMap: kerbPBR.roughnessMap,
      aoMap: kerbPBR.aoMap,
      aoMapIntensity: 0.7,
      roughness: profile.isWetCrash ? 0.36 : 0.78,
      metalness: 0.06,
    });
    [-trackWidth / 2 - 0.45, trackWidth / 2 + 0.45].forEach((kz) => {
      const k = new THREE.Mesh(kerbGeo, kerbMat);
      k.position.set(0, 0.02, kz);
      k.receiveShadow = true;
      scene.add(k);
    });

    // Concrete crash wall + real corrugated W-beam Armco steel guardrail + I-beam posts behind the tyre barrier
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x676f79,
      normalMap: terrainPBR.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.9,
      metalness: 0.06,
    });
    const concreteWall = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 1.32, 0.65), wallMat);
    concreteWall.position.set(0, 0.66, -14.2);
    concreteWall.castShadow = !isSw;
    concreteWall.receiveShadow = true;
    scene.add(concreteWall);

    const armcoSteelTex = createGalvanizedSteelTexture(maxAniso);
    const railMat = new THREE.MeshStandardMaterial({
      map: armcoSteelTex,
      roughness: 0.44,
      metalness: 0.78,
    });
    const armcoBeam = new THREE.Mesh(createArmcoWBeamGeometry(trackLen), railMat);
    armcoBeam.position.set(0, 0.72, -13.84);
    armcoBeam.castShadow = !isSw;
    armcoBeam.receiveShadow = true;
    scene.add(armcoBeam);

    // Steel I-beam posts supporting the corrugated Armco rail
    const armcoPostGeo = new THREE.BoxGeometry(0.11, 1.15, 0.14);
    const armcoPostInst = new THREE.InstancedMesh(
      armcoPostGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.56, metalness: 0.68 }),
      68
    );
    for (let i = 0; i < 68; i++) {
      _dummy.position.set(-100 + i * 3.0, 0.58, -13.9);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      armcoPostInst.setMatrixAt(i, _dummy.matrix);
    }
    armcoPostInst.instanceMatrix.needsUpdate = true;
    scene.add(armcoPostInst);

    // Dynamic scorched rubber + paint-transfer smear revealed along the barrier at impact/scrape
    const scorchMat = new THREE.MeshBasicMaterial({
      map: createWallScorchTexture(profile.playerLivery.primaryColor),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const wallScorchMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 0.62), scorchMat);
    wallScorchMesh.position.set(5.4, 0.72, -13.73);
    scene.add(wallScorchMesh);

    // 6. GPU-Instanced sculpted HOLLOW rubber tyre barrier (weathered tread/sidewall, no plastic solid cylinders!)
    const tyreOuterGeo = createHollowTyreGeometry();
    const rubberTex = createRubberTyreTexture(maxAniso);
    const tyreMat = new THREE.MeshStandardMaterial({
      map: rubberTex.map,
      roughnessMap: rubberTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      color: 0xffffff,
    });
    const tyreCountPerRow = 48;
    const tyreRows = 3;
    const totalTyres = tyreCountPerRow * tyreRows;
    const tyreInst = new THREE.InstancedMesh(tyreOuterGeo, tyreMat, totalTyres);
    tyreInst.castShadow = !isSw;
    tyreInst.receiveShadow = true;
    tyreInst.frustumCulled = false;

    const tyreBasePos: { x: number; y: number; z: number }[] = [];
    const scatteredTyres: ScatteredTyre[] = [];
    const scatterCandidates: number[] = [];

    // Muted weathered barrier rubber/tarp colors (never glossy plastic LEGO colors)
    const rubberDark = 0x1a1c21;
    const rubberMid = 0x24262c;
    const bandA = profile.hasTyreBlueYellow ? 0x233863 : 0x5c2020;
    const bandB = profile.hasTyreBlueYellow ? 0x7d6b2d : 0x8b8e93;

    let ti = 0;
    for (let ix = 0; ix < tyreCountPerRow; ix++) {
      const tx = -24 + ix * 1.02;
      const strapTint = ix % 2 === 0 ? bandA : bandB;
      for (let iy = 0; iy < tyreRows; iy++) {
        const ty = 0.19 + iy * 0.37;
        const tz = -13.06 + (iy === 1 ? 0.045 : 0) + (rand() - 0.5) * 0.03;
        tyreBasePos.push({ x: tx, y: ty, z: tz });
        _dummy.position.set(tx, ty, tz);
        _dummy.rotation.set((rand() - 0.5) * 0.04, rand() * Math.PI * 2, (rand() - 0.5) * 0.04);
        _dummy.scale.set(0.97 + rand() * 0.06, 0.96 + rand() * 0.08, 0.97 + rand() * 0.06);
        _dummy.updateMatrix();
        tyreInst.setMatrixAt(ti, _dummy.matrix);
        // Only outer stacked faces carry subtle weathered safety tint; middle stays raw dark vulcanized rubber
        _color.setHex(iy === 1 ? rubberDark : ix % 3 === 0 ? rubberMid : strapTint);
        tyreInst.setColorAt(ti, _color);

        if (tx > -1.2 && tx < 8.2) {
          scatterCandidates.push(ti);
        }
        ti++;
      }
    }
    tyreInst.instanceMatrix.needsUpdate = true;
    if (tyreInst.instanceColor) tyreInst.instanceColor.needsUpdate = true;
    scene.add(tyreInst);

    // 7. FOREGROUND Catch Fence right in front of the track worker filming (gives raw authentic perspective!)
    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.6, 8);
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.78,
    });
    const postCount = 46;
    const fencePosts = new THREE.InstancedMesh(postGeo, fenceMat, postCount);
    for (let i = 0; i < postCount; i++) {
      _dummy.position.set(-70 + i * 3.1, 1.8, 7.6);
      _dummy.rotation.set(-0.08, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      fencePosts.setMatrixAt(i, _dummy.matrix);
    }
    fencePosts.instanceMatrix.needsUpdate = true;
    scene.add(fencePosts);

    // Horizontal steel tension cables across the catch fence
    const cableGeo = new THREE.CylinderGeometry(0.012, 0.012, trackLen * 0.6, 6);
    cableGeo.rotateZ(Math.PI / 2);
    [0.95, 1.55, 2.2, 2.85, 3.4].forEach((cy) => {
      const cable = new THREE.Mesh(cableGeo, fenceMat);
      cable.position.set(0, cy, 7.52 - cy * 0.05);
      scene.add(cable);
    });

    // Subtle chain-link mesh silhouette directly behind the fence line (transparent procedural grid)
    const meshCanvas = document.createElement('canvas');
    meshCanvas.width = 64;
    meshCanvas.height = 64;
    const mctx = meshCanvas.getContext('2d')!;
    mctx.clearRect(0, 0, 64, 64);
    mctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    mctx.lineWidth = 2.5;
    mctx.beginPath();
    mctx.moveTo(0, 32);
    mctx.lineTo(32, 0);
    mctx.lineTo(64, 32);
    mctx.lineTo(32, 64);
    mctx.closePath();
    mctx.stroke();
    const fenceTex = new THREE.CanvasTexture(meshCanvas);
    fenceTex.wrapS = THREE.RepeatWrapping;
    fenceTex.wrapT = THREE.RepeatWrapping;
    fenceTex.repeat.set(64, 6);
    const fenceScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 3.2),
      new THREE.MeshBasicMaterial({
        map: fenceTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    fenceScreen.position.set(0, 1.9, 7.52);
    scene.add(fenceScreen);

    // Braking distance boards (150m / 100m / 50m) mounted along the far fence
    const makeBoard = (label: string, x: number) => {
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
      board.position.set(x, 1.75, -14.2);
      scene.add(board);
    };
    makeBoard('150', -38);
    makeBoard('100', -16);
    makeBoard('50', 12);

    // Far catch fence behind concrete wall
    const farPostInst = new THREE.InstancedMesh(postGeo, fenceMat, 42);
    for (let i = 0; i < 42; i++) {
      _dummy.position.set(-64 + i * 3.2, 2.8, -14.55);
      _dummy.rotation.set(0.1, 0, 0);
      _dummy.scale.set(1, 1.25, 1);
      _dummy.updateMatrix();
      farPostInst.setMatrixAt(i, _dummy.matrix);
    }
    farPostInst.instanceMatrix.needsUpdate = true;
    scene.add(farPostInst);

    // Detailed composite marshal safety hut (steel corner pillars, overhanging slanted roof, recessed window & beacon)
    const hutGroup = new THREE.Group();
    hutGroup.position.set(18, 0, -17.5);
    const hutMetal = new THREE.MeshStandardMaterial({ color: 0x2f3742, roughness: 0.58, metalness: 0.42 });
    const hutTrim = new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 0.42, metalness: 0.72 });
    const hutCore = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.25, 2.3), hutMetal);
    hutCore.position.y = 1.2;
    hutCore.castShadow = !isSw;
    hutGroup.add(hutCore);
    const hutPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.16, 2.55), wallMat);
    hutPlinth.position.y = 0.08;
    hutGroup.add(hutPlinth);
    const hutRoof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.14, 3.05), hutTrim);
    hutRoof.position.y = 2.42;
    hutRoof.rotation.x = 0.05;
    hutGroup.add(hutRoof);
    [[-1.56, -1.16], [1.56, -1.16], [-1.56, 1.16], [1.56, 1.16]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.35, 8), hutTrim);
      col.position.set(px, 1.22, pz);
      hutGroup.add(col);
    });
    const hutStripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.14, 0.16, 2.34),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.62, metalness: 0.12 })
    );
    hutStripe.position.y = 0.72;
    hutGroup.add(hutStripe);
    const hutGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.82, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: profile.isNightCrash ? 0xfef3c7 : 0x000000,
        emissiveIntensity: profile.isNightCrash ? 0.45 : 0,
        roughness: 0.14,
        metalness: 0.85,
      })
    );
    hutGlass.position.set(0, 1.65, 1.16);
    hutGroup.add(hutGlass);
    const hutBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      })
    );
    hutBeacon.position.set(-1.35, 2.6, 0.9);
    hutGroup.add(hutBeacon);
    scene.add(hutGroup);

    // Tall trackside floodlight gantries (especially dramatic in 24H night & 1994 storm!)
    const floodPositions = [-34, -8, 18, 44];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.75 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: profile.isNightCrash ? 0xdbeafe : 0xfff7ed,
      emissiveIntensity: profile.isNightCrash ? 2.6 : profile.isWetCrash ? 1.8 : 0.15,
      roughness: 0.18,
    });
    floodPositions.forEach((fx) => {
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

      if (profile.isNightCrash || profile.isWetCrash) {
        const pt = new THREE.PointLight(
          profile.isNightCrash ? 0xdbeafe : 0xe2e8f0,
          profile.isNightCrash ? 44 : 18,
          56,
          1.45
        );
        pt.position.set(fx, 12.2, -11.5);
        scene.add(pt);
      }
    });

    // 8. GPU-Instanced organic biome forest (displaced smooth canopies + soft shrubs, zero low-poly dodecahedrons!)
    const treeCount = 135;
    const trunkGeo = new THREE.CylinderGeometry(0.19, 0.34, 3.4, 8);
    trunkGeo.translate(0, 1.7, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
    const isConifer = profile.isNightCrash || biome.foliageMode === 'conifer';
    const canopyGeo = isConifer
      ? new THREE.ConeGeometry(2.25, 8.2, 10)
      : createOrganicCanopyGeometry(2.65, 2, 1.7);
    if (isConifer) canopyGeo.translate(0, 6.2, 0);
    else canopyGeo.translate(0, 5.2, 0);

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    });
    const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopiesInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    canopiesInst.castShadow = !isSw;
    canopiesInst.receiveShadow = true;

    for (let i = 0; i < treeCount; i++) {
      const tx = -95 + rand() * 190;
      const side = i < 110 ? -1 : 1;
      const tz = side === -1 ? -19.5 - rand() * 58 : 13.5 + rand() * 44;
      const sc = 0.78 + rand() * 0.68;
      _dummy.position.set(tx, 0, tz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
      _dummy.updateMatrix();
      trunksInst.setMatrixAt(i, _dummy.matrix);
      canopiesInst.setMatrixAt(i, _dummy.matrix);

      const hueShift = (rand() - 0.5) * 0.05;
      const sat = profile.isNightCrash ? 0.25 : 0.42;
      const lum = profile.isNightCrash ? 0.14 : profile.isWetCrash ? 0.2 : 0.26 + rand() * 0.08;
      _color.setHSL(biome.foliageHueBase + hueShift, sat, lum);
      canopiesInst.setColorAt(i, _color);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    canopiesInst.instanceMatrix.needsUpdate = true;
    if (canopiesInst.instanceColor) canopiesInst.instanceColor.needsUpdate = true;
    scene.add(trunksInst, canopiesInst);

    // Smooth organic GPU-instanced bushes along the outer wall base
    const bushGeo = createOrganicCanopyGeometry(0.68, 1, 4.3);
    const bushInst = new THREE.InstancedMesh(bushGeo, canopyMat, 64);
    for (let i = 0; i < 64; i++) {
      const bx = -72 + rand() * 144;
      const bz = -15.6 - rand() * 4.5;
      const bs = 0.65 + rand() * 0.9;
      _dummy.position.set(bx, bs * 0.32, bz);
      _dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      _dummy.scale.set(bs * 1.3, bs * 0.68, bs);
      _dummy.updateMatrix();
      bushInst.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(biome.foliageHueBase + (rand() - 0.5) * 0.06, 0.38, profile.isNightCrash ? 0.12 : 0.22);
      bushInst.setColorAt(i, _color);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    scene.add(bushInst);

    // 9. Build Rival Cars (zoom past first!) + Hero Player Car (crashes at insane speed!)
    const buildTrackCar = (liv: CarLivery, isHero: boolean) => {
      const handle = buildVehicleByDiscipline(discipline, liv, 0);
      const wrap = new THREE.Group();
      wrap.add(handle.group);

      // Soft contact AO shadow directly beneath chassis
      const contactAO = createCarContactAOShadow(2.4, 5.2);
      wrap.add(contactAO);

      // Volumetric headlights following the car direction!
      const hlColor = profile.isNightCrash ? 0xdbeafe : profile.isWetCrash ? 0xfef08a : 0xfff3cf;
      const hlRig = createVolumetricHeadlightRig(hlColor, profile.isNightCrash ? 20 : 12);
      hlRig.setIntensity(profile.isNightCrash ? 1.45 : profile.isWetCrash ? 0.92 : isHero ? 0.22 : 0);
      wrap.add(hlRig.group);

      // Real forward SpotLight on the hero car for illuminating the tyre wall & smoke on impact!
      let spot: THREE.SpotLight | null = null;
      if (isHero && (profile.isNightCrash || profile.isWetCrash)) {
        spot = new THREE.SpotLight(hlColor, profile.isNightCrash ? 70 : 28, 42, Math.PI * 0.24, 0.55, 1.3);
        spot.position.set(0, 0.72, 2.2);
        spot.target.position.set(0, 0.25, 14);
        wrap.add(spot);
        wrap.add(spot.target);
      }

      scene.add(wrap);
      return { wrap, handle, hlRig, spot };
    };

    const rival1 = buildTrackCar(profile.rivals[0], false);
    const rival2 = buildTrackCar(profile.rivals[1], false);
    const hero = buildTrackCar(profile.playerLivery, true);

    // Impact fire / electric arc / emergency reflection lights
    const impactLight = new THREE.PointLight(
      profile.isFlameCrash ? 0xff5a1f : profile.isNightCrash ? 0x38bdf8 : 0xfbbf24,
      0,
      36,
      1.45
    );
    impactLight.position.set(3.2, 1.6, -12.0);
    scene.add(impactLight);

    const hazardAmberLight = new THREE.PointLight(0xf59e0b, 0, 26, 1.6);
    hazardAmberLight.position.set(16.5, 2.6, -15.5);
    scene.add(hazardAmberLight);

    // 10. Photorealistic GPU-instanced particle systems (ZERO boxes or low-poly cubes!)
    const MAX_PARTICLES = isSw ? 170 : 320;
    const sparkTex = createSparkStreakTexture();
    const billowTex = createSoftBillowTexture();

    // Tapered glowing spark ribbons
    const sparkGeo = new THREE.PlaneGeometry(0.75, 0.09);
    const sparkInst = new THREE.InstancedMesh(
      sparkGeo,
      new THREE.MeshBasicMaterial({
        map: sparkTex,
        color: profile.isNightCrash ? 0xe0f2fe : 0xffdf7a,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      MAX_PARTICLES
    );
    sparkInst.frustumCulled = false;

    // Soft billowing smoke/dust/spray sprites (camera-facing feathered alpha clouds)
    const billowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const smokeInst = new THREE.InstancedMesh(
      billowGeo,
      new THREE.MeshBasicMaterial({
        map: billowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
      MAX_PARTICLES
    );
    smokeInst.frustumCulled = false;

    // Separate additive flame billow layer for authentic volumetric glow fire
    const flameInst = new THREE.InstancedMesh(
      billowGeo,
      new THREE.MeshBasicMaterial({
        map: billowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      MAX_PARTICLES
    );
    flameInst.frustumCulled = false;

    // Twisted jagged carbon-fiber / composite debris shards flying off car & wall during friction
    const shardGeo = createCarbonShardGeometry();
    const debrisInst = new THREE.InstancedMesh(
      shardGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.52,
        side: THREE.DoubleSide,
      }),
      MAX_PARTICLES
    );
    debrisInst.frustumCulled = false;

    scene.add(sparkInst, smokeInst, flameInst, debrisInst);

    const particles: CrashParticle[] = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particles.push({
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
        kind: 'smoke',
      });
    }
    let pCursor = 0;

    const spawnParticle = (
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
      const p = particles[pCursor % MAX_PARTICLES];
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

    // Rain streaks for GT 1994 storm
    let rainLines: THREE.LineSegments | null = null;
    let rainPositions: Float32Array | null = null;
    let rainSeeds: Float32Array | null = null;
    const RAIN_COUNT = isSw ? 180 : 380;
    if (profile.isWetCrash) {
      rainPositions = new Float32Array(RAIN_COUNT * 6);
      rainSeeds = new Float32Array(RAIN_COUNT * 4);
      for (let i = 0; i < RAIN_COUNT; i++) {
        rainSeeds[i * 4] = (rand() - 0.5) * 65;
        rainSeeds[i * 4 + 1] = rand() * 18;
        rainSeeds[i * 4 + 2] = (rand() - 0.5) * 44;
        rainSeeds[i * 4 + 3] = 28 + rand() * 8;
      }
      const rg = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(rainPositions, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      rg.setAttribute('position', attr);
      rainLines = new THREE.LineSegments(
        rg,
        new THREE.LineBasicMaterial({ color: 0xd9ecff, transparent: true, opacity: 0.45 })
      );
      rainLines.frustumCulled = false;
      scene.add(rainLines);
    }

    // 11. Cinematic post-processing composer with authentic archival camera color grading + film grain
    const cinematic = createCinematicComposer(renderer, scene, camera, width, height, isSw, {
      tint: profile.flashback
        ? [1.08, 0.96, 0.84]
        : profile.isNightCrash
          ? [0.92, 0.98, 1.08]
          : [0.96, 1.0, 1.04],
      shadows: profile.flashback
        ? [1.02, 0.88, 0.74]
        : profile.isNightCrash
          ? [0.84, 0.9, 1.08]
          : [0.88, 0.94, 1.02],
      saturation: profile.flashback ? 0.94 : profile.isWetCrash ? 0.88 : 0.96,
      contrast: 1.12,
      exposure: 0.98,
      vignette: profile.vignette,
      grain: profile.grain,
      bloomStrength: profile.bloomStrength,
      bloomThreshold: profile.bloomThreshold,
    });

    if (!isSw) {
      renderer.compile(scene, camera);
    }

    // Audio synthesizer (unlocked safely when active)
    const audio = new CrashAudioEngine(audioEnabled, profile);

    // Choreography flags
    let rival1SoundFired = false;
    let rival2SoundFired = false;
    let heroApproachFired = false;
    let skidFired = false;
    let impactTriggered = false;
    let completeFired = false;
    let lastEmit = -1;

    const timer = new THREE.Timer();
    timer.connect(document);

    let elapsed = 0;
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let shakePower = 0;

    // Key timeline moments (in seconds)
    const T_RIVAL1 = 0.68;
    const T_RIVAL2 = 1.28;
    const T_HERO_ENTER = 1.65;
    const T_IMPACT = 2.98;
    const T_CUT_BLACK = 7.0;
    const T_END = 7.55;

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      elapsed += dt;

      // Update sky dome (moving clouds during rain/dusk/night)
      skyDome.update({
        time: elapsed + 12,
        nightFactor: profile.nightFactor,
        weather: profile.weather,
        flashbackMode: profile.flashback,
        cameraPos: camera.position,
      });

      // Rival 1: blasts straight past camera left -> right at extreme speed (~86 m/s)
      const r1x = -76 + elapsed * 86;
      rival1.wrap.position.set(r1x, 0, -1.6);
      rival1.wrap.rotation.set(0, Math.PI / 2, 0);
      if (!rival1SoundFired && elapsed >= T_RIVAL1 - 0.35) {
        rival1SoundFired = true;
        audio.triggerDopplerPass(0.68, 1.08, 0.92);
      }

      // Rival 2: closely chasing Rival 1 on the inside line
      const r2x = -124 + elapsed * 84;
      rival2.wrap.position.set(r2x, 0, 2.1);
      rival2.wrap.rotation.set(0, Math.PI / 2, 0);
      if (!rival2SoundFired && elapsed >= T_RIVAL2 - 0.35) {
        rival2SoundFired = true;
        audio.triggerDopplerPass(0.62, 0.95, 0.96);
      }

      // Hero car choreography: insane speed straight -> violent loss of control -> barrier slam -> spinning slide
      let hx = -150;
      let hz = -0.8;
      let hy = 0;
      let hYaw = Math.PI / 2;
      let hRoll = 0;
      let hPitch = 0;

      if (elapsed < T_HERO_ENTER) {
        hx = -140;
        hz = -0.4;
      } else if (elapsed < T_IMPACT) {
        const u = (elapsed - T_HERO_ENTER) / (T_IMPACT - T_HERO_ENTER); // 0 -> 1
        // Starts blistering fast on the straight (-88m -> +2.8m)
        const easedX = THREE.MathUtils.lerp(-88, 2.8, Math.pow(u, 0.88));
        hx = easedX;

        if (!heroApproachFired && u > 0.1) {
          heroApproachFired = true;
          audio.triggerDopplerPass(0.88, 1.18, 1.25);
        }
        if (!skidFired && u > 0.48) {
          skidFired = true;
          audio.triggerScreechAndSkid(0.95);
        }

        // Loses grip abruptly at u > 0.42: whips sideways across asphalt & gravel trap into tyre wall
        if (u > 0.42) {
          const sk = (u - 0.42) / 0.58;
          const skEase = sk * sk;
          hz = THREE.MathUtils.lerp(-0.4, -12.15, skEase);
          // Slight whip wobble before full broadside snap
          const wobble = Math.sin(sk * Math.PI * 2.4) * 0.18 * (1 - sk);
          hYaw = Math.PI / 2 + skEase * (profile.isWetCrash ? 1.12 : 0.78) + wobble;
          hRoll = skEase * 0.14;
          hPitch = -Math.sin(sk * Math.PI) * (profile.isNightCrash ? 0.16 : 0.04);
          hy = profile.isNightCrash ? Math.sin(sk * Math.PI) * 0.65 : 0;

          // Floor plank sparks or wet water spray rooster tail
          if (profile.isWetCrash) {
            for (let k = 0; k < 3; k++) {
              spawnParticle(
                'smoke',
                hx - 1.5 + (rand() - 0.5) * 1.4,
                0.25 + rand() * 0.4,
                hz + (rand() - 0.5) * 1.2,
                -8 - rand() * 10,
                1.4 + rand() * 2.8,
                (rand() - 0.5) * 4,
                1.4 + rand() * 1.2,
                0.55 + rand() * 0.35,
                4.2,
                0.95
              );
            }
          } else {
            for (let k = 0; k < 2; k++) {
              spawnParticle(
                'spark',
                hx - 1.2 + (rand() - 0.5) * 1.2,
                0.15,
                hz + (rand() - 0.5) * 1.2,
                -18 - rand() * 16,
                1.2 + rand() * 3.8,
                (rand() - 0.5) * 6,
                1.0,
                0.28 + rand() * 0.25,
                12,
                0.97
              );
            }
          }

          // Heavy gravel dust burst when cutting across runoff trap (z < -6.8)
          if (hz < -6.8) {
            for (let k = 0; k < 3; k++) {
              spawnParticle(
                'gravel',
                hx - 0.5 + (rand() - 0.5) * 1.8,
                0.2,
                hz + (rand() - 0.5) * 1.4,
                -6 - rand() * 12,
                2.0 + rand() * 4.5,
                2 + rand() * 6,
                1.3 + rand() * 1.2,
                0.9 + rand() * 0.5,
                4.8,
                0.95
              );
            }
          }
        } else {
          hz = -0.4 + Math.sin(u * 28) * 0.14;
        }
      } else {
        // Post-impact violent bounce, spin & slide down the tyre barrier
        if (!impactTriggered) {
          impactTriggered = true;
          shakePower = 1.0;
          audio.triggerImpactBoom();

          // Scatter nearby tyres into the air!
          scatterCandidates.forEach((candIdx) => {
            if (rand() < 0.72) {
              const bp = tyreBasePos[candIdx];
              scatteredTyres.push({
                idx: candIdx,
                x: bp.x,
                y: bp.y,
                z: bp.z,
                vx: 3 + rand() * 14,
                vy: 3.5 + rand() * 9.5,
                vz: 2.5 + rand() * 11,
                rx: 0,
                ry: rand() * Math.PI,
                rz: 0,
                rvx: (rand() - 0.5) * 14,
                rvy: (rand() - 0.5) * 12,
                rvz: (rand() - 0.5) * 14,
                active: true,
              });
            }
          });

          // Explosive burst of carbon shards, tapered sparks, and soft fire/smoke plumes on wall contact
          for (let k = 0; k < (isSw ? 22 : 44); k++) {
            spawnParticle(
              'debris',
              2.9 + (rand() - 0.5) * 1.8,
              0.55 + rand() * 0.65,
              -12.1 + (rand() - 0.5) * 0.7,
              2 + rand() * 18,
              2.5 + rand() * 9.5,
              2.2 + rand() * 11,
              0.7 + rand() * 1.35,
              1.6 + rand() * 1.4,
              17,
              0.98
            );
          }

          for (let k = 0; k < (isSw ? 55 : 110); k++) {
            const ang = (rand() - 0.5) * Math.PI * 1.2;
            const spd = 8 + rand() * 26;
            spawnParticle(
              'spark',
              2.9 + (rand() - 0.5) * 1.4,
              0.65 + rand() * 0.6,
              -12.2 + (rand() - 0.5) * 0.9,
              Math.cos(ang) * spd * 0.9 + 5,
              3.5 + rand() * 11,
              Math.abs(Math.sin(ang)) * spd * 0.55 + 2,
              1.0 + rand() * 1.1,
              0.42 + rand() * 0.55,
              16,
              0.96
            );
          }

          for (let k = 0; k < (isSw ? 24 : 44); k++) {
            spawnParticle(
              profile.isFlameCrash && k % 2 === 0 ? 'flame' : 'smoke',
              2.8 + (rand() - 0.5) * 2.2,
              0.6 + rand() * 0.9,
              -12.0 + (rand() - 0.5) * 1.4,
              (rand() - 0.25) * 8,
              2.2 + rand() * 6.5,
              (rand() - 0.2) * 5,
              profile.isFlameCrash ? 1.9 + rand() * 2.0 : 1.7 + rand() * 1.8,
              profile.isFlameCrash ? 0.9 + rand() * 0.8 : 2.2 + rand() * 1.6,
              profile.isFlameCrash ? -2.2 : -1.4,
              0.96
            );
          }
        }

        const postT = elapsed - T_IMPACT;
        const slideEase = 1 - Math.exp(-postT * 2.1);
        hx = 2.8 + slideEase * 5.6;
        hz = -12.15 + Math.sin(Math.min(postT * 3.8, Math.PI)) * 2.2 + slideEase * 0.6;
        hy = Math.max(0, Math.sin(Math.min(postT * 5.2, Math.PI)) * 0.42 * (1 - slideEase));
        hYaw = Math.PI / 2 + (profile.isWetCrash ? 1.12 : 0.78) + slideEase * 2.15;
        // Subtle permanent impact suspension tilt/crumple after hitting the Armco barrier
        hRoll = (profile.isWetCrash ? 0.16 : 0.11) * (1 + Math.sin(postT * 8) * Math.exp(-postT * 1.8));
        hPitch = 0.045 + Math.sin(postT * 10) * 0.08 * Math.exp(-postT * 2.2);
        // Reveal scorched rubber & paint-transfer streak on the wall behind the sliding car
        scorchMat.opacity = Math.min(0.92, postT * 1.4);

        // Friction sparks trailing along wall contact while car scrapes past (first 1.1s)
        if (postT < 1.1 && rand() < 0.85) {
          for (let k = 0; k < 3; k++) {
            spawnParticle(
              'spark',
              hx - 0.6 + (rand() - 0.5) * 0.9,
              0.42 + rand() * 0.28,
              -12.6,
              -6 - rand() * 14,
              1.4 + rand() * 4.5,
              1.5 + rand() * 4.5,
              0.85 + rand() * 0.6,
              0.24 + rand() * 0.28,
              15,
              0.96
            );
          }
        }

        // Ongoing fire / dense soft smoke plume from damaged engine bay
        if (Math.random() < (profile.isFlameCrash ? 0.95 : 0.75)) {
          spawnParticle(
            profile.isFlameCrash && rand() < 0.48 ? 'flame' : 'smoke',
            hx + (rand() - 0.5) * 1.4,
            0.75 + rand() * 0.5,
            hz + (rand() - 0.5) * 0.9,
            1.4 + (rand() - 0.5) * 2.2,
            2.4 + rand() * 3.4,
            (rand() - 0.5) * 1.6,
            profile.isFlameCrash ? 1.8 + rand() * 1.4 : 1.9 + rand() * 1.5,
            profile.isFlameCrash && rand() < 0.45 ? 0.55 + rand() * 0.45 : 2.3 + rand() * 1.4,
            -2.1,
            0.985
          );
        }

        // Flickering broken headlight after massive impact
        const flicker = Math.sin(postT * 38) * Math.cos(postT * 19) > -0.25 ? 1 : 0.12;
        hero.hlRig.setIntensity((profile.isNightCrash ? 1.35 : 0.55) * flicker);
        if (hero.spot) {
          hero.spot.intensity = (profile.isNightCrash ? 62 : 20) * flicker;
        }

        // Impact dynamic light flicker (intense orange inferno in 1986, electric blue/sparks in 1999)
        impactLight.position.set(hx, 1.8, hz + 0.5);
        const decay = profile.isFlameCrash ? 1.0 : Math.exp(-postT * 0.45);
        impactLight.intensity =
          (profile.isFlameCrash ? 65 : 32) *
          decay *
          (0.75 + Math.sin(elapsed * 26) * 0.25 + Math.cos(elapsed * 43) * 0.18);

        // Amber warning strobe on the marshal post after crash
        hazardAmberLight.intensity = Math.sin(elapsed * 12) > 0 ? 22 : 1.5;
      }

      hero.wrap.position.set(hx, hy, hz);
      hero.wrap.rotation.order = 'YXZ';
      hero.wrap.rotation.set(hPitch, hYaw, hRoll);

      // Update physically scattered tyres
      if (scatteredTyres.length > 0) {
        for (let i = 0; i < scatteredTyres.length; i++) {
          const t = scatteredTyres[i];
          if (!t.active) continue;
          t.vy -= 18 * dt;
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.z += t.vz * dt;
          if (t.y < 0.22) {
            t.y = 0.22;
            t.vy = -t.vy * 0.42;
            t.vx *= 0.8;
            t.vz *= 0.8;
          }
          t.rx += t.rvx * dt;
          t.ry += t.rvy * dt;
          t.rz += t.rvz * dt;
          _dummy.position.set(t.x, t.y, t.z);
          _dummy.rotation.set(t.rx, t.ry, t.rz);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          tyreInst.setMatrixAt(t.idx, _dummy.matrix);
        }
        tyreInst.instanceMatrix.needsUpdate = true;
      }

      // Update GPU-instanced spark ribbons, camera-facing soft smoke/flames, and jagged carbon debris
      let spCount = 0;
      let smCount = 0;
      let flCount = 0;
      let dbCount = 0;
      for (let i = 0; i < MAX_PARTICLES; i++) {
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
          p.vy = -p.vy * 0.35;
          p.vx *= 0.72;
        }

        const f = p.life / p.maxLife;
        if (p.kind === 'spark') {
          _dummy.position.set(p.x, p.y, p.z);
          // Align thin ribbon plane toward velocity & camera for sharp photographic spark streaks
          const speedLen = Math.max(0.25, (1 - f) * 1.9 * p.scale);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(Math.atan2(p.vy, p.vx));
          _dummy.scale.set(speedLen, 0.75 + (1 - f) * 0.35, 1);
          _dummy.updateMatrix();
          sparkInst.setMatrixAt(spCount, _dummy.matrix);
          _color.setHex(
            profile.isNightCrash ? (f < 0.4 ? 0xffffff : 0x60a5fa) : f < 0.35 ? 0xfff5c0 : 0xff7a1a
          );
          sparkInst.setColorAt(spCount, _color);
          spCount++;
        } else if (p.kind === 'debris') {
          p.rx += p.rvx * dt;
          p.ry += p.rvy * dt;
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.rotation.set(p.rx, p.ry, p.rz);
          _dummy.scale.setScalar(p.scale * (1 - f * 0.15));
          _dummy.updateMatrix();
          debrisInst.setMatrixAt(dbCount, _dummy.matrix);
          _color.set(i % 3 === 0 ? profile.playerLivery.primaryColor : '#1c2028');
          debrisInst.setColorAt(dbCount, _color);
          dbCount++;
        } else if (p.kind === 'flame') {
          const grow = p.scale * (1.25 - f * 0.55);
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 1.4);
          _dummy.scale.setScalar(Math.max(0.15, grow));
          _dummy.updateMatrix();
          flameInst.setMatrixAt(flCount, _dummy.matrix);
          _color.setHex(f < 0.3 ? 0xfff3b0 : f < 0.65 ? 0xff7014 : 0x991b1b);
          flameInst.setColorAt(flCount, _color);
          flCount++;
        } else {
          const grow = p.scale * (0.75 + f * 2.25);
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.quaternion.copy(camera.quaternion);
          _dummy.rotateZ(p.rx + f * 0.6);
          _dummy.scale.setScalar(Math.max(0.15, grow));
          _dummy.updateMatrix();
          smokeInst.setMatrixAt(smCount, _dummy.matrix);
          if (p.kind === 'gravel') {
            _color.setHex(0x8e7962);
          } else {
            _color.setHex(profile.isWetCrash ? 0xa3b3c4 : f < 0.25 ? 0x454a52 : 0x1b1e24);
          }
          smokeInst.setColorAt(smCount, _color);
          smCount++;
        }
      }
      sparkInst.count = spCount;
      sparkInst.instanceMatrix.needsUpdate = true;
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
      smokeInst.count = smCount;
      smokeInst.instanceMatrix.needsUpdate = true;
      if (smokeInst.instanceColor) smokeInst.instanceColor.needsUpdate = true;
      flameInst.count = flCount;
      flameInst.instanceMatrix.needsUpdate = true;
      if (flameInst.instanceColor) flameInst.instanceColor.needsUpdate = true;
      debrisInst.count = dbCount;
      debrisInst.instanceMatrix.needsUpdate = true;
      if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;

      // Rain streaks (GT 1994)
      if (rainLines && rainPositions && rainSeeds) {
        for (let i = 0; i < RAIN_COUNT; i++) {
          const b = i * 4;
          let ry = rainSeeds[b + 1] - rainSeeds[b + 3] * dt;
          if (ry < 0) ry += 18;
          rainSeeds[b + 1] = ry;
          const rx = rainSeeds[b];
          const rz = rainSeeds[b + 2];
          const vb = i * 6;
          rainPositions[vb] = rx;
          rainPositions[vb + 1] = ry + 0.9;
          rainPositions[vb + 2] = rz + 0.12;
          rainPositions[vb + 3] = rx - 0.18;
          rainPositions[vb + 4] = Math.max(0.02, ry);
          rainPositions[vb + 5] = rz;
        }
        (rainLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      // Authentic handheld track-worker camera movement (breathing + rapid whip-pan tracking + impact flinch + slow crash zoom!)
      shakePower = Math.max(0, shakePower - dt * 2.1);
      const breathX = Math.sin(elapsed * 1.9) * 0.045 + Math.sin(elapsed * 4.3) * 0.015;
      const breathY = Math.cos(elapsed * 1.4) * 0.032 + Math.sin(elapsed * 3.7) * 0.012;
      const joltX = shakePower > 0.01 ? (rand() - 0.5) * shakePower * 0.55 : 0;
      const joltY = shakePower > 0.01 ? (rand() - 0.5) * shakePower * 0.45 : 0;
      const joltRoll = shakePower > 0.01 ? (rand() - 0.5) * shakePower * 0.11 : 0;

      // Subtle step forward/sideways behind the catch fence as the worker tracks the wreck
      _camPos.set(
        baseWorkerPos.x + (elapsed > T_IMPACT ? Math.min(2.6, (elapsed - T_IMPACT) * 0.85) : 0) + breathX + joltX,
        baseWorkerPos.y + breathY + joltY - (shakePower > 0.45 ? 0.16 : 0),
        baseWorkerPos.z + (elapsed > T_IMPACT ? -0.45 : 0)
      );
      camera.position.copy(_camPos);

      // Camera target whip-pans naturally from Rival 1 -> glances back -> locks onto our speeding car -> holds on burning/smoking wreck
      let targetX = -22;
      let targetY = 1.05;
      let targetZ = 0.0;
      let desiredFov = 46;

      if (elapsed < 1.05) {
        targetX = THREE.MathUtils.clamp(r1x, -36, 26);
        targetZ = -1.2;
      } else if (elapsed < T_HERO_ENTER + 0.15) {
        targetX = THREE.MathUtils.lerp(22, -38, Math.min(1, (elapsed - 1.05) / 0.72));
        targetZ = -0.8;
      } else if (elapsed < T_IMPACT) {
        targetX = THREE.MathUtils.clamp(hx + 2.5, -45, 6);
        targetZ = THREE.MathUtils.lerp(hz, -4, 0.25);
        desiredFov = 43;
      } else {
        targetX = hx;
        targetY = 0.95;
        targetZ = hz;
        // Worker zooms camcorder in slightly after the flinch!
        const zoomProg = Math.min(1, Math.max(0, (elapsed - T_IMPACT - 0.45) / 2.2));
        desiredFov = elapsed - T_IMPACT < 0.35 ? 51 : THREE.MathUtils.lerp(45, 29, zoomProg);
      }

      const panSpeed = elapsed < T_IMPACT ? 8.5 : 5.2;
      _lookTarget.x = THREE.MathUtils.damp(_lookTarget.x, targetX, panSpeed, dt);
      _lookTarget.y = THREE.MathUtils.damp(_lookTarget.y, targetY, panSpeed, dt);
      _lookTarget.z = THREE.MathUtils.damp(_lookTarget.z, targetZ, panSpeed, dt);
      camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, elapsed - T_IMPACT < 0.35 ? 16 : 3.2, dt);
      camera.updateProjectionMatrix();
      camera.lookAt(_lookTarget);
      camera.rotateZ(joltRoll + (elapsed > T_IMPACT ? 0.025 * Math.sin(elapsed * 1.1) : 0));

      cinematic.render(elapsed);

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

      const next = () => {
        if (!disposed) rafId = requestAnimationFrame(tick);
      };
      if (isSw) {
        afterDraw(
          renderer,
          next,
          (id) => {
            timerId = id;
          },
          () => disposed
        );
      } else {
        next();
      }
    };

    // Prime initial lookTarget up-track
    _lookTarget.set(-28, 1.0, -0.5);
    tick();

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cinematic.setSize(w, h);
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
      cinematic.dispose();
      disposeObject3D(scene);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [discipline, audioEnabled]);

  return <div ref={containerRef} className="w-full h-full bg-black" />;
}
