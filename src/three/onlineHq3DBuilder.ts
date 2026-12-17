import * as THREE from 'three';
import { CarLivery, DisciplineId, OnlineHQBuildingId } from '../types';
import { buildVehicleByDiscipline } from './vehicleBuilders';

export interface OnlineHQCampusBuildingTarget {
  id: OnlineHQBuildingId;
  group: THREE.Group;
  center: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  baseScaleY: number;
  springTimer: number;
  spinner?: THREE.Object3D;
  flap?: THREE.Object3D;
}

export interface OnlineHQCampusBuild {
  root: THREE.Group;
  buildings: Record<OnlineHQBuildingId, OnlineHQCampusBuildingTarget>;
  hitMeshes: THREE.Object3D[];
  triggerUpgradeBurst: (id: OnlineHQBuildingId) => void;
  update: (dt: number, elapsed: number) => void;
}

const _dummy = new THREE.Object3D();
const _starColor = new THREE.Color();

function configureTex(
  canvas: HTMLCanvasElement,
  options: { srgb?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  tex.anisotropy = options.anisotropy ?? 4;
  return tex;
}

function createGrassTextures(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7ec874';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97 + Math.floor(i / 256) * 13) % 256;
    const shade = 105 + ((i * 29) % 40);
    ctx.fillStyle = `rgba(${shade - 18}, ${shade + 72}, ${shade - 28}, 0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const map = configureTex(c, { srgb: true, repeatX: 28, repeatY: 28, anisotropy: maxAniso });
  return map;
}

function createSunlitAsphaltTexture(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = (i * 67) % 256;
    const y = (i * 131 + Math.floor(i / 256) * 17) % 256;
    const v = 64 + ((i * 23) % 22);
    ctx.fillStyle = `rgb(${v},${v + 8},${v + 20})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return configureTex(c, { srgb: true, repeatX: 12, repeatY: 8, anisotropy: maxAniso });
}

function createPlazaStoneTexture(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = ((x / 64 + y / 64) % 2 === 0) ? '#f1f5f9' : '#e2e8f0';
      ctx.fillRect(x + 1, y + 1, 62, 62);
      ctx.strokeRect(x, y, 64, 64);
    }
  }
  return configureTex(c, { srgb: true, repeatX: 4, repeatY: 4, anisotropy: maxAniso });
}

function createBuildingSignMat(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAniso: number
): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 18, 128);
  ctx.fillRect(494, 0, 18, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = configureTex(c, { srgb: true, anisotropy: maxAniso });
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.3,
    metalness: 0.25,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.14,
  });
}

function createFacadeCladdingTexture(
  baseHex: string,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Paneles arquitectónicos luminosos con franjas horizontales
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.fillRect(0, y, 256, 2);
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(x + 2, y + 3, 60, 27);
    }
  }
  // Ventanales panorámicos modernos
  for (let row = 0; row < 2; row++) {
    const wy = 56 + row * 72;
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 58;
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(wx, wy, 44, 46);
      const grad = ctx.createLinearGradient(wx, wy, wx + 44, wy + 46);
      grad.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(wx + 3, wy + 3, 38, 40);
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(wx + 3, wy + 36, 38, 6);
      ctx.globalAlpha = 1;
    }
  }
  return configureTex(c, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAniso });
}

function createStarShape(outerR = 0.48, innerR = 0.22): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function buildLogisticsTruck(bodyHex: number, cabHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.25 });
  const cabMat = new THREE.MeshStandardMaterial({ color: cabHex, roughness: 0.3, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.6 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.05 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Chasis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 3.8), darkMetal);
  chassis.position.set(0, 0.36, 0);
  chassis.castShadow = true;
  g.add(chassis);

  // Caja / Volquete de carga
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.05, 2.35), bodyMat);
  cargo.position.set(0, 0.98, -0.58);
  cargo.castShadow = true;
  g.add(cargo);

  // Cabina frontal
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 1.15), cabMat);
  cab.position.set(0, 0.98, 1.25);
  cab.castShadow = true;
  g.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.44, 0.1), glassMat);
  windshield.position.set(0, 1.16, 1.82);
  g.add(windshield);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 10), beaconMat);
  beacon.position.set(0, 1.58, 1.25);
  g.add(beacon);

  // 4 ruedas
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.78, 1.25],
    [0.78, 1.25],
    [-0.78, -1.1],
    [0.78, -1.1],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tyreMat);
    w.position.set(wx, 0.32, wz);
    w.castShadow = true;
    g.add(w);
  });

  return g;
}

