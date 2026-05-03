import { afterEach, describe, expect, it, vi } from "vitest";
import { rateLimit } from "@/lib/rate-limit";

describe("rateLimit", () => {
  afterEach(() => vi.useRealTimers());

  it("allows up to capacity then rejects", () => {
    const rl = rateLimit({ tokens: 3, refillPerMinute: 60 });
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(false);
  });

  it("isolates by key", () => {
    const rl = rateLimit({ tokens: 1, refillPerMinute: 60 });
    expect(rl.take("a")).toBe(true);
    expect(rl.take("a")).toBe(false);
    expect(rl.take("b")).toBe(true);
  });

  it("refills tokens over time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    // 60 tokens / minute = 1 per second.
    const rl = rateLimit({ tokens: 2, refillPerMinute: 60 });
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(false);
    // Advance 1 second → 1 token refilled.
    vi.setSystemTime(new Date("2026-01-01T00:00:01Z"));
    expect(rl.take("k")).toBe(true);
    expect(rl.take("k")).toBe(false);
  });

  it("never exceeds capacity on long pauses", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const rl = rateLimit({ tokens: 5, refillPerMinute: 60 });
    rl.take("k");
    // 1 hour later — bucket should be capped at 5, not 60+.
    vi.setSystemTime(new Date("2026-01-01T01:00:00Z"));
    for (let i = 0; i < 5; i++) {
      expect(rl.take("k")).toBe(true);
    }
    expect(rl.take("k")).toBe(false);
  });
});
