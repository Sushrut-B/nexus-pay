# Release Engineering — Rollback Runbook

## Scope

- Phase 5 rollback: immutable image rollback with verification.

## Procedure (documented; production execution pending platform access)

1. Identify current release (tag/SHA) and previous known healthy release.
2. Trigger rollback to previous immutable image (digest).
3. Deploy previous artifact.
4. Verify `/healthz`, `/readyz`, DB readiness, worker startup.
5. Run critical smoke tests (simulated data; no real-money transactions).
6. Record rollback event (audit where applicable via Nexus Control observability).
7. Notify operators.

## Safety

- Do not reverse financial operations or replay uncertain payment requests.
- Raftline remains authoritative; application rollback never mutates authoritative balances directly.

## Implementation status

- Rollback automation (platform action) not executed in Phase 5; procedure documented and prerequisites (immutable artifact, health checks, smoke tests) implemented.
