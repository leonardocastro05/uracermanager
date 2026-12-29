import * as THREE from 'three';
import { DisciplineId } from '../types';

export interface CockpitViewRig {
  /** Vehicle class this cockpit was specifically engineered for. */
  discipline: DisciplineId;
  /** Preferred camera FOV for this cockpit class. */
  fov: number;
  /** Exterior mesh names on the host car that must be hidden while seated inside. */
  hiddenExteriorNames: readonly string[];
  /** Attach directly as a child of the car container (+Z forward). */
  root: THREE.Group;
  /** Attach the PerspectiveCamera directly as a child of this node (no position lerp). */
  eyeMount: THREE.Group;
  /** Call every frame with interpolated steering (-1..1), speedNorm (0..1.35), drsActive, dt. */
  update: (params: {
    steerTarget: number;
    speedNorm: number;
    drsActive: boolean;
    inPit: boolean;
    dt: number;
    elapsed: number;
  }) => void;
  /** Update team accent colors when livery changes. */
  updateColors: (primaryHex: string, accentHex: string) => void;
  dispose: () => void;
}

export interface CockpitDashTheme {
  accentColor: string;
  badgeText: string;
  footerText: string;
  topSpeed: number;
  maxGear: number;
}

export function createCockpitDashTexture(theme: CockpitDashTheme): {
  texture: THREE.CanvasTexture;
  update: (speedKmh: number, gear: number, boost: boolean, inPit: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastKey = '';
  const update = (speedKmh: number, gear: number, boost: boolean, inPit: boolean) => {
    const spdInt = Math.round(speedKmh / 2) * 2;
    const key = `${spdInt}-${gear}-${boost ? 1 : 0}-${inPit ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, 256, 128);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 124);

    // Top RPM LED bar
    const rpmFrac = Math.max(0.1, Math.min(1, (spdInt % 50) / 44 + (gear >= theme.maxGear - 1 ? 0.35 : 0.25)));
    const segments = 15;
    for (let i = 0; i < segments; i++) {
      const active = i / segments <= rpmFrac;
      ctx.fillStyle = active
        ? i < 5
          ? '#22c55e'
          : i < 10
            ? '#facc15'
            : '#ef4444'
        : '#1e293b';
      ctx.fillRect(14 + i * 15.2, 10, 12, 12);
    }

    // Center gear readout
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 56px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(inPit ? 'P' : String(gear), 128, 66);

    // Speed left
    ctx.fillStyle = theme.accentColor;
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${spdInt}`, 16, 62);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('KM/H', 16, 82);

    // Status pill right
    if (inPit) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PIT', 209, 58);
    } else if (boost) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#052e16';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(theme.badgeText, 209, 58);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(theme.badgeText, 209, 58);
    }

    // Bottom bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, 100, 228, 16);
    ctx.fillStyle = boost ? '#10b981' : theme.accentColor;
    ctx.fillRect(14, 100, 152, 16);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(theme.footerText, 22, 109);

    texture.needsUpdate = true;
  };

  update(Math.round(theme.topSpeed * 0.68), Math.max(3, theme.maxGear - 2), false, false);
  return { texture, update };
}

export function createCockpitMaterials(primaryHex: string, accentHex: string) {
  return {
    carbonMat: new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.42,
      metalness: 0.35,
    }),
    matteTubMat: new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.9,
      metalness: 0.06,
    }),
    alcantaraMat: new THREE.MeshStandardMaterial({
      color: 0x1f242e,
      roughness: 0.94,
      metalness: 0.02,
    }),
    rollCageMat: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.32,
      metalness: 0.82,
    }),
    primaryMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(primaryHex),
      roughness: 0.2,
      metalness: 0.28,
      clearcoat: 0.92,
      clearcoatRoughness: 0.045,
    }),
    accentMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      roughness: 0.28,
      metalness: 0.48,
    }),
    gloveMat: new THREE.MeshStandardMaterial({
      color: 0x181c24,
      roughness: 0.84,
      metalness: 0.04,
    }),
    mirrorGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.98,
      roughness: 0.04,
      reflectivity: 1.0,
      clearcoat: 1.0,
      envMapIntensity: 1.85,
    }),
  };
}

export function attachGlovedHands(
  wheelPivot: THREE.Group,
  gripX: number,
  gripY: number,
  mats: ReturnType<typeof createCockpitMaterials>,
  armLength = 0.24
): void {
  [-1, 1].forEach((side) => {
    const handGroup = new THREE.Group();
    handGroup.position.set(side * gripX, gripY, -0.012);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.054), mats.gloveMat);
    palm.rotation.z = side * 0.12;
    handGroup.add(palm);

    const cuffStripe = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 0.056), mats.accentMat);
    cuffStripe.position.set(side * 0.014, -0.024, -0.032);
    cuffStripe.rotation.x = -0.35;
    handGroup.add(cuffStripe);

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.01, 0.03, 4, 8),
      mats.gloveMat
    );
    thumb.position.set(-side * 0.024, 0.024, -0.016);
    thumb.rotation.z = side * 0.82;
    handGroup.add(thumb);

    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, armLength, 6, 10),
      mats.primaryMat
    );
    arm.position.set(side * 0.045, -0.056, -0.16);
    arm.rotation.x = Math.PI / 2 - 0.24;
    arm.rotation.z = -side * 0.16;
    handGroup.add(arm);

    wheelPivot.add(handGroup);
  });
}

export function disposeCockpitRoot(root: THREE.Group, extraTextures: THREE.Texture[] = []): void {
  extraTextures.forEach((t) => t.dispose());
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => mat.dispose());
  });
}
