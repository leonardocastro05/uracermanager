import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GradePreset, TrackBiomeProfile } from './trackBiomes';

export interface RaymarchedSkyHandle {
  mesh: THREE.Mesh;
  update: (params: {
    time: number;
    nightFactor: number;
    weather: 'soleado' | 'nublado' | 'lluvia';
    flashbackMode?: boolean;
    sunDir?: THREE.Vector3;
    cameraPos?: THREE.Vector3;
    cloudSteps?: 0 | 2 | 5;
  }) => void;
  dispose: () => void;
}

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uCloudColor;
uniform vec3 uCloudShadow;
uniform float uCloudCoverage;
uniform float uCloudDensity;
uniform float uNightFactor;
uniform float uStorm;
uniform float uStarIntensity;
uniform float uCloudSteps;

varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

float cloudShape(vec2 uv, float cov) {
  float n = fbm(uv);
  float detail = vnoise(uv * 3.1 + vec2(uTime * 0.025, -uTime * 0.015));
  float raw = mix(n, detail, 0.24);
  return smoothstep(1.0 - cov, 1.0 - cov + 0.36, raw);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;

  // Rayleigh-like atmospheric scattering gradient
  float hClamped = clamp(h, 0.0, 1.0);
  vec3 skyCol = mix(uHorizon, uMid, smoothstep(0.0, 0.28, hClamped));
  skyCol = mix(skyCol, uZenith, smoothstep(0.22, 0.85, hClamped));

  // Subtle horizon bounce below y = 0
  if (h < 0.0) {
    skyCol = mix(uHorizon * 0.72, uGround, smoothstep(0.0, -0.35, h));
  }

  // Sun / moon Mie aureole & crisp disk
  vec3 sunDir = normalize(uSunDir);
  float sunCos = max(dot(dir, sunDir), 0.0);
  float mieGlow = pow(sunCos, 7.0) * 0.28 * (1.0 - uStorm * 0.65);
  float mieTight = pow(sunCos, 64.0) * 0.45 * (1.0 - uStorm * 0.85);
  float disk = smoothstep(0.9984, 0.9994, sunCos) * (1.0 - uStorm * 0.9);
  skyCol += uSunColor * (mieGlow + mieTight + disk * 2.1);

  // Night stars (fade gently with clouds and dawn)
  if (uStarIntensity > 0.01 && h > 0.04) {
    vec2 sUv = dir.xz / (h + 0.22) * 145.0;
    vec2 cell = floor(sUv);
    vec2 local = fract(sUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.945) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 120.0);
      float sDist = length(local);
      float star = smoothstep(0.18, 0.0, sDist) * twinkle * uStarIntensity * smoothstep(0.04, 0.25, h) * (1.0 - uStorm * 0.8);
      skyCol += mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.92, 0.82), fract(rnd * 17.0)) * star * 1.15;
    }
  }

  // Raymarched volumetric clouds across virtual altitude slab (quality-scaled: 0 / 2 / 5 steps)
  if (h > 0.015 && uCloudCoverage > 0.01 && uCloudSteps > 0.5) {
    vec2 wind = vec2(uTime * (0.014 + uStorm * 0.022), uTime * 0.008);
    float accAlpha = 0.0;
    vec3 accLight = vec3(0.0);
    float stepFade = 1.0;

    for (int i = 0; i < 5; i++) {
      if (float(i) >= uCloudSteps) break;
      float fi = float(i);
      float slabY = 0.28 + fi * 0.068;
      float t = slabY / (h + 0.14);
      vec2 p = dir.xz * t * 1.55 + wind * (1.0 + fi * 0.18);
      float d = cloudShape(p, uCloudCoverage) * uCloudDensity * (1.0 - fi * 0.1);
      if (d > 0.005) {
        // One directional shadow sample toward sun for volumetric self-shadowing & silver lining
        vec2 pSun = p + sunDir.xz * 0.16;
        float occ = cloudShape(pSun, uCloudCoverage);
        float lightEnergy = clamp(1.0 - occ * 0.72, 0.22, 1.0);
        float silver = pow(sunCos, 6.0) * 0.55 * (1.0 - occ * 0.5) * (1.0 - uStorm * 0.6);
        vec3 litCol = mix(uCloudShadow, uCloudColor, lightEnergy) + uSunColor * silver * 0.55;
        // Soften into bottom layers
        litCol *= (0.78 + fi * 0.08);
        float layerA = d * 0.42 * stepFade;
        accLight += litCol * layerA;
        accAlpha += layerA;
        stepFade *= (1.0 - layerA);
        if (accAlpha > 0.96) break;
      }
    }

    float horizonFade = smoothstep(0.015, 0.19, h);
    float finalA = clamp(accAlpha, 0.0, 0.95) * horizonFade;
    vec3 finalCloud = accAlpha > 0.001 ? accLight / accAlpha : uCloudColor;
    // Slight storm darkening during overcast / rain
    finalCloud = mix(finalCloud, finalCloud * vec3(0.55, 0.6, 0.68), uStorm * 0.72);
    skyCol = mix(skyCol, finalCloud, finalA);
  }

  // Storm haze tint near horizon
  skyCol = mix(skyCol, skyCol * vec3(0.7, 0.75, 0.82), uStorm * 0.35);

  gl_FragColor = vec4(skyCol, 1.0);
}
`;

/**
 * Raymarched volumetric cloud sky dome driven by track biome, weather, and day/night cycle.
 */
export function createRaymarchedSkyDome(
  biome: TrackBiomeProfile,
  radius = 1600
): RaymarchedSkyHandle {
  const baseZenith = new THREE.Color(biome.skyZenith);
  const baseMid = new THREE.Color(biome.skyMid);
  const baseHorizon = new THREE.Color(biome.skyHorizon);
  const baseGround = new THREE.Color(biome.groundBounce);
  const baseSunCol = new THREE.Color(biome.sunColor);
  const baseCloudCol = new THREE.Color(biome.cloudColor);
  const baseCloudShad = new THREE.Color(biome.cloudShadowColor);

  const nightZenith = new THREE.Color(0x030612);
  const nightMid = new THREE.Color(0x091326);
  const nightHorizon = new THREE.Color(0x1b2238);
  const duskZenith = new THREE.Color(0x1e2548);
  const duskHorizon = new THREE.Color(0xd96b38);
  const flashbackZenith = new THREE.Color(0x4a2010);
  const flashbackHorizon = new THREE.Color(0xe68436);

  const curZenith = baseZenith.clone();
  const curMid = baseMid.clone();
  const curHorizon = baseHorizon.clone();
  const curSunCol = baseSunCol.clone();
  const curCloudCol = baseCloudCol.clone();
  const curCloudShad = baseCloudShad.clone();
  const sunDirVec = new THREE.Vector3(...biome.sunDir).normalize();

  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: curZenith },
    uMid: { value: curMid },
    uHorizon: { value: curHorizon },
    uGround: { value: baseGround.clone() },
    uSunDir: { value: sunDirVec },
    uSunColor: { value: curSunCol },
    uCloudColor: { value: curCloudCol },
    uCloudShadow: { value: curCloudShad },
    uCloudCoverage: { value: biome.cloudCoverageBase },
    uCloudDensity: { value: 0.9 },
    uNightFactor: { value: biome.isNight ? 1 : 0 },
    uStorm: { value: 0 },
    uStarIntensity: { value: biome.isNight ? 0.9 : 0 },
    uCloudSteps: { value: 5.0 },
  };

  const geo = new THREE.SphereGeometry(radius, 36, 20);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'raymarched_hdri_sky';

  const update: RaymarchedSkyHandle['update'] = ({
    time,
    nightFactor,
    weather,
    flashbackMode,
    sunDir,
    cameraPos,
    cloudSteps,
  }) => {
    uniforms.uTime.value = time;
    if (cloudSteps !== undefined) {
      uniforms.uCloudSteps.value = cloudSteps;
    }
    if (cameraPos) {
      mesh.position.copy(cameraPos);
    }
    if (sunDir) {
      sunDirVec.copy(sunDir).normalize();
    }

    const stormTarget = weather === 'lluvia' ? 0.9 : weather === 'nublado' ? 0.5 : 0.0;
    uniforms.uStorm.value = THREE.MathUtils.lerp(uniforms.uStorm.value, stormTarget, 0.04);

    const covTarget =
      biome.cloudCoverageBase <= 0.01
        ? 0.0
        : weather === 'lluvia'
          ? Math.max(0.78, biome.cloudCoverageBase + 0.35)
          : weather === 'nublado'
            ? Math.max(0.6, biome.cloudCoverageBase + 0.2)
            : biome.cloudCoverageBase;
    uniforms.uCloudCoverage.value = THREE.MathUtils.lerp(
      uniforms.uCloudCoverage.value,
      THREE.MathUtils.clamp(covTarget, 0, 0.92),
      0.04
    );

    const densTarget = weather === 'lluvia' ? 1.3 : weather === 'nublado' ? 1.1 : 0.92;
    uniforms.uCloudDensity.value = THREE.MathUtils.lerp(uniforms.uCloudDensity.value, densTarget, 0.04);

    if (flashbackMode) {
      curZenith.copy(flashbackZenith);
      curMid.copy(flashbackZenith).lerp(flashbackHorizon, 0.52);
      curHorizon.copy(flashbackHorizon);
      curSunCol.setHex(0xffc970);
      curCloudCol.setHex(0xffd7a0);
      curCloudShad.setHex(0x8c4220);
      uniforms.uStarIntensity.value = 0;
    } else if (biome.isNight) {
      curZenith.copy(baseZenith);
      curMid.copy(baseMid);
      curHorizon.copy(baseHorizon);
      curSunCol.copy(baseSunCol);
      curCloudCol.copy(baseCloudCol);
      curCloudShad.copy(baseCloudShad);
      uniforms.uStarIntensity.value = biome.id === 'skin_underwater' ? 0 : 0.95;
    } else {
      const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
      if (nf < 0.5) {
        const k = nf * 2;
        curZenith.copy(baseZenith).lerp(duskZenith, k);
        curMid.copy(baseMid).lerp(duskHorizon, k * 0.55);
        curHorizon.copy(baseHorizon).lerp(duskHorizon, k);
        curSunCol.copy(baseSunCol).lerp(new THREE.Color(0xff9650), k);
        curCloudCol.copy(baseCloudCol).lerp(new THREE.Color(0xffb88c), k);
        curCloudShad.copy(baseCloudShad).lerp(new THREE.Color(0x523447), k);
      } else {
        const k = (nf - 0.5) * 2;
        curZenith.copy(duskZenith).lerp(nightZenith, k);
        curMid.copy(duskHorizon).lerp(nightMid, Math.min(1, k * 1.15));
        curHorizon.copy(duskHorizon).lerp(nightHorizon, k);
        curSunCol.setHex(0xff9650).lerp(new THREE.Color(0x9ec5fe), k);
        curCloudCol.setHex(0xffb88c).lerp(new THREE.Color(0x3a4d70), k);
        curCloudShad.setHex(0x523447).lerp(new THREE.Color(0x0f172a), k);
      }
      uniforms.uStarIntensity.value = THREE.MathUtils.clamp((nf - 0.35) * 1.6, 0, 0.95);
    }

    // Overcast / rain desaturates sky slightly
    if (uniforms.uStorm.value > 0.02) {
      const overcast = new THREE.Color(biome.isNight ? 0x101829 : 0x5c6f82);
      const st = uniforms.uStorm.value * 0.55;
      curZenith.lerp(overcast, st);
      curMid.lerp(overcast, st * 0.85);
      curHorizon.lerp(overcast, st * 0.65);
    }

    uniforms.uNightFactor.value = biome.isNight ? 1.0 : nightFactor;
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Generates an HDR-intensity PMREM environment map directly from the track's biome sky,
 * horizon bounce, and bright sun/moon lobe so PBR clearcoat car paint reflects the real sky.
 */
export function generateBiomeHDRIEnv(
  renderer: THREE.WebGLRenderer,
  biome: TrackBiomeProfile,
  options: {
    flashbackMode?: boolean;
    weather?: 'soleado' | 'nublado' | 'lluvia';
    blur?: number;
    extraReflectionStrips?: boolean;
  } = {}
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const isRain = options.weather === 'lluvia';
  const zCol = options.flashbackMode ? 0x4a2010 : biome.skyZenith;
  const hCol = options.flashbackMode ? 0xe68436 : biome.skyHorizon;
  const gCol = options.flashbackMode ? 0x4d2814 : biome.groundBounce;

  const domeGeo = new THREE.SphereGeometry(20, 24, 14);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uZ: { value: new THREE.Color(zCol) },
      uH: { value: new THREE.Color(hCol) },
      uG: { value: new THREE.Color(gCol) },
      uSunDir: { value: new THREE.Vector3(...biome.sunDir).normalize() },
      uSunCol: { value: new THREE.Color(options.flashbackMode ? 0xffbb66 : biome.sunColor) },
      uSunBoost: { value: isRain ? 1.2 : biome.isNight ? 2.4 : 4.2 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZ;
      uniform vec3 uH;
      uniform vec3 uG;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform float uSunBoost;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = y >= 0.0
          ? mix(uH, uZ, smoothstep(0.0, 0.72, y))
          : mix(uH * 0.65, uG, smoothstep(0.0, -0.5, y));
        float sunAmt = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        // True HDR sun specular strip for ultra-glossy clearcoat car reflections
        col += uSunCol * (pow(sunAmt, 16.0) * 1.1 + pow(sunAmt, 180.0) * uSunBoost);
        // Soft opposite sky fill panel to accentuate chassis curvature
        float opp = max(dot(normalize(vDir), normalize(vec3(-uSunDir.x, 0.35, -uSunDir.z))), 0.0);
        col += uH * pow(opp, 6.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  // Overhead subtle studio reflection band on night circuits or upgraded glossy HDRI mode
  if (biome.isNight || options.extraReflectionStrips) {
    const stripGeo = new THREE.BoxGeometry(11, 0.35, 2.0);
    const stripColor = biome.isNight
      ? new THREE.Color(biome.rimColor).multiplyScalar(2.2)
      : new THREE.Color(biome.sunColor).multiplyScalar(1.85);
    const stripMat = new THREE.MeshBasicMaterial({ color: stripColor });
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      const ang = (i / 4) * Math.PI * 2 + (biome.isNight ? 0 : Math.PI * 0.25);
      strip.position.set(Math.cos(ang) * 9, biome.isNight ? 6.5 : 8.2, Math.sin(ang) * 9);
      strip.lookAt(0, 0, 0);
      envScene.add(strip);
    }
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromScene(envScene, options.blur ?? 0.025);

  domeGeo.dispose();
  domeMat.dispose();
  envScene.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m !== dome) {
      m.geometry?.dispose();
      (m.material as THREE.Material)?.dispose();
    }
  });
  pmrem.dispose();
  return target;
}

export interface VolumetricHeadlightRig {
  group: THREE.Group;
  setIntensity: (level: number) => void;
  attachSpotLight?: (enable: boolean) => void;
}

let sharedBeamGeo: THREE.BufferGeometry | null = null;
let sharedPoolGeo: THREE.BufferGeometry | null = null;

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
void main() {
  // vUv.y runs 0 (far end) -> 1 (headlight emitter)
  float axial = pow(clamp(vUv.y, 0.0, 1.0), 1.9);
  float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.35);
  float alpha = axial * edge * uIntensity * 0.42;
  if (alpha < 0.004) discard;
  vec3 col = mix(uColor * 0.72, uColor * 1.4, axial);
  gl_FragColor = vec4(col, alpha);
}
`;

