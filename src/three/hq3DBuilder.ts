import * as THREE from 'three';
import { CarLivery, DisciplineId, HQBuildingId } from '../types';
import { buildVehicleByDiscipline } from './vehicleBuilders';

export interface HQBuildingTarget {
  id: HQBuildingId;
  group: THREE.Group;
  center: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  accentMeshes: THREE.Mesh[];
  spinner?: THREE.Object3D;
}

export interface HQCampusBuild {
  root: THREE.Group;
  buildings: Record<HQBuildingId, HQBuildingTarget>;
  hitMeshes: THREE.Object3D[];
  animatedSpinners: THREE.Object3D[];
  drsFlapPivot?: THREE.Object3D;
}

function configureTex(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  tex.anisotropy = options.anisotropy ?? 4;
  return tex;
}

function createAsphaltTextures(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, 256, 256);

  // Grano mineral realista de asfalto
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 256) * 19) % 256;
    const v = 28 + ((i * 29) % 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Juntas sutiles de asfaltado
  ctx.strokeStyle = 'rgba(12, 14, 18, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, 256, 256);

  const albedo = configureTex(c, { srgb: true, repeatX: 14, repeatY: 10, anisotropy: maxAniso });
  const bump = configureTex(c, { srgb: false, repeatX: 14, repeatY: 10, anisotropy: maxAniso });
  return { albedo, bump };
}

