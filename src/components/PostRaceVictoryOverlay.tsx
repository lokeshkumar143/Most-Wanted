import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Flag, RotateCcw, Trophy } from 'lucide-react';
import type { RaceFinishResult } from '../game/types';

export interface PostRaceVictoryOverlayProps {
  result: RaceFinishResult;
  playerCarLabel: string;
  primaryCtaLabel: string;
  secondaryNote?: string;
  autoAdvanceSec?: number;
  onContinue: () => void;
  onRetry?: () => void;
  onFreeRoam?: () => void;
}

function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = (safe % 60).toFixed(2).padStart(5, '0');
  return `${m}:${s}`;
}

function formatPlacement(pos: number, won: boolean): string {
  if (won || pos === 1) return '1ST PLACE';
  if (pos === 2) return '2ND PLACE';
  if (pos === 3) return '3RD PLACE';
  return `${pos}TH PLACE`;
}

function formatEventCategory(type: RaceFinishResult['eventType']): string {
  switch (type) {
    case 'circuit':
      return 'CIRCUIT';
    case 'sprint':
      return 'SPRINT';
    case 'drag':
      return 'DRAG / MANUAL SHIFT';
    case 'tollbooth':
      return 'TOLLBOOTH';
    case 'speedtrap':
      return 'SPEED TRAP';
    case 'knockout':
      return 'LAP KNOCKOUT';
    case 'drift':
      return 'DRIFT';
    case 'timeTrial':
      return 'TIME TRIAL';
    case 'duel':
      return '1V1 BOSS DUEL';
    case 'endurance':
      return 'ENDURANCE';
    case 'bountyRun':
      return 'BOUNTY RUN';
    case 'takedown':
      return 'PD TAKEDOWN';
    default:
      return String(type).toUpperCase();
  }
}

