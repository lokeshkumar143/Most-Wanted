// High-precision 2D route geometry analyzer for Need for Speed style tactical maps.
// Extracts exact braking zones, sharp corner apexes, hairpin turns, chicanes,
// directional flow arrows, straightaways, and start/finish checkpoint geometry
// directly from real Rockport world-space polylines.

export interface RoutePoint {
  x: number;
  z: number;
}

export interface CornerFeature {
  kind: 'hairpin' | 'sharp' | 'chicane';
  x: number;
  z: number;
  /** Arc distance from START along route in meters */
  distAlongM: number;
  /** Direction vector at apex (normalized) */
  dirX: number;
  dirZ: number;
  /** Outward normal pointing toward the outside of the turn */
  outX: number;
  outZ: number;
  /** Turn direction: -1 = left, +1 = right (in screen map space u,v) */
  turnSign: -1 | 1;
  angleDeg: number;
  /** Highlighted corner polyline points spanning the apex */
  apexSegment: RoutePoint[];
  /** Approach braking zone segment immediately before the corner */
  brakingSegment: RoutePoint[];
}

export interface DirectionalArrow {
  x: number;
  z: number;
  /** Heading angle in radians in screen/map (u, v) space: atan2(dz, dx) */
  angleRad: number;
  isCornerExit: boolean;
}

export interface StartFinishGate {
  x: number;
  z: number;
  /** Tangent direction along the road */
  dirX: number;
  dirZ: number;
  /** Angle in degrees for SVG rotation */
  angleDeg: number;
}

export interface CheckpointMarker {
  index: number;
  x: number;
  z: number;
  /** Arc distance from START along route in meters */
  distAlongM: number;
  /** Unit road tangent at checkpoint */
  dirX: number;
  dirZ: number;
  /** Unit road normal (perpendicular to road) for collision-free sideways nudging */
  normX: number;
  normZ: number;
  angleDeg: number;
  isFinish: boolean;
}

export interface RouteTrackAnalysis {
  totalLengthM: number;
  /** Crow-flies straight-line distance between start and finish (0 on closed loops) */
  directDistanceM: number;
  /** Maximum point-to-point spatial span across the route */
  maxSpanM: number;
  isLoop: boolean;
  corners: CornerFeature[];
  arrows: DirectionalArrow[];
  startGate: StartFinishGate | null;
  finishGate: StartFinishGate | null;
  checkpoints: CheckpointMarker[];
  stats: {
    hairpins: number;
    chicanes: number;
    sharpCorners: number;
    brakingZones: number;
    straightaways: number;
  };
}

function resamplePolyline(pts: RoutePoint[], stepM: number): RoutePoint[] {
  if (pts.length < 2) return pts.slice();
  const out: RoutePoint[] = [{ x: pts[0].x, z: pts[0].z }];
  let carry = 0;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 1e-4) continue;
    let dist = stepM - carry;
    while (dist <= segLen) {
      const t = dist / segLen;
      out.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      });
      dist += stepM;
    }
    carry = segLen - (dist - stepM);
  }

  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  if (Math.hypot(last.x - prev.x, last.z - prev.z) > stepM * 0.25) {
    out.push({ x: last.x, z: last.z });
  }
  return out;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function sliceWindow(pts: RoutePoint[], startIdx: number, endIdx: number, isLoop: boolean): RoutePoint[] {
  const n = pts.length;
  if (n < 2) return [];
  const res: RoutePoint[] = [];
  if (isLoop) {
    for (let i = startIdx; i <= endIdx; i++) {
      const idx = ((i % n) + n) % n;
      res.push(pts[idx]);
    }
  } else {
    const s = Math.max(0, startIdx);
    const e = Math.min(n - 1, endIdx);
    for (let i = s; i <= e; i++) {
      res.push(pts[i]);
    }
  }
  return res;
}

