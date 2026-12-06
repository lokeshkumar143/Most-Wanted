import { useMemo } from 'react';
import {
  Flag,
  Map as MapIcon,
  ShieldAlert,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { getCustomRockportMapUrl } from '../game/mapRenderer';
import { WORLD_SIZE, worldToUv } from '../game/rockportGraph';
import type { CareerState, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  career: CareerState;
  muted: boolean;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onOpenSafehouse: (
    tab: 'blacklist' | 'garage' | 'performance' | 'body' | 'dealership' | 'challenges' | 'rapsheet',
  ) => void;
  onTriggerPursuit: () => void;
  onInteractPrompt: (prompt: NonNullable<HudSnapshot['nearbyPrompt']>) => void;
  onCancelActivity: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

function formatDist(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${meters}m`;
}

function getCardinalHeading(rad: number): string {
  const deg = (((rad * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  return dirs[Math.round(deg / 45) % 8];
}

function ordinalPos(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export function GameHud({
  hud,
  career,
  muted,
  onToggleMute,
  onOpenMap,
  onOpenSafehouse,
  onTriggerPursuit,
  onInteractPrompt,
  onCancelActivity,
}: GameHudProps) {
  const customMapUrl = useMemo(() => getCustomRockportMapUrl(), []);
  const activeCar =
    career.ownedCars.find((c) => c.instanceId === career.activeCarId) || career.ownedCars[0];
  const displayHeat =
    hud.pursuit.stage !== 'none' ? hud.pursuit.heatLevel : activeCar.heatLevel || 1;

  // --- NEXT-GEN SUPERCAR DIGITAL COCKPIT MATH ---
  const rpmRatio = Math.min(1, Math.max(0, hud.rpm / 8200));
  const totalRpmBars = 24;
  const litRpmBars = Math.round(rpmRatio * totalRpmBars);

  // --- WIDE-VIEW RECTANGULAR GPS NAVIGATOR MATH (10 x 10 km Open World) ---
  const mapW = 212;
  const mapH = 148;
  const mapCx = mapW / 2;
  const mapCy = mapH * 0.58; // Slight forward look-ahead bias like modern Forza/GPS nav!
  const mapImageSize = 2400;
  const pixelsPerMeter = mapImageSize / WORLD_SIZE;
  const cosH = Math.cos(hud.playerHeading);
  const sinH = Math.sin(hud.playerHeading);

  const projectToMinimap = (wx: number, wz: number, clampToBox = true) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    const rx = -(dx * cosH - dz * sinH);
    const rz = -(dx * sinH + dz * cosH);
    let mx = rx * pixelsPerMeter;
    let my = rz * pixelsPerMeter;
    if (clampToBox) {
      mx = Math.max(-mapCx + 10, Math.min(mapW - mapCx - 10, mx));
      my = Math.max(-mapCy + 10, Math.min(mapH - mapCy - 10, my));
    }
    return { x: mapCx + mx, y: mapCy + my };
  };

  const { u: playerMapU, v: playerMapV } = worldToUv(hud.playerX, hud.playerZ);
  const mapOffsetX = mapCx - playerMapU * mapImageSize;
  const mapOffsetY = mapCy - playerMapV * mapImageSize;
  const mapRotateDeg = (hud.playerHeading * 180) / Math.PI - 180;

  const routePolylinePoints =
    hud.activeRoutePoints && hud.activeRoutePoints.length >= 2
      ? hud.activeRoutePoints
          .map((pt) => {
            const p = projectToMinimap(pt.x, pt.z, false);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const radarSegments = 16;
  const litRadar = Math.round(hud.radarProximity * (radarSegments / 2));
  const highSpeedRatio = Math.min(1, Math.max(0, (hud.speedKmh - 165) / 160));
  const compassLabel = getCardinalHeading(hud.playerHeading);

  const airflow = hud.airflowIntensity ?? 0;
  const shiftFlash = hud.shiftFlash ?? 0;
  const nearRedline = hud.rpm >= 7150;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Subtle High-Speed Aerodynamic Peripheral Vignette & Airflow Edge Lines */}
      {(highSpeedRatio > 0.08 || airflow > 0.14) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 ${Math.round(52 + Math.max(highSpeedRatio, airflow) * 95)}px rgba(7, 9, 14, ${(
              0.22 +
              Math.max(highSpeedRatio, airflow) * 0.36
            ).toFixed(2)})`,
          }}
        />
      )}
      {airflow > 0.18 && (
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden"
          style={{ opacity: Math.min(0.55, (airflow - 0.16) * 0.72) }}
        >
          <div
            className="absolute inset-y-0 left-0 w-24"
            style={{
              background:
                'repeating-linear-gradient(172deg, rgba(216,243,255,0.22) 0px, rgba(216,243,255,0.22) 1px, transparent 1px, transparent 22px)',
              maskImage: 'linear-gradient(to right, black, transparent)',
              WebkitMaskImage: 'linear-gradient(to right, black, transparent)',
            }}
          />
          <div
            className="absolute inset-y-0 right-0 w-24"
            style={{
              background:
                'repeating-linear-gradient(8deg, rgba(216,243,255,0.22) 0px, rgba(216,243,255,0.22) 1px, transparent 1px, transparent 22px)',
              maskImage: 'linear-gradient(to left, black, transparent)',
              WebkitMaskImage: 'linear-gradient(to left, black, transparent)',
            }}
          />
        </div>
      )}

      {/* TOP BAR: Left Compact Command Strip | Center Telemetry & Police Scanner | Right Live Location & Signal Pod */}
      <div className="relative flex items-start justify-between gap-4">
        {/* Top-Left Sleek Glass-Free Dark Slate Action Strip */}
        <div className="pointer-events-auto flex items-center bg-[#0a0d14]/88 border border-white/12 rounded-lg overflow-hidden divide-x divide-white/10">
          <button
            onClick={onOpenMap}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#f8fafc] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
            title="World Map (Tab)"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#ff2e4c]" />
            <span>Map</span>
          </button>
          {!hud.race && hud.pursuit.stage === 'none' && (
            <>
              <button
                onClick={() => onOpenSafehouse('blacklist')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 text-[#c8ff00]" />
                <span>Blacklist</span>
              </button>
              <button
                onClick={() => onOpenSafehouse('garage')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5 text-sky-400" />
                <span>Garage</span>
              </button>
              <button
                onClick={onTriggerPursuit}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-300 hover:text-white hover:bg-[#ff2e4c]/20 transition-colors cursor-pointer whitespace-nowrap"
                title="Start Police Pursuit (P)"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#ff2e4c]" />
                <span>Pursuit</span>
              </button>
            </>
          )}
          {(hud.race || hud.pursuit.stage !== 'none') && !hud.race?.isPrologueSabotage && (
            <button
              onClick={onCancelActivity}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-[#ff2e4c]/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Exit Event</span>
            </button>
          )}
          <button
            onClick={onToggleMute}
            className="px-2.5 py-2 text-[#cbd5e1] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#ff2e4c]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* TOP-CENTER: Sleek Linear Police Radar Scanner + Dynamic Race/Pursuit/Alert Banner */}
        <div className="flex flex-col items-center gap-2 max-w-[520px] flex-1">
          {/* Linear Motorsport Police Proximity Scanner */}
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#0a0d14]/88 border border-white/12 rounded-lg">
            <span className="text-[10px] font-mono-num font-bold tracking-wider text-[#94a3b8]">
              {compassLabel}
            </span>
            <div className="flex items-center gap-[3px]">
              {Array.from({ length: radarSegments }).map((_, i) => {
                const distFromCenter =
                  i < radarSegments / 2 ? radarSegments / 2 - 1 - i : i - radarSegments / 2;
                const lit = distFromCenter < litRadar;
                return (
                  <span
                    key={`rad_${i}`}
                    className="w-[5px] h-[6px] rounded-[1px]"
                    style={{
                      backgroundColor: lit
                        ? distFromCenter >= 5
                          ? '#ff2e4c'
                          : '#38bdf8'
                        : 'rgba(148, 163, 184, 0.22)',
                    }}
                  />
                );
              })}
            </div>
            <span
              className={`text-[10px] font-mono-num font-bold ${
                hud.radarProximity > 0.5
                  ? 'text-[#ff2e4c]'
                  : hud.radarProximity > 0.08
                    ? 'text-sky-400'
                    : 'text-[#64748b]'
              }`}
            >
              {hud.radarProximity > 0.08 ? 'PD' : 'CLR'}
            </span>
          </div>

          {/* Active Race Telemetry Bar */}
          {hud.race && (
            <div className="w-full bg-[#0a0d14]/92 border border-white/14 rounded-xl px-4 py-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  {!hud.race.isFinalEscape && !hud.race.isChallenge && hud.race.type !== 'tollbooth' && (
                    <span className="font-display italic font-extrabold text-2xl leading-none text-[#ff2e4c]">
                      {ordinalPos(hud.race.position)}
                      <span className="text-sm text-[#94a3b8] not-italic">/{hud.race.totalRacers}</span>
                    </span>
                  )}
                  <span className="font-display font-bold text-base tracking-wide text-white uppercase truncate">
                    {hud.race.eventName}
                  </span>
                </div>
                <span className="font-mono-num font-bold text-sm text-[#c8ff00] shrink-0">
                  {hud.race.type === 'tollbooth'
                    ? `${hud.race.timeRemainingSec.toFixed(1)}s`
                    : formatTime(hud.race.elapsedSec)}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-4 text-xs font-mono-num text-[#cbd5e1]">
                {hud.race.isFinalEscape ? (
                  <>
                    <span className="text-[#ff2e4c] font-bold">FINAL ESCAPE · OLD ROCKPORT BRIDGE</span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : hud.race.isChallenge && hud.race.challengeObjectiveText ? (
                  <>
                    <span className="truncate text-sky-300">{hud.race.challengeObjectiveText}</span>
                    <span className="text-[#c8ff00] shrink-0">{hud.race.challengeProgressText}</span>
                  </>
                ) : hud.race.type === 'speedtrap' ? (
                  <>
                    <span>TOTAL {hud.race.speedtrapTotalMph} MPH</span>
                    <span className="text-[#94a3b8]">RIVAL {hud.race.bestSpeedtrapRivalMph} MPH</span>
                  </>
                ) : hud.race.type === 'tollbooth' ? (
                  <>
                    <span>
                      TOLL {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                    </span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                ) : (
                  <>
                    {(hud.race.type === 'circuit' || hud.race.type === 'knockout') && (
                      <span>
                        LAP {hud.race.lap}/{hud.race.totalLaps}
                      </span>
                    )}
                    <span>
                      CHECKPOINT {hud.race.checkpointIndex}/{hud.race.totalCheckpoints}
                    </span>
                    <span className="text-[#c8ff00]">{formatDist(hud.race.distanceToGoalM)}</span>
                  </>
                )}
              </div>

              {hud.race.type === 'drag' && (
                <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] font-mono-num">
                  <span
                    className={
                      hud.race.dragShiftZone === 'perfect'
                        ? 'text-[#c8ff00] font-bold'
                        : hud.race.dragShiftZone === 'overrev'
                          ? 'text-[#ff2e4c] font-bold'
                          : 'text-sky-300'
                    }
                  >
                    {hud.race.dragShiftFeedback ||
                      (hud.race.dragShiftZone === 'perfect'
                        ? 'SHIFT UP NOW [E] — OPTIMAL'
                        : hud.race.dragShiftZone === 'overrev'
                          ? 'REDLINE — SHIFT [E]'
                          : 'HOLD W · PRESS [E] TO SHIFT')}
                  </span>
                  <span className="text-[#94a3b8]">GEAR {hud.gear}/6</span>
                </div>
              )}
            </div>
          )}

          {/* Active Police Pursuit Telemetry Card */}
          {hud.pursuit.stage !== 'none' && (
            <div className="w-full bg-[#120b10]/94 border border-[#ff2e4c]/50 rounded-xl px-4 py-2.5">
              <div className="flex items-center justify-between gap-3 text-xs font-mono-num">
                <div className="flex items-center gap-2">
                  <span className="font-display italic font-extrabold text-base text-[#ff2e4c] tracking-wide">
                    HEAT {hud.pursuit.heatLevel}
                  </span>
                  <span className="text-white/25">/</span>
                  <span
                    className={
                      hud.pursuit.stage === 'cooldown'
                        ? 'text-sky-400 font-bold'
                        : hud.pursuit.stage === 'evade'
                          ? 'text-[#c8ff00] font-bold'
                          : 'text-white font-bold'
                    }
                  >
                    {hud.pursuit.stage === 'cooldown'
                      ? hud.pursuit.inHidingSpot
                        ? 'HIDDEN — FAST COOLDOWN'
                        : 'COOLDOWN'
                      : hud.pursuit.stage === 'evade'
                        ? 'EVADING'
                        : 'ACTIVE PURSUIT'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[#e2e8f0]">
                  <span className="text-[#c8ff00]">{hud.pursuit.bounty.toLocaleString()} BTY</span>
                  <span className="text-white/25">·</span>
                  <span>${hud.pursuit.costToState.toLocaleString()}</span>
                  <span className="text-white/25">·</span>
                  <span>{hud.pursuit.activeCops} PD</span>
                </div>
              </div>

              <div className="mt-2 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                {hud.pursuit.stage === 'cooldown' ? (
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.round(hud.pursuit.cooldownProgress * 100)}%` }}
                  />
                ) : hud.pursuit.bustedProgress > 0.02 ? (
                  <div
                    className="h-full bg-[#ff2e4c]"
                    style={{ width: `${Math.round(hud.pursuit.bustedProgress * 100)}%` }}
                  />
                ) : (
                  <div
                    className="h-full bg-[#c8ff00]"
                    style={{ width: `${Math.round(hud.pursuit.evadeProgress * 100)}%` }}
                  />
                )}
              </div>

              {hud.pursuit.radioMessage && (
                <div className="mt-1.5 text-[11px] text-[#cbd5e1] truncate">
                  {hud.pursuit.radioMessage}
                </div>
              )}
            </div>
          )}

          {/* Crisp Motorsport Event Notification Banner */}
          {hud.bannerText && (
            <div
              className={`px-4 py-1.5 rounded-lg font-display italic font-bold text-base tracking-wider uppercase border ${
                hud.bannerTone === 'red'
                  ? 'bg-[#220a10]/95 border-[#ff2e4c]/70 text-rose-100'
                  : hud.bannerTone === 'cyan'
                    ? 'bg-[#081b26]/95 border-sky-400/65 text-sky-100'
                    : hud.bannerTone === 'emerald'
                      ? 'bg-[#101e0b]/95 border-[#c8ff00]/65 text-lime-100'
                      : 'bg-[#131722]/95 border-white/25 text-white'
              }`}
            >
              {hud.bannerText}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Live Location, Tunnel & Active Traffic Signal Pod */}
        <div className="flex items-start gap-2">
          {hud.nearbySignal && (
            <div className="flex flex-col items-center gap-1 px-1.5 py-2 bg-[#0a0d14]/92 border border-white/15 rounded-lg">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: hud.nearbySignal === 'red' ? '#ff2e4c' : '#26141a',
                  boxShadow: hud.nearbySignal === 'red' ? '0 0 8px #ff2e4c' : 'none',
                }}
              />
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: hud.nearbySignal === 'yellow' ? '#facc15' : '#292310',
                  boxShadow: hud.nearbySignal === 'yellow' ? '0 0 8px #facc15' : 'none',
                }}
              />
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: hud.nearbySignal === 'green' ? '#c8ff00' : '#182411',
                  boxShadow: hud.nearbySignal === 'green' ? '0 0 8px #c8ff00' : 'none',
                }}
              />
            </div>
          )}

          <div className="text-right px-3.5 py-2 bg-[#0a0d14]/88 border border-white/12 rounded-lg">
            <div className="flex items-center justify-end gap-2 text-[11px] font-mono-num text-[#94a3b8]">
              {hud.inTunnel && <span className="text-sky-400 font-bold">TUNNEL</span>}
              {hud.inTunnel && <span className="text-white/25">·</span>}
              <span className="text-[#f8fafc] font-semibold">{hud.districtName}</span>
            </div>
            <div className="font-display italic font-bold text-lg tracking-wide text-white leading-tight mt-0.5">
              {hud.areaName}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Wide Rectangular GPS Navigator (Left) | Contextual Prompt (Center) | Digital Supercar Cockpit (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* BOTTOM-LEFT: NEXT-GEN WIDE RECTANGULAR GPS NAVIGATOR + HEAT METER */}
        <div className="flex flex-col gap-2 pointer-events-auto">
          <button
            onClick={onOpenMap}
            title="Open 10 × 10 km Rockport World Map (Tab)"
            className="relative rounded-xl overflow-hidden bg-[#0a0d14] border border-white/18 hover:border-[#ff2e4c]/70 transition-colors cursor-pointer shadow-2xl"
            style={{ width: mapW, height: mapH }}
          >
            {/* Rotating Real 10x10 km Rockport Map */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                transform: `rotate(${mapRotateDeg}deg)`,
                transformOrigin: `${mapCx}px ${mapCy}px`,
              }}
            >
              <img
                src={customMapUrl}
                alt=""
                style={{
                  position: 'absolute',
                  width: mapImageSize,
                  height: mapImageSize,
                  maxWidth: 'none',
                  left: mapOffsetX,
                  top: mapOffsetY,
                  filter: 'contrast(1.08) saturate(0.95)',
                }}
              />
            </div>

            {/* Precision SVG Overlay */}
            <svg width={mapW} height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} className="absolute inset-0 pointer-events-none">
              {routePolylinePoints && (
                <>
                  <polyline
                    points={routePolylinePoints}
                    fill="none"
                    stroke="rgba(255, 46, 76, 0.38)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={routePolylinePoints}
                    fill="none"
                    stroke="#ff2e4c"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}

              {hud.minimap.map((m, idx) => {
                const pt = projectToMinimap(m.x, m.z);
                if (m.kind === 'cop' || m.kind === 'rhino') {
                  return (
                    <circle
                      key={`mm_${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={m.kind === 'rhino' ? 4.5 : 3.6}
                      fill="#ff2e4c"
                      stroke="#38bdf8"
                      strokeWidth="1.5"
                    />
                  );
                }
                if (m.kind === 'racer') {
                  return (
                    <circle
                      key={`mm_${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="3.8"
                      fill="#c8ff00"
                      stroke="#07090e"
                      strokeWidth="1.2"
                    />
                  );
                }
                if (m.kind === 'checkpoint' || m.kind === 'bridge') {
                  return (
                    <rect
                      key={`mm_${idx}`}
                      x={pt.x - 4.5}
                      y={pt.y - 4.5}
                      width="9"
                      height="9"
                      rx="2"
                      fill="none"
                      stroke={m.kind === 'bridge' ? '#ff2e4c' : '#c8ff00'}
                      strokeWidth="2.2"
                    />
                  );
                }
                if (m.kind === 'accident') {
                  return (
                    <g key={`mm_${idx}`} transform={`translate(${pt.x}, ${pt.y})`}>
                      <polygon points="0,-5.5 5.5,4.5 -5.5,4.5" fill="#facc15" stroke="#ff2e4c" strokeWidth="1.4" />
                      <rect x="-0.7" y="-2.5" width="1.4" height="3.8" fill="#07090e" />
                      <rect x="-0.7" y="2" width="1.4" height="1.4" fill="#07090e" />
                    </g>
                  );
                }
                if (m.kind === 'hide') {
                  return <circle key={`mm_${idx}`} cx={pt.x} cy={pt.y} r="4.2" fill="#38bdf8" />;
                }
                if (m.kind === 'breaker') {
                  return (
                    <rect
                      key={`mm_${idx}`}
                      x={pt.x - 4}
                      y={pt.y - 4}
                      width="8"
                      height="8"
                      transform={`rotate(45 ${pt.x} ${pt.y})`}
                      fill="#facc15"
                      stroke="#07090e"
                      strokeWidth="1"
                    />
                  );
                }
                if (m.kind === 'safehouse') {
                  return (
                    <circle key={`mm_${idx}`} cx={pt.x} cy={pt.y} r="4.5" fill="#38bdf8" stroke="#07090e" strokeWidth="1.3" />
                  );
                }
                return (
                  <circle key={`mm_${idx}`} cx={pt.x} cy={pt.y} r="3.8" fill="#c8ff00" stroke="#07090e" strokeWidth="1.2" />
                );
              })}

              {/* Center Crisp White/Crimson Player Chevron */}
              <polygon
                points={`${mapCx},${mapCy - 8} ${mapCx - 5.5},${mapCy + 6} ${mapCx},${mapCy + 3} ${mapCx + 5.5},${mapCy + 6}`}
                fill="#ffffff"
                stroke="#ff2e4c"
                strokeWidth="1.6"
              />
            </svg>

            {/* Discreet Corner Telemetry Tag */}
            <div className="absolute bottom-1.5 right-2 text-[10px] font-mono-num text-white/75 bg-[#07090e]/80 px-1.5 py-0.5 rounded">
              TAB · 10KM
            </div>
          </button>

          {/* Segmented Heat Level Strip */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#0a0d14]/88 border border-white/12 rounded-lg">
            <span className="text-[11px] font-mono-num font-bold text-[#94a3b8]">HEAT</span>
            <div className="flex items-center gap-1 flex-1 justify-end">
              {[1, 2, 3, 4, 5, 6].map((lvl) => (
                <span
                  key={lvl}
                  className="h-1.5 w-5 rounded-[1px]"
                  style={{
                    backgroundColor:
                      lvl <= displayHeat
                        ? lvl >= 5
                          ? '#ff2e4c'
                          : lvl >= 3
                            ? '#f97316'
                            : '#facc15'
                        : 'rgba(148, 163, 184, 0.18)',
                  }}
                />
              ))}
              <span className="ml-1.5 text-xs font-mono-num font-bold text-white">x{displayHeat}</span>
            </div>
          </div>
        </div>

        {/* BOTTOM-CENTER: Contextual Interact Prompt */}
        <div className="flex flex-col items-center mb-1">
          {hud.nearbyPrompt && (
            <button
              onClick={() => onInteractPrompt(hud.nearbyPrompt!)}
              className="pointer-events-auto flex items-center gap-3 px-5 py-3 bg-[#0a0d14]/94 hover:bg-[#131924] border border-[#ff2e4c]/70 rounded-xl text-left transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-md bg-[#ff2e4c] text-white font-mono-num font-bold text-xs flex items-center justify-center shrink-0">
                E
              </span>
              <div>
                <div className="font-display italic font-bold text-lg text-white uppercase leading-none">
                  {hud.nearbyPrompt.title}
                </div>
                <div className="text-xs text-[#94a3b8] mt-0.5">{hud.nearbyPrompt.subtitle}</div>
              </div>
            </button>
          )}
        </div>

        {/* BOTTOM-RIGHT: NEXT-GEN DIGITAL SUPERCAR TELEMETRY COCKPIT */}
        <div
          className="bg-[#0a0d14]/92 border rounded-2xl px-5 py-4 min-w-[276px] shadow-2xl transition-colors duration-100"
          style={{
            borderColor:
              shiftFlash > 0.25
                ? 'rgba(200, 255, 0, 0.65)'
                : nearRedline
                  ? 'rgba(255, 46, 76, 0.6)'
                  : 'rgba(255, 255, 255, 0.14)',
          }}
        >
          {/* Top Swept Segmented LED RPM Tachometer Strip + Redline Shift Indicator */}
          <div className="flex items-center justify-between text-[9px] font-mono-num mb-1">
            <span className="text-slate-400">
              RPM <span className="text-white font-semibold">{hud.rpm.toLocaleString()}</span>
            </span>
            <span
              className={`font-bold tracking-wider ${
                shiftFlash > 0.2
                  ? 'text-[#c8ff00]'
                  : nearRedline
                    ? 'text-[#ff2e4c]'
                    : 'text-slate-500'
              }`}
            >
              {shiftFlash > 0.2 ? 'SHIFT' : nearRedline ? 'REDLINE' : '8.2K MAX'}
            </span>
          </div>
          <div className="flex items-end gap-[3px] h-6 mb-2.5">
            {Array.from({ length: totalRpmBars }).map((_, i) => {
              const active = i < litRpmBars;
              const isRedline = i >= 19;
              const isWarn = i >= 14 && i < 19;
              const barHeight = 9 + Math.round((i / (totalRpmBars - 1)) * 15);
              return (
                <span
                  key={`rpm_${i}`}
                  className="flex-1 rounded-[1px]"
                  style={{
                    height: barHeight,
                    backgroundColor: active
                      ? shiftFlash > 0.35
                        ? '#c8ff00'
                        : isRedline
                          ? '#ff2e4c'
                          : isWarn
                            ? '#f59e0b'
                            : '#f8fafc'
                      : 'rgba(148, 163, 184, 0.16)',
                  }}
                />
              );
            })}
          </div>

          {/* Main Giant Italic Speedometer + Tactile Racing Crimson Gear Box */}
          <div className="flex items-end justify-between gap-4">
            <div className="flex items-baseline gap-2">
              <span className="font-display italic font-extrabold text-6xl leading-[0.86] tracking-tight text-white font-mono-num">
                {String(hud.speedKmh).padStart(3, '0')}
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-[11px] font-mono-num font-bold text-[#94a3b8]">KM/H</span>
                <span className="text-[10px] font-mono-num text-[#38bdf8] mt-0.5">
                  {hud.aeroForceKn.toFixed(1)} kN AIR
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[9px] font-mono-num text-[#94a3b8] mb-0.5">
                {hud.isShifting ? 'CLUTCH' : 'GEAR'}
              </span>
              <div
                className="w-11 h-11 rounded-lg font-display italic font-extrabold text-3xl flex items-center justify-center leading-none transition-transform duration-100"
                style={{
                  backgroundColor: shiftFlash > 0.25 ? '#c8ff00' : '#ff2e4c',
                  color: shiftFlash > 0.25 ? '#07090e' : '#ffffff',
                  transform: shiftFlash > 0.25 ? 'scale(1.12)' : 'scale(1)',
                }}
              >
                {hud.gear === 0 ? 'R' : hud.gear}
              </div>
            </div>
          </div>

          {/* Triple Horizontal Telemetry Strip: N2O Boost | Focus | Speed Air Force */}
          <div className="mt-3.5 pt-3 border-t border-white/10 grid grid-cols-3 gap-2.5">
            <div>
              <div className="flex items-center justify-between text-[9px] font-mono-num mb-1">
                <span className="text-[#c8ff00] font-bold">N2O</span>
                <span className="text-[#94a3b8]">{Math.round(hud.nitrous * 100)}%</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#c8ff00]"
                  style={{ width: `${Math.round(hud.nitrous * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[9px] font-mono-num mb-1">
                <span className={hud.speedbreakerActive ? 'text-white font-bold' : 'text-sky-400 font-bold'}>
                  FOCUS
                </span>
                <span className="text-[#94a3b8]">{Math.round(hud.speedbreaker * 100)}%</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${Math.round(hud.speedbreaker * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[9px] font-mono-num mb-1">
                <span className="text-slate-200 font-bold">AIRFORCE</span>
                <span className="text-[#94a3b8]">{Math.round(airflow * 100)}%</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#e0f2fe]"
                  style={{ width: `${Math.round(airflow * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
