import * as THREE from 'three';
import { CarLivery, DisciplineId, TyreCompoundId } from '../types';
import { buildProceduralF1Car, ProceduralF1Handle } from './f1Builder';
import { createCarContactAOShadow, getCarPaintFlakeMaps } from './proceduralTextures';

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
    return {
      roughness: 0.12,
      metalness: 0.46,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      envMapIntensity: 1.38,
      reflectivity: 1.0,
    };
  }
  if (finish === 'carbono') {
    return {
      roughness: 0.36,
      metalness: 0.6,
      clearcoat: 0.52,
      clearcoatRoughness: 0.19,
      envMapIntensity: 1.15,
      reflectivity: 0.85,
    };
  }
  return {
    roughness: 0.64,
    metalness: 0.18,
    clearcoat: 0.12,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.85,
    reflectivity: 0.5,
  };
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
  const flakeMaps = getCarPaintFlakeMaps();

  const clampedTier = Math.max(0, Math.min(3, Math.round(tierIndex)));
  const isTouring = clampedTier === 0;
  const isGT4 = clampedTier === 1;
  const isGT2 = clampedTier === 3;

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    map: bodyTex,
    normalMap: flakeMaps.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughnessMap: flakeMaps.roughnessMap,
    ...fp,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.secondaryColor),
    normalMap: flakeMaps.normalMap,
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughness: Math.min(0.82, fp.roughness + 0.1),
    metalness: 0.36,
    clearcoat: fp.clearcoat * 0.82,
    clearcoatRoughness: Math.min(0.45, fp.clearcoatRoughness + 0.03),
    envMapIntensity: fp.envMapIntensity * 0.92,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.17,
    metalness: 0.54,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.32,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.54,
    metalness: 0.3,
    envMapIntensity: 0.9,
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
  bodyMesh.name = 'ext_gt_body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 3. Parabrisas, ventanillas y parrilla delantera en Turismo
  const glassW = bodyWidth * 0.86;
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(glassW, isTouring ? 0.46 : 0.44, isTouring ? 0.78 : 0.88),
    glassMat
  );
  windshield.name = 'ext_gt_windshield';
  windshield.position.set(0, isTouring ? 1.1 : isGT2 ? 0.94 : 0.99, isTouring ? 0.62 : 0.62);
  windshield.rotation.x = isTouring ? -0.58 : -0.68;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(glassW * 0.96, 0.36, isTouring ? 0.74 : 0.94),
    glassMat
  );
  rearGlass.name = 'ext_gt_rearglass';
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
    roofScoop.name = 'ext_gt_roofscoop';
    roofScoop.position.set(0, isGT2 ? 1.27 : 1.32, -0.15);
    group.add(roofScoop);
  }

  if (clampedTier >= 1) {
    const hoodVent = new THREE.Mesh(
      new THREE.BoxGeometry(isGT2 ? 0.92 : 0.72, 0.08, isGT2 ? 0.66 : 0.52),
      carbonMat
    );
    hoodVent.name = 'ext_gt_hoodvent';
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

  group.add(createCarContactAOShadow(2.48, 5.25));
  return { group, wheelMeshes, updateLivery, updateTyreCompound };
}

/**
 * Prototipo Hypercar / LMP de Resistencia 24H (Rediseño Alta Fidelidad):
 * monocasco esculpido con textura dorsal y franjas racing, splitter con canards,
 * pasos de rueda con branquias aerodinámicas, cúpula de cabina con refuerzo central y toma de techo,
 * retrovisores en tallos de carbono, aleta dorsal escalonada, alerón bi-plano cuello de cisne,
 * difusor trasero con aletas, escapes metálicos, luz LED trasera + luz de lluvia FIA,
 * faros láser cuádruples con DRL y llantas forjadas de 5 radios con disco y pinza de freno.
 */
