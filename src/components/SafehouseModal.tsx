import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Flame,
  Gauge,
  Lock,
  MapPin,
  Move,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { getActiveCar, getRivalProgress, normalizeCarVisuals } from '../game/career';
import {
  BLACKLIST_RIVALS,
  CALIPER_SWATCHES,
  CAR_SPECS,
  CAR_TIER_LABELS,
  CHALLENGE_SERIES,
  DEFAULT_UPGRADES,
  getCarSpec,
  getCarTier,
  getCarUnlockBounty,
  getComputedCarStats,
  PAINT_SWATCHES,
  RACE_EVENTS,
  RIM_SWATCHES,
  UNDERGLOW_SWATCHES,
  UPGRADE_COSTS,
  UPGRADE_META,
  UPGRADE_TIERS,
} from '../game/data';
import type {
  BodyKitStyle,
  CareerState,
  CarSpec,
  CarTier,
  CarUpgrades,
  CarVisuals,
  ChallengeMission,
  FrontSplitterStyle,
  GarageCameraAngle,
  GarageFeedbackCue,
  HoodStyle,
  OwnedCar,
  PaintFinish,
  RaceEvent,
  RimStyle,
  SpoilerStyle,
  UpgradeCategory,
  VinylStyle,
} from '../game/types';
import { BrandLogo } from './BrandLogo';

export type SafehouseTab =
  | 'blacklist'
  | 'garage'
  | 'performance'
  | 'body'
  | 'dealership'
  | 'challenges'
  | 'rapsheet';

type StudioSection = 'roster' | 'paint' | 'wheels' | 'aero' | 'tuning';
type RosterOwnershipFilter = 'all' | 'unlocked' | 'locked';
type RosterTierFilter = 'all' | CarTier;

interface LiveChangeToast {
  id: number;
  category: string;
  detail: string;
  accentHex?: string;
}

interface StatDeltaFlash {
  topSpeed: number;
  accel: number;
  handling: number;
  nitrous: number;
}

interface SafehouseModalProps {
  career: CareerState;
  initialTab: SafehouseTab;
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
  onPreviewCar: (
    spec: CarSpec,
    visuals: CarVisuals,
    upgrades?: CarUpgrades,
    cue?: GarageFeedbackCue,
  ) => void;
  onSetGarageCamera: (angle: GarageCameraAngle) => void;
  onSetGarageAutoRotate: (enabled: boolean) => void;
  onOrbitGarage: (deltaYaw: number, deltaPitch: number) => void;
  onLaunchEvent: (event: RaceEvent) => void;
  onLaunchChallenge: (challenge: ChallengeMission) => void;
  onStartPursuit: () => void;
  onLaunchFinalEscape: () => void;
}

function initialTopTab(tab: SafehouseTab): 'studio' | 'blacklist' | 'challenges' | 'rapsheet' {
  if (tab === 'blacklist' || tab === 'challenges' || tab === 'rapsheet') return tab;
  return 'studio';
}

function initialStudioSection(tab: SafehouseTab): StudioSection {
  if (tab === 'body') return 'paint';
  if (tab === 'performance') return 'tuning';
  return 'roster';
}

function countCarModifications(spec: CarSpec, owned: OwnedCar | null): number {
  if (!owned) return 0;
  const stockVis = normalizeCarVisuals(spec.defaultVisuals, spec.id);
  const curVis = normalizeCarVisuals(owned.visuals, spec.id);
  let mods = 0;
  if (curVis.paintColor !== stockVis.paintColor) mods++;
  if (curVis.secondaryColor !== stockVis.secondaryColor) mods++;
  if (curVis.finish !== stockVis.finish) mods++;
  if (curVis.vinyl !== stockVis.vinyl) mods++;
  if (curVis.bodyKit !== stockVis.bodyKit) mods++;
  if (curVis.frontSplitter !== stockVis.frontSplitter) mods++;
  if (curVis.hoodStyle !== stockVis.hoodStyle) mods++;
  if (curVis.spoiler !== stockVis.spoiler) mods++;
  if (curVis.rims !== stockVis.rims) mods++;
  if (curVis.rimColor !== stockVis.rimColor) mods++;
  if (curVis.caliperColor !== stockVis.caliperColor) mods++;
  if (curVis.underglowColor !== stockVis.underglowColor) mods++;
  if (Math.abs(curVis.windowTint - stockVis.windowTint) > 0.02) mods++;
  if (curVis.roofScoop !== stockVis.roofScoop) mods++;
  for (const cat of Object.keys(DEFAULT_UPGRADES) as UpgradeCategory[]) {
    if (owned.upgrades[cat] !== DEFAULT_UPGRADES[cat]) mods++;
  }
  return mods;
}

