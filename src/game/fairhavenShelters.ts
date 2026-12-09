import * as THREE from 'three';
import {
  FAIRHAVEN_HIDING_SHEDS,
  FAIRHAVEN_SAFEHOUSES,
  type FairhavenHidingShedSpec,
  type FairhavenSafehouseSpec,
  type HidingShedStyle,
} from './data';
import type { DistrictId, SafehouseId } from './types';

export interface SafehouseGarage3D {
  id: SafehouseId;
  name: string;
  shortLabel: string;
  district: DistrictId;
  districtName: string;
  subtitle: string;
  nodeId: string;
  x: number;
  z: number;
  roadX: number;
  roadZ: number;
  heading: number;
  bayWidth: number;
  bayDepth: number;
  unlockedByDefault: boolean;
  group: THREE.Group;
  shutterMesh: THREE.Mesh;
  shutterClosed: number; // 0 = open, 1 = closed
  shutterMat: THREE.MeshStandardMaterial;
  statusBarMat: THREE.MeshBasicMaterial;
  entryPadMat: THREE.MeshBasicMaterial;
  entryRingMat: THREE.MeshBasicMaterial;
  interiorLight: THREE.PointLight;
  interiorLightMat: THREE.MeshBasicMaterial;
  beaconBeamMat: THREE.MeshBasicMaterial;
}

export interface HidingSpot3D {
  id: string;
  name: string;
  district: DistrictId;
  districtName: string;
  subtitle: string;
  style: HidingShedStyle;
  nodeId: string;
  x: number;
  z: number;
  roadX: number;
  roadZ: number;
  heading: number;
  bayWidth: number;
  bayDepth: number;
  radius: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  entryPadMat: THREE.MeshBasicMaterial;
  exteriorLightMats: THREE.MeshBasicMaterial[];
  exteriorLight: THREE.PointLight;
  stealthDim: number; // 0 = exterior spots on, 1 = dimmed stealth mode
}

function createShutterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal corrugated steel slats
  const slatCount = 22;
  const slatH = 512 / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const y = i * slatH;
    const grad = ctx.createLinearGradient(0, y, 0, y + slatH);
    grad.addColorStop(0, '#3e4652');
    grad.addColorStop(0.28, '#2c323c');
    grad.addColorStop(0.75, '#1d2229');
    grad.addColorStop(1, '#12151a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 512, slatH);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y + 1, 512, 2);
  }

  // Subtle vertical steel reinforcing ribs
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(14, 0, 12, 512);
  ctx.fillRect(486, 0, 12, 512);

  // Center brushed stencil band
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fillRect(72, 210, 368, 56);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FAIRHAVEN SAFEHOUSE', 256, 238);

  // Hazard yellow/black stripe along the bottom seal
  const stripeY = 468;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, stripeY, 512, 44);
  ctx.fillStyle = '#111317';
  for (let x = -44; x < 560; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, stripeY);
    ctx.lineTo(x + 24, stripeY);
    ctx.lineTo(x + 6, 512);
    ctx.lineTo(x - 18, 512);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSafehouseSignTexture(shortLabel: string, districtName: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, 1024, 192);

  // Subtle top/bottom hairline rules
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillRect(0, 184, 1024, 8);

  // House / Garage emblem on left
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(42, 104);
  ctx.lineTo(86, 56);
  ctx.lineTo(130, 104);
  ctx.stroke();
  ctx.strokeRect(56, 100, 60, 48);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(72, 114, 28, 34);

  // Main title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 56px "Rajdhani", "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`SAFEHOUSE  //  ${shortLabel}`, 160, 76);

  // Subtitle
  ctx.fillStyle = '#10b981';
  ctx.font = '700 26px monospace';
  ctx.fillText(`${districtName.toUpperCase()}  •  GARAGE  •  REPAIR  •  AUTO-SAVE`, 162, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEntryZoneDecalTexture(
  line1: string,
  line2: string,
  accentHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Translucent dark backing with crisp corner brackets
  ctx.fillStyle = 'rgba(8, 12, 18, 0.52)';
  ctx.fillRect(28, 28, 456, 456);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(32, 32, 448, 448);

  // Directional drive-in chevrons pointing into bay (-Z = up on canvas)
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [126, 184, 242]) {
    ctx.beginPath();
    ctx.moveTo(156, cy + 36);
    ctx.lineTo(256, cy - 16);
    ctx.lineTo(356, cy + 36);
    ctx.stroke();
  }

  // Labels
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Rajdhani", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 256, 356);

  ctx.fillStyle = accentHex;
  ctx.font = '700 22px monospace';
  ctx.fillText(line2, 256, 408);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createShedSignTexture(title: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f131a';
  ctx.fillRect(0, 0, 768, 128);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 768, 7);
  ctx.fillRect(0, 121, 768, 7);

  ctx.fillStyle = '#f59e0b';
  ctx.font = '800 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COOLDOWN SHELTER  •  STEALTH BAY', 384, 42);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '800 36px "Rajdhani", "Inter", sans-serif';
  ctx.fillText(title.toUpperCase(), 384, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSafehouseGarage(
  spec: FairhavenSafehouseSpec,
  baseY: number,
  shutterTex: THREE.CanvasTexture,
  safehouseDecalTex: THREE.CanvasTexture,
): SafehouseGarage3D {
  const group = new THREE.Group();
  group.position.set(spec.x, baseY, spec.z);
  group.rotation.y = spec.heading;

  const w = spec.bayWidth; // 11.4
  const d = spec.bayDepth; // 15.0
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const wallH = 5.6;

  // District-themed architectural material palette
  const wallColors: Record<SafehouseId, number> = {
    rosewood_garage: 0x353b45,
    downtown_vault: 0x1e2430,
    camden_docks: 0x333c42,
    coastal_overlook: 0x3b4450,
  };
  const trimColors: Record<SafehouseId, number> = {
    rosewood_garage: 0x7c5838,
    downtown_vault: 0x475569,
    camden_docks: 0xb45309,
    coastal_overlook: 0x0284c7,
  };

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.9,
    metalness: 0.05,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    roughness: 0.85,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColors[spec.id],
    roughness: 0.72,
    metalness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColors[spec.id],
    roughness: 0.45,
    metalness: 0.45,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.35,
    metalness: 0.82,
  });
  const liftRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.38,
    metalness: 0.48,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x141619,
    roughness: 0.92,
    metalness: 0.04,
  });

  // 1. Concrete foundation plinth & seamless paved driveway apron reaching the road shoulder
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 0.65, d + 2.0), concreteMat);
  foundation.position.set(0, -0.24, 0);
  foundation.receiveShadow = true;
  group.add(foundation);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.16, 11.5), apronMat);
  apron.position.set(0, 0.01, halfD + 5.2);
  apron.receiveShadow = true;
  group.add(apron);

  // Polished epoxy bay floor slab
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x2b313a,
    roughness: 0.32,
    metalness: 0.22,
  });
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.12, d - 0.5), floorMat);
  bayFloor.position.set(0, 0.04, 0);
  bayFloor.receiveShadow = true;
  group.add(bayFloor);

  // 2. Side walls, back wall, front portal piers, and cantilevered steel roof deck
  const sideWallGeo = new THREE.BoxGeometry(0.65, wallH, d + 0.4);
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(sideWallGeo, wallMat);
    sw.position.set(side * (halfW + 0.25), wallH * 0.5, 0);
    sw.castShadow = true;
    sw.receiveShadow = true;
    group.add(sw);

    // Exterior architectural accent rib
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH - 0.6, d - 1.2), trimMat);
    rib.position.set(side * (halfW + 0.62), wallH * 0.5, 0);
    group.add(rib);

    // Front steel corner columns framing the roll-up door
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, wallH + 0.2, 1.0), steelMat);
    pier.position.set(side * (halfW - 0.35), wallH * 0.5 + 0.1, halfD);
    pier.castShadow = true;
    group.add(pier);

    // Safety bollards flanking the doorway outside
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.15, 10), liftRedMat);
    bollard.position.set(side * (halfW - 0.35), 0.58, halfD + 1.15);
    group.add(bollard);
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, wallH, 0.7), wallMat);
  backWall.position.set(0, wallH * 0.5, -halfD - 0.1);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Cantilevered flat roof & front fascia overhang
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 2.2, 0.65, d + 4.4), steelMat);
  roofSlab.position.set(0, wallH + 0.28, 1.4);
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  group.add(roofSlab);

  const parapetTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 2.36, 0.32, d + 4.56), trimMat);
  parapetTrim.position.set(0, wallH + 0.68, 1.4);
  group.add(parapetTrim);

  // Front lintel header box (houses the rolled-up steel shutter drum)
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 1.05, 0.9), steelMat);
  lintel.position.set(0, wallH - 0.45, halfD);
  group.add(lintel);

  // 3. Animated Roll-Up Steel Garage Door (pivots downward from y = 4.75!)
  const doorHeight = 4.72;
  const doorGeo = new THREE.BoxGeometry(w - 1.65, doorHeight, 0.18);
  doorGeo.translate(0, -doorHeight * 0.5, 0); // Top edge sits at local y = 0!
  const shutterMat = new THREE.MeshStandardMaterial({
    map: shutterTex,
    roughness: 0.42,
    metalness: 0.78,
  });
  const shutterMesh = new THREE.Mesh(doorGeo, shutterMat);
  shutterMesh.position.set(0, doorHeight + 0.08, halfD + 0.05);
  shutterMesh.scale.y = 0.08; // Starts rolled up open
  shutterMesh.castShadow = true;
  group.add(shutterMesh);

  // 4. Illuminated Overhead SAFEHOUSE Fascia Sign + Live Status LED Bar (Emerald / Crimson)
  const signTex = createSafehouseSignTexture(spec.shortLabel, spec.districtName);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.65, 0.22), signMat);
  signBoard.position.set(0, wallH + 1.5, halfD + 3.45);
  group.add(signBoard);

  const statusBarMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const statusBar = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.16, 0.24), statusBarMat);
  statusBar.position.set(0, wallH + 0.42, halfD + 3.6);
  group.add(statusBar);

  // 5. Interior Warm Bay Lighting, Two-Post Hydraulic Lift, Rolling Tool Chest & Spare Tires
  const interiorLightMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
  for (const lz of [-3.6, 1.8]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 3.6, 0.12, 0.42), interiorLightMat);
    strip.position.set(0, wallH - 0.12, lz);
    group.add(strip);
  }
  const interiorLight = new THREE.PointLight(0xffcf7a, 3.2, 26, 1.6);
  interiorLight.position.set(0, wallH - 0.6, -1.0);
  group.add(interiorLight);

  // Two-post hydraulic lift columns positioned safely at left/right bay flanks (x = ±4.45)
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.8, 0.42), liftRedMat);
    post.position.set(side * 4.45, 1.9, -1.2);
    group.add(post);

    const footPlate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.85), steelMat);
    footPlate.position.set(side * 4.45, 0.12, -1.2);
    group.add(footPlate);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.24), steelMat);
    arm.position.set(side * 3.95, 0.45, -1.2);
    group.add(arm);
  }
  // Overhead lift hydraulic cross-beam
  const liftBeam = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.24, 0.3), liftRedMat);
  liftBeam.position.set(0, 3.85, -1.2);
  group.add(liftBeam);

  // Red rolling tool chest against back-left corner
  const toolChest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.85), liftRedMat);
  toolChest.position.set(-3.7, 0.75, -halfD + 1.1);
  group.add(toolChest);
  const chestTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.9), steelMat);
  chestTop.position.set(-3.7, 1.46, -halfD + 1.1);
  group.add(chestTop);

  // Workbench & stacked racing tires against back-right corner
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 0.9), steelMat);
  bench.position.set(3.2, 0.58, -halfD + 1.05);
  group.add(bench);
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
  for (let ti = 0; ti < 3; ti++) {
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.position.set(1.25, 0.22 + ti * 0.29, -halfD + 1.1);
    group.add(tire);
  }

  // 6. Glowing Holographic Ground Entry Zone & Tall Subtle Emerald Landmark Beacon
  const entryPadMat = new THREE.MeshBasicMaterial({
    map: safehouseDecalTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const entryPad = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), entryPadMat);
  entryPad.rotation.x = -Math.PI / 2;
  entryPad.position.set(0, 0.15, halfD + 4.8);
  group.add(entryPad);

  const entryRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const entryRing = new THREE.Mesh(new THREE.RingGeometry(4.1, 4.65, 32), entryRingMat);
  entryRing.rotation.x = -Math.PI / 2;
  entryRing.position.set(0, 0.14, halfD + 4.8);
  group.add(entryRing);

  const beaconBeamMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.8, 34, 16, 1, true),
    beaconBeamMat,
  );
  beaconBeam.position.set(0, 17.5, halfD + 4.8);
  group.add(beaconBeam);

  return {
    id: spec.id,
    name: spec.name,
    shortLabel: spec.shortLabel,
    district: spec.district,
    districtName: spec.districtName,
    subtitle: spec.subtitle,
    nodeId: spec.nodeId,
    x: spec.x,
    z: spec.z,
    roadX: spec.roadX,
    roadZ: spec.roadZ,
    heading: spec.heading,
    bayWidth: spec.bayWidth,
    bayDepth: spec.bayDepth,
    unlockedByDefault: spec.unlockedByDefault,
    group,
    shutterMesh,
    shutterClosed: 0.08,
    shutterMat,
    statusBarMat,
    entryPadMat,
    entryRingMat,
    interiorLight,
    interiorLightMat,
    beaconBeamMat,
  };
}

