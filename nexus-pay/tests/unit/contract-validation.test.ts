import { describe, expect, it } from "vitest";
import { sendPaymentSchema } from "../../packages/validation/src/index";
import {
  validatePayload,
  safeValidatePayload,
  ContractError,
  validateMinorAmount,
  validateCurrency,
  validateTimestamp,
  inspectField,
  validateVersionedEvent,
  contractErrorFields,
} from "@/lib/contract/validation";

describe("validatePayload", () => {
  const valid = {
    clientRequestId: "550e8400-e29b-41d4-a716-446655440000",
    recipientToken: "tok_" + "a".repeat(20),
    amountMinor: 50000,
  };

  it("returns the parsed value for valid input", () => {
    const value = validatePayload(sendPaymentSchema, valid, "payment");
    expect(value.clientRequestId).toBe(valid.clientRequestId);
    expect(value.amountMinor).toBe(50000);
  });

  it("throws ContractError with field-level issues for invalid input", () => {
    expect(() =>
      validatePayload(sendPaymentSchema, {
        clientRequestId: "not-a-uuid",
        recipientToken: "short",
        amountMinor: -100,
      }, "payment"),
    ).toThrow(ContractError);
  });

  it("captures field-level issues in the error", () => {
    let error: ContractError | null = null;
    try {
      validatePayload(sendPaymentSchema, {
        clientRequestId: "not-a-uuid",
        recipientToken: "short",
        amountMinor: -100,
      }, "payment");
    } catch (e) {
      error = e as ContractError;
    }
    expect(error).not.toBeNull();
    expect(error!.issues.length).toBeGreaterThan(0);
    const fields = contractErrorFields(error!);
    expect(fields.clientRequestId).toBeDefined();
    expect(fields.amountMinor).toBeDefined();
  });
});

describe("safeValidatePayload", () => {
  const valid = {
    clientRequestId: "550e8400-e29b-41d4-a716-446655440000",
    recipientToken: "tok_" + "a".repeat(20),
    amountMinor: 50000,
  };

  it("returns success with value for valid input", () => {
    const result = safeValidatePayload(sendPaymentSchema, valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.value.amountMinor).toBe(50000);
  });

  it("returns failure with ContractError for invalid input", () => {
    const result = safeValidatePayload(sendPaymentSchema, {
      clientRequestId: "not-a-uuid",
      recipientToken: "short",
      amountMinor: -100,
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toBeInstanceOf(ContractError);
  });
});

describe("validateMinorAmount", () => {
  it("accepts positive whole minor units", () => {
    expect(validateMinorAmount(50000)).toBe(50000);
    expect(validateMinorAmount(1)).toBe(1);
  });

  it("rejects zero", () => {
    expect(() => validateMinorAmount(0)).toThrow(ContractError);
  });

  it("accepts zero when allowZero is set", () => {
    expect(validateMinorAmount(0, { allowZero: true })).toBe(0);
  });

  it("rejects decimals", () => {
    expect(() => validateMinorAmount(500.50)).toThrow(ContractError);
  });

  it("rejects negatives", () => {
    expect(() => validateMinorAmount(-100)).toThrow(ContractError);
  });

  it("enforces min and max", () => {
    expect(() => validateMinorAmount(5, { min: 10 })).toThrow(ContractError);
    expect(() => validateMinorAmount(5, { max: 4 })).toThrow(ContractError);
  });

  it("rejects non-finite and non-numbers", () => {
    expect(() => validateMinorAmount(NaN)).toThrow(ContractError);
    expect(() => validateMinorAmount(Infinity)).toThrow(ContractError);
    expect(() => validateMinorAmount("100" as unknown as number)).toThrow(
      ContractError,
    );
  });

  it("validates currency compatibility", () => {
    expect(validateMinorAmount(100, { currency: "INR" })).toBe(100);
    expect(() => validateMinorAmount(100, { currency: "US" })).toThrow(
      ContractError,
    );
  });
});

describe("validateCurrency", () => {
  it("accepts and normalizes ISO-4217 codes", () => {
    expect(validateCurrency("inr")).toBe("INR");
    expect(validateCurrency(" usd ")).toBe("USD");
  });

  it("rejects invalid codes", () => {
    expect(() => validateCurrency("US")).toThrow(ContractError);
    expect(() => validateCurrency(123 as unknown as string)).toThrow(
      ContractError,
    );
  });
});

describe("validateTimestamp", () => {
  it("accepts valid ISO-8601 timestamps", () => {
    expect(
      validateTimestamp("2026-12-05T10:30:00.000Z"),
    ).toBe("2026-12-05T10:30:00.000Z");
  });

  it("rejects invalid and ambiguous timestamps", () => {
    expect(() => validateTimestamp("not-a-date")).toThrow(ContractError);
    expect(() => validateTimestamp("2026-12-05")).toThrow(ContractError);
    expect(() => validateTimestamp(123 as unknown as string)).toThrow(
      ContractError,
    );
  });
});

describe("inspectField", () => {
  const record = {
    a: "present",
    b: null,
    c: "",
    d: [],
    e: 0,
  };

  it("distinguishes omitted from present", () => {
    expect(inspectField(record, "a")).toEqual({
      kind: "PRESENT",
      value: "present",
    });
    expect(inspectField(record, "missing")).toEqual({ kind: "OMITTED" });
  });

  it("distinguishes null", () => {
    expect(inspectField(record, "b")).toEqual({ kind: "NULL" });
  });

  it("distinguishes empty string", () => {
    expect(inspectField(record, "c")).toEqual({ kind: "EMPTY_STRING" });
  });

  it("distinguishes empty array", () => {
    expect(inspectField(record, "d")).toEqual({ kind: "EMPTY_ARRAY" });
  });

  it("distinguishes zero from omitted", () => {
    expect(inspectField(record, "e")).toEqual({ kind: "ZERO" });
    expect(inspectField(record, "missing")).toEqual({ kind: "OMITTED" });
  });
});

describe("validateVersionedEvent", () => {
  it("accepts a versioned event payload", () => {
    const event = validateVersionedEvent(
      {
        schemaVersion: "1",
        eventId: "evt_123",
        eventType: "payment.settled",
        occurredAt: "2026-12-05T10:30:00.000Z",
        aggregateId: "pay_1",
        correlationId: "corr_1",
        payload: { amount: 100 },
      },
      "webhook",
    );
    expect(event.schemaVersion).toBe("1");
    expect(event.eventId).toBe("evt_123");
    expect(event.eventType).toBe("payment.settled");
    expect(event.payload).toEqual({ amount: 100 });
  });

  it("rejects events missing required fields", () => {
    expect(() =>
      validateVersionedEvent(
        { schemaVersion: "1", eventType: "payment.settled" },
        "webhook",
      ),
    ).toThrow(ContractError);
  });
});
