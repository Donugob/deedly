import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import {
  auditLogs,
  clients,
  ledgerEntries,
  properties,
  remittanceAllocations,
  remittances,
  units,
} from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  assertPermission,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";

export interface UnsettledTrustEntry {
  id: string;
  clientId: string;
  propertyId: string;
  propertyTitle: string;
  unitLabel: string | null;
  entryType: string;
  direction: "CREDIT" | "DEBIT";
  currency: string;
  amountMinor: bigint;
  receiptNumber: string | null;
  expenseInstructionRef: string | null;
  description: string;
  transactionDate: string;
}

/**
 * Returns LANDLORD_TRUST ledger entries for a client & currency that are:
 * - Not voided (no VOID_REVERSAL pointing to them) and not VOID_REVERSAL / CLIENT_REMITTANCE themselves
 * - Not already allocated to any active (DRAFT, APPROVED, PAID) remittance batch
 */
export async function getUnsettledTrustEntries(
  tx: ChamberTx,
  chamberId: string,
  clientId: string,
  currency = "NGN",
): Promise<UnsettledTrustEntry[]> {
  const rows = await tx.execute<{
    id: string;
    client_id: string;
    property_id: string;
    property_title: string;
    unit_label: string | null;
    entry_type: string;
    direction: "CREDIT" | "DEBIT";
    currency: string;
    amount_minor: string;
    receipt_number: string | null;
    expense_instruction_ref: string | null;
    description: string;
    transaction_date: string;
  }>(sql`
    SELECT
      le.id,
      le.client_id,
      le.property_id,
      p.title AS property_title,
      u.unit_label,
      le.entry_type,
      le.direction,
      le.currency,
      le.amount_minor::text,
      le.receipt_number,
      le.expense_instruction_ref,
      le.description,
      le.transaction_date::text
    FROM ledger_entries le
    JOIN properties p
      ON p.id = le.property_id AND p.chamber_id = le.chamber_id
    LEFT JOIN units u
      ON u.id = le.unit_id AND u.chamber_id = le.chamber_id
    WHERE le.chamber_id = ${chamberId}::uuid
      AND le.client_id = ${clientId}::uuid
      AND le.currency = ${currency}
      AND le.fund_bucket = 'LANDLORD_TRUST'
      AND le.entry_type IN ('RENT_PAYMENT', 'MANAGEMENT_FEE', 'PROPERTY_EXPENSE')
      AND NOT EXISTS (
        SELECT 1
        FROM ledger_entries rev
        WHERE rev.chamber_id = le.chamber_id
          AND rev.reversal_of_entry_id = le.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM remittance_allocations ra
        JOIN remittances r
          ON r.id = ra.remittance_id AND r.chamber_id = ra.chamber_id
        WHERE ra.chamber_id = le.chamber_id
          AND ra.ledger_entry_id = le.id
          AND r.status IN ('DRAFT', 'APPROVED', 'PAID')
      )
    ORDER BY le.transaction_date ASC, le.created_at ASC
  `);

  return rows.map((r) => ({
    id: r.id,
    clientId: r.client_id,
    propertyId: r.property_id,
    propertyTitle: r.property_title,
    unitLabel: r.unit_label,
    entryType: r.entry_type,
    direction: r.direction,
    currency: r.currency.trim(),
    amountMinor: BigInt(r.amount_minor),
    receiptNumber: r.receipt_number,
    expenseInstructionRef: r.expense_instruction_ref,
    description: r.description,
    transactionDate: r.transaction_date,
  }));
}

export interface CreateRemittanceDraftInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  clientId: string;
  currency?: string;
  ledgerEntryIds: string[];
  notes?: string | null;
}

