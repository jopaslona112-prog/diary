import * as THREE from 'three';

export type OwlPlumageRegion =
  | 'head'
  | 'torso'
  | 'down'
  | 'innerWing'
  | 'primaryWing'
  | 'tail';

export interface OwlPlumageShaderConfig {
  region: OwlPlumageRegion;
  regionId: number;
  /** Physical micro-barb normal perturbation amplitude (in local meters) */
  featherDepth: number;
  /** Directional barbule frequency across the feather vane */
  microBarbFreq: number;
  /** Overlapping feather shingle row frequency */
  shingleFreq: number;
  /** Warm sepia-taupe micro-cavity ambient occlusion intensity */
  cavityStrength: number;
  /** Velvety grazing-angle twilight & lantern feather rim sheen */
  sheenStrength: number;
  /** Anatomical seam / imbrication contact occlusion strength */
  seamOcclude: number;
  /** Dorsal vs. ventral underwing shading contrast */
  underwingDarken: number;
  /** Subtle ventral root-tuck offset (m) preventing wing/tail mesh overlap */
  rootTuckDepth: number;
  /** [darkEspressoRoughness, snowWhiteDownRoughness] */
  roughnessRange: [number, number];
}

export interface OwlPlumageUniformHandle {
  uTime: { value: number };
  uTwilightStrength: { value: number };
}

export interface OwlPlumagePatchResult {
  vertexShader: string;
  fragmentShader: string;
}

const REGION_CONFIGS: Record<OwlPlumageRegion, OwlPlumageShaderConfig> = {
  head: {
    region: 'head',
    regionId: 0,
    featherDepth: 0.0019,
    microBarbFreq: 74.0,
    shingleFreq: 18.0,
    cavityStrength: 0.34,
    sheenStrength: 0.24,
    seamOcclude: 0.36,
    underwingDarken: 0.0,
    rootTuckDepth: 0.0,
    roughnessRange: [0.68, 0.94],
  },
  torso: {
    region: 'torso',
    regionId: 1,
    featherDepth: 0.0024,
    microBarbFreq: 68.0,
    shingleFreq: 22.0,
    cavityStrength: 0.42,
    sheenStrength: 0.26,
    seamOcclude: 0.44,
    underwingDarken: 0.0,
    rootTuckDepth: 0.0,
    roughnessRange: [0.66, 0.94],
  },
  down: {
    region: 'down',
    regionId: 2,
    featherDepth: 0.0022,
    microBarbFreq: 62.0,
    shingleFreq: 16.0,
    cavityStrength: 0.38,
    sheenStrength: 0.28,
    seamOcclude: 0.30,
    underwingDarken: 0.0,
    rootTuckDepth: 0.0,
    roughnessRange: [0.78, 0.96],
  },
  innerWing: {
    region: 'innerWing',
    regionId: 3,
    featherDepth: 0.0028,
    microBarbFreq: 56.0,
    shingleFreq: 14.0,
    cavityStrength: 0.46,
    sheenStrength: 0.24,
    seamOcclude: 0.40,
    underwingDarken: 0.24,
    rootTuckDepth: 0.0,
    roughnessRange: [0.64, 0.92],
  },
  primaryWing: {
    region: 'primaryWing',
    regionId: 4,
    featherDepth: 0.0026,
    microBarbFreq: 86.0,
    shingleFreq: 7.0,
    cavityStrength: 0.42,
    sheenStrength: 0.22,
    seamOcclude: 0.56,
    underwingDarken: 0.22,
    rootTuckDepth: 0.0095,
    roughnessRange: [0.62, 0.90],
  },
  tail: {
    region: 'tail',
    regionId: 5,
    featherDepth: 0.0023,
    microBarbFreq: 78.0,
    shingleFreq: 10.0,
    cavityStrength: 0.40,
    sheenStrength: 0.20,
    seamOcclude: 0.46,
    underwingDarken: 0.14,
    rootTuckDepth: 0.0025,
    roughnessRange: [0.64, 0.91],
  },
};

export function getOwlPlumageShaderConfig(
  region: OwlPlumageRegion,
): OwlPlumageShaderConfig {
  const cfg = REGION_CONFIGS[region];
  return {
    ...cfg,
    roughnessRange: [cfg.roughnessRange[0], cfg.roughnessRange[1]],
  };
}

