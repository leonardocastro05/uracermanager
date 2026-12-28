import * as THREE from 'three';
import { CarLivery, DisciplineId, HelmetSkinId } from '../types';
import { disposeObject3D, ProceduralF1Handle } from './f1Builder';
import { buildProceduralHelmet } from './helmetBuilder';
import { buildVehicleByDiscipline } from './vehicleBuilders';

export interface OnlineGarage3DBuild {
  root: THREE.Group;
  syncVehicle: (discipline: DisciplineId, livery: CarLivery, seriesTierIndex?: number) => void;
  triggerStatPulse: (accentHex?: string) => void;
  update: (dt: number, elapsed: number, autoSpin: boolean) => void;
}

function createGarageFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Epoxi arquitectónico gris-azulado de alto contraste para destacar la laca PBR del coche
  ctx.fillStyle = '#c4cfdc';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const alt = (x / 64 + y / 64) % 2 === 0 ? '#cdd7e3' : '#bdc8d6';
      ctx.fillStyle = alt;
      ctx.fillRect(x + 1, y + 1, 62, 62);
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 64, 64);
    }
  }

  // Ruido mineral sutil para realismo de hormigón pulido epoxi
  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i >> 2) & 511;
    const py = (i >> 11) & 511;
    const h = Math.sin(px * 12.9898 + py * 78.233) * 43758.5453;
    const n = (h - Math.floor(h) - 0.5) * 14;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = maxAniso;
  return tex;
}

