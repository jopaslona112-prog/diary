import test from 'node:test';
import assert from 'node:assert/strict';
import { generateBattlefieldCombatants } from './troyBattleEffectsMath';
import {
  evaluateBattleSparkParticle,
  evaluateSparkTemperatureColor,
  generateBattleSparkSpecs,
} from './troySparkParticlesMath';
import { evaluateTroyTerrainY } from './troyDioramaMath';

test('evaluateSparkTemperatureColor transitions smoothly from white-hot to cooling ember red', () => {
  const [r0, g0, b0] = evaluateSparkTemperatureColor(0);
  const [rMid, gMid, bMid] = evaluateSparkTemperatureColor(0.45);
  const [rEnd, gEnd, bEnd] = evaluateSparkTemperatureColor(1.0);

  assert.ok(r0 >= 0.95 && g0 >= 0.92 && b0 >= 0.85, 'fresh spark should be incandescent white-yellow');
  assert.ok(rMid > gMid && gMid > bMid, 'mid-life spark should glow molten orange-gold');
  assert.ok(rEnd > gEnd && gEnd < 0.15 && bEnd < 0.05, 'dying spark should cool to deep ember red');
});

test('generateBattleSparkSpecs creates rich pools of sparks across all active duel clashes', () => {
  const { clashPoints } = generateBattlefieldCombatants();
  const specs = generateBattleSparkSpecs(clashPoints, 32);

  assert.equal(specs.length, clashPoints.length * 32);
  for (const s of specs) {
    assert.ok(Number.isFinite(s.vx) && Number.isFinite(s.vy) && Number.isFinite(s.vz));
    assert.ok(s.vy > 0.1, 'sparks should launch upward into visible fountains');
    assert.ok(s.lifetime >= 0.25 && s.lifetime <= 0.7);
  }
});

test('evaluateBattleSparkParticle simulates gravity, terrain bounce, and clean deactivation', () => {
  const { clashPoints } = generateBattlefieldCombatants();
  const specs = generateBattleSparkSpecs(clashPoints, 8);
  const spec = { ...specs[0], subDelay: 0, lifetime: 0.45 };
  const groundY = evaluateTroyTerrainY(spec.originX, spec.originZ);
  const omega = 4.3;
  const tImpact = (Math.PI * 0.5 - spec.duelPhase) / omega;

  const early = evaluateBattleSparkParticle(spec, tImpact + 0.04, groundY);
  assert.equal(early.active, true);
  assert.ok(early.y > spec.originY, 'spark should rise right after sword clash');
  assert.ok(early.intensity > 0.75);

  // Even late in its fall, spark should bounce and never sink below battlefield ground
  const late = evaluateBattleSparkParticle(spec, tImpact + 0.40, groundY);
  assert.equal(late.active, true);
  assert.ok(late.y >= groundY + 0.007, `spark must stay above ground (${late.y} vs ${groundY})`);

  // After lifetime expires, spark deactivates cleanly
  const expired = evaluateBattleSparkParticle(spec, tImpact + 0.55, groundY);
  assert.equal(expired.active, false);
  assert.equal(expired.size, 0);
});
