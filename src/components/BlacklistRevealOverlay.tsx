import React, { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  FastForward,
  FileText,
  Flame,
  Lock,
  MapPin,
  Play,
  ShieldAlert,
  Siren,
  Tablet,
  Trophy,
} from 'lucide-react';
import { getRivalIntel } from '../game/blacklistIntel';
import { getCarSilhouette } from '../game/carSilhouettes';
import { CAST_PORTRAITS, getRivalRapSheet } from '../game/castPortraits';
import { BLACKLIST_RIVALS, getCarSpec } from '../game/data';
import type { CarSpec, CarVisuals } from '../game/types';

/** Authentic side-profile SVG car silhouette built from each vehicle's CarSilhouetteConfig */
const CarProfileSilhouette: React.FC<{
  specId: string;
  accentColor: string;
  className?: string;
}> = ({ specId, accentColor, className = 'h-8 w-full' }) => {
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
      <path
        d={bodyPath}
        fill={accentColor}
        fillOpacity="0.88"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="0.9"
      />
      <circle cx="31" cy="33.5" r="5.2" fill="#090d14" stroke="#94a3b8" strokeWidth="1.3" />
      <circle cx="89" cy="33.5" r="5.2" fill="#090d14" stroke="#94a3b8" strokeWidth="1.3" />
      <circle cx="31" cy="33.5" r="2.0" fill="#cbd5e1" />
      <circle cx="89" cy="33.5" r="2.0" fill="#cbd5e1" />
    </svg>
  );
};

