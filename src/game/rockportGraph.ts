import * as THREE from 'three';
import type { DistrictId, Waypoint } from './types';

// Exact 1-to-1 coordinate mapping between the 10 x 10 km Rockport County Street Map
// and 3D world space.
// Image UV (u: 0..1 left->right, v: 0..1 top->bottom) maps linearly to:
//   x = (u - 0.5) * WORLD_SIZE   (East is +X)
//   z = (v - 0.5) * WORLD_SIZE   (South is +Z)
export const WORLD_SIZE = 10000;
export const ROAD_WIDTH = 28;
export const ROAD_HALF_WIDTH = ROAD_WIDTH * 0.5;

export type BiomeId = 'rosewood' | 'downtown' | 'graypoint' | 'camden';

export function getBiomeAt(x: number, z: number): BiomeId {
  const u = x / WORLD_SIZE + 0.5;
  const v = z / WORLD_SIZE + 0.5;
  if (u < 0.56 && v < 0.57) return 'rosewood';
  if (u < 0.57 && v >= 0.57) return 'downtown';
  if (v < 0.53) return 'graypoint';
  return 'camden';
}

export function getBiomeDisplayName(biome: BiomeId): string {
  switch (biome) {
    case 'rosewood':
      return 'Rosewood Village & Valley';
    case 'downtown':
      return 'Downtown Rockport';
    case 'graypoint':
      return 'Gray Point Canyon';
    case 'camden':
      return 'Point Camden Harbor & Coast';
  }
}

export interface RockportNode {
  id: string;
  u: number;
  v: number;
  x: number;
  z: number;
  district: DistrictId;
  areaName: string;
  isEscapeBridge?: boolean;
  hasTrafficSignal?: boolean;
}

export type RoadZoneType =
  | 'standard'
  | 'basement'
  | 'industrial'
  | 'urban_skybridge'
  | 'historic_campus'
  | 'canyon_arch';

export interface RockportEdgeDef {
  id: string;
  from: string;
  to: string;
  streetName: string;
  viaUv?: Array<[number, number]>;
  isHighway?: boolean;
  isBridge?: boolean;
  isTunnel?: boolean;
  isEscapeBridge?: boolean;
  isShortcut?: boolean;
  zoneType?: RoadZoneType;
}

export interface RoadPoint {
  x: number;
  z: number;
}

export interface RoadEdgePolyline {
  id: string;
  from: string;
  to: string;
  streetName: string;
  isHighway: boolean;
  isBridge: boolean;
  isTunnel: boolean;
  isEscapeBridge: boolean;
  isShortcut: boolean;
  zoneType: RoadZoneType;
  points: RoadPoint[];
  cumDist: number[];
  length: number;
}

export interface RoadSegment {
  edgeId: string;
  pointIndex: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  dx: number;
  dz: number;
  lenSq: number;
  len: number;
  dirX: number;
  dirZ: number;
  isEscapeBridge: boolean;
}

export interface RockportLandmark {
  id: string;
  name: string;
  subtitle: string;
  district: BiomeId;
  u: number;
  v: number;
  x: number;
  z: number;
  roadNodeId: string;
  accent: string;
}

export function uvToWorld(u: number, v: number): RoadPoint {
  return {
    x: (u - 0.5) * WORLD_SIZE,
    z: (v - 0.5) * WORLD_SIZE,
  };
}

export function worldToUv(x: number, z: number): { u: number; v: number } {
  return {
    u: x / WORLD_SIZE + 0.5,
    v: z / WORLD_SIZE + 0.5,
  };
}

function makeNode(
  id: string,
  u: number,
  v: number,
  district: DistrictId,
  areaName: string,
  isEscapeBridge = false,
  hasTrafficSignal = false,
): RockportNode {
  const pt = uvToWorld(u, v);
  return { id, u, v, x: pt.x, z: pt.z, district, areaName, isEscapeBridge, hasTrafficSignal };
}

function makeLandmark(
  id: string,
  name: string,
  subtitle: string,
  district: BiomeId,
  u: number,
  v: number,
  roadNodeId: string,
  accent: string,
): RockportLandmark {
  const pt = uvToWorld(u, v);
  return { id, name, subtitle, district, u, v, x: pt.x, z: pt.z, roadNodeId, accent };
}

