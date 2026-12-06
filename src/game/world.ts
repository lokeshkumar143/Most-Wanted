import * as THREE from 'three';
import {
  BODY_SHOP_POS,
  DEALERSHIP_POS,
  PERF_SHOP_POS,
  SAFEHOUSE_POS,
} from './data';
import {
  EDGE_POLYLINES,
  getBiomeAt,
  getBiomeDisplayName,
  getElevatedBridgeHeight,
  getEscapeBridgeProgress,
  LANDMARK_BY_ID,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  ROAD_HALF_WIDTH,
  ROAD_WIDTH,
  ROCKPORT_NODES,
  uvToWorld,
  WORLD_SIZE,
  type BiomeId,
  type RoadPoint,
} from './rockportGraph';
import {
  buildRailwaySystem,
  getDistanceToRailway,
  RAILWAY_STATION_POS,
  type RailwaySystem,
} from './railwaySystem';
import {
  getAsphaltTexture,
  getBillboardTexture,
  getBuildingFacadeTexture,
  getChainLinkFenceTexture,
  getCottageFacadeTexture,
  getCurbStripeTexture,
  getHighwaySignTexture,
  getIntersectionTexture,
  getRetroAwningTexture,
  getRetroGroundTexture,
  getRetroStorefrontSignTexture,
  getSidewalkTexture,
  getSkyDomeTexture,
  getWaterShimmerTexture,
} from './textures';
import type { DistrictId } from './types';

export interface ChaosProp {
  id: string;
  kind: 'cone' | 'barrel' | 'barricade';
  homeX: number;
  homeZ: number;
  homeRotY: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotVx: number;
  rotVz: number;
  smashed: boolean;
  respawnTimer: number;
  mesh: THREE.Group;
}

export interface TrafficSignal {
  id: string;
  nodeId: string;
  x: number;
  z: number;
  state: 'green' | 'yellow' | 'red';
  timer: number;
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
  violationCooldown: number;
}

export interface PursuitBreaker {
  id: string;
  x: number;
  z: number;
  radius: number;
  triggered: boolean;
  cooldownTimer: number;
  group: THREE.Group;
  fallPivot: THREE.Group;
  fallProgress: number;
}

export interface HidingSpot {
  id: string;
  x: number;
  z: number;
  radius: number;
  ringMesh: THREE.Mesh;
}

export interface WorldBeacon {
  id: string;
  type: 'safehouse' | 'shop';
  title: string;
  subtitle: string;
  x: number;
  z: number;
  mesh: THREE.Group;
}

export interface RockportWorld {
  root: THREE.Group;
  pursuitBreakers: PursuitBreaker[];
  hidingSpots: HidingSpot[];
  beacons: WorldBeacon[];
  chaosProps: ChaosProp[];
  trafficSignals: TrafficSignal[];
  tunnelEdgeIds: Set<string>;
  lighthouseBeam: THREE.Group;
  bridgeBarricade: THREE.Group;
  railway: RailwaySystem;
  waterTexture: THREE.CanvasTexture;
  isBridgeOpen: () => boolean;
  setBridgeOpen: (open: boolean) => void;
  getGroundHeight: (x: number, z: number) => number;
  getDistrictAt: (x: number, z: number) => DistrictId;
  getDetailedDistrictName: (x: number, z: number) => string;
}

export function getDistrictAt(x: number, z: number): DistrictId {
  const b = getBiomeAt(x, z);
  if (b === 'rosewood') return 'rosewood';
  if (b === 'downtown') return 'downtown';
  return 'camden';
}

export function getDetailedDistrictName(x: number, z: number): string {
  return getBiomeDisplayName(getBiomeAt(x, z));
}

// Ground elevation including the iconic West Rosewood Old Rockport Broken Bridge
// and every elevated arch/suspension river & harbor bridge across Rockport!
export function getRockportGroundHeight(x: number, z: number): number {
  const b = getEscapeBridgeProgress(x, z);
  if (b.onBridge) {
    if (b.progress < 0.42) return 0;
    if (b.progress <= 0.96) {
      const t = (b.progress - 0.42) / 0.54;
      return t * t * 11.5;
    }
    if (b.progress < 1.24) return -13; // Broken chasm drop
    return 4.5; // Landing deck across the broken span!
  }
  const bridgeH = getElevatedBridgeHeight(x, z);
  if (bridgeH > 0) return bridgeH;
  return 0;
}

