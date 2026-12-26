import { evaluateUnifiedBackWindowLandmark } from './unifiedCourtyardPanoramaMath';
import type { HarmonizedExteriorMood } from './windowHarmonyMath';

/**
 * Normalized crop window isolating Napoleon's upper body (head, shoulders, dark coat,
 * white waistcoat, red sash, medals, and hand-in-waistcoat pose) from the classroom photo
 * (`/assets/aistudio/image_cdc3d9bb.png`) so he stands naturally behind an apartment
 * balcony window sill without legs or floor clutter.
 */
export const NAPOLEON_SOURCE_CROP = {
  u0: 0.405,
  u1: 0.705,
  v0: 0.222,
  v1: 0.585,
} as const;

/**
 * Placement inside the bright warm-lit 3rd-floor center balcony window of the brick
 * apartment building directly outside the front window (Window 1).
 */
export const NAPOLEON_WINDOW_PLACEMENT = {
  /** Local horizontal coordinate on Window 1 vista (`winter_courtyard_vista`) */
  uBack: 0.483,
  /** Local top-down vertical center inside the 3rd-floor balcony glass [0.418 .. 0.462] */
  vCenter: 0.4415,
  /** World-space height in meters matching a standing cutout inside the balcony glass */
  worldHeight: 0.39,
  /** World-space width matching the cropped portrait aspect ratio (288 x 465 px) */
  worldWidth: 0.242,
  /** Inward radial offset in front of the cyclorama wall (strictly behind snow & bloom) */
  inwardOffset: 0.08,
} as const;

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Classifies whether a pixel inside the cropped Napoleon classroom photo belongs to the
 * classroom background (mint-green wall, upper-left dark blackboard, or metallic frame)
 * rather than the cardboard Napoleon cutout itself.
 */
export function isNapoleonBackgroundPixel(
  r: number,
  g: number,
  b: number,
  localU: number,
  localV: number,
): boolean {
  // 1. Mint-green classroom wall (green clearly dominates red & blue across lit/shaded plaster)
  const greenOverRed = g - r;
  const greenOverBlue = g - b;
  if (greenOverRed >= 10 && greenOverBlue >= 3 && g >= 92) {
    return true;
  }
  // Slightly warmer/brighter sunlit mint wall patches near edges
  if (greenOverRed >= 7 && greenOverBlue >= 5 && g >= 135 && r < 185) {
    return true;
  }

  // 2. Top-left dark green-slate classroom blackboard + silver aluminum rail & corner bracket
  if (localU <= 0.32 && localV <= 0.27) {
    // Dark green-charcoal blackboard slate
    if (g >= r + 3 && r < 95 && g < 115 && b < 105) {
      return true;
    }
    // Silver-gray metallic bottom frame and corner bracket of the blackboard
    if (localV >= 0.15 && localV <= 0.265) {
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      if (spread <= 22 && g >= 85 && g <= 215) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Performs border-seeded BFS flood-fill background removal, fringe anti-aliasing, green-spill
 * neutralization, and warm interior apartment-window lighting integration on an RGBA buffer
 * of the cropped Napoleon portrait.
 *
 * Because removal is strictly connected to the outer border, interior pixels inside
 * Napoleon's uniform, medals, or waistcoat can never be accidentally punched out.
 */
export function extractNapoleonCutoutRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const total = width * height;
  if (total === 0) return out;

  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (isBg[idx]) return;
    const o = idx * 4;
    const u = width > 1 ? x / (width - 1) : 0;
    const v = height > 1 ? y / (height - 1) : 0;
    if (isNapoleonBackgroundPixel(out[o], out[o + 1], out[o + 2], u, v)) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed along top, left, and right edges (bottom edge touches Napoleon's torso/sill)
  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    if (height > 1) trySeed(x, 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    if (width > 1) trySeed(width - 1, y);
  }

  // 4-connected BFS flood fill through connected classroom background
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < width) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < height) trySeed(x, y + 1);
  }

  // Compute alpha + anti-aliased fringe + warm interior window integration
  for (let y = 0; y < height; y++) {
    const v = height > 1 ? y / (height - 1) : 0;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;

      if (isBg[idx]) {
        out[o] = 0;
        out[o + 1] = 0;
        out[o + 2] = 0;
        out[o + 3] = 0;
        continue;
      }

      // Count immediate background neighbors for smooth anti-aliased fringe & despill
      let bgNeighbors = 0;
      if (x > 0 && isBg[idx - 1]) bgNeighbors++;
      if (x + 1 < width && isBg[idx + 1]) bgNeighbors++;
      if (y > 0 && isBg[idx - width]) bgNeighbors++;
      if (y + 1 < height && isBg[idx + width]) bgNeighbors++;

      let r = out[o];
      let g = out[o + 1];
      let b = out[o + 2];
      let alpha = 255;

      if (bgNeighbors > 0) {
        // Neutralize any mint-green wall spill along cutout contour
        const maxGreen = (r + b) * 0.51;
        if (g > maxGreen) {
          g = g * 0.35 + maxGreen * 0.65;
        }
        alpha = bgNeighbors >= 3 ? 115 : bgNeighbors === 2 ? 170 : 218;
      }

      // Warm cozy interior apartment light harmony (matches the amber glowing balcony)
      r = Math.min(255, r * 1.04 + 6);
      g = Math.min(255, g * 0.99 + 2);
      b = b * 0.87;

      // Subtle bottom sill shadow so Napoleon sits naturally behind the balcony ledge
      if (v > 0.88) {
        const sillFade = 1 - ((v - 0.88) / 0.12) * 0.28;
        r *= sillFade;
        g *= sillFade;
        b *= sillFade;
      }

      out[o] = clampByte(r);
      out[o + 1] = clampByte(g);
      out[o + 2] = clampByte(b);
      out[o + 3] = clampByte(alpha);
    }
  }

  return out;
}

