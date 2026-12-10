import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  foreignKey,
  index,
  inet,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { chambers } from "./chambers";
import { ledgerEntries, remittances } from "./ledger";
import { clients, properties, units } from "./portfolio";
import { statutoryNotices, tenancies } from "./tenancies";

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    clientId: uuid("client_id"),
    propertyId: uuid("property_id"),
    unitId: uuid("unit_id"),
    tenancyId: uuid("tenancy_id"),
    ledgerEntryId: uuid("ledger_entry_id"),
    statutoryNoticeId: uuid("statutory_notice_id"),
    remittanceId: uuid("remittance_id"),
    documentCategory: varchar("document_category", { length: 50 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    storageKey: text("storage_key").notNull(),
    storageFileId: varchar("storage_file_id", { length: 255 }),
    sha256Checksum: char("sha256_checksum", { length: 64 }),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSizeBytes: bigint("file_size_bytes", { mode: "bigint" }).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_documents_category",
      sql`${t.documentCategory} IN ('TITLE_DEED', 'POWER_OF_ATTORNEY', 'SURVEY_PLAN', 'TENANCY_AGREEMENT', 'QUIT_NOTICE', 'SEVEN_DAY_NOTICE', 'PROOF_OF_SERVICE', 'LANDLORD_INSTRUCTION', 'PAYMENT_RECEIPT', 'EXPENSE_INVOICE', 'REMITTANCE_STATEMENT', 'ID_CARD', 'OTHER')`,
    ),
    check("chk_documents_size", sql`${t.fileSizeBytes} > 0`),
    check(
      "chk_documents_entity",
      sql`num_nonnulls(${t.clientId}, ${t.propertyId}, ${t.unitId}, ${t.tenancyId}, ${t.ledgerEntryId}, ${t.statutoryNoticeId}, ${t.remittanceId}) >= 1`,
    ),
    foreignKey({
      name: "fk_documents_client_tenant",
      columns: [t.chamberId, t.clientId],
      foreignColumns: [clients.chamberId, clients.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_property_tenant",
      columns: [t.chamberId, t.propertyId],
      foreignColumns: [properties.chamberId, properties.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_unit_tenant",
      columns: [t.chamberId, t.unitId],
      foreignColumns: [units.chamberId, units.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_tenancy_tenant",
      columns: [t.chamberId, t.tenancyId],
      foreignColumns: [tenancies.chamberId, tenancies.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_ledger_tenant",
      columns: [t.chamberId, t.ledgerEntryId],
      foreignColumns: [ledgerEntries.chamberId, ledgerEntries.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_notice_tenant",
      columns: [t.chamberId, t.statutoryNoticeId],
      foreignColumns: [statutoryNotices.chamberId, statutoryNotices.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_documents_remittance_tenant",
      columns: [t.chamberId, t.remittanceId],
      foreignColumns: [remittances.chamberId, remittances.id],
    }).onDelete("restrict"),
    index("idx_documents_property")
      .on(t.chamberId, t.propertyId)
      .where(sql`${t.archivedAt} IS NULL`),
    index("idx_documents_chamber_created").on(t.chamberId, t.createdAt),
  ],
);

export const notificationLogs = pgTable(
  "notification_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    tenancyId: uuid("tenancy_id"),
    notificationKey: varchar("notification_key", { length: 120 }).notNull(),
    channel: varchar("channel", { length: 20 }).notNull(),
    recipient: varchar("recipient", { length: 255 }).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("chk_notif_channel", sql`${t.channel} IN ('EMAIL', 'WHATSAPP', 'IN_APP')`),
    check("chk_notif_status", sql`${t.status} IN ('QUEUED', 'SENT', 'FAILED')`),
    unique("uq_notification_dedup")
      .on(t.chamberId, t.tenancyId, t.notificationKey, t.channel)
      .nullsNotDistinct(),
    foreignKey({
      name: "fk_notif_tenancy_tenant",
      columns: [t.chamberId, t.tenancyId],
      foreignColumns: [tenancies.chamberId, tenancies.id],
    }).onDelete("restrict"),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamberId: uuid("chamber_id")
      .notNull()
      .references(() => chambers.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    action: varchar("action", { length: 100 }).notNull(),
    targetTable: varchar("target_table", { length: 50 }).notNull(),
    targetId: uuid("target_id").notNull(),
    metadata: jsonb("metadata").notNull().default({}),
    ipAddress: inet("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_audit_chamber_time").on(t.chamberId, t.createdAt)],
);
