export interface Point2D {
  x: number;
  y: number;
}

/**
 * Four normalized [0..1] source image corners in clockwise order:
 * topLeft, topRight, bottomRight, bottomLeft.
 */
export interface SourceQuad {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) {
      throw new Error('Degenerate perspective quad');
    }

    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes the 3x3 projective homography matrix H (row-major length 9, H[8] = 1)
 * mapping normalized destination page coordinates (u, v) in [0, 1]^2 to
 * source pixel coordinates (sx, sy) inside an image of size (srcW, srcH).
 */
export function computeUnitSquareToQuadHomography(
  quad: SourceQuad,
  srcW: number,
  srcH: number,
): Float64Array {
  const dst: Point2D[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const src: Point2D[] = [
    { x: quad.topLeft.x * srcW, y: quad.topLeft.y * srcH },
    { x: quad.topRight.x * srcW, y: quad.topRight.y * srcH },
    { x: quad.bottomRight.x * srcW, y: quad.bottomRight.y * srcH },
    { x: quad.bottomLeft.x * srcW, y: quad.bottomLeft.y * srcH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = dst[i].x;
    const v = dst[i].y;
    const x = src[i].x;
    const y = src[i].y;

    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solveLinear8(A, b);
  return new Float64Array([h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]);
}

/**
 * Evaluates a homography matrix at normalized destination coordinate (u, v).
 */
export function applyHomography(H: Float64Array, u: number, v: number): Point2D {
  const w = H[6] * u + H[7] * v + H[8];
  return {
    x: (H[0] * u + H[1] * v + H[2]) / w,
    y: (H[3] * u + H[4] * v + H[5]) / w,
  };
}

/**
 * Warps a source RGBA pixel buffer's quadrilateral directly into a full-bleed
 * rectangular destination RGBA buffer using incremental projective stepping and
 * bilinear filtering for crisp, straight, distortion-free book pages.
 */
export function warpQuadPixels(
  srcPixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  quad: SourceQuad,
  dstPixels: Uint8ClampedArray,
  dstW: number,
  dstH: number,
): void {
  const H = computeUnitSquareToQuadHomography(quad, srcW - 1, srcH - 1);
  const invW = 1 / Math.max(1, dstW - 1);
  const invH = 1 / Math.max(1, dstH - 1);

  const du0 = H[0] * invW;
  const du1 = H[3] * invW;
  const du2 = H[6] * invW;

  const maxSx = srcW - 1;
  const maxSy = srcH - 1;

  for (let dy = 0; dy < dstH; dy++) {
    const v = dy * invH;
    let hx = H[1] * v + H[2];
    let hy = H[4] * v + H[5];
    let hw = H[7] * v + H[8];
    let outIdx = dy * dstW * 4;

    for (let dx = 0; dx < dstW; dx++) {
      const invHw = 1 / hw;
      let sx = hx * invHw;
      let sy = hy * invHw;

      if (sx < 0) sx = 0;
      else if (sx > maxSx) sx = maxSx;
      if (sy < 0) sy = 0;
      else if (sy > maxSy) sy = maxSy;

      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 < maxSx ? x0 + 1 : maxSx;
      const y1 = y0 < maxSy ? y0 + 1 : maxSy;
      const fx = sx - x0;
      const fy = sy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      dstPixels[outIdx] =
        srcPixels[i00] * w00 +
        srcPixels[i10] * w10 +
        srcPixels[i01] * w01 +
        srcPixels[i11] * w11;
      dstPixels[outIdx + 1] =
        srcPixels[i00 + 1] * w00 +
        srcPixels[i10 + 1] * w10 +
        srcPixels[i01 + 1] * w01 +
        srcPixels[i11 + 1] * w11;
      dstPixels[outIdx + 2] =
        srcPixels[i00 + 2] * w00 +
        srcPixels[i10 + 2] * w10 +
        srcPixels[i01 + 2] * w01 +
        srcPixels[i11 + 2] * w11;
      dstPixels[outIdx + 3] = 255;

      outIdx += 4;
      hx += du0;
      hy += du1;
      hw += du2;
    }
  }
}

/**
 * Applies a subtle 3x3 unsharp-mask clarity pass in-place to an RGBA pixel buffer.
 * Enhances handwritten ink, paper texture, and collage cutout edges after homography resampling.
 */
export function sharpenRgbaPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number = 0.42,
): void {
  if (amount <= 0 || width < 3 || height < 3) return;

  const copy = new Uint8ClampedArray(pixels);
  const rowStride = width * 4;
  const centerWeight = 1 + 4 * amount;

  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * rowStride;
    for (let x = 1; x < width - 1; x++) {
      const i = rowOff + x * 4;
      const left = i - 4;
      const right = i + 4;
      const up = i - rowStride;
      const down = i + rowStride;

      for (let c = 0; c < 3; c++) {
        const val =
          copy[i + c] * centerWeight -
          amount * (copy[left + c] + copy[right + c] + copy[up + c] + copy[down + c]);
        pixels[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
      pixels[i + 3] = 255;
    }
  }
}

/**
 * Composites a higher-resolution close-up photograph over an already-warped full-spread
 * page buffer using projective homography (`quad` maps destination page corners [0..1]^2
 * into the close-up photo's normalized coordinates, which may extend outside [0..1]).
 * Applies automatic exposure/white-balance matching over the overlap and smooth cosine
 * edge feathering so detail transitions seamlessly with zero visible seam.
 */
export function compositeQuadOverlay(
  srcPixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  quad: SourceQuad,
  dstPixels: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  featherPx: number = 48,
  marginPx: number = 8,
): void {
  if (srcW < 4 || srcH < 4 || dstW < 2 || dstH < 2) return;

  const H = computeUnitSquareToQuadHomography(quad, srcW - 1, srcH - 1);
  const invW = 1 / Math.max(1, dstW - 1);
  const invH = 1 / Math.max(1, dstH - 1);
  const du0 = H[0] * invW;
  const du1 = H[3] * invW;
  const du2 = H[6] * invW;

  const minX = marginPx;
  const maxX = srcW - 1 - marginPx;
  const minY = marginPx;
  const maxY = srcH - 1 - marginPx;
  const safeFeather = Math.max(1, featherPx);

  // Pass 1: estimate per-channel exposure gain between close-up and base spread across interior overlap
  let sumDstR = 0;
  let sumDstG = 0;
  let sumDstB = 0;
  let sumSrcR = 0;
  let sumSrcG = 0;
  let sumSrcB = 0;
  let sampleCount = 0;

  for (let dy = 0; dy < dstH; dy += 4) {
    const v = dy * invH;
    let hx = H[1] * v + H[2];
    let hy = H[4] * v + H[5];
    let hw = H[7] * v + H[8];
    const rowOff = dy * dstW * 4;
    for (let dx = 0; dx < dstW; dx += 4) {
      if (Math.abs(hw) > 1e-6) {
        const invHw = 1 / hw;
        const sx = hx * invHw;
        const sy = hy * invHw;
        const edgeDist = Math.min(sx - minX, maxX - sx, sy - minY, maxY - sy);
        if (edgeDist >= safeFeather * 0.5) {
          const x0 = sx | 0;
          const y0 = sy | 0;
          const sIdx = (y0 * srcW + x0) * 4;
          const dIdx = rowOff + dx * 4;
          sumSrcR += srcPixels[sIdx];
          sumSrcG += srcPixels[sIdx + 1];
          sumSrcB += srcPixels[sIdx + 2];
          sumDstR += dstPixels[dIdx];
          sumDstG += dstPixels[dIdx + 1];
          sumDstB += dstPixels[dIdx + 2];
          sampleCount++;
        }
      }
      hx += du0 * 4;
      hy += du1 * 4;
      hw += du2 * 4;
    }
  }

  const clampGain = (g: number) => Math.max(0.76, Math.min(1.32, g));
  const gainR = sampleCount > 32 && sumSrcR > 1 ? clampGain(sumDstR / sumSrcR) : 1;
  const gainG = sampleCount > 32 && sumSrcG > 1 ? clampGain(sumDstG / sumSrcG) : 1;
  const gainB = sampleCount > 32 && sumSrcB > 1 ? clampGain(sumDstB / sumSrcB) : 1;

  // Pass 2: bilinearly sample close-up & blend smoothly over base page
  const maxSx = srcW - 1;
  const maxSy = srcH - 1;

  for (let dy = 0; dy < dstH; dy++) {
    const v = dy * invH;
    let hx = H[1] * v + H[2];
    let hy = H[4] * v + H[5];
    let hw = H[7] * v + H[8];
    let outIdx = dy * dstW * 4;

    for (let dx = 0; dx < dstW; dx++) {
      if (Math.abs(hw) > 1e-6) {
        const invHw = 1 / hw;
        const sx = hx * invHw;
        const sy = hy * invHw;

        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
          const edgeDist = Math.min(sx - minX, maxX - sx, sy - minY, maxY - sy);
          const t = edgeDist >= safeFeather ? 1 : edgeDist / safeFeather;
          // Smoothstep cosine feather for invisible seam transition
          const alpha = t >= 1 ? 1 : t * t * (3 - 2 * t);

          const x0 = sx | 0;
          const y0 = sy | 0;
          const x1 = x0 < maxSx ? x0 + 1 : maxSx;
          const y1 = y0 < maxSy ? y0 + 1 : maxSy;
          const fx = sx - x0;
          const fy = sy - y0;
          const ifx = 1 - fx;
          const ify = 1 - fy;

          const w00 = ifx * ify;
          const w10 = fx * ify;
          const w01 = ifx * fy;
          const w11 = fx * fy;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;

          let sr =
            (srcPixels[i00] * w00 +
              srcPixels[i10] * w10 +
              srcPixels[i01] * w01 +
              srcPixels[i11] * w11) *
            gainR;
          let sg =
            (srcPixels[i00 + 1] * w00 +
              srcPixels[i10 + 1] * w10 +
              srcPixels[i01 + 1] * w01 +
              srcPixels[i11 + 1] * w11) *
            gainG;
          let sb =
            (srcPixels[i00 + 2] * w00 +
              srcPixels[i10 + 2] * w10 +
              srcPixels[i01 + 2] * w01 +
              srcPixels[i11 + 2] * w11) *
            gainB;

          if (sr > 255) sr = 255;
          if (sg > 255) sg = 255;
          if (sb > 255) sb = 255;

          const invA = 1 - alpha;
          dstPixels[outIdx] = dstPixels[outIdx] * invA + sr * alpha;
          dstPixels[outIdx + 1] = dstPixels[outIdx + 1] * invA + sg * alpha;
          dstPixels[outIdx + 2] = dstPixels[outIdx + 2] * invA + sb * alpha;
          dstPixels[outIdx + 3] = 255;
        }
      }

      outIdx += 4;
      hx += du0;
      hy += du1;
      hw += du2;
    }
  }
}


