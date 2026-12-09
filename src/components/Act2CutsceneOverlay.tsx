import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { CAST_PORTRAITS } from '../game/castPortraits';
import type { Act2CutsceneStage } from '../game/engine';
import { HoldToSkipRing } from './HoldToSkipRing';

interface CutsceneBeatDef {
  stage: Act2CutsceneStage;
  durationMs: number;
  actTag: string;
  speaker: string;
  role: string;
  portraitUrl: string;
  dialogue: string;
  accent: 'crimson' | 'siren' | 'amber';
}

const ACT2_BEATS: CutsceneBeatDef[] = [
  {
    stage: 'pink_slip_handover',
    durationMs: 8200,
    actTag: 'ACT 2 · 01 / 04',
    speaker: 'CLARENCE "RAZOR" CALLAHAN',
    role: 'BLACKLIST #01',
    portraitUrl: CAST_PORTRAITS.razor,
    dialogue:
      '“Oil line gave out? Tough break. Street rules say winner takes the keys and the pink slip. I’d start walking before the cops show up.”',
    accent: 'crimson',
  },
  {
    stage: 'police_bust',
    durationMs: 6200,
    actTag: 'ACT 2 · 02 / 04',
    speaker: 'SERGEANT CROSS',
    role: 'FAIRHAVEN PD INTERCEPTOR',
    portraitUrl: CAST_PORTRAITS.cross,
    dialogue:
      '“Hands behind your back, racer. No car, no keys, and an anonymous call placing you at an illegal highway meet. You’re coming to Precinct 04.”',
    accent: 'siren',
  },
  {
    stage: 'precinct_pickup',
    durationMs: 7800,
    actTag: 'ACT 2 · 03 / 04',
    speaker: 'MIA TOWNSEND',
    role: 'STREET INSIDER',
    portraitUrl: CAST_PORTRAITS.mia,
    dialogue:
      '“No car, no radar lock—they had to cut you loose. Hop in. While you were inside, Razor fixed your M3 and climbed straight to #01.”',
    accent: 'amber',
  },
  {
    stage: 'safehouse_drive_in',
    durationMs: 5800,
    actTag: 'ACT 3 · 04 / 04',
    speaker: 'MIA TOWNSEND',
    role: 'FAIRHAVEN SAFEHOUSE',
    portraitUrl: CAST_PORTRAITS.mia,
    dialogue:
      '“This place stays off Cross’s radar. I called my car-lot contact—you still have $25,000 left to grab a starter ride and climb back up.”',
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

  const callbacksRef = useRef({ onStageChange, onComplete, onSkipIntro });
  callbacksRef.current = { onStageChange, onComplete, onSkipIntro };

  useEffect(() => {
    callbacksRef.current.onStageChange(beat.stage);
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
          callbacksRef.current.onComplete();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [beatIdx, beat.stage, beat.durationMs]);

  useEffect(() => {
    if (!isSirenBeat) return;
    const id = window.setInterval(() => setStrobeRed((prev) => !prev), 240);
    return () => window.clearInterval(id);
  }, [isSirenBeat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        callbacksRef.current.onSkipIntro();
      } else if (e.code === 'Enter' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (beatIdx < ACT2_BEATS.length - 1) setBeatIdx((prev) => prev + 1);
        else callbacksRef.current.onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beatIdx]);

  const speakerAccent =
    beat.accent === 'crimson'
      ? 'text-[#E62E2D]'
      : beat.accent === 'siren'
        ? strobeRed
          ? 'text-[#E62E2D]'
          : 'text-sky-400'
        : 'text-[#F59E0B]';

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between select-none">
      {/* Subtle police light edge wash during arrest scene only */}
      {isSirenBeat && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-colors duration-200"
          style={{
            background: strobeRed
              ? 'radial-gradient(circle at 18% 25%, rgba(230,46,45,0.16), transparent 45%)'
              : 'radial-gradient(circle at 82% 25%, rgba(56,189,248,0.16), transparent 45%)',
          }}
        />
      )}

      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <div className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className={`font-mono-num text-[10px] uppercase tracking-[0.24em] ${speakerAccent}`}>
          {beat.actTag}
        </span>
        <div className="flex items-center gap-1.5">
          {ACT2_BEATS.map((b, i) => (
            <span
              key={b.stage}
              className={`h-[2px] w-7 transition-colors ${
                i < beatIdx
                  ? 'bg-[#F4F5F7]'
                  : i === beatIdx
                    ? 'bg-[#E62E2D]'
                    : 'bg-white/15'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Unobstructed 3D Live-Action Frame + Clean Bottom-Center Cinema Subtitles */}
      <div className="relative flex-1 flex items-end justify-center px-6 pb-6">
        <div
          key={beat.stage}
          className="max-w-2xl w-full text-center animate-slide-up"
          style={{ textShadow: '0 2px 14px rgba(0, 0, 0, 0.95)' }}
        >
          <div className="inline-flex items-center gap-2 mb-1.5 px-3 py-0.5 bg-[#0B0C0E]/75 backdrop-blur-md border border-white/10">
            <img
              src={beat.portraitUrl}
              alt={beat.speaker}
              referrerPolicy="no-referrer"
              className="w-4 h-4 object-cover object-top"
            />
            <span className={`font-mono-num text-[10px] font-bold tracking-[0.2em] ${speakerAccent}`}>
              {beat.speaker}
            </span>
            <span className="text-white/20 text-[10px]">/</span>
            <span className="font-mono-num text-[9px] tracking-[0.16em] text-[#8A909E]">
              {beat.role}
            </span>
          </div>
          <p className="font-sans text-sm sm:text-base md:text-[17px] font-medium text-[#F4F5F7] leading-relaxed bg-[#0B0C0E]/68 backdrop-blur-md px-5 py-3 border border-white/10">
            {beat.dialogue}
          </p>
        </div>
      </div>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Discreet Hold-to-Skip Ring */}
      <div className="relative h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10 px-6 flex items-center justify-between shrink-0">
        {/* Hairline beat progress bar along top edge of bottom letterbox */}
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-white/5">
          <div
            className="h-full bg-[#E62E2D] transition-[width] duration-75"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            if (beatIdx < ACT2_BEATS.length - 1) setBeatIdx((prev) => prev + 1);
            else onComplete();
          }}
          className="pointer-events-auto inline-flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer"
        >
          <span>{beatIdx < ACT2_BEATS.length - 1 ? 'NEXT SCENE' : 'CONTINUE'}</span>
          <ChevronRight className="w-3.5 h-3.5 text-[#E62E2D]" />
        </button>

        <HoldToSkipRing onSkip={onSkipIntro} label="TO SKIP" />
      </div>
    </div>
  );
};
