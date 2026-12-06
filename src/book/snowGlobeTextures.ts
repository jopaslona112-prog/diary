import * as THREE from 'three';

let cachedSnowBumpTex: THREE.CanvasTexture | null = null;
let cachedSnowflakeTex: THREE.CanvasTexture | null = null;
let cachedPineNeedleTex: THREE.CanvasTexture | null = null;
let cachedPineBarkTex: THREE.CanvasTexture | null = null;
let cachedWickerTex: THREE.CanvasTexture | null = null;
let cachedBaubleFiligreeTex: THREE.CanvasTexture | null = null;
let cachedCandyTex: THREE.CanvasTexture | null = null;
let cachedKnitTex: THREE.CanvasTexture | null = null;
let cachedPlaidTex: THREE.CanvasTexture | null = null;
let cachedWoodPlankTex: THREE.CanvasTexture | null = null;

function makePrng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getSnowSurfaceTexture(): THREE.CanvasTexture {
  if (cachedSnowBumpTex) return cachedSnowBumpTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c8d2dc';
  ctx.fillRect(0, 0, size, size);

  const rand = makePrng(1337);
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 18;
    const shade = Math.round(178 + rand() * 62);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${shade}, ${shade + 4}, ${Math.min(255, shade + 10)}, 0.36)`);
    grad.addColorStop(1, 'rgba(200, 210, 220, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 720; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.42 ? 250 : 162;
    ctx.fillStyle = `rgba(${bright}, ${bright}, 255, ${0.24 + rand() * 0.38})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedSnowBumpTex = tex;
  return tex;
}

export function getSnowflakeSpriteTexture(): THREE.CanvasTexture {
  if (cachedSnowflakeTex) return cachedSnowflakeTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 1, half, half, half - 2);
  grad.addColorStop(0, 'rgba(255, 253, 248, 1)');
  grad.addColorStop(0.38, 'rgba(244, 246, 255, 0.88)');
  grad.addColorStop(0.72, 'rgba(220, 232, 248, 0.32)');
  grad.addColorStop(1, 'rgba(220, 232, 248, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSnowflakeTex = tex;
  return tex;
}

/**
 * Rich procedural spruce needle frond texture with deep shadowed inner needles,
 * warm evergreen mid-tones, and crisp pale-green outer needle tips.
 */
export function getPineNeedleTexture(): THREE.CanvasTexture {
  if (cachedPineNeedleTex) return cachedPineNeedleTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#11291d');
  grad.addColorStop(0.55, '#1c442f');
  grad.addColorStop(1, '#285c3f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rand = makePrng(7741);
  // Central woody twig ribs
  for (let col = 16; col < size; col += 32) {
    ctx.strokeStyle = 'rgba(54, 38, 24, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(col, 0);
    ctx.lineTo(col + (rand() - 0.5) * 6, size);
    ctx.stroke();
  }

  // Dense individual spruce needles fanning diagonally along every shoot
  for (let i = 0; i < 1650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const side = rand() > 0.5 ? 1 : -1;
    const len = 9 + rand() * 14;
    const angle = Math.PI * 0.5 + side * (0.35 + rand() * 0.65);
    const tipBoost = y / size;
    const r = Math.round(18 + tipBoost * 24 + rand() * 18);
    const g = Math.round(48 + tipBoost * 46 + rand() * 32);
    const b = Math.round(31 + tipBoost * 22 + rand() * 18);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.58 + rand() * 0.35})`;
    ctx.lineWidth = 1.1 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPineNeedleTex = tex;
  return tex;
}

export function getPineBarkTexture(): THREE.CanvasTexture {
  if (cachedPineBarkTex) return cachedPineBarkTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#473021';
  ctx.fillRect(0, 0, 128, 128);

  const rand = makePrng(3109);
  for (let i = 0; i < 190; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const h = 10 + rand() * 32;
    const w = 1.5 + rand() * 4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(30, 18, 12, 0.55)' : 'rgba(98, 68, 46, 0.38)';
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPineBarkTex = tex;
  return tex;
}

export function getWickerBasketTexture(): THREE.CanvasTexture {
  if (cachedWickerTex) return cachedWickerTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5e3d24';
  ctx.fillRect(0, 0, 128, 128);

  for (let row = 0; row < 16; row++) {
    const y = row * 8;
    for (let col = 0; col < 8; col++) {
      const x = col * 16 + (row % 2) * 8;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#8c603c' : '#744c2c';
      ctx.fillRect(x % 128, y + 1, 14, 6);
      ctx.fillStyle = 'rgba(38, 22, 12, 0.45)';
      ctx.fillRect(x % 128, y + 6, 14, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWickerTex = tex;
  return tex;
}

export function getBaubleFiligreeTexture(): THREE.CanvasTexture {
  if (cachedBaubleFiligreeTex) return cachedBaubleFiligreeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle metallic gold equator scroll band
  ctx.fillStyle = '#ffe9b2';
  ctx.fillRect(0, 56, 128, 16);
  ctx.fillStyle = '#d4a64a';
  ctx.fillRect(0, 54, 128, 3);
  ctx.fillRect(0, 71, 128, 3);
  ctx.fillStyle = '#ffffff';
  for (let x = 8; x < 128; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 59);
    ctx.lineTo(x + 4, 64);
    ctx.lineTo(x, 69);
    ctx.lineTo(x - 4, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBaubleFiligreeTex = tex;
  return tex;
}

export function getCandyStripeTexture(): THREE.CanvasTexture {
  if (cachedCandyTex) return cachedCandyTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f2e8';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#c81e2b';
  for (let i = -128; i < 256; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 11, 0);
    ctx.lineTo(i + 139, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCandyTex = tex;
  return tex;
}

export function getKnitFabricTexture(): THREE.CanvasTexture {
  if (cachedKnitTex) return cachedKnitTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#aeaeae';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#efefef';
  ctx.lineWidth = 2.2;
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 1);
      ctx.lineTo(x + 6, y + 7);
      ctx.lineTo(x + 10, y + 1);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  cachedKnitTex = tex;
  return tex;
}

export function getPlaidScarfTexture(): THREE.CanvasTexture {
  if (cachedPlaidTex) return cachedPlaidTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c2028';
  ctx.fillRect(0, 0, 128, 128);

  // Classic warm winter tartan checks
  ctx.fillStyle = 'rgba(26, 78, 52, 0.72)';
  ctx.fillRect(0, 18, 128, 22);
  ctx.fillRect(0, 82, 128, 22);
  ctx.fillRect(18, 0, 22, 128);
  ctx.fillRect(82, 0, 22, 128);

  ctx.fillStyle = 'rgba(240, 206, 124, 0.85)';
  ctx.fillRect(0, 28, 128, 3);
  ctx.fillRect(0, 92, 128, 3);
  ctx.fillRect(28, 0, 3, 128);
  ctx.fillRect(92, 0, 3, 128);

  ctx.fillStyle = 'rgba(22, 18, 20, 0.45)';
  ctx.fillRect(0, 58, 128, 6);
  ctx.fillRect(58, 0, 6, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPlaidTex = tex;
  return tex;
}

export function getWoodPlankTexture(): THREE.CanvasTexture {
  if (cachedWoodPlankTex) return cachedWoodPlankTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#533725';
  ctx.fillRect(0, 0, 128, 128);

  const rand = makePrng(5223);
  for (let i = 0; i < 120; i++) {
    const y = rand() * 128;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(34, 20, 12, 0.36)' : 'rgba(116, 82, 54, 0.24)';
    ctx.fillRect(0, y, 128, 1 + rand() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWoodPlankTex = tex;
  return tex;
}
