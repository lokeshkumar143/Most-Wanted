import * as THREE from 'three';

const badgeTextureCache = new Map<string, THREE.CanvasTexture>();
const wordmarkTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates and caches a crisp 256x256 circular metallic emblem texture for
 * mounting directly onto 3D vehicle front noses, rear decklids, and all 4 wheel center caps.
 * Visually matches every single manufacturer emblem in BrandLogo.tsx 1-to-1.
 */
export function getBrandBadgeTexture(brand: string, maxAniso = 8): THREE.CanvasTexture {
  const key = brand.trim().toLowerCase();
  const cached = badgeTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer machined chrome medallion bezel (shared high-contrast mount base)
  const rimGrad = ctx.createLinearGradient(0, 0, size, size);
  rimGrad.addColorStop(0, '#f8fafc');
  rimGrad.addColorStop(0.45, '#94a3b8');
  rimGrad.addColorStop(1, '#e2e8f0');
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0f17';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  if (key === 'bmw') {
    // Black outer ring + quartered Bavarian blue/white inner roundel
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 80, Math.PI, Math.PI * 1.5);
    ctx.closePath();
    ctx.fillStyle = '#1c69d4';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 80, 0, Math.PI * 0.5);
    ctx.closePath();
    ctx.fillStyle = '#1c69d4';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('B M W', cx, 36);
  } else if (key === 'ferrari') {
    // Iconic Modenese yellow shield + Italian tricolore + prancing stallion
    ctx.beginPath();
    ctx.moveTo(60, 32);
    ctx.lineTo(196, 32);
    ctx.lineTo(196, 124);
    ctx.quadraticCurveTo(196, 198, cx, 232);
    ctx.quadraticCurveTo(60, 198, 60, 124);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#111318';
    ctx.stroke();
    // Tricolore
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(64, 36, 128, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 48, 128, 12);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(64, 60, 128, 12);
    // Stallion silhouette
    ctx.fillStyle = '#111318';
    ctx.beginPath();
    ctx.moveTo(142, 86);
    ctx.lineTo(116, 102);
    ctx.lineTo(94, 126);
    ctx.lineTo(116, 134);
    ctx.lineTo(100, 174);
    ctx.lineTo(126, 168);
    ctx.lineTo(132, 200);
    ctx.lineTo(150, 198);
    ctx.lineTo(146, 158);
    ctx.lineTo(172, 134);
    ctx.lineTo(164, 104);
    ctx.closePath();
    ctx.fill();
    ctx.font = '900 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S', 88, 196);
    ctx.fillText('F', 168, 196);
  } else if (key === 'lamborghini') {
    // Black & gold crest shield + golden charging bull
    ctx.beginPath();
    ctx.moveTo(56, 40);
    ctx.lineTo(cx, 24);
    ctx.lineTo(200, 40);
    ctx.lineTo(200, 126);
    ctx.quadraticCurveTo(200, 198, cx, 232);
    ctx.quadraticCurveTo(56, 198, 56, 126);
    ctx.closePath();
    ctx.fillStyle = '#0c0e13';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e2b444';
    ctx.stroke();
    ctx.fillStyle = '#f2c95d';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAMBORGHINI', cx, 76);
    ctx.beginPath();
    ctx.moveTo(78, 146);
    ctx.quadraticCurveTo(106, 104, 154, 112);
    ctx.lineTo(182, 98);
    ctx.lineTo(172, 126);
    ctx.lineTo(188, 148);
    ctx.lineTo(168, 184);
    ctx.lineTo(152, 184);
    ctx.lineTo(154, 154);
    ctx.lineTo(132, 152);
    ctx.lineTo(124, 192);
    ctx.lineTo(108, 192);
    ctx.lineTo(112, 158);
    ctx.lineTo(88, 190);
    ctx.lineTo(74, 182);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'porsche') {
    // Golden Stuttgart shield crest
    ctx.beginPath();
    ctx.moveTo(54, 34);
    ctx.lineTo(202, 34);
    ctx.lineTo(202, 124);
    ctx.quadraticCurveTo(202, 198, cx, 232);
    ctx.quadraticCurveTo(54, 198, 54, 124);
    ctx.closePath();
    ctx.fillStyle = '#d4a73d';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f4d57a';
    ctx.stroke();
    ctx.fillStyle = '#14171f';
    ctx.fillRect(60, 42, 136, 26);
    ctx.fillStyle = '#f4d57a';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PORSCHE', cx, 62);
    // Red & black bars
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#b91c1c' : '#111319';
      ctx.fillRect(cx, 78 + i * 18, 68, 12);
      ctx.fillRect(60, 136 + i * 18, 68, 12);
    }
    // Center inner crest
    ctx.fillStyle = '#e7c258';
    ctx.strokeStyle = '#111319';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.rect(100, 108, 56, 64);
    ctx.fill();
    ctx.stroke();
  } else if (key === 'mclaren') {
    // Papaya-scarlet sweeping speedmark swoosh
    ctx.fillStyle = '#ff4514';
    ctx.beginPath();
    ctx.moveTo(46, 160);
    ctx.bezierCurveTo(88, 92, 158, 66, 214, 82);
    ctx.bezierCurveTo(222, 86, 216, 104, 196, 114);
    ctx.bezierCurveTo(162, 132, 136, 154, 122, 174);
    ctx.bezierCurveTo(138, 144, 160, 122, 174, 110);
    ctx.bezierCurveTo(134, 112, 92, 134, 58, 170);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('McLAREN', cx, 206);
  } else if (key === 'bugatti') {
    // Iconic red oval + beaded white border + EB BUGATTI
    ctx.beginPath();
    ctx.ellipse(cx, cy, 108, 68, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d91424';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 95, 55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.fillText('EB', cx, 108);
    ctx.font = '900 34px sans-serif';
    ctx.fillText('BUGATTI', cx, 154);
  } else if (key === 'mercedes-benz') {
    // Precision metallic chrome 3-pointed star
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
    const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    ctx.fillStyle = '#f8fafc';
    for (const a of angles) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.16) * 24, cy + Math.sin(a - 0.16) * 24);
      ctx.lineTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96);
      ctx.lineTo(cx + Math.cos(a + 0.16) * 24, cy + Math.sin(a + 0.16) * 24);
      ctx.closePath();
      ctx.fill();
    }
  } else if (key === 'aston martin') {
    // Wide sculpted silver wings + British racing green center bar
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(18, 96);
    ctx.lineTo(238, 96);
    ctx.lineTo(214, 156);
    ctx.quadraticCurveTo(cx, 182, 42, 156);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, 114);
    ctx.lineTo(228, 114);
    ctx.moveTo(36, 132);
    ctx.lineTo(220, 132);
    ctx.stroke();
    ctx.fillStyle = '#0a5c36';
    ctx.fillRect(58, 90, 140, 38);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(58, 90, 140, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ASTON MARTIN', cx, 115);
  } else if (key === 'chevrolet') {
    // Gold metallic bowtie with silver bevel
    ctx.beginPath();
    ctx.moveTo(26, 98);
    ctx.lineTo(90, 98);
    ctx.lineTo(90, 76);
    ctx.lineTo(166, 76);
    ctx.lineTo(166, 98);
    ctx.lineTo(230, 98);
    ctx.lineTo(210, 158);
    ctx.lineTo(166, 158);
    ctx.lineTo(166, 180);
    ctx.lineTo(90, 180);
    ctx.lineTo(90, 158);
    ctx.lineTo(46, 158);
    ctx.closePath();
    ctx.fillStyle = '#e2b43b';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();
  } else if (key === 'ford') {
    // Royal Ford blue oval + italic script
    ctx.beginPath();
    ctx.ellipse(cx, cy, 108, 62, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#003478';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic bold 60px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Ford', cx, 148);
  } else if (key === 'dodge') {
    // Twin forward-slanted crimson stripes
    ctx.fillStyle = '#ef1d2e';
    ctx.beginPath();
    ctx.moveTo(58, 180);
    ctx.lineTo(106, 72);
    ctx.lineTo(142, 72);
    ctx.lineTo(94, 180);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(122, 180);
    ctx.lineTo(170, 72);
    ctx.lineTo(206, 72);
    ctx.lineTo(158, 180);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'volkswagen') {
    // Deep blue roundel + crisp stacked V over W
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.fillStyle = '#102952';
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(82, 54);
    ctx.lineTo(cx, 134);
    ctx.lineTo(174, 54);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(56, 94);
    ctx.lineTo(96, 196);
    ctx.lineTo(cx, 142);
    ctx.lineTo(160, 196);
    ctx.lineTo(200, 94);
    ctx.stroke();
  } else if (key === 'fiat') {
    // Crimson rounded shield + crisp FIAT
    ctx.fillStyle = '#9f1229';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(52, 60, 152, 136, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FIAT', cx, 148);
  } else if (key === 'toyota') {
    // Three interlocking silver ellipses
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 102, 68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy - 28, 66, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 28, 60, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'lexus') {
    // Sleek swept silver L inside oval
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 102, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(146, 68);
    ctx.lineTo(84, 158);
    ctx.lineTo(186, 158);
    ctx.lineTo(176, 174);
    ctx.lineTo(60, 174);
    ctx.lineTo(126, 68);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'mazda') {
    // Winged silver M inside oval
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 102, 76, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(46, 94);
    ctx.quadraticCurveTo(96, 106, cx, 166);
    ctx.quadraticCurveTo(160, 106, 210, 94);
    ctx.quadraticCurveTo(164, 128, cx, 190);
    ctx.quadraticCurveTo(92, 128, 46, 94);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'mitsubishi') {
    // Three sharp crimson diamonds
    ctx.fillStyle = '#e60012';
    const drawPoly = (pts: [number, number][]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };
    drawPoly([
      [128, 34],
      [162, 88],
      [128, 142],
      [94, 88],
    ]);
    drawPoly([
      [128, 142],
      [190, 142],
      [224, 198],
      [162, 198],
    ]);
    drawPoly([
      [128, 142],
      [66, 142],
      [32, 198],
      [94, 198],
    ]);
  } else if (key === 'subaru') {
    // Deep navy oval + 6-star Pleiades cluster
    ctx.beginPath();
    ctx.ellipse(cx, cy, 106, 68, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0d2b66';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();
    const drawStar = (sx: number, sy: number, r: number) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.24, sy - r * 0.24);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.24, sy + r * 0.24);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.24, sy + r * 0.24);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.24, sy - r * 0.24);
      ctx.closePath();
      ctx.fill();
    };
    drawStar(86, 128, 38);
    drawStar(140, 102, 18);
    drawStar(184, 106, 16);
    drawStar(166, 134, 15);
    drawStar(202, 142, 14);
    drawStar(144, 164, 15);
  } else if (key === 'nissan') {
    // Chrome circle + NISSAN horizontal bar
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#111622';
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 8;
    ctx.fillRect(22, 98, 212, 60);
    ctx.strokeRect(22, 98, 212, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NISSAN', cx, 142);
  } else if (key === 'honda') {
    // Chrome rounded trapezoid + sculptural silver H
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(46, 54);
    ctx.lineTo(210, 54);
    ctx.lineTo(194, 202);
    ctx.lineTo(62, 202);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(68, 72);
    ctx.lineTo(94, 72);
    ctx.lineTo(102, 124);
    ctx.lineTo(154, 124);
    ctx.lineTo(162, 72);
    ctx.lineTo(188, 72);
    ctx.lineTo(172, 188);
    ctx.lineTo(148, 188);
    ctx.lineTo(154, 144);
    ctx.lineTo(102, 144);
    ctx.lineTo(108, 188);
    ctx.lineTo(84, 188);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'audi') {
    // Four interlocking chrome rings
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 11;
    for (const rx of [68, 108, 148, 188]) {
      ctx.beginPath();
      ctx.arc(rx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (key === 'alfa romeo') {
    // Navy outer ring + Milanese crimson cross + green serpent
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fillStyle = '#0f2554';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 82, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = '#93c5fd';
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(82, 60, 20, 136);
    ctx.fillRect(48, 118, 80, 20);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(162, 72);
    ctx.bezierCurveTo(182, 92, 142, 118, 170, 140);
    ctx.bezierCurveTo(188, 156, 148, 174, 168, 192);
    ctx.stroke();
    ctx.strokeStyle = '#e2b444';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'rimac') {
    // Futuristic hexagon + silver/electric-cyan cravat R emblem
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * 102;
      const py = cy + Math.sin(a) * 102;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(82, 82);
    ctx.lineTo(cx, 114);
    ctx.lineTo(174, 82);
    ctx.lineTo(156, 128);
    ctx.lineTo(180, 180);
    ctx.lineTo(cx, 148);
    ctx.lineTo(76, 180);
    ctx.lineTo(100, 128);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(cx, 54);
    ctx.lineTo(144, 102);
    ctx.lineTo(cx, 128);
    ctx.lineTo(112, 102);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  badgeTextureCache.set(key, tex);
  return tex;
}

/**
 * Generates and caches a crisp 512x128 brushed-chrome rear trunk brand lettering plaque
 * (e.g. "F E R R A R I  ·  488 PISTA") mounted directly on the 3D rear decklid/fascia.
 */
export function getBrandWordmarkTexture(
  brand: string,
  model: string,
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `${brand.trim().toLowerCase()}__${model.trim().toLowerCase()}`;
  const cached = wordmarkTextureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle dark brushed carbon mounting bar so chrome lettering pops on any paint color
  ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
  ctx.beginPath();
  ctx.roundRect(10, 14, w - 20, h - 28, 12);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.stroke();

  // Brand name in wide-tracked chrome lettering
  const brandUpper = brand.toUpperCase();
  const chromeGrad = ctx.createLinearGradient(0, 20, 0, 82);
  chromeGrad.addColorStop(0, '#ffffff');
  chromeGrad.addColorStop(0.55, '#cbd5e1');
  chromeGrad.addColorStop(1, '#f8fafc');

  ctx.fillStyle = chromeGrad;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const brandFontSize = brandUpper.length > 10 ? 36 : 44;
  ctx.font = `900 ${brandFontSize}px sans-serif`;
  ctx.fillText(brandUpper, w / 2, 52);

  // Model designation below in crisp motorsport accent
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 22px monospace';
  ctx.fillText(model.toUpperCase(), w / 2, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  wordmarkTextureCache.set(key, tex);
  return tex;
}
