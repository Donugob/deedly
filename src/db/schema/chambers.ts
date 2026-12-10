import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { ChamberRolePermissions } from "@/lib/rbac";
import { users } from "./auth";

export const chambers = pgTable(
  "chambers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull().unique(),
    rcNumber: varchar("rc_number", { length: 50 }),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 50 }),
    address: text("address"),
    logoUrl: text("logo_url"),
    letterheadHeader: text("letterhead_header"),
    letterheadFooter: text("letterhead_footer"),
    bankName: varchar("bank_name", { length: 120 }),
    bankAccountNumber: varchar("bank_account_number", { length: 30 }),
    bankAccountName: varchar("bank_account_name", { length: 255 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Africa/Lagos"),
    defaultCurrency: char("default_currency", { length: 3 }).notNull().default("NGN"),
    defaultCommissionBps: integer("default_commission_bps").notNull().default(1000),
    rolePermissions: jsonb("role_permissions").$type<ChamberRolePermissions | null>(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_chambers_commission_bps",
      sql`${t.defaultCommissionBps} BETWEEN 0 AND 10000`,
    ),
  ],
);

export const chamberMemberships = pgTable(
  "chamber_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    role: varchar("role", { length: 30 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_membership_role",
      sql`${t.role} IN ('PRINCIPAL', 'ASSOCIATE', 'CLERK', 'ACCOUNTANT')`,
    ),
    unique("uq_membership_chamber_user").on(t.chamberId, t.userId),
    unique("uq_membership_chamber_id").on(t.chamberId, t.id),
    index("idx_membership_user_active").on(t.userId, t.isActive),
  ],
);

export const chamberSequences = pgTable(
  "chamber_sequences",
  {
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    seqKey: varchar("seq_key", { length: 64 }).notNull(),
    lastValue: bigint("last_value", { mode: "bigint" }).notNull().default(sql`0`),
  },
  (t) => [primaryKey({ columns: [t.chamberId, t.seqKey] })],
);
