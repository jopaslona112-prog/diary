import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIRD_FUR_SHELL_COUNT,
  BIRD_FUR_SPECIES_CONFIG,
  computeFeatherTipShimmerProfile,
  computeFurShellLayerMetrics,
  computePlumageIridescenceProfile,
  generateAnatomicalLegSpec,
  generateImbricatedFeatherPlacements,
  patchFeatherBladeTipShimmerShader,
  patchStandardShaderForBirdFurShells,
} from './windowBirdFurMath';

test('volumetric fur shell layers taper smoothly from opaque root to fine tips with increasing AO', () => {
  const root = computeFurShellLayerMetrics(0, BIRD_FUR_SHELL_COUNT);
  const mid = computeFurShellLayerMetrics(Math.floor(BIRD_FUR_SHELL_COUNT / 2), BIRD_FUR_SHELL_COUNT);
  const tip = computeFurShellLayerMetrics(BIRD_FUR_SHELL_COUNT - 1, BIRD_FUR_SHELL_COUNT);

  assert.equal(root.isBaseCore, true);
  assert.equal(root.h, 0);
  assert.equal(tip.h, 1);
  assert.equal(tip.isBaseCore, false);
  assert.ok(root.strandRadius > mid.strandRadius && mid.strandRadius > tip.strandRadius);
  assert.ok(root.aoFactor < mid.aoFactor && mid.aoFactor < tip.aoFactor);
  assert.ok(tip.extrusionFraction === 1 && root.extrusionFraction === 0);

  // All 3 bird species configure distinct fur profiles, iridescence & proper foot types
  assert.equal(BIRD_FUR_SPECIES_CONFIG.robin.footType, 'anisodactyl');
  assert.equal(BIRD_FUR_SPECIES_CONFIG.budgie.footType, 'zygodactyl');
  assert.equal(BIRD_FUR_SPECIES_CONFIG.cockatiel.footType, 'zygodactyl');
  assert.ok(BIRD_FUR_SPECIES_CONFIG.robin.furLength > BIRD_FUR_SPECIES_CONFIG.budgie.furLength);
  for (const species of ['robin', 'budgie', 'cockatiel'] as const) {
    const cfg = BIRD_FUR_SPECIES_CONFIG[species];
    assert.ok(cfg.iridescenceStrength > 0.15 && cfg.iridescenceStrength < 0.5);
    assert.ok(cfg.tipPearlStrength > 0.2 && cfg.tipPearlStrength < 0.5);
    assert.ok(cfg.tipVelvetStrength > 0.18 && cfg.tipVelvetStrength < 0.4);
    assert.notEqual(cfg.tipPearlColorA, cfg.tipPearlColorB);
    assert.ok(cfg.underbodyShadowStrength > 0.2 && cfg.underbodyShadowStrength <= 0.45);
    assert.notEqual(cfg.iridescencePrimaryHex, cfg.iridescenceSecondaryHex);
  }
});

test('plumage iridescence profiles differentiate species and give flight feathers stronger shimmer than soft body down', () => {
  for (const species of ['robin', 'budgie', 'cockatiel'] as const) {
    const body = computePlumageIridescenceProfile(species, 'body');
    const covert = computePlumageIridescenceProfile(species, 'covert');
    const primary = computePlumageIridescenceProfile(species, 'primary');

    assert.ok(primary.iridescence > covert.iridescence && covert.iridescence > body.iridescence);
    assert.ok(body.aoMapIntensity >= 0.78 && primary.aoMapIntensity >= 0.65);
    assert.ok(primary.thicknessRange[1] > primary.thicknessRange[0]);
  }
  // Budgie structural sky/cobalt plumage has stronger iridescence than Robin/Cockatiel
  assert.ok(
    computePlumageIridescenceProfile('budgie', 'primary').iridescence >
      computePlumageIridescenceProfile('robin', 'primary').iridescence,
  );
});

test('pearlescent and velvety feather-tip shimmer profiles calibrate species palettes and emphasize crest & flight tips', () => {
  for (const species of ['robin', 'budgie', 'cockatiel'] as const) {
    const body = computeFeatherTipShimmerProfile(species, 'body');
    const covert = computeFeatherTipShimmerProfile(species, 'covert');
    const secondary = computeFeatherTipShimmerProfile(species, 'secondary');
    const primary = computeFeatherTipShimmerProfile(species, 'primary');
    const crest = computeFeatherTipShimmerProfile(species, 'crest');

    assert.ok(crest.pearlStrength >= primary.pearlStrength && primary.pearlStrength > secondary.pearlStrength);
    assert.ok(secondary.pearlStrength > covert.pearlStrength && covert.pearlStrength > body.pearlStrength);
    assert.ok(primary.velvetStrength > 0.18 && primary.velvetStrength <= 0.42);
    assert.ok(crest.tipStartV < primary.tipStartV && primary.tipStartV < covert.tipStartV);
    assert.notEqual(primary.pearlColorAHex, primary.pearlColorBHex);
  }

  // Cockatiel crest & down feature signature powdery velvety tip sheen
  assert.ok(
    computeFeatherTipShimmerProfile('cockatiel', 'crest').velvetStrength >
      computeFeatherTipShimmerProfile('budgie', 'crest').velvetStrength,
  );
});