/** Grounded Rockport PD mugshot portrait — uses real documentary photo when available, or realistic height-chart surveillance silhouette */
const RivalDossierPhoto: React.FC<{
  rank: number;
  name: string;
  accentColor: string;
  size?: 'sm' | 'lg';
}> = ({ rank, name, accentColor, size = 'sm' }) => {
  const sheet = getRivalRapSheet(rank);
  const boxClass =
    size === 'lg'
      ? 'h-24 w-20 sm:h-28 sm:w-24 shrink-0 overflow-hidden border border-zinc-600 bg-[#12161e] relative'
      : 'h-10 w-9 shrink-0 overflow-hidden border border-zinc-700 bg-[#12161e] relative';

  if (sheet.photoUrl) {
    return (
      <div className={boxClass}>
        <img
          src={sheet.photoUrl}
          alt={`Blacklist #${rank} ${name}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-top"
        />
        <span className="absolute bottom-0 inset-x-0 bg-black/80 px-1 py-0.5 text-center font-mono-num text-[8px] font-bold text-zinc-200">
          #{String(rank).padStart(2, '0')}
        </span>
      </div>
    );
  }

  return (
    <div className={boxClass}>
      <svg viewBox="0 0 64 76" className="h-full w-full" aria-hidden="true">
        <rect width="64" height="76" fill="#131822" />
        {/* Police mugshot height lines */}
        <line x1="0" y1="16" x2="64" y2="16" stroke="#2a3444" strokeWidth="1" />
        <line x1="0" y1="30" x2="64" y2="30" stroke="#2a3444" strokeWidth="1" />
        <line x1="0" y1="44" x2="64" y2="44" stroke="#2a3444" strokeWidth="1" />
        <line x1="0" y1="58" x2="64" y2="58" stroke="#2a3444" strokeWidth="1" />
        {/* Surveillance silhouette head & jacket shoulders */}
        <circle cx="32" cy="28" r="11" fill="#334155" />
        <path d="M 10 76 Q 12 46 32 45 Q 52 46 54 76 Z" fill="#1e293b" />
        <path d="M 25 45 L 32 58 L 39 45" fill="none" stroke={accentColor} strokeWidth="2.4" />
        <rect x="6" y="61" width="52" height="11" fill="#090c12" fillOpacity="0.9" />
        <text
          x="32"
          y="69"
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize="7"
          fontFamily="monospace"
          fontWeight="bold"
        >
          BL-{String(rank).padStart(2, '0')}
        </text>
      </svg>
    </div>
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

  // revealCursor goes 15, 14, 13, ..., 1
  const [revealCursor, setRevealCursor] = useState<number>(15);
  const [phase, setPhase] = useState<'cascading' | 'boss_hold' | 'locked'>('cascading');

  const focusedRank = phase === 'locked' ? 15 : Math.max(1, revealCursor);
  const focusedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === focusedRank) ?? BLACKLIST_RIVALS[0];
  const focusedSpec = getCarSpec(focusedRival.carSpecId);
  const focusedIntel = getRivalIntel(focusedRival.rank);
  const focusedRap = getRivalRapSheet(focusedRival.rank);

  // Sequential one-by-one reveal from #15 up to #1, pausing on #1 Razor before locking #14..#1
  useEffect(() => {
    if (phase === 'cascading') {
      onBassHit(revealCursor === 1 ? 1.25 : 0.65);
      const delay = revealCursor === 1 ? 1350 : revealCursor <= 3 ? 340 : 220;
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
      }, 700);
      return () => window.clearTimeout(timer);
    }
  }, [phase, revealCursor, onBassHit, onMetalSlam]);

  // Preview every rival's 3D signature car + 3D standing character behind the tablet!
  useEffect(() => {
    if (phase === 'locked') {
      const r15 = BLACKLIST_RIVALS.find((r) => r.rank === 15);
      if (r15) onPreviewRivalCar?.(getCarSpec(r15.carSpecId), r15.visuals, 15);
    } else {
      onPreviewRivalCar?.(focusedSpec, focusedRival.visuals, focusedRival.rank);
    }
  }, [phase, revealCursor, focusedSpec, focusedRival.visuals, focusedRival.rank, onPreviewRivalCar]);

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
    <div className="fixed inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#06090f]/76 text-white select-none">
      {/* Subtle overhead tactical tablet glow */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(210,55,42,0.18), transparent 52%)',
        }}
      />

      {/* TOP BAR: Mia's Blacklist 15 Tactical Board / Tablet Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-black/94 px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
            <img
              src={CAST_PORTRAITS.mia}
              alt="Mia Townsend Tactical Tablet"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="-skew-x-12 bg-[#D2372A] px-2 py-0.5 font-mono-num text-[10px] font-black uppercase tracking-wider text-white">
                <span className="skew-x-12 inline-block">ACT 4 · MIA&apos;S TACTICAL TABLET</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 font-mono-num text-[10px] text-amber-400 font-bold uppercase">
                <Tablet className="h-3 w-3" />
                <span>RPD INTERCEPT FEED</span>
              </span>
            </div>
            <h1 className="mt-0.5 font-display italic font-black text-lg sm:text-2xl uppercase tracking-wider text-white leading-none">
              ROCKPORT BLACKLIST 15 DOSSIERS
            </h1>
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
              Skip Reveal
            </button>
          )}
          <button
            type="button"
            onClick={onRollOut}
            className="flex items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-100 hover:border-[#D2372A] hover:text-white cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5 text-[#D2372A]" />
            <span>Skip Cutscene</span>
          </button>
        </div>
      </div>

      {/* CENTER STAGE: Active Driver Rap-Sheet Dossier + 15-Rival Grid */}
      <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-8 sm:py-4">
        <div className="mx-auto max-w-6xl space-y-3">
          {/* Active Focused Driver Rap Sheet (Photo + Rap Sheet + Car + Territory) */}
          <div
            className={`border-2 p-4 transition-colors duration-200 ${
              focusedRival.rank === 1 || phase === 'locked'
                ? 'border-[#D2372A] bg-[#14080a]/96'
                : 'border-amber-400/60 bg-[#0b1019]/96'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <RivalDossierPhoto
                  rank={focusedRival.rank}
                  name={focusedRival.name}
                  accentColor={focusedRival.visuals.paintColor}
                  size="lg"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 font-mono-num text-xs font-black italic ${
                        focusedRival.rank === 1 || phase === 'locked'
                          ? 'bg-[#D2372A] text-white'
                          : 'bg-amber-400 text-black'
                      }`}
                    >
                      BLACKLIST #{focusedRival.rank}
                    </span>
                    <span className="font-display italic font-black text-xl sm:text-2xl uppercase tracking-wide text-white leading-none">
                      {focusedRival.name}
                    </span>
                    <span className="font-mono-num text-xs text-zinc-400">
                      ({focusedRival.alias})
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

                  {/* Rap Sheet Telemetry Row */}
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
                    <div className="border border-zinc-800 bg-black/55 px-2.5 py-1.5">
                      <div className="text-[9px] text-zinc-500 uppercase">RAP SHEET · CASE</div>
                      <div className="font-bold text-zinc-100">{focusedRap.caseNumber}</div>
                    </div>
                    <div className="border border-zinc-800 bg-black/55 px-2.5 py-1.5">
                      <div className="text-[9px] text-zinc-500 uppercase">BOUNTY / INFRACTIONS</div>
                      <div className="font-bold text-amber-300">
                        {focusedRival.requiredBounty.toLocaleString()} · {focusedRap.infractions}
                      </div>
                    </div>
                    <div className="border border-zinc-800 bg-black/55 px-2.5 py-1.5">
                      <div className="text-[9px] text-zinc-500 uppercase">VEHICLE</div>
                      <div className="font-bold text-sky-300 truncate">
                        {focusedSpec.brand} {focusedSpec.name}
                      </div>
                    </div>
                    <div className="border border-zinc-800 bg-black/55 px-2.5 py-1.5">
                      <div className="text-[9px] text-zinc-500 uppercase">TERRITORY</div>
                      <div className="font-bold text-white truncate flex items-center gap-1">
                        <MapPin className="h-3 w-3 shrink-0 text-[#D2372A]" />
                        <span className="truncate">{focusedIntel.territoryLabel}</span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-zinc-300 flex items-start gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400 mt-0.5" />
                    <span>
                      <strong className="text-zinc-100">{focusedRap.heatRating}:</strong> {focusedRap.policeNote}
                    </span>
                  </p>
                </div>
              </div>

              <div className="hidden lg:block w-44 shrink-0">
                <CarProfileSilhouette
                  specId={focusedRival.carSpecId}
                  accentColor={
                    focusedRival.rank === 1
                      ? '#38bdf8'
                      : phase === 'locked'
                        ? '#D2372A'
                        : focusedRival.visuals.paintColor
                  }
                  className="h-12 w-full"
                />
                <div className="mt-1 text-center font-mono-num text-[10px] text-zinc-400 uppercase">
                  {focusedRap.specialty}
                </div>
              </div>
            </div>
          </div>

          {/* 15-Rival Blacklist Tactical Grid (#1 Top Left -> #15 Bottom Right, revealing #15 up to #1!) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {sortedTopToBottom.map((rival) => {
              const isRevealed = phase !== 'cascading' || rival.rank >= revealCursor;
              const isCurrentFlash = phase === 'cascading' && rival.rank === revealCursor;
              const isBoss1 = rival.rank === 1;
              const isTarget15 = rival.rank === 15;
              const isLockedBySlam = phase === 'locked' && rival.rank <= 14;
              const rSpec = getCarSpec(rival.carSpecId);
              const rIntel = getRivalIntel(rival.rank);
              const rRap = getRivalRapSheet(rival.rank);

              return (
                <div
                  key={rival.rank}
                  className={`relative overflow-hidden border px-2.5 py-2 transition-all duration-200 ${
                    !isRevealed
                      ? 'border-zinc-900 bg-zinc-950/60 opacity-20 scale-[0.97]'
                      : isTarget15 && phase === 'locked'
                        ? 'border-2 border-[#D2372A] bg-[#21090b] shadow-[0_0_24px_rgba(210,55,42,0.5)] scale-[1.03] z-10'
                        : isCurrentFlash
                          ? 'border-2 border-amber-400 bg-[#18160d] scale-[1.03] z-10'
                          : isBoss1
                            ? 'border-[#D2372A]/85 bg-[#18080a]'
                            : 'border-zinc-800 bg-[#0b101b]/95'
                  }`}
                >
                  {/* Top Row: Photo + Rank & Name */}
                  <div className="flex items-center gap-2">
                    <RivalDossierPhoto
                      rank={rival.rank}
                      name={rival.name}
                      accentColor={rival.visuals.paintColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span
                          className={`px-1 py-0.5 font-mono-num text-[10px] font-black italic ${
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
                      <div className="mt-0.5 font-mono-num text-[9px] text-amber-300 truncate">
                        {rRap.infractions} INFR · {rival.requiredBounty.toLocaleString()} BTY
                      </div>
                    </div>
                  </div>

                  {/* Signature Car Silhouette */}
                  <div className="my-1">
                    <CarProfileSilhouette
                      specId={rival.carSpecId}
                      accentColor={
                        isTarget15 && phase === 'locked'
                          ? '#D2372A'
                          : isBoss1
                            ? '#38bdf8'
                            : rival.visuals.paintColor
                      }
                      className="h-6 w-full"
                    />
                  </div>

                  {/* Car & Territory */}
                  <div className="text-[10px] font-mono-num font-bold text-zinc-200 truncate">
                    {rSpec.brand} {rSpec.name}
                  </div>
                  <div className="text-[9px] font-mono-num text-zinc-400 truncate">
                    {rIntel.territoryLabel}
                  </div>

                  {isBoss1 && isRevealed && (
                    <div className="mt-1 bg-[#D2372A] px-1.5 py-0.5 text-center font-mono-num text-[8px] font-black uppercase tracking-wider text-white">
                      STOLEN · YOUR BMW M3 GTR
                    </div>
                  )}

                  {isTarget15 && phase === 'locked' && (
                    <div className="mt-1 bg-[#D2372A] px-1.5 py-0.5 text-center font-mono-num text-[9px] font-black uppercase tracking-wider text-white">
                      UNLOCKED — FIRST TARGET
                    </div>
                  )}

                  {/* Lock Bars Slammed Across #14 through #1 */}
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

      {/* BOTTOM ACTION DOCK: Exact Race Wins, Pursuit Milestones & Bounty Required for Rival #15 */}
      <div className="border-t border-white/14 bg-black/95 px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          {phase === 'locked' ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num font-black uppercase tracking-wider">
                  <span className="inline-flex items-center gap-1 text-[#D2372A]">
                    <Crosshair className="h-3.5 w-3.5" />
                    FIRST TARGET UNLOCKED: #15 {rival15.name.toUpperCase()} ({rival15.alias})
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-sky-300">{rival15Intel.territoryLabel}</span>
                </div>

                {/* Exact Challenge Requirements: Race Wins, Pursuit Milestones & Bounty */}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-zinc-200">
                  <span className="inline-flex items-center gap-1.5 border border-amber-400/45 bg-amber-950/30 px-2.5 py-0.5 font-bold">
                    <Trophy className="h-3 w-3 text-amber-400" />
                    {rival15.requiredWins} Race Wins
                  </span>
                  <span className="inline-flex items-center gap-1.5 border border-sky-400/45 bg-sky-950/30 px-2.5 py-0.5 font-bold">
                    <Siren className="h-3 w-3 text-sky-400" />
                    {rival15.requiredMilestones} Pursuit Milestones
                  </span>
                  <span className="inline-flex items-center gap-1.5 border border-[#D2372A]/60 bg-[#21090b] px-2.5 py-0.5 font-bold">
                    <Flame className="h-3 w-3 text-[#ff5a4f]" />
                    {rival15.requiredBounty.toLocaleString()} Bounty
                  </span>
                  <span className="text-zinc-400 text-[10px]">
                    ({rival15.milestones.slice(0, 2).map((m) => m.label).join(' · ')}) · {starterCarName} staged at exit
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenFullBoard}
                  className="border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-white cursor-pointer whitespace-nowrap"
                >
                  Inspect Full Board
                </button>
                <button
                  type="button"
                  onClick={onRollOut}
                  className="flex items-center gap-2 bg-[#D2372A] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#e54436] cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-white" />
                  <span>Roll Out to Free Roam</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-4 text-xs font-mono-num text-zinc-400">
              <span className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#D2372A]" />
                <span>
                  DEFEAT RIVALS #15 THROUGH #2 TO CHALLENGE RAZOR (#1) AND RECLAIM YOUR BMW M3 GTR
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
