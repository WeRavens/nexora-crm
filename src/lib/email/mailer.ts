import { env } from "cloudflare:workers";

const FROM_EMAIL = {
  email: "noreply@nexora.weravens.com",
  name: "NEXORA CRM",
};

export interface MailResult {
  sent: boolean;
  reason?: string;
}

async function sendMail(to: string, subject: string, text: string, html: string): Promise<MailResult> {
  try {
    const binding = (env as { EMAIL?: SendEmail }).EMAIL;
    if (!binding) {
      return { sent: false, reason: "EMAIL binding is not configured." };
    }
    await binding.send({
      from: FROM_EMAIL,
      to,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(JSON.stringify({ level: "warn", event: "email_send_failed", to, subject, message }));
    return { sent: false, reason: message };
  }
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<MailResult> {
  const subject = "Reset your NEXORA CRM password";
  const text = [
    "We received a request to reset your NEXORA CRM password.",
    "",
    `Use this link within 1 hour to choose a new password: ${resetUrl}`,
    "",
    "If you did not request this reset, you can safely ignore this email.",
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#1e293b">
      <h2 style="margin-bottom:8px">Reset your password</h2>
      <p style="font-size:14px;line-height:1.5;color:#475569">
        We received a request to reset your <strong>NEXORA CRM</strong> password. This link expires in 1 hour.
      </p>
      <p style="margin:24px 0">
        <a href="${resetUrl}" style="background:#2563eb;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">
          Reset password
        </a>
      </p>
      <p style="font-size:12px;color:#64748b">
        If you did not request this change, you can safely ignore this email.
      </p>
    </div>`;
  return sendMail(to, subject, text, html);
}

export async function sendInvitationEmail(
  to: string,
  organizationName: string,
  role: string,
  inviteUrl: string,
): Promise<MailResult> {
  const roleLabel = role.replace("_", " ");
  const subject = `You're invited to join ${organizationName} on NEXORA CRM`;
  const text = [
    `You have been invited to join ${organizationName} on NEXORA CRM as ${roleLabel}.`,
    "",
    `Accept your invitation (valid for 7 days): ${inviteUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#1e293b">
      <h2 style="margin-bottom:8px">Join ${organizationName}</h2>
      <p style="font-size:14px;line-height:1.5;color:#475569">
        You have been invited to join <strong>${organizationName}</strong> on <strong>NEXORA CRM</strong> with the role
        <strong>${roleLabel}</strong>. This invitation expires in 7 days.
      </p>
      <p style="margin:24px 0">
        <a href="${inviteUrl}" style="background:#2563eb;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">
          Accept invitation
        </a>
      </p>
      <p style="font-size:12px;color:#64748b">
        Sign in or create an account with <strong>${to}</strong> to accept.
      </p>
    </div>`;
  return sendMail(to, subject, text, html);
}
