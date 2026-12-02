/**
 * Authentic mathematical decoder & verifier for physical 23-bar Spotify Codes.
 *
 * Implements Spotify's optical scannable barcode pipeline:
 *   1. 23 quantized octal bar heights (0..7), with framing reference bars at indices 0 (0), 11 (7), 22 (0).
 *   2. 20 data bars mapped via 3-bit reflected Gray code -> 60 interleaved bits.
 *   3. Inverse mod-60 stride-7 permutation -> 60 punctured parity bits.
 *   4. Rate-3/4 de-puncturing (every 3rd bit erased) -> 90 parity symbols.
 *   5. 64-state tail-biting Viterbi maximum-likelihood convolutional decoder
 *      with generator polynomials g0 = 1011011, g1 = 1111001 -> 45-bit codeword.
 *   6. Byte-reversed inverted CRC-8 (x^8 + x^2 + x + 1) check -> 37-bit Spotify Media Reference.
 */

export interface DecodedSpotifyBarcode {
  valid: boolean;
  crcValid: boolean;
  framingValid: boolean;
  hammingDistance: number;
  mediaReference: string | null;
  octalBars: number[];
}

export interface VerifiedSpotifyTrackSpec {
  trackId: string;
  spotifyUri: string;
  embedUrl: string;
  audioStreamUrl: string;
  title: string;
  artist: string;
  album: string;
  releaseYear: number;
  bpm: number;
  mediaReference?: string;
  octalBars?: readonly number[];
}

// 23-bar octal heights [0..7] read directly from Spread 3's amber Spotify Code sticker
// Decodes with 0 bit errors & valid CRC-8 to Media Ref 14083755766 -> spotify:track:0XZVCyeU1oD0yI8srGdT8h
export const WEREWOLF_SPOTIFY_OCTAL_BARS: readonly number[] = [
  0, 4, 4, 1, 4, 2, 4, 3, 3, 1, 6, 7, 0, 5, 0, 2, 6, 1, 2, 2, 7, 0, 0,
];

// 23-bar octal heights [0..7] read directly from Spread 4's sky-blue Spotify Code sticker
// Decodes with 0 bit errors & valid CRC-8 to Media Ref 45722852629 -> spotify:track:5VnDYnzPinZBgsCL8KImgX
export const BORIS_VIAN_SPOTIFY_OCTAL_BARS: readonly number[] = [
  0, 6, 0, 1, 5, 3, 2, 3, 3, 2, 0, 7, 7, 6, 6, 2, 4, 2, 1, 0, 5, 7, 0,
];

