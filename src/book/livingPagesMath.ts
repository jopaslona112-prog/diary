import {
  BOOK_DIMENSIONS,
  computeLeafStackY,
  evaluatePageCurlVertex,
  type CurlPoint,
} from './bookMath';
import { computeLeafForeEdgeTrim } from './bookRealismMath';
import {
  BORIS_VIAN_SPOTIFY_OCTAL_BARS,
  VERIFIED_DIARY_SPOTIFY_TRACKS,
  WEREWOLF_SPOTIFY_OCTAL_BARS,
  octalBarsToNormalizedWeights,
  resolveSpotifyTrackFromBarcode,
} from './spotifyCodeDecoder';

export type LivingPageThemeId =
  | 'prelude'
  | 'cinema'
  | 'werewolf-spotify'
  | 'boris-vian-spotify'
  | 'you-and-i';

export type CinemaTrackVariant = 0 | 1;

export interface SpotifyCodeLayout {
  side: 'left' | 'right';
  centerCx: number;
  centerCy: number;
  widthFrac: number;
  heightFrac: number;
  tiltRad: number;
  accentHex: number;
  plateHex: number;
  octalBars: readonly number[];
  barWeights: readonly number[];
  decodedMediaReference: string;
  spotifyUri: string;
}

export interface PageCutoutSpec {
  id: string;
  side: 'left' | 'right';
  cx: number;
  cy: number;
  widthFrac: number;
  heightFrac: number;
  baseLift: number;
  tiltAmplitude: number;
  phase: number;
  frameHex: number;
}

export interface LivingSpreadProfile {
  spreadIndex: number;
  themeId: LivingPageThemeId;
  trackTitle: string;
  trackSubtitle: string;
  hasSpotifyCode: boolean;
  spotifyCode?: SpotifyCodeLayout;
  spotifyTrackId?: string;
  spotifyUri?: string;
  spotifyEmbedUrl?: string;
  audioStreamUrl?: string;
  cinemaVariant?: CinemaTrackVariant;
  bpm: number;
  warmGlowHex: number;
  secondaryGlowHex: number;
  cutouts: readonly PageCutoutSpec[];
}

export interface ThemeStepNoteEvent {
  stepDurationSec: number;
  bassHz: number | null;
  bassDurationSec: number;
  arpHz: number[];
  leadHz: number | null;
  leadDurationSec: number;
  leadGain: number;
  accent: number;
}

// Exact normalized 23-bar weights computed from the mathematically decoded octal Spotify stickers
export const WEREWOLF_SPOTIFY_BARS: readonly number[] = octalBarsToNormalizedWeights(
  WEREWOLF_SPOTIFY_OCTAL_BARS,
);
export const BORIS_VIAN_SPOTIFY_BARS: readonly number[] = octalBarsToNormalizedWeights(
  BORIS_VIAN_SPOTIFY_OCTAL_BARS,
);

// Decode both physical Spotify Code stickers once at module load (O(1) per-frame lookup)
const WEREWOLF_DECODED = resolveSpotifyTrackFromBarcode(WEREWOLF_SPOTIFY_OCTAL_BARS);
const BORIS_VIAN_DECODED = resolveSpotifyTrackFromBarcode(BORIS_VIAN_SPOTIFY_OCTAL_BARS);

