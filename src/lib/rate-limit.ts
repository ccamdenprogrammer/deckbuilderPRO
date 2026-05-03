// Token-bucket rate limiter, in-memory.
//
// Use case: protect auth, upload, and generate routes from accidental floods
// during dev / single-instance prod. **This does NOT scale across multiple
// processes or replicas** — the bucket lives in the process's memory. When we
// move to multi-instance (Phase 7), swap the store for Redis without changing
// the call site.
//
// Usage:
//   const rl = rateLimit({ tokens: 10, refillPerMinute: 10 });
//   if (!rl.take(`generate:${userId}`)) throw new ApiError("Too many requests", 429);

interface Bucket {
  tokens: number;
  lastRefill: number;
}

export interface RateLimitConfig {
  /** Capacity of the bucket. */
  tokens: number;
  /** Refill rate in tokens per minute. */
  refillPerMinute: number;
}

export interface RateLimiter {
  take(key: string, cost?: number): boolean;
  /** Test helper: clear all buckets. */
  reset(): void;
}

export function rateLimit(config: RateLimitConfig): RateLimiter {
  const buckets = new Map<string, Bucket>();
  const refillPerMs = config.refillPerMinute / 60_000;

  return {
    take(key: string, cost = 1): boolean {
      const now = Date.now();
      let b = buckets.get(key);
      if (!b) {
        b = { tokens: config.tokens, lastRefill: now };
        buckets.set(key, b);
      } else {
        const elapsed = now - b.lastRefill;
        b.tokens = Math.min(config.tokens, b.tokens + elapsed * refillPerMs);
        b.lastRefill = now;
      }
      if (b.tokens >= cost) {
        b.tokens -= cost;
        return true;
      }
      return false;
    },
    reset() {
      buckets.clear();
    }
  };
}

/**
 * Extract a stable key from a Next/Edge `Request`. Prefers the user id when
 * available; falls back to the first IP in `x-forwarded-for`, then to "anon".
 */
export function clientKey(req: Request, userId?: string): string {
  if (userId) return `u:${userId}`;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return `ip:${first}`;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return `ip:${realIp}`;
  return "anon";
}

// --- Pre-configured limiters for the routes that need them ---------------

/** Login + register: 10 attempts / minute / client. */
export const authLimiter = rateLimit({ tokens: 10, refillPerMinute: 10 });

/** Bulk upload: 5 / minute (CSVs can be large; 5 is plenty). */
export const uploadLimiter = rateLimit({ tokens: 5, refillPerMinute: 5 });

/** Deck generation: 20 / minute (generation is fast; explanation calls OpenAI). */
export const generateLimiter = rateLimit({ tokens: 20, refillPerMinute: 20 });
