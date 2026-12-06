# Nexus Pay — Release 1: Core Visual System, Landing Page & Editorial Experience

Delivery report for Release 1 of the consumer-facing frontend, delivered after the
engineering-hardening phases (delivery, reliability, data integrity, observability,
security, release engineering).

Date: 6 December 2026

## Mission

Establish the premium, responsive, editorial-style landing page for Nexus Pay —
India-first digital wallet, social payments, merchant checkout and personal finance
platform — using the dark / white / lavender visual identity, real frontend components
for product previews, and strict separation from the internal Nexus Control app.

## Delivered and verified

### Design tokens (Release 1 visual system)

- `apps/web/tailwind.config.ts`: new editorial token namespaces — `paper`
  (`#FFFFFF` / `#F6F7FA`), `ink` (`#0A0B0E`, muted `#4B5563`, on-dark `#F9FAFB`,
  muted-on-dark `#9CA3AF`), `night` (`#0A0B0E`, card `#12141A`, line), `lavender`
  (`#B8B5FF`, hover `#A5A1FF`) and `line` (`rgba(10,11,14,0.10)`).
- `apps/web/app/globals.css`: token values on `:root` plus a `.tabular-nums`
  utility for tabular numerals.

### Landing sections

- `apps/web/components/landing/landing-navbar.tsx` — single-row nav
  (Home, Features, About, Security), primary CTA (`Start in Sandbox`), separated
  Nexus Control link, accessible mobile menu.
- `apps/web/components/landing/hero-section.tsx` — full-bleed dark hero
  (`#0A0B0E`), ambient lavender glow, required headline / supporting copy, CTA
  hierarchy, simulated wallet preview, `INR Sandbox · Simulated Rails` badge.
- `apps/web/components/landing/sticky-pillars.tsx` — four alternating feature
  surfaces (dark / lavender) with copy column sticky on desktop.
- `apps/web/components/landing/split-calculator.tsx` — interactive group split
  preview (participant count, paid count, per-person, remaining).
- `apps/web/components/landing/showcase-band.tsx` — `#F6F7FA` showcase band with
  virtual card, INR activity feed and group split summary.
- `apps/web/components/landing/about-section.tsx` — editorial About narrative +
  dark pill CTA.
- `apps/web/components/landing/security-section.tsx` — ledger-integrity
  reassurance (`#security` anchor).

### Content and contracts

- `apps/web/lib/landing/landing-content.ts` — typed content contracts
  (`PillarItem`, `WalletTransaction`, `GroupExpense`, `BudgetSummary`, …),
  simulated data and `computeEqualSplit` (integer minor-unit arithmetic with
  deterministic remainder distribution).
- `apps/web/lib/format.ts` (`formatMoney`) used for all rupee formatting
  (e.g. `₹1,250.00`).

## Implementation notes

- The required hero headline is: “Everyday payments, shared splits, and personal
  clarity—in one place.” Supporting copy: “Send money to friends, split group
  expenses automatically, and track every rupee with instant, transparent status.”
- Primary CTA “Start in Sandbox” → `/wallet/add-money` (the existing sandbox
  funding entry; no dedicated public `/sandbox` route exists, so no invented
  destination was used).
- Secondary CTA “Explore Features” → `/#features`; About CTA “View Architecture &
  Roadmap” → `/#security`.
- Consumer copy stays free of Raft / consensus terminology; the ledger-truth
  messaging is used instead.

## Verification

| Check | Result |
| --- | --- |
| `pnpm --filter @nexus/web lint` | Pass, no warnings |
| `pnpm --filter @nexus/web typecheck` | Pass |
| `npx vitest run` (full unit suite) | **39 files / 308 tests PASS** |
| `npx next build` (apps/web) | Pass (production build) |

Focused Release 1 test: `tests/unit/landing/landing-content.test.ts` — 7/7 PASS.

## Known limitations / follow-ups

- Visual verification at mobile / tablet / desktop / wide-desktop sizes was
  performed by static review of the implementation; browser-rendered visual
  inspection and responsive E2E remain follow-ups where browser tooling is
  available.
- Reduced-motion handling should be verified in rendered output.
- The landing page still delegates auth-aware redirects to the existing auth
  service (preserved behaviour).

## Deliverables

- Design tokens and editorial components under `apps/web`.
- Typed landing content and split logic under `apps/web/lib/landing`.
- Landing page composition at `apps/web/app/(marketing)/page.tsx`.
- Focused unit tests at `tests/unit/landing/`.
- This delivery report at `docs/release-1-report.md`.