const CINEMA_CUTOUTS: readonly PageCutoutSpec[] = [
  {
    id: 'tata-window',
    side: 'left',
    cx: 0.525,
    cy: 0.235,
    widthFrac: 0.165,
    heightFrac: 0.175,
    baseLift: 0.082,
    tiltAmplitude: 0.055,
    phase: 0.1,
    frameHex: 0xf4cf6b,
  },
  {
    id: 'misha-oleg-field',
    side: 'left',
    cx: 0.752,
    cy: 0.468,
    widthFrac: 0.225,
    heightFrac: 0.135,
    baseLift: 0.062,
    tiltAmplitude: 0.045,
    phase: 1.2,
    frameHex: 0x8ad6a2,
  },
  {
    id: 'tata-misha-warm',
    side: 'left',
    cx: 0.538,
    cy: 0.688,
    widthFrac: 0.295,
    heightFrac: 0.122,
    baseLift: 0.095,
    tiltAmplitude: 0.05,
    phase: 2.3,
    frameHex: 0x93ddb0,
  },
  {
    id: 'mne-ne-bolno-card',
    side: 'left',
    cx: 0.232,
    cy: 0.835,
    widthFrac: 0.285,
    heightFrac: 0.195,
    baseLift: 0.058,
    tiltAmplitude: 0.04,
    phase: 3.4,
    frameHex: 0xe6c794,
  },
  {
    id: 'kalugina-dinner',
    side: 'right',
    cx: 0.635,
    cy: 0.498,
    widthFrac: 0.315,
    heightFrac: 0.138,
    baseLift: 0.088,
    tiltAmplitude: 0.05,
    phase: 0.8,
    frameHex: 0xdfd7cb,
  },
  {
    id: 'verochka-polaroid',
    side: 'right',
    cx: 0.842,
    cy: 0.365,
    widthFrac: 0.155,
    heightFrac: 0.135,
    baseLift: 0.112,
    tiltAmplitude: 0.065,
    phase: 2.1,
    frameHex: 0xf5f1ea,
  },
  {
    id: 'filmstrip-35mm',
    side: 'right',
    cx: 0.158,
    cy: 0.5,
    widthFrac: 0.165,
    heightFrac: 0.76,
    baseLift: 0.052,
    tiltAmplitude: 0.025,
    phase: 4.1,
    frameHex: 0x3b352f,
  },
];

const WEREWOLF_CUTOUTS: readonly PageCutoutSpec[] = [
  {
    id: 'metamorphosis-strip',
    side: 'left',
    cx: 0.45,
    cy: 0.18,
    widthFrac: 0.52,
    heightFrac: 0.1,
    baseLift: 0.075,
    tiltAmplitude: 0.045,
    phase: 0.4,
    frameHex: 0xe6dfda,
  },
  {
    id: 'handwritten-werewolf-title',
    side: 'left',
    cx: 0.31,
    cy: 0.315,
    widthFrac: 0.36,
    heightFrac: 0.12,
    baseLift: 0.064,
    tiltAmplitude: 0.04,
    phase: 1.5,
    frameHex: 0xd8c9ae,
  },
  {
    id: 'lunar-phases-cuff',
    side: 'right',
    cx: 0.46,
    cy: 0.815,
    widthFrac: 0.31,
    heightFrac: 0.068,
    baseLift: 0.104,
    tiltAmplitude: 0.048,
    phase: 2.0,
    frameHex: 0xd8c39e,
  },
  {
    id: 'gold-wing-collage',
    side: 'left',
    cx: 0.24,
    cy: 0.73,
    widthFrac: 0.28,
    heightFrac: 0.27,
    baseLift: 0.068,
    tiltAmplitude: 0.05,
    phase: 2.7,
    frameHex: 0xd49b3c,
  },
  {
    id: 'werewolf-eyes',
    side: 'right',
    cx: 0.52,
    cy: 0.19,
    widthFrac: 0.35,
    heightFrac: 0.125,
    baseLift: 0.115,
    tiltAmplitude: 0.06,
    phase: 0.9,
    frameHex: 0xe8dfd0,
  },
  {
    id: 'werewolf-fangs',
    side: 'right',
    cx: 0.72,
    cy: 0.23,
    widthFrac: 0.19,
    heightFrac: 0.13,
    baseLift: 0.092,
    tiltAmplitude: 0.065,
    phase: 2.2,
    frameHex: 0xd5dce6,
  },
  {
    id: 'skull-silver-hands',
    side: 'right',
    cx: 0.46,
    cy: 0.58,
    widthFrac: 0.44,
    heightFrac: 0.42,
    baseLift: 0.088,
    tiltAmplitude: 0.042,
    phase: 3.3,
    frameHex: 0xb9bec9,
  },
  {
    id: 'twilight-blossoms',
    side: 'right',
    cx: 0.83,
    cy: 0.74,
    widthFrac: 0.25,
    heightFrac: 0.24,
    baseLift: 0.064,
    tiltAmplitude: 0.05,
    phase: 4.5,
    frameHex: 0xc8a496,
  },
];

