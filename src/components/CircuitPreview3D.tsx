import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCircuit3DWorld, BuiltCircuit3D } from '../three/circuit3DBuilder';
import { afterDraw, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import {
  createRaymarchedSkyDome,
  generateBiomeHDRIEnv,
  RaymarchedSkyHandle,
} from '../three/volumetricSkyAndEffects';
import { CircuitSpec } from '../types';

const _sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
const _box = new THREE.Box3();
const _center = new THREE.Vector3();
const _size = new THREE.Vector3();

interface StageRefs {
  built: BuiltCircuit3D;
  sky: RaymarchedSkyHandle;
  envTarget: THREE.WebGLRenderTarget;
  lights: THREE.Object3D[];
}

export function CircuitPreview3D({
  circuit,
  className = 'w-full h-full min-h-[260px]',
  autoOrbit = true,
}: {
  circuit: CircuitSpec;
  className?: string;
  autoOrbit?: boolean;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const autoOrbitRef = useRef(autoOrbit);
  autoOrbitRef.current = autoOrbit;

  const [webglFallback, setWebglFallback] = useState(false);
  const [isNightTrack, setIsNightTrack] = useState(false);
  const [isOrbiting, setIsOrbiting] = useState(autoOrbit);
  const [isLoadingCircuit, setIsLoadingCircuit] = useState(true);

  const stageRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    maxAniso: number;
    isSoftwareGl: boolean;
    active: StageRefs | null;
    resetView: (built: BuiltCircuit3D) => void;
  } | null>(null);

  useEffect(() => {
    setIsOrbiting(autoOrbit);
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  // Initialize persistent WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 200);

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
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 2400);
    camera.position.set(160, 120, 160);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.14;
    controls.minDistance = 42;
    controls.maxDistance = 520;
    controls.autoRotateSpeed = 0.9;
    controls.autoRotate = autoOrbitRef.current;

    const resetView = (built: BuiltCircuit3D) => {
      _box.setFromPoints(built.curve.getPoints(120));
      _box.getCenter(_center);
      _box.getSize(_size);
      const radius = Math.max(_size.x, _size.z, 90) * 0.62;
      controls.target.set(_center.x, _center.y + 1.5, _center.z);
      camera.position.set(_center.x + radius * 1.15, _center.y + radius * 0.88, _center.z + radius * 1.18);
      controls.update();
    };

    stageRef.current = {
      renderer,
      scene,
      camera,
      controls,
      maxAniso,
      isSoftwareGl,
      active: null,
      resetView,
    };

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let lastTime = performance.now();
    let elapsed = 0;

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      controls.autoRotate = autoOrbitRef.current;
      controls.update();

      const act = stageRef.current?.active;
      if (act) {
        act.sky.update({
          time: elapsed,
          nightFactor: act.built.isNight ? 1 : 0,
          weather: 'soleado',
          sunDir: _sunDir,
        });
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
      resizeObserver.disconnect();
      controls.dispose();
      const act = stageRef.current?.active;
      if (act) {
        act.sky.dispose();
        act.envTarget.dispose();
        disposeObject3D(act.built.worldGroup);
        for (const l of act.lights) scene.remove(l);
      }
      stageRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Swap circuit world cleanly whenever `circuit.id` changes
  useEffect(() => {
    const st = stageRef.current;
    if (!st) return;

    setIsLoadingCircuit(true);

    // Dispose old stage resources
    if (st.active) {
      st.scene.remove(st.active.built.worldGroup);
      st.scene.remove(st.active.sky.mesh);
      for (const l of st.active.lights) st.scene.remove(l);
      st.active.sky.dispose();
      st.active.envTarget.dispose();
      disposeObject3D(st.active.built.worldGroup);
      st.active = null;
    }

    const built = buildCircuit3DWorld(circuit, st.maxAniso);
    st.scene.add(built.worldGroup);

    const isNight = built.isNight;
    setIsNightTrack(isNight);

    const envTarget = generateBiomeHDRIEnv(st.renderer, built.biome, { weather: 'soleado' });
    st.scene.environment = envTarget.texture;

    const sky = createRaymarchedSkyDome(built.biome, 1600);
    st.scene.add(sky.mesh);
    sky.update({
      time: 0,
      nightFactor: isNight ? 1 : 0,
      weather: 'soleado',
      sunDir: _sunDir,
    });

    const fogCol = isNight ? new THREE.Color(0x0b1224) : built.skyColor.clone();
    st.scene.background = fogCol;
    st.scene.fog = new THREE.FogExp2(fogCol.getHex(), isNight ? 0.0022 : 0.0012);

    const lights: THREE.Object3D[] = [];
    if (isNight) {
      const hemi = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.78);
      const moon = new THREE.DirectionalLight(0xcbd5e1, 1.25);
      moon.position.set(140, 190, -100);
      lights.push(hemi, moon);
    } else {
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.94);
      const sun = new THREE.DirectionalLight(0xfff4dd, 2.35);
      sun.position.set(150, 220, 130);
      if (!st.isSoftwareGl) {
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.03;
        const d = 175;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
      }
      lights.push(hemi, sun);
    }
    for (const l of lights) st.scene.add(l);

    st.active = { built, sky, envTarget, lights };
    st.resetView(built);
    setIsLoadingCircuit(false);
  }, [circuit.id]);

  return (
    <div className={`relative bg-slate-950 overflow-hidden ${className}`}>
      <div ref={mountRef} className="w-full h-full" />

      {webglFallback && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950 text-slate-300 text-xs p-4 text-center">
          Vista 3D no disponible en este dispositivo. Cambia a la vista 2D para inspeccionar el trazado.
        </div>
      )}

      {!webglFallback && (
        <>
          <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
            <span className="bg-slate-950/88 border border-slate-700 px-2.5 py-1 text-[10px] font-bold text-white uppercase tracking-wider">
              3D · Arrastra para rotar · Rueda para zoom
            </span>
            {isNightTrack && (
              <span className="bg-indigo-950/92 border border-indigo-400/70 px-2 py-1 text-[10px] font-bold text-indigo-200">
                Nocturno
              </span>
            )}
          </div>

          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsOrbiting((v) => {
                  const next = !v;
                  autoOrbitRef.current = next;
                  return next;
                });
              }}
              className="px-2.5 py-1.5 bg-slate-950/88 hover:bg-slate-800 border border-slate-600 text-white text-[11px] font-bold cursor-pointer"
            >
              {isOrbiting ? 'Pausar giro' : 'Girar 3D'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (stageRef.current?.active) {
                  stageRef.current.resetView(stageRef.current.active.built);
                }
              }}
              className="px-2.5 py-1.5 bg-slate-950/88 hover:bg-slate-800 border border-slate-600 text-white text-[11px] font-bold cursor-pointer"
            >
              Centrar
            </button>
          </div>

          {isLoadingCircuit && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs font-bold text-sky-300">
              Cargando circuito 3D...
            </div>
          )}
        </>
      )}
    </div>
  );
}
