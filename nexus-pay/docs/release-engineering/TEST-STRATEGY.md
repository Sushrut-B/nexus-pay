# Release Engineering — Test Strategy

## Implemented tests

- `tests/unit/release-engineering/health.test.ts` — liveness/readiness aggregation and failure handling.
- `tests/unit/security/*` — fail-closed env, redaction, rate limits (security regression gates).

## CI gates mapped

- Lint → typecheck → unit tests → production build (PR and release).
- Release tag trigger runs build/publish only after merge to `main`.

## Not in CI (external dependency required)

- Integration tests (`tests/integration`) require DB/raftline via env flags.
- E2E tests require running stack.

## Verification status

- Local: security tests 11/11 pass; release-engineering health tests 3/3 pass.
- Full unit suite and typecheck and build to be re-run before final commit.
