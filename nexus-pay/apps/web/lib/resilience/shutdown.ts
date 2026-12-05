/**
 * Graceful shutdown coordination.
 *
 * Register hooks (workers, HTTP clients, feature modules) that must run before
 * the process exits. Shutdown is bounded: each hook gets a deadline and the
 * database pool is disconnected last.
 */

import { disconnectDatabase } from "@nexus/database";
import { withDeadline, DeadlineExceededError } from "./time";
import { counter } from "./metrics";

const hooks = new Set<() => Promise<void>>();
let shuttingDown = false;

/**
 * Register a shutdown hook. Returns a deregister function.
 */
export function registerShutdownHook(hook: () => Promise<void>): () => void {
  hooks.add(hook);
  return () => hooks.delete(hook);
}

export function isShuttingDown(): boolean {
  return shuttingDown;
}

/**
 * Run every hook with a per-hook deadline, then disconnect the database pool.
 * Safe to call multiple times; subsequent calls are no-ops.
 */
export async function shutdown(deadlineMs = 15_000): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  const snapshot = [...hooks];
  await Promise.all(
    snapshot.map((hook, index) =>
      withDeadline(hook, {
        boundary: `shutdown-hook-${index}`,
        deadlineMs,
        onAbort: () => {
          counter("nexus_pay_shutdown_hook_aborted_total", { hook: String(index) });
        },
      }).catch((error) => {
        counter("nexus_pay_shutdown_hook_failed_total", {
          error: error instanceof DeadlineExceededError ? "deadline" : error instanceof Error ? error.constructor.name : "unknown",
        });
      }),
    ),
  );

  try {
    await disconnectDatabase();
  } catch {
    // Pool disconnect failure must not prevent process exit.
  }
}

/** Install SIGTERM/SIGINT handlers that shut down and exit with code 0. */
export function installSignalHandlers(): void {
  const once = (signal: NodeJS.Signals) => {
    process.on(signal, () => {
      void shutdown().then(() => process.exit(0));
    });
  };
  once("SIGTERM");
  once("SIGINT");
}
