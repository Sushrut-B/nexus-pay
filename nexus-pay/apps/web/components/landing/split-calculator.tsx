"use client";

import { useState } from "react";
import { computeEqualSplit } from "@/lib/landing/landing-content";
import { formatMoney } from "@/lib/format";

/**
 * Release 1 — interactive group split calculator for the Social Splits pillar.
 *
 * Pure preview interaction: choose the participant count and how many
 * participants have paid; per-person shares and the remaining balance are
 * computed with integer minor-unit arithmetic.
 */
export function SplitCalculator({
  label,
  totalMinor,
  currency,
}: {
  label: string;
  totalMinor: number;
  currency: string;
}) {
  const [participants, setParticipants] = useState(4);
  const [paidCount, setPaidCount] = useState(2);

  const shares = computeEqualSplit(totalMinor, participants);
  const perPerson = shares.length > 0 ? shares[0]! : totalMinor;
  const effectivePaid = Math.min(paidCount, shares.length);
  const paidAmount = shares.slice(0, effectivePaid).reduce((sum, value) => sum + value, 0);
  const remaining = totalMinor - paidAmount;

  return (
    <div className="rounded-2xl border border-night-line bg-ink p-4 text-ink-on-dark">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-ink-muted-on-dark">
        {label}
      </p>
      <p className="mt-2 font-display text-2xl font-semibold tracking-[-0.03em] text-ink-on-dark tabular-nums">
        {formatMoney(totalMinor, currency)}
      </p>
      <p className="mt-1 text-xs text-ink-muted-on-dark">
        Across {participants} participants · {formatMoney(perPerson, currency)} per person
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {[2, 3, 4, 5, 6].map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => {
              setParticipants(count);
              setPaidCount((current) => Math.min(current, count));
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              participants === count
                ? "border-lavender bg-lavender text-ink"
                : "border-night-line text-ink-muted-on-dark hover:bg-night-card"
            }`}
            aria-pressed={participants === count}
          >
            {count} people
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {Array.from({ length: Math.max(1, paidCount) }, (_, index) => index + 1).map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => setPaidCount(count)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              paidCount === count
                ? "border-lavender bg-lavender text-ink"
                : "border-night-line text-ink-muted-on-dark hover:bg-night-card"
            }`}
            aria-pressed={paidCount === count}
          >
            {count} paid
          </button>
        ))}
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-night-line pt-4 text-center">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted-on-dark">
            Per person
          </dt>
          <dd className="mt-1 font-display text-lg font-semibold text-ink-on-dark tabular-nums">
            {formatMoney(perPerson, currency)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted-on-dark">
            Paid
          </dt>
          <dd className="mt-1 font-display text-lg font-semibold text-ink-on-dark tabular-nums">
            {formatMoney(paidAmount, currency)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted-on-dark">
            Remaining
          </dt>
          <dd className="mt-1 font-display text-lg font-semibold text-ink-on-dark tabular-nums">
            {formatMoney(remaining, currency)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
