import React, { useEffect, useMemo, useState } from 'react';
import { FastForward, Flame, Play, Radio, ShieldAlert, User } from 'lucide-react';
import { getCarSpec } from '../game/data';
import { DRIVER_CALLSIGN_PRESETS } from '../game/prologueData';
import { CAST_PORTRAITS } from '../game/castPortraits';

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
      {/* Subtle cinema framing scrims leaving the live 3D BMW M3 GTR & Razor's Mustang clear in center frame */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-28 -z-10"
        style={{ background: 'linear-gradient(to bottom, rgba(7,9,13,0.9), rgba(7,9,13,0))' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[48vh] -z-10"
        style={{ background: 'linear-gradient(to top, rgba(7,9,13,0.97) 34%, rgba(7,9,13,0.74) 68%, rgba(7,9,13,0))' }}
      />

      {/* TOP BAR: Location Stamp + Always-Available Skip Cutscene */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3 text-xs font-semibold text-zinc-300">
          <span className="-skew-x-12 bg-[#D2372A] px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase tracking-wider text-white">
            <span className="skew-x-12 inline-block">ACT 1</span>
          </span>
          <span className="font-display italic font-black tracking-wider text-white text-sm uppercase">
            Industrial Dockyard Meet
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-zinc-600">·</span>
          <span className="hidden sm:inline font-mono-num text-[11px] text-zinc-400">
            CAMDEN PORT &amp; HIGHWAY 99 · 23:14
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSkipPrologue(normalizedCallsign)}
          className="flex items-center gap-2 border border-zinc-700 bg-[#0b0e14]/92 px-4 py-2 text-xs font-bold text-zinc-100 transition-colors hover:border-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          <FastForward className="h-3.5 w-3.5 text-amber-400" />
          <span>Skip Cutscene</span>
        </button>
      </div>

      {/* BOTTOM DOCK: Realistic Grounded Prologue Setup */}
      <div className="pointer-events-auto w-full px-4 pb-5 sm:px-8 sm:pb-6">
        <div className="mx-auto w-full max-w-5xl border border-zinc-800 bg-[#0a0d13]/94 p-5 sm:p-6 shadow-2xl">
          {/* Pink-Slip Rule Banner */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#D2372A]/60 bg-[#1a0909]/92 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#D2372A]" />
              <span className="font-mono-num text-xs sm:text-sm font-black uppercase tracking-[0.14em] text-amber-300">
                Pink-Slip Race: Winner takes the loser&apos;s car.
              </span>
            </div>
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Dockyard Highway Sprint · Head-to-Head
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Experienced Out-of-Town Driver Origin & Callsign */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 border-b lg:border-b-0 lg:border-r border-zinc-800/90 pb-4 lg:pb-0 lg:pr-5">
              <div>
                <div className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-amber-400">
                  Out-of-Town Driver · Custom Race-Spec Ride
                </div>
                <h1 className="mt-1 font-display italic font-black text-2xl sm:text-3xl tracking-tight text-white uppercase leading-none">
                  {m3Spec.brand} {m3Spec.name}
                </h1>
                <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                  You drove into Rockport with a track-prepped BMW M3 GTR and an undefeated record on the highway. At the Camden dockyard meet, local crew leader Clarence &ldquo;Razor&rdquo; Callahan steps up and puts pink slips on the table.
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

            {/* Right: Matchup + Cast Portraits */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Player Card */}
                <div className="border border-sky-500/35 bg-[#0b1320]/85 p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-num font-bold uppercase text-sky-300">
                    <span>YOU · {normalizedCallsign}</span>
                    <span>RACE-SPEC V8</span>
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
                      <span className="text-zinc-400">STAKE</span>
                      <span className="font-bold text-amber-300">TITLE &amp; KEYS</span>
                    </div>
                  </div>
                </div>

                {/* Razor Card with Grounded Portrait */}
                <div className="border border-[#D2372A]/50 bg-[#180a0b]/85 p-3.5 flex gap-3 items-center">
                  <div className="h-16 w-14 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
                    <img
                      src={CAST_PORTRAITS.razor}
                      alt="Clarence Razor Callahan"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-mono-num font-bold uppercase text-[#ff5a4f]">
                      RIVAL · CREW LEADER
                    </div>
                    <div className="font-display italic font-black text-lg uppercase text-white leading-tight truncate">
                      Clarence &ldquo;Razor&rdquo;
                    </div>
                    <div className="mt-1 text-[11px] font-mono-num text-zinc-300 truncate">
                      {mustangSpec.brand} {mustangSpec.name}
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      Notorious for dirty tactics &amp; sabotage
                    </div>
                  </div>
                </div>
              </div>

              {/* Mia Townsend Street Insider Warning */}
              <div className="border border-zinc-800 bg-zinc-950/90 p-3 flex items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
                  <img
                    src={CAST_PORTRAITS.mia}
                    alt="Mia Townsend"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0 text-xs text-zinc-300 leading-snug">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                    <Radio className="h-3 w-3" />
                    <span>Mia Townsend · Local Street Insider</span>
                  </div>
                  <span>
                    &ldquo;Watch Razor&apos;s guys around your front bumper before staging. Keep your eyes on the gauges once we hit the highway straight.&rdquo;
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                <div className="text-[11px] text-zinc-400">
                  Press <span className="font-mono-num font-bold text-zinc-200">Enter</span> to stage on the line or{' '}
                  <span className="font-mono-num font-bold text-zinc-200">Esc</span> to skip.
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
                    className="flex items-center gap-2 bg-[#D2372A] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#e54639] cursor-pointer whitespace-nowrap"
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
