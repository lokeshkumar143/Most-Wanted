import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flag,
  Flame,
  Lock,
  Map as MapIcon,
  MapPin,
  Navigation,
  Play,
  Route,
  ShieldAlert,
  Trophy,
  X,
} from 'lucide-react';
import { getRivalIntel, getRivalMapPosition } from '../game/blacklistIntel';
import { getActiveCar, getRivalProgress, normalizeCarVisuals } from '../game/career';
import { getCarSilhouette } from '../game/carSilhouettes';
import { getRivalRapSheet } from '../game/castPortraits';
import { BLACKLIST_RIVALS, getCarSpec, getComputedCarStats, RACE_EVENTS } from '../game/data';
import type {
  BlacklistRival,
  CareerState,
  CarSpec,
  CarVisuals,
  PostRaceRevealContext,
  RaceEvent,
} from '../game/types';
import { BrandLogo } from './BrandLogo';
import { getEventRouteTelemetry, RivalRouteMapCanvas } from './RivalRouteMapCanvas';
import { TelemetryStatBars } from './TelemetryStatBars';
import { TopStatusStrip } from './TopStatusStrip';

interface BlacklistDashboardModalProps {
  career: CareerState;
  postRaceReveal?: PostRaceRevealContext | null;
  onClose: () => void;
  onChallengeRival: (rival: BlacklistRival, event: RaceEvent) => void;
  onLaunchQualifyingRace?: (event: RaceEvent) => void;
  onSetEventGps?: (event: RaceEvent) => void;
  onStartPursuit?: () => void;
  onTrackRivalGps: (rival: BlacklistRival, x: number, z: number, label: string) => void;
  onPreviewRivalCar?: (spec: CarSpec, visuals: CarVisuals) => void;
  onOrbitShowcase?: (deltaYaw: number, deltaPitch?: number) => void;
  onResetShowcaseOrbit?: () => void;
  onStartHeroPan?: () => void;
  onBossUnlockZoom?: () => void;
  onClearReveal?: () => void;
  onBossUnlockedSound?: () => void;
  onUiHover?: () => void;
  onUiConfirm?: () => void;
}

const BOUNTY_SEGMENTS = 20;

const CarSilhouetteSvg: React.FC<{
  specId: string;
  accentColor: string;
  className?: string;
}> = ({ specId, accentColor, className = 'h-7 w-full' }) => {
  const s = getCarSilhouette(specId);
  const mapX = (z: number) => 60 + z * 44;
  const mapY = (y: number) => 36 - y * 20;

  const rearX = mapX(-s.tailExtend);
  const tailY = mapY(s.tailDeckY);
  const rearFootX = mapX(s.rearGlassFootZFrac);
  const haunchY = mapY(s.haunchY);
  const roofRearX = mapX(s.roofRearZFrac);
  const roofFrontX = mapX(s.roofFrontZFrac);
  const roofY = mapY(s.roofPeakY);
  const cowlX = mapX(s.cowlZFrac);
  const cowlY = mapY(s.cowlY);
  const hoodX = mapX(s.noseExtend * 0.72);
  const hoodY = mapY(s.hoodCrestY);
  const noseX = mapX(s.noseExtend);
  const noseY = mapY(s.noseTipY);
  const baseY = 33.5;

  const bodyPath = [
    `M ${rearX.toFixed(1)} ${baseY}`,
    `L ${rearX.toFixed(1)} ${tailY.toFixed(1)}`,
    `L ${rearFootX.toFixed(1)} ${haunchY.toFixed(1)}`,
    `L ${roofRearX.toFixed(1)} ${roofY.toFixed(1)}`,
    `L ${roofFrontX.toFixed(1)} ${roofY.toFixed(1)}`,
    `L ${cowlX.toFixed(1)} ${cowlY.toFixed(1)}`,
    `L ${hoodX.toFixed(1)} ${hoodY.toFixed(1)}`,
    `L ${noseX.toFixed(1)} ${noseY.toFixed(1)}`,
    `L ${noseX.toFixed(1)} ${baseY}`,
    'Z',
  ].join(' ');

  return (
    <svg viewBox="0 0 120 40" className={className} aria-hidden="true">
      <line x1="6" y1="35" x2="114" y2="35" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <path d={bodyPath} fill={accentColor} fillOpacity="0.22" stroke={accentColor} strokeWidth="1.4" />
      <circle cx="34" cy="33.5" r="4.8" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1.1" />
      <circle cx="86" cy="33.5" r="4.8" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1.1" />
    </svg>
  );
};

