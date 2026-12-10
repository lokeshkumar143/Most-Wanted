import * as THREE from 'three';
import {
  EDGE_POLYLINES,
  getRoadEdgeHalfWidth,
  uvToWorld,
  type RoadPoint,
} from './rockportGraph';
import { getStationSignTexture } from './textures';

export interface TrainMinimapMarker {
  x: number;
  z: number;
  heading: number;
  label: string;
}

export interface FreightJumpRamp {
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

export interface RailwaySystem {
  group: THREE.Group;
  stationPos: RoadPoint;
  trackPoints: RoadPoint[];
  freightJumpRamps: FreightJumpRamp[];
  update: (dt: number) => void;
  getTrainMarkers: () => TrainMinimapMarker[];
}

// Closed ~9.6 km Rockport County Railway Loop passing right through Rockport Central Station
// near Rosewood Safehouse, crossing Rockport River twice on steel truss bridges, and skirting Downtown!
const RAILWAY_CONTROL_UV: Array<[number, number]> = [
  [0.240, 0.426], // West station approach (crosses Rosewood road cleanly)
  [0.295, 0.435], // ROCKPORT CENTRAL STATION (straight platform alignment!)
  [0.352, 0.444], // East station departure
  [0.442, 0.482], // Rosewood Valley east curve
  [0.456, 0.562], // North approach to East River Truss Bridge
  [0.466, 0.618], // South exit of East River Truss Bridge
  [0.478, 0.692], // Downtown Waterfront corridor
  [0.442, 0.790], // Downtown South rail bend
  [0.335, 0.812], // Rockport Arena rail crossing
  [0.210, 0.768], // West Metro corridor
  [0.172, 0.642], // South approach to West River Truss Bridge
  [0.168, 0.556], // North exit of West River Truss Bridge
  [0.178, 0.476], // Rosewood Village meadow curve
];

const railwayCurve3D = new THREE.CatmullRomCurve3(
  RAILWAY_CONTROL_UV.map(([u, v]) => {
    const pt = uvToWorld(u, v);
    return new THREE.Vector3(pt.x, 0, pt.z);
  }),
  true,
  'centripetal',
  0.45,
);

export const RAILWAY_LENGTH = railwayCurve3D.getLength();
export const RAILWAY_STATION_POS: RoadPoint = uvToWorld(0.295, 0.435);

// Dense sampled points for 1-to-1 rendering on World Map, HUD Minimap, and clearance checks
const TRACK_SAMPLE_COUNT = 320;
export const RAILWAY_TRACK_POINTS: RoadPoint[] = (() => {
  const pts: RoadPoint[] = [];
  for (let i = 0; i <= TRACK_SAMPLE_COUNT; i++) {
    const p = railwayCurve3D.getPointAt((i % TRACK_SAMPLE_COUNT) / TRACK_SAMPLE_COUNT);
    pts.push({ x: p.x, z: p.z });
  }
  return pts;
})();

// Line 2: Downtown Elevated Metro Viaduct ("Blue / Red Line El")
const DOWNTOWN_EL_CONTROL_UV: Array<[number, number]> = [
  [0.19, 0.67],
  [0.30, 0.655],
  [0.43, 0.685],
  [0.54, 0.74],
  [0.50, 0.835],
  [0.36, 0.86],
  [0.22, 0.825],
  [0.15, 0.745],
];

// Line 3: Harbor & Bayfront Elevated Metro ("Green Line El") linking Grand Central -> Docks -> Coastal Bay
const HARBOR_EL_CONTROL_UV: Array<[number, number]> = [
  [0.41, 0.44],
  [0.54, 0.48],
  [0.65, 0.54],
  [0.76, 0.59],
  [0.82, 0.69],
  [0.74, 0.76],
  [0.62, 0.71],
  [0.52, 0.62],
];

const downtownElCurve3D = new THREE.CatmullRomCurve3(
  DOWNTOWN_EL_CONTROL_UV.map(([u, v]) => {
    const pt = uvToWorld(u, v);
    return new THREE.Vector3(pt.x, 0, pt.z);
  }),
  true,
  'centripetal',
  0.45,
);

const harborElCurve3D = new THREE.CatmullRomCurve3(
  HARBOR_EL_CONTROL_UV.map(([u, v]) => {
    const pt = uvToWorld(u, v);
    return new THREE.Vector3(pt.x, 0, pt.z);
  }),
  true,
  'centripetal',
  0.45,
);

function sampleClosedCurve(curve: THREE.CatmullRomCurve3, samples: number): RoadPoint[] {
  const pts: RoadPoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const p = curve.getPointAt((i % samples) / samples);
    pts.push({ x: p.x, z: p.z });
  }
  return pts;
}

export const DOWNTOWN_EL_TRACK_POINTS: RoadPoint[] = sampleClosedCurve(downtownElCurve3D, 220);
export const HARBOR_EL_TRACK_POINTS: RoadPoint[] = sampleClosedCurve(harborElCurve3D, 200);

export interface MetroRailLineInfo {
  id: string;
  name: string;
  color: string;
  elevated: boolean;
  lengthM: number;
  points: RoadPoint[];
}

// Three-line Fairhaven City Metro Rail network
export const METRO_RAIL_LINES: MetroRailLineInfo[] = [
  {
    id: 'metro_line_1_commuter',
    name: 'Grand Central Commuter Loop',
    color: '#fbbf24',
    elevated: false,
    lengthM: RAILWAY_LENGTH,
    points: RAILWAY_TRACK_POINTS,
  },
  {
    id: 'metro_line_2_downtown_el',
    name: 'Downtown Elevated Metro (Blue/Red El)',
    color: '#38bdf8',
    elevated: true,
    lengthM: downtownElCurve3D.getLength(),
    points: DOWNTOWN_EL_TRACK_POINTS,
  },
  {
    id: 'metro_line_3_harbor_el',
    name: 'Harbor & Bayfront Express (Green Line El)',
    color: '#10b981',
    elevated: true,
    lengthM: harborElCurve3D.getLength(),
    points: HARBOR_EL_TRACK_POINTS,
  },
];

