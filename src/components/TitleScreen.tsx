import { useRef, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  CloudRain,
  Compass,
  Film,
  Keyboard,
  ListMusic,
  Map as MapIcon,
  Moon,
  Music,
  RotateCcw,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BLACKLIST_RIVALS, getComputedCarStats } from '../game/data';
import { DIFFICULTY_CONFIGS, getActiveCar } from '../game/career';
import type {
  CarSpec,
  CareerState,
  DifficultyMode,
  NowPlayingTrack,
  WeatherMode,
} from '../game/types';
import { GameLogo } from './GameLogo';
import { TopStatusStrip } from './TopStatusStrip';

interface TitleScreenProps {
  career: CareerState;
  activeSpec: CarSpec;
  difficulty: DifficultyMode;
  onSetDifficulty: (mode: DifficultyMode) => void;
  weatherMode?: WeatherMode;
  onSetWeatherMode?: (mode: WeatherMode) => void;
  onContinueCareer: () => void;
  onNewCareer: () => void;
  onFreeRoam: () => void;
  onOpenGarage: () => void;
  onOpenCarLot?: () => void;
  onOpenBlacklist: () => void;
  onOpenStoryIntro: () => void;
  onWatchPromo?: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
  nowPlaying?: NowPlayingTrack | null;
  playlist?: NowPlayingTrack[];
  muted?: boolean;
  onToggleMute?: () => void;
  onSkipTrack?: () => void;
  onSelectTrack?: (id: string) => void;
  onRemoveCustomSong?: (id: string) => void;
  onUploadSong?: (file: File) => void;
  onUiHover?: () => void;
  onUiConfirm?: () => void;
}

const ITEM_HEIGHT = 56;

