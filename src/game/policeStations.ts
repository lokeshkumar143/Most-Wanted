import { NODE_BY_ID, projectOntoRoadNetwork, uvToWorld } from './rockportGraph';
import type { PoliceStationDef } from './types';

export interface ResolvedPoliceStation extends PoliceStationDef {
  /** Building world X coordinate */
  x: number;
  /** Building world Z coordinate */
  z: number;
  /** Adjacent street dispatch point X coordinate */
  roadX: number;
  /** Adjacent street dispatch point Z coordinate */
  roadZ: number;
  /** Building / patrol bay facing yaw (radians) */
  yaw: number;
}

const STATION_SPECS: PoliceStationDef[] = [
  {
    id: 'central_pd_hq',
    name: 'Central PD Headquarters',
    shortName: 'Central PD HQ',
    precinctCode: 'PRECINCT 1 · DOWNTOWN HQ',
    district: 'downtown',
    districtLabel: 'Downtown Core',
    nodeId: 'dt_north_entry',
    sideSign: -1,
    offsetX: -62,
    offsetZ: 44,
    dispatchRadiusM: 135,
    description:
      'Fairhaven Police Department Central Command & Highway Task Force HQ. High-speed passes immediately dispatch Downtown interceptors.',
  },
  {
    id: 'harbor_pd_precinct',
    name: 'Harbor Precinct',
    shortName: 'Harbor Precinct',
    precinctCode: 'PRECINCT 2 · FREIGHT DOCKS',
    district: 'camden',
    districtLabel: 'Freight Docks',
    nodeId: 'pc_north_jct',
    sideSign: 1,
    offsetX: 56,
    offsetZ: -46,
    dispatchRadiusM: 135,
    description:
      'Industrial Port & Coastal Highway Tactical Patrol Base. Heavy SUV & Interceptor dispatch bay overlooking the Freight Yard.',
  },
  {
    id: 'hillside_pd_station',
    name: 'Hillside Patrol Station',
    shortName: 'Hillside Patrol',
    precinctCode: 'PRECINCT 3 · HILLSIDE HEIGHTS',
    district: 'rosewood',
    districtLabel: 'Hillside & Metro',
    nodeId: 'rw_central',
    sideSign: -1,
    offsetX: -58,
    offsetZ: -42,
    dispatchRadiusM: 135,
    description:
      'Northwest Canyon & Metro Viaduct Rapid-Response Patrol Station. Primary launch hub for early Blacklist pursuits and takedowns.',
  },
];

export const FAIRHAVEN_POLICE_STATIONS: ResolvedPoliceStation[] = STATION_SPECS.map((spec) => {
  const node = NODE_BY_ID[spec.nodeId] ?? uvToWorld(0.43, 0.63);
  const proj = projectOntoRoadNetwork(node.x, node.z, false);
  const roadX = proj.closestX;
  const roadZ = proj.closestZ;
  const x = roadX + spec.offsetX;
  const z = roadZ + spec.offsetZ;
  const yaw = Math.atan2(roadX - x, roadZ - z);
  return {
    ...spec,
    x,
    z,
    roadX,
    roadZ,
    yaw,
  };
});

export function getPoliceStationById(id?: string): ResolvedPoliceStation | undefined {
  if (!id) return undefined;
  return FAIRHAVEN_POLICE_STATIONS.find((s) => s.id === id);
}

export function getNearestPoliceStation(x: number, z: number): ResolvedPoliceStation {
  let best = FAIRHAVEN_POLICE_STATIONS[0];
  let bestDistSq = Infinity;
  for (const st of FAIRHAVEN_POLICE_STATIONS) {
    const dx = st.roadX - x;
    const dz = st.roadZ - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = st;
    }
  }
  return best;
}
