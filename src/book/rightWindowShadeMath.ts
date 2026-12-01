import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { stepCurtainSpring, type CurtainSpringResult } from './curtainMath';
import type { HarmonizedExteriorMood } from './windowHarmonyMath';

/**
 * Architectural placement of the Blood Moon full-window roller shade ("шторка") inside
 * the recessed right-wall window reveal: sits cleanly in front of the wooden mullions,
 * glass pane, and transom fairy lights (-0.32..-0.44) while staying behind the windowsill
 * candles (-0.14..-0.09) and framed on both flanks by the plum-velvet drapes (+0.38).
 */
export const RIGHT_WINDOW_SHADE_LAYOUT = {
  width: RIGHT_WINDOW_BOUNDS.width - 0.06, // 4.74 — flush inside wood reveals
  topY: RIGHT_WINDOW_BOUNDS.topY - 0.035, // 3.845 — tucked cleanly beneath top soffit reveal
  bottomY: RIGHT_WINDOW_BOUNDS.sillY + 0.05, // 0.310 — rests just above the oiled-walnut sill
  fullHeight: RIGHT_WINDOW_BOUNDS.topY - 0.035 - (RIGHT_WINDOW_BOUNDS.sillY + 0.05), // 3.535
  localZ: -0.255,
  rollerRadius: 0.036,
  hemBarRadius: 0.018,
  /** Top & bottom dark-hem canvas padding ratios so top/bottom captions never clip behind cornice or HUD dock */
  topSafePaddingRatio: 0.025,
  bottomSafePaddingRatio: 0.095,
} as const;

export interface RightShadeGeometryState {
  visible: boolean;
  closeFactor: number;
  dropHeight: number;
  centerY: number;
  bottomBarY: number;
  topUvV: number;
  bottomUvV: number;
  rollerRotationRad: number;
}

/**
 * Pure policy check: the right-window Blood Moon picture shade closes strictly when
 * Twilight lighting and Blood Moon red mode are both active.
 */
export function resolveRightWindowBloodShadeTarget(
  mood: HarmonizedExteriorMood,
  bloodMoonActive: boolean,
): boolean {
  return mood === 'twilight' && bloodMoonActive;
}

/**
 * Advances the right-window roller shade with smooth critically-damped spring kinematics.
 */
export function stepRightShadeSpring(
  current: number,
  target: number,
  velocity: number,
  dt: number,
): CurtainSpringResult {
  return stepCurtainSpring(current, target, velocity, dt);
}

/**
 * Computes non-stretching roller-shade geometry & UV coordinates for any `closeFactor` in [0..1].
 * As the shade unrolls downward from the top roller cassette, the lower edge of the artwork
 * emerges first without vertical squashing: `topUvV - bottomUvV === closeFactor`.
 */
export function evaluateRightShadeGeometry(closeFactor: number): RightShadeGeometryState {
  const t = Math.max(0, Math.min(1, closeFactor));
  const { topY, fullHeight, rollerRadius } = RIGHT_WINDOW_SHADE_LAYOUT;

  if (t <= 0.002) {
    return {
      visible: false,
      closeFactor: 0,
      dropHeight: 0,
      centerY: topY,
      bottomBarY: topY,
      topUvV: 0,
      bottomUvV: 0,
      rollerRotationRad: 0,
    };
  }

  const dropHeight = fullHeight * t;
  const bottomBarY = topY - dropHeight;
  const centerY = topY - dropHeight * 0.5;
  const rollerRotationRad = dropHeight / Math.max(0.01, rollerRadius);

  return {
    visible: true,
    closeFactor: t,
    dropHeight,
    centerY,
    bottomBarY,
    topUvV: t,
    bottomUvV: 0,
    rollerRotationRad,
  };
}

/**
 * Exact calibrated facial landmark UV coordinates on the 1536x1152 Blood Moon
 * right-window roller shade CanvasTexture (WebGL UV convention: v=0 bottom, v=1 top).
 * Measured directly from /public/assets/aistudio/image_3596386d.png mapped with
 * topSafePaddingRatio=0.025 and bottomSafePaddingRatio=0.095.
 */
