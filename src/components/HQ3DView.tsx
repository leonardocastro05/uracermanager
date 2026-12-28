import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { isTyreBuildingUnlocked, useGame } from '../context/GameContext';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildHQ3DCampus, HQCampusBuild } from '../three/hq3DBuilder';
import {
  createCinematicComposer,
  STUDIO_GRADE_PRESETS,
} from '../three/volumetricSkyAndEffects';
import { HQBuildingId, HQModuleId } from '../types';

const BUILDING_LABELS: { id: HQBuildingId; label: string; icon: string }[] = [
  { id: 'engine', label: 'Motor', icon: 'engineering' },
  { id: 'technology', label: 'Tecnología', icon: 'bolt' },
  { id: 'wings', label: 'Alerones', icon: 'air' },
  { id: 'reliability', label: 'Fiabilidad', icon: 'build_circle' },
  { id: 'tyres', label: 'Neumáticos', icon: 'tire_repair' },
];

function createCampusSkyDome(mode: 'day' | 'night'): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (mode === 'night') {
    g.addColorStop(0, '#040711');
    g.addColorStop(0.5, '#091224');
    g.addColorStop(0.82, '#142038');
    g.addColorStop(1, '#1a202c');
  } else {
    g.addColorStop(0, '#2c6196');
    g.addColorStop(0.45, '#689fd2');
    g.addColorStop(0.75, '#c7d9e8');
    g.addColorStop(1, '#827768');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  if (mode === 'night') {
    // Estrellas nítidas en el cielo nocturno
    for (let i = 0; i < 160; i++) {
      const sx = (i * 89 + 17) % 512;
      const sy = 8 + ((i * 53) % 135);
      const r = i % 7 === 0 ? 1.5 : 0.9;
      ctx.fillStyle = i % 5 === 0 ? '#bae6fd' : '#f8fafc';
      ctx.globalAlpha = 0.45 + (i % 4) * 0.14;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;
  } else {
    // Nubes tenues de cielo industrial despejado
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    for (let i = 0; i < 16; i++) {
      const cx = (i * 57) % 512;
      const cy = 62 + ((i * 23) % 68);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 38 + (i % 3) * 18, 6 + (i % 2) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(180, 28, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

export function HQ3DView({ onBackToCampus }: { onBackToCampus?: () => void } = {}) {
  const {
    story,
    account,
    upgradeHQModule,
    replaceCarPart,
    createTyreBrand,
  } = useGame();

  const [selectedBuilding, setSelectedBuilding] = useState<HQBuildingId>('engine');
  const [cameraFocus, setCameraFocus] = useState<'satellite' | HQBuildingId>('satellite');
  const [skyMode, setSkyMode] = useState<'day' | 'night'>('day');
  const [brandInput, setBrandInput] = useState('ApexGrip Slicks');

  const mountRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<'satellite' | HQBuildingId>('satellite');
  focusRef.current = cameraFocus;
  const skyModeRef = useRef<'day' | 'night'>('day');
  skyModeRef.current = skyMode;

  const tyresUnlocked = story ? isTyreBuildingUnlocked(story, account.level) : false;
  const avgPartHealth = story
    ? story.carParts.reduce((s, p) => s + p.health, 0) / Math.max(1, story.carParts.length)
    : 100;

  const engineLvl = story?.hqModules.find((m) => m.id === 'engine')?.level ?? 1;
  const batteryLvl = story?.hqModules.find((m) => m.id === 'battery')?.level ?? 1;
  const drsLvl = story?.hqModules.find((m) => m.id === 'drs')?.level ?? 1;
  const frontWingLvl = story?.hqModules.find((m) => m.id === 'front_wing')?.level ?? 1;
  const rearWingLvl = story?.hqModules.find((m) => m.id === 'rear_wing')?.level ?? 1;
  const reliabilityLvl = story?.hqModules.find((m) => m.id === 'reliability')?.level ?? 1;
  const tyresLvl = story?.hqModules.find((m) => m.id === 'tyres')?.level ?? 0;
  const teamColor = story?.livery.primaryColor ?? '#00dce3';
  const liveryKey = story
    ? `${story.livery.primaryColor}-${story.livery.secondaryColor}-${story.livery.accentColor}-${story.livery.finish}-${story.discipline}-${story.seriesTierIndex}`
    : 'default';

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSw = detectSoftwareGl();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 440;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSw,
      powerPreference: isSw ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSw ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = skyModeRef.current === 'night' ? 1.15 : 1.02;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const dayHorizonColor = new THREE.Color(0xb8c8d8);
    const nightHorizonColor = new THREE.Color(0x0b1322);
    const activeBgColor = (skyModeRef.current === 'night' ? nightHorizonColor : dayHorizonColor).clone();
    const scene = new THREE.Scene();
    scene.background = activeBgColor;
    const fog = new THREE.FogExp2(activeBgColor.getHex(), 0.0044);
    scene.fog = fog;

    const daySkyDome = createCampusSkyDome('day');
    const nightSkyDome = createCampusSkyDome('night');
    daySkyDome.visible = skyModeRef.current !== 'night';
    nightSkyDome.visible = skyModeRef.current === 'night';
    scene.add(daySkyDome, nightSkyDome);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = skyModeRef.current === 'night' ? 0.42 : 0.85;

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 320);
    camera.position.set(0, 50, 64);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSw;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minDistance = 12;
    controls.maxDistance = 125;
    controls.target.set(0, 0.5, 11);

    const dayHemiSky = new THREE.Color(0xd6eaff);
    const nightHemiSky = new THREE.Color(0x3b639b);
    const dayHemiGround = new THREE.Color(0x4b4238);
    const nightHemiGround = new THREE.Color(0x111827);
    const hemi = new THREE.HemisphereLight(
      skyModeRef.current === 'night' ? nightHemiSky : dayHemiSky,
      skyModeRef.current === 'night' ? nightHemiGround : dayHemiGround,
      skyModeRef.current === 'night' ? 0.48 : 0.92
    );
    scene.add(hemi);

    const daySunColor = new THREE.Color(0xfff7ea);
    const nightMoonColor = new THREE.Color(0x93c5fd);
    const sun = new THREE.DirectionalLight(
      skyModeRef.current === 'night' ? nightMoonColor : daySunColor,
      skyModeRef.current === 'night' ? 0.72 : 2.05
    );
    sun.position.set(30, 46, 28);
    if (!isSw) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.radius = 4.5;
      sun.shadow.camera.left = -46;
      sun.shadow.camera.right = 46;
      sun.shadow.camera.top = 46;
      sun.shadow.camera.bottom = -46;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 130;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x9ec5f8, 0.45);
    rimLight.position.set(-34, 22, -30);
    scene.add(rimLight);

    // Luces cálidas de carretera y plaza para el modo noche (sin coste extra de sombras)
    const nightCampusGlow = new THREE.PointLight(0xfde68a, skyModeRef.current === 'night' ? 28 : 0, 56, 1.5);
    nightCampusGlow.position.set(0, 12, 4);
    scene.add(nightCampusGlow);

    const nightRoadGlow = new THREE.PointLight(0xfef08a, skyModeRef.current === 'night' ? 32 : 0, 70, 1.5);
    nightRoadGlow.position.set(0, 9, 34);
    scene.add(nightRoadGlow);

    const maxAniso = isSw ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const campus: HQCampusBuild = buildHQ3DCampus({
      teamColor,
      teamName: story?.teamName,
      livery: story?.livery,
      discipline: story?.discipline,
      seriesTierIndex: story?.seriesTierIndex,
      tyresUnlocked,
      avgPartHealth,
      maxAnisotropy: maxAniso,
      levels: {
        engine: engineLvl,
        battery: batteryLvl,
        drs: drsLvl,
        frontWing: frontWingLvl,
        rearWing: rearWingLvl,
        reliability: reliabilityLvl,
        tyres: tyresLvl,
      },
    });
    scene.add(campus.root);

    // Raycasting para seleccionar edificio al clicar en 3D
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(campus.hitMeshes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.hqBuildingId as HQBuildingId | undefined;
        if (bId) {
          setSelectedBuilding(bId);
          setCameraFocus(bId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastFocus: 'satellite' | HQBuildingId = focusRef.current;
    let flying = false;
    const goalPos = new THREE.Vector3(0, 40, 36);
    const goalTarget = new THREE.Vector3(0, 1.2, -1);

    const syncTargetGoals = (mode: 'satellite' | HQBuildingId) => {
      if (mode === 'satellite') {
        goalPos.set(0, 50, 64);
        goalTarget.set(0, 0.5, 11);
      } else {
        const b = campus.buildings[mode];
        goalPos.copy(b.cameraOffset);
        goalTarget.copy(b.center);
      }
      flying = true;
    };

    const onUserOrbitStart = () => {
      flying = false;
    };
    controls.addEventListener('start', onUserOrbitStart);

    const cinematic = createCinematicComposer(
      renderer,
      scene,
      camera,
      width,
      height,
      isSw,
      skyModeRef.current === 'night' ? STUDIO_GRADE_PRESETS.hqNight : STUDIO_GRADE_PRESETS.hqDay
    );
    let lastGradeNight = skyModeRef.current === 'night';

    const timer = new THREE.Timer();
    timer.connect(document);
    let rafId = 0;
    let timeoutId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(0.06, Math.max(0.001, timer.getDelta()));
      const elapsed = timer.getElapsed();
      const isNight = skyModeRef.current === 'night';
      if (isNight !== lastGradeNight) {
        lastGradeNight = isNight;
        cinematic.setGrade(
          isNight ? STUDIO_GRADE_PRESETS.hqNight : STUDIO_GRADE_PRESETS.hqDay
        );
      }

      daySkyDome.visible = !isNight;
      nightSkyDome.visible = isNight;

      const lerpAlpha = Math.min(1, dt * 4.0);
      activeBgColor.lerp(isNight ? nightHorizonColor : dayHorizonColor, lerpAlpha);
      fog.color.copy(activeBgColor);
      fog.density = THREE.MathUtils.lerp(fog.density, isNight ? 0.0052 : 0.0042, lerpAlpha);

      hemi.color.lerp(isNight ? nightHemiSky : dayHemiSky, lerpAlpha);
      hemi.groundColor.lerp(isNight ? nightHemiGround : dayHemiGround, lerpAlpha);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, isNight ? 0.48 : 0.92, lerpAlpha);

      sun.color.lerp(isNight ? nightMoonColor : daySunColor, lerpAlpha);
      sun.intensity = THREE.MathUtils.lerp(sun.intensity, isNight ? 0.72 : 2.05, lerpAlpha);
      scene.environmentIntensity = THREE.MathUtils.lerp(
        scene.environmentIntensity,
        isNight ? 0.36 : 0.85,
        lerpAlpha
      );
      nightCampusGlow.intensity = THREE.MathUtils.lerp(
        nightCampusGlow.intensity,
        isNight ? 28 : 0,
        lerpAlpha
      );
      nightRoadGlow.intensity = THREE.MathUtils.lerp(
        nightRoadGlow.intensity,
        isNight ? 32 : 0,
        lerpAlpha
      );
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        isNight ? 1.15 : 1.02,
        lerpAlpha
      );

      if (focusRef.current !== lastFocus) {
        lastFocus = focusRef.current;
        syncTargetGoals(lastFocus);
      }

      if (flying) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, 4.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, 4.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, 4.5, dt);
        if (camera.position.distanceTo(goalPos) < 0.25) flying = false;
      }

      const relSpinner = campus.buildings.reliability.spinner;
      if (relSpinner) {
        relSpinner.rotation.y += dt * 1.1;
      }
      campus.animatedSpinners.forEach((sp, i) => {
        if (i === campus.animatedSpinners.length - 1) {
          sp.rotation.x += dt * 4.5;
        } else {
          sp.rotation.y += dt * 5.0;
        }
      });
      if (campus.drsFlapPivot) {
        campus.drsFlapPivot.rotation.x = Math.max(0, Math.sin(elapsed * 1.6)) * 0.42;
      }
      campus.update(dt, elapsed, isNight);

      controls.update();
      cinematic.render(elapsed);

      const scheduleNext = () => {
        if (!disposed) rafId = requestAnimationFrame(tick);
      };
      if (isSw) {
        afterDraw(
          renderer,
          scheduleNext,
          (id) => {
            timeoutId = id;
          },
          () => disposed
        );
      } else {
        scheduleNext();
      }
    };

    if (!isSw) {
      renderer.compile(scene, camera);
    }
    tick();

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cinematic.setSize(w, h);
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onUserOrbitStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      timer.dispose();
      controls.dispose();
      cinematic.dispose();
      disposeObject3D(scene);
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    liveryKey,
    tyresUnlocked,
    avgPartHealth,
    engineLvl,
    batteryLvl,
    drsLvl,
    frontWingLvl,
    rearWingLvl,
    reliabilityLvl,
    tyresLvl,
  ]);

  if (!story) return null;

  const getMod = (id: HQModuleId) => story.hqModules.find((m) => m.id === id)!;

  const renderModuleCard = (id: HQModuleId) => {
    const mod = getMod(id);
    const isTyre = id === 'tyres';
    const unlocked = isTyre ? tyresUnlocked || mod.unlocked : mod.unlocked;
    const atMax = mod.level >= mod.maxLevel;

    return (
      <div
        key={mod.id}
        className="bg-white/90 border border-slate-200 shadow-sm p-3.5 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
              {mod.name}
            </h4>
            <span className="text-xs font-extrabold text-sky-700 whitespace-nowrap tabular-nums">
              {unlocked ? `Nvl ${mod.level}/${mod.maxLevel}` : 'Bloq.'}
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-snug">{mod.description}</p>

          <div className="p-2 bg-sky-50/90 border border-sky-200 text-xs font-semibold text-sky-900 leading-snug">
            {mod.bonusText}
          </div>

          <div className="flex gap-1 pt-0.5">
            {Array.from({ length: mod.maxLevel }).map((_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 ${
                  i < mod.level ? 'bg-sky-600' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        {unlocked ? (
          <button
            type="button"
            disabled={atMax}
            onClick={() => upgradeHQModule(mod.id)}
            className="w-full py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs tracking-wide cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {atMax ? 'Nivel máximo' : `Mejorar (€${mod.upgradeCostM.toFixed(2)}M)`}
          </button>
        ) : (
          <div className="p-2.5 bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 space-y-0.5">
            <p className="font-extrabold">Requisitos:</p>
            <p>
              · 1 temporada: {story.seasonsCompleted}/1 {story.seasonsCompleted >= 1 ? '✓' : ''}
            </p>
            <p>
              · Cuenta Nvl 10: {account.level}/10 {account.level >= 10 ? '✓' : ''}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col md:h-full md:min-h-0 short:h-full short:min-h-0 gap-2.5 sm:gap-3 short:gap-1.5 font-store text-slate-900">
      {/* Cabecera compacta translúcida */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 short:gap-1.5 bg-white/85 backdrop-blur-md border border-white/95 shadow-sm px-4 py-2.5 short:px-2.5 short:py-1">
        <div className="min-w-0 flex items-baseline gap-2">
          <span className="text-[11px] short:hidden font-extrabold text-sky-700 block">
            Cuartel General 3D · {story.teamName}
          </span>
          <h2 className="text-lg sm:text-2xl short:text-sm font-extrabold text-slate-900 truncate leading-tight">
            Campus Técnico
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 short:gap-2">
          <div className="text-xs short:text-[11px] font-semibold text-slate-600 flex flex-wrap items-center gap-3 sm:gap-4 short:gap-2 tabular-nums">
            <span>
              Presupuesto{' '}
              <strong className="text-emerald-700 font-extrabold">€{story.budgetM.toFixed(2)}M</strong>
            </span>
            <span>
              Piezas{' '}
              <strong
                className={`font-extrabold ${
                  avgPartHealth < 45
                    ? 'text-rose-600'
                    : avgPartHealth < 72
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {Math.round(avgPartHealth)}%
              </strong>
            </span>
          </div>
          {onBackToCampus && (
            <button
              type="button"
              onClick={onBackToCampus}
              className="px-3.5 py-2 short:px-2.5 short:py-1 rounded-xl short:rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs short:text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shadow-sm transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-base short:text-sm">west</span>
              Volver al Campus
            </button>
          )}
        </div>
      </div>

      {/* Panel del Edificio conectados en la misma pantalla */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 short:grid-cols-12 gap-3 short:gap-2">
        {/* Visor 3D Satélite */}
        <div className="md:col-span-6 lg:col-span-7 xl:col-span-8 short:col-span-6 relative border border-white/90 bg-sky-100 shadow-[0_12px_32px_rgba(14,116,144,0.14)] overflow-hidden min-h-[200px] md:min-h-0 short:min-h-0">
          <div ref={mountRef} className="w-full h-full min-h-[200px] md:min-h-0 short:min-h-0" />

          {/* Controles mínimos en esquina: solo Satélite y Sol/Luna */}
          <div className="absolute bottom-2.5 right-2.5 short:bottom-1.5 short:right-1.5 z-10 bg-white/88 backdrop-blur-md border border-white p-1 short:p-0.5 flex items-center gap-1 short:gap-0.5 shadow-lg">
            <button
              type="button"
              onClick={() => setCameraFocus('satellite')}
              className={`w-9 h-9 short:w-7 short:h-7 flex items-center justify-center cursor-pointer transition-colors ${
                cameraFocus === 'satellite'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Vista satélite"
              aria-label="Vista satélite"
            >
              <span className="material-symbols-outlined text-[18px] short:text-[15px]">public</span>
            </button>

            <div className="w-px h-5 short:h-4 bg-slate-300" />

            <button
              type="button"
              onClick={() => setSkyMode('day')}
              className={`w-9 h-9 short:w-7 short:h-7 flex items-center justify-center cursor-pointer transition-colors ${
                skyMode === 'day'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-600 hover:text-amber-700 hover:bg-amber-50'
              }`}
              title="Día"
              aria-label="Día"
            >
              <span className="material-symbols-outlined text-[18px] short:text-[15px]">light_mode</span>
            </button>

            <button
              type="button"
              onClick={() => setSkyMode('night')}
              className={`w-9 h-9 short:w-7 short:h-7 flex items-center justify-center cursor-pointer transition-colors ${
                skyMode === 'night'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-indigo-700 hover:bg-indigo-50'
              }`}
              title="Noche"
              aria-label="Noche"
            >
              <span className="material-symbols-outlined text-[18px] short:text-[15px]">dark_mode</span>
            </button>
          </div>
        </div>

        {/* Panel del Edificio conectado al instante en la misma pantalla */}
        <section className="md:col-span-6 lg:col-span-5 xl:col-span-4 short:col-span-6 bg-white/85 backdrop-blur-md border border-white/95 shadow-[0_12px_32px_rgba(14,116,144,0.12)] p-3.5 sm:p-4 short:p-2 flex flex-col gap-3 short:gap-2 min-h-0 overflow-y-auto custom-scrollbar">
          {/* Selector rápido de edificio conectado con la vista 3D */}
          <div className="grid grid-cols-5 gap-1 border-b border-slate-200 pb-2.5 short:pb-1.5 shrink-0">
            {BUILDING_LABELS.map((b) => {
              const active = selectedBuilding === b.id;
              const locked = b.id === 'tyres' && !tyresUnlocked;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBuilding(b.id);
                    setCameraFocus(b.id);
                  }}
                  className={`py-2 short:py-1 px-0.5 min-h-[46px] short:min-h-[34px] flex flex-col items-center justify-center gap-1 short:gap-0.5 border font-bold text-[9.5px] short:text-[8.5px] cursor-pointer transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-base short:text-sm leading-none">
                    {locked ? 'lock' : b.icon}
                  </span>
                  <span className="leading-none truncate max-w-full">{b.label}</span>
                </button>
              );
            })}
          </div>

          <div key={selectedBuilding} className="animate-msg-slide space-y-3 short:space-y-2">
            {selectedBuilding === 'engine' && (
              <div className="space-y-2.5">
                <span className="text-xs font-extrabold text-rose-700 block">
                  Edificio 01 · Motor y propulsión
                </span>
                {renderModuleCard('engine')}
              </div>
            )}

            {selectedBuilding === 'technology' && (
              <div className="space-y-2.5">
                <span className="text-xs font-extrabold text-sky-700 block">
                  Edificio 02 · Tecnología (ERS y DRS)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {renderModuleCard('battery')}
                  {renderModuleCard('drs')}
                </div>
              </div>
            )}

            {selectedBuilding === 'wings' && (
              <div className="space-y-2.5">
                <span className="text-xs font-extrabold text-indigo-700 block">
                  Edificio 03 · Aerodinámica
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {renderModuleCard('front_wing')}
                  {renderModuleCard('rear_wing')}
                </div>
              </div>
            )}

            {selectedBuilding === 'reliability' && (
              <div className="space-y-3">
                <span className="text-xs font-extrabold text-emerald-700 block">
                  Edificio 04 · Fiabilidad y piezas
                </span>

                {renderModuleCard('reliability')}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {story.carParts.map((part) => {
                    const critical = part.health < 35;
                    const worn = part.health < 65;
                    return (
                      <div
                        key={part.id}
                        className={`bg-white/95 border p-3 flex flex-col justify-between gap-2 shadow-sm ${
                          critical
                            ? 'border-rose-400'
                            : worn
                              ? 'border-amber-400'
                              : 'border-slate-200'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <h4 className="font-extrabold text-xs text-slate-900 truncate">
                              {part.name}
                            </h4>
                            <span
                              className={`text-xs font-extrabold tabular-nums shrink-0 ${
                                critical
                                  ? 'text-rose-600'
                                  : worn
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {Math.round(part.health)}%
                            </span>
                          </div>

                          <div className="h-2 bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                critical
                                  ? 'bg-rose-500'
                                  : worn
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${part.health}%` }}
                            />
                          </div>

                          <p className="text-[11px] text-slate-600 leading-tight">
                            {part.performanceImpact}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={part.health >= 98}
                          onClick={() => replaceCarPart(part.id)}
                          className="w-full py-2 min-h-[36px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[10px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {part.health >= 98
                            ? 'Al 100%'
                            : `Sustituir (€${part.replaceCostM.toFixed(2)}M)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedBuilding === 'tyres' && (
              <div className="space-y-3">
                <span className="text-xs font-extrabold text-amber-700 block">
                  Edificio 05 · Fábrica de neumáticos
                </span>
                {renderModuleCard('tyres')}

                <div className="bg-white/95 border border-slate-200 shadow-sm p-3.5 space-y-2.5">
                  <h4 className="font-extrabold text-sm text-slate-900">Marca Comercial Propia</h4>
                  {tyresUnlocked ? (
                    story.tyreBrandName ? (
                      <div className="space-y-1">
                        <p className="font-extrabold text-xl text-sky-700">
                          {story.tyreBrandName}
                        </p>
                        <p className="text-xs font-extrabold text-emerald-700 tabular-nums">
                          +€{(story.tyreBrandPriceM * (1 + tyresLvl * 0.28)).toFixed(2)}M / carrera
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={brandInput}
                          onChange={(e) => setBrandInput(e.target.value)}
                          placeholder="Nombre de tu marca..."
                          className="w-full bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                        <button
                          type="button"
                          onClick={() => createTyreBrand(brandInput)}
                          className="w-full py-2.5 min-h-[40px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
                        >
                          Fundar marca
                        </button>
                      </div>
                    )
                  ) : (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Requiere 1 temporada completa y Nivel 10 de cuenta.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
