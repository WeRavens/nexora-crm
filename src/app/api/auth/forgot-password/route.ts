import { publicRoute, readJson } from "@/lib/api/route";
import { forgotSchema } from "@/lib/validations";
import { requestPasswordReset } from "@/features/auth/service";
import { clientIp, rateLimit } from "@/lib/security/guards";
import { sendPasswordResetEmail } from "@/lib/email/mailer";

export const POST = publicRoute(async ({ req, db }) => {
  await rateLimit(db, `forgot:${clientIp(req)}`, 10, 300);
  const input = forgotSchema.parse(await readJson(req));
  const result = await requestPasswordReset(db, input.email);

  if (result) {
    const origin = new URL(req.url).origin;
    const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(result.token)}`;
    await sendPasswordResetEmail(input.email, resetUrl);
  }

  // Always return a uniform response and NEVER expose the reset token or URL to the client.
  return {
    message: "If an account exists for that email, a password reset link has been sent. Please check your inbox.",
  };
});
