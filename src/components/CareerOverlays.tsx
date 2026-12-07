import { useEffect, useRef, useState } from 'react';
import { Award, Check, MapPin, Navigation, PhoneCall, ShieldAlert, Trophy } from 'lucide-react';
import { CAST_PORTRAITS } from '../game/castPortraits';
import { CAR_SPECS } from '../game/data';
import type {
  BlacklistRival,
  PursuitEndResult,
  RaceFinishResult,
  RewardMarkerOption,
  StoryBeat,
} from '../game/types';
import { BrandLogo } from './BrandLogo';
import { GameLogo } from './GameLogo';

export function StoryBeatModal({
  beat,
  onContinue,
  onSkipToFreeRoam,
  secondaryCta,
}: {
  beat: StoryBeat;
  onContinue: () => void;
  onSkipToFreeRoam?: () => void;
  secondaryCta?: { label: string; onClick: () => void };
}) {
  const isPinkSlipLost = beat.id === 'ch2_betrayal';
  const isSafehouseUnlock = beat.id === 'ch4_climb';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0a0d14] border border-white/14 p-7 shadow-2xl">
        <div className="text-[11px] font-mono-num font-semibold text-[#ff2e4c] uppercase tracking-widest">
          {beat.chapterLabel}
        </div>
        <h2 className="font-display italic font-extrabold text-3xl md:text-4xl text-white uppercase tracking-tight mt-1">
          {beat.title}
        </h2>

        {isPinkSlipLost && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-num">
            <div className="border border-[#ff2e4c]/55 bg-[#1b080e] p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#ff2e4c]">
                PINK-SLIP TRANSFERRED
              </div>
              <div className="mt-1 font-display italic font-black text-lg text-white uppercase">
                BMW M3 GTR → RAZOR (#1)
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                Claimed under pink-slip rules after engine seizure
              </div>
            </div>
            <div className="border border-amber-400/45 bg-amber-950/25 p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                YOUR CURRENT STATUS
              </div>
              <div className="mt-1 font-display italic font-black text-lg text-white uppercase">
                0 CARS · $25,000 CASH
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                Stranded in Rockport — buy a starter ride to fight back
              </div>
            </div>
          </div>
        )}

        {isSafehouseUnlock && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
            {[
              { label: 'TUNING BAY', detail: 'Engine, Turbo, N2O' },
              { label: 'PAINT & VISUALS', detail: 'Rims, Kits, Underglow' },
              { label: 'CAR STORAGE', detail: 'Build Your Fleet' },
              { label: 'WORLD GPS', detail: 'Races & Blacklist' },
            ].map((item) => (
              <div
                key={item.label}
                className="border border-cyan-500/35 bg-cyan-950/20 px-3 py-2.5"
              >
                <div className="text-[10px] font-black text-cyan-300">{item.label}</div>
                <div className="mt-0.5 text-[10px] text-zinc-300">{item.detail}</div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 p-4 rounded-xl bg-[#0f141f] border border-white/10">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-display italic font-bold text-sm text-[#38bdf8] uppercase">
              {beat.speaker}
            </span>
            <span className="text-slate-400 font-mono-num text-[11px]">{beat.role}</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">{beat.message}</p>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {onSkipToFreeRoam && (
            <button
              onClick={onSkipToFreeRoam}
              className="px-4 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-300 hover:text-white text-xs font-display italic font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
            >
              Skip to Free Roam
            </button>
          )}
          {secondaryCta && (
            <button
              onClick={secondaryCta.onClick}
              className="px-4 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-cyan-400/45 text-cyan-200 hover:text-white text-xs font-display italic font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
            >
              {secondaryCta.label}
            </button>
          )}
          <button
            onClick={onContinue}
            className="px-6 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
          >
            {beat.ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StarterCarPickerModal({
  cash,
  onPick,
  onPreviewSpec,
  onIgnitionRev,
  onSkipIntro,
}: {
  cash: number;
  onPick: (specId: string) => void;
  onPreviewSpec?: (specId: string) => void;
  onIgnitionRev?: (specId: string) => void;
  onSkipIntro?: () => void;
}) {
  const starters = CAR_SPECS.filter((c) => c.unlockRank === 16);
  const [selectedId, setSelectedId] = useState<string>(starters[0]?.id ?? 'golf_gti');
  const [purchasingCarId, setPurchasingCarId] = useState<string | null>(null);
  const [boardingPhase, setBoardingPhase] = useState<'ignition' | 'garage_map'>('ignition');
  const selectedCar = starters.find((c) => c.id === selectedId) ?? starters[0];
  const purchasingCar = starters.find((c) => c.id === purchasingCarId) ?? null;
  const remainingAfter = Math.max(0, cash - (selectedCar?.price ?? 0));

  const mapTimerRef = useRef<number | null>(null);
  const boardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (mapTimerRef.current !== null) window.clearTimeout(mapTimerRef.current);
      if (boardTimerRef.current !== null) window.clearTimeout(boardTimerRef.current);
    };
  }, []);

  const handleSelect = (id: string) => {
    if (purchasingCarId) return;
    setSelectedId(id);
    onPreviewSpec?.(id);
  };

  const finishBoardingNow = (id: string) => {
    if (mapTimerRef.current !== null) {
      window.clearTimeout(mapTimerRef.current);
      mapTimerRef.current = null;
    }
    if (boardTimerRef.current !== null) {
      window.clearTimeout(boardTimerRef.current);
      boardTimerRef.current = null;
    }
    onPick(id);
  };

  const handleConfirmBuy = (id: string) => {
    if (purchasingCarId) return;
    setSelectedId(id);
    setPurchasingCarId(id);
    setBoardingPhase('ignition');
    onPreviewSpec?.(id);
    onIgnitionRev?.(id);
    mapTimerRef.current = window.setTimeout(() => {
      mapTimerRef.current = null;
      setBoardingPhase('garage_map');
    }, 2600);
    boardTimerRef.current = window.setTimeout(() => {
      boardTimerRef.current = null;
      onPick(id);
    }, 5600);
  };

  if (purchasingCar) {
    return (
      <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-5 sm:p-8 select-none">
        <div className="pointer-events-auto flex items-center justify-between gap-3 border-b border-amber-400/40 bg-black/92 px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="-skew-x-12 bg-[#D2372A] px-2.5 py-0.5 font-mono-num text-[11px] font-black uppercase text-white shrink-0">
              <span className="skew-x-12 inline-block">
                {boardingPhase === 'ignition' ? 'KEYS & TITLE' : 'GARAGE MAP CHECK'}
              </span>
            </span>
            <span className="font-display italic font-black text-lg sm:text-2xl uppercase tracking-wider text-white truncate">
              {boardingPhase === 'ignition'
                ? `${purchasingCar.brand} ${purchasingCar.name} — STARTING ENGINE IN SAFEHOUSE`
                : `ROCKPORT DISTRICT MAP — LOCKING FIRST TARGET ZONE`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => finishBoardingNow(purchasingCar.id)}
            className="border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 font-mono-num text-[11px] font-bold uppercase tracking-wider text-zinc-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
          >
            {boardingPhase === 'garage_map' ? 'Open Blacklist 15' : 'Skip Cutscene'}
          </button>
        </div>

        {boardingPhase === 'garage_map' ? (
          <div className="pointer-events-auto mx-auto mb-2 w-full max-w-4xl border border-amber-400/55 bg-[#090d14]/96 p-5 shadow-2xl">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Tactical Garage Wall Map Preview */}
              <div className="md:col-span-7 border border-zinc-800 bg-[#0d131d] p-3">
                <div className="flex items-center justify-between text-[10px] font-mono-num font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  <span className="flex items-center gap-1.5 text-amber-400">
                    <Navigation className="h-3 w-3" />
                    <span>SAFEHOUSE GARAGE MAP · ROCKPORT</span>
                  </span>
                  <span>GPS LINKED</span>
                </div>
                <svg viewBox="0 0 360 150" className="w-full h-36 bg-[#070b12] border border-zinc-800/80">
                  {/* Highway loop & district roads */}
                  <path
                    d="M 30 115 Q 95 25 185 45 T 330 70"
                    fill="none"
                    stroke="#334155"
                    strokeWidth="4"
                  />
                  <path
                    d="M 55 130 L 145 95 L 255 110 L 325 125"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="3"
                  />
                  <path
                    d="M 145 95 L 185 45 L 235 28"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeDasharray="5 4"
                  />
                  {/* Safehouse Pin */}
                  <circle cx="145" cy="95" r="6" fill="#38bdf8" />
                  <text x="155" y="99" fill="#e2e8f0" fontSize="9" fontFamily="monospace" fontWeight="bold">
                    SAFEHOUSE (YOU)
                  </text>
                  {/* Rival #15 Target Pin */}
                  <circle cx="235" cy="28" r="6.5" fill="#D2372A" />
                  <text x="246" y="31" fill="#fca5a5" fontSize="9" fontFamily="monospace" fontWeight="bold">
                    #15 SONNY · ROSEWOOD
                  </text>
                  {/* Camden Docks */}
                  <circle cx="55" cy="128" r="4.5" fill="#64748b" />
                  <text x="64" y="132" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                    CAMDEN DOCKS
                  </text>
                </svg>
              </div>

              {/* Mia Briefing Before Opening Blacklist 15 Tablet */}
              <div className="md:col-span-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
                    <img
                      src={CAST_PORTRAITS.mia}
                      alt="Mia Townsend"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-400">
                      Mia Townsend · Route Check
                    </div>
                    <div className="font-display italic font-black text-lg uppercase text-white">
                      {purchasingCar.brand} {purchasingCar.name} Ready
                    </div>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                  &ldquo;You&apos;re in the seat, engine&apos;s clean, and your Safehouse is wired into the street map. Now let me open my tablet and walk you through all 15 drivers on Rockport&apos;s Blacklist.&rdquo;
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="flex items-center gap-1 font-mono-num text-[10px] text-zinc-400 uppercase">
                    <MapPin className="h-3 w-3 text-[#D2372A]" />
                    <span>Loading Blacklist 15 Dossiers…</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => finishBoardingNow(purchasingCar.id)}
                    className="bg-[#D2372A] px-4 py-1.5 font-mono-num text-[11px] font-black uppercase tracking-wider text-white hover:bg-[#e54436] cursor-pointer"
                  >
                    View Board Now
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto mb-2 w-full max-w-3xl border border-amber-400/50 bg-[#080c15]/95 px-6 py-4 text-center shadow-2xl">
            <div className="text-[11px] font-mono-num font-bold uppercase tracking-[0.22em] text-amber-400">
              STEPPING INTO DRIVER SEAT · ENGINE STARTED · CHECKING GARAGE MAP
            </div>
            <p className="mt-1.5 font-display italic font-bold text-base sm:text-xl text-white">
              &ldquo;Solid buy—title&apos;s clean and it fits right under your $25,000 stash. Fire it up and check the garage map before we roll out.&rdquo;
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-4 sm:p-6">
      {/* Subtle scrims so the 3D spotlight turntable car shines clearly in the upper/center viewport */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-32 -z-10"
        style={{ background: 'linear-gradient(to bottom, rgba(6,8,14,0.90), rgba(6,8,14,0))' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[58vh] -z-10"
        style={{ background: 'linear-gradient(to top, rgba(6,8,14,0.98) 44%, rgba(6,8,14,0.74) 80%, rgba(6,8,14,0))' }}
      />

      {/* Top Discreet Safehouse & Local Car-Lot Header */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 border border-white/14 bg-[#090d16]/94 px-5 py-3.5">
        <div className="min-w-0">
          <div className="text-[11px] font-mono-num font-bold uppercase tracking-[0.2em] text-[#D2372A]">
            Act 3 · Safehouse Setup &amp; Local Car-Lot Purchase
          </div>
          <h2 className="font-display italic font-extrabold text-2xl sm:text-3xl text-white uppercase tracking-tight leading-none mt-0.5">
            Buy Your Starter Street Car
          </h2>
        </div>
        <div className="flex items-center gap-4 font-mono-num text-xs">
          <div className="text-right">
            <div className="text-[10px] text-zinc-400 uppercase">CASH ON HAND</div>
            <div className="text-base font-black text-[#c8ff00]">${cash.toLocaleString()}</div>
          </div>
          <div className="h-7 w-px bg-zinc-700" />
          <div className="text-right">
            <div className="text-[10px] text-zinc-400 uppercase">AFTER BUY</div>
            <div className="text-base font-black text-sky-300">${remainingAfter.toLocaleString()}</div>
          </div>
          {onSkipIntro && (
            <button
              type="button"
              onClick={onSkipIntro}
              className="border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap"
            >
              Skip Cutscene
            </button>
          )}
        </div>
      </div>

      {/* Bottom Dock: Mia's Car-Lot Contact Briefing + 3 Realistic Starter Cars */}
      <div className="pointer-events-auto mx-auto w-full max-w-5xl border border-white/14 bg-[#080c15]/95 p-5 shadow-2xl">
        <div className="mb-4 flex flex-wrap items-center gap-3.5 border border-zinc-800 bg-[#0d121c] px-4 py-2.5">
          <div className="h-12 w-12 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-900">
            <img
              src={CAST_PORTRAITS.mia}
              alt="Mia Townsend"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[10px] font-mono-num font-bold uppercase tracking-wider">
              <PhoneCall className="h-3 w-3 text-amber-400" />
              <span className="text-amber-400">Mia Townsend · Local Car-Lot Contact</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400">3 Entry-Level Cars Available</span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-zinc-200">
              &ldquo;My friend at the Rosewood lot brought over three clean street cars under ${cash.toLocaleString()}. Pick the chassis that fits your driving style—once you start it up, we&apos;ll check the garage map and pull up the Blacklist.&rdquo;
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {starters.map((car, idx) => {
            const isSelected = car.id === selectedCar?.id;
            const canAfford = cash >= car.price;
            const kmh = Math.round(car.baseTopSpeed * 1.609);
            return (
              <div
                key={car.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelect(car.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(car.id);
                  }
                }}
                className={`p-4 rounded-xl border flex flex-col justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#121928] border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                    : 'bg-[#0c111b] border-white/12 hover:border-white/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#141b29] border border-white/12 flex items-center justify-center p-1 shrink-0">
                        <BrandLogo brand={car.brand} size={24} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num text-slate-400 uppercase truncate">
                          BAY 0{idx + 1} · {car.brand}
                        </div>
                        <div className="font-display italic font-extrabold text-xl text-white uppercase leading-none mt-0.5 truncate">
                          {car.name}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-black text-[#c8ff00] shrink-0">
                      ${car.price.toLocaleString()}
                    </span>
                  </div>

                  <div className="mt-3.5 space-y-2 text-[11px] font-mono-num text-slate-300">
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span className="text-slate-400">TOP SPEED</span>
                        <span className="text-white font-semibold">{kmh} KM/H</span>
                      </div>
                      <div className="h-1 w-full bg-zinc-800">
                        <div className="h-full bg-cyan-400" style={{ width: `${Math.min(100, (kmh / 300) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span className="text-slate-400">ACCELERATION</span>
                        <span className="text-white font-semibold">{car.baseAccel}/100</span>
                      </div>
                      <div className="h-1 w-full bg-zinc-800">
                        <div className="h-full bg-amber-400" style={{ width: `${car.baseAccel}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span className="text-slate-400">HANDLING</span>
                        <span className="text-[#38bdf8] font-semibold">{car.baseHandling}/100</span>
                      </div>
                      <div className="h-1 w-full bg-zinc-800">
                        <div className="h-full bg-emerald-400" style={{ width: `${car.baseHandling}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConfirmBuy(car.id);
                  }}
                  className={`mt-4 w-full py-2.5 rounded-lg font-display italic font-bold text-xs uppercase tracking-wider transition-colors ${
                    canAfford
                      ? isSelected
                        ? 'bg-[#D2372A] hover:bg-[#e54436] text-white cursor-pointer'
                        : 'bg-zinc-800 hover:bg-[#D2372A] text-white cursor-pointer'
                      : 'bg-zinc-900 text-zinc-600 cursor-not-allowed'
                  }`}
                >
                  Buy &amp; Fire Up · ${car.price.toLocaleString()}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RewardMarkersModal({
  rival,
  markers,
  onConfirmPicks,
}: {
  rival: BlacklistRival;
  markers: RewardMarkerOption[];
  onConfirmPicks: (picked: RewardMarkerOption[]) => void;
}) {
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const handleToggle = (id: string) => {
    if (pickedIds.includes(id) || pickedIds.length >= 2) return;
    setPickedIds((prev) => [...prev, id]);
  };

  const pickedOptions = markers.filter((m) => pickedIds.includes(m.id));

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/90 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0a0d14] border border-white/14 p-7 shadow-2xl">
        <div className="flex items-center gap-2 text-[11px] font-mono-num font-semibold text-[#c8ff00] uppercase tracking-wider">
          <Trophy className="w-4 h-4" />
          <span>
            Blacklist #{rival.rank} {rival.name} Defeated
          </span>
        </div>
        <h2 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight mt-1">
          Pick 2 Reward Markers ({pickedIds.length}/2)
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Reveal two hidden markers to claim Pink Slips, Cash Bonuses, Junkman Performance Tokens, or Impound Passes.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5">
          {markers.map((m, idx) => {
            const revealed = pickedIds.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => handleToggle(m.id)}
                disabled={revealed || pickedIds.length >= 2}
                className={`p-4 min-h-[120px] rounded-2xl border text-left transition-colors ${
                  revealed
                    ? 'bg-[#17111a] border-[#ff2e4c] text-white'
                    : pickedIds.length >= 2
                      ? 'bg-[#0d111a] border-white/8 text-slate-600 cursor-default'
                      : 'bg-[#0e131d] hover:bg-[#151c2a] border-white/12 hover:border-[#ff2e4c]/70 cursor-pointer'
                }`}
              >
                {revealed ? (
                  <div>
                    <div className="text-[10px] font-mono-num font-bold text-[#c8ff00] uppercase flex items-center gap-1">
                      <Check className="w-3 h-3" /> Claimed
                    </div>
                    <div className="font-display italic font-bold text-base text-white mt-1">
                      {m.title}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">{m.detail}</div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center">
                    <Award className="w-6 h-6 text-[#ff2e4c]/85 mb-1.5" />
                    <div className="font-display italic font-bold text-base uppercase text-slate-200">
                      Marker 0{idx + 1}
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-500">HIDDEN REWARD</div>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            disabled={pickedIds.length < 2}
            onClick={() => onConfirmPicks(pickedOptions)}
            className={`px-6 py-2.5 rounded-xl font-display italic font-bold text-sm uppercase tracking-wider transition-colors ${
              pickedIds.length === 2
                ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                : 'bg-white/5 text-slate-600 cursor-not-allowed'
            }`}
          >
            Claim &amp; Advance
          </button>
        </div>
      </div>
    </div>
  );
}

export function RaceSummaryModal({
  result,
  onContinue,
  onRetry,
  onOpenSafehouse,
}: {
  result: RaceFinishResult;
  onContinue: () => void;
  onRetry?: () => void;
  onOpenSafehouse: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0a0d14] border border-white/14 p-6 shadow-2xl">
        <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
          {result.eventType} · {result.eventName}
        </div>
        <h2
          className={`font-display italic font-extrabold text-4xl uppercase tracking-tight mt-1 ${
            result.won ? 'text-[#c8ff00]' : 'text-[#ff2e4c]'
          }`}
        >
          {result.won ? 'Victory' : 'Defeat'}
        </h2>
        {result.reason && <p className="text-xs text-slate-300 mt-1.5">{result.reason}</p>}

        <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5 text-xs font-mono-num">
          <div className="flex justify-between">
            <span className="text-slate-400">FINISH POSITION</span>
            <span className="text-white font-semibold">
              {result.position} / {result.totalRacers}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">TIME</span>
            <span className="text-white font-semibold">{result.elapsedSec.toFixed(1)}s</span>
          </div>
          {result.speedtrapScore !== undefined && (
            <div className="flex justify-between">
              <span className="text-slate-400">SPEEDTRAP TOTAL</span>
              <span className="text-[#38bdf8] font-semibold">{result.speedtrapScore} MPH</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">CASH EARNED</span>
            <span className="text-[#c8ff00] font-semibold">
              +${result.cashEarned.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">BOUNTY EARNED</span>
            <span className="text-white font-semibold">
              +{result.bountyEarned.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          {onRetry && !result.won && (
            <button
              onClick={onRetry}
              className="px-4 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
            >
              Retry
            </button>
          )}
          <button
            onClick={onOpenSafehouse}
            className="px-4 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-200 hover:text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Safehouse
          </button>
          <button
            onClick={onContinue}
            className="px-5 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

export function PursuitSummaryModal({
  result,
  onContinue,
  onOpenSafehouse,
}: {
  result: PursuitEndResult;
  onContinue: () => void;
  onOpenSafehouse: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0a0d14] border border-white/14 p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
          <ShieldAlert className="w-4 h-4 text-[#ff2e4c]" />
          <span>Rockport PD Pursuit Report</span>
        </div>
        <h2
          className={`font-display italic font-extrabold text-4xl uppercase tracking-tight mt-1 ${
            result.escaped ? 'text-[#38bdf8]' : 'text-[#ff2e4c]'
          }`}
        >
          {result.escaped ? 'Pursuit Evaded' : 'Busted'}
        </h2>

        <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5 text-xs font-mono-num">
          <div className="flex justify-between">
            <span className="text-slate-400">DURATION</span>
            <span className="text-white font-semibold">{result.durationSec}s</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">BOUNTY BANKED</span>
            <span className="text-[#c8ff00] font-semibold">
              +{result.bountyEarned.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">COST TO STATE</span>
            <span className="text-white font-semibold">
              ${result.costToState.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">UNITS RAMMED / ROADBLOCKS</span>
            <span className="text-white font-semibold">
              {result.copsDisabled} / {result.roadblocksPassed}
            </span>
          </div>
          {!result.escaped && (
            <div className="flex justify-between text-[#ff2e4c]">
              <span>PENALTY</span>
              <span className="font-semibold">
                {result.usedPass
                  ? 'JAIL PASS USED'
                  : `$${result.finePaid.toLocaleString()} FINE + 1 STRIKE`}
              </span>
            </div>
          )}
        </div>

        {result.milestonesCompleted.length > 0 && (
          <div className="mt-4 p-3.5 rounded-xl bg-[#0e1c14] border border-[#c8ff00]/35 text-xs">
            <div className="font-display italic font-bold text-[#c8ff00] uppercase mb-1">
              Milestones Completed
            </div>
            {result.milestonesCompleted.map((m) => (
              <div key={m} className="text-slate-200">
                {m}
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            onClick={onOpenSafehouse}
            className="px-4 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-200 hover:text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Safehouse
          </button>
          <button
            onClick={onContinue}
            className="px-5 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            Back to Streets
          </button>
        </div>
      </div>
    </div>
  );
}

export function PauseModal({
  muted,
  onResume,
  onToggleMute,
  onOpenSafehouse,
  onReturnTitle,
  onResetCareer,
}: {
  muted: boolean;
  onResume: () => void;
  onToggleMute: () => void;
  onOpenSafehouse: () => void;
  onReturnTitle: () => void;
  onResetCareer: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#0a0d14] border border-white/14 p-6 shadow-2xl">
        <GameLogo size="sm" section="Rockport" />
        <h2 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight mt-2">
          Paused
        </h2>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="w-full py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-base uppercase tracking-wider transition-colors cursor-pointer"
          >
            Resume Driving
          </button>
          <button
            onClick={onOpenSafehouse}
            className="w-full py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-white font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
          >
            Safehouse &amp; Blacklist
          </button>
          <button
            onClick={onToggleMute}
            className="w-full py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-200 font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
          >
            {muted ? 'Unmute Audio' : 'Mute Audio'}
          </button>
          <button
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-300 font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
          >
            Title Screen
          </button>
          <button
            onClick={onResetCareer}
            className="w-full py-2 text-xs text-slate-500 hover:text-[#ff2e4c] font-mono-num uppercase cursor-pointer mt-1 transition-colors"
          >
            Reset Career Save
          </button>
        </div>
      </div>
    </div>
  );
}
