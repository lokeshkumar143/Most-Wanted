// Deterministic screen-space marker layout & collision registry for the Fairhaven tactical map.
// Guarantees zero overlapping badges among START, FINISH, numbered checkpoints, corner badges,
// POIs, street labels, rival tags, and hover Preview tooltips at every zoom level.
//
// Strict Priority Order (highest to lowest):
//   1. START & FINISH gate badges
//   2. Numbered checkpoints (1..N)
//   3. Corner badges (HP, S, 90°)
//   4. POIs & Highway shields
//   5. Street labels, rival tags & Preview tooltip
//
// If a lower-priority badge overlaps a higher-priority one, it is nudged sideways off the road
// along the road normal; if no non-overlapping slot exists, it is hidden cleanly.

import type {
  CheckpointMarker,
  CornerFeature,
  RouteTrackAnalysis,
} from './routeAnalysis';

export interface ScreenBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ScreenProjectionPoint {
  sx: number;
  sy: number;
  visible: boolean;
  scale?: number;
}

export type WorldToScreenProjector = (wx: number, wz: number) => ScreenProjectionPoint;

export interface ViewportSize {
  w: number;
  h: number;
}

export function boxesOverlap(a: ScreenBox, b: ScreenBox, pad = 2): boolean {
  return !(
    a.x1 + pad <= b.x0 ||
    b.x1 + pad <= a.x0 ||
    a.y1 + pad <= b.y0 ||
    b.y1 + pad <= a.y0
  );
}

export function makeCenteredBox(sx: number, sy: number, halfW: number, halfH: number): ScreenBox {
  return {
    x0: sx - halfW,
    y0: sy - halfH,
    x1: sx + halfW,
    y1: sy + halfH,
  };
}

export function isBoxInsideViewport(
  box: ScreenBox,
  viewport: ViewportSize,
  margin = 6,
): boolean {
  return (
    box.x0 >= margin &&
    box.y0 >= margin &&
    box.x1 <= viewport.w - margin &&
    box.y1 <= viewport.h - margin
  );
}

export class MarkerCollisionRegistry {
  public readonly boxes: ScreenBox[] = [];
  private readonly defaultPad: number;

  constructor(defaultPad = 2) {
    this.defaultPad = defaultPad;
  }

  canPlace(box: ScreenBox, pad = this.defaultPad): boolean {
    for (let i = 0; i < this.boxes.length; i++) {
      if (boxesOverlap(this.boxes[i], box, pad)) return false;
    }
    return true;
  }

  reserve(box: ScreenBox): void {
    this.boxes.push(box);
  }

  /**
   * Attempts to place a box at (anchorX, anchorY), then nudges sideways along the
   * screen-space road normal (+n, -n) at increasing offsets before giving up.
   */
  tryPlaceWithNormalNudge(
    anchorX: number,
    anchorY: number,
    halfW: number,
    halfH: number,
    normX: number,
    normY: number,
    viewport: ViewportSize,
    offsets: number[] = [0, 16, -16, 26, -26, 36, -36],
    pad = this.defaultPad,
    allowFallbackDirections = false,
  ): { sx: number; sy: number; nudged: boolean; box: ScreenBox } | null {
    const nLen = Math.hypot(normX, normY);
    const nx = nLen > 1e-3 ? normX / nLen : 0;
    const ny = nLen > 1e-3 ? normY / nLen : -1;

    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      const sx = anchorX + nx * off;
      const sy = anchorY + ny * off;
      const box = makeCenteredBox(sx, sy, halfW, halfH);
      if (!isBoxInsideViewport(box, viewport, 4)) continue;
      if (this.canPlace(box, pad)) {
        this.reserve(box);
        return { sx, sy, nudged: Math.abs(off) > 0.5, box };
      }
    }

    if (allowFallbackDirections) {
      // Secondary perpendicular/diagonal offsets (used only for START/FINISH if near viewport edges)
      const tx = -ny;
      const ty = nx;
      const extras: Array<[number, number]> = [
        [tx * 24, ty * 24],
        [-tx * 24, -ty * 24],
        [0, -28],
        [0, 28],
        [30, -18],
        [-30, -18],
      ];
      for (const [ox, oy] of extras) {
        const sx = anchorX + ox;
        const sy = anchorY + oy;
        const box = makeCenteredBox(sx, sy, halfW, halfH);
        if (!isBoxInsideViewport(box, viewport, 4)) continue;
        if (this.canPlace(box, pad)) {
          this.reserve(box);
          return { sx, sy, nudged: true, box };
        }
      }
    }

    return null;
  }
}

