## Summary

Describe what this pull request changes and why.

## Related Issue

Closes #(issue)

## Engineering Invariants Checklist

- [ ] No floating-point money arithmetic (`BIGINT` minor units via `src/lib/money.ts`)
- [ ] Ledger & audit records remain strictly append-only (corrections use `VOID_REVERSAL`)
- [ ] All chamber-scoped queries run inside `withChamber(chamberId, fn)`
- [ ] All mutations enforce RBAC via `assertPermission(...)`
- [ ] No real secrets, `.env` files, or client/tenant PII included

## Verification

- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm test:unit`
- [ ] `pnpm test:integration`