// Exact parametric u on the closed loop closest to Rockport Central Station
const STATION_U = (() => {
  let bestU = 0.08;
  let bestD = Infinity;
  for (let i = 0; i < 400; i++) {
    const u = i / 400;
    const p = railwayCurve3D.getPointAt(u);
    const d = Math.hypot(p.x - RAILWAY_STATION_POS.x, p.z - RAILWAY_STATION_POS.z);
    if (d < bestD) {
      bestD = d;
      bestU = u;
    }
  }
  return bestU;
})();

export function getDistanceToRailway(x: number, z: number): number {
  let bestSq = Infinity;
  for (let i = 0; i < RAILWAY_TRACK_POINTS.length - 1; i++) {
    const a = RAILWAY_TRACK_POINTS[i];
    const b = RAILWAY_TRACK_POINTS[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    let t = ((x - a.x) * dx + (z - a.z) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = a.x + dx * t;
    const cz = a.z + dz * t;
    const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
    if (dSq < bestSq) bestSq = dSq;
  }
  const stationDist = Math.hypot(x - RAILWAY_STATION_POS.x, z - RAILWAY_STATION_POS.z);
  return Math.min(Math.sqrt(bestSq), Math.max(0, stationDist - 42));
}

function segmentIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { x: number; z: number; tRail: number; tRoad: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-4) return null;
  const qpx = cx - ax;
  const qpz = cz - az;
  const t = (qpx * sZ - qpz * sX) / denom;
  const u = (qpx * rZ - qpz * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: ax + t * rX, z: az + t * rZ, tRail: t, tRoad: u };
  }
  return null;
}

function createTrackRibbon(
  points: RoadPoint[],
  halfWidth: number,
  lateralOffset: number,
  yBottom: number,
  yTop: number,
  elevationFn?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  const positions = new Float32Array(n * 4 * 3);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[i === 0 ? n - 2 : i - 1];
    const next = points[i === n - 1 ? 1 : i + 1];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;

    const cX = p.x + rx * lateralOffset;
    const cZ = p.z + rz * lateralOffset;
    const lx = cX - rx * halfWidth;
    const lz = cZ - rz * halfWidth;
    const rxp = cX + rx * halfWidth;
    const rzp = cZ + rz * halfWidth;
    const baseY = elevationFn ? elevationFn(p.x, p.z) : 0;

    const base = i * 4;
    // 0: left top, 1: right top, 2: left bottom, 3: right bottom
    positions[(base + 0) * 3 + 0] = lx;
    positions[(base + 0) * 3 + 1] = baseY + yTop;
    positions[(base + 0) * 3 + 2] = lz;

    positions[(base + 1) * 3 + 0] = rxp;
    positions[(base + 1) * 3 + 1] = baseY + yTop;
    positions[(base + 1) * 3 + 2] = rzp;

    positions[(base + 2) * 3 + 0] = lx - rx * 0.45;
    positions[(base + 2) * 3 + 1] = baseY + yBottom;
    positions[(base + 2) * 3 + 2] = lz - rz * 0.45;

    positions[(base + 3) * 3 + 0] = rxp + rx * 0.45;
    positions[(base + 3) * 3 + 1] = baseY + yBottom;
    positions[(base + 3) * 3 + 2] = rzp + rz * 0.45;

    if (i < n - 1) {
      const a0 = base;
      const a1 = base + 1;
      const a2 = base + 2;
      const a3 = base + 3;
      const b0 = base + 4;
      const b1 = base + 5;
      const b2 = base + 6;
      const b3 = base + 7;
      // Top surface
      indices.push(a0, b0, a1, a1, b0, b1);
      // Left bevel slope
      indices.push(a2, b2, a0, a0, b2, b0);
      // Right bevel slope
      indices.push(a1, b1, a3, a3, b1, b3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface LevelCrossing {
  uTrack: number;
  x: number;
  z: number;
  gatePivots: THREE.Group[];
  lampLeftMat: THREE.MeshBasicMaterial;
  lampRightMat: THREE.MeshBasicMaterial;
  gateAngle: number;
}

interface AnimatedTrain {
  name: string;
  u: number;
  direction: 1 | -1;
  cruiseSpeedMs: number;
  currentSpeedMs: number;
  stationWaitSec: number;
  stationCooldownSec: number;
  cars: THREE.Group[];
  carSpacingM: number;
  marker: TrainMinimapMarker;
}

function buildTrainCarMesh(
  isLocomotive: boolean,
  primaryHex: number,
  accentHex: number,
  stripeHex: number,
): THREE.Group {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.34,
    metalness: 0.52,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.62,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    emissive: stripeHex,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.4,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    metalness: 0.2,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.8,
  });
  const bogieMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.65,
    metalness: 0.7,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.88,
  });

  const carLen = isLocomotive ? 16.5 : 15.8;
  const carW = 3.2;
  const carH = 3.55;

  // Heavy steel chassis frame + two 4-wheel bogies seated flush on top of rail (y = 0.26)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(carW * 0.94, 0.55, carLen * 0.96), bogieMat);
  chassis.position.y = 0.95;
  car.add(chassis);

  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const bz of [-carLen * 0.33, carLen * 0.33]) {
    const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.48, 3.2), bogieMat);
    bogieFrame.position.set(0, 0.72, bz);
    car.add(bogieFrame);
    for (const wz of [-0.95, 0.95]) {
      for (const wx of [-0.92, 0.92]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.58, bz + wz);
        car.add(w);
      }
    }
  }

  // Main painted body shell
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(carW, carH, isLocomotive ? carLen - 2.4 : carLen),
    bodyMat,
  );
  hull.position.set(0, 1.2 + carH * 0.5, isLocomotive ? -0.9 : 0);
  hull.castShadow = true;
  car.add(hull);

  // Rounded aerodynamic roof crown + roof HVAC pods
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(carW * 0.88, 0.42, isLocomotive ? carLen - 2.6 : carLen * 0.96),
    roofMat,
  );
  roof.position.set(0, 1.2 + carH + 0.18, isLocomotive ? -0.9 : 0);
  car.add(roof);

  // Side livery racing stripe running full car length
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(carW + 0.08, 0.42, isLocomotive ? carLen - 2.2 : carLen + 0.02),
    stripeMat,
  );
  stripe.position.set(0, 2.28, isLocomotive ? -0.9 : 0);
  car.add(stripe);

  if (isLocomotive) {
    // Sloped high-speed nose cone on +Z front
    const nose = new THREE.Mesh(new THREE.BoxGeometry(carW * 0.94, 2.5, 3.2), bodyMat);
    nose.position.set(0, 2.35, carLen * 0.5 - 1.5);
    nose.rotation.x = 0.24;
    car.add(nose);

    const lowerCowcatcher = new THREE.Mesh(new THREE.BoxGeometry(carW * 0.98, 0.82, 1.4), roofMat);
    lowerCowcatcher.position.set(0, 1.15, carLen * 0.5 - 0.3);
    car.add(lowerCowcatcher);

    // Panoramic tinted cab windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(carW * 0.82, 1.25, 0.9), cabGlassMat);
    windshield.position.set(0, 3.65, carLen * 0.5 - 2.15);
    windshield.rotation.x = -0.32;
    car.add(windshield);

    // Glowing dual high-beam locomotive headlights + forward light cone!
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (const hx of [-0.95, 0.95]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), hlMat);
      lamp.position.set(hx, 2.05, carLen * 0.5 + 0.15);
      car.add(lamp);
    }
    const topLamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.22), hlMat);
    topLamp.position.set(0, 4.45, carLen * 0.5 - 2.35);
    car.add(topLamp);

    // Soft additive headlight beam ahead of locomotive
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(4.2, 26, 12, 1, true), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 1.85, carLen * 0.5 + 13.2);
    car.add(beam);

    // Roof pantograph / diesel intake stack
    const pantoMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.78, roughness: 0.3 });
    const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 2.2), pantoMat);
    pantoBase.position.set(0, 1.2 + carH + 0.45, -3.5);
    const pantoArm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, 0.16), pantoMat);
    pantoArm.position.set(0, 1.2 + carH + 1.05, -3.5);
    pantoArm.rotation.x = 0.45;
    const pantoBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.22), pantoMat);
    pantoBar.position.set(0, 1.2 + carH + 1.55, -3.2);
    car.add(pantoBase, pantoArm, pantoBar);
  } else {
    // Illuminated warm passenger coach windows along both sides
    for (const side of [-1, 1]) {
      for (let w = -5.6; w <= 5.6; w += 2.24) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 1.52), windowGlowMat);
        win.position.set(side * (carW * 0.5 + 0.02), 3.35, w);
        car.add(win);
      }
    }
    // Roof AC pods
    for (const az of [-3.8, 3.8]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.38, 2.4), roofMat);
      ac.position.set(0, 1.2 + carH + 0.5, az);
      car.add(ac);
    }
    // Rear glowing crimson tail markers
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
    for (const tx of [-0.95, 0.95]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.12), tailMat);
      tail.position.set(tx, 2.15, -carLen * 0.5 - 0.04);
      car.add(tail);
    }
  }

  return car;
}

