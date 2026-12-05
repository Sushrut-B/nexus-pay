/**
 * Service-Level Indicators (SLIs) and Service-Level Objectives (SLOs).
 *
 * SLIs are measurable indicators of service quality. SLOs are targets for
 * those indicators. This module defines the SLIs for important user journeys
 * and computes error budgets from measured performance.
 *
 * Targets listed here are PROPOSED objectives based on the deployment
 * architecture. They are NOT claims of achieved performance until sufficient
 * telemetry has been collected and measured. Measured values come from the
 * resilience metrics registry and durable operation records.
 */

import { metricsSnapshot } from "@/lib/resilience/metrics";

/* ------------------------------------------------------------------ */
/* SLI definitions                                                    */
/* ------------------------------------------------------------------ */

export type SLIName =
  | "login_success_rate"
  | "wallet_balance_retrieval_availability"
  | "payment_initiation_availability"
  | "payment_confirmation_latency_p99"
  | "transaction_history_availability"
  | "merchant_checkout_availability"
  | "webhook_processing_success_rate"
  | "background_job_completion_rate";

export interface SLIDefinition {
  name: SLIName;
  description: string;
  eligibleEvents: string; // how eligibility is determined
  successDefinition: string;
  exclusionCriteria: string;
  measurementWindow: string;
  target: number; // 0..1
  unit: "ratio" | "percent" | "ms";
}

/**
 * Proposed SLI definitions. Targets are proposed, not measured.
 */
export const SLO_DEFINITIONS: Record<SLIName, SLIDefinition> = {
  login_success_rate: {
    name: "login_success_rate",
    description: "Percentage of login attempts that succeed.",
    eligibleEvents: "All login attempts",
    successDefinition: "HTTP 200 with a valid session",
    exclusionCriteria: "None",
    measurementWindow: "Rolling 30 days",
    target: 0.999,
    unit: "ratio",
  },
  wallet_balance_retrieval_availability: {
    name: "wallet_balance_retrieval_availability",
    description: "Percentage of wallet balance retrievals that return a result (including RAFTLINE_UNAVAILABLE as an error).",
    eligibleEvents: "All wallet balance read requests",
    successDefinition: "HTTP 200 with balance data",
    exclusionCriteria: "Planned maintenance windows",
    measurementWindow: "Rolling 30 days",
    target: 0.995,
    unit: "ratio",
  },
  payment_initiation_availability: {
    name: "payment_initiation_availability",
    description: "Percentage of payment initiation requests that are accepted or rejected definitively (not left UNKNOWN).",
    eligibleEvents: "All payment send requests",
    successDefinition: "HTTP 200 or definitive 4xx/5xx response",
    exclusionCriteria: "Client-side validation errors",
    measurementWindow: "Rolling 30 days",
    target: 0.995,
    unit: "ratio",
  },
  payment_confirmation_latency_p99: {
    name: "payment_confirmation_latency_p99",
    description: "p99 latency from payment send to confirmed settlement or rejection.",
    eligibleEvents: "All payments that reach a terminal state",
    successDefinition: "Settled or rejected within the SLO latency threshold",
    exclusionCriteria: "Raftline leader election periods",
    measurementWindow: "Rolling 30 days",
    target: 5000, // ms
    unit: "ms",
  },
  transaction_history_availability: {
    name: "transaction_history_availability",
    description: "Percentage of transaction history requests that succeed.",
    eligibleEvents: "All transaction history read requests",
    successDefinition: "HTTP 200 with history data",
    exclusionCriteria: "None",
    measurementWindow: "Rolling 30 days",
    target: 0.999,
    unit: "ratio",
  },
  merchant_checkout_availability: {
    name: "merchant_checkout_availability",
    description: "Percentage of merchant checkout payment requests that reach a definitive outcome.",
    eligibleEvents: "All merchant checkout payment requests",
    successDefinition: "HTTP 200 or definitive rejection",
    exclusionCriteria: "Planned maintenance",
    measurementWindow: "Rolling 30 days",
    target: 0.995,
    unit: "ratio",
  },
  webhook_processing_success_rate: {
    name: "webhook_processing_success_rate",
    description: "Percentage of provider webhooks processed successfully (not dead-lettered).",
    eligibleEvents: "All inbound provider webhooks",
    successDefinition: "Processed without dead-lettering",
    exclusionCriteria: "Invalid signatures (client errors)",
    measurementWindow: "Rolling 30 days",
    target: 0.99,
    unit: "ratio",
  },
  background_job_completion_rate: {
    name: "background_job_completion_rate",
    description: "Percentage of background jobs that complete without exhausting retries.",
    eligibleEvents: "All background jobs",
    successDefinition: "Job reaches terminal success state",
    exclusionCriteria: "Jobs cancelled by operator",
    measurementWindow: "Rolling 30 days",
    target: 0.99,
    unit: "ratio",
  },
};

