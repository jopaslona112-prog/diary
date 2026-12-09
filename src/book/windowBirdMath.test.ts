import assert from 'node:assert/strict';
import test from 'node:test';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { EXTENDED_DESK_METRICS } from './troyDioramaMath';
import {
  applyWindowBirdCareAction,
  createDefaultWindowBirdCareState,
  createWindowBirdIdleState,
  decayWindowBirdCareState,
  DEFAULT_WINDOW_BIRD_COVERED,
  DEFAULT_WINDOW_BIRD_SPECIES,
  evaluateNaturalAvianBlink,
  evaluateWindowBirdPose,
  getWindowBirdMoodSummary,
  sanitizeWindowBirdSpecies,
  stepWindowBirdIdleState,
  triggerWindowBirdCareReaction,
  validateBirdcageClearance,
  WINDOW_BIRD_CATALOG,
  WINDOW_BIRD_FLOOR_Y,
  WINDOW_BIRD_PLACEMENT,
} from './windowBirdMath';

test('enlarged 2x birdcage placement sits on the study floor in the back-right corner without intersecting desk, sill, or walls', () => {
  const report = validateBirdcageClearance(WINDOW_BIRD_PLACEMENT);
  assert.equal(report.valid, true);
  assert.equal(report.groundedOnFloor, true);
  assert.equal(WINDOW_BIRD_PLACEMENT.y, WINDOW_BIRD_FLOOR_Y);
  assert.equal(WINDOW_BIRD_PLACEMENT.y, -1.04);
  assert.ok(WINDOW_BIRD_PLACEMENT.cageRadius >= 0.6, `expected ~2x enlarged cage radius, got ${WINDOW_BIRD_PLACEMENT.cageRadius}`);
  assert.ok(WINDOW_BIRD_PLACEMENT.cageHeight >= 1.6, `expected ~2x enlarged cage height, got ${WINDOW_BIRD_PLACEMENT.cageHeight}`);

  const gapMidX = (EXTENDED_DESK_METRICS.deskRightX + RIGHT_WINDOW_BOUNDS.wallInnerX) * 0.5;
  assert.ok(Math.abs(WINDOW_BIRD_PLACEMENT.x - gapMidX) < 0.35);
  assert.equal(report.nearCornerSide, true);
  assert.ok(report.deskClearance > 0.5, `deskClearance=${report.deskClearance}`);
  assert.ok(report.sillClearance >= 0.3, `sillClearance=${report.sillClearance}`);
  assert.ok(
    report.backWallClearance >= 0.14 && report.backWallClearance <= 0.35,
    `expected snug back-wall corner clearance, got ${report.backWallClearance}`,
  );
});

test('birdcage defaults to covered (sleeping) on first load and catalogs robin, budgie, and cockatiel', () => {
  assert.equal(DEFAULT_WINDOW_BIRD_COVERED, true);
  assert.equal(DEFAULT_WINDOW_BIRD_SPECIES, 'robin');
  assert.deepEqual(
    WINDOW_BIRD_CATALOG.map((s) => s.id),
    ['robin', 'budgie', 'cockatiel'],
  );
  assert.equal(sanitizeWindowBirdSpecies('budgie'), 'budgie');
  assert.equal(sanitizeWindowBirdSpecies('cockatiel'), 'cockatiel');
  assert.equal(sanitizeWindowBirdSpecies('unknown'), 'robin');
  assert.equal(sanitizeWindowBirdSpecies(null), 'robin');
});

test('calm idle behavior blinks, occasionally tilts head, and hops once without constant looping', () => {
  const state = createWindowBirdIdleState(424242);
  let restTicks = 0;
  let activeTicks = 0;
  let maxBlinkSeen = 0;
  let maxHopYSeen = 0;

  // Simulate 90 seconds at 20 Hz
  const dt = 0.05;
  for (let i = 0; i < 1800; i++) {
    stepWindowBirdIdleState(state, dt, false);
    const pose = evaluateWindowBirdPose(state, false);
    if (state.actionKind === 'rest') {
      restTicks += 1;
    } else {
      activeTicks += 1;
    }
    if (pose.blinkAmount > maxBlinkSeen) maxBlinkSeen = pose.blinkAmount;
    if (pose.hopY > maxHopYSeen) maxHopYSeen = pose.hopY;
    assert.ok(Math.abs(pose.perchX) <= 0.22, 'bird stays strictly on the perch');
  }

  assert.ok(state.blinkCount >= 8, `expected periodic blinks, got ${state.blinkCount}`);
  assert.ok(state.tiltCount >= 2, `expected occasional head tilts, got ${state.tiltCount}`);
  assert.ok(state.hopCount >= 1, `expected at least one perch hop, got ${state.hopCount}`);
  assert.ok(maxBlinkSeen > 0.6);
  assert.ok(maxHopYSeen > 0.03);
  assert.ok(restTicks > activeTicks * 2.5, `rest=${restTicks}, active=${activeTicks}`);
});

