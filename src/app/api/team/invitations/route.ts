import { authedRoute, readJson } from "@/lib/api/route";
import { inviteSchema } from "@/lib/validations";
import { createInvitation } from "@/features/team/service";
import { clientIp, rateLimit } from "@/lib/security/guards";
import { sendInvitationEmail } from "@/lib/email/mailer";
import { ok } from "@/lib/errors/app-error";

export const POST = authedRoute(
  async ({ req, db, ctx }) => {
    await rateLimit(db, `invite:${ctx.organizationId}:${clientIp(req)}`, 30, 3600);
    const input = inviteSchema.parse(await readJson(req));
    const res = await createInvitation(db, ctx, input);
    const origin = new URL(req.url).origin;
    const inviteUrl = `${origin}/invite/${res.token}`;
    const mail = await sendInvitationEmail(input.email, ctx.organizationName, input.role, inviteUrl);
    return ok(
      {
        ...res,
        inviteUrl,
        emailSent: mail.sent,
        message: mail.sent
          ? `Invitation email sent to ${input.email}. You can also share the secure link below.`
          : "Could not deliver email automatically. Share this secure invitation link directly.",
      },
      201,
    );
  },
  { permission: "team:manage" },
);
