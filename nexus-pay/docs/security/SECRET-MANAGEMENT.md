# Security — Secret Management

## Inventory of required secrets

| Secret | Purpose | Storage |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection | Environment (runtime) |
| `AUTH_SECRET` | HMAC session/reset tokens, signing input | Environment (runtime), min 32 chars |
| `TOKEN_ENCRYPTION_KEY` | AES-256-GCM encryption of provider tokens/evidence | Environment (runtime); **required in production** (Phase 4 fail-closed) |
| `ADMIN_BOOTSTRAP_EMAIL` / `USERNAME` / `PASSWORD` | Bootstrap super admin | Environment only, never defaults |
| `RAFTLINE_API_KEY` | Cluster API authentication | Environment (runtime), optional |
| `SMTP_*` / `MAIL_FROM` | Transactional email | Environment (runtime), optional |
| Provider keys / webhook secrets | Third-party integrations | Environment (runtime) |

## Controls

- Secrets are never hardcoded; `.env.example` contains placeholders only.
- `.gitignore` covers `.env`, `.env.*`, `.env.local`, `.env.*.local` (with
  `!.env.example` exception).
- Application startup validates the environment via Zod schema and **fails closed**
  when mandatory production security configuration is missing:
  - `PASSWORD_RESET_DEV_MODE` must be `false` in production.
  - `TOKEN_ENCRYPTION_KEY` must be set in production (no silent derivation from
    `AUTH_SECRET` in production).
- Token encryption key derivation from `AUTH_SECRET` exists only outside production.
- Redaction applied in structured logs and audit metadata (`redact`).
- No secrets found committed in tracked source files during Phase 4 scan
  (patterns for API keys, private keys, tokens were scanned; no live credentials
  identified). Any credential exposure must be treated as compromised and rotated.

## Rotation

- `AUTH_SECRET` rotation: requires re-issuing sessions/reset tokens; coordinate
  with session invalidation procedures.
- `TOKEN_ENCRYPTION_KEY`: rotation requires re-encryption of stored secrets;
  coordinate with provider token operational runbook.
- Database credentials, Raftline API key, provider keys, webhook secrets:
  environment-level rotation via secret store; no hardcoded fallbacks.

## Emergency revocation

- Admin sessions: revocation endpoints / admin-driven session revocation.
- Consumer sessions: revocation flows and security event outbox.
- Internal service tokens: immediate revocation at identity provider / secret store.

See [`INCIDENT-RESPONSE.md`](./INCIDENT-RESPONSE.md).
