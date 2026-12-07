import React, { useEffect, useState } from 'react';
import { Building2, ChevronRight, FastForward, PhoneCall, Radio, ShieldAlert, Siren, Warehouse } from 'lucide-react';
import { CAST_PORTRAITS } from '../game/castPortraits';
import type { Act2CutsceneStage } from '../game/engine';

interface CutsceneBeatDef {
  stage: Act2CutsceneStage;
  durationMs: number;
  actTag: string;
  headline: string;
  speaker: string;
  role: string;
  portraitUrl: string;
  dialogue: string;
  statusStamp: string;
  accent: 'crimson' | 'siren' | 'amber';
}

const ACT2_BEATS: CutsceneBeatDef[] = [
  {
    stage: 'pink_slip_handover',
    durationMs: 8200,
    actTag: 'ACT 2 · SCENE 01 / 04',
    headline: 'Pink-Slip Seizure & Dispatch Tip-Off',
    speaker: 'Clarence "Razor" Callahan',
    role: 'Crew Leader · Rival #1',
    portraitUrl: CAST_PORTRAITS.razor,
    dialogue:
      '“Oil line gave out? Tough break. Street rules say winner takes the keys and the pink slip. I’ll take good care of your M3—and I’d start walking before the cops show up.”',
    statusStamp: 'PINK SLIP CLAIMED · RAZOR TIPS OFF ROCKPORT PD DISPATCH',
    accent: 'crimson',
  },
  {
    stage: 'police_bust',
    durationMs: 6200,
    actTag: 'ACT 2 · SCENE 02 / 04',
    headline: 'Sergeant Cross — Highway Task Force Arrest',
    speaker: 'Sergeant Cross',
    role: 'Rockport PD · Unmarked Interceptor',
    portraitUrl: CAST_PORTRAITS.cross,
    dialogue:
      '“Hands behind your back, racer. No car, no keys, and an anonymous call placing you at an illegal highway meet. You’re taking a ride down to Precinct 04.”',
    statusStamp: 'ARRESTED ON FOOT · TRANSPORTED TO ROCKPORT PRECINCT 04',
    accent: 'siren',
  },
  {
    stage: 'precinct_pickup',
    durationMs: 7800,
    actTag: 'ACT 2 · SCENE 03 / 04',
    headline: 'Precinct Release & Mia’s Curbside Pickup',
    speaker: 'Mia Townsend',
    role: 'Street Insider · Tuned RX-8',
    portraitUrl: CAST_PORTRAITS.mia,
    dialogue:
      '“No car, no radar lock—they had to cut you loose. Hop in. While you were locked up, Razor fixed your M3, moved straight to #1 on the Blacklist, and locked down the whole city.”',
    statusStamp: 'RELEASED FOR LACK OF EVIDENCE · CURBSIDE PICKUP',
    accent: 'amber',
  },
  {
    stage: 'safehouse_drive_in',
    durationMs: 5800,
    actTag: 'ACT 3 · SAFEHOUSE SETUP',
    headline: 'Discreet Safehouse & Local Car-Lot Contact',
    speaker: 'Mia Townsend',
    role: 'Street Insider · Safehouse',
    portraitUrl: CAST_PORTRAITS.mia,
    dialogue:
      '“This place stays off Cross’s radar. I’m calling my local car-lot contact right now—you still have $25,000 left, enough to get a clean starter ride and start climbing back up.”',
    statusStamp: 'SAFEHOUSE SECURED · CALLING LOCAL CAR LOT',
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

  useEffect(() => {
    if (!isSirenBeat) return;
    const id = window.setInterval(() => {
      setStrobeRed((prev) => !prev);
    }, 220);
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
      {/* Subtle grounded red/blue perimeter wash only during the Police Bust scene */}
      {isSirenBeat && (
        <div
          className="pointer-events-none fixed inset-0 transition-opacity duration-150"
          style={{
            boxShadow: strobeRed
              ? 'inset 0 0 90px rgba(210, 55, 42, 0.34)'
              : 'inset 0 0 90px rgba(37, 99, 235, 0.34)',
          }}
        />
      )}

      {/* TOP WIDESCREEN LETTERBOX BAR */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 border-b border-white/12 bg-black/92 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`-skew-x-12 px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase tracking-wider shrink-0 ${
              beat.accent === 'crimson'
                ? 'bg-[#D2372A] text-white'
                : beat.accent === 'siren'
                  ? strobeRed
                    ? 'bg-[#D2372A] text-white'
                    : 'bg-blue-600 text-white'
                  : 'bg-amber-400 text-black'
            }`}
          >
            <span className="skew-x-12 inline-block">{beat.actTag}</span>
          </span>
          <div className="min-w-0">
            <div className="font-display italic font-black text-base sm:text-xl uppercase tracking-wide text-white truncate leading-none">
              {beat.headline}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-[0.18em] text-zinc-400 truncate">
              {beat.stage === 'police_bust' ? (
                <Siren className="h-3 w-3 text-[#ff4b3e] shrink-0" />
              ) : beat.stage === 'pink_slip_handover' ? (
                <ShieldAlert className="h-3 w-3 text-[#D2372A] shrink-0" />
              ) : beat.stage === 'precinct_pickup' ? (
                <Building2 className="h-3 w-3 text-amber-400 shrink-0" />
              ) : (
                <Warehouse className="h-3 w-3 text-amber-400 shrink-0" />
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

      {/* BOTTOM WIDESCREEN CINEMA BAR WITH DOCUMENTARY PORTRAIT & SUBTITLES */}
      <div className="pointer-events-auto border-t border-white/12 bg-black/94 px-5 py-4 sm:px-8 sm:py-5">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-start gap-4">
            <div className="h-16 w-14 sm:h-20 sm:w-16 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
              <img
                src={beat.portraitUrl}
                alt={beat.speaker}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {beat.stage === 'safehouse_drive_in' ? (
                    <PhoneCall className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Radio
                      className={`h-3.5 w-3.5 ${
                        beat.accent === 'crimson'
                          ? 'text-[#D2372A]'
                          : beat.accent === 'siren'
                            ? 'text-blue-400'
                            : 'text-amber-400'
                      }`}
                    />
                  )}
                  <span className="font-display italic font-extrabold text-sm sm:text-base uppercase tracking-wide text-white">
                    {beat.speaker}
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono-num text-[11px] uppercase tracking-wider text-zinc-400">
                    {beat.role}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                  SPACE / ENTER · NEXT SCENE
                </span>
              </div>

              <p className="mt-1.5 font-display italic font-bold text-base sm:text-xl leading-snug text-zinc-100">
                {beat.dialogue}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            {/* 4-Scene Progress Segments */}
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
              <span>{beatIdx < ACT2_BEATS.length - 1 ? 'Next Scene' : 'Open Car-Lot Lineup'}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