/* ------------------------------------------------------------------ */
/* Error budget computation                                           */
/* ------------------------------------------------------------------ */

export interface ErrorBudget {
  name: SLIName;
  target: number;
  measured: number | null;
  budgetRemaining: number | null; // 0..1, null when not measurable
  budgetConsumedPercent: number | null;
  status: "within_budget" | "burning" | "exhausted" | "not_measured";
}

/**
 * Compute error budgets from measured SLI values. `measured` is the
 * observed success ratio (0..1) or latency compliance ratio.
 */
export function computeErrorBudget(
  name: SLIName,
  measured: number | null,
): ErrorBudget {
  const def = SLO_DEFINITIONS[name];
  const target = def.target;

  if (measured === null) {
    return {
      name,
      target,
      measured: null,
      budgetRemaining: null,
      budgetConsumedPercent: null,
      status: "not_measured",
    };
  }

  // For ratio-based SLIs, error budget = 1 - (measured / target) scaled.
  // If measured >= target, budget remaining is 100%.
  let budgetRemaining: number;
  let consumedPercent: number;
  if (def.unit === "ms") {
    // Latency SLI: measured is p99 latency in ms; success = under target.
    const compliance = measured <= target ? 1 : Math.max(0, target / measured);
    budgetRemaining = compliance;
    consumedPercent = (1 - compliance) * 100;
  } else {
    budgetRemaining = measured >= target ? 1 : Math.max(0, measured / target);
    consumedPercent = (1 - budgetRemaining) * 100;
  }

  let status: ErrorBudget["status"];
  if (consumedPercent >= 100) status = "exhausted";
  else if (consumedPercent >= 80) status = "burning";
  else status = "within_budget";

  return {
    name,
    target,
    measured,
    budgetRemaining,
    budgetConsumedPercent: Math.round(consumedPercent * 100) / 100,
    status,
  };
}

/* ------------------------------------------------------------------ */
/* SLO snapshot                                                       */
/* ------------------------------------------------------------------ */

export interface SLOSnapshot {
  generatedAt: number;
  objectives: Array<{
    name: SLIName;
    description: string;
    target: number;
    unit: string;
    targetType: "proposed" | "measured";
  }>;
  errorBudgets: ErrorBudget[];
}

/**
 * Build a snapshot of all SLO objectives with proposed targets. Measured
 * values must be supplied by the caller from actual telemetry.
 */
export function buildSLOSnapshot(
  measuredValues: Partial<Record<SLIName, number>> = {},
): SLOSnapshot {
  return {
    generatedAt: Date.now(),
    objectives: Object.values(SLO_DEFINITIONS).map((def) => ({
      name: def.name,
      description: def.description,
      target: def.target,
      unit: def.unit,
      targetType: "proposed",
    })),
    errorBudgets: Object.values(SLO_DEFINITIONS).map((def) =>
      computeErrorBudget(def.name, measuredValues[def.name] ?? null),
    ),
  };
}

/**
 * Determine whether a burn-rate alert should fire for an SLO.
 * Triggers when budget consumed >= 80% (burning) or >= 100% (exhausted).
 */
export function sloBurnRateAlert(budget: ErrorBudget): {
  shouldAlert: boolean;
  severity: "SEV-2" | "SEV-3" | null;
  message: string;
} {
  if (budget.status === "exhausted") {
    return {
      shouldAlert: true,
      severity: "SEV-2",
      message: `SLO budget exhausted for ${budget.name}: ${Math.round((budget.budgetConsumedPercent ?? 0))}% consumed against target ${budget.target}.`,
    };
  }
  if (budget.status === "burning") {
    return {
      shouldAlert: true,
      severity: "SEV-3",
      message: `SLO budget burning for ${budget.name}: ${Math.round((budget.budgetConsumedPercent ?? 0))}% consumed against target ${budget.target}.`,
    };
  }
  return { shouldAlert: false, severity: null, message: "" };
}
