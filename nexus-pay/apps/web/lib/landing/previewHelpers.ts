/**
 * Release 2 — pure helpers for the interactive AI-assisted finance previews.
 *
 * All calculations are deterministic, pure functions operating on integer
 * minor units (paise for INR). No floating-point money arithmetic, no hidden
 * global state, no network access — the landing page previews stay fully
 * deterministic and offline-capable.
 */

/** Deterministic equal split with remainder distribution (integer paise). */
export function calculateEqualSplit(totalMinor: number, participantCount: number): number[] {
  const count = Math.max(1, Math.floor(participantCount));
  const base = Math.floor(totalMinor / count);
  const remainder = totalMinor - base * count;
  const shares: number[] = [];
  for (let index = 0; index < count; index += 1) {
    shares.push(base + (index < remainder ? 1 : 0));
  }
  return shares;
}

export type CustomSplitValidation =
  | { ok: true; allocations: number[]; totalAllocated: number; unallocatedMinor: number }
  | { ok: false; reason: "EMPTY" | "NON_POSITIVE" | "EXCEEDS_TOTAL"; totalMinor: number };

/**
 * Validates custom participant allocations for a group expense.
 *
 * Rules:
 * - At least one allocation is required.
 * - Shares must not be negative.
 * - Allocations must not exceed the group total.
 *
 * Returns the validated allocations plus any remaining unallocated amount.
 */
export function calculateCustomSplit(totalMinor: number, allocations: number[]): CustomSplitValidation {
  if (allocations.length === 0) {
    return { ok: false, reason: "EMPTY", totalMinor };
  }
  const hasInvalidShare = allocations.some((amount) => !Number.isFinite(amount) || amount < 0);
  if (hasInvalidShare) {
    return { ok: false, reason: "NON_POSITIVE", totalMinor };
  }
  const totalAllocated = allocations.reduce((sum, amount) => sum + amount, 0);
  if (totalAllocated > totalMinor) {
    return { ok: false, reason: "EXCEEDS_TOTAL", totalMinor };
  }
  return { ok: true, allocations, totalAllocated, unallocatedMinor: totalMinor - totalAllocated };
}

/** Budget utilization percentage (one decimal precision), capped at 100. */
export function calculateBudgetUtilization(budgetMinor: number, spentMinor: number): number {
  if (budgetMinor <= 0) return 0;
  const raw = Math.min(100, (spentMinor / budgetMinor) * 100);
  return Math.round(raw * 10) / 10;
}

/** Remaining budget = monthly budget minus spent (paise). */
export function calculateRemainingBudget(budgetMinor: number, spentMinor: number): number {
  return budgetMinor - spentMinor;
}

export interface CategorySpendingEntry {
  category: string;
  amountMinor: number;
}

export interface CategoryAggregation {
  categories: CategorySpendingEntry[];
  totalMinor: number;
}

/** Aggregates per-category spending into a reconciled total. */
export function aggregateCategorySpending(entries: CategorySpendingEntry[]): CategoryAggregation {
  const categories = entries.map((entry) => ({
    category: entry.category,
    amountMinor: entry.amountMinor,
  }));
  const totalMinor = categories.reduce((sum, entry) => sum + entry.amountMinor, 0);
  return { categories, totalMinor };
}

export type SubscriptionCadence = "DAILY" | "WEEKLY" | "MONTHLY";

export interface RecurringSubscriptionInput {
  name: string;
  amountMinor: number;
  cadence: SubscriptionCadence;
}

export interface RecurringSubscription extends RecurringSubscriptionInput {
  detected: boolean;
}

/** Detects recurring subscriptions from the sample subscription patterns. */
export function detectRecurringPatterns(
  subscriptions: Array<{ name: string; amountMinor: number; cadence: string }>,
): Array<{ name: string; amountMinor: number; cadence: string; detected: boolean }> {
  return subscriptions
    .filter((subscription) => subscription.cadence === "MONTHLY")
    .map((subscription) => ({ ...subscription, detected: true }));
}

export type RiskScenarioId = "NORMAL" | "UNUSUAL" | "DUPLICATE";

export interface RiskScenario {
  id: RiskScenarioId;
  transactionId: string;
  amountMinor: number;
  currency: string;
  merchant: string;
  status: "COMPLETED" | "NEEDS_REVIEW" | "FLAGGED";
  riskIndicator: string | null;
  explanation: string;
  recommendedAction: string;
}

/** Returns the plain-language, advisory explanation for a risk scenario. */
export function getScenarioExplanation(scenario: { explanation: string }): string {
  return scenario.explanation;
}

/** Ordered AI tab identifiers for the landing preview showcase. */
export const AI_TAB_IDS = ["SMART_SPLIT", "SPEND_BUDGET", "ANOMALY_DISPUTE"] as const;

export type AiTabId = (typeof AI_TAB_IDS)[number];

/** Maps an AI tab id to its advisory intent. */
export function getAiTabId(tab: string): AiTabId | null {
  const match = AI_TAB_IDS.find((candidate) => candidate === tab);
  return match ?? null;
}

/**
 * Release 3 — pure newsletter validation for the client-side preview.
 *
 * Deterministic, dependency-free validation. No network access, no hidden
 * state — the footer newsletter stays a local, offline-capable preview.
 */

export type NewsletterStatus = "idle" | "required" | "invalid" | "success";

// Reasonable subset of the HTML email production requirement; keeps the
// preview predictable without reaching for a validation dependency.
const NEWSLETTER_EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/;

/**
 * Validates a newsletter email address locally.
 *
 * Returns "required" when empty, "invalid" when malformed, and "success"
 * when the address passes the pattern check. The success state is advisory
 * only — no address is stored or transmitted.
 */
export function validateNewsletterEmail(value: string): NewsletterStatus {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "required";
  if (!NEWSLETTER_EMAIL_PATTERN.test(trimmed)) return "invalid";
  return "success";
}

export const NEWSLETTER_STATUS_MESSAGE: Record<NewsletterStatus, string> = {
  required: "Required field",
  invalid: "Invalid email",
  success: "Subscribed in preview mode",
  idle: "",
};
