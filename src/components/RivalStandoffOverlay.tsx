import React from 'react';
import { FastForward, Flame, ShieldAlert } from 'lucide-react';
import type { RivalStandoffHud } from '../game/types';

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
      {/* Dramatic Widescreen Cinema Letterbox Top Bar */}
      <div className="flex items-center justify-between bg-black/92 border-b border-[#ff2e4c]/55 px-6 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-7 items-center bg-[#ff2e4c] px-2.5 font-mono-num text-xs font-black tracking-widest text-white -skew-x-12">
            <span className="skew-x-12">BLACKLIST #{standoff.rivalRank}</span>
          </span>
          <div>
            <div className="font-display italic font-black text-lg sm:text-xl uppercase tracking-wider text-white leading-none">
              VS {standoff.rivalName}
              <span className="ml-2 text-xs font-mono-num not-italic font-bold text-zinc-400">
                ({standoff.rivalAlias})
              </span>
            </div>
            <div className="mt-0.5 text-[10px] font-mono-num font-bold uppercase tracking-[0.22em] text-amber-400">
              {standoff.carLabel} · {standoff.territory}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto flex items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-zinc-200 hover:border-amber-400 hover:text-white cursor-pointer"
        >
          <FastForward className="h-3.5 w-3.5 text-amber-400" />
          Skip Intro
        </button>
      </div>

      {/* Center Dramatic Launch Countdown Stamp & Pink-Slip Rule Banner */}
      <div className="flex flex-col items-center justify-center px-4">
        {standoff.stakesLabel && (
          <div className="mb-3 -skew-x-12 border-2 border-[#ff2e4c] bg-[#1a070c]/95 px-5 py-1.5 shadow-[0_0_28px_rgba(255,46,76,0.5)]">
            <div className="skew-x-12 flex items-center gap-2 text-xs sm:text-sm font-mono-num font-black uppercase tracking-[0.2em] text-amber-300">
              <ShieldAlert className="h-4 w-4 text-[#ff2e4c]" />
              <span>{standoff.stakesLabel}</span>
            </div>
          </div>
        )}
        <div
          className={`font-display italic font-black tracking-tight transition-transform duration-150 ${
            isGo
              ? 'text-7xl sm:text-8xl text-[#c8ff00] drop-shadow-[0_0_32px_rgba(200,255,0,0.75)] scale-110'
              : 'text-6xl sm:text-7xl text-white drop-shadow-[0_0_24px_rgba(255,46,76,0.7)]'
          }`}
        >
          {standoff.countdownText}
        </div>
        <div className="mt-1 flex items-center gap-2 bg-black/80 border border-white/15 px-3 py-0.5 text-[10px] font-mono-num font-black uppercase tracking-[0.28em] text-cyan-300">
          <Flame className="h-3 w-3 text-amber-400" />
          STARTING LINE STANDOFF · ENGINES REVVING
        </div>
      </div>

      {/* Dramatic Widescreen Cinema Letterbox Bottom Bar with Rival Trash-Talk Subtitles */}
      <div className="bg-black/92 border-t border-amber-400/50 px-6 py-4">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="flex items-center gap-2 text-[10px] font-mono-num font-black uppercase tracking-[0.26em] text-[#ff2e4c]">
            <ShieldAlert className="h-3.5 w-3.5" />
            {standoff.rivalName.toUpperCase()} · RADIO INTERCEPT
          </div>
          <p className="mt-1 font-display italic font-bold text-base sm:text-xl tracking-wide text-white">
            “{standoff.quote}”
          </p>
        </div>
      </div>
    </div>
  );
};
