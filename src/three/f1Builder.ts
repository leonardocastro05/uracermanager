import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CarLivery } from '../types';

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
  std.map?.dispose();
  std.normalMap?.dispose();
  std.roughnessMap?.dispose();
  std.metalnessMap?.dispose();
  std.aoMap?.dispose();
  std.emissiveMap?.dispose();
  mat.dispose();
}

export interface ProceduralF1Handle {
  group: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  updateLivery: (livery: CarLivery) => void;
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

export function buildProceduralF1Car(livery: CarLivery): ProceduralF1Handle {
  const group = new THREE.Group();
  const fp = finishParams(livery.finish);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryColor),
    ...fp,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.secondaryColor),
    roughness: Math.min(0.85, fp.roughness + 0.15),
    metalness: 0.25,
    clearcoat: fp.clearcoat * 0.6,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.accentColor),
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x16171e,
    roughness: 0.68,
    metalness: 0.28,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2cc,
    roughness: 0.22,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x15151a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x051b26,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const rainLightMat = new THREE.MeshStandardMaterial({
    color: 0xff1e00,
    emissive: 0xff1e00,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });

  // 1. Suelo de fibra de carbono y difusor trasero (a Y = 0.12 encima de contacto)
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.82, -1.65);
  floorShape.lineTo(0.82, -1.65);
  floorShape.lineTo(0.86, 0.72);
  floorShape.lineTo(0.32, 1.55);
  floorShape.lineTo(-0.32, 1.55);
  floorShape.lineTo(-0.86, 0.72);
  floorShape.closePath();

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  floorGeo.rotateX(Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.y = 0.16;
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 2. Monocasco principal esculpido (perfil lateral extruido a lo ancho)
  const bodyProfile = new THREE.Shape();
  bodyProfile.moveTo(-1.85, 0.22);
  bodyProfile.lineTo(-1.5, 0.68); // cubierta motor
  bodyProfile.lineTo(-0.55, 0.88); // airbox
  bodyProfile.lineTo(0.15, 0.56); // cockpit
  bodyProfile.lineTo(1.25, 0.42); // morro
  bodyProfile.lineTo(2.25, 0.18); // punta morro
  bodyProfile.lineTo(2.15, 0.12);
  bodyProfile.lineTo(-1.85, 0.14);
  bodyProfile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyProfile, {
    depth: 0.54,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.27);
  bodyGeo.rotateY(-Math.PI / 2); // ahora +Z es hacia delante (punta en +2.25)
  const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 3. Aleta de tiburón (Shark Fin) sobre la cubierta motor
  const finShape = new THREE.Shape();
  finShape.moveTo(-1.72, 0.46);
  finShape.lineTo(-0.62, 0.86);
  finShape.lineTo(-0.55, 0.55);
  finShape.lineTo(-1.72, 0.35);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.03,
    bevelEnabled: false,
  });
  finGeo.translate(0, 0, -0.015);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, accentMat);
  finMesh.castShadow = true;
  group.add(finMesh);

  // 4. Pontones laterales aerodinámicos (izquierdo y derecho)
  [-1, 1].forEach((side) => {
    const podGeo = new THREE.BoxGeometry(0.46, 0.34, 1.75);
    const pod = new THREE.Mesh(podGeo, secondaryMat);
    pod.position.set(side * 0.48, 0.34, -0.25);
    pod.rotation.y = side * -0.07;
    pod.castShadow = true;
    pod.receiveShadow = true;
    group.add(pod);

    const intakeGeo = new THREE.BoxGeometry(0.38, 0.22, 0.08);
    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 0.48, 0.37, 0.62);
    group.add(intake);
  });

  // 5. Halo de titanio en arco 3D
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.58, -0.05),
    new THREE.Vector3(-0.22, 0.72, 0.25),
    new THREE.Vector3(0, 0.74, 0.55),
    new THREE.Vector3(0.22, 0.72, 0.25),
    new THREE.Vector3(0.24, 0.58, -0.05),
  ]);
  const haloGeo = new THREE.TubeGeometry(haloCurve, 24, 0.032, 10, false);
  const haloMesh = new THREE.Mesh(haloGeo, accentMat);
  haloMesh.castShadow = true;
  group.add(haloMesh);

  const haloPillarGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.22, 10);
  const haloPillar = new THREE.Mesh(haloPillarGeo, carbonMat);
  haloPillar.position.set(0, 0.62, 0.56);
  haloPillar.rotation.x = 0.25;
  group.add(haloPillar);

  // 6. Casco del piloto + Visera
  const helmetGeo = new THREE.SphereGeometry(0.145, 18, 16);
  const helmet = new THREE.Mesh(helmetGeo, accentMat);
  helmet.position.set(0, 0.61, 0.14);
  helmet.castShadow = true;
  group.add(helmet);

  const visorGeo = new THREE.BoxGeometry(0.22, 0.075, 0.14);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.62, 0.22);
  group.add(visor);

  // 7. Alerón delantero multi-plano + Endplates
  const frontWingMain = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.045, 0.42), primaryMat);
  frontWingMain.position.set(0, 0.13, 2.08);
  frontWingMain.castShadow = true;
  group.add(frontWingMain);

  const frontWingFlap = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.035, 0.22), accentMat);
  frontWingFlap.position.set(0, 0.19, 1.98);
  frontWingFlap.rotation.x = 0.28;
  frontWingFlap.castShadow = true;
  group.add(frontWingFlap);

  [-0.94, 0.94].forEach((xPos) => {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.48), carbonMat);
    endplate.position.set(xPos, 0.22, 2.06);
    endplate.castShadow = true;
    group.add(endplate);
  });

  // 8. Alerón trasero + Pilares + Luz trasera LED
  const rearPylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.24), carbonMat);
  rearPylon.position.set(0, 0.65, -1.92);
  group.add(rearPylon);

  const rearWingLower = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.045, 0.3), primaryMat);
  rearWingLower.position.set(0, 0.86, -1.96);
  rearWingLower.rotation.x = -0.15;
  rearWingLower.castShadow = true;
  group.add(rearWingLower);

  const rearWingDrs = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.22), accentMat);
  rearWingDrs.position.set(0, 0.97, -2.02);
  rearWingDrs.rotation.x = -0.35;
  rearWingDrs.castShadow = true;
  group.add(rearWingDrs);

  [-0.56, 0.56].forEach((xPos) => {
    const rearEndplate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.44), secondaryMat);
    rearEndplate.position.set(xPos, 0.78, -1.95);
    rearEndplate.castShadow = true;
    group.add(rearEndplate);
  });

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.04), rainLightMat);
  rainLight.position.set(0, 0.26, -1.96);
  group.add(rainLight);

  // 9. Brazos de suspensión y 4 ruedas (descansando exactamente en y = 0)
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelSpecs = [
    { x: -0.78, z: 1.48, radius: 0.34, width: 0.31 },
    { x: 0.78, z: 1.48, radius: 0.34, width: 0.31 },
    { x: -0.82, z: -1.42, radius: 0.36, width: 0.39 },
    { x: 0.82, z: -1.42, radius: 0.36, width: 0.39 },
  ];

  wheelSpecs.forEach((ws) => {
    // Brazos de suspensión
    const armGeo = new THREE.CylinderGeometry(0.022, 0.022, Math.abs(ws.x) - 0.16, 8);
    armGeo.rotateZ(Math.PI / 2);
    const arm = new THREE.Mesh(armGeo, carbonMat);
    arm.position.set(ws.x * 0.54, ws.radius, ws.z);
    group.add(arm);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(ws.x, ws.radius, ws.z);

    const tyreGeo = new THREE.CylinderGeometry(ws.radius, ws.radius, ws.width, 24);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, rubberMat);
    tyre.castShadow = true;
    tyre.receiveShadow = true;
    wheelGroup.add(tyre);

    const rimGeo = new THREE.CylinderGeometry(ws.radius * 0.56, ws.radius * 0.56, ws.width + 0.015, 16);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, titaniumMat);
    wheelGroup.add(rim);

    const stripeGeo = new THREE.TorusGeometry(ws.radius * 0.74, 0.018, 8, 24);
    stripeGeo.rotateY(Math.PI / 2);
    const outerStripe = new THREE.Mesh(stripeGeo, accentMat);
    outerStripe.position.x = (ws.x > 0 ? 1 : -1) * (ws.width * 0.5 + 0.005);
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
    secondaryMat.roughness = Math.min(0.85, nextFp.roughness + 0.15);
    secondaryMat.clearcoat = nextFp.clearcoat * 0.6;

    accentMat.color.set(next.accentColor);
  };

  return { group, wheelMeshes, updateLivery };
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
