import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  Flame,
  Gauge,
  Lock,
  MapPin,
  Navigation,
  Radio,
  ShieldAlert,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  evaluateRivalChallengeRequirements,
  getRivalIntel,
  getRivalMapPosition,
} from '../game/blacklistIntel';
import { BLACKLIST_RIVALS, getCarSpec, RACE_EVENTS } from '../game/data';
import { EDGE_POLYLINES, worldToUv } from '../game/rockportGraph';
import type {
  BlacklistRival,
  CareerState,
  CarSpec,
  CarVisuals,
  RaceEvent,
  RivalActivityKind,
} from '../game/types';
import { BrandLogo } from './BrandLogo';

interface BlacklistDashboardModalProps {
  career: CareerState;
  onClose: () => void;
  onChallengeRival: (rival: BlacklistRival, event: RaceEvent) => void;
  onLaunchQualifyingRace?: (event: RaceEvent) => void;
  onTrackRivalGps: (rival: BlacklistRival, x: number, z: number, label: string) => void;
  onPreviewRivalCar?: (spec: CarSpec, visuals: CarVisuals) => void;
}

/** Real-time animated 60fps tactical drone/CCTV feed showing what the selected rival is doing right now */
const LiveActivityCanvas: React.FC<{
  kind: RivalActivityKind;
  primaryColor: string;
  secondaryColor: string;
  cameraTag: string;
  statusLabel: string;
}> = ({ kind, primaryColor, secondaryColor, cameraTag, statusLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const t = (now - startTime) * 0.001;
      const w = 420;
      const h = 196;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Scene background per live activity scenario
      if (kind === 'dock_drifting') {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, w, h);
        // Wet reflective dock concrete
        const floorGrad = ctx.createLinearGradient(0, 90, 0, h);
        floorGrad.addColorStop(0, '#0d1524');
        floorGrad.addColorStop(1, '#111c30');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, 92, w, h - 92);

        // Scrolling industrial shipping containers
        const scroll = (t * 88) % 150;
        for (let i = -1; i < 4; i++) {
          const cx = i * 150 - scroll;
          ctx.fillStyle = i % 2 === 0 ? '#9a3412' : '#1e3a5f';
          ctx.fillRect(cx, 38, 118, 56);
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.strokeRect(cx, 38, 118, 56);
          // Warm dock floodlight pole
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(cx + 128, 22, 10, 4);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
          ctx.beginPath();
          ctx.moveTo(cx + 133, 26);
          ctx.lineTo(cx + 95, 112);
          ctx.lineTo(cx + 170, 112);
          ctx.closePath();
          ctx.fill();
        }
      } else if (kind === 'highway_nitrous' || kind === 'heat_evasion') {
        ctx.fillStyle = '#060812';
        ctx.fillRect(0, 0, w, h);
        // Night highway asphalt
        ctx.fillStyle = '#121826';
        ctx.fillRect(0, 86, w, h - 86);
        // Flashing highway overhead lights & lane dashes
        const speedPx = kind === 'highway_nitrous' ? 320 : 250;
        const dashOff = (t * speedPx) % 70;
        ctx.fillStyle = '#f59e0b';
        for (let x = -70; x < w + 70; x += 70) {
          ctx.fillRect(x - dashOff, 138, 34, 4);
        }
        // Neon city skyline silhouettes
        const skyOff = (t * 36) % 90;
        ctx.fillStyle = '#0b1120';
        for (let i = -1; i < 6; i++) {
          const bx = i * 90 - skyOff;
          const bh = 38 + ((i * 23) % 36);
          ctx.fillRect(bx, 86 - bh, 64, bh);
          ctx.fillStyle = i % 2 === 0 ? '#00f0ff' : '#ff2e4c';
          ctx.fillRect(bx + 8, 86 - bh + 8, 12, 3);
          ctx.fillStyle = '#0b1120';
        }
      } else if (kind === 'alley_run') {
        ctx.fillStyle = '#0c0a09';
        ctx.fillRect(0, 0, w, h);
        // Narrow brick urban walls + glowing amber shortcut chevrons
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(0, 0, w, 84);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 84, w, h - 84);
        const scroll = (t * 210) % 110;
        for (let i = -1; i < 5; i++) {
          const ax = i * 110 - scroll;
          ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.fillRect(ax + 12, 26, 26, 58);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(ax + 12, 26, 26, 5);
        }
      } else {
        // garage_tuning / basement_meet: moody spotlight concrete bay
        ctx.fillStyle = '#090d14';
        ctx.fillRect(0, 0, w, h);
        const spot = ctx.createRadialGradient(w * 0.5, 122, 12, w * 0.5, 122, 160);
        spot.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
        spot.addColorStop(0.55, 'rgba(245, 158, 11, 0.10)');
        spot.addColorStop(1, 'rgba(9, 13, 20, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, w, h);
        // Underground concrete pillars with yellow hazard stripes
        for (const px of [44, 356]) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(px, 24, 24, 140);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(px, 116, 24, 10);
        }
        // Overhead LED tube
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(110, 22, 200, 5);
      }

      // 2. Animated Car Silhouette (painted in rival's exact primary & secondary livery!)
      const isDrifting = kind === 'dock_drifting' || kind === 'alley_run';
      const isGarage = kind === 'garage_tuning' || kind === 'basement_meet';
      const carX = isGarage
        ? w * 0.5
        : w * 0.52 + Math.sin(t * (isDrifting ? 2.6 : 1.7)) * 22;
      const carY = isGarage
        ? 128 + Math.sin(t * 14) * 0.9 // rev vibration
        : 132 + Math.sin(t * 4.5) * 4;
      const carAngle = isDrifting
        ? Math.sin(t * 2.4) * 0.18
        : isGarage
          ? 0
          : Math.sin(t * 2.1) * 0.03;

      // Tire smoke or Nitrous exhaust flames behind car
      if (isDrifting) {
        for (let i = 0; i < 6; i++) {
          const age = ((t * 1.8 + i * 0.17) % 1);
          const sx = carX - 64 - age * 78;
          const sy = carY + 12 + Math.sin(i * 2 + t * 5) * 8 - age * 14;
          ctx.fillStyle = `rgba(226, 232, 240, ${(1 - age) * 0.34})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 8 + age * 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (kind === 'highway_nitrous' || kind === 'heat_evasion' || (isGarage && Math.sin(t * 4.2) > 0.55)) {
        const flameLen = (kind === 'highway_nitrous' ? 54 : 32) + Math.sin(t * 42) * 10;
        const grad = ctx.createLinearGradient(carX - 58, carY + 12, carX - 58 - flameLen, carY + 12);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, '#00f0ff');
        grad.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(carX - 58, carY + 7);
        ctx.lineTo(carX - 58 - flameLen, carY + 12);
        ctx.lineTo(carX - 58, carY + 17);
        ctx.closePath();
        ctx.fill();
      }

      // Police pursuit cruiser chasing behind in heat_evasion mode!
      if (kind === 'heat_evasion') {
        const copX = carX - 142 + Math.sin(t * 3.1) * 14;
        const copY = 136;
        const redFlash = Math.floor(t * 9) % 2 === 0;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(copX - 36, copY - 12, 72, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(copX - 14, copY - 12, 28, 22);
        ctx.fillStyle = redFlash ? '#ff2e4c' : '#38bdf8';
        ctx.fillRect(copX - 6, copY - 18, 12, 5);
        // Flashing siren glow wash
        ctx.fillStyle = redFlash ? 'rgba(255,46,76,0.22)' : 'rgba(56,189,248,0.22)';
        ctx.beginPath();
        ctx.arc(copX, copY - 14, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw rival's signature vehicle profile
      ctx.save();
      ctx.translate(carX, carY);
      ctx.rotate(carAngle);

      // Underglow reflection on wet floor
      ctx.fillStyle = secondaryColor;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.ellipse(0, 22, 62, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Headlight beam cone
      const beam = ctx.createLinearGradient(58, 4, 155, 4);
      beam.addColorStop(0, 'rgba(224, 242, 254, 0.55)');
      beam.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(58, -2);
      ctx.lineTo(155, -18);
      ctx.lineTo(155, 22);
      ctx.lineTo(58, 10);
      ctx.closePath();
      ctx.fill();

      // Main chassis body
      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.moveTo(-60, 12);
      ctx.lineTo(-56, -4);
      ctx.lineTo(-28, -20);
      ctx.lineTo(18, -20);
      ctx.lineTo(44, -6);
      ctx.lineTo(62, 2);
      ctx.lineTo(62, 16);
      ctx.lineTo(-60, 16);
      ctx.closePath();
      ctx.fill();

      // Racing stripe accent
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-56, 2, 114, 6);

      // Tinted cabin windows
      ctx.fillStyle = '#090f1d';
      ctx.beginPath();
      ctx.moveTo(-24, -17);
      ctx.lineTo(15, -17);
      ctx.lineTo(34, -5);
      ctx.lineTo(-34, -5);
      ctx.closePath();
      ctx.fill();

      // GT Rear Wing
      ctx.fillStyle = '#111827';
      ctx.fillRect(-62, -16, 16, 4);
      ctx.fillRect(-55, -12, 3, 10);

      // Wheels
      for (const wx of [-36, 36]) {
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(wx, 15, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(wx, 15, 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // LED headlight & crimson taillight
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(54, 1, 7, 5);
      ctx.fillStyle = '#ff2e4c';
      ctx.fillRect(-60, 0, 7, 5);
      ctx.restore();

      // 3. Subtle CCTV scanline & corner brackets
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1);
      }

      // Tactical Corner Reticles
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(10, 22);
      ctx.lineTo(10, 10);
      ctx.lineTo(22, 10);
      ctx.moveTo(w - 22, 10);
      ctx.lineTo(w - 10, 10);
      ctx.lineTo(w - 10, 22);
      ctx.moveTo(10, h - 22);
      ctx.lineTo(10, h - 10);
      ctx.lineTo(22, h - 10);
      ctx.moveTo(w - 22, h - 10);
      ctx.lineTo(w - 10, h - 10);
      ctx.lineTo(w - 10, h - 22);
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [kind, primaryColor, secondaryColor]);

  return (
    <div className="relative overflow-hidden border border-cyan-500/35 bg-[#05080f]">
      <canvas ref={canvasRef} className="block h-[176px] sm:h-[196px] w-full object-cover" />
      <div className="absolute left-3 top-2.5 flex items-center gap-2 bg-black/82 border border-[#ff2e4c]/60 px-2 py-0.5 text-[10px] font-mono-num font-black tracking-widest text-[#ff2e4c]">
        <Radio className="h-3 w-3" />
        LIVE FEED
      </div>
      <div className="absolute right-3 top-2.5 bg-black/82 border border-white/15 px-2 py-0.5 text-[9px] font-mono-num font-bold tracking-wider text-cyan-300">
        {cameraTag}
      </div>
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 bg-black/85 border-l-2 border-amber-400 px-2.5 py-1 text-[10px] font-mono-num">
        <span className="font-black uppercase tracking-wider text-amber-300">{statusLabel}</span>
        <span className="text-zinc-400">SIGNAL LOCKED</span>
      </div>
    </div>
  );
};

/** Compact live location pin map showing the rival's current territory on Rockport */
const RivalTerritoryMiniMap: React.FC<{ rivalRank: number; territoryLabel: string }> = ({
  rivalRank,
  territoryLabel,
}) => {
  const pos = getRivalMapPosition(rivalRank);
  const { u, v } = worldToUv(pos.x, pos.z);
  const px = u * 180;
  const py = v * 180;

  return (
    <div className="relative flex flex-col items-center justify-center border border-zinc-800 bg-[#060911] p-2">
      <svg viewBox="0 0 180 180" className="h-[152px] w-[152px] sm:h-[168px] sm:w-[168px]">
        <rect width="180" height="180" fill="#060a12" />
        {/* Actual Rockport road polylines */}
        {EDGE_POLYLINES.map((edge) => {
          const pts = edge.points
            .map((p) => {
              const uv = worldToUv(p.x, p.z);
              return `${(uv.u * 180).toFixed(1)},${(uv.v * 180).toFixed(1)}`;
            })
            .join(' ');
          return (
            <polyline
              key={edge.id}
              points={pts}
              fill="none"
              stroke={
                edge.zoneType === 'basement'
                  ? '#34d399'
                  : edge.isShortcut
                    ? '#f59e0b'
                    : edge.isHighway
                      ? '#38bdf8'
                      : '#334155'
              }
              strokeWidth={edge.isHighway ? 1.8 : 1.15}
              strokeOpacity={edge.isShortcut || edge.zoneType === 'basement' ? 0.85 : 0.65}
            />
          );
        })}

        {/* Territory Radar Ring & Pin */}
        <circle cx={px} cy={py} r="18" fill="rgba(255,46,76,0.16)" stroke="#ff2e4c" strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx={px} cy={py} r="6.5" fill="#ff2e4c" stroke="#ffffff" strokeWidth="1.8" />
        <text x={px} y={py + 3} textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="900">
          {rivalRank}
        </text>
      </svg>
      <div className="mt-1 flex items-center gap-1 text-[9px] font-mono-num font-bold uppercase tracking-wider text-amber-300 text-center">
        <MapPin className="h-3 w-3 shrink-0 text-[#ff2e4c]" />
        <span className="truncate max-w-[155px]">{territoryLabel}</span>
      </div>
    </div>
  );
};

export const BlacklistDashboardModal: React.FC<BlacklistDashboardModalProps> = ({
  career,
  onClose,
  onChallengeRival,
  onLaunchQualifyingRace,
  onTrackRivalGps,
  onPreviewRivalCar,
}) => {
  const [rosterFilter, setRosterFilter] = useState<'all15' | 'top10'>('all15');
  const activeRowRef = useRef<HTMLButtonElement | null>(null);

  // Rank #1 at the top (final boss in player's stolen BMW M3 GTR) down to #15 at the bottom
  const visibleRivals = useMemo(() => {
    const sorted = [...BLACKLIST_RIVALS].sort((a, b) => a.rank - b.rank);
    return rosterFilter === 'top10' ? sorted.filter((r) => r.rank <= 10) : sorted;
  }, [rosterFilter]);

  const initialTargetRank =
    career.currentTargetRank > 0 ? career.currentTargetRank : 1;

  const [selectedRank, setSelectedRank] = useState<number>(initialTargetRank);

  // Scroll active target (#15 at start) into view cleanly on open
  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const selectedRival =
    BLACKLIST_RIVALS.find((r) => r.rank === selectedRank) ??
    visibleRivals[visibleRivals.length - 1] ??
    BLACKLIST_RIVALS[0];

  const spec = getCarSpec(selectedRival.carSpecId);
  const intel = getRivalIntel(selectedRival.rank);
  const reqStatus = evaluateRivalChallengeRequirements(career, selectedRival);
  const isDefeated = career.defeatedRanks.includes(selectedRival.rank);
  const isActiveTarget = career.currentTargetRank === selectedRival.rank;
  const isLockedHigherRank =
    !isDefeated && career.currentTargetRank > 0 && selectedRival.rank < career.currentTargetRank;

  // Sync live 3D garage preview to selected rival's custom car
  useEffect(() => {
    onPreviewRivalCar?.(spec, selectedRival.visuals);
  }, [spec, selectedRival.visuals, onPreviewRivalCar]);

  // Resolve official Boss Race Event for this rival
  const bossEvent: RaceEvent = useMemo(() => {
    const found =
      RACE_EVENTS.find((ev) => selectedRival.bossEvents.includes(ev.id)) ??
      RACE_EVENTS.find((ev) => ev.bossRank === selectedRival.rank) ??
      RACE_EVENTS.find((ev) => ev.district === selectedRival.district) ??
      RACE_EVENTS[0];
    return {
      ...found,
      name: `Blacklist #${selectedRival.rank}: ${selectedRival.name} Showdown`,
      isBossEvent: true,
      bossRank: selectedRival.rank,
      cashReward: intel.winCashReward,
      bountyReward: intel.winRepReward,
      opponentsCount: 1,
    };
  }, [selectedRival, intel]);

  // Find a qualifying street/highway race in the target rival's district so player can earn wins & REP immediately
  const qualifyingRaceEvent: RaceEvent | null = useMemo(() => {
    const candidates = RACE_EVENTS.filter(
      (ev) => !ev.isBossEvent && !ev.isPrologueRazor && ev.unlockRank >= selectedRival.rank,
    );
    const sameDistrict = candidates.find(
      (ev) => ev.district === selectedRival.district && !career.completedEventIds.includes(ev.id),
    );
    return (
      sameDistrict ??
      candidates.find((ev) => !career.completedEventIds.includes(ev.id)) ??
      candidates[0] ??
      null
    );
  }, [selectedRival.rank, selectedRival.district, career.completedEventIds]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-3 sm:p-5 text-white select-none">
      <div className="flex h-full max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden border-2 border-zinc-800 bg-[#080c15] shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
        {/* TOP HEADER BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#0b101c] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="h-6 w-2 -skew-x-12 bg-[#ff2e4c]" />
            <div>
              <h2 className="font-display italic font-black text-xl sm:text-2xl uppercase tracking-wider text-white leading-none">
                ROCKPORT BLACKLIST RIVALS
              </h2>
              <p className="mt-0.5 text-[10px] font-mono-num font-bold uppercase tracking-[0.24em] text-zinc-400">
                DEFEAT RIVALS TO RECLAIM YOUR STOLEN BMW M3 GTR · {career.defeatedRanks.length} DEFEATED
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Persistent REP & Cash Telemetry */}
            <div className="flex items-center gap-3 border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 font-mono-num text-xs">
              <span className="font-black text-cyan-300">
                REP {(career.rep ?? 0).toLocaleString()}
              </span>
              <span className="text-zinc-600">|</span>
              <span className="font-black text-amber-400">
                ${career.cash.toLocaleString()}
              </span>
              <span className="text-zinc-600">|</span>
              <span className="font-bold text-emerald-400">
                {career.discoveredShortcuts?.length ?? 0} SHORTCUTS
              </span>
            </div>

            {/* Full 15 / Top 10 Toggle */}
            <div className="flex border border-zinc-700 bg-zinc-950 p-0.5 text-[10px] font-black uppercase tracking-wider">
              <button
                type="button"
                onClick={() => setRosterFilter('all15')}
                className={`px-2.5 py-1 transition-colors cursor-pointer ${
                  rosterFilter === 'all15' ? 'bg-amber-400 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Full 15 Ladder
              </button>
              <button
                type="button"
                onClick={() => {
                  setRosterFilter('top10');
                  if (selectedRank > 10) setSelectedRank(10);
                }}
                className={`px-2.5 py-1 transition-colors cursor-pointer ${
                  rosterFilter === 'top10' ? 'bg-amber-400 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Top 10
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-[#ff2e4c] hover:text-white cursor-pointer"
              aria-label="Close Blacklist Dashboard"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MAIN SPLIT BODY: Left 15-Rival Ladder (#1 Top -> #15 Bottom) | Right Rival Profile + Live Activity Feed */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* LEFT: 15-Rival Blacklist Ladder (#1 Final Boss at Top -> #15 Starting Target at Bottom) */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-800 bg-[#060911] overflow-y-auto p-3 space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-num uppercase tracking-wider text-zinc-400">
              <span>#1 Summit · Final Boss</span>
              <span>Climb From #15 ↑</span>
            </div>
            {visibleRivals.map((rival) => {
              const rSpec = getCarSpec(rival.carSpecId);
              const rIntel = getRivalIntel(rival.rank);
              const defeated = career.defeatedRanks.includes(rival.rank);
              const selected = rival.rank === selectedRival.rank;
              const isNext = rival.rank === career.currentTargetRank;
              const locked = !defeated && career.currentTargetRank > 0 && rival.rank < career.currentTargetRank;
              const isStolenM3Boss = rival.rank === 1 && !defeated;

              return (
                <button
                  key={rival.rank}
                  ref={isNext ? activeRowRef : undefined}
                  type="button"
                  onClick={() => setSelectedRank(rival.rank)}
                  className={`w-full flex items-center justify-between gap-2.5 border-l-4 border-y border-r px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-l-[#ff2e4c] border-y-zinc-600 border-r-zinc-600 bg-zinc-900/95'
                      : isNext
                        ? 'border-l-amber-400 border-y-amber-400/35 border-r-amber-400/35 bg-amber-950/20 hover:bg-amber-950/35'
                        : defeated
                          ? 'border-l-emerald-400/70 border-y-zinc-800/80 border-r-zinc-800/80 bg-zinc-950/60 hover:bg-zinc-900/70'
                          : isStolenM3Boss
                            ? 'border-l-[#ff2e4c]/80 border-y-[#ff2e4c]/25 border-r-[#ff2e4c]/25 bg-[#16080d] hover:bg-[#1e0b12]'
                            : 'border-l-zinc-800 border-y-zinc-800/70 border-r-zinc-800/70 bg-zinc-950/80 opacity-80 hover:opacity-100 hover:bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center font-mono-num text-sm font-black italic ${
                        rival.rank === 1
                          ? 'bg-[#ff2e4c] text-white'
                          : isNext
                            ? 'bg-amber-400 text-black'
                            : defeated
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      #{rival.rank}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-display italic font-black text-sm uppercase tracking-wide text-white truncate">
                          {rival.name}
                        </span>
                        {isNext && (
                          <span className="bg-amber-400 px-1.5 py-0.2 text-[8px] font-black uppercase text-black">
                            ACTIVE TARGET
                          </span>
                        )}
                        {isStolenM3Boss && (
                          <span className="bg-[#ff2e4c] px-1.5 py-0.2 text-[8px] font-black uppercase text-white">
                            YOUR M3 GTR
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono-num text-zinc-400 truncate">
                        {rSpec.brand} {rSpec.name} · {rIntel.territoryLabel}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {defeated ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : locked ? (
                      <Lock className="h-3.5 w-3.5 text-zinc-500" />
                    ) : (
                      <span
                        className="block h-2.5 w-2.5 rounded-full border border-white/40"
                        style={{ backgroundColor: rival.visuals.paintColor }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: Selected Rival Dossier, Live World Activity Feed, Map Pin & Challenge Milestones */}
          <div className="lg:col-span-8 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#080c15]">
            {/* Top Dossier Identity Banner */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="-skew-x-12 bg-[#ff2e4c] px-2.5 py-0.5 font-mono-num text-xs font-black text-white">
                    <span className="skew-x-12 inline-block">BLACKLIST #{selectedRival.rank}</span>
                  </span>
                  <span className="text-[11px] font-mono-num font-bold uppercase tracking-[0.2em] text-amber-400">
                    {intel.territoryLabel}
                  </span>
                  {selectedRival.rank === 1 && !isDefeated && (
                    <span className="border border-[#ff2e4c] bg-[#ff2e4c]/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
                      FINAL BOSS · DRIVING YOUR STOLEN BMW M3 GTR
                    </span>
                  )}
                  {isActiveTarget && (
                    <span className="border border-amber-400/60 bg-amber-400/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                      UNLOCKED TARGET
                    </span>
                  )}
                  {isLockedHigherRank && (
                    <span className="border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                      LOCKED · BEAT #{selectedRival.rank + 1} FIRST
                    </span>
                  )}
                  {isDefeated && (
                    <span className="border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      DEFEATED
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 font-display italic font-black text-3xl sm:text-4xl uppercase tracking-tight text-white leading-none">
                  {selectedRival.name}
                  <span className="ml-2.5 text-sm font-mono-num not-italic font-bold text-zinc-400">
                    “{selectedRival.alias}”
                  </span>
                </h3>
                <p className="mt-2 max-w-2xl text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {selectedRival.bio}
                </p>
                <p className="mt-1 text-xs italic text-amber-300/90">“{selectedRival.quote}”</p>
              </div>

              {/* Win Reward Card */}
              <div className="-skew-x-6 border border-amber-400/45 bg-amber-500/10 px-4 py-2.5 text-right shrink-0">
                <div className="skew-x-6">
                  <div className="text-[9px] font-mono-num font-black uppercase tracking-[0.22em] text-amber-300">
                    SHOWDOWN REWARD
                  </div>
                  <div className="mt-0.5 font-mono-num text-lg font-black text-white">
                    ${intel.winCashReward.toLocaleString()}
                  </div>
                  <div className="font-mono-num text-[11px] font-bold text-cyan-300">
                    +{intel.winRepReward.toLocaleString()} REP · PINK SLIP
                  </div>
                </div>
              </div>
            </div>

            {/* LIVE WORLD ACTIVITY PREVIEW ("What They're Doing Right Now") + Territory Pin */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-cyan-400">
                  <Crosshair className="h-4 w-4 text-[#ff2e4c]" />
                  WHAT THEY&apos;RE DOING RIGHT NOW
                </div>
                <span className="text-[11px] font-medium text-zinc-300">
                  {intel.activityHeadline}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-8">
                  <LiveActivityCanvas
                    kind={intel.liveActivityKind}
                    primaryColor={selectedRival.visuals.paintColor}
                    secondaryColor={selectedRival.visuals.secondaryColor}
                    cameraTag={intel.cameraTag}
                    statusLabel={intel.activityStatus}
                  />
                </div>
                <div className="md:col-span-4 flex flex-col justify-between gap-2">
                  <RivalTerritoryMiniMap
                    rivalRank={selectedRival.rank}
                    territoryLabel={intel.territoryLabel}
                  />
                </div>
              </div>
            </div>

            {/* SIGNATURE CAR SPECS + CHALLENGE REQUIREMENTS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Signature Car Dossier */}
              <div className="border border-zinc-800 bg-zinc-950/90 p-4">
                <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
                  <div className="flex items-center gap-2">
                    <BrandLogo brand={spec.brand} size={22} />
                    <div>
                      <div className="text-[10px] font-mono-num uppercase tracking-wider text-zinc-400">
                        SIGNATURE RIDE
                      </div>
                      <div className="font-display italic font-black text-base uppercase text-white leading-none">
                        {spec.brand} {spec.name}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 border border-white/40"
                      style={{ backgroundColor: selectedRival.visuals.paintColor }}
                      title="Primary Paint"
                    />
                    <span
                      className="h-4 w-4 border border-white/40"
                      style={{ backgroundColor: selectedRival.visuals.secondaryColor }}
                      title="Livery Accent"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  {[
                    {
                      label: 'TOP SPEED',
                      val: `${Math.round(spec.baseTopSpeed * 1.609)} KM/H`,
                      pct: Math.min(100, (spec.baseTopSpeed / 248) * 100),
                      color: 'bg-cyan-400',
                    },
                    {
                      label: 'ACCELERATION',
                      val: `${spec.baseAccel}/100`,
                      pct: spec.baseAccel,
                      color: 'bg-amber-400',
                    },
                    {
                      label: 'HANDLING',
                      val: `${spec.baseHandling}/100`,
                      pct: spec.baseHandling,
                      color: 'bg-emerald-400',
                    },
                  ].map((stat) => (
                    <div key={stat.label}>
                      <div className="mb-1 flex justify-between font-mono-num text-[10px]">
                        <span className="font-bold text-zinc-400">{stat.label}</span>
                        <span className="font-black text-white">{stat.val}</span>
                      </div>
                      <div className="h-1.5 w-full bg-zinc-800">
                        <div className={`h-full ${stat.color}`} style={{ width: `${stat.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Challenge Milestones */}
              <div className="border border-zinc-800 bg-zinc-950/90 p-4">
                <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-amber-400">
                    <Trophy className="h-4 w-4" />
                    CHALLENGE REQUIREMENTS
                  </div>
                  <span className="font-mono-num text-[11px] font-black text-cyan-300">
                    {reqStatus.completedCount} / {reqStatus.requirements.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {reqStatus.requirements.map((req) => (
                    <div key={req.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`flex items-center gap-1.5 font-semibold ${
                            req.met ? 'text-emerald-300' : 'text-zinc-200'
                          }`}
                        >
                          {req.met ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Gauge className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          )}
                          {req.label}
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-zinc-400 shrink-0">
                          {req.currentText}
                        </span>
                      </div>
                      <div className="h-1 w-full bg-zinc-800">
                        <div
                          className={`h-full ${req.met ? 'bg-emerald-400' : 'bg-amber-400'}`}
                          style={{ width: `${Math.round(req.progress * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ACTION FOOTER: Strict Ladder Lock for #14..#1 | Qualifying Race & Boss Challenge for Active Target */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  const pos = getRivalMapPosition(selectedRival.rank);
                  onTrackRivalGps(
                    selectedRival,
                    pos.x,
                    pos.z,
                    `#${selectedRival.rank} ${selectedRival.name} (${intel.territoryLabel})`,
                  );
                }}
                className="-skew-x-6 border border-cyan-400/70 bg-cyan-500/15 px-4 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-cyan-200 transition-colors hover:bg-cyan-400 hover:text-black cursor-pointer"
              >
                <span className="skew-x-6 flex items-center gap-2">
                  <Navigation className="h-4 w-4" />
                  Track &amp; Drive to Territory
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {isLockedHigherRank ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedRank(career.currentTargetRank)}
                      className="-skew-x-6 border border-amber-400/70 bg-amber-400/15 px-4 py-2.5 text-xs font-black uppercase tracking-[0.16em] text-amber-300 hover:bg-amber-400 hover:text-black cursor-pointer"
                    >
                      <span className="skew-x-6 flex items-center gap-1.5">
                        <Flame className="h-3.5 w-3.5" />
                        Go to Active Target #{career.currentTargetRank}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled
                      className="-skew-x-6 border border-zinc-700 bg-zinc-900 px-5 py-3 text-xs font-black uppercase tracking-[0.18em] text-zinc-500 cursor-not-allowed"
                    >
                      <span className="skew-x-6 flex items-center gap-2">
                        <Lock className="h-4 w-4" />
                        Locked · Beat #{selectedRival.rank + 1} First
                      </span>
                    </button>
                  </>
                ) : (
                  <>
                    {isActiveTarget && !reqStatus.allMet && qualifyingRaceEvent && onLaunchQualifyingRace && (
                      <button
                        type="button"
                        onClick={() => onLaunchQualifyingRace(qualifyingRaceEvent)}
                        className="-skew-x-6 border border-emerald-400/70 bg-emerald-500/15 px-4 py-3 text-xs font-black uppercase tracking-[0.16em] text-emerald-300 hover:bg-emerald-400 hover:text-black cursor-pointer"
                      >
                        <span className="skew-x-6 flex items-center gap-2">
                          <Flame className="h-4 w-4" />
                          Run Street Race (Earn Wins &amp; REP)
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onChallengeRival(selectedRival, bossEvent)}
                      className={`-skew-x-6 px-6 py-3 text-xs font-black uppercase tracking-[0.2em] transition-transform hover:scale-[1.02] cursor-pointer ${
                        reqStatus.allMet || isDefeated
                          ? 'bg-gradient-to-r from-[#ff2e4c] to-amber-500 text-white shadow-[0_0_26px_rgba(255,46,76,0.45)]'
                          : 'border border-amber-400 bg-amber-400/90 text-black hover:bg-amber-300'
                      }`}
                    >
                      <span className="skew-x-6 flex items-center gap-2">
                        {reqStatus.allMet ? (
                          <Swords className="h-4 w-4" />
                        ) : (
                          <ShieldAlert className="h-4 w-4" />
                        )}
                        {isDefeated
                          ? `Rematch #${selectedRival.rank} ${selectedRival.name}`
                          : reqStatus.allMet
                            ? `Challenge Boss #${selectedRival.rank}`
                            : `Challenge #${selectedRival.rank} (Early Callout)`}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
