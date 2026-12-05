import type { NextRequest } from "next/server";
import { assertMutationRequest } from "@/lib/api/csrf";
import { enforceRateLimitOrThrow } from "@/lib/api/rate-limit";
import { ApiError, getRequestId, handleRouteError, jsonOk } from "@/lib/api/response";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { runDueExecutions } from "@/lib/finance/schedule-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

let schedulerRunInProgress = false;

/** Manual scheduler trigger for operators and local development. */
export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  try {
    assertMutationRequest(request);
    const auth = await getAuthenticatedUser();
    if (!auth) throw new ApiError(401, "AUTHENTICATION_ERROR", "Please sign in to continue.");
    enforceRateLimitOrThrow(`scheduler-run:${auth.user.id}`, 5, 60_000);
    if (schedulerRunInProgress) {
      throw new ApiError(503, "INTERNAL_SERVER_ERROR", "A scheduler run is already in progress. Wait and retry.");
    }
    schedulerRunInProgress = true;
    try {
      return jsonOk(await runDueExecutions(25), requestId);
    } finally {
      schedulerRunInProgress = false;
    }
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
