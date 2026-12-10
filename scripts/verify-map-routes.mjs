import { RACE_EVENTS } from '../src/game/data.ts';
import {
  buildExact1mRouteFromNodeIds,
  buildSnappedTraceRoute,
  EDGE_BY_ID,
  EDGE_POLYLINES,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  WORLD_SIZE,
} from '../src/game/rockportGraph.ts';
import {
  analyzeRouteGeometry,
  projectDistAlongRoute,
} from '../src/game/routeAnalysis.ts';
import {
  boxesOverlap,
  computeRouteMarkerLayout,
} from '../src/game/mapMarkerLayout.ts';

let failures = [];
let maxDevAcrossAll = 0;
let maxGapAcrossAll = 0;
let totalZoomLayoutChecks = 0;
let totalOverlapViolations = 0;

const VIEWPORT = { w: 1024, h: 900 };
const ZOOMS = [1.0, 1.5, 3.0];

function makeProjector(cx, cz, zoom, viewport) {
  const pxPerMeter = ((Math.min(viewport.w, viewport.h) * 0.94) / WORLD_SIZE) * zoom;
  return (wx, wz) => ({
    sx: viewport.w * 0.5 + (wx - cx) * pxPerMeter,
    sy: viewport.h * 0.5 + (wz - cz) * pxPerMeter,
    scale: 1,
    visible: true,
  });
}

function getBoundsCenter(pts) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { cx: (minX + maxX) * 0.5, cz: (minZ + maxZ) * 0.5 };
}

// 1. Verify EVERY single race event
for (const ev of RACE_EVENTS) {
  const pts = ev.routePoints ?? ev.waypoints;
  if (!pts || pts.length < 2) {
    failures.push(`${ev.id}: route has < 2 points`);
    continue;
  }

  let evMaxDev = 0;
  let evMaxGap = 0;
  for (let i = 0; i < pts.length; i++) {
    const pr = projectOntoRoadNetwork(pts[i].x, pts[i].z, false);
    if (pr.dist > evMaxDev) evMaxDev = pr.dist;
    if (i > 0) {
      const gap = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (gap > evMaxGap) evMaxGap = gap;
      // Also check midpoint deviation to confirm no straight chords cutting across blocks
      const mx = (pts[i - 1].x + pts[i].x) * 0.5;
      const mz = (pts[i - 1].z + pts[i].z) * 0.5;
      const midPr = projectOntoRoadNetwork(mx, mz, false);
      if (midPr.dist > evMaxDev) evMaxDev = midPr.dist;
    }
  }

  if (evMaxDev > maxDevAcrossAll) maxDevAcrossAll = evMaxDev;
  if (evMaxGap > maxGapAcrossAll) maxGapAcrossAll = evMaxGap;

  if (evMaxDev > 0.5) {
    failures.push(`${ev.id}: max deviation ${evMaxDev.toFixed(3)}m > 0.5m`);
  }
  if (evMaxGap > 30) {
    failures.push(`${ev.id}: max gap ${evMaxGap.toFixed(2)}m > 30m`);
  }

  const first = pts[0];
  const last = pts[pts.length - 1];
  const isLoop =
    ev.type === 'circuit' ||
    ev.type === 'lap_knockout' ||
    (ev.laps > 1 && Math.hypot(last.x - first.x, last.z - first.z) < 90);

  const analysis = analyzeRouteGeometry(pts, { isLoop, waypoints: ev.waypoints });

  // Loop must have no separate FINISH gate
  if (isLoop && analysis.finishGate !== null) {
    failures.push(`${ev.id}: loop route should not have a separate FINISH gate`);
  }
  if (!isLoop && analysis.finishGate === null) {
    failures.push(`${ev.id}: non-loop sprint route missing FINISH gate`);
  }

  // Checkpoints: 3..8, numbered 1..N, monotonically increasing, >=220m from START/FINISH, N strictly before FINISH
  const cps = analysis.checkpoints;
  if (analysis.totalLengthM >= 900 && (cps.length < 3 || cps.length > 8)) {
    failures.push(`${ev.id}: checkpoint count ${cps.length} not in [3..8]`);
  }
  let prevDist = -1;
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i];
    if (cp.index !== i + 1) {
      failures.push(`${ev.id}: checkpoint index ${cp.index} != ${i + 1}`);
    }
    const d = cp.distAlongM;
    if (d <= prevDist) {
      failures.push(`${ev.id}: checkpoint ${cp.index} out of order (${d.toFixed(1)} <= ${prevDist.toFixed(1)})`);
    }
    if (d < 220) {
      failures.push(`${ev.id}: checkpoint ${cp.index} too close to START (${d.toFixed(1)}m < 220m)`);
    }
    if (analysis.totalLengthM - d < 220) {
      failures.push(`${ev.id}: checkpoint ${cp.index} too close to FINISH (${(analysis.totalLengthM - d).toFixed(1)}m < 220m)`);
    }
    if (Math.hypot(cp.x - first.x, cp.z - first.z) < 220) {
      failures.push(`${ev.id}: checkpoint ${cp.index} Euclidean dist to START < 220m`);
    }
    if (!isLoop && Math.hypot(cp.x - last.x, cp.z - last.z) < 220) {
      failures.push(`${ev.id}: checkpoint ${cp.index} Euclidean dist to FINISH < 220m`);
    }
    prevDist = d;
  }
  if (cps.length > 0 && cps[cps.length - 1].distAlongM >= analysis.totalLengthM) {
    failures.push(`${ev.id}: last checkpoint is not before FINISH`);
  }

  // Zero overlapping boxes among START, FINISH, checkpoints, and corner badges at zoom 1.0, 1.5, 3.0
  const center = getBoundsCenter(pts);
  for (const zoom of ZOOMS) {
    totalZoomLayoutChecks++;
    const project = makeProjector(center.cx, center.cz, zoom, VIEWPORT);
    const layout = computeRouteMarkerLayout({
      analysis,
      project,
      viewport: VIEWPORT,
      showCheckpoints: true,
      showCornerMarkers: true,
    });
    const boxes = layout.allRouteBoxes;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (boxesOverlap(boxes[i].box, boxes[j].box, 0)) {
          totalOverlapViolations++;
          failures.push(
            `${ev.id} @zoom=${zoom}: overlap between ${boxes[i].id} and ${boxes[j].id}`,
          );
        }
      }
    }
  }
}

