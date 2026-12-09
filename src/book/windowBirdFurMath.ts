/**
 * Pure deterministic math & GLSL shader generation for realistic multi-shell volumetric
 * bird fur/downy plumage, imbricated 3D feather card placements, and anatomically
 * articulated avian legs (anisodactyl songbird & zygodactyl parrot feet gripping a perch).
 */

import type { WindowBirdSpeciesId } from './windowBirdMath';

export type AvianFootType = 'anisodactyl' | 'zygodactyl';

export interface FurShellSpeciesConfig {
  readonly shellCount: number;
  readonly furLength: number;
  readonly furScale: number;
  readonly combGravity: number;
  readonly rootAo: number;
  readonly tipLift: number;
  readonly rimStrength: number;
  readonly rimColorHex: number;
  readonly iridescenceStrength: number;
  readonly iridescencePrimaryHex: number;
  readonly iridescenceSecondaryHex: number;
  readonly tipPearlStrength: number;
  readonly tipPearlColorA: number;
  readonly tipPearlColorB: number;
  readonly tipVelvetStrength: number;
  readonly underbodyShadowStrength: number;
  readonly footType: AvianFootType;
}

export const BIRD_FUR_SHELL_COUNT = 14;

export const BIRD_FUR_SPECIES_CONFIG: Record<WindowBirdSpeciesId, FurShellSpeciesConfig> = {
  robin: {
    shellCount: BIRD_FUR_SHELL_COUNT,
    furLength: 0.0032, // Soft sleek European robin winter contour down rim
    furScale: 165.0,
    combGravity: 0.72,
    rootAo: 0.72,
    tipLift: 0.13,
    rimStrength: 0.24,
    rimColorHex: 0xffe4c2,
    iridescenceStrength: 0.24,
    iridescencePrimaryHex: 0xffc684, // Warm burnished copper-amber sheen
    iridescenceSecondaryHex: 0x95c2c6, // Delicate misty olive-slate shimmer
    tipPearlStrength: 0.28,
    tipPearlColorA: 0xfff0dc, // Warm rose-champagne mother-of-pearl tip glow
    tipPearlColorB: 0xd4ecee, // Pale frost-opal grazing shift
    tipVelvetStrength: 0.26,
    underbodyShadowStrength: 0.34,
    footType: 'anisodactyl',
  },
  budgie: {
    shellCount: BIRD_FUR_SHELL_COUNT,
    furLength: 0.0021, // Sleek tight silky parakeet plumage contour
    furScale: 195.0,
    combGravity: 0.78,
    rootAo: 0.75,
    tipLift: 0.11,
    rimStrength: 0.21,
    rimColorHex: 0xd9f1ff,
    iridescenceStrength: 0.34,
    iridescencePrimaryHex: 0x6eeaff, // Luminous sky-turquoise structural shimmer
    iridescenceSecondaryHex: 0x8498ff, // Subtle royal cobalt-violet angle shift
    tipPearlStrength: 0.34,
    tipPearlColorA: 0xdafaff, // Luminous aqua-pearl nacreous tip sheen
    tipPearlColorB: 0xe6dcff, // Soft lilac-opal iridescent shift
    tipVelvetStrength: 0.24,
    underbodyShadowStrength: 0.3,
    footType: 'zygodactyl',
  },
  cockatiel: {
    shellCount: BIRD_FUR_SHELL_COUNT,
    furLength: 0.0026, // Powdery silky cockatiel contour rim
    furScale: 180.0,
    combGravity: 0.75,
    rootAo: 0.74,
    tipLift: 0.12,
    rimStrength: 0.23,
    rimColorHex: 0xfff0d2,
    iridescenceStrength: 0.26,
    iridescencePrimaryHex: 0xedf4ff, // Pearlescent opalescent silver sheen
    iridescenceSecondaryHex: 0xffe6a8, // Soft sunlit champagne-gold shift
    tipPearlStrength: 0.32,
    tipPearlColorA: 0xf4f8ff, // Silvery mother-of-pearl tip luminescence
    tipPearlColorB: 0xffefd2, // Soft champagne-rose pearl undertone
    tipVelvetStrength: 0.28, // Signature powdery velvety cockatiel down
    underbodyShadowStrength: 0.32,
    footType: 'zygodactyl',
  },
};

export type PlumageMaterialPart = 'body' | 'covert' | 'secondary' | 'primary' | 'crest';

