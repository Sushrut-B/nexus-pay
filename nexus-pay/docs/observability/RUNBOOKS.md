# Observability runbooks

Runbooks for the alerts raised by the observability phase and for general
observability-driven incident investigation.

Runbook paths referenced by alert rules:

- `/runbooks/api-outage`
- `/runbooks/api-latency`
- `/runbooks/uncertain-settlement`
- `/runbooks/reconciliation-backlog`
- `/runbooks/database-outage`
- `/runbooks/database-pool`
- `/runbooks/raftline-failure`
- `/runbooks/circuit-breaker`
- `/runbooks/queue-backlog`
- `/runbooks/job-stuck`
- `/runbooks/dead-letter`
- `/runbooks/provider-outage`
- `/runbooks/webhook-signature`
- `/runbooks/auth-abuse`
- `/runbooks/admin-actions`
- `/runbooks/duplicate-execution`

## General investigation procedure

1. Receive or acknowledge the alert in Nexus Control (`/control/observability`).
2. Identify the affected service and severity from the alert payload.
3. Pull the trace context: request id, trace id, correlation id, payment
   operation reference.
4. Search spans via `getSpansForTrace(traceId)` (exposed through the
   observability endpoint).
5. Correlate structured logs via `requestId` / `jobId` / `operation`.
6. Check golden-signal views: latency percentiles, error rates, saturation.
7. Check SLO/error-budget burn for the affected user journey.
8. Take remediation action and resolve the alert via `resolveAlert(groupKey)`.

## Per-alert quick steps

| Alert | Immediate actions |
| --- | --- |
| `api_error_rate_increase` (`/runbooks/api-outage`) | Check dependency health (DB pool, circuit breakers, Raftline), review 5xx rate; verify trace context propagation. |
| `api_latency_increase` (`/runbooks/api-latency`) | Identify slow boundary via latency spans/histograms; check downstream provider latency. |
| `settlement_outcome_unknown` (`/runbooks/uncertain-settlement`) | Reconcile UNKNOWN payment against Raftline using original idempotency key; keep customer informed. |
| `reconciliation_backlog` (`/runbooks/reconciliation-backlog`) | Run reconciliation against Raftline; clear backlog after evidence collection. |
| `database_unavailable` (`/runbooks/database-outage`) | Fail over to standby; verify pool connections. |
| `database_pool_exhaustion` (`/runbooks/database-pool`) | Kill long-running queries; scale pool where safe. |
| `raftline_nodes_unavailable` (`/runbooks/raftline-failure`) | Check node health; heal chaos faults; re-verify leader quorum. |
| `circuit_breaker_open` (`/runbooks/circuit-breaker`) | Verify dependency health; allow half-open probes; review breaker policy. |
| `queue_depth_growing` (`/runbooks/queue-backlog`) | Add worker capacity; investigate slow dependencies; review backlog growth. |
| `oldest_job_age_exceeded` (`/runbooks/job-stuck`) | Check worker health; reclaim expired leases; inspect stuck job. |
| `dead_letter_growth` (`/runbooks/dead-letter`) | Inspect dead-lettered jobs; retry or repair manually. |
| `provider_sustained_failures` (`/runbooks/provider-outage`) | Check provider status; fail over if available; review retry/circuit configuration. |
| `webhook_signature_failures` (`/runbooks/webhook-signature`) | Verify provider signing keys; investigate source. |
| `authentication_failure_pattern` (`/runbooks/auth-abuse`) | Review failed login sources; apply rate limits. |
| `privileged_admin_action` (`/runbooks/admin-actions`) | Review audit explorer for action details; confirm RBAC change. |
| `duplicate_execution_protection_violation` (`/runbooks/duplicate-execution`) | Investigate idempotency key reuse; verify no double debit. |

## Recovery

- Recovery guidance is stored on each alert rule
  (`recoveryGuidance`) and surfaced through the alert store.
- After mitigation, call `resolveAlert(groupKey)` or close the incident through
  the Nexus Control alert workflow, which records an `ALERT_ACKNOWLEDGED` audit
  entry.

## Escalation

- SEV-1 incidents (financial integrity / widespread outage) escalate through the
  incident process; SEV-2 through the on-call rotation; SEV-3/SEV-4 through the
  monitoring/observability owner.
- Alert grouping/deduplication uses the `groupKey` fingerprint so repeated
  notifications for the same incident are suppressed by the alert store.
