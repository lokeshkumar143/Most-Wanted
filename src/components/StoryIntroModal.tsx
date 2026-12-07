import React, { useEffect, useMemo, useState } from 'react';
import { FastForward, Flame, Play, ShieldAlert, Swords, User } from 'lucide-react';
import { getCarSpec } from '../game/data';
import { DRIVER_CALLSIGN_PRESETS } from '../game/prologueData';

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

  useEffect(() => {
    onBeatChange(2);
  }, [onBeatChange]);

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
        onSkipPrologue(normalizedCallsign);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        onStartPinkSlipRace(normalizedCallsign);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [normalizedCallsign, onSkipPrologue, onStartPinkSlipRace]);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between text-white select-none">
      {/* Subtle top & bottom cinema scrims so the live 3D BMW M3 GTR stays unobstructed center-screen */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-28 -z-10"
        style={{ background: 'linear-gradient(to bottom, rgba(5,7,12,0.88), rgba(5,7,12,0))' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[48vh] -z-10"
        style={{ background: 'linear-gradient(to top, rgba(5,7,12,0.97) 32%, rgba(5,7,12,0.74) 68%, rgba(5,7,12,0))' }}
      />

      {/* TOP BAR: Act 1 Identity & Always-Available Skip Prologue */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3 text-xs font-semibold text-zinc-300">
          <span className="-skew-x-12 bg-[#ff2e4c] px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase tracking-wider text-white">
            <span className="skew-x-12 inline-block">ACT 1</span>
          </span>
          <span className="font-display italic font-black tracking-wider text-white text-sm uppercase">
            Pink-Slip Prologue
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-zinc-600">·</span>
          <span className="hidden sm:inline text-zinc-400">
            Head-to-Head vs Blacklist #1 Rival
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSkipPrologue(normalizedCallsign)}
          className="flex items-center gap-2 border border-zinc-700 bg-[#0a0f1a]/92 px-4 py-2 text-xs font-bold text-zinc-100 transition-colors hover:border-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          <FastForward className="h-3.5 w-3.5 text-amber-400" />
          <span>Skip Cutscene</span>
        </button>
      </div>

      {/* BOTTOM DOCK: Pink-Slip Setup + Callsign Confirmation */}
      <div className="pointer-events-auto w-full px-4 pb-5 sm:px-8 sm:pb-6">
        <div className="mx-auto w-full max-w-5xl border border-zinc-800 bg-[#070b14]/92 p-5 sm:p-6 shadow-2xl">
          {/* Pink-Slip Rule Banner */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#ff2e4c]/55 bg-[#1a070c]/92 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#ff2e4c]" />
              <span className="font-mono-num text-xs sm:text-sm font-black uppercase tracking-[0.16em] text-amber-300">
                Pink-Slip Stakes: Winner takes the loser&apos;s ride.
              </span>
            </div>
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Camden Night Sprint · 1-on-1
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Driver Origin & Callsign */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 border-b lg:border-b-0 lg:border-r border-zinc-800/90 pb-4 lg:pb-0 lg:pr-5">
              <div>
                <div className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-amber-400">
                  Your Signature Hero Car
                </div>
                <h1 className="mt-1 font-display italic font-black text-2xl sm:text-3xl tracking-tight text-white uppercase leading-none">
                  {m3Spec.brand} {m3Spec.name}
                </h1>
                <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                  You roll into Rockport as an underground street racer with a tuned silver-and-cobalt M3 GTR. Clarence &ldquo;Razor&rdquo; Callahan just called you out for pink slips—beat him and own the streets.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="prologue-callsign-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <User className="h-3.5 w-3.5 text-amber-400" />
                    <span>Driver Callsign</span>
                  </label>
                  <button
                    type="button"
                    onClick={onRevEngine}
                    className="flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    <Flame className="h-3 w-3" />
                    <span>Rev V8</span>
                  </button>
                </div>
                <input
                  id="prologue-callsign-input"
                  type="text"
                  maxLength={16}
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="PHANTOM"
                  className="mt-1.5 w-full border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono-num text-sm font-bold uppercase tracking-widest text-white outline-none focus:border-amber-400"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DRIVER_CALLSIGN_PRESETS.map((preset) => {
                    const active = normalizedCallsign === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCallsign(preset)}
                        className={`px-2 py-0.5 text-[10px] font-mono-num font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-400 text-black'
                            : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Head-to-Head Matchup Card */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Player Card */}
                <div className="border border-cyan-500/40 bg-cyan-950/20 p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-num font-bold uppercase text-cyan-300">
                    <span>YOU · {normalizedCallsign}</span>
                    <span>STAGE 4 TUNED</span>
                  </div>
                  <div className="mt-1 font-display italic font-black text-xl uppercase text-white">
                    BMW M3 GTR
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] font-mono-num text-zinc-300">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">TOP SPEED</span>
                      <span className="font-bold text-white">
                        {Math.round((m3Spec.baseTopSpeed + 28) * 1.609)} KM/H
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">ON THE LINE</span>
                      <span className="font-bold text-amber-300">M3 GTR PINK SLIP</span>
                    </div>
                  </div>
                </div>

                {/* Rival #1 Razor Card */}
                <div className="border border-[#ff2e4c]/50 bg-[#1c090e]/60 p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-num font-bold uppercase text-[#ff2e4c]">
                    <span>BLACKLIST #1 RIVAL</span>
                    <span>RAZOR</span>
                  </div>
                  <div className="mt-1 font-display italic font-black text-xl uppercase text-white">
                    {mustangSpec.brand} {mustangSpec.name}
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] font-mono-num text-zinc-300">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">DRIVER</span>
                      <span className="font-bold text-white">Clarence Callahan</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">REPUTATION</span>
                      <span className="font-bold text-[#ff2e4c]">PLAYS DIRTY</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-zinc-800 bg-zinc-950/85 px-4 py-2.5 text-xs text-zinc-300 flex items-start gap-2.5">
                <Swords className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>
                  <strong className="text-white">Mia Townsend:</strong> &ldquo;Something feels off about Razor&apos;s crew checking near your hood earlier—stay sharp, push the M3 hard off the line, and watch your oil pressure gauge.&rdquo;
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-[11px] text-zinc-400">
                  Press <span className="font-mono-num font-bold text-zinc-200">Enter</span> to launch race or{' '}
                  <span className="font-mono-num font-bold text-zinc-200">Esc</span> to skip prologue.
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSkipPrologue(normalizedCallsign)}
                    className="border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors hover:border-white cursor-pointer whitespace-nowrap"
                  >
                    Skip Cutscene
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartPinkSlipRace(normalizedCallsign)}
                    className="flex items-center gap-2 bg-[#ff2e4c] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_0_26px_rgba(255,46,76,0.5)] transition-colors hover:bg-[#ff4763] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-white" />
                    <span>Start Pink-Slip Race</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
