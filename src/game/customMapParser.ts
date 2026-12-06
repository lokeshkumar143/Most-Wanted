import { uvToWorld, WORLD_SIZE } from './rockportGraph';
import type { RaceEvent, Waypoint } from './types';

export interface CustomMapTrack {
  id: string;
  name: string;
  sourceKind: 'image' | 'route-file';
  imageUrl: string | null;
  points: Array<{ x: number; z: number }>;
  isLoop: boolean;
  sourceSummary: string;
}

export interface CustomTrackProjection {
  closestX: number;
  closestZ: number;
  dist: number;
  dirX: number;
  dirZ: number;
}

export function projectOntoCustomTrack(
  points: Array<{ x: number; z: number }>,
  x: number,
  z: number,
): CustomTrackProjection {
  let bestDistSq = Infinity;
  let closestX = x;
  let closestZ = z;
  let dirX = 0;
  let dirZ = 1;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    const px = a.x + vx * t;
    const pz = a.z + vz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      closestX = px;
      closestZ = pz;
      const len = Math.sqrt(lenSq);
      dirX = vx / len;
      dirZ = vz / len;
    }
  }

  return {
    closestX,
    closestZ,
    dist: Math.sqrt(bestDistSq),
    dirX,
    dirZ,
  };
}

function chaikinSmooth(
  pts: Array<{ x: number; z: number }>,
  isLoop: boolean,
  iterations = 2,
): Array<{ x: number; z: number }> {
  let cur = pts;
  for (let iter = 0; iter < iterations; iter++) {
    if (cur.length < 3) break;
    const next: Array<{ x: number; z: number }> = [];
    if (!isLoop) next.push(cur[0]);
    const count = isLoop ? cur.length - 1 : cur.length - 1;
    for (let i = 0; i < count; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % cur.length];
      next.push({
        x: a.x * 0.75 + b.x * 0.25,
        z: a.z * 0.75 + b.z * 0.25,
      });
      next.push({
        x: a.x * 0.25 + b.x * 0.75,
        z: a.z * 0.25 + b.z * 0.75,
      });
    }
    if (isLoop) {
      if (next.length > 0) next.push({ ...next[0] });
    } else {
      next.push(cur[cur.length - 1]);
    }
    cur = next;
  }
  return cur;
}

function resamplePoints(
  pts: Array<{ x: number; z: number }>,
  stepM = 28,
): Array<{ x: number; z: number }> {
  if (pts.length < 2) return pts.slice();
  const out: Array<{ x: number; z: number }> = [{ ...pts[0] }];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 1e-4) continue;
    let d = stepM - carry;
    while (d <= segLen) {
      const t = d / segLen;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      d += stepM;
    }
    carry = segLen - (d - stepM);
  }
  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  if (Math.hypot(last.x - prev.x, last.z - prev.z) > 6) {
    out.push({ ...last });
  }
  return out;
}

/**
 * Normalizes arbitrary 2D coordinates (GeoJSON lon/lat, GPX lat/lon, pixel coords, or world coords)
 * cleanly into the 10 x 10 km Rockport world box while preserving aspect ratio.
 */
function normalizeRawCoordsToWorld(
  raw: Array<{ x: number; y: number }>,
  flipY: boolean,
): Array<{ x: number; z: number }> {
  if (raw.length < 2) return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  // If already valid Rockport world coords (-5000..5000) with > 400 m span, keep 1-to-1!
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const maxSpan = Math.max(spanX, spanY, 1e-6);

  if (
    !flipY &&
    minX >= -WORLD_SIZE * 0.5 &&
    maxX <= WORLD_SIZE * 0.5 &&
    minY >= -WORLD_SIZE * 0.5 &&
    maxY <= WORLD_SIZE * 0.5 &&
    maxSpan >= 400
  ) {
    return raw.map((p) => ({ x: p.x, z: p.y }));
  }

  // If normalized 0..1 UV coords, map directly to world space
  if (!flipY && minX >= 0 && maxX <= 1 && minY >= 0 && maxY <= 1 && maxSpan > 0.05) {
    return raw.map((p) => uvToWorld(p.x, p.y));
  }

  // Fit comfortably inside 68% of the 10 x 10 km map (6.8 km max span) centered at (0, 0)
  const targetSpan = 5600;
  const scale = targetSpan / maxSpan;
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  return raw.map((p) => ({
    x: (p.x - midX) * scale,
    z: (flipY ? -(p.y - midY) : p.y - midY) * scale,
  }));
}

