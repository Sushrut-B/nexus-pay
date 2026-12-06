"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  FOOTER,
  FOOTER_COLUMNS,
  PLACEHOLDER,
  type FooterLink,
} from "@/lib/landing/landingRelease3";
import {
  NEWSLETTER_STATUS_MESSAGE,
  validateNewsletterEmail,
  type NewsletterStatus,
} from "@/lib/landing/previewHelpers";

/**
 * Release 3 — responsive premium dark footer.
 *
 * Section A: oversized wordmark + client-side newsletter preview.
 * Section B: four-column navigation grid (Pages / Product / Ecosystem & Ops /
 * Legal & Contact). Nexus Control links are visually separated as an
 * operations destination. Placeholder destinations are marked honestly.
 * Section C: bottom baseline strip with copyright and INR Sandbox badge.
 *
 * No backend calls are made; the newsletter is a local preview only.
 */
export function FooterSection() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<NewsletterStatus>("idle");
  const [submitted, setSubmitted] = useState(false);

  const resolvedStatus = submitted ? status : "idle";
  const message = NEWSLETTER_STATUS_MESSAGE[resolvedStatus];
  const hasError = resolvedStatus === "required" || resolvedStatus === "invalid";

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setEmail(event.currentTarget.value);
      if (submitted) {
        setStatus(validateNewsletterEmail(event.currentTarget.value));
      }
    },
    [submitted],
  );

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitted(true);
      setStatus(validateNewsletterEmail(email));
    },
    [email],
  );

  return (
    <footer id="footer" className="bg-night border-t border-night-line">
      <div className="container">

        {/* Section A — Wordmark + newsletter */}
        <div className="py-20 lg:py-28">
          <div className="flex items-center gap-2 mb-12 lg:mb-16">
            <span className="font-display font-bold tracking-tight text-ink-on-dark">
              {FOOTER.wordmark}
            </span>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid gap-6 lg:grid-cols-2 lg:gap-10 items-end lg:items-center max-w-4xl"
          >
            <div className="space-y-4">
              <p className="text-lg font-semibold leading-relaxed text-ink-on-dark">
                {FOOTER.newsletter.heading}
              </p>
              <p
                id="footer-newsletter-status"
                role="status"
                aria-live="polite"
                className={`text-sm leading-relaxed ${
                  resolvedStatus === "success"
                    ? "text-emerald-400"
                    : hasError
                    ? "text-red-400"
                    : "text-ink-muted-on-dark"
                }`}
              >
                {message}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              <label
                htmlFor="footer-newsletter-email"
                className="block text-xs font-medium text-ink-muted-on-dark mb-1"
              >
                {FOOTER.newsletter.label}
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={handleChange}
                onBlur={() => {
                  if (submitted) {
                    setStatus(validateNewsletterEmail(email));
                  }
                }}
                aria-describedby="footer-newsletter-status"
                aria-invalid={hasError}
                placeholder={FOOTER.newsletter.placeholder}
                className="flex-1 rounded-xl border border-night-line bg-night-card px-4 py-3 text-sm text-ink-on-dark placeholder:text-ink-muted-on-dark transition-colors focus-visible:border-lavender focus-visible:ring-1 focus-visible:ring-lavender sm:text-base"
              />
              <button
                type="submit"
                className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-ink-on-dark transition-colors hover:bg-ink/90 focus-visible:border-lavender focus-visible:ring-1 focus-visible:ring-lavender sm:px-6 sm:text-base"
              >
                {FOOTER.newsletter.button}
              </button>
            </div>

            <p className="col-span-full text-xs text-ink-muted-on-dark leading-relaxed">
              {FOOTER.newsletter.footnote}
            </p>
          </form>
        </div>

        {/* Section B — Multi-column navigation */}
        <nav aria-label="Footer" className="border-y border-night-line py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-4 lg:gap-12">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.id}>
                <h3
                  className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted-on-dark mb-6"
                >
                  {column.heading}
                </h3>
                <ul className="space-y-4">
                  {column.links.map((link, index) => (
                    <li key={index}>{renderFooterLink(link)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Honest sandbox & product-boundary disclosures */}
        <div className="pt-16 lg:pt-24 pb-20 lg:pb-28 border-t border-night-line">
          <p
            id="sandbox-notice"
            className="text-sm leading-relaxed max-w-md text-ink-muted-on-dark"
          >
            {FOOTER.sandboxDisclosure.replace(/\n/, " ")}
          </p>
          <p className="mt-3 text-xs text-ink-muted-on-dark">
            {FOOTER.nexusControlDisclosure}
          </p>
        </div>

        {/* Section C — Bottom baseline strip */}
        <div className="pt-12 lg:pt-16 pb-16 lg:pb-20">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs leading-relaxed text-ink-muted-on-dark">
            <p>{FOOTER.copyright}</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-night-line bg-night-card px-3 py-1">
              {FOOTER.badge}
            </span>
            <p className="text-[10px] uppercase tracking-[0.12em]">
              Simulated payment rails unless verified external integrations are
              configured.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

function renderFooterLink(link: FooterLink) {
  const isExternal = Boolean(link.external || link.href.startsWith("mailto:"));
  const isPlaceholder = Boolean(link.placeholder || link.href === PLACEHOLDER);

  const common = "text-sm text-ink-muted-on-dark transition-colors hover:text-ink-on-dark";

  // Placeholder destinations have no implemented route; they are rendered as
  // non-interactive text so nothing misleading is clickable.
  if (isPlaceholder) {
    return <span className={common}>{link.label} (placeholder)</span>;
  }

  if (isExternal) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex items-center gap-1.5 ${common}`}
      >
        {link.label}
        <span className="h-3.5 w-3.5 text-ink-muted-on-dark" aria-hidden="true">
          ↗
        </span>
      </a>
    );
  }

  return <Link href={link.href} className={common}>
    {link.label}
  </Link>;
}
