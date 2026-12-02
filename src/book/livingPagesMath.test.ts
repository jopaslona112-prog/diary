import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BORIS_VIAN_SPOTIFY_BARS,
  WEREWOLF_SPOTIFY_BARS,
  computeCutoutPlaneUvs,
  evaluateLivingPresence,
  evaluateSpotifyBarHeights,
  evaluateThemeStepNotes,
  mapPageCanvasUvToBookSurface,
  mapStickerLocalToPageUv,
  resolveLivingSpreadProfile,
} from './livingPagesMath';

test('resolveLivingSpreadProfile decodes Spotify spreads 3 and 4 to exact URIs and supports dual cinema tracks', () => {
  const totalLeaves = 7;
  assert.equal(resolveLivingSpreadProfile(0, totalLeaves), null);
  assert.equal(resolveLivingSpreadProfile(totalLeaves, totalLeaves), null);

  const s1 = resolveLivingSpreadProfile(1, totalLeaves);
  assert.ok(s1);
  assert.equal(s1.themeId, 'prelude');
  assert.equal(s1.hasSpotifyCode, false);
  assert.ok(s1.cutouts.length >= 2);

  const s2Default = resolveLivingSpreadProfile(2, totalLeaves, 0);
  const s2Alt = resolveLivingSpreadProfile(2, totalLeaves, 1);
  assert.ok(s2Default && s2Alt);
  assert.equal(s2Default.themeId, 'cinema');
  assert.match(s2Default.trackTitle, /Позови меня, небо/);
  assert.match(s2Alt.trackTitle, /У природы нет плохой погоды/);
  assert.notEqual(s2Default.audioStreamUrl, s2Alt.audioStreamUrl);
  assert.ok(s2Default.cutouts.length >= 6);

  const s3 = resolveLivingSpreadProfile(3, totalLeaves);
  assert.ok(s3);
  assert.equal(s3.themeId, 'werewolf-spotify');
  assert.equal(s3.hasSpotifyCode, true);
  assert.equal(s3.spotifyUri, 'spotify:track:0XZVCyeU1oD0yI8srGdT8h');
  assert.ok(s3.spotifyCode);
  assert.equal(s3.spotifyCode.decodedMediaReference, '14083755766');
  assert.equal(s3.spotifyCode.barWeights.length, 23);
  assert.ok(s3.cutouts.length >= 6);

  const s4 = resolveLivingSpreadProfile(4, totalLeaves);
  assert.ok(s4);
  assert.equal(s4.themeId, 'boris-vian-spotify');
  assert.equal(s4.hasSpotifyCode, true);
  assert.equal(s4.spotifyUri, 'spotify:track:5VnDYnzPinZBgsCL8KImgX');
  assert.ok(s4.spotifyCode);
  assert.equal(s4.spotifyCode.decodedMediaReference, '45722852629');
  assert.equal(s4.spotifyCode.barWeights.length, 23);
  assert.ok(s4.cutouts.length >= 7);

  const s5 = resolveLivingSpreadProfile(5, totalLeaves);
  assert.ok(s5);
  assert.equal(s5.themeId, 'you-and-i');
  assert.equal(s5.spotifyUri, 'spotify:track:55Jr6fp0GHUwoXkuFMvMgM');
  assert.match(s5.trackTitle, /Ты и я/);
  assert.ok(s5.cutouts.length >= 7);

  // Verify no pop-up cutout overlaps the 3D Spotify Code hologram on Spreads 3 and 4
  for (const sp of [s3, s4]) {
    const sc = sp.spotifyCode!;
    const scMinX = sc.centerCx - sc.widthFrac * 0.5;
    const scMaxX = sc.centerCx + sc.widthFrac * 0.5;
    const scMinY = sc.centerCy - sc.heightFrac * 0.5;
    const scMaxY = sc.centerCy + sc.heightFrac * 0.5;
    for (const c of sp.cutouts) {
      if (c.side !== sc.side) continue;
      const cMinX = c.cx - c.widthFrac * 0.5;
      const cMaxX = c.cx + c.widthFrac * 0.5;
      const cMinY = c.cy - c.heightFrac * 0.5;
      const cMaxY = c.cy + c.heightFrac * 0.5;
      const overlapsX = cMinX < scMaxX && cMaxX > scMinX;
      const overlapsY = cMinY < scMaxY && cMaxY > scMinY;
      assert.equal(
        overlapsX && overlapsY,
        false,
        `Cutout ${c.id} on spread ${sp.spreadIndex} overlaps Spotify Code hologram`,
      );
    }
  }
});

