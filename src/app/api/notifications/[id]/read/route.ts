import { authedRoute } from "@/lib/api/route";
import { markNotificationRead } from "@/features/notifications/service";

export const PATCH = authedRoute<{ id: string }>(async ({ db, ctx, params }) => {
  await markNotificationRead(db, ctx, params.id);
  return { read: true };
});
