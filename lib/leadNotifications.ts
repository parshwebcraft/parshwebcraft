// lib/leadNotifications.ts
// Centralized lead notification service for ParshWebCraft.
// Supports Resend (primary when RESEND_API_KEY is configured) + Nodemailer SMTP fallback,
// customer acknowledgement emails, optional founder WhatsApp template alerts, retries, and status tracking.

import { Resend } from "resend";
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";
import { logAdminActivity } from "./auth/logActivity";

export type LeadPayload = {
  leadId: string;
  name: string;
  email: string;
  phone: string;
  plan: string;
  requirement: string;
  message: string;
  source: string;
  submittedAtIso: string;
};

export type ChannelResult = {
  status: "sent" | "failed" | "skipped";
  provider?: string;
  messageId?: string;
  error?: string;
};

export type NotificationSummary = {
  founderEmail: ChannelResult;
  customerAck: ChannelResult;
  founderWhatsapp: ChannelResult;
};

export function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatSubmittedAtIST(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)) + " IST"
    );
  } catch {
    return iso;
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function getResendFromAddress(): string {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    "ParshWebCraft <onboarding@resend.dev>"
  );
}

function hasSmtpConfig(): boolean {
  const user = process.env.SMTP_USER?.trim() || process.env.GMAIL_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim() || process.env.GMAIL_APP_PASSWORD?.trim();
  return Boolean(user && pass);
}

function createSmtpTransporter() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").trim();
  const host =
    process.env.SMTP_HOST?.trim() ||
    (user.endsWith("@gmail.com") ? "smtp.gmail.com" : "");
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === "true"
    : port === 465;

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });
}

type EmailRequest = {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

async function sendViaResend(req: EmailRequest): Promise<ChannelResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { status: "skipped", provider: "resend", error: "RESEND_API_KEY not configured" };
  }

  const resend = new Resend(apiKey);
  const from = getResendFromAddress();

  const { data, error } = await resend.emails.send({
    from,
    to: req.to,
    subject: req.subject,
    html: req.html,
    text: req.text,
    ...(req.replyTo ? { replyTo: req.replyTo } : {}),
  });

  if (error) {
    return {
      status: "failed",
      provider: "resend",
      error: `${error.name || "ResendError"}: ${error.message || "Unknown Resend error"}`,
    };
  }

  return {
    status: "sent",
    provider: "resend",
    messageId: data?.id,
  };
}

async function sendViaSmtp(req: EmailRequest): Promise<ChannelResult> {
  if (!hasSmtpConfig()) {
    return { status: "skipped", provider: "smtp", error: "SMTP credentials not configured" };
  }

  const transporter = createSmtpTransporter();
  if (!transporter) {
    return { status: "skipped", provider: "smtp", error: "SMTP host not configured" };
  }

  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const from = process.env.SMTP_FROM?.trim() || `ParshWebCraft <${user}>`;

  try {
    const info = await transporter.sendMail({
      from,
      to: req.to.join(", "),
      subject: req.subject,
      html: req.html,
      text: req.text,
      ...(req.replyTo ? { replyTo: req.replyTo } : {}),
    });

    return {
      status: "sent",
      provider: "smtp",
      messageId: info?.messageId,
    };
  } catch (err) {
    return {
      status: "failed",
      provider: "smtp",
      error: (err as Error)?.message || "SMTP send failed",
    };
  }
}

async function sendEmailWithRetryAndFallback(req: EmailRequest): Promise<ChannelResult> {
  const errors: string[] = [];

  // 1. Try Resend if configured (up to 2 attempts for transient errors)
  if (process.env.RESEND_API_KEY?.trim()) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await sendViaResend(req);
        if (result.status === "sent") return result;

        errors.push(`resend[attempt ${attempt}]: ${result.error}`);
        // Don't retry permanent domain/validation 4xx errors
        if (
          result.error?.includes("validation_error") ||
          result.error?.includes("only send testing emails") ||
          result.error?.includes("API key is invalid")
        ) {
          break;
        }
      } catch (err) {
        errors.push(`resend[attempt ${attempt}]: ${(err as Error)?.message || "exception"}`);
      }
      if (attempt < 2) await sleep(350);
    }
  } else {
    errors.push("resend: RESEND_API_KEY missing");
  }

  // 2. Fallback to Nodemailer SMTP if configured (up to 2 attempts)
  if (hasSmtpConfig()) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const smtpResult = await sendViaSmtp(req);
      if (smtpResult.status === "sent") return smtpResult;
      errors.push(`smtp[attempt ${attempt}]: ${smtpResult.error}`);
      if (attempt < 2) await sleep(350);
    }
  } else {
    errors.push("smtp: SMTP_USER/SMTP_PASS missing");
  }

  return {
    status: "failed",
    error: errors.join(" | "),
  };
}

