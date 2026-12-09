import * as THREE from 'three';
import { CircuitSpec, TrackSkinId } from '../types';

export interface BuiltCircuit3D {
  worldGroup: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  isNight: boolean;
  skyColor: THREE.Color;
  startPoint: THREE.Vector3;
  startTangent: THREE.Vector3;
  startT: number;
  pitSide: 1 | -1;
}

const WORLD_SCALE = 0.48;
const TRACK_HALF_WIDTH = 4.6;
const CURB_WIDTH = 0.95;

function createAsphaltTexture(maxAniso: number, skin: TrackSkinId = 'default'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle =
    skin === 'galactic'
      ? '#16112b'
      : skin === 'neon_cyber'
        ? '#121826'
        : skin === 'solar_desert'
          ? '#2c241d'
          : '#232530';
  ctx.fillRect(0, 0, 256, 256);

  // Grano mineral o polvo estelar del asfalto
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    if (skin === 'galactic' && i % 9 === 0) {
      ctx.fillStyle = i % 18 === 0 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(192, 132, 252, 0.65)';
    } else {
      const v = 28 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    }
    ctx.fillRect(x, y, 2, 2);
  }

  // Huella central y líneas de borde según skin
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  const edgeCol =
    skin === 'galactic'
      ? 'rgba(192,132,252,0.55)'
      : skin === 'neon_cyber'
        ? 'rgba(0,247,255,0.55)'
        : skin === 'solar_desert'
          ? 'rgba(251,191,36,0.45)'
          : 'rgba(255,255,255,0.16)';
  grad.addColorStop(0, edgeCol);
  grad.addColorStop(0.05, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, skin === 'galactic' ? 'rgba(88,28,135,0.35)' : 'rgba(10,10,16,0.35)');
  grad.addColorStop(0.95, 'rgba(0,0,0,0)');
  grad.addColorStop(1, edgeCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 70);
  tex.anisotropy = maxAniso;
  return tex;
}

function createKerbTexture(maxAniso: number, skin: TrackSkinId = 'default'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle =
    skin === 'galactic'
      ? '#a855f7'
      : skin === 'neon_cyber'
        ? '#00f7ff'
        : skin === 'solar_desert'
          ? '#f59e0b'
          : '#e00600';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle =
    skin === 'galactic' ? '#38bdf8' : skin === 'neon_cyber' ? '#ec4899' : '#f1f5f9';
  ctx.fillRect(0, 64, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 95);
  tex.anisotropy = maxAniso;
  return tex;
}

