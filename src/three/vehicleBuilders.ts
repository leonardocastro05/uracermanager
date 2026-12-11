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
 * Vehículo GT & Turismos con siluetas diferenciadas por división:
 * - tierIndex 0 (Turismos): berlina/sedán de turismos, altura mayor, parrilla vertical, alerón discreto.
 * - tierIndex 1 (GT4): coupé deportivo equilibrado, labio frontal sutil y alerón compacto.
 * - tierIndex 2 (GT3): carrocería widebody ensanchada, branquias en capó, alerón cuello de cisne.
 * - tierIndex 3 (Super GT2): aero extrema, splitter largo con canards, toma de techo y alerón bi-plano.
 */
export function buildProceduralGTCar(
  livery: CarLivery,
  tierIndex = 2
): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);
  const carbonTex = createCarbonMicroPixelTexture();
  const bodyTex = createBodyworkPanelTexture(livery.number, livery.accentColor);

  const clampedTier = Math.max(0, Math.min(3, Math.round(tierIndex)));
  const isTouring = clampedTier === 0;
  const isGT4 = clampedTier === 1;
  const isGT2 = clampedTier === 3;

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
    color: isTouring || isGT4 ? 0xf8fafc : 0xfef08a,
    emissive: isTouring || isGT4 ? 0xe0f2fe : 0xfde047,
    emissiveIntensity: isTouring ? 1.85 : 2.25,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff1a1a,
    emissive: 0xff1e00,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  // 1. Piso / splitter inferior (más alto y discreto en Turismo, extremo y ancho en GT2)
  const bodyWidth = isTouring ? 1.52 : isGT4 ? 1.58 : isGT2 ? 1.72 : 1.62;
  const underbodyWidth = isTouring ? 1.72 : isGT4 ? 1.84 : isGT2 ? 2.08 : 1.94;
  const rideY = isTouring ? 0.21 : isGT4 ? 0.18 : 0.15;

  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(underbodyWidth, 0.085, isTouring ? 4.44 : 4.62),
    carbonMat
  );
  underbody.position.set(0, rideY, 0.04);
  underbody.castShadow = true;
  underbody.receiveShadow = true;
  group.add(underbody);

  if (!isTouring) {
    const splitterDepth = isGT2 ? 0.64 : isGT4 ? 0.34 : 0.48;
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(underbodyWidth + (isGT2 ? 0.1 : 0.04), 0.05, splitterDepth),
      carbonMat
    );
    splitter.position.set(0, rideY - 0.02, isGT2 ? 2.3 : 2.24);
    group.add(splitter);
  }

  // Canards frontales agresivos exclusivos para GT3/GT2
  if (clampedTier >= 2) {
    [-underbodyWidth * 0.52, underbodyWidth * 0.52].forEach((cx) => {
      const canard = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.03, isGT2 ? 0.44 : 0.28),
        accentMat
      );
      canard.position.set(cx, 0.36, 1.96);
      canard.rotation.x = 0.22;
      group.add(canard);
    });
  }

  // 2. Silueta diferenciada: Sedán Turismo vs Coupé GT4/GT3 vs Super GT2 bajo y ancho
  const gtProfile = new THREE.Shape();
  if (isTouring) {
    // Berlina / Sedán de Turismos: capó recto, cabina alta con pilar C marcado y maletero corto
    gtProfile.moveTo(-2.06, 0.24);
    gtProfile.lineTo(-2.06, 0.88); // zaga vertical
    gtProfile.lineTo(-1.42, 0.94); // tapa maletero
    gtProfile.lineTo(-0.92, 1.35); // luneta trasera sedán
    gtProfile.lineTo(0.32, 1.36); // techo alto de turismo
    gtProfile.lineTo(0.95, 0.94); // parabrisas más erguido
    gtProfile.lineTo(2.08, 0.78); // capó plano
    gtProfile.lineTo(2.16, 0.32); // parrilla frontal recta
    gtProfile.lineTo(2.1, 0.22);
    gtProfile.lineTo(-2.06, 0.22);
  } else if (isGT4) {
    // Coupé GT4 limpio de serie
    gtProfile.moveTo(-2.08, 0.22);
    gtProfile.lineTo(-2.04, 0.8);
    gtProfile.lineTo(-1.38, 0.88);
    gtProfile.lineTo(-0.62, 1.26);
    gtProfile.lineTo(0.24, 1.27);
    gtProfile.lineTo(0.98, 0.85);
    gtProfile.lineTo(2.04, 0.68);
    gtProfile.lineTo(2.18, 0.3);
    gtProfile.lineTo(2.14, 0.2);
    gtProfile.lineTo(-2.08, 0.2);
  } else if (isGT2) {
    // Super GT2 ultra bajo, morro afilado y cola larga
    gtProfile.moveTo(-2.2, 0.17);
    gtProfile.lineTo(-2.14, 0.72);
    gtProfile.lineTo(-1.32, 0.82);
    gtProfile.lineTo(-0.48, 1.18);
    gtProfile.lineTo(0.34, 1.19);
    gtProfile.lineTo(1.12, 0.74);
    gtProfile.lineTo(2.16, 0.52);
    gtProfile.lineTo(2.34, 0.24);
    gtProfile.lineTo(2.26, 0.15);
    gtProfile.lineTo(-2.2, 0.15);
  } else {
    // GT3 estándar
    gtProfile.moveTo(-2.12, 0.2);
    gtProfile.lineTo(-2.06, 0.78);
    gtProfile.lineTo(-1.35, 0.86);
    gtProfile.lineTo(-0.55, 1.24);
    gtProfile.lineTo(0.28, 1.25);
    gtProfile.lineTo(1.02, 0.82);
    gtProfile.lineTo(2.05, 0.62);
    gtProfile.lineTo(2.26, 0.28);
    gtProfile.lineTo(2.2, 0.17);
    gtProfile.lineTo(-2.12, 0.17);
  }
  gtProfile.closePath();

  const gtGeo = new THREE.ExtrudeGeometry(gtProfile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: isTouring ? 0.05 : 0.08,
    bevelSize: isTouring ? 0.04 : 0.06,
    bevelSegments: 3,
  });
  gtGeo.translate(0, 0, -bodyWidth * 0.5);
  gtGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(gtGeo, primaryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 3. Parabrisas, ventanillas y parrilla delantera en Turismo
  const glassW = bodyWidth * 0.86;
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(glassW, isTouring ? 0.46 : 0.44, isTouring ? 0.78 : 0.88),
    glassMat
  );
  windshield.position.set(0, isTouring ? 1.1 : isGT2 ? 0.94 : 0.99, isTouring ? 0.62 : 0.62);
  windshield.rotation.x = isTouring ? -0.58 : -0.68;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(glassW * 0.96, 0.36, isTouring ? 0.74 : 0.94),
    glassMat
  );
  rearGlass.position.set(0, isTouring ? 1.14 : isGT2 ? 0.98 : 1.03, isTouring ? -1.14 : -0.88);
  rearGlass.rotation.x = isTouring ? 0.62 : 0.52;
  group.add(rearGlass);

  if (isTouring) {
    // Parrilla delantera oscura de coche de turismo + banda parasol superior
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 0.08), secondaryMat);
    frontGrille.position.set(0, 0.54, 2.16);
    group.add(frontGrille);
  }

  // Toma de aire en techo (GT3/GT2) y branquias en capó (GT4/GT3/GT2)
  if (clampedTier >= 2) {
    const roofScoop = new THREE.Mesh(
      new THREE.BoxGeometry(isGT2 ? 0.52 : 0.42, isGT2 ? 0.18 : 0.14, isGT2 ? 0.78 : 0.64),
      secondaryMat
    );
    roofScoop.position.set(0, isGT2 ? 1.27 : 1.32, -0.15);
    group.add(roofScoop);
  }

  if (clampedTier >= 1) {
    const hoodVent = new THREE.Mesh(
      new THREE.BoxGeometry(isGT2 ? 0.92 : 0.72, 0.08, isGT2 ? 0.66 : 0.52),
      carbonMat
    );
    hoodVent.position.set(0, isGT2 ? 0.66 : 0.74, 1.48);
    hoodVent.rotation.x = 0.18;
    group.add(hoodVent);
  }

  // 4. Faldones y ensanches laterales (discretos en Turismo, widebody marcado en GT3/GT2)
  const archX = isTouring ? 0.78 : isGT4 ? 0.83 : isGT2 ? 0.94 : 0.86;
  [-archX, archX].forEach((side) => {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(isTouring ? 0.12 : isGT2 ? 0.22 : 0.18, 0.24, 2.25),
      secondaryMat
    );
    skirt.position.set(side, rideY + 0.11, 0);
    group.add(skirt);

    [1.36, -1.36].forEach((wz) => {
      const arch = new THREE.Mesh(
        new THREE.BoxGeometry(isTouring ? 0.16 : isGT2 ? 0.32 : 0.26, 0.44, 0.94),
        primaryMat
      );
      arch.position.set(side, rideY + 0.3, wz);
      arch.castShadow = true;
      group.add(arch);
    });
  });

  // 5. Faros delanteros y pilotos traseros
  const lampX = isTouring ? 0.56 : 0.64;
  [-lampX, lampX].forEach((hx) => {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(isTouring ? 0.24 : 0.28, isTouring ? 0.15 : 0.12, 0.12),
      headlightMat
    );
    lamp.position.set(hx, isTouring ? 0.62 : 0.46, isTouring ? 2.13 : 2.22);
    group.add(lamp);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), taillightMat);
    tail.position.set(hx, isTouring ? 0.74 : 0.62, isTouring ? -2.08 : -2.14);
    group.add(tail);
  });

  // 6. Alerón trasero según división
  const wingWidth = isTouring ? 1.56 : isGT4 ? 1.72 : isGT2 ? 2.02 : 1.88;
  const wingY = isTouring ? 1.08 : isGT4 ? 1.12 : isGT2 ? 1.32 : 1.24;
  const wingZ = isTouring ? -1.96 : isGT2 ? -2.18 : -2.1;

  [-0.42, 0.42].forEach((sx) => {
    const upright = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, isTouring ? 0.24 : 0.46, 0.26),
      carbonMat
    );
    upright.position.set(sx, wingY - (isTouring ? 0.12 : 0.22), wingZ + 0.08);
    upright.rotation.x = isTouring ? 0.05 : -0.15;
    group.add(upright);
  });

  const rearWing = new THREE.Mesh(
    new THREE.BoxGeometry(wingWidth, 0.055, isTouring ? 0.26 : isGT2 ? 0.42 : 0.36),
    accentMat
  );
  rearWing.position.set(0, wingY, wingZ);
  rearWing.rotation.x = isTouring ? -0.1 : -0.18;
  rearWing.castShadow = true;
  group.add(rearWing);

  if (isGT2) {
    // Segundo plano superior del alerón bi-plano GT2 + difusor inferior
    const upperPlane = new THREE.Mesh(new THREE.BoxGeometry(wingWidth * 0.96, 0.045, 0.22), secondaryMat);
    upperPlane.position.set(0, wingY + 0.13, wingZ - 0.08);
    upperPlane.rotation.x = -0.28;
    group.add(upperPlane);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.26), carbonMat);
    diffuser.position.set(0, 0.24, -2.22);
    group.add(diffuser);
  }

  [-wingWidth * 0.51, wingWidth * 0.51].forEach((ex) => {
    const endplate = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, isTouring ? 0.2 : isGT2 ? 0.46 : 0.32, isGT2 ? 0.5 : 0.42),
      secondaryMat
    );
    endplate.position.set(ex, wingY - 0.02, wingZ);
    group.add(endplate);
  });

  // 7. 4 ruedas cerradas según ancho de ejes
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelX = isTouring ? 0.78 : isGT4 ? 0.83 : isGT2 ? 0.94 : 0.86;
  const wheelSpecs = [
    { x: -wheelX, z: 1.36, radius: 0.34, width: isTouring ? 0.27 : 0.31 },
    { x: wheelX, z: 1.36, radius: 0.34, width: isTouring ? 0.27 : 0.31 },
    { x: -wheelX - 0.02, z: -1.36, radius: 0.35, width: isTouring ? 0.28 : isGT2 ? 0.36 : 0.34 },
    { x: wheelX + 0.02, z: -1.36, radius: 0.35, width: isTouring ? 0.28 : isGT2 ? 0.36 : 0.34 },
  ];

  wheelSpecs.forEach((ws) => {
    const wg = new THREE.Group();
    wg.position.set(ws.x, ws.radius, ws.z);
    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 22);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    wg.add(tyre);

    const rimGeo = new THREE.CylinderGeometry(
      ws.radius * 0.64,
      ws.radius * 0.64,
      ws.width + 0.02,
      14
    );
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
  livery: CarLivery,
  seriesTierIndex = 2
): ProceduralF1Handle {
  if (discipline === 'gt') return buildProceduralGTCar(livery, seriesTierIndex);
  if (discipline === 'resistencia') return buildProceduralEnduranceCar(livery);
  return buildProceduralF1Car(livery);
}
