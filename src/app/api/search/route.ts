import { authedRoute } from "@/lib/api/route";
import { globalSearch } from "@/features/notifications/service";

export const GET = authedRoute(async ({ url, db, ctx }) => globalSearch(db, ctx, url.searchParams.get("q") || ""));
