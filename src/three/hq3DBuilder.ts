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
  update: (dt: number, elapsed: number, isNight: boolean) => void;
}

const _trafficDummy = new THREE.Object3D();
const _headDummy = new THREE.Object3D();
const _tailDummy = new THREE.Object3D();
const _smokeDummy = new THREE.Object3D();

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

function createAsphaltTextures(maxAniso: number, rx = 14, ry = 10) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#242832';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 256) * 19) % 256;
    const v = 26 + ((i * 29) % 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(12, 14, 18, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, 256, 256);

  const albedo = configureTex(c, { srgb: true, repeatX: rx, repeatY: ry, anisotropy: maxAniso });
  const bump = configureTex(c, { srgb: false, repeatX: rx, repeatY: ry, anisotropy: maxAniso });
  return { albedo, bump };
}

function createIndustrialGroundTextures(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Terreno árido de polígono industrial en medio de la nada (grava, tierra compactada y polvo)
  ctx.fillStyle = '#3d372e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 8200; i++) {
    const x = (i * 59) % 256;
    const y = (i * 113 + Math.floor(i / 256) * 17) % 256;
    const base = 46 + ((i * 31) % 26);
    ctx.fillStyle = `rgba(${base + 14},${base + 8},${base - 2},0.52)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Huellas tenues de rodadura y parches secos
  ctx.fillStyle = 'rgba(28, 25, 22, 0.22)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 47) % 256, (i * 83) % 256, 18 + (i % 4) * 8, 7 + (i % 3) * 4, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = configureTex(c, { srgb: true, repeatX: 26, repeatY: 26, anisotropy: maxAniso });
  const bumpMap = configureTex(c, { srgb: false, repeatX: 26, repeatY: 26, anisotropy: maxAniso });
  return { map, bumpMap };
}

function createHazardStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#18181b';
  for (let x = -32; x < 160; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 0);
    ctx.lineTo(x - 4, 32);
    ctx.lineTo(x - 16, 32);
    ctx.closePath();
    ctx.fill();
  }
  return configureTex(c, { srgb: true, repeatX: 6, repeatY: 1, anisotropy: maxAniso });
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
  grad.addColorStop(0, '#0d1d2d');
  grad.addColorStop(0.55, '#152e42');
  grad.addColorStop(1, '#1e3646');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Ventanales interiores con despachos iluminados (se encienden fuerte de noche vía emissiveMap)
  for (let col = 0; col < 6; col++) {
    const x = 10 + col * 41;
    ctx.fillStyle = warmTint;
    ctx.globalAlpha = col % 2 === 0 ? 0.72 : 0.48;
    ctx.fillRect(x, 42, 30, 72);
    ctx.fillStyle = '#fef3c7';
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x + 4, 16, 22, 8);
    // Siluetas sutiles de estaciones de trabajo / monitores
    ctx.fillStyle = '#0f172a';
    ctx.globalAlpha = 0.38;
    ctx.fillRect(x + 5, 92, 20, 20);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#141923';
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

  const trailer = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.72, 5.2), bodyMat);
  trailer.position.set(0, 1.18, -0.7);
  trailer.castShadow = true;
  trailer.receiveShadow = true;
  hauler.add(trailer);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 5.22), trimMat);
  stripe.position.set(0, 0.65, -0.7);
  hauler.add(stripe);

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

function buildConstructionTruck(variant: 'dump' | 'crane'): THREE.Group {
  const truck = new THREE.Group();
  const yellowMat = new THREE.MeshPhysicalMaterial({
    color: 0xeab308,
    roughness: 0.35,
    metalness: 0.28,
    clearcoat: 0.45,
  });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.65, metalness: 0.55 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.48 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2536,
    roughness: 0.08,
    metalness: 0.7,
    clearcoat: 1.0,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.92 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.4,
  });

  // Bastidor largo
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 5.4), chassisMat);
  frame.position.set(0, 0.44, 0);
  frame.castShadow = true;
  truck.add(frame);

  // Cabina industrial adelantada
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.48, 1.55), yellowMat);
  cab.position.set(0, 1.24, 1.9);
  cab.castShadow = true;
  truck.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.58, 0.08), glassMat);
  windshield.position.set(0, 1.48, 2.68);
  truck.add(windshield);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 10), beaconMat);
  beacon.position.set(0, 2.05, 1.9);
  truck.add(beacon);

  if (variant === 'dump') {
    // Volquete de obra basculado ligeramente con carga de grava
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.02, 3.35), yellowMat);
    bed.position.set(0, 1.26, -0.78);
    bed.rotation.x = 0.08;
    bed.castShadow = true;
    truck.add(bed);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 0.65), yellowMat);
    visor.position.set(0, 1.88, 0.95);
    truck.add(visor);

    const gravel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 1.2, 0.48, 7),
      new THREE.MeshStandardMaterial({ color: 0x6b6154, roughness: 0.96 })
    );
    gravel.scale.set(0.95, 1, 1.75);
    gravel.position.set(0, 1.72, -0.82);
    truck.add(gravel);
  } else {
    // Plataforma con pluma grúa hidráulica y vigas/tuberías cargadas
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.18, 3.65), bedMat);
    deck.position.set(0, 0.68, -0.85);
    deck.castShadow = true;
    truck.add(deck);

    const boomBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.15, 10), yellowMat);
    boomBase.position.set(0, 1.25, 0.55);
    truck.add(boomBase);

    const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 2.65), yellowMat);
    boomArm.position.set(0, 2.15, -0.45);
    boomArm.rotation.x = -0.34;
    boomArm.castShadow = true;
    truck.add(boomArm);

    [-0.36, 0.36].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.0, 10), steelMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 0.95, -1.05);
      pipe.castShadow = true;
      truck.add(pipe);
    });
  }

  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10);
  rimGeo.rotateZ(Math.PI / 2);

  [-1.95, -1.05, 1.75].forEach((wz) => {
    [-0.82, 0.82].forEach((wx) => {
      const tyre = new THREE.Mesh(wheelGeo, rubberMat);
      tyre.position.set(wx, 0.36, wz);
      tyre.castShadow = true;
      truck.add(tyre);

      const rim = new THREE.Mesh(rimGeo, steelMat);
      rim.position.set(wx, 0.36, wz);
      truck.add(rim);
    });
  });

  return truck;
}

export function buildHQ3DCampus(options: {
  teamColor: string;
  teamName?: string;
  livery?: CarLivery;
  discipline?: DisciplineId;
  seriesTierIndex?: number;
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

  // Colecciones dinámicas para iluminación día/noche, humos de trabajo y tráfico de carretera
  const nightWindowMats: THREE.MeshPhysicalMaterial[] = [];
  const warmWindowMats: THREE.MeshStandardMaterial[] = [];
  const streetLampMats: THREE.MeshStandardMaterial[] = [];
  const signLightMats: THREE.MeshStandardMaterial[] = [];

  // =========================================================================
  // 0. POLÍGONO INDUSTRIAL EN MEDIO DE LA NADA (TERRENO ÁRIDO Y RELIEVE LEJANO)
  // =========================================================================
  const groundTex = createIndustrialGroundTextures(maxAniso);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex.map,
    bumpMap: groundTex.bumpMap,
    bumpScale: 0.07,
    roughness: 0.96,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  root.add(terrain);

  // Crestas rocosas áridas muy lejanas en el horizonte (sin nubes verdes)
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x38322a, roughness: 0.96 });
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + 0.18;
    const dist = 108 + (i % 3) * 18;
    const mesa = new THREE.Mesh(
      new THREE.CylinderGeometry(8 + (i % 3) * 3, 18 + (i % 4) * 4, 7 + (i % 3) * 2.5, 7),
      mesaMat
    );
    mesa.scale.set(1.7, 1.0, 1.2);
    mesa.position.set(Math.cos(ang) * dist, 2.6, Math.sin(ang) * dist);
    mesa.rotation.y = ang;
    root.add(mesa);
  }

  // Explanada principal asfaltada organizada + acceso hacia carretera frontal
  const { albedo: asphaltMap, bump: asphaltBump } = createAsphaltTextures(maxAniso, 14, 10);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.08,
  });
  const campusPad = new THREE.Mesh(new THREE.BoxGeometry(66, 0.16, 46), asphaltMat);
  campusPad.position.set(0, 0.08, 0);
  campusPad.receiveShadow = true;
  root.add(campusPad);

  // Vía de acceso desde el campus hacia la carretera pública frontal (z = 23 -> z = 30.5)
  const entranceApron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.15, 8.5), asphaltMat);
  entranceApron.position.set(0, 0.075, 26.8);
  entranceApron.receiveShadow = true;
  root.add(entranceApron);

  // =========================================================================
  // CARRETERA FRONTAL PÚBLICA CON TRÁFICO DE COCHES Y FAROLAS (z = 34.5)
  // =========================================================================
  const roadZ = 34.5;
  const roadLen = 240;
  const { albedo: roadMap, bump: roadBump } = createAsphaltTextures(maxAniso, 34, 2);
  const highwayMat = new THREE.MeshStandardMaterial({
    map: roadMap,
    bumpMap: roadBump,
    bumpScale: 0.035,
    roughness: 0.82,
    metalness: 0.09,
  });
  const frontRoad = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.12, 9.2), highwayMat);
  frontRoad.position.set(0, 0.06, roadZ);
  frontRoad.receiveShadow = true;
  root.add(frontRoad);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xa6b0be,
    roughness: 0.8,
    metalness: 0.06,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x3b4250,
    roughness: 0.85,
    metalness: 0.08,
  });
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
  const hazardMat = new THREE.MeshStandardMaterial({
    map: createHazardStripeTexture(maxAniso),
    roughness: 0.65,
  });

  // Arcenes y línea discontinua amarilla/blanca en la carretera frontal
  const roadMarkMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  [-4.35, 4.35].forEach((offZ) => {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 0.18), roadMarkMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(0, 0.13, roadZ + offZ);
    root.add(edge);
  });
  const yellowLineMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (let x = -112; x <= 112; x += 6.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.16), yellowLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.13, roadZ);
    root.add(dash);
  }

  // Valla industrial perimetral alrededor del recinto (con puerta abierta en x=0, z=23)
  const fencePostMat = brushedDarkSteel;
  const fencePanelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.65,
    metalness: 0.55,
  });
  const addFenceRun = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const ang = Math.atan2(x2 - x1, z2 - z1);

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, len), fencePanelMat);
    railTop.position.set(midX, 1.48, midZ);
    railTop.rotation.y = ang;
    root.add(railTop);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, len), darkConcreteMat);
    plinth.position.set(midX, 0.24, midZ);
    plinth.rotation.y = ang;
    root.add(plinth);

    const steps = Math.max(2, Math.floor(len / 5.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 0.14), fencePostMat);
      post.position.set(x1 + (x2 - x1) * t, 0.85, z1 + (z2 - z1) * t);
      root.add(post);
    }
  };
  addFenceRun(-33, -23, 33, -23);
  addFenceRun(-33, -23, -33, 23);
  addFenceRun(33, -23, 33, 23);
  addFenceRun(-33, 23, -6.2, 23);
  addFenceRun(6.2, 23, 33, 23);

  // Caseta de control de acceso / seguridad junto a la entrada
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-7.6, 0.16, 21.3);
  const gateBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.3, 2.2), brushedDarkSteel);
  gateBody.position.y = 1.15;
  gateBody.castShadow = true;
  gateGroup.add(gateBody);
  const gateRoof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.2, 2.7), steelMat);
  gateRoof.position.y = 2.38;
  gateGroup.add(gateRoof);
  const gateWinMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.18,
    roughness: 0.25,
  });
  warmWindowMats.push(gateWinMat);
  const gateWin = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.9), gateWinMat);
  gateWin.position.set(0, 1.45, 1.12);
  gateGroup.add(gateWin);
  const boomBarrier = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 0.12), hazardMat);
  boomBarrier.position.set(3.8, 0.95, 1.7);
  gateGroup.add(boomBarrier);
  root.add(gateGroup);

  // Avenidas internas ordenadas
  for (let x = -28; x <= 28; x += 3.6) {
    if (Math.abs(x) < 6) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.16), roadMarkMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.17, 0);
    root.add(dash);
  }
  for (let z = -18; z <= 21; z += 3.6) {
    if (Math.abs(z) < 6) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.8), roadMarkMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.17, z);
    root.add(dash);
  }

  // Plaza central: Helipuerto "H" + Marquesina de Cristal con Monoplaza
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

  const showCar = buildVehicleByDiscipline(
    options.discipline ?? 'monoplazas',
    livery,
    options.seriesTierIndex ?? 2
  );
  showCar.group.scale.setScalar(0.76);
  showCar.group.position.set(0, 0.24, 0);
  showCar.group.rotation.y = Math.PI * 0.25;
  showPlinth.add(showCar.group);
  root.add(showPlinth);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x102e42,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.12,
    roughness: 0.09,
    metalness: 0.18,
    clearcoat: 1.0,
    reflectivity: 0.9,
    transparent: true,
    opacity: 0.86,
  });
  nightWindowMats.push(glassMat);

  const makeCurtainMat = (warmTint: string, emissiveHex: number) => {
    const tex = createCurtainWallTexture(warmTint, maxAniso);
    const mat = new THREE.MeshPhysicalMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: emissiveHex,
      emissiveIntensity: 0.14,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: 1.0,
    });
    nightWindowMats.push(mat);
    return mat;
  };

  const makeSignMat = (title: string, sub: string, accentHex: string) => {
    const tex = createSignTexture(title, sub, accentHex, maxAniso);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.12,
      roughness: 0.35,
    });
    signLightMats.push(mat);
    return mat;
  };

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

  const addBuildingPlinth = (group: THREE.Group, w: number, d: number) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), concreteMat);
    slab.position.y = 0.09;
    slab.receiveShadow = true;
    group.add(slab);
  };

  // Fuentes de humo industrial de edificios en funcionamiento
  const smokeEmitters: { x: number; y: number; z: number; rate: number; spread: number }[] = [];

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

  const engRoof = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.42, 9.6), steelMat);
  engRoof.position.y = 0.18 + engH + 0.21;
  engRoof.castShadow = true;
  engineGroup.add(engRoof);

  // Muro cortina acristalado frontal + lateral que se ilumina de noche
  const engCurtainMat = makeCurtainMat('#fb923c', 0xffb366);
  const engCurtain = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.4), engCurtainMat);
  engCurtain.position.set(0, 1.65, 4.43);
  engineGroup.add(engCurtain);

  const engSideWin = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.8), engCurtainMat);
  engSideWin.position.set(6.33, 1.85, 0);
  engSideWin.rotation.y = Math.PI / 2;
  engineGroup.add(engSideWin);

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

  const engSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.2),
    makeSignMat('MOTOR & DYNO V6', 'CELDA TÉRMICA · COMBUSTIÓN', '#ef4444')
  );
  engSign.position.set(0, engH - 0.55, 4.43);
  engineGroup.add(engSign);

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

    // Humo industrial continuo saliendo de las 3 chimeneas del dyno
    smokeEmitters.push({
      x: -17.5 + i * 3.1,
      y: 0.16 + engH + 3.75,
      z: -11 - 1.9,
      rate: 0.95 + Math.min(0.6, options.levels.engine * 0.08),
      spread: 0.72,
    });
  }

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
  // 2. EDIFICIO TECNOLOGÍA (Noreste: x=17.5, z=-11)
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

  const batH = 3.5 + options.levels.battery * 0.34;
  const batWing = new THREE.Mesh(new THREE.BoxGeometry(6.0, batH, 8.6), techWallMat);
  batWing.position.set(-3.9, 0.18 + batH * 0.5, 0);
  batWing.castShadow = true;
  batWing.receiveShadow = true;
  techGroup.add(batWing);

  const batWin = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.6),
    makeCurtainMat('#fbbf24', 0xfbbf24)
  );
  batWin.position.set(-3.9, 1.45, 4.33);
  techGroup.add(batWin);

  const batSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.95),
    makeSignMat('BATERÍA ERS', 'ALMACENAMIENTO MGU-K', '#f59e0b')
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

  const drsH = 3.5 + options.levels.drs * 0.34;
  const drsWing = new THREE.Mesh(new THREE.BoxGeometry(6.0, drsH, 8.6), brushedDarkSteel);
  drsWing.position.set(3.9, 0.18 + drsH * 0.5, 0);
  drsWing.castShadow = true;
  drsWing.receiveShadow = true;
  techGroup.add(drsWing);

  const drsCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 2.1),
    makeCurtainMat('#00dce3', 0x38bdf8)
  );
  drsCurtain.position.set(3.9, 1.5, 4.33);
  techGroup.add(drsCurtain);

  const drsSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.95),
    makeSignMat('ACTUADOR DRS', 'HIDRÁULICA DE ALERÓN', '#00dce3')
  );
  drsSign.position.set(3.9, drsH - 0.3, 4.33);
  techGroup.add(drsSign);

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

  const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 0.5), makeBeaconMat(0x00dce3));
  drsFlap.position.set(0, 0.14, -0.2);
  drsFlapPivot.add(drsFlap);
  techGroup.add(drsFlapPivot);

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

  [-3.8, 0, 3.8].forEach((cx) => {
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 4.2), darkConcreteMat);
    cradle.position.set(cx, 1.2, -1.6);
    cradle.castShadow = true;
    wingsGroup.add(cradle);
  });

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

  const aeroHall = new THREE.Mesh(new THREE.BoxGeometry(12.8, Math.max(2.6, tunnelH * 0.68), 5.0), engWallMat);
  aeroHall.position.set(0, Math.max(2.6, tunnelH * 0.68) * 0.5 + 0.18, 2.4);
  aeroHall.castShadow = true;
  aeroHall.receiveShadow = true;
  wingsGroup.add(aeroHall);

  const aeroWinMat = makeCurtainMat('#38bdf8', 0x7dd3fc);
  const aeroWindow = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.7), aeroWinMat);
  aeroWindow.position.set(0, 1.45, 4.93);
  wingsGroup.add(aeroWindow);

  const aeroBackWin = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 1.5), aeroWinMat);
  aeroBackWin.position.set(0, 1.45, -0.13);
  aeroBackWin.rotation.y = Math.PI;
  wingsGroup.add(aeroBackWin);

  const aeroSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 0.95),
    makeSignMat('TÚNEL AERO CFD', 'DELANTERO Y TRASERO', '#00dce3')
  );
  aeroSign.position.set(0, 2.68, 4.93);
  wingsGroup.add(aeroSign);

  registerHit('wings', wingsGroup, 15.2, tunnelH + 3.5, 11.4);
  root.add(wingsGroup);

  // =========================================================================
  // 4. ZONA DE FIABILIDAD (Sureste: x=17.5, z=11)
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

  // Chimenea de ventilación NDT con vapor sutil
  const relVent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.6, 14), steelMat);
  relVent.position.set(-3.8, relH + 0.95, -1.5);
  relGroup.add(relVent);
  smokeEmitters.push({
    x: 17.5 - 3.8,
    y: 0.16 + relH + 1.85,
    z: 11 - 1.5,
    rate: 0.72,
    spread: 0.48,
  });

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

    // Tira luminosa sobre cada bahía de taller
    const bayStripMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.15,
    });
    warmWindowMats.push(bayStripMat);
    const bayStrip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.16), bayStripMat);
    bayStrip.position.set(b * 3.7, 2.86, -4.18);
    relGroup.add(bayStrip);
  }

  // Ventanal iluminado hacia la fachada sur
  const relBackWin = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 1.6),
    makeCurtainMat('#34d399', 0x6ee7b7)
  );
  relBackWin.position.set(0, 1.6, 4.13);
  relGroup.add(relBackWin);

  const relSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 0.95),
    makeSignMat(
      'CENTRO FIABILIDAD',
      'INSPECCIÓN NDT Y PIEZAS',
      options.avgPartHealth < 45 ? '#ef4444' : '#10b981'
    )
  );
  relSign.position.set(0, relH - 0.32, -4.13);
  relSign.rotation.y = Math.PI;
  relGroup.add(relSign);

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

  const tyreClerestoryMat = options.tyresUnlocked
    ? new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.25,
        roughness: 0.2,
      })
    : brushedDarkSteel;
  if (options.tyresUnlocked) {
    warmWindowMats.push(tyreClerestoryMat);
  }
  const clerestory = new THREE.Mesh(
    new THREE.CylinderGeometry(4.92, 4.92, 0.72, 28),
    tyreClerestoryMat
  );
  clerestory.position.y = 3.15;
  tyreGroup.add(clerestory);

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

  if (options.tyresUnlocked) {
    // Chimenea superior de vulcanización activa con humo blanco
    const tyreStack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 1.5, 16), steelMat);
    tyreStack.position.set(0, 6.3, 0);
    tyreGroup.add(tyreStack);
    smokeEmitters.push({
      x: 0,
      y: 0.16 + 7.15,
      z: -16,
      rate: 1.0,
      spread: 0.68,
    });

    const tyreSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 0.9),
      makeSignMat('PLANTA NEUMÁTICOS', 'COMPUESTOS Y VULCANIZACIÓN', '#00dce3')
    );
    tyreSign.position.set(0, 1.5, 5.15);
    tyreGroup.add(tyreSign);
  } else {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 0.16), hazardMat);
    barrier.position.set(0, 0.65, 5.5);
    tyreGroup.add(barrier);
  }

  registerHit('tyres', tyreGroup, 15.6, 7.2, 11.6);
  root.add(tyreGroup);

  // =========================================================================
  // 6. CAMIONES DE EQUIPO, CAMIONES DE CONSTRUCCIÓN APARCADOS Y ZONA INDUSTRIAL
  // =========================================================================
  const hauler1 = buildRealisticHauler(livery);
  hauler1.position.set(-27.2, 0.16, -2.5);
  root.add(hauler1);

  const hauler2 = buildRealisticHauler(livery);
  hauler2.position.set(27.2, 0.16, -2.5);
  hauler2.rotation.y = Math.PI;
  root.add(hauler2);

  // Camiones de construcción aparcados en dársena logística lateral y zona de obras
  const dumpTruck = buildConstructionTruck('dump');
  dumpTruck.position.set(-28.2, 0.16, 17.8);
  dumpTruck.rotation.y = Math.PI * 0.42;
  root.add(dumpTruck);

  const craneTruck = buildConstructionTruck('crane');
  craneTruck.position.set(27.8, 0.16, 18.2);
  craneTruck.rotation.y = -Math.PI * 0.56;
  root.add(craneTruck);

  // Contenedores marítimos de almacenaje + subestación eléctrica industrial en el recinto
  const containerColors = [0x0f766e, 0x1d4ed8, 0xb45309, 0x334155];
  [
    { x: -28.4, z: -18.4, rot: 0 },
    { x: -25.4, z: -18.4, rot: 0 },
    { x: 28.4, z: -18.2, rot: Math.PI / 2 },
    { x: 28.4, z: -14.8, rot: Math.PI / 2 },
  ].forEach((cSpec, idx) => {
    const cMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.2, 5.2),
      new THREE.MeshStandardMaterial({
        color: containerColors[idx % containerColors.length],
        roughness: 0.62,
        metalness: 0.38,
      })
    );
    cMesh.position.set(cSpec.x, 1.26, cSpec.z);
    cMesh.rotation.y = cSpec.rot;
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    root.add(cMesh);
  });

  // Conos de obra junto a los camiones de construcción
  const coneGeo = new THREE.ConeGeometry(0.2, 0.52, 8);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  [
    [-25.0, 19.6],
    [-23.6, 18.2],
    [24.8, 19.5],
    [23.5, 17.8],
  ].forEach(([cx, cz]) => {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(cx, 0.42, cz);
    root.add(cone);
  });

  // =========================================================================
  // 7. FAROLAS DEL CAMPUS Y DE LA CARRETERA FRONTAL (SE ENCIENDEN DE NOCHE)
  // =========================================================================
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  streetLampMats.push(lampHeadMat);

  const lightPoolMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  const addStreetLamp = (lx: number, lz: number, armDirX: number, armDirZ: number, height = 4.2) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, height, 8), brushedDarkSteel);
    pole.position.set(lx, height * 0.5 + 0.12, lz);
    pole.castShadow = true;
    root.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.85), brushedDarkSteel);
    arm.position.set(lx + armDirX * 0.36, height + 0.08, lz + armDirZ * 0.36);
    if (Math.abs(armDirX) > Math.abs(armDirZ)) arm.rotation.y = Math.PI / 2;
    root.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.48), lampHeadMat);
    bulb.position.set(lx + armDirX * 0.65, height + 0.02, lz + armDirZ * 0.65);
    if (Math.abs(armDirX) > Math.abs(armDirZ)) bulb.rotation.y = Math.PI / 2;
    root.add(bulb);

    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 16), lightPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx + armDirX * 0.8, 0.185, lz + armDirZ * 0.8);
    root.add(pool);
  };

  // Farolas internas del campus
  [
    [-19, 2.8, 0, -1],
    [-9.5, 2.8, 0, -1],
    [9.5, 2.8, 0, -1],
    [19, 2.8, 0, -1],
    [-19, -2.8, 0, 1],
    [-9.5, -2.8, 0, 1],
    [9.5, -2.8, 0, 1],
    [19, -2.8, 0, 1],
  ].forEach(([lx, lz, dx, dz]) => addStreetLamp(lx, lz, dx, dz, 3.8));

  // Farolas a lo largo de la carretera pública frontal
  for (let x = -72; x <= 72; x += 18) {
    addStreetLamp(x, roadZ - 5.1, 0, 1, 5.2);
    if (x !== 0) addStreetLamp(x + 9, roadZ + 5.1, 0, -1, 5.2);
  }

  // =========================================================================
  // 8. TRÁFICO EN MOVIMIENTO POR LA CARRETERA FRONTAL (InstancedMesh)
  // =========================================================================
  interface RoadCar {
    x: number;
    z: number;
    dir: 1 | -1;
    speed: number;
    scaleX: number;
  }
  const roadCars: RoadCar[] = [];
  const carCount = 16;
  for (let i = 0; i < carCount; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    roadCars.push({
      x: -105 + (i / carCount) * 210,
      z: dir > 0 ? roadZ + 2.1 : roadZ - 2.1,
      dir,
      speed: 14 + (i % 5) * 3.1,
      scaleX: i % 4 === 0 ? 1.55 : 1.0,
    });
  }

  const trafficBodyGeo = new THREE.BoxGeometry(3.2, 0.92, 1.58);
  const trafficBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.42 });
  const trafficBodyInst = new THREE.InstancedMesh(trafficBodyGeo, trafficBodyMat, carCount);
  trafficBodyInst.frustumCulled = false;

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.45,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 0.45,
  });
  const trafficHeadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.24, 1.3), headLightMat, carCount);
  const trafficTailInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.24, 1.3), tailLightMat, carCount);
  trafficHeadInst.frustumCulled = false;
  trafficTailInst.frustumCulled = false;

  const palette = [0xf8fafc, 0x94a3b8, 0x1e293b, 0xef4444, 0x0284c7, 0xf59e0b, 0x10b981];
  const carCol = new THREE.Color();
  for (let i = 0; i < carCount; i++) {
    carCol.setHex(palette[i % palette.length]);
    trafficBodyInst.setColorAt(i, carCol);
  }
  if (trafficBodyInst.instanceColor) trafficBodyInst.instanceColor.needsUpdate = true;
  root.add(trafficBodyInst, trafficHeadInst, trafficTailInst);

  // =========================================================================
  // 9. PARTÍCULAS DE HUMO INDUSTRIAL EN EDIFICIOS EN FUNCIONAMIENTO
  // =========================================================================
  const puffsPerEmitter = 12;
  const totalPuffs = smokeEmitters.length * puffsPerEmitter;
  const smokeGeo = new THREE.DodecahedronGeometry(0.42, 1);
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.95,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, Math.max(1, totalPuffs));
  smokeInst.frustumCulled = false;
  if (totalPuffs > 0) root.add(smokeInst);

  const update = (dt: number, elapsed: number, isNight: boolean) => {
    // 1. Iluminación nocturna de farolas, ventanas interiores y carteles
    const winIntensity = isNight ? 1.45 : 0.14;
    for (let i = 0; i < nightWindowMats.length; i++) {
      nightWindowMats[i].emissiveIntensity = winIntensity;
    }
    const warmIntensity = isNight ? 1.55 : 0.15;
    for (let i = 0; i < warmWindowMats.length; i++) {
      warmWindowMats[i].emissiveIntensity = warmIntensity;
    }
    const lampIntensity = isNight ? 2.4 : 0.2;
    for (let i = 0; i < streetLampMats.length; i++) {
      streetLampMats[i].emissiveIntensity = lampIntensity;
    }
    const signIntensity = isNight ? 1.15 : 0.12;
    for (let i = 0; i < signLightMats.length; i++) {
      signLightMats[i].emissiveIntensity = signIntensity;
    }
    lightPoolMat.opacity = isNight ? 0.22 : 0.0;
    headLightMat.emissiveIntensity = isNight ? 2.6 : 0.4;
    tailLightMat.emissiveIntensity = isNight ? 2.4 : 0.4;
    smokeMat.color.setHex(isNight ? 0x64748b : 0xcbd5e1);
    smokeMat.opacity = isNight ? 0.26 : 0.42;

    // 2. Coches pasando por la carretera frontal
    for (let i = 0; i < roadCars.length; i++) {
      const rc = roadCars[i];
      rc.x += rc.dir * rc.speed * dt;
      if (rc.dir > 0 && rc.x > 112) rc.x = -112;
      if (rc.dir < 0 && rc.x < -112) rc.x = 112;

      const yaw = rc.dir > 0 ? 0 : Math.PI;
      _trafficDummy.position.set(rc.x, 0.58, rc.z);
      _trafficDummy.rotation.set(0, yaw, 0);
      _trafficDummy.scale.set(rc.scaleX, 1, 1);
      _trafficDummy.updateMatrix();
      trafficBodyInst.setMatrixAt(i, _trafficDummy.matrix);

      const halfLen = 1.62 * rc.scaleX;
      _headDummy.position.set(rc.x + rc.dir * halfLen, 0.54, rc.z);
      _headDummy.rotation.set(0, yaw, 0);
      _headDummy.updateMatrix();
      trafficHeadInst.setMatrixAt(i, _headDummy.matrix);

      _tailDummy.position.set(rc.x - rc.dir * halfLen, 0.54, rc.z);
      _tailDummy.rotation.set(0, yaw, 0);
      _tailDummy.updateMatrix();
      trafficTailInst.setMatrixAt(i, _tailDummy.matrix);
    }
    trafficBodyInst.instanceMatrix.needsUpdate = true;
    trafficHeadInst.instanceMatrix.needsUpdate = true;
    trafficTailInst.instanceMatrix.needsUpdate = true;

    // 3. Humo ascendente de chimeneas y conductos en funcionamiento
    if (totalPuffs > 0) {
      let idx = 0;
      for (let e = 0; e < smokeEmitters.length; e++) {
        const em = smokeEmitters[e];
        for (let p = 0; p < puffsPerEmitter; p++) {
          const phase = ((elapsed * 0.34 * em.rate + p / puffsPerEmitter + e * 0.19) % 1 + 1) % 1;
          const rise = phase * 5.8;
          const driftX = Math.sin(elapsed * 0.9 + p * 1.4 + e) * (0.28 + phase * em.spread);
          const driftZ = phase * 1.35 + Math.cos(elapsed * 0.7 + p) * (0.2 * phase);
          const sc = (0.45 + phase * 1.55) * (1 - Math.max(0, (phase - 0.72) / 0.28));

          _smokeDummy.position.set(em.x + driftX, em.y + rise, em.z + driftZ);
          _smokeDummy.rotation.set(phase * 1.4, phase * 2.1, 0);
          _smokeDummy.scale.setScalar(Math.max(0.01, sc));
          _smokeDummy.updateMatrix();
          smokeInst.setMatrixAt(idx++, _smokeDummy.matrix);
        }
      }
      smokeInst.instanceMatrix.needsUpdate = true;
    }
  };

  // Inicializar matrices en t = 0
  update(0, 0, false);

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

  return { root, buildings, hitMeshes, animatedSpinners, drsFlapPivot, update };
}
