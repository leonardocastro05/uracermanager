import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getDisciplineCircuits } from '../data/gameData';
import { buildCircuit3DWorld, BuiltCircuit3D } from '../three/circuit3DBuilder';
import {
  afterDraw,
  detectSoftwareGl,
  disposeObject3D,
  ProceduralF1Handle,
} from '../three/f1Builder';
import { buildOnlineCampus3DScene, OnlineHQCampusBuild } from '../three/onlineHq3DBuilder';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import {
  createCinematicComposer,
  createRaymarchedSkyDome,
  createVolumetricHeadlightRig,
  generateBiomeHDRIEnv,
  RaymarchedSkyHandle,
  STUDIO_GRADE_PRESETS,
  VolumetricHeadlightRig,
} from '../three/volumetricSkyAndEffects';
import { CarLivery, DisciplineId } from '../types';

type SceneKind = 'italia_curve' | 'garage_trio' | 'bahrain_night' | 'portimao_aerial' | 'hq_campus' | 'finale_curve';

interface TrailerShot {
  id: SceneKind;
  durationSec: number;
  tagEs: string;
  tagEn: string;
  titleEs: string;
  titleEn: string;
  subEs: string;
  subEn: string;
}

const TRAILER_SHOTS: TrailerShot[] = [
  {
    id: 'italia_curve',
    durationSec: 5.4,
    tagEs: 'CÁMARA DE PISTA · ITALIA',
    tagEn: 'TRACKSIDE CURVE CAM · ITALY',
    titleEs: 'Pistas Reales en 3D',
    titleEn: 'Real 3D Circuits',
    subEs: 'Compite únicamente contra jugadores reales. Sin bots.',
    subEn: 'Race exclusively against real managers. Zero bots.',
  },
  {
    id: 'garage_trio',
    durationSec: 5.8,
    tagEs: 'GARAJE 3D · SHOWROOM',
    tagEn: '3D GARAGE · SHOWROOM',
    titleEs: '3 Categorías de Vehículos',
    titleEn: '3 Vehicle Categories',
    subEs: 'GT, Monoplazas e Hypercars con pintura PBR personalizable.',
    subEn: 'GT, Monoplazas, and Hypercars with customizable PBR paint.',
  },
  {
    id: 'bahrain_night',
    durationSec: 5.4,
    tagEs: 'NOCHE · BARÉIN',
    tagEn: 'NIGHT RACE · BAHRAIN',
    titleEs: 'Carreras Nocturnas en Vivo',
    titleEn: 'Live Night Racing',
    subEs: 'Luces volumétricas y simulación autoritativa en servidor.',
    subEn: 'Volumetric headlights and server-authoritative simulation.',
  },
  {
    id: 'portimao_aerial',
    durationSec: 5.0,
    tagEs: 'VISTA AÉREA · PORTIMÃO',
    tagEn: 'AERIAL VIEW · PORTIMÃO',
    titleEs: 'Ligas con Horario Fijo',
    titleEn: 'Fixed-Schedule Leagues',
    subEs: 'El lobby abre 10 min antes. Todos corren a la misma hora.',
    subEn: 'Lobby opens 10 min early. Everyone races at the exact same instant.',
  },
  {
    id: 'hq_campus',
    durationSec: 4.8,
    tagEs: 'SEDE CENTRAL · CAMPUS HQ',
    tagEn: 'HQ CAMPUS · FACTORY',
    titleEs: 'Construye tu Escudería',
    titleEn: 'Build Your Team HQ',
    subEs: 'Mejora tu fábrica, entrena tu piloto y sube de división.',
    subEn: 'Upgrade your factory, train your driver, and climb divisions.',
  },
  {
    id: 'finale_curve',
    durationSec: 4.4,
    tagEs: 'uRacer Manager · ONLINE',
    tagEn: 'uRacer Manager · ONLINE',
    titleEs: '¡Nos Vemos en Pista!',
    titleEn: 'See You on Track!',
    subEs: 'Estrategia pura en tiempo real desde cualquier lugar.',
    subEn: 'Pure real-time strategy from anywhere.',
  },
];

const TOTAL_DURATION_SEC = TRAILER_SHOTS.reduce((sum, s) => sum + s.durationSec, 0);

