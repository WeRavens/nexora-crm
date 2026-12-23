import { authedRoute } from "@/lib/api/route";
import { getDashboardData } from "@/features/analytics/service";

export const GET = authedRoute(
  async ({ url, db, ctx }) => getDashboardData(db, ctx, url.searchParams.get("range")),
  { permission: "reports:view" },
);
