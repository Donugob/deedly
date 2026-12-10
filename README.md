# Deedly

[![License: MIT](https://img.shields.io/badge/License-MIT-0e4a38.svg)](./LICENSE)
[![CI](https://github.com/Donugob/deedly/actions/workflows/ci.yml/badge.svg)](https://github.com/Donugob/deedly/actions/workflows/ci.yml)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black.svg)](https://nextjs.org/)
[![PostgreSQL RLS](https://img.shields.io/badge/PostgreSQL-RLS%20Enforced-336791.svg)](https://www.postgresql.org/)

**Open-source fiduciary property & tenancy management workspace for legal chambers.**

Live application: **[www.deedly.com.ng](https://www.deedly.com.ng)** · Documentation: **[www.deedly.com.ng/docs](https://www.deedly.com.ng/docs)**

Deedly is built for property lawyers, estate solicitors, and conveyancing chambers acting as retained property managers, trustees, and fiduciary agents. Unlike sales-focused brokerage tools, Deedly centers on **fiduciary trust accounting**, **Nigerian statutory notice compliance**, **strictly append-only audit trails**, and **chamber-branded PDF receipts, notices, and remittance statements**.

---

## Core Capabilities

- **Multi-Chamber Workspaces & Granular RBAC:** One account can belong to multiple chambers with isolated PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY` under the non-superuser `deedly_app` role), built-in roles (`PRINCIPAL`, `ASSOCIATE`, `CLERK`, `ACCOUNTANT`), customizable per-role permissions, and airtight access revocation.
- **Four-Tier Portfolio Hierarchy:** Chambers → Clients (Landlords) → Properties → Units → Tenancies & Rent Cycles, with one-click CSV import and a sample portfolio sandbox.
- **Strictly Append-Only Trust Ledger:** Integer minor-unit (`BIGINT` kobo/cents) arithmetic with zero floating-point drift, multi-currency support (`NGN`, `USD`, `GBP`, `EUR`), segregated `fund_bucket` accounting (`LANDLORD_TRUST`, `SERVICE_CHARGE`, `CAUTION_DEPOSIT`, `CHAMBER_REVENUE`), database-enforced immutability triggers, and coupled `VOID_REVERSAL` corrections.
- **Client Remittances & 3-Column Statements:** Reconcile rent collected, management fees, and carried-forward property expenses to exact zero, and generate chamber-branded PDF remittance statements.
- **Nigerian Statutory Notice Engine:** Clear calendar-month notice periods, jurisdiction-aware calculations (Lagos State Tenancy Law 2011 vs. classic Recovery of Premises anniversary rules), `FIXED_TERM` effluxion-of-time handling, two-stage recovery tracking (`NOTICE_TO_QUIT` → `SEVEN_DAY_INTENTION`), and counsel review/verification workflow.
- **Private Document Vault:** Encrypted private file storage via ImageKit (`isPrivateFile: true`) behind a swappable `StorageProvider` interface, with short-lived signed download URLs and immutable access audit logs.
- **100% Open Source (MIT):** No unit caps, no seat paywalls, self-hostable on free-tier Vercel + Supabase/PostgreSQL.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router, TypeScript, Turbopack, PWA) |
| UI & Styling | Tailwind CSS v4, Phosphor Icons, `next/font/google` |
| Database | PostgreSQL 15+ (Supabase) + Drizzle ORM (`postgres.js`) |
| Security | PostgreSQL `FORCE ROW LEVEL SECURITY`, Better Auth (Email/Password + TOTP 2FA), distributed DB rate limiting |
| Documents | `@react-pdf/renderer` (branded receipts, notices, statements) + ImageKit private vault |
| Scheduled Jobs & Email | GitHub Actions Cron (`daily-maintenance.yml`) + SendByte |
| Monitoring & Analytics (Optional) | Sentry (`@sentry/nextjs`) + optional Google Tag Manager (`NEXT_PUBLIC_GTM_ID`) |

---

## Quickstart (Local Development)

### Prerequisites
- **Node.js 22+**
- **`pnpm` 11+**
- **PostgreSQL 15+** (Supabase or local PostgreSQL)
- **Docker** (for running isolated PostgreSQL 17 integration & RLS tests)

### 1. Clone & Install
```bash
git clone https://github.com/Donugob/deedly.git
cd deedly
pnpm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Set at minimum:
- `DATABASE_URL` — pooled connection string using the non-superuser `deedly_app` role
- `DATABASE_DIRECT_URL` — direct/session connection string for migrations and bootstrap
- `BETTER_AUTH_SECRET` — generate via `openssl rand -hex 32`
- `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` — `http://localhost:3000` locally

### 3. Migrate & Bootstrap Fiduciary SQL
```bash
pnpm db:migrate
pnpm db:bootstrap
```
`pnpm db:bootstrap` applies the security-invoker views (`v_tenancy_urgency`, `v_client_trust_balances`), append-only ledger/audit triggers, and `FORCE ROW LEVEL SECURITY` policies from [`src/db/sql/fiduciary_bootstrap.sql`](./src/db/sql/fiduciary_bootstrap.sql).

### 4. Seed (Optional) & Run
```bash
pnpm db:seed   # Optional demo chamber data
pnpm dev
```

---

## Running Tests

```bash
# Typechecking & linting
pnpm typecheck
pnpm lint

# Unit tests (money math, RBAC, statutory notice engine, security helpers)
pnpm test:unit

# Start isolated PostgreSQL 17 test container (port 5433)
docker compose -f docker-compose.test.yml up -d

# Full PostgreSQL integration & RLS tenant-isolation test suite
pnpm test:integration
```

---

## Self-Hosting (Zero-Cost Stack)

Deedly is engineered to run comfortably on free-tier infrastructure:
1. **Database:** Create a PostgreSQL database on [Supabase](https://supabase.com/), create the `deedly_app` non-superuser role (`NOBYPASSRLS`), and run `pnpm db:migrate && pnpm db:bootstrap`.
2. **Hosting:** Deploy to [Vercel](https://vercel.com/) with the environment variables documented in [`.env.example`](./.env.example).
3. **Email & Vault (Optional):** Add `SENDBYTE_API_KEY` + `EMAIL_FROM` (with a verified sending domain in [SendByte](https://docs.sendbyte.africa)) for transactional emails, and `IMAGEKIT_*` keys for the private document vault.
4. **Scheduled Alerts & DB Keep-Alive (Optional):** Generate a random `CRON_SECRET` (`openssl rand -hex 32`), add it to Vercel, and add `CRON_SECRET` (plus optional `CRON_TARGET_URL`) to GitHub Actions secrets so `.github/workflows/daily-maintenance.yml` triggers `POST /api/cron/daily-maintenance` daily using Vercel's live env vars.

---

## Contributing & Security

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) for engineering invariants and PR requirements.
- Read [SECURITY.md](./SECURITY.md) to responsibly disclose security or fiduciary-accounting vulnerabilities.
- Read [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for community expectations.

---

## License & Support

Deedly is free and open source under the [MIT License](./LICENSE).

If Deedly saves your chamber time or prevents a missed statutory deadline, you can optionally support ongoing open-source maintenance via the subtle **Support Deedly** option in the app (powered by Bachs when `BACHS_API_KEY` is configured).
