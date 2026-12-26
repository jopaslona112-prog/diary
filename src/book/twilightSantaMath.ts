import { TWILIGHT_MOON_LAYOUT } from './twilightMoonMath';

export interface TwilightSantaFlightConfig {
  /** World Z depth: cleanly in front of the twilight Full Moon & stars, behind falling snow */
  worldZ: number;
  /** Left-to-right sweep span across the wide panoramic winter window */
  startX: number;
  endX: number;
  /** Center flight elevation above the snowy courtyard roofline & crossing near the Moon */
  baseY: number;
  /** Gentle soaring arc amplitude */
  arcAmpY: number;
  /** Secondary wave undulation amplitude */
  waveAmpY: number;
  /** Total loop duration including brief starry breather between flybys */
  cycleDurationSec: number;
  /** Active visible flight duration inside each cycle */
  flightDurationSec: number;
  /** Starting phase when entering Twilight so Santa glides across the sky right away */
  initialEntryPhaseSec: number;
  /** World dimensions of the sleigh + 4-reindeer plane */
  planeWidth: number;
  planeHeight: number;
}

export const TWILIGHT_SANTA_FLIGHT: TwilightSantaFlightConfig = {
  worldZ: TWILIGHT_MOON_LAYOUT.worldZ + 0.14, // -7.71 — distant silhouette crossing right in front of the Full Moon (-7.85)
  startX: -2.6,
  endX: 4.9,
  baseY: TWILIGHT_MOON_LAYOUT.worldY - 0.18, // ~3.75 — high at the Moon's horizon level
  arcAmpY: 0.22, // Peaks at ~3.97 directly across the glowing Full Moon disc (worldY ≈ 3.93)
  waveAmpY: 0.018,
  cycleDurationSec: 52.0, // Rare, unhurried flyby roughly once every ~52 seconds (~46s starry pause)
  flightDurationSec: 5.6, // Swift, brisk flyby across the moonlit sky
  initialEntryPhaseSec: 46.0, // Calm 6s starry breather before the first moonlit crossing
  planeWidth: 1.48,
  planeHeight: 0.39,
};

export const SANTA_FESTIVE_CAPTIONS: readonly string[] = [
  'Санта-Клаус с оленями пролетает над зимним двором',
  'Бубенцы упряжки звенят в морозных сумерках',
  'Рудольф ведёт сани Санты прямо мимо полной луны',
  'Счастливого Нового года — упряжка оставила золотой след',
];

export interface SantaFlightPose {
  visible: boolean;
  progress: number;
  x: number;
  y: number;
  z: number;
  /** Gentle nose-up/down pitch tilt along the soaring arc (radians around Z) */
  pitchZ: number;
  /** Subtle sleigh gallop bobbing offset */
  gallopOffsetY: number;
  /** Smooth fade-in/out at outer window margins (0..1) */
  opacity: number;
  /** Lead reindeer glowing red nose pulse (0..1) */
  rudolphGlow: number;
}

/**
 * Evaluates the smooth flying pose of Santa's sleigh and reindeer team across the twilight sky.
 * Pure math so flight bounds, Moon crossing, and fade edges are unit-tested.
 */