function buildFounderNotificationEmail(lead: LeadPayload): EmailRequest {
  const notifyEmail = (process.env.NOTIFY_EMAIL || "parshwebcraft@gmail.com").trim();
  const formattedTime = formatSubmittedAtIST(lead.submittedAtIso);
  const safeName = escapeHtml(lead.name);
  const safeEmail = escapeHtml(lead.email || "Not provided");
  const safePhone = escapeHtml(lead.phone || "Not provided");
  const safePlan = escapeHtml(lead.plan || "Not selected");
  const safeRequirement = escapeHtml(lead.requirement).replace(/\n/g, "<br/>");
  const safeNotes =
    lead.message && lead.message !== lead.requirement
      ? escapeHtml(lead.message).replace(/\n/g, "<br/>")
      : "—";
  const safeSource = escapeHtml(lead.source);
  const safeLeadId = escapeHtml(lead.leadId);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 640px; margin: 0 auto; background: #0b1020; color: #e2e8f0; border: 1px solid #232a42; border-radius: 12px; overflow: hidden;">
      <div style="background: #11182d; padding: 20px 24px; border-bottom: 1px solid #232a42;">
        <h2 style="margin: 0; color: #f3d07a; font-size: 20px;">New Website Lead — ParshWebCraft</h2>
        <p style="margin: 6px 0 0; color: #94a3b8; font-size: 13px;">Submitted on ${escapeHtml(formattedTime)}</p>
      </div>
      <div style="padding: 24px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 8px 0; color: #94a3b8; width: 150px;"><strong>Lead Name</strong></td><td style="padding: 8px 0; color: #ffffff;">${safeName}</td></tr>
          <tr><td style="padding: 8px 0; color: #94a3b8;"><strong>Email</strong></td><td style="padding: 8px 0; color: #ffffff;">${safeEmail}</td></tr>
          <tr><td style="padding: 8px 0; color: #94a3b8;"><strong>Phone / WhatsApp</strong></td><td style="padding: 8px 0; color: #ffffff;">${safePhone}</td></tr>
          <tr><td style="padding: 8px 0; color: #94a3b8;"><strong>Selected Plan</strong></td><td style="padding: 8px 0; color: #f3d07a;">${safePlan}</td></tr>
          <tr><td style="padding: 8px 0; color: #94a3b8;"><strong>Source</strong></td><td style="padding: 8px 0; color: #ffffff;">${safeSource}</td></tr>
          <tr><td style="padding: 8px 0; color: #94a3b8;"><strong>Lead ID</strong></td><td style="padding: 8px 0; color: #cbd5e1; font-family: monospace; font-size: 12px;">${safeLeadId}</td></tr>
        </table>
        <div style="margin-top: 16px; padding: 14px; background: #11182d; border-radius: 8px; border: 1px solid #232a42;">
          <p style="margin: 0 0 6px; color: #f3d07a; font-size: 13px; font-weight: 600;">Requirement</p>
          <p style="margin: 0; color: #e2e8f0; line-height: 1.55;">${safeRequirement}</p>
        </div>
        <div style="margin-top: 12px; padding: 14px; background: #11182d; border-radius: 8px; border: 1px solid #232a42;">
          <p style="margin: 0 0 6px; color: #94a3b8; font-size: 13px; font-weight: 600;">Additional Notes</p>
          <p style="margin: 0; color: #e2e8f0; line-height: 1.55;">${safeNotes}</p>
        </div>
        <div style="margin-top: 20px;">
          <a href="https://www.parshwebcraft.in/admin/leads" style="display: inline-block; background: #f3d07a; color: #0b1020; font-weight: 600; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-size: 13px;">Open Leads Dashboard →</a>
        </div>
      </div>
    </div>
  `;

  const text = [
    "New Website Lead — ParshWebCraft",
    `Submitted: ${formattedTime}`,
    `Lead ID: ${lead.leadId}`,
    `Name: ${lead.name}`,
    `Email: ${lead.email || "Not provided"}`,
    `Phone: ${lead.phone || "Not provided"}`,
    `Plan: ${lead.plan || "Not selected"}`,
    `Source: ${lead.source}`,
    "",
    `Requirement:\n${lead.requirement}`,
    "",
    `Additional Notes:\n${lead.message && lead.message !== lead.requirement ? lead.message : "—"}`,
    "",
    "Manage leads: https://www.parshwebcraft.in/admin/leads",
  ].join("\n");

  return {
    to: [notifyEmail],
    subject: `New Lead: ${lead.name}${lead.plan ? ` (${lead.plan})` : ""} — ParshWebCraft`,
    html,
    text,
    ...(lead.email ? { replyTo: lead.email } : {}),
  };
}

function buildCustomerAckEmail(lead: LeadPayload): EmailRequest {
  const safeName = escapeHtml(lead.name);
  const safePlan = escapeHtml(lead.plan || "Custom Consultation");
  const safeRequirement = escapeHtml(lead.requirement).replace(/\n/g, "<br/>");
  const founderReplyTo = (process.env.NOTIFY_EMAIL || "parshwebcraft@gmail.com").trim();

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0b1020; color: #e2e8f0; border: 1px solid #232a42; border-radius: 12px; overflow: hidden;">
      <div style="background: #11182d; padding: 20px 24px; border-bottom: 1px solid #232a42;">
        <h2 style="margin: 0; color: #f3d07a; font-size: 20px;">We Received Your Enquiry — ParshWebCraft</h2>
      </div>
      <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
        <p style="margin-top: 0;">Hi ${safeName},</p>
        <p>Thank you for contacting <strong>ParshWebCraft</strong>. We have received your project enquiry and our team will reach out within <strong>2 business hours</strong>.</p>
        <div style="margin: 16px 0; padding: 14px; background: #11182d; border-radius: 8px; border: 1px solid #232a42;">
          <p style="margin: 0 0 6px; color: #f3d07a; font-size: 13px;"><strong>Summary of Your Request</strong></p>
          <p style="margin: 0 0 6px;"><strong>Selected Plan:</strong> ${safePlan}</p>
          <p style="margin: 0;"><strong>Requirement:</strong><br/>${safeRequirement}</p>
        </div>
        <p>Need an immediate discussion? Message us directly on <a href="https://wa.me/918824960682" style="color: #f3d07a;">WhatsApp</a> or reply to this email.</p>
        <p style="margin-bottom: 0; color: #94a3b8; font-size: 12px;">Best regards,<br/><strong style="color: #ffffff;">ParshWebCraft Team</strong><br/>Udaipur, Rajasthan · parshwebcraft.in</p>
      </div>
    </div>
  `;

  const text = [
    `Hi ${lead.name},`,
    "",
    "Thank you for contacting ParshWebCraft. We have received your enquiry and our team will respond within 2 business hours.",
    "",
    `Selected Plan: ${lead.plan || "Custom Consultation"}`,
    `Requirement: ${lead.requirement}`,
    "",
    "Need an urgent response? Chat with us on WhatsApp: https://wa.me/918824960682",
    "",
    "Best regards,",
    "ParshWebCraft Team (https://www.parshwebcraft.in)",
  ].join("\n");

  return {
    to: [lead.email],
    subject: "Thank you for contacting ParshWebCraft — Enquiry Received",
    html,
    text,
    replyTo: founderReplyTo,
  };
}

