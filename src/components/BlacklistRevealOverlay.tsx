import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Flame, Lock, Play, ShieldAlert } from 'lucide-react';
import { getRivalIntel } from '../game/blacklistIntel';
import { getCarSilhouette } from '../game/carSilhouettes';
import { CAST_PORTRAITS, getRivalRapSheet } from '../game/castPortraits';
import { BLACKLIST_RIVALS, getCarSpec } from '../game/data';
import type { CarSpec, CarVisuals } from '../game/types';
import { HoldToSkipRing } from './HoldToSkipRing';

const CarProfileSvg: React.FC<{ specId: string; accentColor: string }> = ({
  specId,
  accentColor,
}) => {
  const s = getCarSilhouette(specId);
  const mapX = (z: number) => 60 + z * 44;
  const mapY = (y: number) => 36 - y * 20;
  const bodyPath = [
    `M ${mapX(-s.tailExtend).toFixed(1)} 33.5`,
    `L ${mapX(-s.tailExtend).toFixed(1)} ${mapY(s.tailDeckY).toFixed(1)}`,
    `L ${mapX(s.rearGlassFootZFrac).toFixed(1)} ${mapY(s.haunchY).toFixed(1)}`,
    `L ${mapX(s.roofRearZFrac).toFixed(1)} ${mapY(s.roofPeakY).toFixed(1)}`,
    `L ${mapX(s.roofFrontZFrac).toFixed(1)} ${mapY(s.roofPeakY).toFixed(1)}`,
    `L ${mapX(s.cowlZFrac).toFixed(1)} ${mapY(s.cowlY).toFixed(1)}`,
    `L ${mapX(s.noseExtend * 0.72).toFixed(1)} ${mapY(s.hoodCrestY).toFixed(1)}`,
    `L ${mapX(s.noseExtend).toFixed(1)} ${mapY(s.noseTipY).toFixed(1)}`,
    `L ${mapX(s.noseExtend).toFixed(1)} 33.5`,
    'Z',
  ].join(' ');

  return (
    <svg viewBox="0 0 120 40" className="h-7 w-full" aria-hidden="true">
      <line x1="6" y1="35" x2="114" y2="35" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <path d={bodyPath} fill={accentColor} fillOpacity="0.22" stroke={accentColor} strokeWidth="1.4" />
      <circle cx="34" cy="33.5" r="4.6" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1" />
      <circle cx="86" cy="33.5" r="4.6" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1" />
    </svg>
  );
};

interface BlacklistRevealOverlayProps {
  starterCarName: string;
  onBassHit: (intensity?: number) => void;
  onMetalSlam: () => void;
  onPreviewRivalCar?: (spec: CarSpec, visuals: CarVisuals, rank: number) => void;
  onRollOut: () => void;
  onEnterLobby?: () => void;
  onOpenFullBoard: () => void;
}

