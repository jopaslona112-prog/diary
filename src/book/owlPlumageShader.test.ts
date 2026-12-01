import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildNormalMapDataFromHeight,
  computeSobelNormalPixel,
  getOwlPlumageShaderConfig,
  patchStandardShaderForOwlPlumage,
  type OwlPlumageRegion,
} from './owlPlumageShader';

const ALL_REGIONS: OwlPlumageRegion[] = [
  'head',
  'torso',
  'down',
  'innerWing',
  'primaryWing',
  'tail',
];

test('each owl plumage region has a unique regionId and valid physical parameters', () => {
  const seenIds = new Set<number>();
  for (const region of ALL_REGIONS) {
    const cfg = getOwlPlumageShaderConfig(region);
    assert.equal(cfg.region, region);
    assert.equal(seenIds.has(cfg.regionId), false, `duplicate regionId for ${region}`);
    seenIds.add(cfg.regionId);
    assert.ok(cfg.featherDepth > 0 && cfg.featherDepth < 0.01);
    assert.ok(cfg.cavityStrength > 0.2 && cfg.cavityStrength <= 0.6);
    assert.ok(cfg.sheenStrength > 0.1 && cfg.sheenStrength <= 0.4);
    assert.ok(cfg.roughnessRange[0] < cfg.roughnessRange[1]);
    assert.ok(cfg.roughnessRange[0] >= 0.5 && cfg.roughnessRange[1] <= 0.98);
  }
  // Primary wing must have a positive ventral root-tuck depth to prevent inner-covert clipping
  assert.ok(getOwlPlumageShaderConfig('primaryWing').rootTuckDepth > 0.005);
  assert.ok(getOwlPlumageShaderConfig('primaryWing').seamOcclude >= 0.5);
});

test('computeSobelNormalPixel yields neutral [128, 128, 255] on flat height field', () => {
  const w = 4;
  const h = 4;
  const flat = new Uint8Array(w * h * 4).fill(128);
  const [r, g, b] = computeSobelNormalPixel(flat, w, h, 2, 2, 2.5, true);
  assert.equal(r, 128);
  assert.equal(g, 128);
  assert.equal(b, 255);
});

test('computeSobelNormalPixel responds to horizontal & vertical height ramps accurately', () => {
  const w = 5;
  const h = 5;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // Ramp increasing to the right (+X) -> normal tilts left (R < 128)
      const val = Math.round((x / (w - 1)) * 255);
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const [r, g, b] = computeSobelNormalPixel(data, w, h, 2, 2, 2.0, false);
  assert.ok(r < 100, `expected leftward X normal (<100), got ${r}`);
  assert.equal(g, 128);
  assert.ok(b > 128 && b < 255);

  const full = buildNormalMapDataFromHeight(data, w, h, 2.0, false);
  assert.equal(full.length, w * h * 4);
  assert.equal(full[(2 * w + 2) * 4 + 3], 255);
});

test('patchStandardShaderForOwlPlumage injects all hooks cleanly into Three.js standard shaders', () => {
  const res = patchStandardShaderForOwlPlumage(
    THREE.ShaderLib.standard.vertexShader,
    THREE.ShaderLib.standard.fragmentShader,
  );

  assert.ok(res.vertexShader.includes('varying vec3 vOwlLocalPos;'));
  assert.ok(res.vertexShader.includes('uOwlRootTuckDepth'));
  assert.ok(res.vertexShader.includes('vOwlWorldNormal = normalize'));
  assert.ok(res.vertexShader.includes('vOwlMoonDirView = normalize'));
  assert.ok(res.vertexShader.includes('vOwlLanternDirView = normalize'));

  assert.ok(res.fragmentShader.includes('OwlPlumageSample evaluateOwlPlumage'));
  assert.ok(res.fragmentShader.includes('owlPlumage.cavityAo * owlPlumage.seamAo'));
  assert.ok(res.fragmentShader.includes('owlTwilightRimColor'));
  assert.ok(res.fragmentShader.includes('owlLanternRimColor'));
  assert.ok(res.fragmentShader.includes('owlWarmUnderGlow'));
  assert.ok(res.fragmentShader.includes('scallopedEdge'));
  assert.ok(res.fragmentShader.includes('dFdx( owlPlumage.microHeight )'));
});

test('patchStandardShaderForOwlPlumage throws clearly if an expected anchor is absent', () => {
  assert.throws(
    () => patchStandardShaderForOwlPlumage('void main(){}', THREE.ShaderLib.standard.fragmentShader),
    /Missing required Three\.js vertex shader anchor/,
  );
  assert.throws(
    () => patchStandardShaderForOwlPlumage(THREE.ShaderLib.standard.vertexShader, 'void main(){}'),
    /Missing required Three\.js fragment shader anchor/,
  );
});
