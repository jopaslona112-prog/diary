import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWL_CAMERA_PRESET,
  OWL_FLIGHT_CONFIG,
  OWL_IDLE_ATTENTION_CONFIG,
  OWL_WING_FLAP_CONFIG,
  STREETLAMP_LAYOUT,
  computeOwlCameraLookAngles,
  createInitialOwlInteractionState,
  evaluateTwilightOwlPose,
  resetOwlBookIdle,
  stepOwlInteractionState,
  stepTwilightOwlState,
  triggerOwlInteraction,
  type OwlFlightStateData,
} from './twilightOwlMath';
import { CAMERA_CONTROL_LIMITS } from './cameraTouchMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('STREETLAMP_LAYOUT frames the outdoor lantern and owl perch cleanly inside the main panoramic window', () => {
  // Trace ray from studio camera (-0.52, 4.24, 5.96) to perched owl head through window glass (z = -2.452)
  const camX = -0.52;
  const camY = 4.24;
  const camZ = 5.96;
  const sashZ = WINDOW_ROOM_BOUNDS.windowGlassZ + 0.048;
  const owlHeadY = STREETLAMP_LAYOUT.perchWorldY + 0.34;
  const t = (camZ - sashZ) / (camZ - STREETLAMP_LAYOUT.perchWorldZ);
  const winX = camX + t * (STREETLAMP_LAYOUT.perchWorldX - camX);
  const winY = camY + t * (owlHeadY - camY);

  const windowW = WINDOW_ROOM_BOUNDS.windowRightX - WINDOW_ROOM_BOUNDS.windowLeftX;
  const leftMullionX = WINDOW_ROOM_BOUNDS.windowLeftX + windowW * 0.24;
  const rightMullionX = WINDOW_ROOM_BOUNDS.windowRightX - windowW * 0.24;

  assert.ok(winX > leftMullionX + 0.25 && winX < rightMullionX - 0.25, `winX=${winX} should sit inside open center bay`);
  assert.ok(winY > WINDOW_ROOM_BOUNDS.windowBottomY + 0.4 && winY < 1.90, `winY=${winY} should sit below transom bar`);
});

test('OWL_CAMERA_PRESET respects OrbitControls room bounds and aims directly at the perched owl through clear glass', () => {
  const { pos, target, focalWorld } = OWL_CAMERA_PRESET;

  assert.ok(pos[0] >= CAMERA_CONTROL_LIMITS.camXMin && pos[0] <= CAMERA_CONTROL_LIMITS.camXMax);
  assert.ok(pos[1] >= CAMERA_CONTROL_LIMITS.camYMin && pos[1] <= CAMERA_CONTROL_LIMITS.camYMax);
  assert.ok(
    pos[2] >= Math.max(WINDOW_ROOM_BOUNDS.wallFrontZ + 0.55, CAMERA_CONTROL_LIMITS.camZMin) &&
      pos[2] <= CAMERA_CONTROL_LIMITS.camZMax,
  );

  assert.ok(target[0] >= CAMERA_CONTROL_LIMITS.targetXMin && target[0] <= CAMERA_CONTROL_LIMITS.targetXMax);
  assert.ok(target[1] >= CAMERA_CONTROL_LIMITS.targetYMin && target[1] <= CAMERA_CONTROL_LIMITS.targetYMax);
  assert.ok(target[2] >= CAMERA_CONTROL_LIMITS.targetZMin && target[2] <= CAMERA_CONTROL_LIMITS.targetZMax);

  const distToTarget = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
  assert.ok(distToTarget >= CAMERA_CONTROL_LIMITS.minDistance, 'preset must exceed OrbitControls minDistance');

  // Verify ray from pos through target hits focalWorld with < 1mm error
  const rayX = target[0] - pos[0];
  const rayY = target[1] - pos[1];
  const rayZ = target[2] - pos[2];
  const scale = (focalWorld[2] - pos[2]) / rayZ;
  assert.ok(Math.abs(pos[0] + rayX * scale - focalWorld[0]) < 0.001);
  assert.ok(Math.abs(pos[1] + rayY * scale - focalWorld[1]) < 0.001);

  // Verify window glass intersection clears mullions and transom
  const sashZ = WINDOW_ROOM_BOUNDS.windowGlassZ + 0.048;
  const sWin = (sashZ - pos[2]) / rayZ;
  const winX = pos[0] + rayX * sWin;
  const winY = pos[1] + rayY * sWin;
  const windowW = WINDOW_ROOM_BOUNDS.windowRightX - WINDOW_ROOM_BOUNDS.windowLeftX;
  const leftMullionX = WINDOW_ROOM_BOUNDS.windowLeftX + windowW * 0.24;
  const rightMullionX = WINDOW_ROOM_BOUNDS.windowRightX - windowW * 0.24;
  assert.ok(winX > leftMullionX + 0.3 && winX < rightMullionX - 0.3);
  assert.ok(winY > WINDOW_ROOM_BOUNDS.windowBottomY + 0.45 && winY < 1.85);
});

