# Security — Infrastructure & Deployment Posture

## Current state

- Local infrastructure: `infrastructure/docker/docker-compose.yml` provisions
  PostgreSQL 16 (local dev) and Mailpit (local dev only). No production container
  definition is committed in this repository.
- No cloud-specific IAM, Kubernetes or serverless security configuration is used by
  this project; no cloud-specific controls were introduced in Phase 4.

## Implemented hardening

- Next.js security headers via `next.config.mjs`:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - `poweredByHeader: false`
- Session cookies: httpOnly, secure (https-only), sameSite=lax.
- Middleware protection for consumer pages and Nexus Control paths.
- Admin sessions isolated from consumer sessions; control disabled by default at
  application level flag `NEXUS_CONTROL_ENABLED`.

## Residual limitations

- Container runtime policies (non-root, capabilities) require the production
  orchestrator configuration which is not part of this repository.
- Database-level isolation (RLS) documented decision pending — see
  [`DECISIONS.md`](./DECISIONS.md).
- Rate limiting is in-process; production multi-instance deployments require an
  external rate-limit store (documented decision).

## Verification

- Infrastructure-related security tests: `tests/unit/security` (env fail-closed),
  `tests/integration` cluster tests for Raftline API behaviour.
