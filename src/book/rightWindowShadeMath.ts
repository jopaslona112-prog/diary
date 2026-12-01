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