export const BlacklistRevealOverlay: React.FC<BlacklistRevealOverlayProps> = ({
  starterCarName,
  onBassHit,
  onMetalSlam,
  onPreviewRivalCar,
  onRollOut,
  onEnterLobby,
  onOpenFullBoard,
}) => {
  const sortedAsc = useMemo(
    () => [...BLACKLIST_RIVALS].sort((a, b) => a.rank - b.rank),
    [],
  );

  const [revealCursor, setRevealCursor] = useState<number>(15);
  const [phase, setPhase] = useState<'cascading' | 'boss_hold' | 'locked'>('cascading');

  const focusedRank = phase === 'locked' ? 15 : Math.max(1, revealCursor);
  const focusedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === focusedRank) ?? BLACKLIST_RIVALS[0];
  const focusedSpec = getCarSpec(focusedRival.carSpecId);
  const focusedIntel = getRivalIntel(focusedRival.rank);
  const focusedSheet = getRivalRapSheet(focusedRival.rank);

  const callbacksRef = useRef({ onBassHit, onMetalSlam, onPreviewRivalCar });
  callbacksRef.current = { onBassHit, onMetalSlam, onPreviewRivalCar };

  useEffect(() => {
    const spec = getCarSpec(focusedRival.carSpecId);
    callbacksRef.current.onPreviewRivalCar?.(spec, spec.defaultVisuals, focusedRival.rank);
  }, [focusedRival.carSpecId, focusedRival.rank]);

  useEffect(() => {
    if (phase !== 'cascading') return;
    callbacksRef.current.onBassHit(revealCursor === 1 ? 1.4 : 0.72);
    if (revealCursor <= 1) {
      const holdTimer = window.setTimeout(() => setPhase('boss_hold'), 750);
      return () => window.clearTimeout(holdTimer);
    }
    const stepMs = revealCursor <= 5 ? 360 : 240;
    const t = window.setTimeout(() => setRevealCursor((c) => Math.max(1, c - 1)), stepMs);
    return () => window.clearTimeout(t);
  }, [phase, revealCursor]);

  useEffect(() => {
    if (phase !== 'boss_hold') return;
    const lockTimer = window.setTimeout(() => {
      callbacksRef.current.onMetalSlam();
      setPhase('locked');
    }, 1500);
    return () => window.clearTimeout(lockTimer);
  }, [phase]);

  const skipReveal = () => {
    setRevealCursor(1);
    setPhase('locked');
  };

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto flex flex-col justify-between bg-[#0B0C0E]/72 backdrop-blur-md animate-fade-in">
      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <header className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Crosshair className="w-4 h-4 text-[#E62E2D]" />
          <span className="font-display font-bold text-base uppercase tracking-[0.14em] text-[#F4F5F7]">
            FAIRHAVEN BLACKLIST 15
          </span>
          <span className="text-white/20 hidden sm:inline">|</span>
          <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E] hidden sm:inline">
            ACTIVE BUILD · {starterCarName}
          </span>
        </div>
        <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#E62E2D]">
          {phase === 'locked'
            ? 'TARGET #15 UNLOCKED'
            : `SCANNING DOSSIER #${String(revealCursor).padStart(2, '0')}`}
        </span>
      </header>

      {/* Main Split Stage */}
      <main className="flex-1 min-h-0 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* Left: Compact 15-Rival Ladder Strip */}
        <div className="lg:col-span-5 glass-panel-dense corner-brackets chamfer-4 p-3 flex flex-col min-h-0">
          <div className="pb-2 mb-2 border-b border-white/10 flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
            <span>MOST WANTED LADDER</span>
            <span>#01 — #15</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {sortedAsc.map((r) => {
              const revealed = phase !== 'cascading' || r.rank >= revealCursor;
              const isFocus = r.rank === focusedRank;
              const lockedAfter = phase === 'locked' && r.rank < 15;
              const isTarget15 = phase === 'locked' && r.rank === 15;
              return (
                <div
                  key={r.rank}
                  className={`px-3 py-1.5 border flex items-center justify-between text-xs transition-all duration-200 ${
                    !revealed
                      ? 'opacity-15 border-white/5 bg-transparent'
                      : isTarget15
                        ? 'bg-[#E62E2D]/15 border-[#E62E2D] text-[#F4F5F7]'
                        : isFocus
                          ? 'bg-white/[0.08] border-[#F4F5F7]/40 text-[#F4F5F7]'
                          : 'bg-white/[0.02] border-white/10 text-[#8A909E]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono-num font-bold w-6 shrink-0 ${
                        isTarget15 || r.rank === 1 ? 'text-[#E62E2D]' : 'text-[#8A909E]'
                      }`}
                    >
                      #{String(r.rank).padStart(2, '0')}
                    </span>
                    <span className="font-display font-bold uppercase tracking-[0.06em] truncate">
                      {revealed ? r.name : 'CLASSIFIED'}
                    </span>
                  </div>
                  <span className="font-mono-num text-[9px] uppercase tracking-[0.14em] shrink-0">
                    {isTarget15 ? (
                      <span className="text-[#E62E2D] font-bold">TARGET UNLOCKED</span>
                    ) : lockedAfter ? (
                      <span className="inline-flex items-center gap-1 text-[#8A909E]">
                        <Lock className="w-2.5 h-2.5" />
                        LOCKED
                      </span>
                    ) : revealed ? (
                      <span className="text-[#F59E0B]">{r.alias}</span>
                    ) : (
                      '---'
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Spotlight Dossier */}
        <div className="lg:col-span-7 glass-panel-dense corner-brackets chamfer-4 p-5 sm:p-6 flex flex-col justify-between min-h-0">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-[#E62E2D]">
                  {phase === 'locked'
                    ? 'FIRST TARGET UNLOCKED'
                    : `BLACKLIST #${String(focusedRival.rank).padStart(2, '0')} DOSSIER`}
                </div>
                <h2 className="mt-1 font-display font-bold text-4xl sm:text-5xl uppercase tracking-[0.04em] text-[#F4F5F7] leading-none">
                  {focusedRival.name}
                </h2>
                <div className="mt-1.5 text-xs font-mono-num text-[#8A909E]">
                  {focusedRival.alias} · {focusedSpec.brand} {focusedSpec.name} ·{' '}
                  {focusedIntel.territoryLabel}
                </div>
              </div>
              {focusedSheet.photoUrl && (
                <img
                  src={focusedSheet.photoUrl}
                  alt={focusedRival.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-20 object-cover object-top border border-white/15 shrink-0"
                />
              )}
            </div>

            <div className="p-3.5 border border-white/10 bg-white/[0.02]">
              <CarProfileSvg specId={focusedSpec.id} accentColor="#E62E2D" />
              <div className="mt-2 flex items-center justify-between font-mono-num text-[10px] uppercase text-[#8A909E]">
                <span>TOP SPEED {focusedSpec.baseTopSpeed} MPH</span>
                <span className="text-[#F59E0B]">
                  REWARD +${focusedIntel.winCashReward.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 border border-white/10 bg-[#0B0C0E]/60">
              <img
                src={CAST_PORTRAITS.mia}
                alt="Mia Townsend"
                referrerPolicy="no-referrer"
                className="w-10 h-10 object-cover object-top border border-white/15 shrink-0"
              />
              <div className="text-xs leading-relaxed text-[#F4F5F7]/85">
                <div className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#F59E0B] mb-0.5">
                  MIA TOWNSEND · BRIEFING
                </div>
                {phase === 'locked'
                  ? '“Razor sits at #01 with your M3 GTR. Start at the bottom—take out #15 Sonny on the Hillside Switchbacks and climb every rung.”'
                  : `“${focusedRival.bio}”`}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            {phase === 'locked' ? (
              <>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenFullBoard}
                    className="px-4 py-2.5 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>INSPECT DOSSIERS</span>
                  </button>
                  {onEnterLobby && (
                    <button
                      type="button"
                      onClick={onEnterLobby}
                      className="px-4 py-2.5 border border-white/25 hover:border-[#F59E0B] text-[#F4F5F7] font-display font-bold text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>ENTER LOBBY</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onRollOut}
                  className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>HIT THE STREETS</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
                <Flame className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span>COMPILING FAIRHAVEN RIVAL PROFILES...</span>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Hold-to-Skip Ring */}
      <footer className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
          ACT 4 · BLACKLIST INITIATION
        </span>
        {phase !== 'locked' && <HoldToSkipRing onSkip={skipReveal} label="SKIP REVEAL" />}
      </footer>
    </div>
  );
};