const BORIS_VIAN_CUTOUTS: readonly PageCutoutSpec[] = [
  {
    id: 'ransom-kak',
    side: 'left',
    cx: 0.22,
    cy: 0.058,
    widthFrac: 0.28,
    heightFrac: 0.078,
    baseLift: 0.095,
    tiltAmplitude: 0.065,
    phase: 0.2,
    frameHex: 0xf4c44e,
  },
  {
    id: 'ransom-boris',
    side: 'left',
    cx: 0.39,
    cy: 0.15,
    widthFrac: 0.42,
    heightFrac: 0.092,
    baseLift: 0.115,
    tiltAmplitude: 0.06,
    phase: 1.1,
    frameHex: 0xe86c52,
  },
  {
    id: 'ransom-vian',
    side: 'left',
    cx: 0.43,
    cy: 0.276,
    widthFrac: 0.34,
    heightFrac: 0.088,
    baseLift: 0.088,
    tiltAmplitude: 0.06,
    phase: 2.0,
    frameHex: 0x52b6f5,
  },
  {
    id: 'purple-silhouette',
    side: 'left',
    cx: 0.76,
    cy: 0.54,
    widthFrac: 0.38,
    heightFrac: 0.32,
    baseLift: 0.098,
    tiltAmplitude: 0.055,
    phase: 2.9,
    frameHex: 0x7c4dff,
  },
  {
    id: 'lyrics-left-lights',
    side: 'left',
    cx: 0.44,
    cy: 0.74,
    widthFrac: 0.46,
    heightFrac: 0.2,
    baseLift: 0.065,
    tiltAmplitude: 0.045,
    phase: 3.8,
    frameHex: 0xe4cda3,
  },
  {
    id: 'vian-trumpeter',
    side: 'right',
    cx: 0.72,
    cy: 0.26,
    widthFrac: 0.46,
    heightFrac: 0.36,
    baseLift: 0.088,
    tiltAmplitude: 0.042,
    phase: 0.7,
    frameHex: 0xe8e2d5,
  },
  {
    id: 'orange-starburst',
    side: 'right',
    cx: 0.33,
    cy: 0.25,
    widthFrac: 0.18,
    heightFrac: 0.135,
    baseLift: 0.125,
    tiltAmplitude: 0.075,
    phase: 1.9,
    frameHex: 0xf79432,
  },
  {
    id: 'lyrics-fifth-ocean',
    side: 'right',
    cx: 0.58,
    cy: 0.73,
    widthFrac: 0.42,
    heightFrac: 0.22,
    baseLift: 0.072,
    tiltAmplitude: 0.048,
    phase: 4.3,
    frameHex: 0xe4cda3,
  },
];

const YOU_AND_I_CUTOUTS: readonly PageCutoutSpec[] = [
  {
    id: 'polaroid-blood-moon',
    side: 'left',
    cx: 0.44,
    cy: 0.15,
    widthFrac: 0.26,
    heightFrac: 0.185,
    baseLift: 0.105,
    tiltAmplitude: 0.06,
    phase: 0.3,
    frameHex: 0xf4f0ea,
  },
  {
    id: 'submerged-gaze',
    side: 'left',
    cx: 0.5,
    cy: 0.37,
    widthFrac: 0.27,
    heightFrac: 0.125,
    baseLift: 0.078,
    tiltAmplitude: 0.05,
    phase: 1.4,
    frameHex: 0xd9bda3,
  },
  {
    id: 'star-trail-square',
    side: 'left',
    cx: 0.3,
    cy: 0.6,
    widthFrac: 0.24,
    heightFrac: 0.165,
    baseLift: 0.092,
    tiltAmplitude: 0.055,
    phase: 2.5,
    frameHex: 0x9bb2e8,
  },
  {
    id: 'starry-dawn-strips',
    side: 'left',
    cx: 0.67,
    cy: 0.68,
    widthFrac: 0.4,
    heightFrac: 0.3,
    baseLift: 0.064,
    tiltAmplitude: 0.042,
    phase: 3.6,
    frameHex: 0xdccfb8,
  },
  {
    id: 'gothic-cliff-tower',
    side: 'right',
    cx: 0.35,
    cy: 0.73,
    widthFrac: 0.35,
    heightFrac: 0.43,
    baseLift: 0.112,
    tiltAmplitude: 0.04,
    phase: 0.9,
    frameHex: 0xc298a8,
  },
  {
    id: 'raven-skull',
    side: 'right',
    cx: 0.64,
    cy: 0.31,
    widthFrac: 0.25,
    heightFrac: 0.115,
    baseLift: 0.118,
    tiltAmplitude: 0.068,
    phase: 2.1,
    frameHex: 0xd94848,
  },
  {
    id: 'candle-hands-vortex',
    side: 'right',
    cx: 0.54,
    cy: 0.22,
    widthFrac: 0.34,
    heightFrac: 0.18,
    baseLift: 0.082,
    tiltAmplitude: 0.048,
    phase: 3.2,
    frameHex: 0x9f8bd6,
  },
  {
    id: 'mnogotochiya-strip',
    side: 'right',
    cx: 0.36,
    cy: 0.42,
    widthFrac: 0.33,
    heightFrac: 0.08,
    baseLift: 0.074,
    tiltAmplitude: 0.052,
    phase: 4.4,
    frameHex: 0xe6dcc8,
  },
];

