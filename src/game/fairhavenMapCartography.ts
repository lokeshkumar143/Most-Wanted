import { DEALERSHIP_POS, SAFEHOUSE_POS } from './data';
import { FAIRHAVEN_POLICE_STATIONS } from './policeStations';
import { RAILWAY_STATION_POS } from './railwaySystem';
import {
  EDGE_POLYLINES,
  getBiomeAt,
  NODE_BY_ID,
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

export type MapThemeMode = 'auto' | 'day' | 'night';

export interface MapThemePalette {
  phase: 'day' | 'sunset' | 'night';
  nightFactor: number; // 0 = bright day, 0.5 = golden hour, 1 = full night
  oceanBg: string;
  landBase: string;
  districtHillside: string;
  districtDowntown: string;
  districtCoastal: string;
  districtDocks: string;
  waterfrontApron: string;
  waterfrontBorder: string;
  waterDeep: string;
  waterMid: string;
  waterShallow: string;
  waterShoreline: string;
  riverCore: string;
  pierFill: string;
  pierBorder: string;
  parkFill: string;
  parkAltFill: string;
  parkBorder: string;
  contourMajor: string;
  contourMinor: string;
  contourShade: string;
  gridLine: string;
  blockFill: string;
  blockBorder: string;
  // Color-coded 3D building materials
  towerRoof: string;
  towerWall: string;
  towerShade: string;
  towerRim: string;
  civicRoof: string;
  civicWall: string;
  civicShade: string;
  civicRim: string;
  warehouseRoof: string;
  warehouseWall: string;
  warehouseShade: string;
  warehouseRim: string;
  residentialRoof: string;
  residentialWall: string;
  residentialShade: string;
  residentialRim: string;
  buildingShadow: string;
  shadowDirX: number;
  shadowDirY: number;
  // Road hierarchy
  localCasing: string;
  localDeck: string;
  localCenterline: string;
  avenueCasing: string;
  avenueDeck: string;
  avenueCenterline: string;
  industrialDeck: string;
  highwayCasing: string;
  highwayBorder: string;
  highwayDeck: string;
  highwayMedian: string;
  highwayHighlight: string;
  shortcutCasing: string;
  shortcutDeck: string;
  bridgeShadow: string;
  bridgePierFill: string;
  bridgePierBorder: string;
  bridgeTruss: string;
  bridgeDeck: string;
  bridgeHighwayDeck: string;
  tunnelCasing: string;
  tunnelDeck: string;
  tunnelDash: string;
  tunnelPortalBg: string;
  tunnelPortalStroke: string;
  basementStroke: string;
  railBallast: string;
  railTies: string;
  railCore: string;
  junctionFill: string;
  // Active GPS route ribbon
  routeColor: string;
  routeGlow: string;
  routeCasing: string;
  routeCore: string;
  brakingGlow: string;
  brakingStroke: string;
  // Typography & horizon fog
  labelHalo: string;
  districtText: string;
  districtSubText: string;
  waterLabelText: string;
  highwayLabelText: string;
  bridgeLabelText: string;
  tunnelLabelText: string;
  streetLabelText: string;
  landmarkLabelText: string;
  horizonTop: string;
  horizonMid: string;
  horizonBottom: string;
  pinBg: string;
  playerGlow: string;
  playerStroke: string;
  playerFill: string;
}

export interface SpecialLandmarkFootprint {
  id: string;
  name: string;
  shortCode: string;
  kind: 'station' | 'police' | 'hospital' | 'safehouse' | 'dealership';
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  accent: string;
}

export interface FairhavenCartographyData {
  coastPolygon: MapPoint[];
  coastShallowPolygon: MapPoint[];
  coastDeepPolygon: MapPoint[];
  waterfrontApronPolygon: MapPoint[];
  riverPoints: MapPoint[];
  harborCenter: MapPoint;
  harborPiers: HarborPier[];
  parks: ParkZonePolygon[];
  contours: ContourLoop[];
  blocks: CityBlockFootprint[];
  buildings: MapBuildingFootprint[];
  highwayShields: HighwayShieldMarker[];
  specialLandmarks: SpecialLandmarkFootprint[];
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

  // Sandy beach & concrete waterfront promenade apron hugging the coastline
  const waterfrontApronPolygon = coastUvs.map(([u, v]) => {
    const au = u >= 0.99 || u <= 0.50 ? u : Math.max(0.47, u - 0.016);
    const av = v >= 0.99 || v <= 0.01 ? v : v > 0.82 ? Math.max(0.84, v - 0.016) : v;
    return uvToWorld(au, av);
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

  // 7. Distinct Iconic Fairhaven Architectural Landmark Footprints (Grand Central, 3 FPD Precincts, Hospital, Safehouse, Car Lot)
  const hospNode = NODE_BY_ID.dt_east_hwy ?? uvToWorld(0.46, 0.72);
  const policeStationLandmarks: SpecialLandmarkFootprint[] = FAIRHAVEN_POLICE_STATIONS.map((st) => ({
    id: st.id,
    name: st.name,
    shortCode: 'PD',
    kind: 'police',
    x: st.x,
    z: st.z,
    w: st.id === 'central_pd_hq' ? 165 : 140,
    d: st.id === 'central_pd_hq' ? 120 : 105,
    h: st.id === 'central_pd_hq' ? 54 : 40,
    rot: st.yaw,
    accent: '#2563EB',
  }));
  const specialLandmarks: SpecialLandmarkFootprint[] = [
    {
      id: 'grand_central_station',
      name: 'Grand Central Station',
      shortCode: 'M',
      kind: 'station',
      x: RAILWAY_STATION_POS.x,
      z: RAILWAY_STATION_POS.z,
      w: 220,
      d: 130,
      h: 44,
      rot: 0.06,
      accent: '#D97706',
    },
    ...policeStationLandmarks,
    {
      id: 'fairhaven_general_hospital',
      name: 'Fairhaven General Hospital',
      shortCode: 'H',
      kind: 'hospital',
      x: hospNode.x + 120,
      z: hospNode.z - 75,
      w: 165,
      d: 120,
      h: 64,
      rot: -0.04,
      accent: '#DC2626',
    },
    {
      id: 'hillside_safehouse_hub',
      name: 'Hillside Safehouse',
      shortCode: 'SH',
      kind: 'safehouse',
      x: SAFEHOUSE_POS.x,
      z: SAFEHOUSE_POS.z,
      w: 130,
      d: 96,
      h: 28,
      rot: 0.08,
      accent: '#0891B2',
    },
    {
      id: 'fairhaven_car_lot',
      name: 'Fairhaven Car Lot',
      shortCode: 'CL',
      kind: 'dealership',
      x: DEALERSHIP_POS.x,
      z: DEALERSHIP_POS.z,
      w: 145,
      d: 105,
      h: 32,
      rot: -0.05,
      accent: '#16A34A',
    },
  ];

  cachedCartography = {
    coastPolygon,
    coastShallowPolygon,
    coastDeepPolygon,
    waterfrontApronPolygon,
    riverPoints: FAIRHAVEN_RIVER_POINTS,
    harborCenter: HARBOR_CENTER,
    harborPiers,
    parks,
    contours,
    blocks,
    buildings,
    highwayShields,
    specialLandmarks,
  };
  return cachedCartography;
}

// ──────────────────────────────────────────────────────────────────────────────
// Real-Time Full-Color Cartographic Theme System (Daylight / Golden Hour / Night)
// ──────────────────────────────────────────────────────────────────────────────
type Rgba = [number, number, number, number];

function parseColor(c: string): Rgba {
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
  }
  return [0, 0, 0, 1];
}

function lerpColor(a: string, b: string, t: number): string {
  const ct = Math.max(0, Math.min(1, t));
  if (ct <= 0.001) return a;
  if (ct >= 0.999) return b;
  const ca = parseColor(a);
  const cb = parseColor(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * ct);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * ct);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * ct);
  const al = ca[3] + (cb[3] - ca[3]) * ct;
  if (al >= 0.995) {
    return `rgb(${r}, ${g}, ${bl})`;
  }
  return `rgba(${r}, ${g}, ${bl}, ${al.toFixed(3)})`;
}

