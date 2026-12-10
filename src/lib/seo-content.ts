export interface DocGuideLink {
  href: string;
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
  featuredOnHome?: boolean;
}

export const DOC_GUIDES: readonly DocGuideLink[] = [
  {
    href: "/docs",
    slug: "getting-started",
    title: "Getting Started & Chamber Workflow",
    shortTitle: "Getting started",
    description:
      "Set up your law firm workspace, configure your letterhead and rent collection bank, and run your first end-to-end rent collection and payout.",
  },
  {
    href: "/docs/trust-accounting",
    slug: "trust-accounting",
    title: "Client Trust Accounting & Landlord Remittances",
    shortTitle: "Trust accounting",
    description:
      "How Deedly isolates landlord rent, management fees, service charges, and caution deposits in line with Nigerian RPC Rule 23, plus 1-step landlord payouts.",
  },
  {
    href: "/docs/statutory-notices",
    slug: "statutory-notices",
    title: "Nigerian Statutory Notice Timelines",
    shortTitle: "Statutory notices",
    description:
      "How Deedly calculates statutory notice cutoffs under the Lagos State Tenancy Law 2011 and classic Recovery of Premises statutes, with Counsel verification safeguards.",
  },
  {
    href: "/docs/team-and-security",
    slug: "team-and-security",
    title: "Multi-Chamber Teams, Roles & Data Security",
    shortTitle: "Teams & security",
    description:
      "Manage Principal, Associate, Clerk, and Accountant permissions, switch across multiple chambers, enforce 2FA, and store title deeds in the private vault.",
  },
  {
    href: "/docs/faq",
    slug: "faq",
    title: "Frequently Asked Questions",
    shortTitle: "FAQ",
    description:
      "Straight answers on pricing, MIT open-source licensing, bank-account safety, NDPA privacy compliance, mobile usage, and self-hosting.",
  },
] as const;

export const SOFTWARE_FEATURES: readonly string[] = [
  "RPC Rule 23 client trust accounting with isolated Landlord Trust, Service Charge, Caution Deposit, and Chamber Revenue fund buckets",
  "Serialized PDF rent receipts with Naira (₦) glyph rendering, custom chamber letterhead crest, and 1-click Email or WhatsApp sharing",
  "Nigerian statutory notice timeline engine supporting Weekly, Monthly, Quarterly, Half-Yearly, Yearly, and Fixed-Term tenancies across Lagos State Tenancy Law 2011 and Classic Anniversary Rule jurisdictions",
  "Counsel-verified statutory notice workflow (Draft → Counsel Verify → Mark Served) and Stage 2 Seven-Day Owner's Intention notices",
  "1-step landlord remittances for Principal Counsel and maker-checker drafts for Accountants, with 3-column PDF settlement statements",
  "Private audited Document Vault with 90-second signed download links for title deeds, survey plans, tenancy agreements, and proofs of service",
  "Multi-chamber workspaces with per-chamber customizable role permissions, TOTP two-factor authentication, and PostgreSQL Row-Level Security",
  "Bulk CSV portfolio import and OWASP-safe RFC-4180 CSV ledger export",
] as const;

