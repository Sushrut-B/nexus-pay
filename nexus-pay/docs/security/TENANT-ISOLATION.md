# Security — Multi-Tenant Isolation

## Model

Nexus Pay does not use a separate tenant table at the logical layer; tenancy is
expressed through authenticated user-owned hierarchies:

- `User` → `Wallet`, `PaymentIntent`, `TransactionRecord`, financial records.
- `User` → `Household` → `Group` → financial activities and members.
- `User` → `MerchantMember` → `Merchant` (merchants belong to users via membership).

## Controls

- Tenant context is established from the validated server-side authentication
  context; client-supplied tenant/user identifiers are untrusted and ownership is
  re-verified.
- Queries that access financial records are scoped by authenticated principal or
  merchant membership.
- Background jobs / workers preserve tenant context; audit metadata records actor
  and target.

## Database isolation

- Single PostgreSQL schema via Prisma; application-level scoping is the primary
  isolation mechanism.
- Phase 4 decision (see [`DECISIONS.md`](./DECISIONS.md)): Row-Level Security was
  not adopted in this phase to avoid schema/operational risk; the decision
  documents conditions under which RLS would be introduced.

## Cross-tenant leakage prevention

- No cross-tenant reads/writes were found in authenticated financial paths;
  cross-tenant joins are performed only through authenticated relationships
  (e.g. merchant scoped by membership, group scoped by membership).
- Exports, reports, downloads, caches and notifications carry user/tenant scope
  derived server-side.

## Verification

- Security tests: `tests/unit/security` (redaction, rate limits, env fail-closed),
  plus tenant-scoped service tests across feature suites (groups, households,
  merchant, support).
