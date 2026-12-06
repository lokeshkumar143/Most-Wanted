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
  const key = 'asphalt_street_vivid_v3';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep high-contrast dark charcoal street-racing tarmac so road lines pop vividly!
  ctx.fillStyle = '#1d2026';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt grain texture
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Glossy dark rubber racing tracks in all 4 lanes
  const laneTracks = [92, 168, 344, 420];
  for (const tx of laneTracks) {
    const grad = ctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    grad.addColorStop(0, 'rgba(10,12,16,0)');
    grad.addColorStop(0.5, 'rgba(8,10,14,0.62)');
    grad.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - 24, 0, 48, 512);
  }

  // Subtle asphalt seam cracks
  ctx.strokeStyle = 'rgba(8, 10, 12, 0.55)';
  ctx.lineWidth = 2;
  for (let c = 0; c < 10; c++) {
    ctx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (Math.random() - 0.5) * 40;
      cy += Math.random() * 34;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Razor-sharp luminous white road shoulder borders (crystal-clear road edges!)
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // High-visibility vibrant double-amber center divider with subtle glow
  ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
  ctx.fillRect(238, 0, 36, 512);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(243, 0, 9, 512);
  ctx.fillRect(260, 0, 9, 512);

  // Crisp bright white dashed lane dividers
  ctx.fillStyle = '#e2e8f0';
  for (let y = 12; y < 512; y += 72) {
    ctx.fillRect(128, y, 7, 36);
    ctx.fillRect(377, y, 7, 36);
  }

  // Glowing amber reflective road cat's-eye studs along center line
  ctx.fillStyle = '#fef08a';
  for (let y = 30; y < 512; y += 128) {
    ctx.fillRect(253, y, 6, 8);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getIntersectionTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'intersection_street_vivid_v3';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2329';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const v = 24 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Crisp street-racing yellow caution box + bright white crosswalk zebra stripes
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, 172, 172);

  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  for (let i = 30; i < 226; i += 20) {
    ctx.fillRect(i, 6, 10, 24);
    ctx.fillRect(i, 226, 10, 24);
    ctx.fillRect(6, i, 24, 10);
    ctx.fillRect(226, i, 24, 10);
  }

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getCurbStripeTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'street_curb_stripes';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  // High-contrast street-racing amber/charcoal alternating reflective curb stripes
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#262930';
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(0, 0, 256, 8);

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
  const key = `billboard_${headline}_${accentHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#0c0f15');
  grad.addColorStop(1, '#1b1f2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Diagonal racing speed stripe
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(130, 0);
  ctx.lineTo(70, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headline, 285, 118);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(subline, 285, 178);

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

  ctx.strokeStyle = 'rgba(175, 178, 174, 0.72)';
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
  const key = `sign_${topLine}_${bottomLine}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Classic American green interstate gantry sign (like Screenshot 1!)
  ctx.fillStyle = '#15543e';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#f3f4f6';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topLine, 256, 68);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(bottomLine, 256, 118);

  const tex = finalizeTexture(canvas, 1, 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getSkyDomeTexture(): THREE.CanvasTexture {
  const key = 'rockport_sunset_street_sky_v3';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crisp golden-hour street-racing sky: cobalt twilight zenith -> warm amber-gold horizon
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1e3557');
  grad.addColorStop(0.24, '#3b5c82');
  grad.addColorStop(0.44, '#8fa3b8');
  grad.addColorStop(0.55, '#f4c77b');
  grad.addColorStop(0.65, '#e89b48');
  grad.addColorStop(1.0, '#6b5344');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Vivid sunset sun disc glow on the horizon
  const sunGrad = ctx.createRadialGradient(512, 268, 12, 512, 268, 260);
  sunGrad.addColorStop(0, 'rgba(255, 252, 232, 0.98)');
  sunGrad.addColorStop(0.32, 'rgba(255, 212, 120, 0.65)');
  sunGrad.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // High-contrast sunlit dramatic cloud bands
  for (let i = 0; i < 65; i++) {
    const cx = Math.random() * 1024;
    const cy = 70 + Math.random() * 185;
    const rx = 55 + Math.random() * 125;
    const ry = 12 + Math.random() * 26;
    const bright = Math.random() > 0.4;
    ctx.fillStyle = bright ? 'rgba(255, 235, 195, 0.24)' : 'rgba(35, 52, 78, 0.22)';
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
  const key = `facade_v2_${variant}_${seed}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'rosewood' || variant === 'graypoint') {
    // Weathered limestone, brick mills & sandstone (matching Screenshot 1 left factory facade!)
    const tones = ['#857766', '#7b614e', '#928775', '#6e5e50'];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 256, 512);

    // Masonry weathering & vertical grime streaks
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(28, 25, 22, 0.22)';
      ctx.fillRect(x, 0, 6, 512);
    }
    for (let y = 0; y < 512; y += 14) {
      ctx.fillStyle = 'rgba(25, 22, 18, 0.12)';
      ctx.fillRect(0, y, 256, 2);
    }

    // Tall industrial multi-pane windows with stone lintels
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const wx = 14 + c * 60;
        const wy = 22 + r * 80;
        ctx.fillStyle = '#332e29';
        ctx.fillRect(wx - 3, wy - 4, 44, 58);
        const lit = ((r * 7 + c * 3 + seed) % 5) === 0;
        ctx.fillStyle = lit ? '#e5d4a6' : '#2d353b';
        ctx.fillRect(wx, wy, 38, 52);
        // Window mullions
        ctx.fillStyle = '#4a453e';
        ctx.fillRect(wx + 18, wy, 2, 52);
        ctx.fillRect(wx, wy + 17, 38, 2);
        ctx.fillRect(wx, wy + 34, 38, 2);
        // Sky reflection top glare
        ctx.fillStyle = 'rgba(240, 236, 222, 0.18)';
        ctx.fillRect(wx, wy, 38, 16);
      }
    }
  } else if (variant === 'camden') {
    const tones = ['#5a5b59', '#6e6357', '#4a5256', '#75685a'];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 8, 512);
    }
    // Concrete base plinth + industrial hazard stripe
    ctx.fillStyle = '#474642';
    ctx.fillRect(0, 420, 256, 92);
    ctx.fillStyle = '#d49524';
    ctx.fillRect(0, 412, 256, 10);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = ((r + c + seed) % 4 === 0) ? '#dfd0a4' : '#252e33';
        ctx.fillRect(16 + c * 60, 28 + r * 74, 44, 32);
      }
    }
  } else {
    // Downtown Rockport moody urban towers
    const tones = ['#454b52', '#52524f', '#38414a', '#5e5952'];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 256, 512);
    for (let r = 0; r < 14; r++) {
      const y = r * 36;
      ctx.fillStyle = 'rgba(22,24,27,0.48)';
      ctx.fillRect(0, y, 256, 6);
      for (let c = 0; c < 6; c++) {
        const x = 10 + c * 40;
        const warm = ((r * 5 + c * 7 + seed) % 6) === 0;
        ctx.fillStyle = warm ? '#d8c390' : '#53626e';
        ctx.fillRect(x, y + 8, 30, 22);
        ctx.fillStyle = 'rgba(238,236,225,0.22)';
        ctx.fillRect(x, y + 8, 30, 8);
      }
    }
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
