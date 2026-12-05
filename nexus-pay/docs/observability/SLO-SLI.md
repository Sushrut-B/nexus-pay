# SLOs, SLIs and error budgets

This document defines the Service-Level Indicators (SLIs) and Service-Level
Objectives (SLOs) introduced by the observability phase, including error-budget
calculation and burn-rate alerting.

Implementation: `apps/web/lib/observability/slo.ts`.

## SLI catalogue

| SLI | Description | Eligible events | Success definition | Exclusions | Window | Target (proposed) |
| --- | --- | --- | --- | --- | --- | --- |
| `login_success_rate` | Share of login attempts that succeed | All login attempts | HTTP 200 with valid session | None | Rolling 30 days | 0.999 (ratio) |
| `wallet_balance_retrieval_availability` | Share of wallet balance retrievals returning data | All wallet balance reads | HTTP 200 with balance data | Planned maintenance | Rolling 30 days | 0.995 (ratio) |
| `payment_initiation_availability` | Share of initiation requests reaching a definitive outcome | All payment sends | HTTP 200 or definitive 4xx/5xx | Client-side validation errors | Rolling 30 days | 0.995 (ratio) |
| `payment_confirmation_latency_p99` | p99 from payment send to terminal outcome | Payments reaching a terminal state | Settled or rejected within target | Raftline leader election periods | Rolling 30 days | 5000 ms (latency) |
| `transaction_history_availability` | Share of transaction history reads that succeed | All history reads | HTTP 200 with data | None | Rolling 30 days | 0.999 (ratio) |
| `merchant_checkout_availability` | Share of checkout requests reaching a definitive outcome | All merchant checkout sends | HTTP 200 or definitive rejection | Planned maintenance | Rolling 30 days | 0.995 (ratio) |
| `webhook_processing_success_rate` | Share of inbound webhooks processed without dead-lettering | All inbound webhooks | Processed without dead-letter | Invalid signatures (client errors) | Rolling 30 days | 0.99 (ratio) |
| `background_job_completion_rate` | Share of background jobs completing without retry exhaustion | All background jobs | Job reaches terminal success | Operator-cancelled jobs | Rolling 30 days | 0.99 (ratio) |

## Targets are proposed, not measured

All targets listed above are **proposed** objectives based on the deployment
architecture. `buildSLOSnapshot()` marks every objective with
`targetType: "proposed"`. Measured values must be supplied from real telemetry
via `buildSLOSnapshot(measuredValues)`; until sufficient measurement history
exists, error budgets report status `not_measured`.

## Error budgets

`computeErrorBudget(name, measured)` computes:

- `budgetRemaining` (0..1) and `budgetConsumedPercent` for ratio and latency
  SLIs.
- Status: `within_budget`, `burning`, `exhausted`, or `not_measured`.

Burn-rate alerting thresholds:

- Budget consumed ≥ 80% → alert (SEV-3 for user-facing SLOs).
- Budget consumed ≥ 100% → alert (SEV-2 for user-facing SLOs).

`sloBurnRateAlert(budget)` encodes these transitions and returns the severity
and message to surface.

Latency SLIs are evaluated as compliance: success means the observed p99 stayed
at or below the target (5000 ms for payment confirmation).

## Error-budget math (summary)

- Ratio SLI: `budgetRemaining = measured >= target ? 1 : max(0, measured / target)`.
- Latency SLI: `compliance = measured <= target ? 1 : max(0, target / measured)`;
  `budgetRemaining = compliance`.
- Burned budget is actioned before exhaustion: at 80% consumed an alert fires so
  capacity or reliability work can start while the error budget still allows
  recovery.

## Legitimate business outcomes

Business rejections (for example insufficient funds) are classified as
`business_rejection` in error metrics and are excluded from availability SLO
consumption; only definitive technical outcomes consume the error budget.
