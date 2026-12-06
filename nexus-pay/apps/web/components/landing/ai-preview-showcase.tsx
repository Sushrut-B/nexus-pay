"use client";

import { useCallback, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  AI_PREVIEW,
  AI_PREVIEW_DATA,
} from "@/lib/landing/landingRelease2";
import {
  calculateBudgetUtilization,
  calculateCustomSplit,
  calculateEqualSplit,
  calculateRemainingBudget,
  detectRecurringPatterns,
  getScenarioExplanation,
  type AiTabId,
} from "@/lib/landing/previewHelpers";
import { formatMoney } from "@/lib/format";

/**
 * Release 2 — Section C: Interactive AI & Smart Finance Preview.
 *
 * Accessible tab system (role="tablist", role="tab", role="tabpanel") with
 * keyboard navigation (Left/Right/Home/End, Enter/Space). All previews use
 * deterministic sample data computed with pure integer-paise helpers.
 */
export function AiPreviewShowcase() {
  const [activeTabId, setActiveTabId] = useState<AiTabId>("SMART_SPLIT");
  const [riskScenarioId, setRiskScenarioId] = useState("NORMAL");

  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          setActiveTabId(prevTab(AI_PREVIEW.tabs, activeTabId));
          break;
        case "ArrowRight":
          event.preventDefault();
          setActiveTabId(nextTab(AI_PREVIEW.tabs, activeTabId));
          break;
        case "Home":
          event.preventDefault();
          setActiveTabId(AI_PREVIEW.tabs[0]!.id);
          break;
        case "End":
          event.preventDefault();
          setActiveTabId(AI_PREVIEW.tabs[AI_PREVIEW.tabs.length - 1]!.id);
          break;
        default:
          break;
      }
    },
    [activeTabId],
  );

  return (
    <section id="ai-preview" className="bg-paper-subtle border-y border-border py-20 lg:py-28">
      <div className="container">
        <div className="max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-primary mb-10">
            <span className="h-3 w-3 rounded-full bg-primary" />
            {AI_PREVIEW.eyebrow}
          </div>
          <h2 className="font-display text-3xl font-semibold tracking-[-0.035em] text-navy mb-3 sm:text-4xl">
            {AI_PREVIEW.headline}
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground mb-10 max-w-2xl">
            {AI_PREVIEW.disclosure}
          </p>

          <div role="tablist" aria-label="AI-assisted previews" className="flex gap-1 border-b border-border mb-10">
            {AI_PREVIEW.tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  id={`ai-tab-${tab.id}`}
                  aria-controls={`ai-panel-${tab.id}`}
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  onKeyDown={handleTabKeyDown}
                  className={`-mb-px border-b-2 px-5 py-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "border-lavender bg-lavender text-ink"
                      : "border-transparent text-muted-foreground hover:bg-night-card"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {AI_PREVIEW.tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                role="tabpanel"
                id={`ai-panel-${tab.id}`}
                aria-labelledby={`ai-tab-${tab.id}`}
                hidden={!isActive}
                className={`space-y-8 ${
                  isActive ? "" : "absolute w-1 h-1 overflow-hidden border-0 p-0"
                }`}
              >
                {tab.id === "SMART_SPLIT" ? (
                  <SmartSplitPanel />
                ) : tab.id === "SPEND_BUDGET" ? (
                  <SpendBudgetPanel />
                ) : (
                  <AnomalyPanel riskScenarioId={riskScenarioId} setRiskScenarioId={setRiskScenarioId} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── Tab 01: Smart Split & Categorizer ── */

function SmartSplitPanel() {
  const scenario = AI_PREVIEW_DATA.split;
  const [splitMode, setSplitMode] = useState<"EQUAL" | "CUSTOM">("EQUAL");
  const [customAllocations, setCustomAllocations] = useState<number[]>(
    calculateEqualSplit(scenario.totalMinor, scenario.participants.length),
  );

  interface SplitResult {
    mode: "EQUAL" | "CUSTOM";
    shares: number[];
    totalAllocated: number;
    unallocatedMinor: number;
    valid: boolean;
    reason?: "EMPTY" | "NON_POSITIVE" | "EXCEEDS_TOTAL";
  }

  const split = useMemo<SplitResult>(() => {
    if (splitMode === "EQUAL") {
      const shares = calculateEqualSplit(scenario.totalMinor, scenario.participants.length);
      return {
        mode: "EQUAL",
        shares,
        totalAllocated: scenario.totalMinor,
        unallocatedMinor: 0,
        valid: true,
      };
    }
    const validation = calculateCustomSplit(scenario.totalMinor, customAllocations);
    if (!validation.ok) {
      return {
        mode: "CUSTOM",
        shares: [],
        totalAllocated: 0,
        unallocatedMinor: scenario.totalMinor,
        valid: false,
        reason: validation.reason,
      };
    }
    return {
      mode: "CUSTOM",
      shares: validation.allocations,
      totalAllocated: validation.totalAllocated,
      unallocatedMinor: validation.unallocatedMinor,
      valid: true,
    };
  }, [scenario, splitMode, customAllocations]);

  const onCustomChange = (index: number, value: string) => {
    const next = [...customAllocations];
    const parsed = value === "" ? 0 : Number(value);
    next[index] = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setCustomAllocations(next);
  };

  return (
    <article className="rounded-[1.75rem] border border-border bg-card p-6 lg:p-8 shadow-xs">
      <div className="mb-6">
        <div className="flex items-baseline justify-between mb-3">
          <span className="font-medium text-navy">{scenario.label}</span>
          <span className="font-display font-semibold tabular-nums text-navy">
            {formatMoney(scenario.totalMinor, scenario.currency)}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {scenario.participants.length} participants ·{" "}
          <span className="font-semibold tabular-nums text-navy">
            {formatMoney(
              split.valid
                ? split.totalAllocated
                : scenario.totalMinor,
              scenario.currency,
            )}
          </span>
        </p>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => setSplitMode("EQUAL")}
            className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              splitMode === "EQUAL"
                ? "border-lavender bg-lavender text-ink"
                : "border-border text-muted-foreground hover:bg-night-card"
            }`}
            aria-pressed={splitMode === "EQUAL"}
          >
            Equal split
          </button>
          <button
            type="button"
            onClick={() => setSplitMode("CUSTOM")}
            className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              splitMode === "CUSTOM"
                ? "border-lavender bg-lavender text-ink"
                : "border-border text-muted-foreground hover:bg-night-card"
            }`}
            aria-pressed={splitMode === "CUSTOM"}
          >
            Custom split
          </button>
        </div>

        {splitMode === "CUSTOM" ? (
          <div className="mt-4 grid gap-3">
            {scenario.participants.map((participant, index) => (
              <div key={participant.name} className="flex items-center gap-3">
                <span className="min-w-[80px] text-sm text-muted-foreground">
                  {participant.name}
                </span>
                <input
                  type="text"
                  value={String(customAllocations[index] ?? 0)}
                  onChange={(event) => onCustomChange(index, event.currentTarget.value)}
                  className="flex-1 rounded-lg border border-border px-3 py-2 text-sm text-navy focus:border-lavender focus:ring-1 focus:ring-lavender"
                  aria-label={`Share for ${participant.name}`}
                />
                <span className="w-16 text-right text-sm tabular-nums text-muted-foreground">
                  {formatMoney(customAllocations[index] ?? 0, scenario.currency)}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5 text-sm text-navy">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Individual share
            </dt>
            <dd className="font-display font-semibold tabular-nums">
              {formatMoney(split.valid ? split.shares[0] ?? 0 : 0, scenario.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Remaining unallocated
            </dt>
            <dd className="font-display font-semibold tabular-nums">
              {formatMoney(
                split.valid ? split.unallocatedMinor : 0,
                scenario.currency,
              )}
            </dd>
          </div>
        </dl>

        {!split.valid ? (
          <p className="mt-3 text-xs text-destructive">
            {split.reason === "EXCEEDS_TOTAL"
              ? "Custom allocations exceed the bill total."
              : split.reason === "NON_POSITIVE"
              ? "Shares cannot be negative."
              : "Add at least one participant share."}
          </p>
        ) : null}

        <div className="mt-6 rounded-xl border border-border bg-night-card p-4 text-white">
          <div className="flex items-baseline justify-between">
            <span className="font-medium">Suggested category (advisory)</span>
            <span className="font-semibold">{scenario.categorySuggestion}</span>
          </div>
          <p className="mt-2 text-sm text-white/80">
            Category options: {scenario.categoryOptions.join(", ")}. This AI suggestion is advisory
            only — it does not change your split calculation.
          </p>
        </div>
      </div>
    </article>
  );
}

/* ── Tab 02: Spend & Budget Pulse ── */

function SpendBudgetPanel() {
  const scenario = AI_PREVIEW_DATA.budget;
  const utilization = calculateBudgetUtilization(scenario.monthlyBudgetMinor, scenario.totalSpentMinor);
  const remaining = calculateRemainingBudget(scenario.monthlyBudgetMinor, scenario.totalSpentMinor);
  const recurring = detectRecurringPatterns(scenario.recurringSubscriptions);

  return (
    <article className="rounded-[1.75rem] border border-border bg-card p-6 lg:p-8 shadow-xs">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <BudgetStat label="Monthly budget" value={scenario.monthlyBudgetMinor} />
          <BudgetStat label="Spent this month" value={scenario.totalSpentMinor} />
          <BudgetStat label="Remaining" value={remaining} />
        </div>

        <div className="rounded-xl border border-border p-4">
          <div className="flex items-baseline justify-between mb-3">
            <span className="font-medium text-navy">Budget utilization</span>
            <span className="font-display font-semibold tabular-nums text-navy">
              {utilization}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full border border-border">
            <div
              className="h-full rounded-full bg-primary"
              role="progressbar"
              aria-valuenow={Math.round(utilization)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Budget utilization"
              style={{ width: `${Math.min(100, utilization)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Remaining capacity:{ " " }
            <span className="font-semibold tabular-nums text-navy">
              {formatMoney(remaining, scenario.currency)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-border p-4">
          <h3 className="font-display text-sm font-semibold tracking-[-0.02em] text-navy mb-4">
            Category breakdown
          </h3>
          <ul className="space-y-3">
            {scenario.categories.map((category) => {
              const share =
                scenario.totalSpentMinor > 0
                  ? Math.round((category.amountMinor / scenario.totalSpentMinor) * 100)
                  : 0;
              return (
                <li key={category.category} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{category.category}</span>
                  <div className="flex items-end gap-1">
                    <span className="font-medium tabular-nums text-navy">
                      {formatMoney(category.amountMinor, scenario.currency)}
                    </span>
                    <span className="text-xs text-muted-foreground">{share}%</span>
                  </div>
                </li>
              );
            })}
            <li className="mt-3 border-t border-border pt-3 flex items-baseline justify-between text-sm font-semibold tabular-nums text-navy">
              <span>Total</span>
              <span>{formatMoney(scenario.totalSpentMinor, scenario.currency)}</span>
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-border bg-night-card p-4 text-white">
          <h3 className="font-display text-sm font-semibold tracking-[-0.02em] mb-3">
            Recurring patterns detected (illustrative)
          </h3>
          <ul className="space-y-2">
            {recurring.map((item) => (
              <li key={item.name} className="flex items-center justify-between text-sm">
                <span>{item.name}</span>
                <span className="tabular-nums">
                  {formatMoney(item.amountMinor, scenario.currency)}/{item.cadence}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-white/80">
            {scenario.summary}
          </p>
        </div>
      </div>
    </article>
  );
}

function BudgetStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </span>
      <span className="font-display font-semibold tabular-nums text-navy">
        {formatMoney(value, "INR")}
      </span>
    </div>
  );
}

/* ── Tab 03: Anomaly & Dispute Helper ── */

function AnomalyPanel({
  riskScenarioId,
  setRiskScenarioId,
}: {
  riskScenarioId: string;
  setRiskScenarioId: (id: string) => void;
}) {
  const scenario = AI_PREVIEW_DATA.riskScenarios.find((s) => s.id === riskScenarioId)!;
  const explanation = getScenarioExplanation(scenario);

  return (
    <article className="rounded-[1.75rem] border border-border bg-card p-6 lg:p-8 shadow-xs">
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {AI_PREVIEW_DATA.riskScenarios.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setRiskScenarioId(option.id)}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                option.id === riskScenarioId
                  ? "border-lavender bg-lavender text-ink"
                  : "border-border text-muted-foreground hover:bg-night-card"
              }`}
              aria-pressed={option.id === riskScenarioId}
            >
              {option.title}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 items-start">
          <div className="flex-1 min-w-[200px] rounded-xl border border-border bg-night-card p-4 text-white">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs font-medium text-white/70">Amount</span>
              <span className="font-display font-semibold tabular-nums">
                {formatMoney(scenario.amountMinor, scenario.currency)}
              </span>
            </div>
            <div className="flex items-baseline justify-between mb-2 text-xs text-white/70">
              <span>Merchant</span>
              <span className="font-medium">{scenario.merchant}</span>
            </div>
            <div className="flex items-baseline justify-between text-xs text-white/70">
              <span>Transaction ID</span>
              <span className="font-mono">{scenario.transactionId}</span>
            </div>
          </div>
          <div className="flex-1 rounded-xl border border-border bg-night-card p-4 text-white">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs font-medium text-white/70">Status</span>
              <span className="font-medium">
                {scenario.status.replace("_", " ")}
              </span>
            </div>
            {scenario.riskIndicator ? (
              <div className="mt-3 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium border-current text-current">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {scenario.riskIndicator}
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-border p-4">
          <h3 className="font-display text-sm font-semibold tracking-[-0.02em] text-navy mb-3">
            Plain-language explanation
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{explanation}</p>
        </div>

        <button
          type="button"
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-night-card px-4 text-sm font-medium text-ink-on-dark transition-colors hover:bg-night/50"
          onClick={() => {
            // Illustrative only — no dispute is initiated and no backend state mutates.
          }}
        >
          Review Transaction
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <p className="text-[10px] text-muted-foreground italic">
          This is an advisory preview only. Nexus Pay never automatically rejects
          transactions or modifies authorization decisions based on AI output.
        </p>
      </div>
    </article>
  );
}

function prevTab(tabs: readonly { id: AiTabId }[], current: AiTabId): AiTabId {
  const index = tabs.findIndex((tab) => tab.id === current);
  return tabs[index <= 0 ? tabs.length - 1 : index - 1]!.id;
}

function nextTab(tabs: readonly { id: AiTabId }[], current: AiTabId): AiTabId {
  const index = tabs.findIndex((tab) => tab.id === current);
  return tabs[index >= tabs.length - 1 ? 0 : index + 1]!.id;
}
