import type { NextRequest } from "next/server";
import { requireControl } from "@/lib/control/api-guard";
import { getReliabilityView } from "@/lib/control/reliability-service";
import { recordAdminAudit } from "@/lib/control/audit";
import { handleRouteError, jsonOk } from "@/lib/api/response";
import { getRequestId } from "@/lib/api/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  try {
    const context = await requireControl("VIEWER");
    const view = await getReliabilityView();
    await recordAdminAudit({
      actorId: context.id,
      actorEmail: context.email,
      actorRole: context.roleName,
      action: "RELIABILITY_VIEW",
      targetType: "reliability",
      targetId: "overview",
      outcome: "SUCCESS",
    });
    return jsonOk(view, requestId);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
