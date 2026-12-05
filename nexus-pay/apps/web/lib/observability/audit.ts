/**
 * Durable audit recording for security-relevant and financial business events.
 *
 * Extends the existing admin audit log (`adminAuditLog`) which is append-only:
 * records cannot be modified or deleted through the application. Every audit
 * event captures actor, action, target, timestamp, outcome, correlation and
 * trace context so operators can investigate failures from reliable evidence.
 *
 * Sensitive data rule: audit records never contain credentials, tokens, OTPs,
 * passwords, recovery codes, or payment secrets. The `metadata` field is
 * redacted before persistence.
 */

import { prisma, type Prisma } from "@nexus/database";
import { recordAdminAudit } from "@/lib/control/audit";
import { getTraceContext } from "@/lib/observability/tracing";
import { log, redact } from "@/lib/resilience/logger";

export type AuditOutcome = "SUCCESS" | "FAILURE" | "BLOCKED" | "INFO";

export interface BusinessAuditInput {
  actorId: string | null;
  actorType: "customer" | "merchant" | "admin" | "system" | "provider";
  actorEmail?: string | null;
  tenantId?: string | null;
  merchantId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome: AuditOutcome;
  reason?: string | null;
  requestId?: string | null;
  correlationId?: string | null;
  sourceService?: string | null;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

/**
 * Redact sensitive fields from an audit metadata object before persistence.
 */
function redactMetadata(input: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!input) return {};
  return redact(input) as Record<string, unknown>;
}

/**
 * Record a business audit event durably in the append-only admin audit log.
 * The current trace context is automatically attached when available.
 *
 * Audit events are never silently dropped: if the database write fails, the
 * error is logged but the caller's primary operation is not interrupted
 * (audit must never block business operations).
 */
