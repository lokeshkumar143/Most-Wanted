import * as THREE from 'three';

export type CharacterRole = 'player' | 'razor' | 'mia' | 'cop' | 'rival' | 'crew';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'open_door'
  | 'enter_car'
  | 'exit_car'
  | 'drive_steer'
  | 'passenger_sit'
  | 'frustrated_slam_hood'
  | 'taunt'
  | 'lean_window'
  | 'arrest_walk'
  | 'hold_tablet'
  | 'stance'
  | 'handcuffed'
  | 'phone_call';

export interface CharacterBuildOptions {
  accentColor?: string;
  secondaryColor?: string;
  hasTablet?: boolean;
  hasFlashlight?: boolean;
  hasHandcuffs?: boolean;
  hasKeys?: boolean;
  hasPhone?: boolean;
}

export interface CharacterRig {
  role: CharacterRole;
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftHand: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  flashlightLight?: THREE.PointLight;
  flashlightBeam?: THREE.Mesh;
  tabletGroup?: THREE.Group;
  keysGroup?: THREE.Group;
  handcuffsGroup?: THREE.Group;
  phoneGroup?: THREE.Group;
  baseHipY: number;
}

interface PaletteSpec {
  skin: number;
  hair: number;
  jacket: number;
  jacketTrim: number;
  shirt: number;
  pants: number;
  shoes: number;
  shoeSole: number;
  belt: number;
  isFemale: boolean;
  hasSunglasses: boolean;
  hasCap: boolean;
  hasBadge: boolean;
  jacketRoughness: number;
  jacketMetalness: number;
}

function getPaletteForRole(role: CharacterRole, opts?: CharacterBuildOptions): PaletteSpec {
  const accentHex = opts?.accentColor ? new THREE.Color(opts.accentColor).getHex() : 0xd2372a;
  const secondaryHex = opts?.secondaryColor ? new THREE.Color(opts.secondaryColor).getHex() : 0x1e293b;

  switch (role) {
    case 'player':
      return {
        skin: 0xd9a886,
        hair: 0x1b1613,
        jacket: 0x181b21, // dark leather bomber jacket
        jacketTrim: 0x991b1b, // crimson zipper & collar stripe
        shirt: 0xe2e8f0,
        pants: 0x1e2d44, // dark indigo jeans
        shoes: 0x111827, // racing sneakers
        shoeSole: 0xf8fafc,
        belt: 0x1f242c,
        isFemale: false,
        hasSunglasses: false,
        hasCap: false,
        hasBadge: false,
        jacketRoughness: 0.42,
        jacketMetalness: 0.14,
      };
    case 'razor':
      return {
        skin: 0xdcb090,
        hair: 0x2a1d14,
        jacket: 0x14151a, // black racing jacket with crimson panels
        jacketTrim: 0xdc2626,
        shirt: 0x1f2937,
        pants: 0x111318,
        shoes: 0x1c1917,
        shoeSole: 0x44403c,
        belt: 0xb91c1c,
        isFemale: false,
        hasSunglasses: true,
        hasCap: false,
        hasBadge: false,
        jacketRoughness: 0.34,
        jacketMetalness: 0.22,
      };
    case 'mia':
      return {
        skin: 0xd7a382,
        hair: 0x1c130f,
        jacket: 0x262932, // fitted mechanic/streetwear jacket
        jacketTrim: 0xf59e0b, // amber cuff/collar accent
        shirt: 0x0f172a,
        pants: 0x272a33, // tactical cargo streetwear pants
        shoes: 0x1c1917,
        shoeSole: 0xd97706,
        belt: 0x334155,
        isFemale: true,
        hasSunglasses: false,
        hasCap: false,
        hasBadge: false,
        jacketRoughness: 0.56,
        jacketMetalness: 0.08,
      };
    case 'cop':
      return {
        skin: 0xdab092,
        hair: 0x241d17,
        jacket: 0x152238, // highway patrol navy uniform
        jacketTrim: 0x38bdf8, // shoulder patch trim
        shirt: 0x0f172a,
        pants: 0x0f1829,
        shoes: 0x0b0d11,
        shoeSole: 0x1f2937,
        belt: 0x090b0f,
        isFemale: false,
        hasSunglasses: true,
        hasCap: true,
        hasBadge: true,
        jacketRoughness: 0.72,
        jacketMetalness: 0.06,
      };
    case 'crew':
      return {
        skin: 0xc99674,
        hair: 0x181512,
        jacket: 0x27272a,
        jacketTrim: 0x71717a,
        shirt: 0x18181b,
        pants: 0x1f2937,
        shoes: 0x18181b,
        shoeSole: 0xd4d4d8,
        belt: 0x27272a,
        isFemale: false,
        hasSunglasses: false,
        hasCap: true,
        hasBadge: false,
        jacketRoughness: 0.65,
        jacketMetalness: 0.08,
      };
    case 'rival':
    default:
      return {
        skin: 0xd4a281,
        hair: 0x1f1916,
        jacket: secondaryHex,
        jacketTrim: accentHex,
        shirt: 0x0f172a,
        pants: 0x181c24,
        shoes: 0x111827,
        shoeSole: accentHex,
        belt: accentHex,
        isFemale: false,
        hasSunglasses: true,
        hasCap: false,
        hasBadge: false,
        jacketRoughness: 0.44,
        jacketMetalness: 0.18,
      };
  }
}

