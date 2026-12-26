export type PerformanceTier = 'software' | 'mobile' | 'desktop';
export type GraphicsQualityMode = 'auto' | 'high' | 'eco';

const GRAPHICS_QUALITY_STORAGE_KEY = 'diary-graphics-quality';

export interface PerformanceDetectionInput {
  isSoftwareGl: boolean;
  viewportWidth: number;
  viewportHeight: number;
  hasCoarsePointer: boolean;
  maxTouchPoints: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  userAgent?: string;
}

export interface ScenePerformanceBudget {
  tier: PerformanceTier;
  isMobile: boolean;
  isSoftwareGl: boolean;
  pixelRatio: number;
  antialias: boolean;
  enableShadows: boolean;
  shadowMapType: 'pcf-soft' | 'pcf';
  keyShadowMapSize: number;
  enableTroySpotShadow: boolean;
  troyShadowMapSize: number;
  enableDetailedPropShadows: boolean;
  maxAnisotropy: number;
  useLightPanoramaShader: boolean;
  useCompactPanoramaResolution: boolean;
  chromaKeyMaxDim: number;
  backWindowSnowCount: number;
  rightWindowSnowCount: number;
  indoorDustCount: number;
  domeSnowCount: number;
  enableSecondaryFillLights: boolean;
  pointerHoverThrottleMs: number;
}

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|Opera Mini/i;

/**
 * Classifies the runtime into `'software' | 'mobile' | 'desktop'` strictly from
 * rendering/device capability signals so mobile GPUs stay smooth without degrading desktop.
 */
export function detectPerformanceTier(input: PerformanceDetectionInput): PerformanceTier {
  if (input.isSoftwareGl) {
    return 'software';
  }

  const minDim = Math.min(input.viewportWidth, input.viewportHeight);
  const maxDim = Math.max(input.viewportWidth, input.viewportHeight);
  const uaMobile = Boolean(input.userAgent && MOBILE_UA_RE.test(input.userAgent));
  // Only primary coarse-pointer (phone/tablet) devices count as handhelds; narrow
  // desktop split-screen panes and fine-pointer touch laptops still have desktop GPUs
  // and must keep MSAA antialiasing and full-resolution textures.
  const touchHandheld =
    input.hasCoarsePointer && (minDim <= 900 || maxDim <= 1180);
  const lowEndHardware =
    (typeof input.deviceMemoryGb === 'number' && input.deviceMemoryGb > 0 && input.deviceMemoryGb <= 2) ||
    (typeof input.hardwareConcurrency === 'number' &&
      input.hardwareConcurrency > 0 &&
      input.hardwareConcurrency <= 2) ||
    (input.hasCoarsePointer &&
      typeof input.deviceMemoryGb === 'number' &&
      input.deviceMemoryGb > 0 &&
      input.deviceMemoryGb <= 4);

  if (uaMobile || touchHandheld || lowEndHardware) {
    return 'mobile';
  }

  return 'desktop';
}

/**
 * Computes calibrated WebGL rendering, shadow, texture, lighting, and particle budgets
 * for the detected performance tier.
 */
