import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../packages/database/src/index";
import {
  withIdempotency,
  IdempotencyConflictError,
  IdempotencyFailedError,
  IdempotencyInFlightError,
  canonicalFingerprint,
  assertIdempotencyKey,
  PrismaIdempotencyStore,
} from "../../../apps/web/lib/resilience/idempotency";

const records = new Map<string, {
  id: string; key: string; scopeType: string; scope: string; operationType: string;
  fingerprint: string; status: "PENDING" | "COMPLETED" | "FAILED";
  resultJson: unknown; errorJson: unknown; expiresAt: Date;
}>();

function resetStore(): void {
  records.clear();
}

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint", {
    code: "P2002",
    clientVersion: "6.19.3",
  });
}

const mockPrisma = {
  idempotencyKey: {
    create: vi.fn((args: any) => {
      const { key, scopeType, scope, operationType } = args.data;
      const conflict = [...records.values()].find(
        (r) => r.scopeType === scopeType && r.scope === scope && r.operationType === operationType && r.key === key,
      );
      if (conflict) throw p2002();
      const record = {
        id: `idem_${records.size + 1}`,
        key, scopeType, scope, operationType, fingerprint: args.data.fingerprint,
        status: args.data.status ?? "PENDING",
        resultJson: null, errorJson: null, expiresAt: args.data.expiresAt,
      };
      records.set(record.id, record);
      return Promise.resolve(record);
    }),
    findUnique: vi.fn((args: any) => {
      if (args.where?.key) {
        return Promise.resolve([...records.values()].find((r) => r.key === args.where.key) ?? null);
      }
      return Promise.resolve(null);
    }),
    update: vi.fn((args: any) => {
      const record = records.get(args.where.id);
      if (!record) return Promise.reject(new Error("not found"));
      const next = { ...record, ...args.data };
      records.set(args.where.id, next);
      return Promise.resolve(next);
    }),
    deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
  },
  $transaction: vi.fn(async (fn: any) => fn(mockPrisma)),
} as unknown;

beforeEach(() => {
  resetStore();
  vi.mocked(mockPrisma.idempotencyKey.create).mockClear();
  vi.mocked(mockPrisma.idempotencyKey.findUnique).mockClear();
  vi.mocked(mockPrisma.idempotencyKey.update).mockClear();
});

describe("canonicalFingerprint", () => {
  it("hashes a canonical payload independent of key order", () => {
    expect(canonicalFingerprint({ b: 2, a: 1 })).toBe(canonicalFingerprint({ a: 1, b: 2 }));
    expect(canonicalFingerprint({ a: 1 })).not.toBe(canonicalFingerprint({ a: 2 }));
  });
});

describe("assertIdempotencyKey", () => {
  it("accepts well formed keys", () => {
    assertIdempotencyKey("np_pay_abc123");
    assertIdempotencyKey("a.b-c_d:e");
  });
  it("rejects short keys", () => {
    expect(() => assertIdempotencyKey("short")).toThrow();
  });
});

describe("withIdempotency", () => {
  it("executes and persists the result on first call", async () => {
    const store = new PrismaIdempotencyStore(mockPrisma as any);
    const execute = vi.fn(() => Promise.resolve({ amount: 100 }));
    const { replayed, result } = await withIdempotency({
      key: "np_key_1",
      scopeType: "USER",
      scope: "user_1",
      operationType: "PAYMENT_SEND",
      fingerprint: canonicalFingerprint({ amount: 100 }),
      execute,
    }, store);
    expect(replayed).toBe(false);
    expect(result).toEqual({ amount: 100 });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(vi.mocked(mockPrisma.idempotencyKey.update).mock.calls.some(
      (call) => call[0]?.data.status === "COMPLETED",
    )).toBe(true);
  });

  it("replays the original result for the same key and payload", async () => {
    const store = new PrismaIdempotencyStore(mockPrisma as any);
    const execute = vi.fn(() => Promise.resolve({ amount: 100 }));
    const fingerprint = canonicalFingerprint({ amount: 100 });
    await withIdempotency({
      key: "np_key_2", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
      fingerprint, execute,
    }, store);
    execute.mockClear();
    const { replayed, result } = await withIdempotency({
      key: "np_key_2", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
      fingerprint, execute,
    }, store);
    expect(replayed).toBe(true);
    expect(result).toEqual({ amount: 100 });
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects the same key with a different payload", async () => {
    const store = new PrismaIdempotencyStore(mockPrisma as any);
    await withIdempotency({
      key: "np_key_3", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
      fingerprint: canonicalFingerprint({ amount: 100 }),
      execute: () => Promise.resolve({ amount: 100 }),
    }, store);
    await expect(
      withIdempotency({
        key: "np_key_3", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
        fingerprint: canonicalFingerprint({ amount: 200 }),
        execute: () => Promise.resolve({ amount: 200 }),
      }, store),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it("persists failures and replays them on the same key", async () => {
    const store = new PrismaIdempotencyStore(mockPrisma as any);
    const error = new Error("boom");
    await expect(
      withIdempotency({
        key: "np_key_4", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
        fingerprint: canonicalFingerprint({ amount: 10 }),
        execute: () => Promise.reject(error),
      }, store),
    ).rejects.toThrow("boom");
    await expect(
      withIdempotency({
        key: "np_key_4", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND",
        fingerprint: canonicalFingerprint({ amount: 10 }),
        execute: () => Promise.resolve({ amount: 10 }),
      }, store),
    ).rejects.toBeInstanceOf(IdempotencyFailedError);
  });

  it("only executes once for concurrent callers with the same key", async () => {
    const store = new PrismaIdempotencyStore(mockPrisma as any);
    const execute = vi.fn(async () => {
      // 50ms is enough for the second caller to arrive and block on the key.
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { amount: 7 };
    });
    const fp = canonicalFingerprint({ amount: 7 });
    const p1 = withIdempotency({
      key: "np_key_5", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND", fingerprint: fp, execute,
    }, store);
    const p2 = withIdempotency({
      key: "np_key_5", scopeType: "USER", scope: "user_1", operationType: "PAYMENT_SEND", fingerprint: fp, execute,
    }, store);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(r1.result).toEqual({ amount: 7 });
    expect(r2.result).toEqual({ amount: 7 });
    expect([r1.replayed, r2.replayed].filter(Boolean)).toHaveLength(1);
  });
});