export function buildCharacterRig(
  role: CharacterRole,
  options?: CharacterBuildOptions,
): CharacterRig {
  const pal = getPaletteForRole(role, options);
  const root = new THREE.Group();
  root.name = `char_${role}`;

  // Shared PBR Materials with distinct roughness/metalness contrast
  const skinMat = new THREE.MeshStandardMaterial({
    color: pal.skin,
    roughness: 0.68,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: pal.hair,
    roughness: 0.78,
    metalness: 0.04,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: pal.jacket,
    roughness: pal.jacketRoughness,
    metalness: pal.jacketMetalness,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.jacketTrim,
    roughness: 0.35,
    metalness: 0.32,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: pal.shirt,
    roughness: 0.84,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pal.pants,
    roughness: 0.86,
    metalness: 0.03,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: pal.shoes,
    roughness: 0.58,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: pal.shoeSole,
    roughness: 0.75,
    metalness: 0.02,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: pal.belt,
    roughness: 0.42,
    metalness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });

  // Realistic human proportions (~1.76m male / ~1.69m female)
  const scaleH = pal.isFemale ? 0.955 : 1.0;
  const shoulderW = pal.isFemale ? 0.35 : 0.43;
  const hipW = pal.isFemale ? 0.26 : 0.28;
  const waistW = pal.isFemale ? 0.22 : 0.29;
  const torsoD = pal.isFemale ? 0.19 : 0.22;
  const thighLen = 0.43 * scaleH;
  const shinLen = 0.42 * scaleH;
  const footH = 0.09 * scaleH;
  const baseHipY = thighLen + shinLen + footH; // ~0.94m

  // HIPS (pelvis pivot)
  const hips = new THREE.Group();
  hips.position.set(0, baseHipY, 0);
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hipW, 0.16, torsoD * 0.92),
    pantsMat,
  );
  pelvisMesh.position.y = -0.02;
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Belt + metallic buckle
  const beltMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hipW + 0.022, 0.048, torsoD * 0.96),
    beltMat,
  );
  beltMesh.position.y = 0.055;
  hips.add(beltMesh);

  const buckleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.026), chromeMat);
  buckleMesh.position.set(0, 0.055, torsoD * 0.49);
  hips.add(buckleMesh);

  // SPINE + CHEST (torso)
  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const lowerTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(waistW * 0.56, hipW * 0.52, 0.22 * scaleH, 10),
    jacketMat,
  );
  lowerTorso.scale.set(1.0, 1.0, 0.72);
  lowerTorso.position.y = 0.11 * scaleH;
  lowerTorso.castShadow = true;
  spine.add(lowerTorso);

  const chest = new THREE.Group();
  chest.position.set(0, 0.22 * scaleH, 0);
  spine.add(chest);

  const upperTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderW * 0.51, waistW * 0.54, 0.30 * scaleH, 10),
    jacketMat,
  );
  upperTorso.scale.set(1.0, 1.0, 0.68);
  upperTorso.position.y = 0.14 * scaleH;
  upperTorso.castShadow = true;
  chest.add(upperTorso);

  // Front inner tee / zipper placket & collar
  const shirtPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.34 * scaleH, 0.04),
    shirtMat,
  );
  shirtPanel.position.set(0, 0.10 * scaleH, torsoD * 0.47);
  chest.add(shirtPanel);

  // Jacket lapel / accent racing stripes across shoulders & chest
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.33 * scaleH, 0.046), trimMat);
    lapel.position.set(side * 0.068, 0.10 * scaleH, torsoD * 0.465);
    chest.add(lapel);

    const shoulderStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.032, 0.08),
      trimMat,
    );
    shoulderStripe.position.set(side * (shoulderW * 0.36), 0.275 * scaleH, 0);
    chest.add(shoulderStripe);
  }

  // Ribbed bomber/racing jacket collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.105, 0.075, 12),
    trimMat,
  );
  collar.position.set(0, 0.285 * scaleH, -0.01);
  chest.add(collar);

  // Police silver badge on left chest
  if (pal.hasBadge) {
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), chromeMat);
    badge.scale.set(0.95, 1.15, 0.35);
    badge.position.set(0.095, 0.17 * scaleH, torsoD * 0.52);
    chest.add(badge);
  }

  // NECK + HEAD
  const neck = new THREE.Group();
  neck.position.set(0, 0.31 * scaleH, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.09, 10), skinMat);
  neckMesh.position.y = 0.035;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.09, 0.01);
  neck.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 12), skinMat);
  skull.scale.set(0.92, 1.08, 0.98);
  skull.position.y = 0.105;
  skull.castShadow = true;
  head.add(skull);

  // Jaw / chin sculpt
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.11), skinMat);
  jaw.position.set(0, 0.048, 0.024);
  head.add(jaw);

  // Eyes / brows
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), eyeMat);
    eye.position.set(side * 0.036, 0.115, 0.096);
    head.add(eye);
  }

  // Hair sculpt
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.116, 12, 10), hairMat);
  hairTop.scale.set(0.96, 0.85, 1.04);
  hairTop.position.set(0, 0.145, -0.014);
  head.add(hairTop);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.12, 0.08), hairMat);
  hairBack.position.set(0, 0.095, -0.085);
  head.add(hairBack);

  if (pal.isFemale) {
    // Mia's swept ponytail
    const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.17, 6, 10), hairMat);
    ponytail.position.set(0, 0.06, -0.145);
    ponytail.rotation.x = 0.42;
    head.add(ponytail);
  }

  if (pal.hasSunglasses) {
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.08,
      metalness: 0.92,
    });
    const glassesFrame = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.042, 0.03), lensMat);
    glassesFrame.position.set(0, 0.115, 0.104);
    head.add(glassesFrame);
  }

  if (pal.hasCap) {
    const capMat = new THREE.MeshStandardMaterial({
      color: pal.jacket,
      roughness: 0.65,
      metalness: 0.1,
    });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.112, 0.075, 12), capMat);
    crown.position.set(0, 0.195, -0.004);
    head.add(crown);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.016, 0.12), beltMat);
    brim.position.set(0, 0.162, 0.095);
    brim.rotation.x = 0.14;
    head.add(brim);
  }

  // ARMS (articulated shoulders -> upper arm -> elbow -> forearm -> hand)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (shoulderW * 0.56), 0.25 * scaleH, 0);
    chest.add(shoulder);

    const upperArmLen = 0.28 * scaleH;
    const forearmLen = 0.26 * scaleH;

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), jacketMat);
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, upperArmLen - 0.08, 6, 10),
      jacketMat,
    );
    upperArm.position.y = -upperArmLen * 0.5;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -upperArmLen, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.04, forearmLen - 0.07, 6, 10),
      jacketMat,
    );
    forearm.position.y = -forearmLen * 0.5;
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.035, 10), trimMat);
    cuff.position.y = -forearmLen + 0.02;
    elbow.add(cuff);

    const hand = new THREE.Group();
    hand.position.set(0, -forearmLen - 0.02, 0);
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.036), skinMat);
    palm.position.y = -0.035;
    hand.add(palm);

    return { shoulder, elbow, hand };
  };

  // Left is +X, Right is -X in character local space facing +Z!
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // LEGS (articulated hip -> thigh -> knee -> shin -> shoe)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (hipW * 0.34), -0.04, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, thighLen - 0.11, 6, 10),
      pantsMat,
    );
    thigh.position.y = -thighLen * 0.5;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -thighLen, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.054, shinLen - 0.1, 6, 10),
      pantsMat,
    );
    shin.position.y = -shinLen * 0.5;
    shin.castShadow = true;
    knee.add(shin);

    // Racing sneaker / patrol boot
    const shoe = new THREE.Group();
    shoe.position.set(0, -shinLen, 0);
    knee.add(shoe);

    const upperShoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.065, 0.24), shoeMat);
    upperShoe.position.set(0, -0.032, 0.052);
    upperShoe.castShadow = true;
    shoe.add(upperShoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.252), soleMat);
    sole.position.set(0, -0.072, 0.052);
    shoe.add(sole);

    return { hip, knee };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // OPTIONAL HAND PROPS (Flashlight + Beam, Handcuffs, Tablet/Clipboard, Car Keys)
  let flashlightLight: THREE.PointLight | undefined;
  let flashlightBeam: THREE.Mesh | undefined;
  if (options?.hasFlashlight || role === 'cop') {
    const torch = new THREE.Group();
    torch.position.set(0, -0.04, 0.05);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.22, 10).rotateX(Math.PI / 2),
      beltMat,
    );
    torch.add(body);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.023, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
    );
    lens.position.z = 0.112;
    torch.add(lens);

    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    flashlightBeam = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 4.4, 14, 1, true).rotateX(-Math.PI / 2),
      coneMat,
    );
    flashlightBeam.position.z = 2.3;
    torch.add(flashlightBeam);

    flashlightLight = new THREE.PointLight(0xe0f2fe, 10, 12, 1.7);
    flashlightLight.position.z = 0.35;
    torch.add(flashlightLight);

    rightArm.hand.add(torch);
  }

  let handcuffsGroup: THREE.Group | undefined;
  if (options?.hasHandcuffs || role === 'cop') {
    handcuffsGroup = new THREE.Group();
    handcuffsGroup.position.set(0, -0.06, 0.03);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 16), chromeMat);
    ring1.position.x = -0.035;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 16), chromeMat);
    ring2.position.x = 0.035;
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.012), chromeMat);
    handcuffsGroup.add(ring1, ring2, chain);
    leftArm.hand.add(handcuffsGroup);
  }

  let tabletGroup: THREE.Group | undefined;
  if (options?.hasTablet || role === 'mia') {
    tabletGroup = new THREE.Group();
    tabletGroup.position.set(0, -0.03, 0.08);
    tabletGroup.rotation.set(-0.55, 0, 0);
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.02), beltMat);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    screen.position.z = 0.012;
    tabletGroup.add(chassis, screen);
    tabletGroup.visible = Boolean(options?.hasTablet);
    rightArm.hand.add(tabletGroup);
  }

  let keysGroup: THREE.Group | undefined;
  if (options?.hasKeys || role === 'razor') {
    keysGroup = new THREE.Group();
    keysGroup.position.set(0, -0.05, 0.04);
    const fob = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.062, 0.014), beltMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12), chromeMat);
    ring.position.y = 0.038;
    keysGroup.add(fob, ring);
    keysGroup.visible = Boolean(options?.hasKeys);
    rightArm.hand.add(keysGroup);
  }

  let phoneGroup: THREE.Group | undefined;
  if (options?.hasPhone || role === 'razor' || role === 'mia') {
    phoneGroup = new THREE.Group();
    phoneGroup.position.set(0, -0.02, 0.04);
    const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.115, 0.014), beltMat);
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.046, 0.092),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
    );
    phoneScreen.position.z = 0.008;
    phoneGroup.add(phoneBody, phoneScreen);
    phoneGroup.visible = Boolean(options?.hasPhone);
    rightArm.hand.add(phoneGroup);
  }

  return {
    role,
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightHand: rightArm.hand,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    flashlightLight,
    flashlightBeam,
    tabletGroup,
    keysGroup,
    handcuffsGroup,
    phoneGroup,
    baseHipY,
  };
}

