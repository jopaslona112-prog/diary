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

export type StickBugPetReactionKind = 'freeze' | 'head-turn' | 'happy-wiggle' | 'shy-crouch';

export const STICK_BUG_PET_REACTIONS: readonly StickBugPetReactionKind[] = [
  'freeze',
  'head-turn',
  'happy-wiggle',
  'shy-crouch',
] as const;

export interface StickBugPetReactionMeta {
  kind: StickBugPetReactionKind;
  durationSec: number;
  labelRu: string;
  moteColorHex: string;
}

export const STICK_BUG_PET_REACTION_META: Readonly<
  Record<StickBugPetReactionKind, StickBugPetReactionMeta>
> = {
  freeze: {
    kind: 'freeze',
    durationSec: 2.35,
    labelRu: 'Палочник замер, притворившись веточкой',
    moteColorHex: '#cfe0b8',
  },
  'head-turn': {
    kind: 'head-turn',
    durationSec: 2.45,
    labelRu: 'Палочник с интересом повернул голову',
    moteColorHex: '#f4d98c',
  },
  'happy-wiggle': {
    kind: 'happy-wiggle',
    durationSec: 2.65,
    labelRu: 'Палочник радостно закачался',
    moteColorHex: '#f6c370',
  },
  'shy-crouch': {
    kind: 'shy-crouch',
    durationSec: 2.3,
    labelRu: 'Палочник прижался и сладко потянулся',
    moteColorHex: '#f0b8c4',
  },
};

export interface StickBugPetPose extends StickBugDancePose {
  headYaw: number;
  headPitch: number;
  headRoll: number;
  antennaLeftX: number;
  antennaLeftY: number;
  antennaRightX: number;
  antennaRightY: number;
  danceWeight: number;
  strokeSquash: number;
}

