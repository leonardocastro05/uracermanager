import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useGame } from '../context/GameContext';
import { computeOnlineLevelProgress, getIntelligencePointsPerRace } from '../data/onlineData';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildOnlineCampus3DScene, OnlineHQCampusBuild } from '../three/onlineHq3DBuilder';
import {
  createCinematicComposer,
  STUDIO_GRADE_PRESETS,
} from '../three/volumetricSkyAndEffects';
import { CarLivery, DisciplineId, OnlineHQBuildingId } from '../types';

const BUILDING_ICONS: Record<OnlineHQBuildingId, string> = {
  inteligencia: 'hub',
  tecnologia: 'bolt',
  entrenamiento: 'fitness_center',
  fiabilidad: 'build',
};

const BUILDING_COLORS: Record<OnlineHQBuildingId, { roof: string; badge: string }> = {
  inteligencia: { roof: '#0284c7', badge: 'text-sky-700' },
  tecnologia: { roof: '#d97706', badge: 'text-amber-700' },
  entrenamiento: { roof: '#059669', badge: 'text-emerald-700' },
  fiabilidad: { roof: '#e11d48', badge: 'text-rose-700' },
};

function createSunlitSkyDome(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1d6fb8');
  grad.addColorStop(0.46, '#5ea8e6');
  grad.addColorStop(0.78, '#bde0f7');
  grad.addColorStop(1, '#dcecf7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  for (let i = 0; i < 14; i++) {
    const cx = (i * 61 + 22) % 512;
    const cy = 58 + ((i * 29) % 72);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42 + (i % 3) * 18, 7 + (i % 2) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(210, 28, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

export function OnlineCampusHQPanel() {
  const { onlineProfile, onlineLivery, upgradeOnlineHQBuilding } = useGame();
  const [viewMode, setViewMode] = useState<'campus3d' | 'lista'>('campus3d');
  const [selectedId, setSelectedId] = useState<OnlineHQBuildingId>('inteligencia');
  const [cameraFocus, setCameraFocus] = useState<'overview' | OnlineHQBuildingId>('overview');
  const [hudHidden, setHudHidden] = useState(false);
  const [busyId, setBusyId] = useState<OnlineHQBuildingId | null>(null);
  const [webglError, setWebglError] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const pendingCelebrateRef = useRef<OnlineHQBuildingId | null>(null);

  const lvlInfo = computeOnlineLevelProgress(onlineProfile.onlineXp);
  const playerCapLevel = lvlInfo.level;

  const selectedBuilding =
    onlineProfile.hqBuildings.find((b) => b.id === selectedId) ?? onlineProfile.hqBuildings[0];
  const intelBuilding = onlineProfile.hqBuildings.find((b) => b.id === 'inteligencia');
  const pIntPerRace = getIntelligencePointsPerRace(intelBuilding?.level ?? 1);

  const levelsMap: Record<OnlineHQBuildingId, number> = {
    inteligencia: onlineProfile.hqBuildings.find((b) => b.id === 'inteligencia')?.level ?? 1,
    tecnologia: onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1,
    entrenamiento: onlineProfile.hqBuildings.find((b) => b.id === 'entrenamiento')?.level ?? 1,
    fiabilidad: onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad')?.level ?? 1,
  };
  const levelsKey = `${levelsMap.inteligencia}-${levelsMap.tecnologia}-${levelsMap.entrenamiento}-${levelsMap.fiabilidad}`;
  const liveryKey = `${onlineLivery.primaryColor}-${onlineLivery.secondaryColor}-${onlineLivery.accentColor}-${onlineLivery.finish}-${onlineLivery.number}-${onlineProfile.carClass}`;

  const latestPropsRef = useRef({
    levelsMap,
    livery: onlineLivery,
    carClass: onlineProfile.carClass,
  });
  latestPropsRef.current = {
    levelsMap,
    livery: onlineLivery,
    carClass: onlineProfile.carClass,
  };

  const sceneApiRef = useRef<{
    focusTarget: (target: 'overview' | OnlineHQBuildingId) => void;
    refreshBuildings: (
      levels: Record<OnlineHQBuildingId, number>,
      livery: CarLivery,
      carClass: DisciplineId
    ) => void;
    celebrate: (id: OnlineHQBuildingId) => void;
  } | null>(null);

  // Inicializar escena 3D una sola vez para no perder posición de cámara ni animación Clash of Clans
  useEffect(() => {
    if (viewMode !== 'campus3d') return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }
    setWebglError(false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const horizonColor = 0xc8e4f8;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(horizonColor);
    scene.fog = new THREE.FogExp2(horizonColor, 0.0034);
    scene.add(createSunlitSkyDome());

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environmentIntensity = 0.85;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 320);
    camera.position.set(0, 40, 52);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 14;
    controls.maxDistance = 105;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.target.set(0, 1.5, 0);

    // Iluminación diurna cálido/frío equilibrada
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4d7c4f, 0.96);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e0, 1.95);
    sun.position.set(34, 48, 30);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.radius = 4.5;
      sun.shadow.camera.left = -46;
      sun.shadow.camera.right = 46;
      sun.shadow.camera.top = 46;
      sun.shadow.camera.bottom = -46;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 135;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.52);
    rim.position.set(-34, 24, -28);
    scene.add(rim);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const initProps = latestPropsRef.current;
    let campus: OnlineHQCampusBuild = buildOnlineCampus3DScene({
      teamColor: initProps.livery.primaryColor,
      livery: initProps.livery,
      carClass: initProps.carClass,
      levels: initProps.levelsMap,
      maxAnisotropy: maxAniso,
    });
    scene.add(campus.root);

    const cinematic = createCinematicComposer(
      renderer,
      scene,
      camera,
      width,
      height,
      isSoftwareGl,
      STUDIO_GRADE_PRESETS.hqDay
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let flyActive = false;
    const flyPos = new THREE.Vector3(0, 40, 52);
    const flyLook = new THREE.Vector3(0, 1.5, 0);

    controls.addEventListener('start', () => {
      flyActive = false;
    });

    sceneApiRef.current = {
      focusTarget: (target) => {
        if (target === 'overview') {
          flyPos.set(0, 40, 52);
          flyLook.set(0, 1.5, 0);
        } else {
          const b = campus.buildings[target];
          flyPos.copy(b.cameraOffset);
          flyLook.copy(b.center);
        }
        flyActive = true;
      },
      refreshBuildings: (levels, livery, carClass) => {
        scene.remove(campus.root);
        disposeObject3D(campus.root);
        campus = buildOnlineCampus3DScene({
          teamColor: livery.primaryColor,
          livery,
          carClass,
          levels,
          maxAnisotropy: maxAniso,
        });
        scene.add(campus.root);
        if (pendingCelebrateRef.current) {
          campus.triggerUpgradeBurst(pendingCelebrateRef.current);
          pendingCelebrateRef.current = null;
        }
      },
      celebrate: (id) => {
        campus.triggerUpgradeBurst(id);
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(campus.hitMeshes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.onlineHqBuildingId as OnlineHQBuildingId | undefined;
        if (bId) {
          setSelectedId(bId);
          setCameraFocus(bId);
          sceneApiRef.current?.focusTarget(bId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const timer = new THREE.Timer();
    timer.connect(document);

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.06);
      const elapsed = timer.getElapsed();

      if (flyActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, flyPos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, flyPos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, flyPos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, flyLook.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, flyLook.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, flyLook.z, 5.5, dt);
        if (camera.position.distanceTo(flyPos) < 0.2) flyActive = false;
      }

      campus.update(dt, elapsed);
      controls.update();
      cinematic.render(elapsed);

      const next = () => {
        if (!disposed) rafId = requestAnimationFrame(tick);
      };
      if (isSoftwareGl) {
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
    tick();

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cinematic.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      sceneApiRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      timer.dispose();
      controls.dispose();
      cinematic.dispose();
      disposeObject3D(scene);
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [viewMode]);

  // Refrescar edificios 3D al subir nivel o cambiar librea sin destruir el renderer ni la cámara
  const firstSyncRef = useRef(true);
  useEffect(() => {
    if (firstSyncRef.current) {
      firstSyncRef.current = false;
      return;
    }
    sceneApiRef.current?.refreshBuildings(levelsMap, onlineLivery, onlineProfile.carClass);
  }, [levelsKey, liveryKey]);

  const handleInstantUpgrade = async (id: OnlineHQBuildingId) => {
    if (busyId) return;
    setBusyId(id);
    pendingCelebrateRef.current = id;
    try {
      const ok = await upgradeOnlineHQBuilding(id);
      if (ok) {
        setSelectedId(id);
        setCameraFocus(id);
        sceneApiRef.current?.focusTarget(id);
        sceneApiRef.current?.celebrate(id);
      } else {
        pendingCelebrateRef.current = null;
      }
    } finally {
      setBusyId(null);
    }
  };

  if (viewMode === 'lista') {
    return (
      <div className="max-w-[1380px] mx-auto px-4 sm:px-8 py-5 space-y-5 font-store text-slate-900">
        <div className="bg-white/90 border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900">Sede Central Online 3D</h3>
            <p className="text-xs text-slate-600">
              Tope Nivel {playerCapLevel}/50 · Inteligencia otorga +{pIntPerRace} P. Int tras cada
              carrera.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewMode('campus3d')}
            className="px-4 py-2.5 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            Volver al Campus
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {onlineProfile.hqBuildings.map((b) => {
            const col = BUILDING_COLORS[b.id];
            const lockedByLevel = b.level >= playerCapLevel && b.level < 50;
            const cantAfford = onlineProfile.onlineBudgetM < b.upgradeCostM;
            return (
              <div
                key={b.id}
                className="bg-white/90 border border-white p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: col.roof }}
                      >
                        <span className="material-symbols-outlined text-2xl">
                          {BUILDING_ICONS[b.id]}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-lg font-extrabold text-slate-900">{b.name}</h4>
                        <span className="text-xs text-slate-500">{b.subtitle}</span>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                      Nvl {b.level}/{playerCapLevel}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{b.description}</p>
                  <p className={`text-xs font-bold ${col.badge}`}>{b.bonusText}</p>
                </div>

                <button
                  type="button"
                  disabled={busyId !== null || b.level >= 50 || lockedByLevel || cantAfford}
                  onClick={() => void handleInstantUpgrade(b.id)}
                  className="w-full py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  {b.level >= 50
                    ? 'Nivel Máximo Alcanzado'
                    : lockedByLevel
                      ? `Bloqueado · Sube a Nivel Online ${b.level + 1}`
                      : `Mejorar Instantáneo (€${b.upgradeCostM.toFixed(2)}M)`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[calc(100dvh-142px)] short:h-[calc(100dvh-96px)] min-h-[280px] overflow-hidden bg-sky-200 font-store text-slate-900">
      {/* Canvas 3D aislado */}
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-sky-100 p-6 text-center gap-3 z-20">
          <p className="text-base font-extrabold text-slate-900">
            El visor 3D no está disponible en este navegador
          </p>
          <button
            type="button"
            onClick={() => setViewMode('lista')}
            className="px-5 py-2.5 bg-sky-600 text-white text-xs font-bold cursor-pointer"
          >
            Abrir Vista Lista
          </button>
        </div>
      )}

      {/* Cabecera flotante superior izquierda */}
      <div className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-5 z-10 bg-white/92 border border-slate-200 shadow-lg px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
          <span className="font-extrabold text-slate-900">Sede Central Online 3D</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-bold text-sky-700 tabular-nums">
            Tope Nivel {playerCapLevel}/50
          </span>
          <span aria-hidden="true" className="text-slate-400 hidden sm:inline">·</span>
          <span className="font-bold text-emerald-700 hidden sm:inline tabular-nums">
            +{pIntPerRace} P. Inteligencia / carrera
          </span>
        </div>
        <p className="text-[11px] text-slate-500 hidden md:block">
          Haz clic en cualquier edificio 3D para enfocarlo y mejorarlo al instante
        </p>
      </div>

      {/* Controles superiores derechos */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('lista')}
          className="px-3.5 py-2 min-h-[38px] bg-white/92 hover:bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-md cursor-pointer whitespace-nowrap"
        >
          Vista Lista
        </button>
        <button
          type="button"
          onClick={() => setHudHidden((prev) => !prev)}
          className="px-3.5 py-2 min-h-[38px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md cursor-pointer whitespace-nowrap"
        >
          {hudHidden ? 'Mostrar Panel' : 'Ocultar HUD'}
        </button>
      </div>

      {/* Inspector lateral derecho compacto (sin tapar el centro de la escena 3D) */}
      {!hudHidden && (
        <aside className="absolute top-16 right-3 sm:right-5 bottom-20 w-[calc(100%-24px)] sm:w-[340px] max-h-[430px] overflow-y-auto z-10 bg-white/92 border border-slate-200 shadow-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-start gap-3 border-b border-slate-200 pb-3">
              <div
                className="w-11 h-11 flex items-center justify-center text-white shrink-0 shadow-sm"
                style={{ backgroundColor: BUILDING_COLORS[selectedBuilding.id].roof }}
              >
                <span className="material-symbols-outlined text-2xl">
                  {BUILDING_ICONS[selectedBuilding.id]}
                </span>
              </div>
              <div className="min-w-0">
                <span
                  className={`text-xs font-extrabold block tabular-nums ${BUILDING_COLORS[selectedBuilding.id].badge}`}
                >
                  Nivel {selectedBuilding.level} / {playerCapLevel} (Máx. 50)
                </span>
                <h4 className="text-lg font-extrabold text-slate-900 truncate">
                  {selectedBuilding.name}
                </h4>
                <span className="text-[11px] text-slate-500 block">{selectedBuilding.subtitle}</span>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">{selectedBuilding.description}</p>

            <div className="p-3 bg-sky-50 border border-sky-200 space-y-1">
              <span className="text-[11px] font-bold text-sky-700 block">Efecto Activo</span>
              <p className="text-xs font-semibold text-slate-800">{selectedBuilding.bonusText}</p>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs font-bold tabular-nums">
              <span className="text-slate-600">
                Saldo: €{onlineProfile.onlineBudgetM.toFixed(2)}M
              </span>
              <span className="text-slate-900">
                Coste: €{selectedBuilding.upgradeCostM.toFixed(2)}M
              </span>
            </div>

            <button
              type="button"
              disabled={
                busyId !== null ||
                selectedBuilding.level >= 50 ||
                selectedBuilding.level >= playerCapLevel ||
                onlineProfile.onlineBudgetM < selectedBuilding.upgradeCostM
              }
              onClick={() => void handleInstantUpgrade(selectedBuilding.id)}
              className="w-full py-3 min-h-[42px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              {selectedBuilding.level >= 50
                ? 'Nivel Máximo (50)'
                : selectedBuilding.level >= playerCapLevel
                  ? `Requiere Nivel Online ${selectedBuilding.level + 1}`
                  : busyId === selectedBuilding.id
                    ? 'Mejorando...'
                    : `Mejorar Instantáneo (€${selectedBuilding.upgradeCostM.toFixed(2)}M)`}
            </button>
          </div>
        </aside>
      )}

      {/* Dock inferior unificado para cambiar cámara por edificio */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-white/92 border border-slate-200 shadow-xl p-1.5 flex flex-wrap justify-center gap-1 max-w-[94vw]">
        <button
          type="button"
          onClick={() => {
            setCameraFocus('overview');
            sceneApiRef.current?.focusTarget('overview');
          }}
          className={`px-3 py-2 min-h-[36px] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
            cameraFocus === 'overview'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Vista General
        </button>
        {onlineProfile.hqBuildings.map((b) => {
          const active = selectedId === b.id && cameraFocus === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setSelectedId(b.id);
                setCameraFocus(b.id);
                sceneApiRef.current?.focusTarget(b.id);
              }}
              className={`px-3 py-2 min-h-[36px] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors tabular-nums ${
                active ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {b.name} (Nvl {b.level})
            </button>
          );
        })}
      </div>
    </div>
  );
}
