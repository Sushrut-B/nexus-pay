# Event and webhook schema versioning

This document defines how internal events, provider webhooks, outbox events, and worker payloads are
versioned and validated.

## Versioned event shape

Every durable internal event carries a schema version so consumers can distinguish old payloads from new
ones and never silently reinterpret old bytes with new semantics.

`apps/web/lib/contract/validation.ts` defines `VersionedEventSchema`:

```ts
z.object({
  schemaVersion: z.string().min(1).max(16),
  eventId: z.string().min(1).max(160),
  eventType: z.string().min(1).max(80),
  occurredAt: z.string().datetime(),
  aggregateId: z.string().min(1).max(160).optional(),
  correlationId: z.string().min(1).max(160).optional(),
})
```

`validateVersionedEvent(input, context)` extends this with a `payload` field (`z.record(z.unknown())`)
and validates before processing.

## Internal events (Nexus Pay → merchants / outbox)

Outbound webhook events are stored in `merchantWebhookEvent` (durable outbox) and fanned out to
`merchantWebhookDelivery` rows by `runWebhookWorker`. Delivery is asynchronous and never runs inside a
settlement transaction.

- Event ID: `merchantWebhookEvent.id`
- Deduplication: one event row per logical event; deliveries tracked per endpoint.
- Schema version: carried in the `payload` JSON (not a dedicated column, to avoid schema churn).
- Retry: exponential backoff, max 5 attempts, dead letter thereafter.

## Provider webhooks (provider → Nexus Pay)

Provider webhook receivers validate the raw body with zod schemas before persisting:

| Receiver | Schema | Dedup key |
| --- | --- | --- |
| Bill payments | `billWebhookSchema` | `(providerId, eventId)` unique |
| Insurance | `insuranceWebhookSchema` | unique on provider + eventId |
| Credit | `creditWebhookSchema` | unique on provider + eventId |
| Travel | `travelWebhookSchema` | unique on provider + eventId |
| International | `internationalPaymentWebhook` | `(providerCode, eventId)` unique |

Signature verification is performed before processing and is never altered. Invalid signatures are
rejected and audited.

`payload` is `z.record(z.unknown())` at the route boundary; the provider's original payload is preserved
separately from the normalized internal event.

## Background-job payloads

Job payloads (`scheduledPaymentExecution`, `merchantWebhookDelivery`, `billProviderSync`) are durable
database rows, not transient messages. Atomic claiming (`updateMany` with status filter) ensures one
worker processes a job at a time. Job identity is stable (`executionKey = scheduleId:scheduledFor`).

## Compatibility rules

- Validate events before processing.
- Maintain compatibility with older event versions still in circulation.
- Unknown event versions are not rejected at the schema layer; the consumer decides how to handle them.
- Do not silently reinterpret old payloads using new semantics.
- Preserve original event identity (`eventId`).
- Duplicate event handling remains idempotent (dedup by provider + event ID).
- Out-of-order events cannot cause invalid state transitions (state-machine-validated transitions;
  e.g. `BILL_PAYMENT_TRANSITIONS` in billing/payment-service.ts).
- Immutable historical event payloads are preserved for auditability.

## Provider signatures

Webhook signature verification behavior is unchanged: HMAC-SHA256 signatures are verified before any
state mutation; invalid signatures are rejected and audited. This phase does not alter provider signature
or verification behavior.
