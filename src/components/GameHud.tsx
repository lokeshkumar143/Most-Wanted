import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CloudRain,
  Flag,
  Flame,
  Home,
  Map as MapIcon,
  Moon,
  Music,
  Orbit,
  Pause,
  Radio,
  Shield,
  ShieldAlert,
  SkipForward,
  Sun,
  Sunset,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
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
import { getCurrentRival, getRivalProgress } from '../game/career';
import type {
  CameraMode,
  CareerState,
  HudSnapshot,
  OpeningMissionProgress,
  WeatherMode,
} from '../game/types';
import { TurnDirectionIcon } from './TurnDirectionIcon';

interface GameHudProps {
  hud: HudSnapshot;
  career: CareerState;
  muted: boolean;
  customTrack?: CustomMapTrack | null;
  onToggleMute: () => void;
  onSkipTrack?: () => void;
  onUploadSong?: (file: File) => void;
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
  saveToast?: { id: number; title: string; subtitle: string } | null;
}

const CAMERA_TOGGLE_OPTIONS: Array<{ mode: CameraMode; label: string }> = [
  { mode: 'chase', label: 'Chase' },
  { mode: 'hood', label: 'Hood' },
  { mode: 'bumper', label: 'Bumper' },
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
  onSkipTrack,
  onUploadSong,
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
  saveToast = null,
}: GameHudProps) {
  const hudUploadInputRef = useRef<HTMLInputElement | null>(null);
  const hudSongInputRef = useRef<HTMLInputElement | null>(null);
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
  const activeBlacklistTarget = useMemo(() => getCurrentRival(career), [career]);
  const activeBlacklistProgress = useMemo(
    () => (activeBlacklistTarget ? getRivalProgress(career, activeBlacklistTarget) : null),
    [career, activeBlacklistTarget],
  );

  // --- HYBRID DIGITAL / ANALOG SPEEDOMETER & RPM ARC MATH ---
  const rpmRatio = Math.min(1, Math.max(0, hud.rpm / 8200));

  // --- ROCKPORT HEADING-UP CIRCULAR RADAR ---
  const mapWidth = 176;
  const mapHeight = 176;
  const canvasW = 176;
  const canvasH = 176;
  const mapCx = canvasW * 0.5;
  const mapCy = canvasH * 0.58;

  const isLoopRoute = customTrack
    ? customTrack.isLoop
    : hud.race
      ? hud.race.type === 'circuit' ||
        hud.race.type === 'knockout' ||
        hud.race.type === 'endurance'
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

      // 1. Deep Obsidian Urban Map Base Background
      ctx.fillStyle = '#090c12';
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
          const w = e.isShortcut ? roadPxWidth * 0.82 : e.isHighway ? roadPxWidth * 1.18 : roadPxWidth;
          strokeWorldPolyline(
            e.points,
            e.zoneType === 'basement'
              ? 'rgba(52, 211, 153, 0.78)'
              : e.isShortcut
                ? 'rgba(245, 158, 11, 0.82)'
                : e.isEscapeBridge
                  ? 'rgba(255, 42, 68, 0.72)'
                  : e.isBridge
                    ? 'rgba(34, 242, 255, 0.65)'
                    : 'rgba(186, 198, 214, 0.52)',
            w + 2.2,
          );
        }
        for (const e of visibleEdges) {
          const w = e.isShortcut ? roadPxWidth * 0.82 : e.isHighway ? roadPxWidth * 1.18 : roadPxWidth;
          strokeWorldPolyline(
            e.points,
            e.zoneType === 'basement'
              ? '#0b1e24'
              : e.isShortcut
                ? '#2d1e0a'
                : e.isTunnel
                  ? '#172338'
                  : e.isHighway
                    ? '#434f61'
                    : '#2d3746',
            w,
          );
        }
        for (const e of visibleEdges) {
          if (e.zoneType === 'basement') {
            strokeWorldPolyline(e.points, 'rgba(52, 211, 153, 0.92)', 1.8, [5, 4]);
          } else if (e.isShortcut) {
            strokeWorldPolyline(e.points, 'rgba(253, 224, 71, 0.92)', 1.6, [5, 5]);
          } else if (e.isTunnel) {
            strokeWorldPolyline(e.points, 'rgba(34, 242, 255, 0.72)', 1.6, [6, 5]);
          } else {
            strokeWorldPolyline(e.points, 'rgba(226, 232, 240, 0.28)', 0.9, [6, 7]);
          }
        }

        for (const node of ROCKPORT_NODES) {
          if (node.isEscapeBridge) continue;
          const dSq = (node.x - cam.x) ** 2 + (node.z - cam.z) ** 2;
          if (dSq > viewRadSq) continue;
          const [nx, ny] = toMini(node.x, node.z);
          if (nx < -24 || nx > canvasW + 24 || ny < -24 || ny > canvasH + 24) continue;
          ctx.beginPath();
          ctx.arc(nx, ny, roadPxWidth * 0.54, 0, Math.PI * 2);
          ctx.fillStyle = '#384354';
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

      // 4. Active Route Path: Blazing Crimson-Red GPS Route Ribbon with Glow (matching tactical street GPS)
      const isActiveRace = !!curHud.race;
      const ribbonHex = '#FF242E';
      const ribbonGlow = 'rgba(255, 36, 46, 0.48)';
      const ribbonBehind = 'rgba(255, 36, 46, 0.44)';

      if (curSliced.behind.length >= 2) {
        if (isActiveRace) {
          strokeWorldPolyline(curSliced.behind, ribbonGlow, 6.8);
          strokeWorldPolyline(curSliced.behind, ribbonBehind, 3.4);
        } else {
          strokeWorldPolyline(curSliced.behind, 'rgba(255, 36, 46, 0.34)', 3.0);
        }
      }
      if (curSliced.ahead.length >= 2) {
        strokeWorldPolyline(curSliced.ahead, ribbonGlow, isActiveRace ? 10.6 : 9.4);
        strokeWorldPolyline(curSliced.ahead, ribbonHex, isActiveRace ? 4.6 : 4.2);
        strokeWorldPolyline(curSliced.ahead, '#ffd4d6', 1.4);
      }

      // Animated forward-flowing directional arrows gliding along the official active race path
      if (isActiveRace && curHud.activeRoutePoints.length >= 2) {
        const rPts = curHud.activeRoutePoints;
        const stepDist = 52;
        const flowOffset = ((performance.now() * 0.036) % stepDist);
        let acc = 0;
        let nextTarget = flowOffset;
        for (let ri = 1; ri < rPts.length; ri++) {
          const a = rPts[ri - 1];
          const b = rPts[ri];
          const segDx = b.x - a.x;
          const segDz = b.z - a.z;
          const segLen = Math.hypot(segDx, segDz);
          if (segLen < 0.5) continue;
          while (nextTarget <= acc + segLen) {
            const frac = (nextTarget - acc) / segLen;
            const wx = a.x + segDx * frac;
            const wz = a.z + segDz * frac;
            const [ax, ay] = toMini(wx, wz);
            if (ax >= -10 && ax <= canvasW + 10 && ay >= -10 && ay <= canvasH + 10) {
              const ux = segDx / segLen;
              const uz = segDz / segLen;
              const [bx, by] = toMini(wx + ux * 16, wz + uz * 16);
              const ang = Math.atan2(by - ay, bx - ax);
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(ang);
              ctx.beginPath();
              ctx.moveTo(4.6, 0);
              ctx.lineTo(-2.4, -3.1);
              ctx.lineTo(-0.5, 0);
              ctx.lineTo(-2.4, 3.1);
              ctx.closePath();
              ctx.fillStyle = '#FFFFFF';
              ctx.fill();
              ctx.strokeStyle = ribbonHex;
              ctx.lineWidth = 1.05;
              ctx.stroke();
              ctx.restore();
            }
            nextTarget += stepDist;
          }
          acc += segLen;
        }
      }

      if (curAnalysis) {
        for (const corner of curAnalysis.corners) {
          if (corner.brakingSegment.length >= 2) {
            strokeWorldPolyline(corner.brakingSegment, '#F59E0B', 4.4, [5, 3]);
          }
          if (corner.apexSegment.length >= 2) {
            strokeWorldPolyline(
              corner.apexSegment,
              corner.kind === 'chicane' ? '#e879f9' : '#F59E0B',
              4.4,
            );
          }
          const [ax, ay] = toMini(corner.x, corner.z);
          if (ax >= -16 && ax <= canvasW + 16 && ay >= -16 && ay <= canvasH + 16) {
            ctx.beginPath();
            ctx.arc(ax, ay, 3.4, 0, Math.PI * 2);
            ctx.fillStyle = '#06090f';
            ctx.fill();
            ctx.strokeStyle = '#F59E0B';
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

        if (!isActiveRace) {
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
            ctx.strokeStyle = arr.isCornerExit ? '#F59E0B' : '#38BDF8';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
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
          ctx.fillStyle = '#F59E0B';
          ctx.fill();
          ctx.strokeStyle = '#F59E0B';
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
          ctx.fillStyle = '#F59E0B';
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
          if (m.isBoss) {
            // Distinct Crimson Target Reticle + Directional Arrow + Gold Crown for Blacklist Bosses
            ctx.beginPath();
            ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(230, 46, 45, 0.24)';
            ctx.fill();
            ctx.strokeStyle = '#E62E2D';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            // Crosshair ticks
            ctx.beginPath();
            ctx.moveTo(-11.2, 0);
            ctx.lineTo(-7.2, 0);
            ctx.moveTo(7.2, 0);
            ctx.lineTo(11.2, 0);
            ctx.moveTo(0, -11.2);
            ctx.lineTo(0, -7.2);
            ctx.moveTo(0, 7.2);
            ctx.lineTo(0, 11.2);
            ctx.strokeStyle = '#FCA5A5';
            ctx.lineWidth = 1.1;
            ctx.stroke();

            // Directional Boss Arrow
            ctx.save();
            ctx.rotate(relRad);
            ctx.beginPath();
            ctx.moveTo(0, -7.2);
            ctx.lineTo(-5.0, 5.2);
            ctx.lineTo(0, 2.5);
            ctx.lineTo(5.0, 5.2);
            ctx.closePath();
            ctx.fillStyle = '#E62E2D';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.restore();

            // Crisp miniature crown glyph above reticle
            ctx.beginPath();
            ctx.moveTo(-4.4, -10.5);
            ctx.lineTo(-3.4, -14.0);
            ctx.lineTo(-1.2, -12.0);
            ctx.lineTo(0, -14.8);
            ctx.lineTo(1.2, -12.0);
            ctx.lineTo(3.4, -14.0);
            ctx.lineTo(4.4, -10.5);
            ctx.closePath();
            ctx.fillStyle = '#F59E0B';
            ctx.fill();
            ctx.strokeStyle = '#090D16';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          } else {
            // Color-coded directional arrow for each street rival
            ctx.rotate(relRad);
            ctx.beginPath();
            ctx.moveTo(0, -6.6);
            ctx.lineTo(-4.7, 5.0);
            ctx.lineTo(0, 2.3);
            ctx.lineTo(4.7, 5.0);
            ctx.closePath();
            ctx.fillStyle = m.color || '#F59E0B';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          ctx.restore();
        } else if (m.kind === 'checkpoint' || m.kind === 'bridge') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#06090f';
          ctx.strokeStyle = m.kind === 'bridge' ? '#F59E0B' : '#F59E0B';
          ctx.lineWidth = 2.1;
          ctx.fillRect(-4.8, -4.8, 9.6, 9.6);
          ctx.strokeRect(-4.8, -4.8, 9.6, 9.6);
          ctx.restore();
        } else if (m.kind === 'gps') {
          ctx.beginPath();
          ctx.arc(mx, my, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 240, 255, 0.24)';
          ctx.fill();
          ctx.strokeStyle = '#F59E0B';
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
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.restore();
        } else if (m.kind === 'safehouse') {
          // Crisp Emerald House / Garage Icon on live GPS minimap
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
          ctx.fillStyle = '#071a14';
          ctx.fill();
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Pitched garage roof + bay door
          ctx.beginPath();
          ctx.moveTo(0, -4.1);
          ctx.lineTo(4.2, -0.5);
          ctx.lineTo(3.0, -0.5);
          ctx.lineTo(3.0, 3.6);
          ctx.lineTo(-3.0, 3.6);
          ctx.lineTo(-3.0, -0.5);
          ctx.lineTo(-4.2, -0.5);
          ctx.closePath();
          ctx.fillStyle = '#10b981';
          ctx.fill();
          ctx.fillStyle = '#071a14';
          ctx.fillRect(-1.5, 0.7, 3.0, 2.9);
          ctx.restore();
        } else if (m.kind === 'hide') {
          // Crisp Amber / Cyan Shield-Roof Covered Shed Icon on live GPS minimap
          const shedAccent =
            curHud.pursuit.stage === 'cooldown' || curHud.pursuit.stage === 'evade'
              ? '#06b6d4'
              : '#f59e0b';
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
          ctx.fillStyle = '#0b1018';
          ctx.fill();
          ctx.strokeStyle = shedAccent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Roof overhang + stealth bay pillars
          ctx.beginPath();
          ctx.moveTo(-3.4, -0.4);
          ctx.lineTo(0, -3.2);
          ctx.lineTo(3.4, -0.4);
          ctx.strokeStyle = shedAccent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = shedAccent;
          ctx.fillRect(-2.4, 0.2, 1.1, 2.5);
          ctx.fillRect(1.3, 0.2, 1.1, 2.5);
          ctx.restore();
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
        } else if (m.kind === 'police_station') {
          // Crisp Rockport PD Shield Pin on live GPS minimap
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.moveTo(0, -7.2);
          ctx.lineTo(6.2, -4.4);
          ctx.lineTo(5.6, 1.8);
          ctx.lineTo(0, 7.2);
          ctx.lineTo(-5.6, 1.8);
          ctx.lineTo(-6.2, -4.4);
          ctx.closePath();
          ctx.fillStyle = '#1d4ed8';
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 6.5px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PD', 0, 0.5);
          ctx.restore();
        } else if (m.kind === 'speedtrap') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#0B0C0E';
          ctx.strokeStyle = '#E62E2D';
          ctx.lineWidth = 1.5;
          ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
          ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
          ctx.fillStyle = '#F4F5F7';
          ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
          ctx.restore();
        } else if (m.kind === 'driftzone') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([2.5, 2]);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
          ctx.fillStyle = '#F59E0B';
          ctx.fill();
          ctx.restore();
        } else if (m.kind === 'ramp') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.moveTo(0, -4.6);
          ctx.lineTo(4.2, 3.4);
          ctx.lineTo(0, 1.4);
          ctx.lineTo(-4.2, 3.4);
          ctx.closePath();
          ctx.fillStyle = '#F59E0B';
          ctx.fill();
          ctx.restore();
        } else if (m.kind === 'billboard') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.fillStyle = '#E62E2D';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.4;
          ctx.fillRect(-4.6, -3.2, 9.2, 6.4);
          ctx.strokeRect(-4.6, -3.2, 9.2, 6.4);
          ctx.fillStyle = '#F4F5F7';
          ctx.fillRect(-2.4, -1.0, 4.8, 2.0);
          ctx.restore();
        } else if (m.kind === 'gas') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.beginPath();
          ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#062c22';
          ctx.fill();
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#34d399';
          ctx.fillRect(-2.1, -2.5, 4.2, 5.0);
          ctx.fillStyle = '#062c22';
          ctx.fillRect(-1.2, -1.6, 2.4, 1.8);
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
      ctx.strokeStyle = '#F59E0B';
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

      {/* Subtle Dynamic Speed Vignette intensifying gently above 120 KM/H */}
      {hud.speedKmh > 115 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(0.68, (hud.speedKmh - 115) / 210),
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(11,12,14,0) 56%, rgba(11,12,14,0.82) 100%)',
          }}
        />
      )}

      {/* Radial Nitrous (N2O) Speed-Streak & Tunnel-Vision Vignette Overlay */}
      {hud.nitrousActive && hud.speedKmh > 45 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none overflow-hidden transition-opacity duration-100"
          style={{ opacity: Math.min(0.92, 0.48 + highSpeedRatio * 0.44) }}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 50%, rgba(0,240,255,0) 44%, rgba(0,210,255,0.16) 76%, rgba(245,158,11,0.34) 100%)',
            }}
          />
          <div
            className="absolute inset-[-12%]"
            style={{
              background:
                'repeating-conic-gradient(from 0deg at 50% 50%, rgba(125,249,255,0.22) 0deg 0.8deg, transparent 0.8deg 5.6deg, rgba(251,191,36,0.16) 5.6deg 6.2deg, transparent 6.2deg 11deg)',
              maskImage:
                'radial-gradient(ellipse at 50% 50%, transparent 46%, rgba(0,0,0,0.45) 70%, black 96%)',
              WebkitMaskImage:
                'radial-gradient(ellipse at 50% 50%, transparent 46%, rgba(0,0,0,0.45) 70%, black 96%)',
            }}
          />
        </div>
      )}

      {/* Tactical Speedbreaker ([X] / [CTRL]) Amber-Tinted Radial Focus Vignette Overlay */}
      {hud.speedbreakerActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(245,158,11,0) 40%, rgba(217,119,6,0.22) 76%, rgba(180,83,9,0.48) 100%)',
            boxShadow: 'inset 0 0 90px rgba(245, 158, 11, 0.34)',
          }}
        >
          <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-[#140d04]/90 border border-[#F59E0B]/75 px-4 py-1 flex items-center gap-2.5">
            <span className="w-1.5 h-1.5 bg-[#F59E0B]" />
            <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.22em] text-[#F59E0B]">
              SPEEDBREAKER · {((hud.timeScale ?? 0.3) * 100).toFixed(0)}% TIME
            </span>
          </div>
        </div>
      )}

      {/* Context-Sensitive Slow-Motion Cinematic Cutaway Letterbox & Lower-Third Callout */}
      {hud.cinematicCut?.active && !hud.standoff?.active && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
          {hud.cinematicCut.letterbox ? (
            <div className="h-[max(6.5vh,42px)] w-full bg-[#07080A] border-b border-white/12 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2 h-2"
                  style={{
                    backgroundColor:
                      hud.cinematicCut.kind === 'police_spot' || hud.cinematicCut.kind === 'takedown'
                        ? '#E62E2D'
                        : '#F59E0B',
                  }}
                />
                <span
                  className="font-mono-num text-[11px] font-bold uppercase tracking-[0.22em]"
                  style={{
                    color:
                      hud.cinematicCut.kind === 'police_spot' || hud.cinematicCut.kind === 'takedown'
                        ? '#E62E2D'
                        : '#F59E0B',
                  }}
                >
                  {hud.cinematicCut.label}
                </span>
              </div>
              <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E]">
                {hud.cinematicCut.kind === 'takedown'
                  ? `TAKEDOWN IMPACT CAM · ${Math.round((hud.timeScale ?? 0.35) * 100)}%`
                  : `ROCKPORT LIVE CAM · ${Math.round((hud.timeScale ?? 0.35) * 100)}%`}
              </span>
            </div>
          ) : (
            <div />
          )}

          {hud.cinematicCut.letterbox ? (
            <div className="h-[max(6.5vh,42px)] w-full bg-[#07080A] border-t border-white/12 px-6 flex items-center justify-center">
              {hud.cinematicCut.subtitle && (
                <span className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.14em] text-[#F4F5F7] truncate">
                  {hud.cinematicCut.subtitle}
                </span>
              )}
            </div>
          ) : (
            <div className="mb-24 self-center bg-[#090d15]/92 border-l-4 border-l-[#F59E0B] border-y border-r border-white/15 px-4 py-1.5 flex items-center gap-3">
              <span className="font-display font-bold text-sm uppercase tracking-[0.14em] text-[#F59E0B]">
                {hud.cinematicCut.label}
              </span>
              {hud.cinematicCut.subtitle && (
                <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#F4F5F7]">
                  {hud.cinematicCut.subtitle}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOP BAR: Minimal Hairline Utility Strip (Left) | Weather + Zone Banner (Center) | Camera + Pause (Right) */}
      <div className="relative flex items-start justify-between gap-2">
        {/* Top-Left Stack: Minimal Action Bar + Optional Opening Shakedown Objective Card */}
        <div className="flex flex-col items-start gap-2 shrink-0">
        <div className="pointer-events-auto flex items-center glass-panel chamfer-4 overflow-hidden divide-x divide-white/10">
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
            title="Open Rockport City Map (M / Tab)"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#F59E0B]" />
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
                <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span className="hidden lg:inline">Blacklist</span>
              </button>
              <button
                onClick={onTriggerPursuit}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:text-white hover:bg-[#F59E0B]/20 transition-colors cursor-pointer whitespace-nowrap"
                title="Start Police Pursuit (P)"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#F59E0B]" />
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
              <Upload className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Upload</span>
            </button>
          )}
          {(hud.race || hud.pursuit.stage !== 'none') && !hud.race?.isPrologueSabotage && (
            <button
              onClick={onCancelActivity}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-[#F59E0B]/20 transition-colors cursor-pointer whitespace-nowrap"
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
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#F59E0B]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {openingMission?.active && !hud.race && hud.pursuit.stage === 'none' && (
          <div className="pointer-events-auto w-[275px] bg-[#080c15]/92 border border-white/14 rounded-none px-3.5 py-2.5 shadow-lg">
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
                <span className={`truncate ${openingMission.waypointDone ? 'text-emerald-400 line-through' : 'text-amber-300'}`}>
                  Reach {openingMission.waypointLabel}
                </span>
                {openingMission.waypointDone ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="font-mono-num text-amber-300 shrink-0">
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

        {/* Compact Live Free-Roam Blacklist 15 Three-Pillar Tracker */}
        {!openingMission?.active &&
          !hud.race &&
          hud.pursuit.stage === 'none' &&
          activeBlacklistTarget &&
          activeBlacklistProgress && (
            <button
              type="button"
              onClick={() =>
                onOpenBlacklist ? onOpenBlacklist() : onOpenSafehouse('blacklist')
              }
              title="Open Blacklist 15 Dossier (Hotkey: B)"
              className="pointer-events-auto w-[252px] text-left glass-panel chamfer-4 px-3 py-2.5 hover:border-[#E62E2D]/70 transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-num text-[10px] font-bold text-[#E62E2D] shrink-0">
                    #{String(activeBlacklistTarget.rank).padStart(2, '0')}
                  </span>
                  <span className="font-display font-bold text-xs uppercase tracking-[0.08em] text-[#F4F5F7] truncate">
                    {activeBlacklistTarget.name}
                  </span>
                </div>
                <span
                  className={`font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] shrink-0 ${
                    activeBlacklistProgress.canChallenge ? 'text-[#10B981]' : 'text-[#8A909E]'
                  }`}
                >
                  {activeBlacklistProgress.canChallenge ? 'READY [B]' : '[B]'}
                </span>
              </div>
              <div className="space-y-1">
                {[
                  {
                    label: 'WINS',
                    val: `${activeBlacklistProgress.winsCurrent}/${activeBlacklistProgress.winsRequired}`,
                    pct: Math.min(
                      100,
                      (activeBlacklistProgress.winsCurrent /
                        Math.max(1, activeBlacklistProgress.winsRequired)) *
                        100,
                    ),
                    met: activeBlacklistProgress.winsMet,
                  },
                  {
                    label: 'MILESTONES',
                    val: `${activeBlacklistProgress.milestonesDone}/${activeBlacklistProgress.milestonesRequired}`,
                    pct: Math.min(
                      100,
                      (activeBlacklistProgress.milestonesDone /
                        Math.max(1, activeBlacklistProgress.milestonesRequired)) *
                        100,
                    ),
                    met: activeBlacklistProgress.milestonesMet,
                  },
                  {
                    label: 'BOUNTY',
                    val: `${activeBlacklistProgress.bountyCurrent.toLocaleString()}/${activeBlacklistProgress.bountyRequired.toLocaleString()}`,
                    pct: Math.min(
                      100,
                      (activeBlacklistProgress.bountyCurrent /
                        Math.max(1, activeBlacklistProgress.bountyRequired)) *
                        100,
                    ),
                    met: activeBlacklistProgress.bountyMet,
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-0.5">
                    <div className="flex items-center justify-between font-mono-num text-[9px]">
                      <span className={row.met ? 'text-[#10B981]' : 'text-[#8A909E]'}>
                        {row.label}
                      </span>
                      <span className={row.met ? 'text-[#10B981] font-bold' : 'text-[#F4F5F7]'}>
                        {row.val}
                      </span>
                    </div>
                    <div className="h-[3px] bg-white/10">
                      <div
                        className={`h-full transition-all duration-300 ${
                          row.met ? 'bg-[#10B981]' : 'bg-[#E62E2D]'
                        }`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {activeBlacklistProgress.categoryChecklist.length > 0 && (
                <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                  {activeBlacklistProgress.categoryChecklist.map((cat) => (
                    <span
                      key={cat.type}
                      className={`px-1.5 py-0.5 font-mono-num text-[8px] font-bold uppercase tracking-[0.1em] border ${
                        cat.done
                          ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                          : 'bg-white/[0.03] border-white/12 text-[#8A909E]'
                      }`}
                    >
                      {cat.done ? '✓ ' : ''}
                      {cat.short}
                    </span>
                  ))}
                </div>
              )}
            </button>
          )}
        </div>

        {/* TOP-CENTER: Weather & Time-of-Day Toggle Bar + Fading Zone Banner + Active Event Telemetry */}
        <div className="flex flex-col items-center gap-2 max-w-[540px] flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {/* Dynamic Day / Night / Rain Weather Toggle Bar */}
            {hud.weather && (
              <div
                className="pointer-events-auto flex items-center glass-panel chamfer-4 overflow-hidden divide-x divide-white/10"
                title="Switch Time & Weather (Hotkey: T)"
              >
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 whitespace-nowrap">
                  {hud.weather.isRaining ? (
                    <CloudRain className="w-3.5 h-3.5 text-[#8A909E]" />
                  ) : hud.weather.phase === 'day' ? (
                    <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
                  ) : hud.weather.phase === 'sunset' ? (
                    <Sunset className="w-3.5 h-3.5 text-[#F59E0B]" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-[#F4F5F7]" />
                  )}
                  <span className="text-[11px] font-mono-num font-semibold text-[#F4F5F7]">
                    {hud.weather.clockText}
                  </span>
                </div>
                {onSetWeatherMode && (
                  <div className="flex items-center">
                    {(
                      [
                        { id: 'day', label: 'DAY' },
                        { id: 'night', label: 'NIGHT' },
                        { id: 'rain', label: 'RAIN' },
                        { id: 'auto', label: 'AUTO' },
                      ] as const
                    ).map((opt) => {
                      const active = hud.weather.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => onSetWeatherMode(opt.id)}
                          className={`px-2.5 py-1.5 text-[10px] font-mono-num uppercase tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#E62E2D] text-[#F4F5F7] font-bold'
                              : 'text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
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

            {/* Compact Police Proximity Indicator */}
            {hud.radarProximity > 0.08 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 glass-panel border-[#E62E2D]/50 chamfer-4">
                <div className="flex items-center gap-[2px]">
                  {Array.from({ length: radarSegments }).map((_, i) => {
                    const distFromCenter =
                      i < radarSegments / 2 ? radarSegments / 2 - 1 - i : i - radarSegments / 2;
                    const lit = distFromCenter < litRadar;
                    return (
                      <span
                        key={`rad_${i}`}
                        className="w-[3px] h-[7px]"
                        style={{
                          backgroundColor: lit
                            ? distFromCenter >= 5
                              ? '#E62E2D'
                              : '#F59E0B'
                            : 'rgba(255, 255, 255, 0.14)',
                        }}
                      />
                    );
                  })}
                </div>
                <span className="text-[10px] font-mono-num font-bold text-[#E62E2D]">PD</span>
              </div>
            )}
          </div>

          {/* Crisp Editorial Current Zone Hairline Strip */}
          <div
            className={`transition-all duration-400 flex flex-col items-center ${
              zoneBannerVisible ? 'opacity-100 translate-y-0' : 'opacity-70 -translate-y-0.5'
            }`}
          >
            <div className="glass-panel chamfer-4 px-4 py-1 flex items-center gap-2.5 whitespace-nowrap">
              <span className="w-1.5 h-1.5 bg-[#E62E2D]" />
              <span className="font-display font-bold text-xs sm:text-sm uppercase tracking-[0.2em] text-[#F4F5F7]">
                {displayedZone}
              </span>
              {hud.streetName && (
                <>
                  <span className="text-white/20">/</span>
                  <span className="text-[10px] font-mono-num uppercase tracking-[0.14em] text-[#8A909E]">
                    {hud.streetName}
                  </span>
                </>
              )}
              {hud.difficulty && hud.difficulty !== 'cruiser' && (
                <>
                  <span className="text-white/20">/</span>
                  <span
                    className={`text-[10px] font-mono-num font-bold uppercase tracking-[0.14em] ${
                      hud.difficulty === 'hardcore' ? 'text-[#E62E2D]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {hud.difficulty === 'hardcore' ? 'HARDCORE' : 'STREET PRO'}
                  </span>
                </>
              )}
            </div>
          </div>

          {hud.freeLookActive && (
            <div className="px-3 py-1 bg-[#090d15]/90 border border-[#F59E0B]/45 rounded-none text-[10px] font-mono-num text-[#FCD34D] tracking-wide whitespace-nowrap">
              {hud.freeLookLocked
                ? '360° ORBIT LOCKED · Drag / Q·E / Scroll · Press C or 360° to exit'
                : '360° FREE-LOOK · Drag / Q·E / Scroll'}
            </div>
          )}

          {/* Active Race Telemetry Bar */}
          {hud.race && (
            <div className="w-full glass-panel corner-brackets chamfer-4 px-4 py-2.5">
              {hud.race.bossSeriesTotal && hud.race.bossSeriesTotal > 1 && (
                <div className="mb-1.5 pb-1 border-b border-white/10 flex items-center justify-between gap-2 font-mono-num text-[10px] uppercase tracking-[0.18em]">
                  <span className="text-[#E62E2D] font-bold truncate">
                    {hud.race.bossRivalRank === 1
                      ? 'BLACKLIST #01 · RAZOR GRAND FINALE'
                      : `BLACKLIST #${String(hud.race.bossRivalRank ?? 0).padStart(2, '0')} · ${hud.race.bossRivalName ?? 'RIVAL'}`}
                  </span>
                  <span className="text-[#F59E0B] font-bold shrink-0">
                    RACE {hud.race.bossSeriesLeg ?? 1} / {hud.race.bossSeriesTotal}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  {!hud.race.isFinalEscape &&
                    !hud.race.isChallenge &&
                    hud.race.type !== 'tollbooth' &&
                    hud.race.type !== 'timeTrial' &&
                    hud.race.type !== 'bountyRun' &&
                    hud.race.type !== 'takedown' && (
                      <span className="font-display font-bold text-2xl leading-none text-[#E62E2D] tabular-nums">
                        {ordinalPos(hud.race.position)}
                        <span className="text-xs text-[#8A909E]">/{hud.race.totalRacers}</span>
                      </span>
                    )}
                  {(hud.race.type === 'bountyRun' || hud.race.type === 'takedown') && (
                    <span
                      className={`font-mono-num text-[10px] font-bold uppercase tracking-[0.16em] px-2 py-0.5 border shrink-0 ${
                        hud.race.type === 'takedown'
                          ? 'bg-[#E62E2D]/18 border-[#E62E2D]/60 text-[#E62E2D]'
                          : 'bg-[#F59E0B]/18 border-[#F59E0B]/60 text-[#F59E0B]'
                      }`}
                    >
                      {hud.race.type === 'takedown' ? 'PD TAKEDOWN' : 'BOUNTY RUN'}
                    </span>
                  )}
                  <span className="font-display font-bold text-base tracking-[0.08em] text-[#F4F5F7] uppercase truncate">
                    {hud.race.eventName}
                  </span>
                </div>
                <span
                  className={`font-mono-num font-bold text-sm shrink-0 ${
                    (hud.race.type === 'tollbooth' ||
                      hud.race.type === 'bountyRun' ||
                      hud.race.type === 'takedown') &&
                    hud.race.timeRemainingSec < 25
                      ? 'text-[#E62E2D]'
                      : 'text-[#F4F5F7]'
                  }`}
                >
                  {hud.race.type === 'tollbooth' ||
                  hud.race.type === 'bountyRun' ||
                  hud.race.type === 'takedown'
                    ? formatTime(hud.race.timeRemainingSec)
                    : formatTime(hud.race.elapsedSec)}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-4 text-[11px] font-mono-num text-[#8A909E]">
                {hud.race.isFinalEscape ? (
                  <>
                    <span className="text-[#E62E2D] font-bold">FINAL ESCAPE · OLD ROCKPORT BRIDGE</span>
                    <span className="text-[#F59E0B]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.isChallenge && hud.race.challengeObjectiveText ? (
                  <>
                    <span className="truncate text-[#F4F5F7]">{hud.race.challengeObjectiveText}</span>
                    <span className="text-[#F59E0B] shrink-0">{hud.race.challengeProgressText}</span>
                  </>
                ) : hud.race.type === 'speedtrap' ? (
                  <>
                    <span className="text-[#F4F5F7]">TOTAL {hud.race.speedtrapTotalMph} MPH</span>
                    <span>RIVAL {hud.race.bestSpeedtrapRivalMph} MPH</span>
                  </>
                ) : hud.race.type === 'tollbooth' ? (
                  <>
                    <span>
                      TOLL {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                    </span>
                    <span className="text-[#F59E0B]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.type === 'drift' ? (
                  <>
                    <span className="text-[#a855f7] font-bold">
                      BANKED {(hud.race.driftBankedScore ?? 0).toLocaleString()} PTS
                    </span>
                    <span className="text-[#F4F5F7]">
                      TARGET {(hud.race.driftTargetScore ?? 18000).toLocaleString()}
                    </span>
                    <span className="text-[#8A909E]">
                      RIVAL {(hud.race.driftRivalScore ?? 0).toLocaleString()}
                    </span>
                  </>
                ) : hud.race.type === 'timeTrial' ? (
                  <>
                    <span className="text-[#F4F5F7]">
                      SECTOR S{hud.race.sectorIndex ?? 1}/{hud.race.sectorTotal ?? 4}
                    </span>
                    <span
                      className={
                        hud.race.sectorDeltaSec == null
                          ? 'text-[#8A909E]'
                          : hud.race.sectorDeltaSec <= 0
                            ? 'text-[#10B981] font-bold'
                            : 'text-[#E62E2D] font-bold'
                      }
                    >
                      {hud.race.sectorDeltaSec == null
                        ? 'SPLIT --.-s'
                        : `${hud.race.sectorDeltaSec <= 0 ? '' : '+'}${hud.race.sectorDeltaSec.toFixed(1)}s`}
                    </span>
                    <span className="text-[#F59E0B]">
                      GOLD {formatTime(hud.race.targetGoldTimeSec ?? 76)}
                    </span>
                  </>
                ) : hud.race.type === 'endurance' ? (
                  <>
                    <span className="text-[#3b82f6] font-bold">
                      ENDURANCE · LAP {hud.race.lap}/{hud.race.totalLaps}
                    </span>
                    <span className="text-[#F4F5F7]">
                      {hud.race.enduranceProgressPct ?? 0}% COMPLETE
                    </span>
                    <span className="text-[#F59E0B]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.type === 'duel' ? (
                  <>
                    <span className="text-[#E62E2D] font-bold">1V1 HEAD-TO-HEAD DUEL</span>
                    <span
                      className={
                        (hud.race.duelGapM ?? 0) >= 0
                          ? 'text-[#10B981] font-bold'
                          : 'text-[#E62E2D] font-bold'
                      }
                    >
                      GAP {(hud.race.duelGapM ?? 0) >= 0 ? '+' : ''}
                      {hud.race.duelGapM ?? 0}m
                    </span>
                    <span className="text-[#F59E0B]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.type === 'bountyRun' ? (
                  <>
                    <span className="text-[#F59E0B] font-bold tabular-nums">
                      BOUNTY {(hud.race.bountyCurrent ?? 0).toLocaleString()} /{' '}
                      {(hud.race.bountyTarget ?? 5000).toLocaleString()}
                    </span>
                    <span className="text-[#60A5FA] truncate">
                      {hud.race.dispatchPrecinctName ?? 'ROCKPORT PD DISPATCH'}
                    </span>
                  </>
                ) : hud.race.type === 'takedown' ? (
                  <>
                    <span className="text-[#E62E2D] font-bold tabular-nums">
                      CRUISERS BLASTED {hud.race.takedownsDone ?? 0} / {hud.race.takedownsTarget ?? 2}
                    </span>
                    <span className="text-[#60A5FA] truncate">
                      {hud.race.dispatchPrecinctName ?? 'ROCKPORT PD DISPATCH'}
                    </span>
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
                    <span className="text-[#F59E0B]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                )}
              </div>

              {hud.race.type === 'bountyRun' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 space-y-1.5 text-[10px] font-mono-num">
                  <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.race.pursuitEventPhase === 'evade' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((hud.race.bountyCurrent ?? 0) /
                              Math.max(1, hud.race.bountyTarget ?? 5000)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={
                        hud.race.pursuitEventPhase === 'evade'
                          ? 'text-[#10B981] font-bold uppercase tracking-[0.12em]'
                          : 'text-[#CBD5E1]'
                      }
                    >
                      {hud.race.pursuitEventPhase === 'evade'
                        ? 'TARGET MET — EVADE PD OR DOCK IN A SAFEHOUSE TO BANK!'
                        : 'SMASH ROADBLOCKS & PURSUIT BREAKERS TO RACK UP BOUNTY'}
                    </span>
                  </div>
                </div>
              )}

              {hud.race.type === 'takedown' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 space-y-1.5 text-[10px] font-mono-num">
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: Math.max(1, hud.race.takedownsTarget ?? 2) }).map(
                      (_, idx) => {
                        const cleared = idx < (hud.race?.takedownsDone ?? 0);
                        return (
                          <div
                            key={idx}
                            className={`h-2 flex-1 transition-colors duration-200 ${
                              cleared
                                ? hud.race?.pursuitEventPhase === 'evade'
                                  ? 'bg-[#10B981]'
                                  : 'bg-[#E62E2D]'
                                : 'bg-white/12'
                            }`}
                          />
                        );
                      },
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={
                        hud.race.pursuitEventPhase === 'evade'
                          ? 'text-[#10B981] font-bold uppercase tracking-[0.12em]'
                          : 'text-[#CBD5E1]'
                      }
                    >
                      {hud.race.pursuitEventPhase === 'evade'
                        ? 'ALL CRUISERS BLASTED — EVADE ROCKPORT PD TO WIN!'
                        : 'RAM, WALL-SHUNT, OR DROP PURSUIT BREAKERS ON PD CRUISERS'}
                    </span>
                  </div>
                </div>
              )}

              {hud.race.type === 'drift' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] font-mono-num">
                  {(hud.race.driftWallResetFlash ?? 0) > 0.05 ? (
                    <span className="text-[#E62E2D] font-bold uppercase tracking-[0.14em]">
                      WALL IMPACT — UNBANKED COMBO WIPED!
                    </span>
                  ) : hud.driftScore > 20 ? (
                    <span className="text-[#F59E0B] font-bold">
                      LIVE COMBO +{hud.driftScore.toLocaleString()} ×{hud.driftMultiplier.toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-[#8A909E]">
                      PITCH WIDE [SPACE] · BANK CLEANLY ON EXIT
                    </span>
                  )}
                  <span className="text-[#8A909E]">
                    CP {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                  </span>
                </div>
              )}

              {hud.race.isPrologueSabotage && (
                <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num">
                  <span className="font-bold text-[#F59E0B] uppercase tracking-[0.14em]">
                    PINK-SLIP STAKES · WINNER TAKES LOSER&apos;S CAR
                  </span>
                  {onSkipPrologue && (
                    <button
                      type="button"
                      onClick={onSkipPrologue}
                      className="pointer-events-auto border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F5F7] hover:border-[#E62E2D] cursor-pointer"
                    >
                      SKIP PROLOGUE
                    </button>
                  )}
                </div>
              )}

              {hud.race.type === 'drag' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 space-y-1.5 text-[11px] font-mono-num">
                  <div className="flex items-center justify-between gap-3">
                    {/* 3-Light Drag Launch Tree */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {[1, 2, 3].map((stage) => {
                        const cur = hud.race?.dragLightStage ?? 3;
                        const lit = cur >= stage;
                        const color =
                          stage === 3
                            ? lit
                              ? '#10B981'
                              : 'rgba(255,255,255,0.12)'
                            : lit
                              ? '#F59E0B'
                              : 'rgba(255,255,255,0.12)';
                        return (
                          <span
                            key={stage}
                            className="w-2.5 h-2.5 rounded-full border border-white/20"
                            style={{ backgroundColor: color }}
                          />
                        );
                      })}
                      <span
                        className={
                          hud.race.dragShiftZone === 'perfect'
                            ? 'ml-1 text-[#10B981] font-bold'
                            : hud.race.dragShiftZone === 'overrev'
                              ? 'ml-1 text-[#E62E2D] font-bold'
                              : 'ml-1 text-[#F59E0B]'
                        }
                      >
                        {hud.race.dragShiftFeedback ||
                          (hud.race.dragShiftZone === 'perfect'
                            ? 'PERFECT SHIFT WINDOW — HIT [E] / ↑!'
                            : hud.race.dragShiftZone === 'overrev'
                              ? 'OVER-REV REDLINE — SHIFT [E] / ↑ NOW!'
                              : hud.race.dragShiftZone === 'good'
                                ? 'GOOD SHIFT ZONE — [E] UP · [Q] DOWN'
                                : 'MANUAL SHIFT — [E]/↑ UP · [Q]/↓ DOWN')}
                      </span>
                    </div>
                    <span className="text-[#F4F5F7] font-bold shrink-0">GEAR {hud.gear}/6</span>
                  </div>

                  {/* RPM Shift-Light Strip (Early -> Good -> Perfect Green -> Over-Rev Red) */}
                  <div className="grid grid-cols-16 gap-[2px]">
                    {Array.from({ length: 16 }).map((_, idx) => {
                      const rpmFrac = Math.min(1, Math.max(0, (hud.rpm - 1200) / 6800));
                      const lit = idx / 16 < rpmFrac;
                      const segColor =
                        idx >= 14
                          ? 'bg-[#E62E2D]'
                          : idx >= 11
                            ? 'bg-[#10B981]'
                            : idx >= 8
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#F59E0B]';
                      return (
                        <div
                          key={idx}
                          className={`h-1.5 transition-colors duration-75 ${lit ? segColor : 'bg-white/10'}`}
                        />
                      );
                    })}
                  </div>

                  {(hud.race.dragBlowoutRisk ?? 0) > 0.04 && (
                    <div className="flex items-center gap-2 text-[9px]">
                      <span className="text-[#E62E2D] font-bold uppercase tracking-[0.14em] shrink-0">
                        BLOWOUT RISK
                      </span>
                      <div className="h-1 flex-1 bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#E62E2D] transition-all duration-75"
                          style={{ width: `${Math.round((hud.race.dragBlowoutRisk ?? 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live Rival Split / Gap Callout (+120M AHEAD / -45M BEHIND) */}
              {hud.race.nearestGapM !== undefined &&
                hud.race.nearestRivalName &&
                hud.race.type !== 'bountyRun' &&
                hud.race.type !== 'takedown' && (
                  <div
                    data-testid="live-rival-split"
                    className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[10px] font-mono-num uppercase tracking-[0.12em]"
                  >
                    <span className="flex items-center gap-1.5 truncate text-[#CBD5E1]">
                      <span
                        className={
                          hud.race.nearestRivalIsBoss
                            ? 'text-[#E62E2D] font-bold shrink-0'
                            : 'text-[#38BDF8] font-bold shrink-0'
                        }
                      >
                        {hud.race.nearestRivalIsBoss ? 'BOSS SPLIT' : 'RIVAL SPLIT'}
                      </span>
                      <span className="text-white/25">·</span>
                      <span className="truncate">{hud.race.nearestRivalName}</span>
                    </span>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        hud.race.nearestGapM >= 0 ? 'text-[#10B981]' : 'text-[#E62E2D]'
                      }`}
                    >
                      {hud.race.nearestGapM >= 0
                        ? `+${hud.race.nearestGapM}M AHEAD`
                        : `-${Math.abs(hud.race.nearestGapM)}M BEHIND`}
                    </span>
                  </div>
                )}

              {(hud.race.barrierDeflectFlash ?? 0) > 0.12 && (
                <div className="mt-1.5 pt-1 border-t border-[#F59E0B]/35 flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.14em] text-[#F59E0B] font-bold">
                  <span>GUIDE RAIL ASSIST · SIDE STREET SEALED</span>
                  <span>STAY ON ROUTE</span>
                </div>
              )}
            </div>
          )}

          {/* Off-Course Wrong-Way Warning Banner */}
          {hud.race?.wrongWay && (
            <div
              data-testid="wrong-way-banner"
              className="w-full max-w-[340px] mx-auto bg-[#160709]/95 border-2 border-[#E62E2D] chamfer-4 px-5 py-2.5 text-center shadow-[0_8px_28px_rgba(230,46,45,0.45)]"
            >
              <div className="font-display font-extrabold text-xl sm:text-2xl tracking-[0.14em] text-[#E62E2D] leading-none">
                [!] WRONG WAY
              </div>
              <div className="mt-1 font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#F4F5F7]">
                REVERSE COURSE · FOLLOW GLOWING ROUTE ARROWS
              </div>
            </div>
          )}

          {/* Active Police Pursuit Telemetry Card */}
          {hud.pursuit.stage !== 'none' && (
            <div className="w-full glass-panel-dense corner-brackets border-[#E62E2D]/50 chamfer-4 px-4 py-2.5">
              <div className="flex items-center justify-between gap-3 text-xs font-mono-num">
                <div className="flex items-center gap-2">
                  <span className="font-display italic font-extrabold text-base text-[#F59E0B] tracking-wide">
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
                    className="h-full bg-[#F59E0B]"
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

          {/* Active Rockport Drift Zone Live Telemetry Bar */}
          {hud.activeDriftZoneLabel && (
            <div className="w-full max-w-[380px] glass-panel chamfer-4 border-[#F59E0B]/55 px-4 py-2">
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-num">
                <span className="font-display font-bold text-xs uppercase tracking-[0.14em] text-[#F59E0B] truncate">
                  DRIFT ZONE · {hud.activeDriftZoneLabel}
                </span>
                <span className="font-bold text-[#F4F5F7] shrink-0">
                  {(hud.activeDriftZoneScore ?? 0).toLocaleString()} /{' '}
                  {(hud.activeDriftZoneTarget ?? 1500).toLocaleString()} PTS
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#F59E0B] transition-all duration-100"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        ((hud.activeDriftZoneScore ?? 0) /
                          Math.max(1, hud.activeDriftZoneTarget ?? 1500)) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Crisp Motorsport Event Notification Banner */}
          {hud.bannerText && (
            <div
              className={`px-4 py-1.5 rounded-none font-display italic font-bold text-sm sm:text-base tracking-wider uppercase border ${
                hud.bannerTone === 'red'
                  ? 'bg-[#220a10]/95 border-[#F59E0B]/70 text-rose-100'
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

          {/* Persistent Auto-Save Telemetry Toast (zero gameplay interruption) */}
          {saveToast && (
            <div
              key={saveToast.id}
              className="mt-1 flex items-center gap-2.5 px-3.5 py-2 bg-[#0B0C0E]/95 border border-[#10B981]/60 border-l-4 border-l-[#10B981] chamfer-4 shadow-[0_8px_28px_rgba(0,0,0,0.55)]"
            >
              <span className="w-5 h-5 rounded-none bg-[#10B981] text-[#05150f] flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <div className="min-w-0 text-left">
                <div className="font-mono-num font-bold text-[11px] uppercase tracking-[0.14em] text-[#10B981]">
                  [✓] {saveToast.title}
                </div>
                <div className="font-mono-num text-[10px] text-[#CBD5E1] truncate">
                  {saveToast.subtitle}
                </div>
              </div>
            </div>
          )}

          {/* Floating Diegetic NFS Distance-to-Turn Callout (200M / 120M / 50M) */}
          {upcomingTurn && upcomingTurn.distanceM <= 360 && !hud.standoff?.active && (
            <div
              className={`mt-1 flex items-center gap-3 px-4 py-1.5 chamfer-4 border transition-colors ${
                upcomingTurn.isBrakingZone
                  ? 'bg-[#1a080f]/92 border-[#E62E2D]/80 shadow-[0_0_24px_rgba(230,46,45,0.32)]'
                  : 'bg-[#0b0e14]/88 border-[#F59E0B]/55 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
              }`}
            >
              <TurnDirectionIcon guidance={upcomingTurn} size={24} />
              <div className="flex items-baseline gap-2.5">
                <span
                  className={`font-mono-num font-black text-xl sm:text-2xl leading-none tracking-tight ${
                    upcomingTurn.isBrakingZone ? 'text-[#E62E2D]' : 'text-[#F59E0B]'
                  }`}
                >
                  {upcomingTurn.distanceM}M
                </span>
                <span className="font-display font-bold text-xs sm:text-sm uppercase tracking-[0.14em] text-[#F4F5F7]">
                  {upcomingTurn.label}
                </span>
                {upcomingTurn.isBrakingZone && (
                  <span className="font-mono-num text-[10px] font-black uppercase tracking-[0.16em] text-[#E62E2D]">
                    BRAKE
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Camera View Toggle (Chase / Hood / Cinematic), Pause Button & Live Drift/Speed Score Multiplier */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Camera View Toggle Bar: Chase | Hood | Cinematic + 360° */}
            <div className="flex items-center bg-[#090d15]/92 border border-white/14 rounded-none overflow-hidden divide-x divide-white/10 shadow-lg">
              <div className="hidden sm:flex items-center px-2 py-1.5 text-[#F59E0B]">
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
                        ? 'bg-[#F59E0B] text-black'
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
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#090d15]/92 border border-white/14 hover:border-amber-400 rounded-none text-[11px] font-black uppercase tracking-wider text-white transition-colors cursor-pointer shadow-lg"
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
              <div className="flex flex-col items-center gap-1 px-1.5 py-1.5 bg-[#090d15]/92 border border-white/15 rounded-none">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: hud.nearbySignal === 'red' ? '#F59E0B' : '#26141a',
                    boxShadow: hud.nearbySignal === 'red' ? '0 0 7px #F59E0B' : 'none',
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
                            ? 'text-amber-400'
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
                    className={`px-1.5 py-0.5 text-[10px] font-mono-num font-black rounded-none ${
                      hud.driftMultiplier >= 3
                        ? 'bg-rose-500 text-white'
                        : hud.driftMultiplier > 1
                          ? 'bg-amber-400 text-black'
                          : 'bg-white/10 text-amber-300'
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
                {(hud.billboardsTotalCount ?? 0) > 0 && (
                  <div className="text-[9px] font-mono-num text-slate-400 mt-0.5 tabular-nums">
                    BILLBOARDS {hud.billboardsSmashedCount ?? 0}/{hud.billboardsTotalCount}
                    {(hud.nitrousCapacityBonusPct ?? 0) > 0 && (
                      <span className="text-[#22F2FF]"> · +{hud.nitrousCapacityBonusPct}% N₂O</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Rockport Radar (Left) | Context Prompt (Center) | Speedometer (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* BOTTOM-LEFT: CIRCULAR ROCKPORT RADAR + TURN STRIP + HEAT READOUT */}
        <div className="flex flex-col items-start gap-1.5 pointer-events-auto">
          {/* Live Directional Turn Indicator Strip (when Race or GPS Route is Active) */}
          {upcomingTurn && (
            <div
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border transition-colors ${
                upcomingTurn.isBrakingZone
                  ? 'bg-[#1a0814]/94 border-[#ff242e]/80'
                  : 'bg-[#080d16]/92 border-[#22F2FF]/45'
              }`}
              style={{ width: mapWidth }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <TurnDirectionIcon guidance={upcomingTurn} size={18} />
                <div className="min-w-0">
                  <div className="font-display italic font-bold text-xs uppercase text-white truncate leading-tight">
                    {upcomingTurn.label}
                  </div>
                  {upcomingTurn.isBrakingZone && (
                    <span className="text-[9px] font-mono-num font-bold text-[#ff4f5a] leading-none">
                      BRAKE ZONE
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`font-mono-num text-xs font-bold shrink-0 ${
                  upcomingTurn.isBrakingZone ? 'text-[#ff4f5a]' : 'text-[#22F2FF]'
                }`}
              >
                {upcomingTurn.distanceM >= 1000
                  ? `${(upcomingTurn.distanceM / 1000).toFixed(1)}km`
                  : `${upcomingTurn.distanceM}m`}
              </span>
            </div>
          )}

          {/* Amber GPS Header Tag above the circular tactical map */}
          <div className="flex items-center justify-between px-0.5" style={{ width: mapWidth }}>
            <span
              className="shrink-0 font-display font-bold text-[13px] tracking-[0.22em] text-[#F59E0B] leading-none"
              style={{ textShadow: '0 0 8px rgba(245, 158, 11, 0.42)' }}
            >
              GPS
            </span>
            <span className="min-w-0 flex-1 text-right truncate font-mono-num text-[9px] font-bold tracking-[0.14em] text-[#CBD5E1]/80 uppercase">
              {customTrack
                ? customTrack.name
                : hud.gpsTarget && !hud.race
                  ? (() => {
                      const d = Math.hypot(hud.playerX - hud.gpsTarget.x, hud.playerZ - hud.gpsTarget.z);
                      return d >= 1000 ? `${(d / 1000).toFixed(1)}KM` : `${Math.round(d)}M`;
                    })()
                  : hud.districtName}
            </span>
          </div>

          {/* Circular Obsidian Radar Frame */}
          <div className="relative rounded-full overflow-hidden border border-[#F59E0B]/65 shadow-[0_0_0_3px_rgba(0,0,0,0.8),0_0_16px_rgba(245,158,11,0.12)]" style={{ width: mapWidth, height: mapHeight }}>
            <button
              onClick={onOpenMap}
              title="Open Rockport City Map (M / Tab)"
              className="relative w-full h-full overflow-hidden bg-[#090c12]/94 rounded-full transition-colors cursor-pointer"
            >
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
                <canvas
                  ref={minimapCanvasRef}
                  className="block shrink-0 pointer-events-none rounded-full"
                  style={{
                    width: canvasW,
                    height: canvasH,
                  }}
                />
              </div>

              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  boxShadow:
                    'inset 0 0 18px rgba(5, 8, 14, 0.72), inset 0 0 0 1px rgba(245, 158, 11, 0.24)',
                }}
              />

              {/* Crisp Bottom-Center Amber Cardinal Compass Marker */}
              <div
                className="absolute bottom-2 left-1/2 -translate-x-1/2 px-1.5 py-0.2 bg-[#070a10]/85 text-[9px] font-mono-num font-bold tracking-[0.16em] text-[#F59E0B]"
                style={{ textShadow: '0 0 6px rgba(245, 158, 11, 0.55)' }}
              >
                {compassLabel}
              </div>
            </button>
          </div>

          {/* Minimal Hairline Heat Level Strip */}
          <div
            className="flex items-center justify-between gap-2 px-2.5 py-1 glass-panel chamfer-4"
            style={{ width: mapWidth }}
          >
            <span className="text-[9px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
              HEAT
            </span>
            <div className="flex items-center gap-1 flex-1 justify-end">
              {[1, 2, 3, 4, 5, 6].map((lvl) => (
                <span
                  key={lvl}
                  className="h-1.5 w-3.5"
                  style={{
                    backgroundColor:
                      lvl <= displayHeat
                        ? lvl >= 4
                          ? '#FF242E'
                          : '#F59E0B'
                        : 'rgba(255, 255, 255, 0.12)',
                  }}
                />
              ))}
              <span className="ml-1 text-[10px] font-mono-num font-bold text-[#F4F5F7]">
                x{displayHeat}
              </span>
            </div>
          </div>
        </div>

        {/* BOTTOM-CENTER: Active Drift Counter + Live 5x Apex Stunt Chain Banner + Contextual Prompt */}
        <div className="flex flex-col items-center gap-2 mb-1 max-w-xl">
          {/* LIVE DRIFT COUNTER, AIRBORNE TELEMETRY & 5x APEX STUNT CHAIN BANNER */}
          {(hud.driftScore > 0 ||
            hud.airTimeSec > 0.15 ||
            (hud.wallCancelFlash ?? 0) > 0.05 ||
            Boolean(hud.stuntCallout)) && (() => {
            const chainTags = hud.stuntChainTags ?? [];
            const isMaxApex = hud.driftMultiplier >= 5.0;
            const isWallCancel = (hud.wallCancelFlash ?? 0) > 0.05 && hud.driftScore === 0;
            const graceMax = hud.stuntChainMaxTimer ?? 4.0;
            const graceRem = hud.stuntChainTimer ?? 0;
            const gracePct = Math.max(0, Math.min(100, (graceRem / Math.max(0.1, graceMax)) * 100));
            const driftDeg = hud.driftAngleDeg ?? 0;
            const activeLeadLabel = hud.drifting
              ? 'DRIFT'
              : chainTags.length >= 2
                ? 'STUNT CHAIN'
                : hud.airTimeSec > 0.15
                  ? 'AIRBORNE'
                  : 'COMBO';

            return (
              <div
                className={`pointer-events-none px-4 py-2 bg-[#0B0C0E]/92 border transition-colors shadow-[0_10px_30px_rgba(0,0,0,0.65)] min-w-[290px] max-w-[540px] ${
                  isWallCancel
                    ? 'border-[#E62E2D]'
                    : isMaxApex
                      ? 'border-[#E62E2D]/90'
                      : hud.drifting || hud.driftScore > 0
                        ? 'border-[#F59E0B]/70'
                        : 'border-[#22F2FF]/60'
                }`}
              >
                {/* Primary Drift / Stunt Score + Multiplier Readout */}
                {hud.driftScore > 0 ? (
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-2 font-display italic font-black uppercase tracking-[0.06em] whitespace-nowrap">
                      <span
                        className={`text-xs ${
                          hud.drifting
                            ? 'text-[#F59E0B]'
                            : isMaxApex
                              ? 'text-[#E62E2D]'
                              : 'text-[#CBD5E1]'
                        }`}
                      >
                        {activeLeadLabel}:
                      </span>
                      <span className="font-mono-num tabular-nums text-2xl leading-none text-[#F4F5F7]">
                        {hud.driftScore.toLocaleString()}
                      </span>
                      <span className="text-[11px] font-mono-num text-[#94A3B8]">PTS</span>
                      <span
                        className={`font-mono-num tabular-nums text-lg leading-none ${
                          isMaxApex
                            ? 'text-[#E62E2D]'
                            : hud.driftMultiplier >= 3.0
                              ? 'text-[#F59E0B]'
                              : 'text-[#22F2FF]'
                        }`}
                      >
                        × {hud.driftMultiplier.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] font-mono-num tabular-nums uppercase whitespace-nowrap">
                      {hud.drifting && driftDeg >= 10 && (
                        <span className="text-[#F59E0B] font-bold">{driftDeg}° SLIP</span>
                      )}
                      {hud.drifting && (
                        <span className="text-[#22F2FF] font-bold">+N₂O</span>
                      )}
                      {isMaxApex && (
                        <span className="text-[#E62E2D] font-black tracking-[0.12em]">
                          APEX 5×
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`font-display italic font-bold text-sm uppercase tracking-[0.1em] text-center whitespace-nowrap ${
                      isWallCancel ? 'text-[#E62E2D]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {hud.stuntCallout ?? (hud.airTimeSec > 0.15 ? 'AIRBORNE STUNT' : 'COMBO BANKED')}
                    {hud.stuntCalloutPoints > 0 && !isWallCancel && (
                      <span className="ml-2 font-mono-num tabular-nums text-[#F4F5F7]">
                        +{hud.stuntCalloutPoints.toLocaleString()} PTS
                      </span>
                    )}
                  </div>
                )}

                {/* Live Airborne Distance & Time Readout while flying */}
                {hud.airTimeSec > 0.15 && (
                  <div className="mt-1 flex items-center justify-center gap-3 text-[11px] font-mono-num tabular-nums uppercase text-[#22F2FF] tracking-[0.12em]">
                    <span>AIR TIME {hud.airTimeSec.toFixed(1)}S</span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span>DIST {hud.airDistanceM ?? 0}M</span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="text-[#94A3B8]">[W/S] PITCH · [A/D] ROLL</span>
                  </div>
                )}

                {/* Live Stunt Chain Sequence (DRIFT → NEAR MISS → BILLBOARD → JUMP → ROADBLOCK) */}
                {chainTags.length > 0 && hud.driftScore > 0 && (
                  <div className="mt-1 flex items-center justify-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10px] font-mono-num uppercase tracking-[0.12em] text-[#CBD5E1]">
                    {chainTags.map((tag, idx) => (
                      <span key={`${tag}-${idx}`} className="inline-flex items-center gap-1.5">
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-[#F59E0B] font-bold">
                            →
                          </span>
                        )}
                        <span
                          className={
                            idx === chainTags.length - 1
                              ? 'text-[#F4F5F7] font-bold'
                              : 'text-[#94A3B8]'
                          }
                        >
                          {tag}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {/* 4.0-Second Grace Timer Bank Bar */}
                {hud.driftScore > 0 && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 h-[3px] bg-white/10 overflow-hidden">
                      <div
                        className="h-full transition-[width] duration-75"
                        style={{
                          width: `${hud.drifting ? 100 : gracePct}%`,
                          backgroundColor: isMaxApex
                            ? '#E62E2D'
                            : graceRem < 1.2 && !hud.drifting
                              ? '#E62E2D'
                              : '#F59E0B',
                        }}
                      />
                    </div>
                    <span className="text-[9px] font-mono-num tabular-nums text-[#8A909E] w-8 text-right">
                      {hud.drifting ? 'LIVE' : `${graceRem.toFixed(1)}S`}
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {hud.race?.sabotageTriggered && (hud.race.sabotageStage ?? 0) > 0 && (
            <div className="glass-panel-dense corner-brackets chamfer-4 px-4 py-2.5 flex items-center gap-3 animate-slide-up">
              <img
                src={CAST_PORTRAITS.mia}
                alt="Mia Townsend"
                referrerPolicy="no-referrer"
                className="w-9 h-9 object-cover object-top border border-white/15 shrink-0"
              />
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5 text-[9px] font-mono-num uppercase tracking-[0.18em] text-[#F59E0B]">
                  <Radio className="w-3 h-3 shrink-0" />
                  <span>MIA · RADIO</span>
                </div>
                <p className="text-xs text-[#F4F5F7] leading-snug mt-0.5">
                  {hud.race.sabotageStage === 3
                    ? '“Engine’s seized—coast onto the shoulder! Razor’s crew cut your oil line!”'
                    : '“Something’s wrong with your ride—you left an oil slick at the start line!”'}
                </p>
              </div>
            </div>
          )}

          {hud.nearbyPrompt && (
            <button
              onClick={() => onInteractPrompt(hud.nearbyPrompt!)}
              className={`pointer-events-auto glass-panel-dense corner-brackets chamfer-4 flex items-center gap-3 px-5 py-2.5 text-left transition-colors cursor-pointer ${
                hud.nearbyPrompt.type === 'rival'
                  ? 'border-[#E62E2D] hover:bg-[#E62E2D]/15'
                  : 'border-white/20 hover:border-[#E62E2D]'
              }`}
            >
              <span
                className={`w-7 h-7 font-mono-num font-bold text-xs flex items-center justify-center shrink-0 ${
                  hud.nearbyPrompt.type === 'rival'
                    ? 'bg-[#E62E2D] text-[#F4F5F7]'
                    : 'bg-[#F4F5F7] text-[#0B0C0E]'
                }`}
              >
                E
              </span>
              <div>
                <div className="font-display font-bold text-lg text-[#F4F5F7] uppercase tracking-[0.06em] leading-none">
                  {hud.nearbyPrompt.title}
                </div>
                <div className="text-[11px] font-mono-num text-[#8A909E] mt-0.5">
                  {hud.nearbyPrompt.subtitle}
                </div>
              </div>
            </button>
          )}

          {/* Live Safehouse Garage / Covered Hiding Shed Status & Pursuit Lock Prompt */}
          {hud.shelterState && (
            <div
              className={`pointer-events-none mt-1.5 px-4 py-2 chamfer-4 border bg-[#0B0C0E]/94 shadow-[0_8px_28px_rgba(0,0,0,0.55)] flex items-center gap-3 max-w-[480px] ${
                hud.shelterState.lockedByPursuit
                  ? 'border-[#E62E2D]/80 border-l-4 border-l-[#E62E2D]'
                  : hud.shelterState.sheltered
                    ? 'border-[#10B981]/80 border-l-4 border-l-[#10B981]'
                    : hud.shelterState.kind === 'safehouse'
                      ? 'border-[#10B981]/55 border-l-4 border-l-[#10B981]'
                      : 'border-[#F59E0B]/65 border-l-4 border-l-[#F59E0B]'
              }`}
            >
              <div
                className={`w-8 h-8 chamfer-4 flex items-center justify-center shrink-0 ${
                  hud.shelterState.lockedByPursuit
                    ? 'bg-[#E62E2D]/20 text-[#E62E2D]'
                    : hud.shelterState.kind === 'safehouse'
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                }`}
              >
                {hud.shelterState.kind === 'safehouse' ? (
                  <Home className="w-4 h-4" />
                ) : (
                  <Shield className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 text-left">
                <div
                  className={`font-display font-bold text-sm uppercase tracking-[0.12em] leading-tight ${
                    hud.shelterState.lockedByPursuit
                      ? 'text-[#E62E2D]'
                      : hud.shelterState.sheltered
                        ? 'text-[#10B981]'
                        : hud.shelterState.kind === 'safehouse'
                          ? 'text-[#34D399]'
                          : 'text-[#F59E0B]'
                  }`}
                >
                  {hud.shelterState.promptText}
                </div>
                <div className="font-mono-num text-[10px] text-[#CBD5E1] mt-0.5 truncate">
                  {hud.shelterState.name} · {hud.shelterState.subText}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM-RIGHT: CIRCULAR MOTORSPORT 0-10 RPM TACHOMETER + COMPANION CYAN N2O DIAL + ECU WARNING STRIP */}
        {(() => {
          const displaySpeed = speedUnit === 'kmh' ? hud.speedKmh : hud.speedMph;
          const redlineFlash = nearRedline && Math.floor(performance.now() / 85) % 2 === 0;
          const n2oPct = Math.max(0, Math.min(100, Math.round(hud.nitrous * 100)));
          const focusPct = Math.max(0, Math.min(100, Math.round(hud.speedbreaker * 100)));
          const gearDisplay = hud.gear === 0 ? 'R' : hud.speedKmh < 1 && hud.rpm < 1250 ? 'N' : String(hud.gear);
          const sabotageActive = Boolean(
            hud.race?.sabotageTriggered && (hud.race.sabotageStage ?? 0) > 0,
          );

          // Circular 0..10 RPM scale geometry (140° bottom-left to 400° bottom-right => 260° sweep)
          const dialCx = 104;
          const dialCy = 104;
          const startAngleDeg = 140;
          const sweepDeg = 260;
          // Map live engine RPM (0..8200) smoothly onto the 0..10k tachometer face (redline starts at 8)
          const rpmDialValue = Math.min(10, Math.max(0, (hud.rpm / 8200) * 9.4));
          const rpmDialFrac = rpmDialValue / 10;
          const needleDeg = startAngleDeg + rpmDialFrac * sweepDeg;

          const polar = (cx: number, cy: number, r: number, deg: number) => {
            const rad = (deg * Math.PI) / 180;
            return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
          };
          const describeArc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
            const p0 = polar(cx, cy, r, a0);
            const p1 = polar(cx, cy, r, a1);
            const largeArc = Math.abs(a1 - a0) > 180 ? 1 : 0;
            return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
          };

          // Companion Mini Circular N2O Gauge geometry (135° to 405° => 270° sweep)
          const miniN2oR = 29;
          const miniN2oStart = 135;
          const miniN2oEnd = 405;
          const miniN2oFillEnd = miniN2oStart + (n2oPct / 100) * (miniN2oEnd - miniN2oStart);

          return (
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {/* Authentic ECU Warning Strip anchored directly above bottom-right tachometer */}
              {sabotageActive && hud.race && (
                <div className="w-[266px] glass-panel-dense border-[#E62E2D] chamfer-4 px-3 py-2 animate-slide-up">
                  <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                    <span className="font-bold text-[#E62E2D] tracking-[0.12em] truncate">
                      [!] {hud.race.sabotageStage === 3 ? 'ENGINE SEIZED — 0 PSI' : 'OIL PRESSURE LOW — TEMP CRITICAL'}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2.5 text-[9px] font-mono-num text-[#8A909E]">
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span>OIL</span>
                        <span className="text-[#E62E2D] font-bold">
                          {hud.race.sabotageStage === 3 ? '0 PSI' : hud.race.sabotageStage === 2 ? '6 PSI' : '18 PSI'}
                        </span>
                      </div>
                      <div className="h-1 bg-white/10">
                        <div
                          className="h-full bg-[#E62E2D]"
                          style={{
                            width:
                              hud.race.sabotageStage === 3 ? '4%' : hud.race.sabotageStage === 2 ? '16%' : '38%',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span>TEMP</span>
                        <span className="text-[#F59E0B] font-bold">
                          {hud.race.sabotageEngineTemp ?? 92}%
                        </span>
                      </div>
                      <div className="h-1 bg-white/10">
                        <div
                          className="h-full bg-[#F59E0B]"
                          style={{ width: `${hud.race.sabotageEngineTemp ?? 92}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Companion Mini Circular N2O Gauge + Main Circular 0-10 Motorsport Tachometer */}
              <div className="flex items-end gap-2.5">
                {/* LEFT COMPANION: Glowing Electric-Cyan Circular N2O Arc Gauge + Focus Micro-Bar */}
                <div className="flex flex-col items-center mb-1.5">
                  <div className="relative w-[78px] h-[78px]">
                    <svg viewBox="0 0 80 80" className="w-full h-full overflow-visible" aria-hidden="true">
                      <defs>
                        <filter id="n2oCyanGlow" x="-40%" y="-40%" width="180%" height="180%">
                          <feGaussianBlur stdDeviation="2.6" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>
                      <circle cx="40" cy="40" r="34" fill="rgba(7, 11, 18, 0.78)" />
                      {/* Dimmed cyan base arc track */}
                      <path
                        d={describeArc(40, 40, miniN2oR, miniN2oStart, miniN2oEnd)}
                        fill="none"
                        stroke="rgba(34, 242, 255, 0.2)"
                        strokeWidth="5.5"
                      />
                      {/* Glowing live electric-cyan Nitrous fill arc */}
                      {n2oPct > 1 && (
                        <path
                          d={describeArc(40, 40, miniN2oR, miniN2oStart, Math.min(miniN2oEnd - 0.5, miniN2oFillEnd))}
                          fill="none"
                          stroke={hud.nitrousActive ? '#A5FAFF' : '#22F2FF'}
                          strokeWidth={hud.nitrousActive ? '6.4' : '5.5'}
                          filter="url(#n2oCyanGlow)"
                        />
                      )}
                      {/* Centered N2O emblem inside mini dial */}
                      <text
                        x="40"
                        y="44"
                        textAnchor="middle"
                        fill={hud.nitrousActive ? '#FFFFFF' : '#7BF7FF'}
                        fontSize="13.5"
                        fontWeight="800"
                        fontFamily="ui-sans-serif, system-ui, sans-serif"
                        filter="url(#n2oCyanGlow)"
                      >
                        N₂O
                      </text>
                    </svg>
                  </div>
                  <span
                    className=" -mt-2 text-[9px] font-mono-num font-bold tracking-[0.14em] text-[#7BF7FF]"
                    style={{ textShadow: '0 0 8px rgba(34, 242, 255, 0.7)' }}
                  >
                    N₂O
                  </span>
                  {/* Compact Speedbreaker Focus micro-bar neatly below N2O gauge */}
                  <div className="mt-1 flex items-center gap-1" title="Speedbreaker Focus [X]">
                    <div className="w-11 h-[3px] bg-white/14 overflow-hidden">
                      <div
                        className="h-full bg-[#F59E0B] transition-[width] duration-75"
                        style={{
                          width: `${focusPct}%`,
                          boxShadow: hud.speedbreakerActive ? '0 0 8px rgba(245,158,11,0.9)' : undefined,
                        }}
                      />
                    </div>
                    <span className="font-mono-num text-[8px] font-bold text-[#F59E0B]">[X]</span>
                  </div>
                </div>

                {/* RIGHT MAIN DIAL: 0–10 Crimson-Rimmed Circular Motorsport Tachometer + Digital Speed + Cyan % Bar */}
                <div className="relative w-[204px] h-[204px] select-none">
                  <svg viewBox="0 0 208 208" className="w-full h-full overflow-visible" aria-hidden="true">
                    <defs>
                      <radialGradient id="tachBgGrad" cx="50%" cy="46%" r="54%">
                        <stop offset="0%" stopColor="rgba(22, 27, 38, 0.92)" />
                        <stop offset="68%" stopColor="rgba(10, 13, 20, 0.94)" />
                        <stop offset="100%" stopColor="rgba(5, 7, 11, 0.98)" />
                      </radialGradient>
                      <filter id="tachRedGlow" x="-30%" y="-30%" width="160%" height="160%">
                        <feGaussianBlur stdDeviation="3.4" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                      <filter id="tachCyanGlow" x="-30%" y="-30%" width="160%" height="160%">
                        <feGaussianBlur stdDeviation="2.8" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                      <clipPath id="n2oTrapClip">
                        <polygon points="56,162 152,162 164,186 44,186" />
                      </clipPath>
                    </defs>

                    {/* Deep Smoked-Obsidian Circular Dial Plate */}
                    <circle
                      cx={dialCx}
                      cy={dialCy}
                      r="96"
                      fill="url(#tachBgGrad)"
                      stroke={redlineFlash ? '#FF4D58' : 'rgba(255, 36, 46, 0.72)'}
                      strokeWidth={redlineFlash ? '3.2' : '2.2'}
                      filter="url(#tachRedGlow)"
                    />

                    {/* Subtle Inner Crimson Redline Aura Ring (7.5k to 10k) */}
                    <path
                      d={describeArc(dialCx, dialCy, 91, startAngleDeg + 0.74 * sweepDeg, startAngleDeg + sweepDeg)}
                      fill="none"
                      stroke="#FF242E"
                      strokeWidth="3.2"
                      strokeOpacity="0.88"
                      filter="url(#tachRedGlow)"
                    />

                    {/* Live Illuminated Sweeping RPM Glow Arc */}
                    {rpmDialFrac > 0.015 && (
                      <path
                        d={describeArc(dialCx, dialCy, 84, startAngleDeg, needleDeg)}
                        fill="none"
                        stroke={nearRedline ? '#FF242E' : hud.nitrousActive ? '#22F2FF' : '#F4F5F7'}
                        strokeWidth="4.2"
                        strokeOpacity={nearRedline ? '0.78' : '0.45'}
                        filter={nearRedline ? 'url(#tachRedGlow)' : hud.nitrousActive ? 'url(#tachCyanGlow)' : undefined}
                      />
                    )}

                    {/* 51 Precision Radial Tick Marks (Major 0..10 + Minor) */}
                    {Array.from({ length: 51 }).map((_, idx) => {
                      const frac = idx / 50;
                      const deg = startAngleDeg + frac * sweepDeg;
                      const isMajor = idx % 5 === 0;
                      const isRedZone = idx >= 38;
                      const isLit = frac <= rpmDialFrac;
                      const rOuter = 91;
                      const rInner = isMajor ? 80 : 85;
                      const p1 = polar(dialCx, dialCy, rOuter, deg);
                      const p2 = polar(dialCx, dialCy, rInner, deg);
                      const strokeColor = isRedZone
                        ? isLit
                          ? '#FF3B45'
                          : 'rgba(255, 36, 46, 0.78)'
                        : isLit
                          ? '#FFFFFF'
                          : 'rgba(226, 232, 240, 0.56)';
                      return (
                        <line
                          key={idx}
                          x1={p1.x.toFixed(1)}
                          y1={p1.y.toFixed(1)}
                          x2={p2.x.toFixed(1)}
                          y2={p2.y.toFixed(1)}
                          stroke={strokeColor}
                          strokeWidth={isMajor ? '2.1' : '1.1'}
                        />
                      );
                    })}

                    {/* Bold 0–10 Motorsport RPM Numerals */}
                    {Array.from({ length: 11 }).map((_, n) => {
                      const deg = startAngleDeg + (n / 10) * sweepDeg;
                      const pos = polar(dialCx, dialCy, 69, deg);
                      const isRedNum = n >= 8;
                      return (
                        <text
                          key={n}
                          x={pos.x.toFixed(1)}
                          y={(pos.y + 4).toFixed(1)}
                          textAnchor="middle"
                          fill={isRedNum ? '#FF323C' : '#F4F5F7'}
                          fontSize="11.5"
                          fontWeight="800"
                          fontFamily="ui-sans-serif, system-ui, sans-serif"
                          filter={isRedNum ? 'url(#tachRedGlow)' : undefined}
                        >
                          {n}
                        </text>
                      );
                    })}

                    {/* Live Animated Motorsport Needle Pointer */}
                    {(() => {
                      const tip = polar(dialCx, dialCy, 86, needleDeg);
                      const base = polar(dialCx, dialCy, 56, needleDeg);
                      return (
                        <line
                          x1={base.x.toFixed(1)}
                          y1={base.y.toFixed(1)}
                          x2={tip.x.toFixed(1)}
                          y2={tip.y.toFixed(1)}
                          stroke={nearRedline ? '#FF242E' : '#22F2FF'}
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          filter={nearRedline ? 'url(#tachRedGlow)' : 'url(#tachCyanGlow)'}
                        />
                      );
                    })()}

                    {/* Bottom Cutout: Beveled Electric-Cyan Nitrous Percentage Trapezoid Bar */}
                    <polygon
                      points="56,162 152,162 164,186 44,186"
                      fill="rgba(7, 13, 20, 0.94)"
                      stroke="#22F2FF"
                      strokeWidth="1.5"
                    />
                    <g clipPath="url(#n2oTrapClip)">
                      <rect
                        x="44"
                        y="162"
                        width={Math.max(0, (120 * n2oPct) / 100)}
                        height="24"
                        fill={hud.nitrousActive ? '#7DF9FF' : '#22F2FF'}
                        filter="url(#tachCyanGlow)"
                      />
                    </g>
                    <text
                      x={dialCx}
                      y="179"
                      textAnchor="middle"
                      fill={n2oPct > 48 ? '#061018' : '#7DF9FF'}
                      fontSize="13.5"
                      fontWeight="900"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                      {n2oPct}%
                    </text>
                  </svg>

                  {/* Centered Crisp Digital Speed + Clickable KM/H Toggle + Gear Readout */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pb-5 pointer-events-none">
                    <div
                      className="font-mono-num font-extrabold text-[40px] leading-[0.88] tracking-[-0.03em] text-white"
                      style={{
                        textShadow: hud.nitrousActive
                          ? '0 0 18px rgba(34, 242, 255, 0.72)'
                          : '0 2px 12px rgba(0, 0, 0, 0.85)',
                      }}
                    >
                      {displaySpeed}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSpeedUnit((u) => (u === 'kmh' ? 'mph' : 'kmh'))}
                      title="Click to toggle KM/H / MPH"
                      className="pointer-events-auto mt-1 text-[10px] font-mono-num font-bold uppercase tracking-[0.22em] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
                    >
                      {speedUnit === 'kmh' ? 'KM/H' : 'MPH'}
                    </button>
                    <div
                      className="mt-1.5 flex items-baseline gap-1 font-mono-num text-[12px] tracking-[0.06em]"
                      style={{
                        transform: shiftFlash > 0.25 ? 'scale(1.12)' : 'scale(1)',
                        transition: 'transform 75ms ease-out',
                      }}
                    >
                      <span className="text-[#94A3B8] font-medium">Gear:</span>
                      <span
                        className={`font-extrabold text-[15px] ${
                          redlineFlash
                            ? 'text-[#FF323C]'
                            : shiftFlash > 0.25
                              ? 'text-[#F59E0B]'
                              : 'text-white'
                        }`}
                      >
                        {gearDisplay}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* BOTTOM-CENTER: Sleek Obsidian-Glass Now Playing Dynamic Soundtrack Strip */}
      {hud.nowPlaying && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 hidden sm:flex items-center gap-2.5 px-3 py-1.5 glass-panel-dense chamfer-4 border border-white/12 max-w-[460px]">
          <Music className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[9px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E]">
              <span className="text-[#F59E0B] font-bold">{hud.nowPlaying.mood}</span>
              <span>·</span>
              <span>
                {String(hud.nowPlaying.index).padStart(2, '0')}/{hud.nowPlaying.total}
              </span>
              <span>·</span>
              <span>{hud.nowPlaying.bpm} BPM</span>
            </div>
            <div className="text-[11px] font-medium text-[#F4F5F7] truncate leading-tight">
              <span className="font-bold">{hud.nowPlaying.title}</span>
              <span className="text-[#8A909E]"> — {hud.nowPlaying.artist}</span>
            </div>
          </div>
          {onSkipTrack && (
            <button
              type="button"
              onClick={onSkipTrack}
              title="Skip Soundtrack Track (Hotkey: N)"
              className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono-num font-bold uppercase tracking-[0.12em] text-[#F4F5F7] bg-white/[0.06] hover:bg-[#E62E2D]/25 border border-white/12 hover:border-[#E62E2D]/60 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <SkipForward className="w-3 h-3 text-[#F59E0B]" />
              <span>[N]</span>
            </button>
          )}
          {onUploadSong && (
            <>
              <input
                ref={hudSongInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadSong(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => hudSongInputRef.current?.click()}
                title="Add & Play Your Own Song (MP3 / WAV / OGG / M4A)"
                className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono-num font-bold uppercase tracking-[0.12em] text-[#F4F5F7] bg-white/[0.06] hover:bg-[#E62E2D]/25 border border-white/12 hover:border-[#E62E2D]/60 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Upload className="w-3 h-3 text-[#E62E2D]" />
                <span>SONG</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
