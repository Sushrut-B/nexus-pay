import { describe, expect, it } from "vitest";
import { FixedWindowRateLimiter } from "@/lib/api/rate-limit";

describe("Security rate limiting (Phase 4)", () => {
  it("allows the configured number of requests then denies the next one", () => {
    const limiter = new FixedWindowRateLimiter(() => 1000);
    expect(limiter.consume("login-ip:1.2.3.4", 3, 60_000).allowed).toBe(true);
    expect(limiter.consume("login-ip:1.2.3.4", 3, 60_000).allowed).toBe(true);
    expect(limiter.consume("login-ip:1.2.3.4", 3, 60_000).allowed).toBe(true);
    expect(limiter.consume("login-ip:1.2.3.4", 3, 60_000).allowed).toBe(false);
  });

  it("returns a positive retry-after window when the limit is exhausted", () => {
    const limiter = new FixedWindowRateLimiter(() => 1000);
    limiter.consume("mfa-verify-ip:1.2.3.4", 1, 5 * 60_000);
    const denied = limiter.consume("mfa-verify-ip:1.2.3.4", 1, 5 * 60_000);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThan(0);
    expect(denied.remaining).toBe(0);
  });

  it("tracks buckets independently per key", () => {
    const limiter = new FixedWindowRateLimiter(() => 1000);
    expect(limiter.consume("billing-write:user_a", 1, 60_000).allowed).toBe(true);
    expect(limiter.consume("billing-write:user_a", 1, 60_000).allowed).toBe(false);
    expect(limiter.consume("billing-write:user_b", 1, 60_000).allowed).toBe(true);
  });
});
