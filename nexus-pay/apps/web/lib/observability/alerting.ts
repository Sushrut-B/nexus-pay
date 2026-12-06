/**
 * Actionable alerting rules.
 *
 * Alerts are defined around symptoms and customer impact, not raw metric
 * changes. Each alert has a severity, evaluation window, business impact,
 * owner, and runbook link. Alerts are stored durably in the
 * `operationalAlert` table (existing schema) via `recordAlert` /
 * `resolveAlert`, and surfaced through Nexus Control.
 *
 * Severity levels:
 *   SEV-1: Critical financial-integrity or widespread service incident
 *   SEV-2: Major degradation affecting important customer workflows
 *   SEV-3: Limited degradation or sustained operational risk
 *   SEV-4: Informational warning requiring observation
 */

import { prisma } from "@nexus/database";
import type { AlertSeverity as PrismaAlertSeverity } from "@nexus/database";
import { counter } from "@/lib/resilience/metrics";

export type AlertSeverity = "SEV-1" | "SEV-2" | "SEV-3" | "SEV-4";
export type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";

// Maps internal SEV names to Prisma enum values stored in the database.
function toPrismaSeverity(severity: AlertSeverity): PrismaAlertSeverity {
  const map: Record<AlertSeverity, PrismaAlertSeverity> = {
    "SEV-1": "CRITICAL",
    "SEV-2": "HIGH",
    "SEV-3": "MEDIUM",
    "SEV-4": "LOW",
  };
  return map[severity];
}

export interface AlertRule {
  name: string;
  severity: AlertSeverity;
  affectedService: string;
  triggerCondition: string;
  evaluationWindowMs: number;
  businessImpact: string;
  owner: string;
  runbook: string;
  recoveryGuidance: string;
  groupKey: string; // for deduplication
}

/**
 * Catalog of alert rules. Cooldowns and deduplication are handled by the
 * alert store (operationalAlert fingerprinting); this catalog documents the
 * intended semantics.
 */
