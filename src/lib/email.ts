import { Resend } from "resend";
import { resolveAppUrl, resolveDefaultEmailFrom } from "@/lib/app-url";

export { resolveAppUrl };

export interface EmailAttachment {
  filename: string;
  content: Buffer;
}

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface EmailSendResult {
  sent: boolean;
  id?: string;
  skippedReason?: string;
}

export type EmailSender = (message: EmailMessage) => Promise<EmailSendResult>;

let cachedResend: Resend | null = null;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey.includes("REPLACE_WITH")) {
    return null;
  }
  if (!cachedResend) {
    cachedResend = new Resend(apiKey);
  }
  return cachedResend;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendEmail(message: EmailMessage): Promise<EmailSendResult> {
  const client = getResendClient();
  if (!client) {
    return {
      sent: false,
      skippedReason: "RESEND_API_KEY is not configured.",
    };
  }

  const from = resolveDefaultEmailFrom();
  const recipients = Array.isArray(message.to) ? message.to : [message.to];

  const { data, error } = await client.emails.send({
    from,
    to: recipients,
    subject: message.subject,
    html: message.html,
    text: message.text,
    ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    ...(message.attachments?.length
      ? {
          attachments: message.attachments.map((att) => ({
            filename: att.filename,
            content: att.content,
          })),
        }
      : {}),
  });

  if (error) {
    throw new Error(`Resend delivery failed: ${error.message}`);
  }

  return { sent: true, id: data?.id };
}