/**
 * Computes the exact 3D world position on the unified courtyard cyclorama where the
 * cardboard Napoleon cutout stands inside the front apartment building's glowing window.
 */
export function computeNapoleonWindowWorldPosition(): {
  x: number;
  y: number;
  z: number;
} {
  return evaluateUnifiedBackWindowLandmark(
    NAPOLEON_WINDOW_PLACEMENT.uBack,
    NAPOLEON_WINDOW_PLACEMENT.vCenter,
    NAPOLEON_WINDOW_PLACEMENT.inwardOffset,
  );
}

export type NapoleonReactionKind = 'salute' | 'peek-hide' | 'spin' | 'quote';

export interface NapoleonReactionMeta {
  kind: NapoleonReactionKind;
  durationSec: number;
  caption: string;
}

export interface NapoleonReactionPose {
  offsetY: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  windowGlowBoost: number;
}

const NAPOLEON_REACTIONS: readonly NapoleonReactionMeta[] = [
  {
    kind: 'salute',
    durationSec: 1.45,
    caption: 'Окно напротив: Наполеон приветствует зимний двор',
  },
  {
    kind: 'peek-hide',
    durationSec: 1.65,
    caption: 'Картонный Наполеон притаился за подоконником… и снова выглянул',
  },
  {
    kind: 'spin',
    durationSec: 1.35,
    caption: 'Картонный пируэт на 360° под тёплой лампой',
  },
  {
    kind: 'quote',
    durationSec: 1.4,
    caption: 'Наполеон: «Невозможно — слово не из моего дневника»',
  },
];

/**
 * Hit-proxy dimensions slightly larger than the visual cutout so clicking the
 * distant 3rd-floor apartment window from studio desk view feels effortless.
 */
export const NAPOLEON_HIT_PROXY_SIZE = {
  width: 0.68,
  height: 0.54,
} as const;

/**
 * Advances deterministically through Napoleon's 4 apartment-window Easter egg reactions.
 */
export function cycleNapoleonReaction(clickCount: number): NapoleonReactionMeta {
  const safeIdx = Math.abs(Math.floor(clickCount)) % NAPOLEON_REACTIONS.length;
  return NAPOLEON_REACTIONS[safeIdx];
}

/**
 * Evaluates smooth cardboard cutout motion (Y bob/duck, Y cardboard spin, Z tilt,
 * squash-stretch, and warm apartment lamp surge) for an active Napoleon reaction.
 */