function seededRand(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Build a continuous curved UV-mapped ribbon mesh along any RoadPoint polyline
function createRoadRibbonGeometry(
  points: RoadPoint[],
  halfWidth: number,
  yOffset: number,
  uvRepeatPerMeter: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  const positions = new Float32Array(n * 2 * 3);
  const normals = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    if (i > 0) accDist += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    const rx = -tz;
    const rz = tx;

    const lx = p.x - rx * halfWidth;
    const lz = p.z - rz * halfWidth;
    const rxp = p.x + rx * halfWidth;
    const rzp = p.z + rz * halfWidth;

    const ly = (elevationFn ? elevationFn(lx, lz) : 0) + yOffset;
    const ry = (elevationFn ? elevationFn(rxp, rzp) : 0) + yOffset;

    const vi = i * 2;
    positions[vi * 3 + 0] = lx;
    positions[vi * 3 + 1] = ly;
    positions[vi * 3 + 2] = lz;

    positions[(vi + 1) * 3 + 0] = rxp;
    positions[(vi + 1) * 3 + 1] = ry;
    positions[(vi + 1) * 3 + 2] = rzp;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    const vCoord = accDist * uvRepeatPerMeter;
    uvs[vi * 2 + 0] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2 + 0] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < n - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build a continuous vertical guardrail/curb ribbon offset from a road polyline
function createGuardrailRibbonGeometry(
  points: RoadPoint[],
  lateralOffset: number,
  yBottom: number,
  yTop: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    if (i > 0) accDist += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    const rx = -tz;
    const rz = tx;
    const gx = p.x + rx * lateralOffset;
    const gz = p.z + rz * lateralOffset;
    const baseY = elevationFn ? elevationFn(gx, gz) : 0;

    const vi = i * 2;
    positions[vi * 3 + 0] = gx;
    positions[vi * 3 + 1] = baseY + yBottom;
    positions[vi * 3 + 2] = gz;

    positions[(vi + 1) * 3 + 0] = gx;
    positions[(vi + 1) * 3 + 1] = baseY + yTop;
    positions[(vi + 1) * 3 + 2] = gz;

    uvs[vi * 2 + 0] = accDist * 0.08;
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2 + 0] = accDist * 0.08;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < n - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d, a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build a full 3D arched highway tunnel shell extruded cleanly along a curved polyline!
function createTunnelTubeGeometry(points: RoadPoint[], halfWidth: number): THREE.BufferGeometry {
  const n = points.length;
  // 5-point concrete arch profile: left wall base -> left eave -> crown -> right eave -> right wall base
  const profile: Array<[number, number]> = [
    [-halfWidth, 0],
    [-halfWidth, 7.6],
    [0, 11.8],
    [halfWidth, 7.6],
    [halfWidth, 0],
  ];
  const pCount = profile.length;
  const positions = new Float32Array(n * pCount * 3);
  const uvs = new Float32Array(n * pCount * 2);
  const indices: number[] = [];

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    if (i > 0) accDist += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const rx = -tz;
    const rz = tx;

    for (let j = 0; j < pCount; j++) {
      const [lat, h] = profile[j];
      const vi = i * pCount + j;
      positions[vi * 3 + 0] = p.x + rx * lat;
      positions[vi * 3 + 1] = h;
      positions[vi * 3 + 2] = p.z + rz * lat;
      uvs[vi * 2 + 0] = j / (pCount - 1);
      uvs[vi * 2 + 1] = accDist * 0.04;
    }

    if (i < n - 1) {
      for (let j = 0; j < pCount - 1; j++) {
        const a = i * pCount + j;
        const b = a + 1;
        const c = (i + 1) * pCount + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Helper to place a ground slab covering UV rectangle [u0..u1, v0..v1]
function makeUvGroundSlab(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  y: number,
  mat: THREE.Material,
): THREE.Mesh {
  const w = (u1 - u0) * WORLD_SIZE;
  const h = (v1 - v0) * WORLD_SIZE;
  const center = uvToWorld((u0 + u1) * 0.5, (v0 + v1) * 0.5);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(center.x, y, center.z);
  mesh.receiveShadow = true;
  return mesh;
}

// Helper to build a steel diagonal stay cable cylinder between two 3D points
function createCableCylinder(
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5), mat);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function buildRockportWorld(maxAniso = 8): RockportWorld {
  const root = new THREE.Group();
  const pursuitBreakers: PursuitBreaker[] = [];
  const hidingSpots: HidingSpot[] = [];
  const beacons: WorldBeacon[] = [];
  const chaosProps: ChaosProp[] = [];
  const trafficSignals: TrafficSignal[] = [];
  const tunnelEdgeIds = new Set<string>();
  const lighthouseBeam = new THREE.Group();
  let bridgeOpen = false;

  // 0. Vast Golden-Hour Sky Dome wrapping the entire 10 x 10 km world!
  const skyGeo = new THREE.SphereGeometry(9500, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: getSkyDomeTexture(),
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.y = -140;
  root.add(skyDome);

  // 1. FOUR DISTINCT ORGANIC DISTRICT TERRAIN REGIONS + SHIMMERING REFLECTIVE WATER (10 x 10 km!)
  const waterTexture = getWaterShimmerTexture(maxAniso);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x163868,
    map: waterTexture,
    roughness: 0.14,
    metalness: 0.64,
    envMapIntensity: 1.45,
  });

  // Base vast shimmering ocean plane under the entire 10 km county
  const oceanBase = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), waterMat);
  oceanBase.rotation.x = -Math.PI / 2;
  oceanBase.position.y = -0.38;
  root.add(oceanBase);

  // Biome A: ROSEWOOD VILLAGE & COUNTRYSIDE VALLEY (Top-Left)
  const rosewoodGroundMat = new THREE.MeshStandardMaterial({
    map: getRetroGroundTexture('rosewood', maxAniso),
    roughness: 0.92,
    metalness: 0.04,
  });
  root.add(makeUvGroundSlab(-0.26, 0.565, -0.26, 0.575, -0.22, rosewoodGroundMat));

  // Biome B: DOWNTOWN ROCKPORT METROPOLIS (Bottom-Left)
  const downtownGroundMat = new THREE.MeshStandardMaterial({
    map: getRetroGroundTexture('downtown', maxAniso),
    roughness: 0.82,
    metalness: 0.14,
  });
  root.add(makeUvGroundSlab(-0.26, 0.575, 0.57, 1.26, -0.22, downtownGroundMat));

  // Biome C: GRAY POINT CANYON & CLIFFS (Top-Right)
  const canyonGroundMat = new THREE.MeshStandardMaterial({
    map: getRetroGroundTexture('graypoint', maxAniso),
    roughness: 0.9,
    metalness: 0.05,
  });
  root.add(makeUvGroundSlab(0.56, 0.9, -0.24, 0.535, -0.22, canyonGroundMat));

  // Biome D: POINT CAMDEN HARBOR & COAST (Bottom-Right)
  const camdenDockGroundMat = new THREE.MeshStandardMaterial({
    map: getRetroGroundTexture('camden', maxAniso),
    roughness: 0.84,
    metalness: 0.12,
  });
  root.add(makeUvGroundSlab(0.57, 0.86, 0.53, 0.885, -0.22, camdenDockGroundMat));

  const beachSandMat = new THREE.MeshStandardMaterial({
    color: 0xc28a74,
    roughness: 0.9,
    metalness: 0.04,
  });
  root.add(makeUvGroundSlab(0.835, 0.945, 0.51, 0.865, -0.19, beachSandMat));

  // Point Camden Harbor Shipping Inlet water (scaled to 10 km!)
  const harborInlet = new THREE.Mesh(new THREE.PlaneGeometry(720, 1880), waterMat);
  harborInlet.rotation.x = -Math.PI / 2;
  const harborCenter = uvToWorld(0.705, 0.76);
  harborInlet.position.set(harborCenter.x, -0.1, harborCenter.z);
  harborInlet.rotation.z = 0.16;
  root.add(harborInlet);

  // Rockport River curved channel separating Rosewood & Downtown (scaled to 10 km!)
  const riverPts: RoadPoint[] = [
    uvToWorld(-0.08, 0.575),
    uvToWorld(0.18, 0.568),
    uvToWorld(0.36, 0.585),
    uvToWorld(0.49, 0.602),
    uvToWorld(0.56, 0.645),
    uvToWorld(0.70, 0.68),
  ];
  const riverGeo = createRoadRibbonGeometry(riverPts, 134, -0.09, 0.014);
  root.add(new THREE.Mesh(riverGeo, waterMat));

  // FULL 360° LAYERED DISTANT HILLS, MOUNTAIN RANGE & HORIZON SKYLINE RING (Zero Empty Horizon!)
  const innerHillMat = new THREE.MeshStandardMaterial({
    color: 0x24333d,
    roughness: 0.94,
    metalness: 0.04,
  });
  const outerPeakMat = new THREE.MeshStandardMaterial({
    color: 0x261d40,
    roughness: 0.92,
    metalness: 0.06,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0x62507d,
    roughness: 0.86,
    metalness: 0.08,
  });

  // Inner ring of 28 rolling foothills framing inland & coastal peninsulas
  const innerRingCount = 28;
  for (let i = 0; i < innerRingCount; i++) {
    const ang = (i / innerRingCount) * Math.PI * 2;
    const rDist = 5200 + seededRand(i * 41 + 3) * 700;
    const hx = Math.cos(ang) * rDist;
    const hz = Math.sin(ang) * rDist;
    // Keep east ocean vista slightly lower so coastal sunset shines over distant islands
    const isEastOcean = Math.cos(ang) > 0.55;
    const rad = (isEastOcean ? 520 : 880) + seededRand(i * 19 + 7) * 480;
    const h = (isEastOcean ? 115 : 220) + seededRand(i * 29 + 5) * (isEastOcean ? 120 : 210);
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), innerHillMat);
    hill.position.set(hx, h * 0.42 - 8, hz);
    hill.rotation.y = seededRand(i * 13) * Math.PI;
    hill.scale.set(1.35, 1.0, 0.82);
    root.add(hill);
  }

  // Outer majestic 360° mountain silhouette range
  const outerRingCount = 24;
  for (let i = 0; i < outerRingCount; i++) {
    const ang = (i / outerRingCount) * Math.PI * 2 + 0.13;
    const rDist = 6450 + seededRand(i * 53 + 9) * 850;
    const mx = Math.cos(ang) * rDist;
    const mz = Math.sin(ang) * rDist;
    const isEastOcean = Math.cos(ang) > 0.62;
    const rad = (isEastOcean ? 780 : 1250) + seededRand(i * 31 + 11) * 520;
    const h = (isEastOcean ? 220 : 390) + seededRand(i * 37 + 13) * (isEastOcean ? 180 : 340);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), outerPeakMat);
    peak.position.set(mx, h * 0.45 - 12, mz);
    peak.rotation.y = seededRand(i * 23) * Math.PI;
    root.add(peak);
    if (!isEastOcean && h > 520) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.36, h * 0.28, 7), snowCapMat);
      ridge.position.set(mx, h * 0.82, mz);
      ridge.rotation.y = peak.rotation.y;
      root.add(ridge);
    }
  }

  // Distant Downtown Horizon Skyline Silhouette Clusters (West & South-West outer skyline!)
  const distantTowerMat = new THREE.MeshStandardMaterial({
    color: 0x16192c,
    emissive: 0x1b2b4a,
    emissiveIntensity: 0.42,
    roughness: 0.6,
    metalness: 0.35,
  });
  const distantBeaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const skylineAngles = [2.25, 2.42, 2.58, 2.74, 2.92, 3.12, 3.34];
  for (let si = 0; si < skylineAngles.length; si++) {
    const baseAng = skylineAngles[si];
    for (let k = 0; k < 5; k++) {
      const ang = baseAng + (k - 2) * 0.025;
      const dist = 5150 + seededRand(si * 17 + k * 7) * 550;
      const bw = 55 + seededRand(si * 23 + k * 11) * 65;
      const bh = 140 + seededRand(si * 29 + k * 13) * 240;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const sil = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw * 0.85), distantTowerMat);
      sil.position.set(tx, bh * 0.5 - 4, tz);
      sil.rotation.y = ang;
      root.add(sil);
      if (bh > 260) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(bw + 2, 4, bw * 0.85 + 2), distantBeaconMat);
        crown.position.set(tx, bh - 12, tz);
        crown.rotation.y = ang;
        root.add(crown);
      }
    }
  }

  // Stylized Sunset Canyon Mesas framing Gray Point!
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x7a3846, roughness: 0.88 });
  const mesaCapMat = new THREE.MeshStandardMaterial({ color: 0xb85c5c, roughness: 0.84 });
  const canyonMesas = [
    [0.62, -0.06, 620, 320],
    [0.78, -0.05, 680, 350],
    [0.72, 0.16, 185, 140],
    [0.63, 0.26, 165, 125],
    [0.73, 0.34, 195, 150],
    [0.82, 0.32, 155, 115],
    [0.62, 0.39, 170, 130],
  ];
  for (const [mu, mv, mr, mh] of canyonMesas) {
    const pt = uvToWorld(mu, mv);
    if (projectOntoRoadNetwork(pt.x, pt.z, true).dist < ROAD_HALF_WIDTH + mr * 0.72) continue;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.68, mr, mh, 7), mesaMat);
    base.position.set(pt.x, mh * 0.5 - 2, pt.z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.58, mr * 0.72, mh * 0.22, 7), mesaCapMat);
    cap.position.set(pt.x, mh + mh * 0.08 - 2, pt.z);
    root.add(base, cap);
  }

  // 2. Curved 3D Retro Asphalt Roads + Paved Sidewalks + Neon Tunnels + Suspension Bridges!
  const asphaltTex = getAsphaltTexture(maxAniso).clone();
  asphaltTex.needsUpdate = true;
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;

  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.28,
    metalness: 0.28,
  });

  const sidewalkTex = getSidewalkTexture(maxAniso).clone();
  sidewalkTex.needsUpdate = true;
  sidewalkTex.wrapS = THREE.RepeatWrapping;
  sidewalkTex.wrapT = THREE.RepeatWrapping;

  const concreteMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.68,
    metalness: 0.16,
  });
  const tunnelWallMat = new THREE.MeshStandardMaterial({
    color: 0x171830,
    roughness: 0.72,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const tunnelPortalMat = new THREE.MeshStandardMaterial({
    color: 0x262445,
    roughness: 0.62,
    metalness: 0.3,
  });
  const tunnelCeilingLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tunnelSideGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9f43, side: THREE.DoubleSide });
  const tunnelSideCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
  const tunnelMountainMat = new THREE.MeshStandardMaterial({ color: 0x3b3544, roughness: 0.92, metalness: 0.05 });
  const tunnelOverpassMat = new THREE.MeshStandardMaterial({ color: 0x2c3342, roughness: 0.78, metalness: 0.18 });
  const jerseyConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x7c8596,
    roughness: 0.82,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const jerseyReflectorMat = new THREE.MeshBasicMaterial({ color: 0xffbe0b, side: THREE.DoubleSide });
  const bridgeUndersideMat = new THREE.MeshStandardMaterial({
    color: 0x1a2235,
    roughness: 0.55,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });

  const curbTex = getCurbStripeTexture(maxAniso);
  const curbStripeMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.36,
    metalness: 0.14,
    emissive: 0x6b0b26,
    emissiveIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  const metalRailMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8cc,
    roughness: 0.28,
    metalness: 0.82,
    side: THREE.DoubleSide,
  });
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1d2345,
    roughness: 0.34,
    metalness: 0.82,
  });
  const cableSteelMat = new THREE.MeshStandardMaterial({
    color: 0xcbe4ff,
    roughness: 0.25,
    metalness: 0.88,
  });
  const rustSteelMat = new THREE.MeshStandardMaterial({
    color: 0x6f3940,
    roughness: 0.62,
    metalness: 0.52,
  });

  const biomeTrimMats: Record<BiomeId, THREE.MeshStandardMaterial> = {
    rosewood: new THREE.MeshStandardMaterial({
      color: 0xffbe0b,
      emissive: 0xff9f1c,
      emissiveIntensity: 1.85,
      side: THREE.DoubleSide,
    }),
    downtown: new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.9,
      side: THREE.DoubleSide,
    }),
    graypoint: new THREE.MeshStandardMaterial({
      color: 0xff6b3d,
      emissive: 0xf94144,
      emissiveIntensity: 1.8,
      side: THREE.DoubleSide,
    }),
    camden: new THREE.MeshStandardMaterial({
      color: 0xff2e88,
      emissive: 0xec4899,
      emissiveIntensity: 1.85,
      side: THREE.DoubleSide,
    }),
  };

  const streetLampPositions: Array<{ x: number; y: number; z: number; yaw: number; side: number; biome: BiomeId }> = [];
  const tunnelLightPositions: Array<{ x: number; z: number; yaw: number; warm: boolean }> = [];
  const gantryCandidates: Array<{ x: number; y: number; z: number; rotY: number; top: string; bottom: string; biome: BiomeId }> = [];
  const billboardCandidates: Array<{ x: number; z: number; rotY: number }> = [];

  for (const edge of EDGE_POLYLINES) {
    if (edge.isTunnel) tunnelEdgeIds.add(edge.id);

    const elevFn = edge.isEscapeBridge
      ? (x: number, z: number) => Math.max(0, getRockportGroundHeight(x, z))
      : edge.isBridge
        ? getElevatedBridgeHeight
        : undefined;

    const midPt = edge.points[Math.floor(edge.points.length / 2)];
    const edgeBiome = getBiomeAt(midPt.x, midPt.z);
    const roadHalfW =
      edge.isHighway && !edge.isTunnel && !edge.isEscapeBridge ? ROAD_HALF_WIDTH + 1.6 : ROAD_HALF_WIDTH;

    // Road deck asphalt ribbon
    const ribbonGeo = createRoadRibbonGeometry(edge.points, roadHalfW, 0.03, 0.042, elevFn);
    const ribbon = new THREE.Mesh(ribbonGeo, roadMat);
    ribbon.receiveShadow = true;
    root.add(ribbon);

    // Wide paved boulevard sidewalks / bridge walkways outside road lanes
    const shoulderGeo = createRoadRibbonGeometry(edge.points, roadHalfW + 4.4, -0.025, 0.06, elevFn);
    const shoulder = new THREE.Mesh(shoulderGeo, concreteMat);
    shoulder.receiveShadow = true;
    root.add(shoulder);

    // Thick steel girder underside deck for elevated arch bridges so bridges look solid from every angle!
    if (edge.isBridge && !edge.isEscapeBridge) {
      const underGeo = createRoadRibbonGeometry(edge.points, roadHalfW + 3.6, -1.15, 0.04, elevFn);
      root.add(new THREE.Mesh(underGeo, bridgeUndersideMat));
      for (const side of [-1, 1]) {
        const fasciaGeo = createGuardrailRibbonGeometry(
          edge.points,
          side * (roadHalfW + 4.1),
          -1.25,
          0.08,
          elevFn,
        );
        root.add(new THREE.Mesh(fasciaGeo, bridgeSteelMat));
      }
    }

    if (edge.points.length >= 5) {
      const railPts = edge.points.slice(1, edge.points.length - 1);

      // Multi-Lane Highway Concrete Jersey Center Divider (leaves intersections completely open!)
      if (edge.isHighway && !edge.isTunnel && !edge.isEscapeBridge && edge.points.length >= 7) {
        const medPts = edge.points.slice(2, edge.points.length - 2);
        for (const side of [-1, 1]) {
          const jFace = createGuardrailRibbonGeometry(medPts, side * 0.34, 0.02, 0.84, elevFn);
          root.add(new THREE.Mesh(jFace, jerseyConcreteMat));
        }
        const jTop = createRoadRibbonGeometry(medPts, 0.34, 0.85, 0.06, elevFn);
        root.add(new THREE.Mesh(jTop, jerseyConcreteMat));
        const jStrip = createRoadRibbonGeometry(medPts, 0.12, 0.89, 0.1, elevFn);
        root.add(new THREE.Mesh(jStrip, jerseyReflectorMat));
      }

      if (edge.isTunnel) {
        // --- REAL-WORLD DRIVABLE ILLUMINATED 3D HIGHWAY TUNNEL! ---
        const tunnelTubeGeo = createTunnelTubeGeometry(railPts, ROAD_HALF_WIDTH + 1.0);
        root.add(new THREE.Mesh(tunnelTubeGeo, tunnelWallMat));

        // Glowing warm-orange & cyan sidewall hazard reflector strips inside tunnel!
        for (const side of [-1, 1]) {
          const stripGeo = createGuardrailRibbonGeometry(
            railPts,
            side * (ROAD_HALF_WIDTH + 0.55),
            1.15,
            1.5,
          );
          root.add(new THREE.Mesh(stripGeo, side < 0 ? tunnelSideGlowMat : tunnelSideCyanMat));
        }

        // Exterior Terrain Cover: Sculpted Mountain/Rock Ridges OR Concrete Urban Overpass Deck!
        const isUrbanOverpass = edgeBiome === 'downtown' || edgeBiome === 'camden';
        if (isUrbanOverpass) {
          // Solid concrete urban overpass deck & side retaining walls above tunnel!
          const deckGeo = createRoadRibbonGeometry(railPts, ROAD_HALF_WIDTH + 6.5, 12.6, 0.03);
          root.add(new THREE.Mesh(deckGeo, tunnelOverpassMat));
          for (const side of [-1, 1]) {
            const retWall = createGuardrailRibbonGeometry(
              railPts,
              side * (ROAD_HALF_WIDTH + 6.4),
              -0.5,
              13.8,
            );
            root.add(new THREE.Mesh(retWall, tunnelOverpassMat));
          }
        } else {
          // Natural rocky mountain ridge arching seamlessly over rural/canyon tunnels!
          for (let i = 1; i < railPts.length - 1; i += 2) {
            const pt = railPts[i];
            const prev = railPts[i - 1];
            const next = railPts[i + 1];
            const mRot = Math.atan2(next.x - prev.x, next.z - prev.z);
            const rScale = 1.0 + seededRand(i * 17 + pt.x * 0.01) * 0.35;
            const mound = new THREE.Mesh(
              new THREE.CylinderGeometry(ROAD_HALF_WIDTH + 8, ROAD_HALF_WIDTH + 28 * rScale, 26 * rScale, 7),
              edgeBiome === 'graypoint' ? mesaMat : tunnelMountainMat,
            );
            mound.position.set(pt.x, 12.2 + 7.5 * rScale, pt.z);
            mound.rotation.y = mRot;
            mound.scale.set(1.25, 0.65, 1.55);
            root.add(mound);
          }
        }

        // Solid architectural concrete portal entry/exit arches at both ends!
        const portalIndices = [0, railPts.length - 1];
        for (const pi of portalIndices) {
          const pt = railPts[pi];
          const pA = railPts[Math.max(0, pi - 1)];
          const pB = railPts[Math.min(railPts.length - 1, pi + 1)];
          const pRot = Math.atan2(pB.x - pA.x, pB.z - pA.z);

          const portal = new THREE.Group();
          portal.position.set(pt.x, 0, pt.z);
          portal.rotation.y = pRot;

          for (const side of [-1, 1]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 15.0, 4.8), tunnelPortalMat);
            pier.position.set(side * (ROAD_HALF_WIDTH + 2.6), 7.5, 0);
            portal.add(pier);
          }
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 9.4, 4.8, 5.2), tunnelPortalMat);
          lintel.position.set(0, 12.8, 0);
          const neonBar = new THREE.Mesh(
            new THREE.BoxGeometry(ROAD_WIDTH + 1.6, 0.75, 5.4),
            new THREE.MeshBasicMaterial({ color: isUrbanOverpass ? 0x38bdf8 : 0xff9f43 }),
          );
          neonBar.position.set(0, 10.7, 0);
          portal.add(lintel, neonBar);
          root.add(portal);
        }

        // Overhead LED ceiling light strips alternating warm amber-orange & electric cyan!
        let acc = 0;
        let lightIdx = 0;
        for (let i = 1; i < railPts.length - 1; i++) {
          acc += Math.hypot(railPts[i].x - railPts[i - 1].x, railPts[i].z - railPts[i - 1].z);
          if (acc >= 52) {
            acc = 0;
            const prev = railPts[i - 1];
            const next = railPts[i + 1];
            tunnelLightPositions.push({
              x: railPts[i].x,
              z: railPts[i].z,
              yaw: Math.atan2(next.x - prev.x, next.z - prev.z),
              warm: lightIdx % 2 === 0,
            });
            lightIdx++;
          }
        }
      } else {
        // Continuous Striped Racing Curbs + Guardrails + Biome-Colored Reflector Strips!
        for (const side of [-1, 1]) {
          const curbGeo = createGuardrailRibbonGeometry(
            railPts,
            side * (roadHalfW + 0.06),
            0.02,
            0.42,
            elevFn,
          );
          root.add(new THREE.Mesh(curbGeo, curbStripeMat));

          const railGeo = createGuardrailRibbonGeometry(
            railPts,
            side * (roadHalfW + 0.44),
            0.42,
            1.15,
            elevFn,
          );
          root.add(new THREE.Mesh(railGeo, metalRailMat));

          const trimGeo = createGuardrailRibbonGeometry(
            railPts,
            side * (roadHalfW + 0.18),
            0.74,
            0.92,
            elevFn,
          );
          root.add(new THREE.Mesh(trimGeo, biomeTrimMats[edgeBiome]));
        }

        // --- REALISTIC ELEVATED CABLE-STAYED SUSPENSION BRIDGES ON WATER CROSSINGS! ---
        if (edge.isBridge && !edge.isEscapeBridge && edge.points.length >= 6) {
          for (const frac of [0.28, 0.72]) {
            const idx = Math.floor(edge.points.length * frac);
            const p = edge.points[idx];
            const p0 = edge.points[Math.max(0, idx - 1)];
            const p1 = edge.points[Math.min(edge.points.length - 1, idx + 1)];
            const bRot = Math.atan2(p1.x - p0.x, p1.z - p0.z);
            const deckY = getElevatedBridgeHeight(p.x, p.z);

            const tower = new THREE.Group();
            tower.position.set(p.x, 0, p.z);
            tower.rotation.y = bRot;

            const towerTopY = deckY + 48;
            const colTotalH = towerTopY + 7;
            const xSpan = roadHalfW + 2.2;

            for (const side of [-1, 1]) {
              // Main vertical steel pylon seated firmly below the water surface up past the elevated deck
              const col = new THREE.Mesh(new THREE.BoxGeometry(2.8, colTotalH, 3.0), bridgeSteelMat);
              col.position.set(side * xSpan, colTotalH * 0.5 - 7, 0);
              tower.add(col);

              // Heavy concrete river/harbor pier footing
              const waterPier = new THREE.Mesh(new THREE.BoxGeometry(5.2, deckY + 6.5, 8.2), concreteMat);
              waterPier.position.set(side * xSpan, (deckY - 6.5) * 0.5, 0);
              tower.add(waterPier);

              // Red aviation beacon light atop each bridge tower!
              const beacon = new THREE.Mesh(
                new THREE.SphereGeometry(0.95, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0xef4444 }),
              );
              beacon.position.set(side * xSpan, towerTopY + 1.0, 0);
              tower.add(beacon);

              // 8 diagonal steel stay cables fanning forward & backward down to the elevated bridge deck!
              for (const zDir of [-1, 1]) {
                for (let c = 1; c <= 4; c++) {
                  const anchorTop = new THREE.Vector3(side * xSpan, towerTopY - 2 - c * 4.4, 0);
                  const anchorDeck = new THREE.Vector3(
                    side * (roadHalfW + 1.1),
                    Math.max(1.0, deckY - c * 0.4 + 0.9),
                    zDir * (c * 21),
                  );
                  tower.add(createCableCylinder(anchorTop, anchorDeck, 0.16, cableSteelMat));
                }
              }
            }

            const topArch = new THREE.Mesh(new THREE.BoxGeometry(roadHalfW * 2 + 7.2, 2.8, 2.8), bridgeSteelMat);
            topArch.position.set(0, towerTopY - 4, 0);
            const midArch = new THREE.Mesh(new THREE.BoxGeometry(roadHalfW * 2 + 6.8, 1.9, 1.9), bridgeSteelMat);
            midArch.position.set(0, deckY + 14.5, 0);
            const lightStrip = new THREE.Mesh(
              new THREE.BoxGeometry(roadHalfW * 2 + 4.4, 0.65, 0.65),
              biomeTrimMats.downtown,
            );
            lightStrip.position.set(0, deckY + 13.2, 0);
            tower.add(topArch, midArch, lightStrip);
            root.add(tower);
          }
        }

        // Place Boulevard Street Lamps spaced cleanly (~86m apart) seated at exact road/bridge elevation
        let lampAcc = 0;
        for (let i = 2; i < edge.points.length - 2; i++) {
          const p = edge.points[i];
          const prev = edge.points[i - 1];
          const next = edge.points[i + 1];
          lampAcc += Math.hypot(p.x - prev.x, p.z - prev.z);
          if (lampAcc < 86) continue;
          lampAcc = 0;

          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          const side = i % 2 === 0 ? 1 : -1;
          const lx = p.x + -tz * side * (roadHalfW + 2.4);
          const lz = p.z + tx * side * (roadHalfW + 2.4);
          if (
            projectOntoRoadNetwork(lx, lz, true).dist > ROAD_HALF_WIDTH + 0.5 &&
            getDistanceToRailway(lx, lz) > 10.5
          ) {
            const ly = elevFn ? elevFn(lx, lz) : 0;
            streetLampPositions.push({
              x: lx,
              y: ly,
              z: lz,
              yaw: Math.atan2(tx, tz),
              side,
              biome: getBiomeAt(lx, lz),
            });
          }
        }
      }
    }

    // Overhead Highway Gantry Signs on major non-tunnel highways
    if (edge.isHighway && !edge.isEscapeBridge && !edge.isTunnel && edge.points.length >= 6) {
      const mid = Math.floor(edge.points.length / 2);
      const p0 = edge.points[mid - 1];
      const p1 = edge.points[mid + 1];
      const p = edge.points[mid];
      const rotY = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const fromN = NODE_BY_ID[edge.from];
      const toN = NODE_BY_ID[edge.to];
      gantryCandidates.push({
        x: p.x,
        y: elevFn ? elevFn(p.x, p.z) : 0,
        z: p.z,
        rotY,
        top: toN.areaName.toUpperCase(),
        bottom: `${fromN.areaName.toUpperCase()}  ·  EXPRESSWAY`,
        biome: edgeBiome,
      });
    }

    // Roadside billboard sites (non-tunnel, non-bridge, clear of railway)
    if (!edge.isEscapeBridge && !edge.isTunnel && !edge.isBridge && edge.points.length >= 6) {
      const idx = Math.floor(edge.points.length * 0.38);
      const p0 = edge.points[idx - 1];
      const p1 = edge.points[idx + 1];
      const p = edge.points[idx];
      let tx = p1.x - p0.x;
      let tz = p1.z - p0.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const side = idx % 2 === 0 ? 1 : -1;
      const bx = p.x + -tz * side * (roadHalfW + 8.5);
      const bz = p.z + tx * side * (roadHalfW + 8.5);
      if (
        projectOntoRoadNetwork(bx, bz, true).dist > ROAD_HALF_WIDTH + 5.0 &&
        getDistanceToRailway(bx, bz) > 16
      ) {
        billboardCandidates.push({
          x: bx,
          z: bz,
          rotY: Math.atan2(tx, tz) + (side > 0 ? -Math.PI * 0.42 : Math.PI * 0.42),
        });
      }
    }
  }

  // Instanced Tunnel Ceiling LED Strips (alternating warm amber-orange & electric cyan!)
  const dummy = new THREE.Object3D();
  const tempColor = new THREE.Color();
  if (tunnelLightPositions.length > 0) {
    const tLightInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(4.6, 0.36, 6.2),
      tunnelCeilingLightMat,
      tunnelLightPositions.length,
    );
    for (let i = 0; i < tunnelLightPositions.length; i++) {
      const tl = tunnelLightPositions[i];
      dummy.position.set(tl.x, 11.15, tl.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, tl.yaw, 0);
      dummy.updateMatrix();
      tLightInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(tl.warm ? 0xffa94d : 0x67e8f9);
      tLightInst.setColorAt(i, tempColor);
    }
    tLightInst.instanceMatrix.needsUpdate = true;
    if (tLightInst.instanceColor) tLightInst.instanceColor.needsUpdate = true;
    tLightInst.computeBoundingSphere();
    root.add(tLightInst);
  }

  // Smooth circular paved junction discs + LIVE 3D TRAFFIC SIGNAL GANTRIES!
  const interMat = new THREE.MeshStandardMaterial({
    map: getIntersectionTexture(maxAniso),
    roughness: 0.44,
    metalness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const discGeo = new THREE.CircleGeometry(ROAD_HALF_WIDTH + 1.4, 20);
  const sigPoleGeo = new THREE.CylinderGeometry(0.24, 0.32, 9.6, 6);
  const sigArmGeo = new THREE.BoxGeometry(8.5, 0.34, 0.34);
  const sigHousingGeo = new THREE.BoxGeometry(1.1, 3.0, 0.9);
  const sigLampGeo = new THREE.SphereGeometry(0.38, 8, 8);
  const sigHousingMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.55, metalness: 0.4 });
  const sigPoleMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.45, metalness: 0.72 });

  let sigIndex = 0;
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;
    const disc = new THREE.Mesh(discGeo, interMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(node.x, 0.055, node.z);
    disc.receiveShadow = true;
    root.add(disc);

    // Real-World Working 3D Traffic Signals at signalized intersections!
    if (node.hasTrafficSignal) {
      const redMat = new THREE.MeshBasicMaterial({ color: 0x3b1010 });
      const yellowMat = new THREE.MeshBasicMaterial({ color: 0x3b310c });
      const greenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

      const sigGroup = new THREE.Group();
      sigGroup.position.set(node.x, 0, node.z);

      // Place 2 overhanging cantilever traffic-light gantries on diagonal corners
      // so drivers see glowing Red / Yellow / Green lights from EVERY approach!
      const corners: Array<[number, number, number]> = [
        [ROAD_HALF_WIDTH + 1.4, ROAD_HALF_WIDTH + 1.4, Math.PI * 0.75],
        [-(ROAD_HALF_WIDTH + 1.4), -(ROAD_HALF_WIDTH + 1.4), -Math.PI * 0.25],
      ];

      for (const [cx, cz, ry] of corners) {
        const cornerG = new THREE.Group();
        cornerG.position.set(cx, 0, cz);
        cornerG.rotation.y = ry;

        const pole = new THREE.Mesh(sigPoleGeo, sigPoleMat);
        pole.position.y = 4.8;
        const arm = new THREE.Mesh(sigArmGeo, sigPoleMat);
        arm.position.set(4.1, 9.2, 0);
        const housing = new THREE.Mesh(sigHousingGeo, sigHousingMat);
        housing.position.set(7.4, 8.2, 0);

        const rLamp = new THREE.Mesh(sigLampGeo, redMat);
        rLamp.position.set(7.4, 9.05, 0);
        const yLamp = new THREE.Mesh(sigLampGeo, yellowMat);
        yLamp.position.set(7.4, 8.2, 0);
        const gLamp = new THREE.Mesh(sigLampGeo, greenMat);
        gLamp.position.set(7.4, 7.35, 0);

        cornerG.add(pole, arm, housing, rLamp, yLamp, gLamp);
        sigGroup.add(cornerG);
      }
      root.add(sigGroup);

      // Stagger initial phases so intersections across Rockport cycle realistically
      const initPhase = sigIndex % 3;
      const initState: TrafficSignal['state'] =
        initPhase === 0 ? 'green' : initPhase === 1 ? 'red' : 'yellow';
      trafficSignals.push({
        id: `sig_${node.id}`,
        nodeId: node.id,
        x: node.x,
        z: node.z,
        state: initState,
        timer: initState === 'yellow' ? 1.8 : 4 + (sigIndex % 5) * 1.4,
        redMat,
        yellowMat,
        greenMat,
        violationCooldown: 0,
      });
      sigIndex++;
    }
  }

  // 3. Retro Highway Gantry Signs & Glowing Neon Boulevard Arches (18 spread across 10 km)
  const gantryStride = Math.max(1, Math.floor(gantryCandidates.length / 18));
  let archCounter = 0;
  for (let i = 0; i < gantryCandidates.length; i += gantryStride) {
    const gs = gantryCandidates[i];
    const gGroup = new THREE.Group();
    gGroup.position.set(gs.x, gs.y, gs.z);
    gGroup.rotation.y = gs.rotY;

    const archNeonMat = biomeTrimMats[gs.biome];

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.05, 11.8, 1.05), bridgeSteelMat);
      post.position.set(side * (ROAD_HALF_WIDTH + 2.6), 5.9, 0);
      gGroup.add(post);

      // Vertical retro neon tube accent running up each arch pillar
      const pillarNeon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.6, 1.25), archNeonMat);
      pillarNeon.position.set(side * (ROAD_HALF_WIDTH + 1.05), 5.6, 0);
      gGroup.add(pillarNeon);
    }
    const crossTruss = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 4.4, 0.9, 0.9), bridgeSteelMat);
    crossTruss.position.set(0, 11.2, 0);
    const crossNeon = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3.6, 0.34, 1.05), archNeonMat);
    crossNeon.position.set(0, 11.85, 0);
    gGroup.add(crossTruss, crossNeon);

    const signMat = new THREE.MeshBasicMaterial({
      map: getHighwaySignTexture(gs.top, gs.bottom, maxAniso),
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(17.2, 4.0, 0.32), [
      bridgeSteelMat,
      bridgeSteelMat,
      bridgeSteelMat,
      bridgeSteelMat,
      signMat,
      signMat,
    ]);
    signBoard.position.set(0, 9.6, 0);
    gGroup.add(signBoard);

    // Every 2nd highway gantry gets a dramatic curved retro neon crown arch overhead!
    if (archCounter % 2 === 0) {
      const crownArch = new THREE.Mesh(
        new THREE.TorusGeometry(ROAD_HALF_WIDTH + 1.6, 0.34, 6, 20, Math.PI),
        archNeonMat,
      );
      crownArch.position.set(0, 11.2, 0);
      gGroup.add(crownArch);
    }
    archCounter++;
    root.add(gGroup);
  }

  // 4. Authentic Old Rockport Broken Bridge (West Rosewood: rw_west_jct -> old_bridge_end)
  const bStart = NODE_BY_ID.rw_west_jct;
  const bEnd = NODE_BY_ID.old_bridge_end;
  const bDx = bEnd.x - bStart.x;
  const bDz = bEnd.z - bStart.z;
  const bLen = Math.hypot(bDx, bDz);
  const bUx = bDx / bLen;
  const bUz = bDz / bLen;
  const bHeading = Math.atan2(bDx, bDz);

  for (const frac of [0.68, 1.28]) {
    const px = bStart.x + bDx * frac;
    const pz = bStart.z + bDz * frac;
    const pyGroup = new THREE.Group();
    pyGroup.position.set(px, 0, pz);
    pyGroup.rotation.y = bHeading;
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(3.4, 46, 3.4), rustSteelMat);
      pylon.position.set(side * (ROAD_HALF_WIDTH + 1.8), 23, 0);
      pyGroup.add(pylon);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 6.4, 3.0, 3.0), rustSteelMat);
    crossBeam.position.set(0, 42, 0);
    pyGroup.add(crossBeam);
    root.add(pyGroup);
  }

  const landCenterX = bStart.x + bDx * 1.54;
  const landCenterZ = bStart.z + bDz * 1.54;
  const landDeck = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_WIDTH + 6, 1.5, bLen * 0.65),
    concreteMat,
  );
  landDeck.position.set(landCenterX, 3.8, landCenterZ);
  landDeck.rotation.y = bHeading;
  landDeck.receiveShadow = true;
  root.add(landDeck);

  const bridgeBarricade = new THREE.Group();
  bridgeBarricade.position.set(bStart.x + bUx * 34, 0, bStart.z + bUz * 34);
  bridgeBarricade.rotation.y = bHeading;
  const barMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    roughness: 0.4,
  });
  for (let sx = -10; sx <= 10; sx += 5) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 1.5), barMat);
    barrier.position.set(sx, 1.0, 0);
    bridgeBarricade.add(barrier);
  }
  root.add(bridgeBarricade);

  // 5. FIVE UNMISTAKABLE ICONIC 3D LANDMARKS (Scaled cleanly for 10 km visibility!)

  // LANDMARK A: ROSEWOOD UNIVERSITY CLOCKTOWER
  {
    const pt = LANDMARK_BY_ID.rosewood_clocktower;
    const tower = new THREE.Group();
    tower.position.set(pt.x, 0, pt.z);
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x8f3a2b, roughness: 0.8 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0x2f6d5d, roughness: 0.45, metalness: 0.55 });
    const clockGlow = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(22, 84, 22), brickMat);
    shaft.position.y = 42;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(16, 36, 4), copperMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 102;
    for (const [cx, cz, ry] of [
      [0, 11.2, 0],
      [0, -11.2, Math.PI],
      [11.2, 0, Math.PI / 2],
      [-11.2, 0, -Math.PI / 2],
    ]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(5.6, 16), clockGlow);
      face.position.set(cx, 70, cz);
      face.rotation.y = ry;
      tower.add(face);
    }
    tower.add(shaft, spire);
    root.add(tower);
  }

  // LANDMARK B: ROSEWOOD BOWL STADIUM
  {
    const pt = LANDMARK_BY_ID.rosewood_stadium;
    const stad = new THREE.Group();
    stad.position.set(pt.x, 0, pt.z);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc2b8a8, roughness: 0.72 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(86, 72, 34, 22, 1, true), wallMat);
    bowl.position.y = 17;
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(86, 4.2, 8, 24), rimMat);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 34;
    const turf = new THREE.Mesh(
      new THREE.CircleGeometry(70, 22),
      new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.9 }),
    );
    turf.rotation.x = -Math.PI / 2;
    turf.position.y = 1.4;
    stad.add(bowl, topRing, turf);
    const floodMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (let a = 0; a < 4; a++) {
      const ang = (a / 4) * Math.PI * 2 + 0.4;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(3.2, 66, 3.2), metalRailMat);
      pole.position.set(Math.cos(ang) * 86, 33, Math.sin(ang) * 86);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(14, 5.5, 3.2), floodMat);
      bank.position.set(Math.cos(ang) * 84, 66, Math.sin(ang) * 84);
      bank.lookAt(pt.x, 16, pt.z);
      stad.add(pole, bank);
    }
    root.add(stad);
  }

  // LANDMARK C: GRAY POINT COASTAL LIGHTHOUSE WITH LIVE ROTATING BEAM
  {
    const pt = LANDMARK_BY_ID.graypoint_lighthouse;
    const lh = new THREE.Group();
    lh.position.set(pt.x, 0, pt.z);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    for (let s = 0; s < 5; s++) {
      const rBot = 14 - s * 1.4;
      const rTop = 14 - (s + 1) * 1.4;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 18, 14),
        s % 2 === 0 ? whiteMat : redMat,
      );
      band.position.y = 9 + s * 18;
      lh.add(band);
    }
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.2, 11, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    lantern.position.y = 96;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(8.5, 11, 12), redMat);
    cap.position.y = 107;
    lh.add(lantern, cap);

    lighthouseBeam.position.set(pt.x, 96, pt.z);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const dir of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(42, 380, 14, 1, true), beamMat);
      cone.rotation.z = dir * (Math.PI / 2);
      cone.position.x = dir * 190;
      lighthouseBeam.add(cone);
    }
    root.add(lh, lighthouseBeam);
  }

  // LANDMARK D: POINT CAMDEN HARBOR CRANES & CARGO CONTAINERS
  {
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48, metalness: 0.55 });
    const craneSites: Array<[number, number, number]> = [
      [0.735, 0.725, 0.2],
      [0.748, 0.775, 0.2],
      [0.855, 0.815, -0.35],
      [0.815, 0.785, 0.1],
      [0.765, 0.695, -0.15],
    ];
    for (const [cu, cv, rot] of craneSites) {
      const pt = uvToWorld(cu, cv);
      if (projectOntoRoadNetwork(pt.x, pt.z, true).dist < ROAD_HALF_WIDTH + 20) continue;
      const crane = new THREE.Group();
      crane.position.set(pt.x, 0, pt.z);
      crane.rotation.y = rot;
      for (const lx of [-10, 10]) {
        for (const lz of [-7, 7]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 56, 2.2), craneMat);
          leg.position.set(lx, 28, lz);
          crane.add(leg);
        }
      }
      const boom = new THREE.Mesh(new THREE.BoxGeometry(74, 3.8, 5.0), craneMat);
      boom.position.set(-10, 54, 0);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 7), concreteMat);
      cab.position.set(0, 48, 0);
      crane.add(boom, cab);
      root.add(crane);
    }

    const containerColors = [0xdc2626, 0x2563eb, 0xeab308, 0x16a34a, 0xf97316, 0x0891b2];
    const containerMats = containerColors.map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62, metalness: 0.35 }),
    );
    const cBoxGeo = new THREE.BoxGeometry(16, 4.8, 5.8);
    for (let i = 0; i < 42; i++) {
      const u = 0.73 + seededRand(i * 31) * 0.14;
      const v = 0.65 + seededRand(i * 47) * 0.18;
      const pt = uvToWorld(u, v);
      if (projectOntoRoadNetwork(pt.x, pt.z, true).dist < ROAD_HALF_WIDTH + 16) continue;
      if (u > 0.66 && u < 0.745 && v > 0.66 && v < 0.85) continue;
      const stackH = 1 + (i % 3);
      for (let s = 0; s < stackH; s++) {
        const box = new THREE.Mesh(cBoxGeo, containerMats[(i + s) % containerMats.length]);
        box.position.set(pt.x, 2.4 + s * 4.9, pt.z);
        box.rotation.y = (i % 2) * (Math.PI / 2);
        root.add(box);
      }
    }
  }

  // LANDMARK E: DOWNTOWN ROCKPORT ARENA DOME & 245m NEON FINANCIAL SPIRE!
  {
    const aPt = LANDMARK_BY_ID.rockport_arena;
    if (projectOntoRoadNetwork(aPt.x, aPt.z, true).dist > ROAD_HALF_WIDTH + 24) {
      const arena = new THREE.Group();
      arena.position.set(aPt.x, 0, aPt.z);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(76, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.32, metalness: 0.55 }),
      );
      dome.scale.set(1.2, 0.72, 1.0);
      const neonBelt = new THREE.Mesh(
        new THREE.TorusGeometry(80, 2.4, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      neonBelt.rotation.x = Math.PI / 2;
      neonBelt.position.y = 10;
      arena.add(dome, neonBelt);
      root.add(arena);
    }

    const sPt = LANDMARK_BY_ID.downtown_spire;
    if (projectOntoRoadNetwork(sPt.x, sPt.z, true).dist > ROAD_HALF_WIDTH + 26) {
      const spire = new THREE.Group();
      spire.position.set(sPt.x, 0, sPt.z);
      const glassMat = new THREE.MeshStandardMaterial({
        map: getBuildingFacadeTexture('downtown', 0, maxAniso),
        roughness: 0.22,
        metalness: 0.65,
      });
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(46, 155, 46), glassMat);
      tier1.position.y = 77.5;
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(30, 68, 30), glassMat);
      tier2.position.y = 189;
      const needle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 2.8, 55, 8),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
      );
      needle.position.y = 248;
      const crownRing = new THREE.Mesh(
        new THREE.BoxGeometry(47.5, 2.8, 47.5),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      crownRing.position.y = 154;
      spire.add(tier1, tier2, needle, crownRing);
      root.add(spire);
    }
  }

  // 6. DISTINCT CITY, VILLAGE & COUNTRYSIDE ARCHITECTURE + FARMS + WOODS (Zero Floating / Zero Track Overlap!)
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d1a33, roughness: 0.85, metalness: 0.18 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9, metalness: 0.08 });
  const stoneWallMat = new THREE.MeshStandardMaterial({ color: 0x6b6862, roughness: 0.92, metalness: 0.04 });
  const chimneyRedMat = new THREE.MeshStandardMaterial({ color: 0x7c2d3a, roughness: 0.78 });
  const cottageRoofMats = [
    new THREE.MeshStandardMaterial({ color: 0x8f3a29, roughness: 0.84 }), // Terracotta tile
    new THREE.MeshStandardMaterial({ color: 0x364454, roughness: 0.82 }), // Slate shingle
    new THREE.MeshStandardMaterial({ color: 0x6e4730, roughness: 0.86 }), // Cedar shake
  ];
  const cottageFacadeMats = [0, 1, 2].map((v) => {
    const tex = getCottageFacadeTexture(v, maxAniso);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0x52391c),
      emissiveIntensity: 0.32,
      roughness: 0.78,
      metalness: 0.05,
    });
  });
  const warmPorchMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const fenceMat = new THREE.MeshStandardMaterial({
    map: getChainLinkFenceTexture(maxAniso),
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness: 0.5,
  });

  const facadeMats: Record<BiomeId, THREE.MeshStandardMaterial[]> = {
    rosewood: [],
    downtown: [],
    camden: [],
    graypoint: [],
  };
  for (const distKey of ['rosewood', 'downtown', 'camden', 'graypoint'] as const) {
    for (let v = 0; v < 4; v++) {
      const tex = getBuildingFacadeTexture(distKey, v, maxAniso);
      facadeMats[distKey].push(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(distKey === 'downtown' ? 0x6b7fd7 : 0x5c466b),
          emissiveIntensity: distKey === 'downtown' ? 0.58 : 0.36,
          roughness: distKey === 'downtown' ? 0.28 : 0.62,
          metalness: distKey === 'downtown' ? 0.48 : 0.14,
        }),
      );
    }
  }

  // Reusable striped shopfront awning materials & projecting neon storefront sign materials
  const awningMats = ['#ff2e63', '#0ea5e9', '#f59e0b', '#14b8a6'].map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        map: getRetroAwningTexture(hex, maxAniso),
        roughness: 0.55,
        metalness: 0.08,
      }),
  );

  const retroSignSpecs: Array<[string, string, string]> = [
    ['ARCADE 88', '#ff2a85', '#38bdf8'],
    ['MIDNIGHT DINER', '#ffbe0b', '#ff2e63'],
    ['TURBO GARAGE', '#22d3ee', '#fde047'],
    ['PALM MOTEL', '#ff5c93', '#2dd4bf'],
    ['VINYL CLUB', '#a855f7', '#38bdf8'],
    ['SUNSET CAFE', '#fb923c', '#fde047'],
    ['STAR CINEMA', '#ff2e63', '#ffd166'],
    ['NEON BOWL', '#38bdf8', '#ff2a85'],
    ['SYNTH HOTEL', '#2dd4bf', '#ff5c93'],
    ['DRIVE-IN 84', '#facc15', '#ff4d6d'],
  ];
  const retroSignMats = retroSignSpecs.map(
    ([label, pHex, sHex]) =>
      new THREE.MeshBasicMaterial({
        map: getRetroStorefrontSignTexture(label, pHex, sHex, maxAniso),
      }),
  );
  const signCaseMat = new THREE.MeshStandardMaterial({ color: 0x151329, roughness: 0.4, metalness: 0.65 });
  const roofNeonMats = [
    new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    new THREE.MeshBasicMaterial({ color: 0xff2e88 }),
    new THREE.MeshBasicMaterial({ color: 0xffbe0b }),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf }),
  ];

  const autumnTrees: Array<{ x: number; z: number; scale: number; color: number }> = [];
  const pineTrees: Array<{ x: number; z: number; scale: number }> = [];
  const palmTrees: Array<{ x: number; z: number; scale: number; yaw: number }> = [];
  const villageFoliageColors = [0x2d6a4f, 0x40916c, 0x52b788, 0xd97706, 0xe76f51, 0xb5651d];

  // Track placed building centers to avoid overlapping structures along junctions
  const placedBuildings: Array<{ x: number; z: number; r: number }> = [];
  let plotSeed = 23;
  let buildingCount = 0;

  for (const edge of EDGE_POLYLINES) {
    if (edge.isBridge || edge.isEscapeBridge || edge.isTunnel || edge.points.length < 4) continue;

    let bldgAcc = 0;
    let treeAcc = 0;
    for (let i = 1; i < edge.points.length - 1; i++) {
      const p = edge.points[i];
      const prev = edge.points[i - 1];
      const next = edge.points[i + 1];
      const segD = Math.hypot(p.x - prev.x, p.z - prev.z);
      bldgAcc += segD;
      treeAcc += segD;

      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const rx = -tz;
      const rz = tx;

      // Roadside trees & foliage clusters spaced along avenues (respecting railway clearance!)
      if (treeAcc >= 50) {
        treeAcc = 0;
        for (const side of [-1, 1]) {
          plotSeed++;
          const r1 = seededRand(plotSeed * 11);
          const r2 = seededRand(plotSeed * 17);
          const fx = p.x + rx * side * (ROAD_HALF_WIDTH + 6.8 + r1 * 6.4);
          const fz = p.z + rz * side * (ROAD_HALF_WIDTH + 6.8 + r1 * 6.4);
          const uvX = fx / WORLD_SIZE + 0.5;
          const uvZ = fz / WORLD_SIZE + 0.5;
          if (uvX > 0.92 || (uvZ > 0.89 && uvX > 0.55)) continue;
          if (projectOntoRoadNetwork(fx, fz, true).dist < ROAD_HALF_WIDTH + 5.6) continue;
          if (getDistanceToRailway(fx, fz) < 13) continue;
          if (Math.hypot(fx - RAILWAY_STATION_POS.x, fz - RAILWAY_STATION_POS.z) < 62) continue;

          const biome = getBiomeAt(fx, fz);
          if (biome === 'rosewood') {
            // Lush countryside mix of oak/autumn broadleaf trees & tall pines
            if (plotSeed % 3 === 0) {
              pineTrees.push({ x: fx, z: fz, scale: 1.0 + r2 * 0.58 });
            } else {
              autumnTrees.push({
                x: fx,
                z: fz,
                scale: 1.0 + r2 * 0.55,
                color: villageFoliageColors[plotSeed % villageFoliageColors.length],
              });
            }
          } else if (biome === 'graypoint') {
            if (plotSeed % 2 === 0) {
              palmTrees.push({ x: fx, z: fz, scale: 1.0 + r2 * 0.35, yaw: r1 * Math.PI * 2 });
            } else {
              pineTrees.push({ x: fx, z: fz, scale: 1.05 + r2 * 0.6 });
            }
          } else {
            // Coastal palms & urban trees in Downtown & Point Camden
            palmTrees.push({ x: fx, z: fz, scale: 1.05 + r2 * 0.48, yaw: r1 * Math.PI * 2 });
          }
        }
      }

      // District-Specific Street-Front Buildings (Cozy Village Cottages in Rosewood, Skyscrapers in Downtown!)
      if (bldgAcc >= 96 && buildingCount < 450) {
        bldgAcc = 0;
        for (const side of [-1, 1]) {
          if (buildingCount >= 450) break;
          plotSeed++;
          const r1 = seededRand(plotSeed * 7);
          const r2 = seededRand(plotSeed * 13 + 3);

          const biomePre = getBiomeAt(
            p.x + rx * side * (ROAD_HALF_WIDTH + 22),
            p.z + rz * side * (ROAD_HALF_WIDTH + 22),
          );
          const isVillageCottage = biomePre === 'rosewood' && r2 < 0.78;
          const bw = isVillageCottage
            ? 14 + r1 * 9
            : biomePre === 'downtown'
              ? 24 + r1 * 18
              : 20 + r1 * 15;
          const bd = isVillageCottage
            ? 16 + r2 * 10
            : biomePre === 'downtown'
              ? 26 + r2 * 20
              : 22 + r2 * 16;

          const distOff = ROAD_HALF_WIDTH + 8.0 + bw * 0.5 + r1 * 6.5;
          const px = p.x + rx * side * distOff;
          const pz = p.z + rz * side * distOff;

          const uvX = px / WORLD_SIZE + 0.5;
          const uvZ = pz / WORLD_SIZE + 0.5;
          if (uvX > 0.9 || (uvZ > 0.885 && uvX > 0.55)) continue;
          if (uvX > 0.65 && uvX < 0.75 && uvZ > 0.64 && uvZ < 0.86) continue;
          if (uvX < 0.59 && Math.abs(uvZ - 0.585) < 0.035) continue;

          const biome = getBiomeAt(px, pz);
          if (biome === 'camden' && uvX > 0.845) continue; // Keep sandy palm beach open!

          const footprintR = Math.hypot(bw * 0.5, bd * 0.5) + 3.4;

          if (projectOntoRoadNetwork(px, pz, true).dist < ROAD_HALF_WIDTH + footprintR) continue;
          if (getDistanceToRailway(px, pz) < footprintR + 15) continue;
          if (Math.hypot(px - RAILWAY_STATION_POS.x, pz - RAILWAY_STATION_POS.z) < footprintR + 58) continue;

          let overlaps = false;
          for (const pb of placedBuildings) {
            if (Math.hypot(px - pb.x, pz - pb.z) < footprintR + pb.r) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) continue;

          placedBuildings.push({ x: px, z: pz, r: footprintR });
          buildingCount++;

          // Gray Point Canyon -> sandstone rock outcrops & roadside motels
          if (biome === 'graypoint' && r1 < 0.45) {
            const rockR = 13 + r1 * 20;
            const rockH = 18 + r2 * 34;
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rockR, 0), mesaMat);
            rock.scale.set(1.25, rockH / rockR, 0.92);
            rock.position.set(px, rockH * 0.36 - 1.2, pz);
            rock.rotation.y = r1 * Math.PI;
            root.add(rock);
            continue;
          }

          const bGroup = new THREE.Group();

          if (biome === 'rosewood' && isVillageCottage) {
            // --- COZY VILLAGE COTTAGE (Pitched Roof, Chimney, Stone Garden Wall, Warm Porch Lamp) ---
            const ch = 7.4 + r1 * 4.4;
            const cWallMat = cottageFacadeMats[plotSeed % cottageFacadeMats.length];
            const cRoofMat = cottageRoofMats[plotSeed % cottageRoofMats.length];

            // Deep grounded foundation plinth so cottage never floats
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 1.4, 2.2, bd + 1.4), plinthMat);
            plinth.position.y = -0.85;
            bGroup.add(plinth);

            const body = new THREE.Mesh(new THREE.BoxGeometry(bw, ch, bd), cWallMat);
            body.position.y = ch * 0.5;
            body.castShadow = true;
            body.receiveShadow = true;
            bGroup.add(body);

            // Pitched 4-sided hip/gable roof overhanging walls
            const roofH = 4.6 + r2 * 2.4;
            const roofRadius = Math.hypot(bw * 0.58, bd * 0.58);
            const pitchedRoof = new THREE.Mesh(new THREE.ConeGeometry(roofRadius, roofH, 4), cRoofMat);
            pitchedRoof.position.y = ch + roofH * 0.5 - 0.15;
            pitchedRoof.rotation.y = Math.PI / 4;
            pitchedRoof.scale.set(bw / (roofRadius * 1.32), 1, bd / (roofRadius * 1.32));
            bGroup.add(pitchedRoof);

            // Brick fireplace chimney
            const chim = new THREE.Mesh(new THREE.BoxGeometry(1.8, roofH + 2.6, 1.8), chimneyRedMat);
            chim.position.set(-side * bw * 0.22, ch + roofH * 0.55, bd * 0.22);
            bGroup.add(chim);

            // Low rustic stone garden wall facing the road + glowing warm porch lamp!
            const gardenWall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, bd + 4.4), stoneWallMat);
            gardenWall.position.set(side * (bw * 0.5 + 2.8), 0.65, 0);
            const porchLight = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), warmPorchMat);
            porchLight.position.set(side * (bw * 0.5 + 0.5), 3.4, 0);
            bGroup.add(gardenWall, porchLight);
          } else {
            // --- DOWNTOWN SKYSCRAPER / CAMDEN & ROSEWOOD TOWNHOUSE ---
            const bh =
              biome === 'downtown'
                ? 68 + r1 * 112
                : biome === 'camden'
                  ? 22 + r1 * 28
                  : biome === 'graypoint'
                    ? 16 + r1 * 18
                    : 18 + r1 * 18;

            const matPool = facadeMats[biome];
            const wallMat = matPool[plotSeed % matPool.length];

            // Deep grounded foundation plinth (zero floating from any angle)
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 1.8, 2.4, bd + 1.8), plinthMat);
            plinth.position.y = -0.95;
            bGroup.add(plinth);

            const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), [
              wallMat,
              wallMat,
              roofMat,
              roofMat,
              wallMat,
              wallMat,
            ]);
            body.position.y = bh * 0.5;
            body.castShadow = true;
            body.receiveShadow = true;
            bGroup.add(body);

            // Stepped upper architectural tower crown & spire on Downtown skyscrapers!
            const topH = biome === 'downtown' ? 12 + r2 * 22 : 3.5;
            const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.58, topH, bd * 0.58), wallMat);
            crown.position.y = bh + topH * 0.5;
            bGroup.add(crown);

            if (biome === 'downtown' && bh > 115) {
              const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.7, 24, 6), metalRailMat);
              antenna.position.y = bh + topH + 12;
              const tip = new THREE.Mesh(new THREE.SphereGeometry(0.8, 6, 6), roofNeonMats[plotSeed % 2]);
              tip.position.y = bh + topH + 24;
              bGroup.add(antenna, tip);
            }

            const trimMat =
              biome === 'downtown'
                ? roofNeonMats[plotSeed % 2]
                : biome === 'camden'
                  ? roofNeonMats[plotSeed % 2 === 0 ? 1 : 3]
                  : biome === 'rosewood'
                    ? roofNeonMats[plotSeed % 2 === 0 ? 2 : 1]
                    : roofNeonMats[plotSeed % 2 === 0 ? 3 : 2];
            const trimBand = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.55, 0.9, bd + 0.55), trimMat);
            trimBand.position.y = bh - 1.1;
            bGroup.add(trimBand);

            // Street-facing shopfront awning
            const streetFaceX = side * (bw * 0.5 + 1.45);
            const awning = new THREE.Mesh(
              new THREE.BoxGeometry(3.1, 0.75, bd * 0.86),
              awningMats[plotSeed % awningMats.length],
            );
            awning.position.set(streetFaceX, 5.2, 0);
            awning.rotation.z = side * -0.26;
            bGroup.add(awning);

            // Glowing Neon Storefront Sign
            const signMat = retroSignMats[plotSeed % retroSignMats.length];
            if (plotSeed % 2 === 0) {
              const bladeSign = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 0.38), [
                signCaseMat,
                signCaseMat,
                signCaseMat,
                signCaseMat,
                signMat,
                signMat,
              ]);
              bladeSign.position.set(side * (bw * 0.5 + 2.5), 8.6 + r2 * 3.0, (r1 - 0.5) * bd * 0.35);
              bGroup.add(bladeSign);
            } else {
              const marqueeSign = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.5, Math.min(11.5, bd * 0.74)), [
                signMat,
                signMat,
                signCaseMat,
                signCaseMat,
                signCaseMat,
                signCaseMat,
              ]);
              marqueeSign.position.set(side * (bw * 0.5 + 0.35), 7.6, 0);
              bGroup.add(marqueeSign);
            }
          }

          bGroup.position.set(px, 0, pz);
          bGroup.rotation.y = Math.atan2(tx, tz);
          root.add(bGroup);

          if (r2 < 0.22 && biome === 'camden') {
            const fence = new THREE.Mesh(new THREE.PlaneGeometry(bw * 1.1, 3.6), fenceMat);
            fence.position.set(px - rx * side * (bw * 0.55), 1.8, pz - rz * side * (bw * 0.55));
            fence.rotation.y = Math.atan2(tx, tz);
            root.add(fence);
          }
        }
      }
    }
  }

  // 6B. COUNTRYSIDE FARMS, RED BARNS, SILOS, WHEAT FIELDS & DENSE ROSEWOOD WOODLANDS!
  {
    const barnRedMat = new THREE.MeshStandardMaterial({ color: 0x9b2226, roughness: 0.8 });
    const barnTrimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const siloMetalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.78 });
    const cropFieldMat = new THREE.MeshStandardMaterial({ color: 0x9a7b32, roughness: 0.94 });
    const pastureFieldMat = new THREE.MeshStandardMaterial({ color: 0x3b6b3a, roughness: 0.94 });
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.92 });
    const woodFenceMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.88 });

    const farmCandidates: Array<[number, number, number]> = [
      [0.14, 0.22, 0.3],
      [0.24, 0.16, -0.4],
      [0.37, 0.19, 0.6],
      [0.44, 0.32, 0.1],
      [0.18, 0.44, -0.25],
      [0.38, 0.48, 0.5],
      [0.11, 0.35, 0.8],
      [0.46, 0.14, -0.6],
      [0.31, 0.28, 0.2],
      [0.21, 0.33, -0.5],
    ];

    for (let fi = 0; fi < farmCandidates.length; fi++) {
      const [fu, fv, fRot] = farmCandidates[fi];
      const fPt = uvToWorld(fu, fv);
      if (projectOntoRoadNetwork(fPt.x, fPt.z, true).dist < ROAD_HALF_WIDTH + 48) continue;
      if (getDistanceToRailway(fPt.x, fPt.z) < 42) continue;
      if (Math.hypot(fPt.x - RAILWAY_STATION_POS.x, fPt.z - RAILWAY_STATION_POS.z) < 110) continue;

      const farmG = new THREE.Group();
      farmG.position.set(fPt.x, 0, fPt.z);
      farmG.rotation.y = fRot;

      // Golden wheat / green pasture field patch
      const field = new THREE.Mesh(
        new THREE.PlaneGeometry(78, 56),
        fi % 2 === 0 ? cropFieldMat : pastureFieldMat,
      );
      field.rotation.x = -Math.PI / 2;
      field.position.set(22, -0.14, 0);
      farmG.add(field);

      // Grounded Red Countryside Barn with white trim & pitched roof
      const barnPlinth = new THREE.Mesh(new THREE.BoxGeometry(19, 1.8, 26), plinthMat);
      barnPlinth.position.set(-16, -0.7, 0);
      const barnBody = new THREE.Mesh(new THREE.BoxGeometry(18, 10.5, 24), barnRedMat);
      barnBody.position.set(-16, 5.25, 0);
      const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(16, 6.2, 4), cottageRoofMats[1]);
      barnRoof.position.set(-16, 13.4, 0);
      barnRoof.rotation.y = Math.PI / 4;
      barnRoof.scale.set(0.86, 1, 1.12);
      const barnDoor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 7.2), barnTrimMat);
      barnDoor.position.set(-6.9, 3.1, 0);
      farmG.add(barnPlinth, barnBody, barnRoof, barnDoor);

      // Tall Cylindrical Steel Grain Silo beside the barn
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 20, 14), siloMetalMat);
      silo.position.set(-22, 10, -16);
      const siloDome = new THREE.Mesh(
        new THREE.SphereGeometry(4.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        siloMetalMat,
      );
      siloDome.position.set(-22, 20, -16);
      farmG.add(silo, siloDome);

      // Round Golden Hay Bales & Wooden Ranch Fence Rails
      for (let hb = 0; hb < 4; hb++) {
        const bale = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2.2, 10), hayMat);
        bale.rotation.z = Math.PI / 2;
        bale.position.set(4 + hb * 7.5, 1.5, -14 + (hb % 2) * 8);
        farmG.add(bale);
      }
      for (const zf of [-27, 27]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(76, 1.35, 0.35), woodFenceMat);
        rail.position.set(22, 0.85, zf);
        farmG.add(rail);
      }
      root.add(farmG);
    }

    // Dense Organic Rosewood Valley & Countryside Woodland Clusters (adds ~260 extra varied trees!)
    for (let wi = 0; wi < 320; wi++) {
      const wu = 0.04 + seededRand(wi * 29 + 1) * 0.5;
      const wv = 0.04 + seededRand(wi * 43 + 7) * 0.5;
      const wp = uvToWorld(wu, wv);
      if (projectOntoRoadNetwork(wp.x, wp.z, true).dist < ROAD_HALF_WIDTH + 18) continue;
      if (getDistanceToRailway(wp.x, wp.z) < 16) continue;
      if (Math.hypot(wp.x - RAILWAY_STATION_POS.x, wp.z - RAILWAY_STATION_POS.z) < 75) continue;
      const scale = 0.95 + seededRand(wi * 17) * 0.95;
      if (wi % 3 === 0) {
        pineTrees.push({ x: wp.x, z: wp.z, scale });
      } else {
        autumnTrees.push({
          x: wp.x,
          z: wp.z,
          scale,
          color: villageFoliageColors[wi % villageFoliageColors.length],
        });
      }
    }
  }

  // Instanced Broadleaf Village & Woodland Trees (Rosewood)
  if (autumnTrees.length > 0) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.42, 0.72, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x3c2a21, roughness: 0.92 }),
      autumnTrees.length,
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(4.4, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
      autumnTrees.length,
    );
    for (let i = 0; i < autumnTrees.length; i++) {
      const tp = autumnTrees[i];
      dummy.position.set(tp.x, 3.0 * tp.scale, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, seededRand(i * 19) * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, 7.5 * tp.scale, tp.z);
      dummy.scale.set(tp.scale * 1.15, tp.scale * 0.95, tp.scale * 1.15);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(tp.color);
      canopyInst.setColorAt(i, tempColor);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    root.add(trunkInst, canopyInst);
  }

  // Instanced Evergreen Pines (Rosewood Woods & Gray Point Canyon)
  if (pineTrees.length > 0) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.38, 0.65, 5.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x3b271e, roughness: 0.92 }),
      pineTrees.length,
    );
    const coneInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(3.8, 12.5, 7),
      new THREE.MeshStandardMaterial({ color: 0x1e4d3a, roughness: 0.84 }),
      pineTrees.length,
    );
    for (let i = 0; i < pineTrees.length; i++) {
      const tp = pineTrees[i];
      dummy.position.set(tp.x, 2.75 * tp.scale, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, 9.2 * tp.scale, tp.z);
      dummy.updateMatrix();
      coneInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    coneInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    coneInst.computeBoundingSphere();
    root.add(trunkInst, coneInst);
  }

  // Instanced Coastal & Downtown Boulevard Palm Trees
  if (palmTrees.length > 0) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.56, 13.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x4a3438, roughness: 0.86 }),
      palmTrees.length,
    );
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0x1a6b5c,
      emissive: 0x0b2e3b,
      emissiveIntensity: 0.25,
      roughness: 0.72,
    });
    const frondGeo = new THREE.BoxGeometry(0.95, 0.22, 6.2);
    const frondsPerPalm = 5;
    const frondInst = new THREE.InstancedMesh(frondGeo, crownMat, palmTrees.length * frondsPerPalm);

    let fIdx = 0;
    for (let i = 0; i < palmTrees.length; i++) {
      const tp = palmTrees[i];
      dummy.position.set(tp.x, 6.6 * tp.scale, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0.08, tp.yaw, 0.05);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      const topX = tp.x + Math.sin(tp.yaw) * 0.85 * tp.scale;
      const topY = 13.0 * tp.scale;
      const topZ = tp.z + Math.cos(tp.yaw) * 0.85 * tp.scale;
      for (let f = 0; f < frondsPerPalm; f++) {
        const ang = tp.yaw + (f / frondsPerPalm) * Math.PI * 2;
        dummy.position.set(
          topX + Math.sin(ang) * 2.5 * tp.scale,
          topY - 0.35 * tp.scale,
          topZ + Math.cos(ang) * 2.5 * tp.scale,
        );
        dummy.rotation.set(0.32, ang, 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx++, dummy.matrix);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    root.add(trunkInst, frondInst);
  }

  // Instanced Boulevard & Bridge Street Lamps seated cleanly at road/bridge elevation!
  if (streetLampPositions.length > 0) {
    const lampCount = streetLampPositions.length;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x252842, roughness: 0.42, metalness: 0.78 });
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.24, 10.6, 6),
      poleMat,
      lampCount,
    );
    const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.22, 0.22), poleMat, lampCount);
    const bulbInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.62, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      lampCount,
    );
    for (let i = 0; i < lampCount; i++) {
      const lp = streetLampPositions[i];
      dummy.position.set(lp.x, lp.y + 5.3, lp.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      const armDirX = Math.cos(lp.yaw) * lp.side;
      const armDirZ = -Math.sin(lp.yaw) * lp.side;
      dummy.position.set(lp.x + armDirX * 1.45, lp.y + 10.45, lp.z + armDirZ * 1.45);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x + armDirX * 2.85, lp.y + 10.15, lp.z + armDirZ * 2.85);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(
        lp.biome === 'downtown'
          ? i % 2 === 0
            ? 0x38bdf8
            : 0xf472b6
          : lp.biome === 'camden'
            ? i % 2 === 0
              ? 0xff5c93
              : 0x2dd4bf
            : lp.biome === 'graypoint'
              ? 0xff9f43
              : 0xffd166,
      );
      bulbInst.setColorAt(i, tempColor);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    root.add(poleInst, armInst, bulbInst);
  }

  // 7. Pursuit Breakers placed directly on 10 key Rockport road junctions!
  const breakerNodeIds = [
    'rw_north_ring',
    'rw_east_hwy',
    'rw_south_gate',
    'gp_north_pass',
    'gp_cliff_loop',
    'pc_coast_e',
    'pc_harbor_w',
    'dt_west_hwy',
    'dt_se_corner',
    'dt_skyline_w',
  ];

  const pbWarnMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const pbTankMat = new THREE.MeshStandardMaterial({
    color: 0x8f3a27,
    roughness: 0.65,
    metalness: 0.35,
  });

  for (const nodeId of breakerNodeIds) {
    const node = NODE_BY_ID[nodeId];
    if (!node) continue;
    const pbGroup = new THREE.Group();
    pbGroup.position.set(node.x, 0, node.z);

    const fallPivot = new THREE.Group();
    for (const lx of [-3.6, 3.6]) {
      for (const lz of [-3.6, 3.6]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 10.5, 6), rustSteelMat);
        leg.position.set(lx, 5.25, lz);
        fallPivot.add(leg);
      }
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 4.8, 12), pbTankMat);
    tank.position.set(0, 12.6, 0);
    tank.castShadow = true;
    fallPivot.add(tank);

    const ring = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.8, 24), pbWarnMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    pbGroup.add(ring);

    pbGroup.add(fallPivot);
    root.add(pbGroup);

    pursuitBreakers.push({
      id: `pb_${nodeId}`,
      x: node.x,
      z: node.z,
      radius: 9.5,
      triggered: false,
      cooldownTimer: 0,
      group: pbGroup,
      fallPivot,
      fallProgress: 0,
    });
  }

  // 8. Hiding Spots placed directly on real Rockport road alcoves
  const hideNodeIds = [
    'rw_college_n',
    'rw_forest_nw',
    'rw_south_west',
    'gp_cove_e',
    'pc_south_bay',
    'dt_sw_ramp',
    'dt_south_stadium',
    'dt_marina_s',
  ];

  const hideRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });

  for (const nodeId of hideNodeIds) {
    const node = NODE_BY_ID[nodeId];
    if (!node) continue;
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(10, 12, 32), hideRingMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(node.x, 0.14, node.z);
    ringMesh.visible = false;
    root.add(ringMesh);
    hidingSpots.push({
      id: `hide_${nodeId}`,
      x: node.x,
      z: node.z,
      radius: 16,
      ringMesh,
    });
  }

  // 9. World Beacons (Safehouse, Car Lot, Performance Shop, Body Shop)
  const beaconSpecs: Array<{
    id: string;
    type: 'safehouse' | 'shop';
    title: string;
    subtitle: string;
    x: number;
    z: number;
    color: number;
  }> = [
    {
      id: 'safehouse',
      type: 'safehouse',
      title: 'Rosewood Safehouse',
      subtitle: 'Press E to open Garage, Blacklist & Career',
      x: SAFEHOUSE_POS.x,
      z: SAFEHOUSE_POS.z,
      color: 0x38bdf8,
    },
    {
      id: 'dealership',
      type: 'shop',
      title: 'Downtown Car Lot',
      subtitle: 'Press E to buy unlocked street & exotic cars',
      x: DEALERSHIP_POS.x,
      z: DEALERSHIP_POS.z,
      color: 0x22c55e,
    },
    {
      id: 'performance',
      type: 'shop',
      title: 'Gray Point Performance Shop',
      subtitle: 'Press E to install Engine, Turbo & Nitrous parts',
      x: PERF_SHOP_POS.x,
      z: PERF_SHOP_POS.z,
      color: 0xf59e0b,
    },
    {
      id: 'bodyshop',
      type: 'shop',
      title: 'Point Camden Body & Visual Shop',
      subtitle: 'Press E to customize Paint, Vinyls, Spoilers & Kits',
      x: BODY_SHOP_POS.x,
      z: BODY_SHOP_POS.z,
      color: 0xe879f9,
    },
  ];

  for (const bs of beaconSpecs) {
    const bGroup = new THREE.Group();
    bGroup.position.set(bs.x, 0, bs.z);

    const beamMat = new THREE.MeshBasicMaterial({
      color: bs.color,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 42, 18, 1, true), beamMat);
    beam.position.y = 21;
    bGroup.add(beam);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 6.2, 28),
      new THREE.MeshBasicMaterial({ color: bs.color, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    bGroup.add(ring);

    root.add(bGroup);
    beacons.push({
      id: bs.id,
      type: bs.type,
      title: bs.title,
      subtitle: bs.subtitle,
      x: bs.x,
      z: bs.z,
      mesh: bGroup,
    });
  }

  // 10. Illuminated 80s/90s Retro Street-Racing Roadside Billboards (24 vibrant signs across all 10 km!)
  const billboardDesigns: Array<[string, string, string]> = [
    ['OUTRUN ROCKPORT', 'BLACKLIST TOP 15 · NO LIMITS', '#ff2a85'],
    ['TURBO NITROUS 88', 'MAX BOOST INJECTION LAB', '#22d3ee'],
    ['NEON DOWNTOWN', 'MIDNIGHT ARCADE CIRCUIT', '#a855f7'],
    ['MIAMI PALM STRIP', 'CAMDEN SUNSET CRUISE', '#ff5c93'],
    ['SUNSET CANYON', 'GRAY POINT TUNNEL RUN', '#ff8a5b'],
    ['MOST WANTED HEAT 5', 'OUTRUN ROCKPORT PD', '#ff2e63'],
    ['ROSEWOOD DRIVE-IN', 'RETRO BOULEVARD 99', '#ffbe0b'],
  ];
  const bbStride = Math.max(1, Math.floor(billboardCandidates.length / 24));
  let bbCount = 0;
  for (let i = 0; i < billboardCandidates.length && bbCount < 24; i += bbStride) {
    const bc = billboardCandidates[i];
    const [headline, subline, accent] = billboardDesigns[bbCount % billboardDesigns.length];
    bbCount++;

    const bbGroup = new THREE.Group();
    bbGroup.position.set(bc.x, 0, bc.z);
    bbGroup.rotation.y = bc.rotY;

    for (const px of [-5.2, 5.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 11.5, 6), metalRailMat);
      pole.position.set(px, 5.75, 0);
      bbGroup.add(pole);
    }

    const bbTex = getBillboardTexture(headline, subline, accent, maxAniso);
    const bbFaceMat = new THREE.MeshBasicMaterial({ map: bbTex });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.45, metalness: 0.7 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(13.8, 5.5, 0.55), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      bbFaceMat,
      bbFaceMat,
    ]);
    board.position.set(0, 10.6, 0);
    bbGroup.add(board);
    root.add(bbGroup);
  }

  // 11. Smashable Roadside Street-Racing Chaos Props (110 Cones, Hazard Barrels, Street Barricades!)
  const coneOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff5a00,
    emissive: 0x9a2c00,
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const coneWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.5,
    roughness: 0.35,
  });
  const barrelRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x5c0c0c,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.35,
  });
  const barrelYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    emissiveIntensity: 0.4,
    roughness: 0.42,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.8 });

  const coneBodyGeo = new THREE.ConeGeometry(0.45, 1.35, 8);
  const coneStripeGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.28, 8);
  const coneBaseGeo = new THREE.BoxGeometry(0.95, 0.14, 0.95);
  const barrelGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.45, 10);
  const barrelBandGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.3, 10);
  const barPlankGeo = new THREE.BoxGeometry(2.6, 0.55, 0.24);
  const barLegGeo = new THREE.BoxGeometry(0.18, 1.15, 0.72);

  let propIdx = 0;
  for (let ei = 0; ei < EDGE_POLYLINES.length && chaosProps.length < 110; ei++) {
    const edge = EDGE_POLYLINES[ei];
    if (edge.isEscapeBridge || edge.isTunnel || edge.points.length < 5) continue;
    const sampleIndices = [2, Math.floor(edge.points.length / 2), edge.points.length - 3];
    for (const si of sampleIndices) {
      if (chaosProps.length >= 110) break;
      if (si <= 0 || si >= edge.points.length - 1) continue;
      if ((ei + si) % 2 !== 0) continue;

      const p = edge.points[si];
      const prev = edge.points[si - 1];
      const next = edge.points[si + 1];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const side = propIdx % 2 === 0 ? 1 : -1;
      const offset = side * (ROAD_HALF_WIDTH - 2.4);
      const cx = p.x + -tz * offset;
      const cz = p.z + tx * offset;

      let tooClose = false;
      for (const b of beacons) {
        if (Math.hypot(cx - b.x, cz - b.z) < 22) tooClose = true;
      }
      for (const pb of pursuitBreakers) {
        if (Math.hypot(cx - pb.x, cz - pb.z) < 18) tooClose = true;
      }
      if (tooClose) continue;

      const kind: ChaosProp['kind'] =
        propIdx % 3 === 0 ? 'cone' : propIdx % 3 === 1 ? 'barrel' : 'barricade';
      const rotY = Math.atan2(tx, tz);
      const mesh = new THREE.Group();

      if (kind === 'cone') {
        const base = new THREE.Mesh(coneBaseGeo, darkBaseMat);
        base.position.y = 0.07;
        const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
        body.position.y = 0.75;
        const stripe = new THREE.Mesh(coneStripeGeo, coneWhiteMat);
        stripe.position.y = 0.82;
        mesh.add(base, body, stripe);
      } else if (kind === 'barrel') {
        const drum = new THREE.Mesh(barrelGeo, barrelRedMat);
        drum.position.y = 0.73;
        const band = new THREE.Mesh(barrelBandGeo, barrelYellowMat);
        band.position.y = 0.75;
        mesh.add(drum, band);
      } else {
        const plank = new THREE.Mesh(barPlankGeo, curbStripeMat);
        plank.position.y = 0.82;
        const legL = new THREE.Mesh(barLegGeo, darkBaseMat);
        legL.position.set(-0.95, 0.58, 0);
        const legR = new THREE.Mesh(barLegGeo, darkBaseMat);
        legR.position.set(0.95, 0.58, 0);
        mesh.add(plank, legL, legR);
      }

      const cy = getElevatedBridgeHeight(cx, cz);
      mesh.position.set(cx, cy, cz);
      mesh.rotation.y = rotY;
      root.add(mesh);

      chaosProps.push({
        id: `chaos_${propIdx}`,
        kind,
        homeX: cx,
        homeZ: cz,
        homeRotY: rotY,
        x: cx,
        y: cy,
        z: cz,
        vx: 0,
        vy: 0,
        vz: 0,
        rotVx: 0,
        rotVz: 0,
        smashed: false,
        respawnTimer: 0,
        mesh,
      });
      propIdx++;
    }
  }

  // 12. ROCKPORT CENTRAL RAILWAY STATION, CONTINUOUS RAILROAD LOOP, BRIDGES, CROSSINGS & LIVE TRAINS!
  const railway = buildRailwaySystem(maxAniso);
  root.add(railway.group);

  return {
    root,
    pursuitBreakers,
    hidingSpots,
    beacons,
    chaosProps,
    trafficSignals,
    tunnelEdgeIds,
    lighthouseBeam,
    bridgeBarricade,
    railway,
    waterTexture,
    isBridgeOpen: () => bridgeOpen,
    setBridgeOpen: (open: boolean) => {
      bridgeOpen = open;
      bridgeBarricade.visible = !open;
    },
    getGroundHeight: getRockportGroundHeight,
    getDistrictAt,
    getDetailedDistrictName,
  };
}
