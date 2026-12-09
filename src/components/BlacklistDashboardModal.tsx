import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flame,
  Lock,
  Navigation,
  Radio,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  evaluateRivalChallengeRequirements,
  getRivalIntel,
  getRivalMapPosition,
} from '../game/blacklistIntel';
import { getRivalProgress, getActiveCar, normalizeCarVisuals } from '../game/career';
import { getCarSilhouette } from '../game/carSilhouettes';
import { getRivalRapSheet } from '../game/castPortraits';
import { BLACKLIST_RIVALS, getCarSpec, RACE_EVENTS } from '../game/data';
import type {
  BlacklistRival,
  CareerState,
  CarSpec,
  CarVisuals,
  RaceEvent,
  RivalActivityKind,
} from '../game/types';
import { BrandLogo } from './BrandLogo';
import { TopStatusStrip } from './TopStatusStrip';
import { TelemetryStatBars } from './TelemetryStatBars';

interface BlacklistDashboardModalProps {
  career: CareerState;
  onClose: () => void;
  onChallengeRival: (rival: BlacklistRival, event: RaceEvent) => void;
  onLaunchQualifyingRace?: (event: RaceEvent) => void;
  onTrackRivalGps: (rival: BlacklistRival, x: number, z: number, label: string) => void;
  onPreviewRivalCar?: (spec: CarSpec, visuals: CarVisuals) => void;
  onUiHover?: () => void;
  onUiConfirm?: () => void;
}

const CarSilhouetteSvg: React.FC<{
  specId: string;
  accentColor: string;
  className?: string;
}> = ({ specId, accentColor, className = 'h-7 w-full' }) => {
  const s = getCarSilhouette(specId);
  const mapX = (z: number) => 60 + z * 44;
  const mapY = (y: number) => 36 - y * 20;

  const rearX = mapX(-s.tailExtend);
  const tailY = mapY(s.tailDeckY);
  const rearFootX = mapX(s.rearGlassFootZFrac);
  const haunchY = mapY(s.haunchY);
  const roofRearX = mapX(s.roofRearZFrac);
  const roofFrontX = mapX(s.roofFrontZFrac);
  const roofY = mapY(s.roofPeakY);
  const cowlX = mapX(s.cowlZFrac);
  const cowlY = mapY(s.cowlY);
  const hoodX = mapX(s.noseExtend * 0.72);
  const hoodY = mapY(s.hoodCrestY);
  const noseX = mapX(s.noseExtend);
  const noseY = mapY(s.noseTipY);
  const baseY = 33.5;

  const bodyPath = [
    `M ${rearX.toFixed(1)} ${baseY}`,
    `L ${rearX.toFixed(1)} ${tailY.toFixed(1)}`,
    `L ${rearFootX.toFixed(1)} ${haunchY.toFixed(1)}`,
    `L ${roofRearX.toFixed(1)} ${roofY.toFixed(1)}`,
    `L ${roofFrontX.toFixed(1)} ${roofY.toFixed(1)}`,
    `L ${cowlX.toFixed(1)} ${cowlY.toFixed(1)}`,
    `L ${hoodX.toFixed(1)} ${hoodY.toFixed(1)}`,
    `L ${noseX.toFixed(1)} ${noseY.toFixed(1)}`,
    `L ${noseX.toFixed(1)} ${baseY}`,
    'Z',
  ].join(' ');

  return (
    <svg viewBox="0 0 120 40" className={className} aria-hidden="true">
      <line x1="6" y1="35" x2="114" y2="35" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <path d={bodyPath} fill={accentColor} fillOpacity="0.22" stroke={accentColor} strokeWidth="1.4" />
      <circle cx="34" cy="33.5" r="4.8" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1.1" />
      <circle cx="86" cy="33.5" r="4.8" fill="#0B0C0E" stroke="#F4F5F7" strokeWidth="1.1" />
    </svg>
  );
};