export function evaluateSantaFlightPose(
  flightClockSec: number,
  twilightActive: boolean,
  reducedMotion: boolean = false,
  boostPulse: number = 0,
  cfg: TwilightSantaFlightConfig = TWILIGHT_SANTA_FLIGHT,
): SantaFlightPose {
  if (!twilightActive) {
    return {
      visible: false,
      progress: 0,
      x: cfg.startX,
      y: cfg.baseY,
      z: cfg.worldZ,
      pitchZ: 0,
      gallopOffsetY: 0,
      opacity: 0,
      rudolphGlow: 0,
    };
  }

  // In reduced-motion mode, gently float Santa near the luminous Moon with minimal motion
  if (reducedMotion) {
    const progress = 0.48;
    const x = cfg.startX + (cfg.endX - cfg.startX) * progress;
    const y = cfg.baseY + cfg.arcAmpY * 0.92;
    return {
      visible: true,
      progress,
      x,
      y,
      z: cfg.worldZ,
      pitchZ: 0.03,
      gallopOffsetY: 0,
      opacity: 0.94,
      rudolphGlow: 0.88,
    };
  }

  const safeClock = Math.max(0, flightClockSec);
  const cycleT = safeClock % cfg.cycleDurationSec;
  if (cycleT > cfg.flightDurationSec) {
    return {
      visible: false,
      progress: 1,
      x: cfg.endX,
      y: cfg.baseY,
      z: cfg.worldZ,
      pitchZ: 0,
      gallopOffsetY: 0,
      opacity: 0,
      rudolphGlow: 0,
    };
  }

  const progress = Math.max(0, Math.min(1, cycleT / cfg.flightDurationSec));
  const x = cfg.startX + (cfg.endX - cfg.startX) * progress;

  // Graceful soaring parabola peaking right across the central Full Moon + gentle undulating wave
  const arcY = Math.sin(progress * Math.PI) * cfg.arcAmpY;
  const waveY = Math.sin(progress * Math.PI * 4.0) * cfg.waveAmpY;
  const gallopOffsetY = Math.sin(safeClock * 5.8) * 0.022;
  const boostLift = Math.max(0, Math.min(1, boostPulse)) * 0.16;
  const y = cfg.baseY + arcY + waveY + gallopOffsetY + boostLift;

  // Analytic slope of y(progress) / x(progress) for authentic climb & glide tilt
  const dxDp = cfg.endX - cfg.startX;
  const dyDp =
    Math.cos(progress * Math.PI) * Math.PI * cfg.arcAmpY +
    Math.cos(progress * Math.PI * 4.0) * Math.PI * 4.0 * cfg.waveAmpY;
  const rawPitch = Math.atan2(dyDp, dxDp);
  const pitchZ = Math.max(-0.22, Math.min(0.24, rawPitch * 1.15 + boostLift * 0.45));

  // Smooth fade-in and fade-out at outer left/right edges
  const fadeIn = Math.min(1, progress / 0.11);
  const fadeOut = Math.min(1, (1 - progress) / 0.11);
  const opacity = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));

  const rudolphGlow = 0.72 + Math.sin(safeClock * 6.4) * 0.24 + Math.max(0, boostPulse) * 0.25;

  return {
    visible: opacity > 0.01,
    progress,
    x,
    y,
    z: cfg.worldZ,
    pitchZ,
    gallopOffsetY,
    opacity,
    rudolphGlow: Math.min(1.25, rudolphGlow),
  };
}

export interface SantaTrailParticleState {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

/**
 * Evaluates an individual golden stardust sparkle trailing behind Santa's sleigh runners.
 */
export function evaluateSantaTrailParticle(
  index: number,
  count: number,
  elapsedSec: number,
  sleighX: number,
  sleighY: number,
  sleighZ: number,
  sleighOpacity: number,
  boostPulse: number = 0,
): SantaTrailParticleState {
  const safeCount = Math.max(1, count);
  // Continuously drift particles backwards from the sleigh tail
  const frac = ((index / safeCount) + (elapsedSec * 0.42)) % 1;
  const trailSpan = 2.65 + Math.max(0, boostPulse) * 0.95;
  const tailOffsetX = -0.82 - frac * trailSpan;
  const seed = index * 1.6180339;
  const flutterY =
    Math.sin(elapsedSec * 3.1 + seed * 4.0) * (0.04 + frac * 0.14) -
    frac * frac * 0.12 +
    Math.cos(seed * 7.3) * (0.03 + frac * 0.09);
  const flutterZ = Math.sin(seed * 5.7 + elapsedSec * 1.7) * 0.08;
  const sparkle = 0.55 + 0.45 * Math.sin(elapsedSec * 8.2 + seed * 9.0);
  const fade = Math.pow(1 - frac, 1.35) * Math.min(1, frac * 9.0);

  return {
    x: sleighX + tailOffsetX,
    y: sleighY - 0.08 + flutterY,
    z: sleighZ + flutterZ,
    alpha: Math.max(0, Math.min(1, fade * sparkle * sleighOpacity)),
  };
}

export function getSantaCaptionForClick(clickCount: number): string {
  const safe = Math.max(0, Math.floor(clickCount));
  return SANTA_FESTIVE_CAPTIONS[safe % SANTA_FESTIVE_CAPTIONS.length];
}
