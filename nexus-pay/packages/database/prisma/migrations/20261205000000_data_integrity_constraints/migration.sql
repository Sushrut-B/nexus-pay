-- Data integrity constraints not covered by release2_invariants.
-- All constraints are additive (CHECK only); no columns are dropped or renamed.
-- Safe to apply while the application is running; existing data is assumed to
-- already satisfy these invariants (verified by the baseline assessment).

-- Wallets: provisioning attempts must never be negative.
ALTER TABLE "wallets"
    ADD CONSTRAINT "wallets_provisioning_attempts_non_negative"
        CHECK ("provisioningAttempts" >= 0);

-- Transaction records: balance after a transaction must never be negative.
ALTER TABLE "transaction_records"
    ADD CONSTRAINT "transaction_records_balance_non_negative"
        CHECK ("balanceAfterMinor" IS NULL OR "balanceAfterMinor" >= 0);

-- Scheduled payment executions: attempt count must never be negative.
ALTER TABLE "scheduled_payment_executions"
    ADD CONSTRAINT "scheduled_payment_executions_attempts_non_negative"
        CHECK ("attemptCount" >= 0);

-- Merchant webhook deliveries: attempt count must never be negative.
ALTER TABLE "merchant_webhook_deliveries"
    ADD CONSTRAINT "merchant_webhook_deliveries_attempt_non_negative"
        CHECK ("attempt" >= 0);

-- Bill payment intents: amounts must be positive and fees non-negative.
ALTER TABLE "bill_payment_intents"
    ADD CONSTRAINT "bill_payment_intents_amount_positive"
        CHECK ("amountMinor" > 0 AND "amountMinor" <= 1000000000),
    ADD CONSTRAINT "bill_payment_intents_fee_non_negative"
        CHECK ("feeMinor" >= 0 AND "feeMinor" <= 1000000000),
    ADD CONSTRAINT "bill_payment_intents_total_positive"
        CHECK ("totalMinor" > 0 AND "totalMinor" <= 1000000000);

-- Idempotency keys: TTL must be in the future when created, and the key shape
-- must match the acceptance pattern used by the validation layer.
ALTER TABLE "idempotency_keys"
    ADD CONSTRAINT "idempotency_keys_key_shape"
        CHECK ("key" ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{7,79}$'),
    ADD CONSTRAINT "idempotency_keys_ttl_in_future"
        CHECK ("expiresAt" > now());
