/**
 * Per-dependency circuit breaker (closed / open / half-open).
 *
 * One breaker instance per dependency protects that dependency only; an
 * unhealthy Raftline node never trips the breaker for an external biller, and
 * vice versa. Breakers are process-local: in a multi-node deployment each node
 * trips independently, which is the desired failure-isolation behaviour.
 *
 * State transitions and decisions are recorded as metrics so Nexus Control can
 * surface breaker health.
 */

export type CircuitBreakerState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerMetrics {
  name: string;
  state: CircuitBreakerState;
  failures: number;
  windowStartMs: number;
  totalCalls: number;
  totalFailures: number;
  totalRejections: number;
  totalProbes: number;
  stateChanges: Array<{ from: CircuitBreakerState; to: CircuitBreakerState; at: number }>;
}

interface FailureRecord {
  at: number;
}

export class CircuitBreakerError extends Error {
  constructor(
    public readonly name: string,
    public readonly state: CircuitBreakerState,
  ) {
    super(`Circuit breaker '${name}' is ${state.toLowerCase()}`);
    this.name = "CircuitBreakerError";
  }
}

export class CircuitBreaker {
  private state: CircuitBreakerState = "CLOSED";
  private failures: FailureRecord[] = [];
  private openedAt = 0;
  private halfOpenProbes = 0;

  private totalCalls = 0;
  private totalFailures = 0;
  private totalRejections = 0;
  private totalProbes = 0;
  private stateChanges: Array<{ from: CircuitBreakerState; to: CircuitBreakerState; at: number }> = [];

  constructor(
    public readonly name: string,
    public readonly opts: {
      failureThreshold: number;
      windowMs: number;
      recoveryWindowMs: number;
      halfOpenMaxProbes: number;
    },
  ) {}

  private now(): number {
    return Date.now();
  }

  private pruneWindow() {
    const cutoff = this.now() - this.opts.windowMs;
    this.failures = this.failures.filter((f) => f.at > cutoff);
  }

  private transition(to: CircuitBreakerState): void {
    if (this.state === to) return;
    this.stateChanges.push({ from: this.state, to, at: this.now() });
    this.state = to;
    if (to === "OPEN") {
      this.openedAt = this.now();
      this.halfOpenProbes = 0;
    }
    if (to === "HALF_OPEN") {
      this.halfOpenProbes = 0;
    }
  }

  /**
   * Call `fn` through the breaker. Throws CircuitBreakerError when open (fail
   fast) and records the outcome.
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.totalCalls += 1;

    if (this.state === "OPEN") {
      if (this.now() - this.openedAt >= this.opts.recoveryWindowMs) {
        this.transition("HALF_OPEN");
      } else {
        this.totalRejections += 1;
        throw new CircuitBreakerError(this.name, this.state);
      }
    }

    if (this.state === "HALF_OPEN" && this.halfOpenProbes >= this.opts.halfOpenMaxProbes) {
      this.totalRejections += 1;
      throw new CircuitBreakerError(this.name, this.state);
    }

    const probe = this.state === "HALF_OPEN";
    if (probe) {
      this.halfOpenProbes += 1;
      this.totalProbes += 1;
    }

    try {
      const value = await fn();
      this.onSuccess();
      return value;
    } catch (error) {
      this.onFailure(error);
      throw error;
    }
  }

  /** Record a failure without executing anything (used for degraded responses). */
  recordFailure(): void {
    this.onFailure(new Error("recorded failure"));
  }

  private onFailure(_error: unknown): void {
    this.totalFailures += 1;
    this.failures.push({ at: this.now() });
    this.pruneWindow();

    if (this.state === "HALF_OPEN") {
      // Any probe failure re-trips immediately.
      this.transition("OPEN");
      return;
    }
    if (this.failures.length >= this.opts.failureThreshold) {
      this.transition("OPEN");
    }
  }

  private onSuccess(): void {
    if (this.state === "HALF_OPEN") {
      this.transition("CLOSED");
      this.failures = [];
    } else if (this.state === "CLOSED") {
      // Slowly decay recorded failures on success so transient blips don't
      // accumulate indefinitely below the threshold.
      this.failures = this.failures.slice(-Math.max(0, this.failures.length - 1));
    }
  }

  /** Current state for observability. */
  getMetrics(): CircuitBreakerMetrics {
    this.pruneWindow();
    return {
      name: this.name,
      state: this.state,
      failures: this.failures.length,
      windowStartMs: this.failures.length > 0 ? this.failures[0].at : this.now(),
      totalCalls: this.totalCalls,
      totalFailures: this.totalFailures,
      totalRejections: this.totalRejections,
      totalProbes: this.totalProbes,
      stateChanges: [...this.stateChanges],
    };
  }

  /** For testing and operational reset only. */
  resetForTesting(): void {
    this.state = "CLOSED";
    this.failures = [];
    this.openedAt = 0;
    this.halfOpenProbes = 0;
    this.totalCalls = 0;
    this.totalFailures = 0;
    this.totalRejections = 0;
    this.totalProbes = 0;
    this.stateChanges = [];
  }
}

/**
 * Process-local registry. Dependencies look up (or create) their own breaker
 * so no single breaker guards every service.
 */
const breakers = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(
  name: string,
  opts: Partial<{
    failureThreshold: number;
    windowMs: number;
    recoveryWindowMs: number;
    halfOpenMaxProbes: number;
  }> = {},
): CircuitBreaker {
  const existing = breakers.get(name);
  if (existing) return existing;
  const breaker = new CircuitBreaker(name, {
    failureThreshold: opts.failureThreshold ?? 5,
    windowMs: opts.windowMs ?? 60_000,
    recoveryWindowMs: opts.recoveryWindowMs ?? 30_000,
    halfOpenMaxProbes: opts.halfOpenMaxProbes ?? 1,
  });
  breakers.set(name, breaker);
  return breaker;
}

export function listCircuitBreakers(): CircuitBreakerMetrics[] {
  return [...breakers.values()].map((b) => b.getMetrics());
}

/** Test helper: resets every registered breaker. */
export function resetAllBreakersForTesting(): void {
  for (const breaker of breakers.values()) {
    breaker.resetForTesting();
  }
}
