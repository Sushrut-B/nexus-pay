import { CheckCircle2 } from "lucide-react";
import { ABOUT, PILLARS } from "@/lib/landing/landing-content";
import { SplitCalculator } from "@/components/landing/split-calculator";
import type { PillarItem } from "@/lib/landing/landing-content";
import { formatMoney } from "@/lib/format";

/**
 * Release 1 — sticky pillars showcase (four feature surfaces).
 *
 * Desktop: two-column grid where the left copy column is sticky (~96px top
 * offset) and the right column stacks the four cards (~24px spacing).
 * Mobile: single column, sticky disabled.
 */
export function StickyPillars() {
  return (
    <section id="features" className="bg-paper py-20 lg:py-28">
      <div className="container grid gap-12 lg:grid-cols-[5fr_7fr] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Core Capabilities
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.035em] text-navy sm:text-4xl">
            Built for how you actually spend and split.
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            Move money, manage shared expenses, and pay merchants through one connected wallet
            experience. Every payment and request comes together in a unified activity feed, giving
            you a clearer picture of your money.
          </p>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            {ABOUT.supporting}
          </p>
        </div>

        <div className="grid gap-5">
          <PillarCard pillar={PILLARS[0]!} />
          <PillarCard pillar={PILLARS[1]!} />
          <PillarCard pillar={PILLARS[2]!} />
          <PillarCard pillar={PILLARS[3]!} />
        </div>
      </div>
    </section>
  );
}

function PillarCard({ pillar }: { pillar: PillarItem }) {
  const isDark = pillar.surface === "dark";

  return (
    <article
      className={`rounded-[1.75rem] border p-7 shadow-xs lg:p-8 ${
        isDark
          ? "border-night-line bg-night-card"
          : "border-lavender bg-lavender text-ink"
      }`}
    >
      <div className="flex items-baseline gap-3">
        <span className="font-display text-sm font-semibold tracking-[-0.02em] text-primary">
          {pillar.index}
        </span>
        <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-navy lg:text-2xl">
          {pillar.title}
        </h3>
      </div>

      <p
        className={`mt-3 text-sm leading-relaxed ${isDark ? "text-ink-muted-on-dark" : "text-ink"}`}
      >
        {pillar.description}
      </p>

      <ul className={`mt-5 space-y-2.5 ${isDark ? "text-ink-muted-on-dark" : "text-ink"}`}>
        {pillar.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm">
            <CheckCircle2
              className={`mt-0.5 h-4 w-4 shrink-0 ${isDark ? "text-emerald-400" : "text-ink"}`}
              aria-hidden="true"
            />
            {feature}
          </li>
        ))}
      </ul>

      <div
        className={`mt-6 rounded-2xl border p-4 ${
          isDark ? "border-night-line bg-ink" : "border-night-line bg-ink"
        }`}
      >
        <PillarPreview pillar={pillar} />
      </div>
    </article>
  );
}

function PillarPreview({ pillar }: { pillar: PillarItem }) {
  if (pillar.id === "wallet") {
    const transaction = pillar.preview.kind === "transaction" ? pillar.preview.transaction : null;
    if (!transaction) return null;
    return (
      <div className="space-y-3 text-ink-on-dark">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">{transaction.counterparty}</span>
          <span className="font-display font-semibold tabular-nums">
            {formatMoney(transaction.amountMinor, transaction.currency)}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted-on-dark">
          <span>Status</span>
          <span className="font-medium text-ink-on-dark">{transaction.status.replace("_", " ")}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted-on-dark">
          <span>Reference</span>
          <span className="font-mono">{transaction.reference}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted-on-dark">
          <span>Updated</span>
          <span>{transaction.timestamp}</span>
        </div>
      </div>
    );
  }

  if (pillar.id === "splits") {
    const expense = pillar.preview.kind === "split" ? pillar.preview.expense : null;
    if (!expense) return null;
    return (
      <SplitCalculator
        label={expense.label}
        totalMinor={expense.totalMinor}
        currency={expense.currency}
      />
    );
  }

  if (pillar.id === "merchant") {
    const payment = pillar.preview.kind === "merchant" ? pillar.preview.payment : null;
    if (!payment) return null;
    return (
      <div className="space-y-3 text-ink-on-dark">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">{payment.merchant}</span>
          <span className="font-display font-semibold tabular-nums">
            {formatMoney(payment.amountMinor, payment.currency)}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted-on-dark">
          <span>Status</span>
          <span className="font-medium text-ink-on-dark">{payment.status.replace("_", " ")}</span>
        </div>
        <p className="text-xs text-ink-muted-on-dark">QR + checkout simulation — no real money movement.</p>
      </div>
    );
  }

  const budget = pillar.preview.kind === "budget" ? pillar.preview.budget : null;
  if (!budget) return null;
  const utilization = budget.budgetMinor > 0 ? Math.min(100, (budget.spentMinor / budget.budgetMinor) * 100) : 0;

  return (
    <div className="space-y-3 text-ink-on-dark">
      <div className="flex items-baseline justify-between">
        <span className="font-display text-2xl font-semibold tabular-nums">
          {formatMoney(budget.spentMinor, budget.currency)}
        </span>
        <span className="text-xs text-ink-muted-on-dark">of {formatMoney(budget.budgetMinor, budget.currency)} budget</span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-[rgba(10,11,14,0.12)]"
        role="progressbar"
        aria-valuenow={Math.round(utilization)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Budget utilization"
      >
        <div className="h-2 rounded-full bg-ink" style={{ width: `${utilization}%` }} />
      </div>
      <p className="text-xs text-ink-muted-on-dark">{Math.round(utilization)}% utilized this cycle.</p>
    </div>
  );
}
