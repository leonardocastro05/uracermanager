import * as THREE from 'three';
import { CircuitSpec, TrackSkinId } from '../types';
import { CIRCUIT_WORLD_SCALE, getCircuitTrackHalfWidth } from '../utils/racePhysics';

export interface BuiltCircuit3D {
  worldGroup: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  pitCurve: THREE.CatmullRomCurve3;
  pitAwaySign: 1 | -1;
  isNight: boolean;
  skyColor: THREE.Color;
  startPoint: THREE.Vector3;
  startTangent: THREE.Vector3;
  startT: number;
  pitSide: 1 | -1;
  trackHalfWidth: number;
  updateWorld?: (dt: number, elapsed: number, nightFactor: number) => void;
}

const WORLD_SCALE = CIRCUIT_WORLD_SCALE;
const CURB_WIDTH = 1.0;

const URBAN_CIRCUIT_IDS = new Set([
  'monaco',
  'singapur',
  'europa',
  'australia',
  'canada',
  'rusia',
  'abudabi',
]);

const _trafficDummy = new THREE.Object3D();
const _headlightDummy = new THREE.Object3D();
const _taillightDummy = new THREE.Object3D();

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
  tex.repeat.set(1, 165);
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
  tex.repeat.set(1, 220);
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
  tex.repeat.set(64, 64);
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

  const count = 240;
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
      wy += arch * 6.2;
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

function buildOpenRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  innerOffset: number,
  outerOffset: number,
  yOffset: number,
  tStart = 0,
  tEnd = 1
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const lastRight = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const t = tStart + (tEnd - tStart) * frac;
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

    uvs.push(0, frac);
    uvs.push(1, frac);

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

function sampleSvgPitCurve(
  circuit: CircuitSpec,
  trackCurve: THREE.CatmullRomCurve3,
  denseSamples: THREE.Vector3[],
  fallbackAnchor: THREE.Vector3,
  fallbackTangent: THREE.Vector3,
  fallbackRight: THREE.Vector3
): THREE.CatmullRomCurve3 {
  const svgNs = 'http://www.w3.org/2000/svg';
  const pitEl = document.createElementNS(svgNs, 'path');
  pitEl.setAttribute('d', circuit.svg.pitPath || '');
  const totalLen = pitEl.getTotalLength();

  const pts: THREE.Vector3[] = [];
  if (Number.isFinite(totalLen) && totalLen > 2) {
    const count = 36;
    for (let i = 0; i < count; i++) {
      const p = pitEl.getPointAtLength((i / (count - 1)) * totalLen);
      pts.push(
        new THREE.Vector3(
          (p.x - 320) * WORLD_SCALE,
          0.085,
          (p.y - 140) * WORLD_SCALE
        )
      );
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const f = i / 17 - 0.5;
      const lat = Math.sin((i / 17) * Math.PI) * 11.2;
      pts.push(
        fallbackAnchor
          .clone()
          .addScaledVector(fallbackTangent, f * 96)
          .addScaledVector(fallbackRight, lat)
          .setY(0.085)
      );
    }
  }

  const snapEndpointToTrack = (pt: THREE.Vector3) => {
    let bestT = 0;
    let bestD = Infinity;
    for (let i = 0; i < 240; i++) {
      const t = i / 240;
      const tp = trackCurve.getPointAt(t);
      const d = (tp.x - pt.x) ** 2 + (tp.z - pt.z) ** 2;
      if (d < bestD) {
        bestD = d;
        bestT = t;
      }
    }
    const snapped = trackCurve.getPointAt(bestT);
    pt.set(snapped.x, Math.max(0.085, snapped.y + 0.005), snapped.z);
  };

  snapEndpointToTrack(pts[0]);
  snapEndpointToTrack(pts[pts.length - 1]);

  // Garantizar holgura limpia en la zona central de boxes respecto a la pista principal
  for (let i = 3; i < pts.length - 3; i++) {
    let nearestIdx = 0;
    let nearestD = Infinity;
    for (let j = 0; j < denseSamples.length; j++) {
      const dx = pts[i].x - denseSamples[j].x;
      const dz = pts[i].z - denseSamples[j].z;
      const dSq = dx * dx + dz * dz;
      if (dSq < nearestD) {
        nearestD = dSq;
        nearestIdx = j;
      }
    }
    const dist = Math.sqrt(nearestD);
    if (dist < 10.6 && dist > 0.05) {
      const near = denseSamples[nearestIdx];
      const pushX = (pts[i].x - near.x) / dist;
      const pushZ = (pts[i].z - near.z) / dist;
      pts[i].x = near.x + pushX * 10.6;
      pts[i].z = near.z + pushZ * 10.6;
    }
  }

  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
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

function buildStartGantry(trackHalfWidth: number): THREE.Group {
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

  const span = trackHalfWidth * 2 + 3.2;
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

function createBridgeBannerTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b101d';
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSponsorBridge(
  label: string,
  accentHex: string,
  skin: TrackSkinId,
  trackHalfWidth: number
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
  const deckTex = createBridgeBannerTexture(label, accentHex);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.35,
    metalness: 0.2,
    emissive: new THREE.Color(skin === 'galactic' ? 0x6d28d9 : 0x0f172a),
    emissiveIntensity: 0.5,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.15,
  });

  const halfSpan = trackHalfWidth + 3.1;
  [-halfSpan, halfSpan].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 1.3), steelMat);
    pier.position.set(px, 3.8, 0);
    pier.castShadow = true;
    g.add(pier);

    const stairCore = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.8), steelMat);
    stairCore.position.set(px + (px > 0 ? 0.55 : -0.55), 2.6, 0);
    g.add(stairCore);
  });

  const bridgeDeck = new THREE.Mesh(
    new THREE.BoxGeometry(halfSpan * 2 + 1.4, 1.85, 2.3),
    [steelMat, steelMat, steelMat, steelMat, bannerMat, bannerMat]
  );
  bridgeDeck.position.set(0, 7.1, 0);
  bridgeDeck.castShadow = true;
  g.add(bridgeDeck);

  // Pasarela superior con techo acristalado
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.8, 0.24, 2.7), steelMat);
  canopy.position.set(0, 8.15, 0);
  g.add(canopy);

  const glowBar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.2, 0.14, 2.42), trimMat);
  glowBar.position.set(0, 6.14, 0);
  g.add(glowBar);

  return g;
}

