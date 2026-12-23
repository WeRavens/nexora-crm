import { authedRoute } from "@/lib/api/route";
import { listNotifications } from "@/features/notifications/service";

export const GET = authedRoute(async ({ db, ctx }) => listNotifications(db, ctx));