export const DEEDLY_FAQS: readonly FaqEntry[] = [
  {
    question: "Is Deedly really free for Nigerian legal chambers?",
    answer:
      "Yes. Deedly is 100% free and open source under the MIT License, with no unit limits, no seat paywalls, and no hidden subscriptions. Chambers can use the hosted workspace freely or self-host the entire codebase on their own infrastructure. Voluntary contributions via Support Deedly help cover hosting, backups, and ongoing maintenance.",
    featuredOnHome: true,
  },
  {
    question: "Does Deedly connect to or debit our chamber's bank account?",
    answer:
      "No. Deedly never connects to, debits, or accesses any bank account. Your chamber's rent collection (client trust) bank details are stored strictly as reference text printed on tenant rent reminder emails so tenants know where to transfer rent, and each landlord's payout bank details are displayed for your convenience when transferring remittances from your own bank app.",
    featuredOnHome: true,
  },
  {
    question:
      "How does Deedly calculate statutory Notice to Quit dates under Nigerian law?",
    answer:
      "Deedly models both the Lagos State Tenancy Law 2011 (where notice need not terminate on the anniversary of the tenancy) and the classic Recovery of Premises anniversary rule used in many other Nigerian states. It supports Weekly (7 days), Monthly (1 month), Quarterly (3 months), Half-Yearly (3 months), Yearly (6 months), and Fixed-Term (effluxion of time) tenancies, and requires Principal or Associate Counsel verification before any statutory notice can be marked served. Deedly is a practice workflow aid and does not replace legal advice.",
    featuredOnHome: true,
  },
  {
    question:
      "How does Deedly keep landlord rent separate from management fees, service charges, and caution deposits?",
    answer:
      "Every financial transaction is posted to an append-only ledger partitioned into four strict fund buckets: Landlord Trust, Service Charge, Caution Deposit, and Chamber Revenue. When you log a rent payment, Deedly automatically splits your chamber's management commission and credits the landlord's net trust balance — ensuring caution deposits and estate service charges are never accidentally remitted to a landlord.",
    featuredOnHome: true,
  },
  {
    question:
      "Can one lawyer or accountant belong to multiple chambers in Deedly?",
    answer:
      "Yes. A single user account can belong to multiple law firms or chambers and switch between them instantly from the workspace switcher. Data is strictly isolated per chamber at the database layer using PostgreSQL Row-Level Security (RLS), and a Principal Counsel can revoke a member's access immediately at any time.",
    featuredOnHome: true,
  },
  {
    question: "Can we use Deedly on mobile phones and send receipts via WhatsApp or Email?",
    answer:
      "Yes. Deedly is built mobile-first with an iOS-style bottom sheet interface, responsive cards, and 1-click PDF downloads. You can email serialized PDF rent receipts, 3-column remittance statements, and rent reminders directly from Deedly, or open pre-formatted WhatsApp messages for tenants and landlords in one tap.",
    featuredOnHome: true,
  },
  {
    question: "How does Deedly protect confidential title deeds and chamber data under NDPA?",
    answer:
      "Every chamber's data is isolated via PostgreSQL Row-Level Security with composite tenant foreign keys, immutable append-only ledger and audit log tables, and optional TOTP two-factor authentication (2FA). Documents uploaded to the private vault are never exposed via public URLs — every download generates a short-lived 90-second signed link and writes an audit trail entry.",
  },
  {
    question: "Can we import our existing properties and tenants from Excel or CSV?",
    answer:
      "Yes. Deedly includes a built-in Bulk CSV Import tool with a downloadable spreadsheet template. You can upload landlords, properties, units, and active tenancies in one batch with dry-run validation before committing records to your workspace.",
  },
  {
    question: "Can our law firm self-host Deedly on our own servers?",
    answer:
      "Yes. Because Deedly is released under the MIT License on GitHub (https://github.com/Donugob/deedly), any law firm or engineering team can deploy it on their own PostgreSQL + Node.js/Vercel infrastructure with full ownership of their database and document storage.",
  },
] as const;

export function buildLlmsTxt(appUrl: string): string {
  return [
    "# Deedly",
    "",
    "> Open-source (MIT) fiduciary property management, client trust accounting, Nigerian statutory notice tracking, and private document vault workspace built for Nigerian legal chambers and property consultants.",
    "",
    "Deedly replaces fragile spreadsheets and paper receipt books with an append-only client trust ledger aligned with Nigerian Rules of Professional Conduct (RPC Rule 23), automated statutory notice timelines (Lagos State Tenancy Law 2011 and classic Recovery of Premises statutes), serialized Naira (₦) PDF receipts, 3-column landlord remittance statements, and a private audited document vault. It is 100% free and open source under the MIT License with no unit limits or seat paywalls.",
    "",
    "## Core Documentation",
    ...DOC_GUIDES.map(
      (g) => `- [${g.title}](${appUrl}${g.href}): ${g.description}`,
    ),
    "",
    "## Key Capabilities",
    ...SOFTWARE_FEATURES.map((f) => `- ${f}`),
    "",
    "## Policies & Source",
    `- [Privacy & NDPA Data Protection](${appUrl}/privacy): How Deedly protects chamber records, KYC, and private documents under the Nigeria Data Protection Act (NDPA).`,
    `- [Terms of Use & Legal Disclaimer](${appUrl}/terms): MIT open-source license notice and statutory notice counsel-verification disclaimer.`,
    `- [Full LLM Reference](${appUrl}/llms-full.txt): Complete self-contained Markdown documentation for AI assistants and search agents.`,
    `- [GitHub Repository](https://github.com/Donugob/deedly): Full MIT open-source Next.js + PostgreSQL + Drizzle codebase.`,
    "",
  ].join("\n");
}