const PRELUDE_CUTOUTS: readonly PageCutoutSpec[] = [
  {
    id: 'index-card-top',
    side: 'right',
    cx: 0.5,
    cy: 0.34,
    widthFrac: 0.68,
    heightFrac: 0.22,
    baseLift: 0.06,
    tiltAmplitude: 0.03,
    phase: 0.5,
    frameHex: 0xe8d5b0,
  },
  {
    id: 'index-card-bottom',
    side: 'right',
    cx: 0.5,
    cy: 0.68,
    widthFrac: 0.68,
    heightFrac: 0.22,
    baseLift: 0.072,
    tiltAmplitude: 0.03,
    phase: 2.1,
    frameHex: 0xe8d5b0,
  },
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Computes the 4-vertex UV array (length 8) for a PlaneGeometry rotated -PI/2 around X
 * so that it samples the exact normalized rectangle [cx - w/2 .. cx + w/2, cy - h/2 .. cy + h/2]
 * from the upright page CanvasTexture.
 */
export function computeCutoutPlaneUvs(
  cx: number,
  cy: number,
  widthFrac: number,
  heightFrac: number,
): [number, number, number, number, number, number, number, number] {
  const u0 = Math.max(0.005, Math.min(0.995, cx - widthFrac * 0.5));
  const u1 = Math.max(0.005, Math.min(0.995, cx + widthFrac * 0.5));
  const vTop = Math.max(0.005, Math.min(0.995, 1 - (cy - heightFrac * 0.5)));
  const vBot = Math.max(0.005, Math.min(0.995, 1 - (cy + heightFrac * 0.5)));
  // PlaneGeometry vertex order: (top-left, top-right, bottom-left, bottom-right)
  return [u0, vTop, u1, vTop, u0, vBot, u1, vBot];
}

/**
 * Resolves the musical & visual living-page profile for any book spread.
 * Decodes embedded Spotify Code stickers mathematically via Gray/Viterbi/CRC-8
 * to guarantee 1:1 track fidelity with the printed barcodes.
 */
export function resolveLivingSpreadProfile(
  spreadIndex: number,
  totalLeaves: number,
  cinemaVariant: CinemaTrackVariant = 0,
): LivingSpreadProfile | null {
  if (spreadIndex <= 0 || spreadIndex >= totalLeaves) {
    return null;
  }

  if (spreadIndex === 2) {
    const tr =
      cinemaVariant === 1
        ? VERIFIED_DIARY_SPOTIFY_TRACKS.cinemaRomance
        : VERIFIED_DIARY_SPOTIFY_TRACKS.cinemaSky;
    const formattedTitle =
      cinemaVariant === 1
        ? 'Алиса Фрейндлих — «У природы нет плохой погоды»'
        : 'Вадим Самойлов — «Позови меня, небо»';
    return {
      spreadIndex,
      themeId: 'cinema',
      trackTitle: formattedTitle,
      trackSubtitle:
        cinemaVariant === 1
          ? 'Из к/ф «Служебный роман» · Нажмите на пластинку для смены'
          : 'Саундтрек «Мне не больно» · Нажмите на пластинку для смены',
      hasSpotifyCode: false,
      spotifyTrackId: tr.trackId,
      spotifyUri: tr.spotifyUri,
      spotifyEmbedUrl: tr.embedUrl,
      audioStreamUrl: tr.audioStreamUrl,
      cinemaVariant,
      bpm: tr.bpm,
      warmGlowHex: cinemaVariant === 1 ? 0xe8a864 : 0xf4b660,
      secondaryGlowHex: cinemaVariant === 1 ? 0x7cb8e8 : 0xe67e52,
      cutouts: CINEMA_CUTOUTS,
    };
  }

  if (spreadIndex === 3) {
    const { decoded, track } = WEREWOLF_DECODED;
    const verified = track ?? VERIFIED_DIARY_SPOTIFY_TRACKS.werewolf;
    return {
      spreadIndex,
      themeId: 'werewolf-spotify',
      trackTitle: `${verified.artist} — «${verified.title}»`,
      trackSubtitle: `Spotify Code · ${verified.album} (${verified.releaseYear})`,
      hasSpotifyCode: true,
      spotifyTrackId: verified.trackId,
      spotifyUri: verified.spotifyUri,
      spotifyEmbedUrl: verified.embedUrl,
      audioStreamUrl: verified.audioStreamUrl,
      spotifyCode: {
        side: 'left',
        centerCx: 0.43,
        centerCy: 0.474,
        widthFrac: 0.562,
        heightFrac: 0.088,
        tiltRad: 0.056,
        accentHex: 0x2ee578,
        plateHex: 0xf5b841,
        octalBars: WEREWOLF_SPOTIFY_OCTAL_BARS,
        barWeights: WEREWOLF_SPOTIFY_BARS,
        decodedMediaReference: decoded.mediaReference ?? '14083755766',
        spotifyUri: verified.spotifyUri,
      },
      bpm: verified.bpm,
      warmGlowHex: 0xf0ab42,
      secondaryGlowHex: 0x2ee578,
      cutouts: WEREWOLF_CUTOUTS,
    };
  }

  if (spreadIndex === 4) {
    const { decoded, track } = BORIS_VIAN_DECODED;
    const verified = track ?? VERIFIED_DIARY_SPOTIFY_TRACKS.borisVian;
    return {
      spreadIndex,
      themeId: 'boris-vian-spotify',
      trackTitle: `${verified.artist} — «${verified.title}»`,
      trackSubtitle: `Spotify Code · ${verified.album}`,
      hasSpotifyCode: true,
      spotifyTrackId: verified.trackId,
      spotifyUri: verified.spotifyUri,
      spotifyEmbedUrl: verified.embedUrl,
      audioStreamUrl: verified.audioStreamUrl,
      spotifyCode: {
        side: 'left',
        centerCx: 0.214,
        centerCy: 0.384,
        widthFrac: 0.324,
        heightFrac: 0.056,
        tiltRad: 0.072,
        accentHex: 0x38bdf8,
        plateHex: 0xfbbf24,
        octalBars: BORIS_VIAN_SPOTIFY_OCTAL_BARS,
        barWeights: BORIS_VIAN_SPOTIFY_BARS,
        decodedMediaReference: decoded.mediaReference ?? '45722852629',
        spotifyUri: verified.spotifyUri,
      },
      bpm: verified.bpm,
      warmGlowHex: 0x4ad4ff,
      secondaryGlowHex: 0xf7c948,
      cutouts: BORIS_VIAN_CUTOUTS,
    };
  }

  if (spreadIndex === 5) {
    const tr = VERIFIED_DIARY_SPOTIFY_TRACKS.youAndI;
    return {
      spreadIndex,
      themeId: 'you-and-i',
      trackTitle: 'Нечётный воин (Шклярский, Полева) — «Ты и я»',
      trackSubtitle: `Музыкальная тема разворота · ${tr.album}`,
      hasSpotifyCode: false,
      spotifyTrackId: tr.trackId,
      spotifyUri: tr.spotifyUri,
      spotifyEmbedUrl: tr.embedUrl,
      audioStreamUrl: tr.audioStreamUrl,
      bpm: tr.bpm,
      warmGlowHex: 0xe84855,
      secondaryGlowHex: 0xf2c66d,
      cutouts: YOU_AND_I_CUTOUTS,
    };
  }

  return {
    spreadIndex,
    themeId: 'prelude',
    trackTitle: 'Прелюдия дневника — «Бумажные сны»',
    trackSubtitle: 'Камерная тема артбука',
    hasSpotifyCode: false,
    bpm: 84,
    warmGlowHex: 0xecc478,
    secondaryGlowHex: 0xb993d6,
    cutouts: PRELUDE_CUTOUTS,
  };
}

/**
 * Converts a local (lx, lz) offset in world meters on a tilted Spotify Code sticker
 * into normalized 2D page-canvas coordinates (cx, cy in [0..1]^2).
 */
export function mapStickerLocalToPageUv(
  sc: Pick<SpotifyCodeLayout, 'centerCx' | 'centerCy' | 'tiltRad'>,
  localX: number,
  localZ: number,
): { cx: number; cy: number } {
  const cosT = Math.cos(sc.tiltRad);
  const sinT = Math.sin(sc.tiltRad);
  const dx = localX * cosT - localZ * sinT;
  const dz = localX * sinT + localZ * cosT;
  return {
    cx: Math.max(0, Math.min(1, sc.centerCx + dx / BOOK_DIMENSIONS.pageWidth)),
    cy: Math.max(0, Math.min(1, sc.centerCy + dz / BOOK_DIMENSIONS.pageHeight)),
  };
}

/**
 * Maps normalized 2D page-canvas coordinates (cx, cy in [0..1]^2, top-left origin)
 * onto the exact 3D curved surface of the resting or hover-lifted left/right leaf in bookRoot space.
 */
export function mapPageCanvasUvToBookSurface(
  side: 'left' | 'right',
  cx: number,
  cy: number,
  leafIndex: number,
  totalLeaves: number,
  openFactor: number = 1,
  leafTurnOverride?: number,
  leafHoverLift: number = 0,
): CurlPoint {
  const clampedCx = Math.max(0, Math.min(1, cx));
  const clampedCy = Math.max(0, Math.min(1, cy));
  const u = side === 'left' ? 1 - clampedCx : clampedCx;
  const v = 1 - clampedCy;
  const turn = leafTurnOverride ?? (side === 'left' ? 1 : 0);

  const isCover = leafIndex <= 0 || leafIndex >= totalLeaves - 1;
  const effectiveWidth = isCover
    ? BOOK_DIMENSIONS.pageWidth
    : BOOK_DIMENSIONS.pageWidth + computeLeafForeEdgeTrim(leafIndex);

  const pt = evaluatePageCurlVertex(
    u,
    v,
    turn,
    effectiveWidth,
    BOOK_DIMENSIONS.pageHeight,
    isCover,
    leafHoverLift,
    openFactor,
  );
  const stackY = computeLeafStackY(leafIndex, turn, totalLeaves);

  const upSign = !isCover && turn > 0.5 ? -1 : 1;
  const nx = pt.nx * upSign;
  const ny = pt.ny * upSign;
  const nz = pt.nz * upSign;
  const surfaceOffset = isCover
    ? BOOK_DIMENSIONS.coverThickness * 0.5 + 0.003
    : BOOK_DIMENSIONS.paperHalfThickness + 0.002;

  return {
    x: pt.x + nx * surfaceOffset,
    y: stackY + pt.y + ny * surfaceOffset,
    z: pt.z + nz * surfaceOffset,
    nx,
    ny,
    nz,
  };
}

/**
 * Smoothly damps the 3D living-page presence factor [0..1] so floating elements and
 * Spotify holograms tuck cleanly flat during page turns or cover closing and bloom smoothly at rest.
 */
export function evaluateLivingPresence(
  isPageAlive: boolean,
  currentPresence: number,
  openFactor: number,
  activeLeavesSettled: boolean,
  dt: number,
): number {
  const canShow = isPageAlive && openFactor > 0.72 && activeLeavesSettled;
  const target = canShow ? 1 : 0;
  const lambda = target > currentPresence ? 8.2 : 12.5;
  const alpha = 1 - Math.exp(-lambda * Math.max(0, Math.min(0.48, dt)));
  const next = currentPresence + (target - currentPresence) * alpha;
  if (Math.abs(next - target) < 0.001) return target;
  return Math.max(0, Math.min(1, next));
}

/**
 * Evaluates normalized 3D height multipliers [0.10 .. 1.95] for all 23 Spotify barcode bars,
 * blending the printed barcode's exact decoded octal proportions, real-time Web Audio FFT bands
 * (when streaming the real song), a sweeping laser scan wave, and tempo envelope.
 */
export function evaluateSpotifyBarHeights(
  barWeights: readonly number[],
  elapsedSec: number,
  bpm: number,
  scanProgress: number,
  audioEnergy: number,
  fftBands23?: ArrayLike<number>,
): number[] {
  const count = barWeights.length;
  const beatHz = Math.max(0.5, bpm / 60);
  const phaseBase = elapsedSec * beatHz * Math.PI * 2;
  const clampedEnergy = Math.max(0, Math.min(1.4, audioEnergy));
  const scanActive = scanProgress > 0.001 && scanProgress < 0.999;
  const hasLiveFft = Boolean(fftBands23 && fftBands23.length >= count);

  const result = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) : 0.5;
    const baseW = barWeights[i];

    const waveLow = 0.5 + 0.5 * Math.sin(phaseBase - u * 3.6);
    const waveMid = 0.5 + 0.5 * Math.sin(phaseBase * 2.0 + i * 0.85);
    const waveHigh = 0.5 + 0.5 * Math.cos(phaseBase * 1.5 - i * 1.35);
    const synthSpectral =
      0.32 +
      (waveLow * 0.42 + waveMid * 0.36 + waveHigh * 0.22) * (0.5 + clampedEnergy * 0.62);

    let spectral = synthSpectral;
    if (hasLiveFft && fftBands23) {
      const fftVal = Math.max(0, Math.min(1.35, fftBands23[i] ?? 0));
      // Blend live recorded audio FFT directly with subtle rhythmic breathing so quiet vocal intros stay alive
      spectral = synthSpectral * 0.28 + (0.28 + fftVal * 1.28) * 0.72;
    }

    let scanBoost = 0;
    let wakeGate = 1;
    if (scanActive) {
      const dist = u - scanProgress;
      scanBoost = Math.exp(-(dist * dist) / 0.012) * 0.75;
      wakeGate = dist > 0.06 ? 0.2 : 1.0;
    }

    const h = (0.14 + baseW * spectral * 1.18) * wakeGate + scanBoost;
    result[i] = Math.max(0.1, Math.min(1.95, h));
  }
  return result;
}

