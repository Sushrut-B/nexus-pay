# Data integrity — invariants, constraints, authoritative sources

This document records the database invariants enforced for Nexus Pay, the constraints that implement
them, and the authoritative source for each class of data.

## Authoritative data sources

| Data class | Authoritative source | PostgreSQL role |
| --- | --- | --- |
| Wallet balances | Raftline (committed ledger) | Metadata + verified outcomes only; never an independent balance |
| Financial settlements | Raftline receipts | Verified receipt recorded after reconciliation |
| Payment/funding outcomes | Raftline + verified receipt | Durable intent + outcome; uncertain → UNKNOWN/RECONCILIATION_REQUIRED |
| Idempotency | PostgreSQL `IdempotencyKey` + Raftline idempotency key | Durable uniqueness boundary |
| Webhook delivery state | PostgreSQL outbox | Delivery attempts, status, dead letter |
| Job execution state | PostgreSQL execution rows | Atomic claiming, lease, retry |

## Enforced constraints

Constraints already enforced by `release2_invariants`:

- `payment_intents`: `amountMinor > 0`, currency `^[A-Z]{3}$`, idempotency-key shape,
  attempts >= 0, settled requires `paymentRef` + `receiptVerifiedAt`, rejected requires
  `rejectionCode`, no self-payment.
- `funding_operations`: `amountMinor > 0`, currency format, idempotency-key shape,
  attempts >= 0, completed requires `fundingRef` + receipts, failed requires `failureCode`.
- `transaction_records`: `amountMinor > 0`, currency format, successful requires `paymentRef`.

Constraints added by `20261205000000_data_integrity_constraints`:

- `wallets`: `provisioningAttempts >= 0`.
- `transaction_records`: `balanceAfterMinor IS NULL OR balanceAfterMinor >= 0`.
- `scheduled_payment_executions`: `attemptCount >= 0`.
- `merchant_webhook_deliveries`: `attempt >= 0`.
- `bill_payment_intents`: `amountMinor > 0`, `feeMinor >= 0`, `totalMinor > 0`.
- `idempotency_keys`: key shape regex, `expiresAt > now()`.

## Financial integrity rules

1. Raftline remains authoritative for committed wallet balances and settlements. PostgreSQL never
   independently mutates wallet balances to simulate settlement.
2. A PostgreSQL transaction is never held open while waiting for Raftline or an external HTTP call.
3. A durable operation intent is persisted first; Raftline is called through the verified integration
   layer; the verified outcome is recorded afterward.
4. Uncertain outcomes are handled through reconciliation, never blind replay.
5. Timeout is not failure; uncertain outcomes stay `UNKNOWN` / `RECONCILIATION_REQUIRED`.
6. No new idempotency key after a timeout; the original intent and key are reused.

## Existing invalid records

The baseline assessment found no existing invalid records that violate these constraints (the sandbox
database is small and constraints were validated against current data). If a future constraint would
violate existing data, the process is: generate a violation report, identify the root cause, propose a
safe correction, preserve audit history, and never silently delete or rewrite financial records.
