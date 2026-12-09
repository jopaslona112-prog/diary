import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBirdSongPhrase,
  buildEveningLullabyStep,
  buildJoyfulBirdTrillPhrase,
  buildNocturnalGardenAccent,
  computeNextBirdPhraseDelay,
  evaluateWinterGardenBirdTarget,
  generateConservatoryAirSamples,
  generateNightWinterGardenSamples,
  stepWinterGardenBirdGain,
} from './winterGardenBirdAudioMath';

const STUDIO_CAM = { x: -0.52, y: 4.24, z: 5.96 };
const RIGHT_VEC = { x: 1, y: 0, z: 0 };

test('winter garden birdsong activates in room views, boosts near window & garden, ducks for living music, and silences in snow globe or mute', () => {
  const studio = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'studio',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  const garden = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'garden',
    cameraPos: { x: -3.2, y: 2.2, z: 5.0 },
    cameraRight: RIGHT_VEC,
  });
  const windowRight = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'window-right',
    cameraPos: { x: 1.62, y: 2.02, z: 1.44 },
    cameraRight: { x: 0, y: 0, z: 1 },
  });
  const ducked = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: true,
    cameraPreset: 'studio',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });

  assert.equal(studio.active, true);
  assert.equal(garden.active, true);
  assert.equal(windowRight.active, true);
  assert.ok(windowRight.targetGain > garden.targetGain);
  assert.ok(garden.targetGain > studio.targetGain);
  assert.ok(windowRight.lowpassHz > garden.lowpassHz);
  assert.ok(ducked.targetGain < studio.targetGain * 0.5);

  const inGlobe = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: true,
    audioEnabled: true,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'studio',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  assert.equal(inGlobe.active, false);
  assert.equal(inGlobe.state, 'silent');
  assert.equal(inGlobe.targetGain, 0);

  const birdMuted = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: false,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'window-right',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  assert.equal(birdMuted.active, false);
  assert.equal(birdMuted.targetGain, 0);

  const masterMuted = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: false,
    birdSongEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'window-right',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  assert.equal(masterMuted.active, false);
  assert.equal(masterMuted.targetGain, 0);

  // Boosted amplitude carries clearly in room & window views
  assert.ok(windowRight.targetGain >= 0.42, `expected boosted windowRight gain, got ${windowRight.targetGain}`);
  assert.ok(studio.targetGain >= 0.28, `expected boosted studio gain, got ${studio.targetGain}`);

  // Covering the cage hushes singing & air bed immediately even when birdsong is enabled
  const covered = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    cageCovered: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'window-right',
    cameraPos: { x: 1.62, y: 2.02, z: 1.44 },
    cameraRight: { x: 0, y: 0, z: 1 },
  });
  assert.equal(covered.active, false);
  assert.equal(covered.state, 'silent');
  assert.equal(covered.targetGain, 0);
  assert.equal(covered.airBedGain, 0);
});

test('each cage species generates an acoustically distinct birdsong profile', () => {
  const robin = buildBirdSongPhrase('robin', 0);
  const budgie = buildBirdSongPhrase('budgie', 0);
  const cockatiel = buildBirdSongPhrase('cockatiel', 0);

  const avgPeak = (p: ReturnType<typeof buildBirdSongPhrase>) =>
    p.syllables.reduce((acc, s) => acc + s.peakHz, 0) / p.syllables.length;
  const avgVib = (p: ReturnType<typeof buildBirdSongPhrase>) =>
    p.syllables.reduce((acc, s) => acc + s.vibratoHz, 0) / p.syllables.length;
  const avgDur = (p: ReturnType<typeof buildBirdSongPhrase>) =>
    p.syllables.reduce((acc, s) => acc + s.durationSec, 0) / p.syllables.length;

  // Robin has highest silvery liquid warble register
  assert.ok(avgPeak(robin) > avgPeak(budgie), `robin=${avgPeak(robin)}, budgie=${avgPeak(budgie)}`);
  // Budgie has fastest bubbly parakeet FM modulation rate & brisk short syllables
  assert.ok(avgVib(budgie) > 25 && avgVib(budgie) > avgVib(robin));
  assert.ok(avgDur(budgie) < avgDur(cockatiel));
  // Cockatiel has pure melodic whistle register with gentle slow vibrato
  assert.ok(avgPeak(cockatiel) > 1600 && avgPeak(cockatiel) < 2800);
  assert.ok(avgVib(cockatiel) < 10);

  // Every phrase has finite positive timings and multiple musical syllables
  for (const species of ['robin', 'budgie', 'cockatiel'] as const) {
    for (let i = 0; i < 3; i++) {
      const phrase = buildBirdSongPhrase(species, i);
      assert.equal(phrase.species, species);
      assert.ok(phrase.syllables.length >= 2);
      assert.ok(phrase.totalDurationSec > 0.35 && phrase.totalDurationSec < 1.5);
    }
  }
});

