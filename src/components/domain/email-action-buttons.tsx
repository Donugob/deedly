"use client";

import { emailRentReceiptAction } from "@/modules/ledger/actions";
import { emailRemittanceStatementAction } from "@/modules/remittances/actions";
import { emailTenantRentReminderAction } from "@/modules/tenancies/actions";
import { EmailDocumentButton } from "./email-document-button";

export function EmailReceiptButton({
  entryId,
  receiptNumber,
  defaultEmail,
  compact = true,
}: {
  entryId: string;
  receiptNumber?: string | null;
  defaultEmail?: string | null;
  compact?: boolean;
}) {
  return (
    <EmailDocumentButton
      label="Email"
      title={`Email receipt ${receiptNumber || ""}`.trim()}
      description="Sends the official PDF receipt as an email attachment with your chamber's letterhead and reply-to address."
      defaultEmail={defaultEmail}
      compact={compact}
      onSend={(email) => emailRentReceiptAction(entryId, email)}
    />
  );
}

export function EmailRemittanceButton({
  remittanceId,
  statementNumber,
  defaultEmail,
}: {
  remittanceId: string;
  statementNumber: string;
  defaultEmail?: string | null;
}) {
  return (
    <EmailDocumentButton
      label="Email statement"
      title={`Email ${statementNumber} to landlord`}
      description="Sends the official 3-column PDF remittance statement to the landlord with your chamber's reply-to email."
      defaultEmail={defaultEmail}
      compact={false}
      onSend={(email) => emailRemittanceStatementAction(remittanceId, email)}
    />
  );
}

export function EmailRentReminderButton({
  tenancyId,
  tenantName,
  defaultEmail,
}: {
  tenancyId: string;
  tenantName: string;
  defaultEmail?: string | null;
}) {
  return (
    <EmailDocumentButton
      label="Email reminder"
      title={`Email rent reminder to ${tenantName}`}
      description="Sends a formal courtesy reminder with agreed rent, due date, and your chamber's client trust bank account (if configured)."
      defaultEmail={defaultEmail}
      compact={false}
      onSend={(email) => emailTenantRentReminderAction(tenancyId, email)}
    />
  );
}