/** Compact 60fps tactical surveillance feed showing live rival activity */
const LiveSurveillanceFeed: React.FC<{
  kind: RivalActivityKind;
  accentColor: string;
  cameraTag: string;
  statusLabel: string;
}> = ({ kind, accentColor, cameraTag, statusLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) * 0.001;
      const w = 360;
      const h = 112;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep obsidian feed backdrop
      ctx.fillStyle = '#0B0C0E';
      ctx.fillRect(0, 0, w, h);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Stylized road trajectory & moving rival vector
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      if (kind === 'dock_drifting' || kind === 'alley_run') {
        ctx.moveTo(20, 86);
        ctx.bezierCurveTo(120, 86, 150, 26, 250, 32);
        ctx.lineTo(348, 32);
      } else {
        ctx.moveTo(0, 62);
        ctx.lineTo(w, 54);
      }
      ctx.stroke();

      // Animated target telemetry blip along road
      const u = (t * (kind === 'garage_tuning' ? 0.08 : 0.34)) % 1;
      const px = 28 + u * 304;
      const py =
        kind === 'dock_drifting' || kind === 'alley_run'
          ? 84 - Math.sin(u * Math.PI * 0.65) * 52
          : 61 - u * 7;

      // Speed trail
      const grad = ctx.createLinearGradient(px - 42, py, px, py);
      grad.addColorStop(0, 'rgba(230,46,45,0)');
      grad.addColorStop(1, accentColor);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px - 42, py);
      ctx.lineTo(px, py);
      ctx.stroke();

      // Target reticle
      ctx.strokeStyle = '#E62E2D';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - 8, py - 8, 16, 16);
      ctx.fillStyle = '#F4F5F7';
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Scanline sweep
      const scanY = (t * 48) % h;
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(0, scanY, w, 2);

      // Telemetry corner overlay
      ctx.fillStyle = 'rgba(11,12,14,0.82)';
      ctx.fillRect(8, 8, w - 16, 18);
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#E62E2D';
      ctx.fillText('LIVE', 14, 20);
      ctx.fillStyle = '#8A909E';
      ctx.fillText(cameraTag.slice(0, 34), 46, 20);

      const kmh =
        kind === 'garage_tuning'
          ? 0
          : Math.round(148 + Math.sin(t * 2.2) * 38 + (kind === 'highway_nitrous' ? 76 : 0));
      ctx.fillStyle = '#F4F5F7';
      ctx.textAlign = 'right';
      ctx.fillText(`${kmh} KM/H`, w - 14, 20);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(11,12,14,0.82)';
      ctx.fillRect(8, h - 22, 185, 16);
      ctx.fillStyle = '#F59E0B';
      ctx.fillText(statusLabel, 14, h - 11);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [kind, accentColor, cameraTag, statusLabel]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[112px] block border border-white/10 bg-[#0B0C0E]"
    />
  );
};

