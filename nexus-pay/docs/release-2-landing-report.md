# Nexus Pay — Release 2: Landing Page Trust Architecture & AI Preview

Delivery report for Release 2 of the consumer-facing landing page, extending the
Release 1 editorial experience with trust architecture, account-protection
messaging, interactive AI-assisted financial previews, and a conversion CTA.

Date: 6 December 2026

## Mission

Continue the Release 1 storytelling beneath the existing landing page:

1. Release 1 — what Nexus Pay is and what users can do (nav, hero, pillars,
   showcase, about, security).
2. Release 2 — why users can trust it, how intelligent assistance works, and how
   they can get started (why nexus pay, protection & alerts strip, AI preview,
   lavender conversion banner).

The experience is one cohesive consumer financial product, with clear separation
from the internal Nexus Control application.

## Delivered and verified

### Section A — Why Nexus Pay: Trust Architecture (`why-nexus-section.tsx`)

- Section id `#why-nexus-pay`, two-column editorial composition on desktop,
  single column on mobile.
- Left: eyebrow "WHY NEXUS PAY", headline "Reliability you feel in every tap,
  not jargon you have to decode.", supporting copy, CTA "See How It Works"
  → `#ai-preview`.
- Right: three dark trust cards (#12141A) numbered 01–03:
  - Card 01 "Clear Settlement States": simulated transaction receipt
    (Rahul, ₹1,250.00, Completed, NPX-TRX-10241, status badge, text-based
    status communication — not color alone).
  - Card 02 "Shared Context Without Friction": Weekend Dinner, ₹2,400.00 total,
    4 participants, ₹600.00 equal share, 2 Paid / 1 Pending / 1 Remaining
    (mathematically consistent).
  - Card 03 "Transparent Limits & Controls": ₹8,500.00 available sandbox
    balance, ₹10,000.00 daily limit, ₹2,500.00 used today, remaining daily
    capacity calculated accurately. Sandbox balances are not represented as
    real deposited money.

### Section B — Protection & Alerts Strip (`security-strip.tsx`)

- Section id `#protection-strip`, #FFFFFF surface with subtle top/bottom
  dividers.
- Three columns (desktop) / stacked (mobile), each with numbered index, minimal
  icon, bold heading, concise copy:
  01 Strong Auth & Session Guard; 02 Data & Payload Protection; 03 Instant
  Activity & Risk Alerts.
- Nexus Control boundary disclosure below: "Internal infrastructure
  observability, cluster telemetry, tracing, and chaos verification are managed
  separately through Nexus Control." with a Nexus Control link → `/control/login`.

### Section C — Interactive AI & Smart Finance Preview (`ai-preview-showcase.tsx`)

- Section id `#ai-preview`, #F6F7FA surface.
- Disclosure "AI Assist · Advisory Preview" plus explanatory copy that insights
  are illustrative and authorization decisions remain governed by deterministic
  application rules.
- Accessible tab system: role="tablist"/"tab"/"tabpanel", aria-selected,
  aria-controls, aria-labelledby. Keyboard navigation: Left/Right/Home/End,
  Enter/Space. Active tab visually distinguished.
- Three tabs with deterministic sample data:
  - Smart Split & Categorizer: equal/custom split, adjustable participant
    shares, per-person amounts, remaining unallocated, advisory category
    suggestion (does not alter calculations).
  - Spend & Budget Pulse: monthly budget ₹20,000.00, spent ₹12,500.00,
    remaining ₹7,500.00, 62.5% utilization, accessible progress bar, category
    breakdown reconciling to total, recurring subscription preview
    (₹199/₹299/₹149 per month, ₹647 total), plain-language AI summary.
  - Anomaly & Dispute Helper: switchable scenarios (normal / unusual amount /
    potential duplicate), transaction summary, advisory risk indicator,
    plain-language explanation, illustrative "Review Transaction" action that
    mutates no backend state. Strict safety rules: no auto-rejection, no auth
    modification, no fraud guarantees, no internal infrastructure terminology.

### Section D — Lavender Conversion Banner (`lavender-cta-banner.tsx`)

- Section id `#ready-cta`, #B8B5FF surface with #0A0B0E typography.
- Headline: "Ready to experience simpler money and shared splits?" Supporting
  copy. Primary CTA "Launch Sandbox" → `/wallet/add-money` (dark pill,
  near-white text). Secondary CTA "Explore Ops Console" → `/control/login`
  (understated, visually secondary). Sandbox disclaimer included.

### Data contracts & pure helpers

- `apps/web/lib/landing/landingRelease2.ts`: typed content contracts
  (trust cards, protection pillars, AI preview scenarios, conversion copy).
- `apps/web/lib/landing/previewHelpers.ts`: pure deterministic helpers —
  `calculateEqualSplit`, `calculateCustomSplit`, `calculateBudgetUtilization`,
  `calculateRemainingBudget`, `aggregateCategorySpending`,
  `detectRecurringPatterns`, `getScenarioExplanation`. Integer paise arithmetic,
  explicit rounding, input validation, no global state, no network calls.
- Release 1 `computeEqualSplit` now delegates to `calculateEqualSplit` (no
  duplication).

### Composition

- `apps/web/app/(marketing)/page.tsx`: Release 1 sections followed by Release 2
  sections 6–9 in order, preserving Release 1 navigation destinations and
  section anchors.

## Verification

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` (apps/web) | Pass |
| `npx next lint --max-warnings=0` (apps/web) | Pass, no warnings |
| `npx vitest run` (full unit suite) | **40 files / 326 tests PASS** |
| Focused Release 2 tests | `previewHelpers.test.ts` — 18/18 PASS |
| `npx next build` (apps/web) | Pass (production build) |

## Files created

- `apps/web/components/landing/why-nexus-section.tsx`
- `apps/web/components/landing/security-strip.tsx`
- `apps/web/components/landing/ai-preview-showcase.tsx`
- `apps/web/components/landing/lavender-cta-banner.tsx`
- `apps/web/lib/landing/landingRelease2.ts`
- `apps/web/lib/landing/previewHelpers.ts`
- `tests/unit/landing/previewHelpers.test.ts`
- `docs/release-2-landing-report.md`

## Files modified

- `apps/web/app/(marketing)/page.tsx` — integrated Release 2 sections
- `apps/web/lib/landing/landing-content.ts` — `computeEqualSplit` delegates to
  `previewHelpers`; import added
- `docs/release-1-report.md` — unchanged (historical)
- `README.md` — documentation index entry added

## Existing components reused

- `LandingNavbar`, `HeroSection`, `StickyPillars`, `ShowcaseBand`,
  `AboutSection`, `SecuritySection` (Release 1, unchanged)
- `formatMoney` from `apps/web/lib/format.ts` (all INR formatting)
- Tabular-nums utility, design tokens, card-radius/spacing conventions from
  Release 1

## Dependencies introduced

None. Release 2 reuses existing dependencies (Next.js, React, Tailwind,
lucide-react, vitest).

## Routes and anchors

- New section anchors: `#why-nexus-pay`, `#protection-strip`, `#ai-preview`,
  `#ready-cta`.
- CTA destinations verified against existing routes:
  - "Start in Sandbox" → `/wallet/add-money` (existing)
  - "Launch Sandbox" → `/wallet/add-money` (existing)
  - "Explore Ops Console" / Nexus Control → `/control/login` (existing)
  - "See How It Works" → `#ai-preview` (anchor)
- No new routes invented; no broken links.

## Known limitations & deferred work

- Browser-rendered visual inspection and responsive E2E (mobile/tablet/
  desktop/wide) remain follow-ups where browser tooling is available.
- Reduced-motion (`prefers-reduced-motion`) validation in rendered output.
- The landing page still delegates auth-aware redirects to the existing auth
  service (preserved Release 1 behaviour).

## Definition of Done

All Release 2 checklist items implemented and verified: trust architecture,
three trust cards, settlement states, shared context, transparent limits,
three-column protection strip, Nexus Control boundary, AI advisory disclosure,
interactive smart split (equal + custom), accurate budget preview, reconciling
category totals, recurring-pattern preview, anomaly/dispute helper with scenario
switching, deterministic helpers, unit tests covering edge cases, accessible AI
tabs with keyboard navigation and ARIA, lavender conversion banner, verified CTA
destinations, Release 1 intact, typecheck/lint/tests/build green, docs updated,
changes committed and pushed.
