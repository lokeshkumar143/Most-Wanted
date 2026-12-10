import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Minus, Pause, Play, Plus } from 'lucide-react';
import {
  getFairhavenCartographyData,
  resolveMapThemePalette,
} from '../game/fairhavenMapCartography';
import { computeRouteMarkerLayout } from '../game/mapMarkerLayout';
import { FAIRHAVEN_POLICE_STATIONS } from '../game/policeStations';
import { METRO_RAIL_LINES } from '../game/railwaySystem';
import {
  EDGE_POLYLINES,
  extractOrderedRouteStreets,
  getStreetNameForEdge,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  ROCKPORT_NODES,
  WORLD_SIZE,
} from '../game/rockportGraph';
import {
  analyzeRouteGeometry,
  type RoutePoint,
  type RouteTrackAnalysis,
} from '../game/routeAnalysis';
import type { RaceEvent } from '../game/types';

const WORLD_HALF = WORLD_SIZE * 0.5;

export interface RivalRouteMapCanvasProps {
  event: RaceEvent;
  /** Optional accent label shown in top-left of map frame */
  rivalLabel?: string;
}

function samplePointAlongPolyline(
  pts: ReadonlyArray<RoutePoint>,
  targetDistM: number,
  isLoop: boolean,
): { x: number; z: number; dirX: number; dirZ: number } {
  if (pts.length === 0) return { x: 0, z: 0, dirX: 1, dirZ: 0 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, dirX: 1, dirZ: 0 };

  const count = isLoop ? pts.length : pts.length - 1;
  let accum = 0;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-4) continue;
    if (accum + segLen >= targetDistM || i === count - 1) {
      const t = Math.max(0, Math.min(1, (targetDistM - accum) / segLen));
      return {
        x: a.x + dx * t,
        z: a.z + dz * t,
        dirX: dx / segLen,
        dirZ: dz / segLen,
      };
    }
    accum += segLen;
  }

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const dx = last.x - prev.x;
  const dz = last.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: last.x, z: last.z, dirX: dx / len, dirZ: dz / len };
}

export function getEventRouteTelemetry(ev: RaceEvent): {
  routePoints: RoutePoint[];
  analysis: RouteTrackAnalysis;
  isLoop: boolean;
  lapLengthKm: number;
  totalRaceDistanceKm: number;
  directOrSpanKm: number;
  orderedStreets: ReturnType<typeof extractOrderedRouteStreets>;
} {
  const pts: RoutePoint[] =
    ev.routePoints && ev.routePoints.length >= 2 ? ev.routePoints : ev.waypoints;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const isLoop =
    ev.type === 'circuit' ||
    ev.type === 'knockout' ||
    (ev.laps > 1 &&
      Boolean(first && last && Math.hypot(last.x - first.x, last.z - first.z) < 95));

  const analysis = analyzeRouteGeometry(pts, { isLoop, waypoints: ev.waypoints });
  const lapLengthKm = analysis.totalLengthM / 1000;
  const laps = Math.max(1, ev.laps || 1);
  const totalRaceDistanceKm = isLoop ? lapLengthKm * laps : lapLengthKm;
  const directOrSpanKm = (isLoop ? analysis.maxSpanM : analysis.directDistanceM) / 1000;
  const orderedStreets = extractOrderedRouteStreets(pts);

  return {
    routePoints: pts,
    analysis,
    isLoop,
    lapLengthKm,
    totalRaceDistanceKm,
    directOrSpanKm,
    orderedStreets,
  };
}

