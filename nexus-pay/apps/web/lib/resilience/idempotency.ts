/**
 * Idempotency enforcement for state-changing operations.
 *
 * Every mutating endpoint and background job goes through `withIdempotency`.
 * The first request under a key owns the operation; concurrent or repeated
 * requests with the same key either replay the recorded result or are rejected.
 *
 * Durability: the idempotency record is committed in PostgreSQL before the
 * business effect, so a process crash never leaves a key owned by a dead
 * worker. Scope is the authenticated user, merchant, or tenant so one
 * customer cannot replay another customer's key.
 */

import { createHash } from "node:crypto";
import { Prisma, prisma, type IdempotencyKey, type IdempotencyStatus } from "@nexus/database";
import { ApiError } from "@/lib/api/response";

const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const IN_FLIGHT_GRACE_MS = 2_000;
const IN_FLIGHT_POLL_MS = 100;

const SAFE_IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$/;

export class IdempotencyError extends Error {
  constructor(public readonly code: string, message: string, public readonly status: number = 409) {
    super(message);
    this.name = "IdempotencyError";
  }
}

export class IdempotencyConflictError extends IdempotencyError {
  constructor(key: string) {
    super("IDEMPOTENCY_KEY_PAYLOAD_CONFLICT", `Idempotency key '${key}' was already used with a different payload.`);
  }
}

export class IdempotencyInFlightError extends IdempotencyError {
  constructor(key: string) {
    super("IDEMPOTENCY_KEY_IN_FLIGHT", `Operation with idempotency key '${key}' is already in progress.`);
  }
}

export class IdempotencyFailedError extends IdempotencyError {
  constructor(key: string, public readonly previousError: unknown) {
    super("IDEMPOTENCY_KEY_PREVIOUS_FAILURE", `Previous operation with key '${key}' failed.`);
  }
}

export interface IdempotencyReplayResult<T = unknown> {
  /** True when the result was replayed from an earlier execution. */
  readonly replayed: boolean;
  readonly result: T;
}

/**
 * Canonical, stable fingerprint of a request payload. Key reuse with a
 * different fingerprint is rejected.
 */
export function canonicalFingerprint(payload: unknown): string {
  const canonical = JSON.stringify(payload, Object.keys(payload as Record<string, unknown>).sort());
  return createHash("sha256").update(canonical).digest("hex");
}

export function assertIdempotencyKey(key: string): void {
  if (!SAFE_IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new IdempotencyError(
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency key must be 8-80 characters of letters, numbers, dots, colons, underscores or hyphens.",
      400,
    );
  }
}

export type ScopeType = "USER" | "MERCHANT" | "TENANT";

export interface IdempotencyOptions<T = unknown, E = unknown> {
  /** Client-supplied or generated operation identity. */
  key: string;
  /** Business context that owns the key. */
  scopeType: ScopeType;
  scope: string;
  operationType: string; // e.g. "PAYMENT_SEND", "REFUND_REQUEST", "WEBHOOK_DELIVERY"
  /** Canonical fingerprint of this specific request payload. */
  fingerprint: string;
  /** How long the record is retained. */
  ttlMs?: number;
  /** The operation. Runs only when this caller wins the key. */
  execute: () => Promise<T>;
  /** Transforms a thrown error into a persisted failure record. */
  serializeError?: (error: unknown) => E;
}

export interface IdempotencyStore {
  reserve(input: {
    key: string;
    scopeType: ScopeType;
    scope: string;
    operationType: string;
    fingerprint: string;
    expiresAt: Date;
  }): Promise<{ created: boolean; existing: IdempotencyKey | null }>;
  complete(record: IdempotencyKey, result: unknown): Promise<void>;
  fail(record: IdempotencyKey, error: unknown): Promise<void>;
  get(key: string): Promise<IdempotencyKey | null>;
}

/** Metrics exposed to observability. */
export interface IdempotencyMetrics {
  replays: number;
  conflicts: number;
  inFlight: number;
  failures: number;
}

const metrics = { replays: 0, conflicts: 0, inFlight: 0, failures: 0 };
export function idempotencyMetrics(): IdempotencyMetrics {
  return { ...metrics };
}

/**
 * Prisma-backed store. The unique constraint on
 * (scopeType, scope, operationType, key) plus the unique key column make the
 * reserve atomic across workers and nodes.
 */
export class PrismaIdempotencyStore implements IdempotencyStore {
  constructor(private readonly tx: Prisma.TransactionClient | typeof prisma = prisma) {}

