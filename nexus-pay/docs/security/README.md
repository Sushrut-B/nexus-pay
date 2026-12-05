# Security — Nexus Pay

Phase 4 of the engineering hardening programme delivered the **least-privilege security, secret hygiene and multi-tenant isolation** layer for Nexus Pay, complementing the earlier reliability-hardening (observability) and data-integrity phases.

This directory documents the security architecture **as implemented**, not as a proposal.

## Scope

- Consumer authentication and session security (`apps/web`).
- Authorization and resource ownership (`apps/web/lib/auth`, `apps/web/lib/merchant`, `apps/web/lib/control`).
- Multi-tenant isolation boundaries (`apps/web/lib`, Prisma schema relationships).
- Secret storage, injection and rotation (`apps/web/lib/env.ts`, `.env.example`, `apps/web/lib/security`).
- Infrastructure and deployment security posture (`infrastructure/docker`, Next.js hardening).
- Nexus Control administrative security (`apps/web/lib/control`, `apps/web/app/api/control`).
- Raftline integration boundaries (`RAFTLINE_*` configuration, API-key authenticated cluster API).
- Security testing (`tests/unit/security`, existing fraud/identity/observability suites).

## Implemented control summary

| Domain | Control | Implementation |
| --- | --- | --- |
| Authentication | Opaque server-side sessions with HMAC-SHA256 hashed tokens, Argon2id password hashing, TOTP MFA, step-up grants, password recovery, session revocation | `apps/web/lib/auth/session.ts`, `service.ts`, `apps/web/lib/security/*`, `apps/web/lib/identity/*` |
| Authorization | Central route guards + permission matrix for Nexus Control (`requireControl(permission)`) | `apps/web/lib/auth/guards.ts`, `apps/web/lib/merchant/api-guard.ts`, `apps/web/lib/control/api-guard.ts` |
| Tenant isolation | Ownership resolved from authenticated principal; merchant membership checks; user-scoped financial records | Prisma relations (`User`, `Wallet`, `PaymentIntent`, `TransactionRecord`, `Merchant`, `MerchantMember`, `Household`, `Group`, ...) |
| Abuse protection | CSRF double-submit + same-origin checks, fixed-window rate limits, 64 KB request body cap, generic error responses | `apps/web/lib/api/csrf.ts`, `rate-limit.ts`, `request.ts`, `response.ts`, `apps/web/lib/api/logger.ts` |
| Secret hygiene | Env validation with fail-closed production defaults, redaction in logs/audit, secret scanning of tracked files | `apps/web/lib/env.ts`, `apps/web/lib/resilience/logger.ts`, `apps/web/lib/observability/audit.ts`, `.env.example`, `.gitignore` |
| Network / headers | Security headers, no powered-by header, httpOnly secure cookies | `apps/web/next.config.mjs`, `apps/web/middleware.ts`, `apps/web/lib/auth/session.ts` |
| Audit | Customer + admin audit trails, fraud security audit events, redacted metadata | `apps/web/lib/audit.ts`, `apps/web/lib/control/audit.ts`, `apps/web/lib/fraud/audit-service.ts`, `apps/web/lib/observability/audit.ts` |
| Observability integration | Structured JSON logs, redaction, tracing context, golden signals, alerts | `apps/web/lib/observability/*`, `apps/web/lib/resilience/logger.ts`, `apps/web/app/control/observability/*` |

## Related documentation

- [`HLD.md`](./HLD.md) — high-level security architecture and trust boundaries.
- [`LLD.md`](./LLD.md) — route, service and data level security controls.
- [`AUTHENTICATION.md`](./AUTHENTICATION.md) — authentication and session lifecycle.
- [`AUTHORIZATION.md`](./AUTHORIZATION.md) — roles, permissions and ownership.
- [`TENANT-ISOLATION.md`](./TENANT-ISOLATION.md) — tenant context and isolation.
- [`SECRET-MANAGEMENT.md`](./SECRET-MANAGEMENT.md) — secrets storage, injection and rotation.
- [`INFRASTRUCTURE-SECURITY.md`](./INFRASTRUCTURE-SECURITY.md) — container, database and deployment posture.
- [`THREAT_MODEL.md`](./THREAT_MODEL.md) — threats, attack surfaces and residual risks.
- [`SECURITY-TEST-STRATEGY.md`](./SECURITY-TEST-STRATEGY.md) — security test cases and results.
- [`INCIDENT-RESPONSE.md`](./INCIDENT-RESPONSE.md) — incident handling procedures.
- [`DECISIONS.md`](./DECISIONS.md) — architecture decision record.

## Baseline status

The Phase 4 security baseline was produced by inspecting the real implementation
before changes:

- All 142 Nexus Control API routes are protected by `requireControl(...)` except the
  public control login route; the middleware additionally gates control paths.
- Consumer API routes rely on authenticated guards; ownership is resolved from the
  authenticated principal (never from unvalidated client identifiers alone).
- Known remediation completed in this phase: fail-closed production environment
  validation, production token-encryption-key requirement, expanded middleware
  protection coverage for consumer modules, `.env.*` gitignore coverage.

Remaining risks and follow-ups are tracked in [`THREAT_MODEL.md`](./THREAT_MODEL.md) and
[`DECISIONS.md`](./DECISIONS.md).