export function TitleScreen({
  career,
  activeSpec,
  difficulty,
  onSetDifficulty,
  weatherMode = 'auto',
  onSetWeatherMode,
  onContinueCareer,
  onNewCareer,
  onFreeRoam,
  onOpenGarage,
  onOpenCarLot,
  onOpenBlacklist,
  onOpenStoryIntro,
  onWatchPromo,
  onOpenChallenges,
  onOpenMap,
  nowPlaying = null,
  playlist = [],
  muted = false,
  onToggleMute,
  onSkipTrack,
  onSelectTrack,
  onRemoveCustomSong,
  onUploadSong,
  onUiHover,
  onUiConfirm,
}: TitleScreenProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showControls, setShowControls] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [moodFilter, setMoodFilter] = useState<'all' | 'race' | 'pursuit' | 'cruising' | 'garage'>('all');
  const songInputRef = useRef<HTMLInputElement | null>(null);
  const customSongs = playlist.filter((t) => t.isCustom);
  const builtInSongs = playlist.filter(
    (t) => !t.isCustom && (moodFilter === 'all' || t.mood === moodFilter),
  );

  const activeCar = getActiveCar(career);
  const stats = getComputedCarStats(activeSpec, activeCar.upgrades);
  const currentTarget =
    BLACKLIST_RIVALS.find((r) => r.rank === career.currentTargetRank) ?? BLACKLIST_RIVALS[0];

  const menuItems = [
    {
      id: 'career',
      label: career.started || career.storyIntroSeen ? 'CONTINUE CAREER' : 'START CAREER',
      meta:
        career.started || career.storyIntroSeen
          ? `TARGET #${String(currentTarget.rank).padStart(2, '0')} · ${currentTarget.alias.toUpperCase()}`
          : 'PROLOGUE · PINK-SLIP SHOWDOWN',
      action: () => {
        onUiConfirm?.();
        onContinueCareer();
      },
    },
    {
      id: 'blacklist',
      label: 'BLACKLIST 15',
      meta: `${career.defeatedRanks.length} / 15 DEFEATED · RIVAL DOSSIERS`,
      action: () => {
        onUiConfirm?.();
        onOpenBlacklist();
      },
    },
    {
      id: 'garage',
      label: 'SAFEHOUSE / GARAGE',
      meta: `${activeSpec.brand.toUpperCase()} ${activeSpec.name.toUpperCase()} · ${stats.topSpeed} MPH`,
      action: () => {
        onUiConfirm?.();
        onOpenGarage();
      },
    },
    {
      id: 'carlot',
      label: 'CAR LOT',
      meta: `${career.ownedCars.length} OWNED · $${career.cash.toLocaleString()} AVAILABLE`,
      action: () => {
        onUiConfirm?.();
        if (onOpenCarLot) onOpenCarLot();
        else onOpenGarage();
      },
    },
    {
      id: 'freeroam',
      label: 'FREE ROAM',
      meta: 'FAIRHAVEN CITY · SPEED TRAPS, DRIFT ZONES & PURSUITS',
      action: () => {
        onUiConfirm?.();
        onFreeRoam();
      },
    },
  ];

  const envOptions: Array<{
    id: WeatherMode;
    label: string;
    icon: typeof Sun;
  }> = [
    { id: 'day', label: 'DAY', icon: Sun },
    { id: 'night', label: 'NIGHT', icon: Moon },
    { id: 'rain', label: 'RAIN', icon: CloudRain },
    { id: 'auto', label: 'AUTO', icon: Sparkles },
  ];

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden">
      {/* Subtle Edge Vignette preserving full live-3D vehicle legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,12,14,0.86) 0%, rgba(11,12,14,0.48) 36%, rgba(11,12,14,0.06) 66%, rgba(11,12,14,0.42) 100%), linear-gradient(180deg, rgba(11,12,14,0.5) 0%, transparent 24%, transparent 74%, rgba(11,12,14,0.82) 100%)',
        }}
      />

      {/* Edge-to-Edge 48px Minimal Top Status Strip */}
      <TopStatusStrip
        alias={career.driverCallsign || 'PHANTOM'}
        currentRank={career.currentTargetRank}
        defeatedCount={career.defeatedRanks.length}
        cash={career.cash}
        heatLevel={activeCar.heatLevel || 1}
        leftSlot={<GameLogo size="sm" section="FAIRHAVEN" />}
        rightSlot={
          <div className="flex items-center h-full">
            {onSetWeatherMode && (
              <div className="hidden lg:flex items-center border-l border-white/10 pl-3 pr-2 h-full gap-0.5">
                {envOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = weatherMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onMouseEnter={() => onUiHover?.()}
                      onClick={() => {
                        onUiConfirm?.();
                        onSetWeatherMode(opt.id);
                      }}
                      className={`px-2 py-1 text-[10px] font-mono-num tracking-[0.14em] uppercase flex items-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? 'text-[#F4F5F7] bg-white/10'
                          : 'text-[#8A909E] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <Icon className={`w-3 h-3 ${active ? 'text-[#E62E2D]' : ''}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onMouseEnter={() => onUiHover?.()}
              onClick={() => {
                onUiConfirm?.();
                setShowControls(true);
              }}
              className="h-full px-3 sm:px-4 border-l border-white/10 flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CONTROLS</span>
            </button>
          </div>
        }
      />

      {/* Main Stage: Left-Aligned Editorial Navigation leaving Center-Right Open for Live 3D Car */}
      <div className="relative z-10 flex-1 flex items-center px-6 sm:px-10 lg:px-14">
        <div className="pointer-events-auto w-full max-w-[390px] flex flex-col gap-7 animate-slide-right">
          <div>
            <GameLogo size="hero" />
            <div className="mt-3 flex items-center gap-2.5 text-[11px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
              <span>ACTIVE RIDE</span>
              <span className="text-white/20">/</span>
              <span className="text-[#F4F5F7] font-semibold">
                {activeSpec.brand} {activeSpec.name}
              </span>
            </div>
          </div>

          {/* Vertical Menu with Smooth Sliding Crimson Indicator Bar */}
          <nav aria-label="Main Navigation" className="relative border-l border-white/10 pl-0">
            <div
              aria-hidden="true"
              className="absolute left-[-1px] top-0 w-[2px] bg-[#E62E2D] transition-transform duration-300"
              style={{
                height: `${ITEM_HEIGHT}px`,
                transform: `translate3d(0, ${activeIndex * ITEM_HEIGHT}px, 0)`,
                transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />

            {menuItems.map((item, idx) => {
              const isSelected = activeIndex === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => {
                    if (activeIndex !== idx) {
                      setActiveIndex(idx);
                      onUiHover?.();
                    }
                  }}
                  onFocus={() => setActiveIndex(idx)}
                  onClick={item.action}
                  style={{ height: `${ITEM_HEIGHT}px` }}
                  className={`group w-full flex items-center justify-between pl-5 pr-4 text-left border-b border-white/[0.06] transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F1115]/75 backdrop-blur-md text-[#F4F5F7]'
                      : 'text-[#8A909E] hover:text-[#F4F5F7]'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.08em] leading-none transition-transform duration-200 ${
                        isSelected ? 'translate-x-1 text-[#F4F5F7]' : 'text-[#F4F5F7]/75'
                      }`}
                    >
                      {item.label}
                    </div>
                    <div className="mt-1 font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#8A909E] truncate">
                      {item.meta}
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 transition-all duration-200 ${
                      isSelected
                        ? 'text-[#E62E2D] translate-x-0.5 opacity-100'
                        : 'text-white/25 opacity-60'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Difficulty Mode Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono-num text-[9px] uppercase tracking-[0.2em] text-[#8A909E]">
              <span>DRIVING DIFFICULTY</span>
              <span className="text-[#F59E0B]">
                PAYOUT {DIFFICULTY_CONFIGS[difficulty].rewardMult.toFixed(2)}×
              </span>
            </div>
            <div className="grid grid-cols-3 border border-white/10 bg-[#0B0C0E]/75 backdrop-blur-md">
              {(['cruiser', 'pro', 'hardcore'] as DifficultyMode[]).map((mode) => {
                const cfg = DIFFICULTY_CONFIGS[mode];
                const active = difficulty === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onMouseEnter={() => onUiHover?.()}
                    onClick={() => {
                      onUiConfirm?.();
                      onSetDifficulty(mode);
                    }}
                    title={cfg.tagline}
                    className={`py-2 px-2 text-center transition-colors border-r last:border-r-0 border-white/10 cursor-pointer ${
                      active
                        ? 'bg-[#E62E2D] text-[#F4F5F7]'
                        : 'text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="font-display font-bold text-xs uppercase tracking-[0.1em] leading-none">
                      {cfg.shortLabel}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#8A909E] leading-snug">
              {DIFFICULTY_CONFIGS[difficulty].tagline}
            </p>
          </div>

          {/* Discreet Secondary Utility Strip */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E]">
            {onWatchPromo && (
              <>
                <button
                  type="button"
                  onMouseEnter={() => onUiHover?.()}
                  onClick={() => {
                    onUiConfirm?.();
                    onWatchPromo();
                  }}
                  className="inline-flex items-center gap-1.5 text-[#F4F5F7] hover:text-[#E62E2D] transition-colors cursor-pointer"
                >
                  <Film className="w-3 h-3 text-[#E62E2D]" />
                  <span>PROMO</span>
                </button>
                <span className="text-white/15">|</span>
              </>
            )}
            <button
              type="button"
              onMouseEnter={() => onUiHover?.()}
              onClick={() => {
                onUiConfirm?.();
                onOpenStoryIntro();
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3 h-3 text-[#F59E0B]" />
              <span>PROLOGUE</span>
            </button>
            <span className="text-white/15">|</span>
            <button
              type="button"
              onMouseEnter={() => onUiHover?.()}
              onClick={() => {
                onUiConfirm?.();
                onOpenChallenges();
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              <Compass className="w-3 h-3 text-[#8A909E]" />
              <span>CHALLENGES</span>
            </button>
            <span className="text-white/15">|</span>
            <button
              type="button"
              onMouseEnter={() => onUiHover?.()}
              onClick={() => {
                onUiConfirm?.();
                onOpenMap();
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              <MapIcon className="w-3 h-3 text-[#8A909E]" />
              <span>CITY MAP</span>
            </button>
            {career.started && (
              <>
                <span className="text-white/15">|</span>
                <button
                  type="button"
                  onMouseEnter={() => onUiHover?.()}
                  onClick={() => {
                    onUiConfirm?.();
                    onNewCareer();
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-[#E62E2D] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>RESET</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Telemetry & Soundtrack Control Anchor Bar */}
      <footer className="relative z-10 px-6 sm:px-10 lg:px-14 pb-5 flex flex-wrap items-end justify-between gap-3 pointer-events-none">
        <div className="hidden xl:flex items-center gap-5 text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
          <span>
            BOUNTY <strong className="text-[#F4F5F7]">{career.bounty.toLocaleString()}</strong>
          </span>
          <span className="text-white/15">/</span>
          <span>
            REP <strong className="text-[#F59E0B]">{(career.rep ?? 0).toLocaleString()}</strong>
          </span>
          <span className="text-white/15">/</span>
          <span>
            NEXT TARGET{' '}
            <strong className="text-[#E62E2D]">
              #{String(currentTarget.rank).padStart(2, '0')} {currentTarget.name.toUpperCase()}
            </strong>
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2.5 pointer-events-auto">
          {/* Lobby Soundtrack + Track Picker + Custom Song Uploader */}
          {(nowPlaying || onUploadSong) && (
            <div className="relative">
              {showPlaylist && (
                <div className="absolute right-0 bottom-full mb-2.5 w-[330px] sm:w-[376px] glass-panel-dense corner-brackets chamfer-6 overflow-hidden shadow-2xl animate-slide-up">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                    <div>
                      <div className="font-mono-num text-[9px] uppercase tracking-[0.22em] text-[#F59E0B]">
                        FAIRHAVEN AUDIO DECK · {playlist.length} TRACKS
                      </div>
                      <div className="font-display font-bold text-lg uppercase tracking-[0.06em] text-[#F4F5F7] leading-tight">
                        SOUNDTRACK &amp; CUSTOM SONGS
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPlaylist(false)}
                      className="p-1.5 border border-white/10 hover:border-white/30 text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer"
                      aria-label="Close Soundtrack Picker"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Custom Uploaded Songs (Persisted Locally in Browser) */}
                  <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.02]">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono-num text-[9px] uppercase tracking-[0.2em] text-[#F59E0B]">
                        YOUR UPLOADED SONGS ({customSongs.length})
                      </span>
                      {onUploadSong && (
                        <button
                          type="button"
                          onClick={() => songInputRef.current?.click()}
                          className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-[#E62E2D] hover:text-[#F4F5F7] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>UPLOAD MP3 / WAV</span>
                        </button>
                      )}
                    </div>
                    {customSongs.length === 0 ? (
                      <p className="text-[11px] text-[#8A909E] leading-snug">
                        Upload your own MP3, WAV, OGG, or M4A track. Uploaded songs stay saved automatically across reloads.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {customSongs.map((track) => {
                          const active = nowPlaying?.id === track.id;
                          return (
                            <div
                              key={track.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border transition-colors ${
                                active
                                  ? 'bg-[#E62E2D]/18 border-[#E62E2D]/60 text-[#F4F5F7]'
                                  : 'bg-white/[0.03] border-white/10 text-[#F4F5F7]/85 hover:border-white/25'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onUiConfirm?.();
                                  onSelectTrack?.(track.id);
                                }}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div className="text-[11px] font-bold truncate leading-tight">
                                  {track.title}
                                </div>
                                <div className="font-mono-num text-[9px] uppercase tracking-[0.14em] text-[#F59E0B]">
                                  SAVED CUSTOM · {track.durationLabel}
                                </div>
                              </button>
                              {onRemoveCustomSong && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveCustomSong(track.id)}
                                  title="Remove custom song"
                                  className="p-1 text-[#8A909E] hover:text-[#E62E2D] transition-colors cursor-pointer shrink-0"
                                  aria-label={`Remove ${track.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Built-In 28-Track Fairhaven Soundtrack Filter & List */}
                  <div className="px-4 pt-2.5 pb-1.5 flex items-center gap-1 border-b border-white/10">
                    {(['all', 'race', 'pursuit', 'cruising', 'garage'] as const).map((m) => {
                      const active = moodFilter === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMoodFilter(m)}
                          className={`px-2 py-1 font-mono-num text-[9px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#E62E2D] text-[#F4F5F7] font-bold'
                              : 'text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.05]'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.06]">
                    {builtInSongs.map((track) => {
                      const active = nowPlaying?.id === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => {
                            onUiConfirm?.();
                            onSelectTrack?.(track.id);
                          }}
                          className={`w-full px-4 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#E62E2D]/16 text-[#F4F5F7]'
                              : 'hover:bg-white/[0.04] text-[#F4F5F7]/85'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold truncate leading-tight flex items-center gap-1.5">
                              {active && <span className="text-[#E62E2D] font-mono-num">▶</span>}
                              <span className="truncate">{track.title}</span>
                            </div>
                            <div className="font-mono-num text-[9px] uppercase tracking-[0.12em] text-[#8A909E] truncate">
                              {track.artist} · {track.mood} · {track.bpm} BPM
                            </div>
                          </div>
                          <span className="font-mono-num text-[10px] text-[#8A909E] shrink-0">
                            {track.durationLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="glass-panel chamfer-4 px-3 py-1.5 flex items-center gap-2 text-[10px] font-mono-num">
                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    setShowPlaylist((prev) => !prev);
                  }}
                  title="Open Soundtrack & Custom Songs List"
                  className="flex items-center gap-2.5 min-w-0 max-w-[180px] sm:max-w-[220px] text-left hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Music className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#F4F5F7] truncate leading-tight">
                      {nowPlaying ? nowPlaying.title : 'Nine Thou (Fairhaven Mix)'}
                    </div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-[#8A909E] truncate">
                      {nowPlaying ? nowPlaying.artist : 'Styles of Beyond'}
                    </div>
                  </div>
                </button>
                {onSelectTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      setShowPlaylist((prev) => !prev);
                    }}
                    title="Browse Soundtrack & Custom Songs"
                    className={`px-2 py-1 border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                      showPlaylist
                        ? 'border-[#F59E0B] text-[#F59E0B] bg-[#F59E0B]/10'
                        : 'border-white/12 hover:border-[#F59E0B] text-[#F4F5F7] hover:text-[#F59E0B]'
                    }`}
                  >
                    <ListMusic className="w-3 h-3" />
                    <span>TRACKS</span>
                  </button>
                )}
                {onSkipTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiConfirm?.();
                      onSkipTrack();
                    }}
                    title="Skip Track (N)"
                    className="px-2 py-1 border border-white/12 hover:border-[#F59E0B] text-[#F4F5F7] hover:text-[#F59E0B] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1"
                  >
                    <SkipForward className="w-3 h-3" />
                    <span>NEXT</span>
                  </button>
                )}
                {onToggleMute && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMute();
                    }}
                    title={muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
                    className="p-1.5 border border-white/12 hover:border-white/30 text-[#F4F5F7] transition-colors cursor-pointer"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#E62E2D]" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#F4F5F7]" />
                    )}
                  </button>
                )}
                {onUploadSong && (
                  <>
                    <input
                      ref={songInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          onUploadSong(file);
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => songInputRef.current?.click()}
                      title="Upload your own MP3, WAV, OGG, or M4A song"
                      className="px-2.5 py-1 bg-[#E62E2D]/90 hover:bg-[#E62E2D] text-[#F4F5F7] font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" />
                      <span>ADD SONG</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="glass-panel chamfer-4 px-3.5 py-2 flex items-center gap-4 text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#8A909E] pointer-events-none">
            <span>
              {activeSpec.brand} {activeSpec.name}
            </span>
            <span className="text-white/15">|</span>
            <span className="text-[#F4F5F7] font-semibold">{stats.topSpeed} MPH</span>
            <span className="text-white/15">|</span>
            <span>HANDLING {stats.handling}</span>
          </div>
        </div>
      </footer>

      {/* Controls & Map Legend Smoked-Glass Modal */}
      {showControls && (
        <div className="fixed inset-0 z-50 pointer-events-auto bg-[#0B0C0E]/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-2xl glass-panel-dense corner-brackets chamfer-6 overflow-hidden animate-slide-up">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div>
                <div className="text-[10px] font-mono-num uppercase tracking-[0.22em] text-[#E62E2D]">
                  DRIVER BRIEFING
                </div>
                <h2 className="font-display font-bold text-2xl uppercase tracking-[0.06em] text-[#F4F5F7]">
                  CONTROLS &amp; TACTICAL KEYBINDS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowControls(false)}
                className="p-2 text-[#8A909E] hover:text-[#F4F5F7] border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
                aria-label="Close Controls"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2.5">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[#8A909E] pb-1.5 border-b border-white/10">
                  DRIVING TELEMETRY
                </div>
                {[
                  ['W / S / A / D', 'Throttle · Brake · Steer'],
                  ['SPACE', 'Handbrake Drift'],
                  ['SHIFT', 'Nitrous (N2O) Injection'],
                  ['X / CTRL', 'Speedbreaker Slow-Mo'],
                  ['Q / E', '360° Orbit · Drag Shift Down / Up'],
                  ['R', 'Reset Vehicle to Road'],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <span className="font-mono-num text-[11px] font-bold text-[#F4F5F7] px-2 py-0.5 bg-white/[0.06] border border-white/10 whitespace-nowrap">
                      {key}
                    </span>
                    <span className="text-[#8A909E] text-right">{desc}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[#8A909E] pb-1.5 border-b border-white/10">
                  NAVIGATION &amp; AUDIO
                </div>
                {[
                  ['C', 'Cycle Camera (Chase · Hood · 360°)'],
                  ['TAB', 'Open Fairhaven City Map'],
                  ['B', 'Open Blacklist 15 Dossier'],
                  ['N / M', 'Skip Song · Mute / Unmute Audio'],
                  ['T / P', 'Cycle Weather · Trigger Pursuit'],
                  ['ESC', 'Pause / Menu'],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <span className="font-mono-num text-[11px] font-bold text-[#F4F5F7] px-2 py-0.5 bg-white/[0.06] border border-white/10 whitespace-nowrap">
                      {key}
                    </span>
                    <span className="text-[#8A909E] text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setShowControls(false)}
                className="px-5 py-2 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.12em] chamfer-4 transition-colors cursor-pointer"
              >
                ACKNOWLEDGE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
