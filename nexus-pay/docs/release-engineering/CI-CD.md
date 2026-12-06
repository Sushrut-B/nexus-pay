# Release Engineering — CI/CD

## Pull request gates (`.github/workflows/ci.yml`)

Required checks before merge to `main`:

1. Lint: `pnpm --filter @nexus/web lint` (ESLint, `--max-warnings=0`).
2. Typecheck: `pnpm --filter @nexus/web typecheck`.
3. Unit tests: `pnpm test:unit`.
4. Production build: `pnpm --filter @nexus/web build`.

Behaviour:

- Any failing step fails the workflow.
- No step uses `continue-on-error`.
- Concurrency group cancels superseded runs on same ref.

## Release pipeline

`.github/workflows/release.yml` on tag `nexus-pay-v*`:

1. Build and publish image to `ghcr.io/<owner>/<repo>` with semver + `sha-<commit>` tags and digest.
2. Export image digest to job output.

## Security posture

- PR workflows: `permissions: contents: read` only.
- Release workflow: `contents: write`, `packages: write` only for tag-triggered runs.
- No production secrets passed to PR workflows.

## Out of scope

- Branch protection rules could not be verified from this environment; administrator action required (see docs).
