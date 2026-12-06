# Release Engineering — High-Level Design (HLD)

## Objective

Establish an immutable, reproducible and verifiable release engineering process.

## System context

- Frontend + API runtime: Next.js 15 (`apps/web`, pnpm workspace, `@nexus/*` packages).
- Database: PostgreSQL via Prisma (`packages/database`), migrations under `prisma/migrations`.
- Consensus/financial runtime: Raftline (Java 21, Maven multi-module) reached over HTTP.
- Background execution: in-process worker bootstrap (`apps/web/instrumentation.ts`), no external queue.
- Registry/deployment platform: not previously present in-repo; Phase 5 introduced GitHub Container Registry based artifact flow.

## Architecture

```
Git (commit SHA) -> CI (lint/typecheck/unit/build) -> Docker build (immutable) -> GHCR image
                                                                                    |
                                                                              staging  |  production
                                                                                    |  same digest
                                                                                    v
                                              /healthz + /readyz -> smoke -> promote
```

## Build once, promote everywhere

- Release tag convention: `nexus-pay-v<semver>` (existing tag: `nexus-pay-v1.0.0`).
- Image tags: semver (`X.Y.Z`, `X.Y`), commit SHA; digest recorded by workflow.
- Configuration external to image (env validation via `apps/web/lib/env.ts`).

## Boundaries

- Untrusted: PRs execute CI only; release workflow runs on tag.
- Trusted: release workflow (tag push) holds `packages: write`.
- Financial authority remains Raftline; rollback never mutates authoritative balances directly.

## Decisions

See [DECISIONS](DECISIONS.md).
