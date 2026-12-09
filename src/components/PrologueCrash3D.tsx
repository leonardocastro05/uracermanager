import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildProceduralF1Car, detectSoftwareGl, disposeObject3D } from '../three/f1Builder';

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

export function PrologueCrash3D() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSw = detectSoftwareGl();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 520;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSw,
      powerPreference: isSw ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSw ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07080d);
    scene.fog = new THREE.FogExp2(0x090a10, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    camera.position.set(8.5, 4.2, 9.5);
    camera.lookAt(0, 0.7, 0);

    // Luces nocturnas + luz pulsante de incendio y sirenas de rescate
    scene.add(new THREE.AmbientLight(0x283044, 0.85));
    const moonDir = new THREE.DirectionalLight(0x9fb8ff, 1.1);
    moonDir.position.set(-10, 14, 8);
    scene.add(moonDir);

    const fireLight = new THREE.PointLight(0xff5a1f, 7.5, 22, 1.4);
    fireLight.position.set(0.4, 1.2, 0.2);
    scene.add(fireLight);

    const rescueRedLight = new THREE.PointLight(0xff1e2d, 3.0, 18, 1.6);
    rescueRedLight.position.set(-4.5, 2.6, 3.5);
    scene.add(rescueRedLight);

    const rescueBlueLight = new THREE.PointLight(0x00b8ff, 3.0, 18, 1.6);
    rescueBlueLight.position.set(-4.5, 2.6, 2.5);
    scene.add(rescueBlueLight);

    // Asfalto, grava y muro con neumáticos
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x181a22, roughness: 0.9, metalness: 0.05 });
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

    // Fila de pilas de neumáticos contra el muro
    const tyreGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 16);
    const tyreMatRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.85 });
    const tyreMatWhite = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.85 });
    for (let i = -8; i <= 8; i++) {
      for (let stack = 0; stack < 2; stack++) {
        const t = new THREE.Mesh(tyreGeo, i % 2 === 0 ? tyreMatRed : tyreMatWhite);
        t.position.set(i * 0.95, 0.22 + stack * 0.44, -1.75);
        scene.add(t);
      }
    }

    // Marcas de derrape oscuras hacia el muro
    const skidMat = new THREE.MeshBasicMaterial({ color: 0x070709, transparent: true, opacity: 0.72 });
    const skid1 = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.25), skidMat);
    skid1.rotation.x = -Math.PI / 2;
    skid1.rotation.z = -0.35;
    skid1.position.set(-4.5, 0.02, 0.8);
    scene.add(skid1);

    const skid2 = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.25), skidMat);
    skid2.rotation.x = -Math.PI / 2;
    skid2.rotation.z = -0.35;
    skid2.position.set(-4.1, 0.02, 1.65);
    scene.add(skid2);

    // Monoplaza 1986 (#27 rojo clásico)
    const carHandle = buildProceduralF1Car({
      primaryColor: '#d90400',
      secondaryColor: '#14141c',
      accentColor: '#ffdd50',
      number: '27',
      finish: 'brillo',
    });
    const carGroup = carHandle.group;
    carGroup.position.set(-10.5, 0, 3.2);
    carGroup.rotation.y = Math.PI * 0.68;
    scene.add(carGroup);

    // Vehículo médico / rescate y 2 rescatadores
    const rescueGroup = new THREE.Group();
    const ambulanceBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.25, 1.65),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 })
    );
    ambulanceBody.position.y = 0.78;
    rescueGroup.add(ambulanceBody);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.44, 0.28, 1.68),
      new THREE.MeshStandardMaterial({ color: 0xe00600, roughness: 0.4 })
    );
    stripe.position.y = 0.75;
    rescueGroup.add(stripe);
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.16, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff3b30,
        emissiveIntensity: 2.2,
      })
    );
    beacon.position.y = 1.48;
    rescueGroup.add(beacon);
    rescueGroup.position.set(-6.5, 0, 4.2);
    rescueGroup.rotation.y = 0.45;
    scene.add(rescueGroup);

    // Crear 2 figuras de rescate + piloto rescatado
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

    const marshal1 = makePerson(0xf97316, 0xffffff);
    const marshal2 = makePerson(0xf97316, 0xffffff);
    const pilotFigure = makePerson(0xdc2626, 0xfacc15);
    marshal1.position.set(-3.2, 0, 2.2);
    marshal2.position.set(-3.6, 0, 2.8);
    pilotFigure.position.set(0.2, 0.45, -0.3);
    pilotFigure.visible = false;
    scene.add(marshal1, marshal2, pilotFigure);

    // Pool de partículas de fuego (interior cockpit + motor) y humo negro
    const maxParticles = isSw ? 70 : 120;
    const flameGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.9 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x1f2229,
      roughness: 1,
      transparent: true,
      opacity: 0.68,
    });

    const particleMeshes: THREE.Mesh[] = [];
    const particleStates: ParticleState[] = [];
    for (let i = 0; i < maxParticles; i++) {
      const isFlame = i < maxParticles * 0.58;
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
        st.maxLife = st.isFlame ? 0.55 + Math.random() * 0.5 : 1.3 + Math.random() * 1.1;
        st.x = originX + (Math.random() - 0.5) * 0.9;
        st.y = originY + Math.random() * 0.35;
        st.z = originZ + (Math.random() - 0.5) * 0.7;
        st.vx = (Math.random() - 0.5) * (st.isFlame ? 0.9 : 1.3);
        st.vy = st.isFlame ? 1.8 + Math.random() * 2.2 : 1.4 + Math.random() * 1.6;
        st.vz = (Math.random() - 0.5) * 0.8 + (st.isFlame ? 0 : -0.4);
        st.scale = st.isFlame ? 0.8 + Math.random() * 1.1 : 1.2 + Math.random() * 1.6;
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // 0..1.35s: coche derrapa e impacta contra el muro de neumáticos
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
        carGroup.rotation.z = 0.08; // chasis inclinado tras impacto
      }

      // Fuegos internos del cockpit + cubierta motor ardiendo desde el impacto
      if (elapsed >= 1.1) {
        const cockpitFireX = carGroup.position.x + 0.15;
        const cockpitFireZ = carGroup.position.z + 0.15;
        spawnBurst(cockpitFireX, 0.55, cockpitFireZ, isSw ? 3 : 5);
        fireLight.intensity = 6.5 + Math.sin(elapsed * 22) * 2.6 + Math.cos(elapsed * 37) * 1.4;
        fireLight.position.set(cockpitFireX, 1.4, cockpitFireZ);
      } else {
        fireLight.intensity = 0;
      }

      // Equipo de rescate acercándose y evacuando al piloto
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

      // Sirenas de rescate alternando
      const sirenFlash = Math.sin(elapsed * 14) > 0;
      rescueRedLight.intensity = sirenFlash ? 4.5 : 0.4;
      rescueBlueLight.intensity = sirenFlash ? 0.4 : 4.5;

      // Actualizar partículas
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

      // Paneo cinematográfico suave de cámara alrededor del rescate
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
  }, []);

  return <div ref={containerRef} className="w-full h-[380px] sm:h-[460px] bg-[#07080d]" />;
}
