import { NextResponse } from "next/server";
import { checkReadiness, databaseHealthCheck } from "@/lib/operations/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Phase 5 — readiness probe.
 * Verifies dependencies required for safe traffic (database). Returns 200 when
 * ready, 503 when a mandatory dependency is unavailable.
 */
export async function GET() {
  const status = await checkReadiness([databaseHealthCheck]);
  return NextResponse.json(
    { status, timestamp: new Date().toISOString() },
    { status: status === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
