import { authedRoute, readJson } from "@/lib/api/route";
import { inviteSchema } from "@/lib/validations";
import { createInvitation } from "@/features/team/service";
import { clientIp, rateLimit } from "@/lib/security/guards";
import { ok } from "@/lib/errors/app-error";

export const POST = authedRoute(
  async ({ req, db, ctx }) => {
    await rateLimit(db, `invite:${ctx.organizationId}:${clientIp(req)}`, 30, 3600);
    const input = inviteSchema.parse(await readJson(req));
    const res = await createInvitation(db, ctx, input);
    const origin = new URL(req.url).origin;
    return ok(
      {
        ...res,
        inviteUrl: `${origin}/invite/${res.token}`,
        emailSent: false,
        message: "Email delivery is not configured. Share this secure invitation link directly.",
      },
      201,
    );
  },
  { permission: "team:manage" },
);
