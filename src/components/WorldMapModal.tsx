import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Flag,
  MapPin,
  Minus,
  Navigation,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Route,
  Search,
  Store,
  TrainFront,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildCustomTrackFromUserPoints,
  buildRaceEventFromCustomTrack,
  type CustomMapTrack,
} from '../game/customMapParser';
import {
  BODY_SHOP_POS,
  BROKEN_BRIDGE_POS,
  DEALERSHIP_POS,
  PERF_SHOP_POS,
  RACE_EVENTS,
  SAFEHOUSE_POS,
} from '../game/data';
import { RAILWAY_STATION_POS, RAILWAY_TRACK_POINTS } from '../game/railwaySystem';
import {
  computeExactRoadRoute,
  EDGE_POLYLINES,
  getBiomeAt,
  getStreetNameForEdge,
  NODE_BY_ID,
  projectOntoRoadNetwork,
  ROAD_WIDTH,
  ROCKPORT_LANDMARKS,
  ROCKPORT_NODES,
  uvToWorld,
  WORLD_SIZE,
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
import { GameEmblem } from './GameLogo';
import { TurnDirectionIcon } from './TurnDirectionIcon';

interface WorldMapModalProps {
  career: CareerState;
  hud: HudSnapshot | null;
  customTrack?: CustomMapTrack | null;
  uploadError?: string | null;
  onUploadMap?: (file: File) => void;
  onUpdateCustomTrack?: (track: CustomMapTrack) => void;
  onResetCustomMap?: () => void;
  onDriveCustomTrack?: () => void;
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

function shortestAngleDiff(fromRad: number, toRad: number): number {
  return Math.atan2(Math.sin(toRad - fromRad), Math.cos(toRad - fromRad));
}

function getBounds(pts: Array<{ x: number; z: number }>) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  if (!Number.isFinite(minX)) {
    return { cx: 0, cz: 0, span: WORLD_SIZE };
  }
  return {
    cx: (minX + maxX) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    span: Math.max(maxX - minX, maxZ - minZ, 900),
  };
}

export function WorldMapModal({
  career,
  hud,
  customTrack = null,
  uploadError = null,
  onUploadMap,
  onUpdateCustomTrack,
  onResetCustomMap,
  onDriveCustomTrack,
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

  // Default to full 2D Overhead Map; supports 2D Overhead, zoomed Street View, and Forward Nav
  const [cameraView, setCameraView] = useState<'top2d' | 'street' | 'nav3d'>('top2d');
  const [navPlaying, setNavPlaying] = useState(true);
  const [navFollowTarget, setNavFollowTarget] = useState<'route' | 'car'>('route');

  // 2D Overhead / Street View camera pan & zoom state (1.0 = full 10x10km map fits viewport)
  const [camCenter, setCamCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [camZoom, setCamZoom] = useState<number>(1.04);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  // Selected street highlight & sidebar directory tabs
  const [selectedStreetName, setSelectedStreetName] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'routes' | 'streets' | 'places'>('routes');
  const [streetQuery, setStreetQuery] = useState('');

  // Layer toggles
  const [showStreetNames, setShowStreetNames] = useState(true);
  const [showSignals, setShowSignals] = useState(true);
  const [showBrakingZones, setShowBrakingZones] = useState(true);
  const [showCornerMarkers, setShowCornerMarkers] = useState(true);
  const [showCheckpoints, setShowCheckpoints] = useState(true);

  const allStreets = useMemo(() => {
    const biomeLabel = (b: string) =>
      b === 'rosewood'
        ? 'Rosewood'
        : b === 'graypoint'
          ? 'Gray Point'
          : b === 'camden'
            ? 'Point Camden'
            : 'Downtown';

    const byName = new Map<
      string,
      {
        streetName: string;
        district: string;
        isHighway: boolean;
        isBridge: boolean;
        isTunnel: boolean;
        centerX: number;
        centerZ: number;
        totalLengthM: number;
        longestSegM: number;
      }
    >();

    for (const edge of EDGE_POLYLINES) {
      if (edge.points.length < 2) continue;
      let segLen = 0;
      for (let i = 1; i < edge.points.length; i++) {
        segLen += Math.hypot(
          edge.points[i].x - edge.points[i - 1].x,
          edge.points[i].z - edge.points[i - 1].z,
        );
      }
      const mid = edge.points[Math.floor(edge.points.length / 2)];
      const existing = byName.get(edge.streetName);
      if (!existing) {
        byName.set(edge.streetName, {
          streetName: edge.streetName,
          district: biomeLabel(getBiomeAt(mid.x, mid.z)),
          isHighway: edge.isHighway,
          isBridge: edge.isBridge,
          isTunnel: !!edge.isTunnel,
          centerX: mid.x,
          centerZ: mid.z,
          totalLengthM: segLen,
          longestSegM: segLen,
        });
      } else {
        existing.totalLengthM += segLen;
        existing.isHighway = existing.isHighway || edge.isHighway;
        existing.isBridge = existing.isBridge || edge.isBridge;
        existing.isTunnel = existing.isTunnel || !!edge.isTunnel;
        if (segLen > existing.longestSegM) {
          existing.longestSegM = segLen;
          existing.centerX = mid.x;
          existing.centerZ = mid.z;
        }
      }
    }

    return Array.from(byName.values()).sort((a, b) => a.streetName.localeCompare(b.streetName));
  }, []);

  const filteredStreets = useMemo(() => {
    const q = streetQuery.trim().toLowerCase();
    if (!q) return allStreets;
    return allStreets.filter(
      (s) => s.streetName.toLowerCase().includes(q) || s.district.toLowerCase().includes(q),
    );
  }, [allStreets, streetQuery]);

  const selectedStreetInfo = useMemo(
    () => (selectedStreetName ? allStreets.find((s) => s.streetName === selectedStreetName) ?? null : null),
    [allStreets, selectedStreetName],
  );

  // Interactive Route Tracing mode (for uploaded maps or custom routes)
  const [traceMode, setTraceMode] = useState(false);
  const [tracePoints, setTracePoints] = useState<Array<{ x: number; z: number }>>([]);
  const [traceLoop, setTraceLoop] = useState(true);

  // Forward-Nav live guidance readout
  const [navGuidance, setNavGuidance] = useState<UpcomingTurnGuidance | null>(null);
  const [navProgressPct, setNavProgressPct] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mapStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 800, h: 560 });

  // Uploaded custom map image element
  const customImgRef = useRef<HTMLImageElement | null>(null);
  const [customImgVersion, setCustomImgVersion] = useState(0);

  // Pointer drag refs
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origCenterX: number;
    origCenterZ: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origCenterX: 0,
    origCenterZ: 0,
  });

  // Animated route preview state for canvas
  const previewStateRef = useRef<{
    dist: number;
    headingRad: number;
    camX: number;
    camZ: number;
    camHeadingRad: number;
    initialized: boolean;
  }>({
    dist: 0,
    headingRad: 0,
    camX: 0,
    camZ: 0,
    camHeadingRad: 0,
    initialized: false,
  });

  // Load uploaded map image whenever customTrack.imageUrl changes
  useEffect(() => {
    if (!customTrack?.imageUrl) {
      customImgRef.current = null;
      setCustomImgVersion((v) => v + 1);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        customImgRef.current = img;
        setCustomImgVersion((v) => v + 1);
      }
    };
    img.src = customTrack.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [customTrack?.imageUrl]);

  // Reset camera & exit trace mode when switching to a newly uploaded custom track
  useEffect(() => {
    if (customTrack) {
      setTraceMode(false);
      setTracePoints([]);
      setTraceLoop(customTrack.isLoop);
      setCameraView('top2d');
      setCamCenter({ x: 0, z: 0 });
      setCamZoom(1.02);
    }
  }, [customTrack?.id]);

  // ResizeObserver keeps <canvas> crisp at exact viewport size
  useEffect(() => {
    const el = mapStageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(220, Math.round(rect.height));
      setCanvasSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escape closes modal cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (traceMode) {
          setTraceMode(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, traceMode]);

  const playerX = hud?.playerX ?? SAFEHOUSE_POS.x;
  const playerZ = hud?.playerZ ?? SAFEHOUSE_POS.z;
  const playerHeading = hud?.playerHeading ?? 0;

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
    if (customTrack || !selectedPlace) return null;
    return computeExactRoadRoute(
      playerX,
      playerZ,
      selectedPlace.roadX,
      selectedPlace.roadZ,
      selectedPlace.category === 'bridge',
    );
  }, [customTrack, selectedPlace, playerX, playerZ]);

  const activeGpsInfo = useMemo(() => {
    if (customTrack || !hud?.gpsTarget || hud.race) return null;
    return computeExactRoadRoute(playerX, playerZ, hud.gpsTarget.x, hud.gpsTarget.z, false);
  }, [customTrack, hud?.gpsTarget, hud?.race, playerX, playerZ]);

  // Active primary route (Custom Track > Selected Event > Selected Place > Active GPS)
  const primaryRouteData = useMemo<{
    key: string;
    mode: 'custom' | 'event' | 'place' | 'gps';
    points: Array<{ x: number; z: number }>;
    analysis: RouteTrackAnalysis;
  } | null>(() => {
    if (customTrack && customTrack.points.length >= 2) {
      const wpStep = Math.max(1, Math.floor(customTrack.points.length / 8));
      const wps: Array<{ x: number; z: number }> = [];
      for (let i = 0; i < customTrack.points.length; i += wpStep) {
        wps.push(customTrack.points[i]);
      }
      return {
        key: `custom_${customTrack.id}`,
        mode: 'custom',
        points: customTrack.points,
        analysis: analyzeRouteGeometry(customTrack.points, {
          isLoop: customTrack.isLoop,
          waypoints: wps,
        }),
      };
    }

    if (selectedEvent) {
      const pts = selectedEvent.routePoints ?? selectedEvent.waypoints;
      const isLoop = selectedEvent.type === 'circuit' || selectedEvent.type === 'knockout';
      return {
        key: `ev_${selectedEvent.id}`,
        mode: 'event',
        points: pts,
        analysis: analyzeRouteGeometry(pts, {
          isLoop,
          waypoints: selectedEvent.waypoints,
        }),
      };
    }

    if (previewPlaceRoute && previewPlaceRoute.points.length >= 2) {
      return {
        key: `place_${selectedPlace?.id ?? 'p'}`,
        mode: 'place',
        points: previewPlaceRoute.points,
        analysis: analyzeRouteGeometry(previewPlaceRoute.points, { isLoop: false }),
      };
    }

    if (activeGpsInfo && activeGpsInfo.points.length >= 2) {
      return {
        key: `gps_${hud?.gpsTarget?.label ?? 'g'}`,
        mode: 'gps',
        points: activeGpsInfo.points,
        analysis: analyzeRouteGeometry(activeGpsInfo.points, { isLoop: false }),
      };
    }

    return null;
  }, [customTrack, selectedEvent, previewPlaceRoute, selectedPlace, activeGpsInfo, hud?.gpsTarget]);

  const primaryAnalysis = primaryRouteData?.analysis ?? null;
  const primaryRoutePoints = primaryRouteData?.points ?? null;

  // Reset preview animation when primary route changes
  useEffect(() => {
    previewStateRef.current.initialized = false;
    previewStateRef.current.dist = 0;
  }, [primaryRouteData?.key]);

  // Fit 2D camera cleanly to active route or full city
  const fitRouteInView = useCallback(() => {
    if (!primaryRouteData || primaryRouteData.points.length < 2) {
      setCamCenter({ x: 0, z: 0 });
      setCamZoom(1.04);
      return;
    }
    const b = getBounds(primaryRouteData.points);
    const desiredZoom = Math.max(1.0, Math.min(4.2, (WORLD_SIZE / (b.span * 1.28))));
    setCamCenter({ x: b.cx, z: b.cz });
    setCamZoom(desiredZoom);
  }, [primaryRouteData]);

  const centerOnCar = useCallback(() => {
    setCamCenter({ x: playerX, z: playerZ });
    setCamZoom((z) => Math.max(z, 2.2));
  }, [playerX, playerZ]);

  const resetFullMap = useCallback(() => {
    setCamCenter({ x: 0, z: 0 });
    setCamZoom(1.04);
  }, []);

  // Compute exact 2D Overhead world <-> canvas transform
  const getTop2DTransform = useCallback(
    (w: number, h: number) => {
      const basePxPerMeter = (Math.min(w, h) * 0.94) / WORLD_SIZE;
      const pxPerMeter = basePxPerMeter * camZoom;
      return {
        pxPerMeter,
        worldToScreen: (wx: number, wz: number) => ({
          sx: w * 0.5 + (wx - camCenter.x) * pxPerMeter,
          sy: h * 0.5 + (wz - camCenter.z) * pxPerMeter,
        }),
        screenToWorld: (sx: number, sy: number) => ({
          x: camCenter.x + (sx - w * 0.5) / pxPerMeter,
          z: camCenter.z + (sy - h * 0.5) / pxPerMeter,
        }),
      };
    },
    [camCenter, camZoom],
  );

  // Main real-time HTML5 <canvas> map render loop (supports both 2D Overhead & Forward-Facing Nav)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastGuidancePush = 0;

    const drawCheckeredFlag = (cx: number, cy: number, label: string, accent: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#060a12';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -12, 48, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Tiny checkered square icon
      const sq = 3;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(-20 + c * sq, -5 + r * sq, sq, sq);
        }
      }

      ctx.fillStyle = accent;
      ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, -11, -1.5);
      ctx.restore();
    };

    const drawPlayerArrow = (sx: number, sy: number, headingRad: number) => {
      ctx.save();
      ctx.translate(sx, sy);
      // Convert engine heading (0 = +Z South, +PI/2 = +X East) -> screen angle where -Y is up
      ctx.rotate(Math.PI - headingRad);

      // Pulse telemetry ring
      const pulse = 14 + Math.sin(performance.now() * 0.006) * 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Dual forward LED headlight beam cones
      for (const side of [-1, 1]) {
        const cone = ctx.createLinearGradient(side * 3.5, -10, side * 7, -34);
        cone.addColorStop(0, 'rgba(220, 248, 255, 0.52)');
        cone.addColorStop(0.4, 'rgba(0, 240, 255, 0.22)');
        cone.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(side * 2.2, -9.5);
        ctx.lineTo(side * 5.0, -9.5);
        ctx.lineTo(side * 14.5, -34);
        ctx.lineTo(side * 0.5, -34);
        ctx.closePath();
        ctx.fill();
      }

      // Sleek top-down luxury sports car body
      ctx.beginPath();
      ctx.moveTo(0, -12.5);
      ctx.bezierCurveTo(4.0, -12.2, 6.0, -9.6, 6.2, -6.0);
      ctx.bezierCurveTo(6.3, -2.5, 5.4, -0.5, 5.5, 2.5);
      ctx.bezierCurveTo(6.5, 5.0, 6.6, 8.8, 5.3, 11.2);
      ctx.quadraticCurveTo(2.5, 12.0, 0, 11.8);
      ctx.quadraticCurveTo(-2.5, 12.0, -5.3, 11.2);
      ctx.bezierCurveTo(-6.6, 8.8, -6.5, 5.0, -5.5, 2.5);
      ctx.bezierCurveTo(-5.4, -0.5, -6.3, -2.5, -6.2, -6.0);
      ctx.bezierCurveTo(-6.0, -9.6, -4.0, -12.2, 0, -12.5);
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Dark tinted fastback cabin glass
      ctx.beginPath();
      ctx.moveTo(0, -4.8);
      ctx.bezierCurveTo(3.3, -4.5, 3.8, -1.6, 3.5, 3.0);
      ctx.quadraticCurveTo(2.6, 7.0, 0, 7.4);
      ctx.quadraticCurveTo(-2.6, 7.0, -3.5, 3.0);
      ctx.bezierCurveTo(-3.8, -1.6, -3.3, -4.5, 0, -4.8);
      ctx.closePath();
      ctx.fillStyle = '#07101f';
      ctx.fill();

      // Rear GT wing, red LED taillight bar & white LED headlights
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5.8, 8.8, 11.6, 1.6);
      ctx.fillStyle = '#ff1a36';
      ctx.fillRect(-4.6, 10.5, 9.2, 1.4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4.8, -11.0, 2.1, 1.3);
      ctx.fillRect(2.7, -11.0, 2.1, 1.3);
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvasSize.w;
      const h = canvasSize.h;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Deep dark asphalt base
      ctx.fillStyle = '#060910';
      ctx.fillRect(0, 0, w, h);

      // Update preview marker / forward-nav camera along primary route
      const st = previewStateRef.current;
      let previewPos: { x: number; z: number; headingRad: number } | null = null;
      if (primaryAnalysis && primaryRoutePoints && primaryRoutePoints.length >= 2 && primaryAnalysis.totalLengthM > 30) {
        if (!st.initialized) {
          const initialDist =
            navFollowTarget === 'car'
              ? projectDistAlongRoute(primaryRoutePoints, playerX, playerZ)
              : 0;
          const pose = sampleRoutePose(primaryRoutePoints, initialDist, primaryAnalysis.isLoop);
          if (pose) {
            st.dist = initialDist;
            st.headingRad = pose.angleRad;
            st.camX = navFollowTarget === 'car' ? playerX : pose.x;
            st.camZ = navFollowTarget === 'car' ? playerZ : pose.z;
            st.camHeadingRad =
              navFollowTarget === 'car'
                ? Math.atan2(Math.cos(playerHeading), Math.sin(playerHeading))
                : pose.angleRad;
            st.initialized = true;
          }
        }

        if (navFollowTarget === 'route') {
          if (navPlaying) {
            const speedMps = Math.max(260, primaryAnalysis.totalLengthM / 18);
            st.dist += speedMps * dt;
            if (primaryAnalysis.isLoop) {
              st.dist = st.dist % primaryAnalysis.totalLengthM;
            } else if (st.dist >= primaryAnalysis.totalLengthM) {
              st.dist = 0;
            }
          }
          const pose = sampleRoutePose(primaryRoutePoints, st.dist, primaryAnalysis.isLoop);
          const lookAheadPose = sampleRoutePose(
            primaryRoutePoints,
            st.dist + 130,
            primaryAnalysis.isLoop,
          );
          if (pose && lookAheadPose) {
            st.headingRad = pose.angleRad;
            const lerpAlpha = 1 - Math.exp(-dt * 7);
            st.camX += (pose.x - st.camX) * lerpAlpha;
            st.camZ += (pose.z - st.camZ) * lerpAlpha;
            st.camHeadingRad +=
              shortestAngleDiff(st.camHeadingRad, lookAheadPose.angleRad) * (1 - Math.exp(-dt * 5.5));
            previewPos = { x: pose.x, z: pose.z, headingRad: pose.angleRad };
          }
        } else {
          const carDist = projectDistAlongRoute(primaryRoutePoints, playerX, playerZ);
          st.dist = carDist;
          const carHeadingAtan = Math.atan2(Math.cos(playerHeading), Math.sin(playerHeading));
          st.camX = playerX;
          st.camZ = playerZ;
          st.camHeadingRad = carHeadingAtan;
        }

        if (now - lastGuidancePush > 110) {
          lastGuidancePush = now;
          setNavProgressPct(
            Math.min(100, Math.round((st.dist / Math.max(1, primaryAnalysis.totalLengthM)) * 100)),
          );
          setNavGuidance(findUpcomingTurn(primaryRoutePoints, primaryAnalysis, st.dist));
        }
      }

      // Set up world-to-canvas transform depending on mode ('top2d' | 'street' vs 'nav3d')
      let pxPerMeter: number;
      let screenOf: (wx: number, wz: number) => { sx: number; sy: number };

      ctx.save();
      if (cameraView === 'top2d' || cameraView === 'street') {
        const tf = getTop2DTransform(w, h);
        pxPerMeter = tf.pxPerMeter;
        screenOf = tf.worldToScreen;
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(pxPerMeter, pxPerMeter);
        ctx.translate(-camCenter.x, -camCenter.z);
      } else {
        // Forward-facing GPS Nav mode: vehicle positioned lower-center, heading straight UP
        pxPerMeter = ((Math.min(w, h) * 0.94) / WORLD_SIZE) * Math.max(2.4, camZoom * 2.3);
        const anchorX = w * 0.5;
        const anchorY = h * 0.72;
        const rot = -st.camHeadingRad - Math.PI * 0.5;
        ctx.translate(anchorX, anchorY);
        ctx.rotate(rot);
        ctx.scale(pxPerMeter, pxPerMeter);
        ctx.translate(-st.camX, -st.camZ);
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        screenOf = (wx: number, wz: number) => {
          const dx = (wx - st.camX) * pxPerMeter;
          const dz = (wz - st.camZ) * pxPerMeter;
          return {
            sx: anchorX + dx * cosR - dz * sinR,
            sy: anchorY + dx * sinR + dz * cosR,
          };
        };
      }

      const halfWorld = WORLD_SIZE * 0.5;

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 1: BASE MAP (Uploaded Custom Map OR Full Vector Rockport City Map)
      // ────────────────────────────────────────────────────────────────────────
      if (customTrack) {
        // Dark world frame
        ctx.fillStyle = '#090e18';
        ctx.fillRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);

        if (customTrack.imageUrl && customImgRef.current) {
          ctx.save();
          ctx.globalAlpha = 0.92;
          ctx.drawImage(customImgRef.current, -halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);
          ctx.restore();
          // Subtle vignette tint so neon route lines pop sharply
          ctx.fillStyle = 'rgba(5, 9, 17, 0.24)';
          ctx.fillRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);
        } else {
          // Clean dark slate tactical grid for uploaded GPX/GeoJSON/JSON route files
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
          ctx.lineWidth = 1.2 / pxPerMeter;
          for (let g = -halfWorld; g <= halfWorld; g += 1000) {
            ctx.beginPath();
            ctx.moveTo(g, -halfWorld);
            ctx.lineTo(g, halfWorld);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-halfWorld, g);
            ctx.lineTo(halfWorld, g);
            ctx.stroke();
          }
        }

        // Border frame
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
        ctx.lineWidth = 2 / pxPerMeter;
        ctx.strokeRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);

        // Draw exact 3D drivable track asphalt ribbon matching engine.ts 1-to-1
        if (customTrack.points.length >= 2) {
          const drawCustomRibbon = (stroke: string, widthM: number, dash?: number[]) => {
            ctx.save();
            ctx.beginPath();
            customTrack.points.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.z);
              else ctx.lineTo(pt.x, pt.z);
            });
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(widthM, 2.2 / pxPerMeter);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (dash) ctx.setLineDash(dash);
            ctx.stroke();
            ctx.restore();
          };
          drawCustomRibbon('#020617', Math.max(ROAD_WIDTH + 22, 11 / pxPerMeter));
          drawCustomRibbon('#334155', Math.max(ROAD_WIDTH + 10, 8 / pxPerMeter));
          drawCustomRibbon('#172033', Math.max(ROAD_WIDTH, 6 / pxPerMeter));
        }
      } else {
        // FULL VECTOR ROCKPORT CITY MAP (District Zones, Coastlines, River, Grid, ALL Roads & Intersections)
        const drawZone = (u0: number, v0: number, uw: number, vh: number, color: string) => {
          const p0 = uvToWorld(u0, v0);
          ctx.fillStyle = color;
          ctx.fillRect(p0.x, p0.z, uw * WORLD_SIZE, vh * WORLD_SIZE);
        };
        // District tonal fills
        drawZone(0, 0, 0.565, 0.575, '#0e1420'); // Rosewood
        drawZone(0, 0.575, 0.575, 0.425, '#0b111c'); // Downtown Rockport
        drawZone(0.565, 0, 0.37, 0.535, '#121622'); // Gray Point Canyon
        drawZone(0.57, 0.535, 0.38, 0.39, '#0c141f'); // Point Camden

        // 1 km coordinate grid
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.lineWidth = 1 / pxPerMeter;
        for (let g = -halfWorld; g <= halfWorld; g += 1000) {
          ctx.beginPath();
          ctx.moveTo(g, -halfWorld);
          ctx.lineTo(g, halfWorld);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-halfWorld, g);
          ctx.lineTo(halfWorld, g);
          ctx.stroke();
        }

        // Coastline, Bay, Camden Harbor Inlet & Rockport River
        ctx.save();
        ctx.fillStyle = '#040811';
        ctx.beginPath();
        const coastUvs: Array<[number, number]> = [
          [0.905, 0],
          [1, 0],
          [1, 1],
          [0.495, 1],
          [0.515, 0.935],
          [0.545, 0.895],
          [0.725, 0.875],
          [0.935, 0.865],
          [0.96, 0.64],
          [0.945, 0.49],
          [0.915, 0.35],
          [0.91, 0.16],
        ];
        coastUvs.forEach(([u, v], idx) => {
          const pt = uvToWorld(u, v);
          if (idx === 0) ctx.moveTo(pt.x, pt.z);
          else ctx.lineTo(pt.x, pt.z);
        });
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
        ctx.lineWidth = Math.max(18, 1.8 / pxPerMeter);
        ctx.stroke();

        // Harbor inlet
        const harb = uvToWorld(0.706, 0.765);
        ctx.beginPath();
        ctx.ellipse(harb.x, harb.z, 360, 950, -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
        ctx.lineWidth = Math.max(14, 1.4 / pxPerMeter);
        ctx.stroke();

        // Rockport River
        const riverPts = [
          uvToWorld(0.0, 0.575),
          uvToWorld(0.18, 0.568),
          uvToWorld(0.36, 0.585),
          uvToWorld(0.49, 0.602),
          uvToWorld(0.56, 0.645),
          uvToWorld(0.7, 0.68),
        ];
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        riverPts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.z);
          else ctx.lineTo(pt.x, pt.z);
        });
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
        ctx.lineWidth = 240;
        ctx.stroke();
        ctx.strokeStyle = '#050a14';
        ctx.lineWidth = 195;
        ctx.stroke();
        ctx.restore();

        // ALL Real Rockport Roads, Highways, Bridges & Tunnels from EDGE_POLYLINES
        const strokeEdges = (
          pred: (e: (typeof EDGE_POLYLINES)[number]) => boolean,
          color: string,
          minPx: number,
          worldW: number,
          dashPx?: number[],
        ) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(worldW, minPx / pxPerMeter);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (dashPx) ctx.setLineDash(dashPx.map((d) => d / pxPerMeter));
          for (const edge of EDGE_POLYLINES) {
            if (!pred(edge) || edge.points.length < 2) continue;
            ctx.beginPath();
            edge.points.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.z);
              else ctx.lineTo(pt.x, pt.z);
            });
            ctx.stroke();
          }
          ctx.restore();
        };

        // Road shoulders / borders (warm rust-orange trim for heavy industrial zones)
        strokeEdges((e) => !e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement' && e.zoneType !== 'industrial', '#3b4a62', 4.6, 56);
        strokeEdges((e) => e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement' && e.zoneType !== 'industrial', '#586c8c', 6.8, 82);
        strokeEdges((e) => e.zoneType === 'industrial' && !e.isHighway && !e.isTunnel && !e.isShortcut, 'rgba(251, 146, 60, 0.62)', 5.2, 62);
        strokeEdges((e) => e.zoneType === 'industrial' && e.isHighway && !e.isTunnel && !e.isShortcut, 'rgba(251, 146, 60, 0.72)', 7.2, 86);
        // Asphalt decks
        strokeEdges((e) => !e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement', '#1e2839', 3.2, 40);
        strokeEdges((e) => e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement', '#2a374d', 5.0, 60);
        // Crisp dashed lane centerlines
        strokeEdges((e) => !e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement', 'rgba(148, 163, 184, 0.25)', 0.9, 6, [5, 7]);
        strokeEdges((e) => e.isHighway && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement', 'rgba(226, 232, 240, 0.36)', 1.2, 8, [7, 6]);
        // Map Shortcuts (amber-gold dashed cut-throughs)
        strokeEdges((e) => !!e.isShortcut, '#161006', 5.2, 56);
        strokeEdges((e) => !!e.isShortcut, 'rgba(245, 158, 11, 0.82)', 3.4, 36, [7, 5]);
        strokeEdges((e) => !!e.isShortcut, '#fef08a', 1.1, 10, [5, 7]);
        // Bridges
        strokeEdges((e) => e.isBridge && !e.isEscapeBridge, 'rgba(56, 189, 248, 0.7)', 7.0, 80, [6, 5]);
        strokeEdges((e) => e.isBridge && !e.isEscapeBridge, '#24344c', 4.4, 52);
        // Tunnels + portal rings
        strokeEdges((e) => !!e.isTunnel, '#0b1324', 6.8, 76);
        strokeEdges((e) => !!e.isTunnel, 'rgba(34, 211, 238, 0.82)', 2.4, 24, [8, 6]);
        for (const edge of EDGE_POLYLINES) {
          if (!edge.isTunnel || edge.points.length < 4) continue;
          for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.z, Math.max(36, 4 / pxPerMeter), 0, Math.PI * 2);
            ctx.fillStyle = '#070b14';
            ctx.fill();
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = Math.max(12, 1.5 / pxPerMeter);
            ctx.stroke();
          }
        }
        // Underground Building Basements (emerald vault tunnels + B1 portal rings)
        strokeEdges((e) => e.zoneType === 'basement' && !e.isShortcut, '#07131a', 6.6, 72);
        strokeEdges((e) => e.zoneType === 'basement', 'rgba(52, 211, 153, 0.88)', 2.5, 24, [6, 5]);
        for (const edge of EDGE_POLYLINES) {
          if (edge.zoneType !== 'basement' || edge.points.length < 4) continue;
          for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.z, Math.max(34, 3.8 / pxPerMeter), 0, Math.PI * 2);
            ctx.fillStyle = '#051118';
            ctx.fill();
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = Math.max(12, 1.5 / pxPerMeter);
            ctx.stroke();
          }
        }
        // Old Escape Bridge (dashed magenta)
        strokeEdges((e) => !!e.isEscapeBridge, 'rgba(255, 0, 127, 0.78)', 4.4, 50, [8, 6]);

        // Highlight currently selected street across ALL of its segments!
        if (selectedStreetName) {
          strokeEdges((e) => e.streetName === selectedStreetName, 'rgba(251, 191, 36, 0.34)', 14, 130);
          strokeEdges((e) => e.streetName === selectedStreetName, '#fbbf24', 5.2, 54);
          strokeEdges((e) => e.streetName === selectedStreetName, '#fef3c7', 1.6, 16);
        }

        // Continuous Rockport Railway Loop (sleepers + steel rail matching live moving trains!)
        if (RAILWAY_TRACK_POINTS.length >= 2) {
          const drawRail = (color: string, minPx: number, worldW: number, dashPx?: number[]) => {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(worldW, minPx / pxPerMeter);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (dashPx) ctx.setLineDash(dashPx.map((d) => d / pxPerMeter));
            ctx.beginPath();
            RAILWAY_TRACK_POINTS.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.z);
              else ctx.lineTo(pt.x, pt.z);
            });
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          };
          drawRail('rgba(8, 12, 20, 0.94)', 5.2, 56);
          drawRail('rgba(251, 191, 36, 0.75)', 2.0, 22);
          drawRail('rgba(248, 250, 252, 0.85)', 3.6, 36, [2, 6]);
        }

        // Intersection node discs
        for (const node of ROCKPORT_NODES) {
          ctx.beginPath();
          ctx.arc(node.x, node.z, Math.max(28, 3.0 / pxPerMeter), 0, Math.PI * 2);
          ctx.fillStyle = '#243044';
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
          ctx.lineWidth = 1 / pxPerMeter;
          ctx.stroke();
        }

        // World border
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1.5 / pxPerMeter;
        ctx.strokeRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);
      }

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 2: GLOWING NEON CYAN & MAGENTA ACTIVE / SELECTED ROUTE
      // ────────────────────────────────────────────────────────────────────────
      if (primaryAnalysis && primaryRoutePoints && primaryRoutePoints.length >= 2) {
        const pts = primaryRoutePoints;

        // Wide cyan glow halo
        ctx.save();
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.z) : ctx.lineTo(p.x, p.z)));
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.24)';
        ctx.lineWidth = Math.max(95, 11 / pxPerMeter);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Crisp neon cyan core
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = Math.max(38, 4.2 / pxPerMeter);
        ctx.stroke();

        // Bright white centerline filament
        ctx.strokeStyle = 'rgba(236, 254, 255, 0.85)';
        ctx.lineWidth = Math.max(12, 1.4 / pxPerMeter);
        ctx.stroke();
        ctx.restore();

        // Neon Magenta Braking Zones leading into sharp corners
        if (showBrakingZones) {
          for (const corner of primaryAnalysis.corners) {
            if (corner.brakingSegment.length < 2) continue;
            ctx.save();
            ctx.beginPath();
            corner.brakingSegment.forEach((bp, idx) =>
              idx === 0 ? ctx.moveTo(bp.x, bp.z) : ctx.lineTo(bp.x, bp.z),
            );
            ctx.strokeStyle = 'rgba(255, 0, 127, 0.35)';
            ctx.lineWidth = Math.max(105, 11 / pxPerMeter);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke();

            ctx.strokeStyle = '#ff007f';
            ctx.lineWidth = Math.max(46, 5 / pxPerMeter);
            ctx.setLineDash([7 / pxPerMeter, 5 / pxPerMeter]);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Directional flow chevrons along the route
        ctx.save();
        for (const arrow of primaryAnalysis.arrows) {
          const arrowLen = Math.max(46, 5.5 / pxPerMeter);
          ctx.save();
          ctx.translate(arrow.x, arrow.z);
          ctx.rotate(arrow.angleRad);
          ctx.beginPath();
          ctx.moveTo(-arrowLen * 0.7, -arrowLen * 0.75);
          ctx.lineTo(arrowLen * 0.75, 0);
          ctx.lineTo(-arrowLen * 0.7, arrowLen * 0.75);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(14, 1.9 / pxPerMeter);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // Live custom-trace draft polyline when Trace Route mode is enabled
      if (traceMode && tracePoints.length > 0) {
        ctx.save();
        ctx.beginPath();
        tracePoints.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.z) : ctx.lineTo(p.x, p.z)));
        if (traceLoop && tracePoints.length >= 3) {
          ctx.lineTo(tracePoints[0].x, tracePoints[0].z);
        }
        ctx.strokeStyle = '#ff007f';
        ctx.lineWidth = Math.max(44, 4.5 / pxPerMeter);
        ctx.setLineDash([8 / pxPerMeter, 6 / pxPerMeter]);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore(); // Back to crisp screen-space coordinates for labels, pins, icons & player arrow

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 3: SCREEN-SPACE STREET NAMES, SIGNALS, RAILWAY, PINS & PLAYER ARROW (VISIBLE IN ALL VIEWS!)
      // ────────────────────────────────────────────────────────────────────────
      if (!customTrack) {
        const effectiveZoom = cameraView === 'nav3d' ? Math.max(2.4, camZoom * 2.3) : camZoom;

        // 1. District Labels (subtle backdrop in every view)
        const districtLabels: Array<{ name: string; sub: string; u: number; v: number; color: string }> = [
          { name: 'ROSEWOOD', sub: 'HILLS & CAMPUS', u: 0.26, v: 0.23, color: 'rgba(148, 163, 184, 0.52)' },
          { name: 'GRAY POINT', sub: 'CANYON & CLIFFS', u: 0.76, v: 0.23, color: 'rgba(148, 163, 184, 0.52)' },
          { name: 'DOWNTOWN', sub: 'ROCKPORT CORE', u: 0.27, v: 0.76, color: 'rgba(148, 163, 184, 0.52)' },
          { name: 'POINT CAMDEN', sub: 'BEACH & PORT', u: 0.77, v: 0.73, color: 'rgba(148, 163, 184, 0.52)' },
        ];
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const dl of districtLabels) {
          const wp = uvToWorld(dl.u, dl.v);
          const { sx, sy } = screenOf(wp.x, wp.z);
          if (sx < -80 || sx > w + 80 || sy < -40 || sy > h + 40) continue;
          ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = dl.color;
          ctx.fillText(dl.name, sx, sy);
          ctx.font = '600 8.5px ui-monospace, SFMono-Regular, monospace';
          ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
          ctx.fillText(dl.sub, sx, sy + 13);
        }
        ctx.restore();

        // 2. Traffic Signal Junction Indicators (showing every signalized intersection!)
        if (showSignals) {
          for (const node of ROCKPORT_NODES) {
            if (!node.hasTrafficSignal || node.isEscapeBridge) continue;
            const { sx, sy } = screenOf(node.x, node.z);
            if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
            ctx.save();
            ctx.translate(sx, sy);
            if (effectiveZoom >= 1.75) {
              // Crisp mini 3-lens traffic signal housing badge at street zoom!
              ctx.fillStyle = '#090d16';
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.8)';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.roundRect(-3.6, -7.8, 7.2, 15.6, 2.2);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = '#ff2a3c';
              ctx.beginPath();
              ctx.arc(0, -4.4, 1.65, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#ffd000';
              ctx.beginPath();
              ctx.arc(0, 0, 1.65, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#16f56b';
              ctx.beginPath();
              ctx.arc(0, 4.4, 1.65, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Clean compact traffic light beacon dot in full-city view
              ctx.beginPath();
              ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
              ctx.fillStyle = '#090d16';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(0, 0, 1.7, 0, Math.PI * 2);
              ctx.fillStyle = '#22c55e';
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // 3. ALL Street Names aligned cleanly to every street with screen-space overlap avoidance!
        if (showStreetNames) {
          const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
          const labeledNames = new Set<string>();
          const candidates = EDGE_POLYLINES.map((edge) => {
            const pFirst = edge.points[0];
            const pLast = edge.points[edge.points.length - 1];
            const span = Math.hypot(pLast.x - pFirst.x, pLast.z - pFirst.z);
            const isSel = selectedStreetName === edge.streetName;
            const priority =
              (isSel ? 10000 : 0) +
              (edge.isTunnel || edge.isBridge ? 2200 : 0) +
              (edge.isHighway ? 1400 : 0) +
              span;
            return { edge, priority, isSel };
          }).sort((a, b) => b.priority - a.priority);

          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const fontSize = effectiveZoom >= 2.2 ? 10 : effectiveZoom >= 1.45 ? 9.2 : 8.4;

          for (const { edge, isSel } of candidates) {
            if (edge.points.length < 2) continue;
            // In full city zoom, deduplicate multi-segment streets; zoomed in, label repeat long segments too
            if (effectiveZoom < 2.2 && labeledNames.has(edge.streetName) && !isSel) continue;

            const mid = Math.floor(edge.points.length / 2);
            const pm = edge.points[mid];
            const pPrev = edge.points[Math.max(0, mid - 1)];
            const pNext = edge.points[Math.min(edge.points.length - 1, mid + 1)];
            const sMid = screenOf(pm.x, pm.z);
            if (sMid.sx < 22 || sMid.sx > w - 22 || sMid.sy < 20 || sMid.sy > h - 20) continue;

            const sStart = screenOf(edge.points[0].x, edge.points[0].z);
            const sEnd = screenOf(
              edge.points[edge.points.length - 1].x,
              edge.points[edge.points.length - 1].z,
            );
            const screenLen = Math.hypot(sEnd.sx - sStart.sx, sEnd.sy - sStart.sy);
            if (!isSel && screenLen < (effectiveZoom >= 2.0 ? 28 : 42)) continue;

            const s0 = screenOf(pPrev.x, pPrev.z);
            const s1 = screenOf(pNext.x, pNext.z);
            let ang = Math.atan2(s1.sy - s0.sy, s1.sx - s0.sx);
            if (ang > Math.PI * 0.5) ang -= Math.PI;
            if (ang < -Math.PI * 0.5) ang += Math.PI;

            const labelText = edge.streetName;
            ctx.font = `${isSel ? '800' : '700'} ${isSel ? fontSize + 1.2 : fontSize}px ui-sans-serif, system-ui, sans-serif`;
            const tw = ctx.measureText(labelText).width;
            const padX = effectiveZoom >= 2.2 ? 4 : 6;
            const padY = effectiveZoom >= 2.2 ? 3 : 5;
            // Screen-space bounding box of rotated label
            const absC = Math.abs(Math.cos(ang));
            const absS = Math.abs(Math.sin(ang));
            const halfW = (tw * absC + fontSize * absS) * 0.5 + padX;
            const halfH = (tw * absS + fontSize * absC) * 0.5 + padY;
            const box = {
              x0: sMid.sx - halfW,
              y0: sMid.sy - halfH,
              x1: sMid.sx + halfW,
              y1: sMid.sy + halfH,
            };

            if (!isSel) {
              let overlaps = false;
              for (const b of placedBoxes) {
                if (box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0) {
                  overlaps = true;
                  break;
                }
              }
              if (overlaps) continue;
            }
            placedBoxes.push(box);
            labeledNames.add(edge.streetName);

            ctx.save();
            ctx.translate(sMid.sx, sMid.sy);
            ctx.rotate(ang);
            ctx.translate(0, -7);

            if (isSel) {
              ctx.fillStyle = 'rgba(12, 18, 30, 0.94)';
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.roundRect(-tw * 0.5 - 6, -fontSize * 0.72, tw + 12, fontSize * 1.45, 4);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#fef3c7';
              ctx.fillText(labelText, 0, 0.5);
            } else {
              ctx.lineWidth = 3.2;
              ctx.strokeStyle = 'rgba(5, 8, 15, 0.94)';
              ctx.strokeText(labelText, 0, 0);
              ctx.fillStyle = edge.isTunnel
                ? '#67e8f9'
                : edge.isBridge
                  ? '#bae6fd'
                  : edge.isHighway
                    ? '#e2e8f0'
                    : '#94a3b8';
              ctx.fillText(labelText, 0, 0);
            }
            ctx.restore();
          }
          ctx.restore();
        }

        // 4. Rockport Central Station & Live Moving Trains on the Railway Loop!
        {
          const { sx, sy } = screenOf(RAILWAY_STATION_POS.x, RAILWAY_STATION_POS.z);
          if (sx >= -24 && sx <= w + 24 && sy >= -24 && sy <= h + 24) {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.fillStyle = '#0c1322';
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.roundRect(-7, -7, 14, 14, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.font = '900 8px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('R', 0, 0.5);
            if (effectiveZoom >= 1.2) {
              ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
              ctx.lineWidth = 2.8;
              ctx.strokeStyle = 'rgba(5, 8, 15, 0.92)';
              ctx.strokeText('Central Station', 0, -13);
              ctx.fillStyle = '#fde68a';
              ctx.fillText('Central Station', 0, -13);
            }
            ctx.restore();
          }

          // Live Moving Trains from HUD minimap entities
          const liveTrains = (hud?.minimap ?? []).filter((e) => e.kind === 'train');
          for (const tr of liveTrains) {
            const { sx: tx, sy: ty } = screenOf(tr.x, tr.z);
            if (tx < -18 || tx > w + 18 || ty < -18 || ty > h + 18) continue;
            ctx.save();
            ctx.translate(tx, ty);
            const rotOff =
              cameraView === 'nav3d' ? -st.camHeadingRad - Math.PI * 0.5 : 0;
            ctx.rotate(tr.heading + rotOff);
            ctx.fillStyle = '#fbbf24';
            ctx.strokeStyle = '#050810';
            ctx.lineWidth = 1.2;
            ctx.fillRect(-3.2, -9, 6.4, 18);
            ctx.strokeRect(-3.2, -9, 6.4, 18);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-2, 5.5, 4, 2.5);
            ctx.restore();
          }
        }

        // 5. Landmarks
        for (const lm of landmarkPlaces) {
          const { sx, sy } = screenOf(lm.x, lm.z);
          if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === lm.id;
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, isSel ? 7 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#070b13';
          ctx.strokeStyle = isSel ? '#ffffff' : lm.color;
          ctx.lineWidth = isSel ? 2.4 : 1.6;
          ctx.fill();
          ctx.stroke();

          if (effectiveZoom >= 1.25 || isSel) {
            ctx.font = '700 9.5px ui-sans-serif, system-ui, sans-serif';
            ctx.lineWidth = 2.8;
            ctx.strokeStyle = 'rgba(5, 8, 15, 0.9)';
            ctx.textAlign = 'center';
            ctx.strokeText(lm.name, sx, sy - 10);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(lm.name, sx, sy - 10);
          }
          ctx.restore();
        }

        // 6. Shops & Safehouse
        for (const sh of shops) {
          const { sx, sy } = screenOf(sh.x, sh.z);
          if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === sh.id;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = '#070b13';
          ctx.strokeStyle = isSel ? '#ffffff' : sh.color;
          ctx.lineWidth = isSel ? 2.5 : 2;
          ctx.beginPath();
          ctx.roundRect(-7, -7, 14, 14, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = sh.color;
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = '700 9.5px ui-sans-serif, system-ui, sans-serif';
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = 'rgba(5, 8, 15, 0.92)';
          ctx.textAlign = 'center';
          ctx.strokeText(sh.name.replace('Rockport ', ''), 0, 17);
          ctx.fillStyle = sh.color;
          ctx.fillText(sh.name.replace('Rockport ', ''), 0, 17);
          ctx.restore();
        }

        // 7. Old Broken Bridge pin
        {
          const { sx, sy } = screenOf(brokenBridgePlace.x, brokenBridgePlace.z);
          if (sx >= -24 && sx <= w + 24 && sy >= -24 && sy <= h + 24) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#190713';
            ctx.strokeStyle = '#ff007f';
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
            ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#ff7ab8';
            ctx.textAlign = 'center';
            ctx.fillText('OLD BRIDGE', sx, sy - 10);
            ctx.restore();
          }
        }

        // 8. Available Race Event Start Pins
        for (const ev of availableEvents) {
          const startPt = (ev.routePoints ?? ev.waypoints)[0];
          if (!startPt) continue;
          const { sx, sy } = screenOf(startPt.x, startPt.z);
          if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSelected = selectedEvent?.id === ev.id;
          const isDone = career.completedEventIds.includes(ev.id);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.beginPath();
          ctx.arc(0, 0, isSelected ? 8.5 : 6, 0, Math.PI * 2);
          ctx.fillStyle = isSelected ? '#00f0ff' : isDone ? '#10b981' : '#f59e0b';
          ctx.strokeStyle = '#050810';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#050810';
          ctx.font = '900 8px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isDone ? '✓' : '⚑', 0, 0.5);
          ctx.restore();
        }

        // 9. Live Police Cruisers & Accidents
        const liveCops = (hud?.minimap ?? []).filter(
          (e) => e.kind === 'cop' || e.kind === 'rhino',
        );
        for (const cop of liveCops) {
          const { sx, sy } = screenOf(cop.x, cop.z);
          if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = Math.floor(now / 180) % 2 === 0 ? '#ef4444' : '#3b82f6';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        for (const acc of liveAccidents) {
          const { sx, sy } = screenOf(acc.x, acc.z);
          if (sx < -18 || sx > w + 18 || sy < -18 || sy > h + 18) continue;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(7, 6);
          ctx.lineTo(-7, 6);
          ctx.closePath();
          ctx.fillStyle = '#f97316';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Route Checkpoints, Sharp Corner Apex Callouts & Start/Finish Flags
      if (primaryAnalysis) {
        if (showCheckpoints) {
          for (const cp of primaryAnalysis.checkpoints) {
            const { sx, sy } = screenOf(cp.x, cp.z);
            if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = '#07111e';
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 1.8;
            ctx.fillRect(-6.5, -6.5, 13, 13);
            ctx.strokeRect(-6.5, -6.5, 13, 13);
            ctx.rotate(-Math.PI / 4);
            ctx.fillStyle = '#e0f2fe';
            ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(cp.index), 0, 0.5);
            ctx.restore();
          }
        }

        if (showCornerMarkers) {
          for (const corner of primaryAnalysis.corners) {
            const { sx, sy } = screenOf(corner.x, corner.z);
            if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
            const badge =
              corner.kind === 'hairpin'
                ? 'HP'
                : corner.kind === 'chicane'
                  ? 'S'
                  : corner.kind === 'sharp'
                    ? '90°'
                    : 'SW';
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, 9.5, 0, Math.PI * 2);
            ctx.fillStyle = '#1c0615';
            ctx.strokeStyle = corner.kind === 'hairpin' ? '#ff007f' : '#f472b6';
            ctx.lineWidth = 1.8;
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffe4f2';
            ctx.font = '800 7.5px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(badge, sx, sy + 0.5);
            ctx.restore();
          }
        }

        if (primaryAnalysis.startGate) {
          const { sx, sy } = screenOf(primaryAnalysis.startGate.x, primaryAnalysis.startGate.z);
          drawCheckeredFlag(
            sx,
            sy - 16,
            primaryAnalysis.isLoop ? 'START' : 'START',
            '#00f0ff',
          );
        }
        if (primaryAnalysis.finishGate && !primaryAnalysis.isLoop) {
          const { sx, sy } = screenOf(primaryAnalysis.finishGate.x, primaryAnalysis.finishGate.z);
          drawCheckeredFlag(sx, sy - 16, 'FINISH', '#ff007f');
        }
      }

      // Active GPS Target Pin (if in Rockport free roam)
      if (!customTrack && hud?.gpsTarget && !hud.race) {
        const { sx, sy } = screenOf(hud.gpsTarget.x, hud.gpsTarget.z);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#67f6ff';
        ctx.textAlign = 'center';
        ctx.fillText(`GPS: ${hud.gpsTarget.label.toUpperCase()}`, sx, sy - 15);
        ctx.restore();
      }

      // Traced custom waypoint markers
      if (traceMode && tracePoints.length > 0) {
        tracePoints.forEach((tp, idx) => {
          const { sx, sy } = screenOf(tp.x, tp.z);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, 9, 0, Math.PI * 2);
          ctx.fillStyle = idx === 0 ? '#00f0ff' : '#ff007f';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#050810';
          ctx.font = '900 9px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), sx, sy + 0.5);
          ctx.restore();
        });
      }

      // Animated Route Preview Marker
      if (previewPos && navFollowTarget === 'route' && !traceMode) {
        const { sx, sy } = screenOf(previewPos.x, previewPos.z);
        ctx.save();
        ctx.translate(sx, sy);
        if (cameraView === 'top2d' || cameraView === 'street') {
          ctx.rotate(previewPos.headingRad + Math.PI * 0.5);
        }
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(7, 7);
        ctx.lineTo(0, 3.5);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fillStyle = '#c8ff00';
        ctx.strokeStyle = '#050810';
        ctx.lineWidth = 1.6;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Live Player Car Position Arrow (always visible!)
      {
        const { sx, sy } = screenOf(playerX, playerZ);
        if (cameraView === 'nav3d' && navFollowTarget === 'car') {
          drawPlayerArrow(sx, sy, Math.PI); // points straight up in car-locked forward nav
        } else if (cameraView === 'nav3d') {
          const rot = -st.camHeadingRad - Math.PI * 0.5;
          drawPlayerArrow(sx, sy, playerHeading - rot);
        } else {
          drawPlayerArrow(sx, sy, playerHeading);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    canvasSize,
    cameraView,
    camCenter,
    camZoom,
    customTrack,
    customImgVersion,
    primaryAnalysis,
    primaryRoutePoints,
    showStreetNames,
    showSignals,
    selectedStreetName,
    showBrakingZones,
    showCornerMarkers,
    showCheckpoints,
    traceMode,
    tracePoints,
    traceLoop,
    navPlaying,
    navFollowTarget,
    playerX,
    playerZ,
    playerHeading,
    availableEvents,
    selectedEvent,
    selectedPlace,
    shops,
    landmarkPlaces,
    brokenBridgePlace,
    liveAccidents,
    career.completedEventIds,
    hud?.gpsTarget,
    hud?.race,
    hud?.minimap,
    getTop2DTransform,
  ]);

  // Pointer interaction on the 2D / Street canvas (Pan, Zoom, Hit-Testing Pins, Trace Route Waypoints)
  const getCanvasLocal = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { lx: e.clientX - rect.left, ly: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (cameraView === 'nav3d') return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origCenterX: camCenter.x,
      origCenterZ: camCenter.z,
    };
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (cameraView === 'nav3d') return;
    const { lx, ly } = getCanvasLocal(e);
    const tf = getTop2DTransform(canvasSize.w, canvasSize.h);

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        setCamCenter({
          x: Math.max(-4800, Math.min(4800, dragRef.current.origCenterX - dx / tf.pxPerMeter)),
          z: Math.max(-4800, Math.min(4800, dragRef.current.origCenterZ - dy / tf.pxPerMeter)),
        });
        return;
      }
    }

    if (traceMode) {
      setHoveredLabel('Click to place custom track waypoint');
      return;
    }

    if (customTrack) {
      setHoveredLabel(null);
      return;
    }

    // Hover hit test on events, shops, landmarks
    for (const ev of availableEvents) {
      const pt = (ev.routePoints ?? ev.waypoints)[0];
      if (!pt) continue;
      const s = tf.worldToScreen(pt.x, pt.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
        setHoveredLabel(`Race · ${ev.name}`);
        return;
      }
    }
    for (const sh of shops) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 14) {
        setHoveredLabel(`${sh.name} · ${sh.district}`);
        return;
      }
    }
    for (const lm of landmarkPlaces) {
      const s = tf.worldToScreen(lm.x, lm.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 12) {
        setHoveredLabel(`${lm.name} · ${lm.district}`);
        return;
      }
    }
    // Live Street Name Hover Readout over any Rockport street, highway, bridge, or tunnel!
    const wHover = tf.screenToWorld(lx, ly);
    const roadHit = projectOntoRoadNetwork(wHover.x, wHover.z, true);
    if (roadHit.dist < Math.max(95, 220 / camZoom)) {
      const b = getBiomeAt(wHover.x, wHover.z);
      const bName =
        b === 'rosewood'
          ? 'Rosewood'
          : b === 'graypoint'
            ? 'Gray Point'
            : b === 'camden'
              ? 'Point Camden'
              : 'Downtown';
      const streetLabel = getStreetNameForEdge(roadHit.edgeId);
      setHoveredLabel(`${streetLabel} · ${bName}`);
      return;
    }
    setHoveredLabel(null);
  };

  const handlePointerUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (cameraView === 'nav3d' || wasMoved) return;

    const { lx, ly } = getCanvasLocal(e);
    const tf = getTop2DTransform(canvasSize.w, canvasSize.h);
    const worldPt = tf.screenToWorld(lx, ly);

    // 1. Trace Route mode: add waypoint pin directly on the uploaded map!
    if (traceMode) {
      const clampedX = Math.max(-4650, Math.min(4650, worldPt.x));
      const clampedZ = Math.max(-4650, Math.min(4650, worldPt.z));
      setTracePoints((prev) => [...prev, { x: clampedX, z: clampedZ }]);
      return;
    }

    if (customTrack) return;

    // 2. Hit test Race Start Flags
    for (const ev of availableEvents) {
      const pt = (ev.routePoints ?? ev.waypoints)[0];
      if (!pt) continue;
      const s = tf.worldToScreen(pt.x, pt.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 14) {
        setSelectedEvent(ev);
        setSelectedPlace(null);
        return;
      }
    }

    // 3. Hit test Shops
    for (const sh of shops) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 15) {
        setSelectedPlace(sh);
        setSelectedEvent(null);
        return;
      }
    }

    // 4. Hit test Landmarks & Old Bridge
    for (const lm of [...landmarkPlaces, brokenBridgePlace]) {
      const s = tf.worldToScreen(lm.x, lm.z);
      if (Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
        setSelectedPlace(lm);
        setSelectedEvent(null);
        return;
      }
    }

    // 5. Clicking any road drops a live GPS route pin
    const clampedX = Math.max(-4850, Math.min(4850, worldPt.x));
    const clampedZ = Math.max(-4850, Math.min(4850, worldPt.z));
    onSetGps(clampedX, clampedZ, 'Map Waypoint');
    setSelectedEvent(null);
    setSelectedPlace(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setCamZoom((z) => Math.max(0.85, Math.min(5.0, z * factor)));
  };

  const handleApplyTracedRoute = () => {
    if (tracePoints.length < 2 || !onUpdateCustomTrack) return;
    const updated = buildCustomTrackFromUserPoints(tracePoints, customTrack, traceLoop);
    onUpdateCustomTrack(updated);
    setTraceMode(false);
    setTracePoints([]);
  };

  const activeRouteLengthKm = primaryAnalysis
    ? (primaryAnalysis.totalLengthM / 1000).toFixed(2)
    : '0.00';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#03050a]/88"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-[min(97vw,1360px)] h-[min(94vh,880px)] rounded-2xl bg-[#070b12] border border-[#00f0ff]/45 shadow-[0_0_55px_rgba(0,240,255,0.16)] flex flex-col overflow-hidden">
        {/* TOP MODAL HEADER */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#0a101b] border-b border-slate-800/90">
          <div className="flex items-center gap-3 min-w-0">
            <GameEmblem size={32} />
            <div className="min-w-0">
              <h2 className="font-display italic font-extrabold text-lg sm:text-xl tracking-wide text-white uppercase leading-none truncate">
                Redline <span className="text-[#ff2e4c]">·</span> Rockport Route Map
              </h2>
              <p className="text-[11px] font-mono-num text-slate-400 mt-0.5 truncate">
                {customTrack
                  ? `Custom Track · ${customTrack.name} · ${activeRouteLengthKm} km`
                  : `${hud?.districtName ?? 'Rosewood'} · ${hud?.streetName ?? 'College Ave'} · 10 × 10 km`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.json,.geojson,.gpx,.kml,.txt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && onUploadMap) onUploadMap(file);
                e.target.value = '';
              }}
            />

            {onUploadMap && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#140a1a] border border-[#ff007f]/65 hover:border-[#ff007f] transition-colors cursor-pointer whitespace-nowrap"
                title="Upload a custom map image (PNG/JPG) or route file (GPX, KML, GeoJSON, JSON)"
              >
                <Upload className="w-3.5 h-3.5 text-[#ff007f]" />
                <span>Upload Map</span>
              </button>
            )}

            {customTrack && onResetCustomMap && (
              <button
                onClick={() => {
                  setTraceMode(false);
                  setTracePoints([]);
                  onResetCustomMap();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-200 bg-[#0d1422] border border-slate-700 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                <span>Rockport</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-[#050810] bg-[#00f0ff] hover:bg-[#5ef7ff] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{closeLabel}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* UPLOAD ERROR BAR (if file could not be parsed) */}
        {uploadError && (
          <div className="shrink-0 flex items-center gap-2 px-4 py-2 bg-[#230b14] border-b border-[#ff007f]/50 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-[#ff007f] shrink-0" />
            <span className="truncate">{uploadError}</span>
          </div>
        )}

        {/* RESPONSIVE SPLIT BODY: Interactive Map Left/Top + Scrollable Sidebar Right/Bottom */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* LEFT / TOP INTERACTIVE 2D & NAV MAP CANVAS STAGE */}
          <div
            ref={mapStageRef}
            className="relative h-[48%] min-h-[260px] shrink-0 md:h-auto md:flex-1 md:min-w-0 md:min-h-0 bg-[#05080f] overflow-hidden select-none"
          >
            <canvas
              ref={canvasRef}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={() => {
                dragRef.current.active = false;
                setHoveredLabel(null);
              }}
              onWheel={handleWheel}
              className={`block w-full h-full ${
                traceMode
                  ? 'cursor-crosshair'
                  : cameraView !== 'nav3d'
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-default'
              }`}
            />

            {/* TOP-LEFT CAMERA & TRACE CONTROLS (3 FULL VIEWS: 2D OVERHEAD, STREET VIEW, FORWARD NAV) */}
            <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
              <div className="flex items-center rounded-lg bg-[#070b14]/94 border border-slate-700/80 p-0.5">
                <button
                  onClick={() => {
                    setCameraView('top2d');
                    if (camZoom > 2.2) setCamZoom(1.04);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    cameraView === 'top2d'
                      ? 'bg-[#00f0ff] text-[#050810]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2D Overhead
                </button>
                <button
                  onClick={() => {
                    setTraceMode(false);
                    setCameraView('street');
                    if (selectedStreetInfo) {
                      setCamCenter({ x: selectedStreetInfo.centerX, z: selectedStreetInfo.centerZ });
                    } else {
                      setCamCenter({ x: playerX, z: playerZ });
                    }
                    setCamZoom(3.0);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    cameraView === 'street'
                      ? 'bg-[#00f0ff] text-[#050810]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Street View
                </button>
                <button
                  onClick={() => {
                    setTraceMode(false);
                    setCameraView('nav3d');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    cameraView === 'nav3d'
                      ? 'bg-[#00f0ff] text-[#050810]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Forward Nav
                </button>
              </div>

              {onUpdateCustomTrack && (
                <button
                  onClick={() => {
                    setCameraView('top2d');
                    setTraceMode((v) => !v);
                    setTracePoints([]);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    traceMode
                      ? 'bg-[#ff007f] text-white border-[#ff70b8]'
                      : 'bg-[#070b14]/94 text-slate-200 border-slate-700/80 hover:border-[#ff007f]/70'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>{traceMode ? 'Tracing Route' : 'Trace Route'}</span>
                </button>
              )}

              {cameraView === 'nav3d' && (
                <div className="flex items-center gap-1 rounded-lg bg-[#070b14]/94 border border-slate-700/80 p-0.5">
                  <button
                    onClick={() => setNavPlaying((p) => !p)}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-cyan-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    {navPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{navPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    onClick={() => setNavFollowTarget((t) => (t === 'route' ? 'car' : 'route'))}
                    className="px-2 py-1 rounded-md text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    {navFollowTarget === 'route' ? 'Follow Preview' : 'Follow Car'}
                  </button>
                </div>
              )}
            </div>

            {/* TOP-RIGHT ZOOM & VIEW CONTROLS */}
            <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
              <div className="flex items-center gap-1 rounded-lg bg-[#070b14]/94 border border-slate-700/80 p-1">
                <button
                  onClick={() => setCamZoom((z) => Math.min(5, z * 1.3))}
                  className="p-1.5 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                  title="Zoom In"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setCamZoom((z) => Math.max(0.85, z / 1.3))}
                  className="p-1.5 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                  title="Zoom Out"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={fitRouteInView}
                  className="px-2 py-1 rounded text-[11px] font-bold text-[#67f6ff] hover:bg-slate-800/80 cursor-pointer whitespace-nowrap"
                  title="Fit active route to view"
                >
                  Fit
                </button>
                <button
                  onClick={centerOnCar}
                  className="p-1.5 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                  title="Center on Player Car"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={resetFullMap}
                  className="p-1.5 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                  title="Reset Full Map"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* FORWARD-NAV TURN GUIDANCE HUD BANNER */}
            {cameraView === 'nav3d' && navGuidance && (
              <div className="absolute top-14 left-3 z-10 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#070c16]/95 border border-[#00f0ff]/45">
                <TurnDirectionIcon guidance={navGuidance} size={26} />
                <div className="leading-tight">
                  <div className="text-xs font-bold text-white uppercase tracking-wide">
                    {navGuidance.label}
                  </div>
                  <div className="text-[11px] font-mono-num text-cyan-300">
                    {Math.round(navGuidance.distanceM)} m · {navProgressPct}% route
                  </div>
                </div>
              </div>
            )}

            {/* INTERACTIVE ROUTE TRACE TOOLBAR (BOTTOM-CENTER) */}
            {traceMode && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0a0f1d]/96 border border-[#ff007f]/75 max-w-[94%]">
                <span className="text-[11px] font-mono-num text-pink-200 whitespace-nowrap">
                  Click map to trace route ({tracePoints.length} pts)
                </span>
                <button
                  onClick={() => setTraceLoop((l) => !l)}
                  className="px-2 py-1 rounded text-[11px] font-bold bg-slate-800 text-cyan-300 hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {traceLoop ? 'Circuit Loop' : 'Point Sprint'}
                </button>
                <button
                  onClick={() => setTracePoints((pts) => pts.slice(0, -1))}
                  disabled={tracePoints.length === 0}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-slate-800 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Undo</span>
                </button>
                <button
                  onClick={() => setTracePoints([])}
                  disabled={tracePoints.length === 0}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-slate-800 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
                <button
                  onClick={handleApplyTracedRoute}
                  disabled={tracePoints.length < 2}
                  className="px-3 py-1 rounded text-[11px] font-bold bg-[#00f0ff] text-[#050810] hover:bg-[#5ef7ff] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Apply to 3D Track
                </button>
              </div>
            )}

            {/* BOTTOM-LEFT LAYER TOGGLES & LIVE STREET HOVER READOUT */}
            {!traceMode && (
              <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                  {!customTrack && (
                    <>
                      <button
                        onClick={() => setShowStreetNames((v) => !v)}
                        className={`px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer whitespace-nowrap ${
                          showStreetNames
                            ? 'bg-[#091c2a]/95 text-sky-300 border-sky-400/60'
                            : 'bg-[#070b14]/90 text-slate-400 border-slate-700/80'
                        }`}
                      >
                        Streets
                      </button>
                      <button
                        onClick={() => setShowSignals((v) => !v)}
                        className={`px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer whitespace-nowrap ${
                          showSignals
                            ? 'bg-[#081f17]/95 text-emerald-300 border-emerald-500/60'
                            : 'bg-[#070b14]/90 text-slate-400 border-slate-700/80'
                        }`}
                      >
                        Signals
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowBrakingZones((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer whitespace-nowrap ${
                      showBrakingZones
                        ? 'bg-[#200816]/95 text-[#ff70b8] border-[#ff007f]/65'
                        : 'bg-[#070b14]/90 text-slate-400 border-slate-700/80'
                    }`}
                  >
                    Braking
                  </button>
                  <button
                    onClick={() => setShowCornerMarkers((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer whitespace-nowrap ${
                      showCornerMarkers
                        ? 'bg-[#1a0a1e]/95 text-fuchsia-300 border-fuchsia-500/60'
                        : 'bg-[#070b14]/90 text-slate-400 border-slate-700/80'
                    }`}
                  >
                    Turns
                  </button>
                  <button
                    onClick={() => setShowCheckpoints((v) => !v)}
                    className={`px-2 py-1 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer whitespace-nowrap ${
                      showCheckpoints
                        ? 'bg-[#061822]/95 text-[#67f6ff] border-[#00f0ff]/60'
                        : 'bg-[#070b14]/90 text-slate-400 border-slate-700/80'
                    }`}
                  >
                    Checkpoints
                  </button>
                </div>

                <div className="px-2.5 py-1 rounded-md bg-[#070b14]/94 border border-slate-700/90 text-[11px] font-mono-num text-cyan-200 truncate max-w-[290px]">
                  {hoveredLabel
                    ? hoveredLabel
                    : customTrack
                      ? 'Drag to pan · Scroll to zoom'
                      : 'Hover any street · Click road for GPS'}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT / BOTTOM SCROLLABLE SIDEBAR — ALWAYS FITS VIEWPORT & SCROLLS SMOOTHLY */}
          <aside className="w-full md:w-[348px] lg:w-[380px] shrink-0 flex-1 md:flex-none flex flex-col min-h-0 bg-[#080d16] border-t md:border-t-0 md:border-l border-slate-800/90">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-8 space-y-4">
              {/* CUSTOM UPLOADED TRACK PANEL */}
              {customTrack && (
                <section className="rounded-xl bg-[#0e1424] border border-[#ff007f]/55 p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num font-bold tracking-wider uppercase text-[#ff70b8]">
                        Active Custom Track · 3D Synced
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-0.5">
                        {customTrack.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">{customTrack.sourceSummary}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono-num text-slate-300">
                    <span>{activeRouteLengthKm} km</span>
                    <span className="text-slate-600">·</span>
                    <span>{primaryAnalysis?.corners.length ?? 0} sharp turns</span>
                    <span className="text-slate-600">·</span>
                    <span>{customTrack.isLoop ? 'Circuit' : 'Sprint'}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {onDriveCustomTrack && (
                      <button
                        onClick={onDriveCustomTrack}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#00f0ff] hover:bg-[#5ef7ff] text-[#050810] cursor-pointer whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Drive Track</span>
                      </button>
                    )}
                    <button
                      onClick={() => onLaunchEvent(buildRaceEventFromCustomTrack(customTrack))}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#ff007f] hover:bg-[#ff2b95] text-white cursor-pointer whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Race AI</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {onUpdateCustomTrack && (
                      <button
                        onClick={() => {
                          setCameraView('top2d');
                          setTraceMode(true);
                          setTracePoints([]);
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#131b2e] hover:bg-[#1a2540] text-cyan-300 border border-cyan-500/35 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Trace Custom Path</span>
                      </button>
                    )}
                    {onResetCustomMap && (
                      <button
                        onClick={onResetCustomMap}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#111827] hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer whitespace-nowrap"
                      >
                        Restore City
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* ACTIVE GPS TARGET CARD */}
              {!customTrack && hud?.gpsTarget && !hud.race && (
                <section className="rounded-xl bg-[#0b1623] border border-[#00f0ff]/45 p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#00f0ff]">
                      Active GPS Route
                    </div>
                    <div className="text-sm font-bold text-white truncate mt-0.5">
                      {hud.gpsTarget.label}
                    </div>
                    {activeGpsInfo && (
                      <div className="text-xs font-mono-num text-slate-400 mt-0.5">
                        {(activeGpsInfo.totalLengthM / 1000).toFixed(2)} km via Rockport streets
                      </div>
                    )}
                  </div>
                  {onClearGps && (
                    <button
                      onClick={onClearGps}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                </section>
              )}

              {/* SELECTED PLACE (SHOP / LANDMARK / BRIDGE) */}
              {!customTrack && selectedPlace && (
                <section className="rounded-xl bg-[#0e1523] border border-slate-700/90 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                        {selectedPlace.district} · {selectedPlace.category}
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-0.5">
                        {selectedPlace.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">{selectedPlace.subtitle}</p>
                    </div>
                    <button
                      onClick={() => setSelectedPlace(null)}
                      className="text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        onSetGps(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name)
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#00f0ff] hover:bg-[#5ef7ff] text-[#050810] cursor-pointer whitespace-nowrap"
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>Set GPS</span>
                    </button>
                    <button
                      onClick={() =>
                        onTeleport(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name)
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#162033] hover:bg-[#1e2c45] text-white border border-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Fast Travel</span>
                    </button>
                  </div>

                  {selectedPlace.tab && (
                    <button
                      onClick={() => onOpenSafehouseTab(selectedPlace.tab!)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-300 bg-[#1a160c] border border-amber-500/40 hover:border-amber-400 cursor-pointer whitespace-nowrap"
                    >
                      <Store className="w-3.5 h-3.5" />
                      <span>Enter {selectedPlace.name}</span>
                    </button>
                  )}
                </section>
              )}

              {/* SELECTED RACE EVENT DETAILS */}
              {!customTrack && selectedEvent && (
                <section className="rounded-xl bg-[#0d1524] border border-[#00f0ff]/40 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#00f0ff]">
                        {selectedEvent.type} · {selectedEvent.district}
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-0.5">
                        {selectedEvent.name}
                      </h3>
                    </div>
                    <span className="text-xs font-mono-num font-bold text-[#c8ff00] shrink-0">
                      ${selectedEvent.cashReward.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-slate-300">
                    <span>{activeRouteLengthKm} km</span>
                    <span className="text-slate-600">·</span>
                    <span>{selectedEvent.laps} {selectedEvent.laps === 1 ? 'Lap' : 'Laps'}</span>
                    <span className="text-slate-600">·</span>
                    <span>{primaryAnalysis?.corners.length ?? 0} corners</span>
                    <span className="text-slate-600">·</span>
                    <span>+{selectedEvent.bountyReward.toLocaleString()} BTY</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      onClick={() => onLaunchEvent(selectedEvent)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Start Race</span>
                    </button>
                    <button
                      onClick={() => {
                        const sp = (selectedEvent.routePoints ?? selectedEvent.waypoints)[0];
                        if (sp) onSetGps(sp.x, sp.z, selectedEvent.name);
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#141f33] hover:bg-[#1c2b45] text-[#67f6ff] border border-[#00f0ff]/35 cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Set GPS</span>
                    </button>
                  </div>
                </section>
              )}

              {/* SIDEBAR NAVIGATION TABS: ROUTES | ALL STREETS | PLACES */}
              {!customTrack && (
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0c121e] border border-slate-800/90">
                  <button
                    onClick={() => setSidebarTab('routes')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      sidebarTab === 'routes'
                        ? 'bg-[#00f0ff] text-[#050810]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Routes ({availableEvents.length})
                  </button>
                  <button
                    onClick={() => setSidebarTab('streets')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      sidebarTab === 'streets'
                        ? 'bg-[#00f0ff] text-[#050810]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Streets ({allStreets.length})
                  </button>
                  <button
                    onClick={() => setSidebarTab('places')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      sidebarTab === 'places'
                        ? 'bg-[#00f0ff] text-[#050810]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Places
                  </button>
                </div>
              )}

              {/* SELECTED STREET INSPECTOR CARD */}
              {!customTrack && selectedStreetInfo && (
                <section className="rounded-xl bg-[#18140a] border border-amber-400/55 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-300">
                        {selectedStreetInfo.district} ·{' '}
                        {selectedStreetInfo.isTunnel
                          ? 'Tunnel'
                          : selectedStreetInfo.isBridge
                            ? 'Bridge'
                            : selectedStreetInfo.isHighway
                              ? 'Highway'
                              : 'City Street'}
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-0.5">
                        {selectedStreetInfo.streetName}
                      </h3>
                      <p className="text-xs font-mono-num text-slate-400 mt-0.5">
                        {(selectedStreetInfo.totalLengthM / 1000).toFixed(2)} km highlighted on map
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedStreetName(null)}
                      className="text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        onSetGps(
                          selectedStreetInfo.centerX,
                          selectedStreetInfo.centerZ,
                          selectedStreetInfo.streetName,
                        )
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#00f0ff] hover:bg-[#5ef7ff] text-[#050810] cursor-pointer whitespace-nowrap"
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>Set GPS</span>
                    </button>
                    <button
                      onClick={() =>
                        onTeleport(
                          selectedStreetInfo.centerX,
                          selectedStreetInfo.centerZ,
                          selectedStreetInfo.streetName,
                        )
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#162033] hover:bg-[#1e2c45] text-white border border-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5 text-amber-300" />
                      <span>Fast Travel</span>
                    </button>
                  </div>
                </section>
              )}

              {/* TAB 1: STREET RACE ROUTES LIST */}
              {!customTrack && sidebarTab === 'routes' && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      Street Race Routes ({availableEvents.length})
                    </h4>
                    <span className="text-[10px] font-mono-num text-slate-500">
                      Click to preview
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {availableEvents.map((ev) => {
                      const isSel = selectedEvent?.id === ev.id;
                      const isDone = career.completedEventIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          onClick={() => {
                            setSelectedEvent(ev);
                            setSelectedPlace(null);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isSel
                              ? 'bg-[#0e1e30] border-[#00f0ff]/75 text-white'
                              : 'bg-[#0c121e] border-slate-800/90 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isSel
                                    ? 'bg-[#00f0ff]'
                                    : isDone
                                      ? 'bg-emerald-400'
                                      : 'bg-amber-400'
                                }`}
                              />
                              <span className="truncate">{ev.name}</span>
                            </div>
                            <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                              {ev.type.toUpperCase()} · {ev.district} · ${ev.cashReward.toLocaleString()}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono-num font-bold text-slate-400 shrink-0">
                            {isDone ? 'WON' : `${ev.laps}L`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* TAB 2: COMPLETE ALL-STREETS DIRECTORY (EVERY ROCKPORT STREET, HIGHWAY, BRIDGE & TUNNEL) */}
              {!customTrack && sidebarTab === 'streets' && (
                <section className="space-y-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={streetQuery}
                      onChange={(e) => setStreetQuery(e.target.value)}
                      placeholder="Search any street, highway, bridge..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0c121e] border border-slate-700/90 focus:border-[#00f0ff] outline-none text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    {filteredStreets.map((st) => {
                      const isSel = selectedStreetName === st.streetName;
                      return (
                        <button
                          key={st.streetName}
                          onClick={() => {
                            setSelectedStreetName(st.streetName);
                            setCameraView('street');
                            setCamCenter({ x: st.centerX, z: st.centerZ });
                            setCamZoom(2.8);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isSel
                              ? 'bg-[#1a1509] border-amber-400/80 text-white'
                              : 'bg-[#0c121e] border-slate-800/90 hover:border-slate-600 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{st.streetName}</div>
                            <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                              {st.district} · {(st.totalLengthM / 1000).toFixed(2)} km
                            </div>
                          </div>
                          <span
                            className={`text-[9px] font-mono-num font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              st.isTunnel
                                ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/40'
                                : st.isBridge
                                  ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                                  : st.isHighway
                                    ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {st.isTunnel
                              ? 'Tunnel'
                              : st.isBridge
                                ? 'Bridge'
                                : st.isHighway
                                  ? 'Hwy'
                                  : 'Street'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* TAB 3: PLACES, SHOPS, LANDMARKS, RAILWAY STATION & DISTRICTS */}
              {!customTrack && sidebarTab === 'places' && (
                <section className="space-y-3">
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      Shops &amp; Rail Hub
                    </h4>
                    {shops.map((sh) => (
                      <button
                        key={sh.id}
                        onClick={() => {
                          setSelectedPlace(sh);
                          setSelectedEvent(null);
                          setCameraView('street');
                          setCamCenter({ x: sh.x, z: sh.z });
                          setCamZoom(2.6);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-[#00f0ff]/55 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{sh.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{sh.district}</div>
                        </div>
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: sh.color }}
                        />
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        setCameraView('street');
                        setCamCenter({ x: RAILWAY_STATION_POS.x, z: RAILWAY_STATION_POS.z });
                        setCamZoom(2.8);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#1a160c] border border-slate-800 hover:border-amber-400/60 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-amber-200 truncate flex items-center gap-1.5">
                          <TrainFront className="w-3.5 h-3.5 text-amber-400" />
                          <span>Rockport Central Station</span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Rosewood Rail Loop · Live Express Trains
                        </div>
                      </div>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      City Landmarks ({landmarkPlaces.length})
                    </h4>
                    {landmarkPlaces.map((lm) => (
                      <button
                        key={lm.id}
                        onClick={() => {
                          setSelectedPlace(lm);
                          setSelectedEvent(null);
                          setCameraView('street');
                          setCamCenter({ x: lm.x, z: lm.z });
                          setCamZoom(2.5);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-slate-600 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{lm.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{lm.district}</div>
                        </div>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: lm.color }}
                        />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* FAST TRAVEL · DISTRICTS & TUNNELS (ALWAYS ACCESSIBLE!) */}
              {!customTrack && (
                <section className="space-y-2 pt-2 border-t border-slate-800/80">
                  <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                    Fast Travel · Districts &amp; Tunnels
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {districts.map((d) => (
                      <button
                        key={d.name}
                        onClick={() => onTeleport(d.x, d.z, d.name)}
                        className="text-left px-2.5 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-[#00f0ff]/55 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-white truncate">{d.name}</div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">{d.sub}</div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* COMPACT MAP LEGEND */}
              <section className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-mono-num text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#00f0ff] inline-block" />
                  Route
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#ff007f] inline-block" />
                  Braking
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-400 inline-block" />
                  Railway
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                  Traffic Signal
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00f0ff] inline-block" />
                  Player Car
                </span>
              </section>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
