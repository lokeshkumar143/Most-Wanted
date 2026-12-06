import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Flag,
  Navigation,
  Play,
  ShieldAlert,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  BODY_SHOP_POS,
  BROKEN_BRIDGE_POS,
  DEALERSHIP_POS,
  PERF_SHOP_POS,
  RACE_EVENTS,
  SAFEHOUSE_POS,
} from '../game/data';
import { getCustomRockportMapUrl } from '../game/mapRenderer';
import { NODE_BY_ID, worldToUv } from '../game/rockportGraph';
import type { CareerState, HudSnapshot, RaceEvent } from '../game/types';

interface WorldMapModalProps {
  career: CareerState;
  hud: HudSnapshot | null;
  onClose: () => void;
  onLaunchEvent: (ev: RaceEvent) => void;
  onTeleport: (x: number, z: number, label: string) => void;
  onSetGps: (x: number, z: number, label: string) => void;
  onOpenSafehouseTab: (tab: 'garage' | 'dealership' | 'performance' | 'body' | 'blacklist') => void;
}

// Exact 1-to-1 coordinate conversion matching rockportGraph.ts (u, v -> 0..100%)
export function worldToMapPercent(wx: number, wz: number): { left: number; top: number } {
  const { u, v } = worldToUv(wx, wz);
  return {
    left: Math.max(2, Math.min(98, u * 100)),
    top: Math.max(2, Math.min(98, v * 100)),
  };
}