/**
 * Extracts a clean, ordered racing route from an uploaded map image (PNG/JPG/WEBP/SVG)
 * by detecting neon/saturated route lines first (or high-contrast road lines as fallback),
 * chaining them into a smooth drivable polyline mapped 1-to-1 to image UV space.
 */
async function traceRouteFromImageUrl(
  imageUrl: string,
): Promise<{ points: Array<{ x: number; z: number }>; isLoop: boolean; summary: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load map image'));
    el.src = imageUrl;
  });

  const sampleSize = 160;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);

  const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize).data;

  // Score pixels for vivid route-line colors (cyan, magenta, blue, yellow, red, neon green)
  const satCells: Array<{ gx: number; gy: number; score: number }> = [];
  let sumLum = 0;
  for (let i = 0; i < imgData.length; i += 4) {
    sumLum += imgData[i] * 0.299 + imgData[i + 1] * 0.587 + imgData[i + 2] * 0.114;
  }
  const avgLum = sumLum / (sampleSize * sampleSize);

  // Coarse 40x40 spatial grid for clean skeleton clustering (4px per cell)
  const gridN = 40;
  const cellStep = sampleSize / gridN;
  const satGrid = new Float32Array(gridN * gridN);
  const contrastGrid = new Float32Array(gridN * gridN);

  for (let y = 2; y < sampleSize - 2; y++) {
    for (let x = 2; x < sampleSize - 2; x++) {
      const idx = (y * sampleSize + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3];
      if (a < 80) continue;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;

      const gx = Math.min(gridN - 1, Math.floor(x / cellStep));
      const gy = Math.min(gridN - 1, Math.floor(y / cellStep));
      const gi = gy * gridN + gx;

      // Vivid route line colors (NFS cyan/magenta, GPS blue, yellow, red, lime)
      if (chroma >= 72 && maxC >= 120) {
        satGrid[gi] += chroma / 255;
      }

      // Contrast against map background (bright roads on dark map, dark roads on light map)
      const diff = avgLum < 128 ? Math.max(0, lum - avgLum - 38) : Math.max(0, avgLum - lum - 38);
      if (diff > 0) {
        contrastGrid[gi] += diff / 255;
      }
    }
  }

  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const score = satGrid[gy * gridN + gx];
      if (score >= 1.2) {
        satCells.push({ gx, gy, score });
      }
    }
  }

  let candidateCells = satCells;
  let modeLabel = 'Auto-traced neon/color route';

  if (candidateCells.length < 8) {
    candidateCells = [];
    for (let gy = 1; gy < gridN - 1; gy++) {
      for (let gx = 1; gx < gridN - 1; gx++) {
        const score = contrastGrid[gy * gridN + gx];
        if (score >= 1.1) {
          candidateCells.push({ gx, gy, score });
        }
      }
    }
    modeLabel = 'Auto-traced high-contrast road layout';
  }

  // Fallback: clean sculpted circuit centered on the uploaded map if image is blank/uniform
  if (candidateCells.length < 6) {
    const fallbackUvs: Array<[number, number]> = [
      [0.24, 0.28],
      [0.52, 0.20],
      [0.78, 0.30],
      [0.80, 0.58],
      [0.62, 0.78],
      [0.34, 0.76],
      [0.20, 0.56],
      [0.24, 0.28],
    ];
    const pts = resamplePoints(
      chaikinSmooth(
        fallbackUvs.map(([u, v]) => uvToWorld(u, v)),
        true,
        2,
      ),
      30,
    );
    return {
      points: pts,
      isLoop: true,
      summary: 'Default circuit overlay · Use Trace Route to customize',
    };
  }

  // Keep top ~90 strongest road/route cells so dense filled areas don't create zigzag scribbles
  candidateCells.sort((a, b) => b.score - a.score);
  const picked = candidateCells.slice(0, 96);

  // Convert cell centers to world coordinates
  const nodes = picked.map((c) => uvToWorld((c.gx + 0.5) / gridN, (c.gy + 0.5) / gridN));

  // Order nodes via greedy directional nearest-neighbor chain starting from an extremal endpoint
  let startIdx = 0;
  let minScore = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const s = nodes[i].x + nodes[i].z;
    if (s < minScore) {
      minScore = s;
      startIdx = i;
    }
  }

  const visited = new Uint8Array(nodes.length);
  const chain: Array<{ x: number; z: number }> = [nodes[startIdx]];
  visited[startIdx] = 1;
  let prevDirX = 0;
  let prevDirZ = 0;

  // Max jump threshold between consecutive skeleton points (~1600 m on 10 km grid)
  const maxStep = 1750;
  for (let step = 0; step < nodes.length - 1; step++) {
    const curr = chain[chain.length - 1];
    let bestIdx = -1;
    let bestCost = Infinity;

    for (let j = 0; j < nodes.length; j++) {
      if (visited[j]) continue;
      const dx = nodes[j].x - curr.x;
      const dz = nodes[j].z - curr.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxStep || dist < 180) continue;

      // Slight continuity preference so intersections follow smooth road curves instead of jumping across lanes
      let dirPenalty = 1.0;
      if (prevDirX !== 0 || prevDirZ !== 0) {
        const dot = (dx * prevDirX + dz * prevDirZ) / dist;
        dirPenalty = 1.28 - dot * 0.28;
      }
      const cost = dist * dirPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = j;
      }
    }

    if (bestIdx === -1) break;
    const nextPt = nodes[bestIdx];
    const d = Math.hypot(nextPt.x - curr.x, nextPt.z - curr.z) || 1;
    prevDirX = (nextPt.x - curr.x) / d;
    prevDirZ = (nextPt.z - curr.z) / d;
    visited[bestIdx] = 1;
    chain.push(nextPt);
  }

  if (chain.length < 4) {
    // Angular perimeter fallback around centroid if linear chain broke early
    let cx = 0;
    let cz = 0;
    for (const p of nodes) {
      cx += p.x;
      cz += p.z;
    }
    cx /= nodes.length;
    cz /= nodes.length;
    const sortedByAngle = [...nodes].sort(
      (a, b) => Math.atan2(a.z - cz, a.x - cx) - Math.atan2(b.z - cz, b.x - cx),
    );
    const decimated: Array<{ x: number; z: number }> = [];
    const stride = Math.max(1, Math.floor(sortedByAngle.length / 18));
    for (let i = 0; i < sortedByAngle.length; i += stride) {
      decimated.push(sortedByAngle[i]);
    }
    decimated.push({ ...decimated[0] });
    const pts = resamplePoints(chaikinSmooth(decimated, true, 2), 28);
    return { points: pts, isLoop: true, summary: `${modeLabel} · Closed Circuit` };
  }

  // Decimate noisy micro-steps so turns stay crisp and drivable
  const simplified: Array<{ x: number; z: number }> = [chain[0]];
  for (let i = 1; i < chain.length; i++) {
    const prev = simplified[simplified.length - 1];
    if (Math.hypot(chain[i].x - prev.x, chain[i].z - prev.z) >= 340) {
      simplified.push(chain[i]);
    }
  }
  if (simplified.length < 3) {
    simplified.push(...chain.slice(1));
  }

  const first = simplified[0];
  const last = simplified[simplified.length - 1];
  const isLoop = simplified.length >= 5 && Math.hypot(last.x - first.x, last.z - first.z) < 1650;
  if (isLoop) {
    simplified.push({ ...first });
  }

  const smoothed = chaikinSmooth(simplified, isLoop, 2);
  const resampled = resamplePoints(smoothed, 28);
  return {
    points: resampled,
    isLoop,
    summary: `${modeLabel} · ${isLoop ? 'Circuit' : 'Sprint'}`,
  };
}

