import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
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
import { tenants, units } from "./portfolio";

export const tenancies = pgTable(
  "tenancies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    unitId: uuid("unit_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    tenancyType: varchar("tenancy_type", { length: 30 }).notNull(),
    jurisdictionState: varchar("jurisdiction_state", { length: 100 })
      .notNull()
      .default("Lagos"),
    requiresNoticeToQuit: boolean("requires_notice_to_quit").notNull().default(true),
    noticePeriodValue: integer("notice_period_value"),
    noticePeriodUnit: varchar("notice_period_unit", { length: 10 }),
    anniversaryRuleApplies: boolean("anniversary_rule_applies")
      .notNull()
      .default(false),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    agreedRentMinor: bigint("agreed_rent_minor", { mode: "bigint" }).notNull(),
    serviceChargeMinor: bigint("service_charge_minor", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    cautionDepositMinor: bigint("caution_deposit_minor", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    startDate: date("start_date").notNull(),
    currentCycleStart: date("current_cycle_start").notNull(),
    currentCycleEnd: date("current_cycle_end").notNull(),
    nextRentReviewDate: date("next_rent_review_date"),
    status: varchar("status", { length: 30 }).notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_tenancies_type",
      sql`${t.tenancyType} IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'FIXED_TERM')`,
    ),
    check(
      "chk_tenancies_notice_value",
      sql`${t.noticePeriodValue} IS NULL OR ${t.noticePeriodValue} > 0`,
    ),
    check(
      "chk_tenancies_notice_unit",
      sql`${t.noticePeriodUnit} IS NULL OR ${t.noticePeriodUnit} IN ('DAYS', 'WEEKS', 'MONTHS')`,
    ),
    check("chk_tenancies_agreed_rent", sql`${t.agreedRentMinor} > 0`),
    check("chk_tenancies_service_charge", sql`${t.serviceChargeMinor} >= 0`),
    check("chk_tenancies_caution", sql`${t.cautionDepositMinor} >= 0`),
    check(
      "chk_tenancies_status",
      sql`${t.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION', 'TERMINATED', 'RENEWED_ARCHIVED')`,
    ),
    check("chk_tenancies_cycle_dates", sql`${t.currentCycleEnd} >= ${t.currentCycleStart}`),
    check(
      "chk_tenancies_notice_rule",
      sql`${t.requiresNoticeToQuit} = FALSE OR (${t.noticePeriodValue} IS NOT NULL AND ${t.noticePeriodUnit} IS NOT NULL)`,
    ),
    unique("uq_tenancies_chamber_id").on(t.chamberId, t.id),
    foreignKey({
      name: "fk_tenancies_unit_tenant",
      columns: [t.chamberId, t.unitId],
      foreignColumns: [units.chamberId, units.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_tenancies_tenant_tenant",
      columns: [t.chamberId, t.tenantId],
      foreignColumns: [tenants.chamberId, tenants.id],
    }).onDelete("restrict"),
    uniqueIndex("idx_one_live_tenancy_per_unit")
      .on(t.unitId)
      .where(sql`${t.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION')`),
    index("idx_tenancies_chamber_expiry")
      .on(t.chamberId, t.currentCycleEnd)
      .where(sql`${t.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION')`),
    index("idx_tenancies_chamber_unit").on(t.chamberId, t.unitId),
    index("idx_tenancies_chamber_tenant").on(t.chamberId, t.tenantId),
  ],
);

export const rentCycles = pgTable(
  "rent_cycles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    tenancyId: uuid("tenancy_id").notNull(),
    cycleNumber: integer("cycle_number").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    rentDueMinor: bigint("rent_due_minor", { mode: "bigint" }).notNull(),
    serviceChargeDueMinor: bigint("service_charge_due_minor", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    status: varchar("status", { length: 30 }).notNull().default("OPEN"),
    waivedReason: text("waived_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("chk_rent_cycles_num", sql`${t.cycleNumber} >= 1`),
    check("chk_rent_cycles_rent", sql`${t.rentDueMinor} >= 0`),
    check("chk_rent_cycles_sc", sql`${t.serviceChargeDueMinor} >= 0`),
    check(
      "chk_rent_cycles_status",
      sql`${t.status} IN ('OPEN', 'PARTIALLY_PAID', 'PAID', 'WAIVED', 'TERMINATED')`,
    ),
    check("chk_rent_cycles_dates", sql`${t.periodEnd} >= ${t.periodStart}`),
    unique("uq_rent_cycles_chamber_id").on(t.chamberId, t.id),
    unique("uq_rent_cycles_tenancy_num").on(t.tenancyId, t.cycleNumber),
    foreignKey({
      name: "fk_rent_cycles_tenancy_tenant",
      columns: [t.chamberId, t.tenancyId],
      foreignColumns: [tenancies.chamberId, tenancies.id],
    }).onDelete("restrict"),
    index("idx_rent_cycles_open")
      .on(t.chamberId, t.tenancyId, t.status)
      .where(sql`${t.status} IN ('OPEN', 'PARTIALLY_PAID')`),
  ],
);

export const statutoryNotices = pgTable(
  "statutory_notices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    tenancyId: uuid("tenancy_id").notNull(),
    noticeType: varchar("notice_type", { length: 30 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().default("DRAFT"),
    landlordInstructionRef: varchar("landlord_instruction_ref", { length: 255 }),
    issuedDate: date("issued_date"),
    servedDate: date("served_date"),
    expiresDate: date("expires_date"),
    serviceMethod: varchar("service_method", { length: 30 }),
    servedByName: varchar("served_by_name", { length: 255 }),
    counselVerifiedBy: uuid("counsel_verified_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    counselVerifiedAt: timestamp("counsel_verified_at", { withTimezone: true }),
    draftedBy: uuid("drafted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    customBody: text("custom_body"),
    waivedReason: text("waived_reason"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_notices_type",
      sql`${t.noticeType} IN ('RENEWAL_DEMAND', 'NOTICE_TO_QUIT', 'SEVEN_DAY_INTENTION')`,
    ),
    check(
      "chk_notices_status",
      sql`${t.status} IN ('DRAFT', 'SERVED', 'EXPIRED', 'WAIVED', 'SUPERSEDED')`,
    ),
    check(
      "chk_notices_service_method",
      sql`${t.serviceMethod} IS NULL OR ${t.serviceMethod} IN ('PERSONAL', 'SUBSTITUTED_PASTED', 'COURIER', 'EMAIL_WHATSAPP', 'OTHER')`,
    ),
    unique("uq_statutory_notices_chamber_id").on(t.chamberId, t.id),
    foreignKey({
      name: "fk_notices_tenancy_tenant",
      columns: [t.chamberId, t.tenancyId],
      foreignColumns: [tenancies.chamberId, tenancies.id],
    }).onDelete("restrict"),
    index("idx_notices_chamber_tenancy").on(t.chamberId, t.tenancyId),
  ],
);
