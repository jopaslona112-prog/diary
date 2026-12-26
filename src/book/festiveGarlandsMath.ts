import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';

export type FestiveGarlandMood = 'lamp' | 'daylight' | 'twilight';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface FestiveBulbSpec {
  x: number;
  y: number;
  z: number;
  /** Radius of bulb sphere */
  radius: number;
  /** Warm color tint index: 0 = champagne gold, 1 = honey amber, 2 = soft pearl warm */
  tintIndex: number;
  /** Deterministic phase offset for organic asynchronous twinkling */
  phase: number;
  /** Whether this bulb gets an additive radial glow sprite */
  hasHalo: boolean;
}

export interface FestivePineTuftSpec {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  /** 0 = deep spruce pine, 1 = rich fir green, 2 = snow-dusted evergreen */
  shadeIndex: number;
}

export interface FestiveBaubleSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** 0 = ruby crimson, 1 = antique gold, 2 = champagne pearl */
  colorIndex: number;
}

export interface FestiveStarLanternSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  cordTopY: number;
  phase: number;
}

export interface FestiveGarlandStrandLayout {
  wirePoints: Vec3Tuple[];
  bulbs: FestiveBulbSpec[];
  pineTufts: FestivePineTuftSpec[];
  baubles: FestiveBaubleSpec[];
}

export interface FestiveRoomGarlandsLayout {
  wireStrands: Vec3Tuple[][];
  bulbs: FestiveBulbSpec[];
  pineTufts: FestivePineTuftSpec[];
  baubles: FestiveBaubleSpec[];
  starLanterns: FestiveStarLanternSpec[];
}

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes all procedural New Year garland geometry placements across the cozy study room:
 * 1. Front window upper evergreen pine valance with twinkling warm fairy lights & ruby/gold baubles
 * 2. Front window left & right vertical cascading fairy-light strands
 * 3. Front windowsill warm micro-fairy strand + cozy pine sprigs tucked around candle clusters
 * 4. Left-wall upper connecting fairy-light swag linking the bookshelf to the front window
 * 5. Right winter window upper pine valance + warm fairy-light swags & baubles
 *
 * All heights strictly stay near window casings/sills so the open 3D book, Napoleon in the
 * 3rd-floor window, the Full Moon, the twilight owl, and flying Santa remain 100% unobstructed.
 */
