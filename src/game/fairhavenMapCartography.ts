import {
  EDGE_POLYLINES,
  getBiomeAt,
  projectOntoRoadNetwork,
  uvToWorld,
  WORLD_SIZE,
  type BiomeId,
} from './rockportGraph';

export interface MapPoint {
  x: number;
  z: number;
}

export interface CityBlockFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
  biome: BiomeId;
}

export interface MapBuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number; // extrusion height in meters (12..125)
  rot: number;
  kind: 'skyscraper' | 'midrise' | 'warehouse' | 'residential' | 'civic';
  roofColor: string;
  wallColor: string;
  wallShadeColor: string;
  rimColor: string;
}

export interface ParkZonePolygon {
  id: string;
  name: string;
  points: MapPoint[];
  fill: string;
  stroke: string;
}

export interface ContourLoop {
  points: MapPoint[];
  elevationM: number;
  major: boolean;
}

export interface HarborPier {
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
}

export interface HighwayShieldMarker {
  code: string;
  x: number;
  z: number;
  variant: 'interstate' | 'state';
}

export interface FairhavenCartographyData {
  coastPolygon: MapPoint[];
  coastShallowPolygon: MapPoint[];
  coastDeepPolygon: MapPoint[];
  riverPoints: MapPoint[];
  harborCenter: MapPoint;
  harborPiers: HarborPier[];
  parks: ParkZonePolygon[];
  contours: ContourLoop[];
  blocks: CityBlockFootprint[];
  buildings: MapBuildingFootprint[];
  highwayShields: HighwayShieldMarker[];
}

function seeded(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// Exact 1-to-1 water test matching Fairhaven 3D world (Bay, Ocean, Camden Harbor Inlet, Fairhaven River)
const HARBOR_CENTER = uvToWorld(0.706, 0.765);
const HARBOR_COS = Math.cos(-0.16);
const HARBOR_SIN = Math.sin(-0.16);

export const FAIRHAVEN_RIVER_POINTS: MapPoint[] = [
  uvToWorld(0.0, 0.575),
  uvToWorld(0.18, 0.568),
  uvToWorld(0.36, 0.585),
  uvToWorld(0.49, 0.602),
  uvToWorld(0.56, 0.645),
  uvToWorld(0.70, 0.68),
];

export function isPointInFairhavenMapWater(x: number, z: number, marginM = 0): boolean {
  const uvX = x / WORLD_SIZE + 0.5;
  const uvZ = z / WORLD_SIZE + 0.5;
  const mUv = marginM / WORLD_SIZE;
  if (uvX > 0.902 - mUv || uvX < 0.022 + mUv || uvZ < 0.022 + mUv || uvZ > 0.955 - mUv) {
    return true;
  }
  if (uvZ > 0.878 - mUv && uvX > 0.535 - mUv) return true;

  // Camden Harbor Shipping Inlet (rotated ellipse/rect)
  const hdx = x - HARBOR_CENTER.x;
  const hdz = z - HARBOR_CENTER.z;
  const hlx = hdx * HARBOR_COS - hdz * HARBOR_SIN;
  const hlz = hdx * HARBOR_SIN + hdz * HARBOR_COS;
  if (Math.abs(hlx) < 390 + marginM && Math.abs(hlz) < 960 + marginM) return true;

  // Fairhaven River curved channel
  const riverRad = 152 + marginM;
  const riverRadSq = riverRad * riverRad;
  for (let i = 0; i < FAIRHAVEN_RIVER_POINTS.length - 1; i++) {
    const a = FAIRHAVEN_RIVER_POINTS[i];
    const b = FAIRHAVEN_RIVER_POINTS[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
    const cx = a.x + abx * t;
    const cz = a.z + abz * t;
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < riverRadSq) return true;
  }
  return false;
}

function makeOrganicLoop(
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  rot: number,
  seed: number,
  segments = 24,
): MapPoint[] {
  const pts: MapPoint[] = [];
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const wobble =
      1 +
      0.11 * Math.sin(a * 3 + seed) +
      0.06 * Math.cos(a * 5 - seed * 1.7) +
      0.04 * Math.sin(a * 2 + seed * 0.5);
    const lx = Math.cos(a) * rx * wobble;
    const lz = Math.sin(a) * rz * wobble;
    pts.push({
      x: cx + lx * cosR - lz * sinR,
      z: cz + lx * sinR + lz * cosR,
    });
  }
  return pts;
}

