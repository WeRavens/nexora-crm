import { authedRoute } from "@/lib/api/route";
import { testWebhook } from "@/features/webhooks/service";

export const POST = authedRoute<{ id: string }>(
  async ({ db, ctx, params }) => testWebhook(db, ctx, params.id),
  { permission: "org:update" },
);