function buildRailwayStation(
  maxAniso: number,
  getGroundHeight: (x: number, z: number) => number,
  freightJumpRamps: FreightJumpRamp[],
): THREE.Group {
  const station = new THREE.Group();
  const pos = railwayCurve3D.getPointAt(STATION_U);
  const tan = railwayCurve3D.getTangentAt(STATION_U);
  const heading = Math.atan2(tan.x, tan.z);
  const stationGroundY = getGroundHeight(pos.x, pos.z);

  station.position.set(pos.x, stationGroundY, pos.z);
  station.rotation.y = heading;

  const platformMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.78, metalness: 0.12 });
  const safetyYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x7c342b, roughness: 0.82, metalness: 0.08 });
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.74, metalness: 0.06 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.78 });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.18,
    metalness: 0.45,
    transparent: true,
    opacity: 0.72,
  });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.22,
  });

  const platLen = 96;
  const platW = 7.5;
  const platOffset = 6.2; // Clear of 3.2m wide train body

  // 1. Twin Raised Passenger Platforms (left & right of the tracks)
  for (const side of [-1, 1]) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(platW, 1.35, platLen), platformMat);
    plat.position.set(side * platOffset, 0.55, 0);
    plat.receiveShadow = true;
    station.add(plat);

    // Tactile yellow safety edge strip facing the train tracks
    const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, platLen - 0.5), safetyYellowMat);
    edgeStrip.position.set(side * (platOffset - platW * 0.5 + 0.35), 1.24, 0);
    station.add(edgeStrip);

    // Sloped pedestrian access ramps at both ends of platform
    for (const endDir of [-1, 1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(platW * 0.85, 0.4, 8.5), platformMat);
      ramp.position.set(side * platOffset, 0.55, endDir * (platLen * 0.5 + 3.8));
      ramp.rotation.x = endDir * 0.13;
      station.add(ramp);
    }

    // Steel canopy pillars, overhead canopy roofs, warm lights & waiting benches
    for (let z = -36; z <= 36; z += 18) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 8), steelMat);
      col.position.set(side * (platOffset + 0.8), 4.2, z);
      station.add(col);

      // Platform warm overhead fixture
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 2.8), warmLampMat);
      lamp.position.set(side * (platOffset - 0.8), 6.95, z);
      station.add(lamp);

      // Wooden passenger bench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 3.6), brickMat);
      bench.position.set(side * (platOffset + 1.4), 1.55, z + 6);
      station.add(bench);
    }

    // Platform shelter roof
    const shelter = new THREE.Mesh(new THREE.BoxGeometry(platW + 1.4, 0.35, 82), steelMat);
    shelter.position.set(side * (platOffset + 0.4), 7.25, 0);
    shelter.rotation.z = side * -0.08;
    station.add(shelter);
  }

  // 2. Grand Arched Steel-and-Glass Train Shed Canopy spanning directly over the tracks!
  for (let z = -34; z <= 34; z += 17) {
    const archRib = new THREE.Mesh(
      new THREE.TorusGeometry(platOffset + 1.2, 0.34, 6, 20, Math.PI),
      steelMat,
    );
    archRib.position.set(0, 7.2, z);
    station.add(archRib);
  }
  const glassRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(platOffset + 1.15, platOffset + 1.15, 70, 16, 1, true, -Math.PI / 2, Math.PI),
    canopyGlassMat,
  );
  glassRoof.rotation.x = Math.PI / 2;
  glassRoof.position.set(0, 7.2, 0);
  station.add(glassRoof);

  // 3. Main Brick & Limestone Station Terminal Building on the +X side (facing Rosewood Blvd!)
  const hallW = 14.5;
  const hallH = 11.5;
  const hallLen = 54;
  const hallX = platOffset + platW * 0.5 + hallW * 0.5 - 0.5;
  const hallBody = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallLen), brickMat);
  hallBody.position.set(hallX, hallH * 0.5 - 0.2, 0);
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  station.add(hallBody);

  // Limestone cornice & foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.9, 2.2, hallLen + 0.9), limestoneMat);
  plinth.position.set(hallX, 0.6, 0);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.8, 0.9, hallLen + 0.8), limestoneMat);
  cornice.position.set(hallX, hallH - 0.2, 0);
  station.add(plinth, cornice);

  // Pitched Slate Station Roof (extruded triangular gable!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hallW * 0.56, 0);
  gableShape.lineTo(0, 5.4);
  gableShape.lineTo(hallW * 0.56, 0);
  gableShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(gableShape, { depth: hallLen + 1.6, bevelEnabled: false });
  roofGeo.translate(0, 0, -(hallLen + 1.6) * 0.5);
  const pitchedRoof = new THREE.Mesh(roofGeo, steelMat);
  pitchedRoof.position.set(hallX, hallH + 0.1, 0);
  station.add(pitchedRoof);

  // Central Clock Tower Cupola atop the terminal
  const clockTower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 12.5, 6.8), limestoneMat);
  clockTower.position.set(hallX + 1.5, hallH + 6.0, 0);
  const clockSpire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 6.8, 4), steelMat);
  clockSpire.rotation.y = Math.PI / 4;
  clockSpire.position.set(hallX + 1.5, hallH + 15.5, 0);
  for (const [cx, cz, ry] of [
    [3.55, 0, Math.PI / 2],
    [-3.55, 0, -Math.PI / 2],
    [0, 3.55, 0],
    [0, -3.55, Math.PI],
  ]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.9, 16), warmLampMat);
    face.position.set(hallX + 1.5 + cx, hallH + 9.2, cz);
    face.rotation.y = ry;
    station.add(face);
  }
  station.add(clockTower, clockSpire);

  // Glowing Arched Terminal Waiting-Room Windows on both street and track sides
  for (const side of [-1, 1]) {
    for (let z = -20; z <= 20; z += 8) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 4.2), windowGlowMat);
      win.position.set(hallX + side * (hallW * 0.5 + 0.05), 5.6, z);
      station.add(win);
    }
  }

  // 4. Illuminated Grand Central Signage ("FAIRHAVEN GRAND CENTRAL" facing road, tracks & both approaches)
  const mainSignMat = new THREE.MeshBasicMaterial({
    map: getStationSignTexture('FAIRHAVEN GRAND CENTRAL', 'EXPRESS METRO · FREIGHT YARD', maxAniso),
  });
  const signCaseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.65 });

  // Huge rooftop illuminated station marquee facing the street & platforms
  const streetSign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.2, 22.0), [
    mainSignMat,
    mainSignMat,
    signCaseMat,
    signCaseMat,
    signCaseMat,
    signCaseMat,
  ]);
  streetSign.position.set(hallX + hallW * 0.5 + 0.6, 10.6, 0);
  station.add(streetSign);

  // Overhead track-end gateway signs at north & south train-shed portals + illuminated concourse departure board
  for (const endDir of [-1, 1]) {
    const portalSign = new THREE.Mesh(new THREE.BoxGeometry(13.8, 2.5, 0.55), [
      signCaseMat,
      signCaseMat,
      signCaseMat,
      signCaseMat,
      mainSignMat,
      mainSignMat,
    ]);
    portalSign.position.set(0, 12.6, endDir * 35.5);
    station.add(portalSign);
  }

  // 5. Elevated Pedestrian Footbridge crossing over the tracks at z = 40
  const bridgeZ = 40;
  const footDeck = new THREE.Mesh(new THREE.BoxGeometry(platOffset * 2 + 2.5, 0.55, 3.8), steelMat);
  footDeck.position.set(0, 7.6, bridgeZ);
  const footGlass = new THREE.Mesh(new THREE.BoxGeometry(platOffset * 2 + 2.0, 2.2, 3.5), canopyGlassMat);
  footGlass.position.set(0, 8.95, bridgeZ);
  station.add(footDeck, footGlass);

  // 6. GRAND CENTRAL FREIGHT YARD SIDINGS, PARKED BOXCARS & PLAYABLE FREIGHT-CAR JUMP SHORTCUTS!
  const sidingRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.85 });
  const boxcarColors = [0x8c2d23, 0x1e3a5f, 0x7c4318, 0x2f483a];
  const boxcarMats = boxcarColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, metalness: 0.32 }),
  );
  const rampSteelMat = new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.45, metalness: 0.7 });
  const rampHazardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x92400e,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });

  // Two parallel freight yard siding tracks west of the main platforms (local X = -24m and -33m)
  for (let si = 0; si < 2; si++) {
    const sx = -24 - si * 9;
    const gravel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 126), platformMat);
    gravel.position.set(sx, 0.08, 0);
    station.add(gravel);
    for (const rOff of [-0.9, 0.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 126), sidingRailMat);
      rail.position.set(sx + rOff, 0.22, 0);
      station.add(rail);
    }

    // Parked freight boxcars on each siding
    for (let bi = 0; bi < 2; bi++) {
      const bz = bi === 0 ? -24 : 26;
      const boxcar = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 3.6, 15.8),
        boxcarMats[(si * 2 + bi) % boxcarMats.length],
      );
      boxcar.position.set(sx, 2.35, bz);
      const bogieF = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 3.4), steelMat);
      bogieF.position.set(sx, 0.55, bz + 5.2);
      const bogieR = bogieF.clone();
      bogieR.position.set(sx, 0.55, bz - 5.2);
      station.add(boxcar, bogieF, bogieR);
    }
  }

  // Two Playable Steel-and-Timber Freight-Car Jump Ramps launching cars right across the parked boxcars!
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);
  const jumpConfigs: Array<{ id: string; localX: number; localZ: number; dirSign: number; label: string }> = [
    { id: 'ramp_grand_central_east', localX: -15.5, localZ: -24, dirSign: -1, label: 'Grand Central Freight Jump (West)' },
    { id: 'ramp_grand_central_west', localX: -41.5, localZ: 26, dirSign: 1, label: 'Grand Central Freight Jump (East)' },
  ];
  for (const jc of jumpConfigs) {
    const rampG = new THREE.Group();
    rampG.position.set(jc.localX, 0, jc.localZ);
    // Point local +Z along local X * dirSign so ramp aims squarely over the parked boxcars!
    rampG.rotation.y = jc.dirSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 13.5), rampSteelMat);
    deck.position.set(0, 1.55, 0);
    deck.rotation.x = -0.24;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.32, 1.15), rampHazardMat);
    lip.position.set(0, 3.15, 6.2);
    rampG.add(deck, lip);
    station.add(rampG);

    // Convert station-local position & launch direction into exact world coordinates for stuntRamps!
    const wx = pos.x + jc.localX * cosH + jc.localZ * sinH;
    const wz = pos.z - jc.localX * sinH + jc.localZ * cosH;
    const worldDirX = jc.dirSign * cosH;
    const worldDirZ = -jc.dirSign * sinH;
    freightJumpRamps.push({
      id: jc.id,
      x: wx,
      z: wz,
      dirX: worldDirX,
      dirZ: worldDirZ,
      width: 6.8,
      length: 13.5,
      height: 3.25,
      baseY: getGroundHeight(wx, wz),
      label: jc.label,
    });
  }

  return station;
}

