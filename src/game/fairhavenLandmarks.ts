import * as THREE from 'three';
import {
  EDGE_POLYLINES,
  NODE_BY_ID,
  getRoadEdgeHalfWidth,
  projectOntoRoadNetwork,
} from './rockportGraph';
import { getDistanceToRailway } from './railwaySystem';
import {
  getBillboardTexture,
  getContainerTexture,
  getHighwaySignTexture,
} from './textures';
import { FAIRHAVEN_POLICE_STATIONS } from './policeStations';
import type { DistrictId } from './types';

export interface FairhavenServiceStation {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  cooldownSec: number;
  bayStripMat: THREE.MeshBasicMaterial;
}

export interface LandmarkStuntRamp {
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

export interface FairhavenMetropolisResult {
  serviceStations: FairhavenServiceStation[];
  extraRamps: LandmarkStuntRamp[];
}

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function createFacadeSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, c.width, 14);
  ctx.fillRect(0, c.height - 10, c.width, 10);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 20, c.width - 16, c.height - 36);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 48px "Rajdhani", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, c.width * 0.5, 68);

  ctx.fillStyle = accentHex;
  ctx.font = '700 22px monospace';
  ctx.fillText(subtitle, c.width * 0.5, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBrickBrownstoneTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brick mortar lines
  ctx.fillStyle = 'rgba(18, 12, 10, 0.22)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Tall classic NYC arched/framed sash windows (3 cols x 4 floors)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = 22 + col * 78;
      const wy = 18 + row * 58;
      // Limestone sill & lintel
      ctx.fillStyle = '#d6cfc2';
      ctx.fillRect(wx - 4, wy - 5, 52, 6);
      ctx.fillRect(wx - 4, wy + 40, 52, 5);
      // Warm apartment window glow (70% lit)
      const lit = seeded(row * 17 + col * 31 + baseHex.charCodeAt(2)) > 0.28;
      ctx.fillStyle = lit ? '#f6d492' : '#18212e';
      ctx.fillRect(wx, wy, 44, 40);
      // Window mullions
      ctx.fillStyle = '#2b2420';
      ctx.fillRect(wx + 20, wy, 3, 40);
      ctx.fillRect(wx, wy + 19, 44, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Finds a road-adjacent plot cleanly off the asphalt, clear of water and railways.
 */
function findClearRoadsidePlot(
  nodeId: string,
  lateralDist: number,
  alongDist: number,
  preferredSide: 1 | -1,
  isPointInRockportWater: (x: number, z: number) => boolean,
): { x: number; z: number; yaw: number; edgeHalfW: number } | null {
  const node = NODE_BY_ID[nodeId];
  if (!node) return null;
  const edges = EDGE_POLYLINES.filter(
    (e) =>
      !e.isBridge &&
      !e.isTunnel &&
      !e.isEscapeBridge &&
      e.zoneType !== 'basement' &&
      (e.from === node.id || e.to === node.id) &&
      e.points.length >= 3,
  );
  for (const edge of edges) {
    const isStart = edge.from === node.id;
    const p0 = isStart ? edge.points[0] : edge.points[edge.points.length - 1];
    const p1 = isStart ? edge.points[1] : edge.points[edge.points.length - 2];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const rx = tz;
    const rz = -tx;
    const halfW = getRoadEdgeHalfWidth(edge.id);

    for (const side of [preferredSide, (preferredSide * -1) as 1 | -1]) {
      const distAlong = Math.min(len * 0.55, alongDist);
      const px = p0.x + tx * distAlong + rx * side * (halfW + lateralDist);
      const pz = p0.z + tz * distAlong + rz * side * (halfW + lateralDist);
      const proj = projectOntoRoadNetwork(px, pz, true);
      if (
        proj.dist > getRoadEdgeHalfWidth(proj.edgeId) + Math.max(4.5, lateralDist * 0.45) &&
        !isPointInRockportWater(px, pz) &&
        getDistanceToRailway(px, pz) > 16
      ) {
        // Face directly toward the adjacent street
        const faceYaw = Math.atan2(-rx * side, -rz * side);
        return { x: px, z: pz, yaw: faceYaw, edgeHalfW: halfW };
      }
    }
  }
  return null;
}

/**
 * Builds the complete hyper-detailed Fairhaven City landmarks & interactive world spots:
 * - Midtown Times Square Digital Plaza & Stepped Art Deco Skyscrapers with glowing lobbies
 * - Civic Center (City Hall + Fountain), General Hospital (ER Bay + Helipad), Fairhaven PD HQ
 * - 2 Accessible 4-Story Concrete Multi-Level Parking Garages with Rooftop Billboard Jumps
 * - Historic NYC Brownstone District with fire escapes, corner stores & rooftop water towers
 * - 6 Interactive 24/7 Gas Stations & Drive-Through Auto Service Bays (N2O refill + repair)
 * - Waterfront Piers, Marina Yachts, 2 Docked Cargo Ships & 3 Towering Port Gantry Cranes
 * - Active Highway Construction Zone with cones, jersey barriers, scaffolding & ramp jumps
 * - Cloverleaf Highway Interchange Viaducts & Overhead Green Gantry Exit Signs
 */
export function buildFairhavenMetropolisLandmarks(
  root: THREE.Group,
  getGroundHeight: (x: number, z: number) => number,
  getDistrictAt: (x: number, z: number) => DistrictId,
  isPointInRockportWater: (x: number, z: number) => boolean,
  maxAniso: number,
): FairhavenMetropolisResult {
  const serviceStations: FairhavenServiceStation[] = [];
  const extraRamps: LandmarkStuntRamp[] = [];

  // Shared PBR architectural materials (distinct roughness/metalness contrast across parts)
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xd4cec2,
    roughness: 0.78,
    metalness: 0.05,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x626a75,
    roughness: 0.86,
    metalness: 0.08,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x353b45,
    roughness: 0.82,
    metalness: 0.14,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e25,
    roughness: 0.52,
    metalness: 0.16,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x222730,
    roughness: 0.42,
    metalness: 0.8,
  });
  const steelLightMat = new THREE.MeshStandardMaterial({
    color: 0x94a0b2,
    roughness: 0.3,
    metalness: 0.86,
  });
  const glassTowerMat = new THREE.MeshStandardMaterial({
    color: 0x1c3148,
    roughness: 0.14,
    metalness: 0.84,
  });
  const hospitalWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaef,
    roughness: 0.56,
    metalness: 0.12,
  });
  const woodPierMat = new THREE.MeshStandardMaterial({
    color: 0x6d503a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const warmLobbyMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  const coolLightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
  const emeraldGlowMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xe62e2d });
  const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const policeBlueGlowMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
  const craneRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.45,
    metalness: 0.62,
  });
  const craneAmberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.44,
    metalness: 0.52,
  });
  const hazardOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.46,
    metalness: 0.18,
  });

  // =========================================================================
  // 1. MIDTOWN & FINANCIAL CORE: ART DECO HERO TOWERS + TIMES SQUARE DIGITAL PLAZA
  // =========================================================================
  const artDecoConfigs = [
    {
      nodeId: 'dt_center',
      side: 1 as const,
      height: 158,
      title: 'FAIRHAVEN TOWER',
      sub: 'FINANCIAL PLAZA · MIDTOWN',
      accent: '#f59e0b',
    },
    {
      nodeId: 'dt_west_hwy',
      side: -1 as const,
      height: 136,
      title: 'APEX MOTORSPORT',
      sub: 'GRAND AVE · LIVE 24/7',
      accent: '#e62e2d',
    },
    {
      nodeId: 'dt_nw_loop',
      side: 1 as const,
      height: 124,
      title: 'MIDTOWN EXCHANGE',
      sub: 'TIMES PLAZA · FAIRHAVEN',
      accent: '#38bdf8',
    },
  ];

  for (let i = 0; i < artDecoConfigs.length; i++) {
    const cfg = artDecoConfigs[i];
    const plot = findClearRoadsidePlot(cfg.nodeId, 26, 48, cfg.side, isPointInRockportWater);
    if (!plot) continue;

    const g = new THREE.Group();
    g.position.set(plot.x, getGroundHeight(plot.x, plot.z), plot.z);
    g.rotation.y = plot.yaw;

    const baseW = 30;
    const baseD = 26;
    const lobbyH = 11;

    // Ground-floor retail lobby podium with glowing interior glass showcase & limestone piers
    const lobbyGlow = new THREE.Mesh(new THREE.BoxGeometry(baseW - 1.6, lobbyH - 1.2, baseD - 1.6), warmLobbyMat);
    lobbyGlow.position.y = lobbyH * 0.5;
    const lobbyCanopy = new THREE.Mesh(new THREE.BoxGeometry(baseW + 2.4, 1.2, baseD + 2.4), steelDarkMat);
    lobbyCanopy.position.y = lobbyH;
    g.add(lobbyGlow, lobbyCanopy);

    for (const cx of [-baseW * 0.48, -baseW * 0.16, baseW * 0.16, baseW * 0.48]) {
      for (const cz of [-baseD * 0.48, baseD * 0.48]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.8, lobbyH, 1.8), limestoneMat);
        pier.position.set(cx, lobbyH * 0.5, cz);
        g.add(pier);
      }
    }

    // 3 Stepped Art Deco setback tiers (Empire / Chrysler Manhattan silhouette)
    const tier1H = cfg.height * 0.48;
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(baseW - 2, tier1H, baseD - 2), glassTowerMat);
    tier1.position.y = lobbyH + tier1H * 0.5;
    // Vertical limestone Art Deco ribs along shaft
    for (const rx of [-11, -3.5, 3.5, 11]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, tier1H, baseD - 1.4), limestoneMat);
      rib.position.set(rx, lobbyH + tier1H * 0.5, 0);
      g.add(rib);
    }

    const tier2H = cfg.height * 0.28;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.68, tier2H, baseD * 0.68), limestoneMat);
    tier2.position.y = lobbyH + tier1H + tier2H * 0.5;
    const tier2Glass = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.7, tier2H - 3, baseD * 0.52), glassTowerMat);
    tier2Glass.position.y = lobbyH + tier1H + tier2H * 0.5;

    const tier3H = cfg.height * 0.14;
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.42, tier3H, baseD * 0.42), steelLightMat);
    tier3.position.y = lobbyH + tier1H + tier2H + tier3H * 0.5;

    // Illuminated Art Deco Crown & Spire
    const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(baseW * 0.45, 2.2, baseD * 0.45), warmLobbyMat);
    crownGlow.position.y = lobbyH + tier1H + tier2H + tier3H + 1.0;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 1.4, 24, 8), steelLightMat);
    spire.position.y = lobbyH + tier1H + tier2H + tier3H + 13;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 8), redGlowMat);
    beacon.position.y = lobbyH + tier1H + tier2H + tier3H + 25.5;
    g.add(tier1, tier2, tier2Glass, tier3, crownGlow, spire, beacon);

    // Towering Times Square–style Digital LED Billboards mounted on street-facing facade!
    const tsTex1 = getBillboardTexture(cfg.title, cfg.sub, cfg.accent, maxAniso);
    const tsMat1 = new THREE.MeshBasicMaterial({ map: tsTex1 });
    const tsBoard1 = new THREE.Mesh(new THREE.BoxGeometry(22, 10.5, 0.7), [
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      tsMat1,
      tsMat1,
    ]);
    tsBoard1.position.set(0, lobbyH + 9.5, baseD * 0.5 + 0.5);
    g.add(tsBoard1);

    const tsTex2 = getBillboardTexture(
      i === 0 ? 'FAIRHAVEN GRAND' : i === 1 ? 'NITROUS 24/7' : 'METRO EXPRESS',
      'MIDTOWN · LIVE LED',
      i === 0 ? '#00f0ff' : '#f59e0b',
      maxAniso,
    );
    const tsMat2 = new THREE.MeshBasicMaterial({ map: tsTex2 });
    const tsBoard2 = new THREE.Mesh(new THREE.BoxGeometry(16, 8.2, 0.65), [
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      tsMat2,
      tsMat2,
    ]);
    tsBoard2.position.set(0, lobbyH + 21.5, baseD * 0.5 + 0.45);
    g.add(tsBoard2);

    root.add(g);
  }

  // =========================================================================
  // 2. CIVIC CENTER: CITY HALL & COURTHOUSE + FOUNTAIN, GENERAL HOSPITAL & FPD HQ
  // =========================================================================
  // 2A. Fairhaven City Hall & Courthouse with stone steps and plaza fountain
  {
    const plot = findClearRoadsidePlot('dt_south_stadium', 32, 54, 1, isPointInRockportWater);
    if (plot) {
      const g = new THREE.Group();
      g.position.set(plot.x, getGroundHeight(plot.x, plot.z), plot.z);
      g.rotation.y = plot.yaw;

      // Wide granite civic plaza + tiered monumental stone staircase
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(58, 0.5, 46), concreteMat);
      plaza.position.set(0, 0.25, 4);
      g.add(plaza);
      for (let s = 0; s < 4; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(34 - s * 1.2, 0.55, 6 - s * 1.1), limestoneMat);
        step.position.set(0, 0.6 + s * 0.55, 7.5 - s * 0.9);
        g.add(step);
      }

      // Neoclassical City Hall limestone building + grand colonnade portico
      const hallBody = new THREE.Mesh(new THREE.BoxGeometry(44, 19, 22), limestoneMat);
      hallBody.position.set(0, 11.8, -7);
      const hallGlow = new THREE.Mesh(new THREE.BoxGeometry(38, 13, 22.3), warmLobbyMat);
      hallGlow.position.set(0, 11.5, -7);
      const pediment = new THREE.Mesh(new THREE.ConeGeometry(22, 7.5, 4), limestoneMat);
      pediment.rotation.y = Math.PI / 4;
      pediment.scale.set(1.45, 1, 0.65);
      pediment.position.set(0, 24.8, -4.5);

      // Central domed civic cupola + illuminated clock ring
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.4, 8, 16), limestoneMat);
      drum.position.set(0, 26.5, -7);
      const cupola = new THREE.Mesh(
        new THREE.SphereGeometry(6.9, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0x4b7d6b, roughness: 0.42, metalness: 0.55 }),
      );
      cupola.position.set(0, 30.5, -7);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.2, 8), warmLobbyMat);
      lantern.position.set(0, 38.2, -7);
      g.add(hallBody, hallGlow, pediment, drum, cupola, lantern);

      // 8 Fluted Portico Columns
      for (let ci = 0; ci < 8; ci++) {
        const cx = -17.5 + ci * 5.0;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 17.5, 10), limestoneMat);
        col.position.set(cx, 11.2, 4.8);
        g.add(col);
      }

      // Illuminated Civic Plaza Fountain in front courtyard!
      const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 1.15, 18), limestoneMat);
      fountainRim.position.set(0, 1.05, 17.5);
      const fountainWater = new THREE.Mesh(
        new THREE.CylinderGeometry(5.0, 5.0, 0.85, 18),
        new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          roughness: 0.1,
          metalness: 0.3,
        }),
      );
      fountainWater.position.set(0, 1.25, 17.5);
      const fountainSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.6, 4.4, 12), limestoneMat);
      fountainSpire.position.set(0, 3.2, 17.5);
      const waterJet = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.2, 10), coolLightMat);
      waterJet.position.set(0, 6.2, 17.5);
      waterJet.rotation.x = Math.PI;
      g.add(fountainRim, fountainWater, fountainSpire, waterJet);

      const signTex = createFacadeSignTexture('FAIRHAVEN CITY HALL', 'CIVIC CENTER & COURTHOUSE', '#181c24', '#f59e0b', maxAniso);
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(16, 3.4, 0.4), new THREE.MeshBasicMaterial({ map: signTex }));
      signBoard.position.set(0, 21.4, 5.2);
      g.add(signBoard);

      root.add(g);
    }
  }

  // 2B. All 3 Fairhaven Police Stations (Central PD HQ, Harbor Precinct, Hillside Patrol Station)
  // Built with blue/white precinct signage, illuminated dispatch bays, rooftop comms tower,
  // and parked Fairhaven PD patrol interceptors ready to scramble.
  {
    const whiteTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.42,
      metalness: 0.25,
    });
    const cruiserBodyWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.28,
      metalness: 0.45,
    });
    const cruiserBodyBlackMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.55,
    });
    const cruiserGlassMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.12,
      metalness: 0.85,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x090b10,
      roughness: 0.82,
      metalness: 0.15,
    });
    const redLightbarMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const blueLightbarMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const bayFloorGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const bayInteriorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1628,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.55,
      roughness: 0.5,
      metalness: 0.3,
    });

    const buildParkedInterceptor = (): THREE.Group => {
      const car = new THREE.Group();
      const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 4.65), cruiserBodyBlackMat);
      lowerHull.position.set(0, 0.54, 0);
      const doorBand = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.52, 2.05), cruiserBodyWhiteMat);
      doorBand.position.set(0, 0.56, 0.05);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.52, 2.15), cruiserBodyWhiteMat);
      cabin.position.set(0, 1.04, -0.15);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.22), cruiserGlassMat);
      windshield.position.set(0, 1.02, -0.15);
      const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.22), steelDarkMat);
      pushBar.position.set(0, 0.48, 2.38);

      // Red & Blue Roof Lightbar
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.34), steelDarkMat);
      barBase.position.set(0, 1.34, -0.05);
      const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.28), redLightbarMat);
      barRed.position.set(-0.32, 1.36, -0.05);
      const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.28), blueLightbarMat);
      barBlue.position.set(0.32, 1.36, -0.05);

      // Headlights & Taillights
      const hlMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      for (const sx of [-0.68, 0.68]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), hlMat);
        hl.position.set(sx, 0.62, 2.34);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.08), redLightbarMat);
        tl.position.set(sx, 0.64, -2.34);
        car.add(hl, tl);
      }

      // 4 Grounded Wheels
      for (const wx of [-0.98, 0.98]) {
        for (const wz of [-1.42, 1.42]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.26, 10), wheelMat);
          wheel.rotation.z = Math.PI * 0.5;
          wheel.position.set(wx, 0.35, wz);
          car.add(wheel);
        }
      }

      car.add(lowerHull, doorBand, cabin, windshield, pushBar, barBase, barRed, barBlue);
      return car;
    };

    for (const station of FAIRHAVEN_POLICE_STATIONS) {
      const g = new THREE.Group();
      const baseY = getGroundHeight(station.x, station.z);
      g.position.set(station.x, baseY, station.z);
      g.rotation.y = station.yaw;

      const isHq = station.id === 'central_pd_hq';
      const baseW = isHq ? 44 : 36;
      const baseH = isHq ? 18 : 14;
      const baseD = isHq ? 26 : 22;

      // Grounded forecourt apron pad
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(baseW + 14, 0.24, baseD + 26),
        darkConcreteMat,
      );
      apron.position.set(0, 0.12, 6);
      g.add(apron);

      // Main Precinct Concrete Base + White Fascia + Blue Light Trim
      const precinctBase = new THREE.Mesh(
        new THREE.BoxGeometry(baseW, baseH, baseD),
        darkConcreteMat,
      );
      precinctBase.position.set(0, baseH * 0.5, -5);

      const whiteFascia = new THREE.Mesh(
        new THREE.BoxGeometry(baseW + 0.5, 1.25, baseD + 0.5),
        whiteTrimMat,
      );
      whiteFascia.position.set(0, baseH - 1.5, -5);

      const blueTrim = new THREE.Mesh(
        new THREE.BoxGeometry(baseW + 0.8, 0.72, baseD + 0.8),
        policeBlueGlowMat,
      );
      blueTrim.position.set(0, baseH - 0.35, -5);

      // Upper Command Glass Wing
      const upperW = isHq ? 30 : 22;
      const upperH = isHq ? 14 : 9;
      const upperWing = new THREE.Mesh(
        new THREE.BoxGeometry(upperW, upperH, baseD * 0.68),
        glassTowerMat,
      );
      upperWing.position.set(0, baseH + upperH * 0.5, -5);

      // Illuminated Dispatch Garage Bays (2 glowing drive-out bays on the front facade)
      const bayOffsets = isHq ? [-11.5, 11.5] : [-9.5, 9.5];
      for (const bx of bayOffsets) {
        const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(8.2, 5.2, 1.4), bayInteriorMat);
        bayRecess.position.set(bx, 2.7, baseD * 0.5 - 5.1);
        const bayHeader = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.45, 1.6), policeBlueGlowMat);
        bayHeader.position.set(bx, 5.45, baseD * 0.5 - 4.9);
        const bayStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 9.2), bayFloorGlowMat);
        bayStrip.position.set(bx, 0.28, baseD * 0.5 - 0.2);
        g.add(bayRecess, bayHeader, bayStrip);
      }

      // Central Portico Canopy + Blue/White Pillars
      const portico = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.15, 7.2), whiteTrimMat);
      portico.position.set(0, 5.8, baseD * 0.5 - 1.5);
      const porticoStripe = new THREE.Mesh(
        new THREE.BoxGeometry(13.8, 0.42, 7.45),
        policeBlueGlowMat,
      );
      porticoStripe.position.set(0, 6.45, baseD * 0.5 - 1.5);
      for (const sx of [-5.8, 5.8]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.8, 0.9), steelLightMat);
        col.position.set(sx, 2.9, baseD * 0.5 + 1.4);
        g.add(col);
      }

      // High-Contrast Illuminated FAIRHAVEN PD Facade Sign
      const pdTex = createFacadeSignTexture(
        `FAIRHAVEN PD · ${station.shortName.toUpperCase()}`,
        `${station.precinctCode} · RAPID DISPATCH`,
        '#091529',
        '#38bdf8',
        maxAniso,
      );
      const pdSign = new THREE.Mesh(
        new THREE.BoxGeometry(isHq ? 22 : 18, 4.2, 0.5),
        new THREE.MeshBasicMaterial({ map: pdTex }),
      );
      pdSign.position.set(0, baseH - 4.8, baseD * 0.5 - 4.55);

      // Rooftop Dispatch Comms Tower & Glowing Police Beacon
      const mastH = isHq ? 18 : 13;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.65, mastH, 6), steelLightMat);
      mast.position.set(upperW * 0.32, baseH + upperH + mastH * 0.5, -5);
      const mastBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), blueLightbarMat);
      mastBeacon.position.set(upperW * 0.32, baseH + upperH + mastH + 0.6, -5);

      // 3 Parked Fairhaven PD Patrol Interceptors angled in the forecourt dispatch bays
      const cruiserSlots: Array<{ x: number; z: number; yaw: number }> = [
        { x: bayOffsets[0], z: baseD * 0.5 + 3.2, yaw: 0.14 },
        { x: bayOffsets[1], z: baseD * 0.5 + 3.2, yaw: -0.14 },
        { x: 0, z: baseD * 0.5 + 7.4, yaw: 0.32 },
      ];
      for (const slot of cruiserSlots) {
        const parkedCop = buildParkedInterceptor();
        parkedCop.position.set(slot.x, 0.24, slot.z);
        parkedCop.rotation.y = slot.yaw;
        g.add(parkedCop);
      }

      // Glowing Dispatch Trigger Strip facing the road
      const triggerStrip = new THREE.Mesh(
        new THREE.BoxGeometry(baseW * 0.72, 0.06, 1.1),
        bayFloorGlowMat,
      );
      triggerStrip.position.set(0, 0.27, baseD * 0.5 + 12.2);

      g.add(
        precinctBase,
        whiteFascia,
        blueTrim,
        upperWing,
        portico,
        porticoStripe,
        pdSign,
        mast,
        mastBeacon,
        triggerStrip,
      );

      root.add(g);
    }
  }

  // 2C. Fairhaven General Hospital with Illuminated Emergency Bay & Rooftop Helipad
  {
    const plot = findClearRoadsidePlot('dt_east_hwy', 30, 52, 1, isPointInRockportWater);
    if (plot) {
      const g = new THREE.Group();
      g.position.set(plot.x, getGroundHeight(plot.x, plot.z), plot.z);
      g.rotation.y = plot.yaw;

      const mainTower = new THREE.Mesh(new THREE.BoxGeometry(38, 34, 24), hospitalWhiteMat);
      mainTower.position.set(0, 17, -4);
      const windowBands = new THREE.Mesh(new THREE.BoxGeometry(38.4, 24, 19), glassTowerMat);
      windowBands.position.set(0, 19, -4);

      // Illuminated Emergency Ambulance Drive-In Canopy
      const erCanopy = new THREE.Mesh(new THREE.BoxGeometry(22, 1.3, 11), hospitalWhiteMat);
      erCanopy.position.set(0, 6.2, 13);
      const erRedBand = new THREE.Mesh(new THREE.BoxGeometry(22.3, 0.75, 11.3), redGlowMat);
      erRedBand.position.set(0, 6.65, 13);
      const erUnderGlow = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 8), coolLightMat);
      erUnderGlow.position.set(0, 5.45, 13);
      for (const sx of [-9.6, 9.6]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 1.1), hospitalWhiteMat);
        pillar.position.set(sx, 3.1, 17.5);
        g.add(pillar);
      }

      // Glowing Red Medical Cross on facade
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8.6, 0.6), redGlowMat);
      crossV.position.set(0, 26.5, 8.3);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.4, 0.6), redGlowMat);
      crossH.position.set(0, 26.5, 8.3);

      const erTex = createFacadeSignTexture('FAIRHAVEN GENERAL', 'EMERGENCY · TRAUMA CENTER 24H', '#111827', '#ef4444', maxAniso);
      const erSign = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 0.4), new THREE.MeshBasicMaterial({ map: erTex }));
      erSign.position.set(0, 8.6, 18.4);

      // Rooftop Medevac Helipad with perimeter lights
      const heliPad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.8, 0.6, 20), darkConcreteMat);
      heliPad.position.set(0, 34.4, -4);
      const heliRing = new THREE.Mesh(new THREE.RingGeometry(6.6, 7.6, 24), amberGlowMat);
      heliRing.rotation.x = -Math.PI / 2;
      heliRing.position.set(0, 34.78, -4);
      const hBarL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 6.2), coolLightMat);
      hBarL.position.set(-2.2, 34.8, -4);
      const hBarR = hBarL.clone();
      hBarR.position.set(2.2, 34.8, -4);
      const hBarMid = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.1), coolLightMat);
      hBarMid.position.set(0, 34.8, -4);

      g.add(mainTower, windowBands, erCanopy, erRedBand, erUnderGlow, crossV, crossH, erSign, heliPad, heliRing, hBarL, hBarR, hBarMid);
      root.add(g);
    }
  }

  // =========================================================================
  // 3. ACCESSIBLE 4-STORY CONCRETE PARKING GARAGES + ROOFTOP BILLBOARD JUMPS
  // =========================================================================
  const garageSpecs = [
    { id: 'midtown_deck', nodeId: 'dt_sw_ramp', side: 1 as const, label: 'Midtown 4-Story Garage Jump' },
    { id: 'downtown_deck', nodeId: 'dt_se_corner', side: -1 as const, label: 'Downtown Spiral Deck Jump' },
  ];

  for (const gs of garageSpecs) {
    const plot = findClearRoadsidePlot(gs.nodeId, 28, 42, gs.side, isPointInRockportWater);
    if (!plot) continue;
    const baseY = getGroundHeight(plot.x, plot.z);

    const g = new THREE.Group();
    g.position.set(plot.x, baseY, plot.z);
    g.rotation.y = plot.yaw;

    const deckW = 36;
    const deckD = 28;
    const floorH = 4.2;

    // 4 stacked open concrete parking stories + interior fluorescent strips + structural columns
    for (let fl = 0; fl < 4; fl++) {
      const fy = fl * floorH;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.55, deckD), concreteMat);
      slab.position.set(0, fy + 0.28, 0);
      g.add(slab);

      // Perimeter concrete safety parapet on every story
      for (const zSide of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(deckW, 1.35, 0.55), concreteMat);
        wall.position.set(0, fy + 1.1, zSide * (deckD * 0.5 - 0.3));
        g.add(wall);
      }
      for (const xSide of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, deckD), concreteMat);
        wall.position.set(xSide * (deckW * 0.5 - 0.3), fy + 1.1, 0);
        g.add(wall);
      }

      // Interior glowing garage ceiling tube lights
      if (fl < 3) {
        const ceilLight = new THREE.Mesh(new THREE.BoxGeometry(deckW - 8, 0.18, 0.6), coolLightMat);
        ceilLight.position.set(0, fy + floorH - 0.15, 0);
        g.add(ceilLight);
      }
    }

    // Exterior concrete support pillars + Spiral ramp cylindrical core tower on flank
    for (const px of [-deckW * 0.45, -deckW * 0.15, deckW * 0.15, deckW * 0.45]) {
      for (const pz of [-deckD * 0.44, deckD * 0.44]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, floorH * 3.5, 1.1), darkConcreteMat);
        col.position.set(px, floorH * 1.75, pz);
        g.add(col);
      }
    }
    const spiralTower = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, floorH * 3.8, 16), concreteMat);
    spiralTower.position.set(deckW * 0.5 + 4.5, floorH * 1.9, -4);
    const spiralRib = new THREE.Mesh(new THREE.TorusGeometry(7.35, 0.45, 6, 20), amberGlowMat);
    spiralRib.rotation.x = Math.PI / 2;
    spiralRib.position.set(deckW * 0.5 + 4.5, floorH * 3.5, -4);
    g.add(spiralTower, spiralRib);

    // Street-facing glowing PARKING signage
    const parkTex = createFacadeSignTexture('P  GARAGE', '4-LEVEL DECK · ROOFTOP JUMP', '#0f172a', '#38bdf8', maxAniso);
    const parkSign = new THREE.Mesh(new THREE.BoxGeometry(12, 3.6, 0.4), new THREE.MeshBasicMaterial({ map: parkTex }));
    parkSign.position.set(-6, floorH * 2.2, deckD * 0.5 + 0.45);
    g.add(parkSign);

    // Rooftop NFS launch ramp + illuminated rooftop billboard!
    const roofY = floorH * 3 + 0.55;
    const roofRamp = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 12.5), steelDarkMat);
    roofRamp.position.set(0, roofY + 1.5, 5.5);
    roofRamp.rotation.x = -0.25;
    const roofLip = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.35, 1.1), amberGlowMat);
    roofLip.position.set(0, roofY + 3.05, 11.4);
    g.add(roofRamp, roofLip);

    // Accessible Street-Level Approach Ramp directly beside garage launching along street!
    const streetRampOffsetZ = deckD * 0.5 + 7.5;
    const approachRamp = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 12.5), steelDarkMat);
    approachRamp.position.set(6.5, 1.45, streetRampOffsetZ);
    approachRamp.rotation.x = -0.23;
    const approachStripe = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.28, 1.1), amberGlowMat);
    approachStripe.position.set(6.5, 2.85, streetRampOffsetZ + 5.8);
    g.add(approachRamp, approachStripe);

    root.add(g);

    // Register playable jump ramp into world stuntRamps!
    const cosY = Math.cos(plot.yaw);
    const sinY = Math.sin(plot.yaw);
    const worldRampX = plot.x + 6.5 * cosY + streetRampOffsetZ * sinY;
    const worldRampZ = plot.z - 6.5 * sinY + streetRampOffsetZ * cosY;
    extraRamps.push({
      id: `garage_ramp_${gs.id}`,
      x: worldRampX,
      z: worldRampZ,
      dirX: sinY,
      dirZ: cosY,
      width: 6.2,
      length: 13.0,
      height: 3.3,
      baseY: getGroundHeight(worldRampX, worldRampZ),
      label: gs.label,
    });
  }

  // =========================================================================
  // 4. HISTORIC NYC BROWNSTONE DISTRICT (FIRE ESCAPES, CORNER STORES & WATER TOWERS)
  // =========================================================================
  {
    const brownstoneBrickMats = ['#7c3b28', '#8c4a32', '#6e3424', '#9a583d'].map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          map: createBrickBrownstoneTexture(hex, maxAniso),
          roughness: 0.84,
          metalness: 0.05,
        }),
    );
    const awningMats = [0x991b1b, 0x166534, 0x1e3a8a, 0xb45309].map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.08 }),
    );

    const brownstoneEdges = EDGE_POLYLINES.filter((e) => {
      if (e.isBridge || e.isTunnel || e.isEscapeBridge || e.isHighway || e.zoneType === 'basement') return false;
      if (e.points.length < 4) return false;
      const mid = e.points[Math.floor(e.points.length / 2)];
      const d = getDistrictAt(mid.x, mid.z);
      return d === 'rosewood' || d === 'downtown';
    });

    let blocksPlaced = 0;
    for (let ei = 0; ei < brownstoneEdges.length && blocksPlaced < 18; ei += 2) {
      const edge = brownstoneEdges[ei];
      const midIdx = Math.floor(edge.points.length * 0.5);
      const p = edge.points[midIdx];
      const pPrev = edge.points[Math.max(0, midIdx - 1)];
      const pNext = edge.points[Math.min(edge.points.length - 1, midIdx + 1)];
      const dx = pNext.x - pPrev.x;
      const dz = pNext.z - pPrev.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      const rx = tz;
      const rz = -tx;
      const halfW = getRoadEdgeHalfWidth(edge.id);
      const side = blocksPlaced % 2 === 0 ? 1 : -1;

      const bx = p.x + rx * side * (halfW + 17.5);
      const bz = p.z + rz * side * (halfW + 17.5);
      const proj = projectOntoRoadNetwork(bx, bz, true);
      if (
        proj.dist < getRoadEdgeHalfWidth(proj.edgeId) + 12.5 ||
        isPointInRockportWater(bx, bz) ||
        getDistanceToRailway(bx, bz) < 18
      ) {
        continue;
      }

      const rowG = new THREE.Group();
      rowG.position.set(bx, getGroundHeight(bx, bz), bz);
      rowG.rotation.y = Math.atan2(-rx * side, -rz * side);

      // Terraced row of 3 adjacent classic 5-story NYC brownstone townhouses!
      for (let ti = -1; ti <= 1; ti++) {
        const w = 10.6;
        const h = 16.5 + seeded(blocksPlaced * 11 + ti + 5) * 4.5;
        const d = 12.5;
        const ox = ti * (w + 0.25);

        const body = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          brownstoneBrickMats[(blocksPlaced + ti + 4) % brownstoneBrickMats.length],
        );
        body.position.set(ox, h * 0.5, 0);

        // Decorative projecting cornice + carved front stone stoop
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.9, d + 0.6), darkConcreteMat);
        cornice.position.set(ox, h + 0.2, 0.2);

        // Ground-floor Neighborhood Corner Storefront / Bodega awning on end townhouse
        if (ti === 0) {
          const shopGlow = new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 3.2, 0.35), warmLobbyMat);
          shopGlow.position.set(ox, 1.9, d * 0.5 + 0.15);
          const awning = new THREE.Mesh(
            new THREE.BoxGeometry(w - 0.8, 0.85, 2.3),
            awningMats[blocksPlaced % awningMats.length],
          );
          awning.position.set(ox, 3.8, d * 0.5 + 1.0);
          awning.rotation.x = 0.24;
          rowG.add(shopGlow, awning);
        } else {
          // Classic Brownstone stone entry stoop steps
          const stoop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 2.6), limestoneMat);
          stoop.position.set(ox, 0.8, d * 0.5 + 1.2);
          rowG.add(stoop);
        }

        // Authentic Wrought-Iron Exterior NYC Zig-Zag Fire Escape balconies & ladders!
        for (let fl = 1; fl <= 3; fl++) {
          const fy = 4.2 + fl * 3.6;
          if (fy > h - 1.8) break;
          const balcony = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.25), steelDarkMat);
          balcony.position.set(ox + 1.8, fy, d * 0.5 + 0.65);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.1), steelDarkMat);
          rail.position.set(ox + 1.8, fy + 0.45, d * 0.5 + 1.25);
          const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.1, 0.12), steelDarkMat);
          ladder.position.set(ox + 1.8, fy - 1.8, d * 0.5 + 0.92);
          ladder.rotation.z = fl % 2 === 0 ? 0.46 : -0.46;
          rowG.add(balcony, rail, ladder);
        }

        // Classic NYC Rooftop Wooden Water Tower on select buildings
        if (ti === 1 && blocksPlaced % 2 === 0) {
          const wtLegs = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 2.8, 6), steelDarkMat);
          wtLegs.position.set(ox, h + 1.4, -1.5);
          const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.4, 10), woodPierMat);
          wtTank.position.set(ox, h + 4.4, -1.5);
          const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.4, 10), darkConcreteMat);
          wtRoof.position.set(ox, h + 6.7, -1.5);
          rowG.add(wtLegs, wtTank, wtRoof);
        }

        rowG.add(body, cornice);
      }

      root.add(rowG);
      blocksPlaced++;
    }
  }

  // =========================================================================
  // 5. 6 INTERACTIVE 24/7 GAS STATIONS & DRIVE-THROUGH AUTO SERVICE BAYS
  // =========================================================================
  const stationSpecs = [
    { id: 'gas_downtown_west', nodeId: 'dt_west_hwy', name: 'Apex 24/7 Midtown Service', side: 1 as const },
    { id: 'gas_downtown_south', nodeId: 'dt_se_corner', name: 'Fairhaven South Fuel & Repair', side: 1 as const },
    { id: 'gas_hillside_safe', nodeId: 'rw_safehouse', name: 'Hillside Express Pit Bay', side: -1 as const },
    { id: 'gas_east_exp', nodeId: 'rw_east_hwy', name: 'I-95 Beltway 24/7 Service', side: 1 as const },
    { id: 'gas_coastal_pier', nodeId: 'gp_pier', name: 'Bayfront Turbo Fuel & Repair', side: -1 as const },
    { id: 'gas_harbor_docks', nodeId: 'pc_docks_mid', name: 'Harbor Port 24/7 Auto Bay', side: 1 as const },
  ];

  const gasSignTex = createFacadeSignTexture('APEX 24/7 FUEL', 'DRIVE-THRU REPAIR & N2O REFILL', '#0b111c', '#10b981', maxAniso);
  const gasSignMat = new THREE.MeshBasicMaterial({ map: gasSignTex });

  for (const st of stationSpecs) {
    const node = NODE_BY_ID[st.nodeId];
    if (!node) continue;
    const edge = EDGE_POLYLINES.find(
      (e) =>
        !e.isBridge &&
        !e.isTunnel &&
        !e.isEscapeBridge &&
        e.zoneType !== 'basement' &&
        (e.from === node.id || e.to === node.id) &&
        e.points.length >= 3,
    );
    if (!edge) continue;

    const isStart = edge.from === node.id;
    const p0 = isStart ? edge.points[0] : edge.points[edge.points.length - 1];
    const p1 = isStart ? edge.points[1] : edge.points[edge.points.length - 2];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const tx = dx / dLen;
    const tz = dz / dLen;
    const rx = tz;
    const rz = -tx;
    const halfW = getRoadEdgeHalfWidth(edge.id);

    // Position the drive-through fuel apron cleanly right alongside the road shoulder so players can zip right through!
    const along = Math.min(dLen * 0.45, 36);
    const sx = p0.x + tx * along + rx * st.side * (halfW + 10.2);
    const sz = p0.z + tz * along + rz * st.side * (halfW + 10.2);
    if (isPointInRockportWater(sx, sz) || getDistanceToRailway(sx, sz) < 14) continue;

    const roadYaw = Math.atan2(tx, tz);
    const baseY = getGroundHeight(sx, sz);

    const g = new THREE.Group();
    g.position.set(sx, baseY, sz);
    g.rotation.y = roadYaw;

    // Concrete drive-through service apron pad
    const apron = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.24, 26), concreteMat);
    apron.position.y = 0.12;
    g.add(apron);

    // Illuminated 24/7 Fuel Canopy spanning the drive-through lane!
    const canopyY = 6.2;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.35, 22), steelDarkMat);
    canopy.position.set(0, canopyY, 0);
    const canopyNeon = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.42, 22.3), emeraldGlowMat);
    canopyNeon.position.set(0, canopyY + 0.25, 0);
    const canopyAccent = new THREE.Mesh(new THREE.BoxGeometry(14.75, 0.24, 22.25), amberGlowMat);
    canopyAccent.position.set(0, canopyY - 0.38, 0);
    const underLight = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.16, 18), coolLightMat);
    underLight.position.set(0, canopyY - 0.72, 0);
    g.add(canopy, canopyNeon, canopyAccent, underLight);

    // Canopy Fascia Signs (fore & aft facing incoming drivers!)
    for (const zSide of [-1, 1]) {
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.2, 0.25), gasSignMat);
      signMesh.position.set(0, canopyY + 0.1, zSide * 11.15);
      g.add(signMesh);
    }

    // Support Columns + Fuel Pump Islands flanking the wide central drive-through repair bay
    for (const xSide of [-5.8, 5.8]) {
      for (const zPos of [-6.8, 6.8]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.85, canopyY, 0.85), steelLightMat);
        col.position.set(xSide, canopyY * 0.5, zPos);
        g.add(col);
      }
      // 2 illuminated fuel pump dispensers on outer islands (central 8.8m bay stays wide open!)
      for (const zPos of [-2.4, 2.4]) {
        const island = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 3.2), concreteMat);
        island.position.set(xSide, 0.28, zPos);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 0.85), redGlowMat);
        pump.position.set(xSide, 1.4, zPos);
        const pumpScreen = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.55), cyanGlowMat);
        pumpScreen.position.set(xSide, 1.85, zPos);
        g.add(island, pump, pumpScreen);
      }
    }

    // Illuminated 24/7 Mini-Mart & Auto Service Garage Building on outer side
    const shopOffsetX = st.side > 0 ? 11.5 : -11.5;
    const mart = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.2, 18), hospitalWhiteMat);
    mart.position.set(shopOffsetX, 2.6, 0);
    const martGlass = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.4, 14), warmLobbyMat);
    martGlass.position.set(shopOffsetX, 2.1, 0);
    const martRoofTrim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 18.4), emeraldGlowMat);
    martRoofTrim.position.set(shopOffsetX, 5.2, 0);
    g.add(mart, martGlass, martRoofTrim);

    // Glowing Interactive Drive-Through Repair & N2O Refill Pad Strip!
    const bayStripMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const bayStrip = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 18.5), bayStripMat);
    bayStrip.rotation.x = -Math.PI / 2;
    bayStrip.position.set(0, 0.3, 0);
    g.add(bayStrip);

    root.add(g);
    serviceStations.push({
      id: st.id,
      name: st.name,
      x: sx,
      z: sz,
      yaw: roadYaw,
      radius: 13.5,
      cooldownSec: 0,
      bayStripMat,
    });
  }

  // =========================================================================
  // 6. WATERFRONT PIERS, MARINA YACHTS, DOCKED CARGO SHIPS & PORT GANTRY CRANES
  // =========================================================================
  // 6A. Towering Red/Amber Industrial Container Port Gantry Cranes along Harborfront
  const craneNodes = ['pc_port_se', 'pc_docks_mid', 'pc_south_bay'];
  for (let ci = 0; ci < craneNodes.length; ci++) {
    const plot = findClearRoadsidePlot(craneNodes[ci], 34, 38, ci % 2 === 0 ? 1 : -1, isPointInRockportWater);
    if (!plot) continue;
    const cg = new THREE.Group();
    cg.position.set(plot.x, getGroundHeight(plot.x, plot.z), plot.z);
    cg.rotation.y = plot.yaw;

    const cMat = ci % 2 === 0 ? craneRedMat : craneAmberMat;
    // Giant Steel A-Frame Portal Legs (38m tall)
    for (const sx of [-9, 9]) {
      for (const sz of [-7, 7]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 38, 1.8), cMat);
        leg.position.set(sx, 19, sz);
        cg.add(leg);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 16), cMat);
      crossBeam.position.set(sx, 36.5, 0);
      cg.add(crossBeam);
    }
    // Massive Cantilevered Container Boom extending 52m over dock & bay!
    const boom = new THREE.Mesh(new THREE.BoxGeometry(56, 3.2, 6.2), cMat);
    boom.position.set(10, 38.5, 0);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.4, 4.2), hospitalWhiteMat);
    cabin.position.set(22, 35.2, 0);
    const craneBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), redGlowMat);
    craneBeacon.position.set(-16, 41.2, 0);
    const craneBeacon2 = craneBeacon.clone();
    craneBeacon2.position.set(37, 41.2, 0);
    cg.add(boom, cabin, craneBeacon, craneBeacon2);

    // Suspended spreader cable + 40ft container mid-lift!
    const liftContMat = new THREE.MeshStandardMaterial({
      map: getContainerTexture(ci === 0 ? '#1e3a5f' : '#14532d', maxAniso),
      roughness: 0.55,
      metalness: 0.42,
    });
    const liftedBox = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.1, 3.2), liftContMat);
    liftedBox.position.set(18, 16.5, 0);
    for (const cx of [13, 23]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 20, 4), steelDarkMat);
      cable.position.set(cx, 28, 0);
      cg.add(cable);
    }
    cg.add(liftedBox);

    root.add(cg);
  }

  // 6B. Waterfront Wooden/Concrete Piers, Marina Yachts & 2 Massive Docked Cargo Ships in Fairhaven Bay
  {
    const pierSeeds = [
      { x: 4350, z: 1850, yaw: -Math.PI * 0.5, isCargo: true },
      { x: 4420, z: 3150, yaw: -Math.PI * 0.5, isCargo: true },
      { x: -2300, z: 4650, yaw: 0, isCargo: false },
      { x: 2950, z: -720, yaw: -Math.PI * 0.45, isCargo: false },
    ];
    const shipHullMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.62, metalness: 0.25 });
    const shipUpperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.45 });
    const containerCols = ['#b91c1c', '#1d4ed8', '#15803d', '#d97706'];
    const shipContMats = containerCols.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          map: getContainerTexture(hex, maxAniso),
          roughness: 0.58,
          metalness: 0.42,
        }),
    );

    for (let pi = 0; pi < pierSeeds.length; pi++) {
      const ps = pierSeeds[pi];
      // Nudge slightly into water if needed so piers jut cleanly from harbor edge into bay
      let px = ps.x;
      let pz = ps.z;
      if (!isPointInRockportWater(px, pz)) {
        // Check a short outward probe toward bay edge
        for (const [ox, oz] of [
          [220, 0],
          [0, 220],
          [-220, 0],
          [0, -220],
          [380, 120],
        ]) {
          if (isPointInRockportWater(px + ox, pz + oz)) {
            px += ox;
            pz += oz;
            break;
          }
        }
      }

      const pg = new THREE.Group();
      pg.position.set(px, 0.2, pz);
      pg.rotation.y = ps.yaw;

      // Wooden/concrete pier deck supported on timber pilings
      const pierLen = ps.isCargo ? 82 : 52;
      const pierW = ps.isCargo ? 14 : 8.5;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(pierW, 1.1, pierLen), ps.isCargo ? concreteMat : woodPierMat);
      deck.position.set(0, 1.2, 0);
      pg.add(deck);

      for (let z = -pierLen * 0.45; z <= pierLen * 0.45; z += 14) {
        for (const sx of [-pierW * 0.42, pierW * 0.42]) {
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 5.5, 6), woodPierMat);
          piling.position.set(sx, -1.2, z);
          pg.add(piling);
        }
        const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 5), steelDarkMat);
        lampPole.position.set(pierW * 0.4, 4.2, z);
        const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 6, 6), amberGlowMat);
        lampGlow.position.set(pierW * 0.4, 6.9, z);
        pg.add(lampPole, lampGlow);
      }

      if (ps.isCargo) {
        // Massive 108m Docked Ocean Freight Container Ship berthed beside the quay!
        const shipG = new THREE.Group();
        shipG.position.set(pierW * 0.5 + 15.5, 0.2, 0);
        const hullLow = new THREE.Mesh(new THREE.BoxGeometry(20, 6.5, 106), shipHullMat);
        hullLow.position.y = 2.4;
        const hullTop = new THREE.Mesh(new THREE.BoxGeometry(21, 4.5, 108), shipUpperMat);
        hullTop.position.y = 7.6;
        const bow = new THREE.Mesh(new THREE.ConeGeometry(14.5, 22, 4), shipUpperMat);
        bow.rotation.x = Math.PI / 2;
        bow.rotation.z = Math.PI / 4;
        bow.position.set(0, 6.2, 64);

        // White multi-deck ship bridge superstructure at stern
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(17.5, 19, 14), hospitalWhiteMat);
        bridge.position.set(0, 19, -38);
        const bridgeWindows = new THREE.Mesh(new THREE.BoxGeometry(18.2, 2.2, 3.2), glassTowerMat);
        bridgeWindows.position.set(0, 26.2, -32.2);
        const funnel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 8.5, 5.6), craneRedMat);
        funnel.position.set(0, 29.5, -43);
        const shipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), redGlowMat);
        shipBeacon.position.set(0, 35.5, -38);
        shipG.add(hullLow, hullTop, bow, bridge, bridgeWindows, funnel, shipBeacon);

        // Stacked rows of colorful 40ft ocean shipping containers on deck!
        for (let row = 0; row < 5; row++) {
          for (let col = -1; col <= 1; col++) {
            const stackH = 2 + ((row + col + pi + 3) % 2);
            for (let lv = 0; lv < stackH; lv++) {
              const box = new THREE.Mesh(
                new THREE.BoxGeometry(5.2, 3.1, 13.5),
                shipContMats[(row * 3 + col + lv + 5) % shipContMats.length],
              );
              box.position.set(col * 5.8, 11.4 + lv * 3.2, -16 + row * 15.2);
              shipG.add(box);
            }
          }
        }
        pg.add(shipG);
      } else {
        // Moored Marina Cabin Cruisers & Yachts along the wooden slips!
        for (let yi = -1; yi <= 1; yi++) {
          const yachtG = new THREE.Group();
          yachtG.position.set(pierW * 0.5 + 6.2, 0.2, yi * 16.5);
          yachtG.rotation.y = Math.PI * 0.5;
          const yHull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.6, 11.2), hospitalWhiteMat);
          yHull.position.y = 0.8;
          const yStripe = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 11.0), policeBlueGlowMat);
          yStripe.position.y = 1.25;
          const yCabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.5, 5.2), glassTowerMat);
          yCabin.position.set(0, 2.25, -0.8);
          const yFly = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 4.6), hospitalWhiteMat);
          yFly.position.set(0, 3.1, -0.8);
          yachtG.add(yHull, yStripe, yCabin, yFly);
          pg.add(yachtG);
        }
      }

      root.add(pg);
    }
  }

  // =========================================================================
  // 7. ACTIVE HIGHWAY CONSTRUCTION ZONE (CONES, BARRIERS, SCAFFOLDING & OVERPASS JUMPS)
  // =========================================================================
  {
    const constructionEdge = EDGE_POLYLINES.find(
      (e) =>
        !e.isBridge &&
        !e.isTunnel &&
        !e.isEscapeBridge &&
        e.isHighway &&
        e.length > 220 &&
        e.points.length >= 6,
    );
    if (constructionEdge) {
      const midIdx = Math.floor(constructionEdge.points.length * 0.5);
      const p = constructionEdge.points[midIdx];
      const pPrev = constructionEdge.points[Math.max(0, midIdx - 1)];
      const pNext = constructionEdge.points[Math.min(constructionEdge.points.length - 1, midIdx + 1)];
      const dx = pNext.x - pPrev.x;
      const dz = pNext.z - pPrev.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      const yaw = Math.atan2(tx, tz);
      const halfW = getRoadEdgeHalfWidth(constructionEdge.id);
      const baseY = getGroundHeight(p.x, p.z);

      const czG = new THREE.Group();
      czG.position.set(p.x, baseY, p.z);
      czG.rotation.y = yaw;

      // Dirt/gravel bypass shortcut lane running parallel along right highway shoulder!
      const gravelMat = new THREE.MeshStandardMaterial({ color: 0x6b5842, roughness: 0.94, metalness: 0.02 });
      const gravelStrip = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.16, 130), gravelMat);
      gravelStrip.position.set(halfW + 6.5, 0.08, 0);
      czG.add(gravelStrip);

      // Instanced Orange Traffic Cones + Concrete Jersey Barriers lining the work zone!
      const coneGeo = new THREE.ConeGeometry(0.32, 0.92, 8);
      const coneInst = new THREE.InstancedMesh(coneGeo, hazardOrangeMat, 28);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 28; i++) {
        const side = i < 14 ? -1 : 1;
        const z = -60 + (i % 14) * 9.2;
        const x = side > 0 ? halfW + 1.1 : -(halfW + 1.4);
        dummy.position.set(x, 0.48, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coneInst.setMatrixAt(i, dummy.matrix);
      }
      coneInst.instanceMatrix.needsUpdate = true;
      coneInst.computeBoundingSphere();
      coneInst.frustumCulled = false;
      czG.add(coneInst);

      for (const z of [-46, -24, 24, 46]) {
        const jb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 11), concreteMat);
        jb.position.set(-(halfW + 2.4), 0.65, z);
        const jbTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.25, 11), hazardOrangeMat);
        jbTop.position.set(-(halfW + 2.4), 1.32, z);
        czG.add(jb, jbTop);
      }

      // Incomplete Elevated Overpass Deck + Steel Scaffolding Towers flanking the highway!
      for (const side of [-1, 1]) {
        const scafX = side * (halfW + 13.5);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 11.5, 10), concreteMat);
        pier.position.set(scafX, 5.75, 0);
        const stubDeck = new THREE.Mesh(new THREE.BoxGeometry(14, 1.8, 22), concreteMat);
        stubDeck.position.set(scafX + (side > 0 ? 3 : -3), 12.2, 0);
        // Steel tubular scaffolding frame & flashing amber work floodlight
        const scafFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 12.5, 14), steelDarkMat);
        scafFrame.position.set(scafX, 6.25, 16);
        const workLight = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.6), amberGlowMat);
        workLight.position.set(scafX - side * 2.5, 12.4, 16);
        czG.add(pier, stubDeck, scafFrame, workLight);
      }

      // Yellow Construction Excavator Crane parked on the work pad
      const excX = -(halfW + 9.2);
      const excBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 5.6), steelDarkMat);
      excBase.position.set(excX, 0.65, -18);
      const excCab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.8), craneAmberMat);
      excCab.position.set(excX, 2.4, -18);
      const excArm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.5, 1.1), craneAmberMat);
      excArm.position.set(excX, 6.8, -14.5);
      excArm.rotation.x = 0.65;
      czG.add(excBase, excCab, excArm);

      // Overhead Construction Warning Gantry Sign
      const workSignTex = createFacadeSignTexture('CONSTRUCTION ZONE', 'INCOMPLETE OVERPASS · RAMP JUMP', '#1f1204', '#f97316', maxAniso);
      const workSignMat = new THREE.MeshBasicMaterial({ map: workSignTex });
      const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 8, 1.1, 1.1), steelDarkMat);
      gantryBeam.position.set(0, 10.6, -54);
      const workSign = new THREE.Mesh(new THREE.BoxGeometry(13.5, 3.2, 0.35), workSignMat);
      workSign.position.set(0, 10.6, -53.2);
      for (const sx of [-(halfW + 3.6), halfW + 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(1.0, 10.8, 1.0), steelDarkMat);
        post.position.set(sx, 5.4, -54);
        czG.add(post);
      }
      czG.add(gantryBeam, workSign);

      // 2 Playable Highway Construction Launch Ramps (on bypass gravel lane & left shoulder!)
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const rampSpecs = [
        { lx: halfW + 5.8, lz: -12, label: 'Construction Bypass Jump' },
        { lx: -(halfW - 3.8), lz: 18, label: 'Incomplete Overpass Leap' },
      ];
      for (let ri = 0; ri < rampSpecs.length; ri++) {
        const rs = rampSpecs[ri];
        const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 13.0), steelDarkMat);
        rampMesh.position.set(rs.lx, 1.55, rs.lz);
        rampMesh.rotation.x = -0.25;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.32, 1.25), hazardOrangeMat);
        stripe.position.set(rs.lx, 3.1, rs.lz + 6.0);
        czG.add(rampMesh, stripe);

        const wx = p.x + rs.lx * cosY + rs.lz * sinY;
        const wz = p.z - rs.lx * sinY + rs.lz * cosY;
        extraRamps.push({
          id: `construction_ramp_${ri}`,
          x: wx,
          z: wz,
          dirX: sinY,
          dirZ: cosY,
          width: 6.0,
          length: 13.5,
          height: 3.4,
          baseY: getGroundHeight(wx, wz),
          label: rs.label,
        });
      }

      root.add(czG);
    }
  }

  // =========================================================================
  // 8. CLOVERLEAF HIGHWAY INTERCHANGE VIADUCT LOOPS & OVERHEAD EXIT GANTRIES
  // =========================================================================
  {
    const interchangeGantries: Array<{ nodeId: string; top: string; bot: string }> = [
      { nodeId: 'rw_east_hwy', top: 'INTERSTATE 95 SOUTH', bot: 'DOWNTOWN · GRAND CENTRAL  EXIT 9' },
      { nodeId: 'pc_north_jct', top: 'BAY BRIDGE · DOCKS', bot: 'CONTAINER PORT · HARBOR LOOP' },
      { nodeId: 'gp_west_jct', top: 'FAIRHAVEN BAY BRIDGE', bot: 'COASTAL HWY · MIDTOWN TUNNEL' },
      { nodeId: 'dt_north_entry', top: 'MIDTOWN FINANCIAL CORE', bot: 'CITY HALL · FPD HEADQUARTERS' },
    ];

    for (let gi = 0; gi < interchangeGantries.length; gi++) {
      const cfg = interchangeGantries[gi];
      const node = NODE_BY_ID[cfg.nodeId];
      if (!node) continue;
      const edge = EDGE_POLYLINES.find(
        (e) =>
          !e.isBridge &&
          !e.isTunnel &&
          !e.isEscapeBridge &&
          (e.from === node.id || e.to === node.id) &&
          e.points.length >= 3,
      );
      if (!edge) continue;

      const isStart = edge.from === node.id;
      const p0 = isStart ? edge.points[0] : edge.points[edge.points.length - 1];
      const p1 = isStart ? edge.points[1] : edge.points[edge.points.length - 2];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const tx = dx / dLen;
      const tz = dz / dLen;
      const yaw = Math.atan2(tx, tz);
      const halfW = getRoadEdgeHalfWidth(edge.id);
      const gx = p0.x + tx * Math.min(dLen * 0.4, 34);
      const gz = p0.z + tz * Math.min(dLen * 0.4, 34);
      if (isPointInRockportWater(gx, gz)) continue;

      const gg = new THREE.Group();
      gg.position.set(gx, getGroundHeight(gx, gz), gz);
      gg.rotation.y = yaw;

      // Overhead Steel Truss Highway Sign Gantry
      const span = halfW * 2 + 6.4;
      const h = 10.8;
      for (const sx of [-span * 0.5, span * 0.5]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, h, 8), steelLightMat);
        leg.position.set(sx, h * 0.5, 0);
        gg.add(leg);
      }
      const trussTop = new THREE.Mesh(new THREE.BoxGeometry(span + 0.8, 0.45, 0.85), steelLightMat);
      trussTop.position.set(0, h, 0);
      const trussBot = new THREE.Mesh(new THREE.BoxGeometry(span + 0.8, 0.45, 0.85), steelLightMat);
      trussBot.position.set(0, h - 1.5, 0);
      gg.add(trussTop, trussBot);

      const signTex = getHighwaySignTexture(cfg.top, cfg.bot, maxAniso);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signPanel = new THREE.Mesh(new THREE.BoxGeometry(14.2, 3.8, 0.34), [
        steelDarkMat,
        steelDarkMat,
        steelDarkMat,
        steelDarkMat,
        signMat,
        signMat,
      ]);
      signPanel.position.set(0, h - 0.65, 0.55);
      gg.add(signPanel);

      // Sweeping Cloverleaf Concrete Ramp Viaduct Loop curving beside major interchanges!
      if (gi < 2) {
        const loopR = 26;
        const loopArc = new THREE.Mesh(
          new THREE.TorusGeometry(loopR, 3.6, 6, 22, Math.PI * 1.15),
          concreteMat,
        );
        loopArc.rotation.x = Math.PI / 2;
        loopArc.scale.set(1, 1, 0.28);
        loopArc.position.set(span * 0.5 + loopR + 4, 11.2, 16);
        const loopAsphalt = new THREE.Mesh(
          new THREE.TorusGeometry(loopR, 3.0, 6, 22, Math.PI * 1.15),
          asphaltMat,
        );
        loopAsphalt.rotation.x = Math.PI / 2;
        loopAsphalt.scale.set(1, 1, 0.14);
        loopAsphalt.position.set(span * 0.5 + loopR + 4, 12.15, 16);
        gg.add(loopArc, loopAsphalt);

        for (let a = 0.2; a <= Math.PI * 1.05; a += 0.65) {
          const lx = span * 0.5 + loopR + 4 + Math.cos(a) * loopR;
          const lz = 16 + Math.sin(a) * loopR;
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 11.2, 8), concreteMat);
          pier.position.set(lx, 5.6, lz);
          gg.add(pier);
        }
      }

      root.add(gg);
    }
  }

  return { serviceStations, extraRamps };
}
