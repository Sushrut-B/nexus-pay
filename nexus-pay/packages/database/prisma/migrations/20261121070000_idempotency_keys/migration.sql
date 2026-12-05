-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(128) NOT NULL,
    "scopeType" VARCHAR(20) NOT NULL,
    "scope" VARCHAR(128) NOT NULL,
    "operationType" VARCHAR(60) NOT NULL,
    "fingerprint" VARCHAR(128) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'PENDING',
    "resultJson" JSON,
    "errorJson" JSON,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_key_idx" ON "idempotency_keys"("key");
CREATE UNIQUE INDEX "idempotency_keys_scopeType_scope_operationType_key_idx" ON "idempotency_keys"("scopeType", "scope", "operationType", "key");
CREATE INDEX "idempotency_keys_scopeType_scope_idx" ON "idempotency_keys"("scopeType", "scope");
CREATE INDEX "idempotency_keys_status_expiresAt_idx" ON "idempotency_keys"("status", "expiresAt");
