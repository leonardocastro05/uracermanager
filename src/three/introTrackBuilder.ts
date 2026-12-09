import * as THREE from 'three';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export interface IntroCarFX {
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  beamLeft: THREE.Mesh;
  beamRight: THREE.Mesh;
  brakeDiscs: THREE.Mesh[];
  underGlow: THREE.PointLight;
}

export interface IntroParticleSystem {
  update: (
    dt: number,
    elapsed: number,
    cars: { group: THREE.Group; speedFactor: number }[],
    burnoutIntensity: number,
    speedStretch: number,
    cameraPos: THREE.Vector3
  ) => void;
}

function createWetAsphaltMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = '#14151a';
  cCtx.fillRect(0, 0, size, size);

  // Grano asfáltico y marcas longitudinales de goma
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 16 + Math.floor(Math.random() * 20);
    cCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    cCtx.fillRect(x, y, 2, 3);
  }

  // Huellas oscuras de neumáticos en carriles
  const lanes = [110, 210, 302, 402];
  lanes.forEach((lx) => {
    const grad = cCtx.createLinearGradient(lx - 32, 0, lx + 32, 0);
    grad.addColorStop(0, 'rgba(8,9,12,0)');
    grad.addColorStop(0.5, 'rgba(6,7,10,0.55)');
    grad.addColorStop(1, 'rgba(8,9,12,0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(lx - 32, 0, 64, size);
  });

  // Mapa de rugosidad para reflejos húmedos (zonas lisas oscuras = charcos brillantes)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#9e9e9e';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rw = 26 + Math.random() * 64;
    const rh = 90 + Math.random() * 190;
    const pGrad = rCtx.createRadialGradient(x, y, 4, x, y, Math.max(rw, rh) * 0.55);
    pGrad.addColorStop(0, '#1e1e1e');
    pGrad.addColorStop(0.65, '#3b3b3b');
    pGrad.addColorStop(1, 'rgba(158,158,158,0)');
    rCtx.fillStyle = pGrad;
    rCtx.fillRect(x - rw, y - rh, rw * 2, rh * 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 70);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 70);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createSkylineFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 12; y < 244; y += 14) {
    for (let x = 10; x < 118; x += 14) {
      if (Math.random() > 0.42) {
        const warm = Math.random() > 0.35;
        ctx.fillStyle = warm ? 'rgba(255,184,77,0.85)' : 'rgba(56,189,248,0.72)';
        ctx.fillRect(x, y, 7, 5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStripedBarrierTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeH = 8;
  for (let i = 0; i < canvas.height; i += stripeH * 2) {
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, i, canvas.width, stripeH);
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, i + stripeH, canvas.width, stripeH);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  return tex;
}

function createCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let x = 0; x < canvas.width; x += size) {
    for (let y = 0; y < canvas.height; y += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? '#f8fafc' : '#090b0f';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMostWantedHighway(
  scene: THREE.Scene,
  maxAnisotropy: number
): {
  sodiumArches: THREE.InstancedMesh;
  tunnelOffsetZ: { value: number };
} {
  // 1. Suelo exterior extendido hasta el horizonte (sin vacío flotante)
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 2000),
    new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.96, metalness: 0.05 })
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(0, -0.04, -300);
  scene.add(groundPlane);

  // 2. Autopista húmeda con reflejos PBR
  const { map: asphaltMap, roughnessMap: asphaltRough } = createWetAsphaltMaps(maxAnisotropy);
  const track = new THREE.Mesh(
    new THREE.PlaneGeometry(21, 1800),
    new THREE.MeshStandardMaterial({
      map: asphaltMap,
      roughnessMap: asphaltRough,
      roughness: 0.58,
      metalness: 0.36,
      envMapIntensity: 1.35,
    })
  );
  track.rotation.x = -Math.PI / 2;
  track.position.z = -300;
  track.receiveShadow = true;
  scene.add(track);

  // 3. Líneas laterales blancas + línea central discontinua ámbar
  const edgeLineGeo = new THREE.BoxGeometry(0.28, 0.03, 1800);
  const edgeLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const leftEdge = new THREE.Mesh(edgeLineGeo, edgeLineMat);
  leftEdge.position.set(-8.6, 0.02, -300);
  const rightEdge = new THREE.Mesh(edgeLineGeo, edgeLineMat);
  rightEdge.position.set(8.6, 0.02, -300);
  scene.add(leftEdge, rightEdge);

  const dashGeo = new THREE.BoxGeometry(0.24, 0.03, 2.6);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, 140);
  for (let i = 0; i < 140; i++) {
    _pos.set(0, 0.02, -900 + i * 9);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    dashInst.setMatrixAt(i, _mat4);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  scene.add(dashInst);

  // 4. Barreras Jersey de hormigón + franjas reflectantes ámbar/negras
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: 0x252830,
    roughness: 0.82,
    metalness: 0.12,
  });
  const jerseyGeo = new THREE.BoxGeometry(1.1, 1.05, 1800);
  const leftJersey = new THREE.Mesh(jerseyGeo, jerseyMat);
  leftJersey.position.set(-10.4, 0.52, -300);
  const rightJersey = new THREE.Mesh(jerseyGeo, jerseyMat);
  rightJersey.position.set(10.4, 0.52, -300);
  scene.add(leftJersey, rightJersey);

  const stripedTex = createStripedBarrierTexture();
  const trimGeo = new THREE.BoxGeometry(0.14, 0.34, 1800);
  const trimMat = new THREE.MeshStandardMaterial({
    map: stripedTex,
    roughness: 0.55,
    emissive: 0x382000,
    emissiveIntensity: 0.35,
  });
  const trimL = new THREE.Mesh(trimGeo, trimMat);
  trimL.position.set(-9.8, 0.58, -300);
  const trimR = new THREE.Mesh(trimGeo, trimMat);
  trimR.position.set(9.8, 0.58, -300);
  scene.add(trimL, trimR);

  // Reflectores emisivos en las barreras
  const reflectorGeo = new THREE.BoxGeometry(0.18, 0.14, 0.75);
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xffb020,
    emissive: 0xff9500,
    emissiveIntensity: 2.2,
  });
  const reflectorInst = new THREE.InstancedMesh(reflectorGeo, reflectorMat, 140);
  for (let i = 0; i < 140; i++) {
    const side = i % 2 === 0 ? -9.74 : 9.74;
    const z = -620 + Math.floor(i / 2) * 14;
    _pos.set(side, 0.88, z);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    reflectorInst.setMatrixAt(i, _mat4);
  }
  reflectorInst.instanceMatrix.needsUpdate = true;
  reflectorInst.computeBoundingSphere();
  scene.add(reflectorInst);

  // 5. Línea de meta + Pórtico principal estilo Blacklist
  const checkerTex = createCheckerTexture();
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(17.2, 3.4),
    new THREE.MeshBasicMaterial({ map: checkerTex, side: THREE.DoubleSide })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.025, 22);
  scene.add(finishLine);

  // 6. Pórticos industriales y arcos luminosos de túnel (InstancedMesh)
  const archCount = 26;
  const pillarGeo = new THREE.BoxGeometry(0.75, 6.8, 0.9);
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1c212b,
    metalness: 0.78,
    roughness: 0.34,
  });
  const archPillars = new THREE.InstancedMesh(pillarGeo, steelMat, archCount * 2);
  const archBeams = new THREE.InstancedMesh(new THREE.BoxGeometry(22.4, 0.75, 1.15), steelMat, archCount);

  const sodiumBarGeo = new THREE.BoxGeometry(15.5, 0.16, 0.34);
  const sodiumBarMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff9d2e,
    emissiveIntensity: 3.1,
  });
  const sodiumArches = new THREE.InstancedMesh(sodiumBarGeo, sodiumBarMat, archCount);

  for (let i = 0; i < archCount; i++) {
    const z = 75 - i * 32;
    _pos.set(-10.6, 3.4, z);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    archPillars.setMatrixAt(i * 2, _mat4);

    _pos.set(10.6, 3.4, z);
    _mat4.compose(_pos, _quat, _scale);
    archPillars.setMatrixAt(i * 2 + 1, _mat4);

    _pos.set(0, 6.75, z);
    _mat4.compose(_pos, _quat, _scale);
    archBeams.setMatrixAt(i, _mat4);

    _pos.set(0, 6.28, z);
    _mat4.compose(_pos, _quat, _scale);
    sodiumArches.setMatrixAt(i, _mat4);
  }
  archPillars.instanceMatrix.needsUpdate = true;
  archBeams.instanceMatrix.needsUpdate = true;
  sodiumArches.instanceMatrix.needsUpdate = true;
  archPillars.computeBoundingSphere();
  archBeams.computeBoundingSphere();
  sodiumArches.computeBoundingSphere();
  scene.add(archPillars, archBeams, sodiumArches);

  // 7. Skyline urbano/industrial nocturno a ambos lados de la autopista
  const facadeTex = createSkylineFacadeTexture();
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    emissiveMap: facadeTex,
    emissive: 0xffd89b,
    emissiveIntensity: 0.75,
    roughness: 0.72,
    metalness: 0.25,
  });
  const towerCount = 72;
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  for (let i = 0; i < towerCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (28 + (i % 5) * 14 + Math.random() * 12);
    const z = 120 - Math.floor(i / 2) * 26;
    const w = 10 + (i % 4) * 4;
    const d = 10 + ((i + 2) % 4) * 4;
    const h = 24 + ((i * 17) % 68);
    _pos.set(x, h * 0.5 - 0.1, z);
    _quat.identity();
    _scale.set(w, h, d);
    _mat4.compose(_pos, _quat, _scale);
    towers.setMatrixAt(i, _mat4);
  }
  towers.instanceMatrix.needsUpdate = true;
  towers.computeBoundingSphere();
  scene.add(towers);

  return { sodiumArches, tunnelOffsetZ: { value: 0 } };
}

