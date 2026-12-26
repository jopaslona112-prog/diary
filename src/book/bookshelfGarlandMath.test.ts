import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBookshelfPerimeterGarlandSpec,
  cycleBookshelfGarlandMode,
  evaluateBookPullOffset,
  evaluateGarlandBulbTwinkle,
  GARLAND_PATTERN_ORDER,
  generateBookshelfBooks,
  getGarlandPatternLabel,
  projectPointInStudioView,
  STUDIO_BOOKSHELF_PLACEMENT,
  validateBookshelfClearance,
  type GarlandEdgeId,
} from './bookshelfGarlandMath';

test('STUDIO_BOOKSHELF_PLACEMENT clears the fox mural, window curtain, left wall, and Troy diorama', () => {
  const report = validateBookshelfClearance(STUDIO_BOOKSHELF_PLACEMENT);
  assert.equal(report.clearsMuralTop, true, 'Bookshelf must sit cleanly above the fox mural');
  assert.equal(report.clearsWindowLeft, true, 'Bookshelf must clear the left window opening & curtain');
  assert.equal(report.clearsLeftRoomWall, true, 'Bookshelf must stay well inside the left room wall');
  assert.equal(report.clearsTroyDiorama, true, 'Bookshelf must clear the Troy diorama enclosure');
  assert.equal(report.allClear, true);
});

test('all 4 bookshelf front corners project cleanly inside the desktop studio viewport below the HUD title', () => {
  const p = STUDIO_BOOKSHELF_PLACEMENT;
  const halfW = p.width * 0.5;
  const corners: Array<[string, [number, number, number]]> = [
    ['bottom-left', [p.centerX - halfW, p.bottomY, p.frontZ]],
    ['bottom-right', [p.centerX + halfW, p.bottomY, p.frontZ]],
    ['top-left', [p.centerX - halfW, p.topY, p.frontZ]],
    ['top-right', [p.centerX + halfW, p.topY, p.frontZ]],
  ];

  for (const [label, pt] of corners) {
    const proj = projectPointInStudioView(pt);
    assert.equal(proj.inFront, true, `${label} must be in front of studio camera`);
    assert.ok(
      proj.ndcX > -0.94 && proj.ndcX < -0.32,
      `${label} ndcX (${proj.ndcX.toFixed(2)}) should sit cleanly in the upper-left studio region`,
    );
    // Keep top edge below the top-left HUD title band (ndcY <= 0.85 leaves >= 7.5% top margin)
    assert.ok(
      proj.ndcY > 0.45 && proj.ndcY < 0.86,
      `${label} ndcY (${proj.ndcY.toFixed(2)}) should sit clearly below the HUD title and above the mural`,
    );
  }
});

test('generateBookshelfBooks packs stylized hardcover books cleanly inside the shelf cavity', () => {
  const books = generateBookshelfBooks(STUDIO_BOOKSHELF_PLACEMENT);
  assert.ok(books.length >= 12, `Expected at least 12 books, got ${books.length}`);

  const innerHalfW =
    STUDIO_BOOKSHELF_PLACEMENT.width * 0.5 - STUDIO_BOOKSHELF_PLACEMENT.sideThickness;
  const innerHeight =
    STUDIO_BOOKSHELF_PLACEMENT.height -
    STUDIO_BOOKSHELF_PLACEMENT.shelfThickness -
    STUDIO_BOOKSHELF_PLACEMENT.corniceHeight;

  for (const b of books) {
    assert.ok(b.width > 0 && b.height > 0 && b.depth > 0);
    assert.ok(
      Math.abs(b.localX) + b.width * 0.5 <= innerHalfW + 0.02,
      `Book ${b.id} overflows bookshelf interior width`,
    );
    assert.ok(
      b.localY + b.height * 0.5 <= innerHeight + 0.01,
      `Book ${b.id} overflows bookshelf interior height`,
    );
  }

  assert.ok(
    books.some((b) => b.horizontal),
    'Should include a cozy horizontal book stack for visual variety',
  );
  assert.ok(
    books.some((b) => Math.abs(b.tiltZ) > 0.05),
    'Should include at least one gently leaning book',
  );
});