const DAY_PALETTE: MapThemePalette = {
  phase: 'day',
  nightFactor: 0,
  oceanBg: '#6EBDF7',
  landBase: '#F2EFE9',
  districtHillside: '#EFECE3',
  districtDowntown: '#F4F1EB',
  districtCoastal: '#EDE9DF',
  districtDocks: '#E9E6E0',
  waterfrontApron: '#E7DEC9',
  waterfrontBorder: '#D4C7AD',
  waterDeep: '#59ADF0',
  waterMid: '#7CC4FA',
  waterShallow: '#9AD4FC',
  waterShoreline: '#499CE2',
  riverCore: '#69B8F5',
  pierFill: '#DCD7CE',
  pierBorder: '#A8A298',
  parkFill: '#B8E6B3',
  parkAltFill: '#A8DFAA',
  parkBorder: '#84CA84',
  contourMajor: 'rgba(72, 118, 72, 0.25)',
  contourMinor: 'rgba(92, 134, 88, 0.14)',
  contourShade: 'rgba(255, 255, 255, 0.26)',
  gridLine: 'rgba(100, 116, 139, 0.08)',
  blockFill: '#EAE6DD',
  blockBorder: '#D6D0C4',
  towerRoof: '#B8D4EA',
  towerWall: '#8BAEC9',
  towerShade: '#6B8FAD',
  towerRim: '#EBF5FC',
  civicRoof: '#E2DDD5',
  civicWall: '#CBC4B8',
  civicShade: '#B4ACA0',
  civicRim: '#FAF8F4',
  warehouseRoof: '#D0D6DE',
  warehouseWall: '#B1BAC6',
  warehouseShade: '#959FA9',
  warehouseRim: '#EDF0F4',
  residentialRoof: '#E6E0D6',
  residentialWall: '#D2CABD',
  residentialShade: '#BDB4A6',
  residentialRim: '#F8F5F0',
  buildingShadow: 'rgba(34, 48, 66, 0.20)',
  shadowDirX: 0.72,
  shadowDirY: 0.85,
  localCasing: '#CBD5E1',
  localDeck: '#F6F7F9',
  localCenterline: 'rgba(148, 163, 184, 0.35)',
  avenueCasing: '#CBD5E1',
  avenueDeck: '#FFFFFF',
  avenueCenterline: 'rgba(148, 163, 184, 0.45)',
  industrialDeck: '#E8ECEF',
  highwayCasing: '#B45309',
  highwayBorder: '#D97706',
  highwayDeck: '#FBBF24',
  highwayMedian: '#D97706',
  highwayHighlight: '#FEF3C7',
  shortcutCasing: '#92400E',
  shortcutDeck: '#F59E0B',
  bridgeShadow: 'rgba(18, 42, 74, 0.34)',
  bridgePierFill: '#94A3B8',
  bridgePierBorder: '#475569',
  bridgeTruss: '#475569',
  bridgeDeck: '#9DC0DE',
  bridgeHighwayDeck: '#F6BA32',
  tunnelCasing: '#94A3B8',
  tunnelDeck: '#CBD5E1',
  tunnelDash: '#475569',
  tunnelPortalBg: '#1E293B',
  tunnelPortalStroke: '#0F172A',
  basementStroke: '#059669',
  railBallast: '#D4D8DF',
  railTies: '#64748B',
  railCore: '#475569',
  junctionFill: '#FFFFFF',
  routeColor: '#2563EB',
  routeGlow: 'rgba(37, 99, 235, 0.28)',
  routeCasing: '#FFFFFF',
  routeCore: '#DBEAFE',
  brakingGlow: 'rgba(236, 72, 153, 0.34)',
  brakingStroke: '#DB2777',
  labelHalo: 'rgba(255, 255, 255, 0.94)',
  districtText: '#1E293B',
  districtSubText: '#475569',
  waterLabelText: '#1D6FA5',
  highwayLabelText: '#78350F',
  bridgeLabelText: '#1E3A5F',
  tunnelLabelText: '#334155',
  streetLabelText: '#334155',
  landmarkLabelText: '#0F172A',
  horizonTop: 'rgba(224, 237, 249, 0.95)',
  horizonMid: 'rgba(232, 240, 247, 0.50)',
  horizonBottom: 'rgba(232, 240, 247, 0)',
  pinBg: '#FFFFFF',
  playerGlow: 'rgba(37, 99, 235, 0.24)',
  playerStroke: '#1D4ED8',
  playerFill: '#2563EB',
};