export function analyzeRouteGeometry(
  rawPoints: RoutePoint[],
  options?: {
    isLoop?: boolean;
    waypoints?: RoutePoint[];
  },
): RouteTrackAnalysis {
  const empty: RouteTrackAnalysis = {
    totalLengthM: 0,
    directDistanceM: 0,
    maxSpanM: 0,
    isLoop: false,
    corners: [],
    arrows: [],
    startGate: null,
    finishGate: null,
    checkpoints: [],
    stats: {
      hairpins: 0,
      chicanes: 0,
      sharpCorners: 0,
      brakingZones: 0,
      straightaways: 0,
    },
  };
  if (rawPoints.length < 2) return empty;

  let totalLengthM = 0;
  for (let i = 1; i < rawPoints.length; i++) {
    totalLengthM += Math.hypot(
      rawPoints[i].x - rawPoints[i - 1].x,
      rawPoints[i].z - rawPoints[i - 1].z,
    );
  }

  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const isLoop =
    options?.isLoop ?? Math.hypot(last.x - first.x, last.z - first.z) < 90;
  const directDistanceM = isLoop ? 0 : Math.hypot(last.x - first.x, last.z - first.z);

  let maxSpanM = directDistanceM;
  const spanStep = Math.max(1, Math.floor(rawPoints.length / 40));
  for (let i = 0; i < rawPoints.length; i += spanStep) {
    const d = Math.hypot(rawPoints[i].x - first.x, rawPoints[i].z - first.z);
    if (d > maxSpanM) maxSpanM = d;
  }

  // Uniform 30 m sampling for pinpoint corner apexes on tight urban intersections & chicanes
  const stepM = 30;
  const pts = resamplePolyline(rawPoints, stepM);
  const n = pts.length;
  if (n < 4) {
    const dx = last.x - first.x;
    const dz = last.z - first.z;
    const len = Math.hypot(dx, dz) || 1;
    const gate: StartFinishGate = {
      x: first.x,
      z: first.z,
      dirX: dx / len,
      dirZ: dz / len,
      angleDeg: (Math.atan2(dz, dx) * 180) / Math.PI,
    };
    return {
      ...empty,
      totalLengthM,
      directDistanceM,
      maxSpanM,
      isLoop,
      startGate: gate,
      finishGate: isLoop ? null : { ...gate, x: last.x, z: last.z },
    };
  }

  // Compute signed turn angle over a 90 m look-behind & 90 m look-ahead window
  const win = 3; // 3 * 30 m = 90 m (sharp enough for single city blocks without blurring adjacent bends)
  const turnAngles = new Float32Array(n);
  const effectiveCount = isLoop ? n - 1 : n;

  const getPt = (idx: number): RoutePoint => {
    if (isLoop) {
      const m = effectiveCount;
      return pts[((idx % m) + m) % m];
    }
    return pts[Math.max(0, Math.min(n - 1, idx))];
  };

  for (let i = 0; i < effectiveCount; i++) {
    if (!isLoop && (i < win || i > effectiveCount - 1 - win)) {
      turnAngles[i] = 0;
      continue;
    }
    const pPrev = getPt(i - win);
    const pCurr = getPt(i);
    const pNext = getPt(i + win);
    const aIn = Math.atan2(pCurr.z - pPrev.z, pCurr.x - pPrev.x);
    const aOut = Math.atan2(pNext.z - pCurr.z, pNext.x - pCurr.x);
    turnAngles[i] = normalizeAngle(aOut - aIn);
  }

  // Peak-pick local curvature maxima separated by at least 120 m (4 samples)
  const rawPeaks: Array<{ idx: number; signedRad: number; absDeg: number }> = [];
  const minSep = 4;
  const minSharpDeg = 34;

  for (let i = 0; i < effectiveCount; i++) {
    const absVal = Math.abs(turnAngles[i]);
    const absDeg = (absVal * 180) / Math.PI;
    if (absDeg < minSharpDeg) continue;

    let isLocalMax = true;
    for (let d = -2; d <= 2; d++) {
      if (d === 0) continue;
      const j = isLoop
        ? ((i + d) % effectiveCount + effectiveCount) % effectiveCount
        : i + d;
      if (j < 0 || j >= effectiveCount) continue;
      if (Math.abs(turnAngles[j]) > absVal) {
        isLocalMax = false;
        break;
      }
    }
    if (!isLocalMax) continue;

    // Enforce minimum separation from previous peak
    const prevPeak = rawPeaks[rawPeaks.length - 1];
    if (prevPeak && i - prevPeak.idx < minSep) {
      if (absDeg > prevPeak.absDeg) {
        rawPeaks[rawPeaks.length - 1] = { idx: i, signedRad: turnAngles[i], absDeg };
      }
    } else {
      rawPeaks.push({ idx: i, signedRad: turnAngles[i], absDeg });
    }
  }

  // Classify each peak as Hairpin, Chicane (paired opposite bends within ~360 m), or Sharp Corner
  const chicaneIndices = new Set<number>();
  for (let k = 0; k < rawPeaks.length - 1; k++) {
    const a = rawPeaks[k];
    const b = rawPeaks[k + 1];
    const distSamples = b.idx - a.idx;
    if (
      distSamples >= 3 &&
      distSamples <= 12 &&
      Math.sign(a.signedRad) !== Math.sign(b.signedRad) &&
      a.absDeg < 112 &&
      b.absDeg < 112
    ) {
      chicaneIndices.add(k);
      chicaneIndices.add(k + 1);
    }
  }

  const corners: CornerFeature[] = [];
  let hairpins = 0;
  let chicanes = 0;
  let sharpCorners = 0;

  for (let k = 0; k < rawPeaks.length; k++) {
    const p = rawPeaks[k];
    const kind: CornerFeature['kind'] =
      p.absDeg >= 102 ? 'hairpin' : chicaneIndices.has(k) ? 'chicane' : 'sharp';

    if (kind === 'hairpin') hairpins++;
    else if (kind === 'chicane') chicanes++;
    else sharpCorners++;

    const pPrev = getPt(p.idx - 1);
    const pCurr = getPt(p.idx);
    const pNext = getPt(p.idx + 1);
    const dx = pNext.x - pPrev.x;
    const dz = pNext.z - pPrev.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const turnSign: -1 | 1 = p.signedRad >= 0 ? 1 : -1;
    // Outward normal points away from the inside of the turn
    const outX = dirZ * turnSign;
    const outZ = -dirX * turnSign;

    const apexSpan = kind === 'hairpin' ? 3 : 2;
    const brakeLen = kind === 'hairpin' ? 5 : 4;
    const apexSegment = sliceWindow(
      isLoop ? pts.slice(0, effectiveCount) : pts,
      p.idx - apexSpan,
      p.idx + apexSpan,
      isLoop,
    );
    const brakingSegment = sliceWindow(
      isLoop ? pts.slice(0, effectiveCount) : pts,
      p.idx - apexSpan - brakeLen,
      p.idx - apexSpan + 1,
      isLoop,
    );

    corners.push({
      kind,
      x: pCurr.x,
      z: pCurr.z,
      distAlongM: Math.min(totalLengthM, p.idx * stepM),
      dirX,
      dirZ,
      outX,
      outZ,
      turnSign,
      angleDeg: Math.round(p.absDeg),
      apexSegment,
      brakingSegment,
    });
  }

  // Count distinct chicanes (pairs) cleanly
  const chicanePairCount = Math.ceil(chicanes / 2);

  // Count high-speed straightaways (>= 450 m with low curvature)
  let straightaways = 0;
  let runLen = 0;
  for (let i = 0; i < effectiveCount; i++) {
    const absDeg = (Math.abs(turnAngles[i]) * 180) / Math.PI;
    if (absDeg < 18) {
      runLen += stepM;
    } else {
      if (runLen >= 450) straightaways++;
      runLen = 0;
    }
  }
  if (runLen >= 450) straightaways++;

  // Build crisp directional arrows along the route every ~380 m
  const arrows: DirectionalArrow[] = [];
  const arrowSpacingM = Math.max(320, Math.min(520, totalLengthM / 14));
  let accum = arrowSpacingM * 0.55;
  for (let i = 1; i < effectiveCount; i++) {
    accum += stepM;
    if (accum >= arrowSpacingM) {
      accum = 0;
      const a = getPt(i - 1);
      const b = getPt(i + 1);
      const curr = getPt(i);
      // Avoid crowding the exact start/finish gate
      if (Math.hypot(curr.x - first.x, curr.z - first.z) < 160) continue;
      if (!isLoop && Math.hypot(curr.x - last.x, curr.z - last.z) < 160) continue;
      const absDeg = (Math.abs(turnAngles[i]) * 180) / Math.PI;
      arrows.push({
        x: curr.x,
        z: curr.z,
        angleRad: Math.atan2(b.z - a.z, b.x - a.x),
        isCornerExit: absDeg >= 30,
      });
    }
  }

  // Start / Finish Gates
  const pStartNext = getPt(1);
  const sdx = pStartNext.x - first.x;
  const sdz = pStartNext.z - first.z;
  const slen = Math.hypot(sdx, sdz) || 1;
  const startGate: StartFinishGate = {
    x: first.x,
    z: first.z,
    dirX: sdx / slen,
    dirZ: sdz / slen,
    angleDeg: (Math.atan2(sdz, sdx) * 180) / Math.PI,
  };

  let finishGate: StartFinishGate | null = null;
  if (!isLoop) {
    const pEndPrev = getPt(effectiveCount - 2);
    const edx = last.x - pEndPrev.x;
    const edz = last.z - pEndPrev.z;
    const elen = Math.hypot(edx, edz) || 1;
    finishGate = {
      x: last.x,
      z: last.z,
      dirX: edx / elen,
      dirZ: edz / elen,
      angleDeg: (Math.atan2(edz, edx) * 180) / Math.PI,
    };
  }

  // Clean numbered checkpoints (3..8, strictly ordered 1..N along driving direction,
  // never closer than 220 m to START or FINISH, and checkpoint N strictly before FINISH)
  const checkpoints: CheckpointMarker[] = [];
  const MIN_GATE_CLEARANCE_M = 220;

  const buildCheckpointFromPoint = (
    index: number,
    prev: RoutePoint,
    cur: RoutePoint,
    next: RoutePoint,
    distAlongM: number,
  ): CheckpointMarker => {
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    return {
      index,
      x: cur.x,
      z: cur.z,
      distAlongM,
      dirX,
      dirZ,
      normX: -dirZ,
      normZ: dirX,
      angleDeg: (Math.atan2(dz, dx) * 180) / Math.PI,
      isFinish: false,
    };
  };

  const isClearOfGates = (pt: RoutePoint, distAlongM: number): boolean => {
    if (distAlongM < MIN_GATE_CLEARANCE_M) return false;
    if (totalLengthM - distAlongM < MIN_GATE_CLEARANCE_M) return false;
    if (Math.hypot(pt.x - first.x, pt.z - first.z) < MIN_GATE_CLEARANCE_M) return false;
    if (!isLoop && Math.hypot(pt.x - last.x, pt.z - last.z) < MIN_GATE_CLEARANCE_M) return false;
    return true;
  };

  const sourceWps = options?.waypoints && options.waypoints.length >= 4 ? options.waypoints : null;
  if (sourceWps && totalLengthM >= MIN_GATE_CLEARANCE_M * 2 + 100) {
    // Precompute cumulative arc distance along waypoints so order is strictly monotonic
    const wpCum: number[] = [0];
    for (let i = 1; i < sourceWps.length; i++) {
      wpCum.push(
        wpCum[i - 1] +
          Math.hypot(sourceWps[i].x - sourceWps[i - 1].x, sourceWps[i].z - sourceWps[i - 1].z),
      );
    }
    const wpTotal = wpCum[wpCum.length - 1] || totalLengthM;
    const desiredCount = Math.min(8, Math.max(3, Math.floor(totalLengthM / 850)));
    const validIndices: number[] = [];
    for (let idx = 1; idx < sourceWps.length - 1; idx++) {
      const scaledDist = wpTotal > 1 ? (wpCum[idx] / wpTotal) * totalLengthM : idx * stepM;
      if (isClearOfGates(sourceWps[idx], scaledDist)) {
        validIndices.push(idx);
      }
    }
    if (validIndices.length > 0) {
      const targetCount = Math.min(desiredCount, validIndices.length);
      const minSpacingM = Math.max(180, (totalLengthM - MIN_GATE_CLEARANCE_M * 2) / (targetCount + 1));
      let lastDist = -Infinity;
      let cpNum = 1;
      for (let slot = 0; slot < targetCount; slot++) {
        const idealDist =
          MIN_GATE_CLEARANCE_M +
          ((slot + 1) / (targetCount + 1)) * (totalLengthM - MIN_GATE_CLEARANCE_M * 2);
        let bestIdx = -1;
        let bestErr = Infinity;
        for (const idx of validIndices) {
          const d = wpTotal > 1 ? (wpCum[idx] / wpTotal) * totalLengthM : idx * stepM;
          if (d <= lastDist + Math.min(120, minSpacingM * 0.45)) continue;
          const err = Math.abs(d - idealDist);
          if (err < bestErr) {
            bestErr = err;
            bestIdx = idx;
          }
        }
        if (bestIdx >= 0) {
          const d = wpTotal > 1 ? (wpCum[bestIdx] / wpTotal) * totalLengthM : bestIdx * stepM;
          const prev = sourceWps[Math.max(0, bestIdx - 1)];
          const cur = sourceWps[bestIdx];
          const next = sourceWps[Math.min(sourceWps.length - 1, bestIdx + 1)];
          checkpoints.push(buildCheckpointFromPoint(cpNum++, prev, cur, next, d));
          lastDist = d;
        }
      }
    }
  }

  // Fallback for routes without waypoints (GPS / custom tracks) or if waypoints had too few clear points
  if (checkpoints.length === 0 && totalLengthM >= MIN_GATE_CLEARANCE_M * 2 + 120) {
    const desiredCount = Math.min(8, Math.max(3, Math.floor(totalLengthM / 850)));
    const usableSpan = totalLengthM - MIN_GATE_CLEARANCE_M * 2;
    const count = Math.min(desiredCount, Math.max(1, Math.floor(usableSpan / 180) + 1));
    let cpNum = 1;
    let lastDist = -Infinity;
    for (let c = 1; c <= count; c++) {
      const targetDist = MIN_GATE_CLEARANCE_M + (c / (count + 1)) * usableSpan;
      const idx = Math.max(1, Math.min(effectiveCount - 2, Math.round(targetDist / stepM)));
      const d = idx * stepM;
      const cur = getPt(idx);
      if (d <= lastDist + 80 || !isClearOfGates(cur, d)) continue;
      checkpoints.push(buildCheckpointFromPoint(cpNum++, getPt(idx - 1), cur, getPt(idx + 1), d));
      lastDist = d;
    }
  }

  return {
    totalLengthM,
    directDistanceM,
    maxSpanM,
    isLoop,
    corners,
    arrows,
    startGate,
    finishGate,
    checkpoints,
    stats: {
      hairpins,
      chicanes: chicanePairCount,
      sharpCorners,
      brakingZones: corners.length,
      straightaways,
    },
  };
}