interface ChordBarSpec {
  bassMidi: number;
  chordMidis: [number, number, number];
  melodyMidis: [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ];
}

// Offline chamber accompaniment / fallback arrangements for all 5 themes
const THEME_PROGRESSIONS: Record<LivingPageThemeId, { bpm: number; bars: ChordBarSpec[] }> = {
  'werewolf-spotify': {
    bpm: 108,
    bars: [
      { bassMidi: 45, chordMidis: [57, 60, 64], melodyMidis: [69, null, 72, 71, 69, null, 64, null] },
      { bassMidi: 44, chordMidis: [56, 60, 64], melodyMidis: [68, null, 71, 69, 68, null, 64, null] },
      { bassMidi: 40, chordMidis: [56, 59, 64], melodyMidis: [68, 71, 74, null, 72, 71, 69, null] },
      { bassMidi: 41, chordMidis: [57, 60, 65], melodyMidis: [69, null, 65, null, 64, null, null, null] },
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [71, null, 74, 73, 71, null, 66, null] },
      { bassMidi: 42, chordMidis: [58, 61, 66], melodyMidis: [70, null, 73, 70, 66, null, null, null] },
      { bassMidi: 39, chordMidis: [58, 63, 66], melodyMidis: [75, null, 73, 70, 73, null, 70, null] },
      { bassMidi: 41, chordMidis: [57, 60, 65], melodyMidis: [69, null, 68, null, 64, null, null, null] },
    ],
  },
  'boris-vian-spotify': {
    bpm: 116,
    bars: [
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [71, 71, 74, 71, 67, null, 64, null] },
      { bassMidi: 43, chordMidis: [55, 59, 62], melodyMidis: [74, null, 76, 74, 71, null, 67, null] },
      { bassMidi: 50, chordMidis: [57, 62, 66], melodyMidis: [74, 76, 78, null, 74, null, 69, null] },
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [74, null, 71, 69, 71, null, null, null] },
      { bassMidi: 48, chordMidis: [60, 64, 67], melodyMidis: [76, null, 79, 76, 74, null, 72, null] },
      { bassMidi: 43, chordMidis: [59, 62, 67], melodyMidis: [74, null, 71, null, 67, 71, 74, null] },
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [76, null, 74, 71, 67, null, 64, null] },
      { bassMidi: 45, chordMidis: [57, 61, 64], melodyMidis: [73, null, 74, 73, 69, null, null, null] },
    ],
  },
  cinema: {
    bpm: 92,
    bars: [
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [74, null, 73, 71, 66, null, 71, null] },
      { bassMidi: 42, chordMidis: [58, 61, 66], melodyMidis: [70, null, 71, 70, 66, null, null, null] },
      { bassMidi: 47, chordMidis: [57, 63, 66], melodyMidis: [71, null, 75, 74, 71, null, 69, null] },
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [67, null, 71, null, 64, null, null, null] },
      { bassMidi: 40, chordMidis: [55, 59, 61], melodyMidis: [67, null, 69, 67, 66, null, 64, null] },
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [66, null, 71, null, 74, null, 71, null] },
      { bassMidi: 43, chordMidis: [55, 59, 62], melodyMidis: [74, null, 71, 69, 67, null, 64, null] },
      { bassMidi: 42, chordMidis: [58, 61, 66], melodyMidis: [66, null, 70, null, 66, null, null, null] },
    ],
  },
  'you-and-i': {
    bpm: 86,
    bars: [
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [74, null, 71, null, 69, 71, 66, null] },
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [67, null, 71, null, 64, null, 67, null] },
      { bassMidi: 47, chordMidis: [57, 62, 66], melodyMidis: [74, null, 76, 74, 71, null, 69, null] },
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [71, null, 67, null, 64, null, null, null] },
      { bassMidi: 47, chordMidis: [59, 62, 66], melodyMidis: [66, null, 69, null, 71, null, 66, null] },
      { bassMidi: 45, chordMidis: [57, 61, 66], melodyMidis: [69, null, 66, null, 61, null, null, null] },
      { bassMidi: 40, chordMidis: [55, 59, 64], melodyMidis: [64, null, 67, 71, 67, null, 64, null] },
      { bassMidi: 42, chordMidis: [58, 61, 66], melodyMidis: [70, null, 66, null, 61, null, null, null] },
    ],
  },
  prelude: {
    bpm: 84,
    bars: [
      { bassMidi: 41, chordMidis: [57, 60, 64], melodyMidis: [72, null, 69, null, 76, null, 72, null] },
      { bassMidi: 50, chordMidis: [57, 62, 64], melodyMidis: [74, null, 69, null, 65, null, null, null] },
      { bassMidi: 46, chordMidis: [58, 62, 65], melodyMidis: [72, null, 69, 65, 62, null, 69, null] },
      { bassMidi: 48, chordMidis: [58, 60, 65], melodyMidis: [67, null, 69, null, 64, null, null, null] },
    ],
  },
};