test('twilight owl flies in smoothly on twilight, perches on the streetlamp with a glowing eye, and departs on daylight', () => {
  let state: OwlFlightStateData = { state: 'away', flightProgress: 0, targetTwilight: false };
  const initialPose = evaluateTwilightOwlPose(state, 0);
  assert.equal(initialPose.visible, false);
  assert.equal(initialPose.eyeGlowIntensity, 0);

  // Switch to twilight: owl starts arriving
  state = stepTwilightOwlState(state, true, 0.2);
  assert.equal(state.state, 'arriving');
  const midFlight = evaluateTwilightOwlPose(state, 1.0);
  assert.equal(midFlight.visible, true);
  assert.ok(midFlight.wingFold < 0.5, 'wings should be spread in flight');
  assert.ok(midFlight.tailSpread > 0.2, 'tail feathers should fan aerodynamically in flight');

  // Advance until perched on streetlamp
  for (let i = 0; i < 30; i++) {
    state = stepTwilightOwlState(state, true, 0.12);
  }
  assert.equal(state.state, 'perched');

  const perched = evaluateTwilightOwlPose(state, 2.0);
  assert.equal(perched.visible, true);
  assert.equal(perched.wingFold, 1, 'wings should fold snugly when perched');
  assert.equal(perched.talonGrip, 1, 'talons should grip streetlamp crown when perched');
  assert.ok(Math.abs(perched.x - STREETLAMP_LAYOUT.perchWorldX) < 0.001);
  assert.ok(Math.abs(perched.y - STREETLAMP_LAYOUT.perchWorldY) < 0.02);
  assert.ok(Math.abs(perched.z - STREETLAMP_LAYOUT.perchWorldZ) < 0.001);
  assert.ok(perched.eyeGlowIntensity > 0.85, 'perched twilight owl eye must glow brightly');

  // Switch away from twilight (back to lamp/daylight): owl departs cleanly
  state = stepTwilightOwlState(state, false, 0.2);
  assert.equal(state.state, 'departing');
  for (let i = 0; i < 30; i++) {
    state = stepTwilightOwlState(state, false, 0.12);
  }
  assert.equal(state.state, 'away');
  assert.equal(evaluateTwilightOwlPose(state, 10.0).visible, false);
  assert.ok(OWL_FLIGHT_CONFIG.arriveDurationSec >= 1.35);
});

