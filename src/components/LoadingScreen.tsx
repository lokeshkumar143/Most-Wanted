import { useEffect, useRef, useState } from 'react';
import { GameEmblem } from './GameLogo';

export interface LoadingScreenProps {
  onComplete: () => void;
  onUnlockAudio?: () => void;
}

const LOAD_STAGES = [
  'INITIALIZING FAIRHAVEN SHOWROOM',
  'STREAMING FAIRHAVEN CITY DISTRICTS',
  'CALIBRATING CHASSIS & TELEMETRY',
  'ARMING BLACKLIST 15 DOSSIERS',
  'IGNITION READY',
];

const PRO_TIPS: Array<{ tag: string; text: string }> = [
  {
    tag: 'PURSUIT TACTIC',
    text: 'Drive through highlighted Pursuit Breakers — water towers, fuel stations, and scaffolding — to disable trailing cruisers.',
  },
  {
    tag: 'SPEEDBREAKER',
    text: 'Tap [X] to engage brief slow-motion focus and thread tight roadblock gaps or late-apex hairpins.',
  },
  {
    tag: 'NITROUS MANAGEMENT',
    text: 'Near-misses, slipstreaming, and clean drifts refill your N2O cylinder between straights.',
  },
  {
    tag: 'SOUNDTRACK & CUSTOM SONGS',
    text: 'Press [N] to skip tracks, [M] to mute, or use Add Song in the Lobby & Pause menu to play your own MP3 / WAV track.',
  },
  {
    tag: 'BLACKLIST STAKES',
    text: 'Clear Race Wins, Pursuit Milestones, and Bounty targets to unlock each Blacklist pink-slip showdown.',
  },
];

const RPM_SEGMENTS = 36;

export function LoadingScreen({ onComplete, onUnlockAudio }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [fading, setFading] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onUnlockAudioRef = useRef(onUnlockAudio);
  onUnlockAudioRef.current = onUnlockAudio;

  useEffect(() => {
    const start = performance.now();
    const durationMs = 2400;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    const handleGesture = () => onUnlockAudioRef.current?.();
    window.addEventListener('pointerdown', handleGesture, { once: true });
    window.addEventListener('keydown', handleGesture, { once: true });

    raf = requestAnimationFrame(tick);
    const tFade = window.setTimeout(() => setFading(true), durationMs + 180);
    const tDone = window.setTimeout(() => onCompleteRef.current(), durationMs + 580);
    const tTip = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % PRO_TIPS.length);
    }, 3200);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
      window.clearInterval(tTip);
    };
  }, []);

  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  const litSegments = Math.round((pct / 100) * RPM_SEGMENTS);
  const stageIdx = Math.min(LOAD_STAGES.length - 1, Math.floor((pct / 100) * LOAD_STAGES.length));
  const activeTip = PRO_TIPS[tipIndex];

  return (
    <div
      onClick={() => onUnlockAudio?.()}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#0B0C0E] text-[#F4F5F7] transition-opacity duration-400 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Architectural Asphalt Grid + Crimson Horizon Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-80"
        style={{
          background:
            'radial-gradient(65% 100% at 50% 100%, rgba(230, 46, 45, 0.14) 0%, rgba(11, 12, 14, 0) 70%)',
        }}
      />

      {/* Top Hairline Bar */}
      <header className="relative z-10 h-12 px-6 sm:px-10 border-b border-white/10 flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.22em] text-[#8A909E]">
        <span>REDLINE FAIRHAVEN · BLACKLIST 15 EDITION</span>
        <span className="text-[#F4F5F7]">{pct < 100 ? 'LOADING' : 'READY'}</span>
      </header>

      {/* Center Typographic Identity + Street-Racing Safety Warning */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center animate-slide-up">
        <div className="mb-5">
          <GameEmblem size={68} />
        </div>
        <div className="text-[11px] font-mono-num uppercase tracking-[0.32em] text-[#E62E2D] mb-2">
          BLACKLIST 15 · STREET RACING
        </div>
        <h1 className="font-display font-bold text-6xl sm:text-7xl md:text-8xl leading-[0.86] tracking-[0.06em] uppercase text-[#F4F5F7]">
          REDLINE
          <span className="block sm:inline sm:ml-4 text-[#E62E2D]">FAIRHAVEN</span>
        </h1>
        <p className="mt-4 max-w-md text-xs sm:text-sm text-[#8A909E] leading-relaxed">
          Open-world street racing, Speed Traps, Drift Zones, and high-stakes Heat 6 pursuits across
          Fairhaven City.
        </p>

        {/* Official Street-Racing Safety Disclaimer & Advisory Warning */}
        <div className="mt-8 max-w-xl w-full border border-white/12 bg-[#111318]/90 px-5 py-3.5 text-left">
          <div className="flex items-center justify-between gap-3 mb-1.5 font-mono-num text-[10px] uppercase tracking-[0.2em]">
            <span className="font-bold text-[#F59E0B]">SAFETY WARNING · FICTIONAL RACING</span>
            <span className="text-[#8A909E]">DRIVE RESPONSIBLY</span>
          </div>
          <p className="text-[11px] sm:text-xs text-[#CBD5E1] leading-relaxed">
            All high-speed street racing, drifts, and police pursuit maneuvers depicted in Redline:
            Fairhaven are fictional and take place strictly inside a virtual game world. Always wear
            your seatbelt, obey traffic laws, and drive safely on real roads.
          </p>
        </div>
      </main>

      {/* Bottom Telemetry Progress & Tip Strip */}
      <footer className="relative z-10 px-6 sm:px-10 pb-8 pt-6 border-t border-white/10 bg-[#0B0C0E]/85">
        <div className="max-w-5xl mx-auto space-y-5">
          <div>
            <div className="flex items-baseline justify-between gap-4 mb-2 font-mono-num">
              <span className="text-[11px] uppercase tracking-[0.18em] text-[#8A909E] truncate">
                {LOAD_STAGES[stageIdx]}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-[#F4F5F7] shrink-0">
                {String(pct).padStart(2, '0')}
                <span className="text-xs text-[#8A909E] ml-0.5">%</span>
              </span>
            </div>
            <div className="flex items-center gap-[3px]">
              {Array.from({ length: RPM_SEGMENTS }).map((_, i) => {
                const active = i < litSegments;
                const isRedline = i >= RPM_SEGMENTS - 7;
                const isAmber = i >= RPM_SEGMENTS - 13 && i < RPM_SEGMENTS - 7;
                const barColor = !active
                  ? 'bg-white/10'
                  : isRedline
                    ? 'bg-[#E62E2D]'
                    : isAmber
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#F4F5F7]';
                return (
                  <div
                    key={i}
                    className={`h-2 flex-1 transition-colors duration-150 ${barColor}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs">
            <div className="flex items-baseline gap-3 min-w-0">
              <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B] shrink-0">
                {activeTip.tag}
              </span>
              <span className="text-[#8A909E] leading-relaxed">{activeTip.text}</span>
            </div>
            <span className="font-mono-num text-[10px] tracking-[0.18em] text-[#8A909E] shrink-0">
              0{tipIndex + 1} / 0{PRO_TIPS.length}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
