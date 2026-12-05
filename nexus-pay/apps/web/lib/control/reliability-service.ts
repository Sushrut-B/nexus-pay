import { prisma } from "@nexus/database";
import { listCircuitBreakers } from "@/lib/resilience/circuit-breaker";
import { idempotencyMetrics } from "@/lib/resilience/idempotency";
import { metricsSnapshot } from "@/lib/resilience/metrics";

export interface QueueHealth {
  name: string;
  pending: number;
  oldestAgeMs: number | null;
}

export interface CircuitBreakerView {
  name: string;
  state: string;
  failures: number;
  totalCalls: number;
  totalRejections: number;
  totalProbes: number;
}

export interface ReliabilityView {
  generatedAt: number;
  circuitBreakers: CircuitBreakerView[];
  idempotency: ReturnType<typeof idempotencyMetrics>;
  queues: QueueHealth[];
  financial: {
    uncertainPayments: number;
    unresolvedFunding: number;
    oldestUnresolvedPaymentAgeMs: number | null;
  };
  recentMetrics: {
    name: string;
    value: number;
    labels: Record<string, string>;
  }[];
}

const FINANCIAL_METRIC_NAMES = new Set([
  "nexus_pay_idempotency_replay_total",
  "nexus_pay_idempotency_conflict_total",
  "nexus_pay_webhook_out_of_order_total",
  "nexus_pay_provider_call_aborted_total",
  "nexus_pay_shutdown_hook_aborted_total",
  "nexus_pay_shutdown_hook_failed_total",
  "nexus_pay_ledger_lock_error_total",
]);

/**
 * Reliability observability for Nexus Control. All values are live, process
 * observations (except financial backlog counts, which are durable). Nothing
 * here is fabricated: when a signal is unavailable it is reported as null or
 * zero rather than invented.
 */
export async function getReliabilityView(): Promise<ReliabilityView> {
  const [uncertainPayments, unresolvedFunding, oldestPayment, oldestExecution] = await Promise.all([
    prisma.paymentIntent.count({
      where: { status: { in: ["UNKNOWN", "RECONCILIATION_REQUIRED"] } },
    }),
    prisma.fundingOperation.count({
      where: { status: { in: ["UNKNOWN", "RECONCILIATION_REQUIRED"] } },
    }),
    prisma.paymentIntent.findFirst({
      where: { status: { in: ["UNKNOWN", "RECONCILIATION_REQUIRED"] } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.scheduledPaymentExecution.findFirst({
      where: { status: { in: ["PENDING", "RETRY_PENDING"] } },
      orderBy: { nextAttemptAt: "asc" },
      select: { nextAttemptAt: true },
    }),
  ]);

  const [webhookPending, billSyncPending] = await Promise.all([
    prisma.merchantWebhookDelivery.count({
      where: { status: { in: ["PENDING", "FAILED", "RETRY_PENDING"] } },
    }),
    prisma.billProviderSync.count({ where: { status: "PENDING" } }),
  ]);

  const queues: QueueHealth[] = [
    {
      name: "scheduled-payment-executions",
      pending: await prisma.scheduledPaymentExecution.count({
        where: { status: { in: ["PENDING", "RETRY_PENDING"] } },
      }),
      oldestAgeMs: oldestExecution?.nextAttemptAt
        ? Math.max(0, Date.now() - oldestExecution.nextAttemptAt.getTime())
        : null,
    },
    {
      name: "webhook-deliveries",
      pending: webhookPending,
      oldestAgeMs: null,
    },
    {
      name: "bill-sync-jobs",
      pending: billSyncPending,
      oldestAgeMs: null,
    },
  ];

  const snapshot = metricsSnapshot();
  const recentMetrics = snapshot.counters
    .filter((m) => FINANCIAL_METRIC_NAMES.has(m.name))
    .map((m) => ({ name: m.name, value: m.value, labels: m.labels }));

  return {
    generatedAt: Date.now(),
    circuitBreakers: listCircuitBreakers().map((b) => ({
      name: b.name,
      state: b.state,
      failures: b.failures,
      totalCalls: b.totalCalls,
      totalRejections: b.totalRejections,
      totalProbes: b.totalProbes,
    })),
    idempotency: idempotencyMetrics(),
    queues,
    financial: {
      uncertainPayments: uncertainPayments,
      unresolvedFunding: unresolvedFunding,
      oldestUnresolvedPaymentAgeMs: oldestPayment?.createdAt
        ? Math.max(0, Date.now() - oldestPayment.createdAt.getTime())
        : null,
    },
    recentMetrics,
  };
}