export function SafehouseModal({
  career,
  initialTab,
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
}: SafehouseModalProps) {
  const activeCar = getActiveCar(career);

  const [topTab, setTopTab] = useState<'studio' | 'blacklist' | 'challenges' | 'rapsheet'>(() =>
    initialTopTab(initialTab),
  );
  const [studioSection, setStudioSection] = useState<StudioSection>(() =>
    initialStudioSection(initialTab),
  );
  const [ownershipFilter, setOwnershipFilter] = useState<RosterOwnershipFilter>(
    initialTab === 'dealership' ? 'locked' : 'all',
  );
  const [tierFilter, setTierFilter] = useState<RosterTierFilter>('all');
  const [cameraAngle, setCameraAngle] = useState<GarageCameraAngle>('orbit');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [compareStock, setCompareStock] = useState<boolean>(false);
  const [inspectedSpecId, setInspectedSpecId] = useState<string>(activeCar.specId);
  const [selectedBlacklistRank, setSelectedBlacklistRank] = useState<number>(
    career.currentTargetRank > 0 ? career.currentTargetRank : 1,
  );
  const [changeToast, setChangeToast] = useState<LiveChangeToast | null>(null);
  const [statFlash, setStatFlash] = useState<StatDeltaFlash | null>(null);

  const pendingCueRef = useRef<GarageFeedbackCue | undefined>(undefined);
  const toastTimerRef = useRef<number | null>(null);
  const statFlashTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const pushToast = useCallback((category: string, detail: string, accentHex?: string) => {
    setChangeToast({ id: Date.now(), category, detail, accentHex });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setChangeToast(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (statFlashTimerRef.current) window.clearTimeout(statFlashTimerRef.current);
    };
  }, []);

  // Map owned cars by specId (prefer equipped instance if multiple)
  const ownedBySpecId = useMemo(() => {
    const map = new Map<string, OwnedCar>();
    for (const c of career.ownedCars) {
      if (!map.has(c.specId) || c.instanceId === career.activeCarId) {
        map.set(c.specId, c);
      }
    }
    return map;
  }, [career.ownedCars, career.activeCarId]);

  const inspectedSpec = getCarSpec(inspectedSpecId);
  const inspectedOwned = ownedBySpecId.get(inspectedSpecId) ?? null;
  const inspectedIndex = useMemo(
    () => Math.max(0, CAR_SPECS.findIndex((c) => c.id === inspectedSpecId)),
    [inspectedSpecId],
  );

  const stockVisuals = useMemo(
    () => normalizeCarVisuals(inspectedSpec.defaultVisuals, inspectedSpec.id),
    [inspectedSpec],
  );
  const customVisuals = useMemo(
    () =>
      inspectedOwned
        ? normalizeCarVisuals(inspectedOwned.visuals, inspectedSpec.id)
        : stockVisuals,
    [inspectedOwned, inspectedSpec, stockVisuals],
  );
  const customUpgrades = inspectedOwned ? inspectedOwned.upgrades : DEFAULT_UPGRADES;

  const modificationCount = useMemo(
    () => countCarModifications(inspectedSpec, inspectedOwned),
    [inspectedSpec, inspectedOwned],
  );
  const isModified = modificationCount > 0;
  const isComparingStock = compareStock && isModified;

  // Displayed visuals & upgrades respect live Stock Preview comparison toggle
  const inspectedVisuals = isComparingStock ? stockVisuals : customVisuals;
  const inspectedUpgrades = isComparingStock ? DEFAULT_UPGRADES : customUpgrades;

  const stockStats = useMemo(
    () => getComputedCarStats(inspectedSpec, DEFAULT_UPGRADES),
    [inspectedSpec],
  );
  const customStats = useMemo(
    () => getComputedCarStats(inspectedSpec, customUpgrades),
    [inspectedSpec, customUpgrades],
  );
  const inspectedStats = isComparingStock ? stockStats : customStats;
  const inspectedTier = getCarTier(inspectedSpec);
  const isInspectedEquipped = !!inspectedOwned && inspectedOwned.instanceId === career.activeCarId;

  const inspectedUnlockBounty = getCarUnlockBounty(inspectedSpec);
  const inspectedRankMet =
    inspectedSpec.unlockRank >= career.currentTargetRank ||
    career.currentTargetRank === 0 ||
    career.bounty >= inspectedUnlockBounty;
  const canBuyInspected = !inspectedOwned && inspectedRankMet && career.cash >= inspectedSpec.price;

  // Keep live 3D turntable synchronized with inspected car, upgrades & cue
  useEffect(() => {
    const cue = pendingCueRef.current;
    pendingCueRef.current = undefined;
    onPreviewCar(inspectedSpec, inspectedVisuals, inspectedUpgrades, cue);
  }, [inspectedSpec, inspectedVisuals, inspectedUpgrades, onPreviewCar]);

  useEffect(() => {
    onSetGarageCamera(cameraAngle);
  }, [cameraAngle, onSetGarageCamera]);

  useEffect(() => {
    onSetGarageAutoRotate(autoRotate);
  }, [autoRotate, onSetGarageAutoRotate]);

  const handleInspectSpec = useCallback(
    (spec: CarSpec) => {
      if (spec.id === inspectedSpecId) return;
      setCompareStock(false);
      pendingCueRef.current = 'carSwitch';
      setInspectedSpecId(spec.id);
      pushToast('Showcase', `${spec.brand} ${spec.name}`, spec.defaultVisuals.paintColor);
    },
    [inspectedSpecId, pushToast],
  );

  const handleStepCar = useCallback(
    (delta: number) => {
      const nextIdx = (inspectedIndex + delta + CAR_SPECS.length) % CAR_SPECS.length;
      handleInspectSpec(CAR_SPECS[nextIdx]);
    },
    [inspectedIndex, handleInspectSpec],
  );

  const applyVisualChange = useCallback(
    (
      patch: Partial<CarVisuals>,
      cue: GarageFeedbackCue,
      toastCategory: string,
      toastDetail: string,
      accentHex?: string,
      focusCamera?: GarageCameraAngle,
    ) => {
      if (!inspectedOwned) return;
      if (compareStock) setCompareStock(false);
      pendingCueRef.current = cue;
      if (focusCamera) setCameraAngle(focusCamera);
      onUpdateVisuals(inspectedOwned.instanceId, patch);
      pushToast(toastCategory, toastDetail, accentHex);
    },
    [inspectedOwned, compareStock, onUpdateVisuals, pushToast],
  );

  const applyUpgradeChange = useCallback(
    (cat: UpgradeCategory, mode: 'cash' | 'token' | 'set', targetLevel?: number) => {
      if (!inspectedOwned) return;
      const prevLevel = inspectedOwned.upgrades[cat];
      const nextLevel =
        mode === 'set' && typeof targetLevel === 'number'
          ? Math.max(0, Math.min(prevLevel, targetLevel))
          : mode === 'token'
            ? Math.min(4, prevLevel + 2)
            : Math.min(4, prevLevel + 1);
      if (nextLevel === prevLevel) return;

      const beforeStats = getComputedCarStats(inspectedSpec, inspectedOwned.upgrades);
      const predictedUpgrades: CarUpgrades = { ...inspectedOwned.upgrades, [cat]: nextLevel };
      const afterStats = getComputedCarStats(inspectedSpec, predictedUpgrades);

      if (compareStock) setCompareStock(false);
      pendingCueRef.current = 'performance';
      if (cat === 'nitrous' || cat === 'turbo' || cat === 'engine') {
        setCameraAngle('rear');
      } else if (cat === 'brakes' || cat === 'tyres' || cat === 'suspension') {
        setCameraAngle('side');
      }
      onUpgradeCar(inspectedOwned.instanceId, cat, mode, targetLevel);

      const deltaLevels = nextLevel - prevLevel;
      const meta = UPGRADE_META[cat];
      pushToast(
        'Performance',
        `${meta.label}: ${UPGRADE_TIERS[nextLevel]} (${deltaLevels > 0 ? `+${deltaLevels}` : deltaLevels})`,
        '#c8ff00',
      );

      setStatFlash({
        topSpeed: afterStats.topSpeed - beforeStats.topSpeed,
        accel: afterStats.accel - beforeStats.accel,
        handling: afterStats.handling - beforeStats.handling,
        nitrous: afterStats.nitrous - beforeStats.nitrous,
      });
      if (statFlashTimerRef.current) window.clearTimeout(statFlashTimerRef.current);
      statFlashTimerRef.current = window.setTimeout(() => setStatFlash(null), 2400);
    },
    [inspectedOwned, inspectedSpec, compareStock, onUpgradeCar, pushToast],
  );

  const handleResetBuildWithFeedback = useCallback(() => {
    if (!inspectedOwned) return;
    setCompareStock(false);
    pendingCueRef.current = 'carSwitch';
    onResetCarBuild(inspectedOwned.instanceId);
    pushToast('Build Reset', `${inspectedSpec.brand} ${inspectedSpec.name} restored to Stock`, '#94a3b8');
  }, [inspectedOwned, inspectedSpec.brand, inspectedSpec.name, onResetCarBuild, pushToast]);

  const handleToggleStockCompare = useCallback(
    (showStock: boolean) => {
      if (!isModified) return;
      setCompareStock(showStock);
      pendingCueRef.current = 'paint';
      pushToast(
        showStock ? 'Stock Preview' : 'Custom Build',
        showStock
          ? `Comparing Factory ${inspectedSpec.brand} ${inspectedSpec.name}`
          : `Viewing Saved Custom Build (${modificationCount} mods)`,
        showStock ? '#94a3b8' : '#00f0ff',
      );
    },
    [isModified, inspectedSpec.brand, inspectedSpec.name, modificationCount, pushToast],
  );

  // Drag-to-orbit pointer handlers on the full-width top 3D showcase stage
  const handleStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStateRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }, []);

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStateRef.current.active) return;
      const dx = e.clientX - dragStateRef.current.lastX;
      const dy = e.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.lastY = e.clientY;
      onOrbitGarage(dx * 0.0085, dy * 0.0045);
    },
    [onOrbitGarage],
  );

  const handleStagePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  }, []);

  const unlockedCount = useMemo(
    () => CAR_SPECS.filter((s) => ownedBySpecId.has(s.id)).length,
    [ownedBySpecId],
  );
  const lockedCount = CAR_SPECS.length - unlockedCount;

  const filteredRoster = useMemo(() => {
    return CAR_SPECS.filter((spec) => {
      const owned = ownedBySpecId.has(spec.id);
      if (ownershipFilter === 'unlocked' && !owned) return false;
      if (ownershipFilter === 'locked' && owned) return false;
      if (tierFilter !== 'all' && getCarTier(spec) !== tierFilter) return false;
      return true;
    });
  }, [ownedBySpecId, ownershipFilter, tierFilter]);

  const selectedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === selectedBlacklistRank) || BLACKLIST_RIVALS[0];
  const rivalProg = getRivalProgress(career, selectedRival);
  const isCurrentTarget = selectedRival.rank === career.currentTargetRank;
  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);

  const availableEvents = RACE_EVENTS.filter(
    (e) =>
      !e.isBossEvent &&
      !e.isPrologueRazor &&
      e.unlockRank >= Math.max(1, career.currentTargetRank - 1),
  );

  const topTabs: Array<{
    id: 'studio' | 'blacklist' | 'challenges' | 'rapsheet';
    label: string;
    icon: typeof Car;
  }> = [
    { id: 'studio', label: 'Garage Studio', icon: Car },
    { id: 'blacklist', label: 'Blacklist', icon: Trophy },
    { id: 'challenges', label: 'Challenges', icon: Flag },
    { id: 'rapsheet', label: 'Rap Sheet', icon: Shield },
  ];

  const studioSections: Array<{ id: StudioSection; label: string; icon: typeof Car }> = [
    { id: 'roster', label: 'Car Roster', icon: Car },
    { id: 'paint', label: 'Paint & Finish', icon: Paintbrush },
    { id: 'wheels', label: 'Wheels & Brakes', icon: Gauge },
    { id: 'aero', label: 'Aero & Neon', icon: Sparkles },
    { id: 'tuning', label: 'Tuning', icon: Wrench },
  ];

  const handleEquipInspected = () => {
    if (!inspectedOwned) return;
    setCompareStock(false);
    onSelectCar(inspectedOwned.instanceId);
    pushToast('Equipped', `${inspectedSpec.brand} ${inspectedSpec.name} ready to drive`, '#00f0ff');
  };

  const handleEquipAndDrive = () => {
    if (inspectedOwned && !isInspectedEquipped) {
      onSelectCar(inspectedOwned.instanceId);
    }
    onClose();
  };

  const renderLockedBanner = () => (
    <div className="p-3.5 rounded-xl bg-[#16121d] border border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <BrandLogo brand={inspectedSpec.brand} size={28} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {inspectedSpec.brand} {inspectedSpec.name} is Locked
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Unlock this vehicle to customize paint, wheels, aero, and performance upgrades.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          disabled={!canBuyInspected}
          onClick={() => {
            pendingCueRef.current = 'carSwitch';
            onBuyCar(inspectedSpec.id, false);
            pushToast('Unlocked', `${inspectedSpec.brand} ${inspectedSpec.name} purchased`, '#c8ff00');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            canBuyInspected
              ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
              : 'bg-white/5 text-slate-500 cursor-not-allowed'
          }`}
        >
          Buy · ${inspectedSpec.price.toLocaleString()}
        </button>
        <button
          onClick={() => {
            pendingCueRef.current = 'carSwitch';
            onBuyCar(inspectedSpec.id, true);
            pushToast('Unlocked', `${inspectedSpec.brand} ${inspectedSpec.name} unlocked`, '#00f0ff');
          }}
          className="px-3.5 py-2 rounded-lg bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 border border-[#00e5ff]/45 text-[#00f0ff] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
        >
          Quick Unlock
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex flex-col pointer-events-none">
      {/* Compact Top Navigation Header (Carbon Titanium, zero backdrop-blur over WebGL) */}
      <header className="pointer-events-auto h-14 shrink-0 bg-[#090c13]/98 border-b border-white/10 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0 shrink-0">
          <span className="font-display italic font-extrabold text-lg lg:text-xl tracking-tight text-[#f8fafc] uppercase whitespace-nowrap shrink-0">
            Rockport Garage
          </span>
          <div className="hidden md:flex items-center gap-3 pl-4 border-l border-white/10 text-xs font-mono-num tabular-nums text-slate-400">
            <span>
              Cash <strong className="text-[#c8ff00] ml-1">${career.cash.toLocaleString()}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Bounty <strong className="text-slate-100 ml-1">{career.bounty.toLocaleString()}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Unlocked{' '}
              <strong className="text-[#00f0ff] ml-1">
                {unlockedCount}/{CAR_SPECS.length}
              </strong>
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-1 h-full overflow-x-auto no-scrollbar">
          {topTabs.map((t) => {
            const Icon = t.icon;
            const active = topTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTopTab(t.id)}
                className={`relative h-full px-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-[#f8fafc]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#ff2e4c]' : 'text-slate-500'}`} />
                <span>{t.label}</span>
                {active && <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#ff2e4c]" />}
              </button>
            );
          })}
        </nav>

        <button
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Drive</span>
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* =================================================================== */}
      {/* STUDIO MODE: DOMINANT TOP 3D SHOWCASE + BOTTOM DETAILS & STUDIO     */}
      {/* =================================================================== */}
      {topTab === 'studio' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* UPPER HERO 3D CAR SHOWCASE STAGE (Large, Full-Width, Completely Unobstructed) */}
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className="relative flex-1 min-h-[250px] pointer-events-auto cursor-grab active:cursor-grabbing select-none flex flex-col justify-between p-3.5 lg:p-5"
          >
            {/* Top-Edge Camera Controls & Live Feedback Toast (Never blocks the car center) */}
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#090c13]/92 border border-white/12">
                  <Camera className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
                  {(
                    [
                      { id: 'orbit', label: 'Overview' },
                      { id: 'front', label: 'Front / Hood' },
                      { id: 'side', label: 'Side / Wheels' },
                      { id: 'rear', label: 'Rear / Aero' },
                    ] as Array<{ id: GarageCameraAngle; label: string }>
                  ).map((ang) => (
                    <button
                      key={ang.id}
                      onClick={() => setCameraAngle(ang.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        cameraAngle === ang.id
                          ? 'bg-[#00e5ff]/20 text-[#00f0ff]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {ang.label}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => {
                    const next = !autoRotate;
                    setAutoRotate(next);
                    if (next) setCameraAngle('orbit');
                  }}
                  title={autoRotate ? 'Pause turntable auto-spin' : 'Resume turntable auto-spin'}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    autoRotate && cameraAngle === 'orbit'
                      ? 'bg-[#090c13]/92 border-[#00f0ff]/40 text-[#00f0ff]'
                      : 'bg-[#090c13]/92 border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  {autoRotate && cameraAngle === 'orbit' ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Spin On</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>Auto-Spin</span>
                    </>
                  )}
                </button>
              </div>

              {/* Right-Side Compact Drag Hint & Stock Preview Indicator */}
              <div className="flex items-center gap-2">
                {isComparingStock && (
                  <span className="text-[11px] font-mono-num font-semibold text-amber-300 bg-[#1a150b]/95 px-2.5 py-1 rounded-md border border-amber-400/40 whitespace-nowrap">
                    Stock Preview Active
                  </span>
                )}
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono-num text-slate-300 bg-[#090c13]/82 px-2.5 py-1 rounded-md border border-white/10">
                  <Move className="w-3 h-3 text-[#00f0ff]" />
                  <span>Drag to orbit 360°</span>
                </span>
              </div>
            </div>

            {/* Live Change Callout Toast (Anchored cleanly at top-center, zero car overlap) */}
            {changeToast && (
              <div
                key={changeToast.id}
                className="pointer-events-none absolute top-14 lg:top-4 left-1/2 -translate-x-1/2 z-10 px-3.5 py-2 rounded-xl bg-[#090c13]/96 border border-[#00f0ff]/55 shadow-xl flex items-center gap-2.5 max-w-[90vw]"
              >
                {changeToast.accentHex && changeToast.accentHex !== 'none' && (
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/35 shrink-0"
                    style={{ backgroundColor: changeToast.accentHex }}
                  />
                )}
                <div className="text-xs font-mono-num truncate">
                  <span className="text-[#00f0ff] font-bold">{changeToast.category}:</span>{' '}
                  <span className="text-white font-semibold">{changeToast.detail}</span>
                </div>
              </div>
            )}

            {/* Left / Right Showcase Navigation Arrows on Stage Edges */}
            <button
              onClick={() => handleStepCar(-1)}
              aria-label="Previous vehicle"
              className="absolute left-3 lg:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl bg-[#090c13]/88 hover:bg-[#141c2b] border border-white/15 hover:border-[#00f0ff]/55 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => handleStepCar(1)}
              aria-label="Next vehicle"
              className="absolute right-3 lg:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl bg-[#090c13]/88 hover:bg-[#141c2b] border border-white/15 hover:border-[#00f0ff]/55 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Bottom Stage Counter Pill (Minimal, tucked neatly at far bottom-right above panel edge) */}
            <div className="flex items-center justify-end pointer-events-none">
              <span className="text-[11px] font-mono-num tabular-nums text-slate-300 bg-[#090c13]/82 px-2.5 py-0.5 rounded-md border border-white/10">
                {inspectedIndex + 1} / {CAR_SPECS.length}
              </span>
            </div>
          </div>

          {/* LOWER FULL-WIDTH CAR DETAILS, SPECS & CUSTOMIZATION PANEL DIRECTLY BELOW PREVIEW */}
          <section className="pointer-events-auto h-[46vh] min-h-[345px] max-h-[480px] shrink-0 bg-[#090c13]/98 border-t border-white/14 flex flex-col shadow-[0_-12px_40px_rgba(0,0,0,0.65)]">
            {/* 1. CAR DETAILS & STATS SUMMARY STRIP (Always visible directly below the car) */}
            <div className="shrink-0 px-4 lg:px-6 py-3 border-b border-white/10 bg-[#0d111b] grid grid-cols-1 lg:grid-cols-12 items-center gap-3 lg:gap-5">
              {/* Brand Emblem + Exact Brand & Model Header */}
              <div className="lg:col-span-4 flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-[#131926] border border-white/14 flex items-center justify-center p-1.5 shrink-0">
                  <BrandLogo brand={inspectedSpec.brand} size={36} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-num text-slate-400">
                    <span className="text-slate-100 font-semibold">{inspectedSpec.brand}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CAR_TIER_LABELS[inspectedTier]}</span>
                    <span aria-hidden="true">·</span>
                    {inspectedOwned ? (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isInspectedEquipped ? 'text-[#00f0ff]' : 'text-[#c8ff00]'
                        }`}
                      >
                        {isInspectedEquipped ? (
                          <>
                            <Check className="w-3 h-3" /> Equipped
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" /> Unlocked
                          </>
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                        <Lock className="w-3 h-3" /> Locked
                      </span>
                    )}
                    {inspectedOwned && isModified && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#ff6b81] font-semibold">
                          Modified ({modificationCount})
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 mt-0.5">
                    <h2 className="font-display italic font-extrabold text-xl lg:text-2xl text-[#f8fafc] uppercase tracking-tight leading-none truncate">
                      {inspectedSpec.name}
                    </h2>
                    <span
                      className="w-4 h-4 rounded border border-white/30 shrink-0"
                      style={{ backgroundColor: inspectedVisuals.paintColor }}
                      title={`Paint: ${inspectedVisuals.paintColor}`}
                    />
                  </div>
                </div>
              </div>

              {/* Live 4-Bar Performance & Tuning Telemetry (Base Stock + Tuned Delta) */}
              <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-x-5 gap-y-2 text-[11px] font-mono-num tabular-nums">
                {[
                  {
                    key: 'topSpeed' as const,
                    label: 'Top Speed',
                    unit: ' MPH',
                    max: 280,
                    stockVal: stockStats.topSpeed,
                    curVal: inspectedStats.topSpeed,
                    customVal: customStats.topSpeed,
                    flashDelta: statFlash?.topSpeed ?? 0,
                    barColor: 'bg-[#ff2e4c]',
                  },
                  {
                    key: 'accel' as const,
                    label: 'Acceleration',
                    unit: '',
                    max: 100,
                    stockVal: stockStats.accel,
                    curVal: inspectedStats.accel,
                    customVal: customStats.accel,
                    flashDelta: statFlash?.accel ?? 0,
                    barColor: 'bg-[#ff2e4c]',
                  },
                  {
                    key: 'handling' as const,
                    label: 'Handling / Drift',
                    unit: '',
                    max: 100,
                    stockVal: stockStats.handling,
                    curVal: inspectedStats.handling,
                    customVal: customStats.handling,
                    flashDelta: statFlash?.handling ?? 0,
                    barColor: 'bg-[#00f0ff]',
                  },
                  {
                    key: 'nitrous' as const,
                    label: 'Nitro / Boost',
                    unit: '',
                    max: 100,
                    stockVal: stockStats.nitrous,
                    curVal: inspectedStats.nitrous,
                    customVal: customStats.nitrous,
                    flashDelta: statFlash?.nitrous ?? 0,
                    barColor: 'bg-[#38bdf8]',
                  },
                ].map((st) => {
                  const stockPct = Math.min(100, (st.stockVal / st.max) * 100);
                  const curPct = Math.min(100, (st.curVal / st.max) * 100);
                  const totalGain = st.customVal - st.stockVal;
                  const gainWidth = isComparingStock ? 0 : Math.max(0, curPct - stockPct);
                  const flashing = st.flashDelta !== 0 && !isComparingStock;
                  return (
                    <div
                      key={st.key}
                      className={`rounded transition-colors duration-200 ${
                        flashing ? 'bg-[#c8ff00]/12 px-1.5 py-0.5 -mx-1.5 -my-0.5' : ''
                      }`}
                    >
                      <div className="flex justify-between items-baseline text-slate-400 mb-0.5 gap-1">
                        <span className="truncate">{st.label}</span>
                        <span className="whitespace-nowrap">
                          <span className="text-[#f8fafc] font-semibold">
                            {st.curVal}
                            {st.unit}
                          </span>
                          {!isComparingStock && totalGain > 0 && (
                            <span className="text-[#c8ff00] font-bold ml-1">+{totalGain}</span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden flex">
                        <div
                          className={`h-full ${st.barColor} transition-all duration-300`}
                          style={{ width: `${Math.min(stockPct, curPct)}%` }}
                        />
                        {gainWidth > 0 && (
                          <div
                            className="h-full bg-[#c8ff00] transition-all duration-300"
                            style={{ width: `${gainWidth}%` }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Primary Car Actions (Equip / Drive / Unlock / Compare / Reset) */}
              <div className="lg:col-span-3 flex flex-col gap-1.5">
                {inspectedOwned ? (
                  <>
                    <div className="flex items-center gap-2">
                      {isInspectedEquipped ? (
                        <button
                          onClick={onClose}
                          className="flex-1 py-2 px-3 rounded-lg bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Drive Equipped Car
                        </button>
                      ) : (
                        <button
                          onClick={handleEquipInspected}
                          className="flex-1 py-2 px-3 rounded-lg bg-[#00e5ff] hover:bg-[#38f2ff] text-[#07090e] font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Select / Equip Car
                        </button>
                      )}
                      <button
                        disabled={!isModified}
                        onClick={handleResetBuildWithFeedback}
                        title="Reset this car's paint, aero, wheels, and tuning to stock"
                        className={`py-2 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                          isModified
                            ? 'bg-[#141a26] hover:bg-[#1e2738] border-white/14 text-slate-200 hover:text-white cursor-pointer'
                            : 'bg-[#0e131e] border-white/6 text-slate-600 cursor-not-allowed'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[#121826] border border-white/10">
                        <button
                          onClick={() => handleToggleStockCompare(false)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            !isComparingStock
                              ? 'bg-[#00e5ff]/20 text-[#00f0ff]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Custom Build
                        </button>
                        <button
                          disabled={!isModified}
                          onClick={() => handleToggleStockCompare(true)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                            isComparingStock
                              ? 'bg-amber-400/20 text-amber-300 cursor-pointer'
                              : isModified
                                ? 'text-slate-400 hover:text-white cursor-pointer'
                                : 'text-slate-600 cursor-not-allowed'
                          }`}
                        >
                          <ArrowLeftRight className="w-2.5 h-2.5" />
                          <span>Stock</span>
                        </button>
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-400 whitespace-nowrap">
                        {isComparingStock
                          ? 'Comparing Stock'
                          : isModified
                            ? 'Saved to Car'
                            : 'Factory Spec'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={!canBuyInspected}
                        onClick={() => {
                          pendingCueRef.current = 'carSwitch';
                          onBuyCar(inspectedSpec.id, false);
                          pushToast(
                            'Unlocked',
                            `${inspectedSpec.brand} ${inspectedSpec.name} purchased`,
                            '#c8ff00',
                          );
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg font-display italic font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-colors ${
                          canBuyInspected
                            ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                            : 'bg-white/6 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {canBuyInspected
                          ? `Buy · $${inspectedSpec.price.toLocaleString()}`
                          : !inspectedRankMet
                            ? `Locked · Rank #${inspectedSpec.unlockRank}`
                            : `Need $${inspectedSpec.price.toLocaleString()}`}
                      </button>
                      <button
                        onClick={() => {
                          pendingCueRef.current = 'carSwitch';
                          onBuyCar(inspectedSpec.id, true);
                          pushToast(
                            'Unlocked',
                            `${inspectedSpec.brand} ${inspectedSpec.name} unlocked`,
                            '#00f0ff',
                          );
                        }}
                        className="py-2 px-2.5 rounded-lg bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 border border-[#00e5ff]/45 text-[#00f0ff] font-display italic font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer"
                      >
                        Quick Unlock
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num tabular-nums text-slate-400">
                      <span className="text-[#c8ff00] font-semibold">
                        ${inspectedSpec.price.toLocaleString()}
                      </span>
                      <span>
                        {inspectedSpec.unlockRank === 16
                          ? 'Starter Tier'
                          : `Rank #${inspectedSpec.unlockRank} or ${(inspectedUnlockBounty / 1000).toFixed(0)}k BTY`}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 2. STUDIO SECTION TABS BAR */}
            <div className="shrink-0 px-4 lg:px-6 py-2 border-b border-white/10 bg-[#0a0e16] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {studioSections.map((sec) => {
                  const Icon = sec.icon;
                  const active = studioSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => setStudioSection(sec.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#ff2e4c] text-white'
                          : 'bg-[#121826] text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sec.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Mobile Cash/Bounty Telemetry */}
              <div className="flex md:hidden items-center gap-3 text-[11px] font-mono-num tabular-nums">
                <span className="text-[#c8ff00] font-semibold">${career.cash.toLocaleString()}</span>
                <span className="text-[#00f0ff] font-semibold">
                  {unlockedCount}/{CAR_SPECS.length}
                </span>
              </div>
            </div>

            {/* 3. SCROLLABLE WORKSPACE CONTENT (Roster / Paint / Wheels / Aero / Tuning) */}
            <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-3.5">
              {/* SECTION 1: CAR ROSTER */}
              {studioSection === 'roster' && (
                <div className="space-y-3">
                  {/* Ownership & Tier Filter Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#111622] border border-white/8">
                      {(
                        [
                          { id: 'all', label: `All (${CAR_SPECS.length})` },
                          { id: 'unlocked', label: `Unlocked (${unlockedCount})` },
                          { id: 'locked', label: `Locked (${lockedCount})` },
                        ] as Array<{ id: RosterOwnershipFilter; label: string }>
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setOwnershipFilter(f.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            ownershipFilter === f.id
                              ? 'bg-white/12 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#111622] border border-white/8 overflow-x-auto no-scrollbar">
                      {(
                        [
                          { id: 'all', label: 'All Classes' },
                          { id: 'tuner', label: 'Tuners' },
                          { id: 'gt', label: 'Grand Tourers' },
                          { id: 'supercar', label: 'Supercars' },
                          { id: 'hypercar', label: 'Hypercars' },
                        ] as Array<{ id: RosterTierFilter; label: string }>
                      ).map((tf) => (
                        <button
                          key={tf.id}
                          onClick={() => setTierFilter(tf.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            tierFilter === tf.id
                              ? 'bg-[#00e5ff]/20 text-[#00f0ff]'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Multi-Column Full-Width Car Roster Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredRoster.map((spec) => {
                      const owned = ownedBySpecId.get(spec.id) ?? null;
                      const isEquipped = !!owned && owned.instanceId === career.activeCarId;
                      const isSelectedPreview = spec.id === inspectedSpecId;
                      const cardMods = countCarModifications(spec, owned);
                      const vis = owned
                        ? normalizeCarVisuals(owned.visuals, spec.id)
                        : normalizeCarVisuals(spec.defaultVisuals, spec.id);
                      const stats = getComputedCarStats(
                        spec,
                        owned ? owned.upgrades : DEFAULT_UPGRADES,
                      );
                      const tier = getCarTier(spec);
                      const reqBounty = getCarUnlockBounty(spec);
                      const rankOrBountyMet =
                        spec.unlockRank >= career.currentTargetRank ||
                        career.currentTargetRank === 0 ||
                        career.bounty >= reqBounty;
                      const canBuy = !owned && rankOrBountyMet && career.cash >= spec.price;

                      return (
                        <div
                          key={spec.id}
                          onClick={() => handleInspectSpec(spec)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleInspectSpec(spec);
                            }
                          }}
                          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                            isSelectedPreview
                              ? 'bg-[#141724] border-[#00f0ff]'
                              : isEquipped
                                ? 'bg-[#17111a] border-[#ff2e4c]/75'
                                : owned
                                  ? 'bg-[#0e131e] border-white/10 hover:border-white/25'
                                  : 'bg-[#0b0f18] border-white/8 hover:border-amber-400/40'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-lg bg-[#141b29] border border-white/10 flex items-center justify-center p-1 shrink-0">
                                  <BrandLogo brand={spec.brand} size={26} />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-slate-400">
                                    <span className="text-slate-200 font-semibold truncate">
                                      {spec.brand}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-slate-500 whitespace-nowrap">
                                      {CAR_TIER_LABELS[tier]}
                                    </span>
                                  </div>
                                  <div className="font-display italic font-extrabold text-base text-white uppercase leading-tight truncate">
                                    {spec.name}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1 shrink-0">
                                {owned ? (
                                  isEquipped ? (
                                    <span className="text-[10px] font-mono-num font-bold text-[#00f0ff] flex items-center gap-0.5">
                                      <Check className="w-3 h-3" /> Active
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-mono-num font-semibold text-[#c8ff00] flex items-center gap-0.5">
                                      <Unlock className="w-2.5 h-2.5" /> Owned
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[10px] font-mono-num font-semibold text-amber-300 flex items-center gap-0.5">
                                    <Lock className="w-2.5 h-2.5" /> Locked
                                  </span>
                                )}
                                <div className="flex items-center gap-1">
                                  {cardMods > 0 && (
                                    <span className="text-[10px] font-mono-num text-[#ff6b81] font-semibold">
                                      Mod
                                    </span>
                                  )}
                                  <span
                                    className="w-3.5 h-3.5 rounded border border-white/25"
                                    style={{ backgroundColor: vis.paintColor }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="mt-2 flex items-center gap-2 text-[11px] font-mono-num tabular-nums text-slate-300">
                              <span>{stats.topSpeed} MPH</span>
                              <span className="text-slate-600">·</span>
                              <span>ACC {stats.accel}</span>
                              <span className="text-slate-600">·</span>
                              <span>HND {stats.handling}</span>
                              <span className="text-slate-600">·</span>
                              <span className="text-[#c8ff00]">N2O {stats.nitrous}</span>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-1.5">
                            {owned ? (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleInspectSpec(spec);
                                    setStudioSection('paint');
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#161d2b] hover:bg-[#202b40] text-slate-200 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Sliders className="w-3 h-3 text-[#00f0ff]" />
                                  <span>Customize</span>
                                </button>
                                {isEquipped ? (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#ff2e4c] hover:bg-[#ff4763] text-white text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Drive
                                  </button>
                                ) : (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleInspectSpec(spec);
                                      onSelectCar(owned.instanceId);
                                      pushToast(
                                        'Equipped',
                                        `${spec.brand} ${spec.name} active`,
                                        '#00f0ff',
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#00e5ff] hover:bg-[#3ef4ff] text-[#07090e] text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Equip
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <div className="text-[10px] font-mono-num tabular-nums leading-tight min-w-0">
                                  <div className="text-[#c8ff00] font-bold">
                                    ${spec.price.toLocaleString()}
                                  </div>
                                  <div className="text-slate-500 truncate">
                                    {spec.unlockRank === 16
                                      ? 'Open'
                                      : `#${spec.unlockRank} / ${(reqBounty / 1000).toFixed(0)}k BTY`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    disabled={!canBuy}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCompareStock(false);
                                      pendingCueRef.current = 'carSwitch';
                                      setInspectedSpecId(spec.id);
                                      onBuyCar(spec.id, false);
                                      pushToast(
                                        'Unlocked',
                                        `${spec.brand} ${spec.name} purchased`,
                                        '#c8ff00',
                                      );
                                    }}
                                    className={`px-2 py-1 rounded-md text-[11px] font-bold uppercase transition-colors whitespace-nowrap ${
                                      canBuy
                                        ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                                        : 'bg-white/6 text-slate-500 cursor-not-allowed'
                                    }`}
                                  >
                                    Buy
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCompareStock(false);
                                      pendingCueRef.current = 'carSwitch';
                                      setInspectedSpecId(spec.id);
                                      onBuyCar(spec.id, true);
                                      pushToast(
                                        'Unlocked',
                                        `${spec.brand} ${spec.name} unlocked`,
                                        '#00f0ff',
                                      );
                                    }}
                                    className="px-2 py-1 rounded-md bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 border border-[#00e5ff]/40 text-[#00f0ff] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Unlock
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 2: PAINT & FINISH */}
              {studioSection === 'paint' && (
                <div className="space-y-3.5">
                  {!inspectedOwned && renderLockedBanner()}
                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-4 ${
                      !inspectedOwned ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <div className="lg:col-span-7 p-4 rounded-xl bg-[#0e131e] border border-white/10 space-y-3.5">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span>Primary Body Paint</span>
                          <span className="font-mono-num text-slate-200">
                            {PAINT_SWATCHES.find((s) => s.hex === inspectedVisuals.paintColor)
                              ?.name ?? inspectedVisuals.paintColor}
                          </span>
                        </div>
                        <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                          {PAINT_SWATCHES.map((sw) => (
                            <button
                              key={sw.hex}
                              title={sw.name}
                              onClick={() =>
                                applyVisualChange(
                                  { paintColor: sw.hex },
                                  'paint',
                                  'Paint',
                                  `${sw.name} (${inspectedVisuals.finish})`,
                                  sw.hex,
                                )
                              }
                              className={`h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                                inspectedVisuals.paintColor === sw.hex
                                  ? 'border-[#00f0ff] scale-110'
                                  : 'border-white/15 hover:border-white/60'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span>Secondary / Livery Accent</span>
                          <span className="font-mono-num text-slate-200">
                            {PAINT_SWATCHES.find((s) => s.hex === inspectedVisuals.secondaryColor)
                              ?.name ?? inspectedVisuals.secondaryColor}
                          </span>
                        </div>
                        <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                          {PAINT_SWATCHES.map((sw) => (
                            <button
                              key={sw.hex}
                              title={sw.name}
                              onClick={() =>
                                applyVisualChange(
                                  { secondaryColor: sw.hex },
                                  'paint',
                                  'Livery Accent',
                                  sw.name,
                                  sw.hex,
                                )
                              }
                              className={`h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                inspectedVisuals.secondaryColor === sw.hex
                                  ? 'border-[#ff2e4c] scale-110'
                                  : 'border-white/15 hover:border-white/50'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Paint Finish</div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'gloss', label: 'Gloss' },
                              { id: 'metallic', label: 'Metallic' },
                              { id: 'matte', label: 'Matte' },
                              { id: 'neon', label: 'Neon' },
                            ] as Array<{ id: PaintFinish; label: string }>
                          ).map((f) => (
                            <button
                              key={f.id}
                              onClick={() =>
                                applyVisualChange(
                                  { finish: f.id },
                                  'paint',
                                  'Finish',
                                  `${f.label} Coat`,
                                  inspectedVisuals.paintColor,
                                )
                              }
                              className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.finish === f.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Livery Pattern</div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {(
                            [
                              { id: 'none', label: 'Clean' },
                              { id: 'stripes', label: 'Stripes' },
                              { id: 'twotone', label: '2-Tone' },
                              { id: 'm3gtr', label: 'GT Race' },
                              { id: 'flames', label: 'Flames' },
                            ] as Array<{ id: VinylStyle; label: string }>
                          ).map((v) => (
                            <button
                              key={v.id}
                              onClick={() =>
                                applyVisualChange(
                                  { vinyl: v.id },
                                  'paint',
                                  'Livery',
                                  v.label,
                                  inspectedVisuals.secondaryColor,
                                )
                              }
                              className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.vinyl === v.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {v.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="flex justify-between text-xs font-mono-num tabular-nums text-slate-400 mb-1.5">
                          <span>Cabin Window Tint</span>
                          <span className="text-white font-semibold">
                            {Math.round(inspectedVisuals.windowTint * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.15}
                          max={0.9}
                          step={0.05}
                          value={inspectedVisuals.windowTint}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            applyVisualChange(
                              { windowTint: val },
                              'paint',
                              'Window Tint',
                              `${Math.round(val * 100)}% Darkened`,
                              '#334155',
                            );
                          }}
                          className="w-full accent-[#00f0ff] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 3: WHEELS, RIMS & BRAKE CALIPERS */}
              {studioSection === 'wheels' && (
                <div className="space-y-3.5">
                  {!inspectedOwned && renderLockedBanner()}
                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-4 ${
                      !inspectedOwned ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <div className="lg:col-span-7 space-y-3">
                      <div className="p-4 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
                          <span>Forged Alloy Wheel Style</span>
                          <button
                            onClick={() => setCameraAngle('side')}
                            className="text-[#00f0ff] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Focus Side / Wheels
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              { id: 'mesh', label: '10-Spoke Mesh', sub: 'Forged Y-Split' },
                              { id: 'fiveSpoke', label: '5-Spoke Track', sub: 'Concave Wide' },
                              { id: 'deepDish', label: 'Deep Dish', sub: 'Stepped Chrome' },
                              { id: 'stock', label: '7-Spoke Turbine', sub: 'Luxury Factory' },
                            ] as Array<{ id: RimStyle; label: string; sub: string }>
                          ).map((r) => (
                            <button
                              key={r.id}
                              onClick={() =>
                                applyVisualChange(
                                  { rims: r.id },
                                  'wheels',
                                  'Wheel Style',
                                  `${r.label} (${r.sub})`,
                                  inspectedVisuals.rimColor,
                                  'side',
                                )
                              }
                              className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                inspectedVisuals.rims === r.id
                                  ? 'bg-[#1a1320] border-[#ff2e4c] text-white'
                                  : 'bg-[#131a27] border-white/8 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <div className="text-xs font-bold">{r.label}</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">{r.sub}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
                          <span>Rim Finish Color</span>
                          <span className="font-mono-num text-slate-200">
                            {RIM_SWATCHES.find((s) => s.hex === inspectedVisuals.rimColor)?.name ??
                              inspectedVisuals.rimColor}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                          {RIM_SWATCHES.map((sw) => (
                            <button
                              key={sw.hex}
                              title={sw.name}
                              onClick={() =>
                                applyVisualChange(
                                  { rimColor: sw.hex },
                                  'wheels',
                                  'Wheel Rim',
                                  sw.name,
                                  sw.hex,
                                  'side',
                                )
                              }
                              className={`h-9 rounded-lg border-2 cursor-pointer transition-transform ${
                                inspectedVisuals.rimColor === sw.hex
                                  ? 'border-[#00f0ff] scale-105'
                                  : 'border-white/15 hover:border-white/50'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5 p-4 rounded-xl bg-[#0e131e] border border-white/10">
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                        <span>6-Piston Brake Caliper Accent</span>
                        <span className="font-mono-num text-slate-200">
                          {CALIPER_SWATCHES.find((s) => s.hex === inspectedVisuals.caliperColor)
                            ?.name ?? 'Brembo Red'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {CALIPER_SWATCHES.map((sw) => (
                          <button
                            key={sw.hex}
                            onClick={() =>
                              applyVisualChange(
                                { caliperColor: sw.hex },
                                'wheels',
                                'Brake Calipers',
                                sw.name,
                                sw.hex,
                                'side',
                              )
                            }
                            className={`p-2.5 rounded-lg border flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                              inspectedVisuals.caliperColor === sw.hex
                                ? 'bg-[#181f2e] border-[#00f0ff] text-white'
                                : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/30'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-sm shrink-0 border border-white/25"
                              style={{ backgroundColor: sw.hex }}
                            />
                            <span className="truncate">{sw.name.split(' ')[1] || sw.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 4: AERO PARTS & UNDERGLOW NEON */}
              {studioSection === 'aero' && (
                <div className="space-y-3.5">
                  {!inspectedOwned && renderLockedBanner()}
                  <div
                    className={`grid grid-cols-1 lg:grid-cols-12 gap-4 ${
                      !inspectedOwned ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Front Splitter &amp; Canards</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'stock', label: 'Stock Lip' },
                              { id: 'carbon', label: 'Carbon' },
                              { id: 'race', label: 'Race Aero' },
                            ] as Array<{ id: FrontSplitterStyle; label: string }>
                          ).map((sp) => (
                            <button
                              key={sp.id}
                              onClick={() =>
                                applyVisualChange(
                                  { frontSplitter: sp.id },
                                  'frontAero',
                                  'Front Splitter',
                                  sp.label,
                                  '#00f0ff',
                                  'front',
                                )
                              }
                              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.frontSplitter === sp.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Rear Spoiler / Wing</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { id: 'none', label: 'Wingless' },
                              { id: 'lip', label: 'Ducktail Lip' },
                              { id: 'gt', label: 'GT Carbon' },
                              { id: 'drag', label: 'Track Blade' },
                            ] as Array<{ id: SpoilerStyle; label: string }>
                          ).map((s) => (
                            <button
                              key={s.id}
                              onClick={() =>
                                applyVisualChange(
                                  { spoiler: s.id },
                                  'rearAero',
                                  'Rear Wing',
                                  s.label,
                                  '#ff2e4c',
                                  'rear',
                                )
                              }
                              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.spoiler === s.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Hood &amp; Side Trim</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'stock', label: 'Clean' },
                              { id: 'vented', label: 'Vented' },
                              { id: 'carbon', label: 'Full Carbon' },
                            ] as Array<{ id: HoodStyle; label: string }>
                          ).map((hd) => (
                            <button
                              key={hd.id}
                              onClick={() =>
                                applyVisualChange(
                                  { hoodStyle: hd.id },
                                  'hood',
                                  'Hood Spec',
                                  hd.label,
                                  '#00f0ff',
                                  'front',
                                )
                              }
                              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.hoodStyle === hd.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {hd.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="text-xs text-slate-400 mb-2">Widebody &amp; Side Skirts</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'stock', label: 'Stock' },
                              { id: 'street', label: 'Street' },
                              { id: 'widebody', label: 'Widebody' },
                            ] as Array<{ id: BodyKitStyle; label: string }>
                          ).map((k) => (
                            <button
                              key={k.id}
                              onClick={() =>
                                applyVisualChange(
                                  { bodyKit: k.id },
                                  'bodyKit',
                                  'Body Kit',
                                  `${k.label} Stance`,
                                  '#00f0ff',
                                )
                              }
                              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                inspectedVisuals.bodyKit === k.id
                                  ? 'bg-[#ff2e4c] text-white'
                                  : 'bg-[#151c2b] text-slate-300 hover:text-white'
                              }`}
                            >
                              {k.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-3">
                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10">
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
                          <span>Underglow Neon Kit</span>
                          <span className="font-mono-num text-slate-200">
                            {UNDERGLOW_SWATCHES.find(
                              (u) => u.hex === inspectedVisuals.underglowColor,
                            )?.name ?? 'Off'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                          {UNDERGLOW_SWATCHES.map((u) => {
                            const active = (inspectedVisuals.underglowColor ?? 'none') === u.hex;
                            return (
                              <button
                                key={u.hex}
                                onClick={() =>
                                  applyVisualChange(
                                    { underglowColor: u.hex },
                                    'underglow',
                                    'Underglow',
                                    u.name,
                                    u.hex === 'none' ? '#64748b' : u.hex,
                                  )
                                }
                                className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#182030] border-[#00f0ff] text-white'
                                    : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/30'
                                }`}
                              >
                                <span
                                  className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                                  style={{
                                    backgroundColor: u.hex === 'none' ? '#1e293b' : u.hex,
                                  }}
                                />
                                <span className="truncate">{u.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-white">Carbon Roof Air Scoop</div>
                          <div className="text-[11px] text-slate-400">
                            Motorsport roof-mounted intake duct
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const next = !inspectedVisuals.roofScoop;
                            applyVisualChange(
                              { roofScoop: next },
                              'bodyKit',
                              'Roof Scoop',
                              next ? 'Carbon Intake Installed' : 'Removed',
                              '#00f0ff',
                            );
                          }}
                          className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            inspectedVisuals.roofScoop
                              ? 'bg-[#ff2e4c] text-white'
                              : 'bg-[#151c2b] text-slate-400 hover:text-white'
                          }`}
                        >
                          {inspectedVisuals.roofScoop ? 'Installed' : 'Off'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 5: PERFORMANCE & TUNING */}
              {studioSection === 'tuning' && (
                <div className="space-y-3.5">
                  {!inspectedOwned && renderLockedBanner()}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      Performance tuning for{' '}
                      <strong className="text-white">
                        {inspectedSpec.brand} {inspectedSpec.name}
                      </strong>{' '}
                      — saved per vehicle with live stat telemetry above.
                    </span>
                    <span className="font-mono-num tabular-nums text-[#c8ff00]">
                      Cash ${career.cash.toLocaleString()}
                      {career.uniquePerfTokens > 0 && (
                        <span className="text-[#00f0ff] ml-2">
                          · {career.uniquePerfTokens} Junkman Token(s)
                        </span>
                      )}
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 ${
                      !inspectedOwned ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    {(Object.keys(UPGRADE_META) as UpgradeCategory[]).map((cat) => {
                      const meta = UPGRADE_META[cat];
                      const level = customUpgrades[cat];
                      const isMax = level >= 4;
                      const nextCost = isMax ? 0 : UPGRADE_COSTS[level + 1];
                      const canAfford = career.cash >= nextCost;
                      return (
                        <div
                          key={cat}
                          className="p-3.5 rounded-xl bg-[#0e131e] border border-white/10 flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display italic font-bold text-base text-white uppercase">
                                {meta.label}
                              </span>
                              <span className="text-[11px] font-mono-num text-[#00f0ff] font-semibold">
                                {UPGRADE_TIERS[level]}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{meta.effect}</div>
                            <div className="mt-2 flex items-center gap-1.5">
                              {UPGRADE_TIERS.map((tier, idx) => (
                                <button
                                  key={tier}
                                  title={`Set ${meta.label} to ${tier}`}
                                  onClick={() =>
                                    inspectedOwned &&
                                    idx < level &&
                                    applyUpgradeChange(cat, 'set', idx)
                                  }
                                  className={`h-2 flex-1 rounded-full transition-colors ${
                                    idx <= level
                                      ? 'bg-[#ff2e4c] cursor-pointer hover:bg-[#ff5670]'
                                      : 'bg-white/10 cursor-default'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-1.5 pt-1">
                            {isMax ? (
                              <span className="text-xs font-mono-num text-[#c8ff00] font-bold">
                                Ultimate Max
                              </span>
                            ) : (
                              <>
                                {career.uniquePerfTokens > 0 && (
                                  <button
                                    onClick={() => applyUpgradeChange(cat, 'token')}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#00e5ff] hover:bg-[#4ff4ff] text-[#07090e] text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap"
                                  >
                                    Token
                                  </button>
                                )}
                                <button
                                  disabled={!canAfford}
                                  onClick={() => applyUpgradeChange(cat, 'cash')}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase whitespace-nowrap transition-colors ${
                                    canAfford
                                      ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                                      : 'bg-white/6 text-slate-500 cursor-not-allowed'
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
        /* ================================================================= */
        /* BLACKLIST / CHALLENGES / RAP SHEET FULL-HEIGHT WORKSPACE          */
        /* ================================================================= */
        <div className="pointer-events-auto flex-1 min-h-0 bg-[#070a10]/94 overflow-y-auto">
          <div className="max-w-6xl mx-auto p-5 lg:p-6">
            {/* TOP TAB 2: BLACKLIST & RACING EVENTS */}
            {topTab === 'blacklist' && (
              <div className="space-y-6">
                {career.finalEscapeActive && !career.finalEscapeDone && (
                  <div className="p-5 rounded-xl bg-[#1b0e14] border border-[#ff2e4c]/50 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-[#ff2e4c]">
                        Chapter 7 · Final Pursuit
                      </div>
                      <div className="font-display italic font-extrabold text-xl text-white uppercase mt-0.5">
                        The Old Bridge Escape
                      </div>
                      <p className="text-xs text-slate-300 mt-1 max-w-md">
                        Mia returned your BMW M3 GTR keys. Outrun Sgt. Cross across Rockport and
                        launch over the Old Broken Bridge.
                      </p>
                    </div>
                    <button
                      onClick={onLaunchFinalEscape}
                      className="px-5 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider cursor-pointer whitespace-nowrap"
                    >
                      Launch Escape
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-5 flex flex-col">
                    <div className="text-xs font-mono-num text-slate-400 mb-2">
                      Rockport Blacklist · 15 → 1
                    </div>
                    <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                      {BLACKLIST_RIVALS.map((r) => {
                        const defeated = career.defeatedRanks.includes(r.rank);
                        const current = r.rank === career.currentTargetRank;
                        const selected = r.rank === selectedBlacklistRank;
                        const rSpec = getCarSpec(r.carSpecId);
                        return (
                          <button
                            key={r.rank}
                            onClick={() => setSelectedBlacklistRank(r.rank)}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#171119] border-[#ff2e4c] text-white'
                                : current
                                  ? 'bg-[#121722] border-white/20 text-slate-100'
                                  : 'bg-[#0e131d] border-white/8 text-slate-400 hover:text-slate-100 hover:border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`font-mono-num font-bold w-6 shrink-0 ${
                                  selected || current ? 'text-[#ff2e4c]' : 'text-slate-500'
                                }`}
                              >
                                #{r.rank}
                              </span>
                              <BrandLogo brand={rSpec.brand} size={22} />
                              <div className="truncate">
                                <span className="font-display italic font-bold uppercase text-sm">
                                  {r.name}
                                </span>
                                <span className="text-slate-400 ml-1.5 text-[11px]">
                                  {rSpec.brand} {rSpec.name}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono-num text-[10px] shrink-0 ml-2 font-semibold">
                              {defeated ? (
                                <span className="text-[#c8ff00]">DONE</span>
                              ) : current ? (
                                <span className="text-[#ff2e4c]">NEXT</span>
                              ) : (
                                <span className="text-slate-600">LOCKED</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Rival Dossier */}
                  <div className="md:col-span-7 rounded-xl bg-[#0e131d] border border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-12 rounded-xl bg-[#141b29] border border-white/12 flex items-center justify-center p-1.5 shrink-0">
                            <BrandLogo
                              brand={getCarSpec(selectedRival.carSpecId).brand}
                              size={34}
                            />
                          </div>
                          <div>
                            <div className="text-xs font-mono-num text-[#ff2e4c] font-semibold">
                              Blacklist #{selectedRival.rank} · {selectedRival.district}
                            </div>
                            <h3 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight leading-none mt-1">
                              {selectedRival.name}
                            </h3>
                            <div className="text-xs text-slate-400 mt-1">
                              {selectedRival.alias} · {getCarSpec(selectedRival.carSpecId).brand}{' '}
                              {getCarSpec(selectedRival.carSpecId).name}
                            </div>
                          </div>
                        </div>
                        {isDefeated && (
                          <span className="text-xs font-mono-num font-bold text-[#c8ff00]">
                            DEFEATED
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-300 italic mt-3">
                        &ldquo;{selectedRival.quote}&rdquo;
                      </p>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {selectedRival.bio}
                      </p>

                      <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5 text-xs font-mono-num tabular-nums">
                        {[
                          {
                            label: 'Race Wins',
                            met: rivalProg.winsMet,
                            text: `${rivalProg.winsCurrent} / ${rivalProg.winsRequired}`,
                            pct: Math.min(
                              100,
                              (rivalProg.winsCurrent / Math.max(1, rivalProg.winsRequired)) * 100,
                            ),
                          },
                          {
                            label: 'Pursuit Milestones',
                            met: rivalProg.milestonesMet,
                            text: `${rivalProg.milestonesDone} / ${rivalProg.milestonesRequired}`,
                            pct: Math.min(
                              100,
                              (rivalProg.milestonesDone /
                                Math.max(1, rivalProg.milestonesRequired)) *
                                100,
                            ),
                          },
                          {
                            label: 'Total Bounty',
                            met: rivalProg.bountyMet,
                            text: `${rivalProg.bountyCurrent.toLocaleString()} / ${rivalProg.bountyRequired.toLocaleString()}`,
                            pct: Math.min(
                              100,
                              (rivalProg.bountyCurrent / Math.max(1, rivalProg.bountyRequired)) *
                                100,
                            ),
                          },
                        ].map((req) => (
                          <div key={req.label}>
                            <div className="flex items-center justify-between mb-1">
                              <span className={req.met ? 'text-[#c8ff00]' : 'text-slate-300'}>
                                {req.label}
                              </span>
                              <span
                                className={
                                  req.met ? 'text-[#c8ff00] font-semibold' : 'text-slate-200'
                                }
                              >
                                {req.text}
                              </span>
                            </div>
                            <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${req.met ? 'bg-[#c8ff00]' : 'bg-[#ff2e4c]'}`}
                                style={{ width: `${req.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                        <div className="text-[11px] font-mono-num text-slate-500">
                          Pursuit Milestones
                        </div>
                        {selectedRival.milestones.map((m) => {
                          const done = career.completedMilestoneIds.includes(m.id);
                          return (
                            <div
                              key={m.id}
                              className="flex items-center justify-between text-xs text-slate-300"
                            >
                              <span className={done ? 'text-[#c8ff00] line-through opacity-80' : ''}>
                                {m.label}
                              </span>
                              <span className="font-mono-num text-[11px] text-[#38bdf8] shrink-0 ml-2">
                                {done ? 'DONE' : `+${m.bountyReward.toLocaleString()} BTY`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/10">
                      {isCurrentTarget && rivalProg.canChallenge ? (
                        <button
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="w-full py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-base uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Challenge #{selectedRival.rank} {selectedRival.name}
                        </button>
                      ) : isCurrentTarget ? (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-400">
                            Finish wins, milestones &amp; bounty to unlock showdown.
                          </span>
                          <button
                            onClick={onStartPursuit}
                            className="px-3.5 py-2 rounded-xl bg-[#181f2e] hover:bg-[#232d42] border border-[#ff2e4c]/40 text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Flame className="w-3.5 h-3.5 text-[#ff2e4c]" />
                            <span>Start Pursuit</span>
                          </button>
                        </div>
                      ) : isDefeated ? (
                        <button
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#161d2b] hover:bg-[#202a3d] border border-white/15 text-slate-100 text-xs font-display italic font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Replay Showdown
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Defeat Blacklist #{career.currentTargetRank} first to advance.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Street Racing Events Grid */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display italic font-bold text-base uppercase tracking-wide text-slate-200">
                      Rockport Street Events
                    </h3>
                    <span className="text-xs font-mono-num text-slate-500">
                      Circuit · Sprint · Drag · Speedtrap · Tollbooth · Knockout
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {availableEvents.map((ev) => {
                      const won = career.completedEventIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          onClick={() => onLaunchEvent(ev)}
                          className="group flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0e131d] hover:bg-[#151c2a] border border-white/10 hover:border-[#ff2e4c]/60 text-left transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[11px] font-mono-num">
                              <span className="text-[#ff2e4c] font-semibold uppercase">
                                {ev.type}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="text-slate-400 capitalize">{ev.district}</span>
                              {won && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-[#c8ff00] font-semibold">Won</span>
                                </>
                              )}
                            </div>
                            <div className="font-display italic font-bold text-base text-white truncate mt-0.5">
                              {ev.name}
                            </div>
                            <div className="text-xs font-mono-num tabular-nums text-slate-400 mt-0.5">
                              <span className="text-[#c8ff00]">
                                ${ev.cashReward.toLocaleString()}
                              </span>{' '}
                              · +{ev.bountyReward.toLocaleString()} BTY
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#ff2e4c] shrink-0 transition-colors" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TOP TAB 3: CHALLENGE SERIES */}
            {topTab === 'challenges' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Curated preset-vehicle missions with custom Heat 1–6 rules, from Rosewood
                  Tollbooths to the #69 Old Bridge Escape.
                </p>
                {CHALLENGE_SERIES.map((ch) => {
                  const done = career.completedChallengeIds.includes(ch.id);
                  const spec = getCarSpec(ch.carSpecId);
                  return (
                    <div
                      key={ch.id}
                      className="p-4 rounded-xl bg-[#0e131d] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 max-w-xl">
                        <div className="w-11 h-11 rounded-xl bg-[#141b29] border border-white/10 flex items-center justify-center p-1.5 shrink-0">
                          <BrandLogo brand={spec.brand} size={30} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-xs font-mono-num">
                            <span className="text-[#ff2e4c] font-semibold">#{ch.number}</span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-300">Heat {ch.startHeat}</span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-300">
                              {spec.brand} {spec.name}
                            </span>
                            {done && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="text-[#c8ff00] font-bold">Completed</span>
                              </>
                            )}
                          </div>
                          <div className="font-display italic font-bold text-lg text-white mt-0.5">
                            {ch.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{ch.description}</div>
                        </div>
                      </div>
                      <button
                        onClick={() => onLaunchChallenge(ch)}
                        className="px-4 py-2 rounded-lg bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap"
                      >
                        Launch
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TOP TAB 4: RAP SHEET */}
            {topTab === 'rapsheet' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 font-mono-num tabular-nums">
                  {[
                    {
                      label: 'Total Bounty',
                      value: career.rapSheet.totalBounty.toLocaleString(),
                      accent: 'text-[#c8ff00]',
                    },
                    {
                      label: 'Best Pursuit',
                      value: career.rapSheet.highestSingleBounty.toLocaleString(),
                      accent: 'text-white',
                    },
                    {
                      label: 'Cost to State',
                      value: `$${career.rapSheet.totalCostToState.toLocaleString()}`,
                      accent: 'text-[#ff2e4c]',
                    },
                    {
                      label: 'Pursuits Evaded',
                      value: String(career.rapSheet.pursuitsEvaded),
                      accent: 'text-[#38bdf8]',
                    },
                    {
                      label: 'Times Busted',
                      value: String(career.rapSheet.timesBusted),
                      accent: 'text-white',
                    },
                    {
                      label: 'Units Disabled',
                      value: String(career.rapSheet.copsDisabled),
                      accent: 'text-white',
                    },
                    {
                      label: 'Roadblocks',
                      value: String(career.rapSheet.roadblocksDodged),
                      accent: 'text-white',
                    },
                    {
                      label: 'Spike Strips',
                      value: String(career.rapSheet.spikeStripsEvaded),
                      accent: 'text-white',
                    },
                    {
                      label: 'Infractions',
                      value: String(career.rapSheet.totalInfractions),
                      accent: 'text-white',
                    },
                    {
                      label: 'Longest Chase',
                      value: `${career.rapSheet.longestPursuitSec}s`,
                      accent: 'text-white',
                    },
                    {
                      label: 'Races Won',
                      value: `${career.rapSheet.racesWon} / ${career.rapSheet.racesEntered}`,
                      accent: 'text-[#c8ff00]',
                    },
                    {
                      label: 'Top Speed',
                      value: `${career.rapSheet.topSpeedMph} MPH`,
                      accent: 'text-[#38bdf8]',
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="p-4 rounded-xl bg-[#0e131d] border border-white/10"
                    >
                      <div className="text-[11px] text-slate-400">{stat.label}</div>
                      <div className={`text-xl font-bold mt-1 ${stat.accent}`}>{stat.value}</div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-[#0e131d] border border-white/10 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="w-4 h-4 text-[#ff2e4c]" />
                    <span>Blacklist Rivals Defeated: {career.defeatedRanks.length} / 15</span>
                  </div>
                  <button
                    onClick={handleEquipAndDrive}
                    className="px-3.5 py-1.5 rounded-lg bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-bold uppercase cursor-pointer whitespace-nowrap"
                  >
                    Return to Streets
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