const POOL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - vec2(0.5, 0.0)) * vec2(2.0, 1.0);
  float dist = length(p * vec2(1.0 + (1.0 - vUv.y) * 0.35, 1.0));
  float forward = smoothstep(0.0, 0.14, vUv.y) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4);
  float radial = smoothstep(0.82, 0.0, abs(p.x));
  float a = forward * radial * uIntensity * 0.38;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * 1.35, a);
}
`;

/**
 * Twin additive volumetric headlight beams + soft projected ground pool that attach directly
 * to each car's container (+Z forward), automatically turning and following the vehicle direction.
 */
export function createVolumetricHeadlightRig(
  colorHex = 0xfff3cf,
  beamLength = 14.5
): VolumetricHeadlightRig {
  if (!sharedBeamGeo) {
    // Tapered open cone pointing forward (+Z), emitter at z = 0
    const g = new THREE.CylinderGeometry(0.14, 1.75, 1.0, 14, 1, true);
    g.rotateX(-Math.PI / 2); // narrow end (+Y) -> +Z; flip so narrow end at z = 0
    g.rotateX(Math.PI);
    g.translate(0, 0, 0.5);
    sharedBeamGeo = g;
  }
  if (!sharedPoolGeo) {
    const p = new THREE.PlaneGeometry(5.6, 1.0);
    p.rotateX(-Math.PI / 2);
    p.translate(0, 0, 0.5);
    sharedPoolGeo = p;
  }

  const group = new THREE.Group();
  group.name = 'volumetric_headlights';
  group.visible = false;

  const color = new THREE.Color(colorHex);
  const beamMat = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: {
      uColor: { value: color },
      uIntensity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const poolMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: POOL_FRAG,
    uniforms: {
      uColor: { value: color },
      uIntensity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  [-0.58, 0.58].forEach((xOff) => {
    const beam = new THREE.Mesh(sharedBeamGeo!, beamMat);
    beam.position.set(xOff, 0.54, 2.15);
    beam.scale.set(1.0, 0.62, beamLength);
    beam.rotation.x = 0.045;
    beam.rotation.y = xOff > 0 ? 0.04 : -0.04;
    beam.renderOrder = 3;
    group.add(beam);
  });

  const pool = new THREE.Mesh(sharedPoolGeo, poolMat);
  pool.position.set(0, 0.14, 2.15);
  pool.scale.set(1.0, 1.0, beamLength * 0.96);
  pool.renderOrder = 2;
  group.add(pool);

  // Optional real dynamic SpotLight (zero shadow-map overhead) pointing forward along +Z
  let spotLight: THREE.SpotLight | null = null;
  let spotTarget: THREE.Object3D | null = null;
  const attachSpotLight = (enable: boolean) => {
    if (enable && !spotLight) {
      spotTarget = new THREE.Object3D();
      spotTarget.position.set(0, 0.25, beamLength + 12);
      spotLight = new THREE.SpotLight(colorHex, 0, beamLength + 24, Math.PI * 0.2, 0.62, 1.25);
      spotLight.position.set(0, 0.68, 2.25);
      spotLight.target = spotTarget;
      spotLight.castShadow = false;
      group.add(spotLight, spotTarget);
    } else if (!enable && spotLight) {
      group.remove(spotLight);
      if (spotTarget) group.remove(spotTarget);
      spotLight.dispose();
      spotLight = null;
      spotTarget = null;
    }
  };

  return {
    group,
    attachSpotLight,
    setIntensity: (level: number) => {
      const clamped = THREE.MathUtils.clamp(level, 0, 1.6);
      beamMat.uniforms.uIntensity.value = clamped;
      poolMat.uniforms.uIntensity.value = clamped;
      if (spotLight) {
        spotLight.intensity = clamped * 42;
      }
      group.visible = clamped > 0.03;
    },
  };
}

export interface CinematicComposerHandle {
  render: (timeSec: number) => void;
  setSize: (width: number, height: number) => void;
  setGrade: (patch: Partial<GradePreset>) => void;
  setScene: (nextScene: THREE.Scene) => void;
  dispose: () => void;
  isPostActive: boolean;
}

const FILM_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uShadows: { value: new THREE.Vector3(0.97, 0.99, 1.02) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.06 },
    uExposure: { value: 1.0 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.022 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec3 uTint;
    uniform vec3 uShadows;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float filmNoise(vec2 uv, float t) {
      vec2 p = uv * vec2(1280.0, 720.0) + fract(t * 24.0) * vec2(173.1, 91.7);
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0)) * uExposure;

      // Subtle split-tone color grading (cool/biome shadows, balanced highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col * uShadows, col * uTint, smoothstep(0.06, 0.72, luma));

      // Filmic S-curve contrast around perceptual midpoint (safe for linear HDR highlights)
      float hdrMask = 1.0 - smoothstep(0.85, 1.35, luma);
      vec3 sc = clamp(col, 0.0, 1.0);
      col = mix(col, sc * sc * (3.0 - 2.0 * sc), clamp((uContrast - 1.0) * 1.4, 0.0, 0.45) * hdrMask);

      // Saturation polish
      luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Gentle optical vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.42, 0.96, length(d * vec2(1.12, 1.0))) * uVignette;
      col *= vig;

      // Photographic fine film grain (stronger in shadows/midtones, subtle in bright highlights)
      float grainMask = 1.0 - smoothstep(0.55, 1.05, luma) * 0.55;
      col += filmNoise(vUv, uTime) * uGrain * grainMask;

      gl_FragColor = vec4(clamp(col, 0.0, 8.0), texel.a);
    }
  `,
};

