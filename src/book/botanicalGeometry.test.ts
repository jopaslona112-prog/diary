import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCurvedLeafGeometry,
  createFlutedCactusGeometry,
  createSculptedPetalGeometry,
  createSucculentLeafGeometry,
} from './botanicalGeometry';

test('createSculptedPetalGeometry produces valid curved petal geometry with normals, UVs, and finite bounds', () => {
  const geo = createSculptedPetalGeometry({
    length: 0.08,
    width: 0.045,
    cupDepth: 0.012,
    tipCurl: 0.01,
    tipNotch: 0.08,
  });
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  assert.ok(pos.count >= 25);
  assert.equal(norm.count, pos.count);
  assert.equal(uv.count, pos.count);
  assert.ok(geo.index && geo.index.count >= 36);

  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  assert.ok(Number.isFinite(box.min.x) && Number.isFinite(box.max.y));
  assert.ok(box.max.y > 0.06 && box.max.y <= 0.082);
  assert.ok(box.max.x - box.min.x > 0.035);
  assert.ok(box.max.z - box.min.z > 0.004, 'petal must have genuine 3D curvature/cupping');
  geo.dispose();
});

test('createCurvedLeafGeometry builds arching V-folded blade anchored at base origin', () => {
  const geo = createCurvedLeafGeometry({
    length: 0.22,
    width: 0.06,
    archOut: 0.09,
    foldDepth: 0.012,
  });
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  assert.ok(box.min.y >= -0.005);
  assert.ok(box.max.y > 0.15);
  assert.ok(box.max.z > 0.05, 'leaf must arch cleanly outward along +Z');
  geo.dispose();
});

test('createSucculentLeafGeometry and createFlutedCactusGeometry build valid sculpted volumes', () => {
  const succ = createSucculentLeafGeometry(0.08, 0.038, 0.018);
  succ.computeBoundingBox();
  assert.ok(succ.boundingBox!.max.y > 0.075);
  assert.ok(succ.boundingBox!.min.y >= -0.002);
  succ.dispose();

  const cactus = createFlutedCactusGeometry(0.09, 0.25, 9);
  cactus.computeBoundingBox();
  assert.ok(cactus.boundingBox!.max.y > 0.22);
  assert.ok(cactus.boundingBox!.max.x > 0.08);
  cactus.dispose();
});
