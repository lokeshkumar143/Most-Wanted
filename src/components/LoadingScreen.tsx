import React, { useEffect, useRef, useState } from 'react';
import { Flame, Gauge, MapPin, ShieldAlert, Zap } from 'lucide-react';
import { GameLogo } from './GameLogo';

interface LoadingScreenProps {
  onComplete: () => void;
}

const DRIVING_TIPS: Array<{
  tag: string;
  text: string;
  accent: 'amber' | 'cyan' | 'emerald' | 'rose';
  icon: 'zap' | 'map' | 'flame' | 'gauge' | 'alert';
}> = [
  {
    tag: 'SHORTCUT INTEL',
    text: 'Look for amber-lit alleyways and wooden construction barriers — smash straight through to shave seconds off pursuers.',
    accent: 'amber',
    icon: 'map',
  },
  {
    tag: 'MULTI-LEVEL BASEMENTS',
    text: 'Dive into Downtown B1/B2 underground parking garages to break police helicopter line-of-sight and cool down fast.',
    accent: 'emerald',
    icon: 'alert',
  },
  {
    tag: 'DRIFT MULTIPLIER',
    text: 'Tap Spacebar into wide hairpins to hold a rear slip angle and build up to a 5.0x live drift & speed score combo.',
    accent: 'cyan',
    icon: 'flame',
  },
  {
    tag: 'WET ASPHALT PHYSICS',
    text: 'Switch to Rain or Night in the top bar for reflective wet roads, headlight beams, and wider rear-wheel drift angles.',
    accent: 'cyan',
    icon: 'gauge',
  },
  {
    tag: 'NITROUS & RAMPS',
    text: 'Fire Shift N2O climbing construction jumps across the Industrial Docks to score huge air-time bonuses and instant boost refill.',
    accent: 'rose',
    icon: 'zap',
  },
];