export interface RoutePose {
  x: number;
  z: number;
  /** Direction of travel in screen/map (u, v) space: atan2(dz, dx) */
  angleRad: number;
  distAlongM: number;
  totalLengthM: number;
}

export interface UpcomingTurnGuidance {
  kind: 'hairpin' | 'sharp' | 'chicane' | 'straight' | 'finish';
  turnSign: -1 | 0 | 1;
  distanceM: number;
  angleDeg: number;
  isBrakingZone: boolean;
  label: string;
}

/**
 * Samples an exact interpolated position & smooth look-ahead heading along a route polyline.
 */
export function sampleRoutePose(
  points: RoutePoint[],
  rawDistM: number,
  isLoop: boolean,
): RoutePose | null {
  if (points.length < 2) return null;

  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const total = cum[cum.length - 1];
  if (total < 1) {
    return { x: points[0].x, z: points[0].z, angleRad: 0, distAlongM: 0, totalLengthM: 0 };
  }

  let d = rawDistM;
  if (isLoop) {
    d = ((d % total) + total) % total;
  } else {
    d = Math.max(0, Math.min(total, d));
  }

  const evalAt = (targetD: number): RoutePoint => {
    let td = targetD;
    if (isLoop) td = ((td % total) + total) % total;
    else td = Math.max(0, Math.min(total, td));

    let lo = 0;
    let hi = cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= td) lo = mid;
      else hi = mid;
    }
    const segLen = cum[hi] - cum[lo];
    const t = segLen > 1e-4 ? (td - cum[lo]) / segLen : 0;
    return {
      x: points[lo].x + (points[hi].x - points[lo].x) * t,
      z: points[lo].z + (points[hi].z - points[lo].z) * t,
    };
  };

  const pos = evalAt(d);
  // Look slightly ahead (55 m) & behind (18 m) for buttery-smooth road tangent heading
  const behind = evalAt(d - 18);
  const ahead = evalAt(d + 55);
  const angleRad = Math.atan2(ahead.z - behind.z, ahead.x - behind.x);

  return {
    x: pos.x,
    z: pos.z,
    angleRad,
    distAlongM: d,
    totalLengthM: total,
  };
}

