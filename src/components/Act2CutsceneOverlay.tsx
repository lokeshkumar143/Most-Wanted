import React, { useEffect, useState } from 'react';
import { ChevronRight, FastForward, Flame, Radio, ShieldAlert, Siren, Warehouse } from 'lucide-react';
import type { Act2CutsceneStage } from '../game/engine';

interface CutsceneBeatDef {
  stage: Act2CutsceneStage;
  durationMs: number;
  actTag: string;
  headline: string;
  speaker: string;
  role: string;
  dialogue: string;
  statusStamp: string;
  accent: 'crimson' | 'siren' | 'cyan' | 'amber';
}

const ACT2_BEATS: CutsceneBeatDef[] = [
  {
    stage: 'exit_and_slam',
    durationMs: 5500,
    actTag: 'ACT 2 · SCENE 01 / 06',
    headline: 'Engine Seized — Stranded Before the Line',
    speaker: 'You',
    role: 'BMW M3 GTR · Sabotaged Oil Line',
    dialogue:
      'Smoke pours from the vents as you throw the driver’s door open, step onto the wet asphalt, and slam your hands down on the blistering hood in frustration.',
    statusStamp: 'ENGINE SEIZED · SABOTAGE CONFIRMED',
    accent: 'crimson',
  },
  {
    stage: 'rival_steals_m3',
    durationMs: 7400,
    actTag: 'ACT 2 · SCENE 02 / 06',
    headline: 'Razor Claims Your Keys & Steals the BMW M3 GTR',
    speaker: 'Clarence "Razor" Callahan',
    role: 'Blacklist #1 · Saboteur',
    dialogue:
      '“Oil pressure dropped right on cue, didn’t it? Pink-slip rules mean winner takes the loser’s ride. Thanks for warming up my new M3—my crew’s got the Mustang.”',
    statusStamp: 'PINK-SLIP CLAIMED · RAZOR DRIVES OFF IN YOUR M3',
    accent: 'crimson',
  },
  {
    stage: 'police_ambush',
    durationMs: 5200,
    actTag: 'ACT 2 · SCENE 03 / 06',
    headline: 'Rockport PD Ambush — Officers Moving In',
    speaker: 'Sergeant Cross',
    role: 'Rockport PD · Tactical Interceptor',
    dialogue:
      '“Box the block! Officers out of your cruisers—flashlights up, cuffs ready! Suspect is stranded on foot with nowhere left to run!”',
    statusStamp: 'POLICE AMBUSH · OFFICERS ADVANCING ON FOOT',
    accent: 'siren',
  },
  {
    stage: 'ally_rescue',
    durationMs: 5200,
    actTag: 'ACT 2 · SCENE 04 / 06',
    headline: 'Last-Second Drift Rescue',
    speaker: 'Mia Townsend',
    role: 'Street Mechanic & Racer Ally',
    dialogue:
      '“Don’t freeze—SPRINT! I popped the passenger door—jump in and pull it shut before Cross slaps cuffs on you!”',
    statusStamp: 'ALLY RESCUE · SPRINTING INTO PASSENGER SEAT',
    accent: 'cyan',
  },
  {
    stage: 'ally_escape',
    durationMs: 4800,
    actTag: 'ACT 2 · SCENE 05 / 06',
    headline: 'High-Speed Night Escape',
    speaker: 'Mia Townsend',
    role: 'Street Mechanic · Behind the Wheel',
    dialogue:
      '“Brace yourself! We’re diving through the neon industrial alleys onto Highway 99—I know a hidden underground garage where Cross will never look.”',
    statusStamp: 'EVADING PURSUIT · SHAKING ROCKPORT PD',
    accent: 'siren',
  },
  {
    stage: 'safehouse_arrival',
    durationMs: 4800,
    actTag: 'ACT 3 · SAFEHOUSE ARRIVAL',
    headline: 'Hidden Underground Safehouse & Starter Bays',
    speaker: 'Mia Townsend',
    role: 'Underground Ally · Starter Garage',
    dialogue:
      '“We lost them. Step out—let’s walk over to the spotlight bays. You still have your cash stash left, so grab my tablet and pick your first ride back.”',
    statusStamp: 'ARRIVED · WALKING TO 3 STARTER CAR BAYS',
    accent: 'amber',
  },
];

interface Act2CutsceneOverlayProps {
  onStageChange: (stage: Act2CutsceneStage) => void;
  onComplete: () => void;
  onSkipIntro: () => void;
}

