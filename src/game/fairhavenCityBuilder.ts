import * as THREE from 'three';
import {
  EDGE_POLYLINES,
  NODE_BY_ID,
  ROCKPORT_NODES,
  getRoadEdgeHalfWidth,
  projectOntoRoadNetwork,
} from './rockportGraph';
import { getDistanceToRailway } from './railwaySystem';
import {
  getBillboardTexture,
  getContainerTexture,
  getCrosswalkTexture,
  getHighwaySignTexture,
} from './textures';
import { FAIRHAVEN_BILLBOARD_CONFIGS as ROCKPORT_BILLBOARD_CONFIGS } from './data';
import type { DistrictId } from './types';

export interface BillboardShard {
  mesh: THREE.Mesh;
  homePos: THREE.Vector3;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface FairhavenBillboardJump {
  id: string;
  label: string;
  district: DistrictId;
  x: number;
  z: number;
  rampX: number;
  rampZ: number;
  yaw: number;
  boardY: number;
  smashed: boolean;
  smashTimer: number;
  boardMesh: THREE.Mesh;
  shards: BillboardShard[];
  group: THREE.Group;
}

export interface FairhavenCityUpgradeResult {
  billboardJumps: FairhavenBillboardJump[];
  updateSteamVents: (dt: number) => void;
}

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Builds the modular AAA Rockport City open-world architectural upgrades:
 * - Stacked two-tier I-95 elevated highway overpasses crossing Downtown avenues
 * - Upgraded Rockport Bay Suspension Bridge towers, cable fans & lower maintenance shortcut deck
 * - Rockport Observatory landmark dome + Financial District Art Deco hero skyscrapers
 * - Drive-through Harborfront freight warehouses & 40ft shipping container stacks
 * - GTA-style instanced street furniture (zebra crosswalks, parked cars, bus shelters, fire hydrants, I-95 mile markers)
 * - Configured smashable Rockport Billboard Jumps with launch ramps & flying panel debris
 */
export function buildFairhavenCityUpgrades(
  root: THREE.Group,
  getGroundHeight: (x: number, z: number) => number,
  getBridgeHeight: (x: number, z: number) => number,
  getDistrictAt: (x: number, z: number) => DistrictId,
  isPointInRockportWater: (x: number, z: number) => boolean,
  maxAniso: number,
): FairhavenCityUpgradeResult {
  const billboardJumps: FairhavenBillboardJump[] = [];

  // Shared PBR architectural materials (grounded AAA palette, zero neon synthwave)
  const concreteDeckMat = new THREE.MeshStandardMaterial({
    color: 0x4b525e,
    roughness: 0.82,
    metalness: 0.1,
  });
  const concretePierMat = new THREE.MeshStandardMaterial({
    color: 0x5c6370,
    roughness: 0.85,
    metalness: 0.08,
  });
  const darkAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    roughness: 0.55,
    metalness: 0.14,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.42,
    metalness: 0.78,
  });
  const steelGalvMat = new THREE.MeshStandardMaterial({
    color: 0x8b95a5,
    roughness: 0.34,
    metalness: 0.84,
  });
  const warmSodiumMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
  const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xe62e2d });
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9c2b6,
    roughness: 0.74,
    metalness: 0.06,
  });
  const observatoryDomeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce3,
    roughness: 0.32,
    metalness: 0.48,
  });
  const hazardStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.48,
    metalness: 0.22,
  });

  // =========================================================================
  // 1. STACKED TWO-TIER I-95 / ROCKPORT BELTWAY ELEVATED OVERPASSES
  // =========================================================================
  const downtownOverpassCandidates = EDGE_POLYLINES.filter(
    (e) =>
      !e.isBridge &&
      !e.isTunnel &&
      !e.isEscapeBridge &&
      e.zoneType !== 'basement' &&
      e.points.length >= 4 &&
      getDistrictAt(e.points[Math.floor(e.points.length / 2)].x, e.points[Math.floor(e.points.length / 2)].z) ===
        'downtown',
  );

  const gantrySigns: Array<[string, string]> = [
    ['ROCKPORT BELTWAY', 'DOWNTOWN · BAY BRIDGE  2 MI'],
    ['FINANCIAL DISTRICT', 'GRAND AVE · EXIT 14B'],
    ['HARBORFRONT DOCKS', 'FREIGHT YARD · SOUTH LOOP'],
    ['OBSERVATORY HILLS', 'CANYON TUNNELS · WEST'],
  ];

  let overpassesBuilt = 0;
  for (let i = 0; i < downtownOverpassCandidates.length && overpassesBuilt < 5; i += 2) {
    const edge = downtownOverpassCandidates[i];
    const midIdx = Math.floor(edge.points.length / 2);
    const p = edge.points[midIdx];
    const pPrev = edge.points[Math.max(0, midIdx - 1)];
    const pNext = edge.points[Math.min(edge.points.length - 1, midIdx + 1)];
    const tx = pNext.x - pPrev.x;
    const tz = pNext.z - pPrev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    const roadYaw = Math.atan2(tx / tLen, tz / tLen);
    const roadHalfW = getRoadEdgeHalfWidth(edge.id);

    // Ensure pier footings clear neighboring roads & railway
    const pierOffset = roadHalfW + 5.2;
    const rx = tz / tLen;
    const rz = -tx / tLen;
    const lpx = p.x - rx * pierOffset;
    const lpz = p.z - rz * pierOffset;
    const rpx = p.x + rx * pierOffset;
    const rpz = p.z + rz * pierOffset;
    if (
      isPointInRockportWater(lpx, lpz) ||
      isPointInRockportWater(rpx, rpz) ||
      getDistanceToRailway(lpx, lpz) < 12 ||
      getDistanceToRailway(rpx, rpz) < 12
    ) {
      continue;
    }

    const deckSpan = Math.max(76, roadHalfW * 2 + 48);
    const deckH = 13.6;
    const overpassG = new THREE.Group();
    overpassG.position.set(p.x, getGroundHeight(p.x, p.z), p.z);
    overpassG.rotation.y = roadYaw;

    // Concrete box-girder highway deck crossing perpendicular above Downtown avenue
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckSpan, 1.85, 16.5), concreteDeckMat);
    deck.position.set(0, deckH, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const roadTop = new THREE.Mesh(new THREE.BoxGeometry(deckSpan - 0.5, 0.16, 14.2), darkAsphaltMat);
    roadTop.position.set(0, deckH + 0.96, 0);
    roadTop.receiveShadow = true;
    const median = new THREE.Mesh(new THREE.BoxGeometry(deckSpan - 1, 0.95, 0.72), concretePierMat);
    median.position.set(0, deckH + 1.45, 0);
    overpassG.add(deck, roadTop, median);

    // Side Jersey barrier parapets + high-mast sodium lamp posts on upper deck
    for (const zSide of [-1, 1]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(deckSpan, 1.3, 0.55), concretePierMat);
      parapet.position.set(0, deckH + 1.4, zSide * 7.95);
      parapet.castShadow = true;
      overpassG.add(parapet);
    }

    // Massive concrete T-piers flanking the lower avenue cleanly outside driving lanes
    for (const xSide of [-1, 1]) {
      const px = xSide * pierOffset;
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, deckH - 0.8, 4.2), concretePierMat);
      col.position.set(px, (deckH - 0.8) * 0.5, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.35, 14.8), concreteDeckMat);
      cap.position.set(px, deckH - 1.15, 0);
      const underLamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 3.8), warmSodiumMat);
      underLamp.position.set(xSide * (roadHalfW * 0.5), deckH - 1.0, 0);
      overpassG.add(col, cap, underLamp);
    }

    // Authentic Interstate 95 Green Overhead Gantry Sign mounted on the overpass fascia
    const [topTxt, botTxt] = gantrySigns[overpassesBuilt % gantrySigns.length];
    const signTex = getHighwaySignTexture(topTxt, botTxt, maxAniso);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.4, 0.32), [
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      signMat,
      signMat,
    ]);
    signBoard.position.set(0, deckH + 0.1, 8.45);
    const signBoardBack = signBoard.clone();
    signBoardBack.position.set(0, deckH + 0.1, -8.45);
    overpassG.add(signBoard, signBoardBack);

    // Upper-level highway streetlamp poles
    for (const lx of [-deckSpan * 0.32, 0, deckSpan * 0.32]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 7.2, 6), steelGalvMat);
      pole.position.set(lx, deckH + 4.8, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 4.2), steelGalvMat);
      bar.position.set(lx, deckH + 8.3, 0);
      const bulbL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.85), warmSodiumMat);
      bulbL.position.set(lx, deckH + 8.15, -1.9);
      const bulbR = bulbL.clone();
      bulbR.position.set(lx, deckH + 8.15, 1.9);
      overpassG.add(pole, bar, bulbL, bulbR);
    }

    root.add(overpassG);
    overpassesBuilt++;
  }

  // 1B. CONTINUOUS TWO-TIER STACKED NYC STEEL-GIRDER EXPRESSWAY (FDR / BQE STYLE RUNNING DIRECTLY ABOVE DOWNTOWN STREETS!)
  {
    const stackedAvenues = downtownOverpassCandidates
      .filter((e) => e.length >= 165 && !e.isShortcut)
      .sort((a, b) => b.length - a.length)
      .slice(0, 2);

    const girderSteelMat = new THREE.MeshStandardMaterial({
      color: 0x202934,
      roughness: 0.46,
      metalness: 0.78,
    });
    const underDeckMat = new THREE.MeshStandardMaterial({
      color: 0x2e3540,
      roughness: 0.85,
      metalness: 0.25,
    });

    for (const ave of stackedAvenues) {
      const pts = ave.points;
      if (pts.length < 4) continue;
      const roadHalfW = getRoadEdgeHalfWidth(ave.id);
      const colOffset = roadHalfW + 3.2;
      const deckClearY = 10.6;
      const deckW = roadHalfW * 2 + 4.4;

      // Span straight/curved segments between interior points (strictly clear of endpoint junctions!)
      for (let i = 1; i < pts.length - 2; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 12) continue;
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        if (isPointInRockportWater(mx, mz)) continue;

        const ay = getGroundHeight(a.x, a.z);
        const by = getGroundHeight(b.x, b.z);
        const my = (ay + by) * 0.5;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(by - ay, segLen);

        const segG = new THREE.Group();
        segG.position.set(mx, my, mz);
        segG.rotation.y = yaw;

        // Upper highway deck + dark steel plate side girders + concrete Jersey parapets following road slope!
        const deckPivot = new THREE.Group();
        deckPivot.position.set(0, deckClearY, 0);
        deckPivot.rotation.x = pitch;

        const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 1.35, segLen + 1.2), underDeckMat);
        const deckAsphalt = new THREE.Mesh(new THREE.BoxGeometry(deckW - 1.6, 0.14, segLen + 1.2), darkAsphaltMat);
        deckAsphalt.position.y = 0.72;
        deckPivot.add(deckSlab, deckAsphalt);

        for (const side of [-1, 1]) {
          const girder = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.05, segLen + 1.2), girderSteelMat);
          girder.position.set(side * (deckW * 0.5 + 0.15), 0.15, 0);
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.25, segLen + 1.0), concretePierMat);
          parapet.position.set(side * (deckW * 0.5 - 0.45), 1.35, 0);
          deckPivot.add(girder, parapet);
        }

        // Under-deck warm sodium NYC underpass lights glowing onto the lower street!
        const underLight = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.75), warmSodiumMat);
        underLight.position.set(0, -0.78, 0);
        deckPivot.add(underLight);
        segG.add(deckPivot);

        // Riveted NYC steel H-column portal bents flanking the lower street outside driving lanes!
        const bentCount = Math.max(1, Math.floor(segLen / 34));
        for (let bi = 0; bi < bentCount; bi++) {
          const lz = ((bi + 0.5) / bentCount - 0.5) * segLen;
          const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(colOffset * 2 + 1.6, 1.25, 1.15), girderSteelMat);
          crossBeam.position.set(0, deckClearY - 1.15, lz);
          segG.add(crossBeam);

          for (const side of [-1, 1]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, deckClearY + 1.0, 1.15), girderSteelMat);
            col.position.set(side * colOffset, (deckClearY - 1.0) * 0.5, lz);
            const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.8, 1.85), concretePierMat);
            pedestal.position.set(side * colOffset, 0.7, lz);
            const gusset = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 0.85), girderSteelMat);
            gusset.position.set(side * (colOffset - 1.05), deckClearY - 2.15, lz);
            gusset.rotation.z = side * 0.72;
            segG.add(col, pedestal, gusset);
          }
        }

        root.add(segG);
      }
    }
  }

  // =========================================================================
  // 2. MONUMENTAL BROOKLYN / MANHATTAN-STYLE TWO-LEVEL SUSPENSION BRIDGE
  // =========================================================================
  const bayBridgeEdges = EDGE_POLYLINES.filter(
    (e) => e.isBridge && !e.isEscapeBridge && e.length > 140 && e.points.length >= 6,
  ).sort((a, b) => b.length - a.length);

  if (bayBridgeEdges.length > 0) {
    const mainSpan = bayBridgeEdges[0];
    const pts = mainSpan.points;
    const roadHalfW = getRoadEdgeHalfWidth(mainSpan.id);

    const bridgeGraniteMat = new THREE.MeshStandardMaterial({
      color: 0x8b847a,
      roughness: 0.82,
      metalness: 0.08,
    });
    const walkwayMat = new THREE.MeshStandardMaterial({
      color: 0x6b5a48,
      roughness: 0.78,
      metalness: 0.08,
    });

    // Place monumental Gothic-arch stone & steel NYC Suspension Bridge towers at 28% and 72%
    const towerIndices = [
      Math.max(1, Math.min(pts.length - 2, Math.floor(pts.length * 0.28))),
      Math.max(1, Math.min(pts.length - 2, Math.floor(pts.length * 0.72))),
    ];
    const towerTopAnchorsLeft: THREE.Vector3[] = [];
    const towerTopAnchorsRight: THREE.Vector3[] = [];

    for (const idx of towerIndices) {
      const p = pts[idx];
      const pPrev = pts[idx - 1];
      const pNext = pts[idx + 1];
      const yaw = Math.atan2(pNext.x - pPrev.x, pNext.z - pPrev.z);
      const deckY = getGroundHeight(p.x, p.z);

      const towerG = new THREE.Group();
      towerG.position.set(p.x, deckY, p.z);
      towerG.rotation.y = yaw;

      const towerH = 68;
      const legOffX = roadHalfW + 4.8;

      // Twin Brooklyn-Bridge-inspired granite masonry pylon shafts + central Gothic spine!
      for (const side of [-1, 1]) {
        const stoneShaft = new THREE.Mesh(new THREE.BoxGeometry(4.4, towerH + 22, 6.2), bridgeGraniteMat);
        stoneShaft.position.set(side * legOffX, towerH * 0.5 - 11, 0);
        const capCrown = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 7.2), limestoneMat);
        capCrown.position.set(side * legOffX, towerH + 1.2, 0);
        const warmUplight = new THREE.Mesh(new THREE.BoxGeometry(0.45, towerH - 8, 6.35), warmSodiumMat);
        warmUplight.position.set(side * (legOffX - side * 2.05), towerH * 0.5, 0);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), redBeaconMat);
        beacon.position.set(side * legOffX, towerH + 3.8, 0);
        towerG.add(stoneShaft, capCrown, warmUplight, beacon);

        // Diagonal fan of 6 Brooklyn-Bridge-style steel stay cables fore & aft
        for (let ci = 1; ci <= 6; ci++) {
          const anchorZ = ci * 15.5;
          const anchorY = towerH - 3 - ci * 4.6;
          for (const dir of [-1, 1]) {
            const dz = dir * anchorZ;
            const len = Math.hypot(dz, anchorY);
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 5), steelGalvMat);
            cable.position.set(side * (legOffX - side * 0.6), anchorY * 0.5, dz * 0.5);
            cable.rotation.x = Math.atan2(dz, anchorY);
            towerG.add(cable);
          }
        }
      }

      // Massive Granite Gothic Archway Cross-Spans + Upper Steel Saddle Crown
      const lowerArchBeam = new THREE.Mesh(new THREE.BoxGeometry(legOffX * 2 + 4.4, 5.2, 5.8), bridgeGraniteMat);
      lowerArchBeam.position.set(0, 21.5, 0);
      const upperArchBeam = new THREE.Mesh(new THREE.BoxGeometry(legOffX * 2 + 4.8, 6.4, 6.0), bridgeGraniteMat);
      upperArchBeam.position.set(0, 44.0, 0);
      const crownBeam = new THREE.Mesh(new THREE.BoxGeometry(legOffX * 2 + 5.8, 4.2, 6.8), limestoneMat);
      crownBeam.position.set(0, towerH - 1.5, 0);
      const crownStrip = new THREE.Mesh(new THREE.BoxGeometry(legOffX * 2 + 3.2, 0.65, 7.0), warmSodiumMat);
      crownStrip.position.set(0, towerH - 4.0, 0);
      towerG.add(lowerArchBeam, upperArchBeam, crownBeam, crownStrip);

      // Suspended lower steel-truss maintenance / shortcut deck hanging cleanly beneath main deck
      const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(roadHalfW * 1.55, 1.1, 78), concreteDeckMat);
      lowerDeck.position.set(0, -5.2, 0);
      for (const side of [-1, 1]) {
        const trussRail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.8, 78), steelDarkMat);
        trussRail.position.set(side * (roadHalfW * 0.78), -3.2, 0);
        const lowerLight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 70), warmSodiumMat);
        lowerLight.position.set(side * (roadHalfW * 0.62), -2.0, 0);
        // Illuminated elevated pedestrian promenade walkways flanking the upper deck!
        const promenade = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 78), walkwayMat);
        promenade.position.set(side * (roadHalfW + 1.8), 1.35, 0);
        const promGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 76), warmSodiumMat);
        promGlow.position.set(side * (roadHalfW + 0.6), 2.45, 0);
        towerG.add(trussRail, lowerLight, promenade, promGlow);
      }
      towerG.add(lowerDeck);

      root.add(towerG);

      // Record world-space saddle tops for continuous sweeping catenary main suspension cables!
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      towerTopAnchorsLeft.push(
        new THREE.Vector3(p.x - rx * legOffX, deckY + towerH - 1.0, p.z - rz * legOffX),
      );
      towerTopAnchorsRight.push(
        new THREE.Vector3(p.x + rx * legOffX, deckY + towerH - 1.0, p.z + rz * legOffX),
      );
    }

    // Sweeping Brooklyn/Manhattan Main Catenary Cables + Vertical Steel Suspenders between the twin towers!
    if (towerTopAnchorsLeft.length === 2 && towerTopAnchorsRight.length === 2) {
      const catenaryMat = new THREE.MeshStandardMaterial({
        color: 0x9aa4b2,
        roughness: 0.34,
        metalness: 0.86,
      });
      for (const pair of [towerTopAnchorsLeft, towerTopAnchorsRight]) {
        const a = pair[0];
        const b = pair[1];
        const midPt = a.clone().add(b).multiplyScalar(0.5);
        const midDeckY = getGroundHeight(midPt.x, midPt.z);
        const sagY = Math.max(midDeckY + 9.5, (a.y + b.y) * 0.5 - 38);

        const curvePts: THREE.Vector3[] = [];
        const segs = 18;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const px = THREE.MathUtils.lerp(a.x, b.x, t);
          const pz = THREE.MathUtils.lerp(a.z, b.z, t);
          // Parabolic catenary droop dipping smoothly between towers
          const parabola = 4 * t * (1 - t);
          const py = THREE.MathUtils.lerp(a.y, b.y, t) - parabola * ((a.y + b.y) * 0.5 - sagY);
          curvePts.push(new THREE.Vector3(px, py, pz));
        }

        const catCurve = new THREE.CatmullRomCurve3(curvePts);
        const mainCable = new THREE.Mesh(new THREE.TubeGeometry(catCurve, 24, 0.42, 6, false), catenaryMat);
        root.add(mainCable);

        // Vertical steel suspender cables dropping from main catenary to bridge deck + warm bridge cable lights!
        for (let s = 1; s < segs; s++) {
          const cp = curvePts[s];
          const dY = getGroundHeight(cp.x, cp.z) + 0.6;
          const dropH = cp.y - dY;
          if (dropH > 2.5) {
            const susp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, dropH, 4), steelGalvMat);
            susp.position.set(cp.x, dY + dropH * 0.5, cp.z);
            root.add(susp);
          }
          if (s % 2 === 0) {
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 5), warmSodiumMat);
            bulb.position.copy(cp);
            root.add(bulb);
          }
        }
      }
    }
  }

  // =========================================================================
  // 3. ROCKPORT OBSERVATORY LANDMARK (OBSERVATORY HILLS) + ART DECO HERO TOWERS
  // =========================================================================
  {
    // Find a scenic elevated hillside overlook in Observatory Hills (NW quadrant) clear of roads/water
    const obsCandidates = [
      { x: -1680, z: -2150 },
      { x: -1250, z: -2480 },
      { x: -2120, z: -1720 },
      { x: -950, z: -2050 },
    ];
    for (const c of obsCandidates) {
      const proj = projectOntoRoadNetwork(c.x, c.z, true);
      if (proj.dist > getRoadEdgeHalfWidth(proj.edgeId) + 52 && !isPointInRockportWater(c.x, c.z)) {
        const obsG = new THREE.Group();
        const baseY = getGroundHeight(c.x, c.z);
        obsG.position.set(c.x, baseY, c.z);

        // Stepped stone courtyard terrace
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(42, 48, 8, 12), limestoneMat);
        plinth.position.y = 4;
        // Main Art Deco limestone rotunda hall
        const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(20, 21.5, 14, 16), limestoneMat);
        rotunda.position.y = 15;
        // Iconic copper-titanium telescope dome + slit
        const mainDome = new THREE.Mesh(
          new THREE.SphereGeometry(18.5, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          observatoryDomeMat,
        );
        mainDome.position.y = 22;
        const slit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 20), steelDarkMat);
        slit.position.set(0, 30.5, 4);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), warmSodiumMat);
        beacon.position.set(0, 41.2, 0);

        // Flanking colonnade exhibition wings + smaller twin domes
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(26, 11, 14), limestoneMat);
          wing.position.set(side * 24, 13.5, 0);
          const subDome = new THREE.Mesh(
            new THREE.SphereGeometry(7.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
            observatoryDomeMat,
          );
          subDome.position.set(side * 32, 19, 0);
          const uplight = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 0.6), warmSodiumMat);
          uplight.position.set(side * 24, 18.8, 7.2);
          obsG.add(wing, subDome, uplight);
        }

        obsG.add(plinth, rotunda, mainDome, slit, beacon);
        root.add(obsG);
        break;
      }
    }
  }

  // =========================================================================
  // 4. HARBORFRONT DRIVE-THROUGH FREIGHT WAREHOUSES & CONTAINER CHICANES
  // =========================================================================
  const dockEdges = EDGE_POLYLINES.filter(
    (e) =>
      !e.isBridge &&
      !e.isTunnel &&
      !e.isEscapeBridge &&
      e.zoneType !== 'basement' &&
      e.length > 120 &&
      e.points.length >= 5 &&
      getDistrictAt(e.points[Math.floor(e.points.length / 2)].x, e.points[Math.floor(e.points.length / 2)].z) ===
        'camden',
  );

  const containerColors = ['#991b1b', '#1e3a5f', '#14532d', '#b45309', '#374151'];
  const containerMats = containerColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        map: getContainerTexture(hex, maxAniso),
        roughness: 0.58,
        metalness: 0.45,
      }),
  );

  let warehousesBuilt = 0;
  for (let i = 0; i < dockEdges.length && warehousesBuilt < 3; i += 2) {
    const edge = dockEdges[i];
    const midIdx = Math.floor(edge.points.length / 2);
    const p = edge.points[midIdx];
    const pPrev = edge.points[midIdx - 1];
    const pNext = edge.points[midIdx + 1];
    const dx = pNext.x - pPrev.x;
    const dz = pNext.z - pPrev.z;
    const len = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(dx / len, dz / len);
    const roadHalfW = getRoadEdgeHalfWidth(edge.id);

    const wallOff = roadHalfW + 4.4;
    const rx = dz / len;
    const rz = -dx / len;
    if (
      isPointInRockportWater(p.x - rx * wallOff, p.z - rz * wallOff) ||
      isPointInRockportWater(p.x + rx * wallOff, p.z + rz * wallOff)
    ) {
      continue;
    }

    const whG = new THREE.Group();
    whG.position.set(p.x, getGroundHeight(p.x, p.z), p.z);
    whG.rotation.y = yaw;

    const whLen = 44;
    const whH = 12.6;
    const fullW = wallOff * 2 + 2.4;

    // Open drive-through freight warehouse walls strictly outside the road + clear high roof
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, whH, whLen), steelDarkMat);
      sideWall.position.set(side * wallOff, whH * 0.5, 0);
      const safetyBand = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, whLen), hazardStripeMat);
      safetyBand.position.set(side * wallOff, 0.9, 0);
      whG.add(sideWall, safetyBand);

      // Flanking stacked 40ft shipping containers beside the freight hall
      for (let ci = 0; ci < 2; ci++) {
        const contX = side * (wallOff + 5.8);
        const contZ = (ci === 0 ? -1 : 1) * 11;
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 12.2), containerMats[(warehousesBuilt + ci) % containerMats.length]);
        c1.position.set(contX, 1.5, contZ);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 12.2), containerMats[(warehousesBuilt + ci + 2) % containerMats.length]);
        c2.position.set(contX, 4.55, contZ + 0.4);
        whG.add(c1, c2);
      }
    }

    // Gabled corrugated steel roof & hanging warm sodium interior warehouse lights
    const roof = new THREE.Mesh(new THREE.BoxGeometry(fullW, 1.2, whLen + 1.5), steelGalvMat);
    roof.position.set(0, whH + 0.4, 0);
    whG.add(roof);

    for (const lz of [-15, 0, 15]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(fullW - 2, 0.75, 0.8), steelDarkMat);
      truss.position.set(0, whH - 0.55, lz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 0.8), warmSodiumMat);
      lamp.position.set(0, whH - 1.0, lz);
      whG.add(truss, lamp);
    }

    root.add(whG);
    warehousesBuilt++;
  }

  // =========================================================================
  // 5. GTA-STYLE INSTANCED STREET FURNITURE (ZEBRA CROSSWALKS, PARKED CARS,
  //    BUS SHELTERS, FIRE HYDRANTS & I-95 MILE MARKERS)
  // =========================================================================
  const crosswalkTransforms: Array<{ x: number; y: number; z: number; yaw: number; width: number }> = [];
  const parkedCarTransforms: Array<{ x: number; y: number; z: number; yaw: number; color: number }> = [];
  const shelterTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const hydrantTransforms: Array<{ x: number; y: number; z: number }> = [];
  const mileMarkerTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  const parkedColors = [0x1e293b, 0x94a3b8, 0x7f1d1d, 0x1d4ed8, 0x334155, 0xd4d4d8, 0x0f172a, 0x854d0e];

  // Collect zebra crosswalk positions at signalized urban intersections
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;
    const dist = getDistrictAt(node.x, node.z);
    if (dist !== 'downtown' && dist !== 'rosewood') continue;
    const connected = EDGE_POLYLINES.filter(
      (e) => !e.isBridge && !e.isTunnel && !e.isEscapeBridge && (e.from === node.id || e.to === node.id),
    );
    if (connected.length < 3) continue;
    for (const edge of connected) {
      if (crosswalkTransforms.length >= 96) break;
      const isStart = edge.from === node.id;
      const p0 = isStart ? edge.points[0] : edge.points[edge.points.length - 1];
      const p1 = isStart ? edge.points[1] : edge.points[edge.points.length - 2];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const halfW = getRoadEdgeHalfWidth(edge.id);
      const setback = Math.min(dLen * 0.45, halfW + 9.5);
      const cx = p0.x + (dx / dLen) * setback;
      const cz = p0.z + (dz / dLen) * setback;
      crosswalkTransforms.push({
        x: cx,
        y: getGroundHeight(cx, cz) + 0.085,
        z: cz,
        yaw: Math.atan2(dx / dLen, dz / dLen),
        width: halfW * 1.9,
      });
    }
  }

  // Collect roadside parked cars, bus shelters, fire hydrants, and highway mile markers
  let fSeed = 1;
  for (const edge of EDGE_POLYLINES) {
    if (edge.isBridge || edge.isTunnel || edge.isEscapeBridge || edge.zoneType === 'basement') continue;
    if (edge.points.length < 4) continue;
    const halfW = getRoadEdgeHalfWidth(edge.id);

    for (let i = 1; i < edge.points.length - 1; i += 2) {
      fSeed++;
      const p = edge.points[i];
      const pPrev = edge.points[i - 1];
      const pNext = edge.points[i + 1];
      const dx = pNext.x - pPrev.x;
      const dz = pNext.z - pPrev.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const tx = dx / dLen;
      const tz = dz / dLen;
      const rx = tz;
      const rz = -tx;
      const yaw = Math.atan2(tx, tz);
      const side = fSeed % 2 === 0 ? 1 : -1;

      if (edge.isHighway) {
        if (mileMarkerTransforms.length < 130 && fSeed % 2 === 0) {
          const mx = p.x + rx * side * (halfW + 1.85);
          const mz = p.z + rz * side * (halfW + 1.85);
          if (!isPointInRockportWater(mx, mz)) {
            mileMarkerTransforms.push({ x: mx, y: getGroundHeight(mx, mz), z: mz, yaw });
          }
        }
        continue;
      }

      // Roadside parked cars along non-highway city curbs (neatly on sidewalk apron, clear of traffic lanes!)
      if (parkedCarTransforms.length < 95 && fSeed % 3 === 0) {
        const px = p.x + rx * side * (halfW + 2.25);
        const pz = p.z + rz * side * (halfW + 2.25);
        const nProj = projectOntoRoadNetwork(px, pz, true);
        if (
          nProj.dist > halfW + 1.4 &&
          !isPointInRockportWater(px, pz) &&
          getDistanceToRailway(px, pz) > 10
        ) {
          parkedCarTransforms.push({
            x: px,
            y: getGroundHeight(px, pz) + 0.04,
            z: pz,
            yaw: side > 0 ? yaw : yaw + Math.PI,
            color: parkedColors[fSeed % parkedColors.length],
          });
        }
      }

      // Glass & Steel Rockport Transit Bus Shelters
      if (shelterTransforms.length < 34 && fSeed % 7 === 0) {
        const sx = p.x + rx * -side * (halfW + 3.4);
        const sz = p.z + rz * -side * (halfW + 3.4);
        if (!isPointInRockportWater(sx, sz) && getDistanceToRailway(sx, sz) > 12) {
          shelterTransforms.push({
            x: sx,
            y: getGroundHeight(sx, sz) + 0.04,
            z: sz,
            yaw: side > 0 ? yaw : yaw + Math.PI,
          });
        }
      }

      // Red Fire Hydrants along sidewalks
      if (hydrantTransforms.length < 90 && fSeed % 4 === 0) {
        const hx = p.x + rx * side * (halfW + 1.35);
        const hz = p.z + rz * side * (halfW + 1.35);
        if (!isPointInRockportWater(hx, hz)) {
          hydrantTransforms.push({ x: hx, y: getGroundHeight(hx, hz) + 0.04, z: hz });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Instanced Zebra Crosswalks
  if (crosswalkTransforms.length > 0) {
    const cwMat = new THREE.MeshBasicMaterial({
      map: getCrosswalkTexture(maxAniso),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const cwGeo = new THREE.PlaneGeometry(1, 4.4);
    cwGeo.rotateX(-Math.PI / 2);
    const cwInst = new THREE.InstancedMesh(cwGeo, cwMat, crosswalkTransforms.length);
    for (let i = 0; i < crosswalkTransforms.length; i++) {
      const c = crosswalkTransforms[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(c.width, 1, 1);
      dummy.updateMatrix();
      cwInst.setMatrixAt(i, dummy.matrix);
    }
    cwInst.instanceMatrix.needsUpdate = true;
    cwInst.computeBoundingSphere();
    cwInst.frustumCulled = false;
    root.add(cwInst);
  }

  // Instanced Roadside Parked Cars (Sculpted 3D Sedan Profile + Reflective Tinted Greenhouse + 4 Wheels)
  if (parkedCarTransforms.length > 0) {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const cabinMat = new THREE.MeshPhysicalMaterial({
      color: 0x070d16,
      roughness: 0.1,
      metalness: 0.85,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const pWheelMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.84, metalness: 0.15 });

    const sedanShape = new THREE.Shape();
    sedanShape.moveTo(2.14, 0.26);
    sedanShape.lineTo(2.18, 0.66);
    sedanShape.lineTo(1.88, 0.82);
    sedanShape.lineTo(0.95, 0.92);
    sedanShape.lineTo(0.32, 1.38);
    sedanShape.lineTo(-0.88, 1.37);
    sedanShape.lineTo(-1.48, 0.94);
    sedanShape.lineTo(-2.12, 0.88);
    sedanShape.lineTo(-2.16, 0.3);
    sedanShape.closePath();
    const sedanBodyGeo = new THREE.ExtrudeGeometry(sedanShape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    sedanBodyGeo.translate(0, 0, -0.86);
    sedanBodyGeo.rotateY(-Math.PI / 2);

    const glassShape = new THREE.Shape();
    glassShape.moveTo(0.88, 0.92);
    glassShape.lineTo(0.32, 1.35);
    glassShape.lineTo(-0.84, 1.34);
    glassShape.lineTo(-1.42, 0.94);
    glassShape.closePath();
    const sedanGlassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 1.6,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    sedanGlassGeo.translate(0, 0, -0.8);
    sedanGlassGeo.rotateY(-Math.PI / 2);

    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
    wheelGeo.rotateZ(Math.PI / 2);

    const bodyInst = new THREE.InstancedMesh(sedanBodyGeo, bodyMat, parkedCarTransforms.length);
    const cabinInst = new THREE.InstancedMesh(sedanGlassGeo, cabinMat, parkedCarTransforms.length);
    const wheelInst = new THREE.InstancedMesh(wheelGeo, pWheelMat, parkedCarTransforms.length * 4);
    bodyInst.castShadow = true;
    bodyInst.receiveShadow = true;

    let wIdx = 0;
    const wheelOffsets: Array<[number, number]> = [
      [-0.88, 1.36],
      [0.88, 1.36],
      [-0.88, -1.32],
      [0.88, -1.32],
    ];
    for (let i = 0; i < parkedCarTransforms.length; i++) {
      const pc = parkedCarTransforms[i];
      dummy.position.set(pc.x, pc.y, pc.z);
      dummy.rotation.set(0, pc.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      cabinInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(pc.color);
      bodyInst.setColorAt(i, tmpColor);

      const cosY = Math.cos(pc.yaw);
      const sinY = Math.sin(pc.yaw);
      for (const [wx, wz] of wheelOffsets) {
        dummy.position.set(pc.x + wx * cosY + wz * sinY, pc.y + 0.34, pc.z - wx * sinY + wz * cosY);
        dummy.rotation.set(0, pc.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wheelInst.setMatrixAt(wIdx++, dummy.matrix);
      }
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    cabinInst.instanceMatrix.needsUpdate = true;
    wheelInst.instanceMatrix.needsUpdate = true;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
    bodyInst.computeBoundingSphere();
    cabinInst.computeBoundingSphere();
    wheelInst.computeBoundingSphere();
    bodyInst.frustumCulled = false;
    cabinInst.frustumCulled = false;
    wheelInst.frustumCulled = false;
    root.add(bodyInst, cabinInst, wheelInst);
  }

  // Instanced Rockport Transit Glass Bus Shelters
  if (shelterTransforms.length > 0) {
    const shelterRoofInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 0.18, 4.6), steelDarkMat, shelterTransforms.length);
    const shelterBackInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.14, 2.5, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45, roughness: 0.12, metalness: 0.7 }),
      shelterTransforms.length,
    );
    const shelterAdInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 1.9, 0.22), warmSodiumMat, shelterTransforms.length);
    for (let i = 0; i < shelterTransforms.length; i++) {
      const s = shelterTransforms[i];
      dummy.position.set(s.x, s.y + 2.65, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shelterRoofInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.x, s.y + 1.35, s.z);
      dummy.updateMatrix();
      shelterBackInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.x + Math.sin(s.yaw) * 2.1, s.y + 1.35, s.z + Math.cos(s.yaw) * 2.1);
      dummy.updateMatrix();
      shelterAdInst.setMatrixAt(i, dummy.matrix);
    }
    shelterRoofInst.instanceMatrix.needsUpdate = true;
    shelterBackInst.instanceMatrix.needsUpdate = true;
    shelterAdInst.instanceMatrix.needsUpdate = true;
    shelterRoofInst.computeBoundingSphere();
    shelterBackInst.computeBoundingSphere();
    shelterAdInst.computeBoundingSphere();
    shelterRoofInst.frustumCulled = false;
    shelterBackInst.frustumCulled = false;
    shelterAdInst.frustumCulled = false;
    root.add(shelterRoofInst, shelterBackInst, shelterAdInst);
  }

  // Instanced Red Fire Hydrants
  if (hydrantTransforms.length > 0) {
    const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.4, metalness: 0.55 });
    const hydInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.92, 7), hydrantMat, hydrantTransforms.length);
    for (let i = 0; i < hydrantTransforms.length; i++) {
      const h = hydrantTransforms[i];
      dummy.position.set(h.x, h.y + 0.46, h.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hydInst.setMatrixAt(i, dummy.matrix);
    }
    hydInst.instanceMatrix.needsUpdate = true;
    hydInst.computeBoundingSphere();
    hydInst.frustumCulled = false;
    root.add(hydInst);
  }

  // Instanced Green Interstate 95 Highway Mile Markers
  if (mileMarkerTransforms.length > 0) {
    const mileMat = new THREE.MeshStandardMaterial({ color: 0x0b6e44, roughness: 0.45, metalness: 0.35 });
    const mileInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.35, 0.36), mileMat, mileMarkerTransforms.length);
    for (let i = 0; i < mileMarkerTransforms.length; i++) {
      const m = mileMarkerTransforms[i];
      dummy.position.set(m.x, m.y + 0.68, m.z);
      dummy.rotation.set(0, m.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mileInst.setMatrixAt(i, dummy.matrix);
    }
    mileInst.instanceMatrix.needsUpdate = true;
    mileInst.computeBoundingSphere();
    mileInst.frustumCulled = false;
    root.add(mileInst);
  }

  // =========================================================================
  // 6. CONFIGURED SMASHABLE ROCKPORT BILLBOARD JUMPS
  // =========================================================================
  const jumpConfigs = ROCKPORT_BILLBOARD_CONFIGS.map((config) => ({
    ...config,
    label: config.label.replaceAll('Fairhaven', 'Rockport'),
    headline: config.headline.replaceAll('FAIRHAVEN', 'ROCKPORT'),
  }));

  const amberFlareBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.35,
    roughness: 0.2,
    metalness: 0.25,
  });
  const amberFlareBeamMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  for (let ji = 0; ji < jumpConfigs.length; ji++) {
    const cfg = jumpConfigs[ji];
    const node = NODE_BY_ID[cfg.nodeId];
    if (!node) continue;

    // Anchor cleanly along an outgoing road shoulder 32-44m from the node
    const candidateEdges = EDGE_POLYLINES.filter(
      (e) => !e.isBridge && !e.isTunnel && !e.isEscapeBridge && (e.from === node.id || e.to === node.id) && e.points.length >= 3,
    );
    const edge = candidateEdges[ji % Math.max(1, candidateEdges.length)] ?? candidateEdges[0];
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
    const yaw = Math.atan2(tx, tz);
    const halfW = getRoadEdgeHalfWidth(edge.id);

    // Place ramp cleanly on the outer road lane so players can line it up at 260+ KM/H
    const rampDist = Math.min(dLen * 0.42, 44);
    const sideOffset = (ji % 2 === 0 ? 1 : -1) * Math.max(4.4, halfW - 3.6);
    const rampX = p0.x + tx * rampDist + rx * sideOffset;
    const rampZ = p0.z + tz * rampDist + rz * sideOffset;
    const boardX = rampX + tx * 16.0;
    const boardZ = rampZ + tz * 16.0;
    const baseY = getGroundHeight(rampX, rampZ);

    const jumpG = new THREE.Group();
    jumpG.position.set(rampX, baseY, rampZ);
    jumpG.rotation.y = yaw;

    // Steel construction launch ramp wedge with glowing amber chevron lip & twin amber flare beacons
    const rampGeo = new THREE.BoxGeometry(5.4, 0.58, 12.2);
    const rampMesh = new THREE.Mesh(rampGeo, steelDarkMat);
    rampMesh.position.set(0, 1.42, 0);
    rampMesh.rotation.x = -0.245;
    const rampStripe = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.34, 1.3), hazardStripeMat);
    rampStripe.position.set(0, 2.86, 5.4);
    jumpG.add(rampMesh, rampStripe);

    // Subtle glowing amber flare beacons & vertical launch light spires flanking the ramp crest
    for (const side of [-1, 1]) {
      const flarePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), steelGalvMat);
      flarePost.position.set(side * 2.95, 1.8, 5.3);
      const flareCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), amberFlareBeaconMat);
      flareCap.position.set(side * 2.95, 3.85, 5.3);
      const flareSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 6.2, 8, 1, true), amberFlareBeamMat);
      flareSpire.position.set(side * 2.95, 6.9, 5.3);
      jumpG.add(flarePost, flareCap, flareSpire);
    }

    // Elevated smashable Rockport billboard positioned downrange at airborne height
    const boardLocalZ = 16.0;
    const boardY = 5.3;
    for (const px of [-4.7, 4.7]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.8, 6), steelGalvMat);
      post.position.set(px, 3.9, boardLocalZ);
      jumpG.add(post);
    }

    const bbTex = getBillboardTexture(cfg.headline, cfg.subline, cfg.accent, maxAniso);
    const bbFaceMat = new THREE.MeshBasicMaterial({ map: bbTex });
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(9.8, 4.3, 0.38), [
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      steelDarkMat,
      bbFaceMat,
      bbFaceMat,
    ]);
    boardMesh.position.set(0, boardY, boardLocalZ);
    jumpG.add(boardMesh);

    // Pre-built shatter vinyl debris shards (hidden until smashed mid-air!)
    const shards: BillboardShard[] = [];
    for (let si = 0; si < 8; si++) {
      const shardMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 0.25), bbFaceMat);
      shardMesh.visible = false;
      const sx = ((si % 4) - 1.5) * 2.2;
      const sy = boardY + (si < 4 ? 1.0 : -1.0);
      shardMesh.position.set(sx, sy, boardLocalZ);
      jumpG.add(shardMesh);
      shards.push({
        mesh: shardMesh,
        homePos: shardMesh.position.clone(),
        vx: (seeded(ji * 13 + si) - 0.5) * 14,
        vy: 5 + seeded(ji * 29 + si) * 11,
        vz: 14 + seeded(ji * 41 + si) * 18,
        rx: (seeded(si * 7 + 1) - 0.5) * 9,
        ry: (seeded(si * 11 + 2) - 0.5) * 9,
        rz: (seeded(si * 17 + 3) - 0.5) * 9,
      });
    }

    root.add(jumpG);
    billboardJumps.push({
      id: cfg.id,
      label: cfg.label,
      district: getDistrictAt(boardX, boardZ),
      x: boardX,
      z: boardZ,
      rampX,
      rampZ,
      yaw,
      boardY: baseY + boardY,
      smashed: false,
      smashTimer: 0,
      boardMesh,
      shards,
      group: jumpG,
    });
  }

  // =========================================================================
  // 7. ICONIC NYC STREET-LEVEL SUBWAY ENTRANCES (24 DOWNTOWN SIDEWALK STAIRS)
  // =========================================================================
  const subwayGreenMat = new THREE.MeshStandardMaterial({
    color: 0x0e4d34,
    roughness: 0.45,
    metalness: 0.62,
  });
  const subwayGlobeMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const subwaySignTex = getHighwaySignTexture('ROCKPORT SUBWAY', 'DOWNTOWN · EXPRESS METRO', maxAniso);
  const subwaySignMat = new THREE.MeshBasicMaterial({ map: subwaySignTex });
  const subwayStairMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.9 });

  let subwayCount = 0;
  for (let i = 0; i < downtownOverpassCandidates.length && subwayCount < 24; i++) {
    const edge = downtownOverpassCandidates[i];
    if (edge.isHighway || edge.points.length < 3) continue;
    const midIdx = Math.floor(edge.points.length * 0.42);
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
    const side = subwayCount % 2 === 0 ? 1 : -1;
    const sx = p.x + rx * side * (halfW + 4.3);
    const sz = p.z + rz * side * (halfW + 4.3);
    const proj = projectOntoRoadNetwork(sx, sz, true);
    if (proj.dist < halfW + 2.4 || isPointInRockportWater(sx, sz) || getDistanceToRailway(sx, sz) < 12) continue;

    const subG = new THREE.Group();
    subG.position.set(sx, getGroundHeight(sx, sz), sz);
    subG.rotation.y = Math.atan2(tx, tz);

    // Recessed concrete stairwell cutout + descending steps
    const stairWell = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 6.2), subwayStairMat);
    stairWell.position.set(0, 0.12, 0);
    subG.add(stairWell);

    // Classic NYC dark-green wrought-iron side railings + rear guardrail
    for (const rSide of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 6.2), subwayGreenMat);
      rail.position.set(rSide * 1.32, 0.62, 0);
      subG.add(rail);
    }
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.15, 0.16), subwayGreenMat);
    backRail.position.set(0, 0.62, -3.05);
    subG.add(backRail);

    // Twin iconic NYC green globe entrance lamps + overhead SUBWAY sign gantry!
    for (const gSide of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.1, 6), subwayGreenMat);
      post.position.set(gSide * 1.32, 1.55, 2.95);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), subwayGlobeMat);
      globe.position.set(gSide * 1.32, 3.25, 2.95);
      subG.add(post, globe);
    }
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.72, 0.22), [
      subwayGreenMat,
      subwayGreenMat,
      subwayGreenMat,
      subwayGreenMat,
      subwaySignMat,
      subwaySignMat,
    ]);
    signBar.position.set(0, 2.75, 2.95);
    subG.add(signBar);

    root.add(subG);
    subwayCount++;
  }

  // =========================================================================
  // 8. LIVING NYC RISING MANHOLE STEAM VENTS (ANIMATED BILLOWING STEAM PLUMES!)
  // =========================================================================
  interface SteamVentSite {
    x: number;
    y: number;
    z: number;
    phase: number;
    driftX: number;
    driftZ: number;
  }
  const steamVents: SteamVentSite[] = [];
  const manholePositions: Array<{ x: number; y: number; z: number }> = [];

  for (let i = 0; i < downtownOverpassCandidates.length && steamVents.length < 34; i++) {
    const edge = downtownOverpassCandidates[i];
    if (edge.points.length < 3) continue;
    const midIdx = Math.floor(edge.points.length * (0.28 + ((i * 37) % 45) * 0.01));
    const clampedIdx = Math.max(1, Math.min(edge.points.length - 2, midIdx));
    const p = edge.points[clampedIdx];
    const pNext = edge.points[clampedIdx + 1];
    const dx = pNext.x - p.x;
    const dz = pNext.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = dz / len;
    const rz = -dx / len;
    const halfW = getRoadEdgeHalfWidth(edge.id);
    const side = i % 2 === 0 ? 1 : -1;
    const vx = p.x + rx * side * Math.max(2.2, halfW * 0.56);
    const vz = p.z + rz * side * Math.max(2.2, halfW * 0.56);
    if (isPointInRockportWater(vx, vz)) continue;
    const vy = getGroundHeight(vx, vz);
    manholePositions.push({ x: vx, y: vy, z: vz });
    steamVents.push({
      x: vx,
      y: vy + 0.14,
      z: vz,
      phase: seeded(i * 19 + 3) * Math.PI * 2,
      driftX: (seeded(i * 7 + 1) - 0.5) * 0.85,
      driftZ: (seeded(i * 11 + 5) - 0.5) * 0.85,
    });
  }

  // Iron NYC manhole covers flush with street asphalt
  if (manholePositions.length > 0) {
    const manholeGeo = new THREE.CylinderGeometry(0.62, 0.65, 0.08, 12);
    const manholeMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.65, metalness: 0.72 });
    const mhInst = new THREE.InstancedMesh(manholeGeo, manholeMat, manholePositions.length);
    for (let i = 0; i < manholePositions.length; i++) {
      const m = manholePositions[i];
      dummy.position.set(m.x, m.y + 0.05, m.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mhInst.setMatrixAt(i, dummy.matrix);
    }
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    mhInst.frustumCulled = false;
    root.add(mhInst);
  }

  // Soft billowing procedural steam puff InstancedMesh (3 rising puffs per vent = ~102 puffs, 1 draw call!)
  const PUFFS_PER_VENT = 3;
  const totalPuffs = steamVents.length * PUFFS_PER_VENT;
  let steamInst: THREE.InstancedMesh | null = null;
  let steamClock = 0;

  if (totalPuffs > 0) {
    const steamGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe6edf5,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    steamInst = new THREE.InstancedMesh(steamGeo, steamMat, totalPuffs);
    steamInst.frustumCulled = false;
    root.add(steamInst);
  }

  const steamDummy = new THREE.Object3D();
  const updateSteamVents = (dt: number) => {
    if (!steamInst || totalPuffs === 0) return;
    steamClock += dt;
    let idx = 0;
    for (let vi = 0; vi < steamVents.length; vi++) {
      const v = steamVents[vi];
      for (let pi = 0; pi < PUFFS_PER_VENT; pi++) {
        // Continuous 0..1 rising cycle staggered across the 3 puffs per manhole
        const cycle = ((steamClock * 0.34 + v.phase + pi / PUFFS_PER_VENT) % 1 + 1) % 1;
        const riseY = cycle * 6.8;
        const sway = Math.sin(steamClock * 1.4 + v.phase + pi * 2.1) * 0.48 * cycle;
        const scaleXZ = 0.55 + cycle * 2.15;
        const scaleY = (0.45 + Math.sin(cycle * Math.PI) * 1.35) * (1 - cycle * 0.25);

        steamDummy.position.set(
          v.x + v.driftX * cycle * 2.2 + sway,
          v.y + riseY,
          v.z + v.driftZ * cycle * 2.2 + sway * 0.6,
        );
        steamDummy.rotation.set(cycle * 1.2, v.phase + cycle * 1.8, 0);
        steamDummy.scale.set(scaleXZ, Math.max(0.05, scaleY), scaleXZ);
        steamDummy.updateMatrix();
        steamInst.setMatrixAt(idx++, steamDummy.matrix);
      }
    }
    steamInst.instanceMatrix.needsUpdate = true;
  };
  // Prime initial steam vent matrices on frame 0
  updateSteamVents(0.016);

  return { billboardJumps, updateSteamVents };
}