function buildHidingShed(
  spec: FairhavenHidingShedSpec,
  baseY: number,
  shedDecalTex: THREE.CanvasTexture,
): HidingSpot3D {
  const group = new THREE.Group();
  group.position.set(spec.x, baseY, spec.z);
  group.rotation.y = spec.heading;

  const w = spec.bayWidth;
  const d = spec.bayDepth;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const roofH = 4.45;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f36,
    roughness: 0.9,
    metalness: 0.06,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x222730,
    roughness: 0.45,
    metalness: 0.75,
  });
  const roofSheetMat = new THREE.MeshStandardMaterial({
    color: spec.style === 'underpass_alcove' ? 0x3b4048 : 0x2b3440,
    roughness: 0.65,
    metalness: 0.48,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.5,
    metalness: 0.3,
  });

  // Ground pad + driveway apron seamlessly joining road edge
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.42, d + 1.6), concreteMat);
  pad.position.set(0, -0.15, 0);
  pad.receiveShadow = true;
  group.add(pad);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.14, 9.5), concreteMat);
  apron.position.set(0, 0.01, halfD + 4.4);
  apron.receiveShadow = true;
  group.add(apron);

  // Distinct architecture per shed style
  if (spec.style === 'container_shelter') {
    // Two stacked/flanking 40ft freight containers + spanned corrugated roof canopy!
    const leftContMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.68,
      metalness: 0.42,
    });
    const rightContMat = new THREE.MeshStandardMaterial({
      color: 0x8c3b20,
      roughness: 0.72,
      metalness: 0.38,
    });
    const leftCont = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, d - 0.6), leftContMat);
    leftCont.position.set(-(halfW + 0.95), 1.8, 0);
    leftCont.castShadow = true;
    leftCont.receiveShadow = true;
    group.add(leftCont);

    const rightCont = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, d - 0.6), rightContMat);
    rightCont.position.set(halfW + 0.95, 1.8, 0);
    rightCont.castShadow = true;
    rightCont.receiveShadow = true;
    group.add(rightCont);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 3.6, 0.4), darkSteelMat);
    backWall.position.set(0, 1.8, -halfD + 0.1);
    group.add(backWall);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 4.6, 0.35, d + 1.2), roofSheetMat);
    roof.position.set(0, 3.9, 0.3);
    roof.castShadow = true;
    group.add(roof);
  } else if (spec.style === 'underpass_alcove') {
    // Thick ribbed concrete overpass piers & heavy viaduct soffit deck overhead
    const viaductMat = new THREE.MeshStandardMaterial({
      color: 0x434952,
      roughness: 0.88,
      metalness: 0.08,
    });
    for (const side of [-1, 1]) {
      const pierWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, roofH, d + 0.4), viaductMat);
      pierWall.position.set(side * (halfW + 0.55), roofH * 0.5, 0);
      pierWall.castShadow = true;
      pierWall.receiveShadow = true;
      group.add(pierWall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, roofH, 0.9), viaductMat);
    backWall.position.set(0, roofH * 0.5, -halfD - 0.1);
    group.add(backWall);

    const deckRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 3.4, 1.2, d + 2.2), viaductMat);
    deckRoof.position.set(0, roofH + 0.5, 0.4);
    deckRoof.castShadow = true;
    group.add(deckRoof);
  } else if (spec.style === 'warehouse_bay') {
    // Corrugated loading bay shell with yellow safety bollards & cantilevered dock canopy
    const bayWallMat = new THREE.MeshStandardMaterial({
      color: 0x353c45,
      roughness: 0.68,
      metalness: 0.38,
    });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, roofH, d + 0.2), bayWallMat);
      wall.position.set(side * (halfW + 0.15), roofH * 0.5, 0);
      wall.castShadow = true;
      group.add(wall);

      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.05, 8), hazardMat);
      bollard.position.set(side * (halfW - 0.25), 0.52, halfD + 0.8);
      group.add(bollard);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, roofH, 0.6), bayWallMat);
    backWall.position.set(0, roofH * 0.5, -halfD);
    group.add(backWall);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.45, d + 2.8), roofSheetMat);
    roof.position.set(0, roofH + 0.2, 0.9);
    roof.castShadow = true;
    group.add(roof);
  } else {
    // 'car_shed' — Timber-and-steel roadside covered carport / hillside turnout shed
    const timberMat = new THREE.MeshStandardMaterial({
      color: 0x5c4330,
      roughness: 0.82,
      metalness: 0.08,
    });
    const postPositions: Array<[number, number]> = [
      [-halfW, -halfD + 0.5],
      [halfW, -halfD + 0.5],
      [-halfW, 0],
      [halfW, 0],
      [-halfW, halfD - 0.5],
      [halfW, halfD - 0.5],
    ];
    for (const [px, pz] of postPositions) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, roofH, 0.38), darkSteelMat);
      post.position.set(px, roofH * 0.5, pz);
      post.castShadow = true;
      group.add(post);
    }
    // Slatted timber privacy screens along sides & back
    for (const side of [-1, 1]) {
      const slatWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, roofH - 0.7, d - 0.8), timberMat);
      slatWall.position.set(side * (halfW + 0.08), roofH * 0.5 + 0.1, 0);
      group.add(slatWall);
    }
    const backScreen = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, roofH - 0.4, 0.22), timberMat);
    backScreen.position.set(0, roofH * 0.5, -halfD + 0.3);
    group.add(backScreen);

    // Slightly sloped steel canopy roof
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 0.3, d + 2.2), roofSheetMat);
    canopy.position.set(0, roofH + 0.16, 0.5);
    canopy.rotation.x = 0.04;
    canopy.castShadow = true;
    group.add(canopy);
  }

  // Overhead shed fascia sign
  const signTex = createShedSignTexture(spec.name);
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.6, 1.05, 0.18),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signMesh.position.set(0, roofH + 0.82, halfD + 0.9);
  group.add(signMesh);

  // Dimmable Exterior Floodlights (dim automatically when player parks inside!)
  const exteriorLightMats: THREE.MeshBasicMaterial[] = [];
  for (const sx of [-halfW + 1.2, halfW - 1.2]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.4), darkSteelMat);
    housing.position.set(sx, roofH - 0.12, halfD + 0.95);
    group.add(housing);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    exteriorLightMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.26), bulbMat);
    bulb.position.set(sx, roofH - 0.25, halfD + 0.95);
    group.add(bulb);
  }

  const exteriorLight = new THREE.PointLight(0xffd27d, 2.2, 20, 1.7);
  exteriorLight.position.set(0, roofH - 0.4, halfD + 1.6);
  group.add(exteriorLight);

  // Ground entry apron decal & cooldown ring
  const entryPadMat = new THREE.MeshBasicMaterial({
    map: shedDecalTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const entryPad = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 6.0), entryPadMat);
  entryPad.rotation.x = -Math.PI / 2;
  entryPad.position.set(0, 0.14, halfD + 3.9);
  group.add(entryPad);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.45, 32), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.set(0, 0.13, 0);
  ringMesh.visible = true;
  group.add(ringMesh);

  return {
    id: spec.id,
    name: spec.name,
    district: spec.district,
    districtName: spec.districtName,
    subtitle: spec.subtitle,
    style: spec.style,
    nodeId: spec.nodeId,
    x: spec.x,
    z: spec.z,
    roadX: spec.roadX,
    roadZ: spec.roadZ,
    heading: spec.heading,
    bayWidth: spec.bayWidth,
    bayDepth: spec.bayDepth,
    radius: 11.5,
    group,
    ringMesh,
    entryPadMat,
    exteriorLightMats,
    exteriorLight,
    stealthDim: 0,
  };
}

