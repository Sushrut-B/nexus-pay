# Release Engineering — Deployment Strategy

## Current state

- No production orchestrator/deployment platform was previously configured in-repo.
- Phase 5 introduced immutable artifact flow and CI/CD; actual staging/production deployment execution requires platform access.

## Release workflow

`Pull Request → Merge → CI gates → Tag `nexus-pay-v*` → Build image → Publish GHCR → Staging deploy → Smoke → Production promotion → Rollback`.

## Progressive delivery

- Phase 5 implemented the artifact and verification primitives; canary/blue-green automation not implemented (no platform).
- Where supported, rollback path: re-promote previous digest (see ROLLBACK-RUNBOOK).

## Smoke verification requirements

- `/healthz`, `/readyz`, version endpoints, DB connectivity, worker startup, auth smoke, critical API workflow smoke (simulated data only).
