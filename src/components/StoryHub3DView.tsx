import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useGame } from '../context/GameContext';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import {
  buildStoryHubCampus,
  StoryHubCampusBuild,
  StoryHubTargetId,
} from '../three/storyHub3DBuilder';
import {
  createCinematicComposer,
  STUDIO_GRADE_PRESETS,
} from '../three/volumetricSkyAndEffects';

interface StoryHub3DViewProps {
  unlocked: boolean;
  onSelectBuilding: (target: 'team_hub' | 'garage' | 'sponsors' | 'training') => void;
  onTravelEastToHQ: () => void;
  onOpenInbox: () => void;
}

interface LabelDef {
  id: StoryHubTargetId;
  title: string;
  subtitle: string;
  icon: string;
  badgeClass: string;
  borderClass: string;
}

const HUB_LABELS: LabelDef[] = [
  {
    id: 'team_hub',
    title: 'Plantilla y Mercado',
    subtitle: 'Equipo y Fichajes',
    icon: 'apartment',
    badgeClass: 'bg-indigo-600 text-white',
    borderClass: 'border-indigo-400',
  },
  {
    id: 'garage',
    title: 'Garaje 3D',
    subtitle: 'Diseño y Coche',
    icon: 'directions_car',
    badgeClass: 'bg-sky-600 text-white',
    borderClass: 'border-sky-400',
  },
  {
    id: 'sponsors',
    title: 'Patrocinadores',
    subtitle: 'Acuerdos VIP',
    icon: 'handshake',
    badgeClass: 'bg-emerald-600 text-white',
    borderClass: 'border-emerald-400',
  },
  {
    id: 'training',
    title: 'Entrenamiento',
    subtitle: 'Simulador',
    icon: 'sports_esports',
    badgeClass: 'bg-violet-600 text-white',
    borderClass: 'border-violet-400',
  },
  {
    id: 'hq_east',
    title: 'ESTE → Cuartel General',
    subtitle: 'Viajar por la sierra',
    icon: 'markunread_mailbox',
    badgeClass: 'bg-sky-500 text-white',
    borderClass: 'border-sky-300',
  },
];

const _projVec = new THREE.Vector3();

