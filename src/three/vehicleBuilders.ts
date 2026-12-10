import * as THREE from 'three';
import { CarLivery, DisciplineId, TyreCompoundId } from '../types';
import { buildProceduralF1Car, ProceduralF1Handle } from './f1Builder';

const VEHICLE_COMPOUND_HEX: Record<TyreCompoundId, number> = {
  S: 0xef4444,
  M: 0xfacc15,
  H: 0xf8fafc,
  W: 0x0ea5e9,
};

function createCarbonMicroPixelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y += 4) {
    for (let x = 0; x < 64; x += 4) {
      const even = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = even ? '#242938' : '#10131b';
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createBodyworkPanelTexture(numberText: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base blanca neutra para multiplicar limpiamente por el color de pintura del equipo
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  // Micro-remaches y líneas de paneles de carrocería
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 32; i < 256; i += 48) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Bandas racing sutiles
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.24;
  ctx.fillRect(108, 0, 14, 256);
  ctx.fillRect(134, 0, 14, 256);
  ctx.globalAlpha = 1;

  // Placa con dorsal en pixel crisp
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(88, 92, 80, 62);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(91, 95, 74, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberText || '27', 128, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function finishParams(finish: CarLivery['finish']) {
  if (finish === 'brillo') {
    return { roughness: 0.16, metalness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.06 };
  }
  if (finish === 'carbono') {
    return { roughness: 0.42, metalness: 0.55, clearcoat: 0.38, clearcoatRoughness: 0.25 };
  }
  return { roughness: 0.72, metalness: 0.15, clearcoat: 0.05, clearcoatRoughness: 0.6 };
}

/**
 * Vehículo GT & Turismos (carrocería cerrada coupé, pasos de rueda ensanchados,
 * splitter frontal, alerón GT cuello de cisne, faros LED de resistencia y pilotos traseros).
 */
export function buildProceduralGTCar(livery: CarLivery): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);
  const carbonTex = createCarbonMicroPixelTexture();
  const bodyTex = createBodyworkPanelTexture(livery.number, livery.accentColor);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    map: bodyTex,
    ...fp,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.secondaryColor),
    roughness: Math.min(0.85, fp.roughness + 0.14),
    metalness: 0.28,
    clearcoat: fp.clearcoat * 0.65,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.9,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x071722,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.22,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x151519,
    roughness: 0.88,
    metalness: 0.04,
  });
  const tyreStripeMat = new THREE.MeshStandardMaterial({
    color: VEHICLE_COMPOUND_HEX.M,
    emissive: VEHICLE_COMPOUND_HEX.M,
    emissiveIntensity: 0.16,
    roughness: 0.38,
    metalness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff1a1a,
    emissive: 0xff1e00,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  // 1. Splitter inferior + difusor trasero en carbono texturizado
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.09, 4.58), carbonMat);
  underbody.position.set(0, 0.16, 0.04);
  underbody.castShadow = true;
  underbody.receiveShadow = true;
  group.add(underbody);

  // Labio delantero aerodinámico + canards
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.05, 0.48), carbonMat);
  splitter.position.set(0, 0.13, 2.24);
  group.add(splitter);

  // 2. Silueta coupé GT3 esculpida mediante ExtrudeGeometry
  const gtProfile = new THREE.Shape();
  gtProfile.moveTo(-2.12, 0.2);
  gtProfile.lineTo(-2.06, 0.78); // zaga truncada
  gtProfile.lineTo(-1.35, 0.86); // maletero
  gtProfile.lineTo(-0.55, 1.24); // luna trasera fastback
  gtProfile.lineTo(0.28, 1.25); // techo
  gtProfile.lineTo(1.02, 0.82); // parabrisas delantero
  gtProfile.lineTo(2.05, 0.62); // capó ventilado
  gtProfile.lineTo(2.26, 0.28); // paragolpes frontal
  gtProfile.lineTo(2.2, 0.17);
  gtProfile.lineTo(-2.12, 0.17);
  gtProfile.closePath();

  const gtGeo = new THREE.ExtrudeGeometry(gtProfile, {
    depth: 1.58,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  gtGeo.translate(0, 0, -0.79);
  gtGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(gtGeo, primaryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 3. Parabrisas y ventanillas oscurecidas
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 0.86), glassMat);
  windshield.position.set(0, 0.99, 0.62);
  windshield.rotation.x = -0.68;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.92), glassMat);
  rearGlass.position.set(0, 1.03, -0.88);
  rearGlass.rotation.x = 0.52;
  group.add(rearGlass);

  // Toma de aire en el techo + salida NACA en capó
  const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.64), secondaryMat);
  roofScoop.position.set(0, 1.32, -0.15);
  group.add(roofScoop);

  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.56), carbonMat);
  hoodVent.position.set(0, 0.72, 1.48);
  hoodVent.rotation.x = 0.18;
  group.add(hoodVent);

  // 4. Ensanches de pasos de rueda (Widebody fenders) + faldones laterales
  [-0.86, 0.86].forEach((side) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 2.25), secondaryMat);
    skirt.position.set(side, 0.26, 0);
    group.add(skirt);

    [1.36, -1.36].forEach((wz) => {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.94), primaryMat);
      arch.position.set(side, 0.46, wz);
      arch.castShadow = true;
      group.add(arch);
    });
  });

  // 5. Faros delanteros LED amarillos GT & Barra trasera roja
  [-0.64, 0.64].forEach((hx) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.12), headlightMat);
    lamp.position.set(hx, 0.46, 2.22);
    group.add(lamp);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), taillightMat);
    tail.position.set(hx, 0.62, -2.14);
    group.add(tail);
  });

  // 6. Alerón GT trasero tipo cuello de cisne
  [-0.42, 0.42].forEach((sx) => {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.28), carbonMat);
    upright.position.set(sx, 1.0, -2.02);
    upright.rotation.x = -0.15;
    group.add(upright);
  });

  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.055, 0.36), accentMat);
  rearWing.position.set(0, 1.24, -2.12);
  rearWing.rotation.x = -0.18;
  rearWing.castShadow = true;
  group.add(rearWing);

  [-0.95, 0.95].forEach((ex) => {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.44), secondaryMat);
    endplate.position.set(ex, 1.21, -2.12);
    group.add(endplate);
  });

  // 7. 4 ruedas GT cerradas con discos y neumáticos
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelSpecs = [
    { x: -0.86, z: 1.36, radius: 0.34, width: 0.31 },
    { x: 0.86, z: 1.36, radius: 0.34, width: 0.31 },
    { x: -0.88, z: -1.36, radius: 0.35, width: 0.34 },
    { x: 0.88, z: -1.36, radius: 0.35, width: 0.34 },
  ];

  wheelSpecs.forEach((ws) => {
    const wg = new THREE.Group();
    wg.position.set(ws.x, ws.radius, ws.z);
    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 22);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    wg.add(tyre);

    const rimGeo = new THREE.CylinderGeometry(ws.radius * 0.64, ws.radius * 0.64, ws.width + 0.02, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    wg.add(rim);

    const stripeGeo = new THREE.TorusGeometry(ws.radius * 0.78, 0.018, 8, 22);
    stripeGeo.rotateY(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, tyreStripeMat);
    stripe.position.x = (ws.x > 0 ? 1 : -1) * (ws.width * 0.5 + 0.004);
    wg.add(stripe);

    group.add(wg);
    wheelMeshes.push(wg);
  });

  const updateLivery = (next: CarLivery) => {
    const nextFp = finishParams(next.finish);
    primaryMat.color.set(next.primaryColor);
    primaryMat.roughness = nextFp.roughness;
    primaryMat.metalness = nextFp.metalness;
    primaryMat.clearcoat = nextFp.clearcoat;
    secondaryMat.color.set(next.secondaryColor);
    accentMat.color.set(next.accentColor);
  };

  const updateTyreCompound = (compound: TyreCompoundId) => {
    const hex = VEHICLE_COMPOUND_HEX[compound] ?? VEHICLE_COMPOUND_HEX.M;
    tyreStripeMat.color.setHex(hex);
    tyreStripeMat.emissive.setHex(hex);
  };

  return { group, wheelMeshes, updateLivery, updateTyreCompound };
}

