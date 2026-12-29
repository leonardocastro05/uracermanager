import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CarLivery, HelmetSkinId, TyreCompoundId } from '../types';
import { buildProceduralHelmet } from './helmetBuilder';
import { createCarContactAOShadow, getCarPaintFlakeMaps } from './proceduralTextures';

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function afterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void,
  isDisposed?: () => boolean
) {
  if (isDisposed?.()) return;
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = renderer.getContext() as WebGL2RenderingContext | null;
  } catch {
    return;
  }
  if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost()) || typeof gl.fenceSync !== 'function') {
    registerTimer(window.setTimeout(() => {
      if (!isDisposed?.()) cb();
    }, 80));
    return;
  }
  let sync: WebGLSync | null = null;
  try {
    sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) gl.flush();
  } catch {
    sync = null;
  }
  if (!sync) {
    registerTimer(window.setTimeout(() => {
      if (!isDisposed?.()) cb();
    }, 80));
    return;
  }
  let polls = 0;
  const poll = () => {
    if (isDisposed?.() || (typeof gl!.isContextLost === 'function' && gl!.isContextLost())) {
      try {
        gl!.deleteSync(sync);
      } catch {
        // ignore on lost context
      }
      return;
    }
    let state: unknown = null;
    try {
      state = gl!.getSyncParameter(sync, gl!.SYNC_STATUS);
    } catch {
      state = null;
    }
    if (state === gl!.UNSIGNALED && polls < 40) {
      polls++;
      registerTimer(window.setTimeout(poll, 5));
    } else {
      try {
        gl!.deleteSync(sync);
      } catch {
        // ignore on lost context
      }
      registerTimer(window.setTimeout(() => {
        if (!isDisposed?.()) cb();
      }, 80));
    }
  };
  registerTimer(window.setTimeout(poll, 5));
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((child) => {
    const inst = child as THREE.InstancedMesh;
    if (inst.isInstancedMesh && typeof inst.dispose === 'function') {
      inst.dispose();
    }
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeMaterialTextures(m));
    } else if (mat) {
      disposeMaterialTextures(mat);
    }
  });
}

function disposeMaterialTextures(mat: THREE.Material) {
  const std = mat as THREE.MeshStandardMaterial;
  const kill = (t: THREE.Texture | null | undefined) => {
    if (t && !t.userData?.shared) t.dispose();
  };
  kill(std.map);
  kill(std.normalMap);
  kill(std.roughnessMap);
  kill(std.metalnessMap);
  kill(std.aoMap);
  kill(std.emissiveMap);
  mat.dispose();
}

export interface ProceduralF1Handle {
  group: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  updateLivery: (livery: CarLivery) => void;
  updateTyreCompound?: (compound: TyreCompoundId) => void;
}

const COMPOUND_HEX: Record<TyreCompoundId, number> = {
  S: 0xef4444,
  M: 0xfacc15,
  H: 0xf8fafc,
  W: 0x0ea5e9,
};

