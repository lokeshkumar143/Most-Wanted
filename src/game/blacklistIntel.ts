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
    territoryLabel: 'Hillside & Rosewood',
    liveActivityKind: 'garage_tuning',
    activityHeadline: 'Dialing in turbo boost on his Red/Black Golf GTI in a Hillside tune bay',
    activityStatus: 'TUNING IN GARAGE',
    cameraTag: 'CCTV-02 · HILLSIDE & ROSEWOOD BAY',
    roamNodeId: 'rw_college_s',
    roamRouteNodes: ['rw_college_s', 'rw_central', 'rw_safehouse', 'rw_college_n'],
    winCashReward: 12000,
    winRepReward: 3500,
    requiredRep: 1000,
    targetSpeedKmh: 175,
    targetShortcuts: 1,
    targetWins: 2,
  },
  14: {
    rank: 14,
    territoryLabel: 'Rosewood & Metro Loop',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Drifting his Orange/Gold Lexus IS300 beneath Metro Loop viaducts',
    activityStatus: 'DRIFTING METRO LOOP',
    cameraTag: 'CAM-11 · ROSEWOOD METRO LOOP',
    roamNodeId: 'rw_central',
    roamRouteNodes: ['rw_central', 'rw_east_hwy', 'rw_ne_loop', 'rw_college_n'],
    winCashReward: 16000,
    winRepReward: 4800,
    requiredRep: 2800,
    targetSpeedKmh: 200,
    targetShortcuts: 1,
    targetWins: 3,
  },
  13: {
    rank: 13,
    territoryLabel: 'Freight Docks',
    liveActivityKind: 'dock_drifting',
    activityHeadline: 'Testing twin-turbo pulls in his White/Blue Toyota Supra across Freight Docks',
    activityStatus: 'FREIGHT DOCKS RUN',
    cameraTag: 'CAM-07 · FAIRHAVEN FREIGHT DOCKS',
    roamNodeId: 'pc_docks_mid',
    roamRouteNodes: ['pc_docks_mid', 'pc_south_bay', 'pc_port_se', 'pc_south_e'],
    winCashReward: 20000,
    winRepReward: 6200,
    requiredRep: 4800,
    targetSpeedKmh: 215,
    targetShortcuts: 2,
    targetWins: 4,
  },
  12: {
    rank: 12,
    territoryLabel: 'Downtown & Grand Central',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Carving Grand Central corners in her Silver/Red Mazda RX-8',
    activityStatus: 'GRAND CENTRAL APEX',
    cameraTag: 'CAM-19 · GRAND CENTRAL TERMINAL',
    roamNodeId: 'dt_center',
    roamRouteNodes: ['dt_center', 'dt_north_entry', 'dt_nw_loop', 'dt_west_hwy'],
    winCashReward: 24000,
    winRepReward: 7800,
    requiredRep: 7200,
    targetSpeedKmh: 225,
    targetShortcuts: 2,
    targetWins: 4,
  },
  11: {
    rank: 11,
    territoryLabel: 'Marina & Bayfront',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Blasting full-boost passes along Marina & Bayfront in his Eclipse GT',
    activityStatus: 'BAYFRONT BOOST TEST',
    cameraTag: 'DRONE-06 · MARINA & BAYFRONT',
    roamNodeId: 'pc_coast_e',
    roamRouteNodes: ['pc_coast_e', 'pc_beach_e', 'pc_south_e', 'pc_docks_mid'],
    winCashReward: 28000,
    winRepReward: 9500,
    requiredRep: 10000,
    targetSpeedKmh: 235,
    targetShortcuts: 2,
    targetWins: 5,
  },
  10: {
    rank: 10,
    territoryLabel: 'Financial High-Rises',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Running high-speed passes through Financial High-Rises in his Flame Cayman S',
    activityStatus: 'HIGH-RISE SPEED RUN',
    cameraTag: 'CAM-04 · FINANCIAL HIGH-RISES',
    roamNodeId: 'dt_west_hwy',
    roamRouteNodes: ['dt_west_hwy', 'dt_nw_loop', 'dt_center', 'dt_south_stadium'],
    winCashReward: 34000,
    winRepReward: 12000,
    requiredRep: 13500,
    targetSpeedKmh: 245,
    targetShortcuts: 2,
    targetWins: 5,
  },
  9: {
    rank: 9,
    territoryLabel: 'Canyon Summit & Hills',
    liveActivityKind: 'alley_run',
    activityHeadline: 'Attacking Canyon Summit switchbacks in his AWD Lancer EVO VIII',
    activityStatus: 'CANYON SUMMIT RUN',
    cameraTag: 'DRONE-12 · CANYON SUMMIT HILLS',
    roamNodeId: 'rw_north_ring',
    roamRouteNodes: ['rw_north_ring', 'rw_nw_curve', 'rw_forest_nw', 'rw_ne_loop'],
    winCashReward: 40000,
    winRepReward: 14500,
    requiredRep: 17500,
    targetSpeedKmh: 250,
    targetShortcuts: 2,
    targetWins: 6,
  },
  8: {
    rank: 8,
    territoryLabel: 'Coastal Highway',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Laying down supercharged V8 launches along the Coastal Highway in her Mustang GT',
    activityStatus: 'COASTAL V8 PULLS',
    cameraTag: 'CAM-14 · COASTAL HIGHWAY',
    roamNodeId: 'gp_cove_e',
    roamRouteNodes: ['gp_cove_e', 'gp_pier', 'gp_north_pass', 'gp_central'],
    winCashReward: 46000,
    winRepReward: 17500,
    requiredRep: 22000,
    targetSpeedKmh: 255,
    targetShortcuts: 3,
    targetWins: 6,
  },
  7: {
    rank: 7,
    territoryLabel: 'Fairhaven Bay Bridge',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Slicing across Fairhaven Bay Bridge in her custom Mercedes-Benz CLK 500',
    activityStatus: 'BAY BRIDGE BLITZ',
    cameraTag: 'CHOPPER-3 · FAIRHAVEN BAY BRIDGE',
    roamNodeId: 'gp_central',
    roamRouteNodes: ['gp_central', 'pc_north_jct', 'pc_dt_bridge', 'rw_bridge_jct'],
    winCashReward: 54000,
    winRepReward: 21000,
    requiredRep: 27000,
    targetSpeedKmh: 265,
    targetShortcuts: 3,
    targetWins: 7,
  },
  6: {
    rank: 6,
    territoryLabel: 'Downtown & Beltway',
    liveActivityKind: 'highway_nitrous',
    activityHeadline: 'Pushing his Lamborghini Gallardo past 215 MPH along Downtown & Beltway',
    activityStatus: 'BELTWAY TOP-SPEED RUN',
    cameraTag: 'DRONE-09 · DOWNTOWN & BELTWAY',
    roamNodeId: 'dt_east_hwy',
    roamRouteNodes: ['dt_east_hwy', 'dt_se_corner', 'dt_south_stadium', 'dt_center'],
    winCashReward: 64000,
    winRepReward: 25000,
    requiredRep: 33000,
    targetSpeedKmh: 275,
    targetShortcuts: 3,
    targetWins: 7,
  },
  5: {
    rank: 5,
    territoryLabel: 'Industrial Foundry',
    liveActivityKind: 'basement_meet',
    activityHeadline: 'Tuning his twin-turbo Corvette C6 at the Industrial Foundry meet',
    activityStatus: 'FOUNDRY DYNO MEET',
    cameraTag: 'CCTV-B2 · INDUSTRIAL FOUNDRY',
    roamNodeId: 'pc_harbor_w',
    roamRouteNodes: ['pc_harbor_w', 'pc_south_bay', 'pc_docks_mid', 'pc_north_jct'],
    winCashReward: 76000,
    winRepReward: 30000,
    requiredRep: 40000,
    targetSpeedKmh: 285,
    targetShortcuts: 4,
    targetWins: 8,
  },
  4: {
    rank: 4,
    territoryLabel: 'Coastal Cliff & Bridge',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Outrunning Fairhaven PD interceptors across Coastal Cliff & Bridge in his Viper SRT10',
    activityStatus: 'EVADING HEAT 4 PURSUIT',
    cameraTag: 'CHOPPER-2 · COASTAL CLIFF & BRIDGE',
    roamNodeId: 'gp_pier',
    roamRouteNodes: ['gp_pier', 'gp_lighthouse_ne', 'gp_cove_e', 'gp_central'],
    winCashReward: 90000,
    winRepReward: 36000,
    requiredRep: 48000,
    targetSpeedKmh: 295,
    targetShortcuts: 4,
    targetWins: 8,
  },
  3: {
    rank: 3,
    territoryLabel: 'Observatory Switchbacks',
    liveActivityKind: 'garage_tuning',
    activityHeadline: 'Prepping his gold Aston Martin DB9 along the Observatory Switchbacks',
    activityStatus: 'OBSERVATORY HILL RUN',
    cameraTag: 'CCTV-08 · OBSERVATORY SWITCHBACKS',
    roamNodeId: 'rw_college_n',
    roamRouteNodes: ['rw_college_n', 'rw_college_s', 'rw_safehouse', 'rw_nw_curve'],
    winCashReward: 110000,
    winRepReward: 44000,
    requiredRep: 58000,
    targetSpeedKmh: 305,
    targetShortcuts: 4,
    targetWins: 9,
  },
  2: {
    rank: 2,
    territoryLabel: 'Fairhaven Express Loop',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Slicing through Heat 5 roadblocks on Fairhaven Express Loop in his SLR McLaren',
    activityStatus: 'EVADING HEAT 5 ROADBLOCKS',
    cameraTag: 'CHOPPER-1 · FAIRHAVEN EXPRESS LOOP',
    roamNodeId: 'dt_skyline_w',
    roamRouteNodes: ['dt_skyline_w', 'dt_outer_sw', 'dt_sw_ramp', 'dt_west_hwy'],
    winCashReward: 135000,
    winRepReward: 55000,
    requiredRep: 70000,
    targetSpeedKmh: 315,
    targetShortcuts: 5,
    targetWins: 10,
  },
  1: {
    rank: 1,
    territoryLabel: 'All Fairhaven Districts',
    liveActivityKind: 'heat_evasion',
    activityHeadline: 'Parading your stolen BMW M3 GTR across every Fairhaven district while taunting PD',
    activityStatus: 'DRIVING YOUR STOLEN M3 GTR',
    cameraTag: 'LIVE FEED #1 · ALL FAIRHAVEN DISTRICTS',
    roamNodeId: 'dt_north_entry',
    roamRouteNodes: ['dt_north_entry', 'dt_center', 'dt_west_hwy', 'dt_east_hwy'],
    winCashReward: 250000,
    winRepReward: 95000,
    requiredRep: 95000,
    targetSpeedKmh: 325,
    targetShortcuts: 5,
    targetWins: 12,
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
