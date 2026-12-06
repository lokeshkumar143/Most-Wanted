import {
  EDGE_POLYLINES,
  NODE_BY_ID,
  ROCKPORT_NODES,
  uvToWorld,
  worldToUv,
} from './rockportGraph';

let cachedMapUrl: string | null = null;

// Generates a razor-sharp 2048x2048 satellite-tactical 10 x 10 km Rockport County Street Map
// directly from EDGE_POLYLINES, ROCKPORT_NODES, tunnels, bridges, traffic signals, and all 4 biomes!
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

  // 1. Distinct Regional Biome Terrain Base (exact 1-to-1 match with 10 km 3D world.ts!)
  ctx.fillStyle = '#07223a';
  ctx.fillRect(0, 0, size, size);

  // Rosewood Autumn Hills (Top-Left: u 0..0.56, v 0..0.57)
  const rwGrad = ctx.createLinearGradient(0, 0, size * 0.56, size * 0.57);
  rwGrad.addColorStop(0, '#2a3622');
  rwGrad.addColorStop(0.65, '#323a25');
  rwGrad.addColorStop(1, '#3b3724');
  ctx.fillStyle = rwGrad;
  ctx.fillRect(0, 0, size * 0.565, size * 0.575);

  // Downtown Rockport Metropolis (Bottom-Left: u 0..0.57, v 0.57..1.0)
  const dtGrad = ctx.createLinearGradient(0, size * 0.57, size * 0.57, size);
  dtGrad.addColorStop(0, '#1a202c');
  dtGrad.addColorStop(1, '#141923');
  ctx.fillStyle = dtGrad;
  ctx.fillRect(0, size * 0.57, size * 0.575, size * 0.43);

  // Downtown skyscraper city-block grid texture
  ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
  for (let bx = size * 0.12; bx < size * 0.54; bx += 34) {
    for (let by = size * 0.61; by < size * 0.94; by += 34) {
      ctx.fillRect(bx, by, 22, 22);
    }
  }

  // Gray Point Red-Rock Canyon (Top-Right: u 0.56..0.90, v 0..0.53)
  const gpGrad = ctx.createLinearGradient(size * 0.56, 0, size * 0.9, size * 0.53);
  gpGrad.addColorStop(0, '#4f3324');
  gpGrad.addColorStop(0.55, '#663f2a');
  gpGrad.addColorStop(1, '#583726');
  ctx.fillStyle = gpGrad;
  ctx.fillRect(size * 0.56, 0, size * 0.36, size * 0.535);

  // Canyon elevation contour lines
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.16)';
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

  // Point Camden Beach & Shipping Docks (Bottom-Right)
  ctx.fillStyle = '#28323c';
  ctx.fillRect(size * 0.57, size * 0.53, size * 0.36, size * 0.39);

  // Golden Sand Beach Strip along Eastern Point Camden Coastline
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(size * 0.84, size * 0.49);
  ctx.lineTo(size * 0.94, size * 0.53);
  ctx.lineTo(size * 0.95, size * 0.72);
  ctx.lineTo(size * 0.91, size * 0.86);
  ctx.lineTo(size * 0.8, size * 0.85);
  ctx.lineTo(size * 0.84, size * 0.68);
  ctx.closePath();
  ctx.fillStyle = '#8d744a';
  ctx.fill();
  ctx.restore();

  // Rosewood Autumn Park / Woodland clusters
  ctx.fillStyle = 'rgba(180, 95, 35, 0.22)';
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

  // Subtle 1 km x 1 km tactical coordinate grid (10x10 cells across the 10 km map!)
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.05)';
  ctx.lineWidth = 1.5;
  const kmStep = size / 10;
  for (let i = 0; i <= 10; i++) {
    const pos = i * kmStep;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // 2. Coastal Ocean, Southern Bay, Point Camden Harbor Inlet & Rockport River
  ctx.save();
  const waterGrad = ctx.createLinearGradient(size * 0.6, 0, size, size);
  waterGrad.addColorStop(0, '#0a3358');
  waterGrad.addColorStop(0.6, '#082846');
  waterGrad.addColorStop(1, '#061c33');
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

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Point Camden Harbor Shipping Inlet
  ctx.beginPath();
  ctx.ellipse(size * 0.705, size * 0.76, size * 0.046, size * 0.11, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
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
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.lineWidth = 58;
  ctx.stroke();
  ctx.strokeStyle = '#0c3b64';
  ctx.lineWidth = 44;
  ctx.stroke();
  ctx.restore();

  // 3. Layered High-Contrast Street, Highway, Bridge & Tunnel Network!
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

  // Pass A: Crisp dark road border / casing
  drawRoadPass((e) => !e.isEscapeBridge && !e.isTunnel, '#090b0f', 26);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#05070a', 34);

  // Pass B: Bright high-contrast drivable open-air road surface
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#a3b1c4', 17);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#e2e8f0', 22);

  // Pass C: Center lane markings
  drawRoadPass((e) => !e.isHighway && !e.isEscapeBridge && !e.isTunnel, 'rgba(255, 255, 255, 0.65)', 2.6, [12, 14]);
  drawRoadPass((e) => e.isHighway && !e.isEscapeBridge && !e.isTunnel, '#f59e0b', 4, [18, 12]);

  // Pass D: Cable-Stayed & River Suspension Bridge structural highlights (glowing sky blue rails)
  drawRoadPass((e) => e.isBridge && !e.isEscapeBridge, 'rgba(56, 189, 248, 0.9)', 32, [6, 14]);

  // Pass E: Illuminated Underground Highway Tunnels (distinct deep bore + dashed bright cyan tube!)
  drawRoadPass((e) => !!e.isTunnel, '#090d16', 32);
  drawRoadPass((e) => !!e.isTunnel, '#1e293b', 22);
  drawRoadPass((e) => !!e.isTunnel, '#22d3ee', 5.5, [14, 10]);

  // Draw bold cyan portal rings at both ends of every tunnel!
  for (const edge of EDGE_POLYLINES) {
    if (!edge.isTunnel || edge.points.length < 4) continue;
    for (const pt of [edge.points[1], edge.points[edge.points.length - 2]]) {
      const [tx, ty] = toPx(pt.x, pt.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  // Pass F: Iconic Old Rockport Broken Bridge escape spur
  drawRoadPass((e) => e.isEscapeBridge, '#1a0a0a', 32);
  drawRoadPass((e) => e.isEscapeBridge, '#ef4444', 19, [20, 12]);
  drawRoadPass((e) => e.isEscapeBridge, '#fde047', 4);

  // 4. Paved Junction Hubs & Signalized Traffic-Light Dots at Rockport intersections
  for (const node of ROCKPORT_NODES) {
    if (node.isEscapeBridge) continue;
    const [nx, ny] = toPx(node.x, node.z);
    ctx.beginPath();
    ctx.arc(nx, ny, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#090b0f';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, ny, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, ny, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = node.hasTrafficSignal ? '#22c55e' : '#f59e0b';
    ctx.fill();
  }

  // 5. District Titles & Iconic Landmark Callouts
  const districtLabels = [
    { text: 'ROSEWOOD HILLS', sub: 'AUTUMN CAMPUS & STADIUM', u: 0.25, v: 0.515, color: '#fde68a' },
    { text: 'DOWNTOWN ROCKPORT', sub: 'SKYSCRAPERS & TUNNELS', u: 0.27, v: 0.705, color: '#7dd3fc' },
    { text: 'GRAY POINT CANYON', sub: 'RED-ROCK CLIFFS & TUNNELS', u: 0.73, v: 0.34, color: '#fdba74' },
    { text: 'POINT CAMDEN', sub: 'PALM BEACH & CARGO PORT', u: 0.82, v: 0.705, color: '#6ee7b7' },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const lb of districtLabels) {
    ctx.font = '900 42px "Chakra Petch", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(7, 9, 13, 0.94)';
    ctx.strokeText(lb.text, lb.u * size, lb.v * size);
    ctx.fillStyle = lb.color;
    ctx.fillText(lb.text, lb.u * size, lb.v * size);

    ctx.font = '700 19px "JetBrains Mono", monospace';
    ctx.lineWidth = 6;
    ctx.strokeText(lb.sub, lb.u * size, lb.v * size + 28);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(lb.sub, lb.u * size, lb.v * size + 28);
  }

  // Highway & Landmark Badges
  const badges = [
    { label: 'ROSEWOOD STADIUM', node: NODE_BY_ID.rw_ne_loop, dy: -42, accent: '#f59e0b' },
    { label: 'CLOCKTOWER QUAD', node: NODE_BY_ID.rw_college_s, dy: -38, accent: '#f59e0b' },
    { label: 'LIGHTHOUSE', node: NODE_BY_ID.gp_lighthouse_ne, dy: -40, accent: '#fb923c' },
    { label: 'PALM BEACH', node: NODE_BY_ID.pc_beach_e, dy: -40, accent: '#34d399' },
    { label: 'CARGO PORT', node: NODE_BY_ID.pc_port_se, dy: 40, accent: '#34d399' },
    { label: 'ROCKPORT ARENA', node: NODE_BY_ID.dt_south_stadium, dy: 42, accent: '#38bdf8' },
  ];
  for (const sh of badges) {
    if (!sh.node) continue;
    const [sx, sy] = toPx(sh.node.x, sh.node.z);
    ctx.font = '700 20px "JetBrains Mono", monospace';
    const tw = ctx.measureText(sh.label).width + 22;
    ctx.fillStyle = 'rgba(11, 15, 24, 0.92)';
    ctx.strokeStyle = sh.accent;
    ctx.lineWidth = 3;
    ctx.fillRect(sx - tw / 2, sy + sh.dy - 16, tw, 32);
    ctx.strokeRect(sx - tw / 2, sy + sh.dy - 16, tw, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(sh.label, sx, sy + sh.dy + 1);
  }

  // 6. Graphic 10 x 10 km County Scale Bar (Bottom-Left)
  ctx.save();
  const barX = 48;
  const barY = size - 68;
  const twoKmPx = size * 0.2; // 2 km = 20% of 10 km map
  ctx.fillStyle = 'rgba(9, 12, 18, 0.9)';
  ctx.fillRect(barX - 16, barY - 34, twoKmPx + 32, 62);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(barX - 16, barY - 34, twoKmPx + 32, 62);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(barX, barY + 6, twoKmPx * 0.5, 10);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(barX + twoKmPx * 0.5, barY + 6, twoKmPx * 0.5, 10);
  ctx.textAlign = 'left';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('ROCKPORT COUNTY · 10 × 10 KM   |   SCALE: 2 KM', barX, barY - 10);
  ctx.restore();

  cachedMapUrl = canvas.toDataURL('image/png');
  return cachedMapUrl;
}