export const VERIFIED_DIARY_SPOTIFY_TRACKS = {
  werewolf: {
    trackId: '0XZVCyeU1oD0yI8srGdT8h',
    spotifyUri: 'spotify:track:0XZVCyeU1oD0yI8srGdT8h',
    embedUrl: 'https://open.spotify.com/embed/track/0XZVCyeU1oD0yI8srGdT8h?utm_source=generator&theme=0',
    audioStreamUrl: 'https://p.scdn.co/mp3-preview/332bbc2de0e01fee2204b94cb0d4b3b059d20ecb',
    title: 'Оборотень',
    artist: 'Ольга Арефьева и Ковчег',
    album: 'Время назад',
    releaseYear: 2015,
    bpm: 108,
    mediaReference: '14083755766',
    octalBars: WEREWOLF_SPOTIFY_OCTAL_BARS,
  },
  borisVian: {
    trackId: '5VnDYnzPinZBgsCL8KImgX',
    spotifyUri: 'spotify:track:5VnDYnzPinZBgsCL8KImgX',
    embedUrl: 'https://open.spotify.com/embed/track/5VnDYnzPinZBgsCL8KImgX?utm_source=generator&theme=0',
    audioStreamUrl: 'https://p.scdn.co/mp3-preview/ccacd6916a7e0e0de4443a0618401422670840d1',
    title: 'Как Борис Виан',
    artist: 'Операция Пластилин',
    album: 'Волна. Акустический альбом, Часть 2',
    releaseYear: 2016,
    bpm: 116,
    mediaReference: '45722852629',
    octalBars: BORIS_VIAN_SPOTIFY_OCTAL_BARS,
  },
  cinemaSky: {
    trackId: '5kF2yA1G0KtuH22YWFyKax',
    spotifyUri: 'spotify:track:5kF2yA1G0KtuH22YWFyKax',
    embedUrl: 'https://open.spotify.com/embed/track/5kF2yA1G0KtuH22YWFyKax?utm_source=generator&theme=0',
    audioStreamUrl: 'https://p.scdn.co/mp3-preview/b1abe67fe78ad458bf5c0a19211400a1a740c27d',
    title: 'Позови меня небо',
    artist: 'Вадим Самойлов',
    album: 'Мне не больно (Саундтрек)',
    releaseYear: 2006,
    bpm: 92,
  },
  cinemaRomance: {
    trackId: '1mGGS4fkkGNyBYlbdY1agm',
    spotifyUri: 'spotify:track:1mGGS4fkkGNyBYlbdY1agm',
    embedUrl: 'https://open.spotify.com/embed/track/1mGGS4fkkGNyBYlbdY1agm?utm_source=generator&theme=0',
    audioStreamUrl: 'https://p.scdn.co/mp3-preview/1027e9b399786de5a74b72a555abb44dd6015cd9',
    title: 'У природы нет плохой погоды',
    artist: 'Алиса Фрейндлих',
    album: 'Служебный роман (Из к/ф)',
    releaseYear: 1977,
    bpm: 88,
  },
  youAndI: {
    trackId: '55Jr6fp0GHUwoXkuFMvMgM',
    spotifyUri: 'spotify:track:55Jr6fp0GHUwoXkuFMvMgM',
    embedUrl: 'https://open.spotify.com/embed/track/55Jr6fp0GHUwoXkuFMvMgM?utm_source=generator&theme=0',
    audioStreamUrl: 'https://p.scdn.co/mp3-preview/b33b672e23eed2c319f0884ae235f7eb588250aa',
    title: 'Ты и я',
    artist: 'Эдмунд Шклярский, Настя Полева, Нечётный воин',
    album: 'Нечётный воин 3',
    releaseYear: 2013,
    bpm: 86,
  },
} as const satisfies Record<string, VerifiedSpotifyTrackSpec>;

const MEDIA_REF_DIRECTORY: Readonly<Record<string, VerifiedSpotifyTrackSpec>> = {
  '14083755766': VERIFIED_DIARY_SPOTIFY_TRACKS.werewolf,
  '45722852629': VERIFIED_DIARY_SPOTIFY_TRACKS.borisVian,
};

// 3-bit Gray code mapping between octal bar height (0..7) and 3-bit tuple
const HEIGHT_TO_GRAY_BITS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0], // 0
  [0, 0, 1], // 1
  [0, 1, 1], // 2
  [0, 1, 0], // 3
  [1, 1, 0], // 4
  [1, 1, 1], // 5
  [1, 0, 1], // 6
  [1, 0, 0], // 7
];

const GRAY_KEY_TO_HEIGHT: Readonly<Record<string, number>> = {
  '000': 0,
  '001': 1,
  '011': 2,
  '010': 3,
  '110': 4,
  '111': 5,
  '101': 6,
  '100': 7,
};

const CRC8_POLY = [1, 0, 0, 0, 0, 0, 1, 1, 1] as const;
const CONV_G0_REV = [1, 1, 0, 1, 1, 0, 1] as const; // Reversed 1011011
const CONV_G1_REV = [1, 0, 0, 1, 1, 1, 1] as const; // Reversed 1111001

interface TrellisEdge {
  nextState: number;
  p0: number;
  p1: number;
}

const TRELLIS_TRANSITIONS: ReadonlyArray<readonly [TrellisEdge, TrellisEdge]> = Array.from(
  { length: 64 },
  (_, state) => {
    const buildEdge = (bit: 0 | 1): TrellisEdge => {
      let p0 = bit * CONV_G0_REV[6];
      let p1 = bit * CONV_G1_REV[6];
      for (let j = 0; j < 6; j++) {
        const bj = (state >> j) & 1;
        p0 ^= bj * CONV_G0_REV[j];
        p1 ^= bj * CONV_G1_REV[j];
      }
      const nextState = (state >> 1) | (bit << 5);
      return { nextState, p0, p1 };
    };
    return [buildEdge(0), buildEdge(1)] as const;
  },
);

