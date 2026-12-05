import { afterEach, describe, expect, it } from "vitest";
import {
  CircuitBreaker,
  CircuitBreakerError,
  getCircuitBreaker,
  listCircuitBreakers,
  resetAllBreakersForTesting,
} from "../../../apps/web/lib/resilience/circuit-breaker";

afterEach(() => {
  resetAllBreakersForTesting();
});

describe("CircuitBreaker", () => {
  it("executes successfully in the closed state", async () => {
    const breaker = new CircuitBreaker("cb:test:closed", {
      failureThreshold: 2,
      windowMs: 60_000,
      recoveryWindowMs: 30_000,
      halfOpenMaxProbes: 1,
    });
    const value = await breaker.execute(() => Promise.resolve(1));
    expect(value).toBe(1);
    expect(breaker.getMetrics().state).toBe("CLOSED");
  });

  it("trips open after the failure threshold", async () => {
    const breaker = new CircuitBreaker("cb:test:trip", {
      failureThreshold: 2,
      windowMs: 60_000,
      recoveryWindowMs: 30_000,
      halfOpenMaxProbes: 1,
    });
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    expect(breaker.getMetrics().state).toBe("OPEN");
    expect(breaker.getMetrics().totalRejections).toBe(0);
  });

  it("fails fast while open without calling the dependency", async () => {
    const breaker = new CircuitBreaker("cb:test:failfast", {
      failureThreshold: 1,
      windowMs: 60_000,
      recoveryWindowMs: 30_000,
      halfOpenMaxProbes: 1,
    });
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    let called = false;
    await expect(
      breaker.execute(() => {
        called = true;
        return Promise.resolve(2);
      }),
    ).rejects.toMatchObject({ name: "CircuitBreakerError", state: "OPEN" });
    expect(called).toBe(false);
    expect(breaker.getMetrics().totalRejections).toBe(1);
  });

  it("allows a single half-open probe after the recovery window", async () => {
    const breaker = new CircuitBreaker("cb:test:probe", {
      failureThreshold: 1,
      windowMs: 60_000,
      recoveryWindowMs: 30,
      halfOpenMaxProbes: 1,
    });
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    expect(breaker.getMetrics().state).toBe("OPEN");
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Half-open: one probe allowed, success closes the breaker.
    const value = await breaker.execute(() => Promise.resolve(3));
    expect(value).toBe(3);
    expect(breaker.getMetrics().state).toBe("CLOSED");
  });

  it("re-trips on a failed half-open probe", async () => {
    const breaker = new CircuitBreaker("cb:test:re-trip", {
      failureThreshold: 1,
      windowMs: 60_000,
      recoveryWindowMs: 30,
      halfOpenMaxProbes: 1,
    });
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));
    // A failed half-open probe re-trips and throws the original error.
    await expect(breaker.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(breaker.getMetrics().state).toBe("OPEN");
  });

  it("limits concurrent half-open probes", async () => {
    const breaker = new CircuitBreaker("cb:test:probe-limit", {
      failureThreshold: 1,
      windowMs: 60_000,
      recoveryWindowMs: 30,
      halfOpenMaxProbes: 1,
    });
    await breaker.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const slow = new Promise((resolve) => setTimeout(() => resolve("slow"), 200));
    const probe = breaker.execute(() => slow);
    await expect(breaker.execute(() => Promise.resolve(2))).rejects.toMatchObject({
      name: "CircuitBreakerError",
    });
    expect(await probe).toBe("slow");
  });

  it("isolates dependencies: tripping one never trips another", async () => {
    const a = getCircuitBreaker("cb:iso:a", { failureThreshold: 1, windowMs: 60_000, recoveryWindowMs: 30_000, halfOpenMaxProbes: 1 });
    const b = getCircuitBreaker("cb:iso:b", { failureThreshold: 5, windowMs: 60_000, recoveryWindowMs: 30_000, halfOpenMaxProbes: 1 });
    await a.execute(() => Promise.reject(new Error("boom"))).catch(() => undefined);
    expect(a.getMetrics().state).toBe("OPEN");
    expect(b.getMetrics().state).toBe("CLOSED");
    await expect(b.execute(() => Promise.resolve(9))).resolves.toBe(9);
  });

  it("lists metrics for every registered breaker", () => {
    getCircuitBreaker("cb:metrics:x", { failureThreshold: 1, windowMs: 60_000, recoveryWindowMs: 30_000, halfOpenMaxProbes: 1 });
    const metrics = listCircuitBreakers().map((m) => ({ name: m.name, state: m.state }));
    expect(metrics.find((m) => m.name === "cb:metrics:x")).toMatchObject({ name: "cb:metrics:x", state: "CLOSED" });
  });
});
