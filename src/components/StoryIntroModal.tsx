import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FastForward, Flame, Play, ShieldAlert, Trophy } from 'lucide-react';

interface StoryIntroModalProps {
  onComplete: () => void;
  onSkip: () => void;
}

interface StorySlide {
  chapter: string;
  headline: string;
  speaker: string;
  speakerRole: string;
  caption: string;
  subline: string;
  accent: 'amber' | 'crimson' | 'cyan' | 'emerald';
  scene: 'arrival' | 'sabotage' | 'blacklist' | 'reclaim';
}

const STORY_SLIDES: StorySlide[] = [
  {
    chapter: 'PROLOGUE · 01',
    headline: 'FRESH BLOOD IN ROCKPORT',
    speaker: 'MIA TOWNSEND',
    speakerRole: 'UNDERGROUND CONTACT',
    caption:
      'You rolled into Rockport at midnight with a custom-built silver-and-cobalt M3 GTR and zero respect for the local hierarchy. By dawn, every street crew from Rosewood to the Industrial Docks knew your exhaust note.',
    subline: 'UNDERDOG ARRIVAL · HIGHWAY 99 EXPRESSWAY',
    accent: 'cyan',
    scene: 'arrival',
  },
  {
    chapter: 'PROLOGUE · 02',
    headline: 'THE SABOTAGE AT THE LINE',
    speaker: 'CLARENCE "RAZOR" CALLAHAN',
    speakerRole: 'BLACKLIST #1 · CROWN THIEF',
    caption:
      'Razor knew he could never beat your ride clean. Before the pink-slip showdown, his crew bled your oil line dry. Three hundred meters from the finish, your engine seized—and Razor walked away with your car and the #1 throne.',
    subline: 'PINK SLIP STOLEN · ENGINE LOCKUP',
    accent: 'crimson',
    scene: 'sabotage',
  },
  {
    chapter: 'PROLOGUE · 03',
    headline: 'THE BLACKLIST SYNDICATE',
    speaker: 'MIA TOWNSEND',
    speakerRole: 'ROCKPORT INTEL',
    caption:
      'With your M3 GTR gone, you start from the bottom of an underground concrete garage. Ten elite Blacklist bosses—plus five outer-ring enforcers—lock down Downtown Overpasses, Camden Docks, and the Underground Basements.',
    subline: 'BUILD REP · EARN CASH · CRUSH MILESTONES',
    accent: 'amber',
    scene: 'blacklist',
  },
  {
    chapter: 'PROLOGUE · 04',
    headline: 'TAKE BACK YOUR CROWN',
    speaker: 'ROCKPORT STREET RADIO',
    speakerRole: 'LIVE DISPATCH',
    caption:
      'Rack up Reputation (REP), win high-stakes cash and pink-slip races, discover hidden alleyway shortcuts, and hunt down Blacklist rivals roaming their home turf. Climb from the bottom to #1 and take back what is yours.',
    subline: 'IGNITION ARMED · ROCKPORT IS YOURS',
    accent: 'emerald',
    scene: 'reclaim',
  },
];

