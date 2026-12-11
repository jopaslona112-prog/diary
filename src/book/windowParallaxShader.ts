import * as THREE from 'three';

export type WindowParallaxKind = 'back-courtyard' | 'right-street';

export interface WindowParallaxMaterialOptions {
  kind: WindowParallaxKind;
  colorMap: THREE.Texture;
  textureWidth: number;
  textureHeight: number;
  /** Maximum UV parallax amplitude across the full [0..1] depth range */
  parallaxScale?: number;
  /** Subtle optical unsharp micro-detail gain [0..0.45] */
  sharpenStrength?: number;
  /** Subtle local micro-contrast & warm evening window luminescence boost [0..0.25] */
  clarityBoost?: number;
  /** Depth-weighted atmospheric aerial haze strength [0..0.28] */
  depthHazeStrength?: number;
  /** Initial atmospheric haze color */
  depthHazeColor?: number;
  /** Initial overall tint color (white = neutral, crimson = Blood Moon) */
  tintColor?: number;
  /** True on CPU software WebGL (SwiftShader) to avoid per-fragment loop stalls while preserving identical parallax */
  isSoftwareGl?: boolean;
}

export interface WindowParallaxMaterialRig {
  material: THREE.ShaderMaterial;
  depthTexture: THREE.DataTexture;
  setTintHex: (hex: number) => void;
  setDepthHaze: (hex: number, strength: number) => void;
  setParallaxShift: (nx: number, ny: number) => void;
  setTime: (elapsedSec: number) => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the semantic 2.5D nearness / height field [0..1] (0 = deepest winter sky,
 * 1 = closest foreground snow) for Window 1's 16:9 Russian winter courtyard panorama.
 *
 * Depth hierarchy:
 *   sky (~0.06..0.14) < distant left wing (~0.26) < 3-story brick apartment facade (~0.44..0.50)
 *   < tall snow-laden spruce tree (~0.78..0.84) < foreground courtyard snow ramp (~0.52..0.97)
 */
export function evaluateBackCourtyardDepth(u: number, vTop: number): number {
  const cu = clamp01(u);
  const cv = clamp01(vTop);

  // 1. Far winter twilight sky baseline
  let depth = lerp(0.05, 0.14, clamp01(cv / 0.34));

  // 2. Distant left courtyard passage & neighboring wing (u < 0.16)
  const leftWingMask = (1 - smoothstep(0.11, 0.21, cu)) * smoothstep(0.24, 0.33, cv) * (1 - smoothstep(0.68, 0.76, cv));
  depth = Math.max(depth, lerp(0.08, 0.28, leftWingMask));

  // 3. Main 3-story brick apartment building facade (u in 0.14..1.0, vTop in 0.27..0.72)
  const roofEdgeV = cu < 0.40 ? lerp(0.31, 0.27, clamp01((cu - 0.14) / 0.26)) : lerp(0.27, 0.30, clamp01((cu - 0.40) / 0.60));
  const facadeVert = smoothstep(roofEdgeV - 0.025, roofEdgeV + 0.03, cv) * (1 - smoothstep(0.69, 0.75, cv));
  const facadeHoriz = smoothstep(0.11, 0.19, cu);
  const facadeMask = facadeVert * facadeHoriz;
  if (facadeMask > 0.001) {
    // Subtle 3D balcony bay relief across the facade windows
    const bayRelief = Math.max(0, Math.sin((cu - 0.41) * Math.PI * 6.5)) * 0.055;
    const facadeDepth = 0.44 + bayRelief;
    depth = Math.max(depth, lerp(depth, facadeDepth, facadeMask));
  }

  // 4. Sweeping snow-covered courtyard ground plane ramping smoothly toward the foreground
  if (cv > 0.68) {
    const groundT = clamp01((cv - 0.68) / 0.32);
    const groundDepth = lerp(0.47, 0.97, Math.pow(groundT, 0.86));
    depth = Math.max(depth, groundDepth);
  }

  // 5. Iconic tall snow-laden evergreen spruce tree standing boldly IN FRONT of the brick building
  //    (peaks around u = 0.305, tapering conically from top tip v=0.05 to wide boughs at v=0.73)
  const spruceVert = smoothstep(0.04, 0.14, cv) * (1 - smoothstep(0.71, 0.80, cv));
  if (spruceVert > 0.001) {
    const treeProgress = clamp01((cv - 0.05) / 0.68);
    const halfWidth = lerp(0.018, 0.105, Math.pow(treeProgress, 0.82));
    const dx = Math.abs(cu - 0.305);
    const spruceBody = (1 - smoothstep(halfWidth * 0.45, halfWidth * 1.18, dx)) * spruceVert;
    const boughCrown = 0.76 + 0.08 * Math.exp(-Math.pow(dx / Math.max(0.02, halfWidth), 2));
    depth = lerp(depth, Math.max(depth, boughCrown), spruceBody);
  }

  return clamp01(depth);
}

/**
 * Piecewise roofline curve (normalized top-down vTop in [0..1]) for the Nano Banana 3
 * 16:9 Window 2 winter courtyard panorama (`/src/assets/images/window_two_courtyard_hd_*.jpg`).
 */
export function evaluateRightStreetHdRooflineV(u: number): number {
  const cu = clamp01(u);
  if (cu < 0.175) {
    // Left snow-roofed wooden shed
    return lerp(0.37, 0.48, cu / 0.175);
  }
  if (cu < 0.372) {
    // Near 5-story white Soviet panel end wall rising to front parapet peak
    return lerp(0.215, 0.160, (cu - 0.175) / (0.372 - 0.175));
  }
  if (cu < 0.595) {
    // Long receding 5-story apartment facade sloping toward the glowing lamp-lined street
    return lerp(0.160, 0.475, (cu - 0.372) / (0.595 - 0.372));
  }
  // Distant treeline & horizon right of the receding street
  return lerp(0.495, 0.555, (cu - 0.595) / 0.405);
}

/**
 * Evaluates the semantic 2.5D nearness / height field [0..1] (0 = deepest winter sky,
 * 1 = closest foreground snow & road) for Window 2's Nano Banana 3 16:9 winter courtyard.
 *
 * Depth hierarchy:
 *   sky (~0.04..0.12) < far street vanishing point & treeline (~0.24..0.34)
 *   < receding 5-story apartment building (0.32 far -> 0.70 near corner)
 *   < right bare trees & rail (~0.56..0.64) < left snow-roofed wooden shed (~0.85)
 *   < foreground curving snow road & drifts (0.34 far -> 0.98 bottom)
 */
export function evaluateRightStreetDepth(u: number, vTop: number): number {
  const cu = clamp01(u);
  const cv = clamp01(vTop);

  // 1. Deep cobalt twilight sky
  let depth = lerp(0.04, 0.13, clamp01(cv / 0.52));

  // 2. Distant horizon treeline & receding streetlamp corridor (u > 0.58)
  const horizonMask = smoothstep(0.56, 0.64, cu) * smoothstep(0.44, 0.56, cv) * (1 - smoothstep(0.62, 0.68, cv));
  depth = Math.max(depth, lerp(depth, 0.27, horizonMask));

  // 3. Receding 5-story white Soviet panel apartment block (u in 0.17..0.60)
  const roofV = evaluateRightStreetHdRooflineV(cu);
  const bldgVert = smoothstep(roofV - 0.022, roofV + 0.028, cv) * (1 - smoothstep(0.65, 0.71, cv));
  const bldgHoriz = smoothstep(0.155, 0.185, cu) * (1 - smoothstep(0.575, 0.615, cu));
  const bldgMask = bldgVert * bldgHoriz;
  if (bldgMask > 0.001) {
    // True perspective depth ramp: near building corner at u=0.37 is closest (0.70), receding to 0.30 at far end u=0.60
    const bldgDepth =
      cu <= 0.372
        ? lerp(0.62, 0.70, clamp01((cu - 0.17) / 0.202))
        : lerp(0.70, 0.30, clamp01((cu - 0.372) / 0.228));
    depth = Math.max(depth, lerp(depth, bldgDepth, bldgMask));
  }

  // 4. Right-flank tall bare winter trees & foreground metal pipe railing (u > 0.79)
  const rightTreeMask = smoothstep(0.78, 0.87, cu) * smoothstep(0.16, 0.30, cv) * (1 - smoothstep(0.64, 0.72, cv));
  if (rightTreeMask > 0.001) {
    const treeDepth = lerp(0.46, 0.64, clamp01((cu - 0.78) / 0.22));
    depth = Math.max(depth, lerp(depth, treeDepth, rightTreeMask));
  }

  // 5. Left foreground snow-roofed wooden shed (u < 0.19, vTop in 0.36..0.73)
  const shedMask =
    (1 - smoothstep(0.145, 0.198, cu)) *
    smoothstep(0.35, 0.42, cv) *
    (1 - smoothstep(0.71, 0.78, cv));
  if (shedMask > 0.001) {
    depth = lerp(depth, Math.max(depth, 0.85), shedMask);
  }

  // 6. Sweeping snow-packed road & foreground right snowbank ramp (continuous perspective depth!)
  //    Ground line starts around v=0.665 on left, dips slightly to v=0.620 at the street vanishing point (u=0.655)
  const groundStartV =
    cu < 0.655
      ? lerp(0.668, 0.620, clamp01(cu / 0.655))
      : lerp(0.620, 0.635, clamp01((cu - 0.655) / 0.345));
  if (cv > groundStartV - 0.015) {
    const gt = clamp01((cv - groundStartV) / (1.0 - groundStartV));
    const groundBlend = smoothstep(groundStartV - 0.018, groundStartV + 0.025, cv);
    const farGroundDepth = cu < 0.37 ? 0.64 : lerp(0.64, 0.31, clamp01((cu - 0.37) / 0.30));
    const groundDepth = lerp(farGroundDepth, 0.98, Math.pow(gt, 0.78));
    depth = Math.max(depth, lerp(depth, groundDepth, groundBlend));
  }

  return clamp01(depth);
}

/**
 * Generates a softly Gaussian-filtered 256×144 linear `DataTexture` storing the semantic 2.5D
 * depth field in its R channel so GPU Parallax Occlusion Mapping silhouettes glide cleanly
 * without stair-stepping or tearing.
 */
export function createWindowDepthTexture(kind: WindowParallaxKind): THREE.DataTexture {
  const width = 256;
  const height = 144;
  const raw = new Float32Array(width * height);
  const evalFn = kind === 'back-courtyard' ? evaluateBackCourtyardDepth : evaluateRightStreetDepth;

  for (let y = 0; y < height; y++) {
    // WebGL DataTexture flipY defaults to false -> row 0 is v=0 (bottom), row height-1 is v=1 (top)
    const vTop = 1 - y / (height - 1);
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      raw[rowOff + x] = evalFn(u, vTop);
    }
  }

