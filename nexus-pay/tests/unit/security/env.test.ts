import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("Security environment fail-closed defaults (Phase 4)", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.NODE_ENV = "production";
    process.env.DATABASE_URL =
      "postgresql://nexuspay:nexuspay@localhost:5433/nexus_pay?schema=public";
    process.env.AUTH_SECRET = "a".repeat(32);
    process.env.APP_URL = "https://app.nexuspay.example";
    delete process.env.PASSWORD_RESET_DEV_MODE;
    delete process.env.TOKEN_ENCRYPTION_KEY;
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("accepts a valid production configuration when mandatory secrets are provisioned", async () => {
    process.env.PASSWORD_RESET_DEV_MODE = "false";
    process.env.TOKEN_ENCRYPTION_KEY = "b".repeat(32);
    const { getServerEnv } = await import("@/lib/env");
    expect(() => getServerEnv()).not.toThrow();
  });

  it("fails closed when the password-reset development bypass is enabled in production", async () => {
    process.env.PASSWORD_RESET_DEV_MODE = "true";
    process.env.TOKEN_ENCRYPTION_KEY = "b".repeat(32);
    const { getServerEnv } = await import("@/lib/env");
    expect(() => getServerEnv()).toThrow(/PASSWORD_RESET_DEV_MODE must be false in production/);
  });

  it("fails closed when the token encryption key is missing in production", async () => {
    process.env.PASSWORD_RESET_DEV_MODE = "false";
    delete process.env.TOKEN_ENCRYPTION_KEY;
    const { getServerEnv } = await import("@/lib/env");
    expect(() => getServerEnv()).toThrow(/TOKEN_ENCRYPTION_KEY must be set in production/);
  });

  it("allows the development password-reset bypass outside production", async () => {
    process.env.NODE_ENV = "development";
    process.env.PASSWORD_RESET_DEV_MODE = "true";
    delete process.env.TOKEN_ENCRYPTION_KEY;
    const { getServerEnv } = await import("@/lib/env");
    expect(() => getServerEnv()).not.toThrow();
  });
});
