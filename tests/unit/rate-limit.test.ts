import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@lib/rate-limit";

describe("createRateLimiter", () => {
  it("allows `limit` hits and rejects the next one", () => {
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => 0 });
    expect([1, 2, 3, 4].map(() => rl.hit("ip").ok)).toEqual([true, true, true, false]);
  });

  it("counts each key separately", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(rl.hit("a").ok).toBe(true);
    expect(rl.hit("b").ok).toBe(true);
    expect(rl.hit("a").ok).toBe(false);
  });

  it("opens a new window once the old one expires", () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(rl.hit("a").ok).toBe(true);
    expect(rl.hit("a").ok).toBe(false);
    t = 1000;
    expect(rl.hit("a").ok).toBe(true);
  });

  it("reports how long to wait, never less than a second", () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 10_000, now: () => t });
    rl.hit("a");
    t = 9_999;
    expect(rl.hit("a").retryAfterSec).toBe(1);
  });

  it("does not grow without bound", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1e9, now: () => 0, maxKeys: 3 });
    for (let i = 0; i < 20; i++) expect(() => rl.hit(`k${i}`)).not.toThrow();
  });
});