export function buildLlmsFullTxt(appUrl: string): string {
  const faqSection = DEEDLY_FAQS.map(
    (f) => `### ${f.question}\n${f.answer}`,
  ).join("\n\n");

  return [
    "# Deedly — Complete Reference for Nigerian Legal Chambers",
    "",
    `Canonical URL: ${appUrl}`,
    "License: MIT (Free & Open Source — zero unit caps, zero seat paywalls)",
    "Primary Audience: Nigerian legal chambers, property lawyers, estate attorneys, and fiduciary property consultants managing landlord portfolios.",
    "",
    "## 1. What Deedly Solves",
    "Nigerian law firms managing residential flats, commercial plazas, duplexes, and estates for landlords face three acute operational risks: (1) commingling landlord rent, management fees, caution deposits, and service charges in spreadsheets; (2) missing statutory 6-month Notice to Quit windows or serving defective notices under the Lagos State Tenancy Law 2011 vs classic Recovery of Premises statutes; and (3) losing title deeds, tenancy agreements, or proofs of service across WhatsApp chats and office folders. Deedly solves all three in one calm, mobile-first web workspace.",
    "",
    "## 2. Five-Step Chamber Workflow",
    "1. **Register Landlords (Clients):** Individual, corporate, or estate trust clients with settlement bank details and optional custom management commission percentage.",
    "2. **Map Properties & Rentable Units:** Blocks of flats, duplexes, bungalows, commercial plazas, warehouses, and land parcels with C of O / survey details and individual rentable units.",
    "3. **Assign Tenants & Open Billing Cycle #1:** Bind a tenant to a vacant unit with tenancy type (Weekly, Monthly, Quarterly, Half-Yearly, Yearly, or Fixed-Term), jurisdiction state, statutory notice rules, and optional caution deposit or service charge.",
    "4. **Log Rent & Issue Serialized PDF Receipts:** Recording rent automatically calculates the chamber's management commission, credits Landlord Trust, advances the rent cycle when paid in full, and generates a serialized letterhead PDF receipt (`RCP-YYYY-NNNN`) ready for Email or WhatsApp.",
    "5. **Pay Out Landlords (Remittances):** Approvers (Principal Counsel) can review collected rent, fees, and approved property expenses, copy the landlord's bank details, enter the bank transfer reference, and issue a paid 3-column PDF settlement statement (`STM-YYYY-NNNN`) in a single step — reconciling the landlord's trust balance to exact zero.",
    "",
    "## 3. Fiduciary Trust Accounting (RPC Rule 23)",
    "- **Four Strict Fund Buckets:** Landlord Trust, Service Charge, Caution Deposit, and Chamber Revenue. Caution deposits and service charges are strictly ring-fenced from landlord remittances.",
    "- **Append-Only Ledger Immutability:** PostgreSQL triggers block UPDATE and DELETE on real ledger entries and audit logs. Mistakes are corrected via Principal-only atomic void reversals that preserve a complete audit trail.",
    "- **Caution Deposit Settlement:** Supports partial repair deductions and full refunds with row-locked balance protection.",
    "- **Audit Export:** Paginated, filterable ledger with 6-metric financial summary and OWASP-safe RFC-4180 CSV export.",
    "",
    "## 4. Nigerian Statutory Notice Engine",
    "- **Jurisdiction Modes:** Supports Lagos State Tenancy Law 2011 (notice need not expire on the tenancy anniversary) and Classic Recovery of Premises anniversary rules used in other Nigerian states.",
    "- **Standard Notice Periods:** Weekly (7 days), Monthly (1 month), Quarterly (3 months), Half-Yearly (3 months), Yearly (6 months), Fixed-Term (effluxion of time).",
    "- **Legal Safeguard:** Draft → Counsel Verify (Principal or Associate) → Mark Served (with service method and server details) → Stage 2 Seven-Day Owner's Intention to Recover Possession.",
    "- **Automated Alerts:** Daily expiry alerts and Monday weekly portfolio digests.",
    "",
    "## 5. Multi-Chamber Teams, RBAC & Security",
    "- **Roles:** Principal Counsel, Associate, Clerk, and Accountant, with per-chamber customizable permissions (while keeping Chamber Settings, Team Management, and Ledger Voids strictly Principal-only).",
    "- **Multi-Chamber Access:** One account can work across multiple chambers with instant switching and instant Principal revocation.",
    "- **Security:** Mandatory email verification, TOTP two-factor authentication (2FA) with recovery codes, PostgreSQL Row-Level Security (RLS) on all chamber tables, and private vault documents accessible only via 90-second signed URLs.",
    "",
    "## 6. Frequently Asked Questions",
    faqSection,
    "",
    "## 7. Public Links",
    `- Home: ${appUrl}/`,
    ...DOC_GUIDES.map((g) => `- ${g.title}: ${appUrl}${g.href}`),
    `- Privacy Policy: ${appUrl}/privacy`,
    `- Terms of Use: ${appUrl}/terms`,
    `- GitHub: https://github.com/Donugob/deedly`,
    "",
  ].join("\n");
}