const SUNSET_PALETTE: MapThemePalette = {
  phase: 'sunset',
  nightFactor: 0.45,
  oceanBg: '#327294',
  landBase: '#EAD8C3',
  districtHillside: '#E6D3BC',
  districtDowntown: '#ECDAC6',
  districtCoastal: '#E4CEB4',
  districtDocks: '#DFD0BF',
  waterfrontApron: '#DBBF9E',
  waterfrontBorder: '#C19F7A',
  waterDeep: '#2A6382',
  waterMid: '#3B82A6',
  waterShallow: '#5097B8',
  waterShoreline: '#79BDD9',
  riverCore: '#327598',
  pierFill: '#C7B6A2',
  pierBorder: '#8D7C69',
  parkFill: '#96BA82',
  parkAltFill: '#87AE76',
  parkBorder: '#69915C',
  contourMajor: 'rgba(96, 82, 58, 0.26)',
  contourMinor: 'rgba(112, 92, 66, 0.14)',
  contourShade: 'rgba(255, 224, 182, 0.22)',
  gridLine: 'rgba(116, 88, 62, 0.08)',
  blockFill: '#E1CCB4',
  blockBorder: '#C8B094',
  towerRoof: '#8FAAC2',
  towerWall: '#6E859E',
  towerShade: '#4B5B74',
  towerRim: '#FDE6C4',
  civicRoof: '#D9C3AC',
  civicWall: '#BE9F84',
  civicShade: '#987B68',
  civicRim: '#FBF0E2',
  warehouseRoof: '#BDC0C6',
  warehouseWall: '#999CA6',
  warehouseShade: '#797C89',
  warehouseRim: '#E6DFD6',
  residentialRoof: '#DFC9B1',
  residentialWall: '#C5AA8F',
  residentialShade: '#A68B73',
  residentialRim: '#F7E9D8',
  buildingShadow: 'rgba(58, 36, 56, 0.30)',
  shadowDirX: 1.25,
  shadowDirY: 1.05,
  localCasing: '#BCA58E',
  localDeck: '#F2E7D8',
  localCenterline: 'rgba(148, 122, 96, 0.35)',
  avenueCasing: '#B89E84',
  avenueDeck: '#FDF5EA',
  avenueCenterline: 'rgba(164, 134, 102, 0.42)',
  industrialDeck: '#DFD2C4',
  highwayCasing: '#7C2D12',
  highwayBorder: '#B45309',
  highwayDeck: '#E69B28',
  highwayMedian: '#9A3412',
  highwayHighlight: '#FDE68A',
  shortcutCasing: '#78350F',
  shortcutDeck: '#D97706',
  bridgeShadow: 'rgba(28, 22, 42, 0.42)',
  bridgePierFill: '#8C817A',
  bridgePierBorder: '#474248',
  bridgeTruss: '#475569',
  bridgeDeck: '#6A94B2',
  bridgeHighwayDeck: '#DF9524',
  tunnelCasing: '#7C6E66',
  tunnelDeck: '#A8988D',
  tunnelDash: '#473D38',
  tunnelPortalBg: '#271E26',
  tunnelPortalStroke: '#F59E0B',
  basementStroke: '#10B981',
  railBallast: '#B9A798',
  railTies: '#57534E',
  railCore: '#44403C',
  junctionFill: '#FDF5EA',
  routeColor: '#2563EB',
  routeGlow: 'rgba(37, 99, 235, 0.32)',
  routeCasing: '#FFF7ED',
  routeCore: '#E0F2FE',
  brakingGlow: 'rgba(236, 72, 153, 0.38)',
  brakingStroke: '#EC4899',
  labelHalo: 'rgba(248, 236, 220, 0.92)',
  districtText: '#2A1F1B',
  districtSubText: '#574238',
  waterLabelText: '#BAE6FD',
  highwayLabelText: '#7C2D12',
  bridgeLabelText: '#1E293B',
  tunnelLabelText: '#292524',
  streetLabelText: '#3B2F2A',
  landmarkLabelText: '#1C1917',
  horizonTop: 'rgba(210, 152, 114, 0.92)',
  horizonMid: 'rgba(222, 174, 136, 0.48)',
  horizonBottom: 'rgba(222, 174, 136, 0)',
  pinBg: '#FFF8F0',
  playerGlow: 'rgba(37, 99, 235, 0.28)',
  playerStroke: '#1D4ED8',
  playerFill: '#2563EB',
};