export async function createRemittanceDraft(
  tx: ChamberTx,
  input: CreateRemittanceDraftInput,
) {
  assertPermission(input.role, "remittance:prepare", input.rolePermissions);

  const uniqueIds = Array.from(new Set(input.ledgerEntryIds));
  if (uniqueIds.length === 0) {
    throw new Error("Select at least one unsettled ledger entry to remit.");
  }

  const currency = (input.currency || "NGN").toUpperCase();

  const [client] = await tx
    .select()
    .from(clients)
    .where(
      and(
        eq(clients.id, input.clientId),
        eq(clients.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!client) {
    throw new Error("Client not found in this chamber.");
  }

  // Row-lock the client to serialize concurrent remittance drafts/payouts for this landlord
  await tx.execute(sql`
    SELECT id FROM clients
    WHERE id = ${input.clientId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);

  // Re-fetch authoritative unsettled entries inside transaction to prevent double allocation
  const unsettled = await getUnsettledTrustEntries(
    tx,
    input.chamberId,
    input.clientId,
    currency,
  );
  const unsettledById = new Map(unsettled.map((e) => [e.id, e]));

  const selectedEntries: UnsettledTrustEntry[] = [];
  for (const id of uniqueIds) {
    const match = unsettledById.get(id);
    if (!match) {
      throw new Error(
        "One or more selected ledger entries are voided, already allocated to another remittance, or belong to another client/bucket.",
      );
    }
    selectedEntries.push(match);
  }

  let grossCollectedMinor = 0n;
  let totalDeductionsMinor = 0n;

  for (const entry of selectedEntries) {
    if (entry.direction === "CREDIT") {
      grossCollectedMinor += entry.amountMinor;
    } else {
      totalDeductionsMinor += entry.amountMinor;
    }
  }

  const netPayoutMinor = grossCollectedMinor - totalDeductionsMinor;
  if (netPayoutMinor < 0n) {
    throw new Error(
      "Net payout cannot be negative: deductions exceed gross collections. Carry forward expenses until sufficient rent is collected.",
    );
  }

  // Atomic per-chamber serialized statement number: STM-YYYY-NNNN
  const year = todayIsoUtc().slice(0, 4);
  const seqKey = `STATEMENT_${year}`;
  const seqRows = await tx.execute<{ last_value: string }>(sql`
    INSERT INTO chamber_sequences (chamber_id, seq_key, last_value)
    VALUES (${input.chamberId}::uuid, ${seqKey}, 1)
    ON CONFLICT (chamber_id, seq_key)
    DO UPDATE SET last_value = chamber_sequences.last_value + 1
    RETURNING last_value::text
  `);
  const seqNum = Number(seqRows[0]?.last_value ?? "1");
  const statementNumber = `STM-${year}-${String(seqNum).padStart(4, "0")}`;

  const [created] = await tx
    .insert(remittances)
    .values({
      chamberId: input.chamberId,
      clientId: input.clientId,
      statementNumber,
      currency,
      grossCollectedMinor,
      totalDeductionsMinor,
      netPayoutMinor,
      status: "DRAFT",
      preparedBy: input.actorUserId,
      notes: input.notes?.trim() || null,
    })
    .returning();

  await tx.insert(remittanceAllocations).values(
    selectedEntries.map((entry) => ({
      chamberId: input.chamberId,
      remittanceId: created.id,
      ledgerEntryId: entry.id,
      allocatedAmountMinor: entry.amountMinor,
    })),
  );

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "REMITTANCE_DRAFTED",
    targetTable: "remittances",
    targetId: created.id,
    metadata: {
      statementNumber,
      clientId: input.clientId,
      currency,
      grossCollectedMinor: grossCollectedMinor.toString(),
      totalDeductionsMinor: totalDeductionsMinor.toString(),
      netPayoutMinor: netPayoutMinor.toString(),
      allocatedCount: selectedEntries.length,
    },
  });

  return created;
}

export async function approveRemittance(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    remittanceId: string;
  },
) {
  assertPermission(input.role, "remittance:approve", input.rolePermissions);

  const [remit] = await tx
    .select()
    .from(remittances)
    .where(
      and(
        eq(remittances.id, input.remittanceId),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!remit) {
    throw new Error("Remittance statement not found.");
  }
  if (remit.status !== "DRAFT") {
    throw new Error("Only DRAFT remittances can be approved.");
  }

  const [updated] = await tx
    .update(remittances)
    .set({
      status: "APPROVED",
      approvedBy: input.actorUserId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(remittances.id, remit.id),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "REMITTANCE_APPROVED",
    targetTable: "remittances",
    targetId: remit.id,
    metadata: { statementNumber: remit.statementNumber },
  });

  return updated;
}

export async function markRemittancePaid(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    remittanceId: string;
    bankReference: string;
    paymentMethod?: string | null;
    transactionDate?: string;
  },
) {
  assertPermission(input.role, "remittance:approve", input.rolePermissions);

  if (!input.bankReference.trim()) {
    throw new Error("Bank transfer reference is required to mark a remittance paid.");
  }

  // Row-lock the remittance to prevent concurrent double payouts
  await tx.execute(sql`
    SELECT id FROM remittances
    WHERE id = ${input.remittanceId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);

  const [remit] = await tx
    .select()
    .from(remittances)
    .where(
      and(
        eq(remittances.id, input.remittanceId),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!remit) {
    throw new Error("Remittance statement not found.");
  }
  if (remit.status !== "APPROVED" && remit.status !== "DRAFT") {
    throw new Error("Only draft or approved remittances can be marked paid.");
  }

  // Verify none of the allocated ledger entries have been voided since drafting
  const voidedAllocated = await tx.execute<{ ledger_entry_id: string }>(sql`
    SELECT ra.ledger_entry_id
    FROM remittance_allocations ra
    JOIN ledger_entries rev
      ON rev.chamber_id = ra.chamber_id
     AND rev.reversal_of_entry_id = ra.ledger_entry_id
    WHERE ra.chamber_id = ${input.chamberId}::uuid
      AND ra.remittance_id = ${remit.id}::uuid
    LIMIT 1
  `);
  if (voidedAllocated.length > 0) {
    throw new Error(
      "Cannot mark remittance paid because one or more allocated ledger entries have been voided. Void this remittance statement and prepare a fresh one.",
    );
  }

  // Resolve primary property from allocated entries for ledger_entries.property_id FK
  const allocEntries = await tx
    .select({
      propertyId: ledgerEntries.propertyId,
      direction: ledgerEntries.direction,
    })
    .from(remittanceAllocations)
    .innerJoin(
      ledgerEntries,
      and(
        eq(ledgerEntries.id, remittanceAllocations.ledgerEntryId),
        eq(ledgerEntries.chamberId, remittanceAllocations.chamberId),
      ),
    )
    .where(
      and(
        eq(remittanceAllocations.remittanceId, remit.id),
        eq(remittanceAllocations.chamberId, input.chamberId),
      ),
    )
    .orderBy(asc(remittanceAllocations.createdAt));

  const primaryPropertyId =
    allocEntries.find((e) => e.direction === "CREDIT")?.propertyId ??
    allocEntries[0]?.propertyId;

  if (!primaryPropertyId) {
    throw new Error("Remittance has no allocated ledger entries.");
  }

  let payoutLedgerEntryId: string | null = null;
  if (remit.netPayoutMinor > 0n) {
    const [payoutEntry] = await tx
      .insert(ledgerEntries)
      .values({
        chamberId: input.chamberId,
        clientId: remit.clientId,
        propertyId: primaryPropertyId,
        remittanceId: remit.id,
        fundBucket: "LANDLORD_TRUST",
        entryType: "CLIENT_REMITTANCE",
        direction: "DEBIT",
        currency: remit.currency.trim(),
        amountMinor: remit.netPayoutMinor,
        paymentMethod: input.paymentMethod?.trim() || "BANK_TRANSFER",
        bankReference: input.bankReference.trim(),
        description: `Client remittance payout (${remit.statementNumber})`,
        recordedBy: input.actorUserId,
        transactionDate: input.transactionDate || todayIsoUtc(),
      })
      .returning({ id: ledgerEntries.id });
    payoutLedgerEntryId = payoutEntry.id;
  }

  const [updated] = await tx
    .update(remittances)
    .set({
      status: "PAID",
      approvedBy: remit.approvedBy ?? input.actorUserId,
      bankReference: input.bankReference.trim(),
      paidAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(remittances.id, remit.id),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "REMITTANCE_MARKED_PAID",
    targetTable: "remittances",
    targetId: remit.id,
    metadata: {
      statementNumber: remit.statementNumber,
      bankReference: input.bankReference.trim(),
      netPayoutMinor: remit.netPayoutMinor.toString(),
      payoutLedgerEntryId,
    },
  });

  return { remittance: updated, payoutLedgerEntryId };
}

export interface CreateAndPayRemittanceInput extends CreateRemittanceDraftInput {
  bankReference: string;
  paymentMethod?: string | null;
  transactionDate?: string;
}

/**
 * 1-step atomic landlord payout for users with both prepare & approve authority
 * (e.g., Principal Counsel): creates the statement, allocates unsettled trust
 * entries, records approval, posts the CLIENT_REMITTANCE debit, and marks PAID
 * inside a single database transaction.
 */
export async function createAndPayRemittance(
  tx: ChamberTx,
  input: CreateAndPayRemittanceInput,
) {
  assertPermission(input.role, "remittance:prepare", input.rolePermissions);
  assertPermission(input.role, "remittance:approve", input.rolePermissions);

  if (!input.bankReference.trim()) {
    throw new Error("Bank transfer reference is required to record payout.");
  }

  const drafted = await createRemittanceDraft(tx, input);

  return markRemittancePaid(tx, {
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    role: input.role,
    rolePermissions: input.rolePermissions,
    remittanceId: drafted.id,
    bankReference: input.bankReference,
    paymentMethod: input.paymentMethod,
    transactionDate: input.transactionDate,
  });
}

export async function voidRemittance(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    remittanceId: string;
    voidReason: string;
  },
) {
  if (!input.voidReason.trim()) {
    throw new Error("A written reason is required to void a remittance statement.");
  }

  await tx.execute(sql`
    SELECT id FROM remittances
    WHERE id = ${input.remittanceId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);

  const [remit] = await tx
    .select()
    .from(remittances)
    .where(
      and(
        eq(remittances.id, input.remittanceId),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!remit) {
    throw new Error("Remittance statement not found.");
  }
  if (remit.status === "VOIDED") {
    throw new Error("This remittance has already been voided.");
  }

  // Voiding a PAID remittance affects the append-only ledger -> PRINCIPAL only
  if (remit.status === "PAID") {
    assertPermission(input.role, "ledger:void", input.rolePermissions);
  } else {
    assertPermission(input.role, "remittance:approve", input.rolePermissions);
  }

  let reversalEntryId: string | null = null;
  if (remit.status === "PAID") {
    const payoutEntries = await tx
      .select()
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.chamberId, input.chamberId),
          eq(ledgerEntries.remittanceId, remit.id),
          eq(ledgerEntries.entryType, "CLIENT_REMITTANCE"),
        ),
      );

    for (const orig of payoutEntries) {
      const [rev] = await tx
        .insert(ledgerEntries)
        .values({
          chamberId: input.chamberId,
          clientId: orig.clientId,
          propertyId: orig.propertyId,
          remittanceId: remit.id,
          transactionGroupId: orig.transactionGroupId,
          fundBucket: orig.fundBucket,
          entryType: "VOID_REVERSAL",
          direction: orig.direction === "DEBIT" ? "CREDIT" : "DEBIT",
          currency: orig.currency.trim(),
          amountMinor: orig.amountMinor,
          reversalOfEntryId: orig.id,
          description: `Void reversal of ${remit.statementNumber}: ${input.voidReason.trim()}`,
          recordedBy: input.actorUserId,
          transactionDate: todayIsoUtc(),
        })
        .returning({ id: ledgerEntries.id });
      reversalEntryId = rev.id;
    }
  }

  const [updated] = await tx
    .update(remittances)
    .set({
      status: "VOIDED",
      voidReason: input.voidReason.trim(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(remittances.id, remit.id),
        eq(remittances.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "REMITTANCE_VOIDED",
    targetTable: "remittances",
    targetId: remit.id,
    metadata: {
      statementNumber: remit.statementNumber,
      previousStatus: remit.status,
      voidReason: input.voidReason.trim(),
      reversalEntryId,
    },
  });

  return { remittance: updated, reversalEntryId };
}

export async function getRemittanceWithDetails(
  tx: ChamberTx,
  chamberId: string,
  remittanceId: string,
) {
  const [row] = await tx
    .select({
      remittance: remittances,
      client: clients,
    })
    .from(remittances)
    .innerJoin(
      clients,
      and(
        eq(clients.id, remittances.clientId),
        eq(clients.chamberId, remittances.chamberId),
      ),
    )
    .where(
      and(
        eq(remittances.id, remittanceId),
        eq(remittances.chamberId, chamberId),
      ),
    )
    .limit(1);

  if (!row) return null;

  const allocRows = await tx
    .select({
      allocation: remittanceAllocations,
      entry: ledgerEntries,
      propertyTitle: properties.title,
      unitLabel: units.unitLabel,
    })
    .from(remittanceAllocations)
    .innerJoin(
      ledgerEntries,
      and(
        eq(ledgerEntries.id, remittanceAllocations.ledgerEntryId),
        eq(ledgerEntries.chamberId, remittanceAllocations.chamberId),
      ),
    )
    .innerJoin(
      properties,
      and(
        eq(properties.id, ledgerEntries.propertyId),
        eq(properties.chamberId, ledgerEntries.chamberId),
      ),
    )
    .leftJoin(
      units,
      and(
        eq(units.id, ledgerEntries.unitId),
        eq(units.chamberId, ledgerEntries.chamberId),
      ),
    )
    .where(
      and(
        eq(remittanceAllocations.remittanceId, remittanceId),
        eq(remittanceAllocations.chamberId, chamberId),
      ),
    )
    .orderBy(asc(ledgerEntries.transactionDate), asc(ledgerEntries.createdAt));

  return {
    remittance: row.remittance,
    client: row.client,
    items: allocRows,
  };
}

// Re-export helper to satisfy unused-import rules if needed
export { inArray };
