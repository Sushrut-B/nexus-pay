# Security — Architecture Decision Record (Phase 4)

## D1 — Keep the existing custom authentication stack

- **Decision**: Phase 4 strengthened the existing opaque-session / Argon2id / TOTP /
  admin-session implementation instead of introducing a new identity framework.
- **Rationale**: No new dependencies or frameworks were added; the existing stack
  already met the functional requirements and introducing a framework would risk
  breaking financial workflows.
- **Trade-off**: Custom code must be maintained; future migration to a managed
  provider still possible.

## D2 — Fail-closed production environment validation

- **Decision**: Application startup fails when mandatory production security
  configuration is missing or unsafe:
  - `PASSWORD_RESET_DEV_MODE` must be `false` in production.
  - `TOKEN_ENCRYPTION_KEY` must be set in production.
- **Rationale**: Dev-only bypasses must never be reachable in production; silent
  secret fallbacks undermine the secret-hygiene baseline.

## D3 — Token encryption key provisioning

- **Decision**: `TOKEN_ENCRYPTION_KEY` is required in production; the fallback
  derivation from `AUTH_SECRET` applies only outside production.
- **Rationale**: A dedicated key enables independent rotation and avoids shared
  key reuse; production must not silently share keys.

## D4 — Tenant isolation via relationships, not database RLS (yet)

- **Decision**: Phase 4 documented application-level tenancy (user/household/
  merchant relationship scoping) and did not introduce PostgreSQL Row-Level
  Security in the same phase.
- **Rationale**: Avoiding unnecessary schema changes; RLS adoption documented as a
  follow-up with migration plan requirements.

## D5 — In-process rate limiting

- **Decision**: Fixed-window rate limiting implemented in-process; accepted for
  current single-instance deployment; multi-instance deployments require an
  external store.

## D6 — Explicit admin permission matrix

- **Decision**: Admin roles are explicit permission sets mapped in code; no ad-hoc
  role checks; separation of duties between fraud/support/security roles where
  applicable.

## D7 — Redaction before persistence/logging

- **Decision**: Central redaction layer applied to structured logs and audit
  metadata before persistence.

## Open follow-ups

- External rate-limit store for multi-instance deployments.
- Container runtime / orchestration security policies (non-root, capabilities).
- PostgreSQL RLS adoption path.
- MFA enablement in production.
