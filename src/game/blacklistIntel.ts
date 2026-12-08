import { NODE_BY_ID } from './rockportGraph';
import type { BlacklistRival, CareerState, RivalActivityKind } from './types';

export interface RivalChallengeRequirement {
  id: string;
  label: string;
  currentText: string;
  met: boolean;
  progress: number; // 0..1
}

export interface RivalDossierIntel {
  rank: number;
  territoryLabel: string;
  liveActivityKind: RivalActivityKind;
  activityHeadline: string;
  activityStatus: string;
  cameraTag: string;
  roamNodeId: string;
  roamRouteNodes: string[];
  winCashReward: number;
  winRepReward: number;
  requiredRep: number;
  targetSpeedKmh: number;
  targetShortcuts: number;
  targetWins: number;
}

const INTEL_BY_RANK: Record<number, RivalDossierIntel> = {
  15: {
    rank: 15,
    territoryLabel: 'Hillside Switchbacks & Tunnels',
    liveActivityKind: 'garage_tuning',
    activityHeadline: 'Dialing in turbo boost inside an underground Hillside tune bay',
    activityStatus: 'TUNING IN GARAGE',
    cameraTag: 'CCTV-02 · HILLSIDE UNDERGROUND BAY',
    roamNodeId: 'rw_college_s',
    roamRouteNodes: ['rw_college_s', 'rw_central', 'rw_safehouse', 'rw_college_n'],
    winCashReward: 12000,
    winRepReward: 3500,
    requiredRep: 1000,
    targetSpeedKmh: 175,
    targetShortcuts: 1,
    targetWins: 1,
  },
  14: {
    rank: 14,
    territoryLabel: 'Metro Rail Overpasses',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Smashing wooden barriers through narrow Metro Rail underpass shortcuts',
    activityStatus: 'RUNNING SHORTCUTS',
    cameraTag: 'CAM-11 · METRO RAIL CORRIDOR',
    roamNodeId: 'rw_central',
    roamRouteNodes: ['rw_central', 'rw_east_hwy', 'rw_ne_loop', 'rw_college_n'],
    winCashReward: 16000,
    winRepReward: 4800,
    requiredRep: 2800,
    targetSpeedKmh: 200,
    targetShortcuts: 1,
    targetWins: 2,
  },
  13: {
    rank: 13,
    territoryLabel: 'Hillside Tunnel Corridors',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Testing twin-turbo nitrous pulls through Fairhaven North Tunnel straights',
    activityStatus: 'NITROUS TUNNEL RUN',
    cameraTag: 'DRONE-03 · NORTH HILLSIDE EXPRESS',
    roamNodeId: 'rw_north_ring',
    roamRouteNodes: ['rw_north_ring', 'rw_ne_loop', 'rw_east_hwy', 'rw_college_n'],
    winCashReward: 20000,
    winRepReward: 6200,
    requiredRep: 4800,
    targetSpeedKmh: 215,
    targetShortcuts: 2,
    targetWins: 2,
  },
  12: {
    rank: 12,
    territoryLabel: 'Industrial Docks & Freight Yard',
    liveActivityKind: 'dock_drifting',
    activityHeadline: 'Drifting sideways between shipping containers at Fairhaven Freight Yard',
    activityStatus: 'DRIFTING CONTAINER YARD',
    cameraTag: 'CAM-07 · FAIRHAVEN FREIGHT DOCKS',
    roamNodeId: 'pc_docks_mid',
    roamRouteNodes: ['pc_docks_mid', 'pc_south_bay', 'pc_port_se', 'pc_south_e'],
    winCashReward: 24000,
    winRepReward: 7800,
    requiredRep: 7200,
    targetSpeedKmh: 225,
    targetShortcuts: 2,
    targetWins: 3,
  },
  11: {
    rank: 11,
    territoryLabel: 'Coastal Highway & Bayfront',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Blasting full-boost passes across Fairhaven Harbor Boulevard at dusk',
    activityStatus: 'COASTAL TOP-SPEED TEST',
    cameraTag: 'DRONE-06 · FAIRHAVEN HARBOR BLVD',
    roamNodeId: 'pc_coast_e',
    roamRouteNodes: ['pc_coast_e', 'pc_beach_e', 'pc_south_e', 'pc_docks_mid'],
    winCashReward: 28000,
    winRepReward: 9500,
    requiredRep: 10000,
    targetSpeedKmh: 235,
    targetShortcuts: 2,
    targetWins: 3,
  },
  10: {
    rank: 10,
    territoryLabel: 'Fairhaven Container Terminal',
    liveActivityKind: 'dock_drifting',
    activityHeadline: 'Drifting through industrial shipping containers at night on wet asphalt',
    activityStatus: 'DRIFTING AT DOCKS',
    cameraTag: 'CAM-04 · FAIRHAVEN CONTAINER TERMINAL',
    roamNodeId: 'pc_port_se',
    roamRouteNodes: ['pc_port_se', 'pc_south_bay', 'pc_harbor_w', 'pc_docks_mid'],
    winCashReward: 34000,
    winRepReward: 12000,
    requiredRep: 13500,
    targetSpeedKmh: 245,
    targetShortcuts: 2,
    targetWins: 2,
  },
  9: {
    rank: 9,
    territoryLabel: 'Coastal Highway & Suspension Bridge',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Carving blind coastal tunnel hairpins and bayfront overlooks at redline',
    activityStatus: 'COASTAL APEX RUN',
    cameraTag: 'DRONE-12 · BAYFRONT TUNNEL PASS',
    roamNodeId: 'gp_central',
    roamRouteNodes: ['gp_central', 'gp_pier', 'gp_cove_e', 'gp_north_pass'],
    winCashReward: 40000,
    winRepReward: 14500,
    requiredRep: 17500,
    targetSpeedKmh: 250,
    targetShortcuts: 2,
    targetWins: 3,
  },
  8: {
    rank: 8,
    territoryLabel: 'Metro Harbor Overpass',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Laying down supercharged V8 nitrous launches over the Metro Harbor Overpass',
    activityStatus: 'NITROUS BRIDGE PULLS',
    cameraTag: 'CAM-14 · METRO HARBOR OVERPASS',
    roamNodeId: 'pc_harbor_w',
    roamRouteNodes: ['pc_harbor_w', 'pc_dt_bridge', 'pc_north_jct', 'pc_docks_mid'],
    winCashReward: 46000,
    winRepReward: 17500,
    requiredRep: 22000,
    targetSpeedKmh: 255,
    targetShortcuts: 3,
    targetWins: 4,
  },
  7: {
    rank: 7,
    territoryLabel: 'Downtown & Financial High-Rises',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Threading neon Downtown Fairhaven alleyways and shattering construction barricades',
    activityStatus: 'SHREDDING DOWNTOWN ALLEYS',
    cameraTag: 'CAM-19 · FINANCIAL DISTRICT ALLEY',
    roamNodeId: 'dt_center',
    roamRouteNodes: ['dt_center', 'dt_west_hwy', 'dt_nw_loop', 'dt_north_entry'],
    winCashReward: 54000,
    winRepReward: 21000,
    requiredRep: 27000,
    targetSpeedKmh: 265,
    targetShortcuts: 3,
    targetWins: 4,
  },
  6: {
    rank: 6,
    territoryLabel: 'Downtown Overpasses',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Testing V12 nitrous acceleration across elevated Fairhaven Overpasses',
    activityStatus: 'TESTING N2O ON OVERPASS',
    cameraTag: 'DRONE-09 · FAIRHAVEN SKYLINE EXPRESS',
    roamNodeId: 'dt_west_hwy',
    roamRouteNodes: ['dt_west_hwy', 'dt_skyline_w', 'dt_sw_ramp', 'dt_center'],
    winCashReward: 64000,
    winRepReward: 25000,
    requiredRep: 33000,
    targetSpeedKmh: 275,
    targetShortcuts: 3,
    targetWins: 5,
  },
  5: {
    rank: 5,
    territoryLabel: 'Metro Underpass Basement B2',
    liveActivityKind: 'basement_meet',
    activityHeadline: 'Hosting an illegal midnight dyno & drift session in Metro Basement B2',
    activityStatus: 'UNDERGROUND BASEMENT MEET',
    cameraTag: 'CCTV-B2 · FAIRHAVEN METRO GARAGE B2',
    roamNodeId: 'dt_nw_loop',
    roamRouteNodes: ['dt_nw_loop', 'dt_center', 'dt_east_hwy', 'dt_north_entry'],
    winCashReward: 76000,
    winRepReward: 30000,
    requiredRep: 40000,
    targetSpeedKmh: 285,
    targetShortcuts: 4,
    targetWins: 5,
  },
  4: {
    rank: 4,
    territoryLabel: 'Downtown Waterfront & Docks',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Outrunning Fairhaven PD interceptors across wet neon waterfront lanes',
    activityStatus: 'EVADING HEAT 4 PURSUIT',
    cameraTag: 'CHOPPER-2 · FAIRHAVEN WATERFRONT',
    roamNodeId: 'dt_east_hwy',
    roamRouteNodes: ['dt_east_hwy', 'dt_se_corner', 'dt_south_stadium', 'dt_center'],
    winCashReward: 90000,
    winRepReward: 36000,
    requiredRep: 48000,
    targetSpeedKmh: 295,
    targetShortcuts: 4,
    targetWins: 6,
  },
  3: {
    rank: 3,
    territoryLabel: 'Fairhaven Arena & South Marina',
    liveActivityKind: 'garage_tuning',
    activityHeadline: 'Prepping twin-turbo ECU maps in a spotlight underground penthouse bay',
    activityStatus: 'DYNO TUNING IN GARAGE',
    cameraTag: 'CCTV-08 · SOUTH MARINA SAFEHOUSE',
    roamNodeId: 'dt_south_stadium',
    roamRouteNodes: ['dt_south_stadium', 'dt_marina_s', 'dt_sw_ramp', 'dt_se_corner'],
    winCashReward: 110000,
    winRepReward: 44000,
    requiredRep: 58000,
    targetSpeedKmh: 305,
    targetShortcuts: 4,
    targetWins: 7,
  },
  2: {
    rank: 2,
    territoryLabel: 'Skyline West & Downtown Core',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Slicing through Heat 5 roadblocks on the elevated Skyline Freeway',
    activityStatus: 'EVADING HEAT 5 ROADBLOCKS',
    cameraTag: 'CHOPPER-1 · SKYLINE INTERCEPT',
    roamNodeId: 'dt_skyline_w',
    roamRouteNodes: ['dt_skyline_w', 'dt_outer_sw', 'dt_sw_ramp', 'dt_west_hwy'],
    winCashReward: 135000,
    winRepReward: 55000,
    requiredRep: 70000,
    targetSpeedKmh: 315,
    targetShortcuts: 5,
    targetWins: 8,
  },
  1: {
    rank: 1,
    territoryLabel: 'Downtown Overpasses & Central Bridge',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Parading your stolen BMW M3 GTR through Downtown while taunting Fairhaven PD',
    activityStatus: 'CRUISING IN YOUR M3 GTR',
    cameraTag: 'LIVE FEED #1 · FAIRHAVEN OVERPASS',
    roamNodeId: 'dt_north_entry',
    roamRouteNodes: ['dt_north_entry', 'dt_center', 'dt_west_hwy', 'dt_east_hwy'],
    winCashReward: 200000,
    winRepReward: 85000,
    requiredRep: 85000,
    targetSpeedKmh: 325,
    targetShortcuts: 5,
    targetWins: 10,
  },
};