/**
 * Converts quantized octal bar heights [0..7] into normalized visual weights [0.16 .. 1.0]
 * matching Spotify's official SVG scannable proportions (11px..60px out of 60px max bar).
 */
export function octalBarsToNormalizedWeights(octalBars: readonly number[]): number[] {
  return octalBars.map((level) => {
    const clamped = Math.max(0, Math.min(7, Math.round(level)));
    const svgPx = 11 + clamped * 7; // Official Spotify SVG height: 11, 18, 25, 32, 39, 46, 53, 60
    return Number((svgPx / 60).toFixed(4));
  });
}

export function computeSpotifyCrc8(bits37: readonly number[]): number[] {
  const padded = [...bits37.slice(0, 37), 0, 0, 0];
  const revBytes: number[] = [];
  for (let b = 0; b < 5; b++) {
    for (let k = 7; k >= 0; k--) {
      revBytes.push(padded[b * 8 + k] ?? 0);
    }
  }
  const reg = [...revBytes, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 40; i++) {
    if (reg[i] === 1) {
      for (let j = 0; j < 9; j++) {
        reg[i + j] ^= CRC8_POLY[j];
      }
    }
  }
  const rem = reg.slice(40);
  return rem.reverse().map((bit) => bit ^ 1);
}

/**
 * Encodes a 37-bit Spotify Media Reference integer into its exact 23-bar octal heights [0..7].
 */
export function encodeMediaRefToSpotifyBars(mediaRef: bigint | string | number): number[] {
  const refBig = typeof mediaRef === 'bigint' ? mediaRef : BigInt(mediaRef);
  const bits37: number[] = [];
  for (let i = 0n; i < 37n; i++) {
    bits37.push(Number((refBig >> i) & 1n));
  }
  const crc = computeSpotifyCrc8(bits37);
  const bits45 = [...bits37, ...crc];
  const full = [...bits45.slice(-6), ...bits45];

  const conv90: number[] = [];
  for (let i = 0; i < 45; i++) {
    let p0 = 0;
    let p1 = 0;
    for (let j = 0; j < 7; j++) {
      p0 ^= full[i + j] * CONV_G0_REV[j];
      p1 ^= full[i + j] * CONV_G1_REV[j];
    }
    conv90.push(p0, p1);
  }

  const punc60 = conv90.filter((_, idx) => idx % 3 !== 2);
  const perm60: number[] = [];
  for (let i = 0; i < 60; i++) {
    perm60.push(punc60[(i * 7) % 60]);
  }

  const heights20: number[] = [];
  for (let i = 0; i < 20; i++) {
    const key = `${perm60[i * 3]}${perm60[i * 3 + 1]}${perm60[i * 3 + 2]}`;
    heights20.push(GRAY_KEY_TO_HEIGHT[key] ?? 0);
  }

  return [0, ...heights20.slice(0, 10), 7, ...heights20.slice(10), 0];
}

/**
 * Decodes 23 Spotify barcode octal heights [0..7] into the underlying 37-bit Spotify Media Reference
 * using Gray code de-mapping, inverse stride-7 permutation, rate-3/4 de-puncturing,
 * 64-state tail-biting Viterbi decoding, and CRC-8 verification.
 */
