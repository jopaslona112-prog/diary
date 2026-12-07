export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface StickBugLegSpec {
  id: 'front-left' | 'front-right' | 'mid-left' | 'mid-right' | 'rear-left' | 'rear-right';
  /** Hip attachment point in bug body local space (X=forward/back toward viewer, Y=up, Z=left/right along perch) */
  hipLocal: Vec3;
  /** Planted foot anchor in perch local space (resting cleanly on top bonsai twig) */
  footAnchor: Vec3;
  femurLen: number;
  tibiaLen: number;
  kneePole: Vec3;
}

export interface StickBugDancePose {
  bodyOffset: Vec3;
  bodyRoll: number;
  bodyPitch: number;
  bodyYaw: number;
  antennaWave: number;
  beatPhase: number;
}

export interface StickBugLegIKResult {
  hip: Vec3;
  knee: Vec3;
  foot: Vec3;
}

export type StickBugBonsaiSpecies =
  | 'bonsai-pine'
  | 'bonsai-sakura'
  | 'bonsai-maple'
  | 'bonsai-ficus';

export interface StickBugCamouflagePalette {
  species: StickBugBonsaiSpecies;
  /** Primary chitin cuticle color harmonizing with bonsai foliage/twigs */
  bodyHex: string;
  /** Dorsal keel / lighter mottle highlight */
  dorsalHex: string;
  /** Ventral / leg segment cuticle tone */
  limbHex: string;
  /** Articulation joints, coxae, knees, and subtle segmental rings */
  jointHex: string;
  /** Very subtle organic translucency fill so slender limbs stay legible in warm lamp shadows */
  emissiveHex: string;
  /** Compound eye glossy chitin */
  eyeHex: string;
  /** Matching bonsai apex perch twig bark color */
  twigHex: string;
}

export const STICK_BUG_BONSAI_PALETTES: Readonly<
  Record<StickBugBonsaiSpecies, StickBugCamouflagePalette>
> = {
  'bonsai-pine': {
    species: 'bonsai-pine',
    bodyHex: '#4f6d42',
    dorsalHex: '#73915a',
    limbHex: '#5c7a49',
    jointHex: '#37482d',
    emissiveHex: '#1c2b15',
    eyeHex: '#181610',
    twigHex: '#4d3726',
  },
  'bonsai-sakura': {
    species: 'bonsai-sakura',
    bodyHex: '#c07c8c',
    dorsalHex: '#e4b7c2',
    limbHex: '#ac6778',
    jointHex: '#663a45',
    emissiveHex: '#3b1f27',
    eyeHex: '#1d1216',
    twigHex: '#523935',
  },
  'bonsai-maple': {
    species: 'bonsai-maple',
    bodyHex: '#a84e30',
    dorsalHex: '#d48448',
    limbHex: '#98472b',
    jointHex: '#5e2919',
    emissiveHex: '#36160b',
    eyeHex: '#1b110c',
    twigHex: '#4a3126',
  },
  'bonsai-ficus': {
    species: 'bonsai-ficus',
    bodyHex: '#457640',
    dorsalHex: '#74a15d',
    limbHex: '#52854b',
    jointHex: '#324a2c',
    emissiveHex: '#182b15',
    eyeHex: '#141911',
    twigHex: '#5a432f',
  },
};

export function getStickBugPaletteForBonsai(
  species: string | null | undefined,
): StickBugCamouflagePalette {
  if (
    species === 'bonsai-pine' ||
    species === 'bonsai-sakura' ||
    species === 'bonsai-maple' ||
    species === 'bonsai-ficus'
  ) {
    return STICK_BUG_BONSAI_PALETTES[species];
  }
  return STICK_BUG_BONSAI_PALETTES['bonsai-pine'];
}

/**
 * Iconic "Get Stick Bugged" six-legged proportions oriented along local Z
 * (head toward -Z / right-profile or +Z / left-profile, facing the garden camera from +X).
 * Front legs reach noticeably far forward just like the meme silhouette.
 */