function ComicSceneArt({ scene }: { scene: StorySlide['scene'] }) {
  if (scene === 'arrival') {
    return (
      <svg viewBox="0 0 800 320" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="skyA" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#050814" />
            <stop offset="62%" stopColor="#0c1c36" />
            <stop offset="100%" stopColor="#122742" />
          </linearGradient>
          <linearGradient id="beamA" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#00f0ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="800" height="320" fill="url(#skyA)" />
        {/* Skyline silhouettes */}
        <path
          d="M0 215 L45 215 L45 120 L88 120 L88 165 L125 165 L125 82 L178 82 L178 148 L220 148 L220 62 L276 62 L276 155 L340 155 L340 94 L392 94 L392 178 L450 178 L450 105 L515 105 L515 152 L575 152 L575 74 L635 74 L635 160 L710 160 L710 112 L765 112 L765 215 L800 215 L800 320 L0 320 Z"
          fill="#070b14"
        />
        {/* Illuminated skyscraper windows */}
        {[140, 155, 238, 255, 355, 470, 595, 610, 725].map((x, idx) => (
          <g key={x} fill={idx % 2 === 0 ? '#38bdf8' : '#f59e0b'} opacity="0.65">
            <rect x={x} y={96 + (idx % 3) * 18} width="6" height="10" />
            <rect x={x} y={120 + (idx % 3) * 18} width="6" height="10" />
            <rect x={x} y={144 + (idx % 3) * 18} width="6" height="10" />
          </g>
        ))}
        {/* Wet highway perspective */}
        <polygon points="0,320 260,210 540,210 800,320" fill="#0d131f" />
        <line x1="400" y1="210" x2="400" y2="320" stroke="#f59e0b" strokeWidth="4" strokeDasharray="16 14" />
        {/* Dramatic speed lines */}
        <line x1="40" y1="48" x2="290" y2="62" stroke="#00f0ff" strokeWidth="2" opacity="0.35" />
        <line x1="520" y1="44" x2="770" y2="58" stroke="#f59e0b" strokeWidth="2" opacity="0.3" />
        {/* Headlight beams + widebody coupe silhouette */}
        <polygon points="488,248 760,218 760,290 488,266" fill="url(#beamA)" />
        <g transform="translate(260, 212)">
          <path
            d="M15 48 L36 22 L96 14 L168 16 L216 32 L236 46 L236 62 L12 62 Z"
            fill="#d4dde8"
            stroke="#00f0ff"
            strokeWidth="2.5"
          />
          <path d="M58 24 L102 18 L156 20 L184 32 L54 32 Z" fill="#0b1324" />
          <path d="M32 38 L224 38 L216 47 L22 47 Z" fill="#1d4ed8" />
          <circle cx="62" cy="60" r="18" fill="#090d16" stroke="#94a3b8" strokeWidth="4" />
          <circle cx="188" cy="60" r="18" fill="#090d16" stroke="#94a3b8" strokeWidth="4" />
          <rect x="220" y="38" width="14" height="7" fill="#ffffff" />
          <rect x="14" y="37" width="12" height="7" fill="#ff2e4c" />
        </g>
      </svg>
    );
  }

  if (scene === 'sabotage') {
    return (
      <svg viewBox="0 0 800 320" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="redAlert" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#991b1b" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#08060a" />
          </radialGradient>
        </defs>
        <rect width="800" height="320" fill="url(#redAlert)" />
        {/* Diagonal comic fracture lines */}
        <polygon points="0,0 320,0 245,320 0,320" fill="#0c0a10" opacity="0.72" />
        <line x1="320" y1="0" x2="245" y2="320" stroke="#ff2e4c" strokeWidth="5" />
        {/* Left panel: Redline Oil Pressure Failure Gauge */}
        <g transform="translate(135, 160)">
          <circle r="74" fill="#090d16" stroke="#ff2e4c" strokeWidth="4" />
          <path d="M -52 30 A 60 60 0 1 1 52 30" fill="none" stroke="#334155" strokeWidth="10" />
          <path d="M 18 -56 A 60 60 0 0 1 52 30" fill="none" stroke="#ff2e4c" strokeWidth="11" />
          <line x1="0" y1="0" x2="48" y2="18" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
          <circle r="8" fill="#ff2e4c" />
          <text x="0" y="54" textAnchor="middle" fill="#ff2e4c" fontSize="13" fontWeight="900">
            OIL LINE CUT
          </text>
        </g>
        {/* Right panel: Smoke plume & Razor's taillights vanishing */}
        <g opacity="0.28" fill="#f8fafc">
          <circle cx="430" cy="180" r="46" />
          <circle cx="478" cy="150" r="56" />
          <circle cx="540" cy="172" r="48" />
        </g>
        <g transform="translate(465, 185)">
          <path d="M20 55 L46 20 L185 20 L215 55 L215 80 L20 80 Z" fill="#18181b" stroke="#ff2e4c" strokeWidth="2.5" />
          <rect x="34" y="45" width="46" height="12" fill="#ff2e4c" />
          <rect x="155" y="45" width="46" height="12" fill="#ff2e4c" />
          <text x="118" y="68" textAnchor="middle" fill="#fbbf24" fontSize="14" fontWeight="900">
            #1 RAZOR
          </text>
        </g>
        <text x="550" y="76" textAnchor="middle" fill="#ff2e4c" fontSize="28" fontWeight="900" fontStyle="italic">
          SABOTAGED!
        </text>
      </svg>
    );
  }

  if (scene === 'blacklist') {
    return (
      <svg viewBox="0 0 800 320" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <rect width="800" height="320" fill="#090c14" />
        {/* Tactical dossier corkboard grid */}
        {Array.from({ length: 16 }).map((_, i) => (
          <line key={`v_${i}`} x1={i * 54} y1="0" x2={i * 54} y2="320" stroke="#1e293b" strokeWidth="1" />
        ))}
        {Array.from({ length: 7 }).map((_, i) => (
          <line key={`h_${i}`} x1="0" y1={i * 52} x2="800" y2={i * 52} stroke="#1e293b" strokeWidth="1" />
        ))}
        {/* Ten slanted dossier cards ascending to #1 */}
        {[
          { rank: '#10', name: 'BARON', x: 54, y: 175, c: '#38bdf8' },
          { rank: '#08', name: 'JEWELS', x: 185, y: 155, c: '#f97316' },
          { rank: '#06', name: 'MING', x: 316, y: 132, c: '#f59e0b' },
          { rank: '#04', name: 'JV', x: 447, y: 108, c: '#a3e635' },
          { rank: '#01', name: 'RAZOR', x: 585, y: 66, c: '#ff2e4c' },
        ].map((card) => (
          <g key={card.rank} transform={`translate(${card.x}, ${card.y}) skewX(-8)`}>
            <rect width="128" height="106" fill="#0f172a" stroke={card.c} strokeWidth="2.5" />
            <rect width="128" height="24" fill={card.c} />
            <text x="10" y="17" fill="#05070c" fontSize="13" fontWeight="900">
              {card.rank} · {card.name}
            </text>
            <rect x="14" y="42" width="100" height="10" fill="#334155" />
            <rect x="14" y="60" width="76" height="8" fill="#1e293b" />
            <rect x="14" y="76" width="88" height="8" fill={card.c} opacity="0.55" />
          </g>
        ))}
        {/* Red connecting intel string */}
        <polyline
          points="118,215 249,195 380,172 511,148 648,108"
          fill="none"
          stroke="#ff2e4c"
          strokeWidth="3"
          strokeDasharray="8 6"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 800 320" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="crownGlow" cx="50%" cy="55%" r="62%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#05070c" />
        </radialGradient>
      </defs>
      <rect width="800" height="320" fill="url(#crownGlow)" />
      {/* Wet midnight highway reflections */}
      <polygon points="0,320 310,165 490,165 800,320" fill="#0c111d" />
      <line x1="400" y1="165" x2="400" y2="320" stroke="#fbbf24" strokeWidth="4" strokeDasharray="14 14" />
      {/* Twin blazing headlights facing player */}
      <ellipse cx="325" cy="212" rx="54" ry="16" fill="#00f0ff" opacity="0.5" />
      <ellipse cx="475" cy="212" rx="54" ry="16" fill="#00f0ff" opacity="0.5" />
      <rect x="300" y="206" width="50" height="12" rx="4" fill="#ffffff" />
      <rect x="450" y="206" width="50" height="12" rx="4" fill="#ffffff" />
      {/* Crown emblem above horizon */}
      <path
        d="M342 124 L356 72 L384 102 L400 62 L416 102 L444 72 L458 124 Z"
        fill="#f59e0b"
        stroke="#fef08a"
        strokeWidth="3"
      />
      <text x="400" y="152" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900" fontStyle="italic" letterSpacing="4">
        MOST WANTED #1
      </text>
    </svg>
  );
}

export const StoryIntroModal: React.FC<StoryIntroModalProps> = ({ onComplete, onSkip }) => {
  const [index, setIndex] = useState(0);
  const slide = STORY_SLIDES[index];
  const isLast = index === STORY_SLIDES.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.code === 'ArrowRight' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (index < STORY_SLIDES.length - 1) setIndex((i) => i + 1);
        else onComplete();
      } else if (e.code === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        setIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, onComplete, onSkip]);

  const accentBorder =
    slide.accent === 'crimson'
      ? 'border-[#ff2e4c]'
      : slide.accent === 'amber'
        ? 'border-amber-400'
        : slide.accent === 'emerald'
          ? 'border-emerald-400'
          : 'border-cyan-400';

  const accentText =
    slide.accent === 'crimson'
      ? 'text-[#ff2e4c]'
      : slide.accent === 'amber'
        ? 'text-amber-400'
        : slide.accent === 'emerald'
          ? 'text-emerald-400'
          : 'text-cyan-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060b]/96 p-4 sm:p-6 text-white select-none">
      {/* Subtle diagonal comic speed-stripe backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-55deg, rgba(255,255,255,0.3) 0px, rgba(255,255,255,0.3) 1px, transparent 1px, transparent 20px)',
        }}
      />

      <div className="relative z-10 w-full max-w-4xl border-2 border-zinc-800 bg-[#080c15] shadow-[0_24px_70px_rgba(0,0,0,0.92)]">
        {/* Top Comic Film Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className={`h-4 w-1.5 -skew-x-12 ${slide.accent === 'crimson' ? 'bg-[#ff2e4c]' : slide.accent === 'amber' ? 'bg-amber-400' : slide.accent === 'emerald' ? 'bg-emerald-400' : 'bg-cyan-400'}`} />
            <span className={`font-mono-num text-xs font-black uppercase tracking-[0.28em] ${accentText}`}>
              {slide.chapter}
            </span>
            <span className="hidden sm:inline text-zinc-600">|</span>
            <span className="hidden sm:inline font-mono-num text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400">
              {slide.subline}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="flex items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-zinc-300 transition-colors hover:border-amber-400 hover:text-white cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5 text-amber-400" />
            Skip Intro
          </button>
        </div>

        {/* Stylized Comic Frame Viewport */}
        <div className={`relative h-[240px] sm:h-[310px] w-full overflow-hidden border-b-4 ${accentBorder} bg-black`}>
          <ComicSceneArt scene={slide.scene} />

          {/* Angled Comic Headline Stamp */}
          <div className="absolute left-4 sm:left-6 bottom-4 -skew-x-6 border-l-4 border-white bg-black/88 px-4 py-2 shadow-xl">
            <div className="skew-x-6">
              <div className="font-display italic font-black text-2xl sm:text-4xl uppercase tracking-tight text-white leading-none">
                {slide.headline}
              </div>
            </div>
          </div>

          {/* Slide Number Badge */}
          <div className="absolute right-4 top-4 border border-white/20 bg-black/85 px-2.5 py-1 font-mono-num text-xs font-black text-zinc-200">
            0{index + 1} / 0{STORY_SLIDES.length}
          </div>
        </div>

        {/* Dramatic Speaker Subtitle & Story Copy */}
        <div className="p-5 sm:p-6">
          <div className="mb-2 flex items-center gap-2.5">
            {slide.accent === 'crimson' ? (
              <ShieldAlert className="h-4 w-4 text-[#ff2e4c]" />
            ) : slide.accent === 'emerald' ? (
              <Trophy className="h-4 w-4 text-emerald-400" />
            ) : (
              <Flame className={`h-4 w-4 ${accentText}`} />
            )}
            <span className={`text-xs font-black uppercase tracking-[0.24em] ${accentText}`}>
              {slide.speaker}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              {slide.speakerRole}
            </span>
          </div>

          <p className="text-sm sm:text-base font-medium leading-relaxed text-zinc-100">
            “{slide.caption}”
          </p>

          {/* Bottom Controls: Slide Progress Pips + Prev / Next / Launch CTA */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800/90 pt-4">
            <div className="flex items-center gap-2">
              {STORY_SLIDES.map((s, i) => (
                <button
                  key={s.chapter}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Slide ${i + 1}`}
                  className={`h-2 transition-all cursor-pointer ${
                    i === index
                      ? 'w-10 bg-amber-400'
                      : i < index
                        ? 'w-5 bg-cyan-400/70'
                        : 'w-5 bg-zinc-700 hover:bg-zinc-500'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  className="-skew-x-6 border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-zinc-200 hover:border-white cursor-pointer"
                >
                  <span className="skew-x-6 flex items-center gap-1">
                    <ChevronLeft className="h-4 w-4" />
                    Back
                  </span>
                </button>
              )}

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => setIndex((i) => i + 1)}
                  className="-skew-x-6 bg-amber-400 px-5 py-2 text-xs font-black uppercase tracking-[0.18em] text-black hover:bg-amber-300 cursor-pointer"
                >
                  <span className="skew-x-6 flex items-center gap-1.5">
                    Next Slide
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onComplete}
                  className="-skew-x-6 bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-2 text-xs font-black uppercase tracking-[0.2em] text-black shadow-[0_0_24px_rgba(245,158,11,0.45)] hover:brightness-110 cursor-pointer"
                >
                  <span className="skew-x-6 flex items-center gap-2">
                    <Play className="h-4 w-4 fill-black" />
                    Enter Underground Garage
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