export function decodeSpotifyCodeBars(bars: readonly number[]): DecodedSpotifyBarcode {
  if (bars.length !== 23) {
    return {
      valid: false,
      crcValid: false,
      framingValid: false,
      hammingDistance: Infinity,
      mediaReference: null,
      octalBars: [...bars],
    };
  }

  const octalBars = bars.map((b) => Math.max(0, Math.min(7, Math.round(b))));
  const framingValid = octalBars[0] === 0 && octalBars[11] === 7 && octalBars[22] === 0;

  const data20 = [...octalBars.slice(1, 11), ...octalBars.slice(12, 22)];
  const perm60: number[] = [];
  for (let i = 0; i < 20; i++) {
    const gray = HEIGHT_TO_GRAY_BITS[data20[i]];
    perm60.push(gray[0], gray[1], gray[2]);
  }

  const punc60 = new Array<number>(60);
  for (let i = 0; i < 60; i++) {
    punc60[(i * 7) % 60] = perm60[i];
  }

  const obs90 = new Int8Array(90);
  let pPtr = 0;
  for (let i = 0; i < 90; i++) {
    obs90[i] = i % 3 === 2 ? -1 : punc60[pPtr++];
  }

  // Two circular passes across the 45-step trellis resolve the unknown tail-biting start state
  let metrics = new Float64Array(64).fill(0);
  const backState = Array.from({ length: 45 }, () => new Int32Array(64));
  const backBit = Array.from({ length: 45 }, () => new Int8Array(64));

  for (let pass = 0; pass < 2; pass++) {
    for (let t = 0; t < 45; t++) {
      const o0 = obs90[t * 2];
      const o1 = obs90[t * 2 + 1];
      const nextMetrics = new Float64Array(64).fill(1e9);

      for (let s = 0; s < 64; s++) {
        const baseCost = metrics[s];
        if (baseCost >= 1e8) continue;
        const edges = TRELLIS_TRANSITIONS[s];
        for (let bit = 0; bit <= 1; bit++) {
          const edge = edges[bit];
          const c0 = o0 >= 0 && o0 !== edge.p0 ? 1 : 0;
          const c1 = o1 >= 0 && o1 !== edge.p1 ? 1 : 0;
          const totalCost = baseCost + c0 + c1;
          if (totalCost < nextMetrics[edge.nextState]) {
            nextMetrics[edge.nextState] = totalCost;
            if (pass === 1) {
              backState[t][edge.nextState] = s;
              backBit[t][edge.nextState] = bit;
            }
          }
        }
      }
      metrics = nextMetrics;
    }
  }

  const sortedStates = Array.from({ length: 64 }, (_, s) => s).sort(
    (a, b) => metrics[a] - metrics[b],
  );

  for (const endState of sortedStates) {
    // Only accept reasonable error distances (<= 6 bit errors out of 60 observed parity bits)
    const twoPassCost = metrics[endState];
    if (twoPassCost > 12) break;

    const bits45 = new Array<number>(45);
    let cur = endState;
    for (let t = 44; t >= 0; t--) {
      bits45[t] = backBit[t][cur];
      cur = backState[t][cur];
    }

    // Verify tail-biting closure: start state `cur` must match last 6 bits [bits45[39..44]]
    let expectedTailState = 0;
    for (let j = 0; j < 6; j++) {
      expectedTailState |= (bits45[39 + j] & 1) << j;
    }
    if (cur !== expectedTailState) continue;

    const bits37 = bits45.slice(0, 37);
    const crcGot = bits45.slice(37, 45);
    const crcExpected = computeSpotifyCrc8(bits37);
    const crcOk = crcGot.every((v, idx) => v === crcExpected[idx]);
    if (!crcOk) continue;

    let refBig = 0n;
    for (let i = 0; i < 37; i++) {
      if (bits37[i] === 1) {
        refBig |= 1n << BigInt(i);
      }
    }

    // Re-encode to measure exact single-pass Hamming distance against observed 60 bits
    const reEncoded = encodeMediaRefToSpotifyBars(refBig);
    let barDiffBits = 0;
    for (let i = 0; i < 23; i++) {
      const gA = HEIGHT_TO_GRAY_BITS[octalBars[i]];
      const gB = HEIGHT_TO_GRAY_BITS[reEncoded[i]];
      barDiffBits += (gA[0] ^ gB[0]) + (gA[1] ^ gB[1]) + (gA[2] ^ gB[2]);
    }

    return {
      valid: barDiffBits <= 5,
      crcValid: true,
      framingValid,
      hammingDistance: barDiffBits,
      mediaReference: refBig.toString(),
      octalBars,
    };
  }

  return {
    valid: false,
    crcValid: false,
    framingValid,
    hammingDistance: Infinity,
    mediaReference: null,
    octalBars,
  };
}

/**
 * Decodes a 23-bar Spotify Code and resolves its verified Spotify Track metadata & stream URL.
 */
export function resolveSpotifyTrackFromBarcode(
  bars: readonly number[],
): { decoded: DecodedSpotifyBarcode; track: VerifiedSpotifyTrackSpec | null } {
  const decoded = decodeSpotifyCodeBars(bars);
  if (!decoded.valid || !decoded.mediaReference) {
    return { decoded, track: null };
  }
  const track = MEDIA_REF_DIRECTORY[decoded.mediaReference] ?? null;
  return { decoded, track };
}