// 2. Verify 1 m exact sampler & Trace Route Dijkstra (must avoid closed escape bridge!)
const escEnd = NODE_BY_ID.old_bridge_end;
const traceSample = buildSnappedTraceRoute(
  [
    { x: -1800, z: -2200 },
    { x: escEnd ? escEnd.x : -4500, z: escEnd ? escEnd.z : 100 }, // click right on closed escape bridge!
    { x: 1400, z: 1800 },
  ],
  false,
);
if (traceSample.routePoints.length < 10) {
  failures.push('Trace Route Dijkstra returned too few points');
}
for (let i = 0; i < traceSample.routePoints.length; i++) {
  const p = traceSample.routePoints[i];
  const prOpen = projectOntoRoadNetwork(p.x, p.z, false);
  if (prOpen.dist > 0.5) {
    const prAny = projectOntoRoadNetwork(p.x, p.z, true);
    if (prAny.isEscapeBridge) {
      failures.push('Trace Route Dijkstra routed onto the closed escape bridge!');
    } else {
      failures.push(`Trace Route point deviation ${prOpen.dist.toFixed(3)}m > 0.5m`);
    }
    break;
  }
  if (i > 0) {
    const prev = traceSample.routePoints[i - 1];
    const mx = (prev.x + p.x) * 0.5;
    const mz = (prev.z + p.z) * 0.5;
    const midOpen = projectOntoRoadNetwork(mx, mz, false);
    if (midOpen.dist > 0.5) {
      const midAny = projectOntoRoadNetwork(mx, mz, true);
      if (midAny.isEscapeBridge) {
        failures.push('Trace Route Dijkstra segment traversed the closed escape bridge!');
      } else {
        failures.push(`Trace Route midpoint deviation ${midOpen.dist.toFixed(3)}m > 0.5m`);
      }
      break;
    }
  }
}

const sample1m = buildExact1mRouteFromNodeIds(
  [EDGE_POLYLINES[0].from, EDGE_POLYLINES[0].to],
  false,
);
let max1mStep = 0;
for (let i = 1; i < sample1m.length; i++) {
  const g = Math.hypot(sample1m[i].x - sample1m[i - 1].x, sample1m[i].z - sample1m[i - 1].z);
  if (g > max1mStep) max1mStep = g;
}
if (max1mStep > 1.25) {
  failures.push(`buildExact1mRouteFromNodeIds max step ${max1mStep.toFixed(2)}m > 1.25m`);
}

console.log(
  JSON.stringify(
    {
      eventsChecked: RACE_EVENTS.length,
      maxDeviationM: +maxDevAcrossAll.toFixed(4),
      maxGapM: +maxGapAcrossAll.toFixed(2),
      max1mSamplerStepM: +max1mStep.toFixed(3),
      traceRoutePoints: traceSample.routePoints.length,
      traceRouteLengthKm: +(traceSample.totalLengthM / 1000).toFixed(2),
      zoomLayoutChecks: totalZoomLayoutChecks,
      overlapViolations: totalOverlapViolations,
      failuresCount: failures.length,
      failuresSample: failures.slice(0, 10),
    },
    null,
    2,
  ),
);

if (failures.length > 0) {
  process.exit(1);
}