export const ALERT_RULES: AlertRule[] = [
  {
    name: "api_error_rate_increase",
    severity: "SEV-2",
    affectedService: "api",
    triggerCondition: "API 5xx error rate > 5% over 5 minutes",
    evaluationWindowMs: 5 * 60_000,
    businessImpact: "Customers cannot complete payments or view balances",
    owner: "Platform Engineering",
    runbook: "/runbooks/api-outage",
    recoveryGuidance: "Check dependency health, circuit breakers, and database pool.",
    groupKey: "api_error_rate_increase",
  },
  {
    name: "api_latency_increase",
    severity: "SEV-3",
    affectedService: "api",
    triggerCondition: "API p99 latency > 2s over 10 minutes",
    evaluationWindowMs: 10 * 60_000,
    businessImpact: "Slow customer experience, timeouts on payment initiation",
    owner: "Platform Engineering",
    runbook: "/runbooks/api-latency",
    recoveryGuidance: "Identify slow dependency via golden signals traces.",
    groupKey: "api_latency_increase",
  },
  {
    name: "settlement_outcome_unknown",
    severity: "SEV-1",
    affectedService: "payments",
    triggerCondition: "Any payment in UNKNOWN state for > 1 hour",
    evaluationWindowMs: 60 * 60_000,
    businessImpact: "Customer payment outcome uncertain; possible duplicate on retry",
    owner: "Payments Engineering",
    runbook: "/runbooks/uncertain-settlement",
    recoveryGuidance: "Reconcile against Raftline using the original idempotency key.",
    groupKey: "settlement_outcome_unknown",
  },
  {
    name: "reconciliation_backlog",
    severity: "SEV-2",
    affectedService: "payments",
    triggerCondition: "Reconciliation-required operations > 100 or oldest > 4 hours",
    evaluationWindowMs: 15 * 60_000,
    businessImpact: "Financial operations awaiting confirmation; audit gap",
    owner: "Payments Engineering",
    runbook: "/runbooks/reconciliation-backlog",
    recoveryGuidance: "Run reconciliation against Raftline; clear backlog.",
    groupKey: "reconciliation_backlog",
  },
  {
    name: "database_unavailable",
    severity: "SEV-1",
    affectedService: "database",
    triggerCondition: "Database connection acquisition failures > 0 over 2 minutes",
    evaluationWindowMs: 2 * 60_000,
    businessImpact: "All customer operations fail",
    owner: "Platform Engineering",
    runbook: "/runbooks/database-outage",
    recoveryGuidance: "Fail over to standby; verify pool connections.",
    groupKey: "database_unavailable",
  },
  {
    name: "database_pool_exhaustion",
    severity: "SEV-2",
    affectedService: "database",
    triggerCondition: "Connection pool utilization > 90% over 5 minutes",
    evaluationWindowMs: 5 * 60_000,
    businessImpact: "New queries wait or fail; payment processing degrades",
    owner: "Platform Engineering",
    runbook: "/runbooks/database-pool",
    recoveryGuidance: "Kill long-running queries; scale pool if safe.",
    groupKey: "database_pool_exhaustion",
  },
  {
    name: "raftline_nodes_unavailable",
    severity: "SEV-2",
    affectedService: "raftline",
    triggerCondition: "Any Raftline node unreachable over 5 minutes",
    evaluationWindowMs: 5 * 60_000,
    businessImpact: "Payment settlement may be delayed or uncertain",
    owner: "Platform Engineering",
    runbook: "/runbooks/raftline-failure",
    recoveryGuidance: "Check node health; heal chaos faults if active.",
    groupKey: "raftline_nodes_unavailable",
  },
  {
    name: "circuit_breaker_open",
    severity: "SEV-3",
    affectedService: "external_dependency",
    triggerCondition: "Circuit breaker open for > 10 minutes",
    evaluationWindowMs: 10 * 60_000,
    businessImpact: "Dependency calls fail fast; dependent features degraded",
    owner: "Platform Engineering",
    runbook: "/runbooks/circuit-breaker",
    recoveryGuidance: "Verify dependency health; allow half-open probes.",
    groupKey: "circuit_breaker_open",
  },
  {
    name: "queue_depth_growing",
    severity: "SEV-3",
    affectedService: "background_jobs",
    triggerCondition: "Queue depth > 500 and growing over 15 minutes",
    evaluationWindowMs: 15 * 60_000,
    businessImpact: "Background jobs delayed; webhooks and scheduled payments late",
    owner: "Platform Engineering",
    runbook: "/runbooks/queue-backlog",
    recoveryGuidance: "Add worker capacity; investigate slow dependencies.",
    groupKey: "queue_depth_growing",
  },
  {
    name: "oldest_job_age_exceeded",
    severity: "SEV-3",
    affectedService: "background_jobs",
    triggerCondition: "Oldest job age > 1 hour",
    evaluationWindowMs: 15 * 60_000,
    businessImpact: "Jobs stuck; scheduled payments may not execute on time",
    owner: "Platform Engineering",
    runbook: "/runbooks/job-stuck",
    recoveryGuidance: "Check worker health; reclaim expired leases.",
    groupKey: "oldest_job_age_exceeded",
  },
  {
    name: "dead_letter_growth",
    severity: "SEV-3",
    affectedService: "background_jobs",
    triggerCondition: "Dead-letter count increasing over 1 hour",
    evaluationWindowMs: 60 * 60_000,
    businessImpact: "Jobs permanently failed; requires manual review",
    owner: "Platform Engineering",
    runbook: "/runbooks/dead-letter",
    recoveryGuidance: "Inspect dead-lettered jobs; retry or repair manually.",
    groupKey: "dead_letter_growth",
  },
  {
    name: "provider_sustained_failures",
    severity: "SEV-2",
    affectedService: "external_provider",
    triggerCondition: "Provider error rate > 20% over 10 minutes",
    evaluationWindowMs: 10 * 60_000,
    businessImpact: "Bill payments, recharges, or transfers fail",
    owner: "Integrations Engineering",
    runbook: "/runbooks/provider-outage",
    recoveryGuidance: "Check provider status page; fail over if available.",
    groupKey: "provider_sustained_failures",
  },
  {
    name: "webhook_signature_failures",
    severity: "SEV-4",
    affectedService: "webhooks",
    triggerCondition: "Invalid webhook signatures > 10 over 10 minutes",
    evaluationWindowMs: 10 * 60_000,
    businessImpact: "Possible misconfigured provider or replay attack",
    owner: "Security Engineering",
    runbook: "/runbooks/webhook-signature",
    recoveryGuidance: "Verify provider signing keys; investigate source.",
    groupKey: "webhook_signature_failures",
  },
  {
    name: "duplicate_execution_protection_violation",
    severity: "SEV-1",
    affectedService: "payments",
    triggerCondition: "Any idempotency conflict detected",
    evaluationWindowMs: 1 * 60_000,
    businessImpact: "Possible duplicate financial operation",
    owner: "Payments Engineering",
    runbook: "/runbooks/duplicate-execution",
    recoveryGuidance: "Investigate idempotency key reuse; verify no double debit.",
    groupKey: "duplicate_execution_protection_violation",
  },
  {
    name: "authentication_failure_pattern",
    severity: "SEV-3",
    affectedService: "auth",
    triggerCondition: "Authentication failures > 50 over 10 minutes from unusual patterns",
    evaluationWindowMs: 10 * 60_000,
    businessImpact: "Possible credential stuffing; legitimate users locked out",
    owner: "Security Engineering",
    runbook: "/runbooks/auth-abuse",
    recoveryGuidance: "Review failed login sources; apply rate limits.",
    groupKey: "authentication_failure_pattern",
  },
  {
    name: "privileged_admin_action",
    severity: "SEV-4",
    affectedService: "nexus_control",
    triggerCondition: "Any SUPER_ADMIN or security-sensitive action",
    evaluationWindowMs: 1 * 60_000,
    businessImpact: "Audit visibility for privileged operations",
    owner: "Security Engineering",
    runbook: "/runbooks/admin-actions",
    recoveryGuidance: "Review audit explorer for the action details.",
    groupKey: "privileged_admin_action",
  },
];

