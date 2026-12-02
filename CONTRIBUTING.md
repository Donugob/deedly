# Contributing to Deedly

Thank you for contributing to Deedly! Because Deedly handles legal timelines and fiduciary client trust records, we hold schema changes, accounting math, and authorization checks to a high bar.

## Development Workflow
1. Fork the repository and create a feature branch from `main`.
2. Install dependencies with `pnpm install`.
3. Never commit `.env` files or real credentials. Only update `.env.example` with placeholders.
4. Keep database changes in `src/db/schema/` and custom SQL (views, triggers, RLS) in `src/db/sql/fiduciary_bootstrap.sql`.

## Engineering Invariants (Required for All PRs)
- **No floating-point money math:** Always use `BIGINT` minor units and helpers in `src/lib/money.ts`.
- **No mutable ledger rows:** `ledger_entries` and `audit_logs` are strictly append-only. Use `VOID_REVERSAL` entries for corrections.
- **Tenant isolation:** Every domain query must run inside `withChamberContext(chamberId, fn)` and every mutation must verify permissions via `assertPermission(role, permission)`.
- **Tests:** Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and `pnpm test:integration` before opening a pull request.
