# Deedly

**Open-source fiduciary property & tenancy management workspace for legal chambers.**

Deedly is built for property lawyers and conveyancing chambers acting as retained property managers, trustees, and fiduciary agents. Unlike brokerage tools, Deedly centers on **fiduciary trust accounting**, **statutory notice compliance**, **immutable audit trails**, and **chamber-branded receipts and statements**.

## Core Capabilities
- **Multi-Tenant Chamber Workspaces** with PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`) and role-based access (`PRINCIPAL`, `ASSOCIATE`, `CLERK`, `ACCOUNTANT`).
- **Four-Tier Portfolio Hierarchy:** Chambers → Clients (Landlords) → Properties → Units → Tenancies & Rent Cycles.
- **Strictly Append-Only Trust Ledger:** Integer minor-unit (`BIGINT` kobo/cents) arithmetic, multi-currency support, `fund_bucket` isolation (`LANDLORD_TRUST`, `SERVICE_CHARGE`, `CAUTION_DEPOSIT`, `CHAMBER_REVENUE`), coupled `transaction_group_id` reversals, and derived remittance allocations.
- **Nigerian Statutory Notice Engine:** Clear calendar-month notice periods, jurisdiction awareness (Lagos State Tenancy Law 2011 vs. classic Recovery of Premises anniversary rules), `FIXED_TERM` effluxion-of-time handling, and two-stage recovery tracking (`NOTICE_TO_QUIT` → `SEVEN_DAY_INTENTION`).
- **Private Document Vault:** ImageKit private files (`isPrivateFile: true`) with short-lived signed URLs and immutable access audit logs.
- **100% Open Source (MIT):** No unit caps, no seat paywalls, self-hostable on Vercel + Supabase/PostgreSQL.

## Tech Stack
- **Framework:** Next.js App Router (TypeScript, Mobile-First PWA)
- **UI:** Tailwind CSS + Phosphor Icons (`regular`/`light`)
- **Database:** PostgreSQL 15+ (Supabase) + Drizzle ORM (`drizzle-orm` + `postgres.js`)
- **Auth:** Better-Auth (Email/Password + TOTP 2FA)
- **Vault:** ImageKit (Private Files + Signed URLs behind a swappable `StorageProvider` interface)
- **Jobs & Email:** Trigger.dev + Resend

## Quickstart

### Prerequisites
- Node.js 22+
- `pnpm` 11+
- PostgreSQL 15+ (Supabase or local Postgres)
- Docker (for isolated local integration & RLS tests)

### Setup
```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment variables
cp .env.example .env
# Fill in DATABASE_URL, DATABASE_DIRECT_URL, and BETTER_AUTH_SECRET

# 3. Push schema & apply views, append-only triggers, and RLS policies
pnpm db:migrate
pnpm db:bootstrap

# 4. (Optional) Seed demo legal chamber data
pnpm db:seed

# 5. Start development server
pnpm dev
```

### Running Tests
```bash
# Unit tests (money math, RBAC, statutory notice engine)
pnpm test:unit

# Start isolated local PostgreSQL 17 test container (port 5433)
docker compose -f docker-compose.test.yml up -d

# PostgreSQL integration & RLS isolation tests
pnpm test:integration
```

## Contributing & Security
- See [CONTRIBUTING.md](./CONTRIBUTING.md) for development workflow and PR guidelines.
- See [SECURITY.md](./SECURITY.md) for responsible disclosure of security or fiduciary-accounting vulnerabilities.
- See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for community standards.

## Support Deedly
Deedly is free and open source under the [MIT License](./LICENSE). If Deedly saves your chamber time or prevents a missed statutory deadline, you can optionally support ongoing maintenance by configuring `NEXT_PUBLIC_PAYSTACK_SUPPORT_URL` (or using the subtle **Support Deedly** link in the app footer).