function createDistanceBoardTexture(dist: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 90, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dist, 48, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHighwayAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1e28';
  ctx.fillRect(0, 0, 256, 256);

  // Arcenes exteriores blancos
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.fillRect(6, 0, 5, 256);
  ctx.fillRect(245, 0, 5, 256);

  // Mediana central amarilla doble
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(123, 0, 3, 256);
  ctx.fillRect(130, 0, 3, 256);

  // Líneas discontinuas entre carriles
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  for (let y = 8; y < 256; y += 36) {
    ctx.fillRect(64, y, 4, 18);
    ctx.fillRect(188, y, 4, 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildCircuit3DWorld(
  circuit: CircuitSpec,
  maxAniso: number,
  options: { trackSkin?: TrackSkinId; wideTrack?: boolean } = {}
): BuiltCircuit3D {
  const skin: TrackSkinId = options.trackSkin ?? 'default';
  const trackHalfWidth = getCircuitTrackHalfWidth(
    circuit.id,
    circuit.characteristics,
    Boolean(options.wideTrack)
  );
  const worldGroup = new THREE.Group();
  const isUrban =
    URBAN_CIRCUIT_IDS.has(circuit.id) || /urbano/i.test(circuit.characteristics ?? '');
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
  const denseSamples = curve.getPoints(420);

  // 1. Terreno extenso hasta el horizonte
  const terrainTex = createTerrainTexture(isNight, maxAniso, skin);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: skin === 'galactic' ? 0.72 : 0.94,
    metalness: skin === 'galactic' ? 0.22 : 0.04,
  });
  const terrain = new THREE.Mesh(new THREE.CircleGeometry(1050, 64), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  // Decoración Galáctica exclusiva (Campo de estrellas 3D + Planeta anillado + Nebulosas)
  if (skin === 'galactic') {
    const starGeo = new THREE.OctahedronGeometry(0.65, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starCount = 420;
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const sCol = new THREE.Color();
    for (let s = 0; s < starCount; s++) {
      const ang = (s * 2.39996) % (Math.PI * 2);
      const dist = 260 + (s % 18) * 34;
      const height = 45 + (s % 13) * 20;
      dummy.position.set(Math.cos(ang) * dist, height, Math.sin(ang) * dist);
      dummy.scale.setScalar(0.65 + (s % 4) * 0.5);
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
    planetGroup.position.set(-420, 175, -520);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(52, 28, 20),
      new THREE.MeshStandardMaterial({
        color: 0x7e22ce,
        emissive: 0x3b0764,
        emissiveIntensity: 0.7,
        roughness: 0.6,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(68, 98, 48),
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
    const water = new THREE.Mesh(new THREE.RingGeometry(420, 1040, 64), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.015;
    worldGroup.add(water);
  }

  // 2. Cama / escapatoria y asfalto de la pista
  const apronGeo = buildTrackRibbonGeometry(
    curve,
    560,
    -(trackHalfWidth + CURB_WIDTH + 1.6),
    trackHalfWidth + CURB_WIDTH + 1.6,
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
    560,
    -(trackHalfWidth + CURB_WIDTH),
    -trackHalfWidth,
    0.06
  );
  const rightKerbGeo = buildTrackRibbonGeometry(
    curve,
    560,
    trackHalfWidth,
    trackHalfWidth + CURB_WIDTH,
    0.06
  );
  worldGroup.add(new THREE.Mesh(leftKerbGeo, kerbMat));
  worldGroup.add(new THREE.Mesh(rightKerbGeo, kerbMat));

  // Asfalto principal (2-3 coches máximo en paralelo)
  const asphaltTex = createAsphaltTexture(maxAniso, skin);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: skin === 'galactic' ? 0.56 : 0.78,
    metalness: skin === 'galactic' ? 0.25 : 0.08,
  });
  const roadGeo = buildTrackRibbonGeometry(
    curve,
    560,
    -trackHalfWidth,
    trackHalfWidth,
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
  for (let i = 0; i < 240; i++) {
    const t = i / 240;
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

  const gantry = buildStartGantry(trackHalfWidth);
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
    new THREE.PlaneGeometry(trackHalfWidth * 1.9, 2.2),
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

  // 4. Pit Lane real siguiendo svg.pitPath + 10 Boxes de escuderías + Mecánicos + Garajes + Paddock
  const pitCurve = sampleSvgPitCurve(
    circuit,
    curve,
    denseSamples,
    startPoint,
    startTangent,
    startRight
  );
  const pitSamples = pitCurve.getPoints(64);
  const pitMid = pitCurve.getPointAt(0.5);
  const pitMidTan = pitCurve.getTangentAt(0.5).normalize();
  const pitMidRight = new THREE.Vector3()
    .crossVectors(pitMidTan, new THREE.Vector3(0, 1, 0))
    .normalize();

  // Detectar de qué lado queda la pista vs los garajes
  let nearestTrackToPit = denseSamples[0];
  let nearestTrackDist = Infinity;
  for (let i = 0; i < denseSamples.length; i++) {
    const d = pitMid.distanceToSquared(denseSamples[i]);
    if (d < nearestTrackDist) {
      nearestTrackDist = d;
      nearestTrackToPit = denseSamples[i];
    }
  }
  const awayDir = new THREE.Vector3(
    pitMid.x - nearestTrackToPit.x,
    0,
    pitMid.z - nearestTrackToPit.z
  );
  const pitAwaySign: 1 | -1 = awayDir.dot(pitMidRight) >= 0 ? 1 : -1;
  const pitSide: 1 | -1 = pitMid.clone().sub(startPoint).dot(startRight) >= 0 ? 1 : -1;

  // Calzada principal del Pit Lane (Fast Lane) siguiendo pitCurve
  const pitAsphaltGeo = buildOpenRibbonGeometry(pitCurve, 64, -2.15, 2.15, 0.084);
  const pitAsphaltMat = new THREE.MeshStandardMaterial({
    color: skin === 'galactic' ? 0x1a1333 : 0x1e2330,
    roughness: 0.78,
    metalness: 0.09,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitRoadMesh = new THREE.Mesh(pitAsphaltGeo, pitAsphaltMat);
  pitRoadMesh.receiveShadow = true;
  worldGroup.add(pitRoadMesh);

  // Zona de trabajo frente a los boxes (Working Apron)
  const apronInner = pitAwaySign > 0 ? 1.85 : -4.85;
  const apronOuter = pitAwaySign > 0 ? 4.85 : -1.85;
  const pitWorkGeo = buildOpenRibbonGeometry(pitCurve, 42, apronInner, apronOuter, 0.082, 0.16, 0.84);
  const pitWorkMat = new THREE.MeshStandardMaterial({
    color: 0x2b3142,
    roughness: 0.85,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitWorkMesh = new THREE.Mesh(pitWorkGeo, pitWorkMat);
  pitWorkMesh.receiveShadow = true;
  worldGroup.add(pitWorkMesh);

  // Línea blanca/cian separadora entre fast lane y cajones de parada
  const pitLaneDivGeo = buildOpenRibbonGeometry(
    pitCurve,
    42,
    pitAwaySign * 1.9,
    pitAwaySign * 2.12,
    0.09,
    0.14,
    0.86
  );
  worldGroup.add(
    new THREE.Mesh(
      pitLaneDivGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0x00dce3,
        emissiveIntensity: 0.4,
        roughness: 0.4,
      })
    )
  );

  // Muro de boxes (Pit Wall) entre el trazado principal y el fast lane
  const pitWallSegments = 18;
  const pitWallWallSpots: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < pitWallSegments; i++) {
    const t = 0.18 + (i / (pitWallSegments - 1)) * 0.64;
    const pp = pitCurve.getPointAt(t);
    const ptan = pitCurve.getTangentAt(t).normalize();
    const pright = new THREE.Vector3().crossVectors(ptan, new THREE.Vector3(0, 1, 0)).normalize();
    const wc = pp.clone().addScaledVector(pright, -pitAwaySign * 2.55);
    if (minDistanceToTrack(wc.x, wc.z, denseSamples) >= trackHalfWidth + 0.55) {
      pitWallWallSpots.push({ x: wc.x, z: wc.z, yaw: Math.atan2(ptan.x, ptan.z) });
    }
  }
  if (pitWallWallSpots.length > 0) {
    const wallBlockLen = Math.max(1.8, (pitCurve.getLength() * 0.68) / pitWallSegments);
    const pwGeo = new THREE.BoxGeometry(0.36, 0.92, wallBlockLen);
    pwGeo.translate(0, 0.46, 0);
    const pwMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.25 });
    const pwInst = new THREE.InstancedMesh(pwGeo, pwMat, pitWallWallSpots.length);
    const pwDummy = new THREE.Object3D();
    pitWallWallSpots.forEach((w, idx) => {
      pwDummy.position.set(w.x, 0, w.z);
      pwDummy.rotation.set(0, w.yaw, 0);
      pwDummy.updateMatrix();
      pwInst.setMatrixAt(idx, pwDummy.matrix);
    });
    pwInst.instanceMatrix.needsUpdate = true;
    pwInst.computeBoundingSphere();
    worldGroup.add(pwInst);
  }

  // Pórtico de límite de velocidad a la entrada (60 km/h) y semáforo verde a la salida de pitlane
  const placePitSign = (t: number, isExit: boolean) => {
    const sp = pitCurve.getPointAt(t);
    const stan = pitCurve.getTangentAt(t).normalize();
    const sright = new THREE.Vector3().crossVectors(stan, new THREE.Vector3(0, 1, 0)).normalize();
    const g = new THREE.Group();
    g.position.copy(sp);
    g.lookAt(sp.clone().add(stan));

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(4.3, 0.38),
      new THREE.MeshStandardMaterial({
        color: isExit ? 0x10b981 : 0xfacc15,
        emissive: isExit ? 0x10b981 : 0xfacc15,
        emissiveIntensity: 0.85,
      })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.095;
    g.add(line);

    const postPos = sp.clone().addScaledVector(sright, pitAwaySign * 2.45);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
    );
    mast.position.set(postPos.x, 1.8, postPos.z);
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.25),
      new THREE.MeshStandardMaterial({
        color: isExit ? 0x10b981 : 0xef4444,
        emissive: isExit ? 0x10b981 : 0xf59e0b,
        emissiveIntensity: 1.6,
      })
    );
    beacon.position.set(postPos.x, 3.55, postPos.z);
    beacon.lookAt(sp.x, 3.55, sp.z);
    worldGroup.add(g, mast, beacon);
  };
  placePitSign(0.14, false);
  placePitSign(0.86, true);

  // 10 cajones de boxes pintados + 40 mecánicos preparados junto a cada box (InstancedMesh)
  const teamBoxColors = [
    0xef4444,
    0xf97316,
    0x00dce3, // Box #2 escudería del jugador destacada en cian
    0x10b981,
    0x3b82f6,
    0xeab308,
    0xa855f7,
    0xec4899,
    0xf8fafc,
    0x14b8a6,
  ];
  const crewSuitTransforms: { x: number; z: number; yaw: number; color: number }[] = [];
  for (let slot = 0; slot < 10; slot++) {
    const tSlot = 0.22 + (slot / 9) * 0.56;
    const sp = pitCurve.getPointAt(tSlot);
    const stan = pitCurve.getTangentAt(tSlot).normalize();
    const sright = new THREE.Vector3().crossVectors(stan, new THREE.Vector3(0, 1, 0)).normalize();
    const boxCenter = sp.clone().addScaledVector(sright, pitAwaySign * 3.15);
    const boxYaw = Math.atan2(stan.x, stan.z);
    const accentHex = teamBoxColors[slot];

    const boxPad = new THREE.Group();
    boxPad.position.set(boxCenter.x, 0.09, boxCenter.z);
    boxPad.rotation.y = boxYaw;

    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 4.4),
      new THREE.MeshStandardMaterial({
        color: slot === 2 ? 0x063847 : 0x181d2b,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    frame.rotation.x = -Math.PI / 2;
    boxPad.add(frame);

    const stopStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.34),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: slot === 2 ? 1.1 : 0.45,
      })
    );
    stopStrip.rotation.x = -Math.PI / 2;
    stopStrip.position.set(0, 0.006, 2.05);
    boxPad.add(stopStrip);

    // Bandas laterales de posicionamiento de ruedas
    [-1.02, 1.02].forEach((lx) => {
      const sideLine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, 4.2),
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.4,
        })
      );
      sideLine.rotation.x = -Math.PI / 2;
      sideLine.position.set(lx, 0.005, 0);
      boxPad.add(sideLine);
    });
    worldGroup.add(boxPad);

    // 4 mecánicos por box situados a ambos lados del cajón listos para cambiar ruedas
    [
      { lat: -1.35, along: 1.2 },
      { lat: 1.35, along: 1.2 },
      { lat: -1.35, along: -1.2 },
      { lat: 1.35, along: -1.2 },
    ].forEach((mPos) => {
      const mWorld = boxCenter
        .clone()
        .addScaledVector(sright, mPos.lat)
        .addScaledVector(stan, mPos.along);
      crewSuitTransforms.push({
        x: mWorld.x,
        z: mWorld.z,
        yaw: boxYaw + (mPos.lat > 0 ? -Math.PI / 2 : Math.PI / 2),
        color: accentHex,
      });
    });
  }

  if (crewSuitTransforms.length > 0) {
    const crewBodyGeo = new THREE.CylinderGeometry(0.19, 0.22, 0.92, 8);
    crewBodyGeo.translate(0, 0.46, 0);
    const crewBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const crewHelmetGeo = new THREE.SphereGeometry(0.16, 8, 6);
    crewHelmetGeo.translate(0, 1.05, 0);
    const crewHelmetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 });

    const crewBodyInst = new THREE.InstancedMesh(crewBodyGeo, crewBodyMat, crewSuitTransforms.length);
    const crewHeadInst = new THREE.InstancedMesh(crewHelmetGeo, crewHelmetMat, crewSuitTransforms.length);
    const cDummy = new THREE.Object3D();
    const cCol = new THREE.Color();

    crewSuitTransforms.forEach((cr, idx) => {
      cDummy.position.set(cr.x, 0.08, cr.z);
      cDummy.rotation.set(0, cr.yaw, 0);
      cDummy.updateMatrix();
      crewBodyInst.setMatrixAt(idx, cDummy.matrix);
      crewHeadInst.setMatrixAt(idx, cDummy.matrix);
      cCol.setHex(cr.color);
      crewBodyInst.setColorAt(idx, cCol);
    });
    crewBodyInst.instanceMatrix.needsUpdate = true;
    if (crewBodyInst.instanceColor) crewBodyInst.instanceColor.needsUpdate = true;
    crewHeadInst.instanceMatrix.needsUpdate = true;
    crewBodyInst.computeBoundingSphere();
    crewHeadInst.computeBoundingSphere();
    worldGroup.add(crewBodyInst, crewHeadInst);
  }

  // Edificio de Garajes + VIP Paddock Club alineado justo detrás de los 10 boxes
  const pitBuilding = buildPitComplex();
  const pitGaragePos = pitMid.clone().addScaledVector(pitMidRight, pitAwaySign * 10.6);
  const pitGarageEndA = pitGaragePos.clone().addScaledVector(pitMidTan, -16);
  const pitGarageEndB = pitGaragePos.clone().addScaledVector(pitMidTan, 16);
  if (
    minDistanceToTrack(pitGaragePos.x, pitGaragePos.z, denseSamples) >= 12.5 &&
    minDistanceToTrack(pitGarageEndA.x, pitGarageEndA.z, denseSamples) >= 11.5 &&
    minDistanceToTrack(pitGarageEndB.x, pitGarageEndB.z, denseSamples) >= 11.5
  ) {
    pitBuilding.position.set(pitGaragePos.x, 0, pitGaragePos.z);
    pitBuilding.lookAt(pitMid.x, 0, pitMid.z);
    worldGroup.add(pitBuilding);
  }

  // Explanada del Paddock detrás de los garajes
  const paddockCenter = pitMid.clone().addScaledVector(pitMidRight, pitAwaySign * 24.5);
  if (minDistanceToTrack(paddockCenter.x, paddockCenter.z, denseSamples) >= 17) {
    const paddockGroup = new THREE.Group();
    paddockGroup.position.set(paddockCenter.x, 0, paddockCenter.z);
    paddockGroup.rotation.y = Math.atan2(pitMidTan.x, pitMidTan.z);

    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 42),
      new THREE.MeshStandardMaterial({ color: 0x262a34, roughness: 0.88 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    paddockGroup.add(plaza);

    const whiteRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
    const slateWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    const truckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });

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

  // Torre de control junto a la salida de pitlane
  const tower = buildControlTower();
  const exitPt = pitCurve.getPointAt(0.88);
  const exitTan = pitCurve.getTangentAt(0.88).normalize();
  const exitRight = new THREE.Vector3().crossVectors(exitTan, new THREE.Vector3(0, 1, 0)).normalize();
  const towerCand = exitPt.clone().addScaledVector(exitRight, pitAwaySign * 10.5);
  if (minDistanceToTrack(towerCand.x, towerCand.z, denseSamples) >= 11.2) {
    tower.position.set(towerCand.x, 0, towerCand.z);
    tower.lookAt(exitPt.x, 0, exitPt.z);
    worldGroup.add(tower);
  }

  // 4b. Escapatorias de grava en curvas clave exteriores (evitando invadir el pitlane)
  const gravelMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x3b352d : 0x8f8069,
    roughness: 0.95,
    metalness: 0.02,
  });
  const gravelGeo = new THREE.CircleGeometry(11.5, 18);
  gravelGeo.rotateX(-Math.PI / 2);
  let placedGravels = 0;
  for (let i = 0; i < 24 && placedGravels < 11; i++) {
    const t = ((bestT + 0.05 + i * 0.042) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const sign = i % 2 === 0 ? 1 : -1;
    const gPos = p.clone().addScaledVector(right, sign * (trackHalfWidth + 10.2));
    if (
      minDistanceToTrack(gPos.x, gPos.z, denseSamples) >= trackHalfWidth + 8.5 &&
      minDistanceToTrack(gPos.x, gPos.z, pitSamples) >= 9.5
    ) {
      const gMesh = new THREE.Mesh(gravelGeo, gravelMat);
      gMesh.position.set(gPos.x, 0.02, gPos.z);
      gMesh.scale.set(1.45, 1, 0.8);
      gMesh.rotation.y = Math.atan2(tang.x, tang.z);
      gMesh.receiveShadow = true;
      worldGroup.add(gMesh);
      placedGravels++;
    }
  }

  // 4c. Puentes peatonales y publicitarios sobre el trazado (3 por circuito)
  const bridgeSpecs = [
    { offset: 0.27, label: `${circuit.country.toUpperCase()} · GRAND PRIX`, accent: '#00dce3' },
    { offset: 0.54, label: 'APEX TELEMETRY · SECTOR 2', accent: '#e00600' },
    { offset: 0.79, label: 'PADDOCK COMMAND · DRS ZONE', accent: '#f59e0b' },
  ];
  let placedBridges = 0;
  for (let b = 0; b < bridgeSpecs.length; b++) {
    const t = ((bestT + bridgeSpecs[b].offset) % 1 + 1) % 1;
    const bp = curve.getPointAt(t);
    if (bp.y > 0.8) continue;
    if (minDistanceToTrack(bp.x, bp.z, pitSamples) < 12) continue;
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const leftPier = bp.clone().addScaledVector(right, -(trackHalfWidth + 3.3));
    const rightPier = bp.clone().addScaledVector(right, trackHalfWidth + 3.3);
    if (
      minDistanceToTrack(leftPier.x, leftPier.z, denseSamples) >= trackHalfWidth + 2.1 &&
      minDistanceToTrack(rightPier.x, rightPier.z, denseSamples) >= trackHalfWidth + 2.1
    ) {
      const bridge = buildSponsorBridge(
        bridgeSpecs[b].label,
        bridgeSpecs[b].accent,
        skin,
        trackHalfWidth
      );
      bridge.position.set(bp.x, 0, bp.z);
      bridge.lookAt(bp.x + tang.x, 0, bp.z + tang.z);
      worldGroup.add(bridge);
      placedBridges++;
      if (placedBridges >= 3) break;
    }
  }

  // 4d. Muros urbanos de hormigón y vallas de seguridad / guardarraíles perimetrales
  const barrierSegments = 380;
  const barrierSpots: { x: number; z: number; yaw: number; post: boolean }[] = [];
  const barrierClearRadius = trackHalfWidth + CURB_WIDTH + (isUrban ? 0.85 : 2.1);

  for (let i = 0; i < barrierSegments; i++) {
    const t = i / barrierSegments;
    const p = curve.getPointAt(t);
    if (p.y > 0.7) continue;
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const yaw = Math.atan2(tang.x, tang.z);

    for (const side of [-1, 1] as const) {
      const cand = p.clone().addScaledVector(right, side * barrierClearRadius);
      if (minDistanceToTrack(cand.x, cand.z, pitSamples) < 5.6) continue;
      if (minDistanceToTrack(cand.x, cand.z, denseSamples) >= trackHalfWidth + CURB_WIDTH + 0.15) {
        barrierSpots.push({ x: cand.x, z: cand.z, yaw, post: i % 2 === 0 });
      }
    }
  }

  if (barrierSpots.length > 0) {
    const segApproxLen = Math.max(2.6, (curve.getLength() / barrierSegments) * 1.07);
    const wallGeo = new THREE.BoxGeometry(
      isUrban ? 0.52 : 0.28,
      isUrban ? 1.08 : 0.78,
      segApproxLen
    );
    wallGeo.translate(0, isUrban ? 0.54 : 0.39, 0);
    const wallMat = new THREE.MeshStandardMaterial({
      color: isUrban ? 0xdbe2ec : 0x94a3b8,
      roughness: isUrban ? 0.75 : 0.45,
      metalness: isUrban ? 0.15 : 0.65,
    });
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, barrierSpots.length);
    const wallCol = new THREE.Color();
    const dummy = new THREE.Object3D();

    const fencePosts = isUrban ? barrierSpots.filter((b) => b.post) : [];
    const postGeo = new THREE.BoxGeometry(0.12, 2.35, 0.14);
    postGeo.translate(0, 1.18, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.35 });
    const postInst =
      fencePosts.length > 0 ? new THREE.InstancedMesh(postGeo, postMat, fencePosts.length) : null;

    let postIdx = 0;
    barrierSpots.forEach((b, idx) => {
      dummy.position.set(b.x, 0, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);

      if (isUrban) {
        wallCol.setHex(idx % 6 === 0 ? 0xe00600 : idx % 6 === 3 ? 0x00dce3 : 0xcbd5e1);
      } else {
        wallCol.setHex(idx % 4 === 0 ? 0xe2e8f0 : 0x94a3b8);
      }
      wallInst.setColorAt(idx, wallCol);

      if (postInst && b.post && postIdx < fencePosts.length) {
        dummy.position.set(b.x, 0.35, b.z);
        dummy.updateMatrix();
        postInst.setMatrixAt(postIdx++, dummy.matrix);
      }
    });

    wallInst.instanceMatrix.needsUpdate = true;
    if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
    wallInst.computeBoundingSphere();
    worldGroup.add(wallInst);

    if (postInst) {
      postInst.instanceMatrix.needsUpdate = true;
      postInst.computeBoundingSphere();
      worldGroup.add(postInst);
    }
  }

  // 4e. Carteles de distancia de frenado (150m / 100m / 50m) y torres de TV/Comisarios
  const boardDistances = ['150', '100', '50'];
  const boardMats = boardDistances.map(
    (d) =>
      new THREE.MeshStandardMaterial({
        map: createDistanceBoardTexture(d),
        roughness: 0.4,
      })
  );
  const boardGeo = new THREE.BoxGeometry(1.7, 1.1, 0.14);
  const boardPostMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7 });
  [0.16, 0.47, 0.75].forEach((zoneT) => {
    const tangBase = curve.getTangentAt(zoneT).normalize();
    const rightBase = new THREE.Vector3().crossVectors(tangBase, new THREE.Vector3(0, 1, 0)).normalize();
    boardMats.forEach((bMat, bIdx) => {
      const tPos = ((zoneT - 0.02 + bIdx * 0.008) % 1 + 1) % 1;
      const bp = curve.getPointAt(tPos);
      if (bp.y > 0.6) return;
      const bCand = bp.clone().addScaledVector(rightBase, -(trackHalfWidth + CURB_WIDTH + 2.4));
      if (
        minDistanceToTrack(bCand.x, bCand.z, denseSamples) >= trackHalfWidth + 1.5 &&
        minDistanceToTrack(bCand.x, bCand.z, pitSamples) >= 7.5
      ) {
        const boardGroup = new THREE.Group();
        boardGroup.position.set(bCand.x, 0, bCand.z);
        boardGroup.lookAt(bp.x - tangBase.x * 10, 0, bp.z - tangBase.z * 10);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), boardPostMat);
        post.position.y = 0.7;
        const panel = new THREE.Mesh(boardGeo, bMat);
        panel.position.y = 1.65;
        boardGroup.add(post, panel);
        worldGroup.add(boardGroup);
      }
    });
  });

  // Torres de retransmisión TV y Comisarios
  const tvMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
  const tvCabinMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 });
  for (let m = 0; m < 10; m++) {
    const mt = ((bestT + 0.08 + m * 0.095) % 1 + 1) % 1;
    const mp = curve.getPointAt(mt);
    const mtang = curve.getTangentAt(mt).normalize();
    const mright = new THREE.Vector3().crossVectors(mtang, new THREE.Vector3(0, 1, 0)).normalize();
    const mcand = mp.clone().addScaledVector(mright, (m % 2 === 0 ? 1 : -1) * (trackHalfWidth + 9.5));
    if (
      minDistanceToTrack(mcand.x, mcand.z, denseSamples) >= trackHalfWidth + 7.5 &&
      minDistanceToTrack(mcand.x, mcand.z, pitSamples) >= 10.5
    ) {
      const mTower = new THREE.Group();
      mTower.position.set(mcand.x, 0, mcand.z);
      mTower.lookAt(mp.x, 0, mp.z);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 6.2, 8), tvMat);
      leg.position.y = 3.1;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 1.9), tvCabinMat);
      cab.position.y = 6.6;
      mTower.add(leg, cab);
      worldGroup.add(mTower);
    }
  }

  // 5. Gradas alrededor del circuito + Público vibrante instanciado (hasta 11 gradas)
  const standColors = [0xe00600, 0x00dce3, 0xf59e0b, 0x10b981, 0x3b82f6];
  const standAnchors: { x: number; z: number; yaw: number }[] = [];
  for (let s = 0; s < 26 && standAnchors.length < 11; s++) {
    const t = ((bestT + 0.04 + s * 0.038) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();

    for (const sign of [-1, 1]) {
      const cand = p.clone().addScaledVector(right, sign * (trackHalfWidth + 16.5));
      if (
        minDistanceToTrack(cand.x, cand.z, denseSamples) >= trackHalfWidth + 11.5 &&
        minDistanceToTrack(cand.x, cand.z, pitSamples) >= 14.5
      ) {
        const stand = buildGrandstand(standColors[standAnchors.length % standColors.length]);
        stand.position.set(cand.x, 0, cand.z);
        stand.lookAt(p.x, 0, p.z);
        worldGroup.add(stand);
        standAnchors.push({ x: cand.x, z: cand.z, yaw: stand.rotation.y });
        break;
      }
    }
  }

  // Público instanciado sentado en todas las gradas (torso colorido + cabeza)
  if (standAnchors.length > 0) {
    const spectatorTransforms: { x: number; y: number; z: number; hue: number }[] = [];
    standAnchors.forEach((st, stIdx) => {
      const cosY = Math.cos(st.yaw);
      const sinY = Math.sin(st.yaw);
      for (let tier = 0; tier < 3; tier++) {
        const localY = 1.85 + tier * 1.35;
        const localZ = -tier * 2.2 + 0.15;
        for (let seat = -9.6; seat <= 9.6; seat += 1.05) {
          // Pequeño hueco realista (88% ocupación llena)
          if (((Math.abs(Math.round(seat * 3)) + tier + stIdx) % 9) === 0) continue;
          const wx = st.x + seat * cosY + localZ * sinY;
          const wz = st.z - seat * sinY + localZ * cosY;
          spectatorTransforms.push({
            x: wx,
            y: localY,
            z: wz,
            hue: (stIdx * 7 + tier * 3 + Math.round(seat + 10)) % 6,
          });
        }
      }
    });

    const bodyGeo = new THREE.BoxGeometry(0.42, 0.56, 0.34);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const headGeo = new THREE.SphereGeometry(0.15, 6, 5);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });

    const crowdBodies = new THREE.InstancedMesh(bodyGeo, bodyMat, spectatorTransforms.length);
    const crowdHeads = new THREE.InstancedMesh(headGeo, headMat, spectatorTransforms.length);
    const dummy = new THREE.Object3D();
    const shirtPalette = [0xef4444, 0x00f7ff, 0xfacc15, 0xf8fafc, 0x22c55e, 0xf97316];
    const sCol = new THREE.Color();

    spectatorTransforms.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y + 0.28, sp.z);
      dummy.rotation.set(0, (i % 5) * 0.25, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crowdBodies.setMatrixAt(i, dummy.matrix);

      sCol.setHex(shirtPalette[sp.hue % shirtPalette.length]);
      crowdBodies.setColorAt(i, sCol);

      dummy.position.set(sp.x, sp.y + 0.68, sp.z);
      dummy.updateMatrix();
      crowdHeads.setMatrixAt(i, dummy.matrix);
    });

    crowdBodies.instanceMatrix.needsUpdate = true;
    if (crowdBodies.instanceColor) crowdBodies.instanceColor.needsUpdate = true;
    crowdHeads.instanceMatrix.needsUpdate = true;
    crowdBodies.computeBoundingSphere();
    crowdHeads.computeBoundingSphere();
    worldGroup.add(crowdBodies, crowdHeads);
  }

  // 5b. Colinas suaves en el horizonte exterior (menos en pistas urbanas)
  if (!isUrban) {
    const hillGeo = new THREE.ConeGeometry(78, 32, 9);
    hillGeo.translate(0, 14, 0);
    const hillMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x0f172a : 0x1e3828,
      roughness: 0.95,
      metalness: 0.02,
    });
    const hillSpots: { x: number; z: number; sx: number; sy: number; sz: number }[] = [];
    for (let h = 0; h < 26; h++) {
      const ang = (h / 26) * Math.PI * 2 + 0.14;
      const rad = 490 + (h % 4) * 85;
      const hx = Math.cos(ang) * rad;
      const hz = Math.sin(ang) * rad * 0.78;
      if (minDistanceToTrack(hx, hz, denseSamples) >= 95) {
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
  }

  // 6. Edificios urbanos / Skyline denso en pistas callejeras / Yates costeros
  const facadeTex = createWindowFacadeTexture(isNight, maxAniso);
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  buildingGeo.translate(0, 0.5, 0);
  const buildingMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.42,
    metalness: isNight ? 0.58 : 0.28,
    emissive: isNight ? new THREE.Color(0x0f243b) : new THREE.Color(0x000000),
    emissiveIntensity: 0.72,
  });

  const buildingCandidates: { x: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
  const buildingTotal = isUrban ? 165 : 75;
  for (let i = 0; i < buildingTotal; i++) {
    const ang = (i / buildingTotal) * Math.PI * 2 + (i % 5) * 0.035;
    const rad = isUrban
      ? 145 + (i % 7) * 52
      : isNight
        ? 310 + (i % 5) * 58
        : 360 + (i % 4) * 65;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad * (isUrban ? 0.8 : 0.72);
    if (minDistanceToTrack(bx, bz, denseSamples) >= (isUrban ? 24 : 34)) {
      buildingCandidates.push({
        x: bx,
        z: bz,
        sx: (isUrban ? 14 : 12) + (i % 4) * 4.5,
        sy: isUrban
          ? 28 + ((i * 11) % 58)
          : isNight
            ? 22 + ((i * 7) % 38)
            : 14 + ((i * 5) % 20),
        sz: (isUrban ? 14 : 12) + ((i + 2) % 4) * 4.2,
        rot: isUrban ? (i % 2) * (Math.PI / 4) : ang,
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
      tint.setHSL(0.57 + (idx % 6) * 0.025, isUrban ? 0.28 : 0.2, isNight ? 0.8 : 0.94);
      cityInst.setColorAt(idx, tint);
    });
    cityInst.instanceMatrix.needsUpdate = true;
    if (cityInst.instanceColor) cityInst.instanceColor.needsUpdate = true;
    cityInst.computeBoundingSphere();
    worldGroup.add(cityInst);
  }

  // Yates de lujo iluminados en puertos urbanos costeros (Mónaco / Singapur / Abu Dabi)
  if (circuit.id === 'monaco' || circuit.id === 'singapur' || circuit.id === 'abudabi') {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 });
    const deckGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 1.1,
    });
    for (let y = 0; y < 9; y++) {
      const ang = (y / 9) * Math.PI * 1.4 - 0.6;
      const yx = Math.cos(ang) * 455;
      const yz = Math.sin(ang) * 455;
      if (minDistanceToTrack(yx, yz, denseSamples) < 60) continue;
      const yacht = new THREE.Group();
      yacht.position.set(yx, 0.4, yz);
      yacht.rotation.y = ang + 0.5;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.8, 18), hullMat);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.5, 9.5), deckGlowMat);
      cabin.position.y = 1.5;
      yacht.add(hull, cabin);
      worldGroup.add(yacht);
    }
  }

  // 7. Autopistas elevadas perimetrales con coches en movimiento (especialmente visibles en pistas urbanas y alrededores)
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < denseSamples.length; i++) {
    const p = denseSamples[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  interface TrafficCar {
    axis: 'x' | 'z';
    posAlong: number;
    minAlong: number;
    maxAlong: number;
    fixedCoord: number;
    laneOffset: number;
    dir: 1 | -1;
    speed: number;
    y: number;
    lengthScale: number;
  }

  const trafficCars: TrafficCar[] = [];
  const hwTex = createHighwayAsphaltTexture(maxAniso);
  const hwRoadMat = new THREE.MeshStandardMaterial({ map: hwTex, roughness: 0.72, metalness: 0.1 });
  const hwConcreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

  const buildHighwaySegment = (
    axis: 'x' | 'z',
    fixedCoordInit: number,
    spanStart: number,
    spanEnd: number,
    elevY: number,
    carCount: number
  ) => {
    // Asegurar que la autopista nunca invada el circuito
    let fixedCoord = fixedCoordInit;
    const stepSign = fixedCoordInit >= 0 ? 1 : -1;
    for (let guard = 0; guard < 6; guard++) {
      let safe = true;
      for (let s = 0; s <= 12; s++) {
        const along = spanStart + ((spanEnd - spanStart) * s) / 12;
        const cx = axis === 'x' ? along : fixedCoord;
        const cz = axis === 'x' ? fixedCoord : along;
        if (minDistanceToTrack(cx, cz, denseSamples) < 17) {
          safe = false;
          break;
        }
      }
      if (safe) break;
      fixedCoord += stepSign * 14;
    }

    const totalLen = Math.abs(spanEnd - spanStart);
    const midAlong = (spanStart + spanEnd) * 0.5;
    const hwWidth = 14.5;
    const hwGroup = new THREE.Group();
    hwGroup.position.set(axis === 'x' ? midAlong : fixedCoord, elevY, axis === 'x' ? fixedCoord : midAlong);
    if (axis === 'z') hwGroup.rotation.y = Math.PI / 2;

    // Tablero y calzada de 4 carriles
    const deck = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 0.7, hwWidth), hwConcreteMat);
    deck.position.y = -0.35;
    deck.receiveShadow = true;
    hwGroup.add(deck);

    const surface = new THREE.Mesh(new THREE.PlaneGeometry(hwWidth - 1.2, totalLen), hwRoadMat);
    surface.rotation.x = -Math.PI / 2;
    surface.rotation.z = Math.PI / 2;
    surface.position.y = 0.03;
    hwGroup.add(surface);

    // Barreras laterales + mediana central
    [-hwWidth * 0.5 + 0.3, 0, hwWidth * 0.5 - 0.3].forEach((zPos) => {
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 0.75, 0.38), hwConcreteMat);
      barrier.position.set(0, 0.38, zPos);
      hwGroup.add(barrier);
    });

    // Pilares de hormigón hasta el suelo + farolas de autopista
    const pierStep = 34;
    const countPiers = Math.max(3, Math.floor(totalLen / pierStep));
    const pierGeo = new THREE.CylinderGeometry(0.85, 1.05, Math.max(1.2, elevY), 8);
    const lampArmMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde047,
      emissiveIntensity: isNight ? 1.6 : 0.4,
    });
    for (let p = 0; p <= countPiers; p++) {
      const lx = -totalLen * 0.5 + (p / countPiers) * totalLen;
      const pier = new THREE.Mesh(pierGeo, hwConcreteMat);
      pier.position.set(lx, -elevY * 0.5 - 0.3, 0);
      hwGroup.add(pier);

      if (p % 2 === 0) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 6), hwConcreteMat);
        pole.position.set(lx, 2.2, 0);
        const lum = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 2.6), lampArmMat);
        lum.position.set(lx, 4.45, 0);
        hwGroup.add(pole, lum);
      }
    }

    worldGroup.add(hwGroup);

    // Sembrar vehículos en los 4 carriles (2 por sentido)
    const lanes = [-4.9, -2.3, 2.3, 4.9];
    for (let c = 0; c < carCount; c++) {
      const laneIdx = c % lanes.length;
      const dir: 1 | -1 = laneIdx < 2 ? 1 : -1;
      trafficCars.push({
        axis,
        posAlong: spanStart + (totalLen * ((c + 0.35) / carCount)),
        minAlong: spanStart,
        maxAlong: spanEnd,
        fixedCoord,
        laneOffset: lanes[laneIdx],
        dir,
        speed: 19 + (c % 5) * 3.4,
        y: elevY + 0.42,
        lengthScale: c % 6 === 0 ? 1.45 : 1.0,
      });
    }
  };

  // Autopista Norte siempre presente; Autopista Este en pistas urbanas para rodear la ciudad
  buildHighwaySegment('x', minZ - 58, minX - 165, maxX + 165, isUrban ? 5.2 : 3.8, isUrban ? 34 : 26);
  if (isUrban) {
    buildHighwaySegment('z', maxX + 60, minZ - 145, maxZ + 145, 6.6, 28);
  }

  let trafficBodyInst: THREE.InstancedMesh | null = null;
  let trafficHeadInst: THREE.InstancedMesh | null = null;
  let trafficTailInst: THREE.InstancedMesh | null = null;
  const hwHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: isNight ? 2.4 : 0.9,
  });
  const hwTailMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: isNight ? 2.3 : 1.0,
  });

  if (trafficCars.length > 0) {
    const carGeo = new THREE.BoxGeometry(3.4, 0.85, 1.55);
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.45 });
    const headGeo = new THREE.BoxGeometry(0.14, 0.24, 1.28);
    const tailGeo = new THREE.BoxGeometry(0.14, 0.24, 1.28);

    trafficBodyInst = new THREE.InstancedMesh(carGeo, carMat, trafficCars.length);
    trafficHeadInst = new THREE.InstancedMesh(headGeo, hwHeadMat, trafficCars.length);
    trafficTailInst = new THREE.InstancedMesh(tailGeo, hwTailMat, trafficCars.length);
    // Evitar culling prematuro mientras los vehículos recorren toda la autopista
    trafficBodyInst.frustumCulled = false;
    trafficHeadInst.frustumCulled = false;
    trafficTailInst.frustumCulled = false;

    const palette = [0xf8fafc, 0x94a3b8, 0x1e293b, 0xef4444, 0x0284c7, 0xf59e0b, 0x10b981];
    const col = new THREE.Color();
    for (let i = 0; i < trafficCars.length; i++) {
      col.setHex(palette[i % palette.length]);
      trafficBodyInst.setColorAt(i, col);
    }
    if (trafficBodyInst.instanceColor) trafficBodyInst.instanceColor.needsUpdate = true;

    worldGroup.add(trafficBodyInst, trafficHeadInst, trafficTailInst);
  }

  const updateWorld = (dt: number, _elapsed: number, nightFactor: number) => {
    if (!trafficBodyInst || !trafficHeadInst || !trafficTailInst) return;
    const glowBoost = isNight ? 2.4 : 0.9 + nightFactor * 1.6;
    hwHeadMat.emissiveIntensity = glowBoost;
    hwTailMat.emissiveIntensity = glowBoost;

    for (let i = 0; i < trafficCars.length; i++) {
      const tc = trafficCars[i];
      tc.posAlong += tc.dir * tc.speed * dt;
      if (tc.dir > 0 && tc.posAlong > tc.maxAlong) {
        tc.posAlong = tc.minAlong;
      } else if (tc.dir < 0 && tc.posAlong < tc.minAlong) {
        tc.posAlong = tc.maxAlong;
      }

      const wx = tc.axis === 'x' ? tc.posAlong : tc.fixedCoord + tc.laneOffset;
      const wz = tc.axis === 'x' ? tc.fixedCoord + tc.laneOffset : tc.posAlong;
      const yaw =
        tc.axis === 'x'
          ? tc.dir > 0
            ? 0
            : Math.PI
          : tc.dir > 0
            ? -Math.PI / 2
            : Math.PI / 2;

      _trafficDummy.position.set(wx, tc.y, wz);
      _trafficDummy.rotation.set(0, yaw, 0);
      _trafficDummy.scale.set(tc.lengthScale, 1, 1);
      _trafficDummy.updateMatrix();
      trafficBodyInst.setMatrixAt(i, _trafficDummy.matrix);

      const cosYaw = Math.cos(yaw);
      const sinYaw = Math.sin(yaw);
      const halfLen = 1.72 * tc.lengthScale;

      _headlightDummy.position.set(wx + cosYaw * halfLen, tc.y - 0.05, wz - sinYaw * halfLen);
      _headlightDummy.rotation.set(0, yaw, 0);
      _headlightDummy.updateMatrix();
      trafficHeadInst.setMatrixAt(i, _headlightDummy.matrix);

      _taillightDummy.position.set(wx - cosYaw * halfLen, tc.y - 0.05, wz + sinYaw * halfLen);
      _taillightDummy.rotation.set(0, yaw, 0);
      _taillightDummy.updateMatrix();
      trafficTailInst.setMatrixAt(i, _taillightDummy.matrix);
    }

    trafficBodyInst.instanceMatrix.needsUpdate = true;
    trafficHeadInst.instanceMatrix.needsUpdate = true;
    trafficTailInst.instanceMatrix.needsUpdate = true;
  };

  // Posicionar vehículos de autopista en t = 0
  updateWorld(0, 0, 0);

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
    for (let i = 0; i < 64; i++) {
      const t = i / 64;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const cand = p.clone().addScaledVector(right, (i % 2 === 0 ? 1 : -1) * (trackHalfWidth + 7.2));
      if (minDistanceToTrack(cand.x, cand.z, denseSamples) >= trackHalfWidth + 5.0) {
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
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.5, 6);
    trunkGeo.translate(0, 1.25, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.92 });
    const crownGeo = new THREE.ConeGeometry(2.05, 6.0, 7);
    crownGeo.translate(0, 5.0, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.85 });

    const treeSpots: { x: number; z: number; scale: number; tint: number }[] = [];
    for (let i = 0; i < 240; i++) {
      const t = (i * 0.6180339) % 1;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = trackHalfWidth + 13 + (i % 8) * 14;
      const sign = i % 2 === 0 ? 1 : -1;
      const tx = p.x + right.x * sign * dist;
      const tz = p.z + right.z * sign * dist;
      if (minDistanceToTrack(tx, tz, denseSamples) >= trackHalfWidth + 9.5) {
        treeSpots.push({
          x: tx,
          z: tz,
          scale: 0.9 + (i % 5) * 0.085,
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
    pitCurve,
    pitAwaySign,
    isNight,
    skyColor,
    startPoint,
    startTangent,
    startT: bestT,
    pitSide,
    trackHalfWidth,
    updateWorld,
  };
}