/**
 * Projects a world position (x, z) onto the nearest point along a route polyline and returns
 * its cumulative distance along the route in meters.
 */
export function projectDistAlongRoute(points: RoutePoint[], x: number, z: number): number {
  if (points.length < 2) return 0;
  let bestDistSq = Infinity;
  let bestAlong = 0;
  let accum = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const len = Math.sqrt(lenSq);
    let t = 0;
    if (lenSq > 1e-4) {
      t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    }
    const px = a.x + vx * t;
    const pz = a.z + vz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestAlong = accum + len * t;
    }
    accum += len;
  }
  return bestAlong;
}

/**
 * Computes the next upcoming corner/turn or finish gate strictly ahead of `currentDistM`
 * along the route, including turn direction, countdown distance, and braking zone cue.
 */
export function findUpcomingTurn(
  points: RoutePoint[],
  analysis: RouteTrackAnalysis,
  currentDistM: number,
): UpcomingTurnGuidance {
  const total = analysis.totalLengthM;
  if (points.length < 2 || total < 10) {
    return {
      kind: 'straight',
      turnSign: 0,
      distanceM: 0,
      angleDeg: 0,
      isBrakingZone: false,
      label: 'Proceed Ahead',
    };
  }

  let bestCorner: CornerFeature | null = null;
  let bestDelta = Infinity;

  for (const c of analysis.corners) {
    const cornerDist = projectDistAlongRoute(points, c.x, c.z);
    let delta = cornerDist - currentDistM;
    if (analysis.isLoop && delta < -30) {
      delta += total;
    }
    if (delta >= -15 && delta < bestDelta) {
      bestDelta = delta;
      bestCorner = c;
    }
  }

  // If point-to-point route and Finish is closer than the next corner (or no more corners)
  if (!analysis.isLoop) {
    const distToFinish = Math.max(0, total - currentDistM);
    if (!bestCorner || distToFinish < bestDelta) {
      if (distToFinish < 750) {
        return {
          kind: 'finish',
          turnSign: 0,
          distanceM: Math.round(distToFinish),
          angleDeg: 0,
          isBrakingZone: false,
          label: 'Finish Ahead',
        };
      }
      return {
        kind: 'straight',
        turnSign: 0,
        distanceM: Math.round(distToFinish),
        angleDeg: 0,
        isBrakingZone: false,
        label: 'Straightaway',
      };
    }
  }

  if (bestCorner && bestDelta < 950) {
    const d = Math.max(0, Math.round(bestDelta));
    // Screen-space (u right, v down): signedRad > 0 rotates clockwise = RIGHT turn; < 0 = LEFT turn!
    const dirWord = bestCorner.turnSign > 0 ? 'Right' : 'Left';
    const label =
      bestCorner.kind === 'hairpin'
        ? `Hairpin ${dirWord}`
        : bestCorner.kind === 'chicane'
          ? `Chicane ${dirWord}`
          : `Sharp ${dirWord}`;
    const brakeThreshold = bestCorner.kind === 'hairpin' ? 240 : 185;
    return {
      kind: bestCorner.kind,
      turnSign: bestCorner.turnSign,
      distanceM: d,
      angleDeg: bestCorner.angleDeg,
      isBrakingZone: d <= brakeThreshold,
      label,
    };
  }

  return {
    kind: 'straight',
    turnSign: 0,
    distanceM: bestCorner ? Math.round(bestDelta) : Math.round(Math.max(0, total - currentDistM)),
    angleDeg: 0,
    isBrakingZone: false,
    label: 'Full Throttle Straight',
  };
}