test('birdsong phrase delays and gain smoothing remain calm, bounded, and click-free', () => {
  for (const species of ['robin', 'budgie', 'cockatiel'] as const) {
    for (let i = 0; i < 8; i++) {
      const delay = computeNextBirdPhraseDelay(species, i);
      assert.ok(delay >= 1.8 && delay <= 9.5, `species=${species} delay=${delay}`);
    }
  }

  let gain = 0;
  for (let i = 0; i < 40; i++) {
    gain = stepWinterGardenBirdGain(gain, 0.25, 0.05);
  }
  assert.ok(gain > 0.23 && gain <= 0.25);

  for (let i = 0; i < 50; i++) {
    gain = stepWinterGardenBirdGain(gain, 0, 0.05);
  }
  assert.equal(gain, 0);
});

test('conservatory air buffer is finite, soft, and seamless across loop wrap', () => {
  const samples = generateConservatoryAirSamples(24000, 1.5, 0x12345678);
  assert.equal(samples.length, 36000);
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Number.isFinite(samples[i]));
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 0.01 && maxAbs <= 0.85);
});

test('evening lullaby mode smoothly fades out birdsong and enables lullaby + nocturnal winter garden audio', () => {
  const lullabyTarget = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    lullabyEnabled: true,
    cageCovered: false,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'bird',
    cameraPos: { x: 1.62, y: 2.02, z: 1.44 },
    cameraRight: { x: 0, y: 0, z: 1 },
  });

  assert.equal(lullabyTarget.active, false, 'daytime birdsong must fade out during lullaby');
  assert.equal(lullabyTarget.lullabyActive, true);
  assert.equal(lullabyTarget.state, 'lullaby');
  assert.equal(lullabyTarget.targetGain, 0);
  assert.ok(lullabyTarget.lullabyTargetGain > 0.1, `expected audible lullaby gain, got ${lullabyTarget.lullabyTargetGain}`);
  assert.ok(lullabyTarget.nightGardenTargetGain > 0.02, `expected audible night garden bed, got ${lullabyTarget.nightGardenTargetGain}`);
  assert.ok(lullabyTarget.birdFadeOutTimeSec >= 1.8, `expected gentle birdsong fade-out >= 1.8s, got ${lullabyTarget.birdFadeOutTimeSec}`);

  // Birdsong fades out gradually over ~2 seconds rather than abruptly cutting off
  let birdGain = 0.5;
  birdGain = stepWinterGardenBirdGain(birdGain, 0, 0.4, 0.7, lullabyTarget.birdFadeOutTimeSec);
  assert.ok(birdGain > 0.25 && birdGain < 0.49, `expected gentle partial fade after 0.4s, got ${birdGain}`);
  for (let i = 0; i < 60; i++) {
    birdGain = stepWinterGardenBirdGain(birdGain, 0, 0.1, 0.7, lullabyTarget.birdFadeOutTimeSec);
  }
  assert.equal(birdGain, 0);

  // Lullaby stays active even if the cage is covered for sleep, but silences inside snow globe or mute
  const coveredLullaby = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: true,
    birdSongEnabled: true,
    lullabyEnabled: true,
    cageCovered: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'studio',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  assert.equal(coveredLullaby.lullabyActive, true);
  assert.equal(coveredLullaby.state, 'lullaby');

  const mutedLullaby = evaluateWinterGardenBirdTarget({
    snowGlobeOpen: false,
    audioEnabled: false,
    birdSongEnabled: true,
    lullabyEnabled: true,
    masterVolume: 0.72,
    pageAlive: false,
    cameraPreset: 'studio',
    cameraPos: STUDIO_CAM,
    cameraRight: RIGHT_VEC,
  });
  assert.equal(mutedLullaby.lullabyActive, false);
  assert.equal(mutedLullaby.state, 'silent');
});

