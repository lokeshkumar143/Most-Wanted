import * as THREE from 'three';
import { getBrandBadgeTexture, getBrandWordmarkTexture } from './brandEmblemTextures';
import { type CarSilhouetteConfig, getCarSilhouette } from './carSilhouettes';
import {
  createCarLiveryTexture,
  createPoliceLiveryTexture,
  getContactShadowTexture,
} from './textures';
import type { CarSpec, CarUpgrades, CarVisuals } from './types';

export interface BuiltCarRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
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
  brakeDiscMat: THREE.MeshStandardMaterial;
  exhaustGlowMat?: THREE.MeshStandardMaterial;
  underglowMat?: THREE.MeshBasicMaterial;
  lightBarRed?: THREE.MeshStandardMaterial;
  lightBarBlue?: THREE.MeshStandardMaterial;
  driverDoorPivot: THREE.Group;
  passengerDoorPivot: THREE.Group;
  steeringWheel: THREE.Group;
  driverSeatLocal: THREE.Vector3;
  passengerSeatLocal: THREE.Vector3;
  driverStandLocal: THREE.Vector3;
  passengerStandLocal: THREE.Vector3;
  hoodFrontLocal: THREE.Vector3;
  setDoorOpen: (side: 'driver' | 'passenger', open01: number) => void;
}

let cachedBeamTexture: THREE.CanvasTexture | null = null;
let cachedHaloTexture: THREE.CanvasTexture | null = null;
let cachedUnderglowTexture: THREE.CanvasTexture | null = null;
let cachedGtrPlateTexture: THREE.CanvasTexture | null = null;
let cachedM3BadgeTexture: THREE.CanvasTexture | null = null;

function getGtrLicensePlateTexture(): THREE.CanvasTexture {
  if (cachedGtrPlateTexture) return cachedGtrPlateTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  // Embossed reflective aluminum plate surface
  const bg = ctx.createLinearGradient(0, 0, 0, 224);
  bg.addColorStop(0, '#f4f7fb');
  bg.addColorStop(0.55, '#e6ecf4');
  bg.addColorStop(1, '#cfd9e6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 224);

  // Electric motorsport blue header stripe (California / Fairhaven plate accent)
  const topGrad = ctx.createLinearGradient(0, 0, 512, 0);
  topGrad.addColorStop(0, '#1d4ed8');
  topGrad.addColorStop(0.5, '#0ea5e9');
  topGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = topGrad;
  ctx.fillRect(10, 10, 492, 42);

  // Subtle registration micro-label
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '800 20px "Arial Narrow", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FAIRHAVEN • MOST WANTED', 256, 32);

  // Outer recessed dark bevel border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 214);

  // Corner mounting rivets
  ctx.fillStyle = '#475569';
  for (const [rx, ry] of [
    [34, 30],
    [478, 30],
    [34, 194],
    [478, 194],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold stamped GTR RACER typography
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 84px "Impact", "Arial Narrow", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GTR RACER', 256, 134);

  cachedGtrPlateTexture = new THREE.CanvasTexture(canvas);
  cachedGtrPlateTexture.colorSpace = THREE.SRGBColorSpace;
  cachedGtrPlateTexture.anisotropy = 4;
  cachedGtrPlateTexture.needsUpdate = true;
  return cachedGtrPlateTexture;
}

function getM3TrunkBadgeTexture(): THREE.CanvasTexture {
  if (cachedM3BadgeTexture) return cachedM3BadgeTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 96);

  // Three slanted M-Sport tricolor stripes
  const drawStripe = (x: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 18, 16);
    ctx.lineTo(x + 38, 16);
    ctx.lineTo(x + 20, 80);
    ctx.lineTo(x, 80);
    ctx.closePath();
    ctx.fill();
  };
  drawStripe(10, '#38bdf8');
  drawStripe(32, '#1d4ed8');
  drawStripe(54, '#e11d48');

  // Polished metallic silver M3 lettering
  const silverGrad = ctx.createLinearGradient(0, 16, 0, 82);
  silverGrad.addColorStop(0, '#ffffff');
  silverGrad.addColorStop(0.5, '#cbd5e1');
  silverGrad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = silverGrad;
  ctx.font = 'italic 900 72px "Arial Black", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('M3', 98, 52);

  cachedM3BadgeTexture = new THREE.CanvasTexture(canvas);
  cachedM3BadgeTexture.colorSpace = THREE.SRGBColorSpace;
  cachedM3BadgeTexture.anisotropy = 4;
  cachedM3BadgeTexture.needsUpdate = true;
  return cachedM3BadgeTexture;
}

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
    uv.setXY(i, (z - box.min.z) / spanZ, (y - box.min.y) / spanY);
  }
  uv.needsUpdate = true;
}

/**
 * Samples the highest Y vertex of one or more geometries around center X=0 and targetZ
 * so mounted 3D nose emblems sit 100% flush on every unique car's sculpted hood/nose surface.
 */
function sampleSurfaceTopY(
  geos: THREE.BufferGeometry[],
  targetZ: number,
  zWindow = 0.14,
  fallbackY = 0.56,
): number {
  let maxY = -Infinity;
  for (const geo of geos) {
    const pos = geo.attributes.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) <= 0.22 && Math.abs(pos.getZ(i) - targetZ) <= zWindow) {
        const y = pos.getY(i);
        if (y > maxY) maxY = y;
      }
    }
  }
  return Number.isFinite(maxY) ? maxY : fallbackY;
}

/**
 * Samples the rearmost Z surface coordinate of the extruded body hull around a given Y band
 * so rear trunk brand badges & chrome brand lettering sit flush on every unique car's tail.
 */
function sampleRearFaceZ(
  geo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  fallbackZ: number,
): number {
  let minZ = Infinity;
  const pos = geo.attributes.position;
  if (!pos) return fallbackZ;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i)) <= 0.26) {
      const y = pos.getY(i);
      if (y >= minY && y <= maxY) {
        const z = pos.getZ(i);
        if (z < minZ) minZ = z;
      }
    }
  }
  return Number.isFinite(minZ) ? minZ : fallbackZ;
}

/**
 * Unique per-car lower monocoque fuselage profile driven by CarSilhouetteConfig.
 */
function makeCustomBodyProfile(halfL: number, sil: CarSilhouetteConfig): THREE.Shape {
  const s = new THREE.Shape();
  const frontTipZ = halfL * sil.noseExtend;
  const cowlZ = halfL * sil.cowlZFrac;
  const rearTipZ = -halfL * sil.tailExtend;

  s.moveTo(halfL * 0.92, 0.2);

  if (sil.frontFascia === 'mustang_shark' || sil.frontFascia === 'gti_redbar') {
    // Bold vertical squared front nose fascia
    s.lineTo(frontTipZ, 0.24);
    s.lineTo(frontTipZ, sil.noseTipY + 0.14);
    s.quadraticCurveTo(frontTipZ * 0.94, sil.hoodCrestY + 0.02, cowlZ, sil.cowlY);
  } else if (
    sil.frontFascia === 'lambo_wedge' ||
    sil.frontFascia === 'rimac_ev' ||
    sil.frontFascia === 'mclaren_aero'
  ) {
    // Razor-sharp aggressive stealth wedge nose
    s.lineTo(frontTipZ * 1.02, 0.22);
    s.lineTo(frontTipZ * 0.97, sil.noseTipY + 0.08);
    s.lineTo(halfL * 0.72, sil.hoodCrestY);
    s.lineTo(cowlZ, sil.cowlY);
  } else if (sil.frontFascia === 'merc_f1') {
    // Elongated F1-inspired pointed nose cone sweeping up to long hood
    s.quadraticCurveTo(frontTipZ * 1.03, 0.24, frontTipZ, sil.noseTipY + 0.09);
    s.bezierCurveTo(
      halfL * 0.85,
      sil.hoodCrestY - 0.02,
      halfL * 0.35,
      sil.cowlY - 0.03,
      cowlZ,
      sil.cowlY,
    );
  } else {
    // Sculpted curved aerodynamic nose sweeping smoothly to hood cowl
    s.quadraticCurveTo(frontTipZ * 1.02, 0.25, frontTipZ, sil.noseTipY + 0.09);
    s.bezierCurveTo(
      halfL * 0.88,
      sil.hoodCrestY,
      (halfL * 0.88 + cowlZ) * 0.5,
      sil.cowlY - 0.02,
      cowlZ,
      sil.cowlY,
    );
  }

  // Waistline & rear fender haunch + trunk/engine deck
  if (sil.greenhouse === 'sedan3box') {
    // Crisp 3-box sedan flat horizontal trunk deck
    s.lineTo(-halfL * 0.52, sil.cowlY + 0.04);
    s.lineTo(-halfL * 0.68, sil.haunchY);
    s.lineTo(rearTipZ * 0.97, sil.tailDeckY);
    s.lineTo(rearTipZ, sil.tailDeckY - 0.14);
  } else if (sil.greenhouse === 'hatch') {
    // Tall upright hatchback tail
    s.lineTo(-halfL * 0.72, sil.haunchY);
    s.lineTo(rearTipZ, sil.tailDeckY - 0.06);
  } else {
    // Flowing muscular sports car rear haunch to Kammback tail
    s.bezierCurveTo(
      cowlZ - halfL * 0.25,
      sil.cowlY + 0.02,
      -halfL * 0.38,
      sil.haunchY + 0.04,
      -halfL * 0.72,
      sil.haunchY,
    );
    s.quadraticCurveTo(-halfL * 0.94, sil.tailDeckY, rearTipZ, sil.tailDeckY - 0.13);
  }

  // Rear fascia undercut & flat floorpan
  s.quadraticCurveTo(rearTipZ * 1.01, 0.4, rearTipZ * 0.94, 0.24);
  s.lineTo(-halfL * 0.76, 0.2);
  s.lineTo(halfL * 0.78, 0.2);
  s.closePath();
  return s;
}

/**
 * Unique per-car greenhouse cabin silhouette (8 distinct architectural archetypes).
 */
function makeCustomGreenhouseProfile(halfL: number, sil: CarSilhouetteConfig): THREE.Shape {
  const s = new THREE.Shape();
  const baseY = Math.max(0.66, sil.cowlY - 0.04);
  const frontFootZ = halfL * (sil.cowlZFrac + 0.04);
  const roofFrontZ = halfL * sil.roofFrontZFrac;
  const roofRearZ = halfL * sil.roofRearZFrac;
  const rearFootZ = halfL * sil.rearGlassFootZFrac;
  const peakY = sil.roofPeakY;

  s.moveTo(frontFootZ, baseY);

  if (sil.greenhouse === 'hatch') {
    // Steep hot-hatch windshield, long flat roof, steep tailgate glass
    s.quadraticCurveTo(
      (frontFootZ + roofFrontZ) * 0.5,
      baseY + (peakY - baseY) * 0.62,
      roofFrontZ,
      peakY,
    );
    s.lineTo(roofRearZ, peakY - 0.02);
    s.lineTo(rearFootZ, baseY + 0.08);
  } else if (sil.greenhouse === 'sedan3box') {
    // Classic 3-box rally/touring sedan: crisp A-pillar, flat roof, distinct steep rear glass
    s.lineTo(roofFrontZ, peakY);
    s.lineTo(roofRearZ, peakY - 0.01);
    s.lineTo(rearFootZ, baseY + 0.05);
  } else if (sil.greenhouse === 'dtmCoupe') {
    // Crisp German motorsport coupe with athletic raked glass
    s.quadraticCurveTo(
      (frontFootZ + roofFrontZ) * 0.52,
      baseY + (peakY - baseY) * 0.58,
      roofFrontZ,
      peakY,
    );
    s.lineTo(roofRearZ, peakY - 0.015);
    s.quadraticCurveTo(
      (roofRearZ + rearFootZ) * 0.5,
      peakY - 0.12,
      rearFootZ,
      baseY + 0.05,
    );
  } else if (sil.greenhouse === 'sloped911') {
    // Unmistakable unbroken curved 911 teardrop hump flowing straight into the rear deck
    s.bezierCurveTo(
      frontFootZ - halfL * 0.14,
      baseY + (peakY - baseY) * 0.65,
      roofFrontZ + halfL * 0.08,
      peakY + 0.01,
      roofFrontZ - halfL * 0.04,
      peakY,
    );
    s.bezierCurveTo(
      roofRearZ - halfL * 0.06,
      peakY - 0.01,
      -halfL * 0.62,
      peakY - 0.18,
      rearFootZ,
      baseY + 0.06,
    );
  } else if (sil.greenhouse === 'wedgeMidEngine') {
    // Angular razor-raked supercar/hypercar windshield & low cab-forward scissor canopy
    s.lineTo(roofFrontZ, peakY);
    s.lineTo(roofRearZ, peakY - 0.015);
    s.lineTo(rearFootZ, baseY + 0.06);
  } else if (sil.greenhouse === 'hyperCanopy') {
    // Fighter-jet teardrop canopy tapering smoothly toward rear engine/aero deck
    s.bezierCurveTo(
      frontFootZ - halfL * 0.18,
      baseY + (peakY - baseY) * 0.55,
      roofFrontZ + halfL * 0.06,
      peakY,
      roofFrontZ - halfL * 0.06,
      peakY,
    );
    s.bezierCurveTo(
      roofRearZ,
      peakY + 0.01,
      (roofRearZ + rearFootZ) * 0.55,
      peakY - 0.14,
      rearFootZ,
      baseY + 0.04,
    );
  } else if (sil.greenhouse === 'longHoodCabBack') {
    // Extreme cab-rearward GT cockpit (Viper / SLR) perched right above the rear axle
    s.quadraticCurveTo(
      (frontFootZ + roofFrontZ) * 0.5,
      baseY + (peakY - baseY) * 0.62,
      roofFrontZ,
      peakY,
    );
    s.quadraticCurveTo(
      (roofFrontZ + roofRearZ) * 0.5,
      peakY + 0.02,
      roofRearZ,
      peakY - 0.02,
    );
    s.quadraticCurveTo(
      (roofRearZ + rearFootZ) * 0.5,
      peakY - 0.14,
      rearFootZ,
      baseY + 0.05,
    );
  } else {
    // Sleek sweeping fastback GT roofline
    s.bezierCurveTo(
      frontFootZ - halfL * 0.12,
      baseY + (peakY - baseY) * 0.58,
      roofFrontZ + halfL * 0.06,
      peakY - 0.01,
      roofFrontZ,
      peakY,
    );
    s.bezierCurveTo(
      roofRearZ,
      peakY + 0.01,
      (roofRearZ + rearFootZ) * 0.5,
      peakY - 0.11,
      rearFootZ,
      baseY + 0.05,
    );
  }

  s.lineTo(frontFootZ, baseY);
  s.closePath();
  return s;
}

