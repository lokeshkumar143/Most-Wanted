import type { ReactNode } from 'react';

interface TopStatusStripProps {
  alias: string;
  currentRank: number;
  defeatedCount?: number;
  cash: number;
  heatLevel: number;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
}

export function TopStatusStrip({
  alias,
  currentRank,
  defeatedCount,
  cash,
  heatLevel,
  leftSlot,
  rightSlot,
}: TopStatusStripProps) {
  const rankDisplay =
    defeatedCount !== undefined && defeatedCount >= 15
      ? '#01'
      : `#${String(Math.max(1, currentRank)).padStart(2, '0')}`;
  const clampedHeat = Math.max(1, Math.min(6, Math.round(heatLevel || 1)));

  return (
    <header className="pointer-events-auto h-12 w-full glass-strip flex items-center justify-between px-2 sm:px-3 lg:px-6 shrink-0 z-30">
      <div className="flex items-center min-w-0 h-full">
        {leftSlot && (
          <div className="flex items-center pr-2 sm:pr-3 lg:pr-5 border-r border-white/10 h-full shrink-0">
            {leftSlot}
          </div>
        )}

        {/* Driver Alias */}
        <div className="flex items-center gap-1.5 px-2 sm:px-3 lg:px-4 h-full border-r border-white/10">
          <span className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E] hidden xl:inline">
            DRIVER
          </span>
          <span className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.08em] text-[#F4F5F7] truncate max-w-[120px]">
            {alias}
          </span>
        </div>

        {/* Blacklist Rank */}
        <div className="flex items-center gap-1.5 px-2 sm:px-3 lg:px-4 h-full border-r border-white/10">
          <span className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E] hidden lg:inline">
            RANK
          </span>
          <span className="font-mono-num text-xs sm:text-sm font-bold text-[#E62E2D]">
            {rankDisplay}
          </span>
          <span className="text-[10px] font-mono-num text-[#8A909E] hidden xl:inline">→ #01</span>
        </div>

        {/* Cash Balance */}
        <div className="hidden xl:flex items-center gap-2 px-3 sm:px-4 h-full border-r border-white/10">
          <span className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E] hidden lg:inline">
            BANK
          </span>
          <span className="font-mono-num text-xs sm:text-sm font-semibold text-[#F4F5F7]">
            ${cash.toLocaleString()}
          </span>
        </div>

        {/* Heat Level */}
        <div className="flex items-center gap-1.5 px-2 sm:px-3 lg:px-4 h-full">
          <span className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E] hidden lg:inline">
            HEAT
          </span>
          <div className="flex items-center gap-1" aria-label={`Heat level ${clampedHeat}`}>
            {[1, 2, 3, 4, 5].map((lvl) => (
              <span
                key={lvl}
                className={`h-2.5 w-1 transition-colors ${
                  lvl <= clampedHeat
                    ? clampedHeat >= 4
                      ? 'bg-[#E62E2D]'
                      : 'bg-[#F59E0B]'
                    : 'bg-white/15'
                }`}
              />
            ))}
          </div>
          <span
            className={`font-mono-num text-xs font-bold ${
              clampedHeat >= 4 ? 'text-[#E62E2D]' : 'text-[#F59E0B]'
            }`}
          >
            x{clampedHeat}
          </span>
        </div>
      </div>

      {rightSlot && <div className="flex items-center gap-2 shrink-0 h-full">{rightSlot}</div>}
    </header>
  );
}
