import { resolveAppUrl, resolveDefaultEmailFrom } from "@/lib/app-url";

export { resolveAppUrl };

const SENDBYTE_SEND_URL = "https://api.sendbyte.africa/v1/emails";
const SENDBYTE_TIMEOUT_MS = 15_000;

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
  idempotencyKey?: string;
  tags?: string[];
}

export interface EmailSendResult {
  sent: boolean;
  id?: string;
  skippedReason?: string;
}

export type EmailSender = (message: EmailMessage) => Promise<EmailSendResult>;

export class SendByteApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly docsUrl?: string;
  readonly requestId?: string;

  constructor(params: {
    code: string;
    message: string;
    status: number;
    docsUrl?: string;
    requestId?: string;
  }) {
    const suffix = params.requestId ? ` (request ${params.requestId})` : "";
    super(`SendByte delivery failed [${params.code}]: ${params.message}${suffix}`);
    this.name = "SendByteApiError";
    this.code = params.code;
    this.status = params.status;
    this.docsUrl = params.docsUrl;
    this.requestId = params.requestId;
  }
}

function getSendByteApiKey(): string | null {
  const apiKey = process.env.SENDBYTE_API_KEY?.trim();
  if (!apiKey || apiKey.includes("REPLACE_WITH")) {
    return null;
  }
  return apiKey;
}

function inferAttachmentMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface SendByteSuccessPayload {
  id?: string;
  status?: string;
  sandbox?: boolean;
}

interface SendByteErrorPayload {
  error?: {
    code?: string;
    message?: string;
    docs_url?: string;
  };
}

export async function sendEmail(
  message: EmailMessage,
): Promise<EmailSendResult> {
  const apiKey = getSendByteApiKey();
  if (!apiKey) {
    return {
      sent: false,
      skippedReason: "SENDBYTE_API_KEY is not configured.",
    };
  }

  const from = resolveDefaultEmailFrom();
  const recipients = Array.isArray(message.to) ? message.to : [message.to];

  const payload: Record<string, unknown> = {
    from,
    to: recipients,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };

  if (message.replyTo) {
    payload.reply_to = message.replyTo;
  }

  if (message.idempotencyKey) {
    payload.idempotency_key = message.idempotencyKey;
  }

  if (message.tags?.length) {
    payload.tags = message.tags.slice(0, 10);
  }

  if (message.attachments?.length) {
    payload.attachments = message.attachments.slice(0, 10).map((att) => ({
      filename: att.filename,
      content: att.content.toString("base64"),
      content_type: att.contentType ?? inferAttachmentMimeType(att.filename),
    }));
  }

  const response = await fetch(SENDBYTE_SEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(SENDBYTE_TIMEOUT_MS),
  });

  const requestId = response.headers.get("x-request-id") ?? undefined;
  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const errPayload = (parsedBody ?? {}) as SendByteErrorPayload;
    const code = errPayload.error?.code ?? `http_${response.status}`;
    const errMessage =
      errPayload.error?.message ??
      (response.statusText || "Unexpected error from SendByte API.");
    console.error("[Deedly] SendByte rejected email:", {
      code,
      status: response.status,
      message: errMessage,
      requestId,
      tags: message.tags,
      recipientCount: recipients.length,
    });
    throw new SendByteApiError({
      code,
      message: errMessage,
      status: response.status,
      docsUrl: errPayload.error?.docs_url,
      requestId,
    });
  }

  const data = (parsedBody ?? {}) as SendByteSuccessPayload;
  return { sent: true, id: data.id };
}
