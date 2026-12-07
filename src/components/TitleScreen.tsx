import React, { useState } from 'react';
import {
  BookOpen,
  CloudRain,
  Clock,
  Compass,
  Flame,
  Gamepad2,
  Map as MapIcon,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import {
  CareerState,
  CarSpec,
  CarVisuals,
  GarageFeedbackCue,
  OwnedCar,
  RimStyle,
  WeatherMode,
} from '../game/types';
import { PAINT_SWATCHES, UNDERGLOW_SWATCHES } from '../game/data';
import { GameLogo } from './GameLogo';

interface TitleScreenProps {
  career: CareerState;
  activeCar: OwnedCar;
  activeSpec: CarSpec;
  weatherMode: WeatherMode;
  onSetWeatherMode: (mode: WeatherMode) => void;
  onQuickCustomize: (patch: Partial<CarVisuals>, cue: GarageFeedbackCue) => void;
  onContinueCareer: () => void;
  onNewCareer: () => void;
  onFreeRoam: () => void;
  onOpenGarage: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
}

const RIM_OPTIONS: Array<{ id: RimStyle; label: string }> = [
  { id: 'stock', label: 'Stock' },
  { id: 'mesh', label: 'Mesh' },
  { id: 'fiveSpoke', label: '5-Spoke' },
  { id: 'deepDish', label: 'Deep Dish' },
];

const WEATHER_OPTIONS: Array<{
  mode: WeatherMode;
  label: string;
  desc: string;
  icon: 'sun' | 'moon' | 'rain' | 'auto';
}> = [
  { mode: 'day', label: 'Day', desc: 'Clear Sun', icon: 'sun' },
  { mode: 'night', label: 'Night', desc: 'Neon & Wet', icon: 'moon' },
  { mode: 'rain', label: 'Rain', desc: 'Storm Grip', icon: 'rain' },
  { mode: 'auto', label: 'Auto', desc: 'Live Cycle', icon: 'auto' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  career,
  activeCar,
  activeSpec,
  weatherMode,
  onSetWeatherMode,
  onQuickCustomize,
  onContinueCareer,
  onNewCareer,
  onFreeRoam,
  onOpenGarage,
  onOpenChallenges,
  onOpenMap,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(true);

  const hasSavedCareer = career.started;
  const visuals = activeCar.visuals;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 text-white select-none">
      {/* Subtle dark edge gradients framing the center 3D underground garage showcase */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(5,7,12,0) 35%, rgba(5,7,12,0.72) 100%)',
        }}
      />

      {/* TOP BAR: Game Title / Active Car (Left) + Environment Selector & Controls Modal (Right) */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Top-Left Brand + Active Ride Strip */}
        <div className="pointer-events-auto ml-20 sm:ml-24 flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <GameLogo size="md" />
          </div>
          <div className="-skew-x-6 border-l-4 border-cyan-400 bg-zinc-950/90 border-y border-r border-zinc-800 px-3.5 py-1.5 shadow-lg">
            <div className="skew-x-6 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
              <span className="font-black uppercase tracking-wider text-white">
                {activeSpec.brand} {activeSpec.name}
              </span>
              <span className="text-zinc-600">|</span>
              <span className="font-mono-num font-bold text-amber-400">
                ${career.cash.toLocaleString()}
              </span>
              <span className="font-mono-num font-bold text-cyan-300">
                {career.currentTargetRank > 0
                  ? `BLACKLIST #${career.currentTargetRank}`
                  : 'MOST WANTED #1'}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right Environment Selector + Controls & Map Legend Button */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="-skew-x-6 border border-zinc-800 bg-zinc-950/92 p-1.5 shadow-xl">
            <div className="skew-x-6 flex items-center gap-1">
              <span className="hidden sm:inline px-2 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">
                ENVIRONMENT
              </span>
              {WEATHER_OPTIONS.map((opt) => {
                const active = weatherMode === opt.mode;
                const Icon =
                  opt.icon === 'sun'
                    ? Sun
                    : opt.icon === 'moon'
                      ? Moon
                      : opt.icon === 'rain'
                        ? CloudRain
                        : Clock;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => onSetWeatherMode(opt.mode)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wider transition-colors ${
                      active
                        ? opt.mode === 'day'
                          ? 'bg-amber-400 text-black'
                          : 'bg-cyan-400 text-black'
                        : 'bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLegendOpen(true)}
              className="-skew-x-6 border border-zinc-700 bg-zinc-950/92 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-zinc-200 transition-colors hover:border-amber-400 hover:text-amber-300"
            >
              <span className="skew-x-6 flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                Controls &amp; Map Legend
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="-skew-x-6 border border-zinc-700 bg-zinc-950/92 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-zinc-200 transition-colors hover:border-cyan-400 hover:text-cyan-300"
            >
              <span className="skew-x-6 flex items-center gap-2">
                <MapIcon className="h-3.5 w-3.5 text-cyan-400" />
                City Map
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM DASHBOARD: Angled Play/Career Actions (Left) + Live Quick Customize Panel (Right) */}
      <div className="flex flex-col-reverse lg:flex-row items-stretch lg:items-end justify-between gap-4">
        {/* Bottom-Left: Primary Angled Launch Controls */}
        <div className="pointer-events-auto flex flex-col gap-2.5 sm:max-w-md w-full">
          {/* Primary Play / Free Roam CTA */}
          <button
            type="button"
            onClick={onFreeRoam}
            className="group relative -skew-x-6 overflow-hidden border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-6 py-4 text-left text-black shadow-[0_12px_35px_rgba(245,158,11,0.38)] transition-transform hover:scale-[1.015] active:scale-[0.99]"
          >
            <div className="skew-x-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.28em] text-black/70">
                  OPEN WORLD · ROCKPORT STREETS
                </div>
                <div className="mt-0.5 text-2xl font-black italic uppercase tracking-tight">
                  PLAY / FREE ROAM
                </div>
              </div>
              <div className="flex h-11 w-11 items-center justify-center bg-black/15 transition-transform group-hover:translate-x-1">
                <Play className="h-6 w-6 fill-black text-black" />
              </div>
            </div>
          </button>

          {/* Secondary Mode Strip */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={hasSavedCareer ? onContinueCareer : onNewCareer}
              className="-skew-x-6 border border-zinc-700 bg-zinc-950/92 px-3 py-2.5 text-left transition-colors hover:border-cyan-400 hover:bg-zinc-900"
            >
              <div className="skew-x-6">
                <div className="flex items-center gap-1.5 text-cyan-400">
                  <Flame className="h-3.5 w-3.5" />
                  <span className="text-[10px] font-black uppercase tracking-[0.18em]">
                    {hasSavedCareer ? 'RESUME' : 'STORY'}
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-black uppercase tracking-wide text-white">
                  Career
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenGarage}
              className="-skew-x-6 border border-zinc-700 bg-zinc-950/92 px-3 py-2.5 text-left transition-colors hover:border-amber-400 hover:bg-zinc-900"
            >
              <div className="skew-x-6">
                <div className="flex items-center gap-1.5 text-amber-400">
                  <Wrench className="h-3.5 w-3.5" />
                  <span className="text-[10px] font-black uppercase tracking-[0.18em]">
                    SAFEHOUSE
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-black uppercase tracking-wide text-white">
                  Full Garage
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenChallenges}
              className="-skew-x-6 border border-zinc-700 bg-zinc-950/92 px-3 py-2.5 text-left transition-colors hover:border-emerald-400 hover:bg-zinc-900"
            >
              <div className="skew-x-6">
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <Trophy className="h-3.5 w-3.5" />
                  <span className="text-[10px] font-black uppercase tracking-[0.18em]">
                    EVENTS
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-black uppercase tracking-wide text-white">
                  Challenges
                </div>
              </div>
            </button>
          </div>

          {hasSavedCareer && (
            <div className="flex items-center gap-2 pl-1">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-500 transition-colors hover:text-rose-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Career Save
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-zinc-950/95 border border-rose-500/60 px-3 py-1 text-[11px]">
                  <span className="font-bold text-rose-300">Wipe save?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      onNewCareer();
                    }}
                    className="bg-rose-600 px-2 py-0.5 font-black uppercase text-white hover:bg-rose-500"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="bg-zinc-800 px-2 py-0.5 font-bold uppercase text-zinc-300 hover:bg-zinc-700"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right: Quick Customize Panel (Paint, Rims, Underglow) */}
        <div className="pointer-events-auto w-full lg:w-[375px]">
          <div className="-skew-x-3 border-r-4 border-amber-400 border-y border-l border-zinc-800 bg-zinc-950/92 shadow-2xl">
            <div className="skew-x-3 p-3.5 sm:p-4">
              {/* Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800/90">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-amber-400" />
                  <span className="text-xs font-black italic uppercase tracking-[0.2em] text-white">
                    QUICK CUSTOMIZE
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizerOpen((v) => !v)}
                  className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-400 hover:text-cyan-300"
                >
                  {customizerOpen ? 'HIDE' : 'EXPAND'}
                </button>
              </div>

              {customizerOpen && (
                <div className="mt-3 space-y-3">
                  {/* 1. Paint Color */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em]">
                      <span className="text-zinc-400">BODY PAINT</span>
                      <span className="text-amber-300">
                        {PAINT_SWATCHES.find((p) => p.hex === visuals.paintColor)?.name ?? 'Custom'}
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {PAINT_SWATCHES.map((sw) => {
                        const selected = visuals.paintColor.toLowerCase() === sw.hex.toLowerCase();
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.name}
                            onClick={() => onQuickCustomize({ paintColor: sw.hex }, 'paint')}
                            className={`h-6 w-full border transition-transform hover:scale-105 ${
                              selected
                                ? 'border-white ring-2 ring-amber-400/80'
                                : 'border-zinc-700/90'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Wheel Rims */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em]">
                      <span className="text-zinc-400">WHEEL RIMS</span>
                      <span className="text-cyan-300">
                        {RIM_OPTIONS.find((r) => r.id === visuals.rims)?.label ?? visuals.rims}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {RIM_OPTIONS.map((rim) => {
                        const selected = visuals.rims === rim.id;
                        return (
                          <button
                            key={rim.id}
                            type="button"
                            onClick={() => onQuickCustomize({ rims: rim.id }, 'wheels')}
                            className={`border py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors ${
                              selected
                                ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                                : 'border-zinc-800 bg-zinc-900/90 text-zinc-400 hover:border-zinc-600 hover:text-white'
                            }`}
                          >
                            {rim.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Neon Underglow */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em]">
                      <span className="flex items-center gap-1 text-zinc-400">
                        <Sparkles className="h-3 w-3 text-cyan-400" />
                        NEON UNDERGLOW
                      </span>
                      <span className="text-cyan-300">
                        {UNDERGLOW_SWATCHES.find(
                          (u) => u.hex === (visuals.underglowColor ?? 'none'),
                        )?.name ?? 'Off'}
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {UNDERGLOW_SWATCHES.map((u) => {
                        const active = (visuals.underglowColor ?? 'none') === u.hex;
                        return (
                          <button
                            key={u.hex}
                            type="button"
                            title={u.name}
                            onClick={() =>
                              onQuickCustomize({ underglowColor: u.hex }, 'underglow')
                            }
                            className={`flex h-6 items-center justify-center border text-[9px] font-black uppercase transition-transform hover:scale-105 ${
                              active
                                ? 'border-white ring-2 ring-cyan-400/80'
                                : 'border-zinc-700/90'
                            }`}
                            style={
                              u.hex === 'none'
                                ? { backgroundColor: '#18181b', color: '#a1a1aa' }
                                : {
                                    backgroundColor: u.hex,
                                    boxShadow: active ? `0 0 10px ${u.hex}` : undefined,
                                  }
                            }
                          >
                            {u.hex === 'none' ? 'OFF' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CONTROLS & MAP LEGEND MODAL */}
      {legendOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="relative w-full max-w-3xl border border-zinc-700 bg-[#090d16] shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="h-5 w-1.5 -skew-x-12 bg-amber-400" />
                <div>
                  <h2 className="text-lg font-black italic uppercase tracking-wider text-white">
                    CONTROLS &amp; MAP LEGEND
                  </h2>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                    DRIVING INPUTS · CAMERA MODES · SHORTCUT ROUTES
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                className="flex h-8 w-8 items-center justify-center border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
              {/* Keyboard & Touch Controls */}
              <div>
                <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-amber-400">
                  <Gamepad2 className="h-4 w-4" />
                  KEYBOARD &amp; CAMERA CONTROLS
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    ['W / A / S / D  or  Arrows', 'Accelerate, Steer, Brake & Reverse'],
                    ['Spacebar', 'Handbrake Drift (builds 1.0x–5.0x combo)'],
                    ['Shift', 'Nitrous Oxide (N2O) Boost'],
                    ['X', 'Speedbreaker Slow-Motion Cornering'],
                    ['C', 'Switch Camera (Chase / Hood / Cinematic)'],
                    ['Mouse Drag · Q / E · Scroll', '360° Free-Look Orbit & Zoom'],
                    ['R', 'Reset Car Cleanly to Nearest Road'],
                    ['M / Esc', 'Open World Map / Pause Menu'],
                  ].map(([key, action]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 border border-zinc-800/90 bg-zinc-900/60 px-3 py-2"
                    >
                      <span className="font-mono-num text-[11px] font-black text-cyan-300">
                        {key}
                      </span>
                      <span className="text-right text-[11px] text-zinc-300">{action}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] text-zinc-400">
                  Touch devices also show on-screen steer, throttle, brake, drift, and N2O pedals while driving.
                </p>
              </div>

              {/* Rockport Map & Shortcut Legend */}
              <div>
                <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-cyan-400">
                  <Compass className="h-4 w-4" />
                  ROCKPORT MAP &amp; SHORTCUT ICONS
                </div>
                <div className="space-y-2.5 text-xs">
                  {[
                    {
                      swatch: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]',
                      title: 'Alleyway Shortcuts & Breakable Barriers',
                      detail: 'Glowing amber dashed corridors with smashable wooden barriers and boost pads.',
                    },
                    {
                      swatch: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]',
                      title: 'B1 / B2 Underground Building Basements',
                      detail: 'Multi-level illuminated parking garages beneath Downtown — break helicopter lock.',
                    },
                    {
                      swatch: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]',
                      title: 'Elevated Downtown Overpasses & GPS Line',
                      detail: 'Multi-lane expressways, suspension bridges, and active turn-by-turn navigation.',
                    },
                    {
                      swatch: 'bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.9)]',
                      title: 'Industrial Docks & Construction Ramps',
                      detail: 'Shipping cranes, docked cargo ships, and jumpable ramps granting air-time & N2O.',
                    },
                    {
                      swatch: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]',
                      title: 'Police Cruisers, Rhinos & Pursuits',
                      detail: 'Red/blue blips on GPS radar. Trigger pursuit breakers or hide in basements to evade.',
                    },
                    {
                      swatch: 'bg-yellow-300 shadow-[0_0_8px_rgba(253,224,71,0.9)]',
                      title: 'Safehouse & Active Race Beacons',
                      detail: 'Drive into glowing checkpoints or open the World Map to launch events instantly.',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 border border-zinc-800/90 bg-zinc-900/60 px-3 py-2"
                    >
                      <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${item.swatch}`} />
                      <div>
                        <div className="font-black uppercase tracking-wide text-white text-[11px]">
                          {item.title}
                        </div>
                        <div className="text-[11px] leading-snug text-zinc-400">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-zinc-800 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                className="-skew-x-6 bg-amber-400 px-5 py-2 text-xs font-black uppercase tracking-[0.2em] text-black hover:bg-amber-300"
              >
                <span className="skew-x-6 block">GOT IT</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
