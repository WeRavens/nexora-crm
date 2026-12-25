import { authedRoute } from "@/lib/api/route";
import { deleteWebhook } from "@/features/webhooks/service";

export const DELETE = authedRoute<{ id: string }>(
  async ({ db, ctx, params }) => {
    await deleteWebhook(db, ctx, params.id);
    return { deleted: true };
  },
  { permission: "org:update" },
);
