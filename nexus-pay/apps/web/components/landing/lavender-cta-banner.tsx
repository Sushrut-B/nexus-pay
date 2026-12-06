import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LAVENDER_CTA } from "@/lib/landing/landingRelease2";

/**
 * Release 2 — Section D: Lavender conversion banner.
 *
 * Final conversion surface (#B8B5FF, near-black ink text). Primary CTA opens
 * the sandbox on a dark pill; secondary CTA links to Nexus Control with an
 * understated style.
 */
export function LavenderCtaBanner() {
  return (
    <section id="ready-cta" className="bg-lavender py-20 lg:py-28">
      <div className="container">
        <div className="max-w-3xl mx-auto rounded-[2.25rem] border border-border p-8 lg:p-12 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-ink mb-6">
            <span className="h-3 w-3 rounded-full bg-ink" />
            {LAVENDER_CTA.eyebrow}
          </div>
          <h2 className="font-display text-3xl font-semibold tracking-[-0.035em] text-ink mb-4 sm:text-4xl lg:text-5xl">
            {LAVENDER_CTA.headline}
          </h2>
          <p className="text-base leading-relaxed text-ink-muted mb-10 sm:mb-12 max-w-xl lg:max-w-none mx-auto lg:mx-0">
            {LAVENDER_CTA.supporting}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start items-center">
            <Link
              href={LAVENDER_CTA.primary.href}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-semibold text-ink-on-dark transition-colors hover:bg-ink/90"
            >
              {LAVENDER_CTA.primary.label}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={LAVENDER_CTA.secondary.href}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-xl border border-border px-4 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
            >
              {LAVENDER_CTA.secondary.label}
              <span className="h-3.5 w-3.5" aria-hidden="true"> ↗ </span>
            </Link>
          </div>
          <p className="mt-8 text-[10px] text-ink-muted uppercase tracking-[0.14em]">
            INR Sandbox · Simulated Rails
          </p>
        </div>
      </div>
    </section>
  );
}