function parseRouteTextFile(
  text: string,
  fileName: string,
): { points: Array<{ x: number; z: number }>; isLoop: boolean; summary: string } {
  const lower = fileName.toLowerCase();
  const raw: Array<{ x: number; y: number }> = [];
  let isLatLon = false;

  if (lower.endsWith('.gpx') || text.includes('<trkpt') || text.includes('<rtept')) {
    isLatLon = true;
    const regex = /<(?:trkpt|rtept)[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const lat = parseFloat(m[1]);
      const lon = parseFloat(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        raw.push({ x: lon, y: lat });
      }
    }
  } else if (lower.endsWith('.kml') || text.includes('<coordinates>')) {
    isLatLon = true;
    const blockMatch = text.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (blockMatch) {
      const tokens = blockMatch[1].trim().split(/\s+/);
      for (const tok of tokens) {
        const parts = tok.split(',');
        const lon = parseFloat(parts[0]);
        const lat = parseFloat(parts[1]);
        if (Number.isFinite(lon) && Number.isFinite(lat)) {
          raw.push({ x: lon, y: lat });
        }
      }
    }
  } else {
    // Try JSON / GeoJSON
    try {
      const parsed = JSON.parse(text) as unknown;
      const collectCoords = (node: unknown) => {
        if (!node) return;
        if (Array.isArray(node)) {
          if (
            node.length >= 2 &&
            typeof node[0] === 'number' &&
            typeof node[1] === 'number' &&
            Number.isFinite(node[0]) &&
            Number.isFinite(node[1])
          ) {
            raw.push({ x: node[0], y: node[1] });
            return;
          }
          for (const item of node) collectCoords(item);
          return;
        }
        if (typeof node === 'object') {
          const obj = node as Record<string, unknown>;
          if (typeof obj.x === 'number' && typeof obj.z === 'number') {
            raw.push({ x: obj.x, y: obj.z });
            return;
          }
          if (typeof obj.x === 'number' && typeof obj.y === 'number') {
            raw.push({ x: obj.x, y: obj.y });
            return;
          }
          if (typeof obj.u === 'number' && typeof obj.v === 'number') {
            raw.push({ x: obj.u, y: obj.v });
            return;
          }
          if (typeof obj.lat === 'number' && (typeof obj.lng === 'number' || typeof obj.lon === 'number')) {
            isLatLon = true;
            const lon = (typeof obj.lng === 'number' ? obj.lng : obj.lon) as number;
            raw.push({ x: lon, y: obj.lat });
            return;
          }
          if (obj.type === 'LineString' || obj.type === 'MultiLineString' || obj.type === 'Polygon') {
            isLatLon = true;
          }
          if (obj.coordinates) collectCoords(obj.coordinates);
          if (obj.geometry) collectCoords(obj.geometry);
          if (obj.features) collectCoords(obj.features);
          if (obj.points) collectCoords(obj.points);
          if (obj.route) collectCoords(obj.route);
          if (obj.waypoints) collectCoords(obj.waypoints);
        }
      };
      collectCoords(parsed);
    } catch {
      // Fallback: plain text "x,y" pairs per line
      for (const line of text.split(/\r?\n/)) {
        const nums = line.match(/-?\d+(?:\.\d+)?/g);
        if (nums && nums.length >= 2) {
          raw.push({ x: parseFloat(nums[0]), y: parseFloat(nums[1]) });
        }
      }
    }
  }

  if (raw.length < 2) {
    throw new Error('Could not find valid route coordinates in the uploaded file.');
  }

  const worldPts = normalizeRawCoordsToWorld(raw, isLatLon);
  const first = worldPts[0];
  const last = worldPts[worldPts.length - 1];
  const isLoop = worldPts.length >= 4 && Math.hypot(last.x - first.x, last.z - first.z) < 420;
  const closedPts = isLoop && Math.hypot(last.x - first.x, last.z - first.z) > 10
    ? [...worldPts, { ...first }]
    : worldPts;
  const smoothed = chaikinSmooth(closedPts, isLoop, 1);
  const resampled = resamplePoints(smoothed, 28);

  return {
    points: resampled,
    isLoop,
    summary: `Imported ${raw.length} route points · ${isLoop ? 'Circuit' : 'Sprint'}`,
  };
}

