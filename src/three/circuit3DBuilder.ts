import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CircuitSpec, TrackSkinId } from '../types';
import { RIVAL_TEAMS_DATA } from '../data/gameData';
import { CIRCUIT_WORLD_SCALE, getCircuitTrackHalfWidth } from '../utils/racePhysics';
import { resolveTrackBiome, TrackBiomeProfile } from './trackBiomes';
import {
  createAsphaltPBRSet,
  createKerbPBRSet,
  createTerrainPBRSet,
} from './proceduralTextures';
import {
  getPitBoxTForSlot,
  getPitLaneSpecForCircuit,
  PitLaneSpec,
} from './pitLanePath';

export interface BuiltCircuit3D {
  worldGroup: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  pitCurve: THREE.CatmullRomCurve3;
  pitAwaySign: 1 | -1;
  pitLaneSpec: PitLaneSpec;
  isNight: boolean;
  isDesert: boolean;
  skyColor: THREE.Color;
  biome: TrackBiomeProfile;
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

const DESERT_CIRCUIT_IDS = new Set([
  'barein',
  'abudabi',
  'eeuu_costa',
]);

const COASTAL_NIGHT_HARBOR_IDS = new Set([
  'monaco',
  'singapur',
  'abudabi',
]);

const CONIFER_BIOME_IDS = new Set([
  'austria',
  'belgica',
  'alemania_eifel',
  'nurburgring_sprint',
  'canada',
  'rusia',
  'eeuu_este',
]);

const _trafficDummy = new THREE.Object3D();
const _headlightDummy = new THREE.Object3D();
const _taillightDummy = new THREE.Object3D();
const _crowdDummy = new THREE.Object3D();
const _bubbleDummy = new THREE.Object3D();
const _ambientDummy = new THREE.Object3D();
const _flagDummy = new THREE.Object3D();

function mergeGeoParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i].index ? parts[i].toNonIndexed() : parts[i].clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    if (!g.getAttribute('uv') && posAttr) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(posAttr.count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
    parts[i].dispose();
  }
  const merged = mergeGeometries(normalized, false);
  for (let i = 0; i < normalized.length; i++) {
    normalized[i].dispose();
  }
  return merged ?? new THREE.BoxGeometry(1, 1, 1);
}

