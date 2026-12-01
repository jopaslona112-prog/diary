import test from 'node:test';
import assert from 'node:assert/strict';
import { DIORAMA_SKY_ENCLOSURE, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import {
  DIORAMA_CLOUD_CLUSTERS,
  WEATHER_MOOD_PALETTES,
  WEATHER_OVERLAY_BOUNDS,
  applyRainMoodColors,
  createWeatherRainState,
  createWeatherSnowState,
  cycleWeatherOverlayMode,
  evaluateCloudClusterPosition,
  stepWeatherRainState,
  stepWeatherSnowState,
} from './weatherOverlayMath';

test('cycleWeatherOverlayMode cycles cleanly through none -> snow -> rain -> none', () => {
  assert.equal(cycleWeatherOverlayMode('none'), 'snow');
  assert.equal(cycleWeatherOverlayMode('snow'), 'rain');
  assert.equal(cycleWeatherOverlayMode('rain'), 'none');
});

test('WEATHER_OVERLAY_BOUNDS and drifting clouds stay strictly inside the Troy diorama sky boundary', () => {
  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;

  assert.ok(WEATHER_OVERLAY_BOUNDS.xMin > -halfW, 'weather X min must stay inset inside diorama');
  assert.ok(WEATHER_OVERLAY_BOUNDS.xMax < halfW, 'weather X max must stay inset inside diorama');
  assert.ok(WEATHER_OVERLAY_BOUNDS.zMin > -halfD, 'weather Z min must stay inset inside diorama');
  assert.ok(WEATHER_OVERLAY_BOUNDS.zMax < halfD, 'weather Z max must stay inset inside diorama');
  assert.ok(
    WEATHER_OVERLAY_BOUNDS.yMax < DIORAMA_SKY_ENCLOSURE.skyTopY - 0.25,
    'weather ceiling must sit cleanly below diorama sky cornice',
  );

  for (const cluster of DIORAMA_CLOUD_CLUSTERS) {
    assert.ok(cluster.puffs.length >= 5, `cloud ${cluster.id} must be a multi-puff composite`);
    for (let t = 0; t <= 24; t += 1.5) {
      const pos = evaluateCloudClusterPosition(cluster, t);
      assert.ok(pos.x > -halfW + 0.2 && pos.x < halfW - 0.2, 'cloud X stays inside sky boundary');
      assert.ok(pos.z > -halfD + 0.18 && pos.z < halfD - 0.18, 'cloud Z stays inside sky boundary');
      assert.ok(
        pos.y > 1.0 && pos.y < DIORAMA_SKY_ENCLOSURE.skyTopY - 0.1,
        'cloud floats in dedicated diorama sky headroom above citadel',
      );
    }
  }
});

test('createWeatherSnowState & stepWeatherSnowState keep all flakes finite and confined inside diorama bounds', () => {
  const snow = createWeatherSnowState(120, WEATHER_OVERLAY_BOUNDS, 42);
  assert.equal(snow.count, 120);
  assert.equal(snow.positions.length, 360);

  const initialY0 = snow.positions[1];

  for (let step = 0; step < 30; step++) {
    stepWeatherSnowState(snow, 0.1, step * 0.1);
  }

  assert.notEqual(snow.positions[1], initialY0, 'snowflakes must fall over time');

  for (let i = 0; i < snow.count; i++) {
    const x = snow.positions[i * 3];
    const y = snow.positions[i * 3 + 1];
    const z = snow.positions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(x >= WEATHER_OVERLAY_BOUNDS.xMin && x <= WEATHER_OVERLAY_BOUNDS.xMax);
    assert.ok(y >= WEATHER_OVERLAY_BOUNDS.yMin && y <= WEATHER_OVERLAY_BOUNDS.yMax);
    assert.ok(z >= WEATHER_OVERLAY_BOUNDS.zMin && z <= WEATHER_OVERLAY_BOUNDS.zMax);
  }
});

test('createWeatherRainState & stepWeatherRainState produce diagonal diorama rain streaks confined under clouds', () => {
  const rain = createWeatherRainState(90, WEATHER_OVERLAY_BOUNDS, 99);
  assert.equal(rain.count, 90);
  assert.equal(rain.segmentPositions.length, 90 * 6);
  assert.equal(rain.segmentColors.length, 90 * 6);

  // Tail vertex must be above and slightly upwind (-X) of head vertex
  const tailX = rain.segmentPositions[0];
  const tailY = rain.segmentPositions[1];
  const headX = rain.segmentPositions[3];
  const headY = rain.segmentPositions[4];
  assert.ok(tailY > headY, 'rain tail should trail above droplet head');
  assert.ok(tailX <= headX, 'positive windX should slant rain streak diagonally');

  // Tail color should be dimmer than glistening droplet tip
  assert.ok(rain.segmentColors[0] < rain.segmentColors[3], 'tail should fade smoothly relative to head');

  const prevHeadY = rain.heads[1];
  stepWeatherRainState(rain, 0.05, 0.05);
  assert.notEqual(rain.heads[1], prevHeadY, 'rain drops must advance vertically');

  // Verify extended playback keeps all drops inside diorama bounds
  for (let step = 0; step < 40; step++) {
    stepWeatherRainState(rain, 0.2, step * 0.2);
  }
  for (let i = 0; i < rain.count; i++) {
    const hx = rain.heads[i * 3];
    const hy = rain.heads[i * 3 + 1];
    const hz = rain.heads[i * 3 + 2];
    assert.ok(Number.isFinite(hx) && Number.isFinite(hy) && Number.isFinite(hz));
    assert.ok(hx >= WEATHER_OVERLAY_BOUNDS.xMin && hx <= WEATHER_OVERLAY_BOUNDS.xMax);
    assert.ok(hy >= WEATHER_OVERLAY_BOUNDS.yMin && hy <= WEATHER_OVERLAY_BOUNDS.yMax);
    assert.ok(hz >= WEATHER_OVERLAY_BOUNDS.zMin && hz <= WEATHER_OVERLAY_BOUNDS.zMax);
  }
});

test('applyRainMoodColors & WEATHER_MOOD_PALETTES differentiate clear, snow, and rain tints across moods', () => {
  const rain = createWeatherRainState(10, WEATHER_OVERLAY_BOUNDS, 7);
  applyRainMoodColors(rain, 'lamp');
  const lampHeadR = rain.segmentColors[3];
  const lampHeadB = rain.segmentColors[5];
  assert.ok(lampHeadB > 0.5 && lampHeadR > 0.5, 'lamp rain retains crisp luminous sheen');

  applyRainMoodColors(rain, 'twilight');
  const twiHeadR = rain.segmentColors[3];
  const twiHeadB = rain.segmentColors[5];
  assert.ok(twiHeadB > twiHeadR, 'twilight rain shifts toward cool blue-lavender');

  const lampSky = WEATHER_MOOD_PALETTES.lamp.skyBackdropTint;
  assert.notEqual(lampSky.none, lampSky.rain, 'stormy rain darkens diorama sky backdrop');
  assert.notEqual(lampSky.snow, lampSky.rain, 'snow and rain have distinct diorama sky moods');
});
