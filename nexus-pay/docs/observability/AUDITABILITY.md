# Auditability

Implementation: `apps/web/lib/observability/audit.ts`, building on the existing
append-only admin audit log (`apps/web/lib/control/audit.ts`,
`prisma.adminAuditLog`).

## Audit requirements implemented

- **Append-only**: no update or delete API exists for audit records; the admin
  surface is read-only over the log.
- **Durable persistence**: writes go through `prisma.adminAuditLog.create`.
- **Access control**: read access is mediated by Nexus Control RBAC
  (`requireControl` permission checks); write paths are privileged admin actions.
- **Retention**: retained indefinitely by default; explicit operator-only purge
  via `purgeAuditBefore(cutoffDate)`.
- **Redaction**: sensitive metadata is redacted via the shared logger `redact`
  before persistence; audit entries never carry credentials, tokens, OTPs,
  passwords, recovery codes or payment secrets.
- **Trace correlation**: audit writes attach trace context (`traceId`, `spanId`)
  and the supplied correlation/request identifiers.

## Audit event shapes

Business audit input (`BusinessAuditInput`): actor identity (id/type/email),
tenant/merchant context, action, target type/id, outcome
(`SUCCESS | FAILURE | BLOCKED | INFO`), reason, request/correlation id, source
service, before/after state, metadata.

Domain wrappers:

- `recordBusinessAudit` — generic security- and finance-relevant action.
- `auditPaymentTransition` — payment lifecycle transitions with before/after
  status, amount, currency, idempotency key, Raft log index.
- `auditRefundOrReconciliation` — refund request/approve/reject and
  reconciliation resolution actions.
- `auditMerchantChange` — merchant configuration changes.
- `auditProviderChange` — provider configuration changes.
- `auditConsentChange` — consent granted/revoked events.
- `auditAdminAction` — Nexus Control administrative actions (wraps the
  control audit record with trace context).
- `listAuditEvents` — read path used by the audit explorer (filters: action,
  actor, target type, time range; limit).
- `purgeAuditBefore` — operator-only retention purge.

## Audit vs operational logs

Operational logs (structured JSON via the shared logger) may be sampled or
rotated; critical audit records follow explicit durability and retention rules
and are never dropped merely because log export is unavailable. The
distinction is preserved: best-effort telemetry is not used as the audit store.

## Failure behaviour

- Audit write failures must not silently proceed for privileged operations. The
  implemented guard: `recordAdminAudit` and the `recordBusinessAudit` wrapper
  never propagate audit errors into the primary business operation; failures
  are surfaced through structured error logging (`audit_write_failed`).
- Follow-up hardening: callers performing privileged financial actions should
  adopt fail-closed handling where an audit record is mandatory for the action
  criticality (tracked as a remaining risk).

## Financial mutation + audit atomicity

Where a payment state change shares a database transaction boundary with the
required audit/outbox record, the existing transactional design keeps them
together; cross-Raftline operations preserve the authoritative-state and
reconciliation architecture rather than moving audit writes into the ledger.
