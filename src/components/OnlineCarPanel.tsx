import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { useGame } from '../context/GameContext';
import {
  ONLINE_CAR_STAT_META,
  ONLINE_FUEL_SUPPLIERS,
  ONLINE_TYRE_SUPPLIERS,
} from '../data/onlineData';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildOnlineGarage3D, OnlineGarage3DBuild } from '../three/onlineGarage3DBuilder';
import { CarLivery, DisciplineId, OnlineCarPartId, OnlineCarStatId } from '../types';
import { CarDesignControls } from './CarDesignControls';

type CameraPreset = 'isometrico' | 'lateral' | 'frontal' | 'trasero';

const CAR_CLASS_LABELS: { id: DisciplineId; label: string; desc: string }[] = [
  { id: 'monoplazas', label: 'Monoplazas', desc: 'Máxima carga aerodinámica y agilidad en curva.' },
  { id: 'gt', label: 'GT', desc: 'Gran turismo equilibrado con frenada estable.' },
  { id: 'resistencia', label: 'Hypercar', desc: 'Prototipo híbrido de alta velocidad sostenida.' },
];

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; targetXOpen: number; label: string }
> = {
  isometrico: { pos: [4.2, 2.05, 4.7], targetXOpen: -0.95, label: 'Isométrico' },
  lateral: { pos: [6.0, 1.25, 0.2], targetXOpen: -0.65, label: 'Lateral' },
  frontal: { pos: [-0.7, 1.45, 5.7], targetXOpen: -0.95, label: 'Frontal' },
  trasero: { pos: [-0.7, 1.65, -5.7], targetXOpen: -0.95, label: 'Trasero' },
};

