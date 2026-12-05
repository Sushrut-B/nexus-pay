import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(24),
  SESSION_REMEMBER_ME_DAYS: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_DEV_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().trim().default("Nexus Pay <no-reply@nexuspay.local>"),
  RAFTLINE_BASE_URLS: z.string().trim().optional(),
  RAFTLINE_NODE_1_URL: z.string().trim().optional(),
  RAFTLINE_NODE_2_URL: z.string().trim().optional(),
  RAFTLINE_NODE_3_URL: z.string().trim().optional(),
  RAFTLINE_NODE_4_URL: z.string().trim().optional(),
  RAFTLINE_NODE_5_URL: z.string().trim().optional(),
  RAFTLINE_TENANT_ID: z.string().trim().default("nexuspay"),
  RAFTLINE_API_KEY: z.string().trim().optional(),
  RAFTLINE_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  RAFTLINE_SETTLEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(25_000),
  RAFTLINE_LEADER_CACHE_TTL_MS: z.coerce.number().int().positive().default(5000),
  RAFTLINE_ACCOUNT_CREATE_MODE: z.enum(["auto", "official", "kv"]).default("auto"),
  RECIPIENT_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().max(24 * 60).default(15),
  PAYMENT_RECONCILIATION_MIN_INTERVAL_SECONDS: z.coerce
    .number()
    .int()
    .min(0)
    .max(300)
    .default(3),

  // Release 5 — Nexus Control
  NEXUS_CONTROL_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_CONTROL_CHAOS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_CONTROL_ALLOW_QUORUM_LOSS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_CONTROL_POLL_INTERVAL_MS: z.coerce.number().int().min(5000).max(600_000).default(30_000),
  NEXUS_CONTROL_ADMIN_SESSION_HOURS: z.coerce.number().int().positive().default(8),
  ADMIN_BOOTSTRAP_EMAIL: z.string().trim().email().optional(),
  ADMIN_BOOTSTRAP_USERNAME: z.string().trim().min(3).max(30).optional(),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(12).optional(),

  // Release 10 — external account aggregation
  TOKEN_ENCRYPTION_KEY: z.string().min(32).optional(),
  NEXUS_EXTERNAL_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_CREDIT_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_INSURANCE_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Release 13 — fraud intelligence
  NEXUS_FRAUD_ENGINE_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_FRAUD_GATEWAY_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_FRAUD_FALLBACK_ACTION: z
    .enum(["ALLOW", "ALLOW_WITH_MONITORING", "REQUIRE_STEP_UP_AUTHENTICATION", "REQUIRE_CUSTOMER_CONFIRMATION", "HOLD_FOR_MANUAL_REVIEW", "BLOCK_INITIATION"])
    .default("REQUIRE_CUSTOMER_CONFIRMATION"),
  NEXUS_FRAUD_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(365),

  // Release 14 — bill payments & recharges
  NEXUS_BILLING_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_BILLING_REMINDER_DAYS: z.coerce.number().int().min(1).max(30).default(7),

  // Release 15 — travel & mobility
  NEXUS_TRAVEL_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_TRAVEL_SEARCH_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),

  // Release 16 — investments & wealth (read-only, informational)
  NEXUS_INVESTMENTS_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_INVESTMENTS_STALE_HOURS: z.coerce.number().int().min(1).max(720).default(48),

  // Release 17 — tax centre (estimates only, no filing/government integration)
  NEXUS_TAX_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_TAX_DEFAULT_FINANCIAL_YEAR: z.string().trim().min(7).max(10).default("2025-26"),

  // Release 18 — global finance. All provider capabilities are OFF by default.
  NEXUS_GLOBAL_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_GLOBAL_FX_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_GLOBAL_PAYMENTS_SANDBOX_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_GLOBAL_RATE_STALE_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  NEXUS_GLOBAL_DEFAULT_DISPLAY_CURRENCY: z.string().trim().length(3).regex(/^[A-Z]{3}$/).default("INR"),

  // Release 19 — customer support & resolution centre (case management only).
  NEXUS_SUPPORT_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_SUPPORT_ATTACHMENT_MAX_BYTES: z.coerce.number().int().min(1024).max(25 * 1024 * 1024).default(5 * 1024 * 1024),
  NEXUS_SUPPORT_INACTIVITY_REMINDER_HOURS: z.coerce.number().int().min(1).max(720).default(48),
  NEXUS_SUPPORT_HELP_REVIEW_DAYS: z.coerce.number().int().min(1).max(365).default(90),

  // Release 20 — account security, privacy and identity protection.
  NEXUS_SECURITY_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NEXUS_SECURITY_MFA_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  NEXUS_SECURITY_MFA_CHALLENGE_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  NEXUS_SECURITY_STEP_UP_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(10),
  NEXUS_SECURITY_RECOVERY_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  NEXUS_SECURITY_EXPORT_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
})
  .superRefine((values, ctx) => {
    if (values.NODE_ENV !== "production") {
      return;
    }
    if (values.PASSWORD_RESET_DEV_MODE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["PASSWORD_RESET_DEV_MODE"],
        message: "PASSWORD_RESET_DEV_MODE must be false in production.",
      });
    }
    if (!values.TOKEN_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TOKEN_ENCRYPTION_KEY"],
        message: "TOKEN_ENCRYPTION_KEY must be set in production.",
      });
    }
  });

let cached: z.infer<typeof envSchema> | null = null;

export function getServerEnv() {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const flattened = parsed.error.flatten();
    const fieldErrors = flattened.fieldErrors;
    const formErrors = flattened.formErrors;
    const messages: string[] = [];
    for (const [field, errors] of Object.entries(fieldErrors ?? {})) {
      for (const error of errors ?? []) {
        messages.push(`${field}: ${error}`);
      }
    }
    for (const error of formErrors ?? []) {
      messages.push(error);
    }
    const message = messages.join("; ");
    throw new Error(`Invalid server environment: ${message}`);
  }

  cached = parsed.data;
  return cached;
}

export function isProduction(): boolean {
  return getServerEnv().NODE_ENV === "production";
}

export function appBaseUrl(): URL {
  return new URL(getServerEnv().APP_URL);
}

export function isSecureCookie(): boolean {
  // Cookies follow the configured public URL scheme. A production deployment
  // must set APP_URL to https://; a local HTTP environment cannot use Secure
  // cookies because browsers and HTTP clients will not send them back.
  return appBaseUrl().protocol === "https:";
}
