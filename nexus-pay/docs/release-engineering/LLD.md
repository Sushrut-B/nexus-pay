# Release Engineering — Low-Level Design (LLD)

## Build

- Toolchain: pnpm 11.8.0 (`packageManager`), Node 22, lockfile `pnpm-lock.yaml`.
- Production build: `pnpm --filter @nexus/web build` (Next.js, `output: "standalone"`).
- Docker: multi-stage `apps/web/Dockerfile` (deps → builder → runner); runtime image `node:22-alpine`, non-root user, env-injected config, port 3000, command `node apps/web/server.js`.

## CI (`.github/workflows/ci.yml`)

- Triggers: PR + push to `main`.
- Steps: checkout → pnpm setup → Node 22 (pnpm cache) → `pnpm install --frozen-lockfile` → `pnpm --filter @nexus/web lint` → `pnpm --filter @nexus/web typecheck` → `pnpm test:unit` → `pnpm --filter @nexus/web build`.
- Fail semantics: failing any step fails workflow; no `continue-on-error`.
- Integration/E2E tests intentionally not in CI (require external DB/raftline); see test strategy.

## Release (`.github/workflows/release.yml`)

- Trigger: push of tag `nexus-pay-v*`.
- Permissions: `contents: write`, `packages: write`.
- Steps: checkout → buildx → GHCR login → metadata (semver + sha tags, digest) → build-push-action (cache via GHA) → digest export.

## Runtime controls

- `GET /healthz` → liveness (`ok`).
- `GET /readyz` → readiness (database check); 200 ok / 503 unavailable.
- Startup: instrumentation verifies database readiness with bounded retries before starting workers; fails process if unavailable.
- Env: fail-fast Zod validation (`apps/web/lib/env.ts`).

## Out of scope for this phase

- Live staging/production deployment execution and canary/blue-green automation (platform access).