export async function parseUploadedMapFile(file: File): Promise<CustomMapTrack> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name);

  if (isImage) {
    const imageUrl = URL.createObjectURL(file);
    const traced = await traceRouteFromImageUrl(imageUrl);
    return {
      id: `custom_${Date.now()}`,
      name: file.name.replace(/\.[^/.]+$/, ''),
      sourceKind: 'image',
      imageUrl,
      points: traced.points,
      isLoop: traced.isLoop,
      sourceSummary: traced.summary,
    };
  }

  const text = await file.text();
  const parsed = parseRouteTextFile(text, file.name);
  return {
    id: `custom_${Date.now()}`,
    name: file.name.replace(/\.[^/.]+$/, ''),
    sourceKind: 'route-file',
    imageUrl: null,
    points: parsed.points,
    isLoop: parsed.isLoop,
    sourceSummary: parsed.summary,
  };
}

export function buildCustomTrackFromUserPoints(
  worldPoints: Array<{ x: number; z: number }>,
  baseTrack: CustomMapTrack | null,
  isLoop: boolean,
): CustomMapTrack {
  const closed =
    isLoop && worldPoints.length >= 3
      ? [...worldPoints, { ...worldPoints[0] }]
      : worldPoints.slice();
  const smoothed = chaikinSmooth(closed, isLoop, 2);
  const resampled = resamplePoints(smoothed, 26);

  return {
    id: `traced_${Date.now()}`,
    name: baseTrack?.name || 'Custom Traced Track',
    sourceKind: baseTrack?.sourceKind || 'image',
    imageUrl: baseTrack?.imageUrl ?? null,
    points: resampled,
    isLoop,
    sourceSummary: `Custom traced (${worldPoints.length} pins · ${isLoop ? 'Circuit' : 'Sprint'})`,
  };
}

export function buildRaceEventFromCustomTrack(track: CustomMapTrack): RaceEvent {
  const pts = track.points;
  const wpCount = Math.min(10, Math.max(4, Math.floor(pts.length / 12)));
  const waypoints: Waypoint[] = [];
  for (let i = 0; i < wpCount; i++) {
    const idx = Math.min(pts.length - 1, Math.floor((i / wpCount) * pts.length));
    waypoints.push({ x: pts[idx].x, z: pts[idx].z });
  }
  if (!track.isLoop && pts.length > 1) {
    const last = pts[pts.length - 1];
    waypoints.push({ x: last.x, z: last.z });
  }

  return {
    id: `custom_race_${track.id}`,
    name: track.name || 'Custom Route Race',
    type: track.isLoop ? 'circuit' : 'sprint',
    district: 'rosewood',
    unlockRank: 15,
    laps: track.isLoop ? 2 : 1,
    cashReward: 12000,
    bountyReward: 8500,
    opponentsCount: 3,
    aiDifficulty: 0.78,
    waypoints,
    routePoints: pts,
  };
}