/**
 * Shared post-processing composer: subtle HDR bloom + ACES-friendly color grading + fine film grain.
 * Safely bypasses composer on software WebGL so rendering stays responsive.
 */
export function createCinematicComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  isSoftwareGl: boolean,
  grade: Partial<GradePreset> = {},
  options: { enablePost?: boolean; bloomScale?: number } = {}
): CinematicComposerHandle {
  if (isSoftwareGl || options.enablePost === false) {
    let activeScene = scene;
    return {
      isPostActive: false,
      render: () => renderer.render(activeScene, camera),
      setSize: () => {},
      setGrade: () => {},
      setScene: (nextScene: THREE.Scene) => {
        activeScene = nextScene;
      },
      dispose: () => {},
    };
  }

  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const bloomMult = options.bloomScale ?? 1.0;

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
    (grade.bloomStrength ?? 0.2) * bloomMult,
    0.42,
    grade.bloomThreshold ?? 0.9
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(FILM_GRADE_SHADER);
  if (grade.tint) gradePass.uniforms.uTint.value.set(...grade.tint);
  if (grade.shadows) gradePass.uniforms.uShadows.value.set(...grade.shadows);
  if (grade.saturation !== undefined) gradePass.uniforms.uSaturation.value = grade.saturation;
  if (grade.contrast !== undefined) gradePass.uniforms.uContrast.value = grade.contrast;
  if (grade.exposure !== undefined) gradePass.uniforms.uExposure.value = grade.exposure;
  if (grade.vignette !== undefined) gradePass.uniforms.uVignette.value = grade.vignette;
  if (grade.grain !== undefined) gradePass.uniforms.uGrain.value = grade.grain;
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    isPostActive: true,
    render: (timeSec: number) => {
      gradePass.uniforms.uTime.value = timeSec;
      composer.render();
    },
    setSize: (nextW: number, nextH: number) => {
      const nw = Math.max(1, nextW);
      const nh = Math.max(1, nextH);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(nw, nh);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(nw * 0.5)),
        Math.max(1, Math.floor(nh * 0.5))
      );
    },
    setGrade: (patch: Partial<GradePreset>) => {
      if (patch.tint) gradePass.uniforms.uTint.value.set(...patch.tint);
      if (patch.shadows) gradePass.uniforms.uShadows.value.set(...patch.shadows);
      if (patch.saturation !== undefined) gradePass.uniforms.uSaturation.value = patch.saturation;
      if (patch.contrast !== undefined) gradePass.uniforms.uContrast.value = patch.contrast;
      if (patch.exposure !== undefined) gradePass.uniforms.uExposure.value = patch.exposure;
      if (patch.vignette !== undefined) gradePass.uniforms.uVignette.value = patch.vignette;
      if (patch.grain !== undefined) gradePass.uniforms.uGrain.value = patch.grain;
      if (patch.bloomStrength !== undefined) bloomPass.strength = patch.bloomStrength;
      if (patch.bloomThreshold !== undefined) bloomPass.threshold = patch.bloomThreshold;
    },
    setScene: (nextScene: THREE.Scene) => {
      renderPass.scene = nextScene;
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

export const STUDIO_GRADE_PRESETS = {
  hqDay: {
    tint: [1.01, 1.0, 0.98] as [number, number, number],
    shadows: [0.95, 0.98, 1.04] as [number, number, number],
    saturation: 1.09,
    contrast: 1.07,
    exposure: 0.98,
    vignette: 0.16,
    grain: 0.016,
    bloomStrength: 0.07,
    bloomThreshold: 1.75,
  },
  hqNight: {
    tint: [0.96, 0.99, 1.06] as [number, number, number],
    shadows: [0.9, 0.94, 1.09] as [number, number, number],
    saturation: 1.12,
    contrast: 1.12,
    exposure: 1.0,
    vignette: 0.24,
    grain: 0.024,
    bloomStrength: 0.22,
    bloomThreshold: 1.08,
  },
  garage: {
    tint: [1.01, 1.0, 0.99] as [number, number, number],
    shadows: [0.94, 0.97, 1.04] as [number, number, number],
    saturation: 1.11,
    contrast: 1.1,
    exposure: 0.98,
    vignette: 0.18,
    grain: 0.016,
    bloomStrength: 0.06,
    bloomThreshold: 1.9,
  },
  showroomDark: {
    tint: [0.98, 1.0, 1.04] as [number, number, number],
    shadows: [0.92, 0.96, 1.07] as [number, number, number],
    saturation: 1.12,
    contrast: 1.1,
    exposure: 1.0,
    vignette: 0.24,
    grain: 0.02,
    bloomStrength: 0.14,
    bloomThreshold: 1.25,
  },
};