function createTerrainTexture(
  isNight: boolean,
  maxAniso: number,
  skin: TrackSkinId = 'default'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle =
    skin === 'galactic'
      ? '#090517'
      : skin === 'neon_cyber'
        ? '#080e1a'
        : skin === 'solar_desert'
          ? '#4a321f'
          : isNight
            ? '#111622'
            : '#182b20';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    if (skin === 'galactic') {
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(139, 92, 246, ${0.08 + Math.random() * 0.18})`
          : `rgba(14, 165, 233, ${0.08 + Math.random() * 0.14})`;
    } else if (skin === 'solar_desert') {
      ctx.fillStyle = `rgba(217, 119, 6, ${0.12 + Math.random() * 0.18})`;
    } else {
      ctx.fillStyle = isNight
        ? `rgba(38, 52, 74, ${0.12 + Math.random() * 0.16})`
        : `rgba(42, 92, 54, ${0.15 + Math.random() * 0.22})`;
    }
    ctx.fillRect(x, y, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = maxAniso;
  return tex;
}

function createWindowFacadeTexture(isNight: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isNight ? '#151a28' : '#2b3242';
  ctx.fillRect(0, 0, 128, 256);

  for (let row = 8; row < 248; row += 18) {
    for (let col = 8; col < 120; col += 16) {
      const lit = Math.random() > (isNight ? 0.35 : 0.72);
      ctx.fillStyle = lit
        ? Math.random() > 0.3
          ? '#a5f3fc'
          : '#fde68a'
        : '#0f141f';
      ctx.fillRect(col, row, 10, 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function sampleSvgTrackToPoints(circuit: CircuitSpec): THREE.Vector3[] {
  const svgNs = 'http://www.w3.org/2000/svg';
  const pathEl = document.createElementNS(svgNs, 'path');
  pathEl.setAttribute('d', circuit.svg.trackPath);
  const totalLen = pathEl.getTotalLength();

  if (!Number.isFinite(totalLen) || totalLen <= 1) {
    return [
      new THREE.Vector3(-40, 0.08, -20),
      new THREE.Vector3(40, 0.08, -20),
      new THREE.Vector3(40, 0.08, 20),
      new THREE.Vector3(-40, 0.08, 20),
    ];
  }

  const count = 140;
  const rawPts: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const p = pathEl.getPointAtLength(t * totalLen);
    const wx = (p.x - 320) * WORLD_SCALE;
    const wz = (p.y - 140) * WORLD_SCALE;

    // Puente elevado exclusivo de Suzuka
    let wy = 0.08;
    if ((circuit.id === 'japon' || circuit.id === 'suzuka') && t > 0.68 && t < 0.83) {
      const arch = Math.sin(((t - 0.68) / 0.15) * Math.PI);
      wy += arch * 4.0;
    }
    const pt = new THREE.Vector3(wx, wy, wz);
    if (rawPts.length === 0 || pt.distanceToSquared(rawPts[rawPts.length - 1]) > 0.04) {
      rawPts.push(pt);
    }
  }
  if (rawPts.length > 3 && rawPts[rawPts.length - 1].distanceToSquared(rawPts[0]) < 0.04) {
    rawPts.pop();
  }
  return rawPts;
}

function buildTrackRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  innerOffset: number,
  outerOffset: number,
  yOffset: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const lastRight = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segments; i++) {
    const t = (i % segments) / segments;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    if (tangent.lengthSq() > 1e-6) {
      tangent.normalize();
    } else {
      tangent.set(0, 0, 1);
    }
    const right = new THREE.Vector3().crossVectors(tangent, up);
    if (right.lengthSq() > 1e-6) {
      right.normalize();
      lastRight.copy(right);
    } else {
      right.copy(lastRight);
    }

    const pInner = pt.clone().addScaledVector(right, innerOffset);
    const pOuter = pt.clone().addScaledVector(right, outerOffset);

    positions.push(pInner.x, pt.y + yOffset, pInner.z);
    positions.push(pOuter.x, pt.y + yOffset, pOuter.z);

    uvs.push(0, i / segments);
    uvs.push(1, i / segments);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function minDistanceToTrack(x: number, z: number, samples: THREE.Vector3[]): number {
  let minDistSq = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }
  return Math.sqrt(minDistSq);
}

function buildPitComplex(): THREE.Group {
  const g = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x2c3448, roughness: 0.62, metalness: 0.28 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e3b54,
    roughness: 0.14,
    metalness: 0.78,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x00dce3,
    emissive: 0x00a8b5,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4459, roughness: 0.48, metalness: 0.45 });

  // Cuerpo principal de garajes
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(36, 4.6, 8.5), baseMat);
  mainBody.position.y = 2.3;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // Planta superior VIP Paddock Club acristalada
  const vipDeck = new THREE.Mesh(new THREE.BoxGeometry(33, 3.2, 7.2), glassMat);
  vipDeck.position.y = 6.2;
  vipDeck.castShadow = true;
  g.add(vipDeck);

  // Techo en voladizo
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(37.5, 0.5, 10.5), roofMat);
  canopy.position.set(0, 8.05, 0.6);
  canopy.castShadow = true;
  g.add(canopy);

  // Tira luminosa de telemetría
  const neon = new THREE.Mesh(new THREE.BoxGeometry(37.6, 0.25, 0.25), trimMat);
  neon.position.set(0, 8.05, 5.85);
  g.add(neon);

  // Puertas de los boxes iluminadas
  const bayMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  for (let i = -3; i <= 3; i++) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 0.2), bayMat);
    bay.position.set(i * 4.8, 1.45, 4.3);
    g.add(bay);
  }

  return g;
}

function buildGrandstand(accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x272a36, roughness: 0.85, metalness: 0.1 });
  const seatsMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.65, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.35, metalness: 0.5 });

  // Grada escalonada en 3 niveles
  for (let tier = 0; tier < 3; tier++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(22, 1.4, 2.5), concreteMat);
    step.position.set(0, 0.7 + tier * 1.35, -tier * 2.2);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);

    const seats = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.45, 2.1), seatsMat);
    seats.position.set(0, 1.55 + tier * 1.35, -tier * 2.2);
    g.add(seats);
  }

  // Columnas traseras + cubierta inclinada
  [-9.5, 0, 9.5].forEach((x) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.6, 8), roofMat);
    col.position.set(x, 3.8, -5.6);
    col.castShadow = true;
    g.add(col);
  });

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(23, 0.35, 8.2), roofMat);
  canopy.position.set(0, 7.6, -2.5);
  canopy.rotation.x = 0.16;
  canopy.castShadow = true;
  g.add(canopy);

  return g;
}

function buildControlTower(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.55, metalness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.85, clearcoat: 1 });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe00600,
    emissive: 0xe00600,
    emissiveIntensity: 0.85,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 14, 12), bodyMat);
  shaft.position.y = 7;
  shaft.castShadow = true;
  g.add(shaft);

  const pod = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 2.6, 3.2, 12), glassMat);
  pod.position.y = 14.5;
  pod.castShadow = true;
  g.add(pod);

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.6, 12), bodyMat);
  roof.position.y = 16.3;
  g.add(roof);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.14, 8, 24), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 16.0;
  g.add(ring);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 4.5, 8), bodyMat);
  mast.position.y = 18.8;
  g.add(mast);

  return g;
}

function buildStartGantry(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.3 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xff1a1a,
    emissive: 0xff1a1a,
    emissiveIntensity: 1.5,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x00f7ff,
    emissive: 0x00dce3,
    emissiveIntensity: 1.1,
  });

  const span = TRACK_HALF_WIDTH * 2 + 3.2;
  [-span * 0.5, span * 0.5].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.2, 0.7), steelMat);
    pillar.position.set(x, 3.6, 0);
    pillar.castShadow = true;
    g.add(pillar);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.0, 1.35, 1.1), boardMat);
  beam.position.set(0, 6.8, 0);
  beam.castShadow = true;
  g.add(beam);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.16, 1.18), cyanMat);
  strip.position.set(0, 7.45, 0);
  g.add(strip);

  for (let i = -2; i <= 2; i++) {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lightMat);
    pod.position.set(i * 1.15, 6.65, 0.6);
    g.add(pod);
  }

  return g;
}

export function buildCircuit3DWorld(
  circuit: CircuitSpec,
  maxAniso: number,
  options: { trackSkin?: TrackSkinId } = {}
): BuiltCircuit3D {
  const skin: TrackSkinId = options.trackSkin ?? 'default';
  const worldGroup = new THREE.Group();
  const isNight =
    skin === 'galactic' ||
    skin === 'neon_cyber' ||
    circuit.id === 'singapur' ||
    circuit.id === 'abudabi' ||
    circuit.id === 'barein' ||
    circuit.id === 'monaco';
  const skyColor = new THREE.Color(
    skin === 'galactic'
      ? 0x050211
      : skin === 'neon_cyber'
        ? 0x060b19
        : skin === 'solar_desert'
          ? 0x3b2314
          : isNight
            ? 0x080c18
            : 0x162238
  );

  const rawPts = sampleSvgTrackToPoints(circuit);
  const curve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.35);
  const denseSamples = curve.getPoints(260);

  // 1. Terreno extenso hasta el horizonte
  const terrainTex = createTerrainTexture(isNight, maxAniso, skin);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: skin === 'galactic' ? 0.72 : 0.94,
    metalness: skin === 'galactic' ? 0.22 : 0.04,
  });
  const terrain = new THREE.Mesh(new THREE.CircleGeometry(460, 48), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  // Decoración Galáctica exclusiva (Campo de estrellas 3D + Planeta anillado + Nebulosas)
  if (skin === 'galactic') {
    const starGeo = new THREE.OctahedronGeometry(0.42, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starCount = 340;
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const sCol = new THREE.Color();
    for (let s = 0; s < starCount; s++) {
      const ang = (s * 2.39996) % (Math.PI * 2);
      const dist = 120 + (s % 18) * 18;
      const height = 24 + (s % 13) * 12;
      dummy.position.set(Math.cos(ang) * dist, height, Math.sin(ang) * dist);
      dummy.scale.setScalar(0.55 + (s % 4) * 0.45);
      dummy.updateMatrix();
      stars.setMatrixAt(s, dummy.matrix);
      sCol.setHSL(0.55 + (s % 5) * 0.08, 0.85, 0.78);
      stars.setColorAt(s, sCol);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    stars.computeBoundingSphere();
    worldGroup.add(stars);

    const planetGroup = new THREE.Group();
    planetGroup.position.set(-190, 95, -240);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(28, 28, 20),
      new THREE.MeshStandardMaterial({
        color: 0x7e22ce,
        emissive: 0x3b0764,
        emissiveIntensity: 0.7,
        roughness: 0.6,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(36, 52, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    ring.rotation.x = Math.PI * 0.36;
    ring.rotation.y = 0.25;
    planetGroup.add(planet, ring);
    worldGroup.add(planetGroup);
  }

  // Bahía / agua decorativa en circuitos costeros
  if (isNight && skin !== 'galactic') {
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x051828,
      roughness: 0.18,
      metalness: 0.72,
      clearcoat: 0.9,
    });
    const water = new THREE.Mesh(new THREE.RingGeometry(175, 455, 48), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.015;
    worldGroup.add(water);
  }

  // 2. Cama / escapatoria y asfalto de la pista
  const apronGeo = buildTrackRibbonGeometry(
    curve,
    320,
    -(TRACK_HALF_WIDTH + CURB_WIDTH + 1.4),
    TRACK_HALF_WIDTH + CURB_WIDTH + 1.4,
    0.03
  );
  const apronMat = new THREE.MeshStandardMaterial({
    color: skin === 'galactic' ? 0x1e1038 : skin === 'solar_desert' ? 0x3a2614 : 0x181a22,
    roughness: 0.9,
    metalness: 0.05,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  worldGroup.add(apronMesh);

  // Pianos bicolores en ambos bordes
  const kerbTex = createKerbTexture(maxAniso, skin);
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    emissive:
      skin === 'galactic'
        ? new THREE.Color(0x6d28d9)
        : skin === 'neon_cyber'
          ? new THREE.Color(0x0284c7)
          : new THREE.Color(0x000000),
    emissiveIntensity: skin === 'galactic' || skin === 'neon_cyber' ? 0.45 : 0,
    roughness: 0.65,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const leftKerbGeo = buildTrackRibbonGeometry(
    curve,
    320,
    -(TRACK_HALF_WIDTH + CURB_WIDTH),
    -TRACK_HALF_WIDTH,
    0.06
  );
  const rightKerbGeo = buildTrackRibbonGeometry(
    curve,
    320,
    TRACK_HALF_WIDTH,
    TRACK_HALF_WIDTH + CURB_WIDTH,
    0.06
  );
  worldGroup.add(new THREE.Mesh(leftKerbGeo, kerbMat));
  worldGroup.add(new THREE.Mesh(rightKerbGeo, kerbMat));

  // Asfalto principal
  const asphaltTex = createAsphaltTexture(maxAniso, skin);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: skin === 'galactic' ? 0.56 : 0.78,
    metalness: skin === 'galactic' ? 0.25 : 0.08,
  });
  const roadGeo = buildTrackRibbonGeometry(
    curve,
    320,
    -TRACK_HALF_WIDTH,
    TRACK_HALF_WIDTH,
    0.09
  );
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.receiveShadow = true;
  worldGroup.add(roadMesh);

  // 3. Línea de salida y Pórtico (Start/Finish Gantry)
  const startWx = (circuit.svg.startLine.x1 + circuit.svg.startLine.x2) * 0.5;
  const startWz = (circuit.svg.startLine.y1 + circuit.svg.startLine.y2) * 0.5;
  const targetS = new THREE.Vector3(
    (startWx - 320) * WORLD_SCALE,
    0.08,
    (startWz - 140) * WORLD_SCALE
  );

  let bestT = 0;
  let bestDist = Infinity;
  for (let i = 0; i < 200; i++) {
    const t = i / 200;
    const p = curve.getPointAt(t);
    const d = p.distanceToSquared(targetS);
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }

  const startPoint = curve.getPointAt(bestT);
  const startTangent = curve.getTangentAt(bestT).normalize();
  const startRight = new THREE.Vector3()
    .crossVectors(startTangent, new THREE.Vector3(0, 1, 0))
    .normalize();

  const gantry = buildStartGantry();
  gantry.position.copy(startPoint);
  gantry.lookAt(startPoint.clone().add(startTangent));
  worldGroup.add(gantry);

  // Marca de salida a cuadros sobre el asfalto
  const checkCanvas = document.createElement('canvas');
  checkCanvas.width = 128;
  checkCanvas.height = 32;
  const cctx = checkCanvas.getContext('2d')!;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      cctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
      cctx.fillRect(c * 16, r * 16, 16, 16);
    }
  }
  const checkTex = new THREE.CanvasTexture(checkCanvas);
  checkTex.colorSpace = THREE.SRGBColorSpace;
  const checkLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.9, 2.2),
    new THREE.MeshStandardMaterial({
      map: checkTex,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  checkLine.rotation.x = -Math.PI / 2;
  checkLine.position.copy(startPoint).setY(startPoint.y + 0.12);
  const angleY = Math.atan2(startTangent.x, startTangent.z);
  checkLine.rotation.z = -angleY;
  worldGroup.add(checkLine);

  // 4. Complejo de Boxes, Carril Pit Lane, Paddock VIP y Torre de Control paralelos a la recta principal
  const buildPitLaneAndPaddock = (sideSign: 1 | -1, alongOffset: number) => {
    const anchor = startPoint.clone().addScaledVector(startTangent, alongOffset);
    const angle = Math.atan2(startTangent.x, startTangent.z);

    // Carril de boxes paralelo al asfalto
    const pitLaneGroup = new THREE.Group();
    pitLaneGroup.position.copy(anchor).addScaledVector(startRight, sideSign * 9.8);
    pitLaneGroup.rotation.y = angle;

    const pitAsphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 44),
      new THREE.MeshStandardMaterial({ color: 0x202430, roughness: 0.78, metalness: 0.08 })
    );
    pitAsphalt.rotation.x = -Math.PI / 2;
    pitAsphalt.position.y = 0.065;
    pitAsphalt.receiveShadow = true;
    pitLaneGroup.add(pitAsphalt);

    // Línea delimitadora blanca/cian de pit lane
    const pitLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 42),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0x00dce3,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      })
    );
    pitLine.rotation.x = -Math.PI / 2;
    pitLine.position.set(sideSign > 0 ? -3.1 : 3.1, 0.075, 0);
    pitLaneGroup.add(pitLine);

    // Marcas de garajes (cajones de parada rojo/blanco)
    const boxSlotMat = new THREE.MeshStandardMaterial({ color: 0xe00600, roughness: 0.6 });
    for (let s = -3; s <= 3; s++) {
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), boxSlotMat);
      slot.rotation.x = -Math.PI / 2;
      slot.position.set(sideSign > 0 ? 1.8 : -1.8, 0.074, s * 5.2);
      pitLaneGroup.add(slot);
    }
    worldGroup.add(pitLaneGroup);

    // Explanada del Paddock detrás de los garajes (siempre que no invada pista)
    const paddockCenter = anchor.clone().addScaledVector(startRight, sideSign * 29.5);
    if (minDistanceToTrack(paddockCenter.x, paddockCenter.z, denseSamples) >= 17) {
      const paddockGroup = new THREE.Group();
      paddockGroup.position.set(paddockCenter.x, 0, paddockCenter.z);
      paddockGroup.rotation.y = angle;

      const plaza = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 42),
        new THREE.MeshStandardMaterial({ color: 0x262a34, roughness: 0.88 })
      );
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.y = 0.03;
      plaza.receiveShadow = true;
      paddockGroup.add(plaza);

      // Hospitalities y motorhomes blancos de equipos
      const whiteRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
      const slateWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
      const truckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });

      // Pabellón redondo central del paddock (estilo Image 2)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 3.6, 12), whiteRoofMat);
      hub.position.set(-1.5, 1.8, -10);
      hub.castShadow = true;
      paddockGroup.add(hub);

      [-1, 1].forEach((rowSign, idx) => {
        const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 11), whiteRoofMat);
        hall.position.set(rowSign * 2.4, 1.7, 6 + idx * 12.5);
        hall.castShadow = true;
        paddockGroup.add(hall);
      });

      // Trailers de escuderías en fila
      for (let t = -3; t <= 2; t++) {
        const truck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 2.1), truckMat);
        truck.position.set(4.5, 1.1, t * 5.6);
        truck.castShadow = true;
        paddockGroup.add(truck);

        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 1.9), slateWallMat);
        cab.position.set(7.4, 0.9, t * 5.6);
        paddockGroup.add(cab);
      }

      worldGroup.add(paddockGroup);
    }
  };

  const tryPlaceParallelToStart = (
    alongMeters: number,
    sideMeters: number,
    halfSpanAlong: number,
    obj: THREE.Object3D,
    minClearance: number
  ) => {
    const anchor = startPoint.clone().addScaledVector(startTangent, alongMeters);
    const pos = anchor.clone().addScaledVector(startRight, sideMeters);
    const endA = pos.clone().addScaledVector(startTangent, -halfSpanAlong);
    const endB = pos.clone().addScaledVector(startTangent, halfSpanAlong);

    if (
      minDistanceToTrack(pos.x, pos.z, denseSamples) >= minClearance &&
      minDistanceToTrack(endA.x, endA.z, denseSamples) >= minClearance &&
      minDistanceToTrack(endB.x, endB.z, denseSamples) >= minClearance
    ) {
      obj.position.set(pos.x, 0, pos.z);
      // Apuntar +Z hacia el asfalto para que los 36m del edificio queden paralelos a la recta
      obj.lookAt(anchor.x, 0, anchor.z);
      worldGroup.add(obj);
      return true;
    }
    return false;
  };

  let pitSide: 1 | -1 = 1;
  let pitAlong = 0;
  const pitBuilding = buildPitComplex();
  if (tryPlaceParallelToStart(0, 17.5, 18, pitBuilding, 12.2)) {
    pitSide = 1;
    pitAlong = 0;
  } else if (tryPlaceParallelToStart(0, -17.5, 18, pitBuilding, 12.2)) {
    pitSide = -1;
    pitAlong = 0;
  } else if (tryPlaceParallelToStart(10, 19, 18, pitBuilding, 12.2)) {
    pitSide = 1;
    pitAlong = 10;
  } else {
    tryPlaceParallelToStart(-10, -19, 18, pitBuilding, 12.2);
    pitSide = -1;
    pitAlong = -10;
  }
  buildPitLaneAndPaddock(pitSide, pitAlong);

  const tower = buildControlTower();
  if (!tryPlaceParallelToStart(pitAlong + 25, pitSide * 16.5, 3.5, tower, 11.5)) {
    tryPlaceParallelToStart(pitAlong + 25, -pitSide * 16.5, 3.5, tower, 11.5);
  }

  // 4b. Escapatorias de grava en curvas clave exteriores
  const gravelMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x3b352d : 0x8f8069,
    roughness: 0.95,
    metalness: 0.02,
  });
  const gravelGeo = new THREE.CircleGeometry(7.2, 16);
  gravelGeo.rotateX(-Math.PI / 2);
  let placedGravels = 0;
  for (let i = 0; i < 16 && placedGravels < 6; i++) {
    const t = ((bestT + 0.06 + i * 0.062) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const sign = i % 2 === 0 ? 1 : -1;
    const gPos = p.clone().addScaledVector(right, sign * 11.4);
    if (minDistanceToTrack(gPos.x, gPos.z, denseSamples) >= 9.8) {
      const gMesh = new THREE.Mesh(gravelGeo, gravelMat);
      gMesh.position.set(gPos.x, 0.02, gPos.z);
      gMesh.scale.set(1.35, 1, 0.78);
      gMesh.rotation.y = Math.atan2(tang.x, tang.z);
      gMesh.receiveShadow = true;
      worldGroup.add(gMesh);
      placedGravels++;
    }
  }

  // 5. Gradas alrededor del circuito (buscando tramos seguros fuera de la pista)
  const standColors = [0xe00600, 0x00dce3, 0xf59e0b];
  let placedStands = 0;
  for (let s = 0; s < 12 && placedStands < 4; s++) {
    const t = ((bestT + 0.08 + s * 0.09) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();

    for (const sign of [-1, 1]) {
      const cand = p.clone().addScaledVector(right, sign * 18.5);
      if (minDistanceToTrack(cand.x, cand.z, denseSamples) >= 13.5) {
        const stand = buildGrandstand(standColors[placedStands % standColors.length]);
        stand.position.set(cand.x, 0, cand.z);
        stand.lookAt(p.x, 0, p.z);
        worldGroup.add(stand);
        placedStands++;
        break;
      }
    }
  }

  // 5b. Colinas suaves en el horizonte exterior (profundidad en vista satélite)
  const hillGeo = new THREE.ConeGeometry(42, 18, 9);
  hillGeo.translate(0, 8, 0);
  const hillMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x0f172a : 0x1e3828,
    roughness: 0.95,
    metalness: 0.02,
  });
  const hillSpots: { x: number; z: number; sx: number; sy: number; sz: number }[] = [];
  for (let h = 0; h < 22; h++) {
    const ang = (h / 22) * Math.PI * 2 + 0.14;
    const rad = 215 + (h % 4) * 38;
    const hx = Math.cos(ang) * rad;
    const hz = Math.sin(ang) * rad * 0.78;
    if (minDistanceToTrack(hx, hz, denseSamples) >= 48) {
      hillSpots.push({
        x: hx,
        z: hz,
        sx: 1.0 + (h % 3) * 0.45,
        sy: 0.7 + (h % 4) * 0.35,
        sz: 0.9 + ((h + 1) % 3) * 0.4,
      });
    }
  }
  if (hillSpots.length > 0) {
    const hillsInst = new THREE.InstancedMesh(hillGeo, hillMat, hillSpots.length);
    const dummy = new THREE.Object3D();
    hillSpots.forEach((hl, i) => {
      dummy.position.set(hl.x, -0.5, hl.z);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(hl.sx, hl.sy, hl.sz);
      dummy.updateMatrix();
      hillsInst.setMatrixAt(i, dummy.matrix);
    });
    hillsInst.instanceMatrix.needsUpdate = true;
    hillsInst.computeBoundingSphere();
    worldGroup.add(hillsInst);
  }

  // 6. Decoración perimetral instanciada (Edificios urbanos / Torres de focos / Arbolado)
  const facadeTex = createWindowFacadeTexture(isNight, maxAniso);
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  buildingGeo.translate(0, 0.5, 0); // pivote en base inferior
  const buildingMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.45,
    metalness: isNight ? 0.55 : 0.25,
    emissive: isNight ? new THREE.Color(0x0d1b2a) : new THREE.Color(0x000000),
    emissiveIntensity: 0.65,
  });

  const buildingCandidates: { x: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (i % 3) * 0.04;
    const rad = isNight ? 132 + (i % 5) * 26 : 155 + (i % 4) * 28;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad * 0.72;
    if (minDistanceToTrack(bx, bz, denseSamples) >= 22) {
      buildingCandidates.push({
        x: bx,
        z: bz,
        sx: 8 + (i % 4) * 3.5,
        sy: isNight ? 18 + ((i * 7) % 34) : 10 + ((i * 5) % 16),
        sz: 8 + ((i + 2) % 4) * 3.2,
        rot: ang,
      });
    }
  }

  if (buildingCandidates.length > 0) {
    const cityInst = new THREE.InstancedMesh(buildingGeo, buildingMat, buildingCandidates.length);
    cityInst.castShadow = true;
    cityInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    buildingCandidates.forEach((b, idx) => {
      dummy.position.set(b.x, 0, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      cityInst.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.58 + (idx % 5) * 0.02, 0.22, isNight ? 0.78 : 0.92);
      cityInst.setColorAt(idx, tint);
    });
    cityInst.instanceMatrix.needsUpdate = true;
    if (cityInst.instanceColor) cityInst.instanceColor.needsUpdate = true;
    cityInst.computeBoundingSphere();
    worldGroup.add(cityInst);
  }

  // Torres de iluminación / Árboles instanciados bordeando el trazado
  if (isNight) {
    const poleGeo = new THREE.CylinderGeometry(0.18, 0.25, 11, 6);
    poleGeo.translate(0, 5.5, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
    const lampGeo = new THREE.BoxGeometry(1.6, 0.45, 0.6);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.8,
    });

    const poles: { x: number; z: number; lookX: number; lookZ: number }[] = [];
    for (let i = 0; i < 28; i++) {
      const t = i / 28;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const cand = p.clone().addScaledVector(right, i % 2 === 0 ? 11.5 : -11.5);
      if (minDistanceToTrack(cand.x, cand.z, denseSamples) >= 9.5) {
        poles.push({ x: cand.x, z: cand.z, lookX: p.x, lookZ: p.z });
      }
    }

    if (poles.length > 0) {
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poles.length);
      const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, poles.length);
      const dummy = new THREE.Object3D();
      poles.forEach((pl, i) => {
        dummy.position.set(pl.x, 0, pl.z);
        dummy.lookAt(pl.lookX, 0, pl.lookZ);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pl.x, 11, pl.z);
        dummy.lookAt(pl.lookX, 8, pl.lookZ);
        dummy.updateMatrix();
        lampInst.setMatrixAt(i, dummy.matrix);
      });
      poleInst.instanceMatrix.needsUpdate = true;
      lampInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      lampInst.computeBoundingSphere();
      worldGroup.add(poleInst, lampInst);
    }
  } else {
    // Arbolado instanciado (tronco + copa cónica) en circuitos clásicos
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6);
    trunkGeo.translate(0, 1.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.92 });
    const crownGeo = new THREE.ConeGeometry(1.75, 5.2, 7);
    crownGeo.translate(0, 4.4, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.85 });

    const treeSpots: { x: number; z: number; scale: number; tint: number }[] = [];
    for (let i = 0; i < 95; i++) {
      const t = (i * 0.6180339) % 1;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = 14 + (i % 7) * 9.5;
      const sign = i % 2 === 0 ? 1 : -1;
      const tx = p.x + right.x * sign * dist;
      const tz = p.z + right.z * sign * dist;
      if (minDistanceToTrack(tx, tz, denseSamples) >= 12) {
        treeSpots.push({
          x: tx,
          z: tz,
          scale: 0.85 + (i % 5) * 0.075,
          tint: (i % 4) * 0.04,
        });
      }
    }

    if (treeSpots.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      crowns.castShadow = true;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      treeSpots.forEach((tr, idx) => {
        dummy.position.set(tr.x, 0, tr.z);
        dummy.rotation.set(0, idx * 0.7, 0);
        dummy.scale.setScalar(tr.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);
        crowns.setMatrixAt(idx, dummy.matrix);

        color.setHSL(0.36 + tr.tint * 0.3, 0.45, 0.36 + tr.tint);
        crowns.setColorAt(idx, color);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      worldGroup.add(trunks, crowns);
    }
  }

  return {
    worldGroup,
    curve,
    isNight,
    skyColor,
    startPoint,
    startTangent,
    startT: bestT,
    pitSide,
  };
}
