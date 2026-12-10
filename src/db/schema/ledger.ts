import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { chambers } from "./chambers";
import { clients, properties, units } from "./portfolio";
import { rentCycles, tenancies } from "./tenancies";

export const remittances = pgTable(
  "remittances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    clientId: uuid("client_id").notNull(),
    statementNumber: varchar("statement_number", { length: 50 }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    grossCollectedMinor: bigint("gross_collected_minor", { mode: "bigint" }).notNull(),
    totalDeductionsMinor: bigint("total_deductions_minor", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    netPayoutMinor: bigint("net_payout_minor", { mode: "bigint" }).notNull(),
    status: varchar("status", { length: 30 }).notNull().default("DRAFT"),
    bankReference: varchar("bank_reference", { length: 120 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    preparedBy: uuid("prepared_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    approvedBy: uuid("approved_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    voidReason: text("void_reason"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("chk_remit_gross", sql`${t.grossCollectedMinor} >= 0`),
    check("chk_remit_deductions", sql`${t.totalDeductionsMinor} >= 0`),
    check("chk_remit_net", sql`${t.netPayoutMinor} >= 0`),
    check(
      "chk_remit_math",
      sql`${t.netPayoutMinor} = ${t.grossCollectedMinor} - ${t.totalDeductionsMinor}`,
    ),
    check(
      "chk_remit_status",
      sql`${t.status} IN ('DRAFT', 'APPROVED', 'PAID', 'VOIDED')`,
    ),
    unique("uq_remittances_chamber_id").on(t.chamberId, t.id),
    unique("uq_remittances_statement_num").on(t.chamberId, t.statementNumber),
    foreignKey({
      name: "fk_remittances_client_tenant",
      columns: [t.chamberId, t.clientId],
      foreignColumns: [clients.chamberId, clients.id],
    }).onDelete("restrict"),
    index("idx_remittances_chamber_client_status").on(
      t.chamberId,
      t.clientId,
      t.status,
    ),
  ],
);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    clientId: uuid("client_id").notNull(),
    propertyId: uuid("property_id").notNull(),
    unitId: uuid("unit_id"),
    tenancyId: uuid("tenancy_id"),
    rentCycleId: uuid("rent_cycle_id"),
    remittanceId: uuid("remittance_id"),
    transactionGroupId: uuid("transaction_group_id").defaultRandom().notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    fundBucket: varchar("fund_bucket", { length: 30 }).notNull(),
    entryType: varchar("entry_type", { length: 40 }).notNull(),
    direction: varchar("direction", { length: 6 }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    paymentMethod: varchar("payment_method", { length: 50 }),
    bankReference: varchar("bank_reference", { length: 120 }),
    receiptNumber: varchar("receipt_number", { length: 50 }),
    periodCoveredStart: date("period_covered_start"),
    periodCoveredEnd: date("period_covered_end"),
    expenseInstructionRef: varchar("expense_instruction_ref", { length: 255 }),
    reversalOfEntryId: uuid("reversal_of_entry_id"),
    description: text("description").notNull(),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    transactionDate: date("transaction_date").notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_ledger_fund_bucket",
      sql`${t.fundBucket} IN ('LANDLORD_TRUST', 'SERVICE_CHARGE', 'CAUTION_DEPOSIT', 'CHAMBER_REVENUE')`,
    ),
    check(
      "chk_ledger_entry_type",
      sql`${t.entryType} IN ('RENT_PAYMENT', 'SERVICE_CHARGE_PAYMENT', 'CAUTION_DEPOSIT_RECEIPT', 'CAUTION_DEPOSIT_REFUND', 'MANAGEMENT_FEE', 'AGENCY_FEE', 'LEGAL_FEE', 'PROPERTY_EXPENSE', 'CLIENT_REMITTANCE', 'VOID_REVERSAL')`,
    ),
    check("chk_ledger_direction", sql`${t.direction} IN ('CREDIT', 'DEBIT')`),
    check("chk_ledger_amount", sql`${t.amountMinor} > 0`),
    unique("uq_ledger_chamber_id").on(t.chamberId, t.id),
    foreignKey({
      name: "fk_ledger_client_tenant",
      columns: [t.chamberId, t.clientId],
      foreignColumns: [clients.chamberId, clients.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_property_tenant",
      columns: [t.chamberId, t.propertyId],
      foreignColumns: [properties.chamberId, properties.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_unit_tenant",
      columns: [t.chamberId, t.unitId],
      foreignColumns: [units.chamberId, units.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_tenancy_tenant",
      columns: [t.chamberId, t.tenancyId],
      foreignColumns: [tenancies.chamberId, tenancies.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_cycle_tenant",
      columns: [t.chamberId, t.rentCycleId],
      foreignColumns: [rentCycles.chamberId, rentCycles.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_remittance_tenant",
      columns: [t.chamberId, t.remittanceId],
      foreignColumns: [remittances.chamberId, remittances.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_ledger_reversal_self",
      columns: [t.chamberId, t.reversalOfEntryId],
      foreignColumns: [t.chamberId, t.id],
    }).onDelete("restrict"),
    uniqueIndex("idx_ledger_idempotency")
      .on(t.chamberId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
    uniqueIndex("idx_ledger_receipt_number")
      .on(t.chamberId, t.receiptNumber)
      .where(sql`${t.receiptNumber} IS NOT NULL`),
    uniqueIndex("idx_ledger_single_reversal")
      .on(t.chamberId, t.reversalOfEntryId)
      .where(sql`${t.reversalOfEntryId} IS NOT NULL`),
    index("idx_ledger_chamber_client_bucket").on(
      t.chamberId,
      t.clientId,
      t.fundBucket,
      t.currency,
      t.transactionDate,
    ),
    index("idx_ledger_group").on(t.chamberId, t.transactionGroupId),
  ],
);

export const remittanceAllocations = pgTable(
  "remittance_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    remittanceId: uuid("remittance_id").notNull(),
    ledgerEntryId: uuid("ledger_entry_id").notNull(),
    allocatedAmountMinor: bigint("allocated_amount_minor", { mode: "bigint" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("chk_alloc_amount", sql`${t.allocatedAmountMinor} > 0`),
    unique("uq_alloc_remittance_entry").on(t.remittanceId, t.ledgerEntryId),
    foreignKey({
      name: "fk_alloc_remittance_tenant",
      columns: [t.chamberId, t.remittanceId],
      foreignColumns: [remittances.chamberId, remittances.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_alloc_ledger_tenant",
      columns: [t.chamberId, t.ledgerEntryId],
      foreignColumns: [ledgerEntries.chamberId, ledgerEntries.id],
    }).onDelete("restrict"),
    index("idx_remittance_alloc_entry").on(t.chamberId, t.ledgerEntryId),
  ],
);
