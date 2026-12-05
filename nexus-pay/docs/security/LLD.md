# Security — Low-Level Design (LLD)

This document describes the implemented security controls at route, service and
data level. It reflects the code as delivered in Phase 4.

## Authentication boundaries

| Boundary | Mechanism | Detail |
| --- | --- | --- |
| Consumer session | Opaque token (`np_session`), 32-byte random, HMAC-SHA256 hashed at rest, TTL 24h / 30d remember-me, httpOnly + secure + sameSite=lax | `apps/web/lib/auth/session.ts` |
| Customer password | Argon2id (19 MiB, t=2, p=1, 32-byte digest) + Argon2id dummy hash for unknown accounts | `apps/web/lib/security/passwords.ts` |
| MFA | TOTP (otplib RFC 6238), challenge TTL 5 min, recovery codes | `apps/web/lib/identity/mfa-service.ts`, `recovery-service.ts` |
| Step-up | StepUpGrant TTL 10 min, gated by security service | `apps/web/lib/identity/*` |
| Admin session | Opaque token (`np_control_session`), hashed at rest, TTL `NEXUS_CONTROL_ADMIN_SESSION_HOURS` (8), httpOnly + secure + sameSite=lax | `apps/web/lib/control/auth.ts` |
| Bootstrap admin | Env-only (`ADMIN_BOOTSTRAP_*`), Argon2id hashed, no defaults shipped | `apps/web/lib/control/auth.ts` |

## Route-level controls

### Consumer API

- Protected by authenticated user context; unauthenticated → `401 AUTHENTICATION_ERROR`.
- Mutations additionally require: same-origin check, CSRF double-submit token,
  JSON body cap (64 KB), rate limit, Zod validation, structured error handling.
- Ownership: financial reads/writes resolve through authenticated user id
  (e.g. `getPaymentView(id, auth.user.id)`), never through unvalidated client ids.
- Support case access is user-scoped (`getCase(auth.user.id, id)`).

### Merchant API

- Merchant-scoped routes require authenticated user linked to a merchant via
  `MerchantMember` with `removedAt = null`; write operations scoped to merchant.

### Nexus Control API

- All control routes (except public control login) require `requireControl(permission)`.
- Mutations additionally require CSRF, body cap, rate limits; privileged writes
  audited (`withRequest` attaches admin context to audit records).
- Chaos: separate permissions `chaos:write` (inject), `chaos:heal`, `chaos:read`.

### Public-by-design surfaces

- Auth flows (login/register/forgot/reset/MFA verify), provider webhooks, checkout
  and subscribe tokens, merchant QR routes, recovery-completion flows,
  `v1/merchant/orders` (merchant-authenticated surface documented separately).
- Public surfaces are rate limited and/or token-validated; auth flows return generic
  responses to avoid account enumeration.

## Service-level controls

- Fraud security decisions written to append-only `SecurityAuditEvent`
  (`securityAudit`), never blocking on audit failure.
- Customer mutations audited via `AUDIT_ACTIONS` in `apps/web/lib/audit.ts`.
- Admin privileged actions audited via `apps/web/lib/control/audit.ts`.
- Error handling: `ApiError` with error categories; unknown errors → structured
  log + generic response (no stack traces in production responses).

## Data-level controls

- Token storage: only hashes persisted (HMAC-SHA256); opaque tokens never stored.
- Encryption at rest of provider tokens / evidence: AES-256-GCM via
  `TOKEN_ENCRYPTION_KEY` (required in production; derived from `AUTH_SECRET`
  only outside production).
- Passwords: Argon2id hashes; dummy hash for timing equalisation.
- Audit metadata: redacted before persistence (`redact`).

## Middleware boundaries

- `PROTECTED_PREFIXES` (consumer pages) and control path gate (`/control`,
  `/api/control/*` except login) enforced in `apps/web/middleware.ts`.
- Phase 4 extended the consumer protection set with previously uncovered modules
  (accounts, bill-payments, budgets, calendar, credit, finance, global-finance,
  insights, insurance, investments, merchant, merchant-qr, pay-link, savings,
  scheduled, security, statements, subscriptions, support, tax, travel).

## Verification pointers

- Unit security tests: `tests/unit/security/`.
- Observability/audit/redaction tests: `tests/unit/observability/`, `tests/unit/resilience/`.