function createF1CarbonWeaveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12141c';
  ctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y += 4) {
    for (let x = 0; x < 64; x += 4) {
      const diag = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = diag ? '#222634' : '#0e1017';
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function paintNoseDecalCanvas(
  canvas: HTMLCanvasElement,
  numberText: string,
  accentHex: string
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Franja aerodinámica dorsal + número oficial en fuente racing
  ctx.fillStyle = accentHex;
  ctx.fillRect(54, 0, 20, canvas.height);

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(14, 28, 100, 72, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberText || '21', 64, 65);
}

function finishParams(finish: CarLivery['finish']) {
  if (finish === 'brillo') {
    return {
      roughness: 0.11,
      metalness: 0.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.032,
      envMapIntensity: 1.38,
      reflectivity: 1.0,
    };
  }
  if (finish === 'carbono') {
    return {
      roughness: 0.34,
      metalness: 0.62,
      clearcoat: 0.56,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.15,
      reflectivity: 0.85,
    };
  }
  return {
    roughness: 0.62,
    metalness: 0.18,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.85,
    reflectivity: 0.5,
  };
}

export function buildProceduralF1Car(livery: CarLivery): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);
  const carbonTex = createF1CarbonWeaveTexture();
  const flakeMaps = getCarPaintFlakeMaps();

  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = 128;
  decalCanvas.height = 128;
  paintNoseDecalCanvas(decalCanvas, livery.number, livery.accentColor);
  const decalTex = new THREE.CanvasTexture(decalCanvas);
  decalTex.colorSpace = THREE.SRGBColorSpace;

  const primaryMat = new THREE.MeshPhysicalMaterial({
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
    metalness: 0.36,
    clearcoat: fp.clearcoat * 0.82,
    clearcoatRoughness: Math.min(0.45, fp.clearcoatRoughness + 0.03),
    envMapIntensity: fp.envMapIntensity * 0.92,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.16,
    metalness: 0.54,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.32,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.3,
    envMapIntensity: 0.92,
  });
  const darkTubMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d14,
    roughness: 0.8,
    metalness: 0.12,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x14151a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const tyreStripeMat = new THREE.MeshStandardMaterial({
    color: COMPOUND_HEX.S,
    emissive: COMPOUND_HEX.S,
    emissiveIntensity: 0.16,
    roughness: 0.38,
    metalness: 0.25,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    map: decalTex,
    transparent: true,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const rainLightMat = new THREE.MeshStandardMaterial({
    color: 0xff1e00,
    emissive: 0xff1e00,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const wheelDisplayMat = new THREE.MeshStandardMaterial({
    color: 0x00f7ff,
    emissive: 0x00dce3,
    emissiveIntensity: 1.4,
  });

  // 1. Suelo Venturi efecto suelo + deflectores laterales (Floor Edges) + Difusor de 4 canales
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.82, -1.78);
  floorShape.lineTo(0.82, -1.78);
  floorShape.lineTo(0.9, -0.55);
  floorShape.lineTo(0.86, 0.78);
  floorShape.lineTo(0.32, 1.38);
  floorShape.lineTo(-0.32, 1.38);
  floorShape.lineTo(-0.86, 0.78);
  floorShape.lineTo(-0.9, -0.55);
  floorShape.closePath();

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  floorGeo.rotateX(Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.y = 0.14;
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Bordes aerodinámicos del suelo ("Floor Edge Wings") en color de acento
  [-0.91, 0.91].forEach((fx) => {
    const edgeWing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 1.78), accentMat);
    edgeWing.position.set(fx, 0.16, -0.14);
    edgeWing.castShadow = true;
    group.add(edgeWing);

    // Canal de entrada Venturi frontal (bargeboard)
    const venturiFence = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.42), carbonMat);
    venturiFence.position.set(fx * 0.72, 0.24, 0.72);
    venturiFence.rotation.y = (fx > 0 ? -1 : 1) * 0.18;
    group.add(venturiFence);
  });

  // Difusor trasero con 4 láminas (strakes) + estructura de choque central
  const diffuserRoof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.42), carbonMat);
  diffuserRoof.position.set(0, 0.25, -1.84);
  diffuserRoof.rotation.x = 0.28;
  group.add(diffuserRoof);

  [-0.42, -0.16, 0.16, 0.42].forEach((sx) => {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.17, 0.38), carbonMat);
    strake.position.set(sx, 0.18, -1.84);
    group.add(strake);
  });

  const crashBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.34), carbonMat);
  crashBox.position.set(0, 0.25, -1.94);
  group.add(crashBox);

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.04), rainLightMat);
  rainLight.position.set(0, 0.26, -2.12);
  group.add(rainLight);

  // 2. Monocasco principal afilado, morro caído y cubierta motor alta (Airbox)
  const bodyProfile = new THREE.Shape();
  bodyProfile.moveTo(-1.92, 0.21);
  bodyProfile.lineTo(-1.62, 0.62); // cubierta trasera coca-cola
  bodyProfile.lineTo(-0.78, 0.84); // joroba motor
  bodyProfile.lineTo(-0.34, 0.94); // entrada airbox superior
  bodyProfile.lineTo(-0.18, 0.64); // reposacabezas
  bodyProfile.lineTo(0.28, 0.56); // aro frontal cockpit
  bodyProfile.lineTo(0.88, 0.49); // célula de supervivencia
  bodyProfile.lineTo(1.75, 0.27); // morro descendente
  bodyProfile.lineTo(2.38, 0.17); // punta afilada
  bodyProfile.lineTo(2.28, 0.12);
  bodyProfile.lineTo(1.45, 0.16);
  bodyProfile.lineTo(-1.92, 0.14);
  bodyProfile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyProfile, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.045,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.23);
  bodyGeo.rotateY(-Math.PI / 2); // +Z adelante
  const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Panel superior de morro y placa dorsal
  const noseDecalPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.54), decalMat);
  noseDecalPlate.rotation.x = -Math.PI / 2 - 0.19;
  noseDecalPlate.position.set(0, 0.4, 1.38);
  group.add(noseDecalPlate);

  // Cubierta de entrada de aire superior (Roll-Hoop Airbox) + T-Cam de retransmisión
  const airboxIntake = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.16), darkTubMat);
  airboxIntake.position.set(0, 0.87, -0.32);
  group.add(airboxIntake);

  const airboxRim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.06), accentMat);
  airboxRim.position.set(0, 0.87, -0.26);
  group.add(airboxRim);

  const tCamPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.08), carbonMat);
  tCamPost.position.set(0, 0.99, -0.36);
  group.add(tCamPost);

  const tCamBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.085), accentMat);
  tCamBar.position.set(0, 1.05, -0.36);
  group.add(tCamBar);

  // 3. Aleta dorsal aerodinámica (Shark Fin) + doble escape trasero cromado
  const finShape = new THREE.Shape();
  finShape.moveTo(-1.84, 0.42);
  finShape.lineTo(-1.74, 0.72);
  finShape.lineTo(-0.46, 0.93);
  finShape.lineTo(-0.46, 0.62);
  finShape.lineTo(-1.84, 0.34);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.024, bevelEnabled: false });
  finGeo.translate(0, 0, -0.012);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, secondaryMat);
  finMesh.castShadow = true;
  group.add(finMesh);

  const exhaustMain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.058, 0.24, 12),
    titaniumMat
  );
  exhaustMain.rotation.x = Math.PI / 2;
  exhaustMain.position.set(0, 0.42, -1.96);
  group.add(exhaustMain);

  // 4. Pontones laterales esculpidos con "undercut", bocas de radiador y branquias
  const podSideShape = new THREE.Shape();
  podSideShape.moveTo(-1.42, 0.19);
  podSideShape.lineTo(-1.12, 0.36); // estrechamiento Coca-Cola
  podSideShape.lineTo(-0.18, 0.56); // hombro del pontón
  podSideShape.lineTo(0.68, 0.53); // labio superior overbite
  podSideShape.lineTo(0.56, 0.28); // undercut agresivo
  podSideShape.lineTo(0.42, 0.18);
  podSideShape.lineTo(-1.42, 0.17);
  podSideShape.closePath();

  const podGeo = new THREE.ExtrudeGeometry(podSideShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 3,
  });
  podGeo.translate(0, 0, -0.17);
  podGeo.rotateY(-Math.PI / 2);

  [-1, 1].forEach((side) => {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 0.43, 0, 0);
    podGroup.rotation.y = side * -0.06;

    const podMesh = new THREE.Mesh(podGeo, secondaryMat);
    podMesh.castShadow = true;
    podMesh.receiveShadow = true;
    podGroup.add(podMesh);

    // Franja lateral de acento a lo largo del hombro del pontón
    const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.48), accentMat);
    podStripe.position.set(side * 0.16, 0.52, -0.18);
    podGroup.add(podStripe);

    // Toma de radiador oscura bajo el labio superior
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.15, 0.07), darkTubMat);
    intake.position.set(0, 0.42, 0.62);
    podGroup.add(intake);

    // Branquias de refrigeración en la parte superior del pontón
    for (let g = 0; g < 4; g++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.055), carbonMat);
      gill.position.set(0, 0.58 - g * 0.018, 0.12 - g * 0.16);
      gill.rotation.x = 0.22;
      podGroup.add(gill);
    }

    // Espejos retrovisores aerodinámicos
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.03), carbonMat);
    mirrorStalk.position.set(side * 0.04, 0.64, 0.42);
    podGroup.add(mirrorStalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.09), primaryMat);
    mirrorHousing.position.set(side * 0.14, 0.66, 0.42);
    mirrorHousing.castShadow = true;
    podGroup.add(mirrorHousing);

    group.add(podGroup);
  });

  // 5. Cockpit hundido, volante de F1, reposacabezas HANS y Halo de titanio
  const cockpitRecess = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.62), darkTubMat);
  cockpitRecess.position.set(0, 0.54, 0.12);
  group.add(cockpitRecess);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.24), darkTubMat);
  headrest.position.set(0, 0.61, -0.06);
  group.add(headrest);

  const steeringWheel = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.04), carbonMat);
  steeringWheel.name = 'ext_steering_wheel';
  steeringWheel.position.set(0, 0.56, 0.36);
  steeringWheel.rotation.x = -0.35;
  group.add(steeringWheel);

  const wheelScreen = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.045), wheelDisplayMat);
  wheelScreen.name = 'ext_wheel_screen';
  wheelScreen.position.set(0, 0.58, 0.355);
  wheelScreen.rotation.x = -0.35;
  group.add(wheelScreen);

  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.61, -0.06),
    new THREE.Vector3(-0.23, 0.74, 0.26),
    new THREE.Vector3(0, 0.77, 0.56),
    new THREE.Vector3(0.23, 0.74, 0.26),
    new THREE.Vector3(0.24, 0.61, -0.06),
  ]);
  const haloGeo = new THREE.TubeGeometry(haloCurve, 28, 0.032, 12, false);
  const haloMesh = new THREE.Mesh(haloGeo, carbonMat);
  haloMesh.name = 'ext_halo_arch';
  haloMesh.castShadow = true;
  group.add(haloMesh);

  const haloPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.03, 0.25, 10),
    carbonMat
  );
  haloPillar.name = 'ext_halo_pillar';
  haloPillar.position.set(0, 0.63, 0.58);
  haloPillar.rotation.x = 0.28;
  group.add(haloPillar);

  // Casco 3D del piloto (estándar FIA o cascos temáticos de tienda)
  const helmetAnchor = new THREE.Group();
  helmetAnchor.name = 'ext_driver_helmet';
  helmetAnchor.position.set(0, 0.64, 0.13);
  let activeHelmetSkin: HelmetSkinId = livery.helmetSkin ?? 'default';
  const mountHelmet = (skin: HelmetSkinId, pal: CarLivery) => {
    while (helmetAnchor.children.length > 0) {
      const child = helmetAnchor.children[0];
      helmetAnchor.remove(child);
      disposeObject3D(child);
    }
    helmetAnchor.add(
      buildProceduralHelmet(skin, {
        primaryColor: pal.primaryColor,
        accentColor: pal.accentColor,
      })
    );
  };
  mountHelmet(activeHelmetSkin, livery);
  group.add(helmetAnchor);

  // 6. Alerón delantero multi-plano de 4 elementos con endplates esculpidos y diveplanes
  const fwMain = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.036, 0.26), carbonMat);
  fwMain.position.set(0, 0.115, 2.24);
  fwMain.castShadow = true;
  group.add(fwMain);

  const fwFlap1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.032, 0.2), primaryMat);
  fwFlap1.position.set(0, 0.155, 2.1);
  fwFlap1.rotation.x = 0.22;
  fwFlap1.castShadow = true;
  group.add(fwFlap1);

  const fwFlap2 = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.028, 0.17), primaryMat);
  fwFlap2.position.set(0, 0.205, 1.98);
  fwFlap2.rotation.x = 0.34;
  fwFlap2.castShadow = true;
  group.add(fwFlap2);

  const fwTopTrim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.024, 0.12), accentMat);
  fwTopTrim.position.set(0, 0.25, 1.88);
  fwTopTrim.rotation.x = 0.42;
  group.add(fwTopTrim);

  [-0.97, 0.97].forEach((xPos) => {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.56), primaryMat);
    endplate.position.set(xPos, 0.21, 2.08);
    endplate.rotation.z = (xPos > 0 ? -1 : 1) * 0.09;
    endplate.castShadow = true;
    group.add(endplate);

    const diveplane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.28), accentMat);
    diveplane.position.set(xPos + (xPos > 0 ? 0.035 : -0.035), 0.21, 2.12);
    diveplane.rotation.x = 0.18;
    group.add(diveplane);
  });

  // 7. Alerón trasero moderno: Beam Wing + Pilon Swan-Neck + DRS Pod + Endplates curvados
  const beamWing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.036, 0.18), carbonMat);
  beamWing.position.set(0, 0.44, -1.96);
  beamWing.rotation.x = -0.22;
  group.add(beamWing);

  const swanPylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.24), carbonMat);
  swanPylon.position.set(0, 0.72, -1.94);
  swanPylon.rotation.x = 0.14;
  group.add(swanPylon);

  const drsPod = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.22), accentMat);
  drsPod.position.set(0, 0.96, -1.97);
  group.add(drsPod);

  const rearWingMain = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.042, 0.28), primaryMat);
  rearWingMain.position.set(0, 0.87, -2.01);
  rearWingMain.rotation.x = -0.14;
  rearWingMain.castShadow = true;
  group.add(rearWingMain);

  const rearWingDrs = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.036, 0.19), accentMat);
  rearWingDrs.position.set(0, 0.99, -2.08);
  rearWingDrs.rotation.x = -0.34;
  rearWingDrs.castShadow = true;
  group.add(rearWingDrs);

  [-0.58, 0.58].forEach((xPos) => {
    const rearEndplate = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.56, 0.46), secondaryMat);
    rearEndplate.position.set(xPos, 0.74, -2.0);
    rearEndplate.castShadow = true;
    group.add(rearEndplate);

    const endplateStripe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.06, 0.42), accentMat);
    endplateStripe.position.set(xPos, 0.92, -2.0);
    group.add(endplateStripe);
  });

  // 8. Doble horquilla de suspensión (V-Wishbones) + conductos de freno + ruedas Pirelli con tapacubos aero
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelSpecs = [
    { x: -0.82, z: 1.48, radius: 0.35, width: 0.34, isFront: true },
    { x: 0.82, z: 1.48, radius: 0.35, width: 0.34, isFront: true },
    { x: -0.85, z: -1.42, radius: 0.365, width: 0.43, isFront: false },
    { x: 0.85, z: -1.42, radius: 0.365, width: 0.43, isFront: false },
  ];

  wheelSpecs.forEach((ws) => {
    const side = ws.x > 0 ? 1 : -1;
    const armLen = Math.abs(ws.x) - 0.14;

    // Horquillas en V superior e inferior + tirante pushrod diagonal
    [0.08, -0.06].forEach((yOff) => {
      [-0.14, 0.16].forEach((zOff) => {
        const armGeo = new THREE.CylinderGeometry(0.017, 0.017, armLen, 6);
        armGeo.rotateZ(Math.PI / 2);
        const arm = new THREE.Mesh(armGeo, carbonMat);
        arm.position.set(ws.x * 0.52, ws.radius + yOff, ws.z + zOff * 0.5);
        arm.rotation.y = side * (zOff > 0 ? 0.22 : -0.22);
        group.add(arm);
      });
    });

    // Conducto de refrigeración de frenos interno
    const brakeDuct = new THREE.Mesh(
      new THREE.CylinderGeometry(ws.radius * 0.48, ws.radius * 0.52, 0.12, 14),
      carbonMat
    );
    brakeDuct.rotation.z = Math.PI / 2;
    brakeDuct.position.set(ws.x - side * (ws.width * 0.48), ws.radius, ws.z);
    group.add(brakeDuct);

    // Deflector aero sobre rueda delantera (Wheel Brow)
    if (ws.isFront) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.46), carbonMat);
      brow.position.set(ws.x - side * (ws.width * 0.54), ws.radius + 0.22, ws.z + 0.06);
      brow.rotation.x = 0.25;
      group.add(brow);
    }

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(ws.x, ws.radius, ws.z);

    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 28);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    tyre.receiveShadow = true;
    wheelGroup.add(tyre);

    // Tapacubo aerodinámico moderno + tuerca central metálica
    const coverGeo = new THREE.CylinderGeometry(
      ws.radius * 0.58,
      ws.radius * 0.58,
      ws.width + 0.014,
      18
    );
    coverGeo.rotateZ(Math.PI / 2);
    const cover = new THREE.Mesh(coverGeo, carbonMat);
    wheelGroup.add(cover);

    const hubNutGeo = new THREE.CylinderGeometry(
      ws.radius * 0.16,
      ws.radius * 0.16,
      ws.width + 0.032,
      10
    );
    hubNutGeo.rotateZ(Math.PI / 2);
    const hubNut = new THREE.Mesh(hubNutGeo, titaniumMat);
    wheelGroup.add(hubNut);

    // Aro exterior de compuesto Pirelli (cambia S/M/H/W en tiempo real)
    const stripeGeo = new THREE.TorusGeometry(ws.radius * 0.74, 0.022, 8, 28);
    stripeGeo.rotateY(Math.PI / 2);
    const outerStripe = new THREE.Mesh(stripeGeo, tyreStripeMat);
    outerStripe.position.x = side * (ws.width * 0.5 + 0.004);
    wheelGroup.add(outerStripe);

    group.add(wheelGroup);
    wheelMeshes.push(wheelGroup);
  });

  const updateLivery = (next: CarLivery) => {
    const nextFp = finishParams(next.finish);
    primaryMat.color.set(next.primaryColor);
    primaryMat.roughness = nextFp.roughness;
    primaryMat.metalness = nextFp.metalness;
    primaryMat.clearcoat = nextFp.clearcoat;
    primaryMat.clearcoatRoughness = nextFp.clearcoatRoughness;

    secondaryMat.color.set(next.secondaryColor);
    secondaryMat.roughness = Math.min(0.85, nextFp.roughness + 0.12);
    secondaryMat.clearcoat = nextFp.clearcoat * 0.65;

    accentMat.color.set(next.accentColor);

    paintNoseDecalCanvas(decalCanvas, next.number, next.accentColor);
    decalTex.needsUpdate = true;

    const nextHelmetSkin: HelmetSkinId = next.helmetSkin ?? 'default';
    if (nextHelmetSkin !== activeHelmetSkin || nextHelmetSkin === 'default') {
      activeHelmetSkin = nextHelmetSkin;
      mountHelmet(nextHelmetSkin, next);
    }
  };

  const updateTyreCompound = (compound: TyreCompoundId) => {
    const hex = COMPOUND_HEX[compound] ?? COMPOUND_HEX.M;
    tyreStripeMat.color.setHex(hex);
    tyreStripeMat.emissive.setHex(hex);
  };

  const contactAO = createCarContactAOShadow(2.5, 5.55);
  group.add(contactAO);

  return { group, wheelMeshes, updateLivery, updateTyreCompound };
}

