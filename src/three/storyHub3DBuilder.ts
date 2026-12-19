import * as THREE from 'three';
import { CarLivery, DisciplineId } from '../types';
import { buildVehicleByDiscipline } from './vehicleBuilders';

export type StoryHubTargetId = 'team_hub' | 'garage' | 'sponsors' | 'training' | 'hq_east';

export interface StoryHubTargetMeta {
  id: StoryHubTargetId;
  group: THREE.Group;
  hitBox: THREE.Mesh;
  labelPos: THREE.Vector3;
  focusPos: THREE.Vector3;
  focusLookAt: THREE.Vector3;
  ringMesh: THREE.Mesh;
  accentColor: number;
}

export interface StoryHubCampusBuild {
  root: THREE.Group;
  targets: Record<StoryHubTargetId, StoryHubTargetMeta>;
  hitMeshes: THREE.Mesh[];
  update: (dt: number, elapsed: number, hoveredId: StoryHubTargetId | null) => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function makeTex(
  canvas: HTMLCanvasElement,
  opts: { srgb?: boolean; rx?: number; ry?: number; aniso?: number } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.rx ?? 1, opts.ry ?? 1);
  tex.anisotropy = opts.aniso ?? 4;
  return tex;
}

function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c914c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = (i * 67) % 256;
    const y = (i * 129 + Math.floor(i / 256) * 17) % 256;
    const v = ((i * 23) % 26) - 13;
    ctx.fillStyle = `rgb(${92 + v}, ${145 + v}, ${76 + Math.floor(v * 0.6)})`;
    ctx.fillRect(x, y, 2, 3);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 16);
  }
  return makeTex(c, { srgb: true, rx: 18, ry: 18, aniso: maxAniso });
}

