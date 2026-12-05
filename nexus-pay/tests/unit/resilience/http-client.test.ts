import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResilientHttp } from "../../../apps/web/lib/resilience/http-client";
import { CircuitBreakerError } from "../../../apps/web/lib/resilience/circuit-breaker";

const originalFetch = globalThis.fetch;

function installFetch(handler: (url: string, init: RequestInit) => Promise<Response>): void {
  (globalThis as unknown as { fetch: typeof fetch }).fetch = handler as typeof fetch;
}

afterEach(() => {
  (globalThis as unknown as { fetch: typeof fetch }).fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("ResilientHttp", () => {
  it("returns a successful response", async () => {
    installFetch(async () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const http = new ResilientHttp("test-dep", { connectTimeoutMs: 1_000, readTimeoutMs: 2_000 });
    const response = await http.request("http://example.com/pay");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("classifies a 500 as ambiguous", async () => {
    installFetch(async () => Promise.resolve(new Response("boom", { status: 500 })));
    const http = new ResilientHttp("test-dep", { connectTimeoutMs: 1_000, readTimeoutMs: 2_000 });
    await expect(http.request("http://example.com/pay", { method: "POST" })).rejects.toMatchObject({
      kind: "HTTP_ERROR",
      status: 500,
      ambiguous: true,
    });
  });

  it("classifies a 400 as definitive", async () => {
    installFetch(async () => Promise.resolve(new Response("bad", { status: 400 })));
    const http = new ResilientHttp("test-dep", { connectTimeoutMs: 1_000, readTimeoutMs: 2_000 });
    await expect(http.request("http://example.com/pay")).rejects.toMatchObject({
      kind: "HTTP_ERROR",
      status: 400,
      ambiguous: false,
    });
  });

  it("classifies a connection refusal as non-ambiguous", async () => {
    const error = new Error("connect ECONNREFUSED 127.0.0.1:8001");
    Object.defineProperty(error, "code", { value: "ECONNREFUSED" });
    installFetch(async () => Promise.reject(error));
    const http = new ResilientHttp("test-dep", { connectTimeoutMs: 1_000, readTimeoutMs: 2_000 });
    await expect(http.request("http://example.com/pay")).rejects.toMatchObject({
      kind: "CONNECT_ERROR",
      ambiguous: false,
    });
  });

  it("aborts and classifies a timeout as ambiguous", async () => {
    installFetch(async (_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("The operation was aborted.")));
        // Never resolves: the read deadline must abort the request.
      });
    });
    const http = new ResilientHttp("test-dep", { connectTimeoutMs: 1_000, readTimeoutMs: 30 });
    await expect(http.request("http://example.com/pay")).rejects.toMatchObject({
      kind: "READ_TIMEOUT",
      ambiguous: true,
    });
  });

  it("trips the circuit breaker and fails fast", async () => {
    installFetch(async () => Promise.reject(new Error("connect ECONNREFUSED")));
    const { CircuitBreaker } = await import("../../../apps/web/lib/resilience/circuit-breaker");
    const breaker = new CircuitBreaker(
      "cb:http:fail",
      { failureThreshold: 1, windowMs: 60_000, recoveryWindowMs: 60_000, halfOpenMaxProbes: 1 },
    );
    const http = new ResilientHttp("test-dep", {
      connectTimeoutMs: 1_000,
      readTimeoutMs: 2_000,
      circuitBreaker: breaker,
    });
    // The first call fails with the underlying error and trips the breaker;
    // subsequent calls fail fast while the breaker is open.
    await expect(http.request("http://example.com/pay")).rejects.toMatchObject({
      name: "HttpError",
      kind: "CONNECT_ERROR",
    });
    await expect(http.request("http://example.com/pay")).rejects.toMatchObject({
      name: "CircuitBreakerError",
    });
  });
});
