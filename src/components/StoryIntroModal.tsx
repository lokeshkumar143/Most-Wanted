import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Play, User } from 'lucide-react';
import { getCarSpec } from '../game/data';
import { DRIVER_CALLSIGN_PRESETS } from '../game/prologueData';
import { CAST_PORTRAITS } from '../game/castPortraits';
import { HoldToSkipRing } from './HoldToSkipRing';

interface StoryIntroModalProps {
  initialCallsign: string;
  onBeatChange: (beat: number) => void;
  onRevEngine: () => void;
  onStartPinkSlipRace: (callsign: string) => void;
  onSkipPrologue: (callsign: string) => void;
}

export const StoryIntroModal: React.FC<StoryIntroModalProps> = ({
  initialCallsign,
  onBeatChange,
  onRevEngine,
  onStartPinkSlipRace,
  onSkipPrologue,
}) => {
  const [callsign, setCallsign] = useState(initialCallsign || 'PHANTOM');
  const m3Spec = useMemo(() => getCarSpec('bmw_m3_gtr'), []);
  const mustangSpec = useMemo(() => getCarSpec('mustang_gt'), []);

  const normalizedCallsign = useMemo(() => {
    const clean = callsign.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 16);
    return clean.length > 0 ? clean : 'PHANTOM';
  }, [callsign]);

  const callbacksRef = useRef({ onBeatChange, onStartPinkSlipRace, onSkipPrologue });
  callbacksRef.current = { onBeatChange, onStartPinkSlipRace, onSkipPrologue };

  useEffect(() => {
    callbacksRef.current.onBeatChange(2);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typingInInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (typingInInput) {
        if (e.code === 'Enter') {
          e.preventDefault();
          (target as HTMLInputElement).blur();
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        callbacksRef.current.onSkipPrologue(normalizedCallsign);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        callbacksRef.current.onStartPinkSlipRace(normalizedCallsign);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [normalizedCallsign]);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between text-[#F4F5F7] select-none">
      {/* 2.39:1 Top Cinema Letterbox Bar */}
      <header className="pointer-events-auto h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.24em] text-[#E62E2D]">
            ACT 1 · PROLOGUE
          </span>
          <span className="text-white/20">/</span>
          <span className="font-display font-bold text-base uppercase tracking-[0.1em] text-[#F4F5F7]">
            FAIRHAVEN DOCKS PINK-SLIP STAGING
          </span>
        </div>
        <span className="hidden sm:inline font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
          WINNER TAKES LOSER&apos;S CAR
        </span>
      </header>

      {/* Open Center 3D Staging View + Compact Smoked-Glass Bottom Staging Strip */}
      <div className="relative flex-1 flex flex-col justify-end px-4 sm:px-8 pb-5">
        <div className="pointer-events-auto max-w-5xl w-full mx-auto glass-panel-dense corner-brackets chamfer-6 p-5 sm:p-6 animate-slide-up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left: Matchup & Razor Taunt */}
            <div className="lg:col-span-5 space-y-3 border-b lg:border-b-0 lg:border-r border-white/10 pb-4 lg:pb-0 lg:pr-5">
              <div className="flex items-center gap-3">
                <img
                  src={CAST_PORTRAITS.razor}
                  alt="Clarence Razor Callahan"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 object-cover object-top border border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#E62E2D]">
                    RIVAL #01 · RAZOR CALLAHAN
                  </div>
                  <div className="font-display font-bold text-lg uppercase text-[#F4F5F7] truncate">
                    {m3Spec.brand} {m3Spec.name} VS {mustangSpec.name}
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#8A909E] leading-relaxed">
                &ldquo;Nice race-spec M3. Put the pink slip on the hood and show Fairhaven if you
                can actually drive it.&rdquo;
              </p>
            </div>

            {/* Middle: Driver Callsign Identity */}
            <div className="lg:col-span-4 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                <User className="w-3 h-3 text-[#F59E0B]" />
                <span>DRIVER CALLSIGN</span>
              </div>
              <input
                type="text"
                value={callsign}
                maxLength={16}
                onChange={(e) => setCallsign(e.target.value)}
                placeholder="PHANTOM"
                className="w-full px-3 py-2 bg-[#0B0C0E]/90 border border-white/15 focus:border-[#E62E2D] focus:outline-none font-mono-num text-sm font-bold uppercase tracking-[0.16em] text-[#F4F5F7]"
              />
              <div className="flex flex-wrap gap-1.5">
                {DRIVER_CALLSIGN_PRESETS.slice(0, 4).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCallsign(preset)}
                    className={`px-2 py-0.5 text-[9px] font-mono-num uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                      normalizedCallsign === preset
                        ? 'border-[#E62E2D] text-[#F4F5F7] bg-[#E62E2D]/15'
                        : 'border-white/10 text-[#8A909E] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Launch Actions */}
            <div className="lg:col-span-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onStartPinkSlipRace(normalizedCallsign)}
                className="w-full py-3 px-4 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>STAGE &amp; LAUNCH</span>
              </button>
              <button
                type="button"
                onClick={onRevEngine}
                className="w-full py-2 px-3 border border-white/15 hover:border-white/35 text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.16em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>REV V8 ENGINE</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2.39:1 Bottom Cinema Letterbox Bar + Discreet Hold-to-Skip Ring */}
      <footer className="h-[max(7vh,48px)] w-full bg-[#0B0C0E] border-t border-white/10 px-6 flex items-center justify-between shrink-0">
        <span className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
          ENTER TO LAUNCH · ESC TO SKIP
        </span>
        <HoldToSkipRing
          onSkip={() => onSkipPrologue(normalizedCallsign)}
          label="SKIP PROLOGUE"
        />
      </footer>
    </div>
  );
};
