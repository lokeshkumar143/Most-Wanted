import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CloudRain,
  Flag,
  Flame,
  Map as MapIcon,
  Moon,
  Orbit,
  Pause,
  Radio,
  ShieldAlert,
  Sun,
  Sunset,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { CAST_PORTRAITS } from '../game/castPortraits';
import type { CustomMapTrack } from '../game/customMapParser';
import {
  EDGE_POLYLINES,
  ROAD_WIDTH,
  ROCKPORT_NODES,
  WORLD_SIZE,
  worldToUv,
} from '../game/rockportGraph';
import { RAILWAY_TRACK_POINTS } from '../game/railwaySystem';

const CLOSED_RAILWAY_TRACK_POINTS =
  RAILWAY_TRACK_POINTS.length >= 2
    ? [...RAILWAY_TRACK_POINTS, RAILWAY_TRACK_POINTS[0]]
    : RAILWAY_TRACK_POINTS;
import {
  analyzeRouteGeometry,
  findUpcomingTurn,
  projectDistAlongRoute,
  sliceRouteAroundDist,
} from '../game/routeAnalysis';
import { getActiveCar } from '../game/career';
import { getCarSpec } from '../game/data';
import type {
  CameraMode,
  CareerState,
  HudSnapshot,
  OpeningMissionProgress,
  WeatherMode,
} from '../game/types';
import { BrandLogo } from './BrandLogo';
import { TurnDirectionIcon } from './TurnDirectionIcon';

interface GameHudProps {
  hud: HudSnapshot;
  career: CareerState;
  muted: boolean;
  customTrack?: CustomMapTrack | null;
  onToggleMute: () => void;
  onCycleCamera?: () => void;
  onSetCameraMode?: (mode: CameraMode) => void;
  onToggleFreeLook?: () => void;
  onSetWeatherMode?: (mode: WeatherMode) => void;
  onOpenPause?: () => void;
  onOpenMap: () => void;
  onUploadMap?: (file: File) => void;
  onOpenSafehouse: (
    tab: 'blacklist' | 'garage' | 'performance' | 'body' | 'dealership' | 'challenges' | 'rapsheet',
  ) => void;
  onOpenBlacklist?: () => void;
  onTriggerPursuit: () => void;
  onInteractPrompt: (prompt: NonNullable<HudSnapshot['nearbyPrompt']>) => void;
  onCancelActivity: () => void;
  onSkipPrologue?: () => void;
  openingMission?: OpeningMissionProgress | null;
  onDismissOpeningMission?: () => void;
}