let cachedCartography: FairhavenCartographyData | null = null;

export function getFairhavenCartographyData(): FairhavenCartographyData {
  if (cachedCartography) return cachedCartography;

  // 1. Fairhaven Bay, East Ocean & South Harbor Coastline Polygons (with bathymetry depth contours)
  const coastUvs: Array<[number, number]> = [
    [0.904, 0],
    [1, 0],
    [1, 1],
    [0.488, 1],
    [0.506, 0.938],
    [0.542, 0.892],
    [0.64, 0.882],
    [0.735, 0.876],
    [0.855, 0.872],
    [0.934, 0.856],
    [0.958, 0.64],
    [0.942, 0.49],
    [0.916, 0.35],
    [0.909, 0.16],
  ];
  const coastPolygon = coastUvs.map(([u, v]) => uvToWorld(u, v));

  const coastShallowPolygon = coastUvs.map(([u, v]) => {
    const su = u >= 0.99 || u <= 0.50 ? u : Math.min(0.99, u + 0.018);
    const sv = v >= 0.99 || v <= 0.01 ? v : v > 0.82 ? Math.min(0.99, v + 0.018) : v;
    return uvToWorld(su, sv);
  });

  const coastDeepPolygon = coastUvs.map(([u, v]) => {
    const du = u >= 0.99 || u <= 0.50 ? u : Math.min(0.99, u + 0.044);
    const dv = v >= 0.99 || v <= 0.01 ? v : v > 0.82 ? Math.min(0.99, v + 0.042) : v;
    return uvToWorld(du, dv);
  });

  // 2. Concrete Harbor Docks & Shipping Piers jutting into Camden Bay & Inlet
  const harborPiers: HarborPier[] = [
    { ...uvToWorld(0.668, 0.72), w: 190, d: 44, rot: -0.16 },
    { ...uvToWorld(0.674, 0.775), w: 220, d: 48, rot: -0.16 },
    { ...uvToWorld(0.680, 0.832), w: 205, d: 44, rot: -0.16 },
    { ...uvToWorld(0.746, 0.742), w: 175, d: 42, rot: -0.16 },
    { ...uvToWorld(0.752, 0.808), w: 195, d: 46, rot: -0.16 },
    { ...uvToWorld(0.915, 0.58), w: 190, d: 46, rot: 0.08 },
    { ...uvToWorld(0.922, 0.65), w: 220, d: 52, rot: 0.04 },
    { ...uvToWorld(0.84, 0.885), w: 54, d: 185, rot: 0.05 },
    { ...uvToWorld(0.78, 0.888), w: 50, d: 165, rot: -0.04 },
  ];

  // 3. Dark-Olive / Emerald Park & Woodland Zones (#111F1B)
  const parks: ParkZonePolygon[] = [
    {
      id: 'observatory_hills_park',
      name: 'Observatory Hills Reserve',
      points: makeOrganicLoop(uvToWorld(0.24, 0.16).x, uvToWorld(0.24, 0.16).z, 980, 620, -0.18, 1.4),
      fill: '#111F1B',
      stroke: 'rgba(34, 78, 62, 0.45)',
    },
    {
      id: 'hillside_switchback_woods',
      name: 'Hillside Switchback Park',
      points: makeOrganicLoop(uvToWorld(0.14, 0.36).x, uvToWorld(0.14, 0.36).z, 760, 660, 0.25, 3.1),
      fill: '#111F1B',
      stroke: 'rgba(34, 78, 62, 0.42)',
    },
    {
      id: 'canyon_summit_ridge',
      name: 'Canyon Summit Ridge',
      points: makeOrganicLoop(uvToWorld(0.68, 0.17).x, uvToWorld(0.68, 0.17).z, 860, 560, 0.12, 5.2),
      fill: '#12211C',
      stroke: 'rgba(42, 86, 68, 0.44)',
    },
    {
      id: 'coastal_bluff_greenbelt',
      name: 'Coastal Bluff Park',
      points: makeOrganicLoop(uvToWorld(0.82, 0.34).x, uvToWorld(0.82, 0.34).z, 540, 640, -0.22, 7.6),
      fill: '#111F1B',
      stroke: 'rgba(34, 78, 62, 0.42)',
    },
    {
      id: 'midtown_central_park',
      name: 'Fairhaven Commons',
      points: makeOrganicLoop(uvToWorld(0.38, 0.44).x, uvToWorld(0.38, 0.44).z, 540, 380, 0.08, 9.4),
      fill: '#11211C',
      stroke: 'rgba(38, 92, 72, 0.48)',
    },
    {
      id: 'downtown_river_greenway',
      name: 'Riverfront Promenade',
      points: makeOrganicLoop(uvToWorld(0.16, 0.65).x, uvToWorld(0.16, 0.65).z, 520, 290, 0.14, 11.2),
      fill: '#101E1A',
      stroke: 'rgba(34, 78, 62, 0.4)',
    },
  ];

  // 4. Faint Topographic Elevation Contour Rings around Hillside Switchbacks, Canyon Summit & Observatory Hills
  const contours: ContourLoop[] = [];
  const hillPeaks: Array<{ u: number; v: number; rx: number; rz: number; rot: number; rings: number; seed: number }> = [
    { u: 0.21, v: 0.15, rx: 1180, rz: 740, rot: -0.22, rings: 5, seed: 2.1 }, // Observatory Hills
    { u: 0.12, v: 0.37, rx: 880, rz: 760, rot: 0.3, rings: 4, seed: 4.7 }, // Hillside Switchbacks
    { u: 0.67, v: 0.16, rx: 1080, rz: 660, rot: 0.15, rings: 5, seed: 6.3 }, // Canyon Summit
    { u: 0.81, v: 0.29, rx: 660, rz: 520, rot: -0.28, rings: 3, seed: 8.9 }, // Coastal Cliff Overlook
    { u: 0.44, v: 0.21, rx: 720, rz: 480, rot: 0.05, rings: 3, seed: 10.5 }, // North Ridge
  ];
  for (const peak of hillPeaks) {
    const center = uvToWorld(peak.u, peak.v);
    for (let r = 0; r < peak.rings; r++) {
      const frac = 1 - r / (peak.rings + 0.4);
      contours.push({
        points: makeOrganicLoop(
          center.x,
          center.z,
          peak.rx * frac,
          peak.rz * frac,
          peak.rot,
          peak.seed + r * 0.4,
          28,
        ),
        elevationM: 40 + r * 35,
        major: r % 2 === 0,
      });
    }
  }

  // 5. Realistic Dark Urban City Blocks (#12161F) & 2.5D Building Footprints (#181E2A)
  const blocks: CityBlockFootprint[] = [];
  const buildings: MapBuildingFootprint[] = [];

  // Deterministic grid sampling across Fairhaven land parcels (strictly outside water & roads!)
  const step = 300;
  let idx = 1;
  for (let gx = -4450; gx <= 4250; gx += step) {
    for (let gz = -4450; gz <= 4250; gz += step) {
      idx++;
      const jx = (seeded(idx * 13.7) - 0.5) * 84;
      const jz = (seeded(idx * 29.3) - 0.5) * 84;
      const x = gx + jx;
      const z = gz + jz;

      if (isPointInFairhavenMapWater(x, z, 95)) continue;

      const proj = projectOntoRoadNetwork(x, z, true);
      if (proj.dist < 88) continue;

      const biome = getBiomeAt(x, z);
      const roadAngle = Math.atan2(proj.dirZ, proj.dirX);
      // Snap block rotation cleanly to nearby street grid orientation
      const rot = proj.dist < 480 ? roadAngle : (seeded(idx * 7.1) - 0.5) * 0.25;

      // Urban density depends on district: Downtown & Camden Docks are super dense; Hillside is lighter near peaks
      const densityRoll = seeded(idx * 41.9);
      const isDowntown = biome === 'downtown';
      const isDocks = biome === 'camden';
      const isCoastal = biome === 'graypoint';

      if (!isDowntown && !isDocks && densityRoll > 0.62) continue;
      if (isCoastal && densityRoll > 0.48) continue;

      const maxHalf = Math.min(118, Math.max(46, proj.dist - 52));
      const bw = Math.min(maxHalf * 1.55, (isDowntown ? 135 : isDocks ? 165 : 115) + seeded(idx * 17.3) * 58);
      const bd = Math.min(maxHalf * 1.45, (isDowntown ? 115 : isDocks ? 120 : 95) + seeded(idx * 23.1) * 52);

      // Don't drop a block if its corners enter water
      if (isPointInFairhavenMapWater(x + bw * 0.45, z + bd * 0.45, 35)) continue;
      if (isPointInFairhavenMapWater(x - bw * 0.45, z - bd * 0.45, 35)) continue;

      blocks.push({ x, z, w: bw, d: bd, rot, biome });

      // Subdivide each urban block into 1–3 crisp 2.5D architectural building footprints!
      const subCount = isDowntown ? (densityRoll < 0.55 ? 3 : 2) : isDocks ? 2 : densityRoll < 0.35 ? 2 : 1;
      for (let s = 0; s < subCount; s++) {
        const subSeed = idx * 101 + s * 37;
        const offLocalX =
          subCount === 1
            ? 0
            : subCount === 2
              ? (s === 0 ? -0.24 : 0.24) * bw
              : (s - 1) * 0.28 * bw;
        const offLocalZ = subCount === 3 && s === 1 ? -0.12 * bd : (seeded(subSeed * 3.3) - 0.5) * 0.22 * bd;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const bx = x + offLocalX * cosR - offLocalZ * sinR;
        const bz = z + offLocalX * sinR + offLocalZ * cosR;

        const bProj = projectOntoRoadNetwork(bx, bz, true);
        if (bProj.dist < 62 || isPointInFairhavenMapWater(bx, bz, 40)) continue;

        const fw = Math.max(30, (bw / subCount) * (0.64 + seeded(subSeed * 5.7) * 0.22));
        const fd = Math.max(28, bd * (0.56 + seeded(subSeed * 8.1) * 0.26));

        let kind: MapBuildingFootprint['kind'] = 'midrise';
        let h = 24;
        let roofColor = '#181E2A';
        let wallColor = '#111622';
        let wallShadeColor = '#0C101A';
        let rimColor = 'rgba(148, 163, 184, 0.22)';

        if (isDowntown) {
          const tallRoll = seeded(subSeed * 19.1);
          if (tallRoll > 0.36) {
            kind = 'skyscraper';
            h = 56 + seeded(subSeed * 27.3) * 74;
            roofColor = tallRoll > 0.72 ? '#1F283A' : '#1A2232';
            wallColor = '#121826';
            wallShadeColor = '#0D121E';
            rimColor = tallRoll > 0.72 ? 'rgba(56, 189, 248, 0.26)' : 'rgba(148, 163, 184, 0.25)';
          } else {
            kind = 'civic';
            h = 34 + seeded(subSeed * 21.7) * 28;
            roofColor = '#1B2230';
            wallColor = '#121722';
            wallShadeColor = '#0D111A';
            rimColor = 'rgba(148, 163, 184, 0.22)';
          }
        } else if (isDocks) {
          kind = 'warehouse';
          h = 16 + seeded(subSeed * 15.9) * 18;
          roofColor = '#181E28';
          wallColor = '#11151E';
          wallShadeColor = '#0B0F17';
          rimColor = 'rgba(217, 119, 6, 0.20)';
        } else {
          kind = 'residential';
          h = 15 + seeded(subSeed * 11.3) * 24;
          roofColor = '#171D29';
          wallColor = '#101520';
          wallShadeColor = '#0B0F18';
          rimColor = 'rgba(148, 163, 184, 0.16)';
        }

        buildings.push({
          x: bx,
          z: bz,
          w: fw,
          d: fd,
          h,
          rot,
          kind,
          roofColor,
          wallColor,
          wallShadeColor,
          rimColor,
        });
      }
    }
  }

  // 6. Authentic Highway Route Shield Markers (I-95, HWY 1, HWY 99) anchored directly on actual highway edges
  const highwayShields: HighwayShieldMarker[] = [];
  const shieldTargets: Array<{ match: RegExp; code: string; variant: 'interstate' | 'state' }> = [
    { match: /Fairhaven East Expressway|Heritage Heights Hwy/i, code: 'I-95', variant: 'interstate' },
    { match: /Fairhaven Coast Highway|Coastal Overlook Hwy|Oceanview Parkway/i, code: 'HWY 1', variant: 'state' },
    { match: /Highway 99/i, code: 'HWY 99', variant: 'state' },
  ];
  for (const target of shieldTargets) {
    let placed = 0;
    for (const edge of EDGE_POLYLINES) {
      if (!edge.isHighway || edge.isTunnel || edge.isBridge || edge.points.length < 3) continue;
      if (!target.match.test(edge.streetName)) continue;
      const mid = edge.points[Math.floor(edge.points.length * 0.5)];
      const tooClose = highwayShields.some(
        (s) => Math.hypot(s.x - mid.x, s.z - mid.z) < 1550,
      );
      if (tooClose) continue;
      highwayShields.push({
        code: target.code,
        x: mid.x,
        z: mid.z,
        variant: target.variant,
      });
      placed++;
      if (placed >= 2) break;
    }
  }

  cachedCartography = {
    coastPolygon,
    coastShallowPolygon,
    coastDeepPolygon,
    riverPoints: FAIRHAVEN_RIVER_POINTS,
    harborCenter: HARBOR_CENTER,
    harborPiers,
    parks,
    contours,
    blocks,
    buildings,
    highwayShields,
  };
  return cachedCartography;
}

