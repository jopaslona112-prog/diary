import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STICK_BUG_BASE_HEIGHT,
  STICK_BUG_BONSAI_PALETTES,
  STICK_BUG_LEGS,
  evaluateStickBugDancePose,
  getStickBugPaletteForBonsai,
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
