import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { isTyreBuildingUnlocked, useGame } from '../context/GameContext';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildHQ3DCampus, HQCampusBuild } from '../three/hq3DBuilder';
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

export function HQ3DView() {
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
      renderer.render(scene, camera);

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
        className="bg-[#0b101c] border border-outline-variant/40 p-3.5 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-headline-md text-sm sm:text-base text-white leading-tight">
              {mod.name}
            </h4>
            <span className="font-data-mono text-[11px] text-primary-fixed-dim whitespace-nowrap tabular-nums">
              {unlocked ? `NVL ${mod.level}/${mod.maxLevel}` : 'BLOQ.'}
            </span>
          </div>

          <p className="text-xs text-on-surface-variant leading-snug">{mod.description}</p>

          <div className="p-2 bg-white/[0.03] border border-outline-variant/25 text-[11px] text-primary leading-snug">
            {mod.bonusText}
          </div>

          <div className="flex gap-1 pt-0.5">
            {Array.from({ length: mod.maxLevel }).map((_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 ${
                  i < mod.level ? 'bg-primary-fixed-dim' : 'bg-white/10'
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
            className="w-full py-2.5 min-h-[42px] bg-secondary-container text-on-secondary-container font-headline-md text-[11px] tracking-wider hover:brightness-110 cursor-pointer disabled:opacity-45"
          >
            {atMax ? 'NIVEL MÁXIMO' : `MEJORAR (€${mod.upgradeCostM.toFixed(2)}M)`}
          </button>
        ) : (
          <div className="p-2.5 bg-red-950/35 border border-red-500/40 text-[11px] font-data-mono text-red-300 space-y-0.5">
            <p>REQUISITOS:</p>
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
    <div className="flex flex-col lg:h-full lg:min-h-0 gap-2.5 sm:gap-3">
      {/* Cabecera compacta unificada */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/25 pb-2">
        <div className="min-w-0">
          <span className="font-label-caps text-[9px] sm:text-[10px] text-primary-fixed-dim block">
            CUARTEL GENERAL 3D · {story.teamName.toUpperCase()}
          </span>
          <h2 className="font-display-lg text-lg sm:text-2xl text-primary truncate uppercase">
            Campus Técnico
          </h2>
        </div>
        <div className="font-data-mono text-[11px] sm:text-xs text-on-surface-variant flex flex-wrap items-center gap-3 sm:gap-4 tabular-nums">
          <span>
            PRESUPUESTO:{' '}
            <strong className="text-emerald-400">€{story.budgetM.toFixed(2)}M</strong>
          </span>
          <span>
            PIEZAS:{' '}
            <strong
              className={
                avgPartHealth < 45
                  ? 'text-secondary'
                  : avgPartHealth < 72
                    ? 'text-amber-300'
                    : 'text-emerald-400'
              }
            >
              {Math.round(avgPartHealth)}%
            </strong>
          </span>
        </div>
      </div>

      {/* Campus 3D + Panel del Edificio conectados en la misma pantalla */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Visor 3D Satélite */}
        <div className="lg:col-span-7 xl:col-span-8 relative border border-outline-variant/45 bg-[#0b101b] overflow-hidden min-h-[250px] sm:min-h-[320px] lg:min-h-0">
          <div ref={mountRef} className="w-full h-full min-h-[250px] sm:min-h-[320px] lg:min-h-0" />

          {/* Controles mínimos en esquina: solo Satélite y Sol/Luna (sin texto ni scroll) */}
          <div className="absolute bottom-2.5 right-2.5 z-10 bg-[#0e1422]/92 border border-outline-variant/50 p-1 flex items-center gap-1 shadow-xl">
            <button
              type="button"
              onClick={() => setCameraFocus('satellite')}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer transition-colors ${
                cameraFocus === 'satellite'
                  ? 'bg-primary-fixed-dim text-on-primary'
                  : 'text-on-surface-variant hover:text-white'
              }`}
              title="Vista satélite"
              aria-label="Vista satélite"
            >
              <span className="material-symbols-outlined text-[18px]">public</span>
            </button>

            <div className="w-px h-5 bg-white/15" />

            <button
              type="button"
              onClick={() => setSkyMode('day')}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer transition-colors ${
                skyMode === 'day'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-on-surface-variant hover:text-amber-300'
              }`}
              title="Día"
              aria-label="Día"
            >
              <span className="material-symbols-outlined text-[18px]">light_mode</span>
            </button>

            <button
              type="button"
              onClick={() => setSkyMode('night')}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer transition-colors ${
                skyMode === 'night'
                  ? 'bg-indigo-500 text-white'
                  : 'text-on-surface-variant hover:text-indigo-300'
              }`}
              title="Noche"
              aria-label="Noche"
            >
              <span className="material-symbols-outlined text-[18px]">dark_mode</span>
            </button>
          </div>
        </div>

        {/* Panel del Edificio conectado al instante en la misma pantalla */}
        <section className="lg:col-span-5 xl:col-span-4 glass-panel border border-outline-variant/45 p-3.5 sm:p-4 flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto custom-scrollbar">
          {/* Selector rápido de edificio conectado con la vista 3D */}
          <div className="grid grid-cols-5 gap-1 border-b border-outline-variant/25 pb-2.5 shrink-0">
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
                  className={`py-2 px-0.5 min-h-[46px] flex flex-col items-center justify-center gap-1 border uppercase font-semibold tracking-[0.02em] text-[8.5px] sm:text-[9px] cursor-pointer transition-colors ${
                    active
                      ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                      : 'border-outline-variant/30 bg-[#090e1a] text-on-surface-variant hover:text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-base leading-none">
                    {locked ? 'lock' : b.icon}
                  </span>
                  <span className="leading-none whitespace-nowrap">{b.label}</span>
                </button>
              );
            })}
          </div>

          <div key={selectedBuilding} className="animate-msg-slide space-y-3">
            {selectedBuilding === 'engine' && (
              <div className="space-y-2.5">
                <span className="font-label-caps text-[10px] text-secondary block">
                  EDIFICIO 01 · MOTOR Y PROPULSIÓN
                </span>
                {renderModuleCard('engine')}
              </div>
            )}

            {selectedBuilding === 'technology' && (
              <div className="space-y-2.5">
                <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                  EDIFICIO 02 · TECNOLOGÍA (ERS Y DRS)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {renderModuleCard('battery')}
                  {renderModuleCard('drs')}
                </div>
              </div>
            )}

            {selectedBuilding === 'wings' && (
              <div className="space-y-2.5">
                <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                  EDIFICIO 03 · AERODINÁMICA
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {renderModuleCard('front_wing')}
                  {renderModuleCard('rear_wing')}
                </div>
              </div>
            )}

            {selectedBuilding === 'reliability' && (
              <div className="space-y-3">
                <span className="font-label-caps text-[10px] text-emerald-400 block">
                  EDIFICIO 04 · FIABILIDAD Y PIEZAS
                </span>

                {renderModuleCard('reliability')}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {story.carParts.map((part) => {
                    const critical = part.health < 35;
                    const worn = part.health < 65;
                    return (
                      <div
                        key={part.id}
                        className={`bg-[#0b101c] border p-3 flex flex-col justify-between gap-2 ${
                          critical
                            ? 'border-red-500/70'
                            : worn
                              ? 'border-amber-400/50'
                              : 'border-outline-variant/35'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <h4 className="font-headline-md text-xs text-white truncate">
                              {part.name}
                            </h4>
                            <span
                              className={`font-data-mono text-xs font-bold tabular-nums shrink-0 ${
                                critical
                                  ? 'text-red-400'
                                  : worn
                                    ? 'text-amber-300'
                                    : 'text-emerald-400'
                              }`}
                            >
                              {Math.round(part.health)}%
                            </span>
                          </div>

                          <div className="h-1.5 bg-white/10">
                            <div
                              className={`h-full transition-all ${
                                critical
                                  ? 'bg-red-500'
                                  : worn
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                              }`}
                              style={{ width: `${part.health}%` }}
                            />
                          </div>

                          <p className="text-[11px] text-on-surface-variant leading-tight">
                            {part.performanceImpact}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={part.health >= 98}
                          onClick={() => replaceCarPart(part.id)}
                          className="w-full py-2 min-h-[36px] bg-primary-fixed-dim text-on-primary font-label-caps text-[9px] hover:brightness-110 cursor-pointer disabled:opacity-40"
                        >
                          {part.health >= 98
                            ? 'AL 100%'
                            : `SUSTITUIR (€${part.replaceCostM.toFixed(2)}M)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedBuilding === 'tyres' && (
              <div className="space-y-3">
                <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                  EDIFICIO 05 · FÁBRICA DE NEUMÁTICOS
                </span>
                {renderModuleCard('tyres')}

                <div className="bg-[#0b101c] border border-outline-variant/40 p-3.5 space-y-2.5">
                  <h4 className="font-headline-md text-sm text-white">Marca Comercial Propia</h4>
                  {tyresUnlocked ? (
                    story.tyreBrandName ? (
                      <div className="space-y-1">
                        <p className="font-headline-md text-xl text-primary-fixed-dim">
                          {story.tyreBrandName}
                        </p>
                        <p className="font-data-mono text-xs text-emerald-400">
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
                          className="w-full bg-surface-container-lowest border border-outline-variant/50 px-3 py-2 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => createTyreBrand(brandInput)}
                          className="w-full py-2.5 min-h-[40px] bg-primary-fixed-dim text-on-primary font-label-caps text-[10px] cursor-pointer"
                        >
                          FUNDAR MARCA
                        </button>
                      </div>
                    )
                  ) : (
                    <p className="text-xs text-on-surface-variant leading-relaxed">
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