// 48 key junctions spanning the full 10 km x 10 km Rockport County road network
export const ROCKPORT_NODES: RockportNode[] = [
  // ROSEWOOD AUTUMN HILLS & CAMPUS (Northwest)
  makeNode('old_bridge_end', 0.036, 0.392, 'rosewood', 'Old Rockport Broken Bridge', true, false),
  makeNode('rw_forest_nw', 0.095, 0.135, 'rosewood', 'Timberline Forest Pass', false, false),
  makeNode('rw_hill_crest', 0.225, 0.055, 'rosewood', 'Rosewood Ridge Tunnel Pass', false, false),
  makeNode('rw_west_jct', 0.155, 0.320, 'rosewood', 'Rosewood West Interchange', false, true),
  makeNode('rw_nw_curve', 0.155, 0.175, 'rosewood', 'Petersburg North Interchange', false, true),
  makeNode('rw_north_ring', 0.315, 0.082, 'rosewood', 'Highway 99 North', false, false),
  makeNode('rw_ne_loop', 0.535, 0.088, 'rosewood', 'Rosewood Stadium Loop', false, true),
  makeNode('rw_college_n', 0.328, 0.205, 'rosewood', 'Rosewood University Quad', false, true),
  makeNode('rw_college_s', 0.352, 0.285, 'rosewood', 'Rosewood Clocktower Plaza', false, true),
  makeNode('rw_safehouse', 0.252, 0.340, 'rosewood', 'Rosewood Safehouse', false, true),
  makeNode('rw_central', 0.405, 0.422, 'rosewood', 'Rosewood Central Blvd', false, true),
  makeNode('rw_east_hwy', 0.528, 0.345, 'rosewood', 'Rosewood East Expressway', false, true),
  makeNode('rw_south_west', 0.195, 0.452, 'rosewood', 'Heritage Heights', false, true),
  makeNode('rw_south_gate', 0.372, 0.528, 'rosewood', 'Rosewood River Bridge', false, true),
  makeNode('rw_bridge_jct', 0.495, 0.565, 'rosewood', 'Rockport Central Bridge', false, true),
  makeNode('rw_outer_w', 0.068, 0.248, 'rosewood', 'Pine Ridge Mountain Hwy', false, false),

  // GRAY POINT RED-ROCK CANYON & LIGHTHOUSE (Northeast)
  makeNode('gp_canyon_n', 0.655, 0.108, 'camden', 'Red Rock Canyon Summit', false, false),
  makeNode('gp_lighthouse_ne', 0.842, 0.185, 'camden', 'Gray Point Lighthouse', false, false),
  makeNode('gp_cliff_loop', 0.858, 0.372, 'camden', 'Coastal Cliff Overlook', false, false),
  makeNode('gp_west_jct', 0.578, 0.448, 'camden', 'Gray Point Tunnel Gate', false, true),
  makeNode('gp_north_pass', 0.688, 0.218, 'camden', 'Sandstone Tunnel Pass', false, false),
  makeNode('gp_cove_e', 0.785, 0.282, 'camden', 'Gray Point Cove', false, false),
  makeNode('gp_pier', 0.768, 0.432, 'camden', 'Gray Point Pier', false, true),
  makeNode('gp_central', 0.648, 0.495, 'camden', 'Gray Point Mesa Ridge', false, true),
  makeNode('gp_outer_ne', 0.755, 0.055, 'camden', 'North Canyon Interstate', false, false),

  // POINT CAMDEN GOLDEN BEACH & SHIPPING DOCKS (Southeast)
  makeNode('pc_boardwalk_ne', 0.905, 0.558, 'camden', 'Palm Coast Boardwalk', false, true),
  makeNode('pc_port_se', 0.892, 0.832, 'camden', 'Camden Container Terminal', false, true),
  makeNode('pc_bridge_bay', 0.648, 0.865, 'camden', 'Camden Bay Causeway', false, false),
  makeNode('pc_north_jct', 0.638, 0.618, 'camden', 'Camden Turnpike', false, true),
  makeNode('pc_coast_e', 0.832, 0.572, 'camden', 'Camden Palm Boulevard', false, true),
  makeNode('pc_beach_e', 0.875, 0.652, 'camden', 'Golden Sands Beachfront', false, true),
  makeNode('pc_docks_mid', 0.752, 0.658, 'camden', 'Point Camden Cargo Docks', false, true),
  makeNode('pc_harbor_w', 0.665, 0.725, 'camden', 'Camden Harbor Bridge West', false, true),
  makeNode('pc_south_bay', 0.748, 0.818, 'camden', 'Point Camden Shipping Bay', false, true),
  makeNode('pc_south_e', 0.842, 0.752, 'camden', 'Camden South Promenade', false, true),
  makeNode('pc_dt_bridge', 0.578, 0.652, 'camden', 'Harbor Connector Bridge', false, true),

  // DOWNTOWN ROCKPORT SKYSCRAPER METROPOLIS (Southwest)
  makeNode('dt_skyline_w', 0.142, 0.735, 'downtown', 'Skyline West Expressway', false, true),
  makeNode('dt_marina_s', 0.268, 0.945, 'downtown', 'Rockport South Marina', false, true),
  makeNode('dt_north_entry', 0.432, 0.635, 'downtown', 'Downtown North Gateway', false, true),
  makeNode('dt_nw_loop', 0.282, 0.658, 'downtown', 'Metro Financial Loop', false, true),
  makeNode('dt_west_hwy', 0.268, 0.755, 'downtown', 'Skyscraper Row West', false, true),
  makeNode('dt_center', 0.388, 0.735, 'downtown', 'Downtown Financial Plaza', false, true),
  makeNode('dt_east_hwy', 0.538, 0.732, 'downtown', 'Downtown Waterfront Ave', false, true),
  makeNode('dt_sw_ramp', 0.215, 0.842, 'downtown', 'Century Square Interchange', false, true),
  makeNode('dt_south_stadium', 0.325, 0.898, 'downtown', 'Rockport Arena Plaza', false, true),
  makeNode('dt_se_corner', 0.495, 0.865, 'downtown', 'Downtown South Turnpike', false, true),
  makeNode('dt_outer_sw', 0.088, 0.845, 'downtown', 'Westbay Coastal Freeway', false, false),
  makeNode('dt_outer_s', 0.445, 0.955, 'downtown', 'South Harbor Expressway', false, false),
];

export const NODE_BY_ID: Record<string, RockportNode> = Object.fromEntries(
  ROCKPORT_NODES.map((n) => [n.id, n]),
);

// Single Source of Truth for all iconic 3D & 2D Map Landmarks (exact 1-to-1 coordinates!)
export const ROCKPORT_LANDMARKS: RockportLandmark[] = [
  makeLandmark(
    'rosewood_clocktower',
    'Rosewood Clocktower',
    'University Quad Landmark',
    'rosewood',
    0.32,
    0.25,
    'rw_college_s',
    '#fde047',
  ),
  makeLandmark(
    'rosewood_stadium',
    'Rosewood Stadium',
    'Highway 99 Bowl Arena',
    'rosewood',
    0.472,
    0.145,
    'rw_ne_loop',
    '#fde047',
  ),
  makeLandmark(
    'graypoint_lighthouse',
    'Sunset Lighthouse',
    'Gray Point Coastal Cape',
    'graypoint',
    0.876,
    0.168,
    'gp_lighthouse_ne',
    '#ff8a5b',
  ),
  makeLandmark(
    'camden_beach',
    'Golden Sands Beach',
    'Palm Coast Boardwalk',
    'camden',
    0.888,
    0.658,
    'pc_beach_e',
    '#ff5c93',
  ),
  makeLandmark(
    'camden_port',
    'Camden Cargo Port',
    'Shipping Cranes & Docks',
    'camden',
    0.782,
    0.758,
    'pc_docks_mid',
    '#2dd4bf',
  ),
  makeLandmark(
    'rockport_arena',
    'Rockport Arena Dome',
    'Downtown South Stadium',
    'downtown',
    0.365,
    0.855,
    'dt_south_stadium',
    '#38bdf8',
  ),
  makeLandmark(
    'downtown_spire',
    'Financial Spire',
    'Downtown Core Tower',
    'downtown',
    0.35,
    0.705,
    'dt_center',
    '#38bdf8',
  ),
  makeLandmark(
    'rockport_station',
    'Rockport Central Station',
    'Active Railway Hub & Crossings',
    'rosewood',
    0.295,
    0.435,
    'rw_safehouse',
    '#fbbf24',
  ),
];

export const LANDMARK_BY_ID: Record<string, RockportLandmark> = Object.fromEntries(
  ROCKPORT_LANDMARKS.map((lm) => [lm.id, lm]),
);

