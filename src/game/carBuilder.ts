import * as THREE from 'three';
import {
  createCarLiveryTexture,
  createPoliceLiveryTexture,
  getContactShadowTexture,
} from './textures';
import type { CarSpec, CarUpgrades, CarVisuals } from './types';

export interface BuiltCarRig {
  group: THREE.Group;
  frontLeftWheel: THREE.Group;
  frontRightWheel: THREE.Group;
  rearLeftWheel: THREE.Group;
  rearRightWheel: THREE.Group;
  wheelRadius: number;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  brakeLights: THREE.MeshStandardMaterial;
  reverseLights: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Group;
  nitroFlames: THREE.Mesh[];
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  baseBodyEmissive: THREE.Color;
  baseBodyEmissiveIntensity: number;
  aeroMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  exhaustGlowMat?: THREE.MeshStandardMaterial;
  underglowMat?: THREE.MeshBasicMaterial;
  lightBarRed?: THREE.MeshStandardMaterial;
  lightBarBlue?: THREE.MeshStandardMaterial;
}

let cachedBeamTexture: THREE.CanvasTexture | null = null;
let cachedHaloTexture: THREE.CanvasTexture | null = null;
let cachedUnderglowTexture: THREE.CanvasTexture | null = null;

function getUnderglowTexture(): THREE.CanvasTexture {
  if (cachedUnderglowTexture) return cachedUnderglowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 10, 64, 128, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  cachedUnderglowTexture = new THREE.CanvasTexture(canvas);
  cachedUnderglowTexture.colorSpace = THREE.SRGBColorSpace;
  cachedUnderglowTexture.needsUpdate = true;
  return cachedUnderglowTexture;
}

function getHeadlightBeamTexture(): THREE.CanvasTexture {
  if (cachedBeamTexture) return cachedBeamTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Soft longitudinal beam fade: bright near lens (top of open cone), fading smoothly to 0
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(245, 251, 255, 0.52)');
  grad.addColorStop(0.22, 'rgba(220, 242, 255, 0.24)');
  grad.addColorStop(0.6, 'rgba(186, 230, 253, 0.08)');
  grad.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  cachedBeamTexture = new THREE.CanvasTexture(canvas);
  cachedBeamTexture.colorSpace = THREE.SRGBColorSpace;
  cachedBeamTexture.needsUpdate = true;
  return cachedBeamTexture;
}

function getHeadlightHaloTexture(): THREE.CanvasTexture {
  if (cachedHaloTexture) return cachedHaloTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.28, 'rgba(218, 244, 255, 0.45)');
  grad.addColorStop(0.65, 'rgba(125, 211, 252, 0.12)');
  grad.addColorStop(1.0, 'rgba(125, 211, 252, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  cachedHaloTexture = new THREE.CanvasTexture(canvas);
  cachedHaloTexture.colorSpace = THREE.SRGBColorSpace;
  cachedHaloTexture.needsUpdate = true;
  return cachedHaloTexture;
}

/**
 * Normalizes ExtrudeGeometry UVs across its post-rotation Z/Y bounding box
 * so vinyl liveries wrap cleanly along the car's sculpted profile.
 */