function makeFenderHaunchProfile(
  zStart: number,
  zEnd: number,
  archCenterZ: number,
  archRadius: number,
  crestY: number,
  boxy = false,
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
  s.absarc(archCenterZ, archCenterY, archRadius, Math.PI, 0, true);
  s.lineTo(archFrontZ, bottomY);
  s.lineTo(zMax, bottomY);

  if (boxy) {
    // Crisp DTM / rally boxed widebody fender flares
    s.lineTo(zMax, safeCrestY * 0.88);
    s.lineTo(archFrontZ, safeCrestY + 0.025);
    s.lineTo(archBackZ, safeCrestY + 0.025);
    s.lineTo(zMin, safeCrestY * 0.86);
  } else {
    s.quadraticCurveTo(zMax + 0.015, safeCrestY * 0.78, archFrontZ, safeCrestY - 0.01);
    s.quadraticCurveTo(archCenterZ, safeCrestY + 0.055, archBackZ, safeCrestY - 0.01);
    s.quadraticCurveTo(zMin - 0.015, safeCrestY * 0.76, zMin, bottomY);
  }
  s.closePath();
  return s;
}

function makeHoodDomeProfile(halfL: number, sil: CarSilhouetteConfig): THREE.Shape {
  const noseY = sil.hoodCrestY - 0.04;
  const cowlY = sil.cowlY + (sil.hasMustangPowerDome ? 0.065 : 0.025);
  const cowlZ = halfL * sil.cowlZFrac;
  const noseZ = halfL * (sil.noseExtend - 0.1);
  const s = new THREE.Shape();
  s.moveTo(noseZ, noseY - 0.05);
  s.quadraticCurveTo((noseZ + cowlZ) * 0.5, cowlY - 0.01, cowlZ + 0.04, cowlY);
  s.lineTo(cowlZ + 0.02, cowlY - 0.075);
  s.lineTo(noseZ - 0.02, noseY - 0.11);
  s.closePath();
  return s;
}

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
  const rootGroup = new THREE.Group();
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassisGroup';
  rootGroup.add(chassisGroup);
  // All sprung body, glass, aero, lighting, doors, and exhaust components attach to chassisGroup
  // so suspension pitch, corner roll, and landing compression move the body independently of planted wheels.
  const group = chassisGroup;
  const maxAniso = options?.maxAniso ?? 8;
  const isRhino = options?.policeVariant === 'rhino';
  const sil = getCarSilhouette(spec.id);

  const bodyScaleW =
    visuals.bodyKit === 'widebody' ? 1.07 : visuals.bodyKit === 'street' ? 1.03 : 1.0;

  const w = (isRhino ? 2.2 : spec.width) * bodyScaleW;
  const l = isRhino ? 4.9 : spec.length;
  const h = isRhino ? 1.85 : sil.roofPeakY;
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

  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x6b0b0b,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.4,
  });

  const evCyanAccentMat = new THREE.MeshStandardMaterial({
    color: 0x00f0ff,
    emissive: 0x00d4ff,
    emissiveIntensity: 2.2,
    roughness: 0.12,
    metalness: 0.25,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060b14,
    roughness: 0.1,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.95,
    transparent: true,
    opacity: Math.max(0.76, Math.min(0.96, 0.68 + visuals.windowTint * 0.3)),
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.9,
    metalness: 0.05,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: sil.frontFascia === 'rimac_ev' ? 0x7ef7ff : 0xdff5ff,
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

  // Brand emblem & rear wordmark materials (cached Canvas2D textures!)
  const brandBadgeTex = !options?.policeVariant ? getBrandBadgeTexture(spec.brand, maxAniso) : null;
  const brandBadgeMat = brandBadgeTex
    ? new THREE.MeshStandardMaterial({
        map: brandBadgeTex,
        transparent: true,
        roughness: 0.2,
        metalness: 0.35,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: brandBadgeTex,
        emissiveIntensity: 0.18,
      })
    : null;

  const brandWordmarkTex = !options?.policeVariant
    ? getBrandWordmarkTexture(spec.brand, spec.name, maxAniso)
    : null;
  const brandWordmarkMat = brandWordmarkTex
    ? new THREE.MeshStandardMaterial({
        map: brandWordmarkTex,
        transparent: true,
        roughness: 0.22,
        metalness: 0.45,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: brandWordmarkTex,
        emissiveIntensity: 0.22,
      })
    : null;

  // Wheel sizing & track dimensions (exact road contact at y = 0!)
  const wheelRadius = isRhino ? 0.44 : 0.36;
  const frontWheelThick = isRhino ? 0.32 : 0.25;
  const rearWheelThick = isRhino ? 0.34 : 0.3;
  const axleFrontZ = l * 0.305;
  const axleRearZ = -l * 0.305;
  const trackFrontX = w * 0.455;
  const trackRearX = w * 0.468;

  let hullGeoForSample: THREE.BufferGeometry | null = null;
  let hoodDomeGeoForSample: THREE.BufferGeometry | null = null;

  // =========================================================================
  // 2. UNIQUE PER-CAR 3D BODY SHELL, FENDERS, GREENHOUSE & SIGNATURE DETAILS
  // =========================================================================
  if (isRhino) {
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
    // 2A. Unique Lower Monocoque Fuselage
    const mainDepth = w * 0.72;
    const bodyProfile = makeCustomBodyProfile(halfL, sil);
    const hullGeo = new THREE.ExtrudeGeometry(bodyProfile, {
      depth: mainDepth,
      bevelEnabled: true,
      bevelThickness: 0.12 + sil.bodyBevel * 0.45,
      bevelSize: sil.bodyBevel,
      bevelSegments: 5,
      curveSegments: 24,
    });
    hullGeo.translate(0, 0, -mainDepth * 0.5);
    hullGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(hullGeo);
    hullGeoForSample = hullGeo;

    const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    group.add(hullMesh);

    // 2B. Sculpted Front & Rear Fenders (Boxy DTM/Rally vs Sculpted Exotic/GT)
    const isBoxyFender =
      sil.greenhouse === 'dtmCoupe' ||
      sil.greenhouse === 'sedan3box' ||
      sil.frontFascia === 'gti_redbar';
    const archR = wheelRadius + 0.044;
    const frontFenderShape = makeFenderHaunchProfile(
      axleFrontZ - 0.62,
      halfL * Math.min(0.99, sil.noseExtend - 0.02),
      axleFrontZ,
      archR,
      Math.max(0.75, sil.hoodCrestY + 0.12),
      isBoxyFender,
    );
    const rearFenderShape = makeFenderHaunchProfile(
      -halfL * Math.min(0.99, sil.tailExtend - 0.02),
      axleRearZ + 0.68,
      axleRearZ,
      archR + 0.012,
      Math.max(0.8, sil.haunchY + 0.02),
      isBoxyFender,
    );

    const fenderDepth = 0.12 + sil.fenderFlare * 0.7;
    const frontFenderGeo = new THREE.ExtrudeGeometry(frontFenderShape, {
      depth: fenderDepth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.036,
      bevelSegments: 4,
      curveSegments: 20,
    });
    frontFenderGeo.translate(0, 0, -fenderDepth * 0.5);
    frontFenderGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(frontFenderGeo);

    const rearFenderGeo = new THREE.ExtrudeGeometry(rearFenderShape, {
      depth: fenderDepth + 0.035,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.042,
      bevelSegments: 4,
      curveSegments: 20,
    });
    rearFenderGeo.translate(0, 0, -(fenderDepth + 0.035) * 0.5);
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
      fFender.position.set(side * (w * 0.42 + sil.fenderFlare * 0.25), 0, 0);
      fFender.castShadow = true;
      fFender.receiveShadow = true;
      group.add(fFender);

      const rFender = new THREE.Mesh(rearFenderGeo, bodyMat);
      rFender.position.set(side * (w * 0.43 + sil.fenderFlare * 0.35), 0, 0);
      rFender.castShadow = true;
      rFender.receiveShadow = true;
      group.add(rFender);

      const fWell = new THREE.Mesh(wheelWellGeo, wheelWellMat);
      fWell.position.set(side * (w * 0.36), wheelRadius, axleFrontZ);
      group.add(fWell);

      const rWell = new THREE.Mesh(wheelWellGeo, wheelWellMat);
      rWell.position.set(side * (w * 0.36), wheelRadius, axleRearZ);
      group.add(rWell);

      // Brand-specific side architectural features
      if (sil.hasAudiSideblade) {
        // Audi R8 signature tall vertical matte-carbon Sideblade behind doors
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.44), carbonMat);
        blade.position.set(side * (w * 0.485), 0.62, -halfL * 0.28);
        blade.rotation.x = 0.14;
        group.add(blade);
      } else if (sil.hasBugattiCLine) {
        // Bugatti Chiron iconic sweeping chrome/silver C-Line arch
        const cArch = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.032, 10, 22, Math.PI * 1.15),
          chromeMat,
        );
        cArch.rotation.y = Math.PI / 2;
        cArch.rotation.z = -0.15;
        cArch.position.set(side * (w * 0.485), 0.66, -halfL * 0.14);
        group.add(cArch);
      } else if (sil.hasAstonSideStrakes) {
        // Aston Martin iconic sculpted chrome side fender strake blade
        const strake = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.56), chromeMat);
        strake.position.set(side * (w * 0.49), 0.58, axleFrontZ - 0.56);
        strake.rotation.x = 0.05;
        group.add(strake);
        const ventRecess = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.32), trimMat);
        ventRecess.position.set(side * (w * 0.48), 0.56, axleFrontZ - 0.48);
        group.add(ventRecess);
      } else if (sil.hasSlrSideGills) {
        // Mercedes SLR twin aerodynamic side gills behind front arches
        for (let g = 0; g < 2; g++) {
          const gill = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.44), chromeMat);
          gill.position.set(side * (w * 0.495), 0.52 + g * 0.11, axleFrontZ - 0.56);
          gill.rotation.x = -0.06;
          group.add(gill);
        }
      } else {
        // Tailored side intake scoop / aero vent
        const fVent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.16), carbonMat);
        fVent.position.set(side * (w * 0.485), 0.44, axleFrontZ - 0.52);
        fVent.rotation.y = side * 0.14;
        group.add(fVent);

        const isMidEngine =
          sil.greenhouse === 'wedgeMidEngine' || sil.greenhouse === 'hyperCanopy';
        const sideScoop = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, isMidEngine ? 0.36 : 0.22, isMidEngine ? 0.64 : 0.42),
          carbonMat,
        );
        sideScoop.position.set(side * (w * 0.47), isMidEngine ? 0.54 : 0.46, axleRearZ + 0.64);
        sideScoop.rotation.y = -side * 0.12;
        group.add(sideScoop);
      }

      // Sleek flush door handle blade
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.22), darkChromeMat);
      handle.position.set(side * (w * 0.49), 0.72, -0.04);
      group.add(handle);
    }

    // 2C. Sculpted Hood Power Dome & Per-Car Hood Architecture
    const hoodStyle =
      visuals.hoodStyle ??
      (spec.bodyStyle === 'exotic' || spec.bodyStyle === 'gtr' ? 'vented' : 'stock');
    const hoodDomeDepth = w * (sil.hasMustangPowerDome ? 0.38 : 0.48);
    const hoodDomeGeo = new THREE.ExtrudeGeometry(makeHoodDomeProfile(halfL, sil), {
      depth: hoodDomeDepth,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 14,
    });
    hoodDomeGeo.translate(0, 0, -hoodDomeDepth * 0.5);
    hoodDomeGeo.rotateY(-Math.PI / 2);
    normalizeProfileUVs(hoodDomeGeo);
    hoodDomeGeoForSample = hoodDomeGeo;

    const hoodDome = new THREE.Mesh(
      hoodDomeGeo,
      hoodStyle === 'carbon' && !options?.policeVariant ? carbonMat : bodyMat,
    );
    hoodDome.castShadow = true;
    hoodDome.receiveShadow = true;
    group.add(hoodDome);

    // Signature per-car hood scoops (Subaru STI giant scoop, Viper NACA scoop, Mustang shaker)
    const hoodMidZ = halfL * ((sil.noseExtend + sil.cowlZFrac) * 0.5);
    const hoodMidY = sampleSurfaceTopY([hullGeo, hoodDomeGeo], hoodMidZ, 0.18, sil.hoodCrestY + 0.04);

    if (sil.hasSubaruHoodScoop) {
      // Unmistakable Subaru WRX STI oversized top-mount intercooler hood scoop
      const scoopOuter = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.13, 0.52), accentBodyMat);
      scoopOuter.position.set(0, hoodMidY + 0.045, hoodMidZ - 0.05);
      scoopOuter.rotation.x = 0.09;
      group.add(scoopOuter);
      const scoopMouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), trimMat);
      scoopMouth.position.set(0, hoodMidY + 0.048, hoodMidZ + 0.2);
      group.add(scoopMouth);
    } else if (sil.hasViperNacaScoop) {
      // Dodge Viper signature wide central hood NACA intake + 6 side gills
      const naca = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.44), trimMat);
      naca.position.set(0, hoodMidY + 0.015, hoodMidZ + 0.18);
      naca.rotation.x = 0.12;
      group.add(naca);
      for (const side of [-1, 1]) {
        for (let g = 0; g < 3; g++) {
          const gill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.06), trimMat);
          gill.position.set(side * (w * 0.26), hoodMidY + 0.02 - g * 0.01, hoodMidZ - 0.1 + g * 0.14);
          group.add(gill);
        }
      }
    } else if (sil.hasMustangPowerDome) {
      // Ford Mustang GT500 raised central hood extractor
      const shaker = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.065, 0.62), carbonMat);
      shaker.position.set(0, hoodMidY + 0.02, hoodMidZ);
      shaker.rotation.x = 0.06;
      group.add(shaker);
    } else if (spec.id === 'bmw_m3_gtr' || hoodStyle === 'vented' || hoodStyle === 'carbon') {
      // BMW M3 GTR iconic sculpted twin power-dome heat extractors & carbon louvered vents
      for (const side of [-1, 1]) {
        const vent = new THREE.Mesh(
          new THREE.BoxGeometry(spec.id === 'bmw_m3_gtr' ? 0.28 : 0.24, 0.036, spec.id === 'bmw_m3_gtr' ? 0.52 : 0.42),
          carbonMat,
        );
        vent.position.set(side * (w * 0.2), hoodMidY + 0.01, hoodMidZ);
        vent.rotation.x = 0.15;
        vent.rotation.z = -side * 0.05;
        group.add(vent);

        const slatCount = spec.id === 'bmw_m3_gtr' ? 4 : 3;
        for (let sIdx = 0; sIdx < slatCount; sIdx++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.036), darkChromeMat);
          slat.position.set(
            side * (w * 0.2),
            hoodMidY + 0.025 - sIdx * 0.012,
            hoodMidZ - 0.13 + sIdx * 0.095,
          );
          slat.rotation.x = 0.22;
          group.add(slat);
        }
      }
      if (spec.id === 'bmw_m3_gtr') {
        // Signature M3 GTR front-fender louvered side brake vents
        for (const side of [-1, 1]) {
          const gillFrame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.34), carbonMat);
          gillFrame.position.set(side * (w * 0.495), 0.58, axleFrontZ - 0.56);
          group.add(gillFrame);
          for (let g = -1; g <= 1; g++) {
            const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.018, 0.28), chromeMat);
            gBar.position.set(side * (w * 0.502), 0.58 + g * 0.04, axleFrontZ - 0.56);
            group.add(gBar);
          }
        }
      }
    }

    // 2D. Unique Greenhouse Cabin, Roofline, Pillars & Aero Stabilizers
    const roofPeakY = sil.roofPeakY;
    const isNarrowCanopy =
      sil.greenhouse === 'hyperCanopy' || sil.greenhouse === 'wedgeMidEngine';
    const greenhouseDepth = w * (isNarrowCanopy ? 0.36 : 0.45);
    const greenhouseGeo = new THREE.ExtrudeGeometry(makeCustomGreenhouseProfile(halfL, sil), {
      depth: greenhouseDepth,
      bevelEnabled: true,
      bevelThickness: isNarrowCanopy ? 0.22 : 0.21,
      bevelSize: isNarrowCanopy ? 0.095 : 0.1,
      bevelSegments: 5,
      curveSegments: 22,
    });
    greenhouseGeo.translate(0, 0, -greenhouseDepth * 0.5);
    greenhouseGeo.rotateY(-Math.PI / 2);
    const greenhouseMesh = new THREE.Mesh(greenhouseGeo, glassMat);
    greenhouseMesh.castShadow = true;
    group.add(greenhouseMesh);

    // Dark cockpit tub & twin racing seats inside glass cabin
    const cabinMidZ = halfL * ((sil.roofFrontZFrac + sil.roofRearZFrac) * 0.5);
    const cockpitTub = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.58, 0.3, l * 0.3),
      interiorMat,
    );
    cockpitTub.position.set(0, Math.min(0.84, roofPeakY - 0.28), cabinMidZ);
    group.add(cockpitTub);

    for (const side of [-1, 1]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.13), interiorMat);
      seatBack.position.set(side * 0.25, Math.min(0.94, roofPeakY - 0.19), cabinMidZ - 0.18);
      seatBack.rotation.x = -0.2;
      group.add(seatBack);
    }

    // Painted roof skin matching each car's exact roofFrontZ -> roofRearZ span
    const rStart = halfL * sil.roofFrontZFrac;
    const rEnd = halfL * sil.roofRearZFrac;
    const roofShape = new THREE.Shape();
    roofShape.moveTo(rStart, roofPeakY - 0.03);
    roofShape.quadraticCurveTo((rStart + rEnd) * 0.5, roofPeakY + 0.025, rEnd, roofPeakY - 0.03);
    roofShape.lineTo(rEnd + 0.04, roofPeakY - 0.055);
    roofShape.quadraticCurveTo((rStart + rEnd) * 0.5, roofPeakY - 0.01, rStart - 0.02, roofPeakY - 0.05);
    roofShape.closePath();

    const roofDepth = w * (isNarrowCanopy ? 0.48 : 0.56);
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: roofDepth,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 14,
    });
    roofGeo.translate(0, 0, -roofDepth * 0.5);
    roofGeo.rotateY(-Math.PI / 2);
    const roofPanel = new THREE.Mesh(
      roofGeo,
      sil.frontFascia === 'rimac_ev' ? glassMat : accentBodyMat,
    );
    roofPanel.castShadow = true;
    group.add(roofPanel);

    // Double-bubble roof pods (Dodge Viper ACR)
    if (sil.hasDoubleBubbleRoof) {
      for (const side of [-1, 1]) {
        const bubble = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.62), accentBodyMat);
        bubble.position.set(side * 0.26, roofPeakY + 0.015, cabinMidZ);
        group.add(bubble);
      }
    }

    // Vortex roof shark-teeth (Mitsubishi Evo VIII)
    if (sil.hasVortexGenerators) {
      for (let i = -3; i <= 3; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.055, 4), carbonMat);
        tooth.position.set(i * 0.14, roofPeakY + 0.015, rEnd + 0.05);
        tooth.rotation.x = -0.35;
        group.add(tooth);
      }
    }

    // Central Aero Dorsal Stabilizer Fin (Rimac Nevera R & Bugatti Chiron)
    if (sil.hasDorsalFin) {
      const finLen = Math.abs(rEnd - -halfL * 0.88);
      const finShape = new THREE.Shape();
      finShape.moveTo(rEnd + 0.25, roofPeakY + 0.01);
      finShape.lineTo(-halfL * 0.88, sil.tailDeckY + 0.14);
      finShape.lineTo(-halfL * 0.88, sil.tailDeckY - 0.02);
      finShape.lineTo(rEnd + 0.1, roofPeakY - 0.12);
      finShape.closePath();
      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      finGeo.translate(0, 0, -0.0225);
      finGeo.rotateY(-Math.PI / 2);
      const dorsalFin = new THREE.Mesh(
        finGeo,
        sil.frontFascia === 'rimac_ev' ? carbonMat : accentBodyMat,
      );
      dorsalFin.castShadow = true;
      group.add(dorsalFin);

      if (sil.frontFascia === 'rimac_ev') {
        const finGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.018, 0.022, finLen * 0.85),
          evCyanAccentMat,
        );
        finGlow.position.set(0, (roofPeakY + sil.tailDeckY) * 0.5 + 0.04, (rEnd - halfL * 0.88) * 0.5);
        finGlow.rotation.x = -0.22;
        group.add(finGlow);
      }
    }

    // Flying-buttress C-pillars (Ferrari 488 Pista & Honda NSX Type S)
    if (sil.hasFlyingButtresses) {
      for (const side of [-1, 1]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.92), accentBodyMat);
        buttress.position.set(side * (w * 0.34), (roofPeakY + sil.haunchY) * 0.5, -halfL * 0.48);
        buttress.rotation.x = 0.32;
        group.add(buttress);
      }
    }

    // Mid-engine clear glass bay with sculpted V8/V10/V12 red/carbon intake manifolds
    if (sil.hasMidEngineBay) {
      const bayGlass = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.44, 0.025, l * 0.24),
        glassMat,
      );
      bayGlass.position.set(0, sil.haunchY + 0.005, -halfL * 0.62);
      bayGlass.rotation.x = -0.08;
      group.add(bayGlass);

      for (const side of [-1, 1]) {
        const manifold = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.07, l * 0.2),
          spec.id === 'ferrari_488_pista' ? redAccentMat : chromeMat,
        );
        manifold.position.set(side * 0.16, sil.haunchY - 0.03, -halfL * 0.62);
        group.add(manifold);
      }

      // Lamborghini V12 stepped rear glass louvers
      if (sil.hasV12Louvers) {
        for (let lv = 0; lv < 4; lv++) {
          const louver = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.52 - lv * 0.03, 0.022, 0.14),
            carbonMat,
          );
          louver.position.set(0, roofPeakY - 0.06 - lv * 0.055, -halfL * 0.38 - lv * 0.22);
          louver.rotation.x = 0.22;
          group.add(louver);
        }
      }
    }

    // A-pillars, C-pillars & wing mirrors positioned to match each car's unique cowl/roof
    const aMidZ = halfL * ((sil.cowlZFrac + sil.roofFrontZFrac) * 0.5);
    const cMidZ = halfL * ((sil.roofRearZFrac + sil.rearGlassFootZFrac) * 0.5);
    for (const side of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.78), accentBodyMat);
      aPillar.position.set(side * (w * 0.33), (sil.cowlY + roofPeakY) * 0.5, aMidZ);
      aPillar.rotation.x = -0.5;
      aPillar.rotation.z = side * 0.22;
      group.add(aPillar);

      if (!sil.hasFlyingButtresses) {
        const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.88), accentBodyMat);
        cPillar.position.set(side * (w * 0.34), (sil.haunchY + roofPeakY) * 0.5 - 0.04, cMidZ);
        cPillar.rotation.x = sil.greenhouse === 'hatch' ? 0.75 : 0.42;
        cPillar.rotation.z = side * 0.2;
        group.add(cPillar);
      }

      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.08), carbonMat);
      stalk.position.set(side * (w * 0.47), sil.cowlY + 0.06, halfL * sil.cowlZFrac - 0.14);
      stalk.rotation.z = side * 0.22;
      group.add(stalk);

      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.13), accentBodyMat);
      mirrorCap.position.set(side * (w * 0.535), sil.cowlY + 0.095, halfL * sil.cowlZFrac - 0.16);
      mirrorCap.rotation.y = -side * 0.22;
      group.add(mirrorCap);
    }

    // Roof Air Scoop / McLaren P1 Snorkel
    if (visuals.roofScoop || sil.hasRoofSnorkel) {
      const scoop = new THREE.Mesh(
        new THREE.BoxGeometry(sil.hasRoofSnorkel ? 0.3 : 0.36, 0.11, sil.hasRoofSnorkel ? 0.72 : 0.52),
        carbonMat,
      );
      scoop.position.set(0, roofPeakY + 0.045, cabinMidZ - 0.08);
      group.add(scoop);
    }

    // Hot-Hatch Integrated Roofline Tailgate Spoiler (VW Golf GTI / Fiat Punto)
    if (sil.greenhouse === 'hatch' && !options?.policeVariant) {
      const hatchWing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.065, 0.26), accentBodyMat);
      hatchWing.position.set(0, roofPeakY - 0.025, rEnd - 0.09);
      hatchWing.rotation.x = 0.14;
      hatchWing.castShadow = true;
      group.add(hatchWing);

      const hatchLip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.028, 0.11), carbonMat);
      hatchLip.position.set(0, roofPeakY - 0.005, rEnd - 0.2);
      hatchLip.rotation.x = 0.24;
      group.add(hatchLip);
    }
  }

  // =========================================================================
  // 3. FRONT SPLITTER, SIGNATURE BRAND GRILLES & SIDE SKIRTS
  // =========================================================================
  const frontZ = halfL * sil.noseExtend;
  const frontSplitter =
    visuals.frontSplitter ?? (visuals.bodyKit === 'widebody' ? 'carbon' : 'stock');
  const splitterW =
    w * (frontSplitter === 'race' ? 1.06 : frontSplitter === 'carbon' ? 1.02 : 0.96);
  const splitterLen = frontSplitter === 'race' ? 0.56 : frontSplitter === 'carbon' ? 0.42 : 0.26;
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(splitterW, frontSplitter === 'stock' ? 0.04 : 0.056, splitterLen),
    frontSplitter === 'stock' ? accentBodyMat : carbonMat,
  );
  splitter.position.set(0, 0.172, frontZ + (frontSplitter === 'race' ? 0.03 : -0.06));
  group.add(splitter);

  for (const side of [-1, 1]) {
    if (frontSplitter !== 'stock') {
      const canard = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, frontSplitter === 'race' ? 0.15 : 0.11, 0.34),
        carbonMat,
      );
      canard.position.set(side * (splitterW * 0.5), 0.23, frontZ - 0.05);
      group.add(canard);
    }
    if (frontSplitter === 'race') {
      const divePlane = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.22), carbonMat);
      divePlane.position.set(side * (w * 0.49), 0.35, frontZ - 0.16);
      divePlane.rotation.z = side * 0.22;
      group.add(divePlane);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.21, 8), chromeMat);
      rod.position.set(side * (w * 0.22), 0.265, frontZ + 0.09);
      rod.rotation.x = -0.28;
      group.add(rod);
    }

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

  // Brand-Signature Front Grille & Intakes (100% distinct per manufacturer!)
  if (!isRhino) {
    const gY = Math.max(0.32, sil.noseTipY + 0.02);
    if (sil.frontFascia === 'bmw_kidney') {
      // Iconic BMW Twin Kidney Grille with gleaming chrome surrounds
      for (const side of [-1, 1]) {
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.21, 0.09), chromeMat);
        bezel.position.set(side * 0.21, gY + 0.05, frontZ + 0.01);
        group.add(bezel);
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.105), trimMat);
        core.position.set(side * 0.21, gY + 0.05, frontZ + 0.012);
        group.add(core);
      }
      const lowerMouth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.14, 0.1), trimMat);
      lowerMouth.position.set(0, 0.27, frontZ + 0.01);
      group.add(lowerMouth);
    } else if (sil.frontFascia === 'bugatti_horseshoe') {
      // Iconic Bugatti Arched Horseshoe Grille
      const archRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 10, 20), chromeMat);
      archRing.scale.set(0.86, 1.15, 1);
      archRing.position.set(0, gY + 0.03, frontZ + 0.03);
      group.add(archRing);
      const archMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18), trimMat);
      archMesh.rotation.x = Math.PI / 2;
      archMesh.scale.set(0.86, 1, 1.15);
      archMesh.position.set(0, gY + 0.03, frontZ + 0.01);
      group.add(archMesh);
    } else if (sil.frontFascia === 'alfa_scudetto') {
      // Iconic Alfa Romeo Inverted Triangular Scudetto V-Grille
      const triShape = new THREE.Shape();
      triShape.moveTo(-0.22, 0.16);
      triShape.lineTo(0.22, 0.16);
      triShape.lineTo(0, -0.2);
      triShape.closePath();
      const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.07, bevelEnabled: false });
      const scudetto = new THREE.Mesh(triGeo, trimMat);
      scudetto.position.set(0, gY + 0.04, frontZ - 0.02);
      group.add(scudetto);
      const vLeft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.09), chromeMat);
      vLeft.position.set(-0.11, gY + 0.02, frontZ + 0.02);
      vLeft.rotation.z = 0.52;
      group.add(vLeft);
      const vRight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.09), chromeMat);
      vRight.position.set(0.11, gY + 0.02, frontZ + 0.02);
      vRight.rotation.z = -0.52;
      group.add(vRight);
    } else if (sil.frontFascia === 'audi_singleframe') {
      // Audi Wide Hexagonal Singleframe Honeycomb Grille
      const hex = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.24, 0.09), trimMat);
      hex.position.set(0, gY + 0.01, frontZ + 0.015);
      group.add(hex);
      const topRim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.026, 0.105), chromeMat);
      topRim.position.set(0, gY + 0.13, frontZ + 0.018);
      group.add(topRim);
      const botRim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.024, 0.105), chromeMat);
      botRim.position.set(0, gY - 0.11, frontZ + 0.018);
      group.add(botRim);
    } else if (sil.frontFascia === 'lexus_spindle') {
      // Lexus Hourglass Spindle Grille
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.38, 0.14, 0.09), trimMat);
      upper.position.set(0, gY + 0.1, frontZ + 0.015);
      group.add(upper);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.16, 0.09), trimMat);
      lower.position.set(0, gY - 0.04, frontZ + 0.018);
      group.add(lower);
      for (const side of [-1, 1]) {
        const pinch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.105), chromeMat);
        pinch.position.set(side * (w * 0.21), gY + 0.02, frontZ + 0.022);
        pinch.rotation.z = -side * 0.24;
        group.add(pinch);
      }
    } else if (sil.frontFascia === 'aston_slat') {
      // Aston Martin Wide Sculpted Horizontal-Slat Grille
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.21, 0.09), trimMat);
      mouth.position.set(0, gY + 0.01, frontZ + 0.01);
      group.add(mouth);
      for (let sl = -2; sl <= 2; sl++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.014, 0.105), chromeMat);
        bar.position.set(0, gY + 0.01 + sl * 0.038, frontZ + 0.015);
        group.add(bar);
      }
    } else if (sil.frontFascia === 'merc_f1') {
      // Mercedes SLR Pointed F1 Nose Cone + Panamericana Vertical Grille Bars
      const f1Cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 6), accentBodyMat);
      f1Cone.rotation.x = Math.PI / 2;
      f1Cone.position.set(0, gY + 0.06, frontZ + 0.06);
      group.add(f1Cone);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.17, 0.09), trimMat);
      mouth.position.set(0, gY - 0.03, frontZ - 0.02);
      group.add(mouth);
      for (let v = -4; v <= 4; v++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.105), chromeMat);
        slat.position.set(v * 0.095, gY - 0.03, frontZ - 0.015);
        group.add(slat);
      }
    } else if (sil.frontFascia === 'gti_redbar') {
      // Volkswagen Golf GTI Honeycomb Grille with Signature Twin Crimson GTI Accent Bars
      const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.18, 0.09), trimMat);
      grille.position.set(0, gY + 0.06, frontZ + 0.01);
      group.add(grille);
      const redBarBot = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.03, 0.112), redAccentMat);
      redBarBot.position.set(0, gY - 0.01, frontZ + 0.02);
      group.add(redBarBot);
      const redBarTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.022, 0.112), redAccentMat);
      redBarTop.position.set(0, gY + 0.13, frontZ + 0.02);
      group.add(redBarTop);
      const lowerValance = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.12, 0.1), trimMat);
      lowerValance.position.set(0, 0.27, frontZ + 0.008);
      group.add(lowerValance);
    } else if (sil.frontFascia === 'rimac_ev') {
      // Rimac Nevera R Closed Aerodynamic EV Nose (Zero Radiator Grille!) + Lower Splitter Channels
      const noseBlade = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.035, 0.14), carbonMat);
      noseBlade.position.set(0, 0.26, frontZ + 0.02);
      group.add(noseBlade);
      const cyanTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.018, 0.08), evCyanAccentMat);
      cyanTrim.position.set(0, 0.24, frontZ + 0.045);
      group.add(cyanTrim);
    } else if (sil.frontFascia === 'porsche_frog') {
      // Porsche 911 Low Plunging Nose + Raised Outboard Headlight Nacelle Fenders
      const lowerMouth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 0.16, 0.1), trimMat);
      lowerMouth.position.set(0, 0.27, frontZ - 0.01);
      group.add(lowerMouth);
    } else if (sil.hasIntercoolerCore) {
      // JDM Street Tuners (Supra, GT-R, Evo, WRX): Giant Mouth + Exposed Brushed-Aluminum Intercooler Core!
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.24, 0.12), trimMat);
      mouth.position.set(0, 0.31, frontZ + 0.005);
      group.add(mouth);
      const intercooler = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.19, 0.08), chromeMat);
      intercooler.position.set(0, 0.31, frontZ + 0.032);
      group.add(intercooler);
      for (let f = -2; f <= 2; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.43, 0.012, 0.095), darkChromeMat);
        fin.position.set(0, 0.31 + f * 0.036, frontZ + 0.036);
        group.add(fin);
      }
      if (sil.frontFascia === 'gtr_vmotion') {
        // GT-R V-Motion black carbon upper brow
        const vBrow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.06, 0.11), carbonMat);
        vBrow.position.set(0, 0.44, frontZ + 0.02);
        group.add(vBrow);
      } else if (sil.frontFascia === 'evo_nostrils') {
        // Mitsubishi Evo central nose divider peak
        const divider = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.13), accentBodyMat);
        divider.position.set(0, 0.45, frontZ + 0.02);
        group.add(divider);
      }
    } else {
      // Aggressive Supercar / Muscle / Sports Grille
      const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.19, 0.11), trimMat);
      grille.position.set(0, Math.max(0.28, gY), frontZ + 0.005);
      group.add(grille);
      if (sil.frontFascia === 'mustang_shark') {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.025, 0.12), chromeMat);
        rim.position.set(0, gY + 0.095, frontZ + 0.012);
        group.add(rim);
      }
    }

    // Outboard Corner Brake Duct Intakes
    if (sil.frontFascia !== 'rimac_ev') {
      for (const side of [-1, 1]) {
        const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, 0.16, 0.14), trimMat);
        sideIntake.position.set(side * (w * 0.35), 0.31, frontZ - 0.05);
        sideIntake.rotation.y = side * 0.18;
        group.add(sideIntake);
      }
    }
  }

  // =========================================================================
  // 4. SIGNATURE LED HEADLIGHTS + VOLUMETRIC BEAMS + SIGNATURE TAILLIGHTS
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

  const beamLength = 10.5;
  const beamGeo = new THREE.ConeGeometry(1.55, beamLength, 16, 1, true);
  beamGeo.translate(0, -beamLength * 0.5, 0);
  beamGeo.rotateX(-Math.PI / 2);

  const hlY = isRhino ? 0.72 : Math.max(0.45, sil.noseTipY + 0.17);
  const hlZ = frontZ - 0.1;

  if (!isRhino && sil.headlights === 'full_lightbar') {
    // Rimac Nevera R Continuous Futuristic Full-Width Front LED Light Bar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.042, 0.1), drlMat);
    bar.position.set(0, hlY, hlZ + 0.08);
    group.add(bar);
  }

  for (const side of [-1, 1]) {
    const hlX = side * (w * 0.34);

    if (sil.headlights === 'angel_eyes') {
      // BMW Iconic Dual Angel-Eye LED Halo Rings
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.2), trimMat);
      housing.position.set(hlX, hlY, hlZ);
      housing.rotation.y = side * 0.16;
      group.add(housing);
      for (const off of [-0.1, 0.1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 8, 18), drlMat);
        ring.position.set(hlX + off, hlY, hlZ + 0.095);
        ring.rotation.y = side * 0.16;
        group.add(ring);
      }
    } else if (sil.headlights === 'round_4point') {
      // Porsche 911 Iconic Raised Oval Frog-Eye Headlight Pod
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 18), projectorMat);
      pod.rotation.x = Math.PI / 2 - 0.38;
      pod.position.set(hlX, hlY + 0.06, hlZ - 0.06);
      group.add(pod);
      const podBezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 8, 20), darkChromeMat);
      podBezel.rotation.x = -0.38;
      podBezel.position.set(hlX, hlY + 0.08, hlZ - 0.01);
      group.add(podBezel);
    } else if (sil.headlights === 'y_drl') {
      // Lamborghini Y-Shaped Stealth LED DRL
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.09), drlMat);
      stem.position.set(hlX, hlY, hlZ + 0.08);
      stem.rotation.y = side * 0.26;
      group.add(stem);
      const forkTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.08), drlMat);
      forkTop.position.set(hlX + side * 0.12, hlY + 0.04, hlZ + 0.04);
      forkTop.rotation.z = side * 0.55;
      group.add(forkTop);
      const forkBot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.08), drlMat);
      forkBot.position.set(hlX + side * 0.12, hlY - 0.04, hlZ + 0.04);
      forkBot.rotation.z = -side * 0.55;
      group.add(forkBot);
    } else if (sil.headlights === 'vertical_boomerang') {
      // Ferrari 488 Tall Swept Vertical Boomerang Headlights
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.58), drlMat);
      blade.position.set(hlX, hlY + 0.07, hlZ - 0.14);
      blade.rotation.x = 0.26;
      blade.rotation.y = side * 0.16;
      group.add(blade);
    } else if (sil.headlights === 'crescent_blade') {
      // McLaren Curved Crescent Boomerang Headlights
      const crescent = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.022, 8, 16, Math.PI * 0.9),
        drlMat,
      );
      crescent.position.set(hlX, hlY + 0.02, hlZ + 0.05);
      crescent.rotation.z = side * 0.85;
      crescent.rotation.y = side * 0.35;
      group.add(crescent);
    } else if (sil.headlights === 'quad_eyes') {
      // Bugatti 8-LED Rectangular Quad-Eye Bar
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.16), trimMat);
      housing.position.set(hlX, hlY, hlZ + 0.03);
      group.add(housing);
      for (let q = 0; q < 4; q++) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.06), drlMat);
        eye.position.set(hlX - 0.15 + q * 0.1, hlY, hlZ + 0.095);
        group.add(eye);
      }
    } else if (sil.headlights !== 'full_lightbar') {
      // Sculpted Multi-Projector LED Cluster with DRL Signature
      const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.125, 0.22), trimMat);
      hlHousing.position.set(hlX, hlY, hlZ);
      hlHousing.rotation.y = side * 0.22;
      group.add(hlHousing);

      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.032, 0.08), drlMat);
      drl.position.set(hlX, hlY - 0.03, hlZ + 0.085);
      drl.rotation.y = side * 0.24;
      drl.rotation.z = side * 0.12;
      group.add(drl);

      for (const pOff of [-0.095, 0.08]) {
        const lens = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12),
          projectorMat,
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.set(hlX + pOff, hlY + 0.015, hlZ + 0.092);
        group.add(lens);
      }
    }

    // Forward volumetric headlight beam cone + bloom halo
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hlX, hlY, hlZ + 0.14);
    beam.rotation.x = 0.055;
    beam.rotation.y = side * 0.035;
    headlightBeams.add(beam);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.48), haloMat);
    halo.position.set(hlX, hlY, hlZ + 0.16);
    headlightBeams.add(halo);
  }

  // =========================================================================
  // 5. SIGNATURE REAR FASCIA, BRAND TAILLIGHTS, DIFFUSER & EXHAUSTS
  // =========================================================================
  const rearZ = -halfL * sil.tailExtend;
  const rearY = isRhino ? 0.88 : Math.max(0.62, sil.tailDeckY - 0.13);
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.24, 0.1), trimMat);
  rearFascia.position.set(0, rearY - 0.03, rearZ + 0.02);
  group.add(rearFascia);

  if (sil.taillights === 'quad_round_gtr') {
    // Nissan GT-R / Corvette Iconic Quad Circular Afterburner Taillights!
    for (const side of [-1, 1]) {
      for (const [rOff, rad] of [
        [0.34, 0.082],
        [0.19, 0.068],
      ] as [number, number][]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.02, 10, 22), brakeLights);
        ring.position.set(side * (w * rOff), rearY + 0.01, rearZ - 0.032);
        group.add(ring);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.55, rad * 0.55, 0.04, 14), brakeLights);
        core.rotation.x = Math.PI / 2;
        core.position.set(side * (w * rOff), rearY + 0.01, rearZ - 0.022);
        group.add(core);
      }
    }
  } else if (sil.taillights === 'twin_round_ferrari') {
    // Ferrari 488 Signature Twin Deep Circular Afterburner Taillights
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.024, 10, 22), brakeLights);
      ring.position.set(side * (w * 0.34), rearY + 0.02, rearZ - 0.035);
      group.add(ring);
    }
  } else if (sil.taillights === 'tribar_mustang') {
    // Ford Mustang GT500 Iconic Vertical Tri-Bar Sequential Taillights
    for (const side of [-1, 1]) {
      for (let b = -1; b <= 1; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.08), brakeLights);
        bar.position.set(side * (w * 0.31) + b * 0.11, rearY + 0.01, rearZ - 0.025);
        bar.rotation.z = side * 0.08;
        group.add(bar);
      }
    }
  } else if (sil.taillights === 'y_lambo') {
    // Lamborghini Triple-Y Angular LED Rear Taillights
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.038, 0.09), brakeLights);
      bar.position.set(side * (w * 0.3), rearY + 0.03, rearZ - 0.028);
      group.add(bar);
      for (const off of [-0.14, 0.02, 0.16]) {
        const yTick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.095, 0.08), brakeLights);
        yTick.position.set(side * (w * 0.28) + off, rearY + 0.03, rearZ - 0.03);
        yTick.rotation.z = side * 0.42;
        group.add(yTick);
      }
    }
  } else if (sil.taillights === 'blade_bugatti' || sil.taillights === 'ev_bar_rimac' || sil.taillights === 'full_bar') {
    // Razor-Thin Continuous Full-Width LED Tail Blade (Bugatti / Porsche / Rimac / NSX)
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.84, sil.taillights === 'blade_bugatti' ? 0.032 : 0.05, 0.09),
      brakeLights,
    );
    blade.position.set(0, rearY + 0.025, rearZ - 0.025);
    group.add(blade);
    if (sil.taillights === 'ev_bar_rimac') {
      const evAccent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.02, 0.095), evCyanAccentMat);
      evAccent.position.set(0, rearY - 0.03, rearZ - 0.024);
      group.add(evAccent);
    }
  } else if (sil.taillights === 'ribbon_mclaren') {
    // McLaren P1 Sweeping Curved Rear LED Ribbon
    for (const side of [-1, 1]) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.022, 8, 18, Math.PI * 0.85),
        brakeLights,
      );
      arc.position.set(side * (w * 0.28), rearY - 0.06, rearZ - 0.03);
      arc.rotation.z = side > 0 ? 0.15 : Math.PI - 0.15;
      group.add(arc);
    }
  } else if (sil.taillights === 'vertical_hatch') {
    // Fiat Punto Vertical Tailgate Lamps
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.09), brakeLights);
      lamp.position.set(side * (w * 0.38), rearY + 0.08, rearZ - 0.02);
      group.add(lamp);
    }
  } else {
    // Sculpted Dual-Blade LED Rear Clusters
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.036, 0.08), brakeLights);
    tailBar.position.set(0, rearY + 0.035, rearZ - 0.018);
    group.add(tailBar);
    for (const side of [-1, 1]) {
      const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.062, 0.1), brakeLights);
      upperBlade.position.set(side * (w * 0.3), rearY + 0.03, rearZ - 0.025);
      upperBlade.rotation.y = -side * 0.14;
      group.add(upperBlade);

      const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.044, 0.095), brakeLights);
      lowerBlade.position.set(side * (w * 0.31), rearY - 0.042, rearZ - 0.022);
      lowerBlade.rotation.y = -side * 0.14;
      group.add(lowerBlade);

      const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.034, 0.1), reverseLights);
      revStrip.position.set(side * (w * 0.14), rearY - 0.042, rearZ - 0.024);
      group.add(revStrip);
    }
  }

  // Sculpted Carbon Rear Diffuser with Vertical Aero Strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.19, 0.3), carbonMat);
  diffuser.position.set(0, 0.24, rearZ + 0.06);
  group.add(diffuser);
  for (const fx of [-0.34, -0.12, 0.12, 0.34]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.34), carbonMat);
    fin.position.set(fx * w * 0.72, 0.23, rearZ + 0.02);
    group.add(fin);
  }

  // Brand-Specific Exhaust Layouts & Nitrous Flames
  const upg = options?.upgrades;
  const perfPowerLevel = upg ? upg.engine + upg.turbo + upg.nitrous + upg.transmission : 0;
  const hasPerfGlow = !options?.policeVariant && perfPowerLevel > 0;
  const perfTierRatio = Math.min(1, perfPowerLevel / 12);
  const exhaustGlowColor =
    sil.exhaust === 'ev_diffuser'
      ? 0x00f0ff
      : upg && upg.nitrous >= 2
        ? 0x00f0ff
        : upg && upg.turbo >= 2
          ? 0x38bdf8
          : 0xff6b2b;
  const exhaustGlowMat =
    hasPerfGlow || sil.exhaust === 'ev_diffuser'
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
    color: sil.exhaust === 'ev_diffuser' || (upg && upg.nitrous >= 3) ? 0x00e5ff : 0x22d3ee,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf0fdff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameAuraMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const createPlasmaFlame = (radius: number, length: number): THREE.Mesh => {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(radius, length, 12), flameMat);
    const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.52, length * 0.72, 10), flameCoreMat);
    core.position.y = -length * 0.14;
    outer.add(core);
    const aura = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.48, length * 0.88, 12), flameAuraMat);
    aura.position.y = -length * 0.04;
    outer.add(aura);
    outer.visible = false;
    return outer;
  };
  const exhaustOuterGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.26, 14);
  exhaustOuterGeo.rotateX(Math.PI / 2);
  const exhaustInnerGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.27, 12);
  exhaustInnerGeo.rotateX(Math.PI / 2);

  if (sil.exhaust === 'ev_diffuser') {
    // Rimac Electric Track Hypercar: Twin Glowing Electric Aero Venturi Channels (Zero Tailpipes!)
    for (const side of [-1, 1]) {
      const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.1), evCyanAccentMat);
      ventGlow.position.set(side * (w * 0.22), 0.28, rearZ - 0.05);
      group.add(ventGlow);
      const flame = createPlasmaFlame(0.12, 1.15);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * (w * 0.22), 0.28, rearZ - 0.58);
      group.add(flame);
      nitroFlames.push(flame);
    }
  } else if (sil.exhaust === 'single_hex_center') {
    // McLaren P1 Single Massive Central Hexagonal Titanium Exhaust
    const hexPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.28, 6).rotateX(Math.PI / 2),
      chromeMat,
    );
    hexPipe.position.set(0, 0.44, rearZ - 0.04);
    group.add(hexPipe);
    const hexBore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.29, 6).rotateX(Math.PI / 2),
      exhaustGlowMat ?? trimMat,
    );
    hexBore.position.set(0, 0.44, rearZ - 0.05);
    group.add(hexBore);
    const flame = createPlasmaFlame(0.15, 1.38);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.44, rearZ - 0.68);
    group.add(flame);
    nitroFlames.push(flame);
  } else if (sil.exhaust === 'quad_center_high' || sil.exhaust === 'twin_center_gt3') {
    // Center-Clustered Supercar/Hypercar Exhausts (Lamborghini / Corvette / Bugatti / Porsche GT3 / Alfa GTAm)
    const offsets =
      sil.exhaust === 'twin_center_gt3' ? [-0.085, 0.085] : [-0.18, -0.06, 0.06, 0.18];
    const exY = sil.exhaust === 'quad_center_high' ? 0.36 : 0.26;
    for (const ox of offsets) {
      const pipe = new THREE.Mesh(exhaustOuterGeo, chromeMat);
      pipe.position.set(ox, exY, rearZ - 0.04);
      group.add(pipe);
      const bore = new THREE.Mesh(exhaustInnerGeo, exhaustGlowMat ?? trimMat);
      bore.position.set(ox, exY, rearZ - 0.05);
      group.add(bore);
    }
    for (const side of [-1, 1]) {
      const flame = createPlasmaFlame(0.125, 1.28);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * 0.1, exY, rearZ - 0.64);
      group.add(flame);
      nitroFlames.push(flame);
    }
  } else if (sil.exhaust === 'side_exit') {
    // Iconic Side-Exit Motorsport Pipes (BMW M3 GTR, Mercedes SLR, Dodge Viper ACR) + Rear Racing Tips
    for (const side of [-1, 1]) {
      for (const zOff of [-0.085, 0.085]) {
        const sPipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.052, 0.24, 14).rotateZ(Math.PI / 2),
          chromeMat,
        );
        sPipe.position.set(side * (w * 0.495), 0.21, axleRearZ + 0.62 + zOff);
        group.add(sPipe);
        const sBore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.25, 10).rotateZ(Math.PI / 2),
          exhaustGlowMat ?? trimMat,
        );
        sBore.position.set(side * (w * 0.5), 0.21, axleRearZ + 0.62 + zOff);
        group.add(sBore);
      }
      // Blazing side-exit electric-blue plasma flame swept outward-rearward by slipstream
      const sideFlame = createPlasmaFlame(0.115, 0.96);
      sideFlame.rotation.order = 'YXZ';
      sideFlame.rotation.x = -Math.PI / 2;
      sideFlame.rotation.y = -side * 0.48;
      sideFlame.position.set(side * (w * 0.51 + 0.2), 0.21, axleRearZ + 0.21);
      group.add(sideFlame);
      nitroFlames.push(sideFlame);

      // Subtle dual rear titanium race tips in diffuser for unmistakable rear-chase silhouette
      const rearTip = new THREE.Mesh(exhaustOuterGeo, chromeMat);
      rearTip.position.set(side * (w * 0.26), 0.25, rearZ - 0.035);
      group.add(rearTip);
      const rearBore = new THREE.Mesh(exhaustInnerGeo, exhaustGlowMat ?? trimMat);
      rearBore.position.set(side * (w * 0.26), 0.25, rearZ - 0.045);
      group.add(rearBore);

      const flame = createPlasmaFlame(0.145, 1.42);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * (w * 0.26), 0.25, rearZ - 0.72);
      group.add(flame);
      nitroFlames.push(flame);
    }
  } else {
    // Twin / Quad Outer Sports Exhausts
    const tipOffsets = sil.exhaust === 'dual_jdm_cannon' ? [0] : [-0.072, 0.072];
    for (const side of [-1, 1]) {
      for (const offset of tipOffsets) {
        const pipe = new THREE.Mesh(exhaustOuterGeo, chromeMat);
        if (sil.exhaust === 'dual_jdm_cannon') pipe.scale.set(1.35, 1.35, 1.1);
        pipe.position.set(side * (w * 0.27) + offset, 0.25, rearZ - 0.04);
        group.add(pipe);
        const bore = new THREE.Mesh(exhaustInnerGeo, exhaustGlowMat ?? trimMat);
        if (sil.exhaust === 'dual_jdm_cannon') bore.scale.set(1.35, 1.35, 1.1);
        bore.position.set(side * (w * 0.27) + offset, 0.25, rearZ - 0.05);
        group.add(bore);
      }
      const flame = createPlasmaFlame(0.13, 1.28);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * (w * 0.27), 0.25, rearZ - 0.65);
      group.add(flame);
      nitroFlames.push(flame);
    }
  }

  // =========================================================================
  // 6. 3D MOUNTED BRAND EMBLEMS DIRECTLY ON FRONT NOSE, REAR TRUNK & WORDMARK
  // =========================================================================
  if (!isRhino && brandBadgeMat && hullGeoForSample) {
    const sampleGeos = hoodDomeGeoForSample
      ? [hullGeoForSample, hoodDomeGeoForSample]
      : [hullGeoForSample];

    // 6A. Front Hood / Nose Raised 3D Machined Brand Medallion
    const noseBadgeZ = halfL * sil.noseBadgeZFrac;
    const noseTopY = sampleSurfaceTopY(sampleGeos, noseBadgeZ, 0.14, sil.noseTipY + 0.16);
    const noseAheadY = sampleSurfaceTopY(sampleGeos, noseBadgeZ + 0.11, 0.1, noseTopY - 0.05);
    const noseBehindY = sampleSurfaceTopY(sampleGeos, noseBadgeZ - 0.11, 0.1, noseTopY + 0.05);
    const computedSlope = Math.atan2(noseBehindY - noseAheadY, 0.22);
    const finalPitch = THREE.MathUtils.clamp(
      -Math.PI / 2 + computedSlope * 0.9,
      -Math.PI / 2 - 0.06,
      -0.38,
    );

    const frontBadgeGroup = new THREE.Group();
    frontBadgeGroup.name = 'frontBrandBadge';
    const frontMountBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.124, 0.136, 0.022, 28),
      chromeMat,
    );
    frontMountBase.rotation.x = Math.PI / 2;
    frontBadgeGroup.add(frontMountBase);

    const frontFaceDisc = new THREE.Mesh(new THREE.CircleGeometry(0.116, 28), brandBadgeMat);
    frontFaceDisc.position.z = 0.013;
    frontBadgeGroup.add(frontFaceDisc);

    // Position flush on top of the front nose/hood crest with zero clipping
    frontBadgeGroup.position.set(0, noseTopY + 0.016, noseBadgeZ);
    frontBadgeGroup.rotation.x = finalPitch;
    group.add(frontBadgeGroup);

    // 6B. Rear Trunk / Decklid Brand Medallion + High-Contrast Chrome Brand/Model Nameplate
    const exactTailZ = sampleRearFaceZ(hullGeoForSample, rearY - 0.18, rearY + 0.16, rearZ);
    const badgeMountZ = Math.min(exactTailZ, rearZ) - 0.034;

    const rearBadgeGroup = new THREE.Group();
    rearBadgeGroup.name = 'rearBrandBadge';
    const rearMountBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.104, 0.114, 0.02, 28),
      chromeMat,
    );
    rearMountBase.rotation.x = Math.PI / 2;
    rearBadgeGroup.add(rearMountBase);

    const rearFaceDisc = new THREE.Mesh(new THREE.CircleGeometry(0.096, 28), brandBadgeMat);
    rearFaceDisc.position.z = 0.012;
    rearBadgeGroup.add(rearFaceDisc);

    rearBadgeGroup.position.set(0, rearY + 0.072, badgeMountZ);
    rearBadgeGroup.rotation.y = Math.PI;
    group.add(rearBadgeGroup);

    // Chrome Rear Brand Lettering & Model Plaque directly below the rear badge
    if (spec.id === 'bmw_m3_gtr') {
      // Hero BMW M3 GTR embossed reflective "GTR RACER" rear plate + right-side ///M3 trunk badge
      const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.225, 0.022), chromeMat);
      plateFrame.position.set(0, rearY - 0.115, badgeMountZ + 0.006);
      group.add(plateFrame);

      const gtrPlateMat = new THREE.MeshStandardMaterial({
        map: getGtrLicensePlateTexture(),
        emissive: 0xdbeafe,
        emissiveMap: getGtrLicensePlateTexture(),
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.18,
      });
      const plateFace = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.195), gtrPlateMat);
      plateFace.position.set(0, rearY - 0.115, badgeMountZ - 0.007);
      plateFace.rotation.y = Math.PI;
      group.add(plateFace);

      // Right trunk lid ///M3 motorsport badge (from rear chase camera, -X is right side)
      const m3BadgeMat = new THREE.MeshStandardMaterial({
        map: getM3TrunkBadgeTexture(),
        transparent: true,
        roughness: 0.22,
        metalness: 0.72,
        emissive: 0x93c5fd,
        emissiveIntensity: 0.14,
      });
      const m3Badge = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), m3BadgeMat);
      m3Badge.position.set(-w * 0.255, rearY + 0.09, badgeMountZ - 0.005);
      m3Badge.rotation.y = Math.PI;
      group.add(m3Badge);
    } else if (brandWordmarkMat) {
      const wordmarkBacking = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.17, 0.02), darkChromeMat);
      wordmarkBacking.position.set(0, rearY - 0.12, badgeMountZ + 0.008);
      group.add(wordmarkBacking);

      const wordmarkFace = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.155), brandWordmarkMat);
      wordmarkFace.position.set(0, rearY - 0.12, badgeMountZ - 0.005);
      wordmarkFace.rotation.y = Math.PI;
      group.add(wordmarkFace);
    }
  } else {
    // Police license plate
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      roughness: 0.4,
      metalness: 0.25,
    });
    const licensePlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.04), plateMat);
    licensePlate.position.set(0, rearY - 0.17, rearZ - 0.01);
    group.add(licensePlate);
  }

  // =========================================================================
  // 7. SCULPTED AERODYNAMIC REAR SPOILER / GT WING
  // =========================================================================
  if (!isRhino && !options?.policeVariant && visuals.spoiler !== 'none') {
    const deckY = Math.max(0.76, sil.tailDeckY);
    if (visuals.spoiler === 'lip') {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.065, 0.18), carbonMat);
      lip.position.set(0, deckY + 0.02, rearZ + 0.14);
      lip.rotation.x = 0.28;
      lip.castShadow = true;
      group.add(lip);
    } else {
      const spoilerY = visuals.spoiler === 'drag' ? deckY + 0.16 : deckY + 0.27;
      const wingW = visuals.spoiler === 'drag' ? w * 0.94 : w * 1.03;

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
      wingBlade.position.set(0, spoilerY, rearZ + 0.16);
      wingBlade.castShadow = true;
      group.add(wingBlade);

      for (const side of [-1, 1]) {
        const pylonH = Math.max(0.14, spoilerY - deckY + 0.02);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.035, pylonH, 0.16), carbonMat);
        pylon.position.set(side * (w * 0.26), deckY - 0.02 + pylonH * 0.5, rearZ + 0.24);
        pylon.rotation.x = -0.22;
        group.add(pylon);

        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.19, 0.34), carbonMat);
        endplate.position.set(side * (wingW * 0.5 + 0.01), spoilerY - 0.01, rearZ + 0.16);
        endplate.rotation.x = 0.06;
        group.add(endplate);
      }
    }
  }

  // =========================================================================
  // 8. POLICE LIGHTBAR (FOR COP PURSUIT VEHICLES)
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
  // 9. PRECISION WHEEL HIERARCHY WITH MOUNTED BRAND CENTER-CAP EMBLEMS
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
    emissive: new THREE.Color(0xff3d00),
    emissiveIntensity: 0,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.policeVariant ? '#dc2626' : visuals.caliperColor || '#dc2626'),
    roughness: 0.22,
    metalness: 0.55,
  });

  const rimOuterR = wheelRadius * 0.72;
  const rotorR = wheelRadius * 0.58;
  const hubR = wheelRadius * 0.2; // Slightly larger hub cap so the brand center-cap emblem is crisp!
  const spokeLen = rimOuterR - hubR - 0.01;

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
  const rotorHatGeo = new THREE.CylinderGeometry(hubR * 1.1, hubR * 1.1, 0.065, 16);
  rotorHatGeo.rotateZ(Math.PI / 2);
  const centerCapGeo = new THREE.CylinderGeometry(hubR, hubR, 0.042, 20);
  centerCapGeo.rotateZ(Math.PI / 2);
  const wheelEmblemGeo = new THREE.CircleGeometry(hubR * 0.92, 20);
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
    const outerSign = x > 0 ? 1 : -1;

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(
      outerSign * (wheelThick * 0.14),
      0.04,
      isFront ? -rotorR * 0.72 : rotorR * 0.72,
    );
    caliper.rotation.x = isFront ? 0.25 : -0.25;
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    spinGroup.name = `${name}_spin`;

    const tire = new THREE.Mesh(isFront ? frontTireGeo : rearTireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const outerSidewall = new THREE.Mesh(sidewallGeo, tireMat);
    outerSidewall.position.x = outerSign * (wheelThick * 0.4);
    spinGroup.add(outerSidewall);

    const innerSidewall = new THREE.Mesh(sidewallGeo, tireMat);
    innerSidewall.position.x = -outerSign * (wheelThick * 0.4);
    spinGroup.add(innerSidewall);

    const barrel = new THREE.Mesh(isFront ? frontBarrelGeo : rearBarrelGeo, darkChromeMat);
    spinGroup.add(barrel);

    const outerLip = new THREE.Mesh(lipGeo, chromeMat);
    outerLip.position.x = outerSign * (wheelThick * 0.44);
    spinGroup.add(outerLip);

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = outerSign * (wheelThick * 0.14);
    spinGroup.add(rotor);

    const rotorHat = new THREE.Mesh(rotorHatGeo, darkChromeMat);
    rotorHat.position.x = outerSign * (wheelThick * 0.17);
    spinGroup.add(rotorHat);

    const rimStyle = options?.policeVariant ? 'fiveSpoke' : visuals.rims;
    const faceX =
      rimStyle === 'deepDish' ? outerSign * (wheelThick * 0.26) : outerSign * (wheelThick * 0.38);
    const spokeRadiusMid = hubR + spokeLen * 0.5;

    if (sil.hasEVAeroDiscs && rimStyle === 'stock') {
      // Rimac Electric Track Hypercar Futuristic Closed Turbine Aero-Disc Wheel
      const aeroRing = new THREE.Mesh(
        new THREE.CylinderGeometry(rimOuterR * 0.94, rimOuterR * 0.94, 0.022, 24).rotateZ(Math.PI / 2),
        carbonMat,
      );
      aeroRing.position.x = faceX - outerSign * 0.01;
      spinGroup.add(aeroRing);
      const bladeGeo = new THREE.BoxGeometry(0.026, spokeLen, 0.032);
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, rimMat);
        blade.position.set(
          faceX + outerSign * 0.004,
          Math.cos(angle) * spokeRadiusMid,
          Math.sin(angle) * spokeRadiusMid,
        );
        blade.rotation.x = angle + 0.28;
        spinGroup.add(blade);
      }
    } else if (rimStyle === 'fiveSpoke') {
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
      for (let i = 0; i < 5; i++) {
        const baseAngle = (i / 5) * Math.PI * 2;
        for (const branch of [-1, 1]) {
          const angle = baseAngle + branch * 0.19;
          const spoke = new THREE.Mesh(spokeGeo, rimMat);
          spoke.position.set(
            faceX - outerSign * 0.015,
            Math.cos(angle) * spokeRadiusMid,
            Math.sin(angle) * spokeRadiusMid,
          );
          spoke.rotation.x = angle;
          spoke.rotation.z = outerSign * 0.12;
          spinGroup.add(spoke);
        }
      }
    }

    // Center-lock alloy hub cap + Mounted Exterior Brand Emblem Medallion!
    const centerCap = new THREE.Mesh(centerCapGeo, chromeMat);
    centerCap.position.x = faceX - outerSign * 0.012;
    spinGroup.add(centerCap);

    if (brandBadgeMat) {
      const wheelBadge = new THREE.Mesh(wheelEmblemGeo, brandBadgeMat);
      wheelBadge.position.x = faceX + outerSign * 0.012;
      wheelBadge.rotation.y = outerSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      spinGroup.add(wheelBadge);
    }

    pivot.add(spinGroup);
    // Wheels mount directly to rootGroup (unsprung) so tires stay locked on asphalt during pitch & roll
    rootGroup.add(pivot);
    return { pivot, spinGroup };
  };

  const fl = buildWheelAssembly('frontLeftWheel', trackFrontX, axleFrontZ, true);
  const fr = buildWheelAssembly('frontRightWheel', -trackFrontX, axleFrontZ, true);
  const rl = buildWheelAssembly('rearLeftWheel', trackRearX, axleRearZ, false);
  const rr = buildWheelAssembly('rearRightWheel', -trackRearX, axleRearZ, false);

  const wheels: THREE.Object3D[] = [fl.spinGroup, fr.spinGroup, rl.spinGroup, rr.spinGroup];
  const frontWheelPivots: THREE.Object3D[] = [fl.pivot, fr.pivot];

  // =========================================================================
  // 10. GROUNDED SOFT CONTACT SHADOW & OPTIONAL NEON UNDERGLOW KIT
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
  rootGroup.add(contactShadow);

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
    rootGroup.add(underglowPlane);

    const neonBarMat = new THREE.MeshBasicMaterial({ color: glowColor });
    for (const side of [-1, 1]) {
      const sideTube = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, l * 0.52), neonBarMat);
      sideTube.position.set(side * (w * 0.46), 0.145, 0);
      group.add(sideTube);
    }
  }

  // =========================================================================
  // 11. ARTICULATED PHYSICAL DOORS (HINGED) + STEERING WHEEL & SEAT ANCHORS
  // =========================================================================
  const doorCabinMidZ = halfL * ((sil.roofFrontZFrac + sil.roofRearZFrac) * 0.5);
  const doorLength = Math.min(1.18, Math.max(0.82, l * 0.26));
  const doorFrontZ = doorCabinMidZ + doorLength * 0.52;
  const halfW = w * 0.5;
  const doorOuterX = halfW * 0.98;
  const doorBaseY = 0.34;
  const doorLowerH = Math.max(0.36, sil.cowlY - doorBaseY - 0.04);
  const doorUpperH = Math.max(0.28, sil.roofPeakY - sil.cowlY - 0.06);

  const doorInnerTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161922,
    roughness: 0.78,
    metalness: 0.08,
  });
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060b14,
    roughness: 0.1,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });

  const buildArticulatedDoor = (side: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * doorOuterX, doorBaseY, doorFrontZ);

    // Outer painted door skin extending rearward (-Z) from front A-pillar hinge
    const skin = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, doorLowerH, doorLength),
      bodyMat,
    );
    skin.position.set(-side * 0.01, doorLowerH * 0.5, -doorLength * 0.5);
    skin.castShadow = true;
    pivot.add(skin);

    // Dark interior door panel card + armrest visible when door swings open
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, doorLowerH * 0.86, doorLength * 0.9),
      doorInnerTrimMat,
    );
    card.position.set(-side * 0.042, doorLowerH * 0.5, -doorLength * 0.5);
    pivot.add(card);

    // Framed side window pane
    const winPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, doorUpperH * 0.86, doorLength * 0.78),
      doorGlassMat,
    );
    winPane.position.set(-side * 0.06, doorLowerH + doorUpperH * 0.44, -doorLength * 0.52);
    winPane.rotation.z = side * 0.22;
    pivot.add(winPane);

    // Metallic exterior door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.14), chromeMat);
    handle.position.set(side * 0.024, doorLowerH * 0.82, -doorLength * 0.76);
    pivot.add(handle);

    // Side wing mirror mounted on the front corner of the door
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.095), bodyMat);
    mirrorHousing.position.set(side * 0.085, doorLowerH + 0.03, -0.14);
    pivot.add(mirrorHousing);

    group.add(pivot);
    return pivot;
  };

  const driverDoorPivot = buildArticulatedDoor(1);
  const passengerDoorPivot = buildArticulatedDoor(-1);

  // Interior steering wheel + column on Driver (+X) side
  const steeringWheel = new THREE.Group();
  const seatY = Math.max(0.36, sil.cowlY - 0.36);
  steeringWheel.position.set(w * 0.21, sil.cowlY + 0.04, doorCabinMidZ + 0.34);
  steeringWheel.rotation.x = 0.36;
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.02, 8, 18),
    doorInnerTrimMat,
  );
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.036, 10).rotateX(Math.PI / 2),
    chromeMat,
  );
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.018), chromeMat);
  steeringWheel.add(wheelRim, wheelHub, spokeH);
  group.add(steeringWheel);

  const driverSeatLocal = new THREE.Vector3(w * 0.21, seatY - 0.24, doorCabinMidZ - 0.08);
  const passengerSeatLocal = new THREE.Vector3(-w * 0.21, seatY - 0.24, doorCabinMidZ - 0.08);
  const driverStandLocal = new THREE.Vector3(halfW + 0.56, 0, doorCabinMidZ - 0.12);
  const passengerStandLocal = new THREE.Vector3(-(halfW + 0.56), 0, doorCabinMidZ - 0.12);
  const hoodFrontLocal = new THREE.Vector3(0, 0, halfL * sil.noseExtend + 0.55);

  const setDoorOpen = (side: 'driver' | 'passenger', open01: number) => {
    const clamped = THREE.MathUtils.clamp(open01, 0, 1);
    const maxAngle = 1.08; // ~62 degrees realistic car door opening arc
    if (side === 'driver') {
      driverDoorPivot.rotation.y = -clamped * maxAngle;
    } else {
      passengerDoorPivot.rotation.y = clamped * maxAngle;
    }
  };

  return {
    group: rootGroup,
    chassisGroup,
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
    brakeDiscMat: rotorMat,
    exhaustGlowMat,
    underglowMat,
    lightBarRed,
    lightBarBlue,
    driverDoorPivot,
    passengerDoorPivot,
    steeringWheel,
    driverSeatLocal,
    passengerSeatLocal,
    driverStandLocal,
    passengerStandLocal,
    hoodFrontLocal,
    setDoorOpen,
  };
}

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