export interface PlumageIridescenceProfile {
  readonly iridescence: number;
  readonly iridescenceIOR: number;
  readonly thicknessRange: readonly [number, number];
  readonly sheen: number;
  readonly sheenRoughness: number;
  readonly aoMapIntensity: number;
}

/**
 * Pure physically calibrated PBR iridescence, velvet sheen & ambient-occlusion profile
 * per species and plumage tract (contour body, coverts, secondaries, primaries, crest).
 */
export function computePlumageIridescenceProfile(
  species: WindowBirdSpeciesId,
  part: PlumageMaterialPart,
): PlumageIridescenceProfile {
  const partBoost =
    part === 'primary'
      ? 1.38
      : part === 'secondary'
        ? 1.2
        : part === 'covert'
          ? 1.08
          : part === 'crest'
            ? 1.15
            : 0.88;

  if (species === 'budgie') {
    return {
      iridescence: Math.min(0.62, 0.34 * partBoost),
      iridescenceIOR: part === 'primary' ? 1.42 : 1.35,
      thicknessRange: part === 'primary' ? [220, 480] : [180, 410],
      sheen: 0.96,
      sheenRoughness: part === 'primary' ? 0.28 : 0.34,
      aoMapIntensity: part === 'body' ? 0.82 : 0.72,
    };
  }
  if (species === 'cockatiel') {
    return {
      iridescence: Math.min(0.48, 0.26 * partBoost),
      iridescenceIOR: 1.32,
      thicknessRange: part === 'crest' ? [200, 390] : [160, 360],
      sheen: 1.0,
      sheenRoughness: 0.36,
      aoMapIntensity: part === 'body' ? 0.84 : 0.74,
    };
  }
  // European Robin: burnished olive-bronze mantle & warm satin orange breast shimmer
  return {
    iridescence: Math.min(0.46, 0.25 * partBoost),
    iridescenceIOR: 1.34,
    thicknessRange: part === 'primary' ? [190, 430] : [170, 380],
    sheen: 0.98,
    sheenRoughness: part === 'primary' ? 0.3 : 0.35,
    aoMapIntensity: part === 'body' ? 0.86 : 0.76,
  };
}

export interface FeatherTipShimmerProfile {
  readonly pearlStrength: number;
  readonly velvetStrength: number;
  readonly tipStartV: number;
  readonly pearlColorAHex: number;
  readonly pearlColorBHex: number;
  readonly velvetTintHex: number;
}

/**
 * Pure species- & tract-calibrated pearlescent + velvety feather-tip shimmer profile
 * for sculpted 3D wing coverts, secondaries, primaries, tail rectrices, and crest plumes.
 */
export function computeFeatherTipShimmerProfile(
  species: WindowBirdSpeciesId,
  part: PlumageMaterialPart,
): FeatherTipShimmerProfile {
  const cfg = BIRD_FUR_SPECIES_CONFIG[species];
  const tractBoost =
    part === 'primary'
      ? 1.28
      : part === 'crest'
        ? 1.34
        : part === 'secondary'
          ? 1.12
          : part === 'covert'
            ? 0.96
            : 0.78;
  const tipStartV =
    part === 'primary' ? 0.52 : part === 'crest' ? 0.44 : part === 'secondary' ? 0.56 : 0.62;

  return {
    pearlStrength: Math.min(0.54, cfg.tipPearlStrength * tractBoost),
    velvetStrength: Math.min(0.42, cfg.tipVelvetStrength * (part === 'crest' ? 1.18 : 1.04)),
    tipStartV,
    pearlColorAHex: cfg.tipPearlColorA,
    pearlColorBHex: cfg.tipPearlColorB,
    velvetTintHex: cfg.rimColorHex,
  };
}

export interface FurShellLayerMetrics {
  readonly layerIndex: number;
  readonly h: number; // 0 (inner skin/undercoat) .. 1 (outermost feather tips)
  readonly extrusionFraction: number;
  readonly strandRadius: number;
  readonly aoFactor: number;
  readonly isBaseCore: boolean;
}

/**
 * Computes exact normalized height, taper radius, and root-to-tip ambient occlusion
 * for a volumetric shell layer `layerIndex` in `[0, totalLayers - 1]`.
 */
