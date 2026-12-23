import { authedRoute } from "@/lib/api/route";
import { listAuditLogs } from "@/features/notifications/service";
import { parsePaging } from "@/lib/utils";

export const GET = authedRoute(
  async ({ url, db, ctx }) => {
    const { page, pageSize } = parsePaging(url.searchParams, 25);
    return listAuditLogs(db, ctx, page, pageSize);
  },
  { permission: "audit:view" },
);
