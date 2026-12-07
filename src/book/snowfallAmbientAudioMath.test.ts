import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SNOWFALL_AMBIENT_CONFIG,
  computeNextSnowCrunchDelay,
  computeSnowCrunchVoiceParams,
  evaluateSnowfallAmbientTarget,
  evaluateWindModulation,
  generateSnowCrunchSamples,
  generateWinterWindNoiseSamples,
  stepSnowfallAmbientGain,
} from './snowfallAmbientAudioMath';

test('evaluateSnowfallAmbientTarget is active only inside snow globe with snowfall and audio enabled', () => {
  const active = evaluateSnowfallAmbientTarget({
    snowGlobeOpen: true,
    snowfallEnabled: true,
    audioEnabled: true,
    masterVolume: 0.75,
  });
  assert.equal(active.active, true);
  assert.equal(active.state, 'active');
  assert.ok(active.targetGain > 0 && active.targetGain <= SNOWFALL_AMBIENT_CONFIG.baseMasterLevel);

  const snowfallOff = evaluateSnowfallAmbientTarget({
    snowGlobeOpen: true,
    snowfallEnabled: false,
    audioEnabled: true,
    masterVolume: 0.75,
  });
  assert.equal(snowfallOff.active, false);
  assert.equal(snowfallOff.state, 'silent');
  assert.equal(snowfallOff.targetGain, 0);

  const outsideGlobe = evaluateSnowfallAmbientTarget({
    snowGlobeOpen: false,
    snowfallEnabled: true,
    audioEnabled: true,
    masterVolume: 0.75,
  });
  assert.equal(outsideGlobe.active, false);
  assert.equal(outsideGlobe.targetGain, 0);

  const muted = evaluateSnowfallAmbientTarget({
    snowGlobeOpen: true,
    snowfallEnabled: true,
    audioEnabled: false,
    masterVolume: 0.75,
  });
  assert.equal(muted.active, false);
  assert.equal(muted.targetGain, 0);

  const zeroVolume = evaluateSnowfallAmbientTarget({
    snowGlobeOpen: true,
    snowfallEnabled: true,
    audioEnabled: true,
    masterVolume: 0,
  });
  assert.equal(zeroVolume.active, false);
  assert.equal(zeroVolume.targetGain, 0);
});

test('stepSnowfallAmbientGain smoothly ramps up and fades cleanly to zero', () => {
  let gain = 0;
  const target = 0.35;
  for (let i = 0; i < 10; i++) {
    const prev = gain;
    gain = stepSnowfallAmbientGain(gain, target, 0.05);
    assert.ok(gain > prev && gain <= target, 'gain should rise smoothly toward target');
  }
  // Should not jump instantaneously in a single 50ms step
  assert.ok(stepSnowfallAmbientGain(0, target, 0.05) < target * 0.25);

  // Run enough fade-in steps to converge
  for (let i = 0; i < 80; i++) {
    gain = stepSnowfallAmbientGain(gain, target, 0.05);
  }
  assert.ok(Math.abs(gain - target) < 0.002);

  // Smooth fade-out back to exact 0
  for (let i = 0; i < 90; i++) {
    gain = stepSnowfallAmbientGain(gain, 0, 0.05);
  }
  assert.equal(gain, 0);
});

test('evaluateWindModulation produces bounded, organic howling wind parameters', () => {
  let minHowl = Infinity;
  let maxHowl = -Infinity;
  for (let sec = 0; sec <= 40; sec += 0.5) {
    const frame = evaluateWindModulation(sec);
    assert.ok(Number.isFinite(frame.gustEnvelope) && frame.gustEnvelope >= 0 && frame.gustEnvelope <= 1);
    assert.ok(frame.breezeCutoffHz >= 300 && frame.breezeCutoffHz <= 600);
    assert.ok(frame.howlFreqHz >= 235 && frame.howlFreqHz <= 690);
    assert.ok(frame.howlQ >= 4 && frame.howlQ <= 9);
    assert.ok(frame.howlGain >= 0 && frame.howlGain <= 0.6);
    assert.ok(frame.pan >= -0.4 && frame.pan <= 0.4);
    minHowl = Math.min(minHowl, frame.howlFreqHz);
    maxHowl = Math.max(maxHowl, frame.howlFreqHz);
  }
  // Confirm meaningful howling sweep over time
  assert.ok(maxHowl - minHowl > 160, 'howling frequency should sweep naturally across gusts');
});

test('computeNextSnowCrunchDelay and voice params stay organic and bounded', () => {
  for (let i = 0; i < 20; i++) {
    const delay = computeNextSnowCrunchDelay(i);
    assert.ok(delay >= 0.55 && delay <= 4.6, `delay ${delay} out of range`);
    const voice = computeSnowCrunchVoiceParams(i);
    assert.ok(voice.variantIndex === 0 || voice.variantIndex === 1 || voice.variantIndex === 2);
    assert.ok(voice.playbackRate >= 0.8 && voice.playbackRate <= 1.2);
    assert.ok(voice.pan >= -0.5 && voice.pan <= 0.5);
    assert.ok(voice.gain > 0 && voice.gain <= 0.45);
    assert.ok(voice.bandHz >= 1000 && voice.bandHz <= 2000);
  }
});

test('PCM generators produce finite, bounded, non-silent wind and snow crunch buffers', () => {
  const wind = generateWinterWindNoiseSamples(22050, 1.0, 0x123456);
  assert.equal(wind.length, 22050);
  let windPeak = 0;
  for (let i = 0; i < wind.length; i++) {
    const v = wind[i];
    assert.ok(Number.isFinite(v) && Math.abs(v) <= 1.0);
    windPeak = Math.max(windPeak, Math.abs(v));
  }
  assert.ok(windPeak > 0.05, 'wind buffer should contain audible energy');

  const crunch = generateSnowCrunchSamples(22050, 0.3, 0xabcdef);
  assert.equal(crunch.length, Math.floor(22050 * 0.3));
  let crunchPeak = 0;
  for (let i = 0; i < crunch.length; i++) {
    const v = crunch[i];
    assert.ok(Number.isFinite(v) && Math.abs(v) <= 1.0);
    crunchPeak = Math.max(crunchPeak, Math.abs(v));
  }
  assert.ok(crunchPeak > 0.08, 'snow crunch buffer should contain crisp audible impulses');
});
