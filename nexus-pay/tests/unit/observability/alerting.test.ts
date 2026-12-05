import { describe, expect, it } from "vitest";
import { listAlertRules } from "@/lib/observability/alerting";
import { metricsSnapshot } from "@/lib/resilience/metrics";

function counterValue(name: string, labels: Record<string, string>): number {
  const snapshot = metricsSnapshot();
  return snapshot.counters
    .filter((c) => c.name === name)
    .filter((c) => {
      return Object.entries(labels).every(([k, v]) => c.labels[k] === v);
    })
    .reduce((sum, c) => sum + c.value, 0);
}

describe("Alert rules catalog", () => {
  it("defines alerts for all important categories", () => {
    const rules = listAlertRules();
    const names = rules.map((r) => r.name);
    expect(names).toContain("api_error_rate_increase");
    expect(names).toContain("settlement_outcome_unknown");
    expect(names).toContain("reconciliation_backlog");
    expect(names).toContain("database_unavailable");
    expect(names).toContain("database_pool_exhaustion");
    expect(names).toContain("raftline_nodes_unavailable");
    expect(names).toContain("circuit_breaker_open");
    expect(names).toContain("queue_depth_growing");
    expect(names).toContain("dead_letter_growth");
    expect(names).toContain("provider_sustained_failures");
    expect(names).toContain("duplicate_execution_protection_violation");
  });

  it("each rule has required fields", () => {
    for (const rule of listAlertRules()) {
      expect(rule.name).toBeDefined();
      expect(["SEV-1", "SEV-2", "SEV-3", "SEV-4"]).toContain(rule.severity);
      expect(rule.affectedService).toBeDefined();
      expect(rule.triggerCondition).toBeDefined();
      expect(rule.evaluationWindowMs).toBeGreaterThan(0);
      expect(rule.businessImpact).toBeDefined();
      expect(rule.owner).toBeDefined();
      expect(rule.runbook).toBeDefined();
      expect(rule.recoveryGuidance).toBeDefined();
      expect(rule.groupKey).toBeDefined();
    }
  });

  it("SEV-1 rules exist for financial integrity", () => {
    const sev1 = listAlertRules().filter((r) => r.severity === "SEV-1");
    expect(sev1.length).toBeGreaterThan(0);
    expect(sev1.some((r) => r.name === "settlement_outcome_unknown")).toBe(true);
    expect(
      sev1.some((r) => r.name === "duplicate_execution_protection_violation"),
    ).toBe(true);
  });
});