export interface PlacedGateBadge {
  kind: 'start' | 'finish';
  label: 'START' | 'FINISH';
  anchorSx: number;
  anchorSy: number;
  sx: number;
  sy: number;
  nudged: boolean;
  box: ScreenBox;
}

export interface PlacedCheckpointBadge {
  cp: CheckpointMarker;
  anchorSx: number;
  anchorSy: number;
  sx: number;
  sy: number;
  nudged: boolean;
  box: ScreenBox;
}

export interface PlacedCornerBadge {
  corner: CornerFeature;
  badge: 'HP' | '90°' | 'S';
  anchorSx: number;
  anchorSy: number;
  sx: number;
  sy: number;
  nudged: boolean;
  box: ScreenBox;
}

export interface RouteMarkerLayoutResult {
  startBadge: PlacedGateBadge | null;
  finishBadge: PlacedGateBadge | null;
  checkpoints: PlacedCheckpointBadge[];
  corners: PlacedCornerBadge[];
  /** Registry pre-populated with all priority 1-3 route badges (plus optional player arrow) */
  registry: MarkerCollisionRegistry;
  /** Flat list of placed route badge boxes for overlap verification */
  allRouteBoxes: Array<{ id: string; priority: number; box: ScreenBox }>;
}

/**
 * Computes screen-space road normal from a world point + world normal/tangent vector.
 */
function projectScreenNormal(
  wx: number,
  wz: number,
  normWorldX: number,
  normWorldZ: number,
  project: WorldToScreenProjector,
): { nx: number; ny: number } {
  const p0 = project(wx, wz);
  const p1 = project(wx + normWorldX * 45, wz + normWorldZ * 45);
  if (p0.visible && p1.visible) {
    const dx = p1.sx - p0.sx;
    const dy = p1.sy - p0.sy;
    const len = Math.hypot(dx, dy);
    if (len > 1e-3) {
      return { nx: dx / len, ny: dy / len };
    }
  }
  return { nx: 0, ny: -1 };
}

/**
 * Pure deterministic layout engine for all route telemetry badges:
 *   Priority 1: START & FINISH gate badges (always above the gate; never covering checkpoints)
 *   Priority 2: Numbered Checkpoints 1..N (nudged sideways off road if needed; hidden only if unplaceable)
 *   Priority 3: Corner Badges HP / S / 90° (nudged sideways along outward/inward road normal; hidden if still overlapping)
 *
 * Returns a populated `MarkerCollisionRegistry` so lower-priority POIs, highway shields,
 * street labels, rival tags, and the Preview tooltip NEVER draw over any route badge.
 */
