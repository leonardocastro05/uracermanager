import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { afterDraw, detectSoftwareGl, disposeObject3D, ProceduralF1Handle } from '../three/f1Builder';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import { CarLivery, DisciplineId } from '../types';

interface VehicleOption {
  id: DisciplineId;
  label: string;
  badge: string;
  tagline: string;
  topSpeed: string;
  aero: string;
  endurance: string;
  accentHex: string;
  x: number;
  z: number;
  yaw: number;
  camOffset: [number, number, number];
  lookOffset: [number, number, number];
  livery: CarLivery;
  seriesTierIndex: number;
}

const VEHICLE_OPTIONS: VehicleOption[] = [
  {
    id: 'gt',
    label: 'GT & Turismos',
    badge: 'GT3 / GT2',
    tagline: 'Chasis carrozado de alta resistencia y adelantamientos rueda a rueda.',
    topSpeed: '295 km/h',
    aero: 'Media',
    endurance: 'Alta',
    accentHex: '#ef4444',
    x: -5.4,
    z: -0.35,
    yaw: 0.36,
    camOffset: [-5.1, 2.55, 6.2],
    lookOffset: [-5.35, 0.72, -0.35],
    livery: {
      primaryColor: '#dc2626',
      secondaryColor: '#0f172a',
      accentColor: '#fde047',
      number: '16',
      finish: 'brillo',
    },
    seriesTierIndex: 2,
  },
  {
    id: 'monoplazas',
    label: 'Monoplazas',
    badge: 'Fórmula',
    tagline: 'Máxima carga aerodinámica, frenadas extremas y agilidad pura en curva.',
    topSpeed: '348 km/h',
    aero: 'Extrema',
    endurance: 'Media',
    accentHex: '#0284c7',
    x: 0,
    z: 1.05,
    yaw: 0.04,
    camOffset: [0.35, 2.45, 7.1],
    lookOffset: [0, 0.65, 1.05],
    livery: {
      primaryColor: '#0284c7',
      secondaryColor: '#0f172a',
      accentColor: '#38bdf8',
      number: '27',
      finish: 'brillo',
    },
    seriesTierIndex: 0,
  },
  {
    id: 'resistencia',
    label: 'Hypercar',
    badge: 'Prototipos',
    tagline: 'Equilibrio híbrido entre velocidad punta, carga sostenida y estrategia larga.',
    topSpeed: '332 km/h',
    aero: 'Alta',
    endurance: 'Máxima',
    accentHex: '#f59e0b',
    x: 5.4,
    z: -0.35,
    yaw: -0.36,
    camOffset: [5.1, 2.55, 6.2],
    lookOffset: [5.35, 0.72, -0.35],
    livery: {
      primaryColor: '#f59e0b',
      secondaryColor: '#0f172a',
      accentColor: '#38bdf8',
      number: '99',
      finish: 'brillo',
    },
    seriesTierIndex: 0,
  },
];

// Reusable math objects (zero GC per frame)
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.7, 0.4);
const _pointer = new THREE.Vector2();

function createGarageFloorTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);

  // Concrete epoxy subtle grain
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgba(${v},${v + 8},${v + 18},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(148,163,184,0.16)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAniso;
  return tex;
}

function createWallBannerTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = 'rgba(56,189,248,0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GARAJE DE LIGA ONLINE · SELECCIONA CATEGORÍA', 512, 88);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('GT3   ·   MONOPLAZAS   ·   HYPERCAR', 512, 162);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('HAZ CLIC EN UN COCHE PARA ELEGIR LA CLASE DEL CAMPEONATO', 512, 208);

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
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.34)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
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

