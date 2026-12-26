import * as THREE from 'three';
import type { PageFaceSpec } from './bookData';
import { wrapTextParagraphs } from './customContent';
import { compositeQuadOverlay, sharpenRgbaPixels, warpQuadPixels } from './perspectiveWarp';
import { computeAdaptiveCollageFrame, computeFullPagePlacement } from './photoLayout';
import { loadImageWithRecovery } from './imageLoader';

const PAGE_CANVAS_W = 1024;
const PAGE_CANVAS_H = 1384;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawNotebookGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseColor: string = '#f1ece2',
  lineColor: string = 'rgba(116, 134, 150, 0.22)',
  step: number = 30,
): void {
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper fibers / warm mottling
  const rand = seededRand(42);
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(180, 162, 136, 0.05)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x, y, r, r);
  }

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
}

function drawSpineShadow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spineSide: 'left' | 'right',
  strength: number = 0.26,
): void {
  const grad =
    spineSide === 'left'
      ? ctx.createLinearGradient(0, 0, w * 0.14, 0)
      : ctx.createLinearGradient(w, 0, w * 0.86, 0);
  grad.addColorStop(0, `rgba(18, 12, 8, ${strength})`);
  grad.addColorStop(0.35, `rgba(24, 16, 11, ${strength * 0.42})`);
  grad.addColorStop(1, 'rgba(24, 16, 11, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawWashiTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  angle: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  // Slightly jagged hand-torn tape ends
  ctx.beginPath();
  const hw = width / 2;
  const hh = height / 2;
  ctx.moveTo(-hw + 4, -hh);
  ctx.lineTo(hw - 3, -hh);
  ctx.lineTo(hw + 2, -hh * 0.35);
  ctx.lineTo(hw - 4, hh * 0.3);
  ctx.lineTo(hw + 1, hh);
  ctx.lineTo(-hw + 3, hh);
  ctx.lineTo(-hw - 3, hh * 0.25);
  ctx.lineTo(-hw + 2, -hh * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHandStars(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  rating: number,
  isDark: boolean,
): void {
  const count = 10;
  const clamped = Math.max(0, Math.min(count, Math.round(rating)));
  if (clamped <= 0) return;

  const spacing = 52;
  const totalW = (count - 1) * spacing;
  const startX = centerX - totalW / 2;

  // Yellow highlighter strip behind stars (matching user's cinema diary pages)
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(218, 184, 114, 0.16)' : 'rgba(234, 206, 78, 0.45)';
  ctx.fillRect(startX - 30, centerY - 19, totalW + 60, 38);

  const drawStarPath = (cx: number, cy: number, outerR: number, innerR: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (let i = 0; i < count; i++) {
    const sx = startX + i * spacing;
    drawStarPath(sx, centerY, 15, 6.8);
    if (i < clamped) {
      ctx.fillStyle = isDark ? '#e4c173' : '#261b15';
      ctx.fill();
    }
    ctx.strokeStyle = isDark ? 'rgba(228, 193, 115, 0.85)' : '#261b15';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlumLinenBase(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  // Deep plum cloth binding inspired by the user's real notebook
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#5a2475');
  grad.addColorStop(0.5, '#4c1d65');
  grad.addColorStop(1, '#3b154f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle bookcloth woven warp/weft threads
  ctx.fillStyle = 'rgba(255, 232, 255, 0.045)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(15, 4, 22, 0.09)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Organic linen variation
  const rand = seededRand(seed);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(235, 195, 255, 0.04)' : 'rgba(20, 6, 30, 0.06)';
    ctx.fillRect(x, y, 2 + rand() * 8, 1.5);
  }

  // Subtle darkened edge wear
  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.85);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(16, 5, 24, 0.36)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function drawKraftBackground(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#2c2219');
  grad.addColorStop(0.5, '#3b2d1f');
  grad.addColorStop(1, '#231a13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Watercolor mossy-olive & burnt umber washes matching the "Оборотень" spread
  const rand = seededRand(seed);
  const washColors = [
    'rgba(104, 79, 44, 0.22)',
    'rgba(58, 72, 54, 0.20)',
    'rgba(138, 96, 48, 0.16)',
    'rgba(24, 18, 13, 0.28)',
  ];
  for (let i = 0; i < 42; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = 90 + rand() * 260;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, washColors[i % washColors.length]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Torn kraft paper corner accent
  ctx.save();
  ctx.fillStyle = '#9a7446';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  let y = h * 0.68;
  for (let x = 0; x <= w; x += 28) {
    y += (rand() - 0.45) * 26;
    ctx.lineTo(x, Math.max(h * 0.56, Math.min(h * 0.84, y)));
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.globalAlpha = 0.24;
  ctx.fill();
  ctx.restore();
}

export function createWoodDeskTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#251710';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRand(901);
  const plankCount = 5;
  const plankH = size / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const py = p * plankH;
    const toneShift = (rand() - 0.5) * 14;
    const baseR = Math.round(42 + toneShift);
    const baseG = Math.round(26 + toneShift * 0.65);
    const baseB = Math.round(17 + toneShift * 0.45);
    ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
    ctx.fillRect(0, py, size, plankH - 2);

    // Rich horizontal wood grain fibers (integer cycles across tile width for 100% seamless wrapping)
    for (let i = 0; i < 160; i++) {
      const y = py + rand() * plankH;
      const amp = 1.5 + rand() * 4.5;
      const cycles = 1 + Math.floor(rand() * 3);
      const phase = rand() * Math.PI * 2;
      const dark = rand() > 0.35;
      ctx.strokeStyle = dark
        ? `rgba(14, 8, 4, ${0.14 + rand() * 0.28})`
        : `rgba(116, 77, 45, ${0.10 + rand() * 0.16})`;
      ctx.lineWidth = 0.8 + rand() * 2.4;

      bCtx.strokeStyle = dark ? 'rgba(40,40,40,0.35)' : 'rgba(205,205,205,0.28)';
      bCtx.lineWidth = ctx.lineWidth;

      ctx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin((x / size) * Math.PI * 2 * cycles + phase) * amp;
        if (x === 0) {
          ctx.moveTo(x, wy);
          bCtx.moveTo(x, wy);
        } else {
          ctx.lineTo(x, wy);
          bCtx.lineTo(x, wy);
        }
      }
      ctx.stroke();
      bCtx.stroke();
    }

    // Subtle plank seam groove
    ctx.fillStyle = 'rgba(8, 4, 2, 0.78)';
    ctx.fillRect(0, py + plankH - 3, size, 3);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, py + plankH - 3, size, 3);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 2.2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.2);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createLinenBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const weave = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = weave ? '#a4a4a4' : '#636363';
      ctx.fillRect(x, y, 3, 2);
      ctx.fillStyle = weave ? '#686868' : '#9c9c9c';
      ctx.fillRect(x, y + 2, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPaperBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = seededRand(314);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.floor(rand() * 32);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPageEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRand(77);
  for (let y = 0; y < h; y += 3) {
    const shade = 205 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 20})`;
    ctx.fillRect(0, y, w, 2);
    ctx.fillStyle = 'rgba(72, 56, 40, 0.24)';
    ctx.fillRect(0, y + 2, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(6, 3, 2, 0.78)');
  grad.addColorStop(0.58, 'rgba(8, 4, 2, 0.42)');
  grad.addColorStop(0.84, 'rgba(8, 4, 2, 0.12)');
  grad.addColorStop(1, 'rgba(8, 4, 2, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

export function createSpineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPlumLinenBase(ctx, w, h, 88);

  // Subtle gold embossed horizontal bands & year on spine
  ctx.strokeStyle = 'rgba(218, 184, 114, 0.72)';
  ctx.lineWidth = 4;
  for (const ry of [120, 146, h - 146, h - 120]) {
    ctx.beginPath();
    ctx.moveTo(22, ry);
    ctx.lineTo(w - 22, ry);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(232, 203, 140, 0.85)';
  ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ДНЕВНИК ВПЕЧАТЛЕНИЙ · 2026', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFaceTexture(
  spec: PageFaceSpec,
  maxAnisotropy: number,
  onTextureUpdated: () => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_CANVAS_W;
  canvas.height = PAGE_CANVAS_H;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  if (spec.kind === 'front-cover') {
    drawPlumLinenBase(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 101);

    // Sculpted French hinge groove near left edge (shadow valley + catch-light ridge)
    const hingeGrad = ctx.createLinearGradient(0, 0, 96, 0);
    hingeGrad.addColorStop(0, 'rgba(12, 3, 18, 0.62)');
    hingeGrad.addColorStop(0.38, 'rgba(14, 4, 22, 0.24)');
    hingeGrad.addColorStop(0.47, 'rgba(8, 2, 14, 0.54)');
    hingeGrad.addColorStop(0.54, 'rgba(255, 224, 255, 0.16)');
    hingeGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hingeGrad;
    ctx.fillRect(0, 0, 96, PAGE_CANVAS_H);

    // Blind-stamped recess shadow + hot-stamped gold leaf double frame
    ctx.strokeStyle = 'rgba(16, 4, 24, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(88, 80, PAGE_CANVAS_W - 148, PAGE_CANVAS_H - 156);
    ctx.strokeStyle = '#dfbe74';
    ctx.lineWidth = 3.2;
    ctx.strokeRect(86, 78, PAGE_CANVAS_W - 148, PAGE_CANVAS_H - 156);

    ctx.strokeStyle = 'rgba(223, 190, 116, 0.56)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(102, 94, PAGE_CANVAS_W - 180, PAGE_CANVAS_H - 188);

    // Subtle gold corner rosette accents
    ctx.fillStyle = '#e4c57e';
    for (const [cx, cy] of [
      [102, 94],
      [PAGE_CANVAS_W - 78, 94],
      [102, PAGE_CANVAS_H - 94],
      [PAGE_CANVAS_W - 78, PAGE_CANVAS_H - 94],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hand-torn deckled kraft paper cover plate taped onto the plum linen
    ctx.save();
    ctx.translate(PAGE_CANVAS_W * 0.52, PAGE_CANVAS_H * 0.44);
    ctx.rotate(-0.018);
    ctx.shadowColor = 'rgba(8, 2, 12, 0.52)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;

    const plateW = 650;
    const plateH = 440;
    const tearRand = seededRand(419);
    const buildDeckledPath = (inset: number) => {
      const hw = plateW * 0.5 - inset;
      const hh = plateH * 0.5 - inset;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh);
      for (let x = -hw; x <= hw; x += 22) {
        ctx.lineTo(x, -hh + (tearRand() - 0.5) * 6);
      }
      for (let y = -hh; y <= hh; y += 22) {
        ctx.lineTo(hw + (tearRand() - 0.5) * 6, y);
      }
      for (let x = hw; x >= -hw; x -= 22) {
        ctx.lineTo(x, hh + (tearRand() - 0.5) * 6);
      }
      for (let y = hh; y >= -hh; y -= 22) {
        ctx.lineTo(-hw + (tearRand() - 0.5) * 6, y);
      }
      ctx.closePath();
    };

    // Fibrous light torn paper pulp underlay
    buildDeckledPath(-4);
    ctx.fillStyle = '#e7dcc5';
    ctx.fill();

    // Main warm kraft plate with organic mottling
    ctx.shadowColor = 'transparent';
    buildDeckledPath(1);
    const plateGrad = ctx.createLinearGradient(-plateW * 0.5, -plateH * 0.5, plateW * 0.5, plateH * 0.5);
    plateGrad.addColorStop(0, '#dcc7a3');
    plateGrad.addColorStop(0.55, '#d4bc94');
    plateGrad.addColorStop(1, '#c9af84');
    ctx.fillStyle = plateGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(86, 62, 38, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = -plateW / 2 + 28; gx < plateW / 2; gx += 28) {
      ctx.beginPath();
      ctx.moveTo(gx, -plateH / 2);
      ctx.lineTo(gx, plateH / 2);
      ctx.stroke();
    }
    for (let gy = -plateH / 2 + 28; gy < plateH / 2; gy += 28) {
      ctx.beginPath();
      ctx.moveTo(-plateW / 2, gy);
      ctx.lineTo(plateW / 2, gy);
      ctx.stroke();
    }
    ctx.restore();

    // Inner dark ink border on label
    ctx.strokeStyle = 'rgba(48, 34, 24, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-plateW / 2 + 22, -plateH / 2 + 22, plateW - 44, plateH - 44);

    // Editorial title
    ctx.fillStyle = '#261a14';
    ctx.textAlign = 'center';
    ctx.font = 'italic 600 72px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Дневник', 0, -48);
    ctx.font = '700 68px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('впечатлений', 0, 26);

    // Yellow highlighter accent strip (matching user's film diary aesthetic!)
    ctx.fillStyle = 'rgba(227, 198, 72, 0.58)';
    ctx.fillRect(-205, 68, 410, 34);

    ctx.fillStyle = '#2c2017';
    ctx.font = '500 25px "Manrope", sans-serif';
    ctx.fillText(spec.subtitle, 0, 93);
    ctx.restore();

    // Washi tape strips holding the kraft cover label
    drawWashiTape(ctx, PAGE_CANVAS_W * 0.28, PAGE_CANVAS_H * 0.28, 175, 42, -0.42, 'rgba(30, 28, 32, 0.78)');
    drawWashiTape(ctx, PAGE_CANVAS_W * 0.76, PAGE_CANVAS_H * 0.60, 175, 42, -0.36, 'rgba(154, 120, 74, 0.72)');

    // Sculpted moon-phase gold-foil medallions near bottom
    const moonY = PAGE_CANVAS_H * 0.80;
    const moonCx = PAGE_CANVAS_W * 0.52;
    ctx.strokeStyle = '#e5c67d';
    ctx.fillStyle = '#e5c67d';
    ctx.lineWidth = 2.6;
    for (let i = -2; i <= 2; i++) {
      const mx = moonCx + i * 56;
      const r = 14;
      ctx.beginPath();
      ctx.arc(mx, moonY, r, 0, Math.PI * 2);
      if (i === 0) {
        ctx.fill();
      } else if (i === -1) {
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, moonY, r, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
      } else if (i === 1) {
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mx, moonY, r, Math.PI / 2, (Math.PI * 3) / 2);
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }
    texture.needsUpdate = true;
    return texture;
  }

  if (spec.kind === 'back-cover') {
    drawPlumLinenBase(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 202);
    const hingeGrad = ctx.createLinearGradient(PAGE_CANVAS_W, 0, PAGE_CANVAS_W - 96, 0);
    hingeGrad.addColorStop(0, 'rgba(12, 3, 18, 0.62)');
    hingeGrad.addColorStop(0.45, 'rgba(10, 2, 16, 0.45)');
    hingeGrad.addColorStop(0.55, 'rgba(255, 224, 255, 0.14)');
    hingeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hingeGrad;
    ctx.fillRect(PAGE_CANVAS_W - 96, 0, 96, PAGE_CANVAS_H);

    ctx.strokeStyle = 'rgba(223, 190, 116, 0.54)';
    ctx.lineWidth = 2.8;
    ctx.strokeRect(64, 78, PAGE_CANVAS_W - 148, PAGE_CANVAS_H - 156);
    ctx.strokeStyle = 'rgba(223, 190, 116, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(80, 94, PAGE_CANVAS_W - 180, PAGE_CANVAS_H - 188);

    ctx.fillStyle = 'rgba(232, 202, 138, 0.85)';
    ctx.textAlign = 'center';
    ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(spec.colophon, PAGE_CANVAS_W * 0.48, PAGE_CANVAS_H * 0.82);

    texture.needsUpdate = true;
    return texture;
  }

  if (spec.kind === 'endpaper-front') {
    drawPlumLinenBase(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 303);

    // Authentic bookcloth turn-in margin framing a recessed dark-plum archival pastedown sheet
    const margin = 46;
    ctx.save();
    ctx.fillStyle = 'rgba(16, 5, 24, 0.36)';
    ctx.fillRect(margin - 2, margin - 2, PAGE_CANVAS_W - margin + 2, PAGE_CANVAS_H - margin * 2 + 4);
    const pasteGrad = ctx.createLinearGradient(margin, margin, PAGE_CANVAS_W, PAGE_CANVAS_H - margin);
    pasteGrad.addColorStop(0, '#481d60');
    pasteGrad.addColorStop(0.5, '#3e1754');
    pasteGrad.addColorStop(1, '#311145');
    ctx.fillStyle = pasteGrad;
    ctx.fillRect(margin, margin, PAGE_CANVAS_W - margin, PAGE_CANVAS_H - margin * 2);
    ctx.strokeStyle = 'rgba(232, 202, 148, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(margin + 2, margin + 2, PAGE_CANVAS_W - margin - 4, PAGE_CANVAS_H - margin * 2 - 4);
    ctx.restore();

    // Cloth hinge reinforcement strip along spine edge (right side of front endpaper)
    const clothHinge = ctx.createLinearGradient(PAGE_CANVAS_W - 58, 0, PAGE_CANVAS_W, 0);
    clothHinge.addColorStop(0, 'rgba(20, 6, 30, 0)');
    clothHinge.addColorStop(0.28, 'rgba(255, 224, 255, 0.08)');
    clothHinge.addColorStop(0.65, 'rgba(14, 4, 22, 0.42)');
    clothHinge.addColorStop(1, 'rgba(8, 2, 12, 0.65)');
    ctx.fillStyle = clothHinge;
    ctx.fillRect(PAGE_CANVAS_W - 58, 0, 58, PAGE_CANVAS_H);

    drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 'right', 0.36);

    // Pasted archival Ex-Libris card with subtle deckled shadow
    const cx = PAGE_CANVAS_W * 0.48;
    const cy = PAGE_CANVAS_H * 0.48;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#efe7d8';
    ctx.fillRect(-230, -165, 460, 330);
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = 'rgba(64, 34, 80, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-210, -145, 420, 290);
    ctx.strokeStyle = 'rgba(64, 34, 80, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-200, -135, 400, 270);

    ctx.fillStyle = '#4b2061';
    ctx.textAlign = 'center';
    ctx.font = '500 22px "Manrope", sans-serif';
    ctx.fillText('EX LIBRIS', 0, -76);

    ctx.fillStyle = '#241a15';
    ctx.font = 'italic 600 54px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(spec.owner, 0, 4);

    ctx.fillStyle = '#6c5a4d';
    ctx.font = '500 24px "Manrope", sans-serif';
    ctx.fillText(`Коллекция разворотов · ${spec.year}`, 0, 68);
    ctx.restore();

    drawWashiTape(ctx, cx, cy - 165, 160, 36, -0.04, 'rgba(20, 142, 166, 0.72)');
    texture.needsUpdate = true;
    return texture;
  }

  if (spec.kind === 'endpaper-back') {
    drawPlumLinenBase(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 404);
    drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 'left', 0.34);

    const cardX = 128;
    const cardY = 260;
    const cardW = PAGE_CANVAS_W - 236;
    const cardH = 760;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#efe8da';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.restore();

    // Fine grid inside note card
    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX, cardY, cardW, cardH);
    ctx.clip();
    drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, '#efe8da', 'rgba(116,134,150,0.18)', 30);
    ctx.restore();

    drawWashiTape(ctx, cardX + cardW * 0.5, cardY + 6, 210, 40, 0.02, 'rgba(149, 198, 35, 0.65)');

    ctx.fillStyle = '#251a14';
    ctx.textAlign = 'left';
    ctx.font = 'italic 700 56px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(spec.noteTitle, cardX + 58, cardY + 126);

    // Yellow highlight accent
    ctx.fillStyle = 'rgba(232, 204, 78, 0.5)';
    ctx.fillRect(cardX + 54, cardY + 148, 280, 10);

    ctx.font = '400 28px "Manrope", sans-serif';
    ctx.fillStyle = '#362a23';
    let curY = cardY + 235;
    for (const line of spec.lines) {
      const words = line.split(' ');
      let current = '— ';
      for (const word of words) {
        const test = current + word + ' ';
        if (ctx.measureText(test).width > cardW - 116) {
          ctx.fillText(current.trim(), cardX + 58, curY);
          curY += 42;
          current = '   ' + word + ' ';
        } else {
          current = test;
        }
      }
      ctx.fillText(current.trim(), cardX + 58, curY);
      curY += 66;
    }

    texture.needsUpdate = true;
    return texture;
  }

  if (spec.kind === 'title-index') {
    drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H);

    // Kraft tape header matching "Мне не больно" page style
    drawWashiTape(ctx, PAGE_CANVAS_W * 0.52, 134, 420, 56, -0.015, 'rgba(166, 134, 92, 0.78)');
    ctx.fillStyle = '#241a13';
    ctx.textAlign = 'center';
    ctx.font = 'italic 700 66px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Оглавление', PAGE_CANVAS_W * 0.52, 150);

    ctx.fillStyle = '#62544a';
    ctx.font = '500 24px "Manrope", sans-serif';
    ctx.fillText('Кинодневник и музыкальные коллажи · 2026', PAGE_CANVAS_W * 0.52, 218);

    // Entries styled like handwritten journal index with yellow highlighter accents
    const compactIndex = spec.entries.length > 5;
    const rowStep = compactIndex ? 132 : 150;
    const dividerOffset = compactIndex ? 50 : 58;
    let y = compactIndex ? 286 : 296;
    for (const entry of spec.entries) {
      ctx.fillStyle = 'rgba(234, 206, 78, 0.54)';
      ctx.fillRect(108, y - 34, 64, 44);

      ctx.fillStyle = '#261b15';
      ctx.textAlign = 'left';
      ctx.font = '700 32px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(entry.num, 122, y);

      ctx.font = compactIndex
        ? '600 35px "Cormorant Garamond", Georgia, serif'
        : '600 38px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(entry.title, 198, y);

      ctx.fillStyle = '#5f5247';
      ctx.font = '400 23px "Manrope", sans-serif';
      ctx.fillText(entry.subtitle, 198, y + 34);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#7b6b5d';
      ctx.font = '500 22px "Manrope", sans-serif';
      ctx.fillText(entry.date, PAGE_CANVAS_W - 88, y);

      // Hairline divider
      ctx.strokeStyle = 'rgba(72, 58, 46, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(108, y + dividerOffset);
      ctx.lineTo(PAGE_CANVAS_W - 88, y + dividerOffset);
      ctx.stroke();

      y += rowStep;
    }

    // Bottom hint
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6e5e52';
    ctx.font = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('«Главное в этой жизни — найти своих и успокоиться.»', PAGE_CANVAS_W * 0.52, 1172);

    drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 'left', 0.24);
    texture.needsUpdate = true;
    return texture;
  }

  if (spec.kind === 'photo-full') {
    // Immediate placeholder paper while local image decodes
    if (spec.sourceQuad) {
      drawKraftBackground(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide === 'right' ? 512 : 614);
    } else {
      drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, '#e8e1d5');
    }
    drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, 0.24);
    texture.needsUpdate = true;

    const renderLoadedFullPhoto = (img: HTMLImageElement) => {
      if (spec.sourceQuad) {
        const quad = spec.sourceQuad;
        const overlaySpec = spec.detailOverlay;

        const commitWarpedBuffer = (pixels: Uint8ClampedArray, sharpenAmount: number) => {
          const dstImageData = ctx.createImageData(PAGE_CANVAS_W, PAGE_CANVAS_H);
          dstImageData.data.set(pixels);
          sharpenRgbaPixels(dstImageData.data, PAGE_CANVAS_W, PAGE_CANVAS_H, sharpenAmount);
          ctx.putImageData(dstImageData, 0, 0);

          drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, 0.32);
          ctx.strokeStyle = 'rgba(26, 18, 12, 0.14)';
          ctx.lineWidth = 6;
          ctx.strokeRect(3, 3, PAGE_CANVAS_W - 6, PAGE_CANVAS_H - 6);

          texture.needsUpdate = true;
          onTextureUpdated();
        };

        const runWarp = (detailImg?: HTMLImageElement | null) => {
          try {
            const srcCanvas = document.createElement('canvas');
            srcCanvas.width = img.naturalWidth;
            srcCanvas.height = img.naturalHeight;
            const srcCtx = srcCanvas.getContext('2d');
            if (!srcCtx) throw new Error('Unable to acquire 2D context for source quad warp');
            srcCtx.drawImage(img, 0, 0);
            const srcData = srcCtx.getImageData(0, 0, img.naturalWidth, img.naturalHeight).data;

            const basePixels = new Uint8ClampedArray(PAGE_CANVAS_W * PAGE_CANVAS_H * 4);
            warpQuadPixels(
              srcData,
              img.naturalWidth,
              img.naturalHeight,
              quad,
              basePixels,
              PAGE_CANVAS_W,
              PAGE_CANVAS_H,
            );

            if (overlaySpec && detailImg && detailImg.naturalWidth > 0 && detailImg.naturalHeight > 0) {
              const dCanvas = document.createElement('canvas');
              dCanvas.width = detailImg.naturalWidth;
              dCanvas.height = detailImg.naturalHeight;
              const dCtx = dCanvas.getContext('2d');
              if (dCtx) {
                dCtx.drawImage(detailImg, 0, 0);
                const detailData = dCtx.getImageData(
                  0,
                  0,
                  detailImg.naturalWidth,
                  detailImg.naturalHeight,
                ).data;

                compositeQuadOverlay(
                  detailData,
                  detailImg.naturalWidth,
                  detailImg.naturalHeight,
                  overlaySpec.sourceQuad,
                  basePixels,
                  PAGE_CANVAS_W,
                  PAGE_CANVAS_H,
                  overlaySpec.featherPx ?? 52,
                );
                commitWarpedBuffer(basePixels, 0.36);
                return;
              }
            }
            commitWarpedBuffer(basePixels, 0.44);
          } catch {
            // Safe fallback if pixel readback fails: crop directly from source quad bounding box
            const minX = Math.max(0, Math.min(quad.topLeft.x, quad.bottomLeft.x)) * img.naturalWidth;
            const maxX = Math.min(1, Math.max(quad.topRight.x, quad.bottomRight.x)) * img.naturalWidth;
            const minY = Math.max(0, Math.min(quad.topLeft.y, quad.topRight.y)) * img.naturalHeight;
            const maxY = Math.min(1, Math.max(quad.bottomLeft.y, quad.bottomRight.y)) * img.naturalHeight;
            ctx.drawImage(
              img,
              minX,
              minY,
              Math.max(1, maxX - minX),
              Math.max(1, maxY - minY),
              0,
              0,
              PAGE_CANVAS_W,
              PAGE_CANVAS_H,
            );
            drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, 0.32);
            texture.needsUpdate = true;
            onTextureUpdated();
          }
        };

        // Paint the base warped photo immediately so the spread never stalls waiting on detailOverlay
        runWarp(null);
        if (overlaySpec) {
          loadImageWithRecovery(
            overlaySpec.imageUrl,
            (detailImg) => {
              window.setTimeout(() => runWarp(detailImg), 16);
            },
            { priority: 'low' },
          );
        }
        return;
      }

      // Base paper tone matched closely to the real cream notebook grid paper
      drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, '#e7e0d4', 'rgba(112, 128, 142, 0.20)', 30);

      const placement = computeFullPagePlacement(
        img.naturalWidth,
        img.naturalHeight,
        PAGE_CANVAS_W,
        PAGE_CANVAS_H,
        spec.photoAdjust,
      );

      if (placement.isFullBleed) {
        ctx.save();
        ctx.translate(placement.centerX, placement.centerY);
        ctx.rotate(placement.rotationRad);
        ctx.drawImage(
          img,
          -placement.drawW * 0.5,
          -placement.drawH * 0.5,
          placement.drawW,
          placement.drawH,
        );
        ctx.restore();

        // Soft paper-tone edge feathering blends any narrow side margin seamlessly into the grid page
        const blendColor = 'rgba(231, 224, 212, 0.92)';
        const blendMid = 'rgba(231, 224, 212, 0.35)';
        const blendClear = 'rgba(231, 224, 212, 0)';
        const edgeW = 28;

        const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
        leftGrad.addColorStop(0, blendColor);
        leftGrad.addColorStop(0.45, blendMid);
        leftGrad.addColorStop(1, blendClear);
        ctx.fillStyle = leftGrad;
        ctx.fillRect(0, 0, edgeW, PAGE_CANVAS_H);

        const rightGrad = ctx.createLinearGradient(PAGE_CANVAS_W, 0, PAGE_CANVAS_W - edgeW, 0);
        rightGrad.addColorStop(0, blendColor);
        rightGrad.addColorStop(0.45, blendMid);
        rightGrad.addColorStop(1, blendClear);
        ctx.fillStyle = rightGrad;
        ctx.fillRect(PAGE_CANVAS_W - edgeW, 0, edgeW, PAGE_CANVAS_H);

        const topGrad = ctx.createLinearGradient(0, 0, 0, 22);
        topGrad.addColorStop(0, 'rgba(231, 224, 212, 0.82)');
        topGrad.addColorStop(1, blendClear);
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, PAGE_CANVAS_W, 22);

        const botGrad = ctx.createLinearGradient(0, PAGE_CANVAS_H, 0, PAGE_CANVAS_H - 18);
        botGrad.addColorStop(0, 'rgba(231, 224, 212, 0.72)');
        botGrad.addColorStop(1, blendClear);
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, PAGE_CANVAS_H - 18, PAGE_CANVAS_W, 18);
      } else {
        // Non-matching ratio (e.g. wide landscape user photo in "Без полей"): mount cleanly uncropped
        const fx = placement.centerX - placement.drawW * 0.5;
        const fy = placement.centerY - placement.drawH * 0.5;
        ctx.save();
        ctx.shadowColor = 'rgba(22, 14, 10, 0.28)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#f8f4ec';
        ctx.fillRect(fx - 12, fy - 12, placement.drawW + 24, placement.drawH + 24);
        ctx.shadowColor = 'transparent';
        ctx.drawImage(img, fx, fy, placement.drawW, placement.drawH);
        ctx.restore();
        drawWashiTape(ctx, fx + 44, fy, 150, 34, -0.4, 'rgba(164, 130, 86, 0.74)');
        drawWashiTape(
          ctx,
          fx + placement.drawW - 44,
          fy + placement.drawH,
          150,
          34,
          -0.36,
          'rgba(20, 142, 166, 0.68)',
        );
      }

      // Gentle physical spine crease shading so the 2D scan feels physically bound in 3D
      drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, 0.28);

      // Subtle paper edge darkening
      ctx.strokeStyle = 'rgba(42, 32, 24, 0.06)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, PAGE_CANVAS_W - 8, PAGE_CANVAS_H - 8);

      texture.needsUpdate = true;
      onTextureUpdated();
    };

    loadImageWithRecovery(
      spec.imageUrl,
      (img) => {
        renderLoadedFullPhoto(img);
      },
      { priority: 'high' },
    );
    return texture;
  }

  if (spec.kind === 'photo-collage') {
    const paintCollage = (img?: HTMLImageElement) => {
      if (spec.theme === 'dark-kraft') {
        drawKraftBackground(
          ctx,
          PAGE_CANVAS_W,
          PAGE_CANVAS_H,
          spec.spineSide === 'right' ? 512 : 614,
        );
      } else {
        drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, '#ebe4d6');
      }

      const isDark = spec.theme === 'dark-kraft';
      const maxFrameW = 900;
      const maxFrameH = 820;
      const mountCenterX = PAGE_CANVAS_W * 0.5;
      const mountCenterY = 594;

      // Adapt the mount frame to the photo's real aspect ratio so nothing important is ever cropped off
      const frame = img
        ? computeAdaptiveCollageFrame(
            img.naturalWidth,
            img.naturalHeight,
            maxFrameW,
            maxFrameH,
            mountCenterX,
            mountCenterY,
          )
        : {
            x: mountCenterX - maxFrameW * 0.5,
            y: mountCenterY - 340,
            width: maxFrameW,
            height: 680,
            srcX: 0,
            srcY: 0,
            srcW: maxFrameW,
            srcH: 680,
          };

      // Organic hand-torn scrap paper backing layered behind the photo mount
      ctx.save();
      ctx.translate(mountCenterX, mountCenterY);
      ctx.rotate(spec.spineSide === 'right' ? 0.022 : -0.022);
      const backW = frame.width + 58;
      const backH = frame.height + 52;
      const rand = seededRand(spec.spineSide === 'right' ? 701 : 809);
      ctx.fillStyle = isDark ? 'rgba(138, 102, 58, 0.38)' : 'rgba(182, 152, 112, 0.30)';
      ctx.beginPath();
      const bx0 = -backW * 0.5;
      const by0 = -backH * 0.5;
      ctx.moveTo(bx0, by0);
      for (let x = bx0; x <= bx0 + backW; x += 26) {
        ctx.lineTo(x, by0 + (rand() - 0.5) * 9);
      }
      for (let y = by0; y <= by0 + backH; y += 26) {
        ctx.lineTo(bx0 + backW + (rand() - 0.5) * 9, y);
      }
      for (let x = bx0 + backW; x >= bx0; x -= 26) {
        ctx.lineTo(x, by0 + backH + (rand() - 0.5) * 9);
      }
      for (let y = by0 + backH; y >= by0; y -= 26) {
        ctx.lineTo(bx0 + (rand() - 0.5) * 9, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Hand-cut photo mount with soft shadow and zero destructive cropping
      ctx.save();
      const tilt = spec.spineSide === 'right' ? -0.008 : 0.008;
      ctx.translate(mountCenterX, mountCenterY);
      ctx.rotate(tilt);

      const matPad = 14;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = isDark ? '#bda47b' : '#f7f3eb';
      ctx.fillRect(
        -frame.width * 0.5 - matPad,
        -frame.height * 0.5 - matPad,
        frame.width + matPad * 2,
        frame.height + matPad * 2,
      );
      ctx.shadowColor = 'transparent';

      if (img) {
        ctx.drawImage(
          img,
          frame.srcX,
          frame.srcY,
          frame.srcW,
          frame.srcH,
          -frame.width * 0.5,
          -frame.height * 0.5,
          frame.width,
          frame.height,
        );

        // Subtle warm edge vignette integrates the photograph organically into the paper surface
        const vig = ctx.createRadialGradient(
          0,
          0,
          Math.min(frame.width, frame.height) * 0.38,
          0,
          0,
          Math.max(frame.width, frame.height) * 0.72,
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, isDark ? 'rgba(20, 13, 8, 0.24)' : 'rgba(38, 28, 18, 0.10)');
        ctx.fillStyle = vig;
        ctx.fillRect(-frame.width * 0.5, -frame.height * 0.5, frame.width, frame.height);
      } else {
        ctx.fillStyle = isDark ? '#2a2018' : '#d8cfc0';
        ctx.fillRect(-frame.width * 0.5, -frame.height * 0.5, frame.width, frame.height);
      }

      // Fine hairline border around photo print
      ctx.strokeStyle = isDark ? 'rgba(40, 26, 16, 0.45)' : 'rgba(72, 58, 44, 0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-frame.width * 0.5, -frame.height * 0.5, frame.width, frame.height);
      ctx.restore();

      // Washi tape accents pinned to the actual corners of the adapted photo frame
      drawWashiTape(
        ctx,
        frame.x + 42,
        frame.y + 4,
        152,
        36,
        -0.44,
        isDark ? 'rgba(18, 16, 18, 0.80)' : 'rgba(164, 130, 86, 0.78)',
      );
      drawWashiTape(
        ctx,
        frame.x + frame.width - 42,
        frame.y + frame.height - 4,
        152,
        36,
        -0.38,
        isDark ? 'rgba(156, 118, 66, 0.78)' : 'rgba(20, 142, 166, 0.70)',
      );

      // Top header caption positioned cleanly above the adapted photo mount
      const headerBaseY = Math.min(136, Math.max(88, frame.y - 68));
      ctx.textAlign = 'center';
      ctx.fillStyle = isDark ? '#e9dac0' : '#261b15';
      ctx.font = 'italic 700 54px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(spec.title, PAGE_CANVAS_W * 0.5, headerBaseY);

      ctx.fillStyle = isDark ? 'rgba(222, 200, 168, 0.78)' : '#66564a';
      ctx.font = '500 22px "Manrope", sans-serif';
      ctx.fillText(spec.subtitle, PAGE_CANVAS_W * 0.5, headerBaseY + 40);

      // Bottom handwritten-style quote strip + optional star rating aligned smoothly below photo
      const hasStars = Boolean(spec.rating && spec.rating > 0);
      const belowPhotoY = frame.y + frame.height;
      if (spec.quote) {
        const qY = Math.min(PAGE_CANVAS_H - (hasStars ? 168 : 96), belowPhotoY + 104);
        if (!isDark) {
          ctx.fillStyle = 'rgba(232, 204, 78, 0.45)';
          ctx.fillRect(140, qY - 38, PAGE_CANVAS_W - 280, 52);
        } else {
          ctx.strokeStyle = 'rgba(218, 184, 114, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(220, qY - 50);
          ctx.lineTo(PAGE_CANVAS_W - 220, qY - 50);
          ctx.stroke();
        }
        ctx.fillStyle = isDark ? '#ebdcc2' : '#261b15';
        ctx.font = 'italic 600 36px "Cormorant Garamond", Georgia, serif';
        ctx.fillText(spec.quote.slice(0, 62), PAGE_CANVAS_W * 0.5, qY);
      }

      if (hasStars && spec.rating) {
        const starY = Math.min(PAGE_CANVAS_H - 84, belowPhotoY + (spec.quote ? 186 : 112));
        drawHandStars(ctx, PAGE_CANVAS_W * 0.5, starY, spec.rating, isDark);
      }

      drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, isDark ? 0.42 : 0.25);
      texture.needsUpdate = true;
    };

    paintCollage();

    loadImageWithRecovery(
      spec.imageUrl,
      (img) => {
        paintCollage(img);
        onTextureUpdated();
      },
      { priority: 'high' },
    );
    return texture;
  }

  if (spec.kind === 'custom-note') {
    const isDark = spec.paperStyle === 'dark-kraft';
    if (isDark) {
      drawKraftBackground(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, 731);
    } else {
      drawNotebookGrid(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, '#f1ece2');
    }

    // Washi tape header strip
    drawWashiTape(
      ctx,
      PAGE_CANVAS_W * 0.5,
      126,
      440,
      54,
      -0.016,
      isDark ? 'rgba(156, 118, 66, 0.72)' : 'rgba(166, 134, 92, 0.78)',
    );

    ctx.textAlign = 'center';
    ctx.fillStyle = isDark ? '#f2e5ce' : '#231912';
    ctx.font = 'italic 700 60px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(spec.title.slice(0, 34), PAGE_CANVAS_W * 0.5, 144);

    if (spec.subtitle) {
      ctx.fillStyle = isDark ? 'rgba(226, 206, 174, 0.78)' : '#635347';
      ctx.font = '500 24px "Manrope", sans-serif';
      ctx.fillText(spec.subtitle.slice(0, 56), PAGE_CANVAS_W * 0.5, 208);
    }

    let cursorY = 285;

    // Optional highlighted quote callout
    if (spec.quote) {
      ctx.save();
      ctx.font = 'italic 600 38px "Cormorant Garamond", Georgia, serif';
      const quoteLines = wrapTextParagraphs(`«${spec.quote}»`, PAGE_CANVAS_W - 220, (s) =>
        ctx.measureText(s).width,
      ).slice(0, 3);

      const boxH = quoteLines.length * 48 + 44;
      ctx.fillStyle = isDark ? 'rgba(24, 17, 12, 0.52)' : 'rgba(234, 206, 78, 0.34)';
      ctx.fillRect(102, cursorY - 26, PAGE_CANVAS_W - 204, boxH);
      ctx.strokeStyle = isDark ? 'rgba(218, 184, 114, 0.35)' : 'rgba(72, 54, 38, 0.20)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(102, cursorY - 26, PAGE_CANVAS_W - 204, boxH);

      ctx.fillStyle = isDark ? '#efe0c4' : '#241a13';
      ctx.textAlign = 'center';
      quoteLines.forEach((line, idx) => {
        ctx.fillText(line, PAGE_CANVAS_W * 0.5, cursorY + 20 + idx * 48);
      });
      ctx.restore();
      cursorY += boxH + 56;
    }

    // Body prose with clean Cyrillic word wrap
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = isDark ? '#e6d8c0' : '#2a2018';
    ctx.font = '400 31px "Manrope", sans-serif';
    const maxLineW = PAGE_CANVAS_W - 196;
    const bodyLines = wrapTextParagraphs(spec.body, maxLineW, (s) => ctx.measureText(s).width);
    const maxY = spec.rating && spec.rating > 0 ? 1140 : 1240;

    for (const line of bodyLines) {
      if (cursorY > maxY) break;
      if (line === '') {
        cursorY += 28;
        continue;
      }
      ctx.fillText(line, 98, cursorY);
      cursorY += 48;
    }
    ctx.restore();

    if (spec.rating && spec.rating > 0) {
      drawHandStars(ctx, PAGE_CANVAS_W * 0.5, 1218, spec.rating, isDark);
      ctx.textAlign = 'center';
      ctx.fillStyle = isDark ? 'rgba(226, 206, 174, 0.72)' : '#635347';
      ctx.font = '500 22px "Manrope", sans-serif';
      ctx.fillText(`Оценка: ${spec.rating} из 10`, PAGE_CANVAS_W * 0.5, 1278);
    }

    drawSpineShadow(ctx, PAGE_CANVAS_W, PAGE_CANVAS_H, spec.spineSide, isDark ? 0.42 : 0.25);
    texture.needsUpdate = true;
    return texture;
  }

  return texture;
}
