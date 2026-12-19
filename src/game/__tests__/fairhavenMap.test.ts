/// <reference types="node" />
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJACENCY,
  ALL_ROAD_SEGMENTS,
  computeExactRoadRoute,
  EDGE_BY_ID,
  EDGE_POLYLINES,
  FAIRHAVEN_DRIFT_ZONES,
  FAIRHAVEN_SPEED_TRAPS,
  findShortestNodePathWithDist,
  getElevatedBridgeHeight,
  getEscapeBridgeProgress,
  getFairhavenTerrainElevation,
  getRoadEdgeHalfWidth,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  ROAD_HALF_WIDTH,
  ROAD_WIDTH,
  ROCKPORT_EDGES,
  ROCKPORT_LANDMARKS,
  ROCKPORT_NODES,
  uvToWorld,
  WORLD_SIZE,
  worldToUv,
} from '../rockportGraph.ts';
import {
  constrainToRoadCorridor,
  getRoadCeilingHeight,
  getRockportGroundHeight,
} from '../world.ts';
import { METRO_RAIL_LINES } from '../railwaySystem.ts';

test('World dimensions, UV coordinate transforms, and road width overrides', () => {
  assert.equal(WORLD_SIZE, 10000);
  assert.equal(ROAD_WIDTH, 28);
  assert.equal(ROAD_HALF_WIDTH, 14);

  const center = uvToWorld(0.5, 0.5);
  assert.equal(center.x, 0);
  assert.equal(center.z, 0);

  const seCorner = uvToWorld(1, 1);
  assert.equal(seCorner.x, 5000);
  assert.equal(seCorner.z, 5000);

  const nwCorner = uvToWorld(0, 0);
  assert.equal(nwCorner.x, -5000);
  assert.equal(nwCorner.z, -5000);

  for (const [u, v] of [
    [0.04, 0.06],
    [0.252, 0.34],
    [0.5, 0.5],
    [0.842, 0.185],
    [0.91, 0.95],
  ]) {
    const w = uvToWorld(u, v);
    const back = worldToUv(w.x, w.z);
    assert.ok(Math.abs(back.u - u) < 1e-9, `UV u round-trip failed for ${u}`);
    assert.ok(Math.abs(back.v - v) < 1e-9, `UV v round-trip failed for ${v}`);
  }

  for (const edge of EDGE_POLYLINES) {
    const hw = getRoadEdgeHalfWidth(edge.id);
    assert.ok(
      hw >= 11.4 - 1e-6 && hw <= 15.6 + 1e-6,
      `Edge ${edge.id} half-width ${hw} outside [11.4, 15.6]`,
    );
  }
});

test('Graph flood-fill connectivity from safehouse (all roads and main roads)', () => {
  const floodFill = (allowEscapeBridge: boolean, allowShortcuts: boolean): Set<string> => {
    const visited = new Set<string>(['rw_safehouse']);
    const queue = ['rw_safehouse'];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const link of ADJACENCY[curr] ?? []) {
        if (!allowEscapeBridge && link.edge.isEscapeBridge) continue;
        if (!allowShortcuts && link.edge.isShortcut) continue;
        if (!visited.has(link.to)) {
          visited.add(link.to);
          queue.push(link.to);
        }
      }
    }
    return visited;
  };

  const nonEscapeNodes = ROCKPORT_NODES.filter((n) => !n.isEscapeBridge);
  const visitedOpenWorld = floodFill(false, true);
  assert.equal(
    visitedOpenWorld.size,
    nonEscapeNodes.length,
    `Open-world flood-fill reached ${visitedOpenWorld.size}/${nonEscapeNodes.length} non-escape nodes`,
  );

  const visitedMainRoadsOnly = floodFill(false, false);
  assert.equal(
    visitedMainRoadsOnly.size,
    nonEscapeNodes.length,
    `Main-road flood-fill reached ${visitedMainRoadsOnly.size}/${nonEscapeNodes.length} non-escape nodes`,
  );

  const visitedAll = floodFill(true, true);
  assert.equal(
    visitedAll.size,
    ROCKPORT_NODES.length,
    `Full flood-fill reached ${visitedAll.size}/${ROCKPORT_NODES.length} total nodes`,
  );
});

