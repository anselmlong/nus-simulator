import * as THREE from 'three';
import type { CharacterAnimState, CharacterRig, PlayerAppearance } from '../types';

const NUS_BLUE = 0x003d7c;
const NUS_ORANGE = 0xef7c00;

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function makeMat(
  color: THREE.ColorRepresentation,
  roughness = 0.78,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Creates a stylized low-poly NUS student (~1.72m tall, facing +Z)
 * with customizable appearance, campus bike, hang glider, and rain umbrella.
 */
export function createCharacterMesh(initialAppearance: PlayerAppearance): CharacterRig {
  const root = new THREE.Group();
  root.name = 'CharacterRoot';

  // Shared mutable materials updated by setAppearance()
  const skinMat = makeMat(initialAppearance.skin, 0.72, 0.02);
  const hairMat = makeMat(initialAppearance.hair, 0.85, 0.02);
  const topMat = makeMat(initialAppearance.top, 0.82, 0.02);
  const topAccentMat = makeMat(initialAppearance.top, 0.82, 0.02);
  const pantsMat = makeMat(initialAppearance.pants, 0.88, 0.02);
  const shoeMat = makeMat(initialAppearance.shoes, 0.65, 0.05);
  const backpackMat = makeMat(initialAppearance.backpack, 0.84, 0.03);
  const backpackPocketMat = makeMat(initialAppearance.backpack, 0.86, 0.03);

  // Static accent materials
  const whiteMat = makeMat(0xf5f5f2, 0.6, 0.02);
  const darkMat = makeMat(0x1a1c22, 0.55, 0.08);
  const eyeWhiteMat = makeMat(0xffffff, 0.3, 0.0);
  const blushMat = makeMat(0xe58e88, 0.85, 0.0);
  const lanyardMat = makeMat(NUS_BLUE, 0.6, 0.05);
  const cardMat = makeMat(0xfaf8f2, 0.4, 0.02);
  const bottleMat = makeMat(0x5ec6e8, 0.25, 0.1);
  const orangeMat = makeMat(NUS_ORANGE, 0.45, 0.15);
  const blueMetalMat = makeMat(NUS_BLUE, 0.38, 0.35);
  const chromeMat = makeMat(0xd4dce6, 0.25, 0.78);
  const rubberMat = makeMat(0x22252b, 0.92, 0.02);
  const goldMat = makeMat(0xf2b705, 0.35, 0.5);

  const syncAccentShades = (app: PlayerAppearance) => {
    const topCol = new THREE.Color(app.top);
    topAccentMat.color.copy(topCol).multiplyScalar(0.8);
    const bpCol = new THREE.Color(app.backpack);
    backpackPocketMat.color.copy(bpCol).multiplyScalar(0.78);
  };
  syncAccentShades(initialAppearance);

  // =========================================================================
  // UPPER BODY (hip pivot at y = 0.78)
  // =========================================================================
  const body = new THREE.Group();
  body.position.set(0, 0.78, 0);
  root.add(body);

  // Pelvis / waist band
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), pantsMat);
  pelvis.position.set(0, 0.02, 0);
  body.add(pelvis);

  // Main torso (slightly tapered chest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.165, 0.48, 8), topMat);
  torso.scale.set(1.06, 1, 0.64);
  torso.position.set(0, 0.31, 0);
  body.add(torso);

  // NUS Student Lanyard on chest
  const lanyardGroup = new THREE.Group();
  const lanyardL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.26, 0.014), lanyardMat);
  lanyardL.position.set(0.045, 0.4, 0.115);
  lanyardL.rotation.z = 0.18;
  const lanyardR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.26, 0.014), lanyardMat);
  lanyardR.position.set(-0.045, 0.4, 0.115);
  lanyardR.rotation.z = -0.18;
  const matricCard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.012), cardMat);
  matricCard.position.set(0, 0.25, 0.122);
  const cardStripe = new THREE.Mesh(new THREE.BoxGeometry(0.069, 0.02, 0.013), orangeMat);
  cardStripe.position.set(0, 0.278, 0.123);
  lanyardGroup.add(lanyardL, lanyardR, matricCard, cardStripe);
  body.add(lanyardGroup);

  // Top style groups: tee / hoodie / polo
  const teeGroup = new THREE.Group();
  const teeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 12), topAccentMat);
  teeCollar.rotation.x = Math.PI / 2;
  teeCollar.position.set(0, 0.55, 0);
  teeGroup.add(teeCollar);
  body.add(teeGroup);

  const hoodieGroup = new THREE.Group();
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.16), topAccentMat);
  hood.position.set(0, 0.56, -0.11);
  hood.rotation.x = 0.25;
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 12), topMat);
  hoodCollar.rotation.x = Math.PI / 2;
  hoodCollar.position.set(0, 0.555, 0);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.13, 0.045), topAccentMat);
  pocket.position.set(0, 0.17, 0.11);
  const drawL = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 5), whiteMat);
  drawL.position.set(0.04, 0.46, 0.125);
  const drawR = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 5), whiteMat);
  drawR.position.set(-0.04, 0.46, 0.125);
  hoodieGroup.add(hood, hoodCollar, pocket, drawL, drawR);
  body.add(hoodieGroup);

  const poloGroup = new THREE.Group();
  const poloCollarL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.11), topAccentMat);
  poloCollarL.position.set(0.065, 0.565, 0.01);
  poloCollarL.rotation.z = -0.25;
  const poloCollarR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.11), topAccentMat);
  poloCollarR.position.set(-0.065, 0.565, 0.01);
  poloCollarR.rotation.z = 0.25;
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.02), topAccentMat);
  placket.position.set(0, 0.48, 0.115);
  const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), whiteMat);
  btn1.position.set(0, 0.5, 0.126);
  const btn2 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), whiteMat);
  btn2.position.set(0, 0.455, 0.126);
  poloGroup.add(poloCollarL, poloCollarR, placket, btn1, btn2);
  body.add(poloGroup);

  // Backpack (mounted on back -Z)
  const backpackGroup = new THREE.Group();
  backpackGroup.position.set(0, 0.31, -0.175);
  const bpMain = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.15), backpackMat);
  const bpTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.15, 8, 1, false, 0, Math.PI), backpackMat);
  bpTop.rotation.x = Math.PI / 2;
  bpTop.rotation.z = Math.PI / 2;
  bpTop.scale.set(1, 1, 0.45);
  bpTop.position.set(0, 0.18, 0);
  const bpPocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.055), backpackPocketMat);
  bpPocket.position.set(0, -0.06, -0.09);
  const bpZip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.012), chromeMat);
  bpZip.position.set(0, 0.01, -0.118);
  const bpHandle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 5, 8, Math.PI), backpackPocketMat);
  bpHandle.position.set(0, 0.21, 0);
  const bpBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 7), bottleMat);
  bpBottle.position.set(0.16, -0.05, -0.01);
  const bpBottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 7), darkMat);
  bpBottleCap.position.set(0.16, 0.03, -0.01);

  // Shoulder straps hugging torso
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.24), backpackPocketMat);
  strapL.position.set(0.125, 0.04, 0.15);
  const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.24), backpackPocketMat);
  strapR.position.set(-0.125, 0.04, 0.15);

  backpackGroup.add(bpMain, bpTop, bpPocket, bpZip, bpHandle, bpBottle, bpBottleCap, strapL, strapR);
  body.add(backpackGroup);

  // =========================================================================
  // HEAD & 5 HAIR STYLES (base at body y = 0.56 -> world ~1.34, top ~1.72m)
  // =========================================================================
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.1, 8), skinMat);
  neck.position.set(0, 0.04, 0);
  head.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10), skinMat);
  cranium.scale.set(0.95, 1.04, 0.98);
  cranium.position.set(0, 0.21, 0);
  head.add(cranium);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.03, 6, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.55, 1, 0.75);
  earL.position.set(0.14, 0.2, -0.01);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.scale.set(0.55, 1, 0.75);
  earR.position.set(-0.14, 0.2, -0.01);
  head.add(earL, earR);

  // Face features (+Z)
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, darkMat);
  eyeL.scale.set(0.9, 1.15, 0.5);
  eyeL.position.set(0.052, 0.22, 0.132);
  const eyeR = new THREE.Mesh(eyeGeo, darkMat);
  eyeR.scale.set(0.9, 1.15, 0.5);
  eyeR.position.set(-0.052, 0.22, 0.132);

  const glintGeo = new THREE.SphereGeometry(0.007, 5, 5);
  const glintL = new THREE.Mesh(glintGeo, eyeWhiteMat);
  glintL.position.set(0.058, 0.228, 0.143);
  const glintR = new THREE.Mesh(glintGeo, eyeWhiteMat);
  glintR.position.set(-0.046, 0.228, 0.143);

  const browGeo = new THREE.BoxGeometry(0.048, 0.012, 0.014);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(0.052, 0.258, 0.134);
  browL.rotation.z = -0.06;
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.position.set(-0.052, 0.258, 0.134);
  browR.rotation.z = 0.06;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.032, 5), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.19, 0.148);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.009, 0.01), darkMat);
  mouth.position.set(0, 0.145, 0.136);

  const cheekGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.scale.set(1.1, 0.65, 0.3);
  cheekL.position.set(0.082, 0.18, 0.12);
  const cheekR = new THREE.Mesh(cheekGeo, blushMat);
  cheekR.scale.set(1.1, 0.65, 0.3);
  cheekR.position.set(-0.082, 0.18, 0.12);

  head.add(eyeL, eyeR, glintL, glintR, browL, browR, nose, mouth, cheekL, cheekR);

  // 5 Hair styles
  const hairStyles: THREE.Group[] = [];
  let ponytailTail: THREE.Group | null = null;

  // Style 0: Short tousled NUS cut
  {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.158, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    cap.scale.set(0.98, 1.04, 1.02);
    cap.position.set(0, 0.22, -0.006);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.11), hairMat);
    back.position.set(0, 0.19, -0.1);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.08), hairMat);
    bangs.position.set(0, 0.305, 0.1);
    bangs.rotation.x = 0.25;
    const tuft1 = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.075, 5), hairMat);
    tuft1.position.set(0.04, 0.37, 0.03);
    tuft1.rotation.set(0.2, 0, -0.35);
    const tuft2 = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.068, 5), hairMat);
    tuft2.position.set(-0.035, 0.365, 0.05);
    tuft2.rotation.set(0.35, 0, 0.25);
    g.add(cap, back, bangs, tuft1, tuft2);
    hairStyles.push(g);
    head.add(g);
  }

  // Style 1: Side-parted swept hair
  {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    cap.scale.set(0.99, 1.08, 1.03);
    cap.position.set(0, 0.225, -0.008);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.12), hairMat);
    back.position.set(0, 0.185, -0.1);
    const sweepBig = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.11), hairMat);
    sweepBig.position.set(-0.04, 0.32, 0.095);
    sweepBig.rotation.set(0.22, 0.12, 0.22);
    const sweepSmall = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.09), hairMat);
    sweepSmall.position.set(0.1, 0.305, 0.085);
    sweepSmall.rotation.set(0.18, -0.15, -0.32);
    g.add(cap, back, sweepBig, sweepSmall);
    hairStyles.push(g);
    head.add(g);
  }

  // Style 2: Chin-length Bob
  {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.164, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    cap.scale.set(1.02, 1.05, 1.04);
    cap.position.set(0, 0.22, -0.008);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.18), hairMat);
    sideL.position.set(0.135, 0.16, -0.025);
    sideL.rotation.z = 0.08;
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.18), hairMat);
    sideR.position.set(-0.135, 0.16, -0.025);
    sideR.rotation.z = -0.08;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.11), hairMat);
    back.position.set(0, 0.155, -0.115);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.065, 0.075), hairMat);
    bangs.position.set(0, 0.30, 0.112);
    bangs.rotation.x = 0.18;
    g.add(cap, sideL, sideR, back, bangs);
    hairStyles.push(g);
    head.add(g);
  }

  // Style 3: High Ponytail
  {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.158, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    cap.scale.set(0.98, 1.03, 1.02);
    cap.position.set(0, 0.218, -0.005);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.1), hairMat);
    back.position.set(0, 0.19, -0.1);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 6, 10), orangeMat);
    tie.position.set(0, 0.275, -0.155);
    tie.rotation.x = 0.4;

    const tail = new THREE.Group();
    tail.position.set(0, 0.275, -0.165);
    const tailUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.14, 7), hairMat);
    tailUpper.position.set(0, -0.06, -0.05);
    tailUpper.rotation.x = -0.55;
    const tailLower = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 7), hairMat);
    tailLower.rotation.x = Math.PI - 0.18;
    tailLower.position.set(0, -0.19, -0.095);
    tail.add(tailUpper, tailLower);
    ponytailTail = tail;

    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.065), hairMat);
    bangs.position.set(0, 0.305, 0.102);
    bangs.rotation.x = 0.2;

    g.add(cap, back, tie, tail, bangs);
    hairStyles.push(g);
    head.add(g);
  }

  // Style 4: Buzz cut
  {
    const g = new THREE.Group();
    const buzz = new THREE.Mesh(new THREE.SphereGeometry(0.153, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    buzz.scale.set(0.96, 1.03, 0.99);
    buzz.position.set(0, 0.215, -0.004);
    const backTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.09, 10, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat);
    backTrim.position.set(0, 0.19, -0.015);
    g.add(buzz, backTrim);
    hairStyles.push(g);
    head.add(g);
  }

  // =========================================================================
  // ARMS (pivoted at shoulders inside body: y = 0.50, x = ±0.245)
  // =========================================================================
  const longSleeveMeshes: THREE.Mesh[] = [];
  const shortArmSkinMeshes: THREE.Mesh[] = [];

  function buildArm(side: 1 | -1): THREE.Group {
    const arm = new THREE.Group();
    arm.position.set(side * 0.245, 0.5, 0);

    // Shoulder / upper sleeve (always topMat)
    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.22, 8), topMat);
    upperSleeve.position.set(0, -0.09, 0);
    arm.add(upperSleeve);

    // Forearm skin (shown for tee & polo)
    const forearmSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.04, 0.24, 8), skinMat);
    forearmSkin.position.set(0, -0.31, 0);
    shortArmSkinMeshes.push(forearmSkin);
    arm.add(forearmSkin);

    // Forearm long sleeve (shown for hoodie)
    const forearmSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.24, 8), topMat);
    forearmSleeve.position.set(0, -0.31, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.046, 0.04, 8), topAccentMat);
    cuff.position.set(0, -0.42, 0);
    longSleeveMeshes.push(forearmSleeve, cuff);
    arm.add(forearmSleeve, cuff);

    // Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 7), skinMat);
    hand.scale.set(0.9, 1.05, 0.85);
    hand.position.set(0, -0.46, 0.01);
    arm.add(hand);

    return arm;
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);
  body.add(leftArm, rightArm);

  // =========================================================================
  // LEGS (pivoted at hips inside root: y = 0.78, x = ±0.10)
  // =========================================================================
  function buildLeg(side: 1 | -1): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.1, 0.78, 0);

    // Thigh + calf in pants color
    const legUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.34, 8), pantsMat);
    legUpper.position.set(0, -0.17, 0);
    const legLower = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.33, 8), pantsMat);
    legLower.position.set(0, -0.49, 0);

    // Sneaker (sole sits cleanly at y = -0.78 -> world y = 0)
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.09, 0.22), shoeMat);
    shoeUpper.position.set(0, -0.705, 0.045);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.034, 0.235), whiteMat);
    shoeSole.position.set(0, -0.763, 0.046);
    const shoeToe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.05, 0.055), whiteMat);
    shoeToe.position.set(0, -0.725, 0.145);

    leg.add(legUpper, legLower, shoeUpper, shoeSole, shoeToe);
    return leg;
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  root.add(leftLeg, rightLeg);

  // =========================================================================
  // TROPICAL UMBRELLA (mounted in right hand, opens automatically in rain)
  // =========================================================================
  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(0, -0.46, 0.03);
  umbrellaGroup.visible = false;

  const umbShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.92, 6), chromeMat);
  umbShaft.position.set(0, 0.44, 0);
  const umbHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), darkMat);
  umbHandle.position.set(0, -0.02, 0);
  const umbHook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.012, 5, 8, Math.PI), darkMat);
  umbHook.rotation.z = Math.PI;
  umbHook.position.set(0, -0.08, -0.032);

  const umbCanopy = new THREE.Group();
  umbCanopy.position.set(0, 0.88, 0);
  const canopyMat = makeMat(NUS_BLUE, 0.55, 0.05);
  canopyMat.side = THREE.DoubleSide;
  const canopyMain = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.22, 8, 1, true), canopyMat);
  const canopyTrim = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.015, 5, 8), orangeMat);
  canopyTrim.rotation.x = Math.PI / 2;
  canopyTrim.rotation.z = Math.PI / 8;
  canopyTrim.position.set(0, -0.105, 0);
  const canopyTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 6), orangeMat);
  canopyTip.position.set(0, 0.14, 0);
  umbCanopy.add(canopyMain, canopyTrim, canopyTip);

  umbrellaGroup.add(umbShaft, umbHandle, umbHook, umbCanopy);
  rightArm.add(umbrellaGroup);

  // =========================================================================
  // CAMPUS BICYCLE (NUS blue & orange frame, spinning wheels & crank)
  // =========================================================================
  const bikeGroup = new THREE.Group();
  bikeGroup.visible = false;
  root.add(bikeGroup);

  const WHEEL_R = 0.33;
  function buildWheel(): THREE.Group {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R, 0.035, 8, 18), rubberMat);
    tire.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 0.032, 0.014, 6, 16), chromeMat);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 8), chromeMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tire, rim, hub);

    // 4 spoke bars so spinning reads crisply
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.008, (WHEEL_R - 0.035) * 2, 0.01), chromeMat);
      spoke.rotation.x = (i * Math.PI) / 4;
      wheel.add(spoke);
    }
    return wheel;
  }

  const frontWheel = buildWheel();
  frontWheel.position.set(0, WHEEL_R, 0.56);
  const rearWheel = buildWheel();
  rearWheel.position.set(0, WHEEL_R, -0.54);
  bikeGroup.add(frontWheel, rearWheel);

  // Helper to connect two 3D points with a tube
  function addTube(
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number,
    mat: THREE.Material
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 7), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
  }

  const pRear = new THREE.Vector3(0, WHEEL_R, -0.54);
  const pFront = new THREE.Vector3(0, WHEEL_R, 0.56);
  const pCrank = new THREE.Vector3(0, 0.34, -0.05);
  const pSeatPostTop = new THREE.Vector3(0, 0.84, -0.22);
  const pSeatCluster = new THREE.Vector3(0, 0.74, -0.18);
  const pHeadTop = new THREE.Vector3(0, 0.84, 0.38);
  const pHeadBot = new THREE.Vector3(0, 0.68, 0.43);
  const pStemTop = new THREE.Vector3(0, 1.0, 0.34);

  // NUS Blue main diamond frame
  addTube(bikeGroup, pCrank, pSeatCluster, 0.024, blueMetalMat);
  addTube(bikeGroup, pSeatCluster, pHeadTop, 0.022, blueMetalMat);
  addTube(bikeGroup, pCrank, pHeadBot, 0.026, blueMetalMat);
  addTube(bikeGroup, pHeadBot, pHeadTop, 0.026, blueMetalMat);

  // Rear triangle (left & right stays)
  for (const sx of [-0.055, 0.055]) {
    addTube(
      bikeGroup,
      new THREE.Vector3(sx, pRear.y, pRear.z),
      new THREE.Vector3(sx * 0.4, pCrank.y, pCrank.z),
      0.014,
      blueMetalMat
    );
    addTube(
      bikeGroup,
      new THREE.Vector3(sx, pRear.y, pRear.z),
      new THREE.Vector3(sx * 0.35, pSeatCluster.y, pSeatCluster.z),
      0.014,
      blueMetalMat
    );
  }

  // NUS Orange front fork
  for (const sx of [-0.055, 0.055]) {
    addTube(
      bikeGroup,
      new THREE.Vector3(sx, pFront.y, pFront.z),
      new THREE.Vector3(sx * 0.4, pHeadBot.y, pHeadBot.z),
      0.016,
      orangeMat
    );
  }

  // Seatpost & saddle
  addTube(bikeGroup, pSeatCluster, pSeatPostTop, 0.016, chromeMat);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.25), darkMat);
  saddle.position.set(0, 0.865, -0.22);
  bikeGroup.add(saddle);

  // Handlebar stem, bars, grips, bell, headlight & campus basket
  addTube(bikeGroup, pHeadTop, pStemTop, 0.018, chromeMat);
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), chromeMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.copy(pStemTop);
  bikeGroup.add(handlebar);

  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 7), orangeMat);
  gripL.rotation.z = Math.PI / 2;
  gripL.position.set(0.24, pStemTop.y, pStemTop.z);
  const gripR = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 7), orangeMat);
  gripR.rotation.z = Math.PI / 2;
  gripR.position.set(-0.24, pStemTop.y, pStemTop.z);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), goldMat);
  bell.position.set(-0.14, pStemTop.y + 0.022, pStemTop.z);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.18), darkMat);
  basket.position.set(0, 0.87, 0.52);
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), whiteMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.78, 0.54);
  bikeGroup.add(gripL, gripR, bell, basket, headlight);

  // Spinning crank & pedals
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(pCrank);
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 12), chromeMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.set(-0.045, 0, 0);
  const pedalArmL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.024), chromeMat);
  pedalArmL.position.set(0.075, 0.06, 0);
  const pedalL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.065), darkMat);
  pedalL.position.set(0.115, 0.12, 0);
  const pedalArmR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.024), chromeMat);
  pedalArmR.position.set(-0.075, -0.06, 0);
  const pedalR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.065), darkMat);
  pedalR.position.set(-0.115, -0.12, 0);
  crankGroup.add(chainring, pedalArmL, pedalL, pedalArmR, pedalR);
  bikeGroup.add(crankGroup);

  // =========================================================================
  // HANG GLIDER (NUS Orange & Navy delta wing above body)
  // =========================================================================
  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 0.96, 0.05);
  gliderGroup.visible = false;
  body.add(gliderGroup);

  // Swept delta wing geometry (two sleek wing panels + nose + stripes)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.72);       // Nose (+Z after rotation)
  wingShape.lineTo(1.55, -0.45);   // Left wingtip
  wingShape.lineTo(1.38, -0.62);   // Trailing tip
  wingShape.lineTo(0, -0.22);      // Center trailing notch
  wingShape.lineTo(-1.38, -0.62);
  wingShape.lineTo(-1.55, -0.45);  // Right wingtip
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2); // Map +Y of shape -> +Z forward
  const gliderOrangeMat = makeMat(NUS_ORANGE, 0.45, 0.08);
  const gliderNavyMat = makeMat(NUS_BLUE, 0.45, 0.08);

  const mainWing = new THREE.Mesh(wingGeo, gliderOrangeMat);
  mainWing.position.set(0, 0.22, 0);
  gliderGroup.add(mainWing);

  // Navy center stripe & wingtip accents
  const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.88), gliderNavyMat);
  centerStripe.position.set(0, 0.22, 0.22);
  const wingStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.052, 0.16), gliderNavyMat);
  wingStripeL.position.set(0.88, 0.22, -0.22);
  wingStripeL.rotation.y = 0.62;
  const wingStripeR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.052, 0.16), gliderNavyMat);
  wingStripeR.position.set(-0.88, 0.22, -0.22);
  wingStripeR.rotation.y = -0.62;
  gliderGroup.add(centerStripe, wingStripeL, wingStripeR);

  // Hang-glider A-frame control bar
  const barTop = new THREE.Vector3(0, 0.19, 0.12);
  const barL = new THREE.Vector3(0.36, -0.14, 0.12);
  const barR = new THREE.Vector3(-0.36, -0.14, 0.12);
  addTube(gliderGroup, barTop, barL, 0.014, chromeMat);
  addTube(gliderGroup, barTop, barR, 0.014, chromeMat);
  addTube(gliderGroup, barL, barR, 0.016, darkMat);

  // Enable shadow casting/receiving across the whole rig
  enableShadows(root);

  // =========================================================================
  // APPEARANCE UPDATE
  // =========================================================================
  function setAppearance(app: PlayerAppearance): void {
    skinMat.color.set(app.skin);
    hairMat.color.set(app.hair);
    topMat.color.set(app.top);
    pantsMat.color.set(app.pants);
    shoeMat.color.set(app.shoes);
    backpackMat.color.set(app.backpack);
    syncAccentShades(app);

    const styleIdx = Math.max(0, Math.min(hairStyles.length - 1, Math.round(app.hairStyle)));
    for (let i = 0; i < hairStyles.length; i++) {
      hairStyles[i].visible = i === styleIdx;
    }

    const isHoodie = app.topStyle === 'hoodie';
    teeGroup.visible = app.topStyle === 'tee';
    hoodieGroup.visible = isHoodie;
    poloGroup.visible = app.topStyle === 'polo';

    for (const m of longSleeveMeshes) m.visible = isHoodie;
    for (const m of shortArmSkinMeshes) m.visible = !isHoodie;
  }

  setAppearance(initialAppearance);

  // =========================================================================
  // PROCEDURAL ANIMATION STATE
  // =========================================================================
  let walkPhase = 0;
  let idleTime = 0;
  let wheelAngle = 0;
  let umbrellaOpen = 0;
  let climbPhase = 0;

  function update(dt: number, state: CharacterAnimState): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    idleTime += safeDt;

    const { mode, speed, grounded, raining } = state;
    const vy = state.vy ?? 0;
    const charge = THREE.MathUtils.clamp(state.charge ?? 0, 0, 1);
    const wallSide = state.wallSide ?? 0;

    // Equipment visibility
    const showBike = mode === 'bike';
    const showGlide = mode === 'glide';
    const wantUmbrella =
      raining &&
      mode !== 'bike' &&
      mode !== 'glide' &&
      mode !== 'swing' &&
      mode !== 'wallrun' &&
      mode !== 'fly' &&
      mode !== 'bus';

    bikeGroup.visible = showBike;
    gliderGroup.visible = showGlide;

    umbrellaOpen = damp(umbrellaOpen, wantUmbrella ? 1 : 0, 12, safeDt);
    umbrellaGroup.visible = umbrellaOpen > 0.03;
    if (umbrellaGroup.visible) {
      const s = Math.max(0.01, umbrellaOpen);
      umbCanopy.scale.set(s, s, s);
      umbrellaGroup.scale.set(1, s, 1);
    }

    // Target pose variables
    let bodyY = 0.78;
    let bodyZ = 0;
    let bodyRotX = 0;
    let bodyRotY = 0;
    let bodyRotZ = 0;

    let headRotX = 0;
    let headRotY = 0;

    let lArmX = 0;
    let lArmZ = 0.08;
    let rArmX = 0;
    let rArmZ = -0.08;

    let lLegY = 0.78;
    let rLegY = 0.78;
    let lLegZ = 0;
    let rLegZ = 0;
    let lLegX = 0;
    let rLegX = 0;

    if (mode === 'bike') {
      // Spin bike wheels & crank proportionally to speed
      wheelAngle += (speed * safeDt) / WHEEL_R;
      frontWheel.rotation.x = wheelAngle;
      rearWheel.rotation.x = wheelAngle;
      crankGroup.rotation.x = wheelAngle * 0.75;

      // Seated cycling pose on saddle
      bodyY = 0.9;
      bodyZ = -0.18;
      bodyRotX = 0.34;
      headRotX = -0.26;

      // Hands reach forward to handlebars
      lArmX = -1.18;
      lArmZ = 0.08;
      rArmX = -1.18;
      rArmZ = -0.08;

      // Legs pump with pedal crank
      const pedalWave = Math.sin(wheelAngle * 0.75);
      lLegY = 0.88;
      rLegY = 0.88;
      lLegZ = -0.16;
      rLegZ = -0.16;
      lLegX = -0.58 + pedalWave * 0.35;
      rLegX = -0.58 - pedalWave * 0.35;
    } else if (mode === 'glide') {
      // Aerodynamic hang-glider pose
      const sway = Math.sin(idleTime * 2.6) * 0.05;
      bodyY = 0.82;
      bodyRotX = 0.52;
      bodyRotZ = sway;
      headRotX = -0.35;

      // Both hands gripping overhead control bar
      lArmX = -2.55;
      lArmZ = 0.25;
      rArmX = -2.55;
      rArmZ = -0.25;

      // Legs trailed gracefully behind
      lLegX = 0.42 + Math.sin(idleTime * 3.4) * 0.08;
      rLegX = 0.48 - Math.sin(idleTime * 3.4) * 0.08;

      gliderGroup.rotation.z = sway * 1.4;
      gliderGroup.rotation.x = -0.18;
    } else if (mode === 'swing') {
      // Heroic superhero web-swinging pose
      const swingBias = THREE.MathUtils.clamp(vy * 0.04, -0.45, 0.45);
      bodyY = 0.84;
      bodyRotX = 0.28 - swingBias * 0.5;
      headRotX = -0.18;

      // Right arm shoots up/forward holding tether; left arm balances
      rArmX = -2.45;
      rArmZ = -0.22;
      lArmX = 0.45;
      lArmZ = 0.55;

      // Dynamic tucked/extended legs
      lLegX = -0.65 + swingBias;
      rLegX = 0.35 + swingBias * 0.6;
    } else if (mode === 'wallrun') {
      // Fast wall-running parkour stride with dramatic lean away from wall
      walkPhase += safeDt * 15.5;
      const stride = Math.sin(walkPhase);
      bodyY = 0.79 + Math.abs(stride) * 0.05;
      bodyRotX = 0.26;
      // wallSide: -1 means wall on left (+X), lean right (-X -> rotZ > 0 or < 0)
      bodyRotZ = wallSide * 0.38;
      headRotY = -wallSide * 0.12;

      lLegX = stride * 0.88;
      rLegX = -stride * 0.88;
      lArmX = -stride * 0.85;
      rArmX = stride * 0.85;
      lArmZ = 0.25;
      rArmZ = -0.25;
    } else if (mode === 'climb') {
      // Ledge mantle / climb animation
      climbPhase += safeDt * 14;
      const pull = Math.sin(climbPhase);
      bodyY = 0.82;
      bodyRotX = 0.32;
      lArmX = -2.1 + pull * 0.55;
      rArmX = -2.1 - pull * 0.55;
      lLegX = -0.7 - pull * 0.45;
      rLegX = -0.7 + pull * 0.45;
    } else if (mode === 'fly') {
      // Creative mode free-flight hover / soar pose
      const hoverBob = Math.sin(idleTime * 3.0) * 0.06;
      const forwardTilt = THREE.MathUtils.clamp(speed / 24, 0, 1);
      bodyY = 0.84 + hoverBob;
      bodyRotX = 0.1 + forwardTilt * 0.65;
      headRotX = -forwardTilt * 0.42;
      lArmX = -0.25 + forwardTilt * 0.65;
      rArmX = -0.25 + forwardTilt * 0.65;
      lArmZ = 0.34 - forwardTilt * 0.14;
      rArmZ = -0.34 + forwardTilt * 0.14;
      lLegX = 0.15 + forwardTilt * 0.35 + Math.sin(idleTime * 2.2) * 0.06;
      rLegX = -0.05 + forwardTilt * 0.42 - Math.sin(idleTime * 2.2) * 0.06;
    } else if (mode === 'bus') {
      // Seated inside shuttle bus
      bodyY = 0.65;
      lLegY = 0.65;
      rLegY = 0.65;
      lLegX = -1.35;
      rLegX = -1.35;
      lArmX = -0.4;
      rArmX = -0.4;
    } else if (!grounded || mode === 'air') {
      // Airborne jump / fall
      const rising = vy > 1.0;
      bodyY = 0.8;
      bodyRotX = rising ? 0.14 : 0.2;
      if (rising) {
        lLegX = -0.55;
        rLegX = 0.32;
        lArmX = -0.85;
        rArmX = -0.55;
        lArmZ = 0.3;
        rArmZ = -0.3;
      } else {
        lLegX = -0.22;
        rLegX = 0.18;
        lArmX = -0.45;
        rArmX = -0.45;
        lArmZ = 0.58;
        rArmZ = -0.58;
      }
    } else if (charge > 0.01) {
      // Coiled charge-jump crouch
      const tremble = charge > 0.78 ? Math.sin(idleTime * 48) * 0.012 * charge : 0;
      bodyY = 0.78 - charge * 0.26;
      lLegY = 0.78 - charge * 0.16;
      rLegY = 0.78 - charge * 0.16;
      bodyRotX = 0.15 + charge * 0.42;
      bodyRotZ = tremble;
      headRotX = -charge * 0.3;

      lArmX = 0.35 + charge * 0.75;
      rArmX = 0.35 + charge * 0.75;
      lArmZ = 0.18 + charge * 0.2;
      rArmZ = -0.18 - charge * 0.2;

      lLegX = -0.25 * charge;
      rLegX = 0.25 * charge;
    } else if (speed > 0.2) {
      // Grounded walk or sprint
      const isSprint = mode === 'sprint' || speed > 7.5;
      const freq = isSprint ? 12.2 : 8.2;
      walkPhase += safeDt * freq * THREE.MathUtils.clamp(speed / (isSprint ? 10 : 5.5), 0.45, 1.4);

      const stride = Math.sin(walkPhase);
      const amp = isSprint ? 0.85 : 0.56;
      const bob = Math.abs(Math.cos(walkPhase)) * (isSprint ? 0.065 : 0.032);

      bodyY = 0.78 + bob;
      bodyRotX = isSprint ? 0.2 : 0.07;
      bodyRotY = stride * (isSprint ? 0.12 : 0.06);

      lLegX = stride * amp;
      rLegX = -stride * amp;
      lArmX = -stride * amp * 0.9;
      rArmX = stride * amp * 0.9;
      lArmZ = isSprint ? 0.14 : 0.08;
      rArmZ = isSprint ? -0.14 : -0.08;
    } else {
      // Relaxed idle breathing
      const breath = Math.sin(idleTime * 2.1);
      bodyY = 0.78 + breath * 0.012;
      lArmZ = 0.08 + breath * 0.015;
      rArmZ = -0.08 - breath * 0.015;
      headRotY = Math.sin(idleTime * 0.7) * 0.05;
    }

    // Override right arm pose when holding umbrella in rain
    if (umbrellaOpen > 0.15) {
      rArmX = THREE.MathUtils.lerp(rArmX, -1.2, umbrellaOpen);
      rArmZ = THREE.MathUtils.lerp(rArmZ, 0.08, umbrellaOpen);
    }

    // Smoothly damp all joint transforms
    const blend = 16;
    body.position.y = damp(body.position.y, bodyY, blend, safeDt);
    body.position.z = damp(body.position.z, bodyZ, blend, safeDt);
    body.rotation.x = damp(body.rotation.x, bodyRotX, blend, safeDt);
    body.rotation.y = damp(body.rotation.y, bodyRotY, blend, safeDt);
    body.rotation.z = damp(body.rotation.z, bodyRotZ, blend, safeDt);

    head.rotation.x = damp(head.rotation.x, headRotX, blend, safeDt);
    head.rotation.y = damp(head.rotation.y, headRotY, blend, safeDt);

    leftArm.rotation.x = damp(leftArm.rotation.x, lArmX, blend, safeDt);
    leftArm.rotation.z = damp(leftArm.rotation.z, lArmZ, blend, safeDt);
    rightArm.rotation.x = damp(rightArm.rotation.x, rArmX, blend, safeDt);
    rightArm.rotation.z = damp(rightArm.rotation.z, rArmZ, blend, safeDt);

    // Keep umbrella shaft upright over the student's head
    if (umbrellaGroup.visible) {
      umbrellaGroup.rotation.x = -(body.rotation.x + rightArm.rotation.x) - 0.14;
      umbrellaGroup.rotation.z = -(body.rotation.z + rightArm.rotation.z);
    }

    leftLeg.position.y = damp(leftLeg.position.y, lLegY, blend, safeDt);
    rightLeg.position.y = damp(rightLeg.position.y, rLegY, blend, safeDt);
    leftLeg.position.z = damp(leftLeg.position.z, lLegZ, blend, safeDt);
    rightLeg.position.z = damp(rightLeg.position.z, rLegZ, blend, safeDt);
    leftLeg.rotation.x = damp(leftLeg.rotation.x, lLegX, blend, safeDt);
    rightLeg.rotation.x = damp(rightLeg.rotation.x, rLegX, blend, safeDt);

    // Subtle ponytail bounce
    if (ponytailTail) {
      const targetTailX = Math.min(0.65, speed * 0.045) + Math.sin(walkPhase * 2) * (speed > 0.5 ? 0.12 : 0.02);
      ponytailTail.rotation.x = damp(ponytailTail.rotation.x, targetTailX, 12, safeDt);
    }
  }

  function dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) geos.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) mats.add(m);
        } else if (obj.material) {
          mats.add(obj.material);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  }

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    bikeGroup,
    gliderGroup,
    umbrellaGroup,
    setAppearance,
    update,
    dispose,
  };
}
