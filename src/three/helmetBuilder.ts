import * as THREE from 'three';
import { HelmetSkinId } from '../types';

export interface HelmetPalette {
  primaryColor?: string;
  accentColor?: string;
}

/**
 * Construye un casco 3D procedural compuesto (origen local centrado en la cabeza del piloto,
 * radio base ~0.145m) para mostrarse tanto en el cockpit del monoplaza como en el podio del garaje.
 */
export function buildProceduralHelmet(
  skin: HelmetSkinId = 'default',
  palette: HelmetPalette = {}
): THREE.Group {
  const root = new THREE.Group();
  root.name = `helmet-${skin}`;

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x091628,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.3,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
  });

  if (skin === 'panda') {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.85,
    });
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.48,
      metalness: 0.12,
    });
    const darkInnerMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.6,
    });
    const pinkMat = new THREE.MeshStandardMaterial({
      color: 0xfda4af,
      roughness: 0.55,
    });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.148, 22, 18), whiteMat);
    dome.castShadow = true;
    root.add(dome);

    // Visera sutil integrada en el frontal inferior
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.045, 18, 1, false, -0.7, 1.4),
      visorMat
    );
    visor.position.set(0, -0.012, 0);
    root.add(visor);

    // Orejas redondas 3D de panda
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.036, 18), blackMat);
      ear.rotation.x = Math.PI / 2;
      ear.rotation.z = side * -0.25;
      ear.position.set(side * 0.118, 0.128, -0.015);
      ear.castShadow = true;
      root.add(ear);

      const earInner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.039, 14),
        darkInnerMat
      );
      earInner.rotation.x = Math.PI / 2;
      earInner.position.copy(ear.position);
      earInner.position.z += 0.002;
      root.add(earInner);

      // Antifaz negro inclinado + pupila brillante
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), blackMat);
      patch.scale.set(1.05, 1.25, 0.35);
      patch.position.set(side * 0.056, 0.046, 0.124);
      patch.rotation.z = side * -0.28;
      patch.rotation.y = side * 0.25;
      root.add(patch);

      const eyeDot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), eyeWhiteMat);
      eyeDot.position.set(side * 0.054, 0.05, 0.14);
      root.add(eyeDot);

      // Colorete rosa
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), pinkMat);
      blush.scale.set(1.2, 0.75, 0.35);
      blush.position.set(side * 0.095, -0.026, 0.114);
      blush.rotation.y = side * 0.55;
      root.add(blush);
    });

    // Hocico blanco + nariz ovalada negra
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), whiteMat);
    snout.scale.set(1.15, 0.78, 0.65);
    snout.position.set(0, -0.048, 0.132);
    root.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), blackMat);
    nose.scale.set(1.25, 0.85, 0.7);
    nose.position.set(0, -0.036, 0.156);
    root.add(nose);

    return root;
  }

  if (skin === 'frog') {
    const frogGreenMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.85,
    });
    const darkGreenMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.5,
    });
    const limeBellyMat = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      roughness: 0.42,
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.22,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.148, 22, 18), frogGreenMat);
    dome.castShadow = true;
    root.add(dome);

    // Mentón verde lima
    const chin = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      limeBellyMat
    );
    chin.position.y = -0.008;
    root.add(chin);

    // Visera oscura deportiva en el centro frontal
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.052, 18, 1, false, -0.74, 1.48),
      visorMat
    );
    visor.position.set(0, 0.006, 0);
    root.add(visor);

    // Dos ojos saltones prominentes coronando el casco
    [-1, 1].forEach((side) => {
      const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 14), frogGreenMat);
      eyeSocket.position.set(side * 0.088, 0.142, 0.042);
      eyeSocket.castShadow = true;
      root.add(eyeSocket);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), scleraMat);
      sclera.position.set(side * 0.088, 0.146, 0.064);
      root.add(sclera);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.017, 0.022), pupilMat);
      pupil.position.set(side * 0.088, 0.146, 0.098);
      root.add(pupil);

      // Manchas dorsales de sapo
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), darkGreenMat);
      spot.scale.set(1, 0.4, 1);
      spot.position.set(side * 0.065, 0.112, -0.068);
      root.add(spot);
    });

    // Sonrisa ancha curvada
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.086, 0.011, 8, 20, Math.PI * 0.72),
      darkGreenMat
    );
    smile.position.set(0, -0.02, 0.105);
    smile.rotation.x = Math.PI * 0.56;
    smile.rotation.z = Math.PI * 0.14;
    root.add(smile);

    return root;
  }

  if (skin === 'hotdog') {
    const bunMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.62,
      metalness: 0.05,
    });
    const sausageMat = new THREE.MeshPhysicalMaterial({
      color: 0xb91c1c,
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
    const mustardMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.35,
    });
    const sesameMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.7,
    });

    // Base interior neutra con visera de piloto
    const innerBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 18, 16),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 })
    );
    root.add(innerBase);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136, 0.136, 0.058, 18, 1, false, -0.68, 1.36),
      visorMat
    );
    visor.position.set(0, -0.015, 0.006);
    root.add(visor);

    // Panecillo izquierdo y derecho envolviendo el casco
    const bunGeo = new THREE.CapsuleGeometry(0.068, 0.185, 10, 16);
    bunGeo.rotateX(Math.PI / 2);
    [-1, 1].forEach((side) => {
      const bun = new THREE.Mesh(bunGeo, bunMat);
      bun.position.set(side * 0.084, 0.018, 0);
      bun.rotation.z = side * -0.18;
      bun.castShadow = true;
      root.add(bun);

      // Semillas de sésamo
      [-0.06, 0.0, 0.06].forEach((sz, idx) => {
        const seed = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), sesameMat);
        seed.scale.set(0.8, 0.5, 1.3);
        seed.position.set(side * (0.112 + (idx % 2) * 0.01), 0.072, sz);
        root.add(seed);
      });
    });

    // Salchicha central sobresaliendo delante y detrás
    const sausageGeo = new THREE.CapsuleGeometry(0.06, 0.23, 12, 18);
    sausageGeo.rotateX(Math.PI / 2);
    const sausage = new THREE.Mesh(sausageGeo, sausageMat);
    sausage.position.set(0, 0.078, 0.008);
    sausage.castShadow = true;
    root.add(sausage);

    // Zigzag de mostaza sobre la salchicha
    const mustardPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const z = -0.115 + t * 0.235;
      const x = Math.sin(t * Math.PI * 5) * 0.026;
      const y = 0.136 - Math.pow(Math.abs(t - 0.5) * 2, 2.2) * 0.014;
      mustardPts.push(new THREE.Vector3(x, y, z));
    }
    const mustardCurve = new THREE.CatmullRomCurve3(mustardPts);
    const mustardGeo = new THREE.TubeGeometry(mustardCurve, 32, 0.011, 8, false);
    const mustard = new THREE.Mesh(mustardGeo, mustardMat);
    root.add(mustard);

    return root;
  }

  if (skin === 'unicorn') {
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1.0,
      iridescence: 0.65,
    });
    const pinkEarMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.35,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.88,
    });
    const uniVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0x2e1065,
      emissive: 0xa855f7,
      emissiveIntensity: 0.38,
      roughness: 0.06,
      metalness: 0.9,
      clearcoat: 1.0,
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.146, 22, 18), pearlMat);
    dome.castShadow = true;
    root.add(dome);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.149, 0.149, 0.068, 18, 1, false, -0.76, 1.52),
      uniVisorMat
    );
    visor.position.set(0, 0.004, 0);
    root.add(visor);

    // Orejitas puntiagudas pastel
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.086, 12), pearlMat);
      ear.position.set(side * 0.104, 0.132, 0.005);
      ear.rotation.z = side * -0.42;
      ear.castShadow = true;
      root.add(ear);

      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.056, 10), pinkEarMat);
      earInner.position.set(side * 0.104, 0.13, 0.015);
      earInner.rotation.z = side * -0.42;
      root.add(earInner);
    });

    // Cuerno dorado en espiral 3D al frente
    const hornGroup = new THREE.Group();
    hornGroup.position.set(0, 0.135, 0.078);
    hornGroup.rotation.x = 0.44;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.19, 16), goldMat);
    horn.position.y = 0.095;
    horn.castShadow = true;
    hornGroup.add(horn);

    [0.035, 0.075, 0.115, 0.15].forEach((hy, idx) => {
      const r = 0.032 - idx * 0.006;
      const spiralRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0055, 8, 18), goldMat);
      spiralRing.rotation.x = Math.PI / 2 + 0.25;
      spiralRing.position.y = hy;
      hornGroup.add(spiralRing);
    });
    root.add(hornGroup);

    // Crin arcoíris en cascada por la coronilla trasera
    const rainbowColors = [0xf43f5e, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7];
    rainbowColors.forEach((hex, idx) => {
      const tuft = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 12, 10),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35 })
      );
      tuft.scale.set(0.85, 1.15, 1.2);
      const angle = 0.28 + idx * 0.25;
      tuft.position.set(0, Math.cos(angle) * 0.156, -Math.sin(angle) * 0.156);
      root.add(tuft);
    });

    return root;
  }

  if (skin === 'koala') {
    const furGreyMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.65,
      metalness: 0.06,
    });
    const innerFluffMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.72,
    });
    const noseBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      clearcoat: 0.6,
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.146, 22, 18), furGreyMat);
    dome.castShadow = true;
    root.add(dome);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.148, 0.048, 18, 1, false, -0.7, 1.4),
      visorMat
    );
    visor.position.set(0, -0.02, 0);
    root.add(visor);

    // Grandes orejas peludas bicolores de koala
    [-1, 1].forEach((side) => {
      const outerEar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.082, 0.082, 0.036, 20),
        furGreyMat
      );
      outerEar.rotation.x = Math.PI / 2;
      outerEar.rotation.y = side * -0.18;
      outerEar.position.set(side * 0.152, 0.056, -0.01);
      outerEar.castShadow = true;
      root.add(outerEar);

      const innerEar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16),
        innerFluffMat
      );
      innerEar.rotation.x = Math.PI / 2;
      innerEar.rotation.y = side * -0.18;
      innerEar.position.set(side * 0.152, 0.054, -0.006);
      root.add(innerEar);

      // Ojos oscuros dulces sobre la visera
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), noseBlackMat);
      eye.position.set(side * 0.056, 0.052, 0.132);
      root.add(eye);
    });

    // Nariz ovalada grande característica del koala
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 14), noseBlackMat);
    nose.scale.set(0.76, 1.18, 0.65);
    nose.position.set(0, 0.012, 0.146);
    root.add(nose);

    return root;
  }

  if (skin === 'moon') {
    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.78,
      metalness: 0.08,
    });
    const mareMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.85,
    });
    const craterRimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.75,
    });
    const goldOrbitMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.85,
    });
    const lunarVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.92,
      clearcoat: 1.0,
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.148, 24, 20), moonMat);
    dome.castShadow = true;
    root.add(dome);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.151, 0.151, 0.06, 18, 1, false, -0.76, 1.52),
      lunarVisorMat
    );
    visor.position.set(0, 0.002, 0);
    root.add(visor);

    // Cráteres 3D repartidos por la esfera lunar
    const craterSpecs = [
      { pos: [0.065, 0.115, 0.055], r: 0.032 },
      { pos: [-0.08, 0.095, 0.06], r: 0.028 },
      { pos: [0.0, 0.135, -0.05], r: 0.038 },
      { pos: [-0.11, 0.03, -0.07], r: 0.03 },
      { pos: [0.115, 0.04, -0.055], r: 0.026 },
      { pos: [0.02, 0.07, -0.125], r: 0.034 },
    ];
    craterSpecs.forEach(({ pos, r }) => {
      const normal = new THREE.Vector3(pos[0], pos[1], pos[2]).normalize();
      const craterGroup = new THREE.Group();
      craterGroup.position.copy(normal).multiplyScalar(0.146);
      craterGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.007, 8, 16), craterRimMat);
      craterGroup.add(rim);

      const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 14), mareMat);
      floor.position.z = -0.001;
      craterGroup.add(floor);

      root.add(craterGroup);
    });

    // Anillo orbital dorado inclinado + mini satélite lunar
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.z = 0.28;
    orbitGroup.rotation.x = 0.22;

    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.011, 10, 36), goldOrbitMat);
    haloRing.rotation.x = Math.PI / 2;
    orbitGroup.add(haloRing);

    const miniSatellite = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), goldOrbitMat);
    miniSatellite.position.set(0.21, 0, 0);
    orbitGroup.add(miniSatellite);

    root.add(orbitGroup);

    return root;
  }

  // Casco FIA estándar ('default')
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.accentColor || '#e00600'),
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 0.95,
  });
  const finMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.primaryColor || '#00dce3'),
    roughness: 0.25,
    metalness: 0.55,
    clearcoat: 0.9,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 18), shellMat);
  dome.castShadow = true;
  root.add(dome);

  const topFin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.16), finMat);
  topFin.position.set(0, 0.12, -0.02);
  root.add(topFin);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.147, 0.147, 0.072, 16, 1, false, -0.75, 1.5),
    visorMat
  );
  visor.position.set(0, 0.005, 0);
  root.add(visor);

  return root;
}