export function StoryHub3DView({
  unlocked,
  onSelectBuilding,
  onTravelEastToHQ,
  onOpenInbox,
}: StoryHub3DViewProps) {
  const { story, account } = useGame();
  const mountRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Partial<Record<StoryHubTargetId, HTMLButtonElement | null>>>({});
  const [hoveredId, setHoveredId] = useState<StoryHubTargetId | null>(null);
  const hoveredRef = useRef<StoryHubTargetId | null>(null);

  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const onSelectRef = useRef(onSelectBuilding);
  onSelectRef.current = onSelectBuilding;
  const onTravelRef = useRef(onTravelEastToHQ);
  onTravelRef.current = onTravelEastToHQ;

  const liveryKey = story
    ? `${story.livery.primaryColor}-${story.livery.secondaryColor}-${story.livery.accentColor}-${story.livery.finish}-${story.discipline}-${story.seriesTierIndex}`
    : 'default';

  const triggerTarget = (id: StoryHubTargetId) => {
    if (!unlockedRef.current) return;
    if (id === 'hq_east') {
      onTravelRef.current();
    } else {
      onSelectRef.current(id);
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !story) return;

    const isSw = detectSoftwareGl();
    const width = container.clientWidth || 1024;
    const height = container.clientHeight || 560;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSw,
      powerPreference: isSw ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSw ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde4f7);
    scene.fog = new THREE.FogExp2(0xcde4f7, 0.0052);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;

    const isShortViewport = height < 360;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 360);
    camera.position.set(4, isShortViewport ? 30 : 24, isShortViewport ? 60 : 46);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSw;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minDistance = 20;
    controls.maxDistance = 88;
    controls.target.set(3.5, 2.2, 0.5);
    controls.update();

    // Warm sunlit key + cool sky/green hemisphere fill + soft rim light
    const hemi = new THREE.HemisphereLight(0xdff2ff, 0x5c804c, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4d6, 2.0);
    keyLight.position.set(-28, 46, 30);
    keyLight.castShadow = !isSw;
    if (!isSw) {
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.radius = 4.5;
      keyLight.shadow.camera.left = -45;
      keyLight.shadow.camera.right = 45;
      keyLight.shadow.camera.top = 38;
      keyLight.shadow.camera.bottom = -38;
      keyLight.shadow.camera.near = 5;
      keyLight.shadow.camera.far = 140;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(40, 22, -26);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const campus: StoryHubCampusBuild = buildStoryHubCampus(
      story.livery,
      story.discipline,
      story.seriesTierIndex,
      maxAniso
    );
    scene.add(campus.root);

    const cinematic = createCinematicComposer(
      renderer,
      scene,
      camera,
      width,
      height,
      isSw,
      STUDIO_GRADE_PRESETS.hqDay
    );

    if (!isSw) {
      renderer.compile(scene, camera);
    }

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastMoveRaycast = 0;

    const getHitTarget = (clientX: number, clientY: number): StoryHubTargetId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(campus.hitMeshes, false);
      if (!hits.length) return null;
      return (hits[0].object.userData.hubTargetId as StoryHubTargetId) ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveRaycast < 45) return;
      lastMoveRaycast = now;
      const hit = getHitTarget(e.clientX, e.clientY);
      if (hit !== hoveredRef.current) {
        hoveredRef.current = hit;
        setHoveredId(hit);
        renderer.domElement.style.cursor = hit && unlockedRef.current ? 'pointer' : 'grab';
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      const hit = getHitTarget(e.clientX, e.clientY);
      if (hit) triggerTarget(hit);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1024;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cinematic.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const updateProjectedLabels = () => {
      const w = container.clientWidth || renderer.domElement.clientWidth || 1;
      const h = container.clientHeight || renderer.domElement.clientHeight || 1;
      (Object.keys(campus.targets) as StoryHubTargetId[]).forEach((id) => {
        const el = labelRefs.current[id];
        if (!el) return;
        _projVec.copy(campus.targets[id].labelPos).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const rawX = (_projVec.x * 0.5 + 0.5) * w;
        const rawY = (-_projVec.y * 0.5 + 0.5) * h;
        const padX = h < 340 ? 58 : 74;
        const padTop = h < 340 ? 46 : 64;
        const sx = Math.max(padX, Math.min(w - padX, rawX));
        const sy = Math.max(padTop, Math.min(h - 6, rawY));
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      });
    };

    let disposed = false;
    let frameId = 0;
    const timers: number[] = [];
    const registerTimer = (id: number) => timers.push(id);
    const clock = new THREE.Clock();

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      controls.update();
      campus.update(dt, elapsed, hoveredRef.current);
      cinematic.render(elapsed);
      updateProjectedLabels();

      if (isSw) {
        afterDraw(renderer, tick, registerTimer, () => disposed);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      timers.forEach((t) => clearTimeout(t));
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      cinematic.dispose();
      disposeObject3D(campus.root);
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveryKey]);

  if (!story) return null;

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden select-none bg-[#cde4f7]">
      {/* Dedicated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Minimal Top-Left Campus Badge (opaque/rgba, NO backdrop-blur over WebGL) */}
      <div
        className="absolute top-3 left-3 sm:top-4 sm:left-4 short:top-2 short:left-2 z-10 pointer-events-none px-4 py-2.5 short:px-2.5 short:py-1 rounded-2xl short:rounded-xl border border-white/90 shadow-lg"
        style={{ backgroundColor: 'rgba(255, 255, 255, 0.9)' }}
      >
        <span className="text-[10px] short:text-[8.5px] font-extrabold uppercase tracking-widest text-sky-700 block leading-tight">
          Campus · Nivel cuenta {account.level} · Temp. completas {story.seasonsCompleted}
        </span>
        <h1 className="text-lg sm:text-xl short:text-sm font-extrabold text-slate-900 leading-tight">
          {unlocked ? story.teamName : 'Recepción de la Escudería'}
        </h1>
      </div>

      {/* Top-Right Compact Interaction Hint */}
      <div
        className="hidden sm:flex short:hidden absolute top-4 right-4 z-10 pointer-events-none items-center gap-2 px-3 py-1.5 rounded-xl border border-white/80 text-[11px] font-bold text-slate-700 shadow-md"
        style={{ backgroundColor: 'rgba(255, 255, 255, 0.86)' }}
      >
        <span className="material-symbols-outlined text-base text-sky-600">3d_rotation</span>
        <span>Arrastra para rotar · Pulsa un edificio</span>
      </div>

      {/* Floating Screen-Projected Clickable Building Labels */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
        {HUB_LABELS.map((lbl) => {
          const isHov = hoveredId === lbl.id;
          const isEast = lbl.id === 'hq_east';
          return (
            <button
              key={lbl.id}
              type="button"
              ref={(el) => {
                labelRefs.current[lbl.id] = el;
              }}
              disabled={!unlocked}
              onClick={() => triggerTarget(lbl.id)}
              onMouseEnter={() => {
                if (!unlocked) return;
                hoveredRef.current = lbl.id;
                setHoveredId(lbl.id);
              }}
              onMouseLeave={() => {
                if (hoveredRef.current === lbl.id) {
                  hoveredRef.current = null;
                  setHoveredId(null);
                }
              }}
              style={{
                backgroundColor: isHov
                  ? 'rgba(255, 255, 255, 0.99)'
                  : isEast
                    ? 'rgba(12, 74, 110, 0.92)'
                    : 'rgba(255, 255, 255, 0.92)',
                left: 0,
                top: 0,
                opacity: 0,
                transition: 'opacity 180ms ease, box-shadow 150ms ease, border-color 150ms ease',
              }}
              className={`absolute flex items-center gap-2 short:gap-1 px-2.5 py-1.5 short:px-1.5 short:py-0.5 rounded-xl short:rounded-lg border-2 short:border shadow-lg whitespace-nowrap ${
                lbl.borderClass
              } ${
                unlocked
                  ? 'cursor-pointer hover:shadow-xl'
                  : 'opacity-50 grayscale cursor-not-allowed'
              } ${isHov ? 'scale-105' : ''}`}
            >
              <span
                className={`w-7 h-7 short:w-5 short:h-5 rounded-lg short:rounded flex items-center justify-center shrink-0 ${
                  !unlocked ? 'bg-slate-300 text-slate-600' : lbl.badgeClass
                }`}
              >
                <span className="material-symbols-outlined text-base short:text-[13px]">
                  {!unlocked ? 'lock' : lbl.icon}
                </span>
              </span>
              <span className="text-left leading-tight">
                <span
                  className={`block text-[11px] sm:text-xs short:text-[10px] font-extrabold ${
                    isEast && !isHov ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {lbl.title}
                </span>
                <span
                  className={`block short:hidden text-[9px] font-bold ${
                    isEast && !isHov ? 'text-sky-200' : 'text-slate-600'
                  }`}
                >
                  {!unlocked ? 'Acepta la oferta en Email' : lbl.subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Onboarding callout when bankruptcy offer hasn't been accepted yet */}
      {!unlocked && (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-xl w-[92%] rounded-2xl border-2 border-amber-400 p-3.5 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3"
          style={{ backgroundColor: 'rgba(255, 251, 235, 0.96)' }}
        >
          <p className="text-xs sm:text-sm text-amber-950 font-semibold text-center sm:text-left">
            Abre <strong>Email</strong> en la barra inferior para aceptar la compra del equipo y
            desbloquear el campus.
          </p>
          <button
            type="button"
            onClick={onOpenInbox}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer shadow-sm"
          >
            Abrir Email →
          </button>
        </div>
      )}
    </div>
  );
}