function createAsphaltTexture(maxAniso: number, rx = 10, ry = 10): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = (i * 73) % 256;
    const y = (i * 149) % 256;
    const g = 45 + ((i * 19) % 24);
    ctx.fillStyle = `rgb(${g}, ${g + 7}, ${g + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return makeTex(c, { srgb: true, rx, ry, aniso: maxAniso });
}

function createCurtainGlassTex(tint: string, stripe: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, tint);
  grad.addColorStop(0.55, '#bae6fd');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle horizontal floor band & diagonal specular glint
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(95, 0);
  ctx.lineTo(35, 128);
  ctx.lineTo(-20, 128);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 58, 256, 8);
  return makeTex(c, { srgb: true, rx: 1, ry: 1, aniso: maxAniso });
}

function createSignCanvasTex(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAniso: number,
  arrowRight = false
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 144, 512, 16);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Inter, system-ui, sans-serif';
  ctx.textAlign = arrowRight ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, arrowRight ? 34 : 256, 68);

  ctx.fillStyle = '#e0f2fe';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, arrowRight ? 34 : 256, 114);

  if (arrowRight) {
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(418, 42);
    ctx.lineTo(486, 80);
    ctx.lineTo(418, 118);
    ctx.lineTo(418, 94);
    ctx.lineTo(392, 94);
    ctx.lineTo(392, 66);
    ctx.lineTo(418, 66);
    ctx.closePath();
    ctx.fill();
  }

  return makeTex(c, { srgb: true, rx: 1, ry: 1, aniso: maxAniso });
}

function createSkyDome(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#1d6eb5');
  g.addColorStop(0.38, '#5ca8e6');
  g.addColorStop(0.68, '#bfe4ff');
  g.addColorStop(0.84, '#ffe7c2');
  g.addColorStop(1, '#cde0e8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Soft golden sun glow near horizon
  const sun = ctx.createRadialGradient(340, 145, 6, 340, 145, 92);
  sun.addColorStop(0, 'rgba(255,252,230,0.95)');
  sun.addColorStop(0.35, 'rgba(255,220,145,0.45)');
  sun.addColorStop(1, 'rgba(255,220,145,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 256);

  // Airy clouds
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  for (let i = 0; i < 18; i++) {
    const cx = (i * 53 + 21) % 512;
    const cy = 58 + ((i * 29) % 72);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 + (i % 3) * 18, 7 + (i % 2) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(220, 32, 18),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

function makeHitBox(
  id: StoryHubTargetId,
  w: number,
  h: number,
  d: number,
  yCenter: number
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  mesh.position.set(0, yCenter, 0);
  mesh.userData.hubTargetId = id;
  return mesh;
}

function makeGlowRing(radius: number, colorHex: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.88, radius, 48), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  return ring;
}

function buildTeamHubBuilding(
  primaryColor: THREE.Color,
  maxAniso: number
): { group: THREE.Group; hitBox: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(-15, 0, -5);

  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.05 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
  const glassTex = createCurtainGlassTex('#0284c7', '#4f46e5', maxAniso);
  const glassMat = new THREE.MeshStandardMaterial({
    map: glassTex,
    roughness: 0.14,
    metalness: 0.65,
  });
  const indigoAccent = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.35, metalness: 0.25 });
  const roseAccent = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82, metalness: 0.05 });

  // Ground plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.35, 11.2), deckMat);
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Left Wing: PLANTILLA
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.4, 7.6), plasterMat);
  leftWing.position.set(-4.8, 3.05, 0);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  group.add(leftWing);

  const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.6, 0.2), glassMat);
  leftGlass.position.set(-4.8, 3.2, 3.85);
  group.add(leftGlass);

  const leftCrown = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.55, 8.0), indigoAccent);
  leftCrown.position.set(-4.8, 5.95, 0);
  leftCrown.castShadow = true;
  group.add(leftCrown);

  // Right Wing: MERCADO
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.6, 7.6), plasterMat);
  rightWing.position.set(4.8, 2.65, 0.2);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  group.add(rightWing);

  const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.1, 0.2), glassMat);
  rightGlass.position.set(4.8, 2.8, 4.05);
  group.add(rightGlass);

  const rightCrown = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.5, 8.0), roseAccent);
  rightCrown.position.set(4.8, 5.15, 0.2);
  rightCrown.castShadow = true;
  group.add(rightCrown);

  // Connecting skybridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.1, 4.2), darkTrimMat);
  bridge.position.set(0, 4.1, -0.3);
  bridge.castShadow = true;
  group.add(bridge);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.35, 4.32), glassMat);
  bridgeGlass.position.set(0, 4.1, -0.3);
  group.add(bridgeGlass);

  // Reception canopy under skybridge
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.26, 3.6), darkTrimMat);
  canopy.position.set(0, 2.0, 3.6);
  canopy.castShadow = true;
  group.add(canopy);
  [-2.2, 2.2].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.0, 10), darkTrimMat);
    col.position.set(px, 1.0, 5.0);
    group.add(col);
  });

  // Roof signage
  const signTex = createSignCanvasTex('PLANTILLA & MERCADO', 'DESPACHO Y FICHAJES', '#1e293b', '#f43f5e', maxAniso);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 1.5, 0.24),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, metalness: 0.15 })
  );
  signBoard.position.set(0, 6.45, 1.9);
  signBoard.castShadow = true;
  group.add(signBoard);

  // Terrace umbrellas (left roof)
  [-6.2, -3.4].forEach((ux) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), darkTrimMat);
    pole.position.set(ux, 6.9, -1.6);
    group.add(pole);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: primaryColor.clone(), roughness: 0.78 })
    );
    top.position.set(ux, 7.65, -1.6);
    group.add(top);
  });

  // Warm entrance strip
  const doorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.65, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  doorGlow.position.set(0, 1.15, 2.1);
  group.add(doorGlow);

  const ring = makeGlowRing(9.8, 0x6366f1);
  group.add(ring);

  const hitBox = makeHitBox('team_hub', 17.5, 8.2, 11.4, 4.0);
  group.add(hitBox);

  return { group, hitBox, ring };
}

function buildGarageBuilding(
  livery: CarLivery,
  discipline: DisciplineId,
  seriesTierIndex: number,
  maxAniso: number
): { group: THREE.Group; hitBox: THREE.Mesh; ring: THREE.Mesh; wheelSpin: THREE.Object3D[] } {
  const group = new THREE.Group();
  group.position.set(2.5, 0, -13);

  const shellMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.58, metalness: 0.18 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.72 });
  const primaryMat = new THREE.MeshStandardMaterial({ color: livery.primaryColor, roughness: 0.32, metalness: 0.38 });
  const bayDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.3 });
  const bayLightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const glassTex = createCurtainGlassTex('#0369a1', livery.primaryColor, maxAniso);
  const glassMat = new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.16, metalness: 0.7 });

  // Concrete apron
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(19.5, 0.28, 15.2),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.04 })
  );
  apron.position.set(0, 0.14, 1.8);
  apron.receiveShadow = true;
  group.add(apron);

  // Main hangar body
  const body = new THREE.Mesh(new THREE.BoxGeometry(16.6, 5.2, 8.8), shellMat);
  body.position.set(0, 2.88, -1.6);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Curved steel roof ribs
  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 10.2), steelMat);
    rib.position.set(i * 2.4, 5.72, -1.35);
    rib.castShadow = true;
    group.add(rib);
  }
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.4, 10.0), steelMat);
  roofDeck.position.set(0, 5.5, -1.4);
  roofDeck.castShadow = true;
  group.add(roofDeck);

  // Team color horizontal racing fascia
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.72, 0.25), primaryMat);
  fascia.position.set(0, 5.15, 3.65);
  group.add(fascia);

  // 3 pit bays (center open with bright studio interior!)
  [-5.1, 0, 5.1].forEach((bx, idx) => {
    if (idx === 1) {
      // Open illuminated center bay
      const back = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.2), bayLightMat);
      back.position.set(bx, 1.85, 2.75);
      group.add(back);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.3, 0.45), primaryMat);
      frame.position.set(bx, 3.5, 2.88);
      group.add(frame);
    } else {
      const door = new THREE.Mesh(new THREE.BoxGeometry(4.1, 3.1, 0.22), bayDarkMat);
      door.position.set(bx, 1.82, 2.85);
      group.add(door);
      // Shutter ribs
      for (let s = 0; s < 4; s++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.08, 0.26), steelMat);
        rib.position.set(bx, 0.8 + s * 0.68, 2.87);
        group.add(rib);
      }
    }
  });

  // Upper observation mezzanine glass
  const mezz = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.35, 0.2), glassMat);
  mezz.position.set(0, 4.35, 2.88);
  group.add(mezz);

  // Overhead sign
  const signTex = createSignCanvasTex('GARAJE 3D', 'DISEÑO Y VEHÍCULO', '#0f172a', '#0ea5e9', maxAniso);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.4, 0.24),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38, metalness: 0.2 })
  );
  sign.position.set(0, 6.75, 2.6);
  sign.castShadow = true;
  group.add(sign);

  // Actual player 3D race car parked outside the center bay!
  const carHandle = buildVehicleByDiscipline(discipline, livery, seriesTierIndex);
  carHandle.group.scale.setScalar(1.32);
  carHandle.group.position.set(0, 0.29, 6.2);
  carHandle.group.rotation.y = Math.PI * 0.14;
  carHandle.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  group.add(carHandle.group);

  // Car turntable ring decal
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(3.1, 3.35, 42),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(0, 0.3, 6.2);
  group.add(padRing);

  const ring = makeGlowRing(10.8, 0x0ea5e9);
  ring.position.z = 1.6;
  group.add(ring);

  const hitBox = makeHitBox('garage', 18.8, 8.2, 15.0, 4.0);
  hitBox.position.z = 1.5;
  group.add(hitBox);

  return { group, hitBox, ring, wheelSpin: carHandle.wheelMeshes };
}

function buildSponsorsBuilding(maxAniso: number): { group: THREE.Group; hitBox: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(-10.5, 0, 11.5);

  const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62, metalness: 0.08 });
  const emeraldMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.32, metalness: 0.28 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.85 });
  const glassTex = createCurtainGlassTex('#10b981', '#f59e0b', maxAniso);
  const glassMat = new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.14, metalness: 0.68 });

  // Reflecting pool base
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.26, 28),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })
  );
  plaza.position.y = 0.13;
  plaza.receiveShadow = true;
  group.add(plaza);

  const pool = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.08, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, metalness: 0.45 })
  );
  pool.position.set(0, 0.28, 4.2);
  group.add(pool);

  // Curved cylindrical VIP pavilion
  const core = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 4.8, 24), glassMat);
  core.position.y = 2.66;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Emerald architectural fins around the pavilion
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.4, 0.9), i % 2 === 0 ? emeraldMat : ivoryMat);
    fin.position.set(Math.cos(a) * 4.75, 2.95, Math.sin(a) * 4.75);
    fin.rotation.y = -a + Math.PI / 2;
    fin.castShadow = true;
    group.add(fin);
  }

  // Sweeping overhanging roof halo
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.7, 5.1, 0.45, 28), ivoryMat);
  roof.position.y = 5.45;
  roof.castShadow = true;
  group.add(roof);

  const roofRim = new THREE.Mesh(new THREE.TorusGeometry(5.55, 0.16, 10, 32), goldMat);
  roofRim.rotation.x = Math.PI / 2;
  roofRim.position.y = 5.5;
  group.add(roofRim);

  // Twin sponsor monolith totems
  [-5.1, 5.1].forEach((tx) => {
    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 0.4), emeraldMat);
    totem.position.set(tx, 1.85, 3.3);
    totem.castShadow = true;
    group.add(totem);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.25, 0.46), goldMat);
    trim.position.set(tx, 3.2, 3.3);
    group.add(trim);
  });

  const signTex = createSignCanvasTex('PATROCINADORES', 'ACUERDOS Y VIP', '#064e3b', '#f59e0b', maxAniso);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.35, 0.24),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.36, metalness: 0.22 })
  );
  sign.position.set(0, 6.65, 1.6);
  sign.castShadow = true;
  group.add(sign);

  const ring = makeGlowRing(8.0, 0x10b981);
  group.add(ring);

  const hitBox = makeHitBox('sponsors', 14.0, 7.6, 14.0, 3.8);
  group.add(hitBox);

  return { group, hitBox, ring };
}

function buildTrainingBuilding(maxAniso: number): {
  group: THREE.Group;
  hitBox: THREE.Mesh;
  ring: THREE.Mesh;
  dishPivot: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(9.5, 0, 10.5);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55, metalness: 0.14 });
  const violetMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.3, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.4, metalness: 0.6 });
  const skylightMat = new THREE.MeshStandardMaterial({
    color: 0xa78bfa,
    emissive: 0x6d28d9,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.75,
  });

  // Oval running-track plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.0, 7.4, 0.3, 28), darkMat);
  base.position.y = 0.15;
  base.receiveShadow = true;
  group.add(base);

  const trackLine = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6.45, 36),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.DoubleSide })
  );
  trackLine.rotation.x = -Math.PI / 2;
  trackLine.position.y = 0.32;
  group.add(trackLine);

  // Lower simulator lab drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.1, 2.3, 24), whiteMat);
  drum.position.y = 1.45;
  drum.castShadow = true;
  drum.receiveShadow = true;
  group.add(drum);

  // Geodesic dome roof
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.7, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    skylightMat
  );
  dome.position.y = 2.55;
  dome.castShadow = true;
  group.add(dome);

  // Rib arches over the dome
  for (let i = 0; i < 6; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.78, 0.16, 8, 28, Math.PI), violetMat);
    arch.position.y = 2.55;
    arch.rotation.y = (i / 6) * Math.PI;
    arch.castShadow = true;
    group.add(arch);
  }

  // Telemetry rotating dish on side annex
  const annex = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 3.2), darkMat);
  annex.position.set(4.1, 1.65, -2.5);
  annex.castShadow = true;
  group.add(annex);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(4.1, 3.35, -2.5);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 8), whiteMat);
  mast.position.y = 0.6;
  dishPivot.add(mast);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 16, 1, true), whiteMat);
  dish.rotation.x = Math.PI * 0.62;
  dish.position.set(0, 1.35, 0.25);
  dishPivot.add(dish);
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), violetMat);
  needle.rotation.x = -Math.PI * 0.38;
  needle.position.set(0, 1.5, 0.55);
  dishPivot.add(needle);
  group.add(dishPivot);

  // Entrance portal
  const portal = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 1.6), violetMat);
  portal.position.set(0, 1.35, 4.9);
  portal.castShadow = true;
  group.add(portal);

  const signTex = createSignCanvasTex('ENTRENAMIENTO', 'SIMULADOR Y FÍSICO', '#2e1065', '#c084fc', maxAniso);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.35, 0.24),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.36, metalness: 0.25 })
  );
  sign.position.set(0, 7.65, 1.1);
  sign.castShadow = true;
  group.add(sign);

  const ring = makeGlowRing(8.0, 0xa855f7);
  group.add(ring);

  const hitBox = makeHitBox('training', 14.0, 8.6, 14.0, 4.2);
  group.add(hitBox);

  return { group, hitBox, ring, dishPivot };
}

function buildEastHQSignpost(
  primaryColorHex: string,
  maxAniso: number
): {
  group: THREE.Group;
  hitBox: THREE.Mesh;
  ring: THREE.Mesh;
  flagPivot: THREE.Object3D;
  windParticles: THREE.Points;
} {
  const group = new THREE.Group();
  // Prominently placed on the EAST (+X) exit road toward the misty snowy hills
  group.position.set(22.5, 0, -1.5);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.86, metalness: 0.05 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 });
  const mailboxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryColorHex),
    roughness: 0.28,
    metalness: 0.42,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.92, metalness: 0.0 });
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xbae6fd });

  // Stone cairn & frost-dusted curb island
  const island = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.34, 18), stoneMat);
  island.position.y = 0.17;
  island.receiveShadow = true;
  group.add(island);

  const snowPatch = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.12, 16), snowMat);
  snowPatch.position.set(0.5, 0.36, -0.3);
  group.add(snowPatch);

  // Tall wooden & brushed-steel signpost pointing EAST (+X)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6.2, 10), woodMat);
  post.position.set(-0.6, 3.25, 0);
  post.castShadow = true;
  group.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 8), snowMat);
  cap.position.set(-0.6, 6.55, 0);
  group.add(cap);

  // Bold east-pointing directional chevron plaque
  const signTex = createSignCanvasTex('ESTE · HQ', 'VIAJAR AL CUARTEL', '#0c4a6e', '#38bdf8', maxAniso, true);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.55, 0.28),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.34, metalness: 0.2 })
  );
  plaque.position.set(1.7, 5.2, 0);
  plaque.castShadow = true;
  group.add(plaque);

  // Pointed arrow tip cap extending further east (+X)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.25, 4), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.32, metalness: 0.4 }));
  tip.rotation.z = -Math.PI / 2;
  tip.rotation.x = Math.PI / 4;
  tip.position.set(4.95, 5.2, 0);
  tip.castShadow = true;
  group.add(tip);

  // Classic Mailbox on steel pedestal right next to the signpost!
  const mbPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.3, 0.32), steelMat);
  mbPost.position.set(1.5, 1.35, 1.65);
  mbPost.castShadow = true;
  group.add(mbPost);

  const mbBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 1.15), mailboxMat);
  mbBody.position.set(1.5, 2.65, 1.65);
  mbBody.castShadow = true;
  group.add(mbBody);

  const mbArch = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.9, 14, 1, false, 0, Math.PI), mailboxMat);
  mbArch.rotation.z = Math.PI / 2;
  mbArch.rotation.x = -Math.PI / 2;
  mbArch.position.set(1.5, 3.12, 1.65);
  mbArch.castShadow = true;
  group.add(mbArch);

  // Snow dusting on mailbox roof
  const mbSnow = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.8), snowMat);
  mbSnow.position.set(1.5, 3.68, 1.65);
  group.add(mbSnow);

  // Hinged red mailbox flag (animates slightly in the wind!)
  const flagPivot = new THREE.Group();
  flagPivot.position.set(1.75, 2.65, 2.28);
  const flagArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.95, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  flagArm.position.y = 0.48;
  flagPivot.add(flagArm);
  const flagTab = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.3, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  flagTab.position.set(0.22, 0.82, 0);
  flagPivot.add(flagTab);
  group.add(flagPivot);

  // Roadside lantern glowing icy cyan
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.8, 8), steelMat);
  lampPost.position.set(-2.3, 2.0, 1.8);
  group.add(lampPost);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.65, 6), lampGlow);
  lantern.position.set(-2.3, 4.05, 1.8);
  group.add(lantern);
  const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.32, 6), steelMat);
  lanternRoof.position.set(-2.3, 4.5, 1.8);
  group.add(lanternRoof);

  // Painted ground arrows leading East down the mountain road
  for (let i = 0; i < 3; i++) {
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.9, 1.6, 3),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
    );
    arrow.rotation.z = -Math.PI / 2;
    arrow.scale.set(1, 1, 0.08);
    arrow.position.set(6.5 + i * 3.8, 0.09, 0);
    group.add(arrow);
  }

  // Drifting eastern wind & snow wisps around the signpost
  const pCount = 90;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3 + 0] = -4 + Math.random() * 20;
    pPos[i * 3 + 1] = 0.6 + Math.random() * 6.5;
    pPos[i * 3 + 2] = -6 + Math.random() * 12;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const windParticles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      color: 0xf0f9ff,
      size: 0.32,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  group.add(windParticles);

  const ring = makeGlowRing(4.8, 0x38bdf8);
  group.add(ring);

  const hitBox = makeHitBox('hq_east', 10.2, 7.8, 7.6, 3.8);
  hitBox.position.x = 1.4;
  group.add(hitBox);

  return { group, hitBox, ring, flagPivot, windParticles };
}

function buildTransporterTruck(livery: CarLivery): THREE.Group {
  const truck = new THREE.Group();
  const trailerMat = new THREE.MeshStandardMaterial({ color: livery.primaryColor, roughness: 0.3, metalness: 0.45 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });

  const trailer = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.75, 2.45), trailerMat);
  trailer.position.set(-1.1, 1.85, 0);
  trailer.castShadow = true;
  truck.add(trailer);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(8.65, 0.45, 2.5),
    new THREE.MeshStandardMaterial({ color: livery.secondaryColor || '#ffffff', roughness: 0.35 })
  );
  stripe.position.set(-1.1, 1.6, 0);
  truck.add(stripe);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 2.3), cabMat);
  cab.position.set(4.55, 1.55, 0);
  cab.castShadow = true;
  truck.add(cab);

  const wind = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.85, 1.95),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 })
  );
  wind.position.set(5.7, 1.95, 0);
  truck.add(wind);

  [-3.8, -2.5, 2.4, 4.7].forEach((wx) => {
    [-1.18, 1.18].forEach((wz) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 12), tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.48, wz);
      truck.add(wheel);
    });
  });

  truck.position.set(17.5, 0, -14);
  truck.rotation.y = Math.PI * 0.1;
  return truck;
}

export function buildStoryHubCampus(
  livery: CarLivery,
  discipline: DisciplineId,
  seriesTierIndex: number,
  maxAniso: number
): StoryHubCampusBuild {
  const root = new THREE.Group();
  const primaryColor = new THREE.Color(livery.primaryColor);

  // Sky dome
  root.add(createSkyDome());

  // Vast grassy campus terrain extending seamlessly to horizon fog
  const grassTex = createGrassTexture(maxAniso);
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.0 })
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  root.add(terrain);

  // Asphalt paddock plaza + radial roads + East road to HQ
  const asphaltTex = createAsphaltTexture(maxAniso, 12, 12);
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.82, metalness: 0.06 });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(16, 16.4, 0.06, 48), roadMat);
  plaza.position.set(0, 0.03, 1.5);
  plaza.receiveShadow = true;
  root.add(plaza);

  // Center landscaped roundabout island with team emblem pylon
  const islandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.4, 0.22, 32),
    new THREE.MeshStandardMaterial({ color: 0x4d8a42, roughness: 0.9 })
  );
  islandGrass.position.set(0, 0.11, 1.5);
  islandGrass.receiveShadow = true;
  root.add(islandGrass);

  const islandCurb = new THREE.Mesh(
    new THREE.TorusGeometry(4.3, 0.16, 8, 36),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 })
  );
  islandCurb.rotation.x = Math.PI / 2;
  islandCurb.position.set(0, 0.16, 1.5);
  root.add(islandCurb);

  const sculptureBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.45, 0.65, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 })
  );
  sculptureBase.position.set(0, 0.5, 1.5);
  sculptureBase.castShadow = true;
  root.add(sculptureBase);

  const sculptureFin = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 2.8, 1.6),
    new THREE.MeshStandardMaterial({ color: primaryColor.clone(), roughness: 0.28, metalness: 0.55 })
  );
  sculptureFin.position.set(0, 1.9, 1.5);
  sculptureFin.rotation.y = Math.PI * 0.2;
  sculptureFin.castShadow = true;
  root.add(sculptureFin);

  // Road heading EAST (+X) to HQ mountain pass
  const eastRoad = new THREE.Mesh(new THREE.BoxGeometry(82, 0.055, 6.2), roadMat);
  eastRoad.position.set(44, 0.028, -1.5);
  eastRoad.receiveShadow = true;
  root.add(eastRoad);

  // Frost/snow transition layer fading onto the far eastern road
  const frostPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 48),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  frostPatch.rotation.x = -Math.PI / 2;
  frostPatch.position.set(48, 0.04, -2);
  root.add(frostPatch);

  // Distant rolling hills ring (warmer green West/South, cool snow-capped East!)
  const hillGeo = new THREE.ConeGeometry(1, 1, 7);
  const hillCount = 26;
  const hillMesh = new THREE.InstancedMesh(
    hillGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.0 }),
    hillCount
  );
  for (let i = 0; i < hillCount; i++) {
    const a = (i / hillCount) * Math.PI * 2;
    const dist = 76 + (i % 4) * 14;
    const hx = Math.cos(a) * dist;
    const hz = Math.sin(a) * dist;
    const isEast = hx > 28;
    const radius = 16 + (i % 5) * 6;
    const height = isEast ? 20 + (i % 4) * 9 : 11 + (i % 3) * 5;
    _dummy.position.set(hx, height * 0.42, hz);
    _dummy.scale.set(radius, height, radius);
    _dummy.rotation.set(0, i * 0.8, 0);
    _dummy.updateMatrix();
    hillMesh.setMatrixAt(i, _dummy.matrix);
    _color.setHex(isEast ? 0xcbd5e1 : i % 2 === 0 ? 0x4d7c4c : 0x5c8c54);
    hillMesh.setColorAt(i, _color);
  }
  hillMesh.computeBoundingSphere();
  root.add(hillMesh);

  // Instanced pine/cypress trees framing the campus (frosted white-blue near East!)
  const treeCoords: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = 30 + (i % 3) * 11;
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r;
    // Keep east road clear
    if (tx > 14 && Math.abs(tz + 1.5) < 7.5) continue;
    treeCoords.push([tx, tz]);
  }
  // Extra frosted pines framing the East signpost pass
  treeCoords.push([28, -9], [33, -11], [29, 7], [36, 6], [42, -10], [44, 8]);

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6);
  const foliageGeo = new THREE.ConeGeometry(1.75, 5.2, 7);
  const trunkInst = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.92 }),
    treeCoords.length
  );
  const foliageInst = new THREE.InstancedMesh(
    foliageGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.0 }),
    treeCoords.length
  );
  treeCoords.forEach(([tx, tz], i) => {
    const sc = 0.85 + ((i * 37) % 30) / 100;
    _dummy.position.set(tx, 1.1 * sc, tz);
    _dummy.scale.setScalar(sc);
    _dummy.rotation.set(0, i * 0.5, 0);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(tx, 3.8 * sc, tz);
    _dummy.scale.set(sc * 0.95, sc * 1.1, sc * 0.95);
    _dummy.updateMatrix();
    foliageInst.setMatrixAt(i, _dummy.matrix);

    const isFrosted = tx > 21;
    _color.setHex(
      isFrosted
        ? i % 2 === 0
          ? 0xdbeafe
          : 0x64748b
        : i % 3 === 0
          ? 0x2f6f3e
          : i % 3 === 1
            ? 0x3b8447
            : 0x285e36
    );
    foliageInst.setColorAt(i, _color);
  });
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  root.add(trunkInst, foliageInst);

  // Team flags around the central roundabout
  const flagPivots: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + (i * Math.PI) / 2;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 4.8, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 })
    );
    pole.position.set(Math.cos(a) * 3.1, 2.4, 1.5 + Math.sin(a) * 3.1);
    root.add(pole);

    const fp = new THREE.Group();
    fp.position.set(pole.position.x, 4.15, pole.position.z);
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.85, 0.06),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? primaryColor.clone() : new THREE.Color(livery.secondaryColor || '#0ea5e9'),
        roughness: 0.75,
      })
    );
    cloth.position.x = 0.75;
    fp.add(cloth);
    flagPivots.push(fp);
    root.add(fp);
  }

  // Transporter truck near Garage
  root.add(buildTransporterTruck(livery));

  // Build all 5 interactive buildings / landmarks
  const teamHub = buildTeamHubBuilding(primaryColor, maxAniso);
  const garage = buildGarageBuilding(livery, discipline, seriesTierIndex, maxAniso);
  const sponsors = buildSponsorsBuilding(maxAniso);
  const training = buildTrainingBuilding(maxAniso);
  const hqEast = buildEastHQSignpost(livery.primaryColor, maxAniso);

  root.add(teamHub.group, garage.group, sponsors.group, training.group, hqEast.group);

  const targets: Record<StoryHubTargetId, StoryHubTargetMeta> = {
    team_hub: {
      id: 'team_hub',
      group: teamHub.group,
      hitBox: teamHub.hitBox,
      labelPos: new THREE.Vector3(-15, 8.8, -5),
      focusPos: new THREE.Vector3(-15, 10, 14),
      focusLookAt: new THREE.Vector3(-15, 3, -5),
      ringMesh: teamHub.ring,
      accentColor: 0x6366f1,
    },
    garage: {
      id: 'garage',
      group: garage.group,
      hitBox: garage.hitBox,
      labelPos: new THREE.Vector3(2.5, 9.2, -13),
      focusPos: new THREE.Vector3(6, 9, 8),
      focusLookAt: new THREE.Vector3(2.5, 2.5, -10),
      ringMesh: garage.ring,
      accentColor: 0x0ea5e9,
    },
    sponsors: {
      id: 'sponsors',
      group: sponsors.group,
      hitBox: sponsors.hitBox,
      labelPos: new THREE.Vector3(-10.5, 8.8, 11.5),
      focusPos: new THREE.Vector3(-10.5, 9, 26),
      focusLookAt: new THREE.Vector3(-10.5, 2.8, 11.5),
      ringMesh: sponsors.ring,
      accentColor: 0x10b981,
    },
    training: {
      id: 'training',
      group: training.group,
      hitBox: training.hitBox,
      labelPos: new THREE.Vector3(9.5, 9.6, 10.5),
      focusPos: new THREE.Vector3(11, 10, 26),
      focusLookAt: new THREE.Vector3(9.5, 3, 10.5),
      ringMesh: training.ring,
      accentColor: 0xa855f7,
    },
    hq_east: {
      id: 'hq_east',
      group: hqEast.group,
      hitBox: hqEast.hitBox,
      labelPos: new THREE.Vector3(24.2, 8.1, -1.5),
      focusPos: new THREE.Vector3(17, 7, 13),
      focusLookAt: new THREE.Vector3(24, 3.2, -1.5),
      ringMesh: hqEast.ring,
      accentColor: 0x38bdf8,
    },
  };

  const hitMeshes = [
    teamHub.hitBox,
    garage.hitBox,
    sponsors.hitBox,
    training.hitBox,
    hqEast.hitBox,
  ];

  const update = (dt: number, elapsed: number, hoveredId: StoryHubTargetId | null) => {
    // Rotate radar dish
    training.dishPivot.rotation.y += dt * 0.65;

    // Gentle wind wave on team flags & east mailbox flag
    flagPivots.forEach((fp, i) => {
      fp.rotation.y = Math.sin(elapsed * 2.2 + i * 1.1) * 0.28 + 0.15;
    });
    hqEast.flagPivot.rotation.z = Math.sin(elapsed * 3.1) * 0.12;

    // Drift eastern snow & wind particles toward +X (East!)
    const posAttr = hqEast.windParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < posAttr.count; i++) {
      arr[i * 3 + 0] += dt * (4.2 + (i % 4) * 1.1);
      arr[i * 3 + 1] += Math.sin(elapsed * 2 + i) * dt * 0.6;
      if (arr[i * 3 + 0] > 16) arr[i * 3 + 0] = -4;
    }
    posAttr.needsUpdate = true;

    // Smooth highlight pulse/opacity on hovered building ring
    (Object.keys(targets) as StoryHubTargetId[]).forEach((id) => {
      const t = targets[id];
      const isHov = hoveredId === id;
      const mat = t.ringMesh.material as THREE.MeshBasicMaterial;
      const targetOp = isHov ? 0.85 : id === 'hq_east' ? 0.48 : 0.22;
      mat.opacity += (targetOp - mat.opacity) * Math.min(1, dt * 10);
      const targetScale = isHov ? 1.07 : 1.0;
      const nextScale = t.ringMesh.scale.x + (targetScale - t.ringMesh.scale.x) * Math.min(1, dt * 10);
      t.ringMesh.scale.set(nextScale, nextScale, 1);
    });
  };

  return { root, targets, hitMeshes, update };
}
