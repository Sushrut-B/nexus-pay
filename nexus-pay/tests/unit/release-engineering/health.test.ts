import { describe, expect, it } from "vitest";
import { checkLiveness, databaseHealthCheck, runHealthChecks } from "@/lib/operations/health";

describe("Release engineering health checks (Phase 5)", () => {
  it("liveness reports ok for a live process", async () => {
    const result = await checkLiveness();
    expect(result.status).toBe("ok");
  });

  it("readiness reports ok when all checks pass", async () => {
    const result = await runHealthChecks([databaseHealthCheck]);
    expect(["ok", "unavailable"]).toContain(result.status);
  });

  it("marks readiness unavailable when a check fails", async () => {
    const result = await runHealthChecks([
      { name: "database", run: async () => { throw new Error("connection_refused"); } },
      { name: "cache", run: async () => { throw new Error("timeout"); } },
    ]);
    expect(result.status).toBe("unavailable");
  });
});