export interface CharacterPoseOptions {
  /** Normalized progress 0..1 for one-shot actions (open_door, enter_car, exit_car, frustrated_slam_hood) */
  actionT?: number;
  /** Steering wheel turn in radians for drive_steer */
  steerRad?: number;
  /** Which door side is being interacted with (+1 = left/driver, -1 = right/passenger) */
  doorSide?: 1 | -1;
}

/**
 * Smoothly updates every skeletal joint on a CharacterRig via exponential damping.
 * Zero per-frame allocations.
 */
export function updateCharacterRig(
  rig: CharacterRig,
  state: CharacterAnimState,
  t: number,
  dt: number,
  opts?: CharacterPoseOptions,
): void {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const actionT = opts?.actionT ?? 0;
  const steerRad = opts?.steerRad ?? 0;
  const doorSide = opts?.doorSide ?? 1;

  // Target joint angles
  let hipY = rig.baseHipY;
  let hipZ = 0;
  let spineX = 0;
  let spineY = 0;
  let headX = 0;
  let headY = 0;

  let lShX = 0;
  let lShZ = 0.09;
  let lElX = -0.14;

  let rShX = 0;
  let rShZ = -0.09;
  let rElX = -0.14;

  let lHipX = 0;
  let lHipZ = 0;
  let lKneeX = 0.04;

  let rHipX = 0;
  let rHipZ = 0;
  let rKneeX = 0.04;

  let damp = 11;

  switch (state) {
    case 'idle': {
      const breathe = Math.sin(t * 2.1);
      hipY = rig.baseHipY + breathe * 0.008;
      spineX = 0.02 + breathe * 0.015;
      headY = Math.sin(t * 0.7) * 0.14;
      lShX = 0.04;
      lShZ = 0.1;
      lElX = -0.18;
      rShX = 0.04;
      rShZ = -0.1;
      rElX = -0.18;
      break;
    }

    case 'stance': {
      // Confident Blacklist rival hero stance beside their car (crossed/akimbo streetwear pose)
      const sway = Math.sin(t * 1.4);
      hipY = rig.baseHipY - 0.02;
      spineY = -0.18 + sway * 0.04;
      spineX = -0.04;
      headY = 0.2 + sway * 0.05;
      lHipZ = 0.12;
      rHipZ = -0.12;
      lHipX = -0.06;
      rHipX = 0.08;
      lShX = -0.42;
      lShZ = 0.32;
      lElX = -1.15;
      rShX = -0.35;
      rShZ = -0.28;
      rElX = -1.05;
      break;
    }

    case 'walk': {
      const freq = 5.8;
      const ph = t * freq;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      hipY = rig.baseHipY - 0.015 + Math.abs(c) * 0.032;
      spineX = 0.06;
      spineY = -s * 0.08;
      lHipX = s * 0.56;
      rHipX = -s * 0.56;
      lKneeX = Math.max(0.05, -c * 0.65);
      rKneeX = Math.max(0.05, c * 0.65);
      lShX = -s * 0.44;
      rShX = s * 0.44;
      lElX = -0.22 - Math.max(0, -s) * 0.35;
      rElX = -0.22 - Math.max(0, s) * 0.35;
      damp = 16;
      break;
    }

    case 'run': {
      const freq = 10.6;
      const ph = t * freq;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      hipY = rig.baseHipY - 0.055 + Math.abs(c) * 0.065;
      spineX = 0.24;
      spineY = -s * 0.16;
      headX = -0.16;
      lHipX = s * 0.98;
      rHipX = -s * 0.98;
      lKneeX = Math.max(0.12, -c * 1.15 + 0.28);
      rKneeX = Math.max(0.12, c * 1.15 + 0.28);
      lShX = -s * 0.92;
      rShX = s * 0.92;
      lElX = -1.25;
      rElX = -1.25;
      damp = 20;
      break;
    }

    case 'arrest_walk': {
      const ph = t * 5.2;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      hipY = rig.baseHipY - 0.01 + Math.abs(c) * 0.025;
      spineX = 0.07;
      lHipX = s * 0.46;
      rHipX = -s * 0.46;
      lKneeX = Math.max(0.04, -c * 0.52);
      rKneeX = Math.max(0.04, c * 0.52);
      // Right hand aims tactical flashlight forward, left hand raises handcuffs!
      rShX = -1.18 + Math.sin(t * 2.2) * 0.06;
      rShZ = -0.08;
      rElX = -0.32;
      lShX = -0.78;
      lShZ = 0.18;
      lElX = -0.82;
      damp = 15;
      break;
    }

    case 'open_door': {
      // Reaches toward door handle and pulls it smoothly outward
      const reach = Math.sin(Math.min(1, actionT) * Math.PI);
      hipY = rig.baseHipY - 0.03 * reach;
      spineY = doorSide * 0.22 * reach;
      spineX = 0.12 * reach;
      if (doorSide > 0) {
        rShX = -0.95 * reach;
        rShZ = -0.22 * reach;
        rElX = -0.45 * reach;
      } else {
        lShX = -0.95 * reach;
        lShZ = 0.22 * reach;
        lElX = -0.45 * reach;
      }
      damp = 16;
      break;
    }

    case 'enter_car': {
      // Ducks head under roof rail, steps one leg in, then lowers smoothly onto the bucket seat
      const p = THREE.MathUtils.clamp(actionT, 0, 1);
      const crouch = Math.sin(p * Math.PI);
      hipY = THREE.MathUtils.lerp(rig.baseHipY, rig.baseHipY * 0.58, p) - crouch * 0.1;
      spineX = crouch * 0.48 + p * 0.12;
      headX = crouch * 0.34;
      lHipX = -p * 1.38 - crouch * 0.25;
      rHipX = -p * 1.38 + (1 - p) * 0.15;
      lKneeX = p * 1.28 + crouch * 0.3;
      rKneeX = p * 1.28;
      lShX = -0.75 * p - crouch * 0.25;
      rShX = -0.75 * p - crouch * 0.25;
      lElX = -0.65 * p;
      rElX = -0.65 * p;
      damp = 18;
      break;
    }

    case 'exit_car': {
      // Reverse of enter_car: swings legs out of seat, ducks under roofline, rises to standing!
      const p = THREE.MathUtils.clamp(actionT, 0, 1);
      const crouch = Math.sin(p * Math.PI);
      hipY = THREE.MathUtils.lerp(rig.baseHipY * 0.58, rig.baseHipY, p) - crouch * 0.1;
      spineX = crouch * 0.44 + (1 - p) * 0.12;
      headX = crouch * 0.3;
      lHipX = -(1 - p) * 1.35;
      rHipX = -(1 - p) * 1.35;
      lKneeX = (1 - p) * 1.22 + crouch * 0.28;
      rKneeX = (1 - p) * 1.22;
      lShX = -(1 - p) * 0.72;
      rShX = -(1 - p) * 0.72;
      lElX = -(1 - p) * 0.65;
      rElX = -(1 - p) * 0.65;
      damp = 18;
      break;
    }

    case 'drive_steer': {
      // Seated inside driver bucket seat, both hands gripping the steering wheel
      hipY = rig.baseHipY * 0.56;
      hipZ = -0.04;
      spineX = -0.14; // reclined slightly into bucket seat
      headX = 0.06;
      headY = -steerRad * 0.24;
      lHipX = -1.42;
      rHipX = -1.42;
      lKneeX = 1.28;
      rKneeX = 1.24;
      lShX = -1.08 - steerRad * 0.22;
      lShZ = -0.16;
      lElX = -0.62;
      rShX = -1.08 + steerRad * 0.22;
      rShZ = 0.16;
      rElX = -0.62;
      damp = 18;
      break;
    }

    case 'passenger_sit': {
      // Seated braced in passenger seat during high-speed escape
      hipY = rig.baseHipY * 0.56;
      hipZ = -0.04;
      spineX = -0.12;
      headY = Math.sin(t * 1.9) * 0.24;
      lHipX = -1.42;
      rHipX = -1.42;
      lKneeX = 1.28;
      rKneeX = 1.28;
      lShX = -0.58;
      lShZ = 0.12;
      lElX = -0.95;
      rShX = -0.65;
      rShZ = -0.14;
      rElX = -0.88;
      damp = 16;
      break;
    }

    case 'lean_window': {
      // Razor seated in driver seat, leaning left arm out open window taunting player!
      hipY = rig.baseHipY * 0.56;
      spineX = -0.06;
      spineY = 0.28;
      headY = 0.45 + Math.sin(t * 3.1) * 0.08;
      lHipX = -1.4;
      rHipX = -1.4;
      lKneeX = 1.25;
      rKneeX = 1.25;
      lShX = -0.92;
      lShZ = 0.65;
      lElX = -0.45 + Math.sin(t * 4.2) * 0.16;
      rShX = -1.02;
      rShZ = 0.14;
      rElX = -0.6;
      damp = 14;
      break;
    }

    case 'frustrated_slam_hood': {
      // Wind up both arms then slam fists down onto the smoking hood with angry head shake!
      const p = THREE.MathUtils.clamp(actionT, 0, 1);
      if (p < 0.36) {
        const w = p / 0.36;
        hipY = rig.baseHipY - 0.02 * w;
        spineX = -0.16 * w;
        lShX = -2.25 * w;
        rShX = -2.25 * w;
        lElX = -0.75 * w;
        rElX = -0.75 * w;
      } else if (p < 0.54) {
        const slam = (p - 0.36) / 0.18;
        hipY = rig.baseHipY - 0.1 * slam;
        spineX = THREE.MathUtils.lerp(-0.16, 0.42, slam);
        headX = 0.32 * slam;
        lShX = THREE.MathUtils.lerp(-2.25, -1.05, slam);
        rShX = THREE.MathUtils.lerp(-2.25, -1.05, slam);
        lElX = -0.22;
        rElX = -0.22;
      } else {
        // Hold hands on hood shaking head in disbelief
        const hold = (p - 0.54) / 0.46;
        hipY = rig.baseHipY - 0.09;
        spineX = 0.36;
        headX = 0.24;
        headY = Math.sin(hold * Math.PI * 3.5) * 0.32;
        lShX = -1.05;
        rShX = -1.05;
        lElX = -0.25;
        rElX = -0.25;
      }
      damp = 24;
      break;
    }

    case 'taunt': {
      // Razor's arrogant key-dangling smirk & mocking gesture
      const wave = Math.sin(t * 4.2);
      hipY = rig.baseHipY - 0.01;
      spineY = -0.18 + Math.sin(t * 1.8) * 0.08;
      spineX = -0.05;
      headY = 0.16 + Math.sin(t * 2.4) * 0.12;
      rShX = -1.32 + wave * 0.14;
      rShZ = -0.24;
      rElX = -0.65 + wave * 0.22;
      lShX = -0.28;
      lShZ = 0.35;
      lElX = -1.05;
      lHipZ = 0.08;
      rHipZ = -0.08;
      damp = 15;
      break;
    }

    case 'hold_tablet': {
      // Mia holding out the glowing Safehouse dealership tablet/clipboard
      hipY = rig.baseHipY + Math.sin(t * 2.0) * 0.006;
      spineY = 0.1;
      headY = -0.08 + Math.sin(t * 1.1) * 0.12;
      rShX = -0.92;
      rShZ = 0.12;
      rElX = -0.78;
      lShX = -0.56;
      lShZ = 0.14;
      lElX = -0.92;
      damp = 14;
      break;
    }

    case 'handcuffed': {
      // Arms restrained cleanly behind back, slight resigned forward lean during arrest
      const breathe = Math.sin(t * 2.4);
      hipY = rig.baseHipY - 0.015 + breathe * 0.005;
      spineX = 0.14;
      headX = 0.22;
      headY = Math.sin(t * 0.9) * 0.16;
      lShX = 0.48;
      lShZ = -0.18;
      lElX = -0.82;
      rShX = 0.48;
      rShZ = 0.18;
      rElX = -0.82;
      lHipZ = 0.05;
      rHipZ = -0.05;
      damp = 14;
      break;
    }

    case 'phone_call': {
      // Grounded phone/radio call to ear (Razor tipping off dispatch / Mia calling her car-lot contact)
      const breathe = Math.sin(t * 2.0);
      hipY = rig.baseHipY + breathe * 0.006;
      spineY = -0.12 + Math.sin(t * 1.1) * 0.05;
      headX = -0.04;
      headY = 0.14 + Math.sin(t * 1.5) * 0.08;
      rShX = -1.72;
      rShZ = -0.28;
      rElX = -1.48;
      lShX = 0.08;
      lShZ = 0.14;
      lElX = -0.35;
      damp = 15;
      break;
    }
  }

  rig.hips.position.y = THREE.MathUtils.damp(rig.hips.position.y, hipY, damp, clampedDt);
  rig.hips.position.z = THREE.MathUtils.damp(rig.hips.position.z, hipZ, damp, clampedDt);
  rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, spineX, damp, clampedDt);
  rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, spineY, damp, clampedDt);
  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headX, damp, clampedDt);
  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headY, damp, clampedDt);

  rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, lShX, damp, clampedDt);
  rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, lShZ, damp, clampedDt);
  rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, lElX, damp, clampedDt);

  rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, rShX, damp, clampedDt);
  rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, rShZ, damp, clampedDt);
  rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, rElX, damp, clampedDt);

  rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, lHipX, damp, clampedDt);
  rig.leftHip.rotation.z = THREE.MathUtils.damp(rig.leftHip.rotation.z, lHipZ, damp, clampedDt);
  rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKneeX, damp, clampedDt);

  rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, rHipX, damp, clampedDt);
  rig.rightHip.rotation.z = THREE.MathUtils.damp(rig.rightHip.rotation.z, rHipZ, damp, clampedDt);
  rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKneeX, damp, clampedDt);
}

export function disposeCharacterRig(rig: CharacterRig): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m);
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}