export function getRivalIntel(rank: number): RivalDossierIntel {
  return INTEL_BY_RANK[rank] ?? INTEL_BY_RANK[15];
}

export function getRivalMapPosition(rank: number): { x: number; z: number } {
  const intel = getRivalIntel(rank);
  const node = NODE_BY_ID[intel.roamNodeId] ?? NODE_BY_ID.dt_center;
  return { x: node.x, z: node.z };
}

export function evaluateRivalChallengeRequirements(
  career: CareerState,
  rival: BlacklistRival,
): {
  requirements: RivalChallengeRequirement[];
  allMet: boolean;
  completedCount: number;
} {
  const intel = getRivalIntel(rival.rank);
  const winsNow = career.rapSheet.racesWon;
  const speedNow = Math.max(career.topSpeedKmh ?? 0, Math.round((career.rapSheet.topSpeedMph ?? 0) * 1.609));
  const shortcutsNow = career.discoveredShortcuts?.length ?? 0;
  const repNow = Math.max(career.rep ?? 0, Math.round((career.bounty ?? 0) * 0.6));

  const requirements: RivalChallengeRequirement[] = [
    {
      id: `req_wins_${rival.rank}`,
      label: `Win ${intel.targetWins} Street Race${intel.targetWins > 1 ? 's' : ''}`,
      currentText: `${Math.min(winsNow, intel.targetWins)} / ${intel.targetWins}`,
      met: winsNow >= intel.targetWins,
      progress: Math.min(1, winsNow / Math.max(1, intel.targetWins)),
    },
    {
      id: `req_speed_${rival.rank}`,
      label: `Hit ${intel.targetSpeedKmh} KM/H Top Speed`,
      currentText: `${Math.min(speedNow, intel.targetSpeedKmh)} / ${intel.targetSpeedKmh} KM/H`,
      met: speedNow >= intel.targetSpeedKmh,
      progress: Math.min(1, speedNow / Math.max(1, intel.targetSpeedKmh)),
    },
    {
      id: `req_shortcut_${rival.rank}`,
      label: `Discover ${intel.targetShortcuts} Map Shortcut${intel.targetShortcuts > 1 ? 's' : ''}`,
      currentText: `${Math.min(shortcutsNow, intel.targetShortcuts)} / ${intel.targetShortcuts}`,
      met: shortcutsNow >= intel.targetShortcuts,
      progress: Math.min(1, shortcutsNow / Math.max(1, intel.targetShortcuts)),
    },
    {
      id: `req_rep_${rival.rank}`,
      label: `Reach ${intel.requiredRep.toLocaleString()} REP`,
      currentText: `${Math.min(repNow, intel.requiredRep).toLocaleString()} / ${intel.requiredRep.toLocaleString()}`,
      met: repNow >= intel.requiredRep,
      progress: Math.min(1, repNow / Math.max(1, intel.requiredRep)),
    },
  ];

  const completedCount = requirements.filter((r) => r.met).length;
  return {
    requirements,
    allMet: completedCount === requirements.length,
    completedCount,
  };
}