test('interactive owl reactions cycle through hoot, wing-stretch, and curious-tilt and track live pointer gaze', () => {
  const perchedFlight: OwlFlightStateData = {
    state: 'perched',
    flightProgress: 1,
    targetTwilight: true,
  };
  let inter = createInitialOwlInteractionState();

  // 1) Live hover gaze tracking turns head toward pointer and perks ear tufts
  inter = { ...inter, hovered: true, pointerYaw: 0.75, pointerPitch: -0.5 };
  for (let i = 0; i < 12; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.05);
  }
  const hoverPose = evaluateTwilightOwlPose(perchedFlight, 1.2, inter);
  assert.ok(hoverPose.headYaw > 0.35, 'owl head should track pointer yaw');
  assert.ok(hoverPose.earTuftPerkLeft > 0.15, 'ear tufts should perk attentively on hover');

  // 2) First click -> 'hoot' inflates throat sac and opens hooked beak
  const r1 = triggerOwlInteraction(inter, 'perched');
  assert.equal(r1.triggered, 'hoot');
  inter = r1.next;
  for (let i = 0; i < 4; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1); // ~20% into 2.05s hoot (first syllable peak)
  }
  const hootPose = evaluateTwilightOwlPose(perchedFlight, 1.6, inter);
  assert.ok(hootPose.throatInflate > 0.65, 'throat sac must inflate during hoot');
  assert.ok(hootPose.beakOpen > 0.45, 'lower beak must open during hoot');

  // 3) Second click -> 'wing-stretch' unfolds two-jointed wings & fans 5-feather tail
  const r2 = triggerOwlInteraction(inter, 'perched');
  assert.equal(r2.triggered, 'wing-stretch');
  inter = r2.next;
  for (let i = 0; i < 9; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1); // mid-display
  }
  const stretchPose = evaluateTwilightOwlPose(perchedFlight, 2.5, inter);
  assert.ok(stretchPose.wingFold < 0.25, 'wings must spread wide during wing-stretch');
  assert.ok(stretchPose.wingElbowFold < 0.2, 'outer primary hand-wings must extend');
  assert.ok(stretchPose.tailSpread > 0.8, 'barred tail rectrices must fan during display');

  // 4) Third click -> 'curious-tilt' cocks head sideways and settles cleanly back to idle
  const r3 = triggerOwlInteraction(inter, 'perched');
  assert.equal(r3.triggered, 'curious-tilt');
  assert.equal(r3.next.reactionCount, 3);
  inter = r3.next;
  for (let i = 0; i < 7; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1);
  }
  const tiltPose = evaluateTwilightOwlPose(perchedFlight, 3.2, inter);
  assert.ok(tiltPose.headTilt > 0.45, 'head should cock inquisitively on curious-tilt');

  // Advance past reaction completion -> returns cleanly to 'none'
  for (let i = 0; i < 20; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.12);
  }
  assert.equal(inter.activeKind, 'none');
});

test('computeOwlCameraLookAngles aims accurately toward left, right, elevated, and close-up cameras', () => {
  const [presetX, presetY, presetZ] = OWL_CAMERA_PRESET.pos;
  const presetAngles = computeOwlCameraLookAngles(presetX, presetY, presetZ);
  // Preset sits almost dead-ahead in world Z, so local yaw compensates for perchedYaw (-0.42 -> ~+0.36)
  assert.ok(presetAngles.yaw > 0.25 && presetAngles.yaw < 0.48, `preset yaw=${presetAngles.yaw}`);

  const leftCam = computeOwlCameraLookAngles(-2.2, 4.2, 5.5);
  const rightCam = computeOwlCameraLookAngles(5.2, 0.5, 2.5);
  assert.ok(rightCam.yaw > leftCam.yaw + 0.4, 'camera to the right should rotate owl head rightward');
  assert.ok(leftCam.pitch < 0, 'elevated studio camera should tilt owl head slightly upward');
  assert.ok(rightCam.pitch > 0, 'lower camera should tilt owl head slightly downward');
  assert.ok(Math.abs(rightCam.yaw) <= OWL_IDLE_ATTENTION_CONFIG.maxCameraYawRad);
  assert.ok(Math.abs(leftCam.pitch) <= OWL_IDLE_ATTENTION_CONFIG.maxCameraPitchRad);
});

