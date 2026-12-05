import { beforeEach, describe, expect, it } from "vitest";
import {
  recordLatency,
  recordTraffic,
  recordPaymentOperation,
  recordWebhookArrival,
  recordJobCreated,
  recordError,
  recordCircuitBreakerOpen,
  recordRetryExhausted,
  recordSaturation,
  recordPoolAcquisitionLatency,
  recordRateLimitRejection,
  recordQueueDepth,
  recordOldestJobAge,
  timeBoundary,
  recordBoundaryCall,
} from "@/lib/observability/golden-signals";
import { metricsSnapshot, resetMetricsForTesting } from "@/lib/resilience/metrics";

function counterValue(name: string, labels: Record<string, string>): number {
  const snapshot = metricsSnapshot();
  return snapshot.counters
    .filter((c) => c.name === name)
    .filter((c) => {
      return Object.entries(labels).every(([k, v]) => c.labels[k] === v);
    })
    .reduce((sum, c) => sum + c.value, 0);
}

function gaugeValue(name: string, labels: Record<string, string>): number | null {
  const snapshot = metricsSnapshot();
  const match = snapshot.gauges.find(
    (g) =>
      g.name === name &&
      Object.entries(labels).every(([k, v]) => g.labels[k] === v),
  );
  return match ? match.value : null;
}