/**
 * Slices a route polyline around `currentDistM` into the already-driven trail behind
 * the vehicle and the upcoming route ahead, preserving exact road vertices so corners
 * stay razor-sharp without self-intersection clutter.
 */
export function sliceRouteAroundDist(
  points: RoutePoint[],
  currentDistM: number,
  isLoop: boolean,
  behindM = 280,
  aheadM = 1200,
): { behind: RoutePoint[]; ahead: RoutePoint[] } {
  if (points.length < 2) return { behind: [], ahead: [] };
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const total = cum[cum.length - 1];
  if (total < 1) return { behind: [], ahead: points.slice() };

  const evalAt = (targetD: number): RoutePoint => {
    let td = targetD;
    if (isLoop) td = ((td % total) + total) % total;
    else td = Math.max(0, Math.min(total, td));
    let lo = 0;
    let hi = cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= td) lo = mid;
      else hi = mid;
    }
    const segLen = cum[hi] - cum[lo];
    const t = segLen > 1e-4 ? (td - cum[lo]) / segLen : 0;
    return {
      x: points[lo].x + (points[hi].x - points[lo].x) * t,
      z: points[lo].z + (points[hi].z - points[lo].z) * t,
    };
  };

  const sampleSpan = (startD: number, endD: number, step = 18): RoutePoint[] => {
    const res: RoutePoint[] = [];
    const span = endD - startD;
    if (span <= 1) return res;
    const steps = Math.max(2, Math.ceil(span / step));
    for (let s = 0; s <= steps; s++) {
      res.push(evalAt(startD + (span * s) / steps));
    }
    return res;
  };

  const bStart = isLoop ? currentDistM - behindM : Math.max(0, currentDistM - behindM);
  const aEnd = isLoop ? currentDistM + aheadM : Math.min(total, currentDistM + aheadM);

  return {
    behind: sampleSpan(bStart, currentDistM, 20),
    ahead: sampleSpan(currentDistM, aEnd, 14),
  };
}
