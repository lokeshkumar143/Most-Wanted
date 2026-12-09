import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gauge,
  Layers,
  Lock,
  MapPin,
  Palette,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import {
  BLACKLIST_RIVALS,
  CAR_SPECS,
  CHALLENGE_SERIES,
  DEFAULT_UPGRADES,
  RACE_EVENTS,
  UPGRADE_COSTS,
  UPGRADE_META,
  UPGRADE_TIERS,
  getCarSpec,
  getCarUnlockBounty,
  getComputedCarStats,
} from '../game/data';
import { getActiveCar, getRivalProgress } from '../game/career';
import type {
  BodyKitStyle,
  CarSpec,
  CarTier,
  CarUpgrades,
  CarVisuals,
  CareerState,
  ChallengeMission,
  FrontSplitterStyle,
  GarageCameraAngle,
  GarageFeedbackCue,
  HoodStyle,
  PaintFinish,
  RaceEvent,
  RimStyle,
  SpoilerStyle,
  UpgradeCategory,
  VinylStyle,
} from '../game/types';
import { BrandLogo } from './BrandLogo';
import { TopStatusStrip } from './TopStatusStrip';
import { TelemetryStatBars, type TelemetryMetricValues } from './TelemetryStatBars';

export type SafehouseTab =
  | 'garage'
  | 'dealership'
  | 'performance'
  | 'body'
  | 'blacklist'
  | 'challenges'
  | 'rapsheet';

type TopWorkspaceTab = 'garage' | 'blacklist' | 'challenges' | 'rapsheet';
type StudioSection = 'cars' | 'paint' | 'wheels' | 'aero' | 'tuning';
type TierFilter = 'all' | CarTier;

interface SafehouseModalProps {
  career: CareerState;
  initialTab?: SafehouseTab;
  onClose: () => void;
  onSelectCar: (instanceId: string) => void;
  onBuyCar: (specId: string, freeTestUnlock?: boolean) => void;
  onUpgradeCar: (
    instanceId: string,
    category: UpgradeCategory,
    mode: 'cash' | 'token' | 'set',
    targetLevel?: number,
  ) => void;
  onUpdateVisuals: (instanceId: string, patch: Partial<CarVisuals>) => void;
  onResetCarBuild: (instanceId: string) => void;
  onPreviewCar?: (
    spec: CarSpec,
    visuals: CarVisuals,
    upgrades?: CarUpgrades,
    cue?: GarageFeedbackCue,
  ) => void;
  onSetGarageCamera?: (angle: GarageCameraAngle) => void;
  onSetGarageAutoRotate?: (enabled: boolean) => void;
  onOrbitGarage?: (deltaYaw: number, deltaPitch: number) => void;
  onLaunchEvent: (event: RaceEvent) => void;
  onLaunchChallenge: (challenge: ChallengeMission) => void;
  onStartPursuit: () => void;
  onLaunchFinalEscape: () => void;
  onUiHover?: () => void;
  onUiConfirm?: () => void;
}

const PAINT_SWATCHES = [
  { name: 'Titanium Silver', hex: '#d8dee8' },
  { name: 'Pearl White', hex: '#f4f5f7' },
  { name: 'Obsidian Black', hex: '#14171f' },
  { name: 'Graphite Slate', hex: '#434a58' },
  { name: 'Apex Crimson', hex: '#e62e2d' },
  { name: 'Cobalt Blue', hex: '#1e50b8' },
  { name: 'Telemetry Amber', hex: '#f59e0b' },
  { name: 'Volt Lime', hex: '#9be818' },
  { name: 'Emerald GT', hex: '#0d9668' },
  { name: 'Cyan Pulse', hex: '#0ea5e9' },
  { name: 'Midnight Violet', hex: '#6328b8' },
  { name: 'Burnt Copper', hex: '#c8501c' },
];

const RIM_FINISH_SWATCHES = [
  { name: 'Brushed Alloy', hex: '#d4dce6' },
  { name: 'Satin Black', hex: '#181c24' },
  { name: 'Gunmetal', hex: '#525b6c' },
  { name: 'Forged Bronze', hex: '#b68b4c' },
  { name: 'Champagne Gold', hex: '#d8b454' },
  { name: 'Crimson Lip', hex: '#e62e2d' },
];

const CALIPER_SWATCHES = [
  { name: 'Apex Red', hex: '#e62e2d' },
  { name: 'Amber Carbon', hex: '#f59e0b' },
  { name: 'Emerald Track', hex: '#10b981' },
  { name: 'Steel Silver', hex: '#d8dee8' },
  { name: 'Cobalt Spec', hex: '#2563eb' },
];

const UNDERGLOW_SWATCHES = [
  { name: 'Off', hex: 'none' },
  { name: 'Apex Crimson', hex: '#e62e2d' },
  { name: 'Amber Glow', hex: '#f59e0b' },
  { name: 'Ice White', hex: '#f4f5f7' },
  { name: 'Cyan Pulse', hex: '#0ea5e9' },
  { name: 'Emerald', hex: '#10b981' },
];

function mapInitialTopTab(tab: SafehouseTab): TopWorkspaceTab {
  if (tab === 'blacklist') return 'blacklist';
  if (tab === 'challenges') return 'challenges';
  if (tab === 'rapsheet') return 'rapsheet';
  return 'garage';
}

function mapInitialStudioSection(tab: SafehouseTab): StudioSection {
  if (tab === 'performance') return 'tuning';
  if (tab === 'body') return 'paint';
  return 'cars';
}

function inferCarTier(specId: string): CarTier {
  const spec = getCarSpec(specId);
  if (spec.tier) return spec.tier;
  if (spec.baseTopSpeed >= 230) return 'hypercar';
  if (spec.baseTopSpeed >= 198) return 'supercar';
  if (spec.baseTopSpeed >= 165) return 'gt';
  return 'tuner';
}

function computeTelemetry(specId: string, upgrades: CarUpgrades): TelemetryMetricValues {
  const spec = getCarSpec(specId);
  const stats = getComputedCarStats(spec, upgrades);
  return {
    topSpeedMph: stats.topSpeed,
    accel: stats.accel,
    handling: stats.handling,
    nitrous: stats.nitrous,
  };
}

function getCameraForUpgrade(cat: UpgradeCategory): GarageCameraAngle {
  if (cat === 'nitrous') return 'exhaust';
  if (cat === 'brakes' || cat === 'tyres' || cat === 'suspension') return 'wheels';
  return 'hood';
}

function checkCarUnlocked(spec: CarSpec, career: CareerState): boolean {
  const reqBounty = getCarUnlockBounty(spec);
  return (
    spec.unlockRank >= career.currentTargetRank ||
    career.currentTargetRank === 0 ||
    career.bounty >= reqBounty
  );
}

