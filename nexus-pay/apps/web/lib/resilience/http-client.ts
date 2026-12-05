/**
 * Resilient outbound HTTP client.
 *
 * Every outbound call gets explicit connect/read deadlines, cancellation via
 * AbortSignal, and error classification that distinguishes timeouts (uncertain
 * outcome) from definitive failures. A timeout is never treated as proof that
 * the remote operation failed.
 *
 * Retries and the overall deadline are the caller's responsibility
 * (see resilience/retry.ts); this client performs one attempt per call.
 */

import { CircuitBreaker, CircuitBreakerError, getCircuitBreaker } from "./circuit-breaker";
import { DeadlineExceededError, deadlineSignal } from "./time";

export type HttpErrorKind =
  | "DNS"
  | "TLS"
  | "CONNECT_ERROR"
  | "CONNECT_TIMEOUT"
  | "READ_TIMEOUT"
  | "HTTP_ERROR"
  | "ABORTED"
  | "UNKNOWN";

export interface HttpError extends Error {
  readonly kind: HttpErrorKind;
  readonly status: number | null;
  /** True when the remote side may already have committed the work. */
  readonly ambiguous: boolean;
  readonly url: string;
  readonly method: string | undefined;
}

interface HttpClientOptions {
  connectTimeoutMs: number;
  readTimeoutMs: number;
  circuitBreaker?: CircuitBreaker;
}

function asHttpError(error: unknown, kind: HttpErrorKind, ambiguous: boolean, url: string, method: string | undefined): HttpError {
  const base = error instanceof Error ? error : new Error(String(error));
  return {
    name: "HttpError",
    message: base.message,
    kind,
    status: null,
    ambiguous,
    url,
    method,
    cause: base,
  } as unknown as HttpError;
}

function classifyNetworkError(error: unknown, url: string, method: string | undefined): HttpError {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const name = error instanceof Error ? error.name : "";

  if (error instanceof DeadlineExceededError || name === "AbortError" || message.includes("aborted")) {
    return asHttpError(error, "READ_TIMEOUT", true, url, method);
  }
  if (message.includes("tls") || message.includes("ssl") || message.includes("certificate") || message.includes("handshake")) {
    return asHttpError(error, "TLS", false, url, method);
  }
  if (message.includes("enotfound") || message.includes("getaddrinfo") || message.includes("dns") || message.includes("nodns")) {
    return asHttpError(error, "DNS", false, url, method);
  }
  if (message.includes("econnrefused") || message.includes("econnreset") || message.includes("connect")) {
    return asHttpError(error, "CONNECT_ERROR", false, url, method);
  }
  return asHttpError(error, "UNKNOWN", false, url, method);
}

function httpErrorFromResponse(response: Response, url: string, method: string | undefined): HttpError {
  return {
    name: "HttpError",
    message: `HTTP ${response.status}`,
    kind: "HTTP_ERROR",
    status: response.status,
    // 4xx are definitive rejections. 5xx and 429 leave the outcome ambiguous.
    ambiguous: response.status >= 500 || response.status === 429,
    url,
    method,
  } as unknown as HttpError;
}

export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: Headers;
  url: string;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
}

function combineSignals(...signals: (AbortSignal | null | undefined)[]): AbortSignal | undefined {
  const active = signals.filter(Boolean);
  if (active.length === 0) return undefined;
  return AbortSignal.any(active as AbortSignal[]);
}

export class ResilientHttp {
  private readonly controller = new AbortController();

  constructor(
    public readonly dependency: string,
    private readonly options: HttpClientOptions,
  ) {}

  /** Aborts all in-flight requests created by this client (graceful shutdown). */
  abort(): void {
    this.controller.abort();
  }

  async request(input: string | URL, init: RequestInit = {}): Promise<HttpResponse> {
    const url = String(input);
    const method = (init.method ?? "GET").toUpperCase();
    const breaker = this.options.circuitBreaker;

    const attempt = async (): Promise<HttpResponse> => {
      if (breaker) {
        const metrics = breaker.getMetrics();
        if (metrics.state === "OPEN") {
          throw new CircuitBreakerError(breaker.name, metrics.state);
        }
      }

      const connectSignal = deadlineSignal(this.options.connectTimeoutMs);
      const readSignal = deadlineSignal(this.options.readTimeoutMs);
      const signal = combineSignals(this.controller.signal, connectSignal.signal, readSignal.signal, init.signal);

      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          signal,
          redirect: "manual",
          cache: "no-store",
        });
      } catch (error) {
        throw classifyNetworkError(error, url, method);
      }

      if (!response.ok) {
        throw httpErrorFromResponse(response, url, method);
      }

      return {
        status: response.status,
        ok: true,
        headers: response.headers,
        url,
        text: () => response.text(),
        json: async () => {
          try {
            return await response.json();
          } catch (error) {
            throw asHttpError(error, "UNKNOWN", true, url, method);
          }
        },
      };
    };

    if (!breaker) {
      return attempt();
    }

    return breaker.execute(attempt);
  }
}

/**
 * Factory: one circuit breaker per dependency so failures in one dependency
 * never trip the breaker for another.
 */
export function createResilientHttp(
  dependency: string,
  options: Partial<HttpClientOptions> = {},
): ResilientHttp {
  return new ResilientHttp(dependency, {
    connectTimeoutMs: options.connectTimeoutMs ?? 3_000,
    readTimeoutMs: options.readTimeoutMs ?? 8_000,
    circuitBreaker: getCircuitBreaker(`http:${dependency}`),
  });
}