export const BlacklistDashboardModal: React.FC<BlacklistDashboardModalProps> = ({
  career,
  onClose,
  onChallengeRival,
  onLaunchQualifyingRace,
  onTrackRivalGps,
  onPreviewRivalCar,
  onUiHover,
  onUiConfirm,
}) => {
  // Ordered #15 -> #01 left-to-right for progression climb
  const orderedRivals = useMemo(
    () => [...BLACKLIST_RIVALS].sort((a, b) => b.rank - a.rank),
    [],
  );

  const [selectedRank, setSelectedRank] = useState<number>(career.currentTargetRank);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const activeCar = getActiveCar(career);
  const selectedRival =
    orderedRivals.find((r) => r.rank === selectedRank) ?? orderedRivals[0];
  const selectedSpec = getCarSpec(selectedRival.carSpecId);
  const selectedIntel = getRivalIntel(selectedRival.rank);
  const selectedSheet = getRivalRapSheet(selectedRival.rank);
  const rivalProgress = getRivalProgress(career, selectedRival);
  const challengeEval = evaluateRivalChallengeRequirements(career, selectedRival);

  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);
  const isCurrentTarget = selectedRival.rank === career.currentTargetRank;
  const isLocked = !isDefeated && !isCurrentTarget;
  const canLaunchShowdown = isDefeated || (isCurrentTarget && rivalProgress.canChallenge);

  const callbacksRef = useRef({ onPreviewRivalCar, onClose, onUiHover });
  callbacksRef.current = { onPreviewRivalCar, onClose, onUiHover };

  // Sync live 3D car preview with each rival's signature livery when selected rival changes
  useEffect(() => {
    const spec = getCarSpec(selectedRival.carSpecId);
    const rivalVisuals = normalizeCarVisuals(selectedRival.visuals, selectedRival.carSpecId);
    callbacksRef.current.onPreviewRivalCar?.(spec, rivalVisuals);
  }, [selectedRival.rank, selectedRival.carSpecId]);

  // Smooth scroll selected card into center of horizontal strip
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(
      `[data-rank-card="${selectedRank}"]`,
    );
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selectedRank]);

  // Keyboard navigation Left/Right + Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = orderedRivals.findIndex((r) => r.rank === selectedRank);
      if (e.key === 'ArrowRight' && idx < orderedRivals.length - 1) {
        e.preventDefault();
        callbacksRef.current.onUiHover?.();
        setSelectedRank(orderedRivals[idx + 1].rank);
        setDrawerOpen(true);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        callbacksRef.current.onUiHover?.();
        setSelectedRank(orderedRivals[idx - 1].rank);
        setDrawerOpen(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        callbacksRef.current.onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orderedRivals, selectedRank]);

  const stepSelection = (dir: -1 | 1) => {
    const idx = orderedRivals.findIndex((r) => r.rank === selectedRank);
    const nextIdx = Math.max(0, Math.min(orderedRivals.length - 1, idx + dir));
    if (nextIdx !== idx) {
      onUiHover?.();
      setSelectedRank(orderedRivals[nextIdx].rank);
      setDrawerOpen(true);
    }
  };

  const bossEvent =
    RACE_EVENTS.find((e) => e.id === selectedRival.bossEvents[0]) ??
    RACE_EVENTS.find((e) => e.isBossEvent && e.unlockRank === selectedRival.rank) ??
    RACE_EVENTS[0];

  const qualifyingEvent =
    RACE_EVENTS.find((e) => !e.isBossEvent && e.unlockRank >= career.currentTargetRank) ??
    RACE_EVENTS[0];

  const selectedIndex = orderedRivals.findIndex((r) => r.rank === selectedRank);

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden">
      {/* Subtle Vignette keeping live 3D Rival Vehicle Showcase Visible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,12,14,0.75) 0%, rgba(11,12,14,0.18) 38%, rgba(11,12,14,0.68) 76%, rgba(11,12,14,0.94) 100%)',
        }}
      />

      {/* Edge-to-Edge 48px Minimal Status Strip */}
      <TopStatusStrip
        alias={career.driverCallsign || 'PHANTOM'}
        currentRank={career.currentTargetRank}
        defeatedCount={career.defeatedRanks.length}
        cash={career.cash}
        heatLevel={activeCar.heatLevel || 1}
        leftSlot={
          <div className="flex items-center gap-2.5">
            <Crosshair className="w-4 h-4 text-[#E62E2D]" />
            <span className="font-display font-bold text-base uppercase tracking-[0.12em] text-[#F4F5F7]">
              BLACKLIST 15
            </span>
            <span className="font-mono-num text-[10px] text-[#8A909E] hidden sm:inline">
              {career.defeatedRanks.length}/15 CLEARED
            </span>
          </div>
        }
        rightSlot={
          <div className="flex items-center h-full">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="h-full px-3.5 border-l border-white/10 font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#8A909E] hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              {drawerOpen ? 'HIDE BRIEFING' : 'OPEN BRIEFING'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUiConfirm?.();
                onClose();
              }}
              className="h-full px-3.5 border-l border-white/10 text-[#8A909E] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors cursor-pointer"
              aria-label="Close Blacklist 15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {/* MIDDLE STAGE: Open 3D Rival Car Left + Right-Hand Sliding Race Briefing Drawer */}
      <div className="relative z-10 flex-1 min-h-0 flex items-stretch justify-between px-4 sm:px-6 py-4 gap-4 overflow-hidden">
        {/* Top-Left Minimal Rival Identity Tag floating over 3D car */}
        <div className="pointer-events-none flex flex-col justify-between min-w-0">
          <div className="animate-slide-right">
            <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.22em]">
              <span
                className={
                  isDefeated
                    ? 'text-[#10B981]'
                    : isCurrentTarget
                      ? 'text-[#E62E2D]'
                      : 'text-[#8A909E]'
                }
              >
                {isDefeated
                  ? 'RIVAL DEFEATED'
                  : isCurrentTarget
                    ? 'TARGET UNLOCKED'
                    : `LOCKED — DEFEAT #${String(career.currentTargetRank).padStart(2, '0')}`}
              </span>
              <span className="text-white/20">/</span>
              <span className="text-[#8A909E]">
                {selectedRival.territoryLabel || selectedIntel.territoryLabel}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-display font-bold text-6xl sm:text-7xl leading-none text-[#E62E2D] tabular-nums">
                #{String(selectedRival.rank).padStart(2, '0')}
              </span>
              <div>
                <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.04em] leading-none text-[#F4F5F7]">
                  {selectedRival.name}
                </h2>
                <div className="mt-1 flex items-center gap-2 text-xs font-mono-num text-[#8A909E]">
                  <span>{selectedRival.alias}</span>
                  <span className="text-white/20">·</span>
                  <span className="text-[#F4F5F7]">
                    {selectedSpec.brand} {selectedSpec.name}
                  </span>
                </div>
              </div>
            </div>
            {selectedRival.rank === 1 && (
              <div className="mt-3 inline-flex items-center gap-2.5 bg-[#E62E2D]/18 border border-[#E62E2D]/70 px-3 py-1.5 chamfer-4">
                <span className="w-2 h-2 bg-[#E62E2D] shrink-0" />
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.18em] text-[#F4F5F7]">
                  ULTIMATE TARGET · YOUR STOLEN BMW M3 GTR · 5-RACE GRAND FINALE
                </span>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => stepSelection(-1)}
              disabled={selectedIndex <= 0}
              className="p-2 glass-panel chamfer-4 text-[#F4F5F7] hover:border-white/30 disabled:opacity-30 cursor-pointer"
              aria-label="Previous Rival"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepSelection(1)}
              disabled={selectedIndex >= orderedRivals.length - 1}
              className="p-2 glass-panel chamfer-4 text-[#F4F5F7] hover:border-white/30 disabled:opacity-30 cursor-pointer"
              aria-label="Next Rival"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="ml-1 font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E]">
              USE ← / → TO SCAN DOSSIERS
            </span>
          </div>
        </div>

        {/* RIGHT-HAND RACE BRIEFING DRAWER */}
        {drawerOpen && (
          <aside
            key={selectedRival.rank}
            className="pointer-events-auto w-full max-w-[390px] ml-auto glass-panel-dense corner-brackets chamfer-6 flex flex-col overflow-hidden animate-slide-left"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {selectedSheet.photoUrl ? (
                  <img
                    src={selectedSheet.photoUrl}
                    alt={selectedRival.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 object-cover object-top border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 border border-white/15 bg-white/[0.04] flex items-center justify-center font-mono-num text-xs font-bold text-[#E62E2D] shrink-0">
                    #{String(selectedRival.rank).padStart(2, '0')}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-[#8A909E] truncate">
                    {selectedRival.territoryLabel || selectedRival.district}
                  </div>
                  <div className="font-display font-bold text-lg uppercase text-[#F4F5F7] truncate">
                    {selectedRival.name} ({selectedRival.alias})
                  </div>
                </div>
              </div>
              <BrandLogo brand={selectedSpec.brand} size={24} />
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Live World Surveillance Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                  <span className="inline-flex items-center gap-1.5 text-[#F4F5F7]">
                    <Radio className="w-3 h-3 text-[#E62E2D]" />
                    LIVE ACTIVITY
                  </span>
                  <span className="text-[#F59E0B]">
                    +${selectedIntel.winCashReward.toLocaleString()}
                  </span>
                </div>
                <LiveSurveillanceFeed
                  kind={selectedIntel.liveActivityKind}
                  accentColor={selectedSpec.defaultVisuals.paintColor || '#E62E2D'}
                  cameraTag={selectedIntel.cameraTag}
                  statusLabel={selectedIntel.activityStatus}
                />
                <p className="text-[11px] text-[#8A909E] leading-relaxed">
                  {selectedIntel.activityHeadline}
                </p>
              </div>

              {/* Three-Pillar Blacklist Unlock Requirements */}
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.18em]">
                  <span className="text-[#8A909E]">STEP 1 · QUALIFYING &amp; UNLOCK</span>
                  <span className={rivalProgress.canChallenge ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                    {rivalProgress.canChallenge ? 'STEP 2 READY' : 'IN PROGRESS'}
                  </span>
                </div>

                {/* Curated 2–3 Race Categories Checklist for this Blacklist Rival */}
                {rivalProgress.categoryChecklist.length > 0 && (
                  <div className="p-2.5 bg-white/[0.025] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between font-mono-num text-[9px] uppercase tracking-[0.16em]">
                      <span className="text-[#8A909E]">CURATED RACE CATEGORIES</span>
                      <span className={rivalProgress.categoriesMet ? 'text-[#10B981] font-bold' : 'text-[#F59E0B]'}>
                        {rivalProgress.categoriesDone}/{rivalProgress.categoriesRequired} WON
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rivalProgress.categoryChecklist.map((cat) => (
                        <span
                          key={cat.type}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-[0.1em] border ${
                            cat.done
                              ? 'bg-[#10B981]/15 border-[#10B981]/60 text-[#10B981]'
                              : 'bg-black/30 border-white/15 text-[#CBD5E1]'
                          }`}
                        >
                          {cat.done ? (
                            <Check className="w-2.5 h-2.5 text-[#10B981]" />
                          ) : (
                            <span className="w-1.5 h-1.5 bg-[#E62E2D]" />
                          )}
                          {cat.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {[
                  {
                    label: 'RACE WINS',
                    met: rivalProgress.winsMet,
                    val: `${rivalProgress.winsCurrent} / ${rivalProgress.winsRequired}`,
                    pct: Math.min(
                      100,
                      (rivalProgress.winsCurrent / Math.max(1, rivalProgress.winsRequired)) * 100,
                    ),
                  },
                  {
                    label: 'PURSUIT & STUNT MILESTONES',
                    met: rivalProgress.milestonesMet,
                    val: `${rivalProgress.milestonesDone} / ${rivalProgress.milestonesRequired}`,
                    pct: Math.min(
                      100,
                      (rivalProgress.milestonesDone /
                        Math.max(1, rivalProgress.milestonesRequired)) *
                        100,
                    ),
                  },
                  {
                    label: 'POLICE BOUNTY',
                    met: rivalProgress.bountyMet,
                    val: `${rivalProgress.bountyCurrent.toLocaleString()} / ${rivalProgress.bountyRequired.toLocaleString()}`,
                    pct: Math.min(
                      100,
                      (rivalProgress.bountyCurrent / Math.max(1, rivalProgress.bountyRequired)) *
                        100,
                    ),
                  },
                ].map((m) => (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between font-mono-num text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1.5 ${
                          m.met ? 'text-[#10B981]' : 'text-[#F4F5F7]'
                        }`}
                      >
                        {m.met ? (
                          <Check className="w-3 h-3 text-[#10B981]" />
                        ) : (
                          <span className="w-1.5 h-1.5 bg-[#E62E2D] inline-block" />
                        )}
                        {m.label}
                      </span>
                      <span className={m.met ? 'text-[#10B981]' : 'text-[#8A909E]'}>{m.val}</span>
                    </div>
                    <div className="h-1 bg-white/10">
                      <div
                        className={`h-full transition-all duration-300 ${
                          m.met ? 'bg-[#10B981]' : 'bg-[#E62E2D]'
                        }`}
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}

                {/* Rival Specific Pursuit & Stunt Milestone Checklist */}
                <div className="pt-2 space-y-1">
                  <div className="text-[9px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E]">
                    RIVAL MILESTONES
                  </div>
                  {selectedRival.milestones.map((ms) => {
                    const done = career.completedMilestoneIds.includes(ms.id);
                    return (
                      <div
                        key={ms.id}
                        className="flex items-center justify-between gap-2 text-[10px] font-mono-num"
                      >
                        <span
                          className={`truncate inline-flex items-center gap-1.5 ${
                            done ? 'text-[#10B981]' : 'text-[#CBD5E1]'
                          }`}
                        >
                          {done ? (
                            <Check className="w-2.5 h-2.5 text-[#10B981] shrink-0" />
                          ) : (
                            <span className="w-1 h-1 bg-white/40 shrink-0" />
                          )}
                          <span className="truncate">{ms.label}</span>
                        </span>
                        <span className={done ? 'text-[#10B981] shrink-0' : 'text-[#F59E0B] shrink-0'}>
                          +{ms.bountyReward.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Multi-Race Boss Series Schedule & Signature Reward */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-[0.18em]">
                  <span className="text-[#8A909E]">
                    {selectedRival.rank === 1
                      ? '5-RACE GRAND FINALE'
                      : `${selectedRival.bossEvents.length}-RACE BOSS SERIES`}
                  </span>
                  <span className="text-[#E62E2D] font-bold">
                    {selectedRival.rank === 1 ? 'M3 GTR RECLAIM' : '2 OF 6 MARKERS'}
                  </span>
                </div>
                <div className="space-y-1">
                  {selectedRival.bossEvents.map((evId, legIdx) => {
                    const ev = RACE_EVENTS.find((e) => e.id === evId);
                    if (!ev) return null;
                    return (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white/[0.03] border border-white/8 text-[10px] font-mono-num"
                      >
                        <span className="text-[#F4F5F7] truncate">
                          <span className="text-[#E62E2D] font-bold mr-1.5">
                            R{legIdx + 1}
                          </span>
                          {ev.name}
                        </span>
                        <span className="text-[#8A909E] uppercase shrink-0">{ev.type}</span>
                      </div>
                    );
                  })}
                </div>
                {selectedRival.seriesRewardLabel && (
                  <div className="px-2.5 py-1.5 bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-between gap-2 text-[10px] font-mono-num">
                    <span className="text-[#8A909E] uppercase">REWARD</span>
                    <span className="text-[#F59E0B] font-bold truncate">
                      {selectedRival.seriesRewardLabel}
                    </span>
                  </div>
                )}
                {challengeEval.requirements.length > 0 && !rivalProgress.canChallenge && (
                  <div className="text-[10px] font-mono-num text-[#8A909E]">
                    Clear all 3 pillars above to unlock the Boss Showdown Gate.
                  </div>
                )}
              </div>

              {/* Signature Vehicle Telemetry */}
              <div className="pt-3 border-t border-white/10">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.18em] text-[#8A909E] mb-2">
                  RIVAL MACHINE · {selectedSpec.brand} {selectedSpec.name}
                </div>
                <TelemetryStatBars
                  current={{
                    topSpeedMph: selectedSpec.baseTopSpeed,
                    accel: selectedSpec.baseAccel,
                    handling: selectedSpec.baseHandling,
                    nitrous: Math.min(100, 56 + (16 - selectedRival.rank) * 3),
                  }}
                  compact
                  segments={16}
                />
              </div>
            </div>

            {/* Action Triggers Footer */}
            <div className="px-5 py-3.5 border-t border-white/10 bg-[#0B0C0E]/60 space-y-2 shrink-0">
              {canLaunchShowdown ? (
                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    onChallengeRival(selectedRival, bossEvent);
                  }}
                  className="w-full py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Swords className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isDefeated
                      ? `REMATCH #${String(selectedRival.rank).padStart(2, '0')} ${selectedRival.name} (${selectedRival.bossEvents.length}R)`
                      : `CHALLENGE #${String(selectedRival.rank).padStart(2, '0')} ${selectedRival.name} (${selectedRival.bossEvents.length}R)`}
                  </span>
                </button>
              ) : isCurrentTarget ? (
                <button
                  type="button"
                  onClick={() => {
                    onUiConfirm?.();
                    if (onLaunchQualifyingRace) onLaunchQualifyingRace(qualifyingEvent);
                    else onChallengeRival(selectedRival, qualifyingEvent);
                  }}
                  className="w-full py-2.5 bg-[#E62E2D] hover:bg-[#f03c3b] text-[#F4F5F7] font-display font-bold text-sm uppercase tracking-[0.14em] chamfer-4 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Flame className="w-4 h-4" />
                  <span>LAUNCH QUALIFYING RACE</span>
                </button>
              ) : (
                <div className="w-full py-2.5 bg-white/[0.04] border border-white/10 text-center font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#8A909E] flex items-center justify-center gap-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    LOCKED — DEFEAT #{String(career.currentTargetRank).padStart(2, '0')}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onUiConfirm?.();
                  const pos = getRivalMapPosition(selectedRival.rank);
                  onTrackRivalGps(
                    selectedRival,
                    pos.x,
                    pos.z,
                    `#${selectedRival.rank} ${selectedRival.name} (${selectedIntel.territoryLabel})`,
                  );
                }}
                className="w-full py-2 border border-white/10 hover:border-white/30 text-[#F4F5F7] font-mono-num text-[10px] uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Navigation className="w-3 h-3 text-[#F59E0B]" />
                <span>SET GPS TO RIVAL TERRITORY</span>
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM HORIZONTAL KINETIC 3D ANGLED DOSSIER CAROUSEL (#15 -> #01) */}
      <section className="relative z-10 pointer-events-auto border-t border-white/10 glass-panel-dense px-4 sm:px-6 py-3.5">
        <div
          ref={stripRef}
          className="flex items-stretch gap-3 overflow-x-auto pb-1 pt-1"
          style={{ perspective: '1100px' }}
        >
          {orderedRivals.map((rival, idx) => {
            const defeated = career.defeatedRanks.includes(rival.rank);
            const isTarget = rival.rank === career.currentTargetRank;
            const selected = rival.rank === selectedRank;
            const rSpec = getCarSpec(rival.carSpecId);
            const sheet = getRivalRapSheet(rival.rank);
            const offset = idx - selectedIndex;
            const tiltDeg = selected ? 0 : offset < 0 ? 7 : -7;

            return (
              <button
                key={rival.rank}
                data-rank-card={rival.rank}
                type="button"
                onMouseEnter={() => onUiHover?.()}
                onClick={() => {
                  onUiConfirm?.();
                  setSelectedRank(rival.rank);
                  setDrawerOpen(true);
                }}
                style={{
                  transform: `rotateY(${tiltDeg}deg) translateZ(${selected ? '8px' : '0px'})`,
                  transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms',
                }}
                className={`relative shrink-0 w-[186px] sm:w-[202px] p-3 text-left border chamfer-4 cursor-pointer flex flex-col justify-between ${
                  selected
                    ? 'bg-[#14171F]/95 border-[#E62E2D] shadow-[0_12px_32px_rgba(0,0,0,0.6)]'
                    : isTarget
                      ? 'bg-white/[0.05] border-white/25 hover:border-[#E62E2D]/70'
                      : 'bg-white/[0.02] border-white/10 hover:border-white/25 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`font-display font-bold text-3xl leading-none tabular-nums ${
                      selected || isTarget
                        ? 'text-[#E62E2D]'
                        : defeated
                          ? 'text-[#10B981]'
                          : 'text-[#8A909E]'
                    }`}
                  >
                    {String(rival.rank).padStart(2, '0')}
                  </span>

                  <div className="w-9 h-9 border border-white/10 bg-[#0B0C0E] overflow-hidden shrink-0">
                    {sheet.photoUrl ? (
                      <img
                        src={sheet.photoUrl}
                        alt={rival.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <BrandLogo brand={rSpec.brand} size={20} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="my-2">
                  <CarSilhouetteSvg
                    specId={rSpec.id}
                    accentColor={
                      selected || isTarget
                        ? '#E62E2D'
                        : defeated
                          ? '#10B981'
                          : '#8A909E'
                    }
                  />
                </div>

                <div>
                  <div className="font-display font-bold text-base uppercase tracking-[0.04em] text-[#F4F5F7] truncate leading-tight">
                    {rival.name}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#8A909E] truncate">
                    {rSpec.brand} {rSpec.name}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px] font-mono-num uppercase tracking-[0.14em]">
                    {defeated ? (
                      <span className="text-[#10B981] inline-flex items-center gap-1 font-bold">
                        <Trophy className="w-2.5 h-2.5" />
                        DEFEATED
                      </span>
                    ) : isTarget ? (
                      <span className="text-[#E62E2D] font-bold">TARGET UNLOCKED</span>
                    ) : (
                      <span className="text-[#8A909E] truncate">
                        LOCKED — DEFEAT #{career.currentTargetRank}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