/**
 * Builds realistic metropolitan Fairhaven Freight box trucks and Fairhaven Transit city buses
 * compatible with the TrafficCar rig interface (rotating wheels, headlights, glowing brake lights).
 */
export function buildCommercialTrafficRig(
  kind: 'taxi' | 'suv' | 'van' | 'truck' | 'bus',
  accentHex = '#1d4ed8',
): BuiltCarRig {
  const rootGroup = new THREE.Group();
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassisGroup';
  rootGroup.add(chassisGroup);
  const group = chassisGroup;

  const isBus = kind === 'bus';
  const isTruck = kind === 'truck';
  const isVan = kind === 'van';
  const isSuv = kind === 'suv';
  const isTaxi = kind === 'taxi';
  const wheelRadius = isBus ? 0.54 : isTruck ? 0.48 : isSuv ? 0.41 : isVan ? 0.4 : 0.36;
  const halfTrack = isBus ? 1.24 : isTruck ? 1.12 : isVan ? 1.02 : isSuv ? 0.98 : 0.92;
  const frontZ = isBus ? 3.1 : isTruck ? 2.35 : isVan ? 1.85 : isSuv ? 1.56 : 1.48;
  const rearZ = isBus ? -3.0 : isTruck ? -2.15 : isVan ? -1.85 : isSuv ? -1.52 : -1.45;

  const cabMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(isTaxi ? '#f5b800' : accentHex),
    roughness: isTaxi || isSuv ? 0.16 : 0.28,
    metalness: isTaxi || isSuv ? 0.48 : 0.34,
    clearcoat: isTaxi || isSuv ? 1.0 : 0.72,
    clearcoatRoughness: isTaxi || isSuv ? 0.05 : 0.14,
    envMapIntensity: 1.45,
  });
  const cargoMat = new THREE.MeshPhysicalMaterial({
    color: isBus ? 0xe8edf3 : isVan ? 0xf1f5f9 : 0xdbe1e8,
    roughness: 0.42,
    metalness: 0.18,
    clearcoat: 0.35,
    clearcoatRoughness: 0.24,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0x161a22,
    roughness: 0.56,
    metalness: 0.45,
    clearcoat: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ef,
    roughness: 0.15,
    metalness: 0.92,
    envMapIntensity: 1.55,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d17,
    roughness: 0.1,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.75,
  });
  const interiorGlowMat = new THREE.MeshBasicMaterial({ color: 0xf7e3b2 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff5db,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  const reverseLights = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xb6c0cc,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.4,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.55 });
  const brakeDiscMat = new THREE.MeshStandardMaterial({ color: 0x8a95a5, roughness: 0.34, metalness: 0.82 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.86, metalness: 0.08 });

  const makeExtrudedTrafficProfile = (pts: Array<[number, number]>, width: number, bevel = 0.06) => {
    const sh = new THREE.Shape();
    sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
    sh.closePath();
    const depth = Math.max(0.2, width - bevel * 2);
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.72,
      bevelSegments: 3,
      curveSegments: 10,
    });
    geo.translate(0, 0, -depth * 0.5);
    geo.rotateY(-Math.PI / 2);
    return geo;
  };

  if (isBus) {
    // Fairhaven Transit Metropolitan City Bus (sculpted beveled nose, window mullions, HVAC pod)
    const busBodyGeo = makeExtrudedTrafficProfile(
      [
        [4.62, 0.44],
        [4.7, 1.35],
        [4.56, 3.24],
        [-4.62, 3.28],
        [-4.68, 0.44],
      ],
      2.6,
      0.08,
    );
    const busHull = new THREE.Mesh(busBodyGeo, cargoMat);
    busHull.castShadow = true;
    busHull.receiveShadow = true;
    const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.18, 9.3), cabMat);
    lowerBand.position.set(0, 1.08, 0);
    const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(2.64, 1.06, 8.2), glassMat);
    sideWindows.position.set(0, 2.42, -0.05);
    const interiorStrip = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.2, 7.6), interiorGlowMat);
    interiorStrip.position.set(0, 2.82, -0.05);
    for (let m = -3.4; m <= 3.4; m += 1.36) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.1, 0.1), trimMat);
      mullion.position.set(0, 2.42, m);
      group.add(mullion);
    }
    const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.46, 0.12), glassMat);
    frontWindshield.position.set(0, 2.22, 4.62);
    frontWindshield.rotation.x = -0.08;
    const destBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.34, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    destBoard.position.set(0, 3.08, 4.6);
    const hvacPod = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 4.7), trimMat);
    hvacPod.position.set(0, 3.45, -0.3);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.38, 0.28), trimMat);
    bumperF.position.set(0, 0.52, 4.68);
    const bumperR = bumperF.clone();
    bumperR.position.set(0, 0.52, -4.68);
    group.add(busHull, lowerBand, sideWindows, interiorStrip, frontWindshield, destBoard, hvacPod, bumperF, bumperR);
  } else if (isTruck) {
    // Fairhaven Freight Commercial Box Delivery Truck with sloped cab nose & corrugated box ribs
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.42, 6.8), trimMat);
    chassis.position.set(0, 0.58, 0);
    const cabGeo = makeExtrudedTrafficProfile(
      [
        [3.42, 0.56],
        [3.46, 1.42],
        [3.22, 2.46],
        [1.36, 2.5],
        [1.36, 0.56],
      ],
      2.24,
      0.07,
    );
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.84, 0.12), glassMat);
    cabGlass.position.set(0, 1.98, 3.35);
    cabGlass.rotation.x = -0.22;
    const cabSideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.27, 0.72, 1.15), glassMat);
    cabSideGlass.position.set(0, 1.98, 2.38);
    const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.58, 4.78), cargoMat);
    cargoBox.position.set(0, 2.16, -1.18);
    cargoBox.castShadow = true;
    cargoBox.receiveShadow = true;
    const cargoBand = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.34, 4.8), cabMat);
    cargoBand.position.set(0, 1.34, -1.18);
    for (let rib = -3.1; rib <= 0.8; rib += 0.95) {
      const sideRib = new THREE.Mesh(new THREE.BoxGeometry(2.49, 2.44, 0.06), trimMat);
      sideRib.position.set(0, 2.16, rib);
      group.add(sideRib);
    }
    const aeroDeflector = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.58, 1.25), cargoMat);
    aeroDeflector.position.set(0, 2.86, 2.02);
    aeroDeflector.rotation.x = 0.38;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.12), chromeMat);
    grille.position.set(0, 1.06, 3.45);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.32, 0.24), chromeMat);
    bumperF.position.set(0, 0.56, 3.48);
    group.add(chassis, cab, cabGlass, cabSideGlass, cargoBox, cargoBand, aeroDeflector, grille, bumperF);
  } else if (isVan) {
    // Express Commercial City Delivery Van with beveled sculpted front hood & raked windshield
    const vanGeo = makeExtrudedTrafficProfile(
      [
        [2.72, 0.42],
        [2.7, 1.18],
        [2.26, 1.44],
        [1.56, 2.34],
        [-2.62, 2.38],
        [-2.72, 0.42],
      ],
      2.06,
      0.075,
    );
    const vanBody = new THREE.Mesh(vanGeo, cargoMat);
    vanBody.castShadow = true;
    vanBody.receiveShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 5.18), cabMat);
    stripe.position.set(0, 1.12, -0.04);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.94, 0.12), glassMat);
    windshield.position.set(0, 1.88, 1.92);
    windshield.rotation.x = -0.62;
    const frontSideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.09, 0.64, 1.22), glassMat);
    frontSideGlass.position.set(0, 1.82, 1.12);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.38, 0.12), trimMat);
    grille.position.set(0, 0.88, 2.71);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.3, 0.22), trimMat);
    bumperF.position.set(0, 0.48, 2.68);
    const bumperR = bumperF.clone();
    bumperR.position.set(0, 0.48, -2.68);
    group.add(vanBody, stripe, windshield, frontSideGlass, grille, bumperF, bumperR);
  } else if (isSuv) {
    // Sculpted 5-Door Metropolitan Urban SUV (beveled hood, raked windshield, flared fenders, chrome grille)
    const suvBodyGeo = makeExtrudedTrafficProfile(
      [
        [2.44, 0.38],
        [2.46, 0.96],
        [2.22, 1.14],
        [1.12, 1.24],
        [0.44, 1.88],
        [-1.96, 1.86],
        [-2.42, 1.22],
        [-2.46, 0.42],
      ],
      2.02,
      0.075,
    );
    const suvBody = new THREE.Mesh(suvBodyGeo, cabMat);
    suvBody.castShadow = true;
    suvBody.receiveShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.8, 0.1), glassMat);
    windshield.position.set(0, 1.54, 0.8);
    windshield.rotation.x = -0.78;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.66, 0.1), glassMat);
    rearGlass.position.set(0, 1.54, -2.18);
    rearGlass.rotation.x = 0.56;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.48, 2.48), glassMat);
    sideGlass.position.set(0, 1.54, -0.68);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.36, 0.12), trimMat);
    grille.position.set(0, 0.84, 2.46);
    for (let g = -1; g <= 1; g++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.032, 0.14), chromeMat);
      slat.position.set(0, 0.84 + g * 0.1, 2.47);
      group.add(slat);
    }
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.28, 0.22), trimMat);
    bumperF.position.set(0, 0.46, 2.42);
    const bumperR = bumperF.clone();
    bumperR.position.set(0, 0.46, -2.42);
    for (const rx of [-0.66, 0.66]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 2.15), chromeMat);
      rail.position.set(rx, 1.94, -0.72);
      group.add(rail);
    }
    group.add(suvBody, windshield, rearGlass, sideGlass, grille, bumperF, bumperR);
  } else {
    // Iconic NYC Yellow Medallion Cab Sedan — Sculpted 3-box sedan profile + glowing rooftop TAXI beacon!
    const taxiBodyGeo = makeExtrudedTrafficProfile(
      [
        [2.32, 0.32],
        [2.36, 0.78],
        [2.05, 0.94],
        [1.06, 1.04],
        [0.4, 1.56],
        [-0.92, 1.55],
        [-1.56, 1.06],
        [-2.28, 1.0],
        [-2.36, 0.36],
      ],
      1.88,
      0.07,
    );
    const taxiHull = new THREE.Mesh(taxiBodyGeo, cabMat);
    taxiHull.castShadow = true;
    taxiHull.receiveShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.76, 0.09), glassMat);
    windshield.position.set(0, 1.29, 0.74);
    windshield.rotation.x = -0.84;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.72, 0.09), glassMat);
    rearGlass.position.set(0, 1.3, -1.24);
    rearGlass.rotation.x = 0.82;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.42, 1.72), glassMat);
    sideGlass.position.set(0, 1.28, -0.26);
    const checkerStripe = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.11, 3.6), trimMat);
    checkerStripe.position.set(0, 0.74, -0.02);
    const taxiSignBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.3), trimMat);
    taxiSignBase.position.set(0, 1.62, -0.18);
    const taxiSignGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.21, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xffdf59 }),
    );
    taxiSignGlow.position.set(0, 1.74, -0.18);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.1), chromeMat);
    grille.position.set(0, 0.68, 2.34);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.18), trimMat);
    bumperF.position.set(0, 0.38, 2.31);
    const bumperR = bumperF.clone();
    bumperR.position.set(0, 0.38, -2.31);
    group.add(
      taxiHull,
      windshield,
      rearGlass,
      sideGlass,
      checkerStripe,
      taxiSignBase,
      taxiSignGlow,
      grille,
      bumperF,
      bumperR,
    );
  }

  // Side-view mirrors & wheel-arch flares on all traffic archetypes
  const mirrorX = isBus ? 1.44 : isTruck ? 1.28 : isVan ? 1.15 : isSuv ? 1.1 : 1.03;
  const mirrorY = isBus ? 1.95 : isTruck ? 1.78 : isVan ? 1.56 : isSuv ? 1.32 : 1.08;
  const mirrorZ = isBus ? 4.35 : isTruck ? 2.85 : isVan ? 1.55 : isSuv ? 0.92 : 0.78;
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, isBus || isTruck ? 0.32 : 0.1, 0.14),
      trimMat,
    );
    mirror.position.set(side * mirrorX, mirrorY, mirrorZ);
    group.add(mirror);
  }

  // Headlights & Taillights
  const lightZFront = isBus ? 4.72 : isTruck ? 3.46 : isVan ? 2.74 : isSuv ? 2.48 : 2.36;
  const lightZRear = isBus ? -4.72 : isTruck ? -3.56 : isVan ? -2.74 : isSuv ? -2.48 : -2.36;
  const lightX = isBus || isTruck ? 0.88 : isVan ? 0.78 : 0.7;
  const lightY = isBus || isTruck ? 0.96 : isVan ? 0.94 : isSuv ? 0.86 : 0.72;
  for (const sx of [-lightX, lightX]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), headlightMat);
    hl.position.set(sx, lightY, lightZFront);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.08), brakeLights);
    tl.position.set(sx, lightY + 0.05, lightZRear);
    group.add(hl, tl);
  }

  // Grounded Contact Shadow directly on rootGroup (unsprung)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(
      isBus ? 3.2 : isTruck ? 2.9 : isVan ? 2.6 : 2.45,
      isBus ? 10.2 : isTruck ? 7.8 : isVan ? 6.1 : 5.3,
    ),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  rootGroup.add(shadowPlane);

  // 4 Articulated Multi-Part 3D Wheels (tire + sidewall ring + recessed metallic rim + 5 spokes + rotor)
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  const tireThick = isBus || isTruck ? 0.38 : 0.28;
  const tTireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, tireThick, 20).rotateZ(Math.PI / 2);
  const tSideGeo = new THREE.TorusGeometry(wheelRadius - 0.045, 0.042, 8, 20).rotateY(Math.PI / 2);
  const tBarrelGeo = new THREE.CylinderGeometry(wheelRadius * 0.66, wheelRadius * 0.66, tireThick * 0.92, 16, 1, true).rotateZ(Math.PI / 2);
  const tRotorGeo = new THREE.CylinderGeometry(wheelRadius * 0.54, wheelRadius * 0.54, 0.032, 16).rotateZ(Math.PI / 2);
  const tHubGeo = new THREE.CylinderGeometry(wheelRadius * 0.2, wheelRadius * 0.2, 0.05, 12).rotateZ(Math.PI / 2);
  const tSpokeGeo = new THREE.BoxGeometry(0.024, wheelRadius * 0.52, 0.046);
  const tCaliperGeo = new THREE.BoxGeometry(0.068, 0.14, 0.09);

  const makeWheel = (x: number, z: number, isFront: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, wheelRadius, z);
    const outerSign = x > 0 ? 1 : -1;

    const caliper = new THREE.Mesh(tCaliperGeo, caliperMat);
    caliper.position.set(outerSign * (tireThick * 0.12), 0.03, isFront ? -wheelRadius * 0.38 : wheelRadius * 0.38);
    pivot.add(caliper);

    const wheelG = new THREE.Group();
    const tire = new THREE.Mesh(tTireGeo, tireMat);
    tire.castShadow = true;
    const sidewall = new THREE.Mesh(tSideGeo, tireMat);
    sidewall.position.x = outerSign * (tireThick * 0.42);
    const barrel = new THREE.Mesh(tBarrelGeo, trimMat);
    const rotor = new THREE.Mesh(tRotorGeo, brakeDiscMat);
    rotor.position.x = outerSign * (tireThick * 0.12);
    const hub = new THREE.Mesh(tHubGeo, chromeMat);
    hub.position.x = outerSign * (tireThick * 0.38);
    wheelG.add(tire, sidewall, barrel, rotor, hub);

    const spokeMid = wheelRadius * 0.36;
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(tSpokeGeo, rimMat);
      spoke.position.set(outerSign * (tireThick * 0.34), Math.cos(ang) * spokeMid, Math.sin(ang) * spokeMid);
      spoke.rotation.x = ang;
      wheelG.add(spoke);
    }

    pivot.add(wheelG);
    rootGroup.add(pivot);
    wheels.push(wheelG);
    if (isFront) frontWheelPivots.push(pivot);
    return pivot;
  };

  const frontLeftWheel = makeWheel(halfTrack, frontZ, true);
  const frontRightWheel = makeWheel(-halfTrack, frontZ, true);
  const rearLeftWheel = makeWheel(halfTrack, rearZ, false);
  const rearRightWheel = makeWheel(-halfTrack, rearZ, false);

  const headlightBeams = new THREE.Group();
  group.add(headlightBeams);

  const driverDoorPivot = new THREE.Group();
  const passengerDoorPivot = new THREE.Group();
  const steeringWheel = new THREE.Group();

  return {
    group: rootGroup,
    chassisGroup,
    frontLeftWheel,
    frontRightWheel,
    rearLeftWheel,
    rearRightWheel,
    wheelRadius,
    wheels,
    frontWheelPivots,
    brakeLights,
    reverseLights,
    headlightBeams,
    nitroFlames: [],
    bodyMaterials: [cabMat],
    baseBodyEmissive: new THREE.Color(0x000000),
    baseBodyEmissiveIntensity: 0,
    aeroMat: trimMat,
    rimMat,
    caliperMat,
    brakeDiscMat,
    driverDoorPivot,
    passengerDoorPivot,
    steeringWheel,
    driverSeatLocal: new THREE.Vector3(0.6, 1.3, frontZ),
    passengerSeatLocal: new THREE.Vector3(-0.6, 1.3, frontZ),
    driverStandLocal: new THREE.Vector3(1.8, 0, frontZ),
    passengerStandLocal: new THREE.Vector3(-1.8, 0, frontZ),
    hoodFrontLocal: new THREE.Vector3(0, 1.1, lightZFront + 1.0),
    setDoorOpen: () => {},
  };
}

