import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BORIS_VIAN_SPOTIFY_OCTAL_BARS,
  WEREWOLF_SPOTIFY_OCTAL_BARS,
  decodeSpotifyCodeBars,
  encodeMediaRefToSpotifyBars,
  octalBarsToNormalizedWeights,
  resolveSpotifyTrackFromBarcode,
} from './spotifyCodeDecoder';

test('encodes and decodes reference Spotify media_ref test vectors round-trip with 0 bit errors', () => {
  const encodedBoone = encodeMediaRefToSpotifyBars('57639171874');
  assert.deepEqual(
    encodedBoone,
    [0, 5, 7, 4, 1, 4, 6, 6, 0, 2, 4, 7, 3, 4, 6, 7, 5, 5, 6, 0, 5, 0, 0],
  );

  const decodedBoone = decodeSpotifyCodeBars([
    0, 6, 6, 0, 7, 6, 0, 2, 2, 3, 1, 7, 0, 7, 6, 4, 6, 1, 4, 7, 4, 1, 0,
  ]);
  assert.equal(decodedBoone.valid, true);
  assert.equal(decodedBoone.crcValid, true);
  assert.equal(decodedBoone.hammingDistance, 0);
  assert.equal(decodedBoone.mediaReference, '26560102031');
});

test('decodes Spread 3 amber Spotify sticker to exact Olga Arefieva «Оборотень» track', () => {
  const { decoded, track } = resolveSpotifyTrackFromBarcode(WEREWOLF_SPOTIFY_OCTAL_BARS);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.crcValid, true);
  assert.equal(decoded.framingValid, true);
  assert.equal(decoded.hammingDistance, 0);
  assert.equal(decoded.mediaReference, '14083755766');
  assert.ok(track);
  assert.equal(track.spotifyUri, 'spotify:track:0XZVCyeU1oD0yI8srGdT8h');
  assert.equal(track.title, 'Оборотень');
  assert.ok(track.audioStreamUrl.startsWith('https://p.scdn.co/mp3-preview/'));
});

test('decodes Spread 4 sky-blue Spotify sticker to exact Operatsiya Plastilin «Как Борис Виан» track', () => {
  const { decoded, track } = resolveSpotifyTrackFromBarcode(BORIS_VIAN_SPOTIFY_OCTAL_BARS);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.crcValid, true);
  assert.equal(decoded.framingValid, true);
  assert.equal(decoded.hammingDistance, 0);
  assert.equal(decoded.mediaReference, '45722852629');
  assert.ok(track);
  assert.equal(track.spotifyUri, 'spotify:track:5VnDYnzPinZBgsCL8KImgX');
  assert.equal(track.title, 'Как Борис Виан');
  assert.ok(track.audioStreamUrl.startsWith('https://p.scdn.co/mp3-preview/'));
});

test('Viterbi error correction recovers exact Spotify track even with blurred single-bar optical error', () => {
  const noisyBars = [...BORIS_VIAN_SPOTIFY_OCTAL_BARS];
  noisyBars[5] = 4; // Perturb bar 5 from 3 -> 4 (single-step optical blur -> 2 Gray bit diffs or 1 bit)
  const { decoded, track } = resolveSpotifyTrackFromBarcode(noisyBars);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.crcValid, true);
  assert.equal(decoded.mediaReference, '45722852629');
  assert.equal(track?.spotifyUri, 'spotify:track:5VnDYnzPinZBgsCL8KImgX');
});

test('rejects invalid bar lengths and heavily corrupted barcodes via CRC-8', () => {
  const badLen = decodeSpotifyCodeBars([0, 1, 2]);
  assert.equal(badLen.valid, false);

  const corrupted = [0, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 0];
  const res = decodeSpotifyCodeBars(corrupted);
  assert.equal(res.valid, false);
});

test('maps octal heights [0..7] to exact Spotify SVG proportions', () => {
  const weights = octalBarsToNormalizedWeights([0, 4, 7]);
  assert.equal(weights.length, 3);
  assert.ok(weights[0] > 0.18 && weights[0] < 0.19); // 11/60
  assert.equal(weights[2], 1); // 60/60
});
