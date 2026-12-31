import * as THREE from 'three';
import { getPitBoxTForSlot, PitLaneSpec } from './pitLanePath';
import {
  computeJackLiftAndPitch,
  PIT_TYRE_FIT_FRACTION,
  type PitPhase,
  type PitWheelId,
} from '../utils/pitStopPhysics';

export interface PitCrewCarState {
  id: string;
  inPit: boolean;
  pitPhase: PitPhase;
  pitProgress: number;
  pitBoxT: number;
  pitStopDurationSec: number;
  pitStopElapsedSec: number;
  pitFumbleWheel?: PitWheelId | null;
  tyreCompound: 'S' | 'M' | 'H' | 'W';
  teamColor: string;
}

export interface PitCrewSystem {
  group: THREE.Group;
  update: (cars: PitCrewCarState[], dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface WheelCrewCorner {
  wheelId: PitWheelId;
  sideSign: 1 | -1; // +1 = left (+X local), -1 = right (-X local)
  zBase: number;
  gunner: THREE.Group;
  gunBody: THREE.Group;
  sparkMesh: THREE.Mesh;
  carrier: THREE.Group;
  tyreRingMat: THREE.MeshStandardMaterial;
  baseGunnerX: number;
  baseCarrierX: number;
  baseCarrierZ: number;
  currentGunnerX: number;
  currentCarrierX: number;
  currentCarrierZ: number;
  phaseOffset: number;
}

interface BoxCrewRig {
  slot: number;
  boxT: number;
  root: THREE.Group;
  suitMat: THREE.MeshStandardMaterial;
  frontJackGroup: THREE.Group;
  frontJackArm: THREE.Group;
  rearJackGroup: THREE.Group;
  rearJackArm: THREE.Group;
  corners: WheelCrewCorner[];
  redBulbMat: THREE.MeshStandardMaterial;
  amberBulbMat: THREE.MeshStandardMaterial;
  greenBulbMat: THREE.MeshStandardMaterial;
  gantryBarMat: THREE.MeshStandardMaterial;
  currentFrontZ: number;
  currentFrontX: number;
  currentRearZ: number;
  lastTeamColor: string;
}

const TEAM_BOX_HEX = [
  0x06b6d4,
  0xef4444,
  0x00f7ff,
  0xf97316,
  0x10b981,
  0xeab308,
  0xa855f7,
  0xec4899,
  0xf8fafc,
  0x14b8a6,
];

const COMPOUND_STRIPE_HEX: Record<'S' | 'M' | 'H' | 'W', number> = {
  S: 0xef4444,
  M: 0xf59e0b,
  H: 0xe2e8f0,
  W: 0x0ea5e9,
};

function smooth01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function makeMechanicMesh(
  suitMat: THREE.MeshStandardMaterial,
  helmetMat: THREE.MeshStandardMaterial,
  visorMat: THREE.MeshStandardMaterial,
  bootMat: THREE.MeshStandardMaterial,
  shared: {
    torsoGeo: THREE.BufferGeometry;
    legGeo: THREE.BufferGeometry;
    helmetGeo: THREE.BufferGeometry;
    visorGeo: THREE.BufferGeometry;
    armGeo: THREE.BufferGeometry;
  }
): THREE.Group {
  const g = new THREE.Group();

  const legL = new THREE.Mesh(shared.legGeo, bootMat);
  legL.position.set(-0.085, 0.28, 0);
  const legR = new THREE.Mesh(shared.legGeo, bootMat);
  legR.position.set(0.085, 0.28, 0);

  const torso = new THREE.Mesh(shared.torsoGeo, suitMat);
  torso.position.set(0, 0.78, 0);
  torso.castShadow = false;

  const armL = new THREE.Mesh(shared.armGeo, suitMat);
  armL.position.set(-0.22, 0.85, 0.14);
  armL.rotation.x = Math.PI * 0.36;

  const armR = new THREE.Mesh(shared.armGeo, suitMat);
  armR.position.set(0.22, 0.85, 0.14);
  armR.rotation.x = Math.PI * 0.36;

  const helmet = new THREE.Mesh(shared.helmetGeo, helmetMat);
  helmet.position.set(0, 1.24, 0.04);

  const visor = new THREE.Mesh(shared.visorGeo, visorMat);
  visor.position.set(0, 1.24, 0.165);

  g.add(legL, legR, torso, armL, armR, helmet, visor);
  return g;
}

/**
 * Builds animated pit crews (front/rear jacks, 4 wheel gunners, 4 tyre carriers,
 * and overhead red/amber/green release light gantry) for all 10 team boxes on upgraded circuits.
 */
export function createPitCrewSystem(
  pitCurve: THREE.CatmullRomCurve3,
  pitAwaySign: 1 | -1,
  pitLaneSpec: PitLaneSpec
): PitCrewSystem {
  const group = new THREE.Group();
  group.name = 'animated_pit_crews';

  // Shared geometries for low memory and crisp performance
  const shared = {
    torsoGeo: new THREE.CylinderGeometry(0.16, 0.19, 0.56, 8),
    legGeo: new THREE.CylinderGeometry(0.065, 0.06, 0.54, 6),
    helmetGeo: new THREE.SphereGeometry(0.155, 10, 8),
    visorGeo: new THREE.BoxGeometry(0.2, 0.075, 0.06),
    armGeo: new THREE.CylinderGeometry(0.048, 0.042, 0.36, 6),
    gunGeo: new THREE.BoxGeometry(0.12, 0.14, 0.32),
    gunTipGeo: new THREE.CylinderGeometry(0.032, 0.04, 0.18, 6),
    sparkGeo: new THREE.OctahedronGeometry(0.09, 0),
    tyreGeo: new THREE.TorusGeometry(0.27, 0.115, 8, 16),
    tyreStripeGeo: new THREE.TorusGeometry(0.27, 0.026, 6, 16),
    rimGeo: new THREE.CylinderGeometry(0.18, 0.18, 0.14, 10),
    jackBaseGeo: new THREE.BoxGeometry(0.36, 0.08, 0.58),
    jackLeverGeo: new THREE.CylinderGeometry(0.026, 0.026, 1.05, 6),
    poleGeo: new THREE.CylinderGeometry(0.065, 0.085, 2.75, 8),
    crossArmGeo: new THREE.BoxGeometry(2.65, 0.09, 0.09),
    lightHousingGeo: new THREE.BoxGeometry(0.92, 0.32, 0.18),
    bulbGeo: new THREE.CircleGeometry(0.09, 12),
  };
  shared.gunTipGeo.rotateX(Math.PI / 2);
  shared.rimGeo.rotateX(Math.PI / 2);
  shared.jackLeverGeo.translate(0, 0.52, 0);

  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.65,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.9,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.3,
    metalness: 0.85,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.45,
    metalness: 0.72,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.55,
  });
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
  });

  const disposableMats: THREE.Material[] = [
    helmetMat,
    visorMat,
    bootMat,
    metalMat,
    darkMetalMat,
    gunMat,
    sparkMat,
    rubberMat,
    rimMat,
  ];

  // In boxPad local space (rotation.y = atan2(tan.x, tan.z)):
  // +Z = forward, +X = driver LEFT, -X = driver RIGHT, sright = -X
  // Garage side sits along pitAwaySign * sright -> local X sign = -pitAwaySign
  const garageLocalXSign: 1 | -1 = pitAwaySign === 1 ? -1 : 1;

  const boxRigs: BoxCrewRig[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let slot = 0; slot < 10; slot++) {
    const boxT = getPitBoxTForSlot(slot, pitLaneSpec);
    const sp = pitCurve.getPointAt(boxT);
    const stan = pitCurve.getTangentAt(boxT).normalize();
    const sright = new THREE.Vector3().crossVectors(stan, up).normalize();
    const boxCenter = sp.clone().addScaledVector(sright, pitAwaySign * pitLaneSpec.boxLateralOffset);
    const boxYaw = Math.atan2(stan.x, stan.z);

    const root = new THREE.Group();
    root.position.set(boxCenter.x, 0.088, boxCenter.z);
    root.rotation.y = boxYaw;

    const initialHex = TEAM_BOX_HEX[slot];
    const suitMat = new THREE.MeshStandardMaterial({
      color: initialHex,
      roughness: 0.55,
      metalness: 0.15,
    });
    disposableMats.push(suitMat);

    // Overhead release light gantry cantilevered from garage side into cockpit sightline
    const poleX = garageLocalXSign * 2.55;
    const gantryZ = 2.75;
    const pole = new THREE.Mesh(shared.poleGeo, darkMetalMat);
    pole.position.set(poleX, 1.375, gantryZ);
    root.add(pole);

    const crossArm = new THREE.Mesh(shared.crossArmGeo, darkMetalMat);
    crossArm.position.set(garageLocalXSign * 1.25, 2.52, gantryZ);
    root.add(crossArm);

    const lightHousing = new THREE.Mesh(shared.lightHousingGeo, darkMetalMat);
    lightHousing.position.set(0, 2.38, gantryZ);
    root.add(lightHousing);

    const gantryBarMat = new THREE.MeshStandardMaterial({
      color: initialHex,
      emissive: initialHex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    disposableMats.push(gantryBarMat);
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.2), gantryBarMat);
    topStrip.position.set(0, 2.54, gantryZ);
    root.add(topStrip);

    const redBulbMat = new THREE.MeshStandardMaterial({
      color: 0x3b0a0a,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    const amberBulbMat = new THREE.MeshStandardMaterial({
      color: 0x3a2606,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    const greenBulbMat = new THREE.MeshStandardMaterial({
      color: 0x06301b,
      emissive: 0x22c55e,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    disposableMats.push(redBulbMat, amberBulbMat, greenBulbMat);

    // Mount bulbs on BOTH sides (driver sees -Z face from cockpit; chase/broadcast sees +Z face too!)
    const bulbDefs: { x: number; mat: THREE.MeshStandardMaterial }[] = [
      { x: 0.25, mat: redBulbMat },
      { x: 0, mat: amberBulbMat },
      { x: -0.25, mat: greenBulbMat },
    ];
    bulbDefs.forEach(({ x, mat }) => {
      const bBack = new THREE.Mesh(shared.bulbGeo, mat);
      bBack.position.set(x, 2.38, gantryZ - 0.095);
      bBack.rotation.y = Math.PI;
      root.add(bBack);

      const bFront = new THREE.Mesh(shared.bulbGeo, mat);
      bFront.position.set(x, 2.38, gantryZ + 0.095);
      root.add(bFront);
    });

    // Front jack mechanic + rolling jack + lever arm
    const frontJackGroup = new THREE.Group();
    frontJackGroup.position.set(garageLocalXSign * 1.15, 0, 2.95);
    frontJackGroup.rotation.y = Math.PI; // Faces backward toward oncoming car nose
    const fMech = makeMechanicMesh(suitMat, helmetMat, visorMat, bootMat, shared);
    fMech.position.set(0, 0, -0.35);
    fMech.scale.setScalar(0.92);
    const fBase = new THREE.Mesh(shared.jackBaseGeo, metalMat);
    fBase.position.set(0, 0.04, 0.26);
    const frontJackArm = new THREE.Group();
    frontJackArm.position.set(0, 0.08, 0.1);
    const fLever = new THREE.Mesh(shared.jackLeverGeo, metalMat);
    fLever.rotation.x = -Math.PI * 0.22;
    frontJackArm.add(fLever);
    frontJackGroup.add(fMech, fBase, frontJackArm);
    root.add(frontJackGroup);

    // Rear jack mechanic + rolling jack + lever arm
    const rearJackGroup = new THREE.Group();
    rearJackGroup.position.set(0, 0, -2.95);
    const rMech = makeMechanicMesh(suitMat, helmetMat, visorMat, bootMat, shared);
    rMech.position.set(0, 0, -0.35);
    rMech.scale.setScalar(0.92);
    const rBase = new THREE.Mesh(shared.jackBaseGeo, metalMat);
    rBase.position.set(0, 0.04, 0.26);
    const rearJackArm = new THREE.Group();
    rearJackArm.position.set(0, 0.08, 0.1);
    const rLever = new THREE.Mesh(shared.jackLeverGeo, metalMat);
    rLever.rotation.x = -Math.PI * 0.22;
    rearJackArm.add(rLever);
    rearJackGroup.add(rMech, rBase, rearJackArm);
    root.add(rearJackGroup);

    // 4 wheel-gun mechanics + 4 tyre carriers (FL, FR, RL, RR)
    const cornerDefs: {
      wheelId: PitWheelId;
      sideSign: 1 | -1;
      zBase: number;
      phaseOffset: number;
    }[] = [
      { wheelId: 'FL', sideSign: 1, zBase: 1.42, phaseOffset: 0.0 },
      { wheelId: 'FR', sideSign: -1, zBase: 1.42, phaseOffset: 0.03 },
      { wheelId: 'RL', sideSign: 1, zBase: -1.38, phaseOffset: 0.05 },
      { wheelId: 'RR', sideSign: -1, zBase: -1.38, phaseOffset: 0.08 },
    ];

    const corners: WheelCrewCorner[] = cornerDefs.map((def) => {
      const baseGunnerX = def.sideSign * 1.98;
      const gunner = new THREE.Group();
      gunner.position.set(baseGunnerX, 0, def.zBase);
      gunner.rotation.y = def.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;

      const gMech = makeMechanicMesh(suitMat, helmetMat, visorMat, bootMat, shared);
      gMech.scale.set(0.94, 0.78, 0.94); // Low crouching pit pose
      gunner.add(gMech);

      const gunBody = new THREE.Group();
      gunBody.position.set(0, 0.52, 0.34);
      const gunMesh = new THREE.Mesh(shared.gunGeo, gunMat);
      const tipMesh = new THREE.Mesh(shared.gunTipGeo, metalMat);
      tipMesh.position.set(0, 0, 0.19);
      const sparkMesh = new THREE.Mesh(shared.sparkGeo, sparkMat);
      sparkMesh.position.set(0, 0, 0.3);
      sparkMesh.visible = false;
      gunBody.add(gunMesh, tipMesh, sparkMesh);
      gunner.add(gunBody);
      root.add(gunner);

      // Tyre carrier beside gunner holding a fresh tyre with compound sidewall ring
      const baseCarrierX = def.sideSign * 2.48;
      const baseCarrierZ = def.zBase + (def.zBase > 0 ? 0.52 : -0.52);
      const carrier = new THREE.Group();
      carrier.position.set(baseCarrierX, 0, baseCarrierZ);
      carrier.rotation.y = def.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;

      const cMech = makeMechanicMesh(suitMat, helmetMat, visorMat, bootMat, shared);
      cMech.scale.set(0.9, 0.88, 0.9);
      carrier.add(cMech);

      const tyreGroup = new THREE.Group();
      tyreGroup.position.set(0, 0.52, 0.36);
      const rubber = new THREE.Mesh(shared.tyreGeo, rubberMat);
      const tyreRingMat = new THREE.MeshStandardMaterial({
        color: COMPOUND_STRIPE_HEX.M,
        emissive: COMPOUND_STRIPE_HEX.M,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      disposableMats.push(tyreRingMat);
      const stripe = new THREE.Mesh(shared.tyreStripeGeo, tyreRingMat);
      stripe.position.set(0, 0, 0.085);
      const rim = new THREE.Mesh(shared.rimGeo, rimMat);
      tyreGroup.add(rubber, stripe, rim);
      carrier.add(tyreGroup);
      root.add(carrier);

      return {
        wheelId: def.wheelId,
        sideSign: def.sideSign,
        zBase: def.zBase,
        gunner,
        gunBody,
        sparkMesh,
        carrier,
        tyreRingMat,
        baseGunnerX,
        baseCarrierX,
        baseCarrierZ,
        currentGunnerX: baseGunnerX,
        currentCarrierX: baseCarrierX,
        currentCarrierZ: baseCarrierZ,
        phaseOffset: def.phaseOffset,
      };
    });

    group.add(root);

    boxRigs.push({
      slot,
      boxT,
      root,
      suitMat,
      frontJackGroup,
      frontJackArm,
      rearJackGroup,
      rearJackArm,
      corners,
      redBulbMat,
      amberBulbMat,
      greenBulbMat,
      gantryBarMat,
      currentFrontZ: 2.95,
      currentFrontX: garageLocalXSign * 1.15,
      currentRearZ: -2.95,
      lastTeamColor: '',
    });
  }

  const update = (cars: PitCrewCarState[], dt: number, elapsed: number) => {
    const dampK = 1 - Math.exp(-12 * Math.max(0.008, Math.min(0.1, dt)));

    for (let i = 0; i < boxRigs.length; i++) {
      const rig = boxRigs[i];

      // Find the highest-priority car associated with this pit box slot
      let activeCar: PitCrewCarState | null = null;
      let bestDist = Infinity;
      for (let j = 0; j < cars.length; j++) {
        const c = cars[j];
        if (!c.inPit) continue;
        const dBox = Math.abs(c.pitBoxT - rig.boxT);
        if (dBox > 0.032) continue;
        const distFromBox = Math.abs(c.pitProgress - rig.boxT);
        // Priority: stopped car in box, else nearest car approaching/leaving within 0.14
        if (c.pitPhase === 'stopped' || (distFromBox < 0.14 && distFromBox < bestDist)) {
          activeCar = c;
          bestDist = c.pitPhase === 'stopped' ? -1 : distFromBox;
        }
      }

      if (activeCar && activeCar.teamColor && activeCar.teamColor !== rig.lastTeamColor) {
        rig.lastTeamColor = activeCar.teamColor;
        rig.suitMat.color.set(activeCar.teamColor);
        rig.gantryBarMat.color.set(activeCar.teamColor);
        rig.gantryBarMat.emissive.set(activeCar.teamColor);
      }

      let targetFrontZ = 2.95;
      let targetFrontX = garageLocalXSign * 1.15;
      let targetRearZ = -2.95;
      let frontJackPitch = -Math.PI * 0.22;
      let rearJackPitch = -Math.PI * 0.22;

      let redOn = false;
      let amberOn = false;
      let greenOn = false;

      if (!activeCar) {
        // Standby idle
        for (let k = 0; k < rig.corners.length; k++) {
          const corner = rig.corners[k];
          corner.currentGunnerX += (corner.baseGunnerX - corner.currentGunnerX) * dampK;
          corner.currentCarrierX += (corner.baseCarrierX - corner.currentCarrierX) * dampK;
          corner.currentCarrierZ += (corner.baseCarrierZ - corner.currentCarrierZ) * dampK;
          corner.gunner.position.x = corner.currentGunnerX;
          corner.carrier.position.set(corner.currentCarrierX, 0, corner.currentCarrierZ);
          corner.gunBody.position.z = 0.34;
          corner.sparkMesh.visible = false;
        }
      } else if (activeCar.pitPhase === 'entering' || activeCar.pitPhase === 'braking') {
        // Car approaching: crews crouch ready, release gantry flashes amber STOP guidance
        amberOn = Math.sin(elapsed * 12) > -0.15;
        targetFrontX = 0;
        targetFrontZ = 2.75;
        targetRearZ = -2.55;
        const stripeHex = COMPOUND_STRIPE_HEX[activeCar.tyreCompound] ?? COMPOUND_STRIPE_HEX.M;
        for (let k = 0; k < rig.corners.length; k++) {
          const corner = rig.corners[k];
          corner.tyreRingMat.color.setHex(stripeHex);
          corner.tyreRingMat.emissive.setHex(stripeHex);
          const readyGunX = corner.sideSign * 1.56;
          corner.currentGunnerX += (readyGunX - corner.currentGunnerX) * dampK;
          corner.currentCarrierX += (corner.sideSign * 2.15 - corner.currentCarrierX) * dampK;
          corner.currentCarrierZ += (corner.baseCarrierZ - corner.currentCarrierZ) * dampK;
          corner.gunner.position.x = corner.currentGunnerX;
          corner.carrier.position.set(corner.currentCarrierX, 0, corner.currentCarrierZ);
          corner.gunBody.position.z = 0.36;
          corner.sparkMesh.visible = false;
        }
      } else if (activeCar.pitPhase === 'stopped') {
        const dur = Math.max(0.8, activeCar.pitStopDurationSec || 2.8);
        const t = Math.max(0, Math.min(dur, activeCar.pitStopElapsedSec || 0));
        const jack = computeJackLiftAndPitch('stopped', t, dur);

        // Front/rear jacks engage right under nose & diffuser, pushing lever down as car lifts
        targetFrontX = t > dur - 0.14 ? garageLocalXSign * 1.15 : 0;
        targetFrontZ = t > dur - 0.14 ? 2.82 : 2.38;
        targetRearZ = -2.14;
        frontJackPitch = -Math.PI * 0.22 - jack.frontLift * 0.42;
        rearJackPitch = -Math.PI * 0.22 - jack.rearLift * 0.42;

        // Release light gantry: RED during service, AMBER as front jack drops, GREEN right before release
        if (t >= dur - 0.1) {
          greenOn = true;
        } else if (t >= dur - 0.46) {
          amberOn = true;
        } else {
          redOn = true;
        }

        const normT = t / dur;
        const stripeHex = COMPOUND_STRIPE_HEX[activeCar.tyreCompound] ?? COMPOUND_STRIPE_HEX.M;

        for (let k = 0; k < rig.corners.length; k++) {
          const corner = rig.corners[k];
          const isFumbleCorner = activeCar.pitFumbleWheel === corner.wheelId;
          corner.tyreRingMat.color.setHex(stripeHex);
          corner.tyreRingMat.emissive.setHex(stripeHex);

          const off = corner.phaseOffset;
          const workEnd = isFumbleCorner ? 0.92 : 0.84;
          const activeLoosen = normT >= 0.06 + off && normT <= 0.34 + off;
          const activeSwap = normT >= 0.3 + off && normT <= PIT_TYRE_FIT_FRACTION + 0.12 + off;
          const activeTighten =
            normT >= PIT_TYRE_FIT_FRACTION + 0.04 + off && normT <= workEnd;

          const gunIn = activeLoosen || activeTighten || (isFumbleCorner && normT >= 0.45 && normT <= 0.94);
          const targetGunX = gunIn ? corner.sideSign * 1.28 : corner.sideSign * 1.62;
          const targetCarX = activeSwap ? corner.sideSign * 1.44 : corner.sideSign * 2.12;
          const targetCarZ = activeSwap ? corner.zBase : corner.baseCarrierZ;

          corner.currentGunnerX += (targetGunX - corner.currentGunnerX) * dampK;
          corner.currentCarrierX += (targetCarX - corner.currentCarrierX) * dampK;
          corner.currentCarrierZ += (targetCarZ - corner.currentCarrierZ) * dampK;
          corner.gunner.position.x = corner.currentGunnerX;
          corner.carrier.position.set(corner.currentCarrierX, 0, corner.currentCarrierZ);

          if (gunIn) {
            const vib = Math.sin(elapsed * (isFumbleCorner ? 68 : 54) + k * 2.1) * 0.032;
            corner.gunBody.position.z = 0.42 + vib;
            corner.sparkMesh.visible = Math.sin(elapsed * 42 + k) > (isFumbleCorner ? -0.35 : 0.45);
            const sScale = isFumbleCorner ? 1.55 : 0.9;
            corner.sparkMesh.scale.setScalar(sScale);
          } else {
            corner.gunBody.position.z = 0.34;
            corner.sparkMesh.visible = false;
          }
        }
      } else {
        // Exiting: bright GREEN release light while pulling out, crew steps back clear immediately
        greenOn = activeCar.pitProgress <= rig.boxT + 0.045;
        const clearAlpha = smooth01((activeCar.pitProgress - rig.boxT) / 0.03);
        targetFrontX = garageLocalXSign * (1.28 + clearAlpha * 0.2);
        targetFrontZ = 2.95;
        targetRearZ = -2.95;

        for (let k = 0; k < rig.corners.length; k++) {
          const corner = rig.corners[k];
          corner.currentGunnerX += (corner.baseGunnerX - corner.currentGunnerX) * dampK;
          corner.currentCarrierX += (corner.baseCarrierX - corner.currentCarrierX) * dampK;
          corner.currentCarrierZ += (corner.baseCarrierZ - corner.currentCarrierZ) * dampK;
          corner.gunner.position.x = corner.currentGunnerX;
          corner.carrier.position.set(corner.currentCarrierX, 0, corner.currentCarrierZ);
          corner.gunBody.position.z = 0.34;
          corner.sparkMesh.visible = false;
        }
      }

      rig.currentFrontX += (targetFrontX - rig.currentFrontX) * dampK;
      rig.currentFrontZ += (targetFrontZ - rig.currentFrontZ) * dampK;
      rig.currentRearZ += (targetRearZ - rig.currentRearZ) * dampK;
      rig.frontJackGroup.position.set(rig.currentFrontX, 0, rig.currentFrontZ);
      rig.rearJackGroup.position.set(0, 0, rig.currentRearZ);
      rig.frontJackArm.rotation.x = frontJackPitch;
      rig.rearJackArm.rotation.x = rearJackPitch;

      rig.redBulbMat.emissiveIntensity = redOn ? 2.8 : 0.08;
      rig.redBulbMat.color.setHex(redOn ? 0xff4d4d : 0x3b0a0a);
      rig.amberBulbMat.emissiveIntensity = amberOn ? 2.6 : 0.08;
      rig.amberBulbMat.color.setHex(amberOn ? 0xfbbf24 : 0x3a2606);
      rig.greenBulbMat.emissiveIntensity = greenOn ? 3.2 : 0.08;
      rig.greenBulbMat.color.setHex(greenOn ? 0x4ade80 : 0x06301b);
    }
  };

  const dispose = () => {
    Object.values(shared).forEach((geo) => geo.dispose());
    disposableMats.forEach((mat) => mat.dispose());
    group.clear();
  };

  return { group, update, dispose };
}
