import React from 'react';
import type { RivalStandoffHud } from '../game/types';
import { HoldToSkipRing } from './HoldToSkipRing';

interface RivalStandoffOverlayProps {
  standoff: RivalStandoffHud;
  onSkip: () => void;
}

export const RivalStandoffOverlay: React.FC<RivalStandoffOverlayProps> = ({
  standoff,
  onSkip,
}) => {
  const isGo = standoff.countdownText === 'GO!';
  const isNumericCountdown =
    standoff.countdownText === '3' ||
    standoff.countdownText === '2' ||
    standoff.countdownText === '1' ||
    isGo;
  const isBoss = standoff.isBossShowdown ?? true;
  const shot = standoff.shotIndex ?? 2;
  const shotCaption =
    shot === 1
      ? 'STARTING GRID · EXHAUST & BRAKES HOT'
      : shot === 2
        ? 'HEAD-TO-HEAD · FAIRHAVEN STREET SHOWDOWN'
        : 'LAUNCH SEQUENCE · FULL THROTTLE';

  const hasSeries = Boolean(standoff.seriesTotal && standoff.seriesTotal > 1);
  const seriesBadge = hasSeries
    ? standoff.rivalRank === 1
      ? `GRAND FINALE · RACE ${standoff.seriesLeg ?? 1} OF ${standoff.seriesTotal}`
      : `BOSS SERIES · RACE ${standoff.seriesLeg ?? 1} OF ${standoff.seriesTotal}`
    : isBoss
      ? `BLACKLIST #${String(standoff.rivalRank).padStart(2, '0')}`
      : standoff.eventTypeLabel || 'FAIRHAVEN EVENT';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between select-none">
      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <div className="h-[max(9vh,54px)] w-full bg-[#07080A] border-b border-white/12 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono-num text-xs font-bold tracking-[0.2em] text-[#E62E2D] shrink-0">
            {seriesBadge}
          </span>
          <span className="text-white/20">/</span>
          <span className="font-display font-bold text-lg sm:text-xl uppercase tracking-[0.08em] text-[#F4F5F7] truncate">
            {standoff.eventName ? standoff.eventName : `VS ${standoff.rivalName}`}
          </span>
          <span className="hidden lg:inline font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] truncate">
            {standoff.territory}
          </span>
        </div>

        {(standoff.seriesRewardLabel || standoff.stakesLabel) && (
          <span className="hidden md:inline font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B] shrink-0">
            {standoff.seriesRewardLabel || standoff.stakesLabel}
          </span>
        )}
      </div>

      {/* Center Minimal Launch Countdown & Sleek Motorsport Face-Off Banner */}
      <div className="relative flex-1 flex flex-col items-center justify-between py-6 px-6">
        <div className="mt-auto mb-auto text-center">
          {isNumericCountdown && (
            <div
              className={`font-display font-bold tracking-[0.06em] leading-none transition-transform duration-150 ${
                isGo
                  ? 'text-7xl sm:text-8xl text-[#10B981] scale-110'
                  : 'text-7xl sm:text-8xl text-[#F4F5F7]'
              }`}
              style={{ textShadow: '0 6px 32px rgba(0, 0, 0, 0.92)' }}
            >
              {standoff.countdownText}
            </div>
          )}
        </div>

        {/* Sleek Motorsport Lower-Third Event & Opponent Banner (Highlighted during Shot 2 Face-Off) */}
        <div className="max-w-3xl w-full flex flex-col items-center gap-2.5">
          <div className="w-full max-w-2xl bg-[#0B0C0E]/90 border border-white/15 corner-brackets chamfer-4 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-2 font-mono-num text-[10px] font-bold uppercase tracking-[0.2em]">
                <span className="w-1.5 h-1.5 bg-[#E62E2D] shrink-0" />
                <span className="text-[#E62E2D]">
                  {isBoss
                    ? `BLACKLIST #${String(standoff.rivalRank).padStart(2, '0')}`
                    : standoff.eventTypeLabel || 'STREET RACE'}
                </span>
                {hasSeries && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="text-[#F59E0B]">
                      RACE {standoff.seriesLeg ?? 1}/{standoff.seriesTotal}
                    </span>
                  </>
                )}
                <span className="text-white/25">·</span>
                <span className="text-[#8A909E] truncate">{standoff.carLabel}</span>
              </div>
              <div className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.06em] text-[#F4F5F7] leading-tight truncate mt-0.5">
                {isBoss ? `VS ${standoff.rivalName}` : standoff.rivalName}
              </div>
            </div>
            {(standoff.seriesRewardLabel || standoff.stakesLabel) && (
              <div className="text-right shrink-0">
                <div className="font-mono-num text-[9px] uppercase tracking-[0.18em] text-[#8A909E]">
                  STAKES
                </div>
                <div className="font-mono-num text-xs font-bold uppercase tracking-[0.14em] text-[#F59E0B]">
                  {standoff.seriesRewardLabel || standoff.stakesLabel}
                </div>
              </div>
            )}
          </div>

          {standoff.quote && (
            <p className="max-w-2xl bg-[#0B0C0E]/82 border border-white/10 px-4 py-1.5 text-xs sm:text-sm text-[#E2E8F0] text-center">
              &ldquo;{standoff.quote}&rdquo;
            </p>
          )}
        </div>
      </div>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Hold [SPACE] to Skip Ring */}
      <div className="h-[max(9vh,54px)] w-full bg-[#07080A] border-t border-white/12 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2 h-2 bg-[#E62E2D] shrink-0" />
          <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E] truncate">
            {shotCaption}
          </span>
        </div>
        <HoldToSkipRing onSkip={onSkip} label="TO SKIP" keyLabel="SPACE" />
      </div>
    </div>
  );
};
