# Security — Incident Response (Credential Compromise & Data Leakage)

## Severity classification

- **Critical** — active unauthorized privileged access, credential compromise with
  financial exposure, confirmed cross-tenant data leakage.
- **High** — admin session compromise, brute-force campaign, secret exposure in
  source/history, suspicious privileged action.

## Procedures

### 1. Credential compromise

1. Contain: revoke the affected session/token (admin revocation, user session
   revocation, refresh-token/session invalidation).
2. Rotate: `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, database credentials, internal
   service tokens, provider/webhook secrets as applicable.
3. Investigate: review security audit events (`SecurityAuditEvent`,
   `SecurityEvent`, `AdminAuditLog`, `AuditEvent`, fraud security audit) for the
   actor and affected subjects.
4. Notify: follow organisational incident communication plan; record timeline in
   security incident records.

### 2. Suspected unauthorized privileged access

1. Immediately revoke the admin session(s) involved.
2. Review permission usage and audit trail for the admin identity and role.
3. Assess financial impact through reconciliation channels.
4. Document findings in the security incident record.

### 3. Suspected data leakage

1. Identify scope (which endpoints, which records, which time window) from logs and
   audit records; redaction must have prevented sensitive fields.
2. Contain (disable affected surfaces) without destructive action.
3. Preserve evidence; do not delete audit records.
4. Remediate and verify with security tests.

## Notes

- Audit writes must never interrupt primary operations; monitoring detects gaps.
- Security events are published to outbox (`SecurityEventOutbox`) for processing.
- Detailed diagnostics remain in restricted logs; generic production error
  responses are returned to clients.

## Verification

- See [`SECURITY-TEST-STRATEGY.md`](./SECURITY-TEST-STRATEGY.md) for detection-related
  tests (rate limits, redaction, audit).
