import * as THREE from 'three';
import {
  BODY_SHOP_POS,
  DEALERSHIP_POS,
  FAIRHAVEN_HIDING_SHEDS,
  FAIRHAVEN_SAFEHOUSES,
  PERF_SHOP_POS,
} from './data';
import {
  EDGE_BY_ID,
  EDGE_POLYLINES,
  FAIRHAVEN_DRIFT_ZONES,
  FAIRHAVEN_SPEED_TRAPS,
  getBiomeAt,
  getBiomeDisplayName,
  getElevatedBridgeHeight,
  getEscapeBridgeProgress,
  getFairhavenTerrainElevation,
  getOutgoingHeadingFromNode,
  getRoadEdgeHalfWidth,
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
  getWaterShimmerTexture,
} from './textures';
import {
  buildFairhavenCityUpgrades,
  type FairhavenBillboardJump,
} from './fairhavenCityBuilder';
import {
  buildFairhavenMetropolisLandmarks,
  type FairhavenServiceStation,
} from './fairhavenLandmarks';
import {
  buildFairhavenShelters,
  type HidingSpot3D,
  type SafehouseGarage3D,
} from './fairhavenShelters';
import type { DistrictId } from './types';
export type {
  FairhavenBillboardJump,
  FairhavenServiceStation,
  HidingSpot3D,
  SafehouseGarage3D,
};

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
  redGlowMat?: THREE.MeshBasicMaterial;
  yellowGlowMat?: THREE.MeshBasicMaterial;
  greenGlowMat?: THREE.MeshBasicMaterial;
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

export type HidingSpot = HidingSpot3D;

export interface WorldBeacon {
  id: string;
  type: 'safehouse' | 'shop';
  title: string;
  subtitle: string;
  x: number;
  z: number;
  mesh: THREE.Group;
}

export interface DynamicSkyUniforms {
  uZenithColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunIntensity: { value: number };
  uStarIntensity: { value: number };
  uOvercast: { value: number };
  uTime: { value: number };
}

export interface StuntRamp {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  width: number;
  length: number;
  height: number;
  baseY: number;
  label: string;
}

export interface BreakableBarrierPiece {
  mesh: THREE.Object3D;
  homePos: THREE.Vector3;
  homeRot: THREE.Euler;
  vx: number;
  vy: number;
  vz: number;
  rvx: number;
  rvy: number;
  rvz: number;
}

export interface BreakableBarrier {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  halfWidth: number;
  smashed: boolean;
  respawnTimer: number;
  group: THREE.Group;
  pieces: BreakableBarrierPiece[];
  label: string;
}

export interface SpeedTrapGate {
  id: string;
  name: string;
  districtLabel: string;
  x: number;
  z: number;
  targetMph: number;
  cashReward: number;
  bountyReward: number;
  cooldownSec: number;
  flashMat: THREE.MeshBasicMaterial;
  bestMph: number;
}

export interface DriftZoneMarker {
  id: string;
  name: string;
  districtLabel: string;
  x: number;
  z: number;
  radius: number;
  targetScore: number;
  cashReward: number;
  bountyReward: number;
  cooldownSec: number;
  ringMat: THREE.MeshBasicMaterial;
}

export interface RockportWorld {
  root: THREE.Group;
  pursuitBreakers: PursuitBreaker[];
  stuntRamps: StuntRamp[];
  breakableBarriers: BreakableBarrier[];
  hidingSpots: HidingSpot[];
  safehouses: SafehouseGarage3D[];
  beacons: WorldBeacon[];
  chaosProps: ChaosProp[];
  trafficSignals: TrafficSignal[];
  speedTrapGates: SpeedTrapGate[];
  driftZones: DriftZoneMarker[];
  billboardJumps: FairhavenBillboardJump[];
  serviceStations: FairhavenServiceStation[];
  tunnelEdgeIds: Set<string>;
  basementEdgeIds: Set<string>;
  industrialEdgeIds: Set<string>;
  shortcutEdgeIds: Set<string>;
  lighthouseBeam: THREE.Group;
  bridgeBarricade: THREE.Group;
  railway: RailwaySystem;
  waterTexture: THREE.CanvasTexture;
  skyUniforms: DynamicSkyUniforms;
  roadMat: THREE.MeshPhysicalMaterial;
  interMat: THREE.MeshPhysicalMaterial;
  waterMat: THREE.MeshStandardMaterial;
  isBridgeOpen: () => boolean;
  setBridgeOpen: (open: boolean) => void;
  getGroundHeight: (x: number, z: number) => number;
  getDistrictAt: (x: number, z: number) => DistrictId;
  getDetailedDistrictName: (x: number, z: number) => string;
  updateSteamVents: (dt: number) => void;
  updateCityNightLighting: (nightGlow: number) => void;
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

// Ground elevation combining Fairhaven's continuous 3D vertical NYC topography (hills, crests,
// sunken expressway trench), elevated Brooklyn/Manhattan-style suspension bridges, and the Escape Bridge!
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
  return getFairhavenTerrainElevation(x, z) + getElevatedBridgeHeight(x, z);
}

export interface RoadCeilingInfo {
  ceilingY: number | null;
  inTunnel: boolean;
  inBasement: boolean;
  edgeId: string;
}

export interface ShelterBayCollider {
  x: number;
  z: number;
  heading: number;
  bayWidth: number;
  bayDepth: number;
  lockedShut: boolean;
}

export interface RoadCorridorOptions {
  allowBridgeJump?: boolean;
  y?: number;
  carHeight?: number;
  shelters?: ShelterBayCollider[];
}

export interface RoadCorridorResult {
  x: number;
  y: number;
  z: number;
  hit: boolean;
  hitRoof: boolean;
  ceilingY: number | null;
  inTunnel: boolean;
  inBasement: boolean;
  dirX: number;
  dirZ: number;
  edgeId: string;
}

/**
 * Returns solid overhead roof height (in world Y meters) when a position lies
 * inside a highway tunnel tube (11.4m crown) or multi-level basement concourse (10.8m slab),
 * or null when under open sky.
 */
export function getRoadCeilingHeight(
  x: number,
  z: number,
  allowEscapeBridge = false,
): RoadCeilingInfo {
  const proj = projectOntoRoadNetwork(x, z, allowEscapeBridge);
  const edge = EDGE_BY_ID[proj.edgeId];
  if (!edge) {
    return { ceilingY: null, inTunnel: false, inBasement: false, edgeId: proj.edgeId };
  }
  const isBasement = edge.zoneType === 'basement';
  const isTunnel = edge.isTunnel && !isBasement;
  if (!isBasement && !isTunnel) {
    return { ceilingY: null, inTunnel: false, inBasement: false, edgeId: edge.id };
  }

  // Only enforce the solid roof inside the actual covered tunnel/basement span (past the open portal aprons)
  const segBase = edge.cumDist[proj.pointIndex] ?? 0;
  const segNext = edge.cumDist[proj.pointIndex + 1] ?? edge.length;
  const distAlong = segBase + (segNext - segBase) * proj.segT;
  const portalMargin = isBasement ? 24 : 30;
  if (distAlong < portalMargin || edge.length - distAlong < portalMargin) {
    return { ceilingY: null, inTunnel: false, inBasement: false, edgeId: edge.id };
  }

  const deckY = getRockportGroundHeight(proj.closestX, proj.closestZ);
  const clearanceM = isBasement ? 10.8 : 11.4;
  return {
    ceilingY: deckY + clearanceM,
    inTunnel: isTunnel || isBasement,
    inBasement: isBasement,
    edgeId: edge.id,
  };
}

/**
 * Constrains any vehicle cleanly inside the Fairhaven City curved road corridors
 * with soft guardrail wall-sliding, snag-free intersection throat discs, drive-in
 * shelter/safehouse bays, and solid tunnel/basement roof height clamping.
 */
export function constrainToRoadCorridor(
  x: number,
  z: number,
  options: RoadCorridorOptions = {},
): RoadCorridorResult {
  const allowBridgeJump = !!options.allowBridgeJump;
  const carHeight = options.carHeight ?? 1.65;
  const inputY = options.y ?? getRockportGroundHeight(x, z);

  // Allow airborne flight over the Old Fairhaven Broken Bridge chasm during Final Escape
  if (allowBridgeJump) {
    const br = getEscapeBridgeProgress(x, z);
    if (br.onBridge && br.progress > 0.88) {
      return {
        x,
        y: inputY,
        z,
        hit: false,
        hitRoof: false,
        ceilingY: null,
        inTunnel: false,
        inBasement: false,
        dirX: -0.84,
        dirZ: 0.54,
        edgeId: 'e_old_bridge',
      };
    }
  }

  // Optional drive-in shelter bays (Safehouse garages & covered hiding sheds)
  if (options.shelters && options.shelters.length > 0) {
    for (let i = 0; i < options.shelters.length; i++) {
      const sh = options.shelters[i];
      const dx = x - sh.x;
      const dz = z - sh.z;
      if (dx * dx + dz * dz > 625) continue;
      const outX = Math.sin(sh.heading);
      const outZ = Math.cos(sh.heading);
      const rightX = Math.cos(sh.heading);
      const rightZ = -Math.sin(sh.heading);
      const localZ = dx * outX + dz * outZ;
      const localX = dx * rightX + dz * rightZ;
      const halfW = sh.bayWidth * 0.5;
      const halfD = sh.bayDepth * 0.5;

      if (Math.abs(localX) <= halfW + 1.6 && localZ >= -halfD - 1.5 && localZ <= halfD + 14.5) {
        let clampedX = localX;
        let clampedZ = localZ;
        let hit = false;

        if (sh.lockedShut && clampedZ < halfD + 1.55) {
          clampedZ = halfD + 1.55;
          hit = true;
        }
        if (clampedZ < halfD + 1.2) {
          const maxX = halfW - 1.45;
          if (clampedX > maxX) {
            clampedX = maxX;
            hit = true;
          } else if (clampedX < -maxX) {
            clampedX = -maxX;
            hit = true;
          }
        }
        const minZ = -halfD + 2.2;
        if (clampedZ < minZ) {
          clampedZ = minZ;
          hit = true;
        }

        const nx = sh.x + rightX * clampedX + outX * clampedZ;
        const nz = sh.z + rightZ * clampedX + outZ * clampedZ;
        const insideBay = clampedZ < halfD;
        const ceilingY = insideBay ? getRockportGroundHeight(sh.x, sh.z) + 5.2 : null;
        let outY = inputY;
        let hitRoof = false;
        if (ceilingY !== null && outY > ceilingY - carHeight) {
          outY = ceilingY - carHeight;
          hitRoof = true;
        }
        return {
          x: nx,
          y: outY,
          z: nz,
          hit,
          hitRoof,
          ceilingY,
          inTunnel: insideBay,
          inBasement: false,
          dirX: outX,
          dirZ: outZ,
          edgeId: '',
        };
      }
    }
  }

  const proj = projectOntoRoadNetwork(x, z, allowBridgeJump);
  const maxOffset = proj.edgeHalfWidth - 1.45;
  let nx = x;
  let nz = z;
  let hit = false;

  if (proj.dist > maxOffset) {
    let insideJunctionDisc = false;
    if (proj.nearIntersection) {
      const junctionRad = proj.edgeHalfWidth + 4.8;
      const junctionRadSq = junctionRad * junctionRad;
      for (let i = 0; i < ROCKPORT_NODES.length; i++) {
        const n = ROCKPORT_NODES[i];
        const dx = x - n.x;
        const dz = z - n.z;
        if (dx * dx + dz * dz <= junctionRadSq) {
          insideJunctionDisc = true;
          break;
        }
      }
    }
    if (!insideJunctionDisc) {
      const scale = maxOffset / Math.max(0.001, proj.dist);
      nx = proj.closestX + (x - proj.closestX) * scale;
      nz = proj.closestZ + (z - proj.closestZ) * scale;
      hit = true;
    }
  }

  // Solid tunnel & basement roof check
  const roof = getRoadCeilingHeight(nx, nz, allowBridgeJump);
  let outY = inputY;
  let hitRoof = false;
  if (roof.ceilingY !== null && outY > roof.ceilingY - carHeight) {
    outY = roof.ceilingY - carHeight;
    hitRoof = true;
  }

  return {
    x: nx,
    y: outY,
    z: nz,
    hit,
    hitRoof,
    ceilingY: roof.ceilingY,
    inTunnel: roof.inTunnel,
    inBasement: roof.inBasement,
    dirX: proj.dirX,
    dirZ: proj.dirZ,
    edgeId: proj.edgeId,
  };
}

function seededRand(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface PolyFrame {
  tx: number;
  tz: number;
  rx: number;
  rz: number;
}

// Trim a RoadPoint polyline by exact physical meter distances from its start and end
function trimPolylineByDistance(
  points: RoadPoint[],
  startDist: number,
  endDist: number,
): RoadPoint[] {
  const n = points.length;
  if (n < 2) return [];

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < n; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    cum.push(total);
  }

  const s0 = Math.max(0, startDist);
  const s1 = Math.min(total, total - Math.max(0, endDist));
  if (s1 - s0 < 1.2) return [];

  const sampleAt = (dist: number): RoadPoint => {
    if (dist <= 0) return { x: points[0].x, z: points[0].z };
    if (dist >= total) return { x: points[n - 1].x, z: points[n - 1].z };
    for (let i = 0; i < n - 1; i++) {
      if (dist <= cum[i + 1]) {
        const segLen = cum[i + 1] - cum[i];
        const t = segLen > 1e-5 ? (dist - cum[i]) / segLen : 0;
        return {
          x: points[i].x + (points[i + 1].x - points[i].x) * t,
          z: points[i].z + (points[i + 1].z - points[i].z) * t,
        };
      }
    }
    return { x: points[n - 1].x, z: points[n - 1].z };
  };

  const out: RoadPoint[] = [sampleAt(s0)];
  for (let i = 1; i < n - 1; i++) {
    if (cum[i] > s0 + 0.45 && cum[i] < s1 - 0.45) {
      out.push({ x: points[i].x, z: points[i].z });
    }
  }
  out.push(sampleAt(s1));
  return out;
}

// Compute smooth, miter-clamped cross-section frames so sharp turns never pinch, spike, or fold
function computeMiterFrames(points: RoadPoint[]): PolyFrame[] {
  const n = points.length;
  const frames: PolyFrame[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i === 0) {
      const next = points[Math.min(n - 1, 1)];
      let tx = next.x - p.x;
      let tz = next.z - p.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      frames[i] = { tx, tz, rx: -tz, rz: tx };
      continue;
    }
    if (i === n - 1) {
      const prev = points[Math.max(0, n - 2)];
      let tx = p.x - prev.x;
      let tz = p.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      frames[i] = { tx, tz, rx: -tz, rz: tx };
      continue;
    }

    const prev = points[i - 1];
    const next = points[i + 1];
    let tInX = p.x - prev.x;
    let tInZ = p.z - prev.z;
    const inL = Math.hypot(tInX, tInZ) || 1;
    tInX /= inL;
    tInZ /= inL;

    let tOutX = next.x - p.x;
    let tOutZ = next.z - p.z;
    const outL = Math.hypot(tOutX, tOutZ) || 1;
    tOutX /= outL;
    tOutZ /= outL;

    let tx = tInX + tOutX;
    let tz = tInZ + tOutZ;
    const tSumL = Math.hypot(tx, tz);
    if (tSumL < 1e-4) {
      tx = tOutX;
      tz = tOutZ;
    } else {
      tx /= tSumL;
      tz /= tSumL;
    }

    const rInX = -tInZ;
    const rInZ = tInX;
    const rOutX = -tOutZ;
    const rOutZ = tOutX;

    let mx = rInX + rOutX;
    let mz = rInZ + rOutZ;
    const mLen = Math.hypot(mx, mz);
    if (mLen < 1e-4) {
      frames[i] = { tx, tz, rx: rOutX, rz: rOutZ };
    } else {
      mx /= mLen;
      mz /= mLen;
      const dot = mx * rInX + mz * rInZ;
      const miterScale = Math.min(1.26, 1 / Math.max(0.58, dot));
      frames[i] = { tx, tz, rx: mx * miterScale, rz: mz * miterScale };
    }
  }
  return frames;
}

// Build a continuous curved UV-mapped ribbon mesh between [latLeft, latRight] along any RoadPoint polyline
function createOffsetStripGeometry(
  points: RoadPoint[],
  latLeft: number,
  latRight: number,
  yOffset: number,
  uvRepeatPerMeter: number,
  elevationFn?: (x: number, z: number) => number,
  uLeft = 0,
  uRight = 1,
): THREE.BufferGeometry {
  const n = points.length;
  const positions = new Float32Array(n * 2 * 3);
  const normals = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];
  const frames = computeMiterFrames(points);

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i > 0) accDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    const f = frames[i];

    const lx = p.x + f.rx * latLeft;
    const lz = p.z + f.rz * latLeft;
    const rxp = p.x + f.rx * latRight;
    const rzp = p.z + f.rz * latRight;

    // Evaluate elevation per vertex so sloped road edges match junction polygons bit-for-bit with zero cracks!
    const yL = (elevationFn ? elevationFn(lx, lz) : 0) + yOffset;
    const yR = (elevationFn ? elevationFn(rxp, rzp) : 0) + yOffset;

    const vi = i * 2;
    positions[vi * 3 + 0] = lx;
    positions[vi * 3 + 1] = yL;
    positions[vi * 3 + 2] = lz;

    positions[(vi + 1) * 3 + 0] = rxp;
    positions[(vi + 1) * 3 + 1] = yR;
    positions[(vi + 1) * 3 + 2] = rzp;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    const vCoord = accDist * uvRepeatPerMeter;
    uvs[vi * 2 + 0] = uLeft;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2 + 0] = uRight;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < n - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      // Counter-clockwise (+Y upward) winding so FrontSide asphalt roads, sidewalks & river never backface-cull!
      if (latRight >= latLeft) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  if (elevationFn) {
    geo.computeVertexNormals();
  }
  return geo;
}

// Build a continuous curved UV-mapped symmetric road ribbon mesh along any RoadPoint polyline
function createRoadRibbonGeometry(
  points: RoadPoint[],
  halfWidth: number,
  yOffset: number,
  uvRepeatPerMeter: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  return createOffsetStripGeometry(points, -halfWidth, halfWidth, yOffset, uvRepeatPerMeter, elevationFn, 0, 1);
}

