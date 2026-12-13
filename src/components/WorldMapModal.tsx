import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Flag,
  Home,
  Lock,
  MapPin,
  Minus,
  Moon,
  Navigation,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Route,
  Search,
  Shield,
  Store,
  Sun,
  Swords,
  TrainFront,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { getCurrentRival, getRivalProgress } from '../game/career';
import {
  buildCustomTrackFromUserPoints,
  buildRaceEventFromCustomTrack,
  type CustomMapTrack,
} from '../game/customMapParser';
import {
  ALL_RACE_CATEGORIES,
  BODY_SHOP_POS,
  BROKEN_BRIDGE_POS,
  DEALERSHIP_POS,
  FAIRHAVEN_HIDING_SHEDS,
  FAIRHAVEN_SAFEHOUSES,
  getCarSpec,
  PERF_SHOP_POS,
  RACE_CATEGORY_LABELS,
  RACE_EVENTS,
  SAFEHOUSE_POS,
} from '../game/data';
import {
  getFairhavenCartographyData,
  projectWorldTo25D,
  resolveMapThemePalette,
  screenToWorld25D,
  type MapThemeMode,
  type Perspective25DParams,
} from '../game/fairhavenMapCartography';
import { METRO_RAIL_LINES, RAILWAY_STATION_POS } from '../game/railwaySystem';
import {
  buildSnappedTraceRoute,
  computeExactRoadRoute,
  EDGE_POLYLINES,
  extractOrderedRouteStreets,
  FAIRHAVEN_DRIFT_ZONES,
  FAIRHAVEN_SPEED_TRAPS,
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
import {
  computeRouteMarkerLayout,
  makeCenteredBox,
  type ScreenBox,
} from '../game/mapMarkerLayout';
import { FAIRHAVEN_POLICE_STATIONS } from '../game/policeStations';
import type { BlacklistRival, CareerState, HudSnapshot, RaceEvent } from '../game/types';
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
  onChallengeBoss?: (rival: BlacklistRival) => void;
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
  category:
    | 'safehouse'
    | 'shed'
    | 'police'
    | 'shop'
    | 'landmark'
    | 'bridge'
    | 'speedtrap'
    | 'driftzone'
    | 'billboard';
  district: string;
  x: number;
  z: number;
  roadX: number;
  roadZ: number;
  color: string;
  tab?: 'garage' | 'dealership' | 'performance' | 'body' | 'blacklist';
  unlocked?: boolean;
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
  onChallengeBoss,
  onTeleport,
  onSetGps,
  onClearGps,
  onOpenSafehouseTab,
  closeLabel = 'Close',
}: WorldMapModalProps) {
  const activeBossRival = useMemo(() => getCurrentRival(career), [career]);
  const activeBossProg = useMemo(
    () => (activeBossRival ? getRivalProgress(career, activeBossRival) : null),
    [career, activeBossRival],
  );
  const activeBossEvent = useMemo(
    () =>
      activeBossRival
        ? RACE_EVENTS.find((e) => e.id === activeBossRival.bossEvents[0]) ?? null
        : null,
    [activeBossRival],
  );

  const availableEvents = useMemo(
    () =>
      RACE_EVENTS.filter(
        (e) =>
          !e.isBossEvent &&
          !e.isPrologueRazor &&
          e.unlockRank >= Math.max(1, career.currentTargetRank - 2),
      ),
    [career.currentTargetRank],
  );
  const [eventTypeFilter, setEventTypeFilter] = useState<'all' | RaceEvent['type']>('all');
  const filteredEvents = useMemo(
    () =>
      eventTypeFilter === 'all'
        ? availableEvents
        : availableEvents.filter((e) => e.type === eventTypeFilter),
    [availableEvents, eventTypeFilter],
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

  // Default to full 2D Overhead Map on Dark Navy Tactical theme; supports Auto, Day, Night
  const [cameraView, setCameraView] = useState<'top2d' | 'street' | 'nav3d'>('top2d');
  const [mapThemeMode, setMapThemeMode] = useState<MapThemeMode>('night');
  const [navPlaying, setNavPlaying] = useState(true);
  const [navFollowTarget, setNavFollowTarget] = useState<'route' | 'car'>('route');

  // Cached real-world Fairhaven cartography + live Day / Golden Hour / Night theme palette synced to city clock
  const cartography = useMemo(() => getFairhavenCartographyData(), []);
  const liveTimeOfDay = hud?.weather?.timeOfDay ?? 13.5;
  const quantizedTimeOfDay = Math.round(liveTimeOfDay * 60) / 60;
  const mapPalette = useMemo(
    () => resolveMapThemePalette(mapThemeMode, quantizedTimeOfDay),
    [mapThemeMode, quantizedTimeOfDay],
  );

  // 2D Overhead / Street View camera pan & zoom state (1.0 = full 10x10km map fits viewport)
  const [camCenter, setCamCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [camZoom, setCamZoom] = useState<number>(1.04);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [routeHover, setRouteHover] = useState<{
    x: number;
    z: number;
    distM: number;
    streetName: string;
  } | null>(null);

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
        ? 'Hillside Switchbacks'
        : b === 'graypoint'
          ? 'Coastal Highway'
          : b === 'camden'
            ? 'Industrial Docks'
            : 'Downtown High-Rises';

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

  // Interactive Route Tracing mode (road-snapped Dijkstra on Fairhaven, freeform on uploaded map images)
  const [traceMode, setTraceMode] = useState(false);
  const [tracePoints, setTracePoints] = useState<Array<{ x: number; z: number }>>([]);
  const [traceLoop, setTraceLoop] = useState(true);

  const tracedRoadRoute = useMemo(() => {
    if (!traceMode || customTrack?.imageUrl || tracePoints.length === 0) return null;
    return buildSnappedTraceRoute(tracePoints, traceLoop);
  }, [traceMode, customTrack?.imageUrl, tracePoints, traceLoop]);

  // Esc key exits Trace Route mode cleanly
  useEffect(() => {
    if (!traceMode) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setTraceMode(false);
        setTracePoints([]);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [traceMode]);

  // Forward-Nav live guidance readout + current/upcoming street name
  const [navGuidance, setNavGuidance] = useState<UpcomingTurnGuidance | null>(null);
  const [navStreetName, setNavStreetName] = useState<string>('');
  const [navProgressPct, setNavProgressPct] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mapStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 800, h: 560 });

  // Uploaded custom map image element
  const customImgRef = useRef<HTMLImageElement | null>(null);
  const [customImgVersion, setCustomImgVersion] = useState(0);

  // Pointer drag & touch pinch-to-zoom refs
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

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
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
      if (customImgRef.current !== null) {
        customImgRef.current = null;
        setCustomImgVersion((v) => v + 1);
      }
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

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape closes modal cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (traceMode) {
          setTraceMode(false);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [traceMode]);

  const playerX = hud?.playerX ?? SAFEHOUSE_POS.x;
  const playerZ = hud?.playerZ ?? SAFEHOUSE_POS.z;
  const playerHeading = hud?.playerHeading ?? 0;

  const liveAccidents = useMemo(
    () => (hud?.minimap ?? []).filter((m) => m.kind === 'accident'),
    [hud?.minimap],
  );

  const isInActivePursuit = Boolean(hud?.pursuit && hud.pursuit.stage !== 'none');

  const unlockedSafehouseSet = useMemo(
    () => new Set(career.unlockedSafehouses ?? ['rosewood_garage', 'downtown_vault']),
    [career.unlockedSafehouses],
  );

  const safehousePlaces: SelectedPlace[] = useMemo(
    () =>
      FAIRHAVEN_SAFEHOUSES.map((sh) => {
        const unlocked = unlockedSafehouseSet.has(sh.id);
        return {
          id: sh.id,
          name: sh.name,
          subtitle: unlocked
            ? `${sh.subtitle} · Fast Travel Ready`
            : `${sh.subtitle} · Drive inside once to unlock Fast Travel`,
          category: 'safehouse',
          district: sh.districtName,
          x: sh.x,
          z: sh.z,
          roadX: sh.roadX,
          roadZ: sh.roadZ,
          color: '#10B981',
          tab: 'garage',
          unlocked,
        };
      }),
    [unlockedSafehouseSet],
  );

  const hidingShedPlaces: SelectedPlace[] = useMemo(
    () =>
      FAIRHAVEN_HIDING_SHEDS.map((hs) => ({
        id: hs.id,
        name: hs.name,
        subtitle: hs.subtitle,
        category: 'shed',
        district: hs.districtName,
        x: hs.x,
        z: hs.z,
        roadX: hs.roadX,
        roadZ: hs.roadZ,
        color: '#F59E0B',
        unlocked: true,
      })),
    [],
  );

  const shops: SelectedPlace[] = useMemo(
    () => [
      {
        id: 'dealership',
        name: 'Fairhaven Car Lot',
        subtitle: 'Vehicle Showroom & Purchases',
        category: 'shop',
        district: 'Downtown High-Rises',
        x: DEALERSHIP_POS.x,
        z: DEALERSHIP_POS.z,
        roadX: DEALERSHIP_POS.x,
        roadZ: DEALERSHIP_POS.z,
        color: '#c8ff00',
        tab: 'dealership',
      },
      {
        id: 'performance',
        name: 'Coastal Performance Lab',
        subtitle: 'Engine, Turbo, Nitrous & Tires',
        category: 'shop',
        district: 'Coastal Highway',
        x: PERF_SHOP_POS.x,
        z: PERF_SHOP_POS.z,
        roadX: PERF_SHOP_POS.x,
        roadZ: PERF_SHOP_POS.z,
        color: '#ff007f',
        tab: 'performance',
      },
      {
        id: 'bodyshop',
        name: 'Freight Yard Body Shop',
        subtitle: 'Paint, Vinyls, Rims & Heat Reduction',
        category: 'shop',
        district: 'Industrial Docks',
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

  const landmarkPlaces: SelectedPlace[] = useMemo(() => {
    const base = ROCKPORT_LANDMARKS.map((lm) => {
      const roadNode = NODE_BY_ID[lm.roadNodeId];
      return {
        id: lm.id,
        name: lm.name,
        subtitle: lm.subtitle,
        category: 'landmark' as const,
        district: lm.district,
        x: lm.x,
        z: lm.z,
        roadX: roadNode ? roadNode.x : lm.x,
        roadZ: roadNode ? roadNode.z : lm.z,
        color: lm.accent,
      };
    });
    const extraCivic: SelectedPlace[] = [];
    const hospLm = cartography.specialLandmarks.find((s) => s.id === 'fairhaven_general_hospital');
    if (hospLm && !base.some((b) => b.id === hospLm.id)) {
      const n = NODE_BY_ID.dt_east_hwy;
      extraCivic.push({
        id: hospLm.id,
        name: hospLm.name,
        subtitle: 'Emergency Trauma Center & Rooftop Helipad',
        category: 'landmark',
        district: 'Downtown Medical District',
        x: hospLm.x,
        z: hospLm.z,
        roadX: n ? n.x : hospLm.x,
        roadZ: n ? n.z : hospLm.z,
        color: '#DC2626',
      });
    }
    return [...base, ...extraCivic];
  }, [cartography]);

  const policeStationPlaces: SelectedPlace[] = useMemo(
    () =>
      FAIRHAVEN_POLICE_STATIONS.map((st) => ({
        id: st.id,
        name: st.name,
        subtitle: `${st.precinctCode} · High-Speed Pursuit Dispatch`,
        category: 'police' as const,
        district: st.districtLabel,
        x: st.x,
        z: st.z,
        roadX: st.roadX,
        roadZ: st.roadZ,
        color: '#2563EB',
      })),
    [],
  );

  const speedTrapPlaces: SelectedPlace[] = useMemo(
    () =>
      FAIRHAVEN_SPEED_TRAPS.map((st) => ({
        id: st.id,
        name: st.name,
        subtitle: `Speed Trap · Target ${st.targetMph} MPH · +$${st.cashReward.toLocaleString()}`,
        category: 'speedtrap',
        district: st.districtLabel,
        x: st.x,
        z: st.z,
        roadX: st.x,
        roadZ: st.z,
        color: '#E62E2D',
      })),
    [],
  );

  const driftZonePlaces: SelectedPlace[] = useMemo(
    () =>
      FAIRHAVEN_DRIFT_ZONES.map((dz) => ({
        id: dz.id,
        name: dz.name,
        subtitle: `Drift Zone · Target ${dz.targetScore.toLocaleString()} PTS · +$${dz.cashReward.toLocaleString()}`,
        category: 'driftzone',
        district: dz.districtLabel,
        x: dz.x,
        z: dz.z,
        roadX: dz.x,
        roadZ: dz.z,
        color: '#F59E0B',
      })),
    [],
  );

  const billboardPlaces: SelectedPlace[] = useMemo(() => {
    const specs: Array<{ id: string; nodeId: string; name: string; district: string }> = [
      { id: 'bb_grand_ave', nodeId: 'dt_skyline_w', name: 'Grand Ave Construction Jump', district: 'Downtown High-Rises' },
      { id: 'bb_beltway_east', nodeId: 'dt_se_corner', name: 'I-95 Beltway Overpass Jump', district: 'Interstate 95 Beltway' },
      { id: 'bb_harbor_crane', nodeId: 'pc_harbor_w', name: 'Harborfront Freight Jump', district: 'Industrial Docks' },
      { id: 'bb_coastal_bay', nodeId: 'pc_coast_e', name: 'Bayfront Promenade Jump', district: 'Coastal Highway' },
      { id: 'bb_observatory', nodeId: 'rw_north_ring', name: 'Observatory Overlook Jump', district: 'Observatory Hills' },
      { id: 'bb_canyon_ridge', nodeId: 'gp_cliff_loop', name: 'Canyon Switchback Jump', district: 'Canyon Switchbacks' },
      { id: 'bb_midtown_deck', nodeId: 'rw_east_hwy', name: 'Midtown Parking Deck Jump', district: 'Observatory Hills' },
      { id: 'bb_stadium_plaza', nodeId: 'dt_south_stadium', name: 'Financial Plaza Jump', district: 'Downtown High-Rises' },
    ];
    return specs
      .filter((s) => !!NODE_BY_ID[s.nodeId])
      .map((s) => {
        const n = NODE_BY_ID[s.nodeId];
        return {
          id: s.id,
          name: s.name,
          subtitle: 'Smashable Fairhaven Billboard Jump · +$3,500 · +2,500 BTY',
          category: 'billboard' as const,
          district: s.district,
          x: n.x,
          z: n.z,
          roadX: n.x,
          roadZ: n.z,
          color: '#E62E2D',
        };
      });
  }, []);

  const brokenBridgePlace: SelectedPlace = useMemo(
    () => ({
      id: 'old_broken_bridge',
      name: 'Old Fairhaven Bridge',
      subtitle: 'Final Escape Jump · Opens After Defeating Razor',
      category: 'bridge',
      district: 'Hillside Switchbacks',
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
        name: 'Hillside Switchbacks',
        sub: 'Safehouse & Skyline Terrace',
        x: NODE_BY_ID.rw_safehouse.x,
        z: NODE_BY_ID.rw_safehouse.z,
      },
      {
        name: 'Metro Rail Viaduct',
        sub: 'Fairhaven Metro & Overpasses',
        x: NODE_BY_ID.rw_ne_loop.x,
        z: NODE_BY_ID.rw_ne_loop.z,
      },
      {
        name: 'Coastal Cliffside',
        sub: 'Oceanfront Sweep & Lighthouse',
        x: NODE_BY_ID.gp_lighthouse_ne.x,
        z: NODE_BY_ID.gp_lighthouse_ne.z,
      },
      {
        name: 'Summit Tunnel Bore',
        sub: 'Hillside Canyon Tunnel',
        x: NODE_BY_ID.gp_canyon_n.x,
        z: NODE_BY_ID.gp_canyon_n.z,
      },
      {
        name: 'Bayfront Causeway',
        sub: 'Suspension Bridge & Promenade',
        x: NODE_BY_ID.pc_beach_e.x,
        z: NODE_BY_ID.pc_beach_e.z,
      },
      {
        name: 'Industrial Docks',
        sub: 'Freight Yard & Harbor Tunnel',
        x: NODE_BY_ID.pc_port_se.x,
        z: NODE_BY_ID.pc_port_se.z,
      },
      {
        name: 'Downtown Financial',
        sub: 'High-Rise Towers & Chicanes',
        x: NODE_BY_ID.dt_center.x,
        z: NODE_BY_ID.dt_center.z,
      },
      {
        name: 'South Harbor Marina',
        sub: 'Expressway & Underground Vault',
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
      const isLoop =
        selectedEvent.type === 'circuit' ||
        selectedEvent.type === 'knockout' ||
        selectedEvent.type === 'endurance';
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

    if (hud?.race && hud.activeRoutePoints.length >= 2) {
      const isLoop =
        hud.race.type === 'circuit' ||
        hud.race.type === 'knockout' ||
        hud.race.type === 'endurance';
      return {
        key: `active_race_${hud.race.eventId}`,
        mode: 'event',
        points: hud.activeRoutePoints,
        analysis: analyzeRouteGeometry(hud.activeRoutePoints, { isLoop }),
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
  }, [
    customTrack,
    selectedEvent,
    hud?.race,
    hud?.activeRoutePoints,
    previewPlaceRoute,
    selectedPlace,
    activeGpsInfo,
    hud?.gpsTarget,
  ]);

  const primaryAnalysis = primaryRouteData?.analysis ?? null;
  const primaryRoutePoints = primaryRouteData?.points ?? null;

  // Ordered consecutive street list along the active route for side panel & bottom street strip
  const orderedRouteStreets = useMemo(() => {
    if (!primaryRoutePoints || primaryRoutePoints.length < 2 || customTrack?.imageUrl) {
      return [];
    }
    return extractOrderedRouteStreets(primaryRoutePoints);
  }, [primaryRoutePoints, customTrack?.imageUrl]);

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

  // Compute exact 2D Overhead OR 45° Tilted Street View 2.5D world <-> canvas transform
  const getMapTransform = useCallback(
    (w: number, h: number) => {
      const basePxPerMeter = (Math.min(w, h) * 0.94) / WORLD_SIZE;
      const isStreet25D = cameraView === 'street' && !customTrack;
      if (isStreet25D) {
        const streetZoom = Math.max(1.85, camZoom);
        const pxPerMeter = basePxPerMeter * streetZoom;
        const persp: Perspective25DParams = {
          w,
          h,
          camX: camCenter.x,
          camZ: camCenter.z,
          rotRad: 0,
          pxPerMeter,
          anchorYRatio: 0.56,
          tiltCompression: 0.68,
          perspStrength: 0.42,
        };
        return {
          is25D: true,
          pxPerMeter,
          persp,
          worldToScreen: (wx: number, wz: number, elevM = 0) => {
            const pt = projectWorldTo25D(wx, wz, elevM, persp);
            return { sx: pt.sx, sy: pt.sy, scale: pt.scale, visible: pt.visible };
          },
          screenToWorld: (sx: number, sy: number) => screenToWorld25D(sx, sy, persp),
        };
      }

      const pxPerMeter = basePxPerMeter * camZoom;
      return {
        is25D: false,
        pxPerMeter,
        persp: null as Perspective25DParams | null,
        worldToScreen: (wx: number, wz: number) => ({
          sx: w * 0.5 + (wx - camCenter.x) * pxPerMeter,
          sy: h * 0.5 + (wz - camCenter.z) * pxPerMeter,
          scale: 1,
          visible: true,
        }),
        screenToWorld: (sx: number, sy: number) => ({
          x: camCenter.x + (sx - w * 0.5) / pxPerMeter,
          z: camCenter.z + (sy - h * 0.5) / pxPerMeter,
        }),
      };
    },
    [camCenter, camZoom, cameraView, customTrack],
  );

  // Keep all live canvas render inputs in a ref so the 60fps canvas rAF loop mounts once
  // and never tears down or resets guidance throttles on 31Hz HUD ticks
  const renderStateRef = useRef({
    canvasSize,
    cameraView,
    camCenter,
    camZoom,
    cartography,
    mapPalette,
    customTrack,
    customImgVersion,
    primaryAnalysis,
    primaryRouteData,
    primaryRoutePoints,
    showStreetNames,
    showSignals,
    selectedStreetName,
    showBrakingZones,
    showCornerMarkers,
    showCheckpoints,
    traceMode,
    tracePoints,
    tracedRoadRoute,
    traceLoop,
    routeHover,
    navPlaying,
    navFollowTarget,
    playerX,
    playerZ,
    playerHeading,
    activeBossRival,
    activeBossProg,
    activeBossEvent,
    availableEvents,
    selectedEvent,
    selectedPlace,
    shops,
    safehousePlaces,
    hidingShedPlaces,
    policeStationPlaces,
    landmarkPlaces,
    speedTrapPlaces,
    driftZonePlaces,
    brokenBridgePlace,
    liveAccidents,
    career,
    hud,
    getMapTransform,
  });
  renderStateRef.current = {
    canvasSize,
    cameraView,
    camCenter,
    camZoom,
    cartography,
    mapPalette,
    customTrack,
    customImgVersion,
    primaryAnalysis,
    primaryRouteData,
    primaryRoutePoints,
    showStreetNames,
    showSignals,
    selectedStreetName,
    showBrakingZones,
    showCornerMarkers,
    showCheckpoints,
    traceMode,
    tracePoints,
    tracedRoadRoute,
    traceLoop,
    routeHover,
    navPlaying,
    navFollowTarget,
    playerX,
    playerZ,
    playerHeading,
    activeBossRival,
    activeBossProg,
    activeBossEvent,
    availableEvents,
    selectedEvent,
    selectedPlace,
    shops,
    safehousePlaces,
    hidingShedPlaces,
    policeStationPlaces,
    landmarkPlaces,
    speedTrapPlaces,
    driftZonePlaces,
    brokenBridgePlace,
    liveAccidents,
    career,
    hud,
    getMapTransform,
  };

  // Main real-time HTML5 <canvas> tactical cartography & 2.5D navigation renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastGuidancePush = 0;

    const boxesOverlap = (a: ScreenBox, b: ScreenBox) =>
      a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

    const canPlaceBox = (placed: ScreenBox[], candidate: ScreenBox) => {
      for (let i = 0; i < placed.length; i++) {
        if (boxesOverlap(candidate, placed[i])) return false;
      }
      return true;
    };

    // Crisp, spacious START (emerald #10B981) & FINISH (crimson #E62E2D) telemetry badges (fixes cramped STAPT clipping)
    const drawRouteGateBadge = (
      cx: number,
      cy: number,
      label: 'START' | 'FINISH',
      variant: 'start' | 'finish',
    ): ScreenBox => {
      const accent = variant === 'start' ? '#10B981' : '#E62E2D';
      const fillBg = variant === 'start' ? 'rgba(6, 28, 21, 0.96)' : 'rgba(32, 9, 12, 0.96)';
      const textCol = variant === 'start' ? '#ECFDF5' : '#FEF2F2';

      ctx.save();
      ctx.font = '800 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(label).width;
      const badgeW = Math.max(72, Math.ceil(tw + 30));
      const badgeH = 22;
      const halfW = badgeW * 0.5;
      const halfH = badgeH * 0.5;

      // Subtle anchor stem pointing to the gate position
      ctx.beginPath();
      ctx.moveTo(cx, cy + halfH + 6);
      ctx.lineTo(cx - 4.5, cy + halfH - 0.5);
      ctx.lineTo(cx + 4.5, cy + halfH - 0.5);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();

      // Badge container with subtle glow shadow
      ctx.shadowColor = variant === 'start' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(230, 46, 45, 0.45)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = fillBg;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(cx - halfW, cy - halfH, badgeW, badgeH, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Crisp 3x2 checkered flag emblem on left
      const sq = 3.2;
      const flagX = cx - halfW + 7;
      const flagY = cy - sq;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#0F172A';
          ctx.fillRect(flagX + c * sq, flagY + r * sq, sq, sq);
        }
      }

      // Clean, legible START / FINISH label
      ctx.fillStyle = textCol;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, flagX + sq * 3 + 6, cy + 0.5);
      ctx.restore();

      return {
        x0: cx - halfW - 4,
        y0: cy - halfH - 4,
        x1: cx + halfW + 4,
        y1: cy + halfH + 8,
      };
    };

    // Authentic Interstate / State Highway Route Shield Badges (I-95, HWY 1, HWY 99)
    const drawHighwayShield = (
      sx: number,
      sy: number,
      code: string,
      variant: 'interstate' | 'state',
      placed: ScreenBox[],
    ) => {
      ctx.save();
      ctx.font = '800 8.5px ui-sans-serif, system-ui, sans-serif';
      const tw = ctx.measureText(code).width;
      const bw = Math.max(variant === 'interstate' ? 30 : 38, Math.ceil(tw + 12));
      const bh = 18;
      const box: ScreenBox = {
        x0: sx - bw * 0.5 - 3,
        y0: sy - bh * 0.5 - 3,
        x1: sx + bw * 0.5 + 3,
        y1: sy + bh * 0.5 + 3,
      };
      if (!canPlaceBox(placed, box)) {
        ctx.restore();
        return;
      }
      placed.push(box);

      const x0 = sx - bw * 0.5;
      const y0 = sy - bh * 0.5;
      if (variant === 'interstate') {
        // Classic Interstate shield: crimson top bar + deep cobalt body + crisp titanium rim
        ctx.beginPath();
        ctx.roundRect(x0, y0, bw, bh, [4, 4, 7, 7]);
        ctx.fillStyle = '#1D4ED8';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(x0, y0, bw, 4.5);
        ctx.restore();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(x0, y0, bw, bh, [4, 4, 7, 7]);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(code, sx, sy + 2);
      } else {
        // Authentic State / Coastal Highway plaque (adapts cleanly to Day / Sunset / Night)
        const isDarkTheme = renderStateRef.current.mapPalette.nightFactor > 0.62;
        ctx.beginPath();
        ctx.roundRect(x0, y0, bw, bh, 4);
        ctx.fillStyle = isDarkTheme ? '#111827' : '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = isDarkTheme ? 'rgba(245, 158, 11, 0.92)' : '#B45309';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = isDarkTheme ? '#FDE68A' : '#1E293B';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(code, sx, sy + 0.5);
      }
      ctx.restore();
    };

    const drawPlayerArrow = (sx: number, sy: number, headingRad: number, is25D: boolean) => {
      const pal = renderStateRef.current.mapPalette;
      ctx.save();
      ctx.translate(sx, sy);
      if (is25D) {
        // Subtle 2.5D navigation puck tilt
        ctx.scale(1, 0.88);
      }
      ctx.rotate(Math.PI - headingRad);

      // Soft pulsing navigation halo
      const pulse = 15 + Math.sin(performance.now() * 0.0055) * 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.fillStyle = pal.playerGlow;
      ctx.fill();
      ctx.strokeStyle = pal.playerStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Forward directional GPS heading cone
      const cone = ctx.createLinearGradient(0, -10, 0, -40);
      cone.addColorStop(0, pal.playerGlow);
      cone.addColorStop(0.55, pal.playerGlow.replace(/0\.\d+\)/, '0.12)'));
      cone.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(-4, -9);
      ctx.lineTo(4, -9);
      ctx.lineTo(18, -40);
      ctx.lineTo(-18, -40);
      ctx.closePath();
      ctx.fill();

      // Drop shadow for crisp daylight/sunset contrast
      ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
      ctx.shadowBlur = 6;

      // Crisp GPS navigation chevron arrow
      ctx.beginPath();
      ctx.moveTo(0, -13.5);
      ctx.lineTo(9.8, 9.5);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(-9.8, 9.5);
      ctx.closePath();
      ctx.fillStyle = pal.playerFill;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = pal.playerStroke;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Inner directional nose pip
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(3.4, 2.2);
      ctx.lineTo(0, 0.2);
      ctx.lineTo(-3.4, 2.2);
      ctx.closePath();
      ctx.fillStyle = pal.playerStroke;
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const {
        canvasSize,
        cameraView,
        camCenter,
        camZoom,
        cartography,
        mapPalette,
        customTrack,
        primaryAnalysis,
        primaryRouteData,
        primaryRoutePoints,
        showStreetNames,
        showSignals,
        selectedStreetName,
        showBrakingZones,
        showCornerMarkers,
        showCheckpoints,
        traceMode,
        tracePoints,
        tracedRoadRoute,
        traceLoop,
        routeHover,
        navPlaying,
        navFollowTarget,
        playerX,
        playerZ,
        playerHeading,
        activeBossRival,
        activeBossProg,
        activeBossEvent,
        availableEvents,
        selectedEvent,
        selectedPlace,
        shops,
        safehousePlaces,
        hidingShedPlaces,
        policeStationPlaces,
        landmarkPlaces,
        speedTrapPlaces,
        driftZonePlaces,
        brokenBridgePlace,
        liveAccidents,
        career,
        hud,
        getMapTransform,
      } = renderStateRef.current;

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

      // Update animated route preview & forward-nav camera state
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

        if (now - lastGuidancePush > 140) {
          lastGuidancePush = now;
          const nextPct = Math.min(
            100,
            Math.round((st.dist / Math.max(1, primaryAnalysis.totalLengthM)) * 100),
          );
          setNavProgressPct((prev) => (prev === nextPct ? prev : nextPct));
          const roadProbe = projectOntoRoadNetwork(st.camX, st.camZ, true);
          const probeStreet = getStreetNameForEdge(roadProbe.edgeId);
          setNavStreetName((prev) => (prev === probeStreet ? prev : probeStreet));
          const nextGuidance = findUpcomingTurn(primaryRoutePoints, primaryAnalysis, st.dist);
          setNavGuidance((prev) => {
            if (!prev && !nextGuidance) return prev;
            if (
              prev &&
              nextGuidance &&
              prev.kind === nextGuidance.kind &&
              prev.turnSign === nextGuidance.turnSign &&
              prev.isBrakingZone === nextGuidance.isBrakingZone &&
              prev.label === nextGuidance.label &&
              Math.round(prev.distanceM) === Math.round(nextGuidance.distanceM)
            ) {
              return prev;
            }
            return nextGuidance;
          });
        }
      }

      const halfWorld = WORLD_SIZE * 0.5;
      const basePxPerMeter = (Math.min(w, h) * 0.94) / WORLD_SIZE;

      // Determine active projection:
      // - 'top2d' (or customTrack in 'top2d'/'street'): Crisp orthographic 2D cartography
      // - 'street' (Fairhaven): 45° Tilted 2.5D Perspective Urban View (North-Up, drag & zoom)
      // - 'nav3d' (Fairhaven): 45° Tilted 2.5D Forward GPS Navigation (Heading-Up, turn-by-turn)
      const isTilted25D = !customTrack && (cameraView === 'street' || cameraView === 'nav3d');
      let pxPerMeter = basePxPerMeter * camZoom;
      let perspParams: Perspective25DParams | null = null;
      let rotRad2D = 0;

      if (isTilted25D) {
        if (cameraView === 'street') {
          const tf = getMapTransform(w, h);
          pxPerMeter = tf.pxPerMeter;
          perspParams = tf.persp;
        } else {
          const navZoom = Math.max(2.5, camZoom * 2.25);
          pxPerMeter = basePxPerMeter * navZoom;
          perspParams = {
            w,
            h,
            camX: st.camX,
            camZ: st.camZ,
            rotRad: -st.camHeadingRad - Math.PI * 0.5,
            pxPerMeter,
            anchorYRatio: 0.72,
            tiltCompression: 0.66,
            perspStrength: 0.50,
          };
        }
      } else if (cameraView === 'nav3d' && customTrack) {
        pxPerMeter = basePxPerMeter * Math.max(2.4, camZoom * 2.3);
        rotRad2D = -st.camHeadingRad - Math.PI * 0.5;
      } else {
        pxPerMeter = basePxPerMeter * camZoom;
      }

      // Unified screen projection function
      const proj = (wx: number, wz: number, elevM = 0) => {
        if (perspParams) {
          return projectWorldTo25D(wx, wz, elevM, perspParams);
        }
        if (cameraView === 'nav3d' && customTrack) {
          const cosR = Math.cos(rotRad2D);
          const sinR = Math.sin(rotRad2D);
          const dx = (wx - st.camX) * pxPerMeter;
          const dz = (wz - st.camZ) * pxPerMeter;
          return {
            sx: w * 0.5 + dx * cosR - dz * sinR,
            sy: h * 0.72 + dx * sinR + dz * cosR,
            scale: 1,
            depth: 0,
            visible: true,
          };
        }
        return {
          sx: w * 0.5 + (wx - camCenter.x) * pxPerMeter,
          sy: h * 0.5 + (wz - camCenter.z) * pxPerMeter,
          scale: 1,
          depth: 0,
          visible: true,
        };
      };

      const screenOf = (wx: number, wz: number) => {
        const p = proj(wx, wz, 0);
        return { sx: p.sx, sy: p.sy, scale: p.scale, visible: p.visible };
      };

      // Sutherland-Hodgman near-plane clip in local 2.5D camera space so polygons & polylines NEVER fold or invert!
      const pFocal = Math.max(h * 1.15, 520);
      const maxLocalRy = perspParams ? (pFocal - 82) / perspParams.perspStrength : 1e9;
      const pCos = perspParams ? Math.cos(perspParams.rotRad) : 1;
      const pSin = perspParams ? Math.sin(perspParams.rotRad) : 0;

      const worldToLocal25D = (wx: number, wz: number) => {
        const p = perspParams!;
        const dx = (wx - p.camX) * p.pxPerMeter;
        const dz = (wz - p.camZ) * p.pxPerMeter;
        return {
          rx: dx * pCos - dz * pSin,
          ry: dx * pSin + dz * pCos,
        };
      };

      const local25DToScreen = (rx: number, ry: number, elevM = 0) => {
        const p = perspParams!;
        const perspScale = pFocal / Math.max(80, pFocal - ry * p.perspStrength);
        return {
          sx: p.w * 0.5 + rx * perspScale,
          sy: p.h * p.anchorYRatio + ry * p.tiltCompression * perspScale - elevM * p.pxPerMeter * 0.85 * perspScale,
          scale: perspScale,
        };
      };

      // Trace a closed polygon cleanly in either 2D or clipped 2.5D perspective
      const tracePolygon = (pts: ReadonlyArray<{ x: number; z: number }>, elevM = 0): boolean => {
        if (pts.length < 3) return false;
        if (!perspParams) {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = proj(pts[i].x, pts[i].z, elevM);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.closePath();
          return true;
        }
        // Clip polygon against ry <= maxLocalRy
        const clipped: Array<{ rx: number; ry: number }> = [];
        let prev = worldToLocal25D(pts[pts.length - 1].x, pts[pts.length - 1].z);
        let prevIn = prev.ry <= maxLocalRy;
        for (let i = 0; i < pts.length; i++) {
          const curr = worldToLocal25D(pts[i].x, pts[i].z);
          const currIn = curr.ry <= maxLocalRy;
          if (currIn !== prevIn) {
            const t = (maxLocalRy - prev.ry) / (curr.ry - prev.ry || 1e-6);
            clipped.push({
              rx: prev.rx + (curr.rx - prev.rx) * t,
              ry: maxLocalRy,
            });
          }
          if (currIn) clipped.push(curr);
          prev = curr;
          prevIn = currIn;
        }
        if (clipped.length < 3) return false;
        ctx.beginPath();
        for (let i = 0; i < clipped.length; i++) {
          const sp = local25DToScreen(clipped[i].rx, clipped[i].ry, elevM);
          if (i === 0) ctx.moveTo(sp.sx, sp.sy);
          else ctx.lineTo(sp.sx, sp.sy);
        }
        ctx.closePath();
        return true;
      };

      // Trace an open or closed polyline cleanly in 2D or near-plane-clipped 2.5D perspective
      const tracePolyline = (pts: ReadonlyArray<{ x: number; z: number }>, closed = false): boolean => {
        if (pts.length < 2) return false;
        if (!perspParams) {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = proj(pts[i].x, pts[i].z, 0);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          if (closed) ctx.closePath();
          return true;
        }
        const total = closed ? pts.length : pts.length - 1;
        let hasSeg = false;
        ctx.beginPath();
        for (let i = 0; i < total; i++) {
          const aW = pts[i];
          const bW = pts[(i + 1) % pts.length];
          const a = worldToLocal25D(aW.x, aW.z);
          const b = worldToLocal25D(bW.x, bW.z);
          const aIn = a.ry <= maxLocalRy;
          const bIn = b.ry <= maxLocalRy;
          if (!aIn && !bIn) continue;
          let ax = a.rx;
          let ay = a.ry;
          let bx = b.rx;
          let by = b.ry;
          if (!aIn) {
            const t = (maxLocalRy - a.ry) / (b.ry - a.ry || 1e-6);
            ax = a.rx + (b.rx - a.rx) * t;
            ay = maxLocalRy;
          } else if (!bIn) {
            const t = (maxLocalRy - a.ry) / (b.ry - a.ry || 1e-6);
            bx = a.rx + (b.rx - a.rx) * t;
            by = maxLocalRy;
          }
          const sa = local25DToScreen(ax, ay, 0);
          const sb = local25DToScreen(bx, by, 0);
          ctx.moveTo(sa.sx, sa.sy);
          ctx.lineTo(sb.sx, sb.sy);
          hasSeg = true;
        }
        return hasSeg;
      };

      const makeRectCorners = (x: number, z: number, bw: number, bd: number, rot: number) => {
        const hw = bw * 0.5;
        const hd = bd * 0.5;
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        return [
          { x: x + (-hw * c - -hd * s), z: z + (-hw * s + -hd * c) },
          { x: x + (hw * c - -hd * s), z: z + (hw * s + -hd * c) },
          { x: x + (hw * c - hd * s), z: z + (hw * s + hd * c) },
          { x: x + (-hw * c - hd * s), z: z + (-hw * s + hd * c) },
        ];
      };

      // Synchronized coastal ocean backdrop (seamlessly matches Fairhaven's live Day / Golden Hour / Night palette)
      ctx.fillStyle = customTrack ? '#070B12' : mapPalette.oceanBg;
      ctx.fillRect(0, 0, w, h);

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 1: FULL-COLOR BASE CARTOGRAPHY (Uploaded Custom Map OR Day/Sunset/Night Fairhaven City)
      // ────────────────────────────────────────────────────────────────────────
      if (customTrack) {
        ctx.save();
        if (cameraView === 'nav3d') {
          ctx.translate(w * 0.5, h * 0.72);
          ctx.rotate(rotRad2D);
          ctx.scale(pxPerMeter, pxPerMeter);
          ctx.translate(-st.camX, -st.camZ);
        } else {
          ctx.translate(w * 0.5, h * 0.5);
          ctx.scale(pxPerMeter, pxPerMeter);
          ctx.translate(-camCenter.x, -camCenter.z);
        }

        ctx.fillStyle = '#090e18';
        ctx.fillRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);

        if (customTrack.imageUrl && customImgRef.current) {
          ctx.save();
          ctx.globalAlpha = 0.92;
          ctx.drawImage(customImgRef.current, -halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);
          ctx.restore();
          ctx.fillStyle = 'rgba(5, 9, 17, 0.24)';
          ctx.fillRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);
        } else {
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

        ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
        ctx.lineWidth = 2 / pxPerMeter;
        ctx.strokeRect(-halfWorld, -halfWorld, WORLD_SIZE, WORLD_SIZE);

        if (customTrack.points.length >= 2) {
          const drawCustomRibbon = (stroke: string, widthM: number) => {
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
            ctx.stroke();
            ctx.restore();
          };
          drawCustomRibbon('#020617', Math.max(ROAD_WIDTH + 22, 11 / pxPerMeter));
          drawCustomRibbon('#334155', Math.max(ROAD_WIDTH + 10, 8 / pxPerMeter));
          drawCustomRibbon('#172033', Math.max(ROAD_WIDTH, 6 / pxPerMeter));
        }
        ctx.restore();
      } else {
        // 1A. Fairhaven Landmass Base Plate + Natural District Land Tones
        const landCorners = [
          { x: -halfWorld, z: -halfWorld },
          { x: halfWorld, z: -halfWorld },
          { x: halfWorld, z: halfWorld },
          { x: -halfWorld, z: halfWorld },
        ];
        if (tracePolygon(landCorners)) {
          ctx.fillStyle = mapPalette.landBase;
          ctx.fill();
        }

        const districtRects: Array<{ u0: number; v0: number; u1: number; v1: number; fill: string }> = [
          { u0: 0.0, v0: 0.0, u1: 0.565, v1: 0.575, fill: mapPalette.districtHillside }, // Hillside Switchbacks & Observatory
          { u0: 0.0, v0: 0.575, u1: 0.575, v1: 1.0, fill: mapPalette.districtDowntown }, // Downtown & Financial High-Rises
          { u0: 0.565, v0: 0.0, u1: 0.935, v1: 0.535, fill: mapPalette.districtCoastal }, // Canyon Summit & Coastal Hwy
          { u0: 0.57, v0: 0.535, u1: 0.95, v1: 0.92, fill: mapPalette.districtDocks }, // Freight Docks & Industrial Yard
        ];
        for (const dr of districtRects) {
          const p0 = uvToWorld(dr.u0, dr.v0);
          const p1 = uvToWorld(dr.u1, dr.v1);
          if (
            tracePolygon([
              { x: p0.x, z: p0.z },
              { x: p1.x, z: p0.z },
              { x: p1.x, z: p1.z },
              { x: p0.x, z: p1.z },
            ])
          ) {
            ctx.fillStyle = dr.fill;
            ctx.fill();
          }
        }

        // 1B. Lush Natural Park & Hillside Woodland Zones (Day emerald / Golden olive / Night forest)
        cartography.parks.forEach((park, idx) => {
          if (tracePolygon(park.points)) {
            ctx.fillStyle = idx % 2 === 0 ? mapPalette.parkFill : mapPalette.parkAltFill;
            ctx.fill();
            ctx.strokeStyle = mapPalette.parkBorder;
            ctx.lineWidth = 1.05;
            ctx.stroke();
          }
        });

        // 1C. Shaded-Relief Topographic Elevation Contours around Hillside Switchbacks, Canyon Summit & Observatory Hills
        ctx.save();
        for (const contour of cartography.contours) {
          if (tracePolygon(contour.points)) {
            // Subtle sunlit/shaded hillside bevel stroke for authentic relief feel
            if (contour.major) {
              ctx.save();
              ctx.translate(1.2, 1.2);
              ctx.strokeStyle = mapPalette.contourShade;
              ctx.lineWidth = 2.1;
              ctx.stroke();
              ctx.restore();
            }
            ctx.strokeStyle = contour.major ? mapPalette.contourMajor : mapPalette.contourMinor;
            ctx.lineWidth = contour.major ? 1.15 : 0.8;
            ctx.stroke();
          }
        }
        ctx.restore();

        // Subtle 1km cartographic latitude/longitude reference grid
        ctx.save();
        ctx.strokeStyle = mapPalette.gridLine;
        ctx.lineWidth = 0.8;
        for (let g = -halfWorld; g <= halfWorld; g += 1000) {
          if (
            tracePolyline([
              { x: g, z: -halfWorld },
              { x: g, z: halfWorld },
            ])
          ) {
            ctx.stroke();
          }
          if (
            tracePolyline([
              { x: -halfWorld, z: g },
              { x: halfWorld, z: g },
            ])
          ) {
            ctx.stroke();
          }
        }
        ctx.restore();

        // 1D. Real-World Urban City Block Polygons filling spaces between streets
        ctx.save();
        ctx.fillStyle = mapPalette.blockFill;
        ctx.strokeStyle = mapPalette.blockBorder;
        ctx.lineWidth = 0.85;
        for (const blk of cartography.blocks) {
          const sp = screenOf(blk.x, blk.z);
          if (!sp.visible || sp.sx < -160 || sp.sx > w + 160 || sp.sy < -160 || sp.sy > h + 160) {
            continue;
          }
          const corners = makeRectCorners(blk.x, blk.z, blk.w, blk.d, blk.rot);
          if (tracePolygon(corners)) {
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();

        // 1E. Coastal Waterfront Promenade Apron + Multi-Tone Bay, River, Harbor Inlet & Concrete Piers
        ctx.save();
        // Sandy / concrete waterfront apron hugging the bayshore (drawn just inland of the water edge)
        if (tracePolygon(cartography.waterfrontApronPolygon)) {
          ctx.fillStyle = mapPalette.waterfrontApron;
          ctx.fill();
          ctx.strokeStyle = mapPalette.waterfrontBorder;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        // Primary Fairhaven Bay & East Ocean (Sapphire Day / Deep Teal Sunset / Midnight Navy Night)
        if (tracePolygon(cartography.coastPolygon)) {
          ctx.fillStyle = mapPalette.waterMid;
          ctx.fill();
        }
        // Coastal shallow shelf & deep bathymetry bands
        if (tracePolygon(cartography.coastShallowPolygon)) {
          ctx.fillStyle = mapPalette.waterShallow;
          ctx.fill();
          ctx.strokeStyle = mapPalette.waterShoreline;
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = 0.95;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (tracePolygon(cartography.coastDeepPolygon)) {
          ctx.fillStyle = mapPalette.waterDeep;
          ctx.fill();
        }
        // Crisp coastal shoreline rim
        if (tracePolygon(cartography.coastPolygon)) {
          ctx.strokeStyle = mapPalette.waterShoreline;
          ctx.lineWidth = Math.max(1.4, Math.min(2.6, pxPerMeter * 16));
          ctx.stroke();
        }

        // Camden Harbor Shipping Inlet (polygon approximation so 2.5D perspective clips & tilts accurately)
        const harbPts: Array<{ x: number; z: number }> = [];
        const harbCos = Math.cos(-0.16);
        const harbSin = Math.sin(-0.16);
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const lx = Math.cos(a) * 375;
          const lz = Math.sin(a) * 955;
          harbPts.push({
            x: cartography.harborCenter.x + lx * harbCos - lz * harbSin,
            z: cartography.harborCenter.z + lx * harbSin + lz * harbCos,
          });
        }
        if (tracePolygon(harbPts)) {
          ctx.fillStyle = mapPalette.waterMid;
          ctx.fill();
          ctx.strokeStyle = mapPalette.waterShoreline;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        // Inner harbor deep shipping channel
        const harbInnerPts: Array<{ x: number; z: number }> = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const lx = Math.cos(a) * 265;
          const lz = Math.sin(a) * 760;
          harbInnerPts.push({
            x: cartography.harborCenter.x + lx * harbCos - lz * harbSin,
            z: cartography.harborCenter.z + lx * harbSin + lz * harbCos,
          });
        }
        if (tracePolygon(harbInnerPts)) {
          ctx.fillStyle = mapPalette.waterDeep;
          ctx.fill();
        }

        // Fairhaven River Channel (bridges visibly span across this river & bay water)
        if (tracePolyline(cartography.riverPoints, false)) {
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const riverW = Math.max(14, pxPerMeter * 235);
          ctx.strokeStyle = mapPalette.waterShoreline;
          ctx.lineWidth = riverW + 2.8;
          ctx.stroke();
          ctx.strokeStyle = mapPalette.waterMid;
          ctx.lineWidth = riverW;
          ctx.stroke();
          ctx.strokeStyle = mapPalette.riverCore;
          ctx.lineWidth = riverW * 0.54;
          ctx.stroke();
        }

        // Concrete Harbor Shipping Piers jutting out into Fairhaven Bay & Harbor
        for (const pier of cartography.harborPiers) {
          const corners = makeRectCorners(pier.x, pier.z, pier.w, pier.d, pier.rot);
          if (tracePolygon(corners)) {
            ctx.fillStyle = mapPalette.pierFill;
            ctx.fill();
            ctx.strokeStyle = mapPalette.pierBorder;
            ctx.lineWidth = 1.05;
            ctx.stroke();
          }
        }
        ctx.restore();

        // ──────────────────────────────────────────────────────────────────────
        // LAYER 2: REAL-WORLD ROAD HIERARCHY, TUNNELS, AMBER-GOLD HIGHWAYS, RAIL & BRIDGES
        // ──────────────────────────────────────────────────────────────────────
        const widthPx = (worldM: number, minPx: number) =>
          Math.max(minPx, worldM * pxPerMeter);

        const strokeEdgeGroup = (
          pred: (e: (typeof EDGE_POLYLINES)[number]) => boolean,
          color: string,
          minPx: number,
          worldW: number,
          dashPx?: number[],
        ) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = widthPx(worldW, minPx);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (dashPx) ctx.setLineDash(dashPx);
          for (const edge of EDGE_POLYLINES) {
            if (!pred(edge) || edge.points.length < 2) continue;
            if (tracePolyline(edge.points, false)) {
              ctx.stroke();
            }
          }
          ctx.restore();
        };

        // 2A. Tunnels & Underground Basements (dashed road casings & dark [ ] entrance/exit portal brackets)
        strokeEdgeGroup((e) => !!e.isTunnel, mapPalette.tunnelCasing, 7.6, 80);
        strokeEdgeGroup((e) => !!e.isTunnel, mapPalette.tunnelDeck, 5.4, 58, [7, 5]);
        strokeEdgeGroup((e) => !!e.isTunnel, mapPalette.tunnelDash, 1.7, 17, [6, 6]);
        // Underground building basements
        strokeEdgeGroup((e) => e.zoneType === 'basement' && !e.isShortcut, mapPalette.tunnelCasing, 6.6, 70);
        strokeEdgeGroup((e) => e.zoneType === 'basement', mapPalette.basementStroke, 2.5, 25, [5, 5]);

        // Architectural tunnel entrance/exit portal mouth brackets (`[` and `]`)
        for (const edge of EDGE_POLYLINES) {
          if ((!edge.isTunnel && edge.zoneType !== 'basement') || edge.points.length < 4) continue;
          const isBasement = edge.zoneType === 'basement';
          const portals: Array<{ pt: { x: number; z: number }; inward: { x: number; z: number } }> = [
            { pt: edge.points[1], inward: edge.points[2] },
            { pt: edge.points[edge.points.length - 2], inward: edge.points[edge.points.length - 3] },
          ];
          for (const portal of portals) {
            const sp = screenOf(portal.pt.x, portal.pt.z);
            const spIn = screenOf(portal.inward.x, portal.inward.z);
            if (!sp.visible || !spIn.visible) continue;
            if (sp.sx < -24 || sp.sx > w + 24 || sp.sy < -24 || sp.sy > h + 24) continue;
            const ang = Math.atan2(spIn.sy - sp.sy, spIn.sx - sp.sx);
            ctx.save();
            ctx.translate(sp.sx, sp.sy);
            ctx.rotate(ang);
            const hw = Math.max(4.6, Math.min(8.8, widthPx(40, 4.6) * sp.scale));
            ctx.fillStyle = mapPalette.tunnelPortalBg;
            ctx.fillRect(-3.6, -hw, 5.6, hw * 2);
            ctx.strokeStyle = isBasement ? mapPalette.basementStroke : mapPalette.tunnelPortalStroke;
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.moveTo(2.6, -hw);
            ctx.lineTo(-3.6, -hw);
            ctx.lineTo(-3.6, hw);
            ctx.lineTo(2.6, hw);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 2B. Surface Local Streets (Soft Grey) vs Main Avenues (Crisp White/Cream)
        const isSurfaceStreet = (e: (typeof EDGE_POLYLINES)[number]) =>
          !e.isHighway && !e.isBridge && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement';
        const isMainAvenue = (e: (typeof EDGE_POLYLINES)[number]) =>
          isSurfaceStreet(e) &&
          /Ave|Blvd|Pkwy|Boulevard|Avenue|Parkway|Drive|Way|Causeway|Promenade/i.test(e.streetName);
        const isLocalStreet = (e: (typeof EDGE_POLYLINES)[number]) =>
          isSurfaceStreet(e) && !isMainAvenue(e);

        // Local Streets first (soft grey)
        strokeEdgeGroup(isLocalStreet, mapPalette.localCasing, 4.4, 52);
        strokeEdgeGroup((e) => isLocalStreet(e) && e.zoneType !== 'industrial', mapPalette.localDeck, 2.8, 36);
        strokeEdgeGroup((e) => isLocalStreet(e) && e.zoneType === 'industrial', mapPalette.industrialDeck, 3.0, 38);
        strokeEdgeGroup(isLocalStreet, mapPalette.localCenterline, 0.75, 5, [5, 7]);

        // Main Avenues & Boulevards on top (crisp white/cream with clean casing)
        strokeEdgeGroup(isMainAvenue, mapPalette.avenueCasing, 6.0, 68);
        strokeEdgeGroup(isMainAvenue, mapPalette.avenueDeck, 4.1, 48);
        strokeEdgeGroup(isMainAvenue, mapPalette.avenueCenterline, 0.9, 6, [6, 7]);

        // Map Shortcuts (warm amber-gold cut-throughs)
        strokeEdgeGroup((e) => !!e.isShortcut, mapPalette.shortcutCasing, 4.6, 52);
        strokeEdgeGroup((e) => !!e.isShortcut, mapPalette.shortcutDeck, 2.4, 28, [6, 5]);

        // 2C. Interstates & Expressways (Bold Amber-Gold with rich orange borders — Apple Maps / Google Maps style)
        const isSurfaceHighway = (e: (typeof EDGE_POLYLINES)[number]) =>
          e.isHighway && !e.isBridge && !e.isTunnel && !e.isEscapeBridge && !e.isShortcut && e.zoneType !== 'basement';
        strokeEdgeGroup(isSurfaceHighway, mapPalette.highwayCasing, 10.2, 118);
        strokeEdgeGroup(isSurfaceHighway, mapPalette.highwayBorder, 8.6, 100);
        strokeEdgeGroup(isSurfaceHighway, mapPalette.highwayDeck, 6.4, 78);
        strokeEdgeGroup(isSurfaceHighway, mapPalette.highwayMedian, 1.5, 14);
        strokeEdgeGroup(isSurfaceHighway, mapPalette.highwayHighlight, 0.7, 5);

        // Old Broken Escape Bridge (closed red dashed spur + red end circle at jump lip)
        strokeEdgeGroup((e) => !!e.isEscapeBridge, 'rgba(230, 46, 45, 0.92)', 4.4, 48, [7, 5]);
        {
          const endNode = NODE_BY_ID.old_bridge_end;
          if (endNode) {
            const ep = screenOf(endNode.x, endNode.z);
            if (ep.visible) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(ep.sx, ep.sy, 6.2, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(230, 46, 45, 0.25)';
              ctx.fill();
              ctx.strokeStyle = '#E62E2D';
              ctx.lineWidth = 2.0;
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(ep.sx, ep.sy, 2.4, 0, Math.PI * 2);
              ctx.fillStyle = '#E62E2D';
              ctx.fill();
              ctx.restore();
            }
          }
        }

        // 2D. Active Metro & Freight Rail Tracks (all 3 Fairhaven metro rail loops as crisp light dashed loops)
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'round';
        for (const line of METRO_RAIL_LINES) {
          if (line.points.length < 2) continue;
          if (tracePolyline(line.points, true)) {
            ctx.strokeStyle = mapPalette.railBallast;
            ctx.lineWidth = widthPx(44, 4.4);
            ctx.setLineDash([]);
            ctx.stroke();
          }
          if (tracePolyline(line.points, true)) {
            ctx.strokeStyle = mapPalette.railCore;
            ctx.lineWidth = widthPx(20, 1.9);
            ctx.setLineDash([6, 5]);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.restore();

        // Intersection smooth junction connectors (only at higher zoom so overview stays ultra-clean)
        if (pxPerMeter > 0.095) {
          ctx.save();
          for (const node of ROCKPORT_NODES) {
            if (node.isEscapeBridge) continue;
            const sp = screenOf(node.x, node.z);
            if (!sp.visible || sp.sx < -16 || sp.sx > w + 16 || sp.sy < -16 || sp.sy > h + 16) continue;
            ctx.beginPath();
            ctx.arc(sp.sx, sp.sy, Math.max(2.2, 24 * pxPerMeter * sp.scale), 0, Math.PI * 2);
            ctx.fillStyle = mapPalette.junctionFill;
            ctx.fill();
          }
          ctx.restore();
        }

        // 2E. Suspension Bridges & Elevated Overpasses (rendered ABOVE water, rail & lower roads with drop-shadows, concrete water piers & steel-blue decks!)
        const bridgeEdges = EDGE_POLYLINES.filter((e) => e.isBridge && !e.isEscapeBridge && e.points.length >= 2);
        if (bridgeEdges.length > 0) {
          // Drop shadow cast onto bay water / lower roads below bridge
          ctx.save();
          ctx.translate(4.2, 5.8);
          ctx.strokeStyle = mapPalette.bridgeShadow;
          ctx.lineWidth = widthPx(98, 9.0);
          ctx.lineCap = 'butt';
          ctx.lineJoin = 'round';
          for (const edge of bridgeEdges) {
            if (tracePolyline(edge.points, false)) ctx.stroke();
          }
          ctx.restore();

          // Concrete bridge support piers seated visibly in the bay & river water
          ctx.save();
          for (const edge of bridgeEdges) {
            const stepIdx = Math.max(1, Math.floor(edge.points.length / 4));
            for (let i = stepIdx; i < edge.points.length - 1; i += stepIdx) {
              const p0 = edge.points[Math.max(0, i - 1)];
              const p1 = edge.points[Math.min(edge.points.length - 1, i + 1)];
              const pm = edge.points[i];
              const s0 = screenOf(p0.x, p0.z);
              const s1 = screenOf(p1.x, p1.z);
              const sm = screenOf(pm.x, pm.z);
              if (!sm.visible) continue;
              const ang = Math.atan2(s1.sy - s0.sy, s1.sx - s0.sx);
              ctx.save();
              ctx.translate(sm.sx, sm.sy);
              ctx.rotate(ang);
              const pierSpan = Math.max(5.8, widthPx(60, 5.8) * sm.scale);
              ctx.fillStyle = mapPalette.bridgePierFill;
              ctx.strokeStyle = mapPalette.bridgePierBorder;
              ctx.lineWidth = 1.1;
              ctx.fillRect(-2.6, -pierSpan, 5.2, pierSpan * 2);
              ctx.strokeRect(-2.6, -pierSpan, 5.2, pierSpan * 2);
              ctx.restore();
            }
          }
          ctx.restore();

          // Steel-blue outer bridge truss + deck + amber-gold highway bridge lane
          strokeEdgeGroup((e) => e.isBridge && !e.isEscapeBridge, mapPalette.bridgeTruss, 9.0, 98);
          strokeEdgeGroup((e) => e.isBridge && !e.isEscapeBridge && !e.isHighway, mapPalette.bridgeDeck, 6.4, 72);
          strokeEdgeGroup((e) => e.isBridge && !e.isEscapeBridge && e.isHighway, mapPalette.bridgeHighwayDeck, 6.8, 76);
          strokeEdgeGroup((e) => e.isBridge && !e.isEscapeBridge && e.isHighway, mapPalette.highwayMedian, 1.5, 14);
          strokeEdgeGroup((e) => e.isBridge && !e.isEscapeBridge && !e.isHighway, mapPalette.avenueCenterline, 0.9, 7, [5, 6]);
        }

        // Highlight currently selected street from directory across ALL segments
        if (selectedStreetName) {
          strokeEdgeGroup((e) => e.streetName === selectedStreetName, 'rgba(245, 158, 11, 0.36)', 13, 130);
          strokeEdgeGroup((e) => e.streetName === selectedStreetName, '#F59E0B', 4.8, 52);
          strokeEdgeGroup((e) => e.streetName === selectedStreetName, '#FEF3C7', 1.4, 15);
        }

        // ──────────────────────────────────────────────────────────────────────
        // LAYER 3: COLOR-CODED 3D EXTRUDED BUILDING FOOTPRINTS & ARCHITECTURAL LANDMARKS
        // ──────────────────────────────────────────────────────────────────────
        const getBuildingMaterial = (kind: (typeof cartography.buildings)[number]['kind']) => {
          if (kind === 'skyscraper') {
            return {
              roof: mapPalette.towerRoof,
              wall: mapPalette.towerWall,
              shade: mapPalette.towerShade,
              rim: mapPalette.towerRim,
            };
          }
          if (kind === 'civic') {
            return {
              roof: mapPalette.civicRoof,
              wall: mapPalette.civicWall,
              shade: mapPalette.civicShade,
              rim: mapPalette.civicRim,
            };
          }
          if (kind === 'warehouse') {
            return {
              roof: mapPalette.warehouseRoof,
              wall: mapPalette.warehouseWall,
              shade: mapPalette.warehouseShade,
              rim: mapPalette.warehouseRim,
            };
          }
          return {
            roof: mapPalette.residentialRoof,
            wall: mapPalette.residentialWall,
            shade: mapPalette.residentialShade,
            rim: mapPalette.residentialRim,
          };
        };

        if (isTilted25D && perspParams) {
          // Gather frustum-visible buildings and depth-sort back-to-front (ascending local ry)
          const visibleBuildings: Array<{
            b: (typeof cartography.buildings)[number];
            ry: number;
          }> = [];
          const maxHorizonRy = -Math.max(h * 2.5, 1600);
          const maxSideRx = w * 1.35;
          for (let i = 0; i < cartography.buildings.length; i++) {
            const b = cartography.buildings[i];
            const loc = worldToLocal25D(b.x, b.z);
            if (loc.ry > maxLocalRy - 40 || loc.ry < maxHorizonRy) continue;
            if (Math.abs(loc.rx) > maxSideRx) continue;
            visibleBuildings.push({ b, ry: loc.ry });
          }
          visibleBuildings.sort((a, c) => a.ry - c.ry);

          ctx.save();
          for (let i = 0; i < visibleBuildings.length; i++) {
            const { b } = visibleBuildings[i];
            const mat = getBuildingMaterial(b.kind);
            const cornersW = makeRectCorners(b.x, b.z, b.w, b.d, b.rot);
            const basePts = cornersW.map((c) => projectWorldTo25D(c.x, c.z, 0, perspParams!));
            if (basePts.some((p) => !p.visible)) continue;
            const topPts = cornersW.map((c) => projectWorldTo25D(c.x, c.z, b.h, perspParams!));

            // Subtle directional ground shadow
            const shFactor = Math.min(10, Math.max(2, b.h * pxPerMeter * 0.14));
            ctx.beginPath();
            for (let c = 0; c < 4; c++) {
              const sx = basePts[c].sx + shFactor * mapPalette.shadowDirX;
              const sy = basePts[c].sy + shFactor * mapPalette.shadowDirY * 0.65;
              if (c === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fillStyle = mapPalette.buildingShadow;
            ctx.fill();

            // Draw front-facing extruded vertical walls first
            const centerDepth = visibleBuildings[i].ry;
            for (let e = 0; e < 4; e++) {
              const next = (e + 1) % 4;
              const edgeMidDepth = (basePts[e].depth + basePts[next].depth) * 0.5;
              if (edgeMidDepth < centerDepth - 0.5) continue;
              ctx.beginPath();
              ctx.moveTo(basePts[e].sx, basePts[e].sy);
              ctx.lineTo(basePts[next].sx, basePts[next].sy);
              ctx.lineTo(topPts[next].sx, topPts[next].sy);
              ctx.lineTo(topPts[e].sx, topPts[e].sy);
              ctx.closePath();
              ctx.fillStyle = basePts[next].sx >= basePts[e].sx ? mat.wall : mat.shade;
              ctx.fill();
              ctx.strokeStyle = mat.rim;
              ctx.lineWidth = 0.55;
              ctx.stroke();
            }

            // Roof polygon with crisp architectural rim
            ctx.beginPath();
            ctx.moveTo(topPts[0].sx, topPts[0].sy);
            ctx.lineTo(topPts[1].sx, topPts[1].sy);
            ctx.lineTo(topPts[2].sx, topPts[2].sy);
            ctx.lineTo(topPts[3].sx, topPts[3].sy);
            ctx.closePath();
            ctx.fillStyle = mat.roof;
            ctx.fill();
            ctx.strokeStyle = mat.rim;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
          ctx.restore();
        } else {
          // Crisp 2.5D shaded building footprints in 2D Overhead view (sun/sunset directional shadows + glass-blue towers / steel warehouses / stone blocks)
          ctx.save();
          const showRoofRim = camZoom >= 1.1;
          for (let i = 0; i < cartography.buildings.length; i++) {
            const b = cartography.buildings[i];
            const sp = screenOf(b.x, b.z);
            if (sp.sx < -90 || sp.sx > w + 90 || sp.sy < -90 || sp.sy > h + 90) continue;
            const mat = getBuildingMaterial(b.kind);
            const corners = makeRectCorners(b.x, b.z, b.w, b.d, b.rot);

            // Directional shadow (lengthens naturally during Golden Hour / Sunset!)
            const shOff = Math.min(11, Math.max(1.6, b.h * pxPerMeter * 0.16));
            ctx.beginPath();
            for (let c = 0; c < 4; c++) {
              const p = proj(corners[c].x, corners[c].z, 0);
              const sx = p.sx + shOff * mapPalette.shadowDirX;
              const sy = p.sy + shOff * mapPalette.shadowDirY;
              if (c === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fillStyle = mapPalette.buildingShadow;
            ctx.fill();

            // Subtle lifted 3D roof footprint
            const lift = Math.min(4.8, Math.max(0.7, b.h * pxPerMeter * 0.07));
            ctx.beginPath();
            for (let c = 0; c < 4; c++) {
              const p = proj(corners[c].x, corners[c].z, 0);
              if (c === 0) ctx.moveTo(p.sx - lift * 0.45, p.sy - lift);
              else ctx.lineTo(p.sx - lift * 0.45, p.sy - lift);
            }
            ctx.closePath();
            ctx.fillStyle = mat.roof;
            ctx.fill();
            if (showRoofRim || b.kind === 'skyscraper' || b.kind === 'civic') {
              ctx.strokeStyle = mat.rim;
              ctx.lineWidth = b.kind === 'skyscraper' ? 0.9 : 0.72;
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // 3B. Distinct Architectural Footprints for Hero City Landmarks (Grand Central Station, PD Precinct, General Hospital, Safehouse, Car Lot)
        ctx.save();
        for (const lm of cartography.specialLandmarks) {
          const sp = screenOf(lm.x, lm.z);
          if (!sp.visible || sp.sx < -90 || sp.sx > w + 90 || sp.sy < -90 || sp.sy > h + 90) continue;
          const corners = makeRectCorners(lm.x, lm.z, lm.w, lm.d, lm.rot);

          // Ground shadow
          if (!isTilted25D) {
            const shOff = Math.min(9, Math.max(2.2, lm.h * pxPerMeter * 0.16));
            ctx.beginPath();
            for (let c = 0; c < 4; c++) {
              const p = proj(corners[c].x, corners[c].z, 0);
              if (c === 0) ctx.moveTo(p.sx + shOff * mapPalette.shadowDirX, p.sy + shOff * mapPalette.shadowDirY);
              else ctx.lineTo(p.sx + shOff * mapPalette.shadowDirX, p.sy + shOff * mapPalette.shadowDirY);
            }
            ctx.closePath();
            ctx.fillStyle = mapPalette.buildingShadow;
            ctx.fill();
          }

          // Hero landmark extruded roof pad
          if (tracePolygon(corners, isTilted25D ? lm.h * 0.65 : 0)) {
            ctx.fillStyle =
              lm.kind === 'station'
                ? mapPalette.civicRoof
                : lm.kind === 'police'
                  ? mapPalette.nightFactor > 0.6 ? '#172554' : '#DBEAFE'
                  : lm.kind === 'hospital'
                    ? mapPalette.nightFactor > 0.6 ? '#450A0A' : '#FEE2E2'
                    : mapPalette.towerRoof;
            ctx.fill();
            ctx.strokeStyle = lm.accent;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Architectural rooftop detail for Grand Central arched train hall ribs
          if (lm.kind === 'station' && pxPerMeter > 0.065) {
            const cosR = Math.cos(lm.rot);
            const sinR = Math.sin(lm.rot);
            ctx.strokeStyle = lm.accent;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 1.1;
            for (let rib = -2; rib <= 2; rib++) {
              const rx = rib * (lm.w * 0.18);
              const a = { x: lm.x + rx * cosR - (-lm.d * 0.44) * sinR, z: lm.z + rx * sinR + (-lm.d * 0.44) * cosR };
              const b = { x: lm.x + rx * cosR - (lm.d * 0.44) * sinR, z: lm.z + rx * sinR + (lm.d * 0.44) * cosR };
              if (tracePolyline([a, b], false)) ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
        }
        ctx.restore();
        // Crisp framed square outline enclosing the 10 x 10 km Fairhaven map area
        if (
          tracePolygon([
            { x: -halfWorld, z: -halfWorld },
            { x: halfWorld, z: -halfWorld },
            { x: halfWorld, z: halfWorld },
            { x: -halfWorld, z: halfWorld },
          ])
        ) {
          ctx.save();
          ctx.strokeStyle =
            mapPalette.nightFactor > 0.55
              ? 'rgba(56, 189, 248, 0.45)'
              : 'rgba(15, 23, 42, 0.28)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 4: ACTIVE GPS NAVIGATION ROUTE (ELECTRIC SKY #38BDF8 / APEX CRIMSON #E62E2D RIBBON + FLOWING ARROWS)
      // ────────────────────────────────────────────────────────────────────────
      if (primaryAnalysis && primaryRoutePoints && primaryRoutePoints.length >= 2) {
        const pts = primaryRoutePoints;
        const isLiveActiveRace = !!hud?.race && (!selectedEvent || selectedEvent.id === hud.race.eventId);
        const isBossRoute =
          (primaryRouteData?.mode === 'event' && !!selectedEvent?.isBossEvent) ||
          (isLiveActiveRace &&
            (!!hud?.race?.bossRivalRank ||
              !!hud?.race?.isFinalEscape ||
              hud?.race?.type === 'duel'));
        const routeAccent = isBossRoute
          ? '#E62E2D'
          : isLiveActiveRace
            ? '#38BDF8'
            : mapPalette.routeColor;
        const routeGlow = isBossRoute
          ? 'rgba(230, 46, 45, 0.36)'
          : isLiveActiveRace
            ? 'rgba(56, 189, 248, 0.36)'
            : mapPalette.routeGlow;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (tracePolyline(pts, false)) {
          // Outer soft GPS glow halo
          ctx.strokeStyle = routeGlow;
          ctx.lineWidth = Math.max(isLiveActiveRace ? 13.5 : 11.5, (isLiveActiveRace ? 112 : 96) * pxPerMeter);
          ctx.stroke();

          // High-contrast dark navy casing (makes electric blue/crimson pop in bright daylight & dark night)
          ctx.strokeStyle = mapPalette.routeCasing;
          ctx.lineWidth = Math.max(isLiveActiveRace ? 8.2 : 7.2, 62 * pxPerMeter);
          ctx.stroke();

          // Bold primary electric-sky / crimson GPS ribbon
          ctx.strokeStyle = routeAccent;
          ctx.lineWidth = Math.max(isLiveActiveRace ? 5.6 : 4.8, 44 * pxPerMeter);
          ctx.stroke();

          // Inner luminous core highlight
          ctx.strokeStyle = isBossRoute ? '#FCA5A5' : mapPalette.routeCore;
          ctx.lineWidth = Math.max(1.5, 13 * pxPerMeter);
          ctx.stroke();
        }
        ctx.restore();

        // Subtle braking-zone highlights strictly along the active previewed route
        if (showBrakingZones) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const corner of primaryAnalysis.corners) {
            if (corner.brakingSegment.length < 2) continue;
            if (!tracePolyline(corner.brakingSegment, false)) continue;
            ctx.strokeStyle = mapPalette.brakingGlow;
            ctx.lineWidth = Math.max(9.5, 86 * pxPerMeter);
            ctx.stroke();
            ctx.strokeStyle = mapPalette.brakingStroke;
            ctx.lineWidth = Math.max(3.8, 34 * pxPerMeter);
            ctx.setLineDash([6, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }

        // Animated forward-flowing directional arrows marching along the exact race polyline
        ctx.save();
        const routeZoom =
          cameraView === 'nav3d'
            ? Math.max(2.5, camZoom * 2.25)
            : cameraView === 'street'
              ? Math.max(2.1, camZoom)
              : camZoom;
        const stepWorldM = Math.max(110, Math.min(280, 175 / Math.max(0.55, routeZoom * 0.72)));
        const flowShiftM = (now * 0.085) % stepWorldM;
        let accM = 0;
        let nextArrowM = flowShiftM;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 1) continue;
          const ux = dx / segLen;
          const uz = dz / segLen;
          while (nextArrowM <= accM + segLen) {
            const frac = (nextArrowM - accM) / segLen;
            const wx = a.x + dx * frac;
            const wz = a.z + dz * frac;
            const p0 = screenOf(wx, wz);
            if (p0.visible && p0.sx >= -20 && p0.sx <= w + 20 && p0.sy >= -20 && p0.sy <= h + 20) {
              const p1 = screenOf(wx + ux * 55, wz + uz * 55);
              if (p1.visible) {
                const sAng = Math.atan2(p1.sy - p0.sy, p1.sx - p0.sx);
                const sz = Math.max(4.8, Math.min(8.2, 6.2 * p0.scale));
                ctx.save();
                ctx.translate(p0.sx, p0.sy);
                ctx.rotate(sAng);
                ctx.beginPath();
                ctx.moveTo(sz * 0.85, 0);
                ctx.lineTo(-sz * 0.58, -sz * 0.68);
                ctx.lineTo(-sz * 0.12, 0);
                ctx.lineTo(-sz * 0.58, sz * 0.68);
                ctx.closePath();
                ctx.fillStyle = '#FFFFFF';
                ctx.fill();
                ctx.strokeStyle = routeAccent;
                ctx.lineWidth = 1.25;
                ctx.stroke();
                ctx.restore();
              }
            }
            nextArrowM += stepWorldM;
          }
          accM += segLen;
        }
        ctx.restore();
      }

      // Live custom-trace draft polyline when Trace Route mode is enabled (road-following Dijkstra on Fairhaven!)
      if (traceMode && tracePoints.length > 0) {
        const draftPts =
          tracedRoadRoute && tracedRoadRoute.routePoints.length >= 2
            ? tracedRoadRoute.routePoints
            : tracePoints;
        const closeDraft =
          !(tracedRoadRoute && tracedRoadRoute.routePoints.length >= 2) &&
          traceLoop &&
          tracePoints.length >= 3;
        ctx.save();
        if (tracePolyline(draftPts, closeDraft)) {
          ctx.strokeStyle = 'rgba(255, 0, 127, 0.34)';
          ctx.lineWidth = Math.max(9.5, 86 * pxPerMeter);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          ctx.strokeStyle = '#ff007f';
          ctx.lineWidth = Math.max(4.4, 42 * pxPerMeter);
          ctx.setLineDash([8, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Atmospheric horizon haze at the top of viewport in 45° 2.5D modes (Day sky / Golden Hour / Night navy)
      if (isTilted25D) {
        const hazeH = Math.min(135, h * 0.25);
        const haze = ctx.createLinearGradient(0, 0, 0, hazeH);
        haze.addColorStop(0, mapPalette.horizonTop);
        haze.addColorStop(0.45, mapPalette.horizonMid);
        haze.addColorStop(1, mapPalette.horizonBottom);
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, w, hazeH);
      }

      // ────────────────────────────────────────────────────────────────────────
      // LAYER 5: STRICT-PRIORITY COLLISION-FREE MARKER LAYOUT & TYPOGRAPHY
      // Priority: 1. START & FINISH -> 2. Checkpoints -> 3. Corner Badges -> 4. POIs -> 5. Street Labels & Rival Tags
      // ────────────────────────────────────────────────────────────────────────
      const pCarScreen = screenOf(playerX, playerZ);
      const routeLayout = computeRouteMarkerLayout({
        analysis: primaryAnalysis,
        project: screenOf,
        viewport: { w, h },
        showCheckpoints,
        showCornerMarkers,
        playerScreen: pCarScreen.visible ? { sx: pCarScreen.sx, sy: pCarScreen.sy } : null,
      });
      const placedBoxes: ScreenBox[] = routeLayout.registry.boxes;
      const effectiveZoom =
        cameraView === 'nav3d'
          ? Math.max(2.5, camZoom * 2.25)
          : cameraView === 'street'
            ? Math.max(2.1, camZoom)
            : camZoom;

      if (!customTrack) {
        // Reserve non-overlapping POI icon footprints ONLY where they don't collide with START/FINISH/Checkpoints/Corners
        const reservePoiIfClear = (wx: number, wz: number, half: number) => {
          const sp = screenOf(wx, wz);
          if (!sp.visible || sp.sx < -24 || sp.sx > w + 24 || sp.sy < -24 || sp.sy > h + 24) return;
          const b = makeCenteredBox(sp.sx, sp.sy, half, half);
          if (routeLayout.registry.canPlace(b, 1)) {
            routeLayout.registry.reserve(b);
          }
        };
        for (const sh of safehousePlaces) reservePoiIfClear(sh.x, sh.z, 13);
        for (const hs of hidingShedPlaces) reservePoiIfClear(hs.x, hs.z, 10);
        for (const sh of shops) reservePoiIfClear(sh.x, sh.z, 10);
        for (const slm of cartography.specialLandmarks) {
          if (slm.kind === 'safehouse' || slm.kind === 'dealership') continue;
          reservePoiIfClear(slm.x, slm.z, 11);
        }
        reservePoiIfClear(RAILWAY_STATION_POS.x, RAILWAY_STATION_POS.z, 10);

        // 5A. Traffic Signal Junction Indicators (clean & uncluttered; show when zoomed past overview)
        if (showSignals && effectiveZoom >= 1.45) {
          for (const node of ROCKPORT_NODES) {
            if (!node.hasTrafficSignal || node.isEscapeBridge) continue;
            const { sx, sy, visible } = screenOf(node.x, node.z);
            if (!visible || sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
            ctx.save();
            ctx.translate(sx, sy);
            if (effectiveZoom >= 2.1) {
              ctx.fillStyle = '#090D16';
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
              ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.roundRect(-3.2, -7.2, 6.4, 14.4, 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#E62E2D';
              ctx.beginPath();
              ctx.arc(0, -4.1, 1.45, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#F59E0B';
              ctx.beginPath();
              ctx.arc(0, 0, 1.45, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#10B981';
              ctx.beginPath();
              ctx.arc(0, 4.1, 1.45, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
              ctx.fillStyle = '#090D16';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
              ctx.fillStyle = '#10B981';
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // 5B. Authentic Highway Route Shields (I-95, HWY 1, HWY 99) — crisp at EVERY zoom level!
        for (const sh of cartography.highwayShields) {
          const sp = screenOf(sh.x, sh.z);
          if (!sp.visible || sp.sx < 26 || sp.sx > w - 26 || sp.sy < 26 || sp.sy > h - 26) continue;
          drawHighwayShield(sp.sx, sp.sy, sh.code, sh.variant, placedBoxes);
        }

        // 5C. Major District Labels & Water Label (prominent at Overview Zoom, gracefully fading as street details emerge)
        const districtAlpha = Math.max(0, Math.min(1, 1 - (effectiveZoom - 1.45) / 0.85));
        if (districtAlpha > 0.06) {
          const districtLabels: Array<{ name: string; sub: string; u: number; v: number; isWater?: boolean }> = [
            { name: 'HILLSIDE', sub: 'SWITCHBACKS & OBSERVATORY', u: 0.25, v: 0.21 },
            { name: 'COASTAL HWY', sub: 'CANYON & BAY CLIFFS', u: 0.74, v: 0.22 },
            { name: 'DOWNTOWN', sub: 'FINANCIAL HIGH-RISES', u: 0.27, v: 0.76 },
            { name: 'FREIGHT DOCKS', sub: 'CONTAINER YARD', u: 0.78, v: 0.72 },
            { name: 'FAIRHAVEN BAY', sub: 'HARBOR CHANNEL', u: 0.94, v: 0.44, isWater: true },
          ];
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const dl of districtLabels) {
            const wp = uvToWorld(dl.u, dl.v);
            const sp = screenOf(wp.x, wp.z);
            if (!sp.visible || sp.sx < 40 || sp.sx > w - 40 || sp.sy < 28 || sp.sy > h - 28) continue;

            ctx.font = dl.isWater
              ? 'italic 700 10.5px ui-sans-serif, system-ui, sans-serif'
              : '800 12px ui-sans-serif, system-ui, sans-serif';
            const tw = Math.max(ctx.measureText(dl.name).width, 76);
            const box: ScreenBox = {
              x0: sp.sx - tw * 0.5 - 6,
              y0: sp.sy - 10,
              x1: sp.sx + tw * 0.5 + 6,
              y1: sp.sy + 20,
            };
            if (!canPlaceBox(placedBoxes, box)) continue;
            placedBoxes.push(box);

            ctx.globalAlpha = districtAlpha;
            ctx.lineWidth = 3.4;
            ctx.strokeStyle = mapPalette.labelHalo;
            ctx.strokeText(dl.name, sp.sx, sp.sy);
            ctx.fillStyle = dl.isWater ? mapPalette.waterLabelText : mapPalette.districtText;
            ctx.fillText(dl.name, sp.sx, sp.sy);

            if (!dl.isWater) {
              ctx.font = '600 8px ui-monospace, SFMono-Regular, monospace';
              ctx.strokeText(dl.sub, sp.sx, sp.sy + 13);
              ctx.fillStyle = mapPalette.districtSubText;
              ctx.fillText(dl.sub, sp.sx, sp.sy + 13);
            }
          }
          ctx.restore();
        }

        // 5D. Smart Zoom-LOD Collision-Free Street, Highway, Bridge & Tunnel Typography (adapts to Day / Sunset / Night!)
        // - Overview (effectiveZoom < 1.32): Hide minor streets completely; only show selected street if any.
        // - Mid Zoom (1.32..1.90): Smoothly fade in major Highways, Bridges & Tunnels.
        // - Street / Nav Zoom (>= 1.90): Smoothly fade in individual street names with strict bounding-box collision checks.
        if (showStreetNames) {
          const majorAlpha = Math.max(0, Math.min(1, (effectiveZoom - 1.28) / 0.36));
          const minorAlpha = Math.max(0, Math.min(1, (effectiveZoom - 1.85) / 0.40));
          const labeledNames = new Set<string>();

          const candidates = EDGE_POLYLINES.map((edge) => {
            const pFirst = edge.points[0];
            const pLast = edge.points[edge.points.length - 1];
            const span = Math.hypot(pLast.x - pFirst.x, pLast.z - pFirst.z);
            const isSel = selectedStreetName === edge.streetName;
            const isMajor = edge.isHighway || edge.isBridge || !!edge.isTunnel;
            const priority =
              (isSel ? 12000 : 0) +
              (edge.isBridge ? 2600 : 0) +
              (edge.isTunnel ? 2400 : 0) +
              (edge.isHighway ? 1600 : 0) +
              span;
            return { edge, priority, isSel, isMajor };
          }).sort((a, b) => b.priority - a.priority);

          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const fontSize = effectiveZoom >= 2.3 ? 10 : effectiveZoom >= 1.6 ? 9.2 : 8.6;

          for (const { edge, isSel, isMajor } of candidates) {
            if (edge.points.length < 2) continue;
            const alpha = isSel ? 1 : isMajor ? majorAlpha : minorAlpha;
            if (alpha <= 0.05) continue;

            if (effectiveZoom < 2.35 && labeledNames.has(edge.streetName) && !isSel) continue;

            const mid = Math.floor(edge.points.length / 2);
            const pm = edge.points[mid];
            const pPrev = edge.points[Math.max(0, mid - 1)];
            const pNext = edge.points[Math.min(edge.points.length - 1, mid + 1)];
            const sMid = screenOf(pm.x, pm.z);
            if (!sMid.visible) continue;
            const topMargin = isTilted25D ? 56 : 24;
            if (sMid.sx < 28 || sMid.sx > w - 28 || sMid.sy < topMargin || sMid.sy > h - 24) continue;

            const sStart = screenOf(edge.points[0].x, edge.points[0].z);
            const sEnd = screenOf(
              edge.points[edge.points.length - 1].x,
              edge.points[edge.points.length - 1].z,
            );
            const screenLen = Math.hypot(sEnd.sx - sStart.sx, sEnd.sy - sStart.sy);
            if (!isSel && screenLen < (effectiveZoom >= 2.1 ? 38 : 54)) continue;

            const s0 = screenOf(pPrev.x, pPrev.z);
            const s1 = screenOf(pNext.x, pNext.z);
            if (!s0.visible || !s1.visible) continue;
            let ang = Math.atan2(s1.sy - s0.sy, s1.sx - s0.sx);
            if (ang > Math.PI * 0.5) ang -= Math.PI;
            if (ang < -Math.PI * 0.5) ang += Math.PI;

            const labelText = edge.streetName;
            ctx.font = `${isSel ? '800' : '700'} ${isSel ? fontSize + 1.2 : fontSize}px ui-sans-serif, system-ui, sans-serif`;
            const tw = ctx.measureText(labelText).width;
            const padX = 7;
            const padY = 5;
            const absC = Math.abs(Math.cos(ang));
            const absS = Math.abs(Math.sin(ang));
            const halfW = (tw * absC + fontSize * absS) * 0.5 + padX;
            const halfH = (tw * absS + fontSize * absC) * 0.5 + padY;
            const box: ScreenBox = {
              x0: sMid.sx - halfW,
              y0: sMid.sy - halfH,
              x1: sMid.sx + halfW,
              y1: sMid.sy + halfH,
            };

            if (!isSel && !canPlaceBox(placedBoxes, box)) continue;
            placedBoxes.push(box);
            labeledNames.add(edge.streetName);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(sMid.sx, sMid.sy);
            ctx.rotate(ang);
            ctx.translate(0, -8);

            if (isSel) {
              ctx.fillStyle = 'rgba(11, 15, 24, 0.95)';
              ctx.strokeStyle = '#F59E0B';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.roundRect(-tw * 0.5 - 6, -fontSize * 0.72, tw + 12, fontSize * 1.45, 4);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#FEF3C7';
              ctx.fillText(labelText, 0, 0.5);
            } else {
              ctx.lineWidth = 3.5;
              ctx.strokeStyle = mapPalette.labelHalo;
              ctx.strokeText(labelText, 0, 0);
              ctx.fillStyle = edge.isTunnel
                ? mapPalette.tunnelLabelText
                : edge.isBridge
                  ? mapPalette.bridgeLabelText
                  : edge.isHighway
                    ? mapPalette.highwayLabelText
                    : mapPalette.streetLabelText;
              ctx.fillText(labelText, 0, 0);
            }
            ctx.restore();
          }
          ctx.restore();
        }

        // 5E. Grand Central Railway Station, Fairhaven PD Precinct, Fairhaven General Hospital & Live Moving Trains
        {
          // Distinct civic POI badges for Station, Police Precinct & General Hospital
          for (const slm of cartography.specialLandmarks) {
            if (slm.kind === 'safehouse' || slm.kind === 'dealership') continue;
            const { sx, sy, visible } = screenOf(slm.x, slm.z);
            if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
            const isSel = selectedPlace?.id === slm.id;

            ctx.save();
            ctx.translate(sx, sy);
            ctx.fillStyle =
              slm.kind === 'station'
                ? '#F59E0B'
                : slm.kind === 'police'
                  ? '#1D4ED8'
                  : '#DC2626';
            ctx.strokeStyle = isSel ? '#FFFFFF' : mapPalette.pinBg;
            ctx.lineWidth = isSel ? 2.4 : 1.8;
            ctx.beginPath();
            ctx.roundRect(-8, -8, 16, 16, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (slm.kind === 'hospital') {
              // Crisp white medical cross
              ctx.fillRect(-1.6, -4.8, 3.2, 9.6);
              ctx.fillRect(-4.8, -1.6, 9.6, 3.2);
            } else {
              ctx.font = '900 7.5px ui-sans-serif, system-ui, sans-serif';
              ctx.fillText(slm.shortCode, 0, 0.5);
            }

            if (effectiveZoom >= 1.38 || isSel) {
              ctx.font = '800 9px ui-sans-serif, system-ui, sans-serif';
              const tw = ctx.measureText(slm.name).width;
              const lblBox: ScreenBox = {
                x0: sx - tw * 0.5 - 4,
                y0: sy - 23,
                x1: sx + tw * 0.5 + 4,
                y1: sy - 9,
              };
              if (isSel || canPlaceBox(placedBoxes, lblBox)) {
                placedBoxes.push(lblBox);
                ctx.lineWidth = 3.2;
                ctx.strokeStyle = mapPalette.labelHalo;
                ctx.strokeText(slm.name, 0, -15);
                ctx.fillStyle = mapPalette.landmarkLabelText;
                ctx.fillText(slm.name, 0, -15);
              }
            }
            ctx.restore();
          }

          const liveTrains = (hud?.minimap ?? []).filter((e) => e.kind === 'train');
          for (const tr of liveTrains) {
            const { sx: tx, sy: ty, visible: tv } = screenOf(tr.x, tr.z);
            if (!tv || tx < -18 || tx > w + 18 || ty < -18 || ty > h + 18) continue;
            ctx.save();
            ctx.translate(tx, ty);
            const rotOff = cameraView === 'nav3d' ? -st.camHeadingRad - Math.PI * 0.5 : 0;
            ctx.rotate(tr.heading + rotOff);
            ctx.fillStyle = '#F59E0B';
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 1.2;
            ctx.fillRect(-3.0, -8.5, 6.0, 17);
            ctx.strokeRect(-3.0, -8.5, 6.0, 17);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(-1.8, 5.2, 3.6, 2.2);
            ctx.restore();
          }
        }

        // 5F. Landmarks (clean pins; labels fade in smoothly at zoomed LOD with collision avoidance)
        for (const lm of landmarkPlaces) {
          if (lm.id === 'fairhaven_pd_precinct' || lm.id === 'fairhaven_general_hospital') continue;
          const { sx, sy, visible } = screenOf(lm.x, lm.z);
          if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === lm.id;
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, isSel ? 6.5 : 4.4, 0, Math.PI * 2);
          ctx.fillStyle = mapPalette.pinBg;
          ctx.strokeStyle = isSel ? '#2563EB' : lm.color;
          ctx.lineWidth = isSel ? 2.4 : 1.7;
          ctx.fill();
          ctx.stroke();

          if (effectiveZoom >= 1.65 || isSel) {
            ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
            const tw = ctx.measureText(lm.name).width;
            const box: ScreenBox = {
              x0: sx - tw * 0.5 - 4,
              y0: sy - 19,
              x1: sx + tw * 0.5 + 4,
              y1: sy - 6,
            };
            if (isSel || canPlaceBox(placedBoxes, box)) {
              placedBoxes.push(box);
              ctx.lineWidth = 3.2;
              ctx.strokeStyle = mapPalette.labelHalo;
              ctx.textAlign = 'center';
              ctx.strokeText(lm.name, sx, sy - 11);
              ctx.fillStyle = mapPalette.landmarkLabelText;
              ctx.fillText(lm.name, sx, sy - 11);
            }
          }
          ctx.restore();
        }

        // Helper: ensure lower-priority POI icons never overlap START, FINISH, checkpoints, or turn badges
        const overlapsRouteMarker = (sx: number, sy: number, r: number, pad = 4): boolean => {
          const ext = r + pad;
          const b: ScreenBox = { x0: sx - ext, y0: sy - ext, x1: sx + ext, y1: sy + ext };
          for (let i = 0; i < routeLayout.allRouteBoxes.length; i++) {
            if (boxesOverlap(b, routeLayout.allRouteBoxes[i].box)) return true;
          }
          return false;
        };

        // 5G-0. Fairhaven Police Stations (Distinct Blue/White Police Shield Pins · FAIRHAVEN PD)
        for (const pd of policeStationPlaces) {
          const { sx, sy, visible } = screenOf(pd.x, pd.z);
          if (!visible || sx < -32 || sx > w + 32 || sy < -32 || sy > h + 32) continue;
          const isSel = selectedPlace?.id === pd.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 12, 3)) continue;

          ctx.save();
          ctx.translate(sx, sy);

          // Crisp Police Shield Emblem
          const sc = isSel ? 1.24 : 1.05;
          ctx.scale(sc, sc);
          ctx.shadowColor = 'rgba(37, 99, 235, 0.55)';
          ctx.shadowBlur = isSel ? 12 : 7;

          ctx.beginPath();
          ctx.moveTo(0, -11);
          ctx.lineTo(9.2, -7.2);
          ctx.lineTo(8.2, 2.2);
          ctx.quadraticCurveTo(6.4, 8.2, 0, 11.4);
          ctx.quadraticCurveTo(-6.4, 8.2, -8.2, 2.2);
          ctx.lineTo(-9.2, -7.2);
          ctx.closePath();
          ctx.fillStyle = isSel ? '#1D4ED8' : '#0B2354';
          ctx.fill();
          ctx.lineWidth = isSel ? 2.2 : 1.8;
          ctx.strokeStyle = '#E0F2FE';
          ctx.stroke();

          // Inner blue top chevron + PD text
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.moveTo(-6.2, -5.2);
          ctx.lineTo(0, -8.0);
          ctx.lineTo(6.2, -5.2);
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = '#38BDF8';
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 7.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PD', 0, 1.5);
          ctx.restore();

          // FAIRHAVEN PD Label
          const pdLabel = effectiveZoom >= 1.45 || isSel ? `FAIRHAVEN PD · ${pd.name.replace('Fairhaven ', '').toUpperCase()}` : 'FAIRHAVEN PD';
          ctx.save();
          ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
          const tw = ctx.measureText(pdLabel).width;
          const box: ScreenBox = {
            x0: sx - tw * 0.5 - 4,
            y0: sy + 13,
            x1: sx + tw * 0.5 + 4,
            y1: sy + 26,
          };
          if (isSel || canPlaceBox(placedBoxes, box)) {
            placedBoxes.push(box);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = mapPalette.labelHalo;
            ctx.strokeText(pdLabel, sx, sy + 14);
            ctx.fillStyle = '#60A5FA';
            ctx.fillText(pdLabel, sx, sy + 14);
          }
          ctx.restore();
        }

        // 5G-1. Safehouse Garages (Emerald #10B981 House / Garage Pins with SAFEHOUSE labels)
        const isLightMap = mapPalette.nightFactor < 0.55;
        for (const sh of safehousePlaces) {
          const { sx, sy, visible } = screenOf(sh.x, sh.z);
          if (!visible || sx < -28 || sx > w + 28 || sy < -28 || sy > h + 28) continue;
          const isSel = selectedPlace?.id === sh.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 11, 3)) continue;
          const accent = sh.unlocked ? '#10B981' : isLightMap ? '#0F766E' : '#34D399';
          ctx.save();
          ctx.translate(sx, sy);

          // Crisp circular map badge with drop shadow
          ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(0, 0, isSel ? 11.5 : 9.8, 0, Math.PI * 2);
          ctx.fillStyle = isLightMap ? '#062C22' : '#061A14';
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = isSel ? '#F4F5F7' : accent;
          ctx.lineWidth = isSel ? 2.4 : 2.0;
          ctx.stroke();

          // Crisp house / garage silhouette inside badge
          ctx.beginPath();
          ctx.moveTo(0, -5.8);
          ctx.lineTo(5.8, -0.6);
          ctx.lineTo(4.2, -0.6);
          ctx.lineTo(4.2, 5.0);
          ctx.lineTo(-4.2, 5.0);
          ctx.lineTo(-4.2, -0.6);
          ctx.lineTo(-5.8, -0.6);
          ctx.closePath();
          ctx.fillStyle = accent;
          ctx.fill();
          // Open garage bay cutout
          ctx.fillStyle = '#061A14';
          ctx.fillRect(-2.2, 1.0, 4.4, 4.0);

          // Subtle amber lock pip if undiscovered
          if (!sh.unlocked) {
            ctx.beginPath();
            ctx.arc(7.5, -7.2, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#F59E0B';
            ctx.fill();
            ctx.strokeStyle = '#0B0C0E';
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }

          const labelTxt = effectiveZoom >= 1.6 ? sh.name.replace(' Safehouse', '').toUpperCase() : 'SAFEHOUSE';
          ctx.font = '800 8.5px ui-sans-serif, system-ui, sans-serif';
          const tw = ctx.measureText(labelTxt).width;
          const lblBox: ScreenBox = {
            x0: sx - tw * 0.5 - 4,
            y0: sy + 11,
            x1: sx + tw * 0.5 + 4,
            y1: sy + 24,
          };
          if (isSel || canPlaceBox(placedBoxes, lblBox)) {
            placedBoxes.push(lblBox);
            ctx.lineWidth = 3.4;
            ctx.strokeStyle = mapPalette.labelHalo;
            ctx.textAlign = 'center';
            ctx.strokeText(labelTxt, 0, 19);
            ctx.fillStyle = isLightMap ? '#047857' : '#34D399';
            ctx.fillText(labelTxt, 0, 19);
          }
          ctx.restore();
        }

        // 5G-2. Tactical Covered Hiding Sheds / Cool-Down Bays (Amber/Cyan Shield-Roof Pins)
        const shedAccent =
          hud?.pursuit?.stage === 'cooldown' || hud?.pursuit?.stage === 'evade'
            ? '#06B6D4'
            : '#F59E0B';
        for (const hs of hidingShedPlaces) {
          const { sx, sy, visible } = screenOf(hs.x, hs.z);
          if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === hs.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 9, 3)) continue;
          ctx.save();
          ctx.translate(sx, sy);

          // Hex / shield-pill badge
          ctx.beginPath();
          ctx.roundRect(-7.5, -7.2, 15.0, 14.4, 4);
          ctx.fillStyle = isLightMap ? '#111827' : '#0B1018';
          ctx.fill();
          ctx.strokeStyle = isSel ? '#F4F5F7' : shedAccent;
          ctx.lineWidth = isSel ? 2.2 : 1.7;
          ctx.stroke();

          // Shield-roof carport glyph
          ctx.beginPath();
          ctx.moveTo(-4.8, -0.5);
          ctx.lineTo(0, -4.4);
          ctx.lineTo(4.8, -0.5);
          ctx.strokeStyle = shedAccent;
          ctx.lineWidth = 1.9;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.fillStyle = shedAccent;
          ctx.fillRect(-3.4, 0.4, 1.5, 3.8);
          ctx.fillRect(1.9, 0.4, 1.5, 3.8);

          if (isSel || effectiveZoom >= 1.55) {
            const labelTxt = effectiveZoom >= 2.2 ? hs.name.toUpperCase() : 'COOLDOWN SHED';
            ctx.font = '800 8px ui-monospace, SFMono-Regular, monospace';
            const tw = ctx.measureText(labelTxt).width;
            const lblBox: ScreenBox = {
              x0: sx - tw * 0.5 - 3,
              y0: sy + 9,
              x1: sx + tw * 0.5 + 3,
              y1: sy + 21,
            };
            if (isSel || canPlaceBox(placedBoxes, lblBox)) {
              placedBoxes.push(lblBox);
              ctx.lineWidth = 3.0;
              ctx.strokeStyle = mapPalette.labelHalo;
              ctx.textAlign = 'center';
              ctx.strokeText(labelTxt, 0, 16);
              ctx.fillStyle = isLightMap ? '#B45309' : shedAccent;
              ctx.fillText(labelTxt, 0, 16);
            }
          }
          ctx.restore();
        }

        // 5G-3. Shops (crisp themed POI squares; collision-checked labels)
        for (const sh of shops) {
          const { sx, sy, visible } = screenOf(sh.x, sh.z);
          if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === sh.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 8, 3)) continue;
          const shopAccent = isLightMap
            ? sh.id === 'dealership'
              ? '#059669'
              : sh.id === 'performance'
                ? '#DB2777'
                : '#9333EA'
            : sh.color;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = mapPalette.pinBg;
          ctx.strokeStyle = isSel ? '#2563EB' : shopAccent;
          ctx.lineWidth = isSel ? 2.4 : 1.9;
          ctx.beginPath();
          ctx.roundRect(-6.8, -6.8, 13.6, 13.6, 3.5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = shopAccent;
          ctx.beginPath();
          ctx.arc(0, 0, 2.9, 0, Math.PI * 2);
          ctx.fill();

          const shortName = sh.name.replace('Fairhaven ', '');
          ctx.font = '800 9px ui-sans-serif, system-ui, sans-serif';
          const tw = ctx.measureText(shortName).width;
          const lblBox: ScreenBox = {
            x0: sx - tw * 0.5 - 4,
            y0: sy + 9,
            x1: sx + tw * 0.5 + 4,
            y1: sy + 22,
          };
          if (isSel || canPlaceBox(placedBoxes, lblBox)) {
            placedBoxes.push(lblBox);
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = mapPalette.labelHalo;
            ctx.textAlign = 'center';
            ctx.strokeText(shortName, 0, 16);
            ctx.fillStyle = shopAccent;
            ctx.fillText(shortName, 0, 16);
          }
          ctx.restore();
        }

        // 5H. Old Broken Bridge pin
        {
          const { sx, sy, visible } = screenOf(brokenBridgePlace.x, brokenBridgePlace.z);
          if (visible && sx >= -24 && sx <= w + 24 && sy >= -24 && sy <= h + 24) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = mapPalette.pinBg;
            ctx.strokeStyle = '#E62E2D';
            ctx.lineWidth = 1.9;
            ctx.fill();
            ctx.stroke();
            if (effectiveZoom >= 1.5 || selectedPlace?.id === brokenBridgePlace.id) {
              const box: ScreenBox = { x0: sx - 32, y0: sy - 19, x1: sx + 32, y1: sy - 7 };
              if (canPlaceBox(placedBoxes, box)) {
                placedBoxes.push(box);
                ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
                ctx.lineWidth = 3;
                ctx.strokeStyle = mapPalette.labelHalo;
                ctx.textAlign = 'center';
                ctx.strokeText('OLD BRIDGE', sx, sy - 11);
                ctx.fillStyle = isLightMap ? '#B91C1C' : '#FCA5A5';
                ctx.fillText('OLD BRIDGE', sx, sy - 11);
              }
            }
            ctx.restore();
          }
        }

        // 5I. Fairhaven Speed Traps (Crimson Radar Diamonds)
        for (const stPlace of speedTrapPlaces) {
          const { sx, sy, visible } = screenOf(stPlace.x, stPlace.z);
          if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSel = selectedPlace?.id === stPlace.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 7, 3)) continue;
          const cleared = (career.speedTrapsCleared ?? []).includes(stPlace.id);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = mapPalette.pinBg;
          ctx.strokeStyle = isSel ? '#2563EB' : cleared ? '#10B981' : '#E62E2D';
          ctx.lineWidth = isSel ? 2.2 : 1.7;
          const r = isSel ? 6.0 : 4.6;
          ctx.fillRect(-r, -r, r * 2, r * 2);
          ctx.strokeRect(-r, -r, r * 2, r * 2);
          ctx.fillStyle = cleared ? '#10B981' : '#E62E2D';
          ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
          ctx.restore();
          if (effectiveZoom >= 1.85 || isSel) {
            ctx.save();
            ctx.font = '700 8.5px ui-sans-serif, system-ui, sans-serif';
            const tw = ctx.measureText(stPlace.name).width;
            const box: ScreenBox = {
              x0: sx - tw * 0.5 - 4,
              y0: sy - 20,
              x1: sx + tw * 0.5 + 4,
              y1: sy - 7,
            };
            if (isSel || canPlaceBox(placedBoxes, box)) {
              placedBoxes.push(box);
              ctx.lineWidth = 3;
              ctx.strokeStyle = mapPalette.labelHalo;
              ctx.textAlign = 'center';
              ctx.strokeText(stPlace.name, sx, sy - 12);
              ctx.fillStyle = cleared
                ? isLightMap ? '#047857' : '#6EE7B7'
                : isLightMap ? '#B91C1C' : '#FCA5A5';
              ctx.fillText(stPlace.name, sx, sy - 12);
            }
            ctx.restore();
          }
        }

        // 5J. Fairhaven Drift Zones (Amber Dashed Rings)
        for (const dz of driftZonePlaces) {
          const { sx, sy, visible } = screenOf(dz.x, dz.z);
          if (!visible || sx < -28 || sx > w + 28 || sy < -28 || sy > h + 28) continue;
          const isSel = selectedPlace?.id === dz.id;
          if (!isSel && overlapsRouteMarker(sx, sy, 8, 3)) continue;
          const cleared = (career.driftZonesCleared ?? []).includes(dz.id);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.beginPath();
          ctx.arc(0, 0, isSel ? 8.5 : 6.4, 0, Math.PI * 2);
          ctx.fillStyle = cleared ? 'rgba(16, 185, 129, 0.22)' : 'rgba(245, 158, 11, 0.22)';
          ctx.fill();
          ctx.strokeStyle = isSel ? '#2563EB' : cleared ? '#059669' : '#D97706';
          ctx.lineWidth = isSel ? 2.1 : 1.6;
          ctx.setLineDash([3.2, 2.4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
          ctx.fillStyle = cleared ? '#059669' : '#D97706';
          ctx.fill();
          ctx.restore();
          if (effectiveZoom >= 1.8 || isSel) {
            ctx.save();
            ctx.font = '700 8.5px ui-sans-serif, system-ui, sans-serif';
            const tw = ctx.measureText(dz.name).width;
            const box: ScreenBox = {
              x0: sx - tw * 0.5 - 4,
              y0: sy - 21,
              x1: sx + tw * 0.5 + 4,
              y1: sy - 8,
            };
            if (isSel || canPlaceBox(placedBoxes, box)) {
              placedBoxes.push(box);
              ctx.lineWidth = 3;
              ctx.strokeStyle = mapPalette.labelHalo;
              ctx.textAlign = 'center';
              ctx.strokeText(dz.name, sx, sy - 13);
              ctx.fillStyle = cleared
                ? isLightMap ? '#047857' : '#6EE7B7'
                : isLightMap ? '#B45309' : '#FCD34D';
              ctx.fillText(dz.name, sx, sy - 13);
            }
            ctx.restore();
          }
        }

        // 5K. Available Race Event Start Pins
        for (const ev of availableEvents) {
          const startPt = (ev.routePoints ?? ev.waypoints)[0];
          if (!startPt) continue;
          const { sx, sy, visible } = screenOf(startPt.x, startPt.z);
          if (!visible || sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
          const isSelected = selectedEvent?.id === ev.id;
          if (!isSelected && overlapsRouteMarker(sx, sy, 8, 3)) continue;
          const isDone = career.completedEventIds.includes(ev.id);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.beginPath();
          ctx.arc(0, 0, isSelected ? 8.5 : 6.0, 0, Math.PI * 2);
          ctx.fillStyle = isSelected ? mapPalette.routeColor : isDone ? '#10B981' : '#F59E0B';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.9;
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSelected ? '#FFFFFF' : '#0F172A';
          ctx.font = '900 8px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isDone ? '✓' : '⚑', 0, 0.5);
          ctx.restore();
        }

        // 5K-2. Active Blacklist Boss Showdown Gate Marker
        if (activeBossRival && activeBossEvent && activeBossProg) {
          const bossStart = (activeBossEvent.routePoints ?? activeBossEvent.waypoints)[0];
          if (bossStart) {
            const { sx, sy, visible } = screenOf(bossStart.x, bossStart.z);
            if (visible && sx >= -36 && sx <= w + 36 && sy >= -36 && sy <= h + 36) {
              const ready = activeBossProg.canChallenge;
              const isSelected = selectedEvent?.id === activeBossEvent.id;
              const pulse = 15 + Math.sin(now * 0.006) * 3.5;

              const diamondBlocked = overlapsRouteMarker(sx, sy, 12, 3);
              if (!diamondBlocked) {
                ctx.save();
                ctx.translate(sx, sy);

                // Outer crimson radar pulse ring
                ctx.beginPath();
                ctx.arc(0, 0, ready ? pulse : 13.5, 0, Math.PI * 2);
                ctx.fillStyle = ready
                  ? 'rgba(230, 46, 45, 0.24)'
                  : 'rgba(230, 46, 45, 0.12)';
                ctx.fill();
                ctx.strokeStyle = ready ? '#E62E2D' : 'rgba(230, 46, 45, 0.65)';
                ctx.lineWidth = isSelected ? 2.4 : 1.6;
                if (!ready) ctx.setLineDash([4, 3]);
                ctx.stroke();
                ctx.setLineDash([]);

                // Crimson Boss Gate Diamond
                ctx.save();
                ctx.rotate(Math.PI / 4);
                const size = isSelected ? 10 : 8.6;
                ctx.fillStyle = ready ? '#E62E2D' : '#1A1116';
                ctx.strokeStyle = ready ? '#F59E0B' : '#E62E2D';
                ctx.lineWidth = 2;
                ctx.fillRect(-size, -size, size * 2, size * 2);
                ctx.strokeRect(-size, -size, size * 2, size * 2);
                ctx.restore();

                // Rank inside diamond
                ctx.fillStyle = '#FFFFFF';
                ctx.font = '900 8.5px ui-monospace, SFMono-Regular, monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`#${activeBossRival.rank}`, 0, 0.5);
                ctx.restore();
              }

              // Floating Rival / Boss Gate Callout Pill (collision-checked with generous pad so it NEVER touches START/FINISH/Checkpoints/Turns!)
              const tagText = ready
                ? `#${String(activeBossRival.rank).padStart(2, '0')} ${activeBossRival.name.toUpperCase()} · READY`
                : `#${String(activeBossRival.rank).padStart(2, '0')} ${activeBossRival.name.toUpperCase()}`;
              ctx.save();
              ctx.font = '800 8.5px ui-sans-serif, system-ui, sans-serif';
              const tw = ctx.measureText(tagText).width;
              ctx.restore();
              const bw = tw + 14;
              const bh = 16;
              const placedTag = routeLayout.registry.tryPlaceWithNormalNudge(
                sx,
                sy - 30,
                bw * 0.5 + 3,
                bh * 0.5 + 3,
                0,
                -1,
                { w, h },
                [0, 20, -64, 40, -84],
                5,
                false,
              );
              if (placedTag) {
                ctx.save();
                ctx.fillStyle = ready ? 'rgba(28, 7, 10, 0.94)' : 'rgba(13, 17, 25, 0.92)';
                ctx.strokeStyle = ready ? '#E62E2D' : 'rgba(230, 46, 45, 0.65)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.roundRect(placedTag.sx - bw * 0.5, placedTag.sy - bh * 0.5, bw, bh, 3);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = ready ? '#FEF2F2' : '#FCA5A5';
                ctx.font = '800 8.5px ui-sans-serif, system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(tagText, placedTag.sx, placedTag.sy + 0.5);
                ctx.restore();
              }
            }
          }
        }

        // 5L. Live Police Cruisers & Traffic Incidents
        const liveCops = (hud?.minimap ?? []).filter(
          (e) => e.kind === 'cop' || e.kind === 'rhino',
        );
        for (const cop of liveCops) {
          const { sx, sy, visible } = screenOf(cop.x, cop.z);
          if (!visible || sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = Math.floor(now / 180) % 2 === 0 ? '#E62E2D' : '#2563EB';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.4;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        for (const acc of liveAccidents) {
          const { sx, sy, visible } = screenOf(acc.x, acc.z);
          if (!visible || sx < -18 || sx > w + 18 || sy < -18 || sy > h + 18) continue;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.beginPath();
          ctx.moveTo(0, -6.5);
          ctx.lineTo(6.5, 5.5);
          ctx.lineTo(-6.5, 5.5);
          ctx.closePath();
          ctx.fillStyle = '#F59E0B';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.3;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5M. Active Route Telemetry: Collision-Free Checkpoints (1..N), Corner Badges (HP/S/90°) & START / FINISH Badges
      if (primaryAnalysis) {
        for (const placedCp of routeLayout.checkpoints) {
          ctx.save();
          if (placedCp.nudged) {
            // Subtle leader tick linking nudged badge back to its exact road anchor
            ctx.beginPath();
            ctx.moveTo(placedCp.anchorSx, placedCp.anchorSy);
            ctx.lineTo(placedCp.sx, placedCp.sy);
            ctx.strokeStyle = 'rgba(56, 242, 255, 0.55)';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(placedCp.anchorSx, placedCp.anchorSy, 2.3, 0, Math.PI * 2);
            ctx.fillStyle = mapPalette.routeColor;
            ctx.fill();
          }
          ctx.translate(placedCp.sx, placedCp.sy);
          ctx.beginPath();
          ctx.arc(0, 0, 8.8, 0, Math.PI * 2);
          ctx.fillStyle = '#0B1324';
          ctx.strokeStyle = mapPalette.routeColor;
          ctx.lineWidth = 2.0;
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(placedCp.cp.index), 0, 0.5);
          ctx.restore();
        }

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
            ctx.beginPath();
            ctx.arc(placedCorner.anchorSx, placedCorner.anchorSy, 2.1, 0, Math.PI * 2);
            ctx.fillStyle = placedCorner.corner.kind === 'hairpin' ? '#E62E2D' : '#F59E0B';
            ctx.fill();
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

        if (routeLayout.startBadge) {
          drawRouteGateBadge(
            routeLayout.startBadge.sx,
            routeLayout.startBadge.sy,
            'START',
            'start',
          );
        }
        if (routeLayout.finishBadge) {
          drawRouteGateBadge(
            routeLayout.finishBadge.sx,
            routeLayout.finishBadge.sy,
            'FINISH',
            'finish',
          );
        }
      }

      // Active GPS Target Pin (in Fairhaven Free Roam)
      if (!customTrack && hud?.gpsTarget && !hud.race) {
        const { sx, sy, visible } = screenOf(hud.gpsTarget.x, hud.gpsTarget.z);
        if (visible) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = mapPalette.routeGlow;
          ctx.strokeStyle = mapPalette.routeColor;
          ctx.lineWidth = 2.2;
          ctx.fill();
          ctx.stroke();
          ctx.font = '800 9.5px ui-sans-serif, system-ui, sans-serif';
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = mapPalette.labelHalo;
          ctx.textAlign = 'center';
          const gpsLabel = `GPS · ${hud.gpsTarget.label.toUpperCase()}`;
          ctx.strokeText(gpsLabel, sx, sy - 15);
          ctx.fillStyle = mapPalette.routeColor;
          ctx.fillText(gpsLabel, sx, sy - 15);
          ctx.restore();
        }
      }

      // Traced custom waypoint markers
      if (traceMode && tracePoints.length > 0) {
        tracePoints.forEach((tp, idx) => {
          const { sx, sy, visible } = screenOf(tp.x, tp.z);
          if (!visible) return;
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
          ctx.fillStyle = idx === 0 ? '#10B981' : '#E62E2D';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.8;
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), sx, sy + 0.5);
          ctx.restore();
        });
      }

      // Animated Route Preview Marker
      if (previewPos && navFollowTarget === 'route' && !traceMode) {
        const p0 = screenOf(previewPos.x, previewPos.z);
        if (p0.visible) {
          const p1 = screenOf(
            previewPos.x + Math.cos(previewPos.headingRad) * 65,
            previewPos.z + Math.sin(previewPos.headingRad) * 65,
          );
          const sAng = p1.visible
            ? Math.atan2(p1.sy - p0.sy, p1.sx - p0.sx) + Math.PI * 0.5
            : 0;
          ctx.save();
          ctx.translate(p0.sx, p0.sy);
          ctx.rotate(cameraView === 'nav3d' ? 0 : sAng);
          ctx.beginPath();
          ctx.moveTo(0, -10.5);
          ctx.lineTo(7, 7);
          ctx.lineTo(0, 3.5);
          ctx.lineTo(-7, 7);
          ctx.closePath();
          ctx.fillStyle = '#10B981';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Live Active Race AI Opponent Directional Arrows + Crimson Boss Crown/Target Icons + Split Tags
      {
        const liveRacers = (hud?.minimap ?? []).filter((e) => e.kind === 'racer');
        const navRot = cameraView === 'nav3d' ? -st.camHeadingRad - Math.PI * 0.5 : 0;
        for (const r of liveRacers) {
          const rs = screenOf(r.x, r.z);
          if (!rs.visible || rs.sx < -24 || rs.sx > w + 24 || rs.sy < -24 || rs.sy > h + 24) continue;
          const headingDraw = cameraView === 'nav3d' ? r.heading - navRot : r.heading;

          ctx.save();
          ctx.translate(rs.sx, rs.sy);
          if (isTilted25D) ctx.scale(1, 0.88);

          if (r.isBoss) {
            // Distinct Crimson Boss Target Reticle + Directional Arrow + Gold Crown
            ctx.beginPath();
            ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(230, 46, 45, 0.24)';
            ctx.fill();
            ctx.strokeStyle = '#E62E2D';
            ctx.lineWidth = 2.0;
            ctx.stroke();

            // Target crosshairs
            ctx.beginPath();
            ctx.moveTo(-18, 0);
            ctx.lineTo(-11.5, 0);
            ctx.moveTo(11.5, 0);
            ctx.lineTo(18, 0);
            ctx.moveTo(0, -18);
            ctx.lineTo(0, -11.5);
            ctx.moveTo(0, 11.5);
            ctx.lineTo(0, 18);
            ctx.strokeStyle = '#FCA5A5';
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Directional Boss Arrow
            ctx.save();
            ctx.rotate(Math.PI - headingDraw);
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = 5;
            ctx.beginPath();
            ctx.moveTo(0, -11.2);
            ctx.lineTo(8.2, 8.2);
            ctx.lineTo(0, 4.0);
            ctx.lineTo(-8.2, 8.2);
            ctx.closePath();
            ctx.fillStyle = '#E62E2D';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.restore();

            // Golden Crown Emblem above Target Reticle
            ctx.beginPath();
            ctx.moveTo(-6.5, -16.5);
            ctx.lineTo(-5.2, -22.2);
            ctx.lineTo(-1.8, -19.2);
            ctx.lineTo(0, -23.5);
            ctx.lineTo(1.8, -19.2);
            ctx.lineTo(5.2, -22.2);
            ctx.lineTo(6.5, -16.5);
            ctx.closePath();
            ctx.fillStyle = '#F59E0B';
            ctx.fill();
            ctx.strokeStyle = '#090D16';
            ctx.lineWidth = 1.1;
            ctx.stroke();
          } else {
            // Color-coded street rival directional arrow
            ctx.beginPath();
            ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(11, 15, 24, 0.55)';
            ctx.fill();
            ctx.strokeStyle = r.color || '#F59E0B';
            ctx.lineWidth = 1.4;
            ctx.stroke();

            ctx.save();
            ctx.rotate(Math.PI - headingDraw);
            ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
            ctx.shadowBlur = 4;
            ctx.beginPath();
            ctx.moveTo(0, -9.8);
            ctx.lineTo(7.2, 7.2);
            ctx.lineTo(0, 3.4);
            ctx.lineTo(-7.2, 7.2);
            ctx.closePath();
            ctx.fillStyle = r.color || '#F59E0B';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();

          // Compact live rival callout tag with signed split (+120M / -45M)
          const gapVal = r.gapM;
          const gapText =
            gapVal !== undefined
              ? gapVal >= 0
                ? `+${gapVal}M`
                : `-${Math.abs(gapVal)}M`
              : '';
          const tagLabel = r.isBoss
            ? `${r.rank ? `#${String(r.rank).padStart(2, '0')} ` : ''}${(r.label ?? 'BOSS').toUpperCase()}${gapText ? ` · ${gapText}` : ''}`
            : `${(r.label ?? 'RIVAL').replace('Street Racer ', 'R').toUpperCase()}${gapText ? ` · ${gapText}` : ''}`;

          ctx.save();
          ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
          const tw = ctx.measureText(tagLabel).width;
          const bw = tw + 10;
          const bh = 15;
          const ty = rs.sy + (r.isBoss ? 22 : 17);
          ctx.fillStyle = r.isBoss ? 'rgba(30, 8, 12, 0.94)' : 'rgba(9, 13, 22, 0.90)';
          ctx.strokeStyle = r.isBoss ? '#E62E2D' : r.color || '#F59E0B';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.roundRect(rs.sx - bw * 0.5, ty - bh * 0.5, bw, bh, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = r.isBoss ? '#FEF2F2' : '#F4F5F7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tagLabel, rs.sx, ty + 0.5);
          ctx.restore();
        }
      }

      // Live Player Directional Arrow (always drawn on top!)
      {
        const pCar = screenOf(playerX, playerZ);
        if (pCar.visible) {
          if (cameraView === 'nav3d' && navFollowTarget === 'car') {
            drawPlayerArrow(pCar.sx, pCar.sy, Math.PI, isTilted25D);
          } else if (cameraView === 'nav3d') {
            const rot = -st.camHeadingRad - Math.PI * 0.5;
            drawPlayerArrow(pCar.sx, pCar.sy, playerHeading - rot, isTilted25D);
          } else {
            drawPlayerArrow(pCar.sx, pCar.sy, playerHeading, isTilted25D);
          }
        }
      }

      // Hover "Preview" Tooltip on Route (collision-placed so it NEVER covers route badges!)
      if (routeHover && !traceMode) {
        const hp = screenOf(routeHover.x, routeHover.z);
        if (hp.visible && hp.sx >= 10 && hp.sx <= w - 10 && hp.sy >= 10 && hp.sy <= h - 10) {
          const distLabel = `${(routeHover.distM / 1000).toFixed(2)} km`;
          const titleLine = `Preview · ${distLabel}`;
          const subLine = routeHover.streetName || 'Fairhaven Route';
          ctx.save();
          ctx.font = '800 9.5px ui-sans-serif, system-ui, sans-serif';
          const tw1 = ctx.measureText(titleLine).width;
          ctx.font = '600 8.5px ui-monospace, SFMono-Regular, monospace';
          const tw2 = ctx.measureText(subLine).width;
          const boxW = Math.max(102, Math.ceil(Math.max(tw1, tw2) + 18));
          const boxH = 32;

          // Place offset cleanly away from the route line & badges
          const placedTip = routeLayout.registry.tryPlaceWithNormalNudge(
            hp.sx,
            hp.sy - 28,
            boxW * 0.5 + 3,
            boxH * 0.5 + 3,
            0,
            -1,
            { w, h },
            [0, 20, -56, 36, -72],
            2,
            true,
          );

          // Highlight dot directly on the hovered route point
          ctx.beginPath();
          ctx.arc(hp.sx, hp.sy, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#00F0FF';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();

          if (placedTip) {
            ctx.beginPath();
            ctx.moveTo(hp.sx, hp.sy);
            ctx.lineTo(placedTip.sx, placedTip.sy + (placedTip.sy < hp.sy ? boxH * 0.5 : -boxH * 0.5));
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            const x0 = placedTip.sx - boxW * 0.5;
            const y0 = placedTip.sy - boxH * 0.5;
            ctx.fillStyle = 'rgba(7, 13, 25, 0.96)';
            ctx.strokeStyle = '#00F0FF';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.roundRect(x0, y0, boxW, boxH, 6);
            ctx.fill();
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 9.5px ui-sans-serif, system-ui, sans-serif';
            ctx.fillStyle = '#67F6FF';
            ctx.fillText(titleLine, placedTip.sx, y0 + 11);
            ctx.font = '600 8.5px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#E2E8F0';
            ctx.fillText(subLine, placedTip.sx, y0 + 23);
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Pointer interaction on the 2D Overhead & 45° Tilted Street View canvas (Pan, Zoom, Hit-Testing Pins, Trace Route)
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
    const tf = getMapTransform(canvasSize.w, canvasSize.h);

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        const yScale = tf.is25D ? 0.68 : 1.0;
        setCamCenter({
          x: Math.max(-4800, Math.min(4800, dragRef.current.origCenterX - dx / tf.pxPerMeter)),
          z: Math.max(-4800, Math.min(4800, dragRef.current.origCenterZ - dy / (tf.pxPerMeter * yScale))),
        });
        return;
      }
    }

    if (traceMode) {
      setRouteHover(null);
      if (!customTrack?.imageUrl) {
        const wHover = tf.screenToWorld(lx, ly);
        const snap = projectOntoRoadNetwork(wHover.x, wHover.z, false);
        const snapStreet = getStreetNameForEdge(snap.edgeId);
        setHoveredLabel(`Snap to road: ${snapStreet} · Click to add anchor (Esc exits)`);
      } else {
        setHoveredLabel('Click to place custom track waypoint (Esc exits)');
      }
      return;
    }

    // Hover "Preview" tooltip detection along the active route polyline
    if (primaryRoutePoints && primaryRoutePoints.length >= 2) {
      let bestDistPx = 18;
      let bestPt: { x: number; z: number } | null = null;
      const step = Math.max(1, Math.floor(primaryRoutePoints.length / 260));
      for (let i = 0; i < primaryRoutePoints.length; i += step) {
        const pt = primaryRoutePoints[i];
        const s = tf.worldToScreen(pt.x, pt.z);
        if (!s.visible) continue;
        const dPx = Math.hypot(s.sx - lx, s.sy - ly);
        if (dPx < bestDistPx) {
          bestDistPx = dPx;
          bestPt = pt;
        }
      }
      if (bestPt) {
        const distM = projectDistAlongRoute(primaryRoutePoints, bestPt.x, bestPt.z);
        const roadSnap = !customTrack?.imageUrl
          ? projectOntoRoadNetwork(bestPt.x, bestPt.z, true)
          : null;
        const streetName = roadSnap ? getStreetNameForEdge(roadSnap.edgeId) : customTrack?.name ?? 'Route';
        setRouteHover({ x: bestPt.x, z: bestPt.z, distM, streetName });
        setHoveredLabel(`${streetName} · ${(distM / 1000).toFixed(2)} km along route`);
        return;
      }
    }
    if (routeHover !== null) {
      setRouteHover(null);
    }

    if (customTrack) {
      setHoveredLabel(null);
      return;
    }

    // Hover hit test on active Blacklist Boss Gate, events, shops, landmarks, speed traps & drift zones
    if (activeBossRival && activeBossEvent && activeBossProg) {
      const bPt = (activeBossEvent.routePoints ?? activeBossEvent.waypoints)[0];
      if (bPt) {
        const s = tf.worldToScreen(bPt.x, bPt.z);
        if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 18) {
          setHoveredLabel(
            `Boss Showdown Gate · #${String(activeBossRival.rank).padStart(2, '0')} ${activeBossRival.name} (${activeBossProg.canChallenge ? 'READY' : 'LOCKED'})`,
          );
          return;
        }
      }
    }
    for (const ev of availableEvents) {
      const pt = (ev.routePoints ?? ev.waypoints)[0];
      if (!pt) continue;
      const s = tf.worldToScreen(pt.x, pt.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
        setHoveredLabel(`Race · ${ev.name}`);
        return;
      }
    }
    for (const pd of policeStationPlaces) {
      const s = tf.worldToScreen(pd.x, pd.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 16) {
        setHoveredLabel(`FAIRHAVEN PD · ${pd.name}`);
        return;
      }
    }
    for (const sh of safehousePlaces) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 15) {
        setHoveredLabel(`Safehouse · ${sh.name}`);
        return;
      }
    }
    for (const hs of hidingShedPlaces) {
      const s = tf.worldToScreen(hs.x, hs.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
        setHoveredLabel(`Cooldown Shed · ${hs.name}`);
        return;
      }
    }
    for (const sh of shops) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 14) {
        setHoveredLabel(`${sh.name} · ${sh.district}`);
        return;
      }
    }
    for (const lm of landmarkPlaces) {
      const s = tf.worldToScreen(lm.x, lm.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 12) {
        setHoveredLabel(`${lm.name} · ${lm.district}`);
        return;
      }
    }
    for (const stPlace of speedTrapPlaces) {
      const s = tf.worldToScreen(stPlace.x, stPlace.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 12) {
        setHoveredLabel(`Speed Trap · ${stPlace.name}`);
        return;
      }
    }
    for (const dz of driftZonePlaces) {
      const s = tf.worldToScreen(dz.x, dz.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
        setHoveredLabel(`Drift Zone · ${dz.name}`);
        return;
      }
    }
    // Live Street Name Hover Readout over any Fairhaven street, highway, bridge, or tunnel!
    const wHover = tf.screenToWorld(lx, ly);
    const roadHit = projectOntoRoadNetwork(wHover.x, wHover.z, true);
    if (roadHit.dist < Math.max(95, 220 / camZoom)) {
      const b = getBiomeAt(wHover.x, wHover.z);
      const bName =
        b === 'rosewood'
          ? 'Hillside Switchbacks'
          : b === 'graypoint'
            ? 'Coastal Highway'
            : b === 'camden'
              ? 'Industrial Docks'
              : 'Downtown High-Rises';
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
    const tf = getMapTransform(canvasSize.w, canvasSize.h);
    const worldPt = tf.screenToWorld(lx, ly);

    // 1. Trace Route mode: snap to nearest open Fairhaven road (never closed escape bridge!) and connect via Dijkstra
    if (traceMode) {
      if (!customTrack?.imageUrl) {
        const snap = projectOntoRoadNetwork(worldPt.x, worldPt.z, false);
        setTracePoints((prev) => [
          ...prev,
          { x: Math.round(snap.closestX * 10) / 10, z: Math.round(snap.closestZ * 10) / 10 },
        ]);
      } else {
        const clampedX = Math.max(-4650, Math.min(4650, worldPt.x));
        const clampedZ = Math.max(-4650, Math.min(4650, worldPt.z));
        setTracePoints((prev) => [...prev, { x: clampedX, z: clampedZ }]);
      }
      return;
    }

    if (customTrack) return;

    // 2. Hit test Active Blacklist Boss Showdown Gate
    if (activeBossRival && activeBossEvent) {
      const bPt = (activeBossEvent.routePoints ?? activeBossEvent.waypoints)[0];
      if (bPt) {
        const s = tf.worldToScreen(bPt.x, bPt.z);
        if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 18) {
          setSelectedEvent(activeBossEvent);
          setSelectedPlace(null);
          return;
        }
      }
    }

    // 2.2 Hit test Race Start Flags
    for (const ev of availableEvents) {
      const pt = (ev.routePoints ?? ev.waypoints)[0];
      if (!pt) continue;
      const s = tf.worldToScreen(pt.x, pt.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 14) {
        setSelectedEvent(ev);
        setSelectedPlace(null);
        return;
      }
    }

    // 2.4 Hit test Fairhaven Police Stations
    for (const pd of policeStationPlaces) {
      const s = tf.worldToScreen(pd.x, pd.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 16) {
        setSelectedPlace(pd);
        setSelectedEvent(null);
        return;
      }
    }

    // 2.5 Hit test Safehouse Garages & Covered Hiding Sheds
    for (const sh of safehousePlaces) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 16) {
        setSelectedPlace(sh);
        setSelectedEvent(null);
        return;
      }
    }
    for (const hs of hidingShedPlaces) {
      const s = tf.worldToScreen(hs.x, hs.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 14) {
        setSelectedPlace(hs);
        setSelectedEvent(null);
        return;
      }
    }

    // 3. Hit test Shops
    for (const sh of shops) {
      const s = tf.worldToScreen(sh.x, sh.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 15) {
        setSelectedPlace(sh);
        setSelectedEvent(null);
        return;
      }
    }

    // 4. Hit test Landmarks, Speed Traps, Drift Zones & Old Bridge
    for (const lm of [...speedTrapPlaces, ...driftZonePlaces, ...landmarkPlaces, brokenBridgePlace]) {
      const s = tf.worldToScreen(lm.x, lm.z);
      if (s.visible && Math.hypot(s.sx - lx, s.sy - ly) <= 13) {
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

  // Touch pinch-to-zoom and single-finger pan
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (cameraView === 'nav3d') return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startZoom: camZoom,
      };
      dragRef.current.active = false;
    } else if (e.touches.length === 1) {
      pinchRef.current.active = false;
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origCenterX: camCenter.x,
        origCenterZ: camCenter.z,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (cameraView === 'nav3d') return;
    if (e.touches.length === 2 && pinchRef.current.active) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const nextZoom = Math.max(
        0.85,
        Math.min(5.0, pinchRef.current.startZoom * (dist / pinchRef.current.startDist)),
      );
      setCamZoom(nextZoom);
    } else if (e.touches.length === 1 && dragRef.current.active) {
      const dx = e.touches[0].clientX - dragRef.current.startX;
      const dy = e.touches[0].clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        const tf = getMapTransform(canvasSize.w, canvasSize.h);
        const yScale = tf.is25D ? 0.68 : 1.0;
        setCamCenter({
          x: Math.max(-4800, Math.min(4800, dragRef.current.origCenterX - dx / tf.pxPerMeter)),
          z: Math.max(-4800, Math.min(4800, dragRef.current.origCenterZ - dy / (tf.pxPerMeter * yScale))),
        });
      }
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current.active = false;
    dragRef.current.active = false;
  };

  const handleApplyTracedRoute = () => {
    if (tracePoints.length < 2 || !onUpdateCustomTrack) return;
    const ptsToSave =
      tracedRoadRoute && tracedRoadRoute.routePoints.length >= 2
        ? tracedRoadRoute.routePoints
        : tracePoints;
    const updated = buildCustomTrackFromUserPoints(ptsToSave, customTrack, traceLoop);
    onUpdateCustomTrack(updated);
    setTraceMode(false);
    setTracePoints([]);
  };

  const activeRouteLengthKm = primaryAnalysis
    ? (primaryAnalysis.totalLengthM / 1000).toFixed(2)
    : '0.00';
  const activeDirectDistanceKm = primaryAnalysis
    ? ((primaryAnalysis.isLoop ? primaryAnalysis.maxSpanM : primaryAnalysis.directDistanceM) / 1000).toFixed(2)
    : '0.00';
  const routeStripFallback = useMemo(() => {
    if (orderedRouteStreets.length > 0) {
      const previewList = orderedRouteStreets
        .slice(0, 5)
        .map((s) => s.streetName)
        .join(' → ');
      return orderedRouteStreets.length > 5
        ? `Route: ${previewList} → +${orderedRouteStreets.length - 5} more`
        : `Route: ${previewList}`;
    }
    return customTrack ? 'Drag to pan · Scroll or pinch to zoom' : 'Hover any street or route · Click road for GPS';
  }, [orderedRouteStreets, customTrack]);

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
                Redline <span className="text-[#ff2e4c]">·</span> Fairhaven City Map
              </h2>
              <p className="text-[11px] font-mono-num text-slate-400 mt-0.5 truncate">
                {customTrack
                  ? `Custom Track · ${customTrack.name} · ${activeRouteLengthKm} km`
                  : `${hud?.districtName ?? 'Hillside Switchbacks'} · ${hud?.streetName ?? 'Fairhaven Blvd'} · 10 × 10 km`}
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
                <span>Fairhaven</span>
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
                setRouteHover(null);
              }}
              onWheel={handleWheel}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className={`block w-full h-full touch-none ${
                traceMode
                  ? 'cursor-crosshair'
                  : cameraView !== 'nav3d'
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-default'
              }`}
            />

            {/* TOP MAP TOOLBAR: SINGLE RESPONSIVE BAR (NEVER OVERLAPS AT 1024px) */}
            <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-col gap-1.5 pointer-events-none">
              {/* ROW 1: VIEW TABS + THEME TOGGLE + ZOOM/FIT/LOCATE/RESET */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                  <div className="flex items-center rounded-lg bg-[#090d16]/92 backdrop-blur-md border border-slate-700/75 p-0.5">
                    <button
                      onClick={() => {
                        setCameraView('top2d');
                        if (camZoom > 2.2) setCamZoom(1.04);
                      }}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
                        } else if (primaryAnalysis?.startGate) {
                          setCamCenter({ x: primaryAnalysis.startGate.x, z: primaryAnalysis.startGate.z });
                        } else {
                          setCamCenter({ x: playerX, z: playerZ });
                        }
                        setCamZoom(2.55);
                      }}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        cameraView === 'street'
                          ? 'bg-[#00f0ff] text-[#050810]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Street View 2.5D
                    </button>
                    <button
                      onClick={() => {
                        setTraceMode(false);
                        setCameraView('nav3d');
                      }}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        cameraView === 'nav3d'
                          ? 'bg-[#00f0ff] text-[#050810]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Forward Nav
                    </button>
                  </div>

                  {!customTrack && (
                    <div
                      className="flex items-center rounded-lg bg-[#090d16]/92 backdrop-blur-md border border-slate-700/75 p-0.5"
                      title={`Map Theme · Live Clock ${hud?.weather?.clockText ?? '13:30'} (${mapPalette.phase})`}
                    >
                      <button
                        onClick={() => setMapThemeMode('auto')}
                        className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          mapThemeMode === 'auto'
                            ? 'bg-[#F59E0B] text-[#050810]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                        title={`Auto-sync map colors with Fairhaven clock (${hud?.weather?.clockText ?? '13:30'})`}
                      >
                        <span>Auto</span>
                      </button>
                      <button
                        onClick={() => setMapThemeMode('day')}
                        className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          mapThemeMode === 'day'
                            ? 'bg-[#F59E0B] text-[#050810]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                        title="Full-Color Daylight Map"
                      >
                        <Sun className="w-3 h-3" />
                        <span>Day</span>
                      </button>
                      <button
                        onClick={() => setMapThemeMode('night')}
                        className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          mapThemeMode === 'night'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                        title="Dark Navy Tactical Map"
                      >
                        <Moon className="w-3 h-3" />
                        <span>Night</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* ZOOM, FIT, LOCATE CAR & RESET CLUSTER */}
                <div className="flex items-center gap-0.5 rounded-lg bg-[#070b14]/94 border border-slate-700/80 p-0.5 pointer-events-auto">
                  <button
                    onClick={() => setCamZoom((z) => Math.min(5, z * 1.3))}
                    className="p-1 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                    title="Zoom In"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setCamZoom((z) => Math.max(0.85, z / 1.3))}
                    className="p-1 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                    title="Zoom Out"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={fitRouteInView}
                    className="px-1.5 py-1 rounded text-[10.5px] font-bold text-[#67f6ff] hover:bg-slate-800/80 cursor-pointer whitespace-nowrap"
                    title="Fit active route to view"
                  >
                    Fit
                  </button>
                  <button
                    onClick={centerOnCar}
                    className="p-1 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                    title="Locate Player Car"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={resetFullMap}
                    className="p-1 rounded text-slate-200 hover:text-[#00f0ff] hover:bg-slate-800/80 cursor-pointer"
                    title="Reset Full Map"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* ROW 2 DIRECTLY UNDER TABS: TRACE ROUTE + ROUTE PREVIEW CONTROLS */}
              <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto self-start">
                {onUpdateCustomTrack && (
                  <button
                    onClick={() => {
                      setCameraView('top2d');
                      setTraceMode((v) => !v);
                      setTracePoints([]);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      traceMode
                        ? 'bg-[#ff007f] text-white border-[#ff70b8]'
                        : 'bg-[#070b14]/94 text-slate-200 border-slate-700/80 hover:border-[#ff007f]/70'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{traceMode ? 'Tracing Route' : 'Trace Route'}</span>
                  </button>
                )}

                {primaryAnalysis && !traceMode && (
                  <div className="flex items-center gap-1 rounded-lg bg-[#070b14]/94 border border-slate-700/80 p-0.5">
                    <button
                      onClick={() => setNavPlaying((p) => !p)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold text-cyan-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {navPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      <span>{navPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      onClick={() => setNavFollowTarget((t) => (t === 'route' ? 'car' : 'route'))}
                      className="px-2 py-0.5 rounded-md text-[10.5px] font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {navFollowTarget === 'route' ? 'Follow Preview' : 'Follow Car'}
                    </button>
                  </div>
                )}
              </div>

              {/* FORWARD-NAV TURN GUIDANCE HUD BANNER (NEXT TURN ARROW + DISTANCE + STREET NAME) */}
              {cameraView === 'nav3d' && navGuidance && (
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#070c16]/95 border border-[#00f0ff]/45 pointer-events-auto self-start">
                  <TurnDirectionIcon guidance={navGuidance} size={26} />
                  <div className="leading-tight min-w-0">
                    <div className="text-xs font-bold text-white uppercase tracking-wide">
                      {navGuidance.label}
                    </div>
                    <div className="text-[11px] font-mono-num tabular-nums text-cyan-300">
                      {Math.round(navGuidance.distanceM)} m · {navProgressPct}% route
                    </div>
                    {navStreetName && (
                      <div className="text-[10px] font-mono-num text-slate-300 truncate max-w-[220px]">
                        {navStreetName}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* INTERACTIVE ROUTE TRACE TOOLBAR (BOTTOM-CENTER) */}
            {traceMode && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0a0f1d]/96 border border-[#ff007f]/75 max-w-[94%]">
                <span className="text-[11px] font-mono-num tabular-nums text-pink-200 whitespace-nowrap">
                  {tracedRoadRoute && tracedRoadRoute.totalLengthM > 0
                    ? `Road-snapped · ${tracePoints.length} anchors · ${(tracedRoadRoute.totalLengthM / 1000).toFixed(2)} km`
                    : `Click roads to trace (${tracePoints.length} pts · Esc exits)`}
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
                  Save Custom Track
                </button>
              </div>
            )}

            {/* BOTTOM LEGEND CHIPS + ONE-LINE STREET STRIP BELOW THEM */}
            {!traceMode && (
              <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-1.5 pointer-events-none">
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

                {/* ONE-LINE STREET STRIP DIRECTLY BELOW LEGEND CHIPS */}
                <div className="px-2.5 py-1 rounded-md bg-[#070b14]/94 border border-slate-700/90 text-[11px] font-mono-num text-cyan-200 truncate w-full">
                  {hoveredLabel ?? routeStripFallback}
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

                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num tabular-nums">
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Length</div>
                      <div className="text-xs font-bold text-white">
                        {activeRouteLengthKm} km · {customTrack.isLoop ? 'Circuit' : 'Sprint'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">
                        {customTrack.isLoop ? 'Span vs Loop' : 'Direct vs Route'}
                      </div>
                      <div className="text-xs font-bold text-cyan-300">
                        {activeDirectDistanceKm} / {activeRouteLengthKm} km
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Sharp Turns</div>
                      <div className="text-xs font-bold text-amber-300">
                        {primaryAnalysis?.corners.length ?? 0} corners
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Checkpoints</div>
                      <div className="text-xs font-bold text-[#67f6ff]">
                        {primaryAnalysis?.checkpoints.length ?? 0} gates
                      </div>
                    </div>
                  </div>

                  {orderedRouteStreets.length > 0 && (
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 p-2 space-y-1">
                      <div className="text-[9px] font-mono-num font-bold uppercase tracking-wider text-slate-400 px-1">
                        Route Streets ({orderedRouteStreets.length})
                      </div>
                      <div className="max-h-28 overflow-y-auto space-y-0.5 pr-0.5">
                        {orderedRouteStreets.map((st, idx) => (
                          <div
                            key={`ct_${st.streetName}_${idx}`}
                            className="flex items-center justify-between gap-2 px-1.5 py-0.5 text-[11px] text-slate-300"
                          >
                            <span className="truncate">
                              <span className="text-[9px] font-mono-num text-cyan-400 mr-1.5">{idx + 1}.</span>
                              {st.streetName}
                            </span>
                            <span className="text-[10px] font-mono-num tabular-nums text-slate-400 shrink-0">
                              {st.lengthM >= 1000 ? `${(st.lengthM / 1000).toFixed(2)} km` : `${Math.round(st.lengthM)} m`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                <section className="rounded-xl bg-[#0b1623] border border-[#00f0ff]/45 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#00f0ff]">
                        Active GPS Route
                      </div>
                      <div className="text-sm font-bold text-white truncate mt-0.5">
                        {hud.gpsTarget.label}
                      </div>
                      {activeGpsInfo && (
                        <div className="text-xs font-mono-num tabular-nums text-slate-400 mt-0.5">
                          {(activeGpsInfo.totalLengthM / 1000).toFixed(2)} km via Fairhaven streets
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
                  </div>
                  {primaryRouteData?.mode === 'gps' && primaryAnalysis && (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num tabular-nums">
                        <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1">
                          <div className="text-[9px] uppercase text-slate-400">Direct vs Route</div>
                          <div className="text-xs font-bold text-cyan-300">
                            {activeDirectDistanceKm} / {activeRouteLengthKm} km
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1">
                          <div className="text-[9px] uppercase text-slate-400">Turns · Gates</div>
                          <div className="text-xs font-bold text-amber-300">
                            {primaryAnalysis.corners.length} turns · {primaryAnalysis.checkpoints.length} CPs
                          </div>
                        </div>
                      </div>
                      {orderedRouteStreets.length > 0 && (
                        <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 p-2 max-h-28 overflow-y-auto space-y-0.5">
                          {orderedRouteStreets.map((st, idx) => (
                            <button
                              key={`gps_${st.streetName}_${idx}`}
                              type="button"
                              onClick={() => {
                                setSelectedStreetName(st.streetName);
                                setCamCenter({ x: st.centerX, z: st.centerZ });
                                setCamZoom((z) => Math.max(z, 2.2));
                              }}
                              className="w-full flex items-center justify-between gap-2 px-1.5 py-0.5 rounded text-left text-[11px] text-slate-300 hover:bg-slate-800/70 hover:text-white cursor-pointer"
                            >
                              <span className="truncate">
                                <span className="text-[9px] font-mono-num text-cyan-400 mr-1.5">{idx + 1}.</span>
                                {st.streetName}
                              </span>
                              <span className="text-[10px] font-mono-num tabular-nums text-slate-400 shrink-0">
                                {st.lengthM >= 1000 ? `${(st.lengthM / 1000).toFixed(2)} km` : `${Math.round(st.lengthM)} m`}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* SELECTED PLACE (SAFEHOUSE / COOLDOWN SHED / SHOP / LANDMARK / BRIDGE) */}
              {!customTrack && selectedPlace && (
                <section className="rounded-xl bg-[#0e1523] border border-slate-700/90 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                        <span
                          className={
                            selectedPlace.category === 'safehouse'
                              ? 'text-emerald-400'
                              : selectedPlace.category === 'shed'
                                ? 'text-amber-400'
                                : 'text-slate-400'
                          }
                        >
                          {selectedPlace.category === 'safehouse'
                            ? 'SAFEHOUSE GARAGE'
                            : selectedPlace.category === 'shed'
                              ? 'COOLDOWN SHED'
                              : selectedPlace.category}
                        </span>
                        <span>·</span>
                        <span className="truncate">{selectedPlace.district}</span>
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

                  {isInActivePursuit && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#220a10] border border-[#E62E2D]/60 text-[10px] font-mono-num font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
                      <span>Fast Travel disabled during active police pursuit</span>
                    </div>
                  )}

                  {selectedPlace.category === 'safehouse' && !selectedPlace.unlocked && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#1d1609] border border-amber-500/45 text-[10px] font-mono-num text-amber-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Drive into this Safehouse Garage once to unlock Fast Travel</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        onSetGps(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name)
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#00f0ff] hover:bg-[#5ef7ff] text-[#050810] cursor-pointer whitespace-nowrap"
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>Set GPS Route</span>
                    </button>
                    <button
                      disabled={
                        isInActivePursuit ||
                        (selectedPlace.category === 'safehouse' && !selectedPlace.unlocked)
                      }
                      onClick={() =>
                        onTeleport(selectedPlace.roadX, selectedPlace.roadZ, selectedPlace.name)
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#162033] hover:bg-[#1e2c45] text-white border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Fast Travel</span>
                    </button>
                  </div>

                  {selectedPlace.tab &&
                    (selectedPlace.category !== 'safehouse' || selectedPlace.unlocked) && (
                      <button
                        disabled={isInActivePursuit}
                        onClick={() => onOpenSafehouseTab(selectedPlace.tab!)}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-300 bg-[#081f17] border border-emerald-500/45 hover:border-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        {selectedPlace.category === 'safehouse' ? (
                          <Home className="w-3.5 h-3.5" />
                        ) : (
                          <Store className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {selectedPlace.category === 'safehouse'
                            ? 'Enter Garage & Tune'
                            : `Enter ${selectedPlace.name}`}
                        </span>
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

                  {/* ROUTE TELEMETRY STATS GRID (LENGTH, SHARP TURNS, CHECKPOINTS, DIRECT VS ROUTE) */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num tabular-nums">
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Route Length</div>
                      <div className="text-xs font-bold text-white">
                        {activeRouteLengthKm} km · {selectedEvent.laps}L
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">
                        {primaryAnalysis?.isLoop ? 'Span vs Loop' : 'Direct vs Route'}
                      </div>
                      <div className="text-xs font-bold text-cyan-300">
                        {activeDirectDistanceKm} / {activeRouteLengthKm} km
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Sharp Turns</div>
                      <div className="text-xs font-bold text-amber-300">
                        {primaryAnalysis?.corners.length ?? 0} corners
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 px-2.5 py-1.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-400">Checkpoints</div>
                      <div className="text-xs font-bold text-[#67f6ff]">
                        {primaryAnalysis?.checkpoints.length ?? 0} gates · +{selectedEvent.bountyReward.toLocaleString()} BTY
                      </div>
                    </div>
                  </div>

                  {/* ORDERED LIST OF STREETS ALONG THE ROUTE */}
                  {orderedRouteStreets.length > 0 && (
                    <div className="rounded-lg bg-[#080e1a] border border-slate-800/90 p-2 space-y-1">
                      <div className="flex items-center justify-between text-[9px] font-mono-num font-bold uppercase tracking-wider text-slate-400 px-1">
                        <span>Route Streets ({orderedRouteStreets.length})</span>
                        <span>Order 1 → {orderedRouteStreets.length}</span>
                      </div>
                      <div className="max-h-32 overflow-y-auto space-y-0.5 pr-0.5">
                        {orderedRouteStreets.map((st, idx) => (
                          <button
                            key={`${st.streetName}_${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedStreetName(st.streetName);
                              setCamCenter({ x: st.centerX, z: st.centerZ });
                              setCamZoom((z) => Math.max(z, 2.2));
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded text-left text-[11px] transition-colors cursor-pointer ${
                              selectedStreetName === st.streetName
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[9px] font-mono-num tabular-nums text-cyan-400 w-4 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="truncate font-medium">{st.streetName}</span>
                            </span>
                            <span className="text-[10px] font-mono-num tabular-nums text-slate-400 shrink-0">
                              {st.lengthM >= 1000
                                ? `${(st.lengthM / 1000).toFixed(2)} km`
                                : `${Math.round(st.lengthM)} m`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {selectedEvent.isBossEvent && activeBossRival && activeBossProg ? (
                      <button
                        disabled={!activeBossProg.canChallenge}
                        onClick={() =>
                          onChallengeBoss
                            ? onChallengeBoss(activeBossRival)
                            : onLaunchEvent(selectedEvent)
                        }
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#E62E2D] hover:bg-[#f03c3b] disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white cursor-pointer whitespace-nowrap"
                      >
                        {activeBossProg.canChallenge ? (
                          <Swords className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {activeBossProg.canChallenge
                            ? `Challenge (${activeBossRival.bossEvents.length}R)`
                            : 'Locked (3 Pillars)'}
                        </span>
                      </button>
                    ) : (
                      <button
                        onClick={() => onLaunchEvent(selectedEvent)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer whitespace-nowrap"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Start Race</span>
                      </button>
                    )}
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

              {/* TAB 1: ACTIVE BLACKLIST BOSS GATE + STREET RACE ROUTES LIST */}
              {!customTrack && sidebarTab === 'routes' && (
                <section className="space-y-3">
                  {activeBossRival && activeBossProg && activeBossEvent && (
                    <div
                      className={`rounded-xl p-3 border space-y-2 ${
                        activeBossProg.canChallenge
                          ? 'bg-[#1f0a0e] border-[#E62E2D]/80'
                          : 'bg-[#120d12] border-[#E62E2D]/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#E62E2D]">
                            BOSS SHOWDOWN GATE · #{String(activeBossRival.rank).padStart(2, '0')} ·{' '}
                            {activeBossRival.rank === 1
                              ? '5-RACE FINALE'
                              : `${activeBossRival.bossEvents.length}-RACE SERIES`}
                          </div>
                          <div className="text-sm font-bold text-white truncate mt-0.5">
                            {activeBossRival.name} ({activeBossRival.alias})
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400 truncate">
                            {getCarSpec(activeBossRival.carSpecId).brand}{' '}
                            {getCarSpec(activeBossRival.carSpecId).name} ·{' '}
                            {activeBossRival.territoryLabel || activeBossRival.district}
                          </div>
                        </div>
                        <span
                          className={`text-[9px] font-mono-num font-bold uppercase shrink-0 ${
                            activeBossProg.canChallenge ? 'text-[#10B981]' : 'text-[#F59E0B]'
                          }`}
                        >
                          {activeBossProg.canChallenge ? 'READY' : 'LOCKED'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono-num">
                        <div className="px-2 py-1 bg-black/35 border border-white/10">
                          <div className="text-slate-400 text-[9px]">WINS</div>
                          <div
                            className={
                              activeBossProg.winsMet ? 'text-[#10B981] font-bold' : 'text-white font-bold'
                            }
                          >
                            {activeBossProg.winsCurrent}/{activeBossProg.winsRequired}
                          </div>
                        </div>
                        <div className="px-2 py-1 bg-black/35 border border-white/10">
                          <div className="text-slate-400 text-[9px]">MILES</div>
                          <div
                            className={
                              activeBossProg.milestonesMet
                                ? 'text-[#10B981] font-bold'
                                : 'text-white font-bold'
                            }
                          >
                            {activeBossProg.milestonesDone}/{activeBossProg.milestonesRequired}
                          </div>
                        </div>
                        <div className="px-2 py-1 bg-black/35 border border-white/10">
                          <div className="text-slate-400 text-[9px]">BOUNTY</div>
                          <div
                            className={
                              activeBossProg.bountyMet
                                ? 'text-[#10B981] font-bold'
                                : 'text-white font-bold'
                            }
                          >
                            {Math.round(activeBossProg.bountyCurrent / 1000)}k/
                            {Math.round(activeBossProg.bountyRequired / 1000)}k
                          </div>
                        </div>
                      </div>

                      {activeBossProg.categoryChecklist.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {activeBossProg.categoryChecklist.map((cat) => (
                            <span
                              key={cat.type}
                              className={`px-1.5 py-0.5 text-[9px] font-mono-num font-bold uppercase border ${
                                cat.done
                                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                                  : 'bg-black/35 border-white/12 text-slate-300'
                              }`}
                            >
                              {cat.done ? '✓ ' : ''}
                              {cat.short}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-1.5">
                        {activeBossProg.canChallenge ? (
                          <button
                            type="button"
                            onClick={() =>
                              onChallengeBoss
                                ? onChallengeBoss(activeBossRival)
                                : onLaunchEvent(activeBossEvent)
                            }
                            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#E62E2D] hover:bg-[#f03c3b] text-white cursor-pointer whitespace-nowrap"
                          >
                            <Swords className="w-3.5 h-3.5" />
                            <span>Launch Showdown</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEvent(activeBossEvent);
                              setSelectedPlace(null);
                              const pt = (activeBossEvent.routePoints ?? activeBossEvent.waypoints)[0];
                              if (pt) {
                                setCamCenter({ x: pt.x, z: pt.z });
                                setCamZoom((z) => Math.max(z, 1.8));
                              }
                            }}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-200 cursor-pointer whitespace-nowrap"
                          >
                            <Crosshair className="w-3.5 h-3.5 text-[#E62E2D]" />
                            <span>Preview Gate</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const sp = (activeBossEvent.routePoints ?? activeBossEvent.waypoints)[0];
                            if (sp) {
                              onSetGps(
                                sp.x,
                                sp.z,
                                `Boss Gate · #${activeBossRival.rank} ${activeBossRival.name}`,
                              );
                            }
                          }}
                          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#141f33] hover:bg-[#1c2b45] text-[#67f6ff] border border-[#00f0ff]/35 cursor-pointer whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>GPS to Gate</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      Street Race Routes ({filteredEvents.length})
                    </h4>
                    <select
                      aria-label="Filter race category"
                      value={eventTypeFilter}
                      onChange={(e) => setEventTypeFilter(e.target.value as 'all' | RaceEvent['type'])}
                      className="bg-[#0c121e] border border-slate-700/90 text-[10px] font-mono-num font-bold uppercase text-slate-200 px-2 py-1 rounded cursor-pointer"
                    >
                      <option value="all">ALL 10 MODES</option>
                      {ALL_RACE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {RACE_CATEGORY_LABELS[cat].short}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    {filteredEvents.map((ev) => {
                      const isSel = selectedEvent?.id === ev.id;
                      const isDone = career.completedEventIds.includes(ev.id);
                      const catMeta = RACE_CATEGORY_LABELS[ev.type];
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
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: isSel
                                    ? '#00f0ff'
                                    : isDone
                                      ? '#10b981'
                                      : catMeta?.accent ?? '#f59e0b',
                                }}
                              />
                              <span className="truncate">{ev.name}</span>
                            </div>
                            <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                              {catMeta?.short ?? ev.type.toUpperCase()} · {ev.district} · ${ev.cashReward.toLocaleString()}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono-num font-bold text-slate-400 shrink-0">
                            {isDone ? 'WON' : `${ev.laps}L`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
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

              {/* TAB 3: POLICE STATIONS, SAFEHOUSES, COVERED SHEDS, SHOPS, LANDMARKS & DISTRICTS */}
              {!customTrack && sidebarTab === 'places' && (
                <section className="space-y-3">
                  {/* FAIRHAVEN POLICE STATIONS (3) */}
                  <div className="space-y-1.5" data-testid="places-police-stations">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Fairhaven Police Stations ({policeStationPlaces.length})</span>
                    </h4>
                    {policeStationPlaces.map((pd) => (
                      <button
                        key={pd.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlace(pd);
                          setSelectedEvent(null);
                          setCameraView('top2d');
                          setCamCenter({ x: pd.x, z: pd.z });
                          setCamZoom(2.4);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#091529] hover:bg-[#0f2242] border border-sky-500/40 hover:border-sky-400 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span className="text-[9px] font-mono-num font-extrabold px-1 py-0.5 bg-[#2563EB] text-white shrink-0">
                              PD
                            </span>
                            <span className="truncate">{pd.name}</span>
                          </div>
                          <div className="text-[10px] text-sky-200/75 truncate">
                            {pd.district} · Pursuit Dispatch &amp; Takedown Hub
                          </div>
                        </div>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shrink-0" />
                      </button>
                    ))}
                  </div>

                  {/* SAFEHOUSE GARAGES (4) */}
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5" />
                      <span>
                        Safehouse Garages ({safehousePlaces.filter((s) => s.unlocked).length}/
                        {safehousePlaces.length})
                      </span>
                    </h4>
                    {safehousePlaces.map((sh) => (
                      <button
                        key={sh.id}
                        onClick={() => {
                          setSelectedPlace(sh);
                          setSelectedEvent(null);
                          setCameraView('street');
                          setCamCenter({ x: sh.x, z: sh.z });
                          setCamZoom(2.6);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#081913] hover:bg-[#0d281f] border border-emerald-500/35 hover:border-emerald-400 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{sh.name}</span>
                            {sh.unlocked ? (
                              <span className="text-[9px] font-mono-num text-emerald-400 shrink-0">
                                OPEN
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono-num text-amber-400 shrink-0">
                                DISCOVER
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {sh.district} · Repair, N2O &amp; Auto-Save
                          </div>
                        </div>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0" />
                      </button>
                    ))}
                  </div>

                  {/* COVERED HIDING SHEDS (8) */}
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Covered Hiding Sheds ({hidingShedPlaces.length})</span>
                    </h4>
                    {hidingShedPlaces.map((hs) => (
                      <button
                        key={hs.id}
                        onClick={() => {
                          setSelectedPlace(hs);
                          setSelectedEvent(null);
                          setCameraView('street');
                          setCamCenter({ x: hs.x, z: hs.z });
                          setCamZoom(2.6);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#171d2c] border border-slate-800 hover:border-amber-400/60 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{hs.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {hs.district} · Cooldown Shelter &amp; Auto-Save
                          </div>
                        </div>
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B] shrink-0" />
                      </button>
                    ))}
                  </div>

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
                          <span>Fairhaven Metro Station</span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Fairhaven Metro Rail Loop · Live Express Trains
                        </div>
                      </div>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      Speed Traps ({speedTrapPlaces.length}) &amp; Drift Zones ({driftZonePlaces.length})
                    </h4>
                    {[...speedTrapPlaces, ...driftZonePlaces].map((zone) => {
                      const cleared =
                        zone.category === 'speedtrap'
                          ? (career.speedTrapsCleared ?? []).includes(zone.id)
                          : (career.driftZonesCleared ?? []).includes(zone.id);
                      return (
                        <button
                          key={zone.id}
                          onClick={() => {
                            setSelectedPlace(zone);
                            setSelectedEvent(null);
                            setCameraView('street');
                            setCamCenter({ x: zone.x, z: zone.z });
                            setCamZoom(2.5);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-slate-600 transition-colors cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                              <span className="truncate">{zone.name}</span>
                              {cleared && (
                                <span className="text-[9px] font-mono-num text-emerald-400 shrink-0">
                                  CLEARED
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {zone.district} · {zone.category === 'speedtrap' ? 'Speed Trap' : 'Drift Zone'}
                            </div>
                          </div>
                          <span
                            className="w-2.5 h-2.5 shrink-0"
                            style={{
                              backgroundColor: cleared ? '#10B981' : zone.color,
                              borderRadius: zone.category === 'driftzone' ? '9999px' : '2px',
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-amber-400/90">
                      Billboard Jumps ({career.billboardsSmashed?.length ?? 0}/{billboardPlaces.length})
                    </h4>
                    {billboardPlaces.map((bb) => {
                      const smashed = (career.billboardsSmashed ?? []).includes(bb.id);
                      return (
                        <button
                          key={bb.id}
                          onClick={() => {
                            setSelectedPlace(bb);
                            setSelectedEvent(null);
                            setCameraView('street');
                            setCamCenter({ x: bb.x, z: bb.z });
                            setCamZoom(2.5);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-slate-600 transition-colors cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                              <span className="truncate">{bb.name}</span>
                              {smashed && (
                                <span className="text-[9px] font-mono-num text-emerald-400 shrink-0">
                                  SMASHED
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {bb.district} · Billboard Jump
                            </div>
                          </div>
                          <span
                            className="w-3 h-2 shrink-0 rounded-[1px]"
                            style={{
                              backgroundColor: smashed ? '#10B981' : '#E62E2D',
                              border: '1px solid #F59E0B',
                            }}
                          />
                        </button>
                      );
                    })}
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

              {/* FAST TRAVEL · DISTRICTS & TUNNELS (BLOCKED DURING ACTIVE PURSUIT) */}
              {!customTrack && (
                <section className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-slate-400">
                      Fast Travel · Fairhaven Districts
                    </h4>
                    {isInActivePursuit && (
                      <span className="text-[9px] font-mono-num font-bold text-[#E62E2D] uppercase">
                        PURSUIT LOCK
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {districts.map((d) => (
                      <button
                        key={d.name}
                        disabled={isInActivePursuit}
                        onClick={() => onTeleport(d.x, d.z, d.name)}
                        className="text-left px-2.5 py-2 rounded-lg bg-[#0c121e] hover:bg-[#131d30] border border-slate-800 hover:border-[#00f0ff]/55 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] inline-block" />
                  Safehouse
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B] inline-block" />
                  Cooldown Shed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#00f0ff] inline-block" />
                  Route
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#ff007f] inline-block" />
                  Braking
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#E62E2D] inline-block" />
                  Speed Trap
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] inline-block" />
                  Drift Zone
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-400 inline-block" />
                  Metro Rail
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
