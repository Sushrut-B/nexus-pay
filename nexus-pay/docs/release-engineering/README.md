# Release Engineering — Nexus Pay

Phase 5 of the engineering hardening programme established the **reproducible build, automated quality gate and rollback discipline** capability for Nexus Pay, complementing the earlier reliability, data-integrity, observability, security and delivery-hardening phases.

## Objective

Build once, verify the exact artifact, promote that same artifact across environments, and provide a tested recovery path if deployment fails.

## Implemented scope

- Reproducible production build (`next build` with `output: "standalone"`), pinned toolchain (`pnpm@11.8.0`, Node 22, lockfile).
- Multi-stage production Docker image (`apps/web/Dockerfile`) + `.dockerignore`.
- GitHub Actions CI quality gates (lint, typecheck, unit tests, production build).
- GitHub Actions release workflow publishing immutable versioned images to GitHub Container Registry on `nexus-pay-v*` tags.
- Health endpoints: `GET /healthz` (liveness), `GET /readyz` (readiness incl. database).
- Fail-fast startup database readiness verification.
- Documentation and tracked issue set for release engineering.

## Documentation index

- [HLD](HLD.md) — build, artifact and deployment architecture.
- [LLD](LLD.md) — detailed implementation behaviour.
- [BUILD-STANDARDS](BUILD-STANDARDS.md) — reproducible build requirements.
- [CI-CD](CI-CD.md) — pull request and release workflows.
- [ARTIFACT-MANAGEMENT](ARTIFACT-MANAGEMENT.md) — versioning, registry, promotion.
- [ENVIRONMENT-CONFIGURATION](ENVIRONMENT-CONFIGURATION.md) — environment separation and startup validation.
- [HEALTH-CHECKS](HEALTH-CHECKS.md) — liveness, readiness and startup behaviour.
- [DEPLOYMENT-STRATEGY](DEPLOYMENT-STRATEGY.md) — promotion and progressive delivery.
- [MIGRATION-COMPATIBILITY](MIGRATION-COMPATIBILITY.md) — database compatibility.
- [QUEUE-COMPATIBILITY](QUEUE-COMPATIBILITY.md) — background job compatibility.
- [ROLLBACK-RUNBOOK](ROLLBACK-RUNBOOK.md) — rollback procedure.
- [BACKUP-RESTORE](BACKUP-RESTORE.md) — backup and restore expectations.
- [TEST-STRATEGY](TEST-STRATEGY.md) — verification coverage.
- [DECISIONS](DECISIONS.md) — architecture decision record.

## Baseline status

- No container registry, CI/CD system, deployment platform or orchestration had been previously verified in this repository at the start of Phase 5.
- Phase 5 delivered the source-side controls: reproducible build definition, production image definition, CI quality gates, release artifact publication pipeline definition, health/readiness endpoints, startup readiness verification, and documentation.
- Live deployment execution, GHCR publishing with real credentials, staging/production deployment, and canary/blue-green rollout remain platform/ops actions that require infrastructure access not available in this environment.

## Related

- Security: [docs/security](../security/README.md)
- Observability: [docs/observability](../observability/README.md)
- Reliability: [docs/reliability](../reliability/README.md)