describe("Four Golden Signals", () => {
  beforeEach(() => {
    resetMetricsForTesting();
  });

  describe("Latency", () => {
    it("records API latency with outcome classification", () => {
      recordLatency("api", 45.5, "ok");
      recordLatency("api", 1200.0, "error");
      recordLatency("api", 5000.0, "timeout");

      const snapshot = metricsSnapshot();
      const apiOk = snapshot.histograms.find(
        (h) => h.name === "nexus_pay_latency_api_duration_ms" &&
          h.labels.outcome === "ok",
      );
      const apiError = snapshot.histograms.find(
        (h) => h.name === "nexus_pay_latency_api_duration_ms" &&
          h.labels.outcome === "error",
      );
      const apiTimeout = snapshot.histograms.find(
        (h) => h.name === "nexus_pay_latency_api_duration_ms" &&
          h.labels.outcome === "timeout",
      );
      expect(apiOk).toBeDefined();
      expect(apiError).toBeDefined();
      expect(apiTimeout).toBeDefined();
      expect(apiOk!.count).toBe(1);
      expect(apiError!.count).toBe(1);
      expect(apiTimeout!.count).toBe(1);
    });

    it("records database query latency", () => {
      recordLatency("database", 12.3, "ok");
      const h = metricsSnapshot().histograms.find(
        (h) => h.name === "nexus_pay_latency_database_duration_ms",
      );
      expect(h).toBeDefined();
      expect(h!.count).toBe(1);
    });

    it("records raftline call latency", () => {
      recordLatency("raftline", 85.0, "ok");
      const h = metricsSnapshot().histograms.find(
        (h) => h.name === "nexus_pay_latency_raftline_duration_ms",
      );
      expect(h).toBeDefined();
      expect(h!.count).toBe(1);
    });
  });

  describe("Traffic", () => {
    it("records API request traffic", () => {
      recordTraffic({ boundary: "api", method: "POST", route: "/api/payments/send", status: "200" });
      expect(counterValue("nexus_pay_traffic_requests_total", {
        boundary: "api", method: "POST", route: "/api/payments/send", status: "200",
      })).toBe(1);
    });

    it("records payment operation volume", () => {
      recordPaymentOperation("payment_send", "settled");
      expect(counterValue("nexus_pay_traffic_payment_operations_total", {
        operation: "payment_send", status: "settled",
      })).toBe(1);
    });

    it("records webhook arrivals", () => {
      recordWebhookArrival("payment.settled", "biller-provider");
      expect(counterValue("nexus_pay_traffic_webhook_arrivals_total", {
        eventType: "payment.settled", source: "biller-provider",
      })).toBe(1);
    });

    it("records job creation", () => {
      recordJobCreated("scheduled_payment", "scheduler");
      expect(counterValue("nexus_pay_traffic_jobs_created_total", {
        jobType: "scheduled_payment", queue: "scheduler",
      })).toBe(1);
    });
  });

  describe("Errors", () => {
    it("records business rejections separately from technical failures", () => {
      recordError({
        boundary: "api",
        category: "business_rejection",
        statusCode: 409,
      });
      recordError({
        boundary: "database",
        category: "database_timeout",
      });

      expect(counterValue("nexus_pay_errors_total", {
        boundary: "api", category: "business_rejection", status_code: "409",
      })).toBe(1);
      expect(counterValue("nexus_pay_errors_total", {
        boundary: "database", category: "database_timeout",
      })).toBe(1);
    });

    it("records webhook signature failures", () => {
      recordError({
        boundary: "webhook",
        category: "webhook_signature_failure",
      });
      expect(counterValue("nexus_pay_errors_total", {
        boundary: "webhook", category: "webhook_signature_failure",
      })).toBe(1);
    });

    it("records circuit breaker openings", () => {
      recordCircuitBreakerOpen("raftline-node-3");
      expect(counterValue("nexus_pay_errors_circuit_breaker_open_total", {
        dependency: "raftline-node-3",
      })).toBe(1);
    });

    it("records retry exhaustion", () => {
      recordRetryExhausted("external-biller");
      expect(counterValue("nexus_pay_errors_retry_exhausted_total", {
        dependency: "external-biller",
      })).toBe(1);
    });
  });

  describe("Saturation", () => {
    it("records database pool utilization", () => {
      recordSaturation(85, { resource: "db_pool", pool: "primary" });
      expect(gaugeValue("nexus_pay_saturation_gauge", {
        resource: "db_pool", pool: "primary",
      })).toBe(85);
    });

    it("records connection acquisition latency", () => {
      recordPoolAcquisitionLatency(45.0);
      const h = metricsSnapshot().histograms.find(
        (h) => h.name === "nexus_pay_saturation_db_pool_acquisition_duration_ms",
      );
      expect(h).toBeDefined();
      expect(h!.count).toBe(1);
    });

    it("records rate-limit rejections by scope", () => {
      recordRateLimitRejection("user");
      recordRateLimitRejection("merchant");
      expect(counterValue("nexus_pay_saturation_rate_limit_rejections_total", {
        scope: "user",
      })).toBe(1);
      expect(counterValue("nexus_pay_saturation_rate_limit_rejections_total", {
        scope: "merchant",
      })).toBe(1);
    });

    it("records queue depth and oldest job age", () => {
      recordQueueDepth("webhook-delivery", 120);
      recordOldestJobAge("webhook-delivery", 540_000);
      expect(gaugeValue("nexus_pay_saturation_queue_depth_gauge", {
        queue: "webhook-delivery",
      })).toBe(120);
      expect(gaugeValue("nexus_pay_saturation_queue_oldest_job_age_ms", {
        queue: "webhook-delivery",
      })).toBe(540_000);
    });
  });

  describe("Timing wrappers", () => {
    it("timeBoundary records latency and classifies ok outcome", async () => {
      const result = await timeBoundary("external", async () => {
        return "provider-ok";
      });
      expect(result).toBe("provider-ok");
      const snapshot = metricsSnapshot();
      expect(snapshot.histograms.some(
        (h) => h.name.startsWith("nexus_pay_latency_external"),
      )).toBe(true);
    });

    it("recordBoundaryCall records error outcome on failure", async () => {
      await expect(
        recordBoundaryCall("raftline", async () => {
          throw new Error("raftline down");
        }),
      ).rejects.toThrow("raftline down");
      const snapshot = metricsSnapshot();
      const timeoutOrError = snapshot.histograms.some(
        (h) => h.name === "nexus_pay_latency_raftline_duration_ms" &&
          (h.labels.outcome === "error" || h.labels.outcome === "timeout"),
      );
      expect(timeoutOrError).toBe(true);
    });
  });
});
