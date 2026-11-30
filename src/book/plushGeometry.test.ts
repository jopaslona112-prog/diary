import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createPlushCrownCapGeometry,
  createPlushHeadGeometry,
  createPlushRuffleRingGeometry,
  createPlushRuffleStripGeometry,
  createTaperedHairLockGeometry,
  isDeskPropClearOfBook,
  PLUSH_DESK_PLACEMENT,
} from './plushGeometry';

test('createTaperedHairLockGeometry builds finite non-degenerate geometry with tapered tip', () => {
  const pts = [
    new THREE.Vector3(0.08, 1.5, 0.1),
    new THREE.Vector3(0.28, 1.25, 0.18),
    new THREE.Vector3(0.36, 0.9, 0.12),
    new THREE.Vector3(0.32, 0.55, 0.05),
  ];
  const geo = createTaperedHairLockGeometry(pts, 0.09, 0.055, 16, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;

  assert.ok(pos.count > 100);
  assert.equal(pos.count, norm.count);

  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)));
    assert.ok(Number.isFinite(pos.getY(i)));
    assert.ok(Number.isFinite(pos.getZ(i)));
    assert.ok(Number.isFinite(norm.getX(i)));
  }

  // Verify first ring (root) is also smoothly tapered so locks never poke jagged spikes through the crown
  const ringStride = 9;
  let maxRootRadius = 0;
  for (let j = 0; j < ringStride; j++) {
    const d = Math.hypot(
      pos.getX(j) - pts[0].x,
      pos.getY(j) - pts[0].y,
      pos.getZ(j) - pts[0].z,
    );
    if (d > maxRootRadius) maxRootRadius = d;
  }
  assert.ok(maxRootRadius < 0.02, `Expected tapered root radius < 0.02, got ${maxRootRadius}`);

  // Verify last ring is tightly tapered around the final control point
  const lastRingStart = 16 * ringStride;
  let maxTipRadius = 0;
  for (let j = 0; j < ringStride; j++) {
    const idx = lastRingStart + j;
    const d = Math.hypot(
      pos.getX(idx) - pts[3].x,
      pos.getY(idx) - pts[3].y,
      pos.getZ(idx) - pts[3].z,
    );
    if (d > maxTipRadius) maxTipRadius = d;
  }
  assert.ok(maxTipRadius < 0.02, `Expected tapered tip radius < 0.02, got ${maxTipRadius}`);
  geo.dispose();
});

test('createPlushRuffleRingGeometry and StripGeometry generate valid pleated meshes', () => {
  const ring = createPlushRuffleRingGeometry(0.12, 0.22, 0.07, 12, 0.02, 48);
  const strip = createPlushRuffleStripGeometry(0.28, 0.06, 0.018, 6, 24);
  assert.ok(ring.attributes.position.count > 100);
  assert.ok(strip.attributes.position.count > 50);
  ring.computeBoundingBox();
  assert.ok(ring.boundingBox && ring.boundingBox.max.x > 0.2);
  ring.dispose();
  strip.dispose();
});

test('createPlushHeadGeometry produces symmetric plump chibi head bounds', () => {
  const head = createPlushHeadGeometry(0.43);
  head.computeBoundingBox();
  const bb = head.boundingBox!;
  assert.ok(Math.abs(bb.max.x + bb.min.x) < 0.01, 'Head should be left-right symmetric');
  assert.ok(bb.max.x - bb.min.x > 0.86, 'Chibi cheeks should widen head silhouette slightly');
  head.dispose();
});

test('PLUSH_DESK_PLACEMENT sits cleanly beside the right corner of the open book with zero overlap', () => {
  assert.ok(PLUSH_DESK_PLACEMENT.x > 2.22, 'Figurine should sit on the right side of the book');
  const clear = isDeskPropClearOfBook(
    PLUSH_DESK_PLACEMENT.x,
    PLUSH_DESK_PLACEMENT.z,
    PLUSH_DESK_PLACEMENT.footprintRadius,
  );
  assert.equal(clear, true);

  // Sanity check: placing inside the open book returns false
  assert.equal(isDeskPropClearOfBook(1.5, -0.4, 0.38), false);
});

test('createPlushCrownCapGeometry maps pinch-free planar top-down UVs across the crown', () => {
  const cap = createPlushCrownCapGeometry(0.456, Math.PI * 0.55);
  const uv = cap.attributes.uv as THREE.BufferAttribute;
  const pos = cap.attributes.position as THREE.BufferAttribute;

  assert.ok(pos.count > 200);
  let apexCount = 0;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(u > 0 && u < 1, `UV u out of range: ${u}`);
    assert.ok(v > 0 && v < 1, `UV v out of range: ${v}`);
    if (Math.hypot(pos.getX(i), pos.getZ(i)) < 1e-4) {
      assert.ok(Math.abs(u - 0.5) < 1e-3 && Math.abs(v - 0.5) < 1e-3);
      apexCount++;
    }
  }
  assert.ok(apexCount > 0, 'Expected crown apex vertices at UV center (0.5, 0.5)');
  cap.dispose();
});