export const BlacklistDashboardModal: React.FC<BlacklistDashboardModalProps> = ({
  career,
  postRaceReveal,
  onClose,
  onChallengeRival,
  onLaunchQualifyingRace,
  onSetEventGps,
  onStartPursuit,
  onTrackRivalGps,
  onPreviewRivalCar,
  onOrbitShowcase,
  onResetShowcaseOrbit,
  onStartHeroPan,
  onBossUnlockZoom,
  onClearReveal,
  onBossUnlockedSound,
  onUiHover,
  onUiConfirm,
}) => {
  // Ordered #15 -> #01 left-to-right for progression climb
  const orderedRivals = useMemo(
    () => [...BLACKLIST_RIVALS].sort((a, b) => b.rank - a.rank),
    [],
  );

  const initialRank =
    postRaceReveal?.targetRank && postRaceReveal.targetRank > 0
      ? postRaceReveal.targetRank
      : career.currentTargetRank > 0
        ? career.currentTargetRank
        : 1;
  const [selectedRank, setSelectedRank] = useState<number>(initialRank);
  const [insideRival, setInsideRival] = useState<boolean>(false);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [unlockPulseRank, setUnlockPulseRank] = useState<number | null>(null);
  const [revealStage, setRevealStage] = useState<'idle' | 'checkoff' | 'filling' | 'done'>(
    postRaceReveal ? 'checkoff' : 'idle',
  );
  const [revealFillFrac, setRevealFillFrac] = useState<number>(postRaceReveal ? 0 : 1);
  const [showBossUnlockStamp, setShowBossUnlockStamp] = useState<boolean>(false);
  const unlockCuePlayedRef = useRef<Set<number>>(new Set());
  const stripRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const activeCar = getActiveCar(career);
  const activeCarSpec = getCarSpec(activeCar.specId);
  const playerCarStats = useMemo(
    () => getComputedCarStats(activeCarSpec, activeCar.upgrades),
    [activeCarSpec, activeCar.upgrades],
  );
  const selectedRival =
    orderedRivals.find((r) => r.rank === selectedRank) ?? orderedRivals[0];
  const selectedSpec = getCarSpec(selectedRival.carSpecId);
  const rivalCarMetrics = useMemo(
    () => ({
      topSpeedMph: selectedSpec.baseTopSpeed,
      accel: selectedSpec.baseAccel,
      handling: selectedSpec.baseHandling,
      nitrous: Math.min(100, 56 + (16 - selectedRival.rank) * 3),
    }),
    [selectedSpec, selectedRival.rank],
  );
  const playerCarMetrics = useMemo(
    () => ({
      topSpeedMph: playerCarStats.topSpeed,
      accel: playerCarStats.accel,
      handling: playerCarStats.handling,
      nitrous: playerCarStats.nitrous,
    }),
    [playerCarStats],
  );
  const districtPursuitEvents = useMemo(() => {
    const dist = selectedRival.district;
    const bountyEv =
      RACE_EVENTS.find((e) => e.type === 'bountyRun' && e.district === dist) ??
      RACE_EVENTS.find((e) => e.type === 'bountyRun');
    const takedownEv =
      RACE_EVENTS.find((e) => e.type === 'takedown' && e.district === dist) ??
      RACE_EVENTS.find((e) => e.type === 'takedown');
    return { bountyEv, takedownEv };
  }, [selectedRival.district]);
  const selectedIntel = getRivalIntel(selectedRival.rank);
  const selectedSheet = getRivalRapSheet(selectedRival.rank);
  const rivalProgress = useMemo(
    () => getRivalProgress(career, selectedRival),
    [career, selectedRival],
  );

  const activeTargetRival =
    orderedRivals.find((r) => r.rank === career.currentTargetRank) ?? orderedRivals[0];
  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);
  const isCurrentTarget = selectedRival.rank === career.currentTargetRank;
  const isLocked = !isDefeated && !isCurrentTarget;
  const isBossUnlocked = isCurrentTarget && rivalProgress.canChallenge;
  const canLaunchShowdown = isDefeated || isBossUnlocked;

  const callbacksRef = useRef({
    onPreviewRivalCar,
    onClose,
    onUiHover,
    onUiConfirm,
    onBossUnlockedSound,
    onStartHeroPan,
    onBossUnlockZoom,
    onClearReveal,
  });
  callbacksRef.current = {
    onPreviewRivalCar,
    onClose,
    onUiHover,
    onUiConfirm,
    onBossUnlockedSound,
    onStartHeroPan,
    onBossUnlockZoom,
    onClearReveal,
  };

  // Trigger crisp metallic unlock sound & crimson border pulse when the active target hits 100%
  useEffect(() => {
    if (isBossUnlocked && !postRaceReveal && !unlockCuePlayedRef.current.has(selectedRival.rank)) {
      unlockCuePlayedRef.current.add(selectedRival.rank);
      setUnlockPulseRank(selectedRival.rank);
      callbacksRef.current.onBossUnlockedSound?.();
      const timer = window.setTimeout(() => {
        setUnlockPulseRank((curr) => (curr === selectedRival.rank ? null : curr));
      }, 2800);
      return () => window.clearTimeout(timer);
    }
  }, [isBossUnlocked, selectedRival.rank, postRaceReveal]);

  // Sync live 3D car preview with each rival's signature livery when selected rival changes
  useEffect(() => {
    const spec = getCarSpec(selectedRival.carSpecId);
    const rivalVisuals = normalizeCarVisuals(selectedRival.visuals, selectedRival.carSpecId);
    callbacksRef.current.onPreviewRivalCar?.(spec, rivalVisuals);
  }, [selectedRival.rank, selectedRival.carSpecId]);

  // Choreographed Post-Race Blacklist Rival Car & Milestone Reveal
  useEffect(() => {
    if (!postRaceReveal) return;
    setSelectedRank(postRaceReveal.targetRank);
    setDrawerOpen(true);
    setInsideRival(false);
    setRevealStage('checkoff');
    setRevealFillFrac(0);
    setShowBossUnlockStamp(false);

    // Kick off slow hero camera pan across the active rival's hood, wheels & custom livery
    const panTimer = window.setTimeout(() => {
      callbacksRef.current.onStartHeroPan?.();
    }, 60);

    // 0.24s: Snap the just-completed race badge into [✓] COMPLETED with audio confirm
    const checkTimer = window.setTimeout(() => {
      if (postRaceReveal.result.won) {
        callbacksRef.current.onUiConfirm?.();
      }
      setRevealStage('filling');
    }, 240);

    // 0.30s -> 1.12s: Smoothly fill Race Wins, Milestones & Police Bounty bars with metallic audio ticks
    let raf = 0;
    let lastTickSegment = -1;
    const fillStartTimer = window.setTimeout(() => {
      const start = performance.now();
      const durationMs = 820;
      const animateFill = (now: number) => {
        const raw = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - raw, 3);
        setRevealFillFrac(eased);
        const seg = Math.floor(eased * 10);
        if (seg > lastTickSegment && seg > 0) {
          lastTickSegment = seg;
          callbacksRef.current.onUiHover?.();
        }
        if (raw < 1) {
          raf = requestAnimationFrame(animateFill);
        } else {
          setRevealStage('done');
        }
      };
      raf = requestAnimationFrame(animateFill);
    }, 300);

    // 1.18s: If all requirements hit 100%, trigger unmistakable BOSS DUEL UNLOCKED stamp + 3D zoom!
    const targetRivalObj =
      orderedRivals.find((r) => r.rank === postRaceReveal.targetRank) ?? orderedRivals[0];
    const unlockedAfterRace = getRivalProgress(career, targetRivalObj).canChallenge;
    const unlockTimer = window.setTimeout(() => {
      setRevealFillFrac(1);
      setRevealStage('done');
      if (unlockedAfterRace) {
        setShowBossUnlockStamp(true);
        setUnlockPulseRank(postRaceReveal.targetRank);
        unlockCuePlayedRef.current.add(postRaceReveal.targetRank);
        callbacksRef.current.onBossUnlockedSound?.();
        callbacksRef.current.onBossUnlockZoom?.();
      }
    }, 1180);

    return () => {
      window.clearTimeout(panTimer);
      window.clearTimeout(checkTimer);
      window.clearTimeout(fillStartTimer);
      window.clearTimeout(unlockTimer);
      cancelAnimationFrame(raf);
    };
  }, [postRaceReveal, career, orderedRivals]);

  // Smooth scroll selected card into center of horizontal strip
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(
      `[data-rank-card="${selectedRank}"]`,
    );
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selectedRank]);

  // Keyboard navigation Left/Right + Enter (open inside rival) + Escape (back to board / close)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = orderedRivals.findIndex((r) => r.rank === selectedRank);
      if (e.key === 'ArrowRight' && idx < orderedRivals.length - 1) {
        e.preventDefault();
        callbacksRef.current.onUiHover?.();
        setSelectedRank(orderedRivals[idx + 1].rank);
        setDrawerOpen(true);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        callbacksRef.current.onUiHover?.();
        setSelectedRank(orderedRivals[idx - 1].rank);
        setDrawerOpen(true);
      } else if (e.key === 'Enter' && !insideRival) {
        e.preventDefault();
        setInsideRival(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (insideRival) {
          setInsideRival(false);
        } else {
          callbacksRef.current.onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orderedRivals, selectedRank, insideRival]);

  const stepSelection = (dir: -1 | 1) => {
    const idx = orderedRivals.findIndex((r) => r.rank === selectedRank);
    const nextIdx = Math.max(0, Math.min(orderedRivals.length - 1, idx + dir));
    if (nextIdx !== idx) {
      onUiHover?.();
      setSelectedRank(orderedRivals[nextIdx].rank);
      setDrawerOpen(true);
    }
  };

  const bossEvent =
    RACE_EVENTS.find((e) => e.id === selectedRival.bossEvents[0]) ??
    RACE_EVENTS.find((e) => e.isBossEvent && e.unlockRank === selectedRival.rank) ??
    RACE_EVENTS[0];

  const bossLegEvents = useMemo(
    () =>
      selectedRival.bossEvents
        .map((id) => RACE_EVENTS.find((e) => e.id === id))
        .filter((e): e is RaceEvent => Boolean(e)),
    [selectedRival.bossEvents],
  );

  // Pre-compute exact route distance & telemetry for every qualifying race + boss leg of this rival
  const eventTelemetryMap = useMemo(() => {
    const map: Record<string, ReturnType<typeof getEventRouteTelemetry>> = {};
    for (const q of rivalProgress.qualifyingRaces) {
      map[q.event.id] = getEventRouteTelemetry(q.event);
    }
    for (const bev of bossLegEvents) {
      if (!map[bev.id]) map[bev.id] = getEventRouteTelemetry(bev);
    }
    return map;
  }, [rivalProgress.qualifyingRaces, bossLegEvents]);

  const nextPendingQualifyingRace =
    rivalProgress.qualifyingRaces.find((r) => !r.completed)?.event ??
    rivalProgress.qualifyingRaces[0]?.event ??
    bossEvent;

  // Keep selectedEventId synced to a valid race of the currently selected rival
  useEffect(() => {
    const validIds = new Set<string>([
      ...rivalProgress.qualifyingRaces.map((r) => r.event.id),
      ...bossLegEvents.map((e) => e.id),
    ]);
    if (!selectedEventId || !validIds.has(selectedEventId)) {
      setSelectedEventId(nextPendingQualifyingRace.id);
    }
  }, [
    selectedRival.rank,
    rivalProgress.qualifyingRaces,
    bossLegEvents,
    nextPendingQualifyingRace.id,
    selectedEventId,
  ]);

  const selectedRaceEvent: RaceEvent = useMemo(() => {
    const qMatch = rivalProgress.qualifyingRaces.find((r) => r.event.id === selectedEventId)?.event;
    if (qMatch) return qMatch;
    const bMatch = bossLegEvents.find((e) => e.id === selectedEventId);
    if (bMatch) return bMatch;
    return nextPendingQualifyingRace;
  }, [selectedEventId, rivalProgress.qualifyingRaces, bossLegEvents, nextPendingQualifyingRace]);

  const selectedRaceIsBossLeg = useMemo(
    () => bossLegEvents.some((e) => e.id === selectedRaceEvent.id),
    [bossLegEvents, selectedRaceEvent.id],
  );
  const selectedRaceTelemetry = useMemo(
    () => eventTelemetryMap[selectedRaceEvent.id] ?? getEventRouteTelemetry(selectedRaceEvent),
    [eventTelemetryMap, selectedRaceEvent],
  );
  const selectedRaceCompleted = career.completedEventIds.includes(selectedRaceEvent.id);

  const openRivalWithEvent = (ev?: RaceEvent) => {
    onUiConfirm?.();
    if (ev) setSelectedEventId(ev.id);
    setInsideRival(true);
  };

  const selectedIndex = orderedRivals.findIndex((r) => r.rank === selectedRank);
  const isRevealTarget = Boolean(postRaceReveal && selectedRival.rank === postRaceReveal.targetRank);
  const animatedBountyCurrent = isRevealTarget && postRaceReveal
    ? Math.round(
        postRaceReveal.previousBounty +
          (rivalProgress.bountyCurrent - postRaceReveal.previousBounty) * revealFillFrac,
      )
    : rivalProgress.bountyCurrent;
  const animatedQualifyingDone = isRevealTarget && postRaceReveal
    ? Math.round(
        postRaceReveal.previousQualifyingDone +
          (rivalProgress.qualifyingDone - postRaceReveal.previousQualifyingDone) * revealFillFrac,
      )
    : rivalProgress.qualifyingDone;
  const animatedMilestonesDone = isRevealTarget && postRaceReveal
    ? Math.round(
        postRaceReveal.previousMilestonesDone +
          (rivalProgress.milestonesDone - postRaceReveal.previousMilestonesDone) * revealFillFrac,
      )
    : rivalProgress.milestonesDone;
  const bountyRatio = Math.min(
    1,
    animatedBountyCurrent / Math.max(1, rivalProgress.bountyRequired),
  );
  const filledBountySegments = Math.round(bountyRatio * BOUNTY_SEGMENTS);
  const rankFormatted = `#${String(selectedRival.rank).padStart(2, '0')}`;
  const currentTargetFormatted = `#${String(Math.max(1, career.currentTargetRank)).padStart(2, '0')}`;

  // ═══════════════════════════════════════════════════════════════════════════
  // INSIDE-RIVAL TACTICAL BRIEFING VIEW (Rival Portrait + Races + Full Route Map)
  // ═══════════════════════════════════════════════════════════════════════════
  if (insideRival) {
    const canLaunchSelectedRace = selectedRaceIsBossLeg ? canLaunchShowdown : !isLocked;

    return (
      <div className="fixed inset-0 z-40 pointer-events-auto flex flex-col bg-[#080A0F]/96 backdrop-blur-md text-[#F4F5F7] overflow-hidden">
        {/* Edge-to-Edge 48px Minimal Status Strip */}
        <TopStatusStrip
          alias={career.driverCallsign || 'PHANTOM'}
          currentRank={career.currentTargetRank}
          defeatedCount={career.defeatedRanks.length}
          cash={career.cash}
          heatLevel={activeCar.heatLevel || 1}
          leftSlot={
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  onUiConfirm?.();
                  setInsideRival(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-white/15 hover:border-[#E62E2D] text-[#F4F5F7] font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span>Blacklist 15</span>
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display font-bold text-base uppercase tracking-[0.08em] text-[#E62E2D] tabular-nums shrink-0">
                  {rankFormatted}
                </span>
                <span className="font-display font-bold text-base uppercase tracking-[0.08em] text-[#F4F5F7] truncate">
                  {selectedRival.name}
                </span>
                <span className="hidden md:inline text-white/20">/</span>
                <span className="hidden md:inline font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E] truncate">
                  {selectedRival.territoryLabel || selectedIntel.territoryLabel}
                </span>
              </div>
            </div>
          }
          rightSlot={
            <div className="flex items-center h-full">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                disabled={selectedIndex <= 0}
                title="Previous Blacklist Rival"
                aria-label="Previous Blacklist Rival"
                className="h-full px-2.5 border-l border-white/10 text-[#CBD5E1] hover:text-white hover:bg-white/[0.04] disabled:opacity-30 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                disabled={selectedIndex >= orderedRivals.length - 1}
                title="Next Blacklist Rival"
                aria-label="Next Blacklist Rival"
                className="h-full px-2.5 border-l border-white/10 text-[#CBD5E1] hover:text-white hover:bg-white/[0.04] disabled:opacity-30 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiConfirm?.();
                  setInsideRival(false);
                }}
                className="h-full px-3 border-l border-white/10 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer whitespace-nowrap hidden sm:inline-flex items-center"
              >
                3D Car View
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiConfirm?.();
                  onClose();
                }}
                className="h-full px-3.5 border-l border-white/10 text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors cursor-pointer"
                aria-label="Close Blacklist 15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          }
        />

        {/* MAIN 2-COLUMN INSIDE-RIVAL WORKSPACE: Left Portrait + Races | Right Full Route Map */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT COLUMN: BLACKLIST RIVAL PORTRAIT PIC + SELECTABLE RACES LIST */}
          <aside className="lg:col-span-4 xl:col-span-4 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0B0D13] overflow-hidden">
            {/* Locked Future Rival Banner if applicable */}
            {isLocked && (
              <div className="px-4 py-2 bg-[#E62E2D]/15 border-b border-[#E62E2D]/40 flex items-center gap-2 shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.12em] text-[#F4F5F7]">
                  Defeat {currentTargetFormatted} ({activeTargetRival.name}) to unlock races
                </span>
              </div>
            )}

            {/* BLACKLIST RIVAL PORTRAIT PIC & IDENTITY HEADER */}
            <div className="p-4 border-b border-white/10 shrink-0 space-y-3 bg-[#0E1119]">
              <div className="flex items-start gap-3.5">
                {/* Framed Blacklist Rival Portrait Pic */}
                <div className="relative w-24 h-28 shrink-0 border border-white/20 bg-[#080A0F] overflow-hidden">
                  {selectedSheet.photoUrl ? (
                    <>
                      <img
                        src={selectedSheet.photoUrl}
                        alt={`${rankFormatted} ${selectedRival.name}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
                    </>
                  ) : (
                    <div
                      className="w-full h-full flex flex-col items-center justify-between p-2"
                      style={{
                        background:
                          'linear-gradient(155deg, rgba(230,46,45,0.18) 0%, rgba(11,13,19,0.96) 62%, rgba(56,242,255,0.10) 100%)',
                      }}
                    >
                      <div className="w-full flex items-center justify-between">
                        <span className="font-mono-num text-[9px] text-[#8A909E]">
                          {selectedSheet.caseNumber}
                        </span>
                        <BrandLogo brand={selectedSpec.brand} size={16} />
                      </div>
                      <CarSilhouetteSvg
                        specId={selectedSpec.id}
                        accentColor={isDefeated ? '#10B981' : '#E62E2D'}
                        className="h-8 w-full"
                      />
                      <span className="font-mono-num text-[8px] uppercase tracking-[0.14em] text-[#CBD5E1] truncate w-full text-center">
                        {selectedRival.alias}
                      </span>
                    </div>
                  )}
                  <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between">
                    <span className="font-display font-bold text-lg leading-none text-[#E62E2D] tabular-nums drop-shadow">
                      {rankFormatted}
                    </span>
                    <BrandLogo brand={selectedSpec.brand} size={15} />
                  </div>
                </div>

                {/* Rival Bio & Car Info */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.14em]">
                    <span
                      className={
                        isDefeated || isBossUnlocked
                          ? 'text-[#10B981] font-bold'
                          : isCurrentTarget
                            ? 'text-[#F59E0B] font-bold'
                            : 'text-[#8A909E]'
                      }
                    >
                      {isDefeated
                        ? 'Defeated'
                        : isBossUnlocked
                          ? 'Boss Unlocked'
                          : isCurrentTarget
                            ? 'Active Target'
                            : 'Locked Preview'}
                    </span>
                    <span className="text-white/25">·</span>
                    <span className="text-[#8A909E] truncate">{selectedSheet.caseNumber}</span>
                  </div>
                  <h2 className="font-display font-bold text-2xl uppercase leading-none tracking-[0.04em] text-[#F4F5F7] truncate">
                    {selectedRival.name}
                  </h2>
                  <div className="font-mono-num text-[11px] text-[#CBD5E1] truncate">
                    {selectedRival.alias} · {selectedSpec.brand} {selectedSpec.name}
                  </div>
                  <p className="text-[11px] text-[#8A909E] italic line-clamp-2 pt-0.5 leading-snug">
                    &ldquo;{selectedRival.quote}&rdquo;
                  </p>
                </div>
              </div>

              {/* Unlock Readiness Progress Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.14em]">
                  <span className="text-[#8A909E]">Rival Unlock Readiness</span>
                  <span
                    className={`font-bold tabular-nums ${
                      isDefeated || rivalProgress.canChallenge ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {isDefeated
                      ? 'Cleared'
                      : `${rivalProgress.overallMetCount} / ${rivalProgress.overallTotalCount} Met`}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    rivalProgress.qualifyingMet,
                    rivalProgress.milestonesMet,
                    rivalProgress.bountyMet,
                  ].map((met, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 ${isDefeated || met ? 'bg-[#10B981]' : 'bg-white/12'}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* SCROLLABLE RACES LIST (SELECT ANY RACE TO VIEW FULL ROUTE & DISTANCE ON MAP) */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 01. Qualifying Races */}
              <section className="space-y-2">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <h3 className="text-[#F4F5F7] font-bold">01. Qualifying Races</h3>
                  <span
                    className={`tabular-nums font-bold ${
                      rivalProgress.qualifyingMet ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {rivalProgress.qualifyingDone} / {rivalProgress.qualifyingRequired} Done
                  </span>
                </div>

                <div className="space-y-2">
                  {rivalProgress.qualifyingRaces.map((item) => {
                    const ev = item.event;
                    const tm = eventTelemetryMap[ev.id] ?? getEventRouteTelemetry(ev);
                    const isSel = selectedRaceEvent.id === ev.id;
                    const done = item.completed;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        data-testid={`rival-map-race-${ev.id}`}
                        onClick={() => {
                          onUiHover?.();
                          setSelectedEventId(ev.id);
                        }}
                        className={`w-full text-left p-3 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38F2FF] ${
                          isSel
                            ? 'bg-[#38F2FF]/[0.10] border-[#38F2FF]'
                            : done
                              ? 'bg-[#10B981]/[0.06] border-[#10B981]/35 hover:border-[#38F2FF]/60'
                              : 'bg-white/[0.025] border-white/12 hover:border-white/30 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span
                              className="font-bold uppercase tracking-[0.12em] shrink-0"
                              style={{ color: item.categoryAccent }}
                            >
                              {item.categoryShort}
                            </span>
                            <span className="text-white/25">·</span>
                            <span className="text-[#8A909E] truncate">{item.districtLabel}</span>
                          </div>
                          <span className="text-[#38F2FF] font-bold tabular-nums shrink-0">
                            {tm.totalRaceDistanceKm.toFixed(2)} km
                          </span>
                        </div>

                        <div className="mt-1 font-display font-bold text-base uppercase tracking-[0.03em] text-[#F4F5F7] truncate">
                          {ev.name}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-num text-[10px] tabular-nums">
                          <span className="text-[#F59E0B]">
                            +${ev.cashReward.toLocaleString()} · +{ev.bountyReward.toLocaleString()} BTY
                          </span>
                          <span
                            className={`font-bold uppercase ${
                              isSel
                                ? 'text-[#38F2FF]'
                                : done
                                  ? 'text-[#10B981]'
                                  : isLocked
                                    ? 'text-[#8A909E]'
                                    : 'text-[#CBD5E1]'
                            }`}
                          >
                            {isSel
                              ? 'On Map'
                              : done
                                ? 'Completed'
                                : isLocked
                                  ? 'Locked'
                                  : `${tm.isLoop ? `${ev.laps} Laps` : '1 Lap'} · ${tm.analysis.checkpoints.length} CPs`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 02. Boss Showdown Series Legs (Also selectable to preview full route & distance!) */}
              <section className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <h3 className="text-[#F4F5F7] font-bold">
                    02. {selectedRival.rank === 1 ? '5-Race Grand Finale' : 'Boss Showdown Series'}
                  </h3>
                  <span
                    className={`font-bold ${
                      canLaunchShowdown ? 'text-[#10B981]' : 'text-[#E62E2D]'
                    }`}
                  >
                    {canLaunchShowdown ? 'Unlocked' : 'Locked'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {bossLegEvents.map((ev, legIdx) => {
                    const tm = eventTelemetryMap[ev.id] ?? getEventRouteTelemetry(ev);
                    const isSel = selectedRaceEvent.id === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        data-testid={`rival-map-boss-${ev.id}`}
                        onClick={() => {
                          onUiHover?.();
                          setSelectedEventId(ev.id);
                        }}
                        className={`w-full text-left px-3 py-2.5 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38F2FF] ${
                          isSel
                            ? 'bg-[#E62E2D]/16 border-[#E62E2D]'
                            : 'bg-white/[0.02] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                          <span className="text-[#E62E2D] font-bold uppercase tracking-[0.12em]">
                            Boss Leg {legIdx + 1} · {ev.type.replace('_', ' ')}
                          </span>
                          <span className="text-[#38F2FF] font-bold tabular-nums shrink-0">
                            {tm.totalRaceDistanceKm.toFixed(2)} km
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm uppercase text-[#F4F5F7] truncate">
                            {ev.name}
                          </span>
                          <span className="font-mono-num text-[10px] text-[#8A909E] shrink-0 tabular-nums">
                            {tm.isLoop ? `${ev.laps}L` : 'Sprint'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 03. Milestones & Bounty Compact Tracker */}
              <section className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <span className="text-[#8A909E] font-bold">03. Milestones &amp; Bounty</span>
                  <span className="text-[#CBD5E1] tabular-nums">
                    {rivalProgress.milestonesDone}/{rivalProgress.milestonesRequired} MS ·{' '}
                    {rivalProgress.bountyCurrent.toLocaleString()}/
                    {rivalProgress.bountyRequired.toLocaleString()} BTY
                  </span>
                </div>
                <div className="space-y-1.5">
                  {rivalProgress.milestoneChecklist.map((ms) => (
                    <div
                      key={ms.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white/[0.02] border border-white/8 font-mono-num text-[10px]"
                    >
                      <span className={ms.done ? 'text-[#10B981] truncate' : 'text-[#CBD5E1] truncate'}>
                        {ms.done ? '[✓] ' : '[ ] '}
                        {ms.label}
                      </span>
                      <span
                        className={`tabular-nums font-bold shrink-0 ${
                          ms.done ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {ms.currentText}/{ms.targetText}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </aside>

          {/* RIGHT MAIN PANEL: SELECTED RACE DISTANCE TELEMETRY + LIVE FULL-ROUTE MAP + LAUNCH BAR */}
          <main className="lg:col-span-8 xl:col-span-8 min-h-0 flex flex-col bg-[#080C14] overflow-hidden">
            {/* Selected Race Header + 4-Metric Distance & Route Telemetry Strip */}
            <div className="px-5 py-3.5 border-b border-white/10 bg-[#0B0F1A] shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E]">
                    <span className="text-[#38F2FF] font-bold">
                      {selectedRaceIsBossLeg
                        ? `Boss Showdown · ${selectedRaceEvent.type.replace('_', ' ')}`
                        : selectedRaceEvent.type.replace('_', ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase">{selectedRaceEvent.district}</span>
                    {selectedRaceCompleted && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#10B981] font-bold">Completed</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-0.5 font-display font-bold text-2xl uppercase tracking-[0.04em] text-[#F4F5F7] truncate">
                    {selectedRaceEvent.name}
                  </h3>
                </div>
                <div className="text-right font-mono-num tabular-nums shrink-0">
                  <div className="text-sm font-bold text-[#F59E0B]">
                    +${selectedRaceEvent.cashReward.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#CBD5E1]">
                    +{selectedRaceEvent.bountyReward.toLocaleString()} Bounty
                  </div>
                </div>
              </div>

              {/* 4-Column Distance & Route Telemetry Strip */}
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="px-3 py-2 bg-[#080C14] border border-white/10">
                  <div className="font-mono-num text-[9px] uppercase tracking-[0.16em] text-[#8A909E]">
                    Total Distance
                  </div>
                  <div
                    data-testid="selected-race-distance"
                    className="mt-0.5 font-mono-num text-base font-bold text-[#38F2FF] tabular-nums"
                  >
                    {selectedRaceTelemetry.totalRaceDistanceKm.toFixed(2)} km
                  </div>
                  <div className="font-mono-num text-[10px] text-[#8A909E] tabular-nums">
                    {selectedRaceTelemetry.isLoop
                      ? `${selectedRaceEvent.laps} Laps · ${selectedRaceTelemetry.lapLengthKm.toFixed(2)} km/lap`
                      : 'Point-to-Point · 1 Lap'}
                  </div>
                </div>

                <div className="px-3 py-2 bg-[#080C14] border border-white/10">
                  <div className="font-mono-num text-[9px] uppercase tracking-[0.16em] text-[#8A909E]">
                    {selectedRaceTelemetry.isLoop ? 'Span vs Loop' : 'Direct vs Route'}
                  </div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-[#F4F5F7] tabular-nums">
                    {selectedRaceTelemetry.directOrSpanKm.toFixed(2)} /{' '}
                    {selectedRaceTelemetry.lapLengthKm.toFixed(2)} km
                  </div>
                  <div className="font-mono-num text-[10px] text-[#8A909E] tabular-nums">
                    {selectedRaceTelemetry.orderedStreets.length} route streets
                  </div>
                </div>

                <div className="px-3 py-2 bg-[#080C14] border border-white/10">
                  <div className="font-mono-num text-[9px] uppercase tracking-[0.16em] text-[#8A909E]">
                    Checkpoints
                  </div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-[#F4F5F7] tabular-nums">
                    {selectedRaceTelemetry.analysis.checkpoints.length} gates
                  </div>
                  <div className="font-mono-num text-[10px] text-[#8A909E]">
                    {selectedRaceTelemetry.isLoop ? 'START loop gate' : 'START → FINISH'}
                  </div>
                </div>

                <div className="px-3 py-2 bg-[#080C14] border border-white/10">
                  <div className="font-mono-num text-[9px] uppercase tracking-[0.16em] text-[#8A909E]">
                    Sharp Turns
                  </div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-[#F59E0B] tabular-nums">
                    {selectedRaceTelemetry.analysis.corners.length} corners
                  </div>
                  <div className="font-mono-num text-[10px] text-[#8A909E]">
                    Pink braking zones
                  </div>
                </div>
              </div>
            </div>

            {/* LIVE INTERACTIVE FAIRHAVEN FULL-ROUTE MAP CANVAS */}
            <div className="flex-1 min-h-0 p-3.5 flex flex-col">
              <RivalRouteMapCanvas
                event={selectedRaceEvent}
                rivalLabel={`${rankFormatted} ${selectedRival.name}`}
              />
            </div>

            {/* BOTTOM ACTION BAR: START SELECTED RACE OR SET GPS */}
            <div className="px-5 py-3 border-t border-white/10 bg-[#0B0C0E] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 font-mono-num text-[11px] text-[#8A909E]">
                <span className="text-[#F4F5F7] font-bold">
                  {selectedRaceTelemetry.orderedStreets[0]?.streetName || 'Fairhaven City'}
                </span>
                <span className="mx-2 text-white/25">·</span>
                <span className="tabular-nums">
                  {selectedRaceTelemetry.totalRaceDistanceKm.toFixed(2)} km full road-following route
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {!isLocked && onSetEventGps && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      onSetEventGps(selectedRaceEvent);
                    }}
                    className="px-4 py-2.5 border border-white/18 hover:border-[#F59E0B] text-[#F4F5F7] font-mono-num text-[11px] font-bold uppercase tracking-[0.12em] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Set GPS</span>
                  </button>
                )}

                {canLaunchSelectedRace ? (
                  <button
                    type="button"
                    data-testid="launch-selected-rival-race-btn"
                    onClick={() => {
                      onUiConfirm?.();
                      if (selectedRaceIsBossLeg) {
                        onChallengeRival(selectedRival, selectedRaceEvent);
                      } else if (onLaunchQualifyingRace) {
                        onLaunchQualifyingRace(selectedRaceEvent);
                      } else {
                        onChallengeRival(selectedRival, selectedRaceEvent);
                      }
                    }}
                    className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.12em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {selectedRaceIsBossLeg
                        ? `Start Boss Race · ${selectedRival.name}`
                        : selectedRaceCompleted
                          ? 'Replay Race'
                          : 'Start Race'}
                    </span>
                  </button>
                ) : (
                  <div className="px-4 py-2.5 bg-white/[0.04] border border-white/15 font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#F59E0B] inline-flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isLocked
                        ? `Defeat ${currentTargetFormatted} to unlock`
                        : rivalProgress.remainingSummary || 'Complete qualifying goals to unlock'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden">
      {/* Subtle Vignette keeping live 3D Rival Vehicle Showcase Visible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,12,14,0.75) 0%, rgba(11,12,14,0.16) 38%, rgba(11,12,14,0.68) 76%, rgba(11,12,14,0.95) 100%)',
        }}
      />

      {/* Edge-to-Edge 48px Minimal Status Strip */}
      <TopStatusStrip
        alias={career.driverCallsign || 'PHANTOM'}
        currentRank={career.currentTargetRank}
        defeatedCount={career.defeatedRanks.length}
        cash={career.cash}
        heatLevel={activeCar.heatLevel || 1}
        leftSlot={
          <div className="flex items-center gap-2.5">
            <Crosshair className="w-4 h-4 text-[#E62E2D]" />
            <span className="font-display font-bold text-base uppercase tracking-[0.12em] text-[#F4F5F7]">
              BLACKLIST 15
            </span>
            <span className="font-mono-num text-[10px] text-[#8A909E] hidden sm:inline">
              {career.defeatedRanks.length}/15 CLEARED
            </span>
          </div>
        }
        rightSlot={
          <div className="flex items-center h-full">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="h-full px-3.5 border-l border-white/10 font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer whitespace-nowrap"
            >
              {drawerOpen ? 'HIDE DOSSIER' : 'OPEN DOSSIER'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUiConfirm?.();
                onClose();
              }}
              className="h-full px-3.5 border-l border-white/10 text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors cursor-pointer"
              aria-label="Close Blacklist 15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {/* MIDDLE STAGE: Live 3D Rival Turntable Bay (Drag to Orbit) + Right-Hand Slide-Out Qualification Dossier */}
      <div className="relative z-10 flex-1 min-h-0 flex items-stretch justify-between px-4 sm:px-6 py-4 gap-4 overflow-hidden">
        {/* Interactive transparent pointer-drag hit layer over the 3D car showcase */}
        <div
          className="flex-1 min-w-0 relative flex flex-col justify-between pointer-events-auto cursor-grab active:cursor-grabbing select-none"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            dragStateRef.current = { active: true, x: e.clientX, y: e.clientY };
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragStateRef.current.active) return;
            const dx = e.clientX - dragStateRef.current.x;
            const dy = e.clientY - dragStateRef.current.y;
            dragStateRef.current.x = e.clientX;
            dragStateRef.current.y = e.clientY;
            onOrbitShowcase?.(dx * 0.009, dy * 0.004);
          }}
          onPointerUp={(e) => {
            if (!dragStateRef.current.active) return;
            dragStateRef.current.active = false;
            try {
              (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
            } catch {
              // ignore release errors
            }
          }}
          onPointerCancel={() => {
            dragStateRef.current.active = false;
          }}
        >
          {/* Top-Left Rival Identity & 3D Signature Car Nameplate */}
          <div className="animate-slide-right pointer-events-none">
            <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.2em]">
              <span
                className={
                  isDefeated
                    ? 'text-[#10B981] font-semibold'
                    : isBossUnlocked
                      ? 'text-[#10B981] font-semibold'
                      : isCurrentTarget
                        ? 'text-[#F59E0B] font-semibold'
                        : 'text-[#8A909E]'
                }
              >
                {isDefeated
                  ? 'RIVAL DEFEATED'
                  : isBossUnlocked
                    ? 'BOSS RACE UNLOCKED'
                    : isCurrentTarget
                      ? 'ACTIVE BLACKLIST TARGET'
                      : `LOCKED · DEFEAT RIVAL ${currentTargetFormatted}`}
              </span>
              <span className="text-white/20">/</span>
              <span className="text-[#8A909E]">
                {selectedRival.territoryLabel || selectedIntel.territoryLabel}
              </span>
            </div>

            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-display font-bold text-6xl sm:text-7xl leading-none text-[#E62E2D] tabular-nums">
                {rankFormatted}
              </span>
              <div>
                <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.04em] leading-none text-[#F4F5F7]">
                  {selectedRival.name}
                </h2>
                <div className="mt-1.5 flex items-center gap-2">
                  <BrandLogo brand={selectedSpec.brand} size={20} />
                  <span
                    data-testid="rival-3d-car-nameplate"
                    className="font-display font-bold text-base sm:text-lg uppercase tracking-[0.06em] text-[#F4F5F7]"
                  >
                    {selectedSpec.brand} {selectedSpec.name}
                  </span>
                  <span
                    className="inline-block w-3 h-3 border border-white/40 shrink-0"
                    style={{ backgroundColor: selectedRival.visuals.paintColor }}
                    title="Signature Paint"
                  />
                </div>
              </div>
            </div>

            {selectedRival.rank === 1 && (
              <div className="mt-2.5 inline-flex items-center gap-2 bg-[#E62E2D]/18 border border-[#E62E2D]/70 px-3 py-1 chamfer-4">
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.16em] text-[#F4F5F7]">
                  ULTIMATE TARGET · YOUR STOLEN BMW M3 GTR · 5-RACE GRAND FINALE
                </span>
              </div>
            )}

            <p className="mt-2 max-w-md text-xs text-[#CBD5E1]/85 italic hidden lg:block">
              &ldquo;{selectedRival.quote}&rdquo;
            </p>

            {/* Primary CTA to move INSIDE this Blacklist Rival (Portrait + Races + Full Route Map) */}
            <div className="mt-3 flex flex-wrap items-center gap-2 pointer-events-auto">
              <button
                type="button"
                data-testid="enter-rival-dossier-btn"
                onClick={() => openRivalWithEvent()}
                className="px-4 py-2 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-xs sm:text-sm uppercase tracking-[0.12em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer shadow-[0_10px_28px_rgba(230,46,45,0.32)]"
              >
                <MapIcon className="w-4 h-4 shrink-0" />
                <span>
                  Open {rankFormatted} {selectedRival.name} · Races &amp; Route Map
                </span>
              </button>
              {onResetShowcaseOrbit && (
                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    onResetShowcaseOrbit();
                  }}
                  className="px-3 py-2 bg-[#0B0C0E]/85 border border-white/15 hover:border-[#38F2FF]/60 text-[#CBD5E1] hover:text-[#38F2FF] font-mono-num text-[10px] uppercase tracking-[0.14em] chamfer-4 transition-colors cursor-pointer"
                >
                  360° AUTO-SPIN
                </button>
              )}
            </div>
          </div>

          {/* Bottom-Left 3D Showcase Telemetry Comparison Card (Rival Car vs Player Car) */}
          <div className="mt-auto flex flex-col gap-2.5 max-w-[390px] pointer-events-auto">
            <div
              data-testid="rival-vs-player-comparison"
              className="bg-[#0B0C0E]/88 border border-white/14 chamfer-4 px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-num text-[9px] font-bold uppercase tracking-[0.16em] text-[#E62E2D] shrink-0">
                    3D SHOWCASE
                  </span>
                  <span className="font-display font-bold text-xs uppercase tracking-[0.06em] text-[#F4F5F7] truncate">
                    {rankFormatted} {selectedSpec.brand} {selectedSpec.name}
                  </span>
                </div>
                <span className="font-mono-num text-[9px] text-[#38F2FF] uppercase tracking-[0.12em] shrink-0">
                  DRAG TO ORBIT
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 mb-2 text-[9px] font-mono-num uppercase tracking-[0.12em]">
                <span className="text-[#8A909E] truncate">
                  RIVAL: {rivalCarMetrics.topSpeedMph} MPH · ACC {rivalCarMetrics.accel} · HND {rivalCarMetrics.handling}
                </span>
                <span className="text-[#10B981] shrink-0">
                  VS YOUR {activeCarSpec.name.toUpperCase()}
                </span>
              </div>

              <TelemetryStatBars
                current={rivalCarMetrics}
                compare={playerCarMetrics}
                compareLabel={`YOUR ${activeCarSpec.brand.toUpperCase()} ${activeCarSpec.name.toUpperCase()}`}
                compact
                segments={14}
              />
            </div>

            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                disabled={selectedIndex <= 0}
                className="p-2 bg-[#0B0C0E]/90 border border-white/15 chamfer-4 text-[#F4F5F7] hover:border-white/35 disabled:opacity-30 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E62E2D]"
                aria-label="Previous Rival"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                disabled={selectedIndex >= orderedRivals.length - 1}
                className="p-2 bg-[#0B0C0E]/90 border border-white/15 chamfer-4 text-[#F4F5F7] hover:border-white/35 disabled:opacity-30 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E62E2D]"
                aria-label="Next Rival"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="ml-1 font-mono-num text-[10px] uppercase tracking-[0.15em] text-[#CBD5E1]/80">
                ← / → SWITCH RIVAL · DRAG BAY TO INSPECT 3D RIDE
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT-HAND SLIDE-OUT RIVAL QUALIFICATION DRAWER */}
        {drawerOpen && (
          <aside
            key={selectedRival.rank}
            aria-label={`Rival ${rankFormatted} ${selectedRival.name} Qualification Dossier`}
            className={`pointer-events-auto w-full max-w-[436px] ml-auto glass-panel-dense corner-brackets chamfer-6 flex flex-col overflow-hidden animate-slide-left transition-colors ${
              unlockPulseRank === selectedRival.rank
                ? 'animate-unlock-pulse border-[#E62E2D]'
                : isBossUnlocked
                  ? 'border-[#E62E2D]/65'
                  : 'border-white/12'
            }`}
          >
            {/* Post-Race Progress Reveal Stamp / BOSS DUEL UNLOCKED Banner */}
            {showBossUnlockStamp && isRevealTarget && isBossUnlocked && (
              <div
                data-testid="boss-duel-unlocked-stamp"
                className="px-5 py-3 bg-[#E62E2D] border-b border-white/25 flex items-center justify-between gap-3 shrink-0 animate-stamp-slam"
              >
                <div className="min-w-0">
                  <div className="font-mono-num text-[9px] font-bold uppercase tracking-[0.22em] text-[#FEF08A]">
                    100% REQUIREMENTS MET · CAMERA LOCKED ON TARGET
                  </div>
                  <div className="font-display font-bold text-xl uppercase tracking-[0.06em] text-[#F4F5F7] leading-tight">
                    BOSS DUEL UNLOCKED
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    onClearReveal?.();
                    onChallengeRival(selectedRival, bossEvent);
                  }}
                  className="px-3.5 py-2 bg-[#0B0C0E] hover:bg-[#171A21] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] chamfer-4 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  CHALLENGE NOW
                </button>
              </div>
            )}

            {/* Locked Future Rival Preview Banner (#14 -> #01) */}
            {isLocked && (
              <div
                data-testid="locked-dossier-banner"
                className="px-5 py-2.5 bg-[#E62E2D]/14 border-b border-[#E62E2D]/40 flex items-center gap-2.5 shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4F5F7]">
                  DEFEAT RIVAL {currentTargetFormatted} ({activeTargetRival.name.toUpperCase()}) TO UNLOCK THIS DOSSIER
                </span>
              </div>
            )}

            {/* DRAWER HEADER: Rank, Street Name, Signature Car, Territory & Overall Unlock Readiness */}
            <div className="px-5 py-3.5 border-b border-white/10 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedSheet.photoUrl ? (
                    <img
                      src={selectedSheet.photoUrl}
                      alt={selectedRival.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 object-cover object-top border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 border border-white/15 bg-white/[0.04] flex items-center justify-center font-mono-num text-sm font-bold text-[#E62E2D] shrink-0">
                      {rankFormatted}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E]">
                      <span className="text-[#E62E2D] font-bold">{rankFormatted}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {selectedRival.territoryLabel || selectedRival.district}
                      </span>
                    </div>
                    <div className="font-display font-bold text-xl uppercase leading-tight text-[#F4F5F7] truncate">
                      {selectedRival.name}
                      <span className="text-xs font-mono-num font-normal text-[#8A909E] ml-2">
                        {selectedSpec.brand} {selectedSpec.name}
                      </span>
                    </div>
                  </div>
                </div>
                <BrandLogo brand={selectedSpec.brand} size={24} />
              </div>

              {/* Overall Unlock Readiness Meter */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.14em]">
                  <span className="text-[#8A909E]">UNLOCK READINESS</span>
                  <span
                    data-testid="overall-readiness"
                    className={`font-bold tabular-nums ${
                      isDefeated || rivalProgress.canChallenge
                        ? 'text-[#10B981]'
                        : isLocked
                          ? 'text-[#8A909E]'
                          : 'text-[#F59E0B]'
                    }`}
                  >
                    {isDefeated
                      ? 'DEFEATED · BOSS CLEARED'
                      : `${rivalProgress.overallMetCount} / ${rivalProgress.overallTotalCount} REQUIREMENTS MET`}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                  {[
                    rivalProgress.qualifyingMet,
                    rivalProgress.milestonesMet,
                    rivalProgress.bountyMet,
                  ].map((met, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 transition-colors duration-300 ${
                        isDefeated || met
                          ? 'bg-[#10B981]'
                          : isLocked
                            ? 'bg-white/10'
                            : 'bg-white/15'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* SCROLLABLE 3-SECTION QUALIFICATION CHECKLIST */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* SECTION 1 — REQUIRED QUALIFYING RACES (2 to 3 Specific Events) */}
              <section aria-labelledby="section-qualifying-races" className="space-y-2.5">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <h3 id="section-qualifying-races" className="text-[#F4F5F7] font-bold">
                    01. Required Qualifying Races
                  </h3>
                  <span
                    className={`tabular-nums font-bold ${
                      rivalProgress.qualifyingMet ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {animatedQualifyingDone} / {rivalProgress.qualifyingRequired} COMPLETED
                  </span>
                </div>

                <div className="space-y-2">
                  {rivalProgress.qualifyingRaces.map((item) => {
                    const ev = item.event;
                    const tm = eventTelemetryMap[ev.id] ?? getEventRouteTelemetry(ev);
                    const isJustCompletedEvent =
                      isRevealTarget &&
                      postRaceReveal?.result.won &&
                      postRaceReveal.result.eventId === ev.id;
                    const done =
                      item.completed && (!isJustCompletedEvent || revealStage !== 'checkoff');
                    const canClick = !isLocked;

                    return (
                      <div
                        key={ev.id}
                        data-testid={`qualifying-race-${ev.id}`}
                        className={`group relative border chamfer-4 transition-all duration-300 ${
                          done
                            ? isJustCompletedEvent
                              ? 'bg-[#10B981]/[0.16] border-[#10B981] shadow-[0_0_16px_rgba(16,185,129,0.22)]'
                              : 'bg-[#10B981]/[0.07] border-[#10B981]/45'
                            : isLocked
                              ? 'bg-white/[0.02] border-white/10 opacity-75'
                              : 'bg-white/[0.03] border-white/14 hover:border-[#38F2FF]/75 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-stretch">
                          <button
                            type="button"
                            onClick={() => openRivalWithEvent(ev)}
                            className="flex-1 min-w-0 px-3.5 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38F2FF]"
                          >
                            {/* Clean unboxed metadata line: Category · Distance · Reward */}
                            <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                              <div className="flex items-center gap-1.5 min-w-0 truncate">
                                <span
                                  className="font-bold uppercase tracking-[0.12em] shrink-0"
                                  style={{ color: item.categoryAccent }}
                                >
                                  {item.categoryShort}
                                </span>
                                <span className="text-white/25" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[#38F2FF] font-bold tabular-nums shrink-0">
                                  {tm.totalRaceDistanceKm.toFixed(2)} km
                                </span>
                              </div>
                              <span className="text-[#F59E0B] tabular-nums shrink-0">
                                +${ev.cashReward.toLocaleString()} · +{ev.bountyReward.toLocaleString()} BTY
                              </span>
                            </div>

                            {/* Event Name */}
                            <div className="mt-1 font-display font-bold text-base uppercase tracking-[0.03em] text-[#F4F5F7] truncate">
                              {ev.name}
                            </div>

                            {/* Explicit Status Line */}
                            <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-num text-[10px] uppercase tracking-[0.12em]">
                              {done ? (
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[#10B981] font-bold ${
                                    isJustCompletedEvent ? 'animate-stamp-slam' : ''
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                                  <span>[✓] COMPLETED</span>
                                </span>
                              ) : isLocked ? (
                                <span className="inline-flex items-center gap-1.5 text-[#8A909E]">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span>VIEW ROUTE ON MAP</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-[#38F2FF] font-bold transition-colors">
                                  <Route className="w-3 h-3 shrink-0" />
                                  <span>SELECT TO VIEW FULL ROUTE</span>
                                </span>
                              )}

                              <span className="text-[#8A909E] tabular-nums shrink-0">
                                {tm.analysis.checkpoints.length} CPs
                              </span>
                            </div>
                          </button>

                          {/* Direct Quick Launch / GPS buttons */}
                          {canClick && (
                            <button
                              type="button"
                              title={`Start ${ev.name} directly`}
                              aria-label={`Start ${ev.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUiConfirm?.();
                                if (onLaunchQualifyingRace) onLaunchQualifyingRace(ev);
                                else onChallengeRival(selectedRival, ev);
                              }}
                              className="w-11 border-l border-white/10 flex flex-col items-center justify-center gap-0.5 text-[#E62E2D] hover:bg-[#E62E2D]/20 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#E62E2D]"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span className="font-mono-num text-[8px] uppercase tracking-[0.12em] font-bold">
                                RACE
                              </span>
                            </button>
                          )}

                          {!isLocked && onSetEventGps && (
                            <button
                              type="button"
                              title={`Set GPS Waypoint to ${ev.name}`}
                              aria-label={`Set GPS Waypoint to ${ev.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUiConfirm?.();
                                onSetEventGps(ev);
                              }}
                              className="w-11 border-l border-white/10 flex flex-col items-center justify-center gap-0.5 text-[#8A909E] hover:text-[#F59E0B] hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span className="font-mono-num text-[8px] uppercase tracking-[0.12em]">
                                GPS
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* SECTION 2 — REQUIRED STUNT / PURSUIT MILESTONES */}
              <section
                aria-labelledby="section-milestones"
                className="pt-4 border-t border-white/10 space-y-2.5"
              >
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <h3 id="section-milestones" className="text-[#F4F5F7] font-bold">
                    02. Stunt &amp; Pursuit Milestones
                  </h3>
                  <span
                    className={`tabular-nums font-bold ${
                      rivalProgress.milestonesMet ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {animatedMilestonesDone} / {rivalProgress.milestonesRequired} CLEARED
                  </span>
                </div>

                <div className="space-y-2">
                  {rivalProgress.milestoneChecklist.map((ms) => {
                    const pct = Math.min(100, Math.round((ms.current / Math.max(1, ms.target)) * 100));
                    return (
                      <div
                        key={ms.id}
                        className={`px-3 py-2 border transition-colors ${
                          ms.done
                            ? 'bg-[#10B981]/[0.06] border-[#10B981]/35'
                            : 'bg-white/[0.02] border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 font-mono-num text-[11px]">
                          <span
                            className={`inline-flex items-start gap-1.5 min-w-0 ${
                              ms.done ? 'text-[#10B981]' : 'text-[#F4F5F7]'
                            }`}
                          >
                            {ms.done ? (
                              <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                            ) : (
                              <span className="text-[#E62E2D] shrink-0 font-bold">[ ]</span>
                            )}
                            <span className="leading-snug">{ms.label}</span>
                          </span>
                          <span
                            className={`tabular-nums font-bold shrink-0 ${
                              ms.done ? 'text-[#10B981]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {ms.currentText} / {ms.targetText}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-3">
                          <div className="flex-1 h-1 bg-white/10">
                            <div
                              className={`h-full transition-all duration-300 ${
                                ms.done ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-[9px] text-[#8A909E] tabular-nums shrink-0">
                            +{ms.bountyReward.toLocaleString()} BTY
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Fairhaven City Stunt & Pursuit Activity Summary */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-num text-[10px] text-[#8A909E] tabular-nums">
                  <span>Speed Traps: {career.speedTrapsCleared?.length ?? 0}</span>
                  <span aria-hidden="true">·</span>
                  <span>Drift Zones: {career.driftZonesCleared?.length ?? 0}</span>
                  <span aria-hidden="true">·</span>
                  <span>Pursuits Evaded: {career.rapSheet.pursuitsEvaded ?? 0}</span>
                </div>
              </section>

              {/* SECTION 3 — REQUIRED POLICE BOUNTY (Segmented Progress Bar) */}
              <section
                aria-labelledby="section-bounty"
                className="pt-4 border-t border-white/10 space-y-2.5"
              >
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <h3 id="section-bounty" className="text-[#F4F5F7] font-bold">
                    03. Required Police Bounty
                  </h3>
                  <span
                    className={`tabular-nums font-bold ${
                      rivalProgress.bountyMet ? 'text-[#10B981]' : 'text-[#F4F5F7]'
                    }`}
                  >
                    {animatedBountyCurrent.toLocaleString()} /{' '}
                    {rivalProgress.bountyRequired.toLocaleString()} BTY
                  </span>
                </div>

                {/* 20-Segment Automotive Bounty Progress Bar */}
                <div
                  role="progressbar"
                  aria-valuenow={Math.min(animatedBountyCurrent, rivalProgress.bountyRequired)}
                  aria-valuemin={0}
                  aria-valuemax={rivalProgress.bountyRequired}
                  aria-label="Required Police Bounty Progress"
                  className="grid gap-[3px]"
                  style={{ gridTemplateColumns: `repeat(${BOUNTY_SEGMENTS}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: BOUNTY_SEGMENTS }, (_, idx) => {
                    const active = idx < filledBountySegments;
                    return (
                      <div
                        key={idx}
                        className={`h-2.5 transition-colors duration-200 ${
                          active
                            ? rivalProgress.bountyMet
                              ? 'bg-[#10B981]'
                              : idx >= BOUNTY_SEGMENTS * 0.7
                                ? 'bg-[#E62E2D]'
                                : 'bg-[#F59E0B]'
                            : 'bg-white/10'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center justify-between font-mono-num text-[10px] tabular-nums">
                  {rivalProgress.bountyMet ? (
                    <span className="inline-flex items-center gap-1.5 text-[#10B981] font-bold">
                      <Check className="w-3 h-3" />
                      BOUNTY TARGET REACHED (100%)
                    </span>
                  ) : (
                    <span className="text-[#8A909E]">
                      {rivalProgress.bountyRemaining.toLocaleString()} BTY remaining
                    </span>
                  )}
                  <span className="text-[#8A909E]">{Math.round(bountyRatio * 100)}%</span>
                </div>
              </section>

              {/* BOSS SERIES SCHEDULE & SIGNATURE MACHINE PREVIEW */}
              <section className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.16em]">
                  <span className="text-[#8A909E]">
                    {selectedRival.rank === 1
                      ? '5-RACE GRAND FINALE'
                      : `${selectedRival.bossEvents.length}-RACE BOSS SHOWDOWN`}
                  </span>
                  <span className="text-[#F59E0B] font-bold truncate max-w-[210px]">
                    {selectedRival.seriesRewardLabel}
                  </span>
                </div>

                <div className="space-y-1">
                  {selectedRival.bossEvents.map((evId, legIdx) => {
                    const ev = RACE_EVENTS.find((e) => e.id === evId);
                    if (!ev) return null;
                    return (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white/[0.025] border border-white/8 text-[10px] font-mono-num"
                      >
                        <span className="text-[#F4F5F7] truncate">
                          <span className="text-[#E62E2D] font-bold mr-1.5">R{legIdx + 1}</span>
                          {ev.name}
                        </span>
                        <span className="text-[#8A909E] uppercase shrink-0">{ev.type}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Quick Precinct Pursuit Launches: Bounty Run & Police Takedown */}
                {!isLocked && (districtPursuitEvents.bountyEv || districtPursuitEvents.takedownEv) && (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#60A5FA] font-bold">
                      FAIRHAVEN PD PRECINCT PURSUIT EVENTS
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {districtPursuitEvents.bountyEv && (
                        <button
                          type="button"
                          data-testid="quick-bounty-run-btn"
                          onClick={() => {
                            onUiConfirm?.();
                            if (onLaunchQualifyingRace) {
                              onLaunchQualifyingRace(districtPursuitEvents.bountyEv!);
                            } else {
                              onChallengeRival(selectedRival, districtPursuitEvents.bountyEv!);
                            }
                          }}
                          className="px-2.5 py-2 border border-[#F59E0B]/45 bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 text-left chamfer-4 transition-colors cursor-pointer"
                        >
                          <div className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-[#F59E0B]">
                            BOUNTY RUN
                          </div>
                          <div className="mt-0.5 font-display font-bold text-xs uppercase text-[#F4F5F7] truncate">
                            {districtPursuitEvents.bountyEv.name}
                          </div>
                        </button>
                      )}
                      {districtPursuitEvents.takedownEv && (
                        <button
                          type="button"
                          data-testid="quick-takedown-btn"
                          onClick={() => {
                            onUiConfirm?.();
                            if (onLaunchQualifyingRace) {
                              onLaunchQualifyingRace(districtPursuitEvents.takedownEv!);
                            } else {
                              onChallengeRival(selectedRival, districtPursuitEvents.takedownEv!);
                            }
                          }}
                          className="px-2.5 py-2 border border-[#E62E2D]/50 bg-[#E62E2D]/10 hover:bg-[#E62E2D]/20 text-left chamfer-4 transition-colors cursor-pointer"
                        >
                          <div className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-[#E62E2D]">
                            PD TAKEDOWN
                          </div>
                          <div className="mt-0.5 font-display font-bold text-xs uppercase text-[#F4F5F7] truncate">
                            {districtPursuitEvents.takedownEv.name}
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <div className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E] mb-2">
                    HEAD-TO-HEAD · {selectedSpec.brand} {selectedSpec.name} VS YOUR RIDE
                  </div>
                  <TelemetryStatBars
                    current={rivalCarMetrics}
                    compare={playerCarMetrics}
                    compareLabel={`YOUR ${activeCarSpec.brand.toUpperCase()} ${activeCarSpec.name.toUpperCase()}`}
                    compact
                    segments={16}
                  />
                </div>
              </section>
            </div>

            {/* DYNAMIC 'DIRECT BOSS RACE' TRIGGER FOOTER (Locked -> Unlocked State) */}
            <div className="px-5 py-3.5 border-t border-white/10 bg-[#0B0C0E]/85 space-y-2 shrink-0">
              {canLaunchShowdown ? (
                <button
                  type="button"
                  data-testid="direct-boss-race-btn"
                  onClick={() => {
                    onUiConfirm?.();
                    onChallengeRival(selectedRival, bossEvent);
                  }}
                  className={`w-full py-3 px-4 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.12em] chamfer-4 flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
                    unlockPulseRank === selectedRival.rank ? 'animate-unlock-pulse' : ''
                  }`}
                >
                  <Flag className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isDefeated
                      ? `REMATCH RIVAL ${rankFormatted} — DIRECT BOSS RACE`
                      : `CHALLENGE RIVAL ${rankFormatted} — DIRECT BOSS RACE`}
                  </span>
                </button>
              ) : isCurrentTarget ? (
                <div
                  data-testid="locked-boss-race-btn"
                  className="w-full px-3.5 py-2.5 bg-white/[0.04] border border-white/15 chamfer-4 text-left space-y-1"
                >
                  <div className="flex items-center gap-2 font-display font-bold text-xs uppercase tracking-[0.1em] text-[#CBD5E1]">
                    <Lock className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                    <span className="leading-tight">
                      COMPLETE ALL QUALIFYING RACES &amp; MILESTONES TO UNLOCK BOSS RACE
                    </span>
                  </div>
                  {rivalProgress.remainingSummary && (
                    <div className="pl-5.5 font-mono-num text-[10px] text-[#F59E0B] tabular-nums">
                      {rivalProgress.remainingSummary}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  data-testid="future-rival-locked-btn"
                  className="w-full py-2.5 px-3 bg-white/[0.04] border border-white/10 chamfer-4 text-center font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E] flex items-center justify-center gap-2"
                >
                  <Lock className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
                  <span>
                    DEFEAT RIVAL {currentTargetFormatted} TO UNLOCK THIS DOSSIER
                  </span>
                </div>
              )}

              {/* Quick Tactical Actions Row */}
              <div className="grid grid-cols-2 gap-2">
                {isCurrentTarget && !rivalProgress.qualifyingMet ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      if (onLaunchQualifyingRace) onLaunchQualifyingRace(nextPendingQualifyingRace);
                      else onChallengeRival(selectedRival, nextPendingQualifyingRace);
                    }}
                    className="py-2 px-2.5 border border-[#E62E2D]/55 hover:bg-[#E62E2D]/20 text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Flame className="w-3 h-3 text-[#E62E2D] shrink-0" />
                    <span className="truncate">NEXT QUALIFIER</span>
                  </button>
                ) : isCurrentTarget && (!rivalProgress.bountyMet || !rivalProgress.milestonesMet) && onStartPursuit ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      onStartPursuit();
                    }}
                    className="py-2 px-2.5 border border-[#F59E0B]/55 hover:bg-[#F59E0B]/15 text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShieldAlert className="w-3 h-3 text-[#F59E0B] shrink-0" />
                    <span className="truncate">START PURSUIT</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      onClose();
                    }}
                    className="py-2 px-2.5 border border-white/10 hover:border-white/30 text-[#8A909E] hover:text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>RETURN TO CITY</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    const pos = getRivalMapPosition(selectedRival.rank);
                    onTrackRivalGps(
                      selectedRival,
                      pos.x,
                      pos.z,
                      `#${selectedRival.rank} ${selectedRival.name} (${selectedIntel.territoryLabel})`,
                    );
                  }}
                  className="py-2 px-2.5 border border-white/10 hover:border-white/30 text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Navigation className="w-3 h-3 text-[#F59E0B] shrink-0" />
                  <span className="truncate">GPS TERRITORY</span>
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM HORIZONTAL KINETIC 3D ANGLED DOSSIER CAROUSEL (#15 -> #01) */}
      <section className="relative z-10 pointer-events-auto border-t border-white/10 glass-panel-dense px-4 sm:px-6 py-3">
        <div
          ref={stripRef}
          className="flex items-stretch gap-3 overflow-x-auto pb-1 pt-1"
          style={{ perspective: '1100px' }}
        >
          {orderedRivals.map((rival, idx) => {
            const defeated = career.defeatedRanks.includes(rival.rank);
            const isTarget = rival.rank === career.currentTargetRank;
            const selected = rival.rank === selectedRank;
            const rSpec = getCarSpec(rival.carSpecId);
            const sheet = getRivalRapSheet(rival.rank);
            const cardProgress = getRivalProgress(career, rival);
            const cardBossReady = isTarget && cardProgress.canChallenge;
            const isPulsing = unlockPulseRank === rival.rank;
            const offset = idx - selectedIndex;
            const tiltDeg = selected ? 0 : offset < 0 ? 7 : -7;

            return (
              <button
                key={rival.rank}
                data-rank-card={rival.rank}
                type="button"
                onMouseEnter={() => onUiHover?.()}
                onClick={() => {
                  onUiConfirm?.();
                  if (selected) {
                    setInsideRival(true);
                  } else {
                    setSelectedRank(rival.rank);
                    setDrawerOpen(true);
                  }
                }}
                style={{
                  transform: `rotateY(${tiltDeg}deg) translateZ(${selected ? '8px' : '0px'})`,
                  transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms',
                }}
                className={`relative shrink-0 w-[206px] sm:w-[220px] p-3 text-left border chamfer-4 cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-[#E62E2D] ${
                  isPulsing
                    ? 'animate-unlock-pulse bg-[#14171F]/95 border-[#E62E2D]'
                    : selected
                      ? 'bg-[#14171F]/95 border-[#E62E2D] shadow-[0_12px_32px_rgba(0,0,0,0.6)]'
                      : cardBossReady
                        ? 'bg-[#E62E2D]/10 border-[#E62E2D]/70 hover:border-[#E62E2D]'
                        : isTarget
                          ? 'bg-white/[0.05] border-white/25 hover:border-[#E62E2D]/70'
                          : 'bg-white/[0.02] border-white/10 hover:border-white/25 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`font-display font-bold text-3xl leading-none tabular-nums ${
                      selected || isTarget
                        ? 'text-[#E62E2D]'
                        : defeated
                          ? 'text-[#10B981]'
                          : 'text-[#8A909E]'
                    }`}
                  >
                    {String(rival.rank).padStart(2, '0')}
                  </span>

                  <div className="w-9 h-9 border border-white/10 bg-[#0B0C0E] overflow-hidden shrink-0">
                    {sheet.photoUrl ? (
                      <img
                        src={sheet.photoUrl}
                        alt={rival.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <BrandLogo brand={rSpec.brand} size={20} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="my-2">
                  <CarSilhouetteSvg
                    specId={rSpec.id}
                    accentColor={
                      selected || isTarget
                        ? '#E62E2D'
                        : defeated
                          ? '#10B981'
                          : '#8A909E'
                    }
                  />
                </div>

                <div>
                  <div className="font-display font-bold text-base uppercase tracking-[0.04em] text-[#F4F5F7] truncate leading-tight">
                    {rival.name}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#CBD5E1]/80 leading-snug whitespace-normal break-words">
                    {rSpec.brand} {rSpec.name}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px] font-mono-num uppercase tracking-[0.12em]">
                    {selected ? (
                      <span className="text-[#38F2FF] inline-flex items-center gap-1 font-bold">
                        <MapIcon className="w-2.5 h-2.5" />
                        CLICK TO OPEN MAP
                      </span>
                    ) : defeated ? (
                      <span className="text-[#10B981] inline-flex items-center gap-1 font-bold">
                        <Trophy className="w-2.5 h-2.5" />
                        DEFEATED
                      </span>
                    ) : cardBossReady ? (
                      <span className="text-[#10B981] inline-flex items-center gap-1 font-bold">
                        <Flag className="w-2.5 h-2.5" />
                        BOSS UNLOCKED
                      </span>
                    ) : isTarget ? (
                      <span className="text-[#F59E0B] font-bold tabular-nums">
                        {cardProgress.overallMetCount}/3 READY
                      </span>
                    ) : (
                      <span className="text-[#8A909E] inline-flex items-center gap-1 truncate">
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">DEFEAT {currentTargetFormatted}</span>
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