test('Zero-length segments, duplicate edges, node degrees, signals, and POI ranges', () => {
  const seenPairs = new Set<string>();
  const seenEdgeIds = new Set<string>();

  for (const edge of ROCKPORT_EDGES) {
    assert.ok(!seenEdgeIds.has(edge.id), `Duplicate edge ID: ${edge.id}`);
    seenEdgeIds.add(edge.id);

    assert.ok(NODE_BY_ID[edge.from], `Missing from node ${edge.from} on ${edge.id}`);
    assert.ok(NODE_BY_ID[edge.to], `Missing to node ${edge.to} on ${edge.id}`);
    assert.notEqual(edge.from, edge.to, `Self-loop edge ${edge.id}`);

    const pairKey = [edge.from, edge.to].sort().join('<->');
    assert.ok(!seenPairs.has(pairKey), `Duplicate edge between ${pairKey} (${edge.id})`);
    seenPairs.add(pairKey);

    const poly = EDGE_BY_ID[edge.id];
    assert.ok(poly, `Missing polyline for ${edge.id}`);
    assert.ok(poly.length > 100, `Edge ${edge.id} unexpectedly short (${poly.length.toFixed(1)}m)`);
    assert.ok(poly.points.length >= 2, `Edge ${edge.id} has fewer than 2 sampled points`);

    for (let i = 0; i < poly.points.length - 1; i++) {
      const segLen = Math.hypot(
        poly.points[i + 1].x - poly.points[i].x,
        poly.points[i + 1].z - poly.points[i].z,
      );
      assert.ok(segLen > 0.01, `Zero-length polyline segment on ${edge.id} at index ${i}`);
    }
  }

  for (const seg of ALL_ROAD_SEGMENTS) {
    assert.ok(seg.len > 0.01 && seg.lenSq > 0.0001, `Zero-length segment in ALL_ROAD_SEGMENTS on ${seg.edgeId}`);
    const dirLen = Math.hypot(seg.dirX, seg.dirZ);
    assert.ok(Math.abs(dirLen - 1) < 1e-4, `Non-unit direction vector on ${seg.edgeId}`);
  }

  const areaNames = new Set(ROCKPORT_NODES.map((n) => n.areaName));
  assert.equal(areaNames.size, ROCKPORT_NODES.length, 'Every node must have a unique areaName');

  let maxDeg = 0;
  let signalCount = 0;
  for (const n of ROCKPORT_NODES) {
    const links = ADJACENCY[n.id] ?? [];
    if (links.length > maxDeg) maxDeg = links.length;
    if (n.hasTrafficSignal) {
      signalCount++;
      const highwayOnly = links.length > 0 && links.every((l) => l.edge.isHighway);
      assert.equal(
        highwayOnly,
        false,
        `Node ${n.id} (${n.areaName}) has a traffic signal on a highway-only junction`,
      );
    }
  }
  assert.ok(maxDeg <= 6, `Max node degree ${maxDeg} exceeds 6`);
  assert.equal(signalCount, 34, `Expected 34 traffic signals, got ${signalCount}`);

  // Verify POIs: landmarks, speed traps, drift zones, 3 metro lines
  assert.equal(ROCKPORT_LANDMARKS.length, 8);
  assert.equal(FAIRHAVEN_SPEED_TRAPS.length, 8);
  for (const trap of FAIRHAVEN_SPEED_TRAPS) {
    assert.ok(trap.targetMph >= 135 && trap.targetMph <= 155, `Speed trap ${trap.id} mph out of range`);
    assert.ok(trap.cashReward >= 3000 && trap.cashReward <= 4200, `Speed trap ${trap.id} cash out of range`);
  }

  assert.equal(FAIRHAVEN_DRIFT_ZONES.length, 6);
  for (const dz of FAIRHAVEN_DRIFT_ZONES) {
    assert.ok(dz.radius >= 150 && dz.radius <= 165, `Drift zone ${dz.id} radius out of range`);
    assert.ok(dz.targetScore >= 1500 && dz.targetScore <= 2200, `Drift zone ${dz.id} score out of range`);
  }

  assert.equal(METRO_RAIL_LINES.length, 3, 'Expected a 3-line Fairhaven Metro Rail system');
});