export function buildFairhavenShelters(
  root: THREE.Group,
  getGroundHeight: (x: number, z: number) => number,
): { safehouses: SafehouseGarage3D[]; hidingSpots: HidingSpot3D[] } {
  const shutterTex = createShutterTexture();
  const safehouseDecalTex = createEntryZoneDecalTexture(
    'DRIVE IN TO ENTER SAFEHOUSE',
    'REPAIR  •  REFILL N2O  •  AUTO-SAVE',
    '#10b981',
  );
  const shedDecalTex = createEntryZoneDecalTexture(
    'COOLDOWN SHED',
    'HIDE FROM PD  •  REPAIR  •  SAVE',
    '#f59e0b',
  );

  const safehouses: SafehouseGarage3D[] = [];
  for (const spec of FAIRHAVEN_SAFEHOUSES) {
    const baseY = getGroundHeight(spec.x, spec.z);
    const sh = buildSafehouseGarage(spec, baseY, shutterTex, safehouseDecalTex);
    root.add(sh.group);
    safehouses.push(sh);
  }

  const hidingSpots: HidingSpot3D[] = [];
  for (const spec of FAIRHAVEN_HIDING_SHEDS) {
    const baseY = getGroundHeight(spec.x, spec.z);
    const shed = buildHidingShed(spec, baseY, shedDecalTex);
    root.add(shed.group);
    hidingSpots.push(shed);
  }

  return { safehouses, hidingSpots };
}
