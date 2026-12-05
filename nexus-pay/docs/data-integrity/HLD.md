# High-level design — versioned contracts and data integrity

This document establishes the contract-governance approach and the data-integrity
architecture for Nexus Pay. It defines the system boundaries that are treated as
explicit, versioned contracts, the compatibility policy, and the migration
strategy that lets old and new application versions coexist.

## Versioned system boundaries

The following are treated as explicit, versioned boundaries. A change to a shared
payload must not silently break an older service version that is still running.

| Boundary | Contract form | Versioning |
| --- | --- | --- |
| Database schema | Prisma schema + migration SQL | Expand-and-contract migrations; additive-only during deployment |
| REST API request/response | zod schemas in `@nexus/validation`; response envelopes in route handlers | Additive fields; optional fields with safe defaults; explicit deprecation |
| Internal service-to-service | Function signatures + durable records | Stable operation ids; idempotency keys |
| Webhook payloads (provider → Nexus Pay) | zod schemas (`billWebhookSchema`, …); durable `*WebhookEvent` records | Provider event ID deduplication; `schemaVersion` in payload JSON |
| Webhook payloads (Nexus Pay → merchant) | Outbox `merchantWebhookEvent` / `merchantWebhookDelivery` | HMAC signatures unchanged; `schemaVersion` in payload JSON |
| Background-job payloads | `scheduledPaymentExecution`, `merchantWebhookDelivery`, `billProviderSync` rows | Stable execution keys; atomic claiming |
| Event schemas (internal) | Durable event rows with JSON payloads | `schemaVersion` field in payload JSON |
| Raftline communication | `@nexus/api-client` SDK (HTTP/REST) | SDK-level timeouts; dynamic leader resolution; idempotency keys |
| External provider integration | Provider adapters (`sandbox-biller`, …) | Sandbox-only; no real-money integration |

## Compatibility policy

Prefer (additive, backward-compatible):

- **Additive API fields.** New response fields are optional; older clients ignore them.
- **Optional fields with safe defaults.** New request fields are optional; absence preserves old behavior.
- **Backward-compatible event additions.** New event fields are optional; `schemaVersion` distinguishes shapes.
- **Explicit enum evolution.** New enum values are additive; existing values never change meaning.
- **Versioned webhook payloads** where required; provider signatures and verification behavior are never altered.
- **Expand-and-contract database migrations.** New columns/tables are nullable; old columns remain until old versions are retired.

Avoid:

- Renaming or removing fields immediately.
- Changing field types without a compatibility plan.
- Making previously optional fields mandatory without migration.
- Changing enum meanings silently.
- Assuming every consumer deploys simultaneously.

## Migration strategy (expand-and-contract)

Database changes support coexistence between old and new application versions:

### Stage A — Expand
Add backward-compatible changes: new nullable columns, new tables, nonblocking indexes, new fields without
removing old fields. The old application version continues functioning.

### Stage B — Migrate data
Transform existing records with resumable, bounded batch processing. No long-running transactions. Track
progress; make backfills idempotent; handle partially migrated records; verify transformed values; monitor DB
load; allow safe restart after interruption.

### Stage C — Transition application reads and writes
Deploy application code that works with both old and new schema representations. Temporary dual-read or
dual-write where required; define one authoritative representation; prevent conflicting concurrent writes.

### Stage D — Contract
Only after confirming old versions no longer depend on the legacy schema: remove obsolete columns/tables,
remove deprecated API fields, remove compatibility logic, apply deferred constraints.

Destructive contract migrations are **not** executed automatically during initial deployment.

## Transaction boundaries

Related local state changes that must succeed or fail together use bounded database transactions
(`withFinancialTransaction`, default 5s wait / 10s timeout):

- Creating a payment intent and its initial transaction record.
- Updating an order and its payment state.
- Recording webhook receipt and deduplication state atomically.
- Updating a subscription and creating its billing occurrence.
- Claiming and transitioning a background job.

**Rule:** A PostgreSQL transaction is never held open while making a network request to Raftline or an
external provider. Local state is committed first; the dependency call happens outside the transaction;
the verified outcome is recorded afterward.

## Authoritative data sources

- **Raftline** is authoritative for committed wallet balances and financial settlements.
- **PostgreSQL** stores metadata, verified outcomes, and operational state — never an independent balance.
- Idempotency keys (`IdempotencyKey` table) provide durable uniqueness for state-changing operations.