// 81 unique, non-overlapping highway, street, bridge & tunnel segments across Rockport County
export const ROCKPORT_EDGES: RockportEdgeDef[] = [
  // Old Rockport Broken Bridge escape spur (far West Rosewood)
  {
    id: 'e_old_bridge',
    from: 'rw_west_jct',
    to: 'old_bridge_end',
    streetName: 'Old Rockport Bridge',
    viaUv: [
      [0.105, 0.332],
      [0.072, 0.368],
    ],
    isHighway: true,
    isBridge: true,
    isEscapeBridge: true,
  },

  // Rosewood Outer Ring & College Streets
  {
    id: 'e_rw_1',
    from: 'rw_west_jct',
    to: 'rw_nw_curve',
    streetName: 'Highway 99 West',
    viaUv: [[0.172, 0.252]],
    isHighway: true,
  },
  {
    id: 'e_rw_2',
    from: 'rw_nw_curve',
    to: 'rw_north_ring',
    streetName: 'Highway 99 North',
    viaUv: [
      [0.205, 0.102],
      [0.262, 0.082],
    ],
    isHighway: true,
  },
  {
    id: 'e_rw_3',
    from: 'rw_north_ring',
    to: 'rw_ne_loop',
    streetName: 'Hickley Field Pkwy',
    viaUv: [
      [0.425, 0.112],
      [0.492, 0.088],
    ],
    isHighway: true,
  },
  {
    id: 'e_rw_4',
    from: 'rw_ne_loop',
    to: 'rw_east_hwy',
    streetName: 'Highway 99 East',
    viaUv: [
      [0.562, 0.205],
      [0.556, 0.285],
    ],
    isHighway: true,
  },
  {
    id: 'e_rw_5',
    from: 'rw_east_hwy',
    to: 'rw_bridge_jct',
    streetName: 'Rosewood East Expressway',
    viaUv: [[0.498, 0.455]],
    isHighway: true,
  },
  {
    id: 'e_rw_6',
    from: 'rw_west_jct',
    to: 'rw_south_west',
    streetName: 'Heritage Heights Hwy',
    viaUv: [[0.125, 0.392]],
    isHighway: true,
  },
  {
    id: 'e_rw_7',
    from: 'rw_south_west',
    to: 'rw_south_gate',
    streetName: 'Heritage Heights Blvd',
    viaUv: [[0.285, 0.502]],
    isHighway: true,
  },
  {
    id: 'e_rw_8',
    from: 'rw_south_gate',
    to: 'rw_bridge_jct',
    streetName: 'Riverfront Drive',
    viaUv: [[0.435, 0.515]],
  },
  {
    id: 'e_rw_9',
    from: 'rw_west_jct',
    to: 'rw_safehouse',
    streetName: 'Petersburg Ave',
    viaUv: [[0.205, 0.342]],
  },
  {
    id: 'e_rw_10',
    from: 'rw_safehouse',
    to: 'rw_central',
    streetName: 'Rosewood Central Blvd',
    viaUv: [[0.328, 0.405]],
  },
  {
    id: 'e_rw_11',
    from: 'rw_central',
    to: 'rw_bridge_jct',
    streetName: 'Central Bridge Approach',
    viaUv: [[0.468, 0.495]],
  },
  {
    id: 'e_rw_12',
    from: 'rw_central',
    to: 'rw_east_hwy',
    streetName: 'Highlander Way',
    viaUv: [[0.472, 0.382]],
  },
  {
    id: 'e_rw_13',
    from: 'rw_central',
    to: 'rw_south_gate',
    streetName: 'South Rosewood Ave',
    viaUv: [[0.405, 0.485]],
  },
  {
    id: 'e_rw_14',
    from: 'rw_nw_curve',
    to: 'rw_college_n',
    streetName: 'Campus North Blvd',
    viaUv: [[0.238, 0.148]],
  },
  {
    id: 'e_rw_15',
    from: 'rw_north_ring',
    to: 'rw_college_n',
    streetName: 'University Link Rd',
    viaUv: [[0.305, 0.142]],
  },
  {
    id: 'e_rw_16',
    from: 'rw_college_n',
    to: 'rw_ne_loop',
    streetName: 'Stadium Circle Dr',
    viaUv: [[0.435, 0.168]],
  },
  {
    id: 'e_rw_17',
    from: 'rw_college_n',
    to: 'rw_college_s',
    streetName: 'Rosewood College Ave',
    viaUv: [[0.372, 0.245]],
    zoneType: 'historic_campus',
  },
  {
    id: 'e_rw_18',
    from: 'rw_college_n',
    to: 'rw_safehouse',
    streetName: 'Clocktower West St',
    viaUv: [[0.292, 0.268]],
    zoneType: 'historic_campus',
  },
  {
    id: 'e_rw_19',
    from: 'rw_college_s',
    to: 'rw_central',
    streetName: 'Clocktower South Ave',
    viaUv: [[0.385, 0.355]],
  },
  {
    id: 'e_rw_20',
    from: 'rw_college_s',
    to: 'rw_east_hwy',
    streetName: 'East Campus Parkway',
    viaUv: [[0.455, 0.295]],
  },

  // Rosewood <-> Gray Point & Gray Point Coastal Loop
  {
    id: 'e_gp_1',
    from: 'rw_east_hwy',
    to: 'gp_west_jct',
    streetName: 'Gray Point Expressway',
    viaUv: [[0.558, 0.402]],
    isHighway: true,
  },
  {
    id: 'e_gp_2',
    from: 'rw_bridge_jct',
    to: 'gp_west_jct',
    streetName: 'Canyon Foothills Rd',
    viaUv: [[0.552, 0.515]],
  },
  {
    id: 'e_gp_3',
    from: 'gp_west_jct',
    to: 'gp_north_pass',
    streetName: 'Sandstone Ridge Tunnel',
    viaUv: [
      [0.605, 0.345],
      [0.635, 0.258],
    ],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_gp_4',
    from: 'gp_north_pass',
    to: 'gp_cove_e',
    streetName: 'Gray Point Cove Hwy',
    viaUv: [[0.735, 0.258]],
    isHighway: true,
    zoneType: 'canyon_arch',
  },
  {
    id: 'e_gp_5',
    from: 'gp_cove_e',
    to: 'gp_pier',
    streetName: 'Gray Point Coast Rd',
    viaUv: [[0.788, 0.368]],
    isHighway: true,
  },
  {
    id: 'e_gp_6',
    from: 'gp_west_jct',
    to: 'gp_central',
    streetName: 'Mesa Ridge Blvd',
    viaUv: [[0.615, 0.478]],
  },
  {
    id: 'e_gp_7',
    from: 'gp_central',
    to: 'gp_pier',
    streetName: 'Gray Point Pier Rd',
    viaUv: [[0.715, 0.455]],
  },
  {
    id: 'e_gp_8',
    from: 'gp_north_pass',
    to: 'gp_central',
    streetName: 'Red Rock Pass',
    viaUv: [[0.688, 0.365]],
    zoneType: 'canyon_arch',
  },

  // Gray Point <-> Point Camden & Point Camden Streets/Bridges
  {
    id: 'e_pc_1',
    from: 'gp_central',
    to: 'pc_north_jct',
    streetName: 'Camden Turnpike North',
    viaUv: [[0.642, 0.562]],
    isHighway: true,
  },
  {
    id: 'e_pc_2',
    from: 'gp_pier',
    to: 'pc_coast_e',
    streetName: 'Camden Coast Highway',
    viaUv: [[0.798, 0.518]],
    isHighway: true,
  },
  {
    id: 'e_pc_3',
    from: 'pc_north_jct',
    to: 'pc_coast_e',
    streetName: 'Camden Palm Blvd',
    viaUv: [[0.742, 0.582]],
  },
  {
    id: 'e_pc_4',
    from: 'pc_coast_e',
    to: 'pc_beach_e',
    streetName: 'Oceanview Parkway',
    viaUv: [[0.865, 0.608]],
    isHighway: true,
  },
  {
    id: 'e_pc_5',
    from: 'pc_beach_e',
    to: 'pc_south_e',
    streetName: 'Golden Sands Strip',
    viaUv: [[0.875, 0.708]],
    isHighway: true,
  },
  {
    id: 'e_pc_6',
    from: 'pc_south_e',
    to: 'pc_south_bay',
    streetName: 'Camden South Promenade',
    viaUv: [[0.802, 0.795]],
    isHighway: true,
  },
  {
    id: 'e_pc_7',
    from: 'pc_coast_e',
    to: 'pc_docks_mid',
    streetName: 'Port Refinery Access',
    viaUv: [[0.785, 0.618]],
    zoneType: 'industrial',
  },
  {
    id: 'e_pc_8',
    from: 'pc_docks_mid',
    to: 'pc_beach_e',
    streetName: 'Beachfront Cross St',
    viaUv: [[0.818, 0.655]],
  },
  {
    id: 'e_pc_9',
    from: 'pc_docks_mid',
    to: 'pc_south_e',
    streetName: 'Camden Foundry Cargo Ave',
    viaUv: [[0.795, 0.722]],
    zoneType: 'industrial',
  },
  {
    id: 'e_pc_10',
    from: 'pc_docks_mid',
    to: 'pc_harbor_w',
    streetName: 'Camden Harbor Bridge',
    viaUv: [[0.708, 0.688]],
    isBridge: true,
  },
  {
    id: 'e_pc_11',
    from: 'pc_north_jct',
    to: 'pc_harbor_w',
    streetName: 'Harbor Steelworks Blvd',
    viaUv: [[0.655, 0.668]],
    zoneType: 'industrial',
  },
  {
    id: 'e_pc_12',
    from: 'pc_harbor_w',
    to: 'pc_south_bay',
    streetName: 'Shipping Bay Bridge',
    viaUv: [[0.688, 0.805]],
    isBridge: true,
  },
  {
    id: 'e_pc_13',
    from: 'rw_bridge_jct',
    to: 'pc_dt_bridge',
    streetName: 'Harbor Connector Bridge',
    viaUv: [[0.548, 0.618]],
    isBridge: true,
  },
  {
    id: 'e_pc_14',
    from: 'pc_dt_bridge',
    to: 'pc_north_jct',
    streetName: 'East River Pkwy',
    viaUv: [[0.608, 0.625]],
  },
  {
    id: 'e_pc_15',
    from: 'pc_dt_bridge',
    to: 'pc_harbor_w',
    streetName: 'Industrial Causeway',
    viaUv: [[0.618, 0.695]],
    zoneType: 'industrial',
  },

  // Rosewood / Point Camden <-> Downtown Rockport & Downtown Grid
  {
    id: 'e_dt_1',
    from: 'rw_south_gate',
    to: 'dt_north_entry',
    streetName: 'Rosewood River Bridge',
    viaUv: [[0.402, 0.588]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_dt_2',
    from: 'rw_bridge_jct',
    to: 'dt_north_entry',
    streetName: 'Rockport Central Bridge',
    viaUv: [[0.468, 0.608]],
    isBridge: true,
  },
  {
    id: 'e_dt_3',
    from: 'dt_north_entry',
    to: 'dt_nw_loop',
    streetName: 'Downtown North Loop',
    viaUv: [[0.355, 0.648]],
    isHighway: true,
    zoneType: 'urban_skybridge',
  },
  {
    id: 'e_dt_4',
    from: 'dt_nw_loop',
    to: 'dt_west_hwy',
    streetName: 'Metro Financial Sub-Basement',
    viaUv: [[0.268, 0.705]],
    isHighway: true,
    isTunnel: true,
    zoneType: 'basement',
  },
  {
    id: 'e_dt_5',
    from: 'dt_west_hwy',
    to: 'dt_sw_ramp',
    streetName: 'Century Square Hwy',
    viaUv: [[0.232, 0.802]],
    isHighway: true,
  },
  {
    id: 'e_dt_6',
    from: 'dt_sw_ramp',
    to: 'dt_south_stadium',
    streetName: 'Rockport Arena Pkwy',
    viaUv: [[0.262, 0.882]],
    isHighway: true,
  },
  {
    id: 'e_dt_7',
    from: 'dt_south_stadium',
    to: 'dt_se_corner',
    streetName: 'Arena Sub-Level Concourse',
    viaUv: [[0.422, 0.875]],
    isHighway: true,
    zoneType: 'basement',
  },
  {
    id: 'e_dt_8',
    from: 'dt_se_corner',
    to: 'dt_east_hwy',
    streetName: 'Waterfront Expressway',
    viaUv: [[0.548, 0.805]],
    isHighway: true,
  },
  {
    id: 'e_dt_9',
    from: 'dt_east_hwy',
    to: 'pc_dt_bridge',
    streetName: 'Downtown Waterfront Ave',
    viaUv: [[0.555, 0.685]],
    isHighway: true,
  },
  {
    id: 'e_dt_10',
    from: 'dt_north_entry',
    to: 'dt_east_hwy',
    streetName: 'Bayview Avenue',
    viaUv: [[0.502, 0.652]],
  },
  {
    id: 'e_dt_11',
    from: 'dt_north_entry',
    to: 'dt_center',
    streetName: 'Financial Center Blvd',
    viaUv: [[0.415, 0.688]],
    zoneType: 'urban_skybridge',
  },
  {
    id: 'e_dt_12',
    from: 'dt_west_hwy',
    to: 'dt_center',
    streetName: 'Skyscraper Row',
    viaUv: [[0.332, 0.748]],
    zoneType: 'urban_skybridge',
  },
  {
    id: 'e_dt_13',
    from: 'dt_center',
    to: 'dt_east_hwy',
    streetName: 'Rockport Plaza Ave',
    viaUv: [[0.468, 0.742]],
    zoneType: 'urban_skybridge',
  },
  {
    id: 'e_dt_14',
    from: 'dt_center',
    to: 'dt_south_stadium',
    streetName: 'Arena Central Blvd',
    viaUv: [[0.362, 0.822]],
  },
  {
    id: 'e_dt_15',
    from: 'dt_center',
    to: 'dt_se_corner',
    streetName: 'South Metro Drive',
    viaUv: [[0.455, 0.812]],
  },

  // Outer Scenic Beltways, Canyon Switchbacks, Beachfront & Marina Highways
  {
    id: 'e_ext_rw_1',
    from: 'rw_west_jct',
    to: 'rw_forest_nw',
    streetName: 'Timberline Pass Hwy',
    viaUv: [[0.092, 0.235]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_2',
    from: 'rw_forest_nw',
    to: 'rw_hill_crest',
    streetName: 'North Ridge Pkwy',
    viaUv: [[0.148, 0.072]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_3',
    from: 'rw_hill_crest',
    to: 'rw_north_ring',
    streetName: 'Rosewood Ridge Tunnel',
    viaUv: [[0.272, 0.058]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_rw_4',
    from: 'rw_forest_nw',
    to: 'rw_nw_curve',
    streetName: 'Forest Spur Rd',
    viaUv: [[0.128, 0.158]],
  },
  {
    id: 'e_ext_rw_5',
    from: 'rw_forest_nw',
    to: 'rw_outer_w',
    streetName: 'Pine Ridge Mountain Hwy',
    viaUv: [[0.072, 0.185]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_6',
    from: 'rw_outer_w',
    to: 'rw_west_jct',
    streetName: 'West Rosewood Bypass',
    viaUv: [[0.105, 0.295]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_1',
    from: 'rw_ne_loop',
    to: 'gp_canyon_n',
    streetName: 'Canyon Summit Tunnel',
    viaUv: [[0.595, 0.088]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_gp_2',
    from: 'gp_canyon_n',
    to: 'gp_north_pass',
    streetName: 'Red Rock Canyon Hwy',
    viaUv: [[0.678, 0.162]],
    isHighway: true,
    zoneType: 'canyon_arch',
  },
  {
    id: 'e_ext_gp_3',
    from: 'gp_canyon_n',
    to: 'gp_lighthouse_ne',
    streetName: 'Lighthouse Point Rd',
    viaUv: [[0.762, 0.125]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_7',
    from: 'gp_canyon_n',
    to: 'gp_outer_ne',
    streetName: 'North Canyon Interstate',
    viaUv: [[0.702, 0.068]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_8',
    from: 'gp_outer_ne',
    to: 'gp_lighthouse_ne',
    streetName: 'Cape Cliff Tunnel',
    viaUv: [[0.818, 0.098]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_gp_4',
    from: 'gp_lighthouse_ne',
    to: 'gp_cove_e',
    streetName: 'Cove Switchback Rd',
    viaUv: [[0.822, 0.242]],
  },
  {
    id: 'e_ext_gp_5',
    from: 'gp_lighthouse_ne',
    to: 'gp_cliff_loop',
    streetName: 'Coastal Cliff Drive',
    viaUv: [[0.875, 0.285]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_6',
    from: 'gp_cliff_loop',
    to: 'gp_pier',
    streetName: 'Cliff Overlook Spur',
    viaUv: [[0.822, 0.415]],
  },
  {
    id: 'e_ext_pc_1',
    from: 'gp_cliff_loop',
    to: 'pc_boardwalk_ne',
    streetName: 'Pacific Boardwalk Hwy',
    viaUv: [[0.892, 0.468]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_2',
    from: 'pc_boardwalk_ne',
    to: 'pc_coast_e',
    streetName: 'North Palm Avenue',
    viaUv: [[0.872, 0.565]],
  },
  {
    id: 'e_ext_pc_3',
    from: 'pc_boardwalk_ne',
    to: 'pc_beach_e',
    streetName: 'Golden Sands Boardwalk',
    viaUv: [[0.908, 0.612]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_4',
    from: 'pc_south_e',
    to: 'pc_port_se',
    streetName: 'Container Terminal Rd',
    viaUv: [[0.892, 0.788]],
    isHighway: true,
    zoneType: 'industrial',
  },
  {
    id: 'e_ext_pc_5',
    from: 'pc_port_se',
    to: 'pc_south_bay',
    streetName: 'South Port Foundry Hwy',
    viaUv: [[0.822, 0.848]],
    isHighway: true,
    zoneType: 'industrial',
  },
  {
    id: 'e_ext_pc_6',
    from: 'pc_south_bay',
    to: 'pc_bridge_bay',
    streetName: 'Camden Bay Causeway',
    viaUv: [[0.702, 0.858]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_ext_pc_7',
    from: 'pc_bridge_bay',
    to: 'dt_se_corner',
    streetName: 'Camden Bay Bridge',
    viaUv: [[0.572, 0.872]],
    isHighway: true,
    isBridge: true,
  },
  // Clean non-overlapping Harbor Tunnel connecting pc_north_jct <-> pc_docks_mid!
  {
    id: 'e_ext_pc_tunnel',
    from: 'pc_north_jct',
    to: 'pc_docks_mid',
    streetName: 'Camden Harbor Tunnel',
    viaUv: [[0.696, 0.634]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_dt_1',
    from: 'rw_south_west',
    to: 'dt_skyline_w',
    streetName: 'Skyline River Bridge',
    viaUv: [[0.145, 0.585]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_ext_dt_2',
    from: 'dt_skyline_w',
    to: 'dt_nw_loop',
    streetName: 'West Metro Connector',
    viaUv: [[0.205, 0.678]],
  },
  {
    id: 'e_ext_dt_3',
    from: 'dt_skyline_w',
    to: 'dt_sw_ramp',
    streetName: 'Skyline West Expressway',
    viaUv: [[0.155, 0.805]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_7',
    from: 'dt_skyline_w',
    to: 'dt_outer_sw',
    streetName: 'Westbay Coastal Freeway',
    viaUv: [[0.095, 0.785]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_8',
    from: 'dt_outer_sw',
    to: 'dt_marina_s',
    streetName: 'Marina Underground Vault',
    viaUv: [[0.155, 0.922]],
    isHighway: true,
    isTunnel: true,
    zoneType: 'basement',
  },
  {
    id: 'e_ext_dt_4',
    from: 'dt_sw_ramp',
    to: 'dt_marina_s',
    streetName: 'South Marina Blvd',
    viaUv: [[0.222, 0.915]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_5',
    from: 'dt_marina_s',
    to: 'dt_south_stadium',
    streetName: 'Marina Arena Way',
    viaUv: [[0.305, 0.935]],
  },
  {
    id: 'e_ext_dt_6',
    from: 'dt_marina_s',
    to: 'dt_se_corner',
    streetName: 'South Rockport Beltway',
    viaUv: [[0.415, 0.935]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_9',
    from: 'dt_marina_s',
    to: 'dt_outer_s',
    streetName: 'South Harbor Expressway',
    viaUv: [[0.365, 0.962]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_10',
    from: 'dt_outer_s',
    to: 'pc_bridge_bay',
    streetName: 'South Bay Suspension Bridge',
    viaUv: [[0.555, 0.928]],
    isHighway: true,
    isBridge: true,
  },

  // --- HIGH-SPEED MAP SHORTCUTS & ADVENTUROUS ZONE CUT-THROUGHS (Clean non-overlapping!) ---
  {
    id: 'e_sc_rosewood_campus',
    from: 'rw_safehouse',
    to: 'rw_college_s',
    streetName: 'Campus Arch Cut-Through',
    viaUv: [[0.304, 0.312]],
    isShortcut: true,
    zoneType: 'historic_campus',
  },
  {
    id: 'e_sc_rosewood_heritage',
    from: 'rw_south_west',
    to: 'rw_safehouse',
    streetName: 'Heritage Alley Shortcut',
    viaUv: [[0.222, 0.398]],
    isShortcut: true,
  },
  {
    id: 'e_sc_timber_mill',
    from: 'rw_college_n',
    to: 'rw_east_hwy',
    streetName: 'Rosewood Sawmill Yard',
    viaUv: [[0.452, 0.242]],
    isShortcut: true,
    zoneType: 'industrial',
  },
  {
    id: 'e_sc_downtown_financial',
    from: 'dt_nw_loop',
    to: 'dt_center',
    streetName: 'Financial Tower Basement',
    viaUv: [[0.338, 0.694]],
    isShortcut: true,
    zoneType: 'basement',
  },
  {
    id: 'e_sc_downtown_arena',
    from: 'dt_west_hwy',
    to: 'dt_south_stadium',
    streetName: 'Arena Service Cut',
    viaUv: [[0.296, 0.828]],
    isShortcut: true,
  },
  {
    id: 'e_sc_westbay_depot',
    from: 'dt_sw_ramp',
    to: 'dt_outer_sw',
    streetName: 'Westbay Steel Foundry Cut',
    viaUv: [[0.152, 0.852]],
    isShortcut: true,
    zoneType: 'industrial',
  },
  {
    id: 'e_sc_canyon_valley',
    from: 'gp_north_pass',
    to: 'gp_pier',
    streetName: 'Red Rock Valley Cut',
    viaUv: [[0.735, 0.328]],
    isShortcut: true,
    zoneType: 'canyon_arch',
  },
  {
    id: 'e_sc_camden_mesa',
    from: 'gp_central',
    to: 'pc_coast_e',
    streetName: 'Palm Ridge Bypass',
    viaUv: [[0.738, 0.532]],
    isShortcut: true,
  },
];

// Build smooth sampled 3D Catmull-Rom polylines for every Rockport edge
export const EDGE_POLYLINES: RoadEdgePolyline[] = [];
export const EDGE_BY_ID: Record<string, RoadEdgePolyline> = {};
export const EDGE_BY_PAIR: Record<string, { edge: RoadEdgePolyline; reversed: boolean }> = {};
export const ADJACENCY: Record<string, Array<{ to: string; edge: RoadEdgePolyline; reversed: boolean }>> = {};
export const ALL_ROAD_SEGMENTS: RoadSegment[] = [];

for (const n of ROCKPORT_NODES) {
  ADJACENCY[n.id] = [];
}

for (const def of ROCKPORT_EDGES) {
  const fromNode = NODE_BY_ID[def.from];
  const toNode = NODE_BY_ID[def.to];
  if (!fromNode || !toNode) continue;

  const ctrlVecs: THREE.Vector3[] = [new THREE.Vector3(fromNode.x, 0, fromNode.z)];
  if (def.viaUv) {
    for (const [u, v] of def.viaUv) {
      const pt = uvToWorld(u, v);
      ctrlVecs.push(new THREE.Vector3(pt.x, 0, pt.z));
    }
  }
  ctrlVecs.push(new THREE.Vector3(toNode.x, 0, toNode.z));

  const curve = new THREE.CatmullRomCurve3(ctrlVecs, false, 'centripetal', 0.45);
  const rawLen = curve.getLength();
  // High-resolution uniform arc-length sampling (~20-24m per segment) so curves, turns, and bridge arches are silky smooth
  const divisions = Math.max(18, Math.min(110, Math.round(rawLen / 22)));
  const sampled = curve.getSpacedPoints(divisions);
  const points: RoadPoint[] = sampled.map((p) => ({ x: p.x, z: p.z }));
  const cumDist: number[] = [0];

  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const len = Math.sqrt(lenSq);
    if (len < 0.01) {
      cumDist.push(totalLen);
      continue;
    }
    totalLen += len;
    cumDist.push(totalLen);
    ALL_ROAD_SEGMENTS.push({
      edgeId: def.id,
      pointIndex: i,
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      dx,
      dz,
      lenSq,
      len,
      dirX: dx / len,
      dirZ: dz / len,
      isEscapeBridge: !!def.isEscapeBridge,
    });
  }

  const poly: RoadEdgePolyline = {
    id: def.id,
    from: def.from,
    to: def.to,
    streetName: def.streetName,
    isHighway: !!def.isHighway,
    isBridge: !!def.isBridge,
    isTunnel: !!def.isTunnel,
    isEscapeBridge: !!def.isEscapeBridge,
    isShortcut: !!def.isShortcut,
    zoneType: def.zoneType ?? 'standard',
    points,
    cumDist,
    length: totalLen,
  };

  EDGE_POLYLINES.push(poly);
  EDGE_BY_ID[def.id] = poly;
  EDGE_BY_PAIR[`${def.from}->${def.to}`] = { edge: poly, reversed: false };
  EDGE_BY_PAIR[`${def.to}->${def.from}`] = { edge: poly, reversed: true };
  ADJACENCY[def.from].push({ to: def.to, edge: poly, reversed: false });
  ADJACENCY[def.to].push({ to: def.from, edge: poly, reversed: true });
}

export function getStreetNameForEdge(edgeId: string): string {
  return EDGE_BY_ID[edgeId]?.streetName ?? 'Rockport Highway';
}

// 20x20 Spatial Grid Index (500m cells) for ultra-fast O(1) road projection on the 10 km x 10 km map!
const GRID_DIM = 20;
const GRID_CELL = WORLD_SIZE / GRID_DIM;
const SEGMENT_GRID: number[][] = Array.from({ length: GRID_DIM * GRID_DIM }, () => []);

function clampCell(v: number): number {
  return Math.max(0, Math.min(GRID_DIM - 1, Math.floor((v + WORLD_SIZE * 0.5) / GRID_CELL)));
}

for (let si = 0; si < ALL_ROAD_SEGMENTS.length; si++) {
  const s = ALL_ROAD_SEGMENTS[si];
  const minCx = Math.max(0, Math.min(clampCell(s.ax), clampCell(s.bx)) - 1);
  const maxCx = Math.min(GRID_DIM - 1, Math.max(clampCell(s.ax), clampCell(s.bx)) + 1);
  const minCz = Math.max(0, Math.min(clampCell(s.az), clampCell(s.bz)) - 1);
  const maxCz = Math.min(GRID_DIM - 1, Math.max(clampCell(s.az), clampCell(s.bz)) + 1);
  for (let cz = minCz; cz <= maxCz; cz++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      SEGMENT_GRID[cz * GRID_DIM + cx].push(si);
    }
  }
}

// Dijkstra shortest road path between any two Rockport nodes (returning node IDs & exact road length)
export function findShortestNodePathWithDist(
  startId: string,
  goalId: string,
  allowEscapeBridge = true,
): { nodes: string[]; length: number } {
  if (startId === goalId) return { nodes: [startId], length: 0 };
  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  const visited = new Set<string>();

  for (const n of ROCKPORT_NODES) {
    dist[n.id] = Infinity;
    prev[n.id] = null;
  }
  dist[startId] = 0;

  while (true) {
    let curr: string | null = null;
    let best = Infinity;
    for (const n of ROCKPORT_NODES) {
      if (!visited.has(n.id) && dist[n.id] < best) {
        best = dist[n.id];
        curr = n.id;
      }
    }
    if (!curr || curr === goalId) break;
    visited.add(curr);

    for (const link of ADJACENCY[curr]) {
      if (!allowEscapeBridge && link.edge.isEscapeBridge) continue;
      const alt = dist[curr] + link.edge.length;
      if (alt < dist[link.to]) {
        dist[link.to] = alt;
        prev[link.to] = curr;
      }
    }
  }

  const out: string[] = [];
  let cur: string | null = goalId;
  while (cur) {
    out.push(cur);
    cur = prev[cur];
  }
  out.reverse();
  if (out[0] !== startId) return { nodes: [startId, goalId], length: Infinity };
  return { nodes: out, length: dist[goalId] };
}

export function findShortestNodePath(
  startId: string,
  goalId: string,
  allowEscapeBridge = true,
): string[] {
  return findShortestNodePathWithDist(startId, goalId, allowEscapeBridge).nodes;
}

// Expand a sequence of node IDs into dense spline Waypoints following the exact curved Rockport roads
export function buildRouteFromNodeIds(
  nodeIds: string[],
  options?: {
    isLoop?: boolean;
    speedCameraNodes?: string[];
    tollBonusSec?: number;
    sampleStep?: number;
  },
): Waypoint[] {
  const isLoop = !!options?.isLoop;
  const speedSet = new Set(options?.speedCameraNodes ?? []);
  const tollBonus = options?.tollBonusSec;
  const step = options?.sampleStep ?? 3;

  // Resolve full connected node chain (auto-bridging via shortest path if two consecutive nodes aren't directly adjacent)
  const fullChain: string[] = [];
  const pairsCount = isLoop ? nodeIds.length : nodeIds.length - 1;
  for (let i = 0; i < pairsCount; i++) {
    const a = nodeIds[i];
    const b = nodeIds[(i + 1) % nodeIds.length];
    const sub = EDGE_BY_PAIR[`${a}->${b}`] ? [a, b] : findShortestNodePath(a, b, false);
    for (let j = 0; j < sub.length - 1; j++) {
      fullChain.push(sub[j]);
    }
  }
  if (!isLoop && nodeIds.length > 0) {
    fullChain.push(nodeIds[nodeIds.length - 1]);
  }

  const waypoints: Waypoint[] = [];
  const edgeCount = isLoop ? fullChain.length : fullChain.length - 1;
  for (let i = 0; i < edgeCount; i++) {
    const a = fullChain[i];
    const b = fullChain[(i + 1) % fullChain.length];
    const pair = EDGE_BY_PAIR[`${a}->${b}`];
    if (!pair) continue;

    const pts = pair.reversed ? [...pair.edge.points].reverse() : pair.edge.points;
    for (let k = 0; k < pts.length - 1; k += step) {
      const isNodeStart = k === 0;
      const wp: Waypoint = {
        x: Math.round(pts[k].x * 10) / 10,
        z: Math.round(pts[k].z * 10) / 10,
      };
      if (isNodeStart && speedSet.has(a)) {
        wp.isSpeedCamera = true;
      }
      if (isNodeStart && tollBonus && i > 0) {
        wp.bonusTime = tollBonus;
      }
      waypoints.push(wp);
    }
  }

  if (!isLoop && fullChain.length > 0) {
    const lastId = fullChain[fullChain.length - 1];
    const lastNode = NODE_BY_ID[lastId];
    if (lastNode) {
      const wp: Waypoint = {
        x: Math.round(lastNode.x * 10) / 10,
        z: Math.round(lastNode.z * 10) / 10,
      };
      if (speedSet.has(lastId)) wp.isSpeedCamera = true;
      if (tollBonus) wp.bonusTime = tollBonus;
      waypoints.push(wp);
    }
  }

  return waypoints;
}

// Build a 100% road-hugging polyline (every single Catmull-Rom curve point!) for accurate map & minimap display
export function buildSmoothRoutePath(nodeIds: string[], isLoop = false): RoadPoint[] {
  const dense = buildRouteFromNodeIds(nodeIds, { isLoop, sampleStep: 1 }).map((w) => ({
    x: w.x,
    z: w.z,
  }));
  if (isLoop && dense.length >= 2) {
    dense.push({ x: dense[0].x, z: dense[0].z });
  }
  return dense;
}

export function getNearestRoadNode(x: number, z: number, allowEscapeBridge = false): RockportNode {
  let best = ROCKPORT_NODES[1];
  let bestD = Infinity;
  for (const n of ROCKPORT_NODES) {
    if (!allowEscapeBridge && n.isEscapeBridge) continue;
    const d = Math.hypot(x - n.x, z - n.z);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function getOutgoingHeadingFromNode(nodeId: string): number {
  const links = ADJACENCY[nodeId];
  if (!links || links.length === 0) return 0;
  const first = links[0];
  const pts = first.reversed ? [...first.edge.points].reverse() : first.edge.points;
  if (pts.length < 2) return 0;
  return Math.atan2(pts[1].x - pts[0].x, pts[1].z - pts[0].z);
}

export interface RoadProjection {
  closestX: number;
  closestZ: number;
  dist: number;
  dirX: number;
  dirZ: number;
  isEscapeBridge: boolean;
  edgeId: string;
  pointIndex: number;
  segT: number;
  edgeHalfWidth: number;
  nearIntersection: boolean;
}

// Single Source of Truth for drivable asphalt half-width on any Rockport road edge.
// Shared identically by 3D road ribbons, raised curbs, guardrails, and collision boundaries.
export function getRoadEdgeHalfWidth(edgeId: string): number {
  const edge = EDGE_BY_ID[edgeId];
  if (edge && edge.isShortcut) {
    return ROAD_HALF_WIDTH - 2.6;
  }
  if (edge && edge.isHighway && !edge.isTunnel && !edge.isEscapeBridge) {
    return ROAD_HALF_WIDTH + 1.6;
  }
  return ROAD_HALF_WIDTH;
}

// Ultra-fast O(1) spatial-grid projection onto the 10 km x 10 km Rockport road network!
export function projectOntoRoadNetwork(
  x: number,
  z: number,
  allowEscapeBridge = false,
): RoadProjection {
  let bestDistSq = Infinity;
  let bestX = x;
  let bestZ = z;
  let bestDirX = 0;
  let bestDirZ = 1;
  let bestEscape = false;
  let bestEdgeId = '';
  let bestPointIndex = 0;
  let bestSegT = 0;

  const cellIdx = clampCell(z) * GRID_DIM + clampCell(x);
  const bucket = SEGMENT_GRID[cellIdx];
  const checkSeg = (s: RoadSegment) => {
    if (!allowEscapeBridge && s.isEscapeBridge) return;
    const px = x - s.ax;
    const pz = z - s.az;
    let t = (px * s.dx + pz * s.dz) / s.lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const cx = s.ax + s.dx * t;
    const cz = s.az + s.dz * t;
    const ddx = x - cx;
    const ddz = z - cz;
    const dSq = ddx * ddx + ddz * ddz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestZ = cz;
      bestDirX = s.dirX;
      bestDirZ = s.dirZ;
      bestEscape = s.isEscapeBridge;
      bestEdgeId = s.edgeId;
      bestPointIndex = s.pointIndex;
      bestSegT = t;
    }
  };

  if (bucket && bucket.length > 0) {
    for (let i = 0; i < bucket.length; i++) {
      checkSeg(ALL_ROAD_SEGMENTS[bucket[i]]);
    }
  } else {
    for (let i = 0; i < ALL_ROAD_SEGMENTS.length; i++) {
      checkSeg(ALL_ROAD_SEGMENTS[i]);
    }
  }

  const edge = EDGE_BY_ID[bestEdgeId];
  const edgeHalfWidth = getRoadEdgeHalfWidth(bestEdgeId);
  let nearIntersection = false;
  if (edge && edge.points.length >= 2) {
    const segBase = edge.cumDist[bestPointIndex] ?? 0;
    const segNext = edge.cumDist[bestPointIndex + 1] ?? edge.length;
    const distAlong = segBase + (segNext - segBase) * bestSegT;
    const junctionMargin = edgeHalfWidth + 8;
    nearIntersection = distAlong <= junctionMargin || edge.length - distAlong <= junctionMargin;
  }

  return {
    closestX: bestX,
    closestZ: bestZ,
    dist: Math.sqrt(bestDistSq),
    dirX: bestDirX,
    dirZ: bestDirZ,
    isEscapeBridge: bestEscape,
    edgeId: bestEdgeId,
    pointIndex: bestPointIndex,
    segT: bestSegT,
    edgeHalfWidth,
    nearIntersection,
  };
}

// Compute the EXACT shortest road-hugging route from ANY world position (fromX, fromZ)
// to ANY destination (toX, toZ) by slicing the current edge & destination edge directly—
// eliminating backtracking behind the car and ensuring 100% road-following curves!
export function computeExactRoadRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  allowEscapeBridge = false,
): { points: RoadPoint[]; totalLengthM: number; streetNames: string[] } {
  const pStart = projectOntoRoadNetwork(fromX, fromZ, allowEscapeBridge);
  const pEnd = projectOntoRoadNetwork(toX, toZ, allowEscapeBridge);
  const startEdge = EDGE_BY_ID[pStart.edgeId];
  const endEdge = EDGE_BY_ID[pEnd.edgeId];

  const startPt: RoadPoint = { x: pStart.closestX, z: pStart.closestZ };
  const endPt: RoadPoint = { x: pEnd.closestX, z: pEnd.closestZ };

  if (!startEdge || !endEdge) {
    return {
      points: [startPt, endPt],
      totalLengthM: Math.hypot(endPt.x - startPt.x, endPt.z - startPt.z),
      streetNames: [],
    };
  }

  const distAlongEdge = (edge: RoadEdgePolyline, idx: number, t: number): number => {
    const base = edge.cumDist[idx] ?? 0;
    const next = edge.cumDist[idx + 1] ?? edge.length;
    return base + (next - base) * t;
  };

  const sDist = distAlongEdge(startEdge, pStart.pointIndex, pStart.segT);
  const eDist = distAlongEdge(endEdge, pEnd.pointIndex, pEnd.segT);

  const pushUnique = (arr: RoadPoint[], pt: RoadPoint) => {
    const last = arr[arr.length - 1];
    if (!last || Math.hypot(last.x - pt.x, last.z - pt.z) > 0.5) {
      arr.push({ x: Math.round(pt.x * 10) / 10, z: Math.round(pt.z * 10) / 10 });
    }
  };

  // Same edge: slice directly along the road curve between startPt and endPt!
  if (startEdge.id === endEdge.id) {
    const out: RoadPoint[] = [];
    pushUnique(out, startPt);
    if (sDist <= eDist) {
      for (let i = pStart.pointIndex + 1; i <= pEnd.pointIndex; i++) {
        pushUnique(out, startEdge.points[i]);
      }
    } else {
      for (let i = pStart.pointIndex; i >= pEnd.pointIndex + 1; i--) {
        pushUnique(out, startEdge.points[i]);
      }
    }
    pushUnique(out, endPt);
    return {
      points: out,
      totalLengthM: Math.abs(eDist - sDist),
      streetNames: [startEdge.streetName],
    };
  }

  // Evaluate all 4 endpoint combinations so the route NEVER backtracks unnecessarily!
  type Candidate = {
    startToTo: boolean;
    endFromFrom: boolean;
    nodes: string[];
    totalLen: number;
  };
  let best: Candidate | null = null;

  for (const startToTo of [false, true]) {
    const startNodeId = startToTo ? startEdge.to : startEdge.from;
    const startPartialLen = startToTo ? startEdge.length - sDist : sDist;
    for (const endFromFrom of [true, false]) {
      const endNodeId = endFromFrom ? endEdge.from : endEdge.to;
      const endPartialLen = endFromFrom ? eDist : endEdge.length - eDist;
      const mid = findShortestNodePathWithDist(startNodeId, endNodeId, allowEscapeBridge);
      const totalLen = startPartialLen + mid.length + endPartialLen;
      if (!best || totalLen < best.totalLen) {
        best = { startToTo, endFromFrom, nodes: mid.nodes, totalLen };
      }
    }
  }

  if (!best || !Number.isFinite(best.totalLen)) {
    return {
      points: [startPt, endPt],
      totalLengthM: Math.hypot(endPt.x - startPt.x, endPt.z - startPt.z),
      streetNames: [startEdge.streetName],
    };
  }

  const out: RoadPoint[] = [];
  const streets: string[] = [];
  const pushStreet = (name: string) => {
    if (name && streets[streets.length - 1] !== name) {
      streets.push(name);
    }
  };

  // 1. Partial curve along startEdge from player position to chosen exit node
  pushUnique(out, startPt);
  pushStreet(startEdge.streetName);
  if (best.startToTo) {
    for (let i = pStart.pointIndex + 1; i < startEdge.points.length; i++) {
      pushUnique(out, startEdge.points[i]);
    }
  } else {
    for (let i = pStart.pointIndex; i >= 0; i--) {
      pushUnique(out, startEdge.points[i]);
    }
  }

  // 2. Full smooth curves for every intermediate Dijkstra edge
  for (let i = 0; i < best.nodes.length - 1; i++) {
    const pair = EDGE_BY_PAIR[`${best.nodes[i]}->${best.nodes[i + 1]}`];
    if (!pair) continue;
    pushStreet(pair.edge.streetName);
    const pts = pair.reversed ? [...pair.edge.points].reverse() : pair.edge.points;
    for (let k = 0; k < pts.length; k++) {
      pushUnique(out, pts[k]);
    }
  }

  // 3. Partial curve along endEdge from entry node to exact destination point
  pushStreet(endEdge.streetName);
  if (best.endFromFrom) {
    for (let i = 0; i <= pEnd.pointIndex; i++) {
      pushUnique(out, endEdge.points[i]);
    }
  } else {
    for (let i = endEdge.points.length - 1; i >= pEnd.pointIndex + 1; i--) {
      pushUnique(out, endEdge.points[i]);
    }
  }
  pushUnique(out, endPt);

  return {
    points: out,
    totalLengthM: best.totalLen,
    streetNames: streets,
  };
}

// Compute the exact progress (0..1) along the Old Rockport Broken Bridge escape spur
// from rw_west_jct (0) -> old_bridge_end (1) and beyond (>1 = jumped across gap!)
export function getEscapeBridgeProgress(x: number, z: number): {
  onBridge: boolean;
  progress: number;
  lateralDist: number;
} {
  const start = NODE_BY_ID.rw_west_jct;
  const end = NODE_BY_ID.old_bridge_end;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const rx = x - start.x;
  const rz = z - start.z;
  const along = rx * ux + rz * uz;
  const lateral = Math.abs(rx * -uz + rz * ux);
  const progress = along / len;
  return {
    onBridge: progress > 0.05 && progress < 1.8 && lateral < 34,
    progress,
    lateralDist: lateral,
  };
}

// Precomputed bounding boxes for elevated water-crossing bridges (C1-smooth sin² arch up to +7.2m)
interface BridgeBounds {
  edge: RoadEdgePolyline;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const ELEVATED_BRIDGES: BridgeBounds[] = EDGE_POLYLINES.filter(
  (e) => e.isBridge && !e.isEscapeBridge && e.points.length >= 2,
).map((edge) => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of edge.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const pad = ROAD_HALF_WIDTH + 18;
  return { edge, minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
});

export function getElevatedBridgeHeight(x: number, z: number): number {
  let maxH = 0;
  for (let b = 0; b < ELEVATED_BRIDGES.length; b++) {
    const bb = ELEVATED_BRIDGES[b];
    if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
    const pts = bb.edge.points;
    let bestDistSq = Infinity;
    let bestDistAlong = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const c = pts[i + 1];
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.001) continue;
      let t = ((x - a.x) * dx + (z - a.z) * dz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = a.x + dx * t;
      const cz = a.z + dz * t;
      const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        const base = bb.edge.cumDist[i] ?? 0;
        const next = bb.edge.cumDist[i + 1] ?? bb.edge.length;
        bestDistAlong = base + (next - base) * t;
      }
    }
    const maxLat = ROAD_HALF_WIDTH + 14.0;
    if (bestDistSq <= maxLat * maxLat && bb.edge.length > 1) {
      const u = Math.max(0, Math.min(1, bestDistAlong / bb.edge.length));
      // Flat 0m landing apron at both bridge ends so bridge decks meet flat road junctions seamlessly with zero step
      const margin = 0.055;
      if (u > margin && u < 1 - margin) {
        const t = (u - margin) / (1 - margin * 2);
        // Smooth C1 sin² arch peaking at 7.2m over the river/bay and landing flush at 0m with zero slope
        const s = Math.sin(t * Math.PI);
        const h = 7.2 * s * s;
        if (h > maxH) maxH = h;
      }
    }
  }
  return maxH;
}