/**
 * Record an alert event durably. Creates or updates an operationalAlert row
 * keyed by groupKey so duplicate alerts are deduplicated.
 */
export interface RecordAlertInput {
  name: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  groupKey: string;
  nodeId?: string | null;
  paymentRef?: string | null;
  suggestedSteps?: string | null;
}

export async function recordAlert(input: RecordAlertInput): Promise<void> {
  const prismaSeverity = toPrismaSeverity(input.severity);
  const existing = await prisma.operationalAlert.findFirst({
    where: { fingerprint: input.groupKey, status: { not: "RESOLVED" } },
  });
  if (existing) {
    await prisma.operationalAlert.update({
      where: { id: existing.id },
      data: {
        lastObservedAt: new Date(),
        description: input.description,
        severity: prismaSeverity,
        status: existing.status === "RESOLVED" ? "OPEN" : existing.status,
        ...(input.suggestedSteps ? { suggestedSteps: input.suggestedSteps } : {}),
      },
    });
  } else {
    await prisma.operationalAlert.create({
      data: {
        fingerprint: input.groupKey,
        title: input.title,
        description: input.description,
        severity: prismaSeverity,
        status: "OPEN",
        nodeId: input.nodeId ?? null,
        paymentRef: input.paymentRef ?? null,
        suggestedSteps: input.suggestedSteps ?? null,
      },
    });
  }
  counter("nexus_pay_alerts_raised_total", { name: input.name, severity: input.severity });
}

/**
 * Resolve an open alert by fingerprint (group key).
 */
export async function resolveAlert(groupKey: string): Promise<void> {
  await prisma.operationalAlert.updateMany({
    where: { fingerprint: groupKey, status: { not: "RESOLVED" } },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  });
}

/**
 * List alert rules for documentation / configuration display.
 */
export function listAlertRules(): AlertRule[] {
  return [...ALERT_RULES];
}
