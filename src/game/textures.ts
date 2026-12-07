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
  const key = 'retro_outrun_curb_v4';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  // Iconic OutRun / Arcade Retro Crimson-Red & Crisp White racing rumble curbs!
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff2a55' : '#f4f6fb';
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  // Subtle dark bevel bottom & bright highlight top
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillStyle = 'rgba(18, 12, 32, 0.35)';
  ctx.fillRect(0, 54, 256, 10);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getSidewalkTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'retro_sidewalk_tiles_v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Cool twilight paved retro boulevard sidewalk tiles
  ctx.fillStyle = '#2d2b44';
  ctx.fillRect(0, 0, 256, 256);

  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = ((x + y) / tile) % 2 === 0 ? '#373452' : '#2f2d47';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(165, 180, 252, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 3, y + 3, tile - 6, tile - 6);
    }
  }

  // Subtle retro pink/cyan neon light reflection flecks on damp pavement
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 65, 130, 0.08)' : 'rgba(56, 189, 248, 0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getRetroGroundTexture(
  biome: 'rosewood' | 'downtown' | 'graypoint' | 'camden',
  maxAniso = 8,
): THREE.CanvasTexture {
  const key = `natural_terrain_ground_${biome}_v2`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes = {
    // Rosewood: Lush twilight countryside meadow grass, rolling turf & farmland soil
    rosewood: {
      base: '#1e3322',
      patches: ['#254029', '#192b1d', '#2c4a2e', '#324424', '#233622'],
      speckA: 'rgba(116, 178, 92, 0.16)',
      speckB: 'rgba(18, 30, 18, 0.24)',
    },
    // Downtown: Realistic dark urban concrete plazas & courtyard flagstones (no flat wireframe grid)
    downtown: {
      base: '#1c222e',
      patches: ['#232a38', '#181e29', '#262e3d', '#1f2633', '#2a3242'],
      speckA: 'rgba(148, 163, 184, 0.12)',
      speckB: 'rgba(10, 14, 24, 0.28)',
    },
    // Gray Point: Warm stratified sandstone earth, ochre canyon soil & desert scrub
    graypoint: {
      base: '#4a2b25',
      patches: ['#5c352c', '#3d221f', '#6b3e2e', '#462b26', '#543528'],
      speckA: 'rgba(217, 138, 92, 0.16)',
      speckB: 'rgba(34, 15, 14, 0.25)',
    },
    // Point Camden: Weathered coastal concrete, harbor tarmac & warm dune sand patches
    camden: {
      base: '#242e3b',
      patches: ['#2c3847', '#1f2834', '#313d4d', '#293543', '#23303d'],
      speckA: 'rgba(164, 198, 214, 0.12)',
      speckB: 'rgba(12, 18, 28, 0.25)',
    },
  };
  const pal = palettes[biome];

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 512, 512);

  // Seeded organic terrain blotches & meadow/earth variation (seamless tileable wrapping)
  let s = biome === 'rosewood' ? 11 : biome === 'downtown' ? 29 : biome === 'graypoint' ? 47 : 73;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  if (biome === 'downtown') {
    // Urban architectural courtyard paver slabs & subtle concrete expansion joints
    const block = 64;
    for (let y = 0; y < 512; y += block) {
      for (let x = 0; x < 512; x += block) {
        ctx.fillStyle = pal.patches[Math.floor(rand() * pal.patches.length)];
        ctx.fillRect(x + 1, y + 1, block - 2, block - 2);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, block - 2, block - 2);
      }
    }
  } else {
    // Organic rolling terrain patches (meadows, fields, canyon strata, coastal turf)
    for (let i = 0; i < 120; i++) {
      const cx = rand() * 512;
      const cy = rand() * 512;
      const rx = 28 + rand() * 76;
      const ry = 22 + rand() * 64;
      const rot = rand() * Math.PI;
      ctx.fillStyle = pal.patches[Math.floor(rand() * pal.patches.length)];
      ctx.globalAlpha = 0.42;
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

  // Fine natural grain (grass blades, pebbles, concrete aggregate)
  for (let i = 0; i < 6200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = i % 2 === 0 ? pal.speckA : pal.speckB;
    ctx.fillRect(x, y, biome === 'rosewood' ? 2 : 3, biome === 'rosewood' ? 5 : 2);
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
  const key = `retro_billboard_${headline}_${accentHex}_v4`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // 80s Synthwave Sunset Billboard Backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0f0726');
  grad.addColorStop(0.55, '#3b114d');
  grad.addColorStop(1, '#120b24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Retro sliced sunset sun motif on left side of billboard
  const sunX = 112;
  const sunY = 128;
  const sunGrad = ctx.createLinearGradient(sunX, sunY - 68, sunX, sunY + 68);
  sunGrad.addColorStop(0, '#ffe066');
  sunGrad.addColorStop(0.5, '#ff7b3b');
  sunGrad.addColorStop(1, '#ff2a6d');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 68, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal OutRun sun slice cutouts
  ctx.fillStyle = '#290d3a';
  for (let sy = sunY + 4; sy < sunY + 70; sy += 13) {
    ctx.fillRect(sunX - 72, sy, 144, 5);
  }

  // Retro horizon laser line
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 198, 484, 3);

  // Neon outer frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 216);

  // Bold 80s arcade typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 16;
  ctx.font = '900 48px "Chakra Petch", sans-serif';
  ctx.fillText(headline, 326, 114);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fde047';
  ctx.font = '800 25px "JetBrains Mono", monospace';
  ctx.fillText(subline, 326, 168);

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
  const key = `retro_sign_${topLine}_${bottomLine}_v4`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Retro 80s Sunset Highway Teal-Emerald Gantry Sign with glowing neon trim!
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0c4f4c');
  bg.addColorStop(1, '#08333a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topLine, 256, 68);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText(bottomLine, 256, 118);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getSkyDomeTexture(): THREE.CanvasTexture {
  const key = 'rockport_retro_outrun_sky_v4';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Iconic Retro 80s/90s OutRun Twilight Sunset Sky Dome:
  // Deep starlit midnight indigo -> violet -> synth magenta -> coral rose -> warm golden-amber horizon
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#070418');
  grad.addColorStop(0.18, '#190b38');
  grad.addColorStop(0.35, '#4b1457');
  grad.addColorStop(0.47, '#a82266');
  grad.addColorStop(0.55, '#f25757');
  grad.addColorStop(0.62, '#ff9f43');
  grad.addColorStop(0.69, '#ffcf6b');
  grad.addColorStop(0.76, '#5d2148');
  grad.addColorStop(1.0, '#160c28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle upper-zenith twilight starfield
  for (let i = 0; i < 240; i++) {
    const sx = Math.random() * 1024;
    const sy = Math.random() * 185;
    const alpha = 0.25 + Math.random() * 0.7;
    const size = Math.random() > 0.85 ? 2.4 : 1.4;
    ctx.fillStyle = i % 5 === 0 ? `rgba(125, 211, 252, ${alpha})` : `rgba(255, 245, 255, ${alpha})`;
    ctx.fillRect(sx, sy, size, size);
  }

  // Soft warm horizon bloom behind the giant retro sun
  const sunX = 512;
  const sunY = 276;
  const halo = ctx.createRadialGradient(sunX, sunY, 35, sunX, sunY, 270);
  halo.addColorStop(0, 'rgba(255, 232, 138, 0.88)');
  halo.addColorStop(0.35, 'rgba(255, 102, 102, 0.45)');
  halo.addColorStop(0.7, 'rgba(184, 34, 110, 0.18)');
  halo.addColorStop(1, 'rgba(184, 34, 110, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1024, 512);

  // Iconic Massive Sliced Retro Sunset Sun Disc!
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, 82, 0, Math.PI * 2);
  ctx.clip();

  const discGrad = ctx.createLinearGradient(sunX, sunY - 82, sunX, sunY + 82);
  discGrad.addColorStop(0.0, '#fff7b2');
  discGrad.addColorStop(0.38, '#ffb703');
  discGrad.addColorStop(0.7, '#ff4d6d');
  discGrad.addColorStop(1.0, '#c9184a');
  ctx.fillStyle = discGrad;
  ctx.fillRect(sunX - 86, sunY - 86, 172, 172);

  // Classic retro horizontal sky-colored cutout slices across lower half of sun
  const slices = [
    { y: sunY + 12, h: 4 },
    { y: sunY + 24, h: 5 },
    { y: sunY + 37, h: 7 },
    { y: sunY + 51, h: 9 },
    { y: sunY + 67, h: 12 },
  ];
  for (const s of slices) {
    ctx.fillStyle = '#cf3563';
    ctx.fillRect(sunX - 86, s.y, 172, s.h);
  }
  ctx.restore();

  // Retro stylized twilight cloud ribbons (warm rose-gold underside + deep violet tops)
  for (let i = 0; i < 48; i++) {
    const cx = Math.random() * 1024;
    const cy = 115 + Math.random() * 145;
    const rx = 50 + Math.random() * 130;
    const ry = 6 + Math.random() * 15;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 148, 120, 0.22)' : 'rgba(58, 18, 78, 0.34)';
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
  const key = `retro_facade_v4_${variant}_${seed}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Helper: Draw a rich illuminated retro street-view ground-floor storefront!
  const drawRetroStorefrontBase = (
    trimHex: string,
    neonHex: string,
    windowGlow: string,
    wainscotHex: string,
  ) => {
    // Storefront background wall (bottom 122px)
    ctx.fillStyle = '#18142b';
    ctx.fillRect(0, 390, 256, 122);

    // Glowing horizontal neon fascia bar separating shopfront from upper floors
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, 384, 256, 14);
    ctx.fillStyle = neonHex;
    ctx.fillRect(0, 389, 256, 5);

    // Left & right big glowing retro display windows + center entrance door
    const drawShopWindow = (x: number, w: number) => {
      const wg = ctx.createLinearGradient(x, 408, x, 482);
      wg.addColorStop(0, windowGlow);
      wg.addColorStop(1, '#261a40');
      ctx.fillStyle = wg;
      ctx.fillRect(x, 408, w, 74);
      // Warm interior shelf/display silhouettes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(x + 4, 412, w - 8, 12);
      ctx.strokeStyle = neonHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, 409, w - 2, 72);
    };

    drawShopWindow(12, 82);
    drawShopWindow(162, 82);

    // Center illuminated retro doorway
    ctx.fillStyle = '#251e42';
    ctx.fillRect(104, 406, 48, 106);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(110, 414, 36, 48);
    ctx.fillStyle = neonHex;
    ctx.fillRect(104, 404, 48, 4);

    // Tiled wainscoting below shop windows
    ctx.fillStyle = wainscotHex;
    ctx.fillRect(0, 484, 102, 28);
    ctx.fillRect(154, 484, 102, 28);
  };

  if (variant === 'rosewood') {
    // Classic Retro Brick Diners, Vintage Cinemas & Warm Sunset Townhouses
    const tones = ['#6e2c3d', '#5c3048', '#7d3a3a', '#48294d'];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 256, 512);

    // Vintage brick course texture
    for (let y = 0; y < 386; y += 16) {
      ctx.fillStyle = 'rgba(20, 10, 28, 0.22)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Art-Deco cream stone pilasters & top parapet cornice
    ctx.fillStyle = '#e7c6a5';
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 0, 10, 386);
    ctx.fillRect(246, 0, 10, 386);

    // Glowing retro warm-amber & rose apartment windows
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 20 + c * 56;
        const wy = 34 + r * 68;
        ctx.fillStyle = '#e7c6a5';
        ctx.fillRect(wx - 3, wy - 5, 42, 7);
        const litMode = (r * 7 + c * 3 + seed) % 5;
        ctx.fillStyle =
          litMode === 0
            ? '#ffe082'
            : litMode === 1
              ? '#ff9ebb'
              : litMode === 2
                ? '#7dd3fc'
                : '#1f1a36';
        ctx.fillRect(wx, wy, 36, 46);
        ctx.fillStyle = 'rgba(28, 18, 42, 0.55)';
        ctx.fillRect(wx + 17, wy, 2, 46);
        ctx.fillRect(wx, wy + 22, 36, 2);
      }
    }

    drawRetroStorefrontBase('#e7c6a5', seed % 2 === 0 ? '#ff4d6d' : '#ffbe0b', '#ffd166', '#422038');
  } else if (variant === 'camden') {
    // Iconic 80s Miami Vice / OutRun Art-Deco Pastel Beachfront Hotels & Boardwalk Shops!
    const pastels = ['#d988a1', '#5db7b4', '#a78bfa', '#e8a87c'];
    const neonAccents = ['#ff2e88', '#22d3ee', '#ffbe0b', '#fb7185'];
    ctx.fillStyle = pastels[seed % pastels.length];
    ctx.fillRect(0, 0, 256, 512);

    // Horizontal Art-Deco speed ribs & pastel shading
    for (let y = 26; y < 380; y += 64) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(0, y, 256, 8);
      ctx.fillStyle = 'rgba(26, 16, 48, 0.22)';
      ctx.fillRect(0, y + 8, 256, 4);
    }

    // Glowing Art-Deco neon crown stripes
    const neon = neonAccents[seed % neonAccents.length];
    ctx.fillStyle = neon;
    ctx.fillRect(0, 12, 256, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 14, 256, 2);

    // Sunlit twilight balcony & hotel windows
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 18 + c * 58;
        const wy = 40 + r * 64;
        const lit = (r * 3 + c * 5 + seed) % 3 !== 0;
        ctx.fillStyle = lit ? (c % 2 === 0 ? '#67e8f9' : '#fde047') : '#242042';
        ctx.fillRect(wx, wy, 42, 36);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 42, 36);
      }
    }

    drawRetroStorefrontBase('#fff1f2', neon, '#67e8f9', '#1e293b');
  } else if (variant === 'graypoint') {
    // Classic Route-66 / Desert Sunset Retro Motels & Canyon Lodges
    const adobe = ['#9e4747', '#b55c42', '#7a3b52', '#8f4a3c'];
    ctx.fillStyle = adobe[seed % adobe.length];
    ctx.fillRect(0, 0, 256, 512);

    // Vintage turquoise & sunset-gold horizontal motel trim bands
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(0, 14, 256, 10);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 28, 256, 5);

    // Retro motel upper-balcony walkway & glowing room windows
    for (let r = 0; r < 4; r++) {
      const y = 58 + r * 80;
      ctx.fillStyle = '#2b1930';
      ctx.fillRect(0, y + 48, 256, 12);
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(0, y + 45, 256, 3);
      for (let c = 0; c < 3; c++) {
        const wx = 20 + c * 78;
        const lit = (r + c + seed) % 3 !== 0;
        ctx.fillStyle = lit ? '#ffd166' : '#261733';
        ctx.fillRect(wx, y, 56, 40);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(wx, y, 56, 10);
      }
    }

    drawRetroStorefrontBase('#fde68a', '#2dd4bf', '#ffb703', '#3b1c32');
  } else {
    // Downtown Rockport: 80s/90s Tokyo-Arcade / Synthwave Neon Towers!
    const towerBases = ['#1b1e3b', '#221b3d', '#16243d', '#291c3a'];
    const neonColors = ['#22d3ee', '#ff2a85', '#f59e0b', '#a855f7'];
    const accent = neonColors[seed % neonColors.length];
    ctx.fillStyle = towerBases[seed % towerBases.length];
    ctx.fillRect(0, 0, 256, 512);

    // Vertical neon corner racing strips running up the tower
    ctx.fillStyle = accent;
    ctx.fillRect(4, 0, 6, 384);
    ctx.fillRect(246, 0, 6, 384);

    // Dense glowing retro skyscraper window ribbons
    for (let r = 0; r < 11; r++) {
      const y = 14 + r * 33;
      ctx.fillStyle = 'rgba(9, 10, 24, 0.65)';
      ctx.fillRect(14, y, 228, 5);
      for (let c = 0; c < 6; c++) {
        const x = 18 + c * 37;
        const hash = (r * 11 + c * 7 + seed * 3) % 9;
        ctx.fillStyle =
          hash === 0 || hash === 3
            ? '#67e8f9'
            : hash === 1 || hash === 6
              ? '#fde047'
              : hash === 4
                ? '#f472b6'
                : '#23284a';
        ctx.fillRect(x, y + 7, 28, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x, y + 7, 28, 6);
      }
    }

    drawRetroStorefrontBase('#312e81', accent, seed % 2 === 0 ? '#38bdf8' : '#ff4d8d', '#111329');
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
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROCKPORT PD', 256, 268);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}