export interface StickBugPetState {
  activeReaction: StickBugPetReactionKind | null;
  reactionElapsed: number;
  reactionDuration: number;
  strokePulse: number;
  hovered: boolean;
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
 * Picks a random petting reaction while guaranteeing consecutive clicks/taps
 * never repeat the exact same reaction twice in a row.
 */
export function pickRandomStickBugReaction(
  lastReaction: StickBugPetReactionKind | null,
  rand: () => number = Math.random,
): StickBugPetReactionKind {
  const candidates = lastReaction
    ? STICK_BUG_PET_REACTIONS.filter((r) => r !== lastReaction)
    : STICK_BUG_PET_REACTIONS;
  const clamped = Math.max(0, Math.min(0.999999, rand()));
  return candidates[Math.floor(clamped * candidates.length)];
}

export function getStickBugPetReactionMeta(
  kind: StickBugPetReactionKind,
): StickBugPetReactionMeta {
  return STICK_BUG_PET_REACTION_META[kind];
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth envelope that ramps in quickly after a click/tap pet, holds expressively,
 * and eases cleanly back to 0 as the reaction completes.
 */
function reactionEnvelope(u: number, fadeIn: number = 0.14, fadeOut: number = 0.24): number {
  if (u <= 0 || u >= 1) return 0;
  return smoothstep(0, fadeIn, u) * (1 - smoothstep(1 - fadeOut, 1, u));
}

/**
 * Evaluates the full articulated stick bug pose combining the base rhythmic dance
 * with immediate tactile petting motion and random reaction choreography:
 * - 'freeze': crisp startle dip then rigid camouflaged stillness along the branch
 * - 'head-turn': slows dance, lifts forebody, and turns head inquisitively toward viewer
 * - 'happy-wiggle': cozy lean-in followed by energetic joyous sway and head bob
 * - 'shy-crouch': nestles low under the pet, then stretches tall with sweeping antennae
 */
export function evaluateStickBugPetPose(
  elapsedSec: number,
  state: StickBugPetState,
): StickBugPetPose {
  const { activeReaction, reactionElapsed, reactionDuration, strokePulse, hovered } = state;
  const u =
    activeReaction && reactionDuration > 0
      ? Math.max(0, Math.min(1, reactionElapsed / reactionDuration))
      : 0;
  const env = activeReaction ? reactionEnvelope(u, 0.13, 0.24) : 0;

  // Immediate tactile response to the user's touch/stroke (gentle springy dip & recovery)
  const clampedStroke = Math.max(0, Math.min(1, strokePulse));
  const strokeSquash = Math.sin(clampedStroke * Math.PI) * 0.013;

  const happyBoost = activeReaction === 'happy-wiggle' ? env : 0;
  const base = evaluateStickBugDancePose(elapsedSec, happyBoost);

  let danceWeight = 1;
  let offsetX = 0;
  let offsetY = -strokeSquash;
  let offsetZ = 0;
  let bodyRoll = 0;
  let bodyPitch = 0.16;
  let bodyYaw = 0;
  let headYaw = hovered ? 0.18 + Math.sin(elapsedSec * 2.4) * 0.05 : Math.sin(elapsedSec * 1.4) * 0.04;
  let headPitch = hovered ? -0.1 : 0;
  let headRoll = 0;

  const hoverAntBoost = hovered ? 0.14 : 0;
  let antennaLeftX = base.antennaWave * 0.85 - hoverAntBoost;
  let antennaLeftY = Math.sin(elapsedSec * 3.1) * 0.1;
  let antennaRightX = -base.antennaWave * 0.72 - hoverAntBoost;
  let antennaRightY = -Math.cos(elapsedSec * 2.7) * 0.1;

  if (activeReaction === 'freeze') {
    // Classic phasmid freeze (thanatosis): drops dance motion nearly to zero and flattens straight like a twig
    danceWeight = 1 - env * 0.96;
    const microTremor = u < 0.14 ? Math.sin(u * 90) * 0.002 * (1 - u / 0.14) : 0;
    offsetX += microTremor;
    offsetY += -0.014 * env;
    offsetZ += 0.004 * env;
    bodyPitch = 0.16 - 0.14 * env;
    bodyRoll = 0;
    bodyYaw = 0;
    // Head holds dead-still straight ahead, antennae tuck low and parallel like twig buds
    headYaw = headYaw * (1 - env);
    headPitch = 0.12 * env;
    headRoll = 0;
    antennaLeftX = antennaLeftX * (1 - env) + 0.34 * env;
    antennaLeftY = antennaLeftY * (1 - env) - 0.24 * env;
    antennaRightX = antennaRightX * (1 - env) + 0.34 * env;
    antennaRightY = antennaRightY * (1 - env) + 0.24 * env;
  } else if (activeReaction === 'head-turn') {
    // Curious look toward the viewer (+X side of perch): lifts forebody and tilts head inquisitively
    danceWeight = 1 - env * 0.74;
    const lookSweep = Math.sin(u * Math.PI * 1.6) * 0.12;
    offsetX += 0.008 * env;
    offsetY += 0.009 * env;
    offsetZ += 0.006 * env;
    bodyPitch = 0.16 - 0.16 * env;
    bodyYaw = 0.24 * env;
    bodyRoll = -0.08 * env;
    // Turn head decisively toward the garden camera (+X = positive Y rotation when facing +Z)
    headYaw = 0.98 * env + lookSweep * env;
    headPitch = -0.22 * env;
    headRoll = (0.26 + 0.12 * Math.sin(u * Math.PI * 2)) * env;
    // Expressive curious antenna flicks
    const probe = Math.sin(elapsedSec * 9.5) * 0.26 * env;
    antennaLeftX = -0.28 * env + probe;
    antennaLeftY = 0.28 * env + Math.cos(elapsedSec * 7.2) * 0.16 * env;
    antennaRightX = -0.14 * env - probe * 0.75;
    antennaRightY = 0.22 * env - Math.sin(elapsedSec * 6.4) * 0.14 * env;
  } else if (activeReaction === 'happy-wiggle') {
    // Joyful celebratory dance boost: energetic head bob & excited wide sway
    danceWeight = 1;
    const groove = Math.sin(elapsedSec * 15.5) * env;
    offsetY += 0.006 * env;
    headYaw = Math.sin(elapsedSec * 8.2) * 0.34 * env;
    headPitch = -0.16 * env + groove * 0.18;
    headRoll = Math.cos(elapsedSec * 8.2) * 0.22 * env;
    antennaLeftX = base.antennaWave * 1.25 - 0.22 * env;
    antennaLeftY = Math.sin(elapsedSec * 10.5) * 0.34 * env;
    antennaRightX = -base.antennaWave * 1.25 - 0.22 * env;
    antennaRightY = -Math.sin(elapsedSec * 10.5) * 0.34 * env;
  } else if (activeReaction === 'shy-crouch') {
    // Phase 1 (0..0.48): nestles snugly low under the user's gentle pet
    // Phase 2 (0.48..1.0): rises tall into a satisfied cat-like stretch & relaxed antenna sweep
    danceWeight = 1 - env * 0.86;
    const crouchPhase = smoothstep(0.0, 0.22, u) * (1 - smoothstep(0.38, 0.56, u));
    const stretchPhase = smoothstep(0.46, 0.68, u) * (1 - smoothstep(0.84, 1.0, u));
    offsetY += -0.022 * crouchPhase + 0.015 * stretchPhase;
    offsetZ += -0.009 * crouchPhase + 0.01 * stretchPhase;
    bodyPitch = 0.16 + 0.18 * crouchPhase - 0.22 * stretchPhase;
    bodyRoll = Math.sin(u * Math.PI * 2) * 0.08 * env;
    headYaw = 0.32 * crouchPhase - 0.12 * stretchPhase;
    headPitch = 0.24 * crouchPhase - 0.32 * stretchPhase;
    headRoll = -0.22 * crouchPhase + 0.14 * stretchPhase;
    antennaLeftX = 0.28 * crouchPhase - 0.42 * stretchPhase;
    antennaLeftY = -0.22 * crouchPhase + 0.36 * stretchPhase;
    antennaRightX = 0.28 * crouchPhase - 0.42 * stretchPhase;
    antennaRightY = 0.22 * crouchPhase - 0.36 * stretchPhase;
  }

  // Blend base rhythmic dance displacement with reaction target smoothly
  const finalX = base.bodyOffset.x * danceWeight + offsetX;
  const finalY =
    STICK_BUG_BASE_HEIGHT + (base.bodyOffset.y - STICK_BUG_BASE_HEIGHT) * danceWeight + offsetY;
  const finalZ = base.bodyOffset.z * danceWeight + offsetZ;

  return {
    bodyOffset: {
      x: finalX,
      y: Math.max(0.044, Math.min(0.104, finalY)),
      z: finalZ,
    },
    bodyRoll: base.bodyRoll * danceWeight + bodyRoll * (1 - danceWeight),
    bodyPitch: base.bodyPitch * danceWeight + bodyPitch * (1 - danceWeight),
    bodyYaw: base.bodyYaw * danceWeight + bodyYaw * (1 - danceWeight),
    antennaWave: base.antennaWave * danceWeight,
    beatPhase: base.beatPhase,
    headYaw,
    headPitch,
    headRoll,
    antennaLeftX,
    antennaLeftY,
    antennaRightX,
    antennaRightY,
    danceWeight,
    strokeSquash,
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
