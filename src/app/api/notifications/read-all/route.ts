import { authedRoute } from "@/lib/api/route";
import { markAllNotificationsRead } from "@/features/notifications/service";

export const POST = authedRoute(async ({ db, ctx }) => {
  await markAllNotificationsRead(db, ctx);
  return { readAll: true };
});