const ARP_PATTERN_8 = [0, 1, 2, 1, 0, 2, 1, 2] as const;

export function evaluateThemeStepNotes(
  themeId: LivingPageThemeId,
  stepIndex: number,
): ThemeStepNoteEvent {
  const prog = THEME_PROGRESSIONS[themeId];
  const eighthSec = 60 / prog.bpm / 2;
  const totalBars = prog.bars.length;
  const safeStep = ((Math.floor(stepIndex) % (totalBars * 8)) + totalBars * 8) % (totalBars * 8);
  const barIdx = Math.floor(safeStep / 8);
  const subStep = safeStep % 8;
  const bar = prog.bars[barIdx];

  const isDownbeat = subStep === 0;
  const isHalfBeat = subStep === 4;
  const bassMidi = isDownbeat ? bar.bassMidi : isHalfBeat ? bar.bassMidi + 12 : null;
  const arpNoteMidi = bar.chordMidis[ARP_PATTERN_8[subStep]];
  const arpHz = isDownbeat
    ? [midiToHz(bar.chordMidis[0]), midiToHz(bar.chordMidis[2])]
    : [midiToHz(arpNoteMidi)];

  const leadMidi = bar.melodyMidis[subStep];
  let sustainSteps = 1;
  if (leadMidi !== null) {
    for (let k = subStep + 1; k < 8; k++) {
      if (bar.melodyMidis[k] === null) sustainSteps++;
      else break;
    }
  }

  const accent = isDownbeat ? 1.0 : subStep % 2 === 0 ? 0.76 : 0.54;

  return {
    stepDurationSec: eighthSec,
    bassHz: bassMidi !== null ? midiToHz(bassMidi) : null,
    bassDurationSec: eighthSec * (isDownbeat ? 3.8 : 2.6),
    arpHz,
    leadHz: leadMidi !== null ? midiToHz(leadMidi) : null,
    leadDurationSec: eighthSec * Math.min(4, sustainSteps) * 0.94,
    leadGain: leadMidi !== null ? 0.85 * (0.8 + 0.2 * accent) : 0,
    accent,
  };
}
