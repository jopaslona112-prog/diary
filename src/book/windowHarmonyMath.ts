export type HarmonizedExteriorMood = 'lamp' | 'daylight' | 'twilight';

export interface SharedSkyPalette {
  zenith: readonly [number, number, number];
  upper: readonly [number, number, number];
  mid: readonly [number, number, number];
  horizon: readonly [number, number, number];
  lower: readonly [number, number, number];
  cloudRgba: string;
  snowBankHex: number;
  mistHex: number;
  mistOpacity: number;
}

/**
 * Shared vertical architectural alignment uniting the back panoramic window and right-wall
 * window onto the exact same cozy 1.5-2nd floor courtyard level, snow ground plane, and skyline.
 * Eliminates the floor-level mismatch where one window read like a high floor and the other like ground floor.
 */
export const SHARED_EXTERIOR_ALIGNMENT = {
  /** Shared 3D exterior courtyard snow ground elevation outside both walls */
  courtyardGroundY: -1.95,
  /** Back panoramic 3-story brick apartment backdrop geometry */
  backVistaWidth: 16.2,
  backVistaHeight: 9.10,
  backVistaCenterY: 1.35,
  /** Normalized top-down v landmarks in the back photo (16:9) */
  backBuildingBaseV: 0.71,
  backRoofRidgeV: 0.28,
  backHorizonV: 0.56,
  /** Right-wall ultra-HD 16:9 Russian winter courtyard panorama (Nano Banana 3 blue-hour edition) */
  rightVistaWidthZ: 18.4,
  rightVistaHeightY: 10.35,
  rightVistaCenterY: 1.24,
  /** Normalized top-down vFull landmarks on the 16:9 right-window panorama */
  rightBuildingBaseVFull: 0.675,
  rightRoofPeakVFull: 0.295,
  rightHorizonVFull: 0.625,
} as const;

/**
 * Evaluates the world-space Y elevation of a normalized top-down image coordinate `vTop` [0..1]
 * on a vertical cyclorama plane centered at `centerY` with total height `height`.
 */
export function evaluateVistaLandmarkY(
  centerY: number,
  height: number,
  vTop: number,
): number {
  return centerY + (0.5 - vTop) * height;
}

/**
 * Single unified exterior winter palette shared by the 360° sky dome, the back panoramic
 * courtyard window, and the right-wall winter window so both windows read as two sides
 * of one cohesive Russian winter courtyard in every lighting mood.
 */
export const SHARED_EXTERIOR_PALETTE: Record<HarmonizedExteriorMood, SharedSkyPalette> = {
  lamp: {
    zenith: [11, 27, 62],
    upper: [18, 45, 92],
    mid: [24, 61, 118],
    horizon: [36, 82, 146],
    lower: [58, 92, 134],
    cloudRgba: 'rgba(138, 174, 224, 0.16)',
    snowBankHex: 0xc2d5ec,
    mistHex: 0x8fb4e4,
    mistOpacity: 0.24,
  },
  daylight: {
    zenith: [148, 170, 198],
    upper: [176, 194, 214],
    mid: [198, 210, 224],
    horizon: [218, 226, 236],
    lower: [188, 200, 214],
    cloudRgba: 'rgba(244, 248, 254, 0.26)',
    snowBankHex: 0xedf3fb,
    mistHex: 0xdce6f2,
    mistOpacity: 0.28,
  },
  twilight: {
    zenith: [11, 16, 44],
    upper: [22, 31, 78],
    mid: [38, 46, 108],
    horizon: [66, 66, 134],
    lower: [48, 52, 96],
    cloudRgba: 'rgba(134, 146, 206, 0.14)',
    snowBankHex: 0x9fa6d2,
    mistHex: 0x7a76be,
    mistOpacity: 0.30,
  },
};

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function rgbToHexCss(rgb: readonly [number, number, number]): string {
  return `rgb(${clampByte(rgb[0])}, ${clampByte(rgb[1])}, ${clampByte(rgb[2])})`;
}

