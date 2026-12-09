import * as THREE from 'three';
import { OnlineHQModuleId } from '../types';

export interface OnlineHQTarget {
  id: OnlineHQModuleId;
  group: THREE.Group;
  center: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  spinner?: THREE.Object3D;
  flap?: THREE.Object3D;
}

export interface OnlineHQCampusBuild {
  root: THREE.Group;
  buildings: Record<OnlineHQModuleId, OnlineHQTarget>;
  hitMeshes: THREE.Object3D[];
}

function makeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

function createPixelPavementTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, 128, 128);

  // Grano micro-pixelado en losas de hormigón
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const n = ((x * 37 + y * 91) % 23) - 11;
      const v = Math.max(18, Math.min(48, 28 + n));
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Juntas de dilatación
  ctx.strokeStyle = 'rgba(0, 220, 227, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, 64, 64);
  ctx.strokeRect(64, 64, 64, 64);
  return makeTex(c, 8, 8);
}

function createFacadePixelTexture(accentHex: string, zoneTag: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#131823';
  ctx.fillRect(0, 0, 256, 256);

  // Micro-paneles remachados y texturizado pixelado
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const tone = ((x / 8 + y / 8) % 2 === 0) ? '#1a2130' : '#141a26';
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 7, 7);
    }
  }

  // Rejillas de ventilación pixeladas en franja inferior
  for (let x = 14; x < 242; x += 12) {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(x, 198, 8, 42);
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x + 2, 204, 4, 30);
    ctx.globalAlpha = 1;
  }

  // Ventanas de telemetría iluminadas (cuadrícula de píxeles)
  for (let row = 0; row < 3; row++) {
    const wy = 78 + row * 34;
    for (let col = 0; col < 6; col++) {
      const wx = 18 + col * 38;
      ctx.fillStyle = '#07131e';
      ctx.fillRect(wx, wy, 28, 22);
      ctx.fillStyle = (row + col) % 3 === 0 ? accentHex : '#38bdf8';
      ctx.globalAlpha = (row + col) % 2 === 0 ? 0.78 : 0.36;
      ctx.fillRect(wx + 3, wy + 3, 22, 16);
      // Píxeles internos de datos
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.6;
      ctx.fillRect(wx + 6, wy + 7, 10, 2);
      ctx.fillRect(wx + 6, wy + 12, 16, 2);
      ctx.globalAlpha = 1;
    }
  }

  // Marquesina LED superior con el nombre de la instalación
  ctx.fillStyle = '#090c14';
  ctx.fillRect(14, 16, 228, 42);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 18, 224, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(zoneTag, 128, 38);

  return makeTex(c, 1, 1);
}

function createSolarRoofPixelTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 6; y < 122; y += 14) {
    for (let x = 6; x < 122; x += 14) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, 12, 12);
      ctx.fillStyle = '#0284c7';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x + 2, y + 2, 8, 8);
      ctx.globalAlpha = 1;
    }
  }
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 122, 122);
  return makeTex(c, 1, 1);
}

function createHoneycombPixelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 2; y < 64; y += 6) {
    for (let x = 2; x < 64; x += 6) {
      ctx.fillStyle = '#00dce3';
      ctx.globalAlpha = 0.42;
      ctx.fillRect(x, y, 4, 4);
    }
  }
  ctx.globalAlpha = 1;
  return makeTex(c, 2, 2);
}

