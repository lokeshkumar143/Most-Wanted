import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Flag,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
  ShieldAlert,
  Store,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  BODY_SHOP_POS,
  BROKEN_BRIDGE_POS,
  DEALERSHIP_POS,
  PERF_SHOP_POS,
  RACE_EVENTS,
  SAFEHOUSE_POS,
} from '../game/data';
import { getCustomRockportMapUrl } from '../game/mapRenderer';
import {
  computeExactRoadRoute,
  NODE_BY_ID,
  ROCKPORT_LANDMARKS,
  worldToUv,
} from '../game/rockportGraph';
import {
  analyzeRouteGeometry,
  findUpcomingTurn,
  projectDistAlongRoute,
  sampleRoutePose,
  type RouteTrackAnalysis,
  type UpcomingTurnGuidance,
} from '../game/routeAnalysis';
import type { CareerState, HudSnapshot, RaceEvent } from '../game/types';
import { TurnDirectionIcon } from './TurnDirectionIcon';

interface WorldMapModalProps {
  career: CareerState;
  hud: HudSnapshot | null;
  customMap?: { url: string; name: string } | null;
  onUploadMap?: (file: File) => void;
  onResetCustomMap?: () => void;
  onClose: () => void;
  onLaunchEvent: (ev: RaceEvent) => void;
  onTeleport: (x: number, z: number, label: string) => void;
  onSetGps: (x: number, z: number, label: string) => void;
  onClearGps?: () => void;
  onOpenSafehouseTab: (tab: 'garage' | 'dealership' | 'performance' | 'body' | 'blacklist') => void;
  closeLabel?: string;
}

type SelectedPlace = {
  id: string;
  name: string;
  subtitle: string;
  category: 'shop' | 'landmark' | 'bridge';
  district: string;
  x: number;
  z: number;
  roadX: number;
  roadZ: number;
  color: string;
  tab?: 'garage' | 'dealership' | 'performance' | 'body' | 'blacklist';
};

// Exact 1-to-1 coordinate conversion matching rockportGraph.ts (u, v -> 0..100%)
export function worldToMapPercent(wx: number, wz: number): { left: number; top: number } {
  const { u, v } = worldToUv(wx, wz);
  return {
    left: u * 100,
    top: v * 100,
  };
}

function toSvgPt(wx: number, wz: number): { x: number; y: number } {
  const { u, v } = worldToUv(wx, wz);
  return { x: u * 1000, y: v * 1000 };
}

function toSvgPolyline(pts: Array<{ x: number; z: number }>): string {
  if (pts.length < 2) return '';
  return pts
    .map((p) => {
      const uv = worldToUv(p.x, p.z);
      return `${(uv.u * 1000).toFixed(1)},${(uv.v * 1000).toFixed(1)}`;
    })
    .join(' ');
}

function shortestAngleDiff(fromRad: number, toRad: number): number {
  return Math.atan2(Math.sin(toRad - fromRad), Math.cos(toRad - fromRad));
}

