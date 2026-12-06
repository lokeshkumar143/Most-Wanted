import { useState } from 'react';
import { Award, Check, ShieldAlert, Trophy } from 'lucide-react';
import { CAR_SPECS } from '../game/data';
import type {
  BlacklistRival,
  PursuitEndResult,
  RaceFinishResult,
  RewardMarkerOption,
  StoryBeat,
} from '../game/types';
import { BrandLogo } from './BrandLogo';

export function StoryBeatModal({
  beat,
  onContinue,
  onSkipToFreeRoam,
}: {
  beat: StoryBeat;
  onContinue: () => void;
  onSkipToFreeRoam?: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0a0d14] border border-white/14 p-7 shadow-2xl">
        <div className="text-[11px] font-mono-num font-semibold text-[#ff2e4c] uppercase tracking-widest">
          {beat.chapterLabel}
        </div>
        <h2 className="font-display italic font-extrabold text-3xl md:text-4xl text-white uppercase tracking-tight mt-1">
          {beat.title}
        </h2>
        <div className="mt-5 p-4 rounded-xl bg-[#0f141f] border border-white/10">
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
}: {
  cash: number;
  onPick: (specId: string) => void;
}) {
  const starters = CAR_SPECS.filter((c) => c.unlockRank === 16);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/90 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#0a0d14] border border-white/14 p-7 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num uppercase tracking-wider">
          <span className="text-[#ff2e4c] font-semibold">Chapter 3 · Starting From Nothing</span>
          <span className="text-[#c8ff00] font-semibold">Budget ${cash.toLocaleString()}</span>
        </div>
        <h2 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight mt-1">
          Choose Your Starter Vehicle
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Razor stole your BMW M3 GTR. Pick an entry street car and climb back from Blacklist #15.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
          {starters.map((car) => (
            <div
              key={car.id}
              className="p-4 rounded-2xl bg-[#0e131d] border border-white/12 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#141b29] border border-white/12 flex items-center justify-center p-1.5 shrink-0">
                    <BrandLogo brand={car.brand} size={28} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase truncate">
                      {car.brand}
                    </div>
                    <div className="font-display italic font-extrabold text-2xl text-white uppercase leading-none mt-0.5 truncate">
                      {car.name}
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-2 text-xs font-mono-num text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">TOP SPEED</span>
                    <span className="text-white font-semibold">{car.baseTopSpeed} MPH</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">ACCEL</span>
                    <span className="text-white font-semibold">{car.baseAccel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">HANDLING</span>
                    <span className="text-[#38bdf8] font-semibold">{car.baseHandling}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onPick(car.id)}
                className="mt-5 w-full py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
              >
                Buy · ${car.price.toLocaleString()}
              </button>
            </div>
          ))}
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
        <div className="flex items-baseline gap-1.5">
          <h2 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight">
            Paused
          </h2>
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff2e4c]" />
        </div>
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