function createAsphaltTexture(maxAniso: number, skin: TrackSkinId = 'default'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const baseAsphalt: Record<TrackSkinId, string> = {
    default: '#232530',
    galactic: '#16112b',
    neon_cyber: '#121826',
    solar_desert: '#2c241d',
    tropical_beach: '#2a333d',
    underwater_abyss: '#0c2334',
    lunar_base: '#2b303a',
    volcanic_caldera: '#1c1515',
    sakura_spring: '#272936',
    sahara_dunes: '#30271e',
    arctic_glacier: '#263445',
    orbital_station: '#182132',
    autumn_redwood: '#282320',
  };
  ctx.fillStyle = baseAsphalt[skin] ?? '#232530';
  ctx.fillRect(0, 0, 256, 256);

  // Grano mineral o detalle superficial según skin
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    if (skin === 'galactic' && i % 9 === 0) {
      ctx.fillStyle = i % 18 === 0 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(192, 132, 252, 0.65)';
    } else if (skin === 'underwater_abyss' && i % 10 === 0) {
      ctx.fillStyle = 'rgba(45, 212, 191, 0.42)';
    } else if (skin === 'volcanic_caldera' && i % 14 === 0) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
    } else if (skin === 'arctic_glacier' && i % 8 === 0) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    } else {
      const v = skin === 'lunar_base' ? 42 + Math.floor(Math.random() * 28) : 28 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    }
    ctx.fillRect(x, y, 2, 2);
  }

  // Huella central y líneas de borde según skin
  const edgeColors: Record<TrackSkinId, string> = {
    default: 'rgba(255,255,255,0.16)',
    galactic: 'rgba(192,132,252,0.55)',
    neon_cyber: 'rgba(0,247,255,0.55)',
    solar_desert: 'rgba(251,191,36,0.45)',
    tropical_beach: 'rgba(56,189,248,0.45)',
    underwater_abyss: 'rgba(45,212,191,0.55)',
    lunar_base: 'rgba(248,250,252,0.5)',
    volcanic_caldera: 'rgba(249,115,22,0.58)',
    sakura_spring: 'rgba(244,114,182,0.52)',
    sahara_dunes: 'rgba(250,204,21,0.45)',
    arctic_glacier: 'rgba(125,211,252,0.55)',
    orbital_station: 'rgba(99,102,241,0.6)',
    autumn_redwood: 'rgba(245,158,11,0.45)',
  };
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  const edgeCol = edgeColors[skin] ?? 'rgba(255,255,255,0.16)';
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
  const kerbPairs: Record<TrackSkinId, [string, string]> = {
    default: ['#e00600', '#f1f5f9'],
    galactic: ['#a855f7', '#38bdf8'],
    neon_cyber: ['#00f7ff', '#ec4899'],
    solar_desert: ['#f59e0b', '#1e293b'],
    tropical_beach: ['#06b6d4', '#fb7185'],
    underwater_abyss: ['#2dd4bf', '#0284c7'],
    lunar_base: ['#38bdf8', '#f8fafc'],
    volcanic_caldera: ['#ea580c', '#1c1917'],
    sakura_spring: ['#f472b6', '#ffffff'],
    sahara_dunes: ['#eab308', '#9a3412'],
    arctic_glacier: ['#38bdf8', '#f8fafc'],
    orbital_station: ['#6366f1', '#22d3ee'],
    autumn_redwood: ['#d97706', '#991b1b'],
  };
  const [c1, c2] = kerbPairs[skin] ?? ['#e00600', '#f1f5f9'];
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = c2;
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
  skin: TrackSkinId = 'default',
  isDesert = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (skin === 'galactic') {
    ctx.fillStyle = '#090517';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(139, 92, 246, ${0.08 + Math.random() * 0.18})`
          : `rgba(14, 165, 233, ${0.08 + Math.random() * 0.14})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (skin === 'neon_cyber') {
    ctx.fillStyle = '#080e1a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(0, 247, 255, 0.12)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 512; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }
  } else if (skin === 'tropical_beach') {
    ctx.fillStyle = '#e5c585';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 8) {
      const wave = Math.sin((y / 512) * Math.PI * 12) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(255, 244, 214, ${0.12 + wave * 0.14})`;
      ctx.fillRect(0, y, 512, 4);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(180,130,65,0.16)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
    }
  } else if (skin === 'underwater_abyss') {
    ctx.fillStyle = '#09344a';
    ctx.fillRect(0, 0, 512, 512);
    // Cáusticas submarinas luminosas
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
    ctx.lineWidth = 2.5;
    for (let c = 0; c < 42; c++) {
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 512, 14 + (c % 5) * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.18)' : 'rgba(13,148,136,0.16)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
  } else if (skin === 'lunar_base') {
    ctx.fillStyle = '#68707c';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(226,232,240,0.16)' : 'rgba(30,41,59,0.2)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    for (let c = 0; c < 26; c++) {
      const cx = (c * 97) % 480 + 16;
      const cy = (c * 151) % 480 + 16;
      const r = 10 + (c % 5) * 7;
      ctx.fillStyle = 'rgba(45,52,64,0.34)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (skin === 'volcanic_caldera') {
    ctx.fillStyle = '#181111';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(68,42,36,0.3)' : 'rgba(15,10,10,0.35)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
    // Grietas de magma incandescente
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
    ctx.lineWidth = 2.5;
    for (let f = 0; f < 20; f++) {
      let fx = (f * 73) % 512;
      let fy = (f * 139) % 512;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let s = 0; s < 5; s++) {
        fx += ((s % 2 === 0 ? 1 : -1) * 24) + (f % 11);
        fy += 28;
        ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }
  } else if (skin === 'sakura_spring') {
    ctx.fillStyle = '#246636';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4800; i++) {
      ctx.fillStyle =
        i % 9 === 0
          ? 'rgba(249, 168, 212, 0.48)'
          : i % 3 === 0
            ? 'rgba(74, 162, 92, 0.25)'
            : 'rgba(26, 78, 42, 0.25)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
  } else if (skin === 'arctic_glacier') {
    ctx.fillStyle = '#dceefb';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3800; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(125,211,252,0.22)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 16; k++) {
      ctx.beginPath();
      const kx = (k * 83) % 512;
      const ky = (k * 127) % 512;
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx + 46, ky + 32);
      ctx.stroke();
    }
  } else if (skin === 'orbital_station') {
    ctx.fillStyle = '#1b2436';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 512; g += 64) {
      ctx.strokeRect(g + 2, 2, 60, 60);
      for (let y = 64; y < 512; y += 64) {
        ctx.strokeRect(g + 2, y + 2, 60, 60);
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.stroke();
  } else if (skin === 'autumn_redwood') {
    ctx.fillStyle = '#47301b';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle =
        i % 5 === 0
          ? 'rgba(217, 119, 6, 0.35)'
          : i % 5 === 1
            ? 'rgba(185, 28, 28, 0.28)'
            : i % 5 === 2
              ? 'rgba(234, 179, 8, 0.25)'
              : 'rgba(69, 41, 20, 0.32)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
  } else if (isDesert) {
    // Arena dorada/ocre esculpida por el viento con dunas y motas minerales
    ctx.fillStyle = isNight ? '#5c4128' : skin === 'solar_desert' ? '#b8763e' : '#cfa062';
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 6) {
      const wave = Math.sin((y / 512) * Math.PI * 16) * 0.5 + 0.5;
      ctx.fillStyle = isNight
        ? `rgba(148, 107, 64, ${0.08 + wave * 0.12})`
        : `rgba(242, 206, 152, ${0.10 + wave * 0.16})`;
      ctx.fillRect(0, y, 512, 3);
    }
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle =
        i % 3 === 0
          ? isNight
            ? 'rgba(46, 30, 16, 0.25)'
            : 'rgba(130, 82, 38, 0.18)'
          : isNight
            ? 'rgba(179, 134, 84, 0.16)'
            : 'rgba(255, 234, 194, 0.22)';
      ctx.fillRect(x, y, 3, 2);
    }
  } else {
    ctx.fillStyle = isNight ? '#111622' : '#182b20';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = isNight
        ? `rgba(38, 52, 74, ${0.12 + Math.random() * 0.16})`
        : i % 4 === 0
          ? `rgba(60, 122, 68, ${0.14 + Math.random() * 0.18})`
          : `rgba(36, 78, 46, ${0.15 + Math.random() * 0.22})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(54, 54);
  tex.anisotropy = maxAniso;
  return tex;
}

function createDesertDuneTexture(isNight: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  if (isNight) {
    grad.addColorStop(0, '#4f3822');
    grad.addColorStop(0.5, '#745334');
    grad.addColorStop(1, '#3d2a19');
  } else {
    grad.addColorStop(0, '#b98349');
    grad.addColorStop(0.5, '#e2b77d');
    grad.addColorStop(1, '#9f6b36');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = isNight ? 'rgba(255, 224, 178, 0.06)' : 'rgba(255, 245, 224, 0.14)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4a3322';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 124;
    const y = Math.random() * 230;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 18, 10, 0.45)' : 'rgba(112, 82, 58, 0.35)';
    ctx.fillRect(x, y, 3 + (i % 3), 18 + (i % 24));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createFoliageTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4e8d2';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255, 255, 255, 0.35)'
        : i % 3 === 1
          ? 'rgba(92, 130, 88, 0.42)'
          : 'rgba(48, 84, 52, 0.38)';
    ctx.beginPath();
    ctx.arc(Math.random() * 128, Math.random() * 128, 2 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSpectatorFaceTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Base neutra clara para permitir variación natural de tono de piel vía instanceColor
  ctx.fillStyle = '#fff3e6';
  ctx.fillRect(0, 0, 128, 128);

  // Sombreado sutil de nuca y laterales (pelo corto / contorno) en bordes u<0.28 y u>0.72
  ctx.fillStyle = '#3b2b23';
  ctx.fillRect(0, 0, 34, 128);
  ctx.fillRect(94, 0, 34, 128);
  ctx.fillRect(0, 0, 128, 28);
  // Patillas suaves hacia la cara
  ctx.fillRect(34, 24, 7, 40);
  ctx.fillRect(87, 24, 7, 40);

  // Cara centrada en u = 0.5 (x = 64), y = 64 -> orientada a +Z con rotateY(-PI/2)
  // Mejillas cálidas
  ctx.fillStyle = 'rgba(235, 118, 102, 0.34)';
  ctx.beginPath();
  ctx.arc(50, 72, 6.5, 0, Math.PI * 2);
  ctx.arc(78, 72, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Cejas expresivas
  ctx.strokeStyle = '#1f1612';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 51);
  ctx.lineTo(57, 49);
  ctx.moveTo(71, 49);
  ctx.lineTo(82, 51);
  ctx.stroke();

  // Ojos definidos (esclerótica + iris + brillo)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(52, 60, 5.2, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(76, 60, 5.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#171717';
  ctx.beginPath();
  ctx.arc(52.5, 60.5, 3.1, 0, Math.PI * 2);
  ctx.arc(76.5, 60.5, 3.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(53.8, 59, 1.1, 0, Math.PI * 2);
  ctx.arc(77.8, 59, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Puente nasal sutil
  ctx.strokeStyle = 'rgba(138, 86, 62, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.lineTo(63, 71);
  ctx.lineTo(66, 72);
  ctx.stroke();

  // Sonrisa animada animando en la grada
  ctx.fillStyle = '#8b2635';
  ctx.beginPath();
  ctx.arc(64, 80, 7.5, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(58.5, 80, 11, 2.6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTeamHQSignTexture(
  teamName: string,
  primaryHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b101d';
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 26, 128);
  ctx.fillRect(0, 0, 512, 12);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 114, 512, 14);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TEAM HEADQUARTERS · PADDOCK CAMPUS', 44, 38);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(teamName.toUpperCase().slice(0, 18), 44, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowFacadeTexture(
  isNight: boolean,
  maxAniso: number,
  isDesert = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isDesert ? (isNight ? '#2c221b' : '#b8946d') : isNight ? '#151a28' : '#2b3242';
  ctx.fillRect(0, 0, 128, 256);

  for (let row = 8; row < 248; row += 18) {
    for (let col = 8; col < 120; col += 16) {
      const lit = Math.random() > (isNight ? 0.35 : 0.72);
      ctx.fillStyle = lit
        ? Math.random() > 0.3
          ? isDesert
            ? '#fde68a'
            : '#a5f3fc'
          : '#fde68a'
        : isDesert
          ? '#4a3828'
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
  yOffset: number,
  tileMeters = 0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const lastRight = new THREE.Vector3(1, 0, 0);
  const prevPt = curve.getPointAt(0);
  let arcDist = 0;

  for (let i = 0; i <= segments; i++) {
    const t = (i % segments) / segments;
    const pt = curve.getPointAt(t);
    if (i > 0) {
      arcDist += pt.distanceTo(prevPt);
    }
    prevPt.copy(pt);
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

    // Real-world arc-length UV mapping so textures never stretch across long vs short circuits
    const vCoord = tileMeters > 0 ? arcDist / tileMeters : i / segments;
    uvs.push(0, vCoord);
    uvs.push(1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const uvArr = new THREE.Float32BufferAttribute(uvs, 2);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', uvArr);
  // Three.js r151+ / r187 reads aoMap from uv1
  geo.setAttribute('uv1', uvArr.clone());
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
  tEnd = 1,
  tileMeters = 0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const lastRight = new THREE.Vector3(1, 0, 0);
  const prevPt = curve.getPointAt(tStart);
  let arcDist = 0;

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const t = tStart + (tEnd - tStart) * frac;
    const pt = curve.getPointAt(t);
    if (i > 0) {
      arcDist += pt.distanceTo(prevPt);
    }
    prevPt.copy(pt);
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

    const vCoord = tileMeters > 0 ? arcDist / tileMeters : frac;
    uvs.push(0, vCoord);
    uvs.push(1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const uvArr = new THREE.Float32BufferAttribute(uvs, 2);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', uvArr);
  geo.setAttribute('uv1', uvArr.clone());
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPitLimitSignTexture(text: string, subText: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    // Speed limit circle on left
    ctx.beginPath();
    ctx.arc(96, 96, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 96, 98);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 40px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(subText, 182, 82);

    ctx.fillStyle = accentHex;
    ctx.font = '700 28px monospace';
    ctx.fillText('KM/H MAX', 182, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPitBoxNumberTexture(slotNumber: number, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, canvas.width, 16);
    ctx.fillRect(0, canvas.height - 16, canvas.width, 16);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 74px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(slotNumber).padStart(2, '0'), canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function sampleSvgPitCurve(
  circuit: CircuitSpec,
  trackCurve: THREE.CatmullRomCurve3,
  denseSamples: THREE.Vector3[],
  fallbackAnchor: THREE.Vector3,
  fallbackTangent: THREE.Vector3,
  fallbackRight: THREE.Vector3,
  pitSpec: PitLaneSpec,
  trackHalfWidth: number
): THREE.CatmullRomCurve3 {
  const svgNs = 'http://www.w3.org/2000/svg';
  const pitEl = document.createElementNS(svgNs, 'path');
  pitEl.setAttribute('d', circuit.svg.pitPath || '');
  const totalLen = pitEl.getTotalLength();

  const pts: THREE.Vector3[] = [];
  if (Number.isFinite(totalLen) && totalLen > 2) {
    const count = pitSpec.upgraded ? 48 : 36;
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

  const findNearestTrackT = (pt: THREE.Vector3): number => {
    let bestT = 0;
    let bestD = Infinity;
    for (let i = 0; i < 320; i++) {
      const t = i / 320;
      const tp = trackCurve.getPointAt(t);
      const d = (tp.x - pt.x) ** 2 + (tp.z - pt.z) ** 2;
      if (d < bestD) {
        bestD = d;
        bestT = t;
      }
    }
    return bestT;
  };

  const entryTrackT = findNearestTrackT(pts[0]);
  const exitTrackT = findNearestTrackT(pts[pts.length - 1]);
  const entrySnap = trackCurve.getPointAt(entryTrackT);
  const exitSnap = trackCurve.getPointAt(exitTrackT);
  pts[0].set(entrySnap.x, Math.max(0.085, entrySnap.y + 0.005), entrySnap.z);
  pts[pts.length - 1].set(exitSnap.x, Math.max(0.085, exitSnap.y + 0.005), exitSnap.z);

  // Garantizar holgura limpia en la zona central de boxes respecto a la pista principal
  const minClearance = pitSpec.upgraded ? Math.max(12.2, trackHalfWidth + 6.4) : 10.6;
  const guardMargin = pitSpec.upgraded ? 6 : 3;
  for (let i = guardMargin; i < pts.length - guardMargin; i++) {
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
    if (dist < minClearance && dist > 0.05) {
      const near = denseSamples[nearestIdx];
      const pushX = (pts[i].x - near.x) / dist;
      const pushZ = (pts[i].z - near.z) / dist;
      pts[i].x = near.x + pushX * minClearance;
      pts[i].z = near.z + pushZ * minClearance;
    }
  }

  // Suavizar entrada y salida con curvas Hermite tangentes a la pista principal en todos los circuitos,
  // con salvaguarda de sentido para evitar giros invertidos en trazados atípicos (Mónaco, Brasil, Japón, etc.).
  if (pitSpec.upgraded && pts.length >= 16) {
    const entryTan = trackCurve.getTangentAt(entryTrackT).setY(0).normalize();
    const exitTan = trackCurve.getTangentAt(exitTrackT).setY(0).normalize();
    const inAnchorIdx = 6;
    const outAnchorIdx = pts.length - 7;
    const inEnd = pts[inAnchorIdx].clone();
    const inDir = inEnd.clone().sub(pts[0]).setY(0);
    const inEndTan = pts[inAnchorIdx + 1].clone().sub(pts[inAnchorIdx - 1]).setY(0);
    const inDist = pts[0].distanceTo(inEnd);

    const outStart = pts[outAnchorIdx].clone();
    const outDir = pts[pts.length - 1].clone().sub(outStart).setY(0);
    const outStartTan = pts[outAnchorIdx + 1].clone().sub(pts[outAnchorIdx - 1]).setY(0);
    const outDist = outStart.distanceTo(pts[pts.length - 1]);

    const evalHermite = (
      p0: THREE.Vector3,
      m0: THREE.Vector3,
      p1: THREE.Vector3,
      m1: THREE.Vector3,
      u: number,
      out: THREE.Vector3
    ) => {
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      out
        .set(0, 0, 0)
        .addScaledVector(p0, h00)
        .addScaledVector(m0, h10)
        .addScaledVector(p1, h01)
        .addScaledVector(m1, h11);
      out.y = 0.085;
    };

    if (inDist > 0.5 && inDir.lengthSq() > 0.01 && inEndTan.lengthSq() > 0.0001) {
      inDir.normalize();
      inEndTan.normalize();
      if (entryTan.dot(inDir) < 0) entryTan.negate();
      if (inEndTan.dot(inDir) < 0) inEndTan.negate();
      const mIn0 = entryTan.clone().multiplyScalar(inDist * 1.15);
      const mIn1 = inEndTan.clone().multiplyScalar(inDist * 1.05);
      for (let i = 1; i < inAnchorIdx; i++) {
        evalHermite(pts[0], mIn0, inEnd, mIn1, i / inAnchorIdx, pts[i]);
      }
    }

    if (outDist > 0.5 && outDir.lengthSq() > 0.01 && outStartTan.lengthSq() > 0.0001) {
      outDir.normalize();
      outStartTan.normalize();
      if (outStartTan.dot(outDir) < 0) outStartTan.negate();
      if (exitTan.dot(outDir) < 0) exitTan.negate();
      const mOut0 = outStartTan.clone().multiplyScalar(outDist * 1.05);
      const mOut1 = exitTan.clone().multiplyScalar(outDist * 1.15);
      const outSpan = pts.length - 1 - outAnchorIdx;
      for (let i = 1; i < outSpan; i++) {
        evalHermite(outStart, mOut0, pts[pts.length - 1], mOut1, i / outSpan, pts[outAnchorIdx + i]);
      }
    }

    // Reafirmar suavizado lateral leve en la zona central de boxes para conducción en línea recta impecable
    for (let pass = 0; pass < 2; pass++) {
      const copy = pts.map((p) => p.clone());
      for (let i = inAnchorIdx; i <= outAnchorIdx; i++) {
        pts[i].x = copy[i - 1].x * 0.2 + copy[i].x * 0.6 + copy[i + 1].x * 0.2;
        pts[i].z = copy[i - 1].z * 0.2 + copy[i].z * 0.6 + copy[i + 1].z * 0.2;
      }
    }
  }

  const pitCurve = new THREE.CatmullRomCurve3(
    pts,
    false,
    'catmullrom',
    pitSpec.upgraded ? 0.18 : 0.25
  );
  pitCurve.arcLengthDivisions = 320;
  pitCurve.updateArcLengths();
  return pitCurve;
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

function buildGrandstand(accentHex: number, isDesert = false): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x5c4b3b : 0x2a3140,
    roughness: 0.86,
    metalness: 0.08,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x3b2f24 : 0x191f2c,
    roughness: 0.82,
    metalness: 0.14,
  });
  const seatsMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.56,
    metalness: 0.14,
  });
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const stairNoseMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.32,
    metalness: 0.72,
  });
  const roofUpperMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0xf5ebe0 : 0xe2e8f0,
    roughness: 0.36,
    metalness: 0.42,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.46,
    clearcoat: 1.0,
  });
  const vipGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c344d,
    roughness: 0.12,
    metalness: 0.82,
    clearcoat: 1.0,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });

  // Base inferior con dos túneles de acceso (vomitorios) iluminados
  const concourse = new THREE.Mesh(new THREE.BoxGeometry(24, 1.35, 3.2), darkBaseMat);
  concourse.position.set(0, 0.67, 0.3);
  concourse.castShadow = true;
  concourse.receiveShadow = true;
  g.add(concourse);

  const portalGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.9,
  });
  [-6.8, 6.8].forEach((vx) => {
    const portal = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 0.18), portalGlowMat);
    portal.position.set(vx, 0.58, 1.92);
    g.add(portal);
  });

  // 4 niveles escalonados de gradas + asientos + pasillos escalonados de seguridad
  for (let tier = 0; tier < 4; tier++) {
    const ty = 1.25 + tier * 1.15;
    const tz = -tier * 1.95;

    const riser = new THREE.Mesh(new THREE.BoxGeometry(24, 1.18, 2.05), concreteMat);
    riser.position.set(0, ty - 0.35, tz);
    riser.castShadow = true;
    riser.receiveShadow = true;
    g.add(riser);

    // Bancadas continuas con respaldo sutil
    const seatRow = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.32, 1.35), seatsMat);
    seatRow.position.set(0, ty + 0.36, tz - 0.1);
    g.add(seatRow);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.42, 0.2), seatsMat);
    backrest.position.set(0, ty + 0.66, tz - 0.72);
    g.add(backrest);

    // 3 escaleras de evacuación con bandas amarillas
    [-7.2, 0, 7.2].forEach((sx) => {
      const stairBlock = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.4, 1.75), stairMat);
      stairBlock.position.set(sx, ty + 0.37, tz - 0.05);
      g.add(stairBlock);

      const nose = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.18), stairNoseMat);
      nose.position.set(sx, ty + 0.58, tz + 0.75);
      g.add(nose);
    });
  }

  // Barandilla frontal acristalada de seguridad
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(23.4, 0.88, 0.08), glassMat);
  frontGlass.position.set(0, 1.8, 1.02);
  g.add(frontGlass);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.09, 0.14), steelMat);
  topRail.position.set(0, 2.26, 1.02);
  g.add(topRail);

  // Muros cortavientos laterales con franja del circuito
  [-12.0, 12.0].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.2, 8.2), darkBaseMat);
    sideWall.position.set(wx, 3.2, -2.6);
    sideWall.castShadow = true;
    g.add(sideWall);

    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 7.8), accentGlowMat);
    sideStripe.position.set(wx, 5.4, -2.6);
    g.add(sideStripe);
  });

  // Palco VIP y cabina de prensa en la coronación superior
  const vipBox = new THREE.Mesh(new THREE.BoxGeometry(21.6, 2.1, 2.2), vipGlassMat);
  vipBox.position.set(0, 6.25, -6.5);
  vipBox.castShadow = true;
  g.add(vipBox);

  // 5 columnas traseras y cerchas en voladizo soportando la cubierta curva
  [-10.5, -5.25, 0, 5.25, 10.5].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 8.6, 0.48), steelMat);
    post.position.set(x, 4.3, -7.7);
    post.castShadow = true;
    g.add(post);

    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 10.4), steelMat);
    rafter.position.set(x, 8.75, -3.1);
    rafter.rotation.x = 0.14;
    g.add(rafter);
  });

  // Cubierta superior en dos tonos + faldón luminoso + 4 focos hacia pista
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.36, 10.6), roofUpperMat);
  canopy.position.set(0, 9.02, -3.1);
  canopy.rotation.x = 0.14;
  canopy.castShadow = true;
  g.add(canopy);

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.24, 0.24), accentGlowMat);
  fascia.position.set(0, 8.28, 2.08);
  g.add(fascia);

  const floodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.5,
  });
  [-8.5, -2.8, 2.8, 8.5].forEach((fx) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.35), floodMat);
    pod.position.set(fx, 8.05, 1.95);
    pod.rotation.x = 0.35;
    g.add(pod);
  });

  return g;
}