test('computeCutoutPlaneUvs maps top-left page rectangle to non-inverted Three.js plane UVs', () => {
  const uvs = computeCutoutPlaneUvs(0.5, 0.25, 0.2, 0.1);
  assert.equal(uvs.length, 8);
  assert.ok(Math.abs(uvs[0] - 0.4) < 1e-6);
  assert.ok(Math.abs(uvs[2] - 0.6) < 1e-6);
  // Top vertices (vTop = 0.8) > Bottom vertices (vBot = 0.7)
  assert.ok(uvs[1] > uvs[5]);
});

test('mapPageCanvasUvToBookSurface places left-page points at negative X and right-page points at positive X with upward normals', () => {
  const leftPt = mapPageCanvasUvToBookSurface('left', 0.423, 0.477, 2, 7, 1);
  const rightPt = mapPageCanvasUvToBookSurface('right', 0.48, 0.43, 3, 7, 1);

  assert.ok(leftPt.x < -0.5, `expected left page X < -0.5, got ${leftPt.x}`);
  assert.ok(rightPt.x > 0.5, `expected right page X > 0.5, got ${rightPt.x}`);
  assert.ok(leftPt.ny > 0.85, `expected upward left normal ny > 0.85, got ${leftPt.ny}`);
  assert.ok(rightPt.ny > 0.85, `expected right upward normal ny > 0.85, got ${rightPt.ny}`);

  const topPt = mapPageCanvasUvToBookSurface('right', 0.5, 0.1, 3, 7, 1);
  const botPt = mapPageCanvasUvToBookSurface('right', 0.5, 0.9, 3, 7, 1);
  assert.ok(topPt.z < 0 && botPt.z > 0);
});

test('mapPageCanvasUvToBookSurface lifts and pitches 3D normals cleanly when leafHoverLift > 0, and mapStickerLocalToPageUv preserves tilted sticker spans', () => {
  const s3 = resolveLivingSpreadProfile(3, 7)!;
  const sc = s3.spotifyCode!;
  assert.equal(sc.side, 'left');

  // Center of sticker maps directly back to (centerCx, centerCy)
  const centerUv = mapStickerLocalToPageUv(sc, 0, 0);
  assert.ok(Math.abs(centerUv.cx - sc.centerCx) < 1e-6);
  assert.ok(Math.abs(centerUv.cy - sc.centerCy) < 1e-6);

  // Positive localX shifts toward +cx and slightly toward +cy because tiltRad is small positive clockwise
  const rightEdgeUv = mapStickerLocalToPageUv(sc, 0.3, 0);
  const leftEdgeUv = mapStickerLocalToPageUv(sc, -0.3, 0);
  assert.ok(rightEdgeUv.cx > centerUv.cx && leftEdgeUv.cx < centerUv.cx);

  // Comparing resting vs hover-lifted left page at the Spotify sticker position
  const restCenter = mapPageCanvasUvToBookSurface('left', centerUv.cx, centerUv.cy, 2, 7, 1, undefined, 0);
  const liftedCenter = mapPageCanvasUvToBookSurface('left', centerUv.cx, centerUv.cy, 2, 7, 1, undefined, 1);
  assert.ok(
    liftedCenter.y > restCenter.y + 0.02,
    `Expected lifted sticker Y (${liftedCenter.y}) significantly above resting Y (${restCenter.y})`,
  );

  // Outer edge of left page (smaller cx, closer to u=1) lifts MORE than inner edge (larger cx)
  const restOuter = mapPageCanvasUvToBookSurface('left', leftEdgeUv.cx, leftEdgeUv.cy, 2, 7, 1, undefined, 0);
  const liftedOuter = mapPageCanvasUvToBookSurface('left', leftEdgeUv.cx, leftEdgeUv.cy, 2, 7, 1, undefined, 1);
  const restInner = mapPageCanvasUvToBookSurface('left', rightEdgeUv.cx, rightEdgeUv.cy, 2, 7, 1, undefined, 0);
  const liftedInner = mapPageCanvasUvToBookSurface('left', rightEdgeUv.cx, rightEdgeUv.cy, 2, 7, 1, undefined, 1);
  assert.ok(
    liftedOuter.y - restOuter.y > liftedInner.y - restInner.y,
    'Outer sticker edge must lift higher than spine-side edge in unison with curved leaf',
  );

  // Normal stays unit-length and acquires negative nz pitch because lower corner (cy -> 1) lifts higher than upper corner (cy -> 0)
  const nLen = Math.hypot(liftedCenter.nx, liftedCenter.ny, liftedCenter.nz);
  assert.ok(Math.abs(nLen - 1) < 1e-5, `Expected unit normal, got length ${nLen}`);
  assert.ok(
    liftedCenter.nz < -0.005,
    `Expected backward Z pitch (nz < 0) when bottom corner lifts, got nz=${liftedCenter.nz}`,
  );
  // And at rest (hoverLift = 0), nz is 0
  assert.ok(Math.abs(restCenter.nz) < 1e-6);
});

