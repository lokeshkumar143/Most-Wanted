import {
  EDGE_POLYLINES,
  FAIRHAVEN_DRIFT_ZONES,
  FAIRHAVEN_SPEED_TRAPS,
  ROCKPORT_LANDMARKS,
  ROCKPORT_NODES,
  uvToWorld,
  worldToUv,
} from './rockportGraph';
import { METRO_RAIL_LINES, RAILWAY_STATION_POS } from './railwaySystem';

let cachedMapUrl: string | null = null;

// Generates a razor-sharp 2048x2048 Need for Speed Minimalist Dark-Mode Tactical Vector Map.
// Dark asphalt & slate palette with crisp architectural street blocks, clean intersections,
// exact 1-to-1 road geometry, bridges, tunnels, subtle coastlines, and muted labels so
// glowing neon cyan & magenta racing routes and braking zones command immediate focus.
export function getCustomRockportMapUrl(): string {
  if (cachedMapUrl) return cachedMapUrl;

  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const toPx = (wx: number, wz: number): [number, number] => {
    const { u, v } = worldToUv(wx, wz);
    return [u * size, v * size];
  };

  // 1. Deep Dark Asphalt & Cool Slate Base Canvas
  ctx.fillStyle = '#080b11';
  ctx.fillRect(0, 0, size, size);

  // Subtle dark slate district tonal zones (minimalist contrast <= 8%)
  const drawZone = (x: number, y: number, w: number, h: number, c0: string, c1: string) => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };

  // Rosewood (Top-Left)
  drawZone(0, 0, size * 0.565, size * 0.575, '#0d121c', '#101622');
  // Downtown Rockport (Bottom-Left)
  drawZone(0, size * 0.575, size * 0.575, size * 0.425, '#0b1019', '#0e1522');
  // Gray Point Canyon (Top-Right)
  drawZone(size * 0.565, 0, size * 0.37, size * 0.535, '#11141e', '#141824');
  // Point Camden (Bottom-Right)
  drawZone(size * 0.57, size * 0.535, size * 0.38, size * 0.39, '#0c131d', '#0f1824');

  // 2. Clean Architectural Side-Street City Blocks & Micro-Grid
  ctx.save();
  // Downtown high-density urban street grid
  for (let bx = size * 0.08; bx < size * 0.53; bx += 34) {
    for (let by = size * 0.61; by < size * 0.94; by += 34) {
      ctx.fillStyle = (bx + by) % 68 === 0 ? '#121926' : '#0f1621';
      ctx.fillRect(bx, by, 24, 24);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, 24, 24);
    }
  }

  // Rosewood suburban & campus block grid
  for (let bx = size * 0.08; bx < size * 0.52; bx += 48) {
    for (let by = size * 0.12; by < size * 0.53; by += 48) {
      ctx.fillStyle = '#121825';
      ctx.fillRect(bx, by, 34, 30);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, 34, 30);
    }
  }

  // Point Camden industrial & coastal blocks
  for (let bx = size * 0.61; bx < size * 0.89; bx += 42) {
    for (let by = size * 0.56; by < size * 0.84; by += 42) {
      ctx.fillStyle = '#111a28';
      ctx.fillRect(bx, by, 28, 28);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, 28, 28);
    }
  }

  // Gray Point topographic contour rings (subtle technical elevation lines)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
  ctx.lineWidth = 1.6;
  for (const [cu, cv, cr] of [
    [0.64, 0.16, 95],
    [0.74, 0.22, 110],
    [0.79, 0.36, 90],
    [0.67, 0.41, 85],
  ]) {
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath();
      ctx.ellipse(cu * size, cv * size, cr * ring * 0.48, cr * ring * 0.34, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Precision 1 km x 1 km Tactical Coordinate Grid (10x10 cells)
  const kmStep = size / 10;
  ctx.save();
  for (let i = 0; i <= 10; i++) {
    const pos = i * kmStep;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.09)' : 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = i % 2 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Crisp precision registration crosshairs at 1 km intersections
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1.4;
  for (let gx = 1; gx < 10; gx++) {
    for (let gy = 1; gy < 10; gy++) {
      const cx = gx * kmStep;
      const cy = gy * kmStep;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 4. Clean Deep-Slate Coastline, Southern Bay, Camden Harbor Inlet & Rockport River
  ctx.save();
  const waterGrad = ctx.createLinearGradient(size * 0.55, 0, size, size);
  waterGrad.addColorStop(0, '#050911');
  waterGrad.addColorStop(0.55, '#040810');
  waterGrad.addColorStop(1, '#03060c');
  ctx.fillStyle = waterGrad;

  ctx.beginPath();
  ctx.moveTo(size * 0.905, 0);
  ctx.lineTo(size, 0);
  ctx.lineTo(size, size);
  ctx.lineTo(size * 0.495, size);
  ctx.lineTo(size * 0.515, size * 0.935);
  ctx.lineTo(size * 0.545, size * 0.895);
  ctx.lineTo(size * 0.725, size * 0.875);
  ctx.lineTo(size * 0.935, size * 0.865);
  ctx.lineTo(size * 0.96, size * 0.64);
  ctx.lineTo(size * 0.945, size * 0.49);
  ctx.lineTo(size * 0.915, size * 0.35);
  ctx.lineTo(size * 0.91, size * 0.16);
  ctx.closePath();
  ctx.fill();

  // Subtle vector shoreline contour
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Point Camden Harbor Shipping Inlet
  ctx.beginPath();
  ctx.ellipse(size * 0.706, size * 0.765, size * 0.036, size * 0.095, -0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Rockport River separating Rosewood & Downtown Rockport
  const riverPts = [
    uvToWorld(0.0, 0.575),
    uvToWorld(0.18, 0.568),
    uvToWorld(0.36, 0.585),
    uvToWorld(0.49, 0.602),
    uvToWorld(0.56, 0.645),
    uvToWorld(0.7, 0.68),
  ];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  riverPts.forEach((pt, idx) => {
    const [rx, ry] = toPx(pt.x, pt.z);
    if (idx === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  });
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
  ctx.lineWidth = 48;
  ctx.stroke();
  ctx.strokeStyle = '#050a14';
  ctx.lineWidth = 40;
  ctx.stroke();
  ctx.restore();

  // 5. High-Precision Layered NFS Vector Road Network (Asphalt, Shoulders, Centerlines, Bridges, Tunnels)
  const drawRoadPass = (
    filterFn: (e: (typeof EDGE_POLYLINES)[number]) => boolean,
    color: string,
    width: number,
    dash?: number[],
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);

    for (const edge of EDGE_POLYLINES) {
      if (!filterFn(edge)) continue;
      ctx.beginPath();
      edge.points.forEach((pt, idx) => {
        const [px, py] = toPx(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();
  };

  // Pass A: Crisp dark road curb / shadow bed
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', '#04060a', 24);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', '#030508', 32);

  // Pass B: Precision shoulder edge highlights (warm rust-orange trim for heavy industrial corridors)
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement' && e.zoneType !== 'industrial', '#334155', 19.5);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement' && e.zoneType !== 'industrial', '#475569', 26.5);
  drawRoadPass((e) => e.zoneType === 'industrial' && !e.isHighway && !e.isShortcut && !e.isTunnel, 'rgba(251, 146, 60, 0.58)', 21);
  drawRoadPass((e) => e.zoneType === 'industrial' && e.isHighway && !e.isShortcut && !e.isTunnel, 'rgba(251, 146, 60, 0.68)', 28);

  // Pass C: Clean dark-asphalt drivable road deck
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', '#1e2736', 16);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', '#273347', 22);

  // Pass D: Subtle high-precision lane centerlines
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', 'rgba(148, 163, 184, 0.34)', 1.8, [12, 14]);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel && !e.isShortcut && e.zoneType !== 'basement', 'rgba(203, 213, 225, 0.45)', 2.4, [18, 12]);

  // Pass D2: Map Shortcuts (distinct amber-gold dashed cut-through alleys)
  drawRoadPass((e) => !!e.isShortcut, '#0b0804', 22);
  drawRoadPass((e) => !!e.isShortcut, 'rgba(245, 158, 11, 0.72)', 14, [14, 10]);
  drawRoadPass((e) => !!e.isShortcut, '#fef08a', 2.8, [10, 14]);

  // Pass E: Bridges (crisp architectural steel-cyan deck rails spanning water)
  drawRoadPass((e) => e.isBridge && !e.isEscapeBridge, 'rgba(56, 189, 248, 0.65)', 31, [8, 12]);
  drawRoadPass((e) => e.isBridge && !e.isEscapeBridge, '#243247', 20);
  drawRoadPass((e) => e.isBridge && !e.isEscapeBridge, 'rgba(186, 230, 253, 0.5)', 2, [14, 10]);

  // Pass F: Tunnels (sub-surface dark bore with dashed cyan alignment guide & portals)
  drawRoadPass((e) => !!e.isTunnel, '#050810', 30);
  drawRoadPass((e) => !!e.isTunnel, '#111b2e', 20);
  drawRoadPass((e) => !!e.isTunnel, 'rgba(34, 211, 238, 0.72)', 3.6, [14, 10]);

  for (const edge of EDGE_POLYLINES) {
    if (!edge.isTunnel || edge.points.length < 4) continue;
    for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
      const [tx, ty] = toPx(pt.x, pt.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#070b14';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }

  // Pass F2: Underground Building Basements (subterranean vault corridors with emerald B1 portal markers)
  drawRoadPass((e) => e.zoneType === 'basement' && !e.isShortcut, '#060c14', 28);
  drawRoadPass((e) => e.zoneType === 'basement' && !e.isShortcut, '#11222a', 18);
  drawRoadPass((e) => e.zoneType === 'basement', 'rgba(52, 211, 153, 0.84)', 3.6, [10, 8]);

  for (const edge of EDGE_POLYLINES) {
    if (edge.zoneType !== 'basement' || edge.points.length < 4) continue;
    for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
      const [bx, by] = toPx(pt.x, pt.z);
      ctx.beginPath();
      ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#051118';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }

  // Pass G: Old Rockport Broken Bridge escape spur (dashed magenta-crimson hazard line)
  drawRoadPass((e) => e.isEscapeBridge, '#140710', 30);
  drawRoadPass((e) => e.isEscapeBridge, 'rgba(255, 0, 127, 0.78)', 15, [18, 12]);
  drawRoadPass((e) => e.isEscapeBridge, '#f8fafc', 2.4);

  // Pass H: Three-Line Fairhaven City Metro Rail Network (Commuter Loop + Downtown El + Harbor Green Line El)
  for (const line of METRO_RAIL_LINES) {
    if (line.points.length < 2) continue;
    const drawRailPass = (color: string, width: number, dash?: number[]) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      line.points.forEach((pt, idx) => {
        const [rx, ry] = toPx(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };
    if (line.elevated) {
      drawRailPass('rgba(8, 11, 17, 0.72)', 7.5);
      drawRailPass(line.color, 2.8, [10, 6]);
    } else {
      drawRailPass('rgba(8, 11, 17, 0.92)', 11);
      drawRailPass('rgba(251, 191, 36, 0.72)', 3.6);
      drawRailPass('rgba(248, 250, 252, 0.85)', 7.5, [2.5, 9.5]);
    }
  }

  // Highlight Fairhaven Grand Central Station terminal footprint along the tracks
  {
    const [sx, sy] = toPx(RAILWAY_STATION_POS.x, RAILWAY_STATION_POS.z);
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.fillRect(sx - 13, sy - 13, 26, 26);
    ctx.strokeRect(sx - 13, sy - 13, 26, 26);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sx - 5, sy - 5, 10, 10);
    ctx.restore();
  }

  // 6. Clean Flush Vector Intersections & Signalized Junction Markers
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;
    const [nx, ny] = toPx(node.x, node.z);
    ctx.beginPath();
    ctx.arc(nx, ny, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = '#253247';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (node.hasTrafficSignal) {
      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    }
  }

  // 7. Crisp Collision-Free Labels for EVERY Unique Rockport Street, Highway, Bridge & Tunnel
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const labeledStreetNames = new Set<string>();
  const sortedEdges = [...EDGE_POLYLINES].sort((a, b) => {
    const scoreA = (a.isTunnel || a.isBridge ? 2000 : 0) + (a.isHighway ? 1000 : 0) + a.points.length * 10;
    const scoreB = (b.isTunnel || b.isBridge ? 2000 : 0) + (b.isHighway ? 1000 : 0) + b.points.length * 10;
    return scoreB - scoreA;
  });

  for (const edge of sortedEdges) {
    if (edge.points.length < 2 || labeledStreetNames.has(edge.streetName)) continue;
    const mid = Math.floor(edge.points.length / 2);
    const p0 = edge.points[Math.max(0, mid - 1)];
    const p1 = edge.points[Math.min(edge.points.length - 1, mid + 1)];
    const pm = edge.points[mid];
    const [mx, my] = toPx(pm.x, pm.z);
    const [x0, y0] = toPx(p0.x, p0.z);
    const [x1, y1] = toPx(p1.x, p1.z);

    let angle = Math.atan2(y1 - y0, x1 - x0);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;

    const label = edge.streetName.toUpperCase();
    const tw = ctx.measureText(label).width;
    const absC = Math.abs(Math.cos(angle));
    const absS = Math.abs(Math.sin(angle));
    const halfW = (tw * absC + 16 * absS) * 0.5 + 8;
    const halfH = (tw * absS + 16 * absC) * 0.5 + 8;
    const box = { x0: mx - halfW, y0: my - halfH, x1: mx + halfW, y1: my + halfH };

    let overlaps = false;
    for (const b of placedBoxes) {
      if (box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    placedBoxes.push(box);
    labeledStreetNames.add(edge.streetName);

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);
    ctx.translate(0, -16);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(8, 11, 17, 0.94)';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = edge.zoneType === 'basement'
      ? 'rgba(110, 231, 183, 0.94)'
      : edge.isShortcut
        ? 'rgba(251, 191, 36, 0.94)'
        : edge.zoneType === 'industrial'
          ? 'rgba(253, 186, 116, 0.92)'
          : edge.isTunnel
            ? 'rgba(103, 232, 249, 0.9)'
            : edge.isBridge
              ? 'rgba(186, 230, 253, 0.86)'
              : edge.isHighway
                ? 'rgba(226, 232, 240, 0.88)'
                : 'rgba(148, 163, 184, 0.82)';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();

  // 8. Minimalist Quiet Fairhaven City District Titles (clean dark-mode cartography)
  const districtLabels = [
    { text: 'HILLSIDE SWITCHBACKS', sub: 'TUNNEL CORRIDORS & METRO VIADUCT', u: 0.24, v: 0.495 },
    { text: 'DOWNTOWN HIGH-RISES', sub: 'FINANCIAL CORE & ARENA', u: 0.21, v: 0.625 },
    { text: 'COASTAL HIGHWAY', sub: 'SUSPENSION BRIDGE & BAY OVERLOOK', u: 0.72, v: 0.34 },
    { text: 'INDUSTRIAL DOCKS', sub: 'FREIGHT YARD & CRANES', u: 0.79, v: 0.895 },
  ];
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const lb of districtLabels) {
    ctx.font = '800 28px "Rajdhani", "Chakra Petch", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(8, 11, 17, 0.94)';
    ctx.strokeText(lb.text, lb.u * size, lb.v * size);
    ctx.fillStyle = 'rgba(244, 245, 247, 0.56)';
    ctx.fillText(lb.text, lb.u * size, lb.v * size);

    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.lineWidth = 5;
    ctx.strokeText(lb.sub, lb.u * size, lb.v * size + 22);
    ctx.fillStyle = 'rgba(138, 144, 158, 0.5)';
    ctx.fillText(lb.sub, lb.u * size, lb.v * size + 22);
  }
  ctx.restore();

  // 8B. Subtle Speed Trap & Drift Zone Vector Reticles
  ctx.save();
  for (const trap of FAIRHAVEN_SPEED_TRAPS) {
    const [tx, ty] = toPx(trap.x, trap.z);
    ctx.beginPath();
    ctx.arc(tx, ty, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230, 46, 45, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 46, 45, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  for (const dz of FAIRHAVEN_DRIFT_ZONES) {
    const [dx, dy] = toPx(dz.x, dz.z);
    ctx.beginPath();
    ctx.arc(dx, dy, 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 9. Exact 1-to-1 Minimalist Landmark Coordinate Reticles & Labels
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const lm of ROCKPORT_LANDMARKS) {
    const [lx, ly] = toPx(lm.x, lm.z);

    ctx.beginPath();
    ctx.arc(lx, ly, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#080b11';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    const dy = lm.id === 'camden_port' || lm.id === 'rockport_arena' ? 24 : -24;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    const label = lm.name.toUpperCase();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(8, 11, 17, 0.94)';
    ctx.strokeText(label, lx, ly + dy);
    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.fillText(label, lx, ly + dy);
  }
  ctx.restore();

  // 10. Minimalist Vector Scale Bar (Bottom-Left)
  ctx.save();
  const barX = 48;
  const barY = size - 56;
  const twoKmPx = size * 0.2;
  ctx.fillStyle = 'rgba(8, 11, 17, 0.88)';
  ctx.fillRect(barX - 14, barY - 28, twoKmPx + 42, 48);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(barX - 14, barY - 28, twoKmPx + 42, 48);

  ctx.fillStyle = '#e62e2d';
  ctx.fillRect(barX, barY + 5, twoKmPx * 0.5, 5);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(barX + twoKmPx * 0.5, barY + 5, twoKmPx * 0.5, 5);

  ctx.textAlign = 'left';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#f4f5f7';
  ctx.fillText('FAIRHAVEN CITY  ·  10 × 10 KM', barX, barY - 8);
  ctx.restore();

  cachedMapUrl = canvas.toDataURL('image/png');
  return cachedMapUrl;
}
