/**
 * Runtime schema validation at untrusted system boundaries.
 *
 * This module provides a single, consistent way to validate request bodies,
 * query parameters, headers, webhook payloads, background-job payloads, and
 * external provider responses before they reach domain logic. It wraps the
 * existing zod schemas in `@nexus/validation` and adds domain-specific guards
 * for financial amounts, timestamps, null/empty distinction, and schema
 * versioning.
 *
 * Validation failures throw ContractError, which route error handlers map to
 * 400 VALIDATION_ERROR with field-level details. Stack traces and internal
 * implementation details are never exposed to the client.
 */

import { z, ZodError, type ZodSchema } from "zod";
import { ApiError } from "@/lib/api/response";
import { isValidCurrencyCode, currencyExponent } from "@nexus/shared-types";

/**
 * Thrown when payload validation fails. Route handlers catch this via
 * handleRouteError and return a 400 with field-level errors. No stack trace
 * or sensitive internal detail leaks to the client.
 */
export class ContractError extends Error {
  readonly issues: Array<{ path: (string | number)[]; message: string }>;
  constructor(
    message: string,
    issues: Array<{ path: (string | number)[]; message: string }>,
  ) {
    super(message);
    this.name = "ContractError";
    this.issues = issues;
  }
}

function toContractError(error: ZodError): ContractError {
  const issues = error.issues.map((issue) => ({
    path: issue.path,
    message: issue.message,
  }));
  return new ContractError("Request payload failed validation.", issues);
}

/**
 * Validate `input` against `schema`. Throws ContractError on failure.
 * Returns the parsed, sanitized output (coercions and transforms applied).
 *
 * Use at every untrusted boundary: API request bodies, query parameters,
 * headers used for business decisions, webhook payloads, background-job
 * payloads, and external provider responses.
 */
export function validatePayload<T>(
  schema: ZodSchema<T>,
  input: unknown,
  context: string,
): T {
  try {
    return schema.parse(input);
  } catch (error) {
    if (error instanceof ZodError) {
      throw toContractError(error);
    }
    throw new ContractError(
      `Validation error in ${context}.`,
      [{ path: [], message: String(error) }],
    );
  }
}

/**
 * Like validatePayload, but returns `{ success, value, error }` without
 * throwing. Useful for middleware that wants to short-circuit on invalid
 * input without disrupting the caller's error flow.
 */
export function safeValidatePayload<T>(
  schema: ZodSchema<T>,
  input: unknown,
): { success: true; value: T } | { success: false; error: ContractError } {
  const result = schema.safeParse(input);
  if (result.success) return { success: true, value: result.data };
  return {
    success: false,
    error: toContractError(result.error),
  };
}

/* ------------------------------------------------------------------ */
/* Financial amount validation                                        */
/* ------------------------------------------------------------------ */

/**
 * Validates a financial amount expressed in integer minor units (paise for
 * INR). Rejects:
 * - non-integers (floating-point amounts are never authoritative money)
 * - negative values where the operation does not permit them
 * - values above the inclusive max
 *
 * `allowZero` permits a zero amount (used for reversals/voids that record
 * zero net movement). Distinguishes zero from omitted/null.
 */
export interface MinorAmountOptions {
  min?: number;
  max?: number;
  allowZero?: boolean;
  currency?: string;
}

export function validateMinorAmount(
  value: unknown,
  options: MinorAmountOptions = {},
): number {
  const { min = 0, max = 1_000_000_000_000, allowZero = false, currency } = options;

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ContractError("Amount must be a finite number.", [
      { path: [], message: "Amount must be a finite number." },
    ]);
  }
  if (!Number.isInteger(value)) {
    throw new ContractError("Amounts must be whole minor units (no decimals).", [
      { path: [], message: "Amounts must be whole minor units (no decimals)." },
    ]);
  }
  if (!Number.isSafeInteger(value)) {
    throw new ContractError("Amount exceeds the safe integer range.", [
      { path: [], message: "Amount exceeds the safe integer range." },
    ]);
  }
  if (currency !== undefined && !isValidCurrencyCode(currency)) {
    throw new ContractError("Unsupported currency code.", [
      { path: [], message: "Unsupported currency code." },
    ]);
  }
  if (currency !== undefined) {
    const exponent = currencyExponent(currency);
    // Verify the value is compatible with the currency's exponent granularity.
    // For zero-decimal currencies (JPY) any integer is fine; for two-decimal
    // (INR) any integer is fine (paise). This guard mainly documents intent.
    if (exponent > 0 && value % 1 !== 0) {
      throw new ContractError("Amount not compatible with currency precision.", [
        { path: [], message: "Amount not compatible with currency precision." },
      ]);
    }
  }
  if (value < min) {
    throw new ContractError(`Amount must be at least ${min}.`, [
      { path: [], message: `Amount must be at least ${min}.` },
    ]);
  }
  if (!allowZero && value <= 0) {
    throw new ContractError("Amount must be greater than zero.", [
      { path: [], message: "Amount must be greater than zero." },
    ]);
  }
  if (value > max) {
    throw new ContractError(`Amount exceeds the maximum of ${max}.`, [
      { path: [], message: `Amount exceeds the maximum of ${max}.` },
    ]);
  }
  return value;
}

