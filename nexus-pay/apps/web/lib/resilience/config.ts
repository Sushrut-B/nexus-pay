/**
 * Centralized resilience configuration.
 *
 * Every timeout, retry, backoff, circuit-breaker and concurrency limit for
 * Nexus Pay dependency boundaries lives here. Timeouts are never scattered
 * through route handlers, services or SDK code.
 *
 * Environment variables override the documented defaults. All values are in
 * milliseconds unless noted.
 *
 * Timeout philosophy:
 * - Read-only dashboard queries and balance reads: short deadlines.
 * - Financial settlement/funding: longer deadlines, but still bounded.
 * - External providers and AI/model endpoints: bounded and isolated so a slow
 *   dependency cannot exhaust API worker capacity.
 * - The overall deadline always includes every retry attempt; a caller never
 *   waits longer than the overall deadline.
 */

type Positive = number;

/* ------------------------------------------------------------------ */
/* Database                                                           */
/* ------------------------------------------------------------------ */

export const DB = {
  /** Max time to acquire a connection from the pool. */
  connectionAcquisitionTimeoutMs: 5_000,
  /** Max time to establish a new TCP/TLS connection to PostgreSQL. */
  connectionEstablishmentTimeoutMs: 5_000,
  /** Max time for a single query to execute (read-heavy path). */
  queryTimeoutMs: 5_000,
  /** Max time for a financial mutation query to execute. */
  writeQueryTimeoutMs: 8_000,
  /** Max time a transaction may remain open (includes any local work only). */
  transactionTimeoutMs: 10_000,
  /** Max time PostgreSQL keeps an idle transaction open (server setting). */
  idleTransactionTimeoutMs: 60_000,
  /** Max time waiting for a row lock. */
  lockTimeoutMs: 2_000,
  /** Maximum pooled connections. Size for concurrent API workers, not for bursts. */
  poolMaxConnections: 12,
  /** Maximum connections waiting to be acquired before failing fast. */
  poolMaxWaitQueue: 20,
} as const;

/* ------------------------------------------------------------------ */
/* Raftline (authoritative ledger)                                    */
/* ------------------------------------------------------------------ */

export const RAFTLINE = {
  /** Connect + read deadline for an ordinary read call (account lookup, transaction read). */
  readTimeoutMs: 5_000,
  /** Connect + read deadline for a financial write (settle/fund/account create). */
  settlementTimeoutMs: 25_000,
  /** Overall deadline across leader discovery + all retries for one operation. */
  overallDeadlineMs: 35_000,
  /** Leader cache TTL: re-resolve leadership frequently. */
  leaderCacheTtlMs: 5_000,
  /** Per-node cluster-status probe timeout. */
  clusterStatusTimeoutMs: 3_000,
  /** Maximum leader-resolution attempts for one operation. */
  maxLeaderAttempts: 3,
  /** Base delay between leader attempts before jitter. */
  leaderRetryBaseMs: 150,
  /** Maximum delay between leader attempts. */
  leaderRetryMaxMs: 1_000,
} as const;

/* ------------------------------------------------------------------ */
/* External providers (biller, FX, travel, insurance, credit, ...)     */
/* ------------------------------------------------------------------ */

