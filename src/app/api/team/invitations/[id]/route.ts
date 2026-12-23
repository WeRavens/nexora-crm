import { authedRoute } from "@/lib/api/route";
import { revokeInvitation } from "@/features/team/service";

export const DELETE = authedRoute<{ id: string }>(
  async ({ db, ctx, params }) => {
    await revokeInvitation(db, ctx, params.id);
    return { revoked: true };
  },
  { permission: "team:manage" },
);
