# Security — Security Test Strategy & Verification

## Test layers

### Unit security tests (Phase 4)

Added under `tests/unit/security/`:

| File | Coverage |
| --- | --- |
| `env.test.ts` | Fail-closed production validation for `PASSWORD_RESET_DEV_MODE` and `TOKEN_ENCRYPTION_KEY`; dev bypass allowed outside production. |
| `redaction.test.ts` | Sensitive-key redaction at depth, suffix-based redaction, safe-field preservation. |
| `rate-limit.test.ts` | Fixed-window allow/deny, retry-after, per-key isolation. |

### Existing security-adjacent suites

- `tests/unit/observability/*` — audit redaction, structured logging integration.
- `tests/unit/resilience/*` — idempotency, retry, ledger lock.
- `tests/unit/identity-rules.test.ts` — identity/MFA/recovery rules.
- `tests/unit/fraud-engine.test.ts` — fraud gating and security audit.
- `tests/unit/support-rules.test.ts` — support scoping.
- Integration: Raftline cluster security behaviour (`tests/integration/raftline*`).

## Coverage matrix (Phase 4 requirements vs implemented tests)

| Requirement | Status |
| --- | --- |
| Missing/invalid/expired/revoked token handling | Covered by identity/session rule tests where directly unit-testable; full HTTP-level negative tests pending (see remaining risks). |
| Authorization coverage for protected endpoints | Verified by route inventory review; control routes confirmed guarded via `requireControl`; consumer/merchant ownership via service tests. |
| Multi-tenant isolation | Covered by relationship-scoped service tests; RLS follow-up pending (D4). |
| Secret hygiene | Env fail-closed unit tests; secret scan performed over tracked files. |
| Abuse protection | Rate-limit unit tests; CSRF/origin and body-cap controls implemented and covered indirectly. |
| Admin security | Permission matrix tests (control engines) + route guard verification. |

## Commands

```bash
npx vitest run tests/unit/security
npx vitest run
npx tsc --noEmit
```

## Verification results (Phase 4)

- `npx vitest run tests/unit/security` → 3 files, 11 tests, all passing.
- Full unit suite → all tests passing (see final delivery report).
- Typecheck (`apps/web`) → clean.

Security tests must not be weakened; production-only fail-closed behaviour is
asserted via environment manipulation in tests.