export const RIGHT_SHADE_FACE_LANDMARKS = {
  leftEye: { u: 0.396, v: 0.624, rx: 0.068, ry: 0.048 },
  rightEye: { u: 0.622, v: 0.610, rx: 0.068, ry: 0.048 },
  faceCenter: { u: 0.510, v: 0.548 },
  nose: { u: 0.513, v: 0.504 },
  mouth: { u: 0.509, v: 0.412, rx: 0.145, ry: 0.052 },
  leftEar: { u: 0.284, v: 0.847, r: 0.105 },
  rightEar: { u: 0.751, v: 0.865, r: 0.105 },
  necklaceCenter: { u: 0.510, v: 0.220 },
  captionSafeMinV: 0.345,
  captionSafeMaxV: 0.865,
} as const;

export interface RightShadeAliveInput {
  shadeActive: boolean;
  hovered: boolean;
  pointerU: number;
  pointerV: number;
}

export interface RightShadeAliveState {
  alive: boolean;
  clickCount: number;
  aliveBlend: number;
  booPulse: number;
  blinkAmount: number;
  gazeX: number;
  gazeY: number;
  headTiltRad: number;
  breathAmount: number;
  smileAmount: number;
  leftEarTwitch: number;
  rightEarTwitch: number;
  forwardBulge: number;
  /** Internal animation timers (seconds) */
  blinkTimer: number;
  clickBlinkTimer: number;
  earBurstTimer: number;
}

export function createInitialRightShadeAliveState(): RightShadeAliveState {
  return {
    alive: false,
    clickCount: 0,
    aliveBlend: 0,
    booPulse: 0,
    blinkAmount: 0,
    gazeX: 0,
    gazeY: 0,
    headTiltRad: 0,
    breathAmount: 0,
    smileAmount: 0,
    leftEarTwitch: 0,
    rightEarTwitch: 0,
    forwardBulge: 0,
    blinkTimer: 0,
    clickBlinkTimer: 0,
    earBurstTimer: 0,
  };
}

/**
 * Brings the right-window Blood Moon picture to life on the first click, or fires a fresh
 * playful "Бу!" lunge/blink/ear-twitch burst on every subsequent click.
 */