export const RivalRouteMapCanvas: React.FC<RivalRouteMapCanvasProps> = ({
  event,
  rivalLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [camZoom, setCamZoom] = useState(1.4);
  const [camCenter, setCamCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [playingPreview, setPlayingPreview] = useState(true);
  const [hoverStreet, setHoverStreet] = useState<string | null>(null);

  const previewDistRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origCx: number;
    origCz: number;
  }>({ active: false, startX: 0, startY: 0, origCx: 0, origCz: 0 });

  const cartography = useMemo(() => getFairhavenCartographyData(), []);
  const palette = useMemo(() => resolveMapThemePalette('night', 22), []);

  const telemetry = useMemo(() => getEventRouteTelemetry(event), [event]);
  const { routePoints, analysis, isLoop, orderedStreets } = telemetry;

  const fitRoute = useCallback(() => {
    if (!routePoints || routePoints.length < 2) {
      setCamCenter({ x: 0, z: 0 });
      setCamZoom(1.0);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < routePoints.length; i++) {
      const p = routePoints[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const spanX = Math.max(700, maxX - minX);
    const spanZ = Math.max(700, maxZ - minZ);
    const rect = containerRef.current?.getBoundingClientRect();
    const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1.35;
    const effSpanX = spanX / Math.max(0.85, aspect);
    const fitSpan = Math.max(effSpanX, spanZ) * 1.36;
    const targetZoom = Math.max(0.95, Math.min(4.2, (WORLD_SIZE * 0.92) / fitSpan));
    setCamCenter({ x: cx, z: cz });
    setCamZoom(targetZoom);
  }, [routePoints]);

  // Auto-fit route & reset preview arrow whenever the selected race changes
  useEffect(() => {
    previewDistRef.current = 0;
    fitRoute();
  }, [event.id, fitRoute]);

  const computeTransform = useCallback(
    (w: number, h: number) => {
      const baseScale = (Math.min(w, h) * 0.92) / WORLD_SIZE;
      const pxPerMeter = baseScale * camZoom;
      const screenOf = (wx: number, wz: number) => ({
        sx: w * 0.5 + (wx - camCenter.x) * pxPerMeter,
        sy: h * 0.5 + (wz - camCenter.z) * pxPerMeter,
        scale: 1,
        visible: true,
      });
      const worldOf = (sx: number, sy: number) => ({
        x: camCenter.x + (sx - w * 0.5) / pxPerMeter,
        z: camCenter.z + (sy - h * 0.5) / pxPerMeter,
      });
      return { pxPerMeter, screenOf, worldOf };
    },
    [camCenter, camZoom],
  );

  // Main Tactical Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));

      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      const { pxPerMeter, screenOf } = computeTransform(w, h);
      const widthPx = (meters: number, minPx: number) => Math.max(minPx, meters * pxPerMeter);

      const tracePoly = (pts: ReadonlyArray<{ x: number; z: number }>, close = false): boolean => {
        if (pts.length < 2) return false;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const sp = screenOf(pts[i].x, pts[i].z);
          if (i === 0) ctx.moveTo(sp.sx, sp.sy);
          else ctx.lineTo(sp.sx, sp.sy);
        }
        if (close) ctx.closePath();
        return true;
      };

      // 1. Deep Ocean Navy Background + Framed 10x10 km Fairhaven World Bounds
      ctx.fillStyle = palette.oceanBg;
      ctx.fillRect(0, 0, w, h);

      const tl = screenOf(-WORLD_HALF, -WORLD_HALF);
      const br = screenOf(WORLD_HALF, WORLD_HALF);
      const frameW = br.sx - tl.sx;
      const frameH = br.sy - tl.sy;

      // Clip interior cartography neatly inside Fairhaven's 10x10 km frame
      ctx.save();
      ctx.beginPath();
      ctx.rect(tl.sx, tl.sy, frameW, frameH);
      ctx.clip();

      ctx.fillStyle = palette.waterDeep;
      ctx.fillRect(tl.sx, tl.sy, frameW, frameH);

      // Coastline & Landmass Polygon
      if (tracePoly(cartography.coastPolygon, true)) {
        ctx.fillStyle = palette.landBase;
        ctx.fill();
        ctx.strokeStyle = palette.waterShoreline;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Subtle Topographic Contours & Tactical Grid
      ctx.strokeStyle = palette.gridLine;
      ctx.lineWidth = 1;
      for (let gx = -WORLD_HALF; gx <= WORLD_HALF; gx += 1250) {
        const a = screenOf(gx, -WORLD_HALF);
        const b = screenOf(gx, WORLD_HALF);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      for (let gz = -WORLD_HALF; gz <= WORLD_HALF; gz += 1250) {
        const a = screenOf(-WORLD_HALF, gz);
        const b = screenOf(WORLD_HALF, gz);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }

      for (const c of cartography.contours) {
        if (tracePoly(c.points, true)) {
          ctx.strokeStyle = c.major ? palette.contourMajor : palette.contourMinor;
          ctx.lineWidth = c.major ? 1.1 : 0.7;
          ctx.stroke();
        }
      }

      // 2. Fairhaven River Band & Camden Harbor Inlet
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (tracePoly(cartography.riverPoints, false)) {
        ctx.strokeStyle = palette.waterShoreline;
        ctx.lineWidth = widthPx(335, 6);
        ctx.stroke();
        ctx.strokeStyle = palette.riverCore;
        ctx.lineWidth = widthPx(305, 5);
        ctx.stroke();
      }
      // Harbor inlet basin
      const hc = screenOf(cartography.harborCenter.x, cartography.harborCenter.z);
      ctx.save();
      ctx.translate(hc.sx, hc.sy);
      ctx.rotate(-0.16);
      ctx.fillStyle = palette.waterMid;
      ctx.strokeStyle = palette.waterShoreline;
      ctx.lineWidth = 1.1;
      const hw = 780 * pxPerMeter;
      const hd = 1920 * pxPerMeter;
      ctx.fillRect(-hw * 0.5, -hd * 0.5, hw, hd);
      ctx.strokeRect(-hw * 0.5, -hd * 0.5, hw, hd);
      ctx.restore();
      ctx.restore();

      // 3. Green Park & Hillside Patches
      for (const pk of cartography.parks) {
        if (tracePoly(pk.points, true)) {
          ctx.fillStyle = palette.parkFill;
          ctx.fill();
          ctx.strokeStyle = palette.parkBorder;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      }

      // 4. City Blocks & Building Footprints
      for (const b of cartography.buildings) {
        const sp = screenOf(b.x, b.z);
        const bw = b.w * pxPerMeter;
        const bd = b.d * pxPerMeter;
        if (bw < 1.2 && bd < 1.2) continue;
        if (sp.sx < -bw - 14 || sp.sx > w + bw + 14 || sp.sy < -bd - 14 || sp.sy > h + bd + 14) {
          continue;
        }
        ctx.save();
        ctx.translate(sp.sx, sp.sy);
        if (b.rot) ctx.rotate(b.rot);
        ctx.fillStyle = palette.buildingShadow;
        ctx.fillRect(-bw * 0.5 + 1.5, -bd * 0.5 + 1.5, bw, bd);
        ctx.fillStyle =
          b.kind === 'skyscraper'
            ? palette.towerRoof
            : b.kind === 'warehouse'
              ? palette.warehouseRoof
              : b.kind === 'civic'
                ? palette.civicRoof
                : palette.residentialRoof;
        ctx.fillRect(-bw * 0.5, -bd * 0.5, bw, bd);
        ctx.strokeStyle = b.kind === 'skyscraper' ? palette.towerRim : palette.civicRim;
        ctx.lineWidth = 0.5;
        ctx.strokeRect(-bw * 0.5, -bd * 0.5, bw, bd);
        ctx.restore();
      }

      // 5. Road Network (Streets -> Tunnels/Shortcuts -> Bridges -> Highways -> Closed Escape Bridge -> Metro Rail)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 5A. Regular Streets
      for (const e of EDGE_POLYLINES) {
        if (e.isHighway || e.isBridge || e.isTunnel || e.isShortcut || e.isEscapeBridge) continue;
        if (tracePoly(e.points)) {
          ctx.strokeStyle = palette.localCasing;
          ctx.lineWidth = widthPx(32, 3.0);
          ctx.stroke();
          ctx.strokeStyle = palette.avenueDeck;
          ctx.lineWidth = widthPx(22, 1.8);
          ctx.stroke();
        }
      }

      // 5B. Tunnels & Shortcuts (dashed)
      for (const e of EDGE_POLYLINES) {
        if (!e.isTunnel && !e.isShortcut) continue;
        if (tracePoly(e.points)) {
          ctx.strokeStyle = e.isShortcut ? palette.shortcutDeck : palette.tunnelDash;
          ctx.lineWidth = widthPx(20, 1.8);
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 5C. Bridges (blue deck)
      for (const e of EDGE_POLYLINES) {
        if (!e.isBridge || e.isEscapeBridge) continue;
        if (tracePoly(e.points)) {
          ctx.strokeStyle = palette.bridgeShadow;
          ctx.lineWidth = widthPx(44, 4.4);
          ctx.stroke();
          ctx.strokeStyle = palette.bridgeDeck;
          ctx.lineWidth = widthPx(30, 2.8);
          ctx.stroke();
          ctx.strokeStyle = palette.bridgeTruss;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      // 5D. Highways (orange with dark casing + pale centerline)
      for (const e of EDGE_POLYLINES) {
        if (!e.isHighway || e.isEscapeBridge || e.isBridge) continue;
        if (tracePoly(e.points)) {
          ctx.strokeStyle = palette.highwayCasing;
          ctx.lineWidth = widthPx(50, 5.2);
          ctx.stroke();
          ctx.strokeStyle = palette.highwayDeck;
          ctx.lineWidth = widthPx(36, 3.4);
          ctx.stroke();
          ctx.strokeStyle = palette.highwayHighlight;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      }

      // 5E. Closed Escape Bridge (red dashed + red end circle)
      for (const e of EDGE_POLYLINES) {
        if (!e.isEscapeBridge) continue;
        if (tracePoly(e.points)) {
          ctx.strokeStyle = '#E62E2D';
          ctx.lineWidth = widthPx(26, 2.4);
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      const escEnd = NODE_BY_ID.old_bridge_end;
      if (escEnd) {
        const ep = screenOf(escEnd.x, escEnd.z);
        ctx.beginPath();
        ctx.arc(ep.sx, ep.sy, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#090D16';
        ctx.fill();
        ctx.strokeStyle = '#E62E2D';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // 5F. Fairhaven Metro Rail Loops (light dashed)
      ctx.lineCap = 'butt';
      for (const line of METRO_RAIL_LINES) {
        if (line.points.length < 2) continue;
        if (tracePoly(line.points, true)) {
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.34)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();

      // Subtle FAIRHAVEN BAY label inside clipped frame
      const bayPt = screenOf(3700, 3600);
      if (bayPt.sx > 30 && bayPt.sx < w - 30 && bayPt.sy > 30 && bayPt.sy < h - 30) {
        ctx.save();
        ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = 'rgba(125, 211, 252, 0.5)';
        ctx.textAlign = 'center';
        ctx.fillText('FAIRHAVEN BAY', bayPt.sx, bayPt.sy);
        ctx.restore();
      }

      ctx.restore(); // End world-frame clip

      // World-frame crisp tactical outline
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.28)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(tl.sx, tl.sy, frameW, frameH);

      // 6. Selected Race Full Route — White-Cyan Glow + Directional Chevrons + Pink Braking Zones
      if (routePoints.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer neon cyan halo + bright cyan ribbon + crisp white core
        if (tracePoly(routePoints, isLoop)) {
          ctx.strokeStyle = palette.routeGlow;
          ctx.lineWidth = widthPx(88, 12.0);
          ctx.stroke();

          ctx.strokeStyle = palette.routeColor;
          ctx.lineWidth = widthPx(46, 5.4);
          ctx.stroke();

          ctx.strokeStyle = palette.routeCore;
          ctx.lineWidth = widthPx(20, 2.4);
          ctx.stroke();
        }

        // Vivid pink braking zones immediately before each sharp corner
        for (const corner of analysis.corners) {
          if (corner.brakingSegment.length < 2) continue;
          if (tracePoly(corner.brakingSegment, false)) {
            ctx.strokeStyle = palette.brakingGlow;
            ctx.lineWidth = widthPx(72, 9.0);
            ctx.stroke();
            ctx.strokeStyle = palette.brakingStroke;
            ctx.lineWidth = widthPx(34, 4.0);
            ctx.stroke();
          }
        }

        // Directional chevrons along the full route
        const stepM = Math.max(260, analysis.totalLengthM / 18);
        for (let d = stepM * 0.5; d < analysis.totalLengthM - 120; d += stepM) {
          const s = samplePointAlongPolyline(routePoints, d, isLoop);
          const sp = screenOf(s.x, s.z);
          if (sp.sx < -20 || sp.sx > w + 20 || sp.sy < -20 || sp.sy > h + 20) continue;
          const spNext = screenOf(s.x + s.dirX * 20, s.z + s.dirZ * 20);
          const ang = Math.atan2(spNext.sy - sp.sy, spNext.sx - sp.sx);
          ctx.save();
          ctx.translate(sp.sx, sp.sy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-4, -3.6);
          ctx.lineTo(3.6, 0);
          ctx.lineTo(-4, 3.6);
          ctx.strokeStyle = '#07131E';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();

        // Animated preview racer arrow tracing the full route
        if (playingPreview && analysis.totalLengthM > 10) {
          const speedMps = Math.max(380, analysis.totalLengthM / 9.5);
          previewDistRef.current = (previewDistRef.current + dt * speedMps) % analysis.totalLengthM;
        }
        if (analysis.totalLengthM > 10) {
          const pv = samplePointAlongPolyline(routePoints, previewDistRef.current, isLoop);
          const pp = screenOf(pv.x, pv.z);
          const pNext = screenOf(pv.x + pv.dirX * 25, pv.z + pv.dirZ * 25);
          const ang = Math.atan2(pNext.sy - pp.sy, pNext.sx - pp.sx);

          ctx.save();
          ctx.translate(pp.sx, pp.sy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 242, 255, 0.25)';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(7.5, 0);
          ctx.lineTo(-5.5, -5.0);
          ctx.lineTo(-2.8, 0);
          ctx.lineTo(-5.5, 5.0);
          ctx.closePath();
          ctx.fillStyle = '#38F2FF';
          ctx.strokeStyle = '#06101C';
          ctx.lineWidth = 1.5;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Priority 1–3 Route Marker Collision Layout (Zero Overlap Guaranteed)
      const routeLayout = computeRouteMarkerLayout({
        analysis,
        project: screenOf,
        viewport: { w, h },
        showCheckpoints: true,
        showCornerMarkers: true,
      });

      // Major route street names (placed via the same collision registry so they never touch badges)
      ctx.save();
      ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const st of orderedStreets) {
        if (st.lengthM < 280) continue;
        const sp = screenOf(st.centerX, st.centerZ);
        if (sp.sx < 44 || sp.sx > w - 44 || sp.sy < 44 || sp.sy > h - 44) continue;
        const tw = ctx.measureText(st.streetName).width;
        const placed = routeLayout.registry.tryPlaceWithNormalNudge(
          sp.sx,
          sp.sy - 14,
          tw * 0.5 + 6,
          8,
          0,
          -1,
          { w, h },
          [0, -14, 28],
          3,
          false,
        );
        if (!placed) continue;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(7, 11, 20, 0.92)';
        ctx.strokeText(st.streetName, placed.sx, placed.sy);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
        ctx.fillText(st.streetName, placed.sx, placed.sy);
      }
      ctx.restore();

      // Fairhaven Police Station Shield Pins (rendered beneath route badges if visible)
      for (const pd of FAIRHAVEN_POLICE_STATIONS) {
        const sp = screenOf(pd.x, pd.z);
        if (sp.sx < 22 || sp.sx > w - 22 || sp.sy < 22 || sp.sy > h - 22) continue;
        ctx.save();
        ctx.translate(sp.sx, sp.sy);
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(7, -5.5);
        ctx.lineTo(6.2, 1.5);
        ctx.quadraticCurveTo(4.8, 6.2, 0, 8.8);
        ctx.quadraticCurveTo(-4.8, 6.2, -6.2, 1.5);
        ctx.lineTo(-7, -5.5);
        ctx.closePath();
        ctx.fillStyle = '#0B2354';
        ctx.fill();
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 6.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PD', 0, 1);
        ctx.restore();
      }

      // 8. Checkpoints 1..N
      for (const placedCp of routeLayout.checkpoints) {
        ctx.save();
        if (placedCp.nudged) {
          ctx.beginPath();
          ctx.moveTo(placedCp.anchorSx, placedCp.anchorSy);
          ctx.lineTo(placedCp.sx, placedCp.sy);
          ctx.strokeStyle = 'rgba(56, 242, 255, 0.55)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(placedCp.sx, placedCp.sy, 8.8, 0, Math.PI * 2);
        ctx.fillStyle = '#0B1324';
        ctx.strokeStyle = '#38F2FF';
        ctx.lineWidth = 2.0;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(placedCp.cp.index), placedCp.sx, placedCp.sy + 0.5);
        ctx.restore();
      }

      // Corner Badges (HP / S / 90°)
      for (const placedCorner of routeLayout.corners) {
        ctx.save();
        if (placedCorner.nudged) {
          ctx.beginPath();
          ctx.moveTo(placedCorner.anchorSx, placedCorner.anchorSy);
          ctx.lineTo(placedCorner.sx, placedCorner.sy);
          ctx.strokeStyle =
            placedCorner.corner.kind === 'hairpin'
              ? 'rgba(230, 46, 45, 0.6)'
              : 'rgba(245, 158, 11, 0.6)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(placedCorner.sx, placedCorner.sy, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(24, 9, 14, 0.95)';
        ctx.strokeStyle = placedCorner.corner.kind === 'hairpin' ? '#E62E2D' : '#F59E0B';
        ctx.lineWidth = 1.7;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF2F2';
        ctx.font = '800 7px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(placedCorner.badge, placedCorner.sx, placedCorner.sy + 0.5);
        ctx.restore();
      }

      // START & FINISH Gate Badges
      const drawGate = (sx: number, sy: number, label: 'START' | 'FINISH', kind: 'start' | 'finish') => {
        const bw = kind === 'start' ? 66 : 72;
        const bh = 22;
        const accent = kind === 'start' ? '#10B981' : '#E62E2D';
        const bg = kind === 'start' ? 'rgba(6, 38, 28, 0.96)' : 'rgba(42, 9, 14, 0.96)';
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(sx - bw * 0.5, sy - bh * 0.5, bw, bh, 4);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Checkered flag pip
        const fx = sx - bw * 0.5 + 7;
        const fy = sy - 4;
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 3; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#0B0C0E';
            ctx.fillRect(fx + c * 3, fy + r * 3.5, 3, 3.5);
          }
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, fx + 13, sy + 0.5);
        ctx.restore();
      };

      if (routeLayout.startBadge) {
        drawGate(routeLayout.startBadge.sx, routeLayout.startBadge.sy, 'START', 'start');
      }
      if (routeLayout.finishBadge) {
        drawGate(routeLayout.finishBadge.sx, routeLayout.finishBadge.sy, 'FINISH', 'finish');
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analysis, cartography, computeTransform, isLoop, orderedStreets, palette, playingPreview, routePoints]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origCx: camCenter.x,
      origCz: camCenter.z,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { pxPerMeter, worldOf } = computeTransform(rect.width, rect.height);

    if (dragRef.current.active) {
      const dx = (e.clientX - dragRef.current.startX) / pxPerMeter;
      const dz = (e.clientY - dragRef.current.startY) / pxPerMeter;
      setCamCenter({
        x: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, dragRef.current.origCx - dx)),
        z: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, dragRef.current.origCz - dz)),
      });
      return;
    }

    const wp = worldOf(sx, sy);
    const pr = projectOntoRoadNetwork(wp.x, wp.z, false);
    if (pr.edgeId && pr.dist < 180) {
      setHoverStreet(getStreetNameForEdge(pr.edgeId));
    } else {
      setHoverStreet(null);
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setCamZoom((z) => Math.max(0.85, Math.min(4.8, z * factor)));
  };

  const streetSummary = orderedStreets.map((s) => s.streetName).join(' → ');

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-[260px] w-full overflow-hidden bg-[#080E1B] border border-white/10"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoverStreet(null);
        }}
        onWheel={handleWheel}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* Top-Left Live Tactical Map Context */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1.5 bg-[#080E1B]/90 border border-white/12 text-[10px] font-mono-num uppercase tracking-[0.14em] text-[#CBD5E1]">
        <span className="text-[#38F2FF] font-bold">FAIRHAVEN ROUTE MAP</span>
        {rivalLabel && (
          <>
            <span className="text-white/20">·</span>
            <span className="text-[#F4F5F7]">{rivalLabel}</span>
          </>
        )}
      </div>

      {/* Top-Right Compact Zoom / Fit / Preview Controls */}
      <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#080E1B]/92 border border-white/15 p-1">
        <button
          type="button"
          onClick={() => setPlayingPreview((p) => !p)}
          title={playingPreview ? 'Pause Route Preview' : 'Play Route Preview'}
          className="px-2 py-1 text-[10px] font-mono-num uppercase text-[#38F2FF] hover:bg-white/10 flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          {playingPreview ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{playingPreview ? 'Pause' : 'Play'}</span>
        </button>
        <div className="w-px h-4 bg-white/10" />
        <button
          type="button"
          onClick={() => setCamZoom((z) => Math.min(4.8, z * 1.25))}
          aria-label="Zoom In"
          className="p-1 text-[#CBD5E1] hover:text-[#38F2FF] hover:bg-white/10 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setCamZoom((z) => Math.max(0.85, z / 1.25))}
          aria-label="Zoom Out"
          className="p-1 text-[#CBD5E1] hover:text-[#38F2FF] hover:bg-white/10 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={fitRoute}
          className="px-2 py-1 text-[10px] font-mono-num font-bold uppercase text-[#38F2FF] hover:bg-white/10 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          title="Fit Full Route"
        >
          <Crosshair className="w-3 h-3" />
          <span>Fit</span>
        </button>
      </div>

      {/* Bottom Ordered Street Path Strip */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 px-3 py-1.5 bg-[#080E1B]/92 border border-white/12 flex items-center justify-between gap-3 text-[10px] font-mono-num">
        <span className="text-[#CBD5E1] truncate">
          {hoverStreet ? (
            <>
              <span className="text-[#F59E0B] uppercase mr-1.5">Street:</span>
              {hoverStreet}
            </>
          ) : (
            <>
              <span className="text-[#38F2FF] uppercase mr-1.5">Full Route:</span>
              {streetSummary || 'Fairhaven City Circuit'}
            </>
          )}
        </span>
        <span className="text-[#8A909E] shrink-0 tabular-nums">
          {isLoop ? 'CLOSED LOOP' : 'POINT-TO-POINT'} · {ROCKPORT_NODES.length > 0 ? '10×10 KM' : ''}
        </span>
      </div>
    </div>
  );
};