export function SafehouseModal({
  career,
  initialTab = 'garage',
  onClose,
  onSelectCar,
  onBuyCar,
  onUpgradeCar,
  onUpdateVisuals,
  onResetCarBuild,
  onPreviewCar,
  onSetGarageCamera,
  onSetGarageAutoRotate,
  onOrbitGarage,
  onLaunchEvent,
  onLaunchChallenge,
  onStartPursuit,
  onLaunchFinalEscape,
  onUiHover,
  onUiConfirm,
}: SafehouseModalProps) {
  const activeCar = getActiveCar(career);

  const [topTab, setTopTab] = useState<TopWorkspaceTab>(() => mapInitialTopTab(initialTab));
  const [studioSection, setStudioSection] = useState<StudioSection>(() =>
    mapInitialStudioSection(initialTab),
  );
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [inspectedSpecId, setInspectedSpecId] = useState<string>(activeCar.specId);
  const [hoveredSpecId, setHoveredSpecId] = useState<string | null>(null);
  const [hoveredUpgradeCat, setHoveredUpgradeCat] = useState<UpgradeCategory | null>(null);
  const [selectedBlacklistRank, setSelectedBlacklistRank] = useState<number>(
    career.currentTargetRank || 15,
  );
  const [cameraAngle, setCameraAngle] = useState<GarageCameraAngle>('orbit');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [draggingStage, setDraggingStage] = useState(false);

  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const noteTimerRef = useRef<number | null>(null);

  const inspectedSpec = useMemo(() => getCarSpec(inspectedSpecId), [inspectedSpecId]);
  const inspectedOwned = useMemo(
    () => career.ownedCars.find((c) => c.specId === inspectedSpecId) ?? null,
    [career.ownedCars, inspectedSpecId],
  );
  const inspectedVisuals: CarVisuals = inspectedOwned
    ? inspectedOwned.visuals
    : inspectedSpec.defaultVisuals;
  const inspectedUpgrades: CarUpgrades = inspectedOwned
    ? inspectedOwned.upgrades
    : DEFAULT_UPGRADES;

  const currentTelemetry = useMemo(
    () => computeTelemetry(inspectedSpec.id, inspectedUpgrades),
    [inspectedSpec.id, inspectedUpgrades],
  );

  // Live hover comparison deltas for Car Lot AND Performance Upgrades
  const comparison = useMemo<{
    values: TelemetryMetricValues;
    label: string;
  } | null>(() => {
    if (studioSection === 'cars' && hoveredSpecId && hoveredSpecId !== inspectedSpec.id) {
      const hSpec = getCarSpec(hoveredSpecId);
      const hOwned = career.ownedCars.find((c) => c.specId === hoveredSpecId);
      return {
        values: computeTelemetry(hSpec.id, hOwned ? hOwned.upgrades : DEFAULT_UPGRADES),
        label: `${hSpec.brand} ${hSpec.name}`,
      };
    }
    if (studioSection === 'tuning' && hoveredUpgradeCat && inspectedOwned) {
      const lvl = inspectedUpgrades[hoveredUpgradeCat];
      if (lvl < 4) {
        const nextUpgrades: CarUpgrades = { ...inspectedUpgrades, [hoveredUpgradeCat]: lvl + 1 };
        return {
          values: computeTelemetry(inspectedSpec.id, nextUpgrades),
          label: `${UPGRADE_META[hoveredUpgradeCat].label} · ${UPGRADE_TIERS[lvl + 1]}`,
        };
      }
    }
    return null;
  }, [
    studioSection,
    hoveredSpecId,
    inspectedSpec.id,
    career.ownedCars,
    hoveredUpgradeCat,
    inspectedOwned,
    inspectedUpgrades,
  ]);

  const filteredSpecs = useMemo(() => {
    return CAR_SPECS.filter((s) => tierFilter === 'all' || inferCarTier(s.id) === tierFilter);
  }, [tierFilter]);

  const showNote = (text: string) => {
    setStatusNote(text);
    if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setStatusNote(null), 2200);
  };

  useEffect(() => {
    return () => {
      if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current);
    };
  }, []);

  const focusCamera = (angle: GarageCameraAngle) => {
    setCameraAngle(angle);
    onSetGarageCamera?.(angle);
    if (angle !== 'orbit') {
      setAutoRotate(false);
      onSetGarageAutoRotate?.(false);
    }
  };

  const handleSelectStudioSection = (sec: StudioSection) => {
    onUiConfirm?.();
    setStudioSection(sec);
    setHoveredSpecId(null);
    setHoveredUpgradeCat(null);
    if (sec === 'wheels') focusCamera('wheels');
    else if (sec === 'tuning') focusCamera('hood');
    else if (sec === 'paint') focusCamera('body');
    else if (sec === 'aero') focusCamera('front');
    else {
      setCameraAngle('orbit');
      onSetGarageCamera?.('orbit');
      setAutoRotate(true);
      onSetGarageAutoRotate?.(true);
    }
  };

  const inspectVehicle = (specId: string) => {
    onUiConfirm?.();
    setInspectedSpecId(specId);
    const owned = career.ownedCars.find((c) => c.specId === specId);
    const sp = getCarSpec(specId);
    onPreviewCar?.(
      sp,
      owned ? owned.visuals : sp.defaultVisuals,
      owned ? owned.upgrades : DEFAULT_UPGRADES,
      'carSwitch',
    );
  };

  const cycleInspectedCar = (dir: -1 | 1) => {
    if (filteredSpecs.length === 0) return;
    const idx = filteredSpecs.findIndex((s) => s.id === inspectedSpecId);
    const nextIdx = idx < 0 ? 0 : (idx + dir + filteredSpecs.length) % filteredSpecs.length;
    inspectVehicle(filteredSpecs[nextIdx].id);
  };

  const applyVisualChange = (
    patch: Partial<CarVisuals>,
    cue: GarageFeedbackCue,
    label: string,
    cam?: GarageCameraAngle,
  ) => {
    if (!inspectedOwned) return;
    onUiConfirm?.();
    onUpdateVisuals(inspectedOwned.instanceId, patch);
    onPreviewCar?.(
      inspectedSpec,
      { ...inspectedVisuals, ...patch },
      inspectedUpgrades,
      cue,
    );
    if (cam) focusCamera(cam);
    showNote(`APPLIED · ${label.toUpperCase()}`);
  };

  const applyUpgradeChange = (
    cat: UpgradeCategory,
    mode: 'cash' | 'token' | 'set',
    targetLevel?: number,
  ) => {
    if (!inspectedOwned) return;
    onUiConfirm?.();
    onUpgradeCar(inspectedOwned.instanceId, cat, mode, targetLevel);
    const nextLvl =
      mode === 'set' && targetLevel !== undefined
        ? targetLevel
        : Math.min(4, inspectedUpgrades[cat] + (mode === 'token' ? 2 : 1));
    const cam = getCameraForUpgrade(cat);
    focusCamera(cam);
    onPreviewCar?.(
      inspectedSpec,
      inspectedVisuals,
      { ...inspectedUpgrades, [cat]: nextLvl },
      'performance',
    );
    showNote(`${UPGRADE_META[cat].label.toUpperCase()} · ${UPGRADE_TIERS[nextLvl].toUpperCase()}`);
  };

  const handleBuyOrEquip = () => {
    onUiConfirm?.();
    if (inspectedOwned) {
      onSelectCar(inspectedOwned.instanceId);
      showNote(`EQUIPPED · ${inspectedSpec.brand.toUpperCase()} ${inspectedSpec.name.toUpperCase()}`);
      return;
    }
    const unlocked = checkCarUnlocked(inspectedSpec, career);
    if (!unlocked || career.cash < inspectedSpec.price) return;
    onBuyCar(inspectedSpec.id, false);
    onPreviewCar?.(inspectedSpec, inspectedSpec.defaultVisuals, DEFAULT_UPGRADES, 'carSwitch');
    showNote(`PURCHASED · ${inspectedSpec.brand.toUpperCase()} ${inspectedSpec.name.toUpperCase()}`);
  };

  const handleEquipAndDrive = () => {
    onUiConfirm?.();
    if (inspectedOwned && inspectedOwned.instanceId !== career.activeCarId) {
      onSelectCar(inspectedOwned.instanceId);
    }
    onClose();
  };

  const handleResetBuild = () => {
    if (!inspectedOwned) return;
    onUiConfirm?.();
    onResetCarBuild(inspectedOwned.instanceId);
    onPreviewCar?.(inspectedSpec, inspectedSpec.defaultVisuals, DEFAULT_UPGRADES, 'paint');
    focusCamera('body');
    showNote('FACTORY SPEC RESTORED');
  };

  const selectedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === selectedBlacklistRank) ?? BLACKLIST_RIVALS[0];
  const rivalProg = getRivalProgress(career, selectedRival);
  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);
  const isCurrentTarget = selectedRival.rank === career.currentTargetRank;

  const availableEvents = useMemo(
    () => RACE_EVENTS.filter((e) => !e.isBossEvent && e.unlockRank >= career.currentTargetRank),
    [career.currentTargetRank],
  );

  const unlockedInspected = checkCarUnlocked(inspectedSpec, career);
  const canAffordInspected = career.cash >= inspectedSpec.price;
  const isActiveEquipped =
    inspectedOwned !== null && inspectedOwned.instanceId === career.activeCarId;

  const cameraButtons: Array<{ id: GarageCameraAngle; label: string }> = [
    { id: 'orbit', label: 'ORBIT' },
    { id: 'body', label: '3/4 BODY' },
    { id: 'hood', label: 'HOOD' },
    { id: 'wheels', label: 'WHEELS' },
    { id: 'exhaust', label: 'EXHAUST' },
  ];

  const renderLockedNotice = () => (
    <div className="mb-3 px-4 py-2.5 glass-panel border-amber-500/30 flex items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 text-[#F59E0B]">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>
          Previewing showroom vehicle — purchase{' '}
          <strong className="text-[#F4F5F7]">
            {inspectedSpec.brand} {inspectedSpec.name}
          </strong>{' '}
          to unlock customization.
        </span>
      </div>
      {unlockedInspected && canAffordInspected && (
        <button
          type="button"
          onClick={handleBuyOrEquip}
          className="px-3 py-1 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.12em] chamfer-4 cursor-pointer shrink-0"
        >
          BUY ${inspectedSpec.price.toLocaleString()}
        </button>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden">
      {/* Top 48px Status Strip + Workspace Nav */}
      <TopStatusStrip
        alias={career.driverCallsign || 'PHANTOM'}
        currentRank={career.currentTargetRank}
        defeatedCount={career.defeatedRanks.length}
        cash={career.cash}
        heatLevel={activeCar.heatLevel || 1}
        leftSlot={
          <div className="flex items-center h-full gap-1">
            {(
              [
                { id: 'garage', label: 'SHOWROOM' },
                { id: 'blacklist', label: 'EVENTS' },
                { id: 'challenges', label: 'CHALLENGES' },
                { id: 'rapsheet', label: 'RAP SHEET' },
              ] as Array<{ id: TopWorkspaceTab; label: string }>
            ).map((t) => {
              const active = topTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onMouseEnter={() => onUiHover?.()}
                  onClick={() => {
                    onUiConfirm?.();
                    setTopTab(t.id);
                  }}
                  className={`relative h-full px-3 text-[11px] font-display font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                    active ? 'text-[#F4F5F7]' : 'text-[#8A909E] hover:text-[#F4F5F7]'
                  }`}
                >
                  {t.label}
                  {active && (
                    <span className="absolute bottom-0 inset-x-1 h-[2px] bg-[#E62E2D]" />
                  )}
                </button>
              );
            })}
          </div>
        }
        rightSlot={
          <div className="flex items-center h-full">
            <button
              type="button"
              onMouseEnter={() => onUiHover?.()}
              onClick={handleEquipAndDrive}
              className="h-full px-4 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>DRIVE</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiConfirm?.();
                onClose();
              }}
              className="h-full px-3.5 border-l border-white/10 text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors cursor-pointer"
              aria-label="Close Showroom"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {topTab === 'garage' ? (
        <div className="flex-1 min-h-0 flex flex-col justify-between">
          {/* UPPER OPEN LIVE-3D SHOWROOM STAGE */}
          <div
            className={`relative flex-1 min-h-[210px] pointer-events-auto select-none ${
              draggingStage ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
              setDraggingStage(true);
              setAutoRotate(false);
              onSetGarageAutoRotate?.(false);
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.lastX;
              const dy = e.clientY - dragRef.current.lastY;
              dragRef.current.lastX = e.clientX;
              dragRef.current.lastY = e.clientY;
              onOrbitGarage?.(dx * 0.0085, dy * 0.004);
            }}
            onPointerUp={() => {
              dragRef.current.active = false;
              setDraggingStage(false);
            }}
            onPointerLeave={() => {
              dragRef.current.active = false;
              setDraggingStage(false);
            }}
          >
            {/* Top-Left Editorial Vehicle Title */}
            <div className="absolute top-4 left-4 sm:left-6 z-10 pointer-events-auto animate-slide-right">
              <div className="glass-panel corner-brackets chamfer-4 px-4 py-3 min-w-[240px] max-w-[320px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BrandLogo brand={inspectedSpec.brand} size={22} />
                    <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E] truncate">
                      {inspectedSpec.brand} · {inferCarTier(inspectedSpec.id)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => cycleInspectedCar(-1)}
                      className="p-1 text-[#8A909E] hover:text-[#F4F5F7] border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
                      aria-label="Previous Vehicle"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => cycleInspectedCar(1)}
                      className="p-1 text-[#8A909E] hover:text-[#F4F5F7] border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
                      aria-label="Next Vehicle"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h2 className="mt-1.5 font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.04em] leading-none text-[#F4F5F7] truncate">
                  {inspectedSpec.name}
                </h2>

                <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.16em]">
                    {isActiveEquipped ? (
                      <span className="text-[#10B981]">ACTIVE VEHICLE</span>
                    ) : inspectedOwned ? (
                      <span className="text-[#F4F5F7]">IN SAFEHOUSE</span>
                    ) : unlockedInspected ? (
                      <span className="text-[#F59E0B]">
                        ${inspectedSpec.price.toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-[#8A909E]">
                        UNLOCKS AT #{String(inspectedSpec.unlockRank).padStart(2, '0')}
                      </span>
                    )}
                  </span>

                  {!isActiveEquipped && (
                    <button
                      type="button"
                      disabled={!inspectedOwned && (!unlockedInspected || !canAffordInspected)}
                      onClick={handleBuyOrEquip}
                      className={`px-3 py-1 font-display font-bold text-xs uppercase tracking-[0.12em] chamfer-4 transition-colors ${
                        inspectedOwned
                          ? 'bg-[#F4F5F7] text-[#0B0C0E] hover:bg-white cursor-pointer'
                          : unlockedInspected && canAffordInspected
                            ? 'bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] cursor-pointer'
                            : 'bg-white/10 text-[#8A909E] cursor-not-allowed'
                      }`}
                    >
                      {inspectedOwned ? 'EQUIP' : 'PURCHASE'}
                    </button>
                  )}
                </div>
              </div>

              {statusNote && (
                <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 glass-panel-dense chamfer-4 text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#F4F5F7] animate-fade-in">
                  <Check className="w-3 h-3 text-[#10B981]" />
                  <span>{statusNote}</span>
                </div>
              )}
            </div>

            {/* Top-Right Compact Translucent Performance Telemetry Card */}
            <div className="absolute top-4 right-4 sm:right-6 z-10 pointer-events-auto w-[240px] sm:w-[272px] glass-panel corner-brackets chamfer-4 px-4 py-3 animate-slide-left">
              <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-white/10">
                <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E]">
                  PERFORMANCE TELEMETRY
                </span>
                <Gauge className="w-3.5 h-3.5 text-[#E62E2D]" />
              </div>
              <TelemetryStatBars
                current={currentTelemetry}
                compare={comparison?.values ?? null}
                compareLabel={comparison?.label}
                compact
                segments={18}
              />
            </div>

            {/* Bottom-Center Discreet 3D Camera Focus Bar */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-auto flex items-center glass-panel chamfer-4 overflow-hidden">
              <div className="px-2.5 py-1.5 border-r border-white/10 text-[#8A909E] hidden sm:flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-[0.14em]">
                <Camera className="w-3 h-3" />
                <span>FOCUS</span>
              </div>
              {cameraButtons.map((btn) => {
                const active = cameraAngle === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onMouseEnter={() => onUiHover?.()}
                    onClick={() => {
                      onUiConfirm?.();
                      focusCamera(btn.id);
                    }}
                    className={`px-2.5 sm:px-3 py-1.5 text-[10px] font-mono-num uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E62E2D] text-[#F4F5F7] font-bold'
                        : 'text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const next = !autoRotate;
                  setAutoRotate(next);
                  onSetGarageAutoRotate?.(next);
                  if (next) {
                    setCameraAngle('orbit');
                    onSetGarageCamera?.('orbit');
                  }
                }}
                className="px-2.5 py-1.5 border-l border-white/10 text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer"
                title={autoRotate ? 'Pause Orbit' : 'Auto-Orbit'}
              >
                {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* LOWER SMOKED-GLASS CUSTOMIZATION DOCK */}
          <section className="pointer-events-auto glass-panel-dense border-t border-white/10 max-h-[45vh] flex flex-col animate-slide-up">
            <div className="px-4 sm:px-6 h-11 border-b border-white/10 flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
              <div className="flex items-center h-full gap-1">
                {(
                  [
                    { id: 'cars', label: 'ROSTER & CAR LOT', icon: Layers },
                    { id: 'paint', label: 'PAINT & VINYL', icon: Palette },
                    { id: 'wheels', label: 'WHEELS & BRAKES', icon: Sparkles },
                    { id: 'aero', label: 'BODY & AERO', icon: ShieldAlert },
                    { id: 'tuning', label: 'PERFORMANCE', icon: Wrench },
                  ] as Array<{ id: StudioSection; label: string; icon: typeof Layers }>
                ).map((s) => {
                  const Icon = s.icon;
                  const active = studioSection === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onMouseEnter={() => onUiHover?.()}
                      onClick={() => handleSelectStudioSection(s.id)}
                      className={`relative h-full px-3 sm:px-4 flex items-center gap-2 text-[11px] font-display font-bold uppercase tracking-[0.14em] whitespace-nowrap transition-colors cursor-pointer ${
                        active ? 'text-[#F4F5F7]' : 'text-[#8A909E] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#E62E2D]' : ''}`} />
                      <span>{s.label}</span>
                      {active && (
                        <span className="absolute bottom-0 inset-x-1 h-[2px] bg-[#E62E2D]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {studioSection === 'cars' && (
                <div className="hidden md:flex items-center gap-1">
                  {(['all', 'tuner', 'gt', 'supercar', 'hypercar'] as TierFilter[]).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTierFilter(tf)}
                      className={`px-2.5 py-1 text-[10px] font-mono-num uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                        tierFilter === tf
                          ? 'bg-white/12 text-[#F4F5F7]'
                          : 'text-[#8A909E] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              )}

              {studioSection !== 'cars' && inspectedOwned && (
                <button
                  type="button"
                  onClick={handleResetBuild}
                  className="inline-flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-[0.14em] text-[#8A909E] hover:text-[#F4F5F7] cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>RESET BUILD</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
              {studioSection === 'cars' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E]">
                    <span>HOVER ANY VEHICLE TO COMPARE TELEMETRY DELTAS LIVE</span>
                    <span>
                      {career.ownedCars.length} OWNED / {CAR_SPECS.length} CATALOG
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                    {filteredSpecs.map((sp) => {
                      const owned = career.ownedCars.some((c) => c.specId === sp.id);
                      const equipped = activeCar.specId === sp.id;
                      const selected = inspectedSpecId === sp.id;
                      const unlocked = checkCarUnlocked(sp, career);
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onMouseEnter={() => {
                            setHoveredSpecId(sp.id);
                            onUiHover?.();
                          }}
                          onMouseLeave={() => setHoveredSpecId(null)}
                          onClick={() => inspectVehicle(sp.id)}
                          className={`group text-left p-3 border transition-all duration-200 cursor-pointer chamfer-4 ${
                            selected
                              ? 'bg-white/[0.08] border-[#E62E2D] text-[#F4F5F7]'
                              : 'bg-white/[0.02] border-white/10 hover:border-white/25 hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <BrandLogo brand={sp.brand} size={20} />
                            <span className="font-mono-num text-[9px] uppercase tracking-[0.14em]">
                              {equipped ? (
                                <span className="text-[#10B981] font-bold">ACTIVE</span>
                              ) : owned ? (
                                <span className="text-[#F4F5F7]">OWNED</span>
                              ) : unlocked ? (
                                <span className="text-[#F59E0B]">
                                  ${(sp.price / 1000).toFixed(0)}K
                                </span>
                              ) : (
                                <span className="text-[#8A909E]">#{sp.unlockRank}</span>
                              )}
                            </span>
                          </div>
                          <div className="mt-2 font-display font-bold text-sm uppercase tracking-[0.04em] text-[#F4F5F7] truncate">
                            {sp.name}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-num text-[#8A909E]">
                            <span className="truncate">{sp.brand}</span>
                            <span>{sp.baseTopSpeed} MPH</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {studioSection === 'paint' && (
                <div>
                  {!inspectedOwned && renderLockedNotice()}
                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${
                      !inspectedOwned ? 'opacity-45 pointer-events-none' : ''
                    }`}
                  >
                    <div className="lg:col-span-6 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        BODY PAINT SWATCH
                      </div>
                      <div className="grid grid-cols-6 gap-2">
                        {PAINT_SWATCHES.map((sw) => {
                          const active =
                            inspectedVisuals.paintColor.toLowerCase() === sw.hex.toLowerCase();
                          return (
                            <button
                              key={sw.hex}
                              type="button"
                              title={sw.name}
                              onClick={() =>
                                applyVisualChange({ paintColor: sw.hex }, 'paint', sw.name, 'body')
                              }
                              className={`h-9 border transition-all cursor-pointer ${
                                active
                                  ? 'border-[#F4F5F7] ring-1 ring-[#E62E2D] scale-[1.03]'
                                  : 'border-white/15 hover:border-white/40'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-3 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        CLEARCOAT FINISH
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['gloss', 'metallic', 'matte', 'neon'] as PaintFinish[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() =>
                              applyVisualChange({ finish: f }, 'paint', `${f} finish`, 'body')
                            }
                            className={`py-2 text-xs font-display font-bold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
                              inspectedVisuals.finish === f
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-3 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        LIVERY &amp; VINYL
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Clean' },
                            { id: 'stripes', label: 'Racing' },
                            { id: 'm3gtr', label: 'M3 GTR' },
                            { id: 'flames', label: 'Street' },
                            { id: 'twotone', label: 'Two-Tone' },
                          ] as Array<{ id: VinylStyle; label: string }>
                        ).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange({ vinyl: v.id }, 'paint', v.label, 'side')
                            }
                            className={`py-1.5 text-[11px] font-display font-bold uppercase tracking-[0.1em] border transition-colors cursor-pointer ${
                              inspectedVisuals.vinyl === v.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {studioSection === 'wheels' && (
                <div>
                  {!inspectedOwned && renderLockedNotice()}
                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${
                      !inspectedOwned ? 'opacity-45 pointer-events-none' : ''
                    }`}
                  >
                    <div className="lg:col-span-4 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        FORGED RIM DESIGN
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'stock', label: 'Factory' },
                            { id: 'mesh', label: 'GT Mesh' },
                            { id: 'fiveSpoke', label: '5-Spoke' },
                            { id: 'deepDish', label: 'Deep Dish' },
                          ] as Array<{ id: RimStyle; label: string }>
                        ).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange({ rims: r.id }, 'wheels', r.label, 'wheels')
                            }
                            className={`py-2 text-xs font-display font-bold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
                              inspectedVisuals.rims === r.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-4 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        RIM FINISH
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {RIM_FINISH_SWATCHES.map((sw) => {
                          const active =
                            inspectedVisuals.rimColor.toLowerCase() === sw.hex.toLowerCase();
                          return (
                            <button
                              key={sw.hex}
                              type="button"
                              onClick={() =>
                                applyVisualChange({ rimColor: sw.hex }, 'wheels', sw.name, 'wheels')
                              }
                              className={`px-2.5 py-2 border flex items-center gap-2 text-[11px] transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/[0.08] border-[#E62E2D] text-[#F4F5F7]'
                                  : 'bg-white/[0.02] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                              }`}
                            >
                              <span
                                className="w-3 h-3 shrink-0 border border-white/30"
                                style={{ backgroundColor: sw.hex }}
                              />
                              <span className="truncate">{sw.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-4 space-y-2.5">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        BRAKE CALIPERS &amp; TINT
                      </div>
                      <div className="flex items-center gap-2">
                        {CALIPER_SWATCHES.map((c) => {
                          const active =
                            (inspectedVisuals.caliperColor ?? '#e62e2d').toLowerCase() ===
                            c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              title={c.name}
                              onClick={() =>
                                applyVisualChange(
                                  { caliperColor: c.hex },
                                  'wheels',
                                  c.name,
                                  'wheels',
                                )
                              }
                              className={`h-8 flex-1 border cursor-pointer ${
                                active
                                  ? 'border-[#F4F5F7] ring-1 ring-[#E62E2D]'
                                  : 'border-white/15 hover:border-white/40'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                      </div>
                      <div className="pt-1 flex items-center gap-3">
                        <span className="text-[10px] font-mono-num uppercase tracking-[0.14em] text-[#8A909E]">
                          TINT {Math.round(inspectedVisuals.windowTint * 100)}%
                        </span>
                        <input
                          type="range"
                          min={15}
                          max={88}
                          value={Math.round(inspectedVisuals.windowTint * 100)}
                          onChange={(e) =>
                            applyVisualChange(
                              { windowTint: Number(e.target.value) / 100 },
                              'paint',
                              `Tint ${e.target.value}%`,
                            )
                          }
                          className="flex-1 accent-[#E62E2D] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {studioSection === 'aero' && (
                <div>
                  {!inspectedOwned && renderLockedNotice()}
                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 ${
                      !inspectedOwned ? 'opacity-45 pointer-events-none' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        FRONT SPLITTER
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'stock', label: 'Stock' },
                            { id: 'carbon', label: 'Carbon' },
                            { id: 'race', label: 'Race' },
                          ] as Array<{ id: FrontSplitterStyle; label: string }>
                        ).map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange(
                                { frontSplitter: sp.id },
                                'frontAero',
                                `${sp.label} Splitter`,
                                'front',
                              )
                            }
                            className={`py-2 text-xs font-display font-bold uppercase tracking-[0.1em] border cursor-pointer ${
                              inspectedVisuals.frontSplitter === sp.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        REAR WING
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Clean' },
                            { id: 'lip', label: 'Ducktail' },
                            { id: 'gt', label: 'GT Wing' },
                            { id: 'drag', label: 'Track' },
                          ] as Array<{ id: SpoilerStyle; label: string }>
                        ).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange(
                                { spoiler: s.id },
                                'rearAero',
                                `${s.label} Wing`,
                                'exhaust',
                              )
                            }
                            className={`py-2 text-xs font-display font-bold uppercase tracking-[0.1em] border cursor-pointer ${
                              inspectedVisuals.spoiler === s.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        HOOD &amp; WIDEBODY
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'stock', label: 'Clean' },
                            { id: 'vented', label: 'Vented' },
                            { id: 'carbon', label: 'Carbon' },
                          ] as Array<{ id: HoodStyle; label: string }>
                        ).map((hd) => (
                          <button
                            key={hd.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange(
                                { hoodStyle: hd.id },
                                'hood',
                                `${hd.label} Hood`,
                                'hood',
                              )
                            }
                            className={`py-1.5 text-[11px] font-display font-bold uppercase tracking-[0.08em] border cursor-pointer ${
                              inspectedVisuals.hoodStyle === hd.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {hd.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'stock', label: 'Stock' },
                            { id: 'street', label: 'Street' },
                            { id: 'widebody', label: 'Wide' },
                          ] as Array<{ id: BodyKitStyle; label: string }>
                        ).map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() =>
                              applyVisualChange(
                                { bodyKit: k.id },
                                'bodyKit',
                                `${k.label} Kit`,
                                'body',
                              )
                            }
                            className={`py-1.5 text-[11px] font-display font-bold uppercase tracking-[0.08em] border cursor-pointer ${
                              inspectedVisuals.bodyKit === k.id
                                ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                                : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {k.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                        UNDERGLOW &amp; ROOF SCOOP
                      </div>
                      <div className="flex items-center gap-1.5">
                        {UNDERGLOW_SWATCHES.map((u) => {
                          const active = (inspectedVisuals.underglowColor ?? 'none') === u.hex;
                          return (
                            <button
                              key={u.hex}
                              type="button"
                              title={u.name}
                              onClick={() =>
                                applyVisualChange(
                                  { underglowColor: u.hex },
                                  'underglow',
                                  `Underglow ${u.name}`,
                                  'side',
                                )
                              }
                              className={`h-7 flex-1 border cursor-pointer ${
                                active
                                  ? 'border-[#F4F5F7] ring-1 ring-[#E62E2D]'
                                  : 'border-white/15 hover:border-white/40'
                              }`}
                              style={{
                                backgroundColor: u.hex === 'none' ? '#14171f' : u.hex,
                              }}
                            />
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applyVisualChange(
                            { roofScoop: !inspectedVisuals.roofScoop },
                            'bodyKit',
                            inspectedVisuals.roofScoop ? 'Roof Scoop Off' : 'Carbon Roof Scoop',
                            'hood',
                          )
                        }
                        className={`w-full py-1.5 text-[11px] font-display font-bold uppercase tracking-[0.12em] border cursor-pointer ${
                          inspectedVisuals.roofScoop
                            ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                            : 'bg-white/[0.03] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                        }`}
                      >
                        ROOF SCOOP · {inspectedVisuals.roofScoop ? 'INSTALLED' : 'OFF'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {studioSection === 'tuning' && (
                <div>
                  {!inspectedOwned && renderLockedNotice()}
                  <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E] mb-3">
                    <span>HOVER AN UPGRADE TO PREVIEW TELEMETRY GAINS LIVE</span>
                    <span>
                      BANK{' '}
                      <strong className="text-[#F4F5F7]">${career.cash.toLocaleString()}</strong>
                      {career.uniquePerfTokens > 0 && (
                        <span className="text-[#F59E0B] ml-2">
                          · {career.uniquePerfTokens} JUNKMAN TOKEN
                        </span>
                      )}
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 ${
                      !inspectedOwned ? 'opacity-45 pointer-events-none' : ''
                    }`}
                  >
                    {(Object.keys(UPGRADE_META) as UpgradeCategory[]).map((cat) => {
                      const meta = UPGRADE_META[cat];
                      const level = inspectedUpgrades[cat];
                      const isMax = level >= 4;
                      const nextCost = isMax ? 0 : UPGRADE_COSTS[level + 1];
                      const canAfford = career.cash >= nextCost;
                      return (
                        <div
                          key={cat}
                          onMouseEnter={() => {
                            setHoveredUpgradeCat(cat);
                            onUiHover?.();
                            focusCamera(getCameraForUpgrade(cat));
                          }}
                          onMouseLeave={() => setHoveredUpgradeCat(null)}
                          className="p-3 bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-white/25 transition-colors flex flex-col justify-between gap-2.5 chamfer-4"
                        >
                          <div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-display font-bold text-base uppercase tracking-[0.06em] text-[#F4F5F7]">
                                {meta.label}
                              </span>
                              <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#F59E0B]">
                                {UPGRADE_TIERS[level]}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8A909E] mt-0.5">{meta.effect}</div>
                            <div className="mt-2 flex items-center gap-1">
                              {UPGRADE_TIERS.map((tier, idx) => (
                                <button
                                  key={tier}
                                  type="button"
                                  title={`Set ${meta.label} to ${tier}`}
                                  onClick={() =>
                                    inspectedOwned &&
                                    idx < level &&
                                    applyUpgradeChange(cat, 'set', idx)
                                  }
                                  className={`h-1.5 flex-1 transition-colors ${
                                    idx <= level
                                      ? 'bg-[#E62E2D] cursor-pointer'
                                      : 'bg-white/12 cursor-default'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-1.5">
                            {isMax ? (
                              <span className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#10B981] font-bold">
                                MAX SPEC
                              </span>
                            ) : (
                              <>
                                {career.uniquePerfTokens > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => applyUpgradeChange(cat, 'token')}
                                    className="px-2 py-1 bg-[#F59E0B] text-[#0B0C0E] font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                                  >
                                    TOKEN
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => applyUpgradeChange(cat, 'cash')}
                                  className={`px-2.5 py-1 font-mono-num text-[10px] font-bold uppercase tracking-[0.1em] transition-colors ${
                                    canAfford
                                      ? 'bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] cursor-pointer'
                                      : 'bg-white/[0.06] text-[#8A909E] cursor-not-allowed'
                                  }`}
                                >
                                  {UPGRADE_TIERS[level + 1]} · ${nextCost.toLocaleString()}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="pointer-events-auto flex-1 min-h-0 bg-[#0B0C0E]/92 backdrop-blur-xl overflow-y-auto animate-fade-in">
          <div className="max-w-6xl mx-auto p-6 space-y-6">
            {topTab === 'blacklist' && (
              <>
                {career.finalEscapeActive && !career.finalEscapeDone && (
                  <div className="p-5 glass-panel corner-brackets chamfer-4 border-[#E62E2D]/50 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[#E62E2D]">
                        FINAL PURSUIT · HEAT 6
                      </div>
                      <h3 className="font-display font-bold text-2xl uppercase tracking-[0.06em] text-[#F4F5F7]">
                        THE OLD BRIDGE ESCAPE
                      </h3>
                      <p className="text-xs text-[#8A909E] mt-1 max-w-lg">
                        Mia returned your M3 GTR keys. Outrun Sgt. Cross across Fairhaven City and jump
                        the Old Broken Bridge.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onLaunchFinalEscape}
                      className="px-5 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 cursor-pointer"
                    >
                      LAUNCH ESCAPE
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-5 space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {BLACKLIST_RIVALS.map((r) => {
                      const defeated = career.defeatedRanks.includes(r.rank);
                      const current = r.rank === career.currentTargetRank;
                      const selected = r.rank === selectedBlacklistRank;
                      const rSpec = getCarSpec(r.carSpecId);
                      return (
                        <button
                          key={r.rank}
                          type="button"
                          onClick={() => setSelectedBlacklistRank(r.rank)}
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-white/[0.08] border-[#E62E2D] text-[#F4F5F7]'
                              : 'bg-white/[0.02] border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`font-mono-num font-bold text-xs w-6 shrink-0 ${
                                selected || current ? 'text-[#E62E2D]' : 'text-[#8A909E]'
                              }`}
                            >
                              #{String(r.rank).padStart(2, '0')}
                            </span>
                            <BrandLogo brand={rSpec.brand} size={20} />
                            <div className="truncate">
                              <span className="font-display font-bold uppercase text-sm text-[#F4F5F7]">
                                {r.name}
                              </span>
                              <span className="text-[#8A909E] ml-2 text-[11px]">
                                {rSpec.brand} {rSpec.name}
                              </span>
                            </div>
                          </div>
                          <span className="font-mono-num text-[10px] uppercase tracking-[0.12em] shrink-0">
                            {defeated ? (
                              <span className="text-[#10B981]">CLEARED</span>
                            ) : current ? (
                              <span className="text-[#E62E2D]">ACTIVE</span>
                            ) : (
                              <span className="text-[#8A909E]">LOCKED</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="md:col-span-7 glass-panel corner-brackets chamfer-4 p-5 flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      {!isDefeated && !isCurrentTarget && (
                        <div className="px-3 py-2 bg-[#E62E2D]/14 border border-[#E62E2D]/40 flex items-center gap-2 font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F5F7]">
                          <Lock className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
                          <span>
                            DEFEAT RIVAL #{String(Math.max(1, career.currentTargetRank)).padStart(2, '0')} TO UNLOCK THIS DOSSIER
                          </span>
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#E62E2D]">
                            BLACKLIST #{String(selectedRival.rank).padStart(2, '0')} ·{' '}
                            {selectedRival.territoryLabel || selectedRival.district}
                          </div>
                          <h3 className="font-display font-bold text-3xl uppercase tracking-[0.04em] text-[#F4F5F7] mt-0.5">
                            {selectedRival.name}
                          </h3>
                          <div className="text-xs text-[#8A909E] mt-0.5">
                            {selectedRival.alias} · {getCarSpec(selectedRival.carSpecId).brand}{' '}
                            {getCarSpec(selectedRival.carSpecId).name}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] block tabular-nums ${
                              isDefeated || rivalProg.canChallenge ? 'text-[#10B981]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {isDefeated
                              ? 'DEFEATED'
                              : `${rivalProg.overallMetCount} / ${rivalProg.overallTotalCount} REQUIREMENTS MET`}
                          </span>
                          <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E]">
                            {selectedRival.rank === 1
                              ? '5-RACE FINALE'
                              : `${selectedRival.bossEvents.length}-RACE SERIES`}
                          </span>
                        </div>
                      </div>

                      {/* Section 1: Required Qualifying Races */}
                      <div className="pt-3 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                          <span className="text-[#F4F5F7] font-bold">01. Required Qualifying Races</span>
                          <span className={rivalProg.qualifyingMet ? 'text-[#10B981] font-bold' : 'text-[#F59E0B] font-bold'}>
                            {rivalProg.qualifyingDone} / {rivalProg.qualifyingRequired} COMPLETED
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {rivalProg.qualifyingRaces.map((item) => {
                            const lockedPreview = !isDefeated && !isCurrentTarget;
                            return (
                              <button
                                key={item.event.id}
                                type="button"
                                disabled={lockedPreview}
                                onClick={() => onLaunchEvent(item.event)}
                                className={`w-full px-3 py-2 border text-left transition-colors chamfer-4 ${
                                  item.completed
                                    ? 'bg-[#10B981]/[0.07] border-[#10B981]/45'
                                    : lockedPreview
                                      ? 'bg-white/[0.02] border-white/10 opacity-70 cursor-not-allowed'
                                      : 'bg-white/[0.03] border-white/15 hover:border-[#E62E2D]/75 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                                  <span style={{ color: item.categoryAccent }} className="font-bold uppercase">
                                    {item.categoryShort} · <span className="text-[#8A909E] font-normal">{item.districtLabel}</span>
                                  </span>
                                  <span className="text-[#F59E0B] tabular-nums">
                                    +${item.event.cashReward.toLocaleString()} · +{item.event.bountyReward.toLocaleString()} BTY
                                  </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2">
                                  <span className="font-display font-bold text-sm uppercase text-[#F4F5F7] truncate">
                                    {item.event.name}
                                  </span>
                                  <span
                                    className={`font-mono-num text-[10px] font-bold shrink-0 ${
                                      item.completed
                                        ? 'text-[#10B981]'
                                        : lockedPreview
                                          ? 'text-[#8A909E]'
                                          : 'text-[#F59E0B]'
                                    }`}
                                  >
                                    {item.completed
                                      ? '[✓] COMPLETED'
                                      : lockedPreview
                                        ? 'LOCKED'
                                        : '[ ] PENDING — CLICK TO RACE'}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Section 2: Required Stunt / Pursuit Milestones */}
                      <div className="pt-3 border-t border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                          <span className="text-[#F4F5F7] font-bold">02. Stunt &amp; Pursuit Milestones</span>
                          <span className={rivalProg.milestonesMet ? 'text-[#10B981] font-bold' : 'text-[#F59E0B] font-bold'}>
                            {rivalProg.milestonesDone} / {rivalProg.milestonesRequired} CLEARED
                          </span>
                        </div>
                        {rivalProg.milestoneChecklist.map((ms) => (
                          <div
                            key={ms.id}
                            className="flex items-center justify-between gap-2 text-[11px] font-mono-num"
                          >
                            <span className={ms.done ? 'text-[#10B981] truncate' : 'text-[#CBD5E1] truncate'}>
                              {ms.done ? '[✓] ' : '[ ] '}
                              {ms.label}
                            </span>
                            <span className={`tabular-nums shrink-0 ${ms.done ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                              {ms.currentText} / {ms.targetText}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Section 3: Required Police Bounty */}
                      <div className="pt-3 border-t border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                          <span className="text-[#F4F5F7] font-bold">03. Required Police Bounty</span>
                          <span className={`tabular-nums font-bold ${rivalProg.bountyMet ? 'text-[#10B981]' : 'text-[#F4F5F7]'}`}>
                            {rivalProg.bountyCurrent.toLocaleString()} / {rivalProg.bountyRequired.toLocaleString()} BTY
                          </span>
                        </div>
                        <div className="grid grid-cols-20 gap-[2px]">
                          {Array.from({ length: 20 }, (_, i) => {
                            const filled =
                              i <
                              Math.round(
                                Math.min(1, rivalProg.bountyCurrent / Math.max(1, rivalProg.bountyRequired)) *
                                  20,
                              );
                            return (
                              <div
                                key={i}
                                className={`h-2 ${
                                  filled
                                    ? rivalProg.bountyMet
                                      ? 'bg-[#10B981]'
                                      : 'bg-[#F59E0B]'
                                    : 'bg-white/10'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
                      {isCurrentTarget && rivalProg.canChallenge ? (
                        <button
                          type="button"
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="w-full py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.12em] chamfer-4 cursor-pointer"
                        >
                          CHALLENGE RIVAL #{String(selectedRival.rank).padStart(2, '0')} — DIRECT BOSS RACE
                        </button>
                      ) : isCurrentTarget ? (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono-num font-bold text-[#CBD5E1] uppercase">
                              COMPLETE ALL REQUIREMENTS TO UNLOCK BOSS RACE
                            </div>
                            <div className="text-[10px] font-mono-num text-[#F59E0B] tabular-nums">
                              {rivalProg.remainingSummary}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onStartPursuit}
                            className="px-4 py-2 border border-[#E62E2D]/60 text-[#F4F5F7] hover:bg-[#E62E2D] font-display font-bold text-xs uppercase tracking-[0.14em] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            <span>START PURSUIT</span>
                          </button>
                        </div>
                      ) : isDefeated ? (
                        <button
                          type="button"
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="w-full py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] cursor-pointer"
                        >
                          REMATCH RIVAL #{String(selectedRival.rank).padStart(2, '0')} — DIRECT BOSS RACE
                        </button>
                      ) : (
                        <span className="text-xs font-mono-num text-[#8A909E] uppercase">
                          DEFEAT RIVAL #{String(Math.max(1, career.currentTargetRank)).padStart(2, '0')} TO UNLOCK THIS DOSSIER
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                    <h3 className="font-display font-bold text-lg uppercase tracking-[0.08em] text-[#F4F5F7]">
                      STREET EVENTS
                    </h3>
                    <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E]">
                      CIRCUIT · SPRINT · DRAG · SPEEDTRAP · TOLLBOOTH · KNOCKOUT
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {availableEvents.map((ev) => {
                      const won = career.completedEventIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onLaunchEvent(ev)}
                          className="group flex items-center justify-between gap-3 p-3.5 bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 hover:border-[#E62E2D]/60 text-left transition-colors cursor-pointer chamfer-4"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[10px] font-mono-num uppercase">
                              <span className="text-[#E62E2D] font-bold">{ev.type}</span>
                              <span className="text-white/20">/</span>
                              <span className="text-[#8A909E]">{ev.district}</span>
                              {won && <span className="text-[#10B981]">· WON</span>}
                            </div>
                            <div className="font-display font-bold text-base uppercase text-[#F4F5F7] truncate mt-0.5">
                              {ev.name}
                            </div>
                            <div className="text-[11px] font-mono-num text-[#8A909E] mt-0.5">
                              <span className="text-[#F4F5F7]">
                                ${ev.cashReward.toLocaleString()}
                              </span>{' '}
                              · +{ev.bountyReward.toLocaleString()} BTY
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#8A909E] group-hover:text-[#E62E2D] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {topTab === 'challenges' && (
              <div className="space-y-3">
                <div className="text-xs text-[#8A909E]">
                  Preset-vehicle pursuit &amp; tollbooth challenges across Heat 1–6.
                </div>
                {CHALLENGE_SERIES.map((ch) => {
                  const done = career.completedChallengeIds.includes(ch.id);
                  const spec = getCarSpec(ch.carSpecId);
                  return (
                    <div
                      key={ch.id}
                      className="p-4 glass-panel chamfer-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 max-w-xl">
                        <div className="w-10 h-10 border border-white/10 bg-white/[0.03] flex items-center justify-center shrink-0">
                          <BrandLogo brand={spec.brand} size={26} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-[10px] font-mono-num uppercase tracking-[0.14em]">
                            <span className="text-[#E62E2D] font-bold">#{ch.number}</span>
                            <span className="text-white/20">/</span>
                            <span className="text-[#F59E0B]">HEAT {ch.startHeat}</span>
                            <span className="text-white/20">/</span>
                            <span className="text-[#8A909E]">
                              {spec.brand} {spec.name}
                            </span>
                            {done && <span className="text-[#10B981]">· CLEARED</span>}
                          </div>
                          <div className="font-display font-bold text-lg uppercase text-[#F4F5F7] mt-0.5">
                            {ch.title}
                          </div>
                          <div className="text-xs text-[#8A909E]">{ch.description}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunchChallenge(ch)}
                        className="px-5 py-2 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] chamfer-4 cursor-pointer"
                      >
                        LAUNCH
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {topTab === 'rapsheet' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 font-mono-num">
                  {[
                    {
                      label: 'TOTAL BOUNTY',
                      value: career.rapSheet.totalBounty.toLocaleString(),
                      accent: 'text-[#F59E0B]',
                    },
                    {
                      label: 'BEST PURSUIT',
                      value: career.rapSheet.highestSingleBounty.toLocaleString(),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'COST TO STATE',
                      value: `$${career.rapSheet.totalCostToState.toLocaleString()}`,
                      accent: 'text-[#E62E2D]',
                    },
                    {
                      label: 'PURSUITS EVADED',
                      value: String(career.rapSheet.pursuitsEvaded),
                      accent: 'text-[#10B981]',
                    },
                    {
                      label: 'TIMES BUSTED',
                      value: String(career.rapSheet.timesBusted),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'UNITS DISABLED',
                      value: String(career.rapSheet.copsDisabled),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'ROADBLOCKS',
                      value: String(career.rapSheet.roadblocksDodged),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'SPIKE STRIPS',
                      value: String(career.rapSheet.spikeStripsEvaded),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'INFRACTIONS',
                      value: String(career.rapSheet.totalInfractions),
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'LONGEST CHASE',
                      value: `${career.rapSheet.longestPursuitSec}S`,
                      accent: 'text-[#F4F5F7]',
                    },
                    {
                      label: 'RACES WON',
                      value: `${career.rapSheet.racesWon} / ${career.rapSheet.racesEntered}`,
                      accent: 'text-[#10B981]',
                    },
                    {
                      label: 'TOP SPEED',
                      value: `${career.rapSheet.topSpeedMph} MPH`,
                      accent: 'text-[#F4F5F7]',
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="p-4 glass-panel chamfer-4">
                      <div className="text-[10px] tracking-[0.16em] text-[#8A909E]">{stat.label}</div>
                      <div className={`text-xl font-bold mt-1.5 ${stat.accent}`}>{stat.value}</div>
                    </div>
                  ))}
                </div>

                <div className="p-4 glass-panel chamfer-4 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#8A909E] font-mono-num uppercase tracking-[0.14em]">
                    <Trophy className="w-4 h-4 text-[#E62E2D]" />
                    <span>
                      BLACKLIST DEFEATED:{' '}
                      <strong className="text-[#F4F5F7]">{career.defeatedRanks.length} / 15</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleEquipAndDrive}
                    className="px-4 py-2 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] chamfer-4 flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>RETURN TO STREETS</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
