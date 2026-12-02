import * as THREE from 'three';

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

function buildNormalMapFromHeightfield(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const sample = (x: number, y: number): number =>
    heights[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX =
        sample(x + 1, y - 1) +
        2 * sample(x + 1, y) +
        sample(x + 1, y + 1) -
        (sample(x - 1, y - 1) + 2 * sample(x - 1, y) + sample(x - 1, y + 1));
      const dY =
        sample(x - 1, y + 1) +
        2 * sample(x, y + 1) +
        sample(x + 1, y + 1) -
        (sample(x - 1, y - 1) + 2 * sample(x, y - 1) + sample(x + 1, y - 1));
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildGrayscaleTextureFromField(
  values: Float32Array,
  size: number,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface BookPBRTextureBundle {
  linenNormal: THREE.CanvasTexture;
  linenRoughness: THREE.CanvasTexture;
  paperNormal: THREE.CanvasTexture;
  paperRoughness: THREE.CanvasTexture;
  pageEdgeMap: THREE.CanvasTexture;
  pageEdgeNormal: THREE.CanvasTexture;
  pageEdgeRoughness: THREE.CanvasTexture;
  headbandMap: THREE.CanvasTexture;
  ribbonMap: THREE.CanvasTexture;
  ribbonNormal: THREE.CanvasTexture;
  brassNormal: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  spineMetalness: THREE.CanvasTexture;
  spineRoughness: THREE.CanvasTexture;
}

export function createLinenPBRTextures(maxAnisotropy: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rand = seededRand(612);
  const pitch = 4;
  const strands = size / pitch;
  const warpAmp = Float32Array.from({ length: strands }, () => 0.78 + rand() * 0.36);
  const weftAmp = Float32Array.from({ length: strands }, () => 0.78 + rand() * 0.36);

  for (let y = 0; y < size; y++) {
    const wy = Math.floor(y / pitch) % strands;
    const weft = Math.sin(((y % pitch) / pitch) * Math.PI);
    for (let x = 0; x < size; x++) {
      const wx = Math.floor(x / pitch) % strands;
      const warp = Math.sin(((x % pitch) / pitch) * Math.PI);
      const overWarp = (wx + wy) % 2 === 0;
      const h = Math.max(
        0,
        Math.min(
          1,
          0.14 +
            Math.max(warp * warpAmp[wx] * (overWarp ? 1 : 0.42), weft * weftAmp[wy] * (overWarp ? 0.42 : 1)) * 0.74 +
            (rand() - 0.5) * 0.08,
        ),
      );
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = Math.max(0.64, Math.min(0.97, 0.95 - h * 0.27));
    }
  }
  return {
    normalMap: buildNormalMapFromHeightfield(heights, size, 1.45, maxAnisotropy, 7, 9),
    roughnessMap: buildGrayscaleTextureFromField(rough, size, maxAnisotropy, 7, 9),
  };
}

export function createPaperPBRTextures(maxAnisotropy: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rand = seededRand(314);
  const cSize = 32;
  const coarse = Float32Array.from({ length: cSize * cSize }, () => rand());
  const sampleC = (u: number, v: number): number => {
    const gx = u * cSize;
    const gy = v * cSize;
    const x0 = Math.floor(gx) % cSize;
    const y0 = Math.floor(gy) % cSize;
    const x1 = (x0 + 1) % cSize;
    const y1 = (y0 + 1) % cSize;
    const tx = gx - Math.floor(gx);
    const ty = gy - Math.floor(gy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = coarse[y0 * cSize + x0];
    const b = coarse[y0 * cSize + x1];
    const c = coarse[y1 * cSize + x0];
    const d = coarse[y1 * cSize + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const laid = Math.sin(v * Math.PI * 2 * 64) * 0.045;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const chain = Math.sin(u * Math.PI * 2 * 6) * 0.02;
      const h = Math.max(
        0,
        Math.min(
          1,
          0.5 +
            (sampleC(u, v) - 0.5) * 0.42 +
            (sampleC((u * 2) % 1, (v * 2) % 1) - 0.5) * 0.24 +
            laid +
            chain +
            (rand() - 0.5) * 0.14,
        ),
      );
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = Math.max(0.8, Math.min(0.97, 0.93 - (h - 0.5) * 0.14));
    }
  }
  return {
    normalMap: buildNormalMapFromHeightfield(heights, size, 0.52, maxAnisotropy, 3, 4),
    roughnessMap: buildGrayscaleTextureFromField(rough, size, maxAnisotropy, 3, 4),
  };
}

export function createPageEdgePBRTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rand = seededRand(77);

  ctx.fillStyle = '#e7decb';
  ctx.fillRect(0, 0, size, size);
  const sigPeriod = size / 5;

  for (let y = 0; y < size; y++) {
    const isCrease = y % 3 === 2;
    const sigDist = Math.min(y % sigPeriod, sigPeriod - (y % sigPeriod));
    const isSig = sigDist < 3.5;
    const base = 212 + Math.floor(rand() * 26) - (isCrease ? 24 : 0) - (isSig ? 34 : 0);
    ctx.fillStyle = `rgb(${Math.max(120, Math.min(244, base))}, ${Math.max(106, Math.min(234, base - 9))}, ${Math.max(88, Math.min(216, base - 23))})`;
    ctx.fillRect(0, y, size, 1);

    const rowH = isSig ? 0.15 : isCrease ? 0.34 : 0.68 + Math.sin(((y % 3) / 3) * Math.PI) * 0.24;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      heights[idx] = Math.max(0, Math.min(1, rowH + (rand() - 0.5) * 0.08));
      rough[idx] = isSig ? 0.96 : isCrease ? 0.94 : 0.86;
    }
  }

  for (let i = 0; i < 24; i++) {
    const cx = size * (0.2 + rand() * 0.6);
    const cy = rand() * size;
    const rad = 24 + rand() * 56;
    const pat = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    pat.addColorStop(0, 'rgba(128, 96, 62, 0.07)');
    pat.addColorStop(1, 'rgba(128, 96, 62, 0)');
    ctx.fillStyle = pat;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const ageGrad = ctx.createLinearGradient(0, 0, size, 0);
  ageGrad.addColorStop(0, 'rgba(92, 66, 40, 0.20)');
  ageGrad.addColorStop(0.08, 'rgba(92, 66, 40, 0.03)');
  ageGrad.addColorStop(0.5, 'rgba(255, 248, 232, 0.04)');
  ageGrad.addColorStop(0.92, 'rgba(92, 66, 40, 0.03)');
  ageGrad.addColorStop(1, 'rgba(92, 66, 40, 0.20)');
  ctx.fillStyle = ageGrad;
  ctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  return {
    map,
    normalMap: buildNormalMapFromHeightfield(heights, size, 1.85, maxAnisotropy, 1, 1),
    roughnessMap: buildGrayscaleTextureFromField(rough, size, maxAnisotropy, 1, 1),
  };
}

export function createHeadbandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dfd0ab';
  ctx.fillRect(0, 0, w, h);

  for (let x = -h; x < w + h; x += 16) {
    ctx.fillStyle = '#4e1f68';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 8.4, 0);
    ctx.lineTo(x + 8.4 + h * 0.65, h);
    ctx.lineTo(x + h * 0.65, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 232, 186, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 8.4, 0);
    ctx.lineTo(x + 8.4 + h * 0.65, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255, 250, 235, 0.14)' : 'rgba(24, 10, 32, 0.18)';
    ctx.fillRect(0, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSatinRibbonTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#5e8518');
  grad.addColorStop(0.08, '#7da820');
  grad.addColorStop(0.12, '#6f971c');
  grad.addColorStop(0.5, '#7ca620');
  grad.addColorStop(0.88, '#6f971c');
  grad.addColorStop(0.92, '#7da820');
  grad.addColorStop(1, '#5e8518');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const rib = Math.sin((y / 3) * Math.PI * 2) * 0.16;
    ctx.fillStyle = y % 3 === 0 ? 'rgba(235, 255, 165, 0.10)' : 'rgba(34, 52, 8, 0.08)';
    ctx.fillRect(0, y, size, 1);
    for (let x = 0; x < size; x++) {
      const eu = x / size;
      const selvedge = eu < 0.08 || eu > 0.92 ? 0.32 + Math.sin(y * 0.9) * 0.18 : 0;
      heights[y * size + x] = Math.max(0, Math.min(1, 0.45 + rib + selvedge + Math.sin(x * 0.8 + y * 0.3) * 0.05));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 4);
  map.anisotropy = maxAnisotropy;

  const normalMap = buildNormalMapFromHeightfield(heights, size, 0.9, maxAnisotropy, 1, 4);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  return { map, normalMap };
}

export function createBrushedBrassTextures(maxAnisotropy: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rand = seededRand(808);
  const streak = Float32Array.from({ length: size }, () => rand());
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = Math.max(0, Math.min(1, streak[y] * 0.55 + Math.sin(x * 0.08 + y * 0.7) * 0.12 + rand() * 0.16));
      const idx = y * size + x;
      heights[idx] = h;
      rough[idx] = Math.max(0.18, Math.min(0.42, 0.22 + (1 - h) * 0.18));
    }
  }
  return {
    normalMap: buildNormalMapFromHeightfield(heights, size, 0.55, maxAnisotropy, 2, 2),
    roughnessMap: buildGrayscaleTextureFromField(rough, size, maxAnisotropy, 2, 2),
  };
}

export function createSpinePBRTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const mCanvas = document.createElement('canvas');
  mCanvas.width = w;
  mCanvas.height = h;
  const mCtx = mCanvas.getContext('2d')!;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#4c1d66');
  grad.addColorStop(0.5, '#3c1452');
  grad.addColorStop(1, '#2b0d3d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const rand = seededRand(88);
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = 'rgba(255, 228, 255, 0.04)';
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = 'rgba(14, 4, 22, 0.075)';
    ctx.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(232, 190, 250, 0.04)' : 'rgba(18, 4, 28, 0.07)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 1.5);
  }
  const sideShade = ctx.createLinearGradient(0, 0, w, 0);
  sideShade.addColorStop(0, 'rgba(12, 3, 20, 0.36)');
  sideShade.addColorStop(0.22, 'rgba(0, 0, 0, 0)');
  sideShade.addColorStop(0.78, 'rgba(0, 0, 0, 0)');
  sideShade.addColorStop(1, 'rgba(12, 3, 20, 0.36)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, w, h);

  mCtx.fillStyle = '#080808';
  mCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, w, h);

  const drawFoil = (fn: (c: CanvasRenderingContext2D) => void) => {
    ctx.save();
    ctx.translate(1.5, 1.5);
    ctx.strokeStyle = 'rgba(14, 4, 22, 0.65)';
    ctx.fillStyle = 'rgba(14, 4, 22, 0.65)';
    fn(ctx);
    ctx.restore();
    ctx.strokeStyle = '#dfbe74';
    ctx.fillStyle = '#e5c780';
    fn(ctx);
    mCtx.strokeStyle = '#ececec';
    mCtx.fillStyle = '#ececec';
    fn(mCtx);
    rCtx.strokeStyle = '#3c3c3c';
    rCtx.fillStyle = '#3c3c3c';
    fn(rCtx);
  };

  drawFoil((c) => {
    c.lineWidth = 4;
    for (const ry of [62, 78, 174, 210, h - 210, h - 174, h - 78, h - 62]) {
      c.beginPath();
      c.moveTo(20, ry);
      c.lineTo(w - 20, ry);
      c.stroke();
    }
    for (const cy of [126, h - 126]) {
      c.beginPath();
      c.arc(w * 0.5, cy, 8, 0, Math.PI * 2);
      c.fill();
    }
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.rotate(-Math.PI / 2);
    c.font = '600 42px "Cormorant Garamond", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ДНЕВНИК ВПЕЧАТЛЕНИЙ · 2026', 0, 0);
    c.restore();
  });

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const metalnessMap = new THREE.CanvasTexture(mCanvas);
  metalnessMap.anisotropy = maxAnisotropy;
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  return { map, metalnessMap, roughnessMap };
}