/**
 * Samples the unified exterior winter sky gradient at normalized vertical height `v`
 * (0 = top zenith, 1 = horizon band). Identical across sky dome, back window, and right window.
 */
export function sampleSharedSkyGradient(
  v: number,
  mood: HarmonizedExteriorMood,
): [number, number, number] {
  const p = SHARED_EXTERIOR_PALETTE[mood];
  const cv = clamp01(v);
  let a: readonly [number, number, number];
  let b: readonly [number, number, number];
  let t: number;

  if (cv < 0.32) {
    a = p.zenith;
    b = p.upper;
    t = cv / 0.32;
  } else if (cv < 0.68) {
    a = p.upper;
    b = p.mid;
    t = (cv - 0.32) / 0.36;
  } else {
    a = p.mid;
    b = p.horizon;
    t = (cv - 0.68) / 0.32;
  }

  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Piecewise-linear roofline & treeline boundary (normalized vPhoto in [0..1]) for the
 * keystone-corrected right-window winter photograph. Pixels above this curve can be
 * sky-matted while the white concrete apartment wall below stays 100% preserved.
 */
export function evaluateRightPhotoRooflineV(u: number): number {
  const cu = clamp01(u);
  if (cu < 0.160) {
    // Left foreground snowy shed roof sloping down toward the gap beside the apartment block
    return 0.405 + (cu / 0.160) * 0.145;
  }
  if (cu < 0.362) {
    // White concrete 5-story end-wall parapet (hugs dark top cornice tightly so zero sky halo appears)
    const t = (cu - 0.160) / (0.362 - 0.160);
    return lerp(0.292, 0.264, t);
  }
  if (cu < 0.592) {
    // Receding brick-and-panel apartment roof ridge sloping toward the courtyard distance
    const t = (cu - 0.362) / (0.592 - 0.362);
    return lerp(0.264, 0.526, t);
  }
  // Right courtyard treeline horizon (keeps twilight sky strictly above the snowy yard & road)
  return 0.562;
}

/**
 * Computes a clean luminance-and-geometry-gated sky matte [0..1] for the right-window photo:
 * - Returns ~1 for bright low-chroma overcast sky pixels above the building roofline and
 *   even inside fine pockets between the dark bare winter tree branches on the right.
 * - Returns 0 for dark branches, chimneys, power lines, white building wall below roofline,
 *   cars, and foreground snowy road.
 */
export function evaluateRightPhotoSkyMask(
  r: number,
  g: number,
  b: number,
  u: number,
  vPhoto: number,
): number {
  const roofV = evaluateRightPhotoRooflineV(u);
  const aboveRoof = 1 - smoothstep(roofV - 0.008, roofV + 0.012, vPhoto);
  if (aboveRoof <= 0.001) return 0;

  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;

  // Overcast winter sky is bright (lum > 152) and low saturation (chroma < 32),
  // whereas dark tree twigs, brick chimneys, and metal railings have lum < 118.
  const lumGate = smoothstep(118, 152, lum);
  const chromaGate = 1 - smoothstep(24, 46, chroma);

  return aboveRoof * lumGate * chromaGate;
}

/**
 * Harmonizes a single pixel of the right-window winter photograph so its sky, snow,
 * building twilight/daylight shadows, and warm streetlamp road reflection match the back
 * panoramic window seamlessly in all 3 lighting moods without artifacts or blotches.
 */
export function evaluateHarmonizedRightVistaPixel(
  r: number,
  g: number,
  b: number,
  u: number,
  vFull: number,
  vPhoto: number,
  mood: HarmonizedExteriorMood,
): [number, number, number] {
  const skyMask = evaluateRightPhotoSkyMask(r, g, b, u, vPhoto);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  // Subtle lateral vignette only at extreme off-axis edges outside central viewing panes
  const edgeDist = Math.abs(u - 0.5) * 2;
  const edgeFade = edgeDist > 0.80 ? 1 - ((edgeDist - 0.80) / 0.20) * 0.06 : 1.0;

  if (mood === 'daylight') {
    // Crisp, clean winter daylight matching the harmonized daylight back window & sky dome
    const contrast = 1.06;
    let cr = (r - 128) * contrast + 128;
    let cg = (g - 128) * contrast + 128;
    let cb = (b - 128) * contrast + 128;

    if (skyMask > 0.001) {
      const sky = sampleSharedSkyGradient(clamp01(vFull / 0.62), 'daylight');
      const cloudMod = 1.0 + Math.sin(u * 7.2 + vFull * 2.8) * 0.022;
      cr = lerp(cr, sky[0] * cloudMod, skyMask * 0.78);
      cg = lerp(cg, sky[1] * cloudMod, skyMask * 0.78);
      cb = lerp(cb, sky[2] * cloudMod, skyMask * 0.78);
    }

    return [
      clampByte((cr * 1.00 + 3) * edgeFade),
      clampByte((cg * 1.01 + 4) * edgeFade),
      clampByte((cb * 1.04 + 6) * edgeFade),
    ];
  }

  // Evening moods ('lamp' = rich cobalt blue-hour matching back window; 'twilight' = deeper violet-indigo)
  const isTwilight = mood === 'twilight';

  // 1. Non-sky surface grading (building concrete, trees, cars, snowy curving road)
  //    Matched directly to the cool luminous winter blue-hour snow & shadowed facade of the back photo
  const snowMask = smoothstep(0.54, 0.72, vPhoto) * smoothstep(138, 195, lum);
  const contrast = isTwilight ? 1.12 : 1.10;
  const cr = (r - 128) * contrast + 128;
  const cg = (g - 128) * contrast + 128;
  const cb = (b - 128) * contrast + 128;

  // Shadows & walls go cool twilight slate-blue; snow stays luminous cool silver-blue
  const baseRScale = isTwilight ? lerp(0.46, 0.56, snowMask) : lerp(0.54, 0.68, snowMask);
  const baseGScale = isTwilight ? lerp(0.50, 0.61, snowMask) : lerp(0.64, 0.78, snowMask);
  const baseBScale = isTwilight ? lerp(0.76, 0.88, snowMask) : lerp(0.86, 0.98, snowMask);
  const biasR = isTwilight ? 6 : 4;
  const biasG = isTwilight ? 9 : 11;
  const biasB = isTwilight ? 28 : 26;

  let outR = cr * baseRScale + biasR;
  let outG = cg * baseGScale + biasG;
  let outB = cb * baseBScale + biasB;

  // Soft warm amber streetlamp light pool reflected along the snowy curving courtyard road
  // (echoes the golden winter lantern glow pools on the snow outside the back window!)
  if (snowMask > 0.05) {
    const dx1 = (u - 0.34) / 0.24;
    const dy1 = (vPhoto - 0.76) / 0.16;
    const roadGlow1 = Math.exp(-(dx1 * dx1 + dy1 * dy1));
    const dx2 = (u - 0.64) / 0.18;
    const dy2 = (vPhoto - 0.69) / 0.11;
    const roadGlow2 = Math.exp(-(dx2 * dx2 + dy2 * dy2)) * 0.65;
    const warmPool = Math.min(1, roadGlow1 + roadGlow2) * snowMask * (isTwilight ? 0.34 : 0.42);
    outR = lerp(outR, 246, warmPool);
    outG = lerp(outG, 206, warmPool * 0.86);
    outB = lerp(outB, 148, warmPool * 0.42);
  }

  // 2. Silky-smooth sky replacement: transform bright overcast sky seamlessly into the EXACT
  //    cobalt-indigo twilight sky of the back window & 360° sky dome with subtle procedural
  //    winter cloud wisps (zero JPEG macroblock amplification) while keeping dark bare twigs sharp!
  if (skyMask > 0.001) {
    const skyV = clamp01(vFull / 0.64);
    const sky = sampleSharedSkyGradient(skyV, mood);
    const cloudMod =
      1.0 +
      Math.sin(u * 8.5 + vFull * 3.4) * 0.042 +
      Math.cos(u * 14.2 - vFull * 4.8) * 0.024;
    const skyR = sky[0] * cloudMod;
    const skyG = sky[1] * cloudMod;
    const skyB = sky[2] * cloudMod;

    outR = lerp(outR, skyR, skyMask);
    outG = lerp(outG, skyG, skyMask);
    outB = lerp(outB, skyB, skyMask);
  }

  return [
    clampByte(outR * edgeFade),
    clampByte(outG * edgeFade),
    clampByte(outB * edgeFade),
  ];
}

/**
 * Harmonizes a single pixel of the back panoramic window photograph across all 3 moods:
 * - In 'lamp' (default): keeps the rich cobalt-blue winter evening untouched except subtle horizon polish.
 * - In 'daylight': lifts the deep night-blue sky into crisp pale winter overcast-blue daylight and
 *   brightens the shadowed brick facade & snow so it matches the right window seamlessly!
 * - In 'twilight': shifts gently into dreamy indigo-violet Nordic dusk matching the right window.
 */
export function evaluateHarmonizedBackVistaPixel(
  r: number,
  g: number,
  b: number,
  _u: number,
  vFull: number,
  mood: HarmonizedExteriorMood,
): [number, number, number] {
  if (mood === 'lamp') {
    // Iconic winter twilight blue-hour baseline — keep crisp and luminous
    return [clampByte(r * 1.0), clampByte(g * 1.01), clampByte(b * 1.02)];
  }

  if (mood === 'twilight') {
    // Harmonized violet-indigo twilight matching right window & sky dome
    return [
      clampByte(r * 0.88 + 10),
      clampByte(g * 0.84 + 6),
      clampByte(b * 0.96 + 16),
    ];
  }

  // 'daylight': Transform the cobalt evening vista into crisp bright winter overcast daylight
  // matching the right window's real daylight photograph!
  const blueExcess = b - r;
  const isUpperSkyZone = 1 - smoothstep(0.32, 0.52, vFull);
  // Cobalt twilight sky has strong blue excess (b - r > 35) and cool hue in the upper sky
  const skyMask = isUpperSkyZone * smoothstep(28, 72, blueExcess) * (1 - smoothstep(140, 195, r));

  // Lift building, evergreen tree, and snow into clean crisp winter daylight
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const isSnow = smoothstep(0.60, 0.78, vFull) * smoothstep(110, 175, lum);
  // Warm interior windows & magenta lamp softly recede in bright daylight
  const warmWindow = smoothstep(45, 110, r - b) * (1 - isSnow);

  let outR = r * 1.18 + 26;
  let outG = g * 1.16 + 24;
  let outB = b * 1.08 + 18;

  // Clean neutral-bright winter snow on courtyard floor (matching right window's snowy street)
  if (isSnow > 0.01) {
    const snowLum = Math.min(242, lum * 1.16 + 34);
    outR = lerp(outR, snowLum * 0.96, isSnow * 0.68);
    outG = lerp(outG, snowLum * 0.98, isSnow * 0.68);
    outB = lerp(outB, Math.min(250, snowLum * 1.03), isSnow * 0.68);
  }

  // Gently soften glowing indoor evening windows in daylight so building feels daytime-authentic
  if (warmWindow > 0.01) {
    const muted = lum * 0.92 + 24;
    outR = lerp(outR, muted * 1.04, warmWindow * 0.45);
    outG = lerp(outG, muted * 1.00, warmWindow * 0.45);
    outB = lerp(outB, muted * 0.96, warmWindow * 0.45);
  }

  // Replace cobalt evening sky smoothly with the exact unified daylight winter overcast sky
  if (skyMask > 0.001) {
    const sky = sampleSharedSkyGradient(clamp01(vFull / 0.52), 'daylight');
    const cloudLift = 0.92 + clamp01((b - 75) / 110) * 0.14;
    outR = lerp(outR, sky[0] * cloudLift, skyMask * 0.92);
    outG = lerp(outG, sky[1] * cloudLift, skyMask * 0.92);
    outB = lerp(outB, sky[2] * cloudLift, skyMask * 0.92);
  }

  return [clampByte(outR), clampByte(outG), clampByte(outB)];
}