export function triggerRightShadeAliveState(prev: RightShadeAliveState): {
  state: RightShadeAliveState;
  isWakeUp: boolean;
} {
  const isWakeUp = !prev.alive;
  return {
    isWakeUp,
    state: {
      ...prev,
      alive: true,
      clickCount: prev.clickCount + 1,
      booPulse: 1.0,
      clickBlinkTimer: 0.24,
      earBurstTimer: 0.9,
      blinkTimer: 0.65,
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dampValue(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Pure simulation step for the living right-window Blood Moon portrait.
 * Drives smooth iris gaze tracking, periodic cat blinks, organic breathing,
 * hypnotic head sway, subtle mischievous smile widening, asymmetric ear twitches,
 * and 3D curtain forward bulge. Automatically resets when Blood Moon turns off.
 */
export function stepRightShadeAliveState(
  prev: RightShadeAliveState,
  input: RightShadeAliveInput,
  dt: number,
  elapsedSec: number,
): RightShadeAliveState {
  if (!input.shadeActive) {
    if (!prev.alive && prev.aliveBlend === 0 && prev.clickCount === 0) {
      return prev;
    }
    return createInitialRightShadeAliveState();
  }

  const safeDt = clamp(dt, 0, 0.1);
  if (!prev.alive) {
    return prev;
  }

  const aliveBlend = clamp(dampValue(prev.aliveBlend, 1, 3.8, safeDt), 0, 1);
  const booPulse = prev.booPulse * Math.exp(-2.6 * safeDt);
  const cleanBoo = booPulse < 0.002 ? 0 : booPulse;

  // Periodic natural feline blinks (~every 3.15s) plus quick expressive blink on click
  const blinkPeriod = 3.15;
  const blinkTimer = (prev.blinkTimer + safeDt) % blinkPeriod;
  let periodicBlink = 0;
  const blinkDuration = 0.24;
  if (blinkTimer < blinkDuration) {
    const phase = blinkTimer / blinkDuration;
    // Fast lid drop, slightly softer reopen
    periodicBlink = phase < 0.42 ? Math.sin((phase / 0.42) * (Math.PI * 0.5)) : Math.cos(((phase - 0.42) / 0.58) * (Math.PI * 0.5));
  }

  const clickBlinkTimer = Math.max(0, prev.clickBlinkTimer - safeDt);
  let clickBlink = 0;
  if (clickBlinkTimer > 0) {
    const p = 1 - clickBlinkTimer / 0.24;
    clickBlink = Math.sin(clamp(p, 0, 1) * Math.PI);
  }
  const blinkAmount = clamp(Math.max(periodicBlink, clickBlink) * aliveBlend, 0, 1);

  // Smooth eye gaze: follows hovered cursor directly across the portrait, or performs curious glances
  const eyeCenterU = (RIGHT_SHADE_FACE_LANDMARKS.leftEye.u + RIGHT_SHADE_FACE_LANDMARKS.rightEye.u) * 0.5;
  const eyeCenterV = (RIGHT_SHADE_FACE_LANDMARKS.leftEye.v + RIGHT_SHADE_FACE_LANDMARKS.rightEye.v) * 0.5;
  let targetGazeX: number;
  let targetGazeY: number;
  if (input.hovered) {
    targetGazeX = clamp((input.pointerU - eyeCenterU) * 2.5, -1, 1);
    targetGazeY = clamp((input.pointerV - eyeCenterV) * 2.6, -1, 1);
  } else {
    targetGazeX = clamp(
      Math.sin(elapsedSec * 0.85) * 0.64 + Math.sin(elapsedSec * 1.95 + 0.7) * 0.22,
      -1,
      1,
    );
    targetGazeY = clamp(
      Math.sin(elapsedSec * 0.62 + 1.1) * 0.36 + Math.cos(elapsedSec * 1.4) * 0.12,
      -1,
      1,
    );
  }
  const gazeLambda = input.hovered ? 9.5 : 4.2;
  const gazeX = clamp(dampValue(prev.gazeX, targetGazeX, gazeLambda, safeDt), -1, 1);
  const gazeY = clamp(dampValue(prev.gazeY, targetGazeY, gazeLambda, safeDt), -1, 1);

  // Gentle breathing, hypnotic feline head tilt, and subtle smile widening
  const breathAmount = clamp((Math.sin(elapsedSec * 1.75) * 0.5 + 0.5) * aliveBlend, 0, 1);
  const headTiltRad =
    (Math.sin(elapsedSec * 1.05) * 0.052 +
      Math.sin(elapsedSec * 2.15 + 0.9) * 0.018 +
      cleanBoo * 0.055 * Math.sin(elapsedSec * 11.0)) *
    aliveBlend;

  const smileAmount = clamp(
    (0.32 + 0.34 * (Math.sin(elapsedSec * 1.15 - 0.4) * 0.5 + 0.5) + cleanBoo * 0.62) * aliveBlend,
    0,
    1,
  );

  // Periodic asymmetric ear twitches + excited double-twitch on click
  const earBurstTimer = Math.max(0, prev.earBurstTimer - safeDt);
  const burstEnv = earBurstTimer > 0 ? Math.sin((earBurstTimer / 0.9) * Math.PI) : 0;
  const leftCycle = (elapsedSec * 0.42 + 0.15) % 1;
  const rightCycle = (elapsedSec * 0.36 + 0.62) % 1;
  const leftPulse = leftCycle < 0.11 ? Math.sin((leftCycle / 0.11) * Math.PI) : 0;
  const rightPulse = rightCycle < 0.11 ? Math.sin((rightCycle / 0.11) * Math.PI) : 0;
  const leftEarTwitch = clamp(
    (leftPulse * 0.72 + burstEnv * Math.abs(Math.sin(elapsedSec * 15.0)) * 0.95) * aliveBlend,
    0,
    1,
  );
  const rightEarTwitch = clamp(
    (rightPulse * 0.72 + burstEnv * Math.abs(Math.cos(elapsedSec * 13.5)) * 0.95) * aliveBlend,
    0,
    1,
  );

  // Subtle 3D curtain center bulge toward the viewer (stronger during the "Бу!" click lunge)
  const forwardBulge = (0.026 + 0.018 * breathAmount + 0.082 * cleanBoo) * aliveBlend;

  return {
    alive: true,
    clickCount: prev.clickCount,
    aliveBlend,
    booPulse: cleanBoo,
    blinkAmount,
    gazeX,
    gazeY,
    headTiltRad,
    breathAmount,
    smileAmount,
    leftEarTwitch,
    rightEarTwitch,
    forwardBulge,
    blinkTimer,
    clickBlinkTimer,
    earBurstTimer,
  };
}