/**
 * Pure Sobel gradient evaluator converting a grayscale height buffer into one tangent-space
 * RGB normal pixel [0..255] (flat surface -> [128, 128, 255]).
 */
export function computeSobelNormalPixel(
  heightRgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  strength: number,
  wrapX: boolean,
): [number, number, number] {
  const sample = (sx: number, sy: number): number => {
    const ix = wrapX
      ? ((sx % width) + width) % width
      : Math.max(0, Math.min(width - 1, sx));
    const iy = Math.max(0, Math.min(height - 1, sy));
    return heightRgba[(iy * width + ix) * 4] / 255;
  };

  const tl = sample(x - 1, y - 1);
  const t = sample(x, y - 1);
  const tr = sample(x + 1, y - 1);
  const l = sample(x - 1, y);
  const r = sample(x + 1, y);
  const bl = sample(x - 1, y + 1);
  const b = sample(x, y + 1);
  const br = sample(x + 1, y + 1);

  const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
  const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

  let nx = -dX * strength;
  let ny = dY * strength;
  let nz = 1.0;
  const invLen = 1 / Math.hypot(nx, ny, nz);
  nx *= invLen;
  ny *= invLen;
  nz *= invLen;

  return [
    Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255))),
  ];
}

/**
 * Pure batch Sobel conversion from RGBA height image data into linear tangent-space normal RGBA bytes.
 */
export function buildNormalMapDataFromHeight(
  heightRgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  strength: number,
  wrapX: boolean,
): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [nr, ng, nb] = computeSobelNormalPixel(
        heightRgba,
        width,
        height,
        x,
        y,
        strength,
        wrapX,
      );
      const idx = (y * width + x) * 4;
      out[idx] = nr;
      out[idx + 1] = ng;
      out[idx + 2] = nb;
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Converts a procedural grayscale feather height canvas into a crisp linear-space Tangent-Space
 * Normal Map (`THREE.DataTexture`) with full anisotropic filtering.
 */
