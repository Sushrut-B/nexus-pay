"use client";

import { Bell, Fingerprint, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PROTECTION_PILLARS, SECURITY_STRIP } from "@/lib/landing/landingRelease2";

/**
 * Release 2 — Section B: Protection & Alerts strip.
 *
 * Compact three-column security surface (#FFFFFF). Each pillar has a small
 * numbered index, minimal icon, bold heading, and concise explanatory copy.
 * A Nexus Control boundary disclosure sits below the pillars.
 */
export function SecurityStrip() {
  const pillarIcons: Record<string, React.ElementType> = {
    "auth-session": ShieldCheck,
    "data-payload": Fingerprint,
    "activity-alerts": Bell,
  };

  return (
    <section id="protection-strip" className="bg-paper border-y border-border py-16 lg:py-20">
      <div className="container">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary mb-10">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {SECURITY_STRIP.eyebrow}
        </div>
        <h2 className="font-display text-3xl font-semibold tracking-[-0.035em] text-navy mb-12 sm:text-4xl">
          {SECURITY_STRIP.statement}
        </h2>

        <div className="grid gap-4 lg:grid-cols-3">
          {PROTECTION_PILLARS.map((pillar) => {
            const Icon = pillarIcons[pillar.id] ?? ShieldCheck;
            return (
              <article
                key={pillar.id}
                className={`rounded-xl border border-border bg-card p-6 lg:p-7 shadow-xs ${
                  pillar.id === "activity-alerts" ? "order-3 lg:order-none" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    {pillar.index}
                  </span>
                  <Icon className="h-5 w-5 shrink-0 text-navy" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold tracking-[-0.02em] text-navy">
                  {pillar.heading}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {pillar.description}
                </p>
                <ul className="mt-5 space-y-2 text-xs text-muted-foreground">
                  {pillar.principles.map((principle) => (
                    <li key={principle} className="flex items-start gap-1.5">
                      <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                      {principle}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <div className="mt-12 lg:mt-16 pt-8 border-t border-border/50">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {SECURITY_STRIP.boundaryDisclosure}
          </p>
          <Link
            href={SECURITY_STRIP.nexusControlLink.href}
            className="mt-3 inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-secondary"
          >
            {SECURITY_STRIP.nexusControlLink.label}
            <span className="h-3.5 w-3.5" aria-hidden="true"> ↗ </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