function convertMapToDetailLuminance(srcMap: THREE.Texture): THREE.CanvasTexture | null {
  try {
    const img = srcMap.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
    if (!img) return null;
    const w = Math.min((img as HTMLImageElement).width || 512, 1024);
    const h = Math.min((img as HTMLImageElement).height || 512, 1024);
    if (w <= 0 || h <= 0) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Convertir a mapa de luminancia neutralizada: mantiene gomas/juntas oscuras y lleva la carrocería a blanco puro para teñir limpio
    for (let i = 0; i < data.length; i += 4) {
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const lifted = lum < 0.12 ? lum * 0.85 : Math.min(1, 0.35 + lum * 0.72);
      const v = Math.round(lifted * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = srcMap.wrapS;
    tex.wrapT = srcMap.wrapT;
    tex.repeat.copy(srcMap.repeat);
    tex.offset.copy(srcMap.offset);
    tex.flipY = srcMap.flipY;
    tex.anisotropy = srcMap.anisotropy;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

function classifyGlbPart(
  meshName: string,
  matName: string,
  meshBounds: THREE.Box3,
  matColor: THREE.Color | undefined,
  hasMap: boolean,
  roughness: number,
  bodyIndex: number
): 'rubber' | 'metal' | 'glass' | 'carbon' | 'primary' | 'secondary' | 'accent' {
  const combined = `${meshName} ${matName}`.toLowerCase();

  if (/tyre|tire|rubber|slick|pirelli|michelin|bridgestone|goma|neumat/.test(combined)) {
    return 'rubber';
  }
  if (/rim|hub|brake|caliper|disc|exhaust|pipe|susp|wishbone|strut|rod|titanium|chrome|llanta/.test(combined)) {
    return 'metal';
  }
  if (/glass|visor|windscreen|windshield|lens|cristal|visera/.test(combined)) {
    return 'glass';
  }
  if (/floor|plank|diffuser|underbody|carbon|cockpit|seat|steering|harness|suelo|difusor/.test(combined)) {
    return 'carbon';
  }
  if (/wing|flap|halo|mirror|fin|stripe|accent|detail|decal|helmet|aleron|espejo/.test(combined)) {
    return 'accent';
  }
  if (/pod|side|barge|endplate|cover|trim|ponton/.test(combined)) {
    return 'secondary';
  }

  // Detección geométrica de neumáticos en las 4 esquinas si las mallas no tienen nombre
  const mSize = new THREE.Vector3();
  const mCenter = new THREE.Vector3();
  meshBounds.getSize(mSize);
  meshBounds.getCenter(mCenter);
  if (
    Math.abs(mCenter.x) > 0.42 &&
    Math.abs(mCenter.z) > 0.85 &&
    mSize.y < 0.88 &&
    mSize.x < 0.72 &&
    mSize.z < 1.0 &&
    meshBounds.min.y < 0.22
  ) {
    return 'rubber';
  }

  if (!hasMap && matColor) {
    const lum = 0.299 * matColor.r + 0.587 * matColor.g + 0.114 * matColor.b;
    if (lum < 0.055 && roughness > 0.6) {
      return 'rubber';
    }
  }

  const slot = bodyIndex % 3;
  if (slot === 1) return 'secondary';
  if (slot === 2) return 'accent';
  return 'primary';
}

function autoAlignFrontAndRear(pivot: THREE.Group) {
  pivot.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let frontCount = 0;
  let frontSumY = 0;
  let frontMaxY = 0;
  let rearCount = 0;
  let rearSumY = 0;
  let rearMaxY = 0;

  pivot.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr) return;
    const step = Math.max(1, Math.floor(posAttr.count / 400));
    for (let i = 0; i < posAttr.count; i += step) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      if (v.z > 1.25) {
        frontCount++;
        frontSumY += v.y;
        if (v.y > frontMaxY) frontMaxY = v.y;
      } else if (v.z < -1.25) {
        rearCount++;
        rearSumY += v.y;
        if (v.y > rearMaxY) rearMaxY = v.y;
      }
    }
  });

  if (frontCount > 0 && rearCount > 0) {
    const frontAvgY = frontSumY / frontCount;
    const rearAvgY = rearSumY / rearCount;
    // El alerón trasero siempre es más alto que el morro delantero
    if (frontMaxY > rearMaxY + 0.12 || frontAvgY > rearAvgY + 0.09) {
      pivot.rotation.y += Math.PI;
    }
  }
}

