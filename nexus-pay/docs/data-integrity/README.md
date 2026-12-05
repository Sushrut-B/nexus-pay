# Data integrity, schema contracts & safe migrations

This directory documents the data-integrity engineering-hardening phase for Nexus Pay. It complements the existing reliability-hardening phase (`docs/reliability/`) covering timeouts, idempotency, backpressure, retries, and failure recovery.

## Scope

This phase focuses exclusively on:

- Runtime schema validation at every untrusted system boundary
- Versioned API, event, webhook, and background-job contracts
- Safe, zero-downtime database migrations (expand-and-contract)
- Transactional correctness for financial and business operations
- Database constraints and indexes that enforce invariants
- Concurrency and migration-interruption edge cases

It does **not** add product features or change the UI.

## Navigation

| Document | Contents |
| --- | --- |
| [HLD.md](./HLD.md) | Versioned contracts, system boundaries, compatibility strategy, migration architecture |
| [LLD.md](./LLD.md) | Runtime validation, transaction boundaries, constraints, indexes, migration implementation |
| [API-CONTRACTS.md](./API-CONTRACTS.md) | API versioning, request/response compatibility, deprecation rules |
| [EVENT-SCHEMAS.md](./EVENT-SCHEMAS.md) | Event versioning, webhook contracts, compatibility |
| [MIGRATION-STRATEGY.md](./MIGRATION-STRATEGY.md) | Expand-and-contract process, backfills, rollback, recovery |
| [DATA-INTEGRITY.md](./DATA-INTEGRITY.md) | Database invariants, constraints, authoritative data sources |
| [QUERY-INDEX-REVIEW.md](./QUERY-INDEX-REVIEW.md) | Measured query patterns and indexing decisions |
| [TEST-STRATEGY.md](./TEST-STRATEGY.md) | Contract, migration, concurrency, and integrity testing |
| [DECISIONS.md](./DECISIONS.md) | Architecture decisions and trade-offs |
| [BASELINE.md](./BASELINE.md) | Pre-implementation assessment of schema risks, contract gaps, and weaknesses |

## Where the controls live

- `apps/web/lib/contract/validation.ts` — `validatePayload`, `safeValidatePayload`, money/timestamp validation,
  null/empty distinction (`inspectField`), versioned event validation (`validateVersionedEvent`)
- `packages/database/prisma/schema.prisma` — Prisma schema with financial models (`Wallet`, `PaymentIntent`,
  `FundingOperation`, `TransactionRecord`, `ScheduledPaymentExecution`, `MerchantWebhookDelivery`,
  `BillPaymentIntent`, `IdempotencyKey`, …)
- `packages/database/prisma/migrations/` — migration SQL, including
  `20261205000000_data_integrity_constraints` for additive CHECK constraints
- `packages/database/src/index.ts` — `withFinancialTransaction` with bounded timeouts; `disconnectDatabase`
- `apps/web/lib/payments/ledger-lock.ts` — advisory ledger locks; Raftline calls outside DB transactions
- `packages/validation/src/index.ts` — zod schemas for every release (API inputs)
- `tests/unit/contract-validation.test.ts` — contract validation tests

## Core rules (preserved from reliability phase)

1. Raftline remains authoritative for committed wallet balances and financial settlements. PostgreSQL stores
   metadata and verified outcomes, never an independent balance.
2. A timeout is not a failed payment; uncertain outcomes stay `UNKNOWN` / `RECONCILIATION_REQUIRED`.
3. No new idempotency key after a timeout; repeated submissions reuse the original intent.
4. Database transactions are never held open while waiting for Raftline or external HTTP calls.
5. Webhook delivery is asynchronous via a durable outbox; it never runs inside a settlement transaction.
