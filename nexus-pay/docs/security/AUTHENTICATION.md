# Security — Authentication & Session Lifecycle

## Overview

Consumer authentication uses server-side opaque sessions. There is no
custom JWT/JWE implementation; tokens are random opaque values whose SHA-256
HMAC digest is stored.

## Flow

1. **Credential verification** — Argon2id password verification; unknown-account
   attempts use a precomputed Argon2id dummy hash to equalise timing.
2. **MFA** — optional TOTP challenge (5-minute TTL) or recovery-code path; step-up
   grants for sensitive operations (10-minute TTL).
3. **Session issuance** — opaque token (32 random bytes, base64url), stored only as
   HMAC-SHA256 hash; TTL from `SESSION_TTL_HOURS` (24) or `SESSION_REMEMBER_ME_DAYS`
   (30); cookie `np_session` httpOnly, secure (https-only via `APP_URL`), sameSite=lax.
4. **Session validation** — lookup by token hash, check expiry and revocation.
5. **Revocation** — current session revocation and admin-driven revocation lists.
6. **Audit** — login success/failure, logout, password reset, MFA events.

## Security properties

- Tokens are unguessable (256-bit entropy) and stored hashed.
- Timing-safe comparisons for token equality (`safeEqual` with `timingSafeEqual`).
- Cookie flags: httpOnly, secure (https), sameSite=lax.
- Session expiry enforced server-side; remember-me uses longer TTL.
- Login abuse protection: per-IP and per-account rate limits, generic failure
  responses, audit events, MFA, step-up.

## Password reset

- Reset tokens are random, TTL-bounded (30 min), stored hashed.
- Development-only response of reset link behind `PASSWORD_RESET_DEV_MODE`; this
  flag is **fail-closed in production** (Phase 4: startup validation rejects
  production configuration where it is enabled).

## Admin authentication

- Separate cookie (`np_control_session`), separate session table, Argon2id
  bootstrap admin from env, session TTL `NEXUS_CONTROL_ADMIN_SESSION_HOURS`.
- See [`AUTHORIZATION.md`](./AUTHORIZATION.md) for the permission matrix.

## Verification

- `tests/unit/security/env.test.ts` — production fail-closed validation.
- Fraud / identity rule tests: `tests/unit/identity-rules.test.ts`,
  `tests/unit/fraud-engine.test.ts`.