  // Two-pass separable 5-tap Gaussian blur to ensure silky-smooth POM height gradients
  const tmp = new Float32Array(width * height);
  const smooth = new Float32Array(width * height);
  const weights = [0.12, 0.22, 0.32, 0.22, 0.12];

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        acc += raw[rowOff + sx] * weights[k + 2];
      }
      tmp[rowOff + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -2; k <= 2; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        acc += tmp[sy * width + x] * weights[k + 2];
      }
      smooth[rowOff + x] = acc;
    }
  }

  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const byte = Math.max(0, Math.min(255, Math.round(smooth[i] * 255)));
    const o = i * 4;
    data[o] = byte;
    data[o + 1] = byte;
    data[o + 2] = byte;
    data[o + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure clamp helper for interactive normalized parallax input vectors [-1..+1].
 */
export function clampParallaxVector(nx: number, ny: number): [number, number] {
  const cx = Number.isFinite(nx) ? Math.max(-1, Math.min(1, nx)) : 0;
  const cy = Number.isFinite(ny) ? Math.max(-1, Math.min(1, ny)) : 0;
  return [cx, cy];
}

const WINDOW_PARALLAX_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WINDOW_PARALLAX_FRAGMENT_SHADER_GPU = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uTexelSize;
  uniform vec2 uParallaxShift;
  uniform float uParallaxScale;
  uniform float uSharpenStrength;
  uniform float uClarityBoost;
  uniform vec3 uTintColor;
  uniform vec3 uDepthHazeColor;
  uniform float uDepthHazeStrength;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    // 1. Sample semantic 2.5D depth field purely for volumetric aerial perspective,
    //    edge-aware optical sharpening, and ultra-subtle open-sky-only cloud parallax.
    //    Buildings & rooflines stay 100% geometrically RIGID (zero rubber-sheet warping/swimming!).
    float depth = texture2D(uDepthMap, vUv).r;

    // Strictly restrict micro sky-drift to open sky far above roofs (depth < 0.16)
    float skyOnlyMask = smoothstep(0.16, 0.06, depth);
    float edgeDamp =
      smoothstep(0.0, 0.08, vUv.x) *
      smoothstep(0.0, 0.08, 1.0 - vUv.x) *
      smoothstep(0.0, 0.08, vUv.y) *
      smoothstep(0.0, 0.08, 1.0 - vUv.y);
    vec2 skyDrift = -vec2(uParallaxShift.x, uParallaxShift.y * 0.55) * (uParallaxScale * skyOnlyMask * edgeDamp);
    vec2 uv = clamp(vUv + skyDrift, vec2(0.002), vec2(0.998));

    // 2. Sample ultra-HD panorama + 5-tap Laplacian optical micro-sharpening (unsharp mask)
    vec4 centerSample = texture2D(uColorMap, uv);
    float alpha = centerSample.a;
    if (alpha < 0.004) discard;

    vec3 col = centerSample.rgb;
    if (uSharpenStrength > 0.001) {
      vec3 cN = texture2D(uColorMap, clamp(uv + vec2(0.0, uTexelSize.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 cS = texture2D(uColorMap, clamp(uv - vec2(0.0, uTexelSize.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 cE = texture2D(uColorMap, clamp(uv + vec2(uTexelSize.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
      vec3 cW = texture2D(uColorMap, clamp(uv - vec2(uTexelSize.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
      vec3 blur = (cN + cS + cE + cW) * 0.25;
      float detailWeight = mix(0.25, 1.0, smoothstep(0.14, 0.52, depth));
      vec3 detail = clamp(col - blur, vec3(-0.15), vec3(0.15));
      col = max(vec3(0.0), col + detail * (uSharpenStrength * detailWeight));
    }

    // 3. Subtle optical micro-contrast & crisp evening highlight clarity
    if (uClarityBoost > 0.001) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 contrastCol = (col - 0.36) * (1.0 + uClarityBoost * 0.52) + 0.36;
      col = max(vec3(0.0), mix(col, contrastCol, 0.72));
      col *= 1.0 + smoothstep(0.45, 0.90, lum) * uClarityBoost * 0.16;
    }

    // 4. Depth-aware volumetric winter atmospheric perspective (mist increases naturally with distance)
    float farness = clamp(1.0 - depth, 0.0, 1.0);
    float aerialMix = pow(farness, 1.65) * uDepthHazeStrength;
    col = mix(col, uDepthHazeColor, aerialMix);

    // 5. Delicate living shimmer & warm luminescence on glowing evening apartment windows & streetlamps
    float warmness = max(0.0, (col.r - col.b) * 1.65 - 0.12) * smoothstep(0.22, 0.72, col.r);
    float twinkle = 1.0 + sin(uTime * 2.1 + uv.x * 19.0 + uv.y * 11.0) * 0.032 * warmness;
    col += vec3(1.0, 0.76, 0.42) * (warmness * uClarityBoost * 0.28);
    col *= twinkle;

    // 6. Apply lighting-mood / Blood Moon tint and standard Three.js ACES + sRGB output pipeline
    col *= uTintColor;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WINDOW_PARALLAX_FRAGMENT_SHADER_SW = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uParallaxShift;
  uniform float uParallaxScale;
  uniform float uClarityBoost;
  uniform vec3 uTintColor;
  uniform vec3 uDepthHazeColor;
  uniform float uDepthHazeStrength;
  uniform float uTime;

  varying vec2 vUv;

  void main() {
    float depth = texture2D(uDepthMap, vUv).r;
    float skyOnlyMask = smoothstep(0.16, 0.06, depth);
    float edgeDamp =
      smoothstep(0.0, 0.08, vUv.x) *
      smoothstep(0.0, 0.08, 1.0 - vUv.x) *
      smoothstep(0.0, 0.08, vUv.y) *
      smoothstep(0.0, 0.08, 1.0 - vUv.y);
    vec2 skyDrift = -vec2(uParallaxShift.x, uParallaxShift.y * 0.55) * (uParallaxScale * skyOnlyMask * edgeDamp);
    vec2 uv = clamp(vUv + skyDrift, vec2(0.002), vec2(0.998));

    vec4 centerSample = texture2D(uColorMap, uv);
    float alpha = centerSample.a;
    if (alpha < 0.004) discard;

    vec3 col = centerSample.rgb;
    if (uClarityBoost > 0.001) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 contrastCol = (col - 0.36) * (1.0 + uClarityBoost * 0.52) + 0.36;
      col = max(vec3(0.0), mix(col, contrastCol, 0.72));
      col *= 1.0 + smoothstep(0.45, 0.90, lum) * uClarityBoost * 0.16;
    }

    float farness = clamp(1.0 - depth, 0.0, 1.0);
    col = mix(col, uDepthHazeColor, pow(farness, 1.65) * uDepthHazeStrength);

    float warmness = max(0.0, (col.r - col.b) * 1.65 - 0.12) * smoothstep(0.22, 0.72, col.r);
    col += vec3(1.0, 0.76, 0.42) * (warmness * uClarityBoost * 0.28);
    col *= 1.0 + sin(uTime * 2.1 + uv.x * 19.0 + uv.y * 11.0) * 0.032 * warmness;
    col *= uTintColor;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds an architecturally rigid HD optical-clarity + depth-aware volumetric winter atmosphere
 * `ShaderMaterial` for exterior window panoramas. Buildings never warp or swim; depth parallax
 * comes from true rigid 3D scene layers + ultra-subtle open-sky drift.
 */
export function createWindowParallaxMaterial(
  options: WindowParallaxMaterialOptions,
): WindowParallaxMaterialRig {
  const depthTexture = createWindowDepthTexture(options.kind);
  const tintColor = new THREE.Color(options.tintColor ?? 0xffffff);
  const depthHazeColor = new THREE.Color(options.depthHazeColor ?? 0x264b84);

  const uniforms = {
    uColorMap: { value: options.colorMap },
    uDepthMap: { value: depthTexture },
    uTexelSize: {
      value: new THREE.Vector2(
        1 / Math.max(1, options.textureWidth),
        1 / Math.max(1, options.textureHeight),
      ),
    },
    uParallaxShift: { value: new THREE.Vector2(0, 0) },
    uParallaxScale: { value: options.parallaxScale ?? 0.006 },
    uSharpenStrength: { value: options.sharpenStrength ?? 0.30 },
    uClarityBoost: { value: options.clarityBoost ?? 0.10 },
    uTintColor: { value: tintColor },
    uDepthHazeColor: { value: depthHazeColor },
    uDepthHazeStrength: { value: options.depthHazeStrength ?? 0.14 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WINDOW_PARALLAX_VERTEX_SHADER,
    fragmentShader: options.isSoftwareGl
      ? WINDOW_PARALLAX_FRAGMENT_SHADER_SW
      : WINDOW_PARALLAX_FRAGMENT_SHADER_GPU,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });

  return {
    material,
    depthTexture,
    setTintHex: (hex: number) => {
      uniforms.uTintColor.value.setHex(hex);
    },
    setDepthHaze: (hex: number, strength: number) => {
      uniforms.uDepthHazeColor.value.setHex(hex);
      uniforms.uDepthHazeStrength.value = strength;
    },
    setParallaxShift: (nx: number, ny: number) => {
      const [cx, cy] = clampParallaxVector(nx, ny);
      uniforms.uParallaxShift.value.set(cx, cy);
    },
    setTime: (elapsedSec: number) => {
      uniforms.uTime.value = elapsedSec;
    },
  };
}
