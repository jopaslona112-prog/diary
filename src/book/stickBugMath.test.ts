import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STICK_BUG_BASE_HEIGHT,
  STICK_BUG_BONSAI_PALETTES,
  STICK_BUG_LEGS,
  STICK_BUG_PET_REACTIONS,
  evaluateStickBugDancePose,
  evaluateStickBugPetPose,
  getStickBugPaletteForBonsai,
  getStickBugPetReactionMeta,
  pickRandomStickBugReaction,
  solveStickBugLegIK,
} from './stickBugMath';

test('stick bug defines all 6 articulated legs with front pair reaching furthest forward', () => {
  assert.equal(STICK_BUG_LEGS.length, 6);
  const frontLeft = STICK_BUG_LEGS.find((l) => l.id === 'front-left')!;
  const rearLeft = STICK_BUG_LEGS.find((l) => l.id === 'rear-left')!;
  assert.ok(frontLeft.footAnchor.z > 0.1, 'front legs should reach far forward like the meme pose');
  assert.ok(rearLeft.footAnchor.z < -0.05, 'rear legs should brace behind abdomen');
  for (const leg of STICK_BUG_LEGS) {
    assert.equal(leg.footAnchor.y, 0, 'all 6 feet rest cleanly on y = 0 perch surface');
  }
});

test('evaluateStickBugDancePose produces rhythmic side-to-side sway and bounded bounce', () => {
  const p0 = evaluateStickBugDancePose(0, 0);
  const pQuarter = evaluateStickBugDancePose(0.122, 0);
  const pThreeQuarter = evaluateStickBugDancePose(0.366, 0);

  assert.ok(pQuarter.bodyOffset.z > 0.01);
  assert.ok(pThreeQuarter.bodyOffset.z < -0.01);
  assert.ok(pQuarter.bodyOffset.y < STICK_BUG_BASE_HEIGHT);

  const boosted = evaluateStickBugDancePose(0.122, 1.0);
  assert.ok(Math.abs(boosted.bodyOffset.z) > Math.abs(p0.bodyOffset.z));
});

test('solveStickBugLegIK preserves exact femur and tibia segment lengths and lifts knee above perch', () => {
  const pose = evaluateStickBugDancePose(0.14, 0.5);
  for (const leg of STICK_BUG_LEGS) {
    const hip = {
      x: pose.bodyOffset.x + leg.hipLocal.x,
      y: pose.bodyOffset.y + leg.hipLocal.y,
      z: pose.bodyOffset.z + leg.hipLocal.z,
    };
    const ik = solveStickBugLegIK(hip, leg.footAnchor, leg.femurLen, leg.tibiaLen, leg.kneePole);
    const femurDist = Math.hypot(
      ik.knee.x - ik.hip.x,
      ik.knee.y - ik.hip.y,
      ik.knee.z - ik.hip.z,
    );
    const tibiaDist = Math.hypot(
      ik.foot.x - ik.knee.x,
      ik.foot.y - ik.knee.y,
      ik.foot.z - ik.knee.z,
    );
    assert.ok(Math.abs(femurDist - leg.femurLen) < 0.002, `femur length preserved for ${leg.id}`);
    assert.ok(Math.abs(tibiaDist - leg.tibiaLen) < 0.002, `tibia length preserved for ${leg.id}`);
    assert.ok(ik.knee.y > ik.foot.y + 0.02, `knee elevates above perch for ${leg.id}`);
  }
});

