import {
  EDGE_POLYLINES,
  NODE_BY_ID,
  ROCKPORT_NODES,
  uvToWorld,
  worldToUv,
} from './rockportGraph';

let cachedMapUrl: string | null = null;

// Generates a razor-sharp 2048x2048 Retro Arcade / OutRun Tactical Street Map
// directly from EDGE_POLYLINES, ROCKPORT_NODES, tunnels, bridges, traffic signals, and all 4 retro biomes!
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

  // 1. Deep Midnight Synthwave Base & Distinct Retro Regional Biome Blocks
  ctx.fillStyle = '#070518';
  ctx.fillRect(0, 0, size, size);

  // Rosewood Retro Sunset Hills (Top-Left: u 0..0.56, v 0..0.57)
  const rwGrad = ctx.createLinearGradient(0, 0, size * 0.56, size * 0.57);
  rwGrad.addColorStop(0, '#1f1136');
  rwGrad.addColorStop(0.6, '#2a1642');
  rwGrad.addColorStop(1, '#361942');
  ctx.fillStyle = rwGrad;
  ctx.fillRect(0, 0, size * 0.565, size * 0.575);

  // Downtown Rockport Retro Neon Metropolis (Bottom-Left: u 0..0.57, v 0.57..1.0)
  const dtGrad = ctx.createLinearGradient(0, size * 0.57, size * 0.57, size);
  dtGrad.addColorStop(0, '#111638');
  dtGrad.addColorStop(1, '#0b0e26');
  ctx.fillStyle = dtGrad;
  ctx.fillRect(0, size * 0.57, size * 0.575, size * 0.43);

  // Downtown glowing cyan/magenta retro street-block micro-grid
  for (let bx = size * 0.1; bx < size * 0.54; bx += 34) {
    for (let by = size * 0.6; by < size * 0.94; by += 34) {
      ctx.fillStyle = ((bx + by) % 68 === 0)
        ? 'rgba(56, 189, 248, 0.12)'
        : 'rgba(244, 114, 182, 0.08)';
      ctx.fillRect(bx, by, 22, 22);
    }
  }

  // Gray Point Retro Sunset Canyon (Top-Right: u 0.56..0.90, v 0..0.53)
  const gpGrad = ctx.createLinearGradient(size * 0.56, 0, size * 0.9, size * 0.53);
  gpGrad.addColorStop(0, '#3b152c');
  gpGrad.addColorStop(0.55, '#521d33');
  gpGrad.addColorStop(1, '#44182d');
  ctx.fillStyle = gpGrad;
  ctx.fillRect(size * 0.56, 0, size * 0.36, size * 0.535);

  // Glowing sunset-tangerine canyon elevation contour rings
  ctx.strokeStyle = 'rgba(255, 138, 76, 0.25)';
  ctx.lineWidth = 2.5;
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

  // Point Camden Retro Miami Boardwalk & Harbor (Bottom-Right)
  const pcGrad = ctx.createLinearGradient(size * 0.57, size * 0.53, size * 0.93, size * 0.92);
  pcGrad.addColorStop(0, '#14233b');
  pcGrad.addColorStop(1, '#1a2e45');
  ctx.fillStyle = pcGrad;
  ctx.fillRect(size * 0.57, size * 0.53, size * 0.36, size * 0.39);

  // Retro Coral-Gold Palm Beach Strip along Eastern Point Camden Coastline
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(size * 0.84, size * 0.49);
  ctx.lineTo(size * 0.94, size * 0.53);
  ctx.lineTo(size * 0.95, size * 0.72);
  ctx.lineTo(size * 0.91, size * 0.86);
  ctx.lineTo(size * 0.8, size * 0.85);
  ctx.lineTo(size * 0.84, size * 0.68);
  ctx.closePath();
  const beachGrad = ctx.createLinearGradient(size * 0.8, size * 0.5, size * 0.95, size * 0.85);
  beachGrad.addColorStop(0, '#7c3a58');
  beachGrad.addColorStop(1, '#b85d6b');
  ctx.fillStyle = beachGrad;
  ctx.fill();
  ctx.restore();

  // Rosewood Retro Twilight Park clusters (warm magenta-amber glow)
  ctx.fillStyle = 'rgba(255, 115, 130, 0.16)';
  for (const [pu, pv, pr] of [
    [0.12, 0.22, 115],
    [0.24, 0.16, 95],
    [0.44, 0.22, 105],
    [0.26, 0.44, 90],
  ]) {
    ctx.beginPath();
    ctx.arc(pu * size, pv * size, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Iconic Retro Synthwave 1 km x 1 km Coordinate Grid (10x10 cells)
  const kmStep = size / 10;
  for (let i = 0; i <= 10; i++) {
    const pos = i * kmStep;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 46, 99, 0.1)';
    ctx.lineWidth = i % 2 === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Crisp retro grid intersection crosshairs
  ctx.strokeStyle = 'rgba(255, 190, 59, 0.28)';
  ctx.lineWidth = 2;
  for (let gx = 1; gx < 10; gx++) {
    for (let gy = 1; gy < 10; gy++) {
      const cx = gx * kmStep;
      const cy = gy * kmStep;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 8);
      ctx.stroke();
    }
  }

  // 2. Retro Twilight Ocean, Southern Bay, Camden Harbor Inlet & Rockport River
  ctx.save();
  const waterGrad = ctx.createLinearGradient(size * 0.55, 0, size, size);
  waterGrad.addColorStop(0, '#0a1638');
  waterGrad.addColorStop(0.55, '#08102c');
  waterGrad.addColorStop(1, '#06081c');
  ctx.fillStyle = waterGrad;

  ctx.beginPath();
  ctx.moveTo(size * 0.88, 0);
  ctx.lineTo(size, 0);
  ctx.lineTo(size, size);
  ctx.lineTo(size * 0.52, size);
  ctx.lineTo(size * 0.57, size * 0.92);
  ctx.lineTo(size * 0.72, size * 0.9);
  ctx.lineTo(size * 0.91, size * 0.87);
  ctx.lineTo(size * 0.955, size * 0.64);
  ctx.lineTo(size * 0.935, size * 0.49);
  ctx.lineTo(size * 0.895, size * 0.35);
  ctx.lineTo(size * 0.885, size * 0.16);
  ctx.closePath();
  ctx.fill();

  // Glowing electric-cyan retro shoreline trace
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Point Camden Harbor Shipping Inlet
  ctx.beginPath();
  ctx.ellipse(size * 0.705, size * 0.76, size * 0.046, size * 0.11, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
  ctx.lineWidth = 5;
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
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
  ctx.lineWidth = 58;
  ctx.stroke();
  ctx.strokeStyle = '#091a3d';
  ctx.lineWidth = 44;
  ctx.stroke();
  ctx.restore();

  // 3. Layered High-Contrast Retro Arcade Street, Highway, Bridge & Tunnel Network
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

  // Pass A: Deep midnight road casing + subtle neon outer halo on highways
  drawRoadPass((e) => !e.isEscapeBridge && !e.isTunnel, '#05040f', 28);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, 'rgba(255, 42, 109, 0.45)', 40);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#060412', 33);

  // Pass B: Luminous retro drivable road deck
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#b8c4e8', 17);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#f8fafc', 22);

  // Pass C: Retro arcade center markings (electric cyan city streets, hot-crimson/gold highways)
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#38bdf8', 3, [12, 14]);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#ff2a6d', 4.5, [18, 12]);

  // Pass D: Retro neon-cyan bridge rails
  drawRoadPass((e) => e.isBridge && !e.isEscapeBridge, 'rgba(56, 189, 248, 0.95)', 34, [7, 13]);

  // Pass E: Illuminated Retro Neon Tunnels (deep indigo bore + glowing electric-cyan tube!)
  drawRoadPass((e) => !!e.isTunnel, '#070818', 34);
  drawRoadPass((e) => !!e.isTunnel, '#1e1b4b', 22);
  drawRoadPass((e) => !!e.isTunnel, '#22d3ee', 6, [14, 10]);

  for (const edge of EDGE_POLYLINES) {
    if (!edge.isTunnel || edge.points.length < 4) continue;
    for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
      const [tx, ty] = toPx(pt.x, pt.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#09071a';
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  // Pass F: Iconic Old Rockport Broken Bridge escape spur
  drawRoadPass((e) => e.isEscapeBridge, '#190612', 34);
  drawRoadPass((e) => e.isEscapeBridge, '#ff2a6d', 20, [20, 12]);
  drawRoadPass((e) => e.isEscapeBridge, '#fde047', 4.5);

  // 4. Paved Junction Hubs & Signalized Retro Traffic-Light Dots
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;
    const [nx, ny] = toPx(node.x, node.z);
    ctx.beginPath();
    ctx.arc(nx, ny, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#070516';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, ny, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = node.hasTrafficSignal ? '#22c55e' : '#ff2a6d';
    ctx.fill();
  }

  // 5. Retro Neon District Titles & Iconic Landmark Callouts
  const districtLabels = [
    { text: 'ROSEWOOD HILLS', sub: 'RETRO DINERS & STADIUM', u: 0.25, v: 0.515, color: '#fde047' },
    { text: 'DOWNTOWN ROCKPORT', sub: 'NEON TOWERS & ARCADES', u: 0.27, v: 0.705, color: '#38bdf8' },
    { text: 'GRAY POINT CANYON', sub: 'SUNSET MOTELS & TUNNELS', u: 0.73, v: 0.34, color: '#ff8a5b' },
    { text: 'POINT CAMDEN', sub: 'MIAMI PALM STRIP & PORT', u: 0.82, v: 0.705, color: '#ff5c93' },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const lb of districtLabels) {
    ctx.font = '900 42px "Chakra Petch", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(7, 5, 22, 0.95)';
    ctx.strokeText(lb.text, lb.u * size, lb.v * size);
    ctx.fillStyle = lb.color;
    ctx.fillText(lb.text, lb.u * size, lb.v * size);

    ctx.font = '700 19px "JetBrains Mono", monospace';
    ctx.lineWidth = 6;
    ctx.strokeText(lb.sub, lb.u * size, lb.v * size + 28);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(lb.sub, lb.u * size, lb.v * size + 28);
  }

  // Retro Neon Landmark Badges
  const badges = [
    { label: 'ROSEWOOD STADIUM', node: NODE_BY_ID.rw_ne_loop, dy: -42, accent: '#fde047' },
    { label: 'CLOCKTOWER QUAD', node: NODE_BY_ID.rw_college_s, dy: -38, accent: '#fde047' },
    { label: 'SUNSET LIGHTHOUSE', node: NODE_BY_ID.gp_lighthouse_ne, dy: -40, accent: '#ff8a5b' },
    { label: 'RETRO PALM STRIP', node: NODE_BY_ID.pc_beach_e, dy: -40, accent: '#ff5c93' },
    { label: 'NEON CARGO PORT', node: NODE_BY_ID.pc_port_se, dy: 40, accent: '#2dd4bf' },
    { label: 'ROCKPORT ARENA', node: NODE_BY_ID.dt_south_stadium, dy: 42, accent: '#38bdf8' },
  ];
  for (const sh of badges) {
    if (!sh.node) continue;
    const [sx, sy] = toPx(sh.node.x, sh.node.z);
    ctx.font = '700 20px "JetBrains Mono", monospace';
    const tw = ctx.measureText(sh.label).width + 24;
    ctx.fillStyle = 'rgba(9, 7, 26, 0.94)';
    ctx.strokeStyle = sh.accent;
    ctx.lineWidth = 3;
    ctx.fillRect(sx - tw / 2, sy + sh.dy - 16, tw, 32);
    ctx.strokeRect(sx - tw / 2, sy + sh.dy - 16, tw, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(sh.label, sx, sy + sh.dy + 1);
  }

  // 6. Graphic Retro 10 x 10 km County Scale Bar (Bottom-Left)
  ctx.save();
  const barX = 48;
  const barY = size - 68;
  const twoKmPx = size * 0.2;
  ctx.fillStyle = 'rgba(9, 7, 26, 0.92)';
  ctx.fillRect(barX - 16, barY - 34, twoKmPx + 52, 62);
  ctx.strokeStyle = '#ff2a6d';
  ctx.lineWidth = 3;
  ctx.strokeRect(barX - 16, barY - 34, twoKmPx + 52, 62);
  ctx.fillStyle = '#ff2a6d';
  ctx.fillRect(barX, barY + 6, twoKmPx * 0.5, 10);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(barX + twoKmPx * 0.5, barY + 6, twoKmPx * 0.5, 10);
  ctx.textAlign = 'left';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fde047';
  ctx.fillText('ROCKPORT RETRO GRID · 10 × 10 KM   |   2 KM', barX, barY - 10);
  ctx.restore();

  cachedMapUrl = canvas.toDataURL('image/png');
  return cachedMapUrl;
}
