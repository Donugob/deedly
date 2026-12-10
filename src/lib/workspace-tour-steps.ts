import { formatRole, ROLE_DESCRIPTIONS } from "@/lib/labels";
import type { ChamberRole } from "@/lib/rbac";

export type TourVisualKind =
  | "welcome"
  | "portfolio"
  | "money"
  | "role-legal"
  | "role-finance"
  | "shortcuts";

export interface TourSlide {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  bullets: string[];
  visual: TourVisualKind;
}

export interface SpotlightStop {
  id: string;
  selector: string;
  title: string;
  description: string;
}

export const DESKTOP_SPOTLIGHT_STOPS: readonly SpotlightStop[] = [
  {
    id: "chamber-switcher",
    selector: '[data-tour="chamber-switcher"]',
    title: "Chamber switcher",
    description:
      "See your active chamber and role here. Click anytime to switch between chambers you belong to or set up a new workspace.",
  },
  {
    id: "quick-action",
    selector: '[data-tour="quick-action"]',
    title: "Quick action menu",
    description:
      "Log a rent payment, record a property expense, draft a notice, or add a landlord from any screen without hunting through menus.",
  },
  {
    id: "search",
    selector: '[data-tour="search"]',
    title: "Instant search",
    description:
      "Jump directly to any landlord, property, tenant, unit, or receipt number in seconds.",
  },
  {
    id: "nav-money",
    selector: '[data-tour="nav-money"]',
    title: "Payments & landlord payouts",
    description:
      "Review trust-isolated rent, commission fees, expenses, CSV exports, and landlord payout statements.",
  },
  {
    id: "account-link",
    selector: '[data-tour="account-link"]',
    title: "My account & security",
    description:
      "Update your name or SCN number, change your password, review signed-in devices, and turn on Two-Factor Authentication.",
  },
];

export function getTourSlidesForRole(input: {
  role: ChamberRole;
  userName: string;
  chamberName: string;
  chamberCount: number;
}): TourSlide[] {
  const firstName = input.userName.trim().split(/\s+/)[0] || "Counsel";
  const roleLabel = formatRole(input.role);
  const roleSummary = ROLE_DESCRIPTIONS[input.role];

  const multiChamberBullet =
    input.chamberCount > 1
      ? `You belong to ${input.chamberCount} chambers — switch workspaces anytime from the top chamber selector.`
      : "Every record, document, and ledger entry stays strictly isolated to your chamber.";

  const welcomeSlide: TourSlide = {
    id: "welcome",
    eyebrow: `Welcome, ${firstName}`,
    title: `Your ${roleLabel} workspace in ${input.chamberName}`,
    summary: `Deedly keeps client properties, rent receipts, statutory notices, and landlord settlements in one calm, auditable ledger.`,
    bullets: [
      `Your role (${roleLabel}): ${roleSummary}.`,
      multiChamberBullet,
      "You can replay this guide anytime from the sidebar or My account.",
    ],
    visual: "welcome",
  };

  const portfolioSlide: TourSlide = {
    id: "portfolio",
    eyebrow: "How records connect",
    title: "One simple chain from Landlord to Tenant",
    summary:
      "Everything in Deedly follows the exact structure of real property management so balances and documents never get mixed up.",
    bullets: [
      "Landlords own one or more Properties (plazas, blocks of flats, duplexes, or land).",
      "Each Property holds individual rentable Units (e.g. Flat 2A, Shop B).",
      "Assigning a Tenant to a vacant Unit automatically opens Billing Cycle #1 and tracks expiry milestones.",
    ],
    visual: "portfolio",
  };

  const moneySlide: TourSlide = {
    id: "money",
    eyebrow: "Client trust accounting",
    title: "Rent, commission & deposits stay strictly separate",
    summary:
      "When you record a rent payment, Deedly automatically splits your chamber commission, credits the landlord's trust balance, and generates a numbered PDF receipt.",
    bullets: [
      "Paying a periodic rent cycle in full automatically advances the tenancy and opens the next cycle.",
      "Service charges and caution deposits live in isolated funds — they never distort landlord rent payouts.",
      "Every receipt and payout statement can be downloaded as a chamber-branded PDF or emailed directly.",
    ],
    visual: "money",
  };

  const roleToolsSlide: TourSlide =
    input.role === "ACCOUNTANT"
      ? {
          id: "role-tools",
          eyebrow: "Built for your role",
          title: "1-step landlord payouts & instant CSV exports",
          summary:
            "Prepare accurate remittance statements in minutes — bundling collected rent, management commission, and approved property expenses.",
          bullets: [
            "Record landlord payouts in one step with your bank transfer reference, or save a draft for later review.",
            "Filter Payments by date range or landlord and export clean CSV spreadsheets for reconciliation.",
            "Track financial activity history anytime under Settings → Activity history.",
          ],
          visual: "role-finance",
        }
      : input.role === "PRINCIPAL"
        ? {
            id: "role-tools",
            eyebrow: "Built for Principal Counsel",
            title: "Statutory notices, private vault & team controls",
            summary:
              "Stay ahead of 6-month Notice to Quit windows, safeguard title deeds, and define exact permissions for every staff role.",
            bullets: [
              "Prepare, edit, and approve statutory notices in one step — or review drafts submitted by staff right from your Overview.",
              "Upload your chamber logo & rent collection bank under Settings so PDFs carry your letterhead and rent reminders show tenants where to pay.",
              "Invite Associates, Clerks, and Accountants under Settings → Team & roles and customize what each role can access.",
            ],
            visual: "role-legal",
          }
        : input.role === "ASSOCIATE"
          ? {
              id: "role-tools",
              eyebrow: "Built for Associates",
              title: "Statutory notice verification & private vault",
              summary:
                "Review tenancy deadlines, endorse notices before service, and access title deeds and executed leases securely.",
              bullets: [
                "Verify drafted Notices to Quit and Seven-Day Notices before clerks serve them.",
                "Store signed leases, proofs of service, and title deeds in the private audited Documents vault.",
                "Email official receipts and polite rent reminders directly from any tenant's dossier.",
              ],
              visual: "role-legal",
            }
          : {
              id: "role-tools",
              eyebrow: "Built for Clerks",
              title: "Fast payment logging, receipts & notice service",
              summary:
                "Record payments, email or WhatsApp PDF receipts in one click, and log notice service dates accurately.",
              bullets: [
                "Open any tenant to log rent or service charge payments and issue a serialized PDF receipt.",
                "Draft notices for Counsel verification, then record service date and method once served.",
                "Upload signed agreements, receipts, and proofs of service straight into Documents.",
              ],
              visual: "role-legal",
            };

  const shortcutsSlide: TourSlide = {
    id: "shortcuts",
    eyebrow: "Ready to work",
    title: "Two shortcuts that save time every day",
    summary:
      "You never have to click through four pages to log a payment or find a tenant.",
    bullets: [
      "Use + Quick action in the sidebar (or top bar on mobile) to record payments, expenses, or notices from anywhere.",
      "Use Search to jump straight to any landlord, property, tenant, or receipt number.",
      "Visit My account anytime to turn on Two-Factor Authentication for extra protection.",
    ],
    visual: "shortcuts",
  };

  return [
    welcomeSlide,
    portfolioSlide,
    moneySlide,
    roleToolsSlide,
    shortcutsSlide,
  ];
}