// Build a continuous vertical guardrail/curb ribbon offset from a road polyline with miter-clamped frames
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
  const frames = computeMiterFrames(points);

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i > 0) accDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    const f = frames[i];

    const gx = p.x + f.rx * lateralOffset;
    const gz = p.z + f.rz * lateralOffset;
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
      // Single clean winding (DoubleSide materials render both sides with ZERO coplanar Z-fighting!)
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build a smooth vertical curb ribbon directly along an arbitrary 2D curve (used for curved junction corners)
function createCurveWallGeometry(
  curvePts: RoadPoint[],
  yBottom: number,
  yTop: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = curvePts.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = curvePts[i];
    if (i > 0) accDist += Math.hypot(p.x - curvePts[i - 1].x, p.z - curvePts[i - 1].z);
    const baseY = elevationFn ? elevationFn(p.x, p.z) : 0;
    const vi = i * 2;
    positions[vi * 3 + 0] = p.x;
    positions[vi * 3 + 1] = baseY + yBottom;
    positions[vi * 3 + 2] = p.z;
    positions[(vi + 1) * 3 + 0] = p.x;
    positions[(vi + 1) * 3 + 1] = baseY + yTop;
    positions[(vi + 1) * 3 + 2] = p.z;

    uvs[vi * 2 + 0] = accDist * 0.08;
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2 + 0] = accDist * 0.08;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < n - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      // Single clean winding eliminates back-to-back coplanar Z-fighting on DoubleSide curbs & rails
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build a UV-mapped sidewalk apron strip between an inner curve and outer curve (guaranteed +Y upward)
function createCurveQuadStripGeometry(
  innerPts: RoadPoint[],
  outerPts: RoadPoint[],
  y: number,
  uvScale = 0.08,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = Math.min(innerPts.length, outerPts.length);
  const positions = new Float32Array(n * 2 * 3);
  const normals = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const a = innerPts[i];
    const b = outerPts[i];
    if (i > 0) accDist += Math.hypot(a.x - innerPts[i - 1].x, a.z - innerPts[i - 1].z);
    const ya = (elevationFn ? elevationFn(a.x, a.z) : 0) + y;
    const yb = (elevationFn ? elevationFn(b.x, b.z) : 0) + y;

    const vi = i * 2;
    positions[vi * 3 + 0] = a.x;
    positions[vi * 3 + 1] = ya;
    positions[vi * 3 + 2] = a.z;
    positions[(vi + 1) * 3 + 0] = b.x;
    positions[(vi + 1) * 3 + 1] = yb;
    positions[(vi + 1) * 3 + 2] = b.z;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    uvs[vi * 2 + 0] = 0;
    uvs[vi * 2 + 1] = accDist * uvScale;
    uvs[(vi + 1) * 2 + 0] = 1;
    uvs[(vi + 1) * 2 + 1] = accDist * uvScale;

    if (i < n - 1) {
      const i0 = vi;
      const i1 = vi + 1;
      const i2 = vi + 2;
      const i3 = vi + 3;
      // Check triangle winding in XZ so normal ALWAYS points +Y upward
      const crossY =
        (outerPts[i].z - innerPts[i].z) * (innerPts[i + 1].x - innerPts[i].x) -
        (outerPts[i].x - innerPts[i].x) * (innerPts[i + 1].z - innerPts[i].z);
      if (crossY >= 0) {
        indices.push(i0, i1, i2, i1, i3, i2);
      } else {
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  if (elevationFn) geo.computeVertexNormals();
  return geo;
}

// Triangulate an arbitrary simple 2D XZ polygon (convex or concave) with guaranteed upward +Y normals
function createFlatPolygonGeometry(
  ring: RoadPoint[],
  y: number,
  uvScale = 0.045,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry | null {
  if (ring.length < 3) return null;
  // Deduplicate consecutive ultra-close vertices so Earcut never sees zero-length edges
  const clean: RoadPoint[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 0.15) {
      clean.push(p);
    }
  }
  if (clean.length >= 2) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (Math.hypot(first.x - last.x, first.z - last.z) <= 0.15) clean.pop();
  }
  if (clean.length < 3) return null;

  const contour = clean.map((p) => new THREE.Vector2(p.x, p.z));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  if (faces.length === 0) return null;

  const n = clean.length;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const uvs = new Float32Array(n * 2);

  for (let i = 0; i < n; i++) {
    const px = clean[i].x;
    const pz = clean[i].z;
    positions[i * 3 + 0] = px;
    positions[i * 3 + 1] = (elevationFn ? elevationFn(px, pz) : 0) + y;
    positions[i * 3 + 2] = pz;
    normals[i * 3 + 1] = 1;
    uvs[i * 2 + 0] = px * uvScale;
    uvs[i * 2 + 1] = pz * uvScale;
  }

  const indices: number[] = [];
  for (const [a, b, c] of faces) {
    const pa = clean[a];
    const pb = clean[b];
    const pc = clean[c];
    // (pb - pa) x (pc - pa) Y-component = (pb.z - pa.z)*(pc.x - pa.x) - (pb.x - pa.x)*(pc.z - pa.z)
    const crossY = (pb.z - pa.z) * (pc.x - pa.x) - (pb.x - pa.x) * (pc.z - pa.z);
    if (crossY >= 0) {
      indices.push(a, b, c);
    } else {
      indices.push(a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  if (elevationFn) geo.computeVertexNormals();
  return geo;
}

// Build a full 3D arched highway tunnel shell extruded cleanly along a curved 3D-elevated polyline!
function createTunnelTubeGeometry(
  points: RoadPoint[],
  halfWidth: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  // 5-point concrete arch profile: left wall base -> left eave -> crown -> right eave -> right wall base
  const profile: Array<[number, number]> = [
    [-halfWidth, -0.4],
    [-halfWidth, 7.6],
    [0, 11.8],
    [halfWidth, 7.6],
    [halfWidth, -0.4],
  ];
  const pCount = profile.length;
  const positions = new Float32Array(n * pCount * 3);
  const uvs = new Float32Array(n * pCount * 2);
  const indices: number[] = [];
  const frames = computeMiterFrames(points);

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i > 0) accDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    const f = frames[i];
    const baseY = elevationFn ? elevationFn(p.x, p.z) : 0;

    for (let j = 0; j < pCount; j++) {
      const [lat, h] = profile[j];
      const vi = i * pCount + j;
      positions[vi * 3 + 0] = p.x + f.rx * lat;
      positions[vi * 3 + 1] = baseY + h;
      positions[vi * 3 + 2] = p.z + f.rz * lat;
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

// Build a flat-ceiling reinforced-concrete underground building basement shell following 3D road grade
function createBasementShellGeometry(
  points: RoadPoint[],
  halfWidth: number,
  ceilingY: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  const profile: Array<[number, number]> = [
    [-halfWidth, -0.4],
    [-halfWidth, ceilingY],
    [halfWidth, ceilingY],
    [halfWidth, -0.4],
  ];
  const pCount = profile.length;
  const positions = new Float32Array(n * pCount * 3);
  const uvs = new Float32Array(n * pCount * 2);
  const indices: number[] = [];
  const frames = computeMiterFrames(points);

  let accDist = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (i > 0) accDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    const f = frames[i];
    const baseY = elevationFn ? elevationFn(p.x, p.z) : 0;

    for (let j = 0; j < pCount; j++) {
      const [lat, h] = profile[j];
      const vi = i * pCount + j;
      positions[vi * 3 + 0] = p.x + f.rx * lat;
      positions[vi * 3 + 1] = baseY + h;
      positions[vi * 3 + 2] = p.z + f.rz * lat;
      uvs[vi * 2 + 0] = j / (pCount - 1);
      uvs[vi * 2 + 1] = accDist * 0.05;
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

// Helper to place a subdivided 3D undulating ground terrain mesh covering UV rectangle [u0..u1, v0..v1]
function makeUvGroundSlab(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  yOffset: number,
  mat: THREE.Material,
): THREE.Mesh {
  const w = (u1 - u0) * WORLD_SIZE;
  const h = (v1 - v0) * WORLD_SIZE;
  const center = uvToWorld((u0 + u1) * 0.5, (v0 + v1) * 0.5);
  const segX = Math.max(24, Math.min(68, Math.round(w / 115)));
  const segZ = Math.max(24, Math.min(68, Math.round(h / 115)));
  const geo = new THREE.PlaneGeometry(w, h, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wx = center.x + pos.getX(i);
    const wz = center.z + pos.getZ(i);
    const elev = getFairhavenTerrainElevation(wx, wz);
    pos.setY(i, elev + yOffset);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(center.x, 0, center.z);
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
  const stuntRamps: StuntRamp[] = [];
  const breakableBarriers: BreakableBarrier[] = [];
  const hidingSpots: HidingSpot[] = [];
  const beacons: WorldBeacon[] = [];
  const chaosProps: ChaosProp[] = [];
  const trafficSignals: TrafficSignal[] = [];
  const tunnelEdgeIds = new Set<string>();
  const basementEdgeIds = new Set<string>();
  const industrialEdgeIds = new Set<string>();
  const shortcutEdgeIds = new Set<string>();
  const lighthouseBeam = new THREE.Group();
  let bridgeOpen = false;

  // 0. Dynamic Atmospheric Sky Dome (Smooth Day / Sunset / Night / Rain Storm + Sun/Moon & Stars!)
  const skyUniforms: DynamicSkyUniforms = {
    uZenithColor: { value: new THREE.Color(0x1f5ea8) },
    uHorizonColor: { value: new THREE.Color(0x9bc9e8) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1cc) },
    uSunIntensity: { value: 1.0 },
    uStarIntensity: { value: 0.0 },
    uOvercast: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(14500, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms as unknown as Record<string, THREE.IUniform>,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform float uStarIntensity;
      uniform float uOvercast;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        float grad = pow(elev, 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, grad);

        // Soft volumetric cloud / storm haze band
        float cloudWave = sin(dir.x * 7.5 + uTime * 0.04) * cos(dir.z * 6.2 - uTime * 0.03) * 0.5 + 0.5;
        float cloudBand = smoothstep(0.02, 0.45, elev) * (1.0 - smoothstep(0.45, 0.92, elev));
        vec3 stormSlate = mix(vec3(0.10, 0.14, 0.21), vec3(0.22, 0.28, 0.36), cloudWave);
        col = mix(col, stormSlate, uOvercast * (0.55 + 0.35 * cloudBand));

        // Sun / Moon disc & warm atmospheric scatter halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.38 * uSunIntensity * (1.0 - uOvercast * 0.8);
        float disc = smoothstep(0.9965, 0.9992, sunDot) * 1.45 * uSunIntensity * (1.0 - uOvercast * 0.85);
        col += uSunColor * (halo + disc);

        // Crisp procedural twinkling starfield at night (fades out near horizon & under storm clouds)
        if (uStarIntensity > 0.01 && elev > 0.06) {
          vec2 starUv = dir.xz / (elev + 0.25) * 42.0;
          vec2 cell = floor(starUv);
          vec2 f = fract(starUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.945) {
            float d = length(f);
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + rnd * 90.0);
            float star = smoothstep(0.14, 0.01, d) * twinkle;
            col += vec3(0.84, 0.91, 1.0) * star * uStarIntensity * (1.0 - uOvercast * 0.92) * smoothstep(0.06, 0.24, elev);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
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
  // Staggered district terrain heights prevent any coplanar Z-fighting along district seams
  root.add(makeUvGroundSlab(-0.26, 0.565, -0.26, 0.575, -0.26, rosewoodGroundMat));

  // Biome B: DOWNTOWN ROCKPORT METROPOLIS (Bottom-Left)
  const downtownGroundMat = new THREE.MeshStandardMaterial({
    map: getRetroGroundTexture('downtown', maxAniso),
    roughness: 0.82,
    metalness: 0.14,
  });
  root.add(makeUvGroundSlab(-0.26, 0.575, 0.57, 1.26, -0.24, downtownGroundMat));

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
  root.add(makeUvGroundSlab(0.57, 0.86, 0.53, 0.885, -0.20, camdenDockGroundMat));

  const beachSandMat = new THREE.MeshStandardMaterial({
    color: 0xc28a74,
    roughness: 0.9,
    metalness: 0.04,
  });
  root.add(makeUvGroundSlab(0.835, 0.945, 0.51, 0.865, -0.18, beachSandMat));

  // Point Camden Harbor Shipping Inlet water (scaled to 10 km!)
  const harborInlet = new THREE.Mesh(new THREE.PlaneGeometry(720, 1880), waterMat);
  harborInlet.rotation.x = -Math.PI / 2;
  const harborCenter = uvToWorld(0.705, 0.76);
  harborInlet.position.set(harborCenter.x, -0.11, harborCenter.z);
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

  // Accurate water-body exclusion check so trees, lamps & props never spawn inside ocean, harbor, or river
  const harborCos = Math.cos(-0.16);
  const harborSin = Math.sin(-0.16);
  const isPointInRockportWater = (x: number, z: number): boolean => {
    const uvX = x / WORLD_SIZE + 0.5;
    const uvZ = z / WORLD_SIZE + 0.5;
    if (uvX > 0.905 || uvX < 0.025 || uvZ < 0.025 || uvZ > 0.96) return true;
    if (uvZ > 0.89 && uvX > 0.55) return true;

    // Point Camden Harbor Shipping Inlet (rotated rectangle)
    const hdx = x - harborCenter.x;
    const hdz = z - harborCenter.z;
    const hlx = hdx * harborCos - hdz * harborSin;
    const hlz = hdx * harborSin + hdz * harborCos;
    if (Math.abs(hlx) < 395 && Math.abs(hlz) < 975) return true;

    // Rockport River curved channel (134m half-width + 24m bank clearance)
    for (let i = 0; i < riverPts.length - 1; i++) {
      const a = riverPts[i];
      const b = riverPts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
      const cx = a.x + abx * t;
      const cz = a.z + abz * t;
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < 158 * 158) return true;
    }
    return false;
  };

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

  // Inner ring of 32 rolling foothills placed strictly OUTSIDE the 10km x 10km playable square (never intruding on outer corner roads!)
  const innerRingCount = 32;
  for (let i = 0; i < innerRingCount; i++) {
    const ang = (i / innerRingCount) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const squareEdgeDist = (WORLD_SIZE * 0.5) / Math.max(Math.abs(cosA), Math.abs(sinA), 0.001);
    // Keep east ocean vista slightly lower so coastal sunset shines over distant islands
    const isEastOcean = cosA > 0.55;
    const rad = (isEastOcean ? 480 : 760) + seededRand(i * 19 + 7) * 380;
    const h = (isEastOcean ? 115 : 220) + seededRand(i * 29 + 5) * (isEastOcean ? 120 : 210);
    const maxFootprint = rad * 1.38;
    const rDist = squareEdgeDist + maxFootprint + 240 + seededRand(i * 41 + 3) * 420;
    const hx = cosA * rDist;
    const hz = sinA * rDist;
    const hillProj = projectOntoRoadNetwork(hx, hz, true);
    if (hillProj.dist < getRoadEdgeHalfWidth(hillProj.edgeId) + maxFootprint + 120) continue;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), innerHillMat);
    hill.position.set(hx, h * 0.42 - 8, hz);
    hill.rotation.y = seededRand(i * 13) * Math.PI;
    hill.scale.set(1.35, 1.0, 0.82);
    root.add(hill);
  }

  // Outer majestic 360° mountain silhouette range strictly beyond the inner foothills
  const outerRingCount = 28;
  for (let i = 0; i < outerRingCount; i++) {
    const ang = (i / outerRingCount) * Math.PI * 2 + 0.13;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const squareEdgeDist = (WORLD_SIZE * 0.5) / Math.max(Math.abs(cosA), Math.abs(sinA), 0.001);
    const isEastOcean = cosA > 0.62;
    const rad = (isEastOcean ? 740 : 1150) + seededRand(i * 31 + 11) * 480;
    const h = (isEastOcean ? 220 : 390) + seededRand(i * 37 + 13) * (isEastOcean ? 180 : 340);
    const rDist = squareEdgeDist + rad + 1250 + seededRand(i * 53 + 9) * 650;
    const mx = cosA * rDist;
    const mz = sinA * rDist;
    const peakProj = projectOntoRoadNetwork(mx, mz, true);
    if (peakProj.dist < getRoadEdgeHalfWidth(peakProj.edgeId) + rad + 200) continue;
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

  // Distant Downtown Horizon Skyline Silhouette Clusters (West & South-West outer skyline strictly beyond world edge!)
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
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const squareEdgeDist = (WORLD_SIZE * 0.5) / Math.max(Math.abs(cosA), Math.abs(sinA), 0.001);
      const dist = squareEdgeDist + 480 + seededRand(si * 17 + k * 7) * 550;
      const bw = 55 + seededRand(si * 23 + k * 11) * 65;
      const bh = 140 + seededRand(si * 29 + k * 13) * 240;
      const tx = cosA * dist;
      const tz = sinA * dist;
      const silProj = projectOntoRoadNetwork(tx, tz, true);
      if (silProj.dist < getRoadEdgeHalfWidth(silProj.edgeId) + bw + 140) continue;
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
    const mesaProj = projectOntoRoadNetwork(pt.x, pt.z, true);
    if (mesaProj.dist < getRoadEdgeHalfWidth(mesaProj.edgeId) + mr * 1.08 + 42) continue;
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

  const roadMat = new THREE.MeshPhysicalMaterial({
    map: asphaltTex,
    roughness: 0.34,
    metalness: 0.24,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    envMapIntensity: 1.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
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
  const tunnelOverpassMat = new THREE.MeshStandardMaterial({
    color: 0x2c3342,
    roughness: 0.78,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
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
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const metalRailMat = new THREE.MeshStandardMaterial({
    color: 0x7c8694,
    roughness: 0.38,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262e3d,
    roughness: 0.36,
    metalness: 0.82,
    side: THREE.DoubleSide,
  });
  const cableSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e4,
    roughness: 0.28,
    metalness: 0.88,
  });
  const rustSteelMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a32,
    roughness: 0.68,
    metalness: 0.48,
  });

  // Grounded metallic highway guardrail reflector strips (subtle amber/titanium, zero synthwave neon)
  const biomeTrimMats: Record<BiomeId, THREE.MeshStandardMaterial> = {
    rosewood: new THREE.MeshStandardMaterial({
      color: 0xd69e2e,
      emissive: 0x744210,
      emissiveIntensity: 0.38,
      roughness: 0.42,
      metalness: 0.6,
      side: THREE.DoubleSide,
    }),
    downtown: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      emissive: 0x475569,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.72,
      side: THREE.DoubleSide,
    }),
    graypoint: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.34,
      roughness: 0.42,
      metalness: 0.58,
      side: THREE.DoubleSide,
    }),
    camden: new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0x713f12,
      emissiveIntensity: 0.36,
      roughness: 0.44,
      metalness: 0.55,
      side: THREE.DoubleSide,
    }),
  };

  const streetLampPositions: Array<{ x: number; y: number; z: number; yaw: number; side: number; biome: BiomeId }> = [];
  const tunnelLightPositions: Array<{ x: number; z: number; yaw: number; warm: boolean }> = [];
  const basementLightPositions: Array<{ x: number; z: number; yaw: number; halfW: number }> = [];
  const gantryCandidates: Array<{ x: number; y: number; z: number; rotY: number; halfW: number; top: string; bottom: string; biome: BiomeId }> = [];
  const billboardCandidates: Array<{ x: number; z: number; rotY: number }> = [];

  const SIDEWALK_WIDTH = 4.4;
  const ROAD_Y = 0.045;
  const SIDEWALK_Y = 0.018;

  // Materials for Underground Building Basements, Heavy Industrial Zones, Urban Skybridges & Campus Arches
  const basementConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x262d3a,
    roughness: 0.84,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const basementPillarMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.76,
    metalness: 0.18,
  });
  const basementRoofSlabMat = new THREE.MeshStandardMaterial({
    color: 0x1e2533,
    roughness: 0.78,
    metalness: 0.22,
  });
  const basementExitGlowMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const basementCyanStripMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
  const basementFluorescentMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.25,
  });
  const industrialSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3f4754,
    roughness: 0.52,
    metalness: 0.76,
  });
  const industrialPipeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.34,
    metalness: 0.84,
  });
  const industrialRustMat = new THREE.MeshStandardMaterial({
    color: 0x7c3f2c,
    roughness: 0.72,
    metalness: 0.42,
  });
  const industrialAmberLightMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const skybridgeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.78,
  });
  const campusBrickMat = new THREE.MeshStandardMaterial({ color: 0x8c3a2b, roughness: 0.82, metalness: 0.06 });
  const campusStoneMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.76, metalness: 0.05 });
  const basementTowerFacadeMat = new THREE.MeshStandardMaterial({
    map: getBuildingFacadeTexture('downtown', 1, maxAniso),
    emissiveMap: getBuildingFacadeTexture('downtown', 1, maxAniso),
    emissive: new THREE.Color(0x6b7fd7),
    emissiveIntensity: 0.52,
    roughness: 0.28,
    metalness: 0.52,
  });

  // --- PRE-COMPUTE EXACT NON-OVERLAPPING JUNCTION THROAT SETBACKS FOR EVERY ROAD ENDPOINT ---
  // This guarantees zero coplanar Z-fighting at intersections, smooth curved fillets, and exact curb continuity!
  const edgeThroats = new Map<string, { start: number; end: number }>();
  for (const edge of EDGE_POLYLINES) {
    edgeThroats.set(edge.id, { start: 0, end: 0 });
  }

  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;

    interface RawArm {
      edge: (typeof EDGE_POLYLINES)[number];
      isStart: boolean;
      angle: number;
      dirX: number;
      dirZ: number;
      halfW: number;
    }

    const arms: RawArm[] = [];
    for (const edge of EDGE_POLYLINES) {
      if (edge.points.length < 2) continue;
      const isStart = edge.from === node.id;
      const isEnd = edge.to === node.id;
      if (!isStart && !isEnd) continue;

      const p0 = isStart ? edge.points[0] : edge.points[edge.points.length - 1];
      const pNext = isStart ? edge.points[1] : edge.points[edge.points.length - 2];
      const dx = pNext.x - p0.x;
      const dz = pNext.z - p0.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-3) continue;
      const dirX = dx / len;
      const dirZ = dz / len;
      arms.push({
        edge,
        isStart,
        angle: Math.atan2(dirZ, dirX),
        dirX,
        dirZ,
        halfW: getRoadEdgeHalfWidth(edge.id),
      });
    }

    if (arms.length === 0) continue;
    arms.sort((a, b) => a.angle - b.angle);

    for (let k = 0; k < arms.length; k++) {
      const arm = arms[k];
      let throat = 2.0;

      if (arms.length === 2) {
        const other = arms[1 - k];
        const dot = Math.max(-1, Math.min(1, arm.dirX * other.dirX + arm.dirZ * other.dirZ));
        const delta = Math.acos(dot);
        if (delta > 2.78) {
          // Gently aligned 2-way continuation: short seamless transition
          throat = 6.5;
        } else {
          const wS = arm.halfW + 1.8;
          const wO = other.halfW + 1.8;
          const d = (wO + wS * Math.cos(delta)) / Math.max(0.32, Math.sin(delta)) + 5.5;
          throat = Math.max(Math.max(arm.halfW, other.halfW) + 4.5, Math.min(34, d));
        }
      } else if (arms.length >= 3) {
        const prev = arms[(k - 1 + arms.length) % arms.length];
        const next = arms[(k + 1) % arms.length];
        const deltaPrev = (arm.angle - prev.angle + Math.PI * 2) % (Math.PI * 2);
        const deltaNext = (next.angle - arm.angle + Math.PI * 2) % (Math.PI * 2);

        let maxD = Math.max(arm.halfW, prev.halfW, next.halfW) + 5.0;
        const wSelf = arm.halfW + 2.6;
        for (const [nb, delta] of [
          [prev, deltaPrev],
          [next, deltaNext],
        ] as const) {
          if (delta < 2.84) {
            const wNb = nb.halfW + 2.6;
            const dNeed =
              delta < 0.3
                ? 36
                : (wNb + wSelf * Math.cos(delta)) / Math.sin(delta) + 4.2;
            if (dNeed > maxD) maxD = dNeed;
          }
        }
        throat = Math.max(arm.halfW + 5.2, Math.min(42, maxD));
      }

      // Keep bridge throats strictly inside the flat 0m bridge landing zone
      if (arm.edge.isBridge && !arm.edge.isEscapeBridge) {
        throat = Math.min(throat, Math.max(8, arm.edge.length * 0.05));
      }

      const rec = edgeThroats.get(arm.edge.id)!;
      if (arm.isStart) rec.start = throat;
      else rec.end = throat;
    }
  }

  // Ensure every single road edge always preserves a valid trimmed deck length
  for (const edge of EDGE_POLYLINES) {
    if (edge.isEscapeBridge) continue;
    const rec = edgeThroats.get(edge.id)!;
    const maxSum = Math.max(4, edge.length - 14);
    if (rec.start + rec.end > maxSum && rec.start + rec.end > 0) {
      const s = maxSum / (rec.start + rec.end);
      rec.start *= s;
      rec.end *= s;
    }
  }

  interface JunctionArmSeam {
    edgeId: string;
    angle: number;
    throat: number;
    halfW: number;
    isBridge: boolean;
    isTunnel: boolean;
    biome: BiomeId;
    center: RoadPoint;
    outDirX: number;
    outDirZ: number;
    L: RoadPoint;
    R: RoadPoint;
    Lsw: RoadPoint;
    Rsw: RoadPoint;
  }

  const nodeJunctionSeams = new Map<string, JunctionArmSeam[]>();
  for (const n of ROCKPORT_NODES) {
    nodeJunctionSeams.set(n.id, []);
  }

  const shortcutPostMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const shortcutAmberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
  });

  for (const edge of EDGE_POLYLINES) {
    const isBasement = edge.zoneType === 'basement';
    const isCovered = edge.isTunnel || isBasement;
    if (isCovered) tunnelEdgeIds.add(edge.id);
    if (isBasement) basementEdgeIds.add(edge.id);
    if (edge.zoneType === 'industrial') industrialEdgeIds.add(edge.id);
    if (edge.isShortcut) shortcutEdgeIds.add(edge.id);

    const elevFn = edge.isEscapeBridge
      ? (x: number, z: number) => Math.max(0, getRockportGroundHeight(x, z))
      : getRockportGroundHeight;

    const midPt = edge.points[Math.floor(edge.points.length / 2)];
    const edgeBiome = getBiomeAt(midPt.x, midPt.z);
    const roadHalfW = getRoadEdgeHalfWidth(edge.id);

    const throats = edgeThroats.get(edge.id) ?? { start: 0, end: 0 };
    const roadPts = trimPolylineByDistance(edge.points, throats.start, throats.end);

    if (roadPts.length < 2) continue;

    // Record EXACT throat seam vertices for every non-escape endpoint junction (bit-for-bit match to road deck!)
    {
      const frames = computeMiterFrames(roadPts);
      const pStart = roadPts[0];
      const fStart = frames[0];
      const startNode = NODE_BY_ID[edge.from];
      const startList = startNode && !startNode.isEscapeBridge ? nodeJunctionSeams.get(edge.from) : undefined;
      if (startList) {
        startList.push({
          edgeId: edge.id,
          angle: Math.atan2(fStart.tz, fStart.tx),
          throat: throats.start,
          halfW: roadHalfW,
          isBridge: edge.isBridge,
          isTunnel: isCovered,
          biome: edgeBiome,
          center: { x: pStart.x, z: pStart.z },
          outDirX: fStart.tx,
          outDirZ: fStart.tz,
          L: { x: pStart.x - fStart.rx * roadHalfW, z: pStart.z - fStart.rz * roadHalfW },
          R: { x: pStart.x + fStart.rx * roadHalfW, z: pStart.z + fStart.rz * roadHalfW },
          Lsw: {
            x: pStart.x - fStart.rx * (roadHalfW + SIDEWALK_WIDTH),
            z: pStart.z - fStart.rz * (roadHalfW + SIDEWALK_WIDTH),
          },
          Rsw: {
            x: pStart.x + fStart.rx * (roadHalfW + SIDEWALK_WIDTH),
            z: pStart.z + fStart.rz * (roadHalfW + SIDEWALK_WIDTH),
          },
        });
      }

      const lastIdx = roadPts.length - 1;
      const pEnd = roadPts[lastIdx];
      const fEnd = frames[lastIdx];
      const endOutX = -fEnd.tx;
      const endOutZ = -fEnd.tz;
      const endRx = -fEnd.rx;
      const endRz = -fEnd.rz;
      const endNode = NODE_BY_ID[edge.to];
      const endList = endNode && !endNode.isEscapeBridge ? nodeJunctionSeams.get(edge.to) : undefined;
      if (endList) {
        endList.push({
          edgeId: edge.id,
          angle: Math.atan2(endOutZ, endOutX),
          throat: throats.end,
          halfW: roadHalfW,
          isBridge: edge.isBridge,
          isTunnel: isCovered,
          biome: edgeBiome,
          center: { x: pEnd.x, z: pEnd.z },
          outDirX: endOutX,
          outDirZ: endOutZ,
          L: { x: pEnd.x - endRx * roadHalfW, z: pEnd.z - endRz * roadHalfW },
          R: { x: pEnd.x + endRx * roadHalfW, z: pEnd.z + endRz * roadHalfW },
          Lsw: {
            x: pEnd.x - endRx * (roadHalfW + SIDEWALK_WIDTH),
            z: pEnd.z - endRz * (roadHalfW + SIDEWALK_WIDTH),
          },
          Rsw: {
            x: pEnd.x + endRx * (roadHalfW + SIDEWALK_WIDTH),
            z: pEnd.z + endRz * (roadHalfW + SIDEWALK_WIDTH),
          },
        });
      }
    }

    // Road deck asphalt ribbon (trimmed cleanly to junction throats -> ZERO overlap & ZERO Z-fighting!)
    const ribbonGeo = createRoadRibbonGeometry(roadPts, roadHalfW, ROAD_Y, 0.042, elevFn);
    const ribbon = new THREE.Mesh(ribbonGeo, roadMat);
    ribbon.receiveShadow = true;
    root.add(ribbon);

    // Distinct glowing amber chevron entry bollards flanking both mouths of every Map Shortcut!
    if (edge.isShortcut && roadPts.length >= 2) {
      const scFrames = computeMiterFrames(roadPts);
      for (const endIdx of [0, roadPts.length - 1]) {
        const pt = roadPts[endIdx];
        const fr = scFrames[endIdx];
        const rotY = Math.atan2(fr.tx, fr.tz);
        for (const side of [-1, 1]) {
          const postG = new THREE.Group();
          const pxS = pt.x + fr.rx * side * (roadHalfW + 1.45);
          const pzS = pt.z + fr.rz * side * (roadHalfW + 1.45);
          postG.position.set(pxS, elevFn(pxS, pzS), pzS);
          postG.rotation.y = rotY;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.8, 0.45), shortcutPostMat);
          post.position.y = 1.4;
          const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.62), shortcutAmberGlowMat);
          beacon.position.y = 2.45;
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.54), shortcutAmberGlowMat);
          stripe.position.y = 1.15;
          postG.add(post, beacon, stripe);
          root.add(postG);
        }
      }
    }

    // Separate Left & Right paved boulevard sidewalks outside road lanes (never running under asphalt or into junctions!)
    const leftSwGeo = createOffsetStripGeometry(
      roadPts,
      -(roadHalfW + SIDEWALK_WIDTH),
      -roadHalfW,
      SIDEWALK_Y,
      0.06,
      elevFn,
    );
    const rightSwGeo = createOffsetStripGeometry(
      roadPts,
      roadHalfW,
      roadHalfW + SIDEWALK_WIDTH,
      SIDEWALK_Y,
      0.06,
      elevFn,
    );
    const leftSw = new THREE.Mesh(leftSwGeo, concreteMat);
    const rightSw = new THREE.Mesh(rightSwGeo, concreteMat);
    leftSw.receiveShadow = true;
    rightSw.receiveShadow = true;
    root.add(leftSw, rightSw);

    // Thick steel girder underside deck for elevated arch bridges so bridges look solid from every angle!
    if (edge.isBridge && !edge.isEscapeBridge) {
      const underGeo = createRoadRibbonGeometry(roadPts, roadHalfW + 3.8, -1.15, 0.04, elevFn);
      root.add(new THREE.Mesh(underGeo, bridgeUndersideMat));
      for (const side of [-1, 1]) {
        const fasciaGeo = createGuardrailRibbonGeometry(
          roadPts,
          side * (roadHalfW + SIDEWALK_WIDTH - 0.15),
          -1.25,
          0.08,
          elevFn,
        );
        root.add(new THREE.Mesh(fasciaGeo, bridgeSteelMat));
      }
    }

    if (roadPts.length >= 2) {
      // Multi-Lane Highway Concrete Jersey Center Divider (trimmed well back from every junction!)
      if (edge.isHighway && !isCovered && !edge.isEscapeBridge) {
        const medPts = trimPolylineByDistance(edge.points, throats.start + 12, throats.end + 12);
        if (medPts.length >= 2) {
          for (const side of [-1, 1]) {
            const jFace = createGuardrailRibbonGeometry(medPts, side * 0.34, 0.04, 0.84, elevFn);
            root.add(new THREE.Mesh(jFace, jerseyConcreteMat));
          }
          const jTop = createRoadRibbonGeometry(medPts, 0.34, 0.85, 0.06, elevFn);
          root.add(new THREE.Mesh(jTop, jerseyConcreteMat));
          const jStrip = createRoadRibbonGeometry(medPts, 0.12, 0.89, 0.1, elevFn);
          root.add(new THREE.Mesh(jStrip, jerseyReflectorMat));
        }
      }

      if (isBasement) {
        // --- DRIVABLE MULTI-LEVEL BUILDING BASEMENT PARKING GARAGE (B1 / B2 MEZZANINE + RAMPS + PARKED CARS)! ---
        const basePts = trimPolylineByDistance(
          edge.points,
          Math.max(throats.start + 14, 24),
          Math.max(throats.end + 14, 24),
        );
        if (basePts.length >= 2) {
          const CEIL_Y = 10.8;
          const MEZZ_Y = 5.35;
          const shellHalfW = roadHalfW + 5.6;
          const baseShellGeo = createBasementShellGeometry(basePts, shellHalfW, CEIL_Y, elevFn);
          root.add(new THREE.Mesh(baseShellGeo, basementConcreteMat));

          // Solid exterior rooftop deck above multi-level garage ceiling (supports towering skyscrapers!)
          const roofDeckGeo = createRoadRibbonGeometry(basePts, shellHalfW + 3.2, CEIL_Y + 0.9, 0.03, elevFn);
          root.add(new THREE.Mesh(roofDeckGeo, basementRoofSlabMat));

          // Open B2 Upper Parking Mezzanine Balconies cantilevered on both flanks + safety parapets & guide strips!
          for (const side of [-1, 1]) {
            const extWall = createGuardrailRibbonGeometry(basePts, side * (shellHalfW + 3.0), -0.5, CEIL_Y + 0.95, elevFn);
            root.add(new THREE.Mesh(extWall, basementRoofSlabMat));

            // B2 Mezzanine concrete deck floor (strictly outside road lanes: from roadHalfW + 1.45 to shellHalfW)
            const innerOff = side < 0 ? -shellHalfW : roadHalfW + 1.45;
            const outerOff = side < 0 ? -(roadHalfW + 1.45) : shellHalfW;
            const mezzFloor = createOffsetStripGeometry(basePts, innerOff, outerOff, MEZZ_Y, 0.08, elevFn);
            root.add(new THREE.Mesh(mezzFloor, basementRoofSlabMat));
            const mezzSoffit = createOffsetStripGeometry(basePts, innerOff, outerOff, MEZZ_Y - 0.35, 0.08, elevFn);
            root.add(new THREE.Mesh(mezzSoffit, basementConcreteMat));

            // B2 Safety concrete parapet wall facing the central driving concourse
            const parapet = createGuardrailRibbonGeometry(
              basePts,
              side * (roadHalfW + 1.48),
              MEZZ_Y,
              MEZZ_Y + 1.15,
              elevFn,
            );
            root.add(new THREE.Mesh(parapet, basementPillarMat));

            // Glowing emerald B1 & cyan B2 level indicator strips running along both tiers!
            const b1Strip = createGuardrailRibbonGeometry(
              basePts,
              side * (roadHalfW + 1.25),
              1.12,
              1.42,
              elevFn,
            );
            root.add(new THREE.Mesh(b1Strip, side < 0 ? basementCyanStripMat : basementExitGlowMat));

            const b2Strip = createGuardrailRibbonGeometry(
              basePts,
              side * (roadHalfW + 1.38),
              MEZZ_Y + 0.82,
              MEZZ_Y + 1.08,
            );
            root.add(new THREE.Mesh(b2Strip, side < 0 ? basementExitGlowMat : basementCyanStripMat));

            // Overhead steel ventilation duct running cleanly along upper garage corner
            const ductStrip = createGuardrailRibbonGeometry(
              basePts,
              side * (shellHalfW - 1.15),
              CEIL_Y - 1.1,
              CEIL_Y - 0.25,
            );
            root.add(new THREE.Mesh(ductStrip, industrialPipeMat));
          }

          // Structural concrete support columns, B1<->B2 interior ramp trusses, parked cars & I-beam girders every ~30m
          const bFrames = computeMiterFrames(basePts);
          const parkedCarMats = [
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.6 }),
            new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.32, metalness: 0.55 }),
            new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.32, metalness: 0.55 }),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.65 }),
          ];
          const parkedGlassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
          let colAcc = 0;
          let towerAcc = 0;
          let bayIdx = 0;
          for (let i = 1; i < basePts.length - 1; i++) {
            const pt = basePts[i];
            const prev = basePts[i - 1];
            const segD = Math.hypot(pt.x - prev.x, pt.z - prev.z);
            colAcc += segD;
            towerAcc += segD;
            const fr = bFrames[i];
            const rotY = Math.atan2(fr.tx, fr.tz);

            if (colAcc >= 28 || i === 1) {
              colAcc = 0;
              bayIdx++;
              const bayG = new THREE.Group();
              bayG.position.set(pt.x, elevFn(pt.x, pt.z), pt.z);
              bayG.rotation.y = rotY;
              for (const side of [-1, 1]) {
                const colX = side * (roadHalfW + 1.55);
                const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.15, CEIL_Y, 1.35), basementPillarMat);
                pillar.position.set(colX, CEIL_Y * 0.5, 0);
                const hazardBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.4, 1.46), hazardYellowMat);
                hazardBase.position.set(colX, 0.72, 0);
                bayG.add(pillar, hazardBase);

                // Under-mezzanine B1 parking stall fluorescent strip
                const bayLamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 3.8), basementFluorescentMat);
                bayLamp.position.set(side * (roadHalfW + 3.4), MEZZ_Y - 0.44, 0);
                bayG.add(bayLamp);

                // Parked cars on BOTH B1 ground stalls and B2 upper parking mezzanine!
                const stallX = side * (roadHalfW + 3.55);
                for (const tierY of [0, MEZZ_Y + 0.04]) {
                  if ((bayIdx + (tierY > 0 ? 1 : 0) + (side > 0 ? 1 : 0)) % 2 === 0) {
                    const carG = new THREE.Group();
                    carG.position.set(stallX, tierY, 6.2);
                    carG.rotation.y = side > 0 ? -Math.PI * 0.42 : Math.PI * 0.42;
                    const body = new THREE.Mesh(
                      new THREE.BoxGeometry(1.9, 0.78, 4.1),
                      parkedCarMats[(bayIdx + (tierY > 0 ? 2 : 0)) % parkedCarMats.length],
                    );
                    body.position.y = 0.58;
                    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 2.05), parkedGlassMat);
                    cabin.position.set(0, 1.15, -0.15);
                    carG.add(body, cabin);
                    bayG.add(carG);
                  }
                }

                // Visible angled B1 -> B2 steel ramp connecting the lower & upper parking decks every 3rd bay!
                if (bayIdx % 3 === 0 && side === (bayIdx % 2 === 0 ? 1 : -1)) {
                  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 16.5), basementRoofSlabMat);
                  rampDeck.position.set(side * (roadHalfW + 3.5), MEZZ_Y * 0.5, 0);
                  rampDeck.rotation.x = 0.32;
                  const rampRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, 16.5), hazardYellowMat);
                  rampRail.position.set(side * (roadHalfW + 1.85), MEZZ_Y * 0.5 + 0.5, 0);
                  rampRail.rotation.x = 0.32;
                  bayG.add(rampDeck, rampRail);
                }
              }
              // Steel cross I-beam supporting the concrete waffle slab ceiling
              const beam = new THREE.Mesh(new THREE.BoxGeometry(shellHalfW * 2, 0.62, 0.72), industrialSteelMat);
              beam.position.set(0, CEIL_Y - 0.31, 0);
              bayG.add(beam);

              // Hanging illuminated B1 / B2 / EXIT directional signage board every 2nd bay
              if (bayIdx % 2 === 0) {
                const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 0.25), basementRoofSlabMat);
                signBoard.position.set(0, CEIL_Y - 1.35, 0);
                const signGlow = new THREE.Mesh(
                  new THREE.BoxGeometry(5.2, 0.42, 0.3),
                  bayIdx % 4 === 0 ? basementExitGlowMat : basementCyanStripMat,
                );
                signGlow.position.set(0, CEIL_Y - 1.35, 0);
                bayG.add(signBoard, signGlow);
              }
              root.add(bayG);

              basementLightPositions.push({
                x: pt.x,
                z: pt.z,
                yaw: rotY,
                halfW: roadHalfW,
              });
            }

            // Towering multi-tier skyscrapers rising RIGHT ON TOP of the multi-level basement roof!
            if (towerAcc >= 92 || i === Math.floor(basePts.length / 2)) {
              towerAcc = 0;
              const tw = shellHalfW * 2 + 4.8;
              const td = 36 + seededRand(i * 19 + pt.x * 0.01) * 18;
              const th = 58 + seededRand(i * 31 + pt.z * 0.01) * 84;
              const towerG = new THREE.Group();
              towerG.position.set(pt.x, elevFn(pt.x, pt.z) + CEIL_Y + 0.9, pt.z);
              towerG.rotation.y = rotY;

              const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), [
                basementTowerFacadeMat,
                basementTowerFacadeMat,
                basementRoofSlabMat,
                basementRoofSlabMat,
                basementTowerFacadeMat,
                basementTowerFacadeMat,
              ]);
              mainBlock.position.y = th * 0.5;
              const upperCrown = new THREE.Mesh(
                new THREE.BoxGeometry(tw * 0.62, 16, td * 0.62),
                basementTowerFacadeMat,
              );
              upperCrown.position.y = th + 8;
              const roofGlow = new THREE.Mesh(
                new THREE.BoxGeometry(tw + 0.7, 1.1, td + 0.7),
                i % 2 === 0 ? basementCyanStripMat : basementExitGlowMat,
              );
              roofGlow.position.y = th - 1.2;
              towerG.add(mainBlock, upperCrown, roofGlow);
              root.add(towerG);
            }
          }

          // Architectural Multi-Level Garage Entry / Exit Portals with glowing B1/B2 clearance bars
          for (const pi of [0, basePts.length - 1]) {
            const pt = basePts[pi];
            const fr = bFrames[pi];
            const pRot = Math.atan2(fr.tx, fr.tz);
            const portal = new THREE.Group();
            portal.position.set(pt.x, elevFn(pt.x, pt.z), pt.z);
            portal.rotation.y = pRot;

            for (const side of [-1, 1]) {
              const pier = new THREE.Mesh(new THREE.BoxGeometry(3.8, CEIL_Y + 3.0, 4.4), basementRoofSlabMat);
              pier.position.set(side * (shellHalfW + 1.6), (CEIL_Y + 3.0) * 0.5, 0);
              const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.92, 1.8, 4.52), hazardYellowMat);
              stripe.position.set(side * (shellHalfW + 1.6), 1.0, 0);
              portal.add(pier, stripe);
            }
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(shellHalfW * 2 + 7.0, 3.6, 4.8), basementRoofSlabMat);
            lintel.position.set(0, CEIL_Y + 1.2, 0);
            const signGlow = new THREE.Mesh(new THREE.BoxGeometry(shellHalfW * 1.75, 0.78, 5.0), basementExitGlowMat);
            signGlow.position.set(0, CEIL_Y - 0.1, 0);
            portal.add(lintel, signGlow);
            root.add(portal);
          }
        }
      } else if (edge.isTunnel) {
        const tunnelPts = trimPolylineByDistance(
          edge.points,
          Math.max(throats.start + 16, 30),
          Math.max(throats.end + 16, 30),
        );
        if (tunnelPts.length >= 2) {
          // --- REAL-WORLD DRIVABLE ILLUMINATED 3D HIGHWAY TUNNEL (3D-elevated + concrete wall ribs + sodium lights!) ---
          const tunHalfW = roadHalfW + 1.45;
          const tunnelTubeGeo = createTunnelTubeGeometry(tunnelPts, tunHalfW, elevFn);
          root.add(new THREE.Mesh(tunnelTubeGeo, tunnelWallMat));

          // Glowing warm-amber & cyan sidewall hazard reflector strips inside tunnel!
          for (const side of [-1, 1]) {
            const stripGeo = createGuardrailRibbonGeometry(
              tunnelPts,
              side * (tunHalfW - 0.25),
              1.15,
              1.5,
              elevFn,
            );
            root.add(new THREE.Mesh(stripGeo, side < 0 ? tunnelSideGlowMat : tunnelSideCyanMat));
          }

          // Structural NYC/Holland-Tunnel-style Concrete Wall & Arch Ribs every 28m inside tunnels!
          const ribFrames = computeMiterFrames(tunnelPts);
          let ribAcc = 0;
          for (let ri = 1; ri < tunnelPts.length - 1; ri++) {
            const rpt = tunnelPts[ri];
            const rprev = tunnelPts[ri - 1];
            ribAcc += Math.hypot(rpt.x - rprev.x, rpt.z - rprev.z);
            if (ribAcc < 28) continue;
            ribAcc = 0;
            const rfr = ribFrames[ri];
            const rBaseY = elevFn(rpt.x, rpt.z);
            const ribG = new THREE.Group();
            ribG.position.set(rpt.x, rBaseY, rpt.z);
            ribG.rotation.y = Math.atan2(rfr.tx, rfr.tz);
            for (const side of [-1, 1]) {
              const wallRib = new THREE.Mesh(new THREE.BoxGeometry(0.65, 7.8, 0.72), tunnelPortalMat);
              wallRib.position.set(side * (tunHalfW - 0.35), 3.9, 0);
              const eaveHaunch = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.72), tunnelPortalMat);
              eaveHaunch.position.set(side * (tunHalfW * 0.62), 9.4, 0);
              eaveHaunch.rotation.z = side * 0.72;
              ribG.add(wallRib, eaveHaunch);
            }
            const crownRib = new THREE.Mesh(new THREE.BoxGeometry(tunHalfW * 0.72, 0.58, 0.72), tunnelPortalMat);
            crownRib.position.set(0, 11.4, 0);
            ribG.add(crownRib);
            root.add(ribG);
          }

          // Exterior Terrain Cover: Sculpted Mountain/Rock Ridges STRICTLY ABOVE tunnel crown (y >= 12.6m) OR Concrete Urban Overpass Deck!
          const isUrbanOverpass = edgeBiome === 'downtown' || edgeBiome === 'camden';
          if (isUrbanOverpass) {
            const deckGeo = createRoadRibbonGeometry(tunnelPts, tunHalfW + 5.5, 12.6, 0.03, elevFn);
            root.add(new THREE.Mesh(deckGeo, tunnelOverpassMat));
            for (const side of [-1, 1]) {
              const retWall = createGuardrailRibbonGeometry(
                tunnelPts,
                side * (tunHalfW + 5.4),
                -0.5,
                13.8,
                elevFn,
              );
              root.add(new THREE.Mesh(retWall, tunnelOverpassMat));
            }
          } else {
            // Sculpted rock ridge cap strictly ABOVE the 11.8m tunnel crown + exterior flanking rock slopes (ZERO ceiling intrusion!)
            const tFrames = computeMiterFrames(tunnelPts);
            let ridgeAcc = 0;
            for (let i = 1; i < tunnelPts.length - 1; i++) {
              const pt = tunnelPts[i];
              const prev = tunnelPts[i - 1];
              const next = tunnelPts[i + 1];
              ridgeAcc += Math.hypot(pt.x - prev.x, pt.z - prev.z);
              if (ridgeAcc < 64 && i > 1) continue;
              ridgeAcc = 0;
              const mRot = Math.atan2(next.x - prev.x, next.z - prev.z);
              const rScale = 1.0 + seededRand(i * 17 + pt.x * 0.01) * 0.35;
              const rockMat = edgeBiome === 'graypoint' ? mesaMat : tunnelMountainMat;
              const ptBaseY = elevFn(pt.x, pt.z);

              // Upper rock ridge dome sitting cleanly ON TOP of y = 12.2m (bottom plane at y = 12.2, NEVER enters tunnel!)
              const crownH = 16 * rScale;
              const ridgeCap = new THREE.Mesh(
                new THREE.CylinderGeometry(tunHalfW + 6, tunHalfW + 22 * rScale, crownH, 7),
                rockMat,
              );
              ridgeCap.position.set(pt.x, ptBaseY + 12.25 + crownH * 0.5, pt.z);
              ridgeCap.rotation.y = mRot;
              ridgeCap.scale.set(1.15, 1.0, 1.45);
              root.add(ridgeCap);

              // Exterior flanking cliff buttresses strictly outside tunnel sidewalls and clear of neighboring roads
              const fr = tFrames[i];
              for (const side of [-1, 1]) {
                const fx = pt.x + fr.rx * side * (tunHalfW + 13.5);
                const fz = pt.z + fr.rz * side * (tunHalfW + 13.5);
                const fProj = projectOntoRoadNetwork(fx, fz, true);
                if (fProj.edgeId !== edge.id && fProj.dist < getRoadEdgeHalfWidth(fProj.edgeId) + 20) {
                  continue;
                }
                const flank = new THREE.Mesh(
                  new THREE.CylinderGeometry(7.5, 14.5, 15.5, 6),
                  rockMat,
                );
                flank.position.set(fx, elevFn(fx, fz) + 7.2, fz);
                root.add(flank);
              }
            }
          }

          // Solid architectural concrete portal entry/exit arches at both ends (matched to tunHalfW!)
          const portalIndices = [0, tunnelPts.length - 1];
          for (const pi of portalIndices) {
            const pt = tunnelPts[pi];
            const pA = tunnelPts[Math.max(0, pi - 1)];
            const pB = tunnelPts[Math.min(tunnelPts.length - 1, pi + 1)];
            const pRot = Math.atan2(pB.x - pA.x, pB.z - pA.z);

            const portal = new THREE.Group();
            portal.position.set(pt.x, elevFn(pt.x, pt.z), pt.z);
            portal.rotation.y = pRot;

            for (const side of [-1, 1]) {
              const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 15.0, 4.8), tunnelPortalMat);
              pier.position.set(side * (tunHalfW + 1.9), 7.5, 0);
              portal.add(pier);
            }
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(tunHalfW * 2 + 8.0, 4.8, 5.2), tunnelPortalMat);
            lintel.position.set(0, 12.8, 0);
            const neonBar = new THREE.Mesh(
              new THREE.BoxGeometry(tunHalfW * 2 - 0.6, 0.75, 5.4),
              new THREE.MeshBasicMaterial({ color: isUrbanOverpass ? 0x38bdf8 : 0xff9f43 }),
            );
            neonBar.position.set(0, 10.7, 0);
            portal.add(lintel, neonBar);
            root.add(portal);
          }

          // Overhead LED ceiling light strips alternating warm amber-orange & electric cyan!
          let acc = 0;
          let lightIdx = 0;
          for (let i = 1; i < tunnelPts.length - 1; i++) {
            acc += Math.hypot(tunnelPts[i].x - tunnelPts[i - 1].x, tunnelPts[i].z - tunnelPts[i - 1].z);
            if (acc >= 52) {
              acc = 0;
              const prev = tunnelPts[i - 1];
              const next = tunnelPts[i + 1];
              tunnelLightPositions.push({
                x: tunnelPts[i].x,
                z: tunnelPts[i].z,
                yaw: Math.atan2(next.x - prev.x, next.z - prev.z),
                warm: lightIdx % 2 === 0,
              });
              lightIdx++;
            }
          }
        }
      } else {
        // Continuous Striped Racing Curbs + Guardrails + Biome-Colored Reflector Strips aligned EXACTLY to roadPts!
        for (const side of [-1, 1]) {
          const curbGeo = createGuardrailRibbonGeometry(
            roadPts,
            side * (roadHalfW + 0.06),
            0.03,
            0.40,
            elevFn,
          );
          root.add(new THREE.Mesh(curbGeo, curbStripeMat));

          const railGeo = createGuardrailRibbonGeometry(
            roadPts,
            side * (roadHalfW + 0.44),
            0.40,
            1.12,
            elevFn,
          );
          root.add(new THREE.Mesh(railGeo, metalRailMat));

          const trimGeo = createGuardrailRibbonGeometry(
            roadPts,
            side * (roadHalfW + 0.18),
            0.72,
            0.90,
            elevFn,
          );
          root.add(new THREE.Mesh(trimGeo, biomeTrimMats[edgeBiome]));
        }

        // --- ADVENTUROUS ZONE ARCHITECTURE: INDUSTRIAL PIPE BRIDGES, URBAN SKYBRIDGES, CAMPUS & CANYON ARCHES! ---
        if (!edge.isBridge && !edge.isEscapeBridge && edge.zoneType !== 'standard') {
          const zonePts = trimPolylineByDistance(
            edge.points,
            Math.max(throats.start + 24, 34),
            Math.max(throats.end + 24, 34),
          );
          if (zonePts.length >= 2) {
            const zFrames = computeMiterFrames(zonePts);
            const spanStep =
              edge.zoneType === 'industrial'
                ? 92
                : edge.zoneType === 'urban_skybridge'
                  ? 112
                  : edge.zoneType === 'historic_campus'
                    ? 105
                    : 132;
            let zAcc = spanStep * 0.6;
            let spanIdx = 0;

            for (let i = 1; i < zonePts.length - 1; i++) {
              const pt = zonePts[i];
              const prev = zonePts[i - 1];
              zAcc += Math.hypot(pt.x - prev.x, pt.z - prev.z);
              if (zAcc < spanStep) continue;
              zAcc = 0;
              spanIdx++;
              const fr = zFrames[i];
              const rotY = Math.atan2(fr.tx, fr.tz);

              // Verify both left and right support piers clear any neighboring road & railway cleanly!
              const pierOff =
                edge.zoneType === 'canyon_arch' ? roadHalfW + 6.2 : roadHalfW + 3.1;
              const lpx = pt.x - fr.rx * pierOff;
              const lpz = pt.z - fr.rz * pierOff;
              const rpx = pt.x + fr.rx * pierOff;
              const rpz = pt.z + fr.rz * pierOff;
              const lProj = projectOntoRoadNetwork(lpx, lpz, true);
              const rProj = projectOntoRoadNetwork(rpx, rpz, true);
              if (
                lProj.dist < getRoadEdgeHalfWidth(lProj.edgeId) + 1.4 ||
                rProj.dist < getRoadEdgeHalfWidth(rProj.edgeId) + 1.4 ||
                getDistanceToRailway(lpx, lpz) < 12 ||
                getDistanceToRailway(rpx, rpz) < 12 ||
                isPointInRockportWater(lpx, lpz) ||
                isPointInRockportWater(rpx, rpz)
              ) {
                continue;
              }

              const archG = new THREE.Group();
              archG.position.set(pt.x, 0, pt.z);
              archG.rotation.y = rotY;
              const fullSpan = pierOff * 2;

              if (edge.zoneType === 'industrial') {
                // Heavy Steel Industrial Pipe Bridge & Overhead Foundry Crane Gantry (10.6m clear headroom!)
                for (const side of [-1, 1]) {
                  const leg = new THREE.Mesh(new THREE.BoxGeometry(2.0, 12.6, 2.2), industrialSteelMat);
                  leg.position.set(side * pierOff, 6.3, 0);
                  const warnBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.4), hazardYellowMat);
                  warnBase.position.set(side * pierOff, 1.0, 0);
                  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), industrialAmberLightMat);
                  lamp.position.set(side * (pierOff - 0.8), 10.2, 0);
                  archG.add(leg, warnBase, lamp);
                }
                const truss = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 2.2, 1.5, 2.4), industrialSteelMat);
                truss.position.set(0, 11.4, 0);
                const yellowRail = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 1.6, 0.42, 2.6), hazardYellowMat);
                yellowRail.position.set(0, 10.65, 0);
                archG.add(truss, yellowRail);

                // Twin gleaming industrial pipelines crossing high above the roadway
                for (const pzOff of [-0.65, 0.65]) {
                  const pipe = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.46, 0.46, fullSpan + 4.0, 10),
                    pzOff < 0 ? industrialPipeMat : industrialRustMat,
                  );
                  pipe.rotation.z = Math.PI / 2;
                  pipe.position.set(0, 12.75, pzOff);
                  archG.add(pipe);
                }

                // Flanking Industrial Refinery Silos, Foundry Halls & Smokestacks (strict clearance check!)
                for (const side of [-1, 1]) {
                  const facOff = roadHalfW + 22 + (spanIdx % 2) * 4;
                  const fx = pt.x + fr.rx * side * facOff;
                  const fz = pt.z + fr.rz * side * facOff;
                  const fProj = projectOntoRoadNetwork(fx, fz, true);
                  if (
                    fProj.dist > getRoadEdgeHalfWidth(fProj.edgeId) + 17 &&
                    getDistanceToRailway(fx, fz) > 22 &&
                    !isPointInRockportWater(fx, fz)
                  ) {
                    const facG = new THREE.Group();
                    facG.position.set(fx, 0, fz);
                    facG.rotation.y = rotY;
                    if ((spanIdx + (side > 0 ? 1 : 0)) % 2 === 0) {
                      // Corrugated steel foundry warehouse + tall twin smokestacks
                      const hall = new THREE.Mesh(new THREE.BoxGeometry(20, 15, 26), industrialSteelMat);
                      hall.position.y = 7.5;
                      const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(20.6, 2.2, 26.6), industrialRustMat);
                      roofRidge.position.y = 15.8;
                      const bayGlow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 10), industrialAmberLightMat);
                      bayGlow.position.set(-side * 10.1, 3.2, 0);
                      facG.add(hall, roofRidge, bayGlow);
                      for (const sz of [-7.5, 7.5]) {
                        const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 38, 10), industrialRustMat);
                        stack.position.set(side * 4.5, 19, sz);
                        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.56, 2.4, 10), hazardYellowMat);
                        band.position.set(side * 4.5, 34, sz);
                        const beacon = new THREE.Mesh(
                          new THREE.SphereGeometry(0.65, 6, 6),
                          new THREE.MeshBasicMaterial({ color: 0xef4444 }),
                        );
                        beacon.position.set(side * 4.5, 38.6, sz);
                        facG.add(stack, band, beacon);
                      }
                    } else {
                      // Twin silver refinery storage tanks + elevated catwalk bridge
                      for (const tz of [-7.2, 7.2]) {
                        const tank = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 16, 14), industrialPipeMat);
                        tank.position.set(0, 8, tz);
                        const dome = new THREE.Mesh(
                          new THREE.SphereGeometry(6.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
                          industrialPipeMat,
                        );
                        dome.position.set(0, 16, tz);
                        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(6.32, 6.32, 1.4, 14), hazardYellowMat);
                        stripe.position.set(0, 11.5, tz);
                        facG.add(tank, dome, stripe);
                      }
                      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 16), industrialSteelMat);
                      catwalk.position.set(0, 16.4, 0);
                      facG.add(catwalk);
                    }
                    root.add(facG);
                  }
                }
              } else if (edge.zoneType === 'urban_skybridge') {
                if (spanIdx % 2 === 1) {
                  // Elevated Downtown Highway Overpass Viaduct arching cleanly above city avenues (11.4m clear!)
                  for (const side of [-1, 1]) {
                    const pierCol = new THREE.Mesh(new THREE.BoxGeometry(2.6, 12.2, 4.2), basementPillarMat);
                    pierCol.position.set(side * (pierOff + 0.35), 6.1, 0);
                    const capBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 10.6), basementRoofSlabMat);
                    capBeam.position.set(side * (pierOff + 0.35), 11.4, 0);
                    const pierNeon = new THREE.Mesh(new THREE.BoxGeometry(0.35, 10.2, 0.6), basementCyanStripMat);
                    pierNeon.position.set(side * (pierOff - 1.0), 5.6, 0);
                    archG.add(pierCol, capBeam, pierNeon);
                  }
                  const viaductDeck = new THREE.Mesh(
                    new THREE.BoxGeometry(fullSpan + 22, 1.45, 11.4),
                    tunnelOverpassMat,
                  );
                  viaductDeck.position.set(0, 12.2, 0);
                  const viaductMedian = new THREE.Mesh(
                    new THREE.BoxGeometry(fullSpan + 20, 0.85, 0.65),
                    jerseyConcreteMat,
                  );
                  viaductMedian.position.set(0, 13.35, 0);
                  for (const zSide of [-1, 1]) {
                    const wall = new THREE.Mesh(
                      new THREE.BoxGeometry(fullSpan + 22, 1.2, 0.45),
                      basementPillarMat,
                    );
                    wall.position.set(0, 13.45, zSide * 5.45);
                    const neonRibbon = new THREE.Mesh(
                      new THREE.BoxGeometry(fullSpan + 16, 0.34, 0.52),
                      zSide < 0 ? basementCyanStripMat : biomeTrimMats.camden,
                    );
                    neonRibbon.position.set(0, 11.95, zSide * 5.52);
                    archG.add(wall, neonRibbon);
                  }
                  // Overhead highway light poles atop the elevated viaduct
                  for (const lx of [-fullSpan * 0.35, 0, fullSpan * 0.35]) {
                    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), industrialSteelMat);
                    pole.position.set(lx, 16.0, 0);
                    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.55), basementFluorescentMat);
                    bulb.position.set(lx, 19.0, 0);
                    archG.add(pole, bulb);
                  }
                  archG.add(viaductDeck, viaductMedian);
                } else {
                  // Sleek Elevated Glass & Neon Pedestrian Skybridge Connecting Downtown Skyscrapers (12.2m clear!)
                  for (const side of [-1, 1]) {
                    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 15.8, 4.6), basementRoofSlabMat);
                    pier.position.set(side * pierOff, 7.9, 0);
                    const accent = new THREE.Mesh(
                      new THREE.BoxGeometry(0.4, 14.5, 4.8),
                      spanIdx % 2 === 0 ? basementCyanStripMat : biomeTrimMats.camden,
                    );
                    accent.position.set(side * (pierOff - 1.25), 7.6, 0);
                    archG.add(pier, accent);
                  }
                  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 2.4, 0.9, 5.4), basementRoofSlabMat);
                  floorSlab.position.set(0, 12.2, 0);
                  const glassTube = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 1.8, 3.6, 4.8), skybridgeGlassMat);
                  glassTube.position.set(0, 14.4, 0);
                  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 2.8, 0.85, 5.6), basementRoofSlabMat);
                  roofCap.position.set(0, 16.5, 0);
                  const underNeon = new THREE.Mesh(
                    new THREE.BoxGeometry(fullSpan - 1.5, 0.35, 0.7),
                    spanIdx % 2 === 0 ? basementCyanStripMat : biomeTrimMats.camden,
                  );
                  underNeon.position.set(0, 11.65, 0);
                  archG.add(floorSlab, glassTube, roofCap, underNeon);
                }
              } else if (edge.zoneType === 'historic_campus') {
                // Warm Rosewood Red-Brick & Limestone University Archway (10.8m clear headroom!)
                for (const side of [-1, 1]) {
                  const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 12.4, 3.2), campusBrickMat);
                  col.position.set(side * pierOff, 6.2, 0);
                  const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 3.8), campusStoneMat);
                  cap.position.set(side * pierOff, 12.6, 0);
                  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 6), industrialAmberLightMat);
                  lantern.position.set(side * (pierOff - 1.4), 9.6, 0);
                  archG.add(col, cap, lantern);
                }
                const lintel = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 3.4, 2.2, 3.0), campusBrickMat);
                lintel.position.set(0, 12.1, 0);
                const cornice = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 4.2, 0.75, 3.6), campusStoneMat);
                cornice.position.set(0, 13.5, 0);
                archG.add(lintel, cornice);
              } else if (edge.zoneType === 'canyon_arch') {
                // Dramatic Natural Red-Sandstone Canyon Rock Arch spanning high above the desert road (13.8m clear!)
                for (const side of [-1, 1]) {
                  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 16.5, 7), mesaMat);
                  pillar.position.set(side * pierOff, 8.0, 0);
                  archG.add(pillar);
                }
                const rockSpan = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 9.5, 4.2, 7.6), mesaCapMat);
                rockSpan.position.set(0, 16.2, 0);
                const rockCrest = new THREE.Mesh(new THREE.BoxGeometry(fullSpan + 4.0, 2.6, 5.4), mesaMat);
                rockCrest.position.set(0, 19.2, 0);
                archG.add(rockSpan, rockCrest);
              }

              root.add(archG);
            }
          }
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

        // Place Boulevard Street Lamps spaced cleanly (~86m apart) along trimmed road section well clear of junctions
        const lampPts = trimPolylineByDistance(edge.points, throats.start + 14, throats.end + 14);
        let lampAcc = 0;
        for (let i = 1; i < lampPts.length - 1; i++) {
          const p = lampPts[i];
          const prev = lampPts[i - 1];
          const next = lampPts[i + 1];
          lampAcc += Math.hypot(p.x - prev.x, p.z - prev.z);
          if (lampAcc < 86) continue;
          lampAcc = 0;

          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          const side = i % 2 === 0 ? 1 : -1;
          const lx = p.x + -tz * side * (roadHalfW + 2.45);
          const lz = p.z + tx * side * (roadHalfW + 2.45);
          const lampProj = projectOntoRoadNetwork(lx, lz, true);
          if (
            lampProj.dist > getRoadEdgeHalfWidth(lampProj.edgeId) + 0.95 &&
            getDistanceToRailway(lx, lz) > 11.5 &&
            !isPointInRockportWater(lx, lz)
          ) {
            const ly = elevFn ? elevFn(p.x, p.z) : 0;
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

    // Overhead Highway Gantry Signs on major non-covered, non-industrial highways (sized to exact roadHalfW!)
    if (
      edge.isHighway &&
      !edge.isEscapeBridge &&
      !isCovered &&
      edge.zoneType === 'standard' &&
      edge.points.length >= 6
    ) {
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
        halfW: roadHalfW,
        top: toN.areaName.toUpperCase(),
        bottom: `${fromN.areaName.toUpperCase()}  ·  EXPRESSWAY`,
        biome: edgeBiome,
      });
    }

    // Roadside billboard sites (strictly outside exact roadHalfW, railway & water!)
    if (!edge.isEscapeBridge && !isCovered && !edge.isBridge && edge.points.length >= 6) {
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
      const bx = p.x + -tz * side * (roadHalfW + 9.5);
      const bz = p.z + tx * side * (roadHalfW + 9.5);
      const bbProj = projectOntoRoadNetwork(bx, bz, true);
      if (
        bbProj.dist > getRoadEdgeHalfWidth(bbProj.edgeId) + 6.5 &&
        getDistanceToRailway(bx, bz) > 16 &&
        !isPointInRockportWater(bx, bz)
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
      const tlBaseY = getRockportGroundHeight(tl.x, tl.z);
      dummy.position.set(tl.x, tlBaseY + 11.15, tl.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, tl.yaw, 0);
      dummy.updateMatrix();
      tLightInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(tl.warm ? 0xffb347 : 0xffd180);
      tLightInst.setColorAt(i, tempColor);
    }
    tLightInst.instanceMatrix.needsUpdate = true;
    if (tLightInst.instanceColor) tLightInst.instanceColor.needsUpdate = true;
    tLightInst.computeBoundingSphere();
    tLightInst.frustumCulled = false;
    root.add(tLightInst);
  }

  // Instanced Hanging Fluorescent Tube Fixtures inside Underground Building Basements (twin strips!)
  if (basementLightPositions.length > 0) {
    const bLightInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(5.8, 0.24, 1.4),
      basementFluorescentMat,
      basementLightPositions.length * 2,
    );
    let bIdx = 0;
    for (let i = 0; i < basementLightPositions.length; i++) {
      const bl = basementLightPositions[i];
      const blBaseY = getRockportGroundHeight(bl.x, bl.z);
      const rx = Math.cos(bl.yaw);
      const rz = -Math.sin(bl.yaw);
      for (const side of [-1, 1]) {
        const lat = side * Math.max(3.5, bl.halfW * 0.42);
        dummy.position.set(bl.x + rx * lat, blBaseY + 10.22, bl.z + rz * lat);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, bl.yaw, 0);
        dummy.updateMatrix();
        bLightInst.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    bLightInst.instanceMatrix.needsUpdate = true;
    bLightInst.computeBoundingSphere();
    bLightInst.frustumCulled = false;
    root.add(bLightInst);
  }

  // Seamless charcoal junction asphalt material (matches roadMat MeshPhysicalMaterial clearcoat!)
  const interTex = getIntersectionTexture(maxAniso).clone();
  interTex.needsUpdate = true;
  interTex.wrapS = THREE.RepeatWrapping;
  interTex.wrapT = THREE.RepeatWrapping;
  const interMat = new THREE.MeshPhysicalMaterial({
    map: interTex,
    roughness: 0.34,
    metalness: 0.24,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    envMapIntensity: 1.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sigPedestalGeo = new THREE.CylinderGeometry(0.46, 0.58, 1.35, 8);
  const sigPoleGeo = new THREE.CylinderGeometry(0.22, 0.31, 9.5, 8);
  const sigCapGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 8);
  const sigBraceGeo = new THREE.BoxGeometry(2.6, 0.18, 0.18);
  const sigBackplateGeo = new THREE.BoxGeometry(1.36, 3.22, 0.12);
  const sigBackplateBorderGeo = new THREE.BoxGeometry(1.46, 3.32, 0.08);
  const sigHousingGeo = new THREE.BoxGeometry(0.94, 2.86, 0.56);
  const sigLensGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 14);
  sigLensGeo.rotateX(Math.PI / 2);
  const sigVisorGeo = new THREE.CylinderGeometry(
    0.37,
    0.37,
    0.42,
    12,
    1,
    true,
    -Math.PI * 0.62,
    Math.PI * 1.24,
  );
  sigVisorGeo.rotateX(Math.PI / 2);
  const sigHaloGeo = new THREE.PlaneGeometry(1.85, 1.85);
  const sigSideHousingGeo = new THREE.BoxGeometry(0.68, 2.05, 0.44);
  const sigSideLensGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12);
  sigSideLensGeo.rotateX(Math.PI / 2);
  const stopBarMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  // Soft radial luminous glow texture for vivid Red/Yellow/Green traffic light beacons
  const signalGlowTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.32, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.7, 'rgba(255,255,255,0.14)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  })();

  const sigPedestalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.12 });
  const sigPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
  const sigHousingMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.48, metalness: 0.45 });
  const sigBackplateMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.65, metalness: 0.25 });
  const sigBorderMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const sigVisorMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.55,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });

  const buildSignalHead = (
    redMat: THREE.MeshBasicMaterial,
    yellowMat: THREE.MeshBasicMaterial,
    greenMat: THREE.MeshBasicMaterial,
    redGlowMat: THREE.MeshBasicMaterial,
    yellowGlowMat: THREE.MeshBasicMaterial,
    greenGlowMat: THREE.MeshBasicMaterial,
  ) => {
    const head = new THREE.Group();
    const border = new THREE.Mesh(sigBackplateBorderGeo, sigBorderMat);
    const backplate = new THREE.Mesh(sigBackplateGeo, sigBackplateMat);
    const housing = new THREE.Mesh(sigHousingGeo, sigHousingMat);
    head.add(border, backplate, housing);

    const lampSpecs: Array<{ y: number; mat: THREE.MeshBasicMaterial; glow: THREE.MeshBasicMaterial }> = [
      { y: 0.88, mat: redMat, glow: redGlowMat },
      { y: 0.0, mat: yellowMat, glow: yellowGlowMat },
      { y: -0.88, mat: greenMat, glow: greenGlowMat },
    ];

    // Mount protruding LED lenses, sun visors, and glow halos on BOTH front (+Z) and back (-Z)
    // so oncoming AND cross-intersection views see crystal-clear glowing lights!
    for (const faceDir of [1, -1]) {
      for (const spec of lampSpecs) {
        const lens = new THREE.Mesh(sigLensGeo, spec.mat);
        lens.position.set(0, spec.y, faceDir * 0.31);
        head.add(lens);

        const visor = new THREE.Mesh(sigVisorGeo, sigVisorMat);
        visor.position.set(0, spec.y + 0.04, faceDir * 0.46);
        if (faceDir < 0) visor.rotation.z = Math.PI;
        head.add(visor);

        const halo = new THREE.Mesh(sigHaloGeo, spec.glow);
        halo.position.set(0, spec.y, faceDir * 0.44);
        if (faceDir < 0) halo.rotation.y = Math.PI;
        head.add(halo);
      }
    }
    return head;
  };

  let sigIndex = 0;
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;

    const seams = nodeJunctionSeams.get(node.id) ?? [];
    seams.sort((a, b) => a.angle - b.angle);

    // --- 1. SEAMLESS FILLETED JUNCTION MESHES, CURVED SIDEWALK APRONS & CURVED CORNER CURBS ---
    if (seams.length === 1) {
      // Rounded semicircular cul-de-sac turnaround cap seamlessly stitched to the road throat
      const arm = seams[0];
      const capSteps = 12;
      const capAsphaltRing: RoadPoint[] = [arm.L, arm.R];
      const innerArc: RoadPoint[] = [];
      const outerArc: RoadPoint[] = [];
      const baseAng = Math.atan2(arm.R.z - arm.center.z, arm.R.x - arm.center.x);
      // Sweep 180 deg behind the throat along -outDir
      for (let s = 0; s <= capSteps; s++) {
        const t = s / capSteps;
        const ang = baseAng + t * Math.PI;
        const ax = arm.center.x + Math.cos(ang) * arm.halfW;
        const az = arm.center.z + Math.sin(ang) * arm.halfW;
        const ox = arm.center.x + Math.cos(ang) * (arm.halfW + SIDEWALK_WIDTH);
        const oz = arm.center.z + Math.sin(ang) * (arm.halfW + SIDEWALK_WIDTH);
        innerArc.push({ x: ax, z: az });
        outerArc.push({ x: ox, z: oz });
        if (s > 0 && s < capSteps) capAsphaltRing.push({ x: ax, z: az });
      }
      const capGeo = createFlatPolygonGeometry(capAsphaltRing, ROAD_Y, 0.045, getRockportGroundHeight);
      if (capGeo) {
        const capMesh = new THREE.Mesh(capGeo, interMat);
        capMesh.receiveShadow = true;
        root.add(capMesh);
      }
      const swCap = new THREE.Mesh(
        createCurveQuadStripGeometry(innerArc, outerArc, SIDEWALK_Y, 0.06, getRockportGroundHeight),
        concreteMat,
      );
      swCap.receiveShadow = true;
      root.add(swCap);
      root.add(
        new THREE.Mesh(createCurveWallGeometry(innerArc, 0.02, 0.4, getRockportGroundHeight), curbStripeMat),
      );
    } else if (seams.length === 2 && !node.hasTrafficSignal) {
      // --- 2-WAY CONTINUOUS CURVED ROAD BEND (Unbroken lanes, sidewalks, curbs & guardrails!) ---
      const a0 = seams[0];
      const a1 = seams[1];
      const dot = a0.outDirX * a1.outDirX + a0.outDirZ * a1.outDirZ;
      const sameWidth = Math.abs(a0.halfW - a1.halfW) < 0.15;

      if (sameWidth && dot < 0.65) {
        // Exact C1 tangent-matched Cubic Bezier centerline from a0.center -> a1.center!
        const bendSteps = 14;
        const h0 = Math.max(2.5, a0.throat * 0.62);
        const h1 = Math.max(2.5, a1.throat * 0.62);
        const c0x = a0.center.x - a0.outDirX * h0;
        const c0z = a0.center.z - a0.outDirZ * h0;
        const c1x = a1.center.x - a1.outDirX * h1;
        const c1z = a1.center.z - a1.outDirZ * h1;
        const bendPts: RoadPoint[] = [];
        for (let s = 0; s <= bendSteps; s++) {
          const u = s / bendSteps;
          const omt = 1 - u;
          const omt2 = omt * omt;
          const u2 = u * u;
          bendPts.push({
            x:
              omt2 * omt * a0.center.x +
              3 * omt2 * u * c0x +
              3 * omt * u2 * c1x +
              u2 * u * a1.center.x,
            z:
              omt2 * omt * a0.center.z +
              3 * omt2 * u * c0z +
              3 * omt * u2 * c1z +
              u2 * u * a1.center.z,
          });
        }
        const bendHalfW = a0.halfW;
        const bendBiome = a0.biome;
        const bendRoad = new THREE.Mesh(
          createRoadRibbonGeometry(bendPts, bendHalfW, ROAD_Y, 0.042, getRockportGroundHeight),
          roadMat,
        );
        bendRoad.receiveShadow = true;
        root.add(bendRoad);

        const bendSwL = new THREE.Mesh(
          createOffsetStripGeometry(
            bendPts,
            -(bendHalfW + SIDEWALK_WIDTH),
            -bendHalfW,
            SIDEWALK_Y,
            0.06,
            getRockportGroundHeight,
          ),
          concreteMat,
        );
        const bendSwR = new THREE.Mesh(
          createOffsetStripGeometry(
            bendPts,
            bendHalfW,
            bendHalfW + SIDEWALK_WIDTH,
            SIDEWALK_Y,
            0.06,
            getRockportGroundHeight,
          ),
          concreteMat,
        );
        bendSwL.receiveShadow = true;
        bendSwR.receiveShadow = true;
        root.add(bendSwL, bendSwR);

        if (!a0.isTunnel && !a1.isTunnel) {
          for (const side of [-1, 1]) {
            root.add(
              new THREE.Mesh(
                createGuardrailRibbonGeometry(
                  bendPts,
                  side * (bendHalfW + 0.06),
                  0.02,
                  0.4,
                  getRockportGroundHeight,
                ),
                curbStripeMat,
              ),
            );
            root.add(
              new THREE.Mesh(
                createGuardrailRibbonGeometry(
                  bendPts,
                  side * (bendHalfW + 0.44),
                  0.4,
                  1.12,
                  getRockportGroundHeight,
                ),
                metalRailMat,
              ),
            );
            root.add(
              new THREE.Mesh(
                createGuardrailRibbonGeometry(
                  bendPts,
                  side * (bendHalfW + 0.18),
                  0.72,
                  0.9,
                  getRockportGroundHeight,
                ),
                biomeTrimMats[bendBiome],
              ),
            );
          }
        }
      } else {
        // Fallback to seamless Earcut filleted polygon if widths differ or hairpin bend
        const FILLET_STEPS = 8;
        const ring: RoadPoint[] = [];
        const nodeBiome = getBiomeAt(node.x, node.z);
        for (let k = 0; k < seams.length; k++) {
          const cur = seams[k];
          const nxt = seams[(k + 1) % seams.length];
          ring.push(cur.L, cur.center, cur.R);

          const p0 = cur.R;
          const p2 = nxt.L;
          const d0x = -cur.outDirX;
          const d0z = -cur.outDirZ;
          const d2x = -nxt.outDirX;
          const d2z = -nxt.outDirZ;
          const det = d0z * d2x - d0x * d2z;
          let qx = (p0.x + p2.x) * 0.5;
          let qz = (p0.z + p2.z) * 0.5;
          if (Math.abs(det) > 0.14) {
            const dx = p2.x - p0.x;
            const dz = p2.z - p0.z;
            const s = (dx * -d2z - dz * -d2x) / det;
            const t = (d0x * dz - d0z * dx) / det;
            if (s > 0.2 && t > 0.2) {
              const sC = Math.min(s, cur.throat * 1.25);
              const tC = Math.min(t, nxt.throat * 1.25);
              qx = 0.5 * (p0.x + d0x * sC + p2.x + d2x * tC);
              qz = 0.5 * (p0.z + d0z * sC + p2.z + d2z * tC);
            }
          }
          const innerArc: RoadPoint[] = [];
          const outerArc: RoadPoint[] = [];
          for (let i = 0; i <= FILLET_STEPS; i++) {
            const u = i / FILLET_STEPS;
            const omt = 1 - u;
            const ax = omt * omt * p0.x + 2 * omt * u * qx + u * u * p2.x;
            const az = omt * omt * p0.z + 2 * omt * u * qz + u * u * p2.z;
            innerArc.push({ x: ax, z: az });
            if (i > 0 && i < FILLET_STEPS) ring.push({ x: ax, z: az });
            if (i === 0) {
              outerArc.push(cur.Rsw);
            } else if (i === FILLET_STEPS) {
              outerArc.push(nxt.Lsw);
            } else {
              // Exact outward normal to quadratic Bezier B'(u) = 2(1-u)(Q-P0) + 2u(P2-Q)
              const btx = 2 * omt * (qx - p0.x) + 2 * u * (p2.x - qx);
              const btz = 2 * omt * (qz - p0.z) + 2 * u * (p2.z - qz);
              const btl = Math.hypot(btx, btz) || 1;
              // (btz, -btx) points strictly OUTWARD away from the junction asphalt toward the outer sidewalk
              const onx = btz / btl;
              const onz = -btx / btl;
              outerArc.push({ x: ax + onx * SIDEWALK_WIDTH, z: az + onz * SIDEWALK_WIDTH });
            }
          }
          const swMesh = new THREE.Mesh(
            createCurveQuadStripGeometry(innerArc, outerArc, SIDEWALK_Y, 0.06, getRockportGroundHeight),
            concreteMat,
          );
          swMesh.receiveShadow = true;
          root.add(swMesh);
          if (!cur.isTunnel && !nxt.isTunnel) {
            root.add(
              new THREE.Mesh(
                createCurveWallGeometry(innerArc, 0.03, 0.38, getRockportGroundHeight),
                curbStripeMat,
              ),
            );
            const railArc = innerArc.map((pt, idx) => {
              const ot = outerArc[idx];
              const vx = ot.x - pt.x;
              const vz = ot.z - pt.z;
              const vl = Math.hypot(vx, vz) || 1;
              return { x: pt.x + (vx / vl) * 0.44, z: pt.z + (vz / vl) * 0.44 };
            });
            const trimArc = innerArc.map((pt, idx) => {
              const ot = outerArc[idx];
              const vx = ot.x - pt.x;
              const vz = ot.z - pt.z;
              const vl = Math.hypot(vx, vz) || 1;
              return { x: pt.x + (vx / vl) * 0.2, z: pt.z + (vz / vl) * 0.2 };
            });
            root.add(
              new THREE.Mesh(createCurveWallGeometry(railArc, 0.38, 1.08, getRockportGroundHeight), metalRailMat),
            );
            root.add(
              new THREE.Mesh(
                createCurveWallGeometry(trimArc, 0.72, 0.88, getRockportGroundHeight),
                biomeTrimMats[nodeBiome],
              ),
            );
          }
        }
        const jGeo = createFlatPolygonGeometry(ring, ROAD_Y, 0.045, getRockportGroundHeight);
        if (jGeo) {
          const jMesh = new THREE.Mesh(jGeo, interMat);
          jMesh.receiveShadow = true;
          root.add(jMesh);
        }
      }
    } else if (seams.length >= 2) {
      // --- 3+/4+/5-WAY (OR SIGNALIZED) SEAMLESS FILLETED JUNCTION POLYGON + CURVED SIDEWALK CORNERS ---
      const FILLET_STEPS = 8;
      const ring: RoadPoint[] = [];
      const nodeBiome = getBiomeAt(node.x, node.z);

      for (let k = 0; k < seams.length; k++) {
        const cur = seams[k];
        const nxt = seams[(k + 1) % seams.length];
        ring.push(cur.L, cur.center, cur.R);

        const sweep = (nxt.angle - cur.angle + Math.PI * 2) % (Math.PI * 2);
        const p0 = cur.R;
        const p2 = nxt.L;
        const d0x = -cur.outDirX;
        const d0z = -cur.outDirZ;
        const d2x = -nxt.outDirX;
        const d2z = -nxt.outDirZ;
        const det = d0z * d2x - d0x * d2z;

        let qx = (p0.x + p2.x) * 0.5;
        let qz = (p0.z + p2.z) * 0.5;
        if (Math.abs(det) > 0.14 && (sweep < Math.PI * 0.92 || sweep > Math.PI * 1.08)) {
          const dx = p2.x - p0.x;
          const dz = p2.z - p0.z;
          const s = (dx * -d2z - dz * -d2x) / det;
          const t = (d0x * dz - d0z * dx) / det;
          if (s > 0.2 && t > 0.2) {
            const maxS = sweep > Math.PI ? cur.throat * 1.35 + cur.halfW : cur.throat * 0.96;
            const maxT = sweep > Math.PI ? nxt.throat * 1.35 + nxt.halfW : nxt.throat * 0.96;
            const sC = Math.min(s, maxS);
            const tC = Math.min(t, maxT);
            qx = 0.5 * (p0.x + d0x * sC + p2.x + d2x * tC);
            qz = 0.5 * (p0.z + d0z * sC + p2.z + d2z * tC);
          }
        }

        const innerArc: RoadPoint[] = [];
        const outerArc: RoadPoint[] = [];
        for (let i = 0; i <= FILLET_STEPS; i++) {
          const u = i / FILLET_STEPS;
          const omt = 1 - u;
          const ax = omt * omt * p0.x + 2 * omt * u * qx + u * u * p2.x;
          const az = omt * omt * p0.z + 2 * omt * u * qz + u * u * p2.z;
          innerArc.push({ x: ax, z: az });
          if (i > 0 && i < FILLET_STEPS) ring.push({ x: ax, z: az });

          if (i === 0) {
            outerArc.push(cur.Rsw);
          } else if (i === FILLET_STEPS) {
            outerArc.push(nxt.Lsw);
          } else {
            const btx = 2 * omt * (qx - p0.x) + 2 * u * (p2.x - qx);
            const btz = 2 * omt * (qz - p0.z) + 2 * u * (p2.z - qz);
            const btl = Math.hypot(btx, btz) || 1;
            const onx = btz / btl;
            const onz = -btx / btl;
            outerArc.push({ x: ax + onx * SIDEWALK_WIDTH, z: az + onz * SIDEWALK_WIDTH });
          }
        }

        // Seamless curved sidewalk apron connecting right sidewalk of arm k to left sidewalk of arm k+1
        const swMesh = new THREE.Mesh(
          createCurveQuadStripGeometry(innerArc, outerArc, SIDEWALK_Y, 0.06, getRockportGroundHeight),
          concreteMat,
        );
        swMesh.receiveShadow = true;
        root.add(swMesh);

        // Seamless curved corner curb & low corner guardrail accent around the junction fillet!
        if (!cur.isTunnel && !nxt.isTunnel) {
          root.add(
            new THREE.Mesh(createCurveWallGeometry(innerArc, 0.03, 0.38, getRockportGroundHeight), curbStripeMat),
          );
          const railArc = innerArc.map((pt, idx) => {
            const ot = outerArc[idx];
            const vx = ot.x - pt.x;
            const vz = ot.z - pt.z;
            const vl = Math.hypot(vx, vz) || 1;
            return { x: pt.x + (vx / vl) * 0.44, z: pt.z + (vz / vl) * 0.44 };
          });
          const trimArc = innerArc.map((pt, idx) => {
            const ot = outerArc[idx];
            const vx = ot.x - pt.x;
            const vz = ot.z - pt.z;
            const vl = Math.hypot(vx, vz) || 1;
            return { x: pt.x + (vx / vl) * 0.2, z: pt.z + (vz / vl) * 0.2 };
          });
          root.add(
            new THREE.Mesh(createCurveWallGeometry(railArc, 0.38, 1.08, getRockportGroundHeight), metalRailMat),
          );
          root.add(
            new THREE.Mesh(
              createCurveWallGeometry(trimArc, 0.72, 0.88, getRockportGroundHeight),
              biomeTrimMats[nodeBiome],
            ),
          );
        }
      }

      const jGeo = createFlatPolygonGeometry(ring, ROAD_Y, 0.045, getRockportGroundHeight);
      if (jGeo) {
        const jMesh = new THREE.Mesh(jGeo, interMat);
        jMesh.receiveShadow = true;
        root.add(jMesh);
      }
    }

    // --- 2. REAL-WORLD WORKING 3D TRAFFIC SIGNALS & CROSSWALKS ALIGNED TO EXACT JUNCTION THROATS ---
    if (node.hasTrafficSignal) {
      const initPhase = sigIndex % 3;
      const initState: TrafficSignal['state'] =
        initPhase === 0 ? 'green' : initPhase === 1 ? 'red' : 'yellow';

      const redMat = new THREE.MeshBasicMaterial({
        color: initState === 'red' ? 0xff2438 : 0x380c12,
      });
      const yellowMat = new THREE.MeshBasicMaterial({
        color: initState === 'yellow' ? 0xffd000 : 0x3b2f08,
      });
      const greenMat = new THREE.MeshBasicMaterial({
        color: initState === 'green' ? 0x16f56b : 0x0a2e18,
      });

      const redGlowMat = new THREE.MeshBasicMaterial({
        map: signalGlowTex,
        color: 0xff2a3c,
        transparent: true,
        opacity: initState === 'red' ? 0.92 : 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const yellowGlowMat = new THREE.MeshBasicMaterial({
        map: signalGlowTex,
        color: 0xffd000,
        transparent: true,
        opacity: initState === 'yellow' ? 0.88 : 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const greenGlowMat = new THREE.MeshBasicMaterial({
        map: signalGlowTex,
        color: 0x16f56b,
        transparent: true,
        opacity: initState === 'green' ? 0.88 : 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const sigGroup = new THREE.Group();
      sigGroup.position.set(node.x, getRockportGroundHeight(node.x, node.z), node.z);

      const activeArms = seams.filter((s) => !s.isBridge && !s.isTunnel).slice(0, 4);
      for (const app of activeArms) {
        const rightX = -app.outDirZ;
        const rightZ = app.outDirX;
        let poleX = app.center.x + app.outDirX * 2.4 + rightX * (app.halfW + 2.3);
        let poleZ = app.center.z + app.outDirZ * 2.4 + rightZ * (app.halfW + 2.3);

        // Ensure pole base clears any acute intersecting road asphalt cleanly
        const poleCheck = projectOntoRoadNetwork(poleX, poleZ, true);
        if (poleCheck.dist < getRoadEdgeHalfWidth(poleCheck.edgeId) + 0.9) {
          poleX += app.outDirX * 4.2 + rightX * 0.6;
          poleZ += app.outDirZ * 4.2 + rightZ * 0.6;
        }

        const cornerG = new THREE.Group();
        cornerG.position.set(poleX - node.x, 0, poleZ - node.z);
        cornerG.rotation.y = Math.atan2(app.outDirX, app.outDirZ);

        const armLen = app.halfW + 3.8;
        const pedestal = new THREE.Mesh(sigPedestalGeo, sigPedestalMat);
        pedestal.position.y = 0.36;
        const pole = new THREE.Mesh(sigPoleGeo, sigPoleMat);
        pole.position.y = 4.75;
        const cap = new THREE.Mesh(sigCapGeo, sigPoleMat);
        cap.position.y = 9.58;

        const armGeo = new THREE.BoxGeometry(armLen, 0.34, 0.34);
        const arm = new THREE.Mesh(armGeo, sigPoleMat);
        arm.position.set(armLen * 0.5, 9.05, 0);

        const brace = new THREE.Mesh(sigBraceGeo, sigPoleMat);
        brace.position.set(1.25, 8.2, 0);
        brace.rotation.z = 0.58;

        const outerHead = buildSignalHead(
          redMat,
          yellowMat,
          greenMat,
          redGlowMat,
          yellowGlowMat,
          greenGlowMat,
        );
        outerHead.position.set(armLen * 0.52, 7.65, 0);

        const innerHead = buildSignalHead(
          redMat,
          yellowMat,
          greenMat,
          redGlowMat,
          yellowGlowMat,
          greenGlowMat,
        );
        innerHead.position.set(armLen - 0.85, 7.65, 0);

        const sideHead = new THREE.Group();
        sideHead.position.set(0.62, 4.65, 0);
        const sideBox = new THREE.Mesh(sigSideHousingGeo, sigHousingMat);
        sideHead.add(sideBox);
        for (const faceDir of [1, -1]) {
          const sR = new THREE.Mesh(sigSideLensGeo, redMat);
          sR.position.set(0, 0.62, faceDir * 0.24);
          const sY = new THREE.Mesh(sigSideLensGeo, yellowMat);
          sY.position.set(0, 0.0, faceDir * 0.24);
          const sG = new THREE.Mesh(sigSideLensGeo, greenMat);
          sG.position.set(0, -0.62, faceDir * 0.24);
          sideHead.add(sR, sY, sG);
        }

        cornerG.add(pedestal, pole, cap, arm, brace, outerHead, innerHead, sideHead);
        sigGroup.add(cornerG);

        // Crisp painted white asphalt stop-bar & zebra crosswalk aligned directly to the exact road throat!
        const stopGroup = new THREE.Group();
        stopGroup.position.set(
          app.center.x - node.x + app.outDirX * 1.4,
          0.062,
          app.center.z - node.z + app.outDirZ * 1.4,
        );
        stopGroup.rotation.y = Math.atan2(app.outDirX, app.outDirZ);
        const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(app.halfW * 1.82, 0.9), stopBarMat);
        stopLine.rotation.x = -Math.PI / 2;
        stopLine.position.set(0, 0, 2.8);
        stopGroup.add(stopLine);

        const stripeCount = 6;
        for (let si = 0; si < stripeCount; si++) {
          const sx = -app.halfW * 0.82 + (si / (stripeCount - 1)) * (app.halfW * 1.64);
          const cw = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.2), stopBarMat);
          cw.rotation.x = -Math.PI / 2;
          cw.position.set(sx, 0, 0);
          stopGroup.add(cw);
        }
        sigGroup.add(stopGroup);
      }

      root.add(sigGroup);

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
        redGlowMat,
        yellowGlowMat,
        greenGlowMat,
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

    const gHalfW = gs.halfW;
    const gFullW = gHalfW * 2;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.05, 11.8, 1.05), bridgeSteelMat);
      post.position.set(side * (gHalfW + 2.8), 5.9, 0);
      gGroup.add(post);

      // Vertical retro neon tube accent seated cleanly outside guardrail (zero roadway clipping!)
      const pillarNeon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.6, 1.25), archNeonMat);
      pillarNeon.position.set(side * (gHalfW + 1.55), 5.6, 0);
      gGroup.add(pillarNeon);
    }
    const crossTruss = new THREE.Mesh(new THREE.BoxGeometry(gFullW + 5.6, 0.9, 0.9), bridgeSteelMat);
    crossTruss.position.set(0, 11.2, 0);
    const crossNeon = new THREE.Mesh(new THREE.BoxGeometry(gFullW + 4.4, 0.34, 1.05), archNeonMat);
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
        new THREE.TorusGeometry(gHalfW + 2.0, 0.34, 6, 20, Math.PI),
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

  // LANDMARK A: FAIRHAVEN HILLSIDE CLOCKTOWER
  {
    const pt = LANDMARK_BY_ID.rosewood_clocktower;
    const tower = new THREE.Group();
    tower.position.set(pt.x, getRockportGroundHeight(pt.x, pt.z) - 0.8, pt.z);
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

  // LANDMARK B: FAIRHAVEN BOWL STADIUM
  {
    const pt = LANDMARK_BY_ID.rosewood_stadium;
    const stad = new THREE.Group();
    stad.position.set(pt.x, getRockportGroundHeight(pt.x, pt.z) - 1.2, pt.z);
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

  // LANDMARK C: COASTAL LIGHTHOUSE WITH LIVE ROTATING BEAM
  {
    const pt = LANDMARK_BY_ID.graypoint_lighthouse;
    const lhY = getRockportGroundHeight(pt.x, pt.z) - 0.6;
    const lh = new THREE.Group();
    lh.position.set(pt.x, lhY, pt.z);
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

    lighthouseBeam.position.set(pt.x, lhY + 96, pt.z);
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
      const cProj = projectOntoRoadNetwork(pt.x, pt.z, true);
      if (cProj.dist < getRoadEdgeHalfWidth(cProj.edgeId) + 26) continue;
      const crane = new THREE.Group();
      crane.position.set(pt.x, getRockportGroundHeight(pt.x, pt.z) - 0.4, pt.z);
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
      const ctProj = projectOntoRoadNetwork(pt.x, pt.z, true);
      if (ctProj.dist < getRoadEdgeHalfWidth(ctProj.edgeId) + 18 || isPointInRockportWater(pt.x, pt.z)) continue;
      const ctGroundY = getRockportGroundHeight(pt.x, pt.z);
      const stackH = 1 + (i % 3);
      for (let s = 0; s < stackH; s++) {
        const box = new THREE.Mesh(cBoxGeo, containerMats[(i + s) % containerMats.length]);
        box.position.set(pt.x, ctGroundY + 2.4 + s * 4.9, pt.z);
        box.rotation.y = (i % 2) * (Math.PI / 2);
        root.add(box);
      }
    }

    // Moored Deep-Water Cargo Container Ships & Harbor Quay Piers at Point Camden Shipping Docks!
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.45 });
    const redBootMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.58, metalness: 0.35 });
    const bridgeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
    const shipSites: Array<[number, number, number]> = [
      [0.892, 0.705, -0.22],
      [0.905, 0.795, 0.14],
    ];
    for (let si = 0; si < shipSites.length; si++) {
      const [su, sv, sRot] = shipSites[si];
      const sp = uvToWorld(su, sv);
      const sProj = projectOntoRoadNetwork(sp.x, sp.z, true);
      if (sProj.dist < getRoadEdgeHalfWidth(sProj.edgeId) + 46) continue;
      const ship = new THREE.Group();
      ship.position.set(sp.x, -1.8, sp.z);
      ship.rotation.y = sRot;

      const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(28, 6.5, 118), redBootMat);
      lowerHull.position.y = 1.8;
      const upperHull = new THREE.Mesh(new THREE.BoxGeometry(29.2, 8.2, 122), hullMat);
      upperHull.position.y = 8.4;
      const bowCone = new THREE.Mesh(new THREE.ConeGeometry(16, 26, 4), hullMat);
      bowCone.rotation.x = Math.PI / 2;
      bowCone.rotation.y = Math.PI / 4;
      bowCone.scale.set(1.25, 0.55, 1);
      bowCone.position.set(0, 7.6, 72);
      const bridgeBlock = new THREE.Mesh(new THREE.BoxGeometry(24, 24, 18), bridgeWhiteMat);
      bridgeBlock.position.set(0, 23, -44);
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 11, 10), redBootMat);
      funnel.position.set(0, 38, -46);
      const navBeacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      );
      navBeacon.position.set(0, 44.2, -46);
      ship.add(lowerHull, upperHull, bowCone, bridgeBlock, funnel, navBeacon);

      // Stacked shipping containers filling the cargo deck
      for (let row = 0; row < 4; row++) {
        for (let col = -1; col <= 1; col++) {
          const tiers = 2 + ((row + col + si) & 1);
          for (let t = 0; t < tiers; t++) {
            const c = new THREE.Mesh(cBoxGeo, containerMats[(row * 3 + col + t + 6) % containerMats.length]);
            c.rotation.y = Math.PI / 2;
            c.position.set(col * 7.4, 14.8 + t * 4.9, -20 + row * 19);
            ship.add(c);
          }
        }
      }
      root.add(ship);
    }
  }

  // LANDMARK E: DOWNTOWN FAIRHAVEN ARENA DOME & 245m NEON FINANCIAL SPIRE!
  {
    const aPt = LANDMARK_BY_ID.rockport_arena;
    const aProj = projectOntoRoadNetwork(aPt.x, aPt.z, true);
    if (aProj.dist > getRoadEdgeHalfWidth(aProj.edgeId) + 28) {
      const arena = new THREE.Group();
      arena.position.set(aPt.x, getRockportGroundHeight(aPt.x, aPt.z) - 1.2, aPt.z);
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
    const sProj = projectOntoRoadNetwork(sPt.x, sPt.z, true);
    if (sProj.dist > getRoadEdgeHalfWidth(sProj.edgeId) + 32) {
      const spire = new THREE.Group();
      spire.position.set(sPt.x, getRockportGroundHeight(sPt.x, sPt.z) - 1.5, sPt.z);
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
  const placedBuildings: Array<{ x: number; z: number; r: number }> = [
    ...FAIRHAVEN_SAFEHOUSES.map((s) => ({ x: s.x, z: s.z, r: 24 })),
    ...FAIRHAVEN_HIDING_SHEDS.map((s) => ({ x: s.x, z: s.z, r: 20 })),
  ];
  let plotSeed = 23;
  let buildingCount = 0;

  for (const edge of EDGE_POLYLINES) {
    if (edge.isBridge || edge.isEscapeBridge || edge.isTunnel || edge.zoneType === 'basement' || edge.points.length < 4) continue;
    const edgeHalfW = getRoadEdgeHalfWidth(edge.id);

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

      // Roadside trees & foliage clusters spaced cleanly outside exact highway/road curbs, railway, and water!
      if (treeAcc >= 52 && edge.zoneType !== 'industrial') {
        treeAcc = 0;
        const curEdgeHalfW = edgeHalfW;
        for (const side of [-1, 1]) {
          plotSeed++;
          const r1 = seededRand(plotSeed * 11);
          const r2 = seededRand(plotSeed * 17);
          const fx = p.x + rx * side * (curEdgeHalfW + 8.6 + r1 * 7.2);
          const fz = p.z + rz * side * (curEdgeHalfW + 8.6 + r1 * 7.2);
          if (isPointInRockportWater(fx, fz)) continue;
          const roadProj = projectOntoRoadNetwork(fx, fz, true);
          if (roadProj.dist < getRoadEdgeHalfWidth(roadProj.edgeId) + 7.2) continue;
          if (getDistanceToRailway(fx, fz) < 15.5) continue;
          if (Math.hypot(fx - RAILWAY_STATION_POS.x, fz - RAILWAY_STATION_POS.z) < 68) continue;

          const biome = getBiomeAt(fx, fz);
          if (biome === 'rosewood') {
            // Lush countryside mix of oak/autumn broadleaf trees & tall layered pines
            if (plotSeed % 3 === 0) {
              pineTrees.push({ x: fx, z: fz, scale: 0.95 + r2 * 0.55 });
            } else {
              autumnTrees.push({
                x: fx,
                z: fz,
                scale: 0.95 + r2 * 0.52,
                color: villageFoliageColors[plotSeed % villageFoliageColors.length],
              });
            }
          } else if (biome === 'graypoint') {
            if (plotSeed % 2 === 0) {
              palmTrees.push({ x: fx, z: fz, scale: 0.98 + r2 * 0.34, yaw: r1 * Math.PI * 2 });
            } else {
              pineTrees.push({ x: fx, z: fz, scale: 1.0 + r2 * 0.55 });
            }
          } else {
            // Coastal palms & urban broadleaf trees in Downtown & Point Camden
            if (biome === 'downtown' && plotSeed % 3 === 0) {
              autumnTrees.push({
                x: fx,
                z: fz,
                scale: 0.85 + r2 * 0.35,
                color: plotSeed % 2 === 0 ? 0x2d6a4f : 0x40916c,
              });
            } else {
              palmTrees.push({ x: fx, z: fz, scale: 1.0 + r2 * 0.44, yaw: r1 * Math.PI * 2 });
            }
          }
        }
      }

      // District-Specific Street-Front Buildings (strictly cleared outside exact roadHalfW + awnings/signs!)
      if (bldgAcc >= 96 && buildingCount < 450) {
        bldgAcc = 0;
        for (const side of [-1, 1]) {
          if (buildingCount >= 450) break;
          plotSeed++;
          const r1 = seededRand(plotSeed * 7);
          const r2 = seededRand(plotSeed * 13 + 3);

          const biomePre = getBiomeAt(
            p.x + rx * side * (edgeHalfW + 24),
            p.z + rz * side * (edgeHalfW + 24),
          );
          const isVillageCottage = biomePre === 'rosewood' && edge.zoneType !== 'industrial' && r2 < 0.78;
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

          const distOff = edgeHalfW + 10.5 + bw * 0.5 + r1 * 6.5;
          const px = p.x + rx * side * distOff;
          const pz = p.z + rz * side * distOff;

          if (isPointInRockportWater(px, pz)) continue;
          const uvX = px / WORLD_SIZE + 0.5;
          const uvZ = pz / WORLD_SIZE + 0.5;
          if (uvX > 0.9 || (uvZ > 0.885 && uvX > 0.55)) continue;
          if (uvX > 0.65 && uvX < 0.75 && uvZ > 0.64 && uvZ < 0.86) continue;
          if (uvX < 0.59 && Math.abs(uvZ - 0.585) < 0.035) continue;

          const biome = getBiomeAt(px, pz);
          if (biome === 'camden' && uvX > 0.845) continue; // Keep sandy palm beach open!

          const footprintR = Math.hypot(bw * 0.5, bd * 0.5) + 5.8;
          const bldgRoadProj = projectOntoRoadNetwork(px, pz, true);
          if (bldgRoadProj.dist < getRoadEdgeHalfWidth(bldgRoadProj.edgeId) + footprintR + 2.2) continue;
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
            // --- FAIRHAVEN HILLSIDE MODERN TERRACED RESIDENCE / STUDIO LOFT (Zero Rural Cottages) ---
            const ch = 13.5 + r1 * 12.5;
            const matPool = facadeMats.downtown;
            const modernWallMat = matPool[plotSeed % matPool.length];

            const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 1.8, 2.4, bd + 1.8), plinthMat);
            plinth.position.y = -0.9;
            bGroup.add(plinth);

            const body = new THREE.Mesh(new THREE.BoxGeometry(bw, ch, bd), [
              modernWallMat,
              modernWallMat,
              roofMat,
              roofMat,
              modernWallMat,
              modernWallMat,
            ]);
            body.position.y = ch * 0.5;
            body.castShadow = true;
            body.receiveShadow = true;
            bGroup.add(body);

            // Cantilevered glass penthouse deck & architectural steel overhang
            const penthouse = new THREE.Mesh(
              new THREE.BoxGeometry(bw * 0.72, 4.2, bd * 0.68),
              modernWallMat,
            );
            penthouse.position.set(side * bw * 0.08, ch + 2.1, 0);
            bGroup.add(penthouse);

            const overhang = new THREE.Mesh(
              new THREE.BoxGeometry(bw + 2.0, 0.55, bd + 1.4),
              roofNeonMats[plotSeed % 2 === 0 ? 1 : 2],
            );
            overhang.position.y = ch - 0.35;
            bGroup.add(overhang);

            // Architectural concrete hillside retaining curb facing the switchback road
            const retainingWall = new THREE.Mesh(
              new THREE.BoxGeometry(1.1, 1.8, bd + 4.8),
              plinthMat,
            );
            retainingWall.position.set(side * (bw * 0.5 + 2.8), 0.75, 0);
            bGroup.add(retainingWall);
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
            crown.castShadow = true;
            crown.receiveShadow = true;
            bGroup.add(crown);

            // Extruded 3D Architectural Relief: cornice ledges & corner vertical pilasters so towers never look flat!
            const corniceLedge = new THREE.Mesh(
              new THREE.BoxGeometry(bw + 1.15, 1.05, bd + 1.15),
              plinthMat,
            );
            corniceLedge.position.y = bh - 0.15;
            bGroup.add(corniceLedge);

            if (biome === 'downtown' || biome === 'camden') {
              const podiumLedge = new THREE.Mesh(
                new THREE.BoxGeometry(bw + 0.95, 0.85, bd + 0.95),
                plinthMat,
              );
              podiumLedge.position.y = 6.4;
              bGroup.add(podiumLedge);

              if (biome === 'downtown' && bh > 80) {
                const midLedge = new THREE.Mesh(
                  new THREE.BoxGeometry(bw + 0.8, 0.9, bd + 0.8),
                  plinthMat,
                );
                midLedge.position.y = bh * 0.52;
                bGroup.add(midLedge);

                // Street-facing vertical architectural stone/steel pilasters creating real 3D window-bay depth
                const pilasterGeo = new THREE.BoxGeometry(0.68, bh - 2.0, 0.78);
                for (const pzOff of [-bd * 0.44, 0, bd * 0.44]) {
                  const pilaster = new THREE.Mesh(pilasterGeo, plinthMat);
                  pilaster.position.set(side * (bw * 0.5 + 0.18), bh * 0.5, pzOff);
                  bGroup.add(pilaster);
                }
              }
            }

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

          const bGroundY = getRockportGroundHeight(px, pz);
          bGroup.position.set(px, bGroundY - 1.4, pz);
          bGroup.rotation.y = Math.atan2(tx, tz);
          root.add(bGroup);

          if (r2 < 0.22 && biome === 'camden') {
            const fence = new THREE.Mesh(new THREE.PlaneGeometry(bw * 1.1, 3.6), fenceMat);
            const fxC = px - rx * side * (bw * 0.55);
            const fzC = pz - rz * side * (bw * 0.55);
            fence.position.set(fxC, getRockportGroundHeight(fxC, fzC) + 1.8, fzC);
            fence.rotation.y = Math.atan2(tx, tz);
            root.add(fence);
          }
        }
      }
    }
  }

  // 6B. FAIRHAVEN HILLSIDE OBSERVATORY TERRACES, URBAN TECH TOWERS & HILLSIDE GREENBELT!
  {
    const terraceDeckMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.72, metalness: 0.28 });
    const glassPavilionMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.14,
      metalness: 0.75,
      clearcoat: 0.9,
      envMapIntensity: 1.4,
    });
    const steelAccentMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.85 });
    const amberEdgeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    const overlookCandidates: Array<[number, number, number]> = [
      [0.14, 0.22, 0.3],
      [0.24, 0.16, -0.4],
      [0.37, 0.19, 0.6],
      [0.44, 0.32, 0.1],
      [0.18, 0.44, -0.25],
      [0.38, 0.48, 0.5],
      [0.11, 0.35, 0.8],
      [0.46, 0.14, -0.6],
    ];

    for (let fi = 0; fi < overlookCandidates.length; fi++) {
      const [fu, fv, fRot] = overlookCandidates[fi];
      const fPt = uvToWorld(fu, fv);
      const fProj = projectOntoRoadNetwork(fPt.x, fPt.z, true);
      if (fProj.dist < getRoadEdgeHalfWidth(fProj.edgeId) + 74) continue;
      if (getDistanceToRailway(fPt.x, fPt.z) < 62) continue;
      if (Math.hypot(fPt.x - RAILWAY_STATION_POS.x, fPt.z - RAILWAY_STATION_POS.z) < 118) continue;

      const plazaG = new THREE.Group();
      plazaG.position.set(fPt.x, getRockportGroundHeight(fPt.x, fPt.z) - 0.8, fPt.z);
      plazaG.rotation.y = fRot;

      // Terraced concrete Fairhaven Heights plaza pad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 38), terraceDeckMat);
      pad.position.set(0, -0.5, 0);
      plazaG.add(pad);

      // Modern Glass & Steel Architectural Hillside Tower
      const towerH = 26 + (fi % 3) * 14;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(20, towerH, 18), glassPavilionMat);
      tower.position.set(-10, towerH * 0.5, -4);
      const towerCrown = new THREE.Mesh(new THREE.BoxGeometry(21, 0.8, 19), amberEdgeMat);
      towerCrown.position.set(-10, towerH - 0.6, -4);
      plazaG.add(tower, towerCrown);

      // Cantilevered Steel Skyline Overlook Canopy
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 14), steelAccentMat);
      canopy.position.set(12, 8.2, 4);
      for (const sx of [5, 19]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 8.2, 8), steelAccentMat);
        col.position.set(sx, 4.1, 4);
        plazaG.add(col);
      }
      plazaG.add(canopy);
      root.add(plazaG);
    }

    // Fairhaven Hillside Scenic Pine & Urban Boulevard Tree Clusters (strict road/water/building clearance!)
    for (let wi = 0; wi < 340; wi++) {
      const wu = 0.045 + seededRand(wi * 29 + 1) * 0.48;
      const wv = 0.045 + seededRand(wi * 43 + 7) * 0.48;
      const wp = uvToWorld(wu, wv);
      if (isPointInRockportWater(wp.x, wp.z)) continue;
      const wpProj = projectOntoRoadNetwork(wp.x, wp.z, true);
      if (wpProj.dist < getRoadEdgeHalfWidth(wpProj.edgeId) + 22) continue;
      if (getDistanceToRailway(wp.x, wp.z) < 18) continue;
      if (Math.hypot(wp.x - RAILWAY_STATION_POS.x, wp.z - RAILWAY_STATION_POS.z) < 78) continue;
      if (placedBuildings.some((b) => Math.hypot(wp.x - b.x, wp.z - b.z) < b.r + 12)) continue;
      const scale = 0.92 + seededRand(wi * 17) * 0.85;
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

  // Helper to build an organically sculpted foliage lobe geometry (no flat geometric balls!)
  const createOrganicCrownGeo = (radius: number) => {
    const geo = new THREE.IcosahedronGeometry(radius, 1);
    const pos = geo.attributes.position;
    for (let vi = 0; vi < pos.count; vi++) {
      const vx = pos.getX(vi);
      const vy = pos.getY(vi);
      const vz = pos.getZ(vi);
      const wobble = 1.0 + 0.16 * Math.sin(vx * 1.9 + vy * 1.3) * Math.cos(vz * 1.7 - vy * 0.9);
      const squashY = vy < 0 ? 0.78 : 1.04;
      pos.setXYZ(vi, vx * wobble, vy * wobble * squashY, vz * wobble);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Instanced Multi-Cluster Broadleaf Woodland & Boulevard Trees (Grounded trunks + branched forks + 3 foliage clusters!)
  if (autumnTrees.length > 0) {
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x432f24, roughness: 0.92, metalness: 0.04 });
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.78, 6.8, 7);
    trunkGeo.translate(0, 3.0, 0); // Base seated cleanly at y = -0.4 below ground
    const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, autumnTrees.length);

    const branchGeo = new THREE.CylinderGeometry(0.14, 0.28, 3.2, 5);
    branchGeo.translate(0, 1.4, 0);
    const branchInst = new THREE.InstancedMesh(branchGeo, barkMat, autumnTrees.length * 2);

    const canopyGeo = createOrganicCrownGeo(3.25);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });
    const clustersPerTree = 3;
    const canopyInst = new THREE.InstancedMesh(
      canopyGeo,
      canopyMat,
      autumnTrees.length * clustersPerTree,
    );

    const clusterOffsets: Array<[number, number, number, number, number, number]> = [
      [0.0, 8.1, 0.0, 1.18, 0.96, 1.18],
      [-1.75, 6.45, 0.95, 0.92, 0.82, 0.92],
      [1.65, 6.65, -0.85, 0.88, 0.8, 0.88],
    ];

    let bIdx = 0;
    let cIdx = 0;
    for (let i = 0; i < autumnTrees.length; i++) {
      const tp = autumnTrees[i];
      const tBaseY = getRockportGroundHeight(tp.x, tp.z) - 0.35;
      const yaw = seededRand(i * 19 + 3) * Math.PI * 2;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      dummy.position.set(tp.x, tBaseY, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      // Two forked upper wooden branches supporting the outer canopy lobes
      for (let bi = 0; bi < 2; bi++) {
        const bAng = yaw + bi * Math.PI + 0.5;
        dummy.position.set(tp.x, tBaseY + 4.4 * tp.scale, tp.z);
        dummy.rotation.set(0.58, bAng, 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        branchInst.setMatrixAt(bIdx++, dummy.matrix);
      }

      // Three layered overlapping foliage crowns with sunlit top & shaded lower clusters
      for (let ci = 0; ci < clustersPerTree; ci++) {
        const [ox, oy, oz, sx, sy, sz] = clusterOffsets[ci];
        const rx = ox * cosY - oz * sinY;
        const rz = ox * sinY + oz * cosY;
        dummy.position.set(tp.x + rx * tp.scale, tBaseY + oy * tp.scale, tp.z + rz * tp.scale);
        dummy.scale.set(tp.scale * sx, tp.scale * sy, tp.scale * sz);
        dummy.rotation.set(ci * 0.4, yaw + ci * 1.9, ci * 0.25);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(cIdx, dummy.matrix);
        tempColor.setHex(tp.color);
        if (ci === 0) tempColor.offsetHSL(0, 0.04, 0.05);
        else tempColor.offsetHSL(0, -0.02, -0.05);
        canopyInst.setColorAt(cIdx, tempColor);
        cIdx++;
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    branchInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    branchInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    trunkInst.frustumCulled = false;
    branchInst.frustumCulled = false;
    canopyInst.frustumCulled = false;
    root.add(trunkInst, branchInst, canopyInst);
  }

  // Instanced 3-Tier Layered Evergreen Pines (Rosewood Woods & Gray Point Canyon)
  if (pineTrees.length > 0) {
    const pineTrunkGeo = new THREE.CylinderGeometry(0.34, 0.78, 7.2, 7);
    pineTrunkGeo.translate(0, 3.1, 0); // Seated cleanly at y = -0.5 below ground
    const trunkInst = new THREE.InstancedMesh(
      pineTrunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b271e, roughness: 0.92 }),
      pineTrees.length,
    );

    const boughMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02 });
    const tierLowGeo = new THREE.ConeGeometry(4.2, 5.8, 8);
    const tierMidGeo = new THREE.ConeGeometry(3.25, 5.4, 8);
    const tierTopGeo = new THREE.ConeGeometry(2.15, 4.9, 8);
    const lowInst = new THREE.InstancedMesh(tierLowGeo, boughMat, pineTrees.length);
    const midInst = new THREE.InstancedMesh(tierMidGeo, boughMat, pineTrees.length);
    const topInst = new THREE.InstancedMesh(tierTopGeo, boughMat, pineTrees.length);
    const pinePalette = [0x1a4d36, 0x1f5c41, 0x16422f, 0x266346];

    for (let i = 0; i < pineTrees.length; i++) {
      const tp = pineTrees[i];
      const tBaseY = getRockportGroundHeight(tp.x, tp.z) - 0.35;
      const yaw = seededRand(i * 13 + 7) * Math.PI * 2;
      const baseHex = pinePalette[i % pinePalette.length];

      dummy.position.set(tp.x, tBaseY, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, tBaseY + 4.6 * tp.scale, tp.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      lowInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(baseHex).offsetHSL(0, 0, -0.03);
      lowInst.setColorAt(i, tempColor);

      dummy.position.set(tp.x, tBaseY + 7.8 * tp.scale, tp.z);
      dummy.rotation.set(0, yaw + 0.4, 0);
      dummy.updateMatrix();
      midInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(baseHex);
      midInst.setColorAt(i, tempColor);

      dummy.position.set(tp.x, tBaseY + 10.7 * tp.scale, tp.z);
      dummy.rotation.set(0, yaw + 0.8, 0);
      dummy.updateMatrix();
      topInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(baseHex).offsetHSL(0, 0.03, 0.04);
      topInst.setColorAt(i, tempColor);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    lowInst.instanceMatrix.needsUpdate = true;
    midInst.instanceMatrix.needsUpdate = true;
    topInst.instanceMatrix.needsUpdate = true;
    if (lowInst.instanceColor) lowInst.instanceColor.needsUpdate = true;
    if (midInst.instanceColor) midInst.instanceColor.needsUpdate = true;
    if (topInst.instanceColor) topInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    lowInst.computeBoundingSphere();
    midInst.computeBoundingSphere();
    topInst.computeBoundingSphere();
    trunkInst.frustumCulled = false;
    lowInst.frustumCulled = false;
    midInst.frustumCulled = false;
    topInst.frustumCulled = false;
    root.add(trunkInst, lowInst, midInst, topInst);
  }

  // Instanced Authentic Curved-Trunk Coastal & Boulevard Palm Trees (100% Attached Arched Fronds + Coconuts!)
  if (palmTrees.length > 0) {
    // 1. Gracefully curving tapered ringed palm trunk from (0, -0.45, 0) up to exact crown apex (0, 11.8, 1.35)
    const PALM_APEX_Y = 11.8;
    const PALM_APEX_Z = 1.35;
    const palmTrunkGeo = (() => {
      const rings = 10;
      const radial = 7;
      const positions: number[] = [];
      const indices: number[] = [];
      for (let r = 0; r <= rings; r++) {
        const t = r / rings;
        const cy = -0.45 + t * (PALM_APEX_Y + 0.45);
        const cz = Math.pow(t, 1.65) * PALM_APEX_Z;
        const baseRad = 0.56 * (1 - t) + 0.24 * t;
        // Subtle natural bark ring swell every ring
        const rib = r > 0 && r < rings ? 1.0 + (r % 2 === 0 ? 0.06 : -0.03) : 1.0;
        const rad = baseRad * rib;
        for (let s = 0; s <= radial; s++) {
          const ang = (s / radial) * Math.PI * 2;
          positions.push(Math.cos(ang) * rad, cy, cz + Math.sin(ang) * rad);
        }
      }
      const stride = radial + 1;
      for (let r = 0; r < rings; r++) {
        for (let s = 0; s < radial; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    })();

    // 2. Arched, V-folded tapered palm frond radiating directly from local origin (0, 0, 0) along +Z!
    const palmFrondGeo = (() => {
      const segs = 7;
      const length = 5.4;
      const positions: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const z = t * length;
        // Graceful arch rising +0.9m then drooping down to -1.55m at tip
        const yCenter = Math.sin(t * Math.PI * 0.75) * 1.15 - t * t * 1.9;
        const halfW = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.88;
        const droopEdge = halfW * 0.34;
        // 3 vertices across width: left edge, center rib, right edge (slight V-fold for realistic lighting)
        positions.push(-halfW, yCenter - droopEdge, z);
        positions.push(0, yCenter, z);
        positions.push(halfW, yCenter - droopEdge, z);
      }
      for (let i = 0; i < segs; i++) {
        const row = i * 3;
        const next = (i + 1) * 3;
        indices.push(row, next, row + 1, row + 1, next, next + 1);
        indices.push(row + 1, next + 1, row + 2, row + 2, next + 1, next + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    })();

    const trunkInst = new THREE.InstancedMesh(
      palmTrunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x6b4f3e, roughness: 0.88, metalness: 0.04 }),
      palmTrees.length,
    );
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const frondsPerPalm = 8;
    const frondInst = new THREE.InstancedMesh(
      palmFrondGeo,
      crownMat,
      palmTrees.length * frondsPerPalm,
    );
    const coconutGeo = new THREE.SphereGeometry(0.28, 7, 6);
    const coconutInst = new THREE.InstancedMesh(
      coconutGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 }),
      palmTrees.length * 3,
    );
    const palmGreens = [0x1f7a5a, 0x268a63, 0x1b6b50, 0x2f9466];

    let fIdx = 0;
    let cocoIdx = 0;
    for (let i = 0; i < palmTrees.length; i++) {
      const tp = palmTrees[i];
      const tBaseY = getRockportGroundHeight(tp.x, tp.z) - 0.35;
      const cosY = Math.cos(tp.yaw);
      const sinY = Math.sin(tp.yaw);

      dummy.position.set(tp.x, tBaseY, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, tp.yaw, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      // Exact crown apex transformed by the EXACT same rotation.y = tp.yaw!
      const apexX = tp.x + sinY * PALM_APEX_Z * tp.scale;
      const apexY = tBaseY + PALM_APEX_Y * tp.scale;
      const apexZ = tp.z + cosY * PALM_APEX_Z * tp.scale;

      // 8 lush fronds arranged in 2 slightly staggered vertical tiers radiating right out of the crown
      for (let f = 0; f < frondsPerPalm; f++) {
        const ang = tp.yaw + (f / frondsPerPalm) * Math.PI * 2 + (f % 2) * 0.14;
        const pitchUp = f % 2 === 0 ? -0.18 : 0.08;
        dummy.position.set(apexX, apexY + (f % 2 === 0 ? 0.15 : -0.12) * tp.scale, apexZ);
        dummy.rotation.set(pitchUp, ang, 0);
        dummy.scale.set(tp.scale * (0.92 + (f % 3) * 0.06), tp.scale, tp.scale * (0.95 + (f % 2) * 0.1));
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx, dummy.matrix);
        tempColor.setHex(palmGreens[(i + f) % palmGreens.length]);
        frondInst.setColorAt(fIdx, tempColor);
        fIdx++;
      }

      // 3 dark coconuts nestled directly under the palm crown
      for (let ci = 0; ci < 3; ci++) {
        const cAng = tp.yaw + (ci / 3) * Math.PI * 2;
        dummy.position.set(
          apexX + Math.sin(cAng) * 0.34 * tp.scale,
          apexY - 0.42 * tp.scale,
          apexZ + Math.cos(cAng) * 0.34 * tp.scale,
        );
        dummy.rotation.set(0, cAng, 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        coconutInst.setMatrixAt(cocoIdx++, dummy.matrix);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    coconutInst.instanceMatrix.needsUpdate = true;
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    coconutInst.computeBoundingSphere();
    trunkInst.frustumCulled = false;
    frondInst.frustumCulled = false;
    coconutInst.frustumCulled = false;
    root.add(trunkInst, frondInst, coconutInst);
  }

  // Instanced Boulevard & Bridge Street Lamps seated cleanly at road/bridge elevation with Cobra-Head Fixtures!
  let streetLampBulbMat: THREE.MeshBasicMaterial | null = null;
  if (streetLampPositions.length > 0) {
    const lampCount = streetLampPositions.length;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3248, roughness: 0.4, metalness: 0.8 });
    const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x161c2c, roughness: 0.45, metalness: 0.72 });
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.15, 0.25, 11.0, 6),
      poleMat,
      lampCount,
    );
    const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.3, 0.2, 0.2), poleMat, lampCount);
    const headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.26, 0.56), fixtureMat, lampCount);
    streetLampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulbInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.92, 0.14, 0.42),
      streetLampBulbMat,
      lampCount,
    );
    for (let i = 0; i < lampCount; i++) {
      const lp = streetLampPositions[i];
      dummy.position.set(lp.x, lp.y + 5.15, lp.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      const armDirX = Math.cos(lp.yaw) * lp.side;
      const armDirZ = -Math.sin(lp.yaw) * lp.side;
      dummy.position.set(lp.x + armDirX * 1.5, lp.y + 10.55, lp.z + armDirZ * 1.5);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x + armDirX * 3.1, lp.y + 10.58, lp.z + armDirZ * 3.1);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x + armDirX * 3.1, lp.y + 10.42, lp.z + armDirZ * 3.1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
      tempColor.setHex(
        lp.biome === 'downtown'
          ? i % 3 === 0
            ? 0xfff0d4
            : 0xffe4b5
          : lp.biome === 'camden'
            ? 0xffc971
            : lp.biome === 'graypoint'
              ? 0xffd28a
              : 0xffd68a,
      );
      bulbInst.setColorAt(i, tempColor);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    headInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    poleInst.frustumCulled = false;
    armInst.frustumCulled = false;
    headInst.frustumCulled = false;
    bulbInst.frustumCulled = false;
    root.add(poleInst, armInst, headInst, bulbInst);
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
    pbGroup.position.set(node.x, getRockportGroundHeight(node.x, node.z), node.z);

    const fallPivot = new THREE.Group();
    // Wide drive-through portal span (±7.6m) so cars pass cleanly underneath without clipping steel columns!
    for (const lx of [-7.6, 7.6]) {
      for (const lz of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 11.4, 6), rustSteelMat);
        leg.position.set(lx, 5.7, lz);
        fallPivot.add(leg);
      }
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 4.8, 12), pbTankMat);
    tank.position.set(0, 13.4, 0);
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

  // 8. 3D Safehouse Garages (4 across districts) & Covered Hiding Sheds (8 across Fairhaven)
  const { safehouses, hidingSpots: builtHidingSpots } = buildFairhavenShelters(
    root,
    getRockportGroundHeight,
  );
  hidingSpots.push(...builtHidingSpots);

  // 9. World Beacons (Car Lot, Performance Shop, Body Shop — Safehouses have full 3D Drive-In Garages!)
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
      id: 'dealership',
      type: 'shop',
      title: 'Fairhaven Downtown Car Lot',
      subtitle: 'Press E to buy unlocked street & exotic cars',
      x: DEALERSHIP_POS.x,
      z: DEALERSHIP_POS.z,
      color: 0x22c55e,
    },
    {
      id: 'performance',
      type: 'shop',
      title: 'Coastal Highway Performance Shop',
      subtitle: 'Press E to install Engine, Turbo & Nitrous parts',
      x: PERF_SHOP_POS.x,
      z: PERF_SHOP_POS.z,
      color: 0xf59e0b,
    },
    {
      id: 'bodyshop',
      type: 'shop',
      title: 'Freight Yard Body & Visual Shop',
      subtitle: 'Press E to customize Paint, Vinyls, Spoilers & Kits',
      x: BODY_SHOP_POS.x,
      z: BODY_SHOP_POS.z,
      color: 0xe62e2d,
    },
  ];

  for (const bs of beaconSpecs) {
    const bGroup = new THREE.Group();
    bGroup.position.set(bs.x, getRockportGroundHeight(bs.x, bs.z), bs.z);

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

  // 10. Commercial Fairhaven City Automotive & District Billboards (24 signs across Fairhaven!)
  const billboardDesigns: Array<[string, string, string]> = [
    ['FAIRHAVEN GRAND', 'BLACKLIST TOP 15 · NO LIMITS', '#e62e2d'],
    ['APEX MOTORSPORT', 'TWIN-TURBO DYNO & NITROUS LAB', '#f59e0b'],
    ['DOWNTOWN PLAZA', 'FINANCIAL DISTRICT · GRAND AVE', '#38bdf8'],
    ['HARBORFRONT PORT', 'FREIGHT YARD · INDUSTRIAL LOOP', '#f59e0b'],
    ['BAY SUSPENSION', 'INTERSTATE 95 · COASTAL EXPRESS', '#e62e2d'],
    ['OBSERVATORY HILLS', 'SCENIC CANYON SWITCHBACKS', '#f59e0b'],
    ['FAIRHAVEN GT', 'CUSTOM TUNING & BODYWORKS', '#e62e2d'],
  ];
  const bbStride = Math.max(1, Math.floor(billboardCandidates.length / 24));
  let bbCount = 0;
  for (let i = 0; i < billboardCandidates.length && bbCount < 24; i += bbStride) {
    const bc = billboardCandidates[i];
    const [headline, subline, accent] = billboardDesigns[bbCount % billboardDesigns.length];
    bbCount++;

    const bbGroup = new THREE.Group();
    bbGroup.position.set(bc.x, getRockportGroundHeight(bc.x, bc.z) - 0.5, bc.z);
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
      const offset = side * (getRoadEdgeHalfWidth(edge.id) - 2.0);
      const cx = p.x + -tz * offset;
      const cz = p.z + tx * offset;

      let tooClose = false;
      for (const b of beacons) {
        if (Math.hypot(cx - b.x, cz - b.z) < 22) tooClose = true;
      }
      for (const sh of safehouses) {
        if (Math.hypot(cx - sh.roadX, cz - sh.roadZ) < 26 || Math.hypot(cx - sh.x, cz - sh.z) < 24) {
          tooClose = true;
        }
      }
      for (const hs of hidingSpots) {
        if (Math.hypot(cx - hs.roadX, cz - hs.roadZ) < 22 || Math.hypot(cx - hs.x, cz - hs.z) < 20) {
          tooClose = true;
        }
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

      const cy = getRockportGroundHeight(cx, cz);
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

  // 11B. RISK-REWARD SHORTCUTS: NARROW ALLEYWAYS, JUMPABLE CONSTRUCTION RAMPS & BREAKABLE BARRIERS!
  {
    const alleyBrickMat = new THREE.MeshStandardMaterial({ color: 0x5c362e, roughness: 0.86, metalness: 0.08 });
    const alleyConcreteMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.84, metalness: 0.12 });
    const dumpsterMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.65, metalness: 0.3 });
    const rampSteelMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.48, metalness: 0.62 });
    const rampDeckMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.42,
      roughness: 0.52,
      metalness: 0.25,
    });
    const barrierWoodMat = new THREE.MeshStandardMaterial({ color: 0xc2813b, roughness: 0.78, metalness: 0.08 });
    const barrierStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.18,
    });
    const barrierRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });

    // Helper: create composite jumpable steel-and-timber construction ramp wedge
    const buildConstructionRamp = (
      id: string,
      x: number,
      z: number,
      dirX: number,
      dirZ: number,
      baseY: number,
      label: string,
    ) => {
      const rampW = 7.4;
      const rampL = 16.0;
      const rampH = 2.65;
      const rotY = Math.atan2(dirX, dirZ);

      const rampG = new THREE.Group();
      rampG.position.set(x, baseY, z);
      rampG.rotation.y = rotY;

      // Extruded right-triangle wedge profile along local Z (-rampL/2 -> +rampL/2 rising to rampH!)
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(-rampL * 0.5, 0);
      wedgeShape.lineTo(rampL * 0.5, 0);
      wedgeShape.lineTo(rampL * 0.5, rampH);
      wedgeShape.closePath();
      const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: rampW,
        bevelEnabled: false,
      });
      // Map shape X -> local +Z, shape Y -> local +Y, extrude Z -> local X centered
      wedgeGeo.rotateY(-Math.PI / 2);
      wedgeGeo.translate(rampW * 0.5, 0, 0);
      const wedge = new THREE.Mesh(wedgeGeo, rampSteelMat);
      wedge.receiveShadow = true;
      rampG.add(wedge);

      // Sloped glowing amber-striped top deck plate so the launch ramp reads instantly at high speed!
      const slopeLen = Math.hypot(rampL, rampH);
      const slopeAng = Math.atan2(rampH, rampL);
      const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(rampW - 0.5, 0.16, slopeLen), rampDeckMat);
      deckPlate.position.set(0, rampH * 0.5 + 0.05, 0);
      deckPlate.rotation.x = -slopeAng;
      rampG.add(deckPlate);

      // Twin side steel scaffolding rails & flashing amber launch beacons at the top lip
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, slopeLen), barrierStripeMat);
        rail.position.set(side * (rampW * 0.5 + 0.1), rampH * 0.5 + 0.34, 0);
        rail.rotation.x = -slopeAng;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, rampH + 1.2, 0.36), rampSteelMat);
        post.position.set(side * (rampW * 0.5 + 0.15), (rampH + 1.2) * 0.5, rampL * 0.48);
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), shortcutAmberGlowMat);
        beacon.position.set(side * (rampW * 0.5 + 0.15), rampH + 1.35, rampL * 0.48);
        rampG.add(rail, post, beacon);
      }

      root.add(rampG);
      stuntRamps.push({
        id,
        x,
        z,
        dirX,
        dirZ,
        width: rampW,
        length: rampL,
        height: rampH,
        baseY,
        label,
      });
    };

    // Helper: create composite breakable timber & striped construction shortcut barrier (6 flying planks!)
    const buildBreakableBarrier = (
      id: string,
      x: number,
      z: number,
      dirX: number,
      dirZ: number,
      halfW: number,
      baseY: number,
      label: string,
    ) => {
      const rotY = Math.atan2(dirX, dirZ);
      const barG = new THREE.Group();
      barG.position.set(x, baseY, z);
      barG.rotation.y = rotY;

      const pieces: BreakableBarrierPiece[] = [];
      const spanW = Math.min(halfW * 1.48, 12.5);
      const panelCount = 3;
      const panelW = spanW / panelCount;

      for (let p = 0; p < panelCount; p++) {
        const cx = -spanW * 0.5 + (p + 0.5) * panelW;
        // Upper striped hazard beam
        const topBeam = new THREE.Mesh(
          new THREE.BoxGeometry(panelW - 0.18, 0.62, 0.28),
          p % 2 === 0 ? barrierStripeMat : barrierRedMat,
        );
        topBeam.position.set(cx, 1.55, 0);
        barG.add(topBeam);
        pieces.push({
          mesh: topBeam,
          homePos: topBeam.position.clone(),
          homeRot: topBeam.rotation.clone(),
          vx: 0,
          vy: 0,
          vz: 0,
          rvx: 0,
          rvy: 0,
          rvz: 0,
        });

        // Lower timber construction barricade plank + A-frame support legs
        const lowerUnit = new THREE.Group();
        lowerUnit.position.set(cx, 0.72, 0);
        const plank = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.26, 0.52, 0.24), barrierWoodMat);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.65), rampSteelMat);
        legL.position.set(-panelW * 0.34, -0.05, 0);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.65), rampSteelMat);
        legR.position.set(panelW * 0.34, -0.05, 0);
        const flasher = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), shortcutAmberGlowMat);
        flasher.position.set(0, 1.18, 0);
        lowerUnit.add(plank, legL, legR, flasher);
        barG.add(lowerUnit);
        pieces.push({
          mesh: lowerUnit,
          homePos: lowerUnit.position.clone(),
          homeRot: lowerUnit.rotation.clone(),
          vx: 0,
          vy: 0,
          vz: 0,
          rvx: 0,
          rvy: 0,
          rvz: 0,
        });
      }

      root.add(barG);
      breakableBarriers.push({
        id,
        x,
        z,
        dirX,
        dirZ,
        halfWidth: spanW * 0.5 + 1.2,
        smashed: false,
        respawnTimer: 0,
        group: barG,
        pieces,
        label,
      });
    };

    let scIndex = 0;
    for (const edge of EDGE_POLYLINES) {
      if (edge.isEscapeBridge || edge.isBridge || edge.isTunnel) continue;
      const roadHalfW = getRoadEdgeHalfWidth(edge.id);

      if (edge.isShortcut && edge.points.length >= 4) {
        scIndex++;
        const throats = edgeThroats.get(edge.id) ?? { start: 18, end: 18 };
        const alleyPts = trimPolylineByDistance(
          edge.points,
          Math.max(throats.start + 16, 24),
          Math.max(throats.end + 16, 24),
        );

        // 1. Narrow Alleyway Flanking Walls, Fire Escapes, Dumpsters & Overhead Lamps (non-basement shortcuts)
        if (edge.zoneType !== 'basement' && alleyPts.length >= 2) {
          const aFrames = computeMiterFrames(alleyPts);
          let alleyAcc = 0;
          let propToggle = 0;
          for (let i = 1; i < alleyPts.length - 1; i++) {
            const pt = alleyPts[i];
            const prev = alleyPts[i - 1];
            alleyAcc += Math.hypot(pt.x - prev.x, pt.z - prev.z);
            if (alleyAcc < 32 && i > 1) continue;
            alleyAcc = 0;
            propToggle++;
            const fr = aFrames[i];
            const rotY = Math.atan2(fr.tx, fr.tz);

            for (const side of [-1, 1]) {
              const wallOff = roadHalfW + 3.6;
              const wx = pt.x + fr.rx * side * wallOff;
              const wz = pt.z + fr.rz * side * wallOff;
              const wProj = projectOntoRoadNetwork(wx, wz, true);
              if (
                wProj.dist < getRoadEdgeHalfWidth(wProj.edgeId) + 1.4 ||
                getDistanceToRailway(wx, wz) < 12 ||
                isPointInRockportWater(wx, wz)
              ) {
                continue;
              }
              const wallH = 12 + ((i + scIndex + (side > 0 ? 3 : 0)) % 3) * 4.5;
              const alleyG = new THREE.Group();
              alleyG.position.set(wx, getRockportGroundHeight(wx, wz) - 0.5, wz);
              alleyG.rotation.y = rotY;
              const wallBox = new THREE.Mesh(
                new THREE.BoxGeometry(2.6, wallH, 22),
                (i + side) % 2 === 0 ? alleyBrickMat : alleyConcreteMat,
              );
              wallBox.position.y = wallH * 0.5;
              alleyG.add(wallBox);

              // Steel fire-escape balcony & warm sodium alley wall lamp facing inward
              const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 6.2), rampSteelMat);
              balcony.position.set(-side * 1.65, 6.4, 0);
              const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 1.2), industrialAmberLightMat);
              lamp.position.set(-side * 1.45, 5.1, 4.5);
              alleyG.add(balcony, lamp);

              if ((propToggle + side) % 2 === 0) {
                const dumpster = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 3.2), dumpsterMat);
                dumpster.position.set(-side * 1.6, 0.75, -5.8);
                alleyG.add(dumpster);
              }
              root.add(alleyG);
            }
          }
        }

        // 2. Breakable Construction Barriers at shortcut entrance & midpoint!
        const barFracs = edge.length > 260 ? [0.22, 0.76] : [0.35];
        for (let bi = 0; bi < barFracs.length; bi++) {
          const idx = Math.max(1, Math.min(edge.points.length - 2, Math.floor(edge.points.length * barFracs[bi])));
          const pt = edge.points[idx];
          const p0 = edge.points[idx - 1];
          const p1 = edge.points[idx + 1];
          let tx = p1.x - p0.x;
          let tz = p1.z - p0.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          if (getDistanceToRailway(pt.x, pt.z) > 16 && !isPointInRockportWater(pt.x, pt.z)) {
            buildBreakableBarrier(
              `bar_${edge.id}_${bi}`,
              pt.x,
              pt.z,
              tx,
              tz,
              roadHalfW,
              getRockportGroundHeight(pt.x, pt.z),
              edge.streetName,
            );
          }
        }

        // 3. Jumpable Construction Ramp right in the middle of open-air shortcuts!
        if (edge.zoneType !== 'basement') {
          const mid = Math.floor(edge.points.length * 0.5);
          const pt = edge.points[mid];
          const p0 = edge.points[Math.max(0, mid - 1)];
          const p1 = edge.points[Math.min(edge.points.length - 1, mid + 1)];
          let tx = p1.x - p0.x;
          let tz = p1.z - p0.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          if (getDistanceToRailway(pt.x, pt.z) > 26 && !isPointInRockportWater(pt.x, pt.z)) {
            buildConstructionRamp(
              `ramp_${edge.id}`,
              pt.x,
              pt.z,
              tx,
              tz,
              getRockportGroundHeight(pt.x, pt.z),
              `${edge.streetName} Ramp`,
            );
          }
        }
      } else if (edge.zoneType === 'industrial' && edge.points.length >= 6 && stuntRamps.length < 14) {
        // Extra industrial dockside construction jump ramps off to one lane so players can choose risk-reward air!
        const mid = Math.floor(edge.points.length * 0.55);
        const pt = edge.points[mid];
        const p0 = edge.points[mid - 1];
        const p1 = edge.points[mid + 1];
        let tx = p1.x - p0.x;
        let tz = p1.z - p0.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const rx = pt.x + -tz * (roadHalfW * 0.42);
        const rz = pt.z + tx * (roadHalfW * 0.42);
        if (getDistanceToRailway(rx, rz) > 26 && !isPointInRockportWater(rx, rz)) {
          buildConstructionRamp(
            `ramp_ind_${edge.id}`,
            rx,
            rz,
            tx,
            tz,
            getRockportGroundHeight(rx, rz),
            `${edge.streetName} Dock Ramp`,
          );
        }
      }
    }
  }

  // 12. FAIRHAVEN GRAND CENTRAL, ELEVATED NYC METRO VIADUCT ("THE EL") & LIVE TRAINS!
  const railway = buildRailwaySystem(maxAniso, getRockportGroundHeight);
  root.add(railway.group);
  for (const fr of railway.freightJumpRamps) {
    stuntRamps.push(fr);
  }

  // 13. FAIRHAVEN SPEED TRAP RADAR GANTRIES, DRIFT ZONE MARKERS & SUSPENSION BRIDGE TOWERS
  const speedTrapGates: SpeedTrapGate[] = [];
  const driftZones: DriftZoneMarker[] = [];

  {
    const gantrySteelMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.42,
      metalness: 0.82,
    });
    const cameraHousingMat = new THREE.MeshStandardMaterial({
      color: 0x0b0c0e,
      roughness: 0.35,
      metalness: 0.65,
    });
    const crimsonAccentMat = new THREE.MeshBasicMaterial({ color: 0xe62e2d });

    for (const trap of FAIRHAVEN_SPEED_TRAPS) {
      const baseY = getRockportGroundHeight(trap.x, trap.z);
      const heading = getOutgoingHeadingFromNode(trap.nodeId);
      const g = new THREE.Group();
      g.position.set(trap.x, baseY, trap.z);
      g.rotation.y = heading;

      const spanW = ROAD_WIDTH + 5.2;
      const halfSpan = spanW * 0.5;
      const gantryH = 8.4;

      // Twin tapered steel gantry pillars on outer road shoulders
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, gantryH, 1.15), gantrySteelMat);
        pillar.position.set(side * halfSpan, gantryH * 0.5, 0);
        g.add(pillar);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.55, 1.22), crimsonAccentMat);
        stripe.position.set(side * halfSpan, 2.6, 0);
        g.add(stripe);
      }

      // Overhead truss beam + twin radar camera pods
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(spanW + 1.2, 0.9, 1.1), gantrySteelMat);
      crossBeam.position.set(0, gantryH, 0);
      g.add(crossBeam);

      const flashMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      for (const cx of [-4.5, 4.5]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 1.6), cameraHousingMat);
        pod.position.set(cx, gantryH - 0.75, 0);
        g.add(pod);
        const strobe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 1.68), flashMat);
        strobe.position.set(cx, gantryH - 0.75, 0);
        g.add(strobe);
      }

      // Subtle glowing asphalt speed sensor strip
      const sensorStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_WIDTH - 2, 0.65),
        new THREE.MeshBasicMaterial({
          color: 0xe62e2d,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
      sensorStrip.rotation.x = -Math.PI / 2;
      sensorStrip.position.y = 0.08;
      g.add(sensorStrip);

      root.add(g);
      speedTrapGates.push({
        id: trap.id,
        name: trap.name,
        districtLabel: trap.districtLabel,
        x: trap.x,
        z: trap.z,
        targetMph: trap.targetMph,
        cashReward: trap.cashReward,
        bountyReward: trap.bountyReward,
        cooldownSec: 0,
        flashMat,
        bestMph: 0,
      });
    }

    // Drift Zones: illuminated apex boundary ring & corner pylons
    for (const dz of FAIRHAVEN_DRIFT_ZONES) {
      const baseY = getRockportGroundHeight(dz.x, dz.z);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const markerRing = new THREE.Mesh(new THREE.RingGeometry(11.5, 13.4, 36), ringMat);
      markerRing.rotation.x = -Math.PI / 2;
      markerRing.position.set(dz.x, baseY + 0.1, dz.z);
      root.add(markerRing);

      driftZones.push({
        id: dz.id,
        name: dz.name,
        districtLabel: dz.districtLabel,
        x: dz.x,
        z: dz.z,
        radius: dz.radius,
        targetScore: dz.targetScore,
        cashReward: dz.cashReward,
        bountyReward: dz.bountyReward,
        cooldownSec: 0,
        ringMat,
      });
    }

    // Iconic Fairhaven Coastal Suspension Bridge Twin Cable Towers
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xc8232c,
      roughness: 0.42,
      metalness: 0.58,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0xd4dae4,
      roughness: 0.3,
      metalness: 0.85,
    });
    for (const bridgeNodeId of ['pc_bridge_bay', 'gp_central']) {
      const bn = NODE_BY_ID[bridgeNodeId];
      if (!bn) continue;
      const bHeading = getOutgoingHeadingFromNode(bridgeNodeId);
      const by = getRockportGroundHeight(bn.x, bn.z);
      const bridgeTowerG = new THREE.Group();
      bridgeTowerG.position.set(bn.x, by, bn.z);
      bridgeTowerG.rotation.y = bHeading;

      const towerH = 66;
      const halfW = ROAD_HALF_WIDTH + 3.2;
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.6, towerH, 3.2), towerMat);
        leg.position.set(side * halfW, towerH * 0.5 - 4, 0);
        bridgeTowerG.add(leg);

        // Stay cables sweeping forward & back from tower peak
        for (const dir of [-1, 1]) {
          for (let ci = 1; ci <= 4; ci++) {
            const cableLen = Math.hypot(ci * 22, towerH - 12);
            const cable = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.14, cableLen, 6),
              cableMat,
            );
            cable.position.set(side * halfW, (towerH - 12) * 0.5 + 4, dir * ci * 11);
            cable.rotation.x = dir * Math.atan2(ci * 22, towerH - 12);
            bridgeTowerG.add(cable);
          }
        }
      }
      // Twin horizontal cross-braces high above road deck
      for (const cy of [18, 42, 58]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2.4, 2.2, 2.4), towerMat);
        strut.position.set(0, cy, 0);
        bridgeTowerG.add(strut);
      }
      root.add(bridgeTowerG);
    }
  }

  // 14. Modular AAA Fairhaven NYC Upgrades: Two-Tier Steel-Girder Expressways, Brooklyn/Manhattan Bay Bridge,
  // NYC Subway Entrances, Rising Manhole Steam Vents, Fairhaven Observatory, Freight Warehouses & Billboard Jumps!
  const { billboardJumps, updateSteamVents } = buildFairhavenCityUpgrades(
    root,
    getRockportGroundHeight,
    getElevatedBridgeHeight,
    getDistrictAt,
    isPointInRockportWater,
    maxAniso,
  );
  for (const bj of billboardJumps) {
    stuntRamps.push({
      id: `ramp_${bj.id}`,
      x: bj.rampX,
      z: bj.rampZ,
      dirX: Math.sin(bj.yaw),
      dirZ: Math.cos(bj.yaw),
      width: 5.6,
      length: 12.2,
      height: 3.1,
      baseY: getRockportGroundHeight(bj.rampX, bj.rampZ),
      label: bj.label,
    });
  }

  // 15. Complete Fairhaven Metropolis Landmarks: Times Square Art Deco Towers, Civic Center,
  // Hospital, FPD HQ, 4-Story Parking Garages, Brownstone Rows, Interactive 24/7 Gas & Repair Bays,
  // Waterfront Piers/Cargo Ships/Gantry Cranes, Highway Construction Zone & Cloverleaf Interchanges!
  const { serviceStations, extraRamps } = buildFairhavenMetropolisLandmarks(
    root,
    getRockportGroundHeight,
    getDistrictAt,
    isPointInRockportWater,
    maxAniso,
  );
  for (const er of extraRamps) {
    stuntRamps.push(er);
  }

  // Smooth real-time Day-to-Night city emissive lighting controller (zero allocations per frame)
  const lampDayCol = new THREE.Color(0x5b6472);
  const lampNightCol = new THREE.Color(0xffffff);
  const porchDayCol = new THREE.Color(0x645c4c);
  const porchNightCol = new THREE.Color(0xffd166);
  const indDayCol = new THREE.Color(0x6e5932);
  const indNightCol = new THREE.Color(0xffb703);

  // Collect extra landmark emissive materials from Fairhaven upgrades & metropolis landmarks once at build time
  const landmarkEmissives: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  const seenMats = new Set<THREE.Material>([
    ...facadeMats.rosewood,
    ...facadeMats.downtown,
    ...facadeMats.camden,
    ...facadeMats.graypoint,
    ...cottageFacadeMats,
    basementTowerFacadeMat,
    skybridgeGlassMat,
    biomeTrimMats.rosewood,
    biomeTrimMats.downtown,
    biomeTrimMats.graypoint,
    biomeTrimMats.camden,
  ]);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (
        m instanceof THREE.MeshStandardMaterial &&
        m.emissiveIntensity > 0.15 &&
        !seenMats.has(m)
      ) {
        seenMats.add(m);
        landmarkEmissives.push({ mat: m, base: m.emissiveIntensity });
      }
    }
  });

  let lastNightGlow = -1;
  const updateCityNightLighting = (nightGlow: number) => {
    const g = THREE.MathUtils.clamp(nightGlow, 0, 1);
    if (Math.abs(g - lastNightGlow) < 0.004) return;
    lastNightGlow = g;

    // Streetlamps & warm fixtures smoothly switch ON as sunset deepens into dusk and midnight
    if (streetLampBulbMat) {
      streetLampBulbMat.color.copy(lampDayCol).lerp(lampNightCol, g);
    }
    warmPorchMat.color.copy(porchDayCol).lerp(porchNightCol, g);
    industrialAmberLightMat.color.copy(indDayCol).lerp(indNightCol, g);

    // Skyscraper & neighborhood windows brighten smoothly at dusk/night, dim subtly under high noon sun
    for (const m of facadeMats.downtown) m.emissiveIntensity = THREE.MathUtils.lerp(0.10, 0.96, g);
    for (const m of facadeMats.rosewood) m.emissiveIntensity = THREE.MathUtils.lerp(0.06, 0.66, g);
    for (const m of facadeMats.camden) m.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.68, g);
    for (const m of facadeMats.graypoint) m.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.72, g);
    for (const m of cottageFacadeMats) m.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.62, g);
    basementTowerFacadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.12, 0.88, g);
    skybridgeGlassMat.emissiveIntensity = THREE.MathUtils.lerp(0.14, 0.92, g);

    // Guardrail reflectors catch light softly at night
    biomeTrimMats.rosewood.emissiveIntensity = THREE.MathUtils.lerp(0.12, 0.56, g);
    biomeTrimMats.downtown.emissiveIntensity = THREE.MathUtils.lerp(0.10, 0.52, g);
    biomeTrimMats.graypoint.emissiveIntensity = THREE.MathUtils.lerp(0.12, 0.54, g);
    biomeTrimMats.camden.emissiveIntensity = THREE.MathUtils.lerp(0.12, 0.56, g);

    // Fairhaven landmarks (Times Square signs, Grand Central arches, bridge lights, hospital/PD signs, garages)
    const landmarkScale = THREE.MathUtils.lerp(0.28, 1.38, g);
    for (let i = 0; i < landmarkEmissives.length; i++) {
      const entry = landmarkEmissives[i];
      entry.mat.emissiveIntensity = entry.base * landmarkScale;
    }
  };

  return {
    root,
    pursuitBreakers,
    stuntRamps,
    breakableBarriers,
    hidingSpots,
    safehouses,
    beacons,
    chaosProps,
    trafficSignals,
    speedTrapGates,
    driftZones,
    billboardJumps,
    serviceStations,
    tunnelEdgeIds,
    basementEdgeIds,
    industrialEdgeIds,
    shortcutEdgeIds,
    lighthouseBeam,
    bridgeBarricade,
    railway,
    waterTexture,
    skyUniforms,
    roadMat,
    interMat,
    waterMat,
    isBridgeOpen: () => bridgeOpen,
    setBridgeOpen: (open: boolean) => {
      bridgeOpen = open;
      bridgeBarricade.visible = !open;
    },
    getGroundHeight: getRockportGroundHeight,
    getDistrictAt,
    getDetailedDistrictName,
    updateSteamVents,
    updateCityNightLighting,
  };
}