const TRAILER_LIVERIES: CarLivery[] = [
  { primaryColor: '#0284c7', secondaryColor: '#0f172a', accentColor: '#facc15', number: '27', finish: 'brillo' },
  { primaryColor: '#dc2626', secondaryColor: '#111827', accentColor: '#fde047', number: '16', finish: 'brillo' },
  { primaryColor: '#f59e0b', secondaryColor: '#0f172a', accentColor: '#38bdf8', number: '4', finish: 'brillo' },
  { primaryColor: '#10b981', secondaryColor: '#09191f', accentColor: '#fef08a', number: '14', finish: 'carbono' },
  { primaryColor: '#e2e8f0', secondaryColor: '#1e293b', accentColor: '#ef4444', number: '22', finish: 'brillo' },
  { primaryColor: '#6366f1', secondaryColor: '#0f172a', accentColor: '#22d3ee', number: '7', finish: 'mate' },
];

// Reusable math objects (zero GC per frame)
const _pos = new THREE.Vector3();
const _tang = new THREE.Vector3();
const _tangPrev = new THREE.Vector3();
const _tangNext = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _look = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _sunDir = new THREE.Vector3(0.45, 0.72, 0.52).normalize();

interface TrailerCar {
  handle: ProceduralF1Handle;
  headlights?: VolumetricHeadlightRig;
  baseT: number;
  speed: number;
  lateralOffset: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
}

interface ActiveStage {
  kind: SceneKind;
  scene: THREE.Scene;
  envTarget?: THREE.WebGLRenderTarget;
  sky?: RaymarchedSkyHandle;
  builtCircuit?: BuiltCircuit3D;
  cars: TrailerCar[];
  hqBuild?: OnlineHQCampusBuild;
  curveApexT: number;
  curveCamPos: THREE.Vector3;
  curveOutDir: THREE.Vector3;
  garageRoot?: THREE.Group;
  garageTurntables?: THREE.Object3D[];
}

function findSharpCornerT(curve: THREE.CatmullRomCurve3, excludeNearT: number): number {
  let bestT = 0.25;
  let bestScore = -1;
  const samples = 120;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const distStart = Math.min(Math.abs(t - excludeNearT), 1 - Math.abs(t - excludeNearT));
    if (distStart < 0.14) continue;
    const t0 = ((t - 0.018) % 1 + 1) % 1;
    const t1 = ((t + 0.018) % 1 + 1) % 1;
    curve.getTangentAt(t0, _tangPrev).normalize();
    curve.getTangentAt(t1, _tangNext).normalize();
    const dot = THREE.MathUtils.clamp(_tangPrev.dot(_tangNext), -1, 1);
    const angle = Math.acos(dot);
    if (angle > bestScore) {
      bestScore = angle;
      bestT = t;
    }
  }
  return bestT;
}

function createGarageFloorTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#bcc8d6';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? '#c8d3df' : '#b2bfd0';
      ctx.fillRect(x + 1, y + 1, 62, 62);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = maxAniso;
  return tex;
}

function createGarageWallBannerTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#172554');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GT  ·  MONOPLAZAS  ·  HYPERCAR', 512, 82);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('uRACER MANAGER · ONLINE GARAGE', 512, 154);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('PBR CLEARCOAT  |  3D SHOWROOM  |  LIVE LEAGUES', 512, 206);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSoftContactShadow(w: number, h: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

function disposeStage(stage: ActiveStage | null) {
  if (!stage) return;
  stage.sky?.dispose();
  stage.envTarget?.dispose();
  disposeObject3D(stage.scene);
}

function shotIndexAtTime(sec: number): { index: number; localSec: number; shot: TrailerShot } {
  let acc = 0;
  for (let i = 0; i < TRAILER_SHOTS.length; i++) {
    const s = TRAILER_SHOTS[i];
    if (sec < acc + s.durationSec || i === TRAILER_SHOTS.length - 1) {
      return { index: i, localSec: Math.max(0, Math.min(s.durationSec, sec - acc)), shot: s };
    }
    acc += s.durationSec;
  }
  const last = TRAILER_SHOTS[TRAILER_SHOTS.length - 1];
  return { index: TRAILER_SHOTS.length - 1, localSec: last.durationSec, shot: last };
}

function shotStartSec(idx: number): number {
  let acc = 0;
  for (let i = 0; i < idx && i < TRAILER_SHOTS.length; i++) {
    acc += TRAILER_SHOTS[i].durationSec;
  }
  return acc;
}

