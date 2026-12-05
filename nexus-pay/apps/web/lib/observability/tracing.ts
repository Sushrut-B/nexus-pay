/**
 * Distributed tracing and context propagation.
 *
 * Provides lightweight, process-local tracing with standard W3C trace-context
 * style propagation. Trace context is carried through async boundaries using
 * AsyncLocalStorage so that background jobs, webhook handlers, and scheduled
 * tasks preserve the originating correlation context.
 *
 * Traces are process-local and exposed through Nexus Control. No external
 * collector is required; if one is added later, this module is the integration
 * point.
 *
 * Sensitive data rule: trace context contains only pseudonymous identifiers
 * (traceId, spanId, operation name, status codes). It never contains customer
 * data, credentials, or payment secrets.
 */

import { AsyncLocalStorage } from "node:async_hooks";

const TRACE_ID_HEADER = "x-trace-id";
const SPAN_ID_HEADER = "x-span-id";
const PARENT_SPAN_ID_HEADER = "x-parent-span-id";

const TRACE_ID_LENGTH = 16; // bytes, hex-encoded = 32 chars

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex;
}

function generateRandomBytes(length: number): Uint8Array {
  const c = crypto as unknown as {
    randomBytes?: (n: number) => Uint8Array;
    getRandomValues?: (b: Uint8Array) => void;
  };
  if (c.randomBytes) {
    return c.randomBytes(length);
  }
  const bytes = new Uint8Array(length);
  c.getRandomValues!(bytes);
  return bytes;
}

function generateTraceId(): string {
  return bytesToHex(generateRandomBytes(TRACE_ID_LENGTH));
}

function generateSpanId(): string {
  return bytesToHex(generateRandomBytes(8));
}

/**
 * Span status values. Follows the convention that a span is OK unless an error
 * or explicit cancellation occurred.
 */
export type SpanStatus = "OK" | "ERROR" | "CANCELLED";

export interface SpanContext {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  sampled: boolean;
}

export interface SpanOptions {
  name: string;
  parent?: SpanContext;
  attributes?: Record<string, string | number | boolean>;
}

/**
 * A completed span record. Kept in memory for the process lifetime and exposed
 * through the observability API. Old spans are evicted when the store is full.
 */
export interface SpanRecord {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  name: string;
  startTime: string;
  endTime: string | null;
  durationMs: number | null;
  status: SpanStatus;
  error: string | null;
  attributes: Record<string, string | number | boolean>;
}

interface SpanStoreEntry extends SpanRecord {
  ended: boolean;
}

const MAX_SPANS = 10_000;
const spans = new Map<string, SpanStoreEntry>();

function recordSpan(span: SpanStoreEntry): void {
  if (spans.size >= MAX_SPANS) {
    // Evict the oldest ended span to keep memory bounded.
    let oldest: string | null = null;
    let oldestTime = 0;
    for (const [key, value] of spans) {
      if (value.ended) {
        const t = Date.parse(value.endTime ?? value.startTime);
        if (oldest === null || t < oldestTime) {
          oldest = key;
          oldestTime = t;
        }
      }
    }
    if (oldest !== null) spans.delete(oldest);
    else return; // drop if nothing ended yet
  }
  spans.set(span.spanId, span);
}

/**
 * Async context storage for trace propagation. Every async operation created
 * while a span is active inherits the parent trace context.
 */
const asyncLocalStorage = new AsyncLocalStorage<SpanContext | undefined>();

/**
 * Get the current trace context from the async chain, or undefined if none.
 */
export function getTraceContext(): SpanContext | undefined {
  return asyncLocalStorage.getStore();
}

/**
 * Run `fn` with `context` as the active trace context for all async operations
 * started within it. Returns the context that was active before (so callers
 * can restore it if needed).
 */
export function withTraceContext<T>(
  context: SpanContext | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  return asyncLocalStorage.run(context, fn);
}

/**
 * Extract a trace context from incoming HTTP headers. Validates that IDs are
 * hex strings of the expected length so untrusted headers cannot inject
 * arbitrary identity. Returns undefined when no valid context is present.
 */
export function extractTraceContext(headers: Headers): SpanContext | undefined {
  const traceId = headers.get(TRACE_ID_HEADER);
  const spanId = headers.get(SPAN_ID_HEADER);
  const parentSpanId = headers.get(PARENT_SPAN_ID_HEADER);

  if (!traceId || !spanId) return undefined;
  if (!/^[0-9a-f]{32}$/.test(traceId)) return undefined;
  if (!/^[0-9a-f]{16}$/.test(spanId)) return undefined;

  return {
    traceId,
    spanId,
    parentSpanId: parentSpanId && /^[0-9a-f]{16}$/.test(parentSpanId) ? parentSpanId : null,
    sampled: true,
  };
}

