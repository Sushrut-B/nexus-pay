import { describe, expect, it } from "vitest";
import {
  buildSLOSnapshot,
  computeErrorBudget,
  sloBurnRateAlert,
  SLO_DEFINITIONS,
} from "@/lib/observability/slo";

describe("SLO / SLI definitions", () => {
  it("defines SLIs for all important user journeys", () => {
    const names = Object.keys(SLO_DEFINITIONS);
    expect(names).toContain("login_success_rate");
    expect(names).toContain("wallet_balance_retrieval_availability");
    expect(names).toContain("payment_initiation_availability");
    expect(names).toContain("payment_confirmation_latency_p99");
    expect(names).toContain("transaction_history_availability");
    expect(names).toContain("merchant_checkout_availability");
    expect(names).toContain("webhook_processing_success_rate");
    expect(names).toContain("background_job_completion_rate");
  });

  it("each SLI has required fields", () => {
    for (const def of Object.values(SLO_DEFINITIONS)) {
      expect(def.name).toBeDefined();
      expect(def.description).toBeDefined();
      expect(def.eligibleEvents).toBeDefined();
      expect(def.successDefinition).toBeDefined();
      expect(def.exclusionCriteria).toBeDefined();
      expect(def.measurementWindow).toBeDefined();
      expect(typeof def.target).toBe("number");
      expect(["ratio", "percent", "ms"]).toContain(def.unit);
      if (def.unit === "ratio" || def.unit === "percent") {
        expect(def.target).toBeGreaterThan(0);
        expect(def.target).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("computeErrorBudget", () => {
  it("returns within budget when measured meets target", () => {
    const budget = computeErrorBudget("login_success_rate", 0.9995);
    expect(budget.status).toBe("within_budget");
    expect(budget.budgetRemaining).toBe(1);
    expect(budget.budgetConsumedPercent).toBe(0);
  });

  it("returns burning budget when measured is below target but not exhausted", () => {
    // target 0.999, burning at 80% consumed means measured = 0.999 * 0.2 = 0.1998
    const budget = computeErrorBudget("login_success_rate", 0.19);
    expect(budget.status).toBe("burning");
    expect(budget.budgetConsumedPercent).toBeGreaterThan(0);
    expect(budget.budgetConsumedPercent).toBeLessThan(100);
  });

  it("returns exhausted budget when measured is far below target", () => {
    const budget = computeErrorBudget("login_success_rate", 0.0);
    expect(budget.status).toBe("exhausted");
    expect(budget.budgetConsumedPercent).toBe(100);
  });

  it("handles latency SLI (ms unit)", () => {
    const budget = computeErrorBudget("payment_confirmation_latency_p99", 3000); // target 5000ms
    expect(budget.status).toBe("within_budget");
    expect(budget.budgetRemaining).toBe(1);

    // Burning at 80% consumed means compliance <= 0.2, so measured >= 5000/0.2 = 25000ms
    const slowBudget = computeErrorBudget("payment_confirmation_latency_p99", 50000);
    expect(slowBudget.status).toBe("burning");
    expect(slowBudget.budgetConsumedPercent).toBeGreaterThan(0);
  });

  it("returns not_measured when no measured value", () => {
    const budget = computeErrorBudget("login_success_rate", null);
    expect(budget.status).toBe("not_measured");
    expect(budget.measured).toBeNull();
    expect(budget.budgetRemaining).toBeNull();
  });
});

describe("buildSLOSnapshot", () => {
  it("marks all objectives as proposed (not measured)", () => {
    const snapshot = buildSLOSnapshot();
    expect(snapshot.generatedAt).toBeDefined();
    expect(snapshot.objectives.length).toBeGreaterThan(0);
    for (const obj of snapshot.objectives) {
      expect(obj.targetType).toBe("proposed");
      expect(obj.target).toBeDefined();
      expect(obj.unit).toBeDefined();
    }
    expect(snapshot.errorBudgets.length).toBe(snapshot.objectives.length);
  });

  it("includes measured values when supplied", () => {
    const snapshot = buildSLOSnapshot({
      login_success_rate: 0.9995,
    });
    const loginBudget = snapshot.errorBudgets.find((b) => b.name === "login_success_rate");
    expect(loginBudget).toBeDefined();
    expect(loginBudget!.measured).toBe(0.9995);
    expect(loginBudget!.status).toBe("within_budget");
  });

  it("shows not_measured for SLIs without measured values", () => {
    const snapshot = buildSLOSnapshot();
    const webhookBudget = snapshot.errorBudgets.find(
      (b) => b.name === "webhook_processing_success_rate",
    );
    expect(webhookBudget).toBeDefined();
    expect(webhookBudget!.status).toBe("not_measured");
    expect(webhookBudget!.measured).toBeNull();
  });
});

describe("sloBurnRateAlert", () => {
  it("fires SEV-2 when budget is exhausted", () => {
    const result = sloBurnRateAlert({
      name: "login_success_rate",
      target: 0.999,
      measured: 0.5,
      budgetRemaining: 0,
      budgetConsumedPercent: 100,
      status: "exhausted",
    });
    expect(result.shouldAlert).toBe(true);
    expect(result.severity).toBe("SEV-2");
    expect(result.message).toContain("exhausted");
  });

  it("fires SEV-3 when budget is burning", () => {
    const result = sloBurnRateAlert({
      name: "login_success_rate",
      target: 0.999,
      measured: 0.99,
      budgetRemaining: 0.5,
      budgetConsumedPercent: 85,
      status: "burning",
    });
    expect(result.shouldAlert).toBe(true);
    expect(result.severity).toBe("SEV-3");
  });

  it("does not fire when within budget", () => {
    const result = sloBurnRateAlert({
      name: "login_success_rate",
      target: 0.999,
      measured: 0.9995,
      budgetRemaining: 1,
      budgetConsumedPercent: 0,
      status: "within_budget",
    });
    expect(result.shouldAlert).toBe(false);
    expect(result.severity).toBeNull();
  });
});
