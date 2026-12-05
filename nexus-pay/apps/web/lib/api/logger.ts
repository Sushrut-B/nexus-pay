import { log } from "@/lib/resilience/logger";

export interface ApiErrorLogContext {
  category?: string;
  errorCode?: string;
  status?: number;
  operation?: string;
  boundary?: string;
}

/**
 * Emit a structured JSON error log entry for unhandled API errors.
 * The entry carries the requestId, error identity, and optional
 * error code / category / status context. Sensitive fields are redacted
 * by the shared logger before the JSON line is emitted.
 */
export function logApiError(
  requestId: string,
  error: unknown,
  context: ApiErrorLogContext = {},
): void {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const errorMessage = error instanceof Error ? error.message : "Unknown error";

  log("error", "api_error", {
    requestId,
    operation: context.operation,
    boundary: context.boundary,
    errorName,
    errorMessage,
    ...(context.errorCode ? { errorCode: context.errorCode } : {}),
    ...(context.category ? { category: context.category } : {}),
    ...(context.status !== undefined ? { status: context.status } : {}),
  });
}
