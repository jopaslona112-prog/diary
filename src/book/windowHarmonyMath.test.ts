import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateHarmonizedBackVistaPixel,
  evaluateHarmonizedRightVistaPixel,
  evaluateRightPhotoRooflineV,
  evaluateRightPhotoSkyMask,
  evaluateVistaLandmarkY,
  sampleSharedSkyGradient,
  SHARED_EXTERIOR_ALIGNMENT,
} from './windowHarmonyMath';

test('evaluateRightPhotoRooflineV tracks apartment parapet and receding roof ridge cleanly', () => {
  const leftEnd = evaluateRightPhotoRooflineV(0.18);
  const corner = evaluateRightPhotoRooflineV(0.36);
  const farEnd = evaluateRightPhotoRooflineV(0.58);
  const rightHorizon = evaluateRightPhotoRooflineV(0.85);

  assert.ok(corner < leftEnd, 'Front building corner peaks slightly higher than left edge');
  assert.ok(farEnd > corner + 0.2, 'Receding roofline slopes downward toward courtyard distance');
  assert.ok(rightHorizon > farEnd, 'Right treeline horizon sits lower than building roof');
});

test('evaluateRightPhotoSkyMask isolates overcast sky while preserving building facade and dark tree branches', () => {
  // Bright overcast sky well above building roof
  const upperSky = evaluateRightPhotoSkyMask(196, 200, 208, 0.5, 0.10);
  assert.ok(upperSky > 0.95, `Expected upper sky mask near 1, got ${upperSky}`);

  // Bright overcast sky peeking behind bare right winter trees
  const rightTreeSky = evaluateRightPhotoSkyMask(194, 198, 205, 0.85, 0.35);
  assert.ok(rightTreeSky > 0.9, `Expected sky behind bare branches to matte cleanly, got ${rightTreeSky}`);

  // Dark bare winter branch pixel in the same upper right region must NOT be masked as sky
  const darkBranch = evaluateRightPhotoSkyMask(48, 45, 44, 0.85, 0.35);
  assert.equal(darkBranch, 0, 'Dark tree branches must remain crisp silhouettes');

  // Bright white concrete building wall BELOW the roofline must NOT be masked as sky
  const whiteWall = evaluateRightPhotoSkyMask(192, 196, 202, 0.25, 0.38);
  assert.equal(whiteWall, 0, 'White concrete facade below roofline must never turn blue sky');

  // Foreground snow at bottom must NOT be masked as sky
  const roadSnow = evaluateRightPhotoSkyMask(218, 222, 228, 0.45, 0.78);
  assert.equal(roadSnow, 0, 'Foreground snowy road must never be masked as sky');
});

test('lamp evening mood harmonizes right window overcast sky to match back window cobalt twilight sky', () => {
  const sharedEveningSky = sampleSharedSkyGradient(0.28, 'lamp');
  const rightEveningSky = evaluateHarmonizedRightVistaPixel(198, 202, 210, 0.65, 0.18, 0.08, 'lamp');

  // Right window sky should now be deep cobalt blue (low R, strong B) matching the back window
  assert.ok(rightEveningSky[2] > rightEveningSky[0] * 2.5, 'Evening right sky should be rich cobalt blue');
  assert.ok(
    Math.abs(rightEveningSky[2] - sharedEveningSky[2]) < 35,
    `Right sky B (${rightEveningSky[2]}) should closely match shared sky B (${sharedEveningSky[2]})`,
  );
  assert.ok(rightEveningSky[0] < 45, `Evening sky R should be deep twilight, got ${rightEveningSky[0]}`);
});

test('daylight mood harmonizes back window night sky to match right window bright overcast winter sky', () => {
  // Typical cobalt evening sky pixel from the back courtyard photo
  const backDaySky = evaluateHarmonizedBackVistaPixel(24, 64, 128, 0.5, 0.16, 'daylight');
  const rightDaySky = evaluateHarmonizedRightVistaPixel(196, 200, 208, 0.65, 0.16, 0.06, 'daylight');

  assert.ok(backDaySky[0] > 150 && backDaySky[1] > 170 && backDaySky[2] > 190, 'Back daylight sky should lift to bright winter sky');
  assert.ok(
    Math.abs(backDaySky[0] - rightDaySky[0]) < 32 && Math.abs(backDaySky[2] - rightDaySky[2]) < 32,
    `Back (${backDaySky.join(',')}) and right (${rightDaySky.join(',')}) daylight skies should match cohesively`,
  );
});

test('lamp mood keeps building facade and dark foreground tree branches clean without blotches', () => {
  // White concrete wall pixel on facade stays cool twilight
  const wallPx = evaluateHarmonizedRightVistaPixel(195, 198, 204, 0.44, 0.42, 0.36, 'lamp');
  assert.ok(wallPx[2] > wallPx[0], 'White concrete wall should stay cool blue-hour twilight');

  // Dark foreground tree branch overlapping lower facade must stay dark/cool (never yellow blotch)
  const branchPx = evaluateHarmonizedRightVistaPixel(44, 42, 40, 0.44, 0.56, 0.50, 'lamp');
  assert.ok(branchPx[0] < 65 && branchPx[2] >= branchPx[0], `Dark branch must stay dark twilight, got ${branchPx.join(',')}`);

  // Adjacent sky pixels with slight JPEG luminance jitter should produce virtually identical smooth cobalt sky
  const skyA = evaluateHarmonizedRightVistaPixel(192, 196, 204, 0.65, 0.18, 0.08, 'lamp');
  const skyB = evaluateHarmonizedRightVistaPixel(206, 210, 218, 0.65, 0.18, 0.08, 'lamp');
  assert.ok(
    Math.abs(skyA[2] - skyB[2]) <= 1,
    `Evening sky should not amplify JPEG block luminance jitter (${skyA.join(',')} vs ${skyB.join(',')})`,
  );
});

test('back and right windows align onto the same floor elevation, ground line, and skyline', () => {
  const a = SHARED_EXTERIOR_ALIGNMENT;
  const backGround = evaluateVistaLandmarkY(a.backVistaCenterY, a.backVistaHeight, a.backBuildingBaseV);
  const rightGround = evaluateVistaLandmarkY(a.rightVistaCenterY, a.rightVistaHeightY, a.rightBuildingBaseVFull);
  const backRoof = evaluateVistaLandmarkY(a.backVistaCenterY, a.backVistaHeight, a.backRoofRidgeV);
  const rightRoof = evaluateVistaLandmarkY(a.rightVistaCenterY, a.rightVistaHeightY, a.rightRoofPeakVFull);

  assert.ok(
    Math.abs(backGround - rightGround) < 0.25,
    `Building ground bases should match across windows (back=${backGround.toFixed(2)}, right=${rightGround.toFixed(2)})`,
  );
  assert.ok(
    Math.abs(backRoof - rightRoof) < 0.20,
    `Apartment roof skylines should match across windows (back=${backRoof.toFixed(2)}, right=${rightRoof.toFixed(2)})`,
  );
  // Both roofs rise cleanly above the shared window transom (1.92) and below top frame (3.88)
  assert.ok(backRoof > 2.8 && backRoof < 3.7, `Back roof (${backRoof.toFixed(2)}) should frame cleanly above transom`);
  assert.ok(rightRoof > 2.8 && rightRoof < 3.7, `Right roof (${rightRoof.toFixed(2)}) should frame cleanly above transom`);
});
