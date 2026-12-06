import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Phase 5 — liveness probe.
 * Confirms the application process is alive. Cheap by design; no dependency checks.
 */
export async function GET() {
  return NextResponse.json(
    { status: "ok", component: "nexus-pay-web", timestamp: new Date().toISOString() },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
