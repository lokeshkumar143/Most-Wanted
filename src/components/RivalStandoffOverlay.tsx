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

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between select-none">
      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono-num text-xs font-bold tracking-[0.2em] text-[#E62E2D] shrink-0">
            BLACKLIST #{String(standoff.rivalRank).padStart(2, '0')}
          </span>
          <span className="text-white/20">/</span>
          <span className="font-display font-bold text-lg uppercase tracking-[0.08em] text-[#F4F5F7] truncate">
            VS {standoff.rivalName}
          </span>
          <span className="hidden sm:inline font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] truncate">
            {standoff.carLabel} · {standoff.territory}
          </span>
        </div>

        {standoff.stakesLabel && (
          <span className="hidden md:inline font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B] shrink-0">
            {standoff.stakesLabel}
          </span>
        )}
      </div>

      {/* Center Minimal Launch Countdown & Bottom-Center Subtitle */}
      <div className="relative flex-1 flex flex-col items-center justify-between py-6 px-6">
        <div className="mt-auto mb-auto text-center">
          {standoff.stakesLabel && (
            <div className="md:hidden mb-2 font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
              {standoff.stakesLabel}
            </div>
          )}
          <div
            className={`font-display font-bold tracking-[0.06em] leading-none transition-transform duration-150 ${
              isGo
                ? 'text-7xl sm:text-8xl text-[#10B981] scale-110'
                : 'text-6xl sm:text-7xl text-[#F4F5F7]'
            }`}
            style={{ textShadow: '0 4px 28px rgba(0, 0, 0, 0.85)' }}
          >
            {standoff.countdownText}
          </div>
        </div>

        {/* Clean Bottom-Center Cinema Subtitle */}
        <div className="max-w-2xl w-full text-center">
          <div className="font-mono-num text-[10px] font-bold uppercase tracking-[0.22em] text-[#E62E2D] mb-1">
            {standoff.rivalName}
          </div>
          <p className="inline-block bg-[#0B0C0E]/72 backdrop-blur-md border border-white/10 px-5 py-2 text-sm sm:text-base text-[#F4F5F7]">
            &ldquo;{standoff.quote}&rdquo;
          </p>
        </div>
      </div>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Discreet Hold-to-Skip Ring */}
      <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className="font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E]">
          STARTING LINE · ENGINES LIVE
        </span>
        <HoldToSkipRing onSkip={onSkip} label="TO SKIP" />
      </div>
    </div>
  );
};
