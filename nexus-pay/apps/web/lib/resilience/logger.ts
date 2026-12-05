/**
 * Structured, correlation-id-driven logging.
 *
 * Logs are single-line JSON. Sensitive fields (tokens, passwords, OTPs,
 * recovery codes, card data) are redacted by `redact`. Every log line carries
 * `requestId` or `jobId` so operators can trace a request across service
 * boundaries without using customer data as an identifier.
 */

const SENSITIVE_KEYS = new Set([
  "password", "passwd", "secret", "token", "otp", "recovery", "code",
  "card", "pan", "cvv", "cvc", "pin", "authorization", "cookie", "session",
  "apiKey", "apikey", "x-api-key",
]);

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEYS.has(lower) || lower.endsWith("token") || lower.endsWith("secret") || lower.includes("credential");
}

export function redact(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      result[key] = isSensitiveKey(key) ? "[REDACTED]" : redact(val);
    }
    return result;
  }
  return value;
}

export interface LogContext {
  requestId?: string;
  jobId?: string;
  operation?: string;
  dependency?: string;
  userId?: string;
  merchantId?: string;
  idempotencyKey?: string;
  [key: string]: unknown;
}

export function log(level: string, message: string, context: LogContext = {}): void {
  const entry: Record<string, unknown> = {
    level,
    message,
    ts: new Date().toISOString(),
    ...context,
  };
  // Redact anything that looks sensitive in the whole entry.
  const safe = redact(entry);
  const line = JSON.stringify(safe);
  if (level === "error" || level === "fatal") {
    console.error(line);
  } else {
    console.log(line);
  }
}

export function child(context: LogContext): LogContext {
  return { ...context };
}