function buildCampusWorker(vestHex: number, helmetHex: number): THREE.Group {
  const g = new THREE.Group();
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const vestMat = new THREE.MeshStandardMaterial({ color: vestHex, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.28, metalness: 0.2 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.2), pantsMat);
  legs.position.y = 0.275;
  legs.castShadow = true;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.24), vestMat);
  torso.position.y = 0.81;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skinMat);
  head.position.y = 1.22;
  g.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmet.position.y = 1.25;
  g.add(helmet);

  return g;
}

export function buildOnlineCampus3DScene(options: {
  teamColor: string;
  livery: CarLivery;
  carClass: DisciplineId;
  levels: Record<OnlineHQBuildingId, number>;
  maxAnisotropy: number;
}): OnlineHQCampusBuild {
  const root = new THREE.Group();
  const maxAniso = options.maxAnisotropy;

  // 1. Terreno exterior verde luminoso + explanada central de hormigón claro
  const grassMap = createGrassTextures(maxAniso);
  const groundMat = new THREE.MeshStandardMaterial({ map: grassMap, roughness: 0.92, metalness: 0.02 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const plazaTex = createPlazaStoneTexture(maxAniso);
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.72, metalness: 0.08 });
  const campusPad = new THREE.Mesh(new THREE.BoxGeometry(64, 0.16, 48), plazaMat);
  campusPad.position.y = 0.08;
  campusPad.receiveShadow = true;
  root.add(campusPad);

  // Calzadas asfaltadas internas + perímetro en anillo donde circulan camiones
  const asphaltTex = createSunlitAsphaltTexture(maxAniso);
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.8, metalness: 0.06 });

  const roadH = new THREE.Mesh(new THREE.PlaneGeometry(62, 5.6), roadMat);
  roadH.rotation.x = -Math.PI / 2;
  roadH.position.set(0, 0.175, 0);
  roadH.receiveShadow = true;
  root.add(roadH);

  const roadV = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 46), roadMat);
  roadV.rotation.x = -Math.PI / 2;
  roadV.position.set(0, 0.176, 0);
  roadV.receiveShadow = true;
  root.add(roadV);

  // Vial perimetral exterior en bucle para los camiones de obra
  const loopRoadN = new THREE.Mesh(new THREE.PlaneGeometry(72, 4.4), roadMat);
  loopRoadN.rotation.x = -Math.PI / 2;
  loopRoadN.position.set(0, 0.172, -26.5);
  loopRoadN.receiveShadow = true;
  root.add(loopRoadN);

  const loopRoadS = new THREE.Mesh(new THREE.PlaneGeometry(72, 4.4), roadMat);
  loopRoadS.rotation.x = -Math.PI / 2;
  loopRoadS.position.set(0, 0.172, 26.5);
  loopRoadS.receiveShadow = true;
  root.add(loopRoadS);

  const loopRoadW = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 57), roadMat);
  loopRoadW.rotation.x = -Math.PI / 2;
  loopRoadW.position.set(-34, 0.172, 0);
  loopRoadW.receiveShadow = true;
  root.add(loopRoadW);

  const loopRoadE = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 57), roadMat);
  loopRoadE.rotation.x = -Math.PI / 2;
  loopRoadE.position.set(34, 0.172, 0);
  loopRoadE.receiveShadow = true;
  root.add(loopRoadE);

  // Marcas viales blancas discontinuas
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (let x = -28; x <= 28; x += 4.5) {
    if (Math.abs(x) < 5.5) continue;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.2), dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(x, 0.195, 0);
    root.add(d);
  }
  for (let z = -20; z <= 20; z += 4.5) {
    if (Math.abs(z) < 5.5) continue;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.1), dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(0, 0.195, z);
    root.add(d);
  }

  // Rotonda Central del Campus + Coche de exhibición del equipo en pedestal central
  const roundabout = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.5, 0.24, 36),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 })
  );
  roundabout.position.y = 0.22;
  roundabout.receiveShadow = true;
  root.add(roundabout);

  const hubAccentRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.85, 0.12, 10, 48),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(options.teamColor || '#0284c7'),
      emissive: new THREE.Color(options.teamColor || '#0284c7'),
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.5,
    })
  );
  hubAccentRing.rotation.x = Math.PI / 2;
  hubAccentRing.position.y = 0.36;
  root.add(hubAccentRing);

  const centerCar = buildVehicleByDiscipline(options.carClass, options.livery, 2);
  centerCar.group.position.set(0, 0.35, 0);
  centerCar.group.scale.setScalar(0.95);
  root.add(centerCar.group);

  // Arboleda exterior luminosa (InstancedMesh para alto rendimiento)
  const treeCoords: [number, number][] = [];
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const rad = 46 + (i % 3) * 8;
    const tx = Math.cos(angle) * rad * 1.15;
    const tz = Math.sin(angle) * rad * 0.9;
    treeCoords.push([tx, tz]);
  }
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.38, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.92 }),
    treeCoords.length
  );
  const crownInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.9, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    treeCoords.length
  );
  trunkInst.castShadow = true;
  crownInst.castShadow = true;
  const treeColors = [0x22c55e, 0x16a34a, 0x4ade80, 0x15803d];
  treeCoords.forEach(([tx, tz], idx) => {
    const scale = 0.85 + (idx % 4) * 0.12;
    _dummy.position.set(tx, 1.1 * scale, tz);
    _dummy.rotation.set(0, idx * 0.7, 0);
    _dummy.scale.set(scale, scale, scale);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, _dummy.matrix);

    _dummy.position.set(tx, 3.3 * scale, tz);
    _dummy.scale.set(scale * 1.05, scale * 1.25, scale * 1.05);
    _dummy.updateMatrix();
    crownInst.setMatrixAt(idx, _dummy.matrix);

    _starColor.setHex(treeColors[idx % treeColors.length]);
    crownInst.setColorAt(idx, _starColor);
  });
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  root.add(trunkInst, crownInst);

  // Helper para hitboxes de raycasting y zócalos limpios
  const hitMeshes: THREE.Object3D[] = [];
  const registerHit = (id: OnlineHQBuildingId, group: THREE.Group, w: number, h: number, d: number) => {
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = h * 0.5;
    hitbox.userData.onlineHqBuildingId = id;
    group.add(hitbox);
    hitMeshes.push(hitbox);
  };

  const addPlinth = (group: THREE.Group, w: number, d: number, accentHex: number) => {
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.34, d),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 })
    );
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    group.add(plinth);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, 0.1, d + 0.16),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3, metalness: 0.4 })
    );
    trim.position.y = 0.06;
    group.add(trim);
  };

  const brSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.78 });
  const lightConcrete = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, metalness: 0.08 });
  const solarGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    roughness: 0.12,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  // =========================================================================
  // 1. INTELIGENCIA (Noroeste: x=-16.5, z=-11) — Sky #0284c7
  // =========================================================================
  const intGroup = new THREE.Group();
  intGroup.position.set(-16.5, 0.16, -11);
  addPlinth(intGroup, 16.4, 12.2, 0x0284c7);

  const intLvl = Math.max(1, options.levels.inteligencia ?? 1);
  const intH = 4.4 + Math.min(4.8, intLvl * 0.09);
  const intWallMat = new THREE.MeshStandardMaterial({
    map: createFacadeCladdingTexture('#e0f2fe', '#0284c7', maxAniso),
    roughness: 0.38,
    metalness: 0.25,
  });
  const intMain = new THREE.Mesh(new THREE.BoxGeometry(12.6, intH, 8.8), intWallMat);
  intMain.position.y = 0.34 + intH * 0.5;
  intMain.castShadow = true;
  intMain.receiveShadow = true;
  intGroup.add(intMain);

  // Ático acristalado de telemetría
  const intPenthouse = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.8, 5.4), solarGlass);
  intPenthouse.position.y = 0.34 + intH + 0.9;
  intPenthouse.castShadow = true;
  intGroup.add(intPenthouse);

  // Radar holográfico rotatorio en azotea
  const intRadarPivot = new THREE.Group();
  intRadarPivot.position.set(0, 0.34 + intH + 2.4, 0);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.2, 12), brSteel);
  intRadarPivot.add(radarMast);
  const radarDish = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 0.85, 22, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.2, side: THREE.DoubleSide })
  );
  radarDish.position.set(0, 0.8, 0);
  radarDish.rotation.x = Math.PI * 0.62;
  intRadarPivot.add(radarDish);
  intGroup.add(intRadarPivot);

  const intSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.5),
    createBuildingSignMat('INTELIGENCIA', `NIVEL ${intLvl} · +P. INT`, '#38bdf8', maxAniso)
  );
  intSign.position.set(0, 0.34 + intH * 0.76, 4.46);
  intGroup.add(intSign);

  registerHit('inteligencia', intGroup, 16.4, intH + 5, 12.2);
  root.add(intGroup);

  // =========================================================================
  // 2. TECNOLOGÍA (Noreste: x=16.5, z=-11) — Amber #d97706
  // =========================================================================
  const tecGroup = new THREE.Group();
  tecGroup.position.set(16.5, 0.16, -11);
  addPlinth(tecGroup, 16.4, 12.2, 0xd97706);

  const tecLvl = Math.max(1, options.levels.tecnologia ?? 1);
  const tecH = 4.2 + Math.min(4.6, tecLvl * 0.085);
  const tecWallMat = new THREE.MeshStandardMaterial({
    map: createFacadeCladdingTexture('#fef3c7', '#f59e0b', maxAniso),
    roughness: 0.38,
    metalness: 0.28,
  });

  const tecBody = new THREE.Mesh(new THREE.BoxGeometry(12.2, tecH, 8.6), tecWallMat);
  tecBody.position.y = 0.34 + tecH * 0.5;
  tecBody.castShadow = true;
  tecBody.receiveShadow = true;
  tecGroup.add(tecBody);

  // Torres de condensadores ERS de cobre/ámbar
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.85,
    roughness: 0.22,
  });
  [-4.1, 4.1].forEach((cx) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, tecH * 0.9, 18), copperMat);
    cap.position.set(cx, 0.34 + tecH * 0.45, 2.2);
    cap.castShadow = true;
    tecGroup.add(cap);
  });

  // Plano móvil DRS animado sobre la cubierta
  [-2.0, 2.0].forEach((px) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.7), brSteel);
    pylon.position.set(px, 0.34 + tecH + 0.75, 0);
    tecGroup.add(pylon);
  });
  const drsPivot = new THREE.Group();
  drsPivot.position.set(0, 0.34 + tecH + 1.5, 0);
  const drsWing = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.22, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.55, roughness: 0.22 })
  );
  drsPivot.add(drsWing);
  tecGroup.add(drsPivot);

  const tecSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.5),
    createBuildingSignMat('TECNOLOGÍA', `NIVEL ${tecLvl} · ERS & DRS`, '#fbbf24', maxAniso)
  );
  tecSign.position.set(0, 0.34 + tecH * 0.76, 4.36);
  tecGroup.add(tecSign);

  registerHit('tecnologia', tecGroup, 16.4, tecH + 4, 12.2);
  root.add(tecGroup);

  // =========================================================================
  // 3. ENTRENAMIENTO (Suroeste: x=-16.5, z=11) — Emerald #059669
  // =========================================================================
  const entGroup = new THREE.Group();
  entGroup.position.set(-16.5, 0.16, 11);
  addPlinth(entGroup, 16.4, 12.2, 0x059669);

  const entLvl = Math.max(1, options.levels.entrenamiento ?? 1);
  const entH = 4.0 + Math.min(4.2, entLvl * 0.08);
  const entWallMat = new THREE.MeshStandardMaterial({
    map: createFacadeCladdingTexture('#d1fae5', '#10b981', maxAniso),
    roughness: 0.42,
    metalness: 0.2,
  });

  const entBody = new THREE.Mesh(new THREE.BoxGeometry(11.8, entH, 8.2), entWallMat);
  entBody.position.set(-0.6, 0.34 + entH * 0.5, -0.5);
  entBody.castShadow = true;
  entBody.receiveShadow = true;
  entGroup.add(entBody);

  // Cúpula geodésica de simulador de fuerza G en la cubierta
  const simDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshPhysicalMaterial({ color: 0x047857, roughness: 0.18, metalness: 0.45, clearcoat: 0.9 })
  );
  simDome.position.set(-0.6, 0.34 + entH, -0.5);
  simDome.castShadow = true;
  entGroup.add(simDome);

  // Pista roja de sprint físico exterior junto al centro
  const sprintTrack = new THREE.Mesh(
    new THREE.BoxGeometry(14.0, 0.05, 1.8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.88 })
  );
  sprintTrack.position.set(0, 0.37, 4.75);
  entGroup.add(sprintTrack);

  const entSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.5),
    createBuildingSignMat('ENTRENAMIENTO', `NIVEL ${entLvl} · PILOTO`, '#34d399', maxAniso)
  );
  entSign.position.set(-0.6, 0.34 + entH * 0.76, 3.66);
  entGroup.add(entSign);

  registerHit('entrenamiento', entGroup, 16.4, entH + 4.5, 12.2);
  root.add(entGroup);

  // =========================================================================
  // 4. FIABILIDAD (Sureste: x=16.5, z=11) — Rose #e11d48
  // =========================================================================
  const fiaGroup = new THREE.Group();
  fiaGroup.position.set(16.5, 0.16, 11);
  addPlinth(fiaGroup, 16.4, 12.2, 0xe11d48);

  const fiaLvl = Math.max(1, options.levels.fiabilidad ?? 1);
  const fiaH = 4.2 + Math.min(4.2, fiaLvl * 0.08);
  const fiaWallMat = new THREE.MeshStandardMaterial({
    map: createFacadeCladdingTexture('#ffe4e6', '#e11d48', maxAniso),
    roughness: 0.4,
    metalness: 0.3,
  });

  const fiaBody = new THREE.Mesh(new THREE.BoxGeometry(12.8, fiaH, 8.6), fiaWallMat);
  fiaBody.position.y = 0.34 + fiaH * 0.5;
  fiaBody.castShadow = true;
  fiaBody.receiveShadow = true;
  fiaGroup.add(fiaBody);

  // Pórtico grúa exterior de reparaciones (Chasis, Motor, Alerones)
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.32, metalness: 0.55 });
  [-5.2, 5.2].forEach((gx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, fiaH + 1.8, 0.45), gantryMat);
    leg.position.set(gx, 0.34 + (fiaH + 1.8) * 0.5, 4.7);
    leg.castShadow = true;
    fiaGroup.add(leg);
  });
  const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.52, 0.65), gantryMat);
  gantryBeam.position.set(0, 0.34 + fiaH + 1.65, 4.7);
  fiaGroup.add(gantryBeam);

  // Monoplaza/Vehículo en bahía de inspección frente al taller
  const bayCar = buildVehicleByDiscipline(options.carClass, options.livery, 2);
  bayCar.group.position.set(0, 0.38, 5.0);
  bayCar.group.scale.setScalar(0.68);
  bayCar.group.rotation.y = Math.PI * 0.16;
  fiaGroup.add(bayCar.group);

  // Cajas de repuestos de Chasis / Motor / Alerones
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
  [-4.4, -3.1].forEach((cx) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 1.2), crateMat);
    crate.position.set(cx, 0.76, 4.7);
    crate.castShadow = true;
    fiaGroup.add(crate);
  });

  const fiaSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.5),
    createBuildingSignMat('FIABILIDAD', `NIVEL ${fiaLvl} · TALLER 3D`, '#fb7185', maxAniso)
  );
  fiaSign.position.set(0, 0.34 + fiaH * 0.76, 4.36);
  fiaGroup.add(fiaSign);

  registerHit('fiabilidad', fiaGroup, 16.4, fiaH + 4, 12.2);
  root.add(fiaGroup);

  // =========================================================================
  // 5. CAMIONES LOGÍSTICOS Y DE OBRA CIRCULANDO EN BUCLE REAL
  // =========================================================================
  interface LoopTruck {
    group: THREE.Group;
    speed: number;
    offset: number;
  }
  const truckSpecs = [
    { body: 0xf59e0b, cab: 0x0284c7, speed: 6.8, offset: 0 },
    { body: 0xe2e8f0, cab: 0x10b981, speed: 5.9, offset: 0.25 },
    { body: 0x38bdf8, cab: 0x0f172a, speed: 7.4, offset: 0.52 },
    { body: 0xf43f5e, cab: 0xfacc15, speed: 6.2, offset: 0.78 },
  ];
  const trucks: LoopTruck[] = truckSpecs.map((spec) => {
    const tg = buildLogisticsTruck(spec.body, spec.cab);
    root.add(tg);
    return { group: tg, speed: spec.speed, offset: spec.offset };
  });

  // Ruta perimetral rectangular limpia [-34..34] x [-26.5..26.5]
  const loopHalfW = 34;
  const loopHalfD = 26.5;
  const segTop = loopHalfW * 2;
  const segSide = loopHalfD * 2;
  const totalPerim = (segTop + segSide) * 2;

  const samplePerimeterLoop = (distRaw: number, target: THREE.Vector3): number => {
    const d = ((distRaw % totalPerim) + totalPerim) % totalPerim;
    if (d < segTop) {
      target.set(-loopHalfW + d, 0.18, -loopHalfD);
      return Math.PI / 2;
    }
    if (d < segTop + segSide) {
      target.set(loopHalfW, 0.18, -loopHalfD + (d - segTop));
      return 0;
    }
    if (d < segTop * 2 + segSide) {
      target.set(loopHalfW - (d - segTop - segSide), 0.18, loopHalfD);
      return -Math.PI / 2;
    }
    target.set(-loopHalfW, 0.18, loopHalfD - (d - segTop * 2 - segSide));
    return Math.PI;
  };

  // =========================================================================
  // 6. TRABAJADORES E INGENIEROS ANIMADOS EN CADA ZONA
  // =========================================================================
  const workerConfigs = [
    { cx: -16.5, cz: -4.2, rx: 4.5, rz: 0.9, vest: 0xf59e0b, helmet: 0xfacc15, speed: 1.4, phase: 0 },
    { cx: -16.5, cz: -4.2, rx: 3.6, rz: 0.7, vest: 0x0284c7, helmet: 0xffffff, speed: -1.1, phase: 2.1 },
    { cx: 16.5, cz: -4.2, rx: 4.4, rz: 0.8, vest: 0xf97316, helmet: 0xfef08a, speed: 1.3, phase: 1.1 },
    { cx: -16.5, cz: 15.8, rx: 5.2, rz: 0.7, vest: 0x10b981, helmet: 0xffffff, speed: 1.7, phase: 0.5 },
    { cx: -16.5, cz: 15.8, rx: 4.0, rz: 0.6, vest: 0x0ea5e9, helmet: 0xfacc15, speed: -1.5, phase: 3.2 },
    { cx: 16.5, cz: 16.0, rx: 4.8, rz: 0.9, vest: 0xe11d48, helmet: 0xffffff, speed: 1.25, phase: 2.5 },
    { cx: 16.5, cz: 16.0, rx: 3.2, rz: 0.8, vest: 0xf59e0b, helmet: 0xfacc15, speed: -1.35, phase: 0.8 },
  ];
  const workers = workerConfigs.map((wc) => {
    const wg = buildCampusWorker(wc.vest, wc.helmet);
    root.add(wg);
    return { ...wc, group: wg };
  });

  // =========================================================================
  // 7. EFECTO CLASH OF CLANS EN 3D (Estrellas doradas + Aros expansivos)
  // =========================================================================
  const burstGroup = new THREE.Group();
  burstGroup.visible = false;
  root.add(burstGroup);

  const ringMat1 = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.4, 36), ringMat1);
  shockRing.rotation.x = -Math.PI / 2;
  burstGroup.add(shockRing);

  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.55, 0.24), {
    depth: 0.16,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 2,
  });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.85,
  });
  const STAR_COUNT = 16;
  const starSeeds = Array.from({ length: STAR_COUNT }, (_, i) => ({
    angle: (i / STAR_COUNT) * Math.PI * 2,
    radius: 2.2 + (i % 3) * 1.4,
    vy: 5.5 + (i % 4) * 1.4,
    spin: (i % 2 === 0 ? 1 : -1) * (3 + (i % 3)),
  }));
  const starInst = new THREE.InstancedMesh(starGeo, starMat, STAR_COUNT);
  starInst.frustumCulled = false;
  burstGroup.add(starInst);

  let burstTimer = 0;
  const BURST_DURATION = 2.0;

  const buildings: Record<OnlineHQBuildingId, OnlineHQCampusBuildingTarget> = {
    inteligencia: {
      id: 'inteligencia',
      group: intGroup,
      center: new THREE.Vector3(-16.5, 3.2, -11),
      cameraOffset: new THREE.Vector3(-16.5, 16, 8),
      baseScaleY: 1,
      springTimer: 0,
      spinner: intRadarPivot,
    },
    tecnologia: {
      id: 'tecnologia',
      group: tecGroup,
      center: new THREE.Vector3(16.5, 3.2, -11),
      cameraOffset: new THREE.Vector3(16.5, 16, 8),
      baseScaleY: 1,
      springTimer: 0,
      flap: drsPivot,
    },
    entrenamiento: {
      id: 'entrenamiento',
      group: entGroup,
      center: new THREE.Vector3(-16.5, 3.0, 11),
      cameraOffset: new THREE.Vector3(-16.5, 15, 29),
      baseScaleY: 1,
      springTimer: 0,
    },
    fiabilidad: {
      id: 'fiabilidad',
      group: fiaGroup,
      center: new THREE.Vector3(16.5, 3.0, 11),
      cameraOffset: new THREE.Vector3(16.5, 15, 29),
      baseScaleY: 1,
      springTimer: 0,
    },
  };

  const triggerUpgradeBurst = (id: OnlineHQBuildingId) => {
    const b = buildings[id];
    burstGroup.position.set(b.center.x, 0.5, b.center.z);
    burstGroup.visible = true;
    burstTimer = BURST_DURATION;
    b.springTimer = 0.85;
  };

  const _tmpTruckPos = new THREE.Vector3();

  const update = (dt: number, elapsed: number) => {
    // Rotación de radar y flap DRS
    if (buildings.inteligencia.spinner) {
      buildings.inteligencia.spinner.rotation.y += dt * 1.15;
    }
    if (buildings.tecnologia.flap) {
      buildings.tecnologia.flap.rotation.x = Math.sin(elapsed * 2.1) * 0.34;
    }

    // Rebote elástico en edificios recién mejorados
    (Object.values(buildings) as OnlineHQCampusBuildingTarget[]).forEach((b) => {
      if (b.springTimer > 0) {
        b.springTimer = Math.max(0, b.springTimer - dt);
        const p = 1 - b.springTimer / 0.85;
        const bounce = Math.sin(p * Math.PI * 3) * (1 - p) * 0.14;
        b.group.scale.set(1 + bounce * 0.3, 1 + bounce, 1 + bounce * 0.3);
      } else if (b.group.scale.y !== 1) {
        b.group.scale.set(1, 1, 1);
      }
    });

    // Camiones circulando continuamente por la vía perimetral
    trucks.forEach((tr) => {
      const dist = tr.offset * totalPerim + elapsed * tr.speed;
      const yaw = samplePerimeterLoop(dist, _tmpTruckPos);
      tr.group.position.copy(_tmpTruckPos);
      tr.group.rotation.y = yaw;
    });

    // Trabajadores e ingenieros caminando alrededor de sus áreas
    workers.forEach((wk) => {
      const a = elapsed * wk.speed + wk.phase;
      const x = wk.cx + Math.cos(a) * wk.rx;
      const z = wk.cz + Math.sin(a) * wk.rz;
      const dx = -Math.sin(a) * wk.rx * wk.speed;
      const dz = Math.cos(a) * wk.rz * wk.speed;
      wk.group.position.set(x, 0.5 + Math.abs(Math.sin(elapsed * 7 + wk.phase)) * 0.08, z);
      wk.group.rotation.y = Math.atan2(dx, dz);
    });

    // Animación 3D de estrellas doradas y anillo de choque al mejorar
    if (burstTimer > 0) {
      burstTimer = Math.max(0, burstTimer - dt);
      const t = 1 - burstTimer / BURST_DURATION;
      shockRing.scale.setScalar(1 + t * 2.8);
      shockRing.position.y = 0.25 + t * 5.2;
      ringMat1.opacity = Math.max(0, (1 - t) * 0.9);

      for (let i = 0; i < STAR_COUNT; i++) {
        const s = starSeeds[i];
        const r = s.radius * (0.4 + t * 1.45);
        const h = 1.6 + s.vy * t - 2.2 * t * t;
        const sc = Math.max(0.01, (1 - t * 0.85) * (0.7 + Math.sin(t * Math.PI) * 0.6));
        _dummy.position.set(Math.cos(s.angle + t * 1.4) * r, h, Math.sin(s.angle + t * 1.4) * r);
        _dummy.rotation.set(t * 2, s.spin * t, t * 1.5);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        starInst.setMatrixAt(i, _dummy.matrix);
      }
      starInst.instanceMatrix.needsUpdate = true;

      if (burstTimer <= 0) {
        burstGroup.visible = false;
      }
    }
  };

  update(0, 0);

  return { root, buildings, hitMeshes, triggerUpgradeBurst, update };
}