export function attachCarIntroFX(
  carGroup: THREE.Group,
  isHero: boolean
): IntroCarFX {
  // 1. Llamas de escape (afterburner azul/ámbar en la zaga -Z del modelo base)
  const flameGeo = new THREE.ConeGeometry(0.11, 0.72, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: isHero ? 0xff7b00 : 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameLeft = new THREE.Mesh(flameGeo, flameMat);
  flameLeft.position.set(-0.14, 0.28, -2.05);
  flameLeft.visible = false;
  const flameRight = new THREE.Mesh(flameGeo, flameMat);
  flameRight.position.set(0.14, 0.28, -2.05);
  flameRight.visible = false;
  carGroup.add(flameLeft, flameRight);

  // 2. Haces de faros proyectados hacia delante (+Z local del modelo base)
  const beamGeo = new THREE.ConeGeometry(1.15, 7.2, 14, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: isHero ? 0xffe9b5 : 0xdbeafe,
    transparent: true,
    opacity: isHero ? 0.12 : 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamLeft = new THREE.Mesh(beamGeo, beamMat);
  beamLeft.position.set(-0.42, 0.24, 5.4);
  const beamRight = new THREE.Mesh(beamGeo, beamMat);
  beamRight.position.set(0.42, 0.24, 5.4);
  carGroup.add(beamLeft, beamRight);

  // 3. Discos de freno incandescentes en las 4 ruedas
  const brakeGeo = new THREE.TorusGeometry(0.17, 0.025, 8, 18);
  brakeGeo.rotateY(Math.PI / 2);
  const brakeMat = new THREE.MeshBasicMaterial({
    color: 0xff4500,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
  });
  const brakePositions: [number, number, number][] = [
    [-0.72, 0.34, 1.48],
    [0.72, 0.34, 1.48],
    [-0.76, 0.36, -1.42],
    [0.76, 0.36, -1.42],
  ];
  const brakeDiscs = brakePositions.map(([x, y, z]) => {
    const disc = new THREE.Mesh(brakeGeo, brakeMat);
    disc.position.set(x, y, z);
    carGroup.add(disc);
    return disc;
  });

  // 4. Luz de neón/suelo sutil bajo el coche héroe
  const underGlow = new THREE.PointLight(isHero ? 0xff8c1a : 0x00dce3, isHero ? 2.4 : 0.9, 9);
  underGlow.position.set(0, 0.25, 0);
  carGroup.add(underGlow);

  return { flameLeft, flameRight, beamLeft, beamRight, brakeDiscs, underGlow };
}

export function createIntroParticles(scene: THREE.Scene): IntroParticleSystem {
  // 1. Chispas de titanio (64 instancias)
  const sparkCount = 64;
  const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.45);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffcc55,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparkInst.frustumCulled = false;
  scene.add(sparkInst);

  const sparkData = Array.from({ length: sparkCount }, (_, i) => ({
    pos: new THREE.Vector3(0, -10, 0),
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.3 + (i % 5) * 0.07,
  }));

  // 2. Humo de neumáticos en salida/burnout (44 instancias)
  const smokeCount = 44;
  const smokeGeo = new THREE.DodecahedronGeometry(0.32, 1);
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  smokeInst.frustumCulled = false;
  scene.add(smokeInst);

  const smokeData = Array.from({ length: smokeCount }, () => ({
    pos: new THREE.Vector3(0, -10, 0),
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.9,
  }));

  // 3. Líneas de velocidad / lluvia nocturna (72 instancias)
  const streakCount = 72;
  const streakGeo = new THREE.BoxGeometry(0.018, 0.018, 2.2);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffdca8,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  streakInst.frustumCulled = false;
  scene.add(streakInst);

  const streakOffsets = Array.from({ length: streakCount }, () => ({
    x: (Math.random() - 0.5) * 26,
    y: 0.4 + Math.random() * 6.5,
    z: (Math.random() - 0.5) * 70,
    speed: 45 + Math.random() * 40,
  }));

  let cursorSpark = 0;
  let cursorSmoke = 0;

  return {
    update(dt, _elapsed, cars, burnoutIntensity, speedStretch, cameraPos) {
      // Emitir chispas desde el fondo plano de los monoplazas veloces
      if (speedStretch > 0.35 && cars.length > 0) {
        const emitCount = Math.min(4, Math.ceil(speedStretch * 3));
        for (let e = 0; e < emitCount; e++) {
          const car = cars[(cursorSpark + e) % cars.length].group;
          const sp = sparkData[cursorSpark % sparkCount];
          cursorSpark++;
          sp.pos.set(
            car.position.x + (Math.random() - 0.5) * 0.65,
            0.12,
            car.position.z + 1.85
          );
          sp.vel.set(
            (Math.random() - 0.5) * 3.8,
            1.4 + Math.random() * 3.2,
            14 + Math.random() * 14
          );
          sp.life = sp.maxLife;
        }
      }

      for (let i = 0; i < sparkCount; i++) {
        const sp = sparkData[i];
        if (sp.life > 0) {
          sp.life -= dt;
          sp.vel.y -= 13.5 * dt;
          sp.pos.addScaledVector(sp.vel, dt);
          if (sp.pos.y < 0.04) {
            sp.pos.y = 0.04;
            sp.vel.y *= -0.45;
          }
          const ratio = Math.max(0, sp.life / sp.maxLife);
          _pos.copy(sp.pos);
          _euler.set(-sp.vel.y * 0.08, sp.vel.x * 0.04, 0);
          _quat.setFromEuler(_euler);
          _scale.set(ratio, ratio, 0.5 + ratio * (1 + speedStretch));
          _color.setHSL(0.08 + ratio * 0.05, 1, 0.58);
          sparkInst.setColorAt(i, _color);
        } else {
          _pos.set(0, -50, 0);
          _quat.identity();
          _scale.set(0.001, 0.001, 0.001);
        }
        _mat4.compose(_pos, _quat, _scale);
        sparkInst.setMatrixAt(i, _mat4);
      }
      sparkInst.instanceMatrix.needsUpdate = true;
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;

      // Emitir humo de burnout en parrilla
      if (burnoutIntensity > 0.05 && cars.length > 0) {
        for (let e = 0; e < 2; e++) {
          const car = cars[e % Math.min(2, cars.length)].group;
          const sm = smokeData[cursorSmoke % smokeCount];
          cursorSmoke++;
          const side = cursorSmoke % 2 === 0 ? -0.78 : 0.78;
          sm.pos.set(car.position.x + side, 0.25, car.position.z + 1.45);
          sm.vel.set((Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 1.1, 3.2 + Math.random() * 2.5);
          sm.life = sm.maxLife;
        }
      }

      for (let i = 0; i < smokeCount; i++) {
        const sm = smokeData[i];
        if (sm.life > 0) {
          sm.life -= dt;
          sm.pos.addScaledVector(sm.vel, dt);
          const age = 1 - Math.max(0, sm.life / sm.maxLife);
          const s = (0.5 + age * 2.2) * (1 - age * 0.25);
          _pos.copy(sm.pos);
          _quat.identity();
          _scale.setScalar(Math.max(0.01, s));
        } else {
          _pos.set(0, -50, 0);
          _quat.identity();
          _scale.set(0.001, 0.001, 0.001);
        }
        _mat4.compose(_pos, _quat, _scale);
        smokeInst.setMatrixAt(i, _mat4);
      }
      smokeInst.instanceMatrix.needsUpdate = true;

      // Líneas de lluvia / velocidad en torno a la cámara
      for (let i = 0; i < streakCount; i++) {
        const st = streakOffsets[i];
        st.z += st.speed * (0.35 + speedStretch * 1.35) * dt;
        if (st.z > 32) {
          st.z = -46;
        }
        _pos.set(cameraPos.x + st.x, st.y, cameraPos.z + st.z);
        _quat.identity();
        _scale.set(1, 1, 0.4 + speedStretch * 1.6);
        _mat4.compose(_pos, _quat, _scale);
        streakInst.setMatrixAt(i, _mat4);
      }
      streakInst.instanceMatrix.needsUpdate = true;
    },
  };
}
