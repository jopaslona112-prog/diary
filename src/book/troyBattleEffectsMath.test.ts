import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BURNING_WRECK_SPECS,
  evaluateArrowArc,
  evaluateClashSparkBurst,
  evaluateMeleeDuelKinematics,
  evaluateSmokePlumeParticle,
  generateArrowVolleySpecs,
  generateBattlefieldCombatants,
} from './troyBattleEffectsMath';
import { TROY_DIORAMA_PLACEMENT, evaluateTroyTerrainY } from './troyDioramaMath';

test('generateBattlefieldCombatants places paired close-quarters duels and both factions inside bounds', () => {
  const { fighters, clashPoints } = generateBattlefieldCombatants();
  assert.ok(fighters.length >= 24, 'should populate a rich miniature battle');
  assert.ok(clashPoints.length >= 6, 'should create multiple active close-quarters duel clashes');

  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;

  let troyCount = 0;
  let achaeanCount = 0;
  for (const f of fighters) {
    assert.ok(Math.abs(f.x) < halfW - 0.15, `${f.id} X inside diorama`);
    assert.ok(Math.abs(f.z) < halfD - 0.12, `${f.id} Z inside diorama`);
    if (f.faction === 'troy') troyCount++;
    else achaeanCount++;
  }
  assert.ok(troyCount >= 10 && achaeanCount >= 10, 'both armies should be well represented');

  // Verify Hector vs. Achilles centerpiece duel fighters face each other closely
  const hector = fighters.find((f) => f.id === 'hero-duel-troy');
  const achilles = fighters.find((f) => f.id === 'hero-duel-ach');
  assert.ok(hector && achilles, 'hero duel pair should exist');
  const dist = Math.hypot(achilles.x - hector.x, achilles.z - hector.z);
  assert.ok(dist > 0.14 && dist < 0.28, `hero duel spacing should be close melee range (${dist})`);
});

test('evaluateMeleeDuelKinematics synchronizes opposing fighters so one lunges while the other blocks', () => {
  // Sample at peak of turn 0 strike: theta = PI/2
  const omega = 4.3;
  const tPeak = Math.PI / (2 * omega);
  const attacker = evaluateMeleeDuelKinematics(tPeak, 0, 0, 'sword');
  const defender = evaluateMeleeDuelKinematics(tPeak, 0, 1, 'spear');

  assert.ok(attacker.lungeForward > 0.015, 'attacker should lunge forward on strike');
  assert.ok(defender.lungeForward < 0, 'defender should brace back during parry');
  assert.ok(defender.shieldPitch > attacker.shieldPitch, 'defender should raise shield higher to block');
  assert.ok(attacker.clashImpact > 0.9 && defender.clashImpact > 0.9, 'clash impact should peak at blade contact');

  const archer = evaluateMeleeDuelKinematics(0.4, 0.2, 0, 'bow');
  assert.equal(archer.clashImpact, 0, 'archers should not emit melee clash sparks');
});

test('evaluateArrowArc traces smooth parabolic flight above terrain and hides between volleys', () => {
  const arrows = generateArrowVolleySpecs();
  assert.ok(arrows.length >= 10, 'should generate a dense volley of flaming arrows');

  const spec = arrows[0];
  const midT = spec.flightDuration * 0.5 - spec.phaseOffset;
  const mid = evaluateArrowArc(spec, midT);
  assert.equal(mid.active, true);
  assert.ok(mid.y > Math.max(spec.startY, spec.endY), 'arrow should arc clearly above both launch and landing heights');
  assert.ok(
    Math.abs(mid.y - ((spec.startY + spec.endY) * 0.5 + spec.apexHeight)) < 1e-4,
    'arrow midpoint should match exact parabolic apex',
  );
  const dirLen = Math.hypot(mid.dx, mid.dy, mid.dz);
  assert.ok(Math.abs(dirLen - 1) < 1e-4, 'arrow flight direction should be unit length');

  const idleT = spec.flightDuration + 0.2 - spec.phaseOffset;
  const idle = evaluateArrowArc(spec, idleT);
  assert.equal(idle.active, false, 'arrow should rest hidden between volleys');
});

test('evaluateSmokePlumeParticle and evaluateClashSparkBurst produce bounded finite effects', () => {
  const sStart = evaluateSmokePlumeParticle(0, 0.2, 0, 0, 0, 0.5, 0.14);
  assert.equal(sStart.opacity, 0, 'smoke starts invisible for pop-free loop');

  const sMid = evaluateSmokePlumeParticle(0, 0.2, 0, 1.5, 0, 0.5, 0.14);
  assert.ok(sMid.y > 0.35 && sMid.opacity > 0.25 && sMid.scale > 0.1, 'smoke rises, expands, and is visible mid-life');

  // Burning wrecks stay strictly on dry terrain above sea level
  for (const w of BURNING_WRECK_SPECS) {
    const ty = evaluateTroyTerrainY(w.x, w.z);
    assert.ok(ty > TROY_DIORAMA_PLACEMENT.seaLevelY + 0.015, 'burning wreckage should sit on dry ground');
  }

  // Spark burst fires immediately after impact and turns off after burstLife
  const omega = 4.3;
  const tJustAfterImpact = Math.PI / (2 * omega) + 0.05;
  const spActive = evaluateClashSparkBurst(0.1, 0.25, 0.2, tJustAfterImpact, 0, 2);
  assert.equal(spActive.active, true);
  assert.ok(spActive.scale > 0);

  const spIdle = evaluateClashSparkBurst(0.1, 0.25, 0.2, tJustAfterImpact + 0.40, 0, 2);
  assert.equal(spIdle.active, false);
});
