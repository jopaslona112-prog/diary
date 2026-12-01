import test from 'node:test';
import assert from 'node:assert/strict';
import { TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import { generateBattlefieldCombatants } from './troyBattleEffectsMath';
import {
  TROY_AUDIO_CONFIG,
  computeDioramaSpatialAudioParams,
  computeDistanceToDioramaBox,
  computeSpatialStereoPan,
  detectDuelClashCrossings,
} from './troySpatialAudioMath';

test('computeDioramaSpatialAudioParams is silent across the room and intensifies smoothly when approaching Troy', () => {
  const rightVec = { x: 1, y: 0, z: 0 };

  // Studio overview preset (far across desk looking at the open book)
  const studio = computeDioramaSpatialAudioParams({ x: 0, y: 4.15, z: 4.75 }, rightVec, true);
  assert.equal(studio.state, 'silent');
  assert.equal(studio.masterGain, 0);

  // Troy camera preset (viewing the diorama closely)
  const [tx, ty, tz] = TROY_DIORAMA_PLACEMENT.cameraPos;
  const troyPreset = computeDioramaSpatialAudioParams({ x: tx, y: ty, z: tz }, rightVec, true);
  assert.equal(troyPreset.state, 'near');
  assert.ok(troyPreset.masterGain > 0.18 && troyPreset.masterGain < 0.75, 'moderate audible gain at Troy preset');
  assert.ok(
    troyPreset.muffleCutoffHz > TROY_AUDIO_CONFIG.minMuffleHz + 300,
    'muffling opens up as camera nears the diorama',
  );

  // Zoomed right inside the diorama sky boundary
  const insidePos = {
    x: TROY_DIORAMA_PLACEMENT.centerX + 0.3,
    y: 0.95,
    z: TROY_DIORAMA_PLACEMENT.centerZ + 0.9,
  };
  const inside = computeDioramaSpatialAudioParams(insidePos, rightVec, true);
  assert.equal(inside.state, 'inside');
  assert.ok(inside.masterGain > troyPreset.masterGain + 0.25, 'gain rises significantly when zoomed inside diorama');
  assert.ok(inside.muffleCutoffHz > troyPreset.muffleCutoffHz, 'lowpass filter opens further inside diorama');
  assert.equal(computeDistanceToDioramaBox(insidePos), 0, 'point inside sky enclosure has zero box distance');

  // Muted state always produces zero gain regardless of proximity
  const muted = computeDioramaSpatialAudioParams(insidePos, rightVec, false);
  assert.equal(muted.state, 'muted');
  assert.equal(muted.masterGain, 0);
});

test('computeSpatialStereoPan maps 3D source offsets cleanly onto left and right channels', () => {
  const camPos = { x: 0, y: 1, z: 3 };
  const camRight = { x: 1, y: 0, z: 0 };

  const panRight = computeSpatialStereoPan({ x: 2.5, y: 1, z: 2.5 }, camPos, camRight);
  const panLeft = computeSpatialStereoPan({ x: -2.5, y: 1, z: 2.5 }, camPos, camRight);
  const panCenter = computeSpatialStereoPan({ x: 0, y: 1, z: 0 }, camPos, camRight);

  assert.ok(panRight > 0.5 && panRight <= 0.88, 'source to the right pans positively');
  assert.ok(panLeft < -0.5 && panLeft >= -0.88, 'source to the left pans negatively');
  assert.ok(Math.abs(panCenter) < 1e-4, 'source directly ahead pans near center');
});

test('detectDuelClashCrossings triggers synchronized sword clashes across Troy melee duel pairs', () => {
  const { clashPoints } = generateBattlefieldCombatants();
  assert.ok(clashPoints.length >= 6, 'battlefield has paired melee duels');

  let totalTriggers = 0;
  let heroTriggers = 0;
  const dt = 0.05;
  for (let step = 0; step < 40; step++) {
    const prev = step * dt;
    const curr = (step + 1) * dt;
    const events = detectDuelClashCrossings(clashPoints, prev, curr);
    totalTriggers += events.length;
    for (const ev of events) {
      if (ev.isHeroDuel) heroTriggers++;
      assert.ok(
        Math.abs(ev.worldX - TROY_DIORAMA_PLACEMENT.centerX) < TROY_DIORAMA_PLACEMENT.width * 0.5,
        'clash world X lies strictly inside diorama',
      );
      assert.ok(
        Math.abs(ev.worldZ - TROY_DIORAMA_PLACEMENT.centerZ) < TROY_DIORAMA_PLACEMENT.depth * 0.5,
        'clash world Z lies strictly inside diorama',
      );
    }
  }

  assert.ok(totalTriggers >= 12, 'multiple staggered melee clashes fire over 2 seconds');
  assert.ok(heroTriggers >= 2, 'Hector vs Achilles hero duel triggers periodically');
  assert.equal(detectDuelClashCrossings(clashPoints, 1.0, 1.0).length, 0, 'zero dt fires nothing');
});
