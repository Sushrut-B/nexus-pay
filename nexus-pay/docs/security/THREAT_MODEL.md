# Security — Threat Model

## Scope and assumptions

- Threat model covers the Nexus Pay web application, Nexus Control admin
  console, Raftline integration and local infrastructure in this repository.
- Assumed deployment: single-region, single logical trust domain for the app tier;
  cloud IAM not used by this project (no cloud-specific configuration introduced).
- Assumed threat actors: anonymous internet user, credential-stuffing attacker,
  insider operator, malicious merchant, compromised provider integration,
  compromised admin account.

## Attack surfaces

| Surface | Exposure | Primary mitigations |
| --- | --- | --- |
| Consumer auth endpoints | Public (rate limited, generic failures) | Brute-force rate limits, Argon2id + dummy hash, audit events, generic reset responses |
| Consumer API data endpoints | Authenticated | Route guards, ownership checks, body caps, CSRF, rate limits, structured/redacted logging |
| Admin control API | Authenticated admin session + permission | `requireControl(permission)`, control session cookie, control rate limits, admin audit |
| Chaos / cluster endpoints | Authenticated admin + permission | `chaos:write` / `chaos:heal` / `chaos:read` permissions, chaos disabled by default |
| Webhooks (provider → Nexus Pay) | Public by design, signature-validated | Provider callback validation, idempotency, fraud security audit |
| Checkout / payment-link tokens | Signed, expiring, single-use | HMAC-signed tokens, TTL, consumption checks |
| Raftline cluster API | API key + leader routing | API key auth, timeouts, leader cache |
| Storage of secrets | Server env | Fail-closed production validation, redaction, gitignore |

## Threat catalogue and mitigations

| Threat | Category | Mitigation | Status |
| --- | --- | --- | --- |
| Credential theft / brute force on login | Tampering / DoS | Argon2id, dummy-hash equalisation, per-IP and per-account rate limits, generic errors, MFA, step-up | Mitigated |
| Session theft / fixation | Spoofing | Opaque tokens, hashed token storage, httpOnly + secure + sameSite cookie flags, expiry, revocation | Mitigated |
| Stolen admin session / privilege abuse | Spoofing / Elevation | Admin session rotation, revocation, permission matrix, audit trail, control rate limits | Mitigated |
| Cross-site request forgery | Tampering | Double-submit CSRF cookie + header, same-origin checks | Mitigated |
| IDOR / cross-user data access | Information disclosure | Ownership resolved from authenticated principal, resource-scoped queries | Mitigated (see [`AUTHORIZATION.md`](./AUTHORIZATION.md)) |
| Cross-tenant data access | Information disclosure | User/household/merchant relationship scoping, authenticated-principal resolution | Mitigated (see [`TENANT-ISOLATION.md`](./TENANT-ISOLATION.md)) |
| Secret leakage via logs/errors | Information disclosure | Redaction layer, structured JSON logs, generic production errors | Mitigated |
| Privileged action without audit | Accountability | Customer + admin + fraud security audit events, redacted metadata | Mitigated |
| Chaos / destructive admin action | Elevation / DoS | Permission-scoped chaos endpoints, disabled by default, rate limited | Mitigated |
| Provider webhook spoofing | Spoofing | Signature validation, idempotency, dead-letter handling | Mitigated |
| Insiders with production access | Elevation | Least-privilege admin roles, session scoping, audit | Partial (operational process) |

## Residual risks

- In-process rate limiting is per instance; horizontal scaling requires an
  external store for shared limits.
- PostgreSQL Row-Level Security was not adopted in this phase (documented decision);
  isolation currently relies on application-level relationship checks.
- No container runtime / orchestration policy beyond the local compose file in the
  repository; production hardening (non-root containers, capabilities) is an
  infrastructure-level follow-up.
- MFA enrolment disabled by default (`NEXUS_SECURITY_MFA_ENABLED=false`); enabling
  is an operational decision with user-impact analysis.

See [`INCIDENT-RESPONSE.md`](./INCIDENT-RESPONSE.md) for handling procedures.