/**
 * Validates an ISO-4217 currency code (3 uppercase letters). Returns the
 * normalized uppercase code. Throws ContractError otherwise.
 */
export function validateCurrency(value: unknown): string {
  if (typeof value !== "string") {
    throw new ContractError("Currency must be a string.", [
      { path: [], message: "Currency must be a string." },
    ]);
  }
  const code = value.trim().toUpperCase();
  if (!isValidCurrencyCode(code)) {
    throw new ContractError("Use a valid 3-letter ISO-4217 currency code.", [
      { path: [], message: "Use a valid 3-letter ISO-4217 currency code." },
    ]);
  }
  return code;
}

/* ------------------------------------------------------------------ */
/* Timestamps                                                         */
/* ------------------------------------------------------------------ */

/**
 * Validates an ISO-8601 timestamp string and returns it normalized. Rejects
 * ambiguous or invalid dates. Callers should store timestamps as UTC.
 */
export function validateTimestamp(value: unknown): string {
  if (typeof value !== "string") {
    throw new ContractError("Timestamp must be a string.", [
      { path: [], message: "Timestamp must be a string." },
    ]);
  }
  const trimmed = value.trim();
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    throw new ContractError("Use a valid ISO-8601 timestamp.", [
      { path: [], message: "Use a valid ISO-8601 timestamp." },
    ]);
  }
  // Require an explicit timezone or the 'T' separator so dates are unambiguous.
  if (!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    throw new ContractError("Timestamp must include date and time (ISO-8601).", [
      { path: [], message: "Timestamp must include date and time (ISO-8601)." },
    ]);
  }
  return new Date(ms).toISOString();
}

/* ------------------------------------------------------------------ */
/* Null / empty distinction                                           */
/* ------------------------------------------------------------------ */

/**
 * Describes how a field arrived in the payload. Helps callers distinguish
 * omitted (key absent), null (explicitly cleared), empty string, empty
 * collection, and zero — never silently converting one into another.
 */
export type FieldPresence =
  | { kind: "OMITTED" }
  | { kind: "NULL" }
  | { kind: "EMPTY_STRING" }
  | { kind: "EMPTY_ARRAY" }
  | { kind: "ZERO" }
  | { kind: "PRESENT"; value: unknown };

export function inspectField(
  record: Record<string, unknown>,
  key: string,
): FieldPresence {
  if (!(key in record)) return { kind: "OMITTED" };
  const value = record[key];
  if (value === null) return { kind: "NULL" };
  if (typeof value === "string" && value === "") return { kind: "EMPTY_STRING" };
  if (Array.isArray(value) && value.length === 0) return { kind: "EMPTY_ARRAY" };
  if (typeof value === "number" && value === 0) return { kind: "ZERO" };
  return { kind: "PRESENT", value };
}

/* ------------------------------------------------------------------ */
/* Schema versioning for events                                       */
/* ------------------------------------------------------------------ */

/**
 * Base shape for versioned internal events. Every durable event should carry
 * schemaVersion so consumers can distinguish old payloads from new ones and
 * never silently reinterpret old bytes with new semantics.
 */
export const VersionedEventSchema = z.object({
  schemaVersion: z.string().min(1).max(16),
  eventId: z.string().min(1).max(160),
  eventType: z.string().min(1).max(80),
  occurredAt: z.string().datetime(),
  aggregateId: z.string().min(1).max(160).optional(),
  correlationId: z.string().min(1).max(160).optional(),
});

/**
 * Validate a versioned event payload. Returns the parsed event with the
 * schemaVersion preserved. Unknown event versions are not rejected here
 * (the consumer decides), but the shape must be valid.
 */
export function validateVersionedEvent(
  input: unknown,
  context: string,
): z.infer<typeof VersionedEventSchema> & { payload: Record<string, unknown> } {
  const schema = VersionedEventSchema.extend({
    payload: z.record(z.unknown()),
  });
  return validatePayload(schema, input, context);
}

/**
 * Extract the declared schema version from an event, or null when absent.
 * Older events without schemaVersion are treated as version "1" for
 * compatibility, but callers should prefer an explicit version.
 */
export function eventSchemaVersion(event: unknown): string | null {
  if (event && typeof event === "object" && "schemaVersion" in event) {
    const v = (event as Record<string, unknown>).schemaVersion;
    return typeof v === "string" ? v : null;
  }
  return null;
}

/**
 * Converts a ZodError into a flat, client-safe field map. Used internally;
 * route error handlers already do this for ZodError, but ContractError
 * carries the same shape for non-zod validation failures.
 */
export function contractErrorFields(error: ContractError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}
