import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { useGame } from '../context/GameContext';
import { DISCIPLINES_CONFIG } from '../data/gameData';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildOnlineGarage3D, OnlineGarage3DBuild } from '../three/onlineGarage3DBuilder';
import {
  createCinematicComposer,
  STUDIO_GRADE_PRESETS,
} from '../three/volumetricSkyAndEffects';
import { CarLivery, DisciplineId } from '../types';
import { CarDesignControls } from './CarDesignControls';

type CameraPreset = 'isometrico' | 'lateral' | 'frontal' | 'trasero';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; targetXOpen: number; label: string }
> = {
  isometrico: { pos: [4.2, 2.05, 4.7], targetXOpen: -0.95, label: 'Isométrico' },
  lateral: { pos: [6.0, 1.25, 0.2], targetXOpen: -0.65, label: 'Lateral' },
  frontal: { pos: [-0.7, 1.45, 5.7], targetXOpen: -0.95, label: 'Frontal' },
  trasero: { pos: [-0.7, 1.65, -5.7], targetXOpen: -0.95, label: 'Trasero' },
};

export function StoryGarage3DView({ onOpenHq }: { onOpenHq?: () => void }) {
  const { story, updateLivery, showToast } = useGame();

  const [sideTab, setSideTab] = useState<'design' | 'parts'>('design');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometrico');
  const [autoRotate, setAutoRotate] = useState(true);
  const [hudHidden, setHudHidden] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const hudHiddenRef = useRef(hudHidden);
  hudHiddenRef.current = hudHidden;

  const initialCarRef = useRef<{
    discipline: DisciplineId;
    livery: CarLivery;
    tierIdx: number;
    teamName: string;
  } | null>(null);

  if (story && !initialCarRef.current) {
    initialCarRef.current = {
      discipline: story.discipline,
      livery: story.livery,
      tierIdx: story.discipline === 'gt' ? story.seriesTierIndex : 2,
      teamName: story.teamName,
    };
  }

  const sceneApiRef = useRef<{
    syncVehicle: (discipline: DisciplineId, livery: CarLivery, tierIdx: number) => void;
    applyCamera: (preset: CameraPreset, panelOpen: boolean) => void;
    pulse: (accentHex?: string) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    const initCar = initialCarRef.current;
    if (!container || !initCar) return;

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
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc2cedd);
    scene.fog = new THREE.Fog(0xc2cedd, 19, 46);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environmentIntensity = 0.64;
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

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x64748b, 0.56);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.4);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.radius = 4.5;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.68);
    rimLight.position.set(-6, 4.5, -5);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 1.25, 8, 2.2);
      softbox.position.set(0, 4.75, 0);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const garage: OnlineGarage3DBuild = buildOnlineGarage3D({
      discipline: initCar.discipline,
      livery: initCar.livery,
      seriesTierIndex: initCar.tierIdx,
      maxAnisotropy: maxAniso,
      bannerTitle: `SHOWROOM 3D · ${initCar.teamName.slice(0, 18).toUpperCase()}`,
    });
    scene.add(garage.root);

    const cinematic = createCinematicComposer(
      renderer,
      scene,
      camera,
      width,
      height,
      isSoftwareGl,
      STUDIO_GRADE_PRESETS.garage
    );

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
      syncVehicle: (discipline, livery, tierIdx) => {
        garage.syncVehicle(discipline, livery, tierIdx);
      },
      applyCamera: (preset, panelOpen) => {
        const cfg = CAMERA_PRESETS[preset];
        flyPos.set(...cfg.pos);
        flyLook.set(panelOpen ? cfg.targetXOpen : 0, 0.52, 0);
        flyActive = true;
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
  }, []);

  const gtTier = story?.discipline === 'gt' ? story.seriesTierIndex : 2;
  useEffect(() => {
    if (!story) return;
    sceneApiRef.current?.syncVehicle(story.discipline, story.livery, gtTier);
  }, [
    story?.discipline,
    gtTier,
    story?.livery.primaryColor,
    story?.livery.secondaryColor,
    story?.livery.accentColor,
    story?.livery.finish,
    story?.livery.number,
  ]);

  useEffect(() => {
    sceneApiRef.current?.applyCamera(cameraPreset, !hudHidden);
  }, [hudHidden, cameraPreset]);

  if (!story) return null;

  const discMeta = DISCIPLINES_CONFIG[story.discipline];
  const categoryName = discMeta.tiers[story.seriesTierIndex]?.name ?? discMeta.title;
  const avgHealth = Math.round(
    story.carParts.reduce((acc, p) => acc + p.health, 0) / Math.max(1, story.carParts.length)
  );

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden bg-slate-200 font-store text-slate-900">
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 p-6 text-center z-20">
          <p className="text-base font-bold text-slate-900">
            El garaje 3D requiere aceleración WebGL activa.
          </p>
        </div>
      )}

      {/* PANEL LATERAL IZQUIERDO: Diseño 3D en vivo + Estado de Piezas */}
      {!hudHidden && (
        <aside className="absolute top-3 left-3 sm:top-4 sm:left-4 short:top-2 short:left-2 bottom-20 short:bottom-2 w-[calc(100%-24px)] sm:w-[340px] lg:w-[365px] short:w-[270px] z-10 bg-white/92 border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="p-3.5 short:px-2.5 short:py-1.5 border-b border-slate-200 bg-sky-50/75 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <span className="text-[11px] short:text-[9px] font-bold text-sky-700 block truncate leading-tight">
                {categoryName}
              </span>
              <span className="text-base short:text-xs font-extrabold text-slate-900 truncate block leading-tight">
                {story.teamName}
              </span>
            </div>

            <div className="text-right tabular-nums shrink-0">
              <span className="text-[10px] short:text-[8.5px] font-bold text-slate-500 block leading-tight">Integridad</span>
              <span className="text-base short:text-xs font-extrabold text-slate-900 leading-tight">{avgHealth}%</span>
            </div>
          </div>

          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-100/80 shrink-0">
            <button
              type="button"
              onClick={() => setSideTab('design')}
              className={`py-2.5 short:py-1.5 text-xs short:text-[11px] font-extrabold cursor-pointer transition-colors ${
                sideTab === 'design'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Diseño 3D
            </button>
            <button
              type="button"
              onClick={() => setSideTab('parts')}
              className={`py-2.5 short:py-1.5 text-xs short:text-[11px] font-extrabold cursor-pointer transition-colors ${
                sideTab === 'parts'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Estado Piezas (6)
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 short:p-2 space-y-2.5 short:space-y-2">
            {sideTab === 'design' ? (
              <CarDesignControls
                livery={story.livery}
                onUpdateLivery={updateLivery}
                onPulse={(hex) => sceneApiRef.current?.pulse(hex)}
                onAppliedToast={() => showToast('Diseño 3D guardado en tu campaña.')}
              />
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-600">
                  Desgaste actual de los componentes de tu vehículo. Sustituye piezas desgastadas
                  desde el Cuartel General 3D.
                </p>
                {story.carParts.map((part) => {
                  const barColor =
                    part.health >= 75
                      ? 'bg-emerald-500'
                      : part.health >= 45
                        ? 'bg-amber-500'
                        : 'bg-rose-500';
                  return (
                    <div
                      key={part.id}
                      className="bg-white border border-slate-200 p-2.5 space-y-1.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-900">{part.name}</span>
                        <span className="text-slate-900 tabular-nums">
                          {Math.round(part.health)}%
                        </span>
                      </div>
                      <div className="h-2 bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full ${barColor}`}
                          style={{ width: `${Math.min(100, Math.max(2, part.health))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {onOpenHq && (
                  <button
                    type="button"
                    onClick={onOpenHq}
                    className="w-full py-2.5 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer transition-colors"
                  >
                    Ir a Cuartel General 3D (Piezas e I+D)
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* BOTÓN SUPERIOR DERECHO: Solo Vehículo 3D */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 short:top-2 short:right-2 z-10 flex items-center gap-2">
        <span className="hidden md:inline-block short:hidden bg-white/92 border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 shadow-lg">
          {discMeta.title} · Dorsal #{story.livery.number}
        </span>
        <button
          type="button"
          onClick={() => setHudHidden((prev) => !prev)}
          className="px-3.5 py-2 short:px-2.5 short:py-1 min-h-[40px] short:min-h-[30px] bg-white/92 hover:bg-white border border-slate-200 text-slate-900 font-extrabold text-xs short:text-[11px] cursor-pointer whitespace-nowrap shrink-0 shadow-lg transition-colors"
        >
          {hudHidden ? 'Mostrar Diseñador 3D' : 'Solo Vehículo 3D'}
        </button>
      </div>

      {/* DOCK INFERIOR: Presets de cámara 3D + Auto-giro */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 short:bottom-2 short:left-auto short:right-2 short:translate-x-0 z-10 bg-white/92 border border-slate-200 shadow-xl p-1.5 short:p-1 flex flex-wrap justify-center gap-1 short:gap-0.5 max-w-[94vw] short:max-w-[calc(100%-290px)]">
        {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setCameraPreset(key);
              sceneApiRef.current?.applyCamera(key, !hudHidden);
            }}
            className={`px-3 py-2 short:px-2 short:py-1 min-h-[36px] short:min-h-[28px] text-xs short:text-[10px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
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
          className={`px-3 py-2 short:px-2 short:py-1 min-h-[36px] short:min-h-[28px] text-xs short:text-[10px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
            autoRotate ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          {autoRotate ? 'Giro: Activo' : 'Giro: Pausa'}
        </button>
      </div>
    </div>
  );
}