function createWallTelemetryScreenTexture(titleText = 'TELEMETRIA I+D · GARAJE 3D'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  // Gráficas de telemetría aero y motor
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 28; x <= 484; x += 14) {
    const y = 135 - Math.sin(x * 0.045) * 42 - Math.cos(x * 0.02) * 20;
    if (x === 28) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 28; x <= 484; x += 14) {
    const y = 175 - Math.cos(x * 0.032) * 30;
    if (x === 28) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(titleText, 26, 40);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildOnlineGarage3D(options: {
  discipline: DisciplineId;
  livery: CarLivery;
  maxAnisotropy: number;
  seriesTierIndex?: number;
  bannerTitle?: string;
  showHelmetStand?: boolean;
}): OnlineGarage3DBuild {
  const root = new THREE.Group();
  const maxAniso = options.maxAnisotropy;

  // 1. Suelo de taller de epoxi pulido reflectante con contraste equilibrado
  const floorTex = createGarageFloorTexture(maxAniso);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(32, 64),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.36,
      metalness: 0.14,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Sombra de contacto suave bajo el vehículo
  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 256;
  contactCanvas.height = 256;
  const cctx = contactCanvas.getContext('2d')!;
  const grad = cctx.createRadialGradient(128, 128, 22, 128, 128, 126);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.68)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 256, 256);
  const contactTex = new THREE.CanvasTexture(contactCanvas);
  const contactPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 6.2),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.025;
  root.add(contactPlane);

  // 2. Plataforma giratoria limpia de exhibición
  const turntableMat = new THREE.MeshStandardMaterial({
    color: 0xd6dfe9,
    roughness: 0.28,
    metalness: 0.32,
  });
  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.55, 0.06, 64), turntableMat);
  turntable.position.y = -0.02;
  turntable.receiveShadow = true;
  root.add(turntable);

  const ringMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.livery.primaryColor || '#0284c7'),
    emissive: new THREE.Color(options.livery.primaryColor || '#0284c7'),
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.5,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.032, 12, 72), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);

  // 3. Muros arquitectónicos del box (contraste limpio sin deslumbramiento) + vigas LED cenitales
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcad4e1, roughness: 0.62, metalness: 0.14 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.36, metalness: 0.72 });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.92,
    roughness: 0.2,
  });

  // Pared trasera del box
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 0.35), wallMat);
  backWall.position.set(0, 2.6, -6.4);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Columnas estructurales + franja superior de iluminación LED
  [-7.5, -2.5, 2.5, 7.5].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.25, 0.45), ribMat);
    col.position.set(px, 2.62, -6.2);
    col.castShadow = true;
    root.add(col);
  });

  // Pantalla de telemetría I+D en la pared trasera
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.1),
    new THREE.MeshStandardMaterial({
      map: createWallTelemetryScreenTexture(options.bannerTitle),
      emissive: 0x1e293b,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    })
  );
  screenMesh.position.set(0, 2.85, -6.18);
  root.add(screenMesh);

  // Pórtico superior de luminarias LED estilo túnel aero / pit bay
  [-2.6, 0, 2.6].forEach((lz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.16, 0.28), ribMat);
    beam.position.set(0, 4.95, lz);
    root.add(beam);

    const led = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.06, 0.18), ledStripMat);
    led.position.set(0, 4.86, lz);
    root.add(led);
  });

  // Armarios de herramientas y estación técnica izquierda
  const cabinetBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
  const drawerAccentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.45 });
  const toolBench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.9), cabinetBodyMat);
  toolBench.position.set(-4.6, 0.525, -5.6);
  toolBench.castShadow = true;
  root.add(toolBench);

  const drawerStrip = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.92), drawerAccentMat);
  drawerStrip.position.set(-4.6, 0.9, -5.6);
  root.add(drawerStrip);

  // Rack de neumáticos Pirelli-style (Blanco/Amarillo/Rojo/Azul) a la derecha del box
  const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 0.75), ribMat);
  rackFrame.position.set(4.8, 1.05, -5.6);
  rackFrame.castShadow = true;
  root.add(rackFrame);

  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const compoundCols = [0xef4444, 0xef4444, 0xfacc15, 0xfacc15, 0xf8fafc, 0x0ea5e9];
  compoundCols.forEach((hex, idx) => {
    const colGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 18);
    colGeo.rotateZ(Math.PI / 2);
    const ty = new THREE.Mesh(colGeo, tyreMat);
    const tx = 3.72 + idx * 0.42;
    ty.position.set(tx, 1.35, -5.45);
    ty.castShadow = true;
    root.add(ty);

    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.02, 8, 18),
      new THREE.MeshBasicMaterial({ color: hex })
    );
    stripe.rotation.y = Math.PI / 2;
    stripe.position.set(tx + 0.13, 1.35, -5.45);
    root.add(stripe);
  });

  // 4. Contenedor del vehículo 3D interactivo
  const carPivot = new THREE.Group();
  root.add(carPivot);

  let currentDisc: DisciplineId = options.discipline;
  let currentTierIdx = options.seriesTierIndex ?? 2;
  let currentLivery: CarLivery = options.livery;
  let carHandle: ProceduralF1Handle | null = buildVehicleByDiscipline(
    currentDisc,
    currentLivery,
    currentTierIdx
  );
  carPivot.add(carHandle.group);

  // 4b. Pedestal expositor para el casco 3D del piloto (visible en todas las disciplinas Online)
  let helmetStandPivot: THREE.Group | null = null;
  let activeStandHelmet: HelmetSkinId = options.livery.helmetSkin ?? 'default';

  const mountStandHelmet = (skin: HelmetSkinId, liv: CarLivery) => {
    if (!helmetStandPivot) return;
    while (helmetStandPivot.children.length > 0) {
      const child = helmetStandPivot.children[0];
      helmetStandPivot.remove(child);
      disposeObject3D(child);
    }
    const mesh = buildProceduralHelmet(skin, {
      primaryColor: liv.primaryColor,
      accentColor: liv.accentColor,
    });
    mesh.scale.setScalar(1.42);
    helmetStandPivot.add(mesh);
  };

  if (options.showHelmetStand) {
    const standGroup = new THREE.Group();
    standGroup.position.set(-1.95, 0.02, 1.5);

    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.06, 28),
      cabinetBodyMat
    );
    baseDisc.position.y = 0.03;
    baseDisc.castShadow = true;
    standGroup.add(baseDisc);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.052, 0.72, 16),
      ribMat
    );
    pillar.position.y = 0.39;
    pillar.castShadow = true;
    standGroup.add(pillar);

    const trayDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.04, 24),
      cabinetBodyMat
    );
    trayDisc.position.y = 0.76;
    standGroup.add(trayDisc);

    const trayRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 8, 28), ringMat);
    trayRing.rotation.x = Math.PI / 2;
    trayRing.position.y = 0.78;
    standGroup.add(trayRing);

    helmetStandPivot = new THREE.Group();
    helmetStandPivot.position.y = 0.99;
    mountStandHelmet(activeStandHelmet, options.livery);
    standGroup.add(helmetStandPivot);

    root.add(standGroup);
  }

  // 5. Anillo escáner 3D para feedback al invertir Puntos de Inteligencia o Reparar
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.78, 56), pulseMat);
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.visible = false;
  root.add(scanRing);

  let pulseTimer = 0;
  const PULSE_DURATION = 1.05;

  const syncVehicle = (discipline: DisciplineId, livery: CarLivery, seriesTierIndex = currentTierIdx) => {
    ringMat.color.set(livery.primaryColor || '#0284c7');
    ringMat.emissive.set(livery.primaryColor || '#0284c7');

    if (discipline !== currentDisc || seriesTierIndex !== currentTierIdx || !carHandle) {
      if (carHandle) {
        carPivot.remove(carHandle.group);
        disposeObject3D(carHandle.group);
      }
      currentDisc = discipline;
      currentTierIdx = seriesTierIndex;
      currentLivery = livery;
      carHandle = buildVehicleByDiscipline(discipline, livery, seriesTierIndex);
      carPivot.add(carHandle.group);
    } else {
      currentLivery = livery;
      carHandle.updateLivery(livery);
    }

    if (helmetStandPivot) {
      const nextHelmet: HelmetSkinId = livery.helmetSkin ?? 'default';
      if (nextHelmet !== activeStandHelmet || nextHelmet === 'default') {
        activeStandHelmet = nextHelmet;
        mountStandHelmet(nextHelmet, livery);
      }
    }
  };

  const triggerStatPulse = (accentHex = '#0ea5e9') => {
    pulseMat.color.set(accentHex);
    scanRing.visible = true;
    scanRing.position.y = 0.08;
    pulseTimer = PULSE_DURATION;
  };

  const update = (dt: number, elapsed: number, autoSpin: boolean) => {
    if (autoSpin) {
      carPivot.rotation.y += dt * 0.42;
      turntable.rotation.y += dt * 0.42;
    }

    if (helmetStandPivot) {
      helmetStandPivot.rotation.y += dt * 0.72;
      helmetStandPivot.position.y = 0.99 + Math.sin(elapsed * 2.4) * 0.02;
    }

    if (pulseTimer > 0) {
      pulseTimer = Math.max(0, pulseTimer - dt);
      const t = 1 - pulseTimer / PULSE_DURATION;
      scanRing.position.y = 0.06 + Math.sin(t * Math.PI) * 1.45;
      scanRing.scale.setScalar(0.92 + t * 0.25);
      pulseMat.opacity = Math.sin(t * Math.PI) * 0.78;
      if (pulseTimer <= 0) {
        scanRing.visible = false;
      }
    }

    // Sutil respiración en la intensidad de luz del aro
    ringMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 2.2) * 0.15;
  };

  return { root, syncVehicle, triggerStatPulse, update };
}