function buildRailTrussBridge(
  uStart: number,
  uEnd: number,
  getGroundHeight: (x: number, z: number) => number,
): THREE.Group {
  const bridge = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6b2828, roughness: 0.48, metalness: 0.72 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8, metalness: 0.15 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.65, metalness: 0.5 });

  const spans = 9;
  for (let i = 0; i < spans; i++) {
    const u0 = (uStart + ((uEnd - uStart) * i) / spans + 1) % 1;
    const u1 = (uStart + ((uEnd - uStart) * (i + 1)) / spans + 1) % 1;
    const p0 = railwayCurve3D.getPointAt(u0);
    const p1 = railwayCurve3D.getPointAt(u1);
    const midX = (p0.x + p1.x) * 0.5;
    const midZ = (p0.z + p1.z) * 0.5;
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

    const bay = new THREE.Group();
    bay.position.set(midX, getGroundHeight(midX, midZ), midZ);
    bay.rotation.y = yaw;

    // Steel girder bridge deck & concrete river pier
    const girder = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, len + 0.4), deckMat);
    girder.position.y = -0.38;
    bay.add(girder);

    if (i % 2 === 0) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6.2, 7.5, 2.6), pierMat);
      pier.position.y = -4.2;
      bay.add(pier);
    }

    // Iron side truss posts, top chords & X-bracing
    const trussH = 7.4;
    for (const side of [-1, 1]) {
      const sx = side * 3.25;
      const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, len + 0.3), steelMat);
      topChord.position.set(sx, trussH, 0);
      bay.add(topChord);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, trussH, 0.42), steelMat);
      post.position.set(sx, trussH * 0.5, -len * 0.5);
      bay.add(post);

      const diagLen = Math.hypot(len, trussH);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, diagLen), steelMat);
      diag.position.set(sx, trussH * 0.5, 0);
      diag.rotation.x = Math.atan2(trussH, len) * (i % 2 === 0 ? 1 : -1);
      bay.add(diag);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 0.42), steelMat);
    crossBeam.position.set(0, trussH, 0);
    bay.add(crossBeam);

    bridge.add(bay);
  }
  return bridge;
}