test('Shortest-path route-finding between every pair of landmarks (56 pairs, avoiding shortcuts & closed escape bridge)', () => {
  let pairCount = 0;
  for (const a of ROCKPORT_LANDMARKS) {
    for (const b of ROCKPORT_LANDMARKS) {
      if (a.id === b.id) continue;
      pairCount++;
      const route = computeExactRoadRoute(a.x, a.z, b.x, b.z, false);
      assert.ok(
        Number.isFinite(route.totalLengthM) && route.totalLengthM > 50,
        `Invalid route length from ${a.id} to ${b.id}: ${route.totalLengthM}`,
      );
      assert.ok(route.points.length >= 2, `Route ${a.id} -> ${b.id} has too few points`);
      assert.ok(route.streetNames.length >= 1, `Route ${a.id} -> ${b.id} missing street names`);

      // Verify Dijkstra intermediate path avoids both shortcuts and closed escape bridge
      const nodePath = findShortestNodePathWithDist(a.roadNodeId, b.roadNodeId, false, true);
      assert.ok(Number.isFinite(nodePath.length) && nodePath.nodes.length >= 2);
      for (let i = 0; i < nodePath.nodes.length - 1; i++) {
        const fromId = nodePath.nodes[i];
        const toId = nodePath.nodes[i + 1];
        const link = (ADJACENCY[fromId] ?? []).find((l) => l.to === toId);
        assert.ok(link, `Missing graph link ${fromId} -> ${toId}`);
        assert.equal(link.edge.isEscapeBridge, false, `Route ${a.id} -> ${b.id} used closed escape bridge`);
        assert.equal(link.edge.isShortcut, false, `Route ${a.id} -> ${b.id} routed through shortcut ${link.edge.id}`);
      }

      // Every sampled point on the route must hug the drivable road network
      for (const pt of route.points) {
        const proj = projectOntoRoadNetwork(pt.x, pt.z, false);
        assert.ok(
          proj.dist <= proj.edgeHalfWidth + 1.0,
          `Route ${a.id} -> ${b.id} drifted off-road (${proj.dist.toFixed(2)}m)`,
        );
      }
    }
  }
  assert.equal(pairCount, 56);
});

