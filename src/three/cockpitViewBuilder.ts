import * as THREE from 'three';

export interface CockpitViewRig {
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

function createWheelDashTexture(): {
  texture: THREE.CanvasTexture;
  update: (speedKmh: number, gear: number, drs: boolean, inPit: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastKey = '';
  const update = (speedKmh: number, gear: number, drs: boolean, inPit: boolean) => {
    const spdInt = Math.round(speedKmh / 2) * 2;
    const key = `${spdInt}-${gear}-${drs ? 1 : 0}-${inPit ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    // Dark OLED screen backdrop
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle bezel border
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 124);

    // Top RPM bar
    const rpmFrac = Math.max(0.08, Math.min(1, (spdInt % 55) / 48 + (gear >= 7 ? 0.4 : 0.25)));
    const segments = 15;
    for (let i = 0; i < segments; i++) {
      const active = i / segments <= rpmFrac;
      ctx.fillStyle = active
        ? i < 5
          ? '#22c55e'
          : i < 10
            ? '#ef4444'
            : '#38bdf8'
        : '#1e293b';
      ctx.fillRect(14 + i * 15.2, 10, 12, 12);
    }

    // Center gear numeral
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(inPit ? 'P' : String(gear), 128, 66);

    // Speed readout left
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${spdInt}`, 16, 62);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('KM/H', 16, 82);

    // DRS / PIT badge right
    if (inPit) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PIT', 209, 58);
    } else if (drs) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#052e16';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DRS', 209, 58);
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(178, 44, 62, 26);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ERS', 209, 58);
    }

    // Bottom delta bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, 100, 228, 16);
    ctx.fillStyle = drs ? '#10b981' : '#facc15';
    ctx.fillRect(14, 100, 148, 16);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('OPT LAP · TELEMETRY LIVE', 22, 109);

    texture.needsUpdate = true;
  };

  update(220, 6, false, false);
  return { texture, update };
}

/**
 * Creates a crisp, lightweight first-person F1 cockpit rig designed to sit inside
 * the focused car container (+Z forward, +Y up, +X left).
 * Includes sculpted halo + sleek central pillar, animated butterfly steering wheel
 * with OLED dash + shift LEDs, gloved hands/forearms attached to the wheel, cockpit
 * coaming pads, and left/right wing mirrors.
 */