/**
 * Inject the current trace context into a Headers-like object for outgoing
 * requests. Callers pass a mutable headers object (e.g. RequestInit headers).
 */
export function injectTraceContext(headers: Record<string, string>): void {
  const context = getTraceContext();
  if (!context) return;
  headers[TRACE_ID_HEADER] = context.traceId;
  headers[SPAN_ID_HEADER] = context.spanId;
  if (context.parentSpanId) headers[PARENT_SPAN_ID_HEADER] = context.parentSpanId;
}

/**
 * Start a child span of the current context (or a root span if none). The span
 * is NOT automatically ended; call `endSpan` with the returned spanId, or use
 * `runWithSpan` for automatic lifecycle management.
 *
 * The new span's spanId becomes the parent span id for any async work started
 * inside `withTraceContext(span, ...)`.
 */
export function startSpan(options: SpanOptions): SpanContext {
  const parent = options.parent ?? getTraceContext();
  const spanId = generateSpanId();
  const context: SpanContext = {
    traceId: parent?.traceId ?? generateTraceId(),
    spanId,
    parentSpanId: parent?.spanId ?? null,
    sampled: true,
  };

  const span: SpanStoreEntry = {
    traceId: context.traceId,
    spanId: context.spanId,
    parentSpanId: context.parentSpanId,
    name: options.name,
    startTime: new Date().toISOString(),
    endTime: null,
    durationMs: null,
    status: "OK",
    error: null,
    attributes: options.attributes ?? {},
    ended: false,
  };
  recordSpan(span);
  return context;
}

/**
 * End an active span with the given status and optional error. Safe to call
 * multiple times; only the first call takes effect.
 */
export function endSpan(
  spanId: string,
  options: { status?: SpanStatus; error?: Error | string; attributes?: Record<string, string | number | boolean> },
): void {
  const entry = spans.get(spanId);
  if (!entry || entry.ended) return;
  entry.ended = true;
  entry.endTime = new Date().toISOString();
  entry.durationMs = Date.parse(entry.endTime) - Date.parse(entry.startTime);
  entry.status = options.status ?? "OK";
  entry.error =
    options.error instanceof Error
      ? `${options.error.name}: ${options.error.message}`
      : typeof options.error === "string"
        ? options.error
        : null;
  if (options.attributes) {
    entry.attributes = { ...entry.attributes, ...options.attributes };
  }
  spans.set(spanId, entry);
}

/**
 * Run `fn` with a new child span. The span is automatically ended when `fn`
 * resolves or rejects. Errors are recorded on the span but rethrown.
 */
export async function runWithSpan<T>(
  name: string,
  fn: (span: SpanContext) => Promise<T>,
  options: { parent?: SpanContext; attributes?: Record<string, string | number | boolean> } = {},
): Promise<T> {
  const span = startSpan({ name, parent: options.parent, attributes: options.attributes });
  try {
    return await withTraceContext(span, () => fn(span));
  } catch (error) {
    endSpan(span.spanId, {
      status: "ERROR",
      error: error instanceof Error ? error : String(error),
    });
    throw error;
  } finally {
    if (!spans.get(span.spanId)?.ended) {
      endSpan(span.spanId, { status: "OK" });
    }
  }
}

/**
 * Get all span records (ended spans first, then active). Used by the
 * observability API. Does not include internal bookkeeping fields.
 */
export function getSpans(): SpanRecord[] {
  return [...spans.values()]
    .filter((entry) => entry.ended)
    .map((entry) => ({
      traceId: entry.traceId,
      spanId: entry.spanId,
      parentSpanId: entry.parentSpanId,
      name: entry.name,
      startTime: entry.startTime,
      endTime: entry.endTime,
      durationMs: entry.durationMs,
      status: entry.status,
      error: entry.error,
      attributes: entry.attributes,
    }));
}

/**
 * Get span records for a specific trace.
 */
export function getSpansForTrace(traceId: string): SpanRecord[] {
  return getSpans().filter((span) => span.traceId === traceId);
}

/**
 * Clear all spans. Test-only helper.
 */
export function clearSpansForTesting(): void {
  spans.clear();
}

/**
 * Create a span context from headers for use when forwarding a request to
 * another service. Returns undefined when no valid context is present.
 */
export function traceContextFromHeaders(headers: Headers): SpanContext | undefined {
  return extractTraceContext(headers);
}
