// Tiny fixed-window rate limiter, in memory.
//
// Limitation (documented in `.env.example` and the README): the counters live in
// one process. On serverless each warm instance has its own, so this slows
// casual abuse down but is not a hard guarantee. Swap `hit` for a shared store
// (Upstash/Redis) if the form is ever abused.

export interface RateLimiter {
  /** Registers one hit for `key`; `ok: false` means the limit is exceeded. */
  hit(key: string): { ok: boolean; retryAfterSec: number };
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** Safety valve: drop everything if the table grows past this. */
  maxKeys?: number;
}): RateLimiter {
  const { limit, windowMs, now = Date.now, maxKeys = 5000 } = options;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    hit(key) {
      const t = now();
      if (hits.size >= maxKeys) {
        for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
        if (hits.size >= maxKeys) hits.clear();
      }
      let entry = hits.get(key);
      if (!entry || entry.resetAt <= t) {
        entry = { count: 0, resetAt: t + windowMs };
        hits.set(key, entry);
      }
      entry.count += 1;
      return {
        ok: entry.count <= limit,
        retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)),
      };
    },
  };
}