test('perched owl turns toward camera with gentle head sway after prolonged book inactivity and resets on book interaction', () => {
  const perchedFlight: OwlFlightStateData = {
    state: 'perched',
    flightProgress: 1,
    targetTwilight: true,
  };
  let inter = createInitialOwlInteractionState();
  const targetRight = computeOwlCameraLookAngles(5.4, 3.4, 2.8);
  inter = {
    ...inter,
    cameraLookYaw: targetRight.yaw,
    cameraLookPitch: targetRight.pitch,
  };

  // Before threshold: idle attention remains inactive
  for (let i = 0; i < 20; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.2); // 4.0s < 8.0s threshold
  }
  assert.equal(inter.idleAttentionBlend, 0);

  // Advance well past bookIdleThresholdSec + blendInDurationSec
  for (let i = 0; i < 45; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.2); // +9.0s -> 13.0s idle
  }
  assert.ok(inter.idleAttentionBlend > 0.9, `expected idleAttentionBlend > 0.9, got ${inter.idleAttentionBlend}`);

  const poseA = evaluateTwilightOwlPose(perchedFlight, 1.4, inter);
  const poseB = evaluateTwilightOwlPose(perchedFlight, 4.2, inter);
  assert.ok(poseA.idleAttentionBlend > 0.9);
  // Owl head should clearly turn right toward the camera
  assert.ok(
    Math.abs(poseA.headYaw - targetRight.yaw) < 0.14,
    `expected headYaw (${poseA.headYaw}) near target camera yaw (${targetRight.yaw})`,
  );
  // Gentle inquisitive head tilt sway should oscillate across time
  assert.ok(
    Math.abs(poseA.headTilt - poseB.headTilt) > 0.12,
    `expected gentle head sway between t=1.4 (${poseA.headTilt}) and t=4.2 (${poseB.headTilt})`,
  );

  // User interacts with the book -> idle timer resets and attention smoothly releases
  inter = resetOwlBookIdle(inter);
  assert.equal(inter.bookIdleSec, 0);
  for (let i = 0; i < 15; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1);
  }
  assert.ok(
    inter.idleAttentionBlend < 0.1,
    `expected idleAttentionBlend to ease back near 0 after book interaction, got ${inter.idleAttentionBlend}`,
  );

  // Low-FPS wall-clock frames (dt clamped at 0.25s, idleDt = 1.8s) still track real elapsed inactivity accurately
  inter = resetOwlBookIdle(inter);
  for (let i = 0; i < 6; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.25, 1.8);
  }
  assert.ok(inter.bookIdleSec >= 10.5, `expected wall-clock bookIdleSec >= 10.5, got ${inter.bookIdleSec}`);
  assert.ok(inter.idleAttentionBlend > 0.5, `expected idleAttentionBlend > 0.5, got ${inter.idleAttentionBlend}`);
});

