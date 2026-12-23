import { publicRoute, readJson } from "@/lib/api/route";
import { forgotSchema } from "@/lib/validations";
import { requestPasswordReset } from "@/features/auth/service";
import { clientIp, rateLimit } from "@/lib/security/guards";

export const POST = publicRoute(async ({ req, db }) => {
  await rateLimit(db, `forgot:${clientIp(req)}`, 10, 300);
  const input = forgotSchema.parse(await readJson(req));
  const result = await requestPasswordReset(db, input.email);
  // Honest UX: no SMTP provider is configured, so we disclose that no email was sent
  // and provide a copyable reset link when the account exists in local/demo mode.
  const origin = new URL(req.url).origin;
  return {
    emailSent: false,
    message: result
      ? "Email delivery is not configured in this environment. Use the one-time reset link below (expires in 1 hour)."
      : "If an account exists for that email, a reset link would be issued. (Email delivery is not configured.)",
    resetUrl: result ? `${origin}/reset-password?token=${encodeURIComponent(result.token)}` : null,
  };
});