export function WorldMapModal({
  career,
  hud,
  onClose,
  onLaunchEvent,
  onTeleport,
  onSetGps,
  onOpenSafehouseTab,
}: WorldMapModalProps) {
  const availableEvents = RACE_EVENTS.filter(
    (e) =>
      !e.isBossEvent &&
      !e.isPrologueRazor &&
      e.unlockRank >= Math.max(1, career.currentTargetRank - 1),
  );
  const [selectedEvent, setSelectedEvent] = useState<RaceEvent | null>(availableEvents[0] ?? null);
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const customMapUrl = useMemo(() => getCustomRockportMapUrl(), []);

  const playerPt = worldToMapPercent(hud?.playerX ?? SAFEHOUSE_POS.x, hud?.playerZ ?? SAFEHOUSE_POS.z);
  const liveAccidents = useMemo(
    () => (hud?.minimap ?? []).filter((m) => m.kind === 'accident'),
    [hud?.minimap],
  );

  const landmarks = [
    {
      id: 'safehouse',
      label: 'Rosewood Safehouse',
      color: '#38bdf8',
      pos: SAFEHOUSE_POS,
      tab: 'garage' as const,
    },
    {
      id: 'dealership',
      label: 'Rockport Car Lot',
      color: '#c8ff00',
      pos: DEALERSHIP_POS,
      tab: 'dealership' as const,
    },
    {
      id: 'performance',
      label: 'Gray Point Tuning',
      color: '#ff2e4c',
      pos: PERF_SHOP_POS,
      tab: 'performance' as const,
    },
    {
      id: 'bodyshop',
      label: 'Camden Body Shop',
      color: '#e879f9',
      pos: BODY_SHOP_POS,
      tab: 'body' as const,
    },
  ];

  const districts = [
    { name: 'Rosewood Hills', sub: 'Safehouse & Campus', x: NODE_BY_ID.rw_safehouse.x, z: NODE_BY_ID.rw_safehouse.z },
    { name: 'Rosewood Stadium', sub: 'Highway 99 North', x: NODE_BY_ID.rw_ne_loop.x, z: NODE_BY_ID.rw_ne_loop.z },
    { name: 'Gray Point Cliffs', sub: 'Red-Rock Lighthouse', x: NODE_BY_ID.gp_lighthouse_ne.x, z: NODE_BY_ID.gp_lighthouse_ne.z },
    { name: 'Canyon Tunnel', sub: 'Lit Cliff Bore', x: NODE_BY_ID.gp_canyon_n.x, z: NODE_BY_ID.gp_canyon_n.z },
    { name: 'Camden Beach', sub: 'Palm Coastline', x: NODE_BY_ID.pc_beach_e.x, z: NODE_BY_ID.pc_beach_e.z },
    { name: 'Camden Port', sub: 'Cranes & Docks', x: NODE_BY_ID.pc_port_se.x, z: NODE_BY_ID.pc_port_se.z },
    { name: 'Downtown Core', sub: 'Skyscrapers & Signals', x: NODE_BY_ID.dt_center.x, z: NODE_BY_ID.dt_center.z },
    { name: 'Rockport Arena', sub: 'South Stadium', x: NODE_BY_ID.dt_south_stadium.x, z: NODE_BY_ID.dt_south_stadium.z },
  ];

  const toSvgPoints = (pts: Array<{ x: number; z: number }>, closeLoop = false) => {
    if (pts.length < 2) return '';
    const coords = pts.map((p) => {
      const uv = worldToUv(p.x, p.z);
      return `${(uv.u * 1000).toFixed(1)},${(uv.v * 1000).toFixed(1)}`;
    });
    if (closeLoop) coords.push(coords[0]);
    return coords.join(' ');
  };

  const selectedRouteSvg = selectedEvent
    ? toSvgPoints(
        selectedEvent.waypoints,
        selectedEvent.type === 'circuit' || selectedEvent.type === 'knockout',
      )
    : '';
  const activeRouteSvg =
    hud?.activeRoutePoints && hud.activeRoutePoints.length >= 2
      ? toSvgPoints(hud.activeRoutePoints, false)
      : '';

  return (
    <div className="fixed inset-0 z-40 bg-[#07090e] flex flex-col lg:flex-row">
      {/* Left Interactive Zoomable 10 x 10 km Rockport Map Canvas */}
      <div className="relative flex-1 flex items-center justify-center p-4 md:p-6 overflow-hidden">
        <div className="relative w-full max-w-[790px] aspect-square rounded-2xl bg-[#0a0f18] border border-white/14 overflow-hidden shadow-2xl">
          {/* Floating Top-Left Zoom & Scale Bar */}
          <div className="absolute top-3.5 left-3.5 z-30 flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-[#0a0d14]/95 border border-white/14 p-1">
              <ZoomIn className="w-3.5 h-3.5 text-[#ff2e4c] mx-1.5" />
              {([1, 2, 3] as const).map((z) => (
                <button
                  key={z}
                  onClick={() => setZoom(z)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold cursor-pointer transition-colors ${
                    zoom === z
                      ? 'bg-[#ff2e4c] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0a0d14]/95 border border-white/14 text-[11px] font-mono-num text-slate-300">
              <span className="text-[#38bdf8] font-semibold">10 × 10 KM</span>
              <span className="text-slate-600">·</span>
              <span>{hud ? hud.districtName : 'Rockport County'}</span>
            </div>
          </div>

          <div
            className="relative w-full h-full transition-transform duration-300 ease-out"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: `${playerPt.left}% ${playerPt.top}%`,
            }}
          >
            <img
              src={customMapUrl}
              alt="Rockport County 10x10 km Street Map showing Rosewood, Downtown Rockport, Gray Point, Point Camden, Tunnels, and Bridges"
              className="w-full h-full object-fill select-none"
            />

            {/* Exact 1-to-1 SVG Street-Racing Route Overlay */}
            <svg
              viewBox="0 0 1000 1000"
              className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
            >
              {activeRouteSvg && (
                <>
                  <polyline
                    points={activeRouteSvg}
                    fill="none"
                    stroke="rgba(56, 189, 248, 0.35)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={activeRouteSvg}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}
              {selectedRouteSvg && (
                <>
                  <polyline
                    points={selectedRouteSvg}
                    fill="none"
                    stroke="rgba(255, 46, 76, 0.38)"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={selectedRouteSvg}
                    fill="none"
                    stroke="#ff2e4c"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </>
              )}
            </svg>

            {/* Landmarks: Safehouse & Shops */}
            {landmarks.map((lm) => {
              const pt = worldToMapPercent(lm.pos.x, lm.pos.z);
              return (
                <button
                  key={lm.id}
                  onClick={() => onOpenSafehouseTab(lm.tab)}
                  style={{ left: `${pt.left}%`, top: `${pt.top}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer z-10"
                  title={lm.label}
                >
                  <div
                    className="w-4 h-4 rounded-md border-2 border-[#07090e] shadow-md transition-transform group-hover:scale-125"
                    style={{ backgroundColor: lm.color }}
                  />
                  <span className="hidden md:block absolute left-5 top-1/2 -translate-y-1/2 rounded-md bg-[#0a0d14]/95 border border-white/14 px-2 py-0.5 text-[10px] font-display italic font-bold uppercase text-white whitespace-nowrap">
                    {lm.label}
                  </span>
                </button>
              );
            })}

            {/* Live Road Accident Hazard Markers */}
            {liveAccidents.map((acc, idx) => {
              const pt = worldToMapPercent(acc.x, acc.z);
              return (
                <div
                  key={`acc_wm_${idx}`}
                  style={{ left: `${pt.left}%`, top: `${pt.top}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-15 pointer-events-none"
                  title="Active Road Accident"
                >
                  <div className="w-4 h-4 rounded bg-[#fbbf24] border border-[#ff2e4c] flex items-center justify-center text-[#07090e]">
                    <AlertTriangle className="w-3 h-3" />
                  </div>
                </div>
              );
            })}

            {/* Race Event Markers */}
            {availableEvents.map((ev) => {
              const wp = ev.waypoints[0];
              const pt = worldToMapPercent(wp.x, wp.z);
              const isSelected = selectedEvent?.id === ev.id;
              const won = career.completedEventIds.includes(ev.id);
              return (
                <button
                  key={ev.id}
                  onClick={() => setSelectedEvent(ev)}
                  style={{ left: `${pt.left}%`, top: `${pt.top}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-transform cursor-pointer z-10 ${
                    isSelected
                      ? 'bg-[#ff2e4c] border-white scale-125 text-white'
                      : won
                        ? 'bg-[#c8ff00] border-[#07090e] text-[#07090e] hover:scale-115'
                        : 'bg-[#1e293b] border-[#ff2e4c] text-white hover:scale-115'
                  }`}
                  title={`${ev.name} (${ev.type})`}
                >
                  <Flag className="w-2.5 h-2.5" />
                </button>
              );
            })}

            {/* Old Rockport Broken Bridge Marker */}
            {(() => {
              const pt = worldToMapPercent(BROKEN_BRIDGE_POS.x, BROKEN_BRIDGE_POS.z);
              return (
                <div
                  style={{ left: `${pt.left}%`, top: `${pt.top}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none"
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-[#ff2e4c] border-2 border-white" />
                  <span className="rounded-md bg-[#1a0b11]/95 border border-[#ff2e4c]/50 px-1.5 py-0.5 text-[10px] font-display italic font-bold uppercase text-rose-200 whitespace-nowrap">
                    Old Bridge
                  </span>
                </div>
              );
            })()}

            {/* Live Player Arrow */}
            <div
              style={{
                left: `${playerPt.left}%`,
                top: `${playerPt.top}%`,
                transform: `translate(-50%, -50%) rotate(${Math.round(180 - ((hud?.playerHeading ?? 0) * 180) / Math.PI)}deg)`,
              }}
              className="absolute z-20 pointer-events-none"
            >
              <svg width="24" height="24" viewBox="0 0 24 24">
                <polygon
                  points="12,2 4,21 12,16 20,21"
                  fill="#ff2e4c"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Right Docked Tactical GPS & Fast-Travel Sidebar */}
      <aside className="w-full lg:w-[390px] bg-[#0a0d14] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 text-[#ff2e4c] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display italic font-extrabold text-xl uppercase tracking-tight text-white truncate">
                Rockport Map
              </h2>
              <div className="text-[11px] font-mono-num text-slate-400 truncate">
                {hud ? `${hud.districtName} · ${hud.areaName}` : '10 × 10 km Open World'}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Drive</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Selected Race Event Card */}
          {selectedEvent && (
            <div className="p-4 rounded-2xl bg-[#0e131d] border border-white/12">
              <div className="flex items-center justify-between text-[11px] font-mono-num uppercase">
                <span className="text-[#ff2e4c] font-semibold">{selectedEvent.type}</span>
                <span className="text-slate-400">{selectedEvent.district}</span>
              </div>
              <div className="font-display italic font-extrabold text-2xl text-white uppercase tracking-tight mt-0.5">
                {selectedEvent.name}
              </div>
              <div className="text-xs font-mono-num text-slate-300 mt-1.5">
                <span className="text-[#c8ff00] font-semibold">
                  ${selectedEvent.cashReward.toLocaleString()}
                </span>{' '}
                · +{selectedEvent.bountyReward.toLocaleString()} Bounty
              </div>
              <div className="mt-4 flex items-center gap-2">
                <button
                  onClick={() => onLaunchEvent(selectedEvent)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#ff2e4c] hover:bg-[#ff4763] text-white font-display italic font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Jump to Event</span>
                </button>
                <button
                  onClick={() => {
                    onSetGps(
                      selectedEvent.waypoints[0].x,
                      selectedEvent.waypoints[0].z,
                      selectedEvent.name,
                    );
                    onClose();
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-[#131924] hover:bg-[#1c2536] border border-white/12 text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#38bdf8]" />
                  <span>Set GPS</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick District Fast-Travel */}
          <div>
            <div className="text-[11px] font-mono-num text-slate-400 uppercase tracking-wider mb-2.5">
              Fast Travel · Biomes &amp; Tunnels
            </div>
            <div className="grid grid-cols-2 gap-2">
              {districts.map((d) => (
                <button
                  key={d.name}
                  onClick={() => onTeleport(d.x, d.z, d.name)}
                  className="px-3 py-2.5 rounded-xl bg-[#0e131d] hover:bg-[#151c2a] border border-white/10 hover:border-[#ff2e4c]/60 text-left transition-colors cursor-pointer"
                >
                  <div className="font-display italic font-bold text-sm uppercase text-white leading-tight">
                    {d.name}
                  </div>
                  <div className="text-[10px] font-mono-num text-slate-400 mt-0.5 truncate">
                    {d.sub}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Map Legend */}
          <div className="pt-4 border-t border-white/10 space-y-2 text-xs text-slate-400">
            <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
              Map Key
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded bg-[#38bdf8] inline-block shrink-0" />
              <span>Rosewood Safehouse (Garage &amp; Blacklist)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded bg-[#c8ff00] inline-block shrink-0" />
              <span>Car Lot &amp; Completed Events</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-1.5 rounded-full bg-[#38bdf8] inline-block shrink-0" />
              <span>Active GPS Route &amp; Highway Tunnels</span>
            </div>
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <span>Active Road Accidents</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#ff2e4c] shrink-0" />
              <span>Old Rockport Broken Bridge</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
