# Release Engineering — Build Standards

## Reproducible build requirements (Phase 5)

- Runtime: Node.js 22 (Docker base `node:22-alpine`, CI `node-version: 22`).
- Package manager: pnpm 11.8.0 pinned via `packageManager`.
- Lockfile: `pnpm-lock.yaml`; CI uses `pnpm install --frozen-lockfile`.
- Build: `next build` with `output: "standalone"`.
- Source: Git commit SHA; image tags include semver and `sha-<commit>`.

## Determinism notes

- Next.js production builds are cached via CI GHA cache; clean install path validated by CI.
- Docker build uses `# syntax=docker/dockerfile:1`.

## Non-deterministic / follow-up items

- Base image digest pinning (`node:22-alpine` tag → digest) is a follow-up for stricter supply-chain reproducibility.
- SBOM generation via buildx provenance/SBOM is a follow-up (workflow metadata action supports it; not enabled in Phase 5).

## Secrets in artifacts

- `.dockerignore` excludes `.env*`, node_modules, .next, tests, docs.
- Build does not receive secret arguments.
