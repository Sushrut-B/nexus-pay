# Release Engineering — Artifact Management

## Immutable artifact strategy (Phase 5)

- Source commit → CI verification → Docker image → GHCR publication → digest → promotion.
- Release tag convention: `nexus-pay-v<semver>`.
- Image tags produced by release workflow:
  - `X.Y.Z` and `X.Y` from semver.
  - `sha-<full-commit-sha>` from commit.
- Image digest recorded via `docker/metadata-action` output.

## Environment promotion

- Same digest promoted across dev/staging/prod by construction (single artifact built once per tag).
- Runtime config external to image (`DATABASE_URL`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `NEXUS_*`, etc.).
- No environment-specific rebuild for promotion.

## Current limitations

- Live staging/production deployment execution and registry push with real credentials require infrastructure access not available in this environment.

## Rollback linkage

- Rollback restores the previous immutable image digest; see [ROLLBACK-RUNBOOK](ROLLBACK-RUNBOOK.md).
