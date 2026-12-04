/**
 * Token bucket per key (client IP). A browser stuck in an error loop
 * must not flood the database and drown the real errors.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, { tokens: number; updated: number }>();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {}

  /** Takes `cost` tokens; returns false when the key is over its budget. */
  take(key: string, cost = 1): boolean {
    const time = this.now();
    const bucket = this.buckets.get(key) ?? { tokens: this.capacity, updated: time };
    const elapsed = Math.max(0, time - bucket.updated) / 1000;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerSecond);
    bucket.updated = time;

    if (!this.buckets.has(key) && this.buckets.size >= this.maxKeys) {
      // Forget the oldest key rather than grow without limit.
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }
    this.buckets.set(key, bucket);

    if (bucket.tokens < cost) return false;
    bucket.tokens -= cost;
    return true;
  }
}