/**
 * Prototipo Hypercar / LMP de Resistencia 24H:
 * pasos de rueda esculpidos con branquias, cabina en lágrima, aleta dorsal continua,
 * faros láser dobles y difusor trasero de alta carga.
 */
export function buildProceduralEnduranceCar(livery: CarLivery): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);
  const carbonTex = createCarbonMicroPixelTexture();

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    ...fp,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.secondaryColor),
    roughness: Math.min(0.85, fp.roughness + 0.14),
    metalness: 0.32,
    clearcoat: fp.clearcoat * 0.65,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.22,
    metalness: 0.5,
    clearcoat: 0.92,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.28,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e2a38,
    roughness: 0.06,
    metalness: 0.9,
    clearcoat: 1.0,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x141418,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tyreStripeMat = new THREE.MeshStandardMaterial({
    color: VEHICLE_COMPOUND_HEX.M,
    emissive: VEHICLE_COMPOUND_HEX.M,
    emissiveIntensity: 0.18,
    roughness: 0.36,
    metalness: 0.25,
  });
  const laserLightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.5,
    roughness: 0.1,
  });
  const tailStripMat = new THREE.MeshStandardMaterial({
    color: 0xff1e00,
    emissive: 0xff1e00,
    emissiveIntensity: 2.2,
  });

  // 1. Suelo venturi + difusor largo LMP
  const floorGeo = new THREE.BoxGeometry(1.96, 0.08, 4.75);
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.set(0, 0.14, 0.05);
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 2. Pontones centrales esculpidos + cabina central tipo lágrima
  const tubProfile = new THREE.Shape();
  tubProfile.moveTo(-2.15, 0.18);
  tubProfile.lineTo(-1.95, 0.54);
  tubProfile.lineTo(-0.95, 0.72);
  tubProfile.lineTo(-0.35, 1.08);
  tubProfile.lineTo(0.45, 1.05);
  tubProfile.lineTo(1.25, 0.58);
  tubProfile.lineTo(2.34, 0.24);
  tubProfile.lineTo(2.3, 0.15);
  tubProfile.lineTo(-2.15, 0.15);
  tubProfile.closePath();

  const tubGeo = new THREE.ExtrudeGeometry(tubProfile, {
    depth: 0.94,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  tubGeo.translate(0, 0, -0.47);
  tubGeo.rotateY(-Math.PI / 2);
  const tubMesh = new THREE.Mesh(tubGeo, primaryMat);
  tubMesh.castShadow = true;
  tubMesh.receiveShadow = true;
  group.add(tubMesh);

  // Cúpula acristalada de cabina cerrada LMP
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), canopyGlassMat);
  canopy.scale.set(0.98, 0.64, 1.78);
  canopy.position.set(0, 0.88, 0.12);
  group.add(canopy);

  // 3. Cuatro grandes pasos de rueda Hypercar esculpidos (izq/der delante y detrás)
  const podProfile = new THREE.Shape();
  podProfile.moveTo(-2.22, 0.18);
  podProfile.lineTo(-2.12, 0.66);
  podProfile.lineTo(-1.12, 0.74);
  podProfile.lineTo(-0.4, 0.52);
  podProfile.lineTo(0.55, 0.5);
  podProfile.lineTo(1.2, 0.76);
  podProfile.lineTo(2.1, 0.68);
  podProfile.lineTo(2.32, 0.24);
  podProfile.lineTo(-2.22, 0.18);
  podProfile.closePath();

  const podGeo = new THREE.ExtrudeGeometry(podProfile, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  podGeo.translate(0, 0, -0.22);
  podGeo.rotateY(-Math.PI / 2);

  [-0.74, 0.74].forEach((px) => {
    const fender = new THREE.Mesh(podGeo, secondaryMat);
    fender.position.x = px;
    fender.castShadow = true;
    fender.receiveShadow = true;
    group.add(fender);

    // Faros láser dobles en el frontal de los pontones
    const laser = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.12), laserLightMat);
    laser.position.set(px, 0.46, 2.24);
    group.add(laser);
  });

  // 4. Gran aleta dorsal central (Endurance Shark Fin) conectada al alerón
  const finShape = new THREE.Shape();
  finShape.moveTo(-2.1, 0.55);
  finShape.lineTo(-2.1, 1.08);
  finShape.lineTo(-0.35, 1.06);
  finShape.lineTo(-0.35, 0.62);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.04, bevelEnabled: false });
  finGeo.translate(0, 0, -0.02);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, accentMat);
  finMesh.castShadow = true;
  group.add(finMesh);

  // 5. Alerón trasero ancho bi-plano de resistencia + tira LED trasera continua
  const rearWingMain = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.05, 0.34), primaryMat);
  rearWingMain.position.set(0, 1.12, -2.14);
  rearWingMain.rotation.x = -0.14;
  rearWingMain.castShadow = true;
  group.add(rearWingMain);

  const rearWingFlap = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.04, 0.2), accentMat);
  rearWingFlap.position.set(0, 1.21, -2.22);
  rearWingFlap.rotation.x = -0.32;
  group.add(rearWingFlap);

  [-0.96, 0.96].forEach((ex) => {
    const endp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.48), carbonMat);
    endp.position.set(ex, 0.94, -2.12);
    group.add(endp);
  });

  const rearLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.06), tailStripMat);
  rearLightBar.position.set(0, 0.48, -2.2);
  group.add(rearLightBar);

  // 6. Ruedas carenadas LMP
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelSpecs = [
    { x: -0.82, z: 1.44, radius: 0.35, width: 0.32 },
    { x: 0.82, z: 1.44, radius: 0.35, width: 0.32 },
    { x: -0.84, z: -1.44, radius: 0.36, width: 0.36 },
    { x: 0.84, z: -1.44, radius: 0.36, width: 0.36 },
  ];

  wheelSpecs.forEach((ws) => {
    const wg = new THREE.Group();
    wg.position.set(ws.x, ws.radius, ws.z);
    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 22);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    wg.add(tyre);

    const rimGeo = new THREE.CylinderGeometry(ws.radius * 0.58, ws.radius * 0.58, ws.width + 0.02, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    wg.add(rim);

    const stripeGeo = new THREE.TorusGeometry(ws.radius * 0.74, 0.02, 8, 22);
    stripeGeo.rotateY(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, tyreStripeMat);
    stripe.position.x = (ws.x > 0 ? 1 : -1) * (ws.width * 0.5 + 0.004);
    wg.add(stripe);

    group.add(wg);
    wheelMeshes.push(wg);
  });

  const updateLivery = (next: CarLivery) => {
    const nextFp = finishParams(next.finish);
    primaryMat.color.set(next.primaryColor);
    primaryMat.roughness = nextFp.roughness;
    primaryMat.metalness = nextFp.metalness;
    primaryMat.clearcoat = nextFp.clearcoat;
    secondaryMat.color.set(next.secondaryColor);
    accentMat.color.set(next.accentColor);
  };

  const updateTyreCompound = (compound: TyreCompoundId) => {
    const hex = VEHICLE_COMPOUND_HEX[compound] ?? VEHICLE_COMPOUND_HEX.M;
    tyreStripeMat.color.setHex(hex);
    tyreStripeMat.emissive.setHex(hex);
  };

  return { group, wheelMeshes, updateLivery, updateTyreCompound };
}

export function buildVehicleByDiscipline(
  discipline: DisciplineId,
  livery: CarLivery
): ProceduralF1Handle {
  if (discipline === 'gt') return buildProceduralGTCar(livery);
  if (discipline === 'resistencia') return buildProceduralEnduranceCar(livery);
  return buildProceduralF1Car(livery);
}