export function computeFurShellLayerMetrics(
  layerIndex: number,
  totalLayers: number = BIRD_FUR_SHELL_COUNT,
): FurShellLayerMetrics {
  const safeTotal = Math.max(2, Math.floor(totalLayers));
  const clampedIdx = Math.max(0, Math.min(safeTotal - 1, Math.floor(layerIndex)));
  const h = clampedIdx / (safeTotal - 1);
  // Slight exponential clustering near the outer silhouette makes fluffy tips read crisply
  const extrusionFraction = Math.pow(h, 0.92);
  const strandRadius = Math.max(0.06, 1.0 - Math.pow(h, 0.85) * 0.92);
  const aoFactor = 0.42 + 0.58 * Math.pow(h, 0.62);
  return {
    layerIndex: clampedIdx,
    h,
    extrusionFraction,
    strandRadius,
    aoFactor,
    isBaseCore: clampedIdx === 0,
  };
}

export type Vec3 = readonly [number, number, number];

export interface ArticulatedToeSpec {
  readonly id: string;
  readonly isFront: boolean;
  readonly lateralYaw: number;
  readonly points: readonly Vec3[];
  readonly clawPoints: readonly Vec3[];
  readonly baseRadius: number;
  readonly knuckleIndices: readonly number[];
}

export interface ArticulatedLegSpec {
  readonly side: -1 | 1;
  readonly footType: AvianFootType;
  readonly thighOrigin: Vec3;
  readonly ankleJoint: Vec3;
  readonly footPadOrigin: Vec3;
  readonly tibiotarsusPoints: readonly Vec3[];
  readonly tarsometatarsusPoints: readonly Vec3[];
  readonly toes: readonly ArticulatedToeSpec[];
}

/**
 * Generates anatomically realistic avian leg & foot geometry curves in bird-local space
 * (where y = 0 sits cleanly on top of the cylindrical wooden perch of radius `perchRadius`).
 *
 * Features a genuine avian Z-stance:
 * - Feathered upper thigh cuff (tibiotarsus) angled gently down-and-back
 * - Distinct intertarsal ankle knuckle
 * - Slender scaled tarsometatarsus angled forward-down onto the perch crown
 * - Curved multi-segment grasping toes wrapping tightly around the circular perch cross-section
 *   (3 front + 1 back for songbirds; 2 front + 2 back for parrots), each tipped with a curved horn claw.
 */
