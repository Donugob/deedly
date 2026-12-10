import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { chambers } from "./chambers";

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    clientType: varchar("client_type", { length: 30 }).notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 50 }).notNull(),
    secondaryPhone: varchar("secondary_phone", { length: 50 }),
    residentialAddress: text("residential_address"),
    preferredCurrency: char("preferred_currency", { length: 3 }).notNull().default("NGN"),
    bankName: varchar("bank_name", { length: 120 }),
    accountNumber: varchar("account_number", { length: 30 }),
    accountName: varchar("account_name", { length: 255 }),
    customCommissionBps: integer("custom_commission_bps"),
    notes: text("notes"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_clients_type",
      sql`${t.clientType} IN ('INDIVIDUAL', 'CORPORATE', 'ESTATE_TRUST')`,
    ),
    check(
      "chk_clients_commission_bps",
      sql`${t.customCommissionBps} IS NULL OR ${t.customCommissionBps} BETWEEN 0 AND 10000`,
    ),
    unique("uq_clients_chamber_id").on(t.chamberId, t.id),
  ],
);

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    clientId: uuid("client_id").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    propertyType: varchar("property_type", { length: 50 }).notNull(),
    addressLine: text("address_line").notNull(),
    lga: varchar("lga", { length: 100 }),
    city: varchar("city", { length: 100 }).notNull(),
    state: varchar("state", { length: 100 }).notNull(),
    titleDocumentType: varchar("title_document_type", { length: 100 }),
    titleRegistrationDetails: varchar("title_registration_details", { length: 255 }),
    surveyPlanNumber: varchar("survey_plan_number", { length: 100 }),
    notes: text("notes"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_properties_type",
      sql`${t.propertyType} IN ('BLOCK_OF_FLATS', 'DUPLEX', 'BUNGALOW', 'COMMERCIAL_PLAZA', 'WAREHOUSE', 'BARE_LAND')`,
    ),
    unique("uq_properties_chamber_id").on(t.chamberId, t.id),
    foreignKey({
      name: "fk_properties_client_tenant",
      columns: [t.chamberId, t.clientId],
      foreignColumns: [clients.chamberId, clients.id],
    }).onDelete("restrict"),
    index("idx_properties_chamber_client").on(t.chamberId, t.clientId),
  ],
);

export const units = pgTable(
  "units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").notNull(),
    unitLabel: varchar("unit_label", { length: 100 }).notNull(),
    unitCategory: varchar("unit_category", { length: 50 }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    targetAnnualRentMinor: bigint("target_annual_rent_minor", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    availabilityOverride: varchar("availability_override", { length: 30 })
      .notNull()
      .default("NONE"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_units_category",
      sql`${t.unitCategory} IN ('RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL', 'LAND')`,
    ),
    check("chk_units_target_rent", sql`${t.targetAnnualRentMinor} >= 0`),
    check(
      "chk_units_override",
      sql`${t.availabilityOverride} IN ('NONE', 'UNDER_MAINTENANCE', 'LITIGATION_HOLD')`,
    ),
    unique("uq_units_chamber_id").on(t.chamberId, t.id),
    unique("uq_units_property_label").on(t.propertyId, t.unitLabel),
    foreignKey({
      name: "fk_units_property_tenant",
      columns: [t.chamberId, t.propertyId],
      foreignColumns: [properties.chamberId, properties.id],
    }).onDelete("restrict"),
    index("idx_units_chamber_property").on(t.chamberId, t.propertyId),
  ],
);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 50 }).notNull(),
    whatsappPhone: varchar("whatsapp_phone", { length: 50 }),
    occupationOrBusiness: varchar("occupation_or_business", { length: 255 }),
    guarantorName: varchar("guarantor_name", { length: 255 }),
    guarantorPhone: varchar("guarantor_phone", { length: 50 }),
    idType: varchar("id_type", { length: 50 }),
    idNumber: varchar("id_number", { length: 100 }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("uq_tenants_chamber_id").on(t.chamberId, t.id)],
);
