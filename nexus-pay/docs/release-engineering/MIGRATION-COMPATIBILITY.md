# Release Engineering — Database Migration Compatibility

## Current state

- Prisma migrations under `packages/database/prisma/migrations` (latest: `20261205000000_data_integrity_constraints`).
- Migration commands: `pnpm db:generate`, `pnpm db:migrate` (dev), `pnpm db:deploy` (production), `pnpm db:reset`.

## Phase 5 position

- No destructive automatic migration execution added during startup (`prisma migrate deploy` is explicit/operator-driven; no auto-destructive startup migrations).
- Documented expand-contract approach followed for schema evolution (baseline from earlier data-integrity phase).

## Rollback compatibility

- Application rollback does not automatically reverse DB changes; forward-compatible releases preferred; irreversible changes require forward-fix strategy (see DECISIONS).

## Verification

- Migration files reviewed in earlier data-integrity phase; integration tests gated by env flags.
