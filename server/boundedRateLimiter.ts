export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

interface Bucket {
  timestamps: number[];
  lastSeenAt: number;
}

export interface BoundedRateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  sweepEvery?: number;
}

/**
 * Bounded sliding-window limiter for a single process.
 * This deliberately does not claim cross-instance enforcement; use a shared
 * edge/store limiter when deploying multiple application instances.
 */
export class BoundedRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private operations = 0;
  private readonly maxKeys: number;
  private readonly sweepEvery: number;

  constructor(private readonly options: BoundedRateLimiterOptions) {
    if (!Number.isSafeInteger(options.limit) || options.limit < 1) {
      throw new TypeError('Rate limit must be a positive safe integer.');
    }
    if (!Number.isSafeInteger(options.windowMs) || options.windowMs < 1) {
      throw new TypeError('Rate-limit window must be a positive safe integer.');
    }
    this.maxKeys = options.maxKeys ?? 10_000;
    this.sweepEvery = options.sweepEvery ?? 128;
    if (!Number.isSafeInteger(this.maxKeys) || this.maxKeys < 1) {
      throw new TypeError('Rate-limiter maxKeys must be a positive safe integer.');
    }
    if (!Number.isSafeInteger(this.sweepEvery) || this.sweepEvery < 1) {
      throw new TypeError('Rate-limiter sweepEvery must be a positive safe integer.');
    }
  }

  consume(key: string, now = Date.now()): RateLimitDecision {
    if (typeof key !== 'string' || key.length === 0 || key.length > 256) {
      throw new TypeError('Rate-limit key must contain between 1 and 256 characters.');
    }
    if (!Number.isFinite(now) || now < 0) {
      throw new TypeError('Rate-limit timestamp must be a non-negative finite number.');
    }

    this.operations += 1;
    if (this.operations % this.sweepEvery === 0) this.sweep(now);

    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxKeys) this.evictOldest();
      bucket = { timestamps: [], lastSeenAt: now };
      this.buckets.set(key, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((timestamp) => now - timestamp < this.options.windowMs);
    bucket.lastSeenAt = now;
    if (bucket.timestamps.length >= this.options.limit) {
      const retryAfterMs = Math.max(1, bucket.timestamps[0] + this.options.windowMs - now);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    bucket.timestamps.push(now);
    return {
      allowed: true,
      remaining: this.options.limit - bucket.timestamps.length,
      retryAfterMs: 0,
    };
  }

  get size(): number {
    return this.buckets.size;
  }

  private sweep(now: number): void {
    for (const [key, bucket] of this.buckets) {
      bucket.timestamps = bucket.timestamps.filter((timestamp) => now - timestamp < this.options.windowMs);
      if (bucket.timestamps.length === 0 && now - bucket.lastSeenAt >= this.options.windowMs) {
        this.buckets.delete(key);
      }
    }
  }

  private evictOldest(): void {
    let oldestKey: string | undefined;
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const [key, bucket] of this.buckets) {
      if (bucket.lastSeenAt < oldestAt) {
        oldestAt = bucket.lastSeenAt;
        oldestKey = key;
      }
    }
    if (oldestKey !== undefined) this.buckets.delete(oldestKey);
  }
}