test('evaluateLivingPresence blooms when open and settled and tucks cleanly during turns or closing', () => {
  let p = 0;
  for (let i = 0; i < 30; i++) {
    p = evaluateLivingPresence(true, p, 1.0, true, 1 / 30);
  }
  assert.ok(p > 0.98, `expected presence near 1, got ${p}`);

  for (let i = 0; i < 25; i++) {
    p = evaluateLivingPresence(true, p, 1.0, false, 1 / 30);
  }
  assert.ok(p < 0.02, `expected presence to tuck near 0 during turn, got ${p}`);
});

test('evaluateSpotifyBarHeights supports live 23-band FFT spectrum and highlights laser scan crest', () => {
  const fft = new Float32Array(23).fill(0.85);
  const idleScan = evaluateSpotifyBarHeights(WEREWOLF_SPOTIFY_BARS, 1.25, 108, 1.0, 0.8, fft);
  assert.equal(idleScan.length, 23);
  for (const h of idleScan) {
    assert.ok(Number.isFinite(h) && h >= 0.1 && h <= 1.95);
  }

  const midScan = evaluateSpotifyBarHeights(BORIS_VIAN_SPOTIFY_BARS, 0.5, 116, 0.5, 0.6);
  assert.ok(midScan[11] > midScan[22] * 2.2);
});

test('evaluateThemeStepNotes yields valid finite frequencies and rhythmic accents across all 5 themes', () => {
  const themes = [
    'prelude',
    'cinema',
    'werewolf-spotify',
    'boris-vian-spotify',
    'you-and-i',
  ] as const;

  for (const theme of themes) {
    let leadCount = 0;
    for (let step = 0; step < 64; step++) {
      const ev = evaluateThemeStepNotes(theme, step);
      assert.ok(ev.stepDurationSec > 0.15 && ev.stepDurationSec < 0.6);
      assert.ok(ev.arpHz.length >= 1);
      for (const hz of ev.arpHz) {
        assert.ok(Number.isFinite(hz) && hz > 80 && hz < 1500);
      }
      if (ev.bassHz !== null) {
        assert.ok(Number.isFinite(ev.bassHz) && ev.bassHz > 40 && ev.bassHz < 400);
      }
      if (ev.leadHz !== null) {
        leadCount++;
        assert.ok(Number.isFinite(ev.leadHz) && ev.leadHz > 180 && ev.leadHz < 2000);
      }
    }
    assert.ok(leadCount >= 16, `expected rich melody for ${theme}, got ${leadCount}`);
  }
});
