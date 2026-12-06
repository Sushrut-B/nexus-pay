import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles, WalletCards } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { HERO, SANDBOX_BADGE } from "@/lib/landing/landing-content";

/**
 * Release 1 — full-bleed editorial hero.
 *
 * Dark surface (#0A0B0E), ambient lavender glow, near-black headline ink and
 * near-white body copy on dark. CTAs: "Start in Sandbox" (existing sandbox
 * funding entry) and "Explore Features" (landing anchor). All money is
 * rendered through the shared minor-unit formatter.
 */
export function HeroSection() {
  const balanceMinor = 1_240_000; // ₹12,400.00 — simulated balance.

  return (
    <section id="home" className="relative overflow-hidden bg-night">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(184,181,255,0.16),rgba(10,11,14,0.55)_55%,transparent_75%)]"
      />
      <div className="container relative grid gap-14 pb-20 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-28 lg:pt-24">
        <div className="animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-night-line bg-night-card px-3.5 py-1.5 text-xs font-medium text-ink-muted-on-dark">
            <Sparkles className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
            {SANDBOX_BADGE}
          </p>
          <h1 className="mt-6 max-w-[16ch] font-display text-[2.75rem] font-semibold leading-[1.06] tracking-[-0.045em] text-ink-on-dark sm:text-6xl">
            {HERO.headline}
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-ink-muted-on-dark">
            {HERO.supporting}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={HERO.primaryCta.href}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-lavender px-6 text-sm font-semibold text-ink transition-colors hover:bg-lavender-hover"
            >
              {HERO.primaryCta.label}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={HERO.secondaryCta.href}
              className="inline-flex h-12 items-center justify-center rounded-xl border border-night-line px-6 text-sm font-semibold text-ink-on-dark transition-colors hover:bg-night-card"
            >
              {HERO.secondaryCta.label}
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm text-ink-muted-on-dark">
            {["No stored balance", "Server-verified sessions", "Clear wallet states"].map(
              (item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  {item}
                </span>
              ),
            )}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[460px] animate-fade-up lg:mr-0">
          <div
            aria-hidden="true"
            className="absolute -inset-6 -z-10 rounded-[2rem] border border-night-line bg-card/50"
          />
          <div className="rounded-[1.75rem] border border-night-line bg-night-card p-7 shadow-lift">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-lavender text-ink">
                  <WalletCards className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-on-dark">Nexus Wallet</p>
                  <p className="text-xs text-ink-muted-on-dark">Personal account</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Ready
              </span>
            </div>

            <div className="mt-9">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-muted-on-dark">
                Available balance
              </p>
              <p className="mt-2 font-display text-[2.65rem] font-semibold tracking-[-0.04em] text-ink-on-dark tabular-nums">
                {formatMoney(balanceMinor, "INR")}
              </p>
            </div>

            <div className="my-7 border-t border-night-line" />

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted-on-dark">Account status</dt>
                <dd className="font-medium text-ink-on-dark">Protected</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted-on-dark">Ledger</dt>
                <dd className="font-medium text-ink-on-dark">Authoritative</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted-on-dark">Settlement currency</dt>
                <dd className="font-medium text-ink-on-dark">INR</dd>
              </div>
            </dl>

            <div className="mt-7 flex items-start gap-3 rounded-xl bg-ink/70 p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-lavender" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-ink-muted-on-dark">
                Your balance is read from the authoritative ledger — never copied into the app
                database.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
