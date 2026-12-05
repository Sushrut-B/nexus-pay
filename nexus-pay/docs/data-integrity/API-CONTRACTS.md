# API contract governance

This document defines the compatibility rules for Nexus Pay REST API contracts. All request and response
schemas are implemented as zod schemas in `packages/validation/src/index.ts`; route handlers parse them
with `.parse()` and map failures to 400 `VALIDATION_ERROR` with field-level details.

## Request contracts

Every mutating endpoint validates its body with a zod schema before domain execution:

| Endpoint | Schema | Idempotency |
| --- | --- | --- |
| `POST /api/payments/send` | `sendPaymentSchema` | `clientRequestId` (unique per user) + optional `Idempotency-Key` header |
| `POST /api/funding` | `fundingRequestSchema` | `clientRequestId` (unique per user) |
| `POST /api/bill-payments` | `billPaymentCreateSchema` | `idempotencyKey` |
| `POST /api/recharges` | `rechargeCreateSchema` | `idempotencyKey` |
| `POST /api/travel/bookings` | `travelBookingCreateSchema` | `idempotencyKey` |
| `POST /api/support/cases` | `supportCaseCreateSchema` | `idempotencyKey` |
| `POST /api/data-export-requests` | `dataExportRequestSchema` | `idempotencyKey` |

Financial amounts are integer minor units (paise), validated with min/max bounds; no floating-point.

## Response contracts

All responses use a consistent envelope:

- Success: `{ data: T, requestId: string }`
- Error: `{ error: { category, message, fields? }, requestId }`

Error categories include `VALIDATION_ERROR`, `AUTHENTICATION_ERROR`, `AUTHORIZATION_ERROR`,
`PAYMENT_ERROR`, `DATABASE_ERROR`, `RAFTLINE_UNAVAILABLE`, `RAFTLINE_TIMEOUT`, `INTERNAL_SERVER_ERROR`.

## Compatibility rules

- **Additive fields only.** New response fields are optional and ignored by older clients.
- **Optional request fields with safe defaults.** New request fields preserve old behavior when absent.
- **No field removal or rename** without an explicit deprecation cycle and a new API version.
- **Enum values are additive.** Existing values never change meaning.
- **Nullable vs optional vs zero** are distinguished (`inspectField` in contract validation). Omitted is
  not treated as null; zero is not treated as missing.

## Idempotency requirements

State-changing endpoints require or generate a stable operation identity:

- `clientRequestId` for payments/funding (unique per user, enforced by DB unique constraint).
- `Idempotency-Key` header accepted on payment send; same key + different payload → 409 conflict.
- Same key + same payload → original result replayed; no duplicate business effect.

## Contract tests

`tests/unit/contract-validation.test.ts` verifies:
- Valid payloads are accepted.
- Invalid payloads are rejected with field-level errors.
- Unexpected payloads do not reach domain logic.
- Money amounts reject decimals, negatives, and out-of-range values.
- Timestamps must be unambiguous ISO-8601.
- Null/empty/zero/omitted are distinguished.