const NIGHT_PALETTE: MapThemePalette = {
  phase: 'night',
  nightFactor: 1,
  oceanBg: '#081529',
  landBase: '#0E141F',
  districtHillside: '#111827',
  districtDowntown: '#0F1622',
  districtCoastal: '#121926',
  districtDocks: '#0E1520',
  waterfrontApron: '#192231',
  waterfrontBorder: '#28364A',
  waterDeep: '#071428',
  waterMid: '#0B1E38',
  waterShallow: '#0F2747',
  waterShoreline: '#38BDF8',
  riverCore: '#081830',
  pierFill: '#1C2536',
  pierBorder: '#3B4D68',
  parkFill: '#132A24',
  parkAltFill: '#10241F',
  parkBorder: '#1F4B3E',
  contourMajor: 'rgba(148, 163, 184, 0.15)',
  contourMinor: 'rgba(148, 163, 184, 0.08)',
  contourShade: 'rgba(56, 189, 248, 0.06)',
  gridLine: 'rgba(148, 163, 184, 0.05)',
  blockFill: '#161D29',
  blockBorder: '#243044',
  towerRoof: '#1E334D',
  towerWall: '#142438',
  towerShade: '#0D1929',
  towerRim: 'rgba(56, 189, 248, 0.42)',
  civicRoof: '#1F2937',
  civicWall: '#151D2B',
  civicShade: '#0E141F',
  civicRim: 'rgba(148, 163, 184, 0.28)',
  warehouseRoof: '#232B38',
  warehouseWall: '#171E29',
  warehouseShade: '#10151E',
  warehouseRim: 'rgba(245, 158, 11, 0.25)',
  residentialRoof: '#1A2230',
  residentialWall: '#121824',
  residentialShade: '#0C111A',
  residentialRim: 'rgba(148, 163, 184, 0.20)',
  buildingShadow: 'rgba(2, 6, 14, 0.65)',
  shadowDirX: 0.72,
  shadowDirY: 0.85,
  localCasing: '#0A0F18',
  localDeck: '#212C3E',
  localCenterline: 'rgba(148, 163, 184, 0.22)',
  avenueCasing: '#0B111C',
  avenueDeck: '#3A4D68',
  avenueCenterline: 'rgba(186, 230, 253, 0.36)',
  industrialDeck: '#272E3B',
  highwayCasing: '#090D16',
  highwayBorder: '#B45309',
  highwayDeck: '#F59E0B',
  highwayMedian: '#78350F',
  highwayHighlight: '#FEF3C7',
  shortcutCasing: '#140F06',
  shortcutDeck: '#D97706',
  bridgeShadow: 'rgba(2, 6, 14, 0.75)',
  bridgePierFill: '#334155',
  bridgePierBorder: '#94A3B8',
  bridgeTruss: '#60A5FA',
  bridgeDeck: '#2563EB',
  bridgeHighwayDeck: '#F59E0B',
  tunnelCasing: 'rgba(6, 10, 18, 0.94)',
  tunnelDeck: 'rgba(30, 58, 86, 0.78)',
  tunnelDash: '#38BDF8',
  tunnelPortalBg: '#050912',
  tunnelPortalStroke: '#38BDF8',
  basementStroke: '#34D399',
  railBallast: 'rgba(15, 23, 36, 0.85)',
  railTies: '#94A3B8',
  railCore: '#CBD5E1',
  junctionFill: '#2C3A50',
  routeColor: '#38F2FF',
  routeGlow: 'rgba(0, 240, 255, 0.42)',
  routeCasing: '#040A14',
  routeCore: '#FFFFFF',
  brakingGlow: 'rgba(255, 0, 127, 0.42)',
  brakingStroke: '#FF2A85',
  labelHalo: 'rgba(7, 11, 20, 0.95)',
  districtText: '#E2E8F0',
  districtSubText: '#94A3B8',
  waterLabelText: '#7DD3FC',
  highwayLabelText: '#FEF3C7',
  bridgeLabelText: '#BAE6FD',
  tunnelLabelText: '#7DD3FC',
  streetLabelText: '#CBD5E1',
  landmarkLabelText: '#F8FAFC',
  horizonTop: 'rgba(7, 13, 25, 0.96)',
  horizonMid: 'rgba(8, 15, 29, 0.56)',
  horizonBottom: 'rgba(8, 15, 29, 0)',
  pinBg: '#0B1220',
  playerGlow: 'rgba(0, 240, 255, 0.35)',
  playerStroke: '#00F0FF',
  playerFill: '#F8FAFC',
};