function normalizeProfileUVs(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;
  const spanZ = Math.max(0.001, box.max.z - box.min.z);
  const spanY = Math.max(0.001, box.max.y - box.min.y);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const u = (z - box.min.z) / spanZ;
    const v = (y - box.min.y) / spanY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Smooth curved lower monocoque side profile in exact world coordinates:
 * X = longitudinal car Z (+halfL = front nose, -halfL = rear tail)
 * Y = exact height above road surface (y = 0 is asphalt)
 */
function makeLuxuryBodyProfile(halfL: number, spec: CarSpec): THREE.Shape {
  const isHatch = spec.bodyStyle === 'hatch';
  const noseTipY = spec.bodyStyle === 'exotic' ? 0.30 : isHatch ? 0.38 : 0.33;
  const hoodCrestY = spec.bodyStyle === 'exotic' ? 0.56 : isHatch ? 0.68 : 0.62;
  const cowlY = spec.bodyStyle === 'exotic' ? 0.72 : isHatch ? 0.80 : 0.76;
  const haunchY = spec.bodyStyle === 'exotic' ? 0.84 : isHatch ? 0.88 : 0.85;
  const tailDeckY = isHatch ? 0.86 : 0.80;

  const s = new THREE.Shape();
  // Start at low front splitter base
  s.moveTo(halfL * 0.94, 0.21);
  // Swept aerodynamic nose lip curving smoothly up to the hood edge
  s.quadraticCurveTo(halfL * 1.03, 0.26, halfL * 1.0, noseTipY + 0.08);
  // Low sculpted hood sloping up toward the windshield cowl
  s.bezierCurveTo(
    halfL * 0.92,
    hoodCrestY,
    halfL * 0.56,
    cowlY - 0.03,
    halfL * 0.24,
    cowlY,
  );
  // Sleek waist & rising muscular rear haunch shoulder
  s.bezierCurveTo(
    -halfL * 0.06,
    cowlY + 0.02,
    -halfL * 0.38,
    haunchY + 0.03,
    -halfL * 0.72,
    haunchY,
  );
  // Fastback tail deck tapering cleanly to rear Kammback edge
  s.quadraticCurveTo(-halfL * 0.94, tailDeckY, -halfL * 1.0, tailDeckY - 0.12);
  // Rear fascia vertical undercut down to diffuser line
  s.quadraticCurveTo(-halfL * 1.01, 0.42, -halfL * 0.94, 0.25);
  // Underbody floorpan hugging road clearance forward to chin splitter
  s.lineTo(-halfL * 0.76, 0.20);
  s.lineTo(halfL * 0.78, 0.20);
  s.closePath();
  return s;
}

/**
 * Smooth teardrop fastback greenhouse profile (windshield -> low curved roof -> fastback rear glass).
 */
function makeGreenhouseProfile(halfL: number, roofPeakY: number, spec: CarSpec): THREE.Shape {
  const isHatch = spec.bodyStyle === 'hatch';
  const s = new THREE.Shape();
  const baseY = 0.72;
  const frontFootZ = halfL * 0.28;
  const rearFootZ = isHatch ? -halfL * 0.86 : -halfL * 0.74;

  s.moveTo(frontFootZ, baseY);
  // Strongly raked aerodynamic windshield
  s.bezierCurveTo(
    halfL * 0.14,
    baseY + (roofPeakY - baseY) * 0.56,
    halfL * 0.02,
    roofPeakY - 0.01,
    -halfL * 0.08,
    roofPeakY,
  );
  // Flowing fastback roofline sweeping smoothly into the rear deck
  if (isHatch) {
    s.bezierCurveTo(
      -halfL * 0.42,
      roofPeakY,
      -halfL * 0.68,
      roofPeakY - 0.06,
      rearFootZ,
      baseY + 0.06,
    );
  } else {
    s.bezierCurveTo(
      -halfL * 0.30,
      roofPeakY + 0.01,
      -halfL * 0.54,
      roofPeakY - 0.12,
      rearFootZ,
      baseY + 0.04,
    );
  }
  s.lineTo(frontFootZ, baseY);
  s.closePath();
  return s;
}

/**
 * Sculpted flared fender haunch (front or rear) that wraps smoothly above the wheel arch.
 */
function makeFenderHaunchProfile(
  zStart: number,
  zEnd: number,
  archCenterZ: number,
  archRadius: number,
  crestY: number,
): THREE.Shape {
  const s = new THREE.Shape();
  const bottomY = 0.21;
  const archCenterY = 0.36;
  const zMin = Math.min(zStart, zEnd);
  const zMax = Math.max(zStart, zEnd);
  const archBackZ = Math.max(zMin + 0.05, archCenterZ - archRadius);
  const archFrontZ = Math.min(zMax - 0.05, archCenterZ + archRadius);
  const safeCrestY = Math.max(crestY, archCenterY + archRadius + 0.045);

  s.moveTo(zMin, bottomY);
  s.lineTo(archBackZ, bottomY);
  s.lineTo(archBackZ, archCenterY);
  // Semicircular wheel-arch cutout arching cleanly above the spinning tire
  s.absarc(archCenterZ, archCenterY, archRadius, Math.PI, 0, true);
  s.lineTo(archFrontZ, bottomY);
  s.lineTo(zMax, bottomY);
  // Smooth outer shoulder rising strictly above the wheel arch cutout
  s.quadraticCurveTo(zMax + 0.015, safeCrestY * 0.78, archFrontZ, safeCrestY - 0.01);
  s.quadraticCurveTo(archCenterZ, safeCrestY + 0.055, archBackZ, safeCrestY - 0.01);
  s.quadraticCurveTo(zMin - 0.015, safeCrestY * 0.76, zMin, bottomY);
  s.closePath();
  return s;
}

/**
 * Sculpted hood power-dome longitudinal profile.
 */
function makeHoodDomeProfile(halfL: number, spec: CarSpec): THREE.Shape {
  const noseY = spec.bodyStyle === 'exotic' ? 0.50 : 0.55;
  const cowlY = spec.bodyStyle === 'exotic' ? 0.75 : 0.79;
  const s = new THREE.Shape();
  s.moveTo(halfL * 0.88, noseY - 0.06);
  s.quadraticCurveTo(halfL * 0.62, cowlY - 0.04, halfL * 0.25, cowlY + 0.025);
  s.lineTo(halfL * 0.24, cowlY - 0.06);
  s.lineTo(halfL * 0.86, noseY - 0.11);
  s.closePath();
  return s;
}

/**
 * Airfoil wing section for the sculpted GT rear spoiler.
 */
function makeWingAirfoilShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.14, 0.01);
  s.quadraticCurveTo(0.02, 0.045, -0.15, 0.03);
  s.lineTo(-0.16, 0.002);
  s.quadraticCurveTo(0.02, -0.015, 0.14, -0.008);
  s.closePath();
  return s;
}

