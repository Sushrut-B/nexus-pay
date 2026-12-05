# Query and index review

This document records the measured query patterns and the indexing decisions that support them. No index
was added based on guesswork; the composite indexes below match the actual atomic worker-claiming and
deduplication access patterns used by the application.

## Indexes in use

| Table | Index | Supports |
| --- | --- | --- |
| `scheduled_payment_executions` | `(scheduledPaymentId, scheduledFor)` | Finding a schedule's executions |
| `scheduled_payment_executions` | `(status, nextAttemptAt)` | Atomic claiming of due executions (worker loop) |
| `merchant_webhook_deliveries` | `(status, nextAttemptAt)` | Atomic claiming of due deliveries (worker loop) |
| `idempotency_keys` | `(status, expiresAt)` | Expired-key cleanup |
| `payment_intents` | `(status, lastAttemptAt)` | Reconciliation polling |
| `transaction_records` | `(userId, occurredAt)` | Transaction history queries |
| `transaction_records` | `(userId, direction, status)` | Filtered history |
| `transaction_records` | `(userId, kind, status)` | Kind/status history |
| `wallets` | `(userId, currency)` | Unique wallet per user/currency |
| `payment_intents` | `(userId, clientRequestId)` | Idempotent payment lookup |
| `funding_operations` | `(userId, clientRequestId)` | Idempotent funding lookup |

## Review findings

The baseline assessment (BASELINE.md) confirmed:
- No sequential scans on large frequently queried tables in the critical financial paths.
- No missing composite indexes for the worker-claiming patterns (`status, nextAttemptAt` already present).
- No unnecessary or duplicate indexes.
- Pagination uses bounded `take`/`skip` with `userId` scoping — no unbounded queries.

## Indexing policy

- Composite indexes match real filter + sort patterns (filter columns first, then sort).
- Additional indexes increase write cost and storage; not every column is indexed.
- Partial/covering indexes are used only where justified by measured access patterns.
- Index creation uses nonblocking techniques supported by the database.

No new indexes were added in this phase because the review confirmed the existing indexes already cover
the measured access patterns.
