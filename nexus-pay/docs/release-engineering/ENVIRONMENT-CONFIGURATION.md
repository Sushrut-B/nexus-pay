# Release Engineering — Environment Configuration

## Current state

- Env validation: `apps/web/lib/env.ts` (Zod schema, fail-closed on invalid).
- Phase 5 additions: startup database readiness verification (bounded retries).

## Production fail-fast requirements implemented

- Mandatory production configuration validation (Phase 4: `PASSWORD_RESET_DEV_MODE`, `TOKEN_ENCRYPTION_KEY`).
- Startup DB readiness check (`verifyDatabaseReady`) before worker bootstrap.

## Secrets handling

- Secrets via runtime environment; `.env.example` placeholders; `.gitignore` covers `.env.*`.
- No secrets in image (dockerignore) or build args.

## Follow-ups

- Managed secret store integration; external secrets for CI release jobs.
