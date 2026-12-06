async function verifyDatabaseReady(attempts = 5, delayMs = 2000): Promise<boolean> {
  // Phase 5 — fail-fast startup: the web process must not serve traffic before
  // the mandatory database dependency is reachable. Bounded retries only.
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const { checkReadiness, databaseHealthCheck } = await import("@/lib/operations/health");
    const status = await checkReadiness([databaseHealthCheck]);
    if (status === "ok") return true;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const databaseReady = await verifyDatabaseReady();
    if (!databaseReady) {
      throw new Error("Nexus Pay failed startup readiness check: database unavailable");
    }
    const { startScheduler } = await import("@/lib/finance/schedule-worker");
    const { startWebhookWorker } = await import("@/lib/merchant/webhook-worker");
    const { startBillingWorker } = await import("@/lib/subscription/billing-worker");
    const { startRewardsWorker } = await import("@/lib/rewards/rewards-worker-bootstrap");
    const { startFinanceWorker } = await import("@/lib/finance-intelligence/finance-worker-bootstrap");
    const { startAccountsWorker } = await import("@/lib/accounts/accounts-worker-bootstrap");
    const { startCreditWorker } = await import("@/lib/credit/credit-worker-bootstrap");
    const { startInsuranceWorker } = await import("@/lib/insurance/insurance-worker-bootstrap");
    const { startFraudWorker } = await import("@/lib/fraud/fraud-bootstrap");
    const { startBillPaymentWorker } = await import("@/lib/billing/billing-worker-bootstrap");
    const { startTravelWorker } = await import("@/lib/travel/travel-worker-bootstrap");
    const { startInvestmentWorker } = await import("@/lib/investments/investment-worker-bootstrap");
    const { startTaxWorker } = await import("@/lib/tax/tax-worker-bootstrap");
    const { startGlobalWorker } = await import("@/lib/global/global-worker-bootstrap");
    const { startSupportWorker } = await import("@/lib/support/support-worker-bootstrap");
    const { startSecurityWorker } = await import("@/lib/identity/security-worker-bootstrap");
    startScheduler();
    startWebhookWorker();
    startBillingWorker();
    startRewardsWorker();
    startFinanceWorker();
    startAccountsWorker();
    startCreditWorker();
    startInsuranceWorker();
    startFraudWorker();
    startBillPaymentWorker();
    startTravelWorker();
    startInvestmentWorker();
    startTaxWorker();
    startGlobalWorker();
    startSupportWorker();
    startSecurityWorker();

    // Graceful shutdown: finish in-flight work within deadlines, then release
    // the database pool. Next.js calls register() once per server process.
    const { installSignalHandlers } = await import("@/lib/resilience/shutdown");
    installSignalHandlers();
  }
}
