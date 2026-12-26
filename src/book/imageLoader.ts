export interface ImageRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Pure exponential backoff schedule for transient asset load failures
 * (e.g. proxy rate-limit bursts or momentary connection hiccups).
 */
export function computeRetryDelayMs(
  attempt: number,
  baseDelayMs: number = 450,
  maxDelayMs: number = 5000,
): number {
  if (!Number.isFinite(attempt) || attempt <= 0) return 0;
  const safeBase = Math.max(50, baseDelayMs);
  const safeMax = Math.max(safeBase, maxDelayMs);
  const exp = Math.pow(2.15, Math.min(attempt - 1, 6));
  return Math.min(safeMax, Math.round(safeBase * exp));
}

/**
 * Produces a cache-busting retry URL on retry attempts while leaving the initial
 * request (attempt === 0) and inline data:/blob: URLs untouched so browser HTTP caching works.
 */
export function buildRetryImageUrl(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const sep = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${sep}imgRetry=${attempt}`;
}

export type ImageLoadPriority = 'high' | 'normal' | 'low';

const PRIORITY_RANK: Record<ImageLoadPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export interface DeduplicatedLoader<T> {
  load: (key: string, priority?: ImageLoadPriority) => Promise<T>;
  clearCache: () => void;
  getCachedCount: () => number;
  getInFlightCount: () => number;
}

/**
 * Creates a concurrency-limited, priority-aware, URL-deduplicated loader with automatic retries.
 * Pure TypeScript (no DOM dependencies) so it can be unit tested directly under node:test.
 */
export function createQueuedDeduplicatedLoader<T>(
  fetcher: (key: string, attempt: number) => Promise<T>,
  options: {
    maxConcurrent?: number;
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    minGapMs?: number;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
  } = {},
): DeduplicatedLoader<T> {
  const maxConcurrent = Math.max(1, Math.floor(options.maxConcurrent ?? 4));
  const maxRetries = Math.max(0, Math.floor(options.maxRetries ?? 4));
  const baseDelayMs = options.baseDelayMs ?? 450;
  const maxDelayMs = options.maxDelayMs ?? 5000;
  const minGapMs = Math.max(0, Math.floor(options.minGapMs ?? 0));
  const now = options.now ?? (() => Date.now());
  const sleep =
    options.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));

  const cache = new Map<string, Promise<T>>();
  const queue: Array<{ rank: number; wake: () => void }> = [];
  let active = 0;
  let nextDispatchAt = 0;

  const acquireSlot = async (priority: ImageLoadPriority): Promise<void> => {
    if (active < maxConcurrent) {
      active += 1;
    } else {
      const rank = PRIORITY_RANK[priority];
      await new Promise<void>((resolve) => {
        const entry = {
          rank,
          wake: () => {
            active += 1;
            resolve();
          },
        };
        // Maintain stable FIFO order within the same priority rank
        let insertIdx = queue.length;
        for (let i = 0; i < queue.length; i++) {
          if (queue[i].rank > rank) {
            insertIdx = i;
            break;
          }
        }
        queue.splice(insertIdx, 0, entry);
      });
    }
    if (minGapMs > 0) {
      const current = now();
      const waitMs = Math.max(0, nextDispatchAt - current);
      nextDispatchAt = Math.max(current, nextDispatchAt) + minGapMs;
      if (waitMs > 0) {
        await sleep(waitMs);
      }
    }
  };

  const releaseSlot = (): void => {
    active = Math.max(0, active - 1);
    const next = queue.shift();
    if (next) next.wake();
  };

  const runWithRetries = async (key: string, priority: ImageLoadPriority): Promise<T> => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (attempt > 0) {
        const delayMs = computeRetryDelayMs(attempt, baseDelayMs, maxDelayMs);
        if (delayMs > 0) {
          await sleep(delayMs);
        }
      }
      await acquireSlot(priority);
      try {
        return await fetcher(key, attempt);
      } catch (err) {
        lastError = err;
      } finally {
        releaseSlot();
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`Failed to load ${key}`);
  };

  const load = (rawKey: string, priority: ImageLoadPriority = 'normal'): Promise<T> => {
    const key = rawKey.trim();
    const existing = cache.get(key);
    if (existing) {
      return existing;
    }
    const promise = runWithRetries(key, priority).catch((err) => {
      // Evict permanently failed entries so a subsequent attempt can recover
      if (cache.get(key) === promise) {
        cache.delete(key);
      }
      throw err;
    });
    cache.set(key, promise);
    return promise;
  };

  return {
    load,
    clearCache: () => {
      cache.clear();
    },
    getCachedCount: () => cache.size,
    getInFlightCount: () => active,
  };
}

function loadDomImageOnce(url: string, attempt: number): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error(`Image decoded with zero dimensions: ${url}`));
      }
    };
    img.onerror = () => {
      reject(new Error(`Image load failed (attempt ${attempt}): ${url}`));
    };
    img.src = buildRetryImageUrl(url, attempt);
  });
}

const sharedDomImageLoader = createQueuedDeduplicatedLoader<HTMLImageElement>(loadDomImageOnce, {
  maxConcurrent: 3,
  maxRetries: 8,
  baseDelayMs: 500,
  maxDelayMs: 7000,
  minGapMs: 35,
});

/**
 * Loads a book/scene image with URL deduplication (shared left/right spread photos only download once),
 * priority scheduling (book spreads jump ahead of room backdrops), gentle concurrency pacing,
 * and automatic exponential retries.
 */
export function loadImageWithRetry(
  url: string,
  priority: ImageLoadPriority = 'normal',
): Promise<HTMLImageElement> {
  return sharedDomImageLoader.load(url, priority);
}

/**
 * Self-healing image loader for critical book spread textures: if all immediate retries fail
 * (for example during a temporary proxy rate-limit cooldown), automatically retries in the
 * background and whenever the tab becomes visible or reconnects.
 */
export function loadImageWithRecovery(
  url: string,
  onLoaded: (img: HTMLImageElement) => void,
  options: {
    maxRecoveryCycles?: number;
    recoveryDelayMs?: number;
    priority?: ImageLoadPriority;
  } = {},
): () => void {
  const maxCycles = Math.max(0, options.maxRecoveryCycles ?? 6);
  const recoveryDelayMs = Math.max(1000, options.recoveryDelayMs ?? 10000);
  const priority = options.priority ?? 'normal';
  let cancelled = false;
  let cycle = 0;
  let timerId: number | null = null;
  let inProgress = false;

  const cleanupListeners = () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', triggerImmediateRecovery);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };

  const clearTimer = () => {
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  const triggerImmediateRecovery = () => {
    if (cancelled || inProgress) return;
    clearTimer();
    attemptLoad();
  };

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      triggerImmediateRecovery();
    }
  };

  const attemptLoad = () => {
    if (cancelled || inProgress) return;
    inProgress = true;
    void loadImageWithRetry(url, priority)
      .then((img) => {
        inProgress = false;
        if (cancelled) return;
        cleanupListeners();
        clearTimer();
        onLoaded(img);
      })
      .catch(() => {
        inProgress = false;
        if (cancelled) return;
        if (cycle >= maxCycles) {
          cleanupListeners();
          return;
        }
        cycle += 1;
        if (typeof window !== 'undefined') {
          window.addEventListener('online', triggerImmediateRecovery);
          timerId = window.setTimeout(() => {
            timerId = null;
            attemptLoad();
          }, recoveryDelayMs);
        }
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', handleVisibility);
        }
      });
  };

  attemptLoad();

  return () => {
    cancelled = true;
    clearTimer();
    cleanupListeners();
  };
}