export const EXTERNAL_PROVIDER = {
  connectionTimeoutMs: 3_000,
  readTimeoutMs: 8_000,
  /** Overall deadline across all retry attempts for one provider call. */
  overallDeadlineMs: 20_000,
  maxAttempts: 3,
  baseBackoffMs: 500,
  maxBackoffMs: 8_000,
  /** Jitter applied as a random fraction of the backoff (0.0 - 1.0). */
  jitter: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* AI / model endpoints (noncritical, must not block core payments)    */
/* ------------------------------------------------------------------ */

export const AI_MODEL = {
  connectionTimeoutMs: 2_000,
  readTimeoutMs: 5_000,
  overallDeadlineMs: 10_000,
  maxAttempts: 1, // AI insights are best-effort; never retry blindly
  baseBackoffMs: 1_000,
  maxBackoffMs: 5_000,
  jitter: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* Outbound webhook delivery                                          */
/* ------------------------------------------------------------------ */

export const OUTBOUND_WEBHOOK = {
  connectionTimeoutMs: 2_000,
  readTimeoutMs: 8_000,
  overallDeadlineMs: 10_000,
  maxAttempts: 5,
  baseBackoffMs: 60_000,
  maxBackoffMs: 300_000,
  jitter: 0.25,
} as const;

/* ------------------------------------------------------------------ */
/* API gateway / route protection                                     */
/* ------------------------------------------------------------------ */

export const API = {
  /** Per-user/mutation rate limit window. */
  rateLimitWindowMs: 60_000,
  /** Default per-user mutation limit per window. */
  rateLimitDefault: 30,
  /** Per-user payment limit per window. */
  rateLimitPayment: 8,
  /** Per-user funding limit per window. */
  rateLimitFunding: 8,
  /** Per-user history/list limit per window. */
  rateLimitRead: 60,
  /** Per-user webhook-run limit per window. */
  rateLimitWorkerRun: 5,
  /** Maximum request body bytes. */
  maxRequestBodyBytes: 64 * 1024,
  /** Global in-flight request ceiling. When exceeded, new work is shed. */
  maxInFlightRequests: 200,
  /** Next.js route function ceiling (informational; kept in sync with route maxDuration). */
  routeMaxDurationSeconds: 40,
} as const;

/* ------------------------------------------------------------------ */
/* Queue / worker concurrency                                         */
/* ------------------------------------------------------------------ */

export const QUEUE = {
  /** Maximum concurrent webhook deliveries per worker run. */
  webhookConcurrencyPerRun: 20,
  /** Maximum scheduled-payment executions per scheduler run. */
  schedulerConcurrencyPerRun: 25,
  /** Maximum bill-sync jobs per run. */
  billSyncConcurrencyPerRun: 25,
  /** Oldest job age before an operational alert is raised. */
  oldestJobAlertMs: 15 * 60 * 1000,
  /** Job lease duration. */
  jobLeaseMs: 300_000,
} as const;

/* ------------------------------------------------------------------ */
/* Circuit breakers                                                   */
/* ------------------------------------------------------------------ */

export const CIRCUIT_BREAKER = {
  /** Failures within the window that trip the breaker. */
  failureThreshold: 5,
  /** Rolling window for failure counting. */
  windowMs: 60_000,
  /** Time before a half-open probe is attempted. */
  recoveryWindowMs: 30_000,
  /** Maximum concurrent half-open probe requests. */
  halfOpenMaxProbes: 1,
  /** How long a half-open probe may run. */
  probeTimeoutMs: 5_000,
} as const;

/* ------------------------------------------------------------------ */
/* Retry policy                                                       */
/* ------------------------------------------------------------------ */

export const RETRY = {
  /** Base delay for exponential backoff. */
  baseBackoffMs: 500,
  /** Maximum delay for any single backoff. */
  maxBackoffMs: 8_000,
  /** Jitter as a fraction of the backoff (0.0 = none, 1.0 = full). */
  jitter: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* Resolution                                                         */
/* ------------------------------------------------------------------ */

function parsePositiveInteger(env: Record<string, string | undefined>, key: string, fallback: Positive): Positive {
  const raw = env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function parseDurationMs(env: Record<string, string | undefined>, key: string, fallback: Positive): Positive {
  return parsePositiveInteger(env, key, fallback);
}

/**
 * Load the resilience configuration from the process environment. Unknown or
 * invalid values fall back to the documented defaults above; invalid values
 * are ignored rather than crashing the process, because resilience controls
 * must never cause an outage.
 */
export function loadResilienceConfig(env: Record<string, string | undefined> = process.env): ResilienceConfig {
  return {
    DB: {
      connectionAcquisitionTimeoutMs: parseDurationMs(env, "NEXUS_DB_CONNECTION_ACQUISITION_TIMEOUT_MS", DB.connectionAcquisitionTimeoutMs),
      connectionEstablishmentTimeoutMs: parseDurationMs(env, "NEXUS_DB_CONNECTION_ESTABLISHMENT_TIMEOUT_MS", DB.connectionEstablishmentTimeoutMs),
      queryTimeoutMs: parseDurationMs(env, "NEXUS_DB_QUERY_TIMEOUT_MS", DB.queryTimeoutMs),
      writeQueryTimeoutMs: parseDurationMs(env, "NEXUS_DB_WRITE_QUERY_TIMEOUT_MS", DB.writeQueryTimeoutMs),
      transactionTimeoutMs: parseDurationMs(env, "NEXUS_DB_TRANSACTION_TIMEOUT_MS", DB.transactionTimeoutMs),
      idleTransactionTimeoutMs: parseDurationMs(env, "NEXUS_DB_IDLE_TRANSACTION_TIMEOUT_MS", DB.idleTransactionTimeoutMs),
      lockTimeoutMs: parseDurationMs(env, "NEXUS_DB_LOCK_TIMEOUT_MS", DB.lockTimeoutMs),
      poolMaxConnections: parseDurationMs(env, "NEXUS_DB_POOL_MAX_CONNECTIONS", DB.poolMaxConnections),
      poolMaxWaitQueue: parseDurationMs(env, "NEXUS_DB_POOL_MAX_WAIT_QUEUE", DB.poolMaxWaitQueue),
    },
    RAFTLINE: {
      readTimeoutMs: parseDurationMs(env, "NEXUS_RAFTLINE_READ_TIMEOUT_MS", RAFTLINE.readTimeoutMs),
      settlementTimeoutMs: parseDurationMs(env, "NEXUS_RAFTLINE_SETTLEMENT_TIMEOUT_MS", RAFTLINE.settlementTimeoutMs),
      overallDeadlineMs: parseDurationMs(env, "NEXUS_RAFTLINE_OVERALL_DEADLINE_MS", RAFTLINE.overallDeadlineMs),
      leaderCacheTtlMs: parseDurationMs(env, "NEXUS_RAFTLINE_LEADER_CACHE_TTL_MS", RAFTLINE.leaderCacheTtlMs),
      clusterStatusTimeoutMs: parseDurationMs(env, "NEXUS_RAFTLINE_CLUSTER_STATUS_TIMEOUT_MS", RAFTLINE.clusterStatusTimeoutMs),
      maxLeaderAttempts: parseDurationMs(env, "NEXUS_RAFTLINE_MAX_LEADER_ATTEMPTS", RAFTLINE.maxLeaderAttempts),
      leaderRetryBaseMs: parseDurationMs(env, "NEXUS_RAFTLINE_LEADER_RETRY_BASE_MS", RAFTLINE.leaderRetryBaseMs),
      leaderRetryMaxMs: parseDurationMs(env, "NEXUS_RAFTLINE_LEADER_RETRY_MAX_MS", RAFTLINE.leaderRetryMaxMs),
    },
    EXTERNAL_PROVIDER: {
      connectionTimeoutMs: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_CONNECTION_TIMEOUT_MS", EXTERNAL_PROVIDER.connectionTimeoutMs),
      readTimeoutMs: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_READ_TIMEOUT_MS", EXTERNAL_PROVIDER.readTimeoutMs),
      overallDeadlineMs: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_OVERALL_DEADLINE_MS", EXTERNAL_PROVIDER.overallDeadlineMs),
      maxAttempts: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_MAX_ATTEMPTS", EXTERNAL_PROVIDER.maxAttempts),
      baseBackoffMs: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_BASE_BACKOFF_MS", EXTERNAL_PROVIDER.baseBackoffMs),
      maxBackoffMs: parseDurationMs(env, "NEXUS_EXTERNAL_PROVIDER_MAX_BACKOFF_MS", EXTERNAL_PROVIDER.maxBackoffMs),
      jitter: EXTERNAL_PROVIDER.jitter,
    },
    AI_MODEL: {
      connectionTimeoutMs: parseDurationMs(env, "NEXUS_AI_MODEL_CONNECTION_TIMEOUT_MS", AI_MODEL.connectionTimeoutMs),
      readTimeoutMs: parseDurationMs(env, "NEXUS_AI_MODEL_READ_TIMEOUT_MS", AI_MODEL.readTimeoutMs),
      overallDeadlineMs: parseDurationMs(env, "NEXUS_AI_MODEL_OVERALL_DEADLINE_MS", AI_MODEL.overallDeadlineMs),
      maxAttempts: parseDurationMs(env, "NEXUS_AI_MODEL_MAX_ATTEMPTS", AI_MODEL.maxAttempts),
      baseBackoffMs: parseDurationMs(env, "NEXUS_AI_MODEL_BASE_BACKOFF_MS", AI_MODEL.baseBackoffMs),
      maxBackoffMs: parseDurationMs(env, "NEXUS_AI_MODEL_MAX_BACKOFF_MS", AI_MODEL.maxBackoffMs),
      jitter: AI_MODEL.jitter,
    },
    OUTBOUND_WEBHOOK: {
      connectionTimeoutMs: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_CONNECTION_TIMEOUT_MS", OUTBOUND_WEBHOOK.connectionTimeoutMs),
      readTimeoutMs: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_READ_TIMEOUT_MS", OUTBOUND_WEBHOOK.readTimeoutMs),
      overallDeadlineMs: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_OVERALL_DEADLINE_MS", OUTBOUND_WEBHOOK.overallDeadlineMs),
      maxAttempts: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_MAX_ATTEMPTS", OUTBOUND_WEBHOOK.maxAttempts),
      baseBackoffMs: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_BASE_BACKOFF_MS", OUTBOUND_WEBHOOK.baseBackoffMs),
      maxBackoffMs: parseDurationMs(env, "NEXUS_OUTBOUND_WEBHOOK_MAX_BACKOFF_MS", OUTBOUND_WEBHOOK.maxBackoffMs),
      jitter: OUTBOUND_WEBHOOK.jitter,
    },
    API: {
      rateLimitWindowMs: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_WINDOW_MS", API.rateLimitWindowMs),
      rateLimitDefault: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_DEFAULT", API.rateLimitDefault),
      rateLimitPayment: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_PAYMENT", API.rateLimitPayment),
      rateLimitFunding: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_FUNDING", API.rateLimitFunding),
      rateLimitRead: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_READ", API.rateLimitRead),
      rateLimitWorkerRun: parseDurationMs(env, "NEXUS_API_RATE_LIMIT_WORKER_RUN", API.rateLimitWorkerRun),
      maxRequestBodyBytes: API.maxRequestBodyBytes,
      maxInFlightRequests: parseDurationMs(env, "NEXUS_API_MAX_IN_FLIGHT_REQUESTS", API.maxInFlightRequests),
      routeMaxDurationSeconds: API.routeMaxDurationSeconds,
    },
    QUEUE: {
      webhookConcurrencyPerRun: parseDurationMs(env, "NEXUS_QUEUE_WEBHOOK_CONCURRENCY_PER_RUN", QUEUE.webhookConcurrencyPerRun),
      schedulerConcurrencyPerRun: parseDurationMs(env, "NEXUS_QUEUE_SCHEDULER_CONCURRENCY_PER_RUN", QUEUE.schedulerConcurrencyPerRun),
      billSyncConcurrencyPerRun: parseDurationMs(env, "NEXUS_QUEUE_BILL_SYNC_CONCURRENCY_PER_RUN", QUEUE.billSyncConcurrencyPerRun),
      oldestJobAlertMs: parseDurationMs(env, "NEXUS_QUEUE_OLDEST_JOB_ALERT_MS", QUEUE.oldestJobAlertMs),
      jobLeaseMs: parseDurationMs(env, "NEXUS_QUEUE_JOB_LEASE_MS", QUEUE.jobLeaseMs),
    },
    CIRCUIT_BREAKER: {
      failureThreshold: parseDurationMs(env, "NEXUS_CIRCUIT_BREAKER_FAILURE_THRESHOLD", CIRCUIT_BREAKER.failureThreshold),
      windowMs: parseDurationMs(env, "NEXUS_CIRCUIT_BREAKER_WINDOW_MS", CIRCUIT_BREAKER.windowMs),
      recoveryWindowMs: parseDurationMs(env, "NEXUS_CIRCUIT_BREAKER_RECOVERY_WINDOW_MS", CIRCUIT_BREAKER.recoveryWindowMs),
      halfOpenMaxProbes: parseDurationMs(env, "NEXUS_CIRCUIT_BREAKER_HALF_OPEN_MAX_PROBES", CIRCUIT_BREAKER.halfOpenMaxProbes),
      probeTimeoutMs: parseDurationMs(env, "NEXUS_CIRCUIT_BREAKER_PROBE_TIMEOUT_MS", CIRCUIT_BREAKER.probeTimeoutMs),
    },
    RETRY: {
      baseBackoffMs: parseDurationMs(env, "NEXUS_RETRY_BASE_BACKOFF_MS", RETRY.baseBackoffMs),
      maxBackoffMs: parseDurationMs(env, "NEXUS_RETRY_MAX_BACKOFF_MS", RETRY.maxBackoffMs),
      jitter: RETRY.jitter,
    },
  };
}

/** Snapshot of every resilience control. Defaults reflect the code above. */
export interface ResilienceConfig {
  readonly DB: {
    readonly connectionAcquisitionTimeoutMs: number;
    readonly connectionEstablishmentTimeoutMs: number;
    readonly queryTimeoutMs: number;
    readonly writeQueryTimeoutMs: number;
    readonly transactionTimeoutMs: number;
    readonly idleTransactionTimeoutMs: number;
    readonly lockTimeoutMs: number;
    readonly poolMaxConnections: number;
    readonly poolMaxWaitQueue: number;
  };
  readonly RAFTLINE: {
    readonly readTimeoutMs: number;
    readonly settlementTimeoutMs: number;
    readonly overallDeadlineMs: number;
    readonly leaderCacheTtlMs: number;
    readonly clusterStatusTimeoutMs: number;
    readonly maxLeaderAttempts: number;
    readonly leaderRetryBaseMs: number;
    readonly leaderRetryMaxMs: number;
  };
  readonly EXTERNAL_PROVIDER: {
    readonly connectionTimeoutMs: number;
    readonly readTimeoutMs: number;
    readonly overallDeadlineMs: number;
    readonly maxAttempts: number;
    readonly baseBackoffMs: number;
    readonly maxBackoffMs: number;
    readonly jitter: number;
  };
  readonly AI_MODEL: {
    readonly connectionTimeoutMs: number;
    readonly readTimeoutMs: number;
    readonly overallDeadlineMs: number;
    readonly maxAttempts: number;
    readonly baseBackoffMs: number;
    readonly maxBackoffMs: number;
    readonly jitter: number;
  };
  readonly OUTBOUND_WEBHOOK: {
    readonly connectionTimeoutMs: number;
    readonly readTimeoutMs: number;
    readonly overallDeadlineMs: number;
    readonly maxAttempts: number;
    readonly baseBackoffMs: number;
    readonly maxBackoffMs: number;
    readonly jitter: number;
  };
  readonly API: {
    readonly rateLimitWindowMs: number;
    readonly rateLimitDefault: number;
    readonly rateLimitPayment: number;
    readonly rateLimitFunding: number;
    readonly rateLimitRead: number;
    readonly rateLimitWorkerRun: number;
    readonly maxRequestBodyBytes: number;
    readonly maxInFlightRequests: number;
    readonly routeMaxDurationSeconds: number;
  };
  readonly QUEUE: {
    readonly webhookConcurrencyPerRun: number;
    readonly schedulerConcurrencyPerRun: number;
    readonly billSyncConcurrencyPerRun: number;
    readonly oldestJobAlertMs: number;
    readonly jobLeaseMs: number;
  };
  readonly CIRCUIT_BREAKER: {
    readonly failureThreshold: number;
    readonly windowMs: number;
    readonly recoveryWindowMs: number;
    readonly halfOpenMaxProbes: number;
    readonly probeTimeoutMs: number;
  };
  readonly RETRY: {
    readonly baseBackoffMs: number;
    readonly maxBackoffMs: number;
    readonly jitter: number;
  };
}

/** Defaults, frozen so no module can mutate the operational baseline. */
export const resilienceConfig = loadResilienceConfig();
Object.freeze(resilienceConfig);
Object.freeze(resilienceConfig.DB);
Object.freeze(resilienceConfig.RAFTLINE);
Object.freeze(resilienceConfig.EXTERNAL_PROVIDER);
Object.freeze(resilienceConfig.AI_MODEL);
Object.freeze(resilienceConfig.OUTBOUND_WEBHOOK);
Object.freeze(resilienceConfig.API);
Object.freeze(resilienceConfig.QUEUE);
Object.freeze(resilienceConfig.CIRCUIT_BREAKER);
Object.freeze(resilienceConfig.RETRY);