export function createNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  wrapX: boolean,
  anisotropy: number,
): THREE.DataTexture {
  const width = heightCanvas.width;
  const height = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, width, height);
  const normalBytes = buildNormalMapDataFromHeight(
    imgData.data,
    width,
    height,
    strength,
    wrapX,
  );

  const tex = new THREE.DataTexture(normalBytes, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  // Canvas row 0 is top (v=1), matching default CanvasTexture flipY = true
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

const VERT_HEADER_GLSL = /* glsl */ `
uniform float uOwlRegionId;
uniform float uOwlRootTuckDepth;
uniform float uOwlTime;
varying vec2 vOwlUv;
varying vec3 vOwlLocalPos;
varying vec3 vOwlLocalNormal;
varying vec3 vOwlWorldNormal;
varying vec3 vOwlMoonDirView;
varying vec3 vOwlLanternDirView;
`;

const VERT_BEGIN_GLSL = /* glsl */ `
#include <begin_vertex>
vOwlUv = uv;
vOwlLocalPos = position;
vOwlLocalNormal = normalize( normal );

// Anti-clipping anatomical root tuck: ensures outer primary roots glide strictly beneath
// the inner wing's greater covert lip at every fold/flap angle (ZERO wing overlap artifacts)
if ( uOwlRegionId > 3.5 && uOwlRegionId < 4.5 && uOwlRootTuckDepth > 0.0 ) {
  float owlRootMask = 1.0 - smoothstep( 0.0, 0.30, uv.x );
  transformed.y -= uOwlRootTuckDepth * owlRootMask * owlRootMask;
} else if ( uOwlRegionId > 4.5 && uOwlRootTuckDepth > 0.0 ) {
  float owlTailRoot = 1.0 - smoothstep( 0.0, 0.26, uv.x );
  transformed.z -= uOwlRootTuckDepth * owlTailRoot;
}

// Ultra-subtle organic twilight breeze shimmer at outer wingtips & tail tip
if ( uOwlRegionId > 3.5 ) {
  float owlTipFlex = smoothstep( 0.55, 1.0, uv.x );
  float owlFlutter = sin( uOwlTime * 2.4 + position.x * 16.0 + position.z * 11.0 ) * 0.0018 * owlTipFlex;
  transformed.y += owlFlutter;
}
`;

const VERT_WORLD_GLSL = /* glsl */ `
#include <worldpos_vertex>
vOwlWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vOwlMoonDirView = normalize( ( viewMatrix * vec4( normalize( vec3( -0.44, 0.70, 0.56 ) ), 0.0 ) ).xyz );
vOwlLanternDirView = normalize( ( viewMatrix * vec4( normalize( vec3( 0.06, -0.86, 0.50 ) ), 0.0 ) ).xyz );
`;

const FRAG_HEADER_GLSL = /* glsl */ `
uniform float uOwlRegionId;
uniform float uOwlFeatherDepth;
uniform float uOwlMicroBarbFreq;
uniform float uOwlShingleFreq;
uniform float uOwlCavityStrength;
uniform float uOwlSheenStrength;
uniform float uOwlSeamOcclude;
uniform float uOwlUnderwingDarken;
uniform float uOwlTwilightStrength;
uniform vec2 uOwlRoughnessRange;
uniform sampler2D uOwlHeightMap;

varying vec2 vOwlUv;
varying vec3 vOwlLocalPos;
varying vec3 vOwlLocalNormal;
varying vec3 vOwlWorldNormal;
varying vec3 vOwlMoonDirView;
varying vec3 vOwlLanternDirView;

// Fast continuous 3D hash/value noise for 100% UV-seam-free & pole-pinch-free micro-down detail
float owlHash31( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float owlNoise3D( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  vec3 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix(
      mix( owlHash31( i + vec3( 0.0, 0.0, 0.0 ) ), owlHash31( i + vec3( 1.0, 0.0, 0.0 ) ), u.x ),
      mix( owlHash31( i + vec3( 0.0, 1.0, 0.0 ) ), owlHash31( i + vec3( 1.0, 1.0, 0.0 ) ), u.x ),
      u.y
    ),
    mix(
      mix( owlHash31( i + vec3( 0.0, 0.0, 1.0 ) ), owlHash31( i + vec3( 1.0, 0.0, 1.0 ) ), u.x ),
      mix( owlHash31( i + vec3( 0.0, 1.0, 1.0 ) ), owlHash31( i + vec3( 1.0, 1.0, 1.0 ) ), u.x ),
      u.y
    ),
    u.z
  );
}

struct OwlPlumageSample {
  float microHeight;
  float cavityAo;
  float seamAo;
  float underwingFactor;
  float barbHighlight;
};

OwlPlumageSample evaluateOwlPlumage( vec2 uv, vec3 localPos, vec3 localN ) {
  OwlPlumageSample s;
  s.microHeight = 0.5;
  s.cavityAo = 1.0;
  s.seamAo = 1.0;
  s.underwingFactor = 0.0;
  s.barbHighlight = 0.0;

  float mapH = texture2D( uOwlHeightMap, uv ).r;
  float grain3d = owlNoise3D( localPos * 78.0 ) * 0.65 + owlNoise3D( localPos * 168.0 ) * 0.35;

  if ( uOwlRegionId < 0.5 ) {
    // 0: HEAD — radial facial-disc barbules + pole-safe 3D snowy crown grain + smooth neck blend
    vec2 eyeL = vec2( 0.444, 0.535 );
    vec2 eyeR = vec2( 0.556, 0.535 );
    vec2 dL = uv - eyeL;
    vec2 dR = uv - eyeR;
    dL.x *= 2.0;
    dR.x *= 2.0;
    float rL = length( dL );
    float rR = length( dR );
    float minR = min( rL, rR );
    vec2 nearD = rL < rR ? dL : dR;
    float radialAng = atan( nearD.y, nearD.x );

    float frontDisc = smoothstep( 0.25, 0.14, minR ) * smoothstep( 0.10, 0.55, localPos.z / 0.118 );
    float radialBarbs = 0.5 + 0.5 * sin( radialAng * 64.0 + minR * 28.0 + grain3d * 2.2 );

    // Polar-compensated silky crown micro-strands (eliminates spherical UV pinching at crown zenith!)
    float poleBlend = smoothstep( 0.055, 0.095, localPos.y );
    float seamBlend = smoothstep( 0.42, 0.495, abs( uv.x - 0.5 ) );
    float crownFlow = 0.5 + 0.5 * sin( localPos.x * 240.0 + localPos.z * 90.0 + grain3d * 3.8 );
    float uvStrands = 0.5 + 0.5 * sin( uv.x * uOwlMicroBarbFreq * 6.28318 + grain3d * 2.6 );
    float craniumMicro = mix( uvStrands, crownFlow, max( poleBlend, seamBlend ) );

    float barbPattern = mix( craniumMicro, radialBarbs, frontDisc );
    s.microHeight = mix( mapH, barbPattern, 0.56 ) * 0.72 + grain3d * 0.28;

    // Deep sculpted orbital socket pockets + soft under-chin neck-collar blend occlusion
    float orbitalAo = mix( 1.0, 0.68, smoothstep( 0.115, 0.040, minR ) * frontDisc );
    float chinBlendAo = mix( 1.0 - uOwlSeamOcclude * 0.72, 1.0, smoothstep( -0.098, -0.044, localPos.y ) );
    s.seamAo = orbitalAo * chinBlendAo;
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.15, 1.05, smoothstep( 0.16, 0.85, s.microHeight ) );
    s.barbHighlight = smoothstep( 0.52, 0.94, barbPattern ) * ( 0.45 + 0.55 * frontDisc );

  } else if ( uOwlRegionId < 1.5 ) {
    // 1: TORSO — imbricated downward-shingled plumage + under-chin & under-wing pocket AO
    float seamSafe = smoothstep( 0.43, 0.495, abs( uv.x - 0.5 ) );
    float azPhase = atan( localPos.x, localPos.z );
    float rowCoord = localPos.y * 82.0;
    float rowIdx = floor( rowCoord );
    float rowFrac = fract( rowCoord );
    float colCoord = azPhase * ( uOwlShingleFreq * 0.92 ) + mod( rowIdx, 2.0 ) * 0.5;
    float colFrac = abs( fract( colCoord ) - 0.5 ) * 2.0;

    float scallopArch = 1.0 - colFrac * colFrac * 0.65;
    float shingleMask = smoothstep( 0.06, 0.34, rowFrac ) * smoothstep( 1.0, 0.72, rowFrac / max( scallopArch, 0.25 ) );
    float fineBarbs = 0.5 + 0.5 * sin( azPhase * uOwlMicroBarbFreq + localPos.y * 95.0 + grain3d * 2.8 );
    float silkyDown = mix( fineBarbs, grain3d, seamSafe * 0.45 );

    float bellyZone = smoothstep( 0.255, 0.175, localPos.y );
    float layeredH = mix( silkyDown * 0.65 + 0.22, shingleMask * 0.62 + silkyDown * 0.38, bellyZone );
    s.microHeight = mapH * 0.48 + layeredH * 0.40 + grain3d * 0.12;

    // Anatomical contact AO: deep under-chin collar shadow, wing-flank pockets, lower underbelly
    float underChin = smoothstep( 0.244, 0.328, localPos.y ) * smoothstep( -0.02, 0.065, localPos.z );
    float underWing = smoothstep( 0.065, 0.112, abs( localPos.x ) )
      * smoothstep( 0.095, 0.165, localPos.y )
      * smoothstep( 0.285, 0.225, localPos.y );
    float lowerBelly = smoothstep( 0.095, 0.032, localPos.y );

    float contactShadow = clamp( underChin * 0.68 + underWing * 0.52 + lowerBelly * 0.44, 0.0, 0.78 );
    s.seamAo = 1.0 - contactShadow * uOwlSeamOcclude;
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.15, 1.05, smoothstep( 0.15, 0.86, s.microHeight ) );
    s.barbHighlight = smoothstep( 0.50, 0.94, silkyDown ) * ( 0.85 - bellyZone * 0.25 );

  } else if ( uOwlRegionId < 2.5 ) {
    // 2: SNOWY DOWN — 3D continuous plush feathered snowshoe paws & lids (zero UV distortion)
    float tufts = owlNoise3D( localPos * 120.0 + vec3( 0.0, localPos.z * 32.0, 0.0 ) );
    float wisps = 0.5 + 0.5 * sin( localPos.x * 260.0 + localPos.z * 160.0 + tufts * 4.5 );
    s.microHeight = mapH * 0.45 + wisps * 0.35 + tufts * 0.20;
    float baseShadow = smoothstep( -0.025, 0.018, localPos.y );
    s.seamAo = mix( 1.0 - uOwlSeamOcclude * 0.62, 1.0, baseShadow );
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.12, 1.04, smoothstep( 0.18, 0.86, s.microHeight ) );
    s.barbHighlight = smoothstep( 0.50, 0.92, wisps );

  } else if ( uOwlRegionId < 3.5 ) {
    // 3: INNER WING — overlapping covert feather rows + secondary vanes + dorsal/ventral separation
    float isVentral = smoothstep( 0.08, -0.35, localN.y );
    s.underwingFactor = isVentral;

    float covertZone = smoothstep( 0.34, 0.48, uv.y );
    float rCoord = ( 1.0 - uv.y ) * uOwlShingleFreq;
    float rIdx = floor( rCoord );
    float rF = fract( rCoord );
    float cCoord = uv.x * 11.0 + mod( rIdx, 2.0 ) * 0.5;
    float cF = abs( fract( cCoord ) - 0.5 ) * 2.0;
    float covertEdge = smoothstep( 0.04, 0.24, rF ) * smoothstep( 1.0, 0.65, rF + cF * 0.35 );

    float secLane = fract( uv.x * 11.0 );
    float secDist = abs( secLane - 0.5 ) * 2.0;
    float secShaft = smoothstep( 0.16, 0.02, secDist );
    float secBarbs = 0.5 + 0.5 * sin( ( uv.y * 85.0 - secDist * 14.0 ) * 3.14159 + grain3d * 1.6 );
    float secEdgeShadow = smoothstep( 0.0, 0.14, 1.0 - secDist );

    float covertBarbs = 0.5 + 0.5 * sin( ( uv.x * uOwlMicroBarbFreq + uv.y * 28.0 ) * 3.14159 + grain3d * 2.0 );
    float wingPattern = mix( secBarbs * 0.72 + secShaft * 0.28, covertEdge * 0.58 + covertBarbs * 0.42, covertZone );
    s.microHeight = mapH * 0.52 + wingPattern * 0.38 + grain3d * 0.10;

    // Smooth shoulder root blend + scalloped distal covert-lip grounding shadow
    float shoulderBlend = mix( 0.74, 1.0, smoothstep( 0.0, 0.18, uv.x ) );
    float distalLipShadow = mix( 1.0, 0.86, smoothstep( 0.84, 1.0, uv.x ) );
    float featherGroove = mix( mix( 0.72, 1.0, secEdgeShadow ), mix( 0.74, 1.0, covertEdge ), covertZone );
    s.seamAo = shoulderBlend * distalLipShadow * mix( 1.0, featherGroove, uOwlSeamOcclude );
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.15, 1.05, smoothstep( 0.15, 0.86, s.microHeight ) );
    s.barbHighlight = smoothstep( 0.50, 0.94, mix( secBarbs, covertBarbs, covertZone ) ) * ( 1.0 - isVentral * 0.45 );

  } else if ( uOwlRegionId < 4.5 ) {
    // 4: OUTER PRIMARY HAND-WING — crisp parallel primary vanes + scalloped carpal covert cast-shadow
    float isVentral = smoothstep( 0.08, -0.35, localN.y );
    s.underwingFactor = isVentral;

    float laneCoord = uv.y * uOwlShingleFreq;
    float laneFrac = fract( laneCoord );
    float distShaft = abs( laneFrac - 0.5 ) * 2.0;
    float rachisRidge = smoothstep( 0.14, 0.0, distShaft );
    float vaneOverlap = smoothstep( 0.0, 0.18, 1.0 - distShaft );

    float herringbone = 0.5 + 0.5 * sin( ( uv.x * uOwlMicroBarbFreq - distShaft * 11.5 ) * 3.14159 + grain3d * 1.4 );
    s.microHeight = mapH * 0.46 + herringbone * 0.34 + rachisRidge * 0.14 + grain3d * 0.06;

    // Wavy scalloped shadow cast by the inner wing's overlapping greater coverts onto the primary roots
    float scallopedEdge = 0.28 + 0.045 * sin( uv.y * 26.0 );
    float carpalCastShadow = mix( 1.0 - uOwlSeamOcclude * 0.88, 1.0, smoothstep( 0.04, scallopedEdge, uv.x ) );
    float laneGroove = mix( 0.70, 1.0, vaneOverlap );
    s.seamAo = carpalCastShadow * laneGroove;
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.12, 1.06, smoothstep( 0.14, 0.86, s.microHeight ) );
    s.barbHighlight = clamp( herringbone * 0.65 + rachisRidge * 0.55, 0.0, 1.0 ) * ( 1.0 - isVentral * 0.4 );

  } else {
    // 5: TAIL RECTRICES — herringbone feather vanes + lateral imbrication shadow + under-tail root AO
    float laneFrac = fract( uv.y * 7.0 );
    float distShaft = abs( laneFrac - 0.5 ) * 2.0;
    float rachis = smoothstep( 0.15, 0.0, distShaft );
    float barbs = 0.5 + 0.5 * sin( ( uv.x * uOwlMicroBarbFreq - distShaft * 10.0 ) * 3.14159 + grain3d * 1.5 );
    s.microHeight = mapH * 0.50 + barbs * 0.34 + rachis * 0.10 + grain3d * 0.06;

    float rootShadow = mix( 1.0 - uOwlSeamOcclude * 0.80, 1.0, smoothstep( 0.0, 0.30, uv.x ) );
    float edgeImbricate = mix( 0.72, 1.0, smoothstep( 0.0, 0.22, 1.0 - distShaft ) );
    s.seamAo = rootShadow * edgeImbricate;
    s.cavityAo = mix( 1.0 - uOwlCavityStrength * 1.12, 1.05, smoothstep( 0.16, 0.86, s.microHeight ) );
    s.barbHighlight = clamp( barbs * 0.60 + rachis * 0.50, 0.0, 1.0 );
  }

  return s;
}
`;

const FRAG_COLOR_GLSL = /* glsl */ `
#include <color_fragment>
OwlPlumageSample owlPlumage = evaluateOwlPlumage( vOwlUv, vOwlLocalPos, normalize( vOwlLocalNormal ) );

// Preserve deep dark espresso barring while sculpting rich warm-sepia micro-cavity depth into white plumage
float owlAlbedoLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
float owlCavityFactor = owlPlumage.cavityAo * owlPlumage.seamAo;
vec3 owlWarmTint = mix( vec3( 0.62, 0.53, 0.46 ), vec3( 1.04, 1.03, 1.01 ), clamp( owlCavityFactor, 0.0, 1.0 ) );
diffuseColor.rgb *= mix( vec3( owlCavityFactor ), owlWarmTint, smoothstep( 0.14, 0.72, owlAlbedoLuma ) );

// Subtle silky barbule sheen lift on high-relief feather vanes
diffuseColor.rgb += vec3( 0.032, 0.031, 0.030 ) * owlPlumage.barbHighlight * smoothstep( 0.12, 0.78, owlAlbedoLuma );

// Differentiate ventral underwing lining: softer contrast & warmer downy bounce vs. crisp dorsal coverts
if ( owlPlumage.underwingFactor > 0.01 && uOwlUnderwingDarken > 0.0 ) {
  vec3 owlUnderwingBase = mix( diffuseColor.rgb, vec3( 0.74, 0.70, 0.66 ), 0.36 );
  diffuseColor.rgb = mix( diffuseColor.rgb, owlUnderwingBase * ( 1.0 - uOwlUnderwingDarken ), owlPlumage.underwingFactor );
}
`;

const FRAG_ROUGHNESS_GLSL = /* glsl */ `
#include <roughnessmap_fragment>
// Dark espresso markings & glossy feather rachis have tighter silk sheen; snow-white down stays velvety matte
float owlRoughLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
float owlTargetRough = mix( uOwlRoughnessRange.x, uOwlRoughnessRange.y, smoothstep( 0.08, 0.78, owlRoughLuma ) );
roughnessFactor = clamp( owlTargetRough - owlPlumage.barbHighlight * 0.06, 0.48, 0.98 );
`;

const FRAG_NORMAL_GLSL = /* glsl */ `
#include <normal_fragment_maps>
// Analytical screen-space derivative micro-barb normal perturbation (100% UV-seam-free & anti-aliased!)
{
  vec3 owlSurfPos = -vViewPosition;
  vec3 owlSigmaX = dFdx( owlSurfPos );
  vec3 owlSigmaY = dFdy( owlSurfPos );
  vec3 owlR1 = cross( owlSigmaY, normal );
  vec3 owlR2 = cross( normal, owlSigmaX );
  float owlDet = dot( owlSigmaX, owlR1 );
  float owlAbsDet = max( abs( owlDet ), 1e-6 );
  float owlSign = owlDet < 0.0 ? -1.0 : 1.0;

  float owlFootprint = length( fwidth( vOwlLocalPos ) );
  float owlAaWeight = 1.0 / ( 1.0 + owlFootprint * 85.0 );

  vec3 owlGrad = ( owlSign / owlAbsDet ) * ( dFdx( owlPlumage.microHeight ) * owlR1 + dFdy( owlPlumage.microHeight ) * owlR2 );
  float owlGradLen = length( owlGrad );
  float owlMaxSlope = 0.48 / max( uOwlFeatherDepth, 1e-4 );
  if ( owlGradLen > owlMaxSlope ) {
    owlGrad *= owlMaxSlope / owlGradLen;
  }
  normal = normalize( normal - owlGrad * ( uOwlFeatherDepth * 1.18 * owlAaWeight ) );
}
`;

const FRAG_EMISSIVE_GLSL = /* glsl */ `
#include <emissivemap_fragment>
// Sculpted wrapped directional plumage micro-lighting driven by the FULL perturbed normal
// (Sobel tangent-space normalMap + analytical micro-barb relief) so every feather vane pops in 3D!
{
  float owlCombinedAo = clamp( owlPlumage.cavityAo * owlPlumage.seamAo, 0.18, 1.08 );
  vec3 owlN = normalize( normal );
  vec3 owlViewDir = normalize( vViewPosition );

  // 1) Cool winter twilight moonlight directional wrap shading (reveals feather ridges & crevices!)
  float owlMoonDot = dot( owlN, normalize( vOwlMoonDirView ) );
  float owlMoonWrap = clamp( ( owlMoonDot + 0.36 ) / 1.36, 0.0, 1.0 );
  vec3 owlCoolShadow = vec3( 0.56, 0.64, 0.78 );
  vec3 owlMoonTint = mix( owlCoolShadow, vec3( 1.06, 1.08, 1.12 ), owlMoonWrap );

  // 2) Warm golden streetlamp uplight rising from the lantern globe directly beneath the owl's talons
  float owlLanternDot = clamp( dot( owlN, normalize( vOwlLanternDirView ) ), 0.0, 1.0 );
  float owlLanternWrap = pow( owlLanternDot, 1.25 );

  // Modulate base ambient emissive by directional form + cavity AO (eliminates flat white washout!)
  totalEmissiveRadiance *= owlMoonTint * mix( 0.24, 1.12, owlCombinedAo );

  // Inject subtle directional albedo-tinted micro-relief bounce so normal/barb detail reads crisply
  float owlLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
  vec3 owlDirectMicroLift = diffuseColor.rgb * ( owlMoonWrap * 0.11 * owlCombinedAo );
  vec3 owlWarmUnderGlow = diffuseColor.rgb * vec3( 1.0, 0.74, 0.42 ) * ( owlLanternWrap * 0.22 * owlCombinedAo );

  // 3) Dual-temperature velvety grazing-angle Snowy Owl feather rim scattering
  float owlNdotV = clamp( dot( owlN, owlViewDir ), 0.0, 1.0 );
  float owlVelvetRim = pow( 1.0 - owlNdotV, 2.45 );
  vec3 owlWN = normalize( vOwlWorldNormal );
  float owlSkyRim = smoothstep( -0.18, 0.74, owlWN.y );
  float owlLanternRim = smoothstep( 0.20, -0.78, owlWN.y );
  float owlSheenMask = ( 0.40 + 0.60 * smoothstep( 0.12, 0.78, owlLuma ) )
    * ( 0.68 + 0.32 * owlPlumage.barbHighlight )
    * owlCombinedAo;

  vec3 owlTwilightRimColor = vec3( 0.58, 0.74, 1.00 );
  vec3 owlLanternRimColor = vec3( 1.00, 0.74, 0.42 );
  float owlRimScale = uOwlSheenStrength * ( 0.45 + 0.55 * uOwlTwilightStrength );

  totalEmissiveRadiance += owlDirectMicroLift
    + owlWarmUnderGlow * ( 0.45 + 0.55 * uOwlTwilightStrength )
    + owlTwilightRimColor * owlVelvetRim * owlSkyRim * owlSheenMask * owlRimScale
    + owlLanternRimColor * owlVelvetRim * owlLanternRim * owlSheenMask * ( owlRimScale * 0.85 );
}
`;

/**
 * Pure shader patching function extending Three.js `MeshStandardMaterial` vertex & fragment shaders
 * with seamless micro-feather normal perturbation, cavity AO, anti-clipping root tuck, and dual-temperature
 * velvety rim scattering. Validates every `#include` anchor explicitly.
 */
export function patchStandardShaderForOwlPlumage(
  vertexShader: string,
  fragmentShader: string,
): OwlPlumagePatchResult {
  const requiredVertAnchors = [
    '#include <common>',
    '#include <begin_vertex>',
    '#include <worldpos_vertex>',
  ];
  for (const anchor of requiredVertAnchors) {
    if (!vertexShader.includes(anchor)) {
      throw new Error(`Missing required Three.js vertex shader anchor: ${anchor}`);
    }
  }

  const requiredFragAnchors = [
    '#include <common>',
    '#include <color_fragment>',
    '#include <roughnessmap_fragment>',
    '#include <normal_fragment_maps>',
    '#include <emissivemap_fragment>',
  ];
  for (const anchor of requiredFragAnchors) {
    if (!fragmentShader.includes(anchor)) {
      throw new Error(`Missing required Three.js fragment shader anchor: ${anchor}`);
    }
  }

  const patchedVertex = vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEADER_GLSL}`)
    .replace('#include <begin_vertex>', VERT_BEGIN_GLSL)
    .replace('#include <worldpos_vertex>', VERT_WORLD_GLSL);

  const patchedFragment = fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_HEADER_GLSL}`)
    .replace('#include <color_fragment>', FRAG_COLOR_GLSL)
    .replace('#include <roughnessmap_fragment>', FRAG_ROUGHNESS_GLSL)
    .replace('#include <normal_fragment_maps>', FRAG_NORMAL_GLSL)
    .replace('#include <emissivemap_fragment>', FRAG_EMISSIVE_GLSL);

  return {
    vertexShader: patchedVertex,
    fragmentShader: patchedFragment,
  };
}

