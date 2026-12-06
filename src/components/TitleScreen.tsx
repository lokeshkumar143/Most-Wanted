import { useEffect, useRef } from 'react';
import { ArrowRight, Compass, Flag, Map as MapIcon, Upload, Volume2, VolumeX } from 'lucide-react';
import { getActiveCar } from '../game/career';
import { getCarSpec } from '../game/data';
import type { CareerState } from '../game/types';
import { BrandLogo } from './BrandLogo';

interface TitleScreenProps {
  career: CareerState;
  muted: boolean;
  modalOpen?: boolean;
  onToggleMute: () => void;
  onStartCareer: () => void;
  onEnterFreeRoam: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
  onUploadMap: (file: File) => void;
}

export function TitleScreen({
  career,
  muted,
  modalOpen = false,
  onToggleMute,
  onStartCareer,
  onEnterFreeRoam,
  onOpenChallenges,
  onOpenMap,
  onUploadMap,
}: TitleScreenProps) {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartCareer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartCareer, modalOpen]);

  const hasProgress = career.started || career.defeatedRanks.length > 0 || career.prologueDone;
  const activeSpec = getCarSpec(getActiveCar(career).specId);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Cinema-wide bottom & subtle top edge gradient — keeps the orbiting 3D showcase car 100% center-stage */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(7,9,14,0.62) 0%, rgba(7,9,14,0.08) 28%, rgba(7,9,14,0.12) 56%, rgba(7,9,14,0.92) 88%, rgba(7,9,14,0.98) 100%)',
        }}
      />

      {/* Minimal Top Edge Bar — left-padded to stay cleanly clear of top-left Preview pill */}
      <div className="relative z-10 flex items-center justify-between pl-28 md:pl-32 pr-8 md:pr-12 pt-6">
        <div className="flex items-center gap-3 text-xs font-mono-num text-[#cbd5e1]">
          <span className="text-[#ff2e4c] font-bold">ROCKPORT COUNTY</span>
          <span className="text-white/25">·</span>
          <span className="inline-flex items-center gap-2 text-white font-semibold">
            <BrandLogo brand={activeSpec.brand} size={20} />
            <span>
              {activeSpec.brand} {activeSpec.name}
            </span>
          </span>
          <span className="hidden md:inline text-white/25">·</span>
          <span className="hidden md:inline">15 BLACKLIST RIVALS</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*,.json,.geojson,.gpx,.kml,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadMap(file);
              e.target.value = '';
            }}
          />
          <button
            onClick={onOpenMap}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#67f6ff] bg-[#0a0d14]/88 border border-[#00f0ff]/40 hover:border-[#00f0ff] transition-colors cursor-pointer whitespace-nowrap"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>Route Map</span>
          </button>
          <button
            onClick={() => uploadInputRef.current?.click()}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#f8fafc] bg-[#0a0d14]/88 border border-white/14 hover:border-[#ff007f]/70 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#ff007f]" />
            <span>Upload Map</span>
          </button>
          <button
            onClick={onToggleMute}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#f8fafc] bg-[#0a0d14]/88 border border-white/14 hover:border-white/35 transition-colors cursor-pointer whitespace-nowrap"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#ff2e4c]" /> : <Volume2 className="w-4 h-4 text-[#c8ff00]" />}
            <span>{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Docked Cinema-Wide Launch Dock */}
      <div className="relative z-10 px-8 md:px-12 pb-7">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-5 border-b border-white/12">
          {/* Editorial Italic Motorsport Title Lockup */}
          <div className="max-w-2xl">
            <div className="text-xs font-mono-num tracking-[0.22em] text-[#c8ff00] font-bold mb-1">
              UNDERGROUND STREET RACING &amp; PURSUIT
            </div>
            <h1 className="font-display italic font-extrabold text-6xl sm:text-7xl md:text-8xl leading-[0.88] tracking-tight text-white">
              MOST WANTED
              <span className="text-[#ff2e4c]">.</span>
            </h1>
            <p className="mt-3 text-sm text-[#cbd5e1] max-w-xl leading-relaxed">
              Outdrive 15 Blacklist rivals across Rockport&apos;s highways, tunnels, suspension bridges,
              and Heat 6 police chases to reclaim your BMW M3 GTR.
            </p>
            {hasProgress && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-mono-num text-[#94a3b8]">
                <span className="text-white font-semibold">
                  {career.currentTargetRank > 0
                    ? `Active Target: Blacklist #${career.currentTargetRank}`
                    : 'Blacklist #1 Conquered'}
                </span>
                <span>·</span>
                <span className="text-[#c8ff00]">${career.cash.toLocaleString()}</span>
                <span>·</span>
                <span>{career.bounty.toLocaleString()} Bounty</span>
              </div>
            )}
          </div>

          {/* Right-Docked Sleek Action Bar */}
          <div className="flex flex-wrap items-center gap-3 pointer-events-auto">
            <button
              onClick={onStartCareer}
              className="flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4661] text-white font-display italic font-extrabold text-xl tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              <span>{hasProgress ? 'Continue Career' : 'Start Career'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              onClick={onEnterFreeRoam}
              className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#0e131d]/92 hover:bg-[#171f2e] text-white border border-white/15 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-sky-400" />
              <span>Free Roam</span>
            </button>
            <button
              onClick={onOpenChallenges}
              className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#0e131d]/92 hover:bg-[#171f2e] text-white border border-white/15 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-4 h-4 text-[#c8ff00]" />
              <span>Challenges</span>
            </button>
          </div>
        </div>

        {/* Quiet Single-Line Control Reference */}
        <div className="pt-3.5 flex items-center justify-between text-xs font-mono-num text-[#94a3b8]">
          <div>
            WASD Drive · Space Drift · Shift Nitrous · X Focus · Drag / Q·E 360° Cam · C View · Tab Map · E Interact · P Pursuit
          </div>
          <div className="hidden md:block text-[#64748b]">Press Enter or Space</div>
        </div>
      </div>
    </div>
  );
}