export const STICK_BUG_LEGS: readonly StickBugLegSpec[] = [
  // Front long reaching pair (toward +Z, screen-left head like the meme GIF!)
  {
    id: 'front-left',
    hipLocal: { x: 0.008, y: 0.012, z: 0.042 },
    footAnchor: { x: 0.022, y: 0.0, z: 0.118 },
    femurLen: 0.068,
    tibiaLen: 0.088,
    kneePole: { x: 0.25, y: 1.0, z: 0.2 },
  },
  {
    id: 'front-right',
    hipLocal: { x: -0.008, y: 0.012, z: 0.042 },
    footAnchor: { x: -0.022, y: 0.0, z: 0.112 },
    femurLen: 0.068,
    tibiaLen: 0.088,
    kneePole: { x: -0.25, y: 1.0, z: 0.2 },
  },
  // Middle symmetrical pair
  {
    id: 'mid-left',
    hipLocal: { x: 0.009, y: 0.004, z: 0.006 },
    footAnchor: { x: 0.028, y: 0.0, z: 0.032 },
    femurLen: 0.056,
    tibiaLen: 0.072,
    kneePole: { x: 0.4, y: 1.0, z: 0.05 },
  },
  {
    id: 'mid-right',
    hipLocal: { x: -0.009, y: 0.004, z: 0.006 },
    footAnchor: { x: -0.028, y: 0.0, z: 0.028 },
    femurLen: 0.056,
    tibiaLen: 0.072,
    kneePole: { x: -0.4, y: 1.0, z: 0.05 },
  },
  // Rear supporting pair near tail (-Z)
  {
    id: 'rear-left',
    hipLocal: { x: 0.008, y: -0.004, z: -0.042 },
    footAnchor: { x: 0.024, y: 0.0, z: -0.068 },
    femurLen: 0.052,
    tibiaLen: 0.066,
    kneePole: { x: 0.35, y: 1.0, z: -0.15 },
  },
  {
    id: 'rear-right',
    hipLocal: { x: -0.008, y: -0.004, z: -0.042 },
    footAnchor: { x: -0.024, y: 0.0, z: -0.064 },
    femurLen: 0.052,
    tibiaLen: 0.066,
    kneePole: { x: -0.35, y: 1.0, z: -0.15 },
  },
] as const;

export const STICK_BUG_BASE_HEIGHT = 0.076;

/**
 * Evaluates the iconic rhythmic "Get Stick Bugged" meme dance groove:
 * energetic side-to-side sway paired with double-time bouncy vertical dips
 * while all six feet remain firmly planted on the bonsai apex perch.
 */
export function evaluateStickBugDancePose(
  elapsedSec: number,
  excitementBoost: number = 0,
): StickBugDancePose {
  const clampedBoost = Math.max(0, Math.min(1, excitementBoost));
  const freqHz = 2.05 + clampedBoost * 0.65;
  const omega = elapsedSec * Math.PI * 2 * freqHz;
  const amp = 1 + clampedBoost * 0.42;

  // Classic crisp side-to-side sway along lateral/perch axis + double-time bounce
  const swayZ = Math.sin(omega) * 0.019 * amp;
  const swayX = Math.sin(omega + 0.45) * 0.011 * amp;
  // Double-time vertical dip peaking cleanly at the center of each sway pass
  const bounce = -Math.abs(Math.sin(omega)) * 0.018 * amp + Math.cos(omega * 2) * 0.006 * amp;

  return {
    bodyOffset: {
      x: swayX,
      y: STICK_BUG_BASE_HEIGHT + bounce,
      z: swayZ,
    },
    bodyRoll: Math.sin(omega) * 0.14 * amp,
    bodyPitch: 0.16 + Math.cos(omega * 2) * 0.08 * amp,
    bodyYaw: Math.sin(omega * 0.5) * 0.09 * amp,
    antennaWave: Math.sin(omega * 2 + 0.6) * 0.22 * amp,
    beatPhase: (elapsedSec * freqHz) % 1,
  };
}

/**
 * Analytical 2-bone 3D Inverse Kinematics solver keeping each leg's foot firmly locked
 * on the bonsai perch while bending the elevated insect knee naturally above the body.
 */
export function solveStickBugLegIK(
  hip: Vec3,
  foot: Vec3,
  femurLen: number,
  tibiaLen: number,
  kneePole: Vec3,
): StickBugLegIKResult {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  const dz = foot.z - hip.z;
  const rawDist = Math.hypot(dx, dy, dz);
  const minDist = Math.max(0.005, Math.abs(femurLen - tibiaLen) + 0.004);
  const maxDist = Math.max(minDist + 0.002, femurLen + tibiaLen - 0.003);
  const d = Math.max(minDist, Math.min(maxDist, rawDist));

  const dirX = rawDist > 1e-6 ? dx / rawDist : 0;
  const dirY = rawDist > 1e-6 ? dy / rawDist : -1;
  const dirZ = rawDist > 1e-6 ? dz / rawDist : 0;

  // Law of cosines for distance along hip->foot axis and perpendicular knee lift
  const along = (femurLen * femurLen - tibiaLen * tibiaLen + d * d) / (2 * d);
  const liftSq = Math.max(0, femurLen * femurLen - along * along);
  const lift = Math.sqrt(liftSq);

  // Project kneePole orthogonal to hip->foot direction so knee arches cleanly upward/outward
  const poleDot = kneePole.x * dirX + kneePole.y * dirY + kneePole.z * dirZ;
  let px = kneePole.x - poleDot * dirX;
  let py = kneePole.y - poleDot * dirY;
  let pz = kneePole.z - poleDot * dirZ;
  const pLen = Math.hypot(px, py, pz);
  if (pLen > 1e-6) {
    px /= pLen;
    py /= pLen;
    pz /= pLen;
  } else {
    px = 0;
    py = 1;
    pz = 0;
  }

  return {
    hip: { ...hip },
    knee: {
      x: hip.x + dirX * along + px * lift,
      y: hip.y + dirY * along + py * lift,
      z: hip.z + dirZ * along + pz * lift,
    },
    foot: { ...foot },
  };
}
