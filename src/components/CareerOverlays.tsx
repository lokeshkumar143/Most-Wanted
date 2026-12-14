import { useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Flag,
  Gauge,
  KeyRound,
  ListMusic,
  Music,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type {
  BlacklistRival,
  CarSpec,
  DifficultyMode,
  NowPlayingTrack,
  PursuitEndResult,
  RaceFinishResult,
  RewardMarkerOption,
  StoryBeat,
} from '../game/types';
import { DIFFICULTY_CONFIGS } from '../game/career';
import { CAR_SPECS, getCarSpec } from '../game/data';
import { CAST_PORTRAITS } from '../game/castPortraits';
import { BrandLogo } from './BrandLogo';
import { HoldToSkipRing } from './HoldToSkipRing';
import { TelemetryStatBars, type TelemetryMetricValues } from './TelemetryStatBars';

const DEFAULT_STAT = (spec: CarSpec): TelemetryMetricValues => ({
  topSpeedMph: spec.baseTopSpeed,
  accel: spec.baseAccel,
  handling: spec.baseHandling,
  nitrous: 52,
});

function getSpeakerPortrait(speaker: StoryBeat['speaker']): string {
  if (speaker.includes('Razor')) return CAST_PORTRAITS.razor;
  if (speaker.includes('Cross')) return CAST_PORTRAITS.cross;
  return CAST_PORTRAITS.mia;
}

/* ========================================================================== */
/* 1. STORY BEAT MODAL (2.39:1 Cinema Framing & Hold-to-Skip Ring)            */
/* ========================================================================== */
export function StoryBeatModal({
  beat,
  onContinue,
  onSkipToFreeRoam,
  secondaryCta,
}: {
  beat: StoryBeat;
  onContinue: () => void;
  onSkipToFreeRoam?: () => void;
  secondaryCta?: { label: string; onClick: () => void };
}) {
  const portrait = getSpeakerPortrait(beat.speaker);

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto flex flex-col justify-between bg-[#0B0C0E]/58 backdrop-blur-sm animate-fade-in">
      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className="font-mono-num text-[10px] uppercase tracking-[0.24em] text-[#E62E2D]">
          {beat.chapterLabel}
        </span>
        <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E]">
          {beat.speaker} · {beat.role}
        </span>
      </div>

      {/* Center Editorial Briefing Card */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
        <div className="w-full max-w-2xl glass-panel-dense corner-brackets chamfer-6 overflow-hidden animate-slide-up">
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono-num text-[10px] uppercase tracking-[0.24em] text-[#F59E0B]">
                  {beat.speaker.toUpperCase()} · {beat.role.toUpperCase()}
                </div>
                <h2 className="mt-1 font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.04em] text-[#F4F5F7] leading-none">
                  {beat.title}
                </h2>
              </div>
              <div className="w-16 h-16 shrink-0 border border-white/15 bg-[#0B0C0E] overflow-hidden chamfer-4">
                <img
                  src={portrait}
                  alt={beat.speaker}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <p className="text-sm sm:text-base leading-relaxed text-[#F4F5F7]/90">
                {beat.message}
              </p>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
              {secondaryCta && (
                <button
                  type="button"
                  onClick={secondaryCta.onClick}
                  className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] transition-colors cursor-pointer"
                >
                  {secondaryCta.label}
                </button>
              )}
              <button
                type="button"
                onClick={onContinue}
                className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>{beat.ctaLabel}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Hold-to-Skip */}
      <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
          FAIRHAVEN CAREER BRIEFING
        </span>
        {onSkipToFreeRoam && (
          <HoldToSkipRing onSkip={onSkipToFreeRoam} label="SKIP PROLOGUE" />
        )}
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 2. STARTER CAR PICKER (Live-3D Backed with Hover Delta Comparison!)        */
/* ========================================================================== */
export function StarterCarPickerModal({
  cash,
  onPick,
  onPreviewSpec,
  onIgnitionRev,
  onSkipIntro,
}: {
  cash: number;
  onPick: (specId: string) => void;
  onPreviewSpec?: (specId: string) => void;
  onIgnitionRev?: (specId: string) => void;
  onSkipIntro?: () => void;
}) {
  const starters: CarSpec[] = CAR_SPECS.filter((c) => c.unlockRank >= 16);
  const [selectedId, setSelectedId] = useState<string>(starters[0].id);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [igniting, setIgniting] = useState(false);

  const selectedSpec = getCarSpec(selectedId);
  const hoveredSpec = hoveredId && hoveredId !== selectedId ? getCarSpec(hoveredId) : null;

  const handleConfirm = () => {
    setIgniting(true);
    onIgnitionRev?.(selectedSpec.id);
    window.setTimeout(() => {
      onPick(selectedSpec.id);
    }, 1050);
  };

  if (igniting) {
    return (
      <div className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between">
        <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10" />
        <div className="flex-1 flex items-end justify-center pb-10">
          <div className="glass-panel-dense corner-brackets chamfer-4 px-8 py-4 text-center animate-slide-up">
            <div className="font-mono-num text-[10px] uppercase tracking-[0.26em] text-[#F59E0B]">
              IGNITION ENGAGED · SAFEHOUSE BAY 01
            </div>
            <div className="mt-1 font-display font-bold text-3xl uppercase tracking-[0.06em] text-[#F4F5F7]">
              {selectedSpec.brand} {selectedSpec.name}
            </div>
          </div>
        </div>
        <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between overflow-hidden">
      <header className="pointer-events-auto h-12 glass-strip px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-[#E62E2D]">
            ACT 3 · FAIRHAVEN CAR LOT
          </span>
          <span className="text-white/15">|</span>
          <span className="font-display font-bold text-base uppercase tracking-[0.08em] text-[#F4F5F7]">
            SELECT YOUR STARTER BUILD
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="font-mono-num text-xs text-[#F4F5F7]">
            BUDGET <strong className="text-[#10B981]">${cash.toLocaleString()}</strong>
          </div>
          {onSkipIntro && (
            <HoldToSkipRing onSkip={onSkipIntro} label="QUICK START" />
          )}
        </div>
      </header>

      <div className="relative flex-1 min-h-[200px]">
        <div className="pointer-events-auto absolute top-4 left-4 sm:left-6 max-w-xs glass-panel chamfer-4 p-3.5 flex items-start gap-3 animate-slide-right">
          <img
            src={CAST_PORTRAITS.mia}
            alt="Mia Townsend"
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-cover object-top border border-white/15 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#F59E0B]">
              MIA TOWNSEND
            </div>
            <p className="text-xs text-[#F4F5F7]/85 mt-0.5 leading-snug">
              &ldquo;Pick a clean street chassis to get back on the asphalt. We&apos;ll tune it as
              you climb past #15.&rdquo;
            </p>
          </div>
        </div>

        <div className="pointer-events-auto absolute top-4 right-4 sm:right-6 w-[256px] glass-panel corner-brackets chamfer-4 p-4 animate-slide-left">
          <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-white/10">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
              CHASSIS SPECS
            </span>
            <Gauge className="w-3.5 h-3.5 text-[#E62E2D]" />
          </div>
          <TelemetryStatBars
            current={DEFAULT_STAT(selectedSpec)}
            compare={hoveredSpec ? DEFAULT_STAT(hoveredSpec) : null}
            compareLabel={hoveredSpec ? `${hoveredSpec.brand} ${hoveredSpec.name}` : undefined}
            compact
            segments={18}
          />
        </div>
      </div>

      <section className="pointer-events-auto glass-panel-dense border-t border-white/10 px-6 py-5 animate-slide-up">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {starters.map((car) => {
              const selected = car.id === selectedId;
              return (
                <button
                  key={car.id}
                  type="button"
                  onMouseEnter={() => {
                    setHoveredId(car.id);
                    onPreviewSpec?.(car.id);
                  }}
                  onMouseLeave={() => {
                    setHoveredId(null);
                    onPreviewSpec?.(selectedId);
                  }}
                  onClick={() => {
                    setSelectedId(car.id);
                    onPreviewSpec?.(car.id);
                  }}
                  className={`p-4 text-left border transition-all chamfer-4 cursor-pointer ${
                    selected
                      ? 'bg-white/[0.08] border-[#E62E2D] text-[#F4F5F7]'
                      : 'bg-white/[0.02] border-white/10 hover:border-white/25 text-[#8A909E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <BrandLogo brand={car.brand} size={22} />
                    <span className="font-mono-num text-xs font-bold text-[#F59E0B]">
                      ${car.price.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 font-display font-bold text-xl uppercase text-[#F4F5F7]">
                    {car.name}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-mono-num text-[#8A909E]">
                    <span>{car.brand}</span>
                    <span>
                      {car.baseTopSpeed} MPH · HND {car.baseHandling}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs font-mono-num text-[#8A909E]">
              REMAINING CASH AFTER PURCHASE:{' '}
              <strong className="text-[#F4F5F7]">
                ${Math.max(0, cash - selectedSpec.price).toLocaleString()}
              </strong>
            </div>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-7 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                CLAIM {selectedSpec.brand} {selectedSpec.name}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ========================================================================== */
/* 3. BLACKLIST VICTORY REWARD MARKERS                                        */
/* ========================================================================== */
export function RewardMarkersModal({
  rival,
  markers,
  onConfirmPicks,
}: {
  rival: BlacklistRival;
  markers: RewardMarkerOption[];
  onConfirmPicks: (picked: RewardMarkerOption[]) => void;
}) {
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const maxPicks = 2;

  const togglePick = (id: string) => {
    setPickedIds((prev) => {
      if (prev.includes(id) || prev.length >= maxPicks) return prev;
      return [...prev, id];
    });
  };

  const pickedOptions = markers.filter((o) => pickedIds.includes(o.id));
  const done = pickedIds.length >= maxPicks;

  const markerCategoryLabel = (kind: RewardMarkerOption['type']) => {
    switch (kind) {
      case 'pinkSlip':
        return 'PINK SLIP';
      case 'uniquePerf':
        return 'SIGNATURE PART';
      case 'cash':
        return 'BONUS CASH';
      case 'impoundPass':
        return 'HEAT RESET TOKEN';
      case 'outOfJail':
        return 'JAIL PASS';
      case 'uniqueVisual':
        return 'VISUAL KIT';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0C0E]/82 backdrop-blur-lg flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-3xl glass-panel-dense corner-brackets chamfer-6 p-6 sm:p-8 animate-slide-up">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="font-mono-num text-[10px] uppercase tracking-[0.24em] text-[#10B981]">
              BLACKLIST #{String(rival.rank).padStart(2, '0')} DEFEATED ·{' '}
              {rival.seriesRewardLabel || 'BOSS SERIES CLEARED'}
            </div>
            <h2 className="mt-1 font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.04em] text-[#F4F5F7]">
              {rival.name} — SELECT {maxPicks} OF {markers.length} MARKERS
            </h2>
          </div>
          <span className="font-mono-num text-xs text-[#F59E0B]">
            {pickedIds.length} / {maxPicks} CLAIMED
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {markers.map((opt, idx) => {
            const revealed = pickedIds.includes(opt.id) || done;
            const chosen = pickedIds.includes(opt.id);
            const isPinkSlip = opt.type === 'pinkSlip';
            return (
              <button
                key={opt.id}
                type="button"
                disabled={chosen || done}
                onClick={() => togglePick(opt.id)}
                className={`p-5 text-left border transition-all chamfer-4 ${
                  chosen
                    ? isPinkSlip
                      ? 'bg-[#E62E2D]/14 border-[#E62E2D] text-[#F4F5F7]'
                      : 'bg-white/[0.08] border-[#10B981] text-[#F4F5F7]'
                    : done
                      ? 'bg-white/[0.02] border-white/10 opacity-45'
                      : 'bg-white/[0.03] border-white/15 hover:border-[#E62E2D] cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.18em]">
                  <span
                    className={
                      chosen
                        ? isPinkSlip
                          ? 'text-[#E62E2D] font-bold'
                          : 'text-[#10B981] font-bold'
                        : 'text-[#8A909E]'
                    }
                  >
                    {revealed ? markerCategoryLabel(opt.type) : `MARKER 0${idx + 1}`}
                  </span>
                  {chosen && <Check className="w-3.5 h-3.5 text-[#10B981]" />}
                </div>
                {revealed ? (
                  <div className="mt-4">
                    <div className="font-display font-bold text-xl uppercase text-[#F4F5F7]">
                      {opt.title}
                    </div>
                    <div className="mt-1 text-xs text-[#8A909E]">{opt.detail}</div>
                  </div>
                ) : (
                  <div className="mt-5 flex items-center gap-2 text-xs font-mono-num uppercase tracking-[0.14em] text-[#8A909E]">
                    <Sparkles className="w-4 h-4 text-[#E62E2D]" />
                    <span>MYSTERY REWARD</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E]">
            {rival.rank > 1
              ? `UNLOCKS BLACKLIST #${String(rival.rank - 1).padStart(2, '0')} & AUTO-SAVES AT SAFEHOUSE`
              : 'M3 GTR RECLAIMED · AUTO-SAVES AT SAFEHOUSE'}
          </span>
          <button
            type="button"
            disabled={!done}
            onClick={() => onConfirmPicks(pickedOptions)}
            className={`px-6 py-2.5 font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 transition-colors ${
              done
                ? 'bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] cursor-pointer'
                : 'bg-white/10 text-[#8A909E] cursor-not-allowed'
            }`}
          >
            CLAIM &amp; CONTINUE
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 4. RACE SUMMARY MODAL                                                      */
/* ========================================================================== */
export interface BossSeriesNextInfo {
  rivalName: string;
  rivalRank: number;
  nextLeg: number;
  totalLegs: number;
  nextEventName: string;
  nextEventType: string;
  onLaunchNextLeg: () => void;
}

export function RaceSummaryModal({
  result,
  bossSeriesNext,
  onContinue,
  onRetry,
  onOpenSafehouse,
}: {
  result: RaceFinishResult;
  bossSeriesNext?: BossSeriesNextInfo;
  onContinue: () => void;
  onRetry?: () => void;
  onOpenSafehouse: () => void;
}) {
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0C0E]/82 backdrop-blur-lg flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-xl glass-panel-dense corner-brackets chamfer-6 p-6 sm:p-8 animate-slide-up">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div
              className={`font-mono-num text-[10px] uppercase tracking-[0.24em] ${
                result.won ? 'text-[#10B981]' : 'text-[#E62E2D]'
              }`}
            >
              {result.won ? 'EVENT VICTORY' : 'RACE COMPLETE'} · {result.eventType.toUpperCase()}
              {result.seriesLeg && result.seriesTotal
                ? ` · SERIES RACE ${result.seriesLeg}/${result.seriesTotal}`
                : ''}
            </div>
            <h2 className="mt-1 font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.04em] text-[#F4F5F7]">
              {result.eventName}
            </h2>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-[10px] uppercase tracking-[0.16em] text-[#8A909E]">FINISH</div>
            <div
              className={`text-3xl font-bold ${
                result.position === 1 ? 'text-[#F59E0B]' : 'text-[#F4F5F7]'
              }`}
            >
              P{result.position}
              <span className="text-sm text-[#8A909E]">/{result.totalRacers}</span>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2.5 font-mono-num">
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">TIME</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">
              {formatTime(result.elapsedSec)}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">CASH</div>
            <div className="text-base font-bold text-[#10B981] mt-1">
              +${result.cashEarned.toLocaleString()}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">BOUNTY</div>
            <div className="text-base font-bold text-[#F59E0B] mt-1">
              +{result.bountyEarned.toLocaleString()}
            </div>
          </div>
        </div>

        {result.speedtrapScore !== undefined && (
          <div className="mt-3 p-3 bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs font-mono-num">
            <span className="text-[#8A909E]">SPEEDTRAP COMBINED</span>
            <span className="text-[#F4F5F7] font-bold">
              {Math.round(result.speedtrapScore)} MPH
            </span>
          </div>
        )}

        {result.driftScore !== undefined && (
          <div className="mt-3 p-3 bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs font-mono-num">
            <span className="text-[#8A909E]">DRIFT SCORE BANKED</span>
            <span className="text-[#a855f7] font-bold">
              {Math.round(result.driftScore).toLocaleString()} PTS
            </span>
          </div>
        )}

        {result.goldTimeSec !== undefined && (
          <div className="mt-3 p-3 bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs font-mono-num">
            <span className="text-[#8A909E]">GOLD TARGET TIME</span>
            <span className={result.won ? 'text-[#10B981] font-bold' : 'text-[#E62E2D] font-bold'}>
              {formatTime(result.goldTimeSec)}
            </span>
          </div>
        )}

        {result.duelGapM !== undefined && (
          <div className="mt-3 p-3 bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs font-mono-num">
            <span className="text-[#8A909E]">1V1 DUEL FINISH GAP</span>
            <span className={result.duelGapM >= 0 ? 'text-[#10B981] font-bold' : 'text-[#E62E2D] font-bold'}>
              {result.duelGapM >= 0 ? '+' : ''}
              {result.duelGapM}m
            </span>
          </div>
        )}

        {bossSeriesNext && (
          <div className="mt-4 p-3.5 bg-[#E62E2D]/12 border border-[#E62E2D]/50 chamfer-4 space-y-1">
            <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.18em]">
              <span className="text-[#10B981] font-bold">
                BLACKLIST #{String(bossSeriesNext.rivalRank).padStart(2, '0')} · RACE{' '}
                {bossSeriesNext.nextLeg - 1}/{bossSeriesNext.totalLegs} WON
              </span>
              <span className="text-[#F59E0B] font-bold">
                NEXT: RACE {bossSeriesNext.nextLeg}/{bossSeriesNext.totalLegs}
              </span>
            </div>
            <div className="font-display font-bold text-lg uppercase text-[#F4F5F7] truncate">
              {bossSeriesNext.nextEventName}
              <span className="ml-2 font-mono-num text-[10px] text-[#8A909E]">
                ({bossSeriesNext.nextEventType.toUpperCase()})
              </span>
            </div>
          </div>
        )}

        {result.reason && (
          <div className="mt-3 text-xs text-[#8A909E]">{result.reason}</div>
        )}

        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onRetry && !bossSeriesNext && (
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>RETRY</span>
              </button>
            )}
            {bossSeriesNext ? (
              <button
                type="button"
                onClick={onContinue}
                className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#8A909E] hover:text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] cursor-pointer"
              >
                EXIT SERIES
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSafehouse}
                className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>SAFEHOUSE</span>
              </button>
            )}
          </div>
          {bossSeriesNext ? (
            <button
              type="button"
              onClick={bossSeriesNext.onLaunchNextLeg}
              className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>
                NEXT SERIES RACE ({bossSeriesNext.nextLeg}/{bossSeriesNext.totalLegs})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onContinue}
              className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 cursor-pointer"
            >
              {result.won ? <Trophy className="w-4 h-4" /> : <Flag className="w-4 h-4" />}
              <span>CONTINUE</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 5. PURSUIT SUMMARY MODAL                                                   */
/* ========================================================================== */
export function PursuitSummaryModal({
  result,
  onContinue,
  onOpenSafehouse,
}: {
  result: PursuitEndResult;
  onContinue: () => void;
  onOpenSafehouse: () => void;
}) {
  const evaded = result.escaped;
  return (
    <div className="fixed inset-0 z-50 bg-[#0B0C0E]/82 backdrop-blur-lg flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-xl glass-panel-dense corner-brackets chamfer-6 p-6 sm:p-8 animate-slide-up">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div
              className={`font-mono-num text-[10px] uppercase tracking-[0.24em] ${
                evaded ? 'text-[#10B981]' : 'text-[#E62E2D]'
              }`}
            >
              FAIRHAVEN POLICE DEPARTMENT
            </div>
            <h2 className="mt-1 font-display font-bold text-4xl uppercase tracking-[0.04em] text-[#F4F5F7]">
              {evaded ? 'PURSUIT EVADED' : 'BUSTED'}
            </h2>
          </div>
          <ShieldAlert className={`w-8 h-8 ${evaded ? 'text-[#10B981]' : 'text-[#E62E2D]'}`} />
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono-num">
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">BOUNTY</div>
            <div className="text-base font-bold text-[#F59E0B] mt-1">
              {evaded ? `+${result.bountyEarned.toLocaleString()}` : 'FORFEITED'}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">COST TO STATE</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">
              ${result.costToState.toLocaleString()}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">DURATION</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">
              {Math.round(result.durationSec)}S
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">UNITS DISABLED</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">{result.copsDisabled}</div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">ROADBLOCKS</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">
              {result.roadblocksPassed}
            </div>
          </div>
          <div className="p-3 bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-[#8A909E]">INFRACTIONS</div>
            <div className="text-base font-bold text-[#F4F5F7] mt-1">{result.infractions}</div>
          </div>
        </div>

        {result.milestonesCompleted.length > 0 && (
          <div className="mt-4 p-3.5 bg-[#10B981]/10 border border-[#10B981]/30 text-xs">
            <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#10B981] mb-1">
              MILESTONES CLEARED
            </div>
            <div className="text-[#F4F5F7]">{result.milestonesCompleted.join(' · ')}</div>
          </div>
        )}

        {!evaded && (
          <div className="mt-4 p-3.5 bg-[#E62E2D]/10 border border-[#E62E2D]/30 text-xs font-mono-num text-[#F4F5F7]">
            FINE PAID: ${result.finePaid.toLocaleString()}
            {result.usedPass ? ' · USED JAIL PASS' : ''}
            {result.strikeAdded ? ' · +1 IMPOUND STRIKE' : ''}
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenSafehouse}
            className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] cursor-pointer"
          >
            SAFEHOUSE
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 cursor-pointer"
          >
            RETURN TO FAIRHAVEN
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 6. PAUSE MODAL                                                             */
/* ========================================================================== */
export function PauseModal({
  muted,
  difficulty = 'cruiser',
  nowPlaying = null,
  playlist = [],
  onSetDifficulty,
  onResume,
  onToggleMute,
  onSkipTrack,
  onSelectTrack,
  onRemoveCustomSong,
  onUploadSong,
  onOpenSafehouse,
  onReturnTitle,
  onResetCareer,
}: {
  muted: boolean;
  difficulty?: DifficultyMode;
  nowPlaying?: NowPlayingTrack | null;
  playlist?: NowPlayingTrack[];
  onSetDifficulty?: (mode: DifficultyMode) => void;
  onResume: () => void;
  onToggleMute: () => void;
  onSkipTrack?: () => void;
  onSelectTrack?: (id: string) => void;
  onRemoveCustomSong?: (id: string) => void;
  onUploadSong?: (file: File) => void;
  onOpenSafehouse: () => void;
  onReturnTitle: () => void;
  onResetCareer: () => void;
}) {
  const songInputRef = useRef<HTMLInputElement | null>(null);
  const [showTracks, setShowTracks] = useState(false);
  return (
    <div className="fixed inset-0 z-50 bg-[#0B0C0E]/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-sm glass-panel-dense corner-brackets chamfer-6 p-6 animate-slide-up">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div>
            <div className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-[#E62E2D]">
              SESSION PAUSED · FAIRHAVEN
            </div>
            <h2 className="font-display font-bold text-3xl uppercase tracking-[0.06em] text-[#F4F5F7]">
              REDLINE
            </h2>
          </div>
          <Pause className="w-5 h-5 text-[#8A909E]" />
        </div>

        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 flex items-center justify-between cursor-pointer"
          >
            <span>RESUME DRIVING</span>
            <Play className="w-4 h-4 fill-current" />
          </button>

          {onSetDifficulty && (
            <div className="py-2.5 px-3 bg-white/[0.03] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between font-mono-num text-[9px] uppercase tracking-[0.18em] text-[#8A909E]">
                <span>DIFFICULTY MODE</span>
                <span className="text-[#F59E0B]">
                  {DIFFICULTY_CONFIGS[difficulty].rewardMult.toFixed(2)}× PAYOUT
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['cruiser', 'pro', 'hardcore'] as DifficultyMode[]).map((mode) => {
                  const active = difficulty === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onSetDifficulty(mode)}
                      className={`py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.1em] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E62E2D] border-[#E62E2D] text-[#F4F5F7]'
                          : 'bg-transparent border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {DIFFICULTY_CONFIGS[mode].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSafehouse}
            className="w-full py-2.5 px-4 bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] flex items-center justify-between cursor-pointer"
          >
            <span>SAFEHOUSE SHOWROOM</span>
            <Wrench className="w-4 h-4 text-[#8A909E]" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full py-2.5 px-4 bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] flex items-center justify-between cursor-pointer"
          >
            <span>AUDIO · {muted ? 'MUTED' : 'LIVE'}</span>
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#E62E2D]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#8A909E]" />
            )}
          </button>

          {(nowPlaying || onUploadSong) && (
            <div className="py-2.5 px-3 bg-white/[0.03] border border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#F4F5F7] truncate">
                      {nowPlaying ? nowPlaying.title : 'Nine Thou (Fairhaven Mix)'}
                    </div>
                    <div className="font-mono-num text-[9px] uppercase tracking-[0.14em] text-[#8A909E] truncate">
                      {nowPlaying ? nowPlaying.artist : 'Styles of Beyond'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onSelectTrack && playlist.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowTracks((prev) => !prev)}
                      className={`px-2 py-1 border font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] flex items-center gap-1 cursor-pointer ${
                        showTracks
                          ? 'border-[#F59E0B] text-[#F59E0B] bg-[#F59E0B]/10'
                          : 'border-white/12 hover:border-[#F59E0B] text-[#F4F5F7]'
                      }`}
                    >
                      <ListMusic className="w-3 h-3" />
                      <span>LIST</span>
                    </button>
                  )}
                  {onSkipTrack && (
                    <button
                      type="button"
                      onClick={onSkipTrack}
                      className="px-2 py-1 border border-white/12 hover:border-[#F59E0B] font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-[#F4F5F7] flex items-center gap-1 cursor-pointer"
                    >
                      <SkipForward className="w-3 h-3 text-[#F59E0B]" />
                      <span>NEXT</span>
                    </button>
                  )}
                </div>
              </div>

              {showTracks && playlist.length > 0 && (
                <div className="max-h-36 overflow-y-auto border border-white/10 bg-[#0B0C0E]/80 divide-y divide-white/[0.06]">
                  {playlist.map((track) => {
                    const active = nowPlaying?.id === track.id;
                    return (
                      <div
                        key={track.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
                          active ? 'bg-[#E62E2D]/18 text-[#F4F5F7]' : 'text-[#F4F5F7]/80 hover:bg-white/[0.04]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTrack?.(track.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-[10px] font-semibold truncate">
                            {track.isCustom ? '★ ' : ''}
                            {track.title}
                          </div>
                          <div className="font-mono-num text-[8px] uppercase tracking-[0.12em] text-[#8A909E] truncate">
                            {track.artist}
                          </div>
                        </button>
                        {track.isCustom && onRemoveCustomSong && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomSong(track.id)}
                            className="p-1 text-[#8A909E] hover:text-[#E62E2D] cursor-pointer shrink-0"
                            aria-label={`Remove ${track.title}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {onUploadSong && (
                <>
                  <input
                    ref={songInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onUploadSong(file);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => songInputRef.current?.click()}
                    className="w-full py-1.5 px-3 bg-white/[0.05] hover:bg-[#E62E2D]/25 border border-white/12 hover:border-[#E62E2D]/60 text-[#F4F5F7] font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-[#E62E2D]" />
                    <span>ADD CUSTOM SONG (MP3 / WAV)</span>
                  </button>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 px-4 bg-transparent hover:bg-white/[0.04] border border-white/10 text-[#8A909E] hover:text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] flex items-center justify-between cursor-pointer"
          >
            <span>MAIN MENU</span>
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onResetCareer}
            className="w-full py-2 px-4 text-[#8A909E] hover:text-[#E62E2D] font-mono-num text-[10px] uppercase tracking-[0.16em] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>RESET CAREER SAVE</span>
          </button>
        </div>
      </div>
    </div>
  );
}