export function generateAnatomicalLegSpec(
  side: -1 | 1,
  footType: AvianFootType,
  legHeight: number,
  spacingX: number,
  perchRadius = 0.011,
): ArticulatedLegSpec {
  const hipX = side * spacingX;
  const hipY = legHeight;
  const hipZ = -0.008;

  // Backward-bent intertarsal ankle joint (signature bird anatomy!)
  const ankleX = side * (spacingX * 0.96);
  const ankleY = legHeight * 0.54;
  const ankleZ = -0.022;

  // Metatarsal foot pad resting directly on top of the wooden perch cylinder
  const padX = side * spacingX;
  const padY = 0.0034;
  const padZ = 0.002;

  const tibiotarsusPoints: Vec3[] = [
    [hipX, hipY + 0.014, hipZ + 0.004],
    [hipX * 0.98, (hipY + ankleY) * 0.54, (hipZ + ankleZ) * 0.52],
    [ankleX, ankleY, ankleZ],
  ];

  const tarsometatarsusPoints: Vec3[] = [
    [ankleX, ankleY, ankleZ],
    [(ankleX + padX) * 0.5, (ankleY + padY) * 0.48, (ankleZ + padZ) * 0.45],
    [padX, padY, padZ],
  ];

  // Helper builds a curved toe hugging a wooden dowel centered at (x, -perchRadius, 0)
  const buildWrappedToe = (
    id: string,
    isFront: boolean,
    lateralYaw: number,
    arcDeg: number,
    baseRadius: number,
  ): ArticulatedToeSpec => {
    const dirZ = isFront ? 1 : -1;
    const wrapR = perchRadius + baseRadius * 0.92;
    const dowelCenterY = -perchRadius;
    const arcRad = (arcDeg * Math.PI) / 180;
    const steps = 4;
    const points: Vec3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * arcRad;
      const localZ = Math.sin(theta) * wrapR * dirZ;
      const localY = dowelCenterY + Math.cos(theta) * wrapR;
      const spreadX = Math.sin(lateralYaw) * Math.abs(localZ) * 1.02;
      points.push([padX + spreadX, localY, padZ * (1 - t * 0.45) + localZ]);
    }

    // Curved tapering horn claw continuing the natural arc and gripping the perch underside
    const last = points[points.length - 1];
    const clawMidTheta = arcRad + 0.36;
    const clawTipTheta = arcRad + 0.7;
    const midR = wrapR - 0.0005;
    const tipR = wrapR - 0.0022;
    const midZ = Math.sin(clawMidTheta) * midR * dirZ;
    const tipZ = Math.sin(clawTipTheta) * tipR * dirZ;
    const clawPoints: Vec3[] = [
      last,
      [
        padX + Math.sin(lateralYaw) * Math.abs(midZ) * 1.02,
        dowelCenterY + Math.cos(clawMidTheta) * midR,
        padZ * 0.55 + midZ,
      ],
      [
        padX + Math.sin(lateralYaw) * Math.abs(tipZ) * 1.0,
        dowelCenterY + Math.cos(clawTipTheta) * tipR,
        padZ * 0.55 + tipZ,
      ],
    ];

    return {
      id,
      isFront,
      lateralYaw,
      points,
      clawPoints,
      baseRadius,
      knuckleIndices: [1, 2, 3],
    };
  };

  const toes: ArticulatedToeSpec[] =
    footType === 'anisodactyl'
      ? [
          // Songbird (Robin): 3 forward toes (inner, longer middle, outer) + 1 strong rear hallux
          buildWrappedToe('inner-front', true, -side * 0.38, 102, 0.0024),
          buildWrappedToe('mid-front', true, 0.0, 122, 0.0027),
          buildWrappedToe('outer-front', true, side * 0.4, 106, 0.0024),
          buildWrappedToe('hallux-back', false, -side * 0.08, 98, 0.0026),
        ]
      : [
          // Parrot (Budgie & Cockatiel): authentic zygodactyl grip (2 front + 2 rear toes)
          buildWrappedToe('inner-front', true, -side * 0.28, 108, 0.0028),
          buildWrappedToe('outer-front', true, side * 0.34, 118, 0.0029),
          buildWrappedToe('inner-back', false, -side * 0.28, 96, 0.0027),
          buildWrappedToe('outer-back', false, side * 0.34, 104, 0.0028),
        ];

  return {
    side,
    footType,
    thighOrigin: [hipX, hipY, hipZ],
    ankleJoint: [ankleX, ankleY, ankleZ],
    footPadOrigin: [padX, padY, padZ],
    tibiotarsusPoints,
    tarsometatarsusPoints,
    toes,
  };
}

export interface ContourFeatherPlacement {
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
  readonly scale: number;
  readonly zone: 'mantle' | 'breast' | 'flank' | 'rump' | 'nape';
  readonly tintFactor: number; // 0.88 .. 1.12 subtle natural plumage variation
}

/**
 * Deterministically distributes imbricated 3D contour feather cards across the bird's
 * anatomical ellipsoid torso so overlapping scalloped feathers give crisp 3D depth on top
 * of the volumetric fur-shell undercoat.
 */
