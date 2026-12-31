import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CarLivery, CircuitSpec, DisciplineId, TrackSkinId } from '../types';
import { buildCircuit3DWorld } from '../three/circuit3DBuilder';
import {
  afterDraw,
  detectSoftwareGl,
  disposeObject3D,
  ProceduralF1Handle,
} from '../three/f1Builder';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import {
  createCinematicComposer,
  createRaymarchedSkyDome,
  createVolumetricHeadlightRig,
  generateBiomeHDRIEnv,
  VolumetricHeadlightRig,
} from '../three/volumetricSkyAndEffects';
import {
  QualityTier,
  resolveRaceGraphicsProfile,
} from '../three/raceGraphicsConfig';
import {
  CockpitViewRig,
  createCockpitRigForDiscipline,
} from '../three/cockpitViewBuilder';
import { computePitBoxLateralOffset } from '../three/pitLanePath';
import { createPitCrewSystem, PitCrewCarState, PitCrewSystem } from '../three/pitCrewBuilder';
import { computeJackLiftAndPitch, type PitWheelId } from '../utils/pitStopPhysics';

function applyEnhancedPbrCarPaint(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material;
    if (!(mat instanceof THREE.MeshPhysicalMaterial)) return;
    if (mat.clearcoat >= 0.4) {
      mat.clearcoat = Math.min(1.0, Math.max(mat.clearcoat, 0.92));
      mat.clearcoatRoughness = Math.min(mat.clearcoatRoughness, 0.032);
      mat.envMapIntensity = Math.max(mat.envMapIntensity, 1.55);
      mat.reflectivity = 1.0;
      mat.needsUpdate = true;
    }
  });
}

export type CameraMode3D =
  | 'satelite'
  | 'seguir'
  | 'seguir2'
  | 'cockpit'
  | 'camara'
  | 'libre'
  | 'helicoptero'
  | 'panoramica';

export interface RaceCarSnapshotEntry {
  progress: number;
  lateralOffset: number;
  pitProgress: number;
  inPit: boolean;
  pitPhase: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
  pitBoxT: number;
  pitStopDurationSec?: number;
  pitStopElapsedSec?: number;
  pitDoubleStackWait?: boolean;
  pitFumbleSec?: number;
  pitFumbleWheel?: PitWheelId | null;
  drsActive: boolean;
  speedNorm: number;
  steerTarget: number;
  tyreCompound: 'S' | 'M' | 'H' | 'W';
  tyreWear: number;
}

export interface RaceSimSnapshot {
  prev: Record<string, RaceCarSnapshotEntry>;
  curr: Record<string, RaceCarSnapshotEntry>;
  alpha: number;
  simTimeSec: number;
  speedMult: number;
}

export interface RaceCar3DInput {
  id: string;
  driverIndex?: 1 | 2;
  vehicleDiscipline?: DisciplineId;
  vehicleTierIndex?: number;
  carClass?: 'HYP' | 'GT';
  shortName: string;
  position: number;
  teamColor: string;
  secondaryColor?: string;
  accentColor?: string;
  number: string;
  progress: number;
  lateralOffset?: number;
  inPit?: boolean;
  pitPhase?: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
  pitProgress?: number;
  pitBoxT?: number;
  pitStopDurationSec?: number;
  pitStopElapsedSec?: number;
  pitDoubleStackWait?: boolean;
  pitFumbleSec?: number;
  pitFumbleWheel?: PitWheelId | null;
  drsActive?: boolean;
  tyreCompound?: 'S' | 'M' | 'H' | 'W';
  tyreWear?: number;
  gapText?: string;
}

const _pos = new THREE.Vector3();
const _pos2 = new THREE.Vector3();
const _tang = new THREE.Vector3();
const _look = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _satAnchor = new THREE.Vector3();
const _splashDummy = new THREE.Object3D();
const _outroStartCam = new THREE.Vector3();
const _outroStartTarget = new THREE.Vector3();
const _outroGoalCam = new THREE.Vector3();
const _outroGoalTarget = new THREE.Vector3();
const _outroBox = new THREE.Box3();
const _outroSize = new THREE.Vector3();
const _panStartCam = new THREE.Vector3();
const _panStartTarget = new THREE.Vector3();
const _photoTarget = new THREE.Vector3();
const _photoCamPos = new THREE.Vector3();
const _photoRight = new THREE.Vector3();
const _panGoalCam = new THREE.Vector3();
const _panGoalTarget = new THREE.Vector3();
const _carForward = new THREE.Vector3();
const _carWorldPos = new THREE.Vector3();
const _tangAhead = new THREE.Vector3();
const _crossTmp = new THREE.Vector3();

const RIVAL_LIVERIES: CarLivery[] = [
  { primaryColor: '#e00600', secondaryColor: '#1a1a24', accentColor: '#ffdd50', number: '16', finish: 'brillo' },
  { primaryColor: '#ff8700', secondaryColor: '#12121d', accentColor: '#00f7ff', number: '4', finish: 'brillo' },
  { primaryColor: '#10b981', secondaryColor: '#0f172a', accentColor: '#fde047', number: '14', finish: 'carbono' },
  { primaryColor: '#2563eb', secondaryColor: '#0f172a', accentColor: '#f43f5e', number: '1', finish: 'mate' },
  { primaryColor: '#e2e8f0', secondaryColor: '#1e293b', accentColor: '#ef4444', number: '22', finish: 'brillo' },
];

const COMPOUND_COLOR: Record<'S' | 'M' | 'H' | 'W', string> = {
  S: '#ef4444',
  M: '#f59e0b',
  H: '#e2e8f0',
  W: '#0ea5e9',
};

const CAM_ZOOM_STORAGE_KEY = 'veloce_camera_zoom_v1';
const MIN_CAM_ZOOM = 0.28;
const MAX_CAM_ZOOM = 2.6;

function loadSavedCamZoom(): number {
  try {
    const raw = window.localStorage.getItem(CAM_ZOOM_STORAGE_KEY);
    if (!raw) return 1.0;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 1.0;
    return THREE.MathUtils.clamp(parsed, MIN_CAM_ZOOM, MAX_CAM_ZOOM);
  } catch {
    return 1.0;
  }
}

function saveCamZoom(val: number): void {
  try {
    window.localStorage.setItem(CAM_ZOOM_STORAGE_KEY, val.toFixed(3));
  } catch {
    // ignorar en entornos sin almacenamiento
  }
}

interface ManagedCar3D {
  id: string;
  driverIndex?: 1 | 2;
  vehicleDiscipline: DisciplineId;
  vehicleTierIndex: number;
  container: THREE.Group;
  proc: ProceduralF1Handle;
  headlights: VolumetricHeadlightRig;
  wheelMeshes: THREE.Object3D[];
  smoothProgress: number;
  smoothLateral: number;
  smoothPitProgress: number;
  lastRenderedProgress: number;
  lastRenderedPitProgress: number;
  smoothYawLead: number;
  wasInPit: boolean;
  lastCompound?: 'S' | 'M' | 'H' | 'W';
}

