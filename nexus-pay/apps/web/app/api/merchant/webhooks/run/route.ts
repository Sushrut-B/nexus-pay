import type { NextRequest } from "next/server";
import { assertMutationRequest } from "@/lib/api/csrf";
import { enforceRateLimitOrThrow } from "@/lib/api/rate-limit";
import { ApiError, getRequestId, handleRouteError, jsonOk } from "@/lib/api/response";
import { requireMerchantUser } from "@/lib/merchant/api-guard";
import { runWebhookWorker } from "@/lib/merchant/webhook-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

let webhookRunInProgress = false;

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  try {
    assertMutationRequest(request);
    const user = await requireMerchantUser();
    enforceRateLimitOrThrow(`webhook-run:${user.id}`, 5, 60_000);
    if (webhookRunInProgress) {
      throw new ApiError(503, "INTERNAL_SERVER_ERROR", "A webhook delivery run is already in progress. Wait and retry.");
    }
    webhookRunInProgress = true;
    try {
      return jsonOk(await runWebhookWorker(25), requestId);
    } finally {
      webhookRunInProgress = false;
    }
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