export function buildVehicleMesh(
  spec: CarSpec,
  visuals: CarVisuals,
  options?: {
    policeVariant?: 'civic' | 'state' | 'corvette' | 'cross' | 'rhino';
    maxAniso?: number;
    upgrades?: CarUpgrades;
  },
): BuiltCarRig {
  const group = new THREE.Group();
  const maxAniso = options?.maxAniso ?? 8;
  const isRhino = options?.policeVariant === 'rhino';
  const bodyScaleW =
    visuals.bodyKit === 'widebody' ? 1.07 : visuals.bodyKit === 'street' ? 1.03 : 1.0;

  const w = (isRhino ? 2.2 : spec.width) * bodyScaleW;
  const l = isRhino ? 4.9 : spec.length;
  const h = isRhino ? 1.85 : Math.min(1.36, spec.height);
  const halfL = l * 0.5;

  // =========================================================================
  // 1. LUXURY METALLIC CLEARCOAT & PERFORMANCE MATERIALS
  // =========================================================================
  let bodyMat: THREE.MeshPhysicalMaterial;
  let accentBodyMat: THREE.MeshPhysicalMaterial;

  if (options?.policeVariant) {
    const tex = createPoliceLiveryTexture(
      options.policeVariant === 'rhino' ? 'state' : options.policeVariant,
      maxAniso,
    );
    bodyMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.24,
      metalness: 0.45,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    });
    accentBodyMat = new THREE.MeshPhysicalMaterial({
      color: options.policeVariant === 'cross' ? 0x16191f : 0xe5e7eb,
      roughness: 0.22,
      metalness: 0.5,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    });
  } else {
    const useLivery = visuals.vinyl !== 'none';
    const tex = useLivery ? createCarLiveryTexture(visuals, maxAniso) : null;
    const isMatte = visuals.finish === 'matte';
    const isMetallic = visuals.finish === 'metallic';
    const isNeon = visuals.finish === 'neon';
    const basePaint = new THREE.Color(visuals.paintColor);
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: useLivery ? 0xffffff : basePaint,
      map: tex,
      emissive: isNeon ? basePaint : new THREE.Color(0x000000),
      emissiveIntensity: isNeon ? 0.24 : 0,
      roughness: isMatte ? 0.58 : isNeon ? 0.12 : isMetallic ? 0.18 : 0.13,
      metalness: isMatte ? 0.2 : isNeon ? 0.68 : isMetallic ? 0.78 : 0.38,
      clearcoat: isMatte ? 0.12 : 1.0,
      clearcoatRoughness: isMatte ? 0.55 : 0.04,
      envMapIntensity: isMatte ? 0.85 : isNeon ? 1.7 : 1.55,
    });
    accentBodyMat = new THREE.MeshPhysicalMaterial({
      color: basePaint,
      emissive: isNeon ? basePaint : new THREE.Color(0x000000),
      emissiveIntensity: isNeon ? 0.24 : 0,
      roughness: isMatte ? 0.58 : isNeon ? 0.12 : isMetallic ? 0.18 : 0.13,
      metalness: isMatte ? 0.2 : isNeon ? 0.68 : isMetallic ? 0.78 : 0.38,
      clearcoat: isMatte ? 0.12 : 1.0,
      clearcoatRoughness: isMatte ? 0.55 : 0.04,
      envMapIntensity: isMatte ? 0.85 : isNeon ? 1.7 : 1.55,
    });
  }

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x13161c,
    roughness: 0.32,
    metalness: 0.42,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.15,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0d0f14,
    roughness: 0.76,
    metalness: 0.22,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf6,
    roughness: 0.12,
    metalness: 0.96,
    envMapIntensity: 1.65,
  });

  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.2,
    metalness: 0.9,
    envMapIntensity: 1.4,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d16,
    roughness: 0.05,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
    transparent: true,
    opacity: Math.max(0.68, Math.min(0.95, 0.58 + visuals.windowTint * 0.42)),
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.9,
    metalness: 0.05,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: 0xdff5ff,
    emissiveIntensity: 3.1,
    roughness: 0.08,
    metalness: 0.1,
  });

  const projectorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d4,
    emissiveIntensity: 3.6,
    roughness: 0.06,
    metalness: 0.1,
  });

  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff1628,
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.12,
  });

  const reverseLights = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.08,
    roughness: 0.16,
    metalness: 0.12,
  });

  // Wheel sizing & track dimensions (exact road contact at y = 0!)
  const wheelRadius = isRhino ? 0.44 : 0.36;
  const frontWheelThick = isRhino ? 0.32 : 0.25;
  const rearWheelThick = isRhino ? 0.34 : 0.30; // Staggered wider rear rubber
  const axleFrontZ = l * 0.305;
  const axleRearZ = -l * 0.305;
  const trackFrontX = w * 0.455;
  const trackRearX = w * 0.468;

  // =========================================================================
  // 2. SCULPTED AERODYNAMIC BODY SHELL, FENDERS & HOOD
  // =========================================================================
  if (isRhino) {
    // Armored Police SUV Rhino
    const hull = new THREE.Mesh(new THREE.BoxGeometry(w, 0.96, l), bodyMat);
    hull.position.set(0, 0.86, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.56, 0.24), trimMat);
    bullbar.position.set(0, 0.62, halfL + 0.14);
    group.add(bullbar);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.68, l * 0.6), glassMat);
    cabin.position.set(0, 1.62, -l * 0.08);
    cabin.castShadow = true;
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.08, l * 0.62), bodyMat);
    roof.position.set(0, 1.98, -l * 0.08);
    group.add(roof);
  } else {
    // 2A. Sculpted Lower Aerodynamic Monocoque Fuselage
    const mainDepth = w * 0.72;
    const bodyProfile = makeLuxuryBodyProfile(halfL, spec);
    const hullGeo = new THREE.ExtrudeGeometry(bodyProfile, {
      depth: mainDepth,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.075,
      bevelSegments: 5,
      curveSegments: 24,
    });
    // Keep exact Y above ground (only center extrusion depth along Z before rotating to X)
    hullGeo.translate(0, 0, -mainDepth * 0.5);
    hullGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(hullGeo);

    const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    group.add(hullMesh);

    // 2B. Sculpted Wide Flared Front & Rear Fenders (Wheel Arches)
    const archR = wheelRadius + 0.044;
    const frontFenderShape = makeFenderHaunchProfile(
      axleFrontZ - 0.62,
      halfL * 0.96,
      axleFrontZ,
      archR,
      0.80,
    );
    const rearFenderShape = makeFenderHaunchProfile(
      -halfL * 0.96,
      axleRearZ + 0.66,
      axleRearZ,
      archR + 0.012,
      0.86,
    );

    const fenderDepth = 0.12;
    const frontFenderGeo = new THREE.ExtrudeGeometry(frontFenderShape, {
      depth: fenderDepth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 20,
    });
    frontFenderGeo.translate(0, 0, -fenderDepth * 0.5);
    frontFenderGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(frontFenderGeo);

    const rearFenderGeo = new THREE.ExtrudeGeometry(rearFenderShape, {
      depth: fenderDepth + 0.03,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.045,
      bevelSegments: 4,
      curveSegments: 20,
    });
    rearFenderGeo.translate(0, 0, -(fenderDepth + 0.03) * 0.5);
    rearFenderGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(rearFenderGeo);

    const wheelWellMat = new THREE.MeshStandardMaterial({
      color: 0x090b0f,
      roughness: 0.92,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const wheelWellGeo = new THREE.CylinderGeometry(
      archR - 0.005,
      archR - 0.005,
      0.34,
      20,
      1,
      true,
      0,
      Math.PI,
    );
    wheelWellGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const fFender = new THREE.Mesh(frontFenderGeo, bodyMat);
      fFender.position.set(side * (w * 0.425), 0, 0);
      fFender.castShadow = true;
      fFender.receiveShadow = true;
      group.add(fFender);

      const rFender = new THREE.Mesh(rearFenderGeo, bodyMat);
      rFender.position.set(side * (w * 0.435), 0, 0);
      rFender.castShadow = true;
      rFender.receiveShadow = true;
      group.add(rFender);

      // Dark recessed wheel-well liners (no gaps visible behind wheels)
      const fWell = new THREE.Mesh(wheelWellGeo, wheelWellMat);
      fWell.position.set(side * (w * 0.36), wheelRadius, axleFrontZ);
      group.add(fWell);

      const rWell = new THREE.Mesh(wheelWellGeo, wheelWellMat);
      rWell.position.set(side * (w * 0.36), wheelRadius, axleRearZ);
      group.add(rWell);

      // Sculpted carbon front-fender aero air curtain behind front wheel
      const fVent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.16), carbonMat);
      fVent.position.set(side * (w * 0.485), 0.44, axleFrontZ - 0.52);
      fVent.rotation.y = side * 0.14;
      group.add(fVent);

      // Deep sculpted carbon side intake scoop ahead of rear haunch
      const sideScoop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.48), carbonMat);
      sideScoop.position.set(side * (w * 0.465), 0.50, axleRearZ + 0.64);
      sideScoop.rotation.y = -side * 0.12;
      group.add(sideScoop);

      // Sleek flush door handle blade
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.22), darkChromeMat);
      handle.position.set(side * (w * 0.49), 0.72, -0.08);
      group.add(handle);
    }

    // 2C. Sculpted Hood Power Dome & Optional Vented / Carbon Hood Package
    const hoodStyle =
      visuals.hoodStyle ??
      (spec.bodyStyle === 'exotic' || spec.bodyStyle === 'gtr' ? 'vented' : 'stock');
    const hoodDomeDepth = w * 0.48;
    const hoodDomeGeo = new THREE.ExtrudeGeometry(makeHoodDomeProfile(halfL, spec), {
      depth: hoodDomeDepth,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.035,
      bevelSegments: 3,
      curveSegments: 14,
    });
    hoodDomeGeo.translate(0, 0, -hoodDomeDepth * 0.5);
    hoodDomeGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(hoodDomeGeo);
    const hoodDome = new THREE.Mesh(
      hoodDomeGeo,
      hoodStyle === 'carbon' && !options?.policeVariant ? carbonMat : bodyMat,
    );
    hoodDome.castShadow = true;
    hoodDome.receiveShadow = true;
    group.add(hoodDome);

    if (hoodStyle === 'vented' || hoodStyle === 'carbon') {
      for (const side of [-1, 1]) {
        // Recessed dark carbon hood heat-extractor vents
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.44), carbonMat);
        vent.position.set(side * (w * 0.20), 0.71, halfL * 0.52);
        vent.rotation.x = 0.17;
        vent.rotation.z = -side * 0.06;
        group.add(vent);

        // Subtle chrome/satin hood louver slats
        for (let sIdx = 0; sIdx < 3; sIdx++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.04), darkChromeMat);
          slat.position.set(
            side * (w * 0.20),
            0.73 - sIdx * 0.017,
            halfL * 0.46 + sIdx * 0.11,
          );
          slat.rotation.x = 0.22;
          group.add(slat);
        }
      }
    }

    // 2D. Tapered Fastback Teardrop Greenhouse Cabin + Interior + Pillars + Mirrors
    const roofPeakY = Math.max(1.18, h);
    const greenhouseDepth = w * 0.42;
    const greenhouseGeo = new THREE.ExtrudeGeometry(
      makeGreenhouseProfile(halfL, roofPeakY, spec),
      {
        depth: greenhouseDepth,
        bevelEnabled: true,
        bevelThickness: 0.23,
        bevelSize: 0.11,
        bevelSegments: 5,
        curveSegments: 22,
      },
    );
    greenhouseGeo.translate(0, 0, -greenhouseDepth * 0.5);
    greenhouseGeo.rotateY(-Math.PI / 2);
    const greenhouseMesh = new THREE.Mesh(greenhouseGeo, glassMat);
    greenhouseMesh.castShadow = true;
    group.add(greenhouseMesh);

    // Subtle dark cockpit interior & twin bucket seats visible behind tinted glass
    const cockpitTub = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, 0.34, l * 0.34),
      interiorMat,
    );
    cockpitTub.position.set(0, 0.85, -0.14);
    group.add(cockpitTub);

    for (const side of [-1, 1]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.14), interiorMat);
      seatBack.position.set(side * 0.28, 0.96, -0.32);
      seatBack.rotation.x = -0.22;
      group.add(seatBack);
    }

    // Sleek sculpted roof panel skin (painted / metallic panoramic arch)
    const roofShape = new THREE.Shape();
    roofShape.moveTo(halfL * 0.03, roofPeakY - 0.035);
    roofShape.quadraticCurveTo(-halfL * 0.16, roofPeakY + 0.03, -halfL * 0.42, roofPeakY - 0.03);
    roofShape.lineTo(-halfL * 0.40, roofPeakY - 0.06);
    roofShape.quadraticCurveTo(-halfL * 0.16, roofPeakY - 0.008, halfL * 0.02, roofPeakY - 0.055);
    roofShape.closePath();

    const roofDepth = w * 0.56;
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: roofDepth,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.015,
      bevelSegments: 3,
      curveSegments: 14,
    });
    roofGeo.translate(0, 0, -roofDepth * 0.5);
    roofGeo.rotateY(-Math.PI / 2);
    const roofPanel = new THREE.Mesh(roofGeo, accentBodyMat);
    roofPanel.castShadow = true;
    group.add(roofPanel);

    // Sculpted A-pillars, C-pillars, and aerodynamic dual-stalk wing mirrors
    for (const side of [-1, 1]) {
      // Raked A-pillar framing the front windshield
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.84), accentBodyMat);
      aPillar.position.set(side * (w * 0.35), roofPeakY - 0.20, halfL * 0.13);
      aPillar.rotation.x = -0.52;
      aPillar.rotation.z = side * 0.24;
      group.add(aPillar);

      // Swept fastback C-pillar sail
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.98), accentBodyMat);
      cPillar.position.set(side * (w * 0.36), roofPeakY - 0.21, -halfL * 0.54);
      cPillar.rotation.x = 0.40;
      cPillar.rotation.z = side * 0.22;
      group.add(cPillar);

      // Aerodynamic carbon mirror stalk + teardrop painted mirror cap
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.08), carbonMat);
      stalk.position.set(side * (w * 0.48), 0.82, halfL * 0.18);
      stalk.rotation.z = side * 0.24;
      group.add(stalk);

      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.085, 0.14), accentBodyMat);
      mirrorCap.position.set(side * (w * 0.545), 0.855, halfL * 0.165);
      mirrorCap.rotation.y = -side * 0.22;
      group.add(mirrorCap);
    }

    // Optional Roof Scoop
    if (visuals.roofScoop) {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.56), carbonMat);
      scoop.position.set(0, roofPeakY + 0.04, -halfL * 0.12);
      group.add(scoop);
    }
  }

  // =========================================================================
  // 3. CARBON AERO KIT: FRONT SPLITTER, GRILLE, SIDE SKIRTS & REAR DIFFUSER
  // =========================================================================
  const frontSplitter =
    visuals.frontSplitter ?? (visuals.bodyKit === 'widebody' ? 'carbon' : 'stock');
  const splitterW =
    w * (frontSplitter === 'race' ? 1.06 : frontSplitter === 'carbon' ? 1.02 : 0.96);
  const splitterLen = frontSplitter === 'race' ? 0.58 : frontSplitter === 'carbon' ? 0.44 : 0.26;
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(splitterW, frontSplitter === 'stock' ? 0.04 : 0.058, splitterLen),
    frontSplitter === 'stock' ? accentBodyMat : carbonMat,
  );
  splitter.position.set(0, 0.172, halfL + (frontSplitter === 'race' ? 0.04 : -0.05));
  group.add(splitter);

  // Front splitter side aero winglets (canards) & race support rods
  for (const side of [-1, 1]) {
    if (frontSplitter !== 'stock') {
      const canard = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, frontSplitter === 'race' ? 0.15 : 0.11, 0.36),
        carbonMat,
      );
      canard.position.set(side * (splitterW * 0.5), 0.23, halfL - 0.04);
      group.add(canard);
    }

    if (frontSplitter === 'race') {
      // Upper bumper dive plane + metallic splitter support rod
      const divePlane = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.24), carbonMat);
      divePlane.position.set(side * (w * 0.49), 0.36, halfL - 0.14);
      divePlane.rotation.z = side * 0.22;
      group.add(divePlane);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), chromeMat);
      rod.position.set(side * (w * 0.22), 0.27, halfL + 0.11);
      rod.rotation.x = -0.28;
      group.add(rod);
    }

    // Sculpted carbon side skirt + rear winglet
    const skirtMat = visuals.bodyKit === 'stock' ? accentBodyMat : carbonMat;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, l * 0.54), skirtMat);
    skirt.position.set(side * (w * 0.475), 0.185, 0);
    group.add(skirt);

    if (visuals.bodyKit !== 'stock') {
      const skirtFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.22), carbonMat);
      skirtFin.position.set(side * (w * 0.51), 0.23, axleRearZ + 0.42);
      group.add(skirtFin);
    }
  }

  // Wide low-slung front intake grille + brushed surround + twin outer brake ducts
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.20, 0.12), trimMat);
  grille.position.set(0, 0.34, halfL + 0.01);
  group.add(grille);

  const grilleSurround = new THREE.Mesh(new THREE.BoxGeometry(w * 0.50, 0.025, 0.13), chromeMat);
  grilleSurround.position.set(0, 0.44, halfL + 0.01);
  group.add(grilleSurround);

  for (const side of [-1, 1]) {
    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(w * 0.19, 0.17, 0.14), trimMat);
    sideIntake.position.set(side * (w * 0.35), 0.33, halfL - 0.04);
    sideIntake.rotation.y = side * 0.18;
    group.add(sideIntake);
  }

  // Sculpted carbon rear diffuser with 4 aerodynamic vertical strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.19, 0.30), carbonMat);
  diffuser.position.set(0, 0.24, -halfL + 0.06);
  group.add(diffuser);

  for (const fx of [-0.34, -0.12, 0.12, 0.34]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.34), carbonMat);
    fin.position.set(fx * w * 0.72, 0.23, -halfL + 0.02);
    group.add(fin);
  }

  // Quad brushed-titanium / performance heat-blued exhaust tips + glowing blue nitrous cones
  const upg = options?.upgrades;
  const perfPowerLevel = upg
    ? upg.engine + upg.turbo + upg.nitrous + upg.transmission
    : 0;
  const hasPerfGlow = !options?.policeVariant && perfPowerLevel > 0;
  const perfTierRatio = Math.min(1, perfPowerLevel / 12);
  const exhaustGlowColor =
    upg && upg.nitrous >= 2
      ? 0x00f0ff
      : upg && upg.turbo >= 2
        ? 0x38bdf8
        : 0xff6b2b;
  const exhaustGlowMat = hasPerfGlow
    ? new THREE.MeshStandardMaterial({
        color: exhaustGlowColor,
        emissive: exhaustGlowColor,
        emissiveIntensity: 0.75 + perfTierRatio * 1.45,
        roughness: 0.16,
        metalness: 0.85,
      })
    : undefined;

  const nitroFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: upg && upg.nitrous >= 3 ? 0x00f0ff : 0x38bdf8,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const exhaustOuterGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.27, 14);
  exhaustOuterGeo.rotateX(Math.PI / 2);
  const exhaustInnerGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.28, 12);
  exhaustInnerGeo.rotateX(Math.PI / 2);
  const exhaustRingGeo = new THREE.TorusGeometry(0.051, 0.009, 8, 16);

  for (const side of [-1, 1]) {
    for (const offset of [-0.072, 0.072]) {
      const pipe = new THREE.Mesh(exhaustOuterGeo, chromeMat);
      pipe.position.set(side * (w * 0.27) + offset, 0.25, -halfL - 0.04);
      group.add(pipe);

      const bore = new THREE.Mesh(exhaustInnerGeo, exhaustGlowMat ?? trimMat);
      bore.position.set(side * (w * 0.27) + offset, 0.25, -halfL - 0.05);
      group.add(bore);

      if (exhaustGlowMat) {
        const tipRing = new THREE.Mesh(exhaustRingGeo, exhaustGlowMat);
        tipRing.position.set(side * (w * 0.27) + offset, 0.25, -halfL - 0.175);
        group.add(tipRing);
      }
    }

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.115, 1.12, 10), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * (w * 0.27), 0.25, -halfL - 0.60);
    flame.visible = false;
    group.add(flame);
    nitroFlames.push(flame);
  }

  // Subtle illuminated rear performance spec badge on tuned cars (stage 1+ upgrades)
  if (hasPerfGlow && exhaustGlowMat && !isRhino) {
    const perfBadge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.03), exhaustGlowMat);
    perfBadge.position.set(w * 0.30, 0.56, -halfL - 0.025);
    group.add(perfBadge);
  }

  // =========================================================================
  // 4. GLOWING LED HEADLIGHTS + VOLUMETRIC FORWARD BEAMS + LED TAILLIGHTS
  // =========================================================================
  const headlightBeams = new THREE.Group();
  headlightBeams.name = 'headlightBeams';
  group.add(headlightBeams);

  const beamMat = new THREE.MeshBasicMaterial({
    map: getHeadlightBeamTexture(),
    color: 0xdff5ff,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    map: getHeadlightHaloTexture(),
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Tapered open cone pointing forward (+Z) and slightly downward toward asphalt
  const beamLength = 10.5;
  const beamGeo = new THREE.ConeGeometry(1.55, beamLength, 16, 1, true);
  // Shift apex to origin (top of cone is +beamLength/2) and point base along +Z
  beamGeo.translate(0, -beamLength * 0.5, 0);
  beamGeo.rotateX(-Math.PI / 2);

  for (const side of [-1, 1]) {
    const hlX = side * (w * 0.34);
    const hlY = isRhino ? 0.72 : 0.50;
    const hlZ = halfL - 0.08;

    // Smoked dark headlight housing
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.24), trimMat);
    hlHousing.position.set(hlX, hlY, hlZ);
    hlHousing.rotation.y = side * 0.22;
    group.add(hlHousing);

    // Sharp glowing LED DRL signature blade
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.032, 0.08), drlMat);
    drl.position.set(hlX, hlY - 0.032, hlZ + 0.09);
    drl.rotation.y = side * 0.24;
    drl.rotation.z = side * 0.12;
    group.add(drl);

    // Twin bright LED/Xenon projector optics
    for (const pOff of [-0.10, 0.08]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12), projectorMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(hlX + pOff, hlY + 0.015, hlZ + 0.095);
      group.add(lens);
    }

    // Forward volumetric headlight beam cone + bright lens bloom halo
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hlX, hlY, hlZ + 0.12);
    beam.rotation.x = 0.055; // Slight downward pitch onto road
    beam.rotation.y = side * 0.035;
    headlightBeams.add(beam);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.52), haloMat);
    halo.position.set(hlX, hlY, hlZ + 0.14);
    headlightBeams.add(halo);
  }

  // Sculpted Rear Fascia Panel + Full-Width LED Taillight Bar + Brake & Reverse Clusters
  const rearY = isRhino ? 0.88 : 0.67;
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.24, 0.10), trimMat);
  rearFascia.position.set(0, rearY - 0.03, -halfL + 0.02);
  group.add(rearFascia);

  // Continuous sleek LED taillight bar across rear fascia
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.042, 0.09), brakeLights);
  tailBar.position.set(0, rearY + 0.035, -halfL - 0.015);
  group.add(tailBar);

  for (const side of [-1, 1]) {
    // Sculpted outer dual-blade LED brake clusters
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.11), brakeLights);
    upperBlade.position.set(side * (w * 0.30), rearY + 0.03, -halfL - 0.02);
    upperBlade.rotation.y = -side * 0.14;
    group.add(upperBlade);

    const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.10), brakeLights);
    lowerBlade.position.set(side * (w * 0.31), rearY - 0.045, -halfL - 0.018);
    lowerBlade.rotation.y = -side * 0.14;
    group.add(lowerBlade);

    // Crisp white reverse LED lamp strip inside the tail cluster
    const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.105), reverseLights);
    revStrip.position.set(side * (w * 0.14), rearY - 0.045, -halfL - 0.02);
    group.add(revStrip);
  }

  // Subtle recessed metallic rear plate
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce3,
    roughness: 0.4,
    metalness: 0.25,
  });
  const licensePlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.04), plateMat);
  licensePlate.position.set(0, rearY - 0.17, -halfL - 0.01);
  group.add(licensePlate);

  // Rear deck intake louver panel (exotic / supercar rear detail from chase cam)
  if (!isRhino) {
    const deckLouver = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.03, l * 0.16), carbonMat);
    deckLouver.position.set(0, 0.83, -halfL * 0.66);
    deckLouver.rotation.x = -0.06;
    group.add(deckLouver);
  }

  // =========================================================================
  // 5. SCULPTED AERODYNAMIC REAR SPOILER / GT WING
  // =========================================================================
  if (!isRhino && !options?.policeVariant && visuals.spoiler !== 'none') {
    if (visuals.spoiler === 'lip') {
      // Sculpted integrated ducktail lip spoiler
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.065, 0.18), carbonMat);
      lip.position.set(0, 0.85, -halfL * 0.93);
      lip.rotation.x = 0.28;
      lip.castShadow = true;
      group.add(lip);
    } else {
      const spoilerY = visuals.spoiler === 'drag' ? 0.98 : 1.08;
      const wingW = visuals.spoiler === 'drag' ? w * 0.94 : w * 1.02;

      // Sculpted airfoil carbon wing blade
      const airfoilGeo = new THREE.ExtrudeGeometry(makeWingAirfoilShape(), {
        depth: wingW,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.008,
        bevelSegments: 2,
        curveSegments: 12,
      });
      airfoilGeo.translate(0, 0, -wingW * 0.5);
      airfoilGeo.rotateY(-Math.PI / 2);
      const wingBlade = new THREE.Mesh(airfoilGeo, carbonMat);
      wingBlade.position.set(0, spoilerY, -halfL * 0.89);
      wingBlade.castShadow = true;
      group.add(wingBlade);

      // Swan-neck carbon pylons & sculpted aerodynamic endplates
      for (const side of [-1, 1]) {
        const pylonH = spoilerY - 0.80;
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.035, pylonH, 0.16), carbonMat);
        pylon.position.set(side * (w * 0.26), 0.80 + pylonH * 0.5, -halfL * 0.85);
        pylon.rotation.x = -0.22;
        group.add(pylon);

        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.19, 0.34), carbonMat);
        endplate.position.set(side * (wingW * 0.5 + 0.01), spoilerY - 0.01, -halfL * 0.89);
        endplate.rotation.x = 0.06;
        group.add(endplate);
      }
    }
  }

  // =========================================================================
  // 6. POLICE LIGHTBAR (FOR COP PURSUIT VEHICLES)
  // =========================================================================
  let lightBarRed: THREE.MeshStandardMaterial | undefined;
  let lightBarBlue: THREE.MeshStandardMaterial | undefined;
  if (options?.policeVariant) {
    const barY = isRhino ? 2.04 : Math.max(1.18, h) + 0.04;
    const barZ = -l * 0.06;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.055, 0.24), trimMat);
    base.position.set(0, barY, barZ);
    group.add(base);

    lightBarRed = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1e1e,
      emissiveIntensity: 3.0,
      roughness: 0.2,
    });
    lightBarBlue = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.21), lightBarRed);
    redPod.position.set(-0.3, barY + 0.075, barZ);
    group.add(redPod);

    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.21), lightBarBlue);
    bluePod.position.set(0.3, barY + 0.075, barZ);
    group.add(bluePod);
  }

  // =========================================================================
  // 7. PRECISION WHEEL HIERARCHY & MULTI-SPOKE ALLOY WHEELS WITH BRAKE DISCS
  //    Exact ground contact: every wheel pivot sits at y = wheelRadius so
  //    tire bottom rests cleanly on y = 0.000 (zero floating, zero sinking).
  // =========================================================================
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x141619,
    roughness: 0.86,
    metalness: 0.08,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.policeVariant ? '#23262d' : visuals.rimColor),
    roughness: 0.16,
    metalness: 0.92,
    envMapIntensity: 1.55,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    roughness: 0.26,
    metalness: 0.88,
    envMapIntensity: 1.2,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.policeVariant ? '#dc2626' : visuals.caliperColor || '#dc2626'),
    roughness: 0.22,
    metalness: 0.55,
  });

  const rimOuterR = wheelRadius * 0.72;
  const rotorR = wheelRadius * 0.58;
  const hubR = wheelRadius * 0.17;
  const spokeLen = rimOuterR - hubR - 0.015;

  // Pre-build shared wheel sub-geometries (reused across left/right pairs)
  const makeTireGeo = (thick: number) => {
    const geo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, thick * 0.88, 28);
    geo.rotateZ(Math.PI / 2);
    return geo;
  };
  const makeSidewallGeo = () => {
    const geo = new THREE.TorusGeometry(wheelRadius - 0.045, 0.045, 10, 28);
    geo.rotateY(Math.PI / 2);
    return geo;
  };
  const makeBarrelGeo = (thick: number) => {
    const geo = new THREE.CylinderGeometry(rimOuterR, rimOuterR, thick * 0.92, 24, 1, true);
    geo.rotateZ(Math.PI / 2);
    return geo;
  };
  const makeLipGeo = () => {
    const geo = new THREE.TorusGeometry(rimOuterR, 0.018, 8, 28);
    geo.rotateY(Math.PI / 2);
    return geo;
  };
  const rotorGeo = new THREE.CylinderGeometry(rotorR, rotorR, 0.032, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorHatGeo = new THREE.CylinderGeometry(hubR * 1.15, hubR * 1.15, 0.065, 16);
  rotorHatGeo.rotateZ(Math.PI / 2);
  const centerCapGeo = new THREE.CylinderGeometry(hubR, hubR, 0.045, 16);
  centerCapGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.026, spokeLen, 0.026);
  const caliperGeo = new THREE.BoxGeometry(0.078, 0.17, 0.105);

  const frontTireGeo = makeTireGeo(frontWheelThick);
  const rearTireGeo = makeTireGeo(rearWheelThick);
  const frontBarrelGeo = makeBarrelGeo(frontWheelThick);
  const rearBarrelGeo = makeBarrelGeo(rearWheelThick);
  const sidewallGeo = makeSidewallGeo();
  const lipGeo = makeLipGeo();

  const buildWheelAssembly = (
    name: 'frontLeftWheel' | 'frontRightWheel' | 'rearLeftWheel' | 'rearRightWheel',
    x: number,
    z: number,
    isFront: boolean,
  ): { pivot: THREE.Group; spinGroup: THREE.Group } => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, wheelRadius, z);

    const wheelThick = isFront ? frontWheelThick : rearWheelThick;
    const outerSign = x > 0 ? 1 : -1; // +X is car-left exterior, -X is car-right exterior

    // Fixed non-spinning 6-piston brake caliper (steers with front pivot, does not spin)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(
      outerSign * (wheelThick * 0.14),
      0.04,
      isFront ? -rotorR * 0.72 : rotorR * 0.72,
    );
    caliper.rotation.x = isFront ? 0.25 : -0.25;
    pivot.add(caliper);

    // Spinning wheel & rotor group
    const spinGroup = new THREE.Group();
    spinGroup.name = `${name}_spin`;

    // Main rubber tire tread
    const tire = new THREE.Mesh(isFront ? frontTireGeo : rearTireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    // Rounded outer & inner rubber tire sidewalls
    const outerSidewall = new THREE.Mesh(sidewallGeo, tireMat);
    outerSidewall.position.x = outerSign * (wheelThick * 0.40);
    spinGroup.add(outerSidewall);

    const innerSidewall = new THREE.Mesh(sidewallGeo, tireMat);
    innerSidewall.position.x = -outerSign * (wheelThick * 0.40);
    spinGroup.add(innerSidewall);

    // Deep concave alloy barrel + machined outer rim lip
    const barrel = new THREE.Mesh(isFront ? frontBarrelGeo : rearBarrelGeo, darkChromeMat);
    spinGroup.add(barrel);

    const outerLip = new THREE.Mesh(lipGeo, chromeMat);
    outerLip.position.x = outerSign * (wheelThick * 0.44);
    spinGroup.add(outerLip);

    // Ventilated metallic brake rotor disc (visible cleanly through the alloy spokes)
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = outerSign * (wheelThick * 0.14);
    spinGroup.add(rotor);

    const rotorHat = new THREE.Mesh(rotorHatGeo, darkChromeMat);
    rotorHat.position.x = outerSign * (wheelThick * 0.17);
    spinGroup.add(rotorHat);

    // Rim Style Spoke Geometry (4 distinct luxury alloy designs)
    const rimStyle = options?.policeVariant ? 'fiveSpoke' : visuals.rims;
    const faceX =
      rimStyle === 'deepDish' ? outerSign * (wheelThick * 0.26) : outerSign * (wheelThick * 0.38);
    const spokeRadiusMid = hubR + spokeLen * 0.5;

    if (rimStyle === 'fiveSpoke') {
      // Bold sculpted 5-spoke concave track alloy wheels
      const wideSpokeGeo = new THREE.BoxGeometry(0.032, spokeLen, 0.056);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(wideSpokeGeo, rimMat);
        spoke.position.set(
          faceX - outerSign * 0.015,
          Math.cos(angle) * spokeRadiusMid,
          Math.sin(angle) * spokeRadiusMid,
        );
        spoke.rotation.x = angle;
        spoke.rotation.z = outerSign * 0.15;
        spinGroup.add(spoke);
      }
    } else if (rimStyle === 'deepDish') {
      // Stepped deep chrome barrel dish with 6 recessed forged spokes
      const dishStep = new THREE.Mesh(lipGeo, chromeMat);
      dishStep.position.x = outerSign * (wheelThick * 0.34);
      dishStep.scale.set(1, 0.94, 0.94);
      spinGroup.add(dishStep);

      const dishSpokeGeo = new THREE.BoxGeometry(0.028, spokeLen * 0.94, 0.038);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const spoke = new THREE.Mesh(dishSpokeGeo, rimMat);
        spoke.position.set(
          faceX,
          Math.cos(angle) * (spokeRadiusMid * 0.96),
          Math.sin(angle) * (spokeRadiusMid * 0.96),
        );
        spoke.rotation.x = angle;
        spoke.rotation.z = outerSign * 0.08;
        spinGroup.add(spoke);
      }
    } else if (rimStyle === 'stock') {
      // Clean 7-spoke sculpted turbine luxury factory alloy wheels
      const turbineGeo = new THREE.BoxGeometry(0.026, spokeLen, 0.036);
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        const spoke = new THREE.Mesh(turbineGeo, rimMat);
        spoke.position.set(
          faceX - outerSign * 0.01,
          Math.cos(angle) * spokeRadiusMid,
          Math.sin(angle) * spokeRadiusMid,
        );
        spoke.rotation.x = angle + 0.14;
        spoke.rotation.z = outerSign * 0.1;
        spinGroup.add(spoke);
      }
    } else {
      // 'mesh' — 10-Spoke Y-Split Forged Alloy Wheel Face (5 twin-Y spoke pairs)
      for (let i = 0; i < 5; i++) {
        const baseAngle = (i / 5) * Math.PI * 2;
        for (const branch of [-1, 1]) {
          const angle = baseAngle + branch * 0.19;
          const spoke = new THREE.Mesh(spokeGeo, rimMat);
          const sy = Math.cos(angle) * spokeRadiusMid;
          const sz = Math.sin(angle) * spokeRadiusMid;
          spoke.position.set(faceX - outerSign * 0.015, sy, sz);
          spoke.rotation.x = angle;
          spoke.rotation.z = outerSign * 0.12;
          spinGroup.add(spoke);
        }
      }
    }

    // Center-lock alloy hub cap
    const centerCap = new THREE.Mesh(centerCapGeo, chromeMat);
    centerCap.position.x = faceX - outerSign * 0.03;
    spinGroup.add(centerCap);

    pivot.add(spinGroup);
    group.add(pivot);
    return { pivot, spinGroup };
  };

  // Explicit 4-wheel hierarchy (+X = car LEFT, -X = car RIGHT, +Z = FRONT, -Z = REAR)
  const fl = buildWheelAssembly('frontLeftWheel', trackFrontX, axleFrontZ, true);
  const fr = buildWheelAssembly('frontRightWheel', -trackFrontX, axleFrontZ, true);
  const rl = buildWheelAssembly('rearLeftWheel', trackRearX, axleRearZ, false);
  const rr = buildWheelAssembly('rearRightWheel', -trackRearX, axleRearZ, false);

  const wheels: THREE.Object3D[] = [fl.spinGroup, fr.spinGroup, rl.spinGroup, rr.spinGroup];
  const frontWheelPivots: THREE.Object3D[] = [fl.pivot, fr.pivot];

  // =========================================================================
  // 8. GROUNDED SOFT CONTACT SHADOW & OPTIONAL NEON UNDERGLOW KIT
  // =========================================================================
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.38, l * 1.24), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.024;
  group.add(contactShadow);

  const underglowHex = !options?.policeVariant ? visuals.underglowColor : 'none';
  let underglowMat: THREE.MeshBasicMaterial | undefined;
  if (underglowHex && underglowHex !== 'none') {
    const glowColor = new THREE.Color(underglowHex);
    underglowMat = new THREE.MeshBasicMaterial({
      map: getUnderglowTexture(),
      color: glowColor,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const underglowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.78, l * 1.34),
      underglowMat,
    );
    underglowPlane.rotation.x = -Math.PI / 2;
    underglowPlane.position.y = 0.032;
    group.add(underglowPlane);

    const neonBarMat = new THREE.MeshBasicMaterial({ color: glowColor });
    for (const side of [-1, 1]) {
      const sideTube = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, l * 0.52), neonBarMat);
      sideTube.position.set(side * (w * 0.46), 0.145, 0);
      group.add(sideTube);
    }
  }

  return {
    group,
    frontLeftWheel: fl.pivot,
    frontRightWheel: fr.pivot,
    rearLeftWheel: rl.pivot,
    rearRightWheel: rr.pivot,
    wheelRadius,
    wheels,
    frontWheelPivots,
    brakeLights,
    reverseLights,
    headlightBeams,
    nitroFlames,
    bodyMaterials: [bodyMat, accentBodyMat],
    baseBodyEmissive: bodyMat.emissive.clone(),
    baseBodyEmissiveIntensity: bodyMat.emissiveIntensity,
    aeroMat: carbonMat,
    rimMat,
    caliperMat,
    exhaustGlowMat,
    underglowMat,
    lightBarRed,
    lightBarBlue,
  };
}

