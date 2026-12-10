# Contributing to Deedly

Thank you for contributing to Deedly! Because Deedly manages legal timelines, privileged documents, and fiduciary client trust accounting, we hold schema changes, accounting math, and authorization checks to a high standard.

## Getting Started

1. Fork the repository and create a topic branch from `main` (e.g., `feat/notice-preview` or `fix/remittance-rounding`).
2. Install dependencies with `pnpm install`.
3. Copy `.env.example` to `.env` and start the local PostgreSQL 17 test container:
   ```bash
   docker compose -f docker-compose.test.yml up -d
   ```
4. Never commit `.env` files or real credentials. Only update `.env.example` with safe placeholders.
5. Keep Drizzle schema changes in `src/db/schema/`, generated migrations in `src/db/migrations/`, and custom SQL (views, triggers, RLS policies) in `src/db/sql/fiduciary_bootstrap.sql`.

## Engineering Invariants (Required for All PRs)

- **No floating-point money math:** Always use `BIGINT` minor units (kobo/cents) and helpers in `src/lib/money.ts`.
- **No mutable ledger rows:** `ledger_entries` and `audit_logs` are strictly append-only at the PostgreSQL trigger level. Always use coupled `VOID_REVERSAL` entries for corrections.
- **Tenant isolation:** Every chamber-scoped query must execute inside `withChamber(chamberId, fn)` and every mutation must verify permissions via `assertPermission(role, permission, customPermissions)`.
- **Clean verification:** Run all four checks before opening a pull request:
  ```bash
  pnpm typecheck
  pnpm lint
  pnpm test:unit
  pnpm test:integration
  ```

## Commit Style

We follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `security:`, `perf:`, `docs:`, `refactor:`, `test:`, `chore:`).
