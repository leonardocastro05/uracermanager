import * as THREE from 'three';
import {
  attachGlovedHands,
  CockpitViewRig,
  createCockpitDashTexture,
  createCockpitMaterials,
  disposeCockpitRoot,
} from './cockpitCommon';

const HYPERCAR_HIDDEN_EXTERIOR_NAMES: readonly string[] = [
  'ext_hyp_tub',
  'ext_hyp_noseaccent',
  'ext_hyp_canopy',
  'ext_hyp_rib',
  'ext_hyp_roofscoop',
  'ext_hyp_roofinlet',
  'ext_hyp_mirror',
];

/**
 * Dedicated first-person Hypercar / LMP prototype cockpit (+Z forward, +Y up, +X driver left).
 * Preserves the signature Le Mans sightline: low plunging nosecone with team stripe flanked
 * by twin raised front fenders, sweeping teardrop canopy arch, razor-slim center wiper/brace,
 * compact endurance dash with hybrid ERS deployment LEDs, aero wing mirrors, and a wide
 * rectangular prototype steering wheel with HYP/ERS OLED telemetry.
 */
export function buildHypercarCockpitRig(
  primaryHex: string,
  accentHex: string
): CockpitViewRig {
  const root = new THREE.Group();
  root.name = 'hypercar_cockpit_fp_rig';

  // Low center-left prototype seating position (+X = left)
  const eyeMount = new THREE.Group();
  eyeMount.name = 'hypercar_cockpit_eye_mount';
  eyeMount.position.set(0.14, 0.905, 0.16);
  eyeMount.rotation.y = Math.PI;
  root.add(eyeMount);

  const mats = createCockpitMaterials(primaryHex, accentHex);

  // 1. Plunging low prototype center nosecone + bold team racing stripe (clean view down track)
  const noseMain = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 1.66), mats.primaryMat);
  noseMain.position.set(0, 0.44, 1.44);
  noseMain.rotation.x = 0.21;
  root.add(noseMain);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.42), mats.carbonMat);
  noseTip.position.set(0, 0.28, 2.28);
  noseTip.rotation.x = 0.18;
  root.add(noseTip);

  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 1.56), mats.accentMat);
  noseStripe.position.set(0, 0.48, 1.46);
  noseStripe.rotation.x = 0.21;
  root.add(noseStripe);

  // Inner curved shoulder panels bridging center tub cleanly to the twin exterior front fenders
  [-1, 1].forEach((side) => {
    const innerShoulder = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.1, 1.38),
      mats.carbonMat
    );
    innerShoulder.position.set(side * 0.49, 0.56, 1.24);
    innerShoulder.rotation.z = side * 0.24;
    innerShoulder.rotation.x = 0.12;
    root.add(innerShoulder);

    // Inner painted fender trim nestled inside the exterior raised wheel pods (no crown z-fight)
    const fenderCrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, 0.9),
      mats.primaryMat
    );
    fenderCrest.position.set(side * 0.51, 0.66, 1.36);
    fenderCrest.rotation.z = side * 0.18;
    fenderCrest.rotation.x = 0.09;
    root.add(fenderCrest);

    // Side carbon cockpit tub cheeks sealing lower peripheral view
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 1.05), mats.carbonMat);
    sideWall.position.set(side * 0.5, 0.58, 0.24);
    root.add(sideWall);
  });

  // Floor & front bulkhead beneath dash
  const floorPlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 1.0), mats.matteTubMat);
  floorPlate.position.set(0, 0.36, 0.32);
  root.add(floorPlate);

  // 2. Compact curved carbon endurance dash cowl + hybrid ERS LED status strip
  const dashCowl = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.11, 0.36), mats.alcantaraMat);
  dashCowl.position.set(0, 0.64, 0.62);
  dashCowl.rotation.x = 0.12;
  root.add(dashCowl);

  const dashBulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.26), mats.matteTubMat);
  dashBulkhead.position.set(0, 0.5, 0.62);
  root.add(dashBulkhead);

  // Hybrid ERS deployment LED indicator strip along top right edge of dash
  const ledColors = [0x10b981, 0x10b981, 0x38bdf8, 0x38bdf8, 0xfacc15, 0xef4444];
  const ersLedMats: THREE.MeshStandardMaterial[] = [];
  ledColors.forEach((col, i) => {
    const m = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    ersLedMats.push(m);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.014), m);
    led.position.set(-0.2 + i * 0.036, 0.704, 0.54);
    root.add(led);
  });

  // Small right-side endurance radar/rear-view screen embedded in dash wing
  const radarFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.072, 0.018), mats.carbonMat);
  radarFrame.position.set(-0.22, 0.735, 0.545);
  radarFrame.rotation.y = 0.28;
  root.add(radarFrame);

  const radarGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.056), mats.mirrorGlassMat);
  radarGlass.position.set(-0.22, 0.735, 0.534);
  radarGlass.rotation.y = Math.PI + 0.28;
  root.add(radarGlass);

  // 3. Sweeping teardrop LMP canopy arch + dark upper roof brow + razor-slim center brace/wiper
  const canopyArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.65, 0.56),
    new THREE.Vector3(-0.46, 0.91, 0.44),
    new THREE.Vector3(-0.34, 1.075, 0.34),
    new THREE.Vector3(0, 1.11, 0.32),
    new THREE.Vector3(0.34, 1.075, 0.34),
    new THREE.Vector3(0.46, 0.91, 0.44),
    new THREE.Vector3(0.48, 0.65, 0.56),
  ]);
  const canopyArch = new THREE.Mesh(
    new THREE.TubeGeometry(canopyArchCurve, 34, 0.022, 10, false),
    mats.carbonMat
  );
  root.add(canopyArch);

  // Subtle dark roof brow strip at very top of teardrop windscreen
  const roofBrow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.12), mats.primaryMat);
  roofBrow.position.set(0, 1.115, 0.32);
  roofBrow.rotation.x = 0.22;
  root.add(roofBrow);

  // Razor-slim center windshield brace / parked endurance wiper (minimal obstruction)
  const centerRibCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.68, 0.76),
    new THREE.Vector3(0, 0.92, 0.58),
    new THREE.Vector3(0, 1.105, 0.35),
  ]);
  const centerRib = new THREE.Mesh(
    new THREE.TubeGeometry(centerRibCurve, 12, 0.0085, 8, false),
    mats.carbonMat
  );
  root.add(centerRib);

  // 4. Side aero wing mirrors mounted on carbon stalks with reflective glass
  [-1, 1].forEach((side) => {
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.65, 0.805, 0.56);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.052), mats.carbonMat);
    stalk.position.set(-side * 0.09, -0.028, -0.01);
    stalk.rotation.z = side * 0.24;
    mirrorGroup.add(stalk);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.088, 0.11), mats.primaryMat);
    housing.rotation.y = -side * 0.22;
    mirrorGroup.add(housing);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.07), mats.mirrorGlassMat);
    glass.position.set(0, 0, -0.057);
    glass.rotation.y = Math.PI - side * 0.22;
    mirrorGroup.add(glass);

    root.add(mirrorGroup);
  });

  // 5. Steering Column + Wide Rectangular Endurance Prototype Wheel + HYP/ERS OLED + Hands
  const columnMount = new THREE.Group();
  columnMount.position.set(0.14, 0.715, 0.45);
  columnMount.rotation.x = -0.24;
  root.add(columnMount);

  const columnShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.033, 0.2, 12),
    mats.carbonMat
  );
  columnShaft.rotation.x = Math.PI / 2;
  columnShaft.position.z = 0.105;
  columnMount.add(columnShaft);

  const wheelPivot = new THREE.Group();
  wheelPivot.name = 'hypercar_cockpit_steering_pivot';
  columnMount.add(wheelPivot);

  // Wide rectangular carbon prototype body
  const wheelPlate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.132, 0.022), mats.carbonMat);
  wheelPivot.add(wheelPlate);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.026), mats.carbonMat);
  topBar.position.set(0, 0.068, 0);
  wheelPivot.add(topBar);

  const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.024), mats.carbonMat);
  bottomBar.position.set(0, -0.068, 0);
  wheelPivot.add(bottomBar);

  // Sculpted side grips, accent tabs & endurance paddles
  [-1, 1].forEach((side) => {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.021, 0.136, 10),
      mats.alcantaraMat
    );
    grip.position.set(side * 0.138, 0, -0.002);
    grip.rotation.z = side * 0.08;
    wheelPivot.add(grip);

    const thumbAccent = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.038, 0.03), mats.accentMat);
    thumbAccent.position.set(side * 0.114, 0.044, -0.01);
    wheelPivot.add(thumbAccent);

    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.028, 0.008), mats.carbonMat);
    paddle.position.set(side * 0.095, 0.014, 0.022);
    wheelPivot.add(paddle);
  });

  // Live HYP / ERS OLED Telemetry Screen facing driver (-Z)
  const dash = createCockpitDashTexture({
    accentColor: '#34d399',
    badgeText: 'ERS',
    footerText: 'HYP · SOC 84% · SPLIT 2',
    topSpeed: 334,
    maxGear: 7,
  });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.136, 0.068),
    new THREE.MeshBasicMaterial({ map: dash.texture })
  );
  screen.position.set(0, 0.015, -0.013);
  screen.rotation.y = Math.PI;
  wheelPivot.add(screen);

  // Rotary dials for hybrid regen / traction / brake bias / diff
  const dialColors = [0x10b981, 0x38bdf8, 0xfacc15, 0xef4444, 0xa855f7];
  [-0.072, -0.036, 0, 0.036, 0.072].forEach((dx, i) => {
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.015, 10),
      new THREE.MeshStandardMaterial({
        color: dialColors[i],
        roughness: 0.34,
        metalness: 0.45,
      })
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, -0.042, -0.014);
    wheelPivot.add(dial);
  });

  attachGlovedHands(wheelPivot, 0.142, -0.006, mats, 0.24);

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
      (Math.sin(elapsed * 18.4) * 0.021 + Math.sin(elapsed * 30.5) * 0.011) * microLoad;
    const clampedSteer = THREE.MathUtils.clamp(steerTarget + microCorr, -1.05, 1.05);

    const targetAngle = clampedSteer * 0.64;
    const alpha = 1 - Math.exp(-19 * safeDt);
    smoothWheelAngle += (targetAngle - smoothWheelAngle) * alpha;
    wheelPivot.rotation.z = smoothWheelAngle;

    // Pulse hybrid ERS dash LEDs proportionally with speed/boost
    const activeCount = inPit
      ? 1
      : Math.max(1, Math.min(ersLedMats.length, Math.round(speedNorm * 4.8 + (drsActive ? 1.5 : 0))));
    for (let i = 0; i < ersLedMats.length; i++) {
      ersLedMats[i].emissiveIntensity = i < activeCount ? 1.15 : 0.08;
    }

    if (elapsed - lastUpdateSec >= 0.095) {
      lastUpdateSec = elapsed;
      const speedKmh = inPit
        ? 60
        : THREE.MathUtils.clamp(speedNorm * 314 + (drsActive ? 18 : 0), 86, 344);
      const gear = inPit
        ? 1
        : Math.max(2, Math.min(7, Math.floor((speedKmh - 48) / 42) + 2));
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
    discipline: 'resistencia',
    fov: 66,
    hiddenExteriorNames: HYPERCAR_HIDDEN_EXTERIOR_NAMES,
    root,
    eyeMount,
    update,
    updateColors,
    dispose,
  };
}