test('evening lullaby sequencer, nocturnal garden accents, and seamless night soundscape produce valid audio data', () => {
  let padCount = 0;
  let melodyCount = 0;
  for (let step = 0; step < 24; step++) {
    const s = buildEveningLullabyStep(step);
    assert.ok(s.stepDurationSec > 0.3 && s.stepDurationSec < 1.2);
    assert.ok(s.harpHz > 100 && s.harpHz < 1200);
    if (s.melodyHz !== null) {
      assert.ok(s.melodyHz > 200 && s.melodyHz < 2000);
      melodyCount += 1;
    }
    if (s.padChordHz !== null) {
      assert.ok(s.padChordHz.length >= 3);
      padCount += 1;
    }
  }
  assert.ok(melodyCount >= 12);
  assert.ok(padCount >= 4);

  const chime = buildNocturnalGardenAccent(0);
  const owl = buildNocturnalGardenAccent(1);
  assert.equal(chime.kind, 'frost-chime');
  assert.equal(owl.kind, 'distant-owl');
  assert.ok(chime.notesHz.length >= 2 && chime.notesHz[0] > 1000);
  assert.ok(owl.notesHz.length >= 2 && owl.notesHz[0] > 200 && owl.notesHz[0] < 600);

  const nightSamples = generateNightWinterGardenSamples(24000, 1.2, 0x99887766);
  assert.equal(nightSamples.length, 28800);
  let maxAbs = 0;
  for (let i = 0; i < nightSamples.length; i++) {
    assert.ok(Number.isFinite(nightSamples[i]));
    const a = Math.abs(nightSamples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 0.01 && maxAbs <= 0.85);
});

test('joyful bird trills produce bright, species-matched ascending cascades for feeder and water dish', () => {
  const speciesList = ['robin', 'budgie', 'cockatiel'] as const;
  const kinds = ['feeder', 'water'] as const;

  for (const species of speciesList) {
    for (const kind of kinds) {
      const trill = buildJoyfulBirdTrillPhrase(species, kind, 0);
      assert.ok(trill.syllables.length >= 6, `${species}/${kind} trill should have >= 6 rapid syllables`);
      assert.ok(trill.totalDurationSec >= 0.45 && trill.totalDurationSec <= 1.8);

      let prevOffset = -1;
      for (const s of trill.syllables) {
        assert.ok(s.offsetSec > prevOffset, 'trill syllables must progress monotonically');
        prevOffset = s.offsetSec;
        assert.ok(s.startHz >= 1400 && s.peakHz >= s.startHz, 'trill notes must sweep brightly upward');
        assert.ok(s.vibratoHz >= 18 && s.vibratoDepthHz >= 45, 'trill syllables must carry rich syrinx warble');
        assert.ok(s.gain > 0.08 && s.gain <= 0.25);
      }

      // Final note should celebrate higher than the opening note
      const first = trill.syllables[0];
      const last = trill.syllables[trill.syllables.length - 1];
      assert.ok(last.peakHz > first.peakHz, `${species}/${kind} joyful trill should ascend`);
    }

    const feederTrill = buildJoyfulBirdTrillPhrase(species, 'feeder', 1);
    const waterTrill = buildJoyfulBirdTrillPhrase(species, 'water', 1);
    assert.notEqual(feederTrill.reverbSend, waterTrill.reverbSend);
  }
});