export function buildRailwaySystem(
  maxAniso = 8,
  getGroundHeight: (x: number, z: number) => number = () => 0,
): RailwaySystem {
  const group = new THREE.Group();
  const freightJumpRamps: FreightJumpRamp[] = [];

  // 1. Gravel Ballast Bed + Dual Metallic Steel Rails along the entire 3D-elevated closed spline
  const ballastMat = new THREE.MeshStandardMaterial({
    color: 0x3b3835,
    roughness: 0.94,
    metalness: 0.04,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.88,
  });
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x453226,
    roughness: 0.88,
    metalness: 0.06,
  });

  const ballastGeo = createTrackRibbon(RAILWAY_TRACK_POINTS, 2.35, 0, -0.35, 0.07, getGroundHeight);
  const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
  ballastMesh.receiveShadow = true;
  group.add(ballastMesh);

  for (const side of [-1, 1]) {
    const railGeo = createTrackRibbon(RAILWAY_TRACK_POINTS, 0.11, side * 0.88, 0.07, 0.24, getGroundHeight);
    group.add(new THREE.Mesh(railGeo, railMat));
  }

  // 2. Instanced Wooden Railway Sleepers / Ties hugging 3D Fairhaven elevation
  const sleeperCount = Math.floor(RAILWAY_LENGTH / 2.8);
  const sleeperInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.65, 0.14, 0.32),
    sleeperMat,
    sleeperCount,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperCount; i++) {
    const u = i / sleeperCount;
    const p = railwayCurve3D.getPointAt(u);
    const t = railwayCurve3D.getTangentAt(u);
    dummy.position.set(p.x, getGroundHeight(p.x, p.z) + 0.1, p.z);
    dummy.rotation.set(0, Math.atan2(t.x, t.z), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.frustumCulled = false;
  sleeperInst.computeBoundingSphere();
  group.add(sleeperInst);

  // 3. Fairhaven Grand Central Railway Station (Platforms, Canopy, Freight Yard Sidings & Jump Shortcuts!)
  group.add(buildRailwayStation(maxAniso, getGroundHeight, freightJumpRamps));

  // 4. Two Steel Truss Railway Bridges spanning the Fairhaven River (East & West crossings)
  const bridgeRanges: Array<[number, number]> = [
    [0.24, 0.305], // East river crossing
    [0.775, 0.84], // West river crossing
  ];
  for (const [uA, uB] of bridgeRanges) {
    group.add(buildRailTrussBridge(uA, uB, getGroundHeight));
  }

  // 5. Auto-Detect Every Road-Rail Intersection & Build Animated Level Crossings with Flashing Lights & Gates!
  const crossings: LevelCrossing[] = [];
  const postMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.4, metalness: 0.6 });
  const redStripeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const whiteStripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0x2c323c,
    roughness: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  for (let ri = 0; ri < RAILWAY_TRACK_POINTS.length - 1; ri++) {
    const ra = RAILWAY_TRACK_POINTS[ri];
    const rb = RAILWAY_TRACK_POINTS[ri + 1];
    for (const edge of EDGE_POLYLINES) {
      if (edge.isBridge || edge.isEscapeBridge || edge.isTunnel || edge.zoneType === 'basement') {
        continue;
      }
      const edgeHalfW = getRoadEdgeHalfWidth(edge.id);
      for (let ei = 0; ei < edge.points.length - 1; ei++) {
        const ea = edge.points[ei];
        const eb = edge.points[ei + 1];
        const hit = segmentIntersect2D(ra.x, ra.z, rb.x, rb.z, ea.x, ea.z, eb.x, eb.z);
        if (!hit) continue;

        // Avoid duplicate crossings within 52m
        if (crossings.some((c) => Math.hypot(c.x - hit.x, c.z - hit.z) < 52)) continue;

        const roadAngle = Math.atan2(eb.x - ea.x, eb.z - ea.z);
        const uTrack = (ri + hit.tRail) / TRACK_SAMPLE_COUNT;

        const crossGroup = new THREE.Group();
        crossGroup.position.set(hit.x, getGroundHeight(hit.x, hit.z), hit.z);
        crossGroup.rotation.y = roadAngle;

        // Flush crossing deck pads across the exact road width without Z-fighting asphalt
        const deckPad = new THREE.Mesh(
          new THREE.BoxGeometry(edgeHalfW * 2 + 2.8, 0.06, 5.0),
          plankMat,
        );
        deckPad.position.y = 0.055;
        crossGroup.add(deckPad);

        const lampLeftMat = new THREE.MeshBasicMaterial({ color: 0x3b1010 });
        const lampRightMat = new THREE.MeshBasicMaterial({ color: 0x3b1010 });
        const gatePivots: THREE.Group[] = [];

        // Twin Railroad Crossing Signal Posts + Animated Boom Gates placed strictly outside the road curb!
        for (const approach of [-1, 1]) {
          const sideX = approach * (edgeHalfW + 2.6);
          const sideZ = approach * 5.6;

          const postG = new THREE.Group();
          postG.position.set(sideX, 0, sideZ);
          if (approach < 0) postG.rotation.y = Math.PI;

          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 5.4, 8), postMat);
          pole.position.y = 2.7;
          postG.add(pole);

          // Classic X Crossbuck sign
          for (const ang of [0.68, -0.68]) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.08), whiteStripeMat);
            blade.position.set(0, 4.45, 0.18);
            blade.rotation.z = ang;
            postG.add(blade);
          }

          // Twin Flashing Red Warning Lamps on crossbar
          const lampBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.16), postMat);
          lampBar.position.set(0, 3.55, 0.22);
          const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampLeftMat);
          l1.position.set(-0.62, 3.55, 0.34);
          const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampRightMat);
          l2.position.set(0.62, 3.55, 0.34);
          postG.add(lampBar, l1, l2);

          // Motorized Red/White Striped Boom Gate Arm (pivots down across the lane when train approaches!)
          const gatePivot = new THREE.Group();
          gatePivot.position.set(0, 1.35, 0.15);
          // Raised upright at rest (rotation.z = 0 -> vertical up; lowered -> +Math.PI*0.48 across lane)
          const armLen = edgeHalfW * 0.92;
          const segs = 6;
          const segLen = armLen / segs;
          for (let s = 0; s < segs; s++) {
            const seg = new THREE.Mesh(
              new THREE.BoxGeometry(0.14, segLen, 0.14),
              s % 2 === 0 ? redStripeMat : whiteStripeMat,
            );
            seg.position.set(0, s * segLen + segLen * 0.5, 0);
            gatePivot.add(seg);
          }
          // Glowing red warning tip bulb on gate arm
          const tipLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), lampLeftMat);
          tipLamp.position.set(0, armLen * 0.65, 0.12);
          gatePivot.add(tipLamp);

          postG.add(gatePivot);
          gatePivots.push(gatePivot);
          crossGroup.add(postG);
        }

        group.add(crossGroup);
        crossings.push({
          uTrack,
          x: hit.x,
          z: hit.z,
          gatePivots,
          lampLeftMat,
          lampRightMat,
          gateAngle: 0,
        });
      }
    }
  }

  // 6. Build Two Active Multi-Car Trains (Rockport Express + Valley Commuter)
  const buildTrain = (
    name: string,
    startU: number,
    direction: 1 | -1,
    cruiseSpeedMs: number,
    primaryHex: number,
    accentHex: number,
    stripeHex: number,
    carCount: number,
  ): AnimatedTrain => {
    const cars: THREE.Group[] = [];
    for (let i = 0; i < carCount; i++) {
      const car = buildTrainCarMesh(i === 0, primaryHex, accentHex, stripeHex);
      group.add(car);
      cars.push(car);
    }
    return {
      name,
      u: startU,
      direction,
      cruiseSpeedMs,
      currentSpeedMs: cruiseSpeedMs,
      stationWaitSec: 0,
      stationCooldownSec: 0,
      cars,
      carSpacingM: 17.2,
      marker: { x: 0, z: 0, heading: 0, label: name },
    };
  };

  // Start Train 1 just approaching Rockport Central Station so the player spots it almost immediately!
  const trains: AnimatedTrain[] = [
    buildTrain(
      'Fairhaven Metro Express',
      (STATION_U - 0.032 + 1) % 1,
      1,
      36,
      0xc81e3a,
      0xe2e8f0,
      0xfbbf24,
      6,
    ),
    buildTrain(
      'Coastal Rail Commuter',
      (STATION_U + 0.48) % 1,
      1,
      30,
      0x1d4ed8,
      0x38bdf8,
      0xf8fafc,
      6,
    ),
  ];

  // 7. ELEVATED STEEL METRO VIADUCTS: Line 2 (Downtown Blue/Red El) + Line 3 (Harbor Green Line El)
  const elSteelMat = new THREE.MeshStandardMaterial({
    color: 0x26313e,
    roughness: 0.48,
    metalness: 0.76,
  });
  const elThirdRailMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const elSignalGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const elSignalRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const buildElevatedViaduct = (
    curve: THREE.CatmullRomCurve3,
    points: RoadPoint[],
    clearanceM: number,
  ) => {
    const len = curve.getLength();
    const elevFn = (x: number, z: number) => getGroundHeight(x, z) + clearanceM;

    const deckGeo = createTrackRibbon(points, 2.85, 0, -1.25, 0.06, elevFn);
    group.add(new THREE.Mesh(deckGeo, elSteelMat));
    for (const side of [-1, 1]) {
      const sideGirder = createTrackRibbon(points, 0.34, side * 2.75, -1.35, 0.75, elevFn);
      group.add(new THREE.Mesh(sideGirder, elSteelMat));
      const rail = createTrackRibbon(points, 0.11, side * 0.88, 0.06, 0.24, elevFn);
      group.add(new THREE.Mesh(rail, railMat));
    }
    const thirdRail = createTrackRibbon(points, 0.14, 1.55, 0.12, 0.32, elevFn);
    group.add(new THREE.Mesh(thirdRail, elThirdRailMat));

    const colCount = Math.floor(len / 42);
    const colInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 1.0, 0.95), elSteelMat, colCount * 2);
    const capInst = new THREE.InstancedMesh(new THREE.BoxGeometry(7.2, 0.95, 1.1), elSteelMat, colCount);
    const sigCount = Math.max(1, Math.floor(colCount / 3));
    const sigInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.38, 6, 6), elSignalGreenMat, sigCount);
    let cIdx = 0;
    let sIdx = 0;
    for (let i = 0; i < colCount; i++) {
      const u = i / colCount;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      const yaw = Math.atan2(t.x, t.z);
      const gY = getGroundHeight(p.x, p.z);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);

      dummy.position.set(p.x, gY + clearanceM - 1.55, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      const colH = clearanceM + 1.4;
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + rx * side * 2.95, gY + colH * 0.5 - 1.5, p.z + rz * side * 2.95);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, colH, 1);
        dummy.updateMatrix();
        colInst.setMatrixAt(cIdx++, dummy.matrix);
      }

      if (i % 3 === 0 && sIdx < sigCount) {
        dummy.position.set(p.x + rx * 2.95, gY + clearanceM + 2.8, p.z + rz * 2.95);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sigInst.setMatrixAt(sIdx++, dummy.matrix);
      }
    }
    colInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    sigInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    sigInst.computeBoundingSphere();
    colInst.frustumCulled = false;
    capInst.frustumCulled = false;
    sigInst.frustumCulled = false;
    group.add(colInst, capInst, sigInst);

    return { curve, length: len, elevFn };
  };

  const downtownEl = buildElevatedViaduct(downtownElCurve3D, DOWNTOWN_EL_TRACK_POINTS, 11.2);
  const harborEl = buildElevatedViaduct(harborElCurve3D, HARBOR_EL_TRACK_POINTS, 12.4);

  // Live Animated Stainless-Steel Fairhaven Metro Trains gliding overhead on Line 2 & Line 3!
  const buildElMetroTrain = (
    line: { curve: THREE.CatmullRomCurve3; length: number; elevFn: (x: number, z: number) => number },
    startU: number,
    direction: 1 | -1,
    stripeHex: number,
    speedMs = 28,
  ) => {
    const cars: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const car = buildTrainCarMesh(i === 0, 0xcbd5e1, 0x1e293b, stripeHex);
      group.add(car);
      cars.push(car);
    }
    return { line, u: startU, direction, speedMs, cars, spacingM: 16.5 };
  };

  const elTrains = [
    buildElMetroTrain(downtownEl, 0.12, 1, 0x2563eb, 28), // Line 2: Fairhaven Downtown Blue Line El
    buildElMetroTrain(downtownEl, 0.62, -1, 0xe62e2d, 29), // Line 2: Fairhaven Express Red Line El
    buildElMetroTrain(harborEl, 0.25, 1, 0x10b981, 31), // Line 3: Fairhaven Harbor Green Line El
  ];

  // Reusable zero-GC temp vectors for per-frame train alignment (surface + elevated!)
  const _pt = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  let flashClock = 0;

  const positionTrainCars = (train: AnimatedTrain) => {
    const spacingU = train.carSpacingM / RAILWAY_LENGTH;
    for (let i = 0; i < train.cars.length; i++) {
      const carU = (((train.u - i * spacingU * train.direction) % 1) + 1) % 1;
      railwayCurve3D.getPointAt(carU, _pt);
      railwayCurve3D.getTangentAt(carU, _tan);
      const fwdX = _tan.x * train.direction;
      const fwdZ = _tan.z * train.direction;
      const heading = Math.atan2(fwdX, fwdZ);
      const yCenter = getGroundHeight(_pt.x, _pt.z);
      const yAhead = getGroundHeight(_pt.x + fwdX * 6, _pt.z + fwdZ * 6);
      const yBehind = getGroundHeight(_pt.x - fwdX * 6, _pt.z - fwdZ * 6);
      const slopePitch = -Math.atan2(yAhead - yBehind, 12);

      const car = train.cars[i];
      car.position.set(_pt.x, yCenter, _pt.z);
      car.rotation.set(slopePitch, heading, 0, 'YXZ');
      if (i === 0) {
        train.marker.x = _pt.x;
        train.marker.z = _pt.z;
        train.marker.heading = heading;
      }
    }
  };

  const positionElTrainCars = (elTrain: (typeof elTrains)[number]) => {
    const spacingU = elTrain.spacingM / elTrain.line.length;
    for (let i = 0; i < elTrain.cars.length; i++) {
      const carU = (((elTrain.u - i * spacingU * elTrain.direction) % 1) + 1) % 1;
      elTrain.line.curve.getPointAt(carU, _pt);
      elTrain.line.curve.getTangentAt(carU, _tan);
      const fwdX = _tan.x * elTrain.direction;
      const fwdZ = _tan.z * elTrain.direction;
      const heading = Math.atan2(fwdX, fwdZ);
      const yCenter = elTrain.line.elevFn(_pt.x, _pt.z);
      const yAhead = elTrain.line.elevFn(_pt.x + fwdX * 6, _pt.z + fwdZ * 6);
      const yBehind = elTrain.line.elevFn(_pt.x - fwdX * 6, _pt.z - fwdZ * 6);
      const slopePitch = -Math.atan2(yAhead - yBehind, 12);

      const car = elTrain.cars[i];
      car.position.set(_pt.x, yCenter, _pt.z);
      car.rotation.set(slopePitch, heading, 0, 'YXZ');
    }
  };

  // Initial placement
  for (const train of trains) {
    positionTrainCars(train);
  }
  for (const elTrain of elTrains) {
    positionElTrainCars(elTrain);
  }

  const circularTrackDistM = (uA: number, uB: number): number => {
    let diff = Math.abs(uA - uB);
    if (diff > 0.5) diff = 1 - diff;
    return diff * RAILWAY_LENGTH;
  };

  const update = (dt: number) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    flashClock += safeDt;

    // Pulse NYC El track signals subtly
    elSignalGreenMat.color.setHex(Math.sin(flashClock * 1.4) > -0.6 ? 0x22c55e : 0xf59e0b);
    void elSignalRedMat;

    for (const train of trains) {
      if (train.stationCooldownSec > 0) {
        train.stationCooldownSec = Math.max(0, train.stationCooldownSec - safeDt);
      }

      // Smoothly decelerate into Fairhaven Grand Central Station, dwell briefly, then depart!
      const distToStation = circularTrackDistM(train.u, STATION_U);
      if (train.stationWaitSec > 0) {
        train.stationWaitSec = Math.max(0, train.stationWaitSec - safeDt);
        train.currentSpeedMs = THREE.MathUtils.damp(train.currentSpeedMs, 0, 6, safeDt);
        if (train.stationWaitSec === 0) {
          train.stationCooldownSec = 32;
        }
      } else if (train.stationCooldownSec === 0 && distToStation < 145) {
        if (distToStation < 10) {
          train.stationWaitSec = 5.5;
          train.currentSpeedMs = 0;
        } else {
          const targetSpd = Math.max(5.5, (distToStation / 145) * train.cruiseSpeedMs);
          train.currentSpeedMs = THREE.MathUtils.damp(train.currentSpeedMs, targetSpd, 4.2, safeDt);
        }
      } else {
        train.currentSpeedMs = THREE.MathUtils.damp(
          train.currentSpeedMs,
          train.cruiseSpeedMs,
          1.4,
          safeDt,
        );
      }

      train.u = (((train.u + (train.currentSpeedMs * safeDt * train.direction) / RAILWAY_LENGTH) % 1) + 1) % 1;
      positionTrainCars(train);
    }

    // Advance Overhead Elevated Metro Trains continuously along Line 2 & Line 3!
    for (const elTrain of elTrains) {
      elTrain.u = (((elTrain.u + (elTrain.speedMs * safeDt * elTrain.direction) / elTrain.line.length) % 1) + 1) % 1;
      positionElTrainCars(elTrain);
    }

    // Animate Railroad Level Crossings (lowering boom gates & alternating flashing crimson warning lights!)
    const blinkLeft = Math.sin(flashClock * 9.5) > 0;
    for (let i = 0; i < crossings.length; i++) {
      const cr = crossings[i];
      let trainNear = false;
      for (let t = 0; t < trains.length; t++) {
        if (circularTrackDistM(trains[t].u, cr.uTrack) < 260) {
          trainNear = true;
          break;
        }
      }

      const targetGate = trainNear ? Math.PI * 0.47 : 0;
      cr.gateAngle = THREE.MathUtils.damp(cr.gateAngle, targetGate, 4.5, safeDt);
      for (let g = 0; g < cr.gatePivots.length; g++) {
        cr.gatePivots[g].rotation.z = cr.gateAngle;
      }

      if (trainNear) {
        cr.lampLeftMat.color.setHex(blinkLeft ? 0xff1e38 : 0x3b0b10);
        cr.lampRightMat.color.setHex(blinkLeft ? 0x3b0b10 : 0xff1e38);
      } else {
        cr.lampLeftMat.color.setHex(0x280d12);
        cr.lampRightMat.color.setHex(0x280d12);
      }
    }
  };

  const markerList = trains.map((t) => t.marker);

  return {
    group,
    stationPos: RAILWAY_STATION_POS,
    trackPoints: RAILWAY_TRACK_POINTS,
    freightJumpRamps,
    update,
    getTrainMarkers: () => markerList,
  };
}
