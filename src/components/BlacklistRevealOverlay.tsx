import React, { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  FastForward,
  Flame,
  Gauge,
  Lock,
  MapPin,
  Play,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import { getRivalIntel } from '../game/blacklistIntel';
import { getCarSilhouette } from '../game/carSilhouettes';
import { BLACKLIST_RIVALS, getCarSpec } from '../game/data';
import type { CarSpec, CarVisuals } from '../game/types';

/** Generates an authentic side-profile SVG car silhouette from each vehicle's exact CarSilhouetteConfig */
const CarProfileSilhouette: React.FC<{
  specId: string;
  accentColor: string;
  className?: string;
}> = ({ specId, accentColor, className = 'h-8 w-full' }) => {
  const s = getCarSilhouette(specId);
  // Map car Z (-1 rear..+1 front) -> X (12..108) and Y (0.15..1.45) -> SVG Y (36..6)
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
      <path d={bodyPath} fill={accentColor} fillOpacity="0.88" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="0.9" />
      <circle cx="31" cy="33.5" r="5.2" fill="#090d14" stroke="#94a3b8" strokeWidth="1.3" />
      <circle cx="89" cy="33.5" r="5.2" fill="#090d14" stroke="#94a3b8" strokeWidth="1.3" />
      <circle cx="31" cy="33.5" r="2.0" fill="#cbd5e1" />
      <circle cx="89" cy="33.5" r="2.0" fill="#cbd5e1" />
    </svg>
  );
};

interface BlacklistRevealOverlayProps {
  starterCarName: string;
  onBassHit: (intensity?: number) => void;
  onMetalSlam: () => void;
  onPreviewRivalCar?: (spec: CarSpec, visuals: CarVisuals, rank: number) => void;
  onRollOut: () => void;
  onOpenFullBoard: () => void;
}

