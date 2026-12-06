import { SHOWCASE_ACTIVITY, SHOWCASE_GROUP } from "@/lib/landing/landing-content";
import { formatMoney } from "@/lib/format";

/**
 * Release 1 — full-width showcase band (background #F6F7FA) with three
 * coordinated product previews: virtual card, activity feed and group split.
 * All amounts are simulated sample data rendered through the shared formatter.
 */
export function ShowcaseBand() {
  return (
    <section className="border-y border-border/70 bg-paper-subtle">
      <div className="container py-20 lg:py-28">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            The wallet in your pocket
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.035em] text-navy sm:text-4xl">
            Everything you need. Nothing you don&apos;t.
          </h2>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <article className="rounded-[1.75rem] border border-border bg-card p-6 shadow-xs lg:p-7">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Virtual card
              </p>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                Active
              </span>
            </div>
            <div className="mt-5 rounded-2xl bg-navy p-6 text-white">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold tracking-[0.08em]">NEXUS PAY</span>
                <span className="text-xs text-white/70">Debit</span>
              </div>
              <p className="mt-8 font-mono text-lg tracking-[0.18em] text-white/90">
                •••• •••• •••• 4821
              </p>
              <div className="mt-6 flex items-end justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/60">Cardholder</p>
                  <p className="mt-1 text-sm font-medium text-white">Aarav Sharma</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/60">Expires</p>
                  <p className="mt-1 text-sm font-medium text-white">09/29</p>
                </div>
              </div>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              One card for wallet funds, merchant checkout and bill pay — simulated in the sandbox.
            </p>
          </article>

          <article className="rounded-[1.75rem] border border-border bg-card p-6 shadow-xs lg:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Recent INR activity
            </p>
            <ul className="mt-5 space-y-4">
              {SHOWCASE_ACTIVITY.map((txn) => (
                <li key={txn.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{txn.counterparty}</p>
                    <p className="text-xs text-muted-foreground">
                      {txn.timestamp} · {txn.reference}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums text-foreground">
                      {formatMoney(txn.amountMinor, txn.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">{txn.status.replace("_", " ")}</p>
                  </div>
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-[1.75rem] border border-border bg-card p-6 shadow-xs lg:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Group split summary
            </p>
            <p className="mt-4 font-display text-2xl font-semibold tracking-[-0.03em] text-navy">
              {SHOWCASE_GROUP.label}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Total shared ·{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {formatMoney(SHOWCASE_GROUP.totalMinor, SHOWCASE_GROUP.currency)}
              </span>
            </p>
            <ul className="mt-5 space-y-2">
              {SHOWCASE_GROUP.participants.map((participant) => (
                <li
                  key={participant.name}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm"
                >
                  <span className="font-medium text-foreground">{participant.name}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatMoney(participant.amountMinor, SHOWCASE_GROUP.currency)} ·{" "}
                    <span className={participant.status === "PAID" ? "text-emerald-600" : "text-amber-600"}>
                      {participant.status === "PAID" ? "Paid" : "Pending"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
