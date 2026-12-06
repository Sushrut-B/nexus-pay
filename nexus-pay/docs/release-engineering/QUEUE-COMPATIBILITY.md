# Release Engineering — Background Job and Queue Compatibility

## Current state

- Workers started via instrumentation (scheduler, webhooks, billing, rewards, finance, accounts, credit, insurance, fraud, bill-payments, travel, investments, tax, global, support, security).
- No external queue system in use; in-process workers with graceful shutdown handlers.

## Phase 5 position

- Rollback of in-process workers is process-level (restart with previous image); no queued-message compatibility migration required beyond idempotent design already in place (idempotency module, ledger lock).

## Verification

- Graceful shutdown handlers in `apps/web/lib/resilience/shutdown.ts`.
- Idempotency and ledger-lock modules (phase reliability/data-integrity).

## Follow-ups

- External queue adoption would require new compatibility plan.
