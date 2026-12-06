import * as THREE from 'three';
import type { DistrictId, Waypoint } from './types';

// Exact 1-to-1 coordinate mapping between the attached Rockport City Map PNG
// (/assets/aistudio/Screenshot_2026-12-06_at_11.13.01_AM_55d68f93.png) and 3D world space.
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
      return 'Rosewood Autumn Hills';
    case 'downtown':
      return 'Downtown Rockport';
    case 'graypoint':
      return 'Gray Point Canyon';
    case 'camden':
      return 'Point Camden Beach & Docks';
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

export interface RockportEdgeDef {
  id: string;
  from: string;
  to: string;
  viaUv?: Array<[number, number]>;
  isHighway?: boolean;
  isBridge?: boolean;
  isTunnel?: boolean;
  isEscapeBridge?: boolean;
}

export interface RoadPoint {
  x: number;
  z: number;
}

export interface RoadEdgePolyline {
  id: string;
  from: string;
  to: string;
  isHighway: boolean;
  isBridge: boolean;
  isTunnel: boolean;
  isEscapeBridge: boolean;
  points: RoadPoint[];
  length: number;
}

export interface RoadSegment {
  edgeId: string;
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

// 50 key junctions spanning the full 10 km x 10 km Rockport County road network!
export const ROCKPORT_NODES: RockportNode[] = [
  // ROSEWOOD AUTUMN HILLS & CAMPUS (Northwest)
  makeNode('old_bridge_end', 0.036, 0.392, 'rosewood', 'Old Rockport Broken Bridge', true, false),
  makeNode('rw_forest_nw', 0.095, 0.135, 'rosewood', 'Timberline Forest Pass', false, false),
  makeNode('rw_hill_crest', 0.225, 0.055, 'rosewood', 'Rosewood Ridge Tunnel Pass', false, false),
  makeNode('rw_west_jct', 0.155, 0.320, 'rosewood', 'Rosewood West Interchange', false, true),
  makeNode('rw_nw_curve', 0.155, 0.175, 'rosewood', 'Rosewood North Hwy', false, true),
  makeNode('rw_north_ring', 0.315, 0.082, 'rosewood', 'Rosewood Highway 99', false, false),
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
  makeNode('pc_bridge_bay', 0.648, 0.865, 'camden', 'Camden Bay Suspension Bridge', false, false),
  makeNode('pc_north_jct', 0.638, 0.618, 'camden', 'Camden Turnpike', false, true),
  makeNode('pc_coast_e', 0.832, 0.572, 'camden', 'Camden Palm Boulevard', false, true),
  makeNode('pc_beach_e', 0.875, 0.652, 'camden', 'Golden Sands Beachfront', false, true),
  makeNode('pc_docks_mid', 0.752, 0.658, 'camden', 'Point Camden Cargo Docks', false, true),
  makeNode('pc_harbor_w', 0.665, 0.725, 'camden', 'Camden Harbor Tunnel Entry', false, true),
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
  makeNode('dt_south_stadium', 0.325, 0.898, 'downtown', 'Rockport Arena Dome', false, true),
  makeNode('dt_se_corner', 0.495, 0.865, 'downtown', 'Downtown South Turnpike', false, true),
  makeNode('dt_outer_sw', 0.088, 0.845, 'downtown', 'Westbay Coastal Freeway', false, false),
  makeNode('dt_outer_s', 0.445, 0.955, 'downtown', 'South Harbor Expressway', false, false),
];

export const NODE_BY_ID: Record<string, RockportNode> = Object.fromEntries(
  ROCKPORT_NODES.map((n) => [n.id, n]),
);

// 49 curved highway & street segments matching the Rockport City Map PNG
export const ROCKPORT_EDGES: RockportEdgeDef[] = [
  // Old Rockport Broken Bridge escape spur (far West Rosewood)
  {
    id: 'e_old_bridge',
    from: 'rw_west_jct',
    to: 'old_bridge_end',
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
    viaUv: [[0.172, 0.252]],
    isHighway: true,
  },
  {
    id: 'e_rw_2',
    from: 'rw_nw_curve',
    to: 'rw_north_ring',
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
    viaUv: [[0.498, 0.455]],
    isHighway: true,
  },
  {
    id: 'e_rw_6',
    from: 'rw_west_jct',
    to: 'rw_south_west',
    viaUv: [[0.125, 0.392]],
    isHighway: true,
  },
  {
    id: 'e_rw_7',
    from: 'rw_south_west',
    to: 'rw_south_gate',
    viaUv: [[0.285, 0.502]],
    isHighway: true,
  },
  {
    id: 'e_rw_8',
    from: 'rw_south_gate',
    to: 'rw_bridge_jct',
    viaUv: [[0.435, 0.515]],
  },
  {
    id: 'e_rw_9',
    from: 'rw_west_jct',
    to: 'rw_safehouse',
    viaUv: [[0.205, 0.342]],
  },
  {
    id: 'e_rw_10',
    from: 'rw_safehouse',
    to: 'rw_central',
    viaUv: [[0.328, 0.405]],
  },
  {
    id: 'e_rw_11',
    from: 'rw_central',
    to: 'rw_bridge_jct',
    viaUv: [[0.468, 0.495]],
  },
  {
    id: 'e_rw_12',
    from: 'rw_central',
    to: 'rw_east_hwy',
    viaUv: [[0.472, 0.382]],
  },
  {
    id: 'e_rw_13',
    from: 'rw_central',
    to: 'rw_south_gate',
    viaUv: [[0.405, 0.485]],
  },
  {
    id: 'e_rw_14',
    from: 'rw_nw_curve',
    to: 'rw_college_n',
    viaUv: [[0.238, 0.148]],
  },
  {
    id: 'e_rw_15',
    from: 'rw_north_ring',
    to: 'rw_college_n',
    viaUv: [[0.305, 0.142]],
  },
  {
    id: 'e_rw_16',
    from: 'rw_college_n',
    to: 'rw_ne_loop',
    viaUv: [[0.435, 0.168]],
  },
  {
    id: 'e_rw_17',
    from: 'rw_college_n',
    to: 'rw_college_s',
    viaUv: [[0.372, 0.245]],
  },
  {
    id: 'e_rw_18',
    from: 'rw_college_n',
    to: 'rw_safehouse',
    viaUv: [[0.292, 0.268]],
  },
  {
    id: 'e_rw_19',
    from: 'rw_college_s',
    to: 'rw_central',
    viaUv: [[0.385, 0.355]],
  },
  {
    id: 'e_rw_20',
    from: 'rw_college_s',
    to: 'rw_east_hwy',
    viaUv: [[0.455, 0.295]],
  },

  // Rosewood <-> Gray Point & Gray Point Coastal Loop
  {
    id: 'e_gp_1',
    from: 'rw_east_hwy',
    to: 'gp_west_jct',
    viaUv: [[0.558, 0.402]],
    isHighway: true,
  },
  {
    id: 'e_gp_2',
    from: 'rw_bridge_jct',
    to: 'gp_west_jct',
    viaUv: [[0.552, 0.515]],
  },
  {
    id: 'e_gp_3',
    from: 'gp_west_jct',
    to: 'gp_north_pass',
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
    viaUv: [[0.735, 0.258]],
    isHighway: true,
  },
  {
    id: 'e_gp_5',
    from: 'gp_cove_e',
    to: 'gp_pier',
    viaUv: [[0.788, 0.368]],
    isHighway: true,
  },
  {
    id: 'e_gp_6',
    from: 'gp_west_jct',
    to: 'gp_central',
    viaUv: [[0.615, 0.478]],
  },
  {
    id: 'e_gp_7',
    from: 'gp_central',
    to: 'gp_pier',
    viaUv: [[0.715, 0.455]],
  },
  {
    id: 'e_gp_8',
    from: 'gp_north_pass',
    to: 'gp_central',
    viaUv: [[0.688, 0.365]],
  },

  // Gray Point <-> Point Camden & Point Camden Streets/Bridges
  {
    id: 'e_pc_1',
    from: 'gp_central',
    to: 'pc_north_jct',
    viaUv: [[0.642, 0.562]],
    isHighway: true,
  },
  {
    id: 'e_pc_2',
    from: 'gp_pier',
    to: 'pc_coast_e',
    viaUv: [[0.798, 0.518]],
    isHighway: true,
  },
  {
    id: 'e_pc_3',
    from: 'pc_north_jct',
    to: 'pc_coast_e',
    viaUv: [[0.742, 0.582]],
  },
  {
    id: 'e_pc_4',
    from: 'pc_coast_e',
    to: 'pc_beach_e',
    viaUv: [[0.865, 0.608]],
    isHighway: true,
  },
  {
    id: 'e_pc_5',
    from: 'pc_beach_e',
    to: 'pc_south_e',
    viaUv: [[0.875, 0.708]],
    isHighway: true,
  },
  {
    id: 'e_pc_6',
    from: 'pc_south_e',
    to: 'pc_south_bay',
    viaUv: [[0.802, 0.795]],
    isHighway: true,
  },
  {
    id: 'e_pc_7',
    from: 'pc_coast_e',
    to: 'pc_docks_mid',
    viaUv: [[0.785, 0.618]],
  },
  {
    id: 'e_pc_8',
    from: 'pc_docks_mid',
    to: 'pc_beach_e',
    viaUv: [[0.818, 0.655]],
  },
  {
    id: 'e_pc_9',
    from: 'pc_docks_mid',
    to: 'pc_south_e',
    viaUv: [[0.795, 0.722]],
  },
  {
    id: 'e_pc_10',
    from: 'pc_docks_mid',
    to: 'pc_harbor_w',
    viaUv: [[0.708, 0.672]],
    isBridge: true,
  },
  {
    id: 'e_pc_11',
    from: 'pc_north_jct',
    to: 'pc_harbor_w',
    viaUv: [[0.655, 0.668]],
  },
  {
    id: 'e_pc_12',
    from: 'pc_harbor_w',
    to: 'pc_south_bay',
    viaUv: [[0.682, 0.812]],
    isBridge: true,
  },
  {
    id: 'e_pc_13',
    from: 'rw_bridge_jct',
    to: 'pc_dt_bridge',
    viaUv: [[0.548, 0.618]],
    isBridge: true,
  },
  {
    id: 'e_pc_14',
    from: 'pc_dt_bridge',
    to: 'pc_north_jct',
    viaUv: [[0.608, 0.625]],
  },
  {
    id: 'e_pc_15',
    from: 'pc_dt_bridge',
    to: 'pc_harbor_w',
    viaUv: [[0.618, 0.695]],
  },

  // Rosewood / Point Camden <-> Downtown Rockport & Downtown Grid
  {
    id: 'e_dt_1',
    from: 'rw_south_gate',
    to: 'dt_north_entry',
    viaUv: [[0.402, 0.588]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_dt_2',
    from: 'rw_bridge_jct',
    to: 'dt_north_entry',
    viaUv: [[0.468, 0.608]],
    isBridge: true,
  },
  {
    id: 'e_dt_3',
    from: 'dt_north_entry',
    to: 'dt_nw_loop',
    viaUv: [[0.355, 0.648]],
    isHighway: true,
  },
  {
    id: 'e_dt_4',
    from: 'dt_nw_loop',
    to: 'dt_west_hwy',
    viaUv: [[0.268, 0.705]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_dt_5',
    from: 'dt_west_hwy',
    to: 'dt_sw_ramp',
    viaUv: [[0.232, 0.802]],
    isHighway: true,
  },
  {
    id: 'e_dt_6',
    from: 'dt_sw_ramp',
    to: 'dt_south_stadium',
    viaUv: [[0.262, 0.882]],
    isHighway: true,
  },
  {
    id: 'e_dt_7',
    from: 'dt_south_stadium',
    to: 'dt_se_corner',
    viaUv: [[0.422, 0.875]],
    isHighway: true,
  },
  {
    id: 'e_dt_8',
    from: 'dt_se_corner',
    to: 'dt_east_hwy',
    viaUv: [[0.548, 0.805]],
    isHighway: true,
  },
  {
    id: 'e_dt_9',
    from: 'dt_east_hwy',
    to: 'pc_dt_bridge',
    viaUv: [[0.555, 0.685]],
    isHighway: true,
  },
  {
    id: 'e_dt_10',
    from: 'dt_north_entry',
    to: 'dt_east_hwy',
    viaUv: [[0.502, 0.652]],
  },
  {
    id: 'e_dt_11',
    from: 'dt_north_entry',
    to: 'dt_center',
    viaUv: [[0.415, 0.688]],
  },
  {
    id: 'e_dt_12',
    from: 'dt_west_hwy',
    to: 'dt_center',
    viaUv: [[0.332, 0.748]],
  },
  {
    id: 'e_dt_13',
    from: 'dt_center',
    to: 'dt_east_hwy',
    viaUv: [[0.468, 0.742]],
  },
  {
    id: 'e_dt_14',
    from: 'dt_center',
    to: 'dt_south_stadium',
    viaUv: [[0.362, 0.822]],
  },
  {
    id: 'e_dt_15',
    from: 'dt_center',
    to: 'dt_se_corner',
    viaUv: [[0.455, 0.812]],
  },

  // NEW OUTER SCENIC BELTWAYS, CANYON SWITCHBACKS, BEACHFRONT & MARINA HIGHWAYS!
  {
    id: 'e_ext_rw_1',
    from: 'rw_west_jct',
    to: 'rw_forest_nw',
    viaUv: [[0.092, 0.235]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_2',
    from: 'rw_forest_nw',
    to: 'rw_hill_crest',
    viaUv: [[0.148, 0.072]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_3',
    from: 'rw_hill_crest',
    to: 'rw_north_ring',
    viaUv: [[0.272, 0.058]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_rw_4',
    from: 'rw_forest_nw',
    to: 'rw_nw_curve',
    viaUv: [[0.128, 0.158]],
  },
  {
    id: 'e_ext_rw_5',
    from: 'rw_forest_nw',
    to: 'rw_outer_w',
    viaUv: [[0.072, 0.185]],
    isHighway: true,
  },
  {
    id: 'e_ext_rw_6',
    from: 'rw_outer_w',
    to: 'rw_west_jct',
    viaUv: [[0.105, 0.295]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_1',
    from: 'rw_ne_loop',
    to: 'gp_canyon_n',
    viaUv: [[0.595, 0.088]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_gp_2',
    from: 'gp_canyon_n',
    to: 'gp_north_pass',
    viaUv: [[0.678, 0.162]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_3',
    from: 'gp_canyon_n',
    to: 'gp_lighthouse_ne',
    viaUv: [[0.762, 0.125]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_7',
    from: 'gp_canyon_n',
    to: 'gp_outer_ne',
    viaUv: [[0.702, 0.068]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_8',
    from: 'gp_outer_ne',
    to: 'gp_lighthouse_ne',
    viaUv: [[0.818, 0.098]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_gp_4',
    from: 'gp_lighthouse_ne',
    to: 'gp_cove_e',
    viaUv: [[0.822, 0.242]],
  },
  {
    id: 'e_ext_gp_5',
    from: 'gp_lighthouse_ne',
    to: 'gp_cliff_loop',
    viaUv: [[0.875, 0.285]],
    isHighway: true,
  },
  {
    id: 'e_ext_gp_6',
    from: 'gp_cliff_loop',
    to: 'gp_pier',
    viaUv: [[0.822, 0.415]],
  },
  {
    id: 'e_ext_pc_1',
    from: 'gp_cliff_loop',
    to: 'pc_boardwalk_ne',
    viaUv: [[0.892, 0.468]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_2',
    from: 'pc_boardwalk_ne',
    to: 'pc_coast_e',
    viaUv: [[0.872, 0.565]],
  },
  {
    id: 'e_ext_pc_3',
    from: 'pc_boardwalk_ne',
    to: 'pc_beach_e',
    viaUv: [[0.908, 0.612]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_4',
    from: 'pc_south_e',
    to: 'pc_port_se',
    viaUv: [[0.892, 0.788]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_5',
    from: 'pc_port_se',
    to: 'pc_south_bay',
    viaUv: [[0.822, 0.848]],
    isHighway: true,
  },
  {
    id: 'e_ext_pc_6',
    from: 'pc_south_bay',
    to: 'pc_bridge_bay',
    viaUv: [[0.702, 0.858]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_ext_pc_7',
    from: 'pc_bridge_bay',
    to: 'dt_se_corner',
    viaUv: [[0.572, 0.872]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_ext_pc_tunnel',
    from: 'pc_harbor_w',
    to: 'pc_docks_mid',
    viaUv: [[0.712, 0.692]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_dt_1',
    from: 'rw_south_west',
    to: 'dt_skyline_w',
    viaUv: [[0.145, 0.585]],
    isHighway: true,
    isBridge: true,
  },
  {
    id: 'e_ext_dt_2',
    from: 'dt_skyline_w',
    to: 'dt_nw_loop',
    viaUv: [[0.205, 0.678]],
  },
  {
    id: 'e_ext_dt_3',
    from: 'dt_skyline_w',
    to: 'dt_sw_ramp',
    viaUv: [[0.155, 0.805]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_7',
    from: 'dt_skyline_w',
    to: 'dt_outer_sw',
    viaUv: [[0.095, 0.785]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_8',
    from: 'dt_outer_sw',
    to: 'dt_marina_s',
    viaUv: [[0.155, 0.922]],
    isHighway: true,
    isTunnel: true,
  },
  {
    id: 'e_ext_dt_4',
    from: 'dt_sw_ramp',
    to: 'dt_marina_s',
    viaUv: [[0.222, 0.915]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_5',
    from: 'dt_marina_s',
    to: 'dt_south_stadium',
    viaUv: [[0.305, 0.935]],
  },
  {
    id: 'e_ext_dt_6',
    from: 'dt_marina_s',
    to: 'dt_se_corner',
    viaUv: [[0.415, 0.935]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_9',
    from: 'dt_marina_s',
    to: 'dt_outer_s',
    viaUv: [[0.365, 0.962]],
    isHighway: true,
  },
  {
    id: 'e_ext_dt_10',
    from: 'dt_outer_s',
    to: 'pc_bridge_bay',
    viaUv: [[0.555, 0.928]],
    isHighway: true,
    isBridge: true,
  },
];

// Build smooth sampled 3D Catmull-Rom polylines for every Rockport edge
export const EDGE_POLYLINES: RoadEdgePolyline[] = [];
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
  const divisions = Math.max(10, Math.min(28, Math.round(rawLen / 85)));
  const sampled = curve.getPoints(divisions);
  const points: RoadPoint[] = sampled.map((p) => ({ x: p.x, z: p.z }));

  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const len = Math.sqrt(lenSq);
    if (len < 0.01) continue;
    totalLen += len;
    ALL_ROAD_SEGMENTS.push({
      edgeId: def.id,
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
    isHighway: !!def.isHighway,
    isBridge: !!def.isBridge,
    isTunnel: !!def.isTunnel,
    isEscapeBridge: !!def.isEscapeBridge,
    points,
    length: totalLen,
  };

  EDGE_POLYLINES.push(poly);
  EDGE_BY_PAIR[`${def.from}->${def.to}`] = { edge: poly, reversed: false };
  EDGE_BY_PAIR[`${def.to}->${def.from}`] = { edge: poly, reversed: true };
  ADJACENCY[def.from].push({ to: def.to, edge: poly, reversed: false });
  ADJACENCY[def.to].push({ to: def.from, edge: poly, reversed: true });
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

// Dijkstra shortest road path between any two Rockport nodes
export function findShortestNodePath(
  startId: string,
  goalId: string,
  allowEscapeBridge = true,
): string[] {
  if (startId === goalId) return [startId];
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
  return out[0] === startId ? out : [startId, goalId];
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

  return {
    closestX: bestX,
    closestZ: bestZ,
    dist: Math.sqrt(bestDistSq),
    dirX: bestDirX,
    dirZ: bestDirZ,
    isEscapeBridge: bestEscape,
    edgeId: bestEdgeId,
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