export function LeagueVehicleGarageSelector3D({
  value,
  onChange,
  playerLivery,
}: {
  value: DisciplineId;
  onChange: (next: DisciplineId) => void;
  playerLivery?: CarLivery;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<DisciplineId>(value);
  selectedRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [hovered, setHovered] = useState<DisciplineId | null>(null);
  const [overviewMode, setOverviewMode] = useState(false);
  const overviewRef = useRef(false);
  overviewRef.current = overviewMode;
  const [webglFallback, setWebglFallback] = useState(false);

  const selectedSpec = VEHICLE_OPTIONS.find((v) => v.id === value) ?? VEHICLE_OPTIONS[1];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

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
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 120);
    camera.position.set(0.5, 3.6, 13.8);

    // 3-point studio lighting + focus spotlight
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.88);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 2.35);
    key.position.set(7, 13, 11);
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

    const rimWarm = new THREE.DirectionalLight(0xfbbf24, 0.82);
    rimWarm.position.set(10, 5, -7);
    scene.add(rimWarm);

    const focusSpot = new THREE.SpotLight(0xffffff, 18, 28, Math.PI / 6.5, 0.65, 1.2);
    focusSpot.position.set(0, 7.6, 3.2);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.4, 0.8);
    scene.add(spotTarget);
    focusSpot.target = spotTarget;
    scene.add(focusSpot);

    const root = new THREE.Group();
    scene.add(root);

    // Floor + studio walls + LED strips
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

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.28 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(30, 7.2, 0.45), wallMat);
    backWall.position.set(0, 3.6, -6.8);
    backWall.receiveShadow = true;
    root.add(backWall);

    [-12, -6, 0, 6, 12].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.25, 0.56), ribMat);
      col.position.set(px, 3.62, -6.6);
      col.castShadow = !isSoftwareGl;
      root.add(col);
    });

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(13.2, 3.3),
      new THREE.MeshStandardMaterial({
        map: createWallBannerTex(maxAniso),
        emissive: 0x0f172a,
        emissiveIntensity: 0.45,
        roughness: 0.22,
      })
    );
    banner.position.set(0, 4.05, -6.54);
    root.add(banner);

    [-3.2, 0.6, 4.2].forEach((lz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 0.18, 0.3), ribMat);
      beam.position.set(0, 6.4, lz);
      root.add(beam);
      const led = new THREE.Mesh(new THREE.BoxGeometry(21, 0.06, 0.2), ledMat);
      led.position.set(0, 6.3, lz);
      root.add(led);
    });

    // Build all 3 real vehicles + turntable rings + invisible hit cylinders for easy clicking
    const rayTargets: THREE.Object3D[] = [];
    const carEntries: {
      opt: VehicleOption;
      group: THREE.Group;
      handle: ProceduralF1Handle;
      ringMat: THREE.MeshBasicMaterial;
      discMat: THREE.MeshStandardMaterial;
      baseYaw: number;
    }[] = [];

    for (const opt of VEHICLE_OPTIONS) {
      const padGroup = new THREE.Group();
      padGroup.position.set(opt.x, 0, opt.z);
      root.add(padGroup);

      const discMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.28,
        metalness: 0.55,
      });
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.09, 48), discMat);
      pad.position.y = 0.045;
      pad.receiveShadow = true;
      padGroup.add(pad);

      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(opt.accentHex),
        transparent: true,
        opacity: 0.35,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.42, 2.58, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.095;
      padGroup.add(ring);

      const contactShadow = createSoftContactShadow(3.6, 5.6);
      contactShadow.position.y = 0.096;
      padGroup.add(contactShadow);

      const liveryToUse =
        opt.id === 'monoplazas' && playerLivery
          ? { ...playerLivery, finish: 'brillo' as const, number: playerLivery.number || '27' }
          : opt.livery;
      const handle = buildVehicleByDiscipline(opt.id, liveryToUse, opt.seriesTierIndex);
      handle.group.position.y = 0.095;
      handle.group.rotation.y = opt.yaw;
      handle.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = !isSoftwareGl;
          obj.receiveShadow = true;
        }
      });
      padGroup.add(handle.group);

      // Generous invisible hitbox for effortless mouse/touch selection
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(2.55, 2.55, 2.2, 16),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.1;
      hitMesh.userData.discipline = opt.id;
      padGroup.add(hitMesh);
      rayTargets.push(hitMesh);

      carEntries.push({
        opt,
        group: padGroup,
        handle,
        ringMat,
        discMat,
        baseYaw: opt.yaw,
      });
    }

    const raycaster = new THREE.Raycaster();
    const pickAt = (clientX: number, clientY: number): DisciplineId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(rayTargets, false);
      if (hits.length > 0) {
        return (hits[0].object.userData.discipline as DisciplineId) ?? null;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = pickAt(e.clientX, e.clientY);
      setHovered(hit);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'default';
    };

    const onPointerDown = (e: PointerEvent) => {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) {
        setOverviewMode(false);
        onChangeRef.current(hit);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastTime = performance.now();
    let elapsed = 0;

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const curSelected = selectedRef.current;
      const activeOpt =
        VEHICLE_OPTIONS.find((v) => v.id === curSelected) ?? VEHICLE_OPTIONS[1];

      // Camera smoothly frames selected car or wide overview of all 3
      const wide = overviewRef.current;
      const swayX = Math.sin(elapsed * 0.42) * 0.45;
      if (wide) {
        _camGoal.set(swayX, 3.65, 13.4);
        _lookGoal.set(0, 0.85, 0.1);
      } else {
        _camGoal.set(
          activeOpt.camOffset[0] + swayX * 0.65,
          activeOpt.camOffset[1],
          activeOpt.camOffset[2]
        );
        _lookGoal.set(
          activeOpt.lookOffset[0],
          activeOpt.lookOffset[1],
          activeOpt.lookOffset[2]
        );
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 3.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 3.8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 3.8, dt);
      _lookCur.x = THREE.MathUtils.damp(_lookCur.x, _lookGoal.x, 4.2, dt);
      _lookCur.y = THREE.MathUtils.damp(_lookCur.y, _lookGoal.y, 4.2, dt);
      _lookCur.z = THREE.MathUtils.damp(_lookCur.z, _lookGoal.z, 4.2, dt);
      camera.lookAt(_lookCur);

      // Focus spotlight follows active car
      spotTarget.position.x = THREE.MathUtils.damp(spotTarget.position.x, activeOpt.x, 5, dt);
      spotTarget.position.z = THREE.MathUtils.damp(spotTarget.position.z, activeOpt.z, 5, dt);
      focusSpot.position.x = THREE.MathUtils.damp(focusSpot.position.x, activeOpt.x, 5, dt);

      // Subtle rotation on selected car, idle pose on others
      for (const entry of carEntries) {
        const isActive = entry.opt.id === curSelected;
        const targetYaw = isActive
          ? entry.baseYaw + Math.sin(elapsed * 0.58) * 0.24
          : entry.baseYaw;
        entry.handle.group.rotation.y = THREE.MathUtils.damp(
          entry.handle.group.rotation.y,
          targetYaw,
          3.2,
          dt
        );
        const targetOpacity = isActive ? 0.92 : 0.22;
        entry.ringMat.opacity = THREE.MathUtils.damp(
          entry.ringMat.opacity,
          targetOpacity,
          6,
          dt
        );
        entry.discMat.emissive.set(entry.opt.accentHex);
        entry.discMat.emissiveIntensity = THREE.MathUtils.damp(
          entry.discMat.emissiveIntensity,
          isActive ? 0.24 : 0.03,
          5,
          dt
        );
      }

      renderer.render(scene, camera);
      afterDraw(
        renderer,
        () => {
          frameId = requestAnimationFrame(animate);
        },
        (id) => {
          timerId = id;
        },
        () => disposed
      );
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      envTarget.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [playerLivery?.primaryColor, playerLivery?.secondaryColor, playerLivery?.accentColor]);

  return (
    <div className="flex flex-col h-full min-h-[440px] bg-slate-950 overflow-hidden border border-slate-800">
      {/* 3D Garage Viewport */}
      <div className="relative flex-1 min-h-[300px]">
        <div ref={mountRef} className="w-full h-full" />

        {webglFallback && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950 text-slate-200 p-6 text-center text-sm">
            Tu dispositivo no admite vista 3D WebGL en este momento. Elige una categoría abajo.
          </div>
        )}

        {/* Crisp non-blurred floating HUD strip */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2">
          <div className="bg-slate-950/88 border border-slate-700 px-3.5 py-2 text-white">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 block">
              Garaje 3D · Haz clic en un coche
            </span>
            <span className="text-base font-extrabold">
              {selectedSpec.label}{' '}
              <span className="text-xs font-bold text-slate-300">({selectedSpec.badge})</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOverviewMode((v) => !v)}
            className="pointer-events-auto px-3 py-2 bg-slate-950/88 hover:bg-slate-800 border border-slate-600 text-white text-xs font-bold cursor-pointer"
          >
            {overviewMode ? 'Enfocar seleccionado' : 'Ver los 3 coches'}
          </button>
        </div>

        {hovered && hovered !== value && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-sky-400 px-3 py-1 text-xs font-bold text-sky-300">
            Clic para elegir {VEHICLE_OPTIONS.find((v) => v.id === hovered)?.label}
          </div>
        )}
      </div>

      {/* Bottom Interactive Dock (no backdrop-blur over WebGL) */}
      <div className="bg-slate-900 border-t border-slate-800 p-3 grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {VEHICLE_OPTIONS.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setOverviewMode(false);
                onChange(opt.id);
              }}
              className={`text-left p-3 border transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-800 border-sky-400 ring-1 ring-sky-400/60 text-white'
                  : 'bg-slate-950 hover:bg-slate-800/80 border-slate-700 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 shrink-0"
                    style={{ backgroundColor: opt.accentHex }}
                  />
                  <span className="font-extrabold text-sm">{opt.label}</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 border ${
                    active
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  {active ? 'ELEGIDO' : opt.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug mb-2">{opt.tagline}</p>
              <div className="grid grid-cols-3 gap-1.5 text-[10px] border-t border-slate-800 pt-1.5">
                <div>
                  <span className="text-slate-400 block">Punta</span>
                  <strong className="text-white tabular-nums">{opt.topSpeed}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Aero</span>
                  <strong className="text-white">{opt.aero}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Aguante</span>
                  <strong className="text-white">{opt.endurance}</strong>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