export function OnlineIntroTrailer3D({
  playerLivery,
  onComplete,
}: {
  playerLivery: CarLivery;
  onComplete: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const liveryRef = useRef(playerLivery);
  liveryRef.current = playerLivery;

  const [shotIdx, setShotIdx] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fadeOpacity, setFadeOpacity] = useState(0.95);
  const [webglFallback, setWebglFallback] = useState(false);

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const jumpToSecRef = useRef<number | null>(null);

  // Subtle Web Audio cinematic drone + Doppler pass-by whoosh
  const audioRef = useRef<{
    ctx: AudioContext;
    master: GainNode;
    whoosh: (pitch?: number) => void;
  } | null>(null);

  const ensureAudio = () => {
    if (audioRef.current) {
      if (audioRef.current.ctx.state === 'suspended' && !mutedRef.current) {
        void audioRef.current.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = mutedRef.current ? 0 : 0.14;
      master.connect(ctx.destination);

      // Warm low cinematic pad
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55; // A1
      osc2.type = 'triangle';
      osc2.frequency.value = 82.41; // E2
      const padGain = ctx.createGain();
      padGain.gain.value = 0.28;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(padGain);
      padGain.connect(master);
      osc1.start();
      osc2.start();

      const whoosh = (pitch = 180) => {
        if (mutedRef.current || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(pitch * 1.45, now);
        osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.9);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(pitch * 2.1, now);
        f.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.24, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
        osc.connect(f);
        f.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 1.0);
      };

      audioRef.current = { ctx, master, whoosh };
    } catch {
      // ignore audio init issues
    }
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.master.gain.setTargetAtTime(
        muted ? 0 : 0.14,
        audioRef.current.ctx.currentTime,
        0.08
      );
      if (!muted && audioRef.current.ctx.state === 'suspended') {
        void audioRef.current.ctx.resume().catch(() => {});
      }
    }
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onCompleteRef.current();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'ArrowRight') {
        setShotIdx((cur) => {
          const next = Math.min(TRAILER_SHOTS.length - 1, cur + 1);
          jumpToSecRef.current = shotStartSec(next);
          return next;
        });
      } else if (e.key === 'ArrowLeft') {
        setShotIdx((cur) => {
          const prev = Math.max(0, cur - 1);
          jumpToSecRef.current = shotStartSec(prev);
          return prev;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.25, 2200);

    const emptyScene = new THREE.Scene();
    const composer = createCinematicComposer(
      renderer,
      emptyScene,
      camera,
      width,
      height,
      isSoftwareGl,
      STUDIO_GRADE_PRESETS.hqDay
    );

    const getCircuit = (id: string, discipline: DisciplineId) => {
      const list = getDisciplineCircuits(discipline);
      return list.find((c) => c.id === id) ?? list[0];
    };

    const buildCircuitStage = (
      kind: SceneKind,
      circuitId: string,
      discipline: DisciplineId,
      forceNight: boolean,
      carCount: number,
      mixedDisciplines = false
    ): ActiveStage => {
      const scene = new THREE.Scene();
      const spec = getCircuit(circuitId, discipline);
      const built = buildCircuit3DWorld(spec, maxAniso, {
        playerColors: {
          primary: liveryRef.current.primaryColor,
          secondary: liveryRef.current.secondaryColor,
          accent: liveryRef.current.accentColor,
          teamName: 'uRacer',
        },
      });
      scene.add(built.worldGroup);

      const isNight = forceNight || built.isNight;
      const envTarget = generateBiomeHDRIEnv(renderer, built.biome, { weather: 'soleado' });
      scene.environment = envTarget.texture;

      const sky = createRaymarchedSkyDome(built.biome, 1600);
      scene.add(sky.mesh);
      sky.update({
        time: 0,
        nightFactor: isNight ? 1 : 0,
        weather: 'soleado',
        sunDir: _sunDir,
      });

      const fogCol = isNight ? new THREE.Color(0x0b1224) : built.skyColor.clone();
      scene.background = fogCol;
      scene.fog = new THREE.FogExp2(fogCol.getHex(), isNight ? 0.0024 : 0.0014);

      if (isNight) {
        const hemi = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.72);
        scene.add(hemi);
        const moon = new THREE.DirectionalLight(0xcbd5e1, 1.1);
        moon.position.set(120, 180, -90);
        moon.castShadow = !isSoftwareGl;
        if (moon.castShadow) {
          moon.shadow.mapSize.set(1024, 1024);
          moon.shadow.bias = -0.0005;
          moon.shadow.normalBias = 0.03;
          const d = 140;
          moon.shadow.camera.left = -d;
          moon.shadow.camera.right = d;
          moon.shadow.camera.top = d;
          moon.shadow.camera.bottom = -d;
        }
        scene.add(moon);
      } else {
        const hemi = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.92);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight(0xfff4dd, 2.3);
        sun.position.set(140, 210, 130);
        sun.castShadow = !isSoftwareGl;
        if (sun.castShadow) {
          sun.shadow.mapSize.set(1024, 1024);
          sun.shadow.bias = -0.0005;
          sun.shadow.normalBias = 0.03;
          const d = 160;
          sun.shadow.camera.left = -d;
          sun.shadow.camera.right = d;
          sun.shadow.camera.top = d;
          sun.shadow.camera.bottom = -d;
        }
        scene.add(sun);
      }

      const curveApexT = findSharpCornerT(built.curve, built.startT);
      // Precompute outside photographic tripod position just behind the corner apex
      const pt = built.curve.getPointAt(curveApexT, new THREE.Vector3());
      const tan = built.curve.getTangentAt(curveApexT, new THREE.Vector3()).normalize();
      const prevTan = built.curve.getTangentAt(((curveApexT - 0.025) % 1 + 1) % 1, new THREE.Vector3()).normalize();
      const turnCrossY = prevTan.x * tan.z - prevTan.z * tan.x;
      const right = new THREE.Vector3().crossVectors(tan, _up).normalize();
      const outSign = turnCrossY >= 0 ? 1 : -1;
      const outDir = right.clone().multiplyScalar(outSign);
      const curveCamPos = pt
        .clone()
        .addScaledVector(tan, -19)
        .addScaledVector(outDir, built.trackHalfWidth + 8.5);
      curveCamPos.y = pt.y + 2.8;

      const cars: TrailerCar[] = [];
      const mixOrder: DisciplineId[] = ['resistencia', 'gt', 'resistencia', 'gt', 'monoplazas'];
      for (let i = 0; i < carCount; i++) {
        const liv =
          i === 0
            ? { ...liveryRef.current, number: liveryRef.current.number || '27' }
            : TRAILER_LIVERIES[i % TRAILER_LIVERIES.length];
        const carDisc = mixedDisciplines ? mixOrder[i % mixOrder.length] : discipline;
        const handle = buildVehicleByDiscipline(carDisc, liv, i % 3);
        let headlights: VolumetricHeadlightRig | undefined;
        if (isNight) {
          headlights = createVolumetricHeadlightRig(carDisc === 'gt' ? 0xffe4a3 : 0xdbeafe, 16);
          headlights.setIntensity(1.0);
          handle.group.add(headlights.group);
        }
        scene.add(handle.group);
        cars.push({
          handle,
          headlights,
          baseT: ((curveApexT - 0.055 - i * 0.011) % 1 + 1) % 1,
          speed: 0.041 + (i % 3) * 0.0018,
          lateralOffset: (i % 2 === 0 ? -1 : 1) * (1.2 + (i % 3) * 0.9),
          swayAmp: 0.65,
          swayFreq: 0.65 + i * 0.14,
          swayPhase: i * 1.15,
        });
      }

      return {
        kind,
        scene,
        envTarget,
        sky,
        builtCircuit: built,
        cars,
        curveApexT,
        curveCamPos,
        curveOutDir: outDir,
      };
    };

    const buildGarageTrioStage = (): ActiveStage => {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0f172a);
      scene.fog = new THREE.FogExp2(0x0f172a, 0.022);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      // Studio 3-point lighting with warm/cool contrast
      const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.85);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff7ed, 2.45);
      key.position.set(8, 12, 10);
      key.castShadow = !isSoftwareGl;
      if (key.castShadow) {
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.bias = -0.0004;
        key.shadow.normalBias = 0.02;
        const d = 14;
        key.shadow.camera.left = -d;
        key.shadow.camera.right = d;
        key.shadow.camera.top = d;
        key.shadow.camera.bottom = -d;
      }
      scene.add(key);

      const rimCool = new THREE.DirectionalLight(0x38bdf8, 1.35);
      rimCool.position.set(-10, 6, -8);
      scene.add(rimCool);
      const rimWarm = new THREE.DirectionalLight(0xfbbf24, 0.85);
      rimWarm.position.set(10, 5, -7);
      scene.add(rimWarm);

      const root = new THREE.Group();
      scene.add(root);

      // Floor + wide pit bay architecture
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(34, 64),
        new THREE.MeshStandardMaterial({
          map: createGarageFloorTex(maxAniso),
          roughness: 0.34,
          metalness: 0.16,
        })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      root.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.28 });
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe0f2fe,
        emissiveIntensity: 1.5,
        roughness: 0.15,
      });

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 6.8, 0.4), wallMat);
      backWall.position.set(0, 3.4, -7.2);
      backWall.receiveShadow = true;
      root.add(backWall);

      [-12, -6, 0, 6, 12].forEach((px) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.85, 0.52), ribMat);
        col.position.set(px, 3.42, -7.0);
        col.castShadow = true;
        root.add(col);
      });

      // Banner screen
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(11.6, 2.9),
        new THREE.MeshStandardMaterial({
          map: createGarageWallBannerTex(maxAniso),
          emissive: 0x0f172a,
          emissiveIntensity: 0.55,
          roughness: 0.22,
        })
      );
      banner.position.set(0, 3.7, -6.96);
      root.add(banner);

      // Overhead LED gantry strips
      [-3.5, 0.2, 3.8].forEach((lz) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 0.18, 0.3), ribMat);
        beam.position.set(0, 6.2, lz);
        root.add(beam);
        const led = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.06, 0.2), ledMat);
        led.position.set(0, 6.1, lz);
        root.add(led);
      });

      // Display rings & ALL 3 REAL VEHICLE CATEGORIES side by side!
      const specs: { disc: DisciplineId; x: number; z: number; yaw: number; livery: CarLivery; tier?: number }[] = [
        {
          disc: 'gt',
          x: -5.2,
          z: -0.6,
          yaw: 0.34,
          livery: { primaryColor: '#ef4444', secondaryColor: '#111827', accentColor: '#fde047', number: '16', finish: 'brillo' },
          tier: 2,
        },
        {
          disc: 'monoplazas',
          x: 0,
          z: 0.9,
          yaw: 0.0,
          livery: { ...liveryRef.current, number: liveryRef.current.number || '27', finish: 'brillo' },
          tier: 0,
        },
        {
          disc: 'resistencia',
          x: 5.2,
          z: -0.6,
          yaw: -0.34,
          livery: { primaryColor: '#f59e0b', secondaryColor: '#0f172a', accentColor: '#38bdf8', number: '99', finish: 'brillo' },
          tier: 0,
        },
      ];

      const garageTurntables: THREE.Object3D[] = [];
      const cars: TrailerCar[] = [];
      specs.forEach((sp, idx) => {
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(2.7, 2.85, 0.09, 48),
          new THREE.MeshStandardMaterial({
            color: idx === 1 ? 0x1e3a8a : 0x1e293b,
            roughness: 0.3,
            metalness: 0.55,
          })
        );
        pad.position.set(sp.x, 0.045, sp.z);
        pad.receiveShadow = true;
        root.add(pad);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.72, 0.045, 10, 56),
          new THREE.MeshBasicMaterial({ color: idx === 1 ? 0x38bdf8 : idx === 0 ? 0xf87171 : 0xfbbf24 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sp.x, 0.095, sp.z);
        root.add(ring);

        const pivot = new THREE.Group();
        pivot.position.set(sp.x, 0.09, sp.z);
        pivot.rotation.y = sp.yaw;
        const handle = buildVehicleByDiscipline(sp.disc, sp.livery, sp.tier ?? 2);
        pivot.add(handle.group);
        pivot.add(createSoftContactShadow(3.1, 5.8));
        root.add(pivot);
        garageTurntables.push(pivot);
        cars.push({ handle, baseT: 0, speed: 0, lateralOffset: 0, swayAmp: 0, swayFreq: 0, swayPhase: 0 });
      });

      return {
        kind: 'garage_trio',
        scene,
        envTarget,
        cars,
        curveApexT: 0,
        curveCamPos: new THREE.Vector3(),
        curveOutDir: new THREE.Vector3(),
        garageRoot: root,
        garageTurntables,
      };
    };

    const buildHqStage = (): ActiveStage => {
      const scene = new THREE.Scene();
      const skyColor = new THREE.Color(0xcce6ff);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0xcce6ff, 0.0042);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x64748b, 1.0);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff5e0, 2.2);
      sun.position.set(60, 85, 50);
      sun.castShadow = !isSoftwareGl;
      if (sun.castShadow) {
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.04;
        const d = 60;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
      }
      scene.add(sun);

      const hqBuild = buildOnlineCampus3DScene({
        teamColor: liveryRef.current.primaryColor || '#0284c7',
        livery: liveryRef.current,
        carClass: 'monoplazas',
        levels: {
          inteligencia: 5,
          tecnologia: 5,
          entrenamiento: 4,
          fiabilidad: 4,
        },
        maxAnisotropy: maxAniso,
      });
      scene.add(hqBuild.root);

      return {
        kind: 'hq_campus',
        scene,
        envTarget,
        cars: [],
        hqBuild,
        curveApexT: 0,
        curveCamPos: new THREE.Vector3(),
        curveOutDir: new THREE.Vector3(),
      };
    };

    const createStageForKind = (kind: SceneKind): ActiveStage => {
      switch (kind) {
        case 'italia_curve':
          return buildCircuitStage(kind, 'italia', 'monoplazas', false, 6, false);
        case 'finale_curve':
          return buildCircuitStage(kind, 'espana', 'monoplazas', false, 6, false);
        case 'bahrain_night':
          return buildCircuitStage(kind, 'barein', 'resistencia', true, 5, true);
        case 'portimao_aerial':
          return buildCircuitStage(kind, 'portugal_sur', 'gt', false, 6, false);
        case 'garage_trio':
          return buildGarageTrioStage();
        case 'hq_campus':
          return buildHqStage();
      }
    };

    let activeStage: ActiveStage | null = null;
    let currentShotIdx = -1;
    let trailerElapsed = 0;
    let lastTimestamp = performance.now();
    let lastUiSync = 0;
    let lastWhooshShot = -1;

    // Kick off audio quietly on first frame if allowed
    ensureAudio();

    const applyStageGrade = (kind: SceneKind) => {
      if (kind === 'bahrain_night') {
        composer.setGrade(STUDIO_GRADE_PRESETS.hqNight);
        renderer.toneMappingExposure = 1.05;
      } else if (kind === 'garage_trio') {
        composer.setGrade(STUDIO_GRADE_PRESETS.garage);
        renderer.toneMappingExposure = 1.02;
      } else {
        composer.setGrade(STUDIO_GRADE_PRESETS.hqDay);
        renderer.toneMappingExposure = 1.0;
      }
    };

    const loadShot = (idx: number) => {
      const shot = TRAILER_SHOTS[idx];
      if (!shot) return;
      disposeStage(activeStage);
      activeStage = createStageForKind(shot.id);
      composer.setScene(activeStage.scene);
      applyStageGrade(shot.id);
      currentShotIdx = idx;
      setShotIdx(idx);
      if (lastWhooshShot !== idx && (shot.id === 'italia_curve' || shot.id === 'bahrain_night' || shot.id === 'finale_curve')) {
        lastWhooshShot = idx;
        audioRef.current?.whoosh(shot.id === 'bahrain_night' ? 140 : 210);
      }
    };

    // Start immediately on Shot 0
    loadShot(0);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const updateCarsOnCircuit = (stage: ActiveStage, dt: number, localSec: number) => {
      const built = stage.builtCircuit;
      if (!built) return;
      for (let i = 0; i < stage.cars.length; i++) {
        const c = stage.cars[i];
        const t = ((c.baseT + localSec * c.speed) % 1 + 1) % 1;
        built.curve.getPointAt(t, _pos);
        built.curve.getTangentAt(t, _tang).normalize();
        _right.crossVectors(_tang, _up).normalize();
        const sway = Math.sin(localSec * c.swayFreq + c.swayPhase) * c.swayAmp;
        const maxLat = Math.max(1.2, built.trackHalfWidth - 1.5);
        const lat = THREE.MathUtils.clamp(c.lateralOffset + sway, -maxLat, maxLat);
        c.handle.group.position.copy(_pos).addScaledVector(_right, lat);
        _look.copy(c.handle.group.position).addScaledVector(_tang, 9.5);
        c.handle.group.lookAt(_look);
        const spin = dt * 38;
        for (let w = 0; w < c.handle.wheelMeshes.length; w++) {
          c.handle.wheelMeshes[w].rotation.x += spin;
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      if (jumpToSecRef.current !== null) {
        trailerElapsed = jumpToSecRef.current;
        jumpToSecRef.current = null;
      } else if (!pausedRef.current) {
        trailerElapsed += dt;
      }

      if (trailerElapsed >= TOTAL_DURATION_SEC) {
        setFadeOpacity(1);
        onCompleteRef.current();
        return;
      }

      const { index, localSec, shot } = shotIndexAtTime(trailerElapsed);
      if (index !== currentShotIdx) {
        loadShot(index);
      }

      // Fade in/out envelope for crisp cinema cuts
      const fadeIn = Math.min(1, localSec / 0.42);
      const fadeOut = Math.min(1, (shot.durationSec - localSec) / 0.42);
      const vis = Math.min(fadeIn, fadeOut);
      const targetBlack = index === TRAILER_SHOTS.length - 1
        ? 1 - Math.min(fadeIn, Math.max(0, (shot.durationSec - localSec) / 0.75))
        : 1 - vis;

      const stage = activeStage;
      if (stage) {
        if (stage.builtCircuit) {
          stage.builtCircuit.updateWorld?.(dt, trailerElapsed, shot.id === 'bahrain_night' ? 1 : 0);
          updateCarsOnCircuit(stage, pausedRef.current ? 0 : dt, localSec);
          stage.sky?.update({
            time: trailerElapsed,
            nightFactor: shot.id === 'bahrain_night' ? 1 : 0,
            weather: 'soleado',
            sunDir: _sunDir,
            cameraPos: camera.position,
          });
        }

        if (shot.id === 'italia_curve' || shot.id === 'bahrain_night' || shot.id === 'finale_curve') {
          // Photographic rear-quarter corner camera watching cars sweep past the apex!
          const leadCar = stage.cars[0];
          const midCar = stage.cars[Math.min(2, stage.cars.length - 1)];
          if (leadCar && midCar && stage.builtCircuit) {
            const driftX = Math.sin(localSec * 0.45) * 1.4;
            _camPos.copy(stage.curveCamPos).addScaledVector(stage.curveOutDir, driftX);
            if (shot.id === 'finale_curve') {
              _camPos.y += 1.6 + Math.sin(localSec * 0.5) * 0.35;
            }
            if (localSec < 0.08) {
              camera.position.copy(_camPos);
            } else {
              camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPos.x, 4.5, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPos.y, 4.5, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPos.z, 4.5, dt);
            }
            _camTarget.copy(leadCar.handle.group.position).lerp(midCar.handle.group.position, 0.42);
            _camTarget.y += 0.8;
            camera.lookAt(_camTarget);
            camera.fov = shot.id === 'bahrain_night' ? 44 : 42;
            camera.updateProjectionMatrix();
          }
        } else if (shot.id === 'portimao_aerial' && stage.builtCircuit) {
          // Sweeping helicopter chase over Portimão roller-coaster hills
          const lead = stage.cars[0];
          if (lead) {
            const angle = -0.7 + localSec * 0.34;
            const radius = 34 - Math.sin(localSec * 0.4) * 5;
            _tmpVec.copy(lead.handle.group.position);
            _camPos.set(
              _tmpVec.x + Math.cos(angle) * radius,
              _tmpVec.y + 18.5 + Math.sin(localSec * 0.5) * 2.5,
              _tmpVec.z + Math.sin(angle) * radius
            );
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPos.x, 3.8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPos.y, 3.8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPos.z, 3.8, dt);
            if (localSec < 0.08) camera.position.copy(_camPos);
            camera.lookAt(_tmpVec.x, _tmpVec.y + 1.0, _tmpVec.z);
            camera.fov = 50;
            camera.updateProjectionMatrix();
          }
        } else if (shot.id === 'garage_trio') {
          // Sweeping semicircular showroom dolly showcasing GT + Monoplaza + Hypercar
          const u = localSec / shot.durationSec;
          const angle = THREE.MathUtils.lerp(-0.58, 0.58, u);
          const dist = THREE.MathUtils.lerp(13.2, 11.4, Math.sin(u * Math.PI));
          _camPos.set(Math.sin(angle) * dist, 2.35 + Math.sin(u * Math.PI) * 0.75, Math.cos(angle) * dist);
          camera.position.copy(_camPos);
          camera.lookAt(0, 1.05, -0.35);
          camera.fov = 44;
          camera.updateProjectionMatrix();

          stage.garageTurntables?.forEach((turntable, i) => {
            const baseYaw = i === 0 ? 0.34 : i === 2 ? -0.34 : 0;
            turntable.rotation.y = baseYaw + Math.sin(localSec * 0.45 + i * 0.6) * 0.14;
          });
        } else if (shot.id === 'hq_campus' && stage.hqBuild) {
          stage.hqBuild.update(pausedRef.current ? 0 : dt, trailerElapsed);
          const u = localSec / shot.durationSec;
          const angle = -0.95 + u * 1.15;
          const radius = THREE.MathUtils.lerp(66, 48, u);
          camera.position.set(
            Math.cos(angle) * radius,
            THREE.MathUtils.lerp(31, 21, u),
            Math.sin(angle) * radius
          );
          camera.lookAt(0, 2.2, 0);
          camera.fov = 48;
          camera.updateProjectionMatrix();
        }

        composer.render(trailerElapsed);
      }

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        setProgressPct(Math.min(100, (trailerElapsed / TOTAL_DURATION_SEC) * 100));
        setFadeOpacity(Math.max(0, Math.min(1, targetBlack)));
      }

      if (isSoftwareGl) {
        afterDraw(
          renderer,
          tick,
          (id) => {
            timerId = id;
          },
          () => disposed
        );
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(
        renderer,
        tick,
        (id) => {
          timerId = id;
        },
        () => disposed
      );
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      window.removeEventListener('resize', onResize);
      disposeStage(activeStage);
      activeStage = null;
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      if (audioRef.current) {
        void audioRef.current.ctx.close().catch(() => {});
        audioRef.current = null;
      }
    };
  }, []);

  const currentShot = TRAILER_SHOTS[shotIdx] ?? TRAILER_SHOTS[0];

  const handleSkip = () => {
    onCompleteRef.current();
  };

  if (webglFallback) {
    return (
      <div className="fixed inset-0 z-[60] bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center gap-5 font-store">
        <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
          uRacer Manager · Online
        </span>
        <h2 className="text-2xl font-extrabold">
          Tu navegador no pudo iniciar el tráiler 3D / Could not start 3D trailer
        </h2>
        <button
          type="button"
          onClick={handleSkip}
          className="px-6 py-3 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-sm cursor-pointer"
        >
          Continuar / Continue →
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-black text-white overflow-hidden select-none font-store"
      onClick={() => ensureAudio()}
      role="dialog"
      aria-modal="true"
      aria-label="Tráiler de presentación Online / Online Intro Trailer"
    >
      {/* Dedicated WebGL container (no backdrop-blur siblings over canvas) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle cinema film vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.48) 100%)',
        }}
      />

      {/* Transition cut-to-black layer */}
      <div
        className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-150"
        style={{ opacity: fadeOpacity }}
      />

      {/* Top cinematic letterbox bar */}
      <div className="absolute top-0 inset-x-0 h-[10vh] min-h-[58px] max-h-[86px] bg-black/90 border-b border-white/10 px-4 sm:px-8 flex items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2 py-0.5 bg-amber-400 text-slate-950 font-extrabold text-[10px] tracking-widest uppercase shrink-0">
            TRAILER
          </span>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400 block truncate">
              {currentShot.tagEs} · {currentShot.tagEn}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleSkip();
          }}
          className="px-4 sm:px-5 py-2 min-h-[38px] bg-white hover:bg-amber-300 text-slate-950 font-extrabold text-xs tracking-wider uppercase cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          Saltar / Skip →
        </button>
      </div>

      {/* Lower-third bilingual cinematic caption */}
      <div className="absolute bottom-[13vh] sm:bottom-[14vh] left-4 sm:left-10 right-4 sm:right-10 max-w-2xl pointer-events-none z-10">
        <div className="border-l-4 border-amber-400 pl-4 py-1 bg-black/55">
          <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight drop-shadow">
            {currentShot.titleEs}{' '}
            <span className="text-sky-300 font-bold text-base sm:text-xl">
              / {currentShot.titleEn}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-100 mt-1">
            {currentShot.subEs}
          </p>
          <p className="text-[11px] sm:text-xs text-sky-200/90 mt-0.5">
            {currentShot.subEn}
          </p>
        </div>
      </div>

      {/* Bottom unified letterbox control dock */}
      <div className="absolute bottom-0 inset-x-0 h-[11vh] min-h-[66px] max-h-[88px] bg-black/92 border-t border-white/10 px-4 sm:px-8 flex flex-col justify-center gap-2 z-10">
        {/* Segmented shot progress bar */}
        <div className="flex items-center gap-1.5 w-full">
          {TRAILER_SHOTS.map((shot, idx) => {
            const start = (shotStartSec(idx) / TOTAL_DURATION_SEC) * 100;
            const width = (shot.durationSec / TOTAL_DURATION_SEC) * 100;
            const localFill =
              progressPct <= start
                ? 0
                : progressPct >= start + width
                  ? 100
                  : ((progressPct - start) / width) * 100;
            return (
              <button
                key={shot.id}
                type="button"
                title={`${shot.titleEs} / ${shot.titleEn}`}
                onClick={(e) => {
                  e.stopPropagation();
                  jumpToSecRef.current = shotStartSec(idx);
                }}
                style={{ width: `${width}%` }}
                className="h-2 bg-white/20 hover:bg-white/35 overflow-hidden cursor-pointer relative"
                aria-label={`Ir a escena ${idx + 1}: ${shot.titleEn}`}
              >
                <span
                  className="block h-full bg-amber-400"
                  style={{ width: `${localFill}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Minimal playback controls */}
        <div className="flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPaused((p) => !p);
              }}
              className="px-3 py-1 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-base leading-none">
                {paused ? 'play_arrow' : 'pause'}
              </span>
              <span className="hidden sm:inline">{paused ? 'Reanudar / Play' : 'Pausa / Pause'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                ensureAudio();
                setMuted((m) => !m);
              }}
              className="px-3 py-1 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-base leading-none">
                {muted ? 'volume_off' : 'volume_up'}
              </span>
              <span className="hidden sm:inline">{muted ? 'Sin sonido' : 'Audio'}</span>
            </button>
          </div>

          <span className="text-[11px] font-bold text-slate-400 tabular-nums">
            {shotIdx + 1} / {TRAILER_SHOTS.length} · ESC para saltar / ESC to skip
          </span>
        </div>
      </div>
    </div>
  );
}
