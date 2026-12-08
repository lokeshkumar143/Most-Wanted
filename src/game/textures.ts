import * as THREE from 'three';
import type { CarVisuals } from './types';

const textureCache = new Map<string, THREE.CanvasTexture>();

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, maxAniso = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function getAsphaltTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'asphalt_charcoal_street_v5';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich dark charcoal asphalt tarmac
  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, 512, 512);

  // Realistic fine mineral aggregate grain (subtle charcoal variation)
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 19 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dark rubber-worn wheel tracks in all 4 lanes
  const laneTracks = [92, 168, 344, 420];
  for (const tx of laneTracks) {
    const grad = ctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    grad.addColorStop(0, 'rgba(10,11,15,0)');
    grad.addColorStop(0.5, 'rgba(7,8,12,0.52)');
    grad.addColorStop(1, 'rgba(10,11,15,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - 24, 0, 48, 512);
  }

  // Subtle shoulder rumble strip groove outside the solid edge lines
  ctx.fillStyle = 'rgba(11, 13, 18, 0.72)';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let y = 0; y < 512; y += 16) {
    ctx.fillRect(2, y, 9, 6);
    ctx.fillRect(501, y, 9, 6);
  }

  // Subtle asphalt expansion joints for tactile speed perception
  ctx.fillStyle = 'rgba(8, 9, 13, 0.45)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(14, y, 484, 3);
  }

  // Crisp solid high-visibility off-white outer edge lines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.18)';
  ctx.fillRect(13, 0, 15, 512);
  ctx.fillRect(484, 0, 15, 512);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(16, 0, 9, 512);
  ctx.fillRect(487, 0, 9, 512);

  // Crisp double amber-gold center divider stripes
  ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.fillRect(236, 0, 40, 512);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(243, 0, 8, 512);
  ctx.fillRect(261, 0, 8, 512);

  // Crisp bright white dashed lane dividers
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  for (let y = 12; y < 512; y += 64) {
    ctx.fillRect(128, y, 7, 34);
    ctx.fillRect(377, y, 7, 34);
  }

  // Reflective road cat's-eye studs (amber center + cool white/cyan edge markers)
  for (let y = 32; y < 512; y += 128) {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(253, y, 6, 9);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(27, y + 60, 5, 8);
    ctx.fillRect(480, y + 60, 5, 8);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getIntersectionTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'intersection_charcoal_seamless_v6';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Exact matching dark charcoal asphalt tarmac so roads flow seamlessly into junctions
  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, 512, 512);

  // Matching fine mineral aggregate grain (same charcoal distribution as getAsphaltTexture)
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 19 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle weathered tire-polish patches for realistic urban intersection tarmac
  for (let i = 0; i < 6; i++) {
    const cx = 64 + ((i * 173) % 384);
    const cy = 64 + ((i * 229) % 384);
    const rad = 54 + (i % 3) * 28;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    grad.addColorStop(0, 'rgba(8, 9, 13, 0.28)');
    grad.addColorStop(1, 'rgba(8, 9, 13, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark tar-seal micro-seams
  ctx.strokeStyle = 'rgba(9, 10, 14, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.moveTo(0, 384);
  ctx.lineTo(512, 384);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getCurbStripeTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'fairhaven_granite_curb_v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  // Realistic weathered urban granite/concrete street curb blocks (NO arcade F1 red/white stripes)
  ctx.fillStyle = '#6c727d';
  ctx.fillRect(0, 0, 256, 64);

  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    const tone = i % 2 === 0 ? '#747b87' : '#686f7a';
    ctx.fillStyle = tone;
    ctx.fillRect(x + 1, 2, 62, 58);
    // Vertical expansion joint seam between granite curb stones
    ctx.fillStyle = '#3d424b';
    ctx.fillRect(x, 0, 2, 64);
  }

  // Fine stone aggregate speckle
  for (let i = 0; i < 650; i++) {
    const v = 86 + ((i * 37) % 46);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctx.fillRect((i * 73) % 256, (i * 29) % 64, 2, 2);
  }

  // Top beveled curb lip highlight + dark asphalt gutter shadow at base
  ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.fillRect(0, 0, 256, 7);
  ctx.fillStyle = 'rgba(15, 18, 24, 0.55)';
  ctx.fillRect(0, 52, 256, 12);

  // Subtle recessed amber/white curb reflector dot every 4th block
  ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.fillRect(122, 22, 12, 6);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getCrosswalkTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'fairhaven_zebra_crosswalk_v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Crisp weathered thermoplastic white zebra crosswalk bars
  for (let i = 0; i < 8; i++) {
    const x = 8 + i * 32;
    ctx.fillStyle = 'rgba(236, 240, 245, 0.88)';
    ctx.fillRect(x, 10, 18, 108);
    // Subtle tire wear streaks across white paint
    ctx.fillStyle = 'rgba(24, 26, 32, 0.22)';
    ctx.fillRect(x + 4, 10, 3, 108);
    ctx.fillRect(x + 12, 10, 2, 108);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getContainerTexture(colorHex: string, maxAniso = 8): THREE.CanvasTexture {
  const key = `fairhaven_container_${colorHex}_v1`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 128);

  // Corrugated vertical steel ribs
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(x, 8, 4, 112);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 4, 8, 3, 112);
  }

  // Heavy top and bottom structural frame beams
  ctx.fillStyle = 'rgba(15, 20, 28, 0.45)';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 118, 256, 10);

  // Stenciled freight markings
  ctx.fillStyle = 'rgba(244, 245, 247, 0.85)';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText('FAIRHAVEN PORT', 18, 52);
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(244, 245, 247, 0.65)';
  ctx.fillText('FHP-482910  40FT', 18, 76);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getSidewalkTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'fairhaven_concrete_sidewalk_v2';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Authentic metropolitan poured concrete sidewalk slabs
  ctx.fillStyle = '#525761';
  ctx.fillRect(0, 0, 256, 256);

  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = ((x + y) / tile) % 2 === 0 ? '#5c626d' : '#555b66';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      // Crisp dark concrete expansion joint
      ctx.strokeStyle = 'rgba(18, 21, 28, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  // Fine weathered concrete aggregate + damp urban micro-speckle
  for (let i = 0; i < 1400; i++) {
    const x = (i * 197) % 256;
    const y = (i * 89) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(226, 232, 240, 0.08)' : 'rgba(15, 18, 24, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getRetroGroundTexture(
  biome: 'rosewood' | 'downtown' | 'graypoint' | 'camden',
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `fairhaven_metro_ground_${biome}_v3`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes = {
    // Observatory Hills: Grounded Pacific-Northwest dark slate hillside earth, deep pine turf & retaining gravel
    rosewood: {
      base: '#242b26',
      patches: ['#2a332c', '#1e2520', '#2f382e', '#262d2a', '#212722'],
      speckA: 'rgba(130, 148, 128, 0.11)',
      speckB: 'rgba(12, 16, 14, 0.28)',
    },
    // Downtown Financial District: Dense dark urban concrete blocks, plazas & service tarmac
    downtown: {
      base: '#1f232b',
      patches: ['#252a34', '#1a1e26', '#2a303b', '#222731', '#2d333f'],
      speckA: 'rgba(160, 174, 192, 0.1)',
      speckB: 'rgba(8, 10, 15, 0.3)',
    },
    // Coastal Highway & Bay Cliffs: Weathered coastal basalt rock, concrete promenade & dark cliff shale
    graypoint: {
      base: '#2b2d33',
      patches: ['#35373e', '#24262c', '#3c3b40', '#2e3138', '#333136'],
      speckA: 'rgba(182, 186, 196, 0.11)',
      speckB: 'rgba(14, 15, 20, 0.28)',
    },
    // Harborfront & Industrial Docks: Oil-stained wet port concrete & freight yard tarmac
    camden: {
      base: '#1d2229',
      patches: ['#242a33', '#181c22', '#29303a', '#1f252d', '#232931'],
      speckA: 'rgba(148, 163, 184, 0.1)',
      speckB: 'rgba(8, 11, 16, 0.34)',
    },
  };
  const pal = palettes[biome];

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 512, 512);

  let s = biome === 'rosewood' ? 11 : biome === 'downtown' ? 29 : biome === 'graypoint' ? 47 : 73;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  if (biome === 'downtown' || biome === 'camden') {
    // Urban architectural concrete slabs, parking deck markings & port apron joints
    const block = biome === 'downtown' ? 64 : 128;
    for (let y = 0; y < 512; y += block) {
      for (let x = 0; x < 512; x += block) {
        ctx.fillStyle = pal.patches[Math.floor(rand() * pal.patches.length)];
        ctx.fillRect(x + 1, y + 1, block - 2, block - 2);
        ctx.strokeStyle = 'rgba(10, 12, 18, 0.42)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, block - 2, block - 2);
      }
    }
    if (biome === 'camden') {
      // Subtle industrial yellow port safety guidelines & oil stain patches
      ctx.fillStyle = 'rgba(217, 154, 38, 0.16)';
      ctx.fillRect(0, 250, 512, 6);
      ctx.fillRect(250, 0, 6, 512);
    }
  } else {
    // Grounded hillside & coastal rock strata patches (muted realistic tones, zero cartoon bright green)
    for (let i = 0; i < 120; i++) {
      const cx = rand() * 512;
      const cy = rand() * 512;
      const rx = 28 + rand() * 76;
      const ry = 22 + rand() * 64;
      const rot = rand() * Math.PI;
      ctx.fillStyle = pal.patches[Math.floor(rand() * pal.patches.length)];
      ctx.globalAlpha = 0.45;
      for (const ox of [-512, 0, 512]) {
        for (const oy of [-512, 0, 512]) {
          if (cx + ox + rx < 0 || cx + ox - rx > 512 || cy + oy + ry < 0 || cy + oy - ry > 512) continue;
          ctx.beginPath();
          ctx.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < 6200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = i % 2 === 0 ? pal.speckA : pal.speckB;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = finalizeTexture(canvas, 32, 32, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getWaterShimmerTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'rockport_water_shimmer_v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0a2244');
  grad.addColorStop(0.5, '#0f3057');
  grad.addColorStop(1, '#091d3b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft sunset & twilight sky shimmer ripples across the water surface
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 47.3) * 0.5 + 0.5) * 512;
    const w = 18 + (i % 7) * 9;
    const h = 2 + (i % 3);
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(255, 176, 118, 0.22)'
        : i % 3 === 0
          ? 'rgba(103, 232, 249, 0.24)'
          : 'rgba(186, 230, 253, 0.14)';
    ctx.fillRect(x, y, w, h);
  }

  const tex = finalizeTexture(canvas, 18, 18, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getCottageFacadeTexture(variant: number, maxAniso = 8): THREE.CanvasTexture {
  const key = `village_cottage_facade_v1_${variant}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const wallColors = ['#d8cbb8', '#c8b8a2', '#d2c2aa', '#c2b29b'];
  const trimColors = ['#4a3525', '#3b2c22', '#2f3d36', '#523428'];
  const wall = wallColors[variant % wallColors.length];
  const trim = trimColors[variant % trimColors.length];

  // Warm plaster / stucco upper wall
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 256, 256);

  // Natural stone foundation band along the bottom
  ctx.fillStyle = '#5c5854';
  ctx.fillRect(0, 184, 256, 72);
  ctx.strokeStyle = '#3b3835';
  ctx.lineWidth = 2;
  for (let y = 188; y < 256; y += 16) {
    for (let x = ((y / 16) % 2) * 14; x < 256; x += 28) {
      ctx.fillStyle = (x + y) % 3 === 0 ? '#6b655f' : '#534f4a';
      ctx.fillRect(x + 1, y + 1, 25, 13);
      ctx.strokeRect(x + 1, y + 1, 25, 13);
    }
  }

  // Timber framing beams
  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 178, 256, 8);
  ctx.fillRect(0, 0, 10, 184);
  ctx.fillRect(246, 0, 10, 184);
  ctx.fillRect(123, 0, 10, 184);

  // Warm cozy illuminated cottage windows with wooden shutters & muntins
  const drawWindow = (wx: number, wy: number, ww: number, wh: number) => {
    // Shutters
    ctx.fillStyle = trim;
    ctx.fillRect(wx - 12, wy - 2, 10, wh + 4);
    ctx.fillRect(wx + ww + 2, wy - 2, 10, wh + 4);
    // Warm amber interior glow
    const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.65, '#f59e0b');
    g.addColorStop(1, '#d97706');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);
    // Window frame & mullions
    ctx.strokeStyle = '#36261b';
    ctx.lineWidth = 4;
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.5);
    ctx.lineTo(wx + ww, wy + wh * 0.5);
    ctx.stroke();
  };

  drawWindow(36, 36, 56, 52);
  drawWindow(164, 36, 56, 52);
  drawWindow(36, 112, 56, 50);

  // Timber cottage front door on bottom-right half
  ctx.fillStyle = '#472c1b';
  ctx.fillRect(168, 124, 48, 128);
  ctx.strokeStyle = '#29170d';
  ctx.lineWidth = 4;
  ctx.strokeRect(168, 124, 48, 128);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(180, 138, 24, 24);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(206, 192, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getStationSignTexture(
  title: string,
  subtitle: string,
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `station_sign_${title}_${subtitle}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(14, 14, 484, 8);
  ctx.fillRect(14, 106, 484, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 36px "Chakra Petch", sans-serif';
  ctx.fillText(title, 256, 52);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(subtitle, 256, 86);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getRetroAwningTexture(stripeHex: string, maxAniso = 8): THREE.CanvasTexture {
  const key = `retro_awning_${stripeHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeHex : '#fff4e6';
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  // Scalloped dark trim shadow at bottom edge
  ctx.fillStyle = 'rgba(18, 12, 32, 0.35)';
  ctx.fillRect(0, 56, 256, 8);

  const tex = finalizeTexture(canvas, 2, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getRetroStorefrontSignTexture(
  label: string,
  primaryHex: string,
  secondaryHex: string,
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `retro_neon_sign_${label}_${primaryHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Deep retro midnight sign box
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0c0820');
  bg.addColorStop(1, '#1b1138');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  // Subtle retro CRT scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < 160; y += 6) {
    ctx.fillRect(0, y, 512, 2);
  }

  // Double neon tube border
  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.strokeStyle = secondaryHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 116);

  // Corner retro starbursts / bulbs
  ctx.fillStyle = secondaryHex;
  for (const [bx, by] of [
    [34, 34],
    [478, 34],
    [34, 126],
    [478, 126],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing retro display text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 58px "Chakra Petch", sans-serif';
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 256, 84);
  ctx.shadowBlur = 0;

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getBillboardTexture(
  headline: string,
  subline: string,
  accentHex: string,
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `fairhaven_commercial_billboard_${headline}_${accentHex}_v5`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // AAA Automotive Commercial Launch Billboard (deep obsidian slate + architectural hairline + motorsport accent)
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#0b0d12');
  grad.addColorStop(0.6, '#141923');
  grad.addColorStop(1, '#0d1017');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle diagonal commercial speed-shear graphic on left side
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(118, 0);
  ctx.lineTo(68, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(126, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(90, 256);
  ctx.lineTo(76, 256);
  ctx.closePath();
  ctx.fill();

  // Crisp metallic billboard outer frame
  ctx.strokeStyle = 'rgba(244, 245, 247, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);

  // Small Fairhaven City tag top-right
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('FAIRHAVEN CITY · MOTORSPORT NETWORK', 486, 40);

  // Bold editorial headline
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4f5f7';
  ctx.font = '900 44px "Chakra Petch", sans-serif';
  ctx.fillText(headline, 136, 124);

  // Accent rule
  ctx.fillStyle = accentHex;
  ctx.fillRect(136, 142, 160, 4);

  // Subline
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText(subline, 136, 182);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getChainLinkFenceTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'chainlink_fence';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(186, 210, 240, 0.72)';
  ctx.lineWidth = 2;
  const step = 16;
  for (let i = -128; i < 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }

  const tex = finalizeTexture(canvas, 16, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getHighwaySignTexture(topLine: string, bottomLine: string, maxAniso = 8): THREE.CanvasTexture {
  const key = `fairhaven_interstate_sign_${topLine}_${bottomLine}_v5`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Authentic US Interstate Highway Dark-Green Reflective Gantry Board (#0b5d3b)
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0d633e');
  bg.addColorStop(1, '#08472c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  // Crisp reflective white MUTCD highway border
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);

  // Authentic I-95 Interstate Shield Badge on left side
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(24, 26, 74, 24);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(24, 50, 74, 56);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 26, 74, 80);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('INTERSTATE', 61, 43);
  ctx.font = '900 32px "Chakra Petch", sans-serif';
  ctx.fillText('95', 61, 88);

  // Highway exit destination headline + lane subline
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(topLine, 116, 68);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(bottomLine, 116, 108);

  // Downward lane arrows along bottom edge
  ctx.fillStyle = '#f8fafc';
  for (const ax of [190, 320, 440]) {
    ctx.beginPath();
    ctx.moveTo(ax, 144);
    ctx.lineTo(ax - 12, 126);
    ctx.lineTo(ax - 5, 126);
    ctx.lineTo(ax - 5, 116);
    ctx.lineTo(ax + 5, 116);
    ctx.lineTo(ax + 5, 126);
    ctx.lineTo(ax + 12, 126);
    ctx.closePath();
    ctx.fill();
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getSkyDomeTexture(): THREE.CanvasTexture {
  const key = 'fairhaven_cinematic_dusk_sky_v5';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Cinematic AAA Metropolitan Dusk / Golden-Hour-to-Moonlight Sky Dome (zero cartoon sliced OutRun sun!)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#070b14');
  grad.addColorStop(0.22, '#0f1b2e');
  grad.addColorStop(0.42, '#1e324f');
  grad.addColorStop(0.55, '#3b4e6b');
  grad.addColorStop(0.64, '#8b6355');
  grad.addColorStop(0.71, '#d88c51');
  grad.addColorStop(0.77, '#4c3e4c');
  grad.addColorStop(1.0, '#121620');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle high-altitude twilight stars
  for (let i = 0; i < 200; i++) {
    const sx = (i * 193.7) % 1024;
    const sy = (i * 67.3) % 195;
    const alpha = 0.18 + ((i * 29) % 100) / 170;
    const size = i % 9 === 0 ? 2.0 : 1.2;
    ctx.fillStyle = `rgba(226, 238, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, size, size);
  }

  // Soft natural atmospheric sunset glow low over Fairhaven Bay
  const sunX = 512;
  const sunY = 336;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 290);
  halo.addColorStop(0, 'rgba(255, 224, 174, 0.72)');
  halo.addColorStop(0.28, 'rgba(232, 138, 84, 0.34)');
  halo.addColorStop(0.62, 'rgba(92, 74, 102, 0.14)');
  halo.addColorStop(1, 'rgba(20, 30, 48, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1024, 512);

  // Layered realistic coastal stratocumulus cloud bands
  for (let i = 0; i < 64; i++) {
    const cx = (i * 157.3) % 1024;
    const cy = 128 + ((i * 53.9) % 175);
    const rx = 58 + (i % 7) * 26;
    const ry = 7 + (i % 4) * 5;
    ctx.fillStyle =
      cy > 250
        ? 'rgba(238, 162, 114, 0.16)'
        : i % 2 === 0
          ? 'rgba(148, 175, 210, 0.12)'
          : 'rgba(22, 32, 52, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getBuildingFacadeTexture(
  variant: 'rosewood' | 'camden' | 'downtown' | 'graypoint',
  seed: number,
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `fairhaven_aaa_facade_v5_${variant}_${seed}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Helper: Realistic illuminated GTA/NFS ground-floor commercial storefront with awnings & warm lobby glass
  const drawMetropolitanStorefront = (
    stoneHex: string,
    fasciaHex: string,
    windowWarmHex: string,
    baseHex: string,
  ) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 392, 256, 120);

    // Architectural stone lintel + subtle backlit fascia sign bar
    ctx.fillStyle = stoneHex;
    ctx.fillRect(0, 384, 256, 14);
    ctx.fillStyle = fasciaHex;
    ctx.fillRect(10, 388, 236, 5);

    const drawBayWindow = (x: number, w: number) => {
      const wg = ctx.createLinearGradient(x, 408, x, 484);
      wg.addColorStop(0, windowWarmHex);
      wg.addColorStop(0.75, '#42362d');
      wg.addColorStop(1, '#1a1e26');
      ctx.fillStyle = wg;
      ctx.fillRect(x, 408, w, 76);
      // Interior ceiling lights + window mullions
      ctx.fillStyle = 'rgba(255, 244, 214, 0.42)';
      ctx.fillRect(x + 6, 412, w - 12, 8);
      ctx.strokeStyle = '#1c2029';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, 409, w - 2, 74);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, 409);
      ctx.lineTo(x + w * 0.5, 483);
      ctx.stroke();
    };

    drawBayWindow(12, 84);
    drawBayWindow(160, 84);

    // Recessed glass lobby entrance
    ctx.fillStyle = '#181d26';
    ctx.fillRect(104, 406, 48, 106);
    ctx.fillStyle = '#f5d28e';
    ctx.fillRect(110, 414, 36, 54);
    ctx.fillStyle = '#0f131a';
    ctx.fillRect(126, 414, 4, 98);

    // Granite plinth base below storefront windows
    ctx.fillStyle = stoneHex;
    ctx.fillRect(0, 486, 102, 26);
    ctx.fillRect(154, 486, 102, 26);
  };

  if (variant === 'rosewood') {
    // Observatory Hills & Midtown: Art Deco Limestone, Warm Sandstone & Brick Mid-Rise Residences
    const tones = ['#5a534c', '#6b5b4e', '#4c4f57', '#61463e'];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 256, 512);

    // Subtle stone masonry courses
    for (let y = 0; y < 386; y += 20) {
      ctx.fillStyle = 'rgba(15, 18, 24, 0.16)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Art Deco carved limestone cornice & vertical piers
    ctx.fillStyle = '#b9b1a5';
    ctx.fillRect(0, 0, 256, 16);
    ctx.fillRect(0, 0, 10, 386);
    ctx.fillRect(246, 0, 10, 386);

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 20 + c * 56;
        const wy = 34 + r * 68;
        ctx.fillStyle = '#c4bdb2';
        ctx.fillRect(wx - 3, wy - 4, 42, 5);
        const litMode = (r * 7 + c * 3 + seed) % 6;
        ctx.fillStyle =
          litMode === 0 || litMode === 1
            ? '#f3d494'
            : litMode === 2
              ? '#c5d6ea'
              : '#1e2430';
        ctx.fillRect(wx, wy, 36, 46);
        ctx.fillStyle = 'rgba(18, 22, 30, 0.58)';
        ctx.fillRect(wx + 17, wy, 2, 46);
        ctx.fillRect(wx, wy + 22, 36, 2);
      }
    }

    drawMetropolitanStorefront('#9a9288', '#d97706', '#f4d38c', '#2b2d34');
  } else if (variant === 'camden') {
    // Harborfront & Industrial Docks: Weathered Port Brick, Corrugated Steel & Freight Office Masonry
    const dockBases = ['#3a3f48', '#4d3a35', '#2e353f', '#444952'];
    ctx.fillStyle = dockBases[seed % dockBases.length];
    ctx.fillRect(0, 0, 256, 512);

    // Industrial steel ribs & concrete lintels
    for (let y = 24; y < 380; y += 64) {
      ctx.fillStyle = 'rgba(20, 24, 30, 0.35)';
      ctx.fillRect(0, y, 256, 6);
      ctx.fillStyle = 'rgba(200, 210, 224, 0.1)';
      ctx.fillRect(0, y + 6, 256, 3);
    }

    // Industrial factory multi-pane steel windows with warm sodium interior glow
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 18 + c * 58;
        const wy = 38 + r * 64;
        const lit = (r * 5 + c * 3 + seed) % 4 !== 0;
        ctx.fillStyle = lit ? (c % 2 === 0 ? '#f0c674' : '#b8cee0') : '#1a2029';
        ctx.fillRect(wx, wy, 42, 36);
        ctx.strokeStyle = '#242933';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 42, 36);
        ctx.fillStyle = '#242933';
        ctx.fillRect(wx + 20, wy, 2, 36);
      }
    }

    drawMetropolitanStorefront('#58606d', '#e59a24', '#e8c170', '#1d222a');
  } else if (variant === 'graypoint') {
    // Coastal Bayfront Towers: Architectural Concrete, Travertine & Panoramic Glass Balconies
    const coastalBases = ['#454c56', '#59554f', '#3b444f', '#524e49'];
    ctx.fillStyle = coastalBases[seed % coastalBases.length];
    ctx.fillRect(0, 0, 256, 512);

    // Horizontal concrete balcony slabs
    for (let r = 0; r < 5; r++) {
      const y = 42 + r * 68;
      ctx.fillStyle = '#9aa3ae';
      ctx.fillRect(0, y + 42, 256, 10);
      ctx.fillStyle = '#2b313c';
      ctx.fillRect(0, y + 52, 256, 4);
      for (let c = 0; c < 3; c++) {
        const wx = 16 + c * 78;
        const lit = (r * 3 + c * 2 + seed) % 4 !== 0;
        ctx.fillStyle = lit ? (r % 2 === 0 ? '#f4d9a0' : '#bdd4eb') : '#1c2430';
        ctx.fillRect(wx, y, 62, 40);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(wx, y, 62, 10);
      }
    }

    drawMetropolitanStorefront('#8a929e', '#38bdf8', '#f0d59c', '#222730');
  } else {
    // Downtown Fairhaven Financial High-Rises: Glass Curtain-Wall Skyscrapers & Stepped Steel Towers!
    const towerBases = ['#1b2330', '#1f2836', '#19212c', '#232a36'];
    const mullionColors = ['#3b475a', '#465266', '#334155', '#4b5563'];
    const accent = seed % 3 === 0 ? '#e62e2d' : seed % 3 === 1 ? '#f59e0b' : '#94a3b8';
    ctx.fillStyle = towerBases[seed % towerBases.length];
    ctx.fillRect(0, 0, 256, 512);

    // Crisp aluminum curtain-wall vertical pilasters
    ctx.fillStyle = mullionColors[seed % mullionColors.length];
    for (let x = 0; x <= 256; x += 32) {
      ctx.fillRect(x, 0, 4, 386);
    }

    // Subtle architectural top parapet accent line
    ctx.fillStyle = accent;
    ctx.fillRect(0, 4, 256, 4);

    // Dense realistic office floor glass bands (warm amber executive offices + cool fluorescent floors + dark glass)
    for (let r = 0; r < 11; r++) {
      const y = 14 + r * 33;
      ctx.fillStyle = '#111620';
      ctx.fillRect(0, y, 256, 7);
      for (let c = 0; c < 8; c++) {
        const x = 5 + c * 32;
        const hash = (r * 13 + c * 7 + seed * 5) % 11;
        ctx.fillStyle =
          hash === 0 || hash === 3 || hash === 7
            ? '#e8d5a8'
            : hash === 1 || hash === 5
              ? '#b9d2ea'
              : hash === 4
                ? '#7a94b0'
                : '#1f2b3c';
        ctx.fillRect(x, y + 7, 26, 22);
        // Subtle sky glass specular reflection sheen
        ctx.fillStyle = 'rgba(226, 238, 255, 0.13)';
        ctx.fillRect(x, y + 7, 26, 7);
      }
    }

    drawMetropolitanStorefront('#4b5563', accent, '#f0d69e', '#141820');
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 64);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.48)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function createCarLiveryTexture(visuals: CarVisuals, maxAniso = 8): THREE.CanvasTexture {
  const key = `livery_${visuals.paintColor}_${visuals.secondaryColor}_${visuals.vinyl}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = visuals.paintColor;
  ctx.fillRect(0, 0, 512, 512);

  if (visuals.vinyl === 'm3gtr') {
    ctx.fillStyle = visuals.secondaryColor || '#164ea8';
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(512, 70);
    ctx.lineTo(512, 200);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.lineTo(512, 230);
    ctx.lineTo(512, 265);
    ctx.lineTo(0, 325);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#eef3fa';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(512, 70);
    ctx.moveTo(0, 260);
    ctx.lineTo(512, 200);
    ctx.stroke();
  } else if (visuals.vinyl === 'stripes') {
    ctx.fillStyle = visuals.secondaryColor;
    ctx.fillRect(190, 0, 44, 512);
    ctx.fillRect(278, 0, 44, 512);
  } else if (visuals.vinyl === 'twotone') {
    ctx.fillStyle = visuals.secondaryColor;
    ctx.fillRect(0, 240, 512, 272);
    ctx.fillStyle = '#d99a26';
    ctx.fillRect(0, 232, 512, 12);
  } else if (visuals.vinyl === 'flames') {
    ctx.fillStyle = visuals.secondaryColor;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 80 + i * 72);
      ctx.quadraticCurveTo(180, 40 + i * 72, 340, 95 + i * 72);
      ctx.quadraticCurveTo(210, 115 + i * 72, 0, 125 + i * 72);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function createPoliceLiveryTexture(
  variant: 'civic' | 'state' | 'corvette' | 'cross',
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `police_${variant}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'civic') {
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#eceae2';
    ctx.fillRect(0, 160, 512, 192);
    ctx.fillStyle = '#d49524';
    ctx.fillRect(0, 152, 512, 10);
    ctx.fillRect(0, 352, 512, 10);
  } else if (variant === 'state') {
    ctx.fillStyle = '#1e2736';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#d8dee8';
    ctx.fillRect(0, 190, 512, 130);
    ctx.fillStyle = '#c92a2a';
    ctx.fillRect(0, 244, 512, 22);
  } else if (variant === 'corvette') {
    ctx.fillStyle = '#f0eee8';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 200, 512, 110);
    ctx.fillStyle = '#d99a26';
    ctx.fillRect(0, 192, 512, 10);
  } else {
    ctx.fillStyle = '#121316';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#cfd6df';
    ctx.fillRect(0, 210, 512, 92);
    ctx.fillStyle = '#e03131';
    ctx.fillRect(0, 202, 512, 8);
  }

  ctx.fillStyle = variant === 'corvette' ? '#f0eee8' : '#181a1e';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FAIRHAVEN PD', 256, 268);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}