export function generateImbricatedFeatherPlacements(
  rx: number,
  ry: number,
  rz: number,
  centerY: number,
  seed = 1337,
): ContourFeatherPlacement[] {
  let rng = seed >>> 0 || 1;
  const rand = (): number => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  const out: ContourFeatherPlacement[] = [];
  // 8 latitude rings from upper nape down to lower rump/flanks
  const rings = 8;
  for (let r = 0; r < rings; r++) {
    const v = 0.14 + (r / (rings - 1)) * 0.72; // 0.14 (upper shoulders) .. 0.86 (lower rump)
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const cols = Math.max(10, Math.round(sinPhi * 20));

    for (let c = 0; c < cols; c++) {
      const jitter = (rand() - 0.5) * 0.14;
      const theta = ((c + (r % 2) * 0.5) / cols) * Math.PI * 2 + jitter;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Position slightly embedded on the ellipsoid surface so quill bases never float
      const px = sinPhi * sinT * rx * 0.985;
      const py = centerY + cosPhi * ry * 0.985;
      const pz = sinPhi * cosT * rz * 0.985;

      // Outward surface normal of ellipsoid
      const nxRaw = (sinPhi * sinT) / Math.max(1e-4, rx);
      const nyRaw = cosPhi / Math.max(1e-4, ry);
      const nzRaw = (sinPhi * cosT) / Math.max(1e-4, rz);
      const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
      const nx = nxRaw / nLen;
      const ny = nyRaw / nLen;
      const nz = nzRaw / nLen;

      let zone: ContourFeatherPlacement['zone'] = 'flank';
      if (v < 0.28) {
        zone = cosT > 0.2 ? 'breast' : 'nape';
      } else if (v > 0.7) {
        zone = 'rump';
      } else if (cosT > 0.28) {
        zone = 'breast';
      } else if (cosT < -0.25) {
        zone = 'mantle';
      }

      // Feather vane sweeps downward & smoothly back along the body contour
      const yaw = theta + Math.PI;
      const pitch = -0.35 - v * 0.62 + (rand() - 0.5) * 0.12;
      const roll = (rand() - 0.5) * 0.18;
      const scale = (0.82 + sinPhi * 0.34) * (0.9 + rand() * 0.22);
      const tintFactor = 0.9 + rand() * 0.2;

      out.push({
        position: [px, py, pz],
        normal: [nx, ny, nz],
        pitch,
        yaw,
        roll,
        scale,
        zone,
        tintFactor,
      });
    }
  }

  return out;
}

// ============================================================================
// VOLUMETRIC MULTI-SHELL FUR / DOWNY PLUMAGE SHADER PATCH (PBR onBeforeCompile)
// ============================================================================

const FUR_VERT_HEADER = /* glsl */ `
attribute float aShellH;
uniform float uFurLength;
uniform float uFurCombGravity;
uniform float uFurFluff;
uniform float uFurTime;
varying float vShellH;
varying vec3 vFurLocalPos;
varying vec3 vFurWorldNormal;
`;

const FUR_VERT_BEGIN = /* glsl */ `
#include <begin_vertex>
vShellH = aShellH;
vFurLocalPos = position;

if ( aShellH > 0.001 ) {
  // Smooth volumetric fur/down extrusion combed backward & downward along avian airflow,
  // puffing outward naturally whenever the user pets or grooms the bird (uFurFluff).
  float fluffLift = clamp( uFurFluff, 0.0, 1.0 );
  float shellDist = pow( aShellH, 0.92 ) * uFurLength * ( 1.0 + fluffLift * 0.62 );
  vec3 combVec = normalize( vec3(
    objectNormal.x * 0.35,
    -uFurCombGravity * ( 1.0 - fluffLift * 0.42 ),
    -0.55 - 0.18 * ( 1.0 - fluffLift )
  ) );
  vec3 extrudeDir = normalize( mix( normalize( objectNormal ), combVec, 0.42 * aShellH * ( 1.0 - fluffLift * 0.48 ) ) );
  float breeze = sin( uFurTime * 2.3 + position.y * 38.0 + position.x * 29.0 ) * 0.00055 * aShellH;
  transformed += extrudeDir * shellDist + vec3( breeze, 0.0, breeze * 0.6 );
}
`;

const FUR_VERT_WORLD = /* glsl */ `
#include <worldpos_vertex>
vFurWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
`;