export function createCoverFoilPBRMaps(
  kind: 'front-cover' | 'back-cover',
  maxAnisotropy: number,
): {
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const mCanvas = document.createElement('canvas');
  mCanvas.width = PAGE_CANVAS_W;
  mCanvas.height = PAGE_CANVAS_H;
  const mCtx = mCanvas.getContext('2d')!;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = PAGE_CANVAS_W;
  rCanvas.height = PAGE_CANVAS_H;
  const rCtx = rCanvas.getContext('2d')!;

  mCtx.fillStyle = '#060606';
  mCtx.fillRect(0, 0, PAGE_CANVAS_W, PAGE_CANVAS_H);
  rCtx.fillStyle = '#e2e2e2';
  rCtx.fillRect(0, 0, PAGE_CANVAS_W, PAGE_CANVAS_H);

  const stamp = (fn: (c: CanvasRenderingContext2D) => void) => {
    mCtx.strokeStyle = '#ebebeb';
    mCtx.fillStyle = '#ebebeb';
    fn(mCtx);
    rCtx.strokeStyle = '#383838';
    rCtx.fillStyle = '#383838';
    fn(rCtx);
  };

  if (kind === 'front-cover') {
    stamp((c) => {
      c.lineWidth = 4;
      c.strokeRect(86, 78, PAGE_CANVAS_W - 148, PAGE_CANVAS_H - 156);
      c.lineWidth = 2;
      c.strokeRect(102, 94, PAGE_CANVAS_W - 180, PAGE_CANVAS_H - 188);
      for (const [cx, cy] of [
        [102, 94],
        [PAGE_CANVAS_W - 78, 94],
        [102, PAGE_CANVAS_H - 94],
        [PAGE_CANVAS_W - 78, PAGE_CANVAS_H - 94],
      ]) {
        c.beginPath();
        c.arc(cx, cy, 8, 0, Math.PI * 2);
        c.fill();
      }
      const moonY = PAGE_CANVAS_H * 0.8;
      const moonCx = PAGE_CANVAS_W * 0.52;
      c.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.arc(moonCx + i * 56, moonY, 15, 0, Math.PI * 2);
        if (i === 0) c.fill();
        else c.stroke();
      }
    });
    rCtx.save();
    rCtx.translate(PAGE_CANVAS_W * 0.52, PAGE_CANVAS_H * 0.44);
    rCtx.rotate(-0.018);
    rCtx.fillStyle = '#ececec';
    rCtx.fillRect(-325, -220, 650, 440);
    rCtx.restore();
  } else {
    stamp((c) => {
      c.lineWidth = 3;
      c.strokeRect(64, 78, PAGE_CANVAS_W - 148, PAGE_CANVAS_H - 156);
      c.lineWidth = 1.6;
      c.strokeRect(80, 94, PAGE_CANVAS_W - 180, PAGE_CANVAS_H - 188);
    });
  }

  const metalnessMap = new THREE.CanvasTexture(mCanvas);
  metalnessMap.anisotropy = maxAnisotropy;
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  return { metalnessMap, roughnessMap };
}

export function createBookPBRTextureBundle(maxAnisotropy: number): BookPBRTextureBundle {
  const linen = createLinenPBRTextures(maxAnisotropy);
  const paper = createPaperPBRTextures(maxAnisotropy);
  const pageEdge = createPageEdgePBRTextures(maxAnisotropy);
  const headbandMap = createHeadbandTexture(maxAnisotropy);
  const ribbon = createSatinRibbonTextures(maxAnisotropy);
  const brass = createBrushedBrassTextures(maxAnisotropy);
  const spine = createSpinePBRTextures(maxAnisotropy);

  return {
    linenNormal: linen.normalMap,
    linenRoughness: linen.roughnessMap,
    paperNormal: paper.normalMap,
    paperRoughness: paper.roughnessMap,
    pageEdgeMap: pageEdge.map,
    pageEdgeNormal: pageEdge.normalMap,
    pageEdgeRoughness: pageEdge.roughnessMap,
    headbandMap,
    ribbonMap: ribbon.map,
    ribbonNormal: ribbon.normalMap,
    brassNormal: brass.normalMap,
    brassRoughness: brass.roughnessMap,
    spineMap: spine.map,
    spineMetalness: spine.metalnessMap,
    spineRoughness: spine.roughnessMap,
  };
}
