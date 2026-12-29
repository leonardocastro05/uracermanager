import * as THREE from 'three';
import {
  attachGlovedHands,
  CockpitViewRig,
  createCockpitDashTexture,
  createCockpitMaterials,
  disposeCockpitRoot,
} from './cockpitCommon';

const GT_HIDDEN_EXTERIOR_NAMES: readonly string[] = [
  'ext_gt_body',
  'ext_gt_windshield',
  'ext_gt_rearglass',
  'ext_gt_roofscoop',
  'ext_gt_hoodvent',
];

/**
 * Dedicated first-person LHD GT / Touring race cockpit (+Z forward, +Y up, +X driver left).
 * Engineered to give a wide, completely unobstructed forward view over the sloping hood
 * framed by thin angled A-pillars, sunstrip banner, steel rollcage, center rear-view mirror,
 * glowing button box, side wing mirrors, and a D-shaped GT3 wheel with 12 o'clock marker.
 */
export function buildGTCockpitRig(
  primaryHex: string,
  accentHex: string
): CockpitViewRig {
  const root = new THREE.Group();
  root.name = 'gt_cockpit_fp_rig';

  // Left-hand-drive eye position (driver left = +X in car space), looking down +Z
  const eyeMount = new THREE.Group();
  eyeMount.name = 'gt_cockpit_eye_mount';
  eyeMount.position.set(0.28, 1.02, 0.14);
  eyeMount.rotation.y = Math.PI;
  root.add(eyeMount);

  const mats = createCockpitMaterials(primaryHex, accentHex);
  const centerMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.1,
  });

  // 1. Sloping painted front hood visible ahead (below eye sightline) + recessed carbon vent
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 1.38), mats.primaryMat);
  hood.position.set(0, 0.695, 1.44);
  hood.rotation.x = 0.155;
  root.add(hood);

  // Subtle raised hood center creases / fender shoulders for spatial depth
  [-0.64, 0.64].forEach((fx) => {
    const fenderShoulder = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.09, 1.34),
      mats.primaryMat
    );
    fenderShoulder.position.set(fx, 0.725, 1.42);
    fenderShoulder.rotation.x = 0.145;
    root.add(fenderShoulder);
  });

  // Carbon extractor vent recessed into hood
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.48), mats.carbonMat);
  hoodVent.position.set(0, 0.715, 1.48);
  hoodVent.rotation.x = 0.155;
  root.add(hoodVent);

  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.015, 0.04), mats.matteTubMat);
    slat.position.set(0, 0.735 - i * 0.016, 1.36 + i * 0.11);
    slat.rotation.x = 0.25;
    root.add(slat);
  }

  // Team racing center stripe down hood
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 1.24), mats.accentMat);
  hoodStripe.position.set(0, 0.728, 1.48);
  hoodStripe.rotation.x = 0.155;
  root.add(hoodStripe);

  // 2. Wide anti-glare Alcantara dash cowl + lower floor & door sills (seal lower frame cleanly)
  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.1, 0.46), mats.alcantaraMat);
  dashTop.position.set(0, 0.77, 0.66);
  dashTop.rotation.x = 0.08;
  root.add(dashTop);

  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.38), mats.matteTubMat);
  dashBody.position.set(0, 0.62, 0.62);
  root.add(dashBody);

  const floorPlate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 1.1), mats.matteTubMat);
  floorPlate.position.set(0, 0.42, 0.32);
  root.add(floorPlate);

  // Side door sills / lower inner panels
  [-0.75, 0.75].forEach((sx) => {
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 1.08), mats.carbonMat);
    doorPanel.position.set(sx, 0.62, 0.28);
    root.add(doorPanel);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.92), mats.accentMat);
    doorTrim.position.set(sx - Math.sign(sx) * 0.04, 0.77, 0.28);
    root.add(doorTrim);
  });

  // 3. Thin angled A-pillars + top windshield header sunstrip banner
  [-1, 1].forEach((side) => {
    const pillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.79, 0.76),
      new THREE.Vector3(side * 0.67, 1.04, 0.56),
      new THREE.Vector3(side * 0.61, 1.27, 0.34),
    ]);
    const pillar = new THREE.Mesh(
      new THREE.TubeGeometry(pillarCurve, 12, 0.026, 8, false),
      mats.carbonMat
    );
    root.add(pillar);

    // Inner steel rollcage A-pillar tube tucked neatly along frame
    const cageCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.66, 0.78, 0.71),
      new THREE.Vector3(side * 0.62, 1.02, 0.52),
      new THREE.Vector3(side * 0.57, 1.23, 0.31),
    ]);
    const cagePillar = new THREE.Mesh(
      new THREE.TubeGeometry(cageCurve, 10, 0.017, 8, false),
      mats.rollCageMat
    );
    root.add(cagePillar);

    // Roof longitudinal rail receding past driver's head
    const roofRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.9, 8),
      mats.rollCageMat
    );
    roofRail.rotation.x = Math.PI / 2;
    roofRail.position.set(side * 0.57, 1.23, -0.14);
    root.add(roofRail);
  });

  // Windshield upper sunstrip banner (high above horizon, authentic touring/GT3 silhouette)
  const sunstrip = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.11, 0.08), mats.primaryMat);
  sunstrip.position.set(0, 1.27, 0.34);
  sunstrip.rotation.x = 0.52;
  root.add(sunstrip);

  const sunstripEdge = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.022, 0.086), mats.accentMat);
  sunstripEdge.position.set(0, 1.22, 0.37);
  sunstripEdge.rotation.x = 0.52;
  root.add(sunstripEdge);

  // Upper rollcage cross bar
  const cageCross = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 1.16, 8),
    mats.rollCageMat
  );
  cageCross.rotation.z = Math.PI / 2;
  cageCross.position.set(0, 1.23, 0.31);
  root.add(cageCross);

  // Slim passenger-side diagonal rollcage bar far from driver's view
  const diagCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.66, 0.64, 0.54),
    new THREE.Vector3(-0.66, 0.78, 0.06),
  ]);
  const diagBar = new THREE.Mesh(
    new THREE.TubeGeometry(diagCurve, 6, 0.015, 8, false),
    mats.rollCageMat
  );
  root.add(diagBar);

  // 4. Resting diagonal windshield wiper at bottom base (classic GT3 detail)
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.36, 0.012), mats.matteTubMat);
  wiperArm.position.set(-0.08, 0.89, 0.77);
  wiperArm.rotation.x = 0.64;
  wiperArm.rotation.z = 0.28;
  root.add(wiperArm);

  // 5. Center rear-view mirror mounted high beneath sunstrip (never blocks horizon)
  const centerMirrorMount = new THREE.Group();
  centerMirrorMount.position.set(0, 1.16, 0.41);
  const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.022), mats.carbonMat);
  mirrorStem.position.set(0, 0.045, -0.01);
  centerMirrorMount.add(mirrorStem);
  const mirrorBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.068, 0.036), mats.carbonMat);
  centerMirrorMount.add(mirrorBody);
  const centerMirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.052),
    mats.mirrorGlassMat
  );
  centerMirrorGlass.position.set(0, 0, -0.02);
  centerMirrorGlass.rotation.y = Math.PI;
  centerMirrorMount.add(centerMirrorGlass);
  root.add(centerMirrorMount);

  // 6. Left & right outer GT door mirrors with reflective glass
  [-1, 1].forEach((side) => {
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.86, 0.89, 0.64);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.048), mats.carbonMat);
    stalk.position.set(-side * 0.08, -0.025, 0);
    stalk.rotation.z = side * 0.22;
    mirrorGroup.add(stalk);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.088), mats.primaryMat);
    housing.rotation.y = -side * 0.26;
    mirrorGroup.add(housing);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.148, 0.082), mats.mirrorGlassMat);
    glass.position.set(0, 0, -0.046);
    glass.rotation.y = Math.PI - side * 0.26;
    mirrorGroup.add(glass);

    root.add(mirrorGroup);
  });

  // 7. Center-console angled glowing button box (to driver's right, -X relative to LHD seat)
  const buttonBox = new THREE.Group();
  buttonBox.position.set(-0.08, 0.72, 0.5);
  buttonBox.rotation.y = 0.34;
  buttonBox.rotation.x = -0.22;
  const boxPlate = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.05), mats.carbonMat);
  buttonBox.add(boxPlate);

  const btnColors = [0xef4444, 0x22c55e, 0xfacc15, 0x38bdf8, 0xf97316, 0xe2e8f0];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const c = btnColors[(row * 3 + col) % btnColors.length];
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10),
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        })
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(-0.052 + col * 0.052, 0.028 - row * 0.048, -0.028);
      buttonBox.add(btn);
    }
  }
  root.add(buttonBox);

  // 8. Steering Column + D-shaped GT3 Wheel + 12 o'clock centering stripe + OLED dash + Hands
  const columnMount = new THREE.Group();
  columnMount.position.set(0.28, 0.82, 0.455);
  columnMount.rotation.x = -0.22;
  root.add(columnMount);

  const columnShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.036, 0.22, 12),
    mats.carbonMat
  );
  columnShaft.rotation.x = Math.PI / 2;
  columnShaft.position.z = 0.115;
  columnMount.add(columnShaft);

  // Fixed dash-mounted digital telemetry pod peeking right behind the wheel top
  const dash = createCockpitDashTexture({
    accentColor: '#facc15',
    badgeText: 'TC',
    footerText: 'GT3 · ABS 4 · MAP 1',
    topSpeed: 288,
    maxGear: 6,
  });
  const dashPod = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.088, 0.024), mats.carbonMat);
  dashPod.position.set(0, 0.072, 0.085);
  columnMount.add(dashPod);

  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.072),
    new THREE.MeshBasicMaterial({ map: dash.texture })
  );
  dashScreen.position.set(0, 0.072, 0.071);
  dashScreen.rotation.y = Math.PI;
  columnMount.add(dashScreen);

  const wheelPivot = new THREE.Group();
  wheelPivot.name = 'gt_cockpit_steering_pivot';
  columnMount.add(wheelPivot);

  // D-shaped GT3 rim (upper rounded arc + flat bottom bar)
  const rimArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.132, 0.017, 10, 28, Math.PI * 1.48),
    mats.alcantaraMat
  );
  rimArc.rotation.z = -Math.PI * 0.24;
  wheelPivot.add(rimArc);

  const rimFlatBottom = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.03, 0.032),
    mats.alcantaraMat
  );
  rimFlatBottom.position.set(0, -0.095, 0);
  wheelPivot.add(rimFlatBottom);

  // Signature yellow 12 o'clock center stripe
  const centerStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.028, 12),
    centerMarkerMat
  );
  centerStripe.rotation.z = Math.PI / 2;
  centerStripe.position.set(0, 0.132, 0);
  wheelPivot.add(centerStripe);

  // Central carbon spoke hub
  const hubPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.068, 0.02), mats.carbonMat);
  hubPlate.position.set(0, -0.008, 0);
  wheelPivot.add(hubPlate);

  const spokeDown = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.075, 0.018), mats.carbonMat);
  spokeDown.position.set(0, -0.056, 0);
  wheelPivot.add(spokeDown);

  // Wheel thumb rotary dials & rear aluminum paddles
  [-0.062, 0.062].forEach((rx) => {
    const thumbDial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10),
      mats.accentMat
    );
    thumbDial.rotation.x = Math.PI / 2;
    thumbDial.position.set(rx, -0.008, -0.014);
    wheelPivot.add(thumbDial);

    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.06, 0.008), mats.rollCageMat);
    paddle.position.set(Math.sign(rx) * 0.095, 0.006, 0.022);
    wheelPivot.add(paddle);
  });

  attachGlovedHands(wheelPivot, 0.132, -0.01, mats, 0.23);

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
    const microLoad = Math.min(1, Math.abs(steerTarget) * 1.3) * Math.min(1, speedNorm);
    const microCorr =
      (Math.sin(elapsed * 16.7) * 0.02 + Math.sin(elapsed * 29.1) * 0.01) * microLoad;
    const clampedSteer = THREE.MathUtils.clamp(steerTarget + microCorr, -1.05, 1.05);

    const targetAngle = clampedSteer * 0.68;
    const alpha = 1 - Math.exp(-18 * safeDt);
    smoothWheelAngle += (targetAngle - smoothWheelAngle) * alpha;
    wheelPivot.rotation.z = smoothWheelAngle;

    if (elapsed - lastUpdateSec >= 0.095) {
      lastUpdateSec = elapsed;
      const speedKmh = inPit
        ? 60
        : THREE.MathUtils.clamp(speedNorm * 268 + (drsActive ? 12 : 0), 74, 294);
      const gear = inPit
        ? 1
        : Math.max(2, Math.min(6, Math.floor((speedKmh - 42) / 40) + 2));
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
    discipline: 'gt',
    fov: 64,
    hiddenExteriorNames: GT_HIDDEN_EXTERIOR_NAMES,
    root,
    eyeMount,
    update,
    updateColors,
    dispose,
  };
}
