import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_KEY_LIGHT_POSITIONS,
  computeKeyLightShadowProjection,
  computeTroyShadowLightOffset,
  evaluateTroyTerrainNormal,
  evaluateWarriorProjectedShadow,
} from './troyWarriorShadowMath';

test('computeTroyShadowLightOffset aligns SpotLight along exact book spread keyLight direction', () => {
  for (const mood of ['lamp', 'daylight', 'twilight'] as const) {
    const [kx, ky, kz] = BOOK_KEY_LIGHT_POSITIONS[mood];
    const [ox, oy, oz] = computeTroyShadowLightOffset(mood, 4.4);
    const dist = Math.hypot(ox, oy, oz);
    assert.ok(Math.abs(dist - 4.4) < 1e-6, `distance should equal 4.4 for ${mood}`);
    const kLen = Math.hypot(kx, ky, kz);
    const dot = (ox * kx + oy * ky + oz * kz) / (dist * kLen);
    assert.ok(dot > 0.999999, `SpotLight ray must be collinear with keyLight for ${mood}`);
  }
});

test('warrior shadow direction flips horizontally between lamp/twilight and daylight matching book spread keyLight', () => {
  const lampProj = computeKeyLightShadowProjection('lamp');
  const dayProj = computeKeyLightShadowProjection('daylight');
  const twiProj = computeKeyLightShadowProjection('twilight');

  // Lamp keyLight is at (+3.6, 5.8, +3.6) -> casts shadow back-left (-X, -Z)
  assert.ok(lampProj.dirX < -0.5, 'lamp shadow should cast left (-X)');
  assert.ok(lampProj.dirZ < -0.5, 'lamp shadow should cast back (-Z)');

  // Daylight keyLight is at (-2.5, 6.8, +2.8) -> casts shadow back-right (+X, -Z)
  assert.ok(dayProj.dirX > 0.5, 'daylight shadow should flip to cast right (+X)');
  assert.ok(dayProj.dirZ < -0.5, 'daylight shadow should cast back (-Z)');

  // Twilight keyLight is lower (+4.2, 5.0, +2.6) -> longer shadow cast left-back
  assert.ok(twiProj.dirX < -0.7, 'twilight shadow should cast strongly left (-X)');
  assert.ok(twiProj.lengthRatio > lampProj.lengthRatio, 'twilight shadow should be longer than lamp');
  assert.ok(lampProj.lengthRatio > dayProj.lengthRatio, 'lamp shadow should be longer than high midday daylight');
});

test('evaluateWarriorProjectedShadow responds dynamically to lighting moods, lunges, lean, and upward bob', () => {
  const baseInput = {
    mood: 'lamp' as const,
    x: 0.06,
    z: 0.44,
    scale: 1.18,
    bobY: 0,
    torsoLean: 0,
    weaponSwing: 0,
    isRampartDefender: false,
    weapon: 'sword' as const,
  };

  const lampShadow = evaluateWarriorProjectedShadow(baseInput);
  const dayShadow = evaluateWarriorProjectedShadow({ ...baseInput, mood: 'daylight' });
  const twiShadow = evaluateWarriorProjectedShadow({ ...baseInput, mood: 'twilight' });

  // Daylight shadow is shorter and shifts toward +X relative to warrior feet; lamp & twilight shift toward -X
  assert.ok(dayShadow.lengthScale < lampShadow.lengthScale, 'daylight shadow should be shorter than lamp');
  assert.ok(twiShadow.lengthScale > lampShadow.lengthScale, 'twilight shadow should be longer than lamp');
  assert.ok(dayShadow.x > baseInput.x, 'daylight shadow center should project to +X side of feet');
  assert.ok(lampShadow.x < baseInput.x, 'lamp shadow center should project to -X side of feet');

  // Combat lunge translates the cast shadow directly with the warrior
  const lunged = evaluateWarriorProjectedShadow({ ...baseInput, x: baseInput.x + 0.04 });
  assert.ok(Math.abs(lunged.x - lampShadow.x - 0.04) < 1e-6, 'lunge must translate shadow cleanly');

  // Dynamic torso lean & weapon swing stretch the shadow; upward bob softens opacity
  const swinging = evaluateWarriorProjectedShadow({
    ...baseInput,
    torsoLean: 0.42,
    weaponSwing: 0.65,
    bobY: 0.014,
  });
  assert.ok(swinging.lengthScale > lampShadow.lengthScale, 'combat lunge lean/swing should stretch shadow');
  assert.ok(swinging.opacity < lampShadow.opacity, 'upward bob should softly reduce ground shadow opacity');
  assert.notEqual(swinging.yaw, lampShadow.yaw, 'weapon swing should subtly tilt shadow silhouette');
});

test('rampart defenders clamp shadow footprint strictly within narrow stone battlement width', () => {
  for (const mood of ['lamp', 'daylight', 'twilight'] as const) {
    const defShadow = evaluateWarriorProjectedShadow({
      mood,
      x: -0.78,
      z: 0.42,
      surfaceY: 0.515,
      scale: 0.94,
      bobY: 0,
      torsoLean: 0.15,
      weaponSwing: 0.2,
      isRampartDefender: true,
      weapon: 'bow',
    });

    assert.ok(defShadow.lengthScale <= 0.068, `defender shadow length must fit parapet in ${mood}`);
    assert.ok(defShadow.widthScale <= 0.066, `defender shadow width must fit parapet in ${mood}`);
    assert.ok(Math.hypot(defShadow.x - -0.78, defShadow.z - 0.42) <= 0.013, 'defender shadow must stay centered on wall');
    assert.equal(defShadow.normalY, 1, 'rampart top is horizontal');
    assert.ok(defShadow.y > 0.515, 'defender shadow sits slightly above rampart stone to prevent Z-fighting');
  }
});

test('evaluateTroyTerrainNormal returns valid unit normals sloping downhill off Pergamon hillside', () => {
  const [nx, ny, nz] = evaluateTroyTerrainNormal(-0.72, 0.0);
  const len = Math.hypot(nx, ny, nz);
  assert.ok(Math.abs(len - 1) < 1e-6, 'terrain normal must be unit length');
  assert.ok(ny > 0.85, 'terrain normal must point generally upward');
  assert.ok(nx > 0.04, 'Pergamon hillside descends toward +X plain, so normal tilts toward +X');
});
