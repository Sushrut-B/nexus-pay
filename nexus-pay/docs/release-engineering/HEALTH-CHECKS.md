# Release Engineering — Health and Readiness

## Endpoints

- `GET /healthz` — liveness. Returns `{ status: "ok", component: "nexus-pay-web", timestamp }` with `Cache-Control: no-store`. Cheap, no dependency checks.
- `GET /readyz` — readiness. Runs dependency checks (database via Prisma `SELECT 1`); returns 200 `{ status: "ok", ... }` or 503 `{ status: "unavailable", checks: [...] }`.

## Startup

- Instrumentation `register()` runs `verifyDatabaseReady` (bounded retries, 5 attempts / 2s) before starting background workers; throws (fails startup) if database unreachable.

## Security

- Health responses contain no secrets or internal stack details.

## Verification

- Unit tests: `tests/unit/release-engineering/health.test.ts`.
