# Actionable alerting

Implementation: `apps/web/lib/observability/alerting.ts`, alert state in the
existing `operationalAlert` table via `apps/web/lib/control/alert-service.ts`.

## Severity model

| Severity | Meaning |
| --- | --- |
| SEV-1 | Critical financial-integrity or widespread service incident |
| SEV-2 | Major degradation affecting important customer workflows |
| SEV-3 | Limited degradation or sustained operational risk |
| SEV-4 | Informational warning requiring observation |

Prisma enum mapping (`toPrismaSeverity`): SEV-1 → `CRITICAL`, SEV-2 → `HIGH`,
SEV-3 → `MEDIUM`, SEV-4 → `LOW`.

## Alert rule contract

Every alert rule carries:

- `name`
- `severity`
- `affectedService`
- `triggerCondition`
- `evaluationWindowMs`
- `businessImpact`
- `owner`
- `runbook`
- `recoveryGuidance`
- `groupKey` (deduplication key)

## Alert catalog (implemented)

| Rule | Severity | Affected service | Trigger condition | Evaluation window | Business impact | Owner | Runbook |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `api_error_rate_increase` | SEV-2 | api | API 5xx error rate > 5% over 5 minutes | 5 min | Customers cannot complete payments or view balances | Platform Engineering | `/runbooks/api-outage` |
| `api_latency_increase` | SEV-3 | api | API p99 latency > 2s over 10 minutes | 10 min | Slow customer experience, timeouts on payment initiation | Platform Engineering | `/runbooks/api-latency` |
| `settlement_outcome_unknown` | SEV-1 | payments | Any payment in UNKNOWN state for > 1 hour | 60 min | Customer payment outcome uncertain; possible duplicate on retry | Payments Engineering | `/runbooks/uncertain-settlement` |
| `reconciliation_backlog` | SEV-2 | payments | Reconciliation-required operations > 100 or oldest > 4 hours | 15 min | Financial operations awaiting confirmation | Payments Engineering | `/runbooks/reconciliation-backlog` |
| `database_unavailable` | SEV-1 | database | Database connection acquisition failures > 0 over 2 minutes | 2 min | All customer operations fail | Platform Engineering | `/runbooks/database-outage` |
| `database_pool_exhaustion` | SEV-2 | database | Connection pool utilization > 90% over 5 minutes | 5 min | New queries wait or fail; payment processing degrades | Platform Engineering | `/runbooks/database-pool` |
| `raftline_nodes_unavailable` | SEV-2 | raftline | Any Raftline node unreachable over 5 minutes | 5 min | Payment settlement may be delayed or uncertain | Platform Engineering | `/runbooks/raftline-failure` |
| `circuit_breaker_open` | SEV-3 | external_dependency | Circuit breaker open for > 10 minutes | 10 min | Dependency calls fail fast; dependent features degraded | Platform Engineering | `/runbooks/circuit-breaker` |
| `queue_depth_growing` | SEV-3 | background_jobs | Queue depth > 500 and growing over 15 minutes | 15 min | Background jobs delayed; webhooks and scheduled payments late | Platform Engineering | `/runbooks/queue-backlog` |
| `oldest_job_age_exceeded` | SEV-3 | background_jobs | Oldest job age > 1 hour | 15 min | Jobs stuck; scheduled payments may not execute on time | Platform Engineering | `/runbooks/job-stuck` |
| `dead_letter_growth` | SEV-3 | background_jobs | Dead-letter count increasing over 1 hour | 60 min | Jobs permanently failed; requires manual review | Platform Engineering | `/runbooks/dead-letter` |
| `provider_sustained_failures` | SEV-2 | external_provider | Provider error rate > 20% over 10 minutes | 10 min | Bill payments, recharges, or transfers fail | Integrations Engineering | `/runbooks/provider-outage` |
| `webhook_signature_failures` | SEV-4 | webhooks | Invalid webhook signatures > 10 over 10 minutes | 10 min | Possible misconfigured provider or replay attack | Security Engineering | `/runbooks/webhook-signature` |
| `duplicate_execution_protection_violation` | SEV-1 | payments | Any idempotency conflict detected | 1 min | Possible duplicate financial operation | Payments Engineering | `/runbooks/duplicate-execution` |
| `authentication_failure_pattern` | SEV-3 | auth | Authentication failures > 50 over 10 minutes from unusual patterns | 10 min | Possible credential stuffing; legitimate users locked out | Security Engineering | `/runbooks/auth-abuse` |
| `privileged_admin_action` | SEV-4 | nexus_control | Any SUPER_ADMIN or security-sensitive action | 1 min | Audit visibility for privileged operations | Security Engineering | `/runbooks/admin-actions` |

## Alert lifecycle and deduplication

- `recordAlert(input)` creates or updates an `operationalAlert` keyed by the
  rule's `groupKey` fingerprint while the incident is not `RESOLVED`.
- `resolveAlert(groupKey)` resolves open incidents by fingerprint.
- Alert firings increment the `nexus_pay_alerts_raised_total` counter.
- Acknowledge/resolve workflows are surfaced through the existing control alert
  service (`apps/web/lib/control/alert-service.ts`).

## Alert quality principles

Avoids:

- Alerts for every isolated error.
- Repeated notifications for the same incident (grouping via `groupKey`).
- Alerts without an owner.
- Alerts without an action or runbook.
- Alerts based on arbitrary thresholds without justification.

Cooldowns, escalation policies and notification delivery integrations are to be
layered on top of the durable alert store; the phase implemented the rules,
severity assignment, deduplication key and durable record path.

## Relationship to SLO burn-rate alerts

SLO budget burn alerts (`sloBurnRateAlert`) are a subset of the alerting domain
and feed the same operational alert lifecycle. A sustained SLO burn that reaches
exhaustion raises a SEV-2 incident; sustained burning raises SEV-3.