/**
 * Cleanly disposes geometries & per-car materials when rebuilding the player car
 * (preserves shared cached textures from textures.ts and headlight beam textures).
 */
export function disposeCarRig(rig: BuiltCarRig): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  rig.group.traverse((obj) => {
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

export function buildPoliceHelicopter(): {
  group: THREE.Group;
  mainRotor: THREE.Object3D;
  tailRotor: THREE.Object3D;
  spotlightCone: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c212b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xeceae2,
    roughness: 0.4,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.5,
  });

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 5.2), bodyMat);
  group.add(fuselage);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.36, 4.8), accentMat);
  stripe.position.y = -0.25;
  group.add(stripe);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.0), glassMat);
  canopy.position.set(0, 0.25, 2.1);
  group.add(canopy);

  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 5.4), bodyMat);
  tailBoom.position.set(0, 0.2, -4.8);
  group.add(tailBoom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 1.0), accentMat);
  tailFin.position.set(0, 0.6, -7.2);
  group.add(tailFin);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.3, 0);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.08, 0.38), bodyMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 9.5), bodyMat);
  mainRotor.add(blade1, blade2);
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.38, 0.6, -7.2);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.22), accentMat);
  tailRotor.add(tBlade);
  group.add(tailRotor);

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spotlightCone = new THREE.Mesh(new THREE.ConeGeometry(8.5, 28, 16, 1, true), coneMat);
  spotlightCone.position.set(0, -14.5, 2.5);
  group.add(spotlightCone);

  return { group, mainRotor, tailRotor, spotlightCone };
}
