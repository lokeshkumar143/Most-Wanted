import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Play, SkipForward } from 'lucide-react';
import type { CarSpec } from '../game/types';

export interface PromoTrailerOverlayProps {
  activeSpec: CarSpec;
  onChangeShot: (shotIndex: number) => void;
  onPlayNow: () => void;
  onSkip: () => void;
}

interface PromoBeat {
  shotIndex: number;
  durationMs: number;
  kicker: string;
  headline: string;
  subline: string;
  districtTag: string;
  telemetryCallout: string;
}

const PROMO_BEATS: PromoBeat[] = [
  {
    shotIndex: 0,
    durationMs: 5500,
    kicker: 'ROCKPORT CITY · LAUNCH FILM',
    headline: 'OWN THE STREETS.',
    subline: 'Wide financial avenues, glass towers, and midnight apex chicanes across Downtown Rockport.',
    districtTag: 'DISTRICT 01 · DOWNTOWN HIGH-RISES',
    telemetryCallout: 'LIVE 3D ROLLING CAPTURE · 24MM ANAMORPHIC',
  },
  {
    shotIndex: 1,
    durationMs: 5500,
    kicker: 'PRECISION ENGINEERING',
    headline: 'BUILT FOR THE BLACKLIST.',
    subline: 'Forged wheels, ventilated discs, and full-boost runs across the Coastal Suspension Bridge.',
    districtTag: 'DISTRICT 02 · COASTAL SUSPENSION BRIDGE',
    telemetryCallout: 'WHEEL & CALIPER DETAIL TRACKING',
  },
  {
    shotIndex: 2,
    durationMs: 5500,
    kicker: 'SPEED TRAPS · DRIFT ZONES · STUNT RAMPS',
    headline: 'EVERY CORNER PAYS.',
    subline: 'Wet-asphalt freight straights, shipping cranes, and side-by-side container yard drifts.',
    districtTag: 'DISTRICT 03 · INDUSTRIAL DOCKS & FREIGHT YARD',
    telemetryCallout: 'REAR 3/4 WET-ASPHALT PURSUIT RIG',
  },
  {
    shotIndex: 3,
    durationMs: 5500,
    kicker: 'ELEVATED SWITCHBACKS & METRO CORRIDORS',
    headline: 'OUTRUN THE LOCKDOWN.',
    subline: 'Echoing hillside tunnels, steel rail viaducts, and 15 Blacklist rivals standing between you and #1.',
    districtTag: 'DISTRICT 04 · HILLSIDE SWITCHBACKS & TUNNELS',
    telemetryCallout: 'HIGH-ALTITUDE AERIAL CRANE',
  },
  {
    shotIndex: 4,
    durationMs: 6500,
    kicker: 'MOST WANTED · ROCKPORT CITY',
    headline: 'CLAIM YOUR CROWN.',
    subline: 'Custom showroom builds, selectable Cruiser to Hardcore difficulty, and one cohesive open-world city.',
    districtTag: 'ROCKPORT SHOWROOM · HERO REVEAL',
    telemetryCallout: '3-POINT STUDIO SOFTBOX RIG',
  },
];