const CAMERA_TOGGLE_OPTIONS: Array<{ mode: CameraMode; label: string }> = [
  { mode: 'chase', label: 'Chase' },
  { mode: 'hood', label: 'Hood' },
  { mode: 'cinematic', label: 'Cinematic' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

function formatDist(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${meters}m`;
}

function getCardinalHeading(rad: number): string {
  const deg = (((rad * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  return dirs[Math.round(deg / 45) % 8];
}

function ordinalPos(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export function GameHud({
  hud,
  career,
  muted,
  customTrack = null,
  onToggleMute,
  onCycleCamera,
  onSetCameraMode,
  onToggleFreeLook,
  onSetWeatherMode,
  onOpenPause,
  onOpenMap,
  onUploadMap,
  onOpenSafehouse,
  onOpenBlacklist,
  onTriggerPursuit,
  onInteractPrompt,
  onCancelActivity,
  onSkipPrologue,
  openingMission = null,
  onDismissOpeningMission,
}: GameHudProps) {
  const hudUploadInputRef = useRef<HTMLInputElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const customBgImgRef = useRef<HTMLImageElement | null>(null);
  const [speedUnit, setSpeedUnit] = useState<'kmh' | 'mph'>('kmh');
  const [zoneBannerVisible, setZoneBannerVisible] = useState(true);
  const [displayedZone, setDisplayedZone] = useState(hud.currentZoneLabel || hud.districtName);
  const lastZoneRef = useRef<string>('');

  // Smoothly fade in Current Zone Banner whenever entering a new area
  useEffect(() => {
    const nextZone = hud.currentZoneLabel || hud.districtName;
    if (!nextZone || nextZone === lastZoneRef.current) return;
    lastZoneRef.current = nextZone;
    setDisplayedZone(nextZone);
    setZoneBannerVisible(true);
    const timer = window.setTimeout(() => {
      setZoneBannerVisible(false);
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [hud.currentZoneLabel, hud.districtName]);

  useEffect(() => {
    if (!customTrack?.imageUrl) {
      customBgImgRef.current = null;
      return;
    }
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) customBgImgRef.current = img;
    };
    img.src = customTrack.imageUrl;
    return () => {
      alive = false;
    };
  }, [customTrack?.imageUrl]);

  const activeCar =
    career.ownedCars.find((c) => c.instanceId === career.activeCarId) || career.ownedCars[0];
  const displayHeat =
    hud.pursuit.stage !== 'none' ? hud.pursuit.heatLevel : activeCar.heatLevel || 1;

  // --- HYBRID DIGITAL / ANALOG SPEEDOMETER & RPM ARC MATH ---
  const rpmRatio = Math.min(1, Math.max(0, hud.rpm / 8200));

  // --- LIVE CIRCULAR GPS MINIMAP DIMENSIONS ---
  const mapDiameter = 196;
  const canvasW = 248;
  const canvasH = 248;
  const mapCx = canvasW * 0.5;
  const mapCy = canvasH * 0.58;

  const isLoopRoute = customTrack
    ? customTrack.isLoop
    : hud.race
      ? hud.race.type === 'circuit' || hud.race.type === 'knockout'
      : false;

  const routeAnalysis = useMemo(() => {
    if (!hud.activeRoutePoints || hud.activeRoutePoints.length < 2) return null;
    return analyzeRouteGeometry(hud.activeRoutePoints, {
      isLoop: isLoopRoute,
    });
  }, [hud.activeRoutePoints, hud.race?.eventId, isLoopRoute]);

  const distAlongRoute = useMemo(() => {
    if (!hud.activeRoutePoints || hud.activeRoutePoints.length < 2) return 0;
    return projectDistAlongRoute(hud.activeRoutePoints, hud.playerX, hud.playerZ);
  }, [hud.activeRoutePoints, hud.playerX, hud.playerZ]);

  const upcomingTurn = useMemo(() => {
    if (!routeAnalysis || !hud.activeRoutePoints || hud.activeRoutePoints.length < 2) return null;
    return findUpcomingTurn(hud.activeRoutePoints, routeAnalysis, distAlongRoute);
  }, [routeAnalysis, hud.activeRoutePoints, distAlongRoute]);

  const slicedRoute = useMemo(() => {
    if (!hud.activeRoutePoints || hud.activeRoutePoints.length < 2) {
      return { behind: [], ahead: [] };
    }
    return sliceRouteAroundDist(hud.activeRoutePoints, distAlongRoute, isLoopRoute, 220, 1250);
  }, [hud.activeRoutePoints, distAlongRoute, isLoopRoute]);

  // Keep latest HUD & route snapshots in refs so the 60fps Heading-Up GPS minimap glides with zero 30Hz stepping
  const liveMiniStateRef = useRef({
    hud,
    slicedRoute,
    routeAnalysis,
    customTrack,
  });
  liveMiniStateRef.current = { hud, slicedRoute, routeAnalysis, customTrack };

  const miniCamRef = useRef({
    x: hud.playerX,
    z: hud.playerZ,
    heading: hud.playerHeading,
    pixelsPerMeter: 0.31,
    initialized: false,
  });

  // Real-time 60 FPS Heading-Up GPS Minimap render loop with smooth speed-based zoom
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastNow = performance.now();

    const drawMinimapFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const {
        hud: curHud,
        slicedRoute: curSliced,
        routeAnalysis: curAnalysis,
        customTrack: curCustom,
      } = liveMiniStateRef.current;

      const cam = miniCamRef.current;
      const speedNorm = Math.min(1, Math.max(0, curHud.speedKmh / 270));
      // Smooth speed-based zoom: zoomed IN (0.335 px/m) at slow speeds for tight corners,
      // smoothly zoomed OUT (0.148 px/m) at high speeds so upcoming curves appear ~1,000m early!
      const targetPxPerM = 0.335 - speedNorm * 0.187;

      const distJumpSq = (curHud.playerX - cam.x) ** 2 + (curHud.playerZ - cam.z) ** 2;
      if (!cam.initialized || distJumpSq > 140 * 140) {
        cam.x = curHud.playerX;
        cam.z = curHud.playerZ;
        cam.heading = curHud.playerHeading;
        cam.pixelsPerMeter = targetPxPerM;
        cam.initialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-dt * 24);
        const hdgAlpha = 1 - Math.exp(-dt * 22);
        const zoomAlpha = 1 - Math.exp(-dt * 5.2);
        cam.x += (curHud.playerX - cam.x) * posAlpha;
        cam.z += (curHud.playerZ - cam.z) * posAlpha;
        let dh = curHud.playerHeading - cam.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        cam.heading += dh * hdgAlpha;
        cam.pixelsPerMeter += (targetPxPerM - cam.pixelsPerMeter) * zoomAlpha;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(canvasW * dpr);
      const targetH = Math.round(canvasH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Dark Asphalt Base Background
      ctx.fillStyle = '#06090f';
      ctx.fillRect(0, 0, canvasW, canvasH);

      const pixelsPerMeter = cam.pixelsPerMeter;
      const navH = cam.heading;
      const cosH = Math.cos(navH);
      const sinH = Math.sin(navH);

      const toMini = (wx: number, wz: number): [number, number] => {
        const dx = wx - cam.x;
        const dz = wz - cam.z;
        const rx = -(dx * cosH - dz * sinH);
        const rz = -(dx * sinH + dz * cosH);
        return [mapCx + rx * pixelsPerMeter, mapCy + rz * pixelsPerMeter];
      };

      const roadPxWidth = Math.max(6.4, ROAD_WIDTH * pixelsPerMeter);

      // 2. Uploaded Custom Map Image (aligned 1-to-1 in world coordinates) OR Subtle Tactical Grid
      if (curCustom?.imageUrl && customBgImgRef.current) {
        ctx.save();
        ctx.translate(mapCx, mapCy);
        ctx.rotate(navH - Math.PI);
        const imgSize = WORLD_SIZE * pixelsPerMeter;
        const { u, v } = worldToUv(cam.x, cam.z);
        ctx.globalAlpha = 0.72;
        ctx.drawImage(customBgImgRef.current, -u * imgSize, -v * imgSize, imgSize, imgSize);
        ctx.restore();
      } else {
        // Subtle 200 m tactical coordinate grid locked to world space
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
        ctx.lineWidth = 1;
        const gridStep = 200;
        const baseX = Math.floor(cam.x / gridStep) * gridStep;
        const baseZ = Math.floor(cam.z / gridStep) * gridStep;
        for (let gx = baseX - 1600; gx <= baseX + 1600; gx += gridStep) {
          const [x0, y0] = toMini(gx, baseZ - 1600);
          const [x1, y1] = toMini(gx, baseZ + 1600);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        for (let gz = baseZ - 1600; gz <= baseZ + 1600; gz += gridStep) {
          const [x0, y0] = toMini(baseX - 1600, gz);
          const [x1, y1] = toMini(baseX + 1600, gz);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        ctx.restore();
      }

      const strokeWorldPolyline = (
        pts: Array<{ x: number; z: number }>,
        color: string,
        width: number,
        dash?: number[],
      ) => {
        if (pts.length < 2) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (dash) ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = toMini(pts[i].x, pts[i].z);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      };

      // 3. Real 1-to-1 Drivable 3D Road Geometry (True-to-Scale Width, Exact Curves & Intersections)
      if (curCustom && curCustom.points.length >= 2) {
        strokeWorldPolyline(curCustom.points, '#334155', roadPxWidth + 3);
        strokeWorldPolyline(curCustom.points, '#1b2436', roadPxWidth);
        strokeWorldPolyline(curCustom.points, 'rgba(148, 163, 184, 0.34)', 1.15, [5, 6]);
      } else {
        const viewRadSq = 1850 * 1850;
        const visibleEdges = EDGE_POLYLINES.filter((e) => {
          const mid = e.points[Math.floor(e.points.length / 2)];
          const a = e.points[0];
          const b = e.points[e.points.length - 1];
          const dMid = (mid.x - cam.x) ** 2 + (mid.z - cam.z) ** 2;
          const dA = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
          const dB = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2;
          return Math.min(dMid, dA, dB) < viewRadSq;
        });

        for (const e of visibleEdges) {
          const w = e.isShortcut ? roadPxWidth * 0.84 : e.isHighway ? roadPxWidth * 1.16 : roadPxWidth;
          strokeWorldPolyline(
            e.points,
            e.zoneType === 'basement'
              ? 'rgba(52, 211, 153, 0.76)'
              : e.isShortcut
                ? 'rgba(245, 158, 11, 0.78)'
                : e.zoneType === 'industrial'
                  ? 'rgba(251, 146, 60, 0.65)'
                  : e.isEscapeBridge
                    ? 'rgba(255, 0, 127, 0.55)'
                    : e.isBridge
                      ? 'rgba(56, 189, 248, 0.55)'
                      : '#3b4a62',
            w + 2.6,
          );
        }
        for (const e of visibleEdges) {
          const w = e.isShortcut ? roadPxWidth * 0.84 : e.isHighway ? roadPxWidth * 1.16 : roadPxWidth;
          strokeWorldPolyline(
            e.points,
            e.zoneType === 'basement'
              ? '#0b1e24'
              : e.isShortcut
                ? '#291c09'
                : e.isTunnel
                  ? '#101b30'
                  : e.isHighway
                    ? '#233046'
                    : '#1b2435',
            w,
          );
        }
        for (const e of visibleEdges) {
          if (e.zoneType === 'basement') {
            strokeWorldPolyline(e.points, 'rgba(52, 211, 153, 0.92)', 1.9, [5, 4]);
          } else if (e.isShortcut) {
            strokeWorldPolyline(e.points, 'rgba(253, 224, 71, 0.92)', 1.8, [5, 5]);
          } else if (e.isTunnel) {
            strokeWorldPolyline(e.points, 'rgba(56, 189, 248, 0.72)', 1.8, [6, 5]);
          } else {
            strokeWorldPolyline(e.points, 'rgba(148, 163, 184, 0.28)', 1, [6, 7]);
          }
        }

        for (const node of ROCKPORT_NODES) {
          if (node.isEscapeBridge) continue;
          const dSq = (node.x - cam.x) ** 2 + (node.z - cam.z) ** 2;
          if (dSq > viewRadSq) continue;
          const [nx, ny] = toMini(node.x, node.z);
          if (nx < -24 || nx > canvasW + 24 || ny < -24 || ny > canvasH + 24) continue;
          ctx.beginPath();
          ctx.arc(nx, ny, roadPxWidth * 0.56, 0, Math.PI * 2);
          ctx.fillStyle = '#212d42';
          ctx.fill();
          if (node.hasTrafficSignal) {
            ctx.save();
            ctx.translate(nx, ny);
            ctx.fillStyle = '#090d16';
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.78)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.roundRect(-2.4, -5.2, 4.8, 10.4, 1.4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ff2a3c';
            ctx.beginPath();
            ctx.arc(0, -2.9, 1.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffd000';
            ctx.beginPath();
            ctx.arc(0, 0, 1.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#16f56b';
            ctx.beginPath();
            ctx.arc(0, 2.9, 1.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // Subtle nearby street labels on the HUD GPS minimap (collision-checked so map stays clean)
        {
          ctx.save();
          ctx.font = '700 8px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const placedMiniLabels: Array<{ x: number; y: number }> = [];
          const seenMiniStreets = new Set<string>();
          for (const e of visibleEdges) {
            if (e.points.length < 3 || seenMiniStreets.has(e.streetName)) continue;
            const mid = Math.floor(e.points.length / 2);
            const pm = e.points[mid];
            const [mx, my] = toMini(pm.x, pm.z);
            if (mx < 34 || mx > canvasW - 34 || my < 22 || my > canvasH - 22) continue;
            if (placedMiniLabels.some((p) => Math.abs(p.x - mx) < 74 && Math.abs(p.y - my) < 22)) {
              continue;
            }
            const [x0, y0] = toMini(e.points[mid - 1].x, e.points[mid - 1].z);
            const [x1, y1] = toMini(e.points[mid + 1].x, e.points[mid + 1].z);
            let ang = Math.atan2(y1 - y0, x1 - x0);
            if (ang > Math.PI * 0.5) ang -= Math.PI;
            if (ang < -Math.PI * 0.5) ang += Math.PI;
            placedMiniLabels.push({ x: mx, y: my });
            seenMiniStreets.add(e.streetName);
            ctx.save();
            ctx.translate(mx, my);
            ctx.rotate(ang);
            ctx.translate(0, -6);
            ctx.lineWidth = 2.6;
            ctx.strokeStyle = 'rgba(5, 8, 14, 0.92)';
            ctx.strokeText(e.streetName, 0, 0);
            ctx.fillStyle = e.isHighway ? 'rgba(226, 232, 240, 0.78)' : 'rgba(148, 163, 184, 0.72)';
            ctx.fillText(e.streetName, 0, 0);
            ctx.restore();
            if (placedMiniLabels.length >= 6) break;
          }
          ctx.restore();
        }

        // Real 1-to-1 Rockport Railway Loop (sleepers & steel rails matching moving trains!)
        if (CLOSED_RAILWAY_TRACK_POINTS.length >= 2) {
          strokeWorldPolyline(CLOSED_RAILWAY_TRACK_POINTS, 'rgba(15, 23, 42, 0.92)', 4.6);
          strokeWorldPolyline(CLOSED_RAILWAY_TRACK_POINTS, 'rgba(251, 191, 36, 0.75)', 2.0);
          strokeWorldPolyline(CLOSED_RAILWAY_TRACK_POINTS, 'rgba(248, 250, 252, 0.85)', 3.8, [2, 6]);
        }
      }

      // 4. Active Route Path: Dimmed Trail Behind + Blazing Neon Cyan Upcoming Path + Magenta Corners
      const isEscape = !!curHud.race?.isFinalEscape;
      if (curSliced.behind.length >= 2) {
        strokeWorldPolyline(
          curSliced.behind,
          isEscape ? 'rgba(255, 0, 127, 0.3)' : 'rgba(0, 240, 255, 0.28)',
          2.6,
        );
      }
      if (curSliced.ahead.length >= 2) {
        strokeWorldPolyline(
          curSliced.ahead,
          isEscape ? 'rgba(255, 0, 127, 0.35)' : 'rgba(0, 240, 255, 0.34)',
          8.6,
        );
        strokeWorldPolyline(curSliced.ahead, isEscape ? '#ff007f' : '#00f0ff', 3.8);
        strokeWorldPolyline(curSliced.ahead, '#ffffff', 1.3);
      }

      if (curAnalysis) {
        for (const corner of curAnalysis.corners) {
          if (corner.brakingSegment.length >= 2) {
            strokeWorldPolyline(corner.brakingSegment, '#ff007f', 4.4, [5, 3]);
          }
          if (corner.apexSegment.length >= 2) {
            strokeWorldPolyline(
              corner.apexSegment,
              corner.kind === 'chicane' ? '#e879f9' : '#ff007f',
              4.4,
            );
          }
          const [ax, ay] = toMini(corner.x, corner.z);
          if (ax >= -16 && ax <= canvasW + 16 && ay >= -16 && ay <= canvasH + 16) {
            ctx.beginPath();
            ctx.arc(ax, ay, 3.4, 0, Math.PI * 2);
            ctx.fillStyle = '#06090f';
            ctx.fill();
            ctx.strokeStyle = '#ff007f';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            const [ox, oy] = toMini(corner.x + corner.outX * 20, corner.z + corner.outZ * 20);
            const [dxp, dyp] = toMini(corner.x + corner.dirX * 20, corner.z + corner.dirZ * 20);
            const ang = Math.atan2(dyp - ay, dxp - ax);
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.moveTo(4.8, 0);
            ctx.lineTo(-2.6, -3.2);
            ctx.lineTo(-0.6, 0);
            ctx.lineTo(-2.6, 3.2);
            ctx.closePath();
            ctx.fillStyle = '#ff4fa3';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.7;
            ctx.stroke();
            ctx.restore();
          }
        }

        for (const arr of curAnalysis.arrows) {
          const [px, py] = toMini(arr.x, arr.z);
          if (px < -14 || px > canvasW + 14 || py < -14 || py > canvasH + 14) continue;
          const [p2x, p2y] = toMini(
            arr.x + Math.cos(arr.angleRad) * 20,
            arr.z + Math.sin(arr.angleRad) * 20,
          );
          const ang = Math.atan2(p2y - py, p2x - px);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(4.8, 0);
          ctx.lineTo(-2.6, -3.2);
          ctx.lineTo(-0.7, 0);
          ctx.lineTo(-2.6, 3.2);
          ctx.closePath();
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = arr.isCornerExit ? '#ff007f' : '#00f0ff';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }

        if (curAnalysis.startGate) {
          const g = curAnalysis.startGate;
          const [gx, gy] = toMini(g.x, g.z);
          if (gx >= -16 && gx <= canvasW + 16 && gy >= -16 && gy <= canvasH + 16) {
            const [g2x, g2y] = toMini(g.x + g.dirX * 20, g.z + g.dirZ * 20);
            const perp = Math.atan2(g2y - gy, g2x - gx) + Math.PI / 2;
            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(perp);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3.2;
            ctx.setLineDash([2.5, 2.5]);
            ctx.beginPath();
            ctx.moveTo(-7.5, 0);
            ctx.lineTo(7.5, 0);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 5. Live Minimap Entities (Rivals, Cops, Checkpoints, GPS, Accidents, Safehouse)
      for (const m of curHud.minimap) {
        let [mx, my] = toMini(m.x, m.z);
        const clampEdge = m.kind === 'checkpoint' || m.kind === 'gps' || m.kind === 'bridge';
        if (clampEdge) {
          mx = Math.max(54, Math.min(canvasW - 54, mx));
          my = Math.max(44, Math.min(canvasH - 22, my));
        } else if (mx < -14 || mx > canvasW + 14 || my < -14 || my > canvasH + 14) {
          continue;
        }

        const relRad = navH - m.heading;
        if (m.kind === 'cop' || m.kind === 'rhino') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(relRad);
          ctx.beginPath();
          ctx.moveTo(0, m.kind === 'rhino' ? -6.8 : -5.8);
          ctx.lineTo(-4.4, 4.6);
          ctx.lineTo(0, 2.2);
          ctx.lineTo(4.4, 4.6);
          ctx.closePath();
          ctx.fillStyle = '#ff007f';
          ctx.fill();
          ctx.strokeStyle = '#00f0ff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        } else if (m.kind === 'rival') {
          // High-visibility roaming Blacklist Boss diamond + #rank stamp
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 46, 76, 0.28)';
          ctx.fill();
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ff2e4c';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.8;
          ctx.fillRect(-5.4, -5.4, 10.8, 10.8);
          ctx.strokeRect(-5.4, -5.4, 10.8, 10.8);
          ctx.rotate(-Math.PI / 4);
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 7.5px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(m.rank ? `${m.rank}` : 'B', 0, 0.5);
          ctx.restore();
        } else if (m.kind === 'racer') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(relRad);
          ctx.beginPath();
          ctx.moveTo(0, -6.0);
          ctx.lineTo(-4.4, 4.6);
          ctx.lineTo(0, 2.2);
          ctx.lineTo(4.4, 4.6);
          ctx.closePath();
          ctx.fillStyle = '#c8ff00';
          ctx.fill();
          ctx.strokeStyle = '#06090f';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        } else if (m.kind === 'checkpoint' || m.kind === 'bridge') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#06090f';
          ctx.strokeStyle = m.kind === 'bridge' ? '#ff007f' : '#00f0ff';
          ctx.lineWidth = 2.1;
          ctx.fillRect(-4.8, -4.8, 9.6, 9.6);
          ctx.strokeRect(-4.8, -4.8, 9.6, 9.6);
          ctx.restore();
        } else if (m.kind === 'gps') {
          ctx.beginPath();
          ctx.arc(mx, my, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 240, 255, 0.24)';
          ctx.fill();
          ctx.strokeStyle = '#00f0ff';
          ctx.lineWidth = 1.9;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        } else if (m.kind === 'accident') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.moveTo(0, -5.4);
          ctx.lineTo(5.4, 4.4);
          ctx.lineTo(-5.4, 4.4);
          ctx.closePath();
          ctx.fillStyle = '#facc15';
          ctx.fill();
          ctx.strokeStyle = '#ff007f';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.restore();
        } else if (m.kind === 'safehouse' || m.kind === 'hide') {
          ctx.beginPath();
          ctx.arc(mx, my, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = '#00f0ff';
          ctx.fill();
          ctx.strokeStyle = '#06090f';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (m.kind === 'train') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(relRad);
          ctx.fillStyle = '#f59e0b';
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-3.4, -10.5, 6.8, 21);
          ctx.strokeRect(-3.4, -10.5, 6.8, 21);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-2.2, -9.2, 4.4, 2.4);
          ctx.restore();
        } else if (m.kind === 'station') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.8;
          ctx.fillRect(-5.2, -5.2, 10.4, 10.4);
          ctx.strokeRect(-5.2, -5.2, 10.4, 10.4);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = m.kind === 'breaker' ? '#facc15' : '#c8ff00';
          ctx.fill();
        }
      }

      // 6. Fixed Bottom-Center Heading-Up Luxury Sports Car Marker + Dual LED Headlight Beams
      ctx.save();
      ctx.translate(mapCx, mapCy);

      // Dual forward LED headlight beam cones
      for (const side of [-1, 1]) {
        const beamGrad = ctx.createLinearGradient(side * 3.4, -10, side * 7, -44);
        beamGrad.addColorStop(0, 'rgba(220, 248, 255, 0.56)');
        beamGrad.addColorStop(0.35, 'rgba(0, 240, 255, 0.24)');
        beamGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(side * 2.2, -9.5);
        ctx.lineTo(side * 4.8, -9.5);
        ctx.lineTo(side * 15.5, -44);
        ctx.lineTo(side * 0.4, -44);
        ctx.closePath();
        ctx.fill();
      }

      // Soft under-chassis cyan telemetry ring
      ctx.beginPath();
      ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Sculpted top-down luxury sports car silhouette (wide fenders, aerodynamic nose & tail)
      ctx.beginPath();
      ctx.moveTo(0, -11.5);
      ctx.bezierCurveTo(3.8, -11.4, 5.6, -9.0, 5.8, -5.6); // Front right fender
      ctx.bezierCurveTo(5.9, -2.5, 5.1, -0.5, 5.2, 2.2); // Tapered door waist
      ctx.bezierCurveTo(6.1, 4.6, 6.2, 8.2, 5.0, 10.4); // Wide rear haunch
      ctx.quadraticCurveTo(2.4, 11.2, 0, 11.1); // Rear diffuser tail
      ctx.quadraticCurveTo(-2.4, 11.2, -5.0, 10.4);
      ctx.bezierCurveTo(-6.2, 8.2, -6.1, 4.6, -5.2, 2.2); // Wide rear left haunch
      ctx.bezierCurveTo(-5.1, -0.5, -5.9, -2.5, -5.8, -5.6);
      ctx.bezierCurveTo(-5.6, -9.0, -3.8, -11.4, 0, -11.5);
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(-5.5, -11, 5.5, 11);
      bodyGrad.addColorStop(0, '#f8fafc');
      bodyGrad.addColorStop(0.5, '#cbd5e1');
      bodyGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 1.35;
      ctx.stroke();

      // Tinted panoramic fastback cabin glass
      ctx.beginPath();
      ctx.moveTo(0, -4.4);
      ctx.bezierCurveTo(3.1, -4.2, 3.6, -1.6, 3.3, 2.8);
      ctx.quadraticCurveTo(2.4, 6.4, 0, 6.8);
      ctx.quadraticCurveTo(-2.4, 6.4, -3.3, 2.8);
      ctx.bezierCurveTo(-3.6, -1.6, -3.1, -4.2, 0, -4.4);
      ctx.closePath();
      ctx.fillStyle = '#07101f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Rear GT wing & glowing red LED taillight bar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5.6, 8.2, 11.2, 1.5);
      ctx.fillStyle = '#ff1a36';
      ctx.fillRect(-4.4, 9.8, 8.8, 1.35);

      // Crisp white LED headlights on front fenders
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4.6, -10.2, 2.0, 1.2);
      ctx.fillRect(2.6, -10.2, 2.0, 1.2);

      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(drawMinimapFrame);
    };

    rafId = requestAnimationFrame(drawMinimapFrame);
    return () => cancelAnimationFrame(rafId);
  }, [canvasW, canvasH, mapCx, mapCy]);

  const radarSegments = 16;
  const litRadar = Math.round(hud.radarProximity * (radarSegments / 2));
  const highSpeedRatio = Math.min(1, Math.max(0, (hud.speedKmh - 125) / 170));
  const compassLabel = getCardinalHeading(hud.playerHeading);

  const airflow = hud.airflowIntensity ?? 0;
  const motionIntensity = Math.max(highSpeedRatio, airflow);
  const shiftFlash = hud.shiftFlash ?? 0;
  const nearRedline = hud.rpm >= 7150;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* High-Speed Aerodynamic Peripheral Vignette & Speed Motion Lines */}
      {motionIntensity > 0.08 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 ${Math.round(48 + motionIntensity * 110)}px rgba(6, 10, 18, ${(
              0.2 +
              motionIntensity * 0.38
            ).toFixed(2)})`,
          }}
        />
      )}
      {motionIntensity > 0.14 && (
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden"
          style={{ opacity: Math.min(0.72, (motionIntensity - 0.12) * 0.85) }}
        >
          <div
            className="absolute inset-y-0 left-0 w-32"
            style={{
              background:
                'repeating-linear-gradient(170deg, rgba(165,243,252,0.28) 0px, rgba(165,243,252,0.28) 1.5px, transparent 1.5px, transparent 19px)',
              maskImage: 'linear-gradient(to right, black 15%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to right, black 15%, transparent 100%)',
            }}
          />
          <div
            className="absolute inset-y-0 right-0 w-32"
            style={{
              background:
                'repeating-linear-gradient(10deg, rgba(165,243,252,0.28) 0px, rgba(165,243,252,0.28) 1.5px, transparent 1.5px, transparent 19px)',
              maskImage: 'linear-gradient(to left, black 15%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to left, black 15%, transparent 100%)',
            }}
          />
        </div>
      )}

      {/* TOP BAR: Minimal Utility Strip (Left) | Weather + Fading Zone Banner (Center) | Score Multiplier + Camera Toggle + Pause (Right) */}
      <div className="relative flex items-start justify-between gap-2">
        {/* Top-Left Stack: Minimal Action Bar + Optional Opening Shakedown Objective Card */}
        <div className="flex flex-col items-start gap-2 shrink-0">
        <div className="pointer-events-auto flex items-center bg-[#090d15]/90 border border-white/12 rounded-lg overflow-hidden divide-x divide-white/10">
          <input
            ref={hudUploadInputRef}
            type="file"
            accept="image/*,.json,.geojson,.gpx,.kml,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && onUploadMap) onUploadMap(file);
              e.target.value = '';
            }}
          />
          <button
            onClick={onOpenMap}
            className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#f8fafc] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            title="Open Rockport Route Map (M / Tab)"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>Map</span>
          </button>
          {!hud.race && hud.pursuit.stage === 'none' && (
            <>
              <button
                onClick={() => onOpenSafehouse('garage')}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                title="Open Underground Garage"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline">Garage</span>
              </button>
              <button
                onClick={() => (onOpenBlacklist ? onOpenBlacklist() : onOpenSafehouse('blacklist'))}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                title="Open Blacklist Rivals Dossier & Live Activity Feed"
              >
                <Trophy className="w-3.5 h-3.5 text-[#ff2e4c]" />
                <span className="hidden lg:inline">Blacklist</span>
              </button>
              <button
                onClick={onTriggerPursuit}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:text-white hover:bg-[#ff2e4c]/20 transition-colors cursor-pointer whitespace-nowrap"
                title="Start Police Pursuit (P)"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#ff2e4c]" />
                <span className="hidden lg:inline">Pursuit</span>
              </button>
            </>
          )}
          {onUploadMap && (
            <button
              onClick={() => hudUploadInputRef.current?.click()}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              title="Upload Custom Map Image or Route File"
            >
              <Upload className="w-3.5 h-3.5 text-[#ff007f]" />
              <span>Upload</span>
            </button>
          )}
          {(hud.race || hud.pursuit.stage !== 'none') && !hud.race?.isPrologueSabotage && (
            <button
              onClick={onCancelActivity}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-[#ff2e4c]/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          )}
          <button
            onClick={onToggleMute}
            className="px-2.5 py-2 text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#ff2e4c]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {openingMission?.active && !hud.race && hud.pursuit.stage === 'none' && (
          <div className="pointer-events-auto w-[275px] bg-[#080c15]/92 border border-white/14 rounded-lg px-3.5 py-2.5 shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
              <div className="text-[11px] font-bold text-amber-400 truncate">
                {career.driverCallsign} · First Shakedown
              </div>
              {onDismissOpeningMission && (
                <button
                  type="button"
                  onClick={onDismissOpeningMission}
                  aria-label="Hide shakedown objective"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className={openingMission.speedRunDone ? 'text-emerald-400 line-through' : 'text-zinc-200'}>
                  Hit 150 KM/H speed run
                </span>
                {openingMission.speedRunDone ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="font-mono-num text-zinc-400 shrink-0">{hud.speedKmh}/150</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={openingMission.stuntDone ? 'text-emerald-400 line-through' : 'text-zinc-200'}>
                  Pull a drift or stunt (350 pts)
                </span>
                {openingMission.stuntDone ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="font-mono-num text-zinc-400 shrink-0">
                    {Math.min(350, Math.max(hud.driftScore, hud.totalStuntScore))}/350
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate ${openingMission.waypointDone ? 'text-emerald-400 line-through' : 'text-cyan-300'}`}>
                  Reach {openingMission.waypointLabel}
                </span>
                {openingMission.waypointDone ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="font-mono-num text-cyan-300 shrink-0">
                    {formatDist(
                      Math.round(
                        Math.hypot(
                          hud.playerX - openingMission.waypointX,
                          hud.playerZ - openingMission.waypointZ,
                        ),
                      ),
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
        </div>

        {/* TOP-CENTER: Weather & Time-of-Day Toggle Bar + Fading Zone Banner + Active Event Telemetry */}
        <div className="flex flex-col items-center gap-2 max-w-[540px] flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {/* Dynamic Day / Night / Rain Weather Toggle Bar */}
            {hud.weather && (
              <div
                className="pointer-events-auto flex items-center bg-[#090d15]/92 border border-white/14 rounded-lg overflow-hidden divide-x divide-white/10 shadow-lg"
                title="Switch Time & Weather (Hotkey: T)"
              >
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 whitespace-nowrap">
                  {hud.weather.isRaining ? (
                    <CloudRain className="w-3.5 h-3.5 text-sky-400" />
                  ) : hud.weather.phase === 'day' ? (
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                  ) : hud.weather.phase === 'sunset' ? (
                    <Sunset className="w-3.5 h-3.5 text-orange-400" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-indigo-300" />
                  )}
                  <span className="text-[11px] font-mono-num font-bold text-[#f8fafc]">
                    {hud.weather.clockText}
                  </span>
                </div>
                {onSetWeatherMode && (
                  <div className="flex items-center">
                    {(
                      [
                        { id: 'day', label: 'Day' },
                        { id: 'night', label: 'Night' },
                        { id: 'rain', label: 'Rain' },
                        { id: 'auto', label: 'Auto' },
                      ] as const
                    ).map((opt) => {
                      const active = hud.weather.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => onSetWeatherMode(opt.id)}
                          className={`px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? opt.id === 'day'
                                ? 'bg-amber-400 text-black'
                                : opt.id === 'night'
                                  ? 'bg-indigo-400 text-black'
                                  : opt.id === 'rain'
                                    ? 'bg-sky-400 text-black'
                                    : 'bg-cyan-400 text-black'
                              : 'text-[#94a3b8] hover:text-white hover:bg-white/8'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Compact Police Proximity Indicator (shows only when police are nearby or active) */}
            {hud.radarProximity > 0.08 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#12090e]/92 border border-[#ff2e4c]/45 rounded-lg">
                <div className="flex items-center gap-[2px]">
                  {Array.from({ length: radarSegments }).map((_, i) => {
                    const distFromCenter =
                      i < radarSegments / 2 ? radarSegments / 2 - 1 - i : i - radarSegments / 2;
                    const lit = distFromCenter < litRadar;
                    return (
                      <span
                        key={`rad_${i}`}
                        className="w-[4px] h-[6px] rounded-[1px]"
                        style={{
                          backgroundColor: lit
                            ? distFromCenter >= 5
                              ? '#ff2e4c'
                              : '#38bdf8'
                            : 'rgba(148, 163, 184, 0.2)',
                        }}
                      />
                    );
                  })}
                </div>
                <span className="text-[10px] font-mono-num font-black text-[#ff2e4c]">PD</span>
              </div>
            )}
          </div>

          {/* Smooth Fading Current Zone Banner (Fades in prominently when entering a new district/basement/docks) */}
          <div
            className={`transition-all duration-500 flex flex-col items-center ${
              zoneBannerVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-70 -translate-y-0.5'
            }`}
          >
            <div
              className={`-skew-x-12 border-x-2 px-5 py-1 shadow-lg transition-colors duration-300 ${
                zoneBannerVisible
                  ? displayedZone.toLowerCase().includes('basement')
                    ? 'bg-[#071a18]/92 border-emerald-400 text-emerald-200'
                    : displayedZone.toLowerCase().includes('shortcut')
                      ? 'bg-[#1c1306]/92 border-amber-400 text-amber-200'
                      : displayedZone.toLowerCase().includes('industrial')
                        ? 'bg-[#1a1008]/92 border-orange-400 text-orange-200'
                        : 'bg-[#090d15]/92 border-cyan-400 text-white'
                  : 'bg-[#090d15]/78 border-white/20 text-slate-300'
              }`}
            >
              <div className="skew-x-12 flex items-center gap-2.5 whitespace-nowrap">
                <span className="font-display italic font-black text-xs sm:text-sm uppercase tracking-[0.22em]">
                  {displayedZone}
                </span>
                {hud.streetName && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                      {hud.streetName}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {hud.freeLookActive && (
            <div className="px-3 py-1 bg-[#090d15]/90 border border-[#00f0ff]/45 rounded-lg text-[10px] font-mono-num text-[#67f6ff] tracking-wide whitespace-nowrap">
              {hud.freeLookLocked
                ? '360° ORBIT LOCKED · Drag / Q·E / Scroll · Press C or 360° to exit'
                : '360° FREE-LOOK · Drag / Q·E / Scroll'}
            </div>
          )}

          {/* Active Race Telemetry Bar */}
          {hud.race && (
            <div className="w-full bg-[#090d15]/92 border border-white/14 rounded-xl px-4 py-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  {!hud.race.isFinalEscape && !hud.race.isChallenge && hud.race.type !== 'tollbooth' && (
                    <span className="font-display italic font-extrabold text-2xl leading-none text-[#ff2e4c]">
                      {ordinalPos(hud.race.position)}
                      <span className="text-sm text-[#94a3b8] not-italic">/{hud.race.totalRacers}</span>
                    </span>
                  )}
                  <span className="font-display font-bold text-base tracking-wide text-white uppercase truncate">
                    {hud.race.eventName}
                  </span>
                </div>
                <span className="font-mono-num font-bold text-sm text-[#c8ff00] shrink-0">
                  {hud.race.type === 'tollbooth'
                    ? `${hud.race.timeRemainingSec.toFixed(1)}s`
                    : formatTime(hud.race.elapsedSec)}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-4 text-xs font-mono-num text-[#cbd5e1]">
                {hud.race.isFinalEscape ? (
                  <>
                    <span className="text-[#ff2e4c] font-bold">FINAL ESCAPE · OLD ROCKPORT BRIDGE</span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.isChallenge && hud.race.challengeObjectiveText ? (
                  <>
                    <span className="truncate text-sky-300">{hud.race.challengeObjectiveText}</span>
                    <span className="text-[#c8ff00] shrink-0">{hud.race.challengeProgressText}</span>
                  </>
                ) : hud.race.type === 'speedtrap' ? (
                  <>
                    <span>TOTAL {hud.race.speedtrapTotalMph} MPH</span>
                    <span className="text-[#94a3b8]">RIVAL {hud.race.bestSpeedtrapRivalMph} MPH</span>
                  </>
                ) : hud.race.type === 'tollbooth' ? (
                  <>
                    <span>
                      TOLL {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                    </span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : (
                  <>
                    {(hud.race.type === 'circuit' || hud.race.type === 'knockout') && (
                      <span>
                        LAP {hud.race.lap}/{hud.race.totalLaps}
                      </span>
                    )}
                    <span>
                      CHECKPOINT {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                    </span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                )}
              </div>

              {hud.race.isPrologueSabotage && (
                <div className="mt-2 pt-1.5 border-t border-[#ff2e4c]/35 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
                  <span className="font-bold text-amber-300 uppercase tracking-wider">
                    PINK-SLIP STAKES · WINNER TAKES LOSER&apos;S CAR
                  </span>
                  {onSkipPrologue && (
                    <button
                      type="button"
                      onClick={onSkipPrologue}
                      className="pointer-events-auto border border-zinc-600 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      Skip Prologue
                    </button>
                  )}
                </div>
              )}

              {hud.race.type === 'drag' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] font-mono-num">
                  <span
                    className={
                      hud.race.dragShiftZone === 'perfect'
                        ? 'text-[#c8ff00] font-bold'
                        : hud.race.dragShiftZone === 'overrev'
                          ? 'text-[#ff2e4c] font-bold'
                          : 'text-sky-300'
                    }
                  >
                    {hud.race.dragShiftFeedback ||
                      (hud.race.dragShiftZone === 'perfect'
                        ? 'SHIFT UP NOW [E] — OPTIMAL'
                        : hud.race.dragShiftZone === 'overrev'
                          ? 'REDLINE — SHIFT [E]'
                          : 'HOLD W · PRESS [E] TO SHIFT')}
                  </span>
                  <span className="text-[#94a3b8]">GEAR {hud.gear}/6</span>
                </div>
              )}
            </div>
          )}

          {/* Act 1 Realistic Oil-Line Sabotage Telemetry + Mia Live Radio Callout */}
          {hud.race?.sabotageTriggered && (hud.race.sabotageStage ?? 0) > 0 && (
            <div className="w-full space-y-2">
              <div className="w-full border border-amber-400/60 bg-[#0b0e14]/94 px-3.5 py-2.5 flex items-center gap-3 shadow-lg">
                <div className="h-11 w-11 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
                  <img
                    src={CAST_PORTRAITS.mia}
                    alt="Mia Townsend Radio"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-400">
                    <Radio className="h-3 w-3 shrink-0" />
                    <span>MIA TOWNSEND · LIVE RADIO</span>
                  </div>
                  <p className="mt-0.5 text-xs sm:text-sm font-semibold text-white leading-snug">
                    {hud.race.sabotageStage === 3
                      ? '“Engine’s seized—coast it onto the shoulder! Razor’s crew cut your oil line before staging!”'
                      : '“Something’s wrong with your ride—you left a huge oil slick at the start line!”'}
                  </p>
                </div>
              </div>

              <div className="w-full border-2 border-[#D2372A] bg-[#160708]/95 px-4 py-2.5 shadow-[0_0_24px_rgba(210,55,42,0.45)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[#ff4b3e]" />
                    <span className="font-display italic font-black text-sm sm:text-base uppercase tracking-wider text-white">
                      {hud.race.sabotageWarning || 'LOW OIL PRESSURE'}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-black text-amber-300 shrink-0">
                    {hud.race.sabotageStage === 3
                      ? '0 PSI · ENGINE SEIZED'
                      : hud.race.sabotageStage === 2
                        ? 'ENGINE TEMP CRITICAL'
                        : 'LOW OIL PRESSURE'}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 text-[10px] font-mono-num">
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>OIL PRESSURE</span>
                      <span className="text-[#ff4b3e] font-bold">
                        {hud.race.sabotageStage === 3 ? '0 PSI' : hud.race.sabotageStage === 2 ? '6 PSI' : '18 PSI'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-900">
                      <div
                        className="h-full bg-[#D2372A] transition-all duration-150"
                        style={{
                          width:
                            hud.race.sabotageStage === 3 ? '3%' : hud.race.sabotageStage === 2 ? '16%' : '38%',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>ENGINE TEMP</span>
                      <span className="text-amber-400 font-bold">
                        {hud.race.sabotageEngineTemp ?? 85}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-900">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-[#D2372A] transition-all duration-150"
                        style={{ width: `${hud.race.sabotageEngineTemp ?? 85}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Active Police Pursuit Telemetry Card */}
          {hud.pursuit.stage !== 'none' && (
            <div className="w-full bg-[#120b10]/94 border border-[#ff2e4c]/50 rounded-xl px-4 py-2.5">
              <div className="flex items-center justify-between gap-3 text-xs font-mono-num">
                <div className="flex items-center gap-2">
                  <span className="font-display italic font-extrabold text-base text-[#ff2e4c] tracking-wide">
                    HEAT {hud.pursuit.heatLevel}
                  </span>
                  <span className="text-white/25">/</span>
                  <span
                    className={
                      hud.pursuit.stage === 'cooldown'
                        ? 'text-sky-400 font-bold'
                        : hud.pursuit.stage === 'evade'
                          ? 'text-[#c8ff00] font-bold'
                          : 'text-white font-bold'
                    }
                  >
                    {hud.pursuit.stage === 'cooldown'
                      ? hud.pursuit.inHidingSpot
                        ? 'HIDDEN — FAST COOLDOWN'
                        : 'COOLDOWN'
                      : hud.pursuit.stage === 'evade'
                        ? 'EVADING'
                        : 'ACTIVE PURSUIT'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[#e2e8f0]">
                  <span className="text-[#c8ff00]">{hud.pursuit.bounty.toLocaleString()} BTY</span>
                  <span className="text-white/25">·</span>
                  <span>${hud.pursuit.costToState.toLocaleString()}</span>
                  <span className="text-white/25">·</span>
                  <span>{hud.pursuit.activeCops} PD</span>
                </div>
              </div>

              <div className="mt-2 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                {hud.pursuit.stage === 'cooldown' ? (
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.round(hud.pursuit.cooldownProgress * 100)}%` }}
                  />
                ) : hud.pursuit.bustedProgress > 0.02 ? (
                  <div
                    className="h-full bg-[#ff2e4c]"
                    style={{ width: `${Math.round(hud.pursuit.bustedProgress * 100)}%` }}
                  />
                ) : (
                  <div
                    className="h-full bg-[#c8ff00]"
                    style={{ width: `${Math.round(hud.pursuit.evadeProgress * 100)}%` }}
                  />
                )}
              </div>

              {hud.pursuit.radioMessage && (
                <div className="mt-1.5 text-[11px] text-[#cbd5e1] truncate">
                  {hud.pursuit.radioMessage}
                </div>
              )}
            </div>
          )}

          {/* Crisp Motorsport Event Notification Banner */}
          {hud.bannerText && (
            <div
              className={`px-4 py-1.5 rounded-lg font-display italic font-bold text-sm sm:text-base tracking-wider uppercase border ${
                hud.bannerTone === 'red'
                  ? 'bg-[#220a10]/95 border-[#ff2e4c]/70 text-rose-100'
                  : hud.bannerTone === 'cyan'
                    ? 'bg-[#081b26]/95 border-sky-400/65 text-sky-100'
                    : hud.bannerTone === 'emerald'
                      ? 'bg-[#101e0b]/95 border-[#c8ff00]/65 text-lime-100'
                      : 'bg-[#131722]/95 border-amber-400/60 text-amber-100'
              }`}
            >
              {hud.bannerText}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Camera View Toggle (Chase / Hood / Cinematic), Pause Button & Live Drift/Speed Score Multiplier */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Camera View Toggle Bar: Chase | Hood | Cinematic + 360° */}
            <div className="flex items-center bg-[#090d15]/92 border border-white/14 rounded-lg overflow-hidden divide-x divide-white/10 shadow-lg">
              <div className="hidden sm:flex items-center px-2 py-1.5 text-[#00f0ff]">
                <Camera className="w-3.5 h-3.5" />
              </div>
              {CAMERA_TOGGLE_OPTIONS.map((opt) => {
                const isActive = !hud.freeLookLocked && hud.cameraMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    onClick={() =>
                      onSetCameraMode ? onSetCameraMode(opt.mode) : onCycleCamera?.()
                    }
                    className={`px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#00f0ff] text-black'
                        : 'text-[#cbd5e1] hover:text-white hover:bg-white/10'
                    }`}
                    title={`Switch to ${opt.label} Camera (C)`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              {onToggleFreeLook && (
                <button
                  onClick={onToggleFreeLook}
                  className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    hud.freeLookLocked
                      ? 'bg-amber-400 text-black'
                      : 'text-[#94a3b8] hover:text-white hover:bg-white/10'
                  }`}
                  title="360° Free-Look Orbit (Drag / Q·E / Scroll)"
                >
                  <Orbit className="w-3 h-3" />
                  <span className="hidden md:inline">360°</span>
                </button>
              )}
            </div>

            {/* Pause Button */}
            {onOpenPause && (
              <button
                onClick={onOpenPause}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#090d15]/92 border border-white/14 hover:border-amber-400 rounded-lg text-[11px] font-black uppercase tracking-wider text-white transition-colors cursor-pointer shadow-lg"
                title="Pause Menu (Esc)"
              >
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            )}
          </div>

          {/* Live Drift / Speed Score Multiplier Pod + Signal Indicator */}
          <div className="flex items-start gap-2">
            {hud.nearbySignal && (
              <div className="flex flex-col items-center gap-1 px-1.5 py-1.5 bg-[#090d15]/92 border border-white/15 rounded-lg">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: hud.nearbySignal === 'red' ? '#ff2e4c' : '#26141a',
                    boxShadow: hud.nearbySignal === 'red' ? '0 0 7px #ff2e4c' : 'none',
                  }}
                />
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: hud.nearbySignal === 'yellow' ? '#facc15' : '#292310',
                    boxShadow: hud.nearbySignal === 'yellow' ? '0 0 7px #facc15' : 'none',
                  }}
                />
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: hud.nearbySignal === 'green' ? '#c8ff00' : '#182411',
                    boxShadow: hud.nearbySignal === 'green' ? '0 0 7px #c8ff00' : 'none',
                  }}
                />
              </div>
            )}

            <div
              className={`-skew-x-6 border-r-4 bg-[#090d15]/90 border-y border-l px-3.5 py-2 shadow-xl transition-colors ${
                hud.driftScore > 0
                  ? 'border-r-amber-400 border-y-amber-400/35 border-l-amber-400/35'
                  : 'border-r-cyan-400/70 border-y-white/12 border-l-white/12'
              }`}
            >
              <div className="skew-x-6 text-right">
                <div className="flex items-center justify-end gap-2">
                  <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">
                    <Flame
                      className={`w-3 h-3 ${
                        hud.drifting
                          ? 'text-amber-400'
                          : hud.driftScore > 0
                            ? 'text-cyan-400'
                            : 'text-slate-500'
                      }`}
                    />
                    {hud.stuntCallout
                      ? hud.stuntCallout
                      : hud.drifting
                        ? 'DRIFT COMBO'
                        : hud.driftScore > 0
                          ? 'SPEED STREAK'
                          : 'SCORE'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono-num font-black rounded-sm ${
                      hud.driftMultiplier >= 3
                        ? 'bg-rose-500 text-white'
                        : hud.driftMultiplier > 1
                          ? 'bg-amber-400 text-black'
                          : 'bg-white/10 text-cyan-300'
                    }`}
                  >
                    ×{hud.driftMultiplier.toFixed(1)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-end gap-2">
                  {hud.driftScore > 0 ? (
                    <span className="font-mono-num text-xl font-black italic leading-none text-amber-300">
                      +{hud.driftScore.toLocaleString()}
                    </span>
                  ) : (
                    <span className="font-mono-num text-lg font-black italic leading-none text-white">
                      {hud.totalStuntScore.toLocaleString()}
                    </span>
                  )}
                </div>
                {hud.driftScore > 0 && hud.totalStuntScore > 0 && (
                  <div className="text-[9px] font-mono-num text-slate-400 mt-0.5">
                    TOTAL {hud.totalStuntScore.toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Live Circular GPS Minimap (Left) | Contextual Prompt (Center) | Hybrid Analog/Digital Speedometer (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* BOTTOM-LEFT: LIVE CIRCULAR GPS MINIMAP + TURN STRIP + COMPACT HEAT BAR */}
        <div className="flex flex-col items-start gap-2 pointer-events-auto">
          {/* Live Directional Turn Indicator Strip (when Race or GPS Route is Active) */}
          {upcomingTurn && (
            <div
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                upcomingTurn.isBrakingZone
                  ? 'bg-[#1a0814]/94 border-[#ff007f]/75'
                  : 'bg-[#080d16]/92 border-[#00f0ff]/45'
              }`}
              style={{ width: mapDiameter }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <TurnDirectionIcon guidance={upcomingTurn} size={20} />
                <div className="min-w-0">
                  <div className="font-display italic font-bold text-xs uppercase text-white truncate leading-tight">
                    {upcomingTurn.label}
                  </div>
                  {upcomingTurn.isBrakingZone && (
                    <span className="text-[9px] font-mono-num font-bold text-[#ff4fa3] leading-none">
                      BRAKE ZONE
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`font-mono-num text-xs font-bold shrink-0 ${
                  upcomingTurn.isBrakingZone ? 'text-[#ff4fa3]' : 'text-[#00f0ff]'
                }`}
              >
                {upcomingTurn.distanceM >= 1000
                  ? `${(upcomingTurn.distanceM / 1000).toFixed(1)}km`
                  : `${upcomingTurn.distanceM}m`}
              </span>
            </div>
          )}

          {/* Circular GPS Radar Shell */}
          <div className="relative" style={{ width: mapDiameter, height: mapDiameter }}>
            {/* Outer Radial Bezel & Compass Cardinal Ring */}
            <button
              onClick={onOpenMap}
              title="Open Rockport World Map (M / Tab)"
              className="relative w-full h-full rounded-full overflow-hidden bg-[#06090f] border-2 border-[#00f0ff]/55 hover:border-amber-400 transition-colors cursor-pointer shadow-[0_0_28px_rgba(0,0,0,0.85)]"
            >
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
                <canvas
                  ref={minimapCanvasRef}
                  className="block shrink-0 pointer-events-none"
                  style={{
                    width: canvasW,
                    height: canvasH,
                  }}
                />
              </div>

              {/* Subtle circular inner bezel shadow */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  boxShadow:
                    'inset 0 0 22px rgba(5, 8, 15, 0.92), inset 0 0 0 2px rgba(0, 240, 255, 0.14)',
                }}
              />

              {/* Live Compass Heading Chip at Top Rim */}
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#06090f]/90 border border-white/15 text-[9px] font-mono-num font-black tracking-widest text-cyan-300">
                {compassLabel}
              </div>

              {/* Shortcut Legend & GPS Distance Tag at Bottom Rim */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#06090f]/90 border border-white/12 text-[9px] font-mono-num whitespace-nowrap">
                {customTrack ? (
                  <span className="text-[#ff66b2] font-bold max-w-[120px] truncate">
                    {customTrack.name}
                  </span>
                ) : hud.gpsTarget && !hud.race ? (
                  <span className="text-[#67f6ff] font-bold">
                    GPS{' '}
                    {(() => {
                      const d = Math.hypot(hud.playerX - hud.gpsTarget.x, hud.playerZ - hud.gpsTarget.z);
                      return d >= 1000 ? `${(d / 1000).toFixed(1)}KM` : `${Math.round(d)}M`;
                    })()}
                  </span>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span className="text-amber-300 font-bold">SHORTCUTS</span>
                  </>
                )}
              </div>
            </button>
          </div>

          {/* Compact Segmented Heat Level Strip */}
          <div
            className="flex items-center justify-between gap-2 px-3 py-1 bg-[#090d15]/90 border border-white/12 rounded-lg"
            style={{ width: mapDiameter }}
          >
            <span className="text-[10px] font-mono-num font-bold text-[#94a3b8]">HEAT</span>
            <div className="flex items-center gap-1 flex-1 justify-end">
              {[1, 2, 3, 4, 5, 6].map((lvl) => (
                <span
                  key={lvl}
                  className="h-1.5 w-4 rounded-[1px]"
                  style={{
                    backgroundColor:
                      lvl <= displayHeat
                        ? lvl >= 5
                          ? '#ff2e4c'
                          : lvl >= 3
                            ? '#f97316'
                            : '#facc15'
                        : 'rgba(148, 163, 184, 0.18)',
                  }}
                />
              ))}
              <span className="ml-1 text-[11px] font-mono-num font-black text-white">x{displayHeat}</span>
            </div>
          </div>
        </div>

        {/* BOTTOM-CENTER: Contextual Interact Prompt */}
        <div className="flex flex-col items-center mb-1">
          {hud.nearbyPrompt && (
            <button
              onClick={() => onInteractPrompt(hud.nearbyPrompt!)}
              className={`pointer-events-auto flex items-center gap-3 px-5 py-3 rounded-xl text-left transition-colors cursor-pointer ${
                hud.nearbyPrompt.type === 'rival'
                  ? 'bg-[#17090e]/95 hover:bg-[#240d15] border-2 border-[#ff2e4c] shadow-[0_0_24px_rgba(255,46,76,0.4)]'
                  : 'bg-[#090d15]/94 hover:bg-[#131924] border border-[#ff2e4c]/70'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-md font-mono-num font-black text-xs flex items-center justify-center shrink-0 ${
                  hud.nearbyPrompt.type === 'rival'
                    ? 'bg-amber-400 text-black'
                    : 'bg-[#ff2e4c] text-white'
                }`}
              >
                E
              </span>
              <div>
                <div className="font-display italic font-black text-lg text-white uppercase leading-none">
                  {hud.nearbyPrompt.title}
                </div>
                <div
                  className={`text-xs mt-0.5 ${
                    hud.nearbyPrompt.type === 'rival' ? 'text-amber-300 font-semibold' : 'text-[#94a3b8]'
                  }`}
                >
                  {hud.nearbyPrompt.subtitle}
                </div>
              </div>
            </button>
          )}
        </div>

        {/* BOTTOM-RIGHT: DIGITAL / ANALOG HYBRID SPEEDOMETER (Glowing RPM Arc, Speed KM/H·MPH, Gear, N2O Bar) */}
        {(() => {
          const activeSpec = getCarSpec(getActiveCar(career).specId);
          const displaySpeed = speedUnit === 'kmh' ? hud.speedKmh : hud.speedMph;
          const arcSegments = 30;
          const litArcSegments = Math.round(rpmRatio * arcSegments);
          const startAngleDeg = -215;
          const sweepDeg = 250;
          const redlineFlash = nearRedline && Math.floor(performance.now() / 85) % 2 === 0;
          const cx = 112;
          const cy = 112;
          const radius = 88;
          const polarToCart = (deg: number, r: number) => {
            const rad = (deg * Math.PI) / 180;
            return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
          };

          return (
            <div className="pointer-events-auto flex flex-col items-end gap-1.5">
              {/* Circular Hybrid Tachometer & Digital Speed Dial */}
              <div
                className="relative w-[224px] h-[224px] rounded-full bg-[#070b13]/92 border-2 shadow-[0_12px_36px_rgba(0,0,0,0.85)] transition-colors duration-75"
                style={{
                  borderColor: redlineFlash
                    ? '#ff2e4c'
                    : shiftFlash > 0.25
                      ? '#c8ff00'
                      : nearRedline
                        ? 'rgba(255, 46, 76, 0.7)'
                        : 'rgba(255, 255, 255, 0.14)',
                  boxShadow: redlineFlash
                    ? '0 0 28px rgba(255, 46, 76, 0.65), 0 12px 32px rgba(0,0,0,0.85)'
                    : '0 12px 36px rgba(0,0,0,0.85)',
                }}
              >
                <svg
                  viewBox="0 0 224 224"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {/* Subtle inner dial guide ring */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius - 13}
                    fill="none"
                    stroke="rgba(148,163,184,0.12)"
                    strokeWidth="1"
                  />
                  {/* Segmented Glowing Analog RPM Arc */}
                  {Array.from({ length: arcSegments }).map((_, i) => {
                    const t = i / (arcSegments - 1);
                    const angle = startAngleDeg + t * sweepDeg;
                    const pOuter = polarToCart(angle, radius + 6);
                    const pInner = polarToCart(angle, radius - (i % 5 === 0 ? 11 : 7));
                    const active = i < litArcSegments;
                    const isRedZone = t >= 0.82;
                    const isAmberZone = t >= 0.58 && t < 0.82;
                    const strokeColor = !active
                      ? isRedZone
                        ? 'rgba(255, 46, 76, 0.24)'
                        : 'rgba(148, 163, 184, 0.18)'
                      : redlineFlash && isRedZone
                        ? '#ffffff'
                        : shiftFlash > 0.35
                          ? '#c8ff00'
                          : isRedZone
                            ? '#ff2e4c'
                            : isAmberZone
                              ? '#f59e0b'
                              : '#00f0ff';

                    return (
                      <line
                        key={`arc_${i}`}
                        x1={pInner.x}
                        y1={pInner.y}
                        x2={pOuter.x}
                        y2={pOuter.y}
                        stroke={strokeColor}
                        strokeWidth={i % 5 === 0 ? 4.2 : 3.2}
                        strokeLinecap="round"
                      />
                    );
                  })}

                  {/* Scale numbers 1..8 around RPM ring */}
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
                    const angle = startAngleDeg + (num / 8) * sweepDeg;
                    const pos = polarToCart(angle, radius - 22);
                    return (
                      <text
                        key={`num_${num}`}
                        x={pos.x}
                        y={pos.y + 3}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="800"
                        fill={num >= 7 ? '#ff2e4c' : '#64748b'}
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {num}
                      </text>
                    );
                  })}
                </svg>

                {/* Center Digital Speed + Unit Toggle + Gear Indicator */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pt-3">
                  {/* Vehicle Brand micro badge */}
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <BrandLogo brand={activeSpec.brand} size={14} />
                    <span
                      className={`text-[9px] font-mono-num font-black tracking-wider ${
                        redlineFlash
                          ? 'text-[#ff2e4c]'
                          : shiftFlash > 0.2
                            ? 'text-[#c8ff00]'
                            : 'text-slate-400'
                      }`}
                    >
                      {nearRedline ? 'REDLINE' : `${hud.rpm.toLocaleString()} RPM`}
                    </span>
                  </div>

                  {/* Giant Italic Digital Speed */}
                  <div className="font-display italic font-black text-5xl leading-[0.9] tracking-tight text-white font-mono-num">
                    {String(displaySpeed).padStart(3, '0')}
                  </div>

                  {/* Clickable KM/H <-> MPH Toggle */}
                  <button
                    type="button"
                    onClick={() => setSpeedUnit((u) => (u === 'kmh' ? 'mph' : 'kmh'))}
                    title="Click to switch between KM/H and MPH"
                    className="mt-1 px-2 py-0.5 rounded bg-white/8 hover:bg-white/16 border border-white/12 text-[10px] font-mono-num font-black tracking-[0.2em] text-cyan-300 transition-colors cursor-pointer"
                  >
                    {speedUnit === 'kmh' ? 'KM/H' : 'MPH'}
                  </button>

                  {/* Current Gear Indicator at bottom of dial */}
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="text-[9px] font-mono-num font-bold uppercase tracking-widest text-slate-400">
                      GEAR
                    </span>
                    <div
                      className="w-8 h-8 rounded-md font-display italic font-black text-xl flex items-center justify-center leading-none transition-transform duration-75"
                      style={{
                        backgroundColor: redlineFlash
                          ? '#ff2e4c'
                          : shiftFlash > 0.25
                            ? '#c8ff00'
                            : '#f59e0b',
                        color: redlineFlash ? '#ffffff' : '#05070c',
                        transform: shiftFlash > 0.25 ? 'scale(1.12)' : 'scale(1)',
                      }}
                    >
                      {hud.gear === 0 ? 'R' : hud.gear}
                    </div>
                  </div>
                </div>
              </div>

              {/* Rechargeable Nitrous (N2O) Boost Bar & Speedbreaker Hairline Strip */}
              <div className="w-[224px] -skew-x-6 bg-[#090d15]/92 border border-white/14 px-3.5 py-2 shadow-xl">
                <div className="skew-x-6 space-y-1.5">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num mb-1">
                      <span className="flex items-center gap-1 font-black tracking-wider text-[#00f0ff]">
                        <Zap className="w-3 h-3 fill-[#00f0ff] text-[#00f0ff]" />
                        N2O BOOST
                      </span>
                      <span className="font-bold text-white">
                        {Math.round(hud.nitrous * 100)}%
                      </span>
                    </div>
                    <div className="h-2 bg-white/10 overflow-hidden">
                      <div
                        className="h-full transition-[width] duration-75"
                        style={{
                          width: `${Math.round(hud.nitrous * 100)}%`,
                          background:
                            'linear-gradient(90deg, #0ea5e9 0%, #00f0ff 65%, #c8ff00 100%)',
                          boxShadow: '0 0 10px rgba(0, 240, 255, 0.75)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Secondary Compact Speedbreaker Bar */}
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-mono-num font-bold tracking-wider text-slate-400">
                      FOCUS
                    </span>
                    <div className="h-1 flex-1 bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${Math.round(hud.speedbreaker * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
