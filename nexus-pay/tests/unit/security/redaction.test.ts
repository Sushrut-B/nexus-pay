import { describe, expect, it } from "vitest";
import { redact } from "@/lib/resilience/logger";

describe("Security redaction (Phase 4)", () => {
  it("redacts sensitive keys and nested sensitive values", () => {
    expect(
      redact({
        password: "hunter2",
        user: { token: "abc", email: "user@example.com" },
      }),
    ).toEqual({
      password: "[REDACTED]",
      user: { token: "[REDACTED]", email: "user@example.com" },
    });
  });

  it("redacts keys with sensitive suffixes such as token or secret", () => {
    expect(redact({ refreshToken: "r", sessionToken: "s", apiKey: "k" })).toEqual({
      refreshToken: "[REDACTED]",
      sessionToken: "[REDACTED]",
      apiKey: "[REDACTED]",
    });
  });

  it("keeps ordinary identifiers and audit actions unredacted", () => {
    expect(redact({ userId: "user_1", action: "USER_LOGIN", ip: "127.0.0.1" })).toEqual({
      userId: "user_1",
      action: "USER_LOGIN",
      ip: "127.0.0.1",
    });
  });

  it("redacts deeply nested objects without touching safe values", () => {
    expect(redact({ context: { payload: { otp: "123456", amountMinor: 500 } } })).toEqual({
      context: { payload: { otp: "[REDACTED]", amountMinor: 500 } },
    });
  });
});
