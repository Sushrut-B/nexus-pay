# Release Engineering — Decisions (Phase 5)

## D1 — Next.js standalone output for production runtime artifact

- **Decision**: enable `output: "standalone"` in `apps/web/next.config.mjs`.
- **Rationale**: minimal production image without dev dependencies.
- **Trade-off**: build output shape changed; verified via production build.

## D2 — Multi-stage Dockerfile with pinned base and non-root runtime

- **Decision**: `apps/web/Dockerfile` (node:22-alpine, corepack pnpm, frozen lockfile, deps→builder→runner, `USER node`).

## D3 — GitHub Actions CI with fail-closed gates

- **Decision**: `.github/workflows/ci.yml` runs lint (max-warnings=0), typecheck, unit tests, build on PR + main.

## D4 — GitHub Actions release workflow to GHCR

- **Decision**: `.github/workflows/release.yml` publishes semver + sha tags on `nexus-pay-v*` tags.

## D5 — Health/readiness implementation via shared check runner

- **Decision**: `lib/operations/health.ts` with injectable checks; `/healthz` liveness, `/readyz` readiness (database).

## D6 — Fail-fast startup database readiness

- **Decision**: instrumentation verifies DB readiness (bounded retries) before worker bootstrap; fails startup otherwise.

## Open follow-ups

- Docker base image digest pinning; SBOM generation; live staging/production deployment; canary/blue-green.
