import type { SourceQuad } from './perspectiveWarp';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { SHARED_EXTERIOR_ALIGNMENT } from './windowHarmonyMath';

export type RightWindowMood = 'lamp' | 'daylight' | 'twilight';

/**
 * Architectural bounds for the handcrafted right-wall winter window carved into
 * the room's right return wall (+X), aligned to the exact same windowsill,
 * transom elevations, exterior ground plane, and skyline as the back study window.
 */
export const RIGHT_WINDOW_BOUNDS = {
  wallInnerX: WINDOW_ROOM_BOUNDS.roomHalfWidth - 0.12, // 7.28
  wallDepth: 0.44,
  glassX: WINDOW_ROOM_BOUNDS.roomHalfWidth - 0.12 + 0.44, // 7.72
  sillY: WINDOW_ROOM_BOUNDS.windowSillY, // 0.26
  bottomY: WINDOW_ROOM_BOUNDS.windowBottomY, // 0.32
  topY: WINDOW_ROOM_BOUNDS.windowTopY, // 3.88
  transomY: 1.92,
  backZ: -1.10,
  frontZ: 3.70,
  centerZ: 1.30,
  width: 4.80,
  height: WINDOW_ROOM_BOUNDS.windowTopY - WINDOW_ROOM_BOUNDS.windowBottomY, // 3.56
  // Exterior 3D parallax vista cyclorama set deeper (X=14.80) for genuine 7-meter multi-layer 3D parallax
  vistaDistanceX: 14.80,
  vistaWidthZ: SHARED_EXTERIOR_ALIGNMENT.rightVistaWidthZ,
  vistaHeightY: SHARED_EXTERIOR_ALIGNMENT.rightVistaHeightY,
  vistaCenterY: SHARED_EXTERIOR_ALIGNMENT.rightVistaCenterY,
  vistaCurveDepth: 1.35,
  // Exterior 3D snowbank sloping smoothly from beneath the right sill down to the shared courtyard ground
  snowBankNearX: 7.78,
  snowBankFarX: 14.95,
  snowBankTopY: -0.14,
  snowBankFarY: SHARED_EXTERIOR_ALIGNMENT.courtyardGroundY,
  // Dedicated snow volume strictly outside the right window glass spanning full parallax corridor
  snowBounds: {
    xMin: 8.05,
    xMax: 13.85,
    yMin: -1.8,
    yMax: 5.8,
    zMin: -3.6,
    zMax: 6.4,
  },
  // Ideal interior camera pose when clicking the right window to admire the 3D parallax winter street
  cameraPos: [1.62, 2.02, 1.44] as readonly [number, number, number],
  cameraTarget: [6.80, 1.84, 1.32] as readonly [number, number, number],
} as const;

/**
 * Keystone-corrected projective source quad for the user's winter courtyard photo:
 * - Slightly widens the top band relative to the bottom so the 5-story apartment building's
 *   vertical edges stand straight and parallel with the wooden window mullions.
 * - Trims extreme close-up bottom foreground distortion so the snowy curving road connects
 *   naturally with the 3D exterior snow pillow and window sill.
 */
export const RIGHT_WINDOW_PERSPECTIVE_QUAD: SourceQuad = {
  topLeft: { x: 0.022, y: 0.015 },
  topRight: { x: 0.978, y: 0.015 },
  bottomRight: { x: 1.0, y: 0.875 },
  bottomLeft: { x: 0.0, y: 0.875 },
};

/**
 * Computes the world X depth of a vertex along the gently concave cylindrical right-window
 * vista backdrop. Pulls outer Z flanks slightly closer to the room so diagonal glances
 * through the window preserve authentic perspective scale and zero gap.
 *
 * @param u Normalized horizontal coordinate [0..1] along the backdrop width (-Z to +Z)
 */
export function evaluateRightVistaCurveX(
  u: number,
  baseX: number = RIGHT_WINDOW_BOUNDS.vistaDistanceX,
  curveDepth: number = RIGHT_WINDOW_BOUNDS.vistaCurveDepth,
): number {
  const cu = Math.max(0, Math.min(1, u));
  const centered = (cu - 0.5) * 2; // -1 .. +1
  return baseX - centered * centered * curveDepth;
}

/**
 * Projects an interior camera sightline through a point on the right window opening
 * (x = wallInnerX) out to the exterior vista depth (x = targetX) to verify that the
 * exterior backdrop and snowbank fully cover the view without any void or seam.
 */
export function projectRightWindowSightline(
  camX: number,
  camY: number,
  camZ: number,
  windowY: number,
  windowZ: number,
  targetX: number = RIGHT_WINDOW_BOUNDS.vistaDistanceX,
): { y: number; z: number } {
  const winX = RIGHT_WINDOW_BOUNDS.wallInnerX;
  const dx = winX - camX;
  if (dx <= 1e-4) {
    return { y: windowY, z: windowZ };
  }
  const t = (targetX - camX) / dx;
  return {
    y: camY + (windowY - camY) * t,
    z: camZ + (windowZ - camZ) * t,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Applies clean optical clarity and mood-harmonized atmospheric winter color grading
 * to a single RGB pixel of the processed right-window photo so it blends organically
 * with the cozy study room in Daylight, Lamp Evening, and Twilight moods while keeping
 * every architectural & snowy detail unmistakably clear.
 */
export function gradeRightVistaPixel(
  r: number,
  g: number,
  b: number,
  u: number,
  v: number,
  mood: RightWindowMood,
): [number, number, number] {
  // Subtle micro-contrast S-curve lift around mid-tones for crisp winter architectural read
  const contrast = mood === 'daylight' ? 1.07 : 1.09;
  const cr = (r - 128) * contrast + 128;
  const cg = (g - 128) * contrast + 128;
  const cb = (b - 128) * contrast + 128;

  // Soft lateral optical vignette toward the far cyclorama edges (outside central viewing panes)
  const edgeDist = Math.abs(u - 0.5) * 2;
  const edgeFade = edgeDist > 0.72 ? 1 - ((edgeDist - 0.72) / 0.28) * 0.10 : 1.0;

  if (mood === 'daylight') {
    // Crisp, clean winter daylight — bright clean snow & clear cool sky
    return [
      clampByte((cr * 1.01 + 3) * edgeFade),
      clampByte((cg * 1.02 + 4) * edgeFade),
      clampByte((cb * 1.05 + 6) * edgeFade),
    ];
  }

  // Sky-depth cool factor stronger near top sky (v near 0), gentler on bright snow (v near 1)
  const skyFactor = Math.max(0, Math.min(1, 1 - v * 1.25));

  if (mood === 'twilight') {
    // Nordic twilight indigo-violet winter evening
    const rScale = 0.64 - skyFactor * 0.14;
    const gScale = 0.69 - skyFactor * 0.10;
    const bScale = 0.90 - skyFactor * 0.02;
    return [
      clampByte((cr * rScale + 6) * edgeFade),
      clampByte((cg * gScale + 8) * edgeFade),
      clampByte((cb * bScale + 22) * edgeFade),
    ];
  }

  // 'lamp': Luminous crisp winter blue-hour (bright & clearly readable while harmonizing with warm lamp room!)
  const rScale = 0.76 - skyFactor * 0.12;
  const gScale = 0.83 - skyFactor * 0.06;
  const bScale = 0.97 + skyFactor * 0.02;
  return [
    clampByte((cr * rScale + 4) * edgeFade),
    clampByte((cg * gScale + 7) * edgeFade),
    clampByte((cb * bScale + 16) * edgeFade),
  ];
}