export function buildOnlineHQ3DCampus(options: {
  teamColor: string;
  levels: Record<OnlineHQModuleId, number>;
}): OnlineHQCampusBuild {
  const root = new THREE.Group();

  // Suelo exterior boscoso + explanada industrial pixel-texturizada
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x132018, roughness: 0.94 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const pavementTex = createPixelPavementTexture();
  const padMat = new THREE.MeshStandardMaterial({
    map: pavementTex,
    roughness: 0.84,
    metalness: 0.14,
  });
  const campusPad = new THREE.Mesh(new THREE.BoxGeometry(62, 0.18, 44), padMat);
  campusPad.position.y = 0.09;
  campusPad.receiveShadow = true;
  root.add(campusPad);

  // Viales iluminados cian alrededor del helipuerto central
  const laneMat = new THREE.MeshBasicMaterial({ color: 0x00dce3 });
  const roadCrossH = new THREE.Mesh(new THREE.PlaneGeometry(58, 0.24), laneMat);
  roadCrossH.rotation.x = -Math.PI / 2;
  roadCrossH.position.set(0, 0.19, 0);
  root.add(roadCrossH);

  const roadCrossV = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 40), laneMat);
  roadCrossV.rotation.x = -Math.PI / 2;
  roadCrossV.position.set(0, 0.19, 0);
  root.add(roadCrossV);

  // Plataforma central del equipo
  const hubPad = new THREE.Mesh(
    new THREE.CylinderGeometry(4.0, 4.3, 0.22, 32),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 })
  );
  hubPad.position.y = 0.16;
  root.add(hubPad);

  const hubRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.75, 0.09, 10, 48),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(options.teamColor || '#00f7ff'),
      emissive: new THREE.Color(options.teamColor || '#00f7ff'),
      emissiveIntensity: 1.4,
    })
  );
  hubRing.rotation.x = Math.PI / 2;
  hubRing.position.y = 0.28;
  root.add(hubRing);

  const hitMeshes: THREE.Object3D[] = [];
  const registerHit = (id: OnlineHQModuleId, group: THREE.Group, w: number, h: number, d: number) => {
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = h * 0.5;
    hitbox.userData.onlineHqModuleId = id;
    group.add(hitbox);
    hitMeshes.push(hitbox);
  };

  // =========================================================================
  // 1. EDIFICIO MOTOR (Noroeste: x=-16.5, z=-10.5)
  // =========================================================================
  const engGroup = new THREE.Group();
  engGroup.position.set(-16.5, 0.18, -10.5);
  const engH = 3.8 + Math.min(5, options.levels.engine * 0.08);
  const engFacade = new THREE.MeshStandardMaterial({
    map: createFacadePixelTexture('#ef4444', 'MOTOR'),
    roughness: 0.48,
    metalness: 0.42,
  });
  const engRoofMat = new THREE.MeshStandardMaterial({
    map: createSolarRoofPixelTexture('#ef4444'),
    roughness: 0.35,
    metalness: 0.55,
  });
  const engBlock = new THREE.Mesh(new THREE.BoxGeometry(12.2, engH, 8.6), engFacade);
  engBlock.position.y = engH * 0.5;
  engBlock.castShadow = true;
  engBlock.receiveShadow = true;
  engGroup.add(engBlock);

  const engRoof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.4, 9.0), engRoofMat);
  engRoof.position.y = engH + 0.2;
  engGroup.add(engRoof);

  // Chimeneas térmicas torneadas (LatheGeometry) con anillo rojo
  const stackPts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.85, 0),
    new THREE.Vector2(0.75, 1.8),
    new THREE.Vector2(0.55, 2.7),
    new THREE.Vector2(0.62, 3.0),
  ];
  const stackGeo = new THREE.LatheGeometry(stackPts, 18);
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.85 });
  const engGlowMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  [-3.2, 3.2].forEach((sx) => {
    const stack = new THREE.Mesh(stackGeo, stackMat);
    stack.position.set(sx, engH + 0.3, -1.8);
    stack.castShadow = true;
    engGroup.add(stack);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.08, 8, 20), engGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, engH + 2.8, -1.8);
    engGroup.add(ring);
  });
  registerHit('engine', engGroup, 13.2, engH + 4, 9.8);
  root.add(engGroup);

  // =========================================================================
  // 2. TÚNEL AERODINÁMICO (Noreste: x=16.5, z=-10.5)
  // =========================================================================
  const aeroGroup = new THREE.Group();
  aeroGroup.position.set(16.5, 0.18, -10.5);
  const aeroFacade = new THREE.MeshStandardMaterial({
    map: createFacadePixelTexture('#00f7ff', 'AERO'),
    roughness: 0.42,
    metalness: 0.5,
  });
  const honeycombMat = new THREE.MeshStandardMaterial({
    map: createHoneycombPixelTexture(),
    roughness: 0.4,
    metalness: 0.5,
  });

  // Cúpula arqueada mediante ExtrudeGeometry
  const tunnelProfile = new THREE.Shape();
  tunnelProfile.moveTo(-6.2, 0);
  tunnelProfile.lineTo(-6.2, 3.0);
  tunnelProfile.quadraticCurveTo(0, 6.2 + Math.min(2.0, options.levels.aero * 0.04), 6.2, 3.0);
  tunnelProfile.lineTo(6.2, 0);
  tunnelProfile.closePath();

  const tunnelGeo = new THREE.ExtrudeGeometry(tunnelProfile, {
    depth: 9.2,
    bevelEnabled: true,
    bevelSize: 0.14,
    bevelThickness: 0.14,
    bevelSegments: 3,
  });
  tunnelGeo.translate(0, 0, -4.6);
  const tunnelMesh = new THREE.Mesh(tunnelGeo, aeroFacade);
  tunnelMesh.castShadow = true;
  tunnelMesh.receiveShadow = true;
  aeroGroup.add(tunnelMesh);

  // Rejilla frontal honeycomb y turbina rotatoria
  const intake = new THREE.Mesh(new THREE.CircleGeometry(2.3, 28), honeycombMat);
  intake.position.set(0, 2.5, 4.78);
  aeroGroup.add(intake);

  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 2.5, 4.84);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 });
  for (let b = 0; b < 6; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.9, 0.08), bladeMat);
    blade.rotation.z = (b * Math.PI) / 3;
    fanGroup.add(blade);
  }
  aeroGroup.add(fanGroup);
  registerHit('aero', aeroGroup, 13.2, 7.2, 10.2);
  root.add(aeroGroup);

  // =========================================================================
  // 3. ACTUADOR DRS (Centro-Norte / Torre Tecnológica: x=0, z=-15)
  // =========================================================================
  const drsGroup = new THREE.Group();
  drsGroup.position.set(0, 0.18, -15.5);
  const drsH = 5.4 + Math.min(4.2, options.levels.drs * 0.07);
  const drsFacade = new THREE.MeshStandardMaterial({
    map: createFacadePixelTexture('#3b82f6', 'DRS'),
    roughness: 0.35,
    metalness: 0.55,
  });
  const drsTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, drsH, 6.4), drsFacade);
  drsTower.position.y = drsH * 0.5;
  drsTower.castShadow = true;
  drsGroup.add(drsTower);

  // Plano móvil DRS gigante en la azotea
  const drsFlapPivot = new THREE.Group();
  drsFlapPivot.position.set(0, drsH + 1.1, 0);
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 });
  [-1.8, 1.8].forEach((px) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.1, 0.6), pylonMat);
    pylon.position.set(px, drsH + 0.55, 0);
    drsGroup.add(pylon);
  });
  const flapWing = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.18, 1.2),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.25,
    })
  );
  drsFlapPivot.add(flapWing);
  drsGroup.add(drsFlapPivot);
  registerHit('drs', drsGroup, 8.2, drsH + 2.5, 7.4);
  root.add(drsGroup);

  // =========================================================================
  // 4. TALLER DE CHASIS (Suroeste: x=-16.5, z=11)
  // =========================================================================
  const chsGroup = new THREE.Group();
  chsGroup.position.set(-16.5, 0.18, 11);
  const chsH = 3.5 + Math.min(3.5, options.levels.chassis * 0.06);
  const chsFacade = new THREE.MeshStandardMaterial({
    map: createFacadePixelTexture('#10b981', 'CHASIS'),
    roughness: 0.45,
    metalness: 0.45,
  });
  const chsRoofMat = new THREE.MeshStandardMaterial({
    map: createSolarRoofPixelTexture('#10b981'),
    roughness: 0.35,
  });

  const chsMain = new THREE.Mesh(new THREE.BoxGeometry(13.0, chsH, 8.8), chsFacade);
  chsMain.position.y = chsH * 0.5;
  chsMain.castShadow = true;
  chsGroup.add(chsMain);

  const chsRoof = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.38, 9.2), chsRoofMat);
  chsRoof.position.y = chsH + 0.18;
  chsGroup.add(chsRoof);

  // Pórtico grúa verde exterior de carbono
  const craneMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.85,
  });
  const craneBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.32, 0.42), craneMat);
  craneBeam.position.set(0, chsH + 1.2, 2.2);
  chsGroup.add(craneBeam);
  registerHit('chassis', chsGroup, 14, chsH + 2.5, 9.8);
  root.add(chsGroup);

  // =========================================================================
  // 5. CENTRO DE MERCADO & SCOUTING (Sureste: x=16.5, z=11)
  // =========================================================================
  const mktGroup = new THREE.Group();
  mktGroup.position.set(16.5, 0.18, 11);
  const mktH = 4.5 + Math.min(5, options.levels.market * 0.08);
  const mktFacade = new THREE.MeshStandardMaterial({
    map: createFacadePixelTexture('#f59e0b', 'MERCADO'),
    roughness: 0.38,
    metalness: 0.5,
  });

  const mktBase = new THREE.Mesh(new THREE.BoxGeometry(11.4, mktH, 8.8), mktFacade);
  mktBase.position.y = mktH * 0.5;
  mktBase.castShadow = true;
  mktGroup.add(mktBase);

  // Cúpula acristalada de observación + antena parabólica giratoria
  const atriumGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.1, 1.8, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2b3a,
      roughness: 0.1,
      metalness: 0.3,
      clearcoat: 1.0,
    })
  );
  atriumGlass.position.y = mktH + 0.9;
  mktGroup.add(atriumGlass);

  const radarPivot = new THREE.Group();
  radarPivot.position.set(0, mktH + 2.3, 0);
  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 0.8, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.85, roughness: 0.2, side: THREE.DoubleSide })
  );
  dish.rotation.x = Math.PI * 0.62;
  radarPivot.add(dish);
  mktGroup.add(radarPivot);

  registerHit('market', mktGroup, 12.6, mktH + 4, 9.8);
  root.add(mktGroup);

  // Arboleda estilizada perimetral
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
  const treeCoords: [number, number][] = [
    [-34, -24], [-35, -6], [-34, 14], [-22, 26], [0, 27],
    [22, 26], [35, 14], [35, -8], [33, -24], [-10, -28], [12, -28],
  ];
  treeCoords.forEach(([tx, tz]) => {
    const t = new THREE.Group();
    t.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.9, 8), trunkMat);
    trunk.position.y = 0.95;
    t.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.4, 9), leafMat);
    crown.position.y = 3.5;
    crown.castShadow = true;
    t.add(crown);
    root.add(t);
  });

  const buildings: Record<OnlineHQModuleId, OnlineHQTarget> = {
    engine: {
      id: 'engine',
      group: engGroup,
      center: new THREE.Vector3(-16.5, 2.5, -10.5),
      cameraOffset: new THREE.Vector3(-16.5, 13.5, 6.5),
    },
    aero: {
      id: 'aero',
      group: aeroGroup,
      center: new THREE.Vector3(16.5, 2.5, -10.5),
      cameraOffset: new THREE.Vector3(16.5, 13.5, 6.5),
      spinner: fanGroup,
    },
    drs: {
      id: 'drs',
      group: drsGroup,
      center: new THREE.Vector3(0, 3.5, -15.5),
      cameraOffset: new THREE.Vector3(0, 14.5, 4.0),
      flap: drsFlapPivot,
    },
    chassis: {
      id: 'chassis',
      group: chsGroup,
      center: new THREE.Vector3(-16.5, 2.5, 11),
      cameraOffset: new THREE.Vector3(-16.5, 13.5, 27),
    },
    market: {
      id: 'market',
      group: mktGroup,
      center: new THREE.Vector3(16.5, 3.0, 11),
      cameraOffset: new THREE.Vector3(16.5, 14.5, 27),
      spinner: radarPivot,
    },
  };

  return { root, buildings, hitMeshes };
}
