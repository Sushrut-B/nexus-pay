# Security — High-Level Design (HLD)

## Objective

Establish a verifiable security boundary across the Nexus Pay web application,
the Nexus Control administrative console and the Raftline cluster integration, so
that authentication, authorization, tenant isolation and secret handling are
enforced consistently rather than incidentally.

## System context

Nexus Pay is an India-first digital wallet platform. The trust boundary spans:

1. **Browser / client** — consumer web app (`apps/web`) and admin console UI.
2. **Next.js server runtime** — middleware, route handlers, server-side services.
3. **Persistence** — PostgreSQL via Prisma (`packages/database`).
4. **Raftline cluster** — five-node Java Raft consensus system accessed over HTTP.
5. **External providers** — payment, billing, fraud, support, etc. integrations.

## Trust boundaries

```
Browser (untrusted)
   │  TLS
   ▼
Next.js edge / server (middleware → route handlers → services)
   │  trusted server context (session cookie, server-side auth context)
   ▼
PostgreSQL (Prisma client; app-scoped tenancy)
   │  internal network / API key
   ▼
Raftline cluster (API-key authenticated)
```

### Boundary rules

- Untrusted input crosses only at: HTTP request parsing, validation, middleware,
  provider callbacks/webhooks, admin console posts.
- Server-side authentication context is the only source of principal identity
  (`getAuthenticatedUser`, `getAuthenticatedAdmin`). Client-supplied
  `userId` / `accountId` / `walletId` / `merchantId` values are treated as
  untrusted and ownership is re-verified server-side.
- Admin console is a distinct trust domain: separate cookie namespace
  (`np_control_session`), separate session store (`AdminSession`), separate audit
  trail (`AdminAuditLog`), permission matrix, and rate limiting.
- Raftline is a financial-system boundary: writes are authenticated via API key,
  and the ledger remains authoritative for committed settlements.

## Security domains

1. **Authentication** — see [`AUTHENTICATION.md`](./AUTHENTICATION.md).
2. **Authorization** — see [`AUTHORIZATION.md`](./AUTHORIZATION.md).
3. **Tenant isolation** — see [`TENANT-ISOLATION.md`](./TENANT-ISOLATION.md).
4. **Secret management** — see [`SECRET-MANAGEMENT.md`](./SECRET-MANAGEMENT.md).
5. **Infrastructure posture** — see [`INFRASTRUCTURE-SECURITY.md`](./INFRASTRUCTURE-SECURITY.md).
6. **Threat model** — see [`THREAT_MODEL.md`](./THREAT_MODEL.md).

## Architectural decisions

- No new authentication framework introduced in Phase 4; the existing custom
  session, MFA, recovery and admin systems were strengthened in place.
- Least privilege applied to admin roles via explicit permission matrix instead of
  ad-hoc role checks.
- Fail-closed production configuration validation introduced.

Full trade-offs: [`DECISIONS.md`](./DECISIONS.md).
