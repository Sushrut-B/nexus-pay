import { describe, expect, it } from "vitest";
import {
  aggregateCategorySpending,
  calculateBudgetUtilization,
  calculateCustomSplit,
  calculateEqualSplit,
  calculateRemainingBudget,
  detectRecurringPatterns,
  getScenarioExplanation,
  type RecurringSubscriptionInput,
  type RiskScenario,
} from "@/lib/landing/previewHelpers";

describe("Release 2 preview helpers (deterministic AI finance previews)", () => {
  describe("calculateEqualSplit", () => {
    it("splits evenly with no remainder", () => {
      expect(calculateEqualSplit(240_000, 4)).toEqual([60_000, 60_000, 60_000, 60_000]);
    });

    it("distributes remainders deterministically to the leading shares", () => {
      expect(calculateEqualSplit(100, 3)).toEqual([34, 33, 33]);
      expect(calculateEqualSplit(10, 3)).toEqual([4, 3, 3]);
    });

    it("returns the whole amount for a single participant", () => {
      expect(calculateEqualSplit(500, 1)).toEqual([500]);
    });

    it("never returns zero shares", () => {
      expect(calculateEqualSplit(1, 10)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    });
  });

  describe("calculateCustomSplit", () => {
    it("validates a consistent custom allocation", () => {
      const result = calculateCustomSplit(240_000, [90_000, 70_000, 50_000, 30_000]);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.allocations).toEqual([90_000, 70_000, 50_000, 30_000]);
        expect(result.totalAllocated).toBe(240_000);
        expect(result.unallocatedMinor).toBe(0);
      }
    });

    it("reports remaining unallocated amount", () => {
      const result = calculateCustomSplit(240_000, [60_000, 60_000]);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.unallocatedMinor).toBe(120_000);
      }
    });

    it("rejects negative shares", () => {
      const result = calculateCustomSplit(240_000, [90_000, -10_000, 80_000, 80_000]);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("NON_POSITIVE");
    });

    it("rejects allocations exceeding the total", () => {
      const result = calculateCustomSplit(240_000, [100_000, 100_000, 100_000, 100_000]);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("EXCEEDS_TOTAL");
    });

    it("rejects an empty allocation list", () => {
      const result = calculateCustomSplit(240_000, []);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("EMPTY");
    });
  });

  describe("calculateBudgetUtilization", () => {
    it("computes percentage to one decimal place", () => {
      expect(calculateBudgetUtilization(2_000_000, 1_250_000)).toBe(62.5);
      expect(calculateBudgetUtilization(10_000, 3_333)).toBe(33.3);
    });

    it("caps at 100 percent when over budget", () => {
      expect(calculateBudgetUtilization(2_000_000, 2_500_000)).toBe(100);
    });

    it("returns zero for a non-positive budget", () => {
      expect(calculateBudgetUtilization(0, 500)).toBe(0);
      expect(calculateBudgetUtilization(-100, 500)).toBe(0);
    });
  });

  describe("calculateRemainingBudget", () => {
    it("returns remaining capacity", () => {
      expect(calculateRemainingBudget(2_000_000, 1_250_000)).toBe(750_000);
    });

    it("can go negative when overspent", () => {
      expect(calculateRemainingBudget(2_000_000, 2_500_000)).toBe(-500_000);
    });
  });

  describe("aggregateCategorySpending", () => {
    it("aggregates categories into a reconciled total", () => {
      const result = aggregateCategorySpending([
        { category: "Dining", amountMinor: 350_000 },
        { category: "Shopping", amountMinor: 280_000 },
        { category: "Transport", amountMinor: 220_000 },
        { category: "Groceries", amountMinor: 250_000 },
        { category: "Subscriptions", amountMinor: 150_000 },
      ]);
      expect(result.totalMinor).toBe(1_250_000);
      expect(result.categories).toHaveLength(5);
    });

    it("handles an empty list", () => {
      const result = aggregateCategorySpending([]);
      expect(result.totalMinor).toBe(0);
      expect(result.categories).toEqual([]);
    });
  });

  describe("detectRecurringPatterns", () => {
    it("detects monthly recurring subscriptions", () => {
      const inputs: RecurringSubscriptionInput[] = [
        { name: "Music subscription", amountMinor: 199_00, cadence: "MONTHLY" },
        { name: "Video subscription", amountMinor: 299_00, cadence: "MONTHLY" },
        { name: "Cloud storage", amountMinor: 149_00, cadence: "MONTHLY" },
        { name: "One-off purchase", amountMinor: 500_00, cadence: "ONCE" },
      ];
      const detected = detectRecurringPatterns(inputs);
      expect(detected).toHaveLength(3);
      expect(detected.every((item) => item.detected)).toBe(true);
      const total = detected.reduce((sum, item) => sum + item.amountMinor, 0);
      expect(total).toBe(647_00);
    });
  });

  describe("getScenarioExplanation", () => {
    it("returns the advisory explanation unchanged", () => {
      const scenario: RiskScenario = {
        id: "UNUSUAL",
        transactionId: "NPX-TRX-10242",
        amountMinor: 750_000,
        currency: "INR",
        merchant: "Unknown Sample Merchant",
        status: "NEEDS_REVIEW",
        riskIndicator: "Unusual activity pattern",
        explanation: "This transfer differs from the spending pattern.",
        recommendedAction: "Review Transaction",
      };
      expect(getScenarioExplanation(scenario)).toBe(
        "This transfer differs from the spending pattern.",
      );
    });
  });
});
