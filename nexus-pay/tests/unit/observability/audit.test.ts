import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  recordBusinessAudit,
  auditPaymentTransition,
  auditRefundOrReconciliation,
  auditMerchantChange,
  auditProviderChange,
  auditConsentChange,
  auditAdminAction,
} from "@/lib/observability/audit";
import { clearSpansForTesting, runWithSpan } from "@/lib/observability/tracing";

// Mock recordAdminAudit from the control audit module.
vi.mock("@/lib/control/audit", () => ({
  recordAdminAudit: vi.fn(),
}));

import { recordAdminAudit } from "@/lib/control/audit";
const mockRecordAdminAudit = recordAdminAudit as ReturnType<typeof vi.fn>;

describe("Audit recording", () => {
  beforeEach(() => {
    clearSpansForTesting();
    vi.resetAllMocks();
    mockRecordAdminAudit.mockResolvedValue(undefined);
  });

  it("records a business audit event with trace context", async () => {
    await runWithSpan("payment.process", async () => {
      await recordBusinessAudit({
        actorId: "user_123",
        actorType: "customer",
        action: "PAYMENT_SEND",
        targetType: "payment_intent",
        targetId: "pay_abc",
        outcome: "SUCCESS",
        reason: "Customer initiated payment",
        sourceService: "payments",
        beforeState: { status: "CREATED" },
        afterState: { status: "SETTLED", amountMinor: 5000 },
      });
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.actorId).toBe("user_123");
    expect(call.actorRole).toBe("customer");
    expect(call.action).toBe("PAYMENT_SEND");
    expect(call.outcome).toBe("SUCCESS");
    // Trace context attached in metadata
    expect(call.metadata.traceId).toBeDefined();
    expect(call.metadata.spanId).toBeDefined();
  });

  it("records a payment transition with before/after state", async () => {
    await auditPaymentTransition({
      actorId: "system",
      actorType: "system",
      intentId: "intent_1",
      paymentRef: "pmt_ref_1",
      idempotencyKey: "np_key_1",
      fromStatus: "PROCESSING",
      toStatus: "SETTLED",
      amountMinor: 10000,
      currency: "INR",
      outcome: "SUCCESS",
      raftLogIndex: 42,
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.metadata.afterState.status).toBe("SETTLED");
    expect(call.metadata.afterState.amountMinor).toBe(10000);
    expect(call.metadata.correlationId).toBe("np_key_1");
  });

  it("records a refund action", async () => {
    await auditRefundOrReconciliation({
      actorId: "admin_1",
      actorType: "admin",
      actorEmail: "admin@example.com",
      paymentId: "pay_1",
      paymentRef: "pmt_1",
      amountMinor: 500,
      action: "REFUND_APPROVED",
      outcome: "SUCCESS",
      reason: "Customer requested refund",
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.metadata.amountMinor).toBe(500);
  });

  it("records a merchant configuration change", async () => {
    await auditMerchantChange({
      actorId: "admin_1",
      actorType: "admin",
      merchantId: "merchant_42",
      action: "MERCHANT_STATUS_CHANGED",
      outcome: "SUCCESS",
      beforeState: { status: "ACTIVE" },
      afterState: { status: "SUSPENDED" },
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.targetType).toBe("merchant");
    expect(call.targetId).toBe("merchant_42");
    expect(call.metadata.afterState.status).toBe("SUSPENDED");
  });

  it("records a provider configuration change", async () => {
    await auditProviderChange({
      actorId: "admin_1",
      actorType: "admin",
      providerCode: "sandbox-biller",
      action: "PROVIDER_ENABLED",
      outcome: "SUCCESS",
      beforeState: { enabled: false },
      afterState: { enabled: true },
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.targetType).toBe("provider");
    expect(call.targetId).toBe("sandbox-biller");
  });

  it("records a consent change", async () => {
    await auditConsentChange({
      actorId: "user_123",
      actorType: "customer",
      consentType: "data_sharing",
      consentVersion: "v2",
      granted: true,
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.action).toBe("CONSENT_GRANTED");
    expect(call.metadata.consentType).toBe("data_sharing");
    expect(call.metadata.granted).toBe(true);
  });

  it("records an admin action with trace context", async () => {
    await runWithSpan("admin.op", async () => {
      await auditAdminAction({
        actorId: "admin_1",
        actorEmail: "admin@example.com",
        actorRole: "SUPER_ADMIN",
        action: "USER_SUSPENDED",
        targetType: "user",
        targetId: "user_99",
        outcome: "SUCCESS",
        reason: "Fraud investigation",
      });
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    expect(call.actorEmail).toBe("admin@example.com");
    expect(call.actorRole).toBe("SUPER_ADMIN");
    expect(call.metadata.traceId).toBeDefined();
  });

  it("redacts sensitive metadata", async () => {
    await recordBusinessAudit({
      actorId: "user_1",
      actorType: "customer",
      action: "TEST_SENSITIVE",
      targetType: "test",
      targetId: "t1",
      outcome: "SUCCESS",
      metadata: {
        password: "secret123",
        apiKey: "sk-live-abcdef",
        safeField: "visible",
      },
    });

    expect(mockRecordAdminAudit).toHaveBeenCalledTimes(1);
    const call = mockRecordAdminAudit.mock.calls[0][0];
    const metadata = call.metadata as Record<string, unknown>;
    expect(metadata.password).toBe("[REDACTED]");
    expect(metadata.apiKey).toBe("[REDACTED]");
    expect(metadata.safeField).toBe("visible");
  });
});