// ──────────────────────────────────────────────────────────────────────────────
// True 45° 2.5D Tilted Navigation Camera Projection (Apple Maps / NFS GPS Style)
// ──────────────────────────────────────────────────────────────────────────────
export interface Perspective25DParams {
  w: number;
  h: number;
  camX: number;
  camZ: number;
  rotRad: number; // rotation applied to world -> screen-aligned local coords (0 = north up, -heading - PI/2 = heading up)
  pxPerMeter: number;
  anchorYRatio: number; // 0.68 for Forward Nav, 0.56 for Street View
  tiltCompression: number; // ~0.68 (~45° pitch foreshortening)
  perspStrength: number; // subtle perspective convergence toward top horizon
}

export interface Projected25DPoint {
  sx: number;
  sy: number;
  scale: number; // perspective scale multiplier (>1 near bottom, <1 near top horizon)
  depth: number; // signed screen-forward depth (negative = further ahead toward top)
  visible: boolean;
}

export function projectWorldTo25D(
  wx: number,
  wz: number,
  elevM: number,
  p: Perspective25DParams,
): Projected25DPoint {
  const cosR = Math.cos(p.rotRad);
  const sinR = Math.sin(p.rotRad);
  const dx = (wx - p.camX) * p.pxPerMeter;
  const dz = (wz - p.camZ) * p.pxPerMeter;

  // Local rotated planar coords (rx right, ry down-screen where negative is ahead/up)
  const rx = dx * cosR - dz * sinR;
  const ry = dx * sinR + dz * cosR;

  // 45° tilted perspective divide: ahead (ry < 0) shrinks smoothly toward horizon; behind (ry > 0) widens gently
  const focal = Math.max(p.h * 1.15, 520);
  const denom = focal - ry * p.perspStrength;
  if (denom < 75) {
    return { sx: p.w * 0.5, sy: -2000, scale: 0.05, depth: ry, visible: false };
  }
  const perspScale = focal / denom;
  const sx = p.w * 0.5 + rx * perspScale;
  const baseSy = p.h * p.anchorYRatio + ry * p.tiltCompression * perspScale;
  // Extrude vertical elevation upward in screen Y proportional to perspective scale
  const sy = baseSy - elevM * p.pxPerMeter * 0.85 * perspScale;
  return { sx, sy, scale: perspScale, depth: ry, visible: true };
}

export function screenToWorld25D(
  sx: number,
  sy: number,
  p: Perspective25DParams,
): MapPoint {
  const focal = Math.max(p.h * 1.15, 520);
  const dyScreen = sy - p.h * p.anchorYRatio;
  // Solve: dyScreen = ry * tiltCompression * (focal / (focal - ry * perspStrength))
  const denom = p.tiltCompression * focal + dyScreen * p.perspStrength;
  const ry = Math.abs(denom) > 1e-4 ? (dyScreen * focal) / denom : 0;
  const perspScale = focal / Math.max(85, focal - ry * p.perspStrength);
  const rx = (sx - p.w * 0.5) / perspScale;

  // Inverse rotate back to world space
  const cosR = Math.cos(-p.rotRad);
  const sinR = Math.sin(-p.rotRad);
  const dx = (rx * cosR - ry * sinR) / p.pxPerMeter;
  const dz = (rx * sinR + ry * cosR) / p.pxPerMeter;
  return { x: p.camX + dx, z: p.camZ + dz };
}
