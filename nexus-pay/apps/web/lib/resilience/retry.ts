/**
 * Retry with exponential backoff, jitter and an overall deadline.
 *
 * Retry only operations that are safe to repeat (reads, idempotent writes
 * protected by a verified idempotency key, or non-mutating probes). Never retry
 * authentication, validation, or permanent business errors here: the caller's
 * `isRetryable` decides.
 *
 * The overall deadline bounds the whole operation including every retry, so a
 * caller never waits longer than promised.
 */

import { DeadlineExceededError, sleep } from "./time";

export interface RetryPolicy {
  /** Maximum number of attempts (first attempt + retries). Minimum 1. */
  maxAttempts: number;
  /** Base delay for exponential backoff. */
  baseBackoffMs: number;
  /** Maximum delay for any single backoff. */
  maxBackoffMs: number;
  /** Jitter fraction (0.0 = none, 1.0 = full random backoff). */
  jitter: number;
  /** Overall deadline across all attempts. */
  overallDeadlineMs: number;
  /** Return true for errors that may be retried. */
  isRetryable: (error: unknown, attempt: number) => boolean;
  /** Observed after each failed attempt before sleeping. */
  onRetry?: (attempt: number, error: unknown, nextDelayMs: number) => void;
}

export class RetryExhaustedError extends Error {
  constructor(
    public readonly lastError: unknown,
    public readonly attempts: number,
  ) {
    super(`Retry exhausted after ${attempts} attempts`);
    this.name = "RetryExhaustedError";
  }
}

function backoffMs(attempt: number, policy: RetryPolicy): number {
  const exponential = policy.baseBackoffMs * 2 ** (attempt - 1);
  const capped = Math.min(exponential, policy.maxBackoffMs);
  const jitter = policy.jitter * capped * Math.random();
  return Math.floor(capped + jitter);
}

/**
 * Executes `task` with retries. `attempt` counts from 1.
 *
 * - Non-retryable errors are rethrown immediately.
 * - Retryable errors are retried up to maxAttempts with backoff + jitter.
 * - The overall deadline applies across all attempts.
 * - The last error is wrapped in RetryExhaustedError.
 */
export async function retryWithPolicy<T>(task: () => Promise<T>, policy: RetryPolicy): Promise<T> {
  const start = Date.now();
  const deadline = start + policy.overallDeadlineMs;
  const maxAttempts = Math.max(1, policy.maxAttempts);

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new RetryExhaustedError(lastError ?? new Error("deadline exceeded before first attempt"), attempt - 1);
    }

    try {
      return await task();
    } catch (error) {
      lastError = error;

      if (attempt === maxAttempts) break;
      if (!policy.isRetryable(error, attempt)) break;

      const nextDelay = backoffMs(attempt, policy);
      const sleepMs = Math.min(nextDelay, remaining - 1); // keep 1ms headroom
      if (sleepMs > 0) await sleep(sleepMs);

      policy.onRetry?.(attempt, error, nextDelay);
    }
  }

  throw new RetryExhaustedError(lastError, maxAttempts);
}

/**
 * Default retryability: transient network / timeout / 5xx / rate-limited errors
 * are retryable; auth, validation, not-found, conflict and business errors are
 * not. Callers override `isRetryable` for their domain.
 */
export function defaultIsRetryable(error: unknown): boolean {
  if (error instanceof RetryExhaustedError) return false;
  if (error instanceof DeadlineExceededError) return false;
  // RaftlineError codes
  if (error instanceof Error && "code" in error) {
    const code = (error as { code?: string }).code;
    if (
      code === "UNAVAILABLE" ||
      code === "TIMEOUT" ||
      code === "RATE_LIMITED" ||
      code === "NOT_LEADER"
    ) {
      return true;
    }
    return false;
  }
  return false;
}