/**
 * Attaches the custom Snowy Owl plumage shader extension onto a `MeshStandardMaterial`
 * while preserving full PBR lighting, shadows, environment reflections, and tone mapping.
 */
export function applyOwlPlumageShader(
  material: THREE.MeshStandardMaterial,
  region: OwlPlumageRegion,
  heightMap: THREE.Texture,
): OwlPlumageUniformHandle {
  const cfg = getOwlPlumageShaderConfig(region);
  const handle: OwlPlumageUniformHandle = {
    uTime: { value: 0 },
    uTwilightStrength: { value: 1 },
  };

  material.customProgramCacheKey = () => `snowy-owl-plumage-v1-${region}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOwlRegionId = { value: cfg.regionId };
    shader.uniforms.uOwlFeatherDepth = { value: cfg.featherDepth };
    shader.uniforms.uOwlMicroBarbFreq = { value: cfg.microBarbFreq };
    shader.uniforms.uOwlShingleFreq = { value: cfg.shingleFreq };
    shader.uniforms.uOwlCavityStrength = { value: cfg.cavityStrength };
    shader.uniforms.uOwlSheenStrength = { value: cfg.sheenStrength };
    shader.uniforms.uOwlSeamOcclude = { value: cfg.seamOcclude };
    shader.uniforms.uOwlUnderwingDarken = { value: cfg.underwingDarken };
    shader.uniforms.uOwlRootTuckDepth = { value: cfg.rootTuckDepth };
    shader.uniforms.uOwlRoughnessRange = {
      value: new THREE.Vector2(cfg.roughnessRange[0], cfg.roughnessRange[1]),
    };
    shader.uniforms.uOwlHeightMap = { value: heightMap };
    shader.uniforms.uOwlTime = handle.uTime;
    shader.uniforms.uOwlTwilightStrength = handle.uTwilightStrength;

    const patched = patchStandardShaderForOwlPlumage(
      shader.vertexShader,
      shader.fragmentShader,
    );
    shader.vertexShader = patched.vertexShader;
    shader.fragmentShader = patched.fragmentShader;
  };
  material.needsUpdate = true;

  return handle;
}
