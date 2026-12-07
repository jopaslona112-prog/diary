import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAudioVolume,
  computePageRustleSchedule,
  computePerceptualAudioGain,
  DEFAULT_AUDIO_VOLUME,
  generateMuffledPaperRustleSamples,
  PAPER_RUSTLE_LIMITS,
  resolvePageTurnAudioTrigger,
} from './paperAudioMath';

test('computePageRustleSchedule produces short, warm muffled paper profiles with directional stereo sweep', () => {
  const fwd = computePageRustleSchedule({ isCover: false, direction: 1, pageCount: 1, variationIndex: 0 });
  const back = computePageRustleSchedule({ isCover: false, direction: -1, pageCount: 1, variationIndex: 1 });
  const cover = computePageRustleSchedule({ isCover: true, direction: 1, pageCount: 1, variationIndex: 2 });

  assert.equal(fwd.voices.length, 1);
  assert.equal(back.voices.length, 1);
  assert.equal(cover.voices.length, 1);

  const vFwd = fwd.voices[0];
  const vBack = back.voices[0];
  const vCover = cover.voices[0];

  // Short & genuinely muffled bounds
  assert.ok(
    vFwd.durationSec >= PAPER_RUSTLE_LIMITS.minPaperDurationSec &&
      vFwd.durationSec <= PAPER_RUSTLE_LIMITS.maxPaperDurationSec,
    `Expected short paper rustle duration, got ${vFwd.durationSec}`,
  );
  assert.ok(
    vFwd.lowpassCutoffHz <= PAPER_RUSTLE_LIMITS.maxPaperLowpassHz,
    `Expected muffled lowpass cutoff <= ${PAPER_RUSTLE_LIMITS.maxPaperLowpassHz}, got ${vFwd.lowpassCutoffHz}`,
  );
  assert.ok(
    vCover.lowpassCutoffHz <= PAPER_RUSTLE_LIMITS.maxCoverLowpassHz &&
      vCover.bandpassStartHz < vFwd.bandpassStartHz,
    'Hardcover turn must sound deeper and more muted than an inner paper leaf',
  );

  // Directional stereo pan: forward turns sweep right (+)->left (-), backward left (-)->right (+)
  assert.ok(vFwd.panStart > 0 && vFwd.panEnd < 0, 'Forward page flip should pan right-to-left');
  assert.ok(vBack.panStart < 0 && vBack.panEnd > 0, 'Backward page flip should pan left-to-right');
});

test('multi-page jumps schedule a bounded staggered cascade with progressively softer trailing leaves', () => {
  const multi = computePageRustleSchedule({ isCover: false, direction: 1, pageCount: 5, variationIndex: 3 });
  assert.equal(multi.voices.length, PAPER_RUSTLE_LIMITS.maxCascadeVoices);

  for (let i = 1; i < multi.voices.length; i++) {
    assert.ok(
      multi.voices[i].delaySec > multi.voices[i - 1].delaySec,
      'Cascade voices must stagger monotonically in time',
    );
    assert.ok(
      multi.voices[i].peakGain < multi.voices[i - 1].peakGain,
      'Trailing cascade leaves should taper gently in volume',
    );
  }
});

test('generateMuffledPaperRustleSamples outputs click-free, zero-DC, bounded organic PCM waveforms', () => {
  const sampleRate = 44100;
  const paperA = generateMuffledPaperRustleSamples(sampleRate, 0.22, false, 1);
  const paperB = generateMuffledPaperRustleSamples(sampleRate, 0.22, false, 2);
  const cover = generateMuffledPaperRustleSamples(sampleRate, 0.30, true, 1);

  assert.equal(paperA.length, Math.floor(sampleRate * 0.22));
  assert.equal(cover.length, Math.floor(sampleRate * 0.30));

  let maxAbs = 0;
  let sum = 0;
  let diffEnergy = 0;
  for (let i = 0; i < paperA.length; i++) {
    const s = paperA[i];
    assert.ok(Number.isFinite(s), 'Sample must be finite');
    const a = Math.abs(s);
    if (a > maxAbs) maxAbs = a;
    sum += s;
    diffEnergy += Math.abs(s - paperB[i]);
  }

  assert.ok(maxAbs > 0.2 && maxAbs <= 0.7, `Expected restrained paper amplitude, got ${maxAbs}`);
  assert.ok(Math.abs(sum / paperA.length) < 0.002, 'Waveform must have near-zero DC offset');
  assert.ok(Math.abs(paperA[0]) < 0.01 && Math.abs(paperA[paperA.length - 1]) < 0.01, 'Edges must be click-free');
  assert.ok(diffEnergy / paperA.length > 0.01, 'Different seeds must yield distinct organic rustle textures');
});

test('clampAudioVolume and computePerceptualAudioGain provide bounded, monotonic perceptual volume scaling', () => {
  assert.equal(clampAudioVolume(-0.4), 0);
  assert.equal(clampAudioVolume(1.8), 1);
  assert.equal(clampAudioVolume(Number.NaN), DEFAULT_AUDIO_VOLUME);
  assert.equal(clampAudioVolume(0.42), 0.42);

  assert.equal(computePerceptualAudioGain(0.8, false), 0);
  assert.equal(computePerceptualAudioGain(0, true), 0);
  assert.equal(computePerceptualAudioGain(1, true), 1);

  const g25 = computePerceptualAudioGain(0.25, true);
  const g50 = computePerceptualAudioGain(0.5, true);
  const g75 = computePerceptualAudioGain(0.75, true);
  assert.ok(g25 > 0 && g25 < g50 && g50 < g75 && g75 < 1);
  // Concave perceptual curve (pow 1.65) keeps mid-slider quieter than linear 0.5
  assert.ok(g50 < 0.4, `Expected perceptual mid-volume gain < 0.4, got ${g50}`);
});

test('resolvePageTurnAudioTrigger fires only on real spread changes when playAudio is enabled', () => {
  // No-op & clamped edge turns must stay silent
  assert.equal(resolvePageTurnAudioTrigger(2, 2, 7, true), null);
  assert.equal(resolvePageTurnAudioTrigger(0, -1, 7, true), null);
  assert.equal(resolvePageTurnAudioTrigger(7, 8, 7, true), null);
  assert.equal(resolvePageTurnAudioTrigger(2, 3, 7, false), null);

  // Inner forward and backward page turns
  assert.deepEqual(resolvePageTurnAudioTrigger(2, 3, 7, true), {
    isCover: false,
    direction: 1,
    pageCount: 1,
  });
  assert.deepEqual(resolvePageTurnAudioTrigger(4, 2, 7, true), {
    isCover: false,
    direction: -1,
    pageCount: 2,
  });

  // Hardcover open and close turns
  assert.deepEqual(resolvePageTurnAudioTrigger(0, 1, 7, true), {
    isCover: true,
    direction: 1,
    pageCount: 1,
  });
  assert.deepEqual(resolvePageTurnAudioTrigger(6, 7, 7, true), {
    isCover: true,
    direction: 1,
    pageCount: 1,
  });
});