test('stick bug camouflage palettes provide distinct natural bonsai-matched colors with safe fallback', () => {
  const pine = getStickBugPaletteForBonsai('bonsai-pine');
  const sakura = getStickBugPaletteForBonsai('bonsai-sakura');
  const maple = getStickBugPaletteForBonsai('bonsai-maple');
  const ficus = getStickBugPaletteForBonsai('bonsai-ficus');
  const fallback = getStickBugPaletteForBonsai('unknown-species');

  assert.equal(Object.keys(STICK_BUG_BONSAI_PALETTES).length, 4);
  assert.equal(fallback.species, 'bonsai-pine');
  const uniqueBodies = new Set([pine.bodyHex, sakura.bodyHex, maple.bodyHex, ficus.bodyHex]);
  assert.equal(uniqueBodies.size, 4, 'each bonsai species should give the stick bug distinct camouflage');
  for (const pal of [pine, sakura, maple, ficus]) {
    assert.match(pal.bodyHex, /^#[0-9a-f]{6}$/i);
    assert.match(pal.dorsalHex, /^#[0-9a-f]{6}$/i);
    assert.match(pal.limbHex, /^#[0-9a-f]{6}$/i);
    assert.match(pal.jointHex, /^#[0-9a-f]{6}$/i);
    assert.match(pal.twigHex, /^#[0-9a-f]{6}$/i);
  }
});

test('pickRandomStickBugReaction selects valid reactions and never repeats the previous one immediately', () => {
  assert.equal(STICK_BUG_PET_REACTIONS.length, 4);
  for (const prev of STICK_BUG_PET_REACTIONS) {
    for (const sample of [0, 0.15, 0.49, 0.72, 0.99]) {
      const next = pickRandomStickBugReaction(prev, () => sample);
      assert.notEqual(next, prev, `should not repeat ${prev} at sample ${sample}`);
      assert.ok(getStickBugPetReactionMeta(next).durationSec > 1.5);
      assert.ok(getStickBugPetReactionMeta(next).labelRu.length > 8);
    }
  }
});

test('evaluateStickBugPetPose drives distinct freeze, head-turn, happy-wiggle, and shy-crouch choreography within safe IK bounds', () => {
  // Freeze suppresses dance weight nearly to zero and lowers body along perch
  const freezePose = evaluateStickBugPetPose(1.12, {
    activeReaction: 'freeze',
    reactionElapsed: 1.0,
    reactionDuration: 2.35,
    strokePulse: 0,
    hovered: false,
  });
  assert.ok(freezePose.danceWeight < 0.1, 'freeze should almost completely still the dance');
  assert.ok(freezePose.bodyOffset.y < STICK_BUG_BASE_HEIGHT - 0.008);

  // Head-turn rotates head decisively toward the viewer (+X => positive headYaw)
  const turnPose = evaluateStickBugPetPose(1.12, {
    activeReaction: 'head-turn',
    reactionElapsed: 1.0,
    reactionDuration: 2.45,
    strokePulse: 0,
    hovered: false,
  });
  assert.ok(turnPose.headYaw > 0.7, 'head-turn should clearly turn the head toward the user');
  assert.ok(Math.abs(turnPose.headRoll) > 0.1, 'head-turn adds an inquisitive tilt');

  // Shy-crouch dips low during early phase and stretches tall in second half
  const crouchEarly = evaluateStickBugPetPose(1.12, {
    activeReaction: 'shy-crouch',
    reactionElapsed: 0.6,
    reactionDuration: 2.3,
    strokePulse: 0,
    hovered: false,
  });
  const crouchLate = evaluateStickBugPetPose(1.12, {
    activeReaction: 'shy-crouch',
    reactionElapsed: 1.65,
    reactionDuration: 2.3,
    strokePulse: 0,
    hovered: false,
  });
  assert.ok(crouchLate.bodyOffset.y > crouchEarly.bodyOffset.y + 0.015, 'shy-crouch should rise into a stretch');

  // Immediate stroke pulse dips body smoothly on touch impact
  const stroked = evaluateStickBugPetPose(0.5, {
    activeReaction: 'happy-wiggle',
    reactionElapsed: 0.12,
    reactionDuration: 2.65,
    strokePulse: 0.5,
    hovered: false,
  });
  assert.ok(stroked.strokeSquash > 0.01);

  // Every reaction pose stays cleanly solvable by 2-bone IK
  for (const kind of STICK_BUG_PET_REACTIONS) {
    const meta = getStickBugPetReactionMeta(kind);
    const pose = evaluateStickBugPetPose(2.3, {
      activeReaction: kind,
      reactionElapsed: meta.durationSec * 0.45,
      reactionDuration: meta.durationSec,
      strokePulse: 0.25,
      hovered: true,
    });
    for (const leg of STICK_BUG_LEGS) {
      const hip = {
        x: pose.bodyOffset.x + leg.hipLocal.x,
        y: pose.bodyOffset.y + leg.hipLocal.y,
        z: pose.bodyOffset.z + leg.hipLocal.z,
      };
      const ik = solveStickBugLegIK(hip, leg.footAnchor, leg.femurLen, leg.tibiaLen, leg.kneePole);
      assert.ok(Number.isFinite(ik.knee.x) && Number.isFinite(ik.knee.y) && Number.isFinite(ik.knee.z));
      assert.ok(ik.knee.y > 0.015, `knee remains elevated during ${kind} for ${leg.id}`);
    }
  }
});
