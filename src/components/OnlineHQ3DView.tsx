import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getHighLevelDriverChancePct } from '../data/onlineData';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildOnlineHQ3DCampus } from '../three/onlineHq3DBuilder';
import { OnlineHQModuleId, OnlineHQModuleState } from '../types';

interface OnlineHQ3DViewProps {
  teamColor: string;
  onlineLevel: number;
  budgetM: number;
  modules: OnlineHQModuleState[];
  onUpgradeModule: (id: OnlineHQModuleId) => void;
}

export function OnlineHQ3DView({
  teamColor,
  onlineLevel,
  budgetM,
  modules,
  onUpgradeModule,
}: OnlineHQ3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<OnlineHQModuleId>('engine');
  const [webglError, setWebglError] = useState(false);

  const selectedRef = useRef<OnlineHQModuleId>(selectedId);
  selectedRef.current = selectedId;

  const camFocusRef = useRef<((id: OnlineHQModuleId | 'overview') => void) | null>(null);

  const levelsKey = modules.map((m) => `${m.id}:${m.level}`).join('|');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 260);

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
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b111e);
    scene.fog = new THREE.FogExp2(0x0b111e, 0.0052);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 240);
    camera.position.set(0, 38, 38);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 14;
    controls.maxDistance = 88;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(0, 1.5, -1);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x162019, 0.72);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.68);
    sun.position.set(28, 42, 24);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -40;
      sun.shadow.camera.right = 40;
      sun.shadow.camera.top = 40;
      sun.shadow.camera.bottom = -40;
    }
    scene.add(sun);

    const levelsMap: Record<OnlineHQModuleId, number> = {
      engine: modules.find((m) => m.id === 'engine')?.level ?? 1,
      aero: modules.find((m) => m.id === 'aero')?.level ?? 1,
      drs: modules.find((m) => m.id === 'drs')?.level ?? 1,
      chassis: modules.find((m) => m.id === 'chassis')?.level ?? 1,
      market: modules.find((m) => m.id === 'market')?.level ?? 1,
    };

    const campus = buildOnlineHQ3DCampus({ teamColor, levels: levelsMap });
    scene.add(campus.root);

    let flyActive = false;
    const flyPos = new THREE.Vector3(0, 38, 38);
    const flyLook = new THREE.Vector3(0, 1.5, -1);

    camFocusRef.current = (target) => {
      if (target === 'overview') {
        flyPos.set(0, 40, 38);
        flyLook.set(0, 1.5, -1);
      } else {
        const b = campus.buildings[target];
        flyPos.copy(b.cameraOffset);
        flyLook.copy(b.center);
      }
      flyActive = true;
    };

    controls.addEventListener('start', () => {
      flyActive = false;
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(campus.hitMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.onlineHqModuleId as OnlineHQModuleId | undefined;
        if (id) {
          setSelectedId(id);
          camFocusRef.current?.(id);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const timer = new THREE.Timer();
    timer.connect(document);

    const renderFrame = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.06);
      const elapsed = timer.getElapsed();

      if (flyActive) {
        camera.position.lerp(flyPos, 1 - Math.exp(-5 * dt));
        controls.target.lerp(flyLook, 1 - Math.exp(-5 * dt));
        if (camera.position.distanceTo(flyPos) < 0.25) flyActive = false;
      }

      if (campus.buildings.aero.spinner) {
        campus.buildings.aero.spinner.rotation.z += dt * 3.8;
      }
      if (campus.buildings.market.spinner) {
        campus.buildings.market.spinner.rotation.y += dt * 0.9;
      }
      if (campus.buildings.drs.flap) {
        campus.buildings.drs.flap.rotation.x = Math.sin(elapsed * 1.8) * 0.35;
      }

      controls.update();
      renderer.render(scene, camera);

      const next = () => {
        if (!disposed) rafId = requestAnimationFrame(renderFrame);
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
    renderFrame();

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      camFocusRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      timer.dispose();
      controls.dispose();
      disposeObject3D(scene);
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [levelsKey, teamColor]);

  const activeMod = modules.find((m) => m.id === selectedId) ?? modules[0];
  const cappedByOnlineLvl = activeMod.level >= onlineLevel;
  const maxReached = activeMod.level >= activeMod.maxLevel;
  const canAfford = budgetM >= activeMod.upgradeCostM;
  const canUpgrade = !cappedByOnlineLvl && !maxReached && canAfford;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
      <div className="xl:col-span-8 relative border border-primary-fixed-dim/40 bg-[#0b111e] min-h-[280px] sm:min-h-[420px] xl:min-h-[480px] overflow-hidden">
        <div ref={mountRef} className="w-full h-[280px] sm:h-[420px] xl:h-[480px]" />

        {webglError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b111e] p-6 text-center gap-2">
            <span className="font-label-caps text-xs text-secondary">
              VISOR HQ ONLINE 3D NO DISPONIBLE
            </span>
            <p className="text-sm text-on-surface-variant max-w-md">
              Puedes seleccionar y mejorar las 5 instalaciones desde el panel lateral sin interrupción.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute top-2.5 left-2.5 sm:top-3 sm:left-3 bg-[#101524]/95 border border-outline-variant/40 px-2.5 py-1.5">
          <span className="font-label-caps text-[9px] sm:text-[10px] text-primary-fixed-dim block">
            CUARTEL GENERAL ONLINE 3D
          </span>
          <span className="font-data-mono text-[9px] sm:text-[10px] text-on-surface-variant hidden sm:block">
            Tope actual de instalaciones: Nivel {onlineLevel} (igual a tu Nivel Online)
          </span>
        </div>

        <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 bg-[#101524]/95 border border-outline-variant/50 px-1.5 sm:px-2 py-1.5 flex flex-wrap justify-center gap-1 w-[95%] sm:w-auto max-w-[95%]">
          <button
            type="button"
            onClick={() => camFocusRef.current?.('overview')}
            className="px-2.5 py-1.5 min-h-[34px] border border-outline-variant/40 text-on-surface-variant hover:text-white font-label-caps text-[9px] cursor-pointer"
          >
            SATÉLITE
          </button>
          {modules.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedId(m.id);
                camFocusRef.current?.(m.id);
              }}
              className={`px-2.5 py-1.5 min-h-[34px] border font-label-caps text-[9px] cursor-pointer ${
                selectedId === m.id
                  ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                  : 'border-transparent text-on-surface-variant hover:text-white'
              }`}
            >
              {m.id === 'engine'
                ? 'MOTOR'
                : m.id === 'aero'
                  ? 'AERO'
                  : m.id === 'drs'
                    ? 'DRS'
                    : m.id === 'chassis'
                      ? 'CHASIS'
                      : 'MERCADO'}
            </button>
          ))}
        </div>
      </div>

      {/* Inspector lateral de módulos */}
      <div className="xl:col-span-4 glass-panel border border-outline-variant/40 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="grid grid-cols-5 gap-1">
            {modules.map((m) => (
              <button
                key={`pill-${m.id}`}
                type="button"
                onClick={() => {
                  setSelectedId(m.id);
                  camFocusRef.current?.(m.id);
                }}
                className={`py-2 text-center border cursor-pointer ${
                  selectedId === m.id
                    ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 text-primary-fixed-dim'
                    : 'border-outline-variant/30 text-on-surface-variant hover:text-white'
                }`}
              >
                <span className="font-data-mono text-xs font-bold block">N{m.level}</span>
                <span className="font-label-caps text-[8px] block uppercase">
                  {m.id === 'engine'
                    ? 'MOT'
                    : m.id === 'aero'
                      ? 'AER'
                      : m.id === 'drs'
                        ? 'DRS'
                        : m.id === 'chassis'
                          ? 'CHS'
                          : 'MRC'}
                </span>
              </button>
            ))}
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant/35 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-label-caps text-[9px] text-primary-fixed-dim">
                  INSTALACIÓN DE LIGA
                </span>
                <h3 className="font-headline-md text-xl text-primary">{activeMod.name}</h3>
              </div>
              <span className="px-2.5 py-1 bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 font-data-mono text-xs font-bold text-primary-fixed-dim">
                NVL {activeMod.level} / {onlineLevel} (MAX {activeMod.maxLevel})
              </span>
            </div>

            <p className="text-sm text-on-surface-variant leading-relaxed">
              {activeMod.description}
            </p>

            <div className="p-2.5 bg-[#090d16] border border-white/10 font-data-mono text-xs text-emerald-400">
              {activeMod.bonusText}
            </div>

            {activeMod.id === 'market' && (
              <div className="p-2.5 bg-[#121622] border border-amber-400/35 font-data-mono text-xs text-amber-300">
                Probabilidad actual de pilotos Nvl 24–50 en mercado:{' '}
                <strong>{getHighLevelDriverChancePct(activeMod.level)}%</strong>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {cappedByOnlineLvl && !maxReached && (
            <div className="p-2.5 bg-secondary/15 border border-secondary/45 text-xs text-secondary font-body-bold">
              Bloqueado por Nivel Online: sube a Nivel Online {activeMod.level + 1} compitiendo en
              carreras para ampliar este edificio.
            </div>
          )}

          <button
            type="button"
            disabled={!canUpgrade}
            onClick={() => onUpgradeModule(activeMod.id)}
            className="w-full min-h-[44px] py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 disabled:opacity-40 cursor-pointer"
          >
            {maxReached
              ? 'NIVEL MÁXIMO (50) ALCANZADO'
              : cappedByOnlineLvl
                ? `REQUIERE NIVEL ONLINE ${activeMod.level + 1}`
                : !canAfford
                  ? `SALDO INSUFICIENTE (€${activeMod.upgradeCostM.toFixed(2)}M)`
                  : `MEJORAR A NIVEL ${activeMod.level + 1} (€${activeMod.upgradeCostM.toFixed(2)}M)`}
          </button>
        </div>
      </div>
    </div>
  );
}
