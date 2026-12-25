import { authedRoute, readJson } from "@/lib/api/route";
import { webhookSchema } from "@/lib/validations";
import { createWebhook, listWebhooks } from "@/features/webhooks/service";
import { ok } from "@/lib/errors/app-error";

export const GET = authedRoute(
  async ({ db, ctx }) => listWebhooks(db, ctx),
  { permission: "org:update" },
);

export const POST = authedRoute(
  async ({ req, db, ctx }) => {
    const input = webhookSchema.parse(await readJson(req));
    return ok(await createWebhook(db, ctx, input), 201);
  },
  { permission: "org:update" },
);