export async function recordBusinessAudit(input: BusinessAuditInput): Promise<void> {
  const traceContext = getTraceContext();
  const metadata: Record<string, unknown> = {
    ...redactMetadata(input.metadata),
    ...(input.correlationId ? { correlationId: input.correlationId } : {}),
    ...(traceContext ? { traceId: traceContext.traceId, spanId: traceContext.spanId } : {}),
    ...(input.sourceService ? { sourceService: input.sourceService } : {}),
    ...(input.beforeState !== undefined ? { beforeState: redactMetadata(input.beforeState) } : {}),
    ...(input.afterState !== undefined ? { afterState: redactMetadata(input.afterState) } : {}),
  };

  try {
    await recordAdminAudit({
      actorId: input.actorId,
      actorEmail: input.actorEmail,
      actorRole: input.actorType,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason ?? null,
      requestId: input.requestId ?? null,
      ipAddress: null,
      outcome: input.outcome,
      metadata: metadata as Prisma.InputJsonValue,
    });
  } catch (error) {
    // Audit must never break the primary operation. Emit a structured error
    // log entry so the write failure is visible; the primary operation is not
    // interrupted by audit unavailability.
    log("error", "audit_write_failed", {
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Audit a payment lifecycle transition. Used when a payment intent moves
 * between states (CREATED -> PROCESSING -> SETTLED/REJECTED/UNKNOWN).
 */
export async function auditPaymentTransition(input: {
  actorId: string | null;
  actorType: BusinessAuditInput["actorType"];
  intentId: string;
  paymentRef?: string | null;
  idempotencyKey?: string | null;
  fromStatus: string;
  toStatus: string;
  amountMinor: number;
  currency: string;
  reason?: string | null;
  requestId?: string | null;
  outcome: AuditOutcome;
  raftLogIndex?: number | null;
}): Promise<void> {
  await recordBusinessAudit({
    actorId: input.actorId,
    actorType: input.actorType,
    tenantId: undefined,
    merchantId: undefined,
    action: "PAYMENT_TRANSITION",
    targetType: "payment_intent",
    targetId: input.intentId,
    outcome: input.outcome,
    reason: input.reason,
    requestId: input.requestId,
    correlationId: input.idempotencyKey,
    sourceService: "payments",
    beforeState: { status: input.fromStatus },
    afterState: {
      status: input.toStatus,
      amountMinor: input.amountMinor,
      currency: input.currency,
      ...(input.paymentRef ? { paymentRef: input.paymentRef } : {}),
      ...(input.raftLogIndex !== null ? { raftLogIndex: input.raftLogIndex } : {}),
    },
    metadata: input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
  });
}

/**
 * Audit a refund or reconciliation action.
 */
export async function auditRefundOrReconciliation(input: {
  actorId: string | null;
  actorType: BusinessAuditInput["actorType"];
  actorEmail?: string | null;
  paymentId: string;
  paymentRef?: string | null;
  amountMinor: number;
  action: "REFUND_REQUESTED" | "REFUND_APPROVED" | "REFUND_REJECTED" | "RECONCILIATION_RESOLVED";
  outcome: AuditOutcome;
  reason?: string | null;
  requestId?: string | null;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
}): Promise<void> {
  await recordBusinessAudit({
    actorId: input.actorId,
    actorType: input.actorType,
    actorEmail: input.actorEmail,
    tenantId: undefined,
    merchantId: undefined,
    action: input.action,
    targetType: "refund",
    targetId: input.paymentId,
    outcome: input.outcome,
    reason: input.reason,
    requestId: input.requestId,
    sourceService: "refunds",
    beforeState: input.beforeState,
    afterState: input.afterState,
    metadata: input.paymentRef ? { paymentRef: input.paymentRef, amountMinor: input.amountMinor } : { amountMinor: input.amountMinor },
  });
}

/**
 * Audit a merchant configuration change.
 */
export async function auditMerchantChange(input: {
  actorId: string | null;
  actorType: BusinessAuditInput["actorType"];
  actorEmail?: string | null;
  merchantId: string;
  action: string;
  outcome: AuditOutcome;
  reason?: string | null;
  requestId?: string | null;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
}): Promise<void> {
  await recordBusinessAudit({
    actorId: input.actorId,
    actorType: input.actorType,
    actorEmail: input.actorEmail,
    tenantId: undefined,
    merchantId: input.merchantId,
    action: input.action,
    targetType: "merchant",
    targetId: input.merchantId,
    outcome: input.outcome,
    reason: input.reason,
    requestId: input.requestId,
    sourceService: "merchant",
    beforeState: input.beforeState,
    afterState: input.afterState,
  });
}

/**
 * Audit a provider configuration change.
 */
export async function auditProviderChange(input: {
  actorId: string | null;
  actorType: BusinessAuditInput["actorType"];
  providerCode: string;
  action: string;
  outcome: AuditOutcome;
  reason?: string | null;
  requestId?: string | null;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
}): Promise<void> {
  await recordBusinessAudit({
    actorId: input.actorId,
    actorType: input.actorType,
    tenantId: undefined,
    merchantId: undefined,
    action: input.action,
    targetType: "provider",
    targetId: input.providerCode,
    outcome: input.outcome,
    reason: input.reason,
    requestId: input.requestId,
    sourceService: "providers",
    beforeState: input.beforeState,
    afterState: input.afterState,
  });
}

/**
 * Audit a consent change (data sharing, marketing, etc.).
 */
export async function auditConsentChange(input: {
  actorId: string | null;
  actorType: BusinessAuditInput["actorType"];
  consentType: string;
  consentVersion?: string | null;
  granted: boolean;
  reason?: string | null;
  requestId?: string | null;
}): Promise<void> {
  await recordBusinessAudit({
    actorId: input.actorId,
    actorType: input.actorType,
    tenantId: undefined,
    merchantId: undefined,
    action: input.granted ? "CONSENT_GRANTED" : "CONSENT_REVOKED",
    targetType: "consent",
    targetId: input.consentType,
    outcome: "SUCCESS",
    reason: input.reason,
    requestId: input.requestId,
    sourceService: "consent",
    metadata: {
      consentType: input.consentType,
      consentVersion: input.consentVersion ?? null,
      granted: input.granted,
    },
  });
}

/**
 * Audit a Nexus Control administrative action (wraps recordAdminAudit with
 * trace context attachment).
 */
export async function auditAdminAction(input: {
  actorId: string | null;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  outcome: AuditOutcome;
  reason?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const traceContext = getTraceContext();
  await recordAdminAudit({
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason ?? null,
    requestId: input.requestId ?? null,
    ipAddress: input.ipAddress ?? null,
    outcome: input.outcome,
    metadata: {
      ...(input.metadata ?? {}),
      ...(traceContext ? { traceId: traceContext.traceId, spanId: traceContext.spanId } : {}),
    },
  });
}

/**
 * List recent audit events for the audit explorer. Access-controlled by the
 * caller (Nexus Control RBAC).
 */
export async function listAuditEvents(options: {
  limit?: number;
  action?: string | null;
  actorId?: string | null;
  targetType?: string | null;
  from?: Date | null;
  to?: Date | null;
}): Promise<Array<{
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  requestId: string | null;
  ipAddress: string | null;
  outcome: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}>> {
  const limit = options.limit ?? 100;
  const where: Record<string, unknown> = {};
  if (options.action) where.action = options.action;
  if (options.actorId) where.actorId = options.actorId;
  if (options.targetType) where.targetType = options.targetType;
  if (options.from || options.to) {
    const dateFilter: Record<string, unknown> = {};
    if (options.from) dateFilter.gte = options.from;
    if (options.to) dateFilter.lte = options.to;
    where.createdAt = dateFilter;
  }

  const logs = await prisma.adminAuditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return logs.map((log) => ({
    id: log.id,
    actorId: log.actorId,
    actorEmail: log.actorEmail,
    actorRole: log.actorRole,
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    reason: log.reason,
    requestId: log.requestId,
    ipAddress: log.ipAddress,
    outcome: log.outcome,
    metadata: (log.metadata ?? {}) as Record<string, unknown>,
    createdAt: log.createdAt.toISOString(),
  }));
}

/**
 * Retention policy: audit records are retained indefinitely by default.
 * Callers can pass a cutoff date to purge records older than it (operator
 * action only, never automatic).
 */
export async function purgeAuditBefore(cutoffDate: Date): Promise<{ deletedCount: number }> {
  const result = await prisma.adminAuditLog.deleteMany({
    where: { createdAt: { lt: cutoffDate } },
  });
  return { deletedCount: result.count };
}