export function evaluateNapoleonReactionPose(
  kind: NapoleonReactionKind | null,
  elapsedInReactionSec: number,
  durationSec: number,
  hovered: boolean = false,
): NapoleonReactionPose {
  const hoverTilt = hovered ? 0.045 : 0;
  const hoverBoost = hovered ? 0.16 : 0;

  if (!kind || durationSec <= 0 || elapsedInReactionSec < 0 || elapsedInReactionSec >= durationSec) {
    return {
      offsetY: hovered ? 0.012 : 0,
      rotY: 0,
      rotZ: hoverTilt,
      scaleX: 1,
      scaleY: 1,
      windowGlowBoost: hoverBoost,
    };
  }

  const p = Math.max(0, Math.min(1, elapsedInReactionSec / durationSec));
  const env = Math.sin(p * Math.PI);

  if (kind === 'salute') {
    const bounce = Math.abs(Math.sin(p * Math.PI * 2)) * 0.042 * (1 - p * 0.35);
    const sway = Math.sin(p * Math.PI * 4) * 0.14 * env;
    return {
      offsetY: bounce,
      rotY: Math.sin(p * Math.PI * 2) * 0.18,
      rotZ: sway,
      scaleX: 1 + env * 0.04,
      scaleY: 1 + env * 0.055,
      windowGlowBoost: hoverBoost + env * 0.42,
    };
  }

  if (kind === 'peek-hide') {
    // Smoothly ducks down behind the balcony sill, pauses briefly, then pops back up
    let duck = 0;
    if (p < 0.32) {
      const t = p / 0.32;
      duck = t * t * (3 - 2 * t);
    } else if (p < 0.62) {
      duck = 1;
    } else {
      const t = (p - 0.62) / 0.38;
      // Playful tiny overshoot on pop-up
      duck = 1 - (t * t * (3 - 2 * t)) - Math.sin(t * Math.PI) * 0.14;
    }
    const popWobble = p > 0.62 ? Math.sin(((p - 0.62) / 0.38) * Math.PI * 2) * 0.09 : 0;
    return {
      offsetY: -duck * 0.24,
      rotY: 0,
      rotZ: popWobble,
      scaleX: 1,
      scaleY: Math.max(0.75, 1 - Math.max(0, duck) * 0.12),
      windowGlowBoost: hoverBoost + (p >= 0.3 && p <= 0.64 ? -0.18 : env * 0.26),
    };
  }

  if (kind === 'spin') {
    // Ease-in-out full 360° cardboard standee twirl
    const smoothP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    return {
      offsetY: Math.sin(p * Math.PI) * 0.036,
      rotY: smoothP * Math.PI * 2,
      rotZ: Math.sin(p * Math.PI * 2) * 0.05,
      scaleX: 1,
      scaleY: 1 + env * 0.03,
      windowGlowBoost: hoverBoost + env * 0.36,
    };
  }

  // 'quote': proud double nod + warm golden window flare
  const nod = Math.sin(p * Math.PI * 3) * 0.08 * env;
  return {
    offsetY: Math.sin(p * Math.PI) * 0.026,
    rotY: Math.sin(p * Math.PI * 2) * 0.12,
    rotZ: nod,
    scaleX: 1 + env * 0.03,
    scaleY: 1 + env * 0.04,
    windowGlowBoost: hoverBoost + env * 0.48,
  };
}

/**
 * Returns mood-calibrated tint color & opacity so the apartment-window Napoleon cutout
 * blends seamlessly across Lamp Evening, Winter Daylight, Twilight, and Blood Moon modes.
 */
export function resolveNapoleonWindowMoodStyle(
  mood: HarmonizedExteriorMood,
  bloodMoonActive: boolean,
): { tintHex: number; opacity: number } {
  if (bloodMoonActive) {
    return { tintHex: 0xffa898, opacity: 0.95 };
  }
  if (mood === 'daylight') {
    return { tintHex: 0xd8e0ec, opacity: 0.88 };
  }
  if (mood === 'twilight') {
    return { tintHex: 0xffd7a4, opacity: 0.95 };
  }
  return { tintHex: 0xffe4bc, opacity: 0.94 };
}
