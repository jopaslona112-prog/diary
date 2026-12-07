import * as THREE from 'three';

let cachedSnowBumpTex: THREE.CanvasTexture | null = null;
let cachedSnowflakeTex: THREE.CanvasTexture | null = null;
let cachedPineNeedleTex: THREE.CanvasTexture | null = null;
let cachedFrostedPineNeedleTex: THREE.CanvasTexture | null = null;
let cachedPineBarkTex: THREE.CanvasTexture | null = null;
let cachedWickerTex: THREE.CanvasTexture | null = null;
let cachedBaubleFiligreeTex: THREE.CanvasTexture | null = null;
let cachedCandyTex: THREE.CanvasTexture | null = null;
let cachedKnitTex: THREE.CanvasTexture | null = null;
let cachedPlaidTex: THREE.CanvasTexture | null = null;
let cachedWoodPlankTex: THREE.CanvasTexture | null = null;
let cachedTurnedWalnutTex: THREE.CanvasTexture | null = null;
let cachedBrassPlaqueTex: THREE.CanvasTexture | null = null;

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

function buildPineNeedleTexture(frosted: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich botanical root-to-tip evergreen gradient (canvas y=0 trunk shadow -> y=size outer spruce tip)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#07170e');
  grad.addColorStop(0.36, '#102e1d');
  grad.addColorStop(0.76, '#1b472c');
  grad.addColorStop(0.92, '#245837');
  grad.addColorStop(1, frosted ? '#4e7264' : '#2a643f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rand = makePrng(frosted ? 7753 : 7741);

  // Subtle dark woody spruce shoot midribs
  for (let col = 28; col < size; col += 64) {
    ctx.strokeStyle = 'rgba(42, 26, 14, 0.62)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(col, 0);
    ctx.lineTo(col + (rand() - 0.5) * 14, size);
    ctx.stroke();
  }

  // Deep shadow under-layer needles for rich volume even at miniature snow-globe scale
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const side = rand() > 0.5 ? 1 : -1;
    const len = 14 + rand() * 22;
    const angle = Math.PI * 0.5 + side * (0.36 + rand() * 0.72);
    const tipFrac = y / size;
    const r = Math.round(7 + tipFrac * 12 + rand() * 10);
    const g = Math.round(26 + tipFrac * 30 + rand() * 18);
    const b = Math.round(15 + tipFrac * 14 + rand() * 10);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.72 + rand() * 0.24})`;
    ctx.lineWidth = 2.0 + rand() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Crisp upper evergreen spruce needles fanning diagonally along every shoot
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const side = rand() > 0.5 ? 1 : -1;
    const len = 12 + rand() * 24;
    const angle = Math.PI * 0.5 + side * (0.30 + rand() * 0.66);
    const tipFrac = y / size;
    const r = Math.round(14 + tipFrac * 24 + rand() * 16);
    const g = Math.round(48 + tipFrac * 56 + rand() * 34);
    const b = Math.round(26 + tipFrac * 24 + rand() * 16);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.68 + rand() * 0.30})`;
    ctx.lineWidth = 1.4 + rand() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Crisp delicate frost needles clinging strictly to outer tips (keeps inner pine richly green!)
  if (frosted) {
    for (let i = 0; i < 980; i++) {
      const tipBias = Math.pow(rand(), 0.45);
      const y = size * (0.52 + tipBias * 0.48);
      const x = rand() * size;
      const side = rand() > 0.5 ? 1 : -1;
      const len = 9 + rand() * 18;
      const angle = Math.PI * 0.5 + side * (0.28 + rand() * 0.62);
      const alpha = (0.22 + tipBias * 0.66) * (0.62 + rand() * 0.36);
      ctx.strokeStyle = `rgba(232, 241, 252, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.5 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }

    // Fine crystalline rime crest concentrated on the outermost 22% of each frond tip
    for (let i = 0; i < 120; i++) {
      const x = rand() * size;
      const y = size * (0.76 + rand() * 0.24);
      const rad = 8 + rand() * 18;
      const sg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      sg.addColorStop(0, 'rgba(242, 247, 255, 0.46)');
      sg.addColorStop(0.55, 'rgba(226, 238, 252, 0.16)');
      sg.addColorStop(1, 'rgba(226, 238, 252, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1.5, 1);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rich procedural spruce needle frond texture with deep shadowed inner needles,
 * warm evergreen mid-tones, and crisp pale-green outer needle tips.
 */
export function getPineNeedleTexture(): THREE.CanvasTexture {
  if (cachedPineNeedleTex) return cachedPineNeedleTex;
  cachedPineNeedleTex = buildPineNeedleTexture(false);
  return cachedPineNeedleTex;
}

/**
 * Seamless frost-tipped spruce needle frond texture used when snow dusting is active
 * (zero floating white snow geometry intersecting adjacent boughs or gifts).
 */
export function getFrostedPineNeedleTexture(): THREE.CanvasTexture {
  if (cachedFrostedPineNeedleTex) return cachedFrostedPineNeedleTex;
  cachedFrostedPineNeedleTex = buildPineNeedleTexture(true);
  return cachedFrostedPineNeedleTex;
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
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWoodPlankTex = tex;
  return tex;
}

/**
 * Hand-turned dark walnut wood texture with horizontal lathe grain rings,
 * warm chestnut satin highlights, and fine wood pores for the desk snow globe base.
 */
export function getTurnedWalnutTexture(): THREE.CanvasTexture {
  if (cachedTurnedWalnutTex) return cachedTurnedWalnutTex;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#2a170d');
  baseGrad.addColorStop(0.32, '#432515');
  baseGrad.addColorStop(0.58, '#522f1b');
  baseGrad.addColorStop(0.84, '#361d10');
  baseGrad.addColorStop(1, '#22120a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const rand = makePrng(8821);
  // Subtle wavy lathe-turned annual wood grain bands
  for (let i = 0; i < 160; i++) {
    const yBase = rand() * h;
    const amp = 1.5 + rand() * 4.5;
    const freq = (1 + Math.floor(rand() * 3)) * ((Math.PI * 2) / w);
    const phase = rand() * Math.PI * 2;
    const dark = rand() > 0.42;
    ctx.strokeStyle = dark
      ? `rgba(20, 10, 5, ${(0.18 + rand() * 0.30).toFixed(2)})`
      : `rgba(128, 78, 42, ${(0.14 + rand() * 0.20).toFixed(2)})`;
    ctx.lineWidth = 1.0 + rand() * 2.8;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = yBase + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Fine dark walnut pore flecks
  for (let i = 0; i < 900; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 4 + rand() * 16;
    ctx.fillStyle = `rgba(18, 8, 4, ${(0.16 + rand() * 0.22).toFixed(2)})`;
    ctx.fillRect(x, y, len, 1.1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTurnedWalnutTex = tex;
  return tex;
}

/**
 * Brushed antique brass nameplate texture with recessed ornamental border,
 * corner rivets, and delicate engraved winter snowflake crest.
 */
export function getBrassPlaqueTexture(): THREE.CanvasTexture {
  if (cachedBrassPlaqueTex) return cachedBrassPlaqueTex;
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#c79b44');
  grad.addColorStop(0.35, '#e8c776');
  grad.addColorStop(0.65, '#cfa44e');
  grad.addColorStop(1, '#a97d2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed metal grain
  const rand = makePrng(9917);
  for (let i = 0; i < 180; i++) {
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 246, 214, 0.14)' : 'rgba(72, 48, 12, 0.12)';
    ctx.fillRect(0, y, w, 1);
  }

  // Recessed double border frame
  ctx.strokeStyle = 'rgba(78, 52, 16, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(255, 240, 194, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(15, 15, w - 30, h - 30);

  // Corner brass rivets
  const rivets: Array<[number, number]> = [
    [24, 24],
    [w - 24, 24],
    [24, h - 24],
    [w - 24, h - 24],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#6c4918';
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5de9a';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engraved central 6-point winter star flourish + side scrollwork lines
  const cx = w / 2;
  const cy = h / 2;
  ctx.strokeStyle = 'rgba(66, 42, 12, 0.78)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = cx + Math.cos(a) * 24;
    const y2 = cy + Math.sin(a) * 24;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const bx = cx + Math.cos(a) * 14;
    const by = cy + Math.sin(a) * 14;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + s * 0.75) * 7, by + Math.sin(a + s * 0.75) * 7);
      ctx.stroke();
    }
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * 38, cy);
    ctx.lineTo(cx + side * 86, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + side * 90, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(66, 42, 12, 0.75)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBrassPlaqueTex = tex;
  return tex;
}
