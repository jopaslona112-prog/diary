import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePerformanceBudget,
  detectPerformanceTier,
  resolveGraphicsQualityBudget,
} from './performanceProfile';

test('detectPerformanceTier identifies software WebGL, mobile phones, and desktop GPUs accurately', () => {
  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: true,
      viewportWidth: 1440,
      viewportHeight: 900,
      hasCoarsePointer: false,
      maxTouchPoints: 0,
      hardwareConcurrency: 16,
    }),
    'software',
  );

  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      viewportWidth: 390,
      viewportHeight: 844,
      hasCoarsePointer: true,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    }),
    'mobile',
  );

  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      viewportWidth: 844,
      viewportHeight: 390,
      hasCoarsePointer: true,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
    }),
    'mobile',
  );

  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      viewportWidth: 1440,
      viewportHeight: 900,
      hasCoarsePointer: false,
      maxTouchPoints: 0,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    }),
    'desktop',
  );

  // Narrow split-screen desktop preview iframe must keep desktop MSAA and sharpness
  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      viewportWidth: 600,
      viewportHeight: 740,
      hasCoarsePointer: false,
      maxTouchPoints: 0,
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    }),
    'desktop',
  );

  // Touchscreen desktop laptop with mouse in a split-screen pane must keep desktop MSAA
  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      viewportWidth: 820,
      viewportHeight: 620,
      hasCoarsePointer: false,
      maxTouchPoints: 10,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    }),
    'desktop',
  );
});

test('mobile performance budget meaningfully cuts pixel ratio, shadows, texture load, and particles while preserving visuals', () => {
  const mobile = computePerformanceBudget('mobile', 3.0, 16);
  const desktop = computePerformanceBudget('desktop', 3.0, 16);
  const software = computePerformanceBudget('software', 2.0, 16);

  assert.equal(mobile.isMobile, true);
  assert.ok(mobile.pixelRatio <= 1.35, `mobile DPR should stay <= 1.35 (got ${mobile.pixelRatio})`);
  assert.equal(mobile.antialias, false, 'mobile should skip heavy MSAA resolve on tiled GPUs');
  assert.equal(mobile.enableShadows, true, 'mobile keeps primary book shadow for depth');
  assert.equal(mobile.shadowMapType, 'pcf', 'mobile uses lightweight PCF shadow sampling');
  assert.ok(mobile.keyShadowMapSize <= 1024, 'mobile key shadow map stays <= 1024');
  assert.equal(mobile.enableTroySpotShadow, false, 'mobile skips secondary Troy SpotLight shadow pass');
  assert.equal(mobile.enableDetailedPropShadows, false, 'mobile skips tiny botanical/wire shadow casters');
  assert.equal(mobile.useLightPanoramaShader, true, 'mobile skips 4-tap Laplacian panorama sharpening');
  assert.equal(mobile.useCompactPanoramaResolution, true, 'mobile uses compact panorama resolution');
  assert.equal(mobile.enableSecondaryFillLights, false, 'mobile trims redundant PBR PointLights');
  assert.ok(mobile.backWindowSnowCount < desktop.backWindowSnowCount);
  assert.ok(mobile.indoorDustCount < desktop.indoorDustCount);
  assert.ok(mobile.chromaKeyMaxDim <= 512);

  assert.equal(desktop.pixelRatio, 2);
  assert.equal(desktop.antialias, true);
  assert.equal(desktop.enableTroySpotShadow, true);
  assert.equal(desktop.troyShadowMapSize, 1024);

  assert.equal(software.pixelRatio, 1);
  assert.equal(software.enableShadows, false);
});

test('resolveGraphicsQualityBudget honors auto, high, and eco overrides while keeping software WebGL safe', () => {
  const autoDesktop = resolveGraphicsQualityBudget('auto', 'desktop', 2, 16);
  const highOnMobile = resolveGraphicsQualityBudget('high', 'mobile', 2, 16);
  const ecoOnDesktop = resolveGraphicsQualityBudget('eco', 'desktop', 2, 16);
  const highOnSoftware = resolveGraphicsQualityBudget('high', 'software', 2, 16);

  assert.equal(autoDesktop.pixelRatio, 2);
  assert.equal(autoDesktop.enableShadows, true);

  assert.equal(highOnMobile.tier, 'desktop');
  assert.equal(highOnMobile.pixelRatio, 2);
  assert.equal(highOnMobile.enableShadows, true);

  assert.equal(ecoOnDesktop.pixelRatio, 1);
  assert.equal(ecoOnDesktop.enableShadows, false);

  assert.equal(highOnSoftware.tier, 'software');
  assert.equal(highOnSoftware.pixelRatio, 1);
  assert.equal(highOnSoftware.enableShadows, false);
});
