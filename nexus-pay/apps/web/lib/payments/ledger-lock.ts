import { prisma } from "@nexus/database";
import { counter, histogram } from "@/lib/resilience/metrics";

const LOCK_NAMESPACE = "nexuspay:ledger:";

/**
 * Serialises app-originated ledger writes that touch the same Raftline account.
 *
 * Raftline applies each settlement through its replicated consensus log with a
 * per-idempotency-key record, so concurrent Nexus Pay operations are already
 * serialised by the ledger itself and by the atomic status claim callers make
 * before calling this helper. This PostgreSQL advisory lock is additional
 * belt-and-braces for the local state-transition critical section.
 *
 * IMPORTANT: the advisory locks are acquired and released inside a short,
 * local-only transaction. The caller's operation (a Raftline HTTP call) runs
 * OUTSIDE any database transaction. A database transaction must never stay
 * open while waiting for Raftline or any other network dependency, or a slow
 * ledger holds PostgreSQL connections and exhausts the pool.
 *
 * Locks are always acquired in sorted key order so two transfers in opposite
 * directions cannot deadlock.
 */
const LOCK_TXN_MAX_WAIT_MS = 5_000;
const LOCK_TXN_TIMEOUT_MS = 8_000;

export async function withLedgerAccountLocks<T>(
  accountIds: string[],
  operation: () => Promise<T>,
  tx: typeof prisma = prisma,
): Promise<T> {
  const keys = [...new Set(accountIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0))].sort();
  if (keys.length === 0) return operation();

  const start = process.hrtime.bigint();
  try {
    await tx.$transaction(
      async (lockTx) => {
        for (const key of keys) {
          // PostgreSQL returns a `void` column from the lock function, which
          // the Prisma result decoder cannot deserialize. Wrap it in a
          // subquery and select a supported scalar instead; the lock is still
          // transaction-scoped and is released when this transaction commits.
          await lockTx.$queryRaw`SELECT 1 AS acquired FROM (SELECT pg_advisory_xact_lock(hashtext(${`${LOCK_NAMESPACE}${key}`}))) AS ledger_lock`;
        }
      },
      { maxWait: LOCK_TXN_MAX_WAIT_MS, timeout: LOCK_TXN_TIMEOUT_MS },
    );
    return operation();
  } catch (error) {
    counter("nexus_pay_ledger_lock_error_total", { outcome: error instanceof Error ? error.constructor.name : "unknown" });
    throw error;
  } finally {
    const end = process.hrtime.bigint();
    histogram("nexus_pay_ledger_lock_acquire_duration_ms", Number(end - start) / 1_000_000);
  }
}
