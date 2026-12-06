import { useState } from 'react';
import {
  Car,
  Check,
  ChevronRight,
  Flag,
  Flame,
  MapPin,
  Paintbrush,
  Shield,
  ShoppingBag,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { getActiveCar, getRivalProgress } from '../game/career';
import {
  BLACKLIST_RIVALS,
  CAR_SPECS,
  CHALLENGE_SERIES,
  getCarSpec,
  getComputedCarStats,
  PAINT_SWATCHES,
  RACE_EVENTS,
  UPGRADE_COSTS,
  UPGRADE_META,
  UPGRADE_TIERS,
} from '../game/data';
import type {
  BodyKitStyle,
  CareerState,
  CarVisuals,
  ChallengeMission,
  PaintFinish,
  RaceEvent,
  SpoilerStyle,
  UpgradeCategory,
  VinylStyle,
} from '../game/types';

export type SafehouseTab =
  | 'blacklist'
  | 'garage'
  | 'performance'
  | 'body'
  | 'dealership'
  | 'challenges'
  | 'rapsheet';

interface SafehouseModalProps {
  career: CareerState;
  initialTab: SafehouseTab;
  onClose: () => void;
  onSelectCar: (instanceId: string) => void;
  onBuyCar: (specId: string) => void;
  onUpgradeCar: (category: UpgradeCategory, useToken: boolean) => void;
  onUpdateVisuals: (patch: Partial<CarVisuals>) => void;
  onLaunchEvent: (event: RaceEvent) => void;
  onLaunchChallenge: (challenge: ChallengeMission) => void;
  onStartPursuit: () => void;
  onLaunchFinalEscape: () => void;
}

export function SafehouseModal({
  career,
  initialTab,
  onClose,
  onSelectCar,
  onBuyCar,
  onUpgradeCar,
  onUpdateVisuals,
  onLaunchEvent,
  onLaunchChallenge,
  onStartPursuit,
  onLaunchFinalEscape,
}: SafehouseModalProps) {
  const [tab, setTab] = useState<SafehouseTab>(initialTab);
  const [selectedBlacklistRank, setSelectedBlacklistRank] = useState<number>(
    career.currentTargetRank > 0 ? career.currentTargetRank : 1,
  );

  const activeCar = getActiveCar(career);
  const activeSpec = getCarSpec(activeCar.specId);
  const activeStats = getComputedCarStats(activeSpec, activeCar.upgrades);

  const tabs: Array<{ id: SafehouseTab; label: string; icon: typeof Trophy }> = [
    { id: 'blacklist', label: 'Blacklist', icon: Trophy },
    { id: 'garage', label: 'Garage', icon: Car },
    { id: 'performance', label: 'Performance', icon: Wrench },
    { id: 'body', label: 'Body Shop', icon: Paintbrush },
    { id: 'dealership', label: 'Dealership', icon: ShoppingBag },
    { id: 'challenges', label: 'Challenges', icon: Flag },
    { id: 'rapsheet', label: 'Rap Sheet', icon: Shield },
  ];

  const selectedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === selectedBlacklistRank) || BLACKLIST_RIVALS[0];
  const rivalProg = getRivalProgress(career, selectedRival);
  const isCurrentTarget = selectedRival.rank === career.currentTargetRank;
  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);

  const availableEvents = RACE_EVENTS.filter(
    (e) =>
      !e.isBossEvent &&
      !e.isPrologueRazor &&
      e.unlockRank >= Math.max(1, career.currentTargetRank - 1),
  );

  return (
    <div className="fixed inset-0 z-30 flex flex-col pointer-events-none">
      {/* Full-Width Top Navigation Bar (Carbon Titanium, zero backdrop-blur over WebGL) */}
      <header className="pointer-events-auto h-16 shrink-0 bg-[#0a0d14]/98 border-b border-white/10 px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Left: Brand & Live Career Telemetry */}
        <div className="flex items-center gap-5 min-w-0 shrink-0">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display italic font-extrabold text-2xl tracking-tight text-[#f8fafc] uppercase">
              Safehouse
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#ff2e4c]" />
          </div>
          <div className="hidden xl:flex items-center gap-4 pl-4 border-l border-white/10 text-xs font-mono-num">
            <div>
              <span className="text-slate-500 mr-1.5">CASH</span>
              <span className="text-[#c8ff00] font-semibold">${career.cash.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-slate-500 mr-1.5">BOUNTY</span>
              <span className="text-slate-100 font-semibold">{career.bounty.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-slate-500 mr-1.5">TARGET</span>
              <span className="text-[#ff2e4c] font-semibold">
                {career.currentTargetRank > 0 ? `#${career.currentTargetRank}` : 'RANK #1'}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Clean Single-Row Underline Navigation */}
        <nav className="flex items-center gap-1 h-full overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative h-full px-3.5 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'text-[#f8fafc]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#ff2e4c]' : 'text-slate-500'}`} />
                <span>{t.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#ff2e4c]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Primary Drive Exit */}
        <button
          onClick={onClose}
          className="px-4 py-2 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Drive</span>
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Main Split Viewport */}
      <div className="flex-1 flex min-h-0">
        {/* Left 44% Open Live 3D Showcase Stage */}
        <div className="hidden lg:flex flex-col justify-end w-[44%] p-6 pointer-events-none">
          <div className="pointer-events-auto bg-[#0a0d14]/94 border border-white/12 rounded-2xl p-5 max-w-md shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
                  {activeSpec.brand} · Heat {activeCar.heatLevel}
                </div>
                <div className="font-display italic font-extrabold text-2xl text-[#f8fafc] uppercase tracking-tight leading-none mt-1">
                  {activeSpec.name}
                </div>
              </div>
              <div
                className="w-7 h-7 rounded-lg border border-white/25 shrink-0"
                style={{ backgroundColor: activeCar.visuals.paintColor }}
              />
            </div>

            {/* 4-Bar Supercar Spec Telemetry */}
            <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-[11px] font-mono-num">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>TOP SPEED</span>
                  <span className="text-[#f8fafc] font-semibold">{activeStats.topSpeed} MPH</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#ff2e4c] rounded-full"
                    style={{ width: `${Math.min(100, (activeStats.topSpeed / 260) * 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>ACCEL</span>
                  <span className="text-[#f8fafc] font-semibold">{activeStats.accel}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#ff2e4c] rounded-full"
                    style={{ width: `${activeStats.accel}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>HANDLING</span>
                  <span className="text-[#f8fafc] font-semibold">{activeStats.handling}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#38bdf8] rounded-full"
                    style={{ width: `${activeStats.handling}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>NITROUS</span>
                  <span className="text-[#c8ff00] font-semibold">{activeStats.nitrous}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#c8ff00] rounded-full"
                    style={{ width: `${activeStats.nitrous}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-white/10 flex items-center gap-2.5">
              <button
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
              >
                Return to Streets
              </button>
              <button
                onClick={onStartPursuit}
                className="py-2.5 px-4 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-slate-200 hover:text-white font-display italic font-bold text-sm uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 text-[#ff2e4c]" />
                <span>Pursuit</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right 56% Docked Carbon Titanium Workspace */}
        <div className="pointer-events-auto w-full lg:w-[56%] h-full bg-[#0a0d14]/97 border-l border-white/10 flex flex-col min-h-0">
          {/* Compact Mobile Stats Strip */}
          <div className="flex xl:hidden items-center justify-between px-5 py-2.5 border-b border-white/10 bg-[#0e131d] text-xs font-mono-num">
            <span>
              <span className="text-slate-500 mr-1">CASH</span>
              <span className="text-[#c8ff00] font-semibold">${career.cash.toLocaleString()}</span>
            </span>
            <span>
              <span className="text-slate-500 mr-1">BOUNTY</span>
              <span className="text-slate-100 font-semibold">{career.bounty.toLocaleString()}</span>
            </span>
            <span className="text-[#ff2e4c] font-semibold">
              {career.currentTargetRank > 0 ? `TARGET #${career.currentTargetRank}` : 'RANK #1'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 lg:p-6">
            {/* TAB 1: BLACKLIST & RACING EVENTS */}
            {tab === 'blacklist' && (
              <div className="space-y-6">
                {career.finalEscapeActive && !career.finalEscapeDone && (
                  <div className="p-5 rounded-2xl bg-[#1b0e14] border border-[#ff2e4c]/50 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-[#ff2e4c]">
                        Chapter 7 · Final Pursuit
                      </div>
                      <div className="font-display italic font-extrabold text-xl text-white uppercase mt-0.5">
                        The Old Bridge Escape
                      </div>
                      <p className="text-xs text-slate-300 mt-1 max-w-md">
                        Mia returned your BMW M3 GTR keys. Outrun Sgt. Cross across Rockport and launch over the Old Broken Bridge.
                      </p>
                    </div>
                    <button
                      onClick={onLaunchFinalEscape}
                      className="px-5 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-sm uppercase tracking-wider cursor-pointer whitespace-nowrap"
                    >
                      Launch Escape
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* 15 Blacklist Ladder */}
                  <div className="md:col-span-5 flex flex-col">
                    <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400 mb-2">
                      Rockport Blacklist · 15 → 1
                    </div>
                    <div className="space-y-1 max-h-[360px] overflow-y-auto pr-1">
                      {BLACKLIST_RIVALS.map((r) => {
                        const defeated = career.defeatedRanks.includes(r.rank);
                        const current = r.rank === career.currentTargetRank;
                        const selected = r.rank === selectedBlacklistRank;
                        const rSpec = getCarSpec(r.carSpecId);
                        return (
                          <button
                            key={r.rank}
                            onClick={() => setSelectedBlacklistRank(r.rank)}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#171119] border-[#ff2e4c] text-white'
                                : current
                                  ? 'bg-[#121722] border-white/20 text-slate-100'
                                  : 'bg-[#0e131d] border-white/8 text-slate-400 hover:text-slate-100 hover:border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`font-mono-num font-bold w-6 ${
                                  selected || current ? 'text-[#ff2e4c]' : 'text-slate-500'
                                }`}
                              >
                                #{r.rank}
                              </span>
                              <div className="truncate">
                                <span className="font-display italic font-bold uppercase text-sm">
                                  {r.name}
                                </span>
                                <span className="text-slate-500 ml-1.5 text-[11px]">
                                  {rSpec.name}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono-num text-[10px] shrink-0 ml-2 font-semibold">
                              {defeated ? (
                                <span className="text-[#c8ff00]">DONE</span>
                              ) : current ? (
                                <span className="text-[#ff2e4c]">NEXT</span>
                              ) : (
                                <span className="text-slate-600">LOCKED</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Rival Dossier */}
                  <div className="md:col-span-7 rounded-2xl bg-[#0e131d] border border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-mono-num text-[#ff2e4c] uppercase tracking-wider font-semibold">
                            Blacklist #{selectedRival.rank} · {selectedRival.district}
                          </div>
                          <h3 className="font-display italic font-extrabold text-3xl text-white uppercase tracking-tight leading-none mt-1">
                            {selectedRival.name}
                          </h3>
                          <div className="text-xs text-slate-400 mt-1">
                            {selectedRival.alias} · {getCarSpec(selectedRival.carSpecId).brand}{' '}
                            {getCarSpec(selectedRival.carSpecId).name}
                          </div>
                        </div>
                        {isDefeated && (
                          <span className="text-[11px] font-mono-num font-bold text-[#c8ff00]">
                            DEFEATED
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-300 italic mt-3">
                        &ldquo;{selectedRival.quote}&rdquo;
                      </p>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {selectedRival.bio}
                      </p>

                      {/* 3-Pillar Progression Requirements */}
                      <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5 text-xs font-mono-num">
                        {[
                          {
                            label: 'Race Wins',
                            met: rivalProg.winsMet,
                            text: `${rivalProg.winsCurrent} / ${rivalProg.winsRequired}`,
                            pct: Math.min(
                              100,
                              (rivalProg.winsCurrent / Math.max(1, rivalProg.winsRequired)) * 100,
                            ),
                          },
                          {
                            label: 'Pursuit Milestones',
                            met: rivalProg.milestonesMet,
                            text: `${rivalProg.milestonesDone} / ${rivalProg.milestonesRequired}`,
                            pct: Math.min(
                              100,
                              (rivalProg.milestonesDone /
                                Math.max(1, rivalProg.milestonesRequired)) *
                                100,
                            ),
                          },
                          {
                            label: 'Total Bounty',
                            met: rivalProg.bountyMet,
                            text: `${rivalProg.bountyCurrent.toLocaleString()} / ${rivalProg.bountyRequired.toLocaleString()}`,
                            pct: Math.min(
                              100,
                              (rivalProg.bountyCurrent / Math.max(1, rivalProg.bountyRequired)) *
                                100,
                            ),
                          },
                        ].map((req) => (
                          <div key={req.label}>
                            <div className="flex items-center justify-between mb-1">
                              <span className={req.met ? 'text-[#c8ff00]' : 'text-slate-300'}>
                                {req.label}
                              </span>
                              <span className={req.met ? 'text-[#c8ff00] font-semibold' : 'text-slate-200'}>
                                {req.text}
                              </span>
                            </div>
                            <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${req.met ? 'bg-[#c8ff00]' : 'bg-[#ff2e4c]'}`}
                                style={{ width: `${req.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Pursuit Milestones */}
                      <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                        <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                          Pursuit Milestones
                        </div>
                        {selectedRival.milestones.map((m) => {
                          const done = career.completedMilestoneIds.includes(m.id);
                          return (
                            <div
                              key={m.id}
                              className="flex items-center justify-between text-xs text-slate-300"
                            >
                              <span className={done ? 'text-[#c8ff00] line-through opacity-80' : ''}>
                                {m.label}
                              </span>
                              <span className="font-mono-num text-[11px] text-[#38bdf8] shrink-0 ml-2">
                                {done ? 'DONE' : `+${m.bountyReward.toLocaleString()} BTY`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Challenge CTA */}
                    <div className="mt-5 pt-4 border-t border-white/10">
                      {isCurrentTarget && rivalProg.canChallenge ? (
                        <button
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="w-full py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-base uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Challenge #{selectedRival.rank} {selectedRival.name}
                        </button>
                      ) : isCurrentTarget ? (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-400">
                            Finish wins, milestones &amp; bounty to unlock showdown.
                          </span>
                          <button
                            onClick={onStartPursuit}
                            className="px-3.5 py-2 rounded-xl bg-[#181f2e] hover:bg-[#232d42] border border-[#ff2e4c]/40 text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Hunt Milestones
                          </button>
                        </div>
                      ) : isDefeated ? (
                        <button
                          onClick={() => {
                            const bossEv = RACE_EVENTS.find(
                              (e) => e.id === selectedRival.bossEvents[0],
                            );
                            if (bossEv) onLaunchEvent(bossEv);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#161d2b] hover:bg-[#202a3d] border border-white/15 text-slate-100 text-xs font-display italic font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Replay Showdown
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Defeat Blacklist #{career.currentTargetRank} first to advance.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Street Racing Events Grid */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display italic font-bold text-base uppercase tracking-wide text-slate-200">
                      Rockport Street Events
                    </h3>
                    <span className="text-[11px] font-mono-num text-slate-500 uppercase">
                      Circuit · Sprint · Drag · Speedtrap · Tollbooth · Knockout
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {availableEvents.map((ev) => {
                      const won = career.completedEventIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          onClick={() => onLaunchEvent(ev)}
                          className="group flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0e131d] hover:bg-[#151c2a] border border-white/10 hover:border-[#ff2e4c]/60 text-left transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[10px] font-mono-num uppercase">
                              <span className="text-[#ff2e4c] font-semibold">{ev.type}</span>
                              <span className="text-slate-600">·</span>
                              <span className="text-slate-400">{ev.district}</span>
                              {won && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-[#c8ff00] font-semibold">WON</span>
                                </>
                              )}
                            </div>
                            <div className="font-display italic font-bold text-base text-white truncate mt-0.5">
                              {ev.name}
                            </div>
                            <div className="text-xs font-mono-num text-slate-400 mt-0.5">
                              <span className="text-[#c8ff00]">
                                ${ev.cashReward.toLocaleString()}
                              </span>{' '}
                              · +{ev.bountyReward.toLocaleString()} BTY
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#ff2e4c] shrink-0 transition-colors" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: GARAGE */}
            {tab === 'garage' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Select your active vehicle. Impound strikes clear on release.</span>
                  <span className="font-mono-num text-[#c8ff00]">
                    {career.ownedCars.length} Vehicle{career.ownedCars.length !== 1 ? 's' : ''} ·{' '}
                    {career.getOutOfJailPasses} Jail Pass
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {career.ownedCars.map((car) => {
                    const spec = getCarSpec(car.specId);
                    const st = getComputedCarStats(spec, car.upgrades);
                    const isActive = car.instanceId === career.activeCarId;
                    return (
                      <div
                        key={car.instanceId}
                        className={`p-4 rounded-2xl border transition-colors ${
                          isActive
                            ? 'bg-[#15111a] border-[#ff2e4c]'
                            : 'bg-[#0e131d] border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-mono-num text-slate-400 uppercase">
                              {spec.brand} · Heat {car.heatLevel} · Strikes {car.impoundStrikes}/3
                            </div>
                            <div className="font-display italic font-extrabold text-xl text-white uppercase mt-0.5">
                              {spec.name}
                            </div>
                          </div>
                          <div
                            className="w-6 h-6 rounded-lg border border-white/25 shrink-0"
                            style={{ backgroundColor: car.visuals.paintColor }}
                          />
                        </div>
                        <div className="mt-3 flex items-center gap-3 text-xs font-mono-num text-slate-300">
                          <span>{st.topSpeed} MPH</span>
                          <span className="text-slate-600">·</span>
                          <span>ACC {st.accel}</span>
                          <span className="text-slate-600">·</span>
                          <span>HND {st.handling}</span>
                        </div>
                        <div className="mt-4">
                          {isActive ? (
                            <div className="text-xs font-display italic font-bold text-[#ff2e4c] uppercase flex items-center gap-1.5">
                              <Check className="w-4 h-4" /> Active Vehicle
                            </div>
                          ) : (
                            <button
                              onClick={() => onSelectCar(car.instanceId)}
                              className="px-4 py-2 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
                            >
                              Select Car
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: PERFORMANCE SHOP */}
            {tab === 'performance' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-2">
                  <span>
                    Tuning <strong className="text-white">{activeSpec.brand} {activeSpec.name}</strong>
                  </span>
                  <span className="font-mono-num text-[#c8ff00]">
                    ${career.cash.toLocaleString()}
                    {career.uniquePerfTokens > 0 && (
                      <span className="text-[#38bdf8] ml-2">
                        · {career.uniquePerfTokens} Junkman Token(s)
                      </span>
                    )}
                  </span>
                </div>
                {(Object.keys(UPGRADE_META) as UpgradeCategory[]).map((cat) => {
                  const meta = UPGRADE_META[cat];
                  const level = activeCar.upgrades[cat];
                  const isMax = level >= 4;
                  const nextCost = isMax ? 0 : UPGRADE_COSTS[level + 1];
                  const canAfford = career.cash >= nextCost;
                  return (
                    <div
                      key={cat}
                      className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="min-w-[210px]">
                        <div className="font-display italic font-bold text-base text-white uppercase">
                          {meta.label}
                        </div>
                        <div className="text-xs text-slate-400">{meta.effect}</div>
                        <div className="mt-2 flex items-center gap-1.5">
                          {UPGRADE_TIERS.map((tier, idx) => (
                            <span
                              key={tier}
                              className={`h-1.5 w-8 rounded-full ${
                                idx <= level ? 'bg-[#ff2e4c]' : 'bg-white/10'
                              }`}
                            />
                          ))}
                          <span className="ml-2 text-[11px] font-mono-num text-slate-300">
                            {UPGRADE_TIERS[level]}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isMax ? (
                          <span className="text-xs font-mono-num text-[#c8ff00] font-bold">
                            MAXED
                          </span>
                        ) : (
                          <>
                            {career.uniquePerfTokens > 0 && (
                              <button
                                onClick={() => onUpgradeCar(cat, true)}
                                className="px-3.5 py-2 rounded-xl bg-[#38bdf8] hover:bg-[#5ccaff] text-[#07090e] font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap"
                              >
                                Use Token
                              </button>
                            )}
                            <button
                              disabled={!canAfford}
                              onClick={() => onUpgradeCar(cat, false)}
                              className={`px-4 py-2 rounded-xl font-display italic font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-colors ${
                                canAfford
                                  ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                                  : 'bg-white/5 text-slate-600 cursor-not-allowed'
                              }`}
                            >
                              {UPGRADE_TIERS[level + 1]} · ${nextCost.toLocaleString()}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 4: BODY SHOP (Live 3D Preview) */}
            {tab === 'body' && (
              <div className="space-y-5">
                <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 space-y-4">
                  <div>
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2">
                      Primary Paint Color
                    </div>
                    <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                      {PAINT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          title={sw.name}
                          onClick={() => onUpdateVisuals({ paintColor: sw.hex })}
                          className={`h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                            activeCar.visuals.paintColor === sw.hex
                              ? 'border-[#ff2e4c] scale-110'
                              : 'border-white/15 hover:border-white/60'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2">
                      Secondary / Vinyl Accent
                    </div>
                    <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                      {PAINT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          title={sw.name}
                          onClick={() => onUpdateVisuals({ secondaryColor: sw.hex })}
                          className={`h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                            activeCar.visuals.secondaryColor === sw.hex
                              ? 'border-[#38bdf8] scale-110'
                              : 'border-white/15 hover:border-white/50'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10">
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2.5">
                      Paint Finish
                    </div>
                    <div className="flex gap-1.5">
                      {(['gloss', 'metallic', 'matte'] as PaintFinish[]).map((f) => (
                        <button
                          key={f}
                          onClick={() => onUpdateVisuals({ finish: f })}
                          className={`flex-1 py-2 rounded-xl text-xs font-display italic font-bold uppercase cursor-pointer transition-colors ${
                            activeCar.visuals.finish === f
                              ? 'bg-[#ff2e4c] text-white'
                              : 'bg-[#141b29] text-slate-300 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10">
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2.5">
                      Body Kit
                    </div>
                    <div className="flex gap-1.5">
                      {(['stock', 'street', 'widebody'] as BodyKitStyle[]).map((k) => (
                        <button
                          key={k}
                          onClick={() => onUpdateVisuals({ bodyKit: k })}
                          className={`flex-1 py-2 rounded-xl text-xs font-display italic font-bold uppercase cursor-pointer transition-colors ${
                            activeCar.visuals.bodyKit === k
                              ? 'bg-[#ff2e4c] text-white'
                              : 'bg-[#141b29] text-slate-300 hover:text-white'
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10">
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2.5">
                      Vinyl Livery
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['none', 'stripes', 'm3gtr', 'flames', 'twotone'] as VinylStyle[]).map(
                        (v) => (
                          <button
                            key={v}
                            onClick={() => onUpdateVisuals({ vinyl: v })}
                            className={`py-2 rounded-xl text-xs font-display italic font-bold uppercase cursor-pointer transition-colors ${
                              activeCar.visuals.vinyl === v
                                ? 'bg-[#ff2e4c] text-white'
                                : 'bg-[#141b29] text-slate-300 hover:text-white'
                            }`}
                          >
                            {v === 'm3gtr' ? 'M3 GTR' : v}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10">
                    <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2.5">
                      Rear Spoiler
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['none', 'lip', 'gt', 'drag'] as SpoilerStyle[]).map((s) => (
                        <button
                          key={s}
                          onClick={() => onUpdateVisuals({ spoiler: s })}
                          className={`py-2 rounded-xl text-xs font-display italic font-bold uppercase cursor-pointer transition-colors ${
                            activeCar.visuals.spoiler === s
                              ? 'bg-[#ff2e4c] text-white'
                              : 'bg-[#141b29] text-slate-300 hover:text-white'
                          }`}
                        >
                          {s === 'gt' ? 'GT Wing' : s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10">
                    <div className="flex justify-between text-xs font-mono-num text-slate-400 mb-2">
                      <span>WINDOW TINT</span>
                      <span className="text-white font-semibold">
                        {Math.round(activeCar.visuals.windowTint * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.9}
                      step={0.05}
                      value={activeCar.visuals.windowTint}
                      onChange={(e) => onUpdateVisuals({ windowTint: parseFloat(e.target.value) })}
                      className="w-full accent-[#ff2e4c] cursor-pointer"
                    />
                  </div>
                  <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 flex items-center justify-between">
                    <span className="text-xs font-display italic font-bold uppercase text-slate-200 tracking-wide">
                      Roof Scoop
                    </span>
                    <button
                      onClick={() => onUpdateVisuals({ roofScoop: !activeCar.visuals.roofScoop })}
                      className={`px-4 py-1.5 rounded-xl text-xs font-display italic font-bold uppercase cursor-pointer transition-colors ${
                        activeCar.visuals.roofScoop
                          ? 'bg-[#ff2e4c] text-white'
                          : 'bg-[#141b29] text-slate-400 hover:text-white'
                      }`}
                    >
                      {activeCar.visuals.roofScoop ? 'Installed' : 'Off'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: DEALERSHIP */}
            {tab === 'dealership' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CAR_SPECS.map((spec) => {
                  const owned = career.ownedCars.some((c) => c.specId === spec.id);
                  const unlocked =
                    spec.unlockRank >= career.currentTargetRank || career.currentTargetRank === 0;
                  const canAfford = career.cash >= spec.price;
                  return (
                    <div
                      key={spec.id}
                      className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400 uppercase">
                          <span>{spec.brand}</span>
                          <span className="text-slate-500">
                            {spec.unlockRank === 16 ? 'Starter' : `Rank #${spec.unlockRank}`}
                          </span>
                        </div>
                        <div className="font-display italic font-extrabold text-xl text-white uppercase mt-0.5">
                          {spec.name}
                        </div>
                        <div className="mt-2 flex items-center gap-2.5 text-xs font-mono-num text-slate-300">
                          <span>{spec.baseTopSpeed} MPH</span>
                          <span className="text-slate-600">·</span>
                          <span>ACC {spec.baseAccel}</span>
                          <span className="text-slate-600">·</span>
                          <span>HND {spec.baseHandling}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-white/10">
                        <span className="font-mono-num font-bold text-sm text-[#c8ff00]">
                          ${spec.price.toLocaleString()}
                        </span>
                        {owned ? (
                          <span className="text-[11px] font-mono-num font-semibold text-[#38bdf8]">
                            IN GARAGE
                          </span>
                        ) : !unlocked ? (
                          <span className="text-[11px] font-mono-num text-slate-500">
                            BEAT #{spec.unlockRank}
                          </span>
                        ) : (
                          <button
                            disabled={!canAfford}
                            onClick={() => onBuyCar(spec.id)}
                            className={`px-4 py-1.5 rounded-xl font-display italic font-bold text-xs uppercase tracking-wider transition-colors ${
                              canAfford
                                ? 'bg-[#ff2e4c] hover:bg-[#ff4763] text-white cursor-pointer'
                                : 'bg-white/5 text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            Buy Vehicle
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 6: CHALLENGE SERIES */}
            {tab === 'challenges' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Curated preset-vehicle missions with custom Heat 1–6 rules, from Rosewood Tollbooths to the #69 Old Bridge Escape.
                </p>
                {CHALLENGE_SERIES.map((ch) => {
                  const done = career.completedChallengeIds.includes(ch.id);
                  const spec = getCarSpec(ch.carSpecId);
                  return (
                    <div
                      key={ch.id}
                      className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="max-w-lg">
                        <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase">
                          <span className="text-[#ff2e4c] font-semibold">#{ch.number}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-300">Heat {ch.startHeat}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400">
                            {spec.brand} {spec.name}
                          </span>
                          {done && (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="text-[#c8ff00] font-bold">COMPLETED</span>
                            </>
                          )}
                        </div>
                        <div className="font-display italic font-bold text-lg text-white mt-0.5">
                          {ch.title}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{ch.description}</div>
                      </div>
                      <button
                        onClick={() => onLaunchChallenge(ch)}
                        className="px-4 py-2 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap"
                      >
                        Launch
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 7: RAP SHEET */}
            {tab === 'rapsheet' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-num">
                  {[
                    { label: 'Total Bounty', value: career.rapSheet.totalBounty.toLocaleString(), accent: 'text-[#c8ff00]' },
                    { label: 'Best Pursuit', value: career.rapSheet.highestSingleBounty.toLocaleString(), accent: 'text-white' },
                    { label: 'Cost to State', value: `$${career.rapSheet.totalCostToState.toLocaleString()}`, accent: 'text-[#ff2e4c]' },
                    { label: 'Pursuits Evaded', value: String(career.rapSheet.pursuitsEvaded), accent: 'text-[#38bdf8]' },
                    { label: 'Times Busted', value: String(career.rapSheet.timesBusted), accent: 'text-white' },
                    { label: 'Units Disabled', value: String(career.rapSheet.copsDisabled), accent: 'text-white' },
                    { label: 'Roadblocks', value: String(career.rapSheet.roadblocksDodged), accent: 'text-white' },
                    { label: 'Spike Strips', value: String(career.rapSheet.spikeStripsEvaded), accent: 'text-white' },
                    { label: 'Infractions', value: String(career.rapSheet.totalInfractions), accent: 'text-white' },
                    { label: 'Longest Chase', value: `${career.rapSheet.longestPursuitSec}s`, accent: 'text-white' },
                    { label: 'Races Won', value: `${career.rapSheet.racesWon} / ${career.rapSheet.racesEntered}`, accent: 'text-[#c8ff00]' },
                    { label: 'Top Speed', value: `${career.rapSheet.topSpeedMph} MPH`, accent: 'text-[#38bdf8]' },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="p-4 rounded-2xl bg-[#0e131d] border border-white/10"
                    >
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {stat.label}
                      </div>
                      <div className={`text-xl font-bold mt-1 ${stat.accent}`}>{stat.value}</div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/10 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="w-4 h-4 text-[#ff2e4c]" />
                    <span>Blacklist Rivals Defeated: {career.defeatedRanks.length} / 15</span>
                  </div>
                  <span className="font-mono-num font-bold text-[#ff2e4c]">
                    {career.finalEscapeDone ? 'NATIONAL MOST WANTED' : 'ROCKPORT MOST WANTED'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
