# Security — Authorization & Resource Ownership

## Model

- Consumer roles are relationship-based: a user acts as consumer, household
  member, group member, merchant member or support participant, resolved through
  server-side relationships — never client-supplied tenant/role claims alone.
- Nexus Control uses an explicit admin role → permission matrix.

## Permission matrix (Nexus Control)

Defined in `apps/web/lib/control/auth.ts`:

| Role | Permissions |
| --- | --- |
| `SUPER_ADMIN` | `*` (all permissions) |
| `OPERATOR` | cluster, nodes, leader, metrics, payments, reconciliation, chaos (read/write/heal), alerts, audit, diagnostics, rewards, finance, accounts, credit, insurance, bill-payments, travel, investments, tax, global, support, security (read/write/sessions/recovery/incidents) |
| `VIEWER` | read-only subset across cluster/metrics/payments/reconciliation/chaos/alerts/audit/diagnostics/rewards/finance/accounts/credit/insurance/fraud/bill-payments/travel/investments/tax/global/support/security |
| `SUPPORT_AGENT` | support read/write/respond, audit read |
| `SUPPORT_SUPERVISOR` | support read/write/respond/escalate/resolve/sensitive, audit read |
| `FRAUD_ADMIN` | fraud read/write/risk-policies/rules/cases/models, audit, alerts |
| `FRAUD_ANALYST` | fraud read/cases/audit/alerts |
| `SECURITY_ANALYST` | security read/incidents/audit |
| `SECURITY_ADMIN` | security read/write/sessions/recovery/incidents/audit |

- Enforcement: `requireControl(permission?)` in `apps/web/lib/control/api-guard.ts`,
  applied to every control API route except public control login.
- Privileged mutations are audited with admin identity via `withRequest`.

## Ownership / IDOR prevention

- Consumer financial resources are resolved by authenticated user id
  (`getPaymentView`, wallet balances, transactions, exports, statements, privacy
  data access/deletion).
- Merchant resources require the user to be an active merchant member.
- Group / household / support resources enforce membership/ownership checks in
  the service layer.
- Client-supplied identifiers are never trusted as authority; ownership is
  re-verified before read or write.

## Separation of duties

- Admin roles are separated by permission sets (e.g. fraud analysts without
  `fraud:rules`/`fraud:cases` write cannot mutate risk configuration; support
  supervisors can escalate/resolve sensitive cases).
- Financial mutation paths (payments, refunds, balance changes) are not exposed
  through generic admin write permissions; they remain behind consumer/merchant
  authorization and audited financial operations.

## Verification

- Consumer/merchant/support authorization tests and security suites:
  `tests/unit/security`, `tests/unit/identity-rules`, `tests/unit/fraud-engine`,
  `tests/unit/support-rules`.
