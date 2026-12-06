/**
 * Phase 5 — release engineering health and readiness checks.
 *
 * - Liveness (`/healthz`): process is alive and able to serve. Intentionally
 *   cheap; no dependency checks.
 * - Readiness (`/readyz`): dependencies required for safe traffic are healthy.
 */
import { prisma } from "@nexus/database";

export type HealthStatus = "ok" | "unavailable";

export interface HealthCheckResult {
  status: HealthStatus;
  checks: Array<{ name: string; ok: boolean; error?: string }>;
}

export interface HealthCheck {
  name: string;
  run: () => Promise<void>;
}

export const livenessCheck: HealthCheck = {
  name: "liveness",
  run: async () => undefined,
};

export async function runHealthChecks(checks: HealthCheck[]): Promise<HealthCheckResult> {
  const results: Array<{ name: string; ok: boolean; error?: string }> = [];
  for (const check of checks) {
    try {
      await check.run();
      results.push({ name: check.name, ok: true });
    } catch (error) {
      results.push({
        name: check.name,
        ok: false,
        error: error instanceof Error ? error.message : "unknown_error",
      });
    }
  }
  const status: HealthStatus = results.length > 0 && results.every((r) => r.ok) ? "ok" : "unavailable";
  return { status, checks: results };
}

export async function checkLiveness(): Promise<HealthCheckResult> {
  return runHealthChecks([livenessCheck]);
}

export async function checkReadiness(checks: HealthCheck[] = [databaseHealthCheck]): Promise<HealthStatus> {
  const result = await runHealthChecks(checks);
  return result.status;
}

export const databaseHealthCheck: HealthCheck = {
  name: "database",
  run: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
};
