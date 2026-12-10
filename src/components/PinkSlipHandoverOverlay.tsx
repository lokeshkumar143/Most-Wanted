import React, { useEffect, useState } from 'react';
import { ArrowRight, Car, KeyRound, ShieldCheck } from 'lucide-react';
import { getCarSpec, getComputedCarStats } from '../game/data';
import type { BlacklistRival, OwnedCar } from '../game/types';
import { BrandLogo } from './BrandLogo';

export interface PinkSlipHandoverOverlayProps {
  rival: BlacklistRival;
  wonCar: OwnedCar;
  fleetCount: number;
  nextRivalLabel: string;
  onDriveWonCar: () => void;
  onOpenNextBlacklist: () => void;
}

export const PinkSlipHandoverOverlay: React.FC<PinkSlipHandoverOverlayProps> = ({
  rival,
  wonCar,
  fleetCount,
  nextRivalLabel,
  onDriveWonCar,
  onOpenNextBlacklist,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const spec = getCarSpec(wonCar.specId);
  const stats = getComputedCarStats(spec, wonCar.upgrades);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      setElapsed((now - start) / 1000);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const parkedInBay = elapsed >= 2.1;

  return (
    <div
      data-testid="pink-slip-handover-overlay"
      className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between select-none"
    >
      {/* TOP 2.39:1 CINEMA LETTERBOX BAR */}
      <header className="w-full h-[9vh] min-h-[54px] max-h-[82px] bg-[#06070A] border-b border-white/10 px-6 sm:px-10 flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-3 min-w-0 font-mono-num text-[10px] sm:text-[11px] uppercase tracking-[0.2em]">
          <span className="text-[#10B981] font-bold">PINK SLIP TRANSFER</span>
          <span className="text-white/25" aria-hidden="true">
            ·
          </span>
          <span className="text-[#CBD5E1] truncate">
            SAFEHOUSE GARAGE SPOTLIGHT HANDOVER
          </span>
        </div>
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#F59E0B] font-bold shrink-0 tabular-nums">
          FLEET GARAGE · {fleetCount} VEHICLES
        </div>
      </header>

      {/* UNOBSTRUCTED 3D GARAGE HANDOVER STAGE + LOWER-LEFT MANIFEST */}
      <div className="flex-1 relative flex items-end justify-between px-6 sm:px-10 pb-5">
        <section
          className={`pointer-events-auto w-full max-w-[460px] bg-[#0B0D12]/92 border chamfer-6 px-5 py-4 transition-all duration-300 ${
            parkedInBay ? 'border-[#10B981]/60' : 'border-white/15'
          }`}
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.18em]">
                <KeyRound className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span className="text-[#10B981] font-bold">
                  CLAIMED FROM #{String(rival.rank).padStart(2, '0')} {rival.name}
                </span>
              </div>
              <h2 className="mt-1 font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.04em] text-[#F4F5F7] leading-none truncate">
                {spec.brand} {spec.name}
              </h2>
            </div>
            <BrandLogo brand={spec.brand} size={30} />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 font-mono-num tabular-nums">
            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">TOP SPEED</div>
              <div className="mt-0.5 text-sm font-bold text-[#F4F5F7]">{stats.topSpeed} MPH</div>
            </div>
            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">ACCEL</div>
              <div className="mt-0.5 text-sm font-bold text-[#38F2FF]">{stats.accel}</div>
            </div>
            <div className="px-2.5 py-2 bg-[#07090D] border border-white/10">
              <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E]">HANDLING</div>
              <div className="mt-0.5 text-sm font-bold text-[#10B981]">{stats.handling}</div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#CBD5E1]">
            <span className="inline-flex items-center gap-1.5 text-[#10B981] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {parkedInBay ? 'PARKED IN SAFEHOUSE BAY · STAGE 2 TUNED' : 'ROLLING INTO SAFEHOUSE BAY...'}
              </span>
            </span>
          </div>
        </section>
      </div>

      {/* BOTTOM 2.39:1 CINEMA LETTERBOX BAR */}
      <footer className="w-full h-[9.5vh] min-h-[58px] max-h-[86px] bg-[#06070A] border-t border-white/10 px-6 sm:px-10 flex items-center justify-between gap-4 pointer-events-auto">
        <button
          type="button"
          data-testid="handover-drive-car-btn"
          onClick={onDriveWonCar}
          className="px-5 py-2.5 bg-[#10B981] hover:bg-[#14c98e] text-[#06070A] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Car className="w-4 h-4" />
          <span>Drive {spec.name} Now</span>
        </button>

        <button
          type="button"
          data-testid="handover-next-blacklist-btn"
          onClick={onOpenNextBlacklist}
          className="px-6 py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{nextRivalLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
};