/**
 * Sends an internal WhatsApp alert to the founder ONLY when explicit opt-in configuration
 * (FOUNDER_WHATSAPP_NUMBER + META_FOUNDER_WHATSAPP_TEMPLATE_NAME + WhatsApp API creds) is present.
 */
async function sendFounderWhatsAppAlert(lead: LeadPayload): Promise<ChannelResult> {
  const token = process.env.META_WHATSAPP_TOKEN?.trim();
  const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim();
  const founderNumberRaw = process.env.FOUNDER_WHATSAPP_NUMBER?.trim();
  const templateName = process.env.META_FOUNDER_WHATSAPP_TEMPLATE_NAME?.trim();
  const templateLang = (process.env.META_FOUNDER_WHATSAPP_TEMPLATE_LANG || "en_US").trim();

  if (!token || !phoneNumberId || !founderNumberRaw || !templateName) {
    return {
      status: "skipped",
      error: "Founder WhatsApp template alert not configured (opt-in vars missing)",
    };
  }

  const digits = founderNumberRaw.replace(/\D/g, "");
  const recipientPhone =
    digits.startsWith("91") && digits.length > 10 ? digits : `91${digits}`;

  const contactLabel = lead.phone || lead.email || "No contact";
  const summaryLabel = (lead.plan || lead.requirement).slice(0, 80);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(
      `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: recipientPhone,
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLang },
            components:
              templateName !== "hello_world"
                ? [
                    {
                      type: "body",
                      parameters: [
                        { type: "text", text: lead.name.slice(0, 60) },
                        { type: "text", text: contactLabel.slice(0, 60) },
                        { type: "text", text: summaryLabel },
                      ],
                    },
                  ]
                : [],
          },
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);
    if (!res.ok) {
      const errBody = await res.text().catch(() => res.statusText);
      return {
        status: "failed",
        provider: "meta-whatsapp",
        error: `HTTP ${res.status}: ${errBody.slice(0, 200)}`,
      };
    }

    return { status: "sent", provider: "meta-whatsapp" };
  } catch (err) {
    clearTimeout(timeoutId);
    return {
      status: "failed",
      provider: "meta-whatsapp",
      error: (err as Error)?.message || "WhatsApp request failed",
    };
  }
}

async function persistNotificationStatus(
  leadId: string,
  summary: NotificationSummary
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !leadId) return;

  const errorParts: string[] = [];
  if (summary.founderEmail.status === "failed" && summary.founderEmail.error) {
    errorParts.push(`founder_email: ${summary.founderEmail.error}`);
  }
  if (summary.customerAck.status === "failed" && summary.customerAck.error) {
    errorParts.push(`customer_ack: ${summary.customerAck.error}`);
  }
  if (summary.founderWhatsapp.status === "failed" && summary.founderWhatsapp.error) {
    errorParts.push(`founder_whatsapp: ${summary.founderWhatsapp.error}`);
  }

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    // Attempt update on optional tracking columns; harmlessly ignored if migration has not run yet
    const { error } = await supabase
      .from("leads")
      .update({
        notification_status: summary.founderEmail.status,
        customer_ack_status: summary.customerAck.status,
        whatsapp_notify_status: summary.founderWhatsapp.status,
        notification_error: errorParts.length > 0 ? errorParts.join(" ; ").slice(0, 500) : null,
        notified_at:
          summary.founderEmail.status === "sent" ? new Date().toISOString() : null,
      })
      .eq("id", leadId);

    if (error && error.code !== "42703" && !error.message?.includes("column")) {
      console.warn("[lead-notify] Status update warning:", error.message);
    }
  } catch {
    // Never break lead flow
  }

  await logAdminActivity({
    action: "lead_notifications_processed",
    adminEmail: "system",
    details: {
      leadId,
      founderEmail: summary.founderEmail.status,
      founderProvider: summary.founderEmail.provider ?? null,
      customerAck: summary.customerAck.status,
      founderWhatsapp: summary.founderWhatsapp.status,
    },
    ip: "server",
  });
}

/**
 * Triggers founder email notification, optional customer acknowledgement email,
 * and optional opted-in founder WhatsApp template notification. Never throws.
 */
export async function dispatchLeadNotifications(
  lead: LeadPayload
): Promise<NotificationSummary> {
  const founderPromise = sendEmailWithRetryAndFallback(
    buildFounderNotificationEmail(lead)
  );

  const customerPromise: Promise<ChannelResult> = lead.email
    ? sendEmailWithRetryAndFallback(buildCustomerAckEmail(lead))
    : Promise.resolve({
        status: "skipped",
        error: "No customer email provided",
      });

  const founderWaPromise = sendFounderWhatsAppAlert(lead);

  const [founderEmail, customerAck, founderWhatsapp] = await Promise.all([
    founderPromise,
    customerPromise,
    founderWaPromise,
  ]);

  const summary: NotificationSummary = {
    founderEmail,
    customerAck,
    founderWhatsapp,
  };

  console.info("[lead-notify] Dispatched:", {
    leadId: lead.leadId,
    founderEmail: founderEmail.status,
    founderProvider: founderEmail.provider,
    founderError: founderEmail.error,
    customerAck: customerAck.status,
    customerProvider: customerAck.provider,
    customerError: customerAck.error,
    founderWhatsapp: founderWhatsapp.status,
  });

  await persistNotificationStatus(lead.leadId, summary);

  return summary;
}
