import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIORAMA_BIRD_BOUNDS,
  DIORAMA_BIRD_SPECS,
  evaluateDioramaBirdPose,
} from './dioramaBirdsMath';
import { DIORAMA_SKY_ENCLOSURE, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';

test('DIORAMA_BIRD_SPECS stay strictly inside Troy diorama sky boundary across full flight cycles', () => {
  assert.ok(DIORAMA_BIRD_SPECS.length >= 5, 'should spawn a lively flock of soaring birds');

  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;

  for (const spec of DIORAMA_BIRD_SPECS) {
    for (const weather of ['none', 'snow', 'rain'] as const) {
      for (let t = 0; t <= 24; t += 0.35) {
        const pose = evaluateDioramaBirdPose(spec, t, weather);
        assert.ok(Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.z));
        assert.ok(pose.x >= -halfW + 0.1 && pose.x <= halfW - 0.1, `x=${pose.x} within diorama width`);
        assert.ok(pose.z >= -halfD + 0.1 && pose.z <= halfD - 0.1, `z=${pose.z} within diorama depth`);
        assert.ok(
          pose.y >= DIORAMA_BIRD_BOUNDS.yMin && pose.y <= DIORAMA_SKY_ENCLOSURE.skyTopY - 0.1,
          `y=${pose.y} cleanly above Troy citadel and below sky top`,
        );
      }
    }
  }
});

test('evaluateDioramaBirdPose produces articulated flapping wing angles and curved banking flight', () => {
  const gull = DIORAMA_BIRD_SPECS[0];
  let minWing = Infinity;
  let maxWing = -Infinity;
  let minRoll = Infinity;
  let maxRoll = -Infinity;
  const xs = new Set<number>();

  for (let t = 0; t <= 12; t += 0.12) {
    const pose = evaluateDioramaBirdPose(gull, t, 'none');
    minWing = Math.min(minWing, pose.innerWingAngle);
    maxWing = Math.max(maxWing, pose.innerWingAngle);
    minRoll = Math.min(minRoll, pose.roll);
    maxRoll = Math.max(maxRoll, pose.roll);
    xs.add(Math.round(pose.x * 100));
  }

  assert.ok(maxWing - minWing > 0.45, 'bird wings must visibly flap through upstroke and downstroke');
  assert.ok(Math.abs(minRoll) > 0.04 || Math.abs(maxRoll) > 0.04, 'bird should bank naturally into turns');
  assert.ok(xs.size > 20, 'bird should traverse a wide sky orbit across the diorama');
});