test('computeBookshelfPerimeterGarlandSpec wraps all 4 perimeter edges with catenary sag and spaced bulbs', () => {
  const spec = computeBookshelfPerimeterGarlandSpec(STUDIO_BOOKSHELF_PLACEMENT);
  const edges: GarlandEdgeId[] = ['top', 'right', 'bottom', 'left'];

  assert.equal(spec.cornerPins.length, 4);
  assert.ok(spec.bulbs.length >= 24, `Expected >= 24 perimeter bulbs, got ${spec.bulbs.length}`);

  for (const edge of edges) {
    assert.ok(spec.strands[edge].length >= 12, `Strand "${edge}" should have smooth curve points`);
    const edgeBulbs = spec.bulbs.filter((b) => b.edge === edge);
    assert.ok(edgeBulbs.length >= 4, `Edge "${edge}" must have at least 4 twinkling bulbs`);
  }

  // Verify top and bottom swags dip below their corner anchor Y values
  const topCornerY = spec.cornerPins[0][1];
  const minTopWireY = Math.min(...spec.strands.top.map((pt) => pt[1]));
  assert.ok(minTopWireY < topCornerY - 0.03, 'Top garland wire should form natural draped swags');

  const bottomCornerY = spec.cornerPins[2][1];
  const minBottomWireY = Math.min(...spec.strands.bottom.map((pt) => pt[1]));
  assert.ok(
    minBottomWireY < bottomCornerY - 0.03,
    'Bottom garland wire should form natural draped swags',
  );
});

test('evaluateGarlandBulbTwinkle animates bulbs independently over time and honors studioMode + reducedMotion', () => {
  const spec = computeBookshelfPerimeterGarlandSpec(STUDIO_BOOKSHELF_PLACEMENT);
  const b0 = spec.bulbs[0];
  const b1 = spec.bulbs[7];

  const t0 = evaluateGarlandBulbTwinkle(b0, 0.2, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
  });
  const t1 = evaluateGarlandBulbTwinkle(b0, 1.85, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
  });
  const other = evaluateGarlandBulbTwinkle(b1, 0.2, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
  });

  assert.ok(Number.isFinite(t0.brightness) && t0.brightness > 0);
  assert.ok(
    Math.abs(t1.brightness - t0.brightness) > 0.02,
    'Individual bulb brightness must animate over time',
  );
  assert.ok(
    Math.abs(other.brightness - t0.brightness) > 0.01,
    'Different bulbs should twinkle out of phase rather than identically',
  );

  // Studio mode should shine brighter than non-studio mode at the same timestamp
  const nonStudio = evaluateGarlandBulbTwinkle(b0, 0.2, {
    studioActive: false,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
  });
  assert.ok(t0.brightness > nonStudio.brightness);

  // Reduced motion keeps a steady calm glow without flickering over time
  const rm0 = evaluateGarlandBulbTwinkle(b0, 0.2, {
    studioActive: true,
    reducedMotion: true,
    mood: 'lamp',
    bloodMoon: false,
  });
  const rm1 = evaluateGarlandBulbTwinkle(b0, 4.7, {
    studioActive: true,
    reducedMotion: true,
    mood: 'lamp',
    bloodMoon: false,
  });
  assert.equal(rm0.brightness, rm1.brightness);
  assert.equal(rm0.haloOpacity, rm1.haloOpacity);
});

test('bookshelf Easter egg cycles garland modes, labels, pulseBoost, and secret book pull curve', () => {
  assert.equal(GARLAND_PATTERN_ORDER.length, 4);
  let mode = GARLAND_PATTERN_ORDER[0];
  const seen = new Set<string>([mode]);
  for (let i = 0; i < GARLAND_PATTERN_ORDER.length - 1; i++) {
    mode = cycleBookshelfGarlandMode(mode);
    seen.add(mode);
    assert.ok(getGarlandPatternLabel(mode).length > 3);
  }
  assert.equal(seen.size, 4);
  assert.equal(cycleBookshelfGarlandMode(mode), GARLAND_PATTERN_ORDER[0]);

  const spec = computeBookshelfPerimeterGarlandSpec(STUDIO_BOOKSHELF_PLACEMENT);
  const bulb = spec.bulbs[3];
  const normal = evaluateGarlandBulbTwinkle(bulb, 1.0, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
    patternMode: 'golden-wave',
    pulseBoost: 0,
  });
  const boosted = evaluateGarlandBulbTwinkle(bulb, 1.0, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
    patternMode: 'golden-wave',
    pulseBoost: 0.6,
  });
  assert.ok(boosted.brightness > normal.brightness);

  const star = evaluateGarlandBulbTwinkle(bulb, 1.0, {
    studioActive: true,
    reducedMotion: false,
    mood: 'lamp',
    bloodMoon: false,
    patternMode: 'starlight',
  });
  assert.ok(Number.isFinite(star.brightness) && star.brightness > 0);

  // Secret book pull starts at 0, pulls out smoothly, and returns to 0
  assert.equal(evaluateBookPullOffset(-0.1, 1.4), 0);
  const midPull = evaluateBookPullOffset(0.55, 1.4);
  assert.ok(midPull > 0.05, `Expected noticeable forward book pull, got ${midPull}`);
  assert.equal(evaluateBookPullOffset(1.45, 1.4), 0);
});