export function buildProceduralEnduranceCar(livery: CarLivery): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);
  const carbonTex = createCarbonMicroPixelTexture();
  const bodyTex = createBodyworkPanelTexture(livery.number, livery.accentColor);
  const flakeMaps = getCarPaintFlakeMaps();

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    map: bodyTex,
    normalMap: flakeMaps.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughnessMap: flakeMaps.roughnessMap,
    ...fp,
  });
  const solidPrimaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    normalMap: flakeMaps.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughnessMap: flakeMaps.roughnessMap,
    ...fp,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.secondaryColor),
    normalMap: flakeMaps.normalMap,
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughness: Math.min(0.82, fp.roughness + 0.1),
    metalness: 0.38,
    clearcoat: fp.clearcoat * 0.85,
    clearcoatRoughness: Math.min(0.45, fp.clearcoatRoughness + 0.03),
    envMapIntensity: fp.envMapIntensity * 0.94,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.16,
    metalness: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.038,
    envMapIntensity: 1.35,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.32,
    envMapIntensity: 0.94,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x071b28,
    roughness: 0.05,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.2,
    metalness: 0.92,
  });
  const brakeDiscMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.85,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.28,
    metalness: 0.45,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x131418,
    roughness: 0.88,
    metalness: 0.04,
  });
  const tyreStripeMat = new THREE.MeshStandardMaterial({
    color: VEHICLE_COMPOUND_HEX.M,
    emissive: VEHICLE_COMPOUND_HEX.M,
    emissiveIntensity: 0.2,
    roughness: 0.35,
    metalness: 0.25,
  });
  const laserLightMat = new THREE.MeshStandardMaterial({
    color: 0xf0f9ff,
    emissive: 0xbae6fd,
    emissiveIntensity: 2.8,
    roughness: 0.08,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 2.2,
    roughness: 0.12,
  });
  const tailStripMat = new THREE.MeshStandardMaterial({
    color: 0xff1e00,
    emissive: 0xff1e00,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  // 1. Suelo venturi escalonado + splitter delantero prominente con patines laterales
  const undertray = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 4.78), carbonMat);
  undertray.position.set(0, 0.11, 0.02);
  undertray.castShadow = true;
  undertray.receiveShadow = true;
  group.add(undertray);

  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.045, 0.62), carbonMat);
  frontSplitter.position.set(0, 0.1, 2.24);
  frontSplitter.castShadow = true;
  group.add(frontSplitter);

  const splitterEdge = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.025, 0.1), accentMat);
  splitterEdge.position.set(0, 0.115, 2.52);
  group.add(splitterEdge);

  // Bargeboards / faldones laterales esculpidos con filo de acento
  [-0.99, 0.99].forEach((sx) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 2.25), carbonMat);
    skirt.position.set(sx, 0.16, -0.02);
    group.add(skirt);

    const skirtTrim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 1.85), accentMat);
    skirtTrim.position.set(sx + (sx > 0 ? 0.02 : -0.02), 0.19, -0.05);
    group.add(skirtTrim);

    // Canards / diveplanes frontales dobles
    const canardTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.34), accentMat);
    canardTop.position.set(sx + (sx > 0 ? 0.02 : -0.02), 0.36, 2.1);
    canardTop.rotation.z = sx > 0 ? -0.18 : 0.18;
    canardTop.rotation.x = 0.16;
    group.add(canardTop);

    const canardLow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.38), carbonMat);
    canardLow.position.set(sx + (sx > 0 ? 0.03 : -0.03), 0.24, 2.16);
    canardLow.rotation.z = sx > 0 ? -0.12 : 0.12;
    group.add(canardLow);
  });

  // 2. Monocasco central esculpido con morro afilado y cubierta motor trasera
  const tubProfile = new THREE.Shape();
  tubProfile.moveTo(-2.22, 0.16);
  tubProfile.lineTo(-2.14, 0.44);
  tubProfile.lineTo(-1.55, 0.66);
  tubProfile.lineTo(-0.82, 0.82);
  tubProfile.lineTo(-0.34, 1.07);
  tubProfile.lineTo(0.46, 1.04);
  tubProfile.lineTo(1.12, 0.66);
  tubProfile.lineTo(1.86, 0.45);
  tubProfile.lineTo(2.44, 0.24);
  tubProfile.lineTo(2.38, 0.14);
  tubProfile.lineTo(-2.22, 0.14);
  tubProfile.closePath();

  const tubGeo = new THREE.ExtrudeGeometry(tubProfile, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 3,
  });
  tubGeo.translate(0, 0, -0.46);
  tubGeo.rotateY(-Math.PI / 2);
  const tubMesh = new THREE.Mesh(tubGeo, primaryMat);
  tubMesh.name = 'ext_hyp_tub';
  tubMesh.castShadow = true;
  tubMesh.receiveShadow = true;
  group.add(tubMesh);

  // Franja aerodinámica dorsal sobre capó delantero
  const noseAccent = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 1.1), accentMat);
  noseAccent.name = 'ext_hyp_noseaccent';
  noseAccent.position.set(0, 0.45, 1.65);
  noseAccent.rotation.x = 0.26;
  group.add(noseAccent);

  // Cúpula acristalada de cabina cerrada LMP en forma de lágrima + espina dorsal de carbono + toma de aire superior
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 16), canopyGlassMat);
  canopy.name = 'ext_hyp_canopy';
  canopy.scale.set(0.98, 0.62, 1.84);
  canopy.position.set(0, 0.89, 0.14);
  group.add(canopy);

  const windshieldRib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.72), carbonMat);
  windshieldRib.name = 'ext_hyp_rib';
  windshieldRib.position.set(0, 1.03, 0.56);
  windshieldRib.rotation.x = 0.48;
  group.add(windshieldRib);

  const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.78), solidPrimaryMat);
  roofScoop.name = 'ext_hyp_roofscoop';
  roofScoop.position.set(0, 1.12, -0.22);
  roofScoop.castShadow = true;
  group.add(roofScoop);

  const roofScoopInlet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), carbonMat);
  roofScoopInlet.name = 'ext_hyp_roofinlet';
  roofScoopInlet.position.set(0, 1.12, 0.16);
  group.add(roofScoopInlet);

  // Retrovisores Hypercar montados sobre tallos aerodinámicos
  [-0.64, 0.64].forEach((mx) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.07), carbonMat);
    stalk.name = 'ext_hyp_mirror';
    stalk.position.set(mx * 0.84, 0.76, 0.58);
    stalk.rotation.z = mx > 0 ? 0.25 : -0.25;
    group.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.16), solidPrimaryMat);
    mirrorHousing.name = 'ext_hyp_mirror';
    mirrorHousing.position.set(mx, 0.81, 0.58);
    group.add(mirrorHousing);
  });

  // 3. Pasos de rueda Hypercar esculpidos, tomas laterales NACA y branquias sobre los arcos
  const podProfile = new THREE.Shape();
  podProfile.moveTo(-2.24, 0.16);
  podProfile.lineTo(-2.14, 0.68);
  podProfile.lineTo(-1.14, 0.76);
  podProfile.lineTo(-0.46, 0.54);
  podProfile.lineTo(0.48, 0.52);
  podProfile.lineTo(1.14, 0.78);
  podProfile.lineTo(2.08, 0.7);
  podProfile.lineTo(2.38, 0.24);
  podProfile.lineTo(-2.24, 0.16);
  podProfile.closePath();

  const podGeo = new THREE.ExtrudeGeometry(podProfile, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  podGeo.translate(0, 0, -0.23);
  podGeo.rotateY(-Math.PI / 2);

  [-0.75, 0.75].forEach((px) => {
    const fender = new THREE.Mesh(podGeo, secondaryMat);
    fender.position.x = px;
    fender.castShadow = true;
    fender.receiveShadow = true;
    group.add(fender);

    // Corona superior pintada en color principal sobre el paso de rueda
    const archCrownFront = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.92), solidPrimaryMat);
    archCrownFront.position.set(px, 0.76, 1.54);
    group.add(archCrownFront);

    const archCrownRear = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.95), solidPrimaryMat);
    archCrownRear.position.set(px, 0.75, -1.56);
    group.add(archCrownRear);

    // Branquias / louvres de ventilación sobre guardabarros delanteros y traseros
    for (let i = 0; i < 4; i++) {
      const fLouvre = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.06), carbonMat);
      fLouvre.position.set(px, 0.79, 1.72 - i * 0.14);
      fLouvre.rotation.x = 0.18;
      group.add(fLouvre);

      const rLouvre = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.06), carbonMat);
      rLouvre.position.set(px, 0.78, -1.32 - i * 0.14);
      rLouvre.rotation.x = 0.18;
      group.add(rLouvre);
    }

    // Boca de refrigeración lateral (sidepod intake) + marco acento
    const intakeVoid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.2), carbonMat);
    intakeVoid.position.set(px * 0.94, 0.4, 0.42);
    group.add(intakeVoid);

    const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.26), accentMat);
    intakeLip.position.set(px + (px > 0 ? 0.22 : -0.22), 0.4, 0.42);
    group.add(intakeLip);

    // Faros láser cuádruples con DRL superior afilado
    const headlightHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), carbonMat);
    headlightHousing.position.set(px, 0.45, 2.24);
    group.add(headlightHousing);

    const laserInner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), laserLightMat);
    laserInner.position.set(px - (px > 0 ? 0.07 : -0.07), 0.44, 2.3);
    group.add(laserInner);

    const laserOuter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), laserLightMat);
    laserOuter.position.set(px + (px > 0 ? 0.07 : -0.07), 0.44, 2.29);
    group.add(laserOuter);

    const drlBlade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.024, 0.08), drlMat);
    drlBlade.position.set(px, 0.51, 2.28);
    drlBlade.rotation.z = px > 0 ? 0.12 : -0.12;
    group.add(drlBlade);
  });

  // 4. Aleta dorsal escalonada Endurance Shark Fin con filo de acento
  const finShape = new THREE.Shape();
  finShape.moveTo(-2.12, 0.54);
  finShape.lineTo(-2.12, 1.14);
  finShape.lineTo(-1.15, 1.12);
  finShape.lineTo(-0.32, 1.16);
  finShape.lineTo(-0.32, 0.64);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.045, bevelEnabled: false });
  finGeo.translate(0, 0, -0.0225);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, carbonMat);
  finMesh.castShadow = true;
  group.add(finMesh);

  const finTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.055, 1.72), accentMat);
  finTopTrim.position.set(0, 1.14, -1.24);
  group.add(finTopTrim);

  // 5. Alerón trasero bi-plano con soportes cuello de cisne (swan-neck) + endplates detallados
  [-0.36, 0.36].forEach((sx) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.24), carbonMat);
    pylon.position.set(sx, 0.94, -2.02);
    pylon.rotation.x = 0.24;
    pylon.castShadow = true;
    group.add(pylon);
  });

  const rearWingMain = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.055, 0.36), solidPrimaryMat);
  rearWingMain.position.set(0, 1.12, -2.14);
  rearWingMain.rotation.x = -0.14;
  rearWingMain.castShadow = true;
  group.add(rearWingMain);

  const rearWingFlap = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.045, 0.21), accentMat);
  rearWingFlap.position.set(0, 1.22, -2.23);
  rearWingFlap.rotation.x = -0.34;
  group.add(rearWingFlap);

  [-0.98, 0.98].forEach((ex) => {
    const endp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.6, 0.52), carbonMat);
    endp.position.set(ex, 0.96, -2.12);
    endp.castShadow = true;
    group.add(endp);

    const endpStripe = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.09, 0.44), accentMat);
    endpStripe.position.set(ex, 1.12, -2.12);
    group.add(endpStripe);
  });

  // 6. Difusor trasero con aletas verticales, escapes gemelos, barra LED continua y luz de lluvia FIA
  const diffuserBox = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.2, 0.4), carbonMat);
  diffuserBox.position.set(0, 0.21, -2.26);
  group.add(diffuserBox);

  [-0.64, -0.32, 0, 0.32, 0.64].forEach((dx) => {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.44), carbonMat);
    strake.position.set(dx, 0.2, -2.28);
    group.add(strake);
  });

  [-0.3, 0.3].forEach((tx) => {
    const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.24, 14);
    exhaustGeo.rotateX(Math.PI / 2);
    const exhaust = new THREE.Mesh(exhaustGeo, alloyMat);
    exhaust.position.set(tx, 0.38, -2.28);
    group.add(exhaust);
  });

  const rearLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 0.06), tailStripMat);
  rearLightBar.position.set(0, 0.51, -2.24);
  group.add(rearLightBar);

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.06), tailStripMat);
  rainLight.position.set(0, 0.32, -2.42);
  group.add(rainLight);

  // 7. Ruedas carenadas forjadas de 5 radios + disco ventilado + pinza roja + banda de compuesto
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelSpecs = [
    { x: -0.83, z: 1.44, radius: 0.35, width: 0.32 },
    { x: 0.83, z: 1.44, radius: 0.35, width: 0.32 },
    { x: -0.85, z: -1.44, radius: 0.36, width: 0.36 },
    { x: 0.85, z: -1.44, radius: 0.36, width: 0.36 },
  ];

  wheelSpecs.forEach((ws) => {
    const sideSign = ws.x > 0 ? 1 : -1;

    // Conjunto estático de freno (disco + pinza roja) en el buje
    const discGeo = new THREE.CylinderGeometry(ws.radius * 0.48, ws.radius * 0.48, 0.04, 16);
    discGeo.rotateZ(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    disc.position.set(ws.x - sideSign * (ws.width * 0.12), ws.radius, ws.z);
    group.add(disc);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.1), caliperMat);
    caliper.position.set(ws.x - sideSign * (ws.width * 0.08), ws.radius + 0.06, ws.z - 0.1);
    group.add(caliper);

    // Grupo rotatorio de rueda
    const wg = new THREE.Group();
    wg.position.set(ws.x, ws.radius, ws.z);

    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 24);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    wg.add(tyre);

    const barrelGeo = new THREE.CylinderGeometry(ws.radius * 0.62, ws.radius * 0.62, ws.width + 0.015, 18, 1, true);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, carbonMat);
    wg.add(barrel);

    const hubCapGeo = new THREE.CylinderGeometry(ws.radius * 0.22, ws.radius * 0.22, ws.width + 0.03, 12);
    hubCapGeo.rotateZ(Math.PI / 2);
    const hubCap = new THREE.Mesh(hubCapGeo, alloyMat);
    wg.add(hubCap);

    const lockNutGeo = new THREE.CylinderGeometry(0.045, 0.045, ws.width + 0.045, 6);
    lockNutGeo.rotateZ(Math.PI / 2);
    const lockNut = new THREE.Mesh(lockNutGeo, accentMat);
    wg.add(lockNut);

    // 5 radios forjados en cara exterior
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.025, ws.radius * 0.56, 0.042), alloyMat);
      spoke.position.x = sideSign * (ws.width * 0.47);
      spoke.rotation.x = (s * Math.PI * 2) / 5;
      wg.add(spoke);
    }

    const stripeGeo = new THREE.TorusGeometry(ws.radius * 0.74, 0.022, 8, 24);
    stripeGeo.rotateY(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, tyreStripeMat);
    stripe.position.x = sideSign * (ws.width * 0.5 + 0.005);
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
    solidPrimaryMat.color.set(next.primaryColor);
    solidPrimaryMat.roughness = nextFp.roughness;
    solidPrimaryMat.metalness = nextFp.metalness;
    solidPrimaryMat.clearcoat = nextFp.clearcoat;
    secondaryMat.color.set(next.secondaryColor);
    accentMat.color.set(next.accentColor);
    lockNutColor(next.accentColor);
  };

  function lockNutColor(hex: string) {
    accentMat.color.set(hex);
  }

  const updateTyreCompound = (compound: TyreCompoundId) => {
    const hex = VEHICLE_COMPOUND_HEX[compound] ?? VEHICLE_COMPOUND_HEX.M;
    tyreStripeMat.color.setHex(hex);
    tyreStripeMat.emissive.setHex(hex);
  };

  group.add(createCarContactAOShadow(2.58, 5.5));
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