test('Simulated test car drives 5 long multi-district routes with no wall snags, no bridge/tunnel falls, and solid roof clamping', () => {
  const routes: Array<{ name: string; fromNode: string; toNode: string }> = [
    { name: 'Hillside Safehouse -> Bay Beacon (Ridge Tunnel & Coast)', fromNode: 'rw_safehouse', toNode: 'gp_lighthouse_ne' },
    { name: 'Bay Beacon -> Fairhaven Arena (Coastal Suspension Bridge)', fromNode: 'gp_lighthouse_ne', toNode: 'dt_south_stadium' },
    { name: 'Freight Yard -> Heights Observatory (Harbor Tunnel & Bridges)', fromNode: 'pc_port_se', toNode: 'rw_college_s' },
    { name: 'Downtown Financial Core -> Bayfront Quay (Basements & Skybridges)', fromNode: 'dt_nw_loop', toNode: 'pc_beach_e' },
    { name: 'North Beltway -> South Marina (Full Cross-City Run)', fromNode: 'rw_hill_crest', toNode: 'dt_marina_s' },
  ];

  for (const r of routes) {
    const start = NODE_BY_ID[r.fromNode];
    const end = NODE_BY_ID[r.toNode];
    const route = computeExactRoadRoute(start.x, start.z, end.x, end.z, false);
    assert.ok(route.points.length >= 20, `Expected long route for ${r.name}`);

    let cx = route.points[0].x;
    let cz = route.points[0].z;
    let cy = getRockportGroundHeight(cx, cz);
    let heading = Math.atan2(route.points[1].x - cx, route.points[1].z - cz);
    let wpIdx = 1;
    let maxStepYDelta = 0;
    let consecutiveHits = 0;
    let reachedGoal = false;

    const speedMs = 42; // ~151 km/h steady highway test pace
    const dt = 0.05;
    const maxSteps = Math.ceil((route.totalLengthM / (speedMs * dt)) * 1.9) + 300;

    for (let step = 0; step < maxSteps; step++) {
      // Advance waypoint index to keep a ~26m lookahead target along the spline
      while (
        wpIdx < route.points.length - 1 &&
        Math.hypot(route.points[wpIdx].x - cx, route.points[wpIdx].z - cz) < 26
      ) {
        wpIdx++;
      }

      const target = route.points[wpIdx];
      const desiredHeading = Math.atan2(target.x - cx, target.z - cz);
      let diff = desiredHeading - heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heading += Math.max(-0.22, Math.min(0.22, diff));

      const nx = cx + Math.sin(heading) * speedMs * dt;
      const nz = cz + Math.cos(heading) * speedMs * dt;
      const prevY = cy;

      const col = constrainToRoadCorridor(nx, nz, {
        allowBridgeJump: false,
        y: prevY,
      });

      const groundY = getRockportGroundHeight(col.x, col.z);
      assert.ok(Number.isFinite(groundY), `NaN/Infinite ground height on ${r.name}`);
      assert.ok(groundY >= -0.01, `Car fell below ground/bridge (${groundY.toFixed(2)}m) on ${r.name}`);

      const stepYDelta = Math.abs(groundY - prevY);
      if (stepYDelta > maxStepYDelta) maxStepYDelta = stepYDelta;
      assert.ok(
        stepYDelta < 1.35,
        `Abrupt elevation jump (${stepYDelta.toFixed(2)}m in one step) at (${col.x.toFixed(1)}, ${col.z.toFixed(1)}) on ${r.name}`,
      );

      if (col.hit) {
        consecutiveHits++;
        assert.ok(
          consecutiveHits < 25,
          `Car snagged against corridor wall on ${r.name} near (${col.x.toFixed(1)}, ${col.z.toFixed(1)})`,
        );
      } else {
        consecutiveHits = 0;
      }

      cx = col.x;
      cz = col.z;
      cy = groundY;

      if (wpIdx === route.points.length - 1 && Math.hypot(end.x - cx, end.z - cz) < 35) {
        reachedGoal = true;
        break;
      }
    }

    assert.ok(reachedGoal, `Simulated car did not finish route "${r.name}" (snagged or stalled)`);
    assert.ok(maxStepYDelta < 1.35, `Excessive elevation step ${maxStepYDelta.toFixed(2)}m on ${r.name}`);
  }

  // Verify solid tunnel & basement roof clamping explicitly
  const tunnelEdge = EDGE_BY_ID.e_gp_3; // Coastal Ridge Tunnel
  const tMid = tunnelEdge.points[Math.floor(tunnelEdge.points.length / 2)];
  const tDeck = getRockportGroundHeight(tMid.x, tMid.z);
  const tRoof = getRoadCeilingHeight(tMid.x, tMid.z, false);
  assert.equal(tRoof.inTunnel, true, 'Tunnel midpoint should report inTunnel=true');
  assert.ok(tRoof.ceilingY !== null && tRoof.ceilingY > tDeck + 10, 'Tunnel ceiling should be above deck');
  const tCol = constrainToRoadCorridor(tMid.x, tMid.z, { y: tDeck + 20, carHeight: 1.65 });
  assert.equal(tCol.hitRoof, true, 'High jump inside tunnel must hit solid tunnel roof');
  assert.ok(tCol.y <= tRoof.ceilingY! - 1.65 + 1e-6);

  const basementEdge = EDGE_BY_ID.e_dt_4; // Metro Financial Sub-Basement
  const bMid = basementEdge.points[Math.floor(basementEdge.points.length / 2)];
  const bDeck = getRockportGroundHeight(bMid.x, bMid.z);
  const bRoof = getRoadCeilingHeight(bMid.x, bMid.z, false);
  assert.equal(bRoof.inBasement, true, 'Basement midpoint should report inBasement=true');
  const bCol = constrainToRoadCorridor(bMid.x, bMid.z, { y: bDeck + 20, carHeight: 1.65 });
  assert.equal(bCol.hitRoof, true, 'High jump inside basement must hit solid basement roof');
  assert.ok(bCol.y <= bRoof.ceilingY! - 1.65 + 1e-6);

  // Verify elevated bridge arch rises smoothly and escape bridge tracks progress cleanly
  const bridgeEdge = EDGE_BY_ID.e_ext_pc_7; // Coastal Suspension Bridge
  const brMid = bridgeEdge.points[Math.floor(bridgeEdge.points.length / 2)];
  assert.ok(getElevatedBridgeHeight(brMid.x, brMid.z) > 6, 'Suspension bridge should be elevated over water');
  assert.ok(getFairhavenTerrainElevation(NODE_BY_ID.rw_college_s.x, NODE_BY_ID.rw_college_s.z) > 5);
  const escEnd = NODE_BY_ID.old_bridge_end;
  const escProg = getEscapeBridgeProgress(escEnd.x, escEnd.z);
  assert.equal(escProg.onBridge, true);
  assert.ok(Math.abs(escProg.progress - 1) < 0.05);
});

