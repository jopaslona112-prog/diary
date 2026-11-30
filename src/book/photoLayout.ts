export interface PhotoAdjust {
  /** Micro-rotation in degrees to level slightly tilted hand-held page photos */
  rotationDeg?: number;
  /** Gentle zoom (> 1) to trim ragged outer desk-background slivers without cutting page content */
  zoom?: number;
  /** Normalized horizontal shift (-0.1 .. +0.1 of canvas width) */
  offsetX?: number;
  /** Normalized vertical shift (-0.1 .. +0.1 of canvas height) */
  offsetY?: number;
}

export interface AdaptiveCollageFrame {
  /** Top-left X on destination page canvas */
  x: number;
  /** Top-left Y on destination page canvas */
  y: number;
  /** Rendered photo width on destination page canvas */
  width: number;
  /** Rendered photo height on destination page canvas */
  height: number;
  /** Source crop X in image pixels */
  srcX: number;
  /** Source crop Y in image pixels */
  srcY: number;
  /** Source crop width in image pixels */
  srcW: number;
  /** Source crop height in image pixels */
  srcH: number;
}

export interface FullPagePlacement {
  drawW: number;
  drawH: number;
  centerX: number;
  centerY: number;
  rotationRad: number;
  isFullBleed: boolean;
}

/**
 * Computes an adaptive aspect-preserving photo mount frame for `photo-collage` pages.
 * Preserves 100% of normal landscape, square, and portrait photos with zero destructive cropping,
 * while clamping only extreme aspect ratios (> 2.35 or < 0.45) so layouts stay balanced.
 */
export function computeAdaptiveCollageFrame(
  imgW: number,
  imgH: number,
  maxW: number,
  maxH: number,
  centerX: number,
  centerY: number,
): AdaptiveCollageFrame {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const rawAspect = safeW / safeH;

  // Preserve 100% of image for all practical aspect ratios (portrait 9:16 through wide 21:9)
  const clampedAspect = Math.max(0.48, Math.min(2.35, rawAspect));

  let srcX = 0;
  let srcY = 0;
  let srcW = safeW;
  let srcH = safeH;

  if (rawAspect > clampedAspect + 0.001) {
    srcW = safeH * clampedAspect;
    srcX = (safeW - srcW) * 0.5;
  } else if (rawAspect < clampedAspect - 0.001) {
    srcH = safeW / clampedAspect;
    srcY = (safeH - srcH) * 0.5;
  }

  // Fit cleanly inside (maxW, maxH) preserving clampedAspect
  const boxAspect = maxW / maxH;
  let width: number;
  let height: number;
  if (clampedAspect >= boxAspect) {
    width = maxW;
    height = width / clampedAspect;
  } else {
    height = maxH;
    width = height * clampedAspect;
  }

  return {
    x: centerX - width * 0.5,
    y: centerY - height * 0.5,
    width,
    height,
    srcX,
    srcY,
    srcW,
    srcH,
  };
}

/**
 * Computes clean placement for full-page journal scans (`photo-full`).
 * - Matching portrait scans fill cleanly edge-to-edge using aspect-preserving cover + optional
 *   micro-straightening (`PhotoAdjust`) so tilted desk-background corners never appear on the page.
 * - Non-matching aspect ratios (e.g. landscape photos in full-page mode) fit cleanly without distortion.
 */
export function computeFullPagePlacement(
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number,
  adjust?: PhotoAdjust,
): FullPagePlacement {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const imgAspect = safeW / safeH;
  const canvasAspect = canvasW / canvasH;

  const rotationDeg = adjust?.rotationDeg ?? 0;
  const zoom = Math.max(1, adjust?.zoom ?? 1);
  const offsetX = (adjust?.offsetX ?? 0) * canvasW;
  const offsetY = (adjust?.offsetY ?? 0) * canvasH;

  const isFullBleed = Math.abs(imgAspect - canvasAspect) < 0.14;

  let baseW: number;
  let baseH: number;

  if (isFullBleed) {
    // Fit cleanly to the constraining dimension first so top/bottom handwritten lines are never clipped,
    // then apply gentle zoom only as requested to trim ragged outer camera-background slivers
    if (imgAspect > canvasAspect) {
      baseW = canvasW;
      baseH = canvasW / imgAspect;
    } else {
      baseH = canvasH;
      baseW = canvasH * imgAspect;
    }
    baseW *= zoom;
    baseH *= zoom;
  } else {
    // Aspect-preserving contain inside comfortable page margins
    const availW = canvasW - 72;
    const availH = canvasH - 96;
    if (imgAspect > availW / availH) {
      baseW = availW;
      baseH = availW / imgAspect;
    } else {
      baseH = availH;
      baseW = availH * imgAspect;
    }
  }

  return {
    drawW: baseW,
    drawH: baseH,
    centerX: canvasW * 0.5 + offsetX,
    centerY: canvasH * 0.5 + offsetY,
    rotationRad: (rotationDeg * Math.PI) / 180,
    isFullBleed,
  };
}
