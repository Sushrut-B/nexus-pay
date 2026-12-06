import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatMoney } from "@/lib/format";
import {
  GroupContextSnapshot,
  LimitSnapshot,
  TRUST_CARDS,
  TrustCardTransaction,
  WHY_NEXUS,
} from "@/lib/landing/landingRelease2";

/**
 * Release 2 — Section A: Why Nexus Pay (trust architecture).
 *
 * Left: editorial narrative + CTA.
 * Right: three dark trust cards (#12141A) demonstrating settlement states,
 * shared context, and transparent limits.
 * Cards use tabular numerals, text-based status communication (not color
 * alone), and clearly simulated sample data.
 */
export function WhyNexusSection() {
  return (
    <section id="why-nexus-pay" className="bg-paper py-20 lg:py-28">
      <div className="container grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:items-start lg:gap-16">
        <div className="lg:sticky lg:top-24">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {WHY_NEXUS.eyebrow}
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.035em] text-navy sm:text-4xl">
            {WHY_NEXUS.headline}
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            {WHY_NEXUS.supporting}
          </p>
          <Link
            href={WHY_NEXUS.cta.href}
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-navy px-6 text-sm font-semibold text-ink-on-dark transition-colors hover:bg-navy/90"
          >
            {WHY_NEXUS.cta.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-5 lg:gap-7">
          {TRUST_CARDS.map((card) => (
            <TrustCard key={card.id} card={card} />
          ))}
        </div>
      </div>
    </section>
  );
}

function TrustCard({ card }: { card: (typeof TRUST_CARDS)[number] }) {
  return (
    <article className="rounded-[1.75rem] border border-night-line bg-night-card p-7 shadow-xs">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-sm font-semibold tracking-[-0.02em] text-lavender">
          {card.index}
        </span>
        <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-ink-on-dark lg:text-2xl">
          {card.title}
        </h3>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-ink-muted-on-dark">
        {card.description}
      </p>

      <div className="mt-6 rounded-2xl border border-night-line bg-ink p-4 text-ink-on-dark">
        <TrustCardPreview card={card} />
      </div>

      {card.cta ? (
        <Link
          href={card.cta.href}
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-night-line bg-night-card px-4 py-2 text-xs font-medium text-ink-on-dark transition-colors hover:bg-night/50"
        >
          {card.cta.label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </article>
  );
}

function TrustCardPreview({ card }: { card: (typeof TRUST_CARDS)[number] }) {
  if (card.preview.kind === "transaction") {
    const txn = card.preview.transaction;
    return (
      <TransactionReceipt transaction={txn} />
    );
  }

  if (card.preview.kind === "sharedContext") {
    const group = card.preview.group;
    return (
      <GroupContextPreview group={group} />
    );
  }

  const limits = card.preview.limits;
  const remaining = limits.availableMinor - limits.usedMinor;
  return (
    <LimitsPreview limits={limits} remaining={remaining} />
  );
}

function TransactionReceipt({ transaction }: { transaction: TrustCardTransaction }) {
  const statusLabel =
    transaction.status === "PROCESSING"
      ? "Processing"
      : transaction.status === "COMPLETED"
      ? "Completed"
      : "Refund Initiated";

  return (
    <div className="space-y-3.5">
      <div className="flex items-baseline justify-between">
        <span className="font-medium text-ink-on-dark">{transaction.recipient}</span>
        <span className="font-display font-semibold tabular-nums text-ink-on-dark">
          {formatMoney(transaction.amountMinor, transaction.currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-ink-muted-on-dark">
        <span>Status</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium border-current text-current">
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {statusLabel}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Reference</span>
        <span className="font-mono truncate">{transaction.reference}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Updated</span>
        <span>{transaction.timestamp}</span>
      </div>
    </div>
  );
}

function GroupContextPreview({ group }: { group: GroupContextSnapshot }) {
  return (
    <div className="space-y-3.5 text-ink-on-dark">
      <div className="flex items-baseline justify-between">
        <span className="font-medium">{group.label}</span>
        <span className="font-display font-semibold tabular-nums">
          {formatMoney(group.totalMinor, group.currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Participants</span>
        <span className="font-medium">{group.participants}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Equal share</span>
        <span className="font-display font-semibold tabular-nums">
          {formatMoney(group.equalShareMinor, group.currency)}
        </span>
      </div>
      <dl className="grid grid-cols-3 gap-2 border-t border-night-line pt-3 text-center text-xs">
        <div>
          <dt className="text-ink-muted-on-dark">Paid</dt>
          <dd className="font-medium text-ink-on-dark">{group.paidCount}</dd>
        </div>
        <div>
          <dt className="text-ink-muted-on-dark">Pending</dt>
          <dd className="font-medium text-ink-on-dark">{group.pendingCount}</dd>
        </div>
        <div>
          <dt className="text-ink-muted-on-dark">Remaining</dt>
          <dd className="font-medium text-ink-on-dark">{group.remainingCount}</dd>
        </div>
      </dl>
    </div>
  );
}

function LimitsPreview({ limits, remaining }: { limits: LimitSnapshot; remaining: number }) {
  return (
    <div className="space-y-3.5 text-ink-on-dark">
      <div className="flex items-baseline justify-between">
        <span className="font-medium">Available sandbox balance</span>
        <span className="font-display font-semibold tabular-nums">
          {formatMoney(limits.availableMinor, limits.currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Daily spending limit</span>
        <span className="font-medium">{formatMoney(limits.dailyLimitMinor, limits.currency)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Used today</span>
        <span className="font-medium">{formatMoney(limits.usedMinor, limits.currency)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted-on-dark">
        <span>Remaining daily capacity</span>
        <span className="font-medium font-display tabular-nums">{formatMoney(remaining, limits.currency)}</span>
      </div>
    </div>
  );
}
