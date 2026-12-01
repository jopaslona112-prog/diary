import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { SHARED_EXTERIOR_ALIGNMENT, evaluateVistaLandmarkY } from './windowHarmonyMath';

export interface TwilightMoonLayout {
  worldX: number;
  worldY: number;
  worldZ: number;
  radius: number;
  hitRadius: number;
}

/**
 * World-space placement of the luminous twilight Full Moon suspended in the clear open sky
 * above the snowy courtyard apartment roofline, centered cleanly inside the wide unobstructed
 * central upper transom pane of the main panoramic window.
 */
export const TWILIGHT_MOON_LAYOUT: TwilightMoonLayout = (() => {
  const windowCenterX = (WINDOW_ROOM_BOUNDS.windowLeftX + WINDOW_ROOM_BOUNDS.windowRightX) * 0.5;
  const roofRidgeY = evaluateVistaLandmarkY(
    SHARED_EXTERIOR_ALIGNMENT.backVistaCenterY,
    SHARED_EXTERIOR_ALIGNMENT.backVistaHeight,
    SHARED_EXTERIOR_ALIGNMENT.backRoofRidgeV,
  );
  const radius = 0.50;
  return {
    worldX: windowCenterX, // 1.14 — dead-center of unobstructed central upper pane [0.365, 1.915]
    worldY: roofRidgeY + radius + 0.08, // ~3.93 — floating cleanly above snowy apartment roof ridge (3.35)
    worldZ: WINDOW_ROOM_BOUNDS.exteriorDiorama.buildingZ + 0.50, // -7.85 — crisp over sky backdrop, behind falling snow
    radius,
    hitRadius: 0.78,
  };
})();

/**
 * Interior camera preset framing the twilight Moon shining above the snowy Russian courtyard
 * and glowing window fairy lights through the unobstructed upper center panoramic pane.
 * Collinear ray from `pos` through `target` hits `focalWorld` with zero OrbitControls clamp shift.
 */
export const MOON_CAMERA_PRESET = (() => {
  const focalWorld: [number, number, number] = [
    TWILIGHT_MOON_LAYOUT.worldX,
    TWILIGHT_MOON_LAYOUT.worldY - 0.36,
    TWILIGHT_MOON_LAYOUT.worldZ,
  ];
  const pos: [number, number, number] = [1.14, 2.38, 1.35];
  const targetBlend = 0.44;
  const target: [number, number, number] = [
    pos[0] + (focalWorld[0] - pos[0]) * targetBlend,
    pos[1] + (focalWorld[1] - pos[1]) * targetBlend,
    pos[2] + (focalWorld[2] - pos[2]) * targetBlend,
  ];
  return { pos, target, focalWorld };
})();

/**
 * Unified crimson Blood Moon scene lighting & atmosphere palette applied across
 * the room, windows, courtyard diorama, sky dome, snow, candles, and Troy miniature
 * whenever the user clicks the twilight Moon.
 */
export const BLOOD_MOON_SCENE_PALETTE = {
  bg: 0x1c0306,
  fogDensity: 0.030,
  keyColor: 0xff3634,
  keyIntensity: 2.15,
  keyPos: [3.2, 5.2, 2.2] as readonly [number, number, number],
  hemiSky: 0xd9242a,
  hemiGround: 0x3b0509,
  hemiIntensity: 1.05,
  rimColor: 0xff1f2d,
  rimIntensity: 1.38,
  exposure: 1.04,
  roomWarmGlow: 0xff2824,
  roomWarmGlowIntensity: 2.85,
  windowMoonFill: 0xff2228,
  windowMoonFillIntensity: 2.45,
  candleGlow: 0xff2b22,
  candleIntensity: 1.95,
  fairyBulbColor: 0xff463e,
  fairyBulbEmissive: 0xff1c1c,
  snowFlakeColor: 0xff9e9e,
  exteriorSnowColor: 0xe67c82,
  exteriorSnowEmissive: 0x6e0a12,
  skyZenith: [24, 2, 7] as readonly [number, number, number],
  skyUpper: [62, 6, 14] as readonly [number, number, number],
  skyMid: [108, 11, 20] as readonly [number, number, number],
  skyHorizon: [152, 20, 28] as readonly [number, number, number],
  skyLower: [76, 10, 16] as readonly [number, number, number],
  skyCloudRgba: 'rgba(235, 58, 62, 0.20)',
  vistaTint: 0xff6e70,
  groundTint: 0xe05860,
  spruceTint: 0xd4525a,
  spruceSnowTint: 0xe4626a,
  snowBankTint: 0xd64f58,
  outerLowerTint: 0x70141c,
  mistTint: 0xcc1e28,
  mistOpacity: 0.46,
  windowBloomTint: 0xff322a,
  streetlampHaloTint: 0xff3628,
  dustWarmColor: 0xff443c,
  dustAmbientColor: 0xc91e28,
  troySkyTint: 0xc42028,
  troyLightColor: 0xff3028,
  troyWaterTint: 0xd84c54,
} as const;

export interface TwilightMoonVisualState {
  visible: boolean;
  /** Smoothed 0..1 blood-moon crimson transformation factor */
  bloodBlend: number;
  /** Smoothed 0..1 cursor hover emphasis */
  hoverBlend: number;
  /** Uniform scale multiplier combining hover emphasis & blood-moon presence */
  discScale: number;
  /** Outer lunar halo opacity */
  haloOpacity: number;
  /** Outer lunar halo uniform scale */
  haloScale: number;
}

export function stepTwilightMoonVisualState(
  prevBloodBlend: number,
  prevHoverBlend: number,
  twilightActive: boolean,
  bloodMoonActive: boolean,
  hovered: boolean,
  dt: number,
  elapsedSec: number,
): TwilightMoonVisualState {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  const targetBlood = twilightActive && bloodMoonActive ? 1 : 0;
  const targetHover = twilightActive && hovered ? 1 : 0;

  const bloodAlpha = 1 - Math.exp(-4.8 * safeDt);
  const hoverAlpha = 1 - Math.exp(-9.0 * safeDt);

  const bloodBlend = prevBloodBlend + (targetBlood - prevBloodBlend) * bloodAlpha;
  const hoverBlend = prevHoverBlend + (targetHover - prevHoverBlend) * hoverAlpha;

  const breathe = Math.sin(elapsedSec * 1.85) * 0.035;
  const bloodPulse = Math.sin(elapsedSec * 2.9) * 0.06 * bloodBlend;

  return {
    visible: twilightActive,
    bloodBlend,
    hoverBlend,
    discScale: 1 + hoverBlend * 0.055 + bloodBlend * 0.06 + bloodPulse * 0.35,
    haloOpacity: Math.min(0.95, 0.56 + hoverBlend * 0.16 + bloodBlend * 0.24 + breathe + bloodPulse),
    haloScale: 3.15 + hoverBlend * 0.25 + bloodBlend * 0.65 + breathe * 1.4,
  };
}

/**
 * Pure state transition helper for toggling or resetting Blood Moon mode across lighting moods.
 */
export function resolveBloodMoonForMood(
  mood: 'lamp' | 'daylight' | 'twilight',
  currentBloodMoon: boolean,
): boolean {
  return mood === 'twilight' ? currentBloodMoon : false;
}