export const Act2CutsceneOverlay: React.FC<Act2CutsceneOverlayProps> = ({
  onStageChange,
  onComplete,
  onSkipIntro,
}) => {
  const [beatIdx, setBeatIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [strobeRed, setStrobeRed] = useState(true);

  const beat = ACT2_BEATS[beatIdx] ?? ACT2_BEATS[ACT2_BEATS.length - 1];
  const isSirenBeat = beat.accent === 'siren';

  useEffect(() => {
    onStageChange(beat.stage);
    setProgress(0);
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const pct = Math.min(1, (now - start) / beat.durationMs);
      setProgress(pct);
      if (pct >= 1) {
        if (beatIdx < ACT2_BEATS.length - 1) {
          setBeatIdx((prev) => prev + 1);
        } else {
          onComplete();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [beatIdx, beat.stage, beat.durationMs, onStageChange, onComplete]);

  // Alternate subtle red/blue cinema edge flash during police ambush & escape
  useEffect(() => {
    if (!isSirenBeat) return;
    const id = window.setInterval(() => {
      setStrobeRed((prev) => !prev);
    }, 180);
    return () => window.clearInterval(id);
  }, [isSirenBeat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onSkipIntro();
      } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (beatIdx < ACT2_BEATS.length - 1) setBeatIdx((prev) => prev + 1);
        else onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beatIdx, onComplete, onSkipIntro]);

  const handleAdvance = () => {
    if (beatIdx < ACT2_BEATS.length - 1) {
      setBeatIdx((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between select-none text-white">
      {/* Dramatic Police Red/Blue Side Edge Wash during Ambush & Escape */}
      {isSirenBeat && (
        <div
          className="pointer-events-none fixed inset-0 transition-opacity duration-100"
          style={{
            boxShadow: strobeRed
              ? 'inset 0 0 110px rgba(255, 30, 56, 0.42)'
              : 'inset 0 0 110px rgba(37, 99, 235, 0.42)',
          }}
        />
      )}

      {/* TOP WIDESCREEN LETTERBOX BAR */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 border-b border-white/14 bg-black/94 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`-skew-x-12 px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase tracking-wider shrink-0 ${
              beat.accent === 'crimson'
                ? 'bg-[#D2372A] text-white'
                : beat.accent === 'siren'
                  ? strobeRed
                    ? 'bg-[#ff1e38] text-white'
                    : 'bg-blue-600 text-white'
                  : beat.accent === 'cyan'
                    ? 'bg-cyan-400 text-black'
                    : 'bg-amber-400 text-black'
            }`}
          >
            <span className="skew-x-12 inline-block">{beat.actTag}</span>
          </span>
          <div className="min-w-0">
            <div className="font-display italic font-black text-base sm:text-xl uppercase tracking-wide text-white truncate leading-none">
              {beat.headline}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-[0.2em] text-zinc-400 truncate">
              {beat.accent === 'siren' ? (
                <Siren className="h-3 w-3 text-[#ff2e4c] shrink-0" />
              ) : beat.accent === 'crimson' ? (
                <ShieldAlert className="h-3 w-3 text-[#D2372A] shrink-0" />
              ) : beat.stage === 'safehouse_arrival' ? (
                <Warehouse className="h-3 w-3 text-amber-400 shrink-0" />
              ) : (
                <Flame className="h-3 w-3 text-cyan-400 shrink-0" />
              )}
              <span className="truncate">{beat.statusStamp}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkipIntro}
          className="flex items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-200 transition-colors hover:border-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          <FastForward className="h-3.5 w-3.5 text-amber-400" />
          <span>Skip Cutscene</span>
        </button>
      </div>

      {/* BOTTOM WIDESCREEN CINEMA BAR WITH SUBTITLES & SCENE STEPPER */}
      <div className="pointer-events-auto border-t border-white/14 bg-black/94 px-5 py-4 sm:px-8 sm:py-5">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-3.5 w-3.5 ${
                  beat.accent === 'crimson'
                    ? 'text-[#D2372A]'
                    : beat.accent === 'siren'
                      ? 'text-blue-400'
                      : beat.accent === 'cyan'
                        ? 'text-cyan-400'
                        : 'text-amber-400'
                }`}
              />
              <span className="font-display italic font-extrabold text-sm sm:text-base uppercase tracking-wide text-white">
                {beat.speaker}
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-zinc-400">
                {beat.role}
              </span>
            </div>
            <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
              SPACE / ENTER · NEXT BEAT
            </span>
          </div>

          <p className="mt-2 font-display italic font-bold text-base sm:text-xl leading-snug text-zinc-100">
            {beat.dialogue}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            {/* 5-Beat Progress Segments */}
            <div className="flex items-center gap-1.5 flex-1 min-w-[180px] max-w-md">
              {ACT2_BEATS.map((b, idx) => (
                <div key={b.stage} className="h-1.5 flex-1 bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      idx < beatIdx
                        ? 'bg-emerald-400'
                        : idx === beatIdx
                          ? 'bg-[#D2372A]'
                          : 'bg-transparent'
                    }`}
                    style={{
                      width: idx < beatIdx ? '100%' : idx === beatIdx ? `${Math.round(progress * 100)}%` : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAdvance}
              className="flex items-center gap-1.5 bg-[#D2372A] px-5 py-2 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#e54436] cursor-pointer whitespace-nowrap"
            >
              <span>{beatIdx < ACT2_BEATS.length - 1 ? 'Next Scene' : 'Enter Starter Garage'}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