let sharedDracoLoader: DRACOLoader | null = null;

function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
  }
  return sharedDracoLoader;
}

export async function parseAndNormalizeGlb(
  buffer: ArrayBuffer,
  options: {
    rotationYDeg?: number;
    applyTeamColors?: boolean;
    livery?: CarLivery;
  } = {}
): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  loader.setDRACOLoader(getSharedDracoLoader());

  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(buffer.slice(0), '', resolve, reject);
  });

  const raw = gltf.scene;
  const modelPivot = new THREE.Group();
  const wrapper = new THREE.Group();

  // 1. Escalar primero a longitud estándar ~4.8m
  raw.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(raw);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
  const scale = 4.8 / maxHoriz;
  raw.scale.setScalar(scale);
  raw.updateMatrixWorld(true);

  // 2. Centrar en (0, 0, 0) y apoyar exactamente en Y = 0
  const scaledBox = new THREE.Box3().setFromObject(raw);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);
  raw.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
  modelPivot.add(raw);

  // 3. Si el modelo venía orientado lateralmente (largo en X > Z), alinear al eje Z
  if (scaledSize.x > scaledSize.z * 1.15) {
    modelPivot.rotation.y = Math.PI / 2;
  }

  // 4. Asegurar que el morro apunta hacia +Z y el alerón trasero hacia -Z
  autoAlignFrontAndRear(modelPivot);
  modelPivot.updateMatrixWorld(true);

  const rotRad = THREE.MathUtils.degToRad(options.rotationYDeg ?? 0);
  wrapper.rotation.y = rotRad;

  let hasTextures = false;
  let meshCount = 0;
  let bodyPartCounter = 0;
  const fp = options.livery ? finishParams(options.livery.finish) : finishParams('brillo');

  modelPivot.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount++;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const meshBounds = new THREE.Box3().setFromObject(mesh);
    if (!mesh.material) return;

    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = origMats.map((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) {
        hasTextures = true;
        std.map.colorSpace = THREE.SRGBColorSpace;
        std.map.needsUpdate = true;
      }
      if (std.emissiveMap) {
        std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      }

      if (!options.applyTeamColors || !options.livery) {
        std.envMapIntensity = 0.72;
        if (typeof std.roughness === 'number' && std.roughness < 0.08 && !std.roughnessMap) {
          std.roughness = 0.32;
        }
        std.needsUpdate = true;
        return std;
      }

      const role = classifyGlbPart(
        mesh.name || '',
        std.name || '',
        meshBounds,
        std.color,
        Boolean(std.map),
        typeof std.roughness === 'number' ? std.roughness : 0.5,
        bodyPartCounter
      );

      if (role === 'rubber') {
        const rubber = new THREE.MeshStandardMaterial({
          color: 0x17181f,
          roughness: 0.86,
          metalness: 0.04,
          normalMap: std.normalMap ?? null,
          roughnessMap: std.roughnessMap ?? null,
        });
        rubber.envMapIntensity = 0.55;
        std.dispose();
        return rubber;
      }

      if (role === 'metal') {
        const metal = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.25,
          metalness: 0.88,
          normalMap: std.normalMap ?? null,
        });
        metal.envMapIntensity = 0.85;
        std.dispose();
        return metal;
      }

      if (role === 'glass') {
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0x071d29,
          roughness: 0.08,
          metalness: 0.85,
          clearcoat: 1.0,
        });
        glass.envMapIntensity = 0.9;
        std.dispose();
        return glass;
      }

      if (role === 'carbon') {
        const carbon = new THREE.MeshStandardMaterial({
          color: 0x15171e,
          roughness: 0.62,
          metalness: 0.24,
          normalMap: std.normalMap ?? null,
        });
        carbon.envMapIntensity = 0.65;
        std.dispose();
        return carbon;
      }

      bodyPartCounter++;
      const chosenHex =
        role === 'secondary'
          ? options.livery.secondaryColor
          : role === 'accent'
            ? options.livery.accentColor
            : options.livery.primaryColor;

      const detailMap = std.map ? convertMapToDetailLuminance(std.map) : null;
      const painted = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(chosenHex),
        map: detailMap,
        normalMap: std.normalMap ?? null,
        roughnessMap: std.roughnessMap ?? null,
        aoMap: std.aoMap ?? null,
        roughness: fp.roughness,
        metalness: fp.metalness,
        clearcoat: fp.clearcoat,
        clearcoatRoughness: fp.clearcoatRoughness,
        vertexColors: false,
      });
      painted.envMapIntensity = 0.78;
      std.dispose();
      return painted;
    });

    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
  });

  wrapper.userData.hasTextures = hasTextures;
  wrapper.userData.meshCount = meshCount;
  wrapper.add(modelPivot);
  return wrapper;
}