export const BlacklistRevealOverlay: React.FC<BlacklistRevealOverlayProps> = ({
  starterCarName,
  onBassHit,
  onMetalSlam,
  onPreviewRivalCar,
  onRollOut,
  onOpenFullBoard,
}) => {
  // Ordered #1 (top) down to #15 (bottom) for display, while cascade reveals #15 -> #1 one by one!
  const sortedTopToBottom = useMemo(
    () => [...BLACKLIST_RIVALS].sort((a, b) => a.rank - b.rank),
    [],
  );

  // revealCursor goes 15, 14, 13, ..., 1 (0 = all revealed, ready to lock)
  const [revealCursor, setRevealCursor] = useState<number>(15);
  const [phase, setPhase] = useState<'cascading' | 'boss_hold' | 'locked'>('cascading');

  const focusedRank = phase === 'locked' ? 15 : Math.max(1, revealCursor);
  const focusedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === focusedRank) ?? BLACKLIST_RIVALS[0];
  const focusedSpec = getCarSpec(focusedRival.carSpecId);
  const focusedIntel = getRivalIntel(focusedRival.rank);

  // Drive the sequential one-by-one cascade from #15 up to #1, then slam locks on #14..#1
  useEffect(() => {
    if (phase === 'cascading') {
      onBassHit(revealCursor === 1 ? 1.35 : 0.72);
      const delay = revealCursor === 1 ? 1150 : revealCursor <= 3 ? 320 : 210;
      const timer = window.setTimeout(() => {
        if (revealCursor > 1) {
          setRevealCursor((r) => r - 1);
        } else {
          setPhase('boss_hold');
        }
      }, delay);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'boss_hold') {
      const timer = window.setTimeout(() => {
        onMetalSlam();
        setPhase('locked');
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [phase, revealCursor, onBassHit, onMetalSlam]);

  // Preview every rival's 3D signature car + 3D standing Rival Character live on stage!
  useEffect(() => {
    if (phase === 'locked') {
      const r15 = BLACKLIST_RIVALS.find((r) => r.rank === 15);
      if (r15) onPreviewRivalCar?.(getCarSpec(r15.carSpecId), r15.visuals, 15);
    } else {
      onPreviewRivalCar?.(focusedSpec, focusedRival.visuals, focusedRival.rank);
    }
  }, [phase, revealCursor, focusedSpec, focusedRival.visuals, focusedRival.rank, onPreviewRivalCar]);

  // Space/Enter advances straight to final locked state or rolls out onto the road
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onRollOut();
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (phase !== 'locked') {
          onMetalSlam();
          setRevealCursor(1);
          setPhase('locked');
        } else {
          onRollOut();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onMetalSlam, onRollOut]);

  const rival15 = BLACKLIST_RIVALS.find((r) => r.rank === 15) ?? BLACKLIST_RIVALS[0];
  const rival15Intel = getRivalIntel(15);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#05070d]/72 text-white select-none">
      {/* Dramatic Angled Spotlight Sweep Background */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 transition-all duration-300"
        style={{
          background:
            phase === 'locked'
              ? 'radial-gradient(circle at 82% 76%, rgba(210,55,42,0.26), transparent 46%), radial-gradient(circle at 20% 18%, rgba(210,55,42,0.16), transparent 42%)'
              : 'radial-gradient(circle at 50% 24%, rgba(210,55,42,0.24), transparent 52%), radial-gradient(circle at 80% 70%, rgba(56,189,248,0.12), transparent 45%)',
        }}
      />

      {/* TOP CINEMA HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-black/92 px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="-skew-x-12 bg-[#D2372A] px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase tracking-wider text-white">
            <span className="skew-x-12 inline-block">ACT 4 · BLACKLIST 15</span>
          </span>
          <div>
            <h1 className="font-display italic font-black text-lg sm:text-2xl uppercase tracking-wider text-white leading-none">
              ROCKPORT MOST WANTED LADDER
            </h1>
            <p className="mt-0.5 font-mono-num text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
              {phase === 'locked'
                ? 'RIVALS #14–#1 LOCKED · RIVAL #15 SONNY UNLOCKED AS FIRST TARGET'
                : `DECRYPTING BLACKLIST DOSSIERS · REVEALING #${revealCursor} OF 15`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {phase !== 'locked' && (
            <button
              type="button"
              onClick={() => {
                onMetalSlam();
                setRevealCursor(1);
                setPhase('locked');
              }}
              className="border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Skip Cascade
            </button>
          )}
          <button
            type="button"
            onClick={onRollOut}
            className="flex items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-100 hover:border-[#D2372A] hover:text-white cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5 text-[#D2372A]" />
            <span>Skip Intro &amp; Drive</span>
          </button>
        </div>
      </div>

      {/* CENTER STAGE: Active Spotlight Zoom Banner + 15-Rival Sequential Grid (#1 Top -> #15 Bottom) */}
      <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-8 sm:py-4">
        <div className="mx-auto max-w-6xl space-y-3.5">
          {/* Active Spotlight Focus Strip */}
          <div
            className={`flex flex-wrap items-center justify-between gap-4 border-2 px-5 py-3 transition-colors duration-200 ${
              focusedRival.rank === 1
                ? 'border-[#D2372A] bg-[#1c080a]/95 shadow-[0_0_32px_rgba(210,55,42,0.45)]'
                : phase === 'locked'
                  ? 'border-[#D2372A] bg-[#19090b]/95 shadow-[0_0_30px_rgba(210,55,42,0.38)]'
                  : 'border-amber-400/60 bg-[#0b101c]/95'
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center font-mono-num text-xl font-black italic ${
                  focusedRival.rank === 1 || phase === 'locked'
                    ? 'bg-[#D2372A] text-white'
                    : 'bg-amber-400 text-black'
                }`}
              >
                #{focusedRival.rank}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display italic font-black text-xl sm:text-2xl uppercase tracking-wide text-white leading-none">
                    {focusedRival.name}
                  </span>
                  <span className="font-mono-num text-xs text-zinc-400">
                    &ldquo;{focusedRival.alias}&rdquo;
                  </span>
                  {focusedRival.rank === 1 && (
                    <span className="bg-[#D2372A] px-2 py-0.5 font-mono-num text-[10px] font-black uppercase tracking-wider text-white">
                      DRIVING YOUR STOLEN BMW M3 GTR
                    </span>
                  )}
                  {phase === 'locked' && (
                    <span className="bg-[#D2372A] px-2 py-0.5 font-mono-num text-[10px] font-black uppercase tracking-wider text-white">
                      UNLOCKED — FIRST TARGET
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-zinc-300">
                  <span className="font-bold text-cyan-300">
                    {focusedSpec.brand} {focusedSpec.name}
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="flex items-center gap-1 text-amber-300">
                    <MapPin className="h-3 w-3" />
                    {focusedIntel.territoryLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="w-36 sm:w-44 shrink-0">
              <CarProfileSilhouette
                specId={focusedRival.carSpecId}
                accentColor={
                  focusedRival.rank === 1 || phase === 'locked'
                    ? '#D2372A'
                    : focusedRival.visuals.paintColor
                }
                className="h-10 w-full"
              />
            </div>
          </div>

          {/* 15-Rival Blacklist Dossier Grid (#1 at Top Left -> #15 at Bottom Right, revealing #15 up to #1!) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {sortedTopToBottom.map((rival) => {
              const isRevealed = phase !== 'cascading' || rival.rank >= revealCursor;
              const isCurrentFlash = phase === 'cascading' && rival.rank === revealCursor;
              const isBoss1 = rival.rank === 1;
              const isTarget15 = rival.rank === 15;
              const isLockedBySlam = phase === 'locked' && rival.rank <= 14;
              const rSpec = getCarSpec(rival.carSpecId);
              const rIntel = getRivalIntel(rival.rank);
              const initials = rival.name
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={rival.rank}
                  className={`relative overflow-hidden border px-3 py-2.5 transition-all duration-200 ${
                    !isRevealed
                      ? 'border-zinc-900 bg-zinc-950/60 opacity-20 scale-[0.97]'
                      : isTarget15 && phase === 'locked'
                        ? 'border-2 border-[#D2372A] bg-[#21090b] shadow-[0_0_26px_rgba(210,55,42,0.58)] scale-[1.03] z-10'
                        : isCurrentFlash
                          ? 'border-2 border-amber-400 bg-[#18160d] shadow-[0_0_24px_rgba(245,158,11,0.45)] scale-[1.03] z-10'
                          : isBoss1
                            ? 'border-[#D2372A]/85 bg-[#18080a]'
                            : 'border-zinc-800 bg-[#0b101b]/95'
                  }`}
                >
                  {/* Top Row: Rank Badge + Portrait Monogram */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 font-mono-num text-[11px] font-black italic ${
                          isBoss1 || (isTarget15 && phase === 'locked')
                            ? 'bg-[#D2372A] text-white'
                            : isCurrentFlash
                              ? 'bg-amber-400 text-black'
                              : 'bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        #{rival.rank}
                      </span>
                      <span className="font-display italic font-black text-sm uppercase tracking-wide text-white truncate">
                        {rival.name}
                      </span>
                    </div>
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center border border-white/20 text-[9px] font-mono-num font-black text-white"
                      style={{ backgroundColor: rival.visuals.paintColor }}
                    >
                      {initials}
                    </span>
                  </div>

                  {/* Signature Car Silhouette */}
                  <div className="my-1.5">
                    <CarProfileSilhouette
                      specId={rival.carSpecId}
                      accentColor={
                        isTarget15 && phase === 'locked'
                          ? '#D2372A'
                          : isBoss1
                            ? '#38bdf8'
                            : rival.visuals.paintColor
                      }
                      className="h-7 w-full"
                    />
                  </div>

                  {/* Car & Territory */}
                  <div className="text-[10px] font-mono-num font-bold text-zinc-200 truncate">
                    {rSpec.brand} {rSpec.name}
                  </div>
                  <div className="text-[9px] font-mono-num text-zinc-400 truncate">
                    {rIntel.territoryLabel}
                  </div>

                  {/* Special #1 Stolen BMW M3 GTR Stamp */}
                  {isBoss1 && isRevealed && (
                    <div className="mt-1.5 bg-[#D2372A] px-1.5 py-0.5 text-center font-mono-num text-[8px] font-black uppercase tracking-wider text-white">
                      STOLEN · YOUR BMW M3 GTR
                    </div>
                  )}

                  {/* Special #15 UNLOCKED NEXT TARGET Stamp */}
                  {isTarget15 && phase === 'locked' && (
                    <div className="mt-1.5 bg-[#D2372A] px-1.5 py-0.5 text-center font-mono-num text-[9px] font-black uppercase tracking-wider text-white">
                      UNLOCKED — NEXT TARGET
                    </div>
                  )}

                  {/* Dramatic Metallic Steel Lock Bars Slammed Across #14 through #1 */}
                  {isLockedBySlam && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/58">
                      <div className="w-[130%] -rotate-12 border-y-2 border-zinc-400/75 bg-gradient-to-r from-zinc-800 via-zinc-500 to-zinc-800 py-0.5 text-center shadow-lg">
                        <span className="inline-flex items-center gap-1 font-mono-num text-[9px] font-black uppercase tracking-[0.22em] text-zinc-950">
                          <Lock className="h-2.5 w-2.5" />
                          LOCKED
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* BOTTOM ACTION DOCK: Rival #15 Unlock Brief & Seamless Rollout to Open Roads */}
      <div className="border-t border-white/14 bg-black/95 px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          {phase === 'locked' ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num font-black uppercase tracking-wider">
                  <span className="inline-flex items-center gap-1 text-[#D2372A]">
                    <Crosshair className="h-3.5 w-3.5" />
                    FIRST TARGET UNLOCKED: BLACKLIST #15 {rival15.name.toUpperCase()}
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-cyan-300">{rival15Intel.territoryLabel}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-zinc-300">
                  <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-2 py-0.5">
                    <Trophy className="h-3 w-3 text-amber-400" />
                    Win {rival15Intel.targetWins} Street Race
                  </span>
                  <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-2 py-0.5">
                    <Gauge className="h-3 w-3 text-cyan-400" />
                    Hit {rival15Intel.targetSpeedKmh} KM/H
                  </span>
                  <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-2 py-0.5">
                    <Flame className="h-3 w-3 text-[#D2372A]" />
                    Reach {rival15Intel.requiredRep.toLocaleString()} REP
                  </span>
                  <span className="text-zinc-400">
                    GPS waypoint locked for your {starterCarName}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenFullBoard}
                  className="border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-white cursor-pointer whitespace-nowrap"
                >
                  Inspect Dossiers
                </button>
                <button
                  type="button"
                  onClick={onRollOut}
                  className="flex items-center gap-2 bg-[#D2372A] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_0_26px_rgba(210,55,42,0.55)] transition-colors hover:bg-[#e54436] cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-white" />
                  <span>Raise Shutter &amp; Drive Out</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-4 text-xs font-mono-num text-zinc-400">
              <span className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#D2372A]" />
                <span>
                  CLIMB FROM #15 TO #1 TO WIN BACK YOUR STOLEN BMW M3 GTR FROM RAZOR
                </span>
              </span>
              <span className="text-amber-400 font-bold">
                {16 - revealCursor} / 15 REVEALED
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
