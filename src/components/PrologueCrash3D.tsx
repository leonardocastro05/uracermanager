import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectSoftwareGl, disposeObject3D } from '../three/f1Builder';
import { buildVehicleByDiscipline } from '../three/vehicleBuilders';
import { DisciplineId } from '../types';

interface ParticleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  isFlame: boolean;
}

export function PrologueCrash3D({
  discipline = 'monoplazas',
}: {
  discipline?: DisciplineId;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSw = detectSoftwareGl();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 520;

    const isGT = discipline === 'gt';
    const isEndurance = discipline === 'resistencia';

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSw,
      powerPreference: isSw ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSw ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isGT ? 1.05 : 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isGT ? 0x3b1f10 : isEndurance ? 0x1e0e07 : 0x451f0b);
    scene.fog = new THREE.FogExp2(
      isGT ? 0x4a2613 : isEndurance ? 0x261208 : 0x57260d,
      isGT ? 0.038 : 0.028
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = isGT ? 0.72 : isEndurance ? 0.48 : 0.68;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    camera.position.set(8.5, 4.2, 9.5);
    camera.lookAt(0, 0.7, 0);

    // Iluminación cálida de flashback retro por prólogo
    scene.add(
      new THREE.AmbientLight(
        isGT ? 0x8a5130 : isEndurance ? 0x522a14 : 0x8f4c22,
        isGT ? 1.15 : isEndurance ? 0.75 : 0.95
      )
    );
    const keyDir = new THREE.DirectionalLight(
      isGT ? 0xfdba74 : isEndurance ? 0xf59e0b : 0xffb36b,
      isGT ? 1.35 : isEndurance ? 1.05 : 1.28
    );
    keyDir.position.set(-10, 14, 8);
    scene.add(keyDir);

    // Luz principal del incidente (llamas en F1, chispas + foco amarillo en GT, reflector + humo eléctrico en 24H)
    const incidentLight = new THREE.PointLight(
      isGT ? 0xfbbf24 : isEndurance ? 0x38bdf8 : 0xff5a1f,
      isGT ? 4.8 : isEndurance ? 5.5 : 7.5,
      22,
      1.4
    );
    incidentLight.position.set(0.4, 1.2, 0.2);
    scene.add(incidentLight);

    // Focos nocturnos de pista para el prólogo 24H
    if (isEndurance) {
      [-6, 4].forEach((fx) => {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.14, 7.5, 8),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 })
        );
        pole.position.set(fx, 3.75, -5.2);
        scene.add(pole);

        const lampHead = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.35, 0.4),
          new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0xbae6fd,
            emissiveIntensity: 2.2,
          })
        );
        lampHead.position.set(fx, 7.4, -4.9);
        scene.add(lampHead);

        const flood = new THREE.PointLight(0xe0f2fe, 5.2, 26, 1.4);
        flood.position.set(fx, 6.8, -3.5);
        scene.add(flood);
      });
    }

    const rescueRedLight = new THREE.PointLight(0xff1e2d, 3.0, 18, 1.6);
    rescueRedLight.position.set(-4.5, 2.6, 3.5);
    scene.add(rescueRedLight);

    const rescueBlueLight = new THREE.PointLight(0x00b8ff, 3.0, 18, 1.6);
    rescueBlueLight.position.set(-4.5, 2.6, 2.5);
    scene.add(rescueBlueLight);

    // Asfalto (mojado/brillante en GT lluvia), grava y muro de protección
    const groundMat = new THREE.MeshStandardMaterial({
      color: isGT ? 0x161b24 : 0x181a22,
      roughness: isGT ? 0.28 : 0.88,
      metalness: isGT ? 0.35 : 0.05,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const gravelMat = new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.96 });
    const gravel = new THREE.Mesh(new THREE.PlaneGeometry(80, 18), gravelMat);
    gravel.rotation.x = -Math.PI / 2;
    gravel.position.set(0, 0.01, -9);
    scene.add(gravel);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.8 });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(28, 1.35, 0.8), wallMat);
    wall.position.set(0, 0.675, -2.5);
    scene.add(wall);

    // Pianos rojos/blancos o azul/amarillo según disciplina
    const tyreGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 16);
    const tyreMatA = new THREE.MeshStandardMaterial({
      color: isEndurance ? 0x1d4ed8 : 0xb91c1c,
      roughness: 0.85,
    });
    const tyreMatB = new THREE.MeshStandardMaterial({
      color: isEndurance ? 0xfacc15 : 0xd1d5db,
      roughness: 0.85,
    });
    for (let i = -8; i <= 8; i++) {
      for (let stack = 0; stack < 2; stack++) {
        const t = new THREE.Mesh(tyreGeo, i % 2 === 0 ? tyreMatA : tyreMatB);
        t.position.set(i * 0.95, 0.22 + stack * 0.44, -1.75);
        scene.add(t);
      }
    }

    // Marcas de derrape / aquaplaning
    const skidMat = new THREE.MeshBasicMaterial({
      color: isGT ? 0x0b1220 : 0x070709,
      transparent: true,
      opacity: isGT ? 0.55 : 0.72,
    });
    const skid1 = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.28), skidMat);
    skid1.rotation.x = -Math.PI / 2;
    skid1.rotation.z = -0.35;
    skid1.position.set(-4.5, 0.02, 0.8);
    scene.add(skid1);

    const skid2 = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.28), skidMat);
    skid2.rotation.x = -Math.PI / 2;
    skid2.rotation.z = -0.35;
    skid2.position.set(-4.1, 0.02, 1.65);
    scene.add(skid2);

    // Vehículo protagonista del prólogo según disciplina (Turismo en GT, LMP en Resistencia, F1 en Monoplazas)
    const carHandle = buildVehicleByDiscipline(
      discipline,
      isGT
        ? {
            primaryColor: '#1d4ed8',
            secondaryColor: '#f8fafc',
            accentColor: '#facc15',
            number: '94',
            finish: 'brillo',
          }
        : isEndurance
          ? {
              primaryColor: '#e2e8f0',
              secondaryColor: '#0f172a',
              accentColor: '#00f7ff',
              number: '99',
              finish: 'brillo',
            }
          : {
              primaryColor: '#d90400',
              secondaryColor: '#14141c',
              accentColor: '#ffdd50',
              number: '27',
              finish: 'brillo',
            },
      0 // Turismo clásico en GT, irrelevante en otros
    );
    const carGroup = carHandle.group;
    carGroup.position.set(-10.5, 0, 3.2);
    carGroup.rotation.y = Math.PI * 0.68;
    scene.add(carGroup);

    // Haces frontales de faros en GT lluvia y Resistencia nocturna
    let headlampSpot: THREE.SpotLight | null = null;
    if (isGT || isEndurance) {
      headlampSpot = new THREE.SpotLight(
        isGT ? 0xfef08a : 0xbae6fd,
        isEndurance ? 24 : 14,
        24,
        Math.PI * 0.22,
        0.55,
        1.2
      );
      headlampSpot.position.set(0, 0.65, 2.1);
      headlampSpot.target.position.set(0, 0.2, 10);
      carGroup.add(headlampSpot);
      carGroup.add(headlampSpot.target);
    }

    // Rain streaks 3D para prólogo GT bajo tormenta
    let rainLines: THREE.LineSegments | null = null;
    let rainPositions: Float32Array | null = null;
    let rainSeeds: Float32Array | null = null;
    const RAIN_COUNT = 260;
    if (isGT) {
      rainPositions = new Float32Array(RAIN_COUNT * 6);
      rainSeeds = new Float32Array(RAIN_COUNT * 4);
      for (let i = 0; i < RAIN_COUNT; i++) {
        rainSeeds[i * 4] = (((i * 83) % 1000) / 1000 - 0.5) * 26;
        rainSeeds[i * 4 + 1] = ((i * 197) % 1000) / 1000 * 14;
        rainSeeds[i * 4 + 2] = (((i * 311) % 1000) / 1000 - 0.5) * 26;
        rainSeeds[i * 4 + 3] = 22 + (i % 6) * 2.5;
      }
      const rainGeo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(rainPositions, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      rainGeo.setAttribute('position', attr);
      rainLines = new THREE.LineSegments(
        rainGeo,
        new THREE.LineBasicMaterial({ color: 0xcbe7ff, transparent: true, opacity: 0.62 })
      );
      rainLines.frustumCulled = false;
      scene.add(rainLines);
    }

    // Vehículo médico / asistencia en pista y comisarios
    const rescueGroup = new THREE.Group();
    const ambulanceBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.25, 1.65),
      new THREE.MeshStandardMaterial({
        color: isGT ? 0xfacc15 : 0xe2e8f0,
        roughness: 0.35,
        metalness: 0.2,
      })
    );
    ambulanceBody.position.y = 0.78;
    rescueGroup.add(ambulanceBody);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.44, 0.28, 1.68),
      new THREE.MeshStandardMaterial({
        color: isGT ? 0x111827 : isEndurance ? 0x0284c7 : 0xe00600,
        roughness: 0.4,
      })
    );
    stripe.position.y = 0.75;
    rescueGroup.add(stripe);
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.16, 0.9),
      new THREE.MeshStandardMaterial({
        color: isGT ? 0xf59e0b : 0xff3b30,
        emissive: isGT ? 0xf59e0b : 0xff3b30,
        emissiveIntensity: 2.2,
      })
    );
    beacon.position.y = 1.48;
    rescueGroup.add(beacon);
    rescueGroup.position.set(-6.5, 0, 4.2);
    rescueGroup.rotation.y = 0.45;
    scene.add(rescueGroup);

    const makePerson = (suitColor: number, helmetColor: number) => {
      const g = new THREE.Group();
      const torso = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.55, 4, 8),
        new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.65 })
      );
      torso.position.y = 0.85;
      g.add(torso);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 10, 10),
        new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.3, metalness: 0.4 })
      );
      head.position.y = 1.38;
      g.add(head);
      return g;
    };

    const marshal1 = makePerson(isGT ? 0xeab308 : 0xf97316, 0xffffff);
    const marshal2 = makePerson(isGT ? 0xeab308 : 0xf97316, 0xffffff);
    const pilotFigure = makePerson(isGT ? 0x1d4ed8 : isEndurance ? 0x0284c7 : 0xdc2626, 0xfacc15);
    marshal1.position.set(-3.2, 0, 2.2);
    marshal2.position.set(-3.6, 0, 2.8);
    pilotFigure.position.set(0.2, 0.45, -0.3);
    pilotFigure.visible = false;
    scene.add(marshal1, marshal2, pilotFigure);

    // Partículas de impacto (llamas en Monoplazas, vapor/chispas/humo denso en GT y 24H)
    const maxParticles = isSw ? 70 : 120;
    const flameGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const flameMat = new THREE.MeshBasicMaterial({
      color: isGT ? 0xfacc15 : isEndurance ? 0x38bdf8 : 0xff6b1a,
      transparent: true,
      opacity: isGT ? 0.72 : 0.9,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: isEndurance ? 0xe0f2fe : 0xfacc15,
      transparent: true,
      opacity: 0.85,
    });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: isGT ? 0x64748b : 0x1f2229,
      roughness: 1,
      transparent: true,
      opacity: isGT ? 0.52 : 0.68,
    });

    const particleMeshes: THREE.Mesh[] = [];
    const particleStates: ParticleState[] = [];
    for (let i = 0; i < maxParticles; i++) {
      const isFlame = i < maxParticles * (isGT ? 0.28 : 0.58);
      const mat = isFlame ? (i % 3 === 0 ? emberMat : flameMat) : smokeMat;
      const mesh = new THREE.Mesh(flameGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      particleMeshes.push(mesh);
      particleStates.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        isFlame,
      });
    }

    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let disposed = false;
    let spawnCursor = 0;

    const spawnBurst = (originX: number, originY: number, originZ: number, count: number) => {
      for (let k = 0; k < count; k++) {
        const idx = spawnCursor % maxParticles;
        spawnCursor++;
        const st = particleStates[idx];
        st.life = 0.01;
        st.maxLife = st.isFlame ? 0.45 + Math.random() * 0.45 : 1.3 + Math.random() * 1.1;
        st.x = originX + (Math.random() - 0.5) * 0.9;
        st.y = originY + Math.random() * 0.35;
        st.z = originZ + (Math.random() - 0.5) * 0.7;
        st.vx = (Math.random() - 0.5) * (st.isFlame ? 1.4 : 1.3);
        st.vy = st.isFlame ? 1.6 + Math.random() * 2.0 : 1.3 + Math.random() * 1.4;
        st.vz = (Math.random() - 0.5) * 0.8 + (st.isFlame ? 0 : -0.4);
        st.scale = st.isFlame ? 0.7 + Math.random() * 0.9 : 1.2 + Math.random() * 1.5;
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (elapsed < 1.35) {
        const p = elapsed / 1.35;
        const ease = 1 - Math.pow(1 - p, 2);
        carGroup.position.x = THREE.MathUtils.lerp(-10.5, 0.35, ease);
        carGroup.position.z = THREE.MathUtils.lerp(3.2, -0.85, ease);
        carGroup.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.68, Math.PI * 0.14, ease);
      } else {
        carGroup.position.x = 0.35 + (elapsed < 1.6 ? Math.sin(elapsed * 65) * 0.07 : 0);
        carGroup.position.z = -0.85;
        carGroup.rotation.y = Math.PI * 0.14;
        carGroup.rotation.z = isGT ? 0.11 : 0.08;
      }

      if (elapsed >= 1.1) {
        const fx = carGroup.position.x + 0.15;
        const fz = carGroup.position.z + 0.15;
        spawnBurst(fx, 0.55, fz, isSw ? 3 : 5);
        incidentLight.intensity =
          (isGT ? 3.5 : isEndurance ? 4.2 : 6.5) +
          Math.sin(elapsed * 22) * 2.1 +
          Math.cos(elapsed * 37) * 1.1;
        incidentLight.position.set(fx, 1.4, fz);
      } else {
        incidentLight.intensity = 0;
      }

      if (elapsed >= 1.6 && elapsed < 3.4) {
        const rp = (elapsed - 1.6) / 1.8;
        marshal1.position.x = THREE.MathUtils.lerp(-3.2, -0.35, rp);
        marshal1.position.z = THREE.MathUtils.lerp(2.2, -0.3, rp);
        marshal2.position.x = THREE.MathUtils.lerp(-3.6, 0.85, rp);
        marshal2.position.z = THREE.MathUtils.lerp(2.8, 0.2, rp);
      } else if (elapsed >= 3.4) {
        const ep = Math.min(1, (elapsed - 3.4) / 2.2);
        pilotFigure.visible = true;
        marshal1.position.x = THREE.MathUtils.lerp(-0.35, -3.4, ep);
        marshal1.position.z = THREE.MathUtils.lerp(-0.3, 2.5, ep);
        pilotFigure.position.x = THREE.MathUtils.lerp(0.25, -3.0, ep);
        pilotFigure.position.y = 0;
        pilotFigure.position.z = THREE.MathUtils.lerp(-0.4, 2.7, ep);
        marshal2.position.x = THREE.MathUtils.lerp(0.85, -2.5, ep);
        marshal2.position.z = THREE.MathUtils.lerp(0.2, 2.9, ep);
      }

      const sirenFlash = Math.sin(elapsed * 14) > 0;
      rescueRedLight.intensity = sirenFlash ? 4.5 : 0.4;
      rescueBlueLight.intensity = sirenFlash ? 0.4 : 4.5;

      if (rainLines && rainPositions && rainSeeds) {
        for (let i = 0; i < RAIN_COUNT; i++) {
          const base = i * 4;
          let ry = rainSeeds[base + 1] - rainSeeds[base + 3] * dt;
          if (ry < 0) ry += 14;
          rainSeeds[base + 1] = ry;
          const rx = rainSeeds[base];
          const rz = rainSeeds[base + 2];
          const vb = i * 6;
          rainPositions[vb] = rx;
          rainPositions[vb + 1] = ry + 0.7;
          rainPositions[vb + 2] = rz + 0.1;
          rainPositions[vb + 3] = rx - 0.08;
          rainPositions[vb + 4] = Math.max(0.02, ry);
          rainPositions[vb + 5] = rz;
        }
        (rainLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      for (let i = 0; i < maxParticles; i++) {
        const st = particleStates[i];
        const m = particleMeshes[i];
        if (st.life <= 0) {
          m.visible = false;
          continue;
        }
        st.life += dt;
        if (st.life >= st.maxLife) {
          st.life = 0;
          m.visible = false;
          continue;
        }
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.z += st.vz * dt;
        const frac = st.life / st.maxLife;
        const s = st.isFlame
          ? st.scale * (1.2 - frac * 0.85)
          : st.scale * (0.7 + frac * 1.9);
        m.visible = true;
        m.position.set(st.x, st.y, st.z);
        m.scale.setScalar(Math.max(0.05, s));
      }

      const camX = THREE.MathUtils.damp(camera.position.x, elapsed < 2 ? 6.2 : 4.8, 2.4, dt);
      const camY = THREE.MathUtils.damp(camera.position.y, elapsed < 2 ? 3.2 : 4.4, 2.4, dt);
      const camZ = THREE.MathUtils.damp(camera.position.z, elapsed < 2 ? 7.8 : 9.4, 2.4, dt);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(-0.4, 0.8, 0.2);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      disposeObject3D(scene);
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [discipline]);

  return <div ref={containerRef} className="w-full h-[380px] sm:h-[460px] bg-[#07080d]" />;
}