export function buildFestiveRoomGarlandsLayout(
  compactMode: boolean = false,
): FestiveRoomGarlandsLayout {
  const rand = createSeededRand(20261225);
  const wireStrands: Vec3Tuple[][] = [];
  const bulbs: FestiveBulbSpec[] = [];
  const pineTufts: FestivePineTuftSpec[] = [];
  const baubles: FestiveBaubleSpec[] = [];
  const starLanterns: FestiveStarLanternSpec[] = [];

  const {
    deskBackZ,
    wallFrontZ,
    windowLeftX,
    windowRightX,
    windowTopY,
    windowBottomY,
    windowSillY,
  } = WINDOW_ROOM_BOUNDS;

  const frontZ = wallFrontZ + 0.085; // Just proud of the wooden window casing inside the room
  const windowW = windowRightX - windowLeftX;
  const leftMullionX = windowLeftX + windowW * 0.24;
  const rightMullionX = windowRightX - windowW * 0.24;

  // --- 1. Front Window Upper Evergreen Pine Valance & Warm Twinkling Swags ---
  {
    const startX = windowLeftX - 0.16;
    const endX = windowRightX + 0.16;
    const swags = 4;
    const segs = 48;
    const wire: Vec3Tuple[] = [];
    const pineStep = compactMode ? 2 : 1;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = startX + (endX - startX) * t;
      const bay = (t * swags) % 1;
      // Gentle max sag of 0.165 so the valance frames the upper trim without clipping the Moon/Santa
      const sag = Math.sin(bay * Math.PI) * 0.165;
      const y = windowTopY - 0.03 - sag;
      const z = frontZ + Math.sin(bay * Math.PI) * 0.035;
      wire.push({ x, y, z });

      // Lush evergreen pine sprigs fanning along the swag
      if (i % pineStep === 0) {
        const tuftsHere = compactMode ? 2 : 3;
        for (let k = 0; k < tuftsHere; k++) {
          const jitterX = (rand() - 0.5) * 0.11;
          const jitterY = (rand() - 0.5) * 0.07;
          const jitterZ = (rand() - 0.25) * 0.06;
          pineTufts.push({
            x: x + jitterX,
            y: y + jitterY,
            z: z + jitterZ,
            rotX: (rand() - 0.5) * 0.9,
            rotY: (rand() - 0.5) * 1.4,
            rotZ: (rand() - 0.5) * 2.2,
            scale: 0.72 + rand() * 0.44,
            shadeIndex: k === 2 && rand() > 0.42 ? 2 : Math.floor(rand() * 2),
          });
        }
      }

      // Warm golden fairy lights nestled in the pine valance
      if (i > 0 && i < segs && i % 2 === 0) {
        bulbs.push({
          x: x + (rand() - 0.5) * 0.03,
          y: y - 0.035 + (rand() - 0.5) * 0.02,
          z: z + 0.048,
          radius: 0.022,
          tintIndex: i % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 4 === 0,
        });
      }

      // Vintage satin glass ornaments (ruby crimson, antique gold, warm pearl)
      if (i > 1 && i < segs - 1 && i % 4 === 2) {
        baubles.push({
          x,
          y: y - 0.068,
          z: z + 0.044,
          radius: 0.042 + (i % 3) * 0.006,
          colorIndex: Math.floor(i / 4) % 3,
        });
      }
    }
    wireStrands.push(wire);
  }

  // --- 1b. Front Window Visible Transom Evergreen Pine & Fairy-Light Double Garland ---
  // Sits cleanly along the wooden middle transom bar (y ≈ 1.92) right in the default Studio view!
  // Keeps Napoleon's 3rd-floor window (above transom) and the courtyard view below completely clear.
  {
    const transomY = 1.92;
    const startX = windowLeftX + 0.02;
    const endX = windowRightX - 0.02;
    const segs = 44;
    const transomZ = wallFrontZ - 0.05;
    const wireTop: Vec3Tuple[] = [];
    const wireIcicleSwag: Vec3Tuple[] = [];
    const pineStep = compactMode ? 2 : 1;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = startX + (endX - startX) * t;
      const gentleRipple = Math.sin(t * Math.PI * 6.0) * 0.022;
      const yBar = transomY + 0.01 + gentleRipple;
      wireTop.push({ x, y: yBar, z: transomZ });

      // Lush slender frosted-pine needles hugging the horizontal wooden transom bar
      if (i % pineStep === 0) {
        const tufts = compactMode ? 1 : 2;
        for (let k = 0; k < tufts; k++) {
          pineTufts.push({
            x: x + (rand() - 0.5) * 0.09,
            y: yBar + (rand() - 0.5) * 0.036,
            z: transomZ + 0.015 + (rand() - 0.5) * 0.03,
            rotX: (rand() - 0.5) * 0.7,
            rotY: (rand() - 0.5) * 1.3,
            rotZ: Math.PI * 0.5 + (rand() - 0.5) * 0.85,
            scale: 0.46 + rand() * 0.24,
            shadeIndex: k === 1 && rand() > 0.45 ? 2 : Math.floor(rand() * 2),
          });
        }
      }

      // Dense warm twinkling fairy lights weaving along the transom pine garland
      if (i > 0 && i < segs && (compactMode ? i % 2 === 0 : true)) {
        bulbs.push({
          x,
          y: yBar - 0.014 + (rand() - 0.5) * 0.022,
          z: transomZ + 0.044,
          radius: i % 2 === 0 ? 0.021 : 0.017,
          tintIndex: i % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 3 === 0,
        });
      }

      // Miniature vintage ruby & gold baubles hanging subtly beneath the transom bar
      if (i > 2 && i < segs - 2 && i % 4 === 2) {
        baubles.push({
          x,
          y: yBar - 0.056,
          z: transomZ + 0.040,
          radius: 0.034,
          colorIndex: Math.floor(i / 4) % 3,
        });
      }

      // Secondary deeper festive fairy-light swag draped softly below the transom bar (6 scallops)
      const bay6 = (t * 6) % 1;
      const swagSag = Math.sin(bay6 * Math.PI) * 0.155;
      const ySwag = transomY - 0.04 - swagSag;
      wireIcicleSwag.push({ x, y: ySwag, z: transomZ + 0.028 });

      if (i > 0 && i < segs && i % 2 === 1) {
        bulbs.push({
          x,
          y: ySwag - 0.012,
          z: transomZ + 0.044,
          radius: 0.019,
          tintIndex: (i + 2) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 4 === 1,
        });
      }
    }
    wireStrands.push(wireTop);
    wireStrands.push(wireIcicleSwag);
  }

  // --- 1c. Vertical Wooden Mullion Spiraling Warm Fairy-Light Vines ---
  // Hugs the two structural vertical wooden window mullions tightly (±0.036m) so zero open glass
  // sightlines (Napoleon, Moon, Santa, Owl) are obstructed while creating a lush curtain-light glow!
  for (let m = 0; m < 2; m++) {
    const mx = m === 0 ? leftMullionX : rightMullionX;
    const wire: Vec3Tuple[] = [];
    const steps = compactMode ? 14 : 20;
    const topY = 3.38;
    const botY = windowBottomY + 0.16;
    const mullionZ = wallFrontZ - 0.04;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = topY + (botY - topY) * t;
      const spiralX = Math.sin(t * Math.PI * 7.0 + m * 1.5) * 0.032;
      const spiralZ = Math.cos(t * Math.PI * 7.0 + m * 1.5) * 0.018;
      wire.push({ x: mx + spiralX, y, z: mullionZ + spiralZ });

      if (i > 0 && i < steps && (compactMode ? i % 2 === 0 : true)) {
        bulbs.push({
          x: mx + spiralX * 1.15,
          y,
          z: mullionZ + 0.035,
          radius: 0.0185,
          tintIndex: (i + m) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 2 === 0,
        });
      }
    }
    wireStrands.push(wire);
  }

  // --- 2. Front Window Left & Right Vertical Cascading Fairy-Light Strands + Curtain Drape Lights ---
  const sideXs = [windowLeftX + 0.04, windowRightX - 0.04];
  for (let s = 0; s < sideXs.length; s++) {
    const baseX = sideXs[s];
    const dir = s === 0 ? 1 : -1;
    const wire: Vec3Tuple[] = [];
    const steps = 18;
    const topY = windowTopY - 0.12;
    const botY = windowBottomY + 0.18;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = topY + (botY - topY) * t;
      const swayX = Math.sin(t * Math.PI * 3.0 + s * 1.4) * 0.032 * dir;
      const x = baseX + swayX;
      const z = frontZ + 0.025;
      wire.push({ x, y, z });

      if (i > 0 && i < steps && (compactMode ? i % 2 === 0 : true)) {
        bulbs.push({
          x: x + dir * 0.014,
          y,
          z: z + 0.025,
          radius: 0.020,
          tintIndex: (i + s) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 2 === 0,
        });
      }
    }
    wireStrands.push(wire);
  }

  // --- 3. Front Windowsill Micro Fairy-Light Strand + Left/Right Evergreen Candle-Cluster Sprigs ---
  {
    const startX = windowLeftX + 0.22;
    const endX = windowRightX - 0.22;
    const sillY = windowSillY + 0.056;
    const sillZ = wallFrontZ + 0.11;
    const wire: Vec3Tuple[] = [];
    const segs = 32;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = startX + (endX - startX) * t;
      const weaveZ = sillZ + Math.sin(t * Math.PI * 6.0) * 0.048;
      const y = sillY + Math.abs(Math.sin(t * Math.PI * 6.0)) * 0.012;
      wire.push({ x, y, z: weaveZ });

      if (i > 0 && i < segs && i % 2 === 0) {
        bulbs.push({
          x,
          y: y + 0.014,
          z: weaveZ + 0.012,
          radius: 0.018,
          tintIndex: (i + 1) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 3 === 0,
        });
      }
    }
    wireStrands.push(wire);

    // Lush cozy evergreen sprigs + tiny ruby/gold baubles tucked strictly near the left & right candle clusters
    const sillClusterCenters = [
      windowLeftX + 0.36,
      windowLeftX + 0.68,
      windowLeftX + 1.00,
      windowLeftX + 1.24,
      windowRightX - 1.72,
      windowRightX - 1.40,
      windowRightX - 1.08,
      windowRightX - 0.78,
    ];
    for (let c = 0; c < sillClusterCenters.length; c++) {
      const cx = sillClusterCenters[c];
      const tuftCount = compactMode ? 2 : 5;
      for (let k = 0; k < tuftCount; k++) {
        pineTufts.push({
          x: cx + (rand() - 0.5) * 0.24,
          y: windowSillY + 0.072 + rand() * 0.032,
          z: wallFrontZ - 0.02 + (rand() - 0.5) * 0.15,
          rotX: Math.PI * 0.42 + (rand() - 0.5) * 0.35,
          rotY: (rand() - 0.5) * Math.PI,
          rotZ: (rand() - 0.5) * 0.8,
          scale: 0.62 + rand() * 0.32,
          shadeIndex: k === 4 ? 2 : k % 2,
        });
      }
      baubles.push({
        x: cx + (c % 2 === 0 ? -0.07 : 0.07),
        y: windowSillY + 0.078,
        z: wallFrontZ + 0.045,
        radius: 0.035,
        colorIndex: c % 2 === 0 ? 0 : 1,
      });
    }
  }

  // --- 4. Visible Left-Wall Warm Festive Fairy-Light & Pine Swag (linking Bookshelf to Curtain) ---
  {
    const startX = -4.38;
    const endX = windowLeftX - 0.06;
    const swags = 2;
    const segs = 26;
    const wire: Vec3Tuple[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = startX + (endX - startX) * t;
      const bay = (t * swags) % 1;
      const sag = Math.sin(bay * Math.PI) * 0.18;
      // Draped visibly right below the bookshelf bottom (2.24) & curving to the burgundy curtain tieback
      const y = 2.20 - t * 0.12 - sag;
      const z = frontZ + 0.035;
      wire.push({ x, y, z });

      if (i % (compactMode ? 4 : 2) === 0 && i > 1 && i < segs - 1) {
        pineTufts.push({
          x: x + (rand() - 0.5) * 0.06,
          y: y + 0.015,
          z: z + 0.01,
          rotX: (rand() - 0.5) * 0.6,
          rotY: (rand() - 0.5) * 1.2,
          rotZ: Math.PI * 0.5 + (rand() - 0.5) * 0.8,
          scale: 0.44 + rand() * 0.22,
          shadeIndex: i % 3 === 0 ? 2 : i % 2,
        });
      }

      if (i > 0 && i < segs && (compactMode ? i % 2 === 0 : true)) {
        bulbs.push({
          x,
          y: y - 0.018,
          z: z + 0.025,
          radius: 0.020,
          tintIndex: i % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 3 === 0,
        });
      }

      if (i === 7 || i === 14 || i === 20) {
        baubles.push({
          x,
          y: y - 0.052,
          z: z + 0.022,
          radius: 0.030,
          colorIndex: i % 3,
        });
      }
    }
    wireStrands.push(wire);
  }

  // --- 4b. Burgundy Curtain Drape Vertical Twinkling Fairy-Light Cascade ---
  {
    const wire: Vec3Tuple[] = [];
    const steps = compactMode ? 12 : 18;
    const topY = 3.22;
    const botY = 0.48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = topY + (botY - topY) * t;
      // Gently follows the inward pinch of the tied-back burgundy velvet curtain
      const curtainContourX = windowLeftX - 0.06 + Math.sin(t * Math.PI) * 0.14;
      const z = frontZ + 0.085 + Math.sin(t * Math.PI * 2.0) * 0.02;
      wire.push({ x: curtainContourX, y, z });

      if (i > 0 && i < steps && (compactMode ? i % 2 === 0 : true)) {
        bulbs.push({
          x: curtainContourX + 0.015,
          y,
          z: z + 0.022,
          radius: 0.0195,
          tintIndex: (i + 1) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 2 === 0,
        });
      }
    }
    wireStrands.push(wire);
  }

  // --- 5. Right Winter Window Upper Pine Valance + Transom Swag & Warm Fairy Lights ---
  {
    const rightX = RIGHT_WINDOW_BOUNDS.wallInnerX - 0.085;
    const startZ = RIGHT_WINDOW_BOUNDS.backZ - 0.12;
    const endZ = RIGHT_WINDOW_BOUNDS.frontZ + 0.12;
    const swags = 3;
    const segs = 36;
    const wire: Vec3Tuple[] = [];
    const transomWire: Vec3Tuple[] = [];
    const pineStep = compactMode ? 3 : 2;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = startZ + (endZ - startZ) * t;
      const bay = (t * swags) % 1;
      const sag = Math.sin(bay * Math.PI) * 0.16;
      const y = RIGHT_WINDOW_BOUNDS.topY - 0.03 - sag;
      const x = rightX - Math.sin(bay * Math.PI) * 0.03;
      wire.push({ x, y, z });

      const yTransom = RIGHT_WINDOW_BOUNDS.transomY - 0.02 - Math.sin(bay * Math.PI) * 0.12;
      transomWire.push({ x: rightX - 0.02, y: yTransom, z });

      if (i % pineStep === 0) {
        for (let k = 0; k < 2; k++) {
          pineTufts.push({
            x: x - (rand() - 0.2) * 0.05,
            y: y + (rand() - 0.5) * 0.06,
            z: z + (rand() - 0.5) * 0.12,
            rotX: (rand() - 0.5) * 1.4,
            rotY: Math.PI * 0.5 + (rand() - 0.5) * 0.9,
            rotZ: (rand() - 0.5) * 1.8,
            scale: 0.68 + rand() * 0.36,
            shadeIndex: k === 1 && rand() > 0.5 ? 2 : k % 2,
          });
        }
      }

      if (i > 0 && i < segs && i % 2 === 0) {
        bulbs.push({
          x: x - 0.042,
          y: y - 0.032,
          z,
          radius: 0.021,
          tintIndex: i % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 4 === 0,
        });
        bulbs.push({
          x: rightX - 0.048,
          y: yTransom - 0.018,
          z,
          radius: 0.018,
          tintIndex: (i + 1) % 3,
          phase: rand() * Math.PI * 2,
          hasHalo: i % 4 === 2,
        });
      }

      if (i > 1 && i < segs - 1 && i % 6 === 3) {
        baubles.push({
          x: x - 0.04,
          y: y - 0.066,
          z,
          radius: 0.040,
          colorIndex: Math.floor(i / 6) % 3,
        });
      }
    }
    wireStrands.push(wire);
    wireStrands.push(transomWire);
  }

  // --- 6. Rear Writing-Desk Edge Cozy Holiday Micro-Fairy Strand & Pine Sprigs ---
  // Tucked cleanly along the rear wall edge of the desk behind the book (clear of cat frame, doll & book)
  {
    const deskY = 0.032;
    const deskZ = deskBackZ + 0.14;
    const segments: Array<[number, number]> = [
      [-1.78, -0.52],
      [0.48, 2.02],
    ];
    for (let segIdx = 0; segIdx < segments.length; segIdx++) {
      const [sx, ex] = segments[segIdx];
      const wire: Vec3Tuple[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = sx + (ex - sx) * t;
        const z = deskZ + Math.sin(t * Math.PI * 3.0 + segIdx) * 0.04;
        wire.push({ x, y: deskY, z });
        if (i > 0 && i < steps && i % 2 === 0) {
          bulbs.push({
            x,
            y: deskY + 0.015,
            z: z + 0.01,
            radius: 0.0155,
            tintIndex: (i + segIdx) % 3,
            phase: rand() * Math.PI * 2,
            hasHalo: i % 4 === 0,
          });
        }
      }
      wireStrands.push(wire);
    }
  }

  // --- 7. Hanging Glowing 3D Paper New Year Star Lanterns (Upper Left & Right Window Corners) ---
  // Positioned strictly inside the outer left & right window casements over the snowy spruces
  // so Napoleon (center pane), flying Santa (center upper sky), and the Full Moon remain 100% clear!
  starLanterns.push(
    {
      x: windowLeftX + 0.68, // -1.28 (centered nicely inside the left upper window pane)
      y: 2.74,
      z: wallFrontZ + 0.02,
      radius: 0.19,
      cordTopY: windowTopY,
      phase: 0.4,
    },
    {
      x: windowRightX - 0.78, // 3.46 (framed warmly inside the right upper window pane)
      y: 2.70,
      z: wallFrontZ + 0.02,
      radius: 0.18,
      cordTopY: windowTopY,
      phase: 2.6,
    },
  );

  return {
    wireStrands,
    bulbs,
    pineTufts,
    baubles,
    starLanterns,
  };
}

/**
 * Evaluates smooth, cozy warm holiday twinkle brightness (0.28..1.38) for an individual fairy bulb.
 * Zero allocations; responds gracefully to lighting mood, Blood Moon, and reduced motion.
 */
export function evaluateFestiveBulbTwinkle(
  index: number,
  phase: number,
  elapsedSec: number,
  mood: FestiveGarlandMood,
  bloodMoon: boolean,
  reducedMotion: boolean = false,
): number {
  const moodBase =
    bloodMoon && mood === 'twilight'
      ? 1.18
      : mood === 'twilight'
        ? 1.14
        : mood === 'lamp'
          ? 1.02
          : 0.48;

  if (reducedMotion) {
    return moodBase * (0.94 + (index % 3) * 0.04);
  }

  const slowWave = Math.sin(elapsedSec * 1.85 + phase) * 0.16;
  const sparkleHarmonic = Math.sin(elapsedSec * 4.3 + phase * 1.7 + index * 0.37) * 0.09;
  const waveSweep = Math.sin(elapsedSec * 0.95 - index * 0.24) * 0.08;
  return Math.max(0.24, moodBase * (0.92 + slowWave + sparkleHarmonic + waveSweep));
}
