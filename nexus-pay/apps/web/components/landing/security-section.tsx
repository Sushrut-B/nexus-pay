import { CheckCircle2 } from "lucide-react";
import { SECURITY } from "@/lib/landing/landing-content";

/**
 * Release 1 — security / ledger-integrity reassurance section (anchor: #security).
 *
 * Consumer-safe copy: explains the single-source-of-truth and reconciliation
 * posture without internal cluster/consensus terminology.
 */
export function SecuritySection() {
  return (
    <section id="security" className="bg-night">
      <div className="container grid gap-12 py-20 lg:grid-cols-2 lg:items-center lg:gap-16 lg:py-28">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lavender">
            {SECURITY.eyebrow}
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.035em] text-ink-on-dark sm:text-4xl">
            {SECURITY.statement}
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-ink-muted-on-dark">
            {SECURITY.supporting[0]}
          </p>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-ink-muted-on-dark">
            {SECURITY.supporting[1]}
          </p>
        </div>
        <div className="rounded-[1.75rem] border border-night-line bg-night-card p-7 lg:p-8">
          <ul className="space-y-3">
            {SECURITY.supporting.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-ink-muted-on-dark">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lavender" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