function lerpPalette(a: MapThemePalette, b: MapThemePalette, t: number): MapThemePalette {
  const ct = Math.max(0, Math.min(1, t));
  const out = { ...a };
  out.nightFactor = a.nightFactor + (b.nightFactor - a.nightFactor) * ct;
  out.shadowDirX = a.shadowDirX + (b.shadowDirX - a.shadowDirX) * ct;
  out.shadowDirY = a.shadowDirY + (b.shadowDirY - a.shadowDirY) * ct;
  out.phase = ct < 0.5 ? a.phase : b.phase;
  const keys = Object.keys(a) as Array<keyof MapThemePalette>;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === 'phase' || k === 'nightFactor' || k === 'shadowDirX' || k === 'shadowDirY') continue;
    (out as Record<string, string | number>)[k] = lerpColor(a[k] as string, b[k] as string, ct);
  }
  return out;
}

export function resolveMapThemePalette(
  mode: MapThemeMode,
  timeOfDayHours: number,
): MapThemePalette {
  if (mode === 'day') return DAY_PALETTE;
  if (mode === 'night') return NIGHT_PALETTE;

  // Normalize 0..24 hour live Fairhaven City clock and smoothly interpolate Day <-> Golden Hour <-> Night
  const h = ((timeOfDayHours % 24) + 24) % 24;
  if (h >= 9.5 && h <= 16.5) return DAY_PALETTE;
  if (h > 16.5 && h < 18.5) return lerpPalette(DAY_PALETTE, SUNSET_PALETTE, (h - 16.5) / 2.0);
  if (h >= 18.5 && h <= 19.2) return SUNSET_PALETTE;
  if (h > 19.2 && h < 21.0) return lerpPalette(SUNSET_PALETTE, NIGHT_PALETTE, (h - 19.2) / 1.8);
  if (h >= 21.0 || h <= 5.0) return NIGHT_PALETTE;
  if (h > 5.0 && h < 6.8) return lerpPalette(NIGHT_PALETTE, SUNSET_PALETTE, (h - 5.0) / 1.8);
  if (h >= 6.8 && h <= 7.5) return SUNSET_PALETTE;
  return lerpPalette(SUNSET_PALETTE, DAY_PALETTE, (h - 7.5) / 2.0);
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
