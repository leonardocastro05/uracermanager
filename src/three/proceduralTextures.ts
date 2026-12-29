import * as THREE from 'three';
import { TrackSkinId } from '../types';
import { TrackBiomeProfile } from './trackBiomes';

// Seeded deterministic PRNG & 2D fBM value noise for crisp procedural PBR textures
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileNoise2(x: number, y: number, period: number, seed: number): number {
  const fx = ((x % period) + period) % period;
  const fy = ((y % period) + period) % period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let value = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    value += tileNoise2(u * p, v * p, p, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return value / norm;
}

function parseHexRGB(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function lerpRGB(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function buildNormalCanvasFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[yp * size + x];
      const hU = height[ym * size + x];
      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * size + x) * 4;
      d[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function makeCanvasTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
  shared = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  if (shared) tex.userData.shared = true;
  return tex;
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

/**
 * Generates paired procedural PBR maps (albedo, normal, roughness, AO) for racing asphalt.
 * Uses arc-length UVs (V=1 per ~16m tile) so long & short tracks stay razor-sharp.
 */
export function createAsphaltPBRSet(
  biome: TrackBiomeProfile,
  skin: TrackSkinId,
  maxAniso: number,
  textureSize: 256 | 512 = 256,
  enhancedDetail = false
): PBRTextureSet {
  const size = textureSize;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const baseRGB = parseHexRGB(biome.asphaltBase);
  const isSciFi = skin === 'galactic' || skin === 'orbital_station' || skin === 'neon_cyber';
  const isWetLook = skin === 'arctic_glacier' || skin === 'underwater_abyss';

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Multi-scale procedural mineral noise + longitudinal rubber streak
      const macro = tileFbm(u, v, 6, 3, 17);
      const streak = tileFbm(u * 1.5, v * 0.4, 8, 2, 53);
      const micro = hash2(x, y, 101);
      const fine = hash2(Math.floor(x / 2), Math.floor(y / 2), 211);

      // Dual racing-line rubber groove (subtle dark polished strips inside left/right lane)
      const laneDist = Math.min(Math.abs(u - 0.36), Math.abs(u - 0.64));
      const rubberGroove = Math.exp(-laneDist * laneDist * 52) * (0.65 + streak * 0.35);

      // Center crown wear & shoulder darkening for natural Ambient Occlusion
      const edgeDist = Math.min(u, 1 - u);
      const shoulderAO = Math.min(1, 0.72 + edgeDist * 2.2);
      const microCreviceAO = 0.86 + micro * 0.14;
      const aoVal = shoulderAO * microCreviceAO * (1 - rubberGroove * 0.12);

      // Heightfield drives the normal map (tactile aggregate stones, smoother inside grooves)
      const h = (micro * 0.48 + fine * 0.32 + macro * 0.2) * (1 - rubberGroove * 0.42);
      height[y * size + x] = h;

      // Albedo with mineral speckles, subtle warm/cool macro patches & rubber groove
      const shade = 0.84 + macro * 0.22 + (micro - 0.5) * 0.28 + (fine - 0.5) * 0.14;
      let r = baseRGB[0] * shade * (1 - rubberGroove * 0.28);
      let g = baseRGB[1] * shade * (1 - rubberGroove * 0.28);
      let b = baseRGB[2] * shade * (1 - rubberGroove * 0.25);

      // Subtle mineral/theme flecks
      if (skin === 'galactic' && micro > 0.96) {
        r = 165;
        g = 132;
        b = 252;
      } else if (skin === 'volcanic_caldera' && micro > 0.97) {
        r = 249;
        g = 115;
        b = 22;
      } else if (biome.isDesert && micro > 0.92) {
        r += 24;
        g += 18;
        b += 6;
      } else if (skin === 'arctic_glacier' && micro > 0.93) {
        r += 30;
        g += 40;
        b += 48;
      }

      // Extra marbling & faint skid-wear lines in high-detail procedural mode (512px)
      if (enhancedDetail) {
        const marble = tileFbm(u * 2.2, v * 0.85, 10, 2, 317);
        const microLift = (marble - 0.5) * 0.08;
        r *= 1 + microLift;
        g *= 1 + microLift;
        b *= 1 + microLift;
      }

      // Roughness: aggregate shoulders stay matte (0.86-0.96), rubbered groove gets sleeker (0.56-0.68)
      const baseRough = isSciFi ? 0.56 : isWetLook ? 0.44 : enhancedDetail ? 0.82 : 0.86;
      const roughVal = THREE.MathUtils.clamp(
        baseRough + (macro - 0.5) * 0.14 + (micro - 0.5) * 0.1 - rubberGroove * (enhancedDetail ? 0.3 : 0.24),
        0.25,
        0.98
      );

      const idx = (y * size + x) * 4;
      colImg.data[idx] = clampByte(r);
      colImg.data[idx + 1] = clampByte(g);
      colImg.data[idx + 2] = clampByte(b);
      colImg.data[idx + 3] = 255;

      const rb = clampByte(roughVal * 255);
      roughImg.data[idx] = rb;
      roughImg.data[idx + 1] = rb;
      roughImg.data[idx + 2] = rb;
      roughImg.data[idx + 3] = 255;

      const ab = clampByte(aoVal * 255);
      aoImg.data[idx] = ab;
      aoImg.data[idx + 1] = ab;
      aoImg.data[idx + 2] = ab;
      aoImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  // Crisp track edge painted lines + subtle dashed centerline seam for speed sensation
  const lineScale = size / 256;
  colCtx.strokeStyle = biome.asphaltEdge;
  colCtx.lineWidth = 5 * lineScale;
  colCtx.beginPath();
  colCtx.moveTo(8 * lineScale, 0);
  colCtx.lineTo(8 * lineScale, size);
  colCtx.moveTo(size - 8 * lineScale, 0);
  colCtx.lineTo(size - 8 * lineScale, size);
  colCtx.stroke();

  if (isSciFi) {
    colCtx.strokeStyle = biome.asphaltEdge;
    colCtx.globalAlpha = 0.25;
    colCtx.lineWidth = 2;
    colCtx.setLineDash([18, 22]);
    colCtx.beginPath();
    colCtx.moveTo(size / 2, 0);
    colCtx.lineTo(size / 2, size);
    colCtx.stroke();
    colCtx.setLineDash([]);
    colCtx.globalAlpha = 1;
  }

  const normCanvas = buildNormalCanvasFromHeight(
    height,
    size,
    isSciFi ? 1.8 : enhancedDetail ? 3.4 : 2.8
  );

  return {
    map: makeCanvasTex(colCanvas, true, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    normalMap: makeCanvasTex(normCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    roughnessMap: makeCanvasTex(roughCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    aoMap: makeCanvasTex(aoCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
  };
}

/**
 * Paired PBR maps for 3D ribbed racing kerbs (with painted wear, tyre scuffing, and groove AO).
 */
export function createKerbPBRSet(biome: TrackBiomeProfile, maxAniso: number): PBRTextureSet {
  const size = 128;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const cA = parseHexRGB(biome.kerbA);
  const cB = parseHexRGB(biome.kerbB);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const isBandA = Math.floor(v * 2) % 2 === 0;
    const rib = Math.sin(v * Math.PI * 16) * 0.5 + 0.5;
    const seamDist = Math.min(v % 0.5, 0.5 - (v % 0.5));
    const seamAO = Math.min(1, 0.72 + seamDist * 14);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const noise = tileFbm(u, v, 8, 2, 77);
      const scuff = Math.max(0, tileFbm(u * 2, v * 3, 6, 2, 139) - 0.58) * (1 - Math.abs(u - 0.5) * 1.4);
      const edgeAO = Math.min(1, 0.68 + Math.min(u, 1 - u) * 3.2);
      const base = isBandA ? cA : cB;
      const shade = 0.88 + noise * 0.16 - scuff * 0.48;
      const h = rib * 0.65 + noise * 0.35;
      height[y * size + x] = h;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = clampByte(base[0] * shade);
      colImg.data[idx + 1] = clampByte(base[1] * shade);
      colImg.data[idx + 2] = clampByte(base[2] * shade);
      colImg.data[idx + 3] = 255;

      const rb = clampByte(THREE.MathUtils.clamp(0.58 + noise * 0.22 + scuff * 0.25, 0.32, 0.95) * 255);
      roughImg.data[idx] = rb;
      roughImg.data[idx + 1] = rb;
      roughImg.data[idx + 2] = rb;
      roughImg.data[idx + 3] = 255;

      const ab = clampByte(THREE.MathUtils.clamp(seamAO * edgeAO * (0.86 + rib * 0.14), 0.35, 1.0) * 255);
      aoImg.data[idx] = ab;
      aoImg.data[idx + 1] = ab;
      aoImg.data[idx + 2] = ab;
      aoImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const normCanvas = buildNormalCanvasFromHeight(height, size, 3.6);

  return {
    map: makeCanvasTex(colCanvas, true, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    normalMap: makeCanvasTex(normCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    roughnessMap: makeCanvasTex(roughCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
    aoMap: makeCanvasTex(aoCanvas, false, maxAniso, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping),
  };
}

/**
 * Biome-specific procedural terrain PBR maps with wind-rippled desert dunes, volcanic cracks,
 * alpine grass tufts, urban concrete tiles, arctic ice sheen, or underwater caustics.
 */
export function createTerrainPBRSet(
  biome: TrackBiomeProfile,
  skin: TrackSkinId,
  maxAniso: number
): PBRTextureSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const cBase = parseHexRGB(biome.terrainBase);
  const cAcc = parseHexRGB(biome.terrainAccent);
  const cDark = parseHexRGB(biome.terrainDark);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fbmLarge = tileFbm(u, v, 5, 4, 41);
      const fbmDetail = tileFbm(u, v, 16, 3, 193);
      const grit = hash2(x, y, 313);

      let rgb: [number, number, number];
      let h = fbmLarge * 0.6 + fbmDetail * 0.3 + grit * 0.1;
      let rough = biome.terrainRoughness;
      let ao = 0.78 + fbmLarge * 0.22;

      if (biome.isDesert && skin !== 'volcanic_caldera') {
        // Wind-sculpted sand ripples
        const ripple = Math.sin((v * 14 + fbmLarge * 2.1) * Math.PI * 2) * 0.5 + 0.5;
        rgb = lerpRGB(cDark, lerpRGB(cBase, cAcc, fbmLarge), ripple * 0.6 + fbmDetail * 0.4);
        h = ripple * 0.68 + fbmDetail * 0.22 + grit * 0.1;
        ao = 0.74 + ripple * 0.26;
        rough = 0.9 + (1 - ripple) * 0.08;
      } else if (skin === 'neon_cyber' || skin === 'orbital_station') {
        const gx = Math.min((u * 8) % 1, 1 - ((u * 8) % 1));
        const gy = Math.min((v * 8) % 1, 1 - ((v * 8) % 1));
        const gridLine = gx < 0.025 || gy < 0.025 ? 1 : 0;
        rgb = lerpRGB(cDark, cBase, fbmDetail);
        if (gridLine > 0) {
          rgb = skin === 'neon_cyber' ? [0, 210, 235] : [99, 130, 220];
          rough = 0.3;
        }
        h = gridLine ? 0.18 : 0.55 + fbmDetail * 0.2;
        ao = gridLine ? 0.62 : 0.9 + fbmLarge * 0.1;
      } else if (skin === 'volcanic_caldera') {
        const crack = Math.abs(tileFbm(u, v, 8, 3, 277) - 0.5);
        const magma = crack < 0.025 ? 1 - crack / 0.025 : 0;
        rgb = lerpRGB(cDark, cBase, fbmDetail);
        if (magma > 0) {
          rgb = lerpRGB(rgb, [255, 118, 28], magma * 0.92);
          rough = 0.28;
        }
        h = magma > 0 ? 0.1 : 0.5 + fbmDetail * 0.45 + grit * 0.05;
        ao = magma > 0 ? 1.0 : 0.66 + fbmLarge * 0.34;
      } else if (biome.isUrban) {
        // City concrete blocks + subtle asphalt expansion seams
        const tx = Math.min((u * 6) % 1, 1 - ((u * 6) % 1));
        const ty = Math.min((v * 6) % 1, 1 - ((v * 6) % 1));
        const seam = tx < 0.02 || ty < 0.02 ? 1 : 0;
        rgb = lerpRGB(cDark, lerpRGB(cBase, cAcc, fbmLarge), fbmDetail * 0.7 + grit * 0.3);
        if (seam > 0) rgb = lerpRGB(rgb, [10, 12, 18], 0.45);
        h = seam ? 0.25 : 0.6 + fbmDetail * 0.18 + grit * 0.1;
        ao = seam ? 0.58 : 0.85 + fbmLarge * 0.15;
        rough = THREE.MathUtils.clamp(biome.terrainRoughness + (fbmDetail - 0.5) * 0.2, 0.5, 0.96);
      } else {
        // Organic grassland / forest floor / snowdrifts
        rgb = lerpRGB(cDark, cBase, THREE.MathUtils.clamp(fbmLarge * 1.15, 0, 1));
        rgb = lerpRGB(rgb, cAcc, THREE.MathUtils.clamp((fbmDetail - 0.35) * 1.3, 0, 1));
        const speck = (grit - 0.5) * 18;
        rgb = [rgb[0] + speck, rgb[1] + speck, rgb[2] + speck * 0.7];
        ao = 0.72 + fbmLarge * 0.22 + fbmDetail * 0.06;
        rough = THREE.MathUtils.clamp(biome.terrainRoughness + (fbmDetail - 0.5) * 0.18, 0.32, 0.98);
      }

      height[y * size + x] = h;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = clampByte(rgb[0]);
      colImg.data[idx + 1] = clampByte(rgb[1]);
      colImg.data[idx + 2] = clampByte(rgb[2]);
      colImg.data[idx + 3] = 255;

      const rb = clampByte(rough * 255);
      roughImg.data[idx] = rb;
      roughImg.data[idx + 1] = rb;
      roughImg.data[idx + 2] = rb;
      roughImg.data[idx + 3] = 255;

      const ab = clampByte(THREE.MathUtils.clamp(ao, 0.4, 1.0) * 255);
      aoImg.data[idx] = ab;
      aoImg.data[idx + 1] = ab;
      aoImg.data[idx + 2] = ab;
      aoImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const normCanvas = buildNormalCanvasFromHeight(height, size, biome.isDesert ? 2.4 : 2.0);

  const map = makeCanvasTex(colCanvas, true, maxAniso);
  const normalMap = makeCanvasTex(normCanvas, false, maxAniso);
  const roughnessMap = makeCanvasTex(roughCanvas, false, maxAniso);
  const aoMap = makeCanvasTex(aoCanvas, false, maxAniso);
  const rep = skin === 'neon_cyber' || skin === 'orbital_station' ? 32 : 46;
  map.repeat.set(rep, rep);
  normalMap.repeat.set(rep, rep);
  roughnessMap.repeat.set(rep, rep);
  aoMap.repeat.set(rep, rep);

  return { map, normalMap, roughnessMap, aoMap };
}

// Shared cached metallic-flake clearcoat micro-detail maps for glossy PBR car paint
let cachedFlakeNormal: THREE.CanvasTexture | null = null;
let cachedFlakeRoughness: THREE.CanvasTexture | null = null;
let cachedContactAOTex: THREE.CanvasTexture | null = null;

export function getCarPaintFlakeMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (cachedFlakeNormal && cachedFlakeRoughness) {
    return { normalMap: cachedFlakeNormal, roughnessMap: cachedFlakeRoughness };
  }
  const size = 128;
  const h = new Float32Array(size * size);
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = hash2(x, y, 509);
      const wave = tileFbm(x / size, y / size, 12, 2, 733);
      h[y * size + x] = f * 0.65 + wave * 0.35;
      // Very subtle roughness shimmer so metallic paint catches sunlight crisply
      const rVal = clampByte((0.78 + f * 0.22) * 255);
      const idx = (y * size + x) * 4;
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  const normCanvas = buildNormalCanvasFromHeight(h, size, 0.38);

  cachedFlakeNormal = makeCanvasTex(normCanvas, false, 4, THREE.RepeatWrapping, THREE.RepeatWrapping, true);
  cachedFlakeNormal.repeat.set(6, 6);
  cachedFlakeRoughness = makeCanvasTex(roughCanvas, false, 4, THREE.RepeatWrapping, THREE.RepeatWrapping, true);
  cachedFlakeRoughness.repeat.set(6, 6);
  return { normalMap: cachedFlakeNormal, roughnessMap: cachedFlakeRoughness };
}

/**
 * Shared soft radial elliptical contact ambient-occlusion shadow texture placed under cars.
 */
export function getContactAOTexture(): THREE.CanvasTexture {
  if (cachedContactAOTex) return cachedContactAOTex;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(0.95, 1.85);
  const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.44)');
  grad.addColorStop(0.76, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  cachedContactAOTex = makeCanvasTex(
    canvas,
    true,
    1,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
    true
  );
  return cachedContactAOTex;
}

export function createCarContactAOShadow(width = 2.45, length = 5.45): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactAOTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.032, 0.05);
  mesh.renderOrder = 1;
  mesh.name = 'car_contact_ao';
  return mesh;
}