test('anatomical avian legs generate Z-stance joints and proper anisodactyl / zygodactyl perch wrap', () => {
  const perchR = 0.011;
  const robinLeg = generateAnatomicalLegSpec(1, 'anisodactyl', 0.056, 0.022, perchR);
  // Ankle sits cleanly behind hip & foot pad (authentic avian Z-stance)
  assert.ok(robinLeg.ankleJoint[2] < robinLeg.thighOrigin[2]);
  assert.ok(robinLeg.ankleJoint[2] < robinLeg.footPadOrigin[2]);
  // Anisodactyl: 3 front toes + 1 rear hallux
  assert.equal(robinLeg.toes.length, 4);
  assert.equal(robinLeg.toes.filter((t) => t.isFront).length, 3);
  assert.equal(robinLeg.toes.filter((t) => !t.isFront).length, 1);

  const parrotLeg = generateAnatomicalLegSpec(-1, 'zygodactyl', 0.048, 0.021, perchR);
  // Zygodactyl: 2 front toes + 2 rear toes
  assert.equal(parrotLeg.toes.length, 4);
  assert.equal(parrotLeg.toes.filter((t) => t.isFront).length, 2);
  assert.equal(parrotLeg.toes.filter((t) => !t.isFront).length, 2);

  // Every toe wraps downward around the perch and ends with a 3-point hooked claw
  for (const toe of [...robinLeg.toes, ...parrotLeg.toes]) {
    assert.ok(toe.points.length >= 4);
    assert.equal(toe.clawPoints.length, 3);
    const firstY = toe.points[0][1];
    const lastY = toe.points[toe.points.length - 1][1];
    assert.ok(lastY < firstY, `toe ${toe.id} should wrap downward around perch`);
  }
});

test('imbricated 3D contour feather placements cover mantle, breast, flanks, and rump deterministically', () => {
  const a = generateImbricatedFeatherPlacements(0.064, 0.068, 0.082, 0.01, 42);
  const b = generateImbricatedFeatherPlacements(0.064, 0.068, 0.082, 0.01, 42);
  assert.equal(a.length, b.length);
  assert.ok(a.length >= 90, `expected rich feather coverage (>=90), got ${a.length}`);

  const zones = new Set(a.map((f) => f.zone));
  assert.ok(zones.has('mantle'));
  assert.ok(zones.has('breast'));
  assert.ok(zones.has('flank'));
  assert.ok(zones.has('rump'));
});

test('volumetric bird fur shader patcher injects iridescence shimmer, anatomical under-shadow, and strand discard', () => {
  const mockVert = `#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <worldpos_vertex>\n}`;
  const mockFrag = `#include <common>\nvoid main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n}`;

  const patched = patchStandardShaderForBirdFurShells(mockVert, mockFrag);
  assert.ok(patched.vertexShader.includes('attribute float aShellH;'));
  assert.ok(patched.vertexShader.includes('uFurFluff'));
  assert.ok(patched.fragmentShader.includes('evaluateBirdFurStrand'));
  assert.ok(patched.fragmentShader.includes('discard;'));
  assert.ok(patched.fragmentShader.includes('uFurRimStrength'));
  assert.ok(patched.fragmentShader.includes('uFurIridescenceStrength'));
  assert.ok(patched.fragmentShader.includes('uFurIridescenceA'));
  assert.ok(patched.fragmentShader.includes('uFurIridescenceB'));
  assert.ok(patched.fragmentShader.includes('uFurTipPearlStrength'));
  assert.ok(patched.fragmentShader.includes('uFurTipPearlA'));
  assert.ok(patched.fragmentShader.includes('uFurTipPearlB'));
  assert.ok(patched.fragmentShader.includes('uFurTipVelvetStrength'));
  assert.ok(patched.fragmentShader.includes('tipMask'));
  assert.ok(patched.fragmentShader.includes('velvetTip'));
  assert.ok(patched.fragmentShader.includes('uFurUnderShadow'));
  assert.ok(patched.fragmentShader.includes('underWingCrevice'));

  assert.throws(() => patchStandardShaderForBirdFurShells('invalid', mockFrag));
});

test('feather blade tip shimmer shader patcher injects pearlescent and velvety tip shading along distal feather UVs', () => {
  const mockVert = `#include <common>\nvoid main() {\n#include <uv_vertex>\n#include <worldpos_vertex>\n}`;
  const mockFrag = `#include <common>\nvoid main() {\n#include <emissivemap_fragment>\n}`;

  const patched = patchFeatherBladeTipShimmerShader(mockVert, mockFrag);
  assert.ok(patched.vertexShader.includes('varying vec2 vFeatherUv;'));
  assert.ok(patched.vertexShader.includes('vFeatherUv = uv;'));
  assert.ok(patched.fragmentShader.includes('uBladeTipPearlStrength'));
  assert.ok(patched.fragmentShader.includes('uBladeTipVelvetStrength'));
  assert.ok(patched.fragmentShader.includes('uBladeTipPearlA'));
  assert.ok(patched.fragmentShader.includes('uBladeTipPearlB'));
  assert.ok(patched.fragmentShader.includes('tipZone'));
  assert.ok(patched.fragmentShader.includes('velvetContrib'));

  assert.throws(() => patchFeatherBladeTipShimmerShader('invalid', mockFrag));
  assert.throws(() => patchFeatherBladeTipShimmerShader(mockVert, 'invalid'));
});