export function buildCockpitViewRig(
  primaryHex: string,
  accentHex: string
): CockpitViewRig {
  const root = new THREE.Group();
  root.name = 'f1_cockpit_fp_rig';

  // Camera eye mount inside the cockpit, rotated 180° around Y so local -Z points along car +Z
  const eyeMount = new THREE.Group();
  eyeMount.name = 'f1_cockpit_eye_mount';
  eyeMount.position.set(0, 0.785, 0.08);
  eyeMount.rotation.y = Math.PI;
  root.add(eyeMount);

  // Materials with realistic PBR roughness contrast
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x151820,
    roughness: 0.42,
    metalness: 0.35,
  });
  const matteTubMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.88,
    metalness: 0.08,
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x1f242e,
    roughness: 0.94,
    metalness: 0.02,
  });
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.3,
    metalness: 0.45,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.82,
    metalness: 0.04,
  });
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.98,
    roughness: 0.04,
    reflectivity: 1.0,
    clearcoat: 1.0,
    envMapIntensity: 1.85,
  });

  // 1. Cockpit padded rim / coaming cheeks (frame bottom left/right edges cleanly)
  const rimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.62, 0.04),
    new THREE.Vector3(-0.25, 0.615, 0.32),
    new THREE.Vector3(-0.18, 0.61, 0.56),
    new THREE.Vector3(0, 0.605, 0.64),
    new THREE.Vector3(0.18, 0.61, 0.56),
    new THREE.Vector3(0.25, 0.615, 0.32),
    new THREE.Vector3(0.27, 0.62, 0.04),
  ]);
  const rimGeo = new THREE.TubeGeometry(rimCurve, 30, 0.036, 10, false);
  const rimMesh = new THREE.Mesh(rimGeo, alcantaraMat);
  root.add(rimMesh);

  // Inner monocoque cowl (covers gap below steering wheel so no sky leaks underneath)
  const dashCowl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.36), matteTubMat);
  dashCowl.position.set(0, 0.53, 0.52);
  dashCowl.rotation.x = 0.14;
  root.add(dashCowl);

  // 2. Sculpted Titanium / Carbon Halo with sleek F1 Manager-style central pillar
  const haloArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.29, 0.64, 0.02),
    new THREE.Vector3(-0.29, 0.87, 0.24),
    new THREE.Vector3(-0.23, 0.905, 0.48),
    new THREE.Vector3(0, 0.915, 0.61),
    new THREE.Vector3(0.23, 0.905, 0.48),
    new THREE.Vector3(0.29, 0.87, 0.24),
    new THREE.Vector3(0.29, 0.64, 0.02),
  ]);
  const haloArch = new THREE.Mesh(
    new THREE.TubeGeometry(haloArchCurve, 34, 0.024, 12, false),
    carbonMat
  );
  root.add(haloArch);

  // Subtle painted top aero fairing strip on halo arch
  const haloTrim = new THREE.Mesh(
    new THREE.TubeGeometry(haloArchCurve, 28, 0.011, 8, false),
    primaryMat
  );
  haloTrim.position.y = 0.02;
  root.add(haloTrim);

  // Central halo pillar — thin enough for clear forward sightline like F1 Manager
  const pillarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.60, 0.72),
    new THREE.Vector3(0, 0.77, 0.665),
    new THREE.Vector3(0, 0.912, 0.61),
  ]);
  const haloPillar = new THREE.Mesh(
    new THREE.TubeGeometry(pillarCurve, 12, 0.016, 10, false),
    carbonMat
  );
  root.add(haloPillar);

  // 3. Wing Mirrors (left & right with reflective mirror glass + aero stalk)
  [-1, 1].forEach((side) => {
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.49, 0.675, 0.48);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.045), carbonMat);
    stalk.position.set(-side * 0.1, -0.02, -0.01);
    stalk.rotation.z = side * 0.18;
    mirrorGroup.add(stalk);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.072, 0.075), primaryMat);
    housing.rotation.y = -side * 0.24;
    mirrorGroup.add(housing);

    const housingCap = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.018, 0.076), carbonMat);
    housingCap.position.y = 0.032;
    housingCap.rotation.y = -side * 0.24;
    mirrorGroup.add(housingCap);

    // Reflective glass facing the driver (-Z local inside car)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.132, 0.056), mirrorGlassMat);
    glass.position.set(0, 0, -0.039);
    glass.rotation.y = Math.PI - side * 0.24;
    mirrorGroup.add(glass);

    root.add(mirrorGroup);
  });

  // 4. Steering Column + Animated Butterfly Steering Wheel + Gloved Hands
  const columnMount = new THREE.Group();
  columnMount.position.set(0, 0.595, 0.415);
  columnMount.rotation.x = -0.26; // tilted naturally toward driver eyes
  root.add(columnMount);

  const columnShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.032, 0.18, 12),
    carbonMat
  );
  columnShaft.rotation.x = Math.PI / 2;
  columnShaft.position.z = 0.095;
  columnMount.add(columnShaft);

  const wheelPivot = new THREE.Group();
  wheelPivot.name = 'f1_cockpit_steering_pivot';
  columnMount.add(wheelPivot);

  // Main butterfly carbon plate
  const wheelPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.118, 0.022), carbonMat);
  wheelPivot.add(wheelPlate);

  // Sculpted upper bridge & lower chin
  const wheelTopBridge = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.028, 0.026), carbonMat);
  wheelTopBridge.position.set(0, 0.068, 0);
  wheelPivot.add(wheelTopBridge);

  const wheelBottomBridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.024), carbonMat);
  wheelBottomBridge.position.set(0, -0.064, 0);
  wheelPivot.add(wheelBottomBridge);

  // Alcantara side grips
  [-1, 1].forEach((side) => {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.021, 0.125, 10),
      alcantaraMat
    );
    grip.position.set(side * 0.128, -0.005, -0.002);
    grip.rotation.z = side * 0.14;
    wheelPivot.add(grip);

    const gripHighlight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.03), accentMat);
    gripHighlight.position.set(side * 0.105, 0.04, -0.01);
    wheelPivot.add(gripHighlight);

    // Rear paddle shifter
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.008), carbonMat);
    paddle.position.set(side * 0.088, 0.012, 0.022);
    wheelPivot.add(paddle);
  });

  // Live OLED Telemetry Display facing driver (-Z)
  const dash = createWheelDashTexture();
  const screenMat = new THREE.MeshBasicMaterial({ map: dash.texture });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.126, 0.064), screenMat);
  screen.position.set(0, 0.016, -0.013);
  screen.rotation.y = Math.PI;
  wheelPivot.add(screen);

  // Tactile rotary dials below screen
  const dialColors = [0xef4444, 0xfacc15, 0x38bdf8, 0x10b981];
  [-0.056, -0.019, 0.019, 0.056].forEach((dx, i) => {
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10),
      new THREE.MeshStandardMaterial({
        color: dialColors[i],
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, -0.036, -0.014);
    wheelPivot.add(dial);
  });

  // Articulated Gloved Hands & Forearms mounted to wheelPivot so they rotate seamlessly
  [-1, 1].forEach((side) => {
    const handGroup = new THREE.Group();
    handGroup.position.set(side * 0.132, -0.008, -0.012);

    // Palm wrapped over side grip
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.054), gloveMat);
    palm.rotation.z = side * 0.14;
    handGroup.add(palm);

    // Racing cuff stripe
    const cuffStripe = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 0.056), accentMat);
    cuffStripe.position.set(side * 0.016, -0.025, -0.032);
    cuffStripe.rotation.x = -0.35;
    handGroup.add(cuffStripe);

    // Thumb resting on front face of wheel
    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.01, 0.032, 4, 8),
      gloveMat
    );
    thumb.position.set(-side * 0.024, 0.026, -0.016);
    thumb.rotation.z = side * 0.85;
    handGroup.add(thumb);

    // Forearm receding back toward driver shoulders
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, 0.24, 6, 10),
      primaryMat
    );
    arm.position.set(side * 0.042, -0.052, -0.155);
    arm.rotation.x = Math.PI / 2 - 0.24;
    arm.rotation.z = -side * 0.16;
    handGroup.add(arm);

    wheelPivot.add(handGroup);
  });

  let smoothWheelAngle = 0;
  let lastUpdateSec = 0;

  const update = ({
    steerTarget,
    speedNorm,
    drsActive,
    inPit,
    dt,
    elapsed,
  }: {
    steerTarget: number;
    speedNorm: number;
    drsActive: boolean;
    inPit: boolean;
    dt: number;
    elapsed: number;
  }) => {
    const safeDt = Math.min(0.08, Math.max(0.001, dt));

    // Fast, crisp steering reaction with tiny authentic micro-corrections under load (never teleports)
    const microLoad = Math.min(1, Math.abs(steerTarget) * 1.4) * Math.min(1, speedNorm);
    const microCorr =
      (Math.sin(elapsed * 19.3) * 0.022 + Math.sin(elapsed * 31.7) * 0.012) * microLoad;
    const clampedSteer = THREE.MathUtils.clamp(steerTarget + microCorr, -1.05, 1.05);

    // Positive rotation.z rotates top of wheel clockwise on screen (driver right)
    const targetAngle = clampedSteer * 0.62;
    const alpha = 1 - Math.exp(-19 * safeDt);
    smoothWheelAngle += (targetAngle - smoothWheelAngle) * alpha;
    wheelPivot.rotation.z = smoothWheelAngle;

    // Update OLED dash at ~10 Hz so canvas upload overhead stays minimal
    if (elapsed - lastUpdateSec >= 0.095) {
      lastUpdateSec = elapsed;
      const speedKmh = inPit
        ? 78
        : THREE.MathUtils.clamp(speedNorm * 308 + (drsActive ? 16 : 0), 92, 342);
      const gear = inPit
        ? 2
        : Math.max(2, Math.min(8, Math.floor((speedKmh - 50) / 36) + 2));
      dash.update(speedKmh, gear, drsActive, inPit);
    }
  };

  const updateColors = (nextPrimary: string, nextAccent: string) => {
    primaryMat.color.set(nextPrimary);
    accentMat.color.set(nextAccent);
  };

  const dispose = () => {
    dash.texture.dispose();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => mat.dispose());
    });
  };

  return {
    root,
    eyeMount,
    update,
    updateColors,
    dispose,
  };
}