const FUR_FRAG_HEADER = /* glsl */ `
uniform float uFurScale;
uniform float uFurRootAo;
uniform float uFurTipLift;
uniform float uFurRimStrength;
uniform vec3 uFurRimColor;
uniform float uFurIridescenceStrength;
uniform vec3 uFurIridescenceA;
uniform vec3 uFurIridescenceB;
uniform float uFurTipPearlStrength;
uniform vec3 uFurTipPearlA;
uniform vec3 uFurTipPearlB;
uniform float uFurTipVelvetStrength;
uniform float uFurUnderShadow;
varying float vShellH;
varying vec3 vFurLocalPos;
varying vec3 vFurWorldNormal;

float birdFurHash31( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

// Continuous 3D value noise for seam-free tufted plumage clusters
float birdFurNoise3D( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  vec3 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix(
      mix( birdFurHash31( i + vec3( 0.0, 0.0, 0.0 ) ), birdFurHash31( i + vec3( 1.0, 0.0, 0.0 ) ), u.x ),
      mix( birdFurHash31( i + vec3( 0.0, 1.0, 0.0 ) ), birdFurHash31( i + vec3( 1.0, 1.0, 0.0 ) ), u.x ),
      u.y
    ),
    mix(
      mix( birdFurHash31( i + vec3( 0.0, 0.0, 1.0 ) ), birdFurHash31( i + vec3( 1.0, 0.0, 1.0 ) ), u.x ),
      mix( birdFurHash31( i + vec3( 0.0, 1.0, 1.0 ) ), birdFurHash31( i + vec3( 1.0, 1.0, 1.0 ) ), u.x ),
      u.y
    ),
    u.z
  );
}

// Sleek combed directional avian feather-barb wisps in 3D local space (zero UV seams or noisy static!)
float evaluateBirdFurStrand( vec3 localPos, float h, float scale ) {
  // Strongly elongated along longitudinal feather airflow so wisps read as silky barbs, never grainy dots
  vec3 flowPos = vec3( localPos.x * 1.15, localPos.y * 0.28, localPos.z * 0.42 ) * scale;
  float primaryWisp = birdFurNoise3D( flowPos + vec3( 0.0, h * 0.55, h * 0.45 ) );
  float fineBarb = birdFurNoise3D( flowPos * 2.1 + vec3( 0.0, h * 0.9, h * 0.7 ) );
  float featherGroup = birdFurNoise3D( flowPos * 0.35 );
  return ( primaryWisp * 0.62 + fineBarb * 0.38 ) * ( 0.76 + 0.32 * featherGroup );
}
`;

const FUR_FRAG_COLOR = /* glsl */ `
#include <color_fragment>
{
  float strandVal = 0.72;
  if ( vShellH > 0.005 ) {
    strandVal = evaluateBirdFurStrand( vFurLocalPos, vShellH, uFurScale );
    // Keep base core (vShellH = 0) 100% solid & crisp; gently taper outer silky rim tips
    float cutoff = pow( vShellH, 0.78 ) * 0.66 + 0.16;
    if ( strandVal < cutoff ) discard;
  }
  // Inter-shell basal shadow cavity + sculptural anatomical underside/under-wing/collar self-occlusion
  float shellAo = mix( uFurRootAo, 1.04, pow( clamp( vShellH, 0.0, 1.0 ), 0.52 ) );
  float downFacing = smoothstep( 0.24, -0.76, vFurWorldNormal.y );
  float underWingCrevice = exp( -pow( ( abs( vFurLocalPos.x ) - 0.044 ) * 26.0, 2.0 ) ) *
    smoothstep( 0.046, -0.038, vFurLocalPos.y ) * 0.62;
  float bodySelfShadow = clamp( downFacing * 0.86 + underWingCrevice, 0.0, 1.0 ) * uFurUnderShadow;
  // Slightly cool-tinted shadow attenuation preserves velvety depth without muddying warm reds/yellows
  vec3 shadowMul = mix( vec3( 1.0 ), vec3( 0.58, 0.61, 0.69 ), bodySelfShadow );
  float tipHighlight = smoothstep( 0.48, 1.0, vShellH ) * uFurTipLift * ( 1.0 - downFacing * 0.58 );
  float barbDepth = mix( 0.94, 1.04, clamp( strandVal, 0.0, 1.0 ) );
  diffuseColor.rgb = diffuseColor.rgb * ( shellAo * barbDepth ) * shadowMul + diffuseColor.rgb * tipHighlight;
}
`;