const STAGE_LABELS = [
  { at: 0, label: 'PRIMING UNDERGROUND GARAGE' },
  { at: 24, label: 'BUILDING ROCKPORT HIGHWAYS & OVERPASSES' },
  { at: 52, label: 'LINKING B1/B2 BASEMENTS & ALLEY SHORTCUTS' },
  { at: 78, label: 'CALIBRATING WET ASPHALT & WEATHER ENGINE' },
  { at: 96, label: 'IGNITION READY' },
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * DRIVING_TIPS.length));
  const [fadingOut, setFadingOut] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const finishedRef = useRef(false);

  useEffect(() => {
    const start = performance.now();
    const totalMs = 2100;
    let holdTimer: number | undefined;
    let fadeTimer: number | undefined;

    const triggerFinish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setProgress(100);
      holdTimer = window.setTimeout(() => {
        setFadingOut(true);
        fadeTimer = window.setTimeout(() => {
          onCompleteRef.current();
        }, 380);
      }, 180);
    };

    const tick = () => {
      if (finishedRef.current) return;
      const elapsed = performance.now() - start;
      const t = Math.min(1, elapsed / totalMs);
      const eased =
        t < 0.7
          ? (t / 0.7) * 0.76
          : 0.76 + Math.pow((t - 0.7) / 0.3, 0.78) * 0.24;
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);
      if (t >= 1) {
        triggerFinish();
      }
    };

    const intervalId = window.setInterval(tick, 32);
    tick();

    return () => {
      window.clearInterval(intervalId);
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
    };
  }, []);

  // Rotate driving tips smoothly during load
  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % DRIVING_TIPS.length);
    }, 1150);
    return () => window.clearInterval(id);
  }, []);

  // Optional quick skip via Enter/Space once past 50%
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Enter' || e.code === 'Space') && progress >= 50 && !finishedRef.current) {
        finishedRef.current = true;
        setProgress(100);
        setFadingOut(true);
        window.setTimeout(() => onCompleteRef.current(), 220);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [progress]);

  const stageLabel =
    STAGE_LABELS.reduce(
      (acc, item) => (progress >= item.at ? item.label : acc),
      STAGE_LABELS[0].label,
    );

  const tip = DRIVING_TIPS[tipIndex];
  const segmentCount = 40;
  const litSegments = Math.round((progress / 100) * segmentCount);
  const redlineLit = progress >= 85;

  const TipIcon =
    tip.icon === 'zap'
      ? Zap
      : tip.icon === 'map'
        ? MapPin
        : tip.icon === 'flame'
          ? Flame
          : tip.icon === 'gauge'
            ? Gauge
            : ShieldAlert;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#05070c] text-white transition-opacity duration-400 select-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Gritty dark urban spotlight atmosphere */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 52% at 50% 34%, rgba(245, 158, 11, 0.14) 0%, rgba(14, 165, 233, 0.08) 42%, rgba(5, 7, 12, 0.96) 80%)',
        }}
      />
      {/* Subtle diagonal racing street stripes */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-55deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 22px)',
        }}
      />
      {/* Top & bottom dark urban vignette frames */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/85 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/90 to-transparent" />

      {/* Top micro header */}
      <div className="relative z-10 flex items-center justify-between px-6 sm:px-10 pt-6">
        <div className="flex items-center gap-3">
          <span className="h-3.5 w-1.5 -skew-x-12 bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.8)]" />
          <span className="text-[11px] font-black uppercase tracking-[0.34em] text-zinc-400">
            ROCKPORT STREET NETWORK · OPEN WORLD
          </span>
        </div>
        <span className="font-mono-num text-[11px] font-bold tracking-[0.26em] text-zinc-500">
          BUILD 3.0 · WEBGL ENGINE
        </span>
      </div>

      {/* Center hero title & glowing tachometer progress gauge */}
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-6">
        <div className="mb-9 flex flex-col items-center">
          <GameLogo size="hero" />
          <p className="mt-3 text-[11px] font-black uppercase tracking-[0.38em] text-zinc-400">
            UNDERGROUND GARAGE · DOWNTOWN · INDUSTRIAL DOCKS
          </p>
        </div>

        {/* Tachometer Progress Panel */}
        <div className="w-full">
          <div className="mb-2.5 flex items-end justify-between">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 -skew-x-12 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]" />
              <span className="text-[11px] font-black uppercase tracking-[0.26em] text-zinc-300">
                {stageLabel}
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span
                className={`font-mono-num text-3xl sm:text-4xl font-black italic tracking-tight ${
                  redlineLit
                    ? 'text-amber-300 drop-shadow-[0_0_14px_rgba(245,158,11,0.75)]'
                    : 'text-white'
                }`}
              >
                {progress}
              </span>
              <span className="text-xs font-black italic tracking-widest text-amber-400">%</span>
            </div>
          </div>

          {/* Glowing Segmented Tachometer Bar */}
          <div className="relative -skew-x-12 border border-zinc-800/90 bg-zinc-950/90 p-2 shadow-[0_12px_36px_rgba(0,0,0,0.75)]">
            <div className="flex items-center gap-[3px]">
              {Array.from({ length: segmentCount }).map((_, idx) => {
                const active = idx < litSegments;
                const ratio = idx / (segmentCount - 1);
                const isRedZone = ratio >= 0.82;
                const isMidZone = ratio >= 0.52 && ratio < 0.82;
                const bg = !active
                  ? 'bg-zinc-800/75'
                  : isRedZone
                    ? 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.95)]'
                    : isMidZone
                      ? 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                      : 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]';
                return (
                  <div
                    key={idx}
                    className={`flex-1 h-5 sm:h-6 transition-colors duration-75 ${bg}`}
                  />
                );
              })}
            </div>
            {/* RPM scale ticks underneath */}
            <div className="mt-1.5 flex justify-between px-0.5 text-[9px] font-mono-num font-bold tracking-widest text-zinc-500">
              <span>0</span>
              <span>2</span>
              <span>4</span>
              <span>6</span>
              <span className="text-amber-400">7</span>
              <span className="text-rose-500">8 ×1000 RPM</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom rotating driving & shortcut tip strip */}
      <div className="relative z-10 mx-auto w-full max-w-2xl px-6 pb-8">
        <button
          type="button"
          onClick={() => setTipIndex((i) => (i + 1) % DRIVING_TIPS.length)}
          className="group w-full -skew-x-6 border-l-4 border-amber-400 bg-zinc-950/90 border-y border-r border-zinc-800/90 px-5 py-3.5 text-left transition-colors hover:border-amber-300"
        >
          <div className="skew-x-6 flex items-start gap-3.5">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border ${
                tip.accent === 'emerald'
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : tip.accent === 'cyan'
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                    : tip.accent === 'rose'
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                      : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
              }`}
            >
              <TipIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-400">
                  {tip.tag}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                  TIP {tipIndex + 1}/{DRIVING_TIPS.length}
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm font-medium leading-relaxed text-zinc-200">
                {tip.text}
              </p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
