import * as THREE from 'three';
import { DisciplineId } from '../types';
import {
  attachGlovedHands,
  CockpitViewRig,
  createCockpitDashTexture,
  createCockpitMaterials,
  disposeCockpitRoot,
} from './cockpitCommon';
import { buildGTCockpitRig } from './gtCockpitBuilder';
import { buildHypercarCockpitRig } from './hypercarCockpitBuilder';

export type { CockpitViewRig };

const F1_HIDDEN_EXTERIOR_NAMES: readonly string[] = [
  'ext_driver_helmet',
  'ext_steering_wheel',
  'ext_wheel_screen',
  'ext_halo_arch',
  'ext_halo_pillar',
];

/**
 * First-person open-wheel F1 cockpit rig (+Z forward, +Y up, +X driver left).
 * Includes sculpted halo + sleek central pillar, animated butterfly steering wheel
 * with OLED dash + shift LEDs, gloved hands/forearms attached to the wheel, cockpit
 * coaming pads, and left/right wing mirrors.
 */
export function buildF1CockpitRig(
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

  const mats = createCockpitMaterials(primaryHex, accentHex);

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
  const rimMesh = new THREE.Mesh(rimGeo, mats.alcantaraMat);
  root.add(rimMesh);

  // Inner monocoque cowl (covers gap below steering wheel so no sky leaks underneath)
  const dashCowl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.36), mats.matteTubMat);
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
    mats.carbonMat
  );
  root.add(haloArch);

  // Subtle painted top aero fairing strip on halo arch
  const haloTrim = new THREE.Mesh(
    new THREE.TubeGeometry(haloArchCurve, 28, 0.011, 8, false),
    mats.primaryMat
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
    mats.carbonMat
  );
  root.add(haloPillar);

  // 3. Wing Mirrors (left & right with reflective mirror glass + aero stalk)
  [-1, 1].forEach((side) => {
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.49, 0.675, 0.48);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.045), mats.carbonMat);
    stalk.position.set(-side * 0.1, -0.02, -0.01);
    stalk.rotation.z = side * 0.18;
    mirrorGroup.add(stalk);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.072, 0.075), mats.primaryMat);
    housing.rotation.y = -side * 0.24;
    mirrorGroup.add(housing);

    const housingCap = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.018, 0.076), mats.carbonMat);
    housingCap.position.y = 0.032;
    housingCap.rotation.y = -side * 0.24;
    mirrorGroup.add(housingCap);

    // Reflective glass facing the driver (-Z local inside car)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.132, 0.056), mats.mirrorGlassMat);
    glass.position.set(0, 0, -0.039);
    glass.rotation.y = Math.PI - side * 0.24;
    mirrorGroup.add(glass);

    root.add(mirrorGroup);
  });

  // 4. Steering Column + Animated Butterfly Steering Wheel + Gloved Hands
  const columnMount = new THREE.Group();
  columnMount.position.set(0, 0.595, 0.415);
  columnMount.rotation.x = -0.26;
  root.add(columnMount);

  const columnShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.032, 0.18, 12),
    mats.carbonMat
  );
  columnShaft.rotation.x = Math.PI / 2;
  columnShaft.position.z = 0.095;
  columnMount.add(columnShaft);

  const wheelPivot = new THREE.Group();
  wheelPivot.name = 'f1_cockpit_steering_pivot';
  columnMount.add(wheelPivot);

  // Main butterfly carbon plate
  const wheelPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.118, 0.022), mats.carbonMat);
  wheelPivot.add(wheelPlate);

  // Sculpted upper bridge & lower chin
  const wheelTopBridge = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.028, 0.026), mats.carbonMat);
  wheelTopBridge.position.set(0, 0.068, 0);
  wheelPivot.add(wheelTopBridge);

  const wheelBottomBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.022, 0.024),
    mats.carbonMat
  );
  wheelBottomBridge.position.set(0, -0.064, 0);
  wheelPivot.add(wheelBottomBridge);

  // Alcantara side grips & paddles
  [-1, 1].forEach((side) => {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.021, 0.125, 10),
      mats.alcantaraMat
    );
    grip.position.set(side * 0.128, -0.005, -0.002);
    grip.rotation.z = side * 0.14;
    wheelPivot.add(grip);

    const gripHighlight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.03), mats.accentMat);
    gripHighlight.position.set(side * 0.105, 0.04, -0.01);
    wheelPivot.add(gripHighlight);

    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.008), mats.carbonMat);
    paddle.position.set(side * 0.088, 0.012, 0.022);
    wheelPivot.add(paddle);
  });

  // Live OLED Telemetry Display facing driver (-Z)
  const dash = createCockpitDashTexture({
    accentColor: '#38bdf8',
    badgeText: 'DRS',
    footerText: 'OPT LAP · TELEMETRY LIVE',
    topSpeed: 324,
    maxGear: 8,
  });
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

  attachGlovedHands(wheelPivot, 0.132, -0.008, mats, 0.24);

  let smoothWheelAngle = 0;
  let lastUpdateSec = 0;

  const update: CockpitViewRig['update'] = ({
    steerTarget,
    speedNorm,
    drsActive,
    inPit,
    dt,
    elapsed,
  }) => {
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    const microLoad = Math.min(1, Math.abs(steerTarget) * 1.4) * Math.min(1, speedNorm);
    const microCorr =
      (Math.sin(elapsed * 19.3) * 0.022 + Math.sin(elapsed * 31.7) * 0.012) * microLoad;
    const clampedSteer = THREE.MathUtils.clamp(steerTarget + microCorr, -1.05, 1.05);

    const targetAngle = clampedSteer * 0.62;
    const alpha = 1 - Math.exp(-19 * safeDt);
    smoothWheelAngle += (targetAngle - smoothWheelAngle) * alpha;
    wheelPivot.rotation.z = smoothWheelAngle;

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
    mats.primaryMat.color.set(nextPrimary);
    mats.accentMat.color.set(nextAccent);
  };

  const dispose = () => {
    disposeCockpitRoot(root, [dash.texture]);
  };

  return {
    discipline: 'monoplazas',
    fov: 62,
    hiddenExteriorNames: F1_HIDDEN_EXTERIOR_NAMES,
    root,
    eyeMount,
    update,
    updateColors,
    dispose,
  };
}

/** Backwards-compatible alias for the F1 open-wheel cockpit rig. */
export const buildCockpitViewRig = buildF1CockpitRig;

/** Builds the dedicated, unobstructed first-person cockpit rig matching a car class. */
export function createCockpitRigForDiscipline(
  discipline: DisciplineId,
  primaryHex: string,
  accentHex: string
): CockpitViewRig {
  if (discipline === 'gt') {
    return buildGTCockpitRig(primaryHex, accentHex);
  }
  if (discipline === 'resistencia') {
    return buildHypercarCockpitRig(primaryHex, accentHex);
  }
  return buildF1CockpitRig(primaryHex, accentHex);
}