test('prefers-reduced-motion freezes bird completely in neutral perched pose', () => {
  const state = createWindowBirdIdleState(999);
  for (let i = 0; i < 400; i++) {
    stepWindowBirdIdleState(state, 0.05, true);
  }
  const pose = evaluateWindowBirdPose(state, true);
  assert.equal(state.blinkCount, 0);
  assert.equal(state.tiltCount, 0);
  assert.equal(state.hopCount, 0);
  assert.equal(pose.perchX, 0);
  assert.equal(pose.hopY, 0);
  assert.equal(pose.headTiltZ, 0);
  assert.equal(pose.headYawY, 0);
  assert.equal(pose.blinkAmount, 0);
  assert.equal(pose.breatheScale, 1);
  assert.equal(pose.sleeping, false);
});

test('covering the cage puts the bird calmly to sleep with closed eyes and no hopping', () => {
  const state = createWindowBirdIdleState(12345);
  for (let i = 0; i < 600; i++) {
    stepWindowBirdIdleState(state, 0.05, false, true);
  }
  const pose = evaluateWindowBirdPose(state, false, true);
  assert.equal(pose.sleeping, true);
  assert.equal(pose.blinkAmount, 1);
  assert.ok(pose.headPitch > 0.2);
  assert.equal(pose.hopY, 0);
  assert.equal(pose.wingSpread, 0);
  assert.equal(state.hopCount, 0);
  assert.equal(state.tiltCount, 0);
  assert.equal(state.blinkCount, 0);
});

test('feeding, petting, and grooming update care state, mood, and expressive bird animations', () => {
  let care = createDefaultWindowBirdCareState(1000);
  const initialMood = getWindowBirdMoodSummary(care, false);
  assert.ok(initialMood.overallScore > 50 && initialMood.overallScore < 85);

  const sleepingMood = getWindowBirdMoodSummary(care, true);
  assert.equal(sleepingMood.labelRu, 'Дремлет под покрывалом');

  care = applyWindowBirdCareAction(care, 'feed', 2000);
  assert.equal(care.feedCount, 1);
  assert.ok(care.satiety >= 90);

  care = applyWindowBirdCareAction(care, 'pet', 3000);
  assert.equal(care.petCount, 1);
  assert.ok(care.affection >= 90);

  care = applyWindowBirdCareAction(care, 'groom', 4000);
  assert.equal(care.careCount, 1);
  assert.equal(care.freshness, 100);

  const happyMood = getWindowBirdMoodSummary(care, false);
  assert.equal(happyMood.labelRu, 'Счастлива и поёт');
  assert.ok(happyMood.seedFillLevel > 0.9);

  // Sleep pauses care decay; awake decays gently and never below 24
  const afterSleep = decayWindowBirdCareState(care, 3600, true, 9000);
  assert.equal(afterSleep.satiety, care.satiety);
  const afterAwake = decayWindowBirdCareState(care, 6000, false, 15000);
  assert.ok(afterAwake.satiety >= 24 && afterAwake.satiety < care.satiety);

  // Expressive 3D animations trigger cleanly for feed, pet, and groom
  const anim = createWindowBirdIdleState(777);
  triggerWindowBirdCareReaction(anim, 'feed');
  let maxPeckPitch = 0;
  for (let i = 0; i < 12; i++) {
    stepWindowBirdIdleState(anim, 0.1, false, false);
    const p = evaluateWindowBirdPose(anim, false, false);
    maxPeckPitch = Math.max(maxPeckPitch, p.headPitch, p.bodyPitch);
  }
  assert.ok(maxPeckPitch > 0.25);

  triggerWindowBirdCareReaction(anim, 'pet');
  for (let i = 0; i < 8; i++) {
    stepWindowBirdIdleState(anim, 0.1, false, false);
  }
  const petPose = evaluateWindowBirdPose(anim, false, false);
  assert.ok(petPose.fluffAmount > 0.7);
  assert.ok(petPose.blinkAmount > 0.7);

  triggerWindowBirdCareReaction(anim, 'groom');
  for (let i = 0; i < 9; i++) {
    stepWindowBirdIdleState(anim, 0.1, false, false);
  }
  const preenPose = evaluateWindowBirdPose(anim, false, false);
  assert.ok(preenPose.wingSpread > 0.1 && preenPose.fluffAmount > 0.4);
});

test('natural avian eye blink closes faster than it reopens and occasionally triggers lifelike double-blinks', () => {
  assert.equal(evaluateNaturalAvianBlink(0), 0);
  assert.equal(evaluateNaturalAvianBlink(1), 0);
  // Rapid snap-close hits full peak by u = 0.35
  assert.equal(evaluateNaturalAvianBlink(0.35), 1);
  // Asymmetry: at u = 0.20 (closing), eyelid is already mostly shut; at u = 0.80 (reopening), it eases open gently
  assert.ok(
    evaluateNaturalAvianBlink(0.2) > evaluateNaturalAvianBlink(0.8),
    'avian blink must snap shut noticeably faster than it reopens',
  );

  const state = createWindowBirdIdleState(2026);
  for (let i = 0; i < 3600; i++) {
    stepWindowBirdIdleState(state, 0.05, false, false);
  }
  assert.ok(state.blinkCount >= 20, `expected natural periodic blinks, got ${state.blinkCount}`);
  assert.ok(state.doubleBlinkCount >= 1, `expected occasional natural double-blinks, got ${state.doubleBlinkCount}`);
});