export function PromoTrailerOverlay({
  activeSpec,
  onChangeShot,
  onPlayNow,
  onSkip,
}: PromoTrailerOverlayProps) {
  const [beatIdx, setBeatIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const onChangeShotRef = useRef(onChangeShot);
  onChangeShotRef.current = onChangeShot;

  const beat = PROMO_BEATS[beatIdx] ?? PROMO_BEATS[0];

  useEffect(() => {
    onChangeShotRef.current(beat.shotIndex);
  }, [beat.shotIndex]);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / beat.durationMs);
      setProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setBeatIdx((prev) => (prev + 1) % PROMO_BEATS.length);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [beatIdx, beat.durationMs]);

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between select-none">
      {/* Top 2.39:1 Obsidian Cinema Letterbox Bar */}
      <header className="pointer-events-auto h-14 px-5 sm:px-9 bg-[#0B0C0E]/92 border-b border-white/10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-4 w-[3px] bg-[#E62E2D] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="font-mono-num text-[10px] uppercase tracking-[0.24em] text-[#8A909E] truncate">
              {beat.districtTag}
            </div>
            <div className="font-display font-bold text-sm tracking-[0.12em] text-[#F4F5F7] uppercase truncate">
              {activeSpec.brand} <span className="text-[#E62E2D]">{activeSpec.name}</span>
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.2em] text-[#8A909E]">
          <span>{beat.telemetryCallout}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E] hover:text-[#F4F5F7] border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>Skip</span>
          </button>
          <button
            type="button"
            onClick={onPlayNow}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-display font-bold uppercase tracking-[0.18em] bg-[#E62E2D] hover:bg-[#ff3b3a] text-[#F4F5F7] transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Now</span>
          </button>
        </div>
      </header>

      {/* Center Unobstructed Live 3D Viewport with Lower-Left Commercial Title Card */}
      <div className="flex-1 flex flex-col justify-end px-6 sm:px-10 pb-8">
        <div
          key={beatIdx}
          className="max-w-xl animate-slide-up"
          style={{ textShadow: '0 4px 28px rgba(0, 0, 0, 0.85)' }}
        >
          <div className="inline-flex items-center gap-2 text-[10px] font-mono-num font-semibold uppercase tracking-[0.28em] text-[#F59E0B] mb-2">
            <span>{beat.kicker}</span>
            <span className="text-white/30">·</span>
            <span className="text-[#F4F5F7]">
              0{beatIdx + 1} / 0{PROMO_BEATS.length}
            </span>
          </div>
          <h2 className="font-display font-bold text-4xl sm:text-6xl leading-[0.88] tracking-[0.04em] uppercase text-[#F4F5F7]">
            {beat.headline}
          </h2>
          <p className="mt-2.5 text-xs sm:text-sm text-[#D1D5DB] max-w-md leading-relaxed">
            {beat.subline}
          </p>
        </div>
      </div>

      {/* Bottom 2.39:1 Letterbox Bar with Shot Timeline & Instant Launch */}
      <footer className="pointer-events-auto h-16 px-5 sm:px-9 bg-[#0B0C0E]/92 border-t border-white/10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-1 max-w-2xl">
          {PROMO_BEATS.map((b, i) => {
            const isPast = i < beatIdx;
            const isCurrent = i === beatIdx;
            return (
              <button
                key={b.shotIndex}
                type="button"
                onClick={() => setBeatIdx(i)}
                className="group flex-1 text-left py-2 cursor-pointer"
                title={b.districtTag}
              >
                <div className="h-[3px] w-full bg-white/12 overflow-hidden">
                  <div
                    className={`h-full transition-none ${
                      isCurrent ? 'bg-[#E62E2D]' : isPast ? 'bg-[#F4F5F7]/70' : 'bg-transparent'
                    }`}
                    style={{ width: isCurrent ? `${Math.round(progress * 100)}%` : isPast ? '100%' : '0%' }}
                  />
                </div>
                <div
                  className={`mt-1.5 font-mono-num text-[9px] uppercase tracking-[0.16em] truncate transition-colors ${
                    isCurrent ? 'text-[#F4F5F7]' : 'text-[#8A909E] group-hover:text-[#F4F5F7]'
                  }`}
                >
                  0{i + 1} {b.headline.replace('.', '')}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onPlayNow}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold uppercase tracking-[0.18em] text-[#F4F5F7] border border-white/20 hover:border-[#E62E2D] hover:bg-[#E62E2D]/15 transition-colors shrink-0 cursor-pointer"
        >
          <span>Enter Rockport City</span>
          <ChevronRight className="w-4 h-4 text-[#E62E2D]" />
        </button>
      </footer>
    </div>
  );
}