export function computePerformanceBudget(
  tier: PerformanceTier,
  devicePixelRatio: number = 1,
  maxHardwareAnisotropy: number = 8,
): ScenePerformanceBudget {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const safeAniso =
    Number.isFinite(maxHardwareAnisotropy) && maxHardwareAnisotropy >= 1
      ? maxHardwareAnisotropy
      : 1;

  if (tier === 'software') {
    return {
      tier: 'software',
      isMobile: false,
      isSoftwareGl: true,
      pixelRatio: 1,
      antialias: false,
      enableShadows: false,
      shadowMapType: 'pcf',
      keyShadowMapSize: 1024,
      enableTroySpotShadow: false,
      troyShadowMapSize: 512,
      enableDetailedPropShadows: false,
      maxAnisotropy: Math.min(safeAniso, 4),
      useLightPanoramaShader: true,
      useCompactPanoramaResolution: true,
      chromaKeyMaxDim: 512,
      backWindowSnowCount: 280,
      rightWindowSnowCount: 160,
      indoorDustCount: 160,
      domeSnowCount: 68,
      enableSecondaryFillLights: true,
      pointerHoverThrottleMs: 36,
    };
  }

  if (tier === 'mobile') {
    return {
      tier: 'mobile',
      isMobile: true,
      isSoftwareGl: false,
      // High-PPI phones have DPR 2-3; capping at 1.35 cuts fragment load ~2.2x while staying crisp
      pixelRatio: Math.min(safeDpr, 1.35),
      // Disabling MSAA on tiled mobile GPUs eliminates double-bandwidth resolve passes
      antialias: false,
      enableShadows: true,
      shadowMapType: 'pcf',
      keyShadowMapSize: 1024,
      // Skip the secondary real-time Troy SpotLight shadow pass on mobile (contact shadows stay active)
      enableTroySpotShadow: false,
      troyShadowMapSize: 512,
      // Skip shadow casting on 100+ tiny botanical leaves & birdcage wire ribs
      enableDetailedPropShadows: false,
      maxAnisotropy: Math.min(safeAniso, 4),
      // Skip extra 4-tap Laplacian fragment fetches over the full window panorama
      useLightPanoramaShader: true,
      useCompactPanoramaResolution: true,
      chromaKeyMaxDim: 512,
      backWindowSnowCount: 200,
      rightWindowSnowCount: 120,
      indoorDustCount: 100,
      domeSnowCount: 64,
      // Merge redundant PointLights so every PBR fragment evaluates fewer light loops
      enableSecondaryFillLights: false,
      pointerHoverThrottleMs: 48,
    };
  }

  return {
    tier: 'desktop',
    isMobile: false,
    isSoftwareGl: false,
    pixelRatio: Math.min(safeDpr, 2),
    antialias: true,
    enableShadows: true,
    shadowMapType: 'pcf-soft',
    keyShadowMapSize: 2048,
    enableTroySpotShadow: true,
    troyShadowMapSize: 1024,
    enableDetailedPropShadows: true,
    maxAnisotropy: Math.min(safeAniso, 16),
    useLightPanoramaShader: false,
    useCompactPanoramaResolution: false,
    chromaKeyMaxDim: 1024,
    backWindowSnowCount: 420,
    rightWindowSnowCount: 220,
    indoorDustCount: 240,
    domeSnowCount: 115,
    enableSecondaryFillLights: true,
    pointerHoverThrottleMs: 24,
  };
}

/**
 * Convenience browser helper that reads runtime device signals safely and returns
 * the matching scene performance budget.
 */
export function resolveBrowserPerformanceBudget(
  isSoftwareGl: boolean,
  viewportWidth: number,
  viewportHeight: number,
  maxHardwareAnisotropy: number,
): ScenePerformanceBudget {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  const hasCoarsePointer =
    hasWindow && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const maxTouchPoints = hasNavigator ? navigator.maxTouchPoints ?? 0 : 0;
  const hardwareConcurrency = hasNavigator ? navigator.hardwareConcurrency : undefined;
  const deviceMemoryGb = hasNavigator
    ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    : undefined;
  const userAgent = hasNavigator ? navigator.userAgent : undefined;
  const dpr = hasWindow ? window.devicePixelRatio || 1 : 1;

  const tier = detectPerformanceTier({
    isSoftwareGl,
    viewportWidth,
    viewportHeight,
    hasCoarsePointer,
    maxTouchPoints,
    hardwareConcurrency,
    deviceMemoryGb,
    userAgent,
  });

  return computePerformanceBudget(tier, dpr, maxHardwareAnisotropy);
}

/**
 * Loads the persisted graphics quality preference ('auto' | 'high' | 'eco') safely.
 */
export function loadSavedGraphicsQuality(): GraphicsQualityMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (raw === 'high' || raw === 'eco' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore sandboxed storage restrictions
  }
  return 'auto';
}

/**
 * Persists the user's graphics quality choice across sessions.
 */
export function saveGraphicsQuality(mode: GraphicsQualityMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

/**
 * Resolves the effective WebGL quality budget from the detected hardware tier and the
 * user's explicit quality preference ('auto' | 'high' | 'eco').
 * Software WebGL (headless/SwiftShader) always stays on the safe software budget.
 */
export function resolveGraphicsQualityBudget(
  qualityMode: GraphicsQualityMode,
  detectedTier: PerformanceTier,
  devicePixelRatio: number = 1,
  maxHardwareAnisotropy: number = 8,
): ScenePerformanceBudget {
  if (detectedTier === 'software') {
    return computePerformanceBudget('software', devicePixelRatio, maxHardwareAnisotropy);
  }

  if (qualityMode === 'high') {
    return computePerformanceBudget('desktop', devicePixelRatio, maxHardwareAnisotropy);
  }

  if (qualityMode === 'eco') {
    const ecoBase = computePerformanceBudget('mobile', Math.min(devicePixelRatio, 1.0), maxHardwareAnisotropy);
    return {
      ...ecoBase,
      pixelRatio: 1,
      enableShadows: false,
      enableTroySpotShadow: false,
      enableDetailedPropShadows: false,
    };
  }

  return computePerformanceBudget(detectedTier, devicePixelRatio, maxHardwareAnisotropy);
}
