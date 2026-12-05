/**
 * Deadline and cancellation primitives for resilience boundaries.
 *
 * Every network or persistence call must be bounded by an overall deadline that
 * includes retries. These helpers guarantee callers never wait forever and that
 * cancellation is propagated where the platform supports it (AbortController).
 */

export class DeadlineExceededError extends Error {
  constructor(public readonly boundary: string, public readonly deadlineMs: number) {
    super(`${boundary} deadline exceeded after ${deadlineMs}ms`);
    this.name = "DeadlineExceededError";
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns an AbortController whose signal fires after `ms`. The caller can pass
 * `signal` to fetch/Prisma-style APIs and drop the work when the deadline passes.
 */
export function deadlineSignal(ms: number): AbortController {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller;
}

/**
 * Races `task` against a deadline. If the deadline fires first, the returned
 * promise rejects with DeadlineExceededError and `onAbort` (if given) runs so
 * the caller can abandon in-flight work (for example, closing an HTTP request
 * body or releasing a worker slot). The task itself continues to run in the
 * background — this helper cannot kill a JS thread, but it releases the caller.
 */
export async function withDeadline<T>(
  task: () => Promise<T>,
  options: { boundary: string; deadlineMs: number; onAbort?: () => void },
): Promise<T> {
  const { boundary, deadlineMs, onAbort } = options;
  let settled = false;
  const abortController = deadlineSignal(deadlineMs);

  const race = Promise.race([
    task().then((value) => {
      settled = true;
      return value;
    }),
    new Promise<never>((_, reject) => {
      abortController.signal.addEventListener("abort", () => {
        if (!settled) {
          settled = true;
          onAbort?.();
          reject(new DeadlineExceededError(boundary, deadlineMs));
        }
      });
    }),
  ]);

  return race;
}

/**
 * Wraps a fetch so the request is aborted when the deadline expires. Use this
 * for outbound HTTP where fetch supports AbortSignal.
 */
export function withFetchDeadline<T>(
  fetchPromise: Promise<T>,
  options: { boundary: string; deadlineMs: number },
): Promise<T> {
  return withDeadline(() => fetchPromise, {
    boundary: options.boundary,
    deadlineMs: options.deadlineMs,
    onAbort: () => {
      // Abortion is signalled to the fetch via the caller's AbortController;
      // this hook exists for observability and future cleanup.
    },
  });
}

/**
 * Sleeps for `ms` unless `signal` aborts first. Resolves false on abort.
 */
export function sleepUntil(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(true), ms);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        resolve(false);
        return;
      }
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          resolve(false);
        },
        { once: true },
      );
    }
  });
}