export const PostRaceVictoryOverlay: React.FC<PostRaceVictoryOverlayProps> = ({
  result,
  playerCarLabel,
  primaryCtaLabel,
  secondaryNote,
  autoAdvanceSec = 5.5,
  onContinue,
  onRetry,
  onFreeRoam,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [autoPaused, setAutoPaused] = useState(false);
  const continuedRef = useRef(false);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => {
      const sec = (performance.now() - start) / 1000;
      setElapsed(sec);
      if (!autoPaused && sec >= autoAdvanceSec && !continuedRef.current) {
        continuedRef.current = true;
        window.clearInterval(id);
        onContinueRef.current();
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [autoAdvanceSec, autoPaused]);

  // Allow Enter / Space to advance seamlessly once slow-mo hero shot settles
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && elapsed > 0.45 && !continuedRef.current) {
        e.preventDefault();
        continuedRef.current = true;
        onContinueRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [elapsed]);

  const inSlowMo = elapsed < 1.2;
  const inPowerSlide = elapsed >= 1.2 && elapsed < 2.35;
  const telemetryVisible = elapsed >= 0.35;
  const progressPct = Math.min(100, (elapsed / autoAdvanceSec) * 100);
  const remainingSec = Math.max(0, autoAdvanceSec - elapsed);
  const placementText = formatPlacement(result.position, result.won);
  const categoryLabel = formatEventCategory(result.eventType);
  const topSpeedText = `${Math.max(85, Math.round(result.topSpeedMph ?? 148))} MPH`;

  const handleContinueClick = () => {
    if (continuedRef.current) return;
    continuedRef.current = true;
    onContinue();
  };

  return (
    <div
      data-testid="post-race-victory-overlay"
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between select-none"
    >
      {/* TOP 2.39:1 CINEMA LETTERBOX BAR */}
      <header className="w-full h-[9vh] min-h-[54px] max-h-[82px] bg-[#06070A] border-b border-white/10 px-6 sm:px-10 flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-3 min-w-0 font-mono-num text-[10px] sm:text-[11px] uppercase tracking-[0.2em]">
          <span className={result.won ? 'text-[#F59E0B] font-bold' : 'text-[#E62E2D] font-bold'}>
            {result.isBossEvent ? 'BLACKLIST BOSS SHOWDOWN' : 'FAIRHAVEN STREET SERIES'}
          </span>
          <span className="text-white/25" aria-hidden="true">
            ·
          </span>
          <span className="text-[#CBD5E1] truncate">{categoryLabel}</span>
          {result.seriesLeg && result.seriesTotal && (
            <>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span className="text-[#38F2FF] font-bold shrink-0">
                LEG {result.seriesLeg}/{result.seriesTotal}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0 font-mono-num text-[10px] uppercase tracking-[0.18em]">
          <span
            data-testid="victory-camera-phase"
            className={
              inSlowMo
                ? 'text-[#F59E0B] font-bold'
                : inPowerSlide
                  ? 'text-[#E62E2D] font-bold'
                  : 'text-[#38F2FF] font-bold'
            }
          >
            {inSlowMo
              ? '0.3X FINISH SLOW-MO'
              : inPowerSlide
                ? '45° POWER-SLIDE POSE'
                : 'HERO SHOWCASE ORBIT'}
          </span>
          <span className="text-white/25 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[#8A909E] tabular-nums hidden sm:inline">
            {autoPaused ? 'HOLDING' : `NEXT ${remainingSec.toFixed(1)}S`}
          </span>
        </div>
      </header>

      {/* CENTER UNOBSTRUCTED 3D VIEWPORT WITH LOWER-LEFT MOTORSPORT TELEMETRY CARD */}
      <div className="flex-1 relative flex items-end justify-between px-6 sm:px-10 pb-5">
        {/* Brief dramatic finish-line banner during the 0.3x slow-mo punch */}
        {inSlowMo && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 text-center animate-fade-in">
            <div className="font-mono-num text-[10px] uppercase tracking-[0.32em] text-[#F59E0B]">
              {result.won ? 'FINISH LINE CROSSED · 0.3X HERO CAM' : 'EVENT FINISHED · TELEMETRY LOCKED'}
            </div>
            <div
              className={`mt-1 font-display font-bold text-4xl sm:text-5xl uppercase tracking-[0.06em] drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] ${
                result.won ? 'text-[#F4F5F7]' : 'text-[#E62E2D]'
              }`}
            >
              {placementText}
            </div>
          </div>
        )}

        {/* Sleek Motorsport Results Telemetry Card (anchored lower-left so the centered 3D rolling car stays 100% visible) */}
        <section
          data-testid="motorsport-results-card"
          onMouseEnter={() => setAutoPaused(true)}
          onMouseLeave={() => setAutoPaused(false)}
          className={`pointer-events-auto w-full max-w-[500px] bg-[#0B0D12]/92 border border-white/15 chamfer-6 px-5 py-4 transition-all duration-300 ${
            telemetryVisible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.18em]">
                <span className={result.won ? 'text-[#10B981] font-bold' : 'text-[#E62E2D] font-bold'}>
                  {result.won ? 'VICTORY CONFIRMED' : 'RACE COMPLETE'}
                </span>
                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#8A909E] truncate">{playerCarLabel}</span>
              </div>
              <h2 className="mt-1 font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.04em] text-[#F4F5F7] leading-tight">
                {result.eventName}
              </h2>
            </div>

            <div className="text-right shrink-0">
              <div className="inline-flex items-center gap-1.5 font-display font-bold text-2xl uppercase tracking-[0.04em] leading-none">
                {result.won && <Trophy className="w-5 h-5 text-[#F59E0B] shrink-0" />}
                <span className={result.won ? 'text-[#F59E0B]' : 'text-[#F4F5F7]'}>
                  {placementText}
                </span>
              </div>
              <div className="mt-0.5 font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] tabular-nums">
                P{result.position} OF {result.totalRacers}
              </div>
            </div>
          </div>

          {/* 4-Cell Motorsport Telemetry Grid */}
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num tabular-nums">
            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">FINISH TIME</div>
              <div className="mt-0.5 text-sm font-bold text-[#F4F5F7]">
                {formatRaceTime(result.elapsedSec)}
              </div>
            </div>

            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">TOP SPEED</div>
              <div className="mt-0.5 text-sm font-bold text-[#38F2FF]">{topSpeedText}</div>
            </div>

            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">CASH EARNED</div>
              <div className="mt-0.5 text-sm font-bold text-[#10B981]">
                +${result.cashEarned.toLocaleString()}
              </div>
            </div>

            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">+BOUNTY</div>
              <div className="mt-0.5 text-sm font-bold text-[#F59E0B]">
                +{result.bountyEarned.toLocaleString()}
              </div>
            </div>
          </div>

          {result.reason && (
            <div className="mt-2.5 font-mono-num text-[10px] text-[#CBD5E1] leading-snug">
              {result.reason}
            </div>
          )}

          {secondaryNote && (
            <div className="mt-2.5 pt-2.5 border-t border-white/10 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#38F2FF]">
              {secondaryNote}
            </div>
          )}
        </section>
      </div>

      {/* BOTTOM 2.39:1 CINEMA LETTERBOX BAR WITH SEAMLESS CONTINUE / RETRY / FREE ROAM */}
      <footer className="relative w-full h-[9.5vh] min-h-[58px] max-h-[86px] bg-[#06070A] border-t border-white/10 px-6 sm:px-10 flex items-center justify-between gap-4 pointer-events-auto">
        {/* Sleek top auto-advance timeline bar */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/10 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[#E62E2D] transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center gap-3">
          {onRetry && !result.won && (
            <button
              type="button"
              onClick={() => {
                setAutoPaused(true);
                onRetry();
              }}
              className="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[#F4F5F7] font-mono-num text-[11px] uppercase tracking-[0.14em] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Event</span>
            </button>
          )}
          {onFreeRoam && (
            <button
              type="button"
              onClick={() => {
                setAutoPaused(true);
                onFreeRoam();
              }}
              className="px-4 py-2 bg-transparent hover:bg-white/[0.07] border border-white/15 text-[#CBD5E1] font-mono-num text-[11px] uppercase tracking-[0.14em] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Free Roam</span>
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="victory-continue-btn"
          onClick={handleContinueClick}
          className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{primaryCtaLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
};