const FUR_FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
{
  // Backlit satin-feather rim + view-dependent pearlescent & velvety shimmer concentrated on feather tips
  vec3 furN = normalize( normal );
  vec3 furV = normalize( vViewPosition );
  float ndotv = clamp( dot( furN, furV ), 0.0, 1.0 );
  float velvetRim = pow( 1.0 - ndotv, 2.75 );
  float outerWeight = 0.24 + 0.76 * smoothstep( 0.2, 0.95, vShellH );
  float tipMask = smoothstep( 0.44, 1.0, vShellH );
  float topExposure = 0.34 + 0.66 * smoothstep( -0.45, 0.66, vFurWorldNormal.y );

  // Delicate angle-dependent thin-film feather shimmer shifting smoothly across curved plumage
  float fresnelBand = pow( 1.0 - ndotv, 1.65 ) * smoothstep( 0.04, 0.56, 1.0 - ndotv );
  float barbPhase = 0.5 + 0.5 * sin(
    ndotv * 9.6 + vFurLocalPos.y * 74.0 + vFurLocalPos.x * 48.0 + vShellH * 1.6
  );
  vec3 iridTint = mix( uFurIridescenceA, uFurIridescenceB, barbPhase );
  vec3 iridGlow = iridTint * ( fresnelBand * uFurIridescenceStrength * topExposure * ( 0.48 + 0.52 * outerWeight ) );

  // Fine pearlescent mother-of-pearl tip luminescence shifting softly across grazing angles on outermost feather tips
  float pearlWave = 0.5 + 0.5 * sin(
    ndotv * 11.4 - vFurLocalPos.y * 86.0 + vFurLocalPos.z * 58.0 + vShellH * 2.4
  );
  float pearlFresnel = pow( 1.0 - ndotv, 1.4 ) * smoothstep( 0.08, 0.72, 1.0 - ndotv );
  vec3 pearlTipTint = mix( uFurTipPearlA, uFurTipPearlB, pearlWave );
  vec3 pearlTipGlow = pearlTipTint * ( pearlFresnel * tipMask * uFurTipPearlStrength * ( 0.42 + 0.58 * topExposure ) );

  // Soft powdery velvety backscatter right on outer feather tips (wide grazing velvet bloom, never glossy)
  float velvetGrazing = pow( 1.0 - ndotv, 1.85 ) * ( 0.36 + 0.64 * ndotv );
  vec3 velvetTint = mix( diffuseColor.rgb * 1.14 + vec3( 0.06 ), uFurRimColor, 0.44 );
  vec3 velvetTip = velvetTint * ( velvetGrazing * tipMask * uFurTipVelvetStrength * ( 0.45 + 0.55 * topExposure ) );

  vec3 rimTint = mix( diffuseColor.rgb * 1.18, uFurRimColor, 0.36 );
  totalEmissiveRadiance +=
    rimTint * ( velvetRim * uFurRimStrength * outerWeight * topExposure ) +
    iridGlow * 0.62 +
    pearlTipGlow * 0.68 +
    velvetTip * 0.75;
}
`;

export interface BirdFurShaderPatchResult {
  vertexShader: string;
  fragmentShader: string;
}

/**
 * Pure shader patcher extending Three.js `MeshStandardMaterial` / `MeshPhysicalMaterial`
 * with real-time volumetric fur/downy plumage shell extrusion, 3D seam-free filament tapering,
 * undercoat AO, velvety tip bloom, and angle-dependent pearlescent feather-tip shimmer.
 */
export function patchStandardShaderForBirdFurShells(
  vertexShader: string,
  fragmentShader: string,
): BirdFurShaderPatchResult {
  const requiredVert = ['#include <common>', '#include <begin_vertex>', '#include <worldpos_vertex>'];
  for (const anchor of requiredVert) {
    if (!vertexShader.includes(anchor)) {
      throw new Error(`Missing required Three.js vertex anchor for bird fur shells: ${anchor}`);
    }
  }
  const requiredFrag = ['#include <common>', '#include <color_fragment>', '#include <emissivemap_fragment>'];
  for (const anchor of requiredFrag) {
    if (!fragmentShader.includes(anchor)) {
      throw new Error(`Missing required Three.js fragment anchor for bird fur shells: ${anchor}`);
    }
  }

  return {
    vertexShader: vertexShader
      .replace('#include <common>', `#include <common>\n${FUR_VERT_HEADER}`)
      .replace('#include <begin_vertex>', FUR_VERT_BEGIN)
      .replace('#include <worldpos_vertex>', FUR_VERT_WORLD),
    fragmentShader: fragmentShader
      .replace('#include <common>', `#include <common>\n${FUR_FRAG_HEADER}`)
      .replace('#include <color_fragment>', FUR_FRAG_COLOR)
      .replace('#include <emissivemap_fragment>', FUR_FRAG_EMISSIVE),
  };
}

// ============================================================================
// SCULPTED 3D FEATHER-BLADE TIP PEARLESCENCE & VELVET FRINGE SHADER PATCH
// ============================================================================

const BLADE_TIP_VERT_HEADER = /* glsl */ `
varying vec2 vFeatherUv;
varying vec3 vBladeWorldNormal;
`;

const BLADE_TIP_VERT_UV = /* glsl */ `
#include <uv_vertex>
vFeatherUv = uv;
`;

const BLADE_TIP_VERT_WORLD = /* glsl */ `
#include <worldpos_vertex>
vBladeWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
`;

