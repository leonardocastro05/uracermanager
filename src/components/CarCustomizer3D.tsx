import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useGame } from '../context/GameContext';
import {
  afterDraw,
  detectSoftwareGl,
  disposeObject3D,
  parseAndNormalizeGlb,
  ProceduralF1Handle,
} from '../three/f1Builder';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import { DisciplineId } from '../types';
import {
  deleteCustomCarGlb,
  loadCustomCarGlb,
  saveCustomCarGlb,
  StoredGlbRecord,
  updateCustomCarGlbOptions,
} from '../utils/glbStorage';
import { MainHeader } from './MainHeader';

type CameraPreset = 'isometrico' | 'lateral' | 'frontal' | 'trasera';

const PRESET_VECTORS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  isometrico: { pos: [4.6, 2.2, 4.4], target: [0, 0.45, 0] },
  lateral: { pos: [6.2, 1.15, 0.0], target: [0, 0.45, 0] },
  frontal: { pos: [0.0, 1.35, 5.8], target: [0, 0.45, 0] },
  trasera: { pos: [0.0, 1.55, -5.8], target: [0, 0.45, 0] },
};

export function CarCustomizer3D() {
  const {
    story,
    onlineLivery,
    customizerReturnTarget,
    updateLivery,
    exitCarCustomizer,
    showToast,
  } = useGame();

  const [preset, setPreset] = useState<CameraPreset>('isometrico');
  const [autoRotate, setAutoRotate] = useState(false);
  const [previewDiscipline, setPreviewDiscipline] = useState<DisciplineId>(
    customizerReturnTarget === 'story_pc' && story ? story.discipline : 'monoplazas'
  );
  const [gtTierIndex, setGtTierIndex] = useState<number>(
    customizerReturnTarget === 'story_pc' && story?.discipline === 'gt' ? story.seriesTierIndex : 2
  );
  const [glbRecord, setGlbRecord] = useState<StoredGlbRecord | null>(null);
  const [glbLoading, setGlbLoading] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const activeLivery =
    customizerReturnTarget === 'story_pc' && story ? story.livery : onlineLivery;

  const sceneApiRef = useRef<{
    applyPreset: (p: CameraPreset) => void;
    setAutoSpin: (v: boolean) => void;
    syncCarModel: (
      livery: typeof activeLivery,
      rec: StoredGlbRecord | null,
      discipline: DisciplineId,
      tierIdx: number
    ) => void;
  } | null>(null);

  const liveryRef = useRef(activeLivery);
  liveryRef.current = activeLivery;
  const glbRef = useRef(glbRecord);
  glbRef.current = glbRecord;
  const discRef = useRef(previewDiscipline);
  discRef.current = previewDiscipline;
  const gtTierRef = useRef(gtTierIndex);
  gtTierRef.current = gtTierIndex;

  // Cargar modelo .glb guardado al entrar
  useEffect(() => {
    let active = true;
    loadCustomCarGlb().then((rec) => {
      if (!active || !rec) return;
      setGlbRecord(rec);
      sceneApiRef.current?.syncCarModel(
        liveryRef.current,
        rec,
        discRef.current,
        gtTierRef.current
      );
    });
    return () => {
      active = false;
    };
  }, []);

  // Sincronizar cambios de librea, disciplina o categoría GT sin reconstruir WebGL
  useEffect(() => {
    sceneApiRef.current?.syncCarModel(activeLivery, glbRecord, previewDiscipline, gtTierIndex);
  }, [activeLivery, glbRecord, previewDiscipline, gtTierIndex]);

  useEffect(() => {
    sceneApiRef.current?.setAutoSpin(autoRotate);
  }, [autoRotate]);

  // Montaje único del Showroom 3D Three.js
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
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d17);
    scene.fog = new THREE.FogExp2(0x0b0d17, 0.028);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(...PRESET_VECTORS.isometrico.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.8;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(...PRESET_VECTORS.isometrico.target);

    // Iluminación de estudio 3 puntos equilibrada para no lavar texturas .GLB
    const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x161624, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.65);
    keyLight.position.set(5, 8, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00dce3, 0.65);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Suelo de garaje + plataforma giratoria con aro cian
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshStandardMaterial({ color: 0x10121c, roughness: 0.78, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.35, 0.08, 48),
      new THREE.MeshStandardMaterial({ color: 0x181b29, roughness: 0.38, metalness: 0.65 })
    );
    turntable.position.y = -0.04;
    turntable.receiveShadow = true;
    scene.add(turntable);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.22, 0.025, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0x00f7ff,
        emissive: 0x00dce3,
        emissiveIntensity: 1.4,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    // Flecha cian en plataforma marcando dirección frontal (+Z) en pista
    const frontArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.48, 3),
      new THREE.MeshStandardMaterial({
        color: 0x00f7ff,
        emissive: 0x00dce3,
        emissiveIntensity: 1.2,
      })
    );
    frontArrow.rotation.x = Math.PI / 2;
    frontArrow.scale.set(1, 1, 0.14);
    frontArrow.position.set(0, 0.015, 2.75);
    scene.add(frontArrow);

    // Contenedor del coche (procedural según disciplina o GLB cargado)
    const carSlot = new THREE.Group();
    scene.add(carSlot);

    let currentProcDiscipline: DisciplineId = discRef.current;
    let currentProcTier = gtTierRef.current;
    let proceduralHandle: ProceduralF1Handle | null = buildVehicleByDiscipline(
      currentProcDiscipline,
      liveryRef.current,
      currentProcTier
    );
    carSlot.add(proceduralHandle.group);

    let activeGlbGroup: THREE.Group | null = null;
    let lastGlbKey = '';

    // Transición suave de cámara por preset + render bajo demanda
    let camTransition: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    } = {
      active: false,
      targetPos: new THREE.Vector3(...PRESET_VECTORS.isometrico.pos),
      targetLook: new THREE.Vector3(...PRESET_VECTORS.isometrico.target),
    };

    let renderBusy = false;
    let renderDirty = false;
    let spinEnabled = false;
    const timer = new THREE.Timer();
    timer.connect(document);

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        timer.update();
        const dt = Math.min(timer.getDelta(), 0.08);

        if (camTransition.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            camTransition.targetPos.x,
            6,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            camTransition.targetPos.y,
            6,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            camTransition.targetPos.z,
            6,
            dt
          );
          controls.target.lerp(camTransition.targetLook, 1 - Math.exp(-6 * dt));
          if (camera.position.distanceTo(camTransition.targetPos) < 0.04) {
            camTransition.active = false;
          } else {
            renderDirty = true;
          }
        }

        if (spinEnabled && !isSoftwareGl) {
          carSlot.rotation.y += dt * 0.45;
          renderDirty = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };

        if (isSoftwareGl) {
          afterDraw(
            renderer,
            done,
            (id) => {
              timerId = id;
            },
            () => disposed
          );
        } else {
          done();
        }
      });
    };

    controls.addEventListener('start', () => {
      camTransition.active = false;
    });
    controls.addEventListener('change', requestRender);

    let glbRequestSeq = 0;

    const syncCarModel = async (
      livery: typeof activeLivery,
      rec: StoredGlbRecord | null,
      discipline: DisciplineId,
      tierIdx: number
    ) => {
      if (disposed) return;
      if (!rec || discipline !== 'monoplazas') {
        glbRequestSeq++;
        if (activeGlbGroup) {
          carSlot.remove(activeGlbGroup);
          disposeObject3D(activeGlbGroup);
          activeGlbGroup = null;
          lastGlbKey = '';
        }
        if (
          !proceduralHandle ||
          currentProcDiscipline !== discipline ||
          (discipline === 'gt' && currentProcTier !== tierIdx)
        ) {
          if (proceduralHandle) {
            carSlot.remove(proceduralHandle.group);
            disposeObject3D(proceduralHandle.group);
          }
          currentProcDiscipline = discipline;
          currentProcTier = tierIdx;
          proceduralHandle = buildVehicleByDiscipline(discipline, livery, tierIdx);
          carSlot.add(proceduralHandle.group);
        } else {
          proceduralHandle.updateLivery(livery);
        }
        requestRender();
        return;
      }

      const key = `${rec.savedAt}-${rec.rotationYDeg}-${rec.applyTeamColors}-${
        rec.applyTeamColors
          ? `${livery.primaryColor}-${livery.secondaryColor}-${livery.accentColor}-${livery.finish}`
          : 'orig'
      }`;
      if (key === lastGlbKey) return;
      lastGlbKey = key;
      const reqSeq = ++glbRequestSeq;

      try {
        const parsed = await parseAndNormalizeGlb(rec.buffer, {
          rotationYDeg: rec.rotationYDeg,
          applyTeamColors: rec.applyTeamColors,
          livery,
        });
        if (disposed || reqSeq !== glbRequestSeq) {
          disposeObject3D(parsed);
          return;
        }
        if (proceduralHandle) {
          carSlot.remove(proceduralHandle.group);
          disposeObject3D(proceduralHandle.group);
          proceduralHandle = null;
        }
        if (activeGlbGroup) {
          carSlot.remove(activeGlbGroup);
          disposeObject3D(activeGlbGroup);
        }
        activeGlbGroup = parsed;
        carSlot.add(parsed);
        requestRender();
      } catch {
        // fallback al modelo procedural
      }
    };

    sceneApiRef.current = {
      applyPreset: (p) => {
        const spec = PRESET_VECTORS[p];
        camTransition.targetPos.set(...spec.pos);
        camTransition.targetLook.set(...spec.target);
        camTransition.active = true;
        requestRender();
      },
      setAutoSpin: (v) => {
        spinEnabled = v;
        requestRender();
      },
      syncCarModel,
    };

    if (glbRef.current) {
      syncCarModel(liveryRef.current, glbRef.current, discRef.current, gtTierRef.current);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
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

  const handleGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setGlbLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      // Validar lectura + detectar si el modelo trae texturas propias
      const testGroup = await parseAndNormalizeGlb(buffer);
      const hasTextures = Boolean(testGroup.userData.hasTextures);
      disposeObject3D(testGroup);

      // Si no tiene texturas propias, activar pintura del equipo automáticamente
      const saved = await saveCustomCarGlb(file.name, buffer, 0, !hasTextures);
      setGlbRecord(saved);
      showToast(
        hasTextures
          ? `Modelo "${file.name}" importado con sus texturas. Pulsa cualquier color para repintarlo.`
          : `Modelo "${file.name}" importado y adaptado a la pintura de tu equipo.`
      );
    } catch {
      showToast('No se pudo leer el archivo .glb/.gltf. Asegúrate de que sea un binario GLTF válido.');
    } finally {
      setGlbLoading(false);
    }
  };

  const handleRotateGlb = async () => {
    if (!glbRecord) return;
    try {
      const nextRot = (glbRecord.rotationYDeg + 90) % 360;
      const updated = await updateCustomCarGlbOptions({ rotationYDeg: nextRot });
      if (updated) setGlbRecord(updated);
    } catch {
      showToast('No se pudo actualizar la rotación en el almacén local.');
    }
  };

  const handleSetGlbColorsMode = async (apply: boolean) => {
    if (!glbRecord || glbRecord.applyTeamColors === apply) return;
    try {
      const updated = await updateCustomCarGlbOptions({
        applyTeamColors: apply,
      });
      if (updated) setGlbRecord(updated);
    } catch {
      showToast('No se pudo actualizar el modo de pintura en el almacén local.');
    }
  };

  const handleUpdateLivery = async (patch: Parameters<typeof updateLivery>[0]) => {
    updateLivery(patch);
    if (glbRecord && !glbRecord.applyTeamColors) {
      try {
        const updated = await updateCustomCarGlbOptions({ applyTeamColors: true });
        if (updated) setGlbRecord(updated);
      } catch {
        // continuar con actualización de librea
      }
    }
  };

  const handleRemoveGlb = async () => {
    await deleteCustomCarGlb();
    setGlbRecord(null);
    showToast('Modelo GLB eliminado. Has vuelto al monoplaza oficial.');
  };

  const palette = [
    '#00dce3',
    '#e00600',
    '#ffdd50',
    '#12121d',
    '#ffffff',
    '#3b82f6',
    '#10b981',
    '#f97316',
  ];

  const returnLabel =
    customizerReturnTarget === 'online_mode'
      ? 'VOLVER AL MODO ONLINE'
      : customizerReturnTarget === 'story_pc'
        ? 'VOLVER AL MODO HISTORIA'
        : 'VOLVER AL MENÚ PRINCIPAL';

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader onBack={exitCarCustomizer} />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-8 py-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="font-label-caps text-primary-fixed-dim">
              SHOWROOM WEBGL THREE.JS · CONTEXTO:{' '}
              {customizerReturnTarget === 'online_mode'
                ? 'MODO ONLINE'
                : customizerReturnTarget === 'story_pc'
                  ? 'MODO HISTORIA'
                  : 'GENERAL'}
            </span>
            <h1 className="font-display-lg text-3xl sm:text-4xl text-primary mt-1 uppercase">
              Diseñador de Monoplaza 3D
            </h1>
          </div>

          <button
            type="button"
            onClick={exitCarCustomizer}
            className="px-6 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
          >
            {returnLabel}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Visor Real Three.js 3D (sin backdrop-blur encima) */}
          <div className="lg:col-span-8 relative border border-primary-fixed-dim/35 bg-[#0b0d17] min-h-[450px] sm:min-h-[520px] overflow-hidden">
            <div ref={mountRef} className="w-full h-[450px] sm:h-[520px]" />

            {webglError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0d17] p-6 text-center gap-2">
                <span className="font-label-caps text-xs text-secondary">
                  VISOR WEBGL 3D NO DISPONIBLE
                </span>
                <p className="text-sm text-on-surface-variant max-w-md">
                  Tu navegador no tiene aceleración WebGL disponible ahora mismo. Aun así puedes
                  editar los colores, dorsal o subir tu archivo .GLB desde el panel lateral.
                </p>
              </div>
            )}

            <div className="pointer-events-none absolute top-3 left-3 bg-[#12121d]/95 border border-outline-variant/40 px-3 py-1.5">
              <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                {glbRecord ? `GLB ACTIVO: ${glbRecord.fileName}` : 'MONOPLAZA PROCEDURAL PBR'}
              </span>
              <span className="font-data-mono text-[10px] text-on-surface-variant">
                Arrastra para rotar 360° · Rueda para zoom
              </span>
            </div>

            {/* Dock inferior compacto dentro del visor */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#12121d]/95 border border-outline-variant/50 px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 max-w-[94%]">
              {(['isometrico', 'lateral', 'frontal', 'trasera'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setPreset(v);
                    sceneApiRef.current?.applyPreset(v);
                  }}
                  className={`px-3 py-1.5 font-label-caps text-[9px] border cursor-pointer ${
                    preset === v
                      ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                      : 'border-transparent text-on-surface-variant hover:text-primary'
                  }`}
                >
                  {v.toUpperCase()}
                </button>
              ))}
              <span className="w-px h-4 bg-outline-variant/40 mx-1" />
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`px-3 py-1.5 font-label-caps text-[9px] border cursor-pointer ${
                  autoRotate
                    ? 'border-secondary bg-secondary-container/25 text-secondary'
                    : 'border-transparent text-on-surface-variant hover:text-primary'
                }`}
              >
                {autoRotate ? 'GIRO: ON' : 'GIRO: OFF'}
              </button>
            </div>
          </div>

          {/* Panel de Librea + Categoría de Vehículo + Importación .GLB */}
          <div className="lg:col-span-4 glass-panel p-5 border border-outline-variant/40 space-y-5">
            {/* Selector de Carrocería 3D */}
            <div>
              <span className="font-label-caps text-[10px] text-primary-fixed-dim block mb-2">
                CARROCERÍA 3D POR DISCIPLINA
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'monoplazas', label: 'MONOPLAZA' },
                    { id: 'gt', label: 'GT / TURISMO' },
                    { id: 'resistencia', label: 'PROTOTIPO 24H' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setPreviewDiscipline(d.id)}
                    className={`py-2 px-1 font-label-caps text-[9px] border cursor-pointer ${
                      previewDiscipline === d.id
                        ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                        : 'border-outline-variant/35 text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              {previewDiscipline === 'gt' && (
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {(
                    [
                      { idx: 0, label: 'TURISMO' },
                      { idx: 1, label: 'GT4' },
                      { idx: 2, label: 'GT3' },
                      { idx: 3, label: 'GT2' },
                    ] as const
                  ).map((gt) => (
                    <button
                      key={gt.idx}
                      type="button"
                      onClick={() => setGtTierIndex(gt.idx)}
                      className={`py-1.5 px-1 font-label-caps text-[9px] border cursor-pointer ${
                        gtTierIndex === gt.idx
                          ? 'border-secondary bg-secondary/20 text-secondary'
                          : 'border-outline-variant/35 text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {gt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Bloque Importar GLB personal */}
            <div className="p-4 bg-surface-container-lowest border border-primary-fixed-dim/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  TU MODELO 3D PERSONAL (.GLB)
                </span>
                {glbRecord && (
                  <span className="font-data-mono text-[10px] text-emerald-400">
                    {(glbRecord.sizeBytes / 1024).toFixed(0)} KB
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleGlbUpload}
                className="hidden"
              />

              <button
                type="button"
                disabled={glbLoading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 bg-primary-fixed-dim/15 border border-primary-fixed-dim text-primary-fixed-dim font-headline-md text-xs tracking-wider hover:bg-primary-fixed-dim/25 cursor-pointer disabled:opacity-50"
              >
                {glbLoading
                  ? 'CARGANDO MODELO 3D...'
                  : glbRecord
                    ? 'CAMBIAR ARCHIVO .GLB'
                    : 'SUBIR MI MONOPLAZA (.GLB)'}
              </button>

              {glbRecord ? (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSetGlbColorsMode(false)}
                      className={`py-1.5 border font-label-caps text-[9px] cursor-pointer ${
                        !glbRecord.applyTeamColors
                          ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 text-primary-fixed-dim'
                          : 'border-outline-variant/40 text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      TEXTURAS .GLB
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetGlbColorsMode(true)}
                      className={`py-1.5 border font-label-caps text-[9px] cursor-pointer ${
                        glbRecord.applyTeamColors
                          ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 text-primary-fixed-dim'
                          : 'border-outline-variant/40 text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      PINTURA EQUIPO
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleRotateGlb}
                      className="py-1.5 border border-outline-variant/40 font-label-caps text-[9px] text-primary hover:border-primary-fixed-dim cursor-pointer"
                    >
                      ROTAR MORRO ({glbRecord.rotationYDeg}°)
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveGlb}
                      className="py-1.5 border border-secondary/50 font-label-caps text-[9px] text-secondary hover:bg-secondary/15 cursor-pointer"
                    >
                      QUITAR .GLB
                    </button>
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-snug">
                    Alinea el morro hacia la flecha cian (+Z). Al elegir cualquier color inferior se
                    activa automáticamente <strong>Pintura Equipo</strong>.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Carga tu propio monoplaza en formato <strong>.glb</strong> desde tu dispositivo. Se
                  guardará localmente para usarlo también en las carreras 3D.
                </p>
              )}
            </div>

            <div>
              <span className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                COLOR PRINCIPAL DE CHASIS
              </span>
              <div className="flex flex-wrap gap-2">
                {palette.map((c) => (
                  <button
                    key={`p-${c}`}
                    type="button"
                    onClick={() => handleUpdateLivery({ primaryColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-8 h-8 border-2 cursor-pointer ${
                      activeLivery.primaryColor === c ? 'border-white scale-110' : 'border-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                COLOR DE PONTONES
              </span>
              <div className="flex flex-wrap gap-2">
                {palette.map((c) => (
                  <button
                    key={`s-${c}`}
                    type="button"
                    onClick={() => handleUpdateLivery({ secondaryColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-8 h-8 border-2 cursor-pointer ${
                      activeLivery.secondaryColor === c
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                COLOR ALERONES Y HALO
              </span>
              <div className="flex flex-wrap gap-2">
                {palette.map((c) => (
                  <button
                    key={`a-${c}`}
                    type="button"
                    onClick={() => handleUpdateLivery({ accentColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-8 h-8 border-2 cursor-pointer ${
                      activeLivery.accentColor === c ? 'border-white scale-110' : 'border-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                ACABADO DE PINTURA
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['carbono', 'mate', 'brillo'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleUpdateLivery({ finish: f })}
                    className={`py-2 font-label-caps text-[10px] border cursor-pointer ${
                      activeLivery.finish === f
                        ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                        : 'border-outline-variant/30 text-on-surface-variant'
                    }`}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                NÚMERO DE DORSAL
              </label>
              <input
                type="text"
                maxLength={2}
                value={activeLivery.number}
                onChange={(e) => updateLivery({ number: e.target.value.replace(/\D/g, '') || '1' })}
                className="w-full bg-surface-container-lowest border border-outline-variant/40 px-3 py-2 font-data-mono text-lg text-primary"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                showToast('Diseño 3D guardado correctamente.');
                exitCarCustomizer();
              }}
              className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
            >
              GUARDAR LIBREA Y {returnLabel}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
