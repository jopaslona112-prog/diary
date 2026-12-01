import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOOD_MOON_SCENE_PALETTE,
  MOON_CAMERA_PRESET,
  TWILIGHT_MOON_LAYOUT,
  resolveBloodMoonForMood,
  stepTwilightMoonVisualState,
} from './twilightMoonMath';
import { CAMERA_CONTROL_LIMITS } from './cameraTouchMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { SHARED_EXTERIOR_ALIGNMENT, evaluateVistaLandmarkY } from './windowHarmonyMath';

test('TWILIGHT_MOON_LAYOUT sits cleanly above the snowy apartment roofline and behind falling snow', () => {
  const roofY = evaluateVistaLandmarkY(
    SHARED_EXTERIOR_ALIGNMENT.backVistaCenterY,
    SHARED_EXTERIOR_ALIGNMENT.backVistaHeight,
    SHARED_EXTERIOR_ALIGNMENT.backRoofRidgeV,
  );
  assert.ok(
    TWILIGHT_MOON_LAYOUT.worldY - TWILIGHT_MOON_LAYOUT.radius > roofY,
    'moon lower limb must clear the apartment roof ridge cleanly',
  );
  assert.ok(
    TWILIGHT_MOON_LAYOUT.worldZ > WINDOW_ROOM_BOUNDS.exteriorDiorama.buildingZ &&
      TWILIGHT_MOON_LAYOUT.worldZ <= WINDOW_ROOM_BOUNDS.snowBounds.zMin + 0.1,
    'moon should sit in front of the vista backdrop so it is never occluded while snow drifts in front',
  );
  assert.ok(TWILIGHT_MOON_LAYOUT.hitRadius > TWILIGHT_MOON_LAYOUT.radius);
});

test('MOON_CAMERA_PRESET respects OrbitControls limits and frames the Moon through the unobstructed central upper pane', () => {
  const { pos, target, focalWorld } = MOON_CAMERA_PRESET;

  assert.ok(pos[0] >= CAMERA_CONTROL_LIMITS.camXMin && pos[0] <= CAMERA_CONTROL_LIMITS.camXMax);
  assert.ok(pos[1] >= CAMERA_CONTROL_LIMITS.camYMin && pos[1] <= CAMERA_CONTROL_LIMITS.camYMax);
  assert.ok(
    pos[2] >= Math.max(WINDOW_ROOM_BOUNDS.wallFrontZ + 0.55, CAMERA_CONTROL_LIMITS.camZMin) &&
      pos[2] <= CAMERA_CONTROL_LIMITS.camZMax,
  );

  assert.ok(target[0] >= CAMERA_CONTROL_LIMITS.targetXMin && target[0] <= CAMERA_CONTROL_LIMITS.targetXMax);
  assert.ok(target[1] >= CAMERA_CONTROL_LIMITS.targetYMin && target[1] <= CAMERA_CONTROL_LIMITS.targetYMax);
  assert.ok(target[2] >= CAMERA_CONTROL_LIMITS.targetZMin && target[2] <= CAMERA_CONTROL_LIMITS.targetZMax);

  const dist = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
  assert.ok(dist >= CAMERA_CONTROL_LIMITS.minDistance && dist <= CAMERA_CONTROL_LIMITS.maxDistanceDesktop);

  // Verify polar angle stays within OrbitControls maxPolar so there is zero clamp snap
  const polar = Math.acos((pos[1] - target[1]) / dist);
  assert.ok(
    polar >= CAMERA_CONTROL_LIMITS.minPolar && polar <= CAMERA_CONTROL_LIMITS.maxPolar,
    `polar=${polar} must sit within [${CAMERA_CONTROL_LIMITS.minPolar}, ${CAMERA_CONTROL_LIMITS.maxPolar}]`,
  );

  // Trace ray from camera to moon center through window glass (z = -2.50)
  const sashZ = WINDOW_ROOM_BOUNDS.windowGlassZ;
  const t = (pos[2] - sashZ) / (pos[2] - TWILIGHT_MOON_LAYOUT.worldZ);
  const winX = pos[0] + t * (TWILIGHT_MOON_LAYOUT.worldX - pos[0]);
  const winY = pos[1] + t * (TWILIGHT_MOON_LAYOUT.worldY - pos[1]);

  const windowW = WINDOW_ROOM_BOUNDS.windowRightX - WINDOW_ROOM_BOUNDS.windowLeftX;
  const windowCenterX = (WINDOW_ROOM_BOUNDS.windowLeftX + WINDOW_ROOM_BOUNDS.windowRightX) * 0.5;
  const upperLeftMuntinX = windowCenterX - windowW * 0.125;
  const upperRightMuntinX = windowCenterX + windowW * 0.125;

  assert.ok(
    winX > upperLeftMuntinX + 0.25 && winX < upperRightMuntinX - 0.25,
    `moon projection winX=${winX} should clear both upper transom muntins`,
  );
  assert.ok(
    winY > 2.25 && winY < WINDOW_ROOM_BOUNDS.windowTopY - 0.35,
    `moon projection winY=${winY} should sit clearly inside the upper panoramic glass pane`,
  );
  assert.ok(Math.abs(focalWorld[0] - TWILIGHT_MOON_LAYOUT.worldX) < 0.01);
});

test('stepTwilightMoonVisualState transitions smoothly between silver twilight moon and pulsing crimson blood moon', () => {
  const hidden = stepTwilightMoonVisualState(0, 0, false, false, false, 0.1, 1.0);
  assert.equal(hidden.visible, false);
  assert.equal(hidden.bloodBlend, 0);

  // Smoothly ramps into Blood Moon + hover scale when active in twilight
  let blood = 0;
  let hover = 0;
  let state = hidden;
  for (let i = 0; i < 25; i++) {
    state = stepTwilightMoonVisualState(blood, hover, true, true, true, 0.1, 2.0 + i * 0.1);
    blood = state.bloodBlend;
    hover = state.hoverBlend;
  }
  assert.equal(state.visible, true);
  assert.ok(state.bloodBlend > 0.95, `expected bloodBlend > 0.95, got ${state.bloodBlend}`);
  assert.ok(state.hoverBlend > 0.95);
  assert.ok(state.discScale > 1.08);
  assert.ok(state.haloScale > 3.7);

  // Leaving twilight clears blood moon automatically
  assert.equal(resolveBloodMoonForMood('twilight', true), true);
  assert.equal(resolveBloodMoonForMood('lamp', true), false);
  assert.equal(resolveBloodMoonForMood('daylight', true), false);
  assert.ok(BLOOD_MOON_SCENE_PALETTE.skyHorizon[0] > BLOOD_MOON_SCENE_PALETTE.skyHorizon[2] * 3);
});
