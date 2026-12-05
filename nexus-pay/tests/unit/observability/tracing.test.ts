import { beforeEach, describe, expect, it } from "vitest";
import {
  startSpan,
  endSpan,
  runWithSpan,
  getTraceContext,
  withTraceContext,
  extractTraceContext,
  injectTraceContext,
  getSpans,
  getSpansForTrace,
  clearSpansForTesting,
  SpanStatus,
} from "@/lib/observability/tracing";

describe("Distributed tracing", () => {
  beforeEach(() => {
    clearSpansForTesting();
  });

  it("creates a root span with no parent context", async () => {
    const result = await runWithSpan("payment.initiate", async (span) => {
      expect(span.traceId).toMatch(/^[0-9a-f]{32}$/);
      expect(span.spanId).toMatch(/^[0-9a-f]{16}$/);
      expect(span.parentSpanId).toBeNull();
      return "done";
    });
    expect(result).toBe("done");

    const spans = getSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0].status).toBe("OK");
    expect(spans[0].durationMs).toBeGreaterThanOrEqual(0);
  });

  it("creates child spans with correct parent linkage", async () => {
    let childSpanId: string | null = null;
    await runWithSpan("api.request", async (parentSpan) => {
      await runWithSpan("database.query", async (childSpan) => {
        childSpanId = childSpan.spanId;
        expect(childSpan.parentSpanId).toBe(parentSpan.spanId);
        expect(childSpan.traceId).toBe(parentSpan.traceId);
        return "db-done";
      });
      return "api-done";
    });

    const spans = getSpans();
    expect(spans).toHaveLength(2);
    const root = spans.find((s) => s.parentSpanId === null);
    const child = spans.find((s) => s.spanId === childSpanId);
    expect(root).toBeDefined();
    expect(child).toBeDefined();
    expect(child!.traceId).toBe(root!.traceId);
    expect(child!.parentSpanId).toBe(root!.spanId);
  });

  it("ends spans with ERROR status on failure and rethrows", async () => {
    await expect(
      runWithSpan("failing.operation", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    const spans = getSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0].status).toBe("ERROR");
    expect(spans[0].error).toContain("boom");
  });

  it("records attributes on spans", async () => {
    await runWithSpan("http.call", async () => {
      // attributes are set at startSpan time; verify via direct startSpan/endSpan
    }, { attributes: { http_method: "GET", http_route: "/payments" } });

    // Actually test via startSpan directly:
    const span = startSpan({ name: "db.query", attributes: { table: "wallets", op: "SELECT" } });
    endSpan(span.spanId, { status: "OK" });
    const spans = getSpansForTrace(span.traceId);
    expect(spans[0].attributes).toMatchObject({ table: "wallets", op: "SELECT" });
  });

  it("extracts trace context from valid headers", () => {
    const headers = new Headers({
      "x-trace-id": "abcd1234abcd1234abcd1234abcd1234",
      "x-span-id": "1234abcd1234abcd",
      "x-parent-span-id": "5678efab5678efab",
    });
    const ctx = extractTraceContext(headers);
    expect(ctx).toBeDefined();
    expect(ctx!.traceId).toBe("abcd1234abcd1234abcd1234abcd1234");
    expect(ctx!.spanId).toBe("1234abcd1234abcd");
    expect(ctx!.parentSpanId).toBe("5678efab5678efab");
  });

  it("rejects invalid trace headers", () => {
    expect(
      extractTraceContext(
        new Headers({ "x-trace-id": "not-hex", "x-span-id": "1234abcd1234abcd" }),
      ),
    ).toBeUndefined();
    expect(
      extractTraceContext(
        new Headers({ "x-trace-id": "abcd1234abcd1234abcd1234abcd1234", "x-span-id": "too-short" }),
      ),
    ).toBeUndefined();
    expect(
      extractTraceContext(new Headers({ "x-trace-id": "abcd1234abcd1234abcd1234abcd1234" })),
    ).toBeUndefined();
  });

  it("injects trace context into outgoing headers", async () => {
    let injected: Record<string, string> = {};
    await runWithSpan("outgoing.call", async (span) => {
      injected = {};
      injectTraceContext(injected);
      expect(injected["x-trace-id"]).toBe(span.traceId);
      expect(injected["x-span-id"]).toBe(span.spanId);
      return "ok";
    });
    expect(injected["x-trace-id"]).toBeDefined();
    expect(injected["x-span-id"]).toBeDefined();
  });

  it("returns undefined for getTraceContext outside any span", () => {
    expect(getTraceContext()).toBeUndefined();
  });

  it("preserves trace context across async boundaries", async () => {
    const captured: string[] = [];
    await runWithSpan("root", async (rootSpan) => {
      captured.push(rootSpan.traceId);
      // Simulate an async boundary (e.g. a DB call)
      await new Promise((resolve) => setTimeout(resolve, 5));
      const ctx = getTraceContext();
      captured.push(ctx?.traceId ?? "none");
      expect(ctx?.traceId).toBe(rootSpan.traceId);
    });
    expect(captured[0]).toBe(captured[1]);
  });

  it("getSpansForTrace returns only spans for that trace", async () => {
    await runWithSpan("trace-a", async () => {
      await runWithSpan("trace-a-child", async () => {});
    });
    await runWithSpan("trace-b", async () => {});

    const traceA = getSpans();
    const traceASpans = getSpansForTrace(traceA[0].traceId);
    expect(traceASpans).toHaveLength(2);
    expect(traceASpans.every((s) => s.traceId === traceA[0].traceId)).toBe(true);
  });
});

describe("Span status classification", () => {
  beforeEach(() => {
    clearSpansForTesting();
  });

  it("marks successful spans as OK", async () => {
    await runWithSpan("ok.op", async () => {});
    expect(getSpans()[0].status).toBe("OK");
  });

  it("marks failed spans as ERROR", async () => {
    await expect(
      runWithSpan("bad.op", async () => {
        throw new Error("failed");
      }),
    ).rejects.toThrow();
    expect(getSpans()[0].status).toBe("ERROR");
  });
});
