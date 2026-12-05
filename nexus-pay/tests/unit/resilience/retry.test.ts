import { describe, expect, it } from "vitest";
import { retryWithPolicy, RetryExhaustedError, defaultIsRetryable } from "../../../apps/web/lib/resilience/retry";
import { RaftlineError } from "../../../packages/api-client/src/index";

describe("retryWithPolicy", () => {
  it("returns the first successful result without retrying", async () => {
    const attempts = [];
    const result = await retryWithPolicy(
      () => {
        attempts.push(1);
        return Promise.resolve("ok");
      },
      {
        maxAttempts: 3,
        baseBackoffMs: 10,
        maxBackoffMs: 100,
        jitter: 0,
        overallDeadlineMs: 5_000,
        isRetryable: () => true,
      },
    );
    expect(result).toBe("ok");
    expect(attempts).toHaveLength(1);
  });

  it("retries retryable errors with backoff and returns the eventual success", async () => {
    const attempts = [];
    const result = await retryWithPolicy(
      async () => {
        attempts.push(1);
        if (attempts.length < 3) throw new RaftlineError("down", { code: "UNAVAILABLE", ambiguous: false });
        return "recovered";
      },
      {
        maxAttempts: 5,
        baseBackoffMs: 10,
        maxBackoffMs: 100,
        jitter: 0,
        overallDeadlineMs: 5_000,
        isRetryable: defaultIsRetryable,
        onRetry: (attempt, error, delay) => {
          expect(delay).toBeGreaterThanOrEqual(10);
          expect(delay).toBeLessThanOrEqual(100);
        },
      },
    );
    expect(result).toBe("recovered");
    expect(attempts).toHaveLength(3);
  });

  it("does not retry non-retryable errors", async () => {
    const attempts = [];
    await expect(
      retryWithPolicy(
        async () => {
          attempts.push(1);
          throw new RaftlineError("bad payload", { code: "CONFLICT", ambiguous: false });
        },
        {
          maxAttempts: 5,
          baseBackoffMs: 10,
          maxBackoffMs: 100,
          jitter: 0,
          overallDeadlineMs: 5_000,
          isRetryable: defaultIsRetryable,
        },
      ),
    ).rejects.toMatchObject({ name: "RetryExhaustedError", attempts: 5 });
    expect(attempts).toHaveLength(1);
  });

  it("enforces the overall deadline across attempts", async () => {
    const start = Date.now();
    await expect(
      retryWithPolicy(
        async () => {
          throw new RaftlineError("down", { code: "UNAVAILABLE", ambiguous: false });
        },
        {
          maxAttempts: 100,
          baseBackoffMs: 10,
          maxBackoffMs: 100,
          jitter: 0,
          overallDeadlineMs: 100,
          isRetryable: defaultIsRetryable,
        },
      ),
    ).rejects.toBeInstanceOf(RetryExhaustedError);
    expect(Date.now() - start).toBeLessThan(1_000);
  });

  it("wraps the last error in RetryExhaustedError", async () => {
    await expect(
      retryWithPolicy(
        async () => {
          throw new Error("last boom");
        },
        {
          maxAttempts: 2,
          baseBackoffMs: 5,
          maxBackoffMs: 10,
          jitter: 0,
          overallDeadlineMs: 5_000,
          isRetryable: () => true,
        },
      ),
    ).rejects.toMatchObject({ name: "RetryExhaustedError", attempts: 2 });
  });
});

describe("defaultIsRetryable", () => {
  it("retries transient and rate-limited raftline errors", () => {
    for (const code of ["UNAVAILABLE", "TIMEOUT", "RATE_LIMITED", "NOT_LEADER"]) {
      expect(defaultIsRetryable(new RaftlineError("x", { code }))).toBe(true);
    }
  });
  it("does not retry permanent business errors", () => {
    for (const code of ["CONFLICT", "NOT_FOUND", "REQUEST_REJECTED", "UNAUTHORIZED", "BAD_RESPONSE"]) {
      expect(defaultIsRetryable(new RaftlineError("x", { code }))).toBe(false);
    }
  });
});