export function RaceTrack3D({
  circuit,
  discipline = 'monoplazas',
  seriesTierIndex = 2,
  trackSkin = 'default',
  isWideTrack = false,
  enduranceNightFactor = 0,
  playerLivery,
  playerTeamName = 'uRacer Racing Team',
  playerProgress,
  rivalProgress,
  drsActive = false,
  raceCars,
  defaultCamMode = 'seguir',
  camModeOverride,
  onCamModeChange,
  focusDriver = 'ambos',
  onFocusDriverChange,
  weather = 'soleado',
  flashbackMode = false,
  finishOutroActive = false,
  hideCameraDock = false,
  hideTopBadge = false,
  zoomHudClassName = 'bottom-2.5 right-2.5',
  className = 'w-full h-[360px] sm:h-[430px]',
  quality3D = 'media',
  simSnapshotRef,
  useExactCarLiveries = false,
}: {
  circuit: CircuitSpec;
  discipline?: DisciplineId;
  seriesTierIndex?: number;
  trackSkin?: TrackSkinId;
  isWideTrack?: boolean;
  enduranceNightFactor?: number;
  playerLivery: CarLivery;
  playerTeamName?: string;
  playerProgress: number;
  rivalProgress?: number;
  drsActive?: boolean;
  raceCars?: RaceCar3DInput[];
  defaultCamMode?: CameraMode3D;
  camModeOverride?: CameraMode3D;
  onCamModeChange?: (mode: CameraMode3D) => void;
  focusDriver?: 'ambos' | 1 | 2;
  onFocusDriverChange?: (slot: 'ambos' | 1 | 2) => void;
  weather?: 'soleado' | 'nublado' | 'lluvia';
  flashbackMode?: boolean;
  finishOutroActive?: boolean;
  hideCameraDock?: boolean;
  hideTopBadge?: boolean;
  zoomHudClassName?: string;
  className?: string;
  quality3D?: QualityTier | 'auto' | 'rendimiento';
  simSnapshotRef?: React.MutableRefObject<RaceSimSnapshot | null>;
  useExactCarLiveries?: boolean;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const domElemRef = useRef<HTMLCanvasElement | null>(null);
  const tag1Ref = useRef<HTMLButtonElement | null>(null);
  const tag2Ref = useRef<HTMLButtonElement | null>(null);
  const tag1TextRef = useRef<HTMLSpanElement | null>(null);
  const tag2TextRef = useRef<HTMLSpanElement | null>(null);
  const tag1CompRef = useRef<HTMLSpanElement | null>(null);
  const tag2CompRef = useRef<HTMLSpanElement | null>(null);

  const [internalCamMode, setInternalCamMode] = useState<CameraMode3D>(defaultCamMode);
  const [photoFlash, setPhotoFlash] = useState(false);
  const capturePhotoRef = useRef<(() => void) | null>(null);
  const camMode = camModeOverride ?? internalCamMode;
  const isPhotoMode = camMode === 'camara' || camMode === 'libre';
  const setCamMode = (next: CameraMode3D) => {
    if (onCamModeChange) onCamModeChange(next);
    else setInternalCamMode(next);
  };

  const handleCapturePhoto = () => {
    capturePhotoRef.current?.();
    setPhotoFlash(true);
    window.setTimeout(() => setPhotoFlash(false), 260);
  };

  const [userZoom, setUserZoom] = useState<number>(() => loadSavedCamZoom());
  const targetZoomRef = useRef<number>(userZoom);
  const zoomSaveTimerRef = useRef<number | null>(null);
  const zoomUiTimerRef = useRef<number | null>(null);

  const applyUserZoom = (nextRaw: number) => {
    const clamped = THREE.MathUtils.clamp(nextRaw, MIN_CAM_ZOOM, MAX_CAM_ZOOM);
    targetZoomRef.current = clamped;
    if (zoomUiTimerRef.current === null) {
      zoomUiTimerRef.current = window.setTimeout(() => {
        zoomUiTimerRef.current = null;
        setUserZoom(Number(targetZoomRef.current.toFixed(2)));
      }, 60);
    }
    if (zoomSaveTimerRef.current !== null) {
      window.clearTimeout(zoomSaveTimerRef.current);
    }
    zoomSaveTimerRef.current = window.setTimeout(() => {
      zoomSaveTimerRef.current = null;
      saveCamZoom(targetZoomRef.current);
    }, 180);
  };

  const [webglError, setWebglError] = useState(false);

  const stateRef = useRef({
    playerProgress,
    rivalProgress: rivalProgress ?? (playerProgress + 0.04) % 1,
    drsActive,
    raceCars,
    camMode,
    focusDriver,
    weather,
    flashbackMode,
    finishOutroActive,
    enduranceNightFactor,
    playerLivery,
    simSnapshotRef,
    useExactCarLiveries,
  });

  stateRef.current.playerProgress = playerProgress;
  stateRef.current.rivalProgress = rivalProgress ?? (playerProgress + 0.04) % 1;
  stateRef.current.drsActive = drsActive;
  stateRef.current.raceCars = raceCars;
  stateRef.current.camMode = camMode;
  stateRef.current.focusDriver = focusDriver;
  stateRef.current.weather = weather;
  stateRef.current.flashbackMode = flashbackMode;
  stateRef.current.finishOutroActive = finishOutroActive;
  stateRef.current.enduranceNightFactor = enduranceNightFactor;
  stateRef.current.playerLivery = playerLivery;
  stateRef.current.simSnapshotRef = simSnapshotRef;
  stateRef.current.useExactCarLiveries = useExactCarLiveries;

  const updateLiveryRef = useRef<((liv: CarLivery) => void) | null>(null);
  const isMultiCarMode = Boolean(raceCars && raceCars.length > 0);

  useEffect(() => {
    updateLiveryRef.current?.(playerLivery);
  }, [
    playerLivery.primaryColor,
    playerLivery.secondaryColor,
    playerLivery.accentColor,
    playerLivery.finish,
    playerLivery.number,
    playerLivery.helmetSkin,
  ]);

  useEffect(() => {
    if (domElemRef.current) {
      domElemRef.current.style.touchAction = isPhotoMode ? 'none' : 'pan-y';
    }
  }, [isPhotoMode]);

  useEffect(() => {
    return () => {
      if (zoomSaveTimerRef.current !== null) window.clearTimeout(zoomSaveTimerRef.current);
      if (zoomUiTimerRef.current !== null) window.clearTimeout(zoomUiTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();
    const gfx = resolveRaceGraphicsProfile(circuit.id, quality3D, isSoftwareGl);

    let viewW = Math.max(container.clientWidth, 320);
    let viewH = Math.max(container.clientHeight, 260);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: gfx.antialias,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }
    setWebglError(false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = flashbackMode ? 1.08 : gfx.isUpgradedTrack ? 1.02 : 0.98;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, gfx.pixelRatioCap)
    );
    renderer.setSize(viewW, viewH);
    renderer.shadowMap.enabled = gfx.shadowMapSize > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    domElemRef.current = renderer.domElement;
    renderer.domElement.style.touchAction = stateRef.current.camMode === 'libre' ? 'none' : 'pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const built = buildCircuit3DWorld(circuit, maxAniso, {
      trackSkin,
      wideTrack: Boolean(isWideTrack),
      sceneryDensity: gfx.sceneryDensity,
      upgradedInstancing: gfx.upgradedInstancing,
      trackTextureSize: gfx.trackTextureSize,
      enhancedTrackDetail: gfx.enhancedTrackAndAudio,
      playerColors: {
        primary: stateRef.current.playerLivery.primaryColor,
        secondary: stateRef.current.playerLivery.secondaryColor,
        accent: stateRef.current.playerLivery.accentColor,
        teamName: playerTeamName,
      },
    });

    const envTarget = gfx.hdriSkyEnabled
      ? generateBiomeHDRIEnv(renderer, built.biome, {
          flashbackMode,
          weather: stateRef.current.weather,
          blur: gfx.hdriBlur,
          extraReflectionStrips: gfx.isUpgradedTrack && gfx.tier === 'alta',
        })
      : null;
    if (envTarget) {
      scene.environment = envTarget.texture;
      scene.environmentIntensity = built.biome.isNight
        ? 0.92
        : gfx.isUpgradedTrack && gfx.enhancedPbrPaint
          ? 1.24
          : 1.08;
    }

    // Métricas espaciales reales del circuito para escalar cámaras, niebla, sombras y lluvia proporcionalmente
    const circuitCenter = new THREE.Vector3();
    _outroBox.makeEmpty();
    for (let i = 0; i < 64; i++) {
      _outroBox.expandByPoint(built.curve.getPointAt(i / 64, _pos));
    }
    _outroBox.getCenter(circuitCenter);
    _outroBox.getSize(_outroSize);
    const circuitRadius = Math.max(115, Math.hypot(_outroSize.x, _outroSize.z) * 0.52);
    const trackLength = Math.max(400, built.curve.getLength());
    const lengthScale = THREE.MathUtils.clamp(trackLength / 780, 1.35, 2.65);
    const radiusScale = THREE.MathUtils.clamp(circuitRadius / 160, 1.35, 2.55);
    const widthScale = built.trackHalfWidth / 2.7;
    const trackCamScale = THREE.MathUtils.clamp(
      radiusScale * 0.45 + lengthScale * 0.30 + widthScale * 0.25,
      1.45,
      2.45
    );

    // ALTURA Y ZOOM PREDETERMINADOS AMPLIOS (el usuario puede ajustarlos con rueda o pellizco/dedo)
    const satOffsetX = 22.0 * trackCamScale;
    const satOffsetY = 52.0 * trackCamScale;
    const satOffsetZ = 36.0 * trackCamScale;
    const duoFrameDist = 62 * trackCamScale;

    const chaseBack = 9.8 + built.trackHalfWidth * 0.85 + trackCamScale * 1.1;
    const chaseHeight = 3.9 + built.trackHalfWidth * 0.65 + trackCamScale * 0.85;
    const chaseLookAhead = 11.5 + trackCamScale * 5.8;

    const heliRadius = 22.5 * trackCamScale;
    const heliHeight = 19.5 * trackCamScale;

    const panDistOut = circuitRadius * 1.62;
    const panHeight = circuitRadius * 1.44;

    const fogDistScale = THREE.MathUtils.clamp(210 / circuitRadius, 0.42, 0.95);
    const rainSpread = 240 * Math.max(1, trackCamScale * 0.85);
    const rainCeiling = Math.max(76, satOffsetY * 0.9);
    const splashSpread = 145 * Math.max(1, trackCamScale * 0.85);

    const isCustomSkin = trackSkin !== 'default';
    const baseSkyColor = flashbackMode
      ? new THREE.Color(0xd66a22)
      : built.skyColor.clone();
    const cloudSkyColor = flashbackMode
      ? new THREE.Color(0xb3521c)
      : isCustomSkin
        ? built.skyColor.clone().multiplyScalar(0.76)
        : new THREE.Color(
            built.isNight
              ? built.isDesert
                ? 0x100c14
                : 0x060a14
              : built.isDesert
                ? 0x6e543d
                : 0x263140
          );
    const rainSkyColor = flashbackMode
      ? new THREE.Color(0x8d4119)
      : isCustomSkin
        ? built.skyColor.clone().multiplyScalar(0.56)
        : new THREE.Color(
            built.isNight
              ? 0x040710
              : built.isDesert
                ? 0x4f3d2c
                : 0x1a2330
          );
    const duskSkyColor = new THREE.Color(flashbackMode ? 0x8f3412 : 0x3a1c28);
    const nightEnduranceColor = new THREE.Color(flashbackMode ? 0x5c230e : 0x050814);
    const activeSky = baseSkyColor.clone();
    scene.background = activeSky;
    const baseFogDensity =
      (flashbackMode ? 0.00088 : built.biome.fogDensity) * fogDistScale;
    const fog = new THREE.FogExp2(activeSky.getHex(), baseFogDensity);
    scene.fog = fog;
    scene.add(built.worldGroup);
    const pitCrewSystem: PitCrewSystem | null = built.pitLaneSpec.upgraded
      ? createPitCrewSystem(built.pitCurve, built.pitAwaySign, built.pitLaneSpec)
      : null;
    if (pitCrewSystem) {
      scene.add(pitCrewSystem.group);
    }
    const pitCrewCarsScratch: PitCrewCarState[] = [];

    const skyDome = createRaymarchedSkyDome(
      built.biome,
      Math.max(2000, circuitRadius * 5.2)
    );
    scene.add(skyDome.mesh);

    // Iluminación balanceada basada en el bioma del circuito (y override cálido en flashback)
    const hemi = new THREE.HemisphereLight(
      flashbackMode ? 0xffbf7a : built.biome.hemiSky,
      flashbackMode ? 0x4d2814 : built.biome.hemiGround,
      flashbackMode ? 0.95 : built.biome.hemiIntensity
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      flashbackMode ? 0xffab52 : built.biome.sunColor,
      flashbackMode ? 1.7 : built.biome.sunIntensity
    );
    const baseSunDir = new THREE.Vector3(...built.biome.sunDir).normalize();
    if (flashbackMode) {
      sun.position.set(165, 135, 130);
    } else {
      sun.position.copy(baseSunDir).multiplyScalar(225);
    }
    if (gfx.shadowMapSize > 0) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(gfx.shadowMapSize, gfx.shadowMapSize);
      sun.shadow.radius = gfx.shadowRadius;
      sun.shadow.camera.near = 15;
      const d = gfx.shadowFollowHero
        ? Math.min(145, Math.max(85, built.trackHalfWidth * 22))
        : Math.min(420, Math.max(290, circuitRadius * 1.02));
      sun.shadow.camera.far = gfx.shadowFollowHero ? 420 : Math.max(720, circuitRadius * 2.4);
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = gfx.shadowFollowHero ? -0.00035 : -0.0005;
      sun.shadow.normalBias = gfx.shadowFollowHero ? 0.018 : 0.025;
      if (gfx.shadowFollowHero) {
        scene.add(sun.target);
      }
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(
      flashbackMode ? 0xff701f : built.biome.rimColor,
      flashbackMode ? 0.78 : built.biome.rimIntensity
    );
    rim.position.set(-190, 70, -160);
    scene.add(rim);

    // Sol cálido y halo naranja en el horizonte durante el flashback del prólogo
    if (flashbackMode) {
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(42, 24, 16),
        new THREE.MeshBasicMaterial({ color: 0xffc36b, fog: false })
      );
      sunOrb.position.set(-340, 128, -390);
      scene.add(sunOrb);

      const sunHalo = new THREE.Mesh(
        new THREE.SphereGeometry(84, 24, 16),
        new THREE.MeshBasicMaterial({
          color: 0xff7b24,
          transparent: true,
          opacity: 0.28,
          fog: false,
          depthWrite: false,
        })
      );
      sunHalo.position.copy(sunOrb.position);
      scene.add(sunHalo);
    }

    const camera = new THREE.PerspectiveCamera(
      46,
      viewW / viewH,
      0.5,
      Math.max(2800, circuitRadius * 7.5)
    );
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = Math.max(7, built.trackHalfWidth * 1.9);
    controls.maxDistance = Math.max(900, circuitRadius * 3.0);
    controls.enabled = false;

    // Control interactivo de zoom (rueda del ratón y pellizco táctil con 2 dedos)
    let pinchActive = false;
    let lastPinchDist = 0;

    const getPinchDist = (touches: TouchList) => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    };

    const onWheelZoom = (e: WheelEvent) => {
      const mode = stateRef.current.camMode;
      if (mode === 'libre' || mode === 'panoramica' || stateRef.current.finishOutroActive) return;
      e.preventDefault();
      const clampedDelta = THREE.MathUtils.clamp(e.deltaY, -120, 120);
      applyUserZoom(targetZoomRef.current * Math.exp(clampedDelta * 0.0014));
    };

    const onTouchStartZoom = (e: TouchEvent) => {
      const mode = stateRef.current.camMode;
      if (mode === 'libre' || mode === 'panoramica' || stateRef.current.finishOutroActive) {
        pinchActive = false;
        return;
      }
      if (e.touches.length === 2) {
        pinchActive = true;
        lastPinchDist = Math.max(8, getPinchDist(e.touches));
      } else {
        pinchActive = false;
      }
    };

    const onTouchMoveZoom = (e: TouchEvent) => {
      if (!pinchActive || e.touches.length !== 2) return;
      const mode = stateRef.current.camMode;
      if (mode === 'libre' || mode === 'panoramica' || stateRef.current.finishOutroActive) {
        pinchActive = false;
        return;
      }
      e.preventDefault();
      const dist = Math.max(8, getPinchDist(e.touches));
      const ratio = THREE.MathUtils.clamp(lastPinchDist / dist, 0.75, 1.35);
      lastPinchDist = dist;
      applyUserZoom(targetZoomRef.current * ratio);
    };

    const onTouchEndZoom = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchActive = false;
      }
    };

    renderer.domElement.addEventListener('wheel', onWheelZoom, { passive: false });
    renderer.domElement.addEventListener('touchstart', onTouchStartZoom, { passive: true });
    renderer.domElement.addEventListener('touchmove', onTouchMoveZoom, { passive: false });
    renderer.domElement.addEventListener('touchend', onTouchEndZoom, { passive: true });
    renderer.domElement.addEventListener('touchcancel', onTouchEndZoom, { passive: true });

    // ---------------------------------------------------------
    // SISTEMA DE LLUVIA 3D (Gotas cayendo + salpicaduras al impactar en el suelo)
    // ---------------------------------------------------------
    const rainGroup = new THREE.Group();
    rainGroup.visible = false;
    scene.add(rainGroup);

    const RAIN_DROP_COUNT = 520;
    const rainPositions = new Float32Array(RAIN_DROP_COUNT * 6);
    const rainSeeds = new Float32Array(RAIN_DROP_COUNT * 4); // relX, y, relZ, speed
    for (let i = 0; i < RAIN_DROP_COUNT; i++) {
      const rx = (((i * 73) % 1000) / 1000 - 0.5) * rainSpread;
      const ry = (((i * 211) % 1000) / 1000) * rainCeiling;
      const rz = (((i * 389) % 1000) / 1000 - 0.5) * rainSpread;
      const spd = 38 + (i % 7) * 2.8;
      rainSeeds[i * 4] = rx;
      rainSeeds[i * 4 + 1] = ry;
      rainSeeds[i * 4 + 2] = rz;
      rainSeeds[i * 4 + 3] = spd;
    }
    const rainLinesGeo = new THREE.BufferGeometry();
    const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainPosAttr.setUsage(THREE.DynamicDrawUsage);
    rainLinesGeo.setAttribute('position', rainPosAttr);
    const rainLinesMat = new THREE.LineBasicMaterial({
      color: 0xcbe7ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainLinesGeo, rainLinesMat);
    rainLines.frustumCulled = false;
    rainGroup.add(rainLines);

    const SPLASH_COUNT = 140;
    const splashGeo = new THREE.RingGeometry(0.14, 0.3, 12);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_COUNT);
    splashInst.frustumCulled = false;
    const splashData = new Float32Array(SPLASH_COUNT * 4); // relX, relZ, phase, rate
    for (let i = 0; i < SPLASH_COUNT; i++) {
      splashData[i * 4] = (((i * 127) % 1000) / 1000 - 0.5) * splashSpread;
      splashData[i * 4 + 1] = (((i * 313) % 1000) / 1000 - 0.5) * splashSpread;
      splashData[i * 4 + 2] = (i % SPLASH_COUNT) / SPLASH_COUNT;
      splashData[i * 4 + 3] = 2.1 + (i % 5) * 0.35;
    }
    rainGroup.add(splashInst);

    // ---------------------------------------------------------
    // MODO A: Coches simples heredados (Prólogo 1986 / Qualy / Preview)
    // ---------------------------------------------------------
    const playerContainer = new THREE.Group();
    const defaultPlayerCar = buildVehicleByDiscipline(
      discipline,
      stateRef.current.playerLivery,
      seriesTierIndex
    );
    if (gfx.enhancedPbrPaint) applyEnhancedPbrCarPaint(defaultPlayerCar.group);
    playerContainer.add(defaultPlayerCar.group);
    const playerHeadlights = createVolumetricHeadlightRig(0xfff3cf, 15.5);
    if (gfx.headlightMode === 'spotlight') {
      playerHeadlights.attachSpotLight?.(true);
    }
    playerContainer.add(playerHeadlights.group);
    scene.add(playerContainer);

    let playerWheelMeshes: THREE.Object3D[] = defaultPlayerCar.wheelMeshes;

    const rivalMain = buildVehicleByDiscipline(discipline, RIVAL_LIVERIES[0], seriesTierIndex);
    if (gfx.enhancedPbrPaint) applyEnhancedPbrCarPaint(rivalMain.group);
    const rivalHeadlights = createVolumetricHeadlightRig(0xfff3cf, 14.5);
    rivalMain.group.add(rivalHeadlights.group);
    scene.add(rivalMain.group);

    const packCars = RIVAL_LIVERIES.slice(1).map((liv, idx) => {
      const car = buildVehicleByDiscipline(discipline, liv, seriesTierIndex);
      const headlights = createVolumetricHeadlightRig(0xfff3cf, 14.0);
      car.group.add(headlights.group);
      scene.add(car.group);
      return {
        car,
        headlights,
        offset: 0.14 + idx * 0.18,
        speedBias: 0.94 + idx * 0.025,
        laneOffset: idx % 2 === 0 ? -1.4 : 1.4,
      };
    });

    // ---------------------------------------------------------
    // MODO B: Pool dinámico de 20 monoplazas para Carrera Satélite
    // ---------------------------------------------------------
    const multiCarGroup = new THREE.Group();
    scene.add(multiCarGroup);
    const carPool = new Map<string, ManagedCar3D>();

    const getOrCreateManagedCar = (input: RaceCar3DInput, totalCarsCount = 20): ManagedCar3D => {
      const targetDisc = input.vehicleDiscipline ?? discipline;
      const targetTier = input.vehicleTierIndex ?? seriesTierIndex;
      const existing = carPool.get(input.id);
      if (
        existing &&
        existing.vehicleDiscipline === targetDisc &&
        existing.vehicleTierIndex === targetTier
      ) {
        return existing;
      }
      if (existing) {
        multiCarGroup.remove(existing.container);
        disposeObject3D(existing.container);
        carPool.delete(input.id);
      }

      const isP = Boolean(input.driverIndex);
      const liv: CarLivery =
        isP && !stateRef.current.useExactCarLiveries
          ? {
              ...stateRef.current.playerLivery,
              accentColor:
                input.driverIndex === 2 ? '#facc15' : stateRef.current.playerLivery.accentColor,
              number: input.number,
            }
          : {
              primaryColor: input.teamColor,
              secondaryColor: input.secondaryColor ?? '#181824',
              accentColor: input.accentColor ?? '#f8fafc',
              number: input.number,
              finish: 'brillo',
            };

      const containerObj = new THREE.Group();
      const proc = buildVehicleByDiscipline(targetDisc, liv, targetTier);
      if (totalCarsCount > 24 && !isP) {
        proc.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = false;
          }
        });
      }
      if (gfx.enhancedPbrPaint) applyEnhancedPbrCarPaint(proc.group);
      containerObj.add(proc.group);

      if (isP) {
        // Sutil marca T-Cam identificativa sobre el roll-hoop
        const tCamColor = input.driverIndex === 2 ? 0xfacc15 : 0x00f7ff;
        const tCam = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.065, 0.12),
          new THREE.MeshStandardMaterial({
            color: tCamColor,
            emissive: tCamColor,
            emissiveIntensity: 1.0,
          })
        );
        tCam.position.set(0, 1.02, -0.38);
        proc.group.add(tCam);
      }

      const headlights = createVolumetricHeadlightRig(0xfff3cf, 15.0);
      if (gfx.headlightMode === 'spotlight' && input.driverIndex === 1) {
        headlights.attachSpotLight?.(true);
      }
      containerObj.add(headlights.group);

      multiCarGroup.add(containerObj);
      const entry: ManagedCar3D = {
        id: input.id,
        driverIndex: input.driverIndex,
        vehicleDiscipline: targetDisc,
        vehicleTierIndex: targetTier,
        container: containerObj,
        proc,
        headlights,
        wheelMeshes: proc.wheelMeshes,
        smoothProgress: input.progress,
        smoothLateral: input.lateralOffset ?? 0,
        smoothPitProgress: input.pitProgress ?? 0,
        lastRenderedProgress: input.progress,
        lastRenderedPitProgress: input.pitProgress ?? 0,
        smoothYawLead: 0,
        wasInPit: Boolean(input.inPit),
        lastCompound: input.tyreCompound,
      };
      if (input.tyreCompound) {
        proc.updateTyreCompound?.(input.tyreCompound);
      }
      carPool.set(input.id, entry);
      return entry;
    };

    // First-person cockpit rigs cached per vehicle class (F1, GT, Hypercar) so multiclass races switch cleanly
    const cockpitRigs = new Map<DisciplineId, CockpitViewRig>();
    let activeCockpitRig: CockpitViewRig | null = null;
    let cockpitHost: THREE.Object3D | null = null;
    let cockpitCamAttached = false;
    let hiddenExteriorMeshes: THREE.Object3D[] = [];
    let smoothCockpitYaw = 0;
    let smoothCockpitPitch = 0;
    let prevHeroSpeedNorm = 0.85;

    const getOrCreateCockpitRig = (
      disc: DisciplineId,
      primaryHex: string,
      accentHex: string
    ): CockpitViewRig => {
      const existing = cockpitRigs.get(disc);
      if (existing) return existing;
      const created = createCockpitRigForDiscipline(disc, primaryHex, accentHex);
      created.root.visible = false;
      cockpitRigs.set(disc, created);
      return created;
    };

    const restoreHiddenExterior = () => {
      for (let i = 0; i < hiddenExteriorMeshes.length; i++) {
        hiddenExteriorMeshes[i].visible = true;
      }
      hiddenExteriorMeshes = [];
    };

    const detachCockpitCamera = () => {
      if (cockpitCamAttached) {
        scene.add(camera);
        camera.rotation.set(0, 0, 0);
        camera.near = 0.5;
        camera.fov = 46;
        camera.updateProjectionMatrix();
        cockpitCamAttached = false;
      }
      if (cockpitHost && activeCockpitRig) {
        cockpitHost.remove(activeCockpitRig.root);
      }
      if (activeCockpitRig) {
        activeCockpitRig.root.visible = false;
      }
      cockpitHost = null;
      restoreHiddenExterior();
    };

    const attachCockpitToCar = (
      hostObj: THREE.Object3D,
      disc: DisciplineId,
      primaryHex: string,
      accentHex: string
    ) => {
      const nextRig = getOrCreateCockpitRig(disc, primaryHex, accentHex);
      const rigChanged = activeCockpitRig !== nextRig;
      const hostChanged = cockpitHost !== hostObj;

      if (hostChanged || rigChanged) {
        if (cockpitHost && activeCockpitRig) {
          cockpitHost.remove(activeCockpitRig.root);
          activeCockpitRig.root.visible = false;
        }
        restoreHiddenExterior();
        activeCockpitRig = nextRig;
        hostObj.add(nextRig.root);
        cockpitHost = hostObj;

        const hideSet = new Set(nextRig.hiddenExteriorNames);
        hostObj.traverse((child) => {
          if (hideSet.has(child.name) && child.visible) {
            child.visible = false;
            hiddenExteriorMeshes.push(child);
          }
        });
        nextRig.updateColors(primaryHex, accentHex);
        if (cockpitCamAttached) {
          nextRig.eyeMount.add(camera);
          camera.position.set(0, 0, 0);
          camera.rotation.set(0, 0, 0);
          camera.near = 0.05;
          camera.fov = nextRig.fov;
          camera.updateProjectionMatrix();
          smoothCockpitYaw = 0;
          smoothCockpitPitch = 0;
        }
      }

      nextRig.root.visible = true;
      if (!cockpitCamAttached) {
        nextRig.eyeMount.add(camera);
        // Zero position lerp: camera is hard-parented to driver eye position
        camera.position.set(0, 0, 0);
        camera.rotation.set(0, 0, 0);
        camera.near = 0.05;
        camera.fov = nextRig.fov;
        camera.updateProjectionMatrix();
        cockpitCamAttached = true;
        smoothCockpitYaw = 0;
        smoothCockpitPitch = 0;
      }
      return nextRig;
    };

    updateLiveryRef.current = (nextLiv) => {
      defaultPlayerCar.updateLivery(nextLiv);
      cockpitRigs.forEach((rig) => {
        rig.updateColors(nextLiv.primaryColor, nextLiv.accentColor);
      });
      if (!stateRef.current.useExactCarLiveries) {
        carPool.forEach((entry) => {
          if (entry.driverIndex) {
            entry.proc.updateLivery({
              ...nextLiv,
              accentColor: entry.driverIndex === 2 ? '#facc15' : nextLiv.accentColor,
            });
          }
        });
      }
    };

    // Posición inicial de cámara proporcional al trazado según modo por defecto y zoom guardado
    const initPt = built.curve.getPointAt(built.startT);
    const initTan = built.curve.getTangentAt(built.startT).normalize();
    const initZoom = targetZoomRef.current;
    if (stateRef.current.camMode === 'satelite') {
      camera.position.set(
        initPt.x + satOffsetX * initZoom,
        initPt.y + satOffsetY * initZoom,
        initPt.z + satOffsetZ * initZoom
      );
      camera.lookAt(initPt);
      controls.target.copy(initPt);
    } else if (stateRef.current.camMode === 'panoramica') {
      camera.position.set(
        initPt.x + satOffsetX * 0.45,
        initPt.y + satOffsetY * 0.45,
        initPt.z + satOffsetZ * 0.45
      );
      camera.lookAt(initPt);
      controls.target.copy(initPt);
    } else if (stateRef.current.camMode === 'camara' || stateRef.current.camMode === 'libre') {
      _photoRight.crossVectors(initTan, _up).normalize();
      camera.position
        .copy(initPt)
        .addScaledVector(initTan, 4.4)
        .addScaledVector(_photoRight, 3.6);
      camera.position.y += 1.65;
      controls.target.copy(initPt);
      controls.target.y += 0.75;
      camera.lookAt(controls.target);
    } else if (stateRef.current.camMode === 'helicoptero') {
      camera.position.set(
        initPt.x + heliRadius * initZoom,
        initPt.y + heliHeight * initZoom,
        initPt.z
      );
      camera.lookAt(initPt);
      controls.target.copy(initPt);
    } else {
      const chaseZoom = Math.pow(initZoom, 0.72);
      camera.position.copy(initPt).addScaledVector(initTan, -chaseBack * chaseZoom);
      camera.position.y += chaseHeight * chaseZoom;
      _look.copy(initPt).addScaledVector(initTan, chaseLookAhead);
      _look.y += 1.05;
      camera.lookAt(_look);
      controls.target.copy(_look);
    }

    const cinematic = createCinematicComposer(
      renderer,
      scene,
      camera,
      viewW,
      viewH,
      isSoftwareGl,
      built.biome.grade,
      {
        enablePost: gfx.colorGradingEnabled,
        bloomScale: gfx.bloomScale,
      }
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const timer = new THREE.Timer();
    timer.connect(document);
    let smoothPlayerProgress = stateRef.current.playerProgress;
    let smoothRivalProgress = stateRef.current.rivalProgress;
    let smoothZoom = initZoom;
    let orbitYaw = 0;

    let outroActive = false;
    let outroElapsed = 0;
    let outroBaseAngle = 0;
    let panActive = false;
    let panElapsed = 0;
    let panBaseAngle = 0;
    let photoFramed = false;

    capturePhotoRef.current = () => {
      try {
        cinematic.render(timer.getElapsed());
        const url = renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `apex-foto-${Date.now()}.png`;
        link.click();
      } catch {
        // Ignore if canvas export is restricted
      }
    };

    let lastTag1Html = '';
    let lastTag2Html = '';
    let lastTag1Comp = '';
    let lastTag2Comp = '';

    const placeCarOnCurve = (
      obj: THREE.Object3D,
      tNorm: number,
      lateralOffset: number,
      wheelSpinRad: number,
      wheels: THREE.Object3D[],
      lateralVelLead = 0
    ) => {
      const t = ((tNorm % 1) + 1) % 1;
      built.curve.getPointAt(t, _pos);
      built.curve.getTangentAt(t, _tang).normalize();
      _right.crossVectors(_tang, _up).normalize();
      obj.position.copy(_pos).addScaledVector(_right, lateralOffset);
      const clampedLead = Math.max(-2.6, Math.min(2.6, lateralVelLead));
      _look
        .copy(obj.position)
        .addScaledVector(_tang, 9.5)
        .addScaledVector(_right, clampedLead);
      obj.lookAt(_look);
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x += wheelSpinRad;
      }
    };

    const computePitLateralOffset = (tPit: number, boxT: number): number => {
      return computePitBoxLateralOffset(tPit, boxT, built.pitAwaySign, built.pitLaneSpec);
    };

    const placeCarOnPitCurve = (
      obj: THREE.Object3D,
      pitT: number,
      boxT: number,
      wheelSpinRad: number,
      wheels: THREE.Object3D[]
    ) => {
      const t = Math.max(0.001, Math.min(0.999, pitT));
      const lat = computePitLateralOffset(t, boxT);
      built.pitCurve.getPointAt(t, _pos);
      built.pitCurve.getTangentAt(t, _tang).normalize();
      _right.crossVectors(_tang, _up).normalize();
      obj.position.copy(_pos).addScaledVector(_right, lat);

      // Muestrear punto adelantado sobre la trayectoria real para un giro natural al entrar/salir del box
      const lookStep = built.pitLaneSpec.upgraded ? 0.022 : 0.018;
      const tAhead = Math.min(0.999, t + lookStep);
      const tBehind = Math.max(0.001, t - lookStep * 0.5);
      if (built.pitLaneSpec.upgraded && Math.abs(t - boxT) <= built.pitLaneSpec.boxHoldHalfSpan) {
        // Dentro del cajón: alinear perfectamente recto con las líneas de parada
        _look.copy(obj.position).addScaledVector(_tang, 10.0);
      } else if (tAhead > t + 0.002) {
        const latAhead = computePitLateralOffset(tAhead, boxT);
        built.pitCurve.getPointAt(tAhead, _pos2);
        built.pitCurve.getTangentAt(tAhead, _look).normalize();
        _right.crossVectors(_look, _up).normalize();
        _look.copy(_pos2).addScaledVector(_right, latAhead);
      } else {
        const latBehind = computePitLateralOffset(tBehind, boxT);
        built.pitCurve.getPointAt(tBehind, _pos2);
        built.pitCurve.getTangentAt(tBehind, _look).normalize();
        _right.crossVectors(_look, _up).normalize();
        _pos2.addScaledVector(_right, latBehind);
        _look.copy(obj.position).sub(_pos2).normalize().add(obj.position);
      }
      obj.lookAt(_look);

      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x += wheelSpinRad;
      }
    };

    const shortestWrapDelta = (current: number, target: number) => {
      let d = (target - current) % 1;
      if (d > 0.5) d -= 1;
      if (d < -0.5) d += 1;
      return d;
    };

    const updateFloatingTag = (
      btn: HTMLButtonElement | null,
      textEl: HTMLSpanElement | null,
      compEl: HTMLSpanElement | null,
      carInput: RaceCar3DInput | undefined,
      obj: THREE.Object3D | undefined,
      lastText: string,
      lastComp: string,
      extraOffsetY: number
    ): { px: number; py: number; visible: boolean; nextText: string; nextComp: string } => {
      if (!btn || !textEl || !compEl || !carInput || !obj) {
        if (btn) btn.style.opacity = '0';
        return { px: 0, py: 0, visible: false, nextText: lastText, nextComp: lastComp };
      }
      _proj.copy(obj.position);
      _proj.y += 2.0;
      _proj.project(camera);
      if (_proj.z > 1 || _proj.z < -1) {
        btn.style.opacity = '0';
        return { px: 0, py: 0, visible: false, nextText: lastText, nextComp: lastComp };
      }

      const rawX = (_proj.x * 0.5 + 0.5) * viewW;
      const rawY = (-_proj.y * 0.5 + 0.5) * viewH + extraOffsetY;
      const px = Math.max(92, Math.min(viewW - 92, rawX));
      const py = Math.max(36, Math.min(viewH - 28, rawY));

      btn.style.opacity = '1';
      btn.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;

      const comp = carInput.tyreCompound ?? 'M';
      if (comp !== lastComp) {
        compEl.textContent = comp;
        compEl.style.backgroundColor = COMPOUND_COLOR[comp];
        compEl.style.color = comp === 'H' ? '#0f172a' : '#ffffff';
      }

      const wearStr =
        typeof carInput.tyreWear === 'number' ? `${Math.round(carInput.tyreWear)}%` : '';
      const gap = carInput.inPit ? 'BOXES' : carInput.gapText ?? '';
      const nextText = `${carInput.position} | ${carInput.shortName} ${wearStr} ${gap}`.trim();
      if (nextText !== lastText) {
        textEl.textContent = nextText;
      }

      return { px, py, visible: true, nextText, nextComp: comp };
    };

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.1);
      const elapsed = timer.getElapsed();

      const s = stateRef.current;

      // Clima dinámico y ciclo día/atardecer/noche para Resistencia
      const nf = Math.max(0, Math.min(1, s.enduranceNightFactor ?? 0));
      const baseTarget =
        s.weather === 'lluvia'
          ? rainSkyColor
          : s.weather === 'nublado'
            ? cloudSkyColor
            : baseSkyColor;
      const desiredSky = baseTarget.clone();
      if (
        nf > 0 &&
        trackSkin !== 'galactic' &&
        trackSkin !== 'lunar_base' &&
        trackSkin !== 'orbital_station' &&
        trackSkin !== 'underwater_abyss'
      ) {
        if (nf < 0.5) {
          desiredSky.lerp(duskSkyColor, nf * 2);
        } else {
          desiredSky.copy(duskSkyColor).lerp(nightEnduranceColor, (nf - 0.5) * 2);
        }
      }
      activeSky.lerp(desiredSky, Math.min(1, dt * 2.5));
      fog.color.copy(activeSky);
      smoothZoom = THREE.MathUtils.damp(smoothZoom, targetZoomRef.current, 10, dt);
      const isAerialOverview = s.finishOutroActive || s.camMode === 'panoramica';
      const zoomFogRelief = isAerialOverview
        ? 0.62
        : 1 / Math.max(1, Math.pow(smoothZoom, 0.55));
      const targetFog =
        (s.weather === 'lluvia' ? baseFogDensity * 1.55 : baseFogDensity) * zoomFogRelief;
      fog.density = THREE.MathUtils.lerp(fog.density, targetFog, Math.min(1, dt * 2.2));
      const dayIntensity = s.flashbackMode
        ? s.weather === 'lluvia'
          ? 1.2
          : s.weather === 'nublado'
            ? 1.4
            : 1.7
        : s.weather === 'lluvia'
          ? built.isNight
            ? 0.9
            : 0.95
          : s.weather === 'nublado'
            ? 1.15
            : built.isNight
              ? 1.25
              : 1.55;
      sun.intensity = THREE.MathUtils.lerp(
        sun.intensity,
        dayIntensity * (1 - nf * (s.flashbackMode ? 0.35 : 0.52)),
        Math.min(1, dt * 2.5)
      );

      const multiCars = s.raceCars;
      const useMulti = Boolean(multiCars && multiCars.length > 0);

      playerContainer.visible = !useMulti;
      rivalMain.group.visible = !useMulti;
      packCars.forEach((pk) => {
        pk.car.group.visible = !useMulti;
      });
      multiCarGroup.visible = useMulti;

      // Animar entorno 3D (tráfico en autopistas y luces nocturnas) sin asignaciones por frame
      built.updateWorld?.(dt, elapsed, nf);

      let p1Entry: ManagedCar3D | undefined;
      let p2Entry: ManagedCar3D | undefined;
      let p1Input: RaceCar3DInput | undefined;
      let p2Input: RaceCar3DInput | undefined;

      // Intensidad de faros volumétricos direccionales (noche, atardecer de resistencia y lluvia)
      const hlTarget =
        gfx.headlightMode === 'off'
          ? 0
          : built.isNight
            ? 1.15
            : nf > 0.15
              ? THREE.MathUtils.clamp((nf - 0.15) * 1.65, 0, 1.15)
              : s.weather === 'lluvia'
                ? 0.55
                : 0;

      const simSnap = s.simSnapshotRef?.current ?? null;
      const WHEEL_RADIUS = 0.34;
      const sampleSignedCurvature = (tNorm: number): number => {
        const t0 = ((tNorm % 1) + 1) % 1;
        const t1 = ((tNorm + 0.011) % 1 + 1) % 1;
        built.curve.getTangentAt(t0, _tang).normalize();
        built.curve.getTangentAt(t1, _tangAhead).normalize();
        _crossTmp.crossVectors(_tang, _tangAhead);
        // Cross Y < 0 => curving RIGHT in our Y-up +Z-forward world
        return THREE.MathUtils.clamp(-_crossTmp.y * 14.5, -1, 1);
      };

      let heroSpeedNorm = 0.88;
      let heroSteerTarget = 0;
      let heroDrs = s.drsActive;
      let heroInPit = false;

      if (pitCrewSystem) {
        pitCrewCarsScratch.length = 0;
      }
      if (useMulti && multiCars) {
        for (let i = 0; i < multiCars.length; i++) {
          const mc = multiCars[i];
          const entry = getOrCreateManagedCar(mc, multiCars.length);
          entry.headlights.setIntensity(hlTarget);
          if (mc.tyreCompound && entry.lastCompound !== mc.tyreCompound) {
            entry.lastCompound = mc.tyreCompound;
            entry.proc.updateTyreCompound?.(mc.tyreCompound);
          }

          const snapPrev = simSnap?.prev[mc.id];
          const snapCurr = simSnap?.curr[mc.id];
          const hasSnap = Boolean(snapPrev && snapCurr && simSnap);
          const alpha = simSnap?.alpha ?? 1;

          const activeInPit = hasSnap
            ? snapCurr!.inPit && snapCurr!.pitPhase !== 'none'
            : Boolean(mc.inPit && mc.pitPhase && mc.pitPhase !== 'none');

          if (activeInPit) {
            const pitBoxT = hasSnap ? snapCurr!.pitBoxT : mc.pitBoxT ?? 0.34;
            const pitPhase = hasSnap ? snapCurr!.pitPhase : mc.pitPhase;
            let pitP: number;
            if (hasSnap && snapPrev!.inPit) {
              pitP = THREE.MathUtils.lerp(snapPrev!.pitProgress, snapCurr!.pitProgress, alpha);
            } else {
              const targetPitP = hasSnap ? snapCurr!.pitProgress : mc.pitProgress ?? 0;
              pitP = !entry.wasInPit
                ? targetPitP
                : THREE.MathUtils.lerp(entry.smoothPitProgress, targetPitP, 1 - Math.exp(-16 * dt));
            }
            const dsPit = Math.max(0, pitP - entry.lastRenderedPitProgress);
            const pitSpin =
              pitPhase === 'stopped' ? 0 : Math.min(2.2, (dsPit * 110) / WHEEL_RADIUS);
            entry.wasInPit = true;
            entry.smoothPitProgress = pitP;
            entry.lastRenderedPitProgress = pitP;
            placeCarOnPitCurve(entry.container, pitP, pitBoxT, pitSpin, entry.wheelMeshes);

            // Physical jack lift/drop & staggered front/rear pitch (visible externally and felt in cockpit)
            const stopDur = hasSnap
              ? snapCurr!.pitStopDurationSec ?? mc.pitStopDurationSec ?? 0
              : mc.pitStopDurationSec ?? 0;
            let stopElapsed = hasSnap
              ? snapCurr!.pitStopElapsedSec ?? mc.pitStopElapsedSec ?? 0
              : mc.pitStopElapsedSec ?? 0;
            if (
              hasSnap &&
              snapPrev!.pitPhase === 'stopped' &&
              snapCurr!.pitPhase === 'stopped' &&
              typeof snapPrev!.pitStopElapsedSec === 'number' &&
              typeof snapCurr!.pitStopElapsedSec === 'number'
            ) {
              stopElapsed = THREE.MathUtils.lerp(
                snapPrev!.pitStopElapsedSec,
                snapCurr!.pitStopElapsedSec,
                alpha
              );
            }
            const jack = computeJackLiftAndPitch(pitPhase, stopElapsed, stopDur);
            if (jack.liftY !== 0 || jack.pitchRad !== 0) {
              entry.container.position.y += jack.liftY;
              // Local +Z faces forward after lookAt(), so negative X rotation pitches nose UP
              entry.container.rotateX(-jack.pitchRad);
            }

            if (pitCrewSystem) {
              pitCrewCarsScratch.push({
                id: mc.id,
                inPit: true,
                pitPhase: pitPhase ?? 'entering',
                pitProgress: pitP,
                pitBoxT,
                pitStopDurationSec: stopDur,
                pitStopElapsedSec: stopElapsed,
                pitFumbleWheel: hasSnap ? snapCurr!.pitFumbleWheel ?? mc.pitFumbleWheel : mc.pitFumbleWheel,
                tyreCompound: (hasSnap ? snapCurr!.tyreCompound : mc.tyreCompound) ?? 'M',
                teamColor: mc.teamColor,
              });
            }

            entry.smoothProgress = hasSnap ? snapCurr!.progress : mc.progress;
            entry.lastRenderedProgress = entry.smoothProgress;
          } else {
            let nextP: number;
            let nextLat: number;
            let targetYawLead = 0;

            if (hasSnap && !snapPrev!.inPit) {
              // Exact interpolation between last two 60 Hz fixed simulation steps (zero jitter at x1/x2/x3/x4)
              const pDelta = shortestWrapDelta(snapPrev!.progress, snapCurr!.progress);
              nextP = ((snapPrev!.progress + pDelta * alpha) % 1 + 1) % 1;
              nextLat = THREE.MathUtils.lerp(snapPrev!.lateralOffset, snapCurr!.lateralOffset, alpha);
              targetYawLead = THREE.MathUtils.clamp(
                (snapCurr!.lateralOffset - snapPrev!.lateralOffset) * 14,
                -1.6,
                1.6
              );
              entry.wasInPit = false;
            } else if (entry.wasInPit) {
              nextP = hasSnap ? snapCurr!.progress : mc.progress;
              nextLat = hasSnap ? snapCurr!.lateralOffset : mc.lateralOffset ?? 0;
              entry.wasInPit = false;
            } else {
              const tgtP = hasSnap ? snapCurr!.progress : mc.progress;
              const tgtLat = hasSnap ? snapCurr!.lateralOffset : mc.lateralOffset ?? 0;
              const pDelta = shortestWrapDelta(entry.smoothProgress, tgtP);
              const blend = 1 - Math.exp(-14 * dt);
              nextP = ((entry.smoothProgress + pDelta * blend) % 1 + 1) % 1;
              nextLat = THREE.MathUtils.lerp(entry.smoothLateral, tgtLat, blend);
              targetYawLead = THREE.MathUtils.clamp((tgtLat - entry.smoothLateral) * 2.2, -1.6, 1.6);
            }

            // Distance-based wheel spin so tyres match car speed identically at every multiplier
            const movedFrac = Math.max(0, shortestWrapDelta(entry.lastRenderedProgress, nextP));
            const dsWorld = movedFrac * trackLength;
            const wheelSpinRad = Math.min(2.8, dsWorld / WHEEL_RADIUS);

            entry.smoothYawLead = THREE.MathUtils.damp(entry.smoothYawLead, targetYawLead, 12, dt);
            entry.smoothProgress = nextP;
            entry.smoothLateral = nextLat;
            entry.lastRenderedProgress = nextP;
            entry.lastRenderedPitProgress = 0;

            placeCarOnCurve(
              entry.container,
              nextP,
              nextLat,
              wheelSpinRad,
              entry.wheelMeshes,
              entry.smoothYawLead
            );
          }

          if (mc.driverIndex === 1) {
            p1Entry = entry;
            p1Input = mc;
          } else if (mc.driverIndex === 2) {
            p2Entry = entry;
            p2Input = mc;
          }
        }
      } else {
        const pDelta = shortestWrapDelta(smoothPlayerProgress, s.playerProgress);
        const prevP = smoothPlayerProgress;
        smoothPlayerProgress = (smoothPlayerProgress + pDelta * (1 - Math.exp(-10 * dt)) + 1) % 1;

        const rDelta = shortestWrapDelta(smoothRivalProgress, s.rivalProgress);
        smoothRivalProgress = (smoothRivalProgress + rDelta * (1 - Math.exp(-10 * dt)) + 1) % 1;

        const ds = Math.max(0, shortestWrapDelta(prevP, smoothPlayerProgress)) * trackLength;
        const wheelSpin = Math.min(2.4, Math.max(dt * 12, ds / WHEEL_RADIUS));
        placeCarOnCurve(playerContainer, smoothPlayerProgress, 0.85, wheelSpin, playerWheelMeshes);
        playerHeadlights.setIntensity(hlTarget);
        placeCarOnCurve(rivalMain.group, smoothRivalProgress, -1.0, wheelSpin * 0.96, rivalMain.wheelMeshes);
        rivalHeadlights.setIntensity(hlTarget);

        packCars.forEach((pk) => {
          const pt = (smoothPlayerProgress + pk.offset + elapsed * 0.015 * pk.speedBias) % 1;
          placeCarOnCurve(pk.car.group, pt, pk.laneOffset, wheelSpin * pk.speedBias, pk.car.wheelMeshes);
          pk.headlights.setIntensity(hlTarget);
        });
      }

      if (pitCrewSystem) {
        pitCrewSystem.update(pitCrewCarsScratch, dt, elapsed);
      }

      // Guarantee matrices of all updated cars are fresh before placing ANY camera in the same frame
      const heroEntry =
        useMulti && (s.camMode === 'seguir2' || (s.camMode === 'cockpit' && s.focusDriver === 2)) && p2Entry
          ? p2Entry
          : useMulti && p1Entry
            ? p1Entry
            : null;
      const heroObj = heroEntry ? heroEntry.container : playerContainer;
      heroObj.updateMatrixWorld(true);

      if (heroEntry && simSnap) {
        const hs = simSnap.curr[heroEntry.id];
        if (hs) {
          heroSpeedNorm = hs.speedNorm;
          heroSteerTarget = Number.isFinite(hs.steerTarget)
            ? hs.steerTarget
            : sampleSignedCurvature(heroEntry.smoothProgress);
          heroDrs = hs.drsActive;
          heroInPit = hs.inPit;
        }
      } else if (heroEntry) {
        heroSteerTarget = sampleSignedCurvature(heroEntry.smoothProgress);
        heroDrs = Boolean((s.focusDriver === 2 ? p2Input : p1Input)?.drsActive);
        heroInPit = Boolean((s.focusDriver === 2 ? p2Input : p1Input)?.inPit);
      } else {
        heroSteerTarget = sampleSignedCurvature(smoothPlayerProgress);
      }

      // Control de cámara (SIEMPRE después de actualizar los coches en el mismo frame)
      if (s.camMode !== 'cockpit' && (cockpitCamAttached || cockpitHost)) {
        detachCockpitCamera();
      }

      if (s.finishOutroActive) {
        panActive = false;
        if (!outroActive) {
          outroActive = true;
          outroElapsed = 0;
          _outroStartCam.copy(camera.position);
          _outroStartTarget.copy(controls.target);
          outroBaseAngle = Math.atan2(
            camera.position.z - circuitCenter.z,
            camera.position.x - circuitCenter.x
          );
          controls.enabled = false;
        }
        outroElapsed += dt;
        const u = Math.min(1, outroElapsed / 3.2);
        const ease = u * u * (3 - 2 * u);
        const angle = outroBaseAngle + outroElapsed * 0.14;
        const startDist = Math.max(24, _outroStartCam.distanceTo(_outroStartTarget));
        const distOut = THREE.MathUtils.lerp(startDist, circuitRadius * 2.35, ease);
        const targetY = THREE.MathUtils.lerp(_outroStartCam.y, circuitRadius * 1.72, ease);

        _outroGoalTarget.set(circuitCenter.x, circuitCenter.y + 1.5, circuitCenter.z);
        _outroGoalCam.set(
          circuitCenter.x + Math.cos(angle) * distOut,
          targetY,
          circuitCenter.z + Math.sin(angle) * distOut
        );

        const outroBlend = 1 - Math.exp(-3.6 * dt);
        _desiredCamPos.copy(_outroStartCam).lerp(_outroGoalCam, ease);
        _desiredTarget.copy(_outroStartTarget).lerp(_outroGoalTarget, ease);
        camera.position.lerp(_desiredCamPos, Math.min(1, outroBlend + ease * 0.35));
        controls.target.lerp(_desiredTarget, Math.min(1, outroBlend + ease * 0.35));
        camera.lookAt(controls.target);
      } else if (s.camMode === 'cockpit') {
        outroActive = false;
        panActive = false;
        photoFramed = false;
        controls.enabled = false;

        const heroInput = heroEntry?.driverIndex === 2 ? p2Input : p1Input;
        const pColor =
          s.useExactCarLiveries && heroInput ? heroInput.teamColor : s.playerLivery.primaryColor;
        const aColor =
          s.useExactCarLiveries && heroInput
            ? heroInput.accentColor ?? '#f8fafc'
            : useMulti && heroEntry?.driverIndex === 2
              ? '#facc15'
              : s.playerLivery.accentColor;
        const activeDisc: DisciplineId = heroEntry?.vehicleDiscipline ?? discipline;
        const rig = attachCockpitToCar(heroObj, activeDisc, pColor, aColor);

        // Update animated steering wheel, gloved hands, and OLED dash
        rig.update({
          steerTarget: heroSteerTarget,
          speedNorm: heroSpeedNorm,
          drsActive: heroDrs,
          inPit: heroInPit,
          dt,
          elapsed,
        });

        // Subtle frame-rate-independent rotation smoothing (apex look-in & pitch under braking/accel)
        const targetYaw = THREE.MathUtils.clamp(-heroSteerTarget * 0.055, -0.065, 0.065);
        const accel = (heroSpeedNorm - prevHeroSpeedNorm) / Math.max(0.008, dt);
        prevHeroSpeedNorm = THREE.MathUtils.damp(prevHeroSpeedNorm, heroSpeedNorm, 8, dt);
        const targetPitch = THREE.MathUtils.clamp(accel * 0.008, -0.014, 0.014);

        smoothCockpitYaw = THREE.MathUtils.damp(smoothCockpitYaw, targetYaw, 10, dt);
        smoothCockpitPitch = THREE.MathUtils.damp(smoothCockpitPitch, targetPitch, 9, dt);

        // Minimal speed-dependent micro-shake so cockpit stays rock-solid like F1 Manager
        const shakeAmp = heroInPit
          ? 0.0002
          : THREE.MathUtils.clamp(heroSpeedNorm * 0.0018, 0.0004, 0.0024);
        const shakePitch = (Math.sin(elapsed * 43.0) * 0.6 + Math.sin(elapsed * 71.0) * 0.4) * shakeAmp;
        const shakeRoll = Math.sin(elapsed * 37.0) * shakeAmp * 0.7;

        camera.position.set(0, 0, 0);
        camera.rotation.set(smoothCockpitPitch + shakePitch, smoothCockpitYaw, shakeRoll);
        heroObj.getWorldPosition(_carWorldPos);
        controls.target.copy(_carWorldPos);
      } else if (s.camMode === 'panoramica') {
        outroActive = false;
        if (!panActive) {
          panActive = true;
          panElapsed = 0;
          _panStartCam.copy(camera.position);
          _panStartTarget.copy(controls.target);
          panBaseAngle = Math.atan2(
            camera.position.z - circuitCenter.z,
            camera.position.x - circuitCenter.x
          );
          controls.enabled = false;
        }
        panElapsed += dt;
        const u = Math.min(1, panElapsed / 2.8);
        const ease = u * u * (3 - 2 * u);
        const angle = panBaseAngle + panElapsed * 0.12;
        const startDist = Math.max(24, _panStartCam.distanceTo(_panStartTarget));
        const distOut = THREE.MathUtils.lerp(startDist, panDistOut, ease);
        const targetY = THREE.MathUtils.lerp(_panStartCam.y, panHeight, ease);

        _panGoalTarget.set(circuitCenter.x, circuitCenter.y + 1.5, circuitCenter.z);
        _panGoalCam.set(
          circuitCenter.x + Math.cos(angle) * distOut,
          targetY,
          circuitCenter.z + Math.sin(angle) * distOut
        );

        const panBlend = 1 - Math.exp(-3.8 * dt);
        _desiredCamPos.copy(_panStartCam).lerp(_panGoalCam, ease);
        _desiredTarget.copy(_panStartTarget).lerp(_panGoalTarget, ease);
        camera.position.lerp(_desiredCamPos, Math.min(1, panBlend + ease * 0.35));
        controls.target.lerp(_desiredTarget, Math.min(1, panBlend + ease * 0.35));
        camera.lookAt(controls.target);
      } else if (s.camMode === 'camara' || s.camMode === 'libre') {
        outroActive = false;
        panActive = false;
        if (!photoFramed) {
          photoFramed = true;
          heroObj.getWorldPosition(_photoTarget);
          heroObj.getWorldDirection(_tang).normalize();
          _photoRight.crossVectors(_tang, _up).normalize();
          _photoCamPos
            .copy(_photoTarget)
            .addScaledVector(_tang, 4.4)
            .addScaledVector(_photoRight, 3.6);
          _photoCamPos.y += 1.55;
          camera.position.copy(_photoCamPos);
          controls.target.set(_photoTarget.x, _photoTarget.y + 0.72, _photoTarget.z);
          controls.minDistance = 2.6;
          controls.maxDistance = 42;
          controls.maxPolarAngle = Math.PI * 0.49;
        }
        controls.enabled = true;
        controls.update();
      } else {
        outroActive = false;
        panActive = false;
        photoFramed = false;
        controls.enabled = false;
        controls.minDistance = 12;
        controls.maxDistance = Math.max(180, circuitRadius * 3.1);
        // Tight tracking when backed by interpolated 60 Hz snapshots so cars never lag/stretch at x3
        const dampFactor = simSnap ? 1 - Math.exp(-22 * dt) : 1 - Math.exp(-6.5 * dt);

        if (s.camMode === 'satelite') {
          let duoZoom = 1;
          if (useMulti && (p1Entry || p2Entry)) {
            if (s.focusDriver === 2 && p2Entry) {
              _satAnchor.copy(p2Entry.container.position);
            } else if (s.focusDriver === 1 && p1Entry) {
              _satAnchor.copy(p1Entry.container.position);
            } else if (p1Entry && p2Entry) {
              const dist = p1Entry.container.position.distanceTo(p2Entry.container.position);
              if (dist <= duoFrameDist) {
                _satAnchor
                  .copy(p1Entry.container.position)
                  .add(p2Entry.container.position)
                  .multiplyScalar(0.5);
                duoZoom = 1 + (dist / duoFrameDist) * 0.25;
              } else {
                _satAnchor.copy(p1Entry.container.position);
              }
            } else if (p2Entry) {
              _satAnchor.copy(p2Entry.container.position);
            } else if (p1Entry) {
              _satAnchor.copy(p1Entry.container.position);
            }
          } else if (useMulti && multiCars && multiCars[0]) {
            const firstEntry = carPool.get(multiCars[0].id);
            if (firstEntry) {
              _satAnchor.copy(firstEntry.container.position);
            } else {
              playerContainer.getWorldPosition(_satAnchor);
            }
          } else {
            playerContainer.getWorldPosition(_satAnchor);
          }

          _desiredCamPos.set(
            _satAnchor.x + satOffsetX * duoZoom * smoothZoom,
            _satAnchor.y + satOffsetY * duoZoom * smoothZoom,
            _satAnchor.z + satOffsetZ * duoZoom * smoothZoom
          );
          _desiredTarget.copy(_satAnchor);
          camera.position.lerp(_desiredCamPos, dampFactor);
          controls.target.lerp(_desiredTarget, dampFactor);
          camera.lookAt(controls.target);
        } else {
          // Read exact updated car position and forward vector from the same frame
          heroObj.getWorldPosition(_pos);
          heroObj.getWorldDirection(_carForward).normalize();

          if (s.camMode === 'seguir' || s.camMode === 'seguir2') {
            const chaseZoom = Math.pow(smoothZoom, 0.72);
            _desiredCamPos.copy(_pos).addScaledVector(_carForward, -chaseBack * chaseZoom);
            _desiredCamPos.y += chaseHeight * chaseZoom;
            _desiredTarget.copy(_pos).addScaledVector(_carForward, chaseLookAhead);
            _desiredTarget.y += 1.05;
          } else {
            orbitYaw += dt * 0.28;
            _desiredCamPos.set(
              _pos.x + Math.cos(orbitYaw) * heliRadius * smoothZoom,
              _pos.y + heliHeight * smoothZoom,
              _pos.z + Math.sin(orbitYaw) * heliRadius * smoothZoom
            );
            _desiredTarget.copy(_pos);
            _desiredTarget.y += 1.4;
          }

          if (simSnap && (s.camMode === 'seguir' || s.camMode === 'seguir2')) {
            // Position tracks the interpolated car cleanly with zero rubber-band lag at x1/x2/x3
            camera.position.lerp(_desiredCamPos, 1 - Math.exp(-26 * dt));
            controls.target.lerp(_desiredTarget, 1 - Math.exp(-26 * dt));
          } else {
            camera.position.lerp(_desiredCamPos, dampFactor);
            controls.target.lerp(_desiredTarget, dampFactor);
          }
          camera.lookAt(controls.target);
        }
      }

      // Actualizar gotas de lluvia cayendo y salpicaduras en el suelo alrededor de la vista
      const isRaining = s.weather === 'lluvia';
      rainGroup.visible = isRaining;
      if (isRaining) {
        const cx = controls.target.x;
        const cz = controls.target.z;
        for (let i = 0; i < RAIN_DROP_COUNT; i++) {
          const base = i * 4;
          let ry = rainSeeds[base + 1] - rainSeeds[base + 3] * dt;
          if (ry < 0) {
            ry += rainCeiling;
          }
          rainSeeds[base + 1] = ry;
          const x = cx + rainSeeds[base];
          const z = cz + rainSeeds[base + 2];
          const vBase = i * 6;
          rainPositions[vBase] = x;
          rainPositions[vBase + 1] = ry + 1.55;
          rainPositions[vBase + 2] = z + 0.22;
          rainPositions[vBase + 3] = x - 0.14;
          rainPositions[vBase + 4] = Math.max(0.05, ry);
          rainPositions[vBase + 5] = z;
        }
        rainPosAttr.needsUpdate = true;

        for (let i = 0; i < SPLASH_COUNT; i++) {
          const base = i * 4;
          let phase = splashData[base + 2] + splashData[base + 3] * dt;
          if (phase >= 1) {
            phase -= 1;
            splashData[base] =
              (((i * 97 + Math.floor(elapsed * 43)) % 1000) / 1000 - 0.5) * splashSpread;
            splashData[base + 1] =
              (((i * 193 + Math.floor(elapsed * 71)) % 1000) / 1000 - 0.5) * splashSpread;
          }
          splashData[base + 2] = phase;
          const sc = (0.35 + phase * 1.45) * (1 - phase * 0.65);
          _splashDummy.position.set(cx + splashData[base], 0.11, cz + splashData[base + 1]);
          _splashDummy.scale.set(sc, 1, sc);
          _splashDummy.updateMatrix();
          splashInst.setMatrixAt(i, _splashDummy.matrix);
        }
        splashInst.instanceMatrix.needsUpdate = true;
      }

      // Step 3: Follow focused hero car with directional soft shadow frustum on upgraded track
      if (gfx.shadowFollowHero && gfx.shadowMapSize > 0) {
        const anchor =
          useMulti && s.focusDriver === 2 && p2Entry
            ? p2Entry.container.position
            : useMulti && p1Entry
              ? p1Entry.container.position
              : playerContainer.position;
        sun.target.position.copy(anchor);
        sun.position.copy(anchor).addScaledVector(baseSunDir, 165);
        sun.target.updateMatrixWorld();
      }

      camera.getWorldPosition(_carWorldPos);
      skyDome.update({
        time: elapsed,
        nightFactor: nf,
        weather: s.weather,
        flashbackMode: s.flashbackMode,
        sunDir: sun.position,
        cameraPos: _carWorldPos,
        cloudSteps: gfx.cloudSteps,
      });

      cinematic.render(elapsed);

      // Proyectar etiquetas flotantes de Piloto 1 y Piloto 2 directamente al DOM (0 re-renders)
      if (
        useMulti &&
        !s.finishOutroActive &&
        s.camMode !== 'camara' &&
        s.camMode !== 'libre' &&
        s.camMode !== 'cockpit'
      ) {
        const res1 = updateFloatingTag(
          tag1Ref.current,
          tag1TextRef.current,
          tag1CompRef.current,
          p1Input,
          p1Entry?.container,
          lastTag1Html,
          lastTag1Comp,
          0
        );
        lastTag1Html = res1.nextText;
        lastTag1Comp = res1.nextComp;

        let extraOffset2 = 0;
        if (res1.visible && p2Entry) {
          _proj.copy(p2Entry.container.position);
          _proj.y += 2.0;
          _proj.project(camera);
          const candX = (_proj.x * 0.5 + 0.5) * viewW;
          const candY = (-_proj.y * 0.5 + 0.5) * viewH;
          if (Math.abs(candX - res1.px) < 175 && Math.abs(candY - res1.py) < 34) {
            extraOffset2 = -36;
          }
        }

        const res2 = updateFloatingTag(
          tag2Ref.current,
          tag2TextRef.current,
          tag2CompRef.current,
          p2Input,
          p2Entry?.container,
          lastTag2Html,
          lastTag2Comp,
          extraOffset2
        );
        lastTag2Html = res2.nextText;
        lastTag2Comp = res2.nextComp;
      } else {
        if (tag1Ref.current) tag1Ref.current.style.opacity = '0';
        if (tag2Ref.current) tag2Ref.current.style.opacity = '0';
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
        rafId = requestAnimationFrame(tick);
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
      rafId = requestAnimationFrame(tick);
    }

    const onResize = () => {
      if (!container || disposed) return;
      viewW = Math.max(container.clientWidth, 320);
      viewH = Math.max(container.clientHeight, 260);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
      cinematic.setSize(viewW, viewH);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      updateLiveryRef.current = null;
      domElemRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('wheel', onWheelZoom);
      renderer.domElement.removeEventListener('touchstart', onTouchStartZoom);
      renderer.domElement.removeEventListener('touchmove', onTouchMoveZoom);
      renderer.domElement.removeEventListener('touchend', onTouchEndZoom);
      renderer.domElement.removeEventListener('touchcancel', onTouchEndZoom);
      timer.dispose();
      detachCockpitCamera();
      cockpitRigs.forEach((rig) => rig.dispose());
      cockpitRigs.clear();
      activeCockpitRig = null;
      controls.dispose();
      carPool.clear();
      cinematic.dispose();
      skyDome.dispose();
      if (pitCrewSystem) {
        pitCrewSystem.dispose();
      }
      disposeObject3D(scene);
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [circuit.id, discipline, seriesTierIndex, trackSkin, flashbackMode, isWideTrack, quality3D]);

  return (
    <div className={`relative bg-[#070913] border border-outline-variant/40 overflow-hidden ${className}`}>
      {/* Contenedor aislado de WebGL */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Etiquetas flotantes en tiempo real para Piloto 1 y Piloto 2 (proyección 3D -> 2D) */}
      {isMultiCarMode && (
        <>
          <button
            ref={tag1Ref}
            type="button"
            onClick={() => {
              onFocusDriverChange?.(1);
              setCamMode('satelite');
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute z-10 pointer-events-auto flex items-center gap-1.5 bg-[#0f1320]/95 border border-primary-fixed-dim/85 px-2.5 py-1 shadow-lg cursor-pointer hover:border-white transition-colors"
            title="Centrar cámara en Piloto 1"
          >
            <span className="material-symbols-outlined text-[13px] text-primary-fixed-dim">
              videocam
            </span>
            <span
              ref={tag1TextRef}
              className="font-data-mono text-[11px] font-bold text-white whitespace-nowrap tabular-nums"
            >
              1 | P1
            </span>
            <span
              ref={tag1CompRef}
              className="w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0"
            >
              M
            </span>
          </button>

          <button
            ref={tag2Ref}
            type="button"
            onClick={() => {
              onFocusDriverChange?.(2);
              setCamMode('satelite');
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute z-10 pointer-events-auto flex items-center gap-1.5 bg-[#0f1320]/95 border border-amber-400/85 px-2.5 py-1 shadow-lg cursor-pointer hover:border-white transition-colors"
            title="Centrar cámara en Piloto 2"
          >
            <span className="material-symbols-outlined text-[13px] text-amber-400">
              videocam
            </span>
            <span
              ref={tag2TextRef}
              className="font-data-mono text-[11px] font-bold text-white whitespace-nowrap tabular-nums"
            >
              2 | P2
            </span>
            <span
              ref={tag2CompRef}
              className="w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0"
            >
              M
            </span>
          </button>
        </>
      )}

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#070913] p-6 text-center gap-2 z-20">
          <span className="font-label-caps text-xs text-secondary">
            VISOR 3D NO DISPONIBLE EN ESTE NAVEGADOR
          </span>
          <p className="text-xs text-on-surface-variant">
            Cambia al botón MAPA 2D superior para seguir la sesión sin aceleración WebGL.
          </p>
        </div>
      )}

      {/* Etiqueta discreta superior izquierda (oculta cuando se usa el HUD completo de carrera) */}
      {!hideTopBadge && (
        <div className="pointer-events-none absolute top-3 left-3 bg-[#12121d]/95 border border-primary-fixed-dim/35 px-3 py-1.5 flex items-center gap-3">
          <span className="font-label-caps text-[9px] text-primary-fixed-dim">
            MOTOR 3D · {circuit.country.toUpperCase()}
          </span>
          <span className="font-data-mono text-[10px] text-on-surface-variant">
            CHASIS OFICIAL
          </span>
        </div>
      )}

      {/* Visor fotográfico DSLR en modo CÁMARA */}
      {!finishOutroActive && isPhotoMode && (
        <div className="pointer-events-none absolute inset-0 z-10">
          {/* Esquinas del visor de cámara */}
          <div className="absolute top-5 left-5 w-7 h-7 border-t-2 border-l-2 border-white/80" />
          <div className="absolute top-5 right-5 w-7 h-7 border-t-2 border-r-2 border-white/80" />
          <div className="absolute bottom-14 left-5 w-7 h-7 border-b-2 border-l-2 border-white/80" />
          <div className="absolute bottom-14 right-5 w-7 h-7 border-b-2 border-r-2 border-white/80" />

          {/* Cruz central de enfoque */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 opacity-45">
            <div className="absolute top-1/2 left-0 w-full h-px bg-white" />
            <div className="absolute left-1/2 top-0 h-full w-px bg-white" />
          </div>

          {/* Parámetros de cámara fotográfica */}
          <div className="absolute top-5 left-1/2 -translate-x-1/2 px-3 py-1 bg-[#090d18]/85 border border-white/30 font-data-mono text-[10px] tracking-widest text-white whitespace-nowrap">
            MODO FOTO · 1/1000s · f/2.8 · ISO 200
          </div>

          {/* Botón disparador interactivo */}
          <div className="pointer-events-auto absolute bottom-16 right-6 flex items-center gap-2">
            <button
              type="button"
              onClick={handleCapturePhoto}
              className="px-3.5 py-2 rounded-full bg-white text-slate-950 font-label-caps text-[10px] font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer hover:bg-sky-100 transition-colors"
              title="Guardar fotografía PNG"
            >
              <span className="material-symbols-outlined text-base">photo_camera</span>
              Capturar
            </button>
          </div>
          <div className="hidden sm:block absolute bottom-16 left-6 px-2.5 py-1 bg-[#090d18]/80 border border-white/25 font-data-mono text-[9px] text-slate-200">
            Arrastra para encuadrar · Rueda para zoom
          </div>
        </div>
      )}

      {/* Destello del obturador al capturar fotografía */}
      {photoFlash && (
        <div className="pointer-events-none absolute inset-0 z-30 bg-white/90 transition-opacity duration-200" />
      )}

      {/* Control compacto táctil y de ratón para ajustar el zoom al gusto */}
      {!finishOutroActive && camMode !== 'panoramica' && camMode !== 'cockpit' && !isPhotoMode && (
        <div
          className={`absolute ${zoomHudClassName} z-20 flex items-center bg-[#0d1220]/92 border border-outline-variant/55 shadow-lg`}
        >
          <button
            type="button"
            onClick={() => applyUserZoom(targetZoomRef.current * 1.18)}
            title="Alejar cámara (ver más pista)"
            className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-white/10 cursor-pointer border-r border-outline-variant/35"
          >
            <span className="material-symbols-outlined text-base">zoom_out</span>
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label="Zoom de cámara 3D"
            value={Math.round(
              ((MAX_CAM_ZOOM - userZoom) / (MAX_CAM_ZOOM - MIN_CAM_ZOOM)) * 100
            )}
            onChange={(e) => {
              const pct = Number(e.target.value) / 100;
              const nextZoom = MAX_CAM_ZOOM - pct * (MAX_CAM_ZOOM - MIN_CAM_ZOOM);
              applyUserZoom(nextZoom);
            }}
            className="w-16 sm:w-20 mx-1.5 accent-[#00dce3] cursor-pointer h-1.5"
          />
          <button
            type="button"
            onClick={() => applyUserZoom(targetZoomRef.current / 1.18)}
            title="Acercar cámara"
            className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-white/10 cursor-pointer border-l border-outline-variant/35"
          >
            <span className="material-symbols-outlined text-base">zoom_in</span>
          </button>
          {Math.abs(userZoom - 1.0) > 0.04 && (
            <button
              type="button"
              onClick={() => applyUserZoom(1.0)}
              title="Restablecer altura predeterminada"
              className="px-2 h-8 border-l border-outline-variant/35 font-data-mono text-[9px] text-primary-fixed-dim hover:bg-primary-fixed-dim/15 cursor-pointer"
            >
              AUTO
            </button>
          )}
        </div>
      )}

      {/* Dock inferior compacto sin backdrop-blur */}
      {!hideCameraDock && (
        <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 max-w-[calc(100%-16px)] overflow-x-auto bg-[#12121d]/95 border border-outline-variant/50 px-1.5 sm:px-2 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 z-10">
          {(isMultiCarMode && Boolean(raceCars?.some((c) => c.driverIndex === 2))
            ? ([
                { id: 'satelite', label: 'SATÉLITE' },
                { id: 'seguir', label: 'COCHE P1' },
                { id: 'seguir2', label: 'COCHE P2' },
                { id: 'cockpit', label: 'COCKPIT' },
                { id: 'camara', label: 'CÁMARA' },
              ] as const)
            : ([
                { id: 'satelite', label: 'SATÉLITE' },
                { id: 'seguir', label: 'COCHE' },
                { id: 'cockpit', label: 'COCKPIT' },
                { id: 'camara', label: 'CÁMARA' },
              ] as const)
          ).map((m) => {
            const active =
              camMode === m.id || (m.id === 'camara' && camMode === 'libre');
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setCamMode(m.id)}
                className={`px-2.5 sm:px-3 py-1.5 font-label-caps text-[9px] border cursor-pointer whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                    : 'border-transparent text-on-surface-variant hover:text-primary'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