const BLADE_TIP_FRAG_HEADER = /* glsl */ `
uniform float uBladeTipStartV;
uniform float uBladeTipPearlStrength;
uniform float uBladeTipVelvetStrength;
uniform vec3 uBladeTipPearlA;
uniform vec3 uBladeTipPearlB;
uniform vec3 uBladeVelvetTint;
varying vec2 vFeatherUv;
varying vec3 vBladeWorldNormal;
`;

const BLADE_TIP_FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
{
  // Sculpted 3D feather blade tip (vFeatherUv.y -> 1.0) & outer vane margins carry subtle pearlescent + velvety sheen
  vec3 bladeN = normalize( normal );
  vec3 bladeV = normalize( vViewPosition );
  float ndotv = clamp( dot( bladeN, bladeV ), 0.0, 1.0 );
  float tipZone = smoothstep( uBladeTipStartV, 1.0, vFeatherUv.y );
  float vaneMargin = smoothstep( 0.34, 0.98, abs( vFeatherUv.x - 0.5 ) * 2.0 );
  float edgeTipWeight = clamp( tipZone * 0.88 + vaneMargin * tipZone * 0.36 + vaneMargin * 0.18, 0.0, 1.0 );
  float topExposure = 0.38 + 0.62 * smoothstep( -0.5, 0.72, vBladeWorldNormal.y );

  // Delicate nacreous pearlescence shifting across feather barbs as viewing angle changes
  float pearlAngle = pow( 1.0 - ndotv, 1.35 ) * ( 0.35 + 0.65 * smoothstep( 0.06, 0.68, 1.0 - ndotv ) );
  float pearlPhase = 0.5 + 0.5 * sin( ndotv * 10.2 + vFeatherUv.y * 12.0 + vFeatherUv.x * 7.5 );
  vec3 pearlColor = mix( uBladeTipPearlA, uBladeTipPearlB, pearlPhase );
  vec3 pearlContrib = pearlColor * ( pearlAngle * edgeTipWeight * uBladeTipPearlStrength * topExposure );

  // Powdery velvety feather-tip halo softening distal barbule edges
  float velvetSpread = pow( 1.0 - ndotv, 1.9 ) * ( 0.4 + 0.6 * ndotv );
  vec3 velvetColor = mix( diffuseColor.rgb * 1.15 + vec3( 0.05 ), uBladeVelvetTint, 0.46 );
  vec3 velvetContrib = velvetColor * ( velvetSpread * edgeTipWeight * uBladeTipVelvetStrength * topExposure );

  totalEmissiveRadiance += pearlContrib * 0.78 + velvetContrib * 0.72;
}
`;

/**
 * Pure shader patcher extending Three.js `MeshPhysicalMaterial` / `MeshStandardMaterial`
 * on sculpted 3D feather blades (primaries, secondaries, tail rectrices, coverts, crest plumes)
 * to concentrate delicate pearlescent nacreous iridescence and soft velvety sheen on feather tips.
 */
export function patchFeatherBladeTipShimmerShader(
  vertexShader: string,
  fragmentShader: string,
): BirdFurShaderPatchResult {
  const requiredVert = ['#include <common>', '#include <uv_vertex>', '#include <worldpos_vertex>'];
  for (const anchor of requiredVert) {
    if (!vertexShader.includes(anchor)) {
      throw new Error(`Missing required Three.js vertex anchor for feather blade tip shimmer: ${anchor}`);
    }
  }
  const requiredFrag = ['#include <common>', '#include <emissivemap_fragment>'];
  for (const anchor of requiredFrag) {
    if (!fragmentShader.includes(anchor)) {
      throw new Error(`Missing required Three.js fragment anchor for feather blade tip shimmer: ${anchor}`);
    }
  }

  return {
    vertexShader: vertexShader
      .replace('#include <common>', `#include <common>\n${BLADE_TIP_VERT_HEADER}`)
      .replace('#include <uv_vertex>', BLADE_TIP_VERT_UV)
      .replace('#include <worldpos_vertex>', BLADE_TIP_VERT_WORLD),
    fragmentShader: fragmentShader
      .replace('#include <common>', `#include <common>\n${BLADE_TIP_FRAG_HEADER}`)
      .replace('#include <emissivemap_fragment>', BLADE_TIP_FRAG_EMISSIVE),
  };
}