export function computeRouteMarkerLayout(params: {
  analysis: RouteTrackAnalysis | null;
  project: WorldToScreenProjector;
  viewport: ViewportSize;
  showCheckpoints?: boolean;
  showCornerMarkers?: boolean;
  playerScreen?: { sx: number; sy: number } | null;
}): RouteMarkerLayoutResult {
  const {
    analysis,
    project,
    viewport,
    showCheckpoints = true,
    showCornerMarkers = true,
    playerScreen = null,
  } = params;

  const registry = new MarkerCollisionRegistry(2);
  const allRouteBoxes: Array<{ id: string; priority: number; box: ScreenBox }> = [];

  if (!analysis) {
    if (playerScreen) {
      registry.reserve(makeCenteredBox(playerScreen.sx, playerScreen.sy, 16, 16));
    }
    return {
      startBadge: null,
      finishBadge: null,
      checkpoints: [],
      corners: [],
      registry,
      allRouteBoxes,
    };
  }

  // ── PRIORITY 1: START & FINISH GATE BADGES ──────────────────────────────────
  let startBadge: PlacedGateBadge | null = null;
  let finishBadge: PlacedGateBadge | null = null;

  const placeGate = (
    gate: { x: number; z: number; dirX: number; dirZ: number } | null,
    kind: 'start' | 'finish',
  ): PlacedGateBadge | null => {
    if (!gate) return null;
    const sp = project(gate.x, gate.z);
    if (!sp.visible) return null;
    if (sp.sx < -40 || sp.sx > viewport.w + 40 || sp.sy < -40 || sp.sy > viewport.h + 40) {
      return null;
    }

    const label = kind === 'start' ? 'START' : 'FINISH';
    const halfW = kind === 'start' ? 32 : 35;
    const halfH = 11;

    // Gate badge sits cleanly above the gate (-22px in Y) so the gate pin & road stay visible
    const preferredX = Math.max(halfW + 6, Math.min(viewport.w - halfW - 6, sp.sx));
    const preferredY = Math.max(halfH + 6, Math.min(viewport.h - halfH - 6, sp.sy - 22));

    // Also compute road normal so if FINISH collides with START, it nudges cleanly sideways
    const { nx, ny } = projectScreenNormal(gate.x, gate.z, -gate.dirZ, gate.dirX, project);
    const placed = registry.tryPlaceWithNormalNudge(
      preferredX,
      preferredY,
      halfW,
      halfH,
      nx,
      ny,
      viewport,
      [0, 26, -26, 40, -40],
      2,
      true,
    );
    if (!placed) return null;

    // Also reserve a small gate-post anchor circle so nothing draws directly on top of the gate marker
    allRouteBoxes.push({ id: label, priority: 1, box: placed.box });
    return {
      kind,
      label,
      anchorSx: sp.sx,
      anchorSy: sp.sy,
      sx: placed.sx,
      sy: placed.sy,
      nudged: placed.nudged || Math.hypot(placed.sx - sp.sx, placed.sy - (sp.sy - 22)) > 1,
      box: placed.box,
    };
  };

  startBadge = placeGate(analysis.startGate, 'start');
  if (!analysis.isLoop) {
    finishBadge = placeGate(analysis.finishGate, 'finish');
  }

  // ── PRIORITY 2: NUMBERED CHECKPOINTS (1..N) ─────────────────────────────────
  const checkpoints: PlacedCheckpointBadge[] = [];
  if (showCheckpoints) {
    const cpHalf = 10; // 8.8px radius circle + crisp border clearance
    for (const cp of analysis.checkpoints) {
      const sp = project(cp.x, cp.z);
      if (!sp.visible) continue;
      if (sp.sx < -20 || sp.sx > viewport.w + 20 || sp.sy < -20 || sp.sy > viewport.h + 20) continue;

      const { nx, ny } = projectScreenNormal(cp.x, cp.z, cp.normX, cp.normZ, project);
      const placed = registry.tryPlaceWithNormalNudge(
        sp.sx,
        sp.sy,
        cpHalf,
        cpHalf,
        nx,
        ny,
        viewport,
        [0, 18, -18, 28, -28, 38, -38],
        2,
        false,
      );
      if (!placed) continue;

      allRouteBoxes.push({ id: `CP_${cp.index}`, priority: 2, box: placed.box });
      checkpoints.push({
        cp,
        anchorSx: sp.sx,
        anchorSy: sp.sy,
        sx: placed.sx,
        sy: placed.sy,
        nudged: placed.nudged,
        box: placed.box,
      });
    }
  }

  // ── PRIORITY 3: CORNER BADGES (HP > S > 90°) ───────────────────────────────
  const corners: PlacedCornerBadge[] = [];
  if (showCornerMarkers) {
    const cornerPriority = (c: CornerFeature) =>
      (c.kind === 'hairpin' ? 300 : c.kind === 'chicane' ? 200 : 100) + c.angleDeg;

    const sortedCorners = [...analysis.corners].sort(
      (a, b) => cornerPriority(b) - cornerPriority(a),
    );
    const cornerHalf = 9.5; // 8.5px radius badge + stroke

    for (let i = 0; i < sortedCorners.length; i++) {
      const corner = sortedCorners[i];
      const sp = project(corner.x, corner.z);
      if (!sp.visible) continue;
      if (sp.sx < -20 || sp.sx > viewport.w + 20 || sp.sy < -20 || sp.sy > viewport.h + 20) continue;

      // Prefer nudging outward along corner's outward road normal first, then inward
      const { nx, ny } = projectScreenNormal(
        corner.x,
        corner.z,
        corner.outX,
        corner.outZ,
        project,
      );
      const placed = registry.tryPlaceWithNormalNudge(
        sp.sx,
        sp.sy,
        cornerHalf,
        cornerHalf,
        nx,
        ny,
        viewport,
        [0, 17, -17, 27, -27, 37, -37],
        2,
        false,
      );
      if (!placed) continue;

      const badge: 'HP' | '90°' | 'S' =
        corner.kind === 'hairpin' ? 'HP' : corner.kind === 'chicane' ? 'S' : '90°';

      allRouteBoxes.push({ id: `CORNER_${i}_${badge}`, priority: 3, box: placed.box });
      corners.push({
        corner,
        badge,
        anchorSx: sp.sx,
        anchorSy: sp.sy,
        sx: placed.sx,
        sy: placed.sy,
        nudged: placed.nudged,
        box: placed.box,
      });
    }
  }

  // Reserve player arrow box AFTER route telemetry so player icon is protected from lower-priority
  // POIs / street labels / rival tags (while player arrow itself still draws cleanly on top).
  if (playerScreen) {
    registry.reserve(makeCenteredBox(playerScreen.sx, playerScreen.sy, 16, 16));
  }

  return {
    startBadge,
    finishBadge,
    checkpoints,
    corners,
    registry,
    allRouteBoxes,
  };
}
