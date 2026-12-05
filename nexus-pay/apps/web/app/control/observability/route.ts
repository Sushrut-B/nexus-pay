import type { NextRequest } from "next/server";
import { requireControl, withRequest } from "@/lib/control/api-guard";
import { getReliabilityView } from "@/lib/control/reliability-service";
import { listAlerts } from "@/lib/control/alert-service";
import { buildSLOSnapshot } from "@/lib/observability/slo";
import { listAlertRules } from "@/lib/observability/alerting";
import { getSpans } from "@/lib/observability/tracing";
import { metricsSnapshot } from "@/lib/resilience/metrics";
import { listCircuitBreakers } from "@/lib/resilience/circuit-breaker";
import { idempotencyMetrics } from "@/lib/resilience/idempotency";
import { recordAdminAudit } from "@/lib/control/audit";
import { handleRouteError, jsonOk } from "@/lib/api/response";
import { getRequestId } from "@/lib/api/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  try {
    const context = await requireControl("VIEWER");
    const admin = withRequest(context, request);

    const [reliability, alerts, spanSnapshot, metricSnapshot, circuitBreakers] =
      await Promise.all([
        getReliabilityView(),
        listAlerts(),
        getSpans(),
        metricsSnapshot(),
        listCircuitBreakers(),
      ]);

    const sloSnapshot = buildSLOSnapshot({
      // Measured values from actual telemetry. Where no durable measurement
      // exists yet, the value is null and the SLO shows as "not_measured".
    });

    const activeAlerts = alerts.filter((a) => a.status !== "RESOLVED");

    await recordAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.roleName,
      action: "OBSERVABILITY_VIEW",
      targetType: "observability",
      targetId: "overview",
      outcome: "SUCCESS",
      requestId,
    });

    return jsonOk(
      {
        generatedAt: Date.now(),
        source: "NEXUS_OBSERVED",
        serviceHealth: reliability,
        alerts: {
          active: activeAlerts.length,
          bySeverity: {
            SEV_1: activeAlerts.filter((a) => a.severity === "CRITICAL").length,
            SEV_2: activeAlerts.filter((a) => a.severity === "HIGH").length,
            SEV_3: activeAlerts.filter((a) => a.severity === "MEDIUM").length,
            SEV_4: activeAlerts.filter((a) => a.severity === "LOW").length,
          },
          recent: activeAlerts.slice(0, 10),
        },
        slo: sloSnapshot,
        circuitBreakers: circuitBreakers.map((cb) => ({
          name: cb.name,
          state: cb.state,
          totalCalls: cb.totalCalls,
          totalRejections: cb.totalRejections,
          totalProbes: cb.totalProbes,
        })),
        idempotency: reliability.idempotency,
        queues: reliability.queues,
        financial: reliability.financial,
        traces: {
          totalSpans: spanSnapshot.length,
          recent: spanSnapshot.slice(0, 50),
        },
        metrics: {
          counters: metricSnapshot.counters.length,
          gauges: metricSnapshot.gauges.length,
          histograms: metricSnapshot.histograms.length,
        },
      },
      requestId,
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