export function WorldMapModal({
  career,
  hud,
  customMap,
  onUploadMap,
  onResetCustomMap,
  onClose,
  onLaunchEvent,
  onTeleport,
  onSetGps,
  onClearGps,
  onOpenSafehouseTab,
  closeLabel = 'Close',
}: WorldMapModalProps) {
  const availableEvents = useMemo(
    () =>
      RACE_EVENTS.filter(
        (e) =>
          !e.isBossEvent &&
          !e.isPrologueRazor &&
          e.unlockRank >= Math.max(1, career.currentTargetRank - 1),
      ),
    [career.currentTargetRank],
  );

  const [selectedEvent, setSelectedEvent] = useState<RaceEvent | null>(() => {
    if (hud?.race) {
      return RACE_EVENTS.find((e) => e.id === hud.race?.eventId) ?? null;
    }
    if (hud?.gpsTarget) {
      return null;
    }
    return availableEvents[0] ?? null;
  });
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  const [cameraView, setCameraView] = useState<'nav3d' | 'top2d'>('nav3d');
  const [navPlaying, setNavPlaying] = useState(true);
  const [navFollowTarget, setNavFollowTarget] = useState<'route' | 'car'>('route');
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const [focusMode, setFocusMode] = useState<'player' | 'route'>('route');
  const [showBrakingZones, setShowBrakingZones] = useState(true);
  const [showCornerMarkers, setShowCornerMarkers] = useState(true);
  const [showFlowArrows, setShowFlowArrows] = useState(true);
  const [showCheckpoints, setShowCheckpoints] = useState(true);

  const [navGuidance, setNavGuidance] = useState<UpcomingTurnGuidance | null>(null);
  const [navProgressPct, setNavProgressPct] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const defaultMapUrl = useMemo(() => getCustomRockportMapUrl(), []);
  const activeMapUrl = customMap?.url || defaultMapUrl;

  // Escape key closes pop-up window cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const playerX = hud?.playerX ?? SAFEHOUSE_POS.x;
  const playerZ = hud?.playerZ ?? SAFEHOUSE_POS.z;
  const playerHeading = hud?.playerHeading ?? 0;
  const playerPt = worldToMapPercent(playerX, playerZ);

  // Balanced 3D Nav scale so the full upcoming route, checkpoints, and turn markers are clearly visible at 1x
  const navScale = zoom === 1 ? 1.95 : zoom === 2 ? 2.95 : 4.2;
  const pinInvScale = cameraView === 'nav3d' ? 1 / Math.sqrt(navScale) : 1 / Math.sqrt(zoom);

  const liveAccidents = useMemo(
    () => (hud?.minimap ?? []).filter((m) => m.kind === 'accident'),
    [hud?.minimap],
  );

  const shops: SelectedPlace[] = useMemo(
    () => [
      {
        id: 'safehouse',
        name: 'Rosewood Safehouse',
        subtitle: 'Garage, Blacklist & Career Hub',
        category: 'shop',
        district: 'Rosewood',
        x: SAFEHOUSE_POS.x,
        z: SAFEHOUSE_POS.z,
        roadX: SAFEHOUSE_POS.x,
        roadZ: SAFEHOUSE_POS.z,
        color: '#00f0ff',
        tab: 'garage',
      },
      {
        id: 'dealership',
        name: 'Rockport Car Lot',
        subtitle: 'Vehicle Showroom & Purchases',
        category: 'shop',
        district: 'Downtown Rockport',
        x: DEALERSHIP_POS.x,
        z: DEALERSHIP_POS.z,
        roadX: DEALERSHIP_POS.x,
        roadZ: DEALERSHIP_POS.z,
        color: '#c8ff00',
        tab: 'dealership',
      },
      {
        id: 'performance',
        name: 'Gray Point Tuning',
        subtitle: 'Engine, Turbo, Nitrous & Tires',
        category: 'shop',
        district: 'Gray Point',
        x: PERF_SHOP_POS.x,
        z: PERF_SHOP_POS.z,
        roadX: PERF_SHOP_POS.x,
        roadZ: PERF_SHOP_POS.z,
        color: '#ff007f',
        tab: 'performance',
      },
      {
        id: 'bodyshop',
        name: 'Camden Body Shop',
        subtitle: 'Paint, Vinyls, Rims & Heat Reduction',
        category: 'shop',
        district: 'Point Camden',
        x: BODY_SHOP_POS.x,
        z: BODY_SHOP_POS.z,
        roadX: BODY_SHOP_POS.x,
        roadZ: BODY_SHOP_POS.z,
        color: '#e879f9',
        tab: 'body',
      },
    ],
    [],
  );

  const landmarkPlaces: SelectedPlace[] = useMemo(
    () =>
      ROCKPORT_LANDMARKS.map((lm) => {
        const roadNode = NODE_BY_ID[lm.roadNodeId];
        return {
          id: lm.id,
          name: lm.name,
          subtitle: lm.subtitle,
          category: 'landmark',
          district: lm.district,
          x: lm.x,
          z: lm.z,
          roadX: roadNode ? roadNode.x : lm.x,
          roadZ: roadNode ? roadNode.z : lm.z,
          color: lm.accent,
        };
      }),
    [],
  );

  const brokenBridgePlace: SelectedPlace = useMemo(
    () => ({
      id: 'old_broken_bridge',
      name: 'Old Rockport Bridge',
      subtitle: 'Final Escape Jump · Opens After Defeating Razor',
      category: 'bridge',
      district: 'Rosewood',
      x: BROKEN_BRIDGE_POS.x,
      z: BROKEN_BRIDGE_POS.z,
      roadX: NODE_BY_ID.rw_west_jct.x,
      roadZ: NODE_BY_ID.rw_west_jct.z,
      color: '#ff007f',
    }),
    [],
  );

  const districts = useMemo(
    () => [
      {
        name: 'Rosewood Hills',
        sub: 'Safehouse & College Ave',
        x: NODE_BY_ID.rw_safehouse.x,
        z: NODE_BY_ID.rw_safehouse.z,
      },
      {
        name: 'Rosewood Stadium',
        sub: 'Highway 99 & Stadium Loop',
        x: NODE_BY_ID.rw_ne_loop.x,
        z: NODE_BY_ID.rw_ne_loop.z,
      },
      {
        name: 'Gray Point Cliffs',
        sub: 'Lighthouse & Coastal Bend',
        x: NODE_BY_ID.gp_lighthouse_ne.x,
        z: NODE_BY_ID.gp_lighthouse_ne.z,
      },
      {
        name: 'Canyon Tunnel',
        sub: 'Gray Point Cliff Bore',
        x: NODE_BY_ID.gp_canyon_n.x,
        z: NODE_BY_ID.gp_canyon_n.z,
      },
      {
        name: 'Camden Beach',
        sub: 'Ocean Blvd & Pier',
        x: NODE_BY_ID.pc_beach_e.x,
        z: NODE_BY_ID.pc_beach_e.z,
      },
      {
        name: 'Camden Port',
        sub: 'Dockyard Way & Harbor Tunnel',
        x: NODE_BY_ID.pc_port_se.x,
        z: NODE_BY_ID.pc_port_se.z,
      },
      {
        name: 'Downtown Core',
        sub: 'Rockport Blvd & Spire',
        x: NODE_BY_ID.dt_center.x,
        z: NODE_BY_ID.dt_center.z,
      },
      {
        name: 'Rockport Arena',
        sub: 'South Expressway & Arena',
        x: NODE_BY_ID.dt_south_stadium.x,
        z: NODE_BY_ID.dt_south_stadium.z,
      },
    ],
    [],
  );

  const previewPlaceRoute = useMemo(() => {
    if (!selectedPlace) return null;
    return computeExactRoadRoute(
      playerX,
      playerZ,
      selectedPlace.roadX,
      selectedPlace.roadZ,
      selectedPlace.category === 'bridge',
    );
  }, [selectedPlace, playerX, playerZ]);

  const activeGpsInfo = useMemo(() => {
    if (!hud?.gpsTarget || hud.race) return null;
    return computeExactRoadRoute(playerX, playerZ, hud.gpsTarget.x, hud.gpsTarget.z, false);
  }, [hud?.gpsTarget, hud?.race, playerX, playerZ]);

  const primaryRouteData = useMemo(() => {
    if (selectedEvent) {
      const pts = selectedEvent.routePoints ?? selectedEvent.waypoints;
      const isLoop = selectedEvent.type === 'circuit' || selectedEvent.type === 'knockout';
      return {
        key: `ev_${selectedEvent.id}`,
        mode: 'event' as const,
        points: pts,
        analysis: analyzeRouteGeometry(pts, {
          isLoop,
          waypoints: selectedEvent.waypoints,
        }),
      };
    }
    if (previewPlaceRoute && previewPlaceRoute.points.length >= 2) {
      return {
        key: `place_${selectedPlace?.id}`,
        mode: 'preview' as const,
        points: previewPlaceRoute.points,
        analysis: analyzeRouteGeometry(previewPlaceRoute.points, { isLoop: false }),
      };
    }
    if (hud?.activeRoutePoints && hud.activeRoutePoints.length >= 2) {
      return {
        key: `active_${hud.race?.eventId ?? hud.gpsTarget?.label ?? 'gps'}`,
        mode: 'active' as const,
        points: hud.activeRoutePoints,
        analysis: analyzeRouteGeometry(hud.activeRoutePoints),
      };
    }
    return null;
  }, [
    selectedEvent,
    previewPlaceRoute,
    selectedPlace?.id,
    hud?.activeRoutePoints,
    hud?.race?.eventId,
    hud?.gpsTarget?.label,
  ]);

  const secondaryActiveRouteSvg = useMemo(() => {
    if (!hud?.activeRoutePoints || hud.activeRoutePoints.length < 2) return '';
    if (primaryRouteData?.mode === 'active') return '';
    return toSvgPolyline(hud.activeRoutePoints);
  }, [hud?.activeRoutePoints, primaryRouteData?.mode]);

  const primaryRouteSvg = useMemo(
    () => (primaryRouteData ? toSvgPolyline(primaryRouteData.points) : ''),
    [primaryRouteData],
  );

  // Refs for 60fps Forward-Facing 3D GPS camera & moving vehicle marker
  const mapPlaneRef = useRef<HTMLDivElement | null>(null);
  const routeVehicleRef = useRef<HTMLDivElement | null>(null);
  const navDistRef = useRef(0);
  const camYawRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef(0);
  const lastRouteKeyRef = useRef('');

  useEffect(() => {
    const k = primaryRouteData?.key ?? '';
    if (k !== lastRouteKeyRef.current) {
      lastRouteKeyRef.current = k;
      navDistRef.current = 0;
      camYawRef.current = null;
      setNavProgressPct(0);
    }
  }, [primaryRouteData?.key]);

  const livePlayerRef = useRef({ x: playerX, z: playerZ, heading: playerHeading });
  livePlayerRef.current = { x: playerX, z: playerZ, heading: playerHeading };

  const top2dZoomOrigin = useMemo(() => {
    if (focusMode === 'route' && primaryRouteData && primaryRouteData.points.length >= 2) {
      let minU = 1;
      let maxU = 0;
      let minV = 1;
      let maxV = 0;
      for (const p of primaryRouteData.points) {
        const uv = worldToUv(p.x, p.z);
        if (uv.u < minU) minU = uv.u;
        if (uv.u > maxU) maxU = uv.u;
        if (uv.v < minV) minV = uv.v;
        if (uv.v > maxV) maxV = uv.v;
      }
      return {
        left: (minU + maxU) * 50,
        top: (minV + maxV) * 50,
      };
    }
    return playerPt;
  }, [focusMode, primaryRouteData, playerPt]);

  useEffect(() => {
    let rafId = 0;
    let prevTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const route = primaryRouteData;
      let vehX = livePlayerRef.current.x;
      let vehZ = livePlayerRef.current.z;
      let vehAngleRad = Math.atan2(
        Math.cos(livePlayerRef.current.heading),
        Math.sin(livePlayerRef.current.heading),
      );
      let curDistM = 0;
      let totalLenM = route?.analysis.totalLengthM ?? 0;

      if (route && route.points.length >= 2) {
        if (navFollowTarget === 'route') {
          if (navPlaying) {
            const baseSpeed = Math.max(125, Math.min(220, totalLenM / 28));
            const previewTurn = findUpcomingTurn(route.points, route.analysis, navDistRef.current);
            const speedFactor =
              previewTurn.isBrakingZone && previewTurn.distanceM < 130 ? 0.62 : 1.0;
            navDistRef.current += baseSpeed * speedFactor * dt;
            if (route.analysis.isLoop) {
              navDistRef.current = navDistRef.current % Math.max(1, totalLenM);
            } else if (navDistRef.current > totalLenM) {
              navDistRef.current = 0;
            }
          }
          const pose = sampleRoutePose(route.points, navDistRef.current, route.analysis.isLoop);
          if (pose) {
            vehX = pose.x;
            vehZ = pose.z;
            vehAngleRad = pose.angleRad;
            curDistM = pose.distAlongM;
            totalLenM = pose.totalLengthM;
          }
        } else {
          curDistM = projectDistAlongRoute(route.points, vehX, vehZ);
        }
      }

      if (camYawRef.current === null) {
        camYawRef.current = vehAngleRad;
      } else {
        const diff = shortestAngleDiff(camYawRef.current, vehAngleRad);
        const blend = 1 - Math.exp(-5.2 * dt);
        camYawRef.current += diff * blend;
      }

      const vehUv = worldToUv(vehX, vehZ);

      if (routeVehicleRef.current && route && navFollowTarget === 'route') {
        const vehRotDeg = (vehAngleRad * 180) / Math.PI + 90;
        routeVehicleRef.current.style.left = `${(vehUv.u * 100).toFixed(4)}%`;
        routeVehicleRef.current.style.top = `${(vehUv.v * 100).toFixed(4)}%`;
        routeVehicleRef.current.style.transform = `translate(-50%, -50%) scale(${pinInvScale.toFixed(3)}) rotate(${vehRotDeg.toFixed(2)}deg)`;
      }

      if (mapPlaneRef.current) {
        if (cameraView === 'nav3d') {
          const rotDeg = -90 - (camYawRef.current * 180) / Math.PI;
          const anchorY = 0.67;
          mapPlaneRef.current.style.transformOrigin = `${(vehUv.u * 100).toFixed(4)}% ${(vehUv.v * 100).toFixed(4)}%`;
          mapPlaneRef.current.style.transform = `translate(${((0.5 - vehUv.u) * 100).toFixed(4)}%, ${((anchorY - vehUv.v) * 100).toFixed(4)}%) scale(${navScale}) rotate(${rotDeg.toFixed(2)}deg)`;
        } else {
          mapPlaneRef.current.style.transformOrigin = `${top2dZoomOrigin.left}% ${top2dZoomOrigin.top}%`;
          mapPlaneRef.current.style.transform = `scale(${zoom})`;
        }
      }

      if (now - lastUiSyncRef.current > 100) {
        lastUiSyncRef.current = now;
        if (route && route.points.length >= 2) {
          const nextTurn = findUpcomingTurn(route.points, route.analysis, curDistM);
          setNavGuidance(nextTurn);
          setNavProgressPct(
            totalLenM > 1 ? Math.min(100, Math.round((curDistM / totalLenM) * 100)) : 0,
          );
        } else {
          setNavGuidance(null);
          setNavProgressPct(0);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    primaryRouteData,
    cameraView,
    navPlaying,
    navFollowTarget,
    navScale,
    pinInvScale,
    zoom,
    top2dZoomOrigin.left,
    top2dZoomOrigin.top,
  ]);

  const gpsPinPt =
    hud?.gpsTarget && !hud.race ? worldToMapPercent(hud.gpsTarget.x, hud.gpsTarget.z) : null;

  const selectEvent = (ev: RaceEvent) => {
    setSelectedEvent(ev);
    setSelectedPlace(null);
    setNavFollowTarget('route');
  };

  const selectPlace = (place: SelectedPlace) => {
    setSelectedPlace(place);
    setSelectedEvent(null);
    setNavFollowTarget('route');
  };

  const formatKm = (meters: number) =>
    meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;

  const renderTrackAnalysisOverlay = (analysis: RouteTrackAnalysis) => {
    const s = pinInvScale;
    return (
      <>
        {/* 1. Glowing Neon Cyan Primary Racing Line */}
        <polyline
          points={primaryRouteSvg}
          fill="none"
          stroke="rgba(0, 240, 255, 0.38)"
          strokeWidth={14 * s}
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#nfs-glow-cyan)"
        />
        <polyline
          points={primaryRouteSvg}
          fill="none"
          stroke="#00f0ff"
          strokeWidth={5.4 * s}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={primaryRouteSvg}
          fill="none"
          stroke="#e0faff"
          strokeWidth={1.6 * s}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.92"
        />

        {/* 2. Braking Zone Markers */}
        {showBrakingZones &&
          analysis.corners.map((corner, idx) => {
            if (corner.brakingSegment.length < 2) return null;
            const brakePts = toSvgPolyline(corner.brakingSegment);
            return (
              <g key={`brake_${idx}`}>
                <polyline
                  points={brakePts}
                  fill="none"
                  stroke="rgba(255, 0, 127, 0.48)"
                  strokeWidth={12.5 * s}
                  strokeLinecap="butt"
                  strokeLinejoin="round"
                  filter="url(#nfs-glow-magenta)"
                />
                <polyline
                  points={brakePts}
                  fill="none"
                  stroke="#ff007f"
                  strokeWidth={5.6 * s}
                  strokeDasharray={`${7 * s} ${4.5 * s}`}
                  strokeLinecap="butt"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

        {/* 3. Sharp Corner, Hairpin & Chicane Neon Magenta Apex Highlights */}
        {showCornerMarkers &&
          analysis.corners.map((corner, idx) => {
            const apexPts = toSvgPolyline(corner.apexSegment);
            const pt = toSvgPt(corner.x, corner.z);
            const tagDist = (corner.kind === 'hairpin' ? 23 : 19) * s;
            const lx = pt.x + corner.outX * tagDist;
            const ly = pt.y + corner.outZ * tagDist;
            const badgeText =
              corner.kind === 'hairpin'
                ? 'HP'
                : corner.kind === 'chicane'
                  ? 'S'
                  : `${corner.angleDeg}°`;
            const accent = corner.kind === 'chicane' ? '#e879f9' : '#ff007f';

            return (
              <g key={`corner_${idx}`}>
                {apexPts && (
                  <>
                    <polyline
                      points={apexPts}
                      fill="none"
                      stroke="rgba(255, 0, 127, 0.48)"
                      strokeWidth={13 * s}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter="url(#nfs-glow-magenta)"
                    />
                    <polyline
                      points={apexPts}
                      fill="none"
                      stroke={accent}
                      strokeWidth={5.8 * s}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={(corner.kind === 'hairpin' ? 7 : 5.2) * s}
                  fill="#080b11"
                  stroke={accent}
                  strokeWidth={2 * s}
                />
                <circle cx={pt.x} cy={pt.y} r={2.2 * s} fill="#ffffff" />

                <line
                  x1={pt.x + corner.outX * 7 * s}
                  y1={pt.y + corner.outZ * 7 * s}
                  x2={lx}
                  y2={ly}
                  stroke={accent}
                  strokeWidth={1.3 * s}
                  opacity="0.85"
                />
                <g transform={`translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`}>
                  <rect
                    x={-13 * s}
                    y={-7.5 * s}
                    width={26 * s}
                    height={15 * s}
                    rx={3 * s}
                    fill="#080b11"
                    fillOpacity="0.92"
                    stroke={accent}
                    strokeWidth={1.3 * s}
                  />
                  <text
                    x="0"
                    y={0.6 * s}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize={8.5 * s}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {badgeText}
                  </text>
                </g>
              </g>
            );
          })}

        {/* 4. Directional Turn & Flow Chevrons */}
        {showFlowArrows &&
          analysis.arrows.map((arr, idx) => {
            const pt = toSvgPt(arr.x, arr.z);
            const deg = (arr.angleRad * 180) / Math.PI;
            const color = arr.isCornerExit ? '#ff4fa3' : '#00f0ff';
            return (
              <g
                key={`arr_${idx}`}
                transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${s.toFixed(3)})`}
              >
                <polygon
                  points="7.5,0 -4.2,-5.4 -1.2,0 -4.2,5.4"
                  fill="#080b11"
                  stroke={color}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <polygon points="4.8,0 -2.2,-3 -0.4,0 -2.2,3" fill="#ffffff" />
              </g>
            );
          })}

        {/* 5. Numbered Checkpoint Gates */}
        {showCheckpoints &&
          analysis.checkpoints.map((cp) => {
            const pt = toSvgPt(cp.x, cp.z);
            return (
              <g
                key={`cp_${cp.index}`}
                transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${s.toFixed(3)})`}
              >
                <line
                  x1="0"
                  y1="-11"
                  x2="0"
                  y2="11"
                  transform={`rotate(${cp.angleDeg.toFixed(1)})`}
                  stroke="#00f0ff"
                  strokeWidth="2.4"
                  strokeDasharray="3 2"
                />
                <rect
                  x="-6.5"
                  y="-6.5"
                  width="13"
                  height="13"
                  transform="rotate(45)"
                  fill="#080b11"
                  stroke="#00f0ff"
                  strokeWidth="1.8"
                />
                <text
                  x="0"
                  y="0.5"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#e0faff"
                  fontSize="7.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {cp.index}
                </text>
              </g>
            );
          })}

        {/* 6. Checkered Start / Finish Gate */}
        {showCheckpoints &&
          analysis.startGate &&
          (() => {
            const pt = toSvgPt(analysis.startGate.x, analysis.startGate.z);
            const perpDeg = analysis.startGate.angleDeg + 90;
            return (
              <g transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${s.toFixed(3)})`}>
                <g transform={`rotate(${perpDeg.toFixed(1)})`}>
                  <rect
                    x="-15"
                    y="-4.5"
                    width="30"
                    height="9"
                    rx="1.5"
                    fill="#080b11"
                    stroke="#00f0ff"
                    strokeWidth="1.8"
                  />
                  {[-12, -6, 0, 6].map((cx, ci) => (
                    <g key={ci}>
                      <rect x={cx} y="-3.2" width="3" height="3.2" fill="#ffffff" />
                      <rect x={cx + 3} y="0" width="3" height="3.2" fill="#ffffff" />
                    </g>
                  ))}
                </g>
                <g transform="translate(0, -18)">
                  <rect
                    x="-22"
                    y="-7"
                    width="44"
                    height="14"
                    rx="3"
                    fill="#080b11"
                    stroke="#00f0ff"
                    strokeWidth="1.4"
                  />
                  <text
                    x="0"
                    y="0.4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#00f0ff"
                    fontSize="8"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {analysis.isLoop ? 'S / F' : 'START'}
                  </text>
                </g>
              </g>
            );
          })()}

        {/* Separate Finish Checkered Gate */}
        {showCheckpoints &&
          analysis.finishGate &&
          (() => {
            const pt = toSvgPt(analysis.finishGate.x, analysis.finishGate.z);
            const perpDeg = analysis.finishGate.angleDeg + 90;
            return (
              <g transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${s.toFixed(3)})`}>
                <g transform={`rotate(${perpDeg.toFixed(1)})`}>
                  <rect
                    x="-15"
                    y="-4.5"
                    width="30"
                    height="9"
                    rx="1.5"
                    fill="#080b11"
                    stroke="#ff007f"
                    strokeWidth="1.8"
                  />
                  {[-12, -6, 0, 6].map((cx, ci) => (
                    <g key={ci}>
                      <rect x={cx} y="-3.2" width="3" height="3.2" fill="#ffffff" />
                      <rect x={cx + 3} y="0" width="3" height="3.2" fill="#ffffff" />
                    </g>
                  ))}
                </g>
                <g transform="translate(0, -18)">
                  <rect
                    x="-24"
                    y="-7"
                    width="48"
                    height="14"
                    rx="3"
                    fill="#080b11"
                    stroke="#ff007f"
                    strokeWidth="1.4"
                  />
                  <text
                    x="0"
                    y="0.4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ff4fa3"
                    fontSize="8"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    FINISH
                  </text>
                </g>
              </g>
            );
          })()}
      </>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 md:p-7 bg-[#04070d]/62"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rockport Route Map HUD Pop-Up"
    >
      {/* Hidden Map File Upload Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onUploadMap) {
            onUploadMap(file);
          }
          e.target.value = '';
        }}
      />

      {/* Glowing Need for Speed Pop-Up HUD Overlay Window */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[1260px] h-[min(88vh,820px)] rounded-2xl bg-[#070b12]/96 border border-[#00f0ff]/48 shadow-[0_0_56px_rgba(0,240,255,0.22),0_0_24px_rgba(255,0,127,0.14)] overflow-hidden flex flex-col"
      >
        {/* Top Glowing Neon Cyan-to-Magenta HUD Edge Strip */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: 'linear-gradient(90deg, #00f0ff 0%, #38bdf8 55%, #ff007f 100%)',
          }}
        />

        {/* Crisp Corner Tactical Brackets */}
        <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00f0ff]/80 rounded-tl-sm z-40" />
        <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#ff007f]/80 rounded-tr-sm z-40" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#00f0ff]/80 rounded-bl-sm z-40" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-[#ff007f]/80 rounded-br-sm z-40" />

        {/* Single-Row Glowing HUD Pop-Up Header */}
        <header className="flex items-center justify-between gap-4 px-5 py-3 border-b border-slate-800/90 bg-[#080d16]/95 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Compass className="w-5 h-5 text-[#00f0ff] shrink-0" />
            <h2 className="font-display italic font-extrabold text-lg sm:text-xl uppercase tracking-tight text-white whitespace-nowrap">
              Rockport Route Map
            </h2>
            <span className="hidden md:inline text-slate-600">·</span>
            <span className="hidden md:inline text-xs font-mono-num text-slate-400 truncate">
              {customMap
                ? `Custom Map: ${customMap.name}`
                : hud
                  ? `${hud.districtName} · ${hud.streetName || hud.areaName}`
                  : '10 × 10 km Street Grid'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onUploadMap && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d1524] hover:bg-[#142238] border border-[#00f0ff]/35 text-[#67f6ff] text-xs font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Map</span>
              </button>
            )}
            {customMap && onResetCustomMap && (
              <button
                onClick={onResetCustomMap}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-mono-num cursor-pointer transition-colors whitespace-nowrap"
                title="Restore default Rockport vector map"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Default</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#00f0ff] hover:bg-[#4ff6ff] text-[#06090f] font-display italic font-extrabold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>{closeLabel}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Pop-Up Content Body: Interactive Map Stage (Left) + Compact Route Sidebar (Right) */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Left Interactive Forward-Facing 3D GPS / Top-Down 2D Route Viewport */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 bg-[#06090f]/90 overflow-hidden">
            <div className="relative w-full h-full rounded-xl bg-[#080b11] border border-slate-800/90 overflow-hidden shadow-inner">
              {/* Top Controls inside Map Viewport */}
              <div className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                  {/* 3D Nav / 2D Map Switch */}
                  <div className="flex items-center gap-1 rounded-lg bg-[#080b11]/94 border border-slate-700/80 p-1">
                    <button
                      onClick={() => setCameraView('nav3d')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        cameraView === 'nav3d'
                          ? 'bg-[#00f0ff] text-[#06090f]'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Navigation className="w-3 h-3" />
                      <span>3D Nav</span>
                    </button>
                    <button
                      onClick={() => setCameraView('top2d')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        cameraView === 'top2d'
                          ? 'bg-[#00f0ff] text-[#06090f]'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <MapIcon className="w-3 h-3" />
                      <span>2D Full</span>
                    </button>
                  </div>

                  {/* Zoom Selector */}
                  <div className="flex items-center gap-1 rounded-lg bg-[#080b11]/94 border border-slate-700/80 p-1">
                    <ZoomIn className="w-3.5 h-3.5 text-[#00f0ff] mx-1" />
                    {([1, 2, 3] as const).map((z) => (
                      <button
                        key={z}
                        onClick={() => setZoom(z)}
                        className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-bold cursor-pointer transition-colors whitespace-nowrap ${
                          zoom === z
                            ? 'bg-[#ff007f] text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {z}×
                      </button>
                    ))}
                  </div>

                  {/* Moving Vehicle Marker Playback Controls */}
                  {primaryRouteData && (
                    <div className="flex items-center gap-1 rounded-lg bg-[#080b11]/94 border border-slate-700/80 p-1">
                      <button
                        onClick={() => {
                          setNavFollowTarget('route');
                          setNavPlaying((p) => !p);
                        }}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {navPlaying && navFollowTarget === 'route' ? (
                          <Pause className="w-3 h-3 text-[#00f0ff]" />
                        ) : (
                          <Play className="w-3 h-3 text-[#00f0ff]" />
                        )}
                        <span>{navPlaying && navFollowTarget === 'route' ? 'Pause' : 'Run'}</span>
                      </button>
                      <button
                        onClick={() => setNavFollowTarget((t) => (t === 'route' ? 'car' : 'route'))}
                        className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                          navFollowTarget === 'car'
                            ? 'bg-[#00f0ff]/20 text-[#67f6ff]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>{navFollowTarget === 'car' ? 'My Car' : 'Route Car'}</span>
                      </button>
                    </div>
                  )}

                  {cameraView === 'top2d' && zoom > 1 && primaryRouteData && (
                    <button
                      onClick={() => setFocusMode((m) => (m === 'player' ? 'route' : 'player'))}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        focusMode === 'route'
                          ? 'bg-[#ff007f]/20 border-[#ff007f]/70 text-pink-200'
                          : 'bg-[#080b11]/94 border-slate-700/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>{focusMode === 'route' ? 'Track' : 'Car'}</span>
                    </button>
                  )}
                </div>

                {/* Tactical Vector Layer Toggles */}
                <div className="flex items-center gap-1 rounded-lg bg-[#080b11]/94 border border-slate-700/80 p-1 pointer-events-auto">
                  <button
                    onClick={() => setShowBrakingZones((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      showBrakingZones
                        ? 'bg-[#ff007f]/25 text-[#ff66b2] border border-[#ff007f]/50'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Braking
                  </button>
                  <button
                    onClick={() => setShowCornerMarkers((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      showCornerMarkers
                        ? 'bg-[#ff007f]/25 text-[#ff66b2] border border-[#ff007f]/50'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Corners
                  </button>
                  <button
                    onClick={() => setShowFlowArrows((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      showFlowArrows
                        ? 'bg-[#00f0ff]/20 text-[#67f6ff] border border-[#00f0ff]/45'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Arrows
                  </button>
                  <button
                    onClick={() => setShowCheckpoints((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      showCheckpoints
                        ? 'bg-[#00f0ff]/20 text-[#67f6ff] border border-[#00f0ff]/45'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Gates
                  </button>
                </div>
              </div>

              {/* Live Forward Directional Turn-by-Turn Indicator Card */}
              {navGuidance && primaryRouteData && (
                <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none w-[min(370px,calc(100%-1.5rem))]">
                  <div
                    className={`rounded-xl px-4 py-2.5 border shadow-[0_0_24px_rgba(0,240,255,0.18)] transition-colors ${
                      navGuidance.isBrakingZone
                        ? 'bg-[#1a0814]/95 border-[#ff007f]/80'
                        : 'bg-[#080d16]/95 border-[#00f0ff]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
                            navGuidance.isBrakingZone
                              ? 'bg-[#ff007f]/20 border-[#ff007f]/60'
                              : 'bg-[#00f0ff]/12 border-[#00f0ff]/45'
                          }`}
                        >
                          <TurnDirectionIcon guidance={navGuidance} size={26} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[10px] font-mono-num">
                            <span
                              className={
                                navGuidance.isBrakingZone
                                  ? 'text-[#ff4fa3] font-bold'
                                  : 'text-[#00f0ff] font-semibold'
                              }
                            >
                              {navGuidance.isBrakingZone ? 'BRAKE ZONE' : 'NEXT TURN'}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-400">{navProgressPct}% Route</span>
                          </div>
                          <div className="font-display italic font-extrabold text-lg uppercase tracking-tight text-white truncate leading-tight">
                            {navGuidance.label}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div
                          className={`text-xl font-bold leading-none ${
                            navGuidance.isBrakingZone ? 'text-[#ff4fa3]' : 'text-[#00f0ff]'
                          }`}
                        >
                          {navGuidance.distanceM >= 1000
                            ? `${(navGuidance.distanceM / 1000).toFixed(1)}km`
                            : `${navGuidance.distanceM}m`}
                        </div>
                        {navGuidance.angleDeg > 0 && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {navGuidance.angleDeg}° bend
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-1 w-full rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${navProgressPct}%`,
                          background: navGuidance.isBrakingZone
                            ? 'linear-gradient(90deg, #00f0ff, #ff007f)'
                            : '#00f0ff',
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Subtle Top Horizon Depth Vignette in 3D Nav View */}
              {cameraView === 'nav3d' && (
                <div
                  className="absolute inset-x-0 top-0 h-24 z-20 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(to bottom, #06090f 0%, rgba(6, 9, 15, 0.62) 48%, transparent 100%)',
                  }}
                />
              )}

              {/* Centered Square Map Stage inside Viewport */}
              <div className="w-full h-full flex items-center justify-center">
                <div
                  className="relative h-full max-w-full aspect-square"
                  style={{
                    perspective: cameraView === 'nav3d' ? '900px' : 'none',
                  }}
                >
                  <div
                    className="w-full h-full transition-transform duration-500 ease-out"
                    style={{
                      transform: cameraView === 'nav3d' ? 'rotateX(43deg)' : 'rotateX(0deg)',
                      transformOrigin: '50% 67%',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    <div ref={mapPlaneRef} className="relative w-full h-full will-change-transform">
                      <img
                        src={activeMapUrl}
                        alt={
                          customMap
                            ? `Uploaded route map: ${customMap.name}`
                            : 'Rockport County dark asphalt top-down street racing map with crisp intersections, side streets, bridges, and tunnels'
                        }
                        className="w-full h-full object-fill select-none"
                      />

                      {/* Glowing Neon Cyan & Magenta Vector Route Overlay */}
                      <svg
                        viewBox="0 0 1000 1000"
                        className="absolute inset-0 w-full h-full pointer-events-none z-[6]"
                      >
                        <defs>
                          <filter id="nfs-glow-cyan" x="-25%" y="-25%" width="150%" height="150%">
                            <feGaussianBlur stdDeviation="4.2" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                          <filter id="nfs-glow-magenta" x="-25%" y="-25%" width="150%" height="150%">
                            <feGaussianBlur stdDeviation="4.5" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                        </defs>

                        {secondaryActiveRouteSvg && (
                          <polyline
                            points={secondaryActiveRouteSvg}
                            fill="none"
                            stroke="#00f0ff"
                            strokeOpacity="0.45"
                            strokeWidth={3.5 * pinInvScale}
                            strokeDasharray={`${8 * pinInvScale} ${6 * pinInvScale}`}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {primaryRouteData && renderTrackAnalysisOverlay(primaryRouteData.analysis)}
                      </svg>

                      {/* Clickable 3D-Synced Landmark Pinpoints */}
                      {landmarkPlaces.map((lm) => {
                        const pt = worldToMapPercent(lm.x, lm.z);
                        const isSelected = selectedPlace?.id === lm.id;
                        return (
                          <button
                            key={lm.id}
                            onClick={() => selectPlace(lm)}
                            style={{
                              left: `${pt.left}%`,
                              top: `${pt.top}%`,
                              transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                            }}
                            className="absolute group cursor-pointer z-[9]"
                            title={`${lm.name} — ${lm.subtitle}`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded-full border-2 transition-transform ${
                                isSelected
                                  ? 'scale-125 border-white shadow-[0_0_10px_rgba(0,240,255,0.85)]'
                                  : 'border-[#080b11] group-hover:scale-125'
                              }`}
                              style={{ backgroundColor: isSelected ? '#00f0ff' : '#94a3b8' }}
                            />
                          </button>
                        );
                      })}

                      {/* Safehouse & Shops */}
                      {shops.map((shop) => {
                        const pt = worldToMapPercent(shop.x, shop.z);
                        const isSelected = selectedPlace?.id === shop.id;
                        return (
                          <button
                            key={shop.id}
                            onClick={() => selectPlace(shop)}
                            style={{
                              left: `${pt.left}%`,
                              top: `${pt.top}%`,
                              transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                            }}
                            className="absolute group cursor-pointer z-10"
                            title={shop.name}
                          >
                            <div
                              className={`w-4 h-4 rounded border-2 shadow-md transition-transform ${
                                isSelected
                                  ? 'border-white scale-125'
                                  : 'border-[#080b11] group-hover:scale-125'
                              }`}
                              style={{ backgroundColor: shop.color }}
                            />
                            {cameraView === 'top2d' && (
                              <span className="hidden md:block absolute left-5 top-1/2 -translate-y-1/2 rounded bg-[#080b11]/92 border border-slate-700/80 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold uppercase text-slate-100 whitespace-nowrap pointer-events-none">
                                {shop.name}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {/* Live Road Accident Hazards */}
                      {liveAccidents.map((acc, idx) => {
                        const pt = worldToMapPercent(acc.x, acc.z);
                        return (
                          <div
                            key={`acc_wm_${idx}`}
                            style={{
                              left: `${pt.left}%`,
                              top: `${pt.top}%`,
                              transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                            }}
                            className="absolute z-15 pointer-events-none"
                            title="Active Road Accident"
                          >
                            <div className="w-4 h-4 rounded bg-[#fbbf24] border border-[#ff007f] flex items-center justify-center text-[#080b11]">
                              <AlertTriangle className="w-3 h-3" />
                            </div>
                          </div>
                        );
                      })}

                      {/* Race Event Start Pins */}
                      {availableEvents.map((ev) => {
                        const wp = ev.waypoints[0];
                        const pt = worldToMapPercent(wp.x, wp.z);
                        const isSelected = selectedEvent?.id === ev.id;
                        const won = career.completedEventIds.includes(ev.id);
                        return (
                          <button
                            key={ev.id}
                            onClick={() => selectEvent(ev)}
                            style={{
                              left: `${pt.left}%`,
                              top: `${pt.top}%`,
                              transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                            }}
                            className={`absolute w-5 h-5 rounded-full flex items-center justify-center border-2 transition-transform cursor-pointer z-10 ${
                              isSelected
                                ? 'bg-[#ff007f] border-white text-white shadow-[0_0_12px_rgba(255,0,127,0.9)]'
                                : won
                                  ? 'bg-[#00f0ff] border-[#080b11] text-[#080b11]'
                                  : 'bg-[#121926] border-[#00f0ff] text-[#00f0ff]'
                            }`}
                            title={`${ev.name} (${ev.type})`}
                          >
                            <Flag className="w-2.5 h-2.5" />
                          </button>
                        );
                      })}

                      {/* Old Rockport Broken Bridge Pin */}
                      {(() => {
                        const pt = worldToMapPercent(BROKEN_BRIDGE_POS.x, BROKEN_BRIDGE_POS.z);
                        const isSelected = selectedPlace?.id === brokenBridgePlace.id;
                        return (
                          <button
                            onClick={() => selectPlace(brokenBridgePlace)}
                            style={{
                              left: `${pt.left}%`,
                              top: `${pt.top}%`,
                              transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                            }}
                            className="absolute z-15 cursor-pointer group"
                            title="Old Rockport Broken Bridge"
                          >
                            <span
                              className={`block w-3.5 h-3.5 rounded-full bg-[#ff007f] border-2 ${
                                isSelected
                                  ? 'border-[#00f0ff] scale-125'
                                  : 'border-white group-hover:scale-125'
                              } transition-transform`}
                            />
                            {cameraView === 'top2d' && (
                              <span className="absolute left-5 top-1/2 -translate-y-1/2 rounded bg-[#160812]/95 border border-[#ff007f]/60 px-1.5 py-0.5 text-[10px] font-mono-num font-bold uppercase text-pink-200 whitespace-nowrap pointer-events-none">
                                Old Bridge
                              </span>
                            )}
                          </button>
                        );
                      })()}

                      {/* Active GPS Destination Crosshair */}
                      {gpsPinPt && hud?.gpsTarget && (
                        <div
                          style={{
                            left: `${gpsPinPt.left}%`,
                            top: `${gpsPinPt.top}%`,
                            transform: `translate(-50%, -50%) scale(${pinInvScale})`,
                          }}
                          className="absolute z-[18] pointer-events-none"
                        >
                          <div className="w-5 h-5 rounded-full border-2 border-[#00f0ff] bg-[#080b11]/85 flex items-center justify-center shadow-[0_0_14px_rgba(0,240,255,0.9)]">
                            <div className="w-2 h-2 rounded-full bg-[#ffffff]" />
                          </div>
                        </div>
                      )}

                      {/* Moving Vehicle Marker gliding smoothly along the route */}
                      {primaryRouteData && navFollowTarget === 'route' && (
                        <div
                          ref={routeVehicleRef}
                          className="absolute z-[24] pointer-events-none will-change-transform"
                        >
                          <svg width="44" height="58" viewBox="0 0 44 58" className="overflow-visible">
                            <defs>
                              <linearGradient id="nav-headlight" x1="0" y1="1" x2="0" y2="0">
                                <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.48" />
                                <stop offset="100%" stopColor="#00f0ff" stopOpacity="0" />
                              </linearGradient>
                              <linearGradient id="nav-taillight" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#ff007f" stopOpacity="0.72" />
                                <stop offset="100%" stopColor="#ff007f" stopOpacity="0" />
                              </linearGradient>
                            </defs>
                            <polygon points="15,20 29,20 39,-14 5,-14" fill="url(#nav-headlight)" />
                            <rect x="15" y="42" width="3.2" height="14" rx="1.6" fill="url(#nav-taillight)" />
                            <rect x="25.8" y="42" width="3.2" height="14" rx="1.6" fill="url(#nav-taillight)" />
                            <circle cx="22" cy="30" r="14" fill="rgba(0, 240, 255, 0.14)" stroke="#00f0ff" strokeWidth="1.5" />
                            <polygon
                              points="22,13 13,40 22,34.5 31,40"
                              fill="#ffffff"
                              stroke="#00f0ff"
                              strokeWidth="2.2"
                              strokeLinejoin="round"
                            />
                            <polygon points="22,18 17.5,33 22,30.5 26.5,33" fill="#00f0ff" />
                          </svg>
                        </div>
                      )}

                      {/* Live Player Car Marker */}
                      <div
                        style={{
                          left: `${playerPt.left}%`,
                          top: `${playerPt.top}%`,
                          transform: `translate(-50%, -50%) scale(${pinInvScale}) rotate(${Math.round(180 - (playerHeading * 180) / Math.PI)}deg)`,
                        }}
                        className="absolute z-20 pointer-events-none"
                      >
                        <svg width="28" height="28" viewBox="0 0 28 28">
                          <polygon
                            points="14,2 5,24 14,19 23,24"
                            fill={navFollowTarget === 'car' ? '#ffffff' : '#ff007f'}
                            stroke="#00f0ff"
                            strokeWidth="2.2"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Docked Compact Tactical Track & GPS Sidebar */}
          <aside className="w-full lg:w-[368px] bg-[#080c14]/96 border-t lg:border-t-0 lg:border-l border-slate-800/90 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Active GPS Navigation Status */}
              {hud?.gpsTarget && !hud.race && activeGpsInfo && (
                <div className="p-3.5 rounded-xl bg-[#0c1522] border border-[#00f0ff]/35">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Navigation className="w-4 h-4 text-[#00f0ff] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono-num text-[#00f0ff]">
                          Active GPS · {formatKm(activeGpsInfo.totalLengthM)}
                        </div>
                        <div className="font-display italic font-bold text-base uppercase text-white truncate">
                          {hud.gpsTarget.label}
                        </div>
                      </div>
                    </div>
                    {onClearGps && (
                      <button
                        onClick={onClearGps}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono-num text-slate-200 cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {activeGpsInfo.streetNames.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800 text-[11px] font-mono-num text-slate-300 leading-relaxed">
                      {activeGpsInfo.streetNames.slice(0, 5).join(' → ')}
                      {activeGpsInfo.streetNames.length > 5 ? ' → …' : ''}
                    </div>
                  )}
                </div>
              )}

              {/* Selected Place / Landmark / Shop Panel */}
              {selectedPlace && (
                <div className="p-3.5 rounded-xl bg-[#0e1420] border border-slate-800">
                  <div className="flex items-center justify-between text-xs font-mono-num text-slate-400">
                    <span
                      className="flex items-center gap-1.5 font-semibold"
                      style={{ color: selectedPlace.color }}
                    >
                      {selectedPlace.category === 'shop' ? (
                        <Store className="w-3.5 h-3.5" />
                      ) : selectedPlace.category === 'bridge' ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : (
                        <Landmark className="w-3.5 h-3.5" />
                      )}
                      {selectedPlace.district}
                    </span>
                    {previewPlaceRoute && (
                      <span className="text-[#00f0ff] font-semibold">
                        {formatKm(previewPlaceRoute.totalLengthM)}
                      </span>
                    )}
                  </div>
                  <div className="font-display italic font-extrabold text-xl text-white uppercase tracking-tight mt-1">
                    {selectedPlace.name}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{selectedPlace.subtitle}</div>
                  {previewPlaceRoute && previewPlaceRoute.streetNames.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800 text-[11px] font-mono-num text-slate-300 leading-snug">
                      <span className="text-slate-500 mr-1.5">Route:</span>
                      {previewPlaceRoute.streetNames.slice(0, 4).join(' → ')}
                      {previewPlaceRoute.streetNames.length > 4 ? ' → …' : ''}
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    {selectedPlace.tab && (
                      <button
                        onClick={() => onOpenSafehouseTab(selectedPlace.tab!)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#ff007f] hover:bg-[#ff2b95] text-white font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Enter</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        onSetGps(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name);
                        onClose();
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#00f0ff]/15 hover:bg-[#00f0ff]/25 border border-[#00f0ff]/45 text-[#67f6ff] font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Set GPS</span>
                    </button>
                    <button
                      onClick={() =>
                        onTeleport(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name)
                      }
                      className="px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-100 font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#00f0ff]" />
                      <span>Drive</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Selected Race Track Card + Exact Track Geometry Telemetry */}
              {selectedEvent && primaryRouteData?.mode === 'event' && (
                <div className="p-3.5 rounded-xl bg-[#0e1420] border border-slate-800">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[#00f0ff] font-semibold capitalize">
                      {selectedEvent.type}
                    </span>
                    <span className="text-slate-400">
                      {selectedEvent.district}
                      {selectedEvent.laps > 1 ? ` · ${selectedEvent.laps} Laps` : ''}
                    </span>
                  </div>
                  <div className="font-display italic font-extrabold text-xl text-white uppercase tracking-tight mt-0.5">
                    {selectedEvent.name}
                  </div>
                  <div className="text-xs font-mono-num text-slate-300 mt-1">
                    <span className="text-[#00f0ff] font-semibold">
                      ${selectedEvent.cashReward.toLocaleString()}
                    </span>
                    <span className="text-slate-600 mx-1.5">·</span>
                    <span>+{selectedEvent.bountyReward.toLocaleString()} Bounty</span>
                    <span className="text-slate-600 mx-1.5">·</span>
                    <span>{formatKm(primaryRouteData.analysis.totalLengthM)}</span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800 grid grid-cols-3 gap-x-2.5 gap-y-2 font-mono-num">
                    <div>
                      <div className="text-[10px] text-slate-500">Hairpins</div>
                      <div className="text-sm font-bold text-[#ff4fa3]">
                        {primaryRouteData.analysis.stats.hairpins}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Chicanes</div>
                      <div className="text-sm font-bold text-[#e879f9]">
                        {primaryRouteData.analysis.stats.chicanes}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Sharp Turns</div>
                      <div className="text-sm font-bold text-[#ff4fa3]">
                        {primaryRouteData.analysis.stats.sharpCorners}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Brake Zones</div>
                      <div className="text-sm font-bold text-white">
                        {primaryRouteData.analysis.stats.brakingZones}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Straights</div>
                      <div className="text-sm font-bold text-[#00f0ff]">
                        {primaryRouteData.analysis.stats.straightaways}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Checkpoints</div>
                      <div className="text-sm font-bold text-[#00f0ff]">
                        {primaryRouteData.analysis.checkpoints.length}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      onClick={() => onLaunchEvent(selectedEvent)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#ff007f] hover:bg-[#ff2b95] text-white font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Start Race</span>
                    </button>
                    <button
                      onClick={() => {
                        onSetGps(
                          selectedEvent.waypoints[0].x,
                          selectedEvent.waypoints[0].z,
                          selectedEvent.name,
                        );
                        onClose();
                      }}
                      className="px-3 py-2 rounded-lg bg-[#00f0ff]/15 hover:bg-[#00f0ff]/25 border border-[#00f0ff]/45 text-[#67f6ff] font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Set GPS</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Track Selector List */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono-num text-slate-400 mb-2">
                  <span className="flex items-center gap-1.5">
                    <Route className="w-3.5 h-3.5 text-[#00f0ff]" />
                    <span>Street Race Routes</span>
                  </span>
                  <span className="text-slate-500">{availableEvents.length} available</span>
                </div>
                <div className="space-y-1 max-h-[168px] overflow-y-auto pr-1">
                  {availableEvents.map((ev) => {
                    const isSel = selectedEvent?.id === ev.id;
                    const won = career.completedEventIds.includes(ev.id);
                    return (
                      <button
                        key={ev.id}
                        onClick={() => selectEvent(ev)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer border ${
                          isSel
                            ? 'bg-[#00f0ff]/12 border-[#00f0ff]/55 text-white'
                            : 'bg-[#0d121d] border-slate-800/80 text-slate-300 hover:bg-[#131b2b] hover:text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display italic font-bold text-sm uppercase truncate">
                            {ev.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400 capitalize truncate">
                            {ev.type} · {ev.district}
                            {won ? ' · Cleared' : ''}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-num text-[#00f0ff] shrink-0">
                          ${ev.cashReward.toLocaleString()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick District Fast-Travel */}
              <div>
                <div className="text-xs font-mono-num text-slate-400 mb-2">
                  Fast Travel · Districts &amp; Tunnels
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {districts.map((d) => (
                    <button
                      key={d.name}
                      onClick={() => onTeleport(d.x, d.z, d.name)}
                      className="px-2.5 py-2 rounded-lg bg-[#0d121d] hover:bg-[#141d2e] border border-slate-800/80 hover:border-[#00f0ff]/50 text-left transition-colors cursor-pointer"
                    >
                      <div className="font-display italic font-bold text-xs uppercase text-white leading-tight truncate">
                        {d.name}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-400 mt-0.5 truncate">
                        {d.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Vector Map Key */}
              <div className="pt-3 border-t border-slate-800 space-y-1.5 text-[11px] text-slate-400 font-mono-num">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-1 rounded-full bg-[#00f0ff] shadow-[0_0_6px_#00f0ff] inline-block shrink-0" />
                  <span>Racing Line &amp; Active GPS Path</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-1 rounded-full bg-[#ff007f] shadow-[0_0_6px_#ff007f] inline-block shrink-0" />
                  <span>Braking Zones, Hairpins &amp; Sharp Corners</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rotate-45 border border-[#00f0ff] bg-[#080b11] inline-block shrink-0 ml-1" />
                  <span>Checkpoints &amp; Start / Finish Gates</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
