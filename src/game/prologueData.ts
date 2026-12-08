import { getOutgoingHeadingFromNode, NODE_BY_ID } from './rockportGraph';
import type { SafehouseId } from './types';

export interface SafehouseOrigin {
  id: SafehouseId;
  name: string;
  districtLabel: string;
  tagline: string;
  nodeId: string;
  firstWaypointNodeId: string;
  firstWaypointLabel: string;
  x: number;
  z: number;
  heading: number;
  waypointX: number;
  waypointZ: number;
}

export const DRIVER_CALLSIGN_PRESETS = [
  'PHANTOM',
  'APEX',
  'KAZE',
  'VALKYRIE',
  'VEX',
  'DRIFTER',
] as const;

export const PROLOGUE_STARTER_RIDE_IDS = [
  'bmw_m3_gtr',
  'toyota_supra',
  'nissan_gtr',
  'audi_r8',
] as const;

function buildSafehouse(
  id: SafehouseId,
  name: string,
  districtLabel: string,
  tagline: string,
  nodeId: string,
  firstWaypointNodeId: string,
  firstWaypointLabel: string,
): SafehouseOrigin {
  const start = NODE_BY_ID[nodeId] ?? NODE_BY_ID.rw_safehouse;
  const wp = NODE_BY_ID[firstWaypointNodeId] ?? NODE_BY_ID.rw_bridge_jct;
  return {
    id,
    name,
    districtLabel,
    tagline,
    nodeId,
    firstWaypointNodeId,
    firstWaypointLabel,
    x: start.x,
    z: start.z,
    heading: getOutgoingHeadingFromNode(nodeId),
    waypointX: wp.x,
    waypointZ: wp.z,
  };
}

export const SAFEHOUSE_ORIGINS: SafehouseOrigin[] = [
  buildSafehouse(
    'rosewood_garage',
    'Fairhaven Hillside Safehouse',
    'Hillside Switchbacks & Tunnel Corridors',
    'Elevated skyline switchbacks, metro rail viaducts, and echoing tunnel expressways.',
    'rw_safehouse',
    'rw_bridge_jct',
    'Fairhaven Central Bridge',
  ),
  buildSafehouse(
    'downtown_vault',
    'Downtown Underground Vault',
    'Downtown & Financial High-Rises',
    'Glass financial towers, neon avenues, basement parking garages, and elevated skybridges.',
    'dt_center',
    'dt_north_entry',
    'Downtown North Gateway',
  ),
  buildSafehouse(
    'camden_docks',
    'Freight Yard Docks Garage',
    'Industrial Docks & Coastal Highway',
    'Container stacks, cranes, wet asphalt straights, and the Coastal Suspension Bridge.',
    'pc_docks_mid',
    'pc_dt_bridge',
    'Metro Harbor Overpass',
  ),
];

export function getSafehouseOrigin(id: SafehouseId): SafehouseOrigin {
  return SAFEHOUSE_ORIGINS.find((s) => s.id === id) ?? SAFEHOUSE_ORIGINS[0];
}