function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Franjas naturales de césped cuidado tipo campus británico de F1
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#273c29' : '#2c442e';
    ctx.fillRect(x, 0, 32, 256);
  }
  for (let i = 0; i < 4200; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const g = 50 + (i % 28);
    ctx.fillStyle = `rgba(${g - 16},${g + 12},${g - 18},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  return configureTex(c, { srgb: true, repeatX: 18, repeatY: 18, anisotropy: maxAniso });
}

function createCladdingTextures(
  baseHex: string,
  ribHex: string,
  maxAniso: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Paneles compuestos de fachada con juntas y micro-remaches
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = ribHex;
    ctx.fillRect(0, y, 256, 2);
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(x + 2, y + 3, 60, 27);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, y, 2, 32);
    }
  }
  const map = configureTex(c, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAniso });

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#383838';
  for (let y = 0; y < 256; y += 32) bctx.fillRect(0, y, 256, 3);
  for (let x = 0; x < 256; x += 64) bctx.fillRect(x, 0, 3, 256);
  const bumpMap = configureTex(b, { srgb: false, repeatX: 2, repeatY: 1, anisotropy: maxAniso });

  return { map, bumpMap };
}

function createCurtainWallTexture(warmTint: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#0f2334');
  grad.addColorStop(0.55, '#193549');
  grad.addColorStop(1, '#263d4d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Reflejos cálidos de oficina/taller interior
  for (let col = 0; col < 6; col++) {
    const x = 10 + col * 41;
    ctx.fillStyle = warmTint;
    ctx.globalAlpha = col % 2 === 0 ? 0.34 : 0.18;
    ctx.fillRect(x, 42, 30, 72);
    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = 0.22;
    ctx.fillRect(x + 4, 16, 22, 6);
  }
  ctx.globalAlpha = 1;

  // Montantes verticales y travesaños de aluminio oscuro
  ctx.fillStyle = '#181e29';
  for (let x = 0; x <= 256; x += 42) ctx.fillRect(x, 0, 4, 128);
  ctx.fillRect(0, 62, 256, 4);
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 123, 256, 5);

  return configureTex(c, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAniso });
}

function createSolarTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c1b36';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  return configureTex(c, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAniso });
}

function createSignTexture(title: string, sub: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111622';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 14, 96);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 34, 38);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px monospace';
  ctx.fillText(sub, 34, 72);
  return configureTex(c, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAniso });
}

function createGarageDoorTexture(bayLabel: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d3544';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#1f2530';
    ctx.fillRect(0, y, 128, 3);
  }
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 118, 128, 10);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(bayLabel, 64, 52);
  return configureTex(c, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAniso });
}

function createHelipadTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(88, 72, 18, 112);
  ctx.fillRect(150, 72, 18, 112);
  ctx.fillRect(106, 119, 44, 18);

  return configureTex(c, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAniso });
}

function buildRealisticHauler(livery: CarLivery): THREE.Group {
  const hauler = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor || '#00dce3'),
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.accentColor || '#e00600'),
    roughness: 0.35,
    metalness: 0.35,
  });
  const cabMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.8,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091824,
    roughness: 0.08,
    metalness: 0.8,
    clearcoat: 1.0,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.22 });

  // Semirremolque de competición (5.4m x 1.75m x 1.65m)
  const trailer = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.72, 5.2), bodyMat);
  trailer.position.set(0, 1.18, -0.7);
  trailer.castShadow = true;
  trailer.receiveShadow = true;
  hauler.add(trailer);

  // Franja inferior decorativa
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 5.22), trimMat);
  stripe.position.set(0, 0.65, -0.7);
  hauler.add(stripe);

  // Cabina tractora
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.48, 1.55), cabMat);
  cab.position.set(0, 1.04, 2.85);
  cab.castShadow = true;
  hauler.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 0.08), glassMat);
  windshield.position.set(0, 1.32, 3.63);
  hauler.add(windshield);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.42, 0.08), rubberMat);
  grille.position.set(0, 0.68, 3.63);
  hauler.add(grille);

  // 6 ejes de ruedas reales
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12);
  rimGeo.rotateZ(Math.PI / 2);

  [-2.6, -1.8, 1.6, 2.9].forEach((wz) => {
    [-0.78, 0.78].forEach((wx) => {
      const tyre = new THREE.Mesh(wheelGeo, rubberMat);
      tyre.position.set(wx, 0.32, wz);
      tyre.castShadow = true;
      hauler.add(tyre);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, 0.32, wz);
      hauler.add(rim);
    });
  });

  return hauler;
}

export function buildHQ3DCampus(options: {
  teamColor: string;
  teamName?: string;
  livery?: CarLivery;
  discipline?: DisciplineId;
  tyresUnlocked: boolean;
  avgPartHealth: number;
  maxAnisotropy?: number;
  levels: {
    engine: number;
    battery: number;
    drs: number;
    frontWing: number;
    rearWing: number;
    reliability: number;
    tyres: number;
  };
}): HQCampusBuild {
  const maxAniso = options.maxAnisotropy ?? 4;
  const root = new THREE.Group();
  const animatedSpinners: THREE.Object3D[] = [];

  const livery: CarLivery = options.livery ?? {
    primaryColor: options.teamColor || '#00dce3',
    secondaryColor: '#121622',
    accentColor: '#e00600',
    number: '27',
    finish: 'brillo',
  };

  // =========================================================================
  // 0. TERRENO NATURAL, COLINAS PERIMETRALES Y PAVIMENTO TEXTURIZADO
  // =========================================================================
  const grassTex = createGrassTexture(maxAniso);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  root.add(terrain);

  // Colinas naturales en el perímetro exterior (sin bordes cortados al vacío)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x223624, roughness: 0.95 });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const dist = 62 + (i % 3) * 14;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(18 + (i % 4) * 5, 18, 12), hillMat);
    hill.scale.set(1.6, 0.32 + (i % 3) * 0.08, 1.3);
    hill.position.set(Math.cos(ang) * dist, -1.2, Math.sin(ang) * dist);
    hill.receiveShadow = true;
    root.add(hill);
  }

  // Explanada principal de asfalto realista con albedo + bump map
  const { albedo: asphaltMap, bump: asphaltBump } = createAsphaltTextures(maxAniso);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.08,
  });
  const campusPad = new THREE.Mesh(new THREE.BoxGeometry(64, 0.16, 46), asphaltMat);
  campusPad.position.set(0, 0.08, 0);
  campusPad.receiveShadow = true;
  root.add(campusPad);

  // Bordillo perimetral de hormigón alrededor de la explanada
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xb8c0cc,
    roughness: 0.78,
    metalness: 0.06,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.82,
    metalness: 0.08,
  });

  // Avenidas internas + pasos de peatones + línea blanca de rodadura
  const roadMarkMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (let x = -28; x <= 28; x += 3.6) {
    if (Math.abs(x) < 6) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.16), roadMarkMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.17, 0);
    root.add(dash);
  }
  for (let z = -18; z <= 18; z += 3.6) {
    if (Math.abs(z) < 6) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.8), roadMarkMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.17, z);
    root.add(dash);
  }

  // Plaza central: Helipuerto "H" + Marquesina de Cristal con Monoplaza del Equipo
  const heliDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.12, 32),
    new THREE.MeshStandardMaterial({
      map: createHelipadTexture(maxAniso),
      roughness: 0.76,
      metalness: 0.12,
    })
  );
  heliDisc.position.set(-4.6, 0.18, 0);
  heliDisc.receiveShadow = true;
  root.add(heliDisc);

  // Podio central de exhibición con el monoplaza real del jugador
  const showPlinth = new THREE.Group();
  showPlinth.position.set(4.8, 0.16, 0);
  const plinthBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.65, 0.24, 32),
    darkConcreteMat
  );
  plinthBase.position.y = 0.12;
  plinthBase.receiveShadow = true;
  showPlinth.add(plinthBase);

  const canopyPillarsMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.2,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
  });
  [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 10), canopyPillarsMat);
    col.position.set(px, 1.2, pz);
    col.castShadow = true;
    showPlinth.add(col);
  });
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 5.2), canopyGlassMat);
  canopyRoof.position.y = 2.45;
  showPlinth.add(canopyRoof);

  const showCar = buildVehicleByDiscipline(options.discipline ?? 'monoplazas', livery);
  showCar.group.scale.setScalar(0.76);
  showCar.group.position.set(0, 0.24, 0);
  showCar.group.rotation.y = Math.PI * 0.25;
  showPlinth.add(showCar.group);
  root.add(showPlinth);

  // Materiales arquitectónicos comunes con variación de roughness y metalness
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd1d8e0,
    roughness: 0.28,
    metalness: 0.84,
  });
  const brushedDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x262d3a,
    roughness: 0.42,
    metalness: 0.68,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x102e42,
    roughness: 0.09,
    metalness: 0.18,
    clearcoat: 1.0,
    reflectivity: 0.9,
    transparent: true,
    opacity: 0.86,
  });

  const makeBeaconMat = (hex: number) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 1.1,
      roughness: 0.28,
    });

  const hitMeshes: THREE.Object3D[] = [];
  const registerHit = (id: HQBuildingId, group: THREE.Group, w: number, h: number, d: number) => {
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = h * 0.5;
    hitbox.userData.hqBuildingId = id;
    group.add(hitbox);
    hitMeshes.push(hitbox);
  };

  // Helper para crear acera de hormigón bajo cada edificio
  const addBuildingPlinth = (group: THREE.Group, w: number, d: number) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), concreteMat);
    slab.position.y = 0.09;
    slab.receiveShadow = true;
    group.add(slab);
  };

  // =========================================================================
  // 1. EDIFICIO MOTOR (Noroeste: x=-17.5, z=-11)
  // =========================================================================
  const engineGroup = new THREE.Group();
  engineGroup.position.set(-17.5, 0.16, -11);
  addBuildingPlinth(engineGroup, 14.5, 11.0);
  const engH = 4.0 + options.levels.engine * 0.36;
  const engClad = createCladdingTextures('#2b323d', '#191e26', maxAniso);
  const engWallMat = new THREE.MeshStandardMaterial({
    map: engClad.map,
    bumpMap: engClad.bumpMap,
    bumpScale: 0.05,
    roughness: 0.52,
    metalness: 0.45,
  });

  const engBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, engH, 8.8), engWallMat);
  engBase.position.y = 0.18 + engH * 0.5;
  engBase.castShadow = true;
  engBase.receiveShadow = true;
  engineGroup.add(engBase);

  // Cornisa metálica volada en cubierta
  const engRoof = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.42, 9.6), steelMat);
  engRoof.position.y = 0.18 + engH + 0.21;
  engRoof.castShadow = true;
  engineGroup.add(engRoof);

  // Muro cortina acristalado frontal con vistas cálidas de banco de pruebas
  const engCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 2.4),
    new THREE.MeshPhysicalMaterial({
      map: createCurtainWallTexture('#f97316', maxAniso),
      roughness: 0.12,
      metalness: 0.25,
      clearcoat: 1.0,
    })
  );
  engCurtain.position.set(0, 1.65, 4.43);
  engineGroup.add(engCurtain);

  // Marquesina frontal de entrada con pilares de acero
  const engAwning = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 1.8), brushedDarkSteel);
  engAwning.position.set(0, 3.05, 5.15);
  engAwning.castShadow = true;
  engineGroup.add(engAwning);
  [-4.2, 4.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.9, 10), steelMat);
    post.position.set(px, 1.6, 5.9);
    post.castShadow = true;
    engineGroup.add(post);
  });

  // Cartel arquitectónico realista
  const engSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.2),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('MOTOR & DYNO V6', 'CELDA TÉRMICA · COMBUSTIÓN', '#ef4444', maxAniso),
      roughness: 0.35,
    })
  );
  engSign.position.set(0, engH - 0.55, 4.43);
  engineGroup.add(engSign);

  // 3 Chimeneas industriales torneadas (LatheGeometry) + 2 extractores giratorios
  const stackPts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.75, 0),
    new THREE.Vector2(0.62, 1.9),
    new THREE.Vector2(0.46, 2.9),
    new THREE.Vector2(0.52, 3.2),
  ];
  const stackGeo = new THREE.LatheGeometry(stackPts, 20);
  const stackRingMat = makeBeaconMat(0xef4444);
  for (let i = -1; i <= 1; i++) {
    const stack = new THREE.Mesh(stackGeo, steelMat);
    stack.position.set(i * 3.1, engH + 0.5, -1.9);
    stack.castShadow = true;
    engineGroup.add(stack);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.05, 8, 20), stackRingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(i * 3.1, engH + 3.45, -1.9);
    engineGroup.add(collar);
  }

  // Unidades enfriadoras en azotea con hélices rotatorias
  [-2.8, 2.8].forEach((cx) => {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 2.0), brushedDarkSteel);
    hvac.position.set(cx, engH + 0.9, 1.7);
    hvac.castShadow = true;
    engineGroup.add(hvac);

    const rotor = new THREE.Group();
    rotor.position.set(cx, engH + 1.32, 1.7);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.22), steelMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 1.5), steelMat);
    rotor.add(b1, b2);
    engineGroup.add(rotor);
    animatedSpinners.push(rotor);
  });

  registerHit('engine', engineGroup, 14.5, engH + 4.5, 11.5);
  root.add(engineGroup);

  // =========================================================================
  // 2. EDIFICIO TECNOLOGÍA (BATERÍA + DRS por separado) (Noreste: x=17.5, z=-11)
  // =========================================================================
  const techGroup = new THREE.Group();
  techGroup.position.set(17.5, 0.16, -11);
  addBuildingPlinth(techGroup, 15.6, 11.0);
  const techClad = createCladdingTextures('#dce3ec', '#94a3b8', maxAniso);
  const techWallMat = new THREE.MeshStandardMaterial({
    map: techClad.map,
    bumpMap: techClad.bumpMap,
    bumpScale: 0.04,
    roughness: 0.44,
    metalness: 0.32,
  });

  // Ala Oeste: Batería ERS + Paneles Solares Fotovoltaicos
  const batH = 3.5 + options.levels.battery * 0.34;
  const batWing = new THREE.Mesh(new THREE.BoxGeometry(6.0, batH, 8.6), techWallMat);
  batWing.position.set(-3.9, 0.18 + batH * 0.5, 0);
  batWing.castShadow = true;
  batWing.receiveShadow = true;
  techGroup.add(batWing);

  const batSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.95),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('BATERÍA ERS', 'ALMACENAMIENTO MGU-K', '#f59e0b', maxAniso),
      roughness: 0.35,
    })
  );
  batSign.position.set(-3.9, batH - 0.3, 4.33);
  techGroup.add(batSign);

  const solarTex = createSolarTexture(maxAniso);
  const solarMat = new THREE.MeshPhysicalMaterial({
    map: solarTex,
    roughness: 0.14,
    metalness: 0.55,
    clearcoat: 1.0,
  });
  for (let row = -1; row <= 1; row++) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 2.0), solarMat);
    rack.position.set(-3.9, batH + 0.52, row * 2.4);
    rack.rotation.x = 0.24;
    rack.castShadow = true;
    techGroup.add(rack);
  }

  // Ala Este: Actuador DRS (con perfil aerodinámico biselado + alerón DRS articulado en azotea)
  const drsH = 3.5 + options.levels.drs * 0.34;
  const drsWing = new THREE.Mesh(new THREE.BoxGeometry(6.0, drsH, 8.6), brushedDarkSteel);
  drsWing.position.set(3.9, 0.18 + drsH * 0.5, 0);
  drsWing.castShadow = true;
  drsWing.receiveShadow = true;
  techGroup.add(drsWing);

  const drsCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 2.1),
    new THREE.MeshPhysicalMaterial({
      map: createCurtainWallTexture('#00dce3', maxAniso),
      roughness: 0.12,
      clearcoat: 1.0,
    })
  );
  drsCurtain.position.set(3.9, 1.5, 4.33);
  techGroup.add(drsCurtain);

  const drsSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.95),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('ACTUADOR DRS', 'HIDRÁULICA DE ALERÓN', '#00dce3', maxAniso),
      roughness: 0.35,
    })
  );
  drsSign.position.set(3.9, drsH - 0.3, 4.33);
  techGroup.add(drsSign);

  // Banco DRS real articulado sobre la cubierta del ala derecha
  const drsFlapPivot = new THREE.Group();
  drsFlapPivot.position.set(3.9, drsH + 1.0, 0);
  [-1.3, 1.3].forEach((px) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.4), steelMat);
    pylon.position.set(3.9 + px, drsH + 0.58, 0);
    techGroup.add(pylon);
  });
  const drsMainWing = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.85), steelMat);
  drsMainWing.position.set(3.9, drsH + 0.85, 0);
  techGroup.add(drsMainWing);

  const drsFlap = new THREE.Mesh(
    new THREE.BoxGeometry(3.5, 0.1, 0.5),
    makeBeaconMat(0x00dce3)
  );
  drsFlap.position.set(0, 0.14, -0.2);
  drsFlapPivot.add(drsFlap);
  techGroup.add(drsFlapPivot);

  // Puente elevado de cristal con vigas de acero entre ambas alas independientes
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 3.8), glassMat);
  bridge.position.set(0, 2.5, 0);
  bridge.castShadow = true;
  techGroup.add(bridge);
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 4.0), steelMat);
  bridgeRoof.position.set(0, 3.52, 0);
  techGroup.add(bridgeRoof);

  registerHit('technology', techGroup, 15.6, Math.max(batH, drsH) + 2.5, 11.5);
  root.add(techGroup);

  // =========================================================================
  // 3. EDIFICIO DE ALERONES & TÚNEL DE VIENTO (Suroeste: x=-17.5, z=11)
  // =========================================================================
  const wingsGroup = new THREE.Group();
  wingsGroup.position.set(-17.5, 0.16, 11);
  addBuildingPlinth(wingsGroup, 15.2, 11.4);
  const tunnelH = 3.8 + ((options.levels.frontWing + options.levels.rearWing) / 2) * 0.3;

  // Conducto real del Túnel de Viento torneado (campana + plenum + difusor)
  const ductPts = [
    new THREE.Vector2(3.15, -5.8),
    new THREE.Vector2(2.45, -4.4),
    new THREE.Vector2(2.45, 2.6),
    new THREE.Vector2(2.85, 5.4),
    new THREE.Vector2(2.95, 5.8),
  ];
  const ductGeo = new THREE.LatheGeometry(ductPts, 28);
  ductGeo.rotateZ(-Math.PI / 2);
  const ductMesh = new THREE.Mesh(ductGeo, steelMat);
  ductMesh.position.set(0, 2.95, -1.6);
  ductMesh.castShadow = true;
  ductMesh.receiveShadow = true;
  wingsGroup.add(ductMesh);

  // Soportes de hormigón que sujetan el conducto cilíndrico al suelo
  [-3.8, 0, 3.8].forEach((cx) => {
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 4.2), darkConcreteMat);
    cradle.position.set(cx, 1.2, -1.6);
    cradle.castShadow = true;
    wingsGroup.add(cradle);
  });

  // Turbina axial multi-aspa dentro de la admisión del túnel (animada)
  const windFan = new THREE.Group();
  windFan.position.set(-5.65, 2.95, -1.6);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), brushedDarkSteel);
  windFan.add(hub);
  for (let b = 0; b < 8; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.34), brushedDarkSteel);
    blade.rotation.x = (b * Math.PI) / 4;
    blade.rotation.y = 0.28;
    windFan.add(blade);
  }
  wingsGroup.add(windFan);
  animatedSpinners.push(windFan);

  // Nave CFD anexa para Alerón Delantero y Trasero con lucernarios sawtooth
  const aeroHall = new THREE.Mesh(new THREE.BoxGeometry(12.8, Math.max(2.6, tunnelH * 0.68), 5.0), engWallMat);
  aeroHall.position.set(0, Math.max(2.6, tunnelH * 0.68) * 0.5 + 0.18, 2.4);
  aeroHall.castShadow = true;
  aeroHall.receiveShadow = true;
  wingsGroup.add(aeroHall);

  const aeroWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 1.7),
    new THREE.MeshPhysicalMaterial({
      map: createCurtainWallTexture('#38bdf8', maxAniso),
      roughness: 0.12,
      clearcoat: 1.0,
    })
  );
  aeroWindow.position.set(0, 1.45, 4.93);
  wingsGroup.add(aeroWindow);

  const aeroSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 0.95),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('TÚNEL AERO CFD', 'DELANTERO Y TRASERO', '#00dce3', maxAniso),
      roughness: 0.35,
    })
  );
  aeroSign.position.set(0, 2.68, 4.93);
  wingsGroup.add(aeroSign);

  registerHit('wings', wingsGroup, 15.2, tunnelH + 3.5, 11.4);
  root.add(wingsGroup);

  // =========================================================================
  // 4. ZONA DE FIABILIDAD (Naves de Inspección, Piezas y Radar) (Sureste: x=17.5, z=11)
  // =========================================================================
  const relGroup = new THREE.Group();
  relGroup.position.set(17.5, 0.16, 11);
  addBuildingPlinth(relGroup, 15.0, 11.0);
  const relColor =
    options.avgPartHealth < 45 ? 0xef4444 : options.avgPartHealth < 75 ? 0xf59e0b : 0x10b981;
  const relBeacon = makeBeaconMat(relColor);
  const relH = 3.6 + options.levels.reliability * 0.36;

  const relMain = new THREE.Mesh(new THREE.BoxGeometry(12.6, relH, 8.2), techWallMat);
  relMain.position.y = 0.18 + relH * 0.5;
  relMain.castShadow = true;
  relMain.receiveShadow = true;
  relGroup.add(relMain);

  const relRoof = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.35, 8.6), brushedDarkSteel);
  relRoof.position.y = 0.18 + relH + 0.17;
  relGroup.add(relRoof);

  // 3 Bahías industriales seccionales reales orientadas hacia la avenida sur-central
  for (let b = -1; b <= 1; b++) {
    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 2.5),
      new THREE.MeshStandardMaterial({
        map: createGarageDoorTexture(`0${b + 2}`, maxAniso),
        roughness: 0.45,
        metalness: 0.4,
      })
    );
    door.position.set(b * 3.7, 1.44, -4.13);
    door.rotation.y = Math.PI;
    relGroup.add(door);
  }

  const relSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 0.95),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('CENTRO FIABILIDAD', 'INSPECCIÓN NDT Y PIEZAS', options.avgPartHealth < 45 ? '#ef4444' : '#10b981', maxAniso),
      roughness: 0.35,
    })
  );
  relSign.position.set(0, relH - 0.32, -4.13);
  relSign.rotation.y = Math.PI;
  relGroup.add(relSign);

  // Torre de radar/telemetría giratoria con baliza de estado de piezas
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.8, 12), steelMat);
  mast.position.set(3.8, relH + 2.1, 1.6);
  mast.castShadow = true;
  relGroup.add(mast);

  const radarGroup = new THREE.Group();
  radarGroup.position.set(3.8, relH + 3.9, 1.6);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 18, 1, true), steelMat);
  dish.rotation.x = Math.PI * 0.55;
  radarGroup.add(dish);
  const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), relBeacon);
  tipBeacon.position.y = 0.6;
  radarGroup.add(tipBeacon);
  relGroup.add(radarGroup);

  // Cajas de transporte de recambios en la zona exterior de carga
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.3 });
  [-4.6, -3.2].forEach((cx) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 1.4), crateMat);
    crate.position.set(cx, 0.65, 4.9);
    crate.castShadow = true;
    relGroup.add(crate);
  });

  registerHit('reliability', relGroup, 15.0, relH + 4.8, 11.2);
  root.add(relGroup);

  // =========================================================================
  // 5. EDIFICIO DE NEUMÁTICOS (Norte Central: x=0, z=-16)
  // =========================================================================
  const tyreGroup = new THREE.Group();
  tyreGroup.position.set(0, 0.16, -16);
  addBuildingPlinth(tyreGroup, 15.6, 11.6);

  const factoryMat = options.tyresUnlocked
    ? techWallMat
    : new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.85, metalness: 0.15 });

  // Cúpula geodésica / nave circular torneada de vulcanización
  const domePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(5.1, 0),
    new THREE.Vector2(5.0, 2.8),
    new THREE.Vector2(4.6, 3.3),
    new THREE.Vector2(3.6, 4.9),
    new THREE.Vector2(1.8, 5.75),
    new THREE.Vector2(0, 5.95),
  ];
  const domeGeo = new THREE.LatheGeometry(domePts, 28);
  const domeMesh = new THREE.Mesh(domeGeo, factoryMat);
  domeMesh.position.y = 0.18;
  domeMesh.castShadow = true;
  domeMesh.receiveShadow = true;
  tyreGroup.add(domeMesh);

  // Anillo acristalado clerestory alrededor del tambor
  const clerestory = new THREE.Mesh(
    new THREE.CylinderGeometry(4.92, 4.92, 0.72, 28),
    options.tyresUnlocked ? glassMat : brushedDarkSteel
  );
  clerestory.position.y = 3.15;
  tyreGroup.add(clerestory);

  // Silos de polímero y caucho conectados por puente de tuberías de acero
  [-6.1, 6.1].forEach((sx) => {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 4.6, 20), steelMat);
    silo.position.set(sx, 2.48, 0);
    silo.castShadow = true;
    tyreGroup.add(silo);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.6, 10), brushedDarkSteel);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(sx * 0.72, 3.8, 0);
    tyreGroup.add(pipe);
  });

  if (!options.tyresUnlocked) {
    // Valla realista de obra / acceso restringido mientras está bloqueado
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 0.16), barrierMat);
    bar.position.set(0, 0.65, 5.5);
    tyreGroup.add(bar);
  } else {
    const tyreSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 0.9),
      new THREE.MeshStandardMaterial({
        map: createSignTexture('PLANTA NEUMÁTICOS', 'COMPUESTOS Y VULCANIZACIÓN', '#00dce3', maxAniso),
        roughness: 0.35,
      })
    );
    tyreSign.position.set(0, 1.5, 5.15);
    tyreGroup.add(tyreSign);
  }

  registerHit('tyres', tyreGroup, 15.6, 7.2, 11.6);
  root.add(tyreGroup);

  // =========================================================================
  // 6. TRANSPORTE PADDOCK, FAROLAS Y BOSQUE PERIMETRAL REALISTA
  // =========================================================================
  const hauler1 = buildRealisticHauler(livery);
  hauler1.position.set(-26.8, 0.16, -2.5);
  root.add(hauler1);

  const hauler2 = buildRealisticHauler(livery);
  hauler2.position.set(26.8, 0.16, -2.5);
  hauler2.rotation.y = Math.PI;
  root.add(hauler2);

  // Farolas urbanas realistas del campus a lo largo de la avenida principal
  const poleCoords: [number, number][] = [
    [-19, 2.8], [-9.5, 2.8], [9.5, 2.8], [19, 2.8],
    [-19, -2.8], [-9.5, -2.8], [9.5, -2.8], [19, -2.8],
  ];
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.9,
  });
  poleCoords.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 8), brushedDarkSteel);
    pole.position.set(lx, 2.06, lz);
    pole.castShadow = true;
    root.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.7), brushedDarkSteel);
    arm.position.set(lx, 3.92, lz + (lz > 0 ? -0.3 : 0.3));
    root.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.42), lampHeadMat);
    bulb.position.set(lx, 3.86, lz + (lz > 0 ? -0.52 : 0.52));
    root.add(bulb);
  });

  // Arboleda natural multi-especie alrededor de todo el campus (InstancedMesh con setColorAt)
  const treeCount = 68;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.6, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });
  const crownGeo = new THREE.DodecahedronGeometry(1.6, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + (i % 5) * 0.03;
    const ring = i % 3;
    const rx = 38 + ring * 8.5 + (i % 4) * 2.2;
    const rz = 29 + ring * 7.5 + ((i * 2) % 4) * 2.0;
    const px = Math.cos(ang) * rx;
    const pz = Math.sin(ang) * rz;
    const sc = 0.85 + (i % 5) * 0.16;

    dummy.position.set(px, 0.8 * sc, pz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 2.55 * sc, pz);
    dummy.scale.set(sc * (0.95 + (i % 2) * 0.2), sc * (1.15 + (i % 3) * 0.18), sc * 0.95);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.32 + (i % 4) * 0.02, 0.36, 0.22 + (i % 3) * 0.04);
    crowns.setColorAt(i, tint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  root.add(trunks, crowns);

  const buildings: Record<HQBuildingId, HQBuildingTarget> = {
    engine: {
      id: 'engine',
      group: engineGroup,
      center: new THREE.Vector3(-17.5, 2.4, -11),
      cameraOffset: new THREE.Vector3(-17.5, 13.5, 7.5),
      accentMeshes: [],
    },
    technology: {
      id: 'technology',
      group: techGroup,
      center: new THREE.Vector3(17.5, 2.4, -11),
      cameraOffset: new THREE.Vector3(17.5, 13.5, 7.5),
      accentMeshes: [],
    },
    wings: {
      id: 'wings',
      group: wingsGroup,
      center: new THREE.Vector3(-17.5, 2.4, 11),
      cameraOffset: new THREE.Vector3(-17.5, 12.5, 28.5),
      accentMeshes: [],
    },
    reliability: {
      id: 'reliability',
      group: relGroup,
      center: new THREE.Vector3(17.5, 2.4, 11),
      cameraOffset: new THREE.Vector3(17.5, 13.5, 28.5),
      accentMeshes: [],
      spinner: radarGroup,
    },
    tyres: {
      id: 'tyres',
      group: tyreGroup,
      center: new THREE.Vector3(0, 2.4, -16),
      cameraOffset: new THREE.Vector3(0, 13.5, 3.0),
      accentMeshes: [],
    },
  };

  return { root, buildings, hitMeshes, animatedSpinners, drsFlapPivot };
}
