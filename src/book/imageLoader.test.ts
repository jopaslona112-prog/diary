import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRetryImageUrl,
  computeRetryDelayMs,
  createQueuedDeduplicatedLoader,
} from './imageLoader';

test('computeRetryDelayMs grows exponentially and respects maxDelayMs', () => {
  assert.equal(computeRetryDelayMs(0), 0);
  const d1 = computeRetryDelayMs(1, 400, 4000);
  const d2 = computeRetryDelayMs(2, 400, 4000);
  const d3 = computeRetryDelayMs(3, 400, 4000);
  const d6 = computeRetryDelayMs(6, 400, 4000);
  assert.equal(d1, 400);
  assert.ok(d2 > d1, `expected d2 (${d2}) > d1 (${d1})`);
  assert.ok(d3 > d2, `expected d3 (${d3}) > d2 (${d2})`);
  assert.equal(d6, 4000);
});

test('buildRetryImageUrl leaves attempt 0 and data/blob URLs untouched and appends retry query otherwise', () => {
  assert.equal(buildRetryImageUrl('/assets/page.jpg', 0), '/assets/page.jpg');
  assert.equal(buildRetryImageUrl('/assets/page.jpg', 1), '/assets/page.jpg?imgRetry=1');
  assert.equal(buildRetryImageUrl('/assets/page.jpg?v=2', 2), '/assets/page.jpg?v=2&imgRetry=2');
  assert.equal(buildRetryImageUrl('data:image/png;base64,abc', 2), 'data:image/png;base64,abc');
  assert.equal(buildRetryImageUrl('blob:https://example.com/123', 3), 'blob:https://example.com/123');
});

test('createQueuedDeduplicatedLoader deduplicates concurrent requests for shared spread URLs', async () => {
  let fetchCount = 0;
  const loader = createQueuedDeduplicatedLoader(
    async (key) => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 10));
      return `loaded:${key}`;
    },
    { maxConcurrent: 4, maxRetries: 2, sleep: async () => {} },
  );

  const [left, right] = await Promise.all([
    loader.load('/spread-3.jpg'),
    loader.load('/spread-3.jpg'),
  ]);
  assert.equal(left, 'loaded:/spread-3.jpg');
  assert.equal(right, 'loaded:/spread-3.jpg');
  assert.equal(fetchCount, 1);
});

test('createQueuedDeduplicatedLoader retries transient errors and caps concurrency', async () => {
  const attempts = new Map<string, number>();
  let currentActive = 0;
  let peakActive = 0;

  const loader = createQueuedDeduplicatedLoader(
    async (key) => {
      currentActive += 1;
      peakActive = Math.max(peakActive, currentActive);
      const nextAttempt = (attempts.get(key) ?? 0) + 1;
      attempts.set(key, nextAttempt);
      await new Promise((r) => setTimeout(r, 8));
      currentActive -= 1;
      // Fail first two attempts for /flaky.jpg to simulate proxy 429 burst
      if (key === '/flaky.jpg' && nextAttempt < 3) {
        throw new Error('429 Rate exceeded');
      }
      return `ok:${key}`;
    },
    { maxConcurrent: 2, maxRetries: 3, sleep: async () => {} },
  );

  const results = await Promise.all([
    loader.load('/a.jpg'),
    loader.load('/b.jpg'),
    loader.load('/c.jpg'),
    loader.load('/flaky.jpg'),
    loader.load('/d.jpg'),
  ]);

  assert.deepEqual(results, [
    'ok:/a.jpg',
    'ok:/b.jpg',
    'ok:/c.jpg',
    'ok:/flaky.jpg',
    'ok:/d.jpg',
  ]);
  assert.equal(attempts.get('/flaky.jpg'), 3);
  assert.ok(peakActive <= 2, `peak concurrency ${peakActive} exceeded limit 2`);
});

test('createQueuedDeduplicatedLoader evicts permanently failed keys so later loads can retry', async () => {
  let shouldFail = true;
  const loader = createQueuedDeduplicatedLoader(
    async (key) => {
      if (shouldFail) throw new Error('offline');
      return `recovered:${key}`;
    },
    { maxConcurrent: 2, maxRetries: 1, sleep: async () => {} },
  );

  await assert.rejects(() => loader.load('/broken.jpg'), /offline/);
  assert.equal(loader.getCachedCount(), 0);

  shouldFail = false;
  const recovered = await loader.load('/broken.jpg');
  assert.equal(recovered, 'recovered:/broken.jpg');
  assert.equal(loader.getCachedCount(), 1);
});

test('createQueuedDeduplicatedLoader enforces minGapMs pacing between dispatches to avoid proxy bursts', async () => {
  let virtualTime = 1000;
  const sleepCalls: number[] = [];
  const loader = createQueuedDeduplicatedLoader(
    async (key) => `ok:${key}`,
    {
      maxConcurrent: 2,
      maxRetries: 0,
      minGapMs: 85,
      now: () => virtualTime,
      sleep: async (ms) => {
        sleepCalls.push(ms);
        virtualTime += ms;
      },
    },
  );

  await Promise.all([loader.load('/1.jpg'), loader.load('/2.jpg'), loader.load('/3.jpg')]);
  assert.ok(sleepCalls.length >= 2, `Expected pacing sleeps between dispatches, got ${sleepCalls.length}`);
  assert.ok(sleepCalls.every((ms) => ms >= 85));
});

test('createQueuedDeduplicatedLoader dispatches high-priority book spreads before queued normal/low room images', async () => {
  const started: string[] = [];
  const resolvers = new Map<string, () => void>();
  const loader = createQueuedDeduplicatedLoader(
    (key) => {
      started.push(key);
      return new Promise<string>((resolve) => {
        resolvers.set(key, () => resolve(`ok:${key}`));
      });
    },
    { maxConcurrent: 1, maxRetries: 0, sleep: async () => {} },
  );

  const pRoom1 = loader.load('/room-1.jpg', 'normal');
  const pLow = loader.load('/blood-moon.png', 'low');
  const pRoom2 = loader.load('/room-2.jpg', 'normal');
  const pSpread1 = loader.load('/spread-1.jpg', 'high');
  const pSpread2 = loader.load('/spread-2.jpg', 'high');

  // room-1 occupied slot 0 immediately; finish items one by one
  for (const key of ['/room-1.jpg', '/spread-1.jpg', '/spread-2.jpg', '/room-2.jpg', '/blood-moon.png']) {
    await new Promise((r) => setTimeout(r, 0));
    const done = resolvers.get(key);
    assert.ok(done, `Expected ${key} to be next in dispatch order, started so far: ${started.join(', ')}`);
    done();
  }

  await Promise.all([pRoom1, pLow, pRoom2, pSpread1, pSpread2]);
  assert.deepEqual(started, [
    '/room-1.jpg',
    '/spread-1.jpg',
    '/spread-2.jpg',
    '/room-2.jpg',
    '/blood-moon.png',
  ]);
});