function buildTeamHQBuilding(
  teamName: string,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  maxAniso: number,
  isDesert: boolean
): THREE.Group {
  const g = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x9c7953 : 0x334155,
    roughness: 0.85,
    metalness: 0.08,
  });
  const claddingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondaryHex),
    roughness: 0.42,
    metalness: 0.48,
  });
  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    roughness: 0.32,
    metalness: 0.38,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c2d42,
    roughness: 0.12,
    metalness: 0.84,
    clearcoat: 1.0,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0xf3e8d6 : 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.42,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x102542,
    roughness: 0.22,
    metalness: 0.78,
  });

  // 1. Podio de cimentación con franja de luz perimetral
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.48, 8.8), plinthMat);
  plinth.position.y = 0.24;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  const curbLight = new THREE.Mesh(new THREE.BoxGeometry(11.75, 0.12, 8.95), accentGlowMat);
  curbLight.position.y = 0.44;
  g.add(curbLight);

  // 2. Ala principal de ingeniería y recepción
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(10.4, 3.3, 7.2), claddingMat);
  mainWing.position.set(0, 2.13, -0.3);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  g.add(mainWing);

  // Alerones arquitectónicos verticales en el color principal de la escudería
  [-5.3, 5.3].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 7.8), primaryMat);
    fin.position.set(fx, 3.55, -0.15);
    fin.castShadow = true;
    g.add(fin);
  });

  // 3. Atrio superior acristalado de telemetría
  const upperAtrium = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.45, 6.2), glassMat);
  upperAtrium.position.set(0, 4.98, -0.45);
  upperAtrium.castShadow = true;
  g.add(upperAtrium);

  // Porche de entrada luminoso en la planta baja frontal
  const lobbyDoor = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.4, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.55,
      roughness: 0.25,
    })
  );
  lobbyDoor.position.set(0, 1.68, 3.34);
  g.add(lobbyDoor);

  // 4. Visera solar en voladizo (parasoles desérticos + paneles solares en azotea)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.38, 8.6), roofMat);
  canopy.position.set(0, 6.38, 0.15);
  canopy.castShadow = true;
  g.add(canopy);

  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.2, 0.26), primaryMat);
  roofTrim.position.set(0, 6.38, 4.46);
  g.add(roofTrim);

  // Placas solares y antena de telemetría
  [-2.6, 2.6].forEach((sx) => {
    const solar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.4), solarMat);
    solar.position.set(sx, 6.68, -0.9);
    solar.rotation.x = 0.22;
    g.add(solar);
  });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.4, 8), roofMat);
  mast.position.set(3.8, 7.75, 1.6);
  g.add(mast);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), accentGlowMat);
  beacon.position.set(3.8, 9.0, 1.6);
  g.add(beacon);

  // 5. Rótulo luminoso con el nombre real de cada escudería
  const signTex = createTeamHQSignTexture(teamName, primaryHex, accentHex);
  signTex.anisotropy = maxAniso;
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.35,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 0.65,
  });
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 1.35, 0.26),
    [claddingMat, claddingMat, claddingMat, claddingMat, signMat, signMat]
  );
  signBoard.position.set(-0.4, 7.25, 3.6);
  g.add(signBoard);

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
  options: {
    trackSkin?: TrackSkinId;
    wideTrack?: boolean;
    playerColors?: { primary: string; secondary: string; accent: string; teamName?: string };
    sceneryDensity?: number;
    upgradedInstancing?: boolean;
    trackTextureSize?: 256 | 512;
    enhancedTrackDetail?: boolean;
  } = {}
): BuiltCircuit3D {
  const skin: TrackSkinId = options.trackSkin ?? 'default';
  const sceneryDensity = THREE.MathUtils.clamp(options.sceneryDensity ?? 1.0, 0.35, 1.0);
  const upgradedInstancing = Boolean(options.upgradedInstancing);
  const biome = resolveTrackBiome(circuit, skin);
  const trackHalfWidth = getCircuitTrackHalfWidth(
    circuit.id,
    circuit.characteristics,
    Boolean(options.wideTrack)
  );
  const worldGroup = new THREE.Group();
  const isUrban = biome.isUrban || URBAN_CIRCUIT_IDS.has(circuit.id);
  const hasCustomSkin = skin !== 'default';
  const isDesert = biome.isDesert;
  const isNight = biome.isNight;

  const skyColor = new THREE.Color(biome.skyHorizon);

  const rawPts = sampleSvgTrackToPoints(circuit);
  const curve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.35);
  curve.arcLengthDivisions = 800;
  curve.updateArcLengths();
  const denseSamples = curve.getPoints(480);

  // 1. Terreno extenso PBR hasta el horizonte con mapa normal, rugosidad y oclusión ambiental (uv1)
  const terrainPBR = createTerrainPBRSet(biome, skin, maxAniso);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainPBR.map,
    normalMap: terrainPBR.normalMap,
    normalScale: new THREE.Vector2(biome.isDesert ? 1.1 : 0.72, biome.isDesert ? 1.1 : 0.72),
    roughnessMap: terrainPBR.roughnessMap,
    aoMap: terrainPBR.aoMap,
    aoMapIntensity: 0.92,
    roughness: 1.0,
    metalness: biome.terrainMetalness,
    envMapIntensity: biome.isNight ? 0.45 : 0.72,
  });
  const terrainGeo = new THREE.CircleGeometry(1080, 72);
  terrainGeo.setAttribute('uv1', terrainGeo.getAttribute('uv').clone());
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  // Decoración Espacial (Galáctica / Base Lunar / Estación Orbital)
  if (skin === 'galactic' || skin === 'lunar_base' || skin === 'orbital_station') {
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
      if (skin === 'galactic') {
        sCol.setHSL(0.55 + (s % 5) * 0.08, 0.85, 0.78);
      } else {
        sCol.setHSL(0.58, 0.25, 0.85 + (s % 3) * 0.05);
      }
      stars.setColorAt(s, sCol);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    stars.computeBoundingSphere();
    worldGroup.add(stars);

    if (skin === 'galactic') {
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
    } else if (skin === 'lunar_base') {
      // Planeta Tierra azul en el horizonte lunar
      const earth = new THREE.Mesh(
        new THREE.SphereGeometry(48, 28, 20),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: 0x0369a1,
          emissiveIntensity: 0.6,
          roughness: 0.55,
        })
      );
      earth.position.set(390, 185, -490);
      const clouds = new THREE.Mesh(
        new THREE.SphereGeometry(49.2, 24, 18),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.22 })
      );
      clouds.position.copy(earth.position);
      worldGroup.add(earth, clouds);
    } else if (skin === 'orbital_station') {
      // Arco terrestre inmenso bajo el horizonte de la estación espacial
      const earthArc = new THREE.Mesh(
        new THREE.SphereGeometry(360, 36, 24),
        new THREE.MeshStandardMaterial({
          color: 0x0369a1,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.48,
          roughness: 0.6,
        })
      );
      earthArc.position.set(0, -340, -680);
      worldGroup.add(earthArc);
    }
  }

  // Océano turquesa para Playa Tropical / Caldera de Lava / Aurora Ártica / Superficie Submarina
  if (skin === 'tropical_beach') {
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.16,
      roughness: 0.16,
      metalness: 0.22,
      clearcoat: 0.85,
    });
    const ocean = new THREE.Mesh(new THREE.RingGeometry(360, 1045, 64), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = 0.02;
    worldGroup.add(ocean);

    const foam = new THREE.Mesh(
      new THREE.RingGeometry(352, 363, 64),
      new THREE.MeshBasicMaterial({ color: 0xe0f7fa, transparent: true, opacity: 0.65 })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.025;
    worldGroup.add(foam);
  } else if (skin === 'volcanic_caldera') {
    const lavaRing = new THREE.Mesh(
      new THREE.RingGeometry(385, 1045, 64),
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xf97316,
        emissiveIntensity: 1.35,
        roughness: 0.35,
      })
    );
    lavaRing.rotation.x = -Math.PI / 2;
    lavaRing.position.y = 0.02;
    worldGroup.add(lavaRing);
  } else if (skin === 'underwater_abyss') {
    const waterSurface = new THREE.Mesh(
      new THREE.CircleGeometry(980, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    waterSurface.rotation.x = Math.PI / 2;
    waterSurface.position.y = 95;
    worldGroup.add(waterSurface);
  } else if (skin === 'arctic_glacier') {
    const auroraMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });
    const aurora = new THREE.Mesh(
      new THREE.CylinderGeometry(580, 620, 75, 48, 1, true, 0.3, Math.PI * 1.15),
      auroraMat
    );
    aurora.position.y = 140;
    worldGroup.add(aurora);
  } else if ((COASTAL_NIGHT_HARBOR_IDS.has(circuit.id) || biome.hasWater) && !hasCustomSkin) {
    // Bahía / costa decorativa en circuitos costeros y puertos (día o noche)
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: biome.waterColor,
      roughness: 0.14,
      metalness: biome.isNight ? 0.72 : 0.28,
      clearcoat: 0.96,
      clearcoatRoughness: 0.06,
      envMapIntensity: biome.isNight ? 1.15 : 1.35,
    });
    const innerWaterR = biome.waterInnerRadius;
    const water = new THREE.Mesh(new THREE.RingGeometry(innerWaterR, 1060, 72), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.015;
    worldGroup.add(water);
  }

  // 2. Cama / escapatoria, pianos PBR y asfalto PBR con mapeo UV por longitud real + AO (uv1)
  const apronGeo = buildTrackRibbonGeometry(
    curve,
    680,
    -(trackHalfWidth + CURB_WIDTH + 1.85),
    trackHalfWidth + CURB_WIDTH + 1.85,
    0.03,
    18
  );
  const apronMat = new THREE.MeshStandardMaterial({
    color: biome.apronColor,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: biome.isNight ? 0.5 : 0.75,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  worldGroup.add(apronMesh);

  // Pianos bicolores PBR en ambos bordes (relieve normal + desgaste + AO de junta)
  const kerbPBR = createKerbPBRSet(biome, maxAniso);
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbPBR.map,
    normalMap: kerbPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: kerbPBR.roughnessMap,
    aoMap: kerbPBR.aoMap,
    aoMapIntensity: 0.95,
    emissive: new THREE.Color(biome.kerbEmissive),
    emissiveIntensity: biome.kerbEmissive ? 0.5 : 0,
    roughness: 1.0,
    metalness: 0.08,
    envMapIntensity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const leftKerbGeo = buildTrackRibbonGeometry(
    curve,
    680,
    -(trackHalfWidth + CURB_WIDTH),
    -trackHalfWidth,
    0.06,
    4.6
  );
  const rightKerbGeo = buildTrackRibbonGeometry(
    curve,
    680,
    trackHalfWidth,
    trackHalfWidth + CURB_WIDTH,
    0.06,
    4.6
  );
  const leftKerbMesh = new THREE.Mesh(leftKerbGeo, kerbMat);
  leftKerbMesh.receiveShadow = true;
  const rightKerbMesh = new THREE.Mesh(rightKerbGeo, kerbMat);
  rightKerbMesh.receiveShadow = true;
  worldGroup.add(leftKerbMesh, rightKerbMesh);

  // Asfalto principal PBR (ruido mineral procedural, línea de goma pulida, mapa normal y AO)
  const asphaltPBR = createAsphaltPBRSet(
    biome,
    skin,
    maxAniso,
    options.trackTextureSize ?? 256,
    Boolean(options.enhancedTrackDetail)
  );
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltPBR.map,
    normalMap: asphaltPBR.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: asphaltPBR.roughnessMap,
    aoMap: asphaltPBR.aoMap,
    aoMapIntensity: 0.88,
    roughness: 1.0,
    metalness:
      skin === 'galactic' || skin === 'orbital_station' || skin === 'neon_cyber' ? 0.28 : 0.1,
    envMapIntensity: biome.isNight ? 0.85 : 1.05,
  });
  const roadGeo = buildTrackRibbonGeometry(
    curve,
    680,
    -trackHalfWidth,
    trackHalfWidth,
    0.09,
    16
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
  const pitLaneSpec = getPitLaneSpecForCircuit(circuit.id);
  const pitCurve = sampleSvgPitCurve(
    circuit,
    curve,
    denseSamples,
    startPoint,
    startTangent,
    startRight,
    pitLaneSpec,
    trackHalfWidth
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

  // Calzada principal del Pit Lane (Fast Lane) siguiendo pitCurve con UV por distancia real
  const fastLaneHalf = pitLaneSpec.upgraded ? 2.15 : 2.15;
  const pitAsphaltGeo = buildOpenRibbonGeometry(
    pitCurve,
    pitLaneSpec.upgraded ? 96 : 72,
    -fastLaneHalf,
    fastLaneHalf,
    0.084,
    0,
    1,
    14
  );
  const pitAsphaltMat = new THREE.MeshStandardMaterial({
    color: skin === 'galactic' ? 0x1a1333 : biome.isDesert ? 0x26201c : 0x1d222e,
    roughness: 0.76,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitRoadMesh = new THREE.Mesh(pitAsphaltGeo, pitAsphaltMat);
  pitRoadMesh.receiveShadow = true;
  worldGroup.add(pitRoadMesh);

  // Zona de trabajo frente a los boxes (Working Apron)
  const apronReach = pitLaneSpec.upgraded ? 5.55 : 4.85;
  const apronInner = pitAwaySign > 0 ? 1.85 : -apronReach;
  const apronOuter = pitAwaySign > 0 ? apronReach : -1.85;
  const pitWorkGeo = buildOpenRibbonGeometry(
    pitCurve,
    pitLaneSpec.upgraded ? 64 : 48,
    apronInner,
    apronOuter,
    0.082,
    0.15,
    0.85,
    10
  );
  const pitWorkMat = new THREE.MeshStandardMaterial({
    color: pitLaneSpec.upgraded ? 0x262d3d : 0x2b3142,
    roughness: 0.86,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitWorkMesh = new THREE.Mesh(pitWorkGeo, pitWorkMat);
  pitWorkMesh.receiveShadow = true;
  worldGroup.add(pitWorkMesh);

  // Líneas blancas de incorporación y salida segura en piloto (entry blend + exit blend)
  if (pitLaneSpec.upgraded) {
    const blendMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const entryLineGeo = buildOpenRibbonGeometry(
      pitCurve,
      18,
      -pitAwaySign * 2.15,
      -pitAwaySign * 1.94,
      0.092,
      0.01,
      pitLaneSpec.speedLimitStartT
    );
    const exitLineGeo = buildOpenRibbonGeometry(
      pitCurve,
      20,
      -pitAwaySign * 2.15,
      -pitAwaySign * 1.94,
      0.092,
      pitLaneSpec.speedLimitEndT,
      0.99
    );
    const outerEntryEdgeGeo = buildOpenRibbonGeometry(
      pitCurve,
      18,
      pitAwaySign * 1.94,
      pitAwaySign * 2.15,
      0.092,
      0.01,
      pitLaneSpec.speedLimitStartT
    );
    const outerExitEdgeGeo = buildOpenRibbonGeometry(
      pitCurve,
      20,
      pitAwaySign * 1.94,
      pitAwaySign * 2.15,
      0.092,
      pitLaneSpec.speedLimitEndT,
      0.99
    );
    worldGroup.add(
      new THREE.Mesh(entryLineGeo, blendMat),
      new THREE.Mesh(exitLineGeo, blendMat),
      new THREE.Mesh(outerEntryEdgeGeo, blendMat),
      new THREE.Mesh(outerExitEdgeGeo, blendMat)
    );
  }

  // Línea blanca/cian separadora entre fast lane y cajones de parada
  const pitLaneDivGeo = buildOpenRibbonGeometry(
    pitCurve,
    48,
    pitAwaySign * 1.94,
    pitAwaySign * 2.12,
    0.092,
    0.14,
    0.86
  );
  worldGroup.add(
    new THREE.Mesh(
      pitLaneDivGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: pitLaneSpec.upgraded ? 0xf8fafc : 0x00dce3,
        emissiveIntensity: pitLaneSpec.upgraded ? 0.25 : 0.4,
        roughness: 0.4,
      })
    )
  );

  // Muro de boxes (Pit Wall) entre el trazado principal y el fast lane
  const pitWallSegments = pitLaneSpec.upgraded ? 22 : 18;
  const pitWallWallSpots: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < pitWallSegments; i++) {
    const t = 0.17 + (i / (pitWallSegments - 1)) * 0.66;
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

  // Pórtico de límite de velocidad a la entrada (80 km/h) y semáforo verde a la salida de pitlane
  const placePitSign = (t: number, isExit: boolean) => {
    const sp = pitCurve.getPointAt(t);
    const stan = pitCurve.getTangentAt(t).normalize();
    const sright = new THREE.Vector3().crossVectors(stan, new THREE.Vector3(0, 1, 0)).normalize();
    const g = new THREE.Group();
    g.position.copy(sp);
    g.lookAt(sp.clone().add(stan));

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, pitLaneSpec.upgraded ? 0.52 : 0.38),
      new THREE.MeshStandardMaterial({
        color: isExit ? 0x10b981 : 0xfacc15,
        emissive: isExit ? 0x10b981 : 0xfacc15,
        emissiveIntensity: pitLaneSpec.upgraded ? 0.55 : 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.098;
    g.add(line);

    if (pitLaneSpec.upgraded) {
      // Pórtico completo elevado visible limpiamente desde la cámara cockpit al frenar y salir
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 });
      const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.1, 8), postMat);
      leftPost.position.set(-2.55, 2.05, 0);
      const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.1, 8), postMat);
      rightPost.position.set(2.55, 2.05, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.24, 0.24), postMat);
      beam.position.set(0, 4.0, 0);
      g.add(leftPost, rightPost, beam);

      const signTex = createPitLimitSignTexture(
        String(pitLaneSpec.speedLimitKmh),
        isExit ? 'FIN PIT' : 'LIMITADOR',
        isExit ? '#10b981' : '#f59e0b'
      );
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 1.25, 0.14),
        [
          postMat,
          postMat,
          postMat,
          postMat,
          new THREE.MeshBasicMaterial({ map: signTex }),
          new THREE.MeshBasicMaterial({ map: signTex }),
        ]
      );
      signBoard.position.set(0, 3.32, 0);
      g.add(signBoard);

      // Baliza de semáforo en salida de pitlane
      if (isExit) {
        const lightBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.95, 0.26),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
        );
        lightBox.position.set(pitAwaySign * 2.15, 2.55, 0);
        const greenLens = new THREE.Mesh(
          new THREE.CircleGeometry(0.14, 14),
          new THREE.MeshBasicMaterial({ color: 0x22c55e })
        );
        greenLens.position.set(0, -0.18, -0.14);
        greenLens.rotation.y = Math.PI;
        const redLens = new THREE.Mesh(
          new THREE.CircleGeometry(0.14, 14),
          new THREE.MeshBasicMaterial({ color: 0x450a0a })
        );
        redLens.position.set(0, 0.2, -0.14);
        redLens.rotation.y = Math.PI;
        lightBox.add(greenLens, redLens);
        g.add(lightBox);
      }
      worldGroup.add(g);
      return;
    }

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
  placePitSign(pitLaneSpec.speedLimitStartT, false);
  placePitSign(pitLaneSpec.speedLimitEndT, true);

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
    const tSlot = getPitBoxTForSlot(slot, pitLaneSpec);
    const sp = pitCurve.getPointAt(tSlot);
    const stan = pitCurve.getTangentAt(tSlot).normalize();
    const sright = new THREE.Vector3().crossVectors(stan, new THREE.Vector3(0, 1, 0)).normalize();
    const boxCenter = sp.clone().addScaledVector(sright, pitAwaySign * pitLaneSpec.boxLateralOffset);
    const boxYaw = Math.atan2(stan.x, stan.z);
    const accentHex = teamBoxColors[slot];

    const boxPad = new THREE.Group();
    boxPad.position.set(boxCenter.x, 0.09, boxCenter.z);
    boxPad.rotation.y = boxYaw;

    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(pitLaneSpec.upgraded ? 2.35 : 2.15, pitLaneSpec.upgraded ? 4.85 : 4.4),
      new THREE.MeshStandardMaterial({
        color: slot === 2 ? 0x063847 : 0x181d2b,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    frame.rotation.x = -Math.PI / 2;
    boxPad.add(frame);

    const stopStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(pitLaneSpec.upgraded ? 2.35 : 2.15, 0.34),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: slot === 2 ? 1.1 : 0.45,
      })
    );
    stopStrip.rotation.x = -Math.PI / 2;
    stopStrip.position.set(0, 0.006, pitLaneSpec.upgraded ? 2.25 : 2.05);
    boxPad.add(stopStrip);

    // Bandas laterales de posicionamiento de ruedas
    const sideX = pitLaneSpec.upgraded ? 1.1 : 1.02;
    [-sideX, sideX].forEach((lx) => {
      const sideLine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, pitLaneSpec.upgraded ? 4.65 : 4.2),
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

    // Número de box visible sobre el asfalto y línea guía de parada en Estados Unidos
    if (pitLaneSpec.upgraded) {
      const numTex = createPitBoxNumberTexture(
        slot + 1,
        `#${accentHex.toString(16).padStart(6, '0')}`
      );
      const numPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.88),
        new THREE.MeshBasicMaterial({ map: numTex, transparent: true })
      );
      numPlate.rotation.x = -Math.PI / 2;
      numPlate.position.set(0, 0.008, -1.65);
      boxPad.add(numPlate);

      const frontGuide = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      frontGuide.rotation.x = -Math.PI / 2;
      frontGuide.position.set(0, 0.009, 1.35);
      boxPad.add(frontGuide);
    }

    worldGroup.add(boxPad);

    // 4 mecánicos estáticos solo en circuitos sin equipo animado (los circuitos mejorados usan pitCrewBuilder)
    if (!pitLaneSpec.upgraded) {
      [
        { lat: -1.45, along: 1.2 },
        { lat: 1.45, along: 1.2 },
        { lat: -1.45, along: -1.2 },
        { lat: 1.45, along: -1.2 },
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

  // Explanada del Paddock + Complejo de Edificios HQ de las Escuderías
  const hqSpecs = [
    {
      team: options.playerColors?.teamName?.trim() || 'uRacer Racing Team',
      primary: options.playerColors?.primary ?? '#00dce3',
      secondary: options.playerColors?.secondary ?? '#0f172a',
      accent: options.playerColors?.accent ?? '#f8fafc',
    },
    ...RIVAL_TEAMS_DATA.map((rt) => ({
      team: rt.team,
      primary: rt.primary,
      secondary: rt.secondary,
      accent: rt.accent,
    })),
  ];
  const placedHqCenters: { x: number; z: number }[] = [];

  const paddockCenter = pitMid.clone().addScaledVector(pitMidRight, pitAwaySign * 26.5);
  if (minDistanceToTrack(paddockCenter.x, paddockCenter.z, denseSamples) >= 16) {
    const paddockGroup = new THREE.Group();
    paddockGroup.position.set(paddockCenter.x, 0, paddockCenter.z);
    paddockGroup.rotation.y = Math.atan2(pitMidTan.x, pitMidTan.z);

    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 72),
      new THREE.MeshStandardMaterial({
        color: isDesert ? (isNight ? 0x382a1e : 0x806346) : 0x242834,
        roughness: 0.88,
      })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.035;
    plaza.receiveShadow = true;
    paddockGroup.add(plaza);

    // Camiones/motorhomes logísticos en el extremo de la explanada
    const slateWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    const truckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });
    for (let t = -3; t <= 3; t++) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.1, 2.0), truckMat);
      truck.position.set(pitAwaySign * 9.5, 1.05, t * 8.4);
      truck.castShadow = true;
      paddockGroup.add(truck);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.75, 1.8), slateWallMat);
      cab.position.set(pitAwaySign * 12.2, 0.88, t * 8.4);
      paddockGroup.add(cab);
    }
    worldGroup.add(paddockGroup);
  }

  // Colocar hasta 6 edificios HQ directamente en el bulevar del Paddock si hay holgura libre
  let hqIdx = 0;
  for (let slot = 0; slot < 6 && hqIdx < hqSpecs.length; slot++) {
    const alongOffset = (slot - 2.5) * 13.4;
    const latOffset = pitAwaySign * 26.0;
    const hqCand = pitMid
      .clone()
      .addScaledVector(pitMidRight, latOffset)
      .addScaledVector(pitMidTan, alongOffset);
    if (
      minDistanceToTrack(hqCand.x, hqCand.z, denseSamples) >= trackHalfWidth + 14.5 &&
      minDistanceToTrack(hqCand.x, hqCand.z, pitSamples) >= 13.0
    ) {
      const spec = hqSpecs[hqIdx++];
      const hq = buildTeamHQBuilding(
        spec.team,
        spec.primary,
        spec.secondary,
        spec.accent,
        maxAniso,
        isDesert
      );
      hq.position.set(hqCand.x, 0, hqCand.z);
      hq.lookAt(pitMid.x + pitMidTan.x * alongOffset, 0, pitMid.z + pitMidTan.z * alongOffset);
      worldGroup.add(hq);
      placedHqCenters.push({ x: hqCand.x, z: hqCand.z });
    }
  }

  // Completar los edificios HQ restantes alrededor del circuito (especialmente visible en desiertos y rectas)
  const totalHqTarget = isDesert ? hqSpecs.length : Math.min(hqSpecs.length, 8);
  for (let probe = 0; probe < 36 && hqIdx < totalHqTarget; probe++) {
    const t = ((bestT + 0.11 + probe * 0.055) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    if (p.y > 0.7) continue;
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const side = probe % 2 === 0 ? 1 : -1;
    const cand = p.clone().addScaledVector(right, side * (trackHalfWidth + (isDesert ? 22.5 : 24.5)));

    const clearTrack = minDistanceToTrack(cand.x, cand.z, denseSamples) >= trackHalfWidth + 15.5;
    const clearPit = minDistanceToTrack(cand.x, cand.z, pitSamples) >= 16.5;
    const clearOtherHq = placedHqCenters.every(
      (o) => (o.x - cand.x) ** 2 + (o.z - cand.z) ** 2 >= 18 * 18
    );

    if (clearTrack && clearPit && clearOtherHq) {
      const spec = hqSpecs[hqIdx++];
      const hq = buildTeamHQBuilding(
        spec.team,
        spec.primary,
        spec.secondary,
        spec.accent,
        maxAniso,
        isDesert
      );
      hq.position.set(cand.x, 0, cand.z);
      hq.lookAt(p.x, 0, p.z);
      worldGroup.add(hq);
      placedHqCenters.push({ x: cand.x, z: cand.z });
    }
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

  // 4b. Escapatorias de grava / arena en curvas clave exteriores (evitando invadir el pitlane)
  const gravelMat = new THREE.MeshStandardMaterial({
    color: isDesert ? (isNight ? 0x785636 : 0xd29c5c) : isNight ? 0x3b352d : 0x8f8069,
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
  const boardPostTransforms: THREE.Matrix4[] = [];
  const boardDummy = new THREE.Object3D();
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

        if (upgradedInstancing) {
          boardDummy.position.set(bCand.x, 0.7, bCand.z);
          boardDummy.lookAt(bp.x - tangBase.x * 10, 0.7, bp.z - tangBase.z * 10);
          boardDummy.scale.set(1, 1, 1);
          boardDummy.updateMatrix();
          boardPostTransforms.push(boardDummy.matrix.clone());
        } else {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), boardPostMat);
          post.position.y = 0.7;
          boardGroup.add(post);
        }
        const panel = new THREE.Mesh(boardGeo, bMat);
        panel.position.y = 1.65;
        boardGroup.add(panel);
        worldGroup.add(boardGroup);
      }
    });
  });
  if (upgradedInstancing && boardPostTransforms.length > 0) {
    const bpInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 1.4, 0.12),
      boardPostMat,
      boardPostTransforms.length
    );
    boardPostTransforms.forEach((m, idx) => bpInst.setMatrixAt(idx, m));
    bpInst.instanceMatrix.needsUpdate = true;
    bpInst.computeBoundingSphere();
    worldGroup.add(bpInst);
  }

  // Torres de retransmisión TV y Comisarios
  const tvMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
  const tvCabinMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 });
  const tvTowerSpots: { x: number; z: number; lx: number; lz: number }[] = [];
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
      if (upgradedInstancing) {
        tvTowerSpots.push({ x: mcand.x, z: mcand.z, lx: mp.x, lz: mp.z });
      } else {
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
  }
  if (upgradedInstancing && tvTowerSpots.length > 0) {
    const legInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.48, 6.2, 8),
      tvMat,
      tvTowerSpots.length
    );
    const cabInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.9, 1.5, 1.9),
      tvCabinMat,
      tvTowerSpots.length
    );
    tvTowerSpots.forEach((sp, idx) => {
      boardDummy.position.set(sp.x, 3.1, sp.z);
      boardDummy.lookAt(sp.lx, 3.1, sp.lz);
      boardDummy.scale.set(1, 1, 1);
      boardDummy.updateMatrix();
      legInst.setMatrixAt(idx, boardDummy.matrix);
      boardDummy.position.set(sp.x, 6.6, sp.z);
      boardDummy.lookAt(sp.lx, 6.6, sp.lz);
      boardDummy.updateMatrix();
      cabInst.setMatrixAt(idx, boardDummy.matrix);
    });
    legInst.instanceMatrix.needsUpdate = true;
    cabInst.instanceMatrix.needsUpdate = true;
    legInst.computeBoundingSphere();
    cabInst.computeBoundingSphere();
    worldGroup.add(legInst, cabInst);
  }

  // 5. Gradas arquitectónicas + Público articulado con cara y brazos animables
  const standColors = [0xe00600, 0x00dce3, 0xf59e0b, 0x10b981, 0x3b82f6];
  const standAnchors: { x: number; z: number; yaw: number }[] = [];
  for (let s = 0; s < 30 && standAnchors.length < 11; s++) {
    const t = ((bestT + 0.04 + s * 0.036) % 1 + 1) % 1;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();

    for (const sign of [-1, 1]) {
      const cand = p.clone().addScaledVector(right, sign * (trackHalfWidth + 17.0));
      const clearHq = placedHqCenters.every(
        (hq) => (hq.x - cand.x) ** 2 + (hq.z - cand.z) ** 2 >= 18 * 18
      );
      if (
        clearHq &&
        minDistanceToTrack(cand.x, cand.z, denseSamples) >= trackHalfWidth + 12.0 &&
        minDistanceToTrack(cand.x, cand.z, pitSamples) >= 15.0
      ) {
        const stand = buildGrandstand(
          standColors[standAnchors.length % standColors.length],
          isDesert
        );
        stand.position.set(cand.x, 0, cand.z);
        stand.lookAt(p.x, 0, p.z);
        worldGroup.add(stand);
        standAnchors.push({ x: cand.x, z: cand.z, yaw: stand.rotation.y });
        break;
      }
    }
  }

  interface CheeringFanAnim {
    idx: number;
    wx: number;
    wy: number;
    wz: number;
    yaw: number;
    scale: number;
    phase: number;
    waveSpeed: number;
    bothArms: boolean;
  }
  const cheeringFans: CheeringFanAnim[] = [];
  let crowdLeftArmInst: THREE.InstancedMesh | null = null;
  let crowdRightArmInst: THREE.InstancedMesh | null = null;

  if (standAnchors.length > 0) {
    interface SpectatorSpot {
      x: number;
      y: number;
      z: number;
      yaw: number;
      scale: number;
      shirtIdx: number;
      skinIdx: number;
      capIdx: number;
      hasCap: boolean;
      cheering: boolean;
      phase: number;
    }
    const spectatorTransforms: SpectatorSpot[] = [];
    standAnchors.forEach((st, stIdx) => {
      const cosY = Math.cos(st.yaw);
      const sinY = Math.sin(st.yaw);
      for (let tier = 0; tier < 4; tier++) {
        const localY = 1.25 + tier * 1.15 + 0.52;
        const localZ = -tier * 1.95 - 0.08;
        for (let seat = -10.5; seat <= 10.5; seat += 1.25) {
          // Saltar las 3 escaleras de pasillo (-7.2, 0, +7.2) y pequeños huecos realistas
          if (Math.abs(seat) < 0.72 || Math.abs(Math.abs(seat) - 7.2) < 0.72) continue;
          const hash = Math.abs(Math.round(seat * 7) + tier * 13 + stIdx * 19);
          if (hash % 11 === 0) continue;
          const wx = st.x + seat * cosY + localZ * sinY;
          const wz = st.z - seat * sinY + localZ * cosY;
          spectatorTransforms.push({
            x: wx,
            y: localY,
            z: wz,
            yaw: st.yaw + ((hash % 5) - 2) * 0.06,
            scale: 1.16 + (hash % 4) * 0.04,
            shirtIdx: hash % 8,
            skinIdx: (hash >> 1) % 5,
            capIdx: (hash >> 2) % 7,
            hasCap: hash % 3 !== 0,
            cheering: hash % 5 <= 1,
            phase: (hash % 23) * 0.42,
          });
        }
      }
    });

    if (spectatorTransforms.length > 0) {
      // Cabeza con cara texturizada orientada a +Z (rotateY(-PI/2) alinea u=0.5 hacia +Z)
      const headGeo = new THREE.SphereGeometry(0.165, 12, 10);
      headGeo.rotateY(-Math.PI / 2);
      const faceTex = createSpectatorFaceTexture(maxAniso);
      const headMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        color: 0xffffff,
        roughness: 0.62,
      });

      // Gorra con visera hacia +Z
      const capGeo = mergeGeoParts([
        (() => {
          const g = new THREE.SphereGeometry(0.172, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
          g.translate(0, 0.02, 0);
          return g;
        })(),
        (() => {
          const brim = new THREE.BoxGeometry(0.24, 0.032, 0.18);
          brim.translate(0, 0.04, 0.14);
          return brim;
        })(),
      ]);
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });

      // Torso articulado con hombros y cuello
      const torsoGeo = mergeGeoParts([
        (() => {
          const chest = new THREE.CylinderGeometry(0.19, 0.16, 0.46, 8);
          chest.scale(1.18, 1, 0.78);
          chest.translate(0, 0.25, 0);
          return chest;
        })(),
        (() => {
          const collar = new THREE.CylinderGeometry(0.08, 0.1, 0.1, 8);
          collar.translate(0, 0.51, 0);
          return collar;
        })(),
      ]);
      const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 });

      // Piernas articuladas sentadas (muslos, rodillas, pantorrillas y calzado)
      const legsGeo = mergeGeoParts(
        [-0.1, 0.1].flatMap((lx) => {
          const thigh = new THREE.CylinderGeometry(0.065, 0.058, 0.34, 6);
          thigh.rotateX(Math.PI / 2);
          thigh.translate(lx, 0.04, 0.16);
          const shin = new THREE.CylinderGeometry(0.056, 0.046, 0.36, 6);
          shin.translate(lx, -0.15, 0.32);
          const shoe = new THREE.BoxGeometry(0.11, 0.075, 0.18);
          shoe.translate(lx, -0.34, 0.36);
          return [thigh, shin, shoe];
        })
      );
      const legsMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });

      // Brazo articulado (origen en articulación del hombro (0,0,0), cuelga hacia -Y con codo y mano)
      const buildArmGeo = (sideSign: -1 | 1) =>
        mergeGeoParts([
          (() => {
            const upper = new THREE.CylinderGeometry(0.052, 0.046, 0.24, 6);
            upper.translate(sideSign * 0.02, -0.11, 0.01);
            return upper;
          })(),
          (() => {
            const elbow = new THREE.SphereGeometry(0.052, 6, 5);
            elbow.translate(sideSign * 0.03, -0.23, 0.02);
            return elbow;
          })(),
          (() => {
            const fore = new THREE.CylinderGeometry(0.046, 0.038, 0.23, 6);
            fore.rotateX(-0.48);
            fore.translate(sideSign * 0.02, -0.33, 0.08);
            return fore;
          })(),
          (() => {
            const hand = new THREE.SphereGeometry(0.052, 6, 5);
            hand.translate(sideSign * 0.02, -0.42, 0.14);
            return hand;
          })(),
        ]);

      const leftArmGeo = buildArmGeo(-1);
      const rightArmGeo = buildArmGeo(1);
      const armMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });

      const count = spectatorTransforms.length;
      const crowdHeads = new THREE.InstancedMesh(headGeo, headMat, count);
      const crowdCaps = new THREE.InstancedMesh(capGeo, capMat, count);
      const crowdTorsos = new THREE.InstancedMesh(torsoGeo, torsoMat, count);
      const crowdLegs = new THREE.InstancedMesh(legsGeo, legsMat, count);
      crowdLeftArmInst = new THREE.InstancedMesh(leftArmGeo, armMat, count);
      crowdRightArmInst = new THREE.InstancedMesh(rightArmGeo, armMat, count);

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const shirtPalette = [
        0xef4444, 0x00dce3, 0xfacc15, 0xf8fafc, 0x22c55e, 0xf97316, 0x3b82f6, 0xec4899,
      ];
      const skinPalette = [0xf7d6ba, 0xe8b990, 0xc88d5b, 0xa1693c, 0x7c4a26];
      const pantsPalette = [0x1e293b, 0x0f172a, 0x334155, 0x475569];
      const capPalette = [0xe00600, 0x00dce3, 0xfacc15, 0x0f172a, 0xf8fafc, 0x2563eb, 0x10b981];

      spectatorTransforms.forEach((sp, i) => {
        const sc = sp.scale;
        const cosY = Math.cos(sp.yaw);
        const sinY = Math.sin(sp.yaw);

        // Piernas sentadas
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        crowdLegs.setMatrixAt(i, dummy.matrix);
        col.setHex(pantsPalette[i % pantsPalette.length]);
        crowdLegs.setColorAt(i, col);

        // Torso
        crowdTorsos.setMatrixAt(i, dummy.matrix);
        col.setHex(shirtPalette[sp.shirtIdx]);
        crowdTorsos.setColorAt(i, col);

        // Cabeza con cara orientada al circuito
        dummy.position.set(sp.x, sp.y + 0.72 * sc, sp.z);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        crowdHeads.setMatrixAt(i, dummy.matrix);
        col.setHex(skinPalette[sp.skinIdx]);
        crowdHeads.setColorAt(i, col);

        // Gorra opcional (si no lleva gorra se oculta a escala 0)
        dummy.position.set(sp.x, sp.y + 0.77 * sc, sp.z);
        dummy.scale.setScalar(sp.hasCap ? sc : 0.001);
        dummy.updateMatrix();
        crowdCaps.setMatrixAt(i, dummy.matrix);
        col.setHex(capPalette[sp.capIdx]);
        crowdCaps.setColorAt(i, col);

        // Hombros izquierdo y derecho en coordenadas mundo
        const shY = sp.y + 0.44 * sc;
        const lShX = sp.x - 0.25 * sc * cosY;
        const lShZ = sp.z + 0.25 * sc * sinY;
        const rShX = sp.x + 0.25 * sc * cosY;
        const rShZ = sp.z - 0.25 * sc * sinY;

        const armHex = shirtPalette[sp.shirtIdx];
        col.setHex(armHex);
        crowdLeftArmInst!.setColorAt(i, col);
        crowdRightArmInst!.setColorAt(i, col);

        dummy.scale.setScalar(sc);
        if (sp.cheering) {
          cheeringFans.push({
            idx: i,
            wx: sp.x,
            wy: sp.y,
            wz: sp.z,
            yaw: sp.yaw,
            scale: sc,
            phase: sp.phase,
            waveSpeed: 4.5 + (i % 4) * 0.9,
            bothArms: i % 2 === 0,
          });
          dummy.position.set(lShX, shY, lShZ);
          dummy.rotation.set(-2.55, sp.yaw, 0.28, 'YXZ');
          dummy.updateMatrix();
          crowdLeftArmInst!.setMatrixAt(i, dummy.matrix);

          dummy.position.set(rShX, shY, rShZ);
          dummy.rotation.set(i % 2 === 0 ? -2.45 : -0.45, sp.yaw, -0.25, 'YXZ');
          dummy.updateMatrix();
          crowdRightArmInst!.setMatrixAt(i, dummy.matrix);
        } else {
          dummy.position.set(lShX, shY, lShZ);
          dummy.rotation.set(-0.42, sp.yaw, -0.18, 'YXZ');
          dummy.updateMatrix();
          crowdLeftArmInst!.setMatrixAt(i, dummy.matrix);

          dummy.position.set(rShX, shY, rShZ);
          dummy.rotation.set(-0.38, sp.yaw, 0.18, 'YXZ');
          dummy.updateMatrix();
          crowdRightArmInst!.setMatrixAt(i, dummy.matrix);
        }
      });

      [crowdHeads, crowdCaps, crowdTorsos, crowdLegs, crowdLeftArmInst, crowdRightArmInst].forEach(
        (inst) => {
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
          worldGroup.add(inst);
        }
      );
    }
  }

  // 5b. Bioma exterior: Dunas doradas y rocas areniscas en Desiertos vs Colinas verdes en circuitos clásicos
  if (isDesert) {
    // Dunas esculpidas y crestas de arena alrededor del trazado + horizonte desértico
    const duneGeo = new THREE.SphereGeometry(32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    duneGeo.scale(1.65, 0.32, 1.05);
    const duneTex = createDesertDuneTexture(isNight, maxAniso);
    const duneMat = new THREE.MeshStandardMaterial({
      map: duneTex,
      roughness: 0.94,
      metalness: 0.02,
    });

    const duneSpots: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number; tone: number }[] = [];
    for (let d = 0; d < 78; d++) {
      const ang = (d / 78) * Math.PI * 2 + (d % 3) * 0.07;
      const isHorizon = d >= 34;
      const rad = isHorizon ? 360 + (d % 6) * 68 : 135 + (d % 5) * 38;
      const dx = Math.cos(ang) * rad;
      const dz = Math.sin(ang) * rad * 0.84;
      const minClear = isHorizon ? 78 : trackHalfWidth + 24;
      if (minDistanceToTrack(dx, dz, denseSamples) >= minClear && minDistanceToTrack(dx, dz, pitSamples) >= 26) {
        duneSpots.push({
          x: dx,
          z: dz,
          sx: (isHorizon ? 1.85 : 0.72) + (d % 4) * 0.25,
          sy: (isHorizon ? 1.55 : 0.65) + (d % 3) * 0.22,
          sz: (isHorizon ? 1.65 : 0.7) + ((d + 1) % 4) * 0.22,
          yaw: ang + (d % 5) * 0.35,
          tone: d % 4,
        });
      }
    }
    if (duneSpots.length > 0) {
      const dunesInst = new THREE.InstancedMesh(duneGeo, duneMat, duneSpots.length);
      dunesInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const dCol = new THREE.Color();
      const duneColors = isNight
        ? [0x6e5132, 0x5c4227, 0x7d5d3b, 0x4d361f]
        : [0xe6be83, 0xd4a464, 0xc48f4d, 0xf0cc96];
      duneSpots.forEach((dn, i) => {
        dummy.position.set(dn.x, -0.35, dn.z);
        dummy.rotation.set(0, dn.yaw, 0);
        dummy.scale.set(dn.sx, dn.sy, dn.sz);
        dummy.updateMatrix();
        dunesInst.setMatrixAt(i, dummy.matrix);
        dCol.setHex(duneColors[dn.tone]);
        dunesInst.setColorAt(i, dCol);
      });
      dunesInst.instanceMatrix.needsUpdate = true;
      if (dunesInst.instanceColor) dunesInst.instanceColor.needsUpdate = true;
      dunesInst.computeBoundingSphere();
      worldGroup.add(dunesInst);
    }

    // Formaciones rocosas estratificadas y mesetas de arenisca en zonas exteriores
    const rockGeo = mergeGeoParts([
      (() => {
        const base = new THREE.CylinderGeometry(3.8, 5.2, 3.2, 7);
        base.translate(0, 1.5, 0);
        return base;
      })(),
      (() => {
        const mid = new THREE.CylinderGeometry(2.5, 3.6, 2.5, 6);
        mid.translate(0.7, 3.8, -0.3);
        return mid;
      })(),
      (() => {
        const cap = new THREE.DodecahedronGeometry(2.0, 0);
        cap.scale(1.2, 0.72, 0.9);
        cap.translate(-0.6, 4.9, 0.4);
        return cap;
      })(),
    ]);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.04,
    });
    const rockSpots: { x: number; z: number; s: number; yaw: number; tone: number }[] = [];
    for (let r = 0; r < 68; r++) {
      const t = (r * 0.6180339) % 1;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = trackHalfWidth + 20 + (r % 7) * 16;
      const sign = r % 2 === 0 ? 1 : -1;
      const rx = p.x + right.x * sign * dist;
      const rz = p.z + right.z * sign * dist;
      if (
        minDistanceToTrack(rx, rz, denseSamples) >= trackHalfWidth + 16 &&
        minDistanceToTrack(rx, rz, pitSamples) >= 20 &&
        placedHqCenters.every((hq) => (hq.x - rx) ** 2 + (hq.z - rz) ** 2 >= 18 * 18)
      ) {
        rockSpots.push({ x: rx, z: rz, s: 0.85 + (r % 5) * 0.42, yaw: r * 1.1, tone: r % 4 });
      }
    }
    if (rockSpots.length > 0) {
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const rCol = new THREE.Color();
      const rockTones = isNight
        ? [0x593d28, 0x4a3120, 0x6b4b32, 0x3b2719]
        : [0xb86f42, 0x9c5631, 0xd48e58, 0x7c4527];
      rockSpots.forEach((rk, i) => {
        dummy.position.set(rk.x, -0.1, rk.z);
        dummy.rotation.set(0, rk.yaw, 0);
        dummy.scale.setScalar(rk.s);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
        rCol.setHex(rockTones[rk.tone]);
        rockInst.setColorAt(i, rCol);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      worldGroup.add(rockInst);
    }
  } else if (!isUrban) {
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
  const facadeTex = createWindowFacadeTexture(isNight, maxAniso, isDesert);
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  buildingGeo.translate(0, 0.5, 0);
  const buildingMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.42,
    metalness: isNight ? 0.58 : 0.28,
    emissive: isNight ? new THREE.Color(isDesert ? 0x2b1d12 : 0x0f243b) : new THREE.Color(0x000000),
    emissiveIntensity: 0.72,
  });

  const buildingCandidates: { x: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
  const buildingTotal = isUrban ? 155 : isDesert ? 22 : 70;
  for (let i = 0; i < buildingTotal; i++) {
    const ang = (i / buildingTotal) * Math.PI * 2 + (i % 5) * 0.035;
    const rad = isUrban
      ? 155 + (i % 7) * 54
      : isDesert
        ? 390 + (i % 4) * 65
        : isNight
          ? 310 + (i % 5) * 58
          : 360 + (i % 4) * 65;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad * (isUrban ? 0.8 : 0.72);
    if (minDistanceToTrack(bx, bz, denseSamples) >= (isUrban ? 26 : 38)) {
      buildingCandidates.push({
        x: bx,
        z: bz,
        sx: (isUrban ? 14 : 12) + (i % 4) * 4.5,
        sy: isUrban
          ? 28 + ((i * 11) % 58)
          : isNight
            ? 20 + ((i * 7) % 34)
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
    if (upgradedInstancing) {
      const pierCount = countPiers + 1;
      const lampSpots: number[] = [];
      for (let p = 0; p <= countPiers; p++) {
        if (p % 2 === 0) lampSpots.push(-totalLen * 0.5 + (p / countPiers) * totalLen);
      }
      const pierInst = new THREE.InstancedMesh(pierGeo, hwConcreteMat, pierCount);
      const poleInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.12, 0.14, 4.4, 6),
        hwConcreteMat,
        lampSpots.length
      );
      const lumInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.35, 0.22, 2.6),
        lampArmMat,
        lampSpots.length
      );
      const hwDummy = new THREE.Object3D();
      for (let p = 0; p <= countPiers; p++) {
        const lx = -totalLen * 0.5 + (p / countPiers) * totalLen;
        hwDummy.position.set(lx, -elevY * 0.5 - 0.3, 0);
        hwDummy.rotation.set(0, 0, 0);
        hwDummy.scale.set(1, 1, 1);
        hwDummy.updateMatrix();
        pierInst.setMatrixAt(p, hwDummy.matrix);
      }
      lampSpots.forEach((lx, idx) => {
        hwDummy.position.set(lx, 2.2, 0);
        hwDummy.updateMatrix();
        poleInst.setMatrixAt(idx, hwDummy.matrix);
        hwDummy.position.set(lx, 4.45, 0);
        hwDummy.updateMatrix();
        lumInst.setMatrixAt(idx, hwDummy.matrix);
      });
      pierInst.instanceMatrix.needsUpdate = true;
      poleInst.instanceMatrix.needsUpdate = true;
      lumInst.instanceMatrix.needsUpdate = true;
      pierInst.computeBoundingSphere();
      poleInst.computeBoundingSphere();
      lumInst.computeBoundingSphere();
      hwGroup.add(pierInst, poleInst, lumInst);
    } else {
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

  const bubbleSpots: { x: number; z: number; baseY: number; speed: number; phase: number; s: number }[] = [];
  let bubbleInst: THREE.InstancedMesh | null = null;
  if (skin === 'underwater_abyss') {
    const bubbleGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
    });
    for (let b = 0; b < 90; b++) {
      const t = (b * 0.6180339) % 1;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const cand = p.clone().addScaledVector(right, (b % 2 === 0 ? 1 : -1) * (trackHalfWidth + 10 + (b % 6) * 8));
      bubbleSpots.push({
        x: cand.x,
        z: cand.z,
        baseY: 2 + (b % 14) * 2.5,
        speed: 1.4 + (b % 4) * 0.55,
        phase: b * 0.7,
        s: 0.5 + (b % 4) * 0.35,
      });
    }
    bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleSpots.length);
    bubbleInst.frustumCulled = false;
    worldGroup.add(bubbleInst);
  }

  const updateWorld = (dt: number, elapsed: number, nightFactor: number) => {
    if (bubbleInst && bubbleSpots.length > 0) {
      for (let i = 0; i < bubbleSpots.length; i++) {
        const b = bubbleSpots[i];
        const y = ((b.baseY + elapsed * b.speed) % 44) + 1.2;
        _bubbleDummy.position.set(
          b.x + Math.sin(elapsed * 1.4 + b.phase) * 0.85,
          y,
          b.z + Math.cos(elapsed * 1.1 + b.phase) * 0.85
        );
        _bubbleDummy.scale.setScalar(b.s);
        _bubbleDummy.updateMatrix();
        bubbleInst.setMatrixAt(i, _bubbleDummy.matrix);
      }
      bubbleInst.instanceMatrix.needsUpdate = true;
    }

    if (trafficBodyInst && trafficHeadInst && trafficTailInst) {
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
    }

    // Animar brazos de espectadores vitoreando en las gradas
    if (cheeringFans.length > 0 && crowdLeftArmInst && crowdRightArmInst) {
      for (let i = 0; i < cheeringFans.length; i++) {
        const f = cheeringFans[i];
        const wave = Math.sin(elapsed * f.waveSpeed + f.phase);
        const cosY = Math.cos(f.yaw);
        const sinY = Math.sin(f.yaw);
        const shY = f.wy + 0.44 * f.scale;

        _crowdDummy.scale.setScalar(f.scale);
        _crowdDummy.position.set(
          f.wx - 0.25 * f.scale * cosY,
          shY,
          f.wz + 0.25 * f.scale * sinY
        );
        _crowdDummy.rotation.set(-2.55 + wave * 0.34, f.yaw, 0.28 + wave * 0.14, 'YXZ');
        _crowdDummy.updateMatrix();
        crowdLeftArmInst.setMatrixAt(f.idx, _crowdDummy.matrix);

        if (f.bothArms) {
          _crowdDummy.position.set(
            f.wx + 0.25 * f.scale * cosY,
            shY,
            f.wz - 0.25 * f.scale * sinY
          );
          _crowdDummy.rotation.set(-2.45 - wave * 0.32, f.yaw, -0.26 - wave * 0.14, 'YXZ');
          _crowdDummy.updateMatrix();
          crowdRightArmInst.setMatrixAt(f.idx, _crowdDummy.matrix);
        }
      }
      crowdLeftArmInst.instanceMatrix.needsUpdate = true;
      crowdRightArmInst.instanceMatrix.needsUpdate = true;
    }

    // Animar banderas de pista ondeando y partículas ambientales GPU-instanced por bioma
    if (flagInst && flagAnchors.length > 0) {
      for (let i = 0; i < flagAnchors.length; i++) {
        const fl = flagAnchors[i];
        _flagDummy.position.set(fl.x, 4.9, fl.z);
        _flagDummy.rotation.set(
          Math.sin(elapsed * 3.4 + fl.phase) * 0.08,
          fl.yaw + Math.sin(elapsed * 2.6 + fl.phase) * 0.22,
          0
        );
        _flagDummy.scale.set(1 + Math.sin(elapsed * 4.2 + fl.phase) * 0.06, 1, 1);
        _flagDummy.updateMatrix();
        flagInst.setMatrixAt(i, _flagDummy.matrix);
      }
      flagInst.instanceMatrix.needsUpdate = true;
    }

    if (ambientInst && ambientSeeds.length > 0) {
      const mode = biome.ambientParticleMode;
      for (let i = 0; i < ambientSeeds.length; i++) {
        const s = ambientSeeds[i];
        if (mode === 'birds') {
          const ang = s.phase + elapsed * s.speed * 0.08;
          const r = s.rad;
          const bx = Math.cos(ang) * r;
          const bz = Math.sin(ang) * r;
          const by = s.y + Math.sin(elapsed * 1.1 + s.phase) * 4.5;
          _ambientDummy.position.set(bx, by, bz);
          _ambientDummy.rotation.set(0, -ang, Math.sin(elapsed * 6.5 + s.phase) * 0.35);
          _ambientDummy.scale.set(s.scale, s.scale * 0.4, s.scale * 0.7);
        } else if (mode === 'snow' || mode === 'petals') {
          const y = ((s.y - elapsed * s.speed * 1.6) % 44 + 44) % 44 + 1.0;
          const x = s.x + Math.sin(elapsed * 0.9 + s.phase) * 5.2;
          const z = s.z + Math.cos(elapsed * 0.7 + s.phase) * 4.4;
          _ambientDummy.position.set(x, y, z);
          _ambientDummy.rotation.set(elapsed * 1.2 + s.phase, elapsed * 0.8, elapsed * 0.5);
          _ambientDummy.scale.setScalar(s.scale);
        } else if (mode === 'embers') {
          const y = ((s.y + elapsed * s.speed * 2.2) % 42) + 0.8;
          const x = s.x + Math.sin(elapsed * 1.6 + s.phase) * 2.8;
          const z = s.z + Math.cos(elapsed * 1.3 + s.phase) * 2.8;
          _ambientDummy.position.set(x, y, z);
          _ambientDummy.rotation.set(0, 0, 0);
          _ambientDummy.scale.setScalar(s.scale * (1 - y / 52));
        } else {
          const x = s.x + Math.sin(elapsed * 0.45 + s.phase) * 8.0;
          const z = s.z + Math.cos(elapsed * 0.38 + s.phase) * 6.5;
          const y = s.y + Math.sin(elapsed * 0.9 + s.phase) * 1.8;
          _ambientDummy.position.set(x, y, z);
          _ambientDummy.rotation.set(elapsed * 0.4, s.phase, 0);
          _ambientDummy.scale.setScalar(s.scale);
        }
        _ambientDummy.updateMatrix();
        ambientInst.setMatrixAt(i, _ambientDummy.matrix);
      }
      ambientInst.instanceMatrix.needsUpdate = true;
    }
  };

  // GPU-instanced Banderas ondeantes en los bordes de pista (vida visual en todos los circuitos)
  let flagInst: THREE.InstancedMesh | null = null;
  const flagAnchors: { x: number; z: number; yaw: number; phase: number }[] = [];
  {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.6, 5);
    poleGeo.translate(0, 2.8, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.32 });
    const flagGeo = new THREE.PlaneGeometry(1.9, 1.05, 3, 1);
    flagGeo.translate(0.95, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      side: THREE.DoubleSide,
      emissive: biome.isNight ? new THREE.Color(biome.rimColor) : new THREE.Color(0x000000),
      emissiveIntensity: biome.isNight ? 0.45 : 0,
    });
    const flagCandidates: { x: number; z: number; yaw: number; phase: number; color: number }[] = [];
    const palette = [
      new THREE.Color(options.playerColors?.primary ?? '#00dce3').getHex(),
      new THREE.Color(options.playerColors?.accent ?? '#facc15').getHex(),
      new THREE.Color(biome.kerbA).getHex(),
      0xffffff,
    ];
    for (let i = 0; i < 42; i++) {
      const t = i / 42;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const candX = p.x + right.x * side * (trackHalfWidth + 6.4);
      const candZ = p.z + right.z * side * (trackHalfWidth + 6.4);
      if (
        minDistanceToTrack(candX, candZ, denseSamples) >= trackHalfWidth + 4.8 &&
        minDistanceToTrack(candX, candZ, pitSamples) >= 9.5
      ) {
        flagCandidates.push({
          x: candX,
          z: candZ,
          yaw: Math.atan2(tang.x, tang.z) + (i % 3) * 0.18,
          phase: i * 0.9,
          color: palette[i % palette.length],
        });
      }
    }
    if (flagCandidates.length > 0) {
      const poles = new THREE.InstancedMesh(poleGeo, poleMat, flagCandidates.length);
      flagInst = new THREE.InstancedMesh(flagGeo, flagMat, flagCandidates.length);
      const col = new THREE.Color();
      flagCandidates.forEach((fc, i) => {
        _flagDummy.position.set(fc.x, 0, fc.z);
        _flagDummy.rotation.set(0, fc.yaw, 0);
        _flagDummy.scale.set(1, 1, 1);
        _flagDummy.updateMatrix();
        poles.setMatrixAt(i, _flagDummy.matrix);
        flagAnchors.push({ x: fc.x, z: fc.z, yaw: fc.yaw, phase: fc.phase });
        _flagDummy.position.set(fc.x, 4.9, fc.z);
        _flagDummy.updateMatrix();
        flagInst!.setMatrixAt(i, _flagDummy.matrix);
        col.setHex(fc.color);
        flagInst!.setColorAt(i, col);
      });
      poles.instanceMatrix.needsUpdate = true;
      flagInst.instanceMatrix.needsUpdate = true;
      if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
      poles.computeBoundingSphere();
      flagInst.computeBoundingSphere();
      worldGroup.add(poles, flagInst);
    }
  }

  // GPU-instanced Vida atmosférica según bioma (aves, pétalos sakura/otoño, polvo desértico, esporas, brasas, nieve)
  let ambientInst: THREE.InstancedMesh | null = null;
  const ambientSeeds: { x: number; y: number; z: number; rad: number; speed: number; phase: number; scale: number }[] = [];
  if (biome.ambientParticleMode !== 'none') {
    const mode = biome.ambientParticleMode;
    const count = mode === 'birds' ? 28 : mode === 'snow' || mode === 'petals' ? 140 : 90;
    const ambGeo =
      mode === 'birds'
        ? (() => {
            const g = new THREE.ConeGeometry(0.9, 1.9, 3);
            g.rotateX(Math.PI / 2);
            return g;
          })()
        : mode === 'petals'
          ? new THREE.PlaneGeometry(0.55, 0.36)
          : new THREE.OctahedronGeometry(mode === 'embers' ? 0.32 : 0.28, 0);
    const ambMat = new THREE.MeshBasicMaterial({
      color: biome.ambientParticleColor,
      transparent: mode !== 'birds',
      opacity: mode === 'dust' ? 0.42 : mode === 'spores' ? 0.72 : 0.85,
      side: mode === 'petals' ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: mode === 'birds',
    });
    ambientInst = new THREE.InstancedMesh(ambGeo, ambMat, count);
    ambientInst.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 110 + (i % 14) * 28;
      ambientSeeds.push({
        x: Math.cos(ang) * rad,
        y: mode === 'birds' ? 42 + (i % 7) * 8 : 2 + (i % 19) * 2.2,
        z: Math.sin(ang) * rad,
        rad,
        speed: 0.7 + (i % 6) * 0.24,
        phase: i * 1.13,
        scale: mode === 'birds' ? 0.85 + (i % 4) * 0.22 : 0.65 + (i % 4) * 0.28,
      });
    }
    worldGroup.add(ambientInst);
  }

  // Posicionar vehículos, banderas y público en t = 0
  updateWorld(0, 0, 0);

  // Torres de iluminación en circuitos nocturnos (incluyendo desiertos nocturnos)
  if (isNight) {
    const poleGeo = new THREE.CylinderGeometry(0.18, 0.25, 11, 6);
    poleGeo.translate(0, 5.5, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
    const lampGeo = new THREE.BoxGeometry(1.6, 0.45, 0.6);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: isDesert ? 0xfde68a : 0xbae6fd,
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
  }

  // Arbolado y elementos 3D exclusivos de cada bioma/skin
  const collectClearSpots = (maxCount: number, baseOffset = 13.5, stepSpread = 13.5) => {
    const out: { x: number; z: number; idx: number }[] = [];
    for (let i = 0; i < maxCount; i++) {
      const t = (i * 0.6180339) % 1;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const dist = trackHalfWidth + baseOffset + (i % 9) * stepSpread;
      const sign = i % 2 === 0 ? 1 : -1;
      const tx = p.x + right.x * sign * dist;
      const tz = p.z + right.z * sign * dist;
      if (
        minDistanceToTrack(tx, tz, denseSamples) >= trackHalfWidth + 10.5 &&
        minDistanceToTrack(tx, tz, pitSamples) >= 14.5 &&
        standAnchors.every((st) => (st.x - tx) ** 2 + (st.z - tz) ** 2 >= 15 * 15) &&
        placedHqCenters.every((hq) => (hq.x - tx) ** 2 + (hq.z - tz) ** 2 >= 16 * 16)
      ) {
        out.push({ x: tx, z: tz, idx: i });
      }
    }
    return out;
  };

  if (skin === 'tropical_beach') {
    const spots = collectClearSpots(165, 14, 12);
    const trunkGeo = mergeGeoParts([
      (() => { const g = new THREE.CylinderGeometry(0.18, 0.34, 2.8, 6); g.translate(0, 1.4, 0); return g; })(),
      (() => { const g = new THREE.CylinderGeometry(0.14, 0.2, 2.6, 6); g.rotateZ(0.18); g.translate(0.24, 3.9, 0); return g; })(),
    ]);
    const frondGeo = mergeGeoParts(
      Array.from({ length: 6 }, (_, f) => {
        const ang = (f / 6) * Math.PI * 2;
        const leaf = new THREE.ConeGeometry(0.55, 3.2, 4);
        leaf.rotateX(Math.PI * 0.42);
        leaf.rotateY(ang);
        leaf.translate(Math.sin(ang) * 1.4 + 0.45, 5.15, Math.cos(ang) * 1.4);
        return leaf;
      })
    );
    const tInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 }),
      spots.length
    );
    const cInst = new THREE.InstancedMesh(
      frondGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
      spots.length
    );
    cInst.castShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    spots.forEach((sp, i) => {
      dummy.position.set(sp.x, 0, sp.z);
      dummy.rotation.set(0, sp.idx * 1.2, 0);
      dummy.scale.setScalar(0.95 + (sp.idx % 5) * 0.1);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      cInst.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.32 + (sp.idx % 3) * 0.025, 0.65, 0.4 + (sp.idx % 3) * 0.04);
      cInst.setColorAt(i, col);
    });
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.computeBoundingSphere();
    cInst.computeBoundingSphere();
    worldGroup.add(tInst, cInst);
  } else if (skin === 'underwater_abyss') {
    const spots = collectClearSpots(155, 14, 13);
    const coralGeo = mergeGeoParts([
      (() => { const g = new THREE.CylinderGeometry(0.38, 0.68, 3.2, 6); g.translate(0, 1.6, 0); return g; })(),
      (() => { const g = new THREE.CylinderGeometry(0.24, 0.4, 2.4, 6); g.rotateZ(0.42); g.translate(-0.8, 2.8, 0.2); return g; })(),
      (() => { const g = new THREE.CylinderGeometry(0.22, 0.36, 2.6, 6); g.rotateZ(-0.38); g.translate(0.75, 2.9, -0.2); return g; })(),
    ]);
    const cInst = new THREE.InstancedMesh(
      coralGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x0f766e,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      }),
      spots.length
    );
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const coralPalette = [0xfb7185, 0x2dd4bf, 0x38bdf8, 0xc084fc, 0xfbbf24];
    spots.forEach((sp, i) => {
      dummy.position.set(sp.x, 0, sp.z);
      dummy.rotation.set(0, sp.idx * 0.9, 0);
      dummy.scale.setScalar(0.9 + (sp.idx % 5) * 0.28);
      dummy.updateMatrix();
      cInst.setMatrixAt(i, dummy.matrix);
      col.setHex(coralPalette[sp.idx % coralPalette.length]);
      cInst.setColorAt(i, col);
    });
    cInst.instanceMatrix.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    cInst.computeBoundingSphere();
    worldGroup.add(cInst);
  } else if (skin === 'lunar_base') {
    const spots = collectClearSpots(52, 22, 18);
    const domeGeo = mergeGeoParts([
      (() => { const base = new THREE.CylinderGeometry(4.4, 4.8, 1.1, 14); base.translate(0, 0.55, 0); return base; })(),
      (() => { const cap = new THREE.SphereGeometry(4.0, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5); cap.translate(0, 1.0, 0); return cap; })(),
      (() => { const ant = new THREE.CylinderGeometry(0.12, 0.16, 2.8, 6); ant.translate(2.6, 2.5, 0); return ant; })(),
    ]);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.45,
    });
    const dInst = new THREE.InstancedMesh(domeGeo, domeMat, spots.length);
    const dummy = new THREE.Object3D();
    spots.forEach((sp, i) => {
      dummy.position.set(sp.x, 0, sp.z);
      dummy.rotation.set(0, sp.idx * 0.8, 0);
      dummy.scale.setScalar(0.75 + (sp.idx % 4) * 0.18);
      dummy.updateMatrix();
      dInst.setMatrixAt(i, dummy.matrix);
    });
    dInst.instanceMatrix.needsUpdate = true;
    dInst.computeBoundingSphere();
    worldGroup.add(dInst);
  } else if (skin === 'volcanic_caldera') {
    const spots = collectClearSpots(110, 16, 15);
    const spireGeo = mergeGeoParts([
      (() => { const s1 = new THREE.ConeGeometry(2.2, 6.5, 5); s1.translate(0, 3.2, 0); return s1; })(),
      (() => { const s2 = new THREE.ConeGeometry(1.4, 4.4, 5); s2.rotateZ(0.28); s2.translate(1.4, 2.0, 0.6); return s2; })(),
    ]);
    const spireInst = new THREE.InstancedMesh(
      spireGeo,
      new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        emissive: 0x9a3412,
        emissiveIntensity: 0.4,
        roughness: 0.85,
      }),
      spots.length
    );
    const dummy = new THREE.Object3D();
    spots.forEach((sp, i) => {
      dummy.position.set(sp.x, -0.1, sp.z);
      dummy.rotation.set(0, sp.idx * 1.1, 0);
      dummy.scale.setScalar(0.9 + (sp.idx % 5) * 0.35);
      dummy.updateMatrix();
      spireInst.setMatrixAt(i, dummy.matrix);
    });
    spireInst.instanceMatrix.needsUpdate = true;
    spireInst.computeBoundingSphere();
    worldGroup.add(spireInst);
  } else if (skin === 'orbital_station') {
    const spots = collectClearSpots(56, 20, 16);
    const arrayGeo = mergeGeoParts([
      (() => { const mast = new THREE.BoxGeometry(0.8, 5.5, 0.8); mast.translate(0, 2.75, 0); return mast; })(),
      (() => { const wing = new THREE.BoxGeometry(10.5, 0.25, 3.4); wing.rotateX(0.32); wing.translate(0, 5.2, 0); return wing; })(),
    ]);
    const arrayInst = new THREE.InstancedMesh(
      arrayGeo,
      new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.72,
      }),
      spots.length
    );
    const dummy = new THREE.Object3D();
    spots.forEach((sp, i) => {
      dummy.position.set(sp.x, 0, sp.z);
      dummy.rotation.set(0, (sp.idx % 4) * (Math.PI / 2), 0);
      dummy.scale.setScalar(0.85 + (sp.idx % 3) * 0.22);
      dummy.updateMatrix();
      arrayInst.setMatrixAt(i, dummy.matrix);
    });
    arrayInst.instanceMatrix.needsUpdate = true;
    arrayInst.computeBoundingSphere();
    worldGroup.add(arrayInst);
  } else if (!isDesert && skin !== 'galactic') {
    const barkTex = createBarkTexture(maxAniso);
    const foliageTex = createFoliageTexture(maxAniso);
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: foliageTex,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
    });

    // Arquetipo A: Árbol frondoso con tronco ramificado + 5 lóbulos orgánicos de copa
    const broadTrunkGeo = mergeGeoParts([
      (() => {
        const g = new THREE.CylinderGeometry(0.18, 0.42, 2.8, 7);
        g.translate(0, 1.4, 0);
        return g;
      })(),
      (() => {
        const b1 = new THREE.CylinderGeometry(0.08, 0.16, 1.8, 5);
        b1.rotateZ(0.48);
        b1.translate(-0.42, 2.85, 0.12);
        return b1;
      })(),
      (() => {
        const b2 = new THREE.CylinderGeometry(0.08, 0.15, 1.7, 5);
        b2.rotateZ(-0.45);
        b2.rotateX(0.32);
        b2.translate(0.38, 2.8, 0.25);
        return b2;
      })(),
      (() => {
        const b3 = new THREE.CylinderGeometry(0.07, 0.14, 1.65, 5);
        b3.rotateX(-0.48);
        b3.translate(0.05, 2.9, -0.35);
        return b3;
      })(),
    ]);

    const broadCrownGeo = mergeGeoParts([
      (() => {
        const c = new THREE.IcosahedronGeometry(1.75, 1);
        c.scale(1.12, 0.86, 1.05);
        c.translate(0, 4.65, 0);
        return c;
      })(),
      (() => {
        const c = new THREE.IcosahedronGeometry(1.25, 1);
        c.scale(1.08, 0.82, 1.0);
        c.translate(-1.05, 4.05, 0.55);
        return c;
      })(),
      (() => {
        const c = new THREE.IcosahedronGeometry(1.22, 1);
        c.scale(1.05, 0.85, 1.08);
        c.translate(1.05, 4.15, -0.45);
        return c;
      })(),
      (() => {
        const c = new THREE.IcosahedronGeometry(1.12, 1);
        c.translate(0.35, 3.95, 1.02);
        return c;
      })(),
      (() => {
        const c = new THREE.IcosahedronGeometry(1.08, 1);
        c.translate(-0.4, 5.45, -0.45);
        return c;
      })(),
    ]);

    // Arquetipo B: Pino / Ciprés alpino en 4 niveles escalonados
    const pineTrunkGeo = mergeGeoParts([
      (() => {
        const g = new THREE.CylinderGeometry(0.11, 0.34, 4.4, 7);
        g.translate(0, 2.2, 0);
        return g;
      })(),
      (() => {
        const flare = new THREE.ConeGeometry(0.54, 1.1, 7);
        flare.translate(0, 0.52, 0);
        return flare;
      })(),
    ]);

    const pineCrownGeo = mergeGeoParts([
      (() => {
        const t1 = new THREE.ConeGeometry(2.1, 2.6, 8);
        t1.translate(0, 3.3, 0);
        return t1;
      })(),
      (() => {
        const t2 = new THREE.ConeGeometry(1.72, 2.5, 8);
        t2.rotateY(0.35);
        t2.translate(0, 4.65, 0);
        return t2;
      })(),
      (() => {
        const t3 = new THREE.ConeGeometry(1.3, 2.3, 8);
        t3.rotateY(0.72);
        t3.translate(0, 5.95, 0);
        return t3;
      })(),
      (() => {
        const t4 = new THREE.ConeGeometry(0.84, 2.0, 7);
        t4.translate(0, 7.15, 0);
        return t4;
      })(),
    ]);

    const preferConifer =
      biome.foliageMode === 'conifer' ||
      skin === 'arctic_glacier' ||
      CONIFER_BIOME_IDS.has(circuit.id);
    const broadSpots: { x: number; z: number; scale: number; yaw: number; hue: number; sat: number; lum: number }[] = [];
    const pineSpots: { x: number; z: number; scale: number; yaw: number; hue: number; sat: number; lum: number }[] = [];

    collectClearSpots(Math.round(340 * sceneryDensity), 13.5, 13.0).forEach((sp) => {
      const i = sp.idx;
      const isPine =
        biome.foliageMode === 'cypress'
          ? true
          : biome.foliageMode === 'sakura' || skin === 'sakura_spring'
            ? false
            : biome.foliageMode === 'broadleaf'
              ? false
              : skin === 'arctic_glacier'
                ? true
                : preferConifer
                  ? i % 4 !== 0
                  : i % 3 === 0;
      const isSakura =
        biome.foliageMode === 'sakura' ||
        skin === 'sakura_spring' ||
        (circuit.id === 'japon' && !isPine && i % 4 === 0);
      let hue = isSakura
        ? 0.92 + (i % 3) * 0.015
        : isPine
          ? biome.foliageHueBase + (i % 4) * 0.014
          : biome.foliageHueBase + (i % 5) * 0.022;
      let sat = isSakura ? 0.68 : biome.foliageSat + (i % 3) * 0.05;
      let lum = isNight ? 0.22 + (i % 3) * 0.04 : isSakura ? 0.75 : biome.foliageLum + (i % 4) * 0.04;

      if (biome.foliageMode === 'autumn' || skin === 'autumn_redwood') {
        hue = i % 3 === 0 ? 0.03 : i % 3 === 1 ? 0.08 : 0.12;
        sat = 0.76;
        lum = 0.44 + (i % 3) * 0.05;
      } else if (skin === 'arctic_glacier') {
        hue = 0.55;
        sat = 0.35;
        lum = 0.76 + (i % 3) * 0.05;
      }

      const spot = {
        x: sp.x,
        z: sp.z,
        scale:
          biome.foliageMode === 'cypress'
            ? 0.95 + (i % 5) * 0.12
            : 0.88 + (i % 6) * 0.09,
        yaw: i * 1.13,
        hue,
        sat,
        lum,
      };
      if (isPine) pineSpots.push(spot);
      else broadSpots.push(spot);
    });

    const spawnTreeBatch = (
      trunkGeo: THREE.BufferGeometry,
      crownGeo: THREE.BufferGeometry,
      spots: typeof broadSpots,
      scaleX = 1
    ) => {
      if (spots.length === 0) return;
      const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, spots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, canopyMat, spots.length);
      crowns.castShadow = true;
      crowns.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      spots.forEach((tr, idx) => {
        dummy.position.set(tr.x, 0, tr.z);
        dummy.rotation.set(0, tr.yaw, 0);
        dummy.scale.set(tr.scale * scaleX, tr.scale, tr.scale * scaleX);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);
        crowns.setMatrixAt(idx, dummy.matrix);

        color.setHSL(tr.hue, tr.sat, tr.lum);
        crowns.setColorAt(idx, color);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      worldGroup.add(trunks, crowns);
    };

    if (biome.foliageMode !== 'none') {
      spawnTreeBatch(broadTrunkGeo, broadCrownGeo, broadSpots, 1);
      spawnTreeBatch(
        pineTrunkGeo,
        pineCrownGeo,
        pineSpots,
        biome.foliageMode === 'cypress' ? 0.56 : 1
      );
    }

    // GPU-instanced Arbustos / matorrales bajos y rocas para mayor densidad en los bordes
    const bushSpots = collectClearSpots(Math.round(190 * sceneryDensity), 9.5, 11.5);
    if (bushSpots.length > 0 && biome.foliageMode !== 'none') {
      const bushGeo = new THREE.IcosahedronGeometry(1.15, 1);
      bushGeo.scale(1.25, 0.72, 1.15);
      bushGeo.translate(0, 0.45, 0);
      const bushMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.02,
      });
      const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
      bushInst.receiveShadow = true;
      const bDummy = new THREE.Object3D();
      const bCol = new THREE.Color();
      bushSpots.forEach((sp, i) => {
        bDummy.position.set(sp.x, 0, sp.z);
        bDummy.rotation.set(0, sp.idx * 1.7, 0);
        bDummy.scale.setScalar(0.55 + (sp.idx % 5) * 0.16);
        bDummy.updateMatrix();
        bushInst.setMatrixAt(i, bDummy.matrix);
        const hue = biome.foliageMode === 'autumn' ? 0.08 + (i % 3) * 0.02 : biome.foliageHueBase;
        bCol.setHSL(hue, biome.foliageSat * 0.85, biome.isNight ? 0.16 : biome.foliageLum * 0.92);
        bushInst.setColorAt(i, bCol);
      });
      bushInst.instanceMatrix.needsUpdate = true;
      if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
      bushInst.computeBoundingSphere();
      worldGroup.add(bushInst);
    }

    // Icebergs cristalinos extra en Ártico Polar
    if (skin === 'arctic_glacier') {
      const iceSpots = collectClearSpots(42, 34, 24);
      const iceGeo = mergeGeoParts([
        (() => { const a = new THREE.ConeGeometry(4.2, 11.5, 5); a.translate(0, 5.5, 0); return a; })(),
        (() => { const b = new THREE.ConeGeometry(3.0, 8.2, 5); b.rotateZ(0.22); b.translate(2.4, 3.8, 1.2); return b; })(),
      ]);
      const iceInst = new THREE.InstancedMesh(
        iceGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0xbae6fd,
          emissive: 0x0284c7,
          emissiveIntensity: 0.25,
          roughness: 0.18,
          metalness: 0.1,
          clearcoat: 0.9,
        }),
        iceSpots.length
      );
      const dummy = new THREE.Object3D();
      iceSpots.forEach((sp, i) => {
        dummy.position.set(sp.x, -0.2, sp.z);
        dummy.rotation.set(0, sp.idx * 0.7, 0);
        dummy.scale.setScalar(0.85 + (sp.idx % 4) * 0.32);
        dummy.updateMatrix();
        iceInst.setMatrixAt(i, dummy.matrix);
      });
      iceInst.instanceMatrix.needsUpdate = true;
      iceInst.computeBoundingSphere();
      worldGroup.add(iceInst);
    }
  }

  // GPU-instanced Rocas y cordillera lejana esculpida según bioma (diferencia visual fuerte entre Alpes, Cañón Rojo, Desierto, Bosques...)
  {
    const peakCount = 34;
    const peakGeo =
      biome.id === 'red_canyon'
        ? new THREE.CylinderGeometry(28, 48, 44, 7)
        : new THREE.ConeGeometry(54, 78, 7);
    peakGeo.translate(0, biome.id === 'red_canyon' ? 20 : 34, 0);
    const peakMat = new THREE.MeshStandardMaterial({
      color: biome.mountainColor,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const peakInst = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    const pDummy = new THREE.Object3D();
    const pCol = new THREE.Color();
    const capSpots: { x: number; z: number; sx: number; sy: number; yaw: number }[] = [];
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + (i % 3) * 0.07;
      const dist = 560 + (i % 4) * 95;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const sx = 1.0 + (i % 4) * 0.36;
      const sy = biome.mountainHeightScale * (0.72 + (i % 5) * 0.24);
      const yaw = i * 1.1;
      pDummy.position.set(px, -4, pz);
      pDummy.rotation.set(0, yaw, 0);
      pDummy.scale.set(sx, sy, sx * 0.85);
      pDummy.updateMatrix();
      peakInst.setMatrixAt(i, pDummy.matrix);
      pCol.setHex(biome.mountainColor).offsetHSL(0, (i % 3 - 1) * 0.03, (i % 3 - 1) * 0.04);
      peakInst.setColorAt(i, pCol);
      if (biome.mountainCapColor && biome.id !== 'red_canyon') {
        capSpots.push({ x: px, z: pz, sx, sy, yaw });
      }
    }
    peakInst.instanceMatrix.needsUpdate = true;
    if (peakInst.instanceColor) peakInst.instanceColor.needsUpdate = true;
    peakInst.computeBoundingSphere();
    worldGroup.add(peakInst);

    if (capSpots.length > 0 && biome.mountainCapColor) {
      const capGeo = new THREE.ConeGeometry(23, 30, 7);
      capGeo.translate(0, 58, 0);
      const capMat = new THREE.MeshStandardMaterial({
        color: biome.mountainCapColor,
        roughness: 0.72,
        flatShading: true,
      });
      const capInst = new THREE.InstancedMesh(capGeo, capMat, capSpots.length);
      capSpots.forEach((cs, idx) => {
        pDummy.position.set(cs.x, -4, cs.z);
        pDummy.rotation.set(0, cs.yaw, 0);
        pDummy.scale.set(cs.sx, cs.sy, cs.sx * 0.85);
        pDummy.updateMatrix();
        capInst.setMatrixAt(idx, pDummy.matrix);
      });
      capInst.instanceMatrix.needsUpdate = true;
      capInst.computeBoundingSphere();
      worldGroup.add(capInst);
    }

    // Cactus GPU-instanced exclusivos en desiertos y cañones
    if (biome.foliageMode === 'cactus') {
      const cSpots = collectClearSpots(110, 12.5, 14.5);
      if (cSpots.length > 0) {
        const cactusGeo = mergeGeoParts([
          (() => { const s = new THREE.CylinderGeometry(0.28, 0.34, 3.6, 6); s.translate(0, 1.8, 0); return s; })(),
          (() => { const a = new THREE.CylinderGeometry(0.18, 0.22, 1.35, 6); a.rotateZ(Math.PI * 0.42); a.translate(0.58, 2.2, 0); return a; })(),
          (() => { const b = new THREE.CylinderGeometry(0.18, 0.2, 1.2, 6); b.translate(1.05, 2.75, 0); return b; })(),
          (() => { const c = new THREE.CylinderGeometry(0.16, 0.2, 1.15, 6); c.rotateZ(-Math.PI * 0.42); c.translate(-0.5, 1.85, 0); return c; })(),
        ]);
        const cMat = new THREE.MeshStandardMaterial({ color: 0x3f6b36, roughness: 0.9 });
        const cInst = new THREE.InstancedMesh(cactusGeo, cMat, cSpots.length);
        cInst.castShadow = true;
        cSpots.forEach((sp, i) => {
          pDummy.position.set(sp.x, 0, sp.z);
          pDummy.rotation.set(0, sp.idx * 1.4, 0);
          pDummy.scale.setScalar(0.85 + (sp.idx % 5) * 0.2);
          pDummy.updateMatrix();
          cInst.setMatrixAt(i, pDummy.matrix);
        });
        cInst.instanceMatrix.needsUpdate = true;
        cInst.computeBoundingSphere();
        worldGroup.add(cInst);
      }
    }

    // Rocas y cantos rodados GPU-instanced cerca de escapatorias en todos los biomas
    const rockSpots = collectClearSpots(Math.round(110 * sceneryDensity), 10.5, 16);
    if (rockSpots.length > 0 && skin !== 'orbital_station') {
      const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
      rockGeo.scale(1.3, 0.65, 1.0);
      rockGeo.translate(0, 0.35, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: biome.mountainColor,
        roughness: 0.95,
        metalness: 0.05,
        flatShading: true,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      rockSpots.forEach((sp, i) => {
        pDummy.position.set(sp.x, 0, sp.z);
        pDummy.rotation.set((sp.idx % 3) * 0.14, sp.idx * 1.3, 0);
        pDummy.scale.setScalar(0.55 + (sp.idx % 5) * 0.28);
        pDummy.updateMatrix();
        rockInst.setMatrixAt(i, pDummy.matrix);
        pCol.setHex(biome.mountainColor).offsetHSL(0, 0, ((i % 4) - 1.5) * 0.045);
        rockInst.setColorAt(i, pCol);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      worldGroup.add(rockInst);
    }
  }

  return {
    worldGroup,
    curve,
    pitCurve,
    pitAwaySign,
    pitLaneSpec,
    isNight,
    isDesert,
    skyColor,
    biome,
    startPoint,
    startTangent,
    startT: bestT,
    pitSide,
    trackHalfWidth,
    updateWorld,
  };
}