test('Print Fairhaven map summary vs Section 3 targets', () => {
  const nodesByDistrict = {
    hillside: ROCKPORT_NODES.filter((n) => n.district === 'rosewood').length,
    downtown: ROCKPORT_NODES.filter((n) => n.district === 'downtown').length,
    coastalAndDocks: ROCKPORT_NODES.filter((n) => n.district === 'camden').length,
  };
  const degs = ROCKPORT_NODES.map((n) => (ADJACENCY[n.id] ?? []).length);
  const avgDeg = (degs.reduce((a, b) => a + b, 0) / degs.length).toFixed(2);
  const maxDeg = Math.max(...degs);
  const signals = ROCKPORT_NODES.filter((n) => n.hasTrafficSignal).length;

  const highways = ROCKPORT_EDGES.filter((e) => e.isHighway).length;
  const bridges = ROCKPORT_EDGES.filter((e) => e.isBridge).length;
  const tunnels = ROCKPORT_EDGES.filter((e) => e.isTunnel).length;
  const shortcuts = ROCKPORT_EDGES.filter((e) => e.isShortcut).length;
  const escapeBridges = ROCKPORT_EDGES.filter((e) => e.isEscapeBridge).length;

  console.log('\n=== FAIRHAVEN CITY MAP SUMMARY VS SECTION 3 TARGETS ===');
  console.log(
    `Nodes:           ${ROCKPORT_NODES.length} (target ~48) — Hillside ${nodesByDistrict.hillside} (16), Downtown ${nodesByDistrict.downtown} (12), Coastal+Docks ${nodesByDistrict.coastalAndDocks} (20)`,
  );
  console.log(`Node Degrees:    avg ${avgDeg} (target ~4), max ${maxDeg} (target <=6)`);
  console.log(`Traffic Signals: ${signals} (target ~34, 0 on highway-only junctions)`);
  console.log(
    `Edges:           ${ROCKPORT_EDGES.length} (target ~102) — Highways ${highways} (51), Bridges ${bridges} (10), Tunnels ${tunnels} (7), Shortcuts ${shortcuts} (11), Escape Bridge ${escapeBridges} (1)`,
  );
  console.log(
    `POIs:            Landmarks ${ROCKPORT_LANDMARKS.length} (8), Speed Traps ${FAIRHAVEN_SPEED_TRAPS.length} (8), Drift Zones ${FAIRHAVEN_DRIFT_ZONES.length} (6), Metro Lines ${METRO_RAIL_LINES.length} (3)`,
  );
  console.log('=======================================================\n');

  assert.equal(ROCKPORT_NODES.length, 48);
  assert.equal(ROCKPORT_EDGES.length, 102);
});
