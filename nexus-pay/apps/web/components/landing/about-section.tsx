import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ABOUT, ABOUT_CTA } from "@/lib/landing/landing-content";

/**
 * Release 1 — editorial About section.
 *
 * Wide whitespace, eyebrow, large editorial statement, supporting copy and a
 * dark pill CTA. The CTA targets an existing landing anchor.
 */
export function AboutSection() {
  return (
    <section id="about" className="bg-paper">
      <div className="container grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {ABOUT.eyebrow}
          </p>
          <p className="mt-6 font-display text-4xl font-semibold leading-[1.12] tracking-[-0.04em] text-navy sm:text-5xl">
            {ABOUT.statement}
          </p>
        </div>
        <div className="rounded-[1.75rem] bg-night p-8 shadow-lift sm:p-10">
          <p className="text-pretty text-base leading-relaxed text-ink-muted-on-dark">
            {ABOUT.supporting}
          </p>
          <Link
            href={ABOUT_CTA.href}
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-lavender px-6 text-sm font-semibold text-ink transition-colors hover:bg-lavender-hover"
          >
            {ABOUT_CTA.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
