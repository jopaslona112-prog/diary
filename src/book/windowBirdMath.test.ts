import assert from 'node:assert/strict';
import test from 'node:test';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { EXTENDED_DESK_METRICS } from './troyDioramaMath';
import {
  applyWindowBirdCareAction,
  BIRD_CAGE_STYLE_CATALOG,
  createDefaultWindowBirdCareState,
  createFeatherActivationState,
  createFloorSeedScatterPool,
  createWindowBirdIdleState,
  decayWindowBirdCareState,
  DEFAULT_WINDOW_BIRD_CAGE_STYLE,
  DEFAULT_WINDOW_BIRD_COVERED,
  DEFAULT_WINDOW_BIRD_SPECIES,
  evaluateFeatherActivationPose,
  evaluateNaturalAvianBlink,
  evaluateWindowBirdPose,
  FEATHER_ACTIVATION_DURATION_SEC,
  getBirdCageStyleMeta,
  getWindowBirdMoodSummary,
  sanitizeBirdCageStyle,
  sanitizeWindowBirdSpecies,
  stepFeatherActivation,
  stepFloorSeedScatter,
  stepWindowBirdIdleState,
  triggerFeatherActivation,
  triggerFloorSeedScatter,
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

test('birdcage style catalog provides 3 distinct architectural variants and sanitizes unknown values', () => {
  assert.equal(DEFAULT_WINDOW_BIRD_CAGE_STYLE, 'brass-victorian');
  assert.deepEqual(
    BIRD_CAGE_STYLE_CATALOG.map((s) => s.id),
    ['brass-victorian', 'porcelain-conservatory', 'walnut-pavilion'],
  );
  assert.equal(sanitizeBirdCageStyle('porcelain-conservatory'), 'porcelain-conservatory');
  assert.equal(sanitizeBirdCageStyle('walnut-pavilion'), 'walnut-pavilion');
  assert.equal(sanitizeBirdCageStyle('invalid'), 'brass-victorian');
  assert.equal(getBirdCageStyleMeta('porcelain-conservatory').nameRu, 'Фарфоровая оранжерея');
});

test('smooth feather-unfurling & gentle swaying activation rises, oscillates, settles to zero, and respects reducedMotion/covered', () => {
  const act = createFeatherActivationState();
  triggerFeatherActivation(act, 1.0, false);
  assert.equal(act.active, true);
  assert.equal(act.activationCount, 1);

  let maxUnfurl = 0;
  let maxFluff = 0;
  let minSway = 0;
  let maxSway = 0;
  let maxRipple = 0;
  let maxTailFan = 0;
  const steps = Math.ceil((FEATHER_ACTIVATION_DURATION_SEC + 0.2) / 0.05);

  for (let i = 0; i < steps; i++) {
    stepFeatherActivation(act, 0.05, false, false);
    const p = evaluateFeatherActivationPose(act, false, false);
    maxUnfurl = Math.max(maxUnfurl, p.wingUnfurl);
    maxFluff = Math.max(maxFluff, p.fluffBoost);
    minSway = Math.min(minSway, p.wingSwayLeft);
    maxSway = Math.max(maxSway, p.wingSwayLeft);
    maxRipple = Math.max(maxRipple, Math.abs(p.featherTipRipple));
    maxTailFan = Math.max(maxTailFan, p.tailFan);
  }

  assert.equal(act.active, false, 'activation must settle cleanly to rest after duration');
  assert.ok(maxUnfurl >= 0.25 && maxUnfurl <= 0.46, `unexpected maxUnfurl=${maxUnfurl}`);
  assert.ok(maxFluff >= 0.5, `expected lush plumage fluff boost, got ${maxFluff}`);
  assert.ok(minSway < -0.04 && maxSway > 0.04, `expected gentle bilateral sway wave, got [${minSway}, ${maxSway}]`);
  assert.ok(maxRipple > 0.08, `expected smooth feather-tip ripple, got ${maxRipple}`);
  assert.ok(maxTailFan > 0.3, `expected graceful tail fan, got ${maxTailFan}`);

  // Reduced motion & covered states cleanly suppress activation
  const rm = createFeatherActivationState();
  triggerFeatherActivation(rm, 1.0, true);
  assert.equal(rm.active, false);
  const cov = createFeatherActivationState();
  triggerFeatherActivation(cov, 1.0, false);
  stepFeatherActivation(cov, 0.2, false, true);
  assert.equal(cov.active, false);
  assert.equal(evaluateFeatherActivationPose(cov, false, true).wingUnfurl, 0);

  // Evening lullaby mood summary reflects calm nocturnal atmosphere
  const care = createDefaultWindowBirdCareState(1000);
  assert.equal(getWindowBirdMoodSummary(care, false, true).labelRu, 'Слушает колыбельную');
  assert.equal(getWindowBirdMoodSummary(care, true, true).labelRu, 'Спит под колыбельную');
});

test('floor feeder seed scatter pool launches 3D grains, keeps them inside cage tray bounds, and settles cleanly on tray floor', () => {
  const originX = -0.16;
  const originZ = 0.21;
  const floorY = 1.484;
  const maxTrayRadius = 0.56;
  const pool = createFloorSeedScatterPool(28, originX, originZ, floorY, maxTrayRadius, 0x12345678);

  assert.equal(pool.seeds.length, 28);
  assert.equal(pool.burstCount, 0);
  const variants = new Set(pool.seeds.map((s) => s.variant));
  assert.equal(variants.size, 3);

  // Trigger full burst scatter
  triggerFloorSeedScatter(pool, originX, originZ, floorY, maxTrayRadius, false);
  assert.equal(pool.burstCount, 1);
  assert.ok(pool.seeds.some((s) => s.vy > 0.35), 'burst should launch seeds upward out of the feeder');

  let maxObservedY = floorY;
  let maxSpreadFromOrigin = 0;
  for (let i = 0; i < 160; i++) {
    stepFloorSeedScatter(pool, 1 / 60, floorY, maxTrayRadius);
    for (const seed of pool.seeds) {
      assert.ok(Number.isFinite(seed.x) && Number.isFinite(seed.y) && Number.isFinite(seed.z));
      assert.ok(seed.y >= floorY + 0.004, 'seeds must never sink below tray floor');
      const radial = Math.hypot(seed.x, seed.z);
      assert.ok(radial <= maxTrayRadius - 0.025, `seed radial ${radial} escaped circular tray`);
      if (seed.y > maxObservedY) maxObservedY = seed.y;
      const spread = Math.hypot(seed.x - originX, seed.z - originZ);
      if (spread > maxSpreadFromOrigin) maxSpreadFromOrigin = spread;
    }
  }

  assert.ok(maxObservedY > floorY + 0.075, `seeds should arc visibly above feeder rim (got ${maxObservedY - floorY})`);
  assert.ok(maxSpreadFromOrigin > 0.12, `seeds should scatter visibly across cage floor (got ${maxSpreadFromOrigin})`);
  const settledCount = pool.seeds.filter((s) => s.settled).length;
  assert.ok(settledCount >= 24, `most seeds should settle on the floor after ~2.6s (got ${settledCount}/28)`);

  // Reduced-motion mode immediately repositions settled grains without airborne bounce
  triggerFloorSeedScatter(pool, originX, originZ, floorY, maxTrayRadius, true);
  assert.equal(pool.burstCount, 2);
  assert.ok(pool.seeds.every((s) => s.settled && Math.abs(s.y - (floorY + 0.0045)) < 1e-4));
});