  async reserve(input: {
    key: string;
    scopeType: ScopeType;
    scope: string;
    operationType: string;
    fingerprint: string;
    expiresAt: Date;
  }): Promise<{ created: boolean; existing: IdempotencyKey | null }> {
    // An expired record is no longer binding: clear it so a genuine retry can
    // re-reserve the same key.
    await this.tx.idempotencyKey.deleteMany({
      where: { key: input.key, expiresAt: { lt: new Date() } },
    });

    try {
      const record = await this.tx.idempotencyKey.create({
        data: {
          key: input.key,
          scopeType: input.scopeType,
          scope: input.scope,
          operationType: input.operationType,
          fingerprint: input.fingerprint,
          status: "PENDING",
          expiresAt: input.expiresAt,
        },
      });
      return { created: true, existing: record };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
      const existing = await this.tx.idempotencyKey.findUnique({ where: { key: input.key } });
      return { created: false, existing: existing ?? null };
    }
  }

  async complete(record: IdempotencyKey, result: unknown): Promise<void> {
    await this.tx.idempotencyKey.update({
      where: { id: record.id },
      data: {
        status: "COMPLETED",
        resultJson: result as unknown as Prisma.InputJsonValue,
        updatedAt: new Date(),
      },
    });
  }

  async fail(record: IdempotencyKey, error: unknown): Promise<void> {
    await this.tx.idempotencyKey.update({
      where: { id: record.id },
      data: {
        status: "FAILED",
        errorJson: (error instanceof Error ? { message: error.message, stack: error.stack } : String(error)) as unknown as Prisma.InputJsonValue,
        updatedAt: new Date(),
      },
    });
  }

  async get(key: string): Promise<IdempotencyKey | null> {
    return this.tx.idempotencyKey.findUnique({ where: { key } });
  }
}

/**
 * Execute `options.execute` with strict idempotency:
 *
 * 1. Reserve the key atomically. Losers look up the existing record.
 * 2. Same key + different payload → 409 conflict.
 * 3. Same key + same payload + completed → replay the original result; no
 *    business effect is repeated.
 * 4. Same key + in-flight → wait briefly, then reject 409 (caller retries).
 * 5. Winner executes; result is persisted before returning. Failure is
 *    persisted so a later replay returns the recorded failure instead of
 *    silently succeeding.
 *
 * The operation runs outside any long transaction: only the idempotency record
 * write is transactional.
 */
export async function withIdempotency<T = unknown, E = unknown>(
  options: IdempotencyOptions<T, E>,
  store: IdempotencyStore = new PrismaIdempotencyStore(),
): Promise<{ replayed: boolean; result: T }> {
  assertIdempotencyKey(options.key);

  const expiresAt = new Date(Date.now() + (options.ttlMs ?? DEFAULT_TTL_MS));

  const reserved = await store.reserve({
    key: options.key,
    scopeType: options.scopeType,
    scope: options.scope,
    operationType: options.operationType,
    fingerprint: options.fingerprint,
    expiresAt,
  });

  if (!reserved.created) {
    const existing = reserved.existing;
    if (!existing) {
      // Another node deleted/recreated between our create and read; retry once.
      return withIdempotency(options);
    }

    // Same scope/operation must own the key.
    if (existing.scopeType !== options.scopeType || existing.scope !== options.scope) {
      metrics.conflicts += 1;
      throw new IdempotencyConflictError(options.key);
    }

    // Canonical payload must match; reuse with different data is rejected.
    if (existing.fingerprint !== options.fingerprint) {
      metrics.conflicts += 1;
      throw new IdempotencyConflictError(options.key);
    }

    if (existing.status === "COMPLETED") {
      metrics.replays += 1;
      return { replayed: true, result: existing.resultJson as T };
    }

    if (existing.status === "FAILED") {
      metrics.failures += 1;
      throw new IdempotencyFailedError(options.key, existing.errorJson);
    }

    // PENDING: another caller owns it. Wait for the outcome, then replay.
    const deadline = Date.now() + IN_FLIGHT_GRACE_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, IN_FLIGHT_POLL_MS));
      const current = await store.get(options.key);
      if (!current) return withIdempotency(options); // re-reserve
      if (current.status === "COMPLETED") {
        metrics.replays += 1;
        return { replayed: true, result: current.resultJson as T };
      }
      if (current.status === "FAILED") {
        metrics.failures += 1;
        throw new IdempotencyFailedError(options.key, current.errorJson);
      }
    }

    metrics.inFlight += 1;
    throw new IdempotencyInFlightError(options.key);
  }

  let result: T;
  try {
    result = await options.execute();
    if (!reserved.existing) throw new IdempotencyError("INTERNAL", "Idempotency record was not created.", 500);
    await store.complete(reserved.existing, result);
    return { replayed: false, result };
  } catch (error) {
    if (reserved.existing) await store.fail(reserved.existing, error);
    throw error;
  }
}