export function OnlineCarPanel() {
  const {
    onlineProfile,
    onlineLivery,
    updateLivery,
    showToast,
    upgradeOnlineCarStat,
    repairOnlineCarPart,
    updateOnlineCarConfig,
  } = useGame();

  const [sideTab, setSideTab] = useState<'stats' | 'repair' | 'design' | 'suppliers'>('stats');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometrico');
  const [autoRotate, setAutoRotate] = useState(true);
  const [hudHidden, setHudHidden] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [webglError, setWebglError] = useState(false);

  const effectiveLivery: CarLivery = {
    ...onlineLivery,
    helmetSkin: onlineProfile.equippedHelmet,
  };

  const mountRef = useRef<HTMLDivElement | null>(null);
  const latestCarRef = useRef<{ discipline: DisciplineId; livery: CarLivery }>({
    discipline: onlineProfile.carClass,
    livery: effectiveLivery,
  });
  latestCarRef.current = {
    discipline: onlineProfile.carClass,
    livery: effectiveLivery,
  };

  const sceneApiRef = useRef<{
    syncVehicle: (discipline: DisciplineId, livery: CarLivery) => void;
    applyCamera: (preset: CameraPreset, panelOpen: boolean) => void;
    setAutoSpin: (v: boolean) => void;
    pulse: (accentHex?: string) => void;
  } | null>(null);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const hudHiddenRef = useRef(hudHidden);
  hudHiddenRef.current = hudHidden;

  const fiabilidadBuilding = onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad');
  const fiabilidadLvl = fiabilidadBuilding?.level ?? 1;
  const repairDiscountPct = Math.min(45, Number(((fiabilidadLvl - 1) * 1.5).toFixed(1)));

  const statValues = Object.values(onlineProfile.carStats) as number[];
  const overallCarRating = Math.round(
    statValues.reduce((acc, v) => acc + v, 0) / Math.max(1, statValues.length)
  );

  const totalRepairAllCostM = Number(
    onlineProfile.carParts
      .filter((p) => p.health < 99.5)
      .reduce((sum, p) => {
        const missingPct = Math.max(0.05, (100 - p.health) / 100);
        return sum + p.repairCostM * missingPct * (1 - repairDiscountPct / 100);
      }, 0)
      .toFixed(2)
  );

  const activeClassMeta =
    CAR_CLASS_LABELS.find((c) => c.id === onlineProfile.carClass) ?? CAR_CLASS_LABELS[0];

  // Montaje único del Garaje 3D a pantalla completa
  useEffect(() => {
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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdfe8f2);
    scene.fog = new THREE.FogExp2(0xdfe8f2, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environmentIntensity = 0.92;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.isometrico.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 2.6;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(
      hudHiddenRef.current ? 0 : CAMERA_PRESETS.isometrico.targetXOpen,
      0.52,
      0
    );

    // Iluminación de estudio de 3 puntos + softboxes cenitales
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x94a3b8, 0.88);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.85);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.72);
    rimLight.position.set(-6, 4.5, -5);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 3.2, 8, 2.2);
      softbox.position.set(0, 4.75, 0);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const garage: OnlineGarage3DBuild = buildOnlineGarage3D({
      discipline: latestCarRef.current.discipline,
      livery: latestCarRef.current.livery,
      maxAnisotropy: maxAniso,
      showHelmetStand: true,
    });
    scene.add(garage.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let flyActive = false;
    const flyPos = new THREE.Vector3(...CAMERA_PRESETS.isometrico.pos);
    const flyLook = new THREE.Vector3(
      hudHiddenRef.current ? 0 : CAMERA_PRESETS.isometrico.targetXOpen,
      0.52,
      0
    );

    controls.addEventListener('start', () => {
      flyActive = false;
    });

    sceneApiRef.current = {
      syncVehicle: (discipline, livery) => {
        garage.syncVehicle(discipline, livery);
      },
      applyCamera: (preset, panelOpen) => {
        const cfg = CAMERA_PRESETS[preset];
        flyPos.set(...cfg.pos);
        flyLook.set(panelOpen ? cfg.targetXOpen : 0, 0.52, 0);
        flyActive = true;
      },
      setAutoSpin: (v) => {
        autoRotateRef.current = v;
      },
      pulse: (accentHex) => {
        garage.triggerStatPulse(accentHex);
      },
    };

    const timer = new THREE.Timer();
    timer.connect(document);

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.06);
      const elapsed = timer.getElapsed();

      if (flyActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, flyPos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, flyPos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, flyPos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, flyLook.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, flyLook.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, flyLook.z, 6, dt);
        if (camera.position.distanceTo(flyPos) < 0.05 && controls.target.distanceTo(flyLook) < 0.03) {
          flyActive = false;
        }
      }

      garage.update(dt, elapsed, !isSoftwareGl && autoRotateRef.current);
      controls.update();
      renderer.render(scene, camera);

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
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      sceneApiRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      timer.dispose();
      controls.dispose();
      disposeObject3D(scene);
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sincronizar modelo de coche / pintura / casco 3D sin reconstruir el canvas WebGL
  useEffect(() => {
    sceneApiRef.current?.syncVehicle(onlineProfile.carClass, {
      ...onlineLivery,
      helmetSkin: onlineProfile.equippedHelmet,
    });
  }, [
    onlineProfile.carClass,
    onlineProfile.equippedHelmet,
    onlineLivery.primaryColor,
    onlineLivery.secondaryColor,
    onlineLivery.accentColor,
    onlineLivery.finish,
    onlineLivery.number,
  ]);

  // Ajustar encuadre lateral cuando se muestra/oculta el panel de Puntos de Inteligencia
  useEffect(() => {
    sceneApiRef.current?.applyCamera(cameraPreset, !hudHidden);
  }, [hudHidden, cameraPreset]);

  return (
    <div className="relative w-full h-[calc(100vh-142px)] min-h-[620px] overflow-hidden bg-slate-200 font-store text-slate-900">
      {/* Canvas 3D Pantalla Completa */}
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 p-6 text-center z-20">
          <p className="text-base font-bold text-slate-900">
            El garaje 3D requiere aceleración WebGL activa.
          </p>
        </div>
      )}

      {/* PANEL LATERAL IZQUIERDO: Puntos de Inteligencia + 8 Estadísticas / Reparación / Proveedores */}
      {!hudHidden && (
        <aside className="absolute top-3 left-3 sm:top-4 sm:left-5 bottom-20 w-[calc(100%-24px)] sm:w-[375px] z-10 bg-white/92 border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Resumen Puntos de Inteligencia + Valoración */}
          <div className="p-4 border-b border-slate-200 bg-sky-50/75 flex items-center justify-between gap-3 shrink-0">
            <div>
              <span className="text-[11px] font-bold text-sky-700 block">
                Puntos de Inteligencia
              </span>
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums leading-tight">
                {onlineProfile.intelligencePoints}
              </span>
            </div>

            <div className="flex items-center gap-4 text-right tabular-nums">
              <div>
                <span className="text-[10px] font-bold text-slate-500 block">Global</span>
                <span className="text-base font-extrabold text-slate-900">
                  {overallCarRating}/100
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-emerald-700 block">Saldo</span>
                <span className="text-base font-extrabold text-slate-900">
                  €{onlineProfile.onlineBudgetM.toFixed(1)}M
                </span>
              </div>
            </div>
          </div>

          {/* Sub-pestañas del Garaje */}
          <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-100/80 shrink-0">
            <button
              type="button"
              onClick={() => setSideTab('stats')}
              className={`py-2.5 text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'stats'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              I+D (8)
            </button>
            <button
              type="button"
              onClick={() => setSideTab('repair')}
              className={`py-2.5 text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'repair'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Reparar (3)
            </button>
            <button
              type="button"
              onClick={() => setSideTab('design')}
              className={`py-2.5 text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'design'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Diseño 3D
            </button>
            <button
              type="button"
              onClick={() => setSideTab('suppliers')}
              className={`py-2.5 text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'suppliers'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Proveedores
            </button>
          </div>

          {/* Contenido scrollable del panel lateral */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {sideTab === 'stats' && (
              <>
                <p className="text-[11px] text-slate-600 pb-0.5">
                  Invierte tus Puntos de Inteligencia para mejorar el rendimiento de tu{' '}
                  <strong>{activeClassMeta.label}</strong>.
                </p>

                {ONLINE_CAR_STAT_META.map((meta) => {
                  const value = onlineProfile.carStats[meta.id];
                  const canUpgrade =
                    onlineProfile.intelligencePoints >= 1 && value < 100 && busyKey === null;
                  const busy = busyKey === `stat-${meta.id}`;
                  return (
                    <div
                      key={meta.id}
                      className="bg-white border border-slate-200 p-2.5 flex items-center gap-2.5 shadow-sm"
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {meta.label}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {value}
                            <span className="text-[10px] font-medium text-slate-500">/100</span>
                          </span>
                        </div>
                        <div className="h-2 bg-slate-200 overflow-hidden">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, value)}%`,
                              backgroundColor: meta.accentHex,
                            }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canUpgrade || busy}
                        onClick={async () => {
                          setBusyKey(`stat-${meta.id}`);
                          try {
                            const ok = await upgradeOnlineCarStat(meta.id as OnlineCarStatId);
                            if (ok) {
                              sceneApiRef.current?.pulse(meta.accentHex);
                            }
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="px-2.5 py-2 min-h-[36px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {value >= 100 ? 'MÁX' : busy ? '...' : '+2 (1 P.)'}
                      </button>
                    </div>
                  );
                })}
              </>
            )}

            {sideTab === 'repair' && (
              <div className="space-y-3">
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Fábrica Fiabilidad HQ Nvl {fiabilidadLvl}:{' '}
                  <strong>{repairDiscountPct}% dto.</strong> en reparaciones.
                </div>

                {onlineProfile.carParts.map((part) => {
                  const missingPct = Math.max(0.05, (100 - part.health) / 100);
                  const costM = Number(
                    (part.repairCostM * missingPct * (1 - repairDiscountPct / 100)).toFixed(2)
                  );
                  const needsRepair = part.health < 99.5;
                  const barColor =
                    part.health >= 75
                      ? 'bg-emerald-500'
                      : part.health >= 45
                        ? 'bg-amber-500'
                        : 'bg-rose-500';
                  const busy = busyKey === `part-${part.id}`;
                  return (
                    <div
                      key={part.id}
                      className="bg-white border border-slate-200 p-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{part.name}</span>
                        <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {Math.round(part.health)}%
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${Math.min(100, Math.max(2, part.health))}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!needsRepair || onlineProfile.onlineBudgetM < costM || busy}
                        onClick={async () => {
                          setBusyKey(`part-${part.id}`);
                          try {
                            const ok = await repairOnlineCarPart(part.id as OnlineCarPartId);
                            if (ok) sceneApiRef.current?.pulse('#10b981');
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="w-full py-2 min-h-[38px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-40 transition-colors"
                      >
                        {!needsRepair
                          ? 'Estado Óptimo (100%)'
                          : busy
                            ? 'Reparando...'
                            : `Reparar (€${costM.toFixed(2)}M)`}
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  disabled={
                    totalRepairAllCostM <= 0 ||
                    onlineProfile.onlineBudgetM < totalRepairAllCostM ||
                    busyKey !== null
                  }
                  onClick={async () => {
                    setBusyKey('repair-all');
                    try {
                      const ok = await repairOnlineCarPart('all');
                      if (ok) sceneApiRef.current?.pulse('#10b981');
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="w-full py-2.5 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer disabled:opacity-40 transition-colors"
                >
                  {totalRepairAllCostM <= 0
                    ? 'Vehículo al 100%'
                    : `Reparar Todo (€${totalRepairAllCostM.toFixed(2)}M)`}
                </button>
              </div>
            )}

            {sideTab === 'design' && (
              <CarDesignControls
                livery={onlineLivery}
                onUpdateLivery={updateLivery}
                onPulse={(hex) => sceneApiRef.current?.pulse(hex)}
                onAppliedToast={() => showToast('Diseño 3D guardado correctamente.')}
              />
            )}

            {sideTab === 'suppliers' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-slate-800 block">
                    Proveedor de Neumáticos
                  </span>
                  {ONLINE_TYRE_SUPPLIERS.map((sup) => {
                    const active = onlineProfile.suppliers.tyreSupplier === sup;
                    return (
                      <button
                        key={sup}
                        type="button"
                        onClick={() => void updateOnlineCarConfig({ tyreSupplier: sup })}
                        className={`w-full px-3 py-2 text-left text-xs font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-600 border-sky-700 text-white'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {sup}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-slate-800 block">
                    Proveedor de Combustible
                  </span>
                  {ONLINE_FUEL_SUPPLIERS.map((sup) => {
                    const active = onlineProfile.suppliers.fuelSupplier === sup;
                    return (
                      <button
                        key={sup}
                        type="button"
                        onClick={() => void updateOnlineCarConfig({ fuelSupplier: sup })}
                        className={`w-full px-3 py-2 text-left text-xs font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-400 border-amber-500 text-slate-950'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {sup}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* BARRA SUPERIOR DERECHA: Selector Monoplazas / GT / Hypercar + Ocultar HUD */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-10 flex flex-wrap items-center justify-end gap-2">
        <div className="flex items-center gap-1 bg-white/92 p-1 border border-slate-200 shadow-lg">
          {CAR_CLASS_LABELS.map((cls) => (
            <button
              key={cls.id}
              type="button"
              disabled={busyKey !== null}
              onClick={async () => {
                if (onlineProfile.carClass === cls.id) return;
                setBusyKey(`cls-${cls.id}`);
                try {
                  await updateOnlineCarConfig({ carClass: cls.id });
                } finally {
                  setBusyKey(null);
                }
              }}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                onlineProfile.carClass === cls.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cls.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setHudHidden((prev) => !prev)}
          className="px-3.5 py-2 min-h-[42px] bg-white/92 hover:bg-white border border-slate-200 text-slate-900 font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0 shadow-lg transition-colors"
        >
          {hudHidden ? 'Mostrar Panel Garaje' : 'Solo Vehículo 3D'}
        </button>
      </div>

      {/* DOCK INFERIOR: Presets de cámara 3D + Auto-giro */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-white/92 border border-slate-200 shadow-xl p-1.5 flex flex-wrap justify-center gap-1 max-w-[94vw]">
        {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setCameraPreset(key);
              sceneApiRef.current?.applyCamera(key, !hudHidden);
            }}
            className={`px-3 py-2 min-h-[36px] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
              cameraPreset === key
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {CAMERA_PRESETS[key].label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          className={`px-3 py-2 min-h-[36px] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
            autoRotate ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          {autoRotate ? 'Giro: Activo' : 'Giro: Pausa'}
        </button>
      </div>
    </div>
  );
}
