type Bucket = {
  failures: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export const LOGIN_RATE_LIMIT = {
  maxFailures: 8,
  windowMs: 15 * 60 * 1000,
};

const SWEEP_THRESHOLD = 5_000;

function sweepExpired(now: number) {
  if (buckets.size < SWEEP_THRESHOLD) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function checkLoginRateLimit(
  key: string,
  now = Date.now(),
): { blocked: boolean; retryAfterMs: number } {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { blocked: false, retryAfterMs: 0 };
  }
  if (bucket.failures < LOGIN_RATE_LIMIT.maxFailures) {
    return { blocked: false, retryAfterMs: 0 };
  }
  return { blocked: true, retryAfterMs: bucket.resetAt - now };
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  sweepExpired(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, {
      failures: 1,
      resetAt: now + LOGIN_RATE_LIMIT.windowMs,
    });
    return;
  }
  bucket.failures += 1;
}

export function clearLoginFailures(key: string): void {
  buckets.delete(key);
}

export function resetLoginRateLimits(): void {
  buckets.clear();
}
