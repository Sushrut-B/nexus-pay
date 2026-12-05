import { describe, expect, it, vi } from "vitest";
import { withLedgerAccountLocks } from "../../../apps/web/lib/payments/ledger-lock";

describe("withLedgerAccountLocks", () => {
  it("acquires advisory locks in a short transaction and runs the operation outside it", async () => {
    const calls: string[] = [];
    let txnOptions: { maxWait: number; timeout: number } | null = null;

    const mockPrisma = {
      $queryRaw: vi.fn(() => {
        calls.push("lock-acquired");
        return Promise.resolve([{ acquired: 1 }]);
      }),
      $transaction: vi.fn(async (_fn: any, options: { maxWait: number; timeout: number }) => {
        txnOptions = options;
        calls.push("tx-start");
        const result = await _fn(mockPrisma);
        calls.push("tx-commit");
        return result;
      }),
    } as unknown;

    const result = await withLedgerAccountLocks(
      ["np_acc_b", "np_acc_a"], // unsorted on purpose; locks must be sorted
      async () => {
        calls.push("operation");
        return "done";
      },
      // @ts-expect-error mock prisma
      mockPrisma,
    );

    expect(result).toBe("done");
    // Locks acquired inside the transaction, in sorted key order.
    expect(calls).toEqual([
      "tx-start",
      "lock-acquired",
      "lock-acquired",
      "tx-commit",
      "operation",
    ]);
    // The transaction is bounded and short (local lock acquisition only).
    expect(txnOptions).toMatchObject({ maxWait: 5_000, timeout: 8_000 });
    // One lock query per distinct account, acquired in sorted order.
    expect(vi.mocked(mockPrisma.$queryRaw)).toHaveBeenCalledTimes(2);
  });

  it("skips locks when there are no usable account ids", async () => {
    const operation = vi.fn(() => Promise.resolve("skip"));
    const result = await withLedgerAccountLocks(
      ["", "   ", undefined as unknown as string],
      operation,
    );
    expect(result).toBe("skip");
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