test('perched owl performs a lifelike 2-beat wing-flap on direct hover entry with cooldown and settles cleanly', () => {
  const perchedFlight: OwlFlightStateData = {
    state: 'perched',
    flightProgress: 1,
    targetTwilight: true,
  };
  let inter = createInitialOwlInteractionState();

  // Before hovering or periodic threshold: wings stay folded snugly
  inter = stepOwlInteractionState(inter, 'perched', 0.1);
  assert.equal(inter.wingFlapActive, false);
  const restPose = evaluateTwilightOwlPose(perchedFlight, 1.0, inter);
  assert.equal(restPose.wingFold, 1);
  assert.equal(restPose.wingFlapActive, false);

  // Cursor enters direct hover over the owl -> immediate hover-triggered wing-flap
  inter = { ...inter, hovered: true, directHovered: true };
  inter = stepOwlInteractionState(inter, 'perched', 0.1);
  assert.equal(inter.wingFlapActive, true);
  assert.equal(inter.wingFlapSource, 'hover');
  assert.equal(inter.wingFlapCount, 1);

  // Mid-flap should unfold wings wide and sweep wingFlapAngle across upstroke and downstroke
  let minWingFold = 1;
  let maxFlapAngle = -Infinity;
  let minFlapAngle = Infinity;
  for (let i = 0; i < 14; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1);
    const p = evaluateTwilightOwlPose(perchedFlight, 2.0 + i * 0.1, inter);
    minWingFold = Math.min(minWingFold, p.wingFold);
    maxFlapAngle = Math.max(maxFlapAngle, p.wingFlapAngle);
    minFlapAngle = Math.min(minFlapAngle, p.wingFlapAngle);
  }
  assert.ok(minWingFold < 0.25, `wings should unfold wide during hover flap, got minWingFold=${minWingFold}`);
  assert.ok(maxFlapAngle > 0.4, `wings should lift on upstroke, got maxFlapAngle=${maxFlapAngle}`);
  assert.ok(minFlapAngle < -0.1, `wings should sweep downward on downstroke, got minFlapAngle=${minFlapAngle}`);

  // Complete the wing-flap cycle -> returns cleanly to folded perch
  for (let i = 0; i < 6; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.1);
  }
  assert.equal(inter.wingFlapActive, false);

  // Immediate cursor leave + re-enter during cooldown should NOT spam another flap
  inter = { ...inter, hovered: false, directHovered: false };
  inter = stepOwlInteractionState(inter, 'perched', 0.1);
  inter = { ...inter, hovered: true, directHovered: true };
  inter = stepOwlInteractionState(inter, 'perched', 0.1);
  assert.equal(inter.wingFlapActive, false);
  assert.equal(inter.wingFlapCount, 1);

  // After cooldown expires, leaving & re-entering hover triggers a fresh flap
  inter = { ...inter, hovered: false, directHovered: false };
  inter = stepOwlInteractionState(inter, 'perched', 0.2, OWL_WING_FLAP_CONFIG.hoverCooldownSec + 0.5);
  inter = { ...inter, hovered: true, directHovered: true };
  inter = stepOwlInteractionState(inter, 'perched', 0.1);
  assert.equal(inter.wingFlapActive, true);
  assert.equal(inter.wingFlapSource, 'hover');
  assert.equal(inter.wingFlapCount, 2);
});

test('perched owl periodically flaps its wings on its own even without cursor hover', () => {
  const perchedFlight: OwlFlightStateData = {
    state: 'perched',
    flightProgress: 1,
    targetTwilight: true,
  };
  let inter = createInitialOwlInteractionState();

  // Advance past initialPeriodicDelaySec without hovering
  for (let i = 0; i < 32; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.2); // 6.4s > 5.8s initial delay
  }
  assert.equal(inter.wingFlapActive, true);
  assert.equal(inter.wingFlapSource, 'periodic');
  assert.equal(inter.wingFlapCount, 1);

  // Advance to mid-flap and verify unfolded wings + fanned tail
  inter = stepOwlInteractionState(inter, 'perched', 0.2);
  inter = stepOwlInteractionState(inter, 'perched', 0.2);
  const midPose = evaluateTwilightOwlPose(perchedFlight, 8.0, inter);
  assert.equal(midPose.wingFlapActive, true);
  assert.ok(midPose.wingFold < 0.35, `expected periodic flap to unfold wings, got ${midPose.wingFold}`);
  assert.ok(midPose.tailSpread > 0.45, `expected tail to fan for balance, got ${midPose.tailSpread}`);

  // Finish first periodic flap -> wings tuck cleanly back to 1.0
  for (let i = 0; i < 12; i++) {
    inter = stepOwlInteractionState(inter, 'perched', 0.2);
  }
  assert.equal(inter.wingFlapActive, false);
  const tuckedPose = evaluateTwilightOwlPose(perchedFlight, 11.0, inter);
  assert.equal(tuckedPose.wingFold, 1);
});
